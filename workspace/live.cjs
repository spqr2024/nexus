const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const html=fs.readFileSync('workspace.html','utf8')
const nodes={},events={},storage={}
function node(name){
 return nodes[name]??={name,style:{},dataset:{},classList:{toggle(){}},removeAttribute(){},setAttribute(k,v){this[k]=v},addEventListener(){},showModal(){this.open=true},close(){this.open=false},innerHTML:''}
}
const doc={querySelector:node,querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f,body:node('body'),documentElement:{}}
const ctx=vm.createContext({AbortSignal,confirm:()=>true,document:doc,window:{scrollTo(){},innerWidth:1024},localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},setTimeout(){},clearTimeout(){},navigator:{clipboard:{async writeText(v){storage.copied=v}}}})
const run=code=>vm.runInContext(code,ctx)
ctx.window.Telegram={WebApp:{ready(){},expand(){},initData:''}}
run(html.split('<script>')[1].split('</script>')[0])
const click=action=>events.click({target:{closest:()=>({dataset:{do:action}})}})
;(async()=>{
 const x={today:'2026-12-29',daily:Array(90).fill(0),cards:[],log:[],used:0,limit:30}
 ctx.window.Telegram.WebApp.initData='mock'
 const actions=[]
 ctx.fetch=async(p,o)=>{let a=o.headers['x-nexus-action'];if(a){actions.push(a);if(!a.startsWith('lang-'))x.cards[0].saved=true}return Response.json(x)}
 run('window.Telegram.WebApp.ready=()=>{}; window.Telegram.WebApp.expand=()=>{}')
 run('hydrate('+JSON.stringify(x)+');render()')
 assert.doesNotMatch(nodes.main.innerHTML,/NaN/)
 x.cards.push({src:'Source',platform:'hunt',ref:'a'.repeat(64),title:'Web <img>',draft:'</textarea>',points:80})
 x.log.push({platform:'hunt',code:'abc',source:'Source',state:'sent'})
 x.daily[89]=4
 run('hydrate('+JSON.stringify(x)+');render()')
 for(const lang of [0,1]){
 await click('lang-'+lang)
 for(let i=0;i<5;i++){
 await click('view-'+i)
 assert.ok(nodes.main.innerHTML.includes(run('titles()['+i+']')))
 assert.doesNotMatch(nodes.main.innerHTML,/undefined|NaN|<img>/)
 }
 for(let i=0;i<3;i++){
 await click('range-'+i)
 assert.equal(run('barData[state.range].reduce((a,b)=>a+b)'),4)
 }}
 await click('job-0')
 assert.match(nodes.dialog.innerHTML,/&lt;\/textarea&gt;/)
 await click('save-0')
 await click('won-0')
 assert.deepEqual(actions,['lang-ru','lang-en','save','hunt:abc:won'])
 assert.equal(run('state.saved.length'),1)
 x.office={rev:'v',stamp:new Date().toISOString(),pending:[],issues:[],deals:[{id:1,title:'Shop <img>',client:'Client',stage:'In progress',deadline:'2026-10-01',next_step:'abc',follow:''}],payments:[{kind:'Поступление',deal:1,currency:'USD',amount:'45.12',day:'2026-12-28'}],examples:[{title:'Website',tags:'HTML',note:'Demo'}]}
 run('hydrate('+JSON.stringify(x)+')')
 for(const lang of [0,1]){
 await click('lang-'+lang)
 for(let i=5;i<=8;i++){
 await click('view-'+i)
 assert.match(nodes.main.innerHTML,/office51/)
 assert.doesNotMatch(nodes.main.innerHTML,/NaN|undefined|<img>/)
 if(i===7)assert.match(nodes.main.innerHTML,/45[.,]12/)
 await click((i===8?'example':i===7?'payment':'deal')+'-0')
 assert.match(nodes.dialog.innerHTML,/form51/)
 await click('close')
 }}
 x.office.plan61=true
 Object.assign(x.office.deals[0],{steps:[{title:'Task <img>',due:'2026-12-30',done:false},{title:'B',done:true,due:'2026-12-30'}]})
 x.office.payments.push({amount:'10.00',kind:'Расход',day:'2026-12-27',currency:'USD',deal:1},{amount:'5.00',kind:'Поступление',day:'2026-12-27',currency:'EUR',deal:1})
 run('hydrate('+JSON.stringify(x)+')')
 await click('view-6')
 assert.match(nodes.main.innerHTML,/50%/)
 await click('tasks-0');assert.match(nodes.dialog.innerHTML,/name="t11"/);await click('close')
 await click('view-9');await click('date61-30')
 assert.match(nodes.main.innerHTML,/Task &lt;img&gt;/)
 await click('next61');assert.equal(run('month61'),'2027-01')
 await click('view-7');assert.match(nodes.main.innerHTML,/35.12/);assert.match(nodes.main.innerHTML,/EUR/)
 Object.assign(x.office,{work71:{minutes:75,active:1,remaining:'5.00',unknown:0,forecast:[{net:'20.00',unit:'EUR',projection:'33.00'}],date:'2026-12-29'}})
 x.office.deals[0].work71={minutes:75,unit:'EUR',net:'20.00',rate:'16.00',plan:null}
 run('hydrate('+JSON.stringify(x)+')')
 await click('view-6')
 assert.match(nodes.main.innerHTML,/16.00 EUR/)
 assert.match(nodes.main.innerHTML,/start71-0/)
 await click('view-7')
 assert.match(nodes.main.innerHTML,/33.00/)
 run('cloud.office.clock71={target:"1",start:new Date(Date.now()-60000).toISOString()};render()')
 assert.match(nodes.main.innerHTML,/00:01:0/)
 assert.match(nodes.main.innerHTML,/stop71/)
 ctx.fetch=async()=>new Response('',{status:403})
 await click('refresh')
 assert.match(nodes.main.innerHTML,/Reopen/)
 console.log('PASS Workspace UI')
})()
