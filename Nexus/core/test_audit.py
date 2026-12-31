from unittest.mock import patch,Mock
from datetime import timedelta
from django.test import TestCase,TransactionTestCase
from .models import Source,Job,Deal,Event,Task,now
from . import queue as q,sources as s,crm,finance,rating
from .policy import J,H

def item(k):
    return k,None,dict(title="Python",body="Python.",company="Demo",kind="Контракт",zone="",geo="Worldwide",money="",published=now().isoformat())

class Audit(TestCase):
    def setUp(self):
        self.p=q.profile()
        self.p.data=dict(skills="Python, Telegram",lang="English",country="UA")
        self.p.save()

    def test_new_pages(self):
        pages=['new1','new2']+['old'+str(i) for i in range(1,13)]
        for k in pages[2:5]:s.save(J,item(k))
        Source.objects.create(name=J,cursor="old4")
        visited=[]
        def page(cursor):
            i=pages.index(cursor) if cursor else 0
            visited.append(pages[i])
            return [item(pages[i])],pages[i+1] if i+1<len(pages) else None
        with patch.object(s.adapters[J],"page",page),patch.object(s.adapters[J],"check"):
            s.sync(J)
            self.assertEqual(Job.objects.filter(key__startswith="new").count(),2)
            for _ in range(10):
                Source.objects.update(due=now())
                s.sync(J)
        self.assertIn("old4",visited)
        self.assertEqual(Job.objects.count(),14)

    def test_continuation(self):
        Source.objects.create(name=J,cursor="old4")
        with patch.object(s.adapters[J],"page",side_effect=lambda c:([item(c or '0')],str(int(c or 0)+1))),patch.object(s.adapters[J],"check"):
            s.sync(J)
        self.assertIn("old4",Source.objects.get().cursor)
        from .models import ImportProgress
        self.assertEqual(ImportProgress.objects.get().fresh,"2")

    def test_fair(self):
        Source.objects.create(name=J,schedule=True)
        with patch('core.queue.execute') as ai,patch('core.queue.sync') as sync:
            for _ in range(10):
                q.enqueue("probe")
                q.step()
        self.assertEqual((ai.call_count,sync.call_count),(5,5))

    def test_gate(self):
        with patch("core.sources.fetch") as net:
            for action in ("projects_live","discover"):
                self.client.post("/sources",dict(action=action,Freelancer="on",terms="on"))
            try:s.project_search(self.p.data)
            except Exception:pass
            net.assert_not_called()

    def test_required(self):
        s.save(J,item("1"))
        j=Job.objects.get()
        j.data["body"]="Required skills: Python, Telegram, PostgreSQL and React."
        rating.rate(j,self.p.data)
        self.assertEqual(j.score,17.5)
        self.assertIn("PostgreSQL",j.reason)
        self.assertIn("React",j.reason)
        self.assertEqual(rating.rate(j,dict(self.p.data,skills="Telegram, Python, Excel")).score,17.5)

    def test_zone(self):
        s.save(J,item("1"))
        j=Job.objects.get()
        j.data["zone"]="UTC-8 only"
        for country in ("UA","Ukraine","Україна","Украина"):
            self.assertEqual(rating.rate(j,dict(country=country)).rank,2)

    def test_long_queue(self):
        for language in ("Russian","Ukrainian","English"):
            self.p.data.update(lang=language,draft_lang="English",examples=[
              dict(key="a",approved=True,title="Python",tags="Python",note="Allowed"),
              dict(key="b",approved=False,title="Python",tags="Python",note="Revoked")])
            self.p.save()
            k,_,d=item(language)
            d["body"]="Python. "*2400+"REQUIREMENT."
            s.save(J,(k,None,d))
            j=Job.objects.get(key=k)
            Event.objects.create(deal=j.deal,kind="Версия",text="Manual")
            q.enqueue("analysis",j)
            def analyze(w,payload,lang):
                return dict(evidence=payload["body"].strip().split()[0],plan=lang,short=lang)
            with patch("core.queue.Ollama") as m,patch("core.queue.analyze",side_effect=analyze) as a:
                m.return_value.digest=m.return_value.name="test"
                q.step()
            j.refresh_from_db()
            self.assertIn("REQUIREMENT",str(a.call_args_list))
            self.assertIn("Allowed",str(a.call_args_list))
            self.assertNotIn("Revoked",str(a.call_args_list))
            self.assertEqual(a.call_args.args[2],language)
            self.assertEqual(j.ai["draft_language"],"English")
            self.assertTrue(Event.objects.filter(text="Manual").exists())

    def test_history(self):
        s.save(J,item("1"))
        Job.objects.update(ai=dict(result=dict(goal="old")))
        self.client.post("/profile",dict(action="profile",skills="React",lang="English"))
        self.assertTrue(Job.objects.get().ai.get("stale"))

    def test_cohort(self):
        a,b=[Deal.objects.create(group="g") for _ in range(2)]
        Event.objects.create(deal=a,kind="Lead title",text="Manual")
        Event.objects.create(deal=a,kind=crm.SENT,at=now()-timedelta(days=5))
        Event.objects.create(deal=b,kind=crm.SENT,at=now()-timedelta(days=2))
        Event.objects.create(deal=b,kind="Переговоры")
        Event.objects.create(deal=b,kind=finance.INCOME,amount=100,currency="USD")
        stats=self.client.get('/stats').context
        self.assertEqual(stats['ratio'],'100%')
        self.assertEqual(stats['cohort']['paid'],1)
        self.assertEqual(self.client.get('/stats',{'start':(now()-timedelta(days=3)).date()}).context['cohort']['sent'],0)

    def test_gone(self):
        k="https://himalayas.app/companies/test/jobs/demo"
        s.save(H,item(k))
        j=Job.objects.get()
        Event.objects.create(deal=j.deal,kind=finance.INCOME,amount=100,currency="USD")
        with patch('core.sources.fetch',return_value=410):s.Himalayas().check(j)
        self.assertFalse(Job.objects.exists())
        self.assertEqual(finance.report(Event.objects.all())['totals']['USD']['net'],100)
        self.assertFalse(Event.objects.filter(text__contains="Python").exists())

    def test_missing_model(self):
        from windows import desktop as d
        with patch.object(d,"download") as download,patch.object(d,"start_ai"),patch.object(d,"pull") as pull,patch("core.ai.local",return_value=[d.EMBED]),patch("core.ai.Ollama") as model,patch("shutil.disk_usage",return_value=__import__("types").SimpleNamespace(free=10**12)),patch("builtins.input",return_value="YES"):
            model.return_value.chat.return_value={"ok":True}
            d.install_ai("qwen3:4b")
            download.assert_not_called()
            pull.assert_called_once_with("qwen3:4b")

