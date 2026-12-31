import {feeds} from './feeds.mjs'
import {portfolio111,syncGit,quote23,economics,taste,rateScenario,catalog,selectExample} from './insight.mjs'
import {studio211,writing211,packet101,proposal101,html101,savedJobs,draftFor,quality18,progress,reviewQueue,tick,report,packet,shortlist,topText} from './pipeline.mjs'
import {hash} from './rank.mjs'

function response(value,status=200){
  return Response.json(value,{status,headers:{'Cache-Control':'no-store'}})
}
async function authorized(key,value){
  if(!key||key.length<32||!value)return false
  const a=await hash(key),b=await hash(value)
  let diff=0
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i)
  return diff===0
}
async function vote(q,ref,mark,owner=null,mid=null,workspace=false){
    const saved=await q(`with target as (
      select j.cluster,j.rating,j.src from nexus.jobs j join nexus.allowed a on a.id=j.src
      where j.cluster=$1 and j.expires>now() order by j.checked desc limit 1)
      update nexus.profile p set prefs=jsonb_set(p.prefs,'{votes}',(
        select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from (
          (select key k,value v from jsonb_each(coalesce(p.prefs->'votes','{}'::jsonb)-$1::text) order by value->>'at' desc limit 499)
          union all
          select $1::text,jsonb_build_object('mark',$2::text,'src',t.src,'skills',coalesce(t.rating->'skills','[]'::jsonb),'at',now()) where $2::text<>''
          order by 1
        ) entries
      )) from target t where ($5::boolean and p.chat_id=$3 and
        (case when $2::text='' then p.prefs->'votes'->$1::text->>'mark'='yes'
              else not (coalesce(p.prefs->'votes','{}'::jsonb) ? $1::text) end))
        or (not $5::boolean and ($3::bigint is null or (p.chat_id=$3 and p.alerts and (
        ($4::bigint is null and (p.prefs->'shown15'->>$1::text)::bigint>extract(epoch from now())*1000-86400000)
        or exists(
        select 1 from nexus.outbox o where o.cluster=t.cluster and o.message_id=$4 and o.state='sent'
      ))))) returning p.id`,[ref,mark,owner,mid,workspace])
    return saved
}
export function results16(work){
 const all=Object.values(work)
 if(!all.length)return 'Записей пока нет. /work · как отметить ручной отклик'
 const lines=['Журнал ручных откликов · текущие статусы','Отклики / получены (включая оплаченные) / оплачены / отказы']
 const totals=(rows,label)=>{
   const done=rows.filter(x=>x.state==='done')
   const won=rows.filter(x=>x.state==='won').length+done.length
   const sum=k=>done.reduce((v,x)=>v+x[k],0)
   return label+' · '+[rows.length,won,done.length,rows.filter(x=>x.state==='lost').length].join(' / ')+' · '+Math.round(100*won/rows.length)+'%'+(done.length?'\n'+sum('time').toFixed(2)+' ч · $'+sum('revenue').toFixed(2)+' поступило · $'+sum('net').toFixed(2)+' до налогов · $'+(sum('net')/sum('time')).toFixed(2)+'/ч':'')
 }
 lines.push(totals(all,'Всего'))
 for(const src of new Set(all.map(x=>x.src)))lines.push(totals(all.filter(x=>x.src===src),feeds[src][0]))
 return lines.concat('Конверсия учитывает и ожидающие ответа заявки. Вычеты расчётные по сценарию при записи оплаты.').join('\n')
}
const uuid51=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x)
async function exchange(q,req){
 const b=await req.json().catch(()=>null)
 if(!uuid51(b?.device))return response({},400)
 const [p]=await q('select chat_id,workspace51 as w from nexus.profile where chat_id is not null')
 if(!p)return response({},409)
 const w=p.w
 if(b.clear){
  const r=await q("update nexus.profile set workspace51=null where chat_id=$1 and (workspace51 is null or workspace51->>'device'=$2) returning id",[p.chat_id,b.device])
  return response({ok:!!r.length},r.length?200:409)
 }
 if(w&&w.device!==b.device)return response({},409)
 const owner=await hash(String(p.chat_id))
 if(!b.snapshot)return response({owner,rev:w?.rev||'',pending:w?.pending||[],issues:w?.issues||[]})
 if(b.owner!==owner||b.rev!==(w?.rev||''))return response({},409)
 const next={device:b.device,rev:crypto.randomUUID(),stamp:new Date().toISOString(),snapshot:b.snapshot,issues:b.issues||[],pending:[]}
 const raw=JSON.stringify(next)
 if(new TextEncoder().encode(raw).length>540000)return response({},413)
 const r=await q("update nexus.profile set workspace51=$1::text::jsonb||jsonb_build_object('reminded',workspace51->>'reminded','weekSent',workspace51->>'weekSent','clock71',case when $1::text::jsonb->'snapshot'->>'work71' is not null then workspace51->'clock71' else null::jsonb end) where chat_id=$2 and coalesce(workspace51->>'rev','')=$3 returning id",[raw,p.chat_id,b.rev])
 return response({ok:!!r.length},r.length?200:409)
}
async function timer71(q,id,w,b){
 const o=w.snapshot,t=w.clock71,now=new Date(),pending=[...w.pending]
 let clock71=null
 if(!o.work71)return response({},409)
 if(b.kind==='start71'){
  if(w.rev!==b.rev||t||o.work71.desktop||!o.deals.some(d=>String(d.id)===b.target&&['Выиграно','In progress','Delivered'].includes(d.stage)))return response({},409)
  clock71={target:b.target,id:b.id,start:now.toISOString()}
 }else{
  if(!t||t.id!==b.fields.token||t.target!==b.target)return response({},409)
  if(b.kind==='stop71'){
   const seconds=(now-Date.parse(t.start))/1000
   if(!(seconds>=1&&seconds<=86400)||pending.length>=20||pending.some(x=>x.id===t.id))return response({},409)
   pending.push({kind:'timer',target:t.target,id:t.id,fields:{start:t.start,stop:now.toISOString()}})
  }
 }
 const r=await q("update nexus.profile set workspace51=workspace51||$1::text::jsonb where chat_id=$2 and workspace51->>'rev'=$3 returning id",[JSON.stringify({pending,clock71,rev:crypto.randomUUID()}),id,w.rev])
 return response({ok:!!r.length},r.length?200:409)
}
async function mobile51(q,id,raw){
 const b=JSON.parse(raw)
 if(typeof b?.target!=="string"||!uuid51(b?.id)||!['deal','payment','example','tasks','start71','stop71','cancel71'].includes(b.kind)||!b.fields||Object.values(b.fields).some(v=>typeof v!=='string'||v.length>400)||raw.length>2800)return response({},400)
 const [p]=await q('select workspace51 as w from nexus.profile where chat_id=$1',[id])
 const w=p?.w
 if(w&&['start71','stop71','cancel71'].includes(b.kind))return timer71(q,id,w,b)
 if(!w||w.rev!==b.rev||w.pending.length>=20||w.pending.some(x=>x.id===b.id))return response({},409)
 const record=(b.kind==='example'?w.snapshot.examples:w.snapshot.deals).find(x=>String(x.id)===b.target)
 if(!record&&(b.target!==''||b.kind==='payment'))return response({},400)
 if(b.kind==='tasks'&&(!w.snapshot.plan61||!record?.checkrev))return response({},400)
 const pending=[...w.pending,{id:b.id,kind:b.kind,target:b.target,base:b.kind==='tasks'?record.checkrev:record?.base||'',fields:b.fields}]
 const r=await q("update nexus.profile set workspace51=workspace51||$1::text::jsonb where chat_id=$2 and workspace51->>'rev'=$3 returning id",[JSON.stringify({pending,rev:crypto.randomUUID()}),id,b.rev])
 return response({ok:!!r.length},r.length?200:409)
}

