from pathlib import Path
import json
d=Path(__file__).resolve().parent
a=(d/'dist/index.html').read_text().splitlines()
def lines(i,j):return '\n'.join(a[i-1:j])+'\n'
s=lines(1,23).replace('RC3(1)','RC4(1)').replace('<style>','<script src="https://telegram.org/js/telegram-web-app.js"></script><style>body[aria-busy]{opacity:.65;pointer-events:none}main,dialog{overflow-wrap:anywhere}.meta{flex-wrap:wrap}.shell{padding-top:var(--tg-content-safe-area-inset-top,0px)}')
s+=lines(24,26).replace('demo-rc31','live-rc41').replace('saved:[1,4],drafts:{},range:1','saved:[],range:0')
s+="try{const x=JSON.parse(localStorage.getItem(storeKey));if(x)for(const k of ['en','light','still'])state[k]=!!x[k]}catch{}\n"
s+=lines(29,44).replace('JSON.stringify(state)','JSON.stringify({en:state.en,light:state.light,still:state.still})')+lines(46,47).replace('Мои проекты','Журнал откликов').replace('Проекты','Журнал').replace('My projects','Proposals').replace('Projects','Journal')
s+=(d/'live.js').read_text()+'\n'
s+=lines(71,87).replace('Date.UTC(2026,11,29-days)','Date.parse(cloud.today)-days*86400000').replace('s.at(-1)','Math.max(1,...s)').replace('money(s[point])','s[point]').replace('Получено за период','Впервые замечены').replace('Income to date','First seen')
s+="const names=()=>L(['Отклики','Победы','Оплачено'],['Proposals','Won','Paid'])\n"+lines(89,93)
s+=lines(94,98).replace("L('Доход','Income')","L('Активные заказы','Active listings')").replace("money(series[state.range].at(-1))","series[state.range].reduce((a,b)=>a+b,0)").replace("+icon('up',15)+['15','24','18'][state.range]+'%","+L('Киев','Kyiv')+'").replace('К предыдущему периоду','По дате появления в выборке').replace('Compared with previous period','By first appearance in sample').replace('/c[0]','/Math.max(1,c[0])')
s+=lines(115,115)+lines(117,119).replace('Название, навык или площадка','Название или площадка').replace('Title, skill or platform','Title or platform').replace("'Дороже','Сначала новые'","'По площадке'").replace("'Highest budget','Latest'","'By platform'")
s+="""function filter(){
 const items=(view===2?[...state.saved]:topJobs()).filter(i=>(data[i].title+' '+data[i].src).toLowerCase().includes(query.trim().toLowerCase()))
 items.sort((i,j)=>order?data[i].src.localeCompare(data[j].src):data[j].points-data[i].points)
"""+lines(123,129).replace('Отклики по дням недели','Заказы по дням недели').replace('Proposals by weekday','Listings by weekday').replace('Math.max(...counts)','Math.max(1,...counts)')
s+=lines(134,138).replace("L('ДЕМО','DEMO')","'RC4'").replace("btn('theme',icon(state.light?'moon':'sun'),'ico',L('Сменить тему','Switch theme'))","btn('refresh','↻','ico',L('Обновить','Refresh'))")
s+=""" $('main').innerHTML='<div class="between pagehead"><h1>'+titles()[view]+'</h1><span class="date">'+[dateAgo(0),topJobs().length,state.saved.length,log.length,dateAgo(0)][view]+'</span></div>'+(view===0?home():view===4?analytics():view===3?journal():listing())
"""
s+=lines(141,159)
s+=" sheet(L('Настройки','Settings'),'<h3>Nexus Workspace · RC4(1)</h3><p>'+L('Избранное связано с оценкой «Подходит».','Bookmarks reflect your positive ratings.')+'</p><div class=\"between\"><b>'+L('Язык','Language')+'</b>'+segments('lang'"+a[159].split("+segments('lang'")[1].split("+btn('reset'")[0]+")\n}\n"
s+=lines(168,172)
s+="""
 if(busy)return
 if(a==='refresh')return sync()
 if(a==='url'){const u=new URL(data[i].url);if(u.protocol==='https:')tg.openLink(u.href);return}
 if(a==='save'){
 const j=data[i]
 if(confirm(j.saved?L('Снять оценку «Подходит»?','Remove positive rating?'):L('Поставить «Подходит» и сохранить в облаке?','Rate as suitable and save to cloud?')))return sync(j.saved?'remove':'save',j.ref)
 return
 }
 if(['sent','won','lost'].includes(a)){
 const j=a==='sent'?data[i]:log[i]
 if(confirm(L('Обновить журнал? ','Update journal? ')+statusText(a)))return sync(j.platform+':'+(j.code||j.ref.slice(0,16))+':'+a,j.ref)
 return
 }
"""
s+=lines(173,180).replace(" if(a==='project')return taskSheet(i)","").replace('/funnelCounts[state.range][0]','/Math.max(1,funnelCounts[state.range][0])').split(" if(a==='reset')")[0]
s+=lines(190,210).split('render()\n</script>')[0]
s+="tg?.ready();tg?.expand();gate(L('Загрузка…','Loading…'));sync()\n</script></body></html>"
# office
s=s.replace('RC4','RC5').replace('</style>','''.tabs51{display:flex;gap:5px;flex-wrap:wrap;margin:0 0 18px}.tabs51 button{font-size:13px;padding:10px;flex:auto}.office51{max-width:760px;margin:auto}.office51 input,#form51 input,#form51 select{width:100%;min-width:0;box-sizing:border-box;border-radius:12px;border:1px solid var(--line);color:var(--fg);background:var(--panel);font:inherit;padding:12px;margin-top:5px}.track51{height:7px;background:var(--vio);border-radius:12px;overflow:hidden}.track51 i{display:block;height:100%;background:var(--accent);animation:flow51 .5s both;transform-origin:left}@keyframes flow51{from{transform:scaleX(0)}}.record51[hidden]{display:none}.office51 .line{flex-wrap:wrap}.office51 .chip{white-space:normal}.office51>svg{max-width:52px}</style>''')
s=s.replace('function render(reset=false){',(d/'office.js').read_text()+'\nfunction render(reset=false){')
s=s.replace("$('nav .active').set","$('nav .active')?.set").replace('titles()[view]',"([...titles(),...tabs51()])[view]").replace("dateAgo(0)][view]","dateAgo(0)][view]||''").replace("+(view===0?home()", "+officeNav()+(view>=5?officePage():view===0?home()")
s=s.replace("+[dateAgo(0),topJobs().length,state.saved.length,log.length,dateAgo(0)][view]||''", "+([dateAgo(0),topJobs().length,state.saved.length,log.length,dateAgo(0)][view]||'')")
s=s.replace(" if($('#jobs'))" ," if($('#find51'))$('#find51').oninput=e=>document.querySelectorAll('.record51').forEach(n=>n.hidden=!n.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))\n if($('#jobs'))")
s=s.replace(" if(a==='refresh')",""" if(a==='advance')return move61(i)
 if(['prev61','next61','date61','today61','span61'].includes(a))return select61(a,i)
 if(['deal','example','payment','tasks'].includes(a))return edit51(a,i)
 if(a==='visit'){const u=new URL(cloud.office.examples[i].link);if(u.protocol==='https:')tg.openLink(u.href);return}
 if(a==='submit51')return submit51()
 if(a==='refresh')""")
