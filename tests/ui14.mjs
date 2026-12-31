import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const code=readFileSync('Nexus/core/templates/cloud.html','utf8').split('<script>').find(x=>x.includes("byId('sort5')")).split('</script>')[0]
const nodes={rq:{value:'',focus(){}},rs:{value:'',add(){}},rm:{value:'all'},reviewCount:{},sort5:{},resetReview:{}}
const parentNode={appendChild(el){order=order.filter(x=>x!==el);order.push(el)}}
let order=['5','','-2','20'].map((floor,i)=>({dataset:{floor,cloud:'1',source:'source'+i},parentNode,children:[{},{textContent:'job'+i}],querySelector(){return {}}}))
vm.runInNewContext(code,{document:{documentElement:{lang:"ru"},addEventListener(){},getElementById:id=>nodes[id],querySelectorAll:()=>order},Option:class{}})
nodes.sort5.value='floor';nodes.sort5.onchange()
assert.deepEqual(order.map(x=>x.dataset.floor),['20','5','-2',''])
nodes.rq.value='job1';nodes.rq.oninput()
assert.equal(order.filter(x=>!x.hidden).length,1)
nodes.resetReview.onclick()
assert.deepEqual(order.map(x=>x.dataset.floor),['5','','-2','20'])
assert.equal(order.filter(x=>!x.hidden).length,4)
console.log('RC14 sort and reset OK')
