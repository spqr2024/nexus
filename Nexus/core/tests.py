import os
from unittest.mock import Mock, patch

import requests
from django.test import Client, TestCase

from .ai import FORMAT, Ollama, analyze, local, similarity, vectors
from .models import Event, Job, Source, Task, now
from .queue import execute
from .rating import money, rate
from .sources import (
    F,
    Failure,
    Freelancehunt,
    H,
    Himalayas,
    J,
    Jobicy,
    adapters,
    clean,
    fetch,
    purge,
    safe,
    save,
    sync,
)
from .views import MENU


class Fake:
    def chat(self, data, schema, lang):
        return dict.fromkeys(schema["properties"], "Test") | dict(
            skill="",
            evidence="Python",
            complexity="Medium",
            feasibility="Clarify",
            low=1,
            high=2,
            short="Which Python version?",
            plan="First check the code and then propose changes.",
        )

    def embed(self, items):
        return [[0, 1] for _ in items]


class Tests(TestCase):
    def setUp(self):
        self.client = Client(HTTP_HOST="localhost")
        self.item = (
            "12",
            None,
            dict(
                title="Test",
                kind="Проект",
                geo="US only",
                body="Python",
                company="",
                url="",
                money="Не указан",
                zone="",
                published=now().isoformat(),
            ),
        )
        save(J, self.item)
        self.j = Job.objects.get()
        self.d = self.j.deal
        self.url = "/job/" + str(self.d.pk)

    def post(self, action, **kw):
        return self.client.post(self.url, dict(action=action, deal=self.d.pk, **kw))

    def test_pages(self):
        for url in ["/" + k for k in MENU] + [self.url]:
            self.assertEqual(self.client.get(url).status_code, 200)

    def test_money(self):
        e = dict(price="6000", low="8", high="16", currency="UAH")
        p = dict(rate="500", currency="UAH")
        v, t = money(e, p)
        self.assertEqual(v, 0.5)
        for n in ("375.00", "750.00", "12.00"):
            self.assertIn(n, t)
        self.assertIsNone(money(e, p | dict(currency="USD"))[0])
        with self.assertRaises(ValueError):
            money(e | dict(low="0"), p)

    def test_geography(self):
        self.assertEqual(rate(self.j, dict(country="Ukraine", skills="Python")).rank, 2)
        self.assertIn("неизвестен", self.j.reason)

    def test_history(self):
        for text in ["one", "two"]:
            self.post("Версия", text=text)
        self.post("stage", stage="Выиграно")
        self.assertFalse(
            Event.objects.filter(
                kind__in=["Отправлено вручную", "Поступление"]
            ).exists()
        )
        self.post("stage", stage="Отправлено вручную")
        self.assertEqual(Event.objects.count(), 4)
        self.assertEqual(self.client.get("/stats").context["unique"], 1)

    def test_purge(self):
        self.post("Заметка", text="ok")
        Job.objects.update(src=H, expires=now(), ai={"x": 1})
        purge()
        self.assertFalse(Job.objects.exists())
        self.assertEqual(Event.objects.get(kind="Заметка").text, "ok")

    def test_interrupted(self):
        with patch.object(
            adapters[J], "page", side_effect=[([self.item], "abc"), Failure("HTTP 429")]
        ):
            sync(J)
        self.assertEqual(Source.objects.get().cursor, "abc")
        Source.objects.update(due=now())
        with (
            patch.object(adapters[J], "page", return_value=([self.item], None)) as page,
            patch.object(adapters[J], "check"),
        ):
            sync(J)
            self.assertEqual([x.args[0] for x in page.call_args_list], ["", "abc"])
        self.assertEqual(Job.objects.count(), 1)

    def test_blocked(self):
        for code in (401, 403):
            Source.objects.all().delete()
            with patch.object(
                adapters[J], "page", side_effect=Failure("HTTP " + str(code))
            ):
                sync(J)
            self.assertTrue(Source.objects.get().blocked)

    @patch("core.sources.time.sleep")
    def test_backoff(self, sleep):
        for effect in [requests.Timeout(), None]:
            with patch(
                "core.sources.requests.get",
                return_value=Mock(status_code=429, headers={"Retry-After": "1"}),
                side_effect=effect,
            ) as call:
                with self.assertRaises(Failure):
                    fetch("https://jobicy.com/api/jobs")
                self.assertEqual(call.call_count, 3)

    def test_status(self):
        for state in ("unknown", "closed"):
            with patch(
                "core.sources.fetch", return_value={"jobs": [dict(id=12, status=state)]}
            ):
                Jobicy().check(["12"])
            self.assertEqual(Job.objects.get().status, state)
        self.j.src = H
        self.j.key = "https://himalayas.app/companies/a/jobs/b"
        self.j.save()
        with patch("core.sources.fetch", return_value=410):
            Himalayas().check(self.j)
        self.assertFalse(Job.objects.exists())

    def test_links(self):
        for url in (
            "javascript:alert(1)",
            "https://jobicy.com.evil/a",
            "https://jobicy.com@evil/a",
        ):
            with self.assertRaises(ValueError):
                safe(url, "jobicy.com")
        self.assertEqual(clean("<script>do()</script><b>ok</b>"), "ok")

    def test_fh(self):
        with (
            patch.dict(os.environ, FREELANCEHUNT_TOKEN="test"),
            patch("core.sources.fetch", return_value={"data": []}) as f,
        ):
            Freelancehunt().page("", skills="12", mine=True)
            self.assertEqual(f.call_args.args[1], {"filter[only_my_skills]": 1})
            with self.assertRaises(Failure):
                Freelancehunt().page("https://evil.com/")
            self.assertEqual(f.call_count, 1)
        with self.assertRaises(PermissionError):
            save(F, self.item)

    def test_security(self):
        self.assertEqual(
            Client(enforce_csrf_checks=True, HTTP_HOST="localhost")
            .post("/", {})
            .status_code,
            403,
        )
        self.assertEqual(Client(HTTP_HOST="evil.invalid").get("/").status_code, 400)
        Job.objects.update(src=H)
        self.assertEqual(self.post("analysis").status_code, 400)
        with self.assertRaises(PermissionError):
            execute(Task(job=Job.objects.get(), action="index"))

    def test_provider(self):
        self.assertEqual(analyze(Fake(), self.item[2], "English")["evidence"], "Python")
        self.assertEqual(similarity(vectors(Fake(), "a"), vectors(Fake(), "b")), 1)
        with self.assertRaises(ValueError):
            similarity([[1]], [[1, 0]])
        m = Mock()
        m.chat.return_value = {}
        with self.assertRaises(RuntimeError):
            analyze(m, {}, "English")
        self.assertEqual(m.chat.call_count, 2)

    def test_remote(self):
        with patch("core.ai.api", return_value={"cloud": {"disabled": False}}):
            with self.assertRaises(RuntimeError):
                Ollama("cloud", "completion")

    def test_local(self):
        with (
            patch.dict(os.environ, OPENAI_API_KEY="test", ANTHROPIC_API_KEY="test"),
            patch("socket.socket.connect") as c,
        ):
            c.side_effect = ConnectionRefusedError()
            with self.assertRaises(requests.RequestException):
                local()
            self.assertEqual(c.call_args.args[-1], ("127.0.0.1", 11439))

    def test_market_export_denied(self):
        for source in (J, H):
            Job.objects.update(src=source)
            self.assertEqual(self.post("preview").status_code, 400)

    def test_invalidation(self):
        self.post("Версия", text="manual")
        Job.objects.update(ai={"old": 1}, vector={"old": 1})
        save(J, ("12", None, self.item[2] | {"title": "new"}))
        j = Job.objects.get()
        self.assertFalse(j.ai or j.vector)
        self.assertEqual(Event.objects.get().text, "manual")

    def test_remote_metadata(self):
        with patch(
            "core.ai.api",
            side_effect=[
                {"cloud": {"disabled": True}},
                {"models": [{"name": "local", "digest": "1"}]},
                {"remote_host": "remote", "capabilities": ["completion"]},
            ],
        ):
            with self.assertRaises(RuntimeError):
                Ollama("local", "completion")

    def test_himalayas_transient(self):
        self.j.src = H
        self.j.key = "https://himalayas.app/companies/a/jobs/b"
        self.j.save()
        with patch("core.sources.fetch", return_value=404):
            Himalayas().check(self.j)
        self.assertEqual(Job.objects.get().status, "unknown")

    def test_blocked_draft(self):
        for unsafe in [
            "I have years of experience",
            "Monitor for 30 days post-launch.",
            "Provide 30-day support for fixes.",
            "Contact me at test@example.org",
        ]:
            fake = Fake()
            payload = fake.chat({}, FORMAT, "English")
            fake.chat = Mock(return_value=payload | dict(plan=unsafe))
            with self.assertRaises(RuntimeError):
                analyze(fake, self.item[2], "English")

    def test_semantic_exclusions(self):
        from .queue import profile

        p = profile()
        p.data = dict(country="Ukraine", skills="Python", types="Freelance")
        p.search = dict(model="test", digest="abc", dim=2, rows=[[1, 0]])
        p.save()
        self.j.vector = p.search
        self.j.save()
        save(J, ("13", None, dict(self.item[2], geo="Worldwide")))
        other = Job.objects.exclude(pk=self.j.pk).get()
        self.assertTrue(rate(other, p.data).preferred)
        response = self.client.get("/feed?semantic=on")
        self.assertContains(response, "в индексе 0 из 1")
        self.assertEqual(response.context["count"], 0)
        self.assertEqual(self.client.get("/feed").context["count"], 2)
        self.assertEqual(
            self.client.get("/feed", dict(semantic="on", label="Пропустить")).context[
                "count"
            ],
            1,
        )
        other.vector = p.search
        other.save()
        self.assertEqual(self.client.get("/feed?semantic=on").context["count"], 1)

    def test_index_profile_first(self):
        from .queue import profile

        p = profile()
        p.data = dict(country="Ukraine", skills="Python")
        p.save()
        save(J, ("13", None, dict(self.item[2], geo="Worldwide")))
        for i in range(14, 26):
            save(J, (str(i), None, self.item[2]))
        self.client.post("/ai", dict(action="query", index="on"))
        self.assertEqual(Task.objects.get(action="index").job.data["geo"], "Worldwide")

    def test_projects_batch_and_feed(self):
        from .queue import profile

        p = profile()
        p.data = dict(skills="Python")
        p.save()
        for i, kind in enumerate(["Контракт", "Полная"], 30):
            save(J, (str(i), None, dict(self.item[2], kind=kind)))
        self.client.post("/ai", dict(action="query", projects="1", index="on"))
        self.assertCountEqual(
            [t.job.data["kind"] for t in Task.objects.filter(action="index")],
            ["Контракт", "Проект"],
        )
        p.refresh_from_db()
        p.search = dict(model="local", digest="abc", dim=2, rows=[[0, 1]])
        p.save()
        Job.objects.update(vector=p.search)
        response = self.client.get("/feed?semantic=on&kind=projects")
        self.assertEqual(response.context["count"], 2)
        self.assertContains(response, "<p>Сходство ·", count=2)
        self.assertEqual(self.client.get("/feed?kind=projects").context["count"], 2)
        self.assertEqual(self.client.get("/feed?kind=Контракт").context["count"], 1)

    def test_filters_12(self):
        from .queue import profile
        from datetime import timedelta

        p = profile()
        p.data = dict(country="Ukraine", skills="Python")
        p.save()
        save(
            J,
            (
                "31",
                None,
                dict(
                    self.item[2],
                    geo="Worldwide",
                    published=(now() - timedelta(days=3)).isoformat(),
                ),
            ),
        )
        save(J, ("32", None, dict(self.item[2], geo="Worldwide", body="Design")))
        save(J, ("33", None, dict(self.item[2], geo="Worldwide")))
        r = self.client.get("/feed?eligible=on&day=on&matched=on&kind=projects")
        self.assertEqual(r.context["count"], 1)
        self.assertEqual(r.context["items"][0].key, "33")
        self.assertContains(r, "Nexus 3.1.1")

    def test_inactive_platform(self):
        with patch("core.sources.fetch") as fetch:
            r=self.client.post("/sources",dict(action="temporary",access="temporary-secret"))
            self.assertEqual(r.status_code,403)
            fetch.assert_not_called()
            self.assertNotContains(r,"temporary-secret",status_code=403)
            self.assertEqual(Job.objects.count(), 1)

    def test_profile_context(self):
        from .rating import skill_evidence

        skills = [
            "Automation",
            "Application Development",
            "Telegram Bots",
            "Landing Pages",
            "CRM",
            "AI Integration",
        ]
        for title in [
            "Senior Platform Engineer (Azure)",
            "Senior Talent Acquisition Partner",
            "Data Annotation Project Manager",
            "Video Guide for Publishing Content",
        ]:
            self.assertFalse(
                skill_evidence(
                    skills,
                    title,
                    "Develop application development and workflow automation",
                )[0]
            )
        for title in [
            "Telegram bot development",
            "Створити Telegram-бота",
            "Разработка лендинга",
            "Custom CRM",
            "AI Agent",
            "Workflow automation",
        ]:
            self.assertTrue(skill_evidence(skills, title, "")[0], title)
        self.assertFalse(skill_evidence(skills, "Sales", "Use CRM and automation")[0])

    @patch("core.policy.freelancer_allowed",new=lambda:True)
    def test_live_project_preview(self):
        from .queue import profile

        p = profile()
        p.data = {"skills": "Telegram Bots, Automation"}
        p.save()
        payload = dict(action="projects_live", topic="telegram", fixed="on")
        item = dict(
            id=31,
            status="active",
            title="Telegram Bot",
            type="fixed",
            budget=dict(minimum=50, maximum=100),
            currency=dict(code="USD"),
        )
        with patch(
            "core.sources.fetch",
            return_value=dict(
                status="success",
                result=dict(
                    projects=[
                        item,
                        item,
                        dict(item, id=33, type="hourly"),
                        dict(item, id=34, status="closed"),
                    ]
                ),
            ),
        ) as fetch:
            self.assertEqual(self.client.post("/sources", payload).status_code, 400)
            fetch.assert_not_called()
            r = self.client.post("/sources", dict(payload, terms="on"))
            self.assertContains(r, "https://www.freelancer.com/projects/31", count=1)
            self.assertContains(r, "50–100 USD")
            self.assertContains(r, "Copy proposal")
            self.assertContains(r, "What should trigger the bot")
            self.assertEqual(len(r.context["preview"]["rows"]), 1)
            self.assertEqual(fetch.call_args.args[1], dict(limit=100, query="telegram"))
            self.assertEqual(Job.objects.count(), 1)
            self.assertEqual(Task.objects.count(), 0)

    def test_english_analysis_upgrade(self):
        from .queue import profile, RUN, enqueue

        p = profile()
        p.data = {"lang": "English", "skills": "Python"}
        p.save()
        t = enqueue("analysis", self.j)
        Task.objects.filter(pk=t.pk).update(state=RUN)
        with patch("core.queue.Ollama") as model:
            model.return_value.name = "local"
            model.return_value.digest = "digest"
            model.return_value.chat.side_effect = Fake().chat
            execute(t)
            self.assertEqual(model.return_value.chat.call_args.args[-1], "English")
        r = self.client.get(self.url)
        self.assertContains(r, "AI-assisted delivery · Clarify")
        self.assertContains(r, "Check a fixed-price quote")
        self.assertEqual(profile().data["skills"], "Python")

    def test_invalid_assessment(self):
        for bad in [
            dict(low=99, high=5),
            dict(feasibility="Definitely"),
            dict(steps="Проверка"),
        ]:
            fake = Fake()
            fake.chat = Mock(return_value=fake.chat({}, FORMAT, "English") | bad)
            with self.assertRaises(RuntimeError):
                analyze(fake, self.item[2], "English")

