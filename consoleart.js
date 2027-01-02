// Console pictures for the Arcade's console picker. JOYRYX asks Wikipedia for the main free picture of each
// console's article (Wikipedia only offers freely licensed images this way, mostly photos by Evan Amos that he
// released into the public domain) at one of Wikimedia's standard sizes, saves it once on this PC, and uses it from then on. If a console has no
// photo, or the PC is offline, the console keeps JOYRYX's own drawing.
const fs = require('fs');
const path = require('path');

const TITLES = {
  nes: 'Nintendo Entertainment System', snes: 'Super Nintendo Entertainment System', n64: 'Nintendo 64', gb: 'Game Boy', gbc: 'Game Boy Color',
  gba: 'Game Boy Advance', nds: 'Nintendo DS', virtualboy: 'Virtual Boy', gamecube: 'GameCube', mastersystem: 'Master System', genesis: 'Sega Genesis',
  gamegear: 'Game Gear', segacd: 'Sega CD', sega32x: '32X', saturn: 'Sega Saturn', dreamcast: 'Dreamcast', psx: 'PlayStation (console)', ps2: 'PlayStation 2',
  psp: 'PlayStation Portable', pce: 'TurboGrafx-16', atari2600: 'Atari 2600', atari5200: 'Atari 5200', atari7800: 'Atari 7800', lynx: 'Atari Lynx',
  jaguar: 'Atari Jaguar', ngp: 'Neo Geo Pocket Color', wswan: 'WonderSwan', '3do': '3DO Interactive Multiplayer'
};
// Known free photos on Wikimedia Commons (most by Evan Amos, public domain), tried when the article's own picture doesn't work.
const KNOWN = {
  nes: ['NES-Console-Set.jpg'], snes: ['SNES-Mod1-Console-Set.jpg'], n64: ['N64-Console-Set.jpg'], gb: ['Game-Boy-FL.jpg'],
  gbc: ['Nintendo-Game-Boy-Color-FL.jpg'], gba: ['Nintendo-Game-Boy-Advance-Purple-FL.jpg'], nds: ['Nintendo-DS-Fat-Blue.jpg'],
  virtualboy: ['Virtual-Boy-Set.jpg'], gamecube: ['GameCube-Set.jpg'], mastersystem: ['Sega-Master-System-Set.jpg'], genesis: ['Sega-Genesis-Mod1-Set.jpg'],
  gamegear: ['Game-Gear-Handheld.jpg'], segacd: ['Sega-CD-Model1-Set.jpg'], sega32x: ['Sega-Genesis-Model2-32X.jpg'], saturn: ['Sega-Saturn-Console-Set-Mk1.jpg'],
  dreamcast: ['Dreamcast-Console-Set.png'], psx: ['PSX-Console-wController.jpg'], ps2: ['PS2-Versions.jpg', 'Sony-PlayStation-2-30001-Console-FL.jpg'],
  psp: ['Psp-1000.jpg'], pce: ['TurboGrafx16-Console-Set.jpg'], atari2600: ['Atari-2600-Wood-4Sw-Set.jpg'], atari5200: ['Atari-5200-4-Port-wController-L.jpg'],
  atari7800: ['Atari-7800-Console-Set.jpg'], lynx: ['Atari-Lynx-I-Handheld.jpg'], jaguar: ['Atari-Jaguar-Console-Set.jpg'],
  ngp: ['Neo-Geo-Pocket-Color-Blue-Left.jpg'], wswan: ['WonderSwan-Color-Blue-Left.jpg'], '3do': ['3DO-FZ1-Console-Set.jpg']
};
const NOT_PHOTO = /logo|wordmark|icon|emblem|\.svg|screenshot|screen ?shot|map|chart|sales|diagram|board|chip|cartridge|box ?art|cover|flag|commons-logo/i;
const FREE = /public domain|^pd|cc0|cc[- ]by|cc[- ]by[- ]sa|gfdl/i;
const RETRY_MS = 7 * 24 * 3600e3; // a console with no photo is looked up again after a week
let dir = null, version = '0';
const busy = {};
function init(o) {
  dir = path.join(o.dataDir, 'retro-media', 'systems'); version = o.version || '0';
  // earlier versions gave up for good when Wikipedia's main picture didn't work: forget those answers once
  try { const m = path.join(dir, '.sizes-v3'); if (fs.existsSync(dir) && !fs.existsSync(m)) { for (const n of fs.readdirSync(dir)) if (n.endsWith('.none')) fs.unlinkSync(path.join(dir, n)); fs.writeFileSync(m, ''); } } catch (e) {}
}
function cached(id) {
  for (const ext of ['jpg', 'png', 'webp']) { const f = path.join(dir, id + '.' + ext); if (fs.existsSync(f)) return f; }
  try { const st = fs.statSync(path.join(dir, id + '.none')); if (Date.now() - st.mtimeMs < RETRY_MS) return ''; } catch (e) {}
  return null; // '' = no photo for now, null = look it up
}
const API = 'https://en.wikipedia.org/w/api.php?format=json&action=query&redirects=1&';
async function api(q, UA) { const r = await fetch(API + q, { headers: UA }); if (!r.ok) throw new Error('wiki ' + r.status); return (await r.json()).query || {}; }
// A file's picture at a standard width (960), if it's a freely licensed photo.
async function fileThumb(name, UA) {
  const q = await api('prop=imageinfo&iiprop=url%7Cextmetadata%7Csize&iiurlwidth=960&titles=' + encodeURIComponent('File:' + name.replace(/^File:/i, '')), UA);
  const p = Object.values(q.pages || {})[0] || {}, ii = (p.imageinfo || [])[0];
  if (!ii || !ii.thumburl || ii.width < 300) return null;
  const lic = ((ii.extmetadata || {}).LicenseShortName || {}).value || '';
  if (!FREE.test(lic)) return null;
  return /^https:\/\/upload\.wikimedia\.org\//.test(ii.thumburl) ? ii.thumburl : null;
}
async function find(id, UA) {
  const title = encodeURIComponent(TITLES[id]);
  // 1. the article's main picture
  try {
    const q = await api('prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=960&titles=' + title, UA);
    const p = Object.values(q.pages || {})[0] || {}, name = String(p.pageimage || '');
    if (name && !NOT_PHOTO.test(name)) { const t = await fileThumb(name, UA); if (t) return t; }
  } catch (e) {}
  // 2. a known free photo of the console
  for (const n of KNOWN[id] || []) { try { const t = await fileThumb(n, UA); if (t) return t; } catch (e) {} }
  // 3. the photos in the article, best-named first
  const q = await api('prop=images&imlimit=80&titles=' + title, UA);
  const names = (Object.values(q.pages || {})[0] || {}).images || [];
  const cands = names.map((x) => String(x.title || '')).filter((n) => /\.(jpe?g|png)$/i.test(n) && !NOT_PHOTO.test(n) && !/controller|pad|accessor/i.test(n))
    .sort((a, b) => (/console|set|system|-fl\b|front/i.test(b) ? 1 : 0) - (/console|set|system|-fl\b|front/i.test(a) ? 1 : 0)).slice(0, 4);
  for (const n of cands) { try { const t = await fileThumb(n, UA); if (t) return t; } catch (e) {} }
  return '';
}
async function get(id) {
  if (!TITLES[id] || !dir) return '';
  const c = cached(id); if (c !== null) return c;
  if (busy[id]) return busy[id];
  return (busy[id] = (async () => {
    const UA = { 'User-Agent': 'JOYRYX/' + version + ' (https://github.com/Moan1985/joyryx)' };
    try {
      fs.mkdirSync(dir, { recursive: true });
      const src = await find(id, UA);
      if (!src) { fs.writeFileSync(path.join(dir, id + '.none'), ''); return ''; }
      const img = await fetch(src, { headers: UA });
      if (!img.ok) throw new Error('image ' + img.status);
      const ext = /\.png/i.test(src) ? 'png' : /\.webp/i.test(src) ? 'webp' : 'jpg', f = path.join(dir, id + '.' + ext);
      fs.writeFileSync(f, Buffer.from(await img.arrayBuffer()));
      return f;
    } catch (e) { return ''; } finally { delete busy[id]; }
  })());
}
async function many(ids) { const out = {}; for (const id of ids) out[id] = await get(id); return out; }
module.exports = { init, get, many, cached };
