"""Windows installer and one-click launcher. Runs inside the private CPython distribution."""

import ctypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import socket
import subprocess as sp
import sys
import tempfile
import time
import traceback
import webbrowser
import zipfile

import requests

APP = Path(__file__).resolve().parent
ROOT = APP.parent
DB = ROOT / "nexus.sqlite3"
VERSION = "0.40.24"
ARCHIVE = "ollama-windows-amd64.zip"
URL = f"https://github.com/ollama/ollama/releases/download/v{VERSION}/{ARCHIVE}"
SHA = "facd06d85ff7375a14e8f32a0b32295357a8325500090b7768ab3d3b05dbda7d"
ENGINE = ROOT / ("ollama-" + VERSION)
OLLAMA = ENGINE / "ollama.exe"
BASE = "http://127.0.0.1:11439/api/"
SITE = "http://127.0.0.1:18763/"
EMBED = "qwen3-embedding:0.6b"
SIZES = {"qwen3:4b": 2.5, "qwen3:1.7b": 1.4, "qwen3:0.6b": 0.53}
LOCAL = requests.Session()
LOCAL.trust_env = False
children = []
logs = []


def select_model(ram, free, cpu, vram):
    if ram >= 11.5 and free >= 5 and (cpu >= 4 or vram >= 5):
        return "qwen3:4b"
    if ram >= 7.4 and free >= 3.2 and cpu >= 2:
        return "qwen3:1.7b"
    if ram >= 5.5 and free >= 2:
        return "qwen3:0.6b"
    return None


def powershell(script):
    exe = (
        Path(os.environ["SystemRoot"])
        / "System32/WindowsPowerShell/v1.0/powershell.exe"
    )
    return sp.check_output(
        [
            str(exe),
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "$ErrorActionPreference='Stop';[Console]::OutputEncoding=[Text.Encoding]::UTF8;"
            + script,
        ],
        encoding="utf-8-sig",
        timeout=40,
    ).strip()


def hardware():
    memory = (ctypes.c_ulonglong * 8)()
    memory[0] = 64
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(memory)):
        raise OSError("Не удалось прочесть объём памяти")
    ram, free = [memory[i] / 2**30 for i in (1, 2)]
    cpu = os.cpu_count() or 1
    gpu = "не определена"
    vram = 0
    try:
        gpu = (
            powershell("(Get-CimInstance Win32_VideoController).Name -join ', '") or gpu
        )
        smi = Path(os.environ["SystemRoot"]) / "System32/nvidia-smi.exe"
        if smi.exists():
            lines = sp.check_output(
                [str(smi), "--query-gpu=memory.total", "--format=csv,noheader,nounits"],
                timeout=8,
            ).splitlines()
            vram = max(map(int, lines)) / 1024
    except Exception:
        pass
    print(
        f"CPU · {cpu} потоков | RAM · {ram:.1f} ГиБ, доступно {free:.1f} | GPU · {gpu}"
    )
    if vram:
        print(f"Видеопамять NVIDIA · {vram:.1f} ГиБ")
    return select_model(ram, free, cpu, vram)


def download(force=False):
    if OLLAMA.is_file() and not force:
        return
    file = ROOT / (ARCHIVE + ".part")
    for attempt in range(3):
        try:
            offset = file.stat().st_size if file.exists() else 0
            if offset != 1784363396:
                headers = {"Range": f"bytes={offset}-"} if offset else {}
                with requests.get(
                    URL, stream=True, timeout=(15, 90), headers=headers
                ) as r:
                    if r.status_code == 416:
                        file.unlink(missing_ok=True)
                        continue
                    r.raise_for_status()
                    with file.open("ab" if r.status_code == 206 else "wb") as out:
                        for chunk in r.iter_content(1024 * 1024):
                            out.write(chunk)
                            print(
                                f"\rOllama · {out.tell() / 17843633.96:.1f}%   ",
                                end="",
                                flush=True,
                            )
            print("\nПроверка SHA-256 Ollama…")
            with file.open("rb") as src:
                actual = hashlib.file_digest(src, "sha256").hexdigest()
            if actual != SHA:
                file.unlink()
                raise ValueError("Контрольная сумма архива Ollama не совпала")
            break
        except (requests.RequestException, ValueError):
            if attempt == 2:
                raise
            time.sleep(3)
    else:
        raise RuntimeError("Ошибка загрузки Ollama")
    print("Распаковка Ollama…")
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        with zipfile.ZipFile(file) as z:
            z.extractall(temp)
        exe = next(Path(temp).rglob("ollama.exe"))
        saved=ROOT / ("ollama-previous-"+str(time.time_ns()))
        if ENGINE.exists():
            ENGINE.rename(saved)
        try:
            exe.parent.rename(ENGINE)
        except Exception:
            if saved.exists():
                saved.rename(ENGINE)
            raise
    file.unlink()