export async function api(req,q,env,fetcher=fetch){
  if(req.method!=='POST')return response({},405)
  const route=new URL(req.url).pathname.split('/').pop()
  const key=req.headers.get('x-nexus-key')
  const miniURL='https://mini.example.invalid/'
  if(route==='commands19'){
    if(!await authorized(env.CRON_KEY,key)||!env.BOT_TOKEN)return response({},403)
    const [owner]=await q("select chat_id,prefs->>'lang101' as language from nexus.profile where chat_id is not null")
    if(!owner)return response({},409)
    const scope={type:'chat',chat_id:owner.chat_id}
    const commands=Object.entries(captions101).map(([command,n])=>({command,description:n[+(owner.language==='en')]}))
    async function call(method,data){
      const r=await fetcher('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(5000)})
      const result=await r.json()
      if(!result.ok)throw Error('menu')
      return result.result
    }
    for(const language_code of ['','ru','uk','en']){
      await call('setMyCommands',{scope,commands,language_code})
    }
    const check=await call('getMyCommands',{scope})
    let mini=false;try{const page=await fetcher(miniURL,{redirect:'error',signal:AbortSignal.timeout(4500)});mini=page.ok&&(await page.text()).includes('telegram-web-app.js')}catch{};return response({mini,verified:commands.every((x,i)=>check[i]?.command===x.command),count:check.length})
  }
  if(route==='mini'){
    const input51=req.headers.get('x-nexus-action')==='edit51'
    const input=await req.text()
    let raw=input,edit
    if(input51){
      if(input.length>15000)return response({},400)
      try{({raw,edit}=JSON.parse(input))}catch{return response({},400)}
      if(typeof raw!=='string'||!edit)return response({},400)
    }
    if(!env.BOT_TOKEN||!raw||raw.length>8192)return response({},403)
    const params=new URLSearchParams(raw),digest=params.get('hash'),age=Date.now()/1000-Number(params.get('auth_date'))
    if(!/^[a-f0-9]{64}$/.test(digest||'')||!(age>=-30&&age<=600)||new Set(params.keys()).size!==[...params].length)return response({},403)
    params.delete('hash');params.sort()
    const encoder=new TextEncoder()
    const hkey=bytes=>crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
    const secret=await crypto.subtle.sign('HMAC',await hkey(encoder.encode('WebAppData')),encoder.encode(env.BOT_TOKEN))
    const data=[...params].map(([k,v])=>k+'='+v).join('\n')
    if(!await crypto.subtle.verify('HMAC',await hkey(secret),Uint8Array.from(digest.match(/../g),x=>parseInt(x,16)),encoder.encode(data)))return response({},403)
    let user
    try{user=JSON.parse(params.get('user'))}catch{}
    if(!Number.isSafeInteger(user?.id)||user.id<=0||user.is_bot)return response({},403)
    const [owner]=await q("select prefs,case when local_day=(now() at time zone 'Europe/Kyiv')::date then sent else 0 end used from nexus.profile where chat_id=$1",[user.id])
    if(!owner)return response({},403)
    const action=req.headers.get('x-nexus-action')
    if(action?.startsWith('gh'))return ghRoute111(q,owner.prefs,action,user.id)
    if(['lang-en','lang-ru'].includes(action))return response({lang101:await setLang101(q,user.id,action.slice(5),env,fetcher)})
    const workspace=req.headers.get('x-nexus-view')==='workspace'
    if(workspace&&input51)return mobile51(q,user.id,JSON.stringify(edit))
    if(workspace&&['save','remove'].includes(action)){
      const ref=req.headers.get('x-nexus-listing')
      if(!/^[a-f0-9]{64}$/.test(ref||''))return response({},400)
      const changed=await vote(q,ref,action==='save'?'yes':'',user.id,null,true)
      return response({saved:!!changed.length},changed.length?200:409)
    }
    if(action){
      const match=/^([a-z0-9]{1,16}):([a-z0-9]{1,16}):(sent|won|lost)$/.exec(action)
      if(!match||!Object.hasOwn(feeds,match[1]))return response({},400)
      const [,src,code,state]=match,key=src+'-'+code
      let updated
      if(state==='sent'){
        const listing=req.headers.get('x-nexus-listing')
        if(!/^[a-f0-9]{64}$/.test(listing||'')||code!==listing.slice(0,16))return response({},400)
        updated=await q(`update nexus.profile set prefs=jsonb_set(prefs,'{work16}',coalesce(prefs->'work16','{}'::jsonb)||jsonb_build_object($1::text,jsonb_build_object('src',$2::text,'state','sent','uid',gen_random_uuid()::text,'rev',gen_random_uuid()::text)))
         where chat_id=$3 and not (coalesce(prefs->'work16','{}'::jsonb) ? $1)
         and (select count(*) from jsonb_object_keys(prefs->'work16'))<250
         and exists(select 1 from nexus.jobs j join nexus.allowed a on a.id=j.src where j.src=$2 and j.cluster=$4 and j.expires>now()) returning id`,[key,src,user.id,listing])
      }else{
        updated=await q(`update nexus.profile set prefs=jsonb_set(prefs,array['work16',$1::text],(prefs->'work16'->$1::text)||jsonb_build_object('state',$2::text,'rev',gen_random_uuid()::text))
        where chat_id=$3 and prefs->'work16'->$1->>'state'='sent' and prefs->'work16'->$1->>'src'=$4 returning id`,[key,state,user.id,src])
      }
      return response({saved:updated.length===1},updated.length?200:409)
    }
    const smallView=req.headers.get('x-nexus-view')==='small'
    const rows=await shortlist(q,owner,{},null),a=quality18(rows,owner.prefs),seen=new Set(),cards=[]
    for(const j of rows){
      const r=j.rating
      const below=r.points<Math.max(65,owner.prefs.threshold??85)
      if(smallView?(!r.brief23?.small||r.points<20||(!r.checkRegion&&r.flags.length>0)):below)continue
      if(seen.has(j.cluster)||['board','startup','globaldev'].includes(j.src)||(!smallView&&!(r.review||r.checkRegion))||!/^https:\/\//.test(j.payload.url))continue
      seen.add(j.cluster)
      cards.push({below,platform:j.src,ref:j.cluster,src:feeds[j.src][0],points:r.points,title:j.payload.title,money:j.payload.money,url:j.payload.url,manual:r.checkRegion,brief:r.brief23,...proposal101(j.payload,r,owner.prefs)})
      if(cards.length===30)break
    }
    const log=[]
    for(const [k,v] of Object.entries(owner.prefs.work16||{}).slice(0,250)){
      const [src,code,extra]=k.split('-')
      if(!v||extra!==undefined||!code||!/^[a-z0-9]{1,16}$/.test(code)||src!==v.src||!Object.hasOwn(feeds,src)||!['sent','won','lost','done'].includes(v.state))continue
      log.push({platform:src,source:feeds[src][0],code,state:v.state})
    }
    if(workspace){
      const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'})
      const today=date.format(new Date()),daily=Array(90).fill(0),unique=new Set()
      for(const j of rows){
        if(unique.has(j.cluster)||!j.first_at)continue
        unique.add(j.cluster)
        const age=(Date.parse(today)-Date.parse(date.format(new Date(j.first_at))))/86400000
        if(age>=0&&age<90)daily[89-age]++
      }
      const saved=await savedJobs(q,owner.prefs)
      const stars=new Set(saved.map(j=>j.cluster))
      for(const j of saved){
        if(seen.has(j.cluster)||['board','startup','globaldev'].includes(j.src)||!feeds[j.src]||!/^https:\/\//.test(j.payload.url))continue
        const r=j.rating||{}
        cards.push({favoriteOnly:true,platform:j.src,ref:j.cluster,src:feeds[j.src][0],points:r.points??null,title:j.payload.title,money:j.payload.money,url:j.payload.url,manual:r.checkRegion,...(r.review||r.checkRegion?proposal101(j.payload,r,owner.prefs):{draft:''})})
      }
      for(const j of cards){
        j.saved=stars.has(j.ref)
        j.rated=!!owner.prefs.votes?.[j.ref]
        delete j.brief
      }
      const [desk]=await q('select workspace51 as w from nexus.profile where chat_id=$1',[user.id])
      const w=desk?.w
      const office=w?{...w.snapshot,clock71:w.clock71,serverTime:Date.now(),rev:w.rev,stamp:w.stamp,pending:w.pending.map(({kind,target})=>({kind,target})),issues:w.issues}:null
      return response({studio211:studio211(rows,owner.prefs),github111:portfolio111(owner.prefs),lang101:owner.prefs.lang101,office,today,daily,log,cards,used:owner.used||0,limit:30,total:unique.size})
    }
    return response({studio211:studio211(rows,owner.prefs),github111:portfolio111(owner.prefs),lang101:owner.prefs.lang101,log,used:owner.used||0,limit:30,ready:a.ready,regional:a.regional,unique:a.unique,cards})
  }
  if(route==='telegram'){
    if(!await authorized(env.WEBHOOK_SECRET,req.headers.get('x-telegram-bot-api-secret-token')))return response({},403)
    const {message:m,callback_query:cb}=await req.json()
    const sender=cb?.from||m?.from
    const chat=cb?.message?.chat||m?.chat
    if(!sender||sender.is_bot||!Number.isSafeInteger(sender.id)||sender.id<=0||chat?.type!=='private'||chat.id!==sender.id)return response({})
    const send=text=>response({method:'sendMessage',chat_id:chat.id,text,allow_paid_broadcast:false,link_preview_options:{is_disabled:true}})
    const review=cb&&/^nx15:(yes|maybe|no|undo):([a-f0-9]{24})$/.exec(cb.data)
    if(review){
      const answer=text=>response({method:'answerCallbackQuery',callback_query_id:cb.id,show_alert:true,text})
      const refs=await q(`select k as ref from nexus.profile p cross join lateral jsonb_object_keys(p.prefs->'shown15') as k
        where p.chat_id=$1 and p.alerts and left(k,24)=$2 limit 2`,[chat.id,review[2]])
      if(refs.length!==1)return answer('Карточка недоступна. Откройте /review.')
      const key=review[1]
      const changed=await vote(q,refs[0].ref,key==='undo'?'':key,chat.id,null)
      if(!changed.length)return answer('Срок карточки истёк. Оценка не сохранена.')
      return answer(({yes:'Подходит',maybe:'Уточнить',no:'Мимо',undo:'Оценка снята'})[key]+' · /progress для проверки')
    }
    const parsed=cb?/^nx8:(yes|maybe|no|undo):(demo|[a-f0-9]{24})$/.exec(cb.data):/^\/(yes|maybe|no|undo)$/.exec(m.text)
    if(cb&&!parsed)return response({})
    if(parsed){
      const [,key,prefix]=parsed
      const answer=text=>cb?response({method:'answerCallbackQuery',callback_query_id:cb.id,show_alert:true,text}):send(text)
      const [owner]=await q('select id from nexus.profile where chat_id=$1 and alerts',[chat.id])
      if(!owner)return cb?answer('Оценки доступны в привязанном активном чате.'):response({})
      if(prefix==='demo'){
        await q("update nexus.profile set prefs=jsonb_set(prefs,'{demoClick9}',to_jsonb(now())) where chat_id=$1 and alerts",[chat.id])
        return answer('Кнопка работает. Это пример, предпочтения не изменены.')
      }
      const mid=cb?.message?.message_id??m?.reply_to_message?.message_id
      if(!Number.isSafeInteger(mid)||mid<=0)return answer('Ответьте этой командой на сообщение с реальным заказом.')
      const rows=await q("select cluster from nexus.outbox where message_id=$1 and state='sent' and cluster ~ '^[a-f0-9]{64}$' limit 2",[mid])
      if(rows.length!==1||(prefix&&!rows[0].cluster.startsWith(prefix)))return answer('Оценка доступна только для исходного уведомления о заказе.')
      const changed=await vote(q,rows[0].cluster,key==='undo'?'':key,chat.id,mid)
      if(!changed.length)return answer('Заказ больше недоступен. Оценка не сохранена.')
      return answer({yes:'Подходит · учту похожие заказы',no:'Мимо · снижу приоритет похожих',maybe:'Отложено без изменения интересов',undo:'Оценка снята'}[key])
    }
    if(/^\/(saved|settings)(?:\s|$)/.test(m.text||'')){
      const [owner]=await q("select prefs,alerts from nexus.profile where chat_id=$1",[chat.id])
      if(!owner)return response({})
      const [cmd,...args]=m.text.trim().split(/\s+/)
      const p=owner.prefs
      if(cmd==='/saved'){
        if(args.length>1||args.length&&!/^[1-9]\d?$|^100$/.test(args[0]))return send('Страница от 1 до 100 · /saved 1')
        const rows=await savedJobs(q,p)
        if(!rows.length)return send('Нет активных избранных заказов. Нажмите «Подходит» на реальной карточке.')
        const pages=Math.ceil(rows.length/5),page=Math.min(pages,Number(args[0]||1))
        const list=rows.slice((page-1)*5,page*5)
        const buttons=list.map((j,i)=>[{text:(i+1)+' · '+feeds[j.src][0]+' ↗',url:j.payload.url}])
        if(list.some(j=>j.src==='globaldev'))buttons.push([{text:'Powered by Dev Global Jobs',url:'https://devglobaljobs.com'}])
        const text=['Избранное · '+page+' / '+pages,...list.map((j,i)=>(i+1)+'. '+(j.src==='board'?'Get on Board':j.payload.title.slice(0,145))),page<pages?'/saved '+(page+1)+' · следующая страница':''].join('\n')
        return response({method:'sendMessage',chat_id:chat.id,text,reply_markup:{inline_keyboard:buttons},allow_paid_broadcast:false,link_preview_options:{is_disabled:true}})
      }
      if(args.length){
        const [threshold,from,to]=args.map(Number)
        if(args.length!==3||!args.every(x=>/^\d{1,3}$/.test(x))||threshold<65||threshold>100||from>23||to>23||from===to)return send('Порог 65–100 и два разных часа 0–23. Пример /settings 75 23 8')
        const patch={threshold,from,to,configRev:crypto.randomUUID()}
        const changed=await q(`update nexus.profile set prefs=prefs || $1::text::jsonb where chat_id=$2 and coalesce(prefs->>'configRev','')=$3 returning id`,[JSON.stringify(patch),chat.id,p.configRev||''])
        if(!changed.length)return send('Настройки изменились. Проверьте /settings.')
        Object.assign(p,patch)
      }
      return send('Порог · '+(p.threshold??75)+'/100\nТихие часы по Киеву · '+(p.from??23)+'–'+(p.to??8)+'\nУведомления · '+(owner.alerts?'включены':'пауза')+'\nИзменить · /settings 75 23 8')
    }
    if(/^\/bid(?:\s|$)/.test(m.text||'')){
      if(!(await q('select id from nexus.profile where chat_id=$1',[chat.id])).length)return response({})
      const args=m.text.trim().split(/\s+/).slice(1)
      const pair=args.length===5&&quote23(...args)
      if(!pair)return send('Цена в USD до налогов. Укажите часы, ставку USD/ч, комиссию %, расходы USD и резерв времени %. Пример — /bid 6 20 10 5 15')
      return send('Минимум · $'+pair[0].toFixed(2)+'\nС резервом времени '+args[4]+'% · $'+pair[1].toFixed(2)+'\nРасчёт до налогов. Условия клиента проверьте отдельно.')
    }
    if(/^\/rate(?:\s|$)/.test(m.text||'')){
      const [linked]=await q('select id from nexus.profile where chat_id=$1',[chat.id])
      return linked?send(rateScenario(m.text)):response({})
    }
    if(/^\/costs(?:\s|$)/.test(m.text||'')){
      const [owner]=await q("select prefs from nexus.profile where chat_id=$1",[chat.id])
      if(!owner)return response({})
      const args=m.text.trim().split(/\s+/).slice(1)
      const current=owner.prefs.costs14
      const explain=v=>v?'Комиссия '+v.fee+'% · затраты $'+v.expenses+' на проект · цель $'+v.target+'/ч. Налоги не учтены.':'Расчёт до вычетов. Цель из профиля при наличии.'
      if(args.join(' ')==='reset'){
        await q("update nexus.profile set prefs=prefs-'costs14' where chat_id=$1",[chat.id])
        return send(explain(null))
      }
      const [fee,expenses,target]=args.map(v=>Number(v.replace(',','.')))
      if(args.length!==3||args.some(v=>!/^\d{1,6}([.,]\d{1,2})?$/.test(v))||fee>100)
        return send([explain(current),'Пример · /costs 10 15 20','Задаёт общую модель для всех площадок. Комиссия в %, затраты в USD за проект, цель в USD за час. Это допущения, деньги не списываются.','/costs reset · сбросить'].join('\n'))
      const plan={fee,expenses,target}
      await q("update nexus.profile set prefs=jsonb_set(prefs,'{costs14}',$1::text::jsonb) where chat_id=$2",[JSON.stringify(plan),chat.id])
      return send('Сценарий сохранён для всех площадок. '+explain(plan)+' /day · подборка')
    }
    if(/^\/(fees|work|results)(?:\s|$)/.test(m.text||'')){
      const [owner]=await q('select prefs from nexus.profile where chat_id=$1',[chat.id])
      if(!owner)return response({})
      const [cmd,...args]=m.text.trim().toLowerCase().split(/\s+/)
      const p=owner.prefs,work=p.work16||{},fees=p.fees16||{}
      const decimal=x=>/^\d{1,6}([.,]\d{1,2})?$/.test(x)?Number(x.replace(',','.')):NaN
      const src=args[0],valid=Object.hasOwn(feeds,src)
      if(cmd==='/fees'){
        const help=['/fees freelancer 10 15 20 · пример','Площадка, комиссия в %, расходы в USD за проект, цель в USD/ч. /fees freelancer reset · вернуть общий сценарий.',
          ...Object.entries(feeds).map(([id,[label]])=>label+' · '+id+(fees[id]?' · '+fees[id].fee+'%, $'+fees[id].expenses+', $'+fees[id].target+'/ч':''))]
        const [fee,expenses,target]=args.slice(1).map(decimal)
        if(valid&&args[1]==='reset'&&args.length===2){
          await q("update nexus.profile set prefs=prefs #- array['fees16',$1::text] where chat_id=$2",[src,chat.id])
          return send(feeds[src][0]+' · восстановлен общий сценарий')
        }
        if(!valid||args.length!==4||![fee,expenses,target].every(Number.isFinite)||fee>100)return send(help.join('\n'))
        await q("update nexus.profile set prefs=jsonb_set(prefs,'{fees16}',coalesce(prefs->'fees16','{}'::jsonb)||jsonb_build_object($1::text,$2::text::jsonb)) where chat_id=$3",[src,JSON.stringify({fee,expenses,target}),chat.id])
        return send(feeds[src][0]+' · расчёт сохранён · '+fee+'%, расходы $'+expenses+', цель $'+target+'/ч. Это ваш сценарий, платежей нет.')
      }
      if(cmd==='/results')return send(results16(work))
      if(args[0]==='list'){
        const page=Number(args[1]||1)
        if(!Number.isSafeInteger(page)||page<1||page>10)return send('/work list 1')
        const entries=Object.entries(work).sort(([a],[b])=>a.localeCompare(b))
        return send(['Журнал · '+page+' / '+Math.max(1,Math.ceil(entries.length/25)),...entries.slice((page-1)*25,page*25).map(([k,v])=>k.replace('-',' ')+' · '+v.state+(v.time?' · $'+v.revenue+' · '+v.time+' ч':'')),'/work list 1 · первая страница'].join('\n'))
      }
      const [_,code,state,gross,hours]=args
      const help='/work freelancer web01 sent · отклик отправлен вручную\n/work freelancer web01 won · заказ получен\n/work freelancer web01 lost · отказ\n/work freelancer web01 done 300 12 · оплачено $300 за 12 ч\n/work freelancer web01 remove · удалить запись\nУкажите свой короткий код без данных клиента. Один код на заказ. /work list · записи · /results · сводка'
      const key=src+'-'+code,prior=work[key]
      if(!valid||!(/^[a-z0-9]{1,16}$/.test(code||''))||!['sent','won','lost','done','remove'].includes(state)||args.length!==(state==='done'?5:3))return send(help)
      if(state==='remove'){
        await q("update nexus.profile set prefs=prefs #- array['work16',$1::text] where chat_id=$2",[key,chat.id])
        return send('Запись удалена. /results')
      }
      const value={src,state,uid:prior?.uid||(prior?'':crypto.randomUUID()),rev:crypto.randomUUID()}
      if(state==='done'){
        const revenue=decimal(gross),time=decimal(hours)
        if(!(revenue>0&&time>0&&time<=10000))return send(help)
        const scenario=prior?.scenario||fees[src]||p.costs14||{fee:0,expenses:0,target:0}
        const cents=Math.round(revenue*100)
        Object.assign(value,{revenue,time,scenario,net:(cents-Math.round(cents*scenario.fee/100)-Math.round(scenario.expenses*100))/100})
      }
      const ok=await q(`update nexus.profile set prefs=jsonb_set(prefs,'{work16}',coalesce(prefs->'work16','{}'::jsonb)||jsonb_build_object($1::text,$2::text::jsonb))
        where chat_id=$3 and coalesce(prefs->'work16'->$1::text,'null'::jsonb)=$4::text::jsonb and (coalesce(prefs->'work16','{}'::jsonb) ? $1 or (select count(*) from jsonb_object_keys(prefs->'work16'))<250) returning id`,[key,JSON.stringify(value),chat.id,JSON.stringify(prior??null)])
      return send(ok.length?'Сохранено · '+code+' · '+state+(state==='done'?' · $'+value.net.toFixed(2)+' до налогов · $'+(value.net/value.time).toFixed(2)+'/ч':'')+'\n/results · сводка. Клиенту ничего не отправлено.':'Запись изменилась или достигнут лимит 250. Проверьте /work list.')
    }
    if(m.text==='/progress'||m.text==='/review'){
      const [owner]=await q('select prefs,alerts from nexus.profile where chat_id=$1',[chat.id])
      if(!owner)return response({})
      const p=owner.prefs
      if(m.text==='/progress'){
        const stat=progress(p)
        return send(['Оценено заказов · '+stat.count+' · первая цель '+stat.goal,
          'Подходит / уточнить / мимо','Всего · '+[stat.yes,stat.maybe,stat.no].join(' / '),
          ...stat.groups.map(g=>g.name+' · '+[g.yes,g.maybe,g.no].join(' / ')),
          'Повторная оценка заменяет прежнюю. Пример не учитывается.','/review · оценить реальный заказ'].join('\n'))
      }
      if(!owner.alerts)return send('Уведомления приостановлены. Включите их в Nexus.')
      const queue=reviewQueue(await shortlist(q,owner,{},null),p)
      if(!queue.length)return send('Свежих неоценённых заказов по фильтрам пока нет. /progress · мои оценки')
      const j=queue[0]
      const saved=await q(`update nexus.profile p set prefs=jsonb_set(prefs,'{shown15}',(
        select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from (
          select k,v from jsonb_each(coalesce(p.prefs->'shown15','{}'::jsonb)) as t(k,v)
          where k<>$1 and v::text::bigint>extract(epoch from now())*1000-86400000
          order by v desc limit 29
        ) kept
      )||jsonb_build_object($1::text,floor(extract(epoch from now())*1000)::bigint))
      where p.chat_id=$2 and p.alerts and not coalesce((p.prefs->'votes') ? $1,false)
      and exists(select 1 from nexus.jobs j join nexus.allowed a on a.id=j.src where j.cluster=$1 and a.notify and j.expires>now()) returning p.id`,[j.cluster,chat.id])
      if(!saved.length)return send('Список обновился. Повторите /review.')
      const card=env.ui101?packet101(j.payload,j.rating,p,j.cluster):packet(j.payload,j.rating,p.github,j.cluster)
      if(!env.ui101)card.text='Реальный заказ · оценка сохранится в Nexus\n'+card.text+'\n/review · следующий   /progress · оценки'
      for(const button of card.reply_markup.inline_keyboard.at(-1))button.callback_data=button.callback_data.replace('nx8:','nx15:')
      return response({method:'sendMessage',chat_id:chat.id,...card})
    }
    if(m.text==='/top'||m.text==='/day'){
      const [profile]=await q("select prefs from nexus.profile where chat_id=$1 and alerts",[chat.id])
      if(!profile)return response({})
      const buttons=[]
      const text=topText(await shortlist(q,profile,{},null),env.ui101?{...profile.prefs,lang101:env.ui101}:profile.prefs,buttons,m.text==='/day')
      return buttons.length?response({method:'sendMessage',chat_id:chat.id,text,allow_paid_broadcast:false,link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[buttons]}}):send(text)
    }
    if(m.text==='/portfolio'){
      const [p]=await q("select prefs->>'github' github,prefs->'gh11' as \"gh11\" from nexus.profile where chat_id=$1",[chat.id])
      if(!p)return response({})
      const entries=catalog(p)
      return send(['GitHub · проверенные примеры',...entries.map(x=>x.name+' · '+x.label+'\nhttps://github.com/spqr2024/'+x.slug),entries.length?'В отклик попадёт один пример при совпадении задачи.':'Нет актуальных проверенных примеров.',p.gh11?.ok===false?'Последняя синхронизация не удалась.':'','/preview · пример отклика'].filter(Boolean).join('\n'))
    }
    if(m.text==='/mini'||m.text==='/workspace'){
      const [owner]=await q('select 1 from nexus.profile where chat_id=$1',[chat.id])
      if(!owner)return response({})
      return response({method:'sendMessage',chat_id:chat.id,text:'Nexus · выберите приложение. Отправка клиенту вручную.',allow_paid_broadcast:false,reply_markup:{inline_keyboard:[[{text:'⚡ Быстрые заказы',web_app:{url:miniURL}}],[{text:'🚀 Nexus Workspace',web_app:{url:miniURL+'workspace'}}]]}})
    }
    if(m.text==='/quality'){
      const [owner]=await q('select prefs,alerts from nexus.profile where chat_id=$1',[chat.id])
      if(!owner)return response({})
      const a=quality18(await shortlist(q,owner,{},null),owner.prefs)
      return send(['Отбор RC8(1) · порог '+Math.max(65,owner.prefs.threshold??85),
       'Уникальных · '+a.unique+' · повторов '+a.duplicates,
       'Рекомендации · '+a.ready+' · уточнить регион · '+a.regional,
       'Ниже порога · '+a.below+' · с ограничениями · '+a.blocked,
       ...(a.reasons.length?['Частые причины (одна на заказ)',...a.reasons.map(([s,n])=>s+' · '+n)]:[]),
       'До учёта лимита и прошлых отправок.','/review · оценить заказ'].join('\n'))
    }
    if(m.text==='/health'){
      const [h]=await q(`select heartbeat>now()-interval '15 minutes' online,alerts,
       (select count(*)::int from nexus.jobs where expires>now() and (payload->>'published')::timestamptz between now()-interval '24 hours' and now()) fresh,
       (select count(*)::int from nexus.outbox where state='sent' and message_id is not null and cluster not like 'telegram-test-%' and at_time>now()-interval '24 hours') delivered,
       (select count(*)::int from nexus.outbox where state in ('unknown','failed') and at_time>now()-interval '24 hours') errors,
       (select count(*)::int from jsonb_object_keys(prefs->'work16')) records,
       (select array_agg(id order by id) from nexus.sources where status<>'ok' or failures>0 or success is null or success<=now()-(minutes+15)*interval '1 minute' or id not in(select id from nexus.allowed)) attention
       from nexus.profile where chat_id=$1`,[chat.id])
      if(!h)return response({})
      return send(['Nexus RC8(1) · последние 24 часа',h.online?'Планировщик на связи':'Нет свежего запуска',
        h.attention?.length?'Проверить · '+h.attention.map(id=>feeds[id]?.[0]||id).join(', '):'Все источники обновлены по расписанию',
        'Свежих в текущей базе · '+h.fresh,'Уведомления · '+(h.alerts?'включены':'пауза'),
        'Подтверждено Telegram · '+h.delivered+' · ошибок или неизвестных исходов · '+h.errors,
        'Записей /work · '+h.records,'В Nexus откройте «Мониторинг → Журнал Telegram» для переноса в CRM.'].join('\n'))
    }
    if(m.text==='/sources'){
      const rows=await q(`select s.id,case when s.id not in(select id from nexus.allowed) then 'пауза' when s.status='ok' and (s.success is null or s.success<=now()-(s.minutes+15)*interval '1 minute') then 'задержка' when s.status='ok' and s.seen=0 then 'нет новых записей в ленте' else s.status end status,count(j.key)::int active,
        count(*) filter(where j.rating->>'review'='true')::int ready,
        count(*) filter(where j.rating->>'checkRegion'='true' and (j.rating->>'points')::int>=coalesce((p.prefs->>'threshold')::int,75))::int manual
        from nexus.profile p cross join nexus.sources s left join nexus.jobs j on j.src=s.id and j.expires>now() and j.checked>now()-interval '24 hours'
        where p.chat_id=$1 group by s.id,s.status order by ready desc,manual desc,s.id`,[chat.id])
      if(!rows.length)return response({})
      const names={devremote:'Dev Remotely',rfj:'RemoteFirstJobs',remowork:'RemoWork',creative:'Creative Tech Gigs',globaldev:'Dev Global Jobs',postkilo:'Postkilo',dou:'DOU',djinni:'Djinni',realwork:'Real Work From Anywhere',hunt:'Freelancehunt',freelanceua:'Freelance.ua',wpjobs:'WordPress Jobs',arbeit:'Arbeitnow',board:'Get on Board',freelancer:'Freelancer',himalayas:'Himalayas',jobicy:'Jobicy',remoteok:'Remote OK',remotive:'Remotive',startup:'Startup Jobs',wwr:'We Work Remotely'}
      return send(['Активно / по фильтрам / уточнить регион',...rows.map(r=>(names[r.id]||r.id)+' · '+[r.active,r.ready,r.manual].join(' / ')+(r.status==='ok'?'':' · '+r.status.replace('invalid:','пропущено при проверке · '))),'Текущий срез записей, включая ранее показанные.'].join('\n'))
    }
    if(m.text==='/taste'){
      const [profile]=await q("select prefs->'votes' as votes from nexus.profile where chat_id=$1",[chat.id])
      return profile?send(taste(profile.votes)):response({})
    }
    if(m.text==='/status'){
      const [x]=await q(`select alerts,to_char((prefs->>'demoClick9')::timestamptz at time zone 'Europe/Kyiv','DD.MM HH24:MI') demo,
        case when local_day=(now() at time zone 'Europe/Kyiv')::date then sent else 0 end used,
        to_char(heartbeat at time zone 'Europe/Kyiv','DD.MM HH24:MI') beat,
        (select count(*) from nexus.sources where status='ok' and failures=0 and id in(select id from nexus.allowed) and success>now()-(minutes+15)*interval '1 minute') healthy,
        (select count(*) from nexus.sources) total,
        (select count(distinct src) from nexus.jobs where expires>now() and checked>now()-interval '24 hours' and src in(select id from nexus.allowed)) populated,
        (select status from nexus.sources where id='freelancer') rss,
        (select count(*) from nexus.jobs where expires>now()) jobs,
        (select count(*) from nexus.outbox where state='sent' and message_id is not null and cluster not like 'telegram-test-%' and (at_time at time zone 'Europe/Kyiv')::date=(now() at time zone 'Europe/Kyiv')::date) ack,
        (select count(*) from jsonb_object_keys(prefs->'votes')) votes
        from nexus.profile where chat_id=$1`,[chat.id])
      if(!x)return response({})
      if(env.ui101)return send(status101(x,env.ui101==='en'))
      return send(['Nexus RC8(1) · '+(x.alerts?'уведомления включены':'пауза'),'Запуск · '+(x.beat||'—')+' Киев','Источники в норме · '+x.healthy+'/'+x.total,'Есть активные записи · '+(x.populated??'—')+'/'+x.total,...(x.rss?.includes('gap')?['Freelancer · лента полностью обновилась, возможны пропуски']:[]),'Активных записей · '+x.jobs,'/review · реальный заказ · /progress · оценки','/fees · расчёт по площадке · /work · журнал · /results · итоги','/health · состояние за сутки','/day · за сегодня по Киеву · /costs · параметры расчёта','Сегодня · '+x.ack+' подтверждено, '+x.used+'/30 попыток','Сохранено оценок · '+x.votes,'Тест кнопки · '+(x.demo||'ещё не подтверждён'),'Ответ на заказ · /yes подходит, /maybe уточнить, /no мимо, /undo снять оценку','/top · приоритетные заказы','/portfolio · примеры GitHub','/sources · отбор по площадкам','/taste · мои предпочтения','/rate · расчёт ставки за час','/preview · пример без сохранения оценки'].join('\n'))
    }
    if(m?.chat?.type!=='private'||m.chat.id!==m.from?.id)return response({})
    if(m.text==='/preview'&&!m.from.is_bot&&Number.isSafeInteger(m.chat.id)&&m.chat.id>0){
      const [owner]=await q("select prefs->>'github' as github,prefs->'gh11' as gh11,prefs->'costs14' as costs14 from nexus.profile where chat_id=$1 and alerts",[m.chat.id])
      if(!owner)return response({})
      const sample={title:'Architecture studio landing page',body:'Responsive portfolio website'}
      const e=economics({...sample,money:'300 USD fixed'},owner)
      const demo=packet({id:'freelancer',title:sample.title,url:'https://www.freelancer.com/',money:'$300 USD',region:''},
        {points:78,skills:['landing page'],example:selectExample(sample,owner),checkRegion:true,summary:[e.effort,e.line,e.support,'Уточнить · какие страницы нужны для запуска?','Свой расчёт · /rate 300 12']},owner.github,'demo')
      demo.text='🧪 Пример RC8(1) · вымышленный заказ\n'+demo.text
      demo.reply_markup.inline_keyboard[0].shift()
      if(!demo.reply_markup.inline_keyboard[0].length)demo.reply_markup.inline_keyboard.shift()
      return response({method:'sendMessage',chat_id:m.chat.id,...demo})
    }
    if(m.text==='/stop'){
      await q("update nexus.profile set prefs=prefs-'shown15',alerts=false,workspace51=null,chat_id=null,pin_hash=null where chat_id=$1",[m.chat.id])
    }else if(/^\/start [a-f0-9]{32}$/.test(m.text)){
      if(!env.BOT_TOKEN||m.from.is_bot||!Number.isSafeInteger(m.chat.id)||m.chat.id<=0)return response({})
      const receipt='telegram-test-'+crypto.randomUUID()
      const bound=await q(`with paired as (
        update nexus.profile set chat_id=$1,pin_hash=null,pin_until=null,alerts=false
        where pin_hash=$2 and pin_until>now() and chat_id is null returning id)
        insert into nexus.outbox(cluster,state,at_time) select $3,'pending',now() from paired returning cluster`,
        [m.chat.id,await hash(m.text.slice(7)),receipt])
      if(!bound.length)return response({})
      let state='unknown',mid=null
      try{
        const r=await fetcher('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{
          method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(6500),
          body:JSON.stringify({chat_id:m.chat.id,allow_paid_broadcast:false,
            text:m.from.language_code==='en'?'✅ Nexus 4.0 · Private chat linked. Use /language to select a language or /stop to unlink.':'✅ Nexus 4.0 · Проверка связи\nЛичный чат привязан. Это тестовое уведомление.\nЧтобы отключить уведомления и отвязать чат, отправь /stop.'})})
        const data=await r.json()
        if(r.ok&&data.ok&&data.result?.chat?.id===m.chat.id&&data.result?.message_id>0){
          state='sent';mid=data.result.message_id
        }else if(r.status>=400&&r.status<500)state='failed'
      }catch{}
      await q(`with ack as (update nexus.outbox set state=$1,message_id=$2 where cluster=$3 returning state)
        update nexus.profile set alerts=true where chat_id=$4 and exists(select 1 from ack where state='sent')`,
        [state,mid,receipt,m.chat.id])
    }
    return response({})
  }
  if(route==='dbcheck'){
    if(!await authorized(env.CRON_KEY,key))return response({},403)
    const [row]=await q('select count(*)::int as sources from nexus.sources')
    return response({ok:row?.sources>=9,sources:row?.sources??0},row?.sources>=9?200:503)
  }
  if(route==='tick')return await authorized(env.CRON_KEY,key)?response(await tick(q,env,fetcher)):response({},403)
  if(!await authorized(env.DESKTOP_KEY,key))return response({},403)
  if(route==='studio211'){
    const [o]=await q('select prefs from nexus.profile')
    return response({...studio211(await shortlist(q,o,{},null),o.prefs),github:portfolio111(o.prefs)})
  }
  if(route==='github111'){
    const [owner]=await q('select prefs from nexus.profile')
    const {action}=await req.json()
    return ghRoute111(q,owner.prefs,action,null)
  }
  if(route==='workspace51')return exchange(q,req)
  if(route==='journal-sync'){
    let body
    try{body=await req.json()}catch{return response({},400)}
    if(!body||Object.keys(body).sort().join(',')!=='code,expected,rev,src,state,uid')return response({},400)
    const {src,code,state,expected,uid,rev}=body
    const uuid=x=>typeof x==='string'&&(!x||/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x))
    if(typeof src!=='string'||!Object.hasOwn(feeds,src)||typeof code!=='string'||!/^[a-z0-9]{1,16}$/.test(code)||!uuid(uid)||!uuid(rev))return response({},400)
    const k=src+'-'+code
    const next=crypto.randomUUID()
    let result
    if(expected==='new'){
      if(!uid||rev||code!==uid.replaceAll('-','').slice(0,16)||!['sent','won','lost'].includes(state))return response({},400)
      result=await q(`update nexus.profile set prefs=jsonb_set(prefs,'{work16}',coalesce(prefs->'work16','{}'::jsonb)||jsonb_build_object($1::text,$2::text::jsonb))
        where chat_id is not null and not (coalesce(prefs->'work16','{}'::jsonb) ? $1::text)
        and (select count(*) from jsonb_object_keys(prefs->'work16'))<250 returning id`,[k,JSON.stringify({src,state,uid,rev:next})])
    }else{
      if(!(expected==='sent'&&['won','lost'].includes(state)||expected==='won'&&state==='lost'))return response({},400)
      result=await q(`update nexus.profile set prefs=jsonb_set(prefs,array['work16',$1::text],(prefs->'work16'->$1::text)||jsonb_build_object('state',$2::text,'rev',$3::text))
        where chat_id is not null and prefs->'work16'->$1::text->>'src'=$4
        and prefs->'work16'->$1::text->>'state'=$5
        and coalesce(prefs->'work16'->$1::text->>'uid','')=$6
        and coalesce(prefs->'work16'->$1::text->>'rev','')=$7 returning id`,[k,state,next,src,expected,uid,rev])
    }
    return result.length===1?response({saved:true,rev:next}):response({saved:false},409)
  }
  if(route==='journal'){
    const [row]=await q("select prefs->'work16' as work from nexus.profile")
    const items=[]
    for(const [key,x] of Object.entries(row?.work||{})){
      const [src,code,extra]=key.split('-')
      if(!Object.hasOwn(feeds,src)||x?.src!==src||extra!==undefined||!code||!/^[a-z0-9]{1,16}$/.test(code)||!['sent','won','lost','done'].includes(x.state))return response({error:'journal_invalid'},422)
      const item={src,code,state:x.state}
      if(x.uid)item.uid=x.uid
      if(x.rev)item.rev=x.rev
      if(x.state==='done'){
        if(!Number.isFinite(x.revenue)||!Number.isFinite(x.time)||x.revenue<=0||x.time<=0)return response({error:'amount_invalid'},422)
        Object.assign(item,{time:x.time,revenue:x.revenue})
      }
      items.push(item)
    }
    return response({items})
  }
  if(route==='favorites'){
    const {page}=await req.json()
    if(!Number.isInteger(page)||page<1||page>17)return response({},400)
    return response(await report(q,true,24,page))
  }
  if(route==='report')return response(await report(q,req.headers.get('x-nexus-regional')==='1',req.headers.get('x-nexus-feeds')==='24'?24:['16','17'].includes(req.headers.get('x-nexus-feeds'))?16:req.headers.get('x-nexus-feeds')==='14'?14:req.headers.get('x-nexus-feeds')==='13'))
  if(route==='pair'){
    const pin=crypto.randomUUID().replaceAll('-','')
    const saved=await q("update nexus.profile set pin_hash=$1,pin_until=now()+interval '10 minutes' where chat_id is null returning id",[await hash(pin)])
    return saved.length?response({pin}):response({},409)
  }
  if(route==='feedback'){
    const {ref,mark}=await req.json()
    if(typeof ref!=='string'||!/^[0-9a-f]{64}$/.test(ref)||!['yes','maybe','no',''].includes(mark))return response({},400)
    const saved=await vote(q,ref,mark)
    return response({saved:!!saved.length},saved.length?200:409)
  }
  if(route==='config'){
    const data=await req.json()
    const prefs={}
    for(const k of ['skills','portfolio','regions','exclude','types','deliverables']){
      if(!Array.isArray(data[k])||data[k].length>30||data[k].some(v=>typeof v!=='string'||v.length>64||/[@\n\r]|https?:/i.test(v)))return response({},400)
      prefs[k]=data[k]
    }
    for(const [k,min,max] of [['threshold',65,100],['from',0,23],['to',0,23],['hourlyUSD',0,1000000],['projectUSD',0,1000000]]){
      if(!Number.isInteger(data[k])||data[k]<min||data[k]>max)return response({},400)
      prefs[k]=data[k]
    }

    prefs.configRev=crypto.randomUUID()
    const updated=await q(`update nexus.profile set prefs=prefs || $1::text::jsonb,ai=$2,alerts=$3 and chat_id is not null
      where coalesce(prefs->>'configRev','')=$4 returning id`,
        [JSON.stringify(prefs),data.ai===true,data.alerts===true,data.configRev||''])
    return response({saved:updated.length===1,conflict:!updated.length})
  }
  if(route==='pause'){
    await q("update nexus.profile set alerts=false,pin_hash=null,prefs=jsonb_set(prefs,'{configRev}',to_jsonb(gen_random_uuid()::text))")
    return response({paused:true})
  }
  return response({},404)
}


