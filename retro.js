// JOYRYX Retro: plays your own game files with emulators built into JOYRYX (EmulatorJS), in a full-screen
// JOYRYX window with its own pause menu, save states and console art beside the picture. RetroArch never shows.
// Files are served to that window through the joyryx-retro:// scheme, which only hands out JOYRYX's player,
// the bundled emulators, and the one game (plus its BIOS and disc tracks) being played right now.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, net, session, screen } = require('electron');
const RS = require('./retro-systems');
const PS2 = require('./pcsx2');
const ZS = require('./zipsniff');

const SCHEME = 'joyryx-retro';
const PARTITION = 'persist:joyryx-retro';
const DEFAULTS = { bezel: 'console', look: 'sharp', size: 'fit', hint: true, autosave: true };
let opts = null, win = null, cur = null;

const sysById = (id) => RS.SYSTEMS.find((s) => s.id === id) || null;
const exists = (p) => { try { return fs.existsSync(p); } catch (e) { return false; } };
const safeName = (s) => String(s || 'game').replace(/[^a-z0-9 ._()-]/gi, '').trim().slice(0, 80) || 'game';
function inside(base, p) { const r = path.relative(base, p); return r && !r.startsWith('..') && !path.isAbsolute(r); }

function init(o) { opts = o; }
const root = () => opts.romsRoot();
const biosDir = () => path.join(root(), 'bios');
const statesDir = (sysId) => path.join(root(), 'saves', sysId);

// ---------- settings: one set for all systems, and changes per system on top ----------
function settingsFor(sysId) {
  const st = opts.getSettings();
  return Object.assign({}, DEFAULTS, st.retro || {}, (st.retroSys || {})[sysId] || {});
}
function setSettings(patch, sysId) {
  const st = opts.getSettings(), clean = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (k === 'bezel' && ['console', 'art', 'minimal', 'off'].includes(v)) clean[k] = v;
    if (k === 'look' && ['sharp', 'smooth', 'crt', 'lcd'].includes(v)) clean[k] = v;
    if (k === 'size' && ['fit', 'full'].includes(v)) clean[k] = v;
    if (k === 'engine' && ['builtin', 'retroarch'].includes(v)) clean[k] = v;
    if ((k === 'hint' || k === 'autosave') && typeof v === 'boolean') clean[k] = v;
    if (k === 'stick' && ['dpad', 'analog'].includes(v)) clean[k] = v;
    if (k === 'layout' && v && typeof v === 'object') {
      const map = {};
      for (const [r, src] of Object.entries(v.map || {})) if (/^\d+$/.test(r) && +r < 16 && Number.isInteger(src) && src >= -1 && src <= 16) map[r] = src;
      clean.layout = { style: v.style === 'letter' ? 'letter' : 'position', map };
    }
  }
  // controllers taught in the player (Pause > Controls > Set up my controller): kept for every system
  if (patch && patch.pads && typeof patch.pads === 'object') {
    const okBind = (b) => b && typeof b === 'object' && Number.isInteger(b.i) && b.i >= 0 && b.i < 64 &&
      ((b.t === 'b') || (b.t === 'axis' && (b.dir === 1 || b.dir === -1)) || (b.t === 'hat' && typeof b.v === 'number' && Math.abs(b.v) <= 2));
    const pads = Object.assign({}, st.retroPads);
    for (const [id, prof] of Object.entries(patch.pads)) {
      if (typeof id !== 'string' || id.length > 200 || !prof || typeof prof !== 'object') continue;
      const b = {};
      for (const [i, bd] of Object.entries(prof.b || {})) if (/^\d+$/.test(i) && +i <= 16 && okBind(bd)) b[i] = bd.t === 'b' ? { t: 'b', i: bd.i } : bd.t === 'axis' ? { t: 'axis', i: bd.i, dir: bd.dir } : { t: 'hat', i: bd.i, v: +bd.v.toFixed(3) };
      pads[id] = { b, n: String(prof.n || '').slice(0, 60) };
    }
    const ids = Object.keys(pads); if (ids.length > 30) ids.slice(0, ids.length - 30).forEach((k) => delete pads[k]);
    st.retroPads = pads;
  }
  if (sysId && sysById(sysId)) { st.retroSys = Object.assign({}, st.retroSys); st.retroSys[sysId] = Object.assign({}, st.retroSys[sysId], clean); }
  else st.retro = Object.assign({}, st.retro, clean);
  opts.saveSettings();
  return info();
}
function resetSystem(sysId) { const st = opts.getSettings(); if (st.retroSys) { delete st.retroSys[sysId]; opts.saveSettings(); } return info(); }

