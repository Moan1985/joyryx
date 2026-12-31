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

// ---- when libretro has nothing: fan art, then a cover JOYRYX makes, so every game has art ----
const cleanTitle = (g) => String(g.title || String(g.file || '').split(/[\\/]/).pop()).replace(/\.[a-z0-9]{1,4}$/i, '').replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const SGDB = 'https://www.steamgriddb.com/api/v2/';
async function sgdbJson(url, key) {
  const r = await fetch(SGDB + url, { headers: { Authorization: 'Bearer ' + key, 'User-Agent': UA['User-Agent'] } });
  if (r.status === 401) throw new Error('badkey');
  if (r.status === 429) throw new Error('busy');
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j && j.success ? j.data : null;
}
// Fan-made covers from SteamGridDB (needs the free key JOYRYX already uses for PC game art). Best voted first.
async function fanArtList(g, query) {
  const key = O.sgdbKey && O.sgdbKey(); if (!key) return { error: 'nokey' };
  const games = await sgdbJson('search/autocomplete/' + encodeURIComponent(query || cleanTitle(g)), key);
  if (!games || !games.length) return { items: [] };
  // prefer a result whose name matches the title closely
  const want = core(query || cleanTitle(g));
  const pickG = games.find((x) => core(x.name) === want) || games[0];
  const grids = await sgdbJson('grids/game/' + pickG.id + '?dimensions=600x900,342x482,660x930&types=static&nsfw=false&humor=any', key);
  if (!grids) return { items: [] };
  return { game: pickG.name, items: grids.filter((x) => /\.(png|jpe?g|webp)$/i.test(x.url)).sort((a, b) => ((b.upvotes || 0) - (b.downvotes || 0)) - ((a.upvotes || 0) - (a.downvotes || 0))).slice(0, 16)
    .map((x) => ({ id: x.id, url: x.url, thumb: x.thumb || x.url, author: (x.author && x.author.name) || '' })) };
}
async function saveFrom(url, dest) {
  if (!/^https:\/\/([a-z0-9-]+\.)*steamgriddb\.com\//i.test(url)) throw new Error('not allowed');
  const r = await fetch(url, { headers: { 'User-Agent': UA['User-Agent'] } });
  if (!r.ok) throw new Error('art ' + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  const ext = b[0] === 0x89 ? '.png' : (b[0] === 0xff && b[1] === 0xd8) ? '.jpg' : (b.slice(8, 12).toString() === 'WEBP') ? '.webp' : '';
  if (!ext) throw new Error('not a picture');
  const f = dest.replace(/\.[a-z]+$/i, ext);
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b);
  return f;
}
// A cover drawn by JOYRYX: the console's colour, a pattern made from the title, and the title set in big type.
const xmlEsc = (t) => String(t).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
function wrap(text, max) {
  // a single word longer than a line is split with a hyphen
  const words = [].concat(...text.split(' ').map((w) => { const out = []; while (w.length > max + 2) { out.push(w.slice(0, max) + '-'); w = w.slice(max); } out.push(w); return out; }));
  const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  return lines;
}
function coverSvg(g, sys) {
  const title = cleanTitle(g) || 'Untitled';
  const h = crypto.createHash('sha1').update(title.toLowerCase()).digest();
  const base = /^#[0-9a-f]{6}$/i.test(sys.c || '') ? sys.c : '#FF6A3D';
  const hue = (n) => h[n] / 255;
  let lines = wrap(title.toUpperCase(), title.length > 28 ? 11 : 9);
  if (lines.length > 5) { lines = lines.slice(0, 5); lines[4] = (lines[4].replace(/\s*\S*$/, '') || lines[4]).replace(/-$/, '') + '…'; }
  const longest = Math.max(...lines.map((l) => l.length));
  // shrink the type until the longest line fits the cover; a line that might still be too wide is fitted exactly
  const fs1 = Math.round(Math.max(40, Math.min(lines.length <= 2 ? 92 : lines.length === 3 ? 78 : 64, 532 / (longest * 0.7))));
  const fit = (l) => (l.length * fs1 * 0.66 > 500 ? ' textLength="532" lengthAdjust="spacingAndGlyphs"' : '');
  // a field of tilted bars, different for every title
  let bars = '';
  for (let i = 0; i < 9; i++) {
    const y = 60 + i * 95 + h[i] % 40, w = 120 + h[i + 9] % 380, x = (h[i + 4] % 2 ? 600 - w : 0) + (h[i + 2] % 60) - 30;
    bars += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + (14 + h[i + 6] % 34) + '" rx="6" fill="#fff" opacity="' + (0.05 + hue(i + 11) * 0.12).toFixed(2) + '" transform="rotate(-18 300 450)"/>';
  }
  const ty = 560 - (lines.length - 1) * fs1 * 0.55;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + base + '"/><stop offset="1" stop-color="#0d0a10"/></linearGradient>' +
    '<radialGradient id="r" cx="' + (0.25 + hue(1) * 0.5).toFixed(2) + '" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="600" height="900" fill="url(#g)"/><rect width="600" height="900" fill="url(#r)"/>' + bars +
    '<rect x="0" y="0" width="600" height="86" fill="#0d0a10" opacity=".72"/>' +
    '<text x="34" y="56" font-family="Bahnschrift, Segoe UI, sans-serif" font-weight="700" font-size="30" letter-spacing="5" fill="#fff">' + xmlEsc(String(sys.t || '').toUpperCase()) + '</text>' +
    '<polygon points="' + [[38, ty - fs1 - 16], [128, ty - fs1 - 16], [124, ty - fs1 - 26], [34, ty - fs1 - 26]].map((q) => q.join(',')).join(' ') + '" fill="#fff"/>' +
    lines.map((l, i) => '<text x="34" y="' + (ty + i * fs1 * 1.05) + '" font-family="Bahnschrift, Segoe UI, sans-serif" font-weight="800" font-size="' + fs1 + '" fill="#fff" letter-spacing="1"' + fit(l) + '>' + xmlEsc(l) + '</text>').join('') +
    '<rect x="0" y="828" width="600" height="72" fill="#0d0a10" opacity=".55"/>' +
    '<text x="34" y="874" font-family="Bahnschrift, Segoe UI, sans-serif" font-weight="600" font-size="22" letter-spacing="4" fill="#fff" opacity=".7">MADE BY JOYRYX</text></svg>';
}
function makeCover(g, dest) {
  const f = dest.replace(/\.[a-z]+$/i, '.svg');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, coverSvg(g, (O.sysFor && O.sysFor(g.system)) || {}));
  return f;
}
// fill: 'fan' = fan art, else a made cover · 'make' = made cover only · '' = leave it empty
async function fillMissing(g, e, dest, fill) {
  if (!fill) return '';
  if (fill === 'fan') {
    try {
      const l = await fanArtList(g);
      if (l.items && l.items.length) { e.box = await saveFrom(l.items[0].url, dest); e.fan = 'sgdb'; e.by = l.items[0].author; return 'fan'; }
    } catch (x) { if (x.message === 'badkey') O.onBadKey && O.onBadKey(); }
  }
  e.box = makeCover(g, dest); e.fan = 'made'; return 'made';
}

