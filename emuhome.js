// JOYRYX's own emulators. The first time you play a game that needs RetroArch (GameCube, Dreamcast, PSP) or PCSX2
// (PlayStation 2), JOYRYX downloads the official portable build straight from its makers, unpacks it into its own
// "emulators" folder next to JOYRYX.exe, and sets it up for the TV and a controller. Nothing is installed in Windows
// (no setup windows, no entry in Settings › Apps), and uninstalling JOYRYX removes these too. Saves and memory cards
// are kept in Documents\JOYRYX ROMs\saves, so they survive an uninstall.
//
//   RetroArch: https://buildbot.libretro.com/stable/<version>/windows/x86_64/RetroArch.7z  (GPL-3.0)
//   PCSX2:     https://github.com/PCSX2/pcsx2/releases  ->  pcsx2-<version>-windows-x64-Qt.7z  (GPL-3.0)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const exists = (p) => { try { return fs.existsSync(p); } catch (e) { return false; } };
const UA = { 'User-Agent': 'JOYRYX (https://github.com/Moan1985/joyryx)' };
const NAMES = { retroarch: 'RetroArch', pcsx2: 'PCSX2' };
const EXES = { retroarch: ['retroarch.exe'], pcsx2: ['pcsx2-qt.exe', 'pcsx2.exe', 'pcsx2-avx2.exe'] };
const MARK = 'joyryx-emulator.json';

let base = null, sevenZip = null, savesRoot = null;
const jobs = {};

// dir: preferred folder (next to JOYRYX.exe); fallback: a folder in JOYRYX's data if that one can't be written to
function init(o) {
  sevenZip = o.sevenZip; savesRoot = o.savesRoot;
  for (const d of [o.dir, o.fallbackDir]) {
    if (!d) continue;
    try { fs.mkdirSync(d, { recursive: true }); const t = path.join(d, '.write-test'); fs.writeFileSync(t, ''); fs.unlinkSync(t); base = d; break; } catch (e) {}
  }
  if (!base) base = o.fallbackDir;
  // a download or unpack that was cut off (PC turned off) leaves only temporary folders: clear them
  try { for (const n of fs.readdirSync(base)) if (/^_(download|unpack)/.test(n)) fs.rmSync(path.join(base, n), { recursive: true, force: true }); } catch (e) {}
}
const folder = (name) => path.join(base, name);

function findExe(dir, name, depth) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return null; }
  for (const e of EXES[name]) if (ents.some((x) => x.isFile() && x.name.toLowerCase() === e)) return path.join(dir, ents.find((x) => x.name.toLowerCase() === e).name);
  if (depth > 0) for (const x of ents) if (x.isDirectory()) { const f = findExe(path.join(dir, x.name), name, depth - 1); if (f) return f; }
  return null;
}

// JOYRYX's copy, if it has one: { dir, exe, version, own: true }
function own(name) {
  if (!base || !NAMES[name]) return null;
  const d = folder(name);
  let info = null; try { info = JSON.parse(fs.readFileSync(path.join(d, MARK), 'utf8')); } catch (e) { return null; }
  const exe = path.join(d, info.exe || '');
  if (!info.exe || !exists(exe)) return null;
  return { dir: d, exe, version: info.version || '', installed: info.installed || 0, own: true };
}
function status() {
  const out = { dir: base };
  for (const n of Object.keys(NAMES)) { const o = own(n), j = jobs[n]; out[n] = { installed: !!o, version: o ? o.version : '', busy: j ? j.state : '', pct: j ? j.pct : 0 }; }
  return out;
}