def spawn(name, args):
    log = (ROOT / (name + ".log")).open("ab")
    logs.append(log)
    child = sp.Popen(
        args, stdout=log, stderr=sp.STDOUT, cwd=APP, creationflags=sp.CREATE_NO_WINDOW
    )
    if not ctypes.windll.kernel32.AssignProcessToJobObject(
        group, ctypes.c_void_p(int(child._handle))
    ):
        child.terminate()
        raise OSError("Не удалось создать группу локальных процессов")
    children.append(child)
    return child


def busy(port):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


def ready(child, url, name):
    for _ in range(90):
        if child.poll() is not None:
            break
        try:
            r = LOCAL.get(url, timeout=2, allow_redirects=False)
            if r.status_code == 200:
                return r
        except requests.RequestException:
            pass
        time.sleep(0.5)
    raise RuntimeError(f"Служба не запустилась. См. {ROOT / (name + '.log')}")


def start_ai():
    if busy(11439):
        raise RuntimeError("Порт 11439 занят. Закройте предыдущий запуск Nexus.")
    os.environ.update(
        OLLAMA_HOST="127.0.0.1:11439",
        OLLAMA_NO_CLOUD="1",
        OLLAMA_NUM_PARALLEL="1",
        OLLAMA_MAX_LOADED_MODELS="1",
        OLLAMA_MODELS=str(ROOT / "models"),
    )
    child = spawn("ollama", [str(OLLAMA), "serve"])
    result = ready(child, BASE + "status", "ollama").json()
    if result.get("cloud", {}).get("disabled") is not True:
        raise RuntimeError("Локальный режим Ollama не подтверждён")


def pull(name):
    print("Установка модели", name)
    with LOCAL.post(
        BASE + "pull",
        json={"model": name, "stream": True},
        timeout=(10, 600),
        stream=True,
        allow_redirects=False,
    ) as r:
        r.raise_for_status()
        status = ""
        for line in r.iter_lines():
            if not line:
                continue
            item = json.loads(line)
            if "error" in item:
                raise RuntimeError(
                    "Сбой загрузки " + name + " · " + item["error"][:180]
                )
            status = item.get("status")
            if item.get("total"):
                print(
                    f"\r{name} · {100 * item.get('completed', 0) / item['total']:.1f}%   ",
                    end="",
                    flush=True,
                )
        if status != "success":
            raise RuntimeError("Незавершённая загрузка " + name)
    print()


