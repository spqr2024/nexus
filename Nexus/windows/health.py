"""Local startup checks. Report only fixed labels, timing and status."""
import sqlite3
import json
import time
from contextlib import closing


def snapshot(db):
    with closing(sqlite3.connect(db.as_uri()+"?mode=ro", uri=True)) as con:
        return con.execute("SELECT data,gen,emb FROM core_profile WHERE id=1").fetchone()


def check(db, previous, worker, request, site, api, rollback, app, started):
    lines = [time.strftime("%Y-%m-%d %H:%M:%S")]

    def record(name, result):
        lines.append(("OK" if result else "CHECK") + " · " + name)

    row = None
    try:
        with closing(sqlite3.connect(db.as_uri()+"?mode=ro", uri=True)) as con:
            record("SQLite integrity", con.execute("PRAGMA quick_check").fetchall()==[("ok",)])
            row = snapshot(db)
            record("Profile readable", row and isinstance(json.loads(row[0]),dict))
            if previous:
                record("Profile unchanged", previous==row)
            total, synced, blocked = con.execute("SELECT count(*),count(success),sum(blocked) FROM core_source").fetchone()
            lines.append(f"Source history · {synced}/{total} previously synced · {blocked or 0} blocked")
    except Exception:
        record("Database checks", False)
    record("Worker running", worker.poll() is None)
    try:
        t = time.monotonic()
        response = request(site+"sources",timeout=5,allow_redirects=False)
        record("Sources page", response.status_code==200 and "Nexus 3.1.1" in response.text)
        lines.append(f"Local response · {round((time.monotonic()-t)*1000)} ms")
    except Exception:
        record("Sources page", False)
    try:
        def get(route):
            return request(api+route,timeout=3,allow_redirects=False).json()
        record("Ollama cloud disabled", get("status")["cloud"]["disabled"] is True)
        models={m["name"] for m in get("tags")["models"] if not m.get("remote_host") and not m.get("remote_model")}
        record("Generation model installed",row and row[1] in models)
        record("Embedding model installed",row and row[2] in models)
    except Exception:
        record("Ollama unavailable · run Local AI diagnostics",False)
    try:
        dirs=list(db.parent.glob("app-*"))
        lines.append(f"Application folders · {len(dirs)}")
        if len(dirs)>1:
            target=rollback()
            record("Rollback target exists",target!=app and (target/"desktop.py").is_file() and (target/"python.exe").is_file())
        if len(dirs)>2:
            lines.append("CHECK · Extra folders retained. See cleanup report.")
    except Exception:
        record("Rollback check",False)
    lines.append(f"Startup including checks · {time.monotonic()-started:.1f} s")
    return "\n".join(lines)