// ---- scraping one game ----
async function scrapeOne(g, db, kinds, chosen, fill) {
  const m = loadMap(), key = keyOf(g), e = m[key] || {};
  let found = 0, how = '';
  for (const kind of kinds) {
    const L = await list(db, kind);
    const name = chosen && kind === 'box' ? chosen : (chosen ? (rank(chosen + '.x', L.names)[0] || [])[1] : (rank(g.file || g.title, L.names)[0] || [])[1]);
    if (!name) continue;
    const dest = path.join(mediaDir(), g.system, kind, crypto.createHash('sha1').update(key).digest('hex').slice(0, 20) + '.png');
    try { await fetchImage(db, kind, name, dest); e[kind] = dest; if (kind === 'box') { e.name = name; delete e.fan; delete e.by; how = 'found'; } found++; } catch (x) { if (x.message === 'ratelimit') throw x; }
  }
  if (!how && !(e.box && fs.existsSync(e.box)) && kinds.includes('box')) {
    const dest = path.join(mediaDir(), g.system, 'box', crypto.createHash('sha1').update(key).digest('hex').slice(0, 20) + '.png');
    how = await fillMissing(g, e, dest, fill);
  } else if (!how && e.fan && e.box && fs.existsSync(e.box)) how = e.fan === 'made' ? 'made' : 'fan'; // kept from an earlier run
  e.at = Date.now(); e.none = !e.box; m[key] = e; mapDirty = true;
  return { found, entry: e, how };
}

