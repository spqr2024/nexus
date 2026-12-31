import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=path.resolve('supabase/functions/nexus')
async function create(env, identity='nexus_runtime'){
 let handler, calls=0, connect=0, connectedUrl
 const context=vm.createContext({URL,Request,Response,Headers,TextEncoder,TextDecoder,crypto,Intl,Date,AbortSignal,fetch,Deno:{env:{get:k=>env[k]},serve:f=>{handler=f}},console})
 const modules=new Map()
 const link=async(spec,ref)=>{
  if(spec==='postgres'){
   if(!modules.has(spec)){
    const db=async()=>{calls++;return [{role:identity}]}
    db.unsafe=async(sql)=>{calls++;return sql.includes("as sources from nexus.sources")?[{sources:9}]:[]}
    const m=new vm.SyntheticModule(['default'],function(){this.setExport('default',(url)=>{connect++;connectedUrl=url;return db})},{context})
    modules.set(spec,m)
   }
   return modules.get(spec)
  }
  if(spec==='fast-xml-parser'){
   if(!modules.has(spec)) modules.set(spec,new vm.SyntheticModule(['XMLParser','XMLValidator'],function(){this.setExport('XMLParser',class{});this.setExport('XMLValidator',{})},{context}))
   return modules.get(spec)
  }
  const name=path.resolve(path.dirname(ref.identifier),spec)
  if(!modules.has(name)) modules.set(name,new vm.SourceTextModule(readFileSync(name,'utf8'),{context,identifier:name}))
  return modules.get(name)
 }
 const entry=new vm.SourceTextModule(readFileSync(path.join(root,'index.ts'),'utf8'),{context,identifier:path.join(root,'index.ts')})
 await entry.link(link);await entry.evaluate();
 return {request:async(route,key='')=>handler(new Request('https://example.org/nexus/'+route,{method:'POST',headers:{'x-nexus-key':key}})),counts:()=>({calls,connect}),connection:()=>connectedUrl}
}
const key='a'.repeat(64)
let s=await create({SUPABASE_DB_URL:'postgresql://postgres:secret@host/db',NEXUS_DESKTOP_KEY:key})
assert.equal((await s.request('report')).status,403)
assert.equal((await s.request('report',key)).status,503)
assert.deepEqual(s.counts(),{calls:0,connect:0})
s=await create({NEXUS_DB_URL:'postgresql://postgres:secret@host/db',NEXUS_DESKTOP_KEY:key})
assert.equal((await s.request('report',key)).status,503)
assert.deepEqual(s.counts(),{calls:0,connect:0})
s=await create({NEXUS_DB_URL:'postgresql://nexus_runtime:secret@host/db',NEXUS_DESKTOP_KEY:key},'postgres')
assert.equal((await s.request('pause',key)).status,503)
assert.deepEqual(s.counts(),{calls:1,connect:1})
s=await create({NEXUS_DB_URL:'postgresql://nexus_runtime:secret@host/db',NEXUS_DESKTOP_KEY:key})
assert.equal((await s.request('tick',key)).status,403)
assert.equal((await s.request('telegram',key)).status,403)
assert.equal((await s.request('pause',key)).status,200)
assert.deepEqual(s.counts(),{calls:2,connect:1})
const project='abcdefghijklmnopqrst'
const password='b'.repeat(64)
const cronKey='c'.repeat(64)
s=await create({SUPABASE_URL:'https://'+project+'.supabase.co',SUPABASE_DB_URL:'postgresql://postgres.'+project+':admin-secret@aws-2-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=disable',NEXUS_DB_PASSWORD:password,NEXUS_CRON_KEY:cronKey})
assert.equal(s.connection(),'postgresql://nexus_runtime.'+project+':'+password+'@aws-2-eu-west-1.pooler.supabase.com:6543/postgres')
assert.equal((await s.request('dbcheck')).status,403)
assert.equal((await s.request('dbcheck',key)).status,403)
assert.equal((await s.request('dbcheck',cronKey)).status,200)
s=await create({SUPABASE_URL:'https://'+project+'.supabase.co',SUPABASE_DB_URL:'postgresql://postgres:admin-secret@db.'+project+'.supabase.co:5432/postgres',NEXUS_DB_PASSWORD:password,NEXUS_CRON_KEY:cronKey})
assert.equal(s.connection(),'postgresql://nexus_runtime:'+password+'@db.'+project+'.supabase.co:5432/postgres')
assert.equal((await s.request('dbcheck',cronKey)).status,200)
s=await create({SUPABASE_URL:'https://'+project+'.supabase.co',SUPABASE_DB_URL:'postgresql://postgres:admin-secret@evil.example/postgres',NEXUS_DB_PASSWORD:password,NEXUS_CRON_KEY:cronKey})
assert.equal((await s.request('dbcheck',cronKey)).status,503)
assert.deepEqual(s.counts(),{calls:0,connect:0})
console.log('Edge entrypoint security smoke: passed (mocked transport)')
