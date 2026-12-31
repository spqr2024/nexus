const tg=window.Telegram?.WebApp
let data=[],log=[],series=[],funnelCounts=[],barData=[],cloud,busy=false
const ranges=[7,30,90],drafts=new Map()
function hydrate(x){
 if(!Array.isArray(x.cards)||!Array.isArray(x.log))throw Error('invalid response')
 for(const old of data){
  const current=x.cards.find(j=>old.ref===j.ref)
  if(!current?.draft||old.repo!==current.repo||old.draft!==current.draft)drafts.delete(old.ref)
 }
 if(x.lang101){state.en=x.lang101==='en';save()}
 cloud=x;data=x.cards;log=x.log
 state.saved=data.flatMap((j,i)=>j.saved?[i]:[])
 const c=[log.length,log.filter(j=>['won','done'].includes(j.state)).length,log.filter(j=>j.state==='done').length]
 funnelCounts=ranges.map(()=>c)
 series=ranges.map(n=>x.daily.slice(-n))
 barData=ranges.map((n,k)=>{
  const a=Array(7).fill(0)
  series[k].forEach((v,i)=>a[(new Date(x.today).getUTCDay()+98-n+i)%7]+=v)
  return a
 })
}
const topJobs=()=>data.map((_,i)=>i).filter(i=>!data[i].favoriteOnly)
const mark=i=>'<div class="logo" style="color:var(--accent);background:var(--rail);font-weight:800">'+esc(data[i].src.slice(0,2).toUpperCase())+'</div>'
function bookmark(i){
 const j=data[i]
 return j.rated&&!j.saved?'<small>'+L('Оценено','Rated')+'</small>':btn('save-'+i,icon('save',21,j.saved),'save'+(j.saved?' saved':''),j.saved?L('Убрать из избранного','Remove bookmark'):L('В избранное','Bookmark'))
}
function price(j){return esc(j.money||L('Бюджет не указан','Budget unavailable'))}
function job(i,n=0){
 const j=data[i]
 return '<article class="job" style="--delay:'+Math.min(n*.045,.22)+'s"><div class="line">'+mark(i)+btn('job-'+i,'<b>'+esc(j.title)+'</b><small>'+esc(j.src)+'</small>','open')+bookmark(i)+'</div><div class="line meta"><strong>'+price(j)+'</strong><span class="match">'+icon('tick',15)+(j.points??'–')+'/100</span></div></article>'
}
const empty=()=>'<p class="muted">'+L('Пока нет подходящих заказов','No matching jobs yet')+'</p>'
const statusText=s=>({sent:L('Отправлено','Sent'),won:L('Выиграно','Won'),lost:L('Отказ','Lost'),done:L('Оплачено','Paid')})[s]
function journal(limit=250){
 return '<section class="panel rows">'+(log.slice(0,limit).map((j,i)=>{
 const match=data.find(x=>x.platform===j.platform&&x.ref.slice(0,16)===j.code)
 return '<article class="rows"><div class="between"><b>'+esc(j.source)+'</b><span class="chip">'+statusText(j.state)+'</span></div><small>'+esc(match?.title||j.code)+'</small>'+(j.state==='sent'?'<div class="line">'+btn('won-'+i,statusText('won'),'primary')+btn('lost-'+i,statusText('lost'),'secondary')+'</div>':'')+'</article>'
 }).join('')||L('Здесь появятся отмеченные вручную отклики.','Manually logged proposals will appear here.'))+'</section>'
}
function home(){return '<div class="grid home">'+hero()+rings()+'<section class="group">'+group(L('Подходящие заказы','Top matches'),1)+(topJobs().slice(0,3).map(job).join('')||empty())+'</section><section>'+group(labels()[3],3)+journal(3)+'</section></div>'}
function analytics(){return '<div class="grid">'+hero()+rings()+bars()+'<section class="panel rows"><h2>Telegram</h2><b class="amount">'+cloud.used+' / '+cloud.limit+'</b><p>'+L('Попытки уведомлений сегодня по Киеву','Notification attempts today, Kyiv time')+'</p><small>'+L('Графики учитывают только активные заказы из последней выборки. Воронка охватывает весь журнал.','Charts use only active listings in the latest sample. The funnel covers the entire journal.')+'</small></section></div>'}
function details(i){
 const j=data[i],logged=log.some(x=>x.platform===j.platform&&x.code===j.ref.slice(0,16))
 sheet(L('Карточка заказа','Listing details'),'<div class="line">'+mark(i)+'<div style="flex:1"><h3>'+esc(j.title)+'</h3><small>'+esc(j.src)+'</small></div>'+bookmark(i)+'</div><b>'+price(j)+'</b>'+(j.manual?'<p>'+L('Проверьте доступность из Украины','Check eligibility from Ukraine')+'</p>':'')+(j.draft?'<details><summary>'+L('✍ Сгенерировать отклик','✍ Generate proposal')+'</summary><label>'+L('Черновик · до закрытия приложения','Draft · session only')+'<textarea id="draft">'+esc(drafts.get(j.ref)??j.draft)+'</textarea></label><small>'+L('Проверьте, принимает ли форма текст и ссылки.','Check whether the form accepts text and links.')+'</small>'+(j.repo?btn('repo-'+i,L('Добавить ссылку на проект','Add project link'),'secondary block'):'')+btn('copy',L('Скопировать отклик','Copy proposal'),'primary block')+'</details>':'')+btn('url-'+i,L('Открыть оригинал ↗','View listing ↗'),'secondary block')+'<small>'+L('Отправка клиенту только вручную.','Apply manually on the platform.')+'</small>'+(logged?L('Уже в журнале','Already logged'):btn('sent-'+i,L('Я уже отправил отклик','I already applied'),'secondary block')))
 if($('#draft'))$('#draft').oninput=e=>drafts.set(j.ref,e.target.value)
}
async function request(action='',listing=''){
 const r=await fetch('/data',{method:'POST',headers:{'x-nexus-view':'workspace','x-nexus-action':action,'x-nexus-listing':listing},body:tg.initData,cache:'no-store',signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
function gate(t,retry=false){
 cloud=null;drafts.clear();data=[];log=[]
 $('header').innerHTML=''
 $('main').innerHTML='<section class="panel rows">'+logo+'<h2>Nexus Workspace</h2><p role="status">'+t+'</p>'+(retry?btn('refresh',L('Повторить','Retry'),'primary'):'')+'</section>'
}
async function sync(action='',ref=''){
 if(busy)return
 if(!tg?.initData)return gate(L('Откройте /mini в личном чате Nexus и выберите Workspace.','Open /mini in your Nexus chat and select Workspace.'))
 busy=true
 document.body.setAttribute('aria-busy','true')
 let changed=false
 try{
  if(action){await request(action,ref);changed=true}
  hydrate(await request())
  dialog.close();render()
  if(changed)message(L('Сохранено в облаке','Saved to cloud'))
 }catch(e){
  dialog.close()
  gate(changed?L('Изменение принято. Обновите экран через /mini перед повторным вводом.','Change accepted. Reopen /mini before editing again.'):e.message==='403'?L('Откройте Workspace заново через /mini.','Reopen Workspace via /mini.'):e.message==='409'?L('Данные изменились. Обновите список.','Data changed. Refresh the list.'):L('Проверьте связь и обновите данные перед повторной правкой.','Check your connection and refresh before editing again.'),true)
 }finally{busy=false;document.body.removeAttribute('aria-busy')}
}
