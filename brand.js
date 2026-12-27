// JOYRYX brand settings in one place: the name, the icon, and the names of the folders it makes for you.
// Folders: if a folder from before the rename exists (for example "Rally ROMs"), JOYRYX keeps using it,
// so nothing you saved there moves or disappears. New installs get the JOYRYX names.
// Internal IDs are not renamed on purpose (the rally-plugin:// address, the plugin SDK's Rally alias,
// app-data folder, saved settings keys, the store sign-in partition, scheduled task names): changing them
// would sign people out of stores, lose settings or break plugins.
const fs = require('fs');
const path = require('path');
const os = require('os');

const NAME = 'JOYRYX';          // the official mark and window title
const PROSE = 'Joyryx';         // in sentences
const ICON = path.join(__dirname, 'ui', 'brand', 'joyryx.ico');
const ICON_PNG = path.join(__dirname, 'ui', 'brand', 'joyryx-256.png');
const LEGACY = 'Rally';

// "Documents" + "ROMs" gives Documents\JOYRYX ROMs, or Documents\Rally ROMs if that one already exists.
function folder(base, what) {
  const legacy = path.join(base, LEGACY + ' ' + what);
  try { if (fs.existsSync(legacy)) return legacy; } catch (e) {}
  return path.join(base, NAME + ' ' + what);
}
const home = (sub) => path.join(os.homedir(), sub);
const capturesDir = () => folder(home('Pictures'), 'Captures');
const romsDir = () => folder(home('Documents'), 'ROMs');
const addonsDir = (documents) => folder(documents || home('Documents'), 'Add-ons');

// Moves JOYRYX's own app-data folder from %APPDATA%\rally-prototype to %APPDATA%\JOYRYX the first time
// the renamed app starts. Settings, saved preferences and store sign-ins all live there and move with it.
// Must run before Electron touches the app-data folder (top of main.js). If the move can't be done
// (for example a file is locked), JOYRYX keeps using the old folder, so nothing is lost.
function moveUserData(app) {
  const appData = app.getPath('appData');
  const oldDir = path.join(appData, 'rally-prototype'), newDir = path.join(appData, NAME);
  let dir = newDir;
  try {
    if (!fs.existsSync(newDir) && fs.existsSync(oldDir)) fs.renameSync(oldDir, newDir);
  } catch (e) { dir = oldDir; }
  app.setPath('userData', dir);
  // The store browser's sign-ins: Partitions\rally-web becomes Partitions\joyryx-web
  try {
    const parts = path.join(dir, 'Partitions'), a = path.join(parts, 'rally-web'), b = path.join(parts, 'joyryx-web');
    if (fs.existsSync(a) && !fs.existsSync(b)) fs.renameSync(a, b);
  } catch (e) {}
  // RetroArch settings files JOYRYX writes: rally-retroarch*.cfg becomes joyryx-retroarch*.cfg
  try {
    for (const n of fs.readdirSync(dir)) if (/^rally-.*\.cfg$/i.test(n)) { const to = path.join(dir, n.replace(/^rally-/i, 'joyryx-')); if (!fs.existsSync(to)) fs.renameSync(path.join(dir, n), to); }
  } catch (e) {}
  return dir;
}

// Saved paths that pointed into a renamed folder (Documents\Rally ROMs -> Documents\JOYRYX ROMs, and so on)
function fixPath(p) {
  if (typeof p !== 'string' || !/rally/i.test(p)) return p;
  const swapped = p.replace(/([\\/])Rally (ROMs|Captures|Add-ons)(?=[\\/]|$)/gi, '$1' + NAME + ' $2').replace(/([\\/])Rally Prototype 0\.1([\\/])Rally Prototype(?=[\\/]|$)/gi, '$1' + NAME + '$2' + NAME);
  if (swapped === p) return p;
  try { if (!fs.existsSync(p) && fs.existsSync(swapped)) return swapped; } catch (e) {}
  return p;
}
function fixPaths(v) {
  if (typeof v === 'string') return fixPath(v);
  if (Array.isArray(v)) return v.map(fixPaths);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = fixPaths(v[k]); return o; }
  return v;
}

// ROM game IDs come from the file's path. Keep IDs the same after Rally ROMs became JOYRYX ROMs,
// so play time, favorites and custom art stay with each game.
const stableRomPath = (p) => String(p).replace(/([\\/])JOYRYX ROMs(?=[\\/])/i, '$1Rally ROMs');

// How Windows should start JOYRYX (startup entry, desktop shortcut): the installed app is one .exe;
// the source version runs electron.exe with this folder.
function launchArgs(app) { return app && app.isPackaged ? '' : '"' + __dirname + '"'; }
function launchCmd(app) { const a = launchArgs(app); return '"' + process.execPath + '"' + (a ? ' ' + a : ''); }

module.exports = { launchArgs, launchCmd, NAME, PROSE, ICON, ICON_PNG, LEGACY, folder, capturesDir, romsDir, addonsDir, moveUserData, fixPath, fixPaths, stableRomPath };