from django.test import SimpleTestCase

class RankingTests(SimpleTestCase):
    def review(self, body, currency="USD"):
        from .sources import assess_project
        return assess_project("Build a Telegram bot", body, ["Telegram Bots"], ["Telegram bot"],
                              "hourly", {"maximum":10}, currency, {"currency":"USD","rate":20})

    def test_currency(self):
        self.assertLess(self.review("")["score"], self.review("", "EUR")["score"])

    def test_payment(self):
        self.assertFalse(self.review("registration fee required")["proposal"])

    def test_scope(self):
        result = self.review("Stripe payments with API integration", "GBP")
        self.assertEqual(result["scope"], "Complex")
        self.assertIn("Stripe", result["proposal"])

    def test_mcp(self):
        result = self.review("Connect MCP to Shopify for product search", "GBP")
        self.assertIn("product lookup", result["proposal"])
        self.assertIn("MCP client", result["proposal"])
        self.assertNotIn("cart", result["proposal"])
        self.assertEqual(result["scope"], "Complex")

    def test_excel_form(self):
        self.assertIn("row-level", self.review("Excel to website form")["proposal"])

    def test_mcp_risk(self):
        self.assertFalse(self.review("Shopify MCP registration fee")["proposal"])

from django.test import TestCase

class AnalystTests(TestCase):
    def test_private(self):
        from .queue import profile
        p=profile()
        p.data={"skills":"Automation","cases":"Private note"}
        p.save()
        data=dict(action="analyst", brief="Create a spreadsheet workflow with validation and retries.")
        with patch("core.ai.Ollama") as model:
            self.assertEqual(self.client.post("/ai", data).status_code,400)
            data["permission"]="on"
            self.assertContains(self.client.post("/ai",dict(data,brief=data["brief"]+" a@b.com")), "Remove links")
            model.assert_not_called()
            with patch("core.ai.analyze",return_value=dict(low=4,high=8,skill="Automation",plan="<script>unsafe</script>")) as run:
                r=self.client.post("/ai",data)
                self.assertContains(r,"4–8 hours")
                self.assertContains(r,"&lt;script&gt;unsafe")
                self.assertEqual(run.call_args.args[1]["facts"],["Automation"])
                self.assertEqual(Job.objects.count(),0)
                self.assertContains(r,'value="8"')

