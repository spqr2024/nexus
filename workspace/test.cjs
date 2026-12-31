const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const html=fs.readFileSync('dist/index.html','utf8')
const nodes={},events={},storage={}
function node(name){
 return nodes[name]??={name,style:{},dataset:{},classList:{toggle(){}},setAttribute(k,v){this[k]=v},addEventListener(){},showModal(){this.open=true},close(){this.open=false},innerHTML:''}
}
const doc={querySelector:node,querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f,body:node('body'),documentElement:{}}
const ctx=vm.createContext({document:doc,window:{scrollTo(){},innerWidth:1024},localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},setTimeout(){},clearTimeout(){},navigator:{clipboard:{async writeText(v){storage.copied=v}}}})
const run=code=>vm.runInContext(code,ctx)
run(html.split('<script>')[1].split('</script>')[0])
const click=action=>events.click({target:{closest:()=>({dataset:{do:action}})}})
;(async()=>{
 assert.ok(nodes.main.innerHTML.includes('$1,840'))
 for(const lang of [0,1]){
 await click('lang-'+lang)
 for(let i=0;i<5;i++){
 await click('view-'+i)
 assert.ok(nodes.main.innerHTML.includes(run('titles()['+i+']')))
 assert.doesNotMatch(nodes.main.innerHTML,/undefined|NaN/)
 }
 for(let i=0;i<3;i++){
 await click('range-'+i)
 assert.equal(run('barData[state.range].reduce((a,b)=>a+b)'),run('funnelCounts[state.range][0]'))
 run('highlight(999)');assert.ok(nodes['.tip'].textContent.includes(run('money(series[state.range].at(-1))')))
 run('highlight(-3)');assert.equal(run('point'),0)
 }
 }
 await click('view-1')
 assert.equal((nodes['#jobs'].innerHTML.match(/<article/g)||[]).length,6)
 nodes['#q'].oninput({target:{value:'shopify'}})
 assert.equal((nodes['#jobs'].innerHTML.match(/<article/g)||[]).length,1)
 await click('job-0');nodes['#draft'].oninput({target:{value:'</textarea><script>alert(1)'}})
 await click('close');await click('job-0');assert.ok(nodes.dialog.innerHTML.includes('&lt;/textarea&gt;'))
 await click('save-0');assert.ok(run('state.saved.includes(0)'))
 await click('close')
 for(let i=0;i<3;i++){
 assert.equal(run('completion('+i+')'),[80,55,30][i])
 await click('project-'+i)
 nodes['.tasks'].onchange({target:{checked:true,dataset:{step:4}}})
 assert.equal(run('completion('+i+')'),[100,75,50][i]);await click('close')
 }
 await click('theme');assert.equal(run('state.light'),true)
 await click('confirm');assert.equal(run('completion(0)'),80)
 assert.ok(storage['nexus-demo-rc31'])
 console.log('PASS: rendering logic, locales, graph values, search, bookmarks, escaping, tasks, theme and reset')
})().catch(err=>{console.error(err);process.exitCode=1})
