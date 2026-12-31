import fs from 'node:fs'
import assert from 'node:assert/strict'
const code=fs.readFileSync('supabase/functions/nexus/feeds.mjs','utf8').replace(/^import .*$/m,'').replaceAll('export ','')
const {parse,readFeed}=new Function('XMLParser',code+';return {parse,readFeed}')(class {parse(){return {source:{job:Array.from({length:128},(_,i)=>({city:'remote',url:'https://www.getonbrd.com/jobs/'+i,title:'Test'}))}}}})
assert.equal(parse('board','<source/>').rows.length,128)
const a=parse('arbeit',JSON.stringify({data:['www.arbeitnow.nl','arbeitnow.nl.invalid','www.arbeitnow.fr','www.arbeitnow.ch','www.arbeitnow.com','arbeitnow.fr.invalid','arbeitnow.ch@invalid.com'].map(h=>({url:'https://'+h+'/jobs/1',title:'Test',remote:true}))}))
assert.equal(a.invalid,3);assert.equal(a.rows.length,4)
let n=0
const fetcher=async url=>{
 assert.equal(Number(url.searchParams.get('cursor')),n)
 const jobs=Array.from({length:20},(_,i)=>({guid:'job'+(20*n+i),title:'Example',applicationLink:'https://himalayas.app/job/'+(20*n+i)}))
 return Response.json({jobs,nextCursor:String(++n)})
}
const batch=await readFeed('himalayas',null,fetcher,Array.from({length:20},(_,i)=>'job'+(i+80)))
assert.equal(batch.rows.length,100);assert.equal(batch.truncated,false)
n=0;assert.equal((await readFeed('himalayas',null,fetcher)).truncated,true)
console.log('regional allowlist, board, pagination and overflow OK')
