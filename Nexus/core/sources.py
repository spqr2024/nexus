import os
import re
import time
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit

import requests
from bs4 import BeautifulSoup
from django.db import transaction

from . import policy
from .models import ImportProgress, Deal, Event, Job, Source, now
from .policy import LOCAL as LOCAL
from .policy import OWN as OWN
from .policy import F, H, J, rights


class Failure(Exception):
    def __init__(self, msg, delay=3600):
        super().__init__(msg)
        self.delay = delay


def fetch(url, params=None, headers=None, allow=(), xml=False):
    for i in range(3):
        try:
            r = requests.get(
                url,
                params=params,
                headers=headers,
                timeout=(5, 12),
                allow_redirects=False,
            )
            if r.status_code in allow:
                return r.status_code
            if r.status_code == 200:
                if (
                    r.headers.get("X-RateLimit-Remaining") == "0"
                    or r.headers.get("RateLimit-Remaining") == "0"
                ):
                    pause = r.headers.get("Retry-After", "60")
                    if not pause.isdigit() or int(pause) > 5:
                        raise Failure(
                            "Лимит запросов", int(pause) if pause.isdigit() else 3600
                        )
                    time.sleep(int(pause))
                if len(r.content) > 16000000:
                    raise Failure("Слишком большой ответ")
                return r.content if xml else r.json()
            code = r.status_code
            delay = r.headers.get("Retry-After")
            if delay:
                delay = (
                    int(delay)
                    if delay.isdigit()
                    else int((parsedate_to_datetime(delay) - now()).total_seconds()) + 1
                )
            if code != 429 and code < 500 or i == 2 or (delay or 0) > 5:
                raise Failure("HTTP " + str(code), delay or 3600)
        except requests.RequestException:
            if i == 2:
                raise Failure("Сеть или JSON недоступны")
            delay = 0
        time.sleep(max(2**i, delay or 0))


def clean(s):
    return BeautifulSoup(str(s or ""), "html.parser").get_text(" ", strip=True)


def safe(url, host):
    if (
        not isinstance(url, str)
        or urlsplit(url).netloc != host
        or not url.startswith("https://" + host + "/")
        or re.search(r"[\s\\]", url)
    ):
        raise ValueError()
    return url


def date(v):
    if v is None:
        return None
    t = (
        datetime.fromtimestamp(v, timezone.utc)
        if isinstance(v, (int, float))
        else datetime.fromisoformat(v)
    )
    if not t.tzinfo:
        raise ValueError()
    return t.astimezone(timezone.utc)


def listing(x, j):
    key = str(x["id"] if j else safe(x["guid"], "himalayas.app"))
    if j and not key.isdigit():
        raise ValueError()
    kind = (
        clean(x["jobType"] if j else x["employmentType"])
        .lower()
        .replace("-", "")
        .replace(" ", "")
    )
    kind = next(
        (
            b
            for a, b in [
                ("contract", "Контракт"),
                ("freelance", "Проект"),
                ("parttime", "Частичная"),
                ("fulltime", "Полная"),
            ]
            if a in kind
        ),
        "Неясно",
    )
    title = clean(x["jobTitle" if j else "title"])
    if not title:
        raise ValueError()
    low, high = [
        x.get(k)
        for k in (("salaryMin", "salaryMax") if j else ("minSalary", "maxSalary"))
    ]
    money = (
        f"{low or '…'}–{high or '…'} {x.get('salaryCurrency' if j else 'currency') or ''} {x.get('salaryPeriod') or ''}"
        if low or high
        else "Не указан"
    )
    geo = x.get("jobGeo" if j else "locationRestrictions")
    return (
        key,
        date(x.get("expiryDate")),
        dict(
            title=title,
            body=clean(x["jobDescription" if j else "description"]),
            company=clean(x.get("companyName")),
            kind=kind,
            geo=", ".join(map(str, geo)) if isinstance(geo, list) else clean(geo),
            zone=str(x.get("timezoneRestrictions") or ""),
            money=money,
            url=safe(
                x["url"] if j else x["applicationLink"],
                "jobicy.com" if j else "himalayas.app",
            ),
            published=date(x["pubDate"]).isoformat(),
        ),
    )


