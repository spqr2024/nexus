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
const {quality18,canNotify}=modules.get('pipeline.mjs').namespace
const {insight}=modules.get('insight.mjs').namespace
const prefs={interests:['website'],threshold:75}
const job=(title,body='',cluster='one')=>insight({cluster,notify:true,src:'freelancer',payload:{title,body,id:'freelancer',money:'$500 USD',published:new Date().toISOString()},rating:{points:80,flags:[],format:'Заказ',skills:['website']}},prefs)
const bad=job('Drive Website Traffic Through Social Media')
const good=job('Build a website to drive traffic')
assert.ok(!canNotify(bad,prefs)&&canNotify(good,prefs))
assert.ok(!canNotify(job('Website','An unpaid test assignment is required'),prefs))
assert.ok(canNotify(job('Website','No unpaid test assignment'),prefs))
assert.ok(!canNotify(job('Website','Candidates from India only'),prefs))
const regional=job('Website','','two')
regional.rating.checkRegion=true
regional.rating.flags=['Уточнить доступность из Украины']
const below=job('Website','','three')
below.rating.points=70
const sample=quality18([bad,good,regional,below,{...bad,cluster:'four'}],prefs)
assert.deepEqual([sample.unique,sample.duplicates,sample.ready,sample.regional,sample.below,sample.blocked],[4,1,1,1,1,1])
const request=(type,q)=>api(new Request('https://example.org/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'z'.repeat(40)},body:JSON.stringify({message:{chat:{type,id:1},from:{id:1},text:'/quality'}})}),q,{WEBHOOK_SECRET:'z'.repeat(40)})
assert.deepEqual(await (await request('group',()=>{throw Error()})).json(),{})
assert.deepEqual(await (await request('private',async()=>[])).json(),{})
const res=await (await request('private',async sql=>sql.includes('select prefs')?[{prefs}]:[])).json()
assert.ok(res.text.includes('Уникальных · 0')&&!res.allow_paid_broadcast)
