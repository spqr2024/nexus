from collections import defaultdict
from datetime import date,datetime,time
from decimal import Decimal
from django.utils import timezone as tz
from .models import Event
from .crm import SENT

WORK="Work minutes"
CLOCK="Timer started"
VOID="Voided minutes"
INCOME="Поступление"
COST="Расход"

def active():
    return Event.objects.filter(kind=CLOCK).first()

def payment_revision(deal):
    return str(deal.event_set.filter(kind__in=(INCOME,COST)).order_by("-pk").values_list("pk",flat=True).first() or 0)

def record(d,x):
    action=x["action"]
    if action=="log_time":
        day=date.fromisoformat(x["work_day"])
        mins=int(x["minutes"])
        if not 1<=mins<=1440 or not date(2000,1,1)<=day<=tz.localdate():
            raise ValueError
        when=tz.now() if day==tz.localdate() else tz.make_aware(datetime.combine(day,time(12)))
        Event.objects.create(deal=d,kind=WORK,text=str(mins),at=when)
    elif action=="void_time":
        if not d.event_set.filter(pk=int(x["entry"]),kind=WORK).update(kind=VOID):
            raise ValueError
    elif action=="start_timer":
        if not active():
            Event.objects.create(deal=d,kind=CLOCK)
    else:
        clock=d.event_set.filter(kind=CLOCK,pk=int(x["clock"])).first()
        if not clock:
            return
        stop=tz.now()
        if action=="stop_timer":
            minutes=max(1,round((stop-clock.at).total_seconds()/60))
            Event.objects.create(deal=d,kind=WORK,text=str(minutes),at=stop)
        clock.kind="Timer stopped" if action=="stop_timer" else "Timer cancelled"
        clock.save(update_fields=["kind"])

def ledger():
    return dict(income=Decimal(0),cost=Decimal(0),net=Decimal(0))

def report(events,goal=2000,cohort=None):
    from .strategy import outcomes
    manual=set(Event.objects.filter(kind="Lead title").values_list("deal_id",flat=True))
    from .policy import H,OWN
    from .insights import labels,CHANNEL
    channels=labels(CHANNEL)
    expired=set(Event.objects.filter(kind="Expired source").values_list("deal_id",flat=True))
    deals={}
    totals=defaultdict(ledger)
    sources={}
    titles={}
    minutes=0
    for e in events:
        if e.kind=="Lead title":
            titles[e.deal_id]=e.text
        if e.kind not in (WORK,SENT,INCOME,COST):
            continue
        d=e.deal
        j=getattr(d,"job",None)
        src=j.src if j else (H if d.pk in expired else "Manual" if d.pk in manual else "Unattributed")
        if src in (OWN,"Manual","Unattributed"):
            src=channels.get(d.pk) or src
        s=sources.setdefault(src,dict(name=src,sent=set(),paid=set(),minutes=0,net=defaultdict(Decimal)))
        key=d.group or d.pk
        if e.kind==SENT:
            continue
        row=deals.setdefault(d.pk,dict(pk=d.pk,client=d.client,source=src,
            title=j.data["title"] if j else "",minutes=0,balances=defaultdict(ledger)))
        if e.kind==WORK:
            n=int(e.text)
            row["minutes"]+=n
            s["minutes"]+=n
            minutes+=n
            continue
        income=e.kind==INCOME
        delta=e.amount if income else -e.amount
        s["net"][e.currency]+=delta
        for bucket in (totals[e.currency],row["balances"][e.currency]):
            bucket["income" if income else "cost"]+=e.amount
            bucket["net"]+=delta
    for r in outcomes() if cohort is None else cohort:
        src=r["src"]
        s=sources.setdefault(src,dict(name=src,sent=set(),paid=set(),minutes=0,net=defaultdict(Decimal)))
        s["sent"].add(r["key"])
        if r["paid"]:
            s["paid"].add(r["key"])
    for s in sources.values():
        s["net"]=dict(s["net"])
        s["converted"]=len(s["sent"] & s["paid"])
        s["count"]=len(s["sent"])
        s["ratio"]=f'{s["converted"]/s["count"]:.1%}' if s["count"] else "—"
    missing=[key for key,row in deals.items() if not row["title"] and key not in titles]
    if missing:
        titles.update(Event.objects.filter(kind="Lead title",deal_id__in=missing).values_list("deal_id","text"))
    for row in deals.values():
        row["title"]=row["title"] or titles.get(row["pk"],"")
        row["balances"]=dict(row["balances"])
        if row["minutes"] and len(row["balances"])==1:
            balance=next(iter(row["balances"].values()))
            balance["rate"]=balance["net"]*60/row["minutes"]
    usd=totals.get("USD",ledger())["net"]
    return dict(rows=deals.values(),totals=dict(totals),minutes=minutes,channels=sources.values(),
        goal=goal,progress=max(0,usd),remaining=max(0,goal-usd))

def detail(d,j):
    rows=[e for e in d.history if e.kind==WORK]
    result=report(d.history)
    result.update(entries=rows,clock=active(),today=tz.localdate().isoformat())
    ai=j.ai.get("result",{}) if j and not j.ai.get("stale") else {}
    for name,values in (("ai",ai),("quote",d.estimate)):
        if values.get("high") and values.get("low"):
            hours=Decimal(result["minutes"])/60
            low,high=Decimal(str(values["low"])),Decimal(str(values["high"]))
            result[name]=dict(low=low,high=high,extra=max(0,hours-high))
    return result
