import os
import subprocess
import sys
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
cmd = [sys.executable, "manage.py"]
subprocess.check_call(cmd + ["migrate"])
worker = subprocess.Popen(cmd + ["worker"])
try:
    subprocess.call(cmd + ["runserver", "127.0.0.1:8000", "--noreload"])
finally:
    worker.terminate()
    worker.wait()