// ----- where to get them -----
const semver = (v) => v.split('.').map(Number);
const newer = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function latest(name) {
  if (name === 'pcsx2') {
    const r = await fetch('https://api.github.com/repos/PCSX2/pcsx2/releases/latest', { headers: Object.assign({ Accept: 'application/vnd.github+json' }, UA) });
    if (!r.ok) throw new Error(r.status === 403 ? 'GitHub is busy right now. Try again in a few minutes.' : 'GitHub said ' + r.status);
    const rel = await r.json();
    const a = (rel.assets || []).find((x) => /windows-x64-Qt\.7z$/i.test(x.name) && !/symbols/i.test(x.name) && /^https:\/\/github\.com\/PCSX2\/pcsx2\//.test(x.browser_download_url));
    if (!a) throw new Error('PCSX2\'s latest release has no Windows download yet');
    return { version: String(rel.tag_name || '').replace(/^v/, ''), url: a.browser_download_url, size: a.size, sha: /^sha256:[0-9a-f]{64}$/i.test(a.digest || '') ? a.digest.slice(7).toLowerCase() : '', file: a.name };
  }
  if (name === 'retroarch') {
    const r = await fetch('https://buildbot.libretro.com/stable/', { headers: UA });
    if (!r.ok) throw new Error('libretro\'s server said ' + r.status);
    const html = await r.text();
    const vers = [...new Set([...html.matchAll(/href="(?:\/stable\/)?(\d+\.\d+\.\d+)\/"/g)].map((m) => m[1]))].sort((a, b) => (newer(a, b) ? -1 : newer(b, a) ? 1 : 0));
    for (const v of vers.slice(0, 4)) { // newest first; a version still being uploaded may not have the Windows file yet
      const url = 'https://buildbot.libretro.com/stable/' + v + '/windows/x86_64/RetroArch.7z';
      const h = await fetch(url, { method: 'HEAD', headers: UA }).catch(() => null);
      if (h && h.ok) return { version: v, url, size: +(h.headers.get('content-length') || 0), sha: '', file: 'RetroArch.7z' };
    }
    throw new Error('couldn\'t find RetroArch\'s Windows download');
  }
  throw new Error('unknown emulator');
}

// ----- download, unpack, set up -----
async function download(rel, dest, onPct) {
  const r = await fetch(rel.url, { headers: UA });
  if (!r.ok || !r.body) throw new Error('the download didn\'t start (' + r.status + ')');
  const total = rel.size || +(r.headers.get('content-length') || 0);
  const out = fs.createWriteStream(dest), h = crypto.createHash('sha256');
  let got = 0, last = -1;
  try {
    for await (const c of r.body) {
      const b = Buffer.from(c); h.update(b); got += b.length;
      if (!out.write(b)) await new Promise((res) => out.once('drain', res));
      const pct = total ? Math.floor(got / total * 100) : 0; if (pct !== last) { last = pct; onPct(pct, got, total); }
    }
  } finally { await new Promise((res) => out.end(res)); }
  if ((total && got !== total) || (rel.sha && h.digest('hex') !== rel.sha)) throw new Error('the download was damaged. Please try again.');
}
function unpack(archive, dest, onPct) {
  return new Promise((resolve, reject) => {
    // 7-Zip ships with JOYRYX; Windows' own tar can also open .7z files if it's ever missing
    const use7z = sevenZip && exists(sevenZip);
    const cmd = use7z ? sevenZip : 'tar', args = use7z ? ['x', '-y', '-bsp1', '-bso0', '-bse1', '-o' + dest, archive] : ['-xf', archive, '-C', dest];
    if (!use7z) fs.mkdirSync(dest, { recursive: true });
    const p = spawn(cmd, args, { windowsHide: true });
    let err = '';
    p.stdout.on('data', (d) => { const m = String(d).match(/(\d+)%/g); if (m) onPct(+m[m.length - 1].slice(0, -1)); });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => reject(new Error('couldn\'t unpack it: ' + e.message)));
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error('couldn\'t unpack it' + (err ? ': ' + err.trim().split('\n').pop() : '')))));
  });
}

