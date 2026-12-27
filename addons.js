// Add-ons: themes and plugins for Joyryx.
//   Themes  = a folder with theme.json (+ optional theme.css, background, preview.png)
//   Plugins = a folder with plugin.json + an HTML page that runs in a locked-down sandbox and talks to
//             Joyryx only through the Joyryx plugin API, with the permissions the user approved.
// Where they live:
//   built-in:   <Joyryx>/addons/{themes,plugins}/<id>          (ship with Joyryx, read-only)
//   installed:  <userData>/addons/{themes,plugins}/<id>       (downloaded from the catalog or a zip)
//   your own:   Documents/JOYRYX Add-ons/{themes,plugins}/<id> (for makers: edit and press Reload)
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

const KINDS = ['themes', 'plugins'];
const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;
const PERMS = {
  ui: 'Add items to the Guide and show its own full-screen page',
  'games:read': 'See your game list and play time',
  'games:launch': 'Start games from your library',
  'games:add': 'Add games or apps to your library',
  web: 'Open web pages in Joyryx\'s browser',
  net: 'Connect to the internet'
};
let roots = null;
function init(appDir, userData, documents) {
  const docs = require('./brand').addonsDir(documents);
  roots = { builtin: path.join(appDir, 'addons'), installed: path.join(userData, 'addons'), mine: docs };
  for (const r of [roots.installed]) for (const k of KINDS) try { fs.mkdirSync(path.join(r, k), { recursive: true }); } catch (e) {}
  return roots;
}
const exists = (p) => { try { fs.accessSync(p); return true; } catch (e) { return false; } };
function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return null; } }

function validate(kind, m, dir) {
  if (!m || typeof m !== 'object') return 'missing or broken ' + (kind === 'themes' ? 'theme.json' : 'plugin.json');
  if (!ID_RE.test(String(m.id || ''))) return 'id must be lowercase letters, numbers and dashes';
  if (!m.name || typeof m.name !== 'string') return 'needs a name';
  if (kind === 'plugins') {
    const main = m.main || 'index.html';
    if (!/^[\w./-]+\.html?$/.test(main) || main.includes('..')) return 'main must be an .html file inside the plugin';
    if (!exists(path.join(dir, main))) return main + ' is missing';
    const bad = (m.permissions || []).filter((p) => !PERMS[p]);
    if (bad.length) return 'unknown permission: ' + bad.join(', ');
  }
  return '';
}
function describe(kind, dir, source) {
  const m = readJson(path.join(dir, kind === 'themes' ? 'theme.json' : 'plugin.json'));
  const err = validate(kind, m, dir);
  const base = { kind, dir, source, folder: path.basename(dir) };
  if (err) return Object.assign(base, { id: path.basename(dir), name: path.basename(dir), error: err });
  const prev = ['preview.png', 'preview.jpg', 'preview.webp'].map((f) => path.join(dir, f)).find(exists);
  const shots = Array.isArray(m.screenshots) ? m.screenshots.filter((s) => typeof s === 'string' && !s.includes('..')).map((s) => path.join(dir, s)).filter(exists).map((p) => pathToFileURL(p).href) : [];
  return Object.assign(base, {
    id: m.id, name: String(m.name).slice(0, 60), version: String(m.version || '1.0.0').slice(0, 20), author: String(m.author || 'Unknown').slice(0, 60), description: String(m.description || '').slice(0, 600),
    preview: prev ? pathToFileURL(prev).href : '', screenshots: shots, manifest: m,
    permissions: kind === 'plugins' ? (m.permissions || []) : [], homepage: typeof m.homepage === 'string' && /^https:\/\//.test(m.homepage) ? m.homepage : ''
  });
}
// Everything Joyryx can find. Your own folder wins over installed, installed wins over built-in.
function list() {
  const out = { themes: {}, plugins: {} };
  for (const [source, root] of [['builtin', roots.builtin], ['installed', roots.installed], ['mine', roots.mine]]) {
    for (const k of KINDS) {
      let ents = []; try { ents = fs.readdirSync(path.join(root, k), { withFileTypes: true }); } catch (e) {}
      for (const e of ents) {
        if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
        const d = describe(k, path.join(root, k, e.name), source);
        out[k][d.id] = d;
      }
    }
  }
  return { themes: Object.values(out.themes), plugins: Object.values(out.plugins), mineDir: roots.mine, perms: PERMS };
}
function find(kind, id) { return list()[kind].find((x) => x.id === id); }

