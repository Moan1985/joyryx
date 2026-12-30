// Joyryx's built-in browser: real store and sign-in pages shown inside Joyryx, driven by the controller.
// On every controller the buttons go by position, not by the letter printed on them: the left stick moves
// a cursor, the bottom face button clicks (select), the right face button goes back, the right stick scrolls, and an on-screen keyboard (drawn by
// Joyryx's own screen) types into the page. Pages are the stores' own sites: Joyryx never reads passwords
// or payment details. The only thing it reads from a page is an API key on the two key pages below,
// and only to offer to save it.
const { WebContentsView, shell } = require('electron');

const PARTITION = 'persist:joyryx-web'; // keeps store sign-ins between visits, separate from Joyryx itself
const EXTERNAL = /^(steam:|com\.epicgames\.launcher:|goggalaxy:|uplay:|origin2:|battlenet:|xbox:|msxbox:|ms-windows-store:)/i;
const KEY_PAGES = [
  { kind: 'steam', test: /^https:\/\/steamcommunity\.com\/dev\/apikey/i, re: /\b[0-9A-F]{32}\b/ },
  { kind: 'sgdb', test: /^https:\/\/www\.steamgriddb\.com\/profile\/preferences\/api/i, re: /\b[0-9a-f]{32}\b/ }
];

const BTN = { up: 0x1, down: 0x2, left: 0x4, right: 0x8, menu: 0x10, view: 0x20, lb: 0x100, rb: 0x200, guide: 0x400, a: 0x1000, b: 0x2000, x: 0x4000, y: 0x8000 };

let win = null, view = null, send = () => {}, home = '', bounds = null, kbOpen = false, visible = true;
let cur = { x: 300, y: 300 }, pad = { buttons: 0, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 }, prevButtons = 0, tick = null, zoom = 1;
let lastKeyCheck = '', dlHooked = false, blocked = 0;

function isOpen() { return !!(view && !view.webContents.isDestroyed()); }

function state() {
  if (!isOpen()) return { open: false };
  const wc = view.webContents;
  let host = '';
  try { host = new URL(wc.getURL()).host; } catch (e) {}
  return { open: true, url: wc.getURL(), host, title: wc.getTitle(), loading: wc.isLoading(), canBack: wc.navigationHistory.canGoBack(), canForward: wc.navigationHistory.canGoForward(), kb: kbOpen, zoom, src: activeSource(), blocked: !!blocked };
}
const report = () => send('browser:state', state());

const CURSOR_JS = (x, y) => `(() => {
  let c = document.getElementById('__rallyCursor');
  if (!c) {
    c = document.createElement('div'); c.id = '__rallyCursor';
    c.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:26px;margin:-4px 0 0 -4px;' +
      'background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M4 2l16 9-7 2-3 7z%27 fill=%27%235CF2C4%27 stroke=%27%2306100D%27 stroke-width=%271.5%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") no-repeat;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6));transition:none';
    (document.body || document.documentElement).appendChild(c);
  }
  c.style.left = ${x} + 'px'; c.style.top = ${y} + 'px';
})()`;

function drawCursor() {
  if (!isOpen()) return;
  const z = view.webContents.getZoomFactor() || 1;
  view.webContents.executeJavaScriptInIsolatedWorld(1001, [{ code: CURSOR_JS(Math.round(cur.x / z), Math.round(cur.y / z)) }]).catch(() => {});
}

function size() { return bounds ? { w: bounds.width, h: bounds.height } : { w: 1280, h: 720 }; }
function mouse(type, extra) {
  if (!isOpen()) return;
  view.webContents.sendInputEvent(Object.assign({ type, x: Math.round(cur.x), y: Math.round(cur.y) }, extra || {}));
}
function moveBy(dx, dy) {
  const s = size();
  cur.x = Math.max(0, Math.min(s.w - 2, cur.x + dx));
  cur.y = Math.max(0, Math.min(s.h - 2, cur.y + dy));
  mouse('mouseMove');
  drawCursor();
}

async function checkForKey() {
  if (!isOpen()) return;
  const url = view.webContents.getURL();
  const page = KEY_PAGES.find((k) => k.test.test(url));
  if (!page) return;
  let text = '';
  try {
    text = await view.webContents.executeJavaScriptInIsolatedWorld(1002, [{ code: '(document.body ? document.body.innerText : "") + "\\n" + Array.from(document.querySelectorAll("input")).map(i => i.value).join("\\n")' }]);
  } catch (e) { return; }
  const m = String(text || '').match(page.re);
  if (m && m[0] !== lastKeyCheck) { lastKeyCheck = m[0]; send('browser:key', { kind: page.kind, key: m[0] }); }
}