def shortcut(folder=None, target=APP, name="Nexus.lnk", read=False):
    """IShellLinkW + IPersistFile. Resolve redirected Desktop through the shell."""
    from uuid import UUID

    ptr = ctypes.c_void_p
    out = ctypes.byref
    text = ctypes.c_wchar_p
    ole = ctypes.OleDLL("ole32")

    def guid(value):
        return UUID(value).bytes_le

    def call(obj, index, types, *args):
        table = ctypes.cast(obj, ctypes.POINTER(ctypes.POINTER(ptr))).contents
        func = ctypes.WINFUNCTYPE(ctypes.c_long, ptr, *types)(table[index])
        code = func(obj, *args)
        if code < 0:
            raise OSError(f"Shell HRESULT {code:#x}")

    if folder is None:
        path = ctypes.create_unicode_buffer(32768)
        if ctypes.windll.shell32.SHGetFolderPathW(None, 16, None, 0, path) != 0:
            raise OSError("Не найдена папка рабочего стола")
        folder = Path(path.value)
    dest = folder / name
    final = dest
    dest = folder / ("Nexus-" + str(os.getpid()) + ".lnk")
    shell = ptr()
    file = ptr()
    ole.CoInitialize(None)
    try:
        ole.CoCreateInstance(
            guid("00021401-0000-0000-c000-000000000046"),
            None,
            1,
            guid("000214f9-0000-0000-c000-000000000046"),
            out(shell),
        )
        call(shell, 20, [text], str(target / "python.exe"))
        call(shell, 9, [text], str(target))
        mode="repair" if name=="Nexus-Repair-AI.lnk" else "launch"
        call(shell, 11, [text], f'"{target / "desktop.py"}" {mode}')
        call(shell, 7, [text], "Nexus")
        call(shell, 17, [text, ctypes.c_int], str(target / "nexus.ico"), 0)
        call(
            shell,
            0,
            [ctypes.c_char_p, ptr],
            guid("0000010b-0000-0000-c000-000000000046"),
            out(file),
        )
        if read:
            call(file, 5, [text, ctypes.c_uint], str(final), 0)
            buf = ctypes.create_unicode_buffer(32768)
            call(
                shell,
                3,
                [text, ctypes.c_int, ptr, ctypes.c_uint],
                buf,
                len(buf),
                None,
                4,
            )
            path = Path(buf.value)
            if path.name.lower() != "python.exe" or path.parent.parent != ROOT:
                raise ValueError("Unknown shortcut target")
            return path.parent
        call(file, 6, [text, ctypes.c_int], str(dest), 1)
    finally:
        if file:
            call(file, 2, [])
        if shell:
            call(shell, 2, [])
        ole.CoUninitialize()
    if not dest.is_file():
        raise OSError("Не удалось создать ярлык")
    if final.exists() and name == "Nexus.lnk":
        shutil.copy2(final, APP / "Nexus-previous.lnk")
    os.replace(dest, final)
    print("Ярлык ·", final)


def service_group():
    """End only the private child services when the launcher console closes."""
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateJobObjectW.restype = ctypes.c_void_p
    handle = ctypes.c_void_p(kernel.CreateJobObjectW(None, None))
    # JOBOBJECT_EXTENDED_LIMIT_INFORMATION, AMD64. Kill-on-close at offset 16.
    limits = (ctypes.c_uint32 * 36)()
    limits[4] = 0x2000
    if not handle or not kernel.SetInformationJobObject(
        handle, 9, ctypes.byref(limits), 144
    ):
        raise ctypes.WinError(ctypes.get_last_error())
    return handle


def manage(*args):
    sp.run([sys.executable, str(APP / "manage.py"), *args], cwd=APP, check=True)


def verify_db(conn):
    if conn.execute("PRAGMA integrity_check").fetchall()!=[("ok",)] or conn.execute("PRAGMA foreign_key_check").fetchone():
        raise RuntimeError("Database integrity or foreign key failure")


def prepare_db():
    import tempfile
    from contextlib import closing
    if not DB.is_file():
        manage("migrate","--noinput")
        manage("check")
        return
    if shutil.disk_usage(ROOT).free < 4*DB.stat().st_size+64*2**20:
        raise RuntimeError("Недостаточно места для проверки и копирования базы")
    backup=ROOT / ("backup-3.1.1-"+str(time.time_ns())+".sqlite3")
    with closing(sqlite3.connect(DB)) as live, tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        generation=live.execute("pragma data_version").fetchone()
        stage=Path(tmp)/"stage.sqlite3"
        with closing(sqlite3.connect(backup)) as copy, closing(sqlite3.connect(stage)) as trial:
            live.backup(copy)
            verify_db(copy)
            tables={r[0] for r in copy.execute("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'core_%'")}
            if not {"core_profile","core_event","core_deal","core_job"} <= tables:
                raise RuntimeError("Неизвестный формат базы")
            copy.backup(trial)
        print("Копия базы",backup)
        env=dict(os.environ,NEXUS_DB=str(stage))
        for args in (["migrate","--noinput"],["check"]):
            sp.run([sys.executable,str(APP/"manage.py"),*args],cwd=APP,env=env,check=True)
        with closing(sqlite3.connect(stage)) as trial:
            verify_db(trial)
            trial.execute("ATTACH DATABASE ? AS original",(str(backup),))
            for table in tables:
                name='"'+table.replace('"','""')+'"'
                for left,right in (("main","original"),("original","main")):
                    if trial.execute(f"SELECT * FROM {left}.{name} EXCEPT SELECT * FROM {right}.{name} LIMIT 1").fetchone():
                        raise RuntimeError("Данные изменились при миграции")
        if generation!=live.execute("pragma data_version").fetchone():
            raise RuntimeError("База изменилась. Повторите обновление")
        # Only additive atomic migration 0002. Never replace a live DB with a snapshot.
        manage("migrate","--noinput")
        verify_db(live)
        manage("check")


