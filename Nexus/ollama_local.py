"""Запускает отдельную службу только при свободном порте."""

import os
import socket
import subprocess

with socket.socket() as s:
    if s.connect_ex(("127.0.0.1", 11434)) == 0:
        raise SystemExit(
            "Остановите работающую службу Ollama в трее или проверьте её /api/status"
        )
env = dict(os.environ, OLLAMA_NO_CLOUD="1", OLLAMA_HOST="127.0.0.1:11434")
raise SystemExit(subprocess.call(["ollama", "serve"], env=env))
