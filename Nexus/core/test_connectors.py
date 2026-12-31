from unittest.mock import patch
import os
from django.test import TestCase
from . import policy, sources, extra
from .models import Job
from .views import profile

class Connectors(TestCase):
    def setUp(self):
        p=profile()
        p.data={"skills":"Python","country":"Ukraine"}
        p.save()

    def test_gate_and_header(self):
        with patch.dict(os.environ,NEXUS_FREELANCER_APPROVAL="",NEXUS_FREELANCER_TOKEN="fake-only"),patch("core.sources.fetch") as get:
            self.assertFalse(policy.freelancer_allowed())
            os.environ["NEXUS_FREELANCER_APPROVAL"]="true"
            self.assertFalse(policy.freelancer_allowed())
            os.environ["NEXUS_FREELANCER_APPROVAL"]="CASE-1234"
            get.return_value={"status":"success","result":{"projects":[]}}
            r=self.client.post("/sources",dict(action="projects_live",terms="on"))
            self.assertEqual(get.call_args.kwargs["headers"],{"Freelancer-OAuth-V1":"fake-only"})
            self.assertNotContains(r,"fake-only")
            self.assertFalse(Job.objects.exists())

    def test_all_preview(self):
        feeds=[{"data":[dict(title="Python Developer",url="https://startup.jobs/python",company={"name":"A"})]},
        {"data":[{"attributes":{"title":"Python Dev"},"links":{"public_url":"https://www.getonbrd.com/jobs/a"}}]},
        b'<rss><channel><item><title>Python Data</title><link>https://weworkremotely.com/remote-jobs/1</link></item></channel></rss>',
        [{"legal":"info"},dict(position="Python Engineer",url="https://remoteOK.com/remote-jobs/a")]]
        with patch.dict(os.environ,NEXUS_STARTUP_JOBS_KEY="test-only"),patch("core.extra.fetch",side_effect=feeds) as get:
            r=self.client.post("/sources",{"action":"discover",**{k:"on" for k in extra.EXTRA}})
            self.assertEqual({x["origin"] for x in r.context["preview"]["rows"]},set(extra.EXTRA))
            self.assertEqual(get.call_args_list[0].args[2],{"Authorization":"Bearer test-only"})
            self.assertTrue(all(len(c.args)==1 and "headers" not in c.kwargs or len(c.args)==2 for c in get.call_args_list[1:]))
            self.assertNotContains(r,"test-only")
            self.assertFalse(Job.objects.exists())

    def test_no_key(self):
        with patch.dict(os.environ,NEXUS_STARTUP_JOBS_KEY=""),patch("core.extra.fetch") as get:
            r=self.client.post("/sources",{"action":"discover","Startup Jobs":"on"})
            self.assertContains(r,"нужен ключ API")
            get.assert_not_called()

    def test_bad_url(self):
        with self.assertRaises(ValueError):
            extra.parse("Remote OK",dict(position="Dev",url="https://remoteok.com.example.org/"))

    def test_bad_xml(self):
        with patch("core.extra.fetch",return_value=b'<!DOCTYPE rss><rss><channel/></rss>'):
            with self.assertRaises(sources.Failure):extra.feed()

    def test_isolation(self):
        with patch("core.extra.fetch",side_effect=[ValueError(),[dict(position="Python",url="https://remoteok.com/job")]]):
            r=self.client.post("/sources",{"action":"discover","Get on Board":"on","Remote OK":"on"})
            self.assertEqual(len(r.context["preview"]["rows"]),1)
            self.assertContains(r,"Get on Board · unavailable")
