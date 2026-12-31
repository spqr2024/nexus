"""On-demand external boards. Never store listings in the job archive."""
import os
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

from .sources import Failure, clean, safe, fetch

EXTRA = ("Startup Jobs", "Get on Board", "We Work Remotely", "Remote OK")


def feed():
    raw = fetch("https://weworkremotely.com/remote-jobs.rss", xml=True)
    if (
            b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper()) or b'\0' in raw:
        raise Failure("Invalid feed")
    channel = ET.fromstring(raw).find("channel")
    if channel is None:
        raise Failure("Invalid feed")
    return [{child.tag.split("}")[-1]:child.text for child in item}
            for item in channel.findall("item")[:500]]


def records(name):
    if name=="Startup Jobs":
        key=os.getenv("NEXUS_STARTUP_JOBS_KEY","").strip()
        if not key:
            raise Failure("Missing key")
        return fetch("https://api.startup.jobs/v1/jobs",{"workplace_type":"remote"},
                     {"Authorization":"Bearer "+key})["data"]
    if name=="Get on Board":
        return fetch("https://www.getonbrd.com/api/v0/categories/programming/jobs")["data"]
    if name=="We Work Remotely":
        return feed()
    if name=="Remote OK":
        data=fetch("https://remoteok.com/api")
        return [x for x in data if not (isinstance(x,dict) and 'legal' in x)]
    raise Failure("Unknown source")


def parse(name,x):
    c=geo=kind=money=body=""
    if name=="Startup Jobs":
        url,title,pub=x["url"],x["title"],x.get("published_at")
        host="startup.jobs"
        c=(x.get("company") or {}).get("name")
        geo=", ".join(filter(None,((x.get("location") or {}).get(k) for k in ("city","country"))))
        kind,money=x.get("employment_type"),x.get("salary")
        # Keep the description on the original site including its attribution.
    elif name=="Get on Board":
        a=x["attributes"]
        host="getonbrd.com"
        url=(x.get("links") or {}).get("public_url") or a.get("public_url") or a.get("url")
        title,pub=a["title"],a.get("published_at")
        if isinstance(pub,str) and pub.isdigit(): pub=int(pub)
        comp=(((x.get("relationships") or {}).get("company") or {}).get("data") or {})
        company=a.get("company") or {}
        c=(company.get("name") if isinstance(company,dict) else company) or (comp.get("attributes") or {}).get("name") or a.get("company_name")
        body=(a.get("functions") or "")+" "+(a.get("description") or "")
        geo=a.get("remote_zone") or a.get("location") or a.get("countries")
        if isinstance(geo,list): geo=", ".join(v for v in geo if isinstance(v,str))
        if not isinstance(geo,str): geo=""
        kind=next((v for v in (a.get("modality"),a.get("remote_modality")) if isinstance(v,str)), "")
        if not kind and a.get("remote") is True: kind="Remote"
        if not isinstance(c,str): c=""
    elif name=="We Work Remotely":
        host="weworkremotely.com"
        url,title=x["link"],x["title"]
        pub=parsedate_to_datetime(x["pubDate"]).isoformat() if x.get("pubDate") else None
        geo,kind,body=x.get("region"),x.get("type"),x.get("description")
    else:
        host="remoteok.com"
        url,title,pub=x["url"],x["position"],x.get("date") or x.get("epoch")
        geo,c,body=x.get("location"),x.get("company"),x.get("description")
    if not isinstance(url,str) or urlsplit(url).netloc.lower() not in (host,"www."+host):
        raise ValueError()
    url=urlsplit(url)._replace(netloc=urlsplit(url).netloc.lower()).geturl()
    title=clean(title)[:200]
    if not title: raise ValueError()
    return dict(url=safe(url,urlsplit(url).netloc),title=title,published=pub,
                company=clean(c)[:160],geo=clean(geo)[:250],kind=clean(kind)[:100],
                money=clean(money)[:150] or "Budget unknown",body=clean(str(body or "")[:12000])[:2200])


def rows(name):
    data=records(name)
    if not isinstance(data,list): raise Failure("Invalid feed")
    out=[]
    for x in data[:500]:
        try: out.append(parse(name,x))
        except (TypeError,ValueError,KeyError,AttributeError,OverflowError): continue
    if data and not out: raise Failure("Invalid feed")
    return out
