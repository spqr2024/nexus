from unittest.mock import patch, call
from django.test import TestCase
from .models import Job, Source, Event, now
from .sources import J,H,OWN,save,purge,sync,adapters
from .rating import rate,geography
from .queue import profile,enqueue,execute,RUN


class Stabilization(TestCase):
    def setUp(self):
        self.data=dict(title="Python",body="Python",geo="Worldwide",kind="Контракт",
                       company="Example",money="",published=now().isoformat())

    def test_head_before_backfill(self):
        Source.objects.create(name=J,cursor="old")
        with patch.object(adapters[J],"page",side_effect=[
            ([("new",None,self.data)],"next"),([("mid",None,self.data)],"old"),([("old",None,self.data)],None)]) as page, patch.object(adapters[J],"check"):
            sync(J)
        self.assertEqual(page.call_args_list,[call(""),call("next"),call("old")])
        self.assertEqual(Job.objects.count(),3)

    def test_history(self):
        save(H,("x",None,self.data))
        Job.objects.update(expires=now())
        purge()
        purge()
        self.assertFalse(Job.objects.exists())
        self.assertNotIn("Python",Event.objects.get().text)
        self.assertEqual(self.client.get("/stats").context["bySource"],{H:1})

    def test_cache(self):
        save(OWN,("own",None,self.data))
        form=dict(action="profile",lang="English",skills="Python")
        self.client.post("/profile",form)
        Job.objects.update(ai={"valid":True})
        self.client.post("/profile",dict(form,availability="8h"))
        self.assertTrue(Job.objects.get().ai)
        self.client.post("/profile",dict(form,skills="CRM"))
        self.assertEqual(Job.objects.get().ai,{"valid":True,"stale":1})

    def test_locations(self):
        self.assertIs(geography("PL","US only"),False)
        self.assertIs(geography("UA","Europe"),None)
        self.assertIs(geography("Україна","Germany, Ukraine"),True)

    def test_skill_weight(self):
        save(OWN,("own",None,self.data))
        j=Job.objects.get()
        self.assertEqual(rate(j,{"skills":"Python"}).score,rate(j,{"skills":"Python, CRM, PHP"}).score)

    def test_long(self):
        save(OWN,("own",None,dict(self.data,body="a "*3000+"CENTER "+"z "*3000)))
        p=profile()
        p.data={"lang":"Ukrainian"}
        p.save()
        t=enqueue("analysis",Job.objects.get())
        t.state=RUN
        t.save()
        with patch("core.queue.Ollama") as model, patch("core.queue.analyze",side_effect=lambda w,d,l:{"evidence":d["body"].strip().split()[0]}) as analyze:
            model.return_value.name=model.return_value.digest="mock"
            execute(t)
        self.assertIn("CENTER","".join(c.args[1]["body"] for c in analyze.call_args_list))
        self.assertEqual(analyze.call_args.args[2],"Ukrainian")

    def test_pending(self):
        Source.objects.create(name=H,pending=True)
        self.client.post("/sources",dict(action="sync",src=H,schedule="on"))
        self.assertTrue(Source.objects.get(name=H).pending)
        self.client.post("/sources",dict(action="sync",src=H,cancel_pending="1"))
        self.assertFalse(Source.objects.get(name=H).pending)

    def test_repair(self):
        from windows import desktop
        with patch("shutil.disk_usage",return_value=__import__("types").SimpleNamespace(free=10**12)),patch("builtins.input",return_value="YES"),patch.object(desktop,"download") as download,patch.object(desktop,"start_ai"),patch.object(desktop,"pull") as pull,patch("core.ai.Ollama") as model:
            model.return_value.chat.return_value={"ok":True}
            desktop.install_ai("qwen3:4b",repair=True)
            download.assert_called_once_with(force=True)
            self.assertEqual(pull.call_args_list,[call(desktop.EMBED),call("qwen3:4b")])

    def test_archived_finances(self):
        from . import crm,finance
        save(H,("x",None,self.data))
        job=Job.objects.get()
        Job.objects.update(expires=now())
        purge()
        self.assertFalse(crm.tracked().exists())
        Event.objects.create(deal_id=job.deal_id,kind=finance.INCOME,amount=25,currency="USD")
        self.assertEqual(list(finance.report(Event.objects.all())["channels"])[0]["name"],H)

    def test_deep_language(self):
        from .ai import delivery_review
        from unittest.mock import Mock
        def answer(data,schema,lang):
            return {k:"Тест "+k for k in schema["properties"]}|dict(question="Яка система потрібна?",evidence="exact")
        writer=Mock()
        writer.chat.side_effect=answer
        response=delivery_review(writer,{},dict(evidence="exact",skill="CRM",feasibility="Feasible"),"Ukrainian")
        self.assertIn("Яка",response["question"])
        self.assertEqual(writer.chat.call_args.args[-1],"Ukrainian")

    def test_failed_page(self):
        Source.objects.create(name=J,cursor="resume")
        with patch.object(adapters[J],"page",return_value=([("new",None,self.data),()],None)):
            sync(J)
        s=Source.objects.get(name=J)
        self.assertEqual(s.cursor,"resume")
        self.assertIn("новых 0",s.message)
        self.assertFalse(Job.objects.exists())
