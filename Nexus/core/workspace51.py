"""Explicit opt-in. The laptop owns the canonical records."""
import hashlib,json,re,uuid
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from . import crm,portfolio,finance
from .models import Deal,Event,ImportProgress as State
from .queue import profile

CONFIG='workspace51:config'
def rev(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False).encode()).hexdigest()

from . import plan61,work71

def deal(d,share=False):
    crm.decorate(d)
    item=dict(id=d.pk,title=d.title[:180],client=d.client,stage=d.stage,follow=d.follow,deadline=d.deadline,next_step=d.next_step)
    if share:item.update(steps=d.steps,checkrev=d.checkrev)
    return dict(item,base=rev([item,max((e.pk for e in d.history if e.kind in (finance.INCOME,finance.COST)),default=0)]))

def example(c):
    return dict(id=c['key'],base=rev(c),**{k:c.get(k,'') for k in ('title','tags','link','note','approved')})

def snapshot():
    rows=list(crm.tracked()[:151])
    history=Event.objects.filter(kind__in=(finance.INCOME,finance.COST)).exclude(currency='').order_by('-at','-pk')
    entries=[dict(id=e.pk,deal=e.deal_id,kind=e.kind,currency=e.currency,amount=str(e.amount),day=timezone.localdate(e.at).isoformat()) for e in history[:301]]
    opts=plan61.options()
    deals=[deal(d,opts.get('share')) for d in rows[:150]]
    summary=None
    if opts.get('time'):
        for d,item in zip(rows,deals):item['work71']=work71.performance(d)
        summary=work71.overview(rows[:150],opts.get('weekly'))
    return dict(work71=summary,plan61=bool(opts.get('share')),remind61=bool(opts.get('alerts')),deals=deals,examples=[example(c) for c in profile().data.get('examples',[])],
                payments=entries[:300],moreDeals=len(rows)>150,morePayments=len(entries)>300)

def apply(op):
    from .views import STAGES
    kind,key,x=op['kind'],op['target'],op['fields']
    if kind=='example':
        account=profile()
        cards=account.data.get('examples',[])
        old=next((c for c in cards if c['key']==key),None)
        if key and (not old or rev(old)!=op['base']):raise ValueError
        form={k:x[k] for k in ('title','tags','note','link')}
        # Editing requires renewed approval on the laptop.
        account.data['examples']=portfolio.update(cards,dict(form,key=key))
        account.save(update_fields=['data'])
        return
    if key:
        d=Deal.objects.get(pk=int(key))
        if kind=='timer':
            if not plan61.options().get('time'):raise ValueError
            work71.record(d,x)
            return
        if kind=='tasks':
            if not plan61.options().get('share') or deal(d,True)['checkrev']!=op['base']:raise ValueError
            plan61.save(d,x)
            return
        if deal(d,plan61.options().get('share'))['base']!=op['base']:raise ValueError
    if kind=='payment' and key:
        if x['kind'] not in (finance.INCOME,finance.COST) or not re.fullmatch('[A-Z]{3}',x['currency']) or not re.fullmatch(r'[0-9]{1,12}(\.[0-9]{1,2})?',x['amount']) or Decimal(x['amount'])<=0:raise ValueError
        Event.objects.create(deal=d,kind=x['kind'],currency=x['currency'],amount=x['amount'])
        return
    if kind!='deal' or x['stage'] not in STAGES+['']:raise ValueError
    if not key:
        client,title=crm.label(x['client']),crm.label(x['title'])
        if not title or not client or any(e.text.casefold()==title.casefold() and e.deal.client.casefold()==client.casefold() for e in Event.objects.filter(kind='Lead title').select_related('deal')):raise ValueError
        d=Deal.objects.create(client=client)
        crm.log(d,'Lead title',title)
    if d.client!=crm.label(x['client']):
        d.client=crm.label(x['client'])
        crm.log(d,'Client',d.client)
    if d.stage!=x['stage']:
        if not x['stage'] or (x['stage']==crm.SENT and crm.sent(d)):raise ValueError
        d.stage=x['stage']
        crm.log(d,d.stage)
    crm.schedule(d,x)
    d.save()