class Jobicy:
    url = "https://jobicy.com/api/jobs"

    def page(self, c):
        d = fetch(self.url, {"cursor": c} if c else {})
        return [listing(x, True) for x in d["jobs"]], d["nextCursor"]

    def check(self, ids):
        if not ids:
            return
        for v in fetch(self.url + "/status", {"ids": ",".join(ids[:100])})["jobs"]:
            if v["status"] in ("active", "closed", "unknown"):
                Job.objects.filter(src=J, key=str(v["id"])).update(
                    status=v["status"], checked=now()
                )


class Himalayas:
    url = "https://himalayas.app/jobs/api"

    def page(self, c, query=""):
        d = fetch(
            self.url + ("/search" if query else ""),
            {"q": query, "page": int(c or 1)} if query else {"cursor": c} if c else {},
        )
        return [listing(x, False) for x in d["jobs"]], (
            str(int(c or 1) + 1) if d["jobs"] else None
        ) if query else d.get("nextCursor")

    def check(self, job):
        path = urlsplit(safe(job.key, "himalayas.app")).path
        if not re.fullmatch("/companies/[a-zA-Z0-9_-]+/jobs/[a-zA-Z0-9_-]+", path):
            raise ValueError()
        d = fetch(self.url + path, allow=(404, 410))
        if d == 410:
            archive(job)
        elif d == 404:
            Job.objects.filter(pk=job.pk).update(status="unknown")
        else:
            item = listing(d["job"], False)
            if item[0] != job.key:
                raise ValueError()
            save(H, item)


class Freelancehunt:
    url = "https://api.freelancehunt.com/v2/projects"

    def detail(self, key, token=""):
        if not re.fullmatch("[0-9]{1,15}", key):
            raise ValueError()
        headers = {
            "Authorization": "Bearer " + (token or os.environ["FREELANCEHUNT_TOKEN"])
        }
        item = fetch(self.url + "/" + key, headers=headers)["data"]["attributes"]
        employer = item.get("employer") or {}
        eid = str(employer.get("id", ""))
        reviews = []
        if re.fullmatch("[0-9]{1,15}", eid):
            rows = fetch(
                "https://api.freelancehunt.com/v2/employers/" + eid + "/reviews",
                headers=headers,
            )["data"]
            for review in rows[:5]:
                a = review["attributes"]
                reviews.append(
                    (
                        clean(a.get("created_at")),
                        clean(a.get("description") or a.get("comment")),
                    )
                )
        return clean(item.get("description")), reviews, now()

    def page(self, c, skills="", mine=False, token=""):
        token = token or os.getenv("FREELANCEHUNT_TOKEN")
        if not token:
            raise Failure("Задайте FREELANCEHUNT_TOKEN и перезапустите Nexus")
        url = c or self.url
        if url.split("?")[0] != self.url:
            raise Failure("Недопустимая ссылка")
        opts = (
            {}
            if c
            else {"filter[only_my_skills]": 1}
            if mine
            else {"filter[skill_id]": skills}
            if skills
            else {}
        )
        d = fetch(url, opts, {"Authorization": "Bearer " + token})
        return [
            (
                x["id"],
                clean(x["attributes"]["name"]),
                clean(x["attributes"].get("description")),
                safe(x["links"]["self"]["web"], "freelancehunt.com"),
            )
            for x in d["data"]
        ], d.get("links", {}).get("next")


adapters = {J: Jobicy(), H: Himalayas(), F: Freelancehunt()}


@transaction.atomic
def archive(job):
    # Retain only aggregate dimensions. Never retain expired listing content.
    if job.src != H:
        raise ValueError()
    Event.objects.get_or_create(deal_id=job.deal_id, kind="Expired source",
        defaults=dict(at=job.first, text=job.data.get("kind","")[:40]))
    job.delete()


def purge():
    for pk in Job.objects.filter(src=H, expires__lte=now()).values_list("pk",flat=True):
        with transaction.atomic():
            job=Job.objects.filter(pk=pk,src=H,expires__lte=now()).only("deal_id","first","data","src").first()
            if job:
                archive(job)
    Job.objects.filter(src=J, expires__lte=now()).exclude(status="closed").update(
        status="closed"
    )


@transaction.atomic
def save(src, item):
    if not rights(src).storage:
        raise PermissionError()
    key, end, data = item
    old = Job.objects.filter(src=src, key=key).first()
    if end and end <= now():
        if old and src == H:
            archive(old)
        return 0, 0
    if not old:
        Job.objects.create(
            src=src, key=key, data=data, expires=end, deal=Deal.objects.create()
        )
        return 1, 0
    changed = old.data != data or old.expires != end
    if changed:
        old.ai, old.vector = {}, {}
    old.data, old.expires, old.status, old.checked = data, end, "active", now()
    old.save()
    return 0, int(changed)