function attach() {
  win.contentView.addChildView(view);
  clearInterval(tick);
  tick = setInterval(step, 16);
  finishOpen();
}
let pendingUrl = '';
function finishOpen() {
  view.setVisible(true);
  if (bounds) view.setBounds(bounds);
  view.webContents.loadURL(pendingUrl);
  cur = { x: Math.round(size().w / 2), y: Math.round(size().h / 3) };
  prevButtons = pad.buttons; // a button still held from opening the page doesn't count as a click
  report();
}
function open(window, url, onSend) {
  pendingUrl = url; blocked = 0;
  win = window; send = onSend; home = url; kbOpen = false; visible = true; lastKeyCheck = '';
  if (!isOpen()) {
    view = new WebContentsView({ webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true } });
    view.setBackgroundColor('#06080C');
    const wc = view.webContents;
    // Plain Chrome user agent, so store sign-in pages treat Joyryx like a normal browser.
    wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|rally-prototype|joyryx)\/\S+/g, ''));
    wc.setWindowOpenHandler(({ url: u }) => {
      if (/^https?:/i.test(u)) wc.loadURL(u);
      else if (EXTERNAL.test(u)) shell.openExternal(u);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e, u) => { if (!/^https?:/i.test(u)) { e.preventDefault(); if (EXTERNAL.test(u)) { shell.openExternal(u); send('browser:external', u); } } });
    wc.on('did-start-loading', report);
    wc.on('did-stop-loading', () => { report(); drawCursor(); checkForKey(); });
    wc.on('did-navigate', (_e, u, code) => { blocked = code === 403 || code === 429 || code === 503 ? code : 0; report(); });
    wc.on('did-navigate-in-page', () => { report(); setTimeout(checkForKey, 800); });
    wc.on('page-title-updated', (_e, t) => { if (/^(just a moment|attention required|access denied|verify you are human|security check)/i.test(String(t || ''))) blocked = blocked || 1; report(); });
    wc.on('dom-ready', drawCursor);
    // Files a store page downloads (for example an installer) go to the Downloads folder; Joyryx tells you where.
    if (!dlHooked) dlHooked = true; else return attach();
    wc.session.on('will-download', (_e, item) => {
      item.once('done', (_ev, st) => send('browser:download', { name: item.getFilename(), state: st, path: item.getSavePath() }));
      send('browser:download', { name: item.getFilename(), state: 'started' });
    });
    return attach();
  }
  finishOpen();
}

function close() {
  clearInterval(tick); tick = null;
  if (isOpen()) {
    try { win.contentView.removeChildView(view); } catch (e) {}
    try { view.webContents.close(); } catch (e) {}
  }
  view = null; kbOpen = false;
  if (win && !win.isDestroyed()) win.webContents.focus();
  send('browser:state', { open: false });
}

function setBounds(b) {
  bounds = { x: Math.round(b.x), y: Math.round(b.y), width: Math.max(50, Math.round(b.width)), height: Math.max(50, Math.round(b.height)) };
  if (isOpen()) { view.setBounds(bounds); moveBy(0, 0); }
}
function setVisible(v) { visible = !!v; if (isOpen()) view.setVisible(visible); if (!visible && win && !win.isDestroyed()) win.webContents.focus(); }
function setKeyboard(v) { kbOpen = !!v; report(); }

