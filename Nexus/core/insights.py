"""Nexus 3.1. Calendar and conversion reports built from local records."""
import calendar
import json
import os
from collections import Counter, defaultdict
from datetime import date, timedelta, datetime
from decimal import Decimal
from pathlib import Path
from statistics import median
from django.db import connection
from django.db.models import Count
from django.utils.timezone import localdate,localtime
from .models import Event,Job,Source,Task,now
from .policy import J,H,OWN
from . import finance,crm

PLATFORMS = [J,H,"Freelancehunt","Upwork","Freelancer.com","PeoplePerHour",
    "freelancermap","Guru","Contra","Workana","Fiverr","Malt","Twine","Toptal",
    "Get on Board","Startup Jobs","We Work Remotely","Remote OK",
    "Real Work From Anywhere","Remotive","Remote First Jobs","RemoteJobs.org"]
FIELDS = ["Сайты","Лендинги","Автоматизация","Боты","Приложения","API и интеграции",
          "Аналитика данных","Дизайн","Другое"]
CHANNEL="Площадка сделки"
FIELD="Специализация"
UNSET="Без категории"


def labels(kind):
    return dict(Event.objects.filter(kind=kind).order_by("pk").values_list("deal_id","text"))


def tag(deal, data):
    channel,field = data.get("channel",""),data.get("field","")
    if field and field not in FIELDS or channel and channel not in PLATFORMS:
        raise ValueError()
    source=getattr(getattr(deal,"job",None),"src",None)
    if channel and (source not in (None,OWN) or deal.event_set.filter(kind="Expired source").exists()):
        raise ValueError()
    for kind,value in [(CHANNEL,channel),(FIELD,field)]:
        previous=deal.event_set.filter(kind=kind).order_by("-pk").first()
        if value != (previous.text if previous else ""):
            crm.log(deal,kind,value)


def timing_path():
    db=str(connection.settings_dict["NAME"])
    if db==":memory:" or db.startswith("file:"):
        return None
    return Path(db+".timings.json")


def timings():
    path=timing_path()
    try:
        rows=json.loads(path.read_text(encoding="utf8")) if path else []
        return [r for r in rows if isinstance(r,list) and len(r)==3 and
                r[0] in ("analysis","query","index") and isinstance(r[1],(float,int))
                and isinstance(r[2],str)][-100:]
    except (OSError,ValueError,TypeError):
        return []


def record_time(action,seconds):
    if action not in ("analysis","query","index"):
        return
    try:
        path=timing_path()
        if not path:
            return
        tmp=path.with_suffix(".tmp")
        rows=timings()+[[action,round(seconds,3),now().isoformat()]]
        tmp.write_text(json.dumps(rows[-100:]),encoding="utf8")
        os.replace(tmp,path)
    except OSError:
        pass


def monitor(p):
    tasks=Task.objects.filter(action__in=["analysis","query","index","probe"])
    counts=Counter()
    for row in tasks.values("state").annotate(n=Count("id")):
        counts[row["state"]]+=row["n"]
    wait,run,done,cancel="Очередь","В работе","Готово","Отменено"
    timings_by=defaultdict(list)
    for action,seconds,at in timings():
        timings_by[action].append(seconds)
    samples=[]
    for action,name in [("analysis","Анализ"),("index","Индекс"),("query","Запрос")]:
        values=timings_by[action]
        if values:
            samples.append((name,len(values),round(median(values),3)))
    return dict(queue=counts[wait],running=counts[run],done=counts[done],
                errors=sum(n for k,n in counts.items() if k not in (wait,run,done,cancel)),
                samples=samples,diagnostics=p.diagnostics,paused=p.paused,models=(p.gen,p.emb))


def activity():
    rows=[]
    for pk,at,src in Job.objects.order_by("-first","-pk").values_list("deal_id","first","src")[:25]:
        rows.append((at,pk,"Импорт · "+src))
    for pk,at,kind in Event.objects.order_by("-at","-pk").values_list("deal_id","at","kind")[:25]:
        rows.append((at,pk,kind))
    for src,at in Source.objects.exclude(success=None).values_list("name","success"):
        rows.append((at,None,"Синхронизация · "+src))
    return sorted(rows,key=lambda r:r[0],reverse=True)[:25]


