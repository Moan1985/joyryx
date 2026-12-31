// JOYRYX's connected services: RetroAchievements, ScreenScraper, CheapShark, IsThereAnyDeal, IGDB, Twitch
// and the Steam store's public trailers. Everything here only reads public data or the person's own data,
// with the keys they chose to connect. Answers are cached so the TV stays quick and the services aren't flooded.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

let dataDir = '', getSettings = () => ({}), appDir = '';
let cache = {}, cacheDirty = false, devCreds = null;
const cacheFile = () => path.join(dataDir, 'services-cache.json');
let steamSaleFallback = null;
function setDealsFallback(fn) { steamSaleFallback = fn; }
function init(opts) {
  dataDir = opts.dataDir; appDir = opts.appDir; getSettings = opts.getSettings;
  try { cache = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')) || {}; } catch (e) { cache = {}; }
  // ScreenScraper gives each app its own developer login. JOYRYX's lives in services.json next to the app
  // (kept out of the public repo); without it, ScreenScraper simply stays off.
  // Looked for next to the app's code, next to JOYRYX.exe in the install folder, then in JOYRYX's data folder.
  devCreds = null;
  for (const d of [appDir].concat(opts.moreDirs || [], [dataDir])) {
    try { const c = JSON.parse(fs.readFileSync(path.join(d, 'services.json'), 'utf8')); if (c && c.screenscraper && c.screenscraper.devid) { devCreds = c; break; } } catch (e) {}
  }
  setInterval(flush, 15000).unref();
}
function flush() { if (!cacheDirty) return; cacheDirty = false; try { fs.writeFileSync(cacheFile(), JSON.stringify(cache)); } catch (e) {} }
function cget(k, maxAgeMs) { const c = cache[k]; return c && Date.now() - c.t < maxAgeMs ? c.v : undefined; }
function cset(k, v) { cache[k] = { t: Date.now(), v }; cacheDirty = true; const keys = Object.keys(cache); if (keys.length > 4000) { keys.sort((a, b) => cache[a].t - cache[b].t).slice(0, 800).forEach((x) => delete cache[x]); } return v; }
const HOUR = 3600e3, DAY = 24 * HOUR;

async function req(url, opts) {
  opts = opts || {};
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), opts.timeout || 12000);
  try {
    const r = await fetch(url, { method: opts.method || 'GET', headers: Object.assign({ 'User-Agent': 'JOYRYX/0.3 (+https://github.com/Moan1985/joyryx)' }, opts.headers || {}), body: opts.body, signal: ac.signal });
    const text = await r.text(); let body = null;
    try { body = JSON.parse(text); } catch (e) { body = opts.raw ? text : null; }
    return { status: r.status, body };
  } catch (e) { return { status: 0, body: null, error: e.name === 'AbortError' ? 'timed out' : e.message }; }
  finally { clearTimeout(tm); }
}
const enc = encodeURIComponent;

// ---------------------------------------------------------------- names
// "Legend of Zelda, The - A Link to the Past (USA) [!]" and "The Legend of Zelda: A Link to the Past" match.
function norm(t) {
  let s = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ');
  s = s.replace(/^(.*?), the\b/, 'the $1').replace(/&/g, ' and ').replace(/['’]/g, '');
  s = s.replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\bii\b/g, '2').replace(/\biii\b/g, '3').replace(/\biv\b/g, '4');
  return s.replace(/\s+/g, ' ').trim();
}
function bestTitle(list, title, pick) {
  const n = norm(title); if (!n) return null;
  let exact = null, starts = null;
  for (const x of list) { const m = norm(pick(x)); if (m === n) { exact = x; break; } if (!starts && (m.startsWith(n + ' ') || n.startsWith(m + ' '))) starts = x; }
  return exact || starts;
}

// ---------------------------------------------------------------- reading a ROM (zip aware)
// Smallest zip reader that's needed: the first file in the archive, stored or deflated.
function firstFromZip(buf) {
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  let p = buf.readUInt32LE(eocd + 16); const n = buf.readUInt16LE(eocd + 10);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28), data = buf.slice(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    if (method === 0) return { name, data };
    if (method === 8) { try { return { name, data: zlib.inflateRawSync(data) }; } catch (e) { return null; } }
    return null;
  }
  return null;
}
function readRom(file) {
  const st = fs.statSync(file);
  if (st.size > 96 * 1024 * 1024) return null; // big disc images are matched by name instead
  let buf = fs.readFileSync(file), name = path.basename(file);
  if (/\.zip$/i.test(file)) { const z = firstFromZip(buf); if (!z) return null; buf = z.data; name = z.name; }
  return { buf, name };
}

