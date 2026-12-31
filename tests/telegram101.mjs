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
const {telegram101}=root.namespace
const {proposal101,packet101}=modules.get('pipeline.mjs').namespace
const {examples}=modules.get('insight.mjs').namespace
const env={BOT_TOKEN:'mock',WEBHOOK_SECRET:'a'.repeat(40)}
const prefs={github:'spqr2024',threshold:75,skills:['wordpress'],interests:['wordpress']}
const user={id:123},chat={id:123,type:'private'},ref='a'.repeat(64)
const job={title:'Modernize <Elementor> & WordPress',id:'freelancer',body:'Build pages',url:'https://www.freelancer.com/projects/example',money:'£250 – £750 GBP',published:new Date().toISOString(),region:'Worldwide'}
let requests=0
const fn=async(url,opt)=>{
 if(url.endsWith('/setMyCommands'))assert.ok(JSON.parse(opt.body).commands.some(x=>x.command==='lang')&&!JSON.parse(opt.body).commands.some(x=>x.command==='studio'))
 if(url.endsWith('/readme'))return new Response('Python');if(url.includes('api.github.com')){requests++;return Response.json(examples.map(e=>({name:e.slug,id:e.id,owner:{login:'spqr2024',id:202518089},private:false,language:'Python',pushed_at:'2026-12-01'})))}
 assert.match(url,/setMyCommands|answerCallbackQuery/)
 return Response.json({ok:true})
}
let settingsWrites=0
const q=async(sql,args)=>{
 if(args?.[0]==="first211"||args?.[0]==="alerts211")settingsWrites++
 if(sql.includes('select j.* from nexus.jobs j join nexus.allowed a'))return [{src:job.id,payload:job,cluster:ref,notify:true}]
 if(sql.includes('row_number()'))return []
 if(sql.includes('cross join nexus.sources'))return [{id:'freelancer',active:3,manual:2,ready:1,status:'задержка'}]
 return [{prefs,id:1,alerts:true,online:true,fresh:100,delivered:3,errors:0,records:12,healthy:21,total:21,jobs:90,used:4,ack:3,votes:0}]
}
async function run(input,cb=false,reply=false){
 const data=cb?{callback_query:{from:user,id:'c',data:input,message:{chat,message_id:33}}}:{message:{from:user,chat,text:input,reply_to_message:reply?{message_id:33}:undefined}}
 const req=new Request('https://example.org/nexus/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.WEBHOOK_SECRET},body:JSON.stringify(data)})
 const x=await (await telegram101(req,q,env,fn)).json()
 assert.ok(x.text&&!/undefined|\[object Object\]|NaN|\\n/.test(x.text),input+' '+x.text)
 if(prefs.lang101==='en'&&input!=='/language'&&input!=='/ru')assert.doesNotMatch(x.text,/[а-яё]/i,input+' '+x.text)
 if(!cb){assert.equal(x.parse_mode,'HTML');assert.equal(x.allow_paid_broadcast,false)}
 if(x.reply_markup)for(const b of x.reply_markup.inline_keyboard.flat()){if(b.copy_text)assert.ok(b.copy_text.text.length<=256);if(b.callback_data)assert.ok(Buffer.byteLength(b.callback_data)<=64)}
 return x
}
for(const lang of ['ru','en']){
 prefs.lang101=lang
 assert.deepEqual(await run('/lang'),await run('/language'))
 assert.deepEqual(await run('/lang '+lang),await run('/language '+lang))
 for(const cmd of 'studio first digest goal mini workspace language preview review draft status quality sources health portfolio github saved progress taste settings top day bid fees costs rate work results'.split(' '))await run('/'+cmd)
 for(const s of ['/bid 6 20 10 5 15','/rate 300 20 10 15','/work list','/work freelancer web01 sent','/fees freelancer 10 15 20','/costs 10 15 20','/saved x','/settings 65 23 8','/yes'])await run(s)
 const demo=await run('/preview')
 const answer=await run(demo.reply_markup.inline_keyboard[0][0].callback_data,true)
 assert.match(answer.reply_markup.inline_keyboard[0][0].copy_text.text,/Elementor Pro/)
 await run('nx8:yes:demo',true)
 await run('nx10:'+ref.slice(0,24)+':freelancer',true)
 await run('/draft',false,true)
 await run('/'+lang)
}
assert.equal(requests,1)
assert.ok(packet101(job,{points:77},prefs,ref).text.includes('&lt;Elementor&gt; &amp;'))
for(const body of ['No cover letter','CV only','No AI proposals'])assert.equal(proposal101({...job,body},{},prefs).draft,'')
assert.equal(proposal101(job,{noAI:true},prefs).draft,'')
const site={...job,title:'Architecture studio landing page',body:'responsive portfolio website'}
assert.match(proposal101(site,{},prefs).repo,/forma-studio/)
assert.ok(!proposal101({...site,body:'no links'}, {},prefs).repo)
console.log('PASS bilingual bot commands, GitHub, callbacks, claims, links, draft restrictions')
prefs.lang101='en'
const f={id:1516593738,slug:'leadflow',tags:['CRM','n8n']}
prefs.gh11.ids.push(f.id)
prefs.gh11.repos.push(f)
let last=''
const button=async data=>{
 const req=new Request('https://example.org/nexus/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':env.WEBHOOK_SECRET},body:JSON.stringify({callback_query:{id:'12',from:user,data,message:{chat,message_id:40}}})})
 const result=await telegram101(req,async(sql,args)=>{
 if(sql.includes("'{approvals111}'")){
  assert.equal(args[2],123)
  prefs.approvals111={[args[0]]:args[1]}
  last=args[0]
 }
 return [{prefs,id:1,alerts:true}]
 },env,fn)
 return (await result.json()).reply_markup.inline_keyboard.flat().map(b=>b.callback_data)
}
assert.ok((await button('allow111:1516593738:0')).includes('deny111:1516593738:0'))
assert.ok((await button('deny111:1516593738:0')).includes('allow111:1516593738:0'))
await button('allow111:444:0')
assert.equal(last,'1516593738')
console.log('PASS owner permissions and unknown repository')
const {signals211}=modules.get('insight.mjs').namespace
const {studio211,morning211,writing211}=modules.get('pipeline.mjs').namespace
const a211={...job,money:'300 USD fixed',body:'React project'}
const r211={points:80,flags:[],skills:['React'],economic:{min:4,max:12}}
const j211={src:'freelancer',notify:true,payload:a211,rating:r211,cluster:ref}
const v211=studio211([j211,j211],prefs)
assert.equal(v211.jobs.length,1)
assert.equal(v211.jobs[0].signals.bids,null)
assert.equal(v211.jobs[0].signals.easy,true)
assert.equal(v211.budgets[0],300)
assert.equal(v211.skills.React[0],1)
assert.equal(writing211({...a211,allowsText:false},r211,prefs).technical,undefined)
assert.equal(signals211({...a211,body:'pay to apply'},r211,prefs).easy,false)
for(const cmd of ['/first on','/digest on','/goal 2000','Show 5 jobs under $500','income'])await run(cmd)
let sent211=0,claim211=false
const claim=async sql=>sql.includes('returning id')?(claim211?[]:(claim211=true,[{}])):[]
for(const hh of ['06','07','08'])await morning211(claim,{alerts:true,chat_id:123,prefs:{...prefs,alerts211:true}},[j211],env,async()=>{sent211++;return Response.json({ok:true})},new Date('2026-12-30T'+hh+':00:00Z'))
assert.equal(sent211,1)
console.log('Studio, digest, language, shortlist and budget OK')
const {clean}=modules.get('feeds.mjs').namespace
assert.equal(clean('Migra&ccedil;&atilde;o'),'Migração')
for(const [title,stack] of [['Launch Existing WordPress Website','WordPress'],['Telegram bot','Python'],['Landing page','HTML'],['Storefront','Storefront'],['n8n workflow','n8n'],['Backend API','API']]){
 const w=writing211({...job,title,body:''},r211,prefs)
 assert.ok(w.stack.startsWith(stack))
 for (const v of [w.technical,w.short])assert.ok(!v.includes('/')&&!v.includes('undefined')&&v.endsWith('?'),v)
}
for(const action of ['short','technical']){
 const text=(await run('nx10:demo:freelancer:'+action,true)).text
 assert.ok(!text.includes('/elementor')&&!text.includes('[object'))
}
for(const title of ['Full-Stack SEO Growth Manager','Remove Mugshot From News Website','Настроить email-маркетинг для Shopify']){
 const row=await modules.get('pipeline.mjs').namespace.shortlist(q,{prefs:{...prefs,interests:['full stack','website','shopify','wordpress']}},{},null,[{...j211,payload:{...job,title}}])
 assert.equal(studio211(row,prefs).jobs.length,0)
}
for(const [money,visible,expected] of [['0',true,'budget changed'],[a211.money,true,'description changed'],['0',false,'missing from sample']]){
 let summary,watch
 const sql=async(s,v)=>{
 if(s.includes('returning id'))return [{id:1}]
 if(s.includes('set prefs=jsonb_set')&&s.includes('watch211'))watch=JSON.parse(v[0])
 return []
 }
 const prof={chat_id:123,alerts:true,prefs:{...prefs,lang101:'en',alerts211:true,watch211:{[ref]:{title:a211.title,hash:'old',money,keep:true}}}}
 await morning211(sql,prof,visible?[j211]:[],env,async(url,params)=>{summary=JSON.parse(params.body);return Response.json({ok:true})},new Date('2026-12-30T07:10:00Z'))
 assert.ok(summary.text.includes(expected))
 assert.ok(watch[ref].keep)
 assert.equal(summary.allow_paid_broadcast,false)
}
console.log('Watch changes and transient disappearance OK')
const beforeWrites=settingsWrites
await run('xfirst on')
await run('xdigest on')
assert.equal(settingsWrites,beforeWrites)
await run('/first on')
assert.equal(settingsWrites,beforeWrites+1)
