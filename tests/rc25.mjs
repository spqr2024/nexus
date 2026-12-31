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
const {readFeed}=modules.get('feeds.mjs').namespace
const key=n=>'https://devglobaljobs.com/jobs/detail/'+n
const job=id=>({category:'remote',id,url:key(id),title:'Fix CSS',jobType:'Contract',postedAt:'2026-12-29T10:30:00Z'})
const page=(offset,ids,hasMore=true)=>Response.json({meta:{offset,hasMore},jobs:ids.map(job)})
let calls=[]
const read=fetcher=>readFeed('globaldev',null,fetcher,[key(2)])
const r=await read(async url=>{
 const off=Number(url.searchParams.get('offset'));calls.push(off)
 return off===0?page(0,[4,3]):page(2,[3,2])
})
assert.deepEqual(calls,[0,2])
assert.equal(r.rows.length,3)
assert.equal(r.rows[2].key,key(2))
assert.equal(r.rows[2].kind,'contract')
assert.equal(r.truncated,false)
assert.ok((await read(async u=>u.searchParams.get('offset')==='0'?page(0,[4]):new Response('',{status:503}))).truncated)
assert.ok((await read(async()=>page(0,[4]))).truncated)
await assert.rejects(read(async()=>new Response('',{status:429})),/http429/)
let n=0
assert.ok((await read(async()=>page(n,[100+n++]))).truncated)
assert.equal(n,4)
const ui=readFileSync('Nexus/core/templates/ui.html','utf8')
const translate=new Function("const en=true;"+ui.slice(ui.indexOf('const labels='),ui.indexOf('const icons='))+';return fragments')()
assert.equal(translate('Доступен · 100 записей · 29.12 19:15'),'Available · 100 records · 29.12 19:15')
assert.equal(translate('Проверить пропуски'),'Possible missing listings')
assert.equal(translate('Комиссии и журнал откликов · RC25'),'Fees and proposal log · RC25')
for(const [title,term] of [['Premium Multi-Page Booking Website','double bookings'],['Dynamic Nail Salon Store Website','service menu'],['Shopify Store Setup','shipping'],['WordPress Site Migration and Enhancement','rollback'],['Flutter API Integration for Mobile App','expired sessions']]){
 const job={id:'freelancer',title,url:'https://www.freelancer.com/projects/test'}
 const rating={points:78,summary:[],skills:[],flags:[],checkRegion:true}
 const draft=draftFor(job,rating)
 assert.ok(draft.includes(term)&&draft.length<=256)
 const card=packet(job,rating,'spqr2024','demo')
 assert.equal(card.allow_paid_broadcast,false)
 assert.equal(card.reply_markup.inline_keyboard[1][0].copy_text.text,draft)
 assert.ok(card.text.includes('https://github.com/spqr2024'))
}
assert.equal(modules.get('feeds.mjs').namespace.feeds.startup[2],30)