def configure(gen):
    import django

    django.setup()
    from core.models import Profile, Job
    from django.db import transaction

    with transaction.atomic():
        p = Profile.objects.get_or_create(pk=1)[0]
        if p.gen != gen:
            Job.objects.exclude(ai={}).update(ai={})
        if p.emb != EMBED:
            p.search = {}
            Job.objects.exclude(vector={}).update(vector={})
        p.gen, p.emb = gen, EMBED
        p.save()


def install_ai(gen, repair=False):
    from core.ai import Ollama, local

    def confirm(size):
        if shutil.disk_usage(ROOT if ROOT.exists() else Path.cwd()).free < (size*2+0.5)*10**9:
            raise RuntimeError("Недостаточно места")
        if input(f"Загрузка до {size:.2f} ГБ. Введите YES для согласия: ").strip()!="YES":
            raise RuntimeError("Загрузка отменена")
    if repair:
        confirm(1.79+0.64+SIZES[gen])
        download(force=True)
    try:
        start_ai()
    except FileNotFoundError:
        if repair or OLLAMA.exists():
            raise
        confirm(1.79)
        download()
        start_ai()
    missing=[EMBED,gen] if repair else [n for n in (EMBED,gen) if n not in local()]
    if missing and not repair:
        confirm(sum(0.64 if n==EMBED else SIZES[n] for n in missing))
    for name, kind in [(EMBED, "embedding"), (gen, "completion")]:
        if name in missing:
            pull(name)
        model = Ollama(name, kind)
        print("Проверка", name)
        if name == EMBED:
            model.embed(["Тест"])
        else:
            fmt = {
                "type": "object",
                "properties": {"ok": {"type": "boolean"}},
                "required": ["ok"],
            }
            answer = model.chat({"body": "Return ok true"}, fmt, "English")
            if type(answer.get("ok")) is not bool:
                raise RuntimeError("Ошибка теста JSON")
    print("Обе модели готовы.")


def snapshot_gen():
    with sqlite3.connect(DB.as_uri()+"?mode=ro",uri=True) as con:
        row=con.execute("SELECT gen,emb FROM core_profile WHERE id=1").fetchone()
    if row and (row[0] not in SIZES or row[1]!=EMBED):
        raise RuntimeError("Custom models detected. No changes made.")
    return row[0] if row else "qwen3:1.7b"


