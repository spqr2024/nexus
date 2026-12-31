import os
import sqlite3
import sys
from pathlib import Path

if len(sys.argv) != 3 or sys.argv[1] not in ["save", "restore"]:
    sys.exit("python backup.py save|restore FILE")
root = Path(__file__).resolve().parent
db = Path(os.getenv("NEXUS_DB", root / "nexus.sqlite3"))
file = Path(sys.argv[2])
source, dest = (db, file) if sys.argv[1] == "save" else (file, db)
if not source.is_file():
    sys.exit("Нет исходной базы")
dest.touch(exist_ok=False)
with sqlite3.connect(source) as src, sqlite3.connect(dest) as target:
    src.backup(target)
    if target.execute("pragma integrity_check").fetchone() != ("ok",):
        sys.exit("Ошибка целостности")
src.close()
target.close()
os.environ.update(DJANGO_SETTINGS_MODULE="settings", NEXUS_DB=str(dest.resolve()))
import django

django.setup()
from core.models import Profile, Task
from core.sources import Source, purge

purge()
if sys.argv[1] == "restore":
    Source.objects.update(schedule=False, pending=False)
    Profile.objects.update(paused=True)
    Task.objects.filter(state="В работе").update(state="Очередь")
with sqlite3.connect(dest) as db:
    db.execute("vacuum")
print(dest)
