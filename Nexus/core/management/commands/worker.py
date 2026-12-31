import os
import socket
import time

from django.core.management.base import BaseCommand

from core.queue import RUN, WAIT, Task, step


class Command(BaseCommand):
    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")

    def handle(self, *args, **opts):
        with socket.socket() as guard:
            guard.bind(("127.0.0.1", 17850 if os.environ.get("NEXUS_PILOT") == "1" else 17849))
            from pathlib import Path
            Task.objects.filter(state=RUN).update(state=WAIT)
            marker=os.environ.get("NEXUS_WORKER_READY")
            if marker:
                Path(marker).touch(exist_ok=False)
            while True:
                worked = step()
                if opts["once"]:
                    break
                if not worked:
                    time.sleep(2)
