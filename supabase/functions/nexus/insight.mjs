// ECB units per EUR. No job data leaves Nexus for currency conversion.
export async function refreshFX(q,p,fetcher){
 const now=Date.now()
 if(now-(p.fx?.checked||0)<21600000)return
 try{
  const r=await fetcher('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',{redirect:'error',signal:AbortSignal.timeout(4000)})
  if(!r.ok)return
  const xml=await r.text(),date=xml.match(/time=['"](\d{4}-\d\d-\d\d)['"]/)?.[1]
  const rates={EUR:1}
  for(const [,code,num] of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g))
   if(+num>0&&+num<1e7)rates[code]=+num
  if(!rates.USD||!(Date.parse(date)<=now&&now-Date.parse(date)<7*86400000))return
  const fx={date,rates,checked:now}
  await q("update nexus.profile set prefs=jsonb_set(prefs,'{fx}',$1::text::jsonb)",[JSON.stringify(fx)])
  p.fx=fx
 }catch{}
}
export function price(raw,fx,now=Date.now()){
 const s=String(raw||'').toUpperCase().trim()
 const codes=[...new Set(s.match(/\b[A-Z]{3}\b/g)?.filter(x=>!['PER','HRS','DAY'].includes(x))||[])]
 const code=codes.length===1?codes[0]:!codes.length&&s.includes('₹')?'INR':!codes.length&&s.includes('€')?'EUR':''
 const period=/\b(HOURS?|HOURLY|HRS?)\b/.test(s)?'час':/\b(FIXED|PROJECT)\b/.test(s)?'проект':/\b(YEAR|MONTH|ANNUAL|WEEK|YEARLY|MONTHLY|WEEKLY|DAY|DAILY|ANNUALLY)\b/.test(s)?'зарплата':''
 const values=s.replace(/(\d),(?=\d{3}\b)/g,'$1').match(/\d+(?:\.\d+)?/g)?.map(Number)
 if(!values||values.length>2||!code||s.replace(/(\d),(?=\d{3}\b)/g,'$1').includes(',')||/\d\s*[KM]\b/.test(s))return {period}
 const factor=code==='USD'?1:now-Date.parse(fx?.date)<7*86400000&&now>=Date.parse(fx.date)?fx.rates.USD/fx.rates[code]:NaN
 if(!Number.isFinite(factor)||factor<=0)return {period}
 const low=values[0]*factor,high=values.at(-1)*factor
 if(low>high)return {period}
 const fmt=n=>Number(n.toFixed(2))
 return {low,high,period,conversion:code==='USD'?'':'≈ $'+fmt(low)+(low===high?'':'–'+fmt(high))+' · ЕЦБ '+fx.date+' · 1 USD ≈ '+Number((1/factor).toFixed(4))+' '+code}
}
export function insight(row,p){
 const j=row.payload,r=row.rating
 if(!p.interests||r.points<20)return row
 const t=(j.title+' '+j.body).toLowerCase(),cost=price(j.money,p.fx)
 const flags=[...r.flags], notes=[]
 const block=x=>{if(!flags.includes(x))flags.push(x)}
 const micro=scoped23(j)
 const software=micro||/сайт|лендінг|веб-додат|чат-бот|телеграм|telegram mini app|woocommerce|website|wordpress|shopify|webflow|landing page|api integration|web app|telegram bot|n8n|zapier|chatbot|frontend|full.stack|лендинг|автоматизац/.test(t)
 const unrelated=/copywriting|content writ|article writ|seo specialist|data entry|virtual assistant|lead generation|graphic designer|logo design/i.test(j.title)
 const complex=/reservation system|booking system|shopping website|online store|checkout|web application|multi.vendor|migration|marketplace|saas|payment gateway|full.stack|mobile app|e.commerce|real.time|long.term|ongoing|maintenance/.test(t)
 const small=/landing page|single.page|bug fix|fix a bug|one.page|лендинг/.test(t)
 const task=r.format==='Заказ'||r.format==='Контракт'
 const fit=task&&software&&!unrelated
 const minimum=cost.period==='час'?p.hourlyUSD:cost.period==='проект'?p.projectUSD:0
 if((p.hourlyUSD||p.projectUSD)&&['час','проект'].includes(cost.period)){
  for(const x of ['Проверить цену и период','Ниже минимума'])if(flags.includes(x))flags.splice(flags.indexOf(x),1)
  if(minimum&&cost.low==null)block('Проверить цену и период')
  else if(minimum&&cost.low<minimum)block('Ниже минимума')
 }
 if(task&&!cost.period)notes.push('Уточнить оплату за час или проект')
 if(j.money&&cost.low==null)notes.push('Нет надёжного пересчёта в USD')
 if(/\b(?:website testing and feedback|website tester|manual qa tester|product listing assistant|link building|paid ads manager|social media growth)\b/i.test(j.title))block('Не разработка · проверьте роль')
 if(/контент[- ]менеджер|наповненн[яію] (?:[а-яіїє-]+ ){0,2}сайт|наполнени[яею] (?:[а-яё-]+ ){0,2}сайт|\b(?:calculus|math tutor|data science skills|content manager|product upload specialist|wordpress content uploading)\b/i.test(j.title))block('Нужна проверка специализации · контент или математика')
 if(unrelated)block('Смежная специализация')
 if(/\b(?:do not|don't|don’t) (?:actually )?(?:want|need) (?:this|the|a) (?:website|site|app|project) (?:made|built|developed)|\b(?:quote|estimate) only[,. ]+(?:no (?:development|build|implementation)|for (?:a |my )?(?:theoretical|university|school))/.test(t))block('Только оценка стоимости без разработки')
 const lead=(j.title+' '+(j.body||'').slice(0,125)).toLowerCase()
 if(/\b(growth marketing manager|performance marketer|media buyer|social media manager|seo specialist)\b/.test(lead)&&!/(build|develop|redesign|create) (a |an |the )?(website|landing page|web app|dashboard)/.test(lead))block('Основная задача — маркетинг')
 if(/\b(block grabber|auto[- ]?grab|bypass (captcha|rate limits)|automatically (?:attempts to )?grab available)\b/.test(t))block('Проверить ограничения на автоматический захват или обход правил')
 const terms18=t.replace(/\b(?:no|without) (?:an? )?(?:unpaid|free) (?:trial|test|sample)\b/g,' ')
 if(/pay (?:a |the )?(?:deposit|registration fee|security fee)|buy gift cards?|send (?:me |us )?(?:money|crypto)|unpaid (?:trial|test)|free sample work|внесите залог|оплатить регистрацию/.test(terms18))block('Проверить предоплату или бесплатное задание')
 if(/contact (?:me |us )?(?:on|via) (?:telegram|whatsapp)|text me on whatsapp/.test(t))block('Просят перейти во внешний чат')
 if(['hunt','freelanceua','wpjobs','dou','djinni','realwork','rfj','remowork','creative','globaldev','postkilo'].includes(j.id)&&/оплатити реєстрацію|страхов[ийо]+ внесок|внести (залог|депозит)|бесплатное тестовое|безкоштовне тестове|збір (?:телефонів|емейлів)|сбор (?:телефонов|почт)/i.test(t))block('Проверить условия задания')
 const terms=t.normalize('NFKC').replace(/\s+/g,' ')
 const noAI=/\b(?:no (?:use of )?(?:ai|chatgpt)(?:[- ]generated)? (?:tools?|code|proposals?|bids?|allowed|permitted|content)|(?:do not|don't|don’t|must not|cannot) use (?:any )?(?:ai|chatgpt)|(?:use of )?ai (?:is )?(?:not allowed|prohibited|forbidden)|no chatgpt)\b|без (?:використання |использования )?(?:ші|ии)(?![а-яіїє])|(?:використання ші|использование ии) запрещено|використання ші заборонено/i.test(terms)
 if(noAI)block('Ограничение на ИИ или автоматические отклики')
 if(/(?:оплат[иі]ть?|сплатити|оплатити|внести|переказати) (?:гарантийный|гарантійний|вступний|вступительный|страховий|страховой) (?:взнос|внесок|плат[еі]ж)|(?:викупити|выкупить) товар|(?:pay|send) (?:an? )?(?:upfront|application|verification|training) fee|(?:buy|purchase) (?:a |the )?(?:starter kit|training pack)/i.test(terms))block('Возможна оплата со стороны исполнителя')
 if(/(?:написати|пишіть|напишіть|пишите|напишите|связь|зв’язок) (?:мені |мне )?(?:лише |только )?(?:в|у|через) (?:телеграм|telegram|whatsapp|вайбер|viber)/i.test(terms))block('Просят перейти во внешний чат')
 const title18=String(j.title||'').toLowerCase().replace(/[-–—]+/g,' ')
 if(/\b(?:seo growth manager|seo manager|email marketing specialist|remove (?:a |my )?(?:mugshot|article|photo) from)\b|(?:настроить|налаштувати|ведение|ведение кампании) (?:email|e mail) маркетинг/.test(title18))block('Основная задача вне разработки')
 const marketing18=/\b(?:drive|boost|increase|grow|generate|buy) (?:\w+ ){0,3}traffic\b|\b(?:backlink(?:s| building)?|guest posting|social media promotion|seo ranking|traffic acquisition)\b|накрутк|закупк[аи] (?:ссылок|трафика)|закупівл[яі] (?:посилань|трафіку)|увеличение посещаемости|збільшення відвідуваності/.test(title18)
 const build18=/\b(?:build|develop|create|implement|redesign|fix|integrate)\b.{0,50}\b(?:website|dashboard|plugin|api|app|tool|bot|landing page|tracker|automation)\b|(?:розроб|разработ|створ|созда).{0,40}(?:сайт|сервіс|бот|додат|плагин|плагін)/.test(title18)
 if((marketing18||/^(?:реклама (?:товар[іо]в|сайта|сайту|интернет|інтернет)|(?:налаштування|настройка|ведення|ведение) (?:контекстн|таргет|google ads)|просування товарів)/.test(title18))&&!build18)block('Основная задача — маркетинг')
 if(task&&/(?:\b(?:unpaid|free) (?:trial (?:task|project|assignment)|test (?:task|project|assignment)|sample website)\b|неоплачиваемое тестовое|неоплачуване тестове)/.test(terms18))block('Проверьте оплату тестового задания')
 if(task&&/(?:\b(?:applicants?|candidates?|freelancers?|developers?) (?:must be |only )?(?:based in|from) (?:the )?(?:india|usa?|united states|uk|united kingdom|canada|australia|eu) (?:only|exclusively)\b|\b(?:india|canada|usa?|uk|eu) based (?:developers?|applicants?|freelancers?) only\b)/.test(t))block('Регион вне профиля')
 const vote=p.votes?.[row.cluster]?.mark||''
 if(vote==='no')block('Вы отклонили')
 if(vote==='maybe')block('Вы отложили')
 let bias=0
 const current=topics(r.skills)
 for(const [ref,v] of Object.entries(p.votes||{}))if(ref!==row.cluster&&topics(v.skills).some(x=>current.includes(x)))bias+=v.mark==='yes'?1:v.mark==='no'?-1:0
 bias=Math.max(-5,Math.min(5,bias))
 let delta=(fit?3:0)+bias
 if(fit&&r.checkRegion&&['hunt','freelanceua','wpjobs'].includes(j.id)&&/woocommerce|wordpress|telegram mini app|телеграм[- ]?бот|telegram[- ]?бот|telegram bot|чат[- ]?бот|ленд[іи]нг|landing page|shopify|n8n/i.test(j.title)){
   delta+=2
   notes.push('Конкретная технология или тип разработки в заголовке · +2')
 }
 if(micro&&fit&&!complex&&r.skills.length&&(!flags.length||(r.checkRegion&&flags.length===1))&&!(cost.high!=null&&cost.high<(cost.period==='час'?10:50))){
   delta+=2
   notes.push('Точечное исправление в заголовке · +2 до ограничения')
 }
 if(bias)notes.push('По вашим оценкам '+(bias>0?'+':'')+bias)
 if(task&&cost.high!=null&&cost.period!=='зарплата'&&cost.high<(cost.period==='час'?10:cost.period==='проект'?50:35)){
  delta-=15
  notes.push('Низкая верхняя граница бюджета · −15')
 }
 if(task&&/\b(?:[3-9]|three|four|five|multiple|several)\s+(?:\w+\s+){0,3}(?:websites|stores|apps)\b/i.test(j.title)){
   delta-=12
   notes.push('Несколько продуктов · уточните бюджет за каждый · −12')
 }
 if(task&&complex&&cost.high!=null&&cost.high<=250&&['','проект'].includes(cost.period)){
   delta-=8
   notes.push('Большой объём при бюджете до $250 · уточните этапы и тип оплаты · −8')
 }
 if(task&&!cost.period&&((p.projectUSD||0)>0||(p.hourlyUSD||0)>0))block('Проверить цену и период')
 if(/\b(?:send|provide|share) (?:your |a )?(?:seed phrase|private key|password|otp)\b|\b(?:security deposit required|pay to apply)\b/i.test(t))block('Запрос секретов или оплаты')
 if(/\b(?:same format as|clone of|exact replica of|exact copy of|copy this website)\b/i.test(j.title)&&/what information should successful freelancers|more details:|exact replica/i.test(t)){
   delta-=9
   notes.push('Сайт по образцу · уточнить объём и права на материалы · −9')
 }
 const manual=r.checkRegion&&flags.length===1&&flags[0]==='Уточнить доступность из Украины'
 const example=task&&(!flags.length||manual)?selectExample(j,p):undefined
 if(example){
   const bonus=delta>=0&&r.points>=65?3:0
   delta+=bonus
   notes.push('Пример · '+example.name+' · '+example.label+(bonus?' · +3 до ограничения':''))
 }
 const points=Math.max(0,Math.min(manual?80:flags.length?64:100,r.points+delta))
 const offer=task&&(manual||!flags.length)?opportunity(j,cost,example,complex,small,fit,p):null
 const scenario=p.fees16?.[j.id]?{...p,costs14:p.fees16[j.id]}:p
 const economic=fit&&!noAI?economics(j,scenario,cost,complex,small):null
 if(economic&&scenario!==p)economic.line='Сценарий площадки · '+economic.line
 if(economic&&offer&&economic.adjust){
   offer.adjustment=Math.max(-8,Math.min(4,offer.adjustment+economic.adjust))
   offer.reason+=economic.adjust>0?' · ставка соответствует цели':' · ставка ниже цели'
 }
 if(offer&&economic?.tier==='Высокая'&&!cost.period){
   offer.adjustment=Math.max(-8,offer.adjustment-3)
   offer.reason+=' · сложный объём без подтверждённой единицы оплаты'
 }
 const brief23=offer&&fit?{
   small:micro&&economic?.max===4,
   focus:!!r.pieces&&r.pieces[0]===35,
   proof:!!example,
   budget:!!cost.low&&['час','проект'].includes(cost.period),
   region:!!r.eligible
 }:null
 if(brief23){
   const hits=['focus','proof','budget','region'].filter(k=>brief23[k]).length
   brief23.hits=hits
   const missing=[!brief23.focus&&'точная задача',!brief23.proof&&'пример работ',!brief23.budget&&'цена и период',!brief23.region&&'регион'].filter(Boolean)
   brief23.line='Готовность отклика · '+hits+'/4'+(missing.length?' · проверить — '+missing.join(', '):'')
   if(brief23.small)notes.unshift('Точечная задача · 1–4 ч только при одном локальном дефекте')
   if(economic?.max&&cost.period!=='час'&&cost.period!=='зарплата'&&!/единицу оплаты/.test(economic.line)){
     const {target=p.hourlyUSD,fee=0,expenses=0}=scenario.costs14||{}
     const low24=quote23(economic.min,target,fee,expenses,0)
     const quote=quote23(economic.max,target,fee,expenses,0)
     if(quote&&low24){
       brief23.price={min:low24[0],max:quote[0],hours:[economic.min,economic.max],target,fee,expenses,conditional:!cost.period}
       notes.unshift((cost.period?'Ориентир':'Если цена фиксированная')+' · $'+low24[0].toFixed(2)+'–$'+quote[0].toFixed(2)+' за '+economic.min+'–'+economic.max+' ч при $'+target+'/ч, '+fee+'% и $'+expenses+' расходов до налогов')
       if(cost.period==='проект'&&cost.high!=null&&cost.high<low24[0])notes.unshift('Бюджет ниже расчётного минимума')
     }
   }
 }
 const summary=[brief23?.line,economic?.effort,economic?.line,economic?.support,...(offer?[offer.reason,offer.ask]:[]),cost.conversion,...notes].filter(Boolean)
 row.rating={...r,version:15,brief23,noAI,economic,offer,example:example||null,points,flags,checkRegion:manual,review:!flags.length&&points>=(p.threshold??75),summary,vote}
 return row
}

export function topics(skills=[]){
 const tags=[...new Set((Array.isArray(skills)?skills:[]).map(s=>String(s).trim().toLowerCase().replace(/^websites$/,'website').replace(/^landing pages$|^лендинг$|^лендінг$/,'landing page').replace(/^front-end$/,'frontend').replace(/^телеграм-бот$/,'telegram bot').replace(/^chatbots$/,'chatbot')).filter(Boolean))]
 const exact=tags.filter(s=>!['website','web development','web developer','frontend','full stack','full-stack'].includes(s))
 return exact.length?exact:tags
}
export function taste(votes={}){
 const counts={yes:0,no:0,maybe:0}
 const byTag=new Map()
 for(const v of Object.values(votes||{})){
   if(!['yes','no','maybe'].includes(v.mark))continue
   counts[v.mark]++
   if(v.mark==='maybe')continue
   for(const tag of topics(v.skills))byTag.set(tag,(byTag.get(tag)||0)+(v.mark==='yes'?1:-1))
 }
 const top=sign=>[...byTag].filter(([,n])=>n*sign>0).sort((a,b)=>sign*(b[1]-a[1])).slice(0,4).map(([s])=>s).join(', ')||'—'
 return ['Ваши оценки · Nexus','Подходит · '+counts.yes+'   Уточнить · '+counts.maybe+'   Мимо · '+counts.no,
 'Чаще подходят · '+top(1),'Чаще отклоняете · '+top(-1),
 counts.yes+counts.no?'Влияние на похожие заказы ограничено ±5 баллами.':'Пока нет предпочтений. Оцените реальный заказ кнопкой или ответьте на него /yes или /no.',
 'Тестовые нажатия не учитываются.'].join('\n')
}

// Interactive scenario only. No values are stored in the profile.
export function rateScenario(text){
 const help='Пример · /rate 300 20 10 15\nСумма за проект в USD, часы, комиссия в %, прочие расходы в USD. Последние два значения необязательны, по умолчанию 0. Налоги не учтены.'
 const fields=text.trim().split(/\s+/).slice(1)
 if(fields.length<2||fields.length>4||fields.some(v=>!/^\d{1,8}([.,]\d{1,2})?$/.test(v)))return help
 const [gross,hours,fee=0,expenses=0]=fields.map(v=>Number(v.replace(',','.')))
 if(!hours||!gross||fee>100||hours>10000)return help
 const cents=v=>Math.round(v*100)
 const charge=Math.round(cents(gross)*cents(fee)/10000)
 const remaining=(cents(gross)-charge-cents(expenses))/100
 const usd=x=>(x<0?'−':'')+'$'+Math.abs(x).toFixed(2)
 return ['Расчёт проекта · '+usd(gross)+' за '+hours+' ч','Комиссия '+fee+'% · '+usd(charge/100),'Прочие расходы · '+usd(expenses),'Остаток до налогов · '+usd(remaining),'За час · '+usd(remaining/hours),'Учтены только введённые суммы.'].join('\n')
}

// Only manually reviewed public examples. Never send client data to GitHub.
export const examples=[
 {id:1304015397,slug:'SushiFlow-automation',name:'SushiFlow',label:'Google Sheets, Forms и Apps Script',
 signal:/\b(?:google (?:sheets?|apps script|forms?)|apps script|spreadsheet automation)\b/i,
 context:/\b(?:inventory|spreadsheet|stock|kiosks?|food production)\b/i,
 draft:'Hi! My SushiFlow example uses Google Forms and Apps Script for daily production planning. I would test one submission through to the final sheet, including duplicate handling. Which fields should drive the calculation?'},
 {id:1305923267,slug:'ai-client-intake-platform',name:'AI Client Intake',label:'заявки и квалификация лидов',
 signal:/\b(?:client intake|lead (?:capture|qualification|scoring|intake|routing|forms?)|qualify (?:new )?leads|conversational forms?|intake chatbot)\b/i,
 context:/\b(?:crm|chatbot|contact form|inquiry form|prospects?)\b/i,
 draft:'Hi! My AI Client Intake project shows how a conversation can qualify a lead. I would map one inquiry from the first question to the handoff, then test incomplete answers. What makes a lead ready for your team?'},
 {id:1504522549,slug:'AI-Drop-Bot',name:'AI Drop Bot',label:'Telegram, RSS и согласование публикаций',
 signal:/\b(?:telegram (?:channel|bot|publishing)|rss (?:feeds?|aggregator|to telegram)|content curation)\b|телеграм[- ]бот/i,
 context:/\b(?:telegram|rss|news aggregator|post scheduling)\b/i,
 draft:'Hi! My AI Drop Bot example turns feed items into Telegram drafts for review. I would start with one source, test duplicate handling and preview the result in a private chat. Which steps need your approval?'},
 {id:1512811994,slug:'forma-studio',name:'Forma Studio',label:'адаптивный сайт, портфолио и интерактивные страницы',
 signal:/\b(?:landing pages?|portfolio (?:site|website)|architecture (?:firm|studio|website)|interior design|interactive floor plan|bilingual website|figma to (?:react|next\.?js|html))\b|ленд[иі]нг/i,
 context:/\b(?:responsive|front[ -]?end|web design|website|next\.?js|react|figma|portfolio)\b/i,
 draft:'Hi! Forma Studio is my bilingual portfolio example with an interactive floor plan. I would prototype your main page on mobile first, then check navigation and layout on desktop. Which action should visitors take first?'}
]
const extra111=[
 {id:1516593738,slug:'leadflow',name:'LeadFlow',label:'n8n · CRM · lead routing',
 signal:/\b(?:lead routing|lead assignment|crm automation|crm integration|n8n|lead scoring|lead distribution|lead management)\b|распределение заявок/i,
 context:/\b(?:crm|leads?|automation|webhooks?|n8n)\b/i,
 draft:'Hi! LeadFlow shows how I route and score enquiries even when a CRM is offline. I’d test your workflow with a sample lead and a duplicate before rollout. What rules should determine the owner?'},
 {id:1517997560,slug:'luma-store',name:'Luma Store',label:'E-commerce · checkout · inventory',
 signal:/\b(?:e[ -]?commerce|online (?:shop|store)|shopping cart|guest checkout|furniture store|storefront|product catalog|inventory management)\b|интернет-магазин/i,
 context:/\b(?:checkout|store|catalog|cart|inventory|shopping|products?)\b/i,
 draft:'Hi! My Luma Store demo covers guest checkout and stock management. I’d test one product from selection to order confirmation, including an out-of-stock case. How do you track inventory today?'}
]
const known111=[...examples,...extra111]
const skills111=['TypeScript','JavaScript','Python','React','Next.js','Tailwind','Django','FastAPI','Node.js','PostgreSQL','Supabase','Docker','n8n','Telegram','CRM','webhook','e-commerce','checkout','inventory','automation','RSS','Google Sheets','Apps Script','Vue','Shopify','WordPress','Flutter','Laravel','Stripe','GraphQL','Rust','Kotlin','Swift','PHP','portfolio','dashboard','chatbot','landing page','lead routing']
const tokens111=s=>skills111.filter(t=>new RegExp('(?:^|[^a-z0-9])'+t.replaceAll('.','[.]')+'(?![a-z0-9])','i').test(s))
const fresh111=(p,now)=>p.github==='spqr2024'&&now>=p.gh11?.checked&&now-p.gh11.checked<86400000
function allowed111(p,id){
 return p.approvals111?.[id]??examples.some(x=>x.id===id)
}
export function portfolio111(p,now=Date.now()){
 const g=p.gh11||{},fresh=fresh111(p,now)
 const items=(g.repos||[]).map(r=>{
  const base=known111.find(x=>x.id===r.id)
  return {...r,slug:r.slug||base?.slug,name:base?.name||r.slug,enabled:allowed111(p,r.id),active:fresh&&allowed111(p,r.id),tags:r.tags||[],description:r.description||base?.label||''}
 }).filter(x=>x.slug)
 return {checked:g.checked,ok:g.ok,fresh,items,added:g.added||[],changed:g.changed||[],removed:g.removed||[]}
}
const cache111=new WeakMap()
export function catalog(p,now=Date.now()){
 const g=p.gh11
 if(!fresh111(p,now)||!Array.isArray(g.ids))return []
 const old=cache111.get(p)
 if(old?.g===g&&old.approvals===p.approvals111)return old.items
 const items=[]
 for(const id of g.ids){
  if(!allowed111(p,id))continue
  const base=known111.find(x=>x.id===id),r=g.repos?.find(x=>x.id===id)
  if(base)items.push(r?.slug&&r.slug!==base.slug?{...base,slug:r.slug}:base)
  else if(r?.tags?.length)items.push({id,name:r.slug,slug:r.slug,label:r.tags.join(', '),tags:r.tags,
   draft:'Hi! I’d start with one end-to-end workflow, agree on acceptance criteria and test the main failure cases before expanding the scope. Which workflow would you like to validate first?'})
 }
 cache111.set(p,{g,approvals:p.approvals111,items})
 return items
}
export async function syncGit(q,p,fetcher,manual=false){
 const g=p.gh11||{},now=Date.now()
 if(p.github!=='spqr2024'||now-(g.attempt||0)<(manual?60000:g.schema===111?21600000:60000))return
 const next={...g,schema:111,attempt:now,ok:false}
 const get=async(path,raw=false)=>{
  const res=await fetcher('https://api.github.com/'+path,{headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','User-Agent':'Nexus-Portfolio'},redirect:'error',signal:AbortSignal.timeout(3500)})
  if(raw&&res.status===404)return ''
  if(!res.ok)throw Error('github')
  if(!raw)return res.json()
  const reader=res.body.getReader(),dec=new TextDecoder()
  let text=''
  try{while(text.length<32000){const {done,value}=await reader.read();if(done)break;text+=dec.decode(value,{stream:true})}}finally{await reader.cancel()}
  return text.slice(0,32000)
 }
 try{
  const all=new Map()
  for(let page=1;page<=10;page++){
   const data=await get('users/spqr2024/repos?type=owner&per_page=100'+(page>1?'&page='+page:''))
   if(!Array.isArray(data))throw Error()
   for(const d of data)if(Number.isSafeInteger(d.id)&&/^[\w.-]{1,100}$/.test(d.name)&&!['.','..'].includes(d.name)&&d.owner?.id===202518089&&d.owner.login==='spqr2024'&&d.private===false&&!d.fork&&!d.archived&&!d.disabled)all.set(d.id,d)
   if(data.length<100)break
   if(page===10)throw Error()
  }
  const prev=new Map((g.repos||[]).map(x=>[x.id,x]))
  const repos=[...all.values()].map(d=>{
   const last=prev.get(d.id)
   const r={id:d.id,slug:d.name,updated:d.pushed_at?.slice(0,10),push:d.pushed_at,language:d.language,description:String(d.description||'').replace(/[\x00-\x1f]/g,' ').slice(0,180),topics:(d.topics||[]).slice(0,12)}
   if(last?.read&&last.push===r.push&&last.slug===r.slug){r.read=true;r.readTags=last.readTags}
   return r
  })
  const todo=repos.filter(r=>!r.read&&r.push).sort((a,b)=>(prev.get(a.id)?.tried||0)-(prev.get(b.id)?.tried||0)).slice(0,10)
  await Promise.all(todo.map(async r=>{
   try{r.readTags=tokens111(await get('repos/spqr2024/'+r.slug+'/readme',true));r.read=true}
   catch{r.tried=now;r.readTags=prev.get(r.id)?.readTags||[]}
  }))
  for(const r of repos)r.tags=[...new Set([r.language,...tokens111([r.slug,r.description,...r.topics].join(' ')),...(r.readTags||[])].filter(Boolean))].slice(0,14)
  const ids=repos.map(r=>r.id)
  next.added=ids.filter(id=>!g.ids?.includes(id))
  next.removed=(g.ids||[]).filter(id=>!all.has(id))
  next.changed=repos.filter(r=>prev.has(r.id)&&['slug','push','description','tags'].some(k=>JSON.stringify(prev.get(r.id)[k])!==JSON.stringify(r[k]))).map(r=>r.id)
  Object.assign(next,{ids,repos,checked:now,ok:true})
 }catch{ /* Keep last complete listing until its expiry. */ }
 try{
  const result=await q("update nexus.profile set prefs=jsonb_set(prefs,'{gh11}',$1::text::jsonb) where prefs->>'github'='spqr2024' and coalesce((prefs->'gh11'->>'attempt')::bigint,0)<$2::bigint returning id",[JSON.stringify(next),now])
  if(result?.count===0)return
  p.gh11=next
 }catch{ /* A read must not masquerade as a completed refresh. */ }
}
export function selectExample(j,p){
 const title=String(j.title||''),body=String(j.body||'').slice(0,1200)
 const all=title+' '+body
 if(/без посилань|без ссылок|no (?:external )?links|do not (?:send|include) links|no portfolio|no github|no examples/i.test(all))return
 const candidates=[]
 let skills
 for(const x of catalog(p)){
   if(x.tags){
     skills??=tokens111(all)
     const hits=x.tags.filter(t=>skills.includes(t))
     if(hits.length>=2&&hits.some(t=>title.toLowerCase().includes(t.toLowerCase())))candidates.push({x,score:Math.min(7,3+hits.length)})
     continue
   }
   if(x.id===1516593738&&/n8n|lead routing|lead assignment|crm automation|crm integration/i.test(title)&&/crm|lead|enquir/i.test(all)){candidates.push({x,score:10});continue}
   if(x.id===1516593738&&!/lead|crm|enquir/i.test(all))continue
   if(x.id===1517997560&&/shopify|woocommerce|magento|wordpress/i.test(title))continue
   if(x.slug==='ai-client-intake-platform'&&/\b(?:saas|dashboard|admin panel)\b/i.test(all)&&/\b(?:front[ -]?end|redesign|ui\/ux)\b/i.test(title)&&/\breact\b/i.test(all)&&/\btypescript\b/i.test(all)&&/\btailwind\b/i.test(all)){
     candidates.push({score:9,x:{...x,label:'SaaS · React, TypeScript, Tailwind',draft:'Hi! My AI Client Intake dashboard uses React, TypeScript and Tailwind. I would redesign one core screen against your existing API, then check mobile, loading and error states. Which workflow should we start with?'}})
     continue
   }
   const strong=x.signal.test(title), secondary=x.signal.test(body)
   if(x.slug==='forma-studio'&&/\b(shopify|woocommerce|wordpress|webflow|magento|wix|laravel|e-commerce|android|ios|seo|hosting|deployment)\b/i.test(title))continue
   if(x.slug==='AI-Drop-Bot'&&/mini app|dating|дейтинг|\b(?:payment|trading|crypto|casino)\b/i.test(title))continue
   const score=(strong?6:secondary?3:0)+(x.context.test(title)?2:0)+(x.context.test(body)?1:0)
   if(score>=4&&(strong||secondary))candidates.push({x,score})
 }
 candidates.sort((a,b)=>b.score-a.score)
 return candidates.length&&candidates[0].score!==candidates[1]?.score?candidates[0].x:undefined
}

// Separate ordering from the threshold. None of these signals overrides exclusions.
export function opportunity(j,cost,example,complex,small,fit,p,now=Date.now()){
 const brief=String(j.body||'').split(/\(Budget:/i)[0].toLowerCase()
 const title=String(j.title||'').toLowerCase()
 const t=title+' '+brief
 const age=(now-Date.parse(j.published))/3600000
 const perSite=/\bper (?:website|site|page)\b/.test(brief)
 const vague=brief.trim().length<65||/what information should successful freelancers|more details:/.test(brief)
 const broad=complex||/\b(?:erp|multi.tenant|multi.vendor|several websites|marketplace|real.time|mobile app)\b/.test(t)
 const spread=cost.low>0&&cost.high/cost.low>=5
 let adjustment=0
 const reasons=[]
 if(example){adjustment+=2;reasons.push('есть пример '+example.name)}
 if(age>=0&&age<=2){adjustment+=2;reasons.push('до 2 ч с публикации')}
 if(age>12){adjustment-=2;reasons.push('старше 12 ч')}
 if(vague){adjustment-=4;reasons.push('мало деталей')}
 if(perSite){adjustment-=2;reasons.push('оплата за единицу')}
 if(broad){adjustment-=3;reasons.push('нужны этапы')}
 if(!cost.low){adjustment-=2;reasons.push('нет сопоставимой цены')}
 else if(spread){adjustment-=2;reasons.push('широкий бюджет')}
 else if(cost.period==='проект'&&fit&&!broad&&!perSite&&!vague){
   const conservative=cost.low/(small?12:40)
   if(!p.costs14&&p.hourlyUSD>0&&conservative<p.hourlyUSD){adjustment-=4;reasons.push('ставка может быть ниже цели')}
   else {adjustment+=1;reasons.push('фиксированный бюджет')}
 }
 const ask=perSite?'Сколько страниц и правок включено в одну оплату?':
 /booking|reservations?/.test(t)?'Какая система ведёт доступные слоты и отмены?':
 /shopping website|woocommerce|online store/.test(t)?'Какие способы оплаты и доставки нужны на старте?':
 broad?'Какой один сценарий нужен для сдачи первого этапа?':
 vague?'Какие материалы и критерии приёмки уже есть?':
 !cost.period?'Оплата указана за час или за весь проект?':'Что должно пройти проверку перед сдачей?'
 const reason='Приоритет · '+(reasons.join(', ')||'по совпадению с профилем')
 return {adjustment:Math.max(-8,Math.min(4,adjustment)),reason,ask:'Уточнить · '+ask}
}

// Budget scenarios, not a prediction of the winning bid. Work includes review and QA.
export function economics(j,p={},cost=price(j.money,p.fx),complex=false,small=false){
 const text=(j.title+' '+(j.body||'')).toLowerCase()
 const sensitive=/checkout|payment|authenticat|oauth|personal data|персональн|плат[еі]ж|онлайн[- ]?оплат|прийом оплат|прием оплат|міграці|миграци|medical|dating|дейтинг/.test(text)
 const wide=complex||/marketplace|saas|mobile app|erp system|mini app|multi.tenant|інтернет-магазин|интернет-магазин/.test(text)
 const workflow=/n8n|telegram|телеграм|zapier|автоматизац|webhook/.test(text)
 const high=sensitive||wide||/full.stack|booking system|reservation system|marketplace|web application|long.term/.test(text)
 const micro=!high&&scoped23(j)
 const simple=micro||!high&&!workflow&&(small||/лендінг|landing page|single.page|bug fix/.test(text))
 const tier=high?'Высокая':simple?'Низкая':'Средняя'
 const support=high?'ИИ · прототип и тесты. Вручную проверьте архитектуру, права и данные':
   micro?'ИИ · воспроизвести сбой и подготовить регрессионный тест. Проверьте доступы и возможность отката':
   workflow?'ИИ · схема и тестовые события. Вручную проверьте доступы, повторы и сбои':
   simple?'ИИ · вёрстка и тесты. Вручную проверьте мобильный вид и формы':
   'ИИ · компоненты и тесты. Вручную проверьте интеграцию и приёмку'
 const [min,max]=high?[null,null]:micro?[1,4]:simple?[4,12]:[12,40]
 const result={tier,min,max,support,effort:'Сложность · '+tier+(high?' · оценивать по этапам':' · ориентир '+min+'–'+max+' ч'),line:'Доходность · уточните бюджет и валюту',adjust:0}
 if(cost.period==='зарплата'||/per (?:page|site|website|item)|за (?:сторінку|страницу|сайт)/i.test(text)){
   result.line='Доходность · уточните объём и единицу оплаты';return result
 }
 if(!cost.low||!cost.high||cost.high>1e8||/\b(?:from|up to|starting|minimum|maximum|plus)\b|\+/i.test(j.money))return result
 const {fee=0,expenses=0,target=p.hourlyUSD||0}=p.costs14||{}
 const usd=n=>(n<0?'−':'')+'$'+Math.abs(n).toFixed(2)
 const range=values=>[...new Set(values.map(usd))].join('–')
 const net=v=>(Math.round(v*100)-Math.round(Math.round(v*100)*fee/100)-Math.round(expenses*100))/100
 const hourly=cost.period==='час'
 const conditional=!cost.period
 const context=(conditional?'Если это цена за проект · ':'')+(p.costs14?'при '+fee+'% и '+usd(expenses)+' затрат до налогов':'до вычетов')
 if(hourly&&expenses){
   result.line='Ставка до вычетов · '+range([cost.low,cost.high])+'/ч · уточните оплачиваемые часы'
   return result
 }
 if(!hourly){
   result.net=[net(cost.low),net(cost.high)]
   result.line=context+' · '+range(result.net)
   if(high){result.line+=' · нужны часы по этапам';return result}
 }
 const rates=hourly?[net(cost.low),net(cost.high)]:[net(cost.low)/min,net(cost.low)/max,net(cost.high)/min,net(cost.high)/max]
 result.rate=[Math.min(...rates),Math.max(...rates)]
 result.line=(hourly?context:result.line)+' · '+range(result.rate)+'/ч'
 if(target>0){
   const verdict=result.rate[1]<target?-1:result.rate[0]>=target?1:0
   result.line+=' · '+(verdict<0?'ниже':verdict>0?'не ниже':'может быть ниже')+' цели '+usd(target)+'/ч'
   if(!hourly){
     result.surplus=[result.net[0]-target*max,result.net[1]-target*min].map(n=>Math.round(n*100)/100)
     result.line+=' · сверх стоимости времени по цели '+range(result.surplus)
   }
   if(!conditional)result.adjust=2*verdict
 }
 return result
}

export function quote23(hours,target,fee,expenses,reserve){
 const nums=[hours,target,fee,expenses,reserve].map(x=>String(x).trim().replace(',','.'))
 if(nums.some(x=>!/^\d{1,6}(?:\.\d{1,2})?$/.test(x)))return null
 const [h,t,f,e,b]=nums.map(x=>BigInt(Math.round(Number(x)*100)))
 if(!h||!t||h>1000000n||t>1000000n||f>=10000n||b>10000n)return null
 const div=10000n*(10000n-f)
 const price=r=>Number((100n*h*t*(10000n+r)+e*100000000n+div-1n)/div)/100
 return [price(0n),price(b)]
}

export function scoped23(j){
 const title=String(j.title||'').toLowerCase(),all=title+' '+String(j.body||'').toLowerCase()
 if(/migration|redesign|rebuild|malware|full.stack|checkout|payment|authentication|ongoing|multiple sites|multi.vendor|marketplace|entire site|booking|перенос|міграці|миграци|платеж|редизайн|взлом|злому|оплат[аи]|під ключ/.test(all))return false
 return /(?:fix|repair|adjust|debug|correct|resolve|update|виправ|поправ|исправ|правки|полагод|налаштува|настроить)/.test(title)&&/\b(?:ssl|css|contact form|wpforms|webhook|responsive layout|elementor|header|footer|broken link|button|menu|mobile layout)\b|форм[ауиы]|кнопк|верстк|вёрстк|мобільн.{0,12}меню/.test(title)
}

// RC12: distinguish measured data from review cues. Missing fields remain null.
export function signals211(j,r,p={},now=Date.now()){
 const s=[j.title,j.body].join(' '),e=r.economic||{},v=j.clientStats||{}
 const number=(x,max=1e8)=>Number.isFinite(x)&&x>=0&&x<=max?x:null
 const bids=number(j.bidCount),paid=number(v.paidProjects),stars=number(v.rating,5),complete=number(v.completionPercent,100)
 const verified=typeof v.paymentVerified==='boolean'?v.paymentVerified:null
 const risk=[]
 if(/pay to apply|security deposit required|send (?:your )?(?:password|otp|seed phrase|private key)|взнос для участия/i.test(s))risk.push('deposit')
 if(/unpaid (?:trial|test)|free test task|бесплатн\S* тестов/i.test(s))risk.push('trial')
 if(/contact me (?:on|via) (?:telegram|whatsapp)|пишите в телеграм/i.test(s))risk.push('outside')
 if(stars!==null&&stars<3||complete!==null&&complete<50)risk.push('history')
 const age=(now-Date.parse(j.published))/36e5
 const junior=!/senior|expert only|minimum \d+ years|\d+\+ years|enterprise|архитектор/i.test(s)
 const small=e.max>0&&e.max<=16
 const easy=small&&junior&&!risk.length&&!r.noAI&&!!r.skills?.length
 const value=price(j.money,p.fx,now)
 const budget=Number.isFinite(value.high)&&value.period==='проект'&&!/\b(?:from|up to|starting|minimum|maximum|plus)\b|\+/i.test(j.money)?Math.round(value.high*100)/100:null
 const fit=r.noAI||risk.length?null:Math.max(0,Math.min(100,40+(r.skills?.length?15:0)+(small?20:0)+(r.example?10:0)+(junior?5:0)-(e.tier==='Высокая'?20:0)-(r.checkRegion?5:0)))
 return {bids,stars,paid,complete,verified,risk,junior,small,easy,budget,fit,age:age>=0?Math.floor(age):null,
 boost:easy?8+(age>=0&&age<3?3:0)+(bids!==null&&bids<=5?2:0):risk.length?-12:0}
}
