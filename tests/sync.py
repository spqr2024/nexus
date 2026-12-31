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
 c=Client(HTTP_HOST='127.0.0.1',REMOTE_ADDR='127.0.0.1',enforce_csrf_checks=True)
 url='/monitoring?mode=journal'
 items=[]
 def read(action):
  assert action=='journal'
  return {'items':items}
 def get():
  r=c.get(url)
  assert r.status_code==200
  return r.content.decode()
 def form():
  tag=BeautifulSoup(get(),'html.parser').select_one('input[name=revision]').parent
  return {**{t['name']:t.get('value','') for t in tag.select('input')},'action':'import17'}
 def post(data):
  r=c.post(url,data)
  assert r.status_code==200,r.status_code
  return r.content.decode()
 from uuid import uuid4
 calls=[]
 def server(action,payload=None):
  if action=='journal':return {'items':items}
  assert action=='journal-sync'
  assert set(payload)=={'state','expected','uid','rev','code','src'}
  calls.append(payload)
  rev=str(uuid4())
  if payload['expected']=='new':
   items.append(dict(src=payload['src'],code=payload['code'],state=payload['state'],uid=payload['uid'],rev=rev))
  else:
   item=next(x for x in items if x['code']==payload['code'] and x['src']==payload['src'])
   assert item['state']==payload['expected'] and item.get('rev','')==payload['rev']
   item.update(state=payload['state'],rev=rev)
  return {'saved':True,'rev':rev}
 def press(action):
  doc=BeautifulSoup(get(),'html.parser')
  btn=doc.select_one('button[value="'+action+'"]')
  assert btn,action
  return {**{i['name']:i.get('value','') for i in btn.parent.select('input')},'action':action}
 with patch.object(cloud,'settings',return_value=('https://example.invalid','demo')),patch.object(cloud,'remote',side_effect=server):
  d=Deal.objects.create(stage=cloud.STATES17['sent'],client='Private')
  params=dict(press('publish'),src='hunt')
  assert 'синхронизирован' in post(params)
  assert 'изменилась' in post(params) and len(calls)==1
  assert 'Private' not in str(calls)
  d.stage=cloud.STATES17['won'];d.save()
  stale=press('push')
  items[0]['state']='lost'
  assert 'изменилась' in post(stale) and len(calls)==1
  assert 'расходятся' in get()
  items[0]['state']='sent'
  assert 'синхронизирован' in post(press('push'))
  assert items[0]['state']=='won'
  items[0].update(state='lost',rev=str(uuid4()))
  post(press('import17'));d.refresh_from_db()
  assert d.stage==cloud.STATES17['lost']
  items.clear()
  assert 'Удаления не переносятся' in get()
  d2=Deal.objects.create(stage=cloud.STATES17['sent'])
  items.append(dict(src='hunt',code='a1',state='sent'))
  assert 'синхронизирован' in post(dict(press('bind'),deal=d2.pk))
  assert Deal.objects.count()==2
  d3=Deal.objects.create(stage=cloud.STATES17['sent'])
  def lost_ack(a,p=None):
   r=server(a,p)
   if p:raise cloud.requests.Timeout()
   return r
  with patch.object(cloud,'remote',side_effect=lost_ack):
   assert 'Ошибка' in post(dict(press('publish'),src='hunt'))
  assert 'синхронизирован' in post(press('align'))
  assert len(items)==2 and Deal.objects.count()==3
  d4=Deal.objects.create(stage=cloud.STATES17['sent'])
  def offline(a,p=None):
   if p:raise cloud.requests.Timeout()
   return server(a)
  with patch.object(cloud,'remote',side_effect=offline):
   assert 'Ошибка' in post(dict(press('publish'),src='hunt'))
  retry=press('retry')
  assert 'синхронизирован' in post(retry)
  assert retry['key']=='hunt-'+items[-1]['code']
  assert len(items)==3
 print('Bidirectional sync, conflict, deletion, linking, offline retry and lost ACK OK')
 with patch.object(cloud,'settings',return_value=('https://example.invalid','demo')),patch.object(cloud,'remote',side_effect=server):
  items[0]['state']='won'
  d3.stage=cloud.STATES17['lost'];d3.save()
  cloud.sync_cycle()
  assert items[1]['state']=='sent'
  assert c.post(url,{'action':'enable2'}).status_code==403
  post(dict(press('disable2') if cloud.sync_enabled() else press('enable2')))
  cloud.sync_cycle()
  d2.refresh_from_db()
  assert d2.stage==cloud.STATES17['won'] and items[1]['state']=='lost'
  n=len(calls);cloud.sync_cycle();assert len(calls)==n
  items[0].update(state='done',time=1,revenue=400)
  items.append(dict(src='hunt',state='sent',code='untouched'))
  items[2]['state']='won';d4.stage=cloud.STATES17['lost'];d4.save()
  cloud.sync_cycle()
  d2.refresh_from_db();d4.refresh_from_db()
  assert d2.stage==cloud.STATES17['won'] and not d2.event_set.filter(kind__in=['Поступление','Work minutes']).exists() and d2.event_set.count()==1
  assert Deal.objects.count()==4 and items[2]['state']=='won' and d4.stage==cloud.STATES17['lost']
  with patch.object(cloud,'remote',side_effect=cloud.requests.Timeout()):cloud.sync_cycle()
  assert ImportProgress.objects.get(pk='sync2:last').fresh=='retry'
  cloud.sync_cycle()
  assert ImportProgress.objects.get(pk='sync2:last').fresh=='ok'
  post(press('disable2'));assert not cloud.sync_enabled()
 print('Auto sync both directions, disabled, conflict, retry, no new deals or payments OK')
