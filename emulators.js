// Emulators: Joyryx plays your own game files (ROMs and disc images) through RetroArch, a free emulator app.
// Joyryx finds RetroArch, downloads the emulator part ("core") each system needs from libretro's official
// build server, scans your game folders, and fetches cover art from libretro's thumbnail server.
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { execFile } = require('child_process');

const SYSTEMS = [
  { id: 'nes', t: 'NES', db: 'Nintendo - Nintendo Entertainment System', ext: ['nes', 'fds', 'unf', 'unif'], core: 'mesen', c: '#E4473C' },
  { id: 'snes', t: 'SNES', db: 'Nintendo - Super Nintendo Entertainment System', ext: ['sfc', 'smc', 'swc', 'fig', 'bs'], core: 'snes9x', c: '#8F7CFF' },
  { id: 'n64', t: 'Nintendo 64', db: 'Nintendo - Nintendo 64', ext: ['n64', 'z64', 'v64'], core: 'mupen64plus_next', c: '#2FA84F' },
  { id: 'gb', t: 'Game Boy', db: 'Nintendo - Game Boy', ext: ['gb'], core: 'gambatte', c: '#9BBC0F' },
  { id: 'gbc', t: 'Game Boy Color', db: 'Nintendo - Game Boy Color', ext: ['gbc'], core: 'gambatte', c: '#B44CE0' },
  { id: 'gba', t: 'Game Boy Advance', db: 'Nintendo - Game Boy Advance', ext: ['gba'], core: 'mgba', c: '#5B5BE0' },
  { id: 'nds', t: 'Nintendo DS', db: 'Nintendo - Nintendo DS', ext: ['nds'], core: 'melondsds', c: '#B8BEC8' },
  { id: 'gamecube', t: 'GameCube', db: 'Nintendo - GameCube', ext: ['gcm', 'rvz', 'gcz'], core: 'dolphin', c: '#6A5ACD' },
  { id: 'genesis', t: 'Genesis', db: 'Sega - Mega Drive - Genesis', ext: ['md', 'gen', 'smd'], core: 'genesis_plus_gx', c: '#3D7BE0' },
  { id: 'mastersystem', t: 'Master System', db: 'Sega - Master System - Mark III', ext: ['sms'], core: 'genesis_plus_gx', c: '#D9363E' },
  { id: 'gamegear', t: 'Game Gear', db: 'Sega - Game Gear', ext: ['gg'], core: 'genesis_plus_gx', c: '#2C2C34' },
  { id: 'dreamcast', t: 'Dreamcast', db: 'Sega - Dreamcast', ext: ['gdi', 'cdi'], core: 'flycast', c: '#F08A24' },
  { id: 'psx', t: 'PlayStation', db: 'Sony - PlayStation', ext: ['cue', 'chd', 'pbp', 'm3u'], core: 'swanstation', c: '#8E9AAF' },
  { id: 'psp', t: 'PSP', db: 'Sony - PlayStation Portable', ext: ['cso'], core: 'ppsspp', c: '#2B3A55' },
  { id: 'pce', t: 'TurboGrafx-16', db: 'NEC - PC Engine - TurboGrafx 16', ext: ['pce'], core: 'mednafen_pce_fast', c: '#F2C94C' },
  { id: 'atari2600', t: 'Atari 2600', db: 'Atari - 2600', ext: ['a26'], core: 'stella', c: '#C4572B' },
  { id: 'arcade', t: 'Arcade', db: 'FBNeo - Arcade Games', ext: [], core: 'fbneo', c: '#FF4D8D' }
];
// File types that only make sense inside a system's own folder (they're used by several systems).
const SHARED_EXT = ['zip', '7z', 'iso', 'bin', 'chd', 'cue', 'img', 'rvz'];
const ALIASES = { famicom: 'nes', 'super nintendo': 'snes', superfamicom: 'snes', sfc: 'snes', megadrive: 'genesis', 'mega drive': 'genesis', md: 'genesis',
  sms: 'mastersystem', 'master system': 'mastersystem', gg: 'gamegear', 'game gear': 'gamegear', ps1: 'psx', playstation: 'psx', 'playstation 1': 'psx',
  ds: 'nds', gc: 'gamecube', ngc: 'gamecube', turbografx: 'pce', 'pc engine': 'pce', tg16: 'pce', mame: 'arcade', fbneo: 'arcade', fba: 'arcade', '2600': 'atari2600', dc: 'dreamcast' };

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
    const readme = path.join(root, 'READ ME.txt');
    if (!exists(readme)) fs.writeFileSync(readme, 'Put your own game files in the folder for their system, for example snes for Super Nintendo games.\r\nThen open Emulators in Joyryx and choose Rescan.\r\n\r\nFolders: ' + SYSTEMS.map((s) => s.id + ' = ' + s.t).join(', ') + '\r\n');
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
      if (e.isDirectory()) { walk(full, depth + 1, systemForFolder(e.name) || sys); continue; }
      const ext = path.extname(e.name).slice(1).toLowerCase();
      if (!ext) continue;
      let s = sys;
      if (s && !(s.ext.includes(ext) || SHARED_EXT.includes(ext))) s = null;
      if (!s) s = SYSTEMS.find((x) => x.ext.includes(ext)) || null;
      if (!s) continue;
      if (ext === 'bin' && [...names].some((n) => n.endsWith('.cue'))) continue; // the .cue file starts the game
      if ((ext === 'cue' || ext === 'chd') && [...names].some((n) => n.endsWith('.m3u'))) continue; // multi-disc list wins
      const id = 'emu-' + Buffer.from(require('./brand').stableRomPath(full).toLowerCase()).toString('base64').replace(/[^a-z0-9]/gi, '').slice(-40);
      if (seen.has(id)) continue;
      seen.add(id);
      games.push({ id, launcher: 'emu', system: s.id, systemName: s.t, title: cleanTitle(e.name), file: full, installDir: '', art: { cover: thumbUrl(s, e.name) }, minutes: 0, lastPlayed: 0 });
    }
  };
  for (const f of folders) if (exists(f)) walk(f, 0, systemForFolder(path.basename(f)));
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
  for (const lib of steamLibraries(steamRoot)) c.push(path.join(lib, 'steamapps', 'common', 'RetroArch'));
  c.push('C:\\RetroArch-Win64', 'C:\\RetroArch', path.join(process.env.ProgramFiles || 'C:\\Program Files', 'RetroArch'),
    path.join(process.env.APPDATA || '', 'RetroArch'), path.join(os.homedir(), 'RetroArch'));
  for (const d of c) { if (d && exists(path.join(d, 'retroarch.exe'))) return { dir: d, exe: path.join(d, 'retroarch.exe'), steam: /steamapps/i.test(d) }; }
  return null;
}

function coreFile(ra, core) { return path.join(ra.dir, 'cores', core + '_libretro.dll'); }
function coreStatus(ra) {
  const out = {};
  for (const s of SYSTEMS) out[s.id] = !!(ra && exists(coreFile(ra, s.core)));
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

function systemsInfo() { return SYSTEMS.map((s) => ({ id: s.id, t: s.t, c: s.c, core: s.core, ext: s.ext })); }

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
