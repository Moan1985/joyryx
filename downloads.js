// Download status for Steam games. Steam keeps one small text file per game (appmanifest_<id>.acf) and
// updates it while the game downloads, so Joyryx reads those files every couple of seconds.
const fs = require('fs');
const path = require('path');
const { parseVdf } = require('./library');

const F = { installed: 4, updateRequired: 2, running: 256, paused: 512, started: 1024, downloading: 1048576, staging: 2097152, committing: 4194304, validating: 131072, preallocating: 524288 };

function ci(o, k) { if (!o) return undefined; const kk = Object.keys(o).find((x) => x.toLowerCase() === k.toLowerCase()); return kk ? o[kk] : undefined; }

function libraries(root) {
  const libs = new Set([root]);
  try {
    const v = ci(parseVdf(fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8')), 'libraryfolders') || {};
    for (const k of Object.keys(v)) { const e = v[k]; const p = typeof e === 'object' ? ci(e, 'path') : e; if (p && fs.existsSync(p)) libs.add(path.normalize(p)); }
  } catch (e) {}
  return [...libs];
}

function readAll(root) {
  const out = [];
  for (const lib of libraries(root)) {
    const sa = path.join(lib, 'steamapps');
    let files = [];
    try { files = fs.readdirSync(sa).filter((f) => /^appmanifest_\d+\.acf$/.test(f)); } catch (e) { continue; }
    for (const f of files) {
      let st;
      try { st = ci(parseVdf(fs.readFileSync(path.join(sa, f), 'utf8')), 'AppState'); } catch (e) { continue; }
      if (!st) continue;
      const flags = parseInt(ci(st, 'StateFlags') || '0', 10) || 0;
      const toDl = parseInt(ci(st, 'BytesToDownload') || '0', 10) || 0, dl = parseInt(ci(st, 'BytesDownloaded') || '0', 10) || 0;
      const toSt = parseInt(ci(st, 'BytesToStage') || '0', 10) || 0, sd = parseInt(ci(st, 'BytesStaged') || '0', 10) || 0;
      out.push({ appid: ci(st, 'appid'), name: ci(st, 'name') || 'Steam game', flags, toDl, dl, toSt, sd, size: parseInt(ci(st, 'SizeOnDisk') || '0', 10) || 0 });
    }
  }
  return out;
}

function describe(a) {
  const busy = a.flags !== F.installed && (a.flags & (F.updateRequired | F.running | F.started | F.downloading | F.staging | F.committing | F.preallocating | F.validating | F.paused));
  if (!busy) return null;
  let status = 'Queued';
  if (a.flags & F.paused) status = 'Paused';
  else if (a.flags & F.validating) status = 'Checking files';
  else if (a.flags & F.preallocating) status = 'Making room';
  else if (a.flags & (F.downloading | F.running | F.started)) status = 'Downloading';
  if (a.flags & (F.staging | F.committing)) status = 'Installing';
  const total = a.toDl || a.toSt, done = a.toDl ? a.dl : a.sd;
  return { id: 'steam-' + a.appid, appid: a.appid, launcher: 'steam', name: a.name, status, done, total, pct: total ? Math.min(100, Math.round(done / total * 100)) : 0 };
}

// Calls onChange(list) whenever the downloads change. Finished items stay in the list for this session.
function watch(getRoot, onChange, onFinished) {
  let last = '', active = {}, finished = {};
  const tickFn = () => {
    const root = getRoot();
    if (!root) return;
    const all = readAll(root);
    const now = {};
    for (const a of all) { const d = describe(a); if (d) now[d.id] = d; }
    for (const id of Object.keys(active)) {
      if (!now[id]) { const a = all.find((x) => 'steam-' + x.appid === id); if (a && a.flags === F.installed) { finished[id] = Object.assign({}, active[id], { status: 'Ready to play', pct: 100, done: active[id].total }); if (onFinished) onFinished(finished[id]); } }
    }
    active = now;
    const list = Object.values(now).concat(Object.values(finished).filter((f) => !now[f.id]));
    const sig = JSON.stringify(list);
    if (sig !== last) { last = sig; onChange(list); }
  };
  const t = setInterval(tickFn, 2000);
  setTimeout(tickFn, 500);
  return { stop: () => clearInterval(t), now: () => { last = ''; tickFn(); } };
}

module.exports = { watch };
