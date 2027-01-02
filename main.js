const { app, BrowserWindow, ipcMain, screen, shell, dialog, desktopCapturer, globalShortcut, powerMonitor, session, protocol, net } = require('electron');
const fs = require('fs');
const path = require('path');
// JOYRYX's app-data folder moves from %APPDATA%\rally-prototype to %APPDATA%\JOYRYX before anything uses it
require('./brand').moveUserData(app);
const library = require('./library');
const processes = require('./processes');
const tweaks = require('./tweaks');
const system = require('./system');
const online = require('./online');
const browser = require('./browser');
const downloads = require('./downloads');
const emulators = require('./emulators');
const detail = require('./gamedetail');
const overlays = require('./overlays');
const files = require('./files');
const pcctl = require('./pcctl');
const remote = require('./remote');
const emuextra = require('./emuextra');
const launchers = require('./launchers');
const deskmode = require('./deskmode');
const discordMod = require('./discord');
const addons = require('./addons');
const brand = require('./brand');
const retro = require('./retro');
const pcsx2 = require('./pcsx2');
const emuhome = require('./emuhome');
const storefront = require('./storefront');
const scraper = require('./scraper');
const consoleart = require('./consoleart');
const svc = require('./integrations');
// Plugins load from rally-plugin://<id>/ in a sandbox; the scheme must be registered before Joyryx starts.
protocol.registerSchemesAsPrivileged([{ scheme: 'rally-plugin', privileges: { standard: true, secure: true, supportFetchAPI: true } }, require('./retro').registerPrivileges()]);

if (!app.requestSingleInstanceLock()) { app.quit(); }

// ---------- settings (kept in Joyryx's own app-data folder; config.json values are used as defaults) ----------
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
let settings = {};
function loadSettings() {
  let base = {};
  try { base = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')); } catch (e) {}
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')); } catch (e) {}
  const fixed = brand.fixPaths(saved), pathsMoved = JSON.stringify(fixed) !== JSON.stringify(saved); // folders renamed from Rally to JOYRYX
  saved = fixed;
  settings = Object.assign({ display: null, windowed: false, steamGridDbKey: '', steamApiKey: '', artOverrides: {}, uiZoom: 1, consoleOnTop: false, emuFolders: [], retroarchPath: '', bigPictureInstall: true, overlayCombo: null }, base, saved);
  if (base.steamGridDbKey && !saved.steamGridDbKey) settings.steamGridDbKey = base.steamGridDbKey;
  if (pathsMoved) saveSettings();
}
function saveSettings() { try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2)); } catch (e) {} }

let win = null, hud = null, guideOk = false, steamRoot = null, lastLibrary = null, stopGuide = null, prevSleep = -1;
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };

function displayToUse() {
  const all = screen.getAllDisplays();
  if (Number.isInteger(settings.display) && all[settings.display]) return all[settings.display];
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

function createWindow() {
  const d = displayToUse();
  win = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    backgroundColor: '#100B10', autoHideMenuBar: true, show: false, title: brand.NAME, icon: brand.ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => { win.show(); if (!settings.windowed) win.setFullScreen(true); win.webContents.setZoomFactor(settings.uiZoom || 1); win.focus(); });
  win.on('focus', () => { send('focus', true); if (deskmode.isOn()) { deskmode.stop(); send('desk', false); } });
  win.on('blur', () => send('focus', false));
}

function bringBack() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  if (!settings.windowed && !win.isFullScreen()) win.setFullScreen(true);
  win.setAlwaysOnTop(true); win.focus(); setTimeout(() => { if (win && !settings.consoleOnTop) win.setAlwaysOnTop(false); }, 400);
}

