import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const base='supabase/functions/nexus/'
const modules=new Map()
async function load(name){
 if(modules.has(name))return modules.get(name)
 const m=new vm.SourceTextModule(readFileSync(base+name,'utf8').replace(/^import .* from 'fast-xml-parser'$/m,''))
 modules.set(name,m)
 return m
}
const root=await load('api.mjs')
await root.link(spec=>load(spec.slice(2)))
await root.evaluate()
const {api}=root.namespace,{packet,deliver}=modules.get('pipeline.mjs').namespace
const {quote23,scoped23,insight}=modules.get('insight.mjs').namespace
const {personalize}=modules.get('rank.mjs').namespace
const {draftFor}=modules.get('pipeline.mjs').namespace
assert.equal(JSON.stringify(quote23(6,20,10,5,15)),'[138.89,158.89]')
assert.equal(quote23('1,5',10,0,0,0)[0],15)
for(const f of [-1,100,'','xx'])assert.equal(quote23(2,5,f,0,0),null)
const p={interests:['wordpress','website'],threshold:75}
const j={id:'freelancer',title:'Fix Elementor mobile CSS',region:'',kind:'project',money:'$100 USD fixed',body:'',published:new Date().toISOString()}
const rate=x=>insight({payload:x,rating:personalize(x,p)},p).rating
const r=rate(j)
assert.ok(r.brief23.small&&r.brief23.hits===2&&r.points>=75&&r.checkRegion&&!r.review)
assert.ok(!scoped23({...j,body:'full rebuild and migration'}))
assert.ok(!rate({...j,body:'US only'}).review)
assert.ok(rate({...j,money:'$10 USD fixed'}).points<75)
assert.match(draftFor(j,r),/affected screen/)
const sec='g'.repeat(44)
const req=await api(new Request('https://test/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':sec},body:JSON.stringify({message:{chat:{type:'private',id:2},from:{id:2},text:'/bid 6 20 10 5 15'}})}),async()=>[{id:2}],{WEBHOOK_SECRET:sec})
assert.match((await req.json()).text,/158.89/)
const local=readFileSync('Nexus/core/templates/cloud.html','utf8').split('function quote23(')[1].split(' const calc=')[0]
const calc=vm.runInNewContext('(function quote23('+local+')')
for(const hours of [0.25,1,4,8,36])for(const fee of [0,3.5,10,20])for(const reserve of [0,15,35]){
 const q=calc(hours,17.55,fee,2.34,reserve)
 assert.equal(JSON.stringify(q),JSON.stringify(quote23(hours,17.55,fee,2.34,reserve)))
 for(const i of [0,1]){
 const expected=(hours*17.55*(1+i*reserve/100)+2.34)/(1-fee/100)
 assert.ok(q[i]>=expected-1e-8&&q[i]<expected+0.01000001)
 }
}
const {createHmac}=await import('node:crypto')
async function mini(scope,body=''){
 const data=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:'{"id":1}'})
 const key=createHmac('sha256','WebAppData').update('fake').digest()
 data.set('hash',createHmac('sha256',key).update([...data].map(x=>x.join('=')).join('\n')).digest('hex'))
 const job={...j,url:'https://www.freelancer.com/projects/abc',money:'$10 USD fixed',body}
 const q=async sql=>sql.includes('select prefs')?[{prefs:p}]:[{src:'freelancer',cluster:'a'.repeat(64),payload:job}]
 return (await (await api(new Request('https://test/mini',{method:'POST',headers:{'x-nexus-view':scope},body:data.toString()}),q,{BOT_TOKEN:'fake'})).json()).cards
}
assert.equal((await mini('normal')).length,0)
assert.equal((await mini('small'))[0].below,true)
assert.equal((await mini('small','US only')).length,0)
