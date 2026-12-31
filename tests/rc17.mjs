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
const key='x'.repeat(40),hook='y'.repeat(40)
const invoke=(path,headers,body,q)=>api(new Request('https://example.org/'+path,{method:'POST',headers,body:JSON.stringify(body)}),q,{DESKTOP_KEY:key,WEBHOOK_SECRET:hook})
const privateData={work:{'hunt-w1':{src:'hunt',state:'done',revenue:300,time:12,secret:'omit',scenario:{fee:20}}}}
const deny=async()=>{throw Error('unexpected access')}
assert.equal((await invoke('journal',{}, {},deny)).status,403)
assert.equal((await invoke('journal',{'x-nexus-key':hook},{},deny)).status,403)
const authorized={'x-nexus-key':key}
const result=await invoke('journal',authorized,{},async()=>[privateData])
assert.equal(result.headers.get('cache-control'),'no-store')
assert.deepEqual(await result.json(),{items:[{src:'hunt',code:'w1',state:'done',time:12,revenue:300}]})
assert.equal((await invoke('journal',authorized,{},async()=>[{work:{'x-test':{src:'hunt',state:'sent'}}}])).status,422)
const health=(type,q)=>invoke('telegram',{'x-telegram-bot-api-secret-token':hook},{message:{chat:{type,id:1},from:{id:1},text:'/health'}},q)
assert.deepEqual(await (await health('group',deny)).json(),{})
assert.deepEqual(await (await health('private',async()=>[])).json(),{})
const h=await (await health('private',async()=>[{online:true,alerts:true,delivered:7,attention:['hunt'],errors:1,records:1,fresh:50}])).json()
assert.ok(h.text.includes('Freelancehunt')&&h.text.includes('Telegram · 7')&&!h.allow_paid_broadcast)
const {report}=modules.get('pipeline.mjs').namespace
const r=await report(async sql=>sql.includes('select heartbeat')?[{prefs:{...privateData,private:'secret',threshold:75}}]:[],true,16)
assert.ok(!JSON.stringify(r).includes('secret')&&r.prefs.threshold===75)
console.log('RC17 authentication, projection and health OK')
