// JOYRYX's scraper: finds art for your retro games, like Batocera's. It uses libretro's free thumbnail collection
// (the same art RetroArch shows): box art, in-game screenshots, title screens and game logos. No account needed.
// Names are matched the smart way: the art list for each console is read once, then every game is matched by its
// cleaned-up title and region, so a file called "ninja gaiden usa.nes" still finds "Ninja Gaiden (USA)".
// Everything is saved on this PC (JOYRYX data folder › retro-media), so art shows instantly and works offline.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KINDS = { box: 'Named_Boxarts', snap: 'Named_Snaps', title: 'Named_Titles', logo: 'Named_Logos' };
const UA = { 'User-Agent': 'JOYRYX (github.com/Moan1985/joyryx)', Accept: 'application/vnd.github+json' };
let O = null, map = null, mapDirty = false, run = null;

function init(o) { O = o; }
const mediaDir = () => path.join(O.dataDir, 'retro-media');
const mapFile = () => path.join(O.dataDir, 'retro-art.json');
const repo = (db) => String(db).replace(/ /g, '_');
const keyOf = (g) => g.system + ':' + String(g.file || g.title || '').split(/[\\/]/).pop().toLowerCase();
function loadMap() { if (!map) { try { map = JSON.parse(fs.readFileSync(mapFile(), 'utf8')); } catch (e) { map = {}; } } return map; }
function saveMap() { if (!mapDirty) return; mapDirty = false; try { fs.writeFileSync(mapFile(), JSON.stringify(map)); } catch (e) {} }