def sync(name):
    if not rights(name).background:
        raise PermissionError()
    with transaction.atomic():
        s = Source.objects.get_or_create(name=name)[0]
        if s.due > now() or s.blocked:
            return
        progress=ImportProgress.objects.get_or_create(name=name)[0]
        history=s.cursor
        fresh=progress.fresh
        state=progress.seen if isinstance(progress.seen,dict) else {}
        trail=state.get("trail",[])
        backlog=state.get("pending",[])
        restart=state.get("retry",False)
        s.due=now()+timedelta(hours=1)
        s.pending=False
        s.message="Загрузка…"
        s.save()
    start = time.monotonic()
    seen = set()
    added = updated = 0
    a = adapters[name]
    known = list(
        Job.objects.filter(src=name)
        .order_by("checked")
        .values_list("key", flat=True)[:100]
    )
    # The head is always polled. Reserve one slot for historical pagination.
    phase="head"
    c=""
    cold=not (history or fresh or known)
    try:
        for i in range(3):
            if time.monotonic()-start>75:
                raise Failure("Лимит времени")
            if c in seen:
                raise Failure("Повтор курсора")
            seen.add(c)
            rows,nxt=a.page(c)
            if not isinstance(rows,list) or not isinstance(nxt,(str,type(None))):
                raise ValueError()
            nxt=nxt or ""
            if nxt and (nxt in seen or (phase=="fresh" and nxt in trail)):
                raise Failure("Повтор курсора")
            page_added=page_updated=0
            with transaction.atomic():
                for row in rows:
                    n,u=save(name,row)
                    page_added+=n
                    page_updated+=u
                if phase=="history" or cold:
                    history=nxt
                elif phase=="head":
                    if (page_added or restart) and nxt and nxt!=history:
                        if not fresh:
                            fresh=nxt
                        elif nxt!=fresh and nxt not in backlog and nxt not in trail:
                            backlog.append(nxt)
                    restart=False
                    if not history and not fresh:
                        history=nxt
                else:
                    trail=(trail+[c])[-100:]
                    fresh=nxt if page_added and nxt!=history else ""
                    if not fresh and backlog:
                        fresh=backlog.pop(0)
                        trail=[]
                    if not history and not fresh:
                        history=nxt
                progress.fresh=fresh
                progress.seen=dict(trail=trail,pending=backlog) if fresh else []
                progress.save()
                Source.objects.filter(pk=name).update(cursor=history,success=now())
            added+=page_added
            updated+=page_updated
            if fresh and (i==0 or not history):
                phase,c="fresh",fresh
            elif history:
                phase,c="history",history
            else:
                break
        msg="Частичная загрузка" if history else "Готово"
        if name==J:
            phase="status"
            a.check(known)
    except Exception as e:
        msg=("Частично · " if added or updated else "") + (
            str(e) if isinstance(e,Failure) else "Проверьте формат данных")
        if isinstance(e,Failure):
            if str(e) in ("HTTP 400","HTTP 410","Повтор курсора"):
                if phase=="fresh":
                    fresh=""
                    ImportProgress.objects.filter(pk=name).update(fresh="",seen=dict(retry=True,pending=backlog))
                    restart=True
                elif phase=="history":
                    Source.objects.filter(pk=name).update(cursor="")
            s.blocked=str(e) in ("HTTP 401","HTTP 403")
            s.due=max(s.due,now()+timedelta(seconds=e.delay))
    if fresh or restart:
        msg+=" · Неполный охват свежих заказов"
    Source.objects.filter(pk=name).update(
        due=s.due,
        blocked=s.blocked,
        message=f"{msg} · новых {added}, изменено {updated}",
    )


