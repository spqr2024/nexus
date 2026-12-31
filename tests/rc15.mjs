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
const {reviewQueue,progress}=modules.get('pipeline.mjs').namespace
const secret='z'.repeat(40)
const p={...JSON.parse(readFileSync('tests/interests.json')),threshold:75,shown15:{},votes:{}}
const j={cluster:'a'.repeat(64),src:'hunt',notify:true,silent:true,payload:{id:'hunt',title:'Створення сайту WordPress',body:'',kind:'project',money:'300 USD fixed',published:new Date().toISOString(),region:'',url:'https://freelancehunt.com/project/test/1.html'}}
const db=async(s,a)=>{
 if(s.startsWith('select prefs,alerts'))return a[0]===1?[{prefs:p,alerts:true}]:[]
 if(s.startsWith('select j.*'))return [{...j}]
 if(s.includes("set prefs=jsonb_set(prefs,'{shown15}'")){p.shown15[a[0]]=Date.now();return [{id:1}]}
 if(s.startsWith('select k as ref'))return a[0]===1&&a[1]===j.cluster.slice(0,24)?[{ref:j.cluster}]:[]
 if(s.startsWith('with target')){
   assert.equal(a[2],1);assert.equal(a[3],null)
   if(a[1])p.votes[a[0]]={src:'hunt',mark:a[1]};else delete p.votes[a[0]]
   return [{id:1}]
 }
 throw Error(s)
}
const call=async(text,id=1,type='private')=>{
 const from={id},message={chat:{type,id},message_id:255,from,text}
 const data=text.startsWith('/')?{message}:{callback_query:{data:text,id:'x',message,from}}
 return (await api(new Request('https://example.org/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify(data)}),db,{WEBHOOK_SECRET:secret},()=>{throw Error('unexpected fetch')})).json()
}
assert.deepEqual(await call('/review',1,'group'),{})
assert.deepEqual(await call('/review',2),{})
const card=await call('/review')
assert.ok(card.text.includes('Реальный заказ')&&card.text.includes('WordPress'))
assert.equal(card.allow_paid_broadcast,false)
const btn=card.reply_markup.inline_keyboard.at(-1).map(x=>x.callback_data)
assert.ok(btn.every(x=>x.startsWith('nx15:')&&x.length<=64))
await call(btn[0],2);assert.equal(progress(p).count,0)
await call(btn[0]);assert.equal(progress(p).yes,1)
assert.match((await call('/review')).text,/пока нет/)
assert.match((await call('/progress')).text,/Freelancehunt · 1 \/ 0 \/ 0/)
await call(btn[2]);assert.equal(progress(p).no,1);assert.equal(progress(p).count,1)
await call(btn[3]);assert.equal(progress(p).count,0)
const row={...j,rating:{flags:[],points:80,review:true}}
assert.equal(reviewQueue([row,row,{...row,cluster:'b'.repeat(64)}],p)[0].cluster[0],'b')
assert.equal(reviewQueue([{...row,rating:{points:74,flags:[]}}],p).length,0)
await deliver(db,{alerts:true,chat_id:1,prefs:{...p,from:0,to:0}},[{...row,silent:false}],{BOT_TOKEN:'fake'},()=>{throw Error('resent')})
console.log('RC15 feedback, eligibility, private chat and repeat suppression OK')
const {personalize}=modules.get('rank.mjs').namespace
const {insight}=modules.get('insight.mjs').namespace
for(const body of ['No AI-generated proposals','Do not use ChatGPT','Без використання ШІ','Pay an application fee','Напишите мне в Telegram','Сплатити гарантійний внесок','Выкупить товар']){
 const payload={...j.payload,body}
 const item=insight({...j,payload,rating:personalize(payload,p)},p)
 assert.equal(reviewQueue([item],p).length,0,body)
 if(item.rating.noAI)assert.equal(item.rating.economic,null)
}
