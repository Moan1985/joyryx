// Console pictures for the Arcade's console cards.
// 1. Your own picture, if you picked one for that console (Pick a console › the console › Console picture).
// 2. Otherwise a picture from "system_images" by dmmarti, a community collection of console pictures with see-through
//    backgrounds made for game front ends (https://github.com/dmmarti/system_images). JOYRYX downloads the one it needs
//    once, from a fixed version of that collection, and keeps it on this PC.
// 3. If neither is there (offline, or a console the collection doesn't have), JOYRYX's own drawing.
const fs = require('fs');
const path = require('path');

const SOURCE = 'https://raw.githubusercontent.com/dmmarti/system_images/73d9e16d4f2fb5180c74aa093d9faba21a23c565/';
const NAMES = {
  nes: 'Nintendo Entertainment System', snes: 'Super Nintendo Entertainment System', n64: 'Nintendo 64', gb: 'Nintendo Game Boy',
  gbc: 'Nintendo Game Boy Color', gba: 'Nintendo Game Boy Advance', nds: 'Nintendo DS', virtualboy: 'Nintendo Virtual Boy', gamecube: 'Nintendo GameCube',
  mastersystem: 'Sega Master System', genesis: 'Sega Genesis', gamegear: 'Sega Game Gear', segacd: 'Sega CD', sega32x: 'Sega 32X', saturn: 'Sega Saturn',
  dreamcast: 'Sega Dreamcast', psx: 'Sony PlayStation', ps2: 'Sony PlayStation 2', psp: 'Sony PSP', pce: 'NEC TurboGrafx-16', atari2600: 'Atari 2600',
  atari5200: 'Atari 5200', atari7800: 'Atari 7800', lynx: 'Atari Lynx', jaguar: 'Atari Jaguar', ngp: 'SNK Neo Geo Pocket Color', wswan: 'Bandai WonderSwan Color',
  '3do': 'Panasonic 3DO', arcade: 'Arcade'
};
const IMG = /\.(png|jpe?g|webp|gif)$/i;
const RETRY_MS = 24 * 3600e3; // a picture that couldn't be downloaded is tried again the next day
let dir = null, version = '0';
const busy = {};

function init(o) {
  dir = path.join(o.dataDir, 'retro-media', 'systems'); version = o.version || '0';
  // Earlier versions took photos from Wikipedia, and some were the wrong device: forget all of those once.
  // Pictures you picked yourself (*.mine*) are kept.
  try {
    const m = path.join(dir, '.source-v4');
    if (fs.existsSync(dir) && !fs.existsSync(m)) {
      for (const n of fs.readdirSync(dir)) if (!n.includes('.mine') && !n.startsWith('.')) fs.unlinkSync(path.join(dir, n));
      for (const n of fs.readdirSync(dir)) if (/^\.sizes-/.test(n)) fs.unlinkSync(path.join(dir, n));
      fs.writeFileSync(m, '');
    }
  } catch (e) {}
}
const safeId = (id) => (NAMES[id] ? id : null);
function mine(id) {
  try { const f = fs.readdirSync(dir).filter((n) => n.startsWith(id + '.mine') && IMG.test(n)).sort().pop(); return f ? path.join(dir, f) : ''; } catch (e) { return ''; }
}
function cached(id) {
  if (!dir || !safeId(id)) return '';
  const m = mine(id); if (m) return m;
  const f = path.join(dir, id + '.set.png'); if (fs.existsSync(f)) return f;
  try { const st = fs.statSync(path.join(dir, id + '.none')); if (Date.now() - st.mtimeMs < RETRY_MS) return ''; } catch (e) {}
  return null; // '' = nothing for now, null = download it
}
async function get(id) {
  if (!safeId(id) || !dir) return '';
  const c = cached(id); if (c !== null) return c;
  if (busy[id]) return busy[id];
  return (busy[id] = (async () => {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const r = await fetch(SOURCE + encodeURIComponent(NAMES[id] + '.png'), { headers: { 'User-Agent': 'JOYRYX/' + version + ' (https://github.com/Moan1985/joyryx)' } });
      if (r.status === 404) { fs.writeFileSync(path.join(dir, id + '.none'), ''); return ''; }
      if (!r.ok) return '';
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 100 || buf.readUInt32BE(0) !== 0x89504e47) return ''; // only a real PNG
      const f = path.join(dir, id + '.set.png');
      fs.writeFileSync(f, buf);
      return f;
    } catch (e) { return ''; } finally { delete busy[id]; }
  })());
}
async function many(ids) { const out = {}; for (const id of ids) out[id] = await get(id); return out; }

// Your own picture for a console: copied into JOYRYX, so it stays even if you move or delete the original.
function setMine(id, file) {
  if (!safeId(id) || !dir) return { error: 'Unknown console' };
  file = String(file || '');
  if (!IMG.test(file) || !fs.existsSync(file)) return { error: 'Pick a PNG, JPG, WebP or GIF picture' };
  const size = fs.statSync(file).size;
  if (size > 25 * 1024 * 1024) return { error: 'That picture is too big (over 25 MB)' };
  fs.mkdirSync(dir, { recursive: true });
  clearMine(id);
  // a new name each time, so the card shows the new picture straight away
  const dest = path.join(dir, id + '.mine-' + Date.now() + path.extname(file).toLowerCase());
  fs.copyFileSync(file, dest);
  return { ok: true, file: dest };
}
function clearMine(id) {
  if (!safeId(id) || !dir) return { error: 'Unknown console' };
  try { for (const n of fs.readdirSync(dir)) if (n.startsWith(id + '.mine')) fs.unlinkSync(path.join(dir, n)); } catch (e) {}
  return { ok: true };
}
const hasMine = (id) => !!(safeId(id) && dir && mine(id));

module.exports = { init, get, many, cached, setMine, clearMine, hasMine, NAMES };
