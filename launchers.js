// More launchers for Joyryx: EA app, Battle.net and Xbox (Microsoft Store) games, GOG games you own
// but haven't installed, and one-press installs of the launchers themselves through winget
// (Windows' own package manager, which downloads each launcher from its maker).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }
function readText(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; } }
const PF = process.env.ProgramFiles || 'C:\\Program Files', PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');

function regQuery(key) {
  return new Promise((resolve) => execFile('reg', ['query', key, '/s'], { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (err, out) => resolve(err ? '' : out)));
}
function parseReg(out) {
  const res = []; let cur = null;
  for (const line of out.split(/\r?\n/)) {
    if (/^HKEY_/.test(line)) { cur = { key: line.trim(), values: {} }; res.push(cur); continue; }
    const m = line.match(/^\s{4}(.+?)\s{4}(REG_\w+)\s{4}(.*)$/);
    if (m && cur) cur.values[m[1]] = m[3];
  }
  return res;
}
async function uninstallEntries() {
  const keys = ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall'];
  const outs = await Promise.all(keys.map(regQuery));
  return outs.flatMap((o) => parseReg(o)).filter((e) => e.values.DisplayName);
}

// ----- EA app -----
// EA games keep an __Installer\installerdata.xml with the content ID the EA app launches them by.
async function scanEA(entries) {
  const games = [];
  for (const e of entries) {
    const v = e.values;
    if (!/electronic arts|ea swiss/i.test(v.Publisher || '') || /^EA app$|EA Desktop|Origin$/i.test(v.DisplayName)) continue;
    const dir = (v.InstallLocation || '').replace(/^"|"$/g, '');
    if (!dir || !exists(dir)) continue;
    const xml = readText(path.join(dir, '__Installer', 'installerdata.xml'));
    const cid = (xml.match(/<contentID>\s*([^<\s]+)\s*<\/contentID>/i) || [])[1];
    games.push({
      id: 'ea-' + (cid || v.DisplayName.replace(/\W+/g, '').toLowerCase()), launcher: 'ea', title: v.DisplayName.replace(/\s*\(.*?\)\s*$/, ''), installDir: dir,
      launch: cid ? { type: 'uri', uri: 'origin2://game/launch?offerIds=' + encodeURIComponent(cid) + '&autoDownload=1' } : { type: 'uri', uri: 'origin2://' },
      minutes: 0, lastPlayed: 0, art: {}
    });
  }
  return { found: exists(path.join(PF, 'Electronic Arts', 'EA Desktop', 'EA Desktop', 'EADesktop.exe')), games };
}

// ----- Battle.net -----
// Battle.net opens a game by its product code. Unknown games open the Battle.net app instead.
const BNET = [[/^world of warcraft$/i, 'WoW'], [/diablo iv/i, 'Fen'], [/diablo iii/i, 'D3'], [/diablo ii.*resurrected/i, 'OSI'], [/overwatch/i, 'Pro'], [/hearthstone/i, 'WTCG'],
  [/heroes of the storm/i, 'Hero'], [/starcraft ii/i, 'S2'], [/^starcraft$|starcraft remastered/i, 'S1'], [/warcraft iii/i, 'W3']];
async function scanBnet(entries) {
  const games = [];
  for (const e of entries) {
    const v = e.values;
    if (!/blizzard/i.test(v.Publisher || '') || /^battle\.net$/i.test(v.DisplayName)) continue;
    const dir = (v.InstallLocation || '').replace(/^"|"$/g, '');
    const code = (BNET.find(([re]) => re.test(v.DisplayName)) || [])[1];
    games.push({
      id: 'bnet-' + (code || v.DisplayName.replace(/\W+/g, '').toLowerCase()), launcher: 'bnet', title: v.DisplayName, installDir: dir && exists(dir) ? dir : '',
      launch: { type: 'uri', uri: code ? 'battlenet://' + code : 'battlenet://' }, needsPick: !code,
      minutes: 0, lastPlayed: 0, art: {}
    });
  }
  return { found: exists(path.join(PF86, 'Battle.net', 'Battle.net Launcher.exe')) || exists(path.join(PF86, 'Battle.net', 'Battle.net.exe')), games };
}

// ----- Xbox app / Microsoft Store games -----
// PC Game Pass and Store games are packages with a MicrosoftGame.config. They start through Windows' app list.
const XBOX_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$out = @()
foreach ($p in Get-AppxPackage) {
  if (-not $p.InstallLocation) { continue }
  $cfg = Join-Path $p.InstallLocation 'MicrosoftGame.config'
  if (-not (Test-Path $cfg)) { continue }
  [xml]$x = Get-Content $cfg
  $name = $x.Game.ShellVisuals.DefaultDisplayName
  if (-not $name -or $name -like 'ms-resource*') { $name = $p.Name }
  $exe = @($x.Game.ExecutableList.Executable)[0].Name
  $app = (Get-AppxPackageManifest $p).Package.Applications.Application | Select-Object -First 1
  $out += [pscustomobject]@{ name = $name; family = $p.PackageFamilyName; app = $app.Id; dir = $p.InstallLocation; exe = $exe }
}
$gaming = [bool](Get-AppxPackage -Name Microsoft.GamingApp)
ConvertTo-Json -InputObject @{ games = $out; app = $gaming } -Compress -Depth 4
`;
function scanXbox() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve({ found: false, games: [] });
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', XBOX_PS], { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 45000 }, (err, out) => {
      let j = null; try { j = JSON.parse(String(out || '').trim()); } catch (e) {}
      if (!j) return resolve({ found: false, games: [] });
      const list = Array.isArray(j.games) ? j.games : (j.games ? [j.games] : []);
      const games = list.filter((g) => g.family && g.app).map((g) => ({
        id: 'xbox-' + g.family, launcher: 'xbox', title: g.name, installDir: g.dir, exeName: g.exe || '',
        launch: { type: 'exe', exe: path.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), args: ['shell:AppsFolder\\' + g.family + '!' + g.app], cwd: g.dir, track: g.exe || '' },
        minutes: 0, lastPlayed: 0, art: {}
      }));
      resolve({ found: !!j.app, games });
    });
  });
}

// ----- GOG games you own (needs you signed in to gog.com in Joyryx's store browser) -----
async function gogOwned(ses) {
  try {
    const u = await (await ses.fetch('https://embed.gog.com/userData.json')).json();
    if (!u || !u.isLoggedIn) return { signedIn: false, games: [] };
    const o = await (await ses.fetch('https://embed.gog.com/user/data/games')).json();
    const ids = (o && o.owned) || [];
    const games = [];
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      try {
        const r = await (await ses.fetch('https://api.gog.com/products?ids=' + chunk.join(','))).json();
        (Array.isArray(r) ? r : []).forEach((p) => { if (p && p.title && p.game_type !== 'dlc') games.push({ id: String(p.id), title: p.title, image: p.images && p.images.logo2x ? 'https:' + p.images.logo2x : '' }); });
      } catch (e) {}
    }
    return { signedIn: true, user: u.username || '', games };
  } catch (e) { return { signedIn: false, games: [], error: e.message }; }
}

// ----- Launchers: is it installed, and install it with winget -----
const APPS = {
  steam: { winget: 'Valve.Steam', paths: [path.join(PF86, 'Steam', 'steam.exe')] },
  epic: { winget: 'EpicGames.EpicGamesLauncher', paths: [path.join(PF86, 'Epic Games', 'Launcher', 'Portal', 'Binaries', 'Win64', 'EpicGamesLauncher.exe'), path.join(PF, 'Epic Games', 'Launcher', 'Portal', 'Binaries', 'Win64', 'EpicGamesLauncher.exe')] },
  gog: { winget: 'GOG.Galaxy', paths: [path.join(PF86, 'GOG Galaxy', 'GalaxyClient.exe')] },
  ea: { winget: 'ElectronicArts.EADesktop', paths: [path.join(PF, 'Electronic Arts', 'EA Desktop', 'EA Desktop', 'EADesktop.exe')] },
  ubi: { winget: 'Ubisoft.Connect', paths: [path.join(PF86, 'Ubisoft', 'Ubisoft Game Launcher', 'UbisoftConnect.exe')] },
  bnet: { winget: 'Blizzard.BattleNet', paths: [path.join(PF86, 'Battle.net', 'Battle.net Launcher.exe'), path.join(PF86, 'Battle.net', 'Battle.net.exe')], extra: ['--location', path.join(PF86, 'Battle.net')] },
  xbox: { winget: '9MV0B5HZVK9Z', source: 'msstore', appx: 'Microsoft.GamingApp' },
  discord: { winget: 'Discord.Discord', paths: [path.join(LOCAL, 'Discord', 'Update.exe')] }
};
function appxInstalled(name) {
  return new Promise((resolve) => execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'if (Get-AppxPackage -Name ' + name + ') { "yes" }'], { windowsHide: true, timeout: 20000 }, (e, out) => resolve(/yes/.test(String(out || '')))));
}
async function status() {
  const out = {};
  for (const [id, a] of Object.entries(APPS)) out[id] = a.appx ? (process.platform === 'win32' ? await appxInstalled(a.appx) : false) : a.paths.some(exists);
  return out;
}
function hasWinget() {
  return new Promise((resolve) => execFile('winget', ['--version'], { windowsHide: true, timeout: 15000 }, (e, out) => resolve(!e && /v\d/.test(String(out || '')))));
}
// Installs a launcher. Some installers still show Windows' permission prompt, which needs one press of
// Yes (controller mouse mode can do it).
const running = {};
function install(id, onProgress) {
  const a = APPS[id];
  if (!a) return Promise.resolve({ error: 'unknown launcher' });
  if (running[id]) return Promise.resolve({ error: 'already installing' });
  return hasWinget().then((ok) => new Promise((resolve) => {
    if (!ok) return resolve({ error: 'nowinget' });
    const args = ['install', '--id', a.winget, '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'];
    if (a.source) args.push('--source', a.source);
    if (a.extra) args.push(...a.extra);
    const p = spawn('winget', args, { windowsHide: true });
    running[id] = p;
    let last = '', buf = '';
    const feed = (d) => {
      buf += d.toString('utf8');
      const parts = buf.split(/[\r\n]+/); buf = parts.pop();
      for (const line of parts) {
        const t = line.replace(/[\u2580-\u259f\u2500-\u257f]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t || t === last) continue; last = t;
        const pct = t.match(/(\d{1,3})\s?%/), mb = t.match(/([\d.]+)\s?(KB|MB|GB)\s*\/\s*([\d.]+)\s?(KB|MB|GB)/i);
        let percent = pct ? Number(pct[1]) : null;
        if (percent == null && mb) { const k = { KB: 1, MB: 1024, GB: 1048576 }; percent = Math.round((Number(mb[1]) * k[mb[2].toUpperCase()]) / (Number(mb[3]) * k[mb[4].toUpperCase()]) * 100); }
        const stage = /download/i.test(t) ? 'Downloading' : /install/i.test(t) ? 'Installing' : /verif|hash/i.test(t) ? 'Checking the download' : '';
        onProgress && onProgress({ id, line: t.slice(0, 120), percent, stage });
      }
    };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('error', (e) => { delete running[id]; resolve({ error: e.message }); });
    p.on('exit', (code) => { delete running[id]; resolve(code === 0 || code === -1978335189 ? { ok: true } : { error: 'winget stopped (code ' + code + ')', code }); });
  }));
}
function cancel(id) { if (running[id]) { running[id].kill(); delete running[id]; return true; } return false; }

module.exports = { uninstallEntries, scanEA, scanBnet, scanXbox, gogOwned, status, install, cancel, hasWinget, APPS };