def project_search(profile, topic="", fixed=False):
    """Single manual preview. No persistence, background tasks or model calls."""
    if not policy.freelancer_allowed():
        raise PermissionError("Freelancer API disabled")
    from .rating import TOPICS, parts, skill_evidence

    if topic and topic not in TOPICS:
        raise ValueError()
    skills = parts(profile.get("skills", ""))
    if not skills:
        raise ValueError("skills")
    params = {"limit": 100}
    if topic:
        params["query"] = topic
    data = fetch("https://www.freelancer.com/api/projects/0.1/projects/active/", params, headers={"Freelancer-OAuth-V1":os.getenv("NEXUS_FREELANCER_TOKEN","").strip()})
    if data.get("status") != "success" or not isinstance(
        data["result"]["projects"], list
    ):
        raise Failure("Ошибка ответа")
    seen = set()
    results = []
    for entry in data["result"]["projects"][:100]:
        if not isinstance(entry, dict) or entry.get("status") != "active":
            continue
        key = entry.get("id")
        mode = entry.get("type")
        if type(key) != int or key <= 0 or key in seen or fixed and mode != "fixed":
            continue
        seen.add(key)
        title = clean(entry.get("title"))[:240]
        body = clean(entry.get("preview_description"))[:650]
        if not title or any(
            x.casefold() in (title + " " + body).casefold()
            for x in parts(profile.get("exclude", ""))
        ):
            continue
        if topic == "telegram" and not re.search(
            r"\b(?:telegram|телеграм|tg)\b", title + " " + body, re.I
        ):
            continue
        hits, proof = skill_evidence(skills, title, body)
        if not hits:
            continue
        budget = entry.get("budget") or {}
        amount = "–".join(
            str(budget[k])
            for k in ("minimum", "maximum")
            if isinstance(budget.get(k), (float, int))
        )
        currency = (entry.get("currency") or {}).get("code", "")
        review = assess_project(title, body, hits, proof, mode, budget, currency, profile)
        results.append(
            dict(
                title=title,
                body=body,
                proof=proof,
                fixed=mode == "fixed",
                unit=currency,
                hits=hits,
                **review,
                published=entry.get("time_submitted") or entry.get("submitdate"),
                url=f"https://www.freelancer.com/projects/{key}",
                money=(amount + " " + currency if amount else "Budget not specified"),
                kind={
                    "fixed": "Fixed price",
                    "hourly": "Hourly",
                }.get(mode, "Unknown type"),
            )
        )
    return len(data["result"]["projects"]), sorted(
        results, key=lambda row: -row["score"]
    )

# Local playbooks use only the skills matched against the visible brief.
PLAYBOOKS = {
    "telegram bots": ("Telegram bot", "prototype one conversation from the first command to the final response, including invalid input", "What should trigger the bot, and where should it send the result?"),
    "automation": ("automation", "trace one sample record through the workflow and test retries without creating duplicates", "Could you share a redacted input and the expected output?"),
    "crm": ("CRM workflow", "map one lead from capture to assignment and check for duplicate records", "Which CRM and pipeline stages do you use today?"),
    "ai integration": ("AI integration", "test a small set of representative requests and define when to hand off to a person", "Which answers should the assistant never give without human review?"),
    "landing pages": ("landing page", "sketch the mobile layout around the main call to action and test the conversion flow", "What is the one action visitors should take?"),
    "application development": ("app", "prototype the main user journey and agree on acceptance checks before adding secondary features", "Which user journey must work in the first release?"),
    "web development": ("website", "build a responsive first page and test its main interaction on mobile and desktop", "Do you already have the content and a preferred platform?"),
}