def progress(query,unit):
    today=localdate()
    try:
        month=date.fromisoformat(query.get("month","")+"-01")
        if not 2000<=month.year<=today.year+1:
            raise ValueError()
    except ValueError:
        month=today.replace(day=1)
    end=month.replace(day=calendar.monthrange(month.year,month.month)[1])
    payments=Event.objects.filter(kind__in=[finance.INCOME,finance.COST]).exclude(currency="")
    units=sorted(set(payments.values_list("currency",flat=True)))
    if unit not in units:
        unit=units[0] if units else ""
    ledger=defaultdict(lambda:[Decimal(0),Decimal(0),[]])
    history=Counter()
    earliest=Job.objects.order_by("first").values_list("first",flat=True).first()
    first_event=Event.objects.order_by("at").values_list("at",flat=True).first()
    start=min([today]+[localdate(x) for x in (first_event,earliest) if x])
    for at,kind,amount,pk in payments.filter(currency=unit,at__date__gte=min(month,today-timedelta(days=30))).order_by("at").values_list("at","kind","amount","deal_id"):
        day=localdate(at)
        sign=1 if kind==finance.INCOME else -1
        if today-timedelta(days=30)<=day<today:
            history[day]+=sign*amount
        if month<=day<=end:
            bucket=ledger[day]
            bucket[kind==finance.COST]+=amount
            bucket[2].append((pk,sign*amount))
    days=[]
    total=Decimal(0)
    for i in range(end.day):
        day=month+timedelta(days=i)
        inc,cost,rows=ledger[day]
        total+=inc-cost
        days.append(dict(day=day,inc=inc,cost=cost,net=inc-cost,rows=rows,today=day==today))
    forecast=None
    n=min(30,(today-start).days)
    remaining=calendar.monthrange(today.year,today.month)[1]-today.day
    if month==today.replace(day=1) and n>=7 and len(history)>=3:
        forecast=total+sum(history.values())*remaining/n
    return dict(month=month,blank=range(month.weekday()),days=days,net=total,
                units=units,unit=unit,forecast=forecast,n=n,active=len(history),remaining=remaining)


def report(dash,query):
    from .strategy import outcomes
    start,end=dash["start"],dash["end"]
    period=Event.objects.filter(at__date__range=(start,end))
    hourly=Counter()
    for stamp in period.filter(kind=crm.SENT).values_list("at",flat=True):
        t=localtime(stamp)
        hourly[t.weekday(),t.hour]+=1
    published=Counter()
    for raw in Job.objects.filter(status="active").exclude(src=OWN).values_list("data__published",flat=True).iterator():
        try:
            ts=datetime.fromisoformat(raw)
            if ts.tzinfo is None:
                continue
            t=localtime(ts)
            if start<=t.date()<=end and ts<=now():
                published[t.weekday(),t.hour]+=1
        except (TypeError,ValueError,OverflowError):
            continue
    top=max(published.values(),default=0)
    peak=max(hourly.values(),default=0)
    heat=[(name,[(hour,hourly[d,hour],round(100*hourly[d,hour]/max(peak,1)))
                for hour in range(24)]) for d,name in enumerate("Пн Вт Ср Чт Пт Сб Вс".split())]
    pubs=[(name,[(hour,published[d,hour],round(100*published[d,hour]/max(top,1)))
                for hour in range(24)]) for d,name in enumerate("Пн Вт Ср Чт Пт Сб Вс".split())]
    fields=labels(FIELD)
    channels=labels(CHANNEL)
    expired=set(Event.objects.filter(kind="Expired source").values_list("deal_id",flat=True))
    def bucket():
        return dict(sent=0,reply=0,won=0,paid=0,net=Decimal(0),transactions=0)
    groups=defaultdict(bucket)
    categories=defaultdict(bucket)
    funnel=[[],[],[],[]]
    for row in outcomes(start,end):
        pk=row["first_deal"]
        for obj in (groups[row["src"]],categories[fields.get(pk) or UNSET]):
            obj["sent"]+=1
            obj["reply"]+=row["replied"]
            obj["won"]+=row["won"]
            obj["paid"]+=row["paid"]
        for i,flag in enumerate((True,row["replied"],row["won"],row["won"] and row["paid"])):
            if flag:
                funnel[i].append(pk)
    unit=dash["currency"]
    if unit:
        for pk,src,kind,amount in period.filter(currency=unit,kind__in=[finance.INCOME,finance.COST]).values_list("deal_id","deal__job__src","kind","amount"):
            channel=src if src and src!=OWN else (H if pk in expired else channels.get(pk) or src or "Manual")
            for obj in (groups[channel],categories[fields.get(pk) or UNSET]):
                obj["net"]+=amount if kind==finance.INCOME else -amount
                obj["transactions"]+=1
    def complete(name,obj):
        obj["name"]=name
        obj["rate"]=round(100*obj["paid"]/obj["sent"],1) if obj["sent"] else None
        return obj
    platforms=[complete(name,groups[name]) for name in PLATFORMS]
    platforms.sort(key=lambda r:(-r["paid"],-r["won"],-r["reply"],-r["sent"]))
    rank=0
    for idx,row in enumerate(platforms):
        if row["sent"]:
            if not idx or any(platforms[idx-1][k]!=row[k] for k in ("sent","reply","paid","won")):
                rank=idx+1
            row["rank"]=rank
    other=[complete(k,v) for k,v in groups.items() if k not in PLATFORMS]
    cats=[complete(k,v) for k,v in categories.items()]
    cats.sort(key=lambda r:-r["net"])
    limit=max([abs(r["net"]) for r in cats]+[Decimal("0.01")])
    for row in cats:
        row["width"]=round(abs(row["net"])*100/limit)
    levels=[]
    for i,name in enumerate(["Отправлено","Ответили","Выиграно","Выиграно и оплачено"]):
        levels.append(dict(name=name,ids=funnel[i],width=round(len(funnel[i])*100/max(1,len(funnel[0]))),
            lost=len(funnel[i-1])-len(funnel[i]) if i else 0))
    return dict(pubs=pubs,top=top,heat=heat,peak=peak,levels=levels,platforms=platforms,other=other,cats=cats,
        hours=range(24),cash=progress(query,query.get("calunit",unit)))