class StartupHealthTests(TestCase):
    def test_health(self):
        from windows.health import check, snapshot
        from pathlib import Path
        import time, sqlite3, tempfile
        from types import SimpleNamespace
        with tempfile.TemporaryDirectory() as tmp:
            db=Path(tmp)/"db.sqlite3"
            con=sqlite3.connect(db)
            con.executescript("""create table core_profile(id,data,gen,emb);
            insert into core_profile values(1,'{"private":"example"}','gen','emb');
            create table core_source(success,blocked);""")
            con.close()
            def response(url, **kw):
                return SimpleNamespace(status_code=200,text="Nexus 3.1.1",json=lambda:dict(
                    cloud=dict(disabled=True),models=[dict(name="gen"),dict(name="emb")]))
            def verify(previous):
                return check(db,previous,SimpleNamespace(poll=lambda:None),response,"","",None,None,time.monotonic())
            result=verify(snapshot(db))
            self.assertNotIn("CHECK",result)
            self.assertNotIn("private",result)
            self.assertIn("CHECK · Profile unchanged",verify(("changed",)))

class DiscoveryTests(TestCase):
    def setUp(self):
        from .queue import profile
        p=profile()
        p.data={"skills":"Web Development, Telegram Bots","country":"Ukraine"}
        p.save()
        from django.utils.timezone import now
        self.item=dict(title="Build a website",company_name="Demo",
                       url="https://remotive.com/remote-jobs/test",
                       publication_date=now().isoformat(),
                       candidate_required_location="Worldwide")
        self.payload=dict(action="discover",Remotive="on")

    def test_geo_dates_duplicates(self):
        with patch("core.sources.fetch",return_value={"jobs":[self.item,self.item,
            dict(self.item,publication_date="2020-01-01T00:00:00"),
            dict(self.item,candidate_required_location="USA"),
            dict(self.item,url="https://invalid.example/info")]}):
            result=self.client.post("/sources",dict(self.payload,days="1",geo="on")).context["preview"]
            self.assertEqual(len(result["rows"]),1)
            self.assertEqual(result["counts"],{"duplicates":1,"location unconfirmed":1,"older or undated":1})
            self.assertFalse(Job.objects.exists())

    def test_partial_failure(self):
        job=dict(self.item,url="https://www.arbeitnow.com/jobs/demo",remote=True)
        with patch("core.sources.fetch",side_effect=[TimeoutError(),{"data":[job,dict(job,remote=False)]}]):
            response=self.client.post("/sources",dict(self.payload,Arbeitnow="on",keywords="CRM,website"))
            self.assertContains(response,"unavailable, retry later")
            self.assertEqual(len(response.context["preview"]["rows"]),1)

    def test_terms(self):
        with patch("core.sources.fetch") as call:
            self.assertEqual(self.client.post("/sources",dict(self.payload,Freelancer="on")).status_code,400)
            call.assert_not_called()

    @patch("core.policy.freelancer_allowed",new=lambda:True)
    def test_combo(self):
        project=dict(title="Telegram Bot",status="active",type="fixed",id=999,budget=dict(maximum=250),currency=dict(code="USD"))
        with patch("core.sources.fetch",side_effect=[dict(jobs=[self.item]),dict(status="success",result=dict(projects=[project]))]):
            response=self.client.post("/sources",dict(self.payload,Freelancer="on",terms="on"))
            self.assertEqual(len(response.context["preview"]["rows"]),2)
            self.assertContains(response,">Copy proposal<",count=1)