def assess_project(title, body, hits, proof, mode, budget, currency, profile):
    from .rating import ACTION, OFF_ROLE
    text = title + " " + body
    score = 30
    reasons = []
    matched = {h.casefold() for h in hits}
    if any(p.casefold() in title.casefold() for p in proof):
        score += 20
        reasons.append("Skill in title")
    if len(matched) > 1:
        score += 10
        reasons.append("Multiple skills")
    if hits and not any(p.casefold() in title.casefold() for p in proof):
        score -= 10
        reasons.append("Skill appears only in the description")
    if len(matched)>=2 and ACTION.search(title) and len({p.casefold() for p in proof if p.casefold() in title.casefold()})>=2:
        score += 8
        reasons.append("Multiple deliverables in title")
    if ACTION.search(text):
        score += 15
        reasons.append("Delivery request")
    flags = re.findall(r"\b(?:migration|migrate|payment[s]?|authentication|multiplayer|android|ios|real.time|api|integration)\b", text.lower())
    complexity = len(set(flags)) + int(len(matched) >= 3)
    mcp = bool(re.search(r"\b(?:mcp|model context protocol)\b", text, re.I))
    shop = bool(re.search(r"\bshopify\b", text, re.I))
    if mcp:
        complexity += 1 + int(shop)
        reasons.append("Confirm MCP client and access permissions")
    if complexity >= 2:
        reasons.append("Confirm dependencies and milestones")
        score -= 15
    if OFF_ROLE.search(title) or re.search(r"\b(?:hiring|full.time|permanent position)\b", title, re.I):
        reasons.append("Possible staff role")
        score -= 40
    ceiling = budget.get("maximum")
    try:
        rate = float(profile.get("rate") or 0)
    except (ValueError, TypeError):
        rate = 0
    if type(ceiling) not in (int, float) or not 0 < ceiling < 1e12:
        reasons.append("Confirm budget ceiling")
        score -= 10
    elif rate >= .01 and currency and currency == profile.get("currency"):
        if mode == "hourly" and ceiling < rate:
            reasons.append("Below your hourly minimum")
            score -= 55
        elif mode == "fixed":
            hours = ceiling / rate
            low = budget.get("minimum")
            span = f"{low/rate:.1f}–" if type(low) in (float,int) and 0 < low < ceiling else "Up to "
            reasons.append(f"{span}{hours:.1f} h at your rate before fees")
            if hours < 2:
                score -= 25
    else:
        reasons.append("Rate or currency not comparable")
    risk = re.search(r"\b(?:pay upfront to|registration fee|security deposit|unpaid trial|buy gift cards|send crypto)\b", text, re.I)
    if risk:
        reasons.append("Verify payment terms before responding")
        score = 0
    label = "Shortlist" if score >= 65 else "Review" if score >= 35 else "Low priority"
    subject, step, question = next((v for k,v in PLAYBOOKS.items() if k in matched),
        ("project", "agree on a small working example and test it against your requirements", "Which outcome is most important for the first milestone?"))
    focus = next((line for word,line in [
        ("excel", "I’d check how blank cells and duplicate rows should be handled."),
        ("stripe", "I’d verify both successful and failed Stripe payments in test mode."),
        ("wordpress", "I’d check the existing WordPress theme and plugin constraints first."),
        ("hubspot", "I’d confirm how fields map to your HubSpot records."),
        ("booking", "I’d include a check for conflicting bookings."),
        ("shopify", "I’d test the Shopify cart flow on a phone."),
        ("api", "I’d check the API limits and how to recover from failed requests."),
        ("migration", "I’d plan a backup and a rollback check before switching over.")
    ] if re.search(r"\b"+word+r"\b", text, re.I)), "")
    if mcp:
        service = "Shopify" if shop else "your data source"
        item = "a product lookup" if shop and "produc" in text.lower() else "one read-only request"
        step = (f"I’d connect your MCP client to {service} with read-only permissions for the first milestone. "
                f"I’d demonstrate {item}, then test missing records and requests for restricted fields.")
        question = "Which MCP client will the assistant use, and which fields should it be allowed to read?"
    elif shop and not re.search(r"\b(cart|checkout|basket)\b", text, re.I):
        step = "I’d confirm which parts of your Shopify store can change and test the first change in a development store."
        question = "What should a successful first test look like in your store?"
    elif "excel" in text.lower() and "form" in text.lower():
        step = "I’d map the Excel columns to form fields and run a small batch first. A row-level log would let us retry failed submissions without duplicating successful ones."
        question = "Could you share a sample sheet with dummy data and the required form fields?"
    else:
        step = f"For your {subject}, I’d {step}." + (" " + focus if focus else "")
    draft = f"Hi,\n\n{step}\n\n{question}"
    cap = ceiling if type(ceiling) in (int, float) and 0 < ceiling < 1e12 else ""
    return dict(cap=cap, score=max(0,score), priority=label, reasons=reasons,
                scope="Complex" if complexity >= 2 else "Moderate" if complexity else "Unclear" if len(body)<80 else "Standard",
                proposal="" if risk else draft)


def board_rows(name):
    rem = name == "Remotive"
    host = "remotive.com" if rem else "www.arbeitnow.com"
    endpoint = "remote-jobs?category=software-dev" if rem else "job-board-api"
    records = fetch(f"https://{host}/api/{endpoint}")["jobs" if rem else "data"]
    if not isinstance(records, list):
        raise Failure("Invalid feed")
    rows = []
    for item in records[:500]:
        try:
            if not rem and item.get("remote") is not True:
                continue
            pub = item.get("publication_date" if rem else "created_at")
            if rem and pub and len(pub)==19:
                pub += "+00:00"
            rows.append(dict(
                url=safe(item["url"],host), title=clean(item["title"])[:200],
                body=clean(str(item.get("description") or "")[:12000])[:2200],
                company=clean(item.get("company_name")), published=pub,
                geo=clean(item.get("candidate_required_location" if rem else "location")),
                kind=clean(item.get("job_type") if rem else ", ".join(item.get("job_types") or [])),
                money=clean(item.get("salary")) or "Budget unknown"))
        except (ValueError, TypeError, KeyError, AttributeError):
            continue
    return rows


