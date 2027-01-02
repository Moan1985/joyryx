// Emulators: Joyryx plays your own game files (ROMs and disc images) through RetroArch, a free emulator app.
// Joyryx finds RetroArch, downloads the emulator part ("core") each system needs from libretro's official
// build server, scans your game folders, and fetches cover art from libretro's thumbnail server.
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { execFile } = require('child_process');

// The systems come from retro-systems.js (shared with JOYRYX Retro, the built-in player). Here "core" is the
// RetroArch core used when a system is set to play through RetroArch, and "db" names libretro's cover art folder.
const RS = require('./retro-systems');
const discid = require('./discid');
const DISC_EXT = ['iso', 'bin', 'img', 'cue'];
const DB = { nes: 'Nintendo - Nintendo Entertainment System', snes: 'Nintendo - Super Nintendo Entertainment System', n64: 'Nintendo - Nintendo 64', gb: 'Nintendo - Game Boy',
  gbc: 'Nintendo - Game Boy Color', gba: 'Nintendo - Game Boy Advance', nds: 'Nintendo - Nintendo DS', virtualboy: 'Nintendo - Virtual Boy', gamecube: 'Nintendo - GameCube',
  mastersystem: 'Sega - Master System - Mark III', genesis: 'Sega - Mega Drive - Genesis', gamegear: 'Sega - Game Gear', segacd: 'Sega - Mega-CD - Sega CD', sega32x: 'Sega - 32X',
  saturn: 'Sega - Saturn', dreamcast: 'Sega - Dreamcast', psx: 'Sony - PlayStation', ps2: 'Sony - PlayStation 2', psp: 'Sony - PlayStation Portable', pce: 'NEC - PC Engine - TurboGrafx 16',
  atari2600: 'Atari - 2600', atari5200: 'Atari - 5200', atari7800: 'Atari - 7800', lynx: 'Atari - Lynx', jaguar: 'Atari - Jaguar', ngp: 'SNK - Neo Geo Pocket Color',
  wswan: 'Bandai - WonderSwan Color', '3do': 'The 3DO Company - 3DO', arcade: 'FBNeo - Arcade Games' };
const SYSTEMS = RS.SYSTEMS.map((x) => ({ id: x.id, t: x.t, db: DB[x.id] || x.full, ext: x.ext, core: x.ra || '', builtin: x.core || '', c: x.c }));
const SHARED_EXT = RS.SHARED_EXT;
const ZS = require('./zipsniff');
const ALIASES = RS.ALIASES;

const BUILDBOT = 'https://buildbot.libretro.com/nightly/windows/x86_64/latest/';
const THUMBS = 'https://thumbnails.libretro.com/';
const RETROARCH_STEAM_APPID = '1118310';

function exists(p) { try { return fs.existsSync(p); } catch (e) { return false; } }
function defaultRoot() { return require('./brand').romsDir(); }

// Makes Documents\JOYRYX ROMs (or keeps an existing Rally ROMs folder) with one folder per system, so there's an obvious place to put game files.
function ensureDefaultFolders() {
  const root = defaultRoot();
  try {
    fs.mkdirSync(root, { recursive: true });
    for (const s of SYSTEMS) fs.mkdirSync(path.join(root, s.id), { recursive: true });
  } catch (e) {}
  return root;
}

function systemForFolder(name) {
  const n = String(name).toLowerCase().trim();
  const s = SYSTEMS.find((x) => x.id === n || x.t.toLowerCase() === n || x.db.toLowerCase() === n);
  if (s) return s;
  return ALIASES[n] ? SYSTEMS.find((x) => x.id === ALIASES[n]) : null;
}