class DeepReviewTests(TestCase):
    def setUp(self):
        from .queue import profile
        p=profile()
        p.data={"skills":"CRM","cases":"private"}
        p.save()
        self.data=dict(action="analyst",permission="on",deep="on",brief="Create a Telegram bot sending validated leads into CRM.")
        self.first=dict(feasibility="Feasible",skill="CRM",low=8,high=20,evidence=self.data["brief"])
        self.review=dict(evidence=self.data["brief"],question="Which CRM?",prototype="Mock a lead",
            build="Connect CRM",verify="One lead per request",human="Inspect permissions",failure="Timeout",
            fallback="Retry after lookup",specialist="CRM engineer",trigger="Custom CRM middleware",blocker="<unknown>")

    def test_second_pass(self):
        with patch("core.ai.Ollama") as w, patch("core.ai.analyze",return_value=self.first):
            w.return_value.chat.return_value=self.review
            r=self.client.post("/ai",self.data)
            self.assertContains(r,"Validate a prototype")
            self.assertContains(r,"&lt;unknown&gt;")
            self.assertNotIn("private",str(w.return_value.chat.call_args.args[0]))
            self.assertFalse(Job.objects.exists())

    def test_failed_review(self):
        with patch("core.ai.Ollama") as w, patch("core.ai.analyze",return_value=self.first):
            w.return_value.chat.side_effect=[dict(self.review,question="No question"),dict(self.review,evidence="invented")]
            r=self.client.post("/ai",self.data)
            self.assertContains(r,"Basic assessment retained")
            self.assertContains(r,"8–20 hours")
            self.assertEqual(w.return_value.chat.call_count,2)

    def test_decisions(self):
        from .ai import delivery_review
        with patch("core.ai.Ollama") as w:
            w.chat.side_effect=lambda *args: self.review.copy()
            for change,expected in [(dict(skill=""),"Verify skills and scope"),(dict(feasibility="Specialist"),"Specialist review")]:
                self.assertEqual(delivery_review(w,{},dict(self.first,**change))["decision"],expected)

    def test_invented_clock(self):
        from .ai import delivery_review
        with patch("core.ai.Ollama") as w:
            w.chat.side_effect=[dict(self.review,verify="Unique leads by 2:00 PM within 5 seconds"),self.review.copy()]
            self.assertIn("withheld",delivery_review(w,{},self.first)["verify"])
            self.assertEqual(w.chat.call_count,1)

