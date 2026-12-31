from django.utils.timezone import localtime
from datetime import timedelta
from django.test import TestCase, Client
from .models import Job, Deal, Event, now
from . import crm, finance, sources
from .dashboard import overview
from .policy import J,H


class DashboardTests(TestCase):
    def setUp(self):
        self.client = Client(HTTP_HOST="localhost")

    def listing(self, src=J, days=0):
        sources.save(src,(str(Job.objects.count()),None,dict(title="Задача",kind="Проект",
            geo="",body="Python",company="",url="",money="",zone="",published=now().isoformat())))
        j = Job.objects.latest("pk")
        # Compare local calendar days even across daylight saving changes.
        j.first = localtime(now()).replace(hour=12,minute=0)-timedelta(days=days)
        j.save()
        return j

    def test_blank(self):
        r = self.client.get("/overview?days=x")
        self.assertContains(r,"nx-data")
        self.assertEqual(r.context["dash"]["total"],0)
        self.assertEqual(r.context["dash"]["days"],30)
        self.assertNotContains(r,"Демоданные")

    def test_dates(self):
        for age in [0,6,7,29,30,89,90]:
            self.listing(days=age)
        for days,n in [(7,2),(30,4),(90,6)]:
            d = overview(dict(days=str(days)))
            self.assertEqual(d["total"],n)
            self.assertEqual(sum(d["cards"][0]["trend"]),n)

    def test_expired(self):
        j=self.listing(H)
        sources.archive(j)
        self.assertEqual(overview({})["sources"],[(H,1)])

    def test_group(self):
        d=Deal.objects.create(group="same")
        other=Deal.objects.create(group="same")
        for obj in [d,other]:
            Event.objects.create(kind=crm.SENT,deal=obj)
        Event.objects.create(kind="Ответ",deal=other)
        cards=overview({})["cards"]
        self.assertEqual(cards[1]["value"],"1")
        self.assertEqual(cards[2]["value"],"100.0%")

    def test_currency(self):
        d=Deal.objects.create()
        for c,n in [("USD",10),("EUR",90),("USD",5)]:
            Event.objects.create(kind=finance.INCOME,deal=d,currency=c,amount=n)
        Event.objects.create(kind=finance.COST,deal=d,currency="USD",amount=9)
        for c,n in [("USD","15.00"),("EUR","90.00")]:
            self.assertEqual(overview(dict(currency=c))["cards"][3]["value"],n)

    def test_versions(self):
        d=Deal.objects.create()
        for text in ["earlier draft","<script>draft()</script>"]:
            Event.objects.create(deal=d,kind="Версия",text=text)
        r=self.client.get("/proposals")
        self.assertContains(r,"&lt;script&gt;draft()")
        self.assertNotContains(r,"earlier draft")

    def test_saved(self):
        d=self.listing().deal
        d.stage="Сохранено"
        d.save()
        self.listing()
        self.assertEqual(self.client.get("/feed?saved=1").context["count"],1)
        self.assertEqual(self.client.get("/feed").context["count"],2)

    def test_refresh(self):
        from .models import Source
        s=Source.objects.create(name=J,schedule=True)
        self.client.post("/overview",{"action":"overview_sync","src":J})
        s.refresh_from_db()
        self.assertTrue(s.schedule and s.pending)
        self.assertEqual(self.client.post("/overview",{"action":"overview_sync","src":"Freelancehunt"}).status_code,400)
        s.pending=False
        s.blocked=True
        s.save()
        self.client.post("/overview",{"action":"overview_sync","src":J})
        s.refresh_from_db()
        self.assertFalse(s.pending)
