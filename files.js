// Files: what Joyryx's controller file manager needs from Windows.
// Lists places and folders, and copies, moves, renames and makes folders. Deleting always goes to the
// Recycle Bin (shell.trashItem), never straight to permanent delete, and Joyryx refuses to touch drive
// roots and Windows' own folders.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const KINDS = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'],
  gif: ['gif'],
  video: ['mp4', 'webm', 'mkv', 'mov', 'm4v'],
  audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a'],
  archive: ['zip', '7z', 'rar', 'tar', 'gz'],
  app: ['exe', 'msi', 'bat', 'cmd', 'lnk', 'url', 'ps1'],
  doc: ['txt', 'pdf', 'md', 'log', 'ini', 'cfg', 'json', 'xml']
};
const KIND_OF = {};
Object.keys(KINDS).forEach((k) => KINDS[k].forEach((e) => (KIND_OF[e] = k)));
const HIDE = new Set(['desktop.ini', 'thumbs.db', 'ntuser.dat', 'system volume information', '$recycle.bin', 'recovery', 'pagefile.sys', 'hiberfil.sys', 'swapfile.sys', 'dumpstack.log.tmp']);

function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }
function url(p) { try { return pathToFileURL(p).href; } catch (e) { return ''; } }

function space(p) {
  try { const s = fs.statfsSync(p); return { free: s.bavail * s.bsize, total: s.blocks * s.bsize }; } catch (e) { return null; }
}

// Places down the left side: your folders, game folders, then drives with how full they are.
function places(emuFolders, romRoot) {
  const h = os.homedir();
  const mine = [['Desktop', 'desktop'], ['Documents', 'docs'], ['Downloads', 'down'], ['Pictures', 'pics'], ['Videos', 'vids'], ['Music', 'music']]
    .map(([n, ic]) => ({ name: n, path: path.join(h, n), icon: ic, group: 'You' })).filter((p) => exists(p.path));
  const caps = require('./brand').capturesDir();
  if (exists(caps)) mine.push({ name: path.basename(caps), path: caps, icon: 'shot', group: 'You' });
  const games = [];
  if (romRoot && exists(romRoot)) games.push({ name: path.basename(romRoot), path: romRoot, icon: 'rom', group: 'Games' });
  (emuFolders || []).forEach((f) => { if (f && f !== romRoot && exists(f)) games.push({ name: path.basename(f) || f, path: f, icon: 'rom', group: 'Games' }); });
  const drives = [];
  for (let i = 67; i <= 90; i++) {
    const d = String.fromCharCode(i) + ':\\';
    if (exists(d)) drives.push(Object.assign({ name: 'Drive (' + d.slice(0, 2) + ')', path: d, icon: 'drive', group: 'This PC' }, space(d) || {}));
  }
  return mine.concat(games, drives);
}

function list(dir, opts) {
  opts = opts || {};
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return { path: dir, error: e.code === 'EPERM' || e.code === 'EACCES' ? 'Windows doesn\'t let Joyryx open this folder.' : 'This folder can\'t be opened (' + (e.code || 'error') + ').', items: [] }; }
  const items = [];
  for (const e of ents) {
    const low = e.name.toLowerCase();
    if (!opts.hidden && (low.startsWith('$') || low.startsWith('.') || HIDE.has(low))) continue;
    const full = path.join(dir, e.name);
    let st = null;
    try { st = fs.statSync(full); } catch (err) { continue; }
    const isDir = st.isDirectory(), ext = isDir ? '' : path.extname(e.name).slice(1).toLowerCase();
    items.push({ name: e.name, path: full, dir: isDir, size: isDir ? 0 : st.size, mtime: st.mtimeMs, ext, kind: isDir ? 'folder' : (KIND_OF[ext] || 'file'), url: !isDir && /^(image|gif|video)$/.test(KIND_OF[ext] || '') ? url(full) : '' });
    if (items.length >= 3000) break;
  }
  const by = opts.sort || 'name';
  items.sort((a, b) => (b.dir - a.dir) || (by === 'date' ? b.mtime - a.mtime : by === 'size' ? b.size - a.size : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })));
  const parent = path.dirname(dir) === dir ? '' : path.dirname(dir);
  return { path: dir, parent, items, space: space(dir), truncated: items.length >= 3000 };
}

