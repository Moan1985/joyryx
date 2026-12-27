// Data services for the JOYRYX pages (Discover, Playroom, My Journey, Command, Arcade, Social Hub).
// Everything here is local first: nothing is uploaded, and online lookups only use public or
// user-authorised APIs. Unknown stays unknown: no value is ever guessed or filled in.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

let DIR = null;
const file = (n) => path.join(DIR, n);
function readJson(n, d) { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (e) { return d; } }
function writeJson(n, v) {
  try { const t = file(n) + '.tmp'; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, file(n)); } catch (e) {}
}

// ---------- play sessions: recorded from the real launch / exit events ----------
// sessions.json: { v: 1, list: [{ gameId, title, launcher, start, end, how }], open: { gameId, ..., start, beat } | null }
let SES = null, beatT = null;
function sesLoad() {
  SES = readJson('sessions.json', { v: 1, list: [], open: null });
  if (!Array.isArray(SES.list)) SES.list = [];
  // A session still open from last time means JOYRYX or the PC stopped while a game ran:
  // close it at the last moment it was seen alive, and say so.
  if (SES.open && SES.open.start) {
    const o = SES.open, end = Math.max(o.start, o.beat || o.start);
    if (end - o.start >= 60000) SES.list.push({ gameId: o.gameId, title: o.title, launcher: o.launcher, start: o.start, end, how: 'recovered' });
    SES.open = null; writeJson('sessions.json', SES);
  }
}
function sesStart(g) {
  if (!SES) sesLoad();
  if (SES.open && SES.open.gameId === g.id) return;
  if (SES.open) sesEnd(SES.open.gameId);
  SES.open = { gameId: g.id, title: g.title, launcher: g.launcher, start: Date.now(), beat: Date.now() };
  writeJson('sessions.json', SES);
  clearInterval(beatT);
  beatT = setInterval(() => { if (SES.open) { SES.open.beat = Date.now(); writeJson('sessions.json', SES); } }, 60000);
}
function sesEnd(gameId) {
  if (!SES || !SES.open || (gameId && SES.open.gameId !== gameId)) return null;
  const o = SES.open, s = { gameId: o.gameId, title: o.title, launcher: o.launcher, start: o.start, end: Date.now(), how: 'exit' };
  SES.open = null; clearInterval(beatT);
  const real = s.end - s.start >= 30000; // shorter than 30 s is a failed or cancelled start
  if (real) SES.list.push(s);
  if (SES.list.length > 20000) SES.list = SES.list.slice(-20000);
  writeJson('sessions.json', SES);
  return real ? s : null;
}
function sessions() { if (!SES) sesLoad(); return { list: SES.list, open: SES.open, keepDays: readJson('journey.json', {}).keepDays || 0 }; }
function clearSessions(beforeMs) {
  if (!SES) sesLoad();
  SES.list = beforeMs ? SES.list.filter((s) => s.end >= beforeMs) : [];
  writeJson('sessions.json', SES); return { ok: true, left: SES.list.length };
}
function setRetention(days) {
  const j = readJson('journey.json', {}); j.keepDays = Math.max(0, Math.min(3650, +days || 0)); writeJson('journey.json', j);
  if (j.keepDays) clearSessions(Date.now() - j.keepDays * 864e5);
  return { ok: true, keepDays: j.keepDays };
}

