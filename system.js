// System features: Guide button, sleep, screenshots, live stats, Steam account info, desktop shortcut.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

function ps(script, timeout) {
  return new Promise((resolve) => {
    const enc = Buffer.from(script, 'utf16le').toString('base64');
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc],
      { windowsHide: true, timeout: timeout || 30000, maxBuffer: 8 * 1024 * 1024 }, (err, out) => resolve(err ? '' : String(out || '')));
  });
}

// ---------- Guide button (Xbox / XInput controllers) ----------
// Regular apps can't see the Guide button. This small helper asks Windows' XInput directly
// (including the hidden Guide bit) and reports button changes, even while a game has focus.
const XINPUT_SCRIPT = `
$code = @"
using System; using System.Runtime.InteropServices;
public static class RallyXI {
  [StructLayout(LayoutKind.Sequential)] public struct GP { public ushort b; public byte lt; public byte rt; public short lx; public short ly; public short rx; public short ry; }
  [StructLayout(LayoutKind.Sequential)] public struct ST { public uint pkt; public GP g; }
  [DllImport("xinput1_4.dll", EntryPoint = "#100")] public static extern uint GetEx(uint i, ref ST s);
  [StructLayout(LayoutKind.Sequential)] public struct JI { public uint size, flags, x, y, z, r, u, v, buttons, bnum, pov, res1, res2; }
  [DllImport("winmm.dll")] public static extern uint joyGetPosEx(uint id, ref JI ji);
}
"@
Add-Type -TypeDefinition $code
$prev = @('', '', '', '')
$jprev = @{}
$tick = 0
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
while ($true) {
  for ($i = 0; $i -lt 4; $i++) {
    $s = New-Object RallyXI+ST
    $r = [RallyXI]::GetEx([uint32]$i, [ref]$s)
    if ($r -eq 0) {
      $g = $s.g
      $line = "$i $([int]$g.b) $([int][Math]::Round($g.lx / 1024)) $([int][Math]::Round($g.ly / 1024)) $([int][Math]::Round($g.rx / 1024)) $([int][Math]::Round($g.ry / 1024)) $([int]$g.lt) $([int]$g.rt) 1"
    } else { $line = "$i 0 0 0 0 0 0 0 0" }
    if ($line -ne $prev[$i]) { [Console]::Out.WriteLine($line); [Console]::Out.Flush(); $prev[$i] = $line }
  }
  # Other controllers (DirectInput, for example 8BitDo pads in Switch or Android mode): their buttons, every other pass
  $tick++
  if ($tick % 2 -eq 0) {
    for ($j = 0; $j -lt 16; $j++) {
      $ji = New-Object RallyXI+JI
      $ji.size = [uint32][Runtime.InteropServices.Marshal]::SizeOf($ji); $ji.flags = [uint32]255
      $r = [RallyXI]::joyGetPosEx([uint32]$j, [ref]$ji)
      $jl = if ($r -eq 0) { "J $j $($ji.buttons) $($ji.pov) $([int]($ji.x / 2048)) $([int]($ji.y / 2048)) $([int]($ji.z / 2048)) $([int]($ji.r / 2048)) $([int]($ji.u / 2048))" } else { "J $j -1 0" }
      if ($jprev[$j] -ne $jl) { if ($r -eq 0 -or $jprev.ContainsKey($j)) { [Console]::Out.WriteLine($jl); [Console]::Out.Flush() }; $jprev[$j] = $jl }
    }
  }
  Start-Sleep -Milliseconds 16
}
`;