// ---------- BIOS ----------
function biosFiles() {
  const out = {};
  try { for (const f of fs.readdirSync(biosDir())) out[f.toLowerCase()] = path.join(biosDir(), f); } catch (e) {}
  return out;
}
function biosStatus() {
  const have = biosFiles();
  let ps2 = null; const ps2Found = () => (ps2 || (ps2 = require('./pcsx2').biosIn([biosDir(), path.join(biosDir(), 'ps2')]).map((f) => path.basename(f))));
  return RS.SYSTEMS.filter((s) => s.bios).map((s) => {
    const groups = s.bios.map((b) => { const found = b.any === 'ps2' ? ps2Found() : b.files.filter((f) => have[f.toLowerCase()]); return { files: b.files, any: b.any || null, found, required: b.required, note: b.note }; });
    const ok = groups.every((g) => !g.required || g.found.length);
    return { id: s.id, t: s.t, ok, required: groups.some((g) => g.required), groups };
  });
}
function biosFor(sys) {
  if (!sys.bios) return null;
  const have = biosFiles();
  for (const b of sys.bios) for (const f of b.files) if (have[f.toLowerCase()]) return have[f.toLowerCase()];
  return null;
}

// ---------- disc games: the track files a .cue, .gdi or .m3u points at ----------
function discFiles(file) {
  const dir = path.dirname(file), out = {}, ext = path.extname(file).toLowerCase();
  const add = (name) => { const n = path.basename(String(name).trim()); if (n && exists(path.join(dir, n))) out[n] = path.join(dir, n); return n; };
  const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
  const cue = (f) => { for (const m of read(f).matchAll(/^\s*FILE\s+"?([^"\r\n]+?)"?\s+\w+\s*$/gim)) add(m[1]); };
  if (ext === '.cue') cue(file);
  else if (ext === '.gdi') { for (const line of read(file).split(/\r?\n/).slice(1)) { const m = line.match(/^\s*\d+\s+\d+\s+\d+\s+\d+\s+"?([^"]+?)"?\s+\d+\s*$/); if (m) add(m[1]); } }
  else if (ext === '.m3u') { for (const line of read(file).split(/\r?\n/)) { const l = line.trim(); if (!l || l.startsWith('#')) continue; const n = add(l); if (/\.cue$/i.test(n)) cue(path.join(dir, n)); } }
  return out;
}

// ---------- the joyryx-retro:// scheme ----------
function registerPrivileges() { return { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }; }
function handler(appDir) {
  const player = path.join(appDir, 'retro'), ejs = path.join(appDir, 'emulator');
  return async (req) => {
    try {
      const u = new URL(req.url);
      const parts = decodeURIComponent(u.pathname).split('/').filter(Boolean);
      let file = null;
      if (parts[0] === 'player') { const f = path.join(player, ...parts.slice(1)); if (inside(player, f)) file = f; }
      else if (parts[0] === 'ejs') { const f = path.join(ejs, ...parts.slice(1)); if (inside(ejs, f)) file = f; }
      else if (cur && parts[0] === 'game' && parts[1] === path.basename(cur.file)) file = cur.file;
      else if (cur && parts[0] === 'disc' && cur.disc[parts[1]]) file = cur.disc[parts[1]];
      else if (cur && parts[0] === 'bios' && cur.bios && parts[1] === path.basename(cur.bios)) file = cur.bios;
      else if (cur && parts[0] === 'state' && /^slot\d\.png$/.test(parts[1] || '')) file = path.join(statesDir(cur.sys.id), safeName(cur.game.title) + '.' + parts[1]);
      else if (cur && parts[0] === 'cover' && cur.coverFile) file = cur.coverFile; // the scraped cover saved on this PC
      if (!file || !exists(file) || !fs.statSync(file).isFile()) return new Response('Not found', { status: 404 });
      const res = await net.fetch(pathToFileURL(file).toString());
      const h = new Headers(res.headers);
      h.set('Cache-Control', 'no-store'); h.set('Access-Control-Allow-Origin', SCHEME + '://app');
      if (/\.data$|\.wasm$/i.test(file)) h.set('Content-Type', 'application/octet-stream');
      return new Response(res.body, { status: res.status, headers: h });
    } catch (e) { return new Response('Error', { status: 500 }); }
  };
}
function registerHandler(appDir) {
  const h = handler(appDir);
  session.fromPartition(PARTITION).protocol.handle(SCHEME, h);
}

// ---------- save states (kept next to your games, in ROMs\saves\<system>) ----------
function stateFile(slot) { return path.join(statesDir(cur.sys.id), safeName(cur.game.title) + '.slot' + slot); }
function listStates() {
  if (!cur) return [];
  const out = [];
  for (let slot = 0; slot <= 3; slot++) {
    const f = stateFile(slot) + '.state';
    if (exists(f)) { const st = fs.statSync(f); out.push({ slot, mtime: st.mtimeMs, shot: exists(stateFile(slot) + '.png') ? SCHEME + '://app/state/slot' + slot + '.png?t=' + Math.round(st.mtimeMs) : '' }); }
  }
  return out;
}
function saveState(slot, data, png) {
  if (!cur || !(slot >= 0 && slot <= 3) || !data) return { error: 'nothing to save' };
  fs.mkdirSync(statesDir(cur.sys.id), { recursive: true });
  fs.writeFileSync(stateFile(slot) + '.state', Buffer.from(data));
  const m = /^data:image\/png;base64,(.+)$/.exec(png || '');
  if (m) fs.writeFileSync(stateFile(slot) + '.png', Buffer.from(m[1], 'base64'));
  return { ok: true, states: listStates() };
}
function loadState(slot) {
  if (!cur) return null;
  const f = stateFile(slot) + '.state';
  return exists(f) ? new Uint8Array(fs.readFileSync(f)) : null;
}
// For the Arcade's Save states screen: every state saved through JOYRYX Retro.
function allStates(games) {
  const out = [];
  for (const g of games || []) {
    const s = sysById(g.system); if (!s) continue;
    for (let slot = 0; slot <= 3; slot++) {
      const f = path.join(statesDir(s.id), safeName(g.title) + '.slot' + slot + '.state');
      if (exists(f)) { const st = fs.statSync(f); const png = f.replace(/\.state$/, '.png'); out.push({ gameId: g.id, title: g.title, system: s.id, systemName: s.t, slot, mtime: st.mtimeMs, shot: exists(png) ? pathToFileURL(png).href : '' }); }
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

// ---------- playing ----------
function canPlay(game) { const s = sysById(game && game.system); return !!(s && s.core && settingsFor(s.id).engine !== 'retroarch'); }
// A cover saved on this PC (by the scraper) reaches the player through this scheme; web covers are used as they are.
function coverUrl(g) {
  const c = (g.art && g.art.cover) || '';
  if (/^file:/i.test(c)) { try { cur.coverFile = require('url').fileURLToPath(c); return SCHEME + '://app/cover/art.png'; } catch (e) { return ''; } }
  cur.coverFile = null;
  return /^https:/i.test(c) ? c : '';
}
function ctxForPlayer() {
  if (!cur) return null;
  const g = cur.game, s = cur.sys, base = SCHEME + '://app/';
  return {
    game: { id: g.id, title: g.title, cover: coverUrl(g), file: path.basename(cur.file) },
    sys: { id: s.id, t: s.t, full: s.full, maker: s.maker, year: s.year, family: s.family, c: s.c, core: s.core, aspect: s.aspect },
    urls: { game: base + 'game/' + encodeURIComponent(path.basename(cur.file)), bios: cur.bios ? base + 'bios/' + encodeURIComponent(path.basename(cur.bios)) : '',
      disc: Object.fromEntries(Object.keys(cur.disc).map((n) => ['/' + n, base + 'disc/' + encodeURIComponent(n)])) },
    settings: settingsFor(s.id), states: listStates(), resume: cur.resume, pads: opts.getSettings().retroPads || {}
  };
}
function launch(game, o) {
  const s = sysById(game.system);
  if (!s || !s.core) return { error: s ? s.t + ' games need RetroArch' : 'Unknown system' };
  if (!game.file || !exists(game.file)) return { error: 'The game file is missing. Rescan your games.' };
  const miss = (s.bios || []).find((b) => b.required && !b.files.some((f) => biosFiles()[f.toLowerCase()]));
  if (miss) return { error: 'nobios', system: s.id, files: miss.files };
  if (win && !win.isDestroyed()) win.destroy();
  cur = { game, sys: s, file: game.file, bios: biosFor(s), disc: discFiles(game.file), resume: o && o.resume };
  const disp = o && o.display ? o.display : screen.getPrimaryDisplay();
  win = new BrowserWindow({ x: disp.bounds.x, y: disp.bounds.y, width: disp.bounds.width, height: disp.bounds.height, show: false, frame: false, backgroundColor: '#000000',
    title: game.title + ' · JOYRYX', icon: opts.icon, autoHideMenuBar: true,
    webPreferences: { preload: path.join(opts.appDir, 'retro-preload.js'), partition: PARTITION, contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' } });
  win.setMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(SCHEME + '://')) e.preventDefault(); });
  win.once('ready-to-show', () => { if (!win) return; win.show(); win.setFullScreen(true); win.focus(); });
  win.on('closed', () => { const g = cur && cur.game; win = null; cur = null; if (g) opts.onState({ id: g.id, state: 'ended' }); });
  win.loadURL(SCHEME + '://app/player/player.html');
  opts.onState({ id: game.id, state: 'running' });
  return { ok: true };
}
const isSender = (e) => !!(win && !win.isDestroyed() && e.sender === win.webContents);
function isOpen() { return !!(win && !win.isDestroyed()); }
function focus() { if (isOpen()) { win.show(); win.focus(); } }
function openMenu() { if (!isOpen()) return false; focus(); win.webContents.send('retro:menu'); return true; }
function close() { if (isOpen()) win.webContents.send('retro:quit'); setTimeout(() => { if (isOpen()) win.destroy(); }, 4000); }
function closeNow() { if (isOpen()) win.destroy(); }
const runningId = () => (cur ? cur.game.id : null);

// ---------- adding games: copy files from another folder (a USB stick, Downloads) into the right system folders ----------
function systemForFolder(name) {
  const n = String(name).toLowerCase().trim();
  const s = RS.SYSTEMS.find((x) => x.id === n || x.t.toLowerCase() === n || x.full.toLowerCase() === n);
  return s || (RS.ALIASES[n] ? sysById(RS.ALIASES[n]) : null);
}
// A folder named after a console, exactly or inside a longer name ("snes-romset-ultra-us").
const guessFolder = (name) => systemForFolder(name) || ZS.folderGuess(name, systemForFolder);
async function importFrom(dir, forceSys) {
  const forced = forceSys ? sysById(forceSys) : null;
  if (!dir || !exists(dir)) return { error: 'That folder is gone' };
  const R = root(), res = { copied: 0, bios: 0, already: 0, unknown: [], bySystem: {} };
  const biosNames = new Set(RS.SYSTEMS.flatMap((s) => (s.bios || []).flatMap((b) => b.files.map((f) => f.toLowerCase()))));
  const copyTo = async (src, destDir) => {
    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, path.basename(src));
    if (exists(dest)) { res.already++; return false; }
    await fs.promises.copyFile(src, dest); return true;
  };
  const walk = async (d, depth, sys) => {
    if (depth > 4) return;
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    const names = ents.map((e) => e.name.toLowerCase());
    for (const e of ents) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^(saves|states|\$)/i.test(e.name)) await walk(full, depth + 1, systemForFolder(e.name) || sys || ZS.folderGuess(e.name, systemForFolder)); continue; }
      const low = e.name.toLowerCase(), ext = path.extname(low).slice(1);
      if (biosNames.has(low) || (/\.bin$/i.test(low) && PS2.isPs2Bios(full))) { if (await copyTo(full, path.join(R, 'bios'))) res.bios++; continue; }
      let s = sys && (sys.ext.includes(ext) || RS.SHARED_EXT.includes(ext)) ? sys : null;
      if (!s) s = RS.SYSTEMS.find((x) => x.ext.includes(ext)) || null;
      if (ext === 'zip') s = ZS.zipSystem(full, RS.SYSTEMS, RS.SHARED_EXT) || s; // what's inside wins over the folder
      if (!s && forced && (forced.ext.includes(ext) || ['zip', '7z'].includes(ext))) s = forced;
      if (!s) { if (RS.SHARED_EXT.includes(ext) && res.unknown.length < 40) res.unknown.push(e.name); continue; }
      if (ext === 'bin' && names.some((n) => n.endsWith('.cue'))) continue; // copied with its .cue
      if (await copyTo(full, path.join(R, s.id))) { res.copied++; res.bySystem[s.t] = (res.bySystem[s.t] || 0) + 1; }
      if (['cue', 'gdi', 'm3u'].includes(ext)) for (const f of Object.values(discFiles(full))) await copyTo(f, path.join(R, s.id));
    }
  };
  await walk(dir, 0, guessFolder(path.basename(dir)) || forced);
  return res;
}

// Adds BIOS files from any folder (a USB stick, Downloads): every file JOYRYX recognises is copied into the BIOS
// folder: known names for each console, and PS2 BIOS files by their contents (their names vary).
async function addBios(dir) {
  if (!dir || !exists(dir)) return { error: 'That folder is gone' };
  const known = new Map();
  for (const s of RS.SYSTEMS) for (const b of (s.bios || [])) for (const f of b.files) known.set(f.toLowerCase(), s.t);
  const res = { added: [], already: [], checked: 0 };
  const walk = async (d, depth) => {
    if (depth > 3 || res.checked > 5000) return;
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) { if (!e.name.startsWith('$') && !e.name.startsWith('.')) await walk(full, depth + 1); continue; }
      res.checked++;
      const low = e.name.toLowerCase(), sysName = known.get(low) || (/\.(bin|rom)$/i.test(low) && PS2.isPs2Bios(full) ? 'PlayStation 2' : null);
      if (!sysName) continue;
      fs.mkdirSync(biosDir(), { recursive: true });
      const dest = path.join(biosDir(), e.name);
      if (exists(dest)) { res.already.push({ file: e.name, sys: sysName }); continue; }
      await fs.promises.copyFile(full, dest); res.added.push({ file: e.name, sys: sysName });
    }
  };
  await walk(dir, 0);
  return res;
}

