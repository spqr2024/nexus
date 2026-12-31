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
const {draftFor,canNotify,shortlist}=modules.get('pipeline.mjs').namespace
const {personalize}=modules.get('rank.mjs').namespace
const {clean}=modules.get('feeds.mjs').namespace
const p=JSON.parse(readFileSync('tests/interests.json'))
const job={id:'freelancer',title:'Build a WordPress website',kind:'project',money:'500 USD fixed',body:'responsive website',published:new Date().toISOString(),region:'Worldwide'}
assert.equal(clean('Hello &ndash; &quot;Figma&quot;'),'Hello – "Figma"')
for(const body of ['Work on site in London','On-site required','At site Nashik','No remote work','Робота тільки в офісі']){
 const r=personalize({...job,body},p)
 assert.ok(!r.review&&!r.checkRegion&&r.points<65,body)
}
assert.ok(personalize({...job,body:'No on-site work required'},p).eligible)
const a={...job,title:'Webinar landing page design'}
assert.match(draftFor(a,{}),/registrat/)
let query
await shortlist(async s=>{query=s;return []},{prefs:p},{},null)
assert.match(query,/partition by src/)
if(process.argv[2]){
 const rows=JSON.parse(readFileSync(process.argv[2]))
 const drafts=new Set()
 let rejected=0,examples=0
 for(const j of rows){
 const draft=draftFor(j.payload,j.rating)
 assert.ok(draft.length<=256&&draft.length>0)
 const r=personalize(j.payload,p,Date.parse('2026-12-30T08:10:00Z'))
 if(r.flags.includes('Требуется присутствие на месте')){rejected++;continue}
 drafts.add(draft)
 const pkt=packet(j.payload,j.rating,'spqr2024','a'.repeat(64))
 assert.equal(pkt.allow_paid_broadcast,false)
 assert.equal(pkt.reply_markup.inline_keyboard[1][0].copy_text.text,draft)
 if(j.rating.example)examples++
 }
 console.log({size:rows.length,rejected,examples,distinct:drafts.size})
}
