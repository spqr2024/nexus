"""Run a separate, single-user Nexus pilot without changing the installed client."""
import os
import subprocess
import sys
import time
import webbrowser
from pathlib import Path
from wsgiref.simple_server import make_server

def main(window=None):
    import threading
    if sys.stderr is None: sys.stderr=open(os.devnull,"w")
    if sys.stdout is None: sys.stdout=open(os.devnull,"w")
    base=Path(__file__).resolve().parent
    os.chdir(base)
    data=Path(os.environ.get('LOCALAPPDATA',str(Path.home()))) / 'Nexus-4-Source'
    data.mkdir(exist_ok=True,parents=True)
    os.environ['NEXUS_DB']=str(data/'pilot.sqlite3')
    os.environ["NEXUS_PILOT"]="1"
    os.environ['DJANGO_SETTINGS_MODULE']='settings'
    for key in ['NEXUS_HEALTH','NEXUS_REPORT','NEXUS_WORKER_READY','NEXUS_RESTORE_STATUS']:
        os.environ.pop(key,None)
    from django.core.wsgi import get_wsgi_application
    from django.core.management import call_command
    app=get_wsgi_application()
    with make_server('127.0.0.1',18764,app) as server:
        from core.recovery import Vault
        vault=Vault(data/'pilot.sqlite3')
        if vault.pending.exists():
            os.environ['NEXUS_RESTORE_STATUS']=vault.apply()
        call_command('migrate',interactive=False,verbosity=0)
        vault.daily()
        cmd=[sys.executable,str(base/'manage.py'),'worker']
        from core.cloud import sync_loop,_sync_wake
        stop=threading.Event()
        child=subprocess.Popen(cmd)
        sync=threading.Thread(target=sync_loop,args=(stop,),daemon=True,name='JournalSync')
        sync.start()
        try:
            time.sleep(.45)
            if child.poll() is not None:raise RuntimeError('Worker unavailable')
            url='http://127.0.0.1:18764/monitoring'
            print('Nexus 4.0 Pilot | '+url+' | Ctrl+C to exit',flush=True)
            if window: threading.Thread(target=window,args=(server,),daemon=True).start()
            elif '--no-browser' not in sys.argv:webbrowser.open(url)
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            stop.set()
            _sync_wake.set()
            sync.join(timeout=2)
            child.terminate()
            child.wait()
if __name__=='__main__':
    main()
