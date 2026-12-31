import django,os
os.environ.setdefault('DJANGO_SETTINGS_MODULE','settings')
django.setup()
from django.test import Client
from unittest.mock import patch
from django.core.management import call_command
from django.conf import settings
assert settings.DATABASES['default']['NAME']==':memory:'
call_command('migrate',verbosity=0)
c=Client(HTTP_HOST='localhost',enforce_csrf_checks=True)
with patch('core.cloud.remote',side_effect=ValueError):
 assert c.get('/studio',REMOTE_ADDR='10.0.0.1').status_code==403
 page=c.get('/studio')
 assert page.status_code==200 and b'offline' in page.content
 assert c.post('/studio',{},content_type='application/json').status_code==403
 def send(t):
  return c.post('/studio',dict(en=True,text=t),content_type='application/json',HTTP_X_CSRFTOKEN=c.cookies['csrftoken'].value)
 with patch('core.ai.Ollama') as model:
  assert send('test@example.org').status_code==400
  assert send('x'*2501).status_code==400
  assert not model.called
  model.return_value.call.return_value={'message':{'content':'test'}}
  assert send('How much for a landing page?').json()=={'reply':'test'}
 print('Desktop offline, local access, CSRF, sensitive data and model stub OK')