s=s.replace("'x-nexus-listing':listing},body:tg.initData","'x-nexus-listing':action==='edit51'?'':listing},body:action==='edit51'?JSON.stringify({raw:tg.initData,edit:listing}):tg.initData")
s=s.replace("if(changed)message(","if(action==='edit51')message(L('В очереди на ноутбук','Queued for desktop'));else if(changed)message(")
s=s.replace('RC5','RC6').replace('</style>',(d/'plan61.css').read_text()+'</style>').replace('function officePage(){',(d/'plan61.js').read_text()+'\nfunction officePage(){')
s=s.replace('RC6','RC7').replace('</style>',(d/'work71.css').read_text()+'</style>').replace('function hydrate(x){',(d/'work71.js').read_text()+'\nfunction hydrate(x){offset71=(x.office?.serverTime||Date.now())-Date.now();')
s=s.replace(" if(a==='advance')"," if(['start71','stop71','cancel71'].includes(a))return timerAction71(a,i)\n if(a==='advance')")
s=s.replace("if(action==='edit51')message","if(ref.kind==='start71'||ref.kind==='cancel71')message(ref.kind==='start71'?L('Таймер запущен','Timer running'):L('Отменено','Discarded'));else if(action==='edit51')message")
s=s.replace('RC7','RC8').replace('</style>',(d/'polish81.css').read_text()+'</style>')
s=s.replace(" if(reset)window.scrollTo(0,0)"," if(reset){window.scrollTo(0,0);const t=$('.tabs51 .primary');if(t?.parentElement)t.parentElement.scrollLeft=t.offsetLeft-t.parentElement.offsetLeft-12}")
s=s.replace("if(a==='lang')state.en=!!i","""if(a==='lang'){
 state.en=!!i
 request(i?'lang-en':'lang-ru').catch(()=>message(L('Язык изменён только здесь','Language changed locally only')))
 }
 if(a==='repo'){
 const t=$('#draft'),link=data[i].repo
 if(link&&!t.value.includes(link)){t.value+='\\n\\n'+link;t.oninput({target:t})}
 return
 }""")
s=s.replace("'RC8'","'RC10(1)'").replace("Workspace · RC8(1)","Workspace · RC10(1)")
s=s.replace('RC10(1)','RC11(1)').replace(" if(a==='advance')",""" if(a==='ghlink'){const x=cloud.github111.items.find(r=>r.id===i);if(x)tg.openLink('https://github.com/spqr2024/'+x.slug);return}
 if(a==='ghyes'||a==='ghno')return sync(a+':'+i)
 if(a==='advance')""")
js=(d.parent/'studio.js').read_text()
mount='<div id="studio211"></div>'
addon='<script>'+js+'</script>'
s=s.replace('RC11(1)','RC24(1)').replace('<main></main>',mount+'<main></main>').replace('</body>',addon+'</body>')
(d/'workspace.html').write_text(s)
(d.parent/'Nexus/core/templates/studio211.html').write_text('''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nexus Studio</title><body style="background:#091827;color:white;font:18px system-ui">{% csrf_token %}{{ payload|json_script:"studioData" }}<div id="studio211" data-desk></div><script>{% verbatim %}'''+js+'''{% endverbatim %}</script></body></html>''')
mini=d.parent/'mini-worker.js'
(d.parent/'mini.html').write_text((d/'quick-base.html').read_text().replace('</header>','</header>'+mount).replace('</html>',addon+'</html>'))
mini.write_text('const HTML='+json.dumps((d.parent/'mini.html').read_text(),ensure_ascii=False)+';addEventListener('+mini.read_text().split(';addEventListener(',1)[1])
w=(d.parent/'mini-worker.js').read_text().replace('8192','16384')
(d.parent/'workspace-worker.js').write_text('const WORKSPACE='+json.dumps(s,ensure_ascii=False)+';\n'+w.replace("url.pathname==='/'","['/','/workspace'].includes(url.pathname)").replace('new Response(HTML,',"new Response(url.pathname==='/'?HTML:WORKSPACE,"))
