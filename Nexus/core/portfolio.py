import re
import uuid
import requests
from django.core.validators import URLValidator
from django.core.exceptions import ValidationError

REPO = re.compile(r'[a-zA-Z0-9-]{1,39}/[a-zA-Z0-9_.-]{1,100}')
GROUPS = {
    'Telegram':r'telegram|aiogram|telebot',
    'CRM':r'crm|hubspot|salesforce|pipedrive',
    'Automation':r'automat(?:ion|e|ed|ing)|n8n|zapier|workflow[s]?',
    'AI':r'ai|llm|openai|ollama|chatgpt|rag',
    'Web':r'websites?|web development|wordpress|webflow',
    'Landing page':r'landing pages?',
    'Chatbot':r'chat ?bots?|bots?',
    'Commerce':r'e[ -]?commerce|shopify|woocommerce',
    'Apps':r'(?:web|mobile|android|ios) apps?|application development',
    'Integration':r'api|webhooks?|integrations?',
}

def github(repo):
    if not REPO.fullmatch(repo) or repo.split('/')[1].strip('.') == '':
        raise ValueError
    with requests.Session() as s:
        s.trust_env=False
        s.proxies.update(requests.utils.get_environ_proxies("https://api.github.com"))
        response=s.get('https://api.github.com/repos/'+repo,timeout=(4,8),allow_redirects=False)
        if response.status_code!=200:
            raise ValueError
        obj=response.json()
    if obj.get('private') is not False or obj.get('full_name','').lower()!=repo.lower():
        raise ValueError
    tags=list(obj.get('topics',[])) + [obj.get('language') or '']
    return dict(title=repo.split('/')[1],link='https://github.com/'+repo,
                tags=', '.join(filter(None,tags))[:220])

def update(cards,x):
    key=x.get('key','')
    if key and not any(c['key']==key for c in cards):
        raise ValueError
    rest=[c for c in cards if c['key']!=key]
    if x.get('action')=='remove_example' and key:
        return rest
    item={k:x.get(k,'').strip() for k in ('title','link','tags','note')}
    link=item['link']
    if link:
        try:
            URLValidator(schemes=['https'])(link)
        except ValidationError:
            raise ValueError
        if any(v in link for v in ('@','?','#','\\')) or len(link)>300:
            raise ValueError
    if (len(rest)>=30 or not 1<=len(item['title'])<=100 or not 1<=len(item['tags'])<=220
        or not 1<=len(item['note'])<=320 or any(re.search(r'(?i)https?://|@|www\.',item[k]) for k in ('note','title'))
        or any((link and link.lower()==c['link'].lower()) or item['title'].lower()==c['title'].lower() for c in rest)):
        raise ValueError
    return rest+[dict(item,key=key or uuid.uuid4().hex,approved=x.get('approved')=='on')]

def signals(text):
    text=re.sub('[-_]',' ',text.lower())
    return {name for name,pattern in GROUPS.items() if re.search(r'\b(?:'+pattern+r')\b',text)}

def matches(cards,title,body):
    result=[]
    head=signals(title)
    all_text=title+' '+body
    found=signals(all_text)
    for c in cards:
        if not c['approved']:
            continue
        tags=signals(c['title']+' '+c['tags'])
        common=tags & found
        score=len(common)*3+len(head & tags)*2
        for tag in set(c["tags"].lower().split(",")):
            tag=tag.strip()
            if len(tag)<3 or signals(tag) or tag in ('app','web','project','development','software'):
                continue
            if re.search(r'(?<!\w)'+re.escape(tag)+r'(?!\w)',all_text,re.I):
                common.add(tag)
                score+=3
        if common and common!={'Integration'}:
            result.append(dict(c,why=', '.join(sorted(common)),score=score))
    return sorted(result,key=lambda c:(-c['score'],c['title']))[:3]
