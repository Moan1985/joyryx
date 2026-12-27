// Game detail page: store info, achievements, install size and free space, Steam Cloud status,
// and the per-game performance profile Joyryx applies while the game runs.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const online = require('./online');

const cache = {};
async function steamDetails(appid) {
  if (!/^\d+$/.test(String(appid))) return null;
  if (cache[appid]) return cache[appid];
  const r = await online.getJson('https://store.steampowered.com/api/appdetails?l=english&appids=' + appid);
  const d = r.body && r.body[appid] && r.body[appid].success ? r.body[appid].data : null;
  if (!d) return null;
  const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  const out = {
    about: strip(d.short_description),
    genres: (d.genres || []).map((g) => g.description).slice(0, 3),
    modes: (d.categories || []).map((c) => c.description).filter((c) => /single-player|multi-player|co-op|pvp|controller/i.test(c)).slice(0, 4),
    developer: (d.developers || [])[0] || '',
    released: d.release_date && d.release_date.date || '',
    metacritic: d.metacritic && d.metacritic.score || null,
    controller: d.controller_support || '',
    background: d.background_raw || d.background || ''
  };
  cache[appid] = out;
  return out;
}

async function achievements(key, steamId, appid) {
  if (!key) return { error: 'nokey' };
  if (!steamId) return { error: 'nosteam' };
  const base = 'https://api.steampowered.com/';
  const [mine, schema] = await Promise.all([
    online.getJson(base + 'ISteamUserStats/GetPlayerAchievements/v1/?l=english&key=' + encodeURIComponent(key) + '&steamid=' + steamId + '&appid=' + appid),
    online.getJson(base + 'ISteamUserStats/GetSchemaForGame/v2/?l=english&key=' + encodeURIComponent(key) + '&appid=' + appid)
  ]);
  const list = (schema.body && schema.body.game && schema.body.game.availableGameStats && schema.body.game.availableGameStats.achievements) || [];
  if (!list.length) return { error: 'none' };
  const got = {};
  ((mine.body && mine.body.playerstats && mine.body.playerstats.achievements) || []).forEach((a) => { got[a.apiname] = a.achieved ? a.unlocktime * 1000 || 1 : 0; });
  if (mine.status === 403 || (mine.body && mine.body.playerstats && mine.body.playerstats.success === false && !Object.keys(got).length)) return { error: 'private', total: list.length };
  const items = list.map((a) => ({ name: a.displayName, desc: a.description || (a.hidden ? 'Hidden achievement' : ''), icon: got[a.name] ? a.icon : a.icongray, done: !!got[a.name], when: got[a.name] || 0 }));
  items.sort((a, b) => (b.done - a.done) || (b.when - a.when));
  return { items, done: items.filter((i) => i.done).length, total: items.length };
}

function ci(o, k) { if (!o) return undefined; const kk = Object.keys(o).find((x) => x.toLowerCase() === k.toLowerCase()); return kk ? o[kk] : undefined; }

// Folder size, walked in the background and stopped after a few seconds for huge games.
function folderSize(dir, ms) {
  const stop = Date.now() + ms;
  let total = 0, partial = false;
  const stack = [dir];
  while (stack.length) {
    if (Date.now() > stop) { partial = true; break; }
    const d = stack.pop();
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) { try { total += fs.statSync(p).size; } catch (er) {} }
    }
  }
  return { bytes: total, partial };
}

function files(game, steamRoot, steamId, parseVdf) {
  const out = { path: game.installDir || game.file || '', size: 0, sizeNote: '', free: null, drive: '', cloud: null };
  const where = game.launcher === 'emu' ? game.file : game.installDir;
  if (where) {
    out.drive = path.parse(where).root;
    try { const st = fs.statfsSync(out.drive); out.free = st.bavail * st.bsize; out.total = st.blocks * st.bsize; } catch (e) {}
  }
  if (game.launcher === 'steam' && game.installDir) {
    const sa = path.dirname(path.dirname(game.installDir)), id = String(game.id).replace('steam-', '');
    try { const st = ci(parseVdf(fs.readFileSync(path.join(sa, 'appmanifest_' + id + '.acf'), 'utf8')), 'AppState'); out.size = parseInt(ci(st, 'SizeOnDisk') || '0', 10) || 0; out.buildId = ci(st, 'buildid'); out.flags = parseInt(ci(st, 'StateFlags') || '0', 10) || 0; out.needsUpdate = !!(out.flags & 2); out.updated = (parseInt(ci(st, 'LastUpdated') || '0', 10) || 0) * 1000; } catch (e) {}
    if (steamRoot && steamId) {
      const acc = String(BigInt(steamId) - 76561197960265728n);
      const remote = path.join(steamRoot, 'userdata', acc, id, 'remote');
      try {
        const st = fs.statSync(remote); let newest = st.mtimeMs, bytes = 0, count = 0;
        const walk = (d, depth) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); } else { try { const s2 = fs.statSync(p); bytes += s2.size; count++; newest = Math.max(newest, s2.mtimeMs); } catch (er) {} } } };
        walk(remote, 0);
        out.cloud = { has: true, last: newest, bytes, count };
      }
      catch (e) { out.cloud = { has: false }; }
    }
  } else if (game.launcher === 'emu' && game.file) {
    try { out.size = fs.statSync(game.file).size; } catch (e) {}
  } else if (game.installDir) {
    const r = folderSize(game.installDir, 4000); out.size = r.bytes; if (r.partial) out.sizeNote = 'more than';
  }
  return out;
}