// ---------------------------------------------------------------- RetroAchievements
// RetroAchievements knows each game by a hash of its ROM (with a few systems' headers left out).
const RA_CONSOLE = { nes: 7, snes: 3, n64: 2, gb: 4, gbc: 6, gba: 5, nds: 18, virtualboy: 28, gamecube: 16, mastersystem: 11, genesis: 1, gamegear: 15, segacd: 9, sega32x: 10, saturn: 39, dreamcast: 40, psx: 12, psp: 41, pce: 8, atari2600: 25, atari5200: 50, atari7800: 51, lynx: 13, jaguar: 17, ngp: 14, wswan: 53, '3do': 43, arcade: 27 };
const HASHABLE = new Set(['nes', 'snes', 'n64', 'gb', 'gbc', 'gba', 'virtualboy', 'mastersystem', 'genesis', 'gamegear', 'sega32x', 'pce', 'atari2600', 'atari5200', 'atari7800', 'lynx', 'jaguar', 'ngp', 'wswan', 'arcade']);
function raHash(system, file) {
  if (system === 'arcade') return crypto.createHash('md5').update(path.basename(file).replace(/\.[^.]+$/, '')).digest('hex');
  const r = readRom(file); if (!r) return null; let b = r.buf;
  if (system === 'nes' && b.length > 16 && b.slice(0, 4).toString('latin1') === 'NES\x1a') b = b.slice(16);
  if (system === 'snes' && b.length % 8192 === 512) b = b.slice(512);
  if (system === 'lynx' && b.slice(0, 5).toString('latin1') === 'LYNX\0') b = b.slice(64);
  if (system === 'atari7800' && b.slice(1, 10).toString('latin1') === 'ATARI7800') b = b.slice(128);
  if (system === 'pce' && b.length % 131072 === 512) b = b.slice(512);
  if (system === 'n64' && b.length > 4) {
    b = Buffer.from(b);
    if (b[0] === 0x37 && b[1] === 0x80) { for (let i = 0; i + 1 < b.length; i += 2) { const t = b[i]; b[i] = b[i + 1]; b[i + 1] = t; } }
    else if (b[0] === 0x40 && b[1] === 0x12) { for (let i = 0; i + 3 < b.length; i += 4) { const a = b[i], c = b[i + 1]; b[i] = b[i + 3]; b[i + 1] = b[i + 2]; b[i + 2] = c; b[i + 3] = a; } }
  }
  return crypto.createHash('md5').update(b).digest('hex');
}
function raCreds() { const s = getSettings(); return s.raUser && s.raKey ? { u: s.raUser, y: s.raKey } : null; }
const RA = 'https://retroachievements.org/API/';
const raMedia = (p) => (p ? 'https://media.retroachievements.org' + (p.startsWith('/') ? p : '/' + p) : '');
async function raCall(endpoint, params, maxAge) {
  const c = raCreds(); if (!c) return { error: 'nokey' };
  const q = Object.assign({ y: c.y }, params); const key = 'ra:' + endpoint + ':' + JSON.stringify(params);
  if (maxAge) { const hit = cget(key, maxAge); if (hit !== undefined) return { body: hit }; }
  const r = await req(RA + endpoint + '?' + Object.entries(q).map(([k, v]) => k + '=' + enc(v)).join('&'));
  if (r.status === 401 || r.status === 403 || r.status === 419) return { error: 'badkey' };
  if (!r.body) return { error: r.status === 0 ? 'offline' : 'error' };
  if (maxAge) cset(key, r.body);
  return { body: r.body };
}
async function raProfile() {
  const c = raCreds(); if (!c) return { error: 'nokey' };
  const r = await raCall('API_GetUserSummary.php', { u: c.u, g: 5, a: 8 }, 5 * 60e3);
  if (r.error) return r;
  const b = r.body; if (!b || (!b.User && !b.user)) return { error: 'badkey' };
  const recent = Object.values(b.RecentAchievements || {}).flatMap((g) => Object.values(g)).sort((x, y) => String(y.DateAwarded).localeCompare(String(x.DateAwarded))).slice(0, 8)
    .map((a) => ({ id: a.ID, title: a.Title, desc: a.Description, points: a.Points, badge: raMedia('/Badge/' + a.BadgeName + '.png'), game: a.GameTitle, date: a.DateAwarded }));
  return { user: b.User || c.u, pic: raMedia(b.UserPic), points: +(b.TotalPoints || 0), softcore: +(b.TotalSoftcorePoints || 0), rank: b.Rank || null, total: b.TotalRanked || null, motto: b.Motto || '',
    recent, playing: (b.RecentlyPlayed || []).slice(0, 5).map((g) => ({ id: g.GameID, title: g.Title, console: g.ConsoleName, icon: raMedia(g.ImageIcon) })) };
}
async function raGameList(consoleId) {
  const r = await raCall('API_GetGameList.php', { i: consoleId, h: 1, f: 1 }, 7 * DAY);
  return Array.isArray(r.body) ? r.body : [];
}
// Which RetroAchievements game a ROM is: by hash first, then by name
async function raMatch(game) {
  const cid = RA_CONSOLE[game.system]; if (!cid || !game.file) return null;
  let st = null; try { st = fs.statSync(game.file); } catch (e) { return null; }
  const key = 'ram:' + game.file + ':' + st.size + ':' + Math.round(st.mtimeMs);
  const hit = cget(key, 30 * DAY); if (hit !== undefined) return hit;
  const list = await raGameList(cid); if (!list.length) return null;
  let found = null, how = '';
  if (HASHABLE.has(game.system)) {
    let h = null; try { h = raHash(game.system, game.file); } catch (e) {}
    if (h) { found = list.find((g) => (g.Hashes || []).some((x) => String(x).toLowerCase() === h)); if (found) how = 'hash'; }
  }
  if (!found) { found = bestTitle(list, game.title, (g) => g.Title); if (found) how = 'name'; }
  const v = found ? { id: found.ID, title: found.Title, icon: raMedia(found.ImageIcon), count: found.NumAchievements || 0, how } : null;
  return cset(key, v);
}
async function raGame(game) {
  const m = await raMatch(game); if (!m) return { error: 'nomatch' };
  const c = raCreds(); if (!c) return { error: 'nokey' };
  const r = await raCall('API_GetGameInfoAndUserProgress.php', { g: m.id, u: c.u, a: 1 }, 2 * 60e3);
  if (r.error) return r;
  const b = r.body || {};
  const items = Object.values(b.Achievements || {}).sort((x, y) => (x.DisplayOrder || 0) - (y.DisplayOrder || 0) || x.ID - y.ID).map((a) => ({
    id: a.ID, title: a.Title, desc: a.Description, points: a.Points, type: a.type || '', done: !!(a.DateEarned || a.DateEarnedHardcore), hard: !!a.DateEarnedHardcore,
    badge: raMedia('/Badge/' + a.BadgeName + '.png'), badgeLocked: raMedia('/Badge/' + a.BadgeName + '_lock.png'), date: a.DateEarnedHardcore || a.DateEarned || null, rarity: b.NumDistinctPlayers ? Math.round((a.NumAwarded || 0) / b.NumDistinctPlayers * 100) : null }));
  const done = items.filter((x) => x.done).length;
  return { id: m.id, title: b.Title || m.title, how: m.how, icon: raMedia(b.ImageIcon), boxart: raMedia(b.ImageBoxArt), title2: raMedia(b.ImageTitle), shot: raMedia(b.ImageIngame), console: b.ConsoleName,
    players: b.NumDistinctPlayers || 0, items, done, total: items.length, points: items.reduce((s, x) => s + (x.done ? x.points : 0), 0), max: items.reduce((s, x) => s + x.points, 0),
    award: b.HighestAwardKind || null, url: 'https://retroachievements.org/game/' + m.id };
}
// Badges for the library: one call for everything the person has played, matched to their games
async function raLibrary(games) {
  const c = raCreds(); if (!c) return { error: 'nokey' };
  const r = await raCall('API_GetUserCompletionProgress.php', { u: c.u, c: 500 }, 10 * 60e3);
  if (r.error) return r;
  const prog = {}; ((r.body && r.body.Results) || []).forEach((x) => { prog[x.GameID] = { done: Math.max(x.NumAwarded || 0, x.NumAwardedHardcore || 0), total: x.MaxPossible || 0, award: x.HighestAwardKind || null }; });
  const out = {};
  for (const g of games.slice(0, 400)) {
    let m = null; try { m = await raMatch(g); } catch (e) {}
    if (m) out[g.id] = Object.assign({ raId: m.id, total: m.count, done: 0 }, prog[m.id] || {});
  }
  flush();
  return { games: out };
}
async function raRecent(minutes) {
  const c = raCreds(); if (!c) return { error: 'nokey' };
  const r = await raCall('API_GetUserRecentAchievements.php', { u: c.u, m: Math.max(1, Math.min(1440, minutes | 0)) });
  if (r.error) return r;
  return { items: (Array.isArray(r.body) ? r.body : []).map((a) => ({ id: a.AchievementID, title: a.Title, desc: a.Description, points: a.Points, badge: raMedia(a.BadgeURL || ('/Badge/' + a.BadgeName + '.png')), game: a.GameTitle, hard: !!a.HardcoreMode, date: a.Date })) };
}

