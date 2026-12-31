from datetime import timedelta, datetime
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from django.test import TestCase,Client
from django.utils.timezone import localdate,make_aware
from . import insights as ins,finance,crm,queue
from .models import Event,Deal,Task,Job,now
from .policy import J,OWN

class StudioTests(TestCase):
    def setUp(self):
        self.client=Client(HTTP_HOST="localhost")
        self.d=Deal.objects.create(stage="Сохранено",client="Private")
    def event(self,kind,days=0,amount=0,unit="",deal=None,text=""):
        return Event.objects.create(deal=deal or self.d,kind=kind,at=now()-timedelta(days=days),currency=unit,amount=amount,text=text)
    def report(self,**params):
        return self.client.get('/overview',params).context['ins']
    def test_heat(self):
        self.event(crm.SENT)
        self.event(crm.SENT,8)
        r=self.report(days="7")
        self.assertEqual(sum(v for _,h in r["heat"] for _,v,_ in h),1)
    def test_publications(self):
        for s in (J,OWN):
            Job.objects.create(src=s,deal=Deal.objects.create(),data=dict(published=now().isoformat()))
        self.assertEqual(sum(v for _,h in self.report()["pubs"] for _,v,_ in h),1)
    def test_funnel(self):
        self.event(crm.SENT)
        self.event(crm.SENT)
        self.event(finance.INCOME,amount=50,unit="EUR")
        self.assertEqual([len(r["ids"]) for r in self.report()["levels"]],[1,0,0,0])
        self.event("Выиграно")
        self.assertEqual([len(r["ids"]) for r in self.report()["levels"]],[1,1,1,1])
    def test_tag(self):
        self.event("Lead title",text="App")
        self.event(crm.SENT)
        self.event(finance.INCOME,amount="17.12",unit="USD")
        self.event(finance.COST,amount="2.01",unit="USD")
        self.assertEqual(self.client.post('/crm',dict(action="classify",deal=self.d.pk,channel="Upwork",field="Боты")).status_code,302)
        r=self.report()
        self.assertEqual(r["platforms"][0]["name"],"Upwork")
        self.assertEqual(r["cats"][0]["name"],"Боты")
        self.assertEqual(r["cats"][0]["net"],Decimal("15.11"))
        self.assertEqual(list(self.client.get('/finance').context['ledger']['channels'])[0]['name'],"Upwork")
    def test_real_source(self):
        Job.objects.create(src=J,data={},deal=self.d)
        self.assertRaises(ValueError,ins.tag,self.d,{"channel":"Upwork"})
    def test_no_rank(self):
        rows=self.report()["platforms"]
        self.assertEqual(len(rows),22)
        self.assertFalse(any("rank" in r for r in rows))
    def test_calendar(self):
        self.event(finance.COST,amount="7.28",unit="EUR")
        self.event(finance.INCOME,amount="2.10",unit="EUR")
        self.event(finance.INCOME,amount="100",unit="USD")
        c=ins.progress({"calunit":"EUR"},"EUR")
        self.assertEqual(c["days"][localdate().day-1]["net"],Decimal("-5.18"))
        self.assertIsNone(c["forecast"])
    def test_forecast(self):
        today=localdate()
        self.event("Lead title",days=31)
        for n in (1,2,3):self.event(finance.INCOME,days=n,amount=100,unit="USD")
        c=ins.progress({},"USD")
        self.assertEqual(c["forecast"],c["net"]+10*c["remaining"])
        self.assertIsNone(ins.progress({"month":"2020-02"},"USD")["forecast"])
    def test_leap(self):
        self.assertEqual(len(ins.progress({"month":"2024-02"},"")["days"]),29)
    def test_timing(self):
        with TemporaryDirectory() as d,patch("core.insights.timing_path",return_value=Path(d)/"t.json"):
            for n in [1,7,2]:ins.record_time("analysis",n)
            self.assertEqual(ins.monitor(queue.profile())["samples"],[("Анализ",3,2)])
    def test_queue(self):
        queue.enqueue('probe')
        self.assertEqual(ins.monitor(queue.profile())['queue'],1)
        self.assertEqual(self.client.get('/pulse/live',REMOTE_ADDR='192.0.2.1').status_code,403)
    def test_activity(self):
        self.event("Заметка",text="not-in-pulse")
        r=self.client.get('/pulse/live')
        self.assertContains(r,"Заметка")
        self.assertNotContains(r,"not-in-pulse")
    def move(self,stage,before="Сохранено"):
        return self.client.post('/crm',dict(deal=self.d.pk,stage=stage,before=before,kanban="1",action="stage"))
    def test_move(self):
        self.event("Версия",text="v1")
        self.assertIn("#board",self.move(crm.SENT).url)
        self.assertEqual(self.d.event_set.get(kind=crm.SENT).text,"v1")
        self.assertIn("changed",self.move("Ответ").url)
        self.assertIn("duplicate",self.move(crm.SENT,crm.SENT).url)
    def test_csrf(self):
        self.assertEqual(Client(HTTP_HOST="localhost",enforce_csrf_checks=True).post('/crm',dict(deal=self.d.pk,action="stage",stage="Ответ")).status_code,403)
    def test_widgets(self):
        self.assertContains(self.client.get("/overview"),'id="widgets31"')
        self.assertContains(self.client.get("/crm"),'id="board"')