def discover(profile, query):
    from .rating import parts, skill_evidence
    from collections import Counter
    skills=parts(profile.get("skills",""))
    if not skills:
        return dict(error="Add verified profile skills first.")
    terms=parts(query.get("keywords","")[:200].casefold())
    country=profile.get("country","").strip().casefold()
    if country in ("ua","украина","україна"):
        country="ukraine"
    jobs, status, counts=[], [], Counter()
    total=0
    from .extra import EXTRA, rows as external_rows
    for source in ("Remotive","Arbeitnow","Library","Freelancer",*EXTRA):
        if source not in query:
            continue
        try:
            if source=="Library":
                batch=[dict(j.data,origin=j.src) for j in Job.objects.filter(
                    src__in=[J,H],status="active").exclude(expires__lte=now()).only("data","src","expires").order_by("-first","-pk")[:1000]
                    if not j.expires or j.expires>now()]
            elif source=="Freelancer":
                if not policy.freelancer_allowed():
                    status.append("Freelancer · disabled by policy")
                    continue
                scanned,batch=project_search(profile,query.get("topic",""),"fixed" in query)
                status.append(f"Freelancer · {scanned} retrieved, {len(batch)} profile matches")
            else:
                if source=="Startup Jobs" and not os.getenv("NEXUS_STARTUP_JOBS_KEY","").strip():
                    status.append("Startup Jobs · нужен ключ API")
                    continue
                batch=external_rows(source) if source in EXTRA else board_rows(source)
            if source!="Freelancer":
                status.append(f"{source} · {len(batch)} candidates")
        except Exception:
            status.append(source+" · unavailable, retry later")
            continue
        total+=len(batch)
        for row in batch:
            title,body=row["title"],row.get("body","")
            text=(title+" "+body).casefold()
            geo=row.get("geo","").strip()
            if any(x.casefold() in text for x in parts(profile.get("exclude",""))):
                counts["profile exclusion"]+=1
                continue
            if terms and not any(t in text for t in terms):
                counts["keyword mismatch"]+=1
                continue
            if source!="Freelancer":
                hits,proof=skill_evidence(skills,title,body)
                if not hits:
                    counts["no skill evidence"]+=1
                    continue
                review=assess_project(title,body,hits,proof,"other",{},"",profile)
                row.update(review,hits=hits,proof=proof,fixed=False,proposal="",body=body[:370])
            try:
                pub=date(row.get("published"))
                age=(now()-pub).total_seconds()/3600
                if age < -1:
                    raise ValueError()
            except (AttributeError,ValueError,TypeError,OverflowError,OSError):
                pub,age=None,None
            if query.get("days") in ("1","3","7","30") and (age is None or age>24*int(query["days"])):
                counts["older or undated"]+=1
                continue
            from .rating import geography
            explicit=geography(country,geo,row.get("body","")) is True
            if "geo" in query and not explicit:
                counts["location unconfirmed"]+=1
                continue
            row.update(origin=row.get("origin",source),location=geo or "Unknown",
                geo_ok=explicit,stamp=pub.strftime("%Y-%m-%d") if pub else "Undated",
                priority_score=row["score"]+(8 if explicit else 0)+(10 if age is not None and age<=24 else 4 if age is not None and age<=72 else 0),
                epoch=pub.timestamp() if pub else 0)
            jobs.append(row)
    jobs.sort(key=lambda r:(r["priority_score"],r["epoch"]),reverse=True)
    seen,rows=set(),[]
    for row in jobs:
        norm=lambda s:" ".join(s.lower().split())
        keys={row["url"].split("#")[0]}
        if row.get("company") and row.get("geo"):
            keys.add((norm(row["company"]),norm(row["title"]),norm(row["geo"])))
        if keys & seen:
            counts["duplicates"]+=1
            continue
        seen.update(keys)
        rows.append(row)
    return dict(rows=rows,total=total,smart=True,status=status,counts=dict(counts),
                error="" if status else "Select at least one source.")
