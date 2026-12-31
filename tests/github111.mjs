import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog,examples,syncGit,portfolio111,selectExample} from '../supabase/functions/nexus/insight.mjs'
const fixtures=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):[...examples,{id:1516593738,slug:'leadflow'},{id:1517997560,slug:'luma-store'}].map(x=>({name:x.slug,id:x.id,private:false,owner:{id:202518089,login:'spqr2024'},pushed_at:'2026-12-30',body:'React TypeScript'}))
const p={github:'spqr2024',gh11:{ids:examples.map(x=>x.id)}}
const q=async()=>[{id:1}]
let data=fixtures
async function run(){
 p.gh11.attempt=0
 await syncGit(q,p,async u=>u.endsWith('/readme')?new Response(data.find(r=>u.includes('/'+r.name+'/')).body):Response.json(data))
}
await run()
console.log(portfolio111(p).items.map(x=>[x.name,x.active,x.tags.slice(0,4)]))
assert.equal(catalog(p).length,4)
assert.equal(p.gh11.added.length,2)
assert.equal(portfolio111(p).items.length,6)
p.approvals111={1516593738:true,1517997560:true}
assert.equal(selectExample({title:'CRM automation in n8n'},p).name,'LeadFlow')
assert.equal(selectExample({title:'Online store with guest checkout'},p).name,'Luma Store')
assert.equal(catalog(p).length,6)
p.approvals111={...p.approvals111,1516593738:false}
assert.equal(catalog(p).length,5)
data=data.map(x=>x.name==='luma-store'?{...x,name:'new-shop',pushed_at:'2026-12-31',body:'Vue React'}:x)
await run()
assert.deepEqual(p.gh11.changed,[1517997560])
assert.equal(selectExample({title:'Online store with guest checkout'},p).slug,'new-shop')
data=data.map(x=>({...x,private:true}))
await run()
assert.equal(catalog(p).length,0)
assert.equal(p.gh11.removed.length,6)