async function install(name, progress) {
  if (!NAMES[name]) throw new Error('unknown emulator');
  if (jobs[name]) return jobs[name].promise;
  const job = jobs[name] = { state: 'checking', pct: 0 };
  const tell = (state, pct, extra) => { job.state = state; job.pct = pct || 0; progress && progress(Object.assign({ name, title: NAMES[name], state, pct: job.pct }, extra || {})); };
  job.promise = (async () => {
    const tag = Date.now().toString(36);
    const dl = path.join(base, '_download-' + name + '-' + tag), tmp = path.join(base, '_unpack-' + name + '-' + tag);
    try {
      tell('checking');
      const rel = await latest(name);
      fs.mkdirSync(dl, { recursive: true });
      const archive = path.join(dl, rel.file.replace(/[^\w.-]/g, '_'));
      await download(rel, archive, (pct, got, total) => tell('downloading', pct, { got, total, version: rel.version }));
      tell('unpacking', 0, { version: rel.version });
      await unpack(archive, tmp, (pct) => tell('unpacking', pct, { version: rel.version }));
      const exe = findExe(tmp, name, 3);
      if (!exe) throw new Error(NAMES[name] + ' wasn\'t in the download');
      // the folder that holds the program becomes JOYRYX's copy; an older copy is replaced only once the new one is ready
      const root = path.dirname(exe), dest = folder(name), old = dest + '-old-' + tag;
      if (exists(dest)) fs.renameSync(dest, old);
      try { fs.renameSync(root, dest); } catch (e) { if (exists(old)) fs.renameSync(old, dest); throw e; }
      keepFrom(old, dest, name);
      fs.rmSync(old, { recursive: true, force: true });
      tell('setting up', 100, { version: rel.version });
      const info = { name, version: rel.version, exe: path.basename(exe), installed: Date.now(), source: rel.url };
      fs.writeFileSync(path.join(dest, MARK), JSON.stringify(info, null, 2));
      prepare(name, own(name));
      tell('done', 100, { version: rel.version });
      return own(name);
    } catch (e) {
      tell('error', 0, { error: e.message || String(e) });
      throw e;
    } finally {
      fs.rmSync(dl, { recursive: true, force: true });
      fs.rmSync(tmp, { recursive: true, force: true });
      delete jobs[name];
    }
  })();
  return job.promise;
}
// On an update, keep the settings and add-ons from the old copy (RetroArch's cores and config, PCSX2's inis)
function keepFrom(old, dest, name) {
  if (!exists(old)) return;
  const keep = name === 'retroarch' ? ['retroarch.cfg', 'cores', 'system', 'config', 'playlists', 'thumbnails'] : ['inis', 'bios', 'portable.ini', 'cache', 'covers', 'gamesettings', 'cheats', 'patches', 'inputprofiles'];
  for (const k of keep) {
    const a = path.join(old, k), b = path.join(dest, k);
    if (!exists(a)) continue;
    try { if (exists(b)) fs.rmSync(b, { recursive: true, force: true }); fs.renameSync(a, b); } catch (e) {}
  }
}
function remove(name) {
  if (!NAMES[name] || jobs[name]) return false;
  try { fs.rmSync(folder(name), { recursive: true, force: true }); } catch (e) { return false; }
  return true;
}

// ----- simple ini editing (keeps everything else in the file as it is) -----
function iniSet(file, values, onlyIfMissing) {
  let lines = []; try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/); } catch (e) {}
  for (const [sec, kv] of Object.entries(values)) {
    let start = lines.findIndex((l) => l.trim().toLowerCase() === '[' + sec.toLowerCase() + ']');
    if (start < 0) { if (lines.length && lines[lines.length - 1].trim()) lines.push(''); lines.push('[' + sec + ']'); start = lines.length - 1; }
    let end = lines.findIndex((l, i) => i > start && /^\s*\[.+\]\s*$/.test(l)); if (end < 0) end = lines.length;
    for (const [k, v] of Object.entries(kv)) {
      const i = lines.findIndex((l, j) => j > start && j < end && l.split('=')[0].trim().toLowerCase() === k.toLowerCase());
      if (i >= 0) { if (!onlyIfMissing) lines[i] = k + ' = ' + v; }
      else { lines.splice(end, 0, k + ' = ' + v); end++; }
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\r\n').replace(/(\r\n)+$/, '') + '\r\n');
}
function iniGet(file, sec, key) {
  let cur = '';
  try {
    for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const s = l.match(/^\s*\[(.+)\]\s*$/); if (s) { cur = s[1].toLowerCase(); continue; }
      if (cur === sec.toLowerCase() && l.split('=')[0].trim().toLowerCase() === key.toLowerCase()) return l.slice(l.indexOf('=') + 1).trim();
    }
  } catch (e) {}
  return '';
}

// A controller works straight away in PCSX2: player 1 is the first controller, laid out like a PS2 pad
const PAD = {
  Type: 'DualShock2', Up: 'SDL-0/DPadUp', Right: 'SDL-0/DPadRight', Down: 'SDL-0/DPadDown', Left: 'SDL-0/DPadLeft',
  Triangle: 'SDL-0/Y', Circle: 'SDL-0/B', Cross: 'SDL-0/A', Square: 'SDL-0/X', Select: 'SDL-0/Back', Start: 'SDL-0/Start',
  L1: 'SDL-0/LeftShoulder', R1: 'SDL-0/RightShoulder', L2: 'SDL-0/+LeftTrigger', R2: 'SDL-0/+RightTrigger', L3: 'SDL-0/LeftStick', R3: 'SDL-0/RightStick',
  LUp: 'SDL-0/-LeftY', LRight: 'SDL-0/+LeftX', LDown: 'SDL-0/+LeftY', LLeft: 'SDL-0/-LeftX',
  RUp: 'SDL-0/-RightY', RRight: 'SDL-0/+RightX', RDown: 'SDL-0/+RightY', RLeft: 'SDL-0/-RightX',
  LargeMotor: 'SDL-0/LargeMotor', SmallMotor: 'SDL-0/SmallMotor'
};