class Speed(TransactionTestCase):
    def test_cached_sort(self):
        for i in range(35):s.save(J,item(str(i)))
        ids=lambda:[j.pk for j in self.client.get("/feed").context['items']]
        ref=ids()
        with patch("core.views.rate",wraps=rating.rate) as fn:
            self.assertEqual(ids(),ref)
            self.assertLessEqual(fn.call_count,25)
        Job.objects.filter(pk=ref[0]).update(status="closed")
        self.assertNotIn(ref[0],ids())

class Edges(TestCase):
    def test_restart(self):
        from .models import ImportProgress
        s.save(J,item("head"))
        Source.objects.create(name=J,cursor="old4")
        ImportProgress.objects.create(name=J,fresh="expired")
        def page(c):
            if c=="expired":raise s.Failure("HTTP 410")
            if not c:return [item("head")],"valid"
            return [item(c)],None
        with patch.object(s.adapters[J],"page",page),patch.object(s.adapters[J],"check"):
            s.sync(J)
            Source.objects.update(due=now())
            s.sync(J)
        self.assertTrue(Job.objects.filter(key="valid").exists())

    def test_limit(self):
        from .models import ImportProgress
        Source.objects.create(name=J,cursor="old4")
        with patch.object(s.adapters[J],"page",side_effect=[([item("head")],"next"),s.Failure("HTTP 429",7200)]):
            s.sync(J)
        self.assertEqual(ImportProgress.objects.get().fresh,"next")
        self.assertGreater(Source.objects.get().due,now()+timedelta(minutes=119))

    def test_healthy(self):
        from windows import desktop as d
        with patch.object(d,"download") as dl,patch.object(d,"start_ai"),patch.object(d,"pull") as pull,patch("core.ai.local",return_value=[d.EMBED,"qwen3:4b"]),patch("core.ai.Ollama") as model:
            model.return_value.chat.return_value={"ok":True}
            d.install_ai("qwen3:4b")
            dl.assert_not_called()
            pull.assert_not_called()

    def test_old_task(self):
        p=q.profile()
        s.save(J,item("job"))
        j=Job.objects.get()
        q.enqueue("analysis",j)
        def change(w,data,lang):
            p.data={"skills":"React"}
            p.save()
            return dict(evidence="Python")
        with patch.object(q,"Ollama") as m,patch.object(q,"analyze",change):
            m.return_value.name=m.return_value.digest="test"
            q.step()
        self.assertFalse(Job.objects.get().ai)
        self.assertIn("устарела",Task.objects.get().state)

    def test_dependencies(self):
        p=q.profile()
        old=q.dependencies(p)
        p.data["rate"]="15"
        self.assertEqual(old,q.dependencies(p))
        for key in ("lang","draft_lang","cases","skills"):
            p.data[key]="English"
            self.assertNotEqual(old,q.dependencies(p))
            del p.data[key]

    def test_unknown(self):
        for i in range(2):
            d=Deal.objects.create()
            if i:Event.objects.create(deal=d,kind="Lead title",text="Synthetic")
            Event.objects.create(deal=d,kind=crm.SENT)
        from .strategy import outcomes
        self.assertEqual({r["src"] for r in outcomes()},{"Manual","Unattributed"})

class Archive(TransactionTestCase):
    def test_restore_gone(self):
        import sqlite3,tempfile
        from pathlib import Path
        from django.db import connection
        from .recovery import Vault
        k="https://himalayas.app/companies/demo/jobs/one"
        s.save(H,item(k))
        j=Job.objects.get()
        Event.objects.create(deal=j.deal,kind=finance.INCOME,amount=100,currency="USD")
        with patch("core.sources.fetch",return_value=410):
            s.Himalayas().check(j)
        with tempfile.TemporaryDirectory() as folder:
            db=Path(folder)/"test.sqlite3"
            v=Vault(db)
            with sqlite3.connect(db) as c:
                connection.connection.backup(c)
                name=v.save("manual")
                c.execute("delete from core_event")
                c.commit()
                v.queue(name)
                self.assertIn("Restore complete",v.apply())
                self.assertEqual(c.execute("select sum(amount) from core_event where currency='USD'").fetchone(),(100,))
                self.assertEqual(c.execute("select count(*) from core_job").fetchone(),(0,))
                self.assertFalse(c.execute("select 1 from core_event where text like '%Python%'").fetchone())
            c.close()
