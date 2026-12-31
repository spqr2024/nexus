"""Build from verified CPython embeddable archive, Windows wheels and application ZIP."""

import os, sys, subprocess, zipfile, shutil
from pathlib import Path

build = Path.cwd()
src = Path(__file__).resolve().parent
shutil.copy(src / "setup.go", build / "setup.go")
with zipfile.ZipFile("payload.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=6) as out:
    for file in [
        Path("runtime.zip"),
        *sorted(Path("wheels").glob("*.whl")),
        Path("../../output/Nexus-3.1.1.zip"),
    ]:
        with zipfile.ZipFile(file) as z:
            for name in z.namelist():
                if name.endswith("/") or name.endswith("._pth"):
                    continue
                data = z.read(name)
                if file.name == "Nexus-3.1.1.zip":
                    name = name.removeprefix("Nexus/")
                    if name == "core/ai.py":
                        assert b"127.0.0.1:11434" in data or b"127.0.0.1:11439" in data
                        data = data.replace(b"127.0.0.1:11434", b"127.0.0.1:11439")
                if name == "core/tests.py":
                    data = data.replace(b"11434", b"11439")
                if name == "core/management/commands/worker.py":
                    data = data.replace(b"17843", b"17849")
                out.writestr(name, data)
    out.writestr("python313._pth", "python313.zip\n.\n")
    out.write(src / "desktop.py", "desktop.py")
    out.write(src / "nexus.ico", "nexus.ico")
    out.write(src / "retention.py", "retention.py")
import json, hashlib, io

catalog = {"versions": {}, "files": {}}


def inventory(z, version):
    for key in z.namelist():
        if key.endswith("/"):
            continue
        h = hashlib.sha256(z.read(key)).hexdigest()
        hashes = catalog["files"].setdefault(key, [])
        if h not in hashes:
            hashes.append(h)
        if key == "core/templates/app.html":
            catalog["versions"][h] = version


for v in ["1.0", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "1.14", "1.15", "1.16", "1.17", "1.18", "1.19", "1.20","2.0","2.1","2.1.1","3.0","3.0.1"]:
    binary = (
        build
        / "../../output"
        / ("Nexus-Setup" + ("" if v == "1.0" else "-" + v) + ".exe")
    ).read_bytes()
    start = 0
    while True:
        start = binary.index(b"PK\x05\x06", start) + 4
        try:
            z = zipfile.ZipFile(io.BytesIO(binary[: start + 18]))
        except zipfile.BadZipFile:
            continue
        if "desktop.py" in z.namelist():
            break
    inventory(z, v)
for v in ["1.1", "1.1.1"]:
    inventory(zipfile.ZipFile(build / "../../output" / f"Nexus-Search-{v}.zip"), v)
with zipfile.ZipFile("payload.zip", "a", zipfile.ZIP_DEFLATED) as z:
    inventory(z, "3.1.1")
    z.writestr("release-files.json", json.dumps(catalog, sort_keys=True))
env = dict(
    os.environ,
    GO111MODULE="off",
    GOOS="windows",
    GOARCH="amd64",
    CGO_ENABLED="0",
    GOCACHE=str(build / "gocache"),
    GOTELEMETRY="off",
    GOPATH=str(build / "gopath"),
)
subprocess.run(
    [
        str(build / "tools/rsrc"),
        "-arch",
        "amd64",
        "-manifest",
        str(src / "installer.manifest"),
        "-ico",
        str(src / "nexus.ico"),
        "-o",
        "resources.syso",
    ],
    check=True,
)
subprocess.run(
    [
        str(build / "go/bin/go"),
        "build",
        "-ldflags=-s -w",
        "-trimpath",
        "-o",
        "../../output/Nexus-Setup-3.1.1.exe",
        ".",
    ],
    env=env,
    check=True,
)