// Sets a fresh copy up once: portable mode, TV-friendly settings, a controller, saves kept outside the program folder.
// Settings you change later in the emulator are kept (only missing ones are filled in).
function prepare(name, o) {
  if (!o) return;
  const saves = path.join(savesRoot || path.join(o.dir, '..'), 'saves');
  if (name === 'pcsx2') {
    try { if (!exists(path.join(o.dir, 'portable.ini'))) fs.writeFileSync(path.join(o.dir, 'portable.ini'), ''); } catch (e) {}
    const ini = path.join(o.dir, 'inis', 'PCSX2.ini');
    const fresh = !exists(ini);
    const mc = path.join(saves, 'ps2', 'memcards'), st = path.join(saves, 'ps2', 'states');
    try { fs.mkdirSync(mc, { recursive: true }); fs.mkdirSync(st, { recursive: true }); } catch (e) {}
    iniSet(ini, {
      UI: { SetupWizardIncomplete: 'false', ConfirmShutdown: 'false', StartFullscreen: 'true', HideMouseCursor: 'true', DoubleClickTogglesFullscreen: 'false' },
      Folders: { Bios: 'bios', MemoryCards: mc, Savestates: st },
      InputSources: { SDL: 'true', SDLControllerEnhancedMode: 'true' },
      AutoUpdater: { CheckAtStartup: 'false' }
    }, !fresh);
    if (fresh || !iniGet(ini, 'Pad1', 'Cross')) iniSet(ini, { Pad1: PAD }, true);
  }
  if (name === 'retroarch') {
    const cfg = path.join(o.dir, 'retroarch.cfg');
    if (!exists(cfg)) {
      const sv = path.join(saves, 'retroarch'), ss = path.join(saves, 'retroarch', 'states');
      try { fs.mkdirSync(ss, { recursive: true }); } catch (e) {}
      fs.writeFileSync(cfg, [
        '# Started by JOYRYX. RetroArch adds the rest of its settings here.',
        'savefile_directory = "' + sv + '"', 'savestate_directory = "' + ss + '"', 'system_directory = ":\\system"',
        'video_fullscreen = "true"', 'menu_show_core_updater = "true"', 'input_autodetect_enable = "true"', 'pause_nonactive = "false"',
        'check_firmware_before_loading = "false"', 'menu_show_online_updater = "true"', ''
      ].join('\r\n'));
    }
  }
}

// Before each PS2 game: give PCSX2 a BIOS to use if it has none picked (or the picked one is gone)
function pcsx2Bios(o, files) {
  if (!o || !o.own || !files || !files.length) return;
  const ini = path.join(o.dir, 'inis', 'PCSX2.ini'), cur = iniGet(ini, 'Filenames', 'BIOS');
  if (cur && exists(path.join(o.dir, 'bios', cur))) return;
  iniSet(ini, { Filenames: { BIOS: path.basename(files[0]) } });
}

// Before each RetroArch game: copy your BIOS files into its system folder, and the GameCube/PSP support files
// those cores need (libretro's own system packs) the first time they're used.
const PACKS = { dolphin: { check: path.join('dolphin-emu', 'Sys'), url: 'https://buildbot.libretro.com/assets/system/Dolphin.zip' }, ppsspp: { check: 'PPSSPP', url: 'https://buildbot.libretro.com/assets/system/PPSSPP.zip' } };
async function retroarchReady(o, core, biosDir) {
  if (!o || !o.own) return;
  const sys = path.join(o.dir, 'system');
  try { fs.mkdirSync(sys, { recursive: true }); } catch (e) {}
  const copy = (from, to, depth) => {
    let ents = []; try { ents = fs.readdirSync(from, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      const a = path.join(from, e.name), b = path.join(to, e.name);
      if (e.isDirectory() && depth > 0 && !/^ps2$/i.test(e.name)) { try { fs.mkdirSync(b, { recursive: true }); } catch (x) {} copy(a, b, depth - 1); }
      else if (e.isFile() && !exists(b) && fs.statSync(a).size < 64 * 1048576) { try { fs.copyFileSync(a, b); } catch (x) {} }
    }
  };
  if (biosDir) copy(biosDir, sys, 1);
  const pack = PACKS[core];
  if (pack && !exists(path.join(sys, pack.check))) {
    const tag = Date.now().toString(36), zip = path.join(base, '_download-' + core + '-' + tag + '.zip');
    try {
      await download({ url: pack.url, size: 0, sha: '' }, zip, () => {});
      await unpack(zip, sys, () => {});
    } finally { fs.rmSync(zip, { force: true }); }
  }
}

module.exports = { init, own, status, latest, install, remove, prepare, pcsx2Bios, retroarchReady, iniSet, iniGet, folder: (n) => (base ? folder(n) : null), NAMES };