const captions101={
 first:['Первый клиент','First client'],digest:['Утренняя сводка','Morning digest'],goal:['Цель дохода','Income goal'],
 mini:['Оба приложения','Open both apps'],lang:['Сменить язык · RU / EN','Change language · RU / EN'],language:['Язык · Language','Language · Язык'],review:['Оценить заказ','Review a listing'],draft:['Отклик в ответ на заказ','Reply to an alert for a proposal'],portfolio:['Мои проекты','Portfolio'],github:['Обновить GitHub','Refresh GitHub'],saved:['Избранное','Saved listings'],top:['Лучшие заказы','Top matches'],day:['За сегодня','Today’s matches'],preview:['Тестовая карточка','Sample listing'],settings:['Порог и тихие часы','Threshold and quiet hours'],status:['Мониторинг','Monitoring'],health:['Доставка за сутки','Delivery over 24 hours'],sources:['Источники','Sources'],quality:['Отбор','Selection'],progress:['Мои оценки','Ratings'],taste:['Предпочтения','Preferences'],bid:['Цена проекта','Project quote'],rate:['Часовая ставка','Hourly rate'],fees:['Комиссии площадок','Platform fees'],costs:['Расходы','Costs'],work:['Журнал откликов','Proposal log'],results:['Результаты','Results']
}
async function telegramCall101(fn,env,method,data){
 try{
 const r=await fn('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{method:'POST',body:JSON.stringify(data),headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(3200)})
 return r.ok&&(await r.json()).ok
 }catch{return false}
}
async function menu101(q,id,lang,env,fn){
 const commands=Object.entries(captions101).map(([command,n])=>({command,description:n[+(lang==='en')]}))
 const results=await Promise.all(['','uk','ru','en'].map(language_code=>telegramCall101(fn,env,'setMyCommands',{commands,language_code,scope:{type:'chat',chat_id:id}})))
 if(results.every(Boolean))await q("update nexus.profile set prefs=jsonb_set(prefs,'{menu101}',to_jsonb($1::text)) where chat_id=$2",["v4:"+lang,id])
}
async function setLang101(q,id,lang,env,fn){
 const changed=await q("update nexus.profile set prefs=jsonb_set(prefs-'menu101','{lang101}',to_jsonb($1::text)) where chat_id=$2 returning id",[lang,id])
 if(!changed.length)throw Error('unlinked')
 await menu101(q,id,lang,env,fn)
 return lang
}
function status101(x,en){
 return [(x.alerts?(en?'🟢 Alerts on':'🟢 Уведомления включены'):(en?'Alerts paused':'Уведомления на паузе')),
 (en?'Last run · ':'Последний запуск · ')+(x.beat||'—')+(en?' · Kyiv':' · Киев'),
 (en?'Healthy sources · ':'Исправные источники · ')+x.healthy+'/'+x.total,
 (en?'Active listings · ':'Активные заказы · ')+x.jobs,
 ...(x.rss?.includes('gap')?[en?'Freelancer · possible feed gap':'Freelancer · возможны пропуски']:[]),
 '',(en?'Today · ':'Сегодня · ')+x.ack+(en?' delivered · ':' доставлено · ')+x.used+(en?'/30 attempts':'/30 попыток'),
 (en?'Ratings · ':'Оценки · ')+x.votes,'','/review · /mini · /github · /language'].join('\n')
}
export async function telegram101(req,q,env,fn=fetch){
 if(req.method!=='POST'||!await authorized(env.WEBHOOK_SECRET,req.headers.get('x-telegram-bot-api-secret-token')))return response({},403)
 const {message:m,callback_query:c}=await req.clone().json()
 const user=c?.from||m?.from,chat=c?.message?.chat||m?.chat,id=chat?.id
 if(!Number.isSafeInteger(id)||id<=0||user?.is_bot||user?.id!==id||chat.type!=='private')return response({})
 const [owner]=await q('select prefs,alerts from nexus.profile where chat_id=$1',[id])
 const input=c?String(c.data||''):String(m?.text||'').trim()
 if(!owner)return !c&&/^\/start /.test(input)?api(req,q,env,fn):response({})
 const p=owner.prefs,cmd=!input.startsWith('/')?'':input==='/lang'?'language':input.split(/\s/)[0].slice(1)
 let lang=p.lang101||'ru'
 const L=(a,b)=>lang==='en'?b:a,h=html101
 const send=(text,rows=[])=>response({method:'sendMessage',chat_id:id,text,parse_mode:'HTML',allow_paid_broadcast:false,link_preview_options:{is_disabled:true},...(rows.length?{reply_markup:{inline_keyboard:rows}}:{})})
 const languages=[{text:'English',callback_data:'lang:en'},{text:'Русский',callback_data:'lang:ru'}]
 if(!c&&cmd&&cmd!=='stop'&&!/^\/(?:lang(?:uage)?\s+)?(?:en|ru)$/.test(input)&&p.menu101!=='v4:'+lang)await menu101(q,id,lang,env,fn)
 const studioURL='https://mini.example.invalid/'
 if(!c&&['first','digest','goal'].includes(cmd)){
  const k={first:'first211',digest:'alerts211',goal:'goal211'}[cmd],arg=input.split(/\s+/)[1]
  const val=cmd==='goal'?(/^[0-9]{1,7}$/.test(arg||'')?Number(arg):null):arg==='on'?true:arg==='off'?false:null
  if(val!==null){await q('update nexus.profile set prefs=jsonb_set(prefs,array[$1::text],$2::text::jsonb) where chat_id=$3',[k,JSON.stringify(val),id]);p[k]=val}
  if(cmd==='goal')return send(L('Цель за период журнала, USD','Goal for the log period, USD')+' · '+(p[k]||'—')+'\n/goal 2000 · /goal 0')
  return send('<b>'+captions101[cmd][+(lang==='en')]+'</b> · '+(p[k]?'ON':'OFF')+'\n'+(cmd==='first'?L('Приоритет небольшим задачам без снижения порога.','Small tasks first. Threshold unchanged.'):L('Одна сводка с 09 до 12 по Киеву вне тихих часов.','One digest between 09:00 and noon Kyiv time outside quiet hours.'))+'\n/'+cmd+' on · /'+cmd+' off')
 }
 if(!c&&input&&!input.startsWith('/')){
  const launch=[[{text:'Nexus Workspace',web_app:{url:studioURL+'workspace'}}]]
  if(/осталось|заработ|income|remaining|goal/i.test(input)){
   const v=studio211([],p)
   return send(L('Журнал за всё время · до налогов','All-time proposal log · before tax')+' $'+v.net.toFixed(2)+'\n'+(v.goal?L('Осталось','Remaining')+' $'+Math.max(0,v.goal-v.net).toFixed(2):'/goal 2000'))
  }
  if(!/заказ|ваканс|найди|покажи|проект|выгод|почему|job|project|find|show|match|why|leadflow|luma/i.test(input))return send(L('Я понимаю вопросы о заказах, портфолио и доходах. Например, «Покажи 5 заказов» или /mini.','I can filter listings by portfolio and budget or check earnings. Try “Find 5 jobs” or /mini.'))
  const d=studio211(await shortlist(q,owner,{},null),p)
  const max=input.match(/(?:до|under|up to|below)\s*\$?\s*(\d+)\b(?!\s*(?:дн|days?))/i)?.[1]
  const days=input.match(/(\d+|два|two)\s*(?:дн|days?)/i)?.[1]
  const key=portfolio111(p).items.find(x=>input.toLowerCase().includes(x.name.toLowerCase()))
  const count=Math.max(1,Math.min(5,+(input.match(/(?:найди|покажи|find|show)\s+(\d+)/i)?.[1]||3)))
  let jobs=d.jobs.filter(x=>(!max||x.signals.budget!=null&&x.signals.budget<=+max)&&(!days||x.max>0&&x.max<=(+days||2)*8)&&(!key||key.active&&x.writing.repo?.endsWith('/'+key.slug))&&(!/сегодня|today/i.test(input)||new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(Date.parse(x.published))===new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv'}).format(new Date())))
  if(/выгод|profit/i.test(input))jobs=jobs.filter(x=>x.rate&&x.rate.every(Number.isFinite)&&(x.signals.budget!=null||/\b(?:hours?|hourly|hrs?)\b/i.test(x.money))).sort((a,b)=>b.rate[0]-a.rate[0])
  jobs=jobs.slice(0,count)
  return send([L('В подборке','From shortlist')+' · '+jobs.length,...jobs.map((x,i)=>(i+1)+'. <b>'+h(x.title)+'</b> · '+x.points+'/100\n'+h(x.money||'—')+' · '+h((x.skills||[]).slice(0,4).join(', '))+(x.max?' · ≤ ~'+x.max+' h':'')+(x.region?' · '+L('проверить регион','check region'):'')+(/выгод|profit/i.test(input)&&x.rate?' · ~$'+x.rate[0].toFixed(2)+'/h '+L('по оценке','estimated'):'')+(/why|почему/i.test(input)?'\n'+L('Пригодность для ИИ','AI fit')+' · '+(x.signals.fit??'—')+' · '+L('Отклики','Bids')+' '+(x.signals.bids??'—'):'')),max?L('Только явно указанный бюджет за проект. Неясные суммы исключены.','Explicit fixed budgets only. Ambiguous amounts excluded.'):'',days?'1 '+L('день','day')+' ≈ 8 h':'',key&&!key.active?'/portfolio · '+L('нужно разрешение','approval required'):''].filter(Boolean).join('\n'),[...jobs.map((x,i)=>[{text:'↗ '+(i+1)+' · '+x.src,url:x.url}]),...launch])
 }
 const sw=(c?/^lang:(en|ru)$/:/^\/(?:lang(?:uage)?\s+)?(en|ru)$/).exec(input)
 const gen=c&&/^nx10:(demo|[a-f0-9]{24}):([a-z0-9]+)(?::(short|technical|watch|later|clear))?$/.exec(input)
 if(c&&(sw||gen||input==='refresh101'))await telegramCall101(fn,env,'answerCallbackQuery',{callback_query_id:c.id})
 if(sw)lang=await setLang101(q,id,sw[1],env,fn)
 if(sw||!c&&cmd==='language')return send(L('<b>Язык · Русский</b>','<b>Language · English</b>')+'\n'+L('Бот и оба приложения. Обновите уже открытые окна.','Bot and both apps. Refresh any open windows.'),[languages])
 if(!c&&['mini','workspace','start','help'].includes(cmd)){
 const url='https://mini.example.invalid/'
 return send('<b>Nexus 4.0</b>\n'+L('Выберите приложение. Отклики отправляете только вы.','Choose an app. Only you can submit proposals.'),[[{text:L('⚡ Быстрые заказы','⚡ Quick listings'),web_app:{url}}],[{text:'Nexus Workspace',web_app:{url:url+'workspace'}}],languages])
 }
 const control=c&&/^(allow|deny|page)111:(\d{1,16}):(\d{1,4})$/.exec(input)
 if(control||(c?input==='refresh101':['github','portfolio'].includes(cmd))){
 const force=input==='refresh101'||cmd==='github',recent=Date.now()-(p.gh11?.attempt||0)<60000
 let note=''
 if(control){
  await telegramCall101(fn,env,'answerCallbackQuery',{callback_query_id:c.id})
  if(control[1]!=='page'){
   const ok=await permission111(q,p,control[2],control[1]==='allow',id)
   note=ok?L('Изменение сохранено для новых откликов.','Updated for future drafts.'):L('Проект недоступен. Обновите GitHub.','Project unavailable. Refresh GitHub.')
  }
 }
 if(force&&!recent){
  const prev=p.gh11?.attempt
  await syncGit(q,p,fn,true)
  if(p.gh11?.attempt===prev)note=L('Не удалось подтвердить обновление.','Could not confirm refresh.')
 }
 const g=portfolio111(p),n=g.items.length,pages=Math.max(1,Math.ceil(n/6)),page=Math.min(pages-1,Number(control?.[3]||0))
 const items=g.items.slice(page*6,page*6+6),stamp=g.checked?new Date(g.checked).toISOString().slice(0,16).replace('T',' ')+' UTC':'—'
 const buttons=items.map(e=>[{text:(e.enabled?L('Отключить · ','Disable · '):L('Разрешить · ','Approve · '))+e.name.slice(0,42),callback_data:(e.enabled?'deny':'allow')+'111:'+e.id+':'+page}])
 if(pages>1)buttons.push([...(page?[{text:'←',callback_data:'page111:0:'+(page-1)}]:[]),...(page+1<pages?[{text:'→',callback_data:'page111:0:'+(page+1)}]:[])])
 buttons.push([{text:L('Обновить GitHub','Refresh GitHub'),callback_data:'refresh101'}])
 return send(['<b>GitHub · '+n+'</b> · '+L('Для откликов','For proposals')+' · '+g.items.filter(x=>x.active).length,
 L('Последняя проверка · ','Last successful check · ')+stamp,
 L('Новые / изменены / выбыли','Added / changed / removed')+' · '+[g.added.length,g.changed.length,g.removed.length].join(' / '),
 note,force&&recent?L('Между проверками нужна минута.','Wait one minute between refreshes.'):'',
 !g.fresh?L('Нет актуальных данных. Обновите GitHub.','No fresh data. Refresh GitHub.'):g.ok===false?L('Сбой проверки. Показан предыдущий список.','Refresh failed. Showing cached projects.'):'',
 ...items.map(e=>'\n'+(e.active?'✅ ':'○ ')+'<a href="https://github.com/spqr2024/'+e.slug+'">'+h(e.name)+'</a> '+(e.updated||'')+'\n'+h(e.tags.slice(0,6).join(' · ')||e.description.slice(0,100))),
 L('\nРазрешайте только свои работы, которые можно показывать клиентам.','\nApprove only work you can share with clients.')].filter(Boolean).join('\n'),buttons)
 }
 const demo={id:'freelancer',title:'Elementor Website Modernization',money:'£250 – £750 GBP',body:'Modernize existing WordPress website using Elementor'}
 const rating={skills:['Elementor','WordPress'],points:79,checkRegion:true,economic:economics(demo,p),brief23:{budget:false}}
 if(!c&&cmd==='preview')return response({method:'sendMessage',chat_id:id,...packet101(demo,rating,p,'demo')})
 if(gen||!c&&cmd==='draft'){
 let job=demo,r=rating
 if(!gen||gen[1]!=='demo'){
 const mid=c?.message.message_id??m?.reply_to_message?.message_id
 if(!Number.isSafeInteger(mid)||mid<1)return send(L('Ответьте командой /draft на уведомление о заказе.','Reply to a listing alert with /draft.'))
 const rows=await q(`select j.* from nexus.jobs j join nexus.allowed a on a.id=j.src and a.notify
 where j.expires>now() and j.checked>now()-interval '24 hours'
 and ($2::text is null or (left(j.cluster,24)=$2 and j.src=$3))
 and (exists(select 1 from nexus.outbox o where o.cluster=j.cluster and o.message_id=$1 and o.state='sent')
 or ($2::text is not null and exists(select 1 from nexus.profile where chat_id=$4 and (prefs->'shown15'->>j.cluster)::bigint>extract(epoch from now())*1000-86400000))) limit 2`,[mid,gen?.[1]||null,gen?.[2]||null,id])
 if(rows.length!==1)return send(L('Не удалось однозначно найти активный заказ. Откройте /review.','No unique active listing found. Try /review.'))
 const [j]=await shortlist(q,owner,{},null,rows)
 job=j.payload;r=j.rating
 }
 if(gen&&['watch','later','clear'].includes(gen[3])&&gen[1]!=='demo'){
  const ref=(await q("select cluster from nexus.jobs where left(cluster,24)=$1 and src=$2 and expires>now() limit 2",[gen[1],gen[2]]))
  if(ref.length!==1)return send('/review')
  const k=ref[0].cluster
  if(gen[3]==='clear')await q("update nexus.profile set prefs=prefs #- array['watch211',$1::text] where chat_id=$2",[k,id])
  else{
   const value={keep:gen[3]==='watch',title:job.title.slice(0,80),money:job.money,hash:await hash(job.body||'')}
   if(!p.watch211?.[k]&&Object.keys(p.watch211||{}).length>=12)return send(L('Лимит наблюдения · 12','Watch limit · 12'))
   await q("update nexus.profile set prefs=jsonb_set(prefs,'{watch211}',coalesce(prefs->'watch211','{}'::jsonb)||jsonb_build_object($1::text,$2::text::jsonb)) where chat_id=$3",[k,JSON.stringify(value),id])
  }
  return send(gen[3]==='clear'?L('Наблюдение снято','Watch removed'):L('Сохранено для утренней сводки.','Saved for the morning digest.')+(p.alerts211?'':'\n/digest on'))
 }
 const variants=writing211(job,r,p),draft=variants[gen?.[3]||'professional'],repo=variants.repo
 if(!draft)return send(L('Черновик недоступен. Проверьте правила заказа.','Draft unavailable. Check the listing rules.'))
 const buttons=[]
 if(draft.length<=256)buttons.push([{text:L('Копировать отклик','Copy proposal'),copy_text:{text:draft}}])
 if(repo)buttons.push([{text:L('Посмотреть проект','View project'),url:repo},{text:L('Копировать ссылку','Copy link'),copy_text:{text:repo}}])
 return send('<b>'+L('Черновик','Draft')+' · '+(draft.startsWith('Вітаю')?'UA':'EN')+'</b>\n'+h(job.title.slice(0,130))+'\n<pre>'+h(draft)+'</pre>\n'+L('Проверьте, принимает ли форма текст. Отправка вручную.','Check that the form accepts text. Submit manually.')+(repo?'\n'+L('Ссылку добавляйте только с разрешения площадки.','Only add the link if the platform allows it.'):'')+(gen?.[1]==='demo'?'\n🧪 Demo':''),buttons)
 }
 const res=await api(req,q,{...env,ui101:lang},fn)
 if(!res.ok)return res
 if(!c&&m.text==='/stop')return send(L('Уведомления выключены. Чат отвязан.','Alerts disabled. Chat unlinked.'))
 const obj=await res.json()
 if(!obj.text&&!c&&input.startsWith('/'))return send(L('Команда недоступна. Откройте /mini или проверьте /status.','Command unavailable. Try /mini or check /status.'))
 if(!obj.text||obj.parse_mode)return response(obj)
 const tr=s=>lang==='en'?english101(s):s.replace('Nexus RC8(1) · ','').replace('Отбор RC8(1)','Отбор')
 if(obj.method==='answerCallbackQuery')return response({...obj,text:tr(obj.text)})
 const heading=captions101[cmd]?.[+(lang==='en')]||'Nexus'
 const lines=obj.text.split('\n').map(s=>/^\d+\. /.test(s)?s:tr(s))
 obj.text='<b>'+h(heading)+'</b>\n\n'+lines.map(s=>{
 const i=s.indexOf(' · ')
 if(i<1||i>38||s.includes('/')&&s.startsWith('/'))return h(s)
 return '<b>'+h(s.slice(0,i))+'</b>'+h(s.slice(i))
 }).join('\n')
 obj.parse_mode='HTML'
 if(obj.reply_markup)for(const b of obj.reply_markup.inline_keyboard.flat())b.text=tr(b.text)
 if(cmd==='status')obj.reply_markup={inline_keyboard:[languages]}
 return response(obj)
}
const phrases101=`Карточка недоступна. Откройте|Listing unavailable. Try
Срок карточки истёк. Оценка не сохранена.|Listing expired. Rating not saved.
для проверки|to check
Оценки доступны в привязанном активном чате.|Enable alerts in your linked chat to rate listings.
Кнопка работает. Это пример, предпочтения не изменены.|Demo only. Your preferences have not changed.
Ответьте этой командой на сообщение с реальным заказом.|Reply to a real listing alert with this command.
Оценка доступна только для исходного уведомления о заказе.|Rate the original listing alert.
Заказ больше недоступен. Оценка не сохранена.|Listing unavailable. Rating not saved.
Подходит|Good fit
Уточнить|Check
Мимо|Skip
учту похожие заказы|similar listings will rank higher
снижу приоритет похожих|similar listings will rank lower
Отложено без изменения интересов|Set aside. Preferences unchanged
Оценка снята|Rating cleared
Страница от 1 до 100|Choose a page from 1 to 100
Нет активных избранных заказов. Нажмите «Подходит» на реальной карточке.|No active saved listings. Select Good fit on a real listing.
Избранное|Saved
следующая страница|next page
Порог 65–100 и два разных часа 0–23. Пример|Choose a threshold from 65 to 100 and two different hours from 0 to 23. Example
Настройки изменились. Проверьте|Settings changed. Check
Порог|Threshold
Тихие часы по Киеву|Quiet hours in Kyiv
Уведомления|Alerts
включены|on
пауза|paused
Изменить|Change
Цена в USD до налогов. Укажите часы, ставку USD/ч, комиссию %, расходы USD и резерв времени %. Пример —|Enter hours, hourly rate in USD, fee %, expenses in USD and time buffer %. Example
Минимум|Minimum
С резервом времени|With a time buffer of
Расчёт до налогов. Условия клиента проверьте отдельно.|Before tax. Confirm the terms with the client.
Комиссия|Fee
затраты|expenses
на проект|per project
цель|target
Налоги не учтены.|Before tax.
Расчёт до вычетов. Цель из профиля при наличии.|Before deductions. Uses your target if set.
Пример|Example
Задаёт общую модель для всех площадок. Комиссия в %, затраты в USD за проект, цель в USD за час. Это допущения, деньги не списываются.|Default for all platforms. Enter fee %, expenses per project in USD and target USD per hour. No charges.
сбросить|reset
Сценарий сохранён для всех площадок.|Default saved for all platforms.
подборка|matches
Площадка, комиссия в %, расходы в USD за проект, цель в USD/ч.|Platform, fee %, project expenses in USD, hourly target in USD.
вернуть общий сценарий|restore defaults
восстановлен общий сценарий|defaults restored
расчёт сохранён|estimate saved
расходы|expenses
Это ваш сценарий, платежей нет.|Estimate only. No charges.
пример|example
Журнал|Log
первая страница|first page
отклик отправлен вручную|submitted manually
заказ получен|won
отказ|lost
оплачено $300 за 12 ч|paid $300 for 12 hours
удалить запись|delete entry
Укажите свой короткий код без данных клиента. Один код на заказ.|Use a short code per listing without client information.
записи|entries
сводка|summary
Запись удалена.|Entry removed.
Сохранено|Saved
до налогов|before tax
Клиенту ничего не отправлено.|Nothing was sent to the client.
Запись изменилась или достигнут лимит 250. Проверьте|Entry changed or 250-entry limit reached. Check
Оценено заказов|Listings rated
первая цель|first goal
уточнить|check
мимо|skip
Всего|Total
Ранее|Earlier
Повторная оценка заменяет прежнюю. Пример не учитывается.|Rating again replaces the previous rating. Demo ratings are excluded.
оценить реальный заказ|rate a live listing
Уведомления приостановлены. Включите их в Nexus.|Alerts paused. Enable them in Nexus.
Свежих неоценённых заказов по фильтрам пока нет.|No new unrated matches yet.
мои оценки|my ratings
Список обновился. Повторите|Listings changed. Try
Отбор RC8(1) · порог|Threshold
Уникальных|Unique
повторов|duplicates
Рекомендации|Recommended
уточнить регион|check location
Ниже порога|Below threshold
с ограничениями|restricted
Частые причины (одна на заказ)|Top reasons (one per listing)
До учёта лимита и прошлых отправок.|Before daily limits and previous alerts.
оценить заказ|rate a listing
Nexus RC8(1) · последние 24 часа|Last 24 hours
Планировщик на связи|Scheduler online
Нет свежего запуска|No recent run
Проверить|Check
Все источники обновлены по расписанию|All sources updated on schedule
Свежих в текущей базе|Recent listings
Подтверждено Telegram|Confirmed by Telegram
ошибок или неизвестных исходов|failed or unconfirmed
Записей|Entries
В Nexus откройте «Мониторинг → Журнал Telegram» для переноса в CRM.|Import into CRM via Monitoring → Telegram log.
Активно / по фильтрам / уточнить регион|Active / matched / check location
пропущено при проверке|skipped during validation
Текущий срез записей, включая ранее показанные.|Includes listings already shown.
Ваши оценки|Ratings
Чаще подходят|Preferred
Чаще отклоняете|Often skipped
Влияние на похожие заказы ограничено ±5 баллами.|Similar listings can move up or down by up to 5 points.
Пока нет предпочтений. Оцените реальный заказ кнопкой или ответьте на него /yes или /no.|No preferences yet. Rate a listing or reply with /yes or /no.
Тестовые нажатия не учитываются.|Demo ratings are excluded.
Сумма за проект в USD, часы, комиссия в %, прочие расходы в USD. Последние два значения необязательны, по умолчанию 0. Налоги не учтены.|Enter project price in USD, hours, fee % and expenses in USD. The last two default to zero. Before tax.
Расчёт проекта|Project estimate
 за | for 
Прочие расходы|Other expenses
Остаток до налогов|Net before tax
За час|Per hour
Учтены только введённые суммы.|Based on your inputs only.
Записей пока нет. /work · как отметить ручной отклик|No entries yet. Use /work to log a manual submission.
Журнал ручных откликов · текущие статусы|Manual submissions · current status
Отклики / получены (включая оплаченные) / оплачены / отказы|Submitted / won (including paid) / paid / lost
поступило|received
Конверсия учитывает и ожидающие ответа заявки. Вычеты расчётные по сценарию при записи оплаты.|Conversion includes pending proposals. Deductions use the assumptions saved at payment.
опубликованы сегодня по Киеву|published today in Kyiv time
до трёх приоритетных заказов|up to three top matches
Могут включать уже отправленные. Число заявок конкурентов неизвестно.|May include earlier alerts. Competitor counts are unknown.
Открыть №|Open #
Источник|Source
проверьте регион|check location
Сейчас нет активных заказов, прошедших порог и фильтры.|No active listings meet your filters and threshold.
задержка|delayed
нет новых записей в ленте|no new listings
Нет подтверждённого навыка|No confirmed skills
Исключение профиля|Excluded by profile
Уточнить регион|Check location
Проверить сферу работы|Check field
Не разработка · проверьте роль|Non-development role
Только оценка стоимости без разработки|Estimate only
Проверить ограничения на автоматический захват или обход правил|Check automation restrictions
Проверить предоплату или бесплатное задание|Check deposit or unpaid work
Просят перейти во внешний чат|External contact requested
Проверить условия задания|Check task terms
Возможна оплата со стороны исполнителя|Possible upfront charge
Проверьте оплату тестового задания|Check payment for trial work
Запрос секретов или оплаты|Request for credentials or payment
Нужна проверка специализации · контент или математика|Check specialization · content or math
Нет совпадения с навыками|No matching skills
Вне направлений|Outside your interests
Проверить дату|Check listing date
Проверить формат|Check contract type
Ниже минимума|Below minimum
Побочное упоминание|Incidental skill mention
Смежная специализация|Related field
Проверить требуемый опыт|Check experience requirements
Проверить цену и период|Check rate and billing unit
Требуется присутствие на месте|On-site work required
Регион вне профиля|Location mismatch
Вы отклонили|Skipped
Вы отложили|Set aside
Основная задача — маркетинг|Marketing role
Ограничение на ИИ или автоматические отклики|AI or automated proposals restricted
проекта|project
/ч|/h
 ч| h`.split('\n').map(s=>s.split('|')).sort((a,b)=>b[0].length-a[0].length)
function english101(s){
 if(!/[а-яё]/i.test(s))return s
 for(const [from,to] of phrases101)s=s.replaceAll(from,to)
 return s
}

async function permission111(q,p,key,allow,chat=null){
 if(!/^\d{1,16}$/.test(key)||!portfolio111(p).items.some(r=>String(r.id)===key))return false
 const rows=await q(`update nexus.profile set prefs=jsonb_set(prefs,'{approvals111}',coalesce(prefs->'approvals111','{}'::jsonb)||jsonb_build_object($1::text,$2::boolean))
 where ($3::bigint is null or chat_id=$3) and prefs->>'github'='spqr2024' and prefs->'gh11'->'ids' @> jsonb_build_array($1::text::bigint)
 and (not $2::boolean or (prefs->'gh11'->>'checked')::bigint>extract(epoch from now())*1000-86400000)
 returning prefs`,[key,allow,chat])
 if(!rows.length)return false
 Object.assign(p,rows[0].prefs)
 return true
}
async function ghRoute111(q,p,action,chat){
 const match=/^gh(yes|no):(\d{1,16})$/.exec(action)
 if(match&&!await permission111(q,p,match[2],match[1]==='yes',chat))return response({},409)
 if(!match&&action!=='ghlist')return response({},400)
 return response(portfolio111(p))
}
