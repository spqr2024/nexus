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
import {createHmac} from 'node:crypto'
for(const cmd of ['/mini','/workspace']){
 const r=await run(cmd,async()=>[{}])
 assert.deepEqual(r.reply_markup.inline_keyboard.map(x=>new URL(x[0].web_app.url).pathname),['/','/workspace'])
}
const token='test'
const d=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:1})})
d.set('hash',createHmac('sha256',createHmac('sha256','WebAppData').update(token).digest()).update([...d].map(x=>x.join('=')).join('\n')).digest('hex'))
const ref='b'.repeat(64)
const sample={prefs:{votes:{[ref]:{mark:'yes'}},work16:{'hunt-ab':{state:'won',src:'hunt',revenue:77}}}}
const q=async(sql,args)=>{
 if(sql.startsWith('select prefs'))return [sample]
 if(sql.includes('jsonb_array_elements_text'))return [{src:'hunt',cluster:ref,payload:{title:'test',url:'https://example.org'}}]
 if(sql.includes('update nexus.profile')){assert.deepEqual(args,[ref,'',1,null,true]);return [{}]}
 return []
}
const request=(view='workspace',action='',raw=d.toString())=>api(new Request('https://test/mini',{method:'POST',headers:{'x-nexus-view':view,'x-nexus-action':action,'x-nexus-listing':ref},body:raw}),q,{BOT_TOKEN:token})
assert.equal((await request('workspace','save','bad')).status,403)
assert.equal((await request('normal','save')).status,400)
assert.equal((await request('workspace','remove')).status,200)
const payload=await (await request()).json()
assert.equal(payload.cards[0].saved,true)
assert.equal(payload.log[0].state,'won')
assert.equal(payload.daily.length,90)
assert.ok(!JSON.stringify(payload).includes('revenue'))
assert.ok(!(await (await request('normal')).json()).daily)
const ctx=vm.createContext({addEventListener(){},Response,URL})
vm.runInContext(readFileSync('workspace-worker.js','utf8'),ctx)
const get=async path=>(await ctx.route(new Request('https://test'+path))).text()
assert.equal(await get('/workspace'),readFileSync('workspace/workspace.html','utf8'))
assert.equal((await get('/')).trim(),readFileSync('mini.html','utf8').trim())
console.log('PASS Workspace API')
let w=null
const device='a'.repeat(32)
const db=async(sql,args)=>{
 if(sql.startsWith('select chat_id,workspace51'))return [{chat_id:1,w}]
 if(sql.startsWith('select workspace51'))return [{w}]
 if(sql.startsWith('update nexus.profile set workspace51=')){
  if((w?.rev||'')!==args[2]||args[1]!==1)return []
  w={...w,...JSON.parse(args[0])}
  return [{id:1}]
 }
 return q(sql,args)
}
const desk=x=>invoke('workspace51',authorized,{device,...x},db)
const {owner}=await (await desk({})).json()
assert.equal((await desk({owner,rev:'',snapshot:{deals:[{id:3,base:'v1'}],examples:[]}})).status,200)
const edit={id:'d'.repeat(32),rev:w.rev,target:'3',kind:'payment',fields:{amount:'11',currency:'USD',kind:'Расход'}}
const update=raw=>api(new Request('https://test/mini',{method:'POST',headers:{'x-nexus-view':'workspace','x-nexus-action':'edit51'},body:JSON.stringify({raw,edit})}),db,{BOT_TOKEN:token})
assert.equal((await update('bad')).status,403)
assert.equal((await update(d.toString())).status,200)
assert.equal((await update(d.toString())).status,409)
assert.equal((await desk({owner,rev:edit.rev,snapshot:{}})).status,409)
assert.equal((await desk({device:'c'.repeat(32)})).status,409)
assert.equal((await (await desk({})).json()).pending[0].base,'v1')
console.log('PASS Office API')
const {deadlines61}=modules.get('pipeline.mjs').namespace
const now=new Date('2026-12-29T09:00Z')
const p={prefs:{},chat_id:1,alerts:true,workspace51:{stamp:now.toISOString(),rev:'v',snapshot:{remind61:true,deals:[{deadline:'2026-12-30',follow:'2026-12-29',steps:[{done:false,due:'2026-12-27'},{done:true,due:'2026-12-28'}]},{stage:'Paid',deadline:'2026-12-30'}]}}}
let attempts=0,sends=0
const remind=()=>deadlines61(async()=>++attempts===1?[{id:1}]:[],p,{BOT_TOKEN:'mock'},async(url,options)=>{
 const msg=JSON.parse(options.body)
 assert.match(msg.text,/Просрочено · 1\nСегодня · 1\nЗавтра · 1/)
 assert.equal(msg.allow_paid_broadcast,false)
 sends++
},now)
await remind();await remind()
p.prefs={from:10,to:12}
await remind()
p.prefs={};p.alerts=false;await remind()
assert.deepEqual([attempts,sends],[2,1])
w.snapshot.plan61=true;w.snapshot.deals[0].checkrev='11'
Object.assign(edit,{rev:w.rev,id:'3'.repeat(32),kind:'tasks',fields:{t0:'Review',c0:'on'}})
assert.equal((await update(d.toString())).status,200)
assert.equal(w.pending.at(-1).base,'11')
console.log('PASS reminders and checklist API')
w.snapshot.work71={desktop:false}
w.snapshot.deals[0].stage='In progress'
Object.assign(edit,{id:'1'.repeat(32),kind:'start71',rev:w.rev,fields:{}})
assert.equal((await update(d.toString())).status,200)
assert.equal(w.clock71.id,edit.id)
assert.equal((await update(d.toString())).status,409)
w.clock71.start=new Date(Date.now()-120000).toISOString()
edit.kind='stop71';edit.fields.token='bad'
assert.equal((await update(d.toString())).status,409)
edit.fields.token=edit.id
assert.equal((await update(d.toString())).status,200)
assert.equal(w.clock71,null)
assert.equal(w.pending.at(-1).kind,'timer')
assert.equal((await update(d.toString())).status,409)
const {weekly71}=modules.get('pipeline.mjs').namespace
p.alerts=true
p.workspace51.snapshot.work71={date:'2026-12-29',week:{start:'2026-12-21',end:'2026-12-27',minutes:150,net:{USD:'210',EUR:'-5'}},active:2}
let reports=0
const week=()=>weekly71(async()=>[{id:1}],p,{BOT_TOKEN:'mock'},async(url,o)=>{
 reports++
 const r=JSON.parse(o.body)
 assert.equal(r.allow_paid_broadcast,false)
 assert.match(r.text,/2.50/)
 assert.match(r.text,/EUR · -5/)
},now)
await week()
p.workspace51.weekSent='2026-12-21';await week()
assert.equal(reports,1)
console.log('RC7 timer and weekly summary OK')
