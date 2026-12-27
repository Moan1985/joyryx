// Quick Tune: real Windows tweaks. Each one can be read, turned on and turned off.
// Nothing runs until the user presses Apply. Tweaks that need admin rights run together
// behind one Windows permission prompt, after trying to save a restore point.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const RUN = "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'";
const NETIF = "'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'";
const GAMES = "'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games'";
const CDM = "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager'";
const PAD_RE = "'controller|xbox|game|bluetooth'";
const KEEP_GONE = "'Get-AppxPackage Clipchamp.Clipchamp | Remove-AppxPackage; Get-AppxPackage Microsoft.BingNews | Remove-AppxPackage; Get-AppxPackage Microsoft.BingWeather | Remove-AppxPackage; Get-AppxPackage Microsoft.MicrosoftSolitaireCollection | Remove-AppxPackage'";

const TWEAKS = [
  // ---------- Performance ----------
  { id: 'p1', cat: 'Performance', t: 'Ultimate Performance power plan', d: 'Keeps your CPU at full speed instead of saving power.', admin: true,
    on: "$g = (powercfg /list | Select-String 'Ultimate Performance' | ForEach-Object { ($_ -split '\\s+')[3] } | Select-Object -First 1); if (-not $g) { $o = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61; if (\"$o\" -match '([0-9a-fA-F-]{36})') { $g = $matches[1] } }; if ($g) { powercfg /setactive $g } else { powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c }",
    off: 'powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e' },
  { id: 'p2', cat: 'Performance', t: 'Stop background apps', d: 'Stops Store apps from running in the background while you play.',
    on: "SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications' 'GlobalUserDisabled' DWord 1",
    off: "SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications' 'GlobalUserDisabled' DWord 0" },
  { id: 'p3', cat: 'Performance', t: 'Hardware GPU scheduling', d: 'Lets your graphics card manage its own memory for smoother frames.', admin: true, restart: true,
    on: "SetReg 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' 'HwSchMode' DWord 2",
    off: "SetReg 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' 'HwSchMode' DWord 1" },
  { id: 'p4', cat: 'Performance', t: 'Turn off mouse acceleration', d: 'Makes aiming feel the same at every speed. Takes effect after you sign in again.', restart: true,
    on: "SetReg 'HKCU:\\Control Panel\\Mouse' 'MouseSpeed' String '0'; SetReg 'HKCU:\\Control Panel\\Mouse' 'MouseThreshold1' String '0'; SetReg 'HKCU:\\Control Panel\\Mouse' 'MouseThreshold2' String '0'",
    off: "SetReg 'HKCU:\\Control Panel\\Mouse' 'MouseSpeed' String '1'; SetReg 'HKCU:\\Control Panel\\Mouse' 'MouseThreshold1' String '6'; SetReg 'HKCU:\\Control Panel\\Mouse' 'MouseThreshold2' String '10'" },
  { id: 'p5', cat: 'Performance', t: 'Turn off visual effects', d: 'Drops Windows animations for snappier menus. Takes effect after you sign in again.', restart: true,
    on: "SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' 'VisualFXSetting' DWord 2; SetReg 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' 'MinAnimate' String '0'",
    off: "SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' 'VisualFXSetting' DWord 0; SetReg 'HKCU:\\Control Panel\\Desktop\\WindowMetrics' 'MinAnimate' String '1'" },
  // ---------- Gaming ----------
  { id: 'g1', cat: 'Gaming', t: 'Game Mode', d: 'Gives games priority and pauses Windows Update installs while you play.',
    on: "SetReg 'HKCU:\\Software\\Microsoft\\GameBar' 'AutoGameModeEnabled' DWord 1",
    off: "SetReg 'HKCU:\\Software\\Microsoft\\GameBar' 'AutoGameModeEnabled' DWord 0" },
  { id: 'g2', cat: 'Gaming', t: 'Turn off background recording', d: 'Stops Game Bar from always recording the last few minutes of play.',
    on: "SetReg 'HKCU:\\System\\GameConfigStore' 'GameDVR_Enabled' DWord 0; SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' 'AppCaptureEnabled' DWord 0",
    off: "SetReg 'HKCU:\\System\\GameConfigStore' 'GameDVR_Enabled' DWord 1; SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' 'AppCaptureEnabled' DWord 1" },
  { id: 'g3', cat: 'Gaming', t: 'Lower network latency', d: 'Sends small game packets right away (turns off Nagle) on every network adapter.', admin: true, restart: true,
    on: 'Get-ChildItem ' + NETIF + " | ForEach-Object { SetReg $_.PSPath 'TcpAckFrequency' DWord 1; SetReg $_.PSPath 'TCPNoDelay' DWord 1 }",
    off: 'Get-ChildItem ' + NETIF + " | ForEach-Object { DelReg $_.PSPath 'TcpAckFrequency'; DelReg $_.PSPath 'TCPNoDelay' }" },
  { id: 'g4', cat: 'Gaming', t: 'Prioritize games on the CPU', d: 'Gives the game you are playing more processor and disk priority.', admin: true,
    on: 'SetReg ' + GAMES + " 'GPU Priority' DWord 8; SetReg " + GAMES + " 'Priority' DWord 6; SetReg " + GAMES + " 'Scheduling Category' String 'High'; SetReg " + GAMES + " 'SFIO Priority' String 'High'",
    off: 'SetReg ' + GAMES + " 'Priority' DWord 2; SetReg " + GAMES + " 'Scheduling Category' String 'Medium'; SetReg " + GAMES + " 'SFIO Priority' String 'Normal'" },
  // ---------- Privacy ----------
  { id: 'v1', cat: 'Privacy', t: 'Minimal telemetry', d: 'Sends Microsoft only the required diagnostic data.', admin: true,
    on: "SetReg 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection' 'AllowTelemetry' DWord 1",
    off: "DelReg 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection' 'AllowTelemetry'" },
  { id: 'v2', cat: 'Privacy', t: 'Turn off advertising ID', d: 'Stops apps from using an ID to show you targeted ads.',
    on: "SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' 'Enabled' DWord 0",
    off: "SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' 'Enabled' DWord 1" },
  { id: 'v3', cat: 'Privacy', t: 'Turn off activity history', d: 'Stops Windows from keeping a timeline of what you do.', admin: true,
    on: "$k = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System'; SetReg $k 'PublishUserActivities' DWord 0; SetReg $k 'UploadUserActivities' DWord 0; SetReg $k 'EnableActivityFeed' DWord 0",
    off: "$k = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System'; DelReg $k 'PublishUserActivities'; DelReg $k 'UploadUserActivities'; DelReg $k 'EnableActivityFeed'" },
  { id: 'v4', cat: 'Privacy', t: 'Turn off Recall', d: 'Stops Copilot+ PCs saving snapshots of your screen. No effect on other PCs.', restart: true,
    on: "SetReg 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsAI' 'DisableAIDataAnalysis' DWord 1",
    off: "DelReg 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsAI' 'DisableAIDataAnalysis'" },
  { id: 'v5', cat: 'Privacy', t: 'Turn off Start suggestions', d: 'Removes promoted apps and tips from Start and the lock screen.',
    on: 'SetReg ' + CDM + " 'SystemPaneSuggestionsEnabled' DWord 0; SetReg " + CDM + " 'SubscribedContent-338388Enabled' DWord 0; SetReg " + CDM + " 'SubscribedContent-338389Enabled' DWord 0; SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' 'Start_IrisRecommendations' DWord 0",
    off: 'SetReg ' + CDM + " 'SystemPaneSuggestionsEnabled' DWord 1; SetReg " + CDM + " 'SubscribedContent-338388Enabled' DWord 1; SetReg " + CDM + " 'SubscribedContent-338389Enabled' DWord 1; SetReg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' 'Start_IrisRecommendations' DWord 1" },
  // ---------- Debloat ----------
  { id: 'd1', cat: 'Debloat', t: 'Remove Clipchamp', d: 'Uninstalls the built-in video editor. Turning this off opens the Store to reinstall it.',
    on: 'Get-AppxPackage Clipchamp.Clipchamp | Remove-AppxPackage', off: "Start-Process 'ms-windows-store://pdp/?ProductId=9P1J8S7CCWWT'" },
  { id: 'd2', cat: 'Debloat', t: 'Remove News and Weather', d: 'Uninstalls the News and Weather apps. Turning this off opens the Store.',
    on: 'Get-AppxPackage Microsoft.BingNews | Remove-AppxPackage; Get-AppxPackage Microsoft.BingWeather | Remove-AppxPackage', off: "Start-Process 'ms-windows-store://pdp/?ProductId=9WZDNCRFJ3Q2'" },
  { id: 'd3', cat: 'Debloat', t: 'Remove Solitaire Collection', d: 'Uninstalls the preinstalled card games. Turning this off opens the Store.',
    on: 'Get-AppxPackage Microsoft.MicrosoftSolitaireCollection | Remove-AppxPackage', off: "Start-Process 'ms-windows-store://pdp/?ProductId=9WZDNCRFHWD2'" },
  { id: 'd4', cat: 'Debloat', t: 'Stop OneDrive at startup', d: 'Keeps OneDrive installed but stops it opening when you sign in.',
    on: "$v = G 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' 'OneDrive'; if ($v) { SetReg 'HKCU:\\Software\\Rally' 'OneDriveRun' String $v; DelReg " + RUN + " 'OneDrive' }",
    off: "$v = G 'HKCU:\\Software\\Rally' 'OneDriveRun'; if ($v) { SetReg " + RUN + " 'OneDrive' String $v }" },
  { id: 'd5', cat: 'Debloat', t: 'Keep removed apps gone', d: 'Adds a sign-in task that removes them again if a Windows update brings them back.', admin: true,
    on: '$inner = ' + KEEP_GONE + "; $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($inner)); $a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument \"-NoProfile -WindowStyle Hidden -EncodedCommand $enc\"; Register-ScheduledTask -TaskName 'RallyKeepRemoved' -Action $a -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Force | Out-Null",
    off: "Unregister-ScheduledTask -TaskName 'RallyKeepRemoved' -Confirm:$false -ErrorAction SilentlyContinue" },
  // ---------- Power ----------
  { id: 'b1', cat: 'Power', t: 'Start Joyryx when I sign in', d: 'Opens Joyryx full screen right after Windows starts, like a console.',
    // the startup entry was called Rally before the rename: replace it, and count either one as on
    on: 'SetReg ' + RUN + " 'JOYRYX' String '{RUNCMD}'; DelReg " + RUN + " 'Rally'", off: 'DelReg ' + RUN + " 'JOYRYX'; DelReg " + RUN + " 'Rally'" },
  { id: 'w1', cat: 'Power', t: 'Wake with controller', d: 'Lets your controller, Xbox adapter or Bluetooth wake the PC from sleep, if the hardware supports it.', admin: true,
    on: 'powercfg -devicequery wake_programmable | Where-Object { $_ -match ' + PAD_RE + ' } | ForEach-Object { powercfg -deviceenablewake "$_" }',
    off: 'powercfg -devicequery wake_armed | Where-Object { $_ -match ' + PAD_RE + ' } | ForEach-Object { powercfg -devicedisablewake "$_" }' },
  { id: 'w2', cat: 'Power', t: 'Sleep after 30 min idle', d: 'Sleeps the PC when plugged in and nothing happens for 30 minutes.',
    on: 'powercfg /change standby-timeout-ac 30', off: 'powercfg /change standby-timeout-ac {PREVSLEEP}' }
];

