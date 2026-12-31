"""Nexus desktop credential, scoped to the current Windows user."""
import os, re, subprocess, sys, webbrowser
from pathlib import Path

URL=os.getenv('NEXUS_FUNCTION_URL','').rstrip('/')
PROJECT = re.fullmatch(r'https://([a-z0-9]{20})\.supabase\.co/functions/v1/nexus', URL)
PANEL = f'https://supabase.com/dashboard/project/{PROJECT[1]}/functions/secrets' if PROJECT else ''
BASE=r"""
$ErrorActionPreference='Stop'
$folder=Join-Path $env:LOCALAPPDATA 'Nexus-4-Source'
$file=Join-Path $folder 'github-demo.dpapi'
"""
CREATE=r"""
[void][IO.Directory]::CreateDirectory($folder)
if (!(Test-Path -LiteralPath $file)) {
  $buf=New-Object byte[] 32
  $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
  try {$rng.GetBytes($buf)} finally {$rng.Dispose()}
  $raw=[BitConverter]::ToString($buf).Replace('-','').ToLowerInvariant()
  $enc=ConvertFrom-SecureString (ConvertTo-SecureString $raw -AsPlainText -Force)
  $stream=[IO.File]::Open($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
  try {$bytes=[Text.Encoding]::ASCII.GetBytes($enc);$stream.Write($bytes,0,$bytes.Length)} finally {$stream.Dispose()}
}
"""
READ=r"""
$sec=ConvertTo-SecureString ([IO.File]::ReadAllText($file))
$key=([Net.NetworkCredential]::new('nexus',$sec)).Password
if ($key -cnotmatch '^[a-f0-9]{64}$') {throw 'Invalid format'}
"""
def run(script):
    shell=Path(os.environ['SystemRoot'])/'System32'/'WindowsPowerShell'/'v1.0'/'powershell.exe'
    result=subprocess.run([str(shell),'-NoProfile','-NonInteractive','-STA','-Command',BASE+script],
                          capture_output=True,timeout=20,creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode: raise ValueError('Windows credential unavailable')
    return result.stdout.decode('ascii').strip()

def key():
    if os.name!='nt' or not (Path(os.environ['LOCALAPPDATA'])/'Nexus-4-Source'/'github-demo.dpapi').is_file():
        return None
    try: result=run(READ+'[Console]::Write($key)')
    except subprocess.TimeoutExpired: return None
    if not re.fullmatch('[a-f0-9]{64}',result): raise ValueError()
    return result

def setup():
    if not PANEL: raise ValueError("Configure your own project first")
    print('Nexus 4.0  |  Подключение Windows к облаку')
    print('Будет скопирован ключ этого компьютера. Не отправляйте его в чат.')
    run(CREATE+READ+'Set-Clipboard -Value $key')
    print('В Supabase добавьте секрет NEXUS_DESKTOP_KEY. В поле Value нажмите Ctrl+V и сохраните.')
    print(PANEL)
    try:
        webbrowser.open(PANEL)
        input('После сохранения нажмите Enter для проверки. ')
    finally:
        run(READ+"if ((Get-Clipboard -Raw) -eq $key) {Set-Clipboard -Value ' '}")
    import requests
    with requests.Session() as s:
        s.trust_env=False
        r=s.post(URL+'/report',json={},headers={'x-nexus-key':key()},allow_redirects=False,timeout=(5,15))
        if r.status_code!=200:
            print('Сервер вернул HTTP',r.status_code,'. Проверьте секрет и повторите подключение.')
            return 1
        report=r.json()
        print('Доступ подтверждён. Карточек в подборке:',len(report['jobs']))
        print('Telegram:', 'включён' if report['linked'] and report['alerts'] else 'уведомления отключены')
    return 0

if __name__=='__main__':
    try: sys.exit(setup())
    except Exception:
        print('Не удалось проверить подключение. Проверьте доступ к сети и Windows PowerShell. Повторите Connect-Cloud.cmd.')
        sys.exit(1)