class PortfolioTests(TestCase):
    def setUp(self):
        self.card=dict(action="example",title="Lead intake",tags="Telegram, CRM",note="I built a lead form.",link="https://github.com/example/demo")
    def test_lifecycle(self):
        from .queue import profile
        self.assertEqual(self.client.post("/profile",self.card).status_code,302)
        c=profile().data["examples"][0]
        self.assertFalse(c["approved"])
        self.client.post("/profile",dict(self.card,key=c["key"],approved="on"))
        self.client.post("/profile",dict(action="profile",lang="English",skills="CRM"))
        self.assertTrue(profile().data["examples"][0]["approved"])
        self.client.post("/profile",dict(action="remove_example",key=c["key"]))
        self.assertEqual(profile().data["examples"],[])
        self.assertEqual(profile().data["skills"],"CRM")
    def test_public_only(self):
        from .portfolio import github
        with patch("core.portfolio.requests.Session") as session:
            with self.assertRaises(ValueError): github("owner/..")
            session.assert_not_called()
            response=session.return_value.__enter__.return_value.get.return_value
            response.status_code=200
            response.json.return_value=dict(private=True,full_name="owner/demo")
            with self.assertRaises(ValueError): github("owner/demo")
            response.json.return_value=dict(private=False,full_name="owner/demo",topics=["crm"])
            self.assertContains(self.client.post("/profile",dict(action="lookup_repo",repo="owner/demo")),"https://github.com/owner/demo")
    def test_rules(self):
        from .portfolio import matches,update
        for link in ("javascript:alert(1)","https://example.com/?token=abc","http://example.com"):
            with self.assertRaises(ValueError): update([],dict(self.card,link=link))
        cards=update([],dict(self.card,approved="on"))
        with self.assertRaises(ValueError): update(cards,self.card)
        other=dict(cards[0],title="Shop",tags="Shopify")
        self.assertEqual(matches(cards+[other],"Telegram bot","CRM and Shopify")[0]["title"],"Lead intake")
        self.assertFalse(matches(cards,"Accounting",""))
        self.assertFalse(matches(update([],self.card),"CRM",""))
    @patch("core.policy.freelancer_allowed",new=lambda:True)
    def test_draft(self):
        from .queue import profile
        self.client.post("/profile",dict(self.card,approved="on"))
        row=dict(title="CRM",body="Telegram",proposal="Hello")
        with patch("core.views.project_search",return_value=(1,[row])):
            r=self.client.post("/sources",dict(action="projects_live",terms="on"))
            self.assertContains(r,"Add to draft")
            from pathlib import Path
            if __import__("os").getenv("RENDER113"):
                Path("../work/draft113.html").write_bytes(r.content)
        p=profile()
        p.data["skills"]="CRM"
        p.save()
        with patch("core.ai.Ollama"),patch("core.ai.analyze",return_value=dict(plan="Plan",short="Question?")) as run:
            r=self.client.post("/ai",dict(action="analyst",permission="on",brief="Build a Telegram integration with CRM and validate leads."))
            self.assertContains(r,"Add to draft")
            self.assertNotIn("github",str(run.call_args))
            if __import__("os").getenv("RENDER113"):
                Path("../work/ai113.html").write_bytes(r.content)

