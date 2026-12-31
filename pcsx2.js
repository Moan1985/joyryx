// PlayStation 2 games play through PCSX2, the free, open-source PS2 emulator (pcsx2.net). JOYRYX finds PCSX2,
// can download its official installer from PCSX2's GitHub releases when you ask, hands it your PS2 BIOS, and starts
// games full screen with PCSX2's own window hidden, so it feels like part of JOYRYX. Quitting the game in PCSX2
// (or from JOYRYX's Guide) brings you straight back.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const exists = (p) => { try { return fs.existsSync(p); } catch (e) { return false; } };
const EXES = ['pcsx2-qt.exe', 'pcsx2.exe', 'pcsx2-avx2.exe'];

function find(settings) {
  const pf = process.env.ProgramFiles || 'C:\\Program Files', la = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const dirs = [];
  if (settings && settings.pcsx2Path) dirs.push(/\.exe$/i.test(settings.pcsx2Path) ? path.dirname(settings.pcsx2Path) : settings.pcsx2Path);
  else { const own = require('./emuhome').own('pcsx2'); if (own) return own; } // JOYRYX's own copy (see emuhome.js)
  dirs.push(path.join(pf, 'PCSX2'), path.join(la, 'Programs', 'PCSX2'), path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'PCSX2'),
    'C:\\PCSX2', path.join(os.homedir(), 'PCSX2'), path.join(os.homedir(), 'scoop', 'apps', 'pcsx2', 'current'), path.join(os.homedir(), 'Documents', 'PCSX2'));
  for (const d of dirs) for (const e of EXES) { const f = path.join(d, e); if (exists(f)) return { dir: d, exe: f }; }
  return null;
}
// Where PCSX2 keeps its settings and BIOS: next to the program in portable mode, otherwise Documents\PCSX2
function dataDir(p) {
  if (exists(path.join(p.dir, 'portable.ini')) || exists(path.join(p.dir, 'portable.txt'))) return p.dir;
  return path.join(os.homedir(), 'Documents', 'PCSX2');
}
const setUp = (p) => exists(path.join(dataDir(p), 'inis', 'PCSX2.ini'));

// A PS2 BIOS is a 4 MB file (sometimes a little more) whose contents list "RESET" and "ROMDIR".
function isPs2Bios(file) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || st.size < 3.5 * 1048576 || st.size > 16 * 1048576) return false;
    const fd = fs.openSync(file, 'r'), b = Buffer.alloc(65536);
    try { fs.readSync(fd, b, 0, b.length, 0); } finally { fs.closeSync(fd); }
    const t = b.toString('latin1');
    return t.includes('RESET') && t.includes('ROMDIR');
  } catch (e) { return false; }
}
function biosIn(dirs) {
  const out = [];
  for (const d of dirs) {
    let names = []; try { names = fs.readdirSync(d); } catch (e) { continue; }
    for (const n of names) { const f = path.join(d, n); if (!/\.(bin|rom\d?|ps2)$/i.test(n) && path.extname(n)) continue; if (isPs2Bios(f)) out.push(f); }
  }
  return out;
}
// Puts your PS2 BIOS where PCSX2 looks for it (its own BIOS folder). Returns the files PCSX2 now has.
function shareBios(p, sources) {
  const dest = path.join(dataDir(p), 'bios');
  try { fs.mkdirSync(dest, { recursive: true }); } catch (e) {}
  for (const f of sources) { const d = path.join(dest, path.basename(f)); if (!exists(d)) { try { fs.copyFileSync(f, d); } catch (e) {} } }
  return biosIn([dest]);
}

function launchSpec(p, game) {
  // the first time, PCSX2 runs its short setup (picking the BIOS JOYRYX already put in place); after that games start straight away
  const args = setUp(p) ? ['-fullscreen', '-nogui', '--', game.file] : ['--', game.file];
  return { type: 'exe', exe: p.exe, cwd: p.dir, args };
}

// The newest official PCSX2 installer for Windows, from PCSX2's own GitHub releases
async function latest() {
  const r = await fetch('https://api.github.com/repos/PCSX2/pcsx2/releases/latest', { headers: { 'User-Agent': 'JOYRYX', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('GitHub said ' + r.status);
  const rel = await r.json();
  const a = (rel.assets || []).find((x) => /windows-x64-installer\.exe$/i.test(x.name) && /^https:\/\/github\.com\/PCSX2\/pcsx2\//.test(x.browser_download_url));
  if (!a) throw new Error('no Windows installer in the latest release');
  return { version: rel.tag_name, name: a.name, url: a.browser_download_url, size: a.size, sha: /^sha256:[0-9a-f]{64}$/i.test(a.digest || '') ? a.digest.slice(7).toLowerCase() : '' };
}
async function downloadInstaller(progress) {
  const rel = await latest();
  const file = path.join(os.tmpdir(), rel.name.replace(/[^\w.-]/g, '_'));
  const r = await fetch(rel.url, { headers: { 'User-Agent': 'JOYRYX' } });
  if (!r.ok || !r.body) throw new Error('download failed');
  const out = fs.createWriteStream(file), h = crypto.createHash('sha256');
  let got = 0, last = -1;
  for await (const c of r.body) {
    const b = Buffer.from(c); h.update(b); got += b.length;
    if (!out.write(b)) await new Promise((res) => out.once('drain', res));
    const pct = rel.size ? Math.floor(got / rel.size * 100) : 0; if (pct !== last) { last = pct; progress && progress({ pct, got, total: rel.size, version: rel.version }); }
  }
  await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
  if ((rel.size && got !== rel.size) || (rel.sha && h.digest('hex') !== rel.sha)) { try { fs.unlinkSync(file); } catch (e) {} throw new Error('the download didn\'t match the release'); }
  return { file, version: rel.version };
}

module.exports = { find, dataDir, setUp, isPs2Bios, biosIn, shareBios, launchSpec, latest, downloadInstaller };
