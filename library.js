// Finds the games installed on this PC. Read-only: nothing here changes any file or setting.
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFile } = require('child_process');

// ---------- helpers ----------
function parseVdf(text) {
  const tokens = [];
  const re = /"((?:[^"\\]|\\.)*)"|([{}])|\/\/[^\n]*/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1] !== undefined) tokens.push({ s: m[1].replace(/\\\\/g, '\\') });
    else if (m[2]) tokens.push(m[2]);
  }
  let i = 0;
  function obj() {
    const o = {};
    while (i < tokens.length) {
      const t = tokens[i++];
      if (t === '}') return o;
      if (typeof t !== 'object') continue;
      const nx = tokens[i];
      if (nx === '{') { i++; o[t.s] = obj(); }
      else if (nx && typeof nx === 'object') { i++; o[t.s] = nx.s; }
    }
    return o;
  }
  return obj();
}

function ci(o, key) {
  if (!o || typeof o !== 'object') return undefined;
  const k = Object.keys(o).find((x) => x.toLowerCase() === key.toLowerCase());
  return k === undefined ? undefined : o[k];
}

function readText(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } }
function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }

function regQuery(key) {
  return new Promise((resolve) => {
    execFile('reg', ['query', key, '/s'], { windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, out) => resolve(err ? '' : out));
  });
}

function parseReg(out) {
  const res = [];
  let cur = null;
  for (const line of out.split(/\r?\n/)) {
    if (/^HKEY_/.test(line)) { cur = { key: line.trim(), values: {} }; res.push(cur); continue; }
    const m = line.match(/^\s{4}(.+?)\s{4}(REG_\w+)\s{4}(.*)$/);
    if (m && cur) cur.values[m[1]] = m[3];
  }
  return res;
}

// ---------- Steam ----------
const STEAM_SKIP = /steamworks|redistributable|proton|steam linux runtime|steamvr|dedicated server|soundtrack|sdk$/i;

async function steamRoot() {
  const out = await regQuery('HKCU\\Software\\Valve\\Steam');
  const m = out.match(/SteamPath\s+REG_SZ\s+(.+)/);
  const candidates = [m && m[1].trim(), 'C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam'].filter(Boolean);
  for (const c of candidates) { const p = path.normalize(c); if (exists(path.join(p, 'steamapps'))) return p; }
  return null;
}

function steamPlaytime(root) {
  const res = {};
  const ud = path.join(root, 'userdata');
  let dirs = [];
  try { dirs = fs.readdirSync(ud).map((d) => path.join(ud, d, 'config', 'localconfig.vdf')).filter(exists); } catch (e) { return res; }
  dirs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  const txt = dirs[0] && readText(dirs[0]);
  if (!txt) return res;
  const v = parseVdf(txt);
  const apps = ci(ci(ci(ci(ci(v, 'UserLocalConfigStore'), 'Software'), 'Valve'), 'Steam'), 'apps');
  if (!apps) return res;
  for (const id of Object.keys(apps)) {
    const a = apps[id];
    res[id] = { minutes: parseInt(ci(a, 'Playtime') || '0', 10) || 0, last: parseInt(ci(a, 'LastPlayed') || '0', 10) || 0 };
  }
  return res;
}

async function scanSteam() {
  const root = await steamRoot();
  if (!root) return { found: false, games: [], root: null };
  const libs = new Set([root]);
  const lf = readText(path.join(root, 'steamapps', 'libraryfolders.vdf'));
  if (lf) {
    const v = ci(parseVdf(lf), 'libraryfolders') || {};
    for (const k of Object.keys(v)) {
      const entry = v[k];
      const p = typeof entry === 'object' ? ci(entry, 'path') : entry;
      if (p && exists(path.normalize(p))) libs.add(path.normalize(p));
    }
  }
  const pt = steamPlaytime(root);
  const games = [];
  for (const lib of libs) {
    const sa = path.join(lib, 'steamapps');
    let files = [];
    try { files = fs.readdirSync(sa).filter((f) => /^appmanifest_\d+\.acf$/.test(f)); } catch (e) { continue; }
    for (const f of files) {
      const st = ci(parseVdf(readText(path.join(sa, f)) || ''), 'AppState');
      if (!st) continue;
      const appid = ci(st, 'appid'), name = ci(st, 'name'), dir = ci(st, 'installdir');
      if (!appid || !name || appid === '228980' || STEAM_SKIP.test(name)) continue;
      const cdn = 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + appid + '/';
      const p = pt[appid] || { minutes: 0, last: 0 };
      games.push({
        id: 'steam-' + appid, launcher: 'steam', title: name, installDir: path.join(sa, 'common', dir || ''),
        launch: { type: 'uri', uri: 'steam://rungameid/' + appid },
        minutes: p.minutes, lastPlayed: p.last * 1000,
        art: { cover: cdn + 'library_600x900.jpg', coverAlt: cdn + 'header.jpg', hero: cdn + 'library_hero.jpg', logo: cdn + 'logo.png' }
      });
    }
  }
  return { found: true, games, root };
}

