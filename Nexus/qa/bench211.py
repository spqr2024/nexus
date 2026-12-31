import os,sys,time,statistics,random,resource,hashlib,gc
os.environ['DJANGO_SETTINGS_MODULE']='settings'
import django
django.setup()
from core.models import Job,Deal,Profile,now
from core.sources import J
from django.test import Client
from django.db import connection
from django.test.utils import CaptureQueriesContext,setup_test_environment
setup_test_environment()
n=int(sys.argv[1])
if sys.argv[2]=='seed':
 assert not Job.objects.exists()
 rng=random.Random(211)
 def vec():
  return dict(rows=[[round(rng.uniform(-1,1),5) for _ in range(1024)]],dim=1024,model="qwen3",digest="test")
 if not Profile.objects.exists():Profile.objects.create(pk=1,search=vec(),data=dict(country="UA",skills="Python, Telegram, CRM, React"))
 for i in range(0,n,100):
  ds=Deal.objects.bulk_create([Deal() for _ in range(100)])
  Job.objects.bulk_create([Job(src=J,deal=d,key=str(d.pk),vector=vec(),data=dict(title=rng.choice(["Build CRM","Develop Python","React","Telegram bot","Research"])+str(d.pk),body=' '.join(rng.choices('write design build data feature analytics service release check store site web app tools release automation testing'.split(),k=80)),geo="Worldwide",zone="",kind="Контракт",company="Demo",published=now().isoformat())) for d in ds])
else:
 c=Client(HTTP_HOST='127.0.0.1')
 path='/feed'+('?semantic=on' if sys.argv[2]=='semantic' else '')
 times=[]
 for i in range(11):
  gc.collect()
  with CaptureQueriesContext(connection) as log:
   start=time.perf_counter()
   r=c.get(path)
   elapsed=time.perf_counter()-start
   assert r.status_code==200 and r.context['count']==n
   ids=[j.pk for j in r.context['items']]
   if i:assert ids==ref
   else:ref=ids
   times.append(elapsed*1000)
   del r
 print(n,sys.argv[2],round(statistics.median(times[1:])),round(max(times[1:])),round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024),len(log),ref,flush=True)
