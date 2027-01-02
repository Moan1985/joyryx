'use strict';
// Works out which console a .zip game is for, and which console a folder is named after.
// A zip's list of files is at its end, so only that part is read, never the whole game.
const fs = require('fs');
const path = require('path');

// The names of the files inside a zip (up to 300), or [] if it isn't a zip that can be read.
function zipNames(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    if (size < 22) return [];
    const tailLen = Math.min(size, 66000);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return [];
    const count = tail.readUInt16LE(eocd + 10), cdSize = tail.readUInt32LE(eocd + 12), cdOff = tail.readUInt32LE(eocd + 16);
    if (!cdSize || cdSize > 4e6 || cdOff + cdSize > size) return [];
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOff);
    const names = [];
    let p = 0;
    for (let n = 0; n < count && n < 300 && p + 46 <= cd.length; n++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break;
      const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32);
      names.push(cd.toString('utf8', p + 46, Math.min(cd.length, p + 46 + nl)));
      p += 46 + nl + xl + cl;
    }
    return names;
  } catch (e) { return []; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {} }
}

// The console a zip is for, judged by the game files inside it (.sfc means SNES, .gba means GBA…),
// or null when the files inside don't say (arcade sets, discs, or a mix of consoles).
function zipSystem(file, systems, shared) {
  if (!/\.zip$/i.test(file)) return null;
  const found = new Set();
  for (const n of zipNames(file)) {
    const ext = path.extname(n).slice(1).toLowerCase();
    if (!ext || shared.includes(ext)) continue;
    const s = systems.find((x) => (x.ext || []).includes(ext));
    if (s) found.add(s);
  }
  return found.size === 1 ? [...found][0] : null;
}

// A console named anywhere in a folder's name: "snes-romset-ultra-us", "Nintendo 64 games", "[PS1] collection".
// Short names like "ds" or "gc" only count when they are the whole folder name, so game folders don't get mistaken.
function folderGuess(name, match) {
  const words = String(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const tries = [];
  for (let i = 0; i < words.length; i++) {
    if (i + 2 < words.length) tries.push(words.slice(i, i + 3).join(' '));
    if (i + 1 < words.length) tries.push(words[i] + ' ' + words[i + 1], words[i] + words[i + 1]);
  }
  for (const w of words) if (w.length >= 3) tries.push(w);
  for (const t of tries) { const s = match(t); if (s) return s; }
  return null;
}

module.exports = { zipNames, zipSystem, folderGuess };
