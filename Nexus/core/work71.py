from calendar import monthrange
from collections import defaultdict
from datetime import datetime,timedelta
from decimal import Decimal
from django.utils import timezone as tz
from . import finance
from .models import Event

def amount(n):
    return format(n,'.2f')

def performance(d):
    minutes=sum(int(e.text) for e in d.history if e.kind==finance.WORK)
    result=dict(minutes=minutes,unit='',net=None,rate=None,plan=None,delta=None,mixed=len(d.net)>1)
    if len(d.net)==1:
        unit,net=next(iter(d.net.items()))
        result.update(unit=unit,net=amount(net),rate=amount(net*60/minutes) if minutes else None)
    e=d.estimate or {}
    if e.get('currency') and e.get('price') and e.get('low') and e.get('high'):
        net=Decimal(e['price'])-Decimal(e.get('cost') or 0)
        low,high=Decimal(e['low']),Decimal(e['high'])
        if high>=low>0:
            lo,hi=sorted((net/low,net/high))
            result['plan']=dict(unit=e['currency'],net=amount(net),lo=amount(lo),hi=amount(hi),hours=amount(high),left=amount(max(0,high-Decimal(minutes)/60)))
            if result['unit']==e['currency']:result['delta']=amount(d.net[e['currency']]-net)
    return result

def overview(rows,weekly=False,today=None):
    today=today or tz.localdate()
    start=today.replace(day=1)
    last=today-timedelta(days=today.weekday()+7)
    end=last+timedelta(days=7)
    cash=defaultdict(lambda:[Decimal(0),Decimal(0)])
    week=defaultdict(lambda:Decimal(0))
    minutes=previous=0
    for e in Event.objects.filter(at__date__range=(min(start,last),today),kind__in=[finance.INCOME,finance.COST,finance.WORK]):
        day=tz.localdate(e.at)
        if e.kind==finance.WORK:
            if last<=day<end:previous+=int(e.text)
            if day>=end:minutes+=int(e.text)
        elif e.currency:
            change=e.amount if e.kind==finance.INCOME else -e.amount
            if day>=start:cash[e.currency][int(day==today)]+=change
            if last<=day<end:week[e.currency]+=change
    forecast=[]
    for unit,(past,current) in sorted(cash.items()):
        projected=past+current+past*(monthrange(today.year,today.month)[1]-today.day)/(today.day-1) if today.day>=8 else None
        forecast.append(dict(unit=unit,net=amount(past+current),projection=amount(projected) if projected is not None else None))
    active=[d for d in rows if d.stage in ('Выиграно','In progress')]
    plans=[performance(d)['plan'] for d in active]
    return dict(date=today.isoformat(),minutes=minutes,active=len(active),unknown=plans.count(None),
                remaining=amount(sum((Decimal(p['left']) for p in plans if p),Decimal(0))),
                desktop=bool(finance.active()),forecast=forecast,
                week=dict(start=last.isoformat(),end=(end-timedelta(days=1)).isoformat(),minutes=previous,
                          net={k:amount(v) for k,v in week.items()}) if weekly else None)

def record(d,x):
    start,stop=[datetime.fromisoformat(x[k].replace('Z','+00:00')) for k in ('start','stop')]
    if tz.is_naive(start) or tz.is_naive(stop) or not timedelta(seconds=1)<=stop-start<=timedelta(hours=24) or stop>tz.now()+timedelta(minutes=5):raise ValueError
    if finance.active() or Event.objects.filter(kind__in=[finance.WORK,'Timer stopped'],at__range=(start,stop)).exists():raise ValueError
    Event.objects.create(deal=d,kind=finance.WORK,text=str(max(1,round((stop-start).total_seconds()/60))),at=stop)
