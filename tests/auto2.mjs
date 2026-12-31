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
const run=(text,q,id=1)=>invoke('telegram',{'x-telegram-bot-api-secret-token':hook},{message:{text,chat:{type:'private',id},from:{id}}},q).then(r=>r.json())
const prefs={threshold:75,from:23,to:8}
const owner=async(sql,args)=>sql.startsWith('select prefs')?[{prefs,alerts:true}]:deny()
assert.equal((await run('/settings',async()=>[])).text,undefined)
assert.match((await run('/settings',owner)).text,/75\/100/)
for (const a of ['64 0 10','105 0 4','80 5 5','80 24 5','80 -1 0'])assert.match((await run('/settings '+a,owner)).text,/65–100/)
const r=await run('/settings 81 22 7',async(sql,args)=>{
 if(sql.startsWith('select prefs'))return owner(sql)
 assert.equal(args[1],1)
 assert.equal(JSON.parse(args[0]).from,22)
 assert.ok(sql.includes('configRev'))
 return [{id:1}]
})
assert.match(r.text,/81\/100/)
const data={...Object.fromEntries(['skills','portfolio','regions','exclude','types','deliverables'].map(k=>[k,[]])),threshold:75,from:23,to:8,hourlyUSD:0,projectUSD:0,configRev:'stale'}
assert.ok((await (await invoke('config',authorized,data,async(sql,args)=>{assert.equal(args[3],'stale');return []})).json()).conflict)
const ids=Array.from({length:37},(_,n)=>n.toString(16).padStart(64,'0'))
prefs.votes=Object.fromEntries(ids.map((k,i)=>[k,{mark:i?'yes':'maybe',at:String(i).padStart(3,'0')}]))
const jobs=ids.slice(1).map((cluster,i)=>({cluster,src:'freelancer',payload:{id:'freelancer',url:'https://www.freelancer.com/projects/'+i,title:'CSS '+i,body:'',money:'',region:'',kind:'project',published:new Date().toISOString()}}))
const db=async(sql,args)=>{
 if(sql.startsWith('select prefs'))return owner(sql)
 if(sql.startsWith('select heartbeat'))return [{prefs,alerts:true,linked:true}]
 if(sql.includes('distinct on(j.cluster)')){
  assert.ok(sql.includes('j.expires>now()')&&sql.includes('nexus.allowed'))
  assert.equal(JSON.parse(args[0]).length,36)
  return [...jobs]
 }
 return []
}
assert.equal((await run('/saved',db)).reply_markup.inline_keyboard.length,5)
assert.equal((await run('/saved 8',db)).reply_markup.inline_keyboard.length,1)
assert.equal((await invoke('favorites',{}, {page:1},deny)).status,403)
const saved=await (await invoke('favorites',authorized,{page:2},db)).json()
assert.equal(saved.starred,36);assert.equal(saved.jobs.length,6)
assert.equal(saved.jobs.at(-1).ref,ids[1])
assert.equal(saved.jobs[0].rating.vote,'yes')
