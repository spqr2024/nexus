import {XMLParser,XMLValidator} from 'fast-xml-parser'

export const feeds = {
  devremote:['Dev Remotely','https://devremotely.com/feed/jobs.json?type=freelance',120],
  jobicy:['Jobicy','https://jobicy.com/api/jobs?count=50',120],
  himalayas:['Himalayas','https://himalayas.app/jobs/api?limit=20',60],
  wwr:['We Work Remotely','https://weworkremotely.com/remote-jobs.rss',60],
  startup:['Startup Jobs','https://startup.jobs/feeds/jobs?workplace=remote',30],
  remotive:['Remotive','https://remotive.com/api/remote-jobs?category=software-dev',360],
  arbeit:['Arbeitnow','https://www.arbeitnow.com/api/job-board-api',120],
  board:['Get on Board','https://www.getonbrd.com/jobs/feed.xml',120],
  remoteok:['Remote OK','https://remoteok.com/api',60],
  rfj:['RemoteFirstJobs','https://remotefirstjobs.com/rss/jobs/contract.rss',90],
  remowork:['RemoWork','https://remowork.life/feeds/jobs',60],
  creative:['Creative Tech Gigs','https://creativetechgigs.com/feed.xml',240],
  globaldev:['Dev Global Jobs','https://devglobaljobs.com/jobs.rss?category=remote',60],
  postkilo:['Postkilo','https://postkilo.com/new.xml',60],
  dou:['DOU','https://jobs.dou.ua/vacancies/feeds/?remote',60],
  djinni:['Djinni','https://djinni.co/jobs/rss/',60],
  realwork:['Real Work From Anywhere','https://www.realworkfromanywhere.com/rss.xml',360],
  hunt:['Freelancehunt','https://freelancehunt.com/projects.rss',20],
  freelanceua:['Freelance.ua','https://freelance.ua/orders/rss?t=1',30],
  wpjobs:['WordPress Jobs','https://jobs.wordpress.net/feed/',180],
  freelancer:['Freelancer.com','https://www.freelancer.com/rss.xml',5]
}
export function clean(s,n=180) {
  return (Array.isArray(s)?s.join(', '):typeof s==='string'?s:'').slice(0,24000)
   .replace(/<[^>]{0,1000}>/g,' ').replace(/&amp;/g,'&').replace(/&(ccedil|atilde|otilde|aacute|eacute|iacute|oacute|uacute|ntilde);/gi,(_,k)=>{const c=({ccedil:'ç',atilde:'ã',otilde:'õ',aacute:'á',eacute:'é',iacute:'í',oacute:'ó',uacute:'ú',ntilde:'ñ'})[k.toLowerCase()];return k[0]===k[0].toUpperCase()?c.toUpperCase():c}).replace(/&nbsp;/g,' ').replace(/&(?:ndash|#8211);/gi,'–').replace(/&(?:mdash|#8212);/gi,'—').replace(/&(?:quot|#34);/gi,'"').replace(/&(?:apos|#39);/gi,"'")
   .replace(/[\u0000-\u001f\u202a-\u202e]/g,' ').replace(/\s+/g,' ').trim().slice(0,n)
}
function timestamp(x){
  if(!x) return null
  const t=/^\d{10,13}$/.test(String(x))?Number(x)*(Number(x)<1e11?1000:1):Date.parse(x)
  return Number.isFinite(t)?new Date(t).toISOString():null
}
function normalize(id,x){
  const a=x.attributes||x
  const link=x.links?.public_url||a.public_url||x.link||x.applicationLink||a.url
  const u=new URL(['startup','wwr'].includes(id)?String(link).replaceAll('&amp;','&'):link)
  const host=new URL(feeds[id][1]).hostname.replace(/^(www|api)\./,'')
  const regional=id==='arbeit' && /^(www[.])?arbeitnow[.](ch|fr|nl|co[.]uk)$/.test(u.hostname) && u.pathname.startsWith('/jobs/')
  if (u.protocol!=='https:'||u.username||u.password||u.port||(!regional&&![host,'www.'+host].includes(u.hostname))||u.href.length>1500) throw Error('link')
  u.hash=''
  const title=clean(a.jobTitle||a.position||a.title)
  if(!title) throw Error('title')
  const body=id==='startup'?'':clean(a.jobDescription||a.description||a.functions,1500)
  const low=a.salaryMin??a.minSalary,high=a.salaryMax??a.maxSalary
  const money=clean(a.salary)|| (low||high?[low||'…','–',high||'…',a.salaryCurrency||a.currency,a.salaryPeriod].join(' '):body.match(/Budget:\s*([^,)]+)/i)?.[1]||'')
  const key=String(x.id||x.guid||x.slug||u.href).slice(0,1600)
  return {id,key,title,url:u.href,body,...(Number.isInteger(a.bidCount)?{bidCount:a.bidCount}:{}),...(a.clientStats&&typeof a.clientStats==='object'?{clientStats:{rating:a.clientStats.rating,paidProjects:a.clientStats.paidProjects,completionPercent:a.clientStats.completionPercent,paymentVerified:a.clientStats.paymentVerified}}:{}),money:money.slice(0,140),
    company:clean(a.companyName||a.company_name||a.company?.name||a.company),
    region:id==='himalayas'&&a.locationRestrictions?.some?.(x=>x==='Ukraine')?'Ukraine':clean(a.jobGeo||a.region||a.locationRestrictions||a.remote_zone||a.candidate_required_location||a.location?.country||a.location),
    kind:clean(a.jobType||a.employmentType||a.employment_type||a.job_type||a.type||a.job_types||(id==='freelancer'?'project':'')),
    published:timestamp(a.pubDate||a.publication_date||a.created_at||a.published_at||a.date||a.epoch),
    expires:timestamp(a.expiryDate)}
}
export function parse(id,raw){
  if(id==='devremote'){
    const feed=JSON.parse(raw)
    if(!Array.isArray(feed?.items)||feed.version!=='https://jsonfeed.org/version/1.1')throw Error('schema')
    const rows=[]
    let invalid=0
    for(const x of feed.items.slice(0,100)){
      try{
        const job=x._job
        if(!['freelance','contract'].includes(job?.type)||job.remote===false)continue
        const u=new URL(x.url)
        if(!/^\/jobs\/[^/]/.test(u.pathname)||!timestamp(x.date_published))throw Error('item')
        u.search='';u.hash=''
        const region=clean(job.location).replace(/^remote\s*[·:-]\s*/i,'')
        rows.push(normalize(id,{guid:u.href,link:u.href,title:x.title,description:clean(x.content_text||x.content_html||'')+' '+clean(x.tags?.join(' ')),company:job.company,region,jobType:job.type==='freelance'?'project':'contract',pubDate:x.date_published,salary:job.salary}))
      }catch{invalid++}
    }
    if(invalid&&!rows.length)throw Error('schema')
    return {rows,invalid,truncated:feed.items.length>100}
  }
  // Freelance.ua sometimes supplies bare ampersands in plain text.
  if(id==='freelanceua'&&raw.includes('&')){
    raw=raw.replace(/<!\[CDATA\[[\s\S]*?\]\]>|&(?!(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-fA-F]+);)/g,m=>m==='&'?'&amp;':m)
  }
  let items,cursor
  if(id==='board'&&raw.trimStart().startsWith('<')){
    if(/<!DOCTYPE|<!ENTITY|\x00/i.test(raw))throw Error('xml')
    const jobs=new XMLParser({parseTagValue:false,processEntities:false}).parse(raw).source?.job
    if(!jobs)throw Error('schema')
    const rows=[]
    let invalid=0
    for(const j of Array.isArray(jobs)?jobs:[jobs]){
      if(!/remote|remot[oa]|worldwide/i.test([j.country,j.city,j.region,j.jobtype,j.url].join(' ')))continue
      try{
        const location=[j.city,j.region,j.country].filter(Boolean).join(' · ')
        const item=normalize(id,{...j,id:j.referencenumber||j.id,region:location,jobType:j.working_hours,expiryDate:j.expire,description:String(j.description||j.content||'').replaceAll('&lt;','<').replaceAll('&gt;','>')})
        if(item.expires&&Date.parse(item.expires)<=Date.now())continue
        item.original={title:j.title,company:j.company,salary:j.salary,location,conditions:[j.working_hours,j.jobtype,j.experience].filter(Boolean).join(' · ')}
        rows.push(item)
      }catch{invalid++}
    }
    if(!rows.length&&invalid)throw Error('schema')
    return {rows,invalid,truncated:false}
  }else if(id==='globaldev'&&raw.trimStart().startsWith('{')){
    const {meta,jobs}=JSON.parse(raw)
    if(!Array.isArray(jobs)||jobs.length>100||typeof meta?.hasMore!=='boolean'||!Number.isInteger(meta.offset)||meta.offset<0)throw Error('schema')
    cursor=meta.hasMore?meta.offset+jobs.length:null
    items=jobs.map(j=>{
      if(j?.category!=='remote'||!Number.isSafeInteger(j.id)||j.url!=='https://devglobaljobs.com/jobs/detail/'+j.id)return {}
      return {title:j.title,link:j.url,pubDate:j.postedAt,expiryDate:j.closingDate,
        company:j.organization,salary:j.salary,apiType:clean(j.jobType),
        description:clean(j.location)+' '+clean(j.descriptionExcerpt,900)}
    })
  }else if(['wwr','freelancer','startup','hunt','freelanceua','wpjobs','dou','djinni','realwork','rfj','remowork','creative','globaldev','postkilo'].includes(id)){
    if(/<!DOCTYPE|<!ENTITY|\x00/i.test(raw)||XMLValidator.validate(raw)!==true)throw Error('xml')
    const channel=new XMLParser({removeNSPrefix:true,parseTagValue:false,processEntities:false}).parse(raw).rss?.channel
    items=channel?.item
    if(items&&!Array.isArray(items))items=[items]
  } else {
    const d=JSON.parse(raw)
    items=Array.isArray(d)?d:d.jobs||d.data
    cursor=d.nextCursor
  }
  if(!Array.isArray(items)||!items.length)throw Error('empty')
  let invalid=0
  const rows=[]
  for(const x of items.slice(0,500)){
    if(x?.legal||id==='arbeit'&&x?.remote!==true)continue
    try{
      if(['hunt','freelanceua','wpjobs','dou','djinni','realwork','rfj','remowork','creative','globaldev','postkilo'].includes(id)){
        const addr=new URL(String(x.link).replaceAll('&amp;','&'))
        const prefix={rfj:'/companies/',postkilo:'/jobs/',remowork:'/jobs/',creative:'/jobs/',globaldev:'/jobs/detail/',dou:'/companies/',djinni:'/jobs/',realwork:'/jobs/',hunt:'/project/',freelanceua:'/orders/',wpjobs:'/job/'}[id]
        if(!addr.pathname.startsWith(prefix)||addr.pathname===prefix)throw Error('path')
        if(id==='dou'&&!/^\/companies\/[^/]+\/vacancies\/\d+\/?$/.test(addr.pathname))throw Error('path')
        if(!['remowork','creative','globaldev','postkilo','rfj'].includes(id))addr.search=''
        addr.hash=''
        x.guid=x.link=addr.href
        const decode=v=>String(v||'').replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,s)=>{
          const n=Number(s[0].toLowerCase()==='x'?'0'+s:s)
          return n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' '
        }).replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
        x.title=clean(decode(x.title))
        x.description=clean(decode(x.description),1000)
          .replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+|(?:[Тт]елеграм|[Тт]elegram|tg)\s*[:–-]?\s+[a-zA-Z][a-zA-Z_0-9]{4,}\b(?!\s+(?:app|bot))|@[\w_]{3,}|\+?\d[\d ()-]{8,}\d/g,' ')
        if(!timestamp(x.pubDate))throw Error('date')
        if(id==='hunt'){
          const match=x.title.match(/\s+[-–—]\s*(\d+(?:[.,]\d+)?)\s*(USD|EUR|UAH|PLN|GBP)$/i)
          if(match){x.salary=match[1].replace(',','.')+' '+match[2].toUpperCase();x.title=x.title.slice(0,match.index)}
        }
        const all=x.title+' '+x.description
        const staff=/^full[ -]?time$/i.test(x.apiType)||/\b(?:full[ -]?time|permanent position)\b|повна зайнятість|полная занятость/i.test(all)
        const task=/\b(?:freelance|contractor|contract|project.based|one.time|fixed.price|short.term|one.off)\b/i.test(all)
        if(['dou','djinni','realwork','rfj','remowork','creative','globaldev','postkilo'].includes(id)){
          const brief=clean(decode(x.description),1000)
          const description=x.title+' '+brief
          const fixed=/\b(freelanc(?:er|e)|fixed[- ]price|project[- ]based|one[- ]off|short[- ]term project)\b|про[еє]ктн[ауі] (?:робот|занят|співпрац)|разов[аиое] (?:про[еє]кт|завдан|робот)/i.test(description)
          const contract=/^(contract|contractor|freelance)$/i.test(x.apiType)||id==='rfj'||/\b(contractor position|contract role|contract position|contract work|\d+[- ]month[s]? contract)\b/i.test(description)||/\bcontract\b/i.test(x.title)
          x.jobType=staff?'full time':fixed?'project':contract?'contract':''
          // Remote alone is not proof that the client accepts applicants from Ukraine.
          x.region=/\b(remote (?:in|from) ukraine|ukraine only|based in ukraine)\b|віддалено по україні|тільки з україни/i.test(description)?'Ukraine':
            /\b(anywhere in the world|worldwide remote|remote worldwide|work from anywhere in the world)\b/i.test(description)?'Worldwide':''
          if(/\b(?:eu|usa?|uk|canada|poland|germany|latam|emea) only\b|except ukraine|за винятком україни|лише за кордоном/i.test(description))x.region='Restricted'
          if(['rfj','remowork','creative','globaldev','postkilo'].includes(id)){
            if(/\b(?:us[- ]only|based in (?:the )?(?:us|usa|uk|eu|canada)|us citizens?|u\.s\. only|latam only|north america only)\b/i.test(description))x.region='Restricted'
            if(id==='remowork'){
              const place=brief.match(/Where:\s*(.*?)\s*View the job/i)?.[1]?.trim()
              if(place&&x.region!=='Restricted')x.region=/^(?:worldwide|anywhere|global|ukraine)$/i.test(place)?place:'Restricted'
            }
            if(id==='rfj'&&/latam|latin america/i.test(description))x.region='Restricted'
          }
          if(id==='realwork'&&!x.region&&/\bworldwide\b/i.test(description))x.region='Worldwide'
        }else x.jobType=staff?'full time':id!=='wpjobs'||task?'project':''
      }
      if(id==='startup'){
        const parts=String(x.description||'').trim().split(/\n\s*\n/)
        const loc=parts.length>1?parts.at(-1).trim():''
        x.region=/^Remote, [^\n]{1,100}$/i.test(loc)?loc.replace(/^Remote, /i,''):''
        x.title=String(x.title||'').replaceAll('&amp;','&')
        x.guid=x.link?.split('?')[0]
      }
      rows.push(normalize(id,x))
    }catch{invalid++}
  }
  if(!rows.length&&invalid)throw Error('schema')
  return {rows,invalid,cursor,truncated:items.length>500}
}
const skills24=['Website-Design','WordPress','JavaScript','PHP']
export async function readFeed(id,key,fetcher=fetch,previous=[],now=Date.now()){
  if(id==='globaldev'){
    const known=new Set(previous),seen=new Set(),rows=[]
    let invalid=0,offset=0
    for(let n=0;n<4;n++){
      try{
        const page=await oneFeed(id,null,fetcher,[],'https://devglobaljobs.com/api/v1/jobs?category=remote&limit=100&offset='+offset)
        invalid+=page.invalid
        const before=rows.length
        for(const j of page.rows)if(!seen.has(j.key)){seen.add(j.key);rows.push(j)}
        if(before===rows.length)throw Error('schema')
        if(!known.size||page.rows.some(j=>known.has(j.key))||page.cursor==null)return {rows,invalid,truncated:false}
        if(page.cursor<=offset||page.cursor>offset+100)throw Error('schema')
        offset=page.cursor
      }catch(e){
        if(rows.length)break
        if(e.message==='http429'||e.retry)throw e
        const rss=await oneFeed(id,null,fetcher,previous)
        return {...rss,truncated:true}
      }
    }
    return {rows,invalid,truncated:true}
  }
  const main=await oneFeed(id,key,fetcher,previous)
  if(id!=='freelancer'&&id!=='devremote')return main
  const skill=skills24[Math.floor(now/300000)%skills24.length]
  const extraURL=id==='freelancer'?'https://www.freelancer.com/rss/job_'+skill+'.xml':'https://devremotely.com/feed/jobs.json?type=contract'
  try{
    const extra=await oneFeed(id,null,fetcher,[],extraURL)
    const found=new Set(main.rows.map(j=>j.key))
    for(const j of extra.rows){
      if(found.has(j.key))continue
      if(id==='freelancer'&&(!j.published||Date.parse(j.published)<now-86400000))continue
      found.add(j.key)
      main.rows.push({...j,channel24:id==='freelancer'?skill:'contract'})
    }
    main.invalid+=extra.invalid
    main.truncated ||= extra.truncated
  }catch{main.truncated=true}
  return main
}
async function oneFeed(id,key,fetcher,previous,url24){
  const headers=['rfj','remowork','creative','globaldev','postkilo'].includes(id)?{'User-Agent':'Nexus/4.0 personal RSS reader'}:{}
  // Public RSS. No API credentials are sent.
  const rows=[]
  let cursor,invalid=0,truncated=false
  const known=new Set(previous), seen=new Set(), cursors=new Set()
  let overlap=0
  const limit=id==='himalayas'?12:1
  for(let page=0;page<limit;page++){
    const url=new URL(url24||feeds[id][1])
    if(cursor)url.searchParams.set('cursor',cursor)
    const r=await fetcher(url,{headers,redirect:'error',signal:AbortSignal.timeout(9000)})
    if(!r.ok){
      const retry=r.headers.get('retry-after')
      const secs=Number(retry)||((Date.parse(retry)-Date.now())/1000)
      throw Object.assign(Error('http'+r.status),{retry:Math.max(0,Math.ceil(secs||0))})
    }
    if(/text\/html/i.test(r.headers.get('content-type')||''))throw Error('html')
    let size=0,raw=''
    const dec=new TextDecoder()
    for await(const chunk of r.body){
      size+=chunk.length
      if(size>4_000_000) throw Error('size')
      raw+=dec.decode(chunk,{stream:true})
    }
    const result=parse(id,raw+dec.decode())
    for(const job of result.rows){
      if(seen.has(job.key))continue
      seen.add(job.key)
      if(known.has(job.key))overlap++
      rows.push(job)
    }
    invalid+=result.invalid
    truncated ||= result.truncated
    cursor=result.cursor
    if(id==='jobicy')break
    if(!cursor||id!=='himalayas')break
    // Traverse the updated head until a full page of overlap or the end.
    if(overlap>=20)break
    if(typeof cursor!=='string'||cursors.has(cursor)||page+1===limit){truncated=true;break}
    cursors.add(cursor)
  }
  return {rows,invalid,truncated,cursor}
}

