import os,sys,subprocess,tempfile
from pathlib import Path
from unittest.mock import patch
import django
from django.core.management import call_command
from django.db import connection
from django.test import Client
from bs4 import BeautifulSoup
with tempfile.TemporaryDirectory() as tmp:
 db=Path(tmp)/'pilot.sqlite3'
 os.environ.update(DJANGO_SETTINGS_MODULE='settings',NEXUS_DB=str(db),NEXUS_PILOT='1')
 django.setup()
 from core.models import Deal,Profile,Event,ImportProgress
 from core import cloud
 from core.recovery import Vault
 call_command('migrate',interactive=False,verbosity=0)
 from core import workspace51 as w
 from types import SimpleNamespace
 from uuid import uuid4
 state=dict(owner='abc',rev='',pending=[],issues=[])
 def remote(route,b):
  assert route=='workspace51'
  if b.get('clear'):state.clear();return dict(ok=True)
  if 'snapshot' not in b:return state
  assert state['rev']==b['rev']
  state.update(snapshot=b['snapshot'],pending=[],issues=b['issues'],rev=uuid4().hex)
  return dict(ok=True)
 def send(kind,target,base,**fields):
  state['pending'].append(dict(id=uuid4().hex,kind=kind,target=target,base=base,fields=fields))
 def control(action,**kw):
  w.controls(SimpleNamespace(method='POST',POST=dict(action=action,**kw)),dict(configured=True),cloud._sync_wake)
 control('on51')
 w.cycle(remote)
 assert not state['rev']
 control('on51',consent='yes')
 w.cycle(remote)
 assert state['rev']
 x=dict(title='Demo',client='Test',stage='In progress',follow='',deadline='2027-01-01',next_step='Review')
 send('deal','','',**x)
 send('example','','',title='Demo',tags='Python',link='https://github.com/spqr2024',note='Demo')
 w.cycle(remote)
 assert not state['issues'] and len(state['snapshot']['examples'])==1
 d=state['snapshot']['deals'][0]
 assert d['client']=='Test'
 send('payment',str(d['id']),d['base'],**dict(amount='23.75',currency='USD'))
 state['pending'][0]['fields']['kind']='Поступление'
 def lost(route,b):
  if 'snapshot' in b:raise ValueError
  return remote(route,b)
 w.cycle(lost);w.cycle(remote)
 assert Event.objects.filter(currency='USD').count()==1 and state['snapshot']['payments'][0]['amount']=='23.75'
 d=state['snapshot']['deals'][0]
 send('deal',str(d['id']),d['base'],**x)
 Deal.objects.filter(pk=d['id']).update(client='New')
 w.cycle(remote)
 assert state['issues'] and state['snapshot']['deals'][0]['client']=='New'
 from core import plan61
 from datetime import date
 control('plan61',share61='on',alerts61='on')
 w.cycle(remote)
 d=state['snapshot']['deals'][0]
 assert d['steps']==[] and d['checkrev']=='0'
 send('tasks',str(d['id']),'0',t0='Design',d0='2027-01-01',c0='on',t1='Testing',d1='2027-01-03')
 w.cycle(remote)
 d=state['snapshot']['deals'][0]
 assert d['steps'][0]['done'] and len(d['steps'])==2
 send('tasks',str(d['id']),'0',t0='overwrite')
 w.cycle(remote)
 assert state['issues'] and len(state['snapshot']['deals'][0]['steps'])==2
 client=Client(HTTP_HOST='127.0.0.1',REMOTE_ADDR='127.0.0.1')
 job='/job/'+str(d['id'])
 for path,needle in [(job,'Testing'),('/crm?month61=2027-01','50%'),('/finance','Денежный поток')]:
  r=client.get(path)
  assert r.status_code==200 and needle in r.content.decode(),(path,r.status_code)
 assert client.post(job,dict(deal=d['id'],action='check61',revision61=d['checkrev'],t0='Review')).status_code==302
 w.cycle(remote)
 assert state['snapshot']['deals'][0]['steps'][0]['title']=='Review'
 control('plan61')
 w.cycle(remote)
 assert 'steps' not in state['snapshot']['deals'][0] and not state['snapshot']['remind61']
 print('PASS RC6 tasks, stale edit, board, calendar, finance, opt out')
 from core import work71,finance,crm
 from datetime import timedelta
 from django.utils import timezone
 assert not state['snapshot']['work71']
 control('plan61',time71='on',weekly71='on')
 w.cycle(remote)
 assert state['snapshot']['work71']['week']
 deal=Deal.objects.get(pk=d['id'])
 assert client.post(job,dict(action='plan71',deal=d['id'],prior71='{}',price='80',low='2',high='4',currency='USD',cost='10')).status_code==302
 deal.refresh_from_db()
 assert deal.estimate['price']=='80'
 stop=timezone.now()-timedelta(minutes=30)
 send('timer',str(d['id']),'',start=(stop-timedelta(hours=1)).isoformat(),stop=stop.isoformat())
 w.cycle(lost);w.cycle(remote)
 a=state['snapshot']['deals'][0]['work71']
 assert a['rate']=='23.75' and a['minutes']==60 and a['plan']['lo']=='17.50' and a['delta']=='-46.25',a
 send('timer',str(d['id']),'',start=(stop-timedelta(hours=1)).isoformat(),stop=stop.isoformat())
 w.cycle(remote)
 assert state['issues'] and Event.objects.filter(kind=finance.WORK).count()==1
 Event.objects.create(kind='Расход',currency='EUR',amount=1,deal=deal)
 crm.decorate(deal)
 assert work71.performance(deal)['rate'] is None
 day=date(2024,2,1)
 from datetime import datetime,time
 Event.objects.create(kind='Поступление',currency='USD',amount=70,deal=deal,at=timezone.make_aware(datetime.combine(day,time(12))))
 assert work71.overview([deal],today=day)['forecast'][0]['projection'] is None
 assert work71.overview([deal],today=date(2024,2,8))['forecast'][0]['projection']=='280.00'
 control('plan61');w.cycle(remote)
 assert state['snapshot']['work71'] is None
 print('RC7 time retry/overlap, opt-in, currencies, estimate, February forecast PASS')
 control('off51');w.cycle(lambda *a:1/0)
 control('clear51',erase='yes');w.cycle(remote)
 assert not state and Deal.objects.count()==1
 print('PASS opt-in, CRM, projects, samples, payment retry, conflict, pause and erase')
