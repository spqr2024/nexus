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
const {draftFor}=modules.get('pipeline.mjs').namespace
const {insight,selectExample,examples}=modules.get('insight.mjs').namespace
const profile={github:'spqr2024',gh11:{ids:examples.map(x=>x.id),checked:Date.now()},threshold:75,interests:['website','wordpress']}
for(const [title,body,word] of [
 ['Restore and Secure WordPress Website','','backup'],
 ['Home Inspection Landing Page Design','mobile','inspection'],
 ['Shopify clothing setup','','size chart'],
 ['Business Portal','','user roles'],
 ['Telegram bot for news','RSS','AI Drop Bot'],
 ['n8n Google Sheets','automation','SushiFlow'],
 ['Landing page','Figma','Forma Studio'],
 ['Lead capture','crm','AI Client Intake'],
 ['Консультация по автоматизации BAS','','одну операцію']
]){
 const job={title,body,id:'hunt',money:'',url:'https://freelancehunt.com/project/test/1.html'}
 const draft=draftFor(job,{example:selectExample(job,profile)})
 assert.ok(draft.includes(word)&&draft.length<=256&&draft.endsWith('?'),draft)
}
const rating={skills:[],points:78,format:'Заказ',flags:[]}
for(const title of ['Контент-менеджер для наполнения немецкоязычных сайтов','Full-Stack Developer with Strong Data Science Skills for Calculus']){
 assert.ok(!insight({payload:{id:'hunt',title,money:'',body:''},rating},profile).rating.review)
}
const noLinks=packet({id:'freelancer',title:'Landing page',body:'no links',url:'https://www.freelancer.com/'},rating,'spqr2024')
assert.ok(!JSON.stringify(noLinks).includes('github.com'))
const {results16}=root.namespace
const secret='z'.repeat(40)
let p={fees16:{},work16:{}}
const run=async(text,id=1)=>{
 const msg={chat:{id,type:'private'},from:{id},text}
 const req=new Request('https://local/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify({message:msg})})
 return (await api(req,async(sql,a)=>{
  if(sql.startsWith('select prefs from'))return a[0]===1?[{prefs:p}]:[]
  if(sql.includes('fees16')||sql.includes('work16')){
   const obj=sql.includes('fees16')?p.fees16:p.work16
   if(a.length===2)delete obj[a[0]]
   else obj[a[0]]=JSON.parse(a[1])
   return [{id:1}]
  }
  throw Error(sql)
 },{WEBHOOK_SECRET:secret})).json()
}
assert.deepEqual(await run('/work freelancer web01 sent',2),{})
await run('/fees freelancer 101 0 0')
assert.deepEqual(p.fees16,{})
await run('/fees freelancer 10 15 20')
assert.equal(p.fees16.freelancer.fee,10)
for(const step of ['sent','won','done 300 12'])await run('/work freelancer web01 '+step)
await run('/work hunt web02 lost')
assert.equal(p.work16['freelancer-web01'].net,255)
assert.match((await run('/results')).text,/50%/)
assert.match((await run('/results')).text,/21.25/)
assert.match((await run('/work list')).text,/web01/)
await run('/work hunt web02 remove')
assert.equal(Object.keys(p.work16).length,1)
await run('/fees freelancer reset')
assert.deepEqual(p.fees16,{})
const parse=new Function('XMLValidator','XMLParser',readFileSync(base+'feeds.mjs','utf8').replace(/^import .*$/m,'').replaceAll('export ','')+';return parse')({validate:()=>true},class{parse(raw){return {rss:{channel:{item:JSON.parse(raw.slice(5,-6))}}}}})
for(const [id,link] of Object.entries({rfj:'https://remotefirstjobs.com/companies/a/jobs/b',creative:'https://creativetechgigs.com/jobs/a',globaldev:'https://devglobaljobs.com/jobs/detail/1',remowork:'https://remowork.life/jobs/abc?ch=rss',postkilo:'https://postkilo.com/jobs/abc'})){
 const row={title:'Freelance website',pubDate:new Date().toUTCString(),description:'US only',link}
 const j=parse(id,'<rss>'+JSON.stringify(row)+'</rss>').rows[0]
 assert.equal(j.url,link);assert.equal(j.region,'Restricted')
 assert.throws(()=>parse(id,'<rss>'+JSON.stringify({...row,link:link.replace(new URL(link).hostname,'evil.example')})+'</rss>'))
}
console.log('RC16 OK')