// ---- a scraping run: many games, a few at a time, with progress for the TV ----
async function start(games, opts, send) {
  if (run) return { error: 'busy' };
  const kinds = (opts.kinds || ['box']).filter((k) => KINDS[k]);
  const m = loadMap();
  let todo = games.filter((g) => g.file && O.dbFor(g.system) && (!opts.systems || !opts.systems.length || opts.systems.includes(g.system)));
  const fill = ['fan', 'make'].includes(opts.fill) ? opts.fill : '';
  if (opts.mode !== 'all') todo = todo.filter((g) => { const e = m[keyOf(g)]; return !e || (!e.box && !e.none) || ((opts.retryMissing || fill) && e.none) || (fill === 'fan' && e.fan === 'made' && opts.upgradeMade); });
  run = { stop: false, total: todo.length, done: 0, found: 0, fan: 0, made: 0, missed: [], started: Date.now() };
  const r = run;
  send('scrape:progress', { total: r.total, done: 0, found: 0, missed: 0, state: 'running' });
  let i = 0, err = '';
  const worker = async () => {
    while (!r.stop && i < todo.length) {
      const g = todo[i++];
      try {
        const res = await scrapeOne(g, O.dbFor(g.system), kinds, null, fill);
        if (res.how === 'fan') r.fan++; else if (res.how === 'made') r.made++; else if (res.entry.box) r.found++;
        if (res.how === 'fan' || res.how === 'made') r.missed.push({ id: g.id, title: g.title, system: g.system, how: res.how });
        else if (!res.entry.box) r.missed.push({ id: g.id, title: g.title, system: g.system });
        r.done++;
        send('scrape:progress', { total: r.total, done: r.done, found: r.found, fan: r.fan, made: r.made, missed: r.missed.filter((x) => !x.how).length, state: 'running', cur: { id: g.id, title: g.title, system: g.system, box: res.entry.box || '', how: res.how } });
      } catch (e) { if (e.message === 'ratelimit') { err = 'ratelimit'; r.stop = true; } else { r.done++; r.missed.push({ id: g.id, title: g.title, system: g.system }); } }
      if (r.done % 20 === 0) saveMap();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  saveMap();
  run = null;
  const out = { total: r.total, done: r.done, found: r.found, fan: r.fan, made: r.made, missed: r.missed.filter((x) => !x.how).length, missedList: r.missed.slice(0, 500), state: err ? 'error' : r.stop ? 'stopped' : 'done', error: err, secs: Math.round((Date.now() - r.started) / 1000) };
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
  const items = r.map(([, n]) => ({ name: n, url: rawUrl(db, 'box', n), src: 'libretro' }));
  let fan = { items: [] };
  try { fan = await fanArtList(g, query); } catch (e) { fan = { error: e.message }; }
  for (const x of fan.items || []) items.push({ name: 'sgdb|' + x.url, url: x.thumb, src: 'fan', author: x.author });
  items.push({ name: '@make', url: '', src: 'make', preview: 'data:image/svg+xml;base64,' + Buffer.from(coverSvg(g, (O.sysFor && O.sysFor(g.system)) || {})).toString('base64') });
  return { items, fan: fan.error || '', fanGame: fan.game || '' };
}
async function pick(g, name, kinds) {
  const db = O.dbFor(g.system); if (!db) return { error: 'nosystem' };
  if (name.startsWith('sgdb|') || name === '@make') {
    const m = loadMap(), key = keyOf(g), e = m[key] || {};
    const dest = path.join(mediaDir(), g.system, 'box', crypto.createHash('sha1').update(key).digest('hex').slice(0, 20) + '.png');
    if (e.box && fs.existsSync(e.box)) { try { fs.unlinkSync(e.box); } catch (x) {} }
    if (name === '@make') { e.box = makeCover(g, dest); e.fan = 'made'; } else { e.box = await saveFrom(name.slice(5), dest); e.fan = 'sgdb'; }
    e.at = Date.now(); e.none = false; m[key] = e; mapDirty = true; saveMap();
    return { ok: true, entry: e };
  }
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
function stats(games) { const m = loadMap(); let have = 0, none = 0, made = 0; for (const g of games) { const e = m[keyOf(g)]; if (e && e.box) { have++; if (e.fan === 'made') made++; } else if (e && e.none) none++; } return { have, none, made, unknown: games.length - have - none, running: !!run, fanKey: !!(O.sgdbKey && O.sgdbKey()) }; }

module.exports = { init, start, stop, candidates, pick, clear, apply, stats, rank, core, coverSvg, fanArtList };