// ---------------------------------------------------------------- ScreenScraper (retro videos, wheels, descriptions)
const SS_SYS = { nes: 3, snes: 4, n64: 14, gb: 9, gbc: 10, gba: 12, nds: 15, virtualboy: 11, gamecube: 13, mastersystem: 2, genesis: 1, gamegear: 21, segacd: 20, sega32x: 19, saturn: 22, dreamcast: 23, psx: 57, psp: 61, pce: 31, atari2600: 26, atari5200: 40, atari7800: 41, lynx: 28, jaguar: 27, ngp: 25, wswan: 45, '3do': 29, arcade: 75 };
let ssQueue = Promise.resolve();
function ssReady() { return !!(devCreds && devCreds.screenscraper && devCreds.screenscraper.devid); }
function ssMediaDir(sys) { const d = path.join(dataDir, 'retro-media', sys); fs.mkdirSync(d, { recursive: true }); return d; }
const pickMedia = (medias, types, regions) => {
  for (const t of types) { const of = medias.filter((m) => m.type === t); if (!of.length) continue; for (const r of regions) { const m = of.find((x) => x.region === r); if (m) return m; } return of[0]; }
  return null;
};
async function download(url, file) {
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 60000);
  try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) return false; const b = Buffer.from(await r.arrayBuffer()); if (b.length < 200) return false; fs.writeFileSync(file, b); return true; }
  catch (e) { return false; } finally { clearTimeout(tm); }
}
function ssMedia(game) {
  // one at a time: ScreenScraper allows a single request at a time for most accounts
  const run = ssQueue.then(() => ssMediaNow(game)).catch(() => ({ error: 'error' }));
  ssQueue = run.then(() => {}, () => {});
  return run;
}
async function ssMediaNow(game) {
  if (!ssReady()) return { error: 'nodev' };
  const sysId = SS_SYS[game.system]; if (!sysId || !game.file) return { error: 'nosys' };
  const safe = String(game.title || path.basename(game.file)).replace(/[^\w\- ]+/g, '').slice(0, 80) || 'game', dir = ssMediaDir(game.system);
  const metaFile = path.join(dir, safe + '.json');
  try { const m = JSON.parse(fs.readFileSync(metaFile, 'utf8')); if (m && (Date.now() - (m.t || 0) < 60 * DAY || m.found)) return m; } catch (e) {}
  const s = getSettings(), d = devCreds.screenscraper;
  let size = 0, md5 = ''; try { size = fs.statSync(game.file).size; if (size < 64 * 1024 * 1024 && !/\.(zip|7z)$/i.test(game.file)) md5 = crypto.createHash('md5').update(fs.readFileSync(game.file)).digest('hex'); } catch (e) {}
  const q = { devid: d.devid, devpassword: d.devpassword, softname: 'JOYRYX', output: 'json', systemeid: sysId, romtype: 'rom', romnom: path.basename(game.file), romtaille: size };
  if (md5) q.md5 = md5;
  if (s.ssUser && s.ssPass) { q.ssid = s.ssUser; q.sspassword = s.ssPass; }
  const r = await req('https://api.screenscraper.fr/api2/jeuInfos.php?' + Object.entries(q).map(([k, v]) => k + '=' + enc(v)).join('&'), { timeout: 20000, raw: true });
  if (r.status === 401 || r.status === 403) return { error: 'badlogin' };
  if (r.status === 429 || r.status === 430) return { error: 'busy' };
  const j = r.body && r.body.response && r.body.response.jeu;
  if (!j) { const v = { t: Date.now(), found: false }; try { fs.writeFileSync(metaFile, JSON.stringify(v)); } catch (e) {} return v; }
  const medias = j.medias || [], regions = ['us', 'wor', 'eu', 'ss', 'jp'];
  const text = (arr) => { arr = arr || []; const e = arr.find((x) => x.langue === 'en') || arr[0]; return e ? e.text : ''; };
  const out = { t: Date.now(), found: true, title: text(j.noms ? j.noms.map((n) => ({ langue: n.region === 'us' || n.region === 'wor' ? 'en' : n.region, text: n.text })) : []) || game.title,
    synopsis: text(j.synopsis), year: ((j.dates || []).find((x) => x.text) || {}).text || '', genre: text(((j.genres || [])[0] || {}).noms), players: (j.joueurs && j.joueurs.text) || '', rating: j.note && j.note.text ? +j.note.text : null,
    developer: (j.developpeur && j.developpeur.text) || '', publisher: (j.editeur && j.editeur.text) || '' };
  const want = [['video', ['video-normalized', 'video'], 'mp4'], ['wheel', ['wheel-hd', 'wheel'], 'png'], ['box', ['box-2D'], 'png'], ['shot', ['ss'], 'png'], ['fanart', ['fanart'], 'jpg']];
  for (const [k, types, ext] of want) {
    const m = pickMedia(medias, types, regions); if (!m || !m.url) continue;
    const f = path.join(dir, safe + '.' + k + '.' + (m.format || ext));
    if (fs.existsSync(f) || await download(m.url, f)) out[k] = f;
  }
  try { fs.writeFileSync(metaFile, JSON.stringify(out)); } catch (e) {}
  return out;
}