function type(text) {
  if (!isOpen()) return;
  const wc = view.webContents;
  wc.focus();
  for (const ch of String(text)) wc.sendInputEvent({ type: 'char', keyCode: ch });
}
function key(name) {
  if (!isOpen()) return;
  const wc = view.webContents;
  wc.focus();
  wc.sendInputEvent({ type: 'keyDown', keyCode: name });
  if (name === 'Enter') wc.sendInputEvent({ type: 'char', keyCode: '\r' });
  wc.sendInputEvent({ type: 'keyUp', keyCode: name });
}
function nav(what) {
  if (!isOpen()) return;
  const wc = view.webContents, h = wc.navigationHistory;
  if (what === 'back') { if (h.canGoBack()) h.goBack(); else return 'none'; }
  if (what === 'forward' && h.canGoForward()) h.goForward();
  if (what === 'reload') wc.reload();
  if (what === 'external') { const u = wc.getURL(); if (/^https:\/\//i.test(u)) { shell.openExternal(u); send('browser:external', 'web:' + u); } return; }
  if (what === 'home') wc.loadURL(home);
  if (what === 'zoomIn' || what === 'zoomOut') { zoom = Math.max(0.6, Math.min(2.2, Math.round((zoom + (what === 'zoomIn' ? 0.1 : -0.1)) * 10) / 10)); wc.setZoomFactor(zoom); drawCursor(); }
  report();
}

// Controller state comes from Joyryx's XInput helper (Xbox controllers), or from Joyryx's own screen for other
// controllers. Buttons are XInput bits; sticks run -32..32 with up positive.
// Once an Xbox (XInput) controller has been seen, the helper is the only source, so presses are never counted twice.
let xinputSeen = false;
function feed(p, from) {
  if (from === 'xinput') { if (!xinputSeen) { xinputSeen = true; if (isOpen()) report(); } }
  else if (xinputSeen) return;
  pad = Object.assign({}, pad, p);
}
function activeSource() { return xinputSeen ? 'xinput' : 'screen'; }

let repT = {}, scrollAcc = 0;
function step() {
  if (!isOpen() || !visible) return;
  const b = pad.buttons, now = Date.now();
  const pressed = (bit) => (b & bit) && !(prevButtons & bit);
  const released = (bit) => !(b & bit) && (prevButtons & bit);
  const held = (bit, name) => { if (!(b & bit)) { repT[name] = 0; return false; } if (!repT[name]) { repT[name] = now + 380; return true; } if (now >= repT[name]) { repT[name] = now + 90; return true; } return false; };

  // Home held: it's the start of Home + the bottom button (the overlay), so nothing on the page reacts
  if (b & BTN.guide) { prevButtons = b; return; }
  if (kbOpen) {
    // the on-screen keyboard (in Joyryx's screen) handles buttons; only pass presses through when they come from the Xbox helper
    if (activeSource() === 'xinput') {
      ['up', 'down', 'left', 'right'].forEach((n) => { if (held(BTN[n], n)) send('browser:pad', n); });
      ['a', 'b', 'x', 'y', 'lb', 'rb', 'menu', 'view'].forEach((n) => { if (pressed(BTN[n])) send('browser:pad', n); });
    }
    prevButtons = b;
    return;
  }
  // cursor: left stick with a dead zone and acceleration, D-pad for small steps
  const dz = 5, lx = Math.abs(pad.lx) > dz ? pad.lx : 0, ly = Math.abs(pad.ly) > dz ? pad.ly : 0;
  if (lx || ly) {
    const sp = (v) => Math.sign(v) * Math.pow((Math.abs(v) - dz) / (32 - dz), 2) * 22;
    moveBy(sp(lx), -sp(ly));
  }
  if (held(BTN.left, 'l')) moveBy(-12, 0); if (held(BTN.right, 'r')) moveBy(12, 0);
  if (held(BTN.up, 'u')) moveBy(0, -12); if (held(BTN.down, 'd')) moveBy(0, 12);
  // scrolling: right stick
  const ry = Math.abs(pad.ry) > dz ? pad.ry : 0, rx = Math.abs(pad.rx) > dz ? pad.rx : 0;
  if (ry || rx) mouse('mouseWheel', { deltaX: -rx * 1.6, deltaY: ry * 1.6, canScroll: true });
  // A clicks (press and release, so dragging works too)
  if (pressed(BTN.a)) mouse('mouseDown', { button: 'left', clickCount: 1 });
  if (released(BTN.a)) mouse('mouseUp', { button: 'left', clickCount: 1 });
  if (pressed(BTN.lb)) nav('back');
  if (pressed(BTN.rb)) nav('forward');
  if (pad.lt > 200 && !(pad._lt)) nav('zoomOut');
  if (pad.rt > 200 && !(pad._rt)) nav('zoomIn');
  pad._lt = pad.lt > 200; pad._rt = pad.rt > 200;
  if (pressed(BTN.x)) { kbOpen = true; report(); send('browser:pad', 'kbOpen'); }
  if (pressed(BTN.y)) nav('reload');
  if (pressed(BTN.b)) { if (nav('back') === 'none') send('browser:pad', 'close'); }
  if (pressed(BTN.view)) nav('external');
  if (pressed(BTN.menu)) send('browser:pad', 'close');
  prevButtons = b;
}

// Phone remote touchpad
function pointer(dx, dy) { if (isOpen()) moveBy(dx, dy); }
function clickNow(btn) { const b = btn === 'right' ? 'right' : 'left'; mouse('mouseDown', { button: b, clickCount: 1 }); mouse('mouseUp', { button: b, clickCount: 1 }); }
function wheel(n) { mouse('mouseWheel', { deltaX: 0, deltaY: n > 0 ? -120 : 120 }); }
module.exports = { open, close, setBounds, setVisible, setKeyboard, type, key, nav, feed, state, isOpen, BTN, pointer, clickNow, wheel };
