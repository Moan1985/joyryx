// Starts games through their launcher, notices when the game process appears, and ends it on request.
const { execFile, spawn } = require('child_process');
const { shell } = require('electron');
const path = require('path');

const watching = new Map(); // game id -> { timer, pids, started, installDir }

function listProcs() {
  return new Promise((resolve) => {
    const cmd = 'Get-CimInstance Win32_Process | Select-Object ProcessId,ExecutablePath | ConvertTo-Json -Compress';
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve([]);
      try { const j = JSON.parse(out); resolve(Array.isArray(j) ? j : [j]); } catch (e) { resolve([]); }
    });
  });
}

function norm(p) { return p ? path.normalize(p).toLowerCase().replace(/[\\/]+$/, '') + path.sep : ''; }

async function pidsUnder(dir) {
  const d = norm(dir);
  if (!d || d.length < 8) return [];
  const procs = await listProcs();
  return procs.filter((p) => p && p.ExecutablePath && path.normalize(p.ExecutablePath).toLowerCase().startsWith(d)).map((p) => p.ProcessId);
}

function launch(game, onState) {
  stopWatch(game.id);
  try {
    if (game.launch.type === 'uri') shell.openExternal(game.launch.uri);
    else spawn(game.launch.exe, game.launch.args || [], { cwd: game.launch.cwd, detached: true, stdio: 'ignore', windowsHide: false }).unref();
  } catch (e) {
    onState({ id: game.id, state: 'error', message: String(e.message || e) });
    return;
  }
  const w = { pids: [], started: false, since: Date.now(), installDir: game.installDir, busy: false };
  watching.set(game.id, w);
  const tick = async () => {
    if (w.busy) return;
    w.busy = true;
    const pids = await pidsUnder(w.installDir);
    w.busy = false;
    if (!watching.has(game.id)) return;
    if (!w.started && pids.length) { w.started = true; w.pids = pids; onState({ id: game.id, state: 'running', pids }); }
    else if (w.started && pids.length) { w.pids = pids; }
    else if (w.started && !pids.length) { stopWatch(game.id); onState({ id: game.id, state: 'ended' }); }
    else if (!w.started && Date.now() - w.since > 180000) { stopWatch(game.id); onState({ id: game.id, state: 'timeout' }); }
  };
  w.timer = setInterval(tick, 3000);
  setTimeout(tick, 1500);
}

function stopWatch(id) {
  const w = watching.get(id);
  if (w) clearInterval(w.timer);
  watching.delete(id);
}

function taskkill(pid, force) {
  return new Promise((resolve) => {
    const args = ['/PID', String(pid), '/T'];
    if (force) args.push('/F');
    execFile('taskkill', args, { windowsHide: true }, () => resolve());
  });
}

// Ask nicely first (like closing the window), then force anything still running after 8 seconds.
async function end(id) {
  const w = watching.get(id);
  if (!w) return { ok: false };
  const pids = await pidsUnder(w.installDir);
  for (const p of pids) await taskkill(p, false);
  setTimeout(async () => {
    const left = await pidsUnder(w.installDir);
    for (const p of left) await taskkill(p, true);
  }, 8000);
  return { ok: true };
}

function stopAll() { for (const id of [...watching.keys()]) stopWatch(id); }

module.exports = { launch, end, stopAll };
