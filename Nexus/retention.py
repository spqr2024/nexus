"""Release inventory and conservative post-upgrade retention."""

import hashlib, json, os, re, stat
from pathlib import Path


def plain(p):
    st = p.lstat()
    if stat.S_ISLNK(st.st_mode) or getattr(st, "st_file_attributes", 0) & 0x400:
        raise ValueError("link or reparse point")
    return st


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def inspect_app(folder, catalog, current):
    if not re.fullmatch(r"app-[0-9]{1,10}", folder.name) or not stat.S_ISDIR(
        plain(folder).st_mode
    ):
        raise ValueError("not an application directory")
    files = []
    directories = []

    def walk(path):
        directories.append(path)
        for child in path.iterdir():
            st = plain(child)
            if stat.S_ISDIR(st.st_mode):
                walk(child)
            elif stat.S_ISREG(st.st_mode) and st.st_nlink == 1:
                files.append((child, st.st_size))
            else:
                raise ValueError("special file")

    walk(folder)
    names = {p.relative_to(folder).as_posix() for p, _ in files}
    template = "core/templates/app.html"
    if template not in names:
        raise ValueError("missing template")
    version = catalog["versions"].get(digest(folder / template))
    if not version:
        raise ValueError("unknown version")
    known = catalog["files"]
    required = {
        "desktop.py",
        "python.exe",
        "python313.dll",
        "manage.py",
        "settings.py",
        "core/views.py",
        "core/models.py",
        "core/ai.py",
        "core/rating.py",
        "core/queue.py",
        "python313.zip",
    }
    if not required <= names:
        raise ValueError("incomplete")
    for p, size in files:
        key = p.relative_to(folder).as_posix()
        if key == "Nexus-previous.lnk" and size < 65536:
            continue
        if key == "release-files.json" and digest(p) == digest(current / key):
            continue
        if p.parent.name == "__pycache__" and re.fullmatch(
            r"[\w-]+\.cpython-313\.pyc", p.name
        ):
            source = (
                (p.parent.parent / (p.name.split(".")[0] + ".py"))
                .relative_to(folder)
                .as_posix()
            )
            if source in known and source in names:
                continue
        if key not in known or digest(p) not in known[key]:
            raise ValueError("unexpected or modified file: " + key)
    return version, files, directories


def prune(root, current, previous, log=print):
    root, current, previous = map(Path, (root, current, previous))
    plain(root)
    if current.parent != root or previous.parent != root or previous == current:
        raise ValueError("invalid protected pair")
    catalog = json.loads((current / "release-files.json").read_text(encoding="utf8"))
    old = inspect_app(previous, catalog, current)[0]
    if not (current / "python.exe").is_file():
        raise ValueError("missing current runtime")
    log(f"Rollback version {old} · {previous.name}")
    removed = freed = 0
    for folder in root.glob("app-*"):
        if folder in (current, previous):
            continue
        try:
            version, files, dirs = inspect_app(folder, catalog, current)
            # Delete only individually verified files. Never recurse during removal.
            # Windows refuses to unlink a running interpreter.
            files.sort(key=lambda x: x[0].name != "python.exe")
            for path, size in files:
                plain(path)
                path.unlink()
                freed += size
            for path in reversed(dirs):
                path.rmdir()
            removed += 1
            log(f"Removed {version} · {folder.name}")
        except (OSError, ValueError, RecursionError) as exc:
            log(f"Skipped {folder.name} · {exc}")
    log(f"Cleanup complete · {removed} removed · {freed / 1048576:.1f} MiB")
    return removed
