import re
from decimal import Decimal as D


def parts(s):
    return [x.strip() for x in re.split("[,;\n]", s) if x.strip()]


def money(e, p):
    price, low, high = [D(e[k]) for k in ("price", "low", "high")]
    cost = D(e.get("cost") or 0)
    if (
        not all(x.is_finite() and 0 <= x <= 10**10 for x in (price, low, high, cost))
        or not 0 < low <= high
    ):
        raise ValueError()
    net = price - cost
    a, b = sorted((net / high, net / low))
    msg = f"{a:.2f}–{b:.2f} {e['currency']}/ч " + (
        "валовыми" if not e.get("cost") else "после затрат"
    )
    if not p.get("rate") or not p.get("currency") or e["currency"] != p["currency"]:
        return None, msg + " · нет сопоставимого порога"
    rate = D(p["rate"])
    return (
        1 if a >= rate else 0 if b < rate else 0.5
    ), msg + f" · граница {net / rate:.2f} ч"


ALIASES = {"ua":"ukraine","украина":"ukraine","україна":"ukraine",
           "us":"usa","united states":"usa","united states of america":"usa",
           "united kingdom":"uk","gb":"uk","de":"germany","pl":"poland",
           "ca":"canada","fr":"france","au":"australia","es":"spain"}
COUNTRIES = set(ALIASES.values()) | set("mexico brazil india philippines italy netherlands portugal argentina japan sweden ireland austria romania czechia switzerland belgium denmark finland norway".split())

def geography(country, geo, text=""):
    def norm(t):
        t = re.sub(r"\s+only$","",t.strip().casefold().replace("u.s.", "us"))
        return ALIASES.get(t,t)
    home=norm(country)
    places={norm(t) for t in re.split(r"[,;/|]",geo) if t.strip()}
    if "only" in text.casefold() and re.search(r"(?<!not )\b(?:us|usa|united states)[ -]only\b",text,re.I):
        places={"usa"}
    if places & {"worldwide","anywhere","global","worldwide remote"} or home and home in places:
        return True
    if home in COUNTRIES and places and places <= COUNTRIES:
        return False
    return None


def zone_match(country, zone, configured=""):
    zone=str(zone or "").strip()
    if zone.casefold() in ("","[]","any","worldwide","global"):
        return True
    local=configured.strip()
    if not local and country.casefold() in ("ua","ukraine","україна","украина"):
        local="Europe/Kyiv"
    if not local:
        return None
    if local.casefold() in re.split("[,; ]+",zone.lower().strip("[]").replace("'","").replace('"','')):
        return True
    if local=="Europe/Kyiv" and re.fullmatch(r"(?:UTC|GMT)\s*[+-]\d{1,2}(?::00)?(?: only)?",zone,re.I):
        offset=int(re.search(r"[+-]\d+",zone)[0])
        return None if offset in (2,3) else False
    return None


def coverage(text,skills,matches):
    required=re.search(r"(?:required(?: skills| technologies)?|mandatory(?: skills)?|must have|обязательно|потрібно)\s*[:–-]\s*([^.;\n]+)",text,re.I)
    if required and not re.search(r"\b(or|optional|preferred|или|або)\b",required[1],re.I):
        entries=[v.strip() for v in re.split(r",|\s+(?:and|и|та)\s+|\s*&\s*",required[1],flags=re.I) if v.strip()]
        if entries and all(len(x)<=40 and len(x.split())<=3 for x in entries):
            def canonical(x):
                return {"telegram bots":"telegram","telegram bot":"telegram","react.js":"react","postgres":"postgresql"}.get(x.casefold(),x.casefold())
            known={canonical(x) for x in skills}
            distinct={canonical(x):x for x in entries}
            missing=[v for k,v in distinct.items() if k not in known]
            total=len(distinct)
            return (total-len(missing))/total,missing,f"{total-len(missing)}/{total}"
    return (0.8 if matches else (0 if skills else None)),[], ""