// ---------- Epic ----------
async function scanEpic() {
  const dir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.item')); } catch (e) { return { found: false, games: [] }; }
  const games = [];
  for (const f of files) {
    let j;
    try { j = JSON.parse(readText(path.join(dir, f))); } catch (e) { continue; }
    if (!j || j.bIsIncompleteInstall || !j.LaunchExecutable || !j.DisplayName) continue;
    if (Array.isArray(j.AppCategories) && j.AppCategories.length && !j.AppCategories.includes('games')) continue;
    const id = [j.CatalogNamespace, j.CatalogItemId, j.AppName].map(encodeURIComponent).join('%3A');
    games.push({
      id: 'epic-' + j.AppName, launcher: 'epic', title: j.DisplayName, installDir: j.InstallLocation,
      launch: { type: 'uri', uri: 'com.epicgames.launcher://apps/' + id + '?action=launch&silent=true' },
      minutes: 0, lastPlayed: 0, art: {}
    });
  }
  return { found: true, games };
}

// ---------- GOG ----------
async function scanGog() {
  const out = await regQuery('HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games');
  if (!out) return { found: false, games: [] };
  const games = [];
  for (const e of parseReg(out)) {
    const v = e.values;
    if (!v.gameName || !v.path || !v.exe) continue;
    if (v.dependsOn && v.dependsOn.trim()) continue; // DLC
    games.push({
      id: 'gog-' + (v.gameID || v.gameName), launcher: 'gog', title: v.gameName, installDir: v.path,
      launch: { type: 'exe', exe: v.exe, cwd: v.workingDir || v.path },
      minutes: 0, lastPlayed: 0, art: {}
    });
  }
  return { found: true, games };
}

// ---------- Ubisoft ----------
async function scanUbisoft() {
  const out = await regQuery('HKLM\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs');
  if (!out) return { found: false, games: [] };
  const games = [];
  for (const e of parseReg(out)) {
    const m = e.key.match(/Installs\\(\d+)$/);
    const dir = e.values.InstallDir;
    if (!m || !dir || !exists(path.normalize(dir))) continue;
    games.push({
      id: 'ubi-' + m[1], launcher: 'ubi', title: path.basename(path.normalize(dir).replace(/[\\/]+$/, '')), installDir: path.normalize(dir),
      launch: { type: 'uri', uri: 'uplay://launch/' + m[1] + '/0' },
      minutes: 0, lastPlayed: 0, art: {}
    });
  }
  return { found: true, games };
}

// ---------- SteamGridDB (optional, needs a key in config.json) ----------
function getJson(url, key) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { Authorization: 'Bearer ' + key }, timeout: 8000 }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function addGridArt(games, key, cacheFile) {
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (e) {}
  const api = 'https://www.steamgriddb.com/api/v2/';
  for (const g of games) {
    if (g.launcher === 'steam') continue;
    if (cache[g.id]) { g.art = cache[g.id]; continue; }
    const s = await getJson(api + 'search/autocomplete/' + encodeURIComponent(g.title), key);
    const gid = s && s.success && s.data && s.data[0] && s.data[0].id;
    if (!gid) continue;
    const [grid, hero, logo] = await Promise.all([
      getJson(api + 'grids/game/' + gid + '?dimensions=600x900', key),
      getJson(api + 'heroes/game/' + gid, key),
      getJson(api + 'logos/game/' + gid, key)
    ]);
    const first = (r) => (r && r.success && r.data && r.data[0] ? r.data[0].url : undefined);
    g.art = { cover: first(grid), hero: first(hero), logo: first(logo) };
    cache[g.id] = g.art;
  }
  try { fs.writeFileSync(cacheFile, JSON.stringify(cache)); } catch (e) {}
}

async function scanAll(config, cacheFile) {
  const L = require('./launchers');
  const entries = await L.uninstallEntries().catch(() => []);
  const parts = await Promise.all([scanSteam(), scanEpic(), scanGog(), scanUbisoft(), L.scanEA(entries), L.scanBnet(entries), L.scanXbox()].map((p) => p.catch(() => ({ found: false, games: [] }))));
  const names = ['steam', 'epic', 'gog', 'ubi', 'ea', 'bnet', 'xbox'];
  const found = {};
  let games = [];
  parts.forEach((p, i) => { found[names[i]] = { installed: p.found, count: p.games.length }; games = games.concat(p.games); });
  const seen = new Set();
  games = games.filter((g) => (seen.has(g.id) ? false : (seen.add(g.id), true)));
  if (config && config.steamGridDbKey) await addGridArt(games, config.steamGridDbKey, cacheFile).catch(() => {});
  games.sort((a, b) => (b.lastPlayed - a.lastPlayed) || a.title.localeCompare(b.title));
  return { games, found, steamRoot: parts[0].root || null };
}

module.exports = { scanAll, parseVdf, parseReg, findSteamRoot: steamRoot };
