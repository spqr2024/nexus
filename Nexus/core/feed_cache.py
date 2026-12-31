"""Keep at most four full orderings, never listing text, vectors or proposals."""
from collections import OrderedDict
import sqlite3
from threading import Lock
from time import monotonic
from django.db import connection
from django.core.paginator import Paginator
from .rating import rate

_lock=Lock()
_entries=OrderedDict()
_monitor=None
_name=None


def revision():
    global _monitor,_name
    if connection.in_atomic_block:
        return None
    name=str(connection.settings_dict["NAME"])
    if "memory" in name:
        db=connection.connection
        return id(db),db.total_changes,db.execute("PRAGMA data_version").fetchone()[0]
    with _lock:
        if _name!=name:
            if _monitor:
                _monitor.close()
            _monitor=sqlite3.connect(name,check_same_thread=False)
            _name=name
        return name,_monitor.execute("PRAGMA data_version").fetchone()[0]


def lookup(q,profile,jobs,ctx,stamp):
    version=revision()
    if version is None:
        return None
    params=q.copy()
    params.pop("n",None)
    key=(version,params.urlencode())
    with _lock:
        hit=_entries.get(key)
    if not hit or hit[0]<=monotonic() or hit[1]<=stamp:
        return key
    _,_,order,metadata=hit
    page=Paginator(order,25).get_page(q.get("n"))
    rows=jobs.defer("ai","vector").in_bulk([r[0] for r in page])
    if len(rows)!=len(page) or revision()!=version:
        return key
    result=[]
    for pk,pub,cosine,relevance in page:
        j=rate(rows[pk],profile)
        j.pub,j.cosine,j.relevance=pub,cosine,relevance
        result.append(j)
    page.object_list=result
    ctx.update(metadata,items=page)
    return False


def remember(key,items,metadata,expiry):
    if key is None or revision()!=key[0]:
        return
    order=[(j.pk,j.pub,getattr(j,"cosine",None),j.relevance) for j in items]
    with _lock:
        _entries[key]=(monotonic()+45,expiry,order,metadata)
        while len(_entries)>4:
            _entries.popitem(last=False)

# Overview recommendations depend on profile and deals, not chart date filters.
# Keep only IDs and time limits, never application bodies, AI results or events.
_selection = None


def overview_selection(query, profile, jobs, stamp):
    if set(query) - {"days", "currency"}:
        return None, None
    if not profile.get("skills", "").strip():
        return None, []
    version = revision()
    if version is None:
        return None, None
    with _lock:
        entry = _selection
    if not entry or entry[0] != version or stamp >= entry[1] or monotonic() >= entry[2]:
        return version, None
    from datetime import datetime, timezone
    rows = jobs.defer("ai", "vector").in_bulk(entry[3])
    if len(rows) != len(entry[3]) or revision() != version:
        return version, None
    picked = []
    for key in entry[3]:
        job = rate(rows[key], profile)
        job.pub = datetime.fromisoformat(job.data["published"])
        if not job.pub.tzinfo:
            job.pub = job.pub.replace(tzinfo=timezone.utc)
        picked.append(job)
    return version, picked


def remember_selection(version, selected, items, stamp, expiry):
    global _selection
    if version is None or revision() != version:
        return
    from datetime import timedelta
    for job in items:
        for boundary in (job.pub, job.pub + timedelta(days=1), job.pub + timedelta(days=3)):
            if stamp < boundary < expiry:
                expiry = boundary
    with _lock:
        _selection = version, expiry, monotonic()+45, tuple(j.pk for j in selected)