function ensureFolders() {
  const R = root();
  try {
    for (const s of RS.SYSTEMS) fs.mkdirSync(path.join(R, s.id), { recursive: true });
    fs.mkdirSync(path.join(R, 'bios'), { recursive: true });
    const readme = path.join(R, 'READ ME.txt');
    const txt = 'JOYRYX Retro\r\n\r\nPut your own game files in the folder for their system, for example snes for Super Nintendo games.\r\n' +
      'Put BIOS files (only some systems need them) straight into the bios folder.\r\nThen open the Arcade page in JOYRYX and choose Rescan.\r\n\r\n' +
      'Folders:\r\n' + RS.SYSTEMS.map((s) => '  ' + s.id + ' = ' + s.full + (s.core ? '' : s.standalone === 'pcsx2' ? ' (plays through PCSX2, free)' : ' (needs RetroArch)')).join('\r\n') + '\r\n\r\nSave states are kept in the saves folder.\r\n';
    fs.writeFileSync(readme, txt);
  } catch (e) {}
  return R;
}

function info() {
  return {
    root: root(), biosDir: biosDir(), defaults: Object.assign({}, DEFAULTS, opts.getSettings().retro || {}), perSystem: opts.getSettings().retroSys || {},
    systems: RS.SYSTEMS.map((s) => ({ id: s.id, t: s.t, full: s.full, maker: s.maker, year: s.year, family: s.family, c: s.c, builtin: !!s.core, standalone: s.standalone || null, ext: s.ext, bios: !!s.bios, folder: path.join(root(), s.id), settings: settingsFor(s.id) })),
    bios: biosStatus()
  };
}

module.exports = { SCHEME, init, registerPrivileges, registerHandler, launch, canPlay, isSender, isOpen, focus, openMenu, close, closeNow, runningId, ctxForPlayer,
  saveState, loadState, listStates, allStates, setSettings, resetSystem, settingsFor, importFrom, addBios, ensureFolders, info, biosStatus, sysById };