// Theme: colors and CSS. Relative url(...) in theme.css point at files in the theme folder.
function themeData(id) {
  const t = find('themes', id); if (!t || t.error) return null;
  let css = '';
  const cf = t.manifest.css ? path.join(t.dir, String(t.manifest.css)) : path.join(t.dir, 'theme.css');
  if (cf.startsWith(t.dir) && exists(cf)) {
    try { css = fs.readFileSync(cf, 'utf8').slice(0, 300000); } catch (e) {}
    css = css.replace(/url\(\s*(['"]?)(?!data:|https:|file:|#)([^'")]+)\1\s*\)/g, (m0, q, rel) => {
      const p = path.resolve(t.dir, rel); return p.startsWith(t.dir) && exists(p) ? 'url("' + pathToFileURL(p).href + '")' : 'none';
    }).replace(/@import[^;]*;/g, '');
  }
  let bg = null; const b = t.manifest.background;
  if (b && typeof b === 'object') {
    if (b.dynamic) bg = { dyn: String(b.dynamic) };
    else if (b.file && !String(b.file).includes('..') && exists(path.join(t.dir, b.file))) {
      const f = path.join(t.dir, b.file), ext = path.extname(f).slice(1).toLowerCase();
      bg = { file: { kind: ['mp4', 'webm', 'mov', 'm4v'].includes(ext) ? 'video' : ext === 'gif' ? 'gif' : 'image', path: f, url: pathToFileURL(f).href, name: t.name } };
    }
  }
  return { id: t.id, name: t.name, colors: t.manifest.colors || {}, font: t.manifest.font || '', radius: t.manifest.radius, css, bg };
}

// ----- Zip (enough for add-ons: stored or deflate, no zip64) -----
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('broken zip');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lho = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8').replace(/\\/g, '/');
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    if (usize > 60 * 1024 * 1024) throw new Error('a file in the zip is too big');
    const ln = buf.readUInt16LE(lho + 26), lx = buf.readUInt16LE(lho + 28), start = lho + 30 + ln + lx;
    const raw = buf.slice(start, start + csize);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null;
    if (!data) throw new Error('unsupported zip compression');
    files.push({ name, data });
  }
  return files;
}
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function zip(files) {
  const locals = [], centrals = []; let off = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8'), data = zlib.deflateRawSync(f.data), crc = crc32(f.data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(f.data.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(f.data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, name, data); centrals.push(ch, name); off += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

// Installs from zip bytes: finds theme.json or plugin.json (at the top or in one folder), checks it,
// and copies it into Joyryx's add-ons folder. Never writes outside that folder.
function installZip(buf, expect) {
  const files = unzip(buf);
  const man = files.find((f) => /(^|\/)(theme|plugin)\.json$/.test(f.name) && f.name.split('/').length <= 2);
  if (!man) throw new Error('no theme.json or plugin.json in this zip');
  const kind = /theme\.json$/.test(man.name) ? 'themes' : 'plugins';
  const prefix = man.name.includes('/') ? man.name.slice(0, man.name.indexOf('/') + 1) : '';
  let m; try { m = JSON.parse(man.data.toString('utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new Error('the manifest isn\'t valid JSON'); }
  if (!ID_RE.test(String(m.id || ''))) throw new Error('bad add-on id');
  if (expect && (expect.id !== m.id || expect.kind !== kind)) throw new Error('the download doesn\'t match the catalog');
  const tmp = path.join(roots.installed, '.tmp-' + m.id + '-' + Date.now());
  fs.mkdirSync(tmp, { recursive: true });
  try {
    for (const f of files) {
      if (prefix && !f.name.startsWith(prefix)) continue;
      const rel = f.name.slice(prefix.length);
      const dest = path.resolve(tmp, rel);
      if (!dest.startsWith(tmp + path.sep)) throw new Error('unsafe path in zip');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.data);
    }
    const err = validate(kind, readJson(path.join(tmp, kind === 'themes' ? 'theme.json' : 'plugin.json')), tmp);
    if (err) throw new Error(err);
    const final = path.join(roots.installed, kind, m.id);
    fs.rmSync(final, { recursive: true, force: true });
    fs.renameSync(tmp, final);
    return describe(kind, final, 'installed');
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
}
async function installFromUrl(fetcher, item) {
  if (!/^https:\/\//.test(item.download || '')) throw new Error('downloads must use https');
  const r = await fetcher(item.download);
  if (!r.ok) throw new Error('download failed (' + r.status + ')');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 80 * 1024 * 1024) throw new Error('too big');
  if (item.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== String(item.sha256).toLowerCase()) throw new Error('the download didn\'t match its checksum, so Joyryx didn\'t install it');
  return installZip(buf, { id: item.id, kind: item.kind === 'theme' ? 'themes' : 'plugins' });
}
function remove(kind, id) {
  const t = find(kind, id);
  if (!t) return { error: 'not found' };
  if (t.source !== 'installed') return { error: t.source === 'builtin' ? 'Built-in add-ons can be turned off but not removed' : 'This one is in your own add-ons folder. Delete it there.' };
  fs.rmSync(t.dir, { recursive: true, force: true });
  return { ok: true };
}
// Share: zips any add-on into Documents so it can be posted or sent
function exportZip(kind, id) {
  const t = find(kind, id); if (!t || t.error) return { error: 'not found' };
  const files = [];
  const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p, rel + e.name + '/'); else files.push({ name: t.id + '/' + rel + e.name, data: fs.readFileSync(p) }); } };
  walk(t.dir, '');
  const out = path.join(roots.mine, t.id + '-' + (t.version || '1.0.0') + '.zip');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, zip(files));
  return { ok: true, file: out };
}
// Theme maker: saves a theme you made in Joyryx into your own add-ons folder
function saveTheme(t) {
  const id = String(t.id || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-theme';
  if (!ID_RE.test(id)) return { error: 'bad name' };
  const dir = path.join(roots.mine, 'themes', id);
  fs.mkdirSync(dir, { recursive: true });
  const m = { id, name: String(t.name || 'My theme').slice(0, 60), version: '1.0.0', author: String(t.author || 'Me').slice(0, 60), description: 'Made with Joyryx\'s theme maker', colors: t.colors || {}, font: t.font || '', radius: t.radius, css: 'theme.css' };
  if (t.background && t.background.dynamic) m.background = { dynamic: t.background.dynamic };
  if (t.background && t.background.path && exists(t.background.path)) {
    const ext = path.extname(t.background.path).toLowerCase(), name = 'background' + ext;
    try { fs.copyFileSync(t.background.path, path.join(dir, name)); m.background = { file: name }; } catch (e) {}
  }
  fs.writeFileSync(path.join(dir, 'theme.json'), JSON.stringify(m, null, 2));
  fs.writeFileSync(path.join(dir, 'theme.css'), String(t.css || '/* Add your own CSS here. Joyryx reloads it when you press Reload in Add-ons. */\n'));
  return { ok: true, id, dir };
}
// Templates and a guide for makers, written into your add-ons folder in Documents the first time it's opened
function writeStarter(templatesDir) {
  try {
    fs.mkdirSync(path.join(roots.mine, 'themes'), { recursive: true }); fs.mkdirSync(path.join(roots.mine, 'plugins'), { recursive: true });
    const dest = path.join(roots.mine, '_templates');
    const copy = (s, d) => { fs.mkdirSync(d, { recursive: true }); for (const e of fs.readdirSync(s, { withFileTypes: true })) { const a = path.join(s, e.name), b = path.join(d, e.name); if (e.isDirectory()) copy(a, b); else if (!exists(b)) fs.copyFileSync(a, b); } };
    if (exists(templatesDir)) copy(templatesDir, dest);
    const guide = path.join(templatesDir, 'DEVELOPERS.md'), g2 = path.join(roots.mine, 'DEVELOPERS.md');
    if (exists(guide) && !exists(g2)) fs.copyFileSync(guide, g2);
    return { ok: true, dir: roots.mine };
  } catch (e) { return { error: e.message }; }
}

// The rally-plugin:// address: serves only files inside a plugin's own folder, plus the SDK, with a
// strict content policy. "net" permission is the only way a plugin page can reach the internet.
function pluginResponse(urlStr, sdkPath) {
  const u = new URL(urlStr);
  const host = u.hostname;
  const csp = (net) => "default-src 'none'; script-src rally-plugin: 'unsafe-inline'; style-src rally-plugin: 'unsafe-inline'; img-src rally-plugin: https: data: blob:; font-src rally-plugin: data:; media-src rally-plugin: https: blob:; connect-src " + (net ? 'https: wss:' : "'none'") + "; frame-src 'none'; form-action 'none'";
  if (host === 'sdk') return { file: sdkPath, csp: csp(false) };
  const p = find('plugins', host);
  if (!p || p.error) return { status: 404 };
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || (p.manifest.main || 'index.html');
  const f = path.resolve(p.dir, rel);
  if (!f.startsWith(p.dir + path.sep) || !exists(f)) return { status: 404 };
  return { file: f, csp: csp((p.permissions || []).includes('net')) };
}
const MIME = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };

module.exports = { init, list, find, themeData, installZip, installFromUrl, remove, exportZip, saveTheme, writeStarter, pluginResponse, MIME, PERMS, unzip, zip, roots: () => roots };