// ---------- Joyryx over a running game ----------
// Remembers the game's window, opens Joyryx on the same screen, on top, with the controller going to Joyryx;
// going back hands focus (and the controller) straight back to the game.
let winh = null, gameWin = null, overlayOn = false;
function myHwnd() { try { const b = win.getNativeWindowHandle(); return String(b.length >= 8 ? b.readBigUInt64LE(0) : b.readUInt32LE(0)); } catch (e) { return null; } }
async function overlayUp() {
  if (!win || !winh) { bringBack(); return; }
  const fg = await winh.foreground();
  const mine = myHwnd();
  if (fg && fg.hwnd !== mine && fg.w > 0 && fg.h > 0) {
    gameWin = fg;
    // the game's screen (Windows reports real pixels; Electron works in scaled ones)
    const centre = screen.screenToDipPoint ? screen.screenToDipPoint({ x: fg.x + fg.w / 2, y: fg.y + fg.h / 2 }) : { x: fg.x + fg.w / 2, y: fg.y + fg.h / 2 };
    const target = screen.getDisplayNearestPoint({ x: Math.round(centre.x), y: Math.round(centre.y) });
    const cur = screen.getDisplayMatching(win.getBounds());
    if (target && cur && target.id !== cur.id) {
      if (win.isMinimized()) win.restore();
      if (win.isFullScreen()) await new Promise((r) => { win.once('leave-full-screen', r); win.setFullScreen(false); setTimeout(r, 900); });
      win.setBounds(target.bounds);
    }
  }
  overlayOn = true;
  if (win.isMinimized()) win.restore();
  win.show();
  if (!settings.windowed && !win.isFullScreen()) win.setFullScreen(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.focus();
  const r = await winh.focus(mine);
  if (r !== 'ok') setTimeout(() => winh.focus(mine), 250);
  win.webContents.focus();
}
async function backToGame() {
  overlayOn = false;
  if (!win) return;
  win.setAlwaysOnTop(false);
  win.minimize();
  if (gameWin && winh) { const r = await winh.focus(gameWin.hwnd); if (r === 'gone') gameWin = null; }
}

function moveToDisplay(target) {
  if (!win || !target) return;
  const wasFull = win.isFullScreen();
  const go = () => { win.setBounds(target.bounds); if (wasFull) win.setFullScreen(true); };
  if (wasFull) { win.once('leave-full-screen', go); win.setFullScreen(false); } else go();
}

// ---------- HUD (small always-on-top stats window over your game) ----------
let hudInfo = null, hudTimer = null;
function setHud(on, info) {
  hudInfo = on ? info : null;
  if (!on) { if (hud && !hud.isDestroyed()) hud.hide(); clearInterval(hudTimer); hudTimer = null; return; }
  const d = win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  if (!hud || hud.isDestroyed()) {
    hud = new BrowserWindow({ width: 300, height: 120, x: d.bounds.x + d.bounds.width - 330, y: d.bounds.y + 30, frame: false, transparent: true, resizable: false,
      skipTaskbar: true, focusable: false, alwaysOnTop: true, show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
    hud.setIgnoreMouseEvents(true);
    hud.setAlwaysOnTop(true, 'screen-saver');
    hud.loadFile(path.join(__dirname, 'ui', 'hud.html'));
  } else hud.setBounds({ x: d.bounds.x + d.bounds.width - 330, y: d.bounds.y + 30, width: 300, height: 120 });
  hud.showInactive();
  clearInterval(hudTimer);
  hudTimer = setInterval(() => { if (hud && !hud.isDestroyed()) hud.webContents.send('hud', Object.assign({}, system.stats(), hudInfo)); }, 1500);
}

// ---------- IPC ----------
ipcMain.handle('lib:get', async () => {
  lastLibrary = await library.scanAll(settings, path.join(app.getPath('userData'), 'art-cache.json'));
  steamRoot = lastLibrary.steamRoot;
  return lastLibrary;
});
// Per-game launch arguments and performance profile (from the game's detail page)
function withArgs(game) {
  const g = Object.assign({}, game, { launch: Object.assign({}, game.launch) });
  const args = String((game.rally && game.rally.args) || '').trim();
  if (args) {
    if (g.launcher === 'steam') g.launch.uri = 'steam://run/' + String(g.id).replace('steam-', '') + '//' + encodeURIComponent(args) + '/';
    else if (g.launch.type === 'exe') g.launch.args = (g.launch.args || []).concat(args.match(/"[^"]*"|\S+/g).map((a) => a.replace(/^"|"$/g, '')));
  }
  return g;
}
let boostClosed = [];
async function preBoost() {
  const b = settings.boost || {};
  if (!b.on || !Array.isArray(b.apps) || !b.apps.length) return;
  const r = await pcctl.killNames(b.apps).catch(() => null);
  boostClosed = (r && r.closed) || [];
  if (boostClosed.length) send('toast', 'Pre-game boost closed ' + boostClosed.length + ' app' + (boostClosed.length === 1 ? '' : 's') + '. They come back when you quit.');
}
function postBoost() {
  const list = boostClosed; boostClosed = [];
  list.forEach((exe) => { try { require('child_process').spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) }).unref(); } catch (e) {} });
}
async function runGame(game) {
  const profile = game.rally && game.rally.profile;
  await preBoost();
  const started = Date.now();
  processes.launch(game, (s) => {
    if (s.state === 'running') discord.setPresence({ title: game.title, via: { steam: 'Steam', epic: 'Epic', gog: 'GOG', ubi: 'Ubisoft', ea: 'EA app', bnet: 'Battle.net', xbox: 'Xbox', emu: 'RetroArch' }[game.launcher] || '', start: started });
    if (s.state === 'running') hub.sesStart(game);
    if (s.state === 'ended' || s.state === 'timeout') { discord.setPresence(null); postBoost(); const ses = hub.sesEnd(game.id); if (ses) send('session:ended', ses); }
    if (s.state === 'running' && profile && profile !== 'balanced') detail.applyProfile(profile, game.installDir).then((r) => { if (r.note) { send('toast', r.note); send('profile:log', { title: game.title, note: r.note, t: Date.now() }); } });
    if (s.state === 'running' && game.rally && game.rally.volume != null) detail.applyVolume(pcctl, game.rally.volume).then((r) => { if (r.note) send('profile:log', { title: game.title, note: r.note, t: Date.now() }); });
    if (s.state === 'timeout') detail.restoreProfile(pcctl).then((n) => { if (n) send('profile:log', { title: game.title, note: 'did not start: ' + n, t: Date.now() }); });
    if (s.state === 'running' && game.rally && (game.rally.fps || game.rally.cap)) overlays.apply({ fps: game.rally.fps, cap: game.rally.cap }).then((r) => { if (r.note) send('toast', r.note); });
    if (s.state === 'ended') { gameWin = null; overlayOn = false; detail.restoreProfile(pcctl).then((n) => { if (n) send('profile:log', { title: game.title, note: 'ended: ' + n, t: Date.now() }); }); overlays.restore(); bringBack(); setHud(false); }
    send('game:state', s);
  });
}
ipcMain.handle('game:launch', async (_e, game) => { runGame(withArgs(game)); return { ok: true }; });
ipcMain.handle('game:details', async (_e, appid) => detail.steamDetails(appid));
ipcMain.handle('sys:battery', async () => (winh ? winh.battery() : []));
ipcMain.handle('sys:rtss', async () => overlays.status());
// ----- PC controls (Control Center) -----
ipcMain.handle('pc:power', async (_e, action) => {
  if (action === 'relaunch') { app.relaunch(); app.exit(0); return { ok: true }; }
  if (action === 'quit') { app.exit(0); return { ok: true }; }
  return pcctl.power(action);
});
ipcMain.handle('pc:displays', async () => {
  const raw = await pcctl.displays();
  const el = screen.getAllDisplays(), mine = win ? screen.getDisplayMatching(win.getBounds()) : null;
  const list = Array.isArray(raw) ? raw : [];
  const shown = el.map((d, i) => {
    const sx = d.nativeOrigin ? d.nativeOrigin.x : Math.round(d.bounds.x * d.scaleFactor), sy = d.nativeOrigin ? d.nativeOrigin.y : Math.round(d.bounds.y * d.scaleFactor);
    const w32 = list.find((x) => x.x === sx && x.y === sy) || list.find((x) => x.w === Math.round(d.bounds.width * d.scaleFactor) && x.h === Math.round(d.bounds.height * d.scaleFactor)) || null;
    return { id: d.id, label: d.label || (w32 && w32.monitor) || ('Screen ' + (i + 1)), internal: !!d.internal, primary: d.id === screen.getPrimaryDisplay().id, rally: !!(mine && mine.id === d.id), w32 };
  });
  return { displays: shown, error: raw && raw.error };
});
ipcMain.handle('pc:setMode', async (_e, dev, w, h, hz) => pcctl.setMode(dev, w, h, hz));
ipcMain.handle('pc:project', async (_e, mode) => pcctl.project(mode));
ipcMain.handle('pc:hdr', async () => pcctl.hdr());
ipcMain.handle('pc:rallyOn', async (_e, id) => {
  const d = screen.getAllDisplays().find((x) => x.id === id); if (!d || !win) return { error: 'not found' };
  const full = win.isFullScreen();
  if (full) win.setFullScreen(false);
  setTimeout(() => { win.setBounds(d.bounds); if (full) win.setFullScreen(true); settings.rallyDisplay = d.label || String(d.id); saveSettings(); }, full ? 400 : 0);
  return { ok: true };
});
ipcMain.handle('pc:audio', async () => pcctl.audio());
ipcMain.handle('pc:setDefault', async (_e, id) => pcctl.setDefault(id));
ipcMain.handle('pc:volume', async (_e, v) => pcctl.volume(v));
ipcMain.handle('pc:mute', async (_e, m) => pcctl.mute(m));
ipcMain.handle('pc:apps', async () => pcctl.apps());
ipcMain.handle('pc:appVolume', async (_e, pid, v) => pcctl.appVolume(pid, v));
ipcMain.handle('pc:brightness', async () => pcctl.brightness());
ipcMain.handle('pc:setBrightness', async (_e, v) => pcctl.setBrightness(v));
ipcMain.handle('pc:wifi', async () => pcctl.wifi());
ipcMain.handle('pc:wifiConnect', async (_e, n) => pcctl.wifiConnect(n));
ipcMain.handle('pc:wifiDisconnect', async () => pcctl.wifiDisconnect());
ipcMain.handle('pc:procs', async () => pcctl.procs());
ipcMain.handle('pc:kill', async (_e, pid) => (Number(pid) === process.pid ? { error: 'That is Joyryx' } : pcctl.kill(pid)));
ipcMain.handle('pc:btList', async () => pcctl.btList());
ipcMain.handle('pc:btScan', async () => pcctl.btScan());
ipcMain.handle('pc:btPair', async (_e, id) => pcctl.btPair(id));
ipcMain.handle('pc:btUnpair', async (_e, id) => pcctl.btUnpair(id));
ipcMain.handle('pc:btRadio', async () => pcctl.btRadio());
ipcMain.handle('pc:btSetRadio', async (_e, on) => pcctl.btSetRadio(on));
ipcMain.handle('pc:key', async (_e, k) => pcctl.key(k));
// Phone remote: buttons go to Joyryx, the touchpad moves the store page cursor or the PC's mouse,
// and typing goes to the box Joyryx is showing, the store page, or the app in front.
function onRemote(ev) {
  if (!win) return;
  const t = ev.t;
  if (t === 'btn' && typeof ev.k === 'string') {
    const away = win.isMinimized() || !win.isFocused() || !win.isVisible();
    if (ev.k === 'guide' && retro.openMenu()) return;
    if (ev.k === 'guide' && away) overlayUp();
    send('remote', { t: 'btn', k: ev.k, fromAway: away });
    return;
  }
  const brOn = browser.isOpen() && browser.state && browser.state().visible !== false;
  if (t === 'move') { const dx = Number(ev.dx) || 0, dy = Number(ev.dy) || 0; if (brOn && browser.pointer) browser.pointer(dx, dy); else pcctl.move(dx, dy); return; }
  if (t === 'click') { if (brOn && browser.clickNow) browser.clickNow(ev.b); else pcctl.click(ev.b); return; }
  if (t === 'scroll') { if (brOn && browser.wheel) browser.wheel(Number(ev.n) || 0); else pcctl.scroll(-(Number(ev.n) || 0)); return; }
  if (t === 'key' && typeof ev.k === 'string') { if (/^(volup|voldown|mute|playpause|next|prev|alttab|esc|win|enter|back|tab)$/.test(ev.k)) pcctl.key(ev.k); return; }
  if (t === 'text' && typeof ev.s === 'string') send('remote', { t: 'text', s: ev.s.slice(0, 2000), enter: !!ev.enter });
  if (t === 'apikey' && /^(sgdb|steam|ra|igdb|itad|ss)$/.test(String(ev.kind))) {
    const values = {}; if (ev.values && typeof ev.values === 'object') for (const [k, v] of Object.entries(ev.values).slice(0, 4)) if (/^[a-zA-Z]{2,20}$/.test(k) && typeof v === 'string') values[k] = v.trim().slice(0, 120);
    send('remote', { t: 'apikey', kind: ev.kind, key: typeof ev.key === 'string' ? ev.key.trim().slice(0, 120) : '', values: Object.keys(values).length ? values : null }); return;
  }
  if (t === 'queue' && typeof ev.id === 'string') send('remote', { t: 'queue', id: ev.id.slice(0, 120), by: String(ev.by || '').slice(0, 20) });
}
ipcMain.handle('remote:start', async () => {
  if (!settings.remoteToken) { settings.remoteToken = require('crypto').randomBytes(9).toString('base64url'); saveSettings(); }
  settings.remoteOn = true; saveSettings();
  return remote.start(settings.remoteToken, onRemote);
});
ipcMain.handle('remote:stop', async () => { settings.remoteOn = false; saveSettings(); return remote.stop(); });
ipcMain.handle('remote:status', async () => remote.status());
ipcMain.handle('remote:newLink', async () => { remote.stop(); settings.remoteToken = require('crypto').randomBytes(9).toString('base64url'); saveSettings(); return settings.remoteOn ? remote.start(settings.remoteToken, onRemote) : remote.status(); });
// Text from the phone that Joyryx had no box for: type it into the app in front.
ipcMain.handle('remote:typeOS', async (_e, s, enter) => { if (browser.isOpen()) { browser.type(s); if (enter) browser.key('Enter'); return { ok: true }; } await pcctl.type(s); if (enter) await pcctl.key('enter'); return { ok: true }; });

// ----- Launchers: install with winget, status, GOG games you own -----
ipcMain.handle('launchers:status', async () => ({ apps: await launchers.status(), winget: await launchers.hasWinget() }));
ipcMain.handle('launchers:install', async (_e, id) => launchers.install(id, (p) => send('launchers:progress', p)));
ipcMain.handle('launchers:cancel', async (_e, id) => launchers.cancel(id));
ipcMain.handle('gog:owned', async () => launchers.gogOwned(session.fromPartition('persist:joyryx-web')));

// ----- Controller mouse and keyboard (for launcher sign-in windows, Discord, any Windows app) -----
ipcMain.handle('desk:start', async (_e, opts) => {
  deskmode.start(opts || {});
  if (win) { if (win.isFullScreen()) win.setFullScreen(false); win.minimize(); }
  return { ok: true };
});
ipcMain.handle('desk:stop', async () => { deskmode.stop(); return { ok: true }; });

// ----- Discord -----
const discord = discordMod.create(() => settings.discord || {}, (patch) => { settings.discord = Object.assign({}, settings.discord, patch); saveSettings(); }, (st) => send('discord', st));
ipcMain.handle('discord:status', async () => discord.status());
ipcMain.handle('discord:setup', async (_e, cfg) => {
  const id = String((cfg && cfg.clientId) || '').trim(), secret = String((cfg && cfg.clientSecret) || '').trim();
  if (!/^\d{17,21}$/.test(id)) return { error: 'That doesn\'t look like a Discord application ID' };
  settings.discord = Object.assign({}, settings.discord, { clientId: id }, secret ? { clientSecret: secret, token: null } : {}); saveSettings();
  return { ok: true };
});
ipcMain.handle('discord:connect', async (_e, interactive) => discord.connect(!!interactive));
ipcMain.handle('discord:guilds', async () => { try { return await discord.guilds(); } catch (e) { return { error: e.message }; } });
ipcMain.handle('discord:channels', async (_e, g) => { try { return await discord.channels(g); } catch (e) { return { error: e.message }; } });
ipcMain.handle('discord:join', async (_e, ch) => { try { return await discord.join(ch); } catch (e) { return { error: e.message }; } });
ipcMain.handle('discord:leave', async () => { try { return await discord.leave(); } catch (e) { return { error: e.message }; } });
ipcMain.handle('discord:voice', async (_e, v) => { try { return await discord.setVoice(v); } catch (e) { return { error: e.message }; } });
ipcMain.handle('discord:user', async (_e, id, v) => { try { return await discord.setUser(id, v); } catch (e) { return { error: e.message }; } });
ipcMain.handle('discord:forget', async () => { discord.forget(); settings.discord = {}; saveSettings(); return { ok: true }; });
ipcMain.handle('discord:combo', async (_e, c) => (/^[a-z0-9+]{1,30}$/i.test(String(c)) ? pcctl.combo(c) : { error: 'bad combo' }));
// The browser's address, so Joyryx can read your Discord application ID off the developer page
ipcMain.handle('browser:url', async () => { try { return browser.state().url || ''; } catch (e) { return ''; } });

// ----- Living room and PC care -----
ipcMain.handle('pc:doctor', async () => pcctl.doctor());
ipcMain.handle('pc:gameMode', async () => pcctl.gameMode());
ipcMain.handle('pc:powerHigh', async () => pcctl.powerHigh());
ipcMain.handle('pc:boost', async (_e, b) => { settings.boost = { on: !!(b && b.on), apps: (b && Array.isArray(b.apps) ? b.apps : []).filter((x) => /^[\w .()-]{1,64}$/.test(x)).slice(0, 20) }; saveSettings(); return settings.boost; });
ipcMain.handle('pc:boostGet', async () => settings.boost || { on: false, apps: [] });
ipcMain.handle('pc:nightWatch', async (_e, on, at) => { const r = await pcctl.nightWatch(!!on, at); if (!r.error) { settings.nightWatch = on ? { at } : null; saveSettings(); } return r; });
ipcMain.handle('pc:nightGet', async () => settings.nightWatch || null);
// Couch handoff: move the game's window to another screen, then give it the controller back
ipcMain.handle('pc:handoff', async (_e, rect) => {
  if (!gameWin || !rect) return { error: 'nogame' };
  const r = await pcctl.moveWin(gameWin.hwnd, rect.x, rect.y, rect.w, rect.h);
  return r;
});
ipcMain.handle('remote:lists', async (_e, lists) => { remoteLists = lists || { games: [], queue: [] }; return true; });
let remoteLists = { games: [], queue: [] };
remote.setLists(() => remoteLists);

// ----- Dashboard artwork: colors from game art, and real launcher icons -----
const artkit = require('./artkit');
// ----- JOYRYX pages: sessions, game info, tags, monitor, screenshots, friends' games, free games -----
const hub = require('./hub');
const steamId3 = () => { const a = steamRoot ? system.steamAccount(steamRoot) : null; if (!a) return null; try { return String(BigInt(a.steamId) - 76561197960265728n); } catch (e) { return null; } };
ipcMain.handle('hub:sessions', async () => hub.sessions());
ipcMain.handle('hub:clearSessions', async (_e, before) => hub.clearSessions(+before || 0));
ipcMain.handle('hub:retention', async (_e, days) => hub.setRetention(days));
ipcMain.handle('hub:gameInfo', async (_e, appids) => hub.gameInfo(Array.isArray(appids) ? appids.slice(0, 2000) : [], net));
ipcMain.handle('hub:tags', async () => hub.tagsGet());
ipcMain.handle('hub:setTags', async (_e, id, tags) => hub.tagsSet(String(id || ''), tags || {}));
ipcMain.handle('hub:monitor', async () => hub.monitor([settings.retroarchPath].concat((lastLibrary && lastLibrary.games || []).slice(0, 60).map((g) => g.installDir))));
ipcMain.handle('hub:screenshots', async () => hub.screenshots(steamRoot, steamId3()));
ipcMain.handle('hub:trashShot', async (_e, p) => {
  const list = hub.screenshots(steamRoot, steamId3());
  if (!list.some((x) => x.path === p)) return { error: 'Not a screenshot JOYRYX knows about' };
  try { await shell.trashItem(p); return { ok: true }; } catch (e) { return { error: e.message }; }
});
ipcMain.handle('hub:showShot', async (_e, p) => { if (hub.screenshots(steamRoot, steamId3()).some((x) => x.path === p)) shell.showItemInFolder(p); return { ok: true }; });
ipcMain.handle('hub:friendGames', async (_e, id) => hub.friendGames(settings.steamApiKey, id));
ipcMain.handle('hub:freeGames', async () => hub.freeGames(net));
ipcMain.handle('art:tone', async (_e, url) => artkit.tone(String(url || '')));
ipcMain.handle('launcher:icons', async (_e, refresh) => {
  const src = {};
  for (const [id, a] of Object.entries(launchers.APPS)) {
    if (id === 'discord') continue;
    if (a.appx) { src[id] = { appx: a.appx }; continue; }
    const exe = (a.paths || []).find((p) => fs.existsSync(p));
    if (exe) src[id] = { exe };
  }
  if (steamRoot && fs.existsSync(path.join(steamRoot, 'steam.exe'))) src.steam = { exe: path.join(steamRoot, 'steam.exe') };
  try { const ra = emulators.findRetroArch(settings, steamRoot); if (ra && ra.exe && fs.existsSync(ra.exe)) src.emu = { exe: ra.exe }; } catch (e) {}
  return artkit.launcherIcons(src, !!refresh);
});

// ----- Add-ons: themes and plugins -----
const CATALOG_DEFAULT = 'https://raw.githubusercontent.com/Moan1985/joyryx-addons/main/catalog.json';
ipcMain.handle('addons:list', async () => addons.list());
ipcMain.handle('addons:theme', async (_e, id) => addons.themeData(id));
ipcMain.handle('addons:catalog', async () => {
  const url = settings.addonCatalog || CATALOG_DEFAULT;
  try {
    const r = await net.fetch(url, { cache: 'no-store' });
    if (!r.ok) return { url, error: r.status === 404 ? 'notyet' : 'HTTP ' + r.status, addons: [] };
    const j = await r.json();
    const list = (Array.isArray(j.addons) ? j.addons : []).filter((a) => a && /^[a-z0-9][a-z0-9-]{1,40}$/.test(a.id) && ['theme', 'plugin'].includes(a.kind) && /^https:\/\//.test(a.download || '')).slice(0, 500)
      .map((a) => ({ id: a.id, kind: a.kind, name: String(a.name || a.id).slice(0, 60), author: String(a.author || '').slice(0, 60), version: String(a.version || '1.0.0').slice(0, 20), description: String(a.description || '').slice(0, 600),
        preview: /^https:\/\//.test(a.preview || '') ? a.preview : '', download: a.download, sha256: String(a.sha256 || ''), permissions: Array.isArray(a.permissions) ? a.permissions.slice(0, 10).map(String) : [] }));
    return { url, addons: list };
  } catch (e) { return { url, error: 'offline', addons: [] }; }
});
ipcMain.handle('addons:setCatalog', async (_e, url) => { const u = String(url || '').trim(); if (u && !/^https:\/\//.test(u)) return { error: 'Use an https address' }; settings.addonCatalog = u || null; saveSettings(); return { ok: true, url: u || CATALOG_DEFAULT }; });
ipcMain.handle('addons:install', async (_e, item) => { try { return await addons.installFromUrl((u) => net.fetch(u), item); } catch (e) { return { error: e.message }; } });
ipcMain.handle('addons:installFile', async (_e, p) => { try { if (!/\.zip$/i.test(p || '') || !fs.existsSync(p)) return { error: 'Pick a .zip file' }; return addons.installZip(fs.readFileSync(p)); } catch (e) { return { error: e.message }; } });
ipcMain.handle('addons:remove', async (_e, kind, id) => { try { return addons.remove(kind, id); } catch (e) { return { error: e.message }; } });
ipcMain.handle('addons:export', async (_e, kind, id) => { try { return addons.exportZip(kind, id); } catch (e) { return { error: e.message }; } });
ipcMain.handle('addons:saveTheme', async (_e, t) => { try { return addons.saveTheme(t || {}); } catch (e) { return { error: e.message }; } });
ipcMain.handle('addons:starter', async () => addons.writeStarter(path.join(__dirname, 'addons-templates')));

// ----- Files: the controller file manager -----
const APP_EXT = /\.(exe|msi|bat|cmd|ps1|lnk|url|vbs|js|scr|com|reg)$/i;
ipcMain.handle('files:places', async () => files.places(emuFolders(), emulators.defaultRoot()));
ipcMain.handle('files:list', async (_e, dir, opts) => files.list(dir, opts));
ipcMain.handle('files:copy', async (_e, paths, dest) => files.transfer(paths, dest, false, (p) => send('files:progress', p)));
ipcMain.handle('files:move', async (_e, paths, dest) => files.transfer(paths, dest, true, (p) => send('files:progress', p)));
ipcMain.handle('files:rename', async (_e, p, name) => files.rename(p, name));
ipcMain.handle('files:mkdir', async (_e, dir, name) => files.mkdir(dir, name));
ipcMain.handle('files:trash', async (_e, paths) => files.trash(shell, paths));
ipcMain.handle('files:url', async (_e, p) => (p && fs.existsSync(p) ? files.url(p) : ''));
// Opens a file in its Windows app. Programs and scripts only run after Joyryx has asked you on screen.
ipcMain.handle('files:open', async (_e, p, confirmed) => {
  if (!p || !fs.existsSync(p)) return { error: 'That file isn\'t there any more' };
  if (APP_EXT.test(p) && !confirmed) return { error: 'confirm' };
  const err = await shell.openPath(p);
  return err ? { error: err } : { ok: true };
});
ipcMain.handle('game:achievements', async (_e, appid) => { const acct = steamRoot ? system.steamAccount(steamRoot) : null; return detail.achievements(settings.steamApiKey, acct && acct.steamId, appid); });
ipcMain.handle('game:files', async (_e, game) => { const acct = steamRoot ? system.steamAccount(steamRoot) : null; return detail.files(game, steamRoot, acct && acct.steamId, library.parseVdf); });
ipcMain.handle('game:steamAction', async (_e, appid, what) => {
  if (!/^\d+$/.test(String(appid)) || !['validate', 'uninstall', 'properties'].includes(what)) return false;
  await shell.openExternal(what === 'properties' ? 'steam://gameproperties/' + appid : 'steam://' + what + '/' + appid);
  return true;
});
ipcMain.handle('game:end', async (_e, id) => { if (retro.runningId() === id) { retro.close(); return true; } return processes.end(id); });

// ---------- Joyryx button for controllers without an Xbox Guide button ----------
// Windows reports these controllers' buttons even while a game has focus, so a button or button combo you pick
// (for example Home, or Home + A) brings Joyryx up over the game.
const joy = {}; // joystick id -> button mask
let comboHeld = false;
function comboMask() { const c = settings.overlayCombo; return c && Array.isArray(c.joy) && c.joy.length ? c.joy.reduce((m, i) => (i < 32 ? m | (2 ** i) : m), 0) : 0; }
function onJoy(j) {
  if (j.buttons < 0) { delete joy[j.joy]; return; }
  joy[j.joy] = j.buttons;
  const mask = comboMask();
  if (!mask) return;
  const held = Object.values(joy).some((b) => (b & mask) === mask);
  if (held && !comboHeld && win) {
    const away = win.isMinimized() || !win.isFocused() || !win.isVisible();
    if (retro.openMenu()) { comboHeld = held; return; }
    if (away) { overlayUp(); send('guide', { fromAway: true, combo: true }); } // when Joyryx already has focus, its own screen handles the combo
  }
  comboHeld = held;
}
// While you hold your chosen buttons, Joyryx reads which Windows button numbers they are.
ipcMain.handle('combo:held', async () => {
  const ids = Object.keys(joy).filter((k) => joy[k] > 0);
  const best = ids.sort((a, b) => joy[b] - joy[a])[0];
  if (best == null) return [];
  const out = []; for (let i = 0; i < 32; i++) if (joy[best] & (2 ** i)) out.push(i);
  return out;
});

// ---------- built-in browser (stores, sign-in pages, API key pages) ----------
ipcMain.handle('browser:open', async (_e, url) => { if (!/^https:\/\//i.test(String(url))) return false; browser.open(win, url, send); return true; });
ipcMain.handle('browser:close', async () => { browser.close(); return true; });
ipcMain.on('browser:bounds', (_e, r) => browser.setBounds(r));
ipcMain.on('browser:visible', (_e, v) => browser.setVisible(v));
ipcMain.on('browser:kb', (_e, v) => browser.setKeyboard(v));
ipcMain.on('browser:type', (_e, t) => browser.type(t));
ipcMain.on('browser:key', (_e, k) => { if (['Backspace', 'Enter', 'Tab', 'Left', 'Right', 'Up', 'Down', 'Escape', 'Delete'].includes(k)) browser.key(k); });
ipcMain.on('browser:nav', (_e, w) => browser.nav(w));
ipcMain.on('browser:feed', (_e, st) => { if (browser.isOpen() && st) browser.feed(st, 'screen'); });

// ---------- downloads (Steam) and installing games you own ----------
let dlList = [], pendingInstall = null, dlWatch = null;
// Night watch: after a scheduled wake, wait for Steam downloads to finish (or 3 hours), then sleep again.
function nightWatchRun() {
  const began = Date.now(); let quietSince = Date.now();
  send('toast', 'Night watch: downloading updates, then going back to sleep');
  try { shell.openExternal('steam://open/downloads'); } catch (e) {}
  const t = setInterval(() => {
    const active = dlList.some((d) => d.status && !/ready|paused/i.test(d.status));
    if (active) quietSince = Date.now();
    if (Date.now() - quietSince > 12 * 60000 || Date.now() - began > 3 * 3600000) { clearInterval(t); send('toast', 'Night watch: done, sleeping'); setTimeout(() => system.sleepNow(), 4000); }
  }, 30000);
}
ipcMain.handle('dl:list', async () => dlList);
ipcMain.handle('steam:install', async (_e, appid) => {
  if (!/^\d+$/.test(String(appid))) return false;
  pendingInstall = { appid: String(appid), at: Date.now() };
  if (settings.bigPictureInstall) {
    // Steam's install prompt is controller-friendly in Big Picture mode; Joyryx comes back once the download starts.
    await shell.openExternal('steam://open/bigpicture');
    setTimeout(() => shell.openExternal('steam://install/' + appid), 2500);
  } else await shell.openExternal('steam://install/' + appid);
  return true;
});
ipcMain.handle('online:owned', async () => {
  const acct = steamRoot ? system.steamAccount(steamRoot) : null;
  return online.steamOwned(settings.steamApiKey, acct && acct.steamId);
});

// ---------- emulators ----------
function emuFolders() { return [emulators.ensureDefaultFolders()].concat((settings.emuFolders || []).filter((f) => f && fs.existsSync(f))); }
function emuInfo() {
  const ra = emulators.findRetroArch(settings, steamRoot);
  return { root: emulators.defaultRoot(), folders: emuFolders(), extra: settings.emuFolders || [], retroarch: ra, cores: emulators.coreStatus(ra), systems: emulators.systemsInfo(), steam: !!steamRoot };
}
ipcMain.handle('emu:info', async () => emuInfo());
ipcMain.handle('emu:scan', async () => scraper.apply(emulators.scan(emuFolders())));
// Scraper (art for retro games) and console pictures
ipcMain.handle('scrape:start', async (_e, games, opts) => scraper.start(Array.isArray(games) ? games.map((g) => ({ id: String(g.id), title: String(g.title || ''), system: String(g.system || ''), file: String(g.file || '') })) : [], opts || {}, send));
ipcMain.handle('scrape:stop', async () => scraper.stop());
ipcMain.handle('scrape:candidates', async (_e, g, q) => { try { return await scraper.candidates(g, q ? String(q).slice(0, 80) : ''); } catch (e) { return { error: e.message === 'ratelimit' ? 'ratelimit' : 'offline' }; } });
ipcMain.handle('scrape:pick', async (_e, g, name) => { try { return await scraper.pick(g, String(name || '')); } catch (e) { return { error: e.message === 'ratelimit' ? 'ratelimit' : 'offline' }; } });
ipcMain.handle('scrape:clear', async (_e, g) => scraper.clear(g));
ipcMain.handle('scrape:stats', async (_e, games) => scraper.stats(Array.isArray(games) ? games : []));
ipcMain.handle('retro:consoleArt', async (_e, ids) => consoleart.many((Array.isArray(ids) ? ids : []).map(String).slice(0, 40)));
ipcMain.handle('retro:setConsoleArt', async (_e, id, file) => { try { return consoleart.setMine(String(id || ''), String(file || '')); } catch (e) { return { error: 'Couldn\'t copy that picture' }; } });
ipcMain.handle('retro:clearConsoleArt', async (_e, id) => consoleart.clearMine(String(id || '')));
ipcMain.handle('emu:list', async (_e, dir) => emulators.listDir(dir));
ipcMain.handle('emu:addFolder', async (_e, dir) => {
  if (!dir || !fs.existsSync(dir)) return emuInfo();
  settings.emuFolders = [...new Set((settings.emuFolders || []).concat([dir]))]; saveSettings(); return emuInfo();
});
ipcMain.handle('emu:removeFolder', async (_e, dir) => { settings.emuFolders = (settings.emuFolders || []).filter((f) => f !== dir); saveSettings(); return emuInfo(); });
ipcMain.handle('emu:setRetroArch', async (_e, dir) => { if (dir && fs.existsSync(path.join(dir, 'retroarch.exe'))) { settings.retroarchPath = dir; saveSettings(); } return emuInfo(); });
ipcMain.handle('emu:getRetroArch', async () => { if (!steamRoot) return { error: 'nosteam' }; pendingInstall = { appid: emulators.RETROARCH_STEAM_APPID, at: Date.now() }; await shell.openExternal('steam://install/' + emulators.RETROARCH_STEAM_APPID); return { ok: true }; });
ipcMain.handle('emu:installCore', async (_e, sysId) => {
  const ra = emulators.findRetroArch(settings, steamRoot);
  const sys = emulators.SYSTEMS.find((x) => x.id === sysId);
  if (!ra) return { error: 'RetroArch is not installed yet' };
  if (!sys) return { error: 'unknown system' };
  try { await emulators.installCore(ra, sys.core); return { ok: true }; } catch (e) { return { error: String(e.message || e) }; }
});
// JOYRYX Retro: games for systems with a built-in emulator play in JOYRYX's own player window.
let retroTopWas = null;
function retroState(s) {
  const game = retroGame;
  if (s.state === 'running' && game) { hub.sesStart(game); discord.setPresence({ title: game.title, via: 'JOYRYX Retro', start: Date.now() }); if (win) { retroTopWas = win.isAlwaysOnTop(); win.setAlwaysOnTop(false); } }
  if (s.state === 'ended') { discord.setPresence(null); const ses = hub.sesEnd(s.id); if (ses) send('session:ended', ses); retroGame = null; if (win && retroTopWas) win.setAlwaysOnTop(true); bringBack(); }
  send('game:state', s);
}
let retroGame = null;
ipcMain.handle('emu:launch', async (_e, game) => {
  if (retro.canPlay(game)) {
    retroGame = game;
    const r = retro.launch(game, { resume: game.resumeSlot, display: win ? screen.getDisplayMatching(win.getBounds()) : null });
    if (r.error) retroGame = null;
    return r;
  }
  // PlayStation 2: through PCSX2
  if (game.system === 'ps2') {
    const p = pcsx2.find(settings);
    if (!p) return { error: 'nopcsx2' };
    if (!game.file || !fs.existsSync(game.file)) return { error: 'The game file is missing. Rescan your folders.' };
    const bd = retro.info().biosDir, have = pcsx2.shareBios(p, pcsx2.biosIn([bd, path.join(bd, 'ps2')]));
    if (!have.length) return { error: 'nops2bios' };
    if (p.own) { try { emuhome.prepare('pcsx2', p); emuhome.pcsx2Bios(p, have); } catch (e) {} }
    const firstRun = !pcsx2.setUp(p);
    const g = Object.assign({}, game, { installDir: p.dir, launch: pcsx2.launchSpec(p, game) });
    delete g.resumeSlot;
    runGame(g);
    return { ok: true, firstRun };
  }
  const ra = emulators.findRetroArch(settings, steamRoot);
  if (!ra) return { error: 'noretroarch' };
  const sys = emulators.SYSTEMS.find((x) => x.id === game.system);
  if (!sys || !game.file || !fs.existsSync(game.file)) return { error: 'The game file is missing. Rescan your folders.' };
  if (!emulators.coreStatus(ra)[sys.id]) {
    send('emu:core', { system: sys.t, state: 'downloading' });
    try { await emulators.installCore(ra, sys.core); } catch (e) { return { error: 'Could not get the ' + sys.t + ' emulator: ' + (e.message || e) }; }
    send('emu:core', { system: sys.t, state: 'done' });
  }
  if (ra.own) { // JOYRYX's copy: your BIOS files, plus the GameCube/PSP support files those emulators need
    try { await emuhome.retroarchReady(ra, sys.core, retro.info().biosDir); } catch (e) { if (sys.core === 'dolphin' || sys.core === 'ppsspp') return { error: 'Could not get the ' + sys.t + ' support files: ' + (e.message || e) }; }
  }
  const spec = emulators.launchSpec(ra, game, app.getPath('userData'));
  const ai = spec.args.indexOf('--appendconfig');
  const slot = game.resumeSlot;
  if (ai >= 0) spec.args[ai + 1] += '|' + emuextra.stateConfig(app.getPath('userData'), slot === 'auto');
  if (typeof slot === 'number') spec.args.push('--entryslot=' + slot);
  const g = Object.assign({}, game, { installDir: ra.dir, launch: spec });
  delete g.resumeSlot;
  runGame(g);
  return { ok: true };
});
// ----- Emulator extras -----
ipcMain.handle('emu:states', async (_e, games) => emuextra.states(emulators.findRetroArch(settings, steamRoot), games));
ipcMain.handle('emu:bios', async () => emuextra.bios(emulators.findRetroArch(settings, steamRoot)));
ipcMain.handle('emu:dirs', async () => emuextra.dirs(emulators.findRetroArch(settings, steamRoot)));
ipcMain.handle('emu:layout', async (_e, sysId, mode) => {
  const ra = emulators.findRetroArch(settings, steamRoot); if (!ra) return { error: 'noretroarch' };
  const sys = emulators.SYSTEMS.find((x) => x.id === sysId); if (!sys) return { error: 'unknown' };
  const r = emuextra.setLayout(ra, sys.core, mode);
  if (r.ok) { settings.emuLayouts = Object.assign({}, settings.emuLayouts, { [sysId]: mode }); saveSettings(); }
  return r;
});
ipcMain.handle('emu:layouts', async () => settings.emuLayouts || {});
ipcMain.handle('emu:shader', async (_e, sysId, mode) => {
  const ra = emulators.findRetroArch(settings, steamRoot); if (!ra) return { error: 'noretroarch' };
  const sys = emulators.SYSTEMS.find((x) => x.id === sysId); if (!sys || !['auto', 'off', 'crt', 'lcd'].includes(mode)) return { error: 'unknown' };
  const r = emuextra.setShader(ra, sys.core, sysId, mode);
  if (r.ok) { settings.emuShaders = Object.assign({}, settings.emuShaders, { [sysId]: mode }); saveSettings(); }
  return r;
});
ipcMain.handle('emu:shaders', async () => settings.emuShaders || {});

// ----- JOYRYX Retro -----
ipcMain.handle('retro:ctx', async (e) => (retro.isSender(e) ? retro.ctxForPlayer() : null));
ipcMain.on('retro:ready', () => {});
ipcMain.handle('retro:saveState', async (e, slot, data, png) => (retro.isSender(e) ? retro.saveState(slot, data, png) : null));
ipcMain.handle('retro:loadState', async (e, slot) => (retro.isSender(e) ? retro.loadState(slot) : null));
ipcMain.handle('retro:states', async (e) => (retro.isSender(e) ? retro.listStates() : []));
ipcMain.handle('retro:setSettingsFromPlayer', async (e, patch, perSystem) => { if (!retro.isSender(e)) return null; const sys = retroGame && retroGame.system; const r = retro.setSettings(patch, perSystem ? sys : null); send('retro:info', r); return true; });
ipcMain.on('retro:quitNow', (e) => { if (retro.isSender(e)) retro.closeNow(); });
ipcMain.handle('retro:info', async () => retro.info());
ipcMain.handle('retro:setSettings', async (_e, patch, sysId) => retro.setSettings(patch, sysId));
ipcMain.handle('retro:resetSystem', async (_e, sysId) => retro.resetSystem(sysId));
ipcMain.handle('retro:import', async (_e, dir, sys) => retro.importFrom(dir, typeof sys === 'string' ? sys : null));
ipcMain.handle('retro:addBios', async (_e, dir) => retro.addBios(String(dir || '')));
// PCSX2 (PlayStation 2)
const pcsx2Status = () => { const p = pcsx2.find(settings); const bd = retro.info().biosDir; return { found: !!p, own: !!(p && p.own), path: p ? p.exe : '', setUp: p ? pcsx2.setUp(p) : false, bios: pcsx2.biosIn([bd, path.join(bd, 'ps2')]).map((f) => path.basename(f)) }; };
ipcMain.handle('pcsx2:status', async () => pcsx2Status());
ipcMain.handle('pcsx2:setPath', async (_e, dir) => { const p = pcsx2.find({ pcsx2Path: String(dir || '') }); if (p && p.dir === (/\.exe$/i.test(dir) ? path.dirname(dir) : dir)) { settings.pcsx2Path = p.dir; saveSettings(); } return pcsx2Status(); });
// "Get PCSX2 for me" now puts JOYRYX's own copy in place (no installer to click through)
ipcMain.handle('pcsx2:install', async () => emuInstall('pcsx2'));
// ----- JOYRYX's own emulators (emuhome.js) -----
async function emuInstall(name) {
  try {
    const o = await emuhome.install(name, (pr) => {
      send('emuhome:progress', pr);
      if (name === 'pcsx2') send('pcsx2:progress', pr.state === 'error' ? { error: pr.error } : pr.state === 'done' ? { pct: 100, done: true, version: pr.version } : { pct: pr.pct, state: pr.state, version: pr.version });
    });
    return { ok: true, version: o && o.version };
  } catch (e) { return { error: String(e.message || e) }; }
}
let storeCountry = 'US';
const sfSafe = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { return { error: 'offline', detail: String(e.message || e) }; } };
ipcMain.handle('store:home', sfSafe(async (_e, store, country) => { if (/^[A-Z]{2}$/.test(country || '')) storeCountry = country; return storefront.home(String(store || 'all')); }));
ipcMain.handle('store:list', sfSafe(async (_e, src, list, page) => storefront.list(String(src || ''), String(list || ''), +page || 0)));
ipcMain.handle('store:search', sfSafe(async (_e, q, store) => storefront.search(String(q || ''), String(store || 'all'))));
ipcMain.handle('store:detail', sfSafe(async (_e, ref, hint) => storefront.detail(String(ref || ''), hint && typeof hint === 'object' ? { title: String(hint.title || ''), steamId: String(hint.steamId || ''), cover: String(hint.cover || ''), wide: String(hint.wide || ''), price: hint.price || null, lite: !!hint.lite } : {})));
ipcMain.handle('store:art', sfSafe(async (_e, q) => storefront.art(q && typeof q === 'object' ? { ref: String(q.ref || ''), title: String(q.title || ''), steamId: String(q.steamId || ''), store: String(q.store || '') } : {})));
ipcMain.handle('store:wishlist', sfSafe(async () => storefront.wishlist()));
ipcMain.handle('store:wishToggle', sfSafe(async (_e, item) => storefront.wishToggle(item && typeof item === 'object' ? item : {})));
ipcMain.handle('store:wishCheck', sfSafe(async () => storefront.wishCheck(true)));
ipcMain.handle('emuhome:status', async () => {
  const st = emuhome.status();
  const ra = emulators.findRetroArch(settings, steamRoot), p = pcsx2.find(settings);
  st.retroarch.using = ra ? (ra.own ? 'joyryx' : ra.dir) : '';
  st.pcsx2.using = p ? (p.own ? 'joyryx' : p.dir) : '';
  return st;
});
ipcMain.handle('emuhome:install', async (_e, name) => (emuhome.NAMES[name] ? emuInstall(name) : { error: 'unknown' }));
ipcMain.handle('emuhome:latest', async (_e, name) => { try { return await emuhome.latest(name); } catch (e) { return { error: String(e.message || e) }; } });
ipcMain.handle('emuhome:remove', async (_e, name) => ({ ok: emuhome.remove(name) }));
ipcMain.handle('retro:allStates', async (_e, games) => retro.allStates(games));
ipcMain.handle('retro:open', async (_e, which) => {
  const i = retro.info();
  const target = which === 'bios' ? i.biosDir : which === 'root' ? i.root : (i.systems.find((x) => x.id === which) || {}).folder;
  if (!target) return { error: 'unknown' };
  fs.mkdirSync(target, { recursive: true });
  const err = await shell.openPath(target);
  return err ? { error: err } : { ok: true, path: target };
});

ipcMain.handle('settings:get', async () => settings);
ipcMain.handle('settings:set', async (_e, patch) => {
  Object.assign(settings, patch || {}); saveSettings();
  if (patch && patch.uiZoom && win) win.webContents.setZoomFactor(patch.uiZoom);
  if (patch && 'consoleOnTop' in patch && win) win.setAlwaysOnTop(!!patch.consoleOnTop);
  return settings;
});

ipcMain.handle('tweaks:list', async () => tweaks.list());
ipcMain.handle('tweaks:read', async () => { const s = await tweaks.readState(); if (s && typeof s.sleepAcMinutes === 'number' && s.sleepAcMinutes !== 30) prevSleep = s.sleepAcMinutes; return s; });
ipcMain.handle('tweaks:apply', async (_e, changes) => tweaks.apply(changes, { runCmd: brand.launchCmd(app), prevSleep }));

ipcMain.handle('sys:info', async () => ({
  version: app.getVersion(), user: require('os').userInfo().username, guide: guideOk,
  steam: steamRoot ? system.steamAccount(steamRoot) : null,
  displays: screen.getAllDisplays().map((d, i) => ({ i, w: d.size.width, h: d.size.height, primary: d.id === screen.getPrimaryDisplay().id })),
  current: win ? screen.getAllDisplays().findIndex((d) => d.id === screen.getDisplayMatching(win.getBounds()).id) : 0,
  fullscreen: win ? win.isFullScreen() : false
}));
ipcMain.handle('sys:stats', async () => system.stats());
ipcMain.handle('sys:sleep', async () => { await system.sleepNow(); return true; });
ipcMain.handle('sys:screenshot', async (_e, title) => {
  try {
    const d = screen.getDisplayMatching(win.getBounds());
    const wasVisible = win.isVisible() && !win.isMinimized();
    if (wasVisible) { win.hide(); await new Promise((r) => setTimeout(r, 450)); }
    const file = await system.screenshot(desktopCapturer, d, title);
    if (wasVisible) bringBack();
    return { file };
  } catch (e) { bringBack(); return { error: String(e.message || e) }; }
});
// Saves a picture of JOYRYX's own window (not the game behind it), for the website or a bug report.
ipcMain.handle('sys:captureWindow', async (_e, name) => {
  try {
    if (!win) return { error: 'No window' };
    const img = await win.webContents.capturePage();
    const dir = path.join(app.getPath('documents'), brand.NAME + ' Screenshots');
    fs.mkdirSync(dir, { recursive: true });
    const safe = String(name || 'screen').replace(/[^a-z0-9 _-]/gi, '').trim() || 'screen';
    const file = path.join(dir, safe + '.png');
    fs.writeFileSync(file, img.toPNG());
    return { file, dir };
  } catch (e) { return { error: String(e.message || e) }; }
});
ipcMain.handle('sys:shortcut', async () => system.createShortcut(process.execPath, brand.launchArgs(app), brand.NAME, brand.ICON));
ipcMain.handle('sys:pickImage', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose an image', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const dir = path.join(app.getPath('userData'), 'art');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, Date.now() + path.extname(r.filePaths[0]).toLowerCase());
  fs.copyFileSync(r.filePaths[0], dest);
  return 'file:///' + dest.replace(/\\/g, '/');
});
const SAFE_SCHEMES = /^(https:|steam:|com\.epicgames\.launcher:|goggalaxy:|uplay:|origin2:|battlenet:|ms-windows-store:|ms-settings:|xbox:|msxbox:)/i;
ipcMain.handle('sys:open', async (_e, url) => { if (SAFE_SCHEMES.test(String(url))) { await shell.openExternal(url); return true; } return false; });
ipcMain.handle('sys:openFolder', async (_e, which) => {
  const p = which === 'captures' ? require('./brand').capturesDir() : __dirname;
  fs.mkdirSync(p, { recursive: true }); return shell.openPath(p);
});
ipcMain.handle('hud:set', async (_e, on, info) => { setHud(!!on, info); return true; });

ipcMain.handle('online:friends', async () => {
  const acct = steamRoot ? system.steamAccount(steamRoot) : null;
  return online.steamFriends(settings.steamApiKey, acct && acct.steamId);
});
ipcMain.handle('online:art', async (_e, game, kind) => online.sgdbArt(settings.steamGridDbKey, game, kind));
// ---------- connected services (RetroAchievements, ScreenScraper, deals, IGDB, Twitch, Steam store media) ----------
const steamId64 = () => { const a = steamRoot ? system.steamAccount(steamRoot) : null; return a ? a.steamId : null; };
const plainGame = (g) => (g && typeof g === 'object' ? { id: String(g.id || ''), title: String(g.title || ''), system: String(g.system || ''), file: typeof g.file === 'string' ? g.file : '', steam: g.steam ? String(g.steam) : '' } : {});
const svcSafe = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { return { error: 'error', message: e.message }; } };
ipcMain.handle('svc:status', svcSafe(async () => svc.status()));
ipcMain.handle('svc:test', svcSafe(async (_e, kind) => svc.test(String(kind))));
ipcMain.handle('svc:raProfile', svcSafe(async () => svc.raProfile()));
ipcMain.handle('svc:raGame', svcSafe(async (_e, g) => svc.raGame(plainGame(g))));
ipcMain.handle('svc:raLibrary', svcSafe(async (_e, list) => svc.raLibrary((Array.isArray(list) ? list : []).map(plainGame))));
ipcMain.handle('svc:raRecent', svcSafe(async (_e, minutes) => svc.raRecent(+minutes || 60)));
ipcMain.handle('svc:ssMedia', svcSafe(async (_e, g) => svc.ssMedia(plainGame(g))));
ipcMain.handle('svc:deals', svcSafe(async (_e, set) => svc.deals(String(set || 'top'))));
ipcMain.handle('svc:dealGame', svcSafe(async (_e, q) => svc.dealGame({ gameID: q && q.gameID ? String(q.gameID) : '', steam: q && q.steam ? String(q.steam) : '', title: q && q.title ? String(q.title) : '', country: q && q.country ? String(q.country) : 'US' })));
ipcMain.handle('svc:wishlist', svcSafe(async () => svc.wishlistDeals(steamId64())));
ipcMain.handle('svc:igdb', svcSafe(async (_e, q) => svc.igdbGame({ steam: q && q.steam ? String(q.steam) : '', title: q && q.title ? String(q.title) : '' })));
ipcMain.handle('svc:streams', svcSafe(async (_e, q) => svc.streams({ igdb: q && q.igdb ? String(q.igdb) : '', title: q && q.title ? String(q.title) : '' })));
ipcMain.handle('svc:steamMedia', svcSafe(async (_e, appid) => svc.steamMedia(appid)));
ipcMain.handle('svc:resolveLink', svcSafe(async (_e, url) => svc.resolveLink(String(url || '').slice(0, 2000))));
ipcMain.handle('retro:ach', svcSafe(async (e) => (retro.isSender(e) && retroGame ? svc.raGame(plainGame(retroGame)) : { error: 'nogame' })));

ipcMain.on('win', (_e, action, arg) => {
  if (!win) return;
  if (action === 'fullscreen') win.setFullScreen(!win.isFullScreen());
  if (action === 'nextDisplay') { const all = screen.getAllDisplays(); const cur = screen.getDisplayMatching(win.getBounds()); moveToDisplay(all[(all.findIndex((x) => x.id === cur.id) + 1) % all.length]); }
  if (action === 'display') { const all = screen.getAllDisplays(); if (all[arg]) moveToDisplay(all[arg]); }
  if (action === 'toGame') { if (retro.isOpen()) retro.focus(); else backToGame(); }
  if (action === 'desktop') { win.setAlwaysOnTop(false); if (win.isFullScreen()) { win.once('leave-full-screen', () => win.minimize()); win.setFullScreen(false); } else win.minimize(); }
  if (action === 'show') bringBack();
  if (action === 'quit') app.quit();
});

// Writes what the controller reports to controller-log.json in the Joyryx folder, to help fix mapping problems.
ipcMain.on('diag', (_e, data) => {
  const file = path.join(__dirname, 'controller-log.json');
  let log = [];
  try { log = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  log.push(Object.assign({ time: new Date().toISOString() }, data));
  try { fs.writeFileSync(file, JSON.stringify(log.slice(-40), null, 2)); } catch (e) {}
});

app.on('second-instance', () => bringBack());

// After the Rally -> JOYRYX rename the app may sit in a new folder. If "start when I sign in" was on, point
// Windows' startup entry at this copy (and replace the old "Rally" entry). An old "Rally" desktop
// shortcut is replaced by a "JOYRYX" one; an existing JOYRYX shortcut is refreshed to this folder.
// Updates for the installed version. JOYRYX checks its GitHub Releases for a newer JOYRYX-Setup .exe and offers
// it on the TV. It only downloads and installs when the person says so: the download is checked against the size
// (and SHA-256, when GitHub gives one) of the release file, then the installer runs in update mode on this same
// folder and reopens JOYRYX. The source version (npm start) never updates itself.
const REPO = 'Moan1985/joyryx';
let update = null, updating = false;
const verNum = (v) => String(v || '').replace(/^v/i, '').split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return false; };
const installedDir = () => path.dirname(process.execPath);
const isInstalled = () => app.isPackaged && process.platform === 'win32' && fs.existsSync(path.join(installedDir(), 'Uninstall JOYRYX.exe'));
async function checkForUpdates(manual) {
  if (!isInstalled()) return { error: app.isPackaged ? 'notinstalled' : 'source' };
  try {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 15000);
    const r = await fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=8', { headers: { 'User-Agent': 'JOYRYX/' + app.getVersion(), Accept: 'application/vnd.github+json' }, signal: ac.signal });
    clearTimeout(tm);
    if (!r.ok) return { error: 'offline' };
    const list = (await r.json()).filter((x) => !x.draft);
    let best = null;
    for (const rel of list) {
      const asset = (rel.assets || []).find((a) => /^JOYRYX-Setup-[\d.]+\.exe$/i.test(a.name) && /^https:\/\/github\.com\//.test(a.browser_download_url));
      if (asset && newer(rel.tag_name, app.getVersion()) && (!best || newer(rel.tag_name, best.version))) best = { version: String(rel.tag_name).replace(/^v/i, ''), name: rel.name || rel.tag_name, notes: String(rel.body || '').slice(0, 1500), page: rel.html_url, url: asset.browser_download_url, size: asset.size, sha: /^sha256:[0-9a-f]{64}$/i.test(asset.digest || '') ? asset.digest.slice(7).toLowerCase() : '' };
    }
    update = best;
    if (best) send('update:available', { version: best.version, name: best.name, notes: best.notes, size: best.size, manual: !!manual });
    return best ? { version: best.version } : { latest: true, version: app.getVersion() };
  } catch (e) { return { error: 'offline' }; }
}
async function installUpdate() {
  if (!update || updating) return { error: update ? 'busy' : 'none' };
  updating = true;
  const file = path.join(app.getPath('temp'), 'JOYRYX-Setup-' + update.version.replace(/[^\d.]/g, '') + '.exe');
  try {
    const r = await fetch(update.url, { headers: { 'User-Agent': 'JOYRYX/' + app.getVersion() } });
    if (!r.ok || !r.body) throw new Error('download');
    const total = update.size || +r.headers.get('content-length') || 0;
    const out = fs.createWriteStream(file), hash = require('crypto').createHash('sha256');
    let got = 0, lastPct = -1;
    for await (const chunk of r.body) {
      const b = Buffer.from(chunk); hash.update(b); got += b.length;
      if (!out.write(b)) await new Promise((res) => out.once('drain', res));
      const pct = total ? Math.floor(got / total * 100) : 0; if (pct !== lastPct) { lastPct = pct; send('update:progress', { pct, got, total }); }
    }
    await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
    if (update.size && got !== update.size) throw new Error('size');
    if (update.sha && hash.digest('hex') !== update.sha) throw new Error('hash');
    send('update:progress', { pct: 100, got, total, ready: true });
    require('child_process').spawn(file, ['--update', installedDir()], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 800);
    return { ok: true };
  } catch (e) {
    updating = false; try { fs.unlinkSync(file); } catch (x) {}
    send('update:progress', { error: e.message === 'hash' || e.message === 'size' ? 'check' : 'download' });
    return { error: e.message };
  }
}
ipcMain.handle('update:check', () => checkForUpdates(true));
ipcMain.handle('update:install', () => installUpdate());
ipcMain.handle('update:version', () => ({ version: app.getVersion(), installed: isInstalled() }));
function fixStartupAndShortcut() {
  if (process.platform !== 'win32') return;
  const q = (x) => String(x).replace(/'/g, "''");
  const cmd = brand.launchCmd(app);
  system.ps("$k = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; $p = Get-ItemProperty -Path $k -ErrorAction SilentlyContinue; $want = '" + q(cmd) + "'; " +
    "if ($p -and ($p.Rally -or ($p.JOYRYX -and $p.JOYRYX -ne $want))) { Set-ItemProperty -Path $k -Name 'JOYRYX' -Value $want; Remove-ItemProperty -Path $k -Name 'Rally' -ErrorAction SilentlyContinue }; 'ok'");
  const desk = path.join(require('os').homedir(), 'Desktop'), oldLnk = path.join(desk, 'Rally.lnk'), newLnk = path.join(desk, brand.NAME + '.lnk');
  const had = fs.existsSync(oldLnk);
  if (had || fs.existsSync(newLnk)) system.createShortcut(process.execPath, brand.launchArgs(app), brand.NAME, brand.ICON).then((p) => { if (p && had) { try { fs.unlinkSync(oldLnk); } catch (e) {} } });
}

app.whenReady().then(() => {
  loadSettings();
  setTimeout(fixStartupAndShortcut, 4000);
  setTimeout(() => checkForUpdates(false), 15000);
  addons.init(__dirname, app.getPath('userData'), app.getPath('documents'));
  retro.init({ appDir: __dirname, icon: brand.ICON, romsRoot: () => emulators.defaultRoot(), getSettings: () => settings, saveSettings: () => saveSettings(), onState: retroState });
  retro.registerHandler(__dirname);
  svc.init({ dataDir: app.getPath('userData'), appDir: __dirname, moreDirs: [path.dirname(process.execPath)], getSettings: () => settings });
  scraper.init({ dataDir: app.getPath('userData'), dbFor: (id) => { const x = emulators.SYSTEMS.find((y) => y.id === id); return x ? x.db : ''; },
    sysFor: (id) => { const x = require('./retro-systems').SYSTEMS.find((y) => y.id === id); return x ? { t: x.t, c: x.c } : { t: id, c: '' }; },
    sgdbKey: () => settings.steamGridDbKey || '' });
  consoleart.init({ dataDir: app.getPath('userData'), version: app.getVersion() });
  // the Store: every launcher's catalog inside JOYRYX (buying happens in each store's own app or page)
  storefront.init({ dataDir: app.getPath('userData'), integrations: svc, country: () => storeCountry, sgdbKey: () => settings.steamGridDbKey || '' });
  // deals: Steam's own sale list when CheapShark is busy, and Steam's prices for the Steam wishlist
  svc.setDealsFallback({ sale: (set) => storefront.steamSale(set), items: (ids) => storefront.steamItems(ids) });
  setTimeout(async function wishLoop() {
    try { const r = await storefront.wishCheck(false); const fresh = r.sales.filter((w) => w.fresh); if (fresh.length) send('store:wishSale', fresh.map((w) => ({ title: w.title, sale: w.sale, ref: w.ref }))); } catch (e) {}
    setTimeout(wishLoop, 3 * 3600e3).unref();
  }, 90e3).unref();
  // JOYRYX's own RetroArch and PCSX2 live in an "emulators" folder next to JOYRYX.exe (removed with JOYRYX)
  emuhome.init({ dir: app.isPackaged ? path.join(path.dirname(process.execPath), 'emulators') : path.join(app.getPath('userData'), 'emulators'),
    fallbackDir: path.join(app.getPath('userData'), 'emulators'), sevenZip: path.join(__dirname, 'bin', '7za.exe'), savesRoot: emulators.defaultRoot() });
  retro.ensureFolders();
  hub.init(app.getPath('userData'), (m) => send('hub:gameInfo', m));
  detail.setDir(app.getPath('userData'));
  detail.recover(pcctl).then((n) => { if (n) setTimeout(() => send('toast', 'JOYRYX stopped while a game profile was on last time: ' + n + '.'), 6000); }).catch(() => {});
  protocol.handle('rally-plugin', async (req) => {
    try {
      const r = addons.pluginResponse(req.url, path.join(__dirname, 'addons-sdk', 'joyryx.js'));
      if (!r.file) return new Response('Not found', { status: 404 });
      const data = await fs.promises.readFile(r.file);
      return new Response(data, { headers: { 'Content-Type': addons.MIME[path.extname(r.file).toLowerCase()] || 'application/octet-stream', 'Content-Security-Policy': r.csp, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
    } catch (e) { return new Response('Error', { status: 500 }); }
  });
  createWindow();
  if (settings.remoteOn && settings.remoteToken) remote.start(settings.remoteToken, onRemote).catch(() => {});
  library.findSteamRoot().then((r) => { if (r && !steamRoot) steamRoot = r; }).catch(() => {});
  let homeHeld = false;
  stopGuide = system.startGuideWatcher((kind) => {
    if (!win) return;
    if (kind === 'home') { retro.openMenu(); return; } // in a retro game the Home button alone opens the game's pause menu
    if (retro.isOpen()) return;
    const away = win.isMinimized() || !win.isFocused() || !win.isVisible();
    if (away) overlayUp();
    send('guide', { fromAway: away });
  }, (ok) => { guideOk = ok; send('guideStatus', ok); }, (p) => {
    deskmode.feedPad(p); if (p.connected && !deskmode.isOn()) browser.feed(p, 'xinput');
    const h = !!(p.connected && (p.buttons & 0x0400)); if (h !== homeHeld) { homeHeld = h; send('padHome', h); } // so JOYRYX's screen ignores A while it's part of Home + A
  }, (j) => { deskmode.feedJoy(j); onJoy(j); });
  deskmode.init(pcctl);
  dlWatch = downloads.watch(() => steamRoot, (list) => {
    dlList = list; send('downloads', list);
    if (pendingInstall && list.some((d) => d.appid === pendingInstall.appid && d.status !== 'Ready to play')) { pendingInstall = null; bringBack(); send('downloads:started', true); }
  }, (done) => send('downloads:done', done));
  winh = system.winHelper();
  globalShortcut.register('Control+Alt+R', () => { if (retro.openMenu()) return; overlayUp(); send('guide', { fromAway: true, keyboard: true }); });
  powerMonitor.on('suspend', () => send('power', 'suspend'));
  powerMonitor.on('resume', () => {
    send('power', 'resume');
    const nw = settings.nightWatch;
    if (nw && nw.at) {
      const [h, m] = nw.at.split(':').map(Number), t = new Date(); t.setHours(h, m || 0, 0, 0);
      if (Math.abs(Date.now() - t.getTime()) < 20 * 60000) { nightWatchRun(); return; }
    }
    bringBack();
  });
});
app.on('will-quit', () => { try { svc.flush(); } catch (e) {} try { storefront.flush(); } catch (e) {} try { pcctl.stop(); remote.stop(); } catch (e) {} globalShortcut.unregisterAll(); if (stopGuide) stopGuide(); if (winh) winh.stop(); processes.stopAll(); if (dlWatch) dlWatch.stop(); });
app.on('window-all-closed', () => app.quit());
