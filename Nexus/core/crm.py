from collections import defaultdict
from datetime import date
from decimal import Decimal
from django.utils.timezone import localdate
from django.db.models import Q
from django.shortcuts import redirect
from .models import Deal,Event

SENT="Отправлено вручную"
CLOSED={"Проиграно","Пропущено","Paid"}
DATES=("Follow-up","Deadline")

def label(value):
    value=" ".join(value.split())
    if len(value)>140:
        raise ValueError
    return value

def sent(d):
    scope=Q(pk=d.pk)
    if d.group:
        scope |= Q(group=d.group)
    return Deal.objects.filter(scope).filter(Q(stage=SENT)|Q(event__kind=SENT)).exists()

def log(d,kind,text=""):
    Event.objects.create(deal=d,kind=kind,text=text)

def create(x):
    client,title=label(x["client"]),label(x["title"])
    if not client or not title:
        raise ValueError
    for e in Event.objects.filter(kind="Lead title").select_related("deal"):
        if e.deal.client.casefold()==client.casefold() and e.text.casefold()==title.casefold():
            return redirect("/job/"+str(e.deal_id)+"?duplicate=1")
    d=Deal.objects.create(client=client,stage="Сохранено")
    log(d,"Lead title",title)
    log(d,d.stage)
    return redirect("/job/"+str(d.pk))

def rename(x):
    old,new=label(x["original"]),label(x["client"])
    if not old or not new:
        raise ValueError
    for d in Deal.objects.exclude(client=""):
        if label(d.client).casefold()==old.casefold():
            d.client=new
            d.save(update_fields=["client"])
            log(d,"Client",new)
    return redirect("/clients")

def schedule(d,x):
    for field,key in zip(DATES,("follow","deadline")):
        value=x[key]
        if value:
            value=date.fromisoformat(value).isoformat()
        prev=d.event_set.filter(kind=field).order_by("-id").first()
        if value!=(prev.text if prev else ""):
            log(d,field,value)
    if len(x["next_step"])>400:
        raise ValueError
    log(d,"Next action",x["next_step"].strip())

def decorate(d):
    state={}
    d.net=defaultdict(Decimal)
    d.history=sorted(d.event_set.all(),key=lambda e:e.pk)
    for e in d.history:
        state[e.kind]=e.text
        if e.currency:
            d.net[e.currency]+=e.amount if e.kind=="Поступление" else -e.amount
    d.net=dict(d.net)
    d.title=d.job.data["title"] if hasattr(d,"job") else state.get("Lead title","Listing expired")
    from .plan61 import decorate as plan_decorate
    plan_decorate(d)
    d.follow,d.deadline=[state.get(k,"") for k in DATES]
    d.next_step=state.get("Next action","")
    d.sent=SENT in state or d.stage==SENT
    active=d.stage not in CLOSED
    d.due=min((v for v in (d.follow,d.deadline) if v and active),default="")
    d.alert="Overdue" if d.due and d.due<localdate().isoformat() else "Today" if d.due==localdate().isoformat() else ""

def tracked(clients=False):
    from django.db.models import Exists, OuterRef
    rows=Deal.objects.exclude(client="") if clients else Deal.objects.filter(
        ~Q(client="") | ~Q(stage="") | Exists(Event.objects.filter(deal_id=OuterRef("pk")).exclude(kind="Expired source")))
    return rows.select_related("job").defer("job__ai","job__vector").prefetch_related("event_set").order_by("-pk")

def dashboard(q,stages,clients):
    rows=tracked(clients)
    buckets={k:[] for k in stages}
    people={}
    shown=[]
    term=q.get("find","").strip().casefold()
    for d in rows:
        if not (d.client or d.stage or d.event_set.all()) or (clients and not d.client):
            continue
        decorate(d)
        if term not in f"{d.client} {d.title} {d.next_step}".casefold():
            continue
        if q.get("when") in ("Today","Overdue") and d.alert!=q["when"]:
            continue
        if q.get("due") and not d.alert or q.get("sent") and not d.sent:
            continue
        if q.get("stage") and (d.stage or stages[0])!=q["stage"]:
            continue
        shown.append(d)
    shown.sort(key=lambda d:d.due or "9999-12-31")
    for d in shown:
        buckets.setdefault(d.stage or stages[0],[]).append(d)
        if d.client:
            person=people.setdefault(" ".join(d.client.split()).casefold(),dict(name=d.client,rows=[],balance=defaultdict(Decimal)))
            person["rows"].append(d)
            for unit,amount in d.net.items():
                person["balance"][unit]+=amount
    for person in people.values():
        person["balance"]=dict(person["balance"])
    return dict(today_count=sum(d.alert=="Today" for d in shown),
                overdue_count=sum(d.alert=="Overdue" for d in shown),pipeline=buckets.items(),people=people.values(),deals=shown,
                urgent=[d for d in shown if d.alert],filters=q)
