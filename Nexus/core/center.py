from datetime import timedelta
from django.utils.timezone import localdate
from . import crm, finance
from .models import Deal, Event, now


def picks(items, blocked, linked, stamp):
    ranked=[]
    for job in items:
        d=job.deal
        if (job.status!="active" or job.rank==2 or not job.skill_hits or
            d.stage or d.client or d.pk in blocked or (d.group and d.group in linked)
            or (job.expires and job.expires<=stamp) or job.pub>stamp):
            continue
        project=job.data["kind"] in ("Проект","Контракт")
        if not project and not job.preferred:
            continue
        title=job.data["title"].casefold()
        direct=any(word.casefold() in title for word in job.proof)
        age=stamp-job.pub
        fresh=12 if age<=timedelta(days=1) else 6 if age<=timedelta(days=3) else 0
        job.fit=round(job.score+fresh+15*direct+10*project+8*job.preferred+
                      4*min(len(set(job.skill_hits))-1,3),1)
        job.direct=direct
        job.fresh=fresh==12
        ranked.append(job)
    ranked.sort(key=lambda j:(j.rank,-j.fit,-j.pub.timestamp(),j.pk))
    seen=set()
    result=[]
    for j in ranked:
        url=j.data.get("url")
        keys={("job",j.pk)}
        if url:
            keys.add(("url",url.split("#")[0]))
        if j.deal.group:
            keys.add(("group",j.deal.group))
        if not seen.intersection(keys):
            result.append(j)
            seen.update(keys)
        if len(result)==5:
            break
    return result


def center(items):
    stamp=now()
    today=localdate(stamp)
    end=(today+timedelta(days=7)).isoformat()
    blocked=set(Event.objects.filter(kind=crm.SENT).values_list("deal_id",flat=True))
    linked=set()
    due,soon,open_work=[],[],[]
    rows=crm.tracked()
    for d in rows:
        if d.group and (d.stage or d.client or d.pk in blocked):
            linked.add(d.group)
        if d.stage in crm.CLOSED or not (d.stage or d.client or d.event_set.all()):
            continue
        crm.decorate(d)
        d.suggestion=SUGGESTIONS.get(d.stage,"Set the next action")
        d.action=""
        if d.due:
            d.action="Deadline" if d.deadline==d.due else "Follow-up"
            if d.deadline==d.follow:
                d.action="Deadline and follow-up"
            if d.due<=today.isoformat():
                due.append(d)
                continue
            if d.due<=end:
                soon.append(d)
                continue
        if d.stage or d.client:
            open_work.append(d)
    for group in (due,soon,open_work):
        group.sort(key=lambda d:(d.due or '9999',d.action!='Deadline' if d.due else False))
    return dict(agenda=[("due","Today’s priorities",due),("soon","Next 7 days",soon),("work","Other open deals",open_work)],today=today, clock=finance.active(), due=due, soon=soon,
                work=open_work, picks=picks(items,blocked,linked,stamp))

SUGGESTIONS={
    "Сохранено":"Check scope and estimate costs",
    "Черновик":"Review the draft before sending",
    crm.SENT:"Check for a reply before following up",
    "Ответ":"Review the client’s questions",
    "Переговоры":"Confirm price and scope",
    "Выиграно":"Agree on the first milestone",
    "In progress":"Check delivery progress",
    "Delivered":"Check acceptance and payment",
}
