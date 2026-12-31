let month61='',day61='',span61=30
function progress61(d){
 const tasks=d.steps||[],done=tasks.filter(t=>t.done).length
 if(!tasks.length)return ''
 const pct=Math.round(100*done/tasks.length)
 return '<small>'+L('Выполнено','Completed')+' · '+done+'/'+tasks.length+' · '+pct+'%</small><div class="track61"><i style="width:'+pct+'%"></i></div>'
}
function board61(o){
 return '<div class="between">'+btn('deal-999',L('+ Проект','+ Project'),'primary')+btn('view-9',L('Календарь ↗','Calendar ↗'),'secondary')+'</div>'+
 (o.plan61?'':'<small>'+L('Для чек-листов включите передачу подзадач в журнале Telegram на ПК RC6(1).','Enable checklist sync in Telegram Journal on desktop RC6(1).')+'</small>')+
 '<div class="rail61">'+stages51.slice(6,10).map((stage,k)=>{
 const list=o.deals.map((d,i)=>[d,i]).filter(([d])=>d.stage===stage).sort(([a],[b])=>(a.deadline||'z').localeCompare(b.deadline||'z'))
 return '<section class="lane61"><h3><i class="bullet" style="--tone:'+['var(--vio)','var(--sky)','var(--accent)','#ffb376'][k]+'"></i> '+stage51(stage)+' · '+list.length+'</h3>'+
 list.map(([d,i])=>'<article class="panel rows"><small>#'+d.id+' · '+esc(d.client)+'</small><h3>'+esc(d.title)+'</h3><p>'+esc(d.next_step)+'</p><small>'+(d.deadline&&d.deadline<cloud.today&&k!==3?'⚠ ':'')+esc(d.deadline||'')+'</small>'+progress61(d)+deal71(d,i)+
 (o.plan61?btn('tasks-'+i,L('Подзадачи','Checklist'),'secondary'):'')+btn('deal-'+i,L('Изменить этап','Edit stage'),'secondary')+(k<3?btn('advance-'+i,stage51(stages51[k+7])+' →','primary'):'')+'</article>').join('')+'</section>'
 }).join('')+'</div>'
}
function calendar61(o){
 const dates=new Map()
 for(const [i,d] of o.deals.entries()){
 if(['Paid','Проиграно','Пропущено'].includes(d.stage))continue
 const add=(day,label,task=false)=>{if(day){if(!dates.has(day))dates.set(day,[]);dates.get(day).push([i,label,task])}}
 add(d.deadline,L('Срок','Deadline'));add(d.follow,L('Контакт','Follow-up'))
 for(const t of d.steps||[])if(!t.done)add(t.due,t.title,true)
 }
 const now=cloud.today
 month61 ||= now.slice(0,7)
 const start=new Date(month61+'-01T00:00:00Z'),end=new Date(start);end.setUTCMonth(end.getUTCMonth()+1,0)
 const first=(start.getUTCDay()+6)%7
 const pages=[...dates.keys()].sort(),late=pages.filter(day=>day<now)
 const row=day=>(dates.get(day)||[]).map(([i,label,task])=>btn((task?'tasks-':'deal-')+i,'<small>'+esc(day)+' · '+esc(label)+'</small><b>'+esc(o.deals[i].title)+'</b>','event61')).join('')
 const selected=day61?[day61]:pages.filter(k=>k.startsWith(month61))
 return '<section class="panel rows"><div class="between">'+btn('prev61','‹','secondary',L('Назад','Previous'))+'<b>'+start.toLocaleDateString(state.en?'en-GB':'ru-RU',{month:'long',year:'numeric',timeZone:'UTC'})+'</b>'+btn('next61','›','secondary',L('Вперёд','Next'))+'</div><div class="month61">'+L(['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],['Mo','Tu','We','Th','Fr','Sa','Su']).map(x=>'<small>'+x+'</small>').join('')+'<span></span>'.repeat(first)+Array.from({length:end.getUTCDate()},(_,i)=>{
 const day=month61+'-'+String(i+1).padStart(2,'0')
 return btn('date61-'+(i+1),String(i+1)+(dates.has(day)?'<i></i>':''),(day===now?'now61 ':'')+(day61===day?'sel61 ':'')+(day<now?'late61':''),day)
 }).join('')+'</div>'+btn('today61',L('Текущий месяц','Current month'),'secondary')+'</section>'+
 (late.length?'<details class="panel"><summary>⚠ '+L('Просрочено','Overdue')+' · '+late.reduce((n,k)=>n+dates.get(k).length,0)+'</summary>'+late.map(row).join('')+'</details>':'')+
 '<section class="rows">'+(selected.map(row).join('')||L('Нет событий','No events'))+'</section>'
}
function finance61(o){
 const day=Date.parse(cloud.today)
 const payments=o.payments.filter(p=>!span61||(day-Date.parse(p.day)>=0&&day-Date.parse(p.day)<span61*86400000))
 let body=(o.deals.length?btn('payment-0',L('+ Операция','+ Transaction'),'primary'):L('Сначала создайте сделку','Create a deal first'))+
 '<div class="tabs51">'+[7,30,90,0].map(n=>btn('span61-'+n,n?n+L(' д','d'):L('Все','All'),n===span61?'primary':'secondary')).join('')+'</div><small>'+L('Операций','Transactions')+' · '+payments.length+(o.morePayments?L(' · только последние 300',' · latest 300 only'):'')+'</small>'
 const totals=new Map()
 for(const p of payments){
 if(!totals.has(p.currency))totals.set(p.currency,new Map())
 const months=totals.get(p.currency),key=p.day.slice(0,7)
 if(!months.has(key))months.set(key,[0,0])
 months.get(key)[p.kind==='Поступление'?0:1]+=cents51(p)
 }
 for(const [unit,months] of totals){
 const list=[...months].sort(([a],[b])=>b.localeCompare(a))
 const peak=Math.max(1,...list.flatMap(x=>x[1])),a=list.reduce((n,x)=>n+x[1][0],0),b=list.reduce((n,x)=>n+x[1][1],0)
 body+='<section class="panel hero rows">'+weave()+'<small>'+L('Остаток до налогов','Net before tax')+' · '+esc(unit)+'</small><h2>'+cash51(a-b)+'</h2><small>'+L('Доля от поступлений','Net margin')+' · '+(a?((a-b)*100/a).toFixed(1)+'%':'—')+'</small><div class="between"><b>+ '+cash51(a)+'</b><b>− '+cash51(b)+'</b></div>'+
 list.map(([m,[x,y]])=>'<div><div class="between"><small>'+m+'</small><b>'+cash51(x-y)+'</b></div><div class="track61"><i style="width:'+100*x/peak+'%"></i></div><div class="track61"><i style="background:#ec916b;width:'+100*y/peak+'%"></i></div><small>+ '+cash51(x)+' / − '+cash51(y)+'</small></div>').join('')+'</section>'
 }
 return body+payments.map(p=>'<div class="panel rows"><small>'+esc(p.day)+' · #'+p.deal+'</small><b>'+esc(o.deals.find(d=>d.id===p.deal)?.title||'')+'</b><strong>'+(p.kind==='Поступление'?'+ ':'− ')+cash51(cents51(p))+' '+esc(p.currency)+'</strong></div>').join('')
}
function tasks61(d){
 return '<strong>'+esc(d.title)+'</strong>'+progress61(d)+'<small>'+L('До 12 пунктов. Очистите название для удаления.','Up to 12 tasks. Clear a title to remove it.')+'</small>'+Array.from({length:12},(_,i)=>{
 const t=d.steps[i]||{}
 return '<div class="task61"><input type="checkbox" aria-label="'+L('Готово','Done')+'" name="c'+i+'" '+(t.done?'checked':'')+'><input name="t'+i+'" maxlength="90" placeholder="'+L('Задача ','Task ')+(i+1)+'" value="'+esc(t.title||'')+'"><input name="d'+i+'" type="date" min="2000-01-01" max="2100-12-31" aria-label="'+L('Срок','Due')+'" value="'+esc(t.due||'')+'"></div>'
 }).join('')
}
async function move61(i){
 const d=cloud.office.deals[i],stage=stages51[stages51.indexOf(d.stage)+1]
 if(cloud.office.pending.some(x=>x.kind==='deal'&&x.target===String(d.id)))return message(L('Дождитесь синхронизации','Wait for sync'))
 if(!confirm(stage51(stage)+' · '+d.title+'?'))return
 return sync('edit51',{kind:'deal',id:crypto.randomUUID().replaceAll('-',''),target:String(d.id),rev:cloud.office.rev,fields:{stage,client:d.client,next_step:d.next_step,follow:d.follow,deadline:d.deadline}})
}
function select61(a,i){
 const date=new Date((month61||cloud.today.slice(0,7))+'-01T00:00:00Z')
 if(a==='span61')span61=i
 if(a==='date61'){const day=month61+'-'+String(i).padStart(2,'0');day61=day===day61?'':day}
 if(['prev61','next61','today61'].includes(a)){
 date.setUTCMonth(date.getUTCMonth()+(a==='prev61'?-1:1))
 month61=a==='today61'?cloud.today.slice(0,7):date.toISOString().slice(0,7);day61=''
 }
 render()
}
