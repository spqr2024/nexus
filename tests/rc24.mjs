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
const j={id:'freelancer',title:'Fix Elementor mobile CSS',region:'',kind:'project',money:'$100 USD fixed',body:'',published:new Date().toISOString()}
function price(target,money=j.money){
 const p={interests:['wordpress','website'],threshold:75,costs14:{fee:10,expenses:5,target}},x={...j,money}
 return insight({payload:x,rating:personalize(x,p)},p).rating.brief23.price
}
assert.equal(price(0),undefined)
assert.deepEqual([price(20).min,price(20).max],[27.78,94.45])
assert.equal(price(20,'$25 USD per hour'),undefined)
const read=new Function('XMLParser','XMLValidator',readFileSync(base+'feeds.mjs','utf8').replace(/^import .*$/m,'').replaceAll('export ','')+';return readFeed')(class{parse(text){return {rss:{channel:{item:JSON.parse(text)}}}}},{validate:()=>true})
const now=1800000000000
const row=(guid,t=now)=>({guid,title:'Example',link:'https://www.freelancer.com/projects/html/'+guid,pubDate:new Date(t).toISOString()})
for(let n=0;n<4;n++){
 const r=await read('freelancer',null,async u=>Response.json(u.pathname==='/rss.xml'?[row('main')]:[row('main'),row('fresh'),row('old',now-90000000)]),[],now+n*300000)
 assert.equal(r.rows.length,2)
 assert.equal(r.rows[1].channel24,['Website-Design','WordPress','JavaScript','PHP'][n])
}
assert.ok((await read('freelancer',null,async u=>u.pathname==='/rss.xml'?Response.json([row('main')]):new Response('',{status:503}))).truncated)
const feed=items=>Response.json({version:'https://jsonfeed.org/version/1.1',items})
assert.equal((await read('devremote',null,async()=>feed([]))).rows.length,0)
const item={title:'Fix CSS',date_published:j.published,url:'https://devremotely.com/jobs/test',_job:{type:'contract',remote:true}}
assert.equal((await read('devremote',null,async()=>feed([item]))).rows.length,1)
await assert.rejects(read('devremote',null,async()=>feed([{...item,url:'https://example.org/jobs/bad'}])))