const PS_HEADER = `
$ErrorActionPreference = 'Stop'
function SetReg($p, $n, $t, $v) { if (-not (Test-Path $p)) { New-Item -Path $p -Force | Out-Null }; New-ItemProperty -Path $p -Name $n -PropertyType $t -Value $v -Force | Out-Null }
function DelReg($p, $n) { Remove-ItemProperty -Path $p -Name $n -ErrorAction SilentlyContinue }
function G($p, $n) { try { (Get-ItemProperty -Path $p -Name $n -ErrorAction Stop).$n } catch { $null } }
`;

const READ_SCRIPT = PS_HEADER + `
$ErrorActionPreference = 'SilentlyContinue'
$r = @{}
$r.p1 = [bool]((powercfg /getactivescheme) -match 'Ultimate|High performance')
$r.p2 = (G 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications' 'GlobalUserDisabled') -eq 1
$r.p3 = (G 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' 'HwSchMode') -eq 2
$r.p4 = "$(G 'HKCU:\\Control Panel\\Mouse' 'MouseSpeed')" -eq '0'
$r.p5 = (G 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects' 'VisualFXSetting') -eq 2
$gm = G 'HKCU:\\Software\\Microsoft\\GameBar' 'AutoGameModeEnabled'; $r.g1 = ($gm -eq $null) -or ($gm -eq 1)
$r.g2 = (G 'HKCU:\\System\\GameConfigStore' 'GameDVR_Enabled') -eq 0
$r.g3 = [bool](Get-ChildItem ${NETIF} | Where-Object { (Get-ItemProperty $_.PSPath -Name TCPNoDelay -ErrorAction SilentlyContinue).TCPNoDelay -eq 1 })
$r.g4 = "$(G ${GAMES} 'Scheduling Category')" -eq 'High'
$t = G 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection' 'AllowTelemetry'; $r.v1 = ($t -ne $null) -and ($t -le 1)
$r.v2 = (G 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' 'Enabled') -eq 0
$r.v3 = (G 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System' 'PublishUserActivities') -eq 0
$r.v4 = (G 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsAI' 'DisableAIDataAnalysis') -eq 1
$r.v5 = (G ${CDM} 'SystemPaneSuggestionsEnabled') -eq 0
$apps = @(Get-AppxPackage | Select-Object -ExpandProperty Name)
$r.d1 = -not ($apps -contains 'Clipchamp.Clipchamp')
$r.d2 = -not (($apps -contains 'Microsoft.BingNews') -or ($apps -contains 'Microsoft.BingWeather'))
$r.d3 = -not ($apps -contains 'Microsoft.MicrosoftSolitaireCollection')
$r.d4 = (G ${RUN} 'OneDrive') -eq $null
$r.d5 = [bool](Get-ScheduledTask -TaskName 'RallyKeepRemoved' -ErrorAction SilentlyContinue)
$r.b1 = ((G ${RUN} 'JOYRYX') -ne $null) -or ((G ${RUN} 'Rally') -ne $null)
$r.w1 = [bool]((powercfg -devicequery wake_armed) -match ${PAD_RE})
$ac = powercfg /q SCHEME_CURRENT SUB_SLEEP STANDBYIDLE | Select-String 'Current AC Power Setting Index: (0x[0-9a-fA-F]+)'
$r.sleepAcMinutes = if ($ac) { [int]([Convert]::ToInt32($ac.Matches[0].Groups[1].Value, 16) / 60) } else { -1 }
$r.w2 = $r.sleepAcMinutes -eq 30
$r | ConvertTo-Json -Compress
`;