// ---------- game info from the Steam store (public API), cached for 30 days ----------
// Categories that mean people play on the same PC: Shared/Split Screen (24), Shared/Split Screen PvP (37) and Co-op (39).
const LOCAL_CATS = [24, 37, 39], ONLINE_CATS = [36, 38, 47, 48];
let META = null, metaQ = [], metaBusy = false, metaSent = 0, onMeta = null;
function metaLoad() { if (!META) META = readJson('gameinfo.json', {}); return META; }
function parseApp(id, d) {
  const cats = (d.categories || []).map((c) => c.id), names = (d.categories || []).map((c) => c.description);
  const yr = d.release_date && d.release_date.date ? (String(d.release_date.date).match(/(19|20)\d\d/) || [])[0] : null;
  return {
    t: Date.now(), name: d.name || null, type: d.type || null,
    genres: (d.genres || []).map((g) => g.description).slice(0, 8),
    single: cats.includes(2) ? true : null,
    local: LOCAL_CATS.some((c) => cats.includes(c)) || names.some((n) => /shared\/split screen|local co-op|local multi/i.test(n)),
    split: cats.includes(24) || cats.includes(37) || cats.includes(39),
    online: ONLINE_CATS.some((c) => cats.includes(c)) || names.some((n) => /online/i.test(n)),
    coop: cats.includes(9) || cats.includes(38) || cats.includes(39),
    remotePlay: cats.includes(44),
    year: yr ? +yr : null, comingSoon: !!(d.release_date && d.release_date.coming_soon),
    age: d.required_age ? +d.required_age || null : null,
    free: !!d.is_free
  };
}
function metaPump(net) {
  if (metaBusy || !metaQ.length || metaSent > 180) return;
  metaBusy = true;
  const id = metaQ.shift();
  metaSent++;
  net.fetch('https://store.steampowered.com/api/appdetails?appids=' + encodeURIComponent(id) + '&l=english')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const e = j && j[id];
      META[id] = e && e.success && e.data ? parseApp(id, e.data) : { t: Date.now(), missing: true };
      writeJson('gameinfo.json', META);
      if (onMeta) onMeta({ appid: id, info: META[id] });
    })
    .catch(() => {})
    .finally(() => { metaBusy = false; setTimeout(() => metaPump(net), 1600); });
}
// appids: Steam app ids. Returns what is cached now; missing or stale ones are looked up in the background.
function gameInfo(appids, net) {
  metaLoad();
  const out = {}, stale = 30 * 864e5;
  for (const id of (appids || []).map(String)) {
    if (!/^\d{1,9}$/.test(id)) continue;
    const m = META[id];
    if (m) out[id] = m;
    if ((!m || Date.now() - m.t > stale) && !metaQ.includes(id)) metaQ.push(id);
  }
  if (net) metaPump(net);
  return out;
}

// ---------- user tags and corrections (for any game, any launcher) ----------
function tagsGet() { return readJson('gametags.json', {}); }
function tagsSet(gameId, tags) {
  const all = tagsGet(), clean = {};
  for (const k of ['local', 'online', 'coop', 'split', 'family']) if (tags[k] === true || tags[k] === false) clean[k] = tags[k];
  if (Number.isInteger(tags.players) && tags.players > 0 && tags.players <= 16) clean.players = tags.players;
  if (Number.isInteger(tags.year) && tags.year > 1950 && tags.year < 2100) clean.year = tags.year;
  if (Array.isArray(tags.moods)) clean.moods = tags.moods.filter((m) => /^[a-z]{2,14}$/.test(m)).slice(0, 6);
  if (typeof tags.age === 'number' && tags.age >= 0 && tags.age <= 21) clean.age = tags.age;
  if (Object.keys(clean).length) all[gameId] = clean; else delete all[gameId];
  writeJson('gametags.json', all); return all[gameId] || {};
}

// ---------- system monitor (read only) ----------
let cpuPrev = null, gpuCache = { t: 0, v: null }, gpuBusy = false;
function cpuUse() {
  const now = os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.irq + t.idle; return a; }, { idle: 0, total: 0 });
  let v = null;
  if (cpuPrev) { const dt = now.total - cpuPrev.total; v = dt > 0 ? Math.round(100 * (1 - (now.idle - cpuPrev.idle) / dt)) : null; }
  cpuPrev = now; return v;
}
function gpuUse() {
  if (process.platform !== 'win32') return null;
  if (!gpuBusy && Date.now() - gpuCache.t > 4000) {
    gpuBusy = true;
    const ps = "$s = (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | Measure-Object -Property CookedValue -Sum; if ($s) { [math]::Round([math]::Min(100, $s.Sum)) } else { 'na' }";
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 8000 }, (e, out) => {
      const n = parseInt(String(out || '').trim(), 10);
      gpuCache = { t: Date.now(), v: Number.isFinite(n) ? n : null }; gpuBusy = false;
    });
  }
  return gpuCache.v;
}
function drives(extra) {
  const roots = new Set(process.platform === 'win32' ? ['C:\\'] : ['/']);
  (extra || []).forEach((p) => { if (p && typeof p === 'string') roots.add(path.parse(p).root); });
  const out = [];
  for (const r of roots) {
    try { const s = fs.statfsSync(r); out.push({ root: r, total: s.blocks * s.bsize, free: s.bavail * s.bsize }); } catch (e) {}
  }
  return out;
}
function monitor(extraRoots) {
  const total = os.totalmem(), free = os.freemem();
  const nets = Object.entries(os.networkInterfaces()).filter(([n, a]) => a.some((x) => !x.internal && x.family === 'IPv4')).map(([n]) => n);
  return {
    t: Date.now(), cpu: cpuUse(), cpuName: (os.cpus()[0] || {}).model || null, cores: os.cpus().length,
    ram: { total, used: total - free }, gpu: gpuUse(),
    temps: null, // not exposed by Windows without vendor tools or administrator access
    drives: drives(extraRoots), network: nets, uptime: os.uptime()
  };
}

