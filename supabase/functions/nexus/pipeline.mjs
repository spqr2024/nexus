import {signals211,selectExample,insight,refreshFX,syncGit,catalog} from './insight.mjs'
import {feeds,readFeed} from './feeds.mjs'
import {cluster,hash,score,personalize,quiet,message,enrich} from './rank.mjs'
export async function collect(q,env,fetcher=fetch){
  const [s]=await q(`update nexus.sources set lease=gen_random_uuid(),until_at=now()+interval '120 seconds'
    where id=(select id from nexus.allowed where due<=now() and (until_at is null or until_at<now())
    order by (id='freelancer') desc,due,id limit 1 for update skip locked) returning *`)
  if(!s)return false
  const interval=Math.max(s.minutes,feeds[s.id][2])
  let phase="fetch"
  try{
    const {rows,invalid,truncated}=await readFeed(s.id,env.STARTUP_KEY,fetcher,s.prev)
    phase="normalize"
    const items=await Promise.all(rows.map(async ({channel24,...j})=>({...j,cluster:await cluster(j),...(channel24?{channel24}:{})})))
    const gap=s.prev.length>0&&items.length>0&&!items.some(j=>(s.id!=='freelancer'||!j.channel24)&&s.prev.includes(j.key))
    const status=[!items.length?'empty':'',gap?'gap':'',invalid?'invalid:'+invalid:'',truncated?'partial':''].filter(Boolean).join(' ')||'ok'
    // Only the active lease may publish this snapshot. A single statement commits both changes.
    phase="write"
    await q(`with batch as (select elem as item from jsonb_array_elements($1::text::jsonb) elem),
      owner as (update nexus.sources set success=now(),failures=0,lease=null,until_at=null,
        prev=array(select item->>'key' from batch where $4<>'freelancer' or not (item ? 'channel24')),seen=(select count(*) from batch),status=$2,
        due=now()+$3::int*interval '1 minute'
        where id=$4 and lease=$5 and until_at>now() and id in(select id from nexus.allowed)
        returning id,retention_hours)
      insert into nexus.jobs(src,key,cluster,payload,silent,expires)
      select distinct on (item->>'key') id,item->>'key',item->>'cluster',item-'cluster',$6,
        least((item->>'expires')::timestamptz,now()+retention_hours*interval '1 hour')
        from owner cross join batch
      on conflict(src,key) do update set checked=now(),expires=excluded.expires,
        payload=excluded.payload,ai=case when excluded.payload=nexus.jobs.payload then nexus.jobs.ai end`,
      [JSON.stringify(items),status,interval,s.id,s.lease,!s.success])
  }catch(e){
    const reason=/^(http\d+|xml|schema|key|empty|html|size)$/.test(e.message)?e.message:phase+':'+(/^[0-9A-Z]{5}$/.test(e.code||'')?e.code:({SyntaxError:'json',TimeoutError:'timeout',TypeError:'type'})[e.name]||'other')
    await q(`update nexus.sources set failures=failures+1,lease=null,until_at=null,status=$1,
      enabled=enabled and $1 not in ('http401','http403','key'),
      due=now()+$2::integer*interval '1 second' where id=$3 and lease=$4`,
      [reason,Math.max(interval*60,Math.min(86400,60*2**Math.min(10,s.failures)),e.retry||0),s.id,s.lease])
  }
  return true
}
const active=`from nexus.jobs j join nexus.allowed s on j.src=s.id
 where j.expires>now() and j.first_at>now()-interval '14 days'`
