"""Rolling cash scenarios and first-submission cohorts, in local calendar days."""
from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal, ROUND_CEILING
from django.utils.timezone import localdate, make_aware
from .models import Event
from .crm import SENT
from .finance import INCOME, COST

WIN = {"Выиграно", "In progress", "Delivered", "Paid"}
REPLY = WIN | {"Ответ", "Переговоры"}
ZERO = Decimal(0)


def summary(name, rows):
    n = len(rows)
    out = dict(name=name, sent=n)
    for key in ("replied", "won", "paid", "lost"):
        count = sum(row[key] for row in rows)
        out[key] = count
        out[key+"_pct"] = f"{count/n:.0%}" if n else "—"
    return out


def plan(goal, today=None):
    today = today or localdate()
    start = today - timedelta(days=90)
    periods = [dict(start=start+timedelta(days=i*30),
                    end=start+timedelta(days=i*30+29), net=ZERO, count=0)
               for i in range(3)]
    currencies=set()
    for at,unit,amount,kind in Event.objects.filter(kind__in=[INCOME,COST],at__date__gte=start,at__date__lt=today).values_list("at","currency","amount","kind"):
        if unit.upper()=="USD":
            p=periods[(localdate(at)-start).days//30]
            p["net"] += amount if kind==INCOME else -amount
            p["count"]+=1
        else:
            currencies.add(unit.upper() or "?")
    cohort=outcomes(start,today-timedelta(days=1),through=today)
    by_source=defaultdict(list)
    for r in cohort:
        by_source[r["src"]].append(r)
    sources=[summary(k,v) for k,v in by_source.items()]
    sources.sort(key=lambda s:(-s["paid"],-s["won"],-s["sent"],s["name"]))
    qualified=[s for s in sources if s["sent"]>=5 and s["paid"]>=2 and s["name"]!="Unattributed"]
    leader=qualified[0] if qualified and (len(qualified)==1 or qualified[0]["paid"]>qualified[1]["paid"]) else None
    totals=summary("",cohort)
    nets=[p["net"] for p in periods]
    ready=sum(bool(p["count"]) for p in periods)>=2
    baseline=(sum(nets)/3).quantize(Decimal(".01")) if ready else None
    gap=max(ZERO,goal-baseline) if ready else None
    if totals["sent"]<5:
        advice="Record more submissions before comparing results."
    elif totals["replied"]*4<totals["sent"]:
        advice="Test a more specific opening on your next five proposals."
    elif totals["won"]*3<totals["replied"]:
        advice="Confirm budget and acceptance criteria before quoting."
    elif any(r["won"] and not r["paid"] for r in cohort):
        advice="Review won deals without recorded receipts."
    else:
        advice="Compare net hourly rates before taking on more work."
    return dict(gap_cents=int(gap*100) if ready else 0,goal=goal, periods=periods, start=start, end=today-timedelta(days=1),
                until=today+timedelta(days=29), baseline=baseline, gap=gap,
                weekly=(gap*7/30).quantize(Decimal(".01"),rounding=ROUND_CEILING) if ready else None,
                low=min(nets),high=max(nets),currencies=sorted(currencies),
                leader=leader,totals=totals,sources=sources,advice=advice)


def outcomes(start=None,end=None,through=None):
    from .policy import H,OWN
    from .insights import labels,CHANNEL
    channels=labels(CHANNEL)
    expired=set(Event.objects.filter(kind="Expired source").values_list("deal_id",flat=True))
    manual=set(Event.objects.filter(kind="Lead title").values_list("deal_id",flat=True))
    events=Event.objects.filter(kind__in=REPLY|{SENT,INCOME,"Проиграно"})
    if through:
        events=events.filter(at__lt=make_aware(datetime.combine(through,time.min)))
    proposals={}
    for pk,group,src,kind,amount,at in events.order_by("at","pk").values_list(
            "deal_id","deal__group","deal__job__src","kind","amount","at").iterator():
        key=group or pk
        if kind==SENT:
            src=src or (H if pk in expired else "Manual" if pk in manual else "Unattributed")
            if src in (OWN,"Manual","Unattributed"):
                src=channels.get(pk) or src
            proposals.setdefault(key,dict(first_deal=pk,key=key,src=src,day=localdate(at),replied=False,won=False,lost=False,paid=False))
        row=proposals.get(key)
        if not row:
            continue
        if kind in REPLY:
            row["replied"]=True
        if kind in WIN or kind=="Проиграно":
            row["won"]=kind in WIN
            row["lost"]=not row["won"]
        if kind==INCOME and amount>0:
            row["paid"]=True
    return [r for r in proposals.values() if (not start or r["day"]>=start) and (not end or r["day"]<=end)]