// ---------- screenshots: JOYRYX captures and Steam's screenshot folders ----------
const IMG = /\.(png|jpe?g|webp|bmp|gif)$/i;
function screenshots(steamRoot, steamId3) {
  const brand = require('./brand'), out = [];
  const add = (dir, source, appid) => {
    let names = []; try { names = fs.readdirSync(dir); } catch (e) { return; }
    for (const n of names) {
      if (!IMG.test(n)) continue;
      const f = path.join(dir, n); let st; try { st = fs.statSync(f); } catch (e) { continue; }
      if (!st.isFile()) continue;
      out.push({ path: f, name: n, source, appid: appid || null, time: st.mtimeMs, size: st.size });
    }
  };
  add(brand.capturesDir(), 'JOYRYX');
  if (steamRoot && steamId3) {
    const base = path.join(steamRoot, 'userdata', String(steamId3), '760', 'remote');
    let apps = []; try { apps = fs.readdirSync(base); } catch (e) {}
    for (const a of apps) if (/^\d+$/.test(a)) add(path.join(base, a, 'screenshots'), 'Steam', a);
  }
  return out.sort((a, b) => b.time - a.time).slice(0, 2000);
}

// ---------- a Steam friend's games (only when their profile shows them) ----------
async function friendGames(key, steamId) {
  if (!key) return { error: 'nokey' };
  if (!/^\d{17}$/.test(String(steamId))) return { error: 'badid' };
  const { getJson } = require('./online');
  const r = await getJson('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?include_appinfo=1&key=' + encodeURIComponent(key) + '&steamid=' + steamId);
  if (r.status === 0) return { error: 'offline' };
  const g = r.body && r.body.response && r.body.response.games;
  if (!g) return { private: true, games: [] }; // private or hidden: ownership stays unknown
  return { games: g.map((x) => ({ appid: String(x.appid), name: x.name, minutes: x.playtime_forever || 0 })) };
}

// ---------- free game promotions (GamerPower public API, credited in the UI) ----------
async function freeGames(net) {
  const c = readJson('freegames.json', null);
  if (c && Date.now() - c.t < 6 * 3600e3) return c;
  try {
    const r = await net.fetch('https://www.gamerpower.com/api/giveaways?platform=pc&type=game');
    if (!r.ok) return c ? Object.assign({ stale: true }, c) : { error: 'HTTP ' + r.status, list: [] };
    const j = await r.json();
    const list = (Array.isArray(j) ? j : []).map((x) => ({
      id: String(x.id), title: String(x.title || '').replace(/\s*\(.*?\)\s*Giveaway$/i, '').replace(/\s*Giveaway$/i, '').slice(0, 90),
      worth: x.worth && x.worth !== 'N/A' ? String(x.worth) : null, ends: x.end_date && x.end_date !== 'N/A' ? String(x.end_date) : null,
      platforms: String(x.platforms || ''), image: /^https:\/\//.test(x.thumbnail || '') ? x.thumbnail : '', url: /^https:\/\//.test(x.open_giveaway_url || '') ? x.open_giveaway_url : ''
    })).filter((x) => x.title && x.url).slice(0, 40);
    const out = { t: Date.now(), source: 'GamerPower', list };
    writeJson('freegames.json', out); return out;
  } catch (e) { return c ? Object.assign({ stale: true }, c) : { error: 'offline', list: [] }; }
}

function init(userData, metaCb) { DIR = userData; onMeta = metaCb; sesLoad(); metaLoad(); }
module.exports = { init, sesStart, sesEnd, sessions, clearSessions, setRetention, gameInfo, tagsGet, tagsSet, monitor, screenshots, friendGames, freeGames, parseApp, _dir: () => DIR };
