from django.test import TestCase
from django.utils.timezone import localdate
from datetime import timedelta
from .models import Deal,Event
class ReleaseSix(TestCase):
    def test_due(self):
        for name,days,stage in [('A',-1,''),('B',0,''),('C',1,''),('D',-2,'Paid')]:
            d=Deal.objects.create(client=name,stage=stage)
            Event.objects.create(deal=d,kind='Deadline',text=(localdate()+timedelta(days=days)).isoformat())
        for route in ['/crm','/clients']:
            ctx=self.client.get(route).context
            self.assertEqual((ctx['today_count'],ctx['overdue_count']),(1,1))
            for term,name in [('Today','B'),('Overdue','A')]:
                self.assertEqual([d.client for d in self.client.get(route+'?when='+term).context['deals']],[name])
    def test_dates(self):
        for route in ['/stats','/finance']:
            ctx=self.client.get(route).context
            self.assertEqual(ctx['days6'],(localdate()-timedelta(days=29)).isoformat())
            self.assertEqual(ctx['week6'],(localdate()-timedelta(days=6)).isoformat())
            self.assertEqual(ctx['month6'],localdate().replace(day=1).isoformat())
    def test_money(self):
        d=Deal.objects.create(client='Shop')
        for u,v in [('USD',300),('EUR',400)]:
            Event.objects.create(deal=d,kind='Поступление',currency=u,amount=v)
        ledger=self.client.get('/finance?goal=1500').context['ledger']
        self.assertEqual(ledger['remaining'],1200)
        self.assertEqual(self.client.get('/finance?goal=-10').context['ledger']['goal'],2000)
    def test_examples(self):
        self.client.post('/profile',dict(action='example',title='Form',tags='Python',note='I made a form.',link=''))
        self.assertContains(self.client.get('/portfolio'),'data-state="no"')

    def test_portfolio_route(self):
        from core.queue import profile
        before=profile().data.copy()
        page=self.client.get('/portfolio')
        self.assertContains(page,'href="/portfolio"')
        self.assertNotContains(page,'value="profile"')
        self.assertNotContains(self.client.get('/profile'),'id="portfolio"')
        data=dict(action='example',title='Form',tags='Python',note='I made a form.',link='')
        self.assertRedirects(self.client.post('/portfolio',data),'/portfolio?saved=1')
        saved=profile().data['examples'][0]
        self.assertContains(self.client.get('/portfolio'),'value="Form"')
        self.client.post('/portfolio',dict(data,key=saved['key'],title='Updated form'))
        self.assertContains(self.client.get('/portfolio'),'value="Updated form"')
        self.client.post('/portfolio',dict(action='remove_example',key=saved['key']))
        self.assertEqual(profile().data.get('examples'),[])
        self.assertEqual(profile().data.get('skills'),before.get('skills'))
