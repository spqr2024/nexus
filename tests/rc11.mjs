import {catalog,examples,selectExample,syncGit} from '../supabase/functions/nexus/insight.mjs'
import assert from 'node:assert/strict'
const p={github:'spqr2024'}
const data=examples.map(x=>({id:x.id,name:x.slug,owner:{id:202518089,login:'spqr2024'},private:false,fork:false,archived:false}))
await syncGit(async()=>[],p,async url=>{assert.equal(url,'https://api.github.com/users/spqr2024/repos?type=owner&per_page=100');return Response.json(data)})
assert.equal(catalog(p).length,4)
for(const [i,title] of ['Google Sheets automation','Lead qualification chatbot','Telegram bot for news','Architecture studio landing page'].entries()){
 let x=selectExample({title},p)
 assert.equal(x?.id,examples[i].id)
 assert.ok(x.draft.length<=256)
}
for(const title of ['WordPress landing page','Website design','Telegram bot no links','Shopify store','Android app'])assert.ok(!selectExample({title},p))
assert.equal(catalog(p,Date.now()+86400001).length,0)
delete p.gh11
await syncGit(async()=>[],p,async()=>Response.json(data.map(x=>({...x,private:true}))))
assert.equal(catalog(p).length,0)
console.log('portfolio OK')
import {insight} from '../supabase/functions/nexus/insight.mjs'
p.gh11={checked:Date.now(),ids:examples.map(x=>x.id)}
const ui={title:'Premium SaaS Frontend Redesign',body:'React, TypeScript, Tailwind CSS'}
assert.equal(selectExample(ui,p).slug,'ai-client-intake-platform')
assert.ok(!selectExample({...ui,body:'React'},p))
const score=(title,body,flags=[])=>insight({cluster:'t',payload:{title,body,money:'$500 USD fixed'},rating:{points:73,skills:['website'],format:'Заказ',flags}}, {...p,interests:['website']}).rating
assert.ok(score('Photography Exhibition Website','I do not actually want this website made').points<=64)
assert.ok(score(ui.title,ui.body,['Регион вне профиля']).points<=64)
assert.equal(score(ui.title,ui.body,['Регион вне профиля']).example,null)
assert.equal(score(ui.title,ui.body).example.name,'AI Client Intake')
assert.ok(score(ui.title,ui.body).example.draft.length<=256)
