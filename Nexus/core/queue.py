import jsonschema
import requests
from django.db import transaction

from .ai import Ollama, analyze, local, redact, sensitive, vectors
from .models import Event, Job, Profile, Source, Task, now
from .rating import parts, rate
from .sources import LOCAL, H, Himalayas, J, purge, sync

WAIT = "Очередь"
RUN = "В работе"
DONE = "Готово"


def enqueue(action, job=None, priority=0):
    if job and job.src not in LOCAL and not (action == "check" and job.src == H):
        raise PermissionError()
    return Task.objects.get_or_create(
        action=action, job=job, state=WAIT, defaults={"priority": priority}
    )[0]


def profile():
    return Profile.objects.get_or_create(pk=1)[0]


def execute(task):
    p = profile()
    j = task.job
    action = task.action
    if action == "check" and j and j.src == H:
        Himalayas().check(j)
        return
    if j and (
        j.src not in LOCAL or j.status == "closed" or j.expires and j.expires <= now()
    ):
        raise PermissionError()
    if action == "probe":
        msg = "Установлены · " + ", ".join(local())
        for model, kind in [(p.gen, "completion"), (p.emb, "embedding")]:
            try:
                m = Ollama(model, kind)
                if kind == "completion":
                    fmt = dict(
                        type="object",
                        properties={"ok": dict(type="boolean")},
                        required=["ok"],
                    )
                    jsonschema.validate(
                        m.chat({"body": "Return ok true"}, fmt, "English"), fmt
                    )
                else:
                    msg += " · размер " + str(len(m.embed(["Hello"])[0]))
                msg += " · " + model + " работает"
            except Exception as e:
                msg += " · " + model + " " + error(e)
        with transaction.atomic():
            if Task.objects.filter(pk=task.pk, state=RUN).exists():
                Profile.objects.filter(pk=1, gen=p.gen, emb=p.emb).update(diagnostics=msg)
        return
    facts = parts(p.data.get("skills", "")) + parts(p.data.get("cases", ""))
    lang = p.data.get("lang","English")
    if action == "analysis":
        if rate(j, p.data).rank == 2:
            raise RuntimeError("Явное ограничение профиля или экономики")
        m = Ollama(p.gen, "completion")
        body = redact(j.data["body"])
        from .ai import complete
        draft=p.data.get("draft_lang",lang)
        verified = [redact(f) for f in facts if f and not sensitive.search(f)]
        if sum(map(len, verified)) > 1100:
            raise RuntimeError("Сократите факты профиля до 1100 знаков")
        result = complete(
            m,
            dict(
                body=body, cards=p.data.get('examples',[]),
                title=redact(j.data["title"])[:180],
                facts=verified,
                budget=redact(j.data["money"])[:100],
            ),
            lang, draft, analyze,
        )
        if result["evidence"] not in body:
            raise ValueError()
        out = dict(
            result=result,
            clipped=False, draft_language=draft, dependencies=dependencies(p),
            model=m.name,
            digest=m.digest,
            at=now().isoformat(),
            version=3,
            language=lang,
        )
    elif action in ("index", "query"):
        m = Ollama(p.emb, "embedding")
        text = (
            j.data["title"] + " " + j.data["body"] if j else p.query or " ".join(facts)
        )
        rows = vectors(m, text)
        out = dict(
            rows=rows,
            dim=len(rows[0]),
            model=m.name,
            digest=m.digest,
            at=now().isoformat(),
        )
    else:
        raise ValueError()
    with transaction.atomic():
        fresh = profile()
        if fresh.paused:
            Task.objects.filter(pk=task.pk, state=RUN).update(state=WAIT)
            return
        if not Task.objects.filter(pk=task.pk, state=RUN).exists() or (
            p.gen,
            p.emb,
            dependencies(p) if action=='analysis' else p.data,
            p.query,
        ) != (fresh.gen, fresh.emb, dependencies(fresh) if action=='analysis' else fresh.data, fresh.query):
            raise RuntimeError("Задача устарела")
        if j:
            current = Job.objects.get(pk=j.pk)
            if (
                current.data != j.data
                or current.src not in LOCAL
                or current.status == "closed"
                or current.deal.estimate != j.deal.estimate
            ):
                raise RuntimeError("Данные изменены")
            if action == "analysis":
                current.ai = out
                Event.objects.create(deal=j.deal, kind="AI")
            else:
                current.vector = out
            current.save()
        else:
            fresh.search = out
            fresh.save()


def error(e):
    if isinstance(e, RuntimeError):
        return str(e)
    if isinstance(e, requests.Timeout):
        return "Тайм-аут · уменьшите модель"
    if isinstance(e, requests.RequestException):
        return "Нет Ollama · запустите локальную службу"
    return "Ошибка данных или доступа · проверьте модель и источник"


_last_ai=False


def step():
    global _last_ai
    purge()
    p = profile()
    due=next((s for s in Source.objects.filter(due__lte=now(),blocked=False).order_by("due","pk") if s.pending or s.schedule),None)
    if not p.paused and not (_last_ai and due):
        t = Task.objects.filter(state=WAIT).order_by("priority", "id").first()
        if t and Task.objects.filter(pk=t.pk, state=WAIT).update(state=RUN) == 1:
            _last_ai=True
            import time
            started=time.monotonic()
            t.state = RUN
            try:
                execute(t)
                status = DONE
            except Exception as e:
                status = error(e)
            changed=Task.objects.filter(pk=t.pk, state=RUN).update(state=status)
            if changed and status==DONE:
                from .insights import record_time
                record_time(t.action,time.monotonic()-started)
            return True
    _last_ai=False
    for s in ([due] if due else []):
        if s.pending or s.schedule:
            start = now()
            sync(s.name)
            if p.auto and s.name == J:
                for j in Job.objects.filter(src=J, first__gte=start)[:3]:
                    if rate(j, p.data).rank != 2:
                        enqueue("analysis", j, 3)
            return True
    return False


def dependencies(p):
    import hashlib,json
    values=[p.gen,p.data.get("skills"),p.data.get("cases"),p.data.get("lang"),
            p.data.get("draft_lang"),[c for c in p.data.get("examples",[]) if c.get("approved")]]
    return hashlib.sha256(json.dumps(values,sort_keys=True).encode()).hexdigest()