class PipelineTests(TestCase):
    def setUp(self):
        from .models import Deal
        self.data=dict(action="lead",client="Acme",title="Bot QA 91")
        self.url=self.client.post("/crm",self.data).url
        self.d=Deal.objects.get()
    def act(self,action,**kw):
        return self.client.post(self.url,dict(action=action,deal=self.d.pk,**kw))
    def test_duplicates(self):
        self.assertIn("duplicate=1",self.client.post("/crm",dict(self.data,client=" acme ")).url)
        self.act("Версия",text="My draft")
        self.act("stage",stage="Отправлено вручную")
        self.act("stage",stage="Ответ")
        self.assertIn("duplicate=1",self.act("stage",stage="Отправлено вручную").url)
        self.assertEqual(Event.objects.get(kind="Отправлено вручную").text,"My draft")
        self.assertContains(self.client.get("/crm?sent=on"),"Bot QA 91")
    def test_group(self):
        from .models import Deal
        self.d.group="g"
        self.d.save()
        Deal.objects.create(group="g",stage="Отправлено вручную")
        self.assertIn("duplicate=1",self.act("stage",stage="Отправлено вручную").url)
    def test_dates(self):
        self.act("schedule_deal",follow="2020-01-01",deadline="",next_step="Call")
        self.assertContains(self.client.get("/crm?due=on"),"Overdue")
        self.assertEqual(self.act("schedule_deal",follow="",deadline="invalid",next_step="").status_code,400)
        self.assertContains(self.client.get(self.url),"Call")
        self.act("stage",stage="Paid")
        self.assertNotContains(self.client.get("/crm?due=on"),"Bot QA 91")
    def test_client(self):
        self.client.post("/clients",dict(self.data,client="ACME",title="Landing"))
        self.client.post("/clients",dict(action="rename_client",original="acme",client="North"))
        self.act("Поступление",amount="150",currency="USD")
        self.act("Расход",amount="30",currency="USD")
        self.act("Расход",amount="15",currency="EUR")
        r=self.client.get("/clients?find=north")
        self.assertContains(r,"North · 2 deals")
        self.assertEqual(list(r.context["people"])[0]["balance"],{"USD":120,"EUR":-15})

class EarningsTests(TestCase):
    def setUp(self):
        from .models import Deal
        self.d=Deal.objects.create(client="Team")
        self.url="/job/"+str(self.d.pk)
    def post(self,a,**kw):
        return self.client.post(self.url,dict(deal=self.d.pk,action=a,**kw))
    def test_replayed_payment(self):
        rev=self.client.get(self.url).context["revision"]
        for n in range(2):
            r=self.post("Поступление",amount="123",currency="USD",revision=rev)
        self.assertIn("stale=1",r.url)
        self.assertEqual(self.d.event_set.filter(kind="Поступление").count(),1)
        self.post("Расход",amount="5",currency="USD",revision=self.client.get(self.url).context["revision"])
        self.assertEqual(self.d.event_set.filter(kind="Расход").count(),1)

    def test_clock_conflict(self):
        from django.utils.timezone import localdate
        self.post("start_timer")
        self.assertIn("clock_busy",self.post("log_time",work_day=localdate().isoformat(),minutes=10).url)
        self.assertFalse(self.d.event_set.filter(kind="Work minutes").exists())

    def test_time(self):
        self.post("log_time",work_day="2024-01-02",minutes=120)
        for bad in ("-1","0","1500","0.5"):
            self.assertEqual(self.post("log_time",work_day="2024-01-02",minutes=bad).status_code,400)
        self.assertEqual(self.client.get("/finance?start=2024-01-02&end=2024-01-02").context["ledger"]["minutes"],120)
        self.assertEqual(self.client.get("/finance?start=2024-01-03").context["ledger"]["minutes"],0)
        self.post("void_time",entry=Event.objects.get().pk)
        self.assertEqual(self.client.get("/finance").context["ledger"]["minutes"],0)
    def test_clock(self):
        from datetime import timedelta
        self.post("start_timer")
        self.post("start_timer")
        e=Event.objects.get()
        Event.objects.update(at=now()-timedelta(minutes=45))
        self.post("stop_timer",clock=e.pk)
        self.post("stop_timer",clock=e.pk)
        self.post("start_timer")
        self.post("cancel_timer",clock=Event.objects.last().pk)
        self.assertEqual(self.client.get(self.url).context["ledger"]["minutes"],45)
    def test_cash(self):
        self.post("stage",stage="Отправлено вручную")
        self.post("Поступление",currency="USD",amount="520")
        self.post("Расход",currency="USD",amount="20")
        self.post("log_time",work_day="2024-01-02",minutes=600)
        r=self.client.get("/finance?goal=1000").context["ledger"]
        self.assertEqual(r["remaining"],500)
        self.assertEqual(list(r["channels"])[0]["ratio"],"100.0%")
        self.assertEqual(list(r["rows"])[0]["balances"]["USD"]["rate"],50)
        self.post("Расход",currency="EUR",amount="2")
        row=list(self.client.get("/finance").context["ledger"]["rows"])[0]
        self.assertNotIn("rate",row["balances"]["USD"])
    def test_forecast(self):
        from .finance import detail
        from types import SimpleNamespace
        self.d.history=[SimpleNamespace(kind="Work minutes",text="180",deal=self.d)]
        self.d.estimate=dict(low="1",high="2.5")
        result=detail(self.d,SimpleNamespace(ai={"result":dict(low=1,high=2)}))
        self.assertEqual(result["ai"]["extra"],1)
        self.assertEqual(result["quote"]["extra"],0.5)

