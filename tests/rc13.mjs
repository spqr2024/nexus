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
const {priorityOrder,canNotify,topText,proposal}=modules.get('pipeline.mjs').namespace
const {insight}=modules.get('insight.mjs').namespace
const {personalize}=modules.get('rank.mjs').namespace
const {feeds}=modules.get('feeds.mjs').namespace
assert.equal(Object.keys(feeds).length,21)
const parse=new Function('XMLValidator','XMLParser',readFileSync(base+'feeds.mjs','utf8').replace(/^import .*$/m,'').replaceAll('export ','')+';return parse')({validate:()=>true},class{parse(raw){return {rss:{channel:{item:JSON.parse(raw)}}}}})
const p={...JSON.parse(readFileSync('tests/interests.json')),threshold:75}
for(const [id,path] of [['hunt','/project/test/123.html'],['freelanceua','/orders/123-test.html'],['wpjobs','/job/test/']]){
 const item={title:id==='wpjobs'?'WordPress landing page':'Створення сайту WordPress - 20000UAH',link:new URL(path+'?utm_source=rss',feeds[id][1]).href,pubDate:new Date().toUTCString(),description:'Freelance project. mail@example.org'}
 const read=x=>parse(id,JSON.stringify([x])).rows[0]
 const payload=read(item)
 assert.equal(new URL(payload.url).search,'')
 assert.ok(!payload.body.includes('@'))
 if(id==='hunt')assert.equal(payload.money,'20000 UAH')
 assert.throws(()=>read({...item,link:'https://evil.example'+path}))
 assert.throws(()=>read({...item,pubDate:'invalid'}))
 const rate=x=>insight({payload:x,src:id,notify:true,cluster:id,rating:personalize(x,p)},p)
 const j=rate(payload)
 assert.ok(canNotify(j,p),JSON.stringify(j.rating))
 j.silent=true
 assert.ok(!canNotify(j,p))
 const keys=[]
 assert.ok(topText([j,j],p,keys).includes(feeds[id][0]))
 assert.equal(keys.length,1)
 const msg=packet(payload,j.rating,'spqr2024')
 assert.equal(msg.text.includes('github.com'),id==='wpjobs')
 if(id!=='wpjobs')assert.ok(msg.text.includes('Вітаю'))
 for(const x of [{body:'US only'},{body:'оплатити реєстрацію'},{published:'2020-01-01'},{kind:'full time'}])assert.ok(!canNotify(rate({...payload,...x}),p))
}
console.log('RC13 OK')
const raw='<title>UX & Full-Stack &amp; Design</title><![CDATA[A & B]]>'
const inspect=new Function('XMLValidator','XMLParser',readFileSync(base+'feeds.mjs','utf8').replace(/^import .*$/m,'').replaceAll('export ','')+';return parse')({validate:x=>{throw Error(x)}},class{})
assert.throws(()=>inspect('freelanceua',raw),e=>e.message===raw.replace(' & ',' &amp; '))
assert.throws(()=>inspect('hunt',raw),e=>e.message===raw)
assert.throws(()=>inspect('freelanceua','<!DOCTYPE rss>'+raw),/xml/)
