"""Nexus 4 RC24(1a). Entry point of the existing per-user setup bootstrap."""
import os, sys, subprocess, ctypes, pathlib, webbrowser, threading, time, socket
from pathlib import Path
BASE=Path(__file__).resolve().parent
DATA=Path(os.environ["LOCALAPPDATA"])/'Nexus-4-Source'
URL='http://127.0.0.1:18764/monitoring'
def msg(message):
    ctypes.windll.user32.MessageBoxW(None,message,'Nexus 4.0 · RC24(1a)',0x40)
def install():
    DATA.mkdir(exist_ok=True)
    script="""$ErrorActionPreference='Stop'
$root=(Get-Location).Path
$ws=New-Object -ComObject WScript.Shell
$ln=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Nexus 4.0.lnk'))
$ln.TargetPath=Join-Path $root 'pythonw.exe'
$ln.WorkingDirectory=$root
$ln.Arguments='"'+(Join-Path $root 'desktop.py')+'" launch'
$ln.IconLocation=(Join-Path $root 'nexus.ico')+',0'
$ln.Save()"""
    subprocess.run([str(Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'),'-NoProfile','-NonInteractive','-Command',script],cwd=BASE,check=True,creationflags=subprocess.CREATE_NO_WINDOW)
    subprocess.Popen([str(BASE/'pythonw.exe'),str(BASE/'desktop.py'),'launch'],cwd=BASE)
def native():
    import json
    from core import cloud
    shell=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    script=r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationFramework
$payload=[Console]::In.ReadToEnd() | ConvertFrom-Json
[xml]$xml=@'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Title="Nexus" Width="1100" Height="740" MinWidth="830" MinHeight="550" Background="#0A1324" Foreground="#EAF3FF" FontFamily="Segoe UI" FontSize="15" WindowStartupLocation="CenterScreen">
<Window.Resources>
<Style TargetType="Button"><Setter Property="Background" Value="#244674"/><Setter Property="Foreground" Value="White"/><Setter Property="BorderThickness" Value="0"/><Setter Property="Padding" Value="16,10"/><Setter Property="Margin" Value="0,4,8,4"/><Setter Property="Cursor" Value="Hand"/></Style>
</Window.Resources>
<DockPanel Margin="24">
<StackPanel DockPanel.Dock="Top">
<DockPanel><TextBlock FontSize="28" FontWeight="Bold" Foreground="#69E6CE" Text="NEXUS    /    4.0"/>
<StackPanel Orientation="Horizontal" HorizontalAlignment="Right"><Button Name="Lang" Content="EN"/><Button Name="Reload"/><Button Name="Full"/></StackPanel></DockPanel>
<TextBlock Name="Totals" FontSize="18" Margin="0,14"/>
<DockPanel Margin="0,0,0,14"><CheckBox Foreground="#C2D9F5" DockPanel.Dock="Right" Name="Only" Margin="16,10,0,0"/><TextBlock Name="SearchLabel" Margin="0,8,12,0"/><TextBox Name="Query" Padding="10,6" Background="#152944" Foreground="White" CaretBrush="White" BorderBrush="#36587F"/></DockPanel>
<TextBlock Name="Stats" Foreground="#99BFDC" Margin="0,0,0,12"/>
</StackPanel>
<Grid><Grid.ColumnDefinitions><ColumnDefinition Width="2*"/><ColumnDefinition Width="3*"/></Grid.ColumnDefinitions>
<ListBox Name="Jobs" Background="#121F36" Foreground="#E5F0FF" BorderThickness="0" ScrollViewer.HorizontalScrollBarVisibility="Disabled" Padding="6">
<ListBox.ItemTemplate><DataTemplate><Border BorderBrush="#27405D" BorderThickness="0,0,0,1" Padding="9,14"><StackPanel><TextBlock Text="{Binding label}" FontWeight="Bold" Foreground="#69C9F5"/><TextBlock Text="{Binding title}" TextWrapping="Wrap" Margin="0,5,0,0"/></StackPanel></Border></DataTemplate></ListBox.ItemTemplate>
</ListBox>
<Border Grid.Column="1" Background="#132743" CornerRadius="16" Padding="22" Margin="16,0,0,0"><DockPanel>
<StackPanel DockPanel.Dock="Top"><TextBlock Name="Headline" FontSize="21" FontWeight="SemiBold" TextWrapping="Wrap" MaxHeight="100"/><TextBlock Name="Budget" Margin="0,12" Foreground="#7FE6CE" TextWrapping="Wrap"/><ProgressBar Name="Score" Maximum="100" Height="6" Foreground="#49D3BC" Background="#203754" BorderThickness="0"/><TextBlock Name="Hint" Margin="0,14" TextWrapping="Wrap"/></StackPanel>
<WrapPanel DockPanel.Dock="Bottom" Margin="0,12,0,0"><Button Name="Copy"/><Button Name="Open"/></WrapPanel>
<TextBox Name="Draft" AcceptsReturn="True" VerticalScrollBarVisibility="Auto" Background="#091727" Foreground="White" CaretBrush="White" Padding="14" TextWrapping="Wrap" BorderThickness="0"/>
</DockPanel></Border></Grid></DockPanel></Window>
'@
$w=[Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xml))
foreach($id in 'Jobs','Totals','Headline','Budget','Score','Hint','Copy','Open','Draft','Full','Reload','Lang','Query','SearchLabel','Only','Stats'){Set-Variable -Name $id -Value ($w.FindName($id))}
try{$w.Icon=(Join-Path (Get-Location).Path 'nexus.ico')}catch{}
$script:en=$payload.en
function L($ru,$eng){if($script:en){return $eng};return $ru}
function labels {
 $SearchLabel.Text=L 'Поиск' 'Search'
 $Only.Content=L 'Только с черновиком' 'Drafts only'
 $Stats.Text=(L 'В списке  ' 'Listed  ')+$Jobs.Items.Count+(L '     /     CRM • отправлено  ' '     /     CRM • submitted  ')+$payload.submitted+(L '     выиграно  ' '     won  ')+$payload.won+(L '     оплачено  ' '     paid  ')+$payload.paid
 $Lang.Content=L 'EN' 'RU'
 $Full.Content=L 'Все разделы' 'All tools'
 $Reload.Content=L 'Обновить' 'Refresh'
 $Copy.Content=L 'Копировать отклик' 'Copy draft'
 $Open.Content=L 'Оригинал' 'Open listing'
 $Totals.Text=if($payload.ok){(L 'Проверено  ' 'Screened  ')+$payload.total+(L '     /     Рекомендации  ' '     /     Recommended  ')+$payload.ready+(L '     /     Уточнить регион  ' '     /     Check region  ')+$payload.manual}else{L 'Облако недоступно. Откройте «Все разделы» для настройки.' 'Cloud unavailable. Open All tools to check settings.'}
 $Hint.Text=if(!$Jobs.SelectedItem){L 'Нет карточек для просмотра' 'No listings to review'}elseif($Jobs.SelectedItem.manual){L 'Проверьте регион. Отправка вручную.' 'Verify location. Send manually.'}elseif(!$Jobs.SelectedItem.ready){L 'Требуется проверка условий' 'Review conditions before applying'}else{L 'Черновик • отправка вручную' 'Draft • send manually'}
}
$script:dirty=$false
function narrow {
 $term=$Query.Text.Trim().ToLowerInvariant()
 $Jobs.ItemsSource=@($payload.rows | Where-Object {($_.label+' '+$_.title).ToLowerInvariant().Contains($term) -and (!$Only.IsChecked -or $_.draft)})
 $Jobs.SelectedIndex=0
 labels
}
$Query.Add_TextChanged({narrow})
$Only.Add_Click({narrow})
$Draft.Add_TextChanged({
 if(!$script:switching -and $Jobs.SelectedItem){
  $Jobs.SelectedItem.draft=$Draft.Text
  $script:dirty=$true
  $Copy.Content=L 'Копировать отклик' 'Copy draft'
 }
})
$w.Add_Closing({
 param($sender,$eventArgs)
 if($script:dirty){
  $prompt=L 'Изменённые черновики будут потеряны. Продолжить?' 'Edited drafts will be lost. Continue?'
  if([Windows.MessageBox]::Show($prompt,'Nexus','YesNo','Warning') -ne 'Yes'){$eventArgs.Cancel=$true;$w.Tag=$null}
 }
})
$Jobs.Add_SelectionChanged({
 $script:switching=$true
 $j=$Jobs.SelectedItem
 $Headline.Text=$j.title
 $Budget.Text=$j.money
 $Score.Value=$j.score
 $Draft.Text=[string]$j.draft
 $Draft.IsEnabled=($null -ne $j)
 $script:switching=$false
 labels
})
narrow
$Lang.Add_Click({$script:en=!$script:en;labels})
$Copy.Add_Click({if($Draft.Text){[Windows.Clipboard]::SetText($Draft.Text);$Copy.Content=L 'Скопировано' 'Copied'}})
$Open.Add_Click({if($Jobs.SelectedItem.url){[Diagnostics.Process]::Start([string]$Jobs.SelectedItem.url)|Out-Null}})
$Full.Add_Click({$w.Tag='full';$w.Close()})
$Reload.Add_Click({$w.Tag='reload';$w.Close()})
labels
$w.ShowDialog()|Out-Null
[Console]::Write(([string]$w.Tag)+'|'+$script:en)
"""
    lang=DATA/'language19.txt'
    en=lang.exists() and lang.read_text()=='en'
    while True:
        from core.models import Deal
        from django.db.models import Count
        counts=dict(Deal.objects.values_list('stage').annotate(n=Count('pk')))
        payload=dict(en=en,ok=False,rows=[],submitted=counts.get('Отправлено вручную',0),won=counts.get('Выиграно',0),paid=counts.get('Paid',0))
        try:
            if cloud.settings():
                data=cloud.remote('report')
                payload.update(ok=True,total=data['scanned'],ready=data['qualified'],manual=data.get('manual',0))
                for row in data['jobs']:
                    try:c=cloud.card(row)
                    except (ValueError,KeyError):continue
                    payload['rows'].append(dict(label=f"{c['name']}   {c['points']}/100",score=c['points'],title=c['title'],money=c['money'],url=c['url'],draft=c['draft'],ready=c['recommended'],manual=row['rating'].get('checkRegion',False)))
        except Exception:payload['ok']=False
        result=subprocess.run([str(shell),'-NoProfile','-NonInteractive','-STA','-Command',script],input=json.dumps(payload).encode('ascii'),stdout=subprocess.PIPE,creationflags=subprocess.CREATE_NO_WINDOW,check=True)
        action,_,language=result.stdout.decode('ascii').strip().partition('|')
        en=language=='True'
        lang.write_text('en' if en else 'ru')
        if action!='reload':return action=='full'

def workspace21():
    """One WPF window. Only load signed Microsoft assemblies from a fixed SDK package."""
    import requests,zipfile,io,tempfile
    version='1.0.2903.40'
    folder=DATA/('WebView2-'+version)
    names=['Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll']
    shell=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    if not all((folder/n).is_file() for n in names):
        url=f'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{version}/microsoft.web.webview2.{version}.nupkg'
        with requests.get(url,timeout=(5,20),stream=True,allow_redirects=False) as r:
            if r.status_code!=200:raise ValueError('NuGet')
            body=io.BytesIO()
            for chunk in r.iter_content(65536):
                body.write(chunk)
                if body.tell()>32000000:raise ValueError('SDK size')
        folder.mkdir(exist_ok=True)
        with zipfile.ZipFile(body) as z,tempfile.TemporaryDirectory(dir=folder) as tmp:
            for n in names:
                path=('runtimes/win-x64/native/' if n=='WebView2Loader.dll' else 'lib/net462/')+n
                if z.getinfo(path).file_size>12000000:raise ValueError('DLL size')
                (Path(tmp)/n).write_bytes(z.read(path))
            for n in names:os.replace(Path(tmp)/n,folder/n)
    script=r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationFramework
$dir=$env:NX21
$files=@('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll')
foreach($file in $files){
 $sig=Get-AuthenticodeSignature -LiteralPath (Join-Path $dir $file)
 if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)'){throw 'Microsoft signature missing'}
}
[void][Reflection.Assembly]::LoadFrom((Join-Path $dir $files[0]))
[void][Reflection.Assembly]::LoadFrom((Join-Path $dir $files[1]))
[Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath($dir)
$win=New-Object Windows.Window
$win.Title='Nexus 4.0'
$win.Background='#0B1425'
$win.Width=[Math]::Min(1480,[System.Windows.SystemParameters]::WorkArea.Width)
$win.Height=[Math]::Min(940,[System.Windows.SystemParameters]::WorkArea.Height)
$win.WindowStartupLocation='CenterScreen'
try{$win.Icon=(Join-Path (Get-Location).Path 'nexus.ico')}catch{}
$web=New-Object Microsoft.Web.WebView2.Wpf.WebView2
$cfg=New-Object Microsoft.Web.WebView2.Wpf.CoreWebView2CreationProperties
$cfg.UserDataFolder=Join-Path (Split-Path $dir) 'Workspace21'
$web.CreationProperties=$cfg
$win.Content=$web
$script:ok=$false
function local21([uri]$u){
 return ($u.IsAbsoluteUri -and $u.Scheme -eq 'http' -and $u.Host -eq '127.0.0.1' -and $u.Port -eq 18764 -and !$u.UserInfo)
}
function open21([uri]$u){
 if($u.Scheme -eq 'https' -and !$u.UserInfo){[void][Diagnostics.Process]::Start($u.AbsoluteUri)}
}
$web.add_CoreWebView2InitializationCompleted({
 param($s,$e)
 if(!$e.IsSuccess){$win.Close();return}
 $core=$web.CoreWebView2
 $core.Settings.IsStatusBarEnabled=$false
 $core.Settings.AreHostObjectsAllowed=$false
 $core.Settings.IsWebMessageEnabled=$false
 $core.add_NavigationStarting({
  param($s,$e)
  if(!(local21 $e.Uri)){$e.Cancel=$true;if($e.IsUserInitiated){open21 $e.Uri}}
 })
 $core.add_NewWindowRequested({
  param($s,$e)
  $e.Handled=$true
  if(local21 $e.Uri){$s.Navigate($e.Uri)}elseif($e.IsUserInitiated){open21 $e.Uri}
 })
 $script:ok=$true
})
$win.Add_Loaded({$web.Source=[uri]'http://127.0.0.1:18764/overview'})
[void]$win.ShowDialog()
$web.Dispose()
if(!$script:ok){exit 2}
"""
    subprocess.run([str(shell),'-NoProfile','-NonInteractive','-STA','-Command',script],check=True,cwd=BASE,creationflags=subprocess.CREATE_NO_WINDOW,env={**os.environ,'NX21':str(folder)})

def launch():
    DATA.mkdir(exist_ok=True)
    with socket.socket() as sock:
        if sock.connect_ex(('127.0.0.1',18764))==0:
            msg('Порт 18764 занят. Закройте предыдущую копию Nexus и повторите запуск.')
            return
    import pilot
    def window(server):
        try:
            workspace21()
            server.shutdown()
            return
        except Exception as err:
            msg('WebView2 недоступен ('+type(err).__name__+'). Откроется резервное окно Nexus. Проверьте интернет и наличие Microsoft Edge WebView2 Runtime.')
        try:
            if not native():
                server.shutdown()
                return
        except Exception:
            msg('Не удалось открыть окно Windows. Будет открыт расширенный интерфейс.')
        paths=[Path(os.environ.get(k,'C:/Program Files'))/'Microsoft/Edge/Application/msedge.exe' for k in ('ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA')]
        for edge in paths:
            if edge.is_file():
                try:
                    start=time.monotonic()
                    proc=subprocess.Popen([str(edge),'--app='+URL,'--user-data-dir='+str(DATA/'EdgeRC1'),'--no-first-run','--disable-background-mode'])
                    proc.wait()
                    if time.monotonic()-start>3:
                        server.shutdown()
                        return
                except OSError: pass
                break
        try:
            webbrowser.open(URL)
            msg('Nexus открыт в браузере. Нажмите ОК, чтобы остановить локальное приложение. Облачный мониторинг продолжится.')
        finally: server.shutdown()
    pilot.main(window)
if __name__=='__main__':
    try:
        os.chdir(BASE)
        mode=sys.argv[1] if len(sys.argv)>1 else 'launch'
        if mode=='install':install()
        elif mode=='test':
            import django,requests,desktop_link,pilot
            assert (BASE/'pythonw.exe').is_file()
        else:launch()
    except Exception as e:
        msg('Ошибка запуска ('+type(e).__name__+'). Закройте другие версии Nexus и проверьте доступность PowerShell и папки пользователя.')
        sys.exit(1)