// ---- names: libretro's rules, and a forgiving comparison ----
const safe = (n) => String(n).replace(/[&*/:`<>?\\|"]/g, '_');
const REGIONS = ['usa', 'world', 'europe', 'japan', 'australia', 'korea', 'brazil', 'france', 'germany', 'spain', 'italy'];
function regionsOf(n) { const m = String(n).toLowerCase().match(/\(([^)]*)\)/g) || []; const out = []; for (const x of m) for (const r of REGIONS) if (x.includes(r)) out.push(r); return out; }
function core(n) {
  let s = String(n).replace(/\.[a-z0-9]{1,4}$/i, '').replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/_/g, ' ');
  s = s.replace(/^(.*),\s*(the|a|an)\b/i, '$2 $1');
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
function similar(a, b) { // shared-word score, 0..1
  const A = new Set(a.split(' ').filter(Boolean)), B = new Set(b.split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return (2 * n) / (A.size + B.size);
}
function rank(file, names, limit) {
  file = String(file || '').split(/[\\/]/).pop(); // the file's own name, not its folders
  const want = core(file), reg = regionsOf(file), exact = safe(file.replace(/\.[^.]+$/, ''));
  const scored = [];
  for (const n of names) {
    const c = core(n);
    let sc = n === exact ? 3 : c === want ? 2 : similar(c, want);
    if (sc < 0.55) continue;
    const r = regionsOf(n);
    sc += (reg.some((x) => r.includes(x)) ? 0.05 : 0) + (r.includes('usa') ? 0.03 : r.includes('world') ? 0.025 : r.includes('europe') ? 0.02 : 0) - (/\((beta|proto|demo|sample)/i.test(n) ? 0.2 : 0);
    scored.push([sc, n]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].length - b[1].length);
  return scored.slice(0, limit || 1);
}

// ---- libretro's art lists, from its GitHub repositories (one list per console and kind, kept for a week) ----
const lists = {}, tops = {}; // one look at each console's folders, then one list per kind of art
async function gh(url) { const r = await fetch(url, { headers: UA }); if (r.status === 403 || r.status === 429) throw new Error('ratelimit'); if (!r.ok) throw new Error('github ' + r.status); return r.json(); }
const pending = {};
function list(db, kind) { const k = db + '|' + kind; if (lists[k]) return Promise.resolve(lists[k]); return pending[k] || (pending[k] = listNow(db, kind).finally(() => { delete pending[k]; })); }
async function listNow(db, kind) {
  const k = db + '|' + kind;
  const f = path.join(mediaDir(), 'lists', crypto.createHash('sha1').update(k).digest('hex').slice(0, 16) + '.json');
  try { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (Date.now() - c.at < 7 * 864e5) return (lists[k] = c); } catch (e) {}
  const top = await (tops[db] || (tops[db] = gh('https://api.github.com/repos/libretro-thumbnails/' + encodeURIComponent(repo(db)) + '/git/trees/master').catch((e) => { delete tops[db]; throw e; })));
  const t = (top.tree || []).find((x) => x.path === KINDS[kind] && x.type === 'tree');
  const out = { at: Date.now(), names: [], links: {} };
  if (t) {
    const sub = await gh('https://api.github.com/repos/libretro-thumbnails/' + encodeURIComponent(repo(db)) + '/git/trees/' + t.sha);
    for (const e of sub.tree || []) { if (!/\.png$/i.test(e.path)) continue; const n = e.path.slice(0, -4); out.names.push(n); if (e.mode === '120000') out.links[n] = 1; }
  }
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(out)); } catch (e) {}
  return (lists[k] = out);
}
const rawUrl = (db, kind, name) => 'https://raw.githubusercontent.com/libretro-thumbnails/' + encodeURIComponent(repo(db)) + '/master/' + KINDS[kind] + '/' + encodeURIComponent(name + '.png');
async function fetchImage(db, kind, name, dest, hops) {
  const r = await fetch(rawUrl(db, kind, name), { headers: { 'User-Agent': UA['User-Agent'] } });
  if (!r.ok) throw new Error('art ' + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  // some entries are links to another picture: the file holds that picture's name
  if (b.length < 400 && !(b[0] === 0x89 && b[1] === 0x50)) {
    const target = path.basename(b.toString('utf8').trim()).replace(/\.png$/i, '');
    if (!hops && target && target !== name) return fetchImage(db, kind, target, dest, 1);
    throw new Error('not a picture');
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, b);
  return dest;
}

// ---- scraping one game ----
async function scrapeOne(g, db, kinds, chosen) {
  const m = loadMap(), key = keyOf(g), e = m[key] || {};
  let found = 0;
  for (const kind of kinds) {
    const L = await list(db, kind);
    const name = chosen && kind === 'box' ? chosen : (chosen ? (rank(chosen + '.x', L.names)[0] || [])[1] : (rank(g.file || g.title, L.names)[0] || [])[1]);
    if (!name) continue;
    const dest = path.join(mediaDir(), g.system, kind, crypto.createHash('sha1').update(key).digest('hex').slice(0, 20) + '.png');
    try { await fetchImage(db, kind, name, dest); e[kind] = dest; if (kind === 'box') e.name = name; found++; } catch (x) { if (x.message === 'ratelimit') throw x; }
  }
  e.at = Date.now(); e.none = !e.box; m[key] = e; mapDirty = true;
  return { found, entry: e };
}

// ---- a scraping run: many games, a few at a time, with progress for the TV ----
async function start(games, opts, send) {
  if (run) return { error: 'busy' };
  const kinds = (opts.kinds || ['box']).filter((k) => KINDS[k]);
  const m = loadMap();
  let todo = games.filter((g) => g.file && O.dbFor(g.system) && (!opts.systems || !opts.systems.length || opts.systems.includes(g.system)));
  if (opts.mode !== 'all') todo = todo.filter((g) => { const e = m[keyOf(g)]; return !e || (!e.box && !e.none) || (opts.retryMissing && e.none); });
  run = { stop: false, total: todo.length, done: 0, found: 0, missed: [], started: Date.now() };
  const r = run;
  send('scrape:progress', { total: r.total, done: 0, found: 0, missed: 0, state: 'running' });
  let i = 0, err = '';
  const worker = async () => {
    while (!r.stop && i < todo.length) {
      const g = todo[i++];
      try {
        const res = await scrapeOne(g, O.dbFor(g.system), kinds);
        if (res.entry.box) r.found++; else r.missed.push({ id: g.id, title: g.title, system: g.system });
        r.done++;
        send('scrape:progress', { total: r.total, done: r.done, found: r.found, missed: r.missed.length, state: 'running', cur: { id: g.id, title: g.title, system: g.system, box: res.entry.box || '' } });
      } catch (e) { if (e.message === 'ratelimit') { err = 'ratelimit'; r.stop = true; } else { r.done++; r.missed.push({ id: g.id, title: g.title, system: g.system }); } }
      if (r.done % 20 === 0) saveMap();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  saveMap();
  run = null;
  const out = { total: r.total, done: r.done, found: r.found, missed: r.missed.length, missedList: r.missed.slice(0, 300), state: err ? 'error' : r.stop ? 'stopped' : 'done', error: err, secs: Math.round((Date.now() - r.started) / 1000) };
  send('scrape:progress', out);
  return out;
}
function stop() { if (run) run.stop = true; return { ok: true }; }

// ---- picking the art yourself: the closest names in libretro's list, or a search ----
async function candidates(g, query) {
  const db = O.dbFor(g.system); if (!db) return { error: 'nosystem' };
  const L = await list(db, 'box');
  const r = rank(query ? query + '.x' : (g.file || g.title), L.names, 12);
  if (query && r.length < 12) { const q = core(query); for (const n of L.names) { if (r.length >= 12) break; if (core(n).includes(q) && !r.some((x) => x[1] === n)) r.push([0, n]); } }
  return { items: r.map(([, n]) => ({ name: n, url: rawUrl(db, 'box', n) })) };
}
async function pick(g, name, kinds) {
  const db = O.dbFor(g.system); if (!db) return { error: 'nosystem' };
  const res = await scrapeOne(g, db, kinds && kinds.length ? kinds : ['box', 'snap', 'title', 'logo'], name);
  saveMap();
  return { ok: !!res.entry.box, entry: res.entry };
}
function clear(g) { const m = loadMap(); delete m[keyOf(g)]; mapDirty = true; saveMap(); return { ok: true }; }

// ---- putting saved art on the games the scanner found ----
function apply(games) {
  const m = loadMap();
  for (const g of games) {
    const e = m[keyOf(g)]; if (!e) continue;
    g.art = Object.assign({}, g.art);
    const url = (f) => require('url').pathToFileURL(f).href + '?v=' + Math.round(e.at || 0);
    if (e.box && fs.existsSync(e.box)) g.art.cover = url(e.box); else if (e.none) g.art.cover = '';
    if (e.snap && fs.existsSync(e.snap)) g.art.snap = url(e.snap);
    if (e.title && fs.existsSync(e.title)) g.art.titleShot = url(e.title);
    if (e.logo && fs.existsSync(e.logo)) g.art.logo = url(e.logo);
  }
  return games;
}
function stats(games) { const m = loadMap(); let have = 0, none = 0; for (const g of games) { const e = m[keyOf(g)]; if (e && e.box) have++; else if (e && e.none) none++; } return { have, none, unknown: games.length - have - none, running: !!run }; }

module.exports = { init, start, stop, candidates, pick, clear, apply, stats, rank, core };