// onPad (optional) gets the full state of each XInput controller whenever it changes:
// { pad, buttons, lx, ly, rx, ry (-32..32, up is positive y), lt, rt (0..255), connected }
// onJoy (optional) gets other controllers' buttons: { joy, buttons (bit mask, -1 when unplugged), pov, axes [x, y, z, r, u] each 0..31, 16 = middle }
function startGuideWatcher(onGuide, onStatus, onPad, onJoy) {
  let child, stopped = false, lastGuide = {}, lastCombo = {};
  const start = () => {
    if (stopped) return;
    const enc = Buffer.from(XINPUT_SCRIPT, 'utf16le').toString('base64');
    child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true });
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (line === 'ready') { onStatus(true); continue; }
        const jm = line.match(/^J (\d+) (-?\d+) (\d+)(?: (\d+) (\d+) (\d+) (\d+) (\d+))?$/);
        if (jm) { if (onJoy) onJoy({ joy: +jm[1], buttons: +jm[2], pov: +jm[3], axes: jm[4] != null ? [+jm[4], +jm[5], +jm[6], +jm[7], +jm[8]] : null }); continue; }
        const m = line.match(/^(\d) (\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (\d+) (\d+) (\d)$/);
        if (!m) continue;
        const pad = m[1], bits = parseInt(m[2], 10), guide = (bits & 0x0400) !== 0, combo = guide && (bits & 0x1000) !== 0;
        if (onPad) onPad({ pad: +pad, buttons: bits, lx: +m[3], ly: +m[4], rx: +m[5], ry: +m[6], lt: +m[7], rt: +m[8], connected: m[9] === '1' });
        // The Xbox button + A (the bottom button) opens the JOYRYX overlay. The Xbox button alone is only used
        // by the retro player, so it never clashes with the Windows Game Bar or Steam.
        if (guide && !lastGuide[pad]) onGuide('home');
        if (combo && !lastCombo[pad]) onGuide('combo');
        lastGuide[pad] = guide; lastCombo[pad] = combo;
      }
    });
    child.on('exit', () => { onStatus(false); if (!stopped) setTimeout(start, 5000); });
    child.on('error', () => onStatus(false));
  };
  start();
  return () => { stopped = true; try { child && child.kill(); } catch (e) {} };
}

// ---------- Window helper: which window has focus, and handing focus to a window ----------
// Windows only lets the app in front give focus away, so a background app like Joyryx can't simply take it.
// This small helper briefly joins the input of the window in front, which Windows allows, and moves focus.
const WIN_SCRIPT = `
$code = @"
using System; using System.Runtime.InteropServices;
public static class RallyWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [StructLayout(LayoutKind.Sequential)] public struct BAT { public byte type; public byte level; }
  [DllImport("xinput1_4.dll")] public static extern uint XInputGetBatteryInformation(uint i, byte dev, out BAT b);
  public static string Batt() {
    string o = "";
    for (uint i = 0; i < 4; i++) { BAT b; if (XInputGetBatteryInformation(i, 0, out b) == 0 && b.type != 0) o += i + ":" + b.type + ":" + b.level + " "; }
    return o.Trim() == "" ? "none" : o.Trim();
  }
  public static string Fg() {
    IntPtr h = GetForegroundWindow(); RECT r; GetWindowRect(h, out r); uint pid; GetWindowThreadProcessId(h, out pid);
    return h.ToInt64() + " " + r.L + " " + r.T + " " + r.R + " " + r.B + " " + pid;
  }
  public static string Focus(long hv) {
    IntPtr h = new IntPtr(hv);
    if (!IsWindow(h)) return "gone";
    if (IsIconic(h)) ShowWindow(h, 9);
    IntPtr fg = GetForegroundWindow(); uint p;
    uint ft = GetWindowThreadProcessId(fg, out p), me = GetCurrentThreadId();
    bool att = ft != me && AttachThreadInput(me, ft, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if (att) AttachThreadInput(me, ft, false);
    if (GetForegroundWindow() != h) {
      keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);
      SetForegroundWindow(h);
    }
    return GetForegroundWindow() == h ? "ok" : "refused";
  }
}
"@
Add-Type -TypeDefinition $code
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
while ($true) {
  $l = [Console]::In.ReadLine()
  if ($l -eq $null) { break }
  $out = 'err'
  try {
    if ($l -eq 'FG') { $out = [RallyWin]::Fg() }
    elseif ($l -match '^FOCUS (\\d+)$') { $out = [RallyWin]::Focus([long]$matches[1]) }
    elseif ($l -eq 'BATT') { $out = [RallyWin]::Batt() }
  } catch { $out = 'err' }
  [Console]::Out.WriteLine($out); [Console]::Out.Flush()
}
`;