// ---------------------------------------------------------------- Deals: CheapShark (free), IsThereAnyDeal (with a key)
const CS = 'https://www.cheapshark.com/api/1.0/';
// CheapShark limits how often one PC may ask. JOYRYX asks one thing at a time, a moment apart, and when CheapShark says
// "too many requests" (429) it waits a few minutes before asking again.
let csQueue = Promise.resolve(), csLast = 0, csPausedUntil = 0;
function csReq(url) {
  const job = csQueue.then(async () => {
    if (Date.now() < csPausedUntil) return { status: 429, body: null };
    const wait = csLast + 1100 - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    csLast = Date.now();
    const r = await req(url);
    if (r.status === 429) csPausedUntil = Date.now() + 4 * 60e3;
    return r;
  });
  csQueue = job.catch(() => {});
  return job;
}
const csBusy = () => Date.now() < csPausedUntil;
async function csStores() {
  const hit = cget('cs:stores', DAY); if (hit) return hit;
  const r = await csReq(CS + 'stores'); if (!Array.isArray(r.body)) return cget('cs:stores', 30 * DAY) || {};
  const m = {}; r.body.forEach((s) => { m[s.storeID] = { name: s.storeName, icon: 'https://www.cheapshark.com' + ((s.images && s.images.icon) || ''), active: !!s.isActive }; });
  return cset('cs:stores', m);
}
const steamHeader = (appid) => (appid ? 'https://cdn.akamai.steamstatic.com/steam/apps/' + appid + '/header.jpg' : '');
const DEAL_SETS = {
  top: { sortBy: 'Deal Rating', pageSize: 40 },
  cheap: { sortBy: 'Deal Rating', upperPrice: 5, pageSize: 40 },
  big: { sortBy: 'Savings', pageSize: 40, metacritic: 70 },
  aaa: { sortBy: 'Deal Rating', AAA: 1, pageSize: 40 },
  new: { sortBy: 'Recent', pageSize: 40 }
};
async function deals(set) {
  const p = DEAL_SETS[set] || DEAL_SETS.top, key = 'cs:deals:' + set;
  const hit = cget(key, 30 * 60e3); if (hit) return hit;
  const stores = await csStores();
  const r = await csReq(CS + 'deals?onSale=1&' + Object.entries(p).map(([k, v]) => k + '=' + enc(v)).join('&'));
  if (!Array.isArray(r.body)) {
    // CheapShark busy or down: yesterday's list if there is one, else Steam's own sale list
    const old = cget(key, 7 * DAY); if (old) return Object.assign({}, old, { stale: true });
    const alt = steamSaleFallback && steamSaleFallback.sale ? await steamSaleFallback.sale(set).catch(() => null) : null;
    if (alt && alt.items && alt.items.length) return alt;
    return { error: r.status === 429 ? 'busy' : r.status === 0 ? 'offline' : 'error' };
  }
  const seen = new Set(), items = [];
  for (const d of r.body) {
    if (seen.has(d.gameID)) continue; seen.add(d.gameID);
    items.push({ gameID: d.gameID, dealID: d.dealID, title: d.title, price: +d.salePrice, normal: +d.normalPrice, cut: Math.round(+d.savings), store: (stores[d.storeID] || {}).name || 'Store', storeIcon: (stores[d.storeID] || {}).icon || '',
      steam: d.steamAppID || null, art: steamHeader(d.steamAppID) || d.thumb, thumb: d.thumb || '', rating: d.steamRatingPercent ? +d.steamRatingPercent : null, metacritic: d.metacriticScore ? +d.metacriticScore : null, url: 'https://www.cheapshark.com/redirect?dealID=' + enc(d.dealID) });
  }
  // Steam's real art for Steam games (newer games keep theirs at addresses that can't be guessed)
  try {
    const ids = items.map((x) => x.steam).filter(Boolean);
    const info = ids.length && steamSaleFallback && steamSaleFallback.items ? await steamSaleFallback.items(ids) : {};
    for (const x of items) { const g = x.steam && info[x.steam]; if (g && (g.wide || g.capsule)) { x.thumb = x.art; x.art = g.capsule || g.wide; } }
  } catch (e) {}
  return cset(key, { items, currency: 'USD' });
}
async function csGameBySteam(appid) {
  const key = 'cs:steam:' + appid, hit = cget(key, 6 * HOUR); if (hit !== undefined) return hit;
  const r = await csReq(CS + 'games?steamAppID=' + enc(appid));
  if (!Array.isArray(r.body)) return null; // busy or offline: ask again next time
  return cset(key, r.body[0] || null);
}
async function dealGame(q) {
  // the whole answer is kept for an hour, so opening the same game again doesn't ask the deal sites again
  const ck = 'dg:' + (q.gameID || q.steam || norm(q.title || '')) + ':' + (q.country || ''), hit = cget(ck, HOUR);
  if (hit) return hit;
  const out = await dealGameNow(q);
  if (out && !out.error) cset(ck, out);
  return out;
}
async function dealGameNow(q) {
  // q: { gameID } from a deal, or { steam } for a game with a Steam ID, or { title }
  let id = q.gameID;
  if (!id && q.steam) { const g = await csGameBySteam(q.steam); id = g && g.gameID; }
  if (!id && q.title && !csBusy()) { const r = await csReq(CS + 'games?limit=5&title=' + enc(q.title)); const g = Array.isArray(r.body) ? bestTitle(r.body, q.title, (x) => x.external) || r.body[0] : null; id = g && g.gameID; }
  if (!id) {
    // no CheapShark answer: IsThereAnyDeal alone (with a key) still gives every store's price
    const itad = await itadPrices(q.steam, q.title, q.country);
    if (itad && itad.offers && itad.offers.length) return Object.assign({ title: q.title || '', steam: q.steam || null, art: steamHeader(q.steam), source: 'IsThereAnyDeal' }, itad);
    return { error: csBusy() ? 'busy' : 'notfound' };
  }
  const stores = await csStores();
  const r = await csReq(CS + 'games?id=' + enc(id));
  const b = r.body; if (!b || !b.info) return { error: r.status === 429 ? 'busy' : r.status === 0 ? 'offline' : 'notfound' };
  const out = { title: b.info.title, steam: b.info.steamAppID || q.steam || null, art: steamHeader(b.info.steamAppID) || b.info.thumb, currency: 'USD', source: 'CheapShark',
    lowest: b.cheapestPriceEver ? { price: +b.cheapestPriceEver.price, date: b.cheapestPriceEver.date * 1000 } : null,
    offers: (b.deals || []).map((d) => ({ store: (stores[d.storeID] || {}).name || 'Store', icon: (stores[d.storeID] || {}).icon || '', price: +d.price, normal: +d.retailPrice, cut: Math.round(+d.savings), url: 'https://www.cheapshark.com/redirect?dealID=' + enc(d.dealID) })).sort((a, b2) => a.price - b2.price) };
  // With an IsThereAnyDeal key: prices in the person's own country and currency, more stores, the real lowest ever
  const itad = await itadPrices(out.steam, out.title, q.country);
  if (itad && itad.offers && itad.offers.length) Object.assign(out, itad, { source: 'IsThereAnyDeal' });
  return out;
}
async function itadPrices(appid, title, country) {
  const key = getSettings().itadKey; if (!key) return null;
  country = /^[A-Z]{2}$/.test(country || '') ? country : 'US';
  const ck = 'itad:' + (appid || title) + ':' + country, hit = cget(ck, 3 * HOUR); if (hit !== undefined) return hit;
  let id = null;
  const lk = await req('https://api.isthereanydeal.com/games/lookup/v1?key=' + enc(key) + (appid ? '&appid=' + enc(appid) : '&title=' + enc(title)));
  if (lk.status === 401 || lk.status === 403) return { itadError: 'badkey' };
  if (lk.body && lk.body.found && lk.body.game) id = lk.body.game.id;
  if (!id) return cset(ck, null);
  const pr = await req('https://api.isthereanydeal.com/games/prices/v3?key=' + enc(key) + '&country=' + country + '&shops=', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify([id]) });
  const g = Array.isArray(pr.body) ? pr.body[0] : null; if (!g) return cset(ck, null);
  const cur = ((g.deals || [])[0] || {}).price ? g.deals[0].price.currency : 'USD';
  const low = g.historyLow && (g.historyLow.all || g.historyLow.y1);
  return cset(ck, { currency: cur, lowest: low ? { price: low.amount, date: null } : null,
    offers: (g.deals || []).map((d) => ({ store: (d.shop && d.shop.name) || 'Store', icon: '', price: d.price.amount, normal: d.regular ? d.regular.amount : d.price.amount, cut: d.cut || 0, url: d.url })).sort((a, b) => a.price - b.price) });
}
// The person's Steam wishlist, with what's on sale right now
async function wishlistDeals(steamId) {
  if (!steamId) return { error: 'nosteam' };
  const ck = 'wish:' + steamId, hit = cget(ck, 2 * HOUR); if (hit) return hit;
  const r = await req('https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=' + enc(steamId));
  const list = (r.body && r.body.response && r.body.response.items) || [];
  if (!list.length) return { items: [], wishlist: 0 };
  const ids = list.sort((a, b) => (a.priority || 99) - (b.priority || 99)).slice(0, 200).map((x) => String(x.appid));
  const info = steamSaleFallback && steamSaleFallback.items ? await steamSaleFallback.items(ids).catch(() => ({})) : {};
  const onSale = [];
  for (const id of ids) {
    const x = info[id]; if (!x || !x.price || !x.price.cut) continue;
    onSale.push({ steam: id, title: x.name, price: x.price.final, normal: x.price.base, cut: x.price.cut, store: 'Steam', art: x.wide || steamHeader(id), thumb: x.small || '', url: 'https://store.steampowered.com/app/' + id + '/' });
  }
  return cset(ck, { items: onSale.sort((a, b) => b.cut - a.cut), wishlist: list.length, currency: (onSale[0] && info[onSale[0].steam].price.cur) || 'USD' });
}

