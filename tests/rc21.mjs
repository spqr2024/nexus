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
async function run(id,age=0,invalid=false){
 const data=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)-age),user:JSON.stringify({id})})
 const key=createHmac('sha256','WebAppData').update(token).digest()
 data.set('hash',createHmac('sha256',key).update([...data].map(x=>x.join('=')).join('\n')).digest('hex'))
 if(invalid)data.set('user','{}')
 return api(new Request('https://test/mini',{method:'POST',body:data.toString()}),async(sql,args)=>sql.includes('select prefs')&&args[0]===1?[{prefs:{work16:{"hunt-a1":{state:"done",src:"hunt",revenue:100,secret:"hidden"},"hunt-???":{state:"lost",src:"hunt"}}}}]:[],{BOT_TOKEN:token})
}
assert.equal((await run(1)).status,200)
for(const res of [await run(2),await run(1,620),await run(1,0,true)])assert.equal(res.status,403)
const out=await (await run(1)).json()
assert.equal(out.log.length,1)
assert.equal(out.log[0].code,'a1')
assert.equal(Object.keys(out.log[0]).sort().join(','),'code,platform,source,state')
