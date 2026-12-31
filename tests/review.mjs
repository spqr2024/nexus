import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const source=readFileSync('Nexus/core/templates/cloud.html','utf8').split('<script>')[1].split('</script>')[0]
const store=new Map()
const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
function run(storage){
 const items={rq:{value:'',focus(){}},rs:{value:'',add(){}},rm:{value:'all'},reviewCount:{},resetReview:{}}
 const rows=['Python','Бот'].map((textContent,i)=>({dataset:{source:'s'+i,key:textContent},children:[null,{textContent}],input:{},querySelector(){return this.input}}))
 vm.runInNewContext(source,{document:{documentElement:{lang:"ru"},addEventListener(){},getElementById:id=>items[id],querySelectorAll:()=>rows},sessionStorage:storage,Option:class{}})
 return {items,rows}
}
const {items:a,rows:[x,y]}=run(sessionStorage)
assert.ok(!x.hidden&&!y.hidden)
a.rq.value=' бот ';a.rq.oninput();assert.ok(x.hidden&&!y.hidden)
a.rs.value='s0';a.rs.onchange();assert.ok(y.hidden&&x.hidden)
a.resetReview.onclick();assert.ok(!x.hidden&&!y.hidden)
x.input.value='yes';x.input.onchange()
a.rm.value='';a.rm.onchange();assert.ok(x.hidden&&!y.hidden)
assert.equal(run(sessionStorage).rows[0].input.value,'yes')
x.input.value='';x.input.onchange();assert.equal(store.size,0)
assert.match(run(null).items.reviewCount.textContent,/недоступно/)
console.log('review: OK')
