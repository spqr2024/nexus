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
const owner=123, cluster='a'.repeat(64),secret='z'.repeat(48)
const chat={id:owner,type:'private'},from={id:owner},message={chat,message_id:15}
const config={WEBHOOK_SECRET:secret}
let changes=[],expired=false
async function db(sql,args){
 if(sql.includes('as votes from nexus.profile'))return [{votes:{}}]
 if(sql.includes('demoClick9')&&sql.startsWith('update'))return []
 if(sql.includes('as github'))return [{github:'spqr2024'}]
 if(sql.includes('select id from nexus.profile'))return args[0]===owner?[{id:1}]:[]
 if(sql.includes('select cluster from nexus.outbox'))return args[0]===15?[{cluster}]:[]
 if(sql.includes('with target')){
   assert.deepEqual(args.slice(2),[owner,15,false])
   if(expired)return []
   changes.push(args[1]);return [{id:1}]
 }
 if(sql.includes('as healthy')||sql.includes(' healthy,'))return [{healthy:9,total:9,alerts:true,used:5,ack:5,votes:0,jobs:865}]
 throw Error(sql)
}
async function send(payload){
 return (await api(new Request('https://example.org/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify(payload)}),db,config)).json()
}
const callback=(data,other={})=>send({callback_query:{from,message,id:'42',data,...other}})
const reply=text=>send({message:{from,chat,text,reply_to_message:message}})
const demo=await reply('/preview')
assert.match(demo.text,/RC8[(]1[)]/)
const row=demo.reply_markup.inline_keyboard.at(-1)
assert.equal(row.length,4)
for(const button of row)assert.match((await callback(button.callback_data)).text,/Кнопка работает/)
const real=packet({id:'freelancer',title:'WordPress WooCommerce',body:'checkout',url:'https://www.freelancer.com/'},{skills:[],points:80},'spqr2024',cluster)
assert.match(real.text,/WooCommerce/)
const actions=real.reply_markup.inline_keyboard.at(-1)
for(const button of actions){
 assert.ok(button.callback_data.length<=64)
 const result=await callback(button.callback_data)
 assert.equal(result.method,'answerCallbackQuery')
}
for(const text of ['/yes','/maybe','/no','/undo'])await reply(text)
assert.deepEqual(changes,['yes','maybe','no','','yes','maybe','no',''])
assert.match((await reply('/status')).text,/9\/9/)
await callback(actions[0].callback_data,{from:{id:44}})
await callback(actions[0].callback_data,{message:{chat,message_id:83}})
await callback('nx8:yes:'+'b'.repeat(24))
expired=true
assert.match((await reply('/yes')).text,/недоступен/)
assert.equal(changes.length,8)
console.log('RC8 feedback, identity, status and demo OK')
const check=modules.get('pipeline.mjs').namespace.checkButtons
for(const mode of ['fixed','enabled','different']){
 let settings={url:mode==='different'?'https://example.net/':'https://your-project-ref.supabase.co/functions/v1/nexus/telegram',allowed_updates:mode==='enabled'?['message','callback_query']:['message']}
 let writes=0
 const result=await check({BOT_TOKEN:'mock',WEBHOOK_SECRET:secret},async(url,options)=>{
   if(url.endsWith('/setWebhook')){
    writes++
    settings=JSON.parse(options.body)
    assert.equal(settings.drop_pending_updates,false)
    assert.equal(settings.secret_token,secret)
    assert.deepEqual(settings.allowed_updates,['message','callback_query'])
   }
   return Response.json({ok:true,result:settings})
 })
 assert.equal(mode,result)
 assert.equal(writes,mode==='fixed'?1:0)
}
console.log('RC9 subscription checks passed')
const tip=await callback(row[0].callback_data)
assert.equal(tip.show_alert,true)
const proposal=modules.get('pipeline.mjs').namespace.proposal
for(const [body,expected] of [['booking calendar',/booking/],['lead form to crm',/duplicate/]]){
 const draft=proposal({title:'Landing website',body})
 assert.match(draft,expected)
 assert.ok(draft.length<=256)
}
console.log('RC9 dialog and drafts OK')
assert.match((await reply('/taste')).text,/Пока нет предпочтений/)
const exampleRate=await reply('/rate 300 20 10 15')
assert.match(exampleRate.text,/255\.00/)
assert.match(exampleRate.text,/12\.75/)
assert.equal(exampleRate.allow_paid_broadcast,false)
for(const x of ['/rate','/rate 10 0','/rate 20 -2','/rate 5 5 105','/rate 200 4 5 30 2','/rate 4 abc'])assert.match((await reply(x)).text,/Пример/)
assert.match((await reply('/rate 150 12,5')).text,/12\.00/)
assert.match((await reply('/rate 20 1 0 30')).text,/−\$10\.00/)
for(const title of ['Deploy Website on Server','Figma to website','Online shopping website','web app']){
 const draft=proposal({title,body:'dashboard reports'})
 assert.ok(draft.length<257&&draft.includes('?'))
}
const {tick}=modules.get('pipeline.mjs').namespace
let waits=0,collects=0
async function fakeQ(sql){
 if(sql.includes('returning *,local_day'))return [{alerts:false,prefs:{fx:{checked:Date.now()}}}]
 if(sql.includes('wait_ms')){waits++;return [{wait_ms:5}]}
 if(sql.includes('set lease=gen_random_uuid'))collects++
 return []
}
await tick(fakeQ,{},async()=>{throw Error('Unexpected fetch')})
assert.equal(waits,1);assert.equal(collects,4)
console.log('RC10 rate, templates and schedule OK')
const gh={github:'spqr2024',gh11:{checked:Date.now(),ids:[1512811994]}}
const preview=await api(new Request('https://example.org/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify({message:{from,chat,text:'/preview'}})}),async()=>[gh],config)
const msg=await preview.json()
assert.match(msg.text,/Forma Studio/)
assert.equal(msg.reply_markup.inline_keyboard[2][0].url,'https://github.com/spqr2024/forma-studio')
assert.ok(msg.reply_markup.inline_keyboard[1][0].copy_text.text.length<=256)
