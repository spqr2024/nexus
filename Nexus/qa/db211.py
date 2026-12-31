import os,sqlite3,tempfile,subprocess,sys,pathlib,shutil
P=pathlib.Path
root=P(sys.argv[1]).resolve()
sys.path.insert(0,str(root))
from windows import desktop as d
with tempfile.TemporaryDirectory() as temp:
 d.ROOT=P(temp)
 d.DB=d.ROOT/'nexus.sqlite3'
 os.environ['NEXUS_DB']=str(d.DB)
 d.APP=root
 d.manage('migrate','core','0001','--noinput')
 with sqlite3.connect(d.DB) as c:
  c.execute("insert into core_profile values(1,'{}','g','e',0,0,'','{}','')")
  c.execute("insert into core_deal values(1,'stage','client','','{}',CURRENT_TIMESTAMP)")
  for k in ['Версия','Поступление','Заметка']:
   c.execute("insert into core_event(kind,text,currency,amount,at,deal_id) values(?,?,'USD',100,CURRENT_TIMESTAMP,1)",(k,'test'))
 from unittest.mock import patch
 with patch.object(d.shutil,"disk_usage",return_value=__import__("types").SimpleNamespace(free=0)):
  try:d.prepare_db()
  except RuntimeError:print("Low disk rejected")
  else:raise AssertionError
 with patch.object(d,"manage",side_effect=InterruptedError):
  try:d.prepare_db()
  except InterruptedError:print("Interrupted after staging")
  else:raise AssertionError
 with sqlite3.connect(d.DB) as c:
  assert c.execute("select count(*) from core_event").fetchone()==(3,)
  assert not c.execute("select 1 from sqlite_master where name='core_importprogress'").fetchone()
 d.prepare_db()
 with sqlite3.connect(d.DB) as c:
  assert c.execute("select count(*) from core_event").fetchone()==(3,)
  assert c.execute("select count(*) from core_importprogress").fetchone()==(0,)
  c.execute("insert into core_event(kind,text,currency,amount,at,deal_id) values('Версия','new','',0,CURRENT_TIMESTAMP,1)")
 subprocess.run([sys.executable,str(P(sys.argv[2])/'manage.py'),'shell','-c','from core.models import Event; assert Event.objects.filter(text="new").exists()'],check=True)
 with sqlite3.connect(d.DB) as c:
  assert c.execute('select count(*) from core_event').fetchone()==(4,)
  c.execute('update core_event set deal_id=99')
 try:d.prepare_db()
 except (ValueError,RuntimeError):print('FK rejected')
 else:raise AssertionError
