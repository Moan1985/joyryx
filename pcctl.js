// PC controls for Joyryx's Control Center: power, displays and TV mode, sound, Bluetooth, Wi-Fi,
// brightness and running apps. Windows work happens in PowerShell helpers that stay running, so each
// press answers quickly. ctl.cs holds the C# parts (display modes, sound devices, typed input).
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PS1 = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Path $args[0]
$winrt = $false
function Init-WinRT {
  if ($script:winrt) { return }
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
  [Windows.Devices.Enumeration.DeviceInformation,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
  [Windows.Devices.Radios.Radio,Windows.Devices.Radios,ContentType=WindowsRuntime] | Out-Null
  $script:winrt = $true
}
function Await($op, [Type]$t) { $task = $script:asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
$BT = '{e0cbf06c-cd8b-4647-bb8a-263b43f0f974}'; $BLE = '{bb7bb05e-5972-42b5-94fc-76eaa7084d49}'
$props = [string[]]@('System.Devices.Aep.IsPaired', 'System.Devices.Aep.IsConnected', 'System.Devices.Aep.Category')
function BtFind([bool]$paired) {
  Init-WinRT
  $out = @()
  foreach ($proto in @($BT, $BLE)) {
    $q = 'System.Devices.Aep.ProtocolId:="' + $proto + '" AND System.Devices.Aep.IsPaired:=System.StructuredQueryType.Boolean#' + $(if ($paired) { 'True' } else { 'False' })
    $col = Await ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($q, $props, [Windows.Devices.Enumeration.DeviceInformationKind]::AssociationEndpoint)) ([Windows.Devices.Enumeration.DeviceInformationCollection])
    foreach ($d in $col) {
      if (-not $d.Name) { continue }
      $out += [pscustomobject]@{ id = $d.Id; name = $d.Name; le = ($proto -eq $BLE); paired = [bool]$d.Properties['System.Devices.Aep.IsPaired']; connected = [bool]$d.Properties['System.Devices.Aep.IsConnected']; canPair = $d.Pairing.CanPair }
    }
  }
  return ,$out
}
function BtDev($id) { Init-WinRT; Await ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($id, $props, [Windows.Devices.Enumeration.DeviceInformationKind]::AssociationEndpoint)) ([Windows.Devices.Enumeration.DeviceInformation]) }
function BtRadio {
  Init-WinRT
  $radios = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
  foreach ($r in $radios) { if ($r.Kind -eq 'Bluetooth') { return $r } }
  return $null
}
function Wifi {
  $txt = (netsh wlan show interfaces) -join "\`n"
  $get = { param($k) if ($txt -match ('(?m)^\\s*' + $k + '\\s*:\\s*(.+)$')) { $matches[1].Trim() } else { '' } }
  $profiles = @(netsh wlan show profiles | Select-String -Pattern ':\\s*(.+)$' | ForEach-Object { $_.Matches[0].Groups[1].Value.Trim() } | Where-Object { $_ -and $_ -notmatch '^<' })
  $seen = @(); try { $seen = @(netsh wlan show networks | Select-String -Pattern '^SSID \\d+ : (.*)$' | ForEach-Object { $_.Matches[0].Groups[1].Value.Trim() } | Where-Object { $_ }) } catch {}
  return [pscustomobject]@{ hasWifi = ($txt -match 'Name'); state = (& $get 'State'); ssid = (& $get 'SSID'); signal = (& $get 'Signal'); known = $profiles; seen = $seen }
}
function J($o) { ConvertTo-Json -InputObject $o -Compress -Depth 6 }
[Console]::Out.WriteLine('ready')
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $p = $line.Split([char]9)
  $id = $p[0]; $cmd = $p[1]
  try {
    $r = switch ($cmd) {
      'displays' { [RallyCtl]::Displays() }
      'setmode' { [RallyCtl]::SetMode($p[2], [int]$p[3], [int]$p[4], [int]$p[5]) }
      'audio' { [RallyCtl]::Audio() }
      'setdefault' { [RallyCtl]::SetDefault($p[2]) }
      'volume' { [RallyCtl]::SetVolume([int]$p[2]) }
      'mute' { [RallyCtl]::SetMute($p[2] -eq '1') }
      'apps' { [RallyCtl]::Apps() }
      'appvolume' { [RallyCtl]::SetAppVolume([int]$p[2], [int]$p[3]) }
      'type' { [RallyCtl]::Type([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[2]))) }
      'press' { [RallyCtl]::Press($p[2]) }
      'move' { [RallyCtl]::MouseMove([int]$p[2], [int]$p[3]) }
      'click' { [RallyCtl]::MouseClick($p[2]) }
      'scroll' { [RallyCtl]::Scroll([int]$p[2]) }
      'mbtn' { [RallyCtl]::MouseButton($p[2], $p[3] -eq '1') }
      'combo' { [RallyCtl]::Combo($p[2]) }
      'movewin' { [RallyCtl]::MoveWin([long]$p[2], [int]$p[3], [int]$p[4], [int]$p[5], [int]$p[6]) }
      'doctor' {
        $gpu = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Remote|Virtual|Parsec|Meta' } | ForEach-Object { [pscustomobject]@{ name = $_.Name; version = $_.DriverVersion; date = $(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { '' }) } })
        $os = Get-CimInstance Win32_OperatingSystem
        $gm = $null; try { $gm = (Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name AutoGameModeEnabled -ErrorAction Stop).AutoGameModeEnabled } catch {}
        $reboot = (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending') -or (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired')
        $plan = ((powercfg /getactivescheme) -join ' ')
        $s1 = @{}; Get-Process | ForEach-Object { $s1[$_.Id] = $_.TotalProcessorTime.TotalMilliseconds }
        Start-Sleep -Milliseconds 1500
        $cores = [Environment]::ProcessorCount
        $heavy = @(Get-Process | Where-Object { $s1.ContainsKey($_.Id) -and $_.Id -ne $PID -and $_.ProcessName -notmatch '^(Idle|System|dwm|csrss|svchost|MsMpEng|Rally|JOYRYX|electron|powershell|audiodg)$' } | ForEach-Object {
          [pscustomobject]@{ pid = $_.Id; name = $_.ProcessName; title = $_.MainWindowTitle; cpu = [math]::Round((($_.TotalProcessorTime.TotalMilliseconds - $s1[$_.Id]) / 1500 / $cores) * 100, 1); mem = $_.WorkingSet64 } } | Where-Object { $_.cpu -ge 4 -or $_.mem -ge 1.5GB } | Sort-Object cpu -Descending | Select-Object -First 6)
        $ovNames = 'RTSS|MSIAfterburner|nvsphelper64|NVIDIA Share|Overwolf|XboxGameBar|GameBar|Medal|Outplayed|obs64|Razer Cortex|FPSMonitor'
        $ovs = @(Get-Process | Where-Object { $_.ProcessName -match $ovNames } | Select-Object -ExpandProperty ProcessName -Unique)
        J @{ gpu = $gpu; ramTotal = [int64]$os.TotalVisibleMemorySize * 1024; ramFree = [int64]$os.FreePhysicalMemory * 1024; gameMode = $gm; reboot = $reboot; plan = $plan; heavy = $heavy; overlays = $ovs; uptimeHours = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1) }
      }
      'gamemode' { New-Item -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name AutoGameModeEnabled -Value 1 -Type DWord; J @{ ok = $true } }
      'powerhigh' { powercfg /setactive SCHEME_MIN | Out-Null; J @{ ok = $true } }
      'killname' {
        $paths = @()
        foreach ($n in $p[2].Split(',')) { if (-not $n) { continue }; foreach ($pr in @(Get-Process -Name $n -ErrorAction SilentlyContinue)) { if ($pr.Path -and $paths -notcontains $pr.Path) { $paths += $pr.Path }; try { $pr.CloseMainWindow() | Out-Null } catch {} } }
        Start-Sleep -Milliseconds 2500
        foreach ($n in $p[2].Split(',')) { if ($n) { Get-Process -Name $n -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue } }
        J @{ closed = $paths }
      }
      'brightness' {
        try { $b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1; J @{ level = [int]$b.CurrentBrightness } } catch { J @{ none = $true } }
      }
      'setbrightness' { $m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1; Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]0; Brightness = [byte][int]$p[2] } | Out-Null; J @{ level = [int]$p[2] } }
      'wifi' { J (Wifi) }
      'wificonnect' { $o = (netsh wlan connect name="$($p[2])") -join ' '; J @{ out = $o } }
      'wifidisconnect' { $o = (netsh wlan disconnect) -join ' '; J @{ out = $o } }
      'procs' {
        $me = [Diagnostics.Process]::GetCurrentProcess().Id
        $skip = @('explorer', 'TextInputHost', 'ApplicationFrameHost', 'SystemSettings', 'ShellExperienceHost', 'StartMenuExperienceHost', 'SearchHost', 'LockApp', 'Rally', 'JOYRYX', 'electron', 'powershell')
        J @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -and $skip -notcontains $_.ProcessName } | Sort-Object WorkingSet64 -Descending | Select-Object -First 30 | ForEach-Object { [pscustomobject]@{ pid = $_.Id; name = $_.ProcessName; title = $_.MainWindowTitle; mem = $_.WorkingSet64; responding = $_.Responding; path = $_.Path } })
      }
      'kill' { Stop-Process -Id ([int]$p[2]) -Force; J @{ ok = $true } }
      'btlist' { J (BtFind $true) }
      'btscan' { J (BtFind $false) }
      'btpair' { $d = BtDev $p[2]; $res = Await ($d.Pairing.PairAsync()) ([Windows.Devices.Enumeration.DevicePairingResult]); J @{ status = [string]$res.Status } }
      'btunpair' { $d = BtDev $p[2]; $res = Await ($d.Pairing.UnpairAsync()) ([Windows.Devices.Enumeration.DeviceUnpairingResult]); J @{ status = [string]$res.Status } }
      'btradio' { $r = BtRadio; if ($r) { J @{ state = [string]$r.State } } else { J @{ none = $true } } }
      'btsetradio' {
        $r = BtRadio
        if (-not $r) { J @{ none = $true } } else {
          Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null
          $want = if ($p[2] -eq '1') { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off }
          $res = Await ($r.SetStateAsync($want)) ([Windows.Devices.Radios.RadioAccessStatus]); J @{ status = [string]$res }
        }
      }
      default { J @{ error = 'unknown command' } }
    }
  } catch { $r = J @{ error = $_.Exception.Message } }
  [Console]::Out.WriteLine($id + [char]9 + $r)
}
`;

function helper(name) {
  let child = null, buf = '', ready = false, queue = [], seq = 0;
  const waiting = new Map();
  const start = () => {
    if (process.platform !== 'win32') return;
    const dir = path.join(os.tmpdir(), 'joyryx');
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'joyryx-ctl.ps1'), PS1); fs.copyFileSync(path.join(__dirname, 'ctl.cs'), path.join(dir, 'ctl.cs')); } catch (e) {}
    child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'joyryx-ctl.ps1'), path.join(dir, 'ctl.cs')], { windowsHide: true });
    buf = ''; ready = false;
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
        if (line.trim() === 'ready') { ready = true; queue.splice(0).forEach((c) => child.stdin.write(c + '\n')); continue; }
        const tab = line.indexOf('\t'); if (tab < 0) continue;
        const id = line.slice(0, tab), w = waiting.get(id);
        if (!w) continue;
        waiting.delete(id);
        let v; try { v = JSON.parse(line.slice(tab + 1)); } catch (e) { v = { error: 'bad answer' }; }
        w(v);
      }
    });
    child.stderr.on('data', () => {});
    child.on('exit', () => { child = null; ready = false; for (const w of waiting.values()) w({ error: 'helper stopped' }); waiting.clear(); });
    child.on('error', () => {});
  };
  const ask = (args, ms) => new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve({ error: 'Windows only' });
    if (!child) start();
    const id = name + (++seq);
    const t = setTimeout(() => { waiting.delete(id); resolve({ error: 'timeout' }); }, ms || 8000);
    waiting.set(id, (v) => { clearTimeout(t); resolve(v); });
    const line = [id].concat(args.map((a) => String(a).replace(/[\t\r\n]/g, ' '))).join('\t');
    if (ready) child.stdin.write(line + '\n'); else queue.push(line);
  });
  return { ask, stop: () => { if (child) child.kill(); } };
}

const ctl = helper('c'), bt = helper('b');
const run = (cmd, args) => new Promise((resolve) => execFile(cmd, args, { windowsHide: true }, (err, out) => resolve(err ? { error: err.message } : { ok: true, out: String(out || '') })));

// Night watch: a Windows scheduled task that only wakes the PC at the time you pick. Steam carries on with
// downloads, and Joyryx puts the PC back to sleep when they're done.
function nightWatch(on, hhmm) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve({ error: 'Windows only' });
    const sd = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'schtasks.exe');
    if (!on) return execFile(sd, ['/Delete', '/TN', 'Rally Night Watch', '/F'], { windowsHide: true }, () => resolve({ ok: true }));
    const [h, m] = String(hhmm || '03:00').split(':').map(Number);
    const d = new Date(); d.setHours(h, m || 0, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1);
    const pad = (n) => String(n).padStart(2, '0');
    const start = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(h) + ':' + pad(m || 0) + ':00';
    const xml = '<?xml version="1.0" encoding="UTF-16"?><Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task"><RegistrationInfo><Description>Wakes the PC so games can download. Made by JOYRYX.</Description></RegistrationInfo>' +
      '<Triggers><CalendarTrigger><StartBoundary>' + start + '</StartBoundary><Enabled>true</Enabled><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger></Triggers>' +
      '<Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>' +
      '<Settings><WakeToRun>true</WakeToRun><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>false</StartWhenAvailable><ExecutionTimeLimit>PT5M</ExecutionTimeLimit><Enabled>true</Enabled></Settings>' +
      '<Actions Context="Author"><Exec><Command>cmd.exe</Command><Arguments>/c exit</Arguments></Exec></Actions></Task>';
    const f = path.join(os.tmpdir(), 'joyryx-nightwatch.xml');
    try { fs.writeFileSync(f, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, 'utf16le')])); } catch (e) { return resolve({ error: e.message }); }
    execFile(sd, ['/Create', '/TN', 'Rally Night Watch', '/XML', f, '/F'], { windowsHide: true }, (err, out, se) => {
      if (err) return resolve({ error: String(se || err.message).trim() });
      // Let scheduled tasks wake the PC on this power plan
      execFile('powercfg', ['/setacvalueindex', 'SCHEME_CURRENT', 'SUB_SLEEP', 'RTCWAKE', '1'], { windowsHide: true }, () => execFile('powercfg', ['/setactive', 'SCHEME_CURRENT'], { windowsHide: true }, () => resolve({ ok: true, at: start })));
    });
  });
}

// Power. Shut down and restart give apps a moment to close; firmware needs Windows' admin prompt.
async function power(action) {
  const sys = process.env.SystemRoot || 'C:\\Windows';
  const sd = path.join(sys, 'System32', 'shutdown.exe');
  switch (action) {
    case 'shutdown': return run(sd, ['/s', '/t', '0']);
    case 'restart': return run(sd, ['/r', '/t', '0']);
    case 'hibernate': return run(sd, ['/h']);
    case 'signout': return run(sd, ['/l']);
    case 'lock': return run(path.join(sys, 'System32', 'rundll32.exe'), ['user32.dll,LockWorkStation']);
    case 'firmware': return run('powershell', ['-NoProfile', '-Command', "Start-Process -FilePath '" + sd + "' -ArgumentList '/r','/fw','/t','0' -Verb RunAs"]);
    case 'advanced': return run(sd, ['/r', '/o', '/t', '0']);
    default: return { error: 'unknown' };
  }
}
// Which screens Windows shows: this PC only, the other screen only (TV), both the same, or extended.
async function project(mode) {
  if (!['internal', 'external', 'clone', 'extend'].includes(mode)) return { error: 'unknown' };
  return run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'DisplaySwitch.exe'), ['/' + mode]);
}

module.exports = {
  displays: () => ctl.ask(['displays']),
  setMode: (dev, w, h, hz) => ctl.ask(['setmode', dev, w, h, hz || 0], 15000),
  project,
  hdr: () => ctl.ask(['press', 'hdr']),
  audio: () => ctl.ask(['audio']),
  setDefault: (id) => ctl.ask(['setdefault', id]),
  volume: (v) => ctl.ask(['volume', Math.round(v)]),
  mute: (m) => ctl.ask(['mute', m ? 1 : 0]),
  apps: () => ctl.ask(['apps']),
  appVolume: (pid, v) => ctl.ask(['appvolume', pid, Math.round(v)]),
  type: (text) => ctl.ask(['type', Buffer.from(String(text), 'utf8').toString('base64')]),
  key: (name) => ctl.ask(['press', name]),
  move: (dx, dy) => ctl.ask(['move', Math.round(dx), Math.round(dy)]),
  click: (b) => ctl.ask(['click', b === 'right' ? 'right' : 'left']),
  scroll: (n) => ctl.ask(['scroll', Math.round(n)]),
  brightness: () => ctl.ask(['brightness'], 10000),
  setBrightness: (v) => ctl.ask(['setbrightness', Math.round(v)], 10000),
  wifi: () => ctl.ask(['wifi'], 15000),
  wifiConnect: (name) => ctl.ask(['wificonnect', name], 15000),
  wifiDisconnect: () => ctl.ask(['wifidisconnect'], 15000),
  procs: () => ctl.ask(['procs'], 10000),
  kill: (pid) => ctl.ask(['kill', pid]),
  btList: () => bt.ask(['btlist'], 20000),
  btScan: () => bt.ask(['btscan'], 30000),
  btPair: (id) => bt.ask(['btpair', id], 60000),
  btUnpair: (id) => bt.ask(['btunpair', id], 30000),
  btRadio: () => bt.ask(['btradio'], 15000),
  btSetRadio: (on) => bt.ask(['btsetradio', on ? 1 : 0], 15000),
  power,
  nightWatch,
  mouseButton: (b, down) => ctl.ask(['mbtn', b === 'right' ? 'right' : 'left', down ? 1 : 0]),
  combo: (c) => ctl.ask(['combo', c]),
  moveWin: (hwnd, x, y, w, h) => ctl.ask(['movewin', hwnd, x, y, w, h]),
  doctor: () => ctl.ask(['doctor'], 30000),
  gameMode: () => ctl.ask(['gamemode']),
  powerHigh: () => ctl.ask(['powerhigh']),
  killNames: (names) => ctl.ask(['killname', names.join(',')], 20000),
  stop: () => { ctl.stop(); bt.stop(); }
};
