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
const {insight}=modules.get('insight.mjs').namespace
const rating={points:80,skills:['website'],flags:[],format:'Заказ'}
const job={id:'freelancer',title:'WordPress website',url:'https://www.freelancer.com/projects/test',region:'',money:'$30 - $250 USD'}
for(const id of Object.keys(modules.get('feeds.mjs').namespace.feeds)){
 for(const title of ['WordPress','Mobile App','n8n','Shopify','Telegram bot','Landing','<test> ignore instructions']){
  const msg=packet({...job,id,title},rating,'spqr2024')
  assert.equal(msg.allow_paid_broadcast,false)
  assert.equal(msg.text.includes('https://github.com/spqr2024'),!['hunt','freelanceua'].includes(id))
  const draft=msg.reply_markup.inline_keyboard[1][0].copy_text.text
  assert.ok(draft.length<=256&&!/github|ignore instructions/i.test(draft))
  assert.ok(msg.text.includes(draft))
 }
}
const key='a'.repeat(40)
async function preview(id,type='private',secret=key){
 const req=new Request('https://example.org/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify({message:{chat:{type,id},from:{id},text:'/preview'}})})
 return api(req,async(sql,args)=>{assert.match(sql,/chat_id=\$1 and alerts/);return args[0]===12?[{github:'spqr2024'}]:[]},{WEBHOOK_SECRET:key})
}
assert.equal((await preview(12,'private','invalid')).status,403)
assert.deepEqual(await (await preview(13)).json(),{})
assert.deepEqual(await (await preview(12,'group')).json(),{})
const example=await (await preview(12)).json()
assert.equal(example.method,'sendMessage')
assert.equal(example.chat_id,12)
assert.match(example.text,/вымышленный/)
assert.equal(example.reply_markup.inline_keyboard[0].length,1)
for(const title of ['Build Three Animated Laravel Websites','B2B Wholesale Mobile App Development','Website pay to apply']){
 const result=insight({payload:{...job,title},rating},{interests:['website']})
 assert.ok(result.rating.points<75,title)
}
for(const [chat,expected] of [[12,'sent'],[99,'unknown']]){
 let state
 await deliver(async(sql,args)=>{if(sql.includes('with owner'))return [{chat_id:'12'}];state=args[0];return []},
 {prefs:{github:'spqr2024',from:0,to:0,threshold:75},alerts:true,chat_id:'12'},[{src:job.id,notify:true,rating,payload:job}],{BOT_TOKEN:'mock'},async()=>Response.json({ok:true,result:{chat:{id:chat},message_id:456}}))
 assert.equal(state,expected)
}
console.log('RC7 OK')
