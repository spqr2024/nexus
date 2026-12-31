from unittest.mock import patch
from django.test import TestCase
from . import cloud

class Pilot(TestCase):
    def test_offline(self):
        with patch.dict('os.environ',NEXUS_FUNCTION_URL=''):
            self.assertContains(self.client.get('/monitoring'), 'Локальная подборка')
            self.assertContains(self.client.get('/monitoring?mode=cloud'), 'Облако ещё не подключено')
            self.assertEqual(self.client.get('/monitoring',REMOTE_ADDR='192.168.1.1').status_code,403)

    def test_secrets(self):
        with patch.dict('os.environ',NEXUS_FUNCTION_URL='https://demo.supabase.co.other.invalid/functions/v1/nexus',NEXUS_DESKTOP_KEY='b'*42):
            self.assertIsNone(cloud.settings())

    @patch('core.cloud.settings',return_value=('https://demo.supabase.co/functions/v1/nexus','a'*40))
    def test_report(self,config):
        job=dict(src='wwr',title='Hello <script>BAD</script>',url='https://weworkremotely.com/jobs/1',money='',region='Worldwide',rating=dict(points=90,skills=['Python'],flags=[]))
        data=dict(jobs=[job],sources=[],delivery=[],heartbeat=None,alerts=False,linked=False)
        with patch('core.cloud.remote',return_value=data):
            r=self.client.get('/monitoring?mode=cloud')
            self.assertContains(r,'Hello &lt;script&gt;')
            self.assertNotContains(r,'a'*40)
            job['url']='javascript:alert(1)'
            self.assertContains(self.client.get('/monitoring?mode=cloud'),'Не удалось обновить')

    def test_demo_is_separate(self):
        from .models import Job
        with patch('core.cloud.remote') as send:
            self.assertContains(self.client.get('/monitoring?mode=demo'),'вымышленных')
            self.assertFalse(Job.objects.exists())
            send.assert_not_called()

    def test_local_ranking(self):
        from .sources import J,save
        from .queue import profile
        p=profile()
        p.data={'skills':'Python','country':'Ukraine'}
        p.save()
        save(J,('t',None,dict(title='Python project',body='Build a Telegram bot',kind='Проект',
            geo='Worldwide',money='500 USD',company='Demo',url='https://jobicy.com/jobs/one')))
        r=self.client.get('/monitoring?mode=local')
        self.assertContains(r,'Python project')
        self.assertContains(r,'500 USD')