@transaction.atomic
def consume(op):
    if not re.fullmatch('[0-9a-f]{32}',op['id']):raise ValueError
    row,created=State.objects.get_or_create(name='ws51:'+op['id'],defaults=dict(fresh='ok'))
    if created:
        try:
            with transaction.atomic():apply(op)
        except (ValueError,KeyError,TypeError,Deal.DoesNotExist,OverflowError):
            row.fresh='conflict'
            row.save()
    return row.fresh

def cycle(remote):
    cfg=State.objects.filter(name=CONFIG).first()
    if not cfg or cfg.fresh not in ('on','clear'):return
    device=cfg.seen['device']
    def call(**kw):return remote('workspace51',dict(device=device,**kw))
    status='retry'
    try:
        if cfg.fresh=='clear':
            if call(clear=True)['ok']:
                State.objects.filter(name='plan61').delete()
                status='cleared'
                State.objects.filter(name=CONFIG,fresh='clear').update(fresh='off',seen={'device':device})
            return
        result=call()
        if cfg.seen.get('owner') and cfg.seen['owner']!=result['owner']:
            status='owner'
            return
        if not result['rev'] and cfg.seen.get('owner'):
            status='owner'
            return
        pending=result['pending']
        issues=[] if pending else result.get('issues',[])
        for op in pending:
            if not State.objects.filter(name=CONFIG,fresh='on').exists():return
            if consume(op)!='ok':issues.append({'kind':op['kind'],'target':op['target']})
        if not State.objects.filter(name=CONFIG,fresh='on').exists():return
        with transaction.atomic():snap=snapshot()
        fingerprint=rev(snap)
        if result['rev'] and not pending and cfg.seen.get('snapshot')==fingerprint and (not snap['remind61'] or cfg.seen.get('day')==timezone.localdate().isoformat()):
            status='conflict' if issues else 'ok'
            return
        if call(owner=result['owner'],rev=result['rev'],snapshot=snap,issues=issues)['ok']:
            State.objects.filter(name=CONFIG,fresh='on').update(seen=dict(device=device,owner=result['owner'],snapshot=fingerprint,day=timezone.localdate().isoformat()))
            status='conflict' if issues else 'ok'
    except Exception:
        status='retry'
    finally:
        State.objects.update_or_create(name='workspace51:last',defaults=dict(fresh=status,seen=dict(at=timezone.now().isoformat())))

def controls(request,data,wake):
    a=request.POST.get('action')
    cfg=State.objects.filter(name=CONFIG).first()
    if request.method=='POST' and a=='plan61' and cfg and cfg.fresh=='on':
        State.objects.update_or_create(name='plan61',defaults=dict(seen=dict(share=request.POST.get('share61')=='on',alerts=request.POST.get('alerts61')=='on',time=request.POST.get('time71')=='on',weekly=request.POST.get('weekly71')=='on' and request.POST.get('time71')=='on')))
        wake.set()
    data['plan61']=plan61.options()
    if request.method=='POST' and a in ('on51','off51','now51','clear51'):
        if a=='on51' and data['configured'] and request.POST.get('consent')=='yes':
            State.objects.update_or_create(name=CONFIG,defaults=dict(fresh='on',seen=cfg.seen if cfg else {'device':uuid.uuid4().hex}))
        elif cfg and (a=='off51' or a=='clear51' and request.POST.get('erase')=='yes'):
            cfg.fresh='off' if a=='off51' else 'clear'
            cfg.save(update_fields=['fresh'])
        wake.set()
        cfg=State.objects.filter(name=CONFIG).first()
    data.update(ws51=cfg.fresh if cfg else '',last51=State.objects.filter(name='workspace51:last').first())
    return a in ('plan61','on51','off51','now51','clear51')
