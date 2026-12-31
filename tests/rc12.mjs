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
const {opportunity}=modules.get('insight.mjs').namespace
const profile={threshold:75}
function job(cluster,points,adjustment,manual=false){
 return {src:'freelancer',cluster,notify:true,silent:false,payload:{id:'freelancer',title:'Website '+cluster,money:'$100 USD'},
 rating:{points,flags:manual?['Уточнить доступность из Украины']:[],review:!manual,checkRegion:manual,offer:{adjustment,reason:'R',ask:'Q'}}}
}
const weak=job('weak',74,4),a=job('A',80,-6),b=job('B',78,2),c=job('C',80,4,true),bad=job('bad',99,4,true)
bad.rating.flags.push('danger')
assert.ok(!canNotify(weak,profile)&&!canNotify(bad,profile))
assert.ok(!canNotify({...b,silent:true},profile)&&!canNotify({...b,notify:false},profile))
assert.equal([c,a,b].sort(priorityOrder)[0],b)
const result=topText([bad,weak,c,a,b,b],profile)
assert.equal((result.match(/Website B/g)||[]).length,1)
assert.ok(result.includes('1. Website B')&&!result.includes('weak')&&!result.includes('bad'))
assert.ok(topText([],profile).includes('нет активных'))
for(const [title,body,word] of [['Restaurant & Lounge Booking Website','table reservations','double bookings'],['Wix designer','$100 per website','revision'],['Consultancy Web App','HR management','client area'],['Build in same format as','reference','original']]){
 const draft=proposal({title,body})
 assert.ok(draft.includes(word)&&draft.length<=256)
}
const assessment=opportunity({title:'Wix',body:'per website',published:null},{low:20,high:250},null,false,false,true,{})
assert.ok(assessment.ask.includes('правок')&&assessment.adjustment<0)
const key='w'.repeat(40)
export async function command(text,query){
 const req=new Request('https://example.org/telegram',{method:'POST',headers:{'x-telegram-bot-api-secret-token':key},body:JSON.stringify({message:{chat:{type:'private',id:1},from:{id:1},text}})})
 return (await api(req,query,{WEBHOOK_SECRET:key},async()=>{throw Error('unexpected network')})).json()
}
assert.deepEqual(await command('/top',async()=>[]),{})
assert.match((await command('/top',async sql=>sql.includes('select prefs from')?[{prefs:profile}]:[])).text,/нет активных/)
console.log('RC12 passed')
a.payload.url='https://www.freelancer.com/projects/a'
b.payload.url='https://www.freelancer.com.invalid/projects/b'
c.payload.url='javascript:alert(0)'
const buttons=[]
topText([a,b,c],profile,buttons)
assert.equal(buttons.length,1)
assert.equal(buttons[0].text,'Открыть №2')
assert.equal(buttons[0].url,a.payload.url)
const {insight}=modules.get('insight.mjs').namespace
const vague=insight({cluster:'1',payload:{title:'Build website in same format as another',body:'More details: What information should successful freelancers include',money:'$100 USD'},rating:{format:'Заказ',points:75,skills:['website'],flags:[]}}, {interests:['website']})
assert.ok(vague.rating.points<75)
