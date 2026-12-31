from django.test import TestCase
from unittest.mock import patch

class GithubSync(TestCase):
    @patch('core.cloud.settings',return_value=('mock','secret'))
    @patch('core.cloud.remote')
    def test_portfolio(self,remote,_):
        remote.return_value={'ok':True,'fresh':True,'items':[dict(id=1516593738,name="LeadFlow",description="<iframe>",active=False,enabled=False,slug="leadflow",tags=["n8n"])]}
        response=self.client.get('/portfolio')
        self.assertContains(response,'ghyes:1516593738')
        self.assertContains(response,'&lt;iframe&gt;')
        self.assertEqual(self.client.post('/portfolio',{'action':'github111','change':'ghyes:1516593738'}).status_code,302)
        remote.assert_called_with('github111',{'action':'ghyes:1516593738'})
        self.assertEqual(self.client.post('/portfolio',{'action':'github111','change':'admin'}).status_code,400)
