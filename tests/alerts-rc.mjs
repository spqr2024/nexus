import assert from 'node:assert/strict'
import fs from 'node:fs'
const src=fs.readFileSync('supabase/functions/nexus/pipeline.mjs','utf8')
const body='const selectExample=()=>null,feeds={};'+src.slice(src.indexOf('export const html101')).replaceAll('export ','')+'\n'+src.slice(src.indexOf('export function notification'),src.indexOf('export async function tick')).replaceAll('export ','')
const send=new Function('quiet','message','active',body+';return deliver')(()=>false,()=> 'Jobicy','mock')
let used=false,calls=0,receipt
const q=async(sql,p)=>{if(sql.includes('with owner')){if(used)return [];used=true;return [{chat_id:123}]}receipt=p[0];return []}
const fake=async (url,req)=>{let b=JSON.parse(req.body);assert.equal(b.allow_paid_broadcast,false);assert.ok(b.text.includes('&lt;test&gt;'));assert.equal(b.chat_id,123);calls++;return Response.json({ok:true,result:{chat:{id:123},message_id:2}})}
const row={notify:true,silent:false,cluster:'test',key:'k',src:'startup',payload:{id:'startup',title:'Dev <test>',url:'https://startup.jobs/job?a=1&b=2',region:'Worldwide'},rating:{points:85,flags:[]}}
const profile={alerts:true,chat_id:123,prefs:{threshold:75}}
const run=(j,p=profile)=>send(q,p,[j],{BOT_TOKEN:'fake'},fake)
await run({...row,silent:true});await run({...row,notify:false});await run({...row,rating:{points:74,flags:[]}});await run(row,{...profile,sent:30,same_day:true});assert.equal(calls,0)
await run(row);await run(row);assert.equal(calls,1);assert.equal(receipt,'sent');console.log('Telegram simulation passed')
const project={...row,src:'freelancer',payload:{id:'freelancer',url:'https://www.freelancer.com/projects/test'},rating:{points:75,flags:['Уточнить доступность из Украины'],checkRegion:true}}
used=false
let count=0
const dispatch=j=>send(q,profile,[j],{BOT_TOKEN:'mock'},async(u,req)=>{const b=JSON.parse(req.body);assert.match(b.text,/доступность из Украины/);assert.equal(b.allow_paid_broadcast,false);count++;return Response.json({ok:true,result:{chat:{id:123},message_id:4}})})
await dispatch({...project,rating:{...project.rating,points:74}})
await dispatch({...project,rating:{...project.rating,flags:[...project.rating.flags,'exclude']}})
assert.equal(count,0)
await dispatch(project);await dispatch(project)
assert.equal(count,1)
console.log('RSS delivery passed')