// ---------- Performance profiles ----------
const PLANS = { balanced: '381b4222-f694-41f0-9685-ff5bb260df2e', high: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', quiet: 'a1841308-3541-4fab-bc81-f71556f20b4a', ultimate: 'e9a42b02-d5df-448d-aa00-03f14749eb61' };
function run(cmd, args) { return new Promise((resolve) => execFile(cmd, args, { windowsHide: true, timeout: 15000 }, (err, stdout) => resolve({ ok: !err, out: String(stdout || '') }))); }
async function activePlan() { const r = await run('powercfg', ['/getactivescheme']); const m = r.out.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i); return m ? m[0] : null; }
let setPlanImpl = null;
async function setPlan(guid) { if (setPlanImpl) return setPlanImpl(guid); return (await run('powercfg', ['/setactive', guid])).ok; }

let restorePlan = null;
// profile: 'balanced' (no changes), 'quiet' (power saver plan, game at below-normal priority),
// 'high' (high performance plan, or Ultimate if you have it, and the game at high priority)
async function applyProfile(profile, installDir) {
  if (!profile || profile === 'balanced') return { ok: true, note: '' };
  const before = await activePlan();
  let ok = false, note = '';
  if (profile === 'high') { ok = await setPlan(PLANS.ultimate) || await setPlan(PLANS.high); note = ok ? 'High performance power plan on' : 'This PC has no High performance power plan'; }
  if (profile === 'quiet') { ok = await setPlan(PLANS.quiet); note = ok ? 'Power saver plan on' : 'This PC has no Power saver plan'; }
  if (ok && before && !restorePlan) restorePlan = before;
  if (installDir) {
    const pri = profile === 'high' ? 128 : 16384;
    const dir = String(installDir).replace(/'/g, "''");
    const ps = "Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith('" + dir + "', [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Invoke-CimMethod -InputObject $_ -MethodName SetPriority -Arguments @{ Priority = " + pri + " } | Out-Null }";
    run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  }
  return { ok, note };
}
// Game Profiles: what was changed is written to profile-restore.json in JOYRYX's app-data folder, so a crash
// or power cut while a game runs is undone the next time JOYRYX starts (recover()).
let DIR = null, restoreVol = null;
function setDir(d) { DIR = d; }
function persist() {
  if (!DIR) return;
  const f = path.join(DIR, 'profile-restore.json');
  try { if (restorePlan || restoreVol != null) fs.writeFileSync(f, JSON.stringify({ plan: restorePlan, volume: restoreVol, t: Date.now() })); else if (fs.existsSync(f)) fs.rmSync(f, { force: true }); } catch (e) {}
}
const parse = (a) => { if (typeof a === 'string') { try { return JSON.parse(a); } catch (e) { return null; } } return a; };
async function applyVolume(pc, v) {
  if (!pc || v == null || !(v >= 0 && v <= 100)) return { ok: false, note: '' };
  const a = parse(await pc.audio().catch(() => null));
  if (!a || typeof a.volume !== 'number') return { ok: false, note: 'Could not read the current volume, so it was left as it is' };
  if (restoreVol == null) restoreVol = a.volume;
  persist();
  await pc.volume(v).catch(() => {});
  return { ok: true, note: 'Volume set to ' + v + '%' };
}
async function restoreProfile(pc) {
  const notes = [];
  if (restorePlan) { if (await setPlan(restorePlan)) notes.push('power plan put back'); restorePlan = null; }
  if (restoreVol != null && pc) { await pc.volume(restoreVol).catch(() => {}); notes.push('volume put back to ' + restoreVol + '%'); restoreVol = null; }
  persist();
  return notes.join(', ');
}
async function recover(pc) {
  if (!DIR) return '';
  let r = null; try { r = JSON.parse(fs.readFileSync(path.join(DIR, 'profile-restore.json'), 'utf8')); } catch (e) { return ''; }
  restorePlan = r.plan || null; restoreVol = typeof r.volume === 'number' ? r.volume : null;
  return restoreProfile(pc);
}
const _profileState = () => ({ plan: restorePlan, volume: restoreVol });

module.exports = { steamDetails, achievements, files, applyProfile, restoreProfile, applyVolume, setDir, recover, _profileState, _setPlanFn: (f) => { setPlanImpl = f; } };
