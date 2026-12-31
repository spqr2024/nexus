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
const key='x'.repeat(40),hook='y'.repeat(40)
const invoke=(path,headers,body,q)=>api(new Request('https://example.org/'+path,{method:'POST',headers,body:JSON.stringify(body)}),q,{DESKTOP_KEY:key,WEBHOOK_SECRET:hook})
const privateData={work:{'hunt-w1':{src:'hunt',state:'done',revenue:300,time:12,secret:'omit',scenario:{fee:20}}}}
const deny=async()=>{throw Error('unexpected access')}
assert.equal((await invoke('journal',{}, {},deny)).status,403)
assert.equal((await invoke('journal',{'x-nexus-key':hook},{},deny)).status,403)
const authorized={'x-nexus-key':key}
const uid='01234567-89ab-cdef-0000-111111111111'
const msg={src:'hunt',code:'0123456789abcdef',state:'sent',expected:'new',uid,rev:''}
const sync=(m,q=deny,h=authorized)=>invoke('journal-sync',h,m,q)
assert.equal((await sync(msg,deny,{})).status,403)
assert.equal((await sync(msg,deny,{'x-nexus-key':hook})).status,403)
for(const invalid of [{state:'done'},{client:'test'},{code:'../'},{src:'bad'},{uid:''},{rev:'test'},{expected:'lost'},{expected:'won',state:'sent'}])
 assert.equal((await sync({...msg,...invalid})).status,400)
const create=await sync(msg,async(sql,args)=>{
 assert.ok(sql.includes('chat_id is not null')&&sql.includes('<250')&&sql.includes('not (coalesce'))
 assert.equal(args[0],'hunt-'+msg.code)
 assert.equal(JSON.parse(args[1]).uid,uid)
 return [{id:1}]
})
const {rev}=await create.json()
assert.equal(rev.length,36)
assert.equal((await sync(msg,async()=>[])).status,409)
const update={...msg,rev,state:'won',expected:'sent'}
assert.equal((await sync(update,async(sql,args)=>{
 assert.ok(sql.includes("'rev','')=$7")&&sql.includes("'uid','')=$6"))
 assert.equal(args[6],rev);assert.equal(args[5],uid)
 return [{id:1}]
})).status,200)
assert.equal((await sync(update,async()=>[])).status,409)
console.log('Sync API OK')