function runPs(script) {
  return new Promise((resolve) => {
    const enc = Buffer.from(script, 'utf16le').toString('base64');
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc],
      { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 120000 }, (err, out, errOut) => resolve({ err, out: String(out || ''), errOut: String(errOut || '') }));
  });
}

function list() { return TWEAKS.map(({ id, cat, t, d, admin, restart }) => ({ id, cat, t, d, admin: !!admin, restart: !!restart })); }

async function readState() {
  const r = await runPs(READ_SCRIPT);
  try { return JSON.parse(r.out.trim().split(/\r?\n/).pop()); } catch (e) { return { error: (r.errOut || r.out || String(r.err)).slice(0, 400) }; }
}

function psQuote(s) { return String(s).replace(/'/g, "''"); }

function buildScript(items, ctx, resultFile, withRestorePoint) {
  let s = PS_HEADER + '\n$res = @{}\n';
  if (withRestorePoint) s += "try { Checkpoint-Computer -Description 'JOYRYX Quick Tune' -RestorePointType MODIFY_SETTINGS -ErrorAction Stop; $res.restorePoint = 'ok' } catch { $res.restorePoint = \"$($_.Exception.Message)\" }\n";
  for (const { tw, on } of items) {
    let body = on ? tw.on : tw.off;
    body = body.replace('{RUNCMD}', psQuote(ctx.runCmd)).replace('{PREVSLEEP}', String(ctx.prevSleep >= 0 ? ctx.prevSleep : 0));
    s += 'try { ' + body + " ; $res['" + tw.id + "'] = 'ok' } catch { $res['" + tw.id + "'] = \"$($_.Exception.Message)\" }\n";
  }
  s += "$res | ConvertTo-Json -Compress | Set-Content -Path '" + psQuote(resultFile) + "' -Encoding UTF8\n";
  return s;
}

function readResult(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return null; }
}

// changes: { id: true|false }. ctx: { runCmd, prevSleep }
async function apply(changes, ctx) {
  const items = Object.keys(changes).map((id) => ({ tw: TWEAKS.find((t) => t.id === id), on: !!changes[id] })).filter((x) => x.tw);
  const adminItems = items.filter((x) => x.tw.admin), userItems = items.filter((x) => !x.tw.admin);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'joyryx-'));
  const results = {};
  if (userItems.length) {
    const rf = path.join(dir, 'user.json');
    await runPs(buildScript(userItems, ctx, rf, false));
    Object.assign(results, readResult(rf) || Object.fromEntries(userItems.map((x) => [x.tw.id, 'did not run'])));
  }
  if (adminItems.length) {
    const rf = path.join(dir, 'admin.json'), sf = path.join(dir, 'admin.ps1');
    fs.writeFileSync(sf, '\uFEFF' + buildScript(adminItems, ctx, rf, true), 'utf8');
    const launch = "try { Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','" + psQuote(sf) + "' -ErrorAction Stop; 'started' } catch { 'cancelled' }";
    const r = await runPs(launch);
    if (/cancelled/.test(r.out)) { results.cancelled = true; adminItems.forEach((x) => (results[x.tw.id] = 'Windows permission was not given')); }
    else Object.assign(results, readResult(rf) || Object.fromEntries(adminItems.map((x) => [x.tw.id, 'did not run'])));
  }
  return results;
}

module.exports = { list, readState, apply };
