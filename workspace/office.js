const tabs51=()=>L(['CRM','Проекты','Финансы','Портфолио','Календарь'],['CRM','Projects','Finance','Portfolio','Calendar'])
const stages51=['','Сохранено','Черновик','Отправлено вручную','Ответ','Переговоры','Выиграно','In progress','Delivered','Paid','Проиграно','Пропущено']
const stage51=s=>L(['Без этапа','Сохранено','Черновик','Отправлено вручную','Ответ','Переговоры','Выиграно','В работе','Сдано','Оплачено','Проиграно','Пропущено'],['Unassigned','Saved','Draft','Manually applied','Reply','Negotiation','Won','In progress','Delivered','Paid','Lost','Skipped'])[stages51.indexOf(s)]||esc(s)
const officeNav=()=>'<div class="tabs51">'+tabs51().map((t,i)=>btn('view-'+(5+i),t,view===5+i?'primary':'secondary')).join('')+'</div>'
const types51=()=>({timer:L('Время','Time'),tasks:L('Подзадачи','Tasks'),deal:L('Сделка','Deal'),payment:L('Операция','Payment'),example:L('Работа','Sample')})
const cash51=n=>(n/100).toLocaleString(state.en?'en-US':'ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})
const cents51=p=>Math.round(Number(p.amount)*100)
function github111(){
 const g=cloud.github111
 if(!g)return ''
 return '<section class="panel rows"><h2>GitHub · '+g.items.filter(x=>x.active).length+' / '+g.items.length+'</h2><small>'+L('Только свои публичные работы. Обновление через /github.','Only approve your public work. Refresh with /github.')+'</small>'+
 (!g.fresh||!g.ok?'<p>'+L('Проверьте данные через /github','Check data with /github')+'</p>':'')+
 g.items.map(x=>'<article class="rows"><div class="between">'+btn('ghlink-'+x.id,esc(x.name)+' ↗','secondary')+'<small>'+esc(x.updated||'')+'</small></div><p>'+esc(x.description)+'</p><small>'+esc(x.tags.join(' · '))+'</small>'+btn((x.enabled?'ghno-':'ghyes-')+x.id,x.enabled?L('Отключить в откликах','Disable in proposals'):L('Разрешить в откликах','Approve for proposals'),x.enabled?'secondary':'primary')+'</article>').join('')+'</section>'
}
function officePage(){
 const o=cloud.office
 if(!o)return (view===8?github111():'')+'<section class="panel rows">'+logo+'<h2>'+L('Подключите ноутбук','Connect desktop')+'</h2><p>'+L('В Nexus RC6(1) на ПК откройте «Мониторинг» → «Журнал Telegram». Разрешите обмен и нажмите «Включить Workspace». После первой синхронизации обновите этот экран.','On desktop RC6(1), go to Monitoring → Telegram Journal and enable Workspace. Refresh here after the first sync.')+'</p>'+btn('refresh',L('Обновить','Refresh'),'primary')+'</section>'
 const status=(Date.now()+offset71-Date.parse(o.stamp)>86400000?'<p class="warn81">'+L('Снимок старше суток. Проверьте синхронизацию на ПК.','Snapshot older than 24 hours. Check desktop sync.')+'</p>':'')+'<div class="rows"><small>'+L('Снимок ПК · ','Desktop snapshot · ')+new Date(o.stamp).toLocaleString(state.en?'en-GB':'ru-RU')+'</small>'+
 (o.pending.length?'<p class="chip">'+L('Ждут обработки на ПК','Awaiting desktop')+' · '+o.pending.map(x=>types51()[x.kind]+' '+esc(x.target)).join(', ')+'</p>':'')+
 (o.issues.length?'<p role="alert">'+L('ПК отклонил изменения. Проверьте данные и повторите. ','Desktop rejected edits. Review and retry. ')+o.issues.map(x=>types51()[x.kind]+' '+esc(x.target)).join(', ')+'</p>':'')+'</div>'
 let body=''
 if(view===9)body=calendar61(o)
 else if(view===6)body=load71(o)+board61(o)
 else if(view===5){
 const deals=o.deals.map((d,i)=>[d,i])

 body=btn('deal-999',L('+ Сделка','+ Deal'),'primary')+
 '<input id="find51" placeholder="'+L('Клиент, название или этап','Client, title or stage')+'">'+
 (o.moreDeals?'<small>'+L('Последние 150 сделок','Latest 150 deals')+'</small>':'')+
 (deals.map(([d,i])=>{
 const k=stages51.indexOf(d.stage)-5
 const due=d.deadline&&d.deadline<cloud.today&&k!==4&&k!==5&&k!==6
 return '<article class="panel rows record51"><div class="between"><small>#'+d.id+' · '+esc(d.client)+'</small><span class="chip">'+stage51(d.stage)+'</span></div><h3>'+esc(d.title)+'</h3>'+
 deal71(d,i)+progress61(d)+(o.plan61?btn('tasks-'+i,L('Подзадачи','Tasks'),'secondary'):'')+
 '<p>'+esc(d.next_step)+'</p><small>'+(d.follow?L('Контакт ','Follow-up ')+esc(d.follow)+' · ':'')+(d.deadline?(due?'⚠ ':'')+L('Срок ','Due ')+esc(d.deadline):'')+'</small><div class="line">'+btn('deal-'+i,L('Изменить','Edit'),'secondary')+btn('payment-'+i,L('Операция','Payment'),'secondary')+'</div></article>'
 }).join('')||'<p>'+L('Пока нет записей','No records yet')+'</p>')
 }else if(view===7){
 body=forecast71(o)+finance61(o)
 }else{
 body=github111()+btn('example-999',L('+ Добавить работу','+ Add sample'),'primary')+o.examples.map((x,i)=>'<article class="panel rows"><small>'+esc(x.tags)+'</small><h2>'+esc(x.title)+'</h2><p>'+esc(x.note)+'</p><small>'+ (x.approved?L('Одобрено','Approved'):L('Ожидает проверки на ПК','Review on desktop'))+'</small><div class="line">'+btn('example-'+i,L('Изменить','Edit'),'secondary')+(x.link?btn('visit-'+i,L('Открыть ↗','Visit ↗'),'secondary'):'')+'</div></article>').join('')
 }
 return '<section class="rows office51">'+clock71(o)+status+body+'</section>'
}
let form51
function edit51(kind,i){
 const o=cloud.office,d=(kind==='example'?o.examples:o.deals)[i]||{}
 form51={kind,target:String(d.id||''),rev:o.rev}
 const field=(name,label,n=140,type='text',val=d[name]||'',need=false)=>'<label>'+label+'<input name="'+name+'" type="'+type+'" maxlength="'+n+'" value="'+esc(val)+'" '+(need?'required':'')+'></label>'
 const select=(name,title,items,value)=>'<label>'+title+'<select name="'+name+'">'+items.map(([k,t])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
 let html=''
 if(kind==='tasks')html=tasks61(d)
 else if(kind==='deal'){
 html=(d.id?'<b>'+esc(d.title)+'</b>':field('title',L('Название','Title'),140,'text','',true))+field('client',L('Клиент','Client'),140,'text',d.client||'',!d.id)+
 select('stage',L('Этап','Stage'),stages51.filter(k=>k||d.stage==='').map(k=>[k,stage51(k)]),d.stage??(view===6?'In progress':'Сохранено'))+
 field('follow',L('Следующий контакт','Follow-up'),10,'date')+field('deadline',L('Срок','Deadline'),10,'date')+field('next_step',L('Следующее действие','Next step'),400)
 }else if(kind==='payment'){
 html=select('deal',L('Сделка','Deal'),o.deals.map(x=>[x.id,'#'+x.id+' '+esc(x.title)]),d.id)+select('kind',L('Тип','Type'),[['Поступление',L('Поступление','Income')],['Расход',L('Расход','Expense')]],'Поступление')+
 field('amount',L('Сумма','Amount'),15,'text','',true)+field('currency',L('Валюта','Currency'),3,'text','USD',true)+'<small>'+L('Только запись в учёте. Дата — день обработки на ПК.','Bookkeeping only. Dated when processed by desktop.')+'</small>'
 }else html=field('title',L('Название','Title'),100,'text',d.title,true)+field('tags',L('Навыки','Skills'),220,'text',d.tags,true)+field('link',L('Ссылка HTTPS','HTTPS link'),300,'url')+field('note',L('Описание','Summary'),320,'text',d.note,true)+'<small>'+L('После изменения подтвердите работу на ПК.','Approve this sample on desktop after editing.')+'</small>'
 sheet(types51()[kind],'<form id="form51" class="rows">'+html+btn('submit51',L('Передать на ПК','Queue for desktop'),'primary block')+'</form>')
 $('#form51').onsubmit=e=>e.preventDefault()
}
async function submit51(){
 const f=$('#form51')
 if(!f.reportValidity())return
 const fields=Object.fromEntries(new FormData(f))
 const op={...form51,fields,id:crypto.randomUUID().replaceAll('-','')}
 if(op.kind==='payment'){
 op.target=fields.deal;delete fields.deal
 fields.currency=fields.currency.trim().toUpperCase();fields.amount=fields.amount.trim().replace(',','.')
 if(!/^[A-Z]{3}$/.test(fields.currency)||!/^\d{1,12}(\.\d{1,2})?$/.test(fields.amount)||!(Number(fields.amount)>0))return message(L('Проверьте сумму и валюту','Check amount and currency'))
 if(!confirm((fields.kind==='Расход'?'− ':'+ ')+fields.amount+' '+fields.currency+' · #'+op.target+'?'))return
 }
 if(cloud.office.pending.some(x=>x.kind===op.kind&&x.target===op.target))return message(L('Дождитесь обработки на ПК','Wait for desktop sync'))
 return sync('edit51',op)
}
