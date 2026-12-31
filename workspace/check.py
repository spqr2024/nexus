from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox'])
 p=b.new_page(viewport={'width':375,'height':812})
 p.set_default_timeout(2400)
 errors=[]
 p.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
 p.on('dialog',lambda d:d.accept())
 html=Path(__file__).with_name('workspace.html').read_text()
 x=dict(cards=[],log=[],today='2026-12-29',daily=[0]*90,used=0,limit=30)
 actions=[]
 def route(r):
  if r.request.url.endswith('/data'):
   a=r.request.headers.get('x-nexus-action')
   if a:
    actions.append(a)
    if a=='save':x['cards'][0].update(saved=True)
   return r.fulfill(json=x)
  if 'telegram.org' in r.request.url:return r.fulfill(body='window.Telegram={WebApp:{initData:"mock",ready(){},expand(){}}}')
  r.fulfill(content_type='text/html',body=html)
 p.route('**/*',route)
 p.goto('https://test.invalid/workspace')
 def click(k):p.locator('[data-do="'+k+'"]').last.click()
 p.wait_for_selector('.chart')
 assert 'NaN' not in p.content().split('<dialog')[0]
 x.update(cards=[dict(title='Web <img src=x> development on Shopify',money='$300',platform='hunt',ref='a'*64,src='Freelancehunt',points=87,url='https://example.com',draft='Hello </textarea>')],log=[dict(platform='hunt',source='Freelancehunt',code='abc',state='sent')],daily=[0]*83+[10,20,6,7,21,9,15])
 click('refresh');p.wait_for_selector('.job');p.screenshot()
 for w in [320,390,980]:
  p.set_viewport_size({'width':w,'height':830})
  for v in range(5):
   click('view-'+str(v))
   assert p.evaluate('document.documentElement.scrollWidth')<=w,(v,w)
 click('range-2');click('day-3');click('view-1');click('job-0')
 assert p.locator('#draft').input_value()=='Hello </textarea>' and not p.locator('img').count()
 click('save-0');click('view-2');p.wait_for_selector('.job')
 click('view-3');click('won-0');click('profile');click('lang-1');click('color-1');click('close')
 assert actions==['save','hunt:abc:won'] and not errors
 p.unroute('**/*')
 p.route('**/*',lambda r:r.fulfill(status=403,body='{}'))
 click('refresh');p.get_by_text('Reopen Workspace',exact=False).wait_for()
 print('PASS mobile')