function winHelper() {
  let child = null, buf = '', waiting = [], ready = false, queue = [];
  const start = () => {
    const enc = Buffer.from(WIN_SCRIPT, 'utf16le').toString('base64');
    child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true });
    buf = ''; ready = false;
    child.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (line === 'ready') { ready = true; queue.splice(0).forEach((c) => child.stdin.write(c + '\n')); continue; }
        const w = waiting.shift(); if (w) w(line);
      }
    });
    child.on('exit', () => { child = null; ready = false; waiting.splice(0).forEach((w) => w('')); });
    child.on('error', () => {});
  };
  const ask = (cmd) => new Promise((resolve) => {
    if (!child) start();
    const t = setTimeout(() => { const k = waiting.indexOf(done); if (k >= 0) waiting.splice(k, 1); resolve(''); }, 3000);
    const done = (v) => { clearTimeout(t); resolve(v); };
    waiting.push(done);
    if (ready) child.stdin.write(cmd + '\n'); else queue.push(cmd);
  });
  start();
  return {
    foreground: async () => { const v = (await ask('FG')).split(' ').map(Number); return v.length === 6 && v[0] ? { hwnd: String(v[0]), x: v[1], y: v[2], w: v[3] - v[1], h: v[4] - v[2], pid: v[5] } : null; },
    // Xbox controllers' batteries: [{ pad, wired, level: 0 empty .. 3 full }]
    battery: async () => { const v = await ask('BATT'); if (!v || v === 'none' || v === 'err') return []; return v.split(' ').map((x) => { const [i, t, l] = x.split(':').map(Number); return { pad: i, wired: t === 1, level: l }; }); },
    focus: (hwnd) => (hwnd && /^\d+$/.test(String(hwnd)) ? ask('FOCUS ' + hwnd) : Promise.resolve('none')),
    stop: () => { try { child && child.kill(); } catch (e) {} }
  };
}

// ---------- Sleep ----------
function sleepNow() {
  return ps("Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false) | Out-Null");
}

// ---------- Live stats ----------
let lastCpu = null;
function cpuPercent() {
  const t = os.cpus().reduce((a, c) => { const x = c.times; a.idle += x.idle; a.total += x.user + x.nice + x.sys + x.idle + x.irq; return a; }, { idle: 0, total: 0 });
  let pct = 0;
  if (lastCpu) { const di = t.idle - lastCpu.idle, dt = t.total - lastCpu.total; pct = dt > 0 ? Math.round(100 * (1 - di / dt)) : 0; }
  lastCpu = t;
  return Math.max(0, Math.min(100, pct));
}
let gpuCache = { v: null, at: 0 }, gpuBusy = false;
function gpuPercent() {
  if (!gpuBusy && Date.now() - gpuCache.at > 2500) {
    gpuBusy = true;
    ps("$s = (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | Measure-Object -Property CookedValue -Sum; [int][Math]::Min(100, $s.Sum)", 15000)
      .then((o) => { const v = parseInt(o.trim(), 10); gpuCache = { v: isNaN(v) ? null : v, at: Date.now() }; gpuBusy = false; });
  }
  return gpuCache.v;
}
function stats() {
  const ram = Math.round(100 * (1 - os.freemem() / os.totalmem()));
  return { cpu: cpuPercent(), gpu: gpuPercent(), ram, ramGb: Math.round(os.totalmem() / 1073741824) };
}

// ---------- Screenshots ----------
async function screenshot(desktopCapturer, display, title) {
  const size = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
  const src = sources.find((s) => String(s.display_id) === String(display.id)) || sources[0];
  if (!src) throw new Error('No screen to capture');
  const dir = require('./brand').capturesDir();
  fs.mkdirSync(dir, { recursive: true });
  const safe = String(title || 'Joyryx').replace(/[^a-z0-9 _-]/gi, '').trim() || 'Joyryx';
  const file = path.join(dir, safe + ' ' + new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + '.png');
  fs.writeFileSync(file, src.thumbnail.toPNG());
  return file;
}

// ---------- Steam account (who is signed in) ----------
function steamAccount(steamRootPath) {
  try {
    const { parseVdf } = require('./library');
    const v = parseVdf(fs.readFileSync(path.join(steamRootPath, 'config', 'loginusers.vdf'), 'utf8'));
    const users = v.users || v.Users || {};
    const ids = Object.keys(users);
    const id = ids.find((k) => (users[k].MostRecent || users[k].mostrecent) === '1') || ids[0];
    if (!id) return null;
    return { steamId: id, name: users[id].PersonaName || users[id].AccountName || 'Steam user' };
  } catch (e) { return null; }
}

// ---------- Desktop shortcut ----------
function createShortcut(target, args, name, icon) {
  const lnk = path.join(os.homedir(), 'Desktop', name + '.lnk');
  const q = (s) => String(s).replace(/'/g, "''");
  return ps("$s = (New-Object -ComObject WScript.Shell).CreateShortcut('" + q(lnk) + "'); $s.TargetPath = '" + q(target) + "'; $s.Arguments = '" + q(args) + "'; $s.WorkingDirectory = '" + q(path.dirname(args.replace(/"/g, ''))) + "'; " + (icon && fs.existsSync(icon) ? "$s.IconLocation = '" + q(icon) + ",0'; " : '') + "$s.Save(); 'ok'")
    .then((o) => (/ok/.test(o) ? lnk : null));
}

module.exports = { winHelper, startGuideWatcher, sleepNow, stats, screenshot, steamAccount, createShortcut, ps };