def main():
    global group, ROOT, DB
    group = service_group()
    os.chdir(APP)
    os.environ.update(NEXUS_DB=str(DB), DJANGO_SETTINGS_MODULE="settings")
    if sys.argv[1:] == ["test"]:
        ROOT = APP
        DB = APP / "self-test.sqlite3"
        os.environ["NEXUS_DB"] = str(DB)
        manage("migrate", "--noinput")
        manage("test", "core")
        configure("qwen3:1.7b")
        from core.models import Profile

        Profile.objects.filter(pk=1).update(data={"skills": "test"})
        prepare_db()
        assert Profile.objects.get(pk=1).data == {"skills": "test"}
        assert next(ROOT.glob("backup-*.sqlite3")).is_file()
        assert select_model(16, 9, 8, 0) == "qwen3:4b"
        assert select_model(8, 4, 4, 0) == "qwen3:1.7b"
        assert select_model(6, 2.5, 4, 0) == "qwen3:0.6b"
        assert select_model(4, 1, 2, 0) is None
        shortcut(APP)
        shortcut(APP)
        assert (APP / "Nexus-previous.lnk").is_file()
        print("Проверка ПК", hardware())
        server = spawn(
            "selftest",
            [sys.executable, "manage.py", "runserver", "127.0.0.1:18764", "--noreload"],
        )
        assert (
            "<title>Nexus" in ready(server, "http://127.0.0.1:18764/", "selftest").text
        )
        print("SELF-TEST OK")
        return
    if sys.getwindowsversion().build < 19045:
        raise RuntimeError("Требуется Windows 10 22H2 или Windows 11 x64")
    installing = sys.argv[1:] == ["install"]
    if installing:
        print("Установка для текущего пользователя ·", ROOT)
    if busy(18763):
        if not installing:
            r = LOCAL.get(SITE, timeout=5, allow_redirects=False)
            if r.status_code == 200 and "<title>Nexus" in r.text:
                webbrowser.open(SITE+"overview")
                return
        raise RuntimeError("Порт 18763 занят. Закройте запущенный Nexus.")
    if busy(17849):
        raise RuntimeError("Порт 17849 занят")
    import msvcrt
    global instance_lock
    instance_lock=(ROOT/"instance.lock").open("a+b")
    instance_lock.seek(0)
    msvcrt.locking(instance_lock.fileno(),msvcrt.LK_NBLCK,1)
    if sys.argv[1:] == ["repair"]:
        if busy(11439):
            raise RuntimeError("Остановите Ollama Nexus перед восстановлением")
        gen=snapshot_gen()
        install_ai(gen, repair=input("FULL для полной переустановки, Enter для диагностики: ").strip()=="FULL")
        return
    from core.recovery import Vault
    vault=Vault(DB)
    if installing and vault.pending.exists():
        raise RuntimeError("Сначала завершите или отмените восстановление в текущей версии")
    if not installing and vault.pending.exists():
        os.environ["NEXUS_RESTORE_STATUS"]=vault.apply()
        print(os.environ["NEXUS_RESTORE_STATUS"])
    from windows.health import check, snapshot
    started=time.monotonic()
    before=snapshot(DB) if DB.is_file() else None
    health=ROOT/("health-"+APP.name+".txt")
    os.environ["NEXUS_HEALTH"]=str(health)
    updating = installing and DB.is_file()
    if updating:
        print("Nexus 3.1.1 · обновление с сохранением базы и настроек")
        prepare_db()
    if installing and not updating:
        gen = hardware()
        space = shutil.disk_usage(ROOT).free / 2**30
        print(f"Свободно на диске · {space:.1f} ГиБ")
        if gen:
            print(
                f"Модели · {gen} и {EMBED}. Загрузка до {SIZES[gen] + 0.64 + (0 if OLLAMA.exists() else 1.79):.2f} ГБ."
            )
        if space < 1:
            raise RuntimeError("Недостаточно места на диске")
        prepare_db()
        if gen and space >= (12 if not OLLAMA.exists() else 4):
            configure(gen)
            try:
                install_ai(gen)
            except Exception as exc:
                print("AI пока недоступен:", exc)
                print(
                    "Проверьте интернет и свободную память. Для повтора используйте Nexus-Repair-AI.lnk в папке Nexus."
                )
        else:
            print(
                "Доступен базовый режим. Для AI освободите память и место, затем запустите Nexus-Repair-AI.lnk в папке Nexus."
            )
    elif OLLAMA.exists():
        try:
            start_ai()
        except Exception as exc:
            print("AI недоступен:", exc)
    elif not installing:
        print("Для установки AI запустите Nexus-Repair-AI.lnk в папке Nexus.")
    print("Открываю Nexus ·", SITE)
    report = ROOT / ("cleanup-" + APP.name + ".txt")
    os.environ["NEXUS_REPORT"] = str(report)
    if not vault.daily():
        print("CHECK · Automatic backup failed. Open Recovery.")
    next_backup=time.monotonic()+3600
    def start_worker():
        marker=ROOT/("ready-"+str(time.time_ns()))
        os.environ["NEXUS_WORKER_READY"]=str(marker)
        child=spawn("worker", [sys.executable, "manage.py", "worker"])
        for _ in range(120):
            if child.poll() is not None:
                break
            if marker.is_file():
                marker.unlink()
                return child
            time.sleep(0.25)
        raise RuntimeError("Worker failed startup check. See worker.log")
    server = spawn(
        "web",
        [sys.executable, "manage.py", "runserver", "127.0.0.1:18763", "--noreload"],
    )
    response=ready(server, SITE+"sources", "web")
    if "Nexus 3.1.1" not in response.text or (before and snapshot(DB)!=before):
        raise RuntimeError("Ошибка проверки версии или профиля")
    if not updating:
        worker=start_worker()
        if installing:
            shortcut()
            shortcut(ROOT,name="Nexus-Repair-AI.lnk")
    if updating:
        entries = [time.strftime("%Y-%m-%d %H:%M:%S"), "Current 3.1.1 · " + APP.name,
                   "Before cleanup · " + ", ".join(sorted(x.name for x in ROOT.glob("app-*") if x != APP)),
                   "SQLite backup verified before upgrade"]
        def record(message):
            entries.append(message)
            print(message)
        previous = None
        try:
            from retention import inspect_app, prune

            catalog = json.loads(
                (APP / "release-files.json").read_text(encoding="utf8")
            )
            candidate = shortcut(read=True)
            version = inspect_app(candidate, catalog, APP)[0]
            if version == "3.1.1" and (ROOT / "Nexus-Rollback.lnk").exists():
                candidate = shortcut(ROOT, name="Nexus-Rollback.lnk", read=True)
                inspect_app(candidate, catalog, APP)
            shortcut(ROOT, target=candidate, name="Nexus-Rollback.lnk")
            if shortcut(ROOT, name="Nexus-Rollback.lnk", read=True) != candidate:
                raise ValueError("Rollback verification failed")
            previous = candidate
        except Exception as exc:
            raise RuntimeError("Проверка отката не пройдена. Основной ярлык не изменён.") from exc
        try:
            shortcut()
            if shortcut(read=True)!=APP:
                raise RuntimeError("Shortcut verification failed")
            shortcut(ROOT,name="Nexus-Repair-AI.lnk")
            worker=start_worker()
        except Exception:
            shortcut(target=previous)
            raise
        if previous is not None:
            try:
                if shortcut(read=True) != APP:
                    raise ValueError("Shortcut verification failed")
                prune(ROOT, APP, previous, log=record)
            except Exception as exc:
                record("Cleanup skipped · " + str(exc))
        try:
            entries.append("After cleanup · " + ", ".join(sorted(x.name for x in ROOT.glob("app-*"))))
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf8", dir=ROOT, delete=False) as f:
                f.write("\n".join(entries))
            os.replace(f.name, report)
        except OSError as exc:
            print("Cannot save cleanup report", exc)
        print("Nexus 3.1.1 · обновление завершено")
    try:
        status=check(DB,before,worker,LOCAL.get,SITE,BASE,
                     lambda: shortcut(ROOT,name="Nexus-Rollback.lnk",read=True),APP,started)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf8", dir=ROOT, delete=False) as f:
            f.write(status)
        os.replace(f.name,health)
        print(status)
    except Exception:
        print("Startup report unavailable")
    webbrowser.open(SITE+"overview")
    print("Nexus запущен. Для остановки нажмите Ctrl+C в этом окне.")
    while server.poll() is None and worker.poll() is None:
        if time.monotonic()>=next_backup:
            vault.daily()
            next_backup=time.monotonic()+3600
        time.sleep(1)
    raise RuntimeError("Проверьте web.log и worker.log")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception:
        traceback.print_exc()
        if sys.argv[1:] in (["launch"],["repair"]):
            input("Нажмите Enter для выхода")
        sys.exit(1)
    finally:
        for child in reversed(children):
            if child.poll() is None:
                child.terminate()
        for log in logs:
            log.close()
