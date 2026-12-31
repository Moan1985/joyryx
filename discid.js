// Works out which console a disc image belongs to by reading the disc itself, so a PlayStation 2 game is found
// wherever it sits in your games folder, even loose or in the wrong console's folder. It reads a few kilobytes:
//  - PlayStation 1 and 2 discs carry SYSTEM.CNF: "BOOT2 =" means PS2, "BOOT =" means PlayStation.
//  - PSP discs have UMD_DATA.BIN or a PSP_GAME folder.
//  - Sega Saturn, Sega CD and Dreamcast discs start with their console's name; GameCube discs carry a magic number.
// Works on .iso and raw .bin/.img files (2048 or 2352-byte sectors), and on .cue files through their first track.
const fs = require('fs');
const path = require('path');

function readAt(fd, pos, len) {
  const b = Buffer.alloc(len);
  let n = 0; try { n = fs.readSync(fd, b, 0, len, pos); } catch (e) { return null; }
  return n === len ? b : b.subarray(0, n);
}
// The sector layout: plain ISO (2048), raw mode 1 (2352, data at +16) or raw mode 2 (2352, data at +24)
function layout(fd) {
  for (const [ss, off] of [[2048, 0], [2352, 16], [2352, 24], [2336, 8]]) {
    const b = readAt(fd, 16 * ss + off, 6);
    if (b && b.length === 6 && b.toString('latin1', 1, 6) === 'CD001') return { ss, off };
  }
  return null;
}
const sector = (fd, L, n, count) => {
  const out = [];
  for (let i = 0; i < (count || 1); i++) { const b = readAt(fd, (n + i) * L.ss + L.off, 2048); if (!b) break; out.push(b); }
  return Buffer.concat(out);
};
// Lists the root folder of an ISO 9660 disc: [{ name, lba, size, dir }]
function rootDir(fd, L) {
  const pvd = sector(fd, L, 16);
  if (pvd.length < 190) return [];
  const lba = pvd.readUInt32LE(158), size = pvd.readUInt32LE(166);
  if (!lba || size > 64 * 2048) return [];
  const buf = sector(fd, L, lba, Math.ceil(size / 2048)), out = [];
  for (let i = 0; i < buf.length;) {
    const len = buf[i];
    if (!len) { i = (Math.floor(i / 2048) + 1) * 2048; continue; }
    if (i + 33 > buf.length) break;
    const nl = buf[i + 32], name = buf.toString('latin1', i + 33, i + 33 + nl).replace(/;1$/, '');
    out.push({ name: name.toUpperCase(), lba: buf.readUInt32LE(i + 2), size: buf.readUInt32LE(i + 10), dir: !!(buf[i + 25] & 2) });
    i += len;
  }
  return out;
}
function sniffImage(file) {
  let fd; try { fd = fs.openSync(file, 'r'); } catch (e) { return null; }
  try {
    const head = readAt(fd, 0, 0x60) || Buffer.alloc(0);
    const txt = (b, a, z) => b.toString('latin1', a, z);
    // consoles whose discs say who they are in the first bytes (plain or raw)
    for (const o of [0, 16]) {
      const t = txt(head, o, o + 16);
      if (t.startsWith('SEGA SEGASATURN')) return 'saturn';
      if (t.startsWith('SEGADISCSYSTEM') || t.startsWith('SEGA SEGADISCSYS')) return 'segacd';
      if (t.startsWith('SEGA SEGAKATANA')) return 'dreamcast';
    }
    if (head.length >= 0x20 && head.readUInt32BE(0x1C) === 0xC2339F3D) return 'gamecube';
    if (head.length >= 0x20 && head.readUInt32BE(0x18) === 0x5D1C9EA3) return null; // a Wii disc: not supported
    if (head.length >= 7 && head[0] === 1 && txt(head, 1, 6) === 'ZZZZZ' && head[6] === 1) return '3do';
    const L = layout(fd); if (!L) return null;
    const root = rootDir(fd, L);
    if (root.some((e) => e.name === 'UMD_DATA.BIN' || (e.dir && e.name === 'PSP_GAME'))) return 'psp';
    const cnf = root.find((e) => e.name === 'SYSTEM.CNF' && !e.dir);
    if (cnf && cnf.size < 8192) {
      const t = sector(fd, L, cnf.lba, Math.ceil(cnf.size / 2048)).toString('latin1', 0, cnf.size);
      if (/^\s*BOOT2\s*=/mi.test(t)) return 'ps2';
      if (/^\s*BOOT\s*=/mi.test(t)) return 'psx';
    }
    // a DVD-sized disc with no SYSTEM.CNF we could read but a PS2-style layout
    if (root.some((e) => /^SLUS_|^SLES_|^SCUS_|^SCES_|^SLPS_|^SLPM_|^SCPS_/.test(e.name))) {
      try { return fs.fstatSync(fd).size > 900 * 1024 * 1024 ? 'ps2' : 'psx'; } catch (e) { return null; }
    }
    return null;
  } finally { try { fs.closeSync(fd); } catch (e) {} }
}
// The first track a .cue sheet points at
function cueFirstTrack(cue) {
  try {
    const t = fs.readFileSync(cue, 'latin1').slice(0, 20000), m = t.match(/FILE\s+"([^"]+)"/i) || t.match(/FILE\s+(\S+)/i);
    if (!m) return null;
    const f = path.join(path.dirname(cue), m[1]);
    return fs.existsSync(f) ? f : null;
  } catch (e) { return null; }
}
const cache = new Map();
function sniff(file) {
  let key = file;
  try { const st = fs.statSync(file); key = file + '|' + st.size + '|' + st.mtimeMs; } catch (e) { return null; }
  if (cache.has(key)) return cache.get(key);
  const ext = path.extname(file).slice(1).toLowerCase();
  let r = null;
  if (ext === 'cue') { const t = cueFirstTrack(file); r = t ? sniffImage(t) : null; }
  else if (['iso', 'bin', 'img'].includes(ext)) r = sniffImage(file);
  cache.set(key, r);
  return r;
}
module.exports = { sniff, cueFirstTrack };