function cleanTitle(file) {
  return path.basename(file, path.extname(file)).replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || path.basename(file);
}
function thumbUrl(sys, file) {
  const name = path.basename(file, path.extname(file)).replace(/[&*/:`<>?\\|"]/g, '_');
  return THUMBS + encodeURIComponent(sys.db) + '/Named_Boxarts/' + encodeURIComponent(name) + '.png';
}

// Walks your game folders (up to 4 levels deep) and works out each file's system from its folder or file type.
function scan(folders) {
  const games = [], seen = new Set();
  const walk = (dir, depth, sys) => {
    if (depth > 4 || games.length > 8000) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    const names = new Set(entries.map((e) => e.name.toLowerCase()));
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth === 0 && /^(bios|saves|states)$/i.test(e.name)) continue; walk(full, depth + 1, systemForFolder(e.name) || sys || ZS.folderGuess(e.name, systemForFolder)); continue; }
      const ext = path.extname(e.name).slice(1).toLowerCase();
      if (!ext) continue;
      let s = sys;
      if (s && !(s.ext.includes(ext) || SHARED_EXT.includes(ext))) s = null;
      if (!s) s = SYSTEMS.find((x) => x.ext.includes(ext)) || null;
      if (ext === 'zip') s = ZS.zipSystem(full, SYSTEMS, SHARED_EXT) || s; // what's inside wins over the folder
      if (ext === 'bin' && [...names].some((n) => n.endsWith('.cue'))) continue; // the .cue file starts the game
      // disc images: the disc itself says which console it is for (a PS2 game in the wrong folder, or loose)
      if (DISC_EXT.includes(ext)) { const id = discid.sniff(full); if (id) s = SYSTEMS.find((x) => x.id === id) || s; else if (!s || ext === 'bin') continue; }
      if (!s) continue;
      if ((ext === 'cue' || ext === 'chd') && [...names].some((n) => n.endsWith('.m3u'))) continue; // multi-disc list wins
      const id = 'emu-' + Buffer.from(require('./brand').stableRomPath(full).toLowerCase()).toString('base64').replace(/[^a-z0-9]/gi, '').slice(-40);
      if (seen.has(id)) continue;
      seen.add(id);
      games.push({ id, launcher: 'emu', system: s.id, systemName: s.t, title: cleanTitle(e.name), file: full, installDir: '', art: { cover: thumbUrl(s, e.name) }, minutes: 0, lastPlayed: 0 });
    }
  };
  for (const f of folders) if (exists(f)) walk(f, 0, systemForFolder(path.basename(f)) || ZS.folderGuess(path.basename(f), systemForFolder));
  games.sort((a, b) => a.title.localeCompare(b.title));
  return games;
}

function steamLibraries(steamRoot) {
  const out = steamRoot ? [steamRoot] : [];
  if (!steamRoot) return out;
  try {
    const txt = fs.readFileSync(path.join(steamRoot, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of txt.matchAll(/"path"\s+"([^"]+)"/g)) out.push(m[1].replace(/\\\\/g, '\\'));
  } catch (e) {}
  return out;
}

function findRetroArch(settings, steamRoot) {
  const c = [];
  if (settings.retroarchPath) c.push(settings.retroarchPath);
  else { const own = require('./emuhome').own('retroarch'); if (own) return { dir: own.dir, exe: own.exe, steam: false, own: true, version: own.version }; } // JOYRYX's own copy
  for (const lib of steamLibraries(steamRoot)) c.push(path.join(lib, 'steamapps', 'common', 'RetroArch'));
  c.push('C:\\RetroArch-Win64', 'C:\\RetroArch', path.join(process.env.ProgramFiles || 'C:\\Program Files', 'RetroArch'),
    path.join(process.env.APPDATA || '', 'RetroArch'), path.join(os.homedir(), 'RetroArch'));
  for (const d of c) { if (d && exists(path.join(d, 'retroarch.exe'))) return { dir: d, exe: path.join(d, 'retroarch.exe'), steam: /steamapps/i.test(d) }; }
  return null;
}

function coreFile(ra, core) { return path.join(ra.dir, 'cores', core + '_libretro.dll'); }
function coreStatus(ra) {
  const out = {};
  for (const s of SYSTEMS) out[s.id] = !!(ra && s.core && exists(coreFile(ra, s.core)));
  return out;
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const go = (u, hops) => {
      https.get(u, { timeout: 30000 }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && hops < 5) { res.resume(); return go(new URL(res.headers.location, u).toString(), hops + 1); }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('server said ' + res.statusCode)); }
        const out = fs.createWriteStream(dest);
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve(dest)));
        out.on('error', reject);
      }).on('error', reject).on('timeout', function () { this.destroy(new Error('timed out')); });
    };
    go(url, 0);
  });
}

// Downloads a core (a zip with one .dll) from libretro's build server into RetroArch's cores folder.
async function installCore(ra, core) {
  if (!/^[a-z0-9_]+$/.test(core)) throw new Error('bad core name');
  const dir = path.join(ra.dir, 'cores');
  fs.mkdirSync(dir, { recursive: true });
  const zip = path.join(os.tmpdir(), 'joyryx-' + core + '-' + Date.now() + '.zip');
  await download(BUILDBOT + core + '_libretro.dll.zip', zip);
  await new Promise((resolve, reject) => {
    const q = (s) => String(s).replace(/'/g, "''");
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', "Expand-Archive -LiteralPath '" + q(zip) + "' -DestinationPath '" + q(dir) + "' -Force"], { windowsHide: true, timeout: 120000 },
      (err) => (err ? reject(new Error('could not unpack the core (is the folder writable?)')) : resolve()));
  });
  try { fs.unlinkSync(zip); } catch (e) {}
  if (!exists(coreFile(ra, core))) throw new Error('the core did not appear in ' + dir);
  return true;
}

// Joyryx's own RetroArch settings, added on top of yours for games started from Joyryx:
// full screen, keep running when Joyryx comes forward, and Start + Select together quits back to Joyryx.
function rallyConfig(userData) {
  const f = path.join(userData, 'joyryx-retroarch.cfg');
  try { fs.writeFileSync(f, 'video_fullscreen = "true"\ninput_quit_gamepad_combo = "4"\npause_nonactive = "false"\nconfig_save_on_exit = "false"\n'); } catch (e) {}
  return f;
}

function launchSpec(ra, game, userData) {
  const sys = SYSTEMS.find((s) => s.id === game.system);
  return { type: 'exe', exe: ra.exe, cwd: ra.dir, args: ['-L', coreFile(ra, sys.core), game.file, '--appendconfig', rallyConfig(userData)] };
}

function systemsInfo() { return SYSTEMS.map((s) => ({ id: s.id, t: s.t, c: s.c, core: s.core, builtin: s.builtin, ext: s.ext })); }

// Lists folders for Joyryx's controller folder picker: drives at the top, then subfolders.
function listDir(dir) {
  if (!dir) {
    const drives = [];
    for (let i = 67; i <= 90; i++) { const d = String.fromCharCode(i) + ':\\'; if (exists(d)) drives.push({ name: d, path: d }); }
    return { path: '', parent: null, dirs: [{ name: 'Documents', path: path.join(os.homedir(), 'Documents') }, { name: 'Downloads', path: path.join(os.homedir(), 'Downloads') }].concat(drives) };
  }
  let dirs = [];
  try { dirs = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('$') && !e.name.startsWith('.')).map((e) => ({ name: e.name, path: path.join(dir, e.name) })); } catch (e) {}
  dirs.sort((a, b) => a.name.localeCompare(b.name));
  const parent = path.dirname(dir) === dir ? '' : path.dirname(dir);
  return { path: dir, parent, dirs: dirs.slice(0, 400) };
}

module.exports = { SYSTEMS, systemsInfo, defaultRoot, ensureDefaultFolders, scan, findRetroArch, coreStatus, installCore, launchSpec, listDir, RETROARCH_STEAM_APPID };
