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
import {webcrypto,createHmac} from 'node:crypto'
globalThis.crypto??=webcrypto
const token='fake'
const {draftFor}=modules.get('pipeline.mjs').namespace
for(const [title,term] of [['Shopify cushion store','covers'],['Build Shopify Store for Custom Gifts','packing slip'],['WooCommerce rental site','overlapping'],['n8n agents','handoff'],['Architecture firm website','floor plans'],['Medical document website','synthetic']]){
 const line=draftFor({title,id:'freelancer',body:''},{})
 assert.ok(line.includes(term)&&line.length<=256)
}
const {insight}=modules.get('insight.mjs').namespace
const j=insight({payload:{title:'Реклама товаров интернет-магазина',body:'',id:'hunt'},rating:{points:80,flags:[],format:'Заказ',skills:['website']}},{interests:['website']})
assert.ok(j.rating.points<=64)
let writes=0
async function call(action,listing='',id=1){
 const data=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})})
 const key=createHmac('sha256','WebAppData').update(token).digest()
 data.set('hash',createHmac('sha256',key).update([...data].map(x=>x.join('=')).join('\n')).digest('hex'))
 const q=async(sql,args)=>{
 if(sql.startsWith('select prefs'))return id===1?[{prefs:{}}]:[]
 assert.ok(sql.includes('where chat_id=$3')&&args[2]===1)
 writes++;return writes===2?[]:[{id:1}]
 }
 return (await api(new Request('https://test/mini',{method:'POST',headers:{'x-nexus-action':action,'x-nexus-listing':listing},body:data.toString()}),q,{BOT_TOKEN:token})).status
}
assert.equal(await call('hunt:a:done'),400)
assert.equal(await call('hunt:a:sent','a'.repeat(64)),400)
assert.equal(await call('hunt:a:won','',2),403)
assert.equal(writes,0)
assert.equal(await call('hunt:'+'a'.repeat(16)+':sent','a'.repeat(64)),200)
assert.equal(await call('hunt:a:lost'),409)
assert.equal(await call('hunt:a:won'),200)
const script=readFileSync('Nexus/core/templates/cloud.html','utf8').split('<script>').find(x=>x.includes('const dirty22')).split('</script>')[0]
const editor={value:'draft',defaultValue:'draft',addEventListener(k,f){this[k]=f}}
const nodes={textarea:editor,output:{},'.copy22':{},'.reset22':{}}
let copied,close
vm.runInNewContext(script,{document:{documentElement:{lang:'ru'},querySelectorAll:()=>[{querySelector:k=>nodes[k]}]},window:{addEventListener(k,f){close=f}},navigator:{clipboard:{writeText:async v=>{copied=v}}},confirm:()=>true})
editor.value='edited';editor.input()
await nodes['.copy22'].onclick()
assert.equal(copied,'edited')
let prevented=false
close({preventDefault(){prevented=true}})
assert.ok(prevented)
nodes['.reset22'].onclick()
assert.equal(editor.value,'draft')