// ---------------------------------------------------------------- IGDB + Twitch (one Twitch developer app powers both)
let twitchToken = null;
async function twitchAuth() {
  const s = getSettings(); if (!s.igdbId || !s.igdbSecret) return { error: 'nokey' };
  if (twitchToken && twitchToken.id === s.igdbId && twitchToken.exp > Date.now() + 60e3) return twitchToken;
  const r = await req('https://id.twitch.tv/oauth2/token?client_id=' + enc(s.igdbId) + '&client_secret=' + enc(s.igdbSecret) + '&grant_type=client_credentials', { method: 'POST' });
  if (!r.body || !r.body.access_token) return { error: r.status === 0 ? 'offline' : 'badkey' };
  twitchToken = { id: s.igdbId, token: r.body.access_token, exp: Date.now() + (r.body.expires_in || 3600) * 1000 };
  return twitchToken;
}
async function igdbQuery(endpoint, body) {
  const t = await twitchAuth(); if (t.error) return t;
  const r = await req('https://api.igdb.com/v4/' + endpoint, { method: 'POST', headers: { 'Client-ID': t.id, Authorization: 'Bearer ' + t.token, Accept: 'application/json' }, body });
  if (r.status === 401) { twitchToken = null; return { error: 'badkey' }; }
  return Array.isArray(r.body) ? { rows: r.body } : { error: r.status === 0 ? 'offline' : 'error' };
}
const IGDB_FIELDS = 'fields name,summary,storyline,first_release_date,total_rating,total_rating_count,genres.name,themes.name,game_modes.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,screenshots.image_id,artworks.image_id,videos.video_id,videos.name,cover.image_id;';
const igdbImg = (id, size) => 'https://images.igdb.com/igdb/image/upload/t_' + (size || 'screenshot_big') + '/' + id + '.jpg';
async function igdbGame(q) {
  const ck = 'igdb:' + (q.steam || norm(q.title)), hit = cget(ck, 7 * DAY); if (hit !== undefined) return hit || { error: 'notfound' };
  let row = null;
  if (q.steam) {
    for (const where of ['external_game_source = 1', 'category = 1']) {
      const x = await igdbQuery('external_games', 'fields game; where uid = "' + String(q.steam).replace(/\D/g, '') + '" & ' + where + '; limit 1;');
      if (x.error) { if (x.error !== 'error') return x; continue; }
      if (x.rows[0] && x.rows[0].game) { const g = await igdbQuery('games', IGDB_FIELDS + ' where id = ' + (+x.rows[0].game) + ';'); if (g.rows && g.rows[0]) row = g.rows[0]; break; }
    }
  }
  if (!row && q.title) {
    const x = await igdbQuery('games', IGDB_FIELDS + ' search "' + String(q.title).replace(/["\\]/g, ' ').slice(0, 80) + '"; limit 8;');
    if (x.error) return x;
    row = bestTitle(x.rows, q.title, (g) => g.name) || x.rows[0] || null;
  }
  if (!row) { cset(ck, null); return { error: 'notfound' }; }
  const comp = row.involved_companies || [];
  const v = { id: row.id, name: row.name, summary: row.summary || row.storyline || '', year: row.first_release_date ? new Date(row.first_release_date * 1000).getFullYear() : null,
    released: row.first_release_date ? row.first_release_date * 1000 : null, rating: row.total_rating ? Math.round(row.total_rating) : null, ratings: row.total_rating_count || 0,
    genres: (row.genres || []).map((x) => x.name).slice(0, 4), modes: (row.game_modes || []).map((x) => x.name), developer: (comp.find((c) => c.developer) || {}).company ? comp.find((c) => c.developer).company.name : '',
    publisher: (comp.find((c) => c.publisher) || {}).company ? comp.find((c) => c.publisher).company.name : '',
    shots: (row.screenshots || []).slice(0, 12).map((s) => ({ thumb: igdbImg(s.image_id, 'screenshot_med'), full: igdbImg(s.image_id, '1080p') })).concat((row.artworks || []).slice(0, 4).map((s) => ({ thumb: igdbImg(s.image_id, 'screenshot_med'), full: igdbImg(s.image_id, '1080p') }))),
    videos: (row.videos || []).slice(0, 4).map((x) => ({ name: x.name || 'Trailer', youtube: x.video_id, thumb: 'https://i.ytimg.com/vi/' + x.video_id + '/hqdefault.jpg' })),
    cover: row.cover && row.cover.image_id ? igdbImg(row.cover.image_id, 'cover_big') : '', art: (row.artworks || [])[0] ? igdbImg(row.artworks[0].image_id, '1080p') : '' };
  return cset(ck, v);
}
async function streams(q) {
  const t = await twitchAuth(); if (t.error) return t;
  const ck = 'tw:' + (q.igdb || norm(q.title)), hit = cget(ck, 4 * 60e3); if (hit !== undefined) return hit;
  const H = { 'Client-ID': t.id, Authorization: 'Bearer ' + t.token };
  let gid = null;
  if (q.igdb) { const r = await req('https://api.twitch.tv/helix/games?igdb_id=' + enc(q.igdb), { headers: H }); gid = r.body && r.body.data && r.body.data[0] && r.body.data[0].id; }
  if (!gid && q.title) { const r = await req('https://api.twitch.tv/helix/games?name=' + enc(q.title), { headers: H }); gid = r.body && r.body.data && r.body.data[0] && r.body.data[0].id; }
  if (!gid) return cset(ck, { items: [] });
  const r = await req('https://api.twitch.tv/helix/streams?first=12&game_id=' + enc(gid), { headers: H });
  const items = ((r.body && r.body.data) || []).map((s) => ({ login: s.user_login, name: s.user_name, title: s.title, viewers: s.viewer_count, lang: s.language, thumb: String(s.thumbnail_url || '').replace('{width}', '640').replace('{height}', '360'), url: 'https://www.twitch.tv/' + s.user_login }));
  return cset(ck, { items });
}

// ---------------------------------------------------------------- Steam store: trailers and screenshots (public)
async function steamMedia(appid) {
  appid = String(appid || '').replace(/\D/g, ''); if (!appid) return { error: 'nosteam' };
  const ck = 'stm:' + appid, hit = cget(ck, 3 * DAY); if (hit !== undefined) return hit;
  const r = await req('https://store.steampowered.com/api/appdetails?appids=' + appid + '&l=english');
  const d = r.body && r.body[appid] && r.body[appid].success ? r.body[appid].data : null;
  if (!d) return { error: r.status === 0 ? 'offline' : 'notfound' };
  // Steam serves new trailers as streams (HLS) rather than MP4 files; the player handles both
  const vids = (d.movies || []).map((m) => ({ name: m.name, thumb: m.thumbnail, url: (m.mp4 && (m.mp4.max || m.mp4['480'])) || (m.webm && (m.webm.max || m.webm['480'])) || m.hls_h264 || '' })).filter((m) => m.url);
  return cset(ck, { videos: vids.slice(0, 6), shots: (d.screenshots || []).slice(0, 14).map((s) => ({ thumb: s.path_thumbnail, full: s.path_full })), about: d.short_description || '' });
}

// ---------------------------------------------------------------- deal links: go straight to the store's page
// Deal sites hand out tracking links (cheapshark.com/redirect, itad.link) that bounce through their own pages.
// Those pages sit behind bot protection that often refuses an embedded browser, so JOYRYX follows the hops
// itself and opens the store's real page. Nothing about the store's own page or its checks is changed.
const LINK_HOSTS = /(^|\.)(cheapshark\.com|itad\.link|isthereanydeal\.com)$/i;
async function resolveLink(url) {
  let u = String(url || '');
  if (!/^https:\/\//i.test(u)) return { error: 'bad' };
  const ck = 'link:' + u, hit = cget(ck, 6 * HOUR); if (hit) return { url: hit };
  for (let hop = 0; hop < 8; hop++) {
    let host = ''; try { host = new URL(u).hostname; } catch (e) { return { error: 'bad' }; }
    if (!LINK_HOSTS.test(host)) break; // reached the store
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 10000);
    let next = '';
    try {
      const r = await fetch(u, { redirect: 'manual', signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36', Accept: 'text/html,*/*' } });
      const loc = r.headers.get('location');
      if (loc) next = new URL(loc, u).href;
      else if (r.status === 200) {
        // some hops are a tiny page that moves on by itself
        const html = (await r.text()).slice(0, 60000);
        const m = html.match(/http-equiv=["']?refresh["']?[^>]*url=([^"'>\s]+)/i) || html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i) || html.match(/location\.replace\(\s*["']([^"']+)["']/i);
        if (m) next = new URL(m[1].replace(/&amp;/g, '&'), u).href;
      }
    } catch (e) { clearTimeout(tm); return { url: u, partial: true }; }
    clearTimeout(tm);
    if (!next || next === u) break;
    if (!/^https?:\/\//i.test(next)) break;
    u = next.replace(/^http:/i, 'https:');
  }
  let host = ''; try { host = new URL(u).hostname; } catch (e) {}
  const done = !LINK_HOSTS.test(host);
  if (done) cset(ck, u);
  return { url: u, partial: !done };
}

// ---------------------------------------------------------------- checking a connection
async function test(kind) {
  if (kind === 'ra') { const p = await raProfile(); return p.error ? p : { ok: true, name: p.user, detail: p.points + ' points' }; }
  if (kind === 'igdb') { const t = await twitchAuth(); return t.error ? t : { ok: true, detail: 'IGDB and Twitch are on' }; }
  if (kind === 'itad') { const k = getSettings().itadKey; if (!k) return { error: 'nokey' }; const r = await req('https://api.isthereanydeal.com/games/lookup/v1?key=' + enc(k) + '&appid=220'); return r.status === 200 ? { ok: true } : { error: r.status === 0 ? 'offline' : 'badkey' }; }
  if (kind === 'ss') { if (!ssReady()) return { error: 'nodev' }; const s = getSettings(); if (!s.ssUser) return { ok: true, detail: 'Using JOYRYX\'s shared access' };
    const d = devCreds.screenscraper; const r = await req('https://api.screenscraper.fr/api2/ssuserInfos.php?devid=' + enc(d.devid) + '&devpassword=' + enc(d.devpassword) + '&softname=JOYRYX&output=json&ssid=' + enc(s.ssUser) + '&sspassword=' + enc(s.ssPass || ''));
    return r.body && r.body.response && r.body.response.ssuser ? { ok: true, name: r.body.response.ssuser.id } : { error: r.status === 0 ? 'offline' : 'badkey' }; }
  return { ok: true };
}
function status() {
  const s = getSettings();
  return { ra: !!(s.raUser && s.raKey), igdb: !!(s.igdbId && s.igdbSecret), itad: !!s.itadKey, ss: ssReady(), ssUser: !!s.ssUser, deals: true, steamMedia: true };
}

module.exports = { setDealsFallback, init, flush, status, test, resolveLink, raProfile, raGame, raLibrary, raRecent, raMatch, raHash, ssMedia, ssReady, deals, dealGame, wishlistDeals, igdbGame, streams, steamMedia, norm, bestTitle, firstFromZip };
