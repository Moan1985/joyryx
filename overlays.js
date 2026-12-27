// FPS counter and frame cap while a game runs, through RivaTuner Statistics Server (RTSS, free).
// Joyryx changes RTSS's Global profile when the game starts and puts it back when the game closes.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { shell } = require('electron');

function reg(key, name) {
  return new Promise((resolve) => execFile('reg', ['query', key, '/v', name], { windowsHide: true }, (err, out) => {
    const m = !err && String(out).match(new RegExp(name + '\\s+REG_\\w+\\s+(.+)'));
    resolve(m ? m[1].trim() : null);
  }));
}
async function find() {
  const cands = [];
  for (const k of ['HKLM\\SOFTWARE\\WOW6432Node\\Unwinder\\RTSS', 'HKLM\\SOFTWARE\\Unwinder\\RTSS']) { const v = await reg(k, 'InstallDir'); if (v) cands.push(v); }
  cands.push(path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'RivaTuner Statistics Server'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'RivaTuner Statistics Server'));
  for (const d of cands) if (fs.existsSync(path.join(d, 'RTSS.exe'))) return { dir: d, exe: path.join(d, 'RTSS.exe'), global: path.join(d, 'Profiles', 'Global') };
  return null;
}
function setIni(text, section, key, value) {
  const lines = text.split(/\r?\n/);
  let s = lines.findIndex((l) => l.trim().toLowerCase() === '[' + section.toLowerCase() + ']');
  if (s < 0) { lines.push('[' + section + ']', key + '=' + value); return lines.join('\r\n'); }
  let e = s + 1;
  while (e < lines.length && !/^\s*\[/.test(lines[e])) e++;
  const i = lines.slice(s + 1, e).findIndex((l) => l.split('=')[0].trim().toLowerCase() === key.toLowerCase());
  if (i >= 0) lines[s + 1 + i] = key + '=' + value; else lines.splice(e, 0, key + '=' + value);
  return lines.join('\r\n');
}
function running() {
  return new Promise((resolve) => execFile('tasklist', ['/FI', 'IMAGENAME eq RTSS.exe', '/NH'], { windowsHide: true }, (err, out) => resolve(!err && /RTSS\.exe/i.test(String(out)))));
}

let backup = null;
async function apply(opts) {
  if (!opts || (!opts.fps && !opts.cap)) return { ok: true };
  const r = await find();
  if (!r) return { ok: false, note: 'FPS counter and frame cap need RivaTuner Statistics Server (free). Install it from the game\'s Performance tab.' };
  try {
    const text = fs.existsSync(r.global) ? fs.readFileSync(r.global, 'latin1') : '';
    if (backup == null) backup = { file: r.global, text };
    let t = text;
    t = setIni(t, 'OSD', 'EnableOSD', opts.fps ? '1' : '0');
    t = setIni(t, 'Framerate', 'Limit', String(opts.cap || 0));
    fs.writeFileSync(r.global, t, 'latin1');
  } catch (e) { return { ok: false, note: 'Joyryx couldn\'t change RivaTuner\'s settings (its folder may need admin rights).' }; }
  if (!(await running())) shell.openPath(r.exe); // RTSS reads its profiles when it starts
  return { ok: true, note: [opts.fps ? 'FPS counter on' : '', opts.cap ? 'frame cap ' + opts.cap + ' FPS' : ''].filter(Boolean).join(' · ') + ' (RivaTuner)' };
}
async function restore() {
  if (!backup) return;
  try { fs.writeFileSync(backup.file, backup.text, 'latin1'); } catch (e) {}
  backup = null;
}
async function status() { const r = await find(); return { installed: !!r, running: r ? await running() : false }; }

module.exports = { apply, restore, status };