class RecoveryTests(TestCase):
    def setUp(self):
        import tempfile,sqlite3
        from pathlib import Path
        from .recovery import Vault,TABLES
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.v=Vault(Path(tmp.name)/"nexus.sqlite3")
        con=sqlite3.connect(self.v.db)
        for t in TABLES:
            con.execute("CREATE TABLE core_"+t+"(id INTEGER PRIMARY KEY)")
        con.commit()
        con.close()
    def change(self):
        import sqlite3
        c=sqlite3.connect(self.v.db)
        c.execute("INSERT INTO core_event VALUES(1)")
        c.commit()
        c.close()
    def test_restore(self):
        name=self.v.save("manual")
        self.change()
        self.v.queue(name)
        self.assertIn("complete",self.v.apply())
        self.assertEqual(self.v.report()["counts"]["event"],0)
        self.assertEqual(self.v.apply(),"")
        safety=next(self.v.root.glob("safety-*"))
        self.v.queue(safety.name)
        self.v.apply()
        self.assertEqual(self.v.report()["counts"]["event"],1)
    def test_reject(self):
        name=self.v.save("manual")
        self.change()
        self.v.queue(name)
        (self.v.root/name).write_bytes(b"bad")
        self.assertIn("unsuccessful",self.v.apply())
        self.assertEqual(self.v.report()["counts"]["event"],1)
        with self.assertRaises(ValueError): self.v.queue("../"+name)
    def test_daily(self):
        self.v.save("manual")
        for i in range(8):
            n=self.v.save("daily")
            (self.v.root/n).rename(self.v.root/("daily-2025010"+str(i+1)+n[14:]))
        self.assertTrue(self.v.daily())
        self.assertTrue(self.v.daily())
        self.assertEqual(len(self.v.files()),8)
    def test_space(self):
        with patch("core.recovery.shutil.disk_usage",return_value=Mock(free=0)):
            self.assertFalse(self.v.daily())
            self.assertFalse(self.v.files())
    def test_schema(self):
        import sqlite3
        name=self.v.save("manual")
        c=sqlite3.connect(self.v.db)
        c.execute("CREATE TABLE other(id)")
        c.close()
        with self.assertRaises(ValueError): self.v.queue(name)

class Audit117Tests(TestCase):
    def test_reversed_dates(self):
        for path in ['/stats','/finance']:
            self.assertEqual(self.client.get(path,dict(start='2026-05-02',end='2026-05-01')).status_code,400)

    def test_period_label(self):
        from .models import Deal
        from datetime import timedelta
        from django.utils.timezone import localdate
        d=Deal.objects.create(client='Acme')
        Event.objects.create(deal=d,kind='Lead title',text='Older title',at=now()-timedelta(days=5))
        Event.objects.create(deal=d,kind='Поступление',currency='USD',amount=450)
        self.assertContains(self.client.get('/finance',dict(start=localdate().isoformat())),'Older title')

    def test_feed_query(self):
        from django.test.utils import CaptureQueriesContext
        from django.db import connection
        with CaptureQueriesContext(connection) as ctx:
            self.client.get('/feed')
        self.assertFalse(any('"core_job"."vector"' in q["sql"] for q in ctx))

class CenterTests(TestCase):
    def test_agenda(self):
        from .models import Deal, Event, now
        from django.utils.timezone import localdate
        from datetime import timedelta
        for shift,stage in ((1,"Ответ"),(0,"Paid"),(-1,"Черновик"),(0,"Ответ"),(9,"Delivered")):
            d=Deal.objects.create(stage=stage,client='Example')
            Event.objects.create(deal=d,kind="Deadline",text=(localdate()+timedelta(days=shift)).isoformat())
        r=self.client.get("/overview")
        self.assertContains(r,"Today’s priorities")
        self.assertContains(r,"Review the draft before sending")
        self.assertEqual([d.alert for d in r.context["due"]],["Overdue","Today"])
        self.assertEqual(len(r.context["soon"]),1)
        self.assertEqual(len(r.context["work"]),1)

    def test_picks(self):
        from .models import Deal,Job,now
        from .center import picks
        from datetime import timedelta
        t=now()
        def make(title):
            j=Job.objects.create(deal=Deal.objects.create(),key=title,src="Jobicy",data=dict(title=title,kind="Контракт"))
            j.rank=1
            j.skill_hits=j.proof=["CRM"]
            j.score=5
            j.pub=t
            j.preferred=True
            return j
        rows=[make("CRM "+str(i)) for i in range(8)]
        rows[0].deal.stage="Paid"
        rows[1].expires=t
        rows[2].rank=2
        rows[3].deal.group="sent"
        rows[4].skill_hits=[]
        rows[5].pub=t-timedelta(days=10)
        rows[7].deal.group="same"
        duplicate=make("CRM duplicate")
        duplicate.deal.group="same"
        weak=make("Build integration")
        result=picks(rows+[duplicate,weak],{rows[6].deal_id},{"sent"},t)
        self.assertEqual(result,[rows[7],rows[5],weak])
        self.assertEqual(len(picks([make(str(i)) for i in range(8)],set(),set(),t)),5)

    def test_live_ranking(self):
        from .sources import assess_project
        def rating(title):
            return assess_project(title,"Build a CRM website",["CRM","Web Development"],["CRM","website"],"fixed",{"maximum":500},"USD",{"currency":"USD","rate":15})["score"]
        self.assertGreater(rating("Build CRM website"),rating("Design help"))
        self.assertEqual(rating("Build CRM website unpaid trial"),0)