// Folders Joyryx won't change: drive roots, Windows, Program Files, and your user folder itself.
function guarded(p) {
  const n = path.resolve(p).toLowerCase().replace(/\\+$/, '');
  if (/^[a-z]:$/.test(n)) return true;
  if (n === path.resolve(os.homedir()).toLowerCase()) return true;
  const win = (process.env.SystemRoot || 'C:\\Windows').toLowerCase();
  const bad = [win, 'c:\\program files', 'c:\\program files (x86)', 'c:\\programdata', path.join(os.homedir(), 'appdata').toLowerCase()];
  return bad.some((b) => n === b || n.startsWith(b + '\\'));
}

function freeName(dir, name) {
  let target = path.join(dir, name);
  if (!exists(target)) return target;
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  for (let i = 2; i < 1000; i++) { target = path.join(dir, base + ' (' + i + ')' + ext); if (!exists(target)) return target; }
  return path.join(dir, base + ' ' + Date.now() + ext);
}

const BAD_NAME = /[<>:"/\\|?*\x00-\x1f]|^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
function checkName(name) {
  name = String(name || '').trim().replace(/[. ]+$/, '');
  if (!name) return { error: 'Type a name first' };
  if (BAD_NAME.test(name)) return { error: 'Names can\'t use < > : " / \\ | ? * or Windows\' reserved names' };
  return { name };
}

// Copy or move items into a folder, one at a time, telling Joyryx how far along it is.
async function transfer(paths, dest, move, progress) {
  if (!dest || !exists(dest)) return { error: 'That folder isn\'t there any more' };
  if (guarded(dest) && !/^[a-z]:\\?$/i.test(dest)) return { error: 'Joyryx doesn\'t change Windows\' own folders' };
  const done = [], failed = [];
  for (let i = 0; i < paths.length; i++) {
    const src = paths[i];
    progress && progress({ i, n: paths.length, name: path.basename(src) });
    try {
      if (move && guarded(src)) throw new Error('protected');
      const rs = path.resolve(src).toLowerCase(), rd = path.resolve(dest).toLowerCase();
      if (rd === rs || rd.startsWith(rs + path.sep)) throw new Error('into itself');
      if (move && path.dirname(rs) === rd) { done.push(src); continue; }
      const target = freeName(dest, path.basename(src));
      if (move) {
        try { await fs.promises.rename(src, target); }
        catch (e) {
          if (e.code !== 'EXDEV') throw e;
          await fs.promises.cp(src, target, { recursive: true, errorOnExist: true, force: false });
          await fs.promises.rm(src, { recursive: true });
        }
      } else await fs.promises.cp(src, target, { recursive: true, errorOnExist: true, force: false });
      done.push(target);
    } catch (e) { failed.push({ name: path.basename(src), why: e.message === 'protected' ? 'protected folder' : e.message === 'into itself' ? 'can\'t go inside itself' : (e.code || e.message) }); }
  }
  progress && progress({ i: paths.length, n: paths.length, done: true });
  return { done, failed };
}

function rename(p, newName) {
  if (guarded(p)) return { error: 'Joyryx doesn\'t rename this folder' };
  const c = checkName(newName); if (c.error) return c;
  const target = path.join(path.dirname(p), c.name);
  if (target.toLowerCase() !== p.toLowerCase() && exists(target)) return { error: 'Something already has that name' };
  try { fs.renameSync(p, target); return { path: target }; } catch (e) { return { error: 'Couldn\'t rename (' + (e.code || e.message) + ')' }; }
}

function mkdir(dir, name) {
  if (guarded(dir) && !/^[a-z]:\\?$/i.test(dir)) return { error: 'Joyryx doesn\'t change Windows\' own folders' };
  const c = checkName(name); if (c.error) return c;
  const target = freeName(dir, c.name);
  try { fs.mkdirSync(target); return { path: target }; } catch (e) { return { error: 'Couldn\'t make the folder (' + (e.code || e.message) + ')' }; }
}

async function trash(shell, paths) {
  const done = [], failed = [];
  for (const p of paths) {
    if (guarded(p)) { failed.push({ name: path.basename(p), why: 'protected folder' }); continue; }
    try { await shell.trashItem(p); done.push(p); } catch (e) { failed.push({ name: path.basename(p), why: e.message }); }
  }
  return { done, failed };
}

module.exports = { places, list, transfer, rename, mkdir, trash, guarded, url, KINDS };
