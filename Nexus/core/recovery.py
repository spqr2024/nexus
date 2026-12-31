"""Verified local snapshots. Only the desktop launcher applies a pending restore."""
from contextlib import closing
from datetime import datetime
from pathlib import Path
import hashlib, os, re, shutil, sqlite3, tempfile, time

NAME=re.compile(r'(daily|manual|safety)-(\d{8}-\d{6})-([0-9a-f]{64})\.sqlite3')
TABLES=('profile','job','deal','event','source','task')

def readonly(path):
    return sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=5)

def inspect(c):
    c.execute('PRAGMA trusted_schema=OFF')
    if c.execute('PRAGMA integrity_check').fetchall()!=[('ok',)] or c.execute('PRAGMA foreign_key_check').fetchone():
        raise ValueError('integrity')
    schema=c.execute("SELECT name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
    counts={t:c.execute('SELECT count(*) FROM core_'+t).fetchone()[0] for t in TABLES}
    return schema,counts

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

class Vault:
    def __init__(self,db):
        self.db=Path(db).absolute()
        self.root=self.db.parent/('NexusBackups' if self.db.name=='nexus.sqlite3' else self.db.name+'.backups')
        self.pending=self.root/'restore.request'
        self.log=self.root/'activity.log'

    def record(self,message):
        try:
            with self.log.open('a',encoding='utf8') as f:
                print(datetime.now().isoformat(timespec='seconds'),message,file=f)
        except OSError:
            pass

    def files(self):
        return sorted((p for p in self.root.glob('*.sqlite3') if NAME.fullmatch(p.name)
            and p.is_file() and not p.is_symlink()),key=lambda p:p.stat().st_mtime_ns,reverse=True)

    def verify(self,name):
        m=NAME.fullmatch(name)
        if not m or self.root.is_symlink():
            raise ValueError
        path=self.root/name
        if path.is_symlink() or digest(path)!=m[3]:
            raise ValueError
        with closing(readonly(path)) as src, closing(readonly(self.db)) as db:
            schema,counts=inspect(src)
            if schema!=inspect(db)[0]:
                raise ValueError
        return counts

    def save(self,kind):
        self.root.mkdir(exist_ok=True)
        if kind not in ('daily','manual','safety') or self.root.is_symlink():
            raise ValueError
        if shutil.disk_usage(self.root).free<self.db.stat().st_size*2+16*1024**2:
            raise OSError('space')
        with tempfile.NamedTemporaryFile(dir=self.root,delete=False) as f:
            tmp=Path(f.name)
        try:
            with closing(readonly(self.db)) as src, closing(sqlite3.connect(tmp)) as dest:
                src.backup(dest)
                inspect(dest)
            name=f'{kind}-{datetime.now():%Y%m%d-%H%M%S}-{digest(tmp)}.sqlite3'
            os.replace(tmp,self.root/name)
            self.record(kind+' backup verified')
            return name
        finally:
            tmp.unlink(missing_ok=True)

    def daily(self):
        try:
            today=datetime.now().strftime('daily-%Y%m%d-')
            for p in self.files():
                if p.name.startswith(today) and digest(p)==NAME.fullmatch(p.name)[3]:
                    return True
            self.save('daily')
            good=[p for p in self.files() if p.name.startswith('daily-') and digest(p)==NAME.fullmatch(p.name)[3]]
            for p in good[7:]:
                p.unlink()
            return True
        except Exception as e:
            self.record('Daily backup failed '+type(e).__name__)
            return False

    def queue(self,name):
        self.verify(name)
        with self.pending.open('x',encoding='ascii') as f:
            f.write(name)
        self.record('Restore scheduled')

    def apply(self):
        if not self.pending.is_file():
            return ''
        try:
            name=self.pending.read_text('ascii')
            self.pending.unlink()
            self.verify(name)
            safety=self.save('safety')
            self.verify(safety)
            self.verify(name)
            with closing(readonly(self.root/name)) as src, closing(sqlite3.connect(self.db)) as dst:
                src.backup(dst)
                inspect(dst)
            status='Restore complete. Previous state saved as a safety backup.'
        except Exception as e:
            status='Restore unsuccessful. Check database and backup integrity. '+type(e).__name__
        self.record(status)
        return status

    def report(self):
        with closing(readonly(self.db)) as c:
            counts=inspect(c)[1]
        space=shutil.disk_usage(self.db.parent).free
        files=self.files()
        return dict(counts=counts,free=space//2**20,low=space<self.db.stat().st_size*2+16*1024**2,
            copies=[dict(name=p.name,label=p.name.split('-')[0],size=p.stat().st_size,
                stamp=datetime.fromtimestamp(p.stat().st_mtime).strftime('%Y-%m-%d %H:%M:%S')) for p in files],
            pending=self.pending.read_text('ascii') if self.pending.exists() else '',
            recent=self.log.read_text('utf8').splitlines()[-8:] if self.log.exists() else [])
