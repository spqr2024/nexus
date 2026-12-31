import calendar,json
from datetime import date,timedelta
from decimal import Decimal
from django.utils.timezone import localdate
from .models import Event,ImportProgress
KIND='Checklist61'
def options():
    row=ImportProgress.objects.filter(name='plan61').first()
    return row.seen if row else {}

def decorate(d):
    e=next((e for e in reversed(d.history) if e.kind==KIND),None)
    d.checkrev=str(e.pk if e else 0)
    d.steps=json.loads(e.text) if e else []
    d.done61=sum(t['done'] for t in d.steps)
    d.percent61=round(100*d.done61/len(d.steps)) if d.steps else 0
    d.slots61=d.steps+[{} for _ in range(12-len(d.steps))]

def save(d,x):
    rows=[]
    for i in range(12):
        title=x.get(f't{i}','').strip()
        due=x.get(f'd{i}','')
        if not title:continue
        if len(title)>90 or (due and not 2000<=date.fromisoformat(due).year<=2100):raise ValueError
        rows.append(dict(title=title,done=x.get(f'c{i}')=='on',due=due))
    if rows!=d.steps:
        Event.objects.create(deal=d,kind=KIND,text=json.dumps(rows,ensure_ascii=False))

def month(rows,value):
    today=localdate()
    try:
        first=date.fromisoformat(value+'-01')
        if not 1900<=first.year<=2199:raise ValueError
    except (ValueError,TypeError):first=today.replace(day=1)
    items={}
    for d in rows:
        if d.stage in ('Проиграно','Пропущено','Paid'):continue
        for day,label in [(d.deadline,d.title),(d.follow,'↗ '+d.title)]+[(t['due'],t['title']) for t in d.steps if not t['done']]:
            if day:items.setdefault(day,[]).append((d.pk,label))
    days=[dict(date=k,now=k==today,late=k<today,items=items.get(k.isoformat(),[]),outside=k.month!=first.month) for k in calendar.Calendar().itermonthdates(first.year,first.month)]
    return dict(days=days,current=first,prev=first-timedelta(days=1),next=first+timedelta(days=32))

def finance(events):
    groups={}
    for e in events:
        if e.currency and e.kind in ('Поступление','Расход'):
            k=localdate(e.at).strftime('%Y-%m')
            pair=groups.setdefault(e.currency,{}).setdefault(k,[Decimal(0),Decimal(0)])
            pair[int(e.kind=='Расход')]+=e.amount
    for unit,months in sorted(groups.items()):
        scale=max(Decimal(1),max(max(v) for v in months.values()))
        yield unit,[(k,a,b,a-b,round(a*100/scale),round(b*100/scale),round(100*(a-b)/a,1) if a else '—') for k,(a,b) in sorted(months.items(),reverse=True)]
