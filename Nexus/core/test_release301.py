from django.test import TestCase,Client
from . import finance,crm,queue
from .models import Event,Deal,Source,Job,Task,now
from .dashboard import overview
from .policy import J
from datetime import timedelta
from unittest.mock import patch

class Audit301(TestCase):
    def setUp(self):
        self.client=Client(HTTP_HOST="localhost")
        self.d=Deal.objects.create()
    def cash(self,kind,amount,currency="EUR",age=0):
        Event.objects.create(kind=kind,deal=self.d,amount=amount,currency=currency,at=now()-timedelta(days=age))
    def test_blank_cash(self):
        self.assertEqual(self.client.get("/finance").context["ledger"]["totals"],{})
    def test_only_eur(self):
        self.cash(finance.INCOME,55)
        self.assertEqual(list(self.client.get("/finance").context["ledger"]["totals"]),["EUR"])
    def test_prefer_current(self):
        self.cash(finance.INCOME,10,"EUR",10)
        self.cash(finance.INCOME,30,"USD")
        self.assertEqual(overview({"days":"7"})["currency"],"USD")
    def test_no_denominator(self):
        a=overview({})["cards"][2]
        self.assertTrue(all(v is None for v in a["trend"]))
    def test_preserve_period(self):
        r=self.client.post("/overview",dict(action="overview_sync",src=J,days="7",currency="EUR"))
        self.assertEqual(r.url,"/overview?days=7&currency=EUR#imports")
    def test_missing_listing(self):
        r=self.client.post("/job/1",dict(action="estimate",deal=self.d.pk))
        self.assertIn(r.status_code,(400,404))
    def test_duplicate_group_versions(self):
        Event.objects.create(kind="Версия",deal=self.d,text="saved")
        Event.objects.create(kind=crm.SENT,deal=self.d)
        r=self.client.get("/proposals")
        self.assertEqual(len(r.context["proposals"]),1)
    def test_cash_cost_only(self):
        self.cash(finance.COST,23)
        self.assertEqual(overview({})["net"],"-23.00")
    def test_exact_balance(self):
        self.cash(finance.INCOME,"125.45")
        self.cash(finance.COST,"25.33")
        self.cash(finance.INCOME,"5.20","USD")
        self.assertEqual(overview({"currency":"EUR"})["net"],"100.12")
    def test_paused_queue_result(self):
        from .queue import profile
        p=profile()
        j=Job.objects.create(src=J,deal=self.d,key="a",data=dict(title="A",body="A"))
        t=queue.enqueue("index",j)
        t.state=queue.RUN
        t.save()
        def vector(*args):
            p.paused=True
            p.save()
            return [[1,0]]
        with patch("core.queue.Ollama") as model,patch("core.queue.vectors",side_effect=vector):
            model.return_value.name="m"
            model.return_value.digest="d"
            queue.execute(t)
        t.refresh_from_db()
        self.assertEqual(t.state,queue.WAIT)

from django.test import TransactionTestCase

class OverviewCache(TransactionTestCase):
    def test_reuse_and_invalidate(self):
        from .models import Profile
        p=Profile.objects.create(pk=1,data={"skills":"Python"})
        j=Job.objects.create(src=J,key="123",deal=Deal.objects.create(),data=dict(
            title="Python",body="Python",published=now().isoformat(),company="",geo="",
            zone="",kind="Проект",money="",url=""))
        client=Client(HTTP_HOST="localhost")
        def picks(q=""):
            return [x.pk for x in client.get("/overview"+q).context["picks"]]
        self.assertEqual(picks(),[j.pk])
        with patch("core.views.rate",side_effect=AssertionError("full scan")):
            self.assertEqual(picks("?days=7"),[j.pk])
        j.deal.stage="Сохранено"
        j.deal.save()
        self.assertEqual(picks(),[])
        j.deal.stage=""
        j.deal.save()
        self.assertEqual(picks(),[j.pk])
        p.data={}
        p.save()
        self.assertEqual(picks(),[])
