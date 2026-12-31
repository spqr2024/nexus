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
const {allowance20:a}=modules.get('pipeline.mjs').namespace
for(const [h,m,v] of [[7,59,0],[8,0,1],[8,29,1],[8,30,2],[12,0,9],[22,30,30],[22,59,30],[23,0,0]])assert.equal(a({},h,m),v)
for(const p of [{},{from:0,to:0},{from:8,to:18}]){
 let sent=0,last=-100
 for(let t=0;t<1440;t+=5)if(a(p,Math.floor(t/60),t%60)>sent&&t-last>=15){sent++;last=t}
 assert.equal(sent,30)
}
const forbidden=()=>assert.fail('No claim or send during cooldown')
await deliver(forbidden,{alerts:true,chat_id:1,prefs:{from:0,to:0},last_alert20:new Date().toISOString()},[{rating:{points:90,flags:[]},notify:true}],{BOT_TOKEN:'fake'},forbidden)
