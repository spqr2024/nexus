let offset71=0
function elapsed71(){
 const t=cloud?.office?.clock71
 if(!t)return 0
 return Math.max(0,Math.floor((Date.now()+offset71-Date.parse(t.start))/1000))
}
function display71(){
 const s=elapsed71()
 return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')
}
if(typeof setInterval==='function')setInterval(()=>{
 const el=$('#running71');if(el)el.textContent=display71()
},1000)
function clock71(o){
 const t=o.clock71
 if(!t)return o.work71?.desktop?'<small>'+L('На ПК запущен таймер','Desktop timer active')+'</small>':''
 const title=o.deals.find(d=>String(d.id)===t.target)?.title||'#'+t.target
 return '<section class="panel hero rows watch71">'+weave()+'<small>● '+esc(title)+'</small><b id="running71">'+display71()+'</b>'+
 (elapsed71()<=86400?btn('stop71',L('Завершить и учесть','Stop and log'),'primary block'):L('Более суток. Внесите время вручную на ПК.','Over 24 hours. Enter time manually on desktop.'))+btn('cancel71',L('Отменить без записи','Discard timer'),'secondary block')+'</section>'
}
function hours71(n){return Math.floor(n/60)+L(' ч ',' h ')+n%60+L(' мин',' min')}
function deal71(d,i){
 const w=d.work71,o=cloud.office
 if(!w)return ''
 const p=w.plan
 return '<div class="workrow71"><strong>'+hours71(w.minutes)+'</strong><b>'+(w.rate==null?'—':esc(w.rate+' '+w.unit)+L('/ч','/h'))+'</b></div>'+
 '<details class="plan71"><summary>'+L('План и факт','Plan vs actual')+'</summary>'+
 '<p>'+L('Факт после расходов','Net recorded')+' · '+(w.mixed?L('Разные валюты','Mixed currencies'):w.net===null?'—':esc(w.net+' '+w.unit))+'</p>'+
 (p?'<p>'+L('План','Plan')+' · '+esc(p.net+' '+p.unit)+'<br>'+esc(p.lo+'–'+p.hi+' '+p.unit)+L('/ч','/h')+'</p><p>'+L('Разница сумм','Net difference')+' · '+(w.delta===null?'—':esc(w.delta+' '+p.unit))+'</p><small>'+L('Лимит часов','Upper estimate')+' · '+esc(p.hours)+'</small><div class="track61"><i style="width:'+Math.min(100,w.minutes*100/(Number(p.hours)*60||1))+'%"></i></div>':L('Задайте оценку на ПК','Set an estimate on desktop'))+'</details>'+
 (!o.clock71&&!o.work71.desktop&&['Выиграно','In progress','Delivered'].includes(d.stage)?btn('start71-'+i,'▷ '+L('Начать работу','Start timer'),'secondary block'):'')
}
function load71(o){
 const w=o.work71
 if(!w)return '<small>'+L('Включите таймер и аналитику на ПК в «Журнале Telegram» RC7(1).','Enable timer and analytics in Telegram Journal on desktop RC7(1).')+'</small>'
 return '<section class="panel hero rows">'+weave()+'<div class="between"><h3>'+L('Загрузка','Workload')+'</h3><small>'+esc(w.date)+'</small></div><div class="fig71">'+hours71(w.minutes)+'</div><small>'+L('Учтено с понедельника · все сделки','Logged since Monday · all deals')+'</small><div class="workrow71"><span>'+L('Активных проектов','Active projects')+'</span><b>'+w.active+'</b></div><div class="workrow71"><span>'+L('Осталось по оценке','Estimated hours left')+'</span><b>'+esc(w.remaining)+L(' ч',' h')+'</b></div><small>'+L('Без оценки','Unestimated')+' · '+w.unknown+(o.moreDeals?L(' · последние 150 сделок',' · latest 150 deals'):'')+'</small></section>'
}
function forecast71(o){
 const w=o.work71
 if(!w)return load71(o)
 return '<section class="panel rows"><h2>'+L('Прогноз на месяц','Month outlook')+'</h2><small>'+L('До налогов · все операции на ПК · ','Before tax · all desktop transactions · ')+esc(w.date)+'</small>'+
 (w.forecast.map(({unit,net,projection})=>'<div class="workrow71"><div><b>'+esc(unit)+'</b><br><small>'+L('Факт ','Recorded ')+esc(net)+'</small></div><strong>'+esc(projection??'—')+'</strong></div>').join('')||L('Нет операций','No transactions'))+
 '<small>'+L('С 8-го числа. К текущему итогу прибавляем средний дневной остаток за завершённые дни × оставшиеся дни. Выбор периода ниже не влияет на прогноз.','From day 8. Current net plus average net per completed day times days left. Independent of the period below.')+'</small></section>'
}
async function timerAction71(kind,i){
 const o=cloud.office,t=o.clock71
 if(kind==='cancel71'&&!confirm(L('Отменить без записи времени?','Discard timer without logging?')))return
 if(kind==='stop71'&&(elapsed71()<1||elapsed71()>86400))return message(L('Допустимо от секунды до суток','Duration must be 1 second to 24 hours'))
 return sync('edit51',{kind,id:crypto.randomUUID().replaceAll('-',''),target:kind==='start71'?String(o.deals[i].id):t.target,fields:{token:t?.id||''},rev:o.rev})
}
