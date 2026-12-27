// Controller mouse and keyboard: use any Windows app with the controller, such as a launcher's sign-in
// window, Discord, or a Windows box. Joyryx steps aside and the controller drives the real mouse.
//   Left stick: move the pointer (hold LT for fine moves)    Right stick: scroll
//   A: click (hold to drag)   B: right-click   X: Enter   Y: on-screen keyboard
//   D-pad: arrow keys   LB: switch apps (Alt+Tab)   RB: Tab   View: Esc   Menu: Start menu
//   Home / Guide: back to Joyryx
// The keyboard floats on top without taking focus, so letters go into the app you're using.
const { BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');

const XB = { a: 0x1000, b: 0x2000, x: 0x4000, y: 0x8000, lb: 0x0100, rb: 0x0200, view: 0x0020, menu: 0x0010, up: 0x1, down: 0x2, left: 0x4, right: 0x8 };
let pc = null, on = false, timer = null, kb = null, kbShown = false, hintT = null;
let jmap = { a: 0, b: 1, x: 3, y: 4, lb: 6, rb: 7, view: 10, menu: 11 };
const pads = {}, joys = {}, prev = {}, rep = {};
let held = false, acc = { x: 0, y: 0 }, scrollAcc = 0, lastSrc = null;

function init(pcctl) {
  pc = pcctl;
  ipcMain.on('kb:out', (_e, d) => {
    if (!d || !on) return;
    if (d.type === 'text' && typeof d.s === 'string') pc.type(d.s.slice(0, 200));
    if (d.type === 'key' && typeof d.k === 'string') pc.key(d.k);
    if (d.type === 'close') showKb(false);
  });
}
function feedPad(p) { pads[p.pad] = p; }
function feedJoy(j) { if (j.buttons < 0) delete joys[j.joy]; else joys[j.joy] = j; }

function ensureKb() {
  if (kb && !kb.isDestroyed()) return kb;
  kb = new BrowserWindow({
    width: 1180, height: 410, frame: false, transparent: true, resizable: false, focusable: false, alwaysOnTop: true, skipTaskbar: true, show: false, hasShadow: false,
    webPreferences: { preload: path.join(__dirname, 'kbpreload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  kb.setAlwaysOnTop(true, 'screen-saver');
  kb.setIgnoreMouseEvents(false);
  kb.loadFile(path.join(__dirname, 'ui', 'kb.html'));
  return kb;
}
function place(w, h) {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  kb.setBounds({ x: Math.round(d.x + (d.width - w) / 2), y: Math.round(d.y + d.height - h - 24), width: w, height: h });
}
function showKb(show) {
  ensureKb();
  kbShown = show;
  clearTimeout(hintT);
  if (show) { place(1180, 410); kb.webContents.send('kb', { mode: 'kb' }); kb.showInactive(); }
  else kb.hide();
}
function hint() {
  ensureKb();
  place(1120, 96);
  const go = () => { kb.webContents.send('kb', { mode: 'hint' }); kb.showInactive(); };
  if (kb.webContents.isLoading()) kb.webContents.once('did-finish-load', go); else go();
  clearTimeout(hintT);
  hintT = setTimeout(() => { if (!kbShown && kb && !kb.isDestroyed()) kb.hide(); }, 7000);
}

function start(opts) {
  if (opts && opts.map) jmap = Object.assign(jmap, opts.map);
  on = true; held = false; acc = { x: 0, y: 0 };
  Object.keys(prev).forEach((k) => (prev[k] = true)); // ignore buttons still held from the press that started this
  clearInterval(timer); timer = setInterval(tick, 16);
  hint();
}
function stop() {
  if (!on) return;
  on = false; clearInterval(timer); timer = null;
  if (held) { pc.mouseButton('left', false); held = false; }
  kbShown = false; if (kb && !kb.isDestroyed()) kb.hide();
}

// One snapshot of the controller: sticks -1..1 (y down positive), buttons by name
function read() {
  const xp = Object.values(pads).find((p) => p && p.connected && (p.buttons || Math.abs(p.lx) > 4 || Math.abs(p.ly) > 4 || Math.abs(p.rx) > 4 || Math.abs(p.ry) > 4)) || (lastSrc === 'x' ? Object.values(pads).find((p) => p && p.connected) : null);
  if (xp) {
    lastSrc = 'x';
    const b = {}; Object.keys(XB).forEach((k) => (b[k] = (xp.buttons & XB[k]) !== 0));
    return { lx: xp.lx / 32, ly: -xp.ly / 32, rx: xp.rx / 32, ry: -xp.ry / 32, slow: xp.lt > 80, b };
  }
  const j = Object.values(joys).find((x) => x && x.axes);
  if (!j) return null;
  lastSrc = 'j';
  const ax = (v) => (v - 15.5) / 15.5, bit = (i) => i != null && i < 32 && (j.buttons & (2 ** i)) !== 0;
  const b = {}; ['a', 'b', 'x', 'y', 'lb', 'rb', 'view', 'menu'].forEach((k) => (b[k] = bit(jmap[k])));
  const pov = j.pov; const has = pov !== 65535 && pov <= 36000;
  b.up = has && (pov >= 31500 || pov <= 4500); b.right = has && pov >= 4500 && pov <= 13500; b.down = has && pov >= 13500 && pov <= 22500; b.left = has && pov >= 22500 && pov <= 31500;
  // 8BitDo and most DirectInput pads: left stick on X/Y, right stick on Z/R
  return { lx: ax(j.axes[0]), ly: ax(j.axes[1]), rx: ax(j.axes[2]), ry: ax(j.axes[3]), slow: false, b };
}
const edge = (b, k) => { const was = prev[k]; prev[k] = !!b[k]; return b[k] && !was; };
function repeat(b, k, now) {
  if (!b[k]) { delete rep[k]; return false; }
  if (!rep[k]) { rep[k] = now + 380; return true; }
  if (now >= rep[k]) { rep[k] = now + 90; return true; }
  return false;
}

function tick() {
  if (!on || !pc) return;
  const s = read(); if (!s) return;
  const b = s.b, now = Date.now();
  if (kbShown) {
    const send = (d) => kb && !kb.isDestroyed() && kb.webContents.send('kb', d);
    const st = { up: b.up || s.ly < -0.6, down: b.down || s.ly > 0.6, left: b.left || s.lx < -0.6, right: b.right || s.lx > 0.6 };
    ['up', 'down', 'left', 'right'].forEach((d) => { if (repeat(st, 'k' + d, now)) send({ nav: d }); });
    if (edge(b, 'a')) send({ press: true });
    if (edge(b, 'b')) send({ key: 'back' });
    if (edge(b, 'x')) send({ key: 'space' });
    if (edge(b, 'y')) showKb(false);
    if (edge(b, 'lb')) send({ shift: true });
    if (edge(b, 'rb')) send({ sym: true });
    if (edge(b, 'menu')) send({ key: 'enter' });
    if (edge(b, 'view')) showKb(false);
    ['up', 'down', 'left', 'right'].forEach((d) => (prev[d] = !!b[d]));
    return;
  }
  // pointer
  const curve = (v) => { const a = Math.abs(v); if (a < 0.18) return 0; const t = (a - 0.18) / 0.82; return Math.sign(v) * (t * t * 26 + t * 3); };
  const k = s.slow ? 0.3 : 1;
  acc.x += curve(s.lx) * k; acc.y += curve(s.ly) * k;
  const mx = Math.trunc(acc.x), my = Math.trunc(acc.y);
  if (mx || my) { pc.move(mx, my); acc.x -= mx; acc.y -= my; }
  if (Math.abs(s.ry) > 0.25) { scrollAcc += -s.ry * 18; if (Math.abs(scrollAcc) >= 120) { pc.scroll(Math.sign(scrollAcc) * 120); scrollAcc = 0; } } else scrollAcc = 0;
  { const was = prev.a; prev.a = !!b.a;
    if (b.a && !was) { pc.mouseButton('left', true); held = true; }
    else if (!b.a && was && held) { pc.mouseButton('left', false); held = false; } }
  if (edge(b, 'b')) pc.click('right');
  if (edge(b, 'x')) pc.key('enter');
  if (edge(b, 'y')) showKb(true);
  if (edge(b, 'lb')) pc.key('alttab');
  if (edge(b, 'rb')) pc.key('tab');
  if (edge(b, 'view')) pc.key('esc');
  if (edge(b, 'menu')) pc.key('win');
  ['up', 'down', 'left', 'right'].forEach((d) => { if (repeat(b, d, now)) pc.key(d); prev[d] = !!b[d]; });
}

module.exports = { init, start, stop, feedPad, feedJoy, isOn: () => on, showKb };