class StrategyTests(TestCase):
    def setUp(self):
        from .models import Deal
        from .strategy import plan
        from django.utils.timezone import localdate
        self.today=localdate()
        self.read=lambda:plan(1000,self.today)
        self.d=Deal.objects.create(group="abc")
    def add(self,days,kind,amount=0,currency="",deal=None):
        from datetime import datetime,timedelta,time
        from django.utils.timezone import make_aware
        from .models import Event
        return Event.objects.create(deal=deal or self.d,kind=kind,amount=amount,currency=currency,
            at=make_aware(datetime.combine(self.today-timedelta(days=days),time(12))))
    def test_empty(self):
        self.assertIsNone(self.read()["baseline"])
        self.assertEqual(self.read()["totals"]["won_pct"],"—")
        self.assertContains(self.client.get("/strategy"),"Proposal performance")
    def test_cash(self):
        for days,value in [(91,8000),(90,600),(31,300),(0,4000)]:
            self.add(days,"Поступление",value,"USD")
        self.add(1,"Расход",150,"USD")
        self.add(2,"Поступление",500,"EUR")
        p=self.read()
        self.assertEqual((p["baseline"],p["gap"],p["weekly"]),(250,750,175))
        self.assertEqual(p["currencies"],["EUR"])
        self.assertContains(self.client.get("/strategy?target=1000"),"75000/(100*v)")
    def test_losses(self):
        self.add(60,"Расход",30,"USD")
        self.assertIsNone(self.read()["baseline"])
        self.add(5,"Расход",60,"USD")
        self.assertEqual(self.read()["gap"],1030)
    def test_linked(self):
        from .models import Deal
        other=Deal.objects.create(group="abc")
        self.add(45,"Поступление",200,"USD")
        self.add(40,"Отправлено вручную")
        self.add(39,"Отправлено вручную",deal=other)
        self.add(38,"Переговоры")
        self.add(37,"Paid",deal=other)
        self.assertEqual(self.read()["totals"]["paid"],0)
        self.add(3,"Поступление",100,"EUR",other)
        self.add(2,"Поступление",100,"EUR")
        t=self.read()["totals"]
        self.assertEqual([t[k] for k in ("sent","replied","won","paid")],[1]*4)
    def test_old_and_reopened(self):
        self.add(91,"Отправлено вручную")
        self.add(35,"Отправлено вручную")
        self.assertEqual(self.read()["totals"]["sent"],0)
    def test_bad_goal(self):
        self.assertContains(self.client.get("/strategy?target=-12"),"Invalid goal")
    def test_goal_met(self):
        self.add(80,"Поступление",3000,"USD")
        self.add(10,"Поступление",600,"USD")
        self.assertEqual(self.read()["gap"],0)
    def test_channel_threshold(self):
        from .models import Deal, Job
        for n in range(5):
            d=Deal.objects.create()
            Job.objects.create(deal=d,src="Jobicy",key=str(n),data={"title":"CRM"})
            self.add(14,"Отправлено вручную",deal=d)
            if n<2:
                self.add(5,"Поступление",100,"USD",d)
            if n<4:
                self.assertIsNone(self.read()["leader"])
        self.assertEqual(self.read()["leader"]["name"],"Jobicy")

class ReleaseTwoTests(TestCase):
    def test_empty_deals_and_event_only(self):
        from .models import Deal
        from .crm import tracked
        Deal.objects.create()
        d=Deal.objects.create()
        Event.objects.create(deal=d,kind="Lead title",text="Retained")
        self.assertEqual(list(tracked()),[d])
        self.assertFalse(tracked(True).exists())

    def test_cash_on_both_pages(self):
        from .models import Deal
        d=Deal.objects.create()
        for kind in ("Поступление","Расход"):
            Event.objects.create(kind=kind,currency="USD",amount=30,deal=d)
        for path in ("/stats","/finance"):
            r=self.client.get(path)
            self.assertEqual(len(r.context["payments"]),2)
            self.assertEqual(r.context["amounts"]["Поступление USD"],30)

    def test_geo(self):
        from .models import Deal
        j=Job(deal=Deal(),data=dict(title="CRM",body="US-only",geo="Worldwide",company="A",kind="Контракт"))
        self.assertEqual(rate(j,{"country":"Ukraine"}).rank,2)

    def test_overview_groups(self):
        from .models import Deal
        for n in range(2):
            Job.objects.create(deal=Deal.objects.create(group="shared"),src="Jobicy",key=str(n),
                data={"kind":"Контракт"},vector={"rows":[1]})
        r=self.client.get("/stats")
        self.assertEqual((r.context["total"],r.context["unique"]),(2,1))
        self.assertEqual(r.context["byType"],{"Контракт":2})