export async function savedJobs(q,prefs){
  const votes=prefs.votes||{}
  const keys=Object.keys(votes).filter(k=>/^[a-f0-9]{64}$/.test(k)&&votes[k]?.mark==='yes').slice(0,500)
  if(!keys.length)return []
  const rows=await q(`select distinct on(j.cluster) j.*,s.notify,s.external_ai from nexus.jobs j join nexus.allowed s on j.src=s.id
    where j.expires>now() and j.cluster in(select jsonb_array_elements_text($1::text::jsonb))
    order by j.cluster,j.checked desc,j.key`,[JSON.stringify(keys)])
  return rows.sort((a,b)=>String(votes[b.cluster]?.at).localeCompare(String(votes[a.cluster]?.at))||a.cluster.localeCompare(b.cluster))
}
export async function shortlist(q,profile,env,fetcher=fetch,selection=null){
  const p=profile.prefs
  const jobs=selection??await q(`select j.*,s.notify,s.external_ai from (
      select z.*,row_number() over(partition by src order by first_at desc,key) slot81
      from nexus.jobs z where expires>now() and checked>now()-interval '24 hours'
    ) j join nexus.allowed s on j.src=s.id
    order by (slot81<=60) desc,(j.rating is null) desc,j.first_at desc,j.src,j.key limit 2600`)
  const profileTags={'LeadFlow':['lead routing','crm automation','n8n'],'Luma Store':['guest checkout','e-commerce','online store'],'SushiFlow':['google sheets','apps script','spreadsheet automation'],'AI Drop Bot':['rss aggregator','telegram publishing'],'AI Client Intake':['client intake','lead qualification','lead scoring'],'Forma Studio':['portfolio website','interactive floor plan']}
  const extended=p.interests?.length?{...p,interests:[...new Set([...p.interests,...catalog(p).flatMap(x=>profileTags[x.name]||[])])]}:p
  const rows=jobs.map(j=>({...j,savedRating:j.rating,rating:p.interests?personalize(j.payload,extended):score(j.payload,p)}))
    .map(j=>insight(j,p)).map(j=>{j.signals=signals211(j.payload,j.rating,p);j.firstBoost=p.first211?j.signals.boost:0;return j})
    .sort((a,b)=>b.rating.points-a.rating.points||a.rating.flags.length-b.rating.flags.length||Date.parse(b.payload.published)-Date.parse(a.payload.published))
  const {work16,fees16,fx,votes,shown15,gh11,first211,alerts211,watch211,digest211,goal211,approvals111,demoClick9,tgCheck9,lang101,menu101,...stable}=p
  const rev=await hash(JSON.stringify(stable))
  let runs=0
  for(const j of rows){
    if(j.rating.noAI||!profile.ai||!j.external_ai||j.ai?.rev!==rev)j.ai=null
    if(j.rating.noAI||j.ai||!profile.ai||!j.external_ai||!env.CF_TOKEN||!env.CF_ACCOUNT||j.rating.points<65||runs>=2)continue
    const reserve=await q(`insert into nexus.budget values ((now() at time zone 'UTC')::date,25)
     on conflict(day) do update set reserved=nexus.budget.reserved+25
     where nexus.budget.reserved+25<=least(7000,290*(1+extract(hour from now() at time zone 'UTC'))) returning reserved`)
    if(!reserve.length)break
    runs++
    try{j.ai={...await enrich(j.payload,p,env,fetcher),rev}}catch{j.ai=null}
    if(j.ai)await q('update nexus.jobs set ai=$1 where src=$2 and key=$3 and payload=$4::jsonb',
      [JSON.stringify(j.ai),j.src,j.key,JSON.stringify(j.payload)])
  }
  return rows.sort((a,b)=>priorityOrder(a,b)||
    (b.ai?.similarity??-1)-(a.ai?.similarity??-1))
}
export function notification(job,rating){
  if(job.id==='board')return {text:'Get on Board · новое совпадение по фильтрам Nexus. Условия смотрите в оригинале.'}
  if(job.id!=='startup'){
    const lines=[rating.checkRegion?'🔎 На проверку · доступность из Украины не указана':'✅ По фильтрам Nexus',message(job,rating),...(rating.summary||[]),rating.aiScope,rating.question]
    return {text:lines.filter(Boolean).join('\n').slice(0,1800)}
  }
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  return {parse_mode:'HTML',text:'<a href="https://startup.jobs/">Startup Jobs</a> · '+rating.points+'/100\n<a href="'+esc(job.url)+'">'+esc(job.title)+'</a>\n'+esc(job.region)}
}
export function proposal(job){
  if(['hunt','freelanceua','dou','djinni'].includes(job.id)&&/[а-яіїєґ]/i.test(job.title)){
    if(/woocommerce|магазин/i.test(job.title)&&/каталог|категор/i.test(job.title))return 'Вітаю! Почну з однієї категорії та узгоджу вигляд карток товару, фільтрів і навігації. Перевірю їх на мобільному та десктопі. Чи є макет і тестова копія магазину?'
    if(/mini app/i.test(job.title))return 'Вітаю! Пропоную погодити один сценарій у Telegram Mini App, зробити прототип і перевірити його на різних пристроях. Що саме має працювати в першій версії?'
    if(/telegram|бот|месендж|мессендж/i.test(job.title))return 'Вітаю! Пропоную спочатку зібрати один сценарій від першого повідомлення до результату й перевірити повторні запити та помилки. Яку дію користувач має виконати в першій версії?'
    if(/магазин|woocommerce/i.test(job.title))return 'Вітаю! Почну з перевірки шляху від каталогу до замовлення на мобільному. Узгодимо тестову категорію, після чого можна буде оцінити решту. Які фільтри та варіанти товарів потрібні?'
    return 'Вітаю! Пропоную узгодити обсяг першого етапу й показати робочий прототип основного сценарію для перевірки. Які матеріали вже готові та за якими критеріями ви прийматимете результат?'
  }
  const t=(job.title||'').toLowerCase()
  const brief=String(job.body||'').toLowerCase()
  if(/restaurant|lounge|table reservation/.test(t)&&/booking|reserv/.test(t+' '+brief))
    return 'Hi! I would prototype a mobile table booking from party size to confirmation, then test cancellations and double bookings. Do you already manage availability in a reservation system or should the site handle it?'
  if(/wix/.test(t)&&/per website|per site/.test(brief))
    return 'Hi! I would build one responsive Wix template first and test the contact flow on mobile. Before quoting per site, could you confirm how many unique page layouts and revision rounds the fee covers?'
  if(/consultancy|consulting/.test(t)&&/web app/.test(t))
    return 'Hi! I would separate public service pages from private client workflows and prototype one inquiry from start to handoff. Does the first release need a secure client area, or just a service catalog and contact form?'
  if(/same format as|exact replica|clone of/.test(t))
    return 'Hi! I would map the reference into a list of features and design an original layout using your own assets. Which pages are essential and what content can you provide?'
  if(/n8n|workflow automation/.test(t)&&/sheets|spreadsheet/.test(t+' '+brief))
    return 'Hi! I would trace one record through n8n into a test sheet, then check retry handling and duplicate rows. What triggers the workflow and which field should identify each record?'
  // Use only fixed phrases. Never echo untrusted feed text into the draft.
  if(/deploy|hosting|domain setup/.test(t)&&/website|server|dns/.test(t+' '+brief))
    return 'Hi! I would check the hosting setup and current DNS, plan a rollback, then verify HTTPS and redirects after deployment. Which hosting provider and framework are you using?'
  if(/website|web app|webflow|wordpress/.test(t)&&/figma/.test(t+' '+brief))
    return 'Hi! I would compare the Figma layouts across breakpoints, build one responsive section for review, then check spacing and interactions on mobile. Are mobile designs and component states included?'
  if(/woocommerce/.test(t+' '+brief))
    return 'Hi! I would map the WooCommerce purchase flow, then test checkout, order emails and mobile layouts. Which payment and shipping methods need to work at launch?'
  if(/shopify/.test(t)&&/maintenance|bug fix|repair/.test(t+' '+brief))
    return 'Hi! I would reproduce the issue on a theme copy, isolate the change and test the cart before publishing. Which device and steps trigger the problem?'
  if(/telegram/.test(t)&&/crm|n8n/.test(t+' '+brief))
    return 'Hi! I would map one Telegram request into your workflow, then test retries and duplicate messages. Which fields are required and where should the request be saved?'
  if(/landing|website|webflow|wordpress/.test(t)&&/booking|appointments?|calendar/.test(t+' '+brief))
    return 'Hi! I would start with one complete booking, from choosing a time to receiving confirmation. I would also test double bookings and mobile layouts. Which calendar should the site sync with?'
  if(/landing|website|webflow/.test(t)&&/lead form|contact form|crm/.test(t+' '+brief))
    return 'Hi! I would trace a test lead from the mobile form to your inbox or CRM, then check validation and duplicate submissions. Where should new leads go, and which fields do you need?'
  if(/shopping website|online store|e-commerce|ecommerce/.test(t))
    return 'Hi! I would start with a small product catalog and one complete test purchase, checking the mobile cart and confirmation flow. Which platform, payment methods and shipping regions do you need?'
  if(/web app/.test(t)&&/dashboard|portal|roles|reports/.test(brief))
    return 'Hi! I would outline the user roles, then build one working flow from data entry to a dashboard for review. Which role and workflow are essential for the first release?'
  const rules=[
   [/shopify/, 'review the theme and test the cart on mobile','Which theme and apps are already in use?'],
   [/wordpress|woocommerce/, 'map the pages, build a responsive WordPress layout and check forms on mobile','Do you have a theme and content ready?'],
   [/telegram|chatbot/, 'map the bot conversation and test error handling','Which user action should the first flow support?'],
   [/n8n|automation|zapier|integration/, 'map the trigger, field mapping and retry rules, then test duplicate events','Which systems should be connected?'],
   [/mobile app|android|ios app/, 'prototype the main mobile flow before implementation','Which platform and features are essential for the first release?'],
   [/landing|web|design|frontend/, 'outline the page structure, then test the key flow on mobile and desktop','Which pages and integrations are essential for launch?']
  ]
  const [,plan,question]=rules.find(([pattern])=>pattern.test(t))||[null,'agree on acceptance criteria and deliver a small working milestone for review','What should the first milestone demonstrate?']
  return 'Hi! I would start by confirming the scope, then '+plan+'. '+question
}
function hideLinks(job){
 return ['hunt','freelanceua'].includes(job.id)||/no (?:external )?(?:links|portfolio|github|examples)|do not (?:send|include|share) (?:any )?(?:links|examples|portfolio)|без (?:посилань|ссылок)/i.test(job.title+' '+(job.body||''))
}
export function draftFor(job,rating){
 if(rating?.noAI)return ""
 const title=(job.title||'').toLowerCase(),t=title+' '+String(job.body||'').toLowerCase()
 const ua=['hunt','freelanceua','dou','djinni'].includes(job.id)&&/[а-яіїєґ]/i.test(title)
 const sample=hideLinks(job)&&!['hunt','freelanceua'].includes(job.id)?null:rating.example
 if(ua){
   if(/mini app/.test(title))return proposal(job)
   if(/telegram|телеграм|бот/.test(title)&&/rss|новин|новост|канал/.test(t))return 'Вітаю! Як у моєму AI Drop Bot, я почав би з одного джерела та чернетки в Telegram. Перевірю дублікати й збої публікації. Хто погоджуватиме дописи?'.replace('Як у моєму AI Drop Bot, я почав би',sample?.slug==='AI-Drop-Bot'?'Як у моєму AI Drop Bot, я почав би':'Почну')
   if(/ленд[іи]нг|landing/.test(title)&&/figma|фігм|фигм/.test(t))return 'Вітаю! Почну з мобільної версії першого екрана у Figma. Після погодження перенесу решту блоків і перевірю форму заявки. Чи є окремі макети для мобільних пристроїв?'
   if(/автоматизац|n8n/.test(title)&&/bas\b|бас\b|1с|1c\b/.test(t))return 'Вітаю! Спочатку розберу одну операцію в поточній системі та порівняю її з тестовим сценарієм автоматизації. Який процес забирає найбільше часу та які дані можна використати для тесту?'
   if(/таблиц|sheets/.test(title))return 'Вітаю! Спершу проведу один запис від введення даних до підсумку в таблиці й перевірю повторні та неповні рядки. Які поля визначають унікальність запису?'
   return proposal(job)
 }
 const cases=[
 [/job (?:listing|board)|vacancy portal/.test(title),'I would map employer and applicant roles, then test posting, filtering and a complete application with sample data.','Should new listings require approval?'],
 [/showcase|catalog/.test(title)&&/furniture|products?/.test(t),'I would prototype a mobile collection page with product dimensions and images, then test an enquiry tied to one item.','Do you have a product feed or a spreadsheet?'],
 [/cms/.test(title)&&/educat|course|lesson/.test(t),'I would prototype one lesson with separate editor and reader permissions, then test publishing and restricted access.','Who approves material before publication?'],
 [/festival|event website/.test(title),'I would start with the mobile programme and ticket flow, then check dates, stage filters and last-minute schedule updates.','Which ticket provider do you use?'],
 [/investor/.test(title)&&/website/.test(title),'I would outline the investment story and milestones, then prototype the mobile page and test the contact flow.','Which documents should be public?'],
 [/shopify/.test(title)&&/warning|certificate/.test(title),'I would reproduce the warning, check the domain and HTTPS settings, and retest the storefront and checkout.','What exact warning do visitors see?'],
 [/shopify/.test(title)&&/collectible|stamp store/.test(title),'I would prototype a collection with filters for date, origin and condition, then test inventory updates for unique items.','How is the collection catalogued today?'],
 [/social media/.test(title)&&/website/.test(title),'I would outline one service page and a matching social post, then test the path from the post to an enquiry.','Which service should the first campaign focus on?'],
 [/webinar/.test(title)&&/bold/.test(title),'I would prototype the headline and registration block on mobile, then check contrast, loading speed and the confirmation step.','Is the signup form embedded or hosted separately?'],

 [/webinar/.test(title)&&/landing/.test(title),'I would lead with the webinar outcome, date and time zone, then test the registration form and confirmation flow on mobile.','Which webinar platform should receive registrations?'],
 [/elementor/.test(title)&&/staging|finish/.test(title),'I would review the existing staging pages, list unfinished sections, then test breakpoints and forms before launch.','Which pages still need work, and should staging stay separate until sign-off?'],
 [/dental/.test(title)&&/website/.test(title),'I would structure services and prices for quick mobile browsing, then test the appointment request flow.','Should visitors request a callback or book a live time slot?'],
 [/wordpress/.test(title)&&/newspaper theme/.test(t),'I would map the homepage sections to your Newspaper theme, then check article cards and loading speed on mobile.','Which sections need editorial control?'],
 [/shopify/.test(title)&&/maintenance/.test(title),'I would review the theme and apps, test a small change on a duplicate theme and check cart behavior before release.','Which recurring issues should be handled first?'],
 [/speaker/.test(title)&&/website/.test(title),'I would put speaking topics, an example talk and the booking request on a mobile-first page, then test the enquiry flow.','Do you already have footage and a speaker profile?'],

 [/ssl/.test(title)&&/fix|renew|repair/.test(title),'I would check the certificate chain, hostname coverage and redirect rules before changing anything, then retest HTTPS and renewal.','Which domain shows the warning?'],
 [/elementor|css/.test(title)&&/fix|repair|mobile/.test(title),'I would reproduce the layout issue at the affected screen width, isolate the conflicting rule and test the patch on desktop and mobile.','Can you share the page and the affected device?'],
 [/contact form|wpforms/.test(title),'I would test one submission from validation to email delivery, then check error handling and duplicate submissions.','Is the form failing to submit or is the email missing?'],
 [/shopify/.test(title)&&/cushion|pillow/.test(title),'I would start with one cushion, map fabric and size to inventory, and check that the image and price change together on mobile.','Are covers and inserts sold separately?'],
 [/shopify/.test(title)&&/custom gift|personalized gift/.test(title),'I would prototype a gift page with a personalization preview and check that the exact text reaches the order and packing slip.','Do customers need to upload artwork too?'],
 [/woo.?commerce|wprently/.test(title)&&/rental|hire/.test(title),'I would test one rental item across overlapping dates, pickup and return, then verify stock after a cancellation.','Do you need a turnaround buffer between bookings?'],
 [/n8n/.test(title)&&/agents?/.test(title),'I would trace a sample request through each agent in n8n, define the handoff format and test retries without duplicate actions.','Which actions require human approval?'],
 [/architecture/.test(title)&&/website|portfolio/.test(title),'I would prototype one project page with floor plans, a fast mobile gallery and an inquiry form tied to that project.','How should visitors browse the work, by location or building type?'],
 [/medical/.test(title)&&/document/.test(title),'I would prototype extraction on synthetic documents, show uncertain fields for human review and agree on data access before using real files.','Which document type should we test first?'],
 [/wordpress/.test(title)&&/restor|recover|secur|malware/.test(title),'I would preserve the current files and database, then restore a copy in staging and verify logins and forms before any live change.','When was the last known clean backup?'],
 [/shopify/.test(title)&&/clothing|apparel|fashion/.test(t),'I would set up one collection with size and color variants, check stock per variant and test the mobile checkout.','Do you have a size chart and product photos ready?'],
 [/business portal/.test(title),'I would map the user roles first and test one workflow from sign-in to approval, including access restrictions.','Is there an existing API or user directory to integrate?'],
 [/inspection/.test(title)&&/landing|website/.test(t),'I would put service areas, a sample inspection report and a booking action on the first mobile screen, then test the inquiry flow.','Should visitors book a time or request a quote?'],
 [/shopify/.test(title)&&/import|importar/.test(t),'I would import three sample records into a test store and check image mapping, variants and duplicate handling.','Which source format and product identifier should the importer use?'],
 [/gallery|photograph/.test(title)&&/website|portfolio/.test(t),'I would prototype one mobile gallery, loading thumbnails before full images and video only on demand.','Will you add new work yourself through a CMS?'],
 [/woo.?commerce/.test(t)&&/categor|filter|catalog/.test(t),'I would build one category on a staging copy, then test filters, pagination and mobile product cards.','Which attributes should shoppers filter by?'],
 [/physical products|e-?commerce/.test(title)&&/shipping|inventory|checkout/.test(t),'I would test one product from stock selection through shipping and checkout before importing the full catalog.','Which regions and payment methods must work at launch?'],
 [/telegram|rss/.test(title)&&/feed|news|publishing|rss/.test(t),'I would turn one feed item into a preview, then test duplicate posts and failed retries.','Should an editor approve each post?'],
 [/sheets|spreadsheet/.test(t)&&/n8n|form|automat/.test(t),'I would trace one submission into the sheet and test retries without duplicating records.','Which field should identify an existing row?'],
 [/booking|appointment/.test(title)&&/website|scheduler|calendar/.test(title),'I would walk through one reservation from slot selection to confirmation, then test cancellations and double bookings.','Which calendar should control availability?'],
 [/wordpress/.test(title)&&/migrat/.test(title),'I would copy the site to staging, map redirects and test forms and links before switching traffic, with a rollback plan.','Are the domain and host both changing?'],
 [/flutter/.test(title)&&/api/.test(title),'I would connect one screen to a test endpoint and check loading, expired sessions and offline retries.','Do you have API documentation and a sandbox?'],
 [/shopify/.test(title)&&/store setup|store launch/.test(title),'I would configure one product and test a mobile order through payment and shipping before loading the catalog.','Which destinations and payment methods are required at launch?'],
 [/salon/.test(title)&&/website|store/.test(title),'I would prototype a mobile service menu with prices and duration, then test the path from a service to an enquiry.','Do you need online booking, product sales or both?'],
 [/lead|intake/.test(title)&&/crm|routing|qualif/.test(t),'I would route one qualified lead into your CRM and test missing answers and repeat submissions.','What qualifies a lead for handoff?'],
 [/landing|portfolio/.test(title)&&/figma|responsive|mobile/.test(t),'I would prototype the first section on mobile and test the main call to action before building the remaining pages.','Which action matters most on the first visit?']
 ]
 const hit=cases.find(x=>x[0])
 if(hit){
   const proof=({'forma-studio':'Forma Studio is my responsive portfolio example. ','SushiFlow-automation':'I used Apps Script in SushiFlow. ','AI-Drop-Bot':'My AI Drop Bot drafts Telegram posts. ','ai-client-intake-platform':'My AI Client Intake demo qualifies leads. '})[sample?.slug]||''
   const line='Hi! '+proof+hit[1]+' '+hit[2]
   return line.length<=256?line:'Hi! '+hit[1]+' '+hit[2]
 }
 return sample?.draft||proposal(job)
}
export function packet(job,rating,github,ref){
  const base=notification(job,rating)
  const project=rating.example
  const draft=draftFor(job,rating)
  const link=!hideLinks(job)&&/^[a-z0-9][a-z0-9-]{0,38}$/i.test(github||'')?'https://github.com/'+github:''
  const repo=project&&link?link+'/'+project.slug:''
  const actions=[{text:'Открыть оригинал',url:job.url}]
  if(link)actions.push({text:'Мой GitHub',url:link})
  const copy=[{text:'Скопировать отклик',copy_text:{text:draft}}]
  if(link&&!['hunt','freelanceua'].includes(job.id))copy.push({text:'Копировать GitHub',copy_text:{text:link}})
  const keyboard=[actions,copy]
  if(job.id==='globaldev')keyboard.push([{text:'Powered by Dev Global Jobs',url:'https://devglobaljobs.com'}])
  if(repo)keyboard.push([{text:project.name,url:repo},{text:'Копировать проект',copy_text:{text:repo}}])
  if(ref==='demo'||/^[a-f0-9]{64}$/.test(ref||'')){
    const short=ref?.slice(0,24)
    keyboard.push([['Подходит','yes'],['Уточнить','maybe'],['Мимо','no'],['Сброс','undo']]
      .map(([text,key])=>({text,callback_data:'nx8:'+key+':'+short})))
  }
  return {...base,text:base.text+'\n\n✍️ Черновик · '+(draft.startsWith('Вітаю')?'UA':'EN')+'\n'+draft+(repo?'\n\nПример · '+repo:'')+(link?'\n\nПортфолио · '+link+'\nДобавляйте ссылку только там, где это разрешено.':'')+'\nОтправка клиенту вручную.',
    allow_paid_broadcast:false,link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:keyboard}}
}
export function priorityOrder(a,b){
  const group=r=>r.review?0:r.checkRegion?1:r.flags.length?3:2
  const value=r=>r.points+(r.offer?.adjustment||0)
  return group(a.rating)-group(b.rating)||(b.firstBoost||0)-(a.firstBoost||0)+value(b.rating)-value(a.rating)||
    b.rating.points-a.rating.points||Number(!!b.rating.example)-Number(!!a.rating.example)||
    (Date.parse(b.payload.published)||0)-(Date.parse(a.payload.published)||0)
}
export function canNotify(j,p){
  const r=j.rating
  const manual=['freelancer','hunt','freelanceua','wpjobs','dou','djinni','realwork','rfj','remowork','creative','globaldev','postkilo','devremote'].includes(j.src)&&r.checkRegion===true&&r.flags.length===1&&r.flags[0]==='Уточнить доступность из Украины'
  return j.notify&&!j.silent&&!r.noAI&&(!r.flags.length||manual)&&r.points>=Math.max(65,p.threshold??85)
}
export function quality18(rows,p){
 const unique=new Map()
 for(const j of [...rows].sort(priorityOrder))if(!unique.has(j.cluster))unique.set(j.cluster,j)
 const result={unique:unique.size,duplicates:rows.length-unique.size,ready:0,regional:0,below:0,blocked:0,reasons:[]}
 const counts=new Map()
 for(const {rating:r} of unique.values()){
   if(r.flags.length&&!r.checkRegion){
     result.blocked++
     const reason=r.flags.find(f=>!f.startsWith('Уточнить доступность'))||r.flags[0]
     counts.set(reason,(counts.get(reason)||0)+1)
   }else if(r.points<Math.max(65,p.threshold??85))result.below++
   else if(r.checkRegion)result.regional++
   else result.ready++
 }
 result.reasons=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,3)
 return result
}
export function reviewQueue(rows,p){
 const seen=new Set()
 return [...rows].sort(priorityOrder).filter(j=>{
   if(seen.has(j.cluster)||p.votes?.[j.cluster]||!canNotify({...j,silent:false},p))return false
   if(!/^[a-f0-9]{64}$/.test(j.cluster)||j.src==='board'||j.src==='startup')return false
   seen.add(j.cluster)
   return true
 }).sort((a,b)=>(p.shown15?.[a.cluster]||0)-(p.shown15?.[b.cluster]||0))
}
export function progress(p){
 const totals={yes:0,maybe:0,no:0,count:0,goal:20,groups:[]},groups=new Map()
 for(const v of Object.values(p.votes||{})){
   if(!['yes','maybe','no'].includes(v?.mark))continue
   const name=Object.hasOwn(feeds,v.src)?feeds[v.src][0]:'Ранее'
   if(!groups.has(name))groups.set(name,{name,yes:0,maybe:0,no:0})
   groups.get(name)[v.mark]++;totals[v.mark]++;totals.count++
 }
 totals.groups=[...groups.values()].sort((a,b)=>b.yes-a.yes||b.no-a.no)
 return totals
}
export function topText(rows,p,buttons=[],today=false,now=Date.now()){
  const kyiv=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'})
  if(today)rows=rows.filter(j=>{
    const published=Date.parse(j.payload.published)
    return published<=now&&kyiv.format(published)===kyiv.format(now)
  })
  const seen=new Set(),lines=[today?'Nexus · опубликованы сегодня по Киеву':'Nexus · до трёх приоритетных заказов','Могут включать уже отправленные. Число заявок конкурентов неизвестно.']
  for(const j of [...rows].sort(priorityOrder)){
    if(!canNotify({...j,silent:false},p)||seen.has(j.cluster))continue
    seen.add(j.cluster)
    const r=j.rating
    try{
      const url=new URL(j.payload.url)
      const host=new URL(feeds[j.src][1]).hostname.replace(/^(?:www|api)\./,'')
      const allowed=[host,'www.'+host].includes(url.hostname)||(j.src==='arbeit'&&/^(www\.)?arbeitnow\.(ch|fr|nl|co[.]uk)$/.test(url.hostname)&&url.pathname.startsWith('/jobs/'))
      if(url.protocol==='https:'&&allowed&&!url.username&&!url.password&&!url.port&&url.href.length<=1500)
        buttons.push({text:'Открыть №'+seen.size,url:url.href})
    }catch{}
    const title=j.src==='board'?'Get on Board':String(j.payload.title||'').replace(/\S*(?:https?:|www\.|@)\S*/gi,'').slice(0,110)
    lines.push('',seen.size+'. '+title,'Источник · '+feeds[j.src][0]+' · '+r.points+'/100'+(r.checkRegion?' · проверьте регион':''))
    if(j.src!=='board'&&j.payload.money)lines.push(j.payload.money)
    if(j.src==='globaldev')lines.push('Powered by Dev Global Jobs · https://devglobaljobs.com')
    if(j.src==='startup')lines.push('https://startup.jobs/')
    if(!p.lang101&&r.economic&&j.src!=='board'&&j.src!=='startup')lines.push(r.economic.effort,r.economic.line,r.economic.support)
    if(!p.lang101&&r.offer)lines.push(r.offer.reason,r.offer.ask)
    if(seen.size===3)break
  }
  if(!seen.size)lines.push('Сейчас нет активных заказов, прошедших порог и фильтры.')
  return lines.join('\n')
}
export function allowance20(p,hour,minute){
  if(quiet(hour,p))return 0
  let total=0,elapsed=minute
  for(let h=0;h<24;h++)if(!quiet(h,p)){total+=60;if(h<hour)elapsed+=60}
  return Math.min(30,1+Math.floor(30*elapsed/total))
}
export async function deliver(q,profile,rows,env,fetcher=fetch){
  const p=profile.prefs
  const [hour,minute]=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Kyiv',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).split(':').map(Number)
  const cap=allowance20(p,hour,minute)
  if(!cap||(profile.same_day&&profile.sent>=cap)||!profile.alerts||!profile.chat_id||!env.BOT_TOKEN||Date.parse(profile.last_alert20)>Date.now()-900000)return
  for(const j of [...rows].sort(priorityOrder)){
    if(j.signals?.risk.includes('deposit')||!canNotify(j,p)||p.votes?.[j.cluster]||p.shown15?.[j.cluster]>Date.now()-86400000)continue
    // Locking the owner's row and using a daily counter prevents two invocations from spending the final slot.
    const claimed=await q(`with owner as materialized (
      select id from nexus.profile where alerts and chat_id=$4 and (last_alert20 is null or last_alert20<=now()-interval '15 minutes') and
        (local_day is distinct from (now() at time zone 'Europe/Kyiv')::date or sent<$5::int)
      for update
      ), ticket as (
      insert into nexus.outbox(cluster,state)
      select $1,'pending' where exists(select 1 from owner)
      and exists(select 1 ${active} and s.notify and j.cluster=$1 and j.src=$2 and j.key=$3 and not j.silent)
      on conflict(cluster) do update set state='pending',at_time=now()
      where nexus.outbox.state='retry' and nexus.outbox.retry_at<=now() returning cluster)
      update nexus.profile set last_alert20=now(),sent=case when local_day=(now() at time zone 'Europe/Kyiv')::date then sent+1 else 1 end,
      local_day=(now() at time zone 'Europe/Kyiv')::date
      where id in(select id from owner) and alerts and chat_id=$4 and exists(select from ticket)
      and (local_day is distinct from (now() at time zone 'Europe/Kyiv')::date or sent<$5::int) returning chat_id`,
      [j.cluster,j.src,j.key,profile.chat_id,cap])
    if(!claimed.length)continue
    let state='unknown',mid=null,retry=null
    try{
      const r=await fetcher('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',
        {method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(6000),
         body:JSON.stringify({chat_id:claimed[0].chat_id,...packet101(j.payload,j.rating,p,j.cluster)})})
      const data=await r.json()
      if(r.ok&&data.ok&&String(data.result?.chat?.id)===String(claimed[0].chat_id)&&Number.isSafeInteger(data.result?.message_id)&&data.result.message_id>0){state='sent';mid=data.result.message_id}
      else if(r.status===429){state='retry';retry=Math.max(60,Number(data.parameters?.retry_after)||300)}
      else if(r.status>=400&&r.status<500)state='failed'
    }catch{/* Ambiguous delivery: never retry blindly. */}
    await q(`update nexus.outbox set state=$1,message_id=$2,retry_at=now()+$3::int*interval '1 second' where cluster=$4`,
      [state,mid,retry,j.cluster])
    return
  }
}
export async function weekly71(q,p,env,fetcher,now=new Date()){
 const w=p.workspace51,report=w?.snapshot?.work71,week=report?.week
 if(!week||!p.chat_id||!p.alerts||!env.BOT_TOKEN||w.weekSent===week.start)return
 const tz={timeZone:'Europe/Kyiv'}
 const day=new Intl.DateTimeFormat('sv-SE',tz).format(now)
 const hour=Number(new Intl.DateTimeFormat('en-GB',{...tz,hour:'2-digit',hourCycle:'h23'}).format(now))
 const age=(Date.parse(day)-Date.parse(week.end))/86400000
 if(day!==report.date||!(age>=1&&age<=7)||hour<10||quiet(hour,p.prefs))return
 const claim=await q("update nexus.profile set workspace51=jsonb_set(workspace51,'{weekSent}',to_jsonb($1::text)) where chat_id=$2 and alerts and workspace51->>'rev'=$3 and workspace51->>'weekSent' is distinct from $1::text returning id",[week.start,p.chat_id,w.rev])
 if(!claim.length)return
 const sums=Object.entries(week.net).map(([unit,value])=>unit+' · '+value)
 const text=p.prefs.lang101==='en'?['Nexus · '+week.start+' – '+week.end,'Hours logged · '+(week.minutes/60).toFixed(2),'Income less expenses before tax',...(sums.length?sums:['No transactions']),'In progress · '+report.active,'/mini → Workspace → Finance'].join('\n'):['Nexus · '+week.start+' — '+week.end,'Учтено часов · '+(week.minutes/60).toFixed(2),'Поступления минус расходы до налогов',...(sums.length?sums:['Операций нет']),'Сейчас в работе · '+report.active,'/mini → Workspace → Финансы'].join('\n').slice(0,3900)
 await fetcher('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:p.chat_id,text,allow_paid_broadcast:false}),signal:AbortSignal.timeout(4500)})
}
export async function deadlines61(q,p,env,fetcher,now=new Date()){
 const w=p.workspace51,s=w?.snapshot
 if(!s?.remind61||!p.alerts||!p.chat_id||!env.BOT_TOKEN||!(now-Date.parse(w.stamp)<172800000))return
 const tz={timeZone:'Europe/Kyiv'}
 const date=new Intl.DateTimeFormat('sv-SE',tz).format(now)
 const hour=Number(new Intl.DateTimeFormat('en-GB',{...tz,hour:'2-digit',hourCycle:'h23'}).format(now))
 if(hour<9||quiet(hour,p.prefs)||w.reminded===date)return
 const tomorrow=new Date(Date.parse(date)+86400000).toISOString().slice(0,10)
 let late=0,today=0,next=0
 for(const d of s.deals){
  if(['Проиграно','Пропущено','Paid'].includes(d.stage))continue
  for(const day of [d.deadline,d.follow,...(d.steps||[]).filter(t=>!t.done).map(t=>t.due)]){
   if(!day)continue
   if(day<date)late++
   if(day===date)today++
   if(day===tomorrow)next++
  }
 }
 if(!(late+today+next))return
 const claim=await q("update nexus.profile set workspace51=jsonb_set(workspace51,'{reminded}',to_jsonb($1::text)) where chat_id=$2 and alerts and workspace51->>'rev'=$3 and workspace51->>'reminded' is distinct from $1::text returning id",[date,p.chat_id,w.rev])
 if(!claim.length)return
 const text=p.prefs.lang101==='en'?['Deadlines and follow-ups · '+date,'Overdue · '+late,'Today · '+today,'Tomorrow · '+next,'/mini → Workspace → Calendar'].join('\n'):'Nexus · сроки и контакты · '+date+'\nПросрочено · '+late+'\nСегодня · '+today+'\nЗавтра · '+next+'\n/mini → Workspace → Календарь'
 await fetcher('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:p.chat_id,text,allow_paid_broadcast:false}),signal:AbortSignal.timeout(4500)})
}

export async function tick(q,env,fetcher=fetch){
  await q("update nexus.sources set prev='{}' where id not in(select id from nexus.allowed) and cardinality(prev)>0")
  await q("delete from nexus.jobs where expires<=now() or first_at<=now()-interval '14 days' or src not in(select id from nexus.allowed)")
  await q("delete from nexus.outbox where at_time<now()-interval '30 days'")
  await q("update nexus.outbox set state='unknown' where state='pending' and at_time<now()-interval '3 minutes'")
  const [profile]=await q("update nexus.profile set heartbeat=now() returning *,local_day=(now() at time zone 'Europe/Kyiv')::date as same_day")
  await syncGit(q,profile.prefs,fetcher)
  await refreshFX(q,profile.prefs,fetcher)
  // Avoid losing a whole cycle when the previous feed finished a few seconds late.
  const [soon]=await q(`select ceil(extract(epoch from (due-now()))*1000)::int wait_ms
    from nexus.allowed where id='freelancer' and due>now() and due<=now()+interval '12 seconds'
    and (until_at is null or until_at<now())`)
  if(soon?.wait_ms>0&&soon.wait_ms<=12000)await new Promise(resolve=>setTimeout(resolve,soon.wait_ms+50))
  await Promise.all(Array.from({length:4},()=>collect(q,env,fetcher)))
  const rows=await shortlist(q,profile,env,fetcher)
  const changes=rows.filter(j=>!j.savedRating||Object.keys(j.rating).some(k=>JSON.stringify(j.rating[k])!==JSON.stringify(j.savedRating[k])))
  if(changes.length)await q(`update nexus.jobs j set rating=r.rating from jsonb_to_recordset($1::text::jsonb) as r(src text,key text,rating jsonb)
    where j.src=r.src and j.key=r.key and j.rating is distinct from r.rating`,[JSON.stringify(changes.map(({src,key,rating})=>({src,key,rating})))])
  await deliver(q,profile,rows,env,fetcher)
  try{await morning211(q,profile,rows,env,fetcher)}catch{}
  try{await weekly71(q,profile,env,fetcher)}catch{}
  try{await deadlines61(q,profile,env,fetcher)}catch{}
  if(env.BOT_TOKEN&&env.WEBHOOK_SECRET&&!profile.prefs.tgCheck9){
    try{
      const status=await checkButtons(env,fetcher)
      await q("update nexus.profile set prefs=jsonb_set(prefs,'{tgCheck9}',to_jsonb($1::text))",[status])
    }catch{ /* Optional check must not disrupt monitoring. */ }
  }
  return {scanned:rows.length}
}
export async function report(q,regional=false,expanded=false,starPage=0){
  const [profile]=await q('select heartbeat,prefs,ai,alerts,chat_id is not null as linked from nexus.profile')
  const allSources=await q(`select id,case when status='ok' and (success is null or success<=now()-(minutes+15)*interval '1 minute') then 'stale' else status end status,success,due,seen,failures,notify,external_ai,id in(select id from nexus.allowed) as ready from nexus.sources order by id`)
  const full=expanded===24
  if(full)expanded=16
  const supported=id=>id==='devremote'?full:['rfj','remowork','creative','globaldev','postkilo'].includes(id)?expanded===16:['dou','djinni','realwork'].includes(id)?expanded===14||expanded===16:expanded||!['hunt','freelanceua','wpjobs'].includes(id)
  const sources=allSources.filter(s=>supported(s.id))
  const rows=(await shortlist(q,profile,{},null)).filter(j=>supported(j.src))
  const compatible=rows.filter(j=>j.src!=='arbeit'||expanded===16||!new URL(j.payload.url).hostname.endsWith('.co.uk')).filter(j=>regional||j.src!=='arbeit'||/^(www[.])?arbeitnow[.]com$/.test(new URL(j.payload.url).hostname))
  const saved=full?await savedJobs(q,profile.prefs):[]
  const page=Math.max(1,Math.min(starPage,Math.ceil(saved.length/30)))
  const slice=saved.slice((page-1)*30,page*30)
  const picked81=new Set()
  const visible=starPage? (await shortlist(q,profile,{},null,slice)).sort((a,b)=>slice.findIndex(x=>x.cluster===a.cluster)-slice.findIndex(x=>x.cluster===b.cluster)):compatible.filter((j,i)=>(!profile.prefs.interests||j.rating.points>=20)&&!picked81.has(j.cluster)&&picked81.add(j.cluster)).slice(0,30)
  const delivery=await q("select state,count(*)::int as count from nexus.outbox where cluster not like 'telegram-test-%' group by state")
  const safePrefs=Object.fromEntries(['deliverables','exclude','from','github','hourlyUSD','portfolio','projectUSD','regions','skills','threshold','to','types'].map(k=>[k,profile.prefs[k]]))
  const covered=new Set(compatible.map(x=>x.src))
  for(const source of sources)source.inSample=covered.has(source.id)
  const quality=quality18(compatible,profile.prefs)
  return {starred:saved.length,starPage:page,configRev:profile.prefs.configRev||"",quality,progress:progress(profile.prefs),pending:reviewQueue(rows,profile.prefs).length,manual:quality.regional,scanned:compatible.length,qualified:quality.ready,sources,prefs:safePrefs,ai:profile.ai,heartbeat:profile.heartbeat,linked:profile.linked,alerts:profile.alerts,delivery,
    jobs:visible.map(j=>({ref:j.cluster,scope:j.ai?.scope||'',src:j.src,title:j.payload.original?.title||j.payload.title,original:j.payload.original,url:j.payload.url,region:j.payload.original?.location||j.payload.region,money:j.payload.original?.salary||j.payload.money,
      draft:j.rating.review||j.rating.checkRegion?draftFor(j.payload,j.rating):'',published:j.payload.published,rating:{...j.rating,vote:profile.prefs.votes?.[j.cluster]?.mark||''},question:j.ai?.risk||'',evidence:j.ai?.evidence||''}))}
}


// One-time subscription check. Never move the webhook or discard queued updates.
export async function checkButtons(env,fetcher){
 const call=async(method,data={})=>{
   const r=await fetcher('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(3500),
     headers:{'content-type':'application/json'},body:JSON.stringify(data)})
   if(!r.ok)throw Error('telegram')
   const json=await r.json()
   if(!json.ok)throw Error('telegram')
   return json.result
 }
 const info=await call('getWebhookInfo')
 if(info.url!=='https://your-project-ref.supabase.co/functions/v1/nexus/telegram'||info.has_custom_certificate)return 'different'
 const updates=info.allowed_updates
 if(!updates?.length||updates.includes('callback_query'))return 'enabled'
 if(!updates.includes('message')||!env.WEBHOOK_SECRET||env.WEBHOOK_SECRET.length<32)return 'skip'
 await call('setWebhook',{url:info.url,secret_token:env.WEBHOOK_SECRET,max_connections:info.max_connections,
    allowed_updates:[...updates,'callback_query'],drop_pending_updates:false})
 const after=await call('getWebhookInfo')
 return after.url===info.url&&after.allowed_updates?.includes('callback_query')&&after.allowed_updates.includes('message')?'fixed':'unverified'
}

export const html101=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function proposal101(j,r,p){
 const raw=[j.title,j.body].join(' ')
 if(j.id==='board'||r.noAI||j.allowsText===false||/no (?:cover letters?|proposals?|ai\b)|(?:do not|don’t|don't) (?:include|send|submit) (?:a )?(?:proposal|cover letter)|(?:cv|resume|résumé) only|no written applications|без сопроводительного/i.test(raw))return {draft:''}
 const links=!hideLinks(j)&&j.allowsLinks!==false&&!/links? (?:are )?(?:forbidden|not allowed)|no urls?|без ссылок|no off.platform/i.test(raw)
 const example=links?selectExample(j,p):null
 let draft=draftFor(j,{...r,example})
 if(!draft.startsWith('Вітаю')&&[1516593738,1517997560].includes(example?.id))draft=example.draft
 else if(!draft.startsWith('Вітаю')){
   const plans=[
    [/phone number|номера? телефон/i,'I’d reproduce the issue with test numbers, compare browser and server validation, then check valid and invalid formats. Which country codes and lengths should be accepted?'],
    [/launch existing wordpress|finish wordpress|запустить готовый сайт/i,'I’d review the staging copy, prioritize launch blockers, and verify the contact forms and redirects before switching traffic. Do you have a checklist of remaining changes?'],
    [/elementor/i,'I’d refresh one Elementor page on a staging copy first, then reuse the approved styles across templates and check mobile layouts and forms. Which pages matter most, and are you using Elementor Pro?'],
    [/shopify.*(?:speed|slow|performance)/i,'I’d profile your Shopify storefront, isolate slow theme scripts and app embeds, then compare the same pages before and after on mobile. Which product or collection page should I benchmark first?'],
    [/landing page/i,'I’d build the mobile layout around one clear call to action, then test the form, confirmation and analytics on a staging page. What should visitors do first, and do you have copy ready?'],
    [/website.*(?:moderniz|redesign|refresh)|redesign.*website/i,'I’d review the current site on mobile, redesign one key page for approval, then check navigation, forms and existing URLs before launch. Which part of the site causes the most friction today?']
   ]
   const plan=plans.find(([pattern])=>pattern.test(j.title))
   if(!plan&&draft.startsWith('Hi! I would start by confirming the scope, then ')){
     draft=draft.replace('Hi! I would start by confirming the scope, then ',"Hi! I’d ")
     if(/telegram|chatbot/i.test(j.title))draft='Hi! I’d prototype the main bot conversation with test data and handle retries, incomplete inputs and duplicate updates. What should happen after a user completes the first interaction?'
     if(/automation|n8n|zapier/i.test(j.title))draft='Hi! I’d map one sample event from trigger to destination, then test duplicate delivery and retries before enabling the workflow. Which system should be the source of truth when records conflict?'
   }
   if(plan)draft='Hi! '+plan[1]
 }
 return {draft,repo:draft&&example?'https://github.com/spqr2024/'+example.slug:''}
}
export function packet101(j,r,p,ref){
 const en=p.lang101==='en',l=(ru,eng)=>en?eng:ru,demo=ref==='demo',board=j.id==='board'
 const rows=[],lines=[],e=r.economic,short=ref?.slice(0,24)
 if(demo)lines.push(l('🧪 Пример · оценки не сохраняются','🧪 Demo · ratings are not saved'))
 if(board)lines.push('<b>Get on Board</b> · '+l('Совпадение по фильтрам Nexus. Проверьте условия в оригинале.','Nexus match. Check the original listing for terms.'))
 else if(j.id==='startup')lines.push(notification(j,r).text)
 else{
  lines.push('<b>'+html101(String(j.title).slice(0,170))+'</b>',html101(feeds[j.id]?.[0]||j.id)+' · <b>'+Number(r.points)+'/100</b>')
  if(j.money)lines.push('',l('Бюджет','Budget')+' · <b>'+html101(j.money.slice(0,95))+'</b>')
  if(e){
    lines.push(l('Сложность','Complexity')+' · '+(en?({'Низкая':'Low','Средняя':'Medium','Высокая':'High'}[e.tier]||'Review scope'):e.tier)+(e.max&&e.tier!=='Высокая'?' · ~'+e.min+'–'+e.max+l(' ч',' h'):''))
    if(e.rate?.every(Number.isFinite))lines.push(l('Оценка до налогов','Estimated before tax')+' · $'+e.rate.map(v=>v.toFixed(2)).join('–$')+l('/ч','/h')+(e.line.startsWith('Если')?l(' при оплате за проект',' if fixed price'):''))
  }
  if(r.skills?.length)lines.push(l('Совпадения','Matches')+' · '+html101(r.skills.slice(0,4).join(', ').slice(0,120)))
  const checks=[]
  if(r.checkRegion)checks.push(l('доступность из Украины','eligibility from Ukraine'))
  if(!j.money)checks.push(l('бюджет','budget'))
  else if(r.brief23?.budget===false||e?.line?.startsWith('Если')||!e&&!/hour|fixed|\/h/i.test(j.money))checks.push(l('оплата за час или за проект','hourly or fixed price'))
  if(typeof signals211==='function'){
   const a=signals211(j,r,p)
   lines.push(l('Отклики','Bids')+' · '+(a.bids??'—')+'   '+l('Рейтинг клиента','Client rating')+' · '+(a.stars??'—'))
   if(a.easy)lines.push(l('✓ Небольшая задача','✓ Small task'))
   if(a.risk.length)checks.push(l('условия и риски','terms and risks'))
  }
  if(checks.length)lines.push('','<b>'+l('Уточнить','Check')+'</b> · '+checks.join(', '))
 }
 if(!demo)rows.push([{text:l('Открыть оригинал ↗','View listing ↗'),url:j.url}])
 if(j.id==='globaldev')rows.push([{text:'Powered by Dev Global Jobs',url:'https://devglobaljobs.com'}])
 if(short&&!r.noAI&&proposal101(j,r,p).draft)rows.push([{text:l('✍ Сгенерировать отклик','✍ Generate proposal'),callback_data:'nx10:'+short+':'+j.id}])
 if(short&&!r.noAI&&proposal101(j,r,p).draft){
  const b=(a,t)=>({text:t,callback_data:'nx10:'+short+':'+j.id+':'+a})
  rows.push([b('short',l('Короткий','Short')),b('technical',l('Технический','Technical'))])
  if(!demo)rows.push([b('later',l('Напомнить','Remind')),b('watch',l('Следить','Watch')),b('clear',l('Снять','Unwatch'))])
 }
 if(short)rows.push([['Подходит','Good fit','yes'],['Уточнить','Check','maybe'],['Мимо','Skip','no'],['Сброс','Reset','undo']].map(([ru,eng,k])=>({text:l(ru,eng),callback_data:'nx8:'+k+':'+short})))
 return {text:lines.join('\n'),parse_mode:'HTML',reply_markup:{inline_keyboard:rows},allow_paid_broadcast:false,link_preview_options:{is_disabled:true}}
}

export function writing211(j,r,p){
 const {draft,repo}=proposal101(j,r,p)
 if(!draft||r.noAI||j.id==='board')return {}
 const ua=draft.startsWith('Вітаю')
 const t=j.title+' '+(j.body||'')
 const recipes=[
 [/phone number|номера? телефон|номер[ау]? мобільн/i,'reproduce the input issue with local and international numbers','verify accepted formats and server-side validation','Which formats should the form accept?','Form validation · tests'],
 [/launch existing wordpress|finish wordpress|запустить готовый сайт/i,'audit the staging site and list launch blockers','test forms, redirects and rollback before switching traffic','Is a staging copy available for review?','WordPress · deployment'],
 [/landing page|лендинг|лендінг/i,'prototype the mobile page around one call to action','verify form delivery and mobile layout','What should visitors do first?',/wordpress|elementor/i.test(t)?'WordPress · staging':'HTML · CSS · Playwright'],
 [/telegram|chatbot|телеграм/i,'prototype one bot conversation','check retries and duplicate updates','What should the bot do after the first conversation?','Python · Telegram'],
 [/n8n|automation|webhook|crm/i,'map a sample event from trigger to destination','test retries and duplicate events','Which system owns the record if two updates conflict?','n8n · webhooks'],
 [/elementor|wordpress|вордпресс/i,'refresh one page on a staging copy','verify forms and layouts at mobile breakpoints','Which page and theme should I start with?','WordPress · staging'],
 [/checkout|shopify|storefront|ecommerce|e-commerce/i,'build a test cart and checkout flow','verify inventory and failed payments in a sandbox','Which checkout and shipping rules are essential?','Storefront · sandbox'],
 [/\bapi\b|backend/i,'map the request and response contract','test timeouts and invalid credentials in a sandbox','Is a test endpoint available?','API · contract tests'],
 [/landing|website|design|frontend/i,'prototype the main mobile layout','check keyboard navigation, forms and desktop breakpoints','Which visitor action matters most?','HTML · CSS · Playwright'],
 [/.*/,'define one measurable milestone','test the main workflow and an error case','What would make the first milestone ready for approval?','Git · tests']
 ]
 const [,step,test,question,stack]=recipes.slice(0,-1).find(a=>a[0].test(j.title))||recipes.find(a=>a[0].test(t))
 const short=ua?'Вітаю! Пропоную почати з одного робочого сценарію. Який результат для вас найважливіший?':'Hi! I’d '+step+'. '+question
 const technical=ua?'Вітаю! Узгодимо вхідні дані та критерії приймання, перевіримо основний сценарій і помилки в тестовому середовищі. Чи є тестові дані?':'Hi! I’d '+step+', then '+test+'. I can share a reproducible test and handover notes. '+question
 return {short,professional:draft,technical,stack,repo,step,test,question}
}
export function studio211(rows,p,now=Date.now()){
 const seen=new Set(),skills={},sources={},hours=Array(24).fill(0),jobs=[],budgets=[]
 const gh=catalog(p),topics=new Set(gh.flatMap(x=>[x.name,...(p.gh11?.repos?.find(d=>d.id===x.id)?.tags||[])]).map(x=>x.toLowerCase()))
 const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Kyiv'})
 for(const j of rows){
  if(seen.has(j.cluster)||['board','startup','globaldev'].includes(j.src))continue
  seen.add(j.cluster)
  const a=j.payload,r=j.rating,s=j.signals||signals211(a,r,p,now),t=Date.parse(a.published)
  if(t<=now&&t>now-48*36e5){
   const i=now-t<24*36e5?0:1
   for(const k of ['React','Next.js','Node.js','Python','TypeScript','WordPress','Shopify','Telegram','CRM','n8n','Figma','Stripe','Docker','Flutter','PHP','JavaScript','PostgreSQL','WooCommerce','Webflow','Elementor','Supabase']){
    if(new RegExp('(?:^|[^a-z0-9])'+k.replace('.','[.]')+'(?![a-z0-9])','i').test(a.title+' '+a.body))(skills[k]??=[0,0,topics.has(k.toLowerCase())])[i]++
   }
   if(!i){hours[+clock.format(t)]++;const label=feeds[j.src][0];sources[label]=(sources[label]||0)+1;if(s.budget!=null)budgets.push(s.budget)}
  }
  if(jobs.length>=60||!a.url?.startsWith('https://')||['maybe','no'].includes(p.votes?.[j.cluster]?.mark)||!canNotify({...j,silent:false},p)||s.risk.includes('deposit'))continue
  jobs.push({published:j.payload.published,ref:j.cluster,src:feeds[j.src][0],title:a.title,url:a.url,points:r.points,skills:r.skills,money:a.money,region:r.checkRegion,min:r.economic?.min,max:r.economic?.max,rate:r.economic?.rate,signals:s,writing:writing211(a,r,p)})
 }
 const log=Object.values(p.work16||{}),done=log.filter(x=>x.state==='done'&&Number.isFinite(x.net))
 return {jobs,first:!!p.first211,digest:!!p.alerts211,goal:p.goal211||0,skills,hours,sources,budgets,net:done.reduce((a,x)=>a+x.net,0),count:log.length,paid:done.length}
}

export async function morning211(q,profile,rows,env,fn,now=new Date()){
 const p=profile.prefs,id=profile.chat_id
 if(!profile.alerts||!id||!p.alerts211||!env.BOT_TOKEN)return
 const tz={timeZone:'Europe/Kyiv'},day=new Intl.DateTimeFormat('sv-SE',tz).format(now)
 const hour=+new Intl.DateTimeFormat('en-GB',{...tz,hour:'2-digit',hourCycle:'h23'}).format(now)
 if(hour<9||hour>11||quiet(hour,p)||p.digest211===day)return
 const data=studio211(rows,p,+now),L=(a,b)=>p.lang101==='en'?b:a
 const lines=['<b>Nexus · '+day+'</b>',L('Новые за 24 ч','New in 24 h')+' · '+data.hours.reduce((a,b)=>a+b,0),L('Подборка','Shortlist')+' · '+data.jobs.length+' · '+L('небольшие','small')+' '+data.jobs.filter(x=>x.signals.easy).length,...data.jobs.slice(0,3).map(j=>html101(j.title.slice(0,80))+' · '+j.points+'/100')]
 const due=(profile.workspace51?.snapshot?.remind61&&+now-Date.parse(profile.workspace51.stamp)<172800000?profile.workspace51.snapshot.deals||[]:[]).filter(d=>![ 'Paid','Проиграно','Пропущено'].includes(d.stage)&&[d.deadline,d.follow].includes(day)).length
 if(due)lines.push(L('Сегодня сроки или контакты','Due or follow up')+' · '+due)
 const changes=await q("select count(*) as n from nexus.sources where status<>'ok' or failures>0")
 if(+changes[0]?.n)lines.push('/sources · '+L('проверить','check')+' '+changes[0].n)
 if(p.gh11&&+now-p.gh11.checked<86400000){
 const stats=['added','changed','removed'].map(k=>p.gh11[k]?.length||0)
 if(stats.some(Boolean))lines.push('/portfolio · '+L('новые / изменены / удалены','added / changed / removed')+' · '+stats.join(' / '))
 }
 const next={}
 for(const [ref,old] of Object.entries(p.watch211||{}).slice(0,12)){
  const j=rows.find(x=>x.cluster===ref)
  const label=html101(old.title.slice(0,55))
  if(!j){lines.push(label+' · '+L('нет в текущей выборке','missing from sample'));if(old.keep&&(old.misses||0)<2)next[ref]={...old,misses:(old.misses||0)+1};continue}
  const diff=j.payload.money!==old.money?L('изменён бюджет','budget changed'):old.hash!==await hash(j.payload.body||'')?L('новое описание','description changed'):L('напоминание','reminder')
  lines.push(label+' · '+diff)
  if(old.keep)next[ref]={...old,misses:0,money:j.payload.money,hash:await hash(j.payload.body||'')}
 }
 lines.push('/top · /mini · /digest off')
 const claimed=await q("update nexus.profile set prefs=jsonb_set(prefs,'{digest211}',to_jsonb($1::text)) where chat_id=$2 and alerts and prefs->>'alerts211'='true' and prefs->>'digest211' is distinct from $1 returning id",[day,id])
 if(!claimed.length)return
 const res=await fn('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(4500),body:JSON.stringify({chat_id:id,text:lines.join('\n'),parse_mode:'HTML',allow_paid_broadcast:false})})
 if(res.ok&&(await res.json()).ok)await q("update nexus.profile set prefs=jsonb_set(prefs,'{watch211}',$1::text::jsonb) where chat_id=$2 and coalesce(prefs->'watch211','{}'::jsonb)=$3::text::jsonb",[JSON.stringify(next),id,JSON.stringify(p.watch211||{})])
}
