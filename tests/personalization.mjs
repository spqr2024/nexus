import vm from 'node:vm'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const mod=new vm.SourceTextModule(readFileSync('supabase/functions/nexus/rank.mjs','utf8'))
await mod.link(()=>new vm.SyntheticModule(['feeds','clean'],()=>{}))
await mod.evaluate()
const prefs=JSON.parse(readFileSync('tests/interests.json','utf8'))
const sample={title:'Build a Telegram bot',kind:'Freelance',money:'',region:'Worldwide',body:'',published:new Date().toISOString()}
const rank=patch=>mod.namespace.personalize({...sample,...patch},prefs)
assert.ok(rank({}).review)
assert.ok(rank({title:'n8n workflow automation',region:'Ukraine',kind:'Contract'}).review)
assert.ok(!rank({region:'USA Only'}).review)
assert.ok(!rank({region:'Europe'}).review)
assert.ok(!rank({kind:'Full-Time'}).review)
assert.ok(rank({title:'Freelance Copywriter',body:'Landing pages and websites'}).points<20)
assert.ok(rank({published:'2024-01-01'}).points<20)
assert.ok(!rank({title:'Senior Shopify Developer'}).review)
assert.ok(!rank({body:'US only'}).review)
assert.ok(!rank({published:null}).review)
console.log('10 ranking checks passed')
const lead={id:'freelancer',region:'',title:'Website development',body:'Web development'}
const x=rank(lead)
assert.ok(x.checkRegion&&x.points===75&&!x.eligible&&!x.review)
for(const patch of [{body:'Web development UK only'},{body:'Web development must be located in Canada'},{id:'jobicy'},{region:'Germany'},{published:null},{title:'Senior website development'}])assert.ok(!rank({...lead,...patch}).checkRegion)
console.log('7 location checks passed')
