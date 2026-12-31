from pathlib import Path
from playwright.sync_api import sync_playwright
import re
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for f in ['mini.html','workspace/workspace.html']:
  page=b.new_page(viewport={'width':390,'height':844})
  errs=[]
  page.on('pageerror',lambda e:errs.append(str(e)))
  x=dict(lang101='en',today='2026-12-30',daily=[1]*90,log=[],used=3,limit=30,total=1,unique=1,regional=1,ready=1,cards=[dict(ref='a'*64,src='Freelancer',points=79,platform='freelancer',title='Elementor Website Modernization',money='£250',url='https://www.freelancer.com/',draft='Hi! Elementor Pro?',repo='https://github.com/spqr2024/forma-studio')])
  x['github111']=dict(ok=True,fresh=True,items=[dict(id=1516593738,slug='leadflow',name='LeadFlow',tags=['CRM'],description='Automation',enabled=False,active=False)])
  x['studio211']=dict(jobs=[],hours=[0]*24)
  def route(r):
   if r.request.url.endswith('/data'):
    lang=r.request.headers.get('x-nexus-action','')
    if lang=='ghyes:1516593738':x['github111']['items'][0].update(active=True,enabled=True)
    if lang.startswith('lang-'):x['lang101']=lang[5:]
    r.fulfill(json=x)
   elif r.request.url.endswith('js'):r.fulfill(body='window.Telegram={WebApp:{initData:"fake",ready(){},expand(){}}}',content_type='application/javascript')
   else:r.fulfill(body=Path(f).read_text(),content_type='text/html')
  page.route('**/*',route)
  page.set_default_timeout(2200)
  page.goto('https://nexus.test/',wait_until='domcontentloaded')
  page.wait_for_timeout(250)
  print(f,errs,page.locator('body').inner_text()[:210])
  assert not re.search('[А-Яа-я]',page.locator('body').inner_text())
  if 'workspace' in f:page.locator('[data-do="view-8"]').first.click()
  else:page.get_by_text('GitHub · Portfolio',exact=False).click()
  page.get_by_text('Approve for proposals').click()
  page.get_by_text('Disable in proposals').wait_for()
  if 'workspace' in f:page.locator('[data-do="view-0"]').first.click()
  if 'workspace' in f:page.locator('[data-do="job-0"]').first.click()
  page.get_by_text('Generate proposal',exact=False).first.click()
  for _ in range(2):page.get_by_text('Add project link').click()
  assert page.locator('textarea:visible').input_value().count('https://')==1
  if 'workspace' in f:
   page.keyboard.press('Escape')
   page.locator('[data-do="profile"]').first.click()
   page.locator('[data-do="lang-0"]').click()
  else:page.locator('#language').click()
  page.wait_for_timeout(200)
  assert x['lang101']=='ru' and page.locator('html').get_attribute('lang')=='ru' and not errs,errs
  page.keyboard.press('Escape')
  page.locator('#studio211 #launch').click()
  page.locator('#studio211 #t5').click()
  page.select_option('#studio211 #repo','0')
  for k in ['problem','solution','result']:page.fill('#studio211 #'+k,'Test')
  page.click('#studio211 #prepare')
  assert 'LeadFlow' in page.input_value('#studio211 #case')
  assert not errs,errs
  assert page.locator("#stage").evaluate("e=>e.offsetWidth===innerWidth")
  page.click("#studio211 #close")
  page.locator("#studio211 #launch").wait_for()
  x["cards"][0].pop("repo")
  page.evaluate("sync()" if "workspace" in f else "reload()")
  assert page.evaluate("drafts.size") == 0, f
  assert not errs,errs
  print('OK')
  page.close()
 b.close()
