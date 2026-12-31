from pathlib import Path
from playwright.sync_api import sync_playwright
import zipfile,os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width in [390,1280]:
  p=b.new_page(viewport={'width':width,'height':800})
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(1800)
  p.set_content('<html lang="en"><div id="studio211"></div><script>'+Path('studio.js').read_text()+'</script>')
  p.click('#launch');assert p.locator('#retry').is_visible();p.click('#demo')
  for i in ['technical','short','professional','t1','reply','t2']:p.click('#'+i)
  p.fill('#brief','Тест проекта');p.fill('#req','Tests')
  p.check('#consent');p.fill('#brief','token=demo');assert not p.is_checked('#consent');p.click('#show');assert 'token=demo' not in p.input_value('#kit');p.fill('#brief','Тест проекта')
  p.check('#consent')
  with p.expect_download() as f:p.click('#zip')
  with zipfile.ZipFile(f.value.path()) as z:
   assert z.testzip() is None and len(z.namelist())==8 and 'Тест' in z.read('PROJECT.md').decode()
  p.click('#t3');p.fill('#avg','300');p.fill('#conv','20')
  assert '30 proposals' in p.inner_text('#plan')
  p.fill('#gross','200');p.fill('#actual','8');p.fill('#rev','2')
  assert '20.00/h' in p.inner_text('#fact')
  for i in ['t4','t5','lang','t0','tone','small']:
   p.click('#'+i)
   assert p.locator('#stage').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  assert not errors,errors
  print('Studio OK',width)