def rate(job, p, body_lookup=None):
    d = job.data
    text = (d["title"] + " " + d["body"]).casefold()
    geo = d["geo"].casefold()
    country = p.get("country", "").strip().casefold()
    allowed = geography(country, geo, text)
    bad = next((x for x in parts(p.get("exclude", "")) if x.casefold() in text), "")
    zone=zone_match(country,d.get("zone",""),p.get("timezone",""))
    reject = bool(bad or allowed is False or zone is False)
    reasons = []
    if bad:
        reasons.append("Исключение · " + bad)
    if allowed is False:
        reasons.append("География исключает страну профиля")
    if zone is not True:
        reasons.append("Часовой пояс не подходит" if zone is False else "Уточнить часовой пояс")
    unclear = allowed is None or zone is None
    if unclear and not reject:
        reasons.append("Уточнить географию")
    skills = parts(p.get("skills", ""))
    matches, job.proof = skill_evidence(skills, d["title"], d["body"], body_lookup)
    weight,job.missing,ratio=coverage(d["body"],skills,matches)
    if ratio:
        reasons.append("Обязательные навыки "+ratio)
    if job.missing:
        reasons.append("Не подтверждены "+", ".join(job.missing))
        unclear=True
    job.skill_hits = matches
    if not matches:
        reasons.append("Нет подтверждённого совпадения")
    if not d["company"]:
        reasons.append("Заказчик неизвестен")
    e = job.deal.estimate
    economy, desc = money(e, p) if e else (None, "Нет расчёта проекта")
    reasons.append(desc)
    facts = [
        (
            "Навыки " + ", ".join(matches),
            35,
            weight,
        ),
        ("Экономика", 25, economy),
    ]
    for k, n, w in [
        ("complexity", "Сложность", 15),
        ("deadline", "Сроки", 10),
        ("competition", "Конкуренция", 5),
        ("trust", "Надёжность", 10),
    ]:
        facts.append((n, w, int(e[k]) if e.get(k) else None))
    job.score = round(sum(w * v for _, w, v in facts if v is not None), 1)
    job.detail = [
        f"{n} · {round(w * v, 1) if v is not None else '?'}/{w}" for n, w, v in facts
    ]
    job.cover = sum(w for _, w, v in facts if v is not None)
    job.rank = (
        2
        if reject or economy == 0
        else 1
        if unclear or economy in (None, 0.5) or not matches or job.status != "active"
        else 0
    )
    job.label = ["Рассмотреть", "Уточнить", "Пропустить"][job.rank]
    job.reason = " · ".join(reasons)
    aliases = {
        "freelance": "проект",
        "project-based": "проект",
        "contract": "контракт",
        "part-time": "частичная",
        "full-time": "полная",
    }
    kinds = {aliases.get(t.casefold(), t.casefold()) for t in parts(p.get("types", ""))}
    job.preferred = d["kind"].casefold() in (kinds or {"проект", "контракт"})
    return job


# The profile controls which groups are enabled. Evidence must come from the listing.
GROUPS = {
    "web development": r"web ?(?:sites?|development|developer|app)|front[ -]?end (?:engineer|developer)|full[ -]?stack (?:engineer|developer)|wordpress|webflow|shopify (?:store|developer)|сайт\w*",
    "landing pages": r"landing[ -]?pages?|ленд[иі]нг\w*",
    "telegram bots": r"(?:telegram|телеграм\w*|tg)[ -]?(?:chat[ -]?)?(?:bots?|бот\w*|automation|mini app)|бот\w* (?:для |в )?(?:telegram|телеграм\w*)",
    "automation": r"(?:workflow|process|business|task|telegram|form|email|zapier|sales|marketing) automation|automate (?:my |the |our )?(?:workflow|process|tasks?|sales|reports?)|n8n|zapier|make\.com|автоматизац\w*",
    "crm": r"crm (?:development|implementation|automation|integration|customization|system|developer|setup)|(?:build|custom|develop|integrate|implement|configure|setup) (?:a |an |my )?crm|hubspot integration|впровадження crm|внедрение crm|crm[- ]систем\w*",
    "ai integration": r"(?:ai|llm|chatgpt|openai|gpt) (?:integration|automation|agents?|assistant|chatbots?|implementation)|integrate (?:ai|chatgpt|openai)|chatbots?|чат[ -]?бот\w*|внедрение ии|впровадження ші",
    "application development": r"(?:app|application) (?:development|developer|build)|(?:android|ios|mobile|web|react|flutter) app|(?:build|develop|create) (?:an? |my )?(?:app|application)|приложени\w*|застосун\w*",
}
TOPICS = (
    "website",
    "landing page",
    "telegram",
    "automation",
    "CRM",
    "AI integration",
    "app development",
)
OFF_ROLE = re.compile(
    r"\b(?:talent acquisition|recruiter|platform engineer|data annotation|procurement|interpreter|paid media|benefits manager|test automation|qa engineer|copywriting|website copy|sales manager|video editor|video guide|account executive|instructional designer|social media manager)\b",
    re.I,
)
ACTION = re.compile(
    r"\b(?:build|create|develop|implement|integrate|design|automate|setup|configure|migrate|fix|redesign|need|разработ\w*|созда\w*|створ\w*|розроб\w*)\b",
    re.I,
)
PATTERNS = {
    k: re.compile(r"(?<!\w)(?:" + v + r")(?!\w)", re.I) for k, v in GROUPS.items()
}


def body_match(pattern, body, needs_action):
    match=pattern.search(body)
    if match and needs_action and not ACTION.search(body[max(0,match.start()-95):match.end()+65]):
        return None
    return match.group() if match else None


def skill_evidence(skills, title, body, body_lookup=None):
    hits, proof = [], []
    off_role = bool(OFF_ROLE.search(title) and not ACTION.search(title)) if skills else False
    for skill in skills:
        key = skill.casefold()
        pattern = PATTERNS.get(key)
        if not pattern:
            if skill.isascii() and len(skill) > 128:
                continue
            pattern = re.compile(r"(?<!\w)" + re.escape(skill) + r"(?!\w)", re.I)
        elif off_role:
            continue
        match = pattern.search(title)
        evidence = match.group() if match else (body_lookup or body_match)(pattern,body,key in GROUPS)
        if evidence:
            hits.append(skill)
            proof.append(evidence)
    return hits, proof
