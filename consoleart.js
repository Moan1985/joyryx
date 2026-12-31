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
let dir = null, version = '0';
const busy = {};
function init(o) {
  dir = path.join(o.dataDir, 'retro-media', 'systems'); version = o.version || '0';
  // 0.3.2 asked Wikimedia for a picture size it no longer serves to apps: forget any "no photo" answers from then, once
  try { const m = path.join(dir, '.sizes-v2'); if (fs.existsSync(dir) && !fs.existsSync(m)) { for (const n of fs.readdirSync(dir)) if (n.endsWith('.none')) fs.unlinkSync(path.join(dir, n)); fs.writeFileSync(m, ''); } } catch (e) {}
}
function cached(id) {
  for (const ext of ['jpg', 'png', 'webp']) { const f = path.join(dir, id + '.' + ext); if (fs.existsSync(f)) return f; }
  return fs.existsSync(path.join(dir, id + '.none')) ? '' : null; // '' = no photo, null = not looked up yet
}
async function get(id) {
  if (!TITLES[id] || !dir) return '';
  const c = cached(id); if (c !== null) return c;
  if (busy[id]) return busy[id];
  return (busy[id] = (async () => {
    const UA = { 'User-Agent': 'JOYRYX/' + version + ' (https://github.com/Moan1985/joyryx)' };
    try {
      const q = 'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=960&titles=' + encodeURIComponent(TITLES[id]);
      const r = await fetch(q, { headers: UA });
      if (!r.ok) throw new Error('wiki ' + r.status);
      const pages = Object.values(((await r.json()).query || {}).pages || {}), p = pages[0] || {};
      const src = p.thumbnail && p.thumbnail.source, name = String(p.pageimage || '');
      fs.mkdirSync(dir, { recursive: true });
      // only photos of the console: no logos, wordmarks or drawings
      if (!src || /logo|wordmark|icon|\.svg/i.test(name) || !/^https:\/\/upload\.wikimedia\.org\//.test(src)) { fs.writeFileSync(path.join(dir, id + '.none'), ''); return ''; }
      // Wikimedia only serves thumbnails at its standard widths (20 … 500, 960, 1280 …) to apps; anything else gets a
      // "429 Use thumbnail steps" error. Make sure the width in the address is a standard one.
      // A thumbnail can't be bigger than the original, so round down to the nearest standard width.
      const STEPS = [3840, 1920, 1280, 960, 500, 330, 250, 120];
      const url = src.replace(/\/(\d+)px-([^/]+)$/, (m, w, rest) => '/' + (STEPS.find((x) => x <= +w) || 120) + 'px-' + rest);
      let img = await fetch(url, { headers: UA });
      if (!img.ok && url !== src) img = await fetch(src, { headers: UA });
      if (!img.ok) throw new Error('image ' + img.status);
      const ext = /\.png/i.test(src) ? 'png' : /\.webp/i.test(src) ? 'webp' : 'jpg', f = path.join(dir, id + '.' + ext);
      fs.writeFileSync(f, Buffer.from(await img.arrayBuffer()));
      return f;
    } catch (e) { return ''; } finally { delete busy[id]; }
  })());
}
async function many(ids) { const out = {}; for (const id of ids) out[id] = await get(id); return out; }
module.exports = { init, get, many, cached };
