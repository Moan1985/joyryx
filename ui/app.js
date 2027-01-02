/* Joyryx 0.2 prototype: controller-first dashboard for the games on this PC, with Quick Tune, Guide wheel,
   friends, customize, settings, accounts and Rest mode. */
(function () {
  'use strict';
  const R = window.rally; // internal bridge name, kept from before the rename (see brand.js)
  // Official JOYRYX artwork, in one place. Use these files; never type the logo as text.
  const BRAND = { name: 'JOYRYX', prose: 'Joyryx', logo: 'brand/joyryx-horizontal-solar-ember.svg', logoMono: 'brand/joyryx-horizontal-solar-ember.svg', symbol: 'brand/joyryx-symbol-warm-white.svg', symbolMono: 'brand/joyryx-symbol-white.svg', boot: 'brand/joyryx-boot-4k.svg', video: 'brand/joyryx-startup-1080p.mp4' };
  const reducedMotion = () => !!(P.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Any picture that fails to load tries its backups (data-fb, separated by |), then hides itself, so a missing
  // store image never shows as a broken-picture icon anywhere in JOYRYX.
  window.addEventListener('error', (e) => {
    const t = e.target; if (!t || t.tagName !== 'IMG') return;
    const fb = (t.getAttribute('data-fb') || '').split('|').filter((x) => x && x !== t.getAttribute('src'));
    if (fb.length) { t.setAttribute('data-fb', fb.slice(1).join('|')); t.src = fb[0]; } else t.classList.add('imgDead');
  }, true);
  // lists and menus wrap round: up on the first item goes to the last, down on the last goes to the first
  const wrap = (i, d, n) => (n > 0 ? (((i + d) % n) + n) % n : 0);

  // ---------- constants ----------
  const LAUNCHERS = { all: { t: 'All', c: '#EEF1F6' }, steam: { t: 'Steam', c: '#5AA9F0' }, epic: { t: 'Epic', c: '#D6D9DE' }, gog: { t: 'GOG', c: '#B98CFF' }, ubi: { t: 'Ubisoft', c: '#7C9BFF' }, ea: { t: 'EA app', c: '#FF6B6B' }, bnet: { t: 'Battle.net', c: '#38C3FF' }, xbox: { t: 'Xbox', c: '#3FB950' }, own: { t: 'Not installed', c: '#8C97A5' }, emu: { t: 'Emulators', c: '#FF6BD6' }, plugin: { t: 'From plugins', c: '#FFD166' } };
  const ACCOUNTS = [
    { id: 'steam', t: 'Steam', c: '#5AA9F0', open: 'steam://open/main', get: 'https://store.steampowered.com/about/', login: 'https://store.steampowered.com/login/', store: 'https://store.steampowered.com/' },
    { id: 'xbox', t: 'Xbox app', c: '#3FB950', open: 'xbox:', get: 'https://www.xbox.com/apps/xbox-app-for-pc', login: 'https://account.xbox.com/', store: 'https://www.xbox.com/games/store' },
    { id: 'epic', t: 'Epic Games', c: '#D6D9DE', open: 'com.epicgames.launcher://store', get: 'https://store.epicgames.com/download', login: 'https://www.epicgames.com/id/login', store: 'https://store.epicgames.com/' },
    { id: 'gog', t: 'GOG Galaxy', c: '#B98CFF', open: 'goggalaxy://openGalaxyClient', get: 'https://www.gog.com/galaxy', login: 'https://www.gog.com/account', store: 'https://www.gog.com/' },
    { id: 'ea', t: 'EA app', c: '#FF6B6B', open: 'origin2://', get: 'https://www.ea.com/ea-app', login: 'https://myaccount.ea.com/', store: 'https://www.ea.com/games' },
    { id: 'bnet', t: 'Battle.net', c: '#38C3FF', open: 'battlenet://', get: 'https://download.battle.net/', login: 'https://account.battle.net/', store: 'https://shop.battle.net/' },
    { id: 'ubi', t: 'Ubisoft Connect', c: '#7C9BFF', open: 'uplay://', get: 'https://ubisoftconnect.com/', login: 'https://account.ubisoft.com/', store: 'https://store.ubisoft.com/' }
  ];
  const GLYPHS = [{ a: 'A', b: 'B', x: 'X', y: 'Y' }, { a: '✕', b: '○', x: '□', y: '△' }, { a: 'B', b: 'A', x: 'Y', y: 'X' }];
  // Index 0 is the default. Solar Ember replaced Mint as the default with the JOYRYX rename; Mint moved to the end
  // so anyone who picked Sky, Violet or Ember keeps their color.
  const ACCENTS = [['Solar Ember', '#FF6542'], ['Sky', '#59C8FF'], ['Violet', '#C792FF'], ['Ember', '#FF8A4C'], ['Mint', '#5CF2C4'], ['Warm gold', '#FFCB70']];
  const BGS = [['Game art', ''], ['Aurora', 'linear-gradient(120deg,#0b1f3a 0%,#123d4a 30%,#1d6b5a 50%,#2b2a6b 75%,#0a0d1c 100%)'],
    ['Nebula', 'radial-gradient(circle at 30% 40%, #5a2a8a 0, transparent 40%), radial-gradient(circle at 75% 30%, #1d4f8f 0, transparent 45%), radial-gradient(circle at 60% 85%, #8a2a5a 0, transparent 40%), #07060f'],
    ['Midnight', 'radial-gradient(circle at 50% 0%, #1c2436 0, #06080C 65%)']];
  const TUNE_CATS = ['Performance', 'Gaming', 'Privacy', 'Debloat', 'Power'];
  const BOOST = ['p1', 'p2', 'g1', 'g2', 'g4'];
  const ICONS = {
    addons: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7',
    files: 'M3 6h6l2 2h10v11H3z',
    discord: 'M7 8c3-1.5 7-1.5 10 0M7 16c3 1.5 7 1.5 10 0M8 8l-2 8M16 8l2 8M9.5 12.5h.01M14.5 12.5h.01',
    ideas: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z',
    mouse: 'M12 3a6 6 0 0 1 6 6v6a6 6 0 0 1-12 0V9a6 6 0 0 1 6-6zM12 3v6',
    handoff: 'M3 5h12v8H3zM9 19h12v-8M15 13l3 3-3 3',
    guestexit: 'M15 3h4v18h-4M10 17l5-5-5-5M15 12H3',
    control: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M16 4v4M10 10v4M18 16v4',
    power: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0',
    friends: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM21 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
    tune: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
    shot: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    hud: 'M3 12h4l3 7 4-14 3 7h4',
    custom: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15.5 9h.01',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12a7 7 0 0 0 .1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6A7 7 0 0 0 19 12z',
    desktop: 'M3 4h18v12H3zM8 20h8M12 16v4',
    rest: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    downloads: 'M12 4v11M7 10l5 5 5-5M4 20h16',
    library: 'M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 14-4-1z',
    store: 'M4 7h16l-1.5 12h-13zM9 7V5a3 3 0 0 1 6 0v2',
    emu: 'M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L14 14h-4l-1.6 1.8A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M15.5 12h.01M17.5 13.5h.01',
    key: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7zM16 10h.01'
  };
  const WHEEL = [
    { id: 'friends', t: 'Friends', d: 'See who is online and jump into their game' },
    { id: 'addons', t: 'Themes & plugins', d: 'Change the look, add features, download from the community' },
    { id: 'tune', t: 'Quick Tune', d: 'Windows tweaks, right from the couch' },
    { id: 'shot', t: 'Screenshot', d: 'Save what is on screen to your Captures folder in Pictures' },
    { id: 'hud', t: 'Perf HUD', d: 'Show CPU, GPU and RAM over your game' },
    { id: 'custom', t: 'Customize', d: 'Artwork, background and accent color' },
    { id: 'settings', t: 'Settings', d: 'Console mode, display, controllers, account' },
    { id: 'desktop', t: 'Desktop', d: 'Switch to the Windows desktop. Press Guide or Ctrl+Alt+R to come back.' },
    { id: 'rest', t: 'Rest mode', d: 'Put the PC to sleep. Your game waits where you left it.' },
    { id: 'downloads', t: 'Downloads', d: 'See what is downloading and installing' },
    { id: 'files', t: 'Files', d: 'Browse your PC, ROMs, pictures and videos with the controller' },
    { id: 'control', t: 'Control Center', d: 'TV mode, sound, Bluetooth, Wi-Fi, phone remote and more' },
    { id: 'discord', t: 'Discord', d: 'Voice chat: join, mute, deafen, start a party' },
    { id: 'ideas', t: 'Play ideas', d: 'Quick play, backlog roulette, party queue' },
    { id: 'mouse', t: 'Controller mouse', d: 'Use any Windows app with the controller' },
    { id: 'power', t: 'Power', d: 'Shut down, restart, sleep timer and more' }
  ];

  // ---------- state ----------
  const S = {
    games: [], found: {}, tabs: ['all'], L: 0, f: 0, loading: true,
    running: null, launching: null, pending: null, fav: load('rally.fav', {}),
    padName: null, autoPrompts: 0, focused: true,
    panel: null, sheet: false, ov: null,
    tw: { list: [], state: null, pend: {}, cat: 0, row: 0, loading: false, busy: false },
    fr: { list: null, error: null, loading: false, row: 0 },
    view: 'home', hr: 0, hc: [0, 0, 0], emu: [], emuInfo: null, sys: 0, hdr: { on: false, i: 0 }, owned: [], ownedErr: null, dl: [], br: { open: false }, kb: { row: 0, col: 0, shift: false, page: 0 },
    cu: { row: 0, col: 0 }, info: {}, cfg: {}, stats: null, wheelFromGame: false, limitWarned: false,
    tab: 'home' // top-level page: home, discover, playroom, journey, command, workshop, arcade, social (ui/pages.js)
  };
  const FRESH_USER = (() => { try { return !localStorage.getItem('rally.prefs'); } catch (e) { return false; } })();
  const P = Object.assign({ accent: 0, bg: 0, calm: false, intro: true, sfx: true, vib: true, prompts: 'auto', sleepAfterGame: false, playLimit: 0, hud: false, art: {} }, load('rally.prefs', {}));
  const saveP = () => save('rally.prefs', P);

  // ---------- helpers ----------
  function hue(t) { let h = 0; for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
  function grad(t) { const h = hue(t); return 'linear-gradient(160deg, hsl(' + h + ' 45% 30%), hsl(' + ((h + 40) % 360) + ' 50% 9%))'; }
  function glowOf(t) { return 'hsl(' + hue(t) + ' 85% 65%)'; }
  function artOf(g) { return Object.assign({}, g.art || {}, (P.art && P.art[g.id]) || {}); }
  function hours(min) { if (!min) return null; const h = min / 60; return h < 10 ? h.toFixed(1) + ' h' : Math.round(h).toLocaleString() + ' h'; }
  function ago(ms) {
    if (!ms) return null;
    const d = Math.floor((Date.now() - ms) / 86400000);
    if (d <= 0) return 'today'; if (d === 1) return 'yesterday'; if (d < 7) return d + ' days ago';
    if (d < 30) return Math.floor(d / 7) + (d < 14 ? ' week ago' : ' weeks ago'); if (d < 365) return Math.floor(d / 30) + (d < 60 ? ' month ago' : ' months ago');
    return 'over a year ago';
  }
  function clock(ms) { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
  function sysTabs() { return ['all'].concat((S.emuInfo ? S.emuInfo.systems : []).map((x) => x.id).filter((id) => S.emu.some((g) => g.system === id))).concat(collections().map((c) => c.id)); }
  function list() {
    const tab = S.tabs[S.L];
    if (tab === 'emu') { const st = sysTabs()[S.sys] || 'all'; if (st.startsWith('c:')) { const c = collections().find((x) => x.id === st); const l = c ? S.emu.filter(c.test) : []; return c && c.sort ? l.sort(c.sort) : l; } return S.emu.filter((g) => st === 'all' || g.system === st); }
    if (tab === 'own') return S.owned;
    if (tab === 'all') return S.games.concat(S.emu);
    return S.games.filter((g) => g.launcher === tab);
  }
  function recents() { return S.games.concat(S.emu.filter((g) => g.lastPlayed)).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || a.title.localeCompare(b.title)).slice(0, 12); }
  function sel() {
    if (S.view === 'lib') { const l = list(); return l[Math.min(S.f, l.length - 1)]; }
    const r = recents(); return r[Math.min(S.hc[0], r.length - 1)];
  }
  const DOCK = [['library', 'Library'], ['store', 'Store'], ['friends', 'Friends'], ['emu', 'Retro']];
  const MONO = { all: '★', steam: 'S', xbox: 'X', epic: 'E', gog: 'G', ea: 'EA', bnet: 'B', ubi: 'U', emu: '◆' };
  // Launcher icons: the launcher's own app icon, read from its installed program (see artkit.js).
  // A launcher that isn't installed gets a plain symbol instead of a letter.
  S.lnIcons = {};
  const LN_SYM = { all: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z', emu: 'M6 9h12a4 4 0 0 1 0 8c-1.5 0-2.3-1-3-2H9c-.7 1-1.5 2-3 2a4 4 0 0 1 0-8zM8 11v4M6 13h4M15.5 12.5h.01M17.5 14h.01', store: 'M4 6h16v13H4zM4 10h16M9 14l2 2 4-4' };
  function lnIcon(ln) {
    const src = S.lnIcons[ln.id];
    if (src) return '<span class="lnIco img"><img src="' + esc(src) + '" alt=""></span>';
    const d = LN_SYM[ln.id] || LN_SYM.store;
    return '<span class="lnIco" style="background:' + ln.c + '"><svg viewBox="0 0 24 24" aria-hidden="true"' + (ln.id === 'all' ? ' class="fill"' : '') + '><path d="' + d + '"/></svg></span>';
  }
  async function loadLnIcons(refresh) {
    if (!R.launcherIcons) return;
    try { const r = await R.launcherIcons(refresh); if (r && JSON.stringify(r) !== JSON.stringify(S.lnIcons)) { S.lnIcons = r; shelfKey = ''; renderShelf(); } } catch (e) {}
  }
  function lnList() {
    return [{ id: 'all', t: 'All games', c: ACCENTS[P.accent][1] }, { id: 'emu', t: 'Emulators', c: LAUNCHERS.emu.c }].concat(ACCOUNTS.map((a) => ({ id: a.id, t: a.t, c: a.c, soon: a.soon })))
      .map((l) => Object.assign(l, { n: l.id === 'all' ? S.games.length + S.emu.length : (l.id === 'emu' ? S.emu.length : S.games.filter((g) => g.launcher === l.id).length) }));
  }
  // Home rows: -2 quick bar (top right), -1 hero buttons and the library panel, 0 Jump back in, 1 shortcut cards, 2 launchers
  function rowLen(r) { if (r === -2) return QBAR.length; if (r === -1) return heroItems().length; return r === 0 ? recents().length : (r === 1 ? DOCK.length : lnList().length); }
  function heroItems() { return P.studio && P.studio.hide && P.studio.hide.side ? ['play', 'details'] : ['play', 'details', 'stats']; }
  // Dashboard Studio (Workshop) can hide Home sections; navigation skips them
  function homeRowHidden(r) { const h = (P.studio && P.studio.hide) || {}; return (r === -1 && h.hero) || (r === 0 && h.recent) || (r === 1 && h.dock) || (r === 2 && h.launchers); }
  function heroAct(i) {
    const id = heroItems()[i], g = sel();
    if (id === 'stats') { sfx('ok'); doAction('library'); return; }
    if (!g) return;
    sfx('ok');
    if (id === 'details') openDetail(g); else tryPlay(g);
  }
  function openLauncher(l) {
    if (l.id === 'emu') { openTab('emu'); return; }
    if (l.id !== 'all' && !l.n) { openLsetup(l.id); return; }
    openTab(l.id);
  }
  function openTab(id) {
    S.L = Math.max(0, S.tabs.indexOf(id)); S.f = 0; S.view = 'lib'; S.hdr.on = id === 'emu' && !list().length; S.hdr.i = 0; sfx('ok'); renderAll();
  }
  function buildTabs() {
    S.tabs = ['all'].concat(['steam', 'epic', 'gog', 'ubi'].filter((k) => S.games.some((g) => g.launcher === k)));
    if (S.games.some((g) => g.launcher === 'plugin')) S.tabs.push('plugin');
    if (S.owned.length) S.tabs.push('own');
    S.tabs.push('emu');
    S.L = Math.min(S.L, S.tabs.length - 1);
  }
  function byId(id) { return S.games.find((g) => g.id === id) || S.emu.find((g) => g.id === id) || S.owned.find((g) => g.id === id); }
  function prompts() { return P.prompts === 'auto' ? S.autoPrompts : P.prompts; }
  function glyph(k) { return '<span class="g ' + k + '">' + esc(GLYPHS[prompts()][k]) + '</span>'; }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  let toastT;
  function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 3800); }

  // soft interface sounds
  let actx = null;
  function sfx(kind) {
    if (!P.sfx) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      const f = { move: 520, ok: 760, back: 380, tick: 900 }[kind] || 600;
      o.frequency.value = f; o.type = 'sine'; g.gain.value = 0.0001;
      o.connect(g); g.connect(actx.destination); const t = actx.currentTime;
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.start(t); o.stop(t + 0.1);
    } catch (e) {}
  }

  function applyLook() {
    if (typeof themeOn !== 'undefined' && themeOn && themeOn.colors && themeOn.colors.accent && !P.accentOverTheme) document.documentElement.style.removeProperty('--accent');
    else document.documentElement.style.setProperty('--accent', ACCENTS[P.accent][1]);
    document.body.classList.toggle('calm', !!P.calm);
  }

  // ---------- dashboard rendering ----------
  function renderPills() {
    const nav = $('pills');
    nav.querySelectorAll('.pill').forEach((p) => p.remove());
    S.tabs.forEach((id, i) => {
      const L = LAUNCHERS[id], n = id === 'all' ? S.games.length + S.emu.length : (id === 'emu' ? S.emu.length : (id === 'own' ? S.owned.length : S.games.filter((g) => g.launcher === id).length));
      const b = document.createElement('button');
      b.className = 'pill' + (i === S.L ? ' on' : '');
      b.innerHTML = '<i style="background:' + (i === S.L ? '#06100D' : L.c) + '"></i>' + esc(L.t) + ' <b>' + n + '</b>';
      b.addEventListener('click', () => { if (!S.ov && !S.panel && !S.sheet) { S.L = i; S.f = 0; S.view = 'lib'; renderAll(); } });
      nav.appendChild(b);
    });
    requestAnimationFrame(() => {
      const on = nav.querySelectorAll('.pill')[S.L], sl = $('pillSlide');
      if (on) {
        sl.style.width = on.offsetWidth + 'px'; sl.style.transform = 'translateX(' + (on.offsetLeft - 4) + 'px)';
        // when there are more launchers than fit, slide the bar so the chosen one is fully in view
        const pad = 24;
        if (on.offsetLeft - pad < nav.scrollLeft) nav.scrollLeft = Math.max(0, on.offsetLeft - pad);
        else if (on.offsetLeft + on.offsetWidth + pad > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = on.offsetLeft + on.offsetWidth + pad - nav.clientWidth;
        nav.classList.toggle('fadeL', nav.scrollLeft > 2); nav.classList.toggle('fadeR', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2);
      }
    });
  }

  let bgFront = 'bgA', bgKey = '';
  function setBackground(g) {
    const e = bgEff();
    if (bgCustomSync(e)) { document.documentElement.style.setProperty('--glow', g ? glowOf(g.title) : '#F2C46B'); return; }
    const a = g ? artOf(g) : {};
    const key = (g ? g.id : '') + '|' + e.bg + '|' + (a.hero || '') + '|' + (a.cover || '');
    if (key === bgKey) return;
    bgKey = key;
    const next = bgFront === 'bgA' ? 'bgB' : 'bgA', el = $(next);
    if (e.bg) el.style.backgroundImage = BGS[e.bg][1];
    else {
      const fallback = g ? grad(g.title) : 'none';
      el.style.backgroundImage = fallback;
      if (g && (a.hero || a.cover)) {
        const img = new Image();
        img.onload = () => { if (bgKey === key) { el.style.backgroundImage = 'url("' + img.src + '"), ' + fallback; artTone(img.src, key); } };
        img.onerror = () => { if (a.cover && img.src !== a.cover) img.src = a.cover; };
        img.src = a.hero || a.cover;
      }
    }
    $(bgFront).classList.remove('on'); el.classList.add('on'); bgFront = next;
    document.documentElement.style.setProperty('--glow', g ? glowOf(g.title) : '#F2C46B');
  }

  // Colors from the game's artwork tint the background gradients; bright art gets stronger shading behind the text
  function artTone(src, key) {
    if (!R.artTone) return;
    R.artTone(src).then((t) => {
      if (!t || bgKey !== key) return;
      const st = document.documentElement.style, mx = Math.max(t.r, t.g, t.b) || 1, k = Math.min(1.6, 200 / mx);
      st.setProperty('--tone', Math.round(t.r * k) + ',' + Math.round(t.g * k) + ',' + Math.round(t.b * k));
      st.setProperty('--shadeBoost', String(Math.max(0, Math.min(1, (t.leftLum - 0.35) / 0.4)).toFixed(2)));
      st.setProperty('--glow', 'rgb(' + Math.min(255, Math.round(t.r * k + 30)) + ',' + Math.min(255, Math.round(t.g * k + 30)) + ',' + Math.min(255, Math.round(t.b * k + 30)) + ')');
      document.body.classList.toggle('brightArt', t.leftLum > 0.5);
    }).catch(() => {});
  }
  // Hero title: the game's logo when it has one, else its name. Logos are loaded ahead of time (see preloadLogos),
  // and the old title stays up until the new logo is ready, so moving along a row never flashes the plain name first.
  const LOGO = {}; // url -> 'ok' | 'bad' | Image (loading)
  let titleFor = null, titleT;
  function loadLogo(url, done) {
    const st = LOGO[url];
    if (st === 'ok' || st === 'bad') { if (done) done(st === 'ok'); return; }
    const im = st || new Image();
    if (!st) { LOGO[url] = im; im.decoding = 'async'; im.src = url; }
    if (done) { im.addEventListener('load', () => done(true), { once: true }); im.addEventListener('error', () => done(false), { once: true }); }
    if (!st) {
      im.addEventListener('load', () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { LOGO[url] = 'ok'; }); }, { once: true });
      im.addEventListener('error', () => { LOGO[url] = 'bad'; }, { once: true });
    }
  }
  function preloadLogos(games) { games.forEach((g) => { const u = g && artOf(g).logo; if (u) loadLogo(u); }); }
  function setHeroTitle(g, a) {
    const wrap = $('heroTitleWrap'), logo = $('heroLogo'), title = $('heroTitle');
    const key = g.id + '|' + (a.logo || '');
    if (titleFor === key) return; // same game: leave it alone
    titleFor = key; clearTimeout(titleT);
    const show = (useLogo) => {
      if (titleFor !== key) return;
      clearTimeout(titleT);
      title.textContent = g.title;
      wrap.classList.toggle('long', g.title.length > 22);
      if (useLogo) { if (logo.getAttribute('src') !== a.logo) logo.src = a.logo; logo.alt = g.title; wrap.classList.add('hasLogo'); }
      else { wrap.classList.remove('hasLogo'); logo.removeAttribute('src'); }
    };
    if (!a.logo || LOGO[a.logo] === 'bad') { show(false); return; }
    if (LOGO[a.logo] === 'ok') { show(true); return; }
    loadLogo(a.logo, (ok) => show(ok));
    titleT = setTimeout(() => show(false), 900); // slow or missing logo: show the name, swap in the logo when it arrives
  }
  function renderHero() {
    const g = sel();
    setBackground(g);
    if (!g) { $('hero').style.visibility = 'hidden'; return; }
    $('hero').style.visibility = 'visible';
    const L = LAUNCHERS[g.launcher], isRun = S.running && S.running.id === g.id, a = artOf(g);
    const pals = (S.fr.list || []).filter((f) => f.state === 'game' && g.id === 'steam-' + f.appid).length;
    $('heroChips').innerHTML = '<span class="chip"><i style="background:' + L.c + '"></i>' + esc(L.t) + '</span>' +
      (S.fav[g.id] ? '<span class="chip">★ Favorite</span>' : '') + (isRun ? '<span class="chip run"><i></i>RUNNING</span>' : '') +
      (pals ? '<span class="chip">' + pals + ' friend' + (pals > 1 ? 's' : '') + ' playing now</span>' : '') +
      (noteFor(g.id) ? '<span class="chip note">Last time: ' + esc(noteFor(g.id).text.slice(0, 60)) + '</span>' : '');
    setHeroTitle(g, a);
    if (S.view === 'lib') { const l = list(); preloadLogos(l.slice(Math.max(0, S.f - 3), S.f + 5)); }
    const meta = [];
    if (hours(g.minutes)) meta.push('<span><b>' + hours(g.minutes) + '</b> played</span>');
    if (ago(g.lastPlayed)) meta.push('<span>Last played <b>' + ago(g.lastPlayed) + '</b></span>');
    if (!meta.length) meta.push('<span>Installed in ' + esc(g.installDir || 'an unknown folder') + '</span>');
    $('heroMeta').innerHTML = meta.join('');
    const hf = S.view !== 'lib' && S.hr === -1 ? S.hh || 0 : -1;
    $('heroActions').innerHTML = '<button class="btn primary heroPlay' + (hf === 0 ? ' on' : '') + '" id="playBtn">' + glyph('a') + esc(heroPlayLabel(g)) + '</button>' +
      '<button class="btn ghost heroDet' + (hf === 1 ? ' on' : '') + '" id="detBtn">' + svg(ICONS.emu) + 'Game details</button>' +
      (S.running ? '<button class="btn ghost" id="endBtn">' + glyph('x') + 'End ' + esc(byId(S.running.id).title) + '</button>' : '');
    $('playBtn').addEventListener('click', () => { if (busy()) return; if (S.view === 'lib') { press('a'); return; } S.hr = -1; S.hh = 0; heroAct(0); });
    $('detBtn').addEventListener('click', () => { if (busy()) return; const gg = sel(); if (gg) openDetail(gg); });
    $('side').classList.toggle('on', hf === 2);
    if ($('endBtn')) $('endBtn').addEventListener('click', () => press('x'));
    if (window.JXS) JXS.heroSelect(g);
  }

  function heroPlayLabel(g) {
    if (!g) return 'Play';
    if (g.notInstalled) return 'Install';
    if (S.running && S.running.id === g.id) return 'Resume';
    return S.running ? 'Switch to this game' : 'Play';
  }
  function renderSide() {
    const el = $('side');
    if (S.running) {
      const g = byId(S.running.id), a = artOf(g);
      el.innerHTML = '<div class="np">' + (a.cover ? '<img src="' + esc(a.cover) + '" alt="" style="width:46px;height:62px">' : '<span class="ph" style="width:46px;height:62px;background:' + grad(g.title) + '"></span>') +
        '<div style="flex:1;min-width:0"><span class="label live"><i></i>NOW PLAYING</span><div style="font-size:17px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(g.title) + '</div>' +
        '<div style="color:#C3CBD6;font-size:13px"><span id="sessionClock">' + clock(Date.now() - S.running.start) + '</span> · press ' + esc(GLYPHS[prompts()].x) + ' to end</div></div></div>';
      return;
    }
    const total = S.games.reduce((a, g) => a + (g.minutes || 0), 0);
    const launchers = Object.keys(S.found).filter((k) => S.found[k].count).map((k) => LAUNCHERS[k].t);
    const online = (S.fr.list || []).filter((f) => f.state !== 'offline').length;
    // a colored bar showing how the library splits across launchers
    const parts = Object.keys(LAUNCHERS).map((k) => ({ k, n: (k === 'emu' ? S.emu : S.games).filter((g) => g.launcher === k).length })).filter((p) => p.n);
    const all = parts.reduce((a, p) => a + p.n, 0) || 1;
    const week = S.games.concat(S.emu).filter((g) => g.lastPlayed && Date.now() - g.lastPlayed < 7 * 864e5).length;
    el.innerHTML = '<span class="label">YOUR LIBRARY</span>' +
      '<div class="row"><span class="big">' + (S.games.length + S.emu.length) + ' games</span><b>' + esc(launchers.join(', ') || 'no launchers yet') + '</b></div>' +
      (parts.length ? '<div class="libBar">' + parts.map((p) => '<i title="' + esc(LAUNCHERS[p.k].t) + '" style="flex:' + p.n + ';background:' + LAUNCHERS[p.k].c + '"></i>').join('') + '</div>' +
        '<div class="libKey">' + parts.slice(0, 4).map((p) => '<span><i style="background:' + LAUNCHERS[p.k].c + '"></i>' + esc(LAUNCHERS[p.k].t) + ' ' + p.n + '</span>').join('') + '</div>' : '') +
      '<div class="row sep"><span>Steam playtime <b>' + (hours(total) || '—') + '</b></span>' + (S.fr.list ? '<span><b>' + online + '</b> friend' + (online === 1 ? '' : 's') + ' online</span>' : '<span><b>' + week + '</b> played this week</span>') + '</div>' +
      '<div class="sideHint">' + glyph('a') + 'Open your library</div>';
    if (!el.dataset.wired) { el.dataset.wired = '1'; el.addEventListener('click', () => { if (busy() || S.running) return; S.hr = -1; S.hh = 2; heroAct(2); }); }
  }

  let shelfKey = '';
  function coverHtml(g, cls, i) {
    const a = artOf(g);
    return '<button class="' + cls + '" data-i="' + i + '" aria-label="' + esc(g.title) + '">' +
      '<span class="ph" style="background:' + grad(g.title) + '">' + esc(g.title) + '</span>' +
      (a.cover ? '<img src="' + esc(a.cover) + '" data-alt="' + esc(a.coverAlt || '') + '" alt="">' : '') +
      '<span class="dot" style="background:' + (LAUNCHERS[g.launcher] || { c: '#888' }).c + '"></span>' +
      (S.fav[g.id] ? '<span class="star">★</span>' : '') + (S.running && S.running.id === g.id ? '<span class="badge">PLAYING</span>' : '') +
      (g.notInstalled ? '<span class="badge inst">' + esc(dlFor(g) ? dlFor(g).pct + '%' : 'INSTALL') + '</span>' : '') +
      (g.launcher === 'emu' ? '<span class="sysb">' + esc(g.systemName) + '</span>' : '') +
      '<span class="shine"></span></button>';
  }
  function dlFor(g) { return S.dl.find((d) => d.id === g.id && d.status !== 'Ready to play'); }
  function imgFallback(root) {
    root.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => {
      const alt = img.getAttribute('data-alt');
      if (alt && img.src !== alt) img.src = alt; else img.remove();
    }));
  }
  function busy() { return S.ov || S.panel || S.sheet; }
  function renderShelf() {
    document.body.classList.toggle('view-home', S.view !== 'lib');
    document.body.classList.toggle('view-lib', S.view === 'lib');
    const l = list(), R0 = recents(), LN = lnList();
    const key = S.view + ':' + S.L + ':' + S.sys + ':' + S.dl.map((d) => d.id + d.pct).join(',') + ':' + l.map((g) => g.id).join(',') + ':' + R0.map((g) => g.id).join(',') + ':' + Object.keys(S.fav).filter((k) => S.fav[k]).join(',') + ':' +
      (S.running ? S.running.id : '') + ':' + JSON.stringify(P.art) + ':' + P.accent + ':' + (S.fr.list ? S.fr.list.length : '') + ':' + Object.keys(S.tw.pend).length + ':' + Object.keys(S.lnIcons).length;
    if (key !== shelfKey) {
      shelfKey = key;
      // Home: recent games
      $('recentTrack').innerHTML = R0.map((g, i) => coverHtml(g, 'rcard', i)).join('');
      preloadLogos(R0);
      imgFallback($('recentTrack'));
      $('recentTrack').querySelectorAll('.rcard').forEach((t) => t.addEventListener('click', () => {
        if (busy()) return; const i = +t.getAttribute('data-i');
        if (S.hr === 0 && S.hc[0] === i) openDetail(recents()[i]); else { S.hr = 0; S.hc[0] = i; renderFocus(); }
      }));
      // Home: shortcuts
      const online = (S.fr.list || []).filter((f) => f.state !== 'offline').length, act = S.dl.filter((d) => d.status !== 'Ready to play');
      const sub = {
        library: (S.games.length + S.emu.length) + ' games' + (S.owned.length ? ' · ' + S.owned.length + ' to install' : ''),
        store: act.length ? act.length + ' downloading · ' + act[0].pct + '%' : '7 stores · buy and download',
        friends: S.fr.list ? online + ' online' : (S.cfg.steamApiKey ? 'Loading…' : 'Set up in one step'),
        emu: S.emu.length ? S.emu.length + ' retro games' : 'Add your own retro games'
      };
      const art = (id) => {
        if (id === 'library') { const c = S.games.concat(S.emu).filter((g) => artOf(g).cover).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 3); return c.length ? '<span class="dkArt fan">' + c.map((g) => '<img src="' + esc(artOf(g).cover) + '" alt="">').join('') + '</span>' : ''; }
        if (id === 'friends') { const on = (S.fr.list || []).filter((f) => f.state !== 'offline' && f.avatar).slice(0, 3); return on.length ? '<span class="dkArt avs">' + on.map((f) => '<img src="' + esc(f.avatar) + '" alt="">').join('') + '</span>' : ''; }
        if (id === 'store' && act.length) return '<span class="dkArt pct">' + act[0].pct + '%</span>';
        return '';
      };
      $('dock').innerHTML = DOCK.map(([id, t], i) => '<button class="dk dk-' + id + '" data-i="' + i + '"><span class="dki">' + svg(ICONS[id === 'emu' ? 'emu' : id]) + '</span><span class="dkt"><b>' + esc(t) + '</b><span>' + esc(sub[id]) + '</span></span>' + art(id) +
        (id === 'store' && act.length ? '<span class="dkbar"><i style="width:' + act[0].pct + '%"></i></span>' : '') + '<span class="wedge"></span></button>').join('');
      imgFallback($('dock'));
      $('dock').querySelectorAll('.dk').forEach((t) => t.addEventListener('click', () => {
        if (busy()) return; const i = +t.getAttribute('data-i'); S.hr = 1; S.hc[1] = i; renderFocus(); doAction(DOCK[i][0]);
      }));
      // Home: launcher tiles
      const linked = ACCOUNTS.filter((x) => S.games.some((g) => g.launcher === x.id)).length;
      $('lnTrack').innerHTML = LN.map((ln, i) => {
        const all = ln.id === 'all', st = all ? linked + ' launcher' + (linked === 1 ? '' : 's') + ' found' : (ln.n ? 'Found' : (ln.soon ? 'Coming soon' : 'Not found'));
        return '<button class="ltile' + (!all && !ln.n ? ' none' : '') + '" data-i="' + i + '" style="--lc:' + ln.c + '66;background:radial-gradient(circle at 85% 15%, ' + ln.c + '44 0, transparent 55%), linear-gradient(150deg, ' + ln.c + '30, #150E15 75%)">' +
          '<span class="top">' + lnIcon(ln) + '<span class="st' + (!all && !ln.n ? ' warn' : '') + (!all && ln.n ? ' ok' : '') + '">' + esc(st) + '</span></span>' +
          '<span class="nm"><b>' + esc(ln.t) + '</b><span>' + ln.n + ' game' + (ln.n === 1 ? '' : 's') + (all ? ' · every launcher' : '') + '</span></span><span class="wedge"></span></button>';
      }).join('');
      $('lnTrack').querySelectorAll('.ltile').forEach((t) => t.addEventListener('click', () => {
        if (busy()) return; const i = +t.getAttribute('data-i');
        if (S.hr === 2 && S.hc[2] === i) openLauncher(lnList()[i]); else { S.hr = 2; S.hc[2] = i; renderFocus(); }
      }));
      // Library grid
      $('libTitle').textContent = S.tabs[S.L] === 'all' ? 'All games' : LAUNCHERS[S.tabs[S.L]].t + ' library';
      $('libSub').textContent = l.length + ' game' + (l.length === 1 ? '' : 's') + ' · LB / RB switch launcher · B back to Home';
      if (S.tabs[S.L] === 'emu') $('libTitle').textContent = 'Emulators';
      if (S.tabs[S.L] === 'own') $('libSub').textContent = 'Steam games you own that are not on this PC · A installs · LB / RB switch launcher';
      renderEmuBar();
      $('grid').innerHTML = l.map((g, i) => coverHtml(g, 'tile', i)).join('');
      imgFallback($('grid'));
      $('grid').querySelectorAll('.tile').forEach((t) => t.addEventListener('click', () => {
        if (busy()) return; const i = +t.getAttribute('data-i');
        if (i === S.f) openDetail(list()[i]); else { S.f = i; renderFocus(); }
      }));
    }
    renderFocus();
  }

  // ----- Emulators page (the Emulators tab of the library) -----
  function emuBarItems() {
    const st = sysTabs(), cur = st[S.sys] || 'all', info = S.emuInfo || {}, sysName = cur === 'all' ? 'All systems' : (cur.startsWith('c:') ? ((collections().find((x) => x.id === cur) || {}).t || 'Collection') : ((info.systems || []).find((x) => x.id === cur) || {}).t);
    const ra = info.retroarch;
    return [
      { id: 'sys', t: (cur.startsWith('c:') ? 'Collection: ' : 'System: ') + sysName, sub: S.emu.length ? 'Systems and collections · A to change' : 'Shows once games are found' },
      { id: 'add', t: 'Add a game folder', sub: (info.extra || []).length ? (info.extra.length + 1) + ' folders scanned' : 'Pick any folder with the controller' },
      { id: 'scan', t: 'Rescan', sub: 'After adding game files' },
      { id: 'states', t: 'Save states', sub: 'Resume where you saved' },
      { id: 'bios', t: 'BIOS check', sub: 'See what each system needs' },
      { id: 'layouts', t: 'Controls & screen', sub: 'Buttons and CRT look per system' },
      { id: 'files', t: 'Game files', sub: 'Copy, move and sort ROMs' },
      { id: 'ra', t: ra ? (ra.own ? 'RetroArch inside JOYRYX' : 'RetroArch ready') : 'Get RetroArch', sub: ra ? (ra.own ? 'Version ' + (ra.version || '') + ' · get updates in Arcade' : ra.steam ? 'Installed through Steam' : ra.dir) : 'For GameCube, Dreamcast and PSP · JOYRYX gets it for you', warn: !ra }
    ];
  }
  function renderEmuBar() {
    const on = S.view === 'lib' && S.tabs[S.L] === 'emu';
    document.body.classList.toggle('tab-emu', on);
    if (!on) { $('emuBar').innerHTML = ''; $('emuEmpty').innerHTML = ''; return; }
    $('emuBar').innerHTML = emuBarItems().map((it, i) => '<button class="eb' + (it.warn ? ' warn' : '') + '" data-i="' + i + '"><b>' + esc(it.t) + '</b><span>' + esc(it.sub) + '</span></button>').join('');
    $('emuBar').querySelectorAll('.eb').forEach((b) => b.addEventListener('click', () => { if (busy()) return; S.hdr = { on: true, i: +b.getAttribute('data-i') }; renderFocus(); emuBarAct(S.hdr.i); }));
    const info = S.emuInfo || {};
    $('emuEmpty').innerHTML = S.emu.length ? '' : '<div class="emuHelp"><h3>Play your classic games here</h3>' +
      '<p>Put your own game files (ROMs or disc images) in <b>' + esc(info.root || 'Documents\\JOYRYX ROMs') + '</b>, in the folder for their system: <b>snes</b>, <b>nes</b>, <b>gba</b>, <b>psx</b>, <b>n64</b>, <b>genesis</b> and more. Or choose <b>Add a game folder</b> to use a folder you already have.</p>' +
      '<p>Then choose <b>Rescan</b>. Joyryx finds each game, adds its cover art and gets the right emulator the first time you play.</p>' +
      (info.retroarch ? '' : '<p class="warnTxt">GameCube, Dreamcast and PSP games use RetroArch. Choose <b>Get RetroArch</b> above and JOYRYX downloads it for you.</p>') + '</div>';
  }
  async function emuBarAct(i) {
    const id = emuBarItems()[i].id;
    if (id === 'sys') { const st = sysTabs(); if (st.length < 2) { toast('Add some games first'); return; } S.sys = (S.sys + 1) % st.length; S.f = 0; sfx('move'); renderShelf(); return; }
    if (id === 'add') { sfx('ok'); openFolderPicker((dir) => R.emuAddFolder(dir).then((info) => { S.emuInfo = info; toast('Added ' + dir + ' · scanning…'); loadEmu(true); })); return; }
    if (id === 'scan') { sfx('ok'); toast('Scanning your game folders…'); loadEmu(true); return; }
    if (id === 'files') { sfx('ok'); openFiles({ dir: (S.emuInfo && S.emuInfo.root) || '', title: 'Game files' }); return; }
    if (id === 'states') { sfx('ok'); openStates(); return; }
    if (id === 'bios') { sfx('ok'); openBios(); return; }
    if (id === 'layouts') { sfx('ok'); openLayouts(); return; }
    if (id === 'ra') {
      sfx('ok');
      const info = S.emuInfo || {};
      if (info.retroarch) { toast('RetroArch is ready at ' + info.retroarch.dir); return; }
      openOv({ type: 'raSetup', row: 0 });
    }
  }
  R.onFilesProgress && R.onFilesProgress((p) => { const o = S.files; if (o && o.busy && !p.done) { o.busy.i = p.i; o.busy.n = p.n; o.busy.name = p.name; fmDraw(o); } });
  async function loadEmu(announce) {
    try { S.emuInfo = await R.emuInfo(); S.emu = await R.emuScan(); } catch (e) { S.emu = []; }
    const played = load('rally.played', {});
    S.emu.forEach((g) => { g.lastPlayed = played[g.id] || 0; });
    buildTabs(); shelfKey = ''; renderAll();
    if (announce) toast(S.emu.length ? 'Found ' + S.emu.length + ' emulator game' + (S.emu.length === 1 ? '' : 's') : 'No game files found yet');
  }

  function scrollStrip(track, items, f) {
    if (!items[0]) return;
    const cs = getComputedStyle(track), step = items[0].offsetWidth + parseFloat(cs.columnGap || cs.gap || 0);
    const width = track.parentElement.offsetWidth, visible = Math.max(1, Math.floor((width * 0.88) / step));
    const off = clamp(f - (visible - 2), 0, Math.max(0, items.length - visible));
    track.style.transform = 'translateX(' + (-off * step) + 'px)';
  }
  function renderFocus() {
    const home = S.view !== 'lib';
    // home rows
    S.hr = clamp(S.hr, -2, 2); S.qi = clamp(S.qi || 0, 0, QBAR.length - 1); S.hh = clamp(S.hh || 0, 0, heroItems().length - 1); renderQbar();
    [0, 1, 2].forEach((r) => { S.hc[r] = clamp(S.hc[r], 0, Math.max(0, rowLen(r) - 1)); });
    const rc = $('recentTrack').querySelectorAll('.rcard'), dk = $('dock').querySelectorAll('.dk'), lt = $('lnTrack').querySelectorAll('.ltile');
    rc.forEach((t, i) => { t.classList.toggle('on', S.hr === 0 && i === S.hc[0]); t.classList.toggle('cur', S.hr !== 0 && i === S.hc[0]); });
    dk.forEach((t, i) => t.classList.toggle('on', S.hr === 1 && i === S.hc[1]));
    lt.forEach((t, i) => t.classList.toggle('on', S.hr === 2 && i === S.hc[2]));
    $('lbl0').classList.toggle('on', S.hr === 0); $('lbl2').classList.toggle('on', S.hr === 2);
    if (home) { scrollStrip($('recentTrack'), rc, S.hc[0]); scrollStrip($('lnTrack'), lt, S.hc[2]); }
    // library grid
    const tiles = $('grid').querySelectorAll('.tile'), f = Math.min(S.f, tiles.length - 1), hdr = S.tabs[S.L] === 'emu' && (S.hdr.on || !tiles.length);
    tiles.forEach((t, i) => t.classList.toggle('on', !hdr && i === f));
    $('emuBar').querySelectorAll('.eb').forEach((b, i) => b.classList.toggle('on', hdr && i === S.hdr.i));
    if (!home && tiles[0]) {
      const gs = getComputedStyle($('grid')), step = tiles[0].offsetHeight + parseFloat(gs.rowGap || 0);
      $('grid').style.transform = 'translateY(' + (-Math.max(0, Math.floor(f / 7) - 1) * step) + 'px)';
    }
    const g = sel();
    $('libFocus').innerHTML = g ? '<b>' + esc(g.title) + '</b><span>' + esc([g.launcher === 'emu' ? g.systemName : (g.notInstalled ? 'Not installed' : LAUNCHERS[g.launcher].t), hours(g.minutes) ? hours(g.minutes) + ' played' : '', ago(g.lastPlayed) ? 'last played ' + ago(g.lastPlayed) : ''].filter(Boolean).join(' · ')) + '</span>' : '';
    renderHero();
    renderHints();
  }

  function renderTopRight() {
    const n = (S.fr.list || []).filter((f) => f.state !== 'offline').length;
    $('friendsBtn').innerHTML = '<i></i>' + (S.fr.list ? n + ' online' : 'Friends');
  }

  // ---------- hints bar ----------
  let hitKey = null, hitT;
  function hintPairs() {
    const ov = S.ov, g = sel();
    if (ov && !(ov.type === 'detail' && (S.panel || S.sheet))) {
      const m = {
        launch: [['b', 'Hide']], confirm: [['a', 'Confirm'], ['b', 'Cancel']], setup: [],
        wheel: [['▲▼', 'Move'], ['a', 'Select']].concat(S.running ? [['x', 'End game']] : []).concat([['b', S.resume ? (S.resume.type === 'detail' ? 'Back to game page' : 'Back') : 'Close']]),
        settings: [['▲▼', 'Move'], ['LB/RB', 'Section'], ['a', 'Select'], ['b', 'Back']],
        accounts: [['▲▼', 'Move'], ['a', 'Sign in on the web'], ['x', 'Open the app'], ['b', 'Close']],
        art: [['◀▶▲▼', 'Browse'], ['LB/RB', 'Type'], ['a', 'Use'], ['x', 'Restore original'], ['b', 'Back']],
        addons: S.ov && S.ov.type === 'addons' ? addonsHints(S.ov) : [], maker: [['▲▼', 'Move'], ['◀▶', 'Change'], ['a', 'Select'], ['b', 'Cancel']], plugin: [['b', 'Back'], ['view', 'Joyryx Guide']], adguide: [['▲▼', 'Scroll'], ['b', 'Back']],
        input: [['Enter', 'Save'], ['Esc', 'Cancel']], countdown: [['a', 'Stay awake']], learn: [['Press', 'Your Menu button']], files: S.ov && S.ov.type === 'files' ? fmHints(S.ov) : [],
        cc: S.ov && S.ov.type === 'cc' ? (S.ov.ask ? [['a', S.ov.ask.ok], ['b', S.ov.ask.countdown ? 'Go back now' : 'Cancel']] : (S.ov.col === 0 ? [['▲▼', 'Sections'], ['a', 'Open'], ['LB/RB', 'Sections'], ['b', 'Close']] : [['▲▼', 'Move'], ['◀▶', 'Change'], ['a', 'Select'], ['x', 'Refresh'], ['b', 'Back']])) : [],
        pwr: S.ov && S.ov.going ? [] : [['a', 'Now'], ['b', 'Cancel']],
        launchers: [['◀▶▲▼', 'Move'], ['a', 'Set up'], ['b', 'Back']],
        lsetup: [['▲▼', 'Move'], ['a', 'Select'], ['b', 'Back']],
        dsetup: [['▲▼', 'Move'], ['a', 'Select'], ['b', 'Back']],
        quick: [['LB/RB', 'Time'], ['◀▶', 'Move'], ['a', 'Play'], ['b', 'Back']],
        roulette: S.ov && S.ov.pick ? [['a', 'Play it'], ['y', 'Spin again'], ['b', 'Back']] : [['b', 'Back']],
        queue: [['▲▼', 'Move'], ['a', 'Play'], ['x', 'Remove'], ['y', 'Phone remote'], ['b', 'Back']],
        pass: [['A X Y ✚', 'Enter'], ['b', 'Cancel']], ambient: [['Any', 'Wake up']], ideas: [['◀▶', 'Move'], ['a', 'Open'], ['b', 'Back']],
        notask: [['a', 'Write a note'], ['b', 'Not now'], ['x', 'Don\'t ask again']],
        states: [['◀▶▲▼', 'Browse'], ['a', 'Resume'], ['x', 'Recycle'], ['y', 'Open folder'], ['b', 'Back']],
        bios: [['▲▼', 'Move'], ['a', 'Open BIOS folder'], ['b', 'Back']],
        layouts: [['▲▼', 'Move'], ['◀▶', 'Button layout'], ['x', 'Screen filter'], ['b', 'Back']], keyadd: [['▲▼', 'Move'], ['a', 'Choose'], ['b', 'Back']], rest: [], intro: [['a', 'Skip']],
        detail: detHints(), textin: [['◀▶▲▼', 'Keys'], ['a', 'Type'], ['y', 'Delete'], ['Menu', 'Save'], ['b', 'Cancel']], combo: [['Hold', 'Your buttons'], ['b', 'Tap to cancel']],
        store: [['◀▶▲▼', 'Move'], ['a', 'Open'], ['b', 'Back']], downloads: [['▲▼', 'Move'], ['a', 'Play / details'], ['x', 'Steam downloads'], ['b', 'Back']],
        browser: S.br.kb ? [['◀▶▲▼', 'Keys'], ['a', 'Type'], ['y', 'Delete'], ['LB', 'Shift'], ['Menu', 'Enter'], ['b', 'Hide keyboard']] : [['L stick', 'Cursor'], ['R stick', 'Scroll'], ['a', 'Click'], ['x', 'Keyboard'], ['b', 'Back'], ['Menu', 'Close']],
        keyfound: [['a', 'Save'], ['b', 'Not now']], keyhelp: [['a', 'Open the page'], ['y', 'Type it'], ['b', 'Cancel']],
        raSetup: [['▲▼', 'Move'], ['a', 'Choose'], ['b', 'Back']], folders: [['▲▼', 'Move'], ['a', 'Open folder'], ['y', 'Use this folder'], ['b', 'Cancel']]
      }[ov.type];
      if (!m && OVERLAYS[ov.type] && OVERLAYS[ov.type].hints) return OVERLAYS[ov.type].hints();
      return m || [['b', 'Back']];
    }
    if (S.sheet) return [['▲▼◀▶', 'Choose'], ['a', 'Apply'], ['b', 'Done']];
    if (S.panel === 'tune') return [['▲▼', 'Move'], ['LB/RB', 'Section'], ['a', 'Toggle'], ['y', 'Apply'], ['b', 'Close']];
    if (S.panel === 'friends') return [['▲▼', 'Move'], ['a', 'Join game'], ['x', 'Invite'], ['y', 'Message'], ['b', 'Close']];
    if (window.JXP && S.tab !== 'home') return JXP.hints();
    if (S.view !== 'lib' && S.hr === -2) return [['◀▶', 'Move'], ['a', QBAR[S.qi || 0].t], ['▼', 'Back to games']];
    if (S.view !== 'lib' && S.hr === -1) {
      const hid = heroItems()[S.hh || 0];
      return [['◀▶', 'Move'], ['a', hid === 'stats' ? 'Open library' : (hid === 'details' ? 'Game details' : heroPlayLabel(g))]].concat(S.running ? [['x', 'End game']] : []).concat(g ? [['y', S.fav[g.id] ? 'Unfavorite' : 'Favorite']] : []).concat([['▼', 'Games'], [viewKey(), 'Guide']]);
    }
    const lib = S.view === 'lib', onGame = lib || S.hr === 0;
    const h = lib ? [['◀▶▲▼', 'Move'], ['LB/RB', 'Launcher']] : [['◀▶▲▼', 'Move']];
    const emuHdr = lib && S.tabs[S.L] === 'emu' && (S.hdr.on || !list().length);
    if (emuHdr) h.push(['a', 'Select']);
    else if (onGame && g) h.push(['a', g.notInstalled ? 'Install' : (S.running && S.running.id === g.id ? 'Resume' : 'Play')]);
    if (!onGame) h.push(['a', 'Open']);
    if (S.running) h.push(['x', 'End game']);
    if (onGame && g && !emuHdr) h.push(['y', S.fav[g.id] ? 'Unfavorite' : 'Favorite']);
    if (lib) h.push(['b', 'Home']);
    if (!lib && window.JXP) h.push(['LB/RB', 'Pages']);
    h.push([viewKey(), 'Guide']); h.push([menuKey(), 'Quick Tune']);
    return h;
  }
  function renderHints() {
    const h = ['<span class="hints-left">' + (S.padName ? 'Controller connected · ' + overlayComboText() + ' opens the Guide' : 'Connect a controller, or use arrows, Enter and Esc') + '</span>'];
    hintPairs().forEach(([k, t]) => {
      const isG = ['a', 'b', 'x', 'y'].includes(k);
      h.push('<span class="hint' + (hitKey === k ? ' hit' : '') + '">' + (isG ? glyph(k) : '<span class="k">' + esc(k) + '</span>') + esc(t) + '</span>');
    });
    $('hints').innerHTML = h.join('');
  }

  // ---------- empty / loading ----------
  function renderEmpty() {
    let e = document.querySelector('.empty');
    if (!S.loading && S.games.length) { if (e) e.remove(); return; }
    if (!e) { e = document.createElement('div'); e.className = 'empty'; $('app').appendChild(e); }
    if (S.loading) { e.innerHTML = '<div class="spinner" style="display:inline-block;vertical-align:middle;margin-right:14px"></div><b style="font-size:20px;color:var(--text);vertical-align:middle">Scanning your libraries…</b>'; return; }
    const checked = ['steam', 'epic', 'gog', 'ubi', 'ea', 'bnet', 'xbox'].map((k) => LAUNCHERS[k].t + (S.found[k] && S.found[k].installed ? ' (found, no games)' : ' (not found)')).join(' · ');
    e.innerHTML = '<b style="font-size:22px;color:var(--text)">No installed games found yet.</b><br>Joyryx checked: ' + esc(checked) + '.<br>Install a game, then open Settings › About › Refresh library.';
  }

  function renderAll() { renderPills(); renderShelf(); renderDlChip(); renderSide(); renderTopRight(); renderPanel(); renderSheet(); renderOverlay(); renderEmpty(); }

  // ---------- overlays ----------
  // S.resume: the screen that was open when the Guide came up (a game page, the Store, Downloads, Deals,
  // Settings…). Closing the Guide, or anything opened from it, goes back to that screen, never the dashboard.
  // Short-lived screens (questions, the keyboard, the intro) aren't remembered.
  const NO_RESUME = ['wheel', 'intro', 'rest', 'setup', 'input', 'countdown', 'keyfound', 'learn', 'confirm', 'textin', 'combo', 'plugin', 'browser', 'launch', 'pass', 'pwr'];
  const resumable = (o) => !!(o && !NO_RESUME.includes(o.type) && OVERLAYS[o.type]);
  function openOv(o) { if (AD.showing && o.type !== 'plugin') plHide(); if (S.resume && o.type === S.resume.type) S.resume = o; S.ov = o; renderOverlay(); }
  function closeOv() {
    const was = S.ov; S.ov = null;
    if (was && was.type === 'plugin') plHide();
    if (was && (was === S.resume || (S.resume && was.type === S.resume.type))) S.resume = null;
    else if (S.resume) { S.ov = S.resume; S.ov.anim = false; }
    renderOverlay(); if (!S.ov) backToGameIfDone();
  }
  function layerSync() { document.body.classList.toggle('panelOverPage', !!((S.panel || S.sheet) && S.ov && S.ov.type === 'detail')); }
  // When Joyryx was brought up over a running game, going back out of everything returns you to the game.
  let bgT;
  function backToGameIfDone() {
    clearTimeout(bgT);
    bgT = setTimeout(() => {
      if (S.overGame && S.running && !S.ov && !S.panel && !S.sheet) { S.overGame = false; S.wheelFromGame = false; R.win('toGame'); }
      if (!S.running) S.overGame = false;
    }, 120);
  }

  function renderOverlay() { renderOverlayNow(); try { syncStoreBg(); } catch (e) {} }
  function renderOverlayNow() {
    layerSync();
    const el = $('overlay'), o = S.ov;
    el.classList.remove('dim');
    document.body.classList.toggle('fullcover', !!(o && (o.type === 'intro' || o.type === 'rest' || (OVERLAYS[o.type] && OVERLAYS[o.type].cover))));
    if (!o) { el.hidden = true; el.innerHTML = ''; el.dataset.type = ''; el.classList.remove('guideOv'); renderHints(); return; }
    el.hidden = false;
    const fn = OVERLAYS[o.type] && OVERLAYS[o.type].render;
    // Same screen redrawn (moving around inside it): skip the entry animations and keep scroll
    // positions, so the screen doesn't fade out and back in on every button press.
    const same = el.dataset.type === o.type && el.firstElementChild;
    // screens that animate between their own steps (the welcome tour) update themselves: don't redraw them
    if (same && OVERLAYS[o.type] && OVERLAYS[o.type].keep) { renderHints(); return; }
    const scrolls = same ? [...el.querySelectorAll('*')].filter((n) => n.scrollTop || n.scrollLeft).map((n) => [n.className, n.scrollTop, n.scrollLeft]) : [];
    el.classList.toggle('still', !!same);
    el.classList.toggle('guideOv', o.type === 'wheel');
    el.dataset.type = o.type;
    // the Guide over a game page: keep the page visible behind it
    let under = '';
    if (o.type === 'wheel' && S.resume) {
      if (S.resume.type === 'detail') under = '<div class="ovUnder" aria-hidden="true">' + detRender(Object.assign({}, S.resume, { anim: false, zone: 'none' })) + '</div>';
      else { try { const R0 = OVERLAYS[S.resume.type]; if (R0 && R0.render) under = '<div class="ovUnder" aria-hidden="true">' + String(R0.render(Object.assign({}, S.resume, { anim: false }), document.createElement('div')) || '').replace(/\sid="[^"]*"/g, '') + '</div>'; } catch (e) { under = ''; } }
    }
    el.innerHTML = under + (fn ? fn(o, el) : '');
    if (under) { const lg = el.querySelector('.ovUnder .dlogo'); if (lg) { const swap = () => { lg.remove(); const h = el.querySelector('.ovUnder .dtitle'); if (h) h.hidden = false; }; if (lg.complete && !lg.naturalWidth) swap(); else lg.addEventListener('error', swap); } }
    scrolls.forEach(([c, t, l]) => { const n = c && el.getElementsByClassName(String(c).split(' ')[0])[0]; if (n) { n.scrollTop = t; n.scrollLeft = l; } });
    if (OVERLAYS[o.type] && OVERLAYS[o.type].after) OVERLAYS[o.type].after(o, el);
    const focused = el.querySelector('.trow.on'); if (focused) focused.scrollIntoView({ block: 'nearest' });
    renderHints();
  }

  function confirmBox(title, body, ok, onOk, danger) {
    openOv({ type: 'confirm', title, body, ok, onOk, danger: danger !== false });
  }

  const OVERLAYS = {
    addons: { render: (o) => renderAddons(o), press: (k) => addonsPress(k), after(o, el) { const on = el.querySelector('.adC.on'); if (on) on.scrollIntoView({ block: 'nearest' }); } },
    maker: { render: (o) => renderMaker(o), press: (k) => makerPress(k) },
    plugin: { render: () => '<div class="plHold"></div>', press(k) { const id = S.ov.id; if (!AD.frames[id]) { closeOv(); return; } plSend(id, 'input', { key: k }); } },
    adguide: {
      render: () => '<div class="screen fm adg"><div class="fmHead"><div><span class="label">FOR MAKERS</span><h2>How to make add-ons</h2></div><div class="fmMeta">The full guide is DEVELOPERS.md in your add-ons folder</div></div><div class="adgBody">' +
        '<section><h3>Themes</h3><p>A folder with <b>theme.json</b> (name, colors, font, corners, background) and an optional <b>theme.css</b>. The quickest way: Make your own › Make a theme, then press X on it to share.</p><pre>{ "id": "my-theme", "name": "My Theme",\n  "colors": { "accent": "#FF3DF0", "glow": "#7A3DFF", "bg": "#08040F" },\n  "font": "Bahnschrift", "background": { "dynamic": "grid" } }</pre></section>' +
        '<section><h3>Plugins</h3><p>A folder with <b>plugin.json</b> and a web page. The page uses the Joyryx API to add Guide items, show a full-screen page, read or launch games, and add web apps to the library. It runs in a sandbox with only the permissions it lists.</p><pre>&lt;script src="rally-plugin://sdk/joyryx.js"&gt;&lt;/script&gt;\nJoyryx.guide.add({ id: "open", title: "My plugin" });\nJoyryx.on("guide", () =&gt; Joyryx.page.show());\nJoyryx.on("input", (e) =&gt; { if (e.key === "b") Joyryx.page.close(); });</pre></section>' +
        '<section><h3>Try it</h3><p>Put your folder in your add-ons folder (Make your own › Open my add-ons folder), inside themes or plugins, then press Reload add-ons. Templates are in the _templates folder.</p></section>' +
        '<section><h3>Share it</h3><p>Press X on any add-on to make a zip. Friends install it with Get more › Install from a zip. To list it in the catalog, open a pull request on the joyryx-addons repository on GitHub.</p></section></div></div>',
      press(k) { const b = document.querySelector('.adgBody'); if (k === 'up' || k === 'down') { if (b) b.scrollBy({ top: k === 'up' ? -160 : 160, behavior: 'smooth' }); return; } if (k === 'b' || k === 'a') { sfx('back'); const back = S.ov.back; closeOv(); if (back) back(); } }
    },
    launch: {
      render(o) {
        const g = byId(o.id), a = artOf(g);
        return '<div class="launch"><div style="position:relative"><span class="ring"></span><div class="cover" style="background:' + grad(g.title) + '">' + (a.cover ? '<img src="' + esc(a.cover) + '" alt="">' : '') + '</div></div>' +
          '<div class="spinner"></div><h2>' + esc(o.head || 'Launching ' + g.title) + '</h2><p>' + esc(o.note || 'Starting through ' + LAUNCHERS[g.launcher].t + '. Joyryx will notice when the game opens.') + '</p></div>';
      },
      press(k) { if (k === 'b') closeOv(); }
    },
    confirm: {
      render(o) {
        return '<div class="dialog"><h2>' + esc(o.title) + '</h2><p style="white-space:pre-line">' + esc(o.body) + '</p><div class="btns"><button class="btn ' + (o.danger ? 'danger' : 'primary') + '" id="okBtn">' + glyph('a') + esc(o.ok) + '</button><button class="btn ghost" id="noBtn">' + glyph('b') + 'Cancel</button></div></div>';
      },
      after() { $('okBtn').addEventListener('click', () => press('a')); $('noBtn').addEventListener('click', () => press('b')); },
      press(k) { if (k === 'a') { const fn = S.ov.onOk; closeOv(); fn(); } if (k === 'b') closeOv(); }
    },
    setup: {
      render() {
        const step = setup ? setup.step : 0, k = ACTIONS[Math.min(step, ACTIONS.length - 1)];
        return '<div class="dialog setup"><span class="label live"><i></i>CONTROLLER SETUP · ' + (step + 1) + ' OF ' + ACTIONS.length + '</span>' +
          '<h2>Press the button for<br><span style="color:var(--accent)">' + esc(STEP_TEXT[k]) + '</span></h2>' +
          '<div class="dots">' + ACTIONS.map((a, i) => '<i class="' + (i < step ? 'done' : i === step ? 'now' : '') + '"></i>').join('') + '</div>' +
          '<p>' + (S.padName ? 'Using: ' + esc(S.padName) : 'Connect a controller and press any button.') + '</p>' +
          '<p style="font-size:14px;color:#8C97A5">Keyboard: Space skips a step · Esc cancels. Run this again anytime from Settings › Controllers or with the C key.</p></div>';
      },
      press() {}
    },
    wheel: {
      render(o) {
        const ctx = S.running ? byId(S.running.id).title.toUpperCase() + ' · ' + clock(Date.now() - S.running.start) : (S.resume && S.resume.type === 'detail' && detGame(S.resume) ? detGame(S.resume).title.toUpperCase() : S.resume ? String(({ store: 'Store', downloads: 'Downloads', deals: 'Deals', deal: 'Prices', settings: 'Settings', fr: 'Friends', accounts: 'Accounts', files: 'Files', cc: 'Control Center', addons: 'Themes & plugins', video: 'Video', gallery: 'Screenshots' })[S.resume.type] || S.resume.title || 'Joyryx').toUpperCase() : (S.view === 'lib' ? 'LIBRARY' : 'HOME'));
        const who = (S.info.steam && S.info.steam.name) || S.info.user || 'Player';
        let np = '';
        if (S.running) {
          const g = byId(S.running.id), a = artOf(g);
          np = '<div class="npc">' + (a.cover ? '<img src="' + esc(a.cover) + '" alt="">' : '<span class="ph" style="background:' + grad(g.title) + '"></span>') +
            '<div><span class="label live"><i></i>NOW PLAYING</span><b>' + esc(g.title) + '</b></div><span class="hint">' + glyph('x') + 'End</span></div>';
        }
        const items = guideItems().map((w, i) => {
          const label = w.id === 'hud' ? (P.hud ? 'Perf HUD: on' : 'Perf HUD: off') : w.t;
          return '<button class="gitem' + (i === o.i ? ' on' : '') + '" data-i="' + i + '"><span class="ic">' + svg(ICONS[w.id] || (w.plug ? 'M12 2l2 4h4l-2 4 2 4h-4l-2 4-2-4H6l2-4-2-4h4z' : null) || (w.id === 'end' ? 'M6 6l12 12M18 6L6 18' : 'M8 5l11 7-11 7z')) + '</span>' +
            '<span class="tx"><b>' + esc(label) + '</b><span>' + esc(w.d) + '</span></span>' + glyph('a') + '</button>';
        }).join('');
        return '<div class="guide"><div class="who"><span class="av">' + esc(String(who).charAt(0).toUpperCase()) + '</span><div><b>' + esc(who) + '</b><span class="ctx">GUIDE · ' + esc(ctx) + '</span></div>' +
          '<span class="tm">' + esc(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + '</span></div>' + np + '<div class="gl">' + items + '</div></div>';
      },
      after(o, el) {
        el.querySelectorAll('.gitem').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const i = +b.getAttribute('data-i'); if (i === o.i) wheelSelect(i); else { o.i = i; renderOverlay(); } }));
        el.onclick = (e) => { if (e.target === el) closeWheel(); };
        const gon = el.querySelector('.gitem.on'); if (gon) gon.scrollIntoView({ block: 'nearest' });
      },
      press(k) {
        const o = S.ov;
        if (k === 'up' || k === 'down') { const n = wrap(o.i, k === 'up' ? -1 : 1, guideItems().length); if (n !== o.i) { o.i = n; sfx('move'); renderOverlay(); } }
        if (k === 'a') wheelSelect(o.i);
        if (k === 'x' && S.running) { closeOv(); askEnd(); }
        if (k === 'b' || k === 'view' || k === 'guide') closeWheel();
      }
    },
    store: {
      render(o) {
        const rows = storeRows();
        const sec = rows.map((r, ri) => '<div class="srowLbl' + (ri === o.row ? ' on' : '') + '"><i></i>' + esc(r.t) + '</div><div class="stiles">' + r.items.map((it, i) => {
          const on = ri === o.row && i === o.col;
          return '<button class="stile sx' + (on ? ' on' : '') + '" data-r="' + ri + '" data-i="' + i + '" style="--lc:' + it.c + '66;--c:' + it.c + ';background:radial-gradient(circle at 85% 15%, ' + it.c + '40 0, transparent 55%), linear-gradient(150deg, ' + it.c + '2a, #150E15c0 75%)">' +
            storeTileArt(it, ri) + '<span class="sShine"></span>' +
            '<span class="mono" style="background:' + it.c + '">' + (it.icon ? svg(it.icon) : esc(it.mono)) + '</span><span class="nm"><b>' + esc(it.t) + '</b><span>' + esc(it.sub) + '</span></span>' +
            (it.pct != null ? '<span class="dkbar"><i style="width:' + it.pct + '%"></i></span>' : '') + '</button>';
        }).join('') + '</div>').join('');
        return '<div class="screen hub storeHub"><div class="hubHead"><div><span class="stKick"><img src="' + esc(BRAND.logoMono) + '" alt="JOYRYX"><i></i>STORE</span><h2>Store</h2><p>Shop, buy and download without leaving Joyryx. Stores open in Joyryx\'s own browser: the left stick moves the cursor, A clicks, X opens the keyboard. You sign in and pay on each store\'s own page; Joyryx never sees your passwords or card details.</p></div></div>' + sec + '</div>';
      },
      after(o, el) {
        el.querySelectorAll('.stile').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-r'); o.col = +b.getAttribute('data-i'); storeAct(o); }));
        storeArtFetch();
        const on = el.querySelector('.stile.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
      press(k) {
        const o = S.ov, rows = storeRows();
        if (k === 'up' || k === 'down') { const r = wrap(o.row, k === 'up' ? -1 : 1, rows.length); if (r !== o.row) { o.row = r; o.col = Math.min(o.col, rows[r].items.length - 1); sfx('move'); renderOverlay(); } }
        if (k === 'left' || k === 'right') { o.col = clamp(o.col + (k === 'left' ? -1 : 1), 0, rows[o.row].items.length - 1); sfx('move'); renderOverlay(); }
        if (k === 'a') storeAct(o);
        if (k === 'b') { closeOv(); sfx('back'); }
      }
    },
    downloads: {
      render(o) {
        const L = S.dl;
        const rows = L.length ? L.map((d, i) => '<button class="trow dl' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(d.name) + '</b><span>' + esc(d.status + (d.total ? ' · ' + gb(d.done) + ' of ' + gb(d.total) : '')) + '</span>' +
          '<span class="dlbar"><i style="width:' + d.pct + '%"></i></span></span><span class="act">' + (d.status === 'Ready to play' ? 'Play' : d.pct + '%') + '</span></button>').join('')
          : '<div class="emptyMsg">Nothing is downloading.<br>Install a Steam game from <b>Library › Not installed</b>, or buy one in the Store.</div>';
        return '<div class="screen dimmed" style="background:rgba(4,6,10,.88)"><div class="acct"><h2>Downloads</h2><p>Steam downloads and installs, updated every couple of seconds. Epic, GOG and the other launchers download in their own apps, so Joyryx can\'t show them yet.</p><div class="srows">' + rows + '</div>' +
          '<div style="display:flex;gap:12px;margin-top:16px"><button class="btn ghost" id="dlSteam">' + glyph('x') + 'Pause or reorder in Steam</button></div></div></div>';
      },
      after(o, el) {
        el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); press('a'); }));
        const b = $('dlSteam'); if (b) b.addEventListener('click', () => press('x'));
      },
      press(k) {
        const o = S.ov, n = S.dl.length;
        if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, n); sfx('move'); renderOverlay(); }
        if (k === 'a' && S.dl[o.row]) { const d = S.dl[o.row], g = S.games.find((x) => x.id === d.id); if (d.status === 'Ready to play' && g) { closeOv(); tryPlay(g); } else toast(d.name + ': ' + d.status + ' · ' + d.pct + '%'); }
        if (k === 'x') { R.open('steam://open/downloads'); toast('Opening Steam downloads'); }
        if (k === 'b') { closeOv(); if (o.back) o.back(); }
      }
    },
    browser: {
      render(o) {
        const b = S.br, kb = !!b.kb;
        return '<div class="screen brw' + (kb ? ' kbon' : '') + '"><div class="bbar"><span class="bmark">' + svg('M4 18L12 4l8 14M8 12h8') + '</span><div class="btit"><b>' + esc(b.title || o.title || 'Loading…') + '</b><span>' + (b.loading ? '<i class="bspin"></i>' : '🔒 ') + esc(b.host || '') + '</span></div>' +
          '<div class="bkeys"><span>' + glyph('a') + 'Click</span><span>' + glyph('x') + 'Keyboard</span><span><span class="k">LB/RB</span>Back/Fwd</span><span><span class="k">LT/RT</span>Zoom</span><span>' + glyph('b') + 'Back</span><span><span class="k">View</span>Open in web browser</span><span><span class="k">Menu</span>Close</span></div></div>' +
          (b.blocked ? '<div class="bblock">' + svg('M12 3l9 16H3zM12 10v4M12 17v.5') + '<span><b>This site won\'t open inside JOYRYX</b>Some stores block built-in browsers with a security check. Press <span class="k">View</span> to open this page in your normal web browser.</span></div>' : '') +
          '<div class="bview" id="bview"></div>' + (kb ? kbHtml() : '') + '</div>';
      },
      after(o, el) {
        requestAnimationFrame(() => sendBrowserBounds()); setTimeout(sendBrowserBounds, 400);
        el.querySelectorAll('.kk').forEach((k) => k.addEventListener('click', () => { S.kb.row = +k.getAttribute('data-r'); S.kb.col = +k.getAttribute('data-c'); kbPress('a'); }));
      },
      press(k) {
        if (k === 'guide') { closeBrowser(); return; }
        if (k === 'view' && !S.br.kb) { if (S.br.src !== 'xinput') R.browserNav('external'); return; }
        if (S.br.kb && S.br.src !== 'xinput') kbPress(k);
        if (!S.br.kb && S.br.src !== 'xinput' && k === 'menu') closeBrowser();
      }
    },
    keyfound: {
      render(o) {
        const name = o.kind === 'sgdb' ? 'SteamGridDB' : 'Steam Web API';
        return '<div class="dialog"><h2>Save your ' + name + ' key?</h2><p>Joyryx found this key on the page:</p><div class="keyShow">' + esc(o.key.slice(0, 6) + '…' + o.key.slice(-4)) + '</div><p>It is saved only on this PC, and turns on ' + (o.kind === 'sgdb' ? 'community artwork' : 'your friends list and your Steam games that aren\'t installed') + '.</p>' +
          '<div class="btns"><button class="btn primary" id="okBtn">' + glyph('a') + 'Save key</button><button class="btn ghost" id="noBtn">' + glyph('b') + 'Not now</button></div></div>';
      },
      after() { $('okBtn').addEventListener('click', () => press('a')); $('noBtn').addEventListener('click', () => press('b')); },
      press(k) {
        const o = S.ov;
        if (k === 'a') {
          R.setSettings(o.kind === 'sgdb' ? { steamGridDbKey: o.key } : { steamApiKey: o.key }).then((cfg) => {
            S.cfg = cfg; toast('Key saved · you can close the browser with Menu');
            if (o.kind === 'sgdb') setTimeout(() => sgdbFillMissing(), 2200);
            if (o.kind === 'steam') { S.fr.list = null; loadFriends(true); loadOwned(); }
          });
          returnToBrowser(o);
        }
        if (k === 'b') returnToBrowser(o);
      }
    },
    keyadd: {
      render(o) {
        const sv = SERVICES[o.kind], name = sv.name;
        if (o.saved) return '<div class="dialog keyAdd"><span class="label live"><i></i>' + esc(name.toUpperCase()) + '</span><h2>' + (o.saved === 'off' ? 'Disconnected' : 'Connected') + '</h2><p>' + esc(o.saved === 'off' ? name + ' is off. Connect it again any time in Settings › Connections.' : (o.who ? 'Signed in as ' + o.who + '. ' : '') + sv.done) + '</p></div>';
        const ways = keyWays(o);
        const r = PC.remote, phone = ways[o.row] && ways[o.row].phone;
        const side = phone ? (r && r.on && r.url ? '<div class="kaQr">' + qrSvg(r.url + '#key-' + o.kind) + '<b>Scan with your phone</b><span>The page that opens has a button to ' + esc(name) + ' and ' + (sv.fields.length > 1 ? 'boxes' : 'a box') + ' to paste into.</span></div>'
          : '<div class="kaQr off">' + (o.starting ? '<div class="spinner"></div><b>Turning on the phone remote…</b>' : (r && r.error ? '<b>' + esc(r.error) + '</b>' : '<b>Press ' + glyph('a') + ' to show the code</b><span>It turns on the phone remote. Your phone needs to be on the same Wi-Fi as this PC.</span>')) + '</div>')
          : '<div class="kaQr tip"><b>' + esc(ways[o.row].t) + '</b><span>' + esc(ways[o.row].tip) + '</span>' + (sv.steps && ways[o.row].id === 'pc' ? '<ol class="kaSteps">' + sv.steps.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>' : '') + '</div>';
        return '<div class="screen dimmed" style="background:rgba(4,6,10,.9)"><div class="keyAdd2"><div class="kaMain"><span class="label live"><i></i>' + esc(name.toUpperCase()) + '</span><h2>' + (o.have ? esc(name) + ' is connected' : 'Connect ' + esc(name)) + '</h2>' +
          '<p>' + esc(sv.what) + (o.have ? '' : ' Pick how you want to add it.') + '</p>' +
          '<div class="srows">' + ways.map((w, i) => '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(w.t) + (w.phone && !o.have ? ' <em class="kaBest">EASIEST</em>' : '') + '</b><span>' + esc(w.d) + '</span></span></button>').join('') + '</div>' +
          (o.note ? '<p class="kaHave">' + esc(o.note) + '</p>' : '') + '</div>' + side + '</div></div>';
      },
      after(o, el) { el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); renderOverlay(); press('a'); })); },
      press(k) {
        const o = S.ov;
        if (o.saved) return;
        const ways = keyWays(o);
        if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, ways.length); sfx('move'); renderOverlay(); if (ways[o.row].phone) keyPhoneOn(o); return; }
        if (k === 'a') { sfx('ok'); ways[o.row].run(); return; }
        if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); }
      }
    },
    keyhelp: {
      render(o) {
        const sg = o.kind === 'sgdb';
        const steps = sg ? ['Sign in to SteamGridDB with your Steam account (it opens Steam\'s own sign-in page).', 'Joyryx opens Preferences › API. If there is no key yet, click Generate API Key.', 'Joyryx spots the key and asks to save it.']
          : ['Sign in with your Steam account on Steam\'s own page.', 'For "Domain Name", press X for the keyboard and type localhost. Tick the agreement box, then click Register.', 'Joyryx spots your key on the page and asks to save it.'];
        return '<div class="dialog"><h2>' + (sg ? 'Get your SteamGridDB key' : 'Get your Steam Web API key') + '</h2><p>It is free and takes about a minute, all with the controller.</p><ol class="steps">' + steps.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ol>' +
          '<div class="btns"><button class="btn primary" id="okBtn">' + glyph('a') + 'Open the page</button><button class="btn ghost" id="noBtn">' + glyph('b') + 'Cancel</button><button class="btn ghost" id="typeBtn">' + glyph('y') + 'Type it instead</button></div></div>';
      },
      after() { $('okBtn').addEventListener('click', () => press('a')); $('noBtn').addEventListener('click', () => press('b')); $('typeBtn').addEventListener('click', () => press('y')); },
      press(k) {
        const o = S.ov;
        if (k === 'a') openBrowser(o.kind === 'sgdb' ? 'https://www.steamgriddb.com/profile/preferences/api' : 'https://steamcommunity.com/dev/apikey', o.kind === 'sgdb' ? 'SteamGridDB key' : 'Steam Web API key', o.back);
        if (k === 'y') askKey(o.kind, o.back);
        if (k === 'b') { closeOv(); if (o.back) o.back(); }
      }
    },
    raSetup: {
      render(o) {
        const info = S.emuInfo || {};
        const opts = raOptions();
        return '<div class="screen dimmed" style="background:rgba(4,6,10,.88)"><div class="acct"><h2>Set up RetroArch</h2><p>RetroArch is the free app that runs the emulators. Joyryx starts your games in it, full screen, and gets each system\'s emulator for you. ' +
          (info.steam ? 'The easiest way is the free Steam version.' : 'Steam wasn\'t found on this PC.') + '</p><div class="srows">' +
          opts.map((it, i) => '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(it.t) + '</b><span>' + esc(it.d) + '</span></span><span class="act">' + esc(it.act) + '</span></button>').join('') + '</div></div></div>';
      },
      after(o, el) { el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); press('a'); })); },
      press(k) {
        const o = S.ov, opts = raOptions();
        if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, opts.length); sfx('move'); renderOverlay(); }
        if (k === 'a') opts[o.row].run();
        if (k === 'b') closeOv();
      }
    },
    folders: {
      render(o) {
        const d = o.data || { dirs: [] };
        const items = (d.parent !== null ? [{ name: '‹ Up one level', path: d.parent, up: true }] : []).concat(d.dirs);
        o.items = items;
        const rows = items.length ? items.map((it, i) => '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(it.name) + '</b></span><span class="act">' + (it.up ? '' : 'Open') + '</span></button>').join('') : '<div class="emptyMsg">No folders here.</div>';
        return '<div class="screen dimmed" style="background:rgba(4,6,10,.9)"><div class="acct"><h2>Choose a game folder</h2><p class="pathLine">' + esc(d.path || 'This PC') + '</p><div class="srows folderRows">' + rows + '</div>' +
          '<div style="display:flex;gap:12px;margin-top:14px">' + (d.path ? '<button class="btn primary" id="useDir">' + glyph('y') + 'Use this folder</button>' : '') + '<button class="btn ghost" id="cancelDir">' + glyph('b') + 'Cancel</button></div></div></div>';
      },
      after(o, el) {
        el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); press('a'); }));
        const u = $('useDir'); if (u) u.addEventListener('click', () => press('y'));
        $('cancelDir').addEventListener('click', () => press('b'));
        const on = el.querySelector('.trow.on'); if (on) on.scrollIntoView({ block: 'nearest' });
      },
      press(k) {
        const o = S.ov, items = o.items || [];
        if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, items.length); sfx('move'); renderOverlay(); }
        if (k === 'a' && items[o.row]) { sfx('ok'); R.emuList(items[o.row].path).then((d) => { if (S.ov !== o) return; o.data = d; o.row = 0; renderOverlay(); }); }
        if (k === 'y' && o.data && o.data.path) { const dir = o.data.path; closeOv(); o.onPick(dir); }
        if (k === 'b') closeOv();
      }
    },
    detail: {
      render(o) { return detRender(o); },
      after(o, el) {
        el.querySelectorAll('[data-art]').forEach((b) => b.addEventListener('click', () => { const g = detGame(o), t = o.tab; openArt(g, b.getAttribute('data-art'), () => openDetail(byId(g.id), t)); }));
        const lg = el.querySelector('.dlogo');
        if (lg) { const swap = () => { lg.remove(); const h = el.querySelector('.dtitle'); if (h) h.hidden = false; }; if (lg.complete && !lg.naturalWidth) swap(); else lg.addEventListener('error', swap); }
        if (o.tab === 6) { const dm = el.querySelector('.dmain'), f = el.querySelector('.mediaTab .on'); if (dm && (!f || o.r === 0)) dm.scrollTop = 0; else if (dm && f) { const r = f.getBoundingClientRect(), d = dm.getBoundingClientRect(); if (r.bottom > d.bottom - 8) dm.scrollTop += r.bottom - d.bottom + 24; else if (r.top < d.top) dm.scrollTop -= d.top - r.top + 24; } }
        el.querySelectorAll('.dtab').forEach((b) => b.addEventListener('click', () => { o.tab = +b.getAttribute('data-tab'); o.zone = 'nav'; o.r = 0; o.c = 0; o.anim = true; const g = detGame(o); if (o.tab === 5) detAch(o, g); if (o.tab === 6) detMedia(o, g); if (o.tab === 3 || o.tab === 2) detSys(o); if (o.tab === 3) detStats(o); renderOverlay(); }));
        el.querySelectorAll('[data-ctl]').forEach((b) => b.addEventListener('click', () => {
          const rows = detRows(o), id = b.getAttribute('data-ctl');
          rows.forEach((row, r) => row.forEach((c, ci) => { if (c.id === id) { o.zone = 'main'; o.r = r; o.c = ci; } }));
          press('a');
        }));
      },
      press(k) { detPress(k); }
    },
    textin: {
      render(o) {
        return '<div class="screen dimmed" style="background:rgba(4,6,10,.92)"><div class="tin"><h2>' + esc(o.title) + '</h2><p>' + esc(o.sub || '') + '</p><div class="tinBox"><code>' + esc(o.secret ? '•'.repeat(o.value.length) : o.value) + '</code><i class="caret"></i></div></div>' + kbHtml() + '</div>';
      },
      after(o, el) { el.querySelectorAll('.kk').forEach((k) => k.addEventListener('click', () => { S.kb.row = +k.getAttribute('data-r'); S.kb.col = +k.getAttribute('data-c'); kbPress('a'); })); },
      press(k) { kbPress(k); }
    },
    combo: {
      render(o) {
        const cur = comboLabel();
        return '<div class="dialog"><span class="label live"><i></i>JOYRYX BUTTON</span><h2>' + (o.first ? 'Pick a button to bring up Joyryx during games' : 'Pick your Joyryx button') + '</h2>' +
          '<p>Windows can\'t see an Xbox Guide button on this controller, so pick a button or a combo. Pressing it in a game brings up Joyryx\'s Guide with Quick Tune, Settings and End game.</p>' +
          '<p><b>Press and hold</b> what you want for about a second. For example, hold <b>Home</b> alone, or hold <b>Home</b> and press <b>A</b>. A combo is safer, because games can\'t trigger it by accident.</p>' +
          '<div class="capBox"><b>' + esc(o.live || (cur ? 'Now: ' + cur : 'Waiting for a button…')) + '</b><span class="dlbar"><i style="width:' + (o.pct || 0) + '%"></i></span></div>' +
          '<p style="font-size:14px;color:#8C97A5">Tap B to cancel. If Steam is open, turn off Steam › Settings › Controller › "Guide Button Focuses Steam" so Steam doesn\'t take the Home button.</p></div>';
      },
      press(k) { if (k === 'b' && !activePad()) closeOv(); }
    },
    settings: {
      render(o) { return renderSettings(o); },
      after(o, el) {
        el.querySelectorAll('.snav button').forEach((b) => b.addEventListener('click', () => { o.sec = +b.getAttribute('data-i'); o.row = 0; o.col = 0; renderOverlay(); }));
        el.querySelectorAll('.srows .trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); o.col = 1; activateSetting(o); }));
      },
      press(k) {
        const o = S.ov, secs = settingsSections(), cur = secs[o.sec], n = cur.rows.length;
        if (k === 'up' || k === 'down') { const d = k === 'up' ? -1 : 1; if (o.col === 0) { o.sec = wrap(o.sec, d, secs.length); o.row = 0; } else o.row = wrap(o.row, d, n); sfx('move'); renderOverlay(); }
        if (k === 'right') { o.col = 1; renderOverlay(); }
        if (k === 'left') { o.col = 0; renderOverlay(); }
        if (k === 'lb' || k === 'rb') { o.sec = (o.sec + (k === 'lb' ? secs.length - 1 : 1)) % secs.length; o.row = 0; renderOverlay(); }
        if (k === 'a') { if (o.col === 0) { o.col = 1; renderOverlay(); } else activateSetting(o); }
        if (k === 'b') { if (o.col === 1) { o.col = 0; renderOverlay(); } else closeOv(); }
      }
    },
    accounts: {
      render(o) {
        const st = S.info.steam;
        const rows = ACCOUNTS.map((a, i) => {
          const found = S.found[a.id];
          let sub, act;
          if (a.id === 'steam' && st) sub = 'Steam app signed in as ' + st.name + ' · ' + (found ? found.count : 0) + ' games';
          else if (found && found.installed) sub = 'App installed · ' + found.count + ' games in Joyryx';
          else if (a.soon) sub = 'Store sign-in works · Joyryx can\'t read this launcher\'s games yet';
          else sub = 'App not found on this PC · you can still shop on the web';
          act = 'Sign in';
          return '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span style="display:flex;align-items:center;gap:14px"><span class="dotc" style="background:' + a.c + '"></span><span class="tt"><b>' + esc(a.t) + '</b><span>' + esc(sub) + '</span></span></span><span class="act">' + esc(act) + '</span></button>';
        }).join('');
        return '<div class="screen dimmed" style="background:rgba(4,6,10,.85)"><div class="acct"><h2>Launcher accounts</h2><p>Press A to sign in on the store\'s own page inside Joyryx, so you can shop and buy from the Store. Press X to open the launcher app itself: it needs you signed in once to download and play. You type your password into their page, never into Joyryx.</p><div class="srows">' + rows + '</div></div></div>';
      },
      after(o, el) { el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); press('a'); })); },
      press(k) {
        const o = S.ov;
        if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, ACCOUNTS.length); sfx('move'); renderOverlay(); }
        if (k === 'a') { const a = ACCOUNTS[o.row]; openBrowser(a.login, a.t + ' sign-in', () => openOv({ type: 'accounts', row: o.row, back: o.back })); }
        if (k === 'x') { const a = ACCOUNTS[o.row], found = S.found[a.id]; if ((found && found.installed) || (a.id === 'steam' && S.info.steam)) { R.open(a.open); toast('Opening ' + a.t + '…'); } else openBrowser(a.get, 'Get ' + a.t, () => openOv({ type: 'accounts', row: o.row, back: o.back })); }
        if (k === 'b') { closeOv(); if (o.back) o.back(); }
      }
    },
    input: {
      render(o) {
        return '<div class="screen"><div class="center"><h2>' + esc(o.title) + '</h2><p>' + esc(o.body) + '</p><input id="keyIn" class="keybox" type="text" spellcheck="false" value="' + esc(o.value || '') + '" placeholder="Paste it here with Ctrl+V">' +
          '<div style="display:flex;gap:12px"><button class="btn primary" id="saveKey">Save</button><button class="btn ghost" id="getKey">Get a free key</button><button class="btn ghost" id="cancelKey">Cancel</button></div>' +
          '<p style="font-size:14px;color:#8C97A5">Typing needs a keyboard for now. The key is saved only on this PC.</p></div></div>';
      },
      after(o) {
        const i = $('keyIn'); setTimeout(() => i.focus(), 50);
        $('saveKey').addEventListener('click', () => { const v = i.value.trim(); closeOv(); o.onSave(v); });
        $('getKey').addEventListener('click', () => R.open(o.url));
        $('cancelKey').addEventListener('click', () => { closeOv(); if (o.back) o.back(); });
      },
      press(k) { if (k === 'b') { closeOv(); if (S.ov && S.ov.back) S.ov.back(); } }
    },
    art: {
      render(o) { return renderArt(o); },
      after(o, el) {
        el.querySelectorAll('.aitem').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); if (i === o.i) artUse(o); else { o.i = i; renderOverlay(); } }));
        el.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { o.kind = b.getAttribute('data-k'); o.i = 0; artLoad(o); }));
        const on = el.querySelector('.aitem.on'); if (on) on.scrollIntoView({ block: 'nearest' });
        const k = el.querySelector('#artKey'); if (k) k.addEventListener('click', () => openKeyAdd('sgdb', () => openArt(o.game, o.kind)));
      },
      press(k) {
        const o = S.ov, n = (o.items || []).length, cols = o.kind === 'hero' ? 3 : o.kind === 'logo' ? 4 : 5;
        if (k === 'left') o.i = clamp(o.i - 1, 0, n - 1);
        if (k === 'right') o.i = clamp(o.i + 1, 0, n - 1);
        if (k === 'up') o.i = clamp(o.i - cols, 0, n - 1);
        if (k === 'down') o.i = clamp(o.i + cols, 0, n - 1);
        if (k === 'lb' || k === 'rb') { const ks = ['cover', 'hero', 'logo']; o.kind = ks[(ks.indexOf(o.kind) + (k === 'lb' ? 2 : 1)) % 3]; o.i = 0; artLoad(o); return; }
        if (k === 'a' && n) { artUse(o); return; }
        if ((k === 'a' || k === 'y') && (o.error === 'nokey' || o.error === 'badkey')) { openKeyAdd('sgdb', () => openArt(o.game, o.kind)); return; }
        if (k === 'x') { artRestore(o); return; }
        if (k === 'b') { closeOv(); if (o.back) o.back(); return; }
        if (['left', 'right', 'up', 'down'].includes(k)) { sfx('move'); renderOverlay(); }
      }
    },
    launchers: {
      render(o) { return renderLaunchers(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); if (o.i === i) press('a'); else { o.i = i; renderOverlay(); } })); },
      press(k) { launchersPress(k); }
    },
    lsetup: {
      render(o) { return renderLsetup(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); o.row = i; press('a'); })); },
      press(k) { lsetupPress(k); }
    },
    dsetup: {
      render(o) { return renderDsetup(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); o.row = i; press('a'); })); },
      press(k) { dsetupPress(k); }
    },
    quick: {
      render(o) { return renderQuick(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); if (o.i === i) press('a'); else { o.i = i; renderOverlay(); } })); },
      press(k) { quickPress(k); }
    },
    roulette: {
      render(o) { return renderRoulette(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i');  })); },
      press(k) { roulettePress(k); }
    },
    queue: {
      render(o) { return renderQueue(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); o.row = i; press('a'); })); },
      press(k) { queuePress(k); }
    },
    pass: {
      render(o) { return renderPass(o); },
      after(o, el) { const on = el.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i');  })); },
      press(k) { passPress(k); }
    },
    ambient: {
      render(o) { return renderAmbient(o); },
      after(o, el) { el.onclick = () => closeOv(); },
      press() { clearInterval(S.ov.timer); closeOv(); }
    },
    notask: {
      render(o) { const g = byId(o.id); return '<div class="dialog"><h2>Leave a note for next time?</h2><p>You played ' + esc(g ? g.title : '') + ' for ' + Math.round(o.mins) + ' minutes. A quick note ("beat the second boss, go to the docks next") shows up on its page next time.</p><div class="btns"><button class="btn primary" data-n="a">' + glyph('a') + 'Write a note</button><button class="btn ghost" data-n="b">' + glyph('b') + 'Not now</button><button class="btn ghost" data-n="x">' + glyph('x') + 'Don\'t ask again</button></div></div>'; },
      after(o, el) { el.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => press(b.getAttribute('data-n')))); },
      press(k) { const o = S.ov, g = byId(o.id); if (k === 'a') { closeOv(); editNote(g); } if (k === 'b') closeOv(); if (k === 'x') { P.askNotes = false; saveP(); closeOv(); toast('Joyryx won\'t ask again. Notes are still on each game page.'); } }
    },
    ideas: {
      render(o) {
        const items = [['quick', 'Quick play', 'Tell Joyryx how much time you have and get games that fit', 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'], ['roulette', 'Backlog roulette', 'Spin for a game you\'ve barely played', 'M12 3a9 9 0 1 0 9 9M12 3v9l6-6'], ['queue', 'Party queue', 'Friends add games from their phones, the TV lines them up', 'M4 6h16M4 12h16M4 18h10']];
        return '<div class="screen fm"><div class="fmHead"><div><span class="label">PLAY IDEAS</span><h2>Can\'t decide?</h2></div></div><div class="idGrid">' + items.map((x, i) => '<button class="idCard' + (i === o.i ? ' on' : '') + '" data-i="' + i + '">' + svg(x[3]) + '<b>' + esc(x[1]) + '</b><span>' + esc(x[2]) + '</span>' + (x[0] === 'queue' && S.queue.length ? '<em>' + S.queue.length + ' waiting</em>' : '') + '</button>').join('') + '</div></div>';
      },
      after(o, el) { el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-i'); press('a'); })); },
      press(k) { const o = S.ov; if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, 2); sfx('move'); renderOverlay(); } if (k === 'a') { sfx('ok'); closeOv(); [openQuick, openRoulette, openQueue][o.i](); } if (k === 'b') { sfx('back'); closeOv(); } }
    },
    cc: {
      render(o) { return renderCC(o); },
      after(o, el) {
        el.querySelectorAll('.snav button').forEach((b) => b.addEventListener('click', () => { o.sec = +b.getAttribute('data-i'); o.row = 0; o.col = 0; renderOverlay(); ccLoad(o); }));
        el.querySelectorAll('.srows .trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); o.col = 1; press('a'); }));
        el.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => press(b.getAttribute('data-ask') === 'ok' ? 'a' : 'b')));
        const on = el.querySelector('.srows .trow.on'); if (on) on.scrollIntoView({ block: 'nearest' });
      },
      press(k) { ccPress(k); }
    },
    pwr: {
      render(o) {
        const tot = ['lock'].includes(o.action) ? 3 : 10, pct = o.going ? 100 : Math.round(((tot - o.left) / tot) * 100);
        return '<div class="screen pwrScr"><div class="pwrBox"><div class="pwrRing" style="--p:' + pct + '"><span>' + (o.going ? svg('M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0') : o.left) + '</span></div><h2>' + esc(o.going ? (POWER_WORD[o.action] || o.label) + '…' : (POWER_WORD[o.action] || o.label) + ' in ' + o.left + ' s') + '</h2>' +
          '<p>' + (o.going ? 'See you soon.' : (S.running ? 'Your game is still running. Save it first if you can.' : 'Make sure everything is saved.')) + '</p>' +
          (o.going ? '' : '<div class="btns"><button class="btn danger" id="pwrNow">' + glyph('a') + esc(o.label) + ' now</button><button class="btn ghost" id="pwrNo">' + glyph('b') + 'Cancel</button></div>') + '</div></div>';
      },
      after(o) { const a = $('pwrNow'), b = $('pwrNo'); if (a) a.addEventListener('click', () => press('a')); if (b) b.addEventListener('click', () => press('b')); },
      press(k) { const o = S.ov; if (o.going) return; if (k === 'a') { sfx('ok'); powerNow(o); } if (k === 'b') { clearInterval(o.timer); sfx('back'); closeOv(); toast(o.label + ' cancelled'); if (o.back) o.back(); } }
    },
    states: {
      render(o) { return renderStates(o); },
      after(o, el) { const on = el.querySelector('.stCard.on'); if (on) on.scrollIntoView({ block: 'nearest' }); el.querySelectorAll('.stCard').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); if (o.i === i) press('a'); else { o.i = i; renderOverlay(); } })); },
      press(k) { statesPress(k); }
    },
    bios: {
      render(o) { return renderBios(o); },
      after(o, el) { el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); press('a'); })); },
      press(k) { biosPress(k); }
    },
    layouts: {
      render(o) { return renderLayouts(o); },
      after(o, el) { el.querySelectorAll('.trow').forEach((b) => b.addEventListener('click', () => { o.row = +b.getAttribute('data-i'); press('a'); })); },
      press(k) { layoutsPress(k); }
    },
    files: {
      render(o) { return renderFiles(o); },
      after(o, el) {
        const on = el.querySelector('.fmr.on'); if (on) on.scrollIntoView({ block: 'nearest' });
        const mi = el.querySelector('.fmMi.on'); if (mi) mi.scrollIntoView({ block: 'nearest' });
        el.querySelectorAll('.fmr').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-i'); if (o.zone === 'list' && o.i === i) press('a'); else { o.zone = 'list'; o.i = i; renderOverlay(); } }));
        el.querySelectorAll('.fmP').forEach((b) => b.addEventListener('click', () => { o.zone = 'rail'; o.pi = +b.getAttribute('data-p'); press('a'); }));
        el.querySelectorAll('.fmMi').forEach((b) => b.addEventListener('click', () => { o.menu.i = +b.getAttribute('data-m'); press('a'); }));
        el.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => press(b.getAttribute('data-ask') === 'ok' ? 'a' : 'b')));
      },
      press(k) { fmPress(k); }
    },
    learn: {
      render() { return '<div class="dialog"><h3>Press your Menu button</h3><p>On your 8BitDo that is the <b>+</b> button (Start on Xbox pads, Options on PlayStation). Let go of every button, then press it once.</p></div>'; },
      press() {}
    },
    countdown: {
      render(o) {
        const left = Math.max(0, Math.ceil((o.until - Date.now()) / 1000));
        return '<div class="screen" style="background:rgba(4,6,10,.88)"><div class="center"><h2>Sleeping in ' + clock(left * 1000) + '</h2><p>You turned on "Sleep when I end a game". Press any button to stay awake.</p><button class="btn primary" id="stayBtn">' + glyph('a') + 'Stay awake</button></div></div>';
      },
      after() { $('stayBtn').addEventListener('click', () => press('a')); },
      press() { clearInterval(countT); closeOv(); toast('Staying awake'); }
    },
    rest: {
      render(o) {
        return '<div class="rest"><img class="restMark" src="' + BRAND.logo + '" alt="JOYRYX"><span class="ring"></span><span class="clockBig">' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</span><p>' + esc(o.text || 'Rest mode') + '</p></div>';
      },
      press() {}
    },
    intro: {
      render() {
        const still = reducedMotion();
        const vsrc = P.introVideo ? encodeURI('file:///' + String(P.introVideo).replace(/\\/g, '/')) : BRAND.video;
        return '<div class="intro" id="introEl">' + (still ? '' : '<video id="introVid" src="' + esc(vsrc) + '" muted playsinline autoplay preload="auto" aria-hidden="true"></video>') +
          '<img id="introStill" src="' + BRAND.boot + '" alt="JOYRYX"' + (still ? '' : ' hidden') + '><span class="introSkip">' + glyph('a') + ' Skip</span></div>';
      },
      press(k) { if (k === 'a' || k === 'b' || k === 'view' || k === 'guide') endIntro(); }
    }
  };

  // ---------- intro ----------
  let introT;
  // The intro is the official 3.5 s startup video. It never holds the app up: the app is already loaded behind it,
  // any button skips it, and if the video can't play (or motion is reduced) the still logo shows briefly instead.
  function startIntro() {
    openOv({ type: 'intro' });
    const v = $('introVid'), still = () => { const i = $('introStill'); if (i) i.hidden = false; if (v) v.remove(); clearTimeout(introT); introT = setTimeout(endIntro, 1400); };
    if (!v) { introT = setTimeout(endIntro, 1400); return; }
    v.addEventListener('ended', endIntro);
    v.addEventListener('error', still);
    const pl = v.play(); if (pl && pl.catch) pl.catch(still);
    introT = setTimeout(endIntro, P.introVideo ? 8000 : 4300); // a custom boot video is cut off after 8 seconds
    if (P.introVideo) v.addEventListener('error', () => { P.introVideo = null; saveP(); toast('Your boot video could not play, so the official intro is back'); }, { once: true });
  }
  function endIntro() {
    if (!S.ov || S.ov.type !== 'intro') return;
    clearTimeout(introT);
    const el = $('introEl'); if (el) el.classList.add('out');
    setTimeout(() => {
      if (S.ov && S.ov.type === 'intro') closeOv();
      const gp = activePad(); if (gp && !padMaps[gp.id]) { toast('Controller connected · quick setup'); startSetup(gp); }
    }, 560);
  }

  // ---------- Guide wheel ----------
  function openWheel(fromAway) {
    S.resume = resumable(S.ov) ? S.ov : (S.ov && S.ov.type === 'wheel' ? S.resume : null);
    S.panel = null; S.sheet = false; renderPanel(); renderSheet();
    S.wheelFromGame = !!(fromAway && S.running);
    if (S.wheelFromGame) S.overGame = true;
    openOv({ type: 'wheel', i: 0 });
    sfx('ok');
  }
  function closeWheel() {
    closeOv();
    if (S.wheelFromGame && S.running) { S.wheelFromGame = false; S.overGame = false; R.win('toGame'); }
  }
  function detHints() {
    const o = S.ov; if (!o || o.type !== 'detail') return [];
    const g = detGame(o); if (!g) return [['b', 'Back']];
    const rows = detRows(o), c = o.zone === 'main' && rows[o.r] && rows[o.r][o.c], st = detState(g);
    if (o.zone === 'top') return [['a', 'Change banner & logo'], ['▼', 'Back down'], ['b', 'Back']];
    const aLabel = o.zone === 'nav' ? 'Open' : (!c ? 'Select' : c.id === 'play' ? ({ running: 'Resume', dl: 'Downloads', install: 'Install', play: 'Play' })[st.k] : (/^(hud|sleep)$/.test(c.id) ? 'Toggle' : (c.id === 'args' ? 'Edit' : 'Select')));
    const h = [['a', aLabel], ['b', 'Back'], ['x', S.running && S.running.id === g.id ? 'End game' : 'Manage files'], ['y', 'Performance']];
    if (sourcesFor(g).length > 1) h.push(['LB/RB', 'Switch source']);
    h.push([menuKey(), 'Banner & logo']);
    return h;
  }
  function guideItems() {
    let base = WHEEL.concat(AD.guide.map((g) => ({ id: 'plg:' + g.plugin + ':' + g.id, t: g.t, d: g.d || ((adFind('plugins', g.plugin) || {}).name || 'Plugin'), plug: true })));
    if (isGuest()) base = [{ id: 'shot', t: 'Screenshot', d: 'Save what\'s on screen' }, { id: 'rest', t: 'Rest mode', d: 'Sleep the PC' }, { id: 'guestexit', t: 'Exit guest mode', d: 'Needs the passcode' }];
    const dc = DC.st && DC.st.voice ? [{ id: 'discord', t: 'Discord · ' + DC.st.voice.name, d: (DC.st.settings && DC.st.settings.mute ? 'Muted' : 'Mic on') + ' · ' + DC.st.voice.members.length + ' in voice' }] : [];
    if (!S.running) return dc.concat(base.filter((w) => !(dc.length && w.id === 'discord')));
    const t = byId(S.running.id).title;
    const hand = !isGuest() && P.pcProfiles && P.pcProfiles.tv && P.pcProfiles.desk ? [{ id: 'handoff', t: 'Move to ' + (P.pcMode === 'tv' ? 'the desk' : 'the TV'), d: 'Couch handoff: screen, sound and game window' }] : [];
    return [{ id: 'resume', t: 'Back to ' + t, d: 'Hide Joyryx and keep playing' }, { id: 'end', t: 'End ' + t, d: 'Close the game (it gets a chance to save first)' }].concat(dc, hand, base.filter((w) => !(dc.length && w.id === 'discord')));
  }
  function wheelSelect(i) { doAction(guideItems()[i].id); }
  function doAction(id) {
    sfx('ok');
    if (id === 'resume') { const away = S.wheelFromGame; closeWheel(); if (S.running && !away) R.win('toGame'); return; }
    if (id === 'end') { closeOv(); askEnd(); return; }
    if (id === 'addons') { S.resume = null; closeOv(); openAddons('themes'); return; }
    if (id.startsWith('plg:')) { const [, pid, gid] = id.split(':'); S.resume = null; closeOv(); plSend(pid, 'guide', { id: gid }); return; }
    if (id === 'library') { S.resume = null; closeOv(); openTab('all'); return; }
    if (id === 'emu') { S.resume = null; closeOv(); if (window.JXP && S.tab === 'home' && S.view !== 'lib') { JXP.go('arcade'); return; } openTab('emu'); return; }
    if (id === 'store') { openOv({ type: 'store', row: 0, col: 0 }); return; }
    if (id === 'downloads') { openOv({ type: 'downloads', row: 0 }); return; }
    if (id === 'files') { openFiles({}); return; }
    if (isGuest() && !GUEST_OK.includes(id)) { guestBlock(); return; }
    if (id === 'guestexit') { closeOv(); exitGuest(); return; }
    if (id === 'control') { openCC('display'); return; }
    if (id === 'discord') { openCC('discord'); return; }
    if (id === 'ideas') { closeOv(); openIdeas(); return; }
    if (id === 'mouse') { closeOv(); deskStart(); return; }
    if (id === 'handoff') { handoff(); return; }
    if (id === 'power') { openCC('power'); return; }
    if (id === 'friends') { closeOv(); if (window.JXP && S.tab === 'home') { JXP.go('social'); return; } openPanel('friends'); }
    if (id === 'tune') { closeOv(); openPanel('tune'); }
    if (id === 'custom') { closeOv(); S.custId = null; S.sheet = true; S.cu = { row: 0, col: 0 }; renderSheet(); renderHints(); }
    if (id === 'settings') { openOv({ type: 'settings', sec: 0, row: 0, col: 0 }); }
    if (id === 'shot') {
      closeOv();
      const title = S.running ? byId(S.running.id).title : 'Joyryx';
      R.screenshot(title).then((r) => { toast(r && r.file ? 'Screenshot saved to ' + r.file.split(/[\\/]/).slice(-2, -1)[0] : "Couldn't take a screenshot: " + ((r && r.error) || 'unknown')); if (S.wheelFromGame && S.running) R.win('toGame'); });
    }
    if (id === 'hud') {
      P.hud = !P.hud; saveP(); syncHud();
      toast(P.hud ? (S.running ? 'Performance HUD on, top right of your screen' : 'Performance HUD will show when a game is running') : 'Performance HUD off');
      renderOverlay();
    }
    if (id === 'desktop') { closeOv(); goDesktop(); }
    if (id === 'rest') { closeOv(); restMode(); }
  }
  function syncHud() { R.hud((P.hud || (S.running && gameOpt(S.running.id).hud)) && !!S.running, S.running ? { title: byId(S.running.id).title, start: S.running.start } : null); }
  function goDesktop() { toast('Switching to Windows. Press Guide or Ctrl+Alt+R to come back.'); setTimeout(() => R.win('desktop'), 600); }

  // ---------- Rest mode ----------
  let restAt = 0;
  function restMode() {
    openOv({ type: 'rest', text: S.running ? byId(S.running.id).title + ' is paused. Wake the PC to pick up where you left off.' : 'Going to sleep…' });
    restAt = Date.now();
    setTimeout(() => R.sleep(), 1500);
  }
  R.onPower((p) => {
    if (p === 'suspend') { restAt = restAt || Date.now(); }
    if (p === 'resume') {
      if (S.running && restAt) S.running.start += Date.now() - restAt;
      restAt = 0;
      if (S.ov && S.ov.type === 'rest') closeOv();
      toast(S.running ? 'Welcome back · ' + byId(S.running.id).title + ' is right where you left it' : 'Welcome back');
      renderAll();
    }
  });
  let countT;
  function sleepCountdown() {
    openOv({ type: 'countdown', until: Date.now() + 120000 });
    clearInterval(countT);
    countT = setInterval(() => {
      if (!S.ov || S.ov.type !== 'countdown') { clearInterval(countT); return; }
      if (Date.now() >= S.ov.until) { clearInterval(countT); closeOv(); restMode(); } else renderOverlay();
    }, 1000);
  }

  // ---------- panels ----------
  function openPanel(which) {
    S.panel = which; S.sheet = false;
    if (which === 'tune') { if (!S.tw.state && !S.tw.loading) readTweaks(); pollStats(); }
    if (which === 'friends') loadFriends();
    renderPanel(); renderSheet(); renderHints();
  }
  // Settings › About › Capture screenshots: walks through the main screens and saves a picture of each.
  // Social Hub and Friends are left out, because they show other people's names.
  async function captureScreens() {
    if (!R.captureWindow || S.capturing) return;
    S.capturing = true;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const snap = async (name) => { $('toast').classList.remove('show'); await wait(1500); return R.captureWindow(name); };
    const P = window.JXP;
    let last = null;
    try {
      if (S.ov) closeOv(); if (S.panel) closePanel();
      if (P) P.go('home'); S.view = 'home'; renderAll(); last = await snap('01 Home');
      const pages = [['discover', '02 Discover'], ['playroom', '03 Playroom'], ['journey', '04 My Journey'], ['command', '05 Command'], ['workshop', '06 Workshop'], ['arcade', '07 Arcade']];
      for (const [id, n] of pages) { if (P) { P.go(id); last = await snap(n); } }
      if (P) P.go('home'); await wait(600);
      openPanel('tune'); last = await snap('08 Quick Tune'); closePanel(); await wait(500);
      const g = sel(); if (g) { openDetail(g); last = await snap('09 Game page'); closeOv(); await wait(500); }
      S.view = 'lib'; renderAll(); last = await snap('10 Library'); S.view = 'home'; renderAll(); await wait(400);
      openWheel(false); last = await snap('11 Guide'); closeWheel(); await wait(500);
      if (window.JXT) { JXT.start(1); await wait(2600); last = await R.captureWindow('12 Welcome tour'); if (S.ov && S.ov.type === 'tour') press('x'); }
    } catch (e) {}
    S.capturing = false;
    if (S.ov && S.ov.type === 'tour') closeOv();
    toast(last && last.dir ? 'Screenshots saved to ' + last.dir : 'Could not save screenshots', 6000);
  }
  function closePanel() { S.panel = null; renderPanel(); renderHints(); sfx('back'); if (!S.ov) backToGameIfDone(); }

  function renderPanel() {
    layerSync();
    const el = $('panel');
    el.classList.toggle('open', !!S.panel);
    if (S.panel === 'tune') el.innerHTML = renderTune();
    else if (S.panel === 'friends') el.innerHTML = renderFriends();
    else return;
    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { S.tw.cat = +b.getAttribute('data-tab'); S.tw.row = 0; renderPanel(); }));
    el.querySelectorAll('[data-row]').forEach((b) => b.addEventListener('click', () => { const i = +b.getAttribute('data-row'); if (S.panel === 'tune') { S.tw.row = i; tuneToggle(); } else { S.fr.row = i; renderPanel(); } }));
    el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => press(b.getAttribute('data-act'))));
  }

  // ----- Quick Tune -----
  async function readTweaks() {
    S.tw.loading = true; renderPanel();
    if (!S.tw.list.length) S.tw.list = await R.tweakList();
    S.tw.state = await R.tweakRead();
    S.tw.loading = false; renderPanel();
  }
  let statsT;
  function pollStats() {
    clearTimeout(statsT);
    if (S.panel !== 'tune') return;
    R.stats().then((s) => { S.stats = s; const el = $('tuneStats'); if (el) el.innerHTML = statsHtml(); });
    statsT = setTimeout(pollStats, 2000);
  }
  function statsHtml() {
    const s = S.stats || {};
    const one = (l, v, unit) => '<div class="stat"><div><span>' + l + '</span><b>' + (v == null ? '–' : v + unit) + '</b></div><div class="bar"><i style="width:' + (v || 0) + '%"></i></div></div>';
    return one('CPU', s.cpu, '%') + one('GPU', s.gpu, '%') + one('RAM', s.ram, '%');
  }
  function tuneRows() { return S.tw.list.filter((t) => t.cat === TUNE_CATS[S.tw.cat]); }
  function tuneVal(id) { return id in S.tw.pend ? S.tw.pend[id] : !!(S.tw.state && S.tw.state[id]); }
  function renderTune() {
    const T = S.tw, ctx = S.running ? 'Tuning while ' + byId(S.running.id).title + ' runs' : 'Tuning this PC';
    let body;
    if (T.loading || !T.state) body = '<div class="note"><div class="spinner" style="display:inline-block;vertical-align:middle;margin-right:10px;width:28px;height:28px"></div>Checking your current Windows settings…</div>';
    else if (T.state.error) body = '<div class="note">Couldn\'t read your Windows settings: ' + esc(T.state.error) + '</div>';
    else {
      const rows = tuneRows(), cur = rows[Math.min(T.row, rows.length - 1)];
      body = '<div class="rows">' + rows.map((t, i) => {
        const v = tuneVal(t.id), pend = t.id in T.pend && T.pend[t.id] !== !!T.state[t.id];
        return '<button class="trow' + (i === T.row ? ' on' : '') + '" data-row="' + i + '"><span class="tt"><b>' + esc(t.t) + '</b><span class="' + (pend ? 'pend' : '') + '">' + (pend ? 'Not applied yet · press ' + esc(GLYPHS[prompts()].y) : (v ? 'On' : 'Off') + (t.restart ? ' · needs restart or sign-in' : '')) + '</span></span><span class="sw' + (v ? ' on' : '') + '"></span></button>';
      }).join('') + '</div>' +
        (cur ? '<div class="detail"><span class="tag ' + (cur.restart ? 'rs' : 'now') + '">' + (cur.restart ? 'Restart' : 'Instant') + '</span>' + (cur.admin ? '<span class="tag ad">Needs permission</span>' : '') + esc(cur.d) + '</div>' : '');
    }
    const n = Object.keys(T.pend).filter((k) => T.state && T.pend[k] !== !!T.state[k]).length;
    return '<div class="phead"><div><div class="k">QUICK TUNE</div><div class="t">' + esc(ctx) + '</div></div><button class="btn ghost" data-act="b" style="height:42px;padding:0 14px 0 6px;font-size:14px">' + glyph('b') + 'Close</button></div>' +
      '<div class="stats" id="tuneStats">' + statsHtml() + '</div>' +
      '<button class="boost" data-act="boost">⚡ Quick Boost · one-press game preset</button>' +
      '<div class="tabs">' + TUNE_CATS.map((c, i) => '<button data-tab="' + i + '" class="' + (i === T.cat ? 'on' : '') + '">' + c + '</button>').join('') + '</div>' + body +
      '<button class="apply' + (n ? ' ready' : '') + '" data-act="y">' + glyph('y') + (T.busy ? 'Applying…' : n ? 'Apply ' + n + ' change' + (n > 1 ? 's' : '') : 'No changes to apply') + '</button>';
  }
  function tuneToggle() {
    const t = tuneRows()[S.tw.row]; if (!t || !S.tw.state || S.tw.state.error) return;
    const nv = !tuneVal(t.id);
    if (nv === !!S.tw.state[t.id]) delete S.tw.pend[t.id]; else S.tw.pend[t.id] = nv;
    sfx('tick'); renderPanel(); renderHints();
  }
  function tuneApply() {
    const T = S.tw; if (!T.state || T.busy) return;
    const changes = {}; Object.keys(T.pend).forEach((k) => { if (T.pend[k] !== !!T.state[k]) changes[k] = T.pend[k]; });
    const ids = Object.keys(changes);
    if (!ids.length) { toast('Nothing to apply yet'); return; }
    const defs = ids.map((id) => T.list.find((t) => t.id === id));
    const admin = defs.filter((d) => d.admin).length, restart = defs.filter((d) => d.restart).length;
    const lines = defs.map((d) => (changes[d.id] ? '• Turn on: ' : '• Turn off: ') + d.t).join('\n');
    confirmBox('Apply ' + ids.length + ' change' + (ids.length > 1 ? 's' : '') + '?', lines + '\n\n' +
      (admin ? admin + ' of these need Windows\' permission, so you will see a Windows prompt (it may need the mouse). Joyryx will try to save a restore point first.\n' : '') +
      (restart ? restart + ' take effect after a restart or signing in again.' : ''), 'Apply', async () => {
      T.busy = true; renderPanel(); toast('Applying your changes…', 60000);
      const res = await R.tweakApply(changes);
      T.busy = false;
      const ok = ids.filter((id) => res && res[id] === 'ok'), bad = ids.filter((id) => !res || res[id] !== 'ok');
      T.pend = {};
      await readTweaks();
      let msg = ok.length + ' applied';
      if (bad.length) msg += ' · ' + bad.length + ' failed (' + (res && res[bad[0]] ? String(res[bad[0]]).slice(0, 80) : 'unknown') + ')';
      if (res && res.restorePoint && res.restorePoint !== 'ok') msg += ' · no restore point (' + String(res.restorePoint).slice(0, 60) + ')';
      else if (res && res.restorePoint === 'ok') msg += ' · restore point saved';
      toast(msg, 7000);
    }, false);
  }
  function quickBoost() {
    if (!S.tw.state) { toast('Still checking your settings…'); return; }
    BOOST.forEach((id) => { if (!S.tw.state[id]) S.tw.pend[id] = true; });
    renderPanel(); tuneApply();
  }

  // ----- Friends -----
  async function loadFriends(force) {
    if (S.fr.loading || (S.fr.list && !force)) { renderPanel(); return; }
    S.fr.loading = true; S.fr.error = null; renderPanel();
    const r = await R.friends();
    S.fr.loading = false;
    if (r.error) { S.fr.error = r.error; S.fr.list = null; } else S.fr.list = r.friends;
    renderPanel(); renderTopRight(); renderSide(); renderHero();
  }
  function renderFriends() {
    const F = S.fr;
    let body;
    const msgs = {
      nokey: 'Friends come from Steam. Add a free Steam Web API key to see who is online and what they are playing.',
      nosteam: 'Joyryx couldn\'t find a signed-in Steam account on this PC. Sign in to Steam, then try again.',
      badkey: 'Steam didn\'t accept that Web API key. Check it and enter it again.',
      private: 'Steam didn\'t share your friends list. Set your Steam profile\'s Friends list to Public (or Friends only) in Steam privacy settings.',
      offline: 'Couldn\'t reach Steam. Check your internet connection.'
    };
    if (F.loading) body = '<div class="note"><div class="spinner" style="display:inline-block;vertical-align:middle;margin-right:10px;width:28px;height:28px"></div>Loading your Steam friends…</div>';
    else if (F.error) body = '<div class="note">' + esc(msgs[F.error] || F.error) + '</div>' + (F.error === 'nokey' || F.error === 'badkey' ? '<button class="btn primary" data-act="key" style="justify-content:center">Add Steam Web API key</button>' : '<button class="btn ghost" data-act="retry" style="justify-content:center">Try again</button>');
    else {
      const L = F.list || [], f = L[F.row];
      const color = { game: 'var(--accent)', online: '#59C8FF', busy: '#F85149', away: '#F5C66B', snooze: '#F5C66B', offline: '#5B6573' };
      body = '<div class="rows">' + (L.length ? L.map((p, i) => {
        const sub = p.state === 'game' ? 'Playing ' + (p.game || 'a game') : p.state === 'offline' ? (p.lastSeen ? 'Last online ' + ago(p.lastSeen) : 'Offline') : p.state[0].toUpperCase() + p.state.slice(1);
        return '<button class="trow frow' + (i === F.row ? ' on' : '') + '" data-row="' + i + '" style="opacity:' + (p.state === 'offline' ? 0.6 : 1) + '"><img class="av" src="' + esc(p.avatar || '') + '" alt=""><span class="tt"><b>' + esc(p.name) + '</b><span style="color:' + (p.state === 'game' ? 'var(--accent)' : '#9AA5B3') + '">' + esc(sub) + '</span></span><span class="st" style="background:' + color[p.state] + '"></span></button>';
      }).join('') : '<div class="note">No friends on this Steam account yet.</div>') + '</div>' +
        (f ? '<div class="pbtns"><button class="btn primary" data-act="a">' + glyph('a') + (f.appid ? 'Join game' : 'Say hi') + '</button><button class="btn ghost" data-act="x">' + glyph('x') + 'Invite</button><button class="btn ghost" data-act="y">' + glyph('y') + 'Message</button></div>' : '');
    }
    const n = (F.list || []).filter((p) => p.state !== 'offline').length;
    return '<div class="phead"><div><div class="k">FRIENDS · STEAM</div><div class="t">' + (F.list ? n + ' online' : 'Your Steam friends') + '</div></div><button class="btn ghost" data-act="b" style="height:42px;padding:0 14px 0 6px;font-size:14px">' + glyph('b') + 'Close</button></div>' + body;
  }
  function friendJoin(f) {
    if (!f.appid) { R.open('steam://friends/message/' + f.id); toast('Opening a Steam chat with ' + f.name); return; }
    const g = byId('steam-' + f.appid);
    if (!g) { R.open('steam://run/' + f.appid); toast(f.name + ' is playing ' + (f.game || 'a game') + ' · opening it in Steam'); return; }
    closePanel();
    tryPlay(g, 'Joining ' + f.name + ' in ' + g.title);
    toast('Starting ' + g.title + '. Use Steam\'s friends list in game to join ' + f.name + '\'s session.', 6000);
  }

  // ---------- Customize sheet ----------
  function custTarget() { return (S.custId && byId(S.custId)) || (S.running ? byId(S.running.id) : sel()); }
  function openCustomize(g) { S.custId = g.id; S.sheet = true; S.cu = { row: 0, col: 0 }; renderSheet(); renderHints(); }
  function custRows() {
    const g = custTarget();
    return [
      { t: 'Artwork for ' + (g ? g.title : 'this game'), opts: [
        ...(g && g.launcher === 'emu' && window.JXRT ? [{ t: 'Retro art · find the right box', run: () => { S.sheet = false; S.custId = null; renderSheet(); renderHints(); JXRT.openArtPick(g); } }] : []),
        { t: 'Covers · SteamGridDB', run: () => openArt(g, 'cover') }, { t: 'Banners · SteamGridDB', run: () => openArt(g, 'hero') },
        { t: 'Logos · SteamGridDB', run: () => openArt(g, 'logo') }, { t: 'Cover from your PC', run: () => pickArt(g, 'cover') },
        { t: 'Background from your PC', run: () => pickArt(g, 'hero') }, { t: 'Reset to original', run: () => { if (g) { delete P.art[g.id]; saveP(); shelfKey = ''; bgKey = ''; renderAll(); toast('Original artwork restored for ' + g.title); } } }] },
      { t: 'Dashboard background', opts: BGS.map((b, i) => ({ t: b[0], cur: !P.bgFile && !P.bgDyn && P.bg === i, bg: i ? b[1] : '', prev: { bg: i }, run: () => { P.bg = i; P.bgFile = null; P.bgDyn = null; S.bgPrev = null; saveP(); bgKey = ''; renderHero(); renderSheet(); toast('Background: ' + b[0]); } })) },
      { t: 'Animated backgrounds · move onto one to preview it', opts: DYN.map((d) => ({ t: d.t, cur: !P.bgFile && P.bgDyn === d.id, bg: d.prev, prev: { dyn: d.id }, run: () => { P.bgDyn = d.id; P.bgFile = null; S.bgPrev = null; saveP(); bgKey = ''; renderHero(); renderSheet(); toast('Background: ' + d.t); } })) },
      { t: 'Your own picture, GIF or video', opts: [{ t: 'Picture or GIF…', run: () => pickBg('image') }, { t: 'Video…', run: () => pickBg('video') }].concat(P.bgFile ? [
        { t: P.bgFile.name, cur: true, prev: { file: P.bgFile }, run: () => toast('In use: ' + P.bgFile.name) },
        { t: 'Stop using it', run: () => { P.bgFile = null; S.bgPrev = null; saveP(); bgKey = ''; renderHero(); renderSheet(); toast('Background: ' + bgName()); } }] : []) },
      { t: 'Background dim · makes text easier to read', opts: BG_DIM.map((d, i) => ({ t: d[0], cur: (P.bgDim || 0) === i, run: () => { P.bgDim = i; saveP(); bgKey = ''; renderHero(); renderSheet(); } })) },
      { t: 'Themes & plugins', opts: [{ t: 'Pick a theme…', run: () => { S.sheet = false; S.custId = null; renderSheet(); renderHints(); openAddons('themes'); } }, { t: 'Make your own…', run: () => { S.sheet = false; S.custId = null; renderSheet(); renderHints(); openMaker(); } }, { t: 'Plugins…', run: () => { S.sheet = false; S.custId = null; renderSheet(); renderHints(); openAddons('plugins'); } }] },
      { t: 'Accent color', opts: ACCENTS.map((a, i) => ({ t: a[0], cur: P.accent === i, color: a[1], run: () => { P.accent = i; P.accentOverTheme = true; saveP(); applyLook(); renderSheet(); } })) }
    ];
  }
  function renderSheet() {
    layerSync();
    const el = $('sheet');
    el.classList.toggle('open', !!S.sheet);
    if (!S.sheet) { if (S.bgPrev) { S.bgPrev = null; bgKey = ''; renderHero(); } return; }
    const rows = custRows();
    { const fo = rows[S.cu.row] && rows[S.cu.row].opts[S.cu.col], np = fo && fo.prev ? fo.prev : null;
      if (JSON.stringify(np) !== JSON.stringify(S.bgPrev)) { S.bgPrev = np; bgKey = ''; renderHero(); } }
    el.innerHTML = '<div class="phead"><div><div class="k">CUSTOMIZE</div><div class="t">Make Joyryx yours</div></div><button class="btn ghost" data-close="1" style="height:42px;padding:0 14px 0 6px;font-size:14px">' + glyph('b') + 'Done</button></div>' +
      rows.map((r, ri) => '<div class="srow"><span>' + esc(r.t) + '</span><div class="sopts">' + r.opts.map((o, oi) =>
        '<button class="sopt' + (ri === S.cu.row && oi === S.cu.col ? ' on' : '') + '" data-r="' + ri + '" data-o="' + oi + '" style="' + (o.bg ? 'background-image:' + o.bg + ';' : '') + (o.color ? 'border-left:10px solid ' + o.color + ';' : '') + '">' + esc(o.t) + (o.cur ? '<em>IN USE</em>' : '') + '</button>').join('') + '</div></div>').join('');
    el.querySelectorAll('.sopt').forEach((b) => b.addEventListener('click', () => { S.cu.row = +b.getAttribute('data-r'); S.cu.col = +b.getAttribute('data-o'); press('a'); }));
    el.querySelector('[data-close]').addEventListener('click', () => press('b'));
  }
  function pickArt(g, kind) {
    if (!g) return;
    openFiles({ pick: ['image', 'gif'], startIcon: 'pics', title: 'Pick a ' + (kind === 'hero' ? 'background' : 'cover') + ' for ' + g.title, onPick: (it) => {
      P.art[g.id] = Object.assign({}, P.art[g.id], { [kind]: it.url }); saveP();
      shelfKey = ''; bgKey = ''; renderAll(); toast((kind === 'hero' ? 'Background' : 'Cover') + ' updated for ' + g.title);
    } });
  }

  // ---------- Backgrounds: picture, GIF, video or an animated scene ----------
  const DYN = [
    { id: 'stars', t: 'Starfield', prev: 'radial-gradient(circle at 50% 50%, #1b2440 0, #05070c 70%)' },
    { id: 'flow', t: 'Aurora flow', prev: 'linear-gradient(160deg,#06121c,#0e4a45 45%,#3a2a7a 75%,#06070d)' },
    { id: 'grid', t: 'Neon grid', prev: 'linear-gradient(180deg,#12052a 0%,#3b0d4f 55%,#0b0614 56%,#140a22 100%)' },
    { id: 'web', t: 'Constellation', prev: 'radial-gradient(circle at 30% 30%, #142336 0, #070a10 70%)' },
    { id: 'waves', t: 'Liquid waves', prev: 'linear-gradient(180deg,#070b14 0%,#0d2a3e 60%,#134a5a 100%)' }
  ];
  const BG_DIM = [['Off', 0], ['Light', 0.22], ['Medium', 0.42], ['Strong', 0.62]];
  function bgEff() {
    const p = S.bgPrev;
    if (p) return { file: p.file || null, dyn: p.dyn || null, bg: p.bg != null ? p.bg : P.bg };
    return { file: P.bgFile || null, dyn: P.bgDyn || null, bg: P.bg };
  }
  function bgName() {
    if (P.bgFile) return (P.bgFile.kind === 'video' ? 'Video: ' : P.bgFile.kind === 'gif' ? 'GIF: ' : 'Picture: ') + P.bgFile.name;
    if (P.bgDyn) return 'Animated: ' + ((DYN.find((d) => d.id === P.bgDyn) || {}).t || P.bgDyn);
    return BGS[P.bg][0];
  }
  function bgCustomSync(e) {
    document.body.classList.toggle('bgCustom', !!(e.file || e.dyn));
    $('bgDim').style.opacity = String((BG_DIM[P.bgDim || 0] || BG_DIM[0])[1]);
    bgMediaSync(e.file); bgDynSync(e.file ? null : e.dyn);
    return !!(e.file || e.dyn);
  }
  let mediaKey = '';
  function bgMediaSync(f) {
    const k = f ? f.url : '';
    if (k === mediaKey) return;
    mediaKey = k;
    const el = $('bgMedia');
    el.classList.remove('on');
    if (!f) { setTimeout(() => { if (!mediaKey) el.innerHTML = ''; }, 900); return; }
    el.innerHTML = f.kind === 'video'
      ? '<video src="' + esc(f.url) + '" muted autoplay loop playsinline disablepictureinpicture></video>'
      : '<img class="bgPic" src="' + esc(f.url) + '" alt="">';
    const m = el.firstElementChild;
    const bad = () => { if (mediaKey !== k) return; toast('Couldn\'t load ' + f.name + '. It may have been moved or renamed.'); };
    m.addEventListener('error', bad);
    const show = () => { if (mediaKey === k) el.classList.add('on'); };
    if (f.kind === 'video') m.addEventListener('loadeddata', show, { once: true }); else if (m.complete) show(); else m.addEventListener('load', show, { once: true });
  }
  // Pause moving backgrounds while Joyryx is hidden behind a game
  setInterval(() => {
    const v = $('bgMedia') && $('bgMedia').querySelector('video');
    if (v) { if (document.hidden && !v.paused) v.pause(); else if (!document.hidden && v.paused) v.play().catch(() => {}); }
  }, 1000);

  let dynId = null, dynRaf = 0, dynSt = null, dynLast = 0, dynAcc = null, dynAccAt = 0;
  function bgDynSync(id) {
    const c = $('bgDyn');
    if (id === dynId) return;
    dynId = id; cancelAnimationFrame(dynRaf); dynSt = null;
    if (!id) { c.classList.remove('on'); return; }
    c.classList.add('on'); dynLast = 0; dynRaf = requestAnimationFrame(dynLoop);
  }
  function hexRgb(h) {
    h = String(h || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return isNaN(n) ? [62, 230, 180] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function dynLoop(t) {
    if (!dynId) return;
    dynRaf = requestAnimationFrame(dynLoop);
    if (document.hidden || (t - dynLast < 33 && dynLast)) return;
    const dt = dynLast ? Math.min(0.1, (t - dynLast) / 1000) : 0.033; dynLast = t;
    const c = $('bgDyn'), w = Math.max(320, Math.round(innerWidth / 2)), h = Math.max(180, Math.round(innerHeight / 2));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; dynSt = null; }
    if (!dynAcc || t - dynAccAt > 1000) { dynAcc = hexRgb(getComputedStyle(document.documentElement).getPropertyValue('--accent')); dynAccAt = t; }
    const x = c.getContext('2d');
    if (!dynSt) dynSt = { t: 0 };
    dynSt.t += P.calm ? 0 : dt;
    SCENES[dynId](x, w, h, dynSt.t, dynSt, dynAcc);
    if (P.calm) { cancelAnimationFrame(dynRaf); dynRaf = 0; }
  }
  const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  const SCENES = {
    stars(x, w, h, t, st, ac) {
      if (!st.s) { st.s = []; for (let i = 0; i < 420; i++) st.s.push({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }); x.fillStyle = '#05070c'; x.fillRect(0, 0, w, h); }
      x.fillStyle = 'rgba(5,7,12,.32)'; x.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.45, sp = 0.12 * (st.lastT != null ? t - st.lastT : 0.033); st.lastT = t;
      for (const s of st.s) {
        const pz = s.z; s.z -= sp;
        if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; continue; }
        const k = w * 0.5, X = cx + s.x / s.z * k, Y = cy + s.y / s.z * k, PX = cx + s.x / pz * k, PY = cy + s.y / pz * k;
        if (X < -10 || X > w + 10 || Y < -10 || Y > h + 10) { s.z = 1; continue; }
        const b = 1 - s.z;
        x.strokeStyle = s.x > 0.6 || s.y < -0.7 ? rgba(ac, b) : 'rgba(225,235,255,' + b + ')';
        x.lineWidth = Math.max(0.6, b * 2.4);
        x.beginPath(); x.moveTo(PX, PY); x.lineTo(X, Y); x.stroke();
      }
    },
    flow(x, w, h, t, st, ac) {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#04080f'); g.addColorStop(1, '#0a0b18');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'lighter';
      const cols = [ac, [120, 90, 255], [40, 170, 255], [255, 90, 170]];
      for (let k = 0; k < 4; k++) {
        const base = h * (0.28 + k * 0.1);
        for (let pass = 0; pass < 3; pass++) {
          x.beginPath();
          for (let i = 0; i <= 64; i++) {
            const px = i / 64 * w;
            const py = base + Math.sin(px * 0.006 + t * (0.35 + k * 0.08) + k * 1.7) * h * 0.08 + Math.sin(px * 0.013 - t * 0.5 + k) * h * 0.035;
            i ? x.lineTo(px, py) : x.moveTo(px, py);
          }
          x.strokeStyle = rgba(cols[k], [0.05, 0.08, 0.22][pass]);
          x.lineWidth = [70, 30, 4][pass] * (h / 540);
          x.stroke();
        }
      }
      x.globalCompositeOperation = 'source-over';
    },
    grid(x, w, h, t, st, ac) {
      const hz = h * 0.56;
      const sky = x.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#0c0420'); sky.addColorStop(1, '#3a0c4e');
      x.fillStyle = sky; x.fillRect(0, 0, w, hz);
      const r = h * 0.22, sx = w / 2, sy = hz - r * 0.35;
      const sun = x.createLinearGradient(0, sy - r, 0, sy + r); sun.addColorStop(0, '#ffd36b'); sun.addColorStop(1, '#ff3d8b');
      x.save(); x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.clip(); x.fillStyle = sun; x.fillRect(sx - r, sy - r, r * 2, r * 2);
      x.fillStyle = '#3a0c4e'; for (let i = 0; i < 7; i++) { const yy = sy + r * (0.1 + i * 0.13) + ((t * 6) % (r * 0.13)); x.fillRect(sx - r, yy, r * 2, 2 + i * 1.2); }
      x.restore();
      const fl = x.createLinearGradient(0, hz, 0, h); fl.addColorStop(0, '#16061f'); fl.addColorStop(1, '#07030c');
      x.fillStyle = fl; x.fillRect(0, hz, w, h - hz);
      x.strokeStyle = rgba(ac, 0.75); x.lineWidth = 1.4; x.shadowColor = rgba(ac, 0.9); x.shadowBlur = 8;
      for (let i = -14; i <= 14; i++) { x.beginPath(); x.moveTo(sx + i * w * 0.012, hz); x.lineTo(sx + i * w * 0.16, h); x.stroke(); }
      const ph = (t * 0.6) % 1;
      for (let i = 0; i < 14; i++) { const p = (i + ph) / 14, y = hz + (h - hz) * p * p; x.globalAlpha = Math.min(1, p * 2.2); x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
      x.globalAlpha = 1; x.shadowBlur = 0;
      x.fillStyle = rgba(ac, 0.9); x.fillRect(0, hz - 1, w, 2);
    },
    web(x, w, h, t, st, ac) {
      if (!st.n) { st.n = []; for (let i = 0; i < 80; i++) st.n.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14 }); }
      const dt = st.lastT != null ? t - st.lastT : 0.033; st.lastT = t;
      const g = x.createRadialGradient(w * 0.3, h * 0.3, 0, w * 0.5, h * 0.5, w * 0.8); g.addColorStop(0, '#101c2c'); g.addColorStop(1, '#05070c');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const n = st.n, R2 = (w * 0.11) * (w * 0.11);
      for (const p of n) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < 0) p.x += w; if (p.x > w) p.x -= w; if (p.y < 0) p.y += h; if (p.y > h) p.y -= h; }
      x.lineWidth = 1;
      for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) {
        const dx = n[i].x - n[j].x, dy = n[i].y - n[j].y, d = dx * dx + dy * dy;
        if (d < R2) { x.strokeStyle = rgba(ac, (1 - d / R2) * 0.5); x.beginPath(); x.moveTo(n[i].x, n[i].y); x.lineTo(n[j].x, n[j].y); x.stroke(); }
      }
      for (const p of n) { x.fillStyle = 'rgba(230,240,255,.85)'; x.beginPath(); x.arc(p.x, p.y, 1.6, 0, Math.PI * 2); x.fill(); }
    },
    waves(x, w, h, t, st, ac) {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#050811'); g.addColorStop(1, '#0b1a28');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const layers = [[0.55, 0.05, [30, 70, 120]], [0.63, 0.07, [20, 110, 140]], [0.72, 0.1, ac], [0.82, 0.14, [70, 60, 160]]];
      layers.forEach(([y0, a, c], k) => {
        x.beginPath(); x.moveTo(0, h);
        for (let i = 0; i <= 80; i++) { const px = i / 80 * w; x.lineTo(px, h * y0 + Math.sin(px * 0.008 + t * (0.4 + k * 0.15) + k) * h * 0.035 + Math.sin(px * 0.021 - t * 0.6) * h * 0.012); }
        x.lineTo(w, h); x.closePath();
        const lg = x.createLinearGradient(0, h * y0 - h * 0.05, 0, h); lg.addColorStop(0, rgba(c, 0.55 + a)); lg.addColorStop(1, rgba(c, 0.08));
        x.fillStyle = lg; x.fill();
      });
    }
  };
  function setBgFile(it) {
    P.bgFile = { kind: it.kind, path: it.path, url: it.url, name: it.name }; P.bgDyn = null; S.bgPrev = null; saveP();
    bgKey = ''; renderHero(); if (S.sheet) renderSheet();
    toast('Background set: ' + it.name);
  }
  function pickBg(kind) {
    openFiles({
      pick: kind === 'video' ? ['video'] : ['image', 'gif'], startIcon: kind === 'video' ? 'vids' : 'pics',
      title: kind === 'video' ? 'Pick a video for your background' : 'Pick a picture or GIF for your background',
      onPick: (it) => setBgFile(it)
    });
  }

  // ---------- Files: a controller file manager ----------
  // Rails of places on the left, the folder in the middle, a live preview on the right.
  // A opens, B goes up, X is the action menu, Y selects, + pastes, LB/RB jump between places.
  const FM_IC = {
    folder: 'M3 6h6l2 2h10v11H3z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01', gif: 'M4 5h16v14H4zM8 12h3M8 10v4M14 10v4M17 10h-1.5v4M16 12h1',
    video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', audio: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    archive: 'M5 3h14v18H5zM11 3v2h2v2h-2v2h2v2h-2v3h2', app: 'M4 5h16v14H4zM4 9h16M7 7h.01', doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
    rom: 'M7 3h10v18H7zM10 7h4M10 11h4M9 21v-3M12 21v-3M15 21v-3', file: 'M6 3h9l4 4v14H6zM14 3v5h5', drive: 'M3 14h18v6H3zM5 14l2-9h10l2 9M7 17h.01M10 17h3',
    desktop: 'M3 4h18v12H3zM8 20h8M12 16v4', docs: 'M6 3h9l4 4v14H6zM14 3v5h5', down: 'M12 3v12M7 10l5 5 5-5M4 20h16', pics: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
    vids: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', music: 'M9 18V6l10-2v12', shot: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'
  };
  const SHARED = ['zip', '7z', 'iso', 'bin', 'chd', 'cue', 'img', 'rvz'];
  function fmSystem(it) {
    if (!it || it.dir) return null;
    const sy = (S.emuInfo && S.emuInfo.systems) || [];
    let s = sy.find((x) => (x.ext || []).includes(it.ext));
    if (!s && SHARED.includes(it.ext)) { const parts = it.path.toLowerCase().split(/[\\/]/); s = sy.find((x) => parts.includes(x.id)); }
    return s || null;
  }
  const fmGame = (it) => it && S.emu.find((g) => g.file && g.file.toLowerCase() === it.path.toLowerCase());
  const inGameFolder = (p) => ((S.emuInfo && S.emuInfo.folders) || []).some((f) => p.toLowerCase().startsWith(String(f).toLowerCase()));
  const joinP = (a, b) => a + (/[\\/]$/.test(a) ? '' : '\\') + b;
  function fmSize(n) { if (!n) return ''; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + ' ' + u[i]; }
  function fmDate(ms) { if (!ms) return ''; const d = new Date(ms); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
  function fmKindName(it) {
    if (it.dir) return 'Folder';
    const s = fmSystem(it); if (s && !['image', 'gif', 'video'].includes(it.kind)) return s.t + ' game';
    return ({ image: 'Picture', gif: 'GIF', video: 'Video', audio: 'Music', archive: 'Archive', app: 'Program', doc: 'Document' })[it.kind] || ((it.ext || 'file').toUpperCase() + ' file');
  }
  function fmIcon(it) { if (it.dir) return FM_IC.folder; if (fmSystem(it) && !['image', 'gif', 'video'].includes(it.kind)) return FM_IC.rom; return FM_IC[it.kind] || FM_IC.file; }
  const fmItems = (o) => (o.data && o.data.items) || [];
  const fmCur = (o) => fmItems(o)[o.i];
  const fmPickable = (o, it) => !!(o.pick && it && !it.dir && o.pick.includes(it.kind));
  function fmTargets(o) { const sel = Object.keys(o.sel); if (sel.length) return sel; const it = fmCur(o); return it ? [it.path] : []; }

  function openFiles(opts) {
    opts = opts || {};
    const o = { type: 'files', back: opts.back || null, startDir: opts.back ? opts.dir || '' : '', dir: opts.dir || '', data: null, places: [], zone: 'list', i: 0, pi: 0, sel: {}, pick: opts.pick || null, onPick: opts.onPick || null, title: opts.title || '', sort: 'name', hidden: false, menu: null, ask: null, busy: null, hist: {}, loading: true };
    S.files = o;
    openOv(o);
    R.filesPlaces().then((pl) => {
      o.places = pl || [];
      if (!o.dir) { const st = o.places.find((p) => p.icon === (opts.startIcon || 'down')) || o.places[0]; o.dir = st ? st.path : 'C:\\'; }
      fmLoad(o);
    });
    if (!S.emuInfo) R.emuInfo().then((i) => { S.emuInfo = i; fmDraw(o); }).catch(() => {});
    return o;
  }
  const fmDraw = (o) => { if (S.ov === o) renderOverlay(); };
  function fmBack(o) { S.files = o; openOv(o); }
  async function fmLoad(o, dir, focus) {
    if (dir != null && dir !== o.dir) { o.hist[o.dir] = o.i; o.dir = dir; o.sel = {}; }
    o.loading = true; fmDraw(o);
    const d = await R.filesList(o.dir, { sort: o.sort, hidden: o.hidden });
    if (S.files !== o) return;
    o.data = d; o.loading = false;
    const fi = focus ? d.items.findIndex((x) => x.path.toLowerCase() === focus.toLowerCase()) : -1;
    o.i = fi >= 0 ? fi : Math.min(o.hist[o.dir] || 0, Math.max(0, d.items.length - 1));
    let best = -1, len = 0;
    o.places.forEach((p, i) => { const pp = p.path.toLowerCase(); if (o.dir.toLowerCase().startsWith(pp) && pp.length > len) { best = i; len = pp.length; } });
    if (best >= 0) o.pi = best;
    fmDraw(o);
  }
  function fmEmuRefresh(paths) { if ((paths || []).some((p) => p && inGameFolder(p))) loadEmu(false); }

  function renderFiles(o) {
    const items = fmItems(o), it = fmCur(o), nSel = Object.keys(o.sel).length;
    // left: places
    let lastG = '';
    const rail = o.places.map((p, i) => {
      const head = p.group !== lastG ? '<div class="fmG">' + esc(p.group) + '</div>' : ''; lastG = p.group;
      const bar = p.total ? '<span class="fmBar"><i style="width:' + Math.round((1 - p.free / p.total) * 100) + '%"></i></span><small>' + fmSize(p.free) + ' free</small>' : '';
      return head + '<button class="fmP' + (i === o.pi ? ' cur' : '') + (o.zone === 'rail' && i === o.pi ? ' on' : '') + '" data-p="' + i + '">' + svg(FM_IC[p.icon] || FM_IC.folder) + '<span><b>' + esc(p.name) + '</b>' + bar + '</span></button>';
    }).join('');
    // middle: rows (only the ones near the focus are drawn, so huge folders stay quick)
    const RH = 58, from = Math.max(0, o.i - 40), to = Math.min(items.length, o.i + 60);
    let rows = '';
    if (o.loading && !o.data) rows = '<div class="fmEmpty">Opening…</div>';
    else if (o.data && o.data.error) rows = '<div class="fmEmpty">' + esc(o.data.error) + '<br><small>Press B to go back.</small></div>';
    else if (!items.length) rows = '<div class="fmEmpty">This folder is empty.' + (S.fclip ? '<br><small>Press ' + esc(menuKey()) + ' to paste here.</small>' : '') + '</div>';
    else {
      rows = '<div style="height:' + from * RH + 'px"></div>';
      for (let i = from; i < to; i++) {
        const x = items[i], sys = fmSystem(x), dim = o.pick && !x.dir && !fmPickable(o, x);
        const thumb = x.url && x.kind !== 'video' ? '<img src="' + esc(x.url) + '" alt="" loading="lazy">' : svg(fmIcon(x));
        rows += '<button class="fmr' + (i === o.i && o.zone === 'list' ? ' on' : '') + (o.sel[x.path] ? ' sel' : '') + (dim ? ' dim' : '') + (S.fclip && S.fclip.op === 'move' && S.fclip.paths.includes(x.path) ? ' cut' : '') + '" data-i="' + i + '">' +
          '<span class="fmIc' + (x.dir ? ' d' : '') + '"' + (sys && !x.dir ? ' style="--sc:' + sys.c + '"' : '') + '>' + thumb + '</span>' +
          '<span class="fmN"><b>' + esc(x.name) + '</b><small>' + esc(fmKindName(x)) + (fmGame(x) ? ' · in your library' : '') + '</small></span>' +
          '<span class="fmS">' + esc(fmSize(x.size)) + '</span><span class="fmD">' + esc(fmDate(x.mtime)) + '</span>' +
          '<span class="fmChk">' + (o.sel[x.path] ? svg('M5 13l4 4L19 7') : '') + '</span></button>';
      }
      rows += '<div style="height:' + Math.max(0, items.length - to) * RH + 'px"></div>';
    }
    // right: preview of what's focused
    let prev = '';
    if (it) {
      const sys = fmSystem(it), g = fmGame(it);
      let media = '<div class="fmBig' + (it.dir ? ' d' : '') + '"' + (sys ? ' style="--sc:' + sys.c + '"' : '') + '>' + svg(fmIcon(it)) + (sys && !it.dir ? '<em>' + esc(sys.t) + '</em>' : '') + '</div>';
      if (it.kind === 'video' && it.url) media = '<video class="fmMedia" src="' + esc(it.url) + '" muted autoplay loop playsinline></video>';
      else if (it.url) media = '<img class="fmMedia" src="' + esc(it.url) + '" alt="">';
      const facts = [fmKindName(it), it.size ? fmSize(it.size) : '', it.mtime ? 'Changed ' + fmDate(it.mtime) : ''].filter(Boolean).join(' · ');
      let note = '';
      if (g) note = '<p class="fmNote ok">' + svg('M5 13l4 4L19 7') + 'In your Emulators library. Press A to play.</p>';
      else if (sys && !it.dir) note = '<p class="fmNote">' + (inGameFolder(it.path) ? 'In a game folder. Rescan Emulators if it isn\'t showing.' : 'Not in a game folder yet. Press X › Move to ROMs folder › ' + esc(sys.t) + ' to add it.') + '</p>';
      else if (o.pick && fmPickable(o, it)) note = '<p class="fmNote ok">' + svg('M5 13l4 4L19 7') + 'Press A to use this.</p>';
      else if (o.pick && !it.dir) note = '<p class="fmNote">This kind of file can\'t be used here.</p>';
      prev = media + '<h3>' + esc(it.name) + '</h3><p class="fmFacts">' + esc(facts) + '</p>' + note +
        '<div class="fmKeys"><span>' + glyph('a') + esc(fmAName(o, it)) + '</span><span>' + glyph('x') + 'More actions</span><span>' + glyph('y') + (o.pick && o.pick.includes('folder') ? 'Use this folder' : (o.sel[it.path] ? 'Unselect' : 'Select')) + '</span></div>';
    } else prev = '<div class="fmBig d">' + svg(FM_IC.folder) + '</div><h3>' + esc(o.dir.split(/[\\/]/).filter(Boolean).pop() || o.dir) + '</h3>';
    // breadcrumb
    const parts = o.dir.split(/[\\/]/).filter(Boolean);
    const crumbs = parts.map((p, i) => '<span' + (i === parts.length - 1 ? ' class="last"' : '') + '>' + esc(p) + '</span>').join('<i>›</i>');
    const sp = o.data && o.data.space;
    let foot = '';
    if (o.busy) foot = '<div class="fmClip busy"><b>' + esc(o.busy.t) + '</b><span>' + esc(o.busy.name || '') + '</span><span class="dlbar"><i style="width:' + Math.round((o.busy.i / Math.max(1, o.busy.n)) * 100) + '%"></i></span></div>';
    else if (S.fclip) foot = '<div class="fmClip">' + svg(S.fclip.op === 'move' ? 'M5 12h14M13 6l6 6-6 6' : 'M8 8h11v11H8zM5 16V5h11') + '<b>' + S.fclip.paths.length + ' item' + (S.fclip.paths.length === 1 ? '' : 's') + ' ready to ' + (S.fclip.op === 'move' ? 'move' : 'copy') + '</b><span>Go to a folder and press <span class="k">' + esc(menuKey()) + '</span> to paste here</span></div>';
    else if (nSel) foot = '<div class="fmClip">' + svg('M5 13l4 4L19 7') + '<b>' + nSel + ' selected</b><span>Press X to copy, move or recycle them</span></div>';
    let modal = '';
    if (o.menu) modal = '<div class="fmModal"><div class="fmMenu"><div class="k">' + esc(o.menu.title) + '</div>' + o.menu.items.map((m, i) => '<button class="fmMi' + (i === o.menu.i ? ' on' : '') + (m.danger ? ' danger' : '') + '" data-m="' + i + '">' + (m.ic ? svg(m.ic) : '') + '<span><b>' + esc(m.t) + '</b>' + (m.d ? '<small>' + esc(m.d) + '</small>' : '') + '</span></button>').join('') + '</div></div>';
    if (o.ask) modal = '<div class="fmModal"><div class="dialog"><h2>' + esc(o.ask.title) + '</h2><p style="white-space:pre-line">' + esc(o.ask.body) + '</p><div class="btns"><button class="btn ' + (o.ask.danger ? 'danger' : 'primary') + '" data-ask="ok">' + glyph('a') + esc(o.ask.ok) + '</button><button class="btn ghost" data-ask="no">' + glyph('b') + 'Cancel</button></div></div></div>';
    return '<div class="screen fm' + (o.pick ? ' picking' : '') + '"><div class="fmHead"><div><span class="label">' + (o.pick ? 'CHOOSE A FILE' : 'FILES') + '</span><h2>' + esc(o.title || 'Files') + '</h2></div>' +
      '<div class="fmCrumb">' + svg(FM_IC.folder) + crumbs + '</div><div class="fmMeta">' + (items.length ? items.length + ' item' + (items.length === 1 ? '' : 's') + ' · ' : '') + 'Sorted by ' + o.sort + (sp ? ' · ' + fmSize(sp.free) + ' free' : '') + '</div></div>' +
      '<div class="fmBody"><aside class="fmRail">' + rail + '</aside><section class="fmList">' + rows + '</section><aside class="fmPrev">' + prev + '</aside></div>' + foot + modal + '</div>';
  }
  function fmAName(o, it) {
    if (!it) return 'Open';
    if (it.dir) return 'Open folder';
    if (o.pick) return fmPickable(o, it) ? 'Use this' : 'Can\'t use';
    if (fmGame(it)) return 'Play';
    if (['image', 'gif', 'video'].includes(it.kind)) return 'Actions';
    return 'Actions';
  }
  function fmHints(o) {
    if (o.ask) return [['a', o.ask.ok], ['b', 'Cancel']];
    if (o.menu) return [['▲▼', 'Move'], ['a', 'Choose'], ['b', 'Close']];
    if (o.zone === 'rail') return [['▲▼', 'Places'], ['a', 'Open'], ['▶', 'Files'], ['b', 'Close']];
    const an = fmAName(o, fmCur(o)), h = [['▲▼', 'Move'], ['a', an], ['b', o.data && o.data.parent && !(o.startDir && o.dir.toLowerCase() === o.startDir.toLowerCase()) ? 'Up a folder' : 'Back']];
    if (an !== 'Actions') h.push(['x', 'Actions']);
    h.push(['y', o.pick && o.pick.includes('folder') ? 'Use folder' : 'Select']);
    h.push(['LB/RB', 'Places']);
    if (S.fclip) h.push([menuKey(), 'Paste']);
    return h;
  }
  function fmClose(o) { S.files = null; closeOv(); if (o.back && !o.picked) { const b = o.back; o.back = null; b(); } }
  function fmActions(o) {
    const it = fmCur(o), tg = fmTargets(o), many = tg.length > 1, nm = many ? tg.length + ' items' : (it ? it.name : '');
    const items = [];
    if (it && !many) {
      const sys = fmSystem(it), g = fmGame(it);
      if (it.dir) items.push({ t: 'Open', ic: FM_IC.folder, run: () => fmLoad(o, it.path) });
      if (g) items.push({ t: 'Play ' + g.title, ic: 'M8 5l11 7-11 7z', run: () => { fmClose(o); launch(g); } });
      if (sys && !it.dir && !inGameFolder(it.path) && S.emuInfo) items.push({ t: 'Move to ROMs folder › ' + sys.t, d: 'Puts it where Emulators finds it', ic: FM_IC.rom, run: () => fmTransfer(o, [it.path], joinP(S.emuInfo.root, sys.id), true) });
      if (!sys && !it.dir && ['zip', '7z', 'iso', 'bin', 'chd', 'cue', 'img'].includes(it.ext) && S.emuInfo) items.push({ t: 'Move to ROMs folder…', d: 'Pick which system it is for', ic: FM_IC.rom, run: () => fmSysMenu(o, it) });
      if (it.dir && S.emuInfo && !inGameFolder(it.path)) items.push({ t: 'Add to Emulators as a game folder', d: 'Joyryx scans it for games', ic: FM_IC.rom, run: () => R.emuAddFolder(it.path).then((info) => { S.emuInfo = info; toast('Added ' + it.name + ' to Emulators · scanning…'); loadEmu(true); fmDraw(o); }) });
      if (['image', 'gif', 'video'].includes(it.kind)) items.push({ t: 'Set as dashboard background', d: 'Shows behind Joyryx\'s Home', ic: FM_IC.pics, run: () => setBgFile(it) });
      if (!it.dir && !g) items.push({ t: 'Open in its Windows app', d: it.kind === 'app' ? 'Joyryx asks before running programs' : '', ic: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', run: () => fmOpenFile(o, it) });
    }
    if (tg.length) {
      items.push({ t: 'Copy ' + nm, d: 'Then paste it in another folder', ic: 'M8 8h11v11H8zM5 16V5h11', run: () => { S.fclip = { op: 'copy', paths: tg.slice() }; o.sel = {}; toast('Ready to copy. Go to a folder and press ' + menuKey() + ' to paste.'); fmDraw(o); } });
      items.push({ t: 'Move ' + nm, d: 'Then paste it in another folder', ic: 'M5 12h14M13 6l6 6-6 6', run: () => { S.fclip = { op: 'move', paths: tg.slice() }; o.sel = {}; toast('Ready to move. Go to a folder and press ' + menuKey() + ' to paste.'); fmDraw(o); } });
    }
    if (S.fclip) items.push({ t: 'Paste here', d: S.fclip.paths.length + ' item' + (S.fclip.paths.length === 1 ? '' : 's') + ' · ' + (S.fclip.op === 'move' ? 'move' : 'copy'), ic: 'M9 4h6v3H9zM6 6h12v15H6z', run: () => fmPaste(o) });
    if (it && !many) items.push({ t: 'Rename', ic: 'M4 20h4L19 9l-4-4L4 16z', run: () => fmRename(o, it) });
    items.push({ t: 'New folder here', ic: 'M3 6h6l2 2h10v11H3zM12 11v5M9.5 13.5h5', run: () => fmNewFolder(o) });
    if (tg.length) items.push({ t: 'Move ' + nm + ' to the Recycle Bin', d: 'You can restore it from the Recycle Bin', ic: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', danger: true, run: () => fmTrash(o, tg) });
    if (items.length) items.push({ t: 'Select all', ic: 'M5 13l4 4L19 7', run: () => { fmItems(o).forEach((x) => (o.sel[x.path] = true)); fmDraw(o); } });
    if (S.fclip) items.push({ t: 'Cancel copy or move', ic: 'M6 6l12 12M18 6L6 18', run: () => { S.fclip = null; fmDraw(o); } });
    items.push({ t: 'Sort by: ' + o.sort, d: 'Name, date or size', ic: 'M4 6h16M6 12h12M9 18h6', run: () => { o.sort = { name: 'date', date: 'size', size: 'name' }[o.sort]; fmLoad(o); } });
    items.push({ t: 'Hidden files: ' + (o.hidden ? 'shown' : 'hidden'), ic: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', run: () => { o.hidden = !o.hidden; fmLoad(o); } });
    o.menu = { title: nm ? nm.toUpperCase() : 'THIS FOLDER', items, i: 0 };
    sfx('ok'); fmDraw(o);
  }
  function fmSysMenu(o, it) {
    const sy = ((S.emuInfo && S.emuInfo.systems) || []).filter((s) => s.id !== 'arcade' || true);
    o.menu = { title: 'WHICH SYSTEM IS ' + it.name.toUpperCase() + ' FOR?', i: 0, items: sy.map((s) => ({ t: s.t, ic: FM_IC.rom, run: () => fmTransfer(o, [it.path], joinP(S.emuInfo.root, s.id), true) })) };
    fmDraw(o);
  }
  async function fmTransfer(o, paths, dest, move) {
    o.busy = { t: move ? 'Moving' : 'Copying', i: 0, n: paths.length, name: '' }; fmDraw(o);
    const r = await (move ? R.filesMove(paths, dest) : R.filesCopy(paths, dest));
    o.busy = null;
    if (r.error) toast(r.error);
    else if (r.failed && r.failed.length) toast((r.done.length ? r.done.length + ' done, ' : '') + r.failed.length + ' couldn\'t be ' + (move ? 'moved' : 'copied') + ': ' + r.failed[0].name + ' (' + r.failed[0].why + ')');
    else toast((move ? 'Moved ' : 'Copied ') + paths.length + ' item' + (paths.length === 1 ? '' : 's') + ' to ' + (dest.split(/[\\/]/).filter(Boolean).pop() || dest));
    fmEmuRefresh(paths.concat([dest]));
    if (S.files === o) fmLoad(o);
    return r;
  }
  async function fmPaste(o) {
    const c = S.fclip; if (!c) return;
    if (c.op === 'move') S.fclip = null;
    sfx('ok');
    await fmTransfer(o, c.paths, o.dir, c.op === 'move');
  }
  function fmRename(o, it) {
    openTextIn({ title: 'Rename', sub: it.name, value: it.name, cancel: () => fmBack(o),
      done: (v) => { fmBack(o); if (!v || v === it.name) return; R.filesRename(it.path, v).then((r) => { if (r.error) toast(r.error); else { toast('Renamed to ' + v); if (S.fclip) S.fclip.paths = S.fclip.paths.map((p) => (p === it.path ? r.path : p)); if (P.bgFile && P.bgFile.path === it.path) { P.bgFile = null; saveP(); bgKey = ''; renderHero(); } fmEmuRefresh([it.path]); } fmLoad(o, null, r.path); }); } });
  }
  function fmNewFolder(o) {
    openTextIn({ title: 'New folder', sub: 'In ' + o.dir, value: 'New folder', cancel: () => fmBack(o),
      done: (v) => { fmBack(o); R.filesMkdir(o.dir, v).then((r) => { if (r.error) toast(r.error); fmLoad(o, null, r.path); }); } });
  }
  function fmTrash(o, paths) {
    const n = paths.length, name = n === 1 ? paths[0].split(/[\\/]/).pop() : n + ' items';
    o.ask = { title: 'Move ' + name + ' to the Recycle Bin?', body: 'You can get ' + (n === 1 ? 'it' : 'them') + ' back from the Recycle Bin on the Windows desktop.', ok: 'Recycle', danger: true, onOk: async () => {
      const r = await R.filesTrash(paths);
      o.sel = {};
      if (r.failed && r.failed.length) toast(r.failed.length + ' couldn\'t be recycled: ' + r.failed[0].name + ' (' + r.failed[0].why + ')'); else toast('Moved ' + name + ' to the Recycle Bin');
      if (S.fclip) S.fclip.paths = S.fclip.paths.filter((p) => !paths.includes(p));
      fmEmuRefresh(paths); fmLoad(o);
    } };
    fmDraw(o);
  }
  async function fmOpenFile(o, it) {
    const r = await R.filesOpen(it.path, false);
    if (r && r.error === 'confirm') {
      o.ask = { title: 'Run ' + it.name + '?', body: 'This is a program or script. Only run it if you trust where it came from.', ok: 'Run it', danger: true, onOk: () => R.filesOpen(it.path, true).then((x) => { if (x.error) toast(x.error); else toast('Opened ' + it.name + ' on the Windows desktop'); }) };
      fmDraw(o); return;
    }
    if (r && r.error) toast(r.error); else toast('Opened ' + it.name + ' in its Windows app');
  }
  function fmPress(k) {
    const o = S.ov; if (!o || o.busy) return;
    if (o.ask) {
      if (k === 'a') { const fn = o.ask.onOk; o.ask = null; sfx('ok'); fmDraw(o); fn(); }
      if (k === 'b') { o.ask = null; sfx('back'); fmDraw(o); }
      return;
    }
    if (o.menu) {
      const m = o.menu;
      if (k === 'up' || k === 'down') { m.i = wrap(m.i, k === 'up' ? -1 : 1, m.items.length); sfx('move'); fmDraw(o); }
      if (k === 'a') { const run = m.items[m.i].run; o.menu = null; sfx('ok'); fmDraw(o); run(); }
      if (k === 'b' || k === 'x') { o.menu = null; sfx('back'); fmDraw(o); }
      return;
    }
    const items = fmItems(o), it = fmCur(o);
    if (k === 'lb' || k === 'rb') { if (!o.places.length) return; o.pi = (o.pi + (k === 'lb' ? o.places.length - 1 : 1)) % o.places.length; sfx('move'); fmLoad(o, o.places[o.pi].path); return; }
    if (k === 'menu') { if (S.fclip) fmPaste(o); else { o.sort = { name: 'date', date: 'size', size: 'name' }[o.sort]; toast('Sorted by ' + o.sort); fmLoad(o); } return; }
    if (o.zone === 'rail') {
      if (k === 'up' || k === 'down') { o.pi = wrap(o.pi, k === 'up' ? -1 : 1, o.places.length); sfx('move'); fmDraw(o); }
      if (k === 'a') { sfx('ok'); o.zone = 'list'; fmLoad(o, o.places[o.pi].path); }
      if (k === 'right') { o.zone = 'list'; sfx('move'); fmDraw(o); }
      if (k === 'b') { sfx('back'); fmClose(o); }
      return;
    }
    if (k === 'up' || k === 'down') { if (!items.length) return; o.i = wrap(o.i, k === 'up' ? -1 : 1, items.length); sfx('move'); fmDraw(o); return; }
    if (k === 'right') { if (!items.length) return; o.i = Math.min(items.length - 1, o.i + 8); sfx('move'); fmDraw(o); return; }
    if (k === 'left') { o.zone = 'rail'; sfx('move'); fmDraw(o); return; }
    if (k === 'b') { if (Object.keys(o.sel).length) { o.sel = {}; sfx('back'); fmDraw(o); return; } if (o.data && o.data.parent && !(o.startDir && o.dir.toLowerCase() === o.startDir.toLowerCase())) { sfx('back'); const from = o.dir; fmLoad(o, o.data.parent, from); } else { sfx('back'); fmClose(o); } return; }
    if (k === 'x') { fmActions(o); return; }
    if (k === 'y') {
      if (o.pick && o.pick.includes('folder')) { const fn = o.onPick, d = o.dir; sfx('ok'); fmClose(o); fn && fn({ dir: true, path: d }); return; }
      if (it) { if (o.sel[it.path]) delete o.sel[it.path]; else o.sel[it.path] = true; o.i = Math.min(items.length - 1, o.i + 1); sfx('move'); fmDraw(o); }
      return;
    }
    if (k === 'a') {
      if (!it) return;
      if (it.dir) { sfx('ok'); fmLoad(o, it.path); return; }
      if (o.pick) { if (fmPickable(o, it)) { const fn = o.onPick; sfx('ok'); fmClose(o); fn && fn(it); } else { sfx('back'); toast('Pick a ' + o.pick.map((p) => ({ image: 'picture', gif: 'GIF', video: 'video', folder: 'folder' })[p]).join(' or ')); } return; }
      const g = fmGame(it);
      if (g) { fmClose(o); launch(g); return; }
      fmActions(o);
    }
  }

  // ---------- Control Center: power, TV mode, sound, Bluetooth, Wi-Fi, phone remote, running apps, files ----------
  const PC = { audio: null, apps: [], disp: null, bright: null, wifi: null, bt: null, btRadio: null, btFound: null, btBusy: '', procs: null, remote: null, places: null, emuDirs: null };
  const CC_SECS = [
    { id: 'power', t: 'Power', ic: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0' },
    { id: 'display', t: 'Display & TV', ic: 'M3 4h18v12H3zM8 20h8M12 16v4' },
    { id: 'sound', t: 'Sound', ic: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11' },
    { id: 'bluetooth', t: 'Bluetooth', ic: 'M7 7l10 10-5 4V3l5 4L7 17' },
    { id: 'wifi', t: 'Wi-Fi', ic: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01' },
    { id: 'remote', t: 'Phone remote', ic: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2' },
    { id: 'discord', t: 'Discord', ic: 'M7 8c3-1.5 7-1.5 10 0M7 16c3 1.5 7 1.5 10 0M8 8l-2 8M16 8l2 8M9.5 12.5h.01M14.5 12.5h.01' },
    { id: 'apps', t: 'Running apps', ic: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
    { id: 'doctor', t: 'Game Doctor', ic: 'M12 21s-8-5.5-8-11a5 5 0 0 1 8-4 5 5 0 0 1 8 4c0 5.5-8 11-8 11zM12 9v5M9.5 11.5h5' },
    { id: 'storage', t: 'Storage', ic: 'M3 14h18v6H3zM5 14l2-9h10l2 9M7 17h.01' },
    { id: 'files', t: 'Files', ic: 'M3 6h6l2 2h10v11H3z' }
  ];
  const PROJECT = [['extend', 'Extend across screens'], ['external', 'Second screen only (TV)'], ['internal', 'PC screen only'], ['clone', 'Duplicate both screens']];
  const LAYOUTS = [['default', 'Standard'], ['nintendo', 'Nintendo positions (A↔B, X↔Y)'], ['dpad', 'Left stick works as D-pad'], ['nintendo_dpad', 'Nintendo positions + stick as D-pad']];
  function openCC(sec) {
    if (isGuest() && !['sound'].includes(sec)) { guestBlock('Control Center'); return; }
    const i = Math.max(0, CC_SECS.findIndex((s) => s.id === sec));
    const o = { type: 'cc', sec: i, row: 0, col: sec ? 1 : 0, ask: null };
    openOv(o); ccLoad(o);
    return o;
  }
  const ccLive = (o) => S.ov === o;
  async function ccLoad(o) {
    const id = CC_SECS[o.sec].id;
    try {
      if (id === 'display') { const [d, b] = await Promise.all([R.pcDisplays(), R.pcBrightness()]); PC.disp = d; PC.bright = b; }
      if (id === 'sound') { const [a, ap] = await Promise.all([R.pcAudio(), R.pcApps()]); PC.audio = a; PC.apps = Array.isArray(ap) ? ap : []; renderQbar(); }
      if (id === 'bluetooth') { const [r, l] = await Promise.all([R.pcBtRadio(), R.pcBtList()]); PC.btRadio = r; PC.bt = Array.isArray(l) ? l : []; }
      if (id === 'wifi') { PC.wifi = await R.pcWifi(); renderQbar(); }
      if (id === 'remote') PC.remote = await R.remoteStatus();
      if (id === 'apps') { const p = await R.pcProcs(); PC.procs = Array.isArray(p) ? p : []; }
      if (id === 'files') { const [pl, d] = await Promise.all([R.filesPlaces(), R.emuDirs()]); PC.places = pl; PC.emuDirs = d; }
      if (id === 'discord') { await plRefresh(); await dcLoad(null, false); }
      if (id === 'doctor' || id === 'storage') PC.places = await R.filesPlaces();
      if (id === 'apps') PC.boost = await R.pcBoostGet();
      if (id === 'power') PC.night = await R.pcNightGet();
    } catch (e) {}
    if (ccLive(o)) renderOverlay();
  }
  function ccErr(r) { return r && r.error ? (r.error === 'Windows only' ? 'This works on Windows' : r.error) : ''; }
  function mbLabel(b) { return b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB'; }
  function rallyDisplay() { const d = PC.disp && PC.disp.displays; return d ? (d.find((x) => x.rally) || d[0]) : null; }
  function profSummary(p) {
    if (!p) return 'Not set up yet. Set the screen, resolution and sound below, then save.';
    return [p.project ? (PROJECT.find((x) => x[0] === p.project) || [0, ''])[1] : '', p.rallyLabel ? 'Joyryx on ' + p.rallyLabel : '', p.mode ? p.mode[0] + '×' + p.mode[1] + ' ' + p.mode[2] + ' Hz' : '', p.audioName ? 'Sound: ' + p.audioName : ''].filter(Boolean).join(' · ');
  }
  async function saveProfile(kind) {
    const d = rallyDisplay(), a = PC.audio && PC.audio.devices ? PC.audio.devices.find((x) => x.on) : null;
    if (!PC.audio) PC.audio = await R.pcAudio();
    const aa = a || (PC.audio && PC.audio.devices ? PC.audio.devices.find((x) => x.on) : null);
    P.pcProfiles = Object.assign({}, P.pcProfiles, { [kind]: { project: P.pcProject || null, rallyLabel: d ? d.label : '', mode: d && d.w32 ? [d.w32.w, d.w32.h, d.w32.hz] : null, audio: aa ? aa.id : '', audioName: aa ? aa.name : '' } });
    saveP(); toast((kind === 'tv' ? 'TV' : 'Desk') + ' mode saved: ' + profSummary(P.pcProfiles[kind]));
  }
  async function applyProfile(kind) {
    const p = (P.pcProfiles || {})[kind];
    if (!p) { toast('Set up ' + (kind === 'tv' ? 'TV' : 'desk') + ' mode first: choose the screen, resolution and sound, then Save'); return; }
    toast('Switching to ' + (kind === 'tv' ? 'TV' : 'desk') + ' mode…');
    if (p.project) { await R.pcProject(p.project); P.pcProject = p.project; saveP(); await new Promise((r) => setTimeout(r, 3500)); }
    const dd = await R.pcDisplays(); PC.disp = dd;
    const d = (dd.displays || []).find((x) => x.label === p.rallyLabel);
    if (d && !d.rally) { await R.pcRallyOn(d.id); await new Promise((r) => setTimeout(r, 900)); }
    if (d && d.w32 && p.mode && (d.w32.w !== p.mode[0] || d.w32.h !== p.mode[1] || d.w32.hz !== p.mode[2])) await R.pcSetMode(d.w32.dev, p.mode[0], p.mode[1], p.mode[2]);
    if (p.audio) await R.pcSetDefault(p.audio);
    PC.audio = await R.pcAudio(); renderQbar();
    toast((kind === 'tv' ? 'TV' : 'Desk') + ' mode is on');
    if (S.ov && S.ov.type === 'cc') ccLoad(S.ov);
  }
  // Changing resolution: keep it only if you press A within 15 seconds, so a blank TV fixes itself.
  async function tryMode(o, d, mode) {
    const old = [d.w32.w, d.w32.h, d.w32.hz];
    const r = await R.pcSetMode(d.w32.dev, mode[0], mode[1], mode[2]);
    if (r && (r.error || r.code < 0)) { toast('This screen didn\'t accept ' + mode[0] + '×' + mode[1] + ' ' + mode[2] + ' Hz'); return; }
    o.ask = { title: 'Keep this display setting?', body: mode[0] + '×' + mode[1] + ' at ' + mode[2] + ' Hz. If the screen looks wrong or goes blank, wait and it goes back by itself.', ok: 'Keep it', left: 15, countdown: true,
      onOk: () => { ccLoad(o); toast('Display setting kept'); },
      onNo: async () => { await R.pcSetMode(d.w32.dev, old[0], old[1], old[2]); toast('Display setting put back'); ccLoad(o); } };
    renderOverlay();
    const tick = setInterval(() => {
      if (!o.ask || !o.ask.countdown) { clearInterval(tick); return; }
      o.ask.left--; if (o.ask.left <= 0) { clearInterval(tick); const fn = o.ask.onNo; o.ask = null; fn(); } else if (ccLive(o)) renderOverlay();
    }, 1000);
  }
  function ccSections(o) {
    const id = CC_SECS[o.sec].id, rows = [];
    let card = '', note = '';
    if (id === 'power') {
      const pw = (a, t, d, danger) => rows.push({ t, d, type: 'action', act: t, danger, run: () => powerAsk(a, t, () => openCC('power')) });
      rows.push({ t: 'Sleep', d: 'Rest mode. Games wait where you left them. Press a controller button to wake.', type: 'action', act: 'Sleep', run: () => { closeOv(); restMode(); } });
      pw('shutdown', 'Shut down', 'Turns the PC off. Save your game first.', true);
      pw('restart', 'Restart', 'Turns the PC off and on again. Joyryx comes back if console mode is on.', true);
      pw('hibernate', 'Hibernate', 'Saves everything and powers off. Only works if Windows has hibernate turned on.');
      pw('lock', 'Lock the PC', 'Shows the Windows lock screen.');
      pw('signout', 'Sign out of Windows', 'Closes your apps and signs out.', true);
      pw('firmware', 'Restart into BIOS / UEFI', 'For changing hardware settings. Windows asks for permission first.', true);
      rows.push({ t: 'Sleep timer', d: S.sleepAt ? 'Sleeping at ' + new Date(S.sleepAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Puts the PC to sleep after a set time', type: 'choice',
        val: () => (S.sleepAt ? Math.max(1, Math.round((S.sleepAt - Date.now()) / 60000)) + ' min left' : 'Off'),
        set: (dir) => { const opts = [0, 15, 30, 60, 90, 120]; const cur = S.sleepMins || 0; const i = (opts.indexOf(cur) + (dir < 0 ? opts.length - 1 : 1)) % opts.length; S.sleepMins = opts[i]; S.sleepAt = opts[i] ? Date.now() + opts[i] * 60000 : 0; S.sleepWarned = false; toast(opts[i] ? 'Sleeping in ' + opts[i] + ' minutes' : 'Sleep timer off'); } });
      rows.push({ t: 'When the game ends', d: S.running ? 'For ' + byId(S.running.id).title : 'Applies to the next game you play', type: 'choice',
        val: () => ({ none: 'Do nothing', sleep: 'Sleep', shutdown: 'Shut down' })[S.afterGame || 'none'],
        set: (dir) => { const opts = ['none', 'sleep', 'shutdown']; S.afterGame = opts[(opts.indexOf(S.afterGame || 'none') + (dir < 0 ? 2 : 1)) % 3]; } });
      rows.push({ t: 'Guest mode', d: isGuest() ? 'On · exit from the Guide with your passcode' : 'For friends: games only, no settings, store, files or purchases', type: 'action', act: isGuest() ? 'Exit' : 'Start', run: () => (isGuest() ? exitGuest() : startGuest()) });
      const nw = PC.night, NW = ['01:00', '02:00', '03:00', '04:00', '05:00'];
      rows.push({ t: 'Night watch', d: nw ? 'Wakes at ' + nw.at + ' to download updates, then sleeps again' : 'Wake the PC at night to download game updates, then sleep', type: 'choice', group: 'OVERNIGHT',
        val: () => (nw ? nw.at : 'Off'),
        set: async (dir) => { const opts = [null].concat(NW); const i = (opts.indexOf(nw ? nw.at : null) + (dir < 0 ? opts.length - 1 : 1)) % opts.length; const at = opts[i]; const r = await R.pcNightWatch(!!at, at); if (r.error) toast('Couldn\'t set night watch: ' + ccErr(r), 6000); else toast(at ? 'Night watch: wakes at ' + at + '. Leave the PC asleep, not off.' : 'Night watch off'); PC.night = await R.pcNightGet(); } });
      rows.push({ t: 'Restart Joyryx', d: 'Closes and reopens Joyryx. Your games keep running.', type: 'action', act: 'Restart', run: () => R.pcPower('relaunch') });
      rows.push({ t: 'Close Joyryx', d: 'Goes to the Windows desktop and closes Joyryx', type: 'action', act: 'Close', run: () => { o.ask = { title: 'Close Joyryx?', body: 'You can open it again from the desktop shortcut.', ok: 'Close Joyryx', onOk: () => R.pcPower('quit') }; renderOverlay(); } });
    }
    if (id === 'display') {
      const disp = PC.disp && PC.disp.displays, d = rallyDisplay(), prof = P.pcProfiles || {};
      rows.push({ t: 'Switch to TV mode', d: profSummary(prof.tv), type: 'action', act: 'Switch', hot: !!prof.tv, run: () => applyProfile('tv') });
      rows.push({ t: 'Switch to desk mode', d: profSummary(prof.desk), type: 'action', act: 'Switch', run: () => applyProfile('desk') });
      rows.push({ t: 'Screens', d: 'Which screens Windows uses', type: 'choice', val: () => (PROJECT.find((x) => x[0] === (P.pcProject || 'extend')) || PROJECT[0])[1],
        set: async (dir) => { const i = (PROJECT.findIndex((x) => x[0] === (P.pcProject || 'extend')) + (dir < 0 ? PROJECT.length - 1 : 1)) % PROJECT.length; P.pcProject = PROJECT[i][0]; saveP(); const r = await R.pcProject(P.pcProject); toast(ccErr(r) || PROJECT[i][1]); setTimeout(() => ccLoad(o), 3500); } });
      if (disp && disp.length > 1) rows.push({ t: 'Show Joyryx on', d: 'Moves Joyryx to another screen', type: 'choice', val: () => (d ? d.label : '—'),
        set: async (dir) => { const i = (disp.indexOf(d) + (dir < 0 ? disp.length - 1 : 1)) % disp.length; await R.pcRallyOn(disp[i].id); toast('Joyryx is on ' + disp[i].label); setTimeout(() => ccLoad(o), 1200); } });
      if (d && d.w32) {
        const res = []; d.w32.modes.forEach((m) => { if (!res.some((r) => r[0] === m[0] && r[1] === m[1])) res.push([m[0], m[1]]); });
        res.sort((a, b) => b[0] * b[1] - a[0] * a[1]);
        const rates = d.w32.modes.filter((m) => m[0] === d.w32.w && m[1] === d.w32.h).map((m) => m[2]).sort((a, b) => b - a);
        rows.push({ t: 'Resolution', d: 'For ' + d.label + ' · ◀ ▶ to change, then keep it within 15 seconds', type: 'choice', val: () => d.w32.w + ' × ' + d.w32.h,
          set: (dir) => { const i = res.findIndex((r) => r[0] === d.w32.w && r[1] === d.w32.h); const n = res[(i + (dir < 0 ? 1 : res.length - 1)) % res.length]; const hz = d.w32.modes.filter((m) => m[0] === n[0] && m[1] === n[1]).map((m) => m[2]).sort((a, b) => b - a)[0]; tryMode(o, d, [n[0], n[1], hz]); } });
        if (rates.length > 1) rows.push({ t: 'Refresh rate', d: 'Higher is smoother if your screen supports it', type: 'choice', val: () => d.w32.hz + ' Hz',
          set: (dir) => { const i = rates.indexOf(d.w32.hz); const n = rates[(i + (dir < 0 ? 1 : rates.length - 1)) % rates.length]; tryMode(o, d, [d.w32.w, d.w32.h, n]); } });
      }
      rows.push({ t: 'HDR on or off', d: 'Sends Windows\' HDR shortcut (Win + Alt + B). Works on screens that support HDR.', type: 'action', act: 'Switch', run: async () => { const r = await R.pcHdr(); toast(ccErr(r) || 'Asked Windows to switch HDR'); } });
      if (PC.bright && PC.bright.level != null) rows.push({ t: 'Brightness', d: 'Built-in screen', type: 'slider', get: () => PC.bright.level, step: 10,
        set: (v) => { PC.bright.level = v; clearTimeout(S.brT); S.brT = setTimeout(() => R.pcSetBrightness(v), 150); } });
      rows.push({ t: 'Ambient screen', d: 'When Joyryx sits idle on Home, show a slideshow of your game art and the time', type: 'choice', val: () => { const m = P.ambientMins == null ? 10 : P.ambientMins; return m ? 'After ' + m + ' min' : 'Off'; },
        set: (dir) => { const opts = [0, 5, 10, 20, 30]; const cur = P.ambientMins == null ? 10 : P.ambientMins; P.ambientMins = opts[(opts.indexOf(cur) + (dir < 0 ? opts.length - 1 : 1)) % opts.length]; saveP(); } });
      rows.push({ t: 'Save this as TV mode', d: 'Remembers the screens, Joyryx\'s screen, resolution and sound you have now', type: 'action', act: 'Save', run: () => saveProfile('tv').then(() => ccLoad(o)) });
      rows.push({ t: 'Save this as desk mode', d: 'For when you play at the monitor', type: 'action', act: 'Save', run: () => saveProfile('desk').then(() => ccLoad(o)) });
      if (!PC.disp) note = 'Reading your screens…'; else if (PC.disp.error) note = 'Joyryx couldn\'t read display modes: ' + ccErr(PC.disp);
    }
    if (id === 'sound') {
      const a = PC.audio;
      if (a && !a.error) {
        rows.push({ t: 'Volume', d: a.mute ? 'Muted · press A to unmute' : '◀ ▶ to change · A to mute', type: 'slider', get: () => a.volume, step: 5,
          set: (v) => { a.volume = v; if (a.mute) { a.mute = false; R.pcMute(false); } clearTimeout(S.volT); S.volT = setTimeout(() => R.pcVolume(v), 80); renderQbar(); },
          a: () => { a.mute = !a.mute; R.pcMute(a.mute); renderQbar(); } });
        (a.devices || []).forEach((dv) => rows.push({ t: dv.name || 'Sound device', d: dv.on ? 'Playing sound now' : 'Press A to play sound here', type: 'action', act: dv.on ? 'In use' : 'Use', hot: dv.on, group: 'OUTPUT',
          run: async () => { const r = await R.pcSetDefault(dv.id); toast(ccErr(r) || 'Sound now plays on ' + dv.name); ccLoad(o); } }));
        PC.apps.forEach((ap) => rows.push({ t: ap.name, d: 'App volume', type: 'slider', get: () => ap.volume, step: 5, group: 'APPS',
          set: (v) => { ap.volume = v; clearTimeout(ap.t); ap.t = setTimeout(() => R.pcAppVolume(ap.pid, v), 80); } }));
        if (!PC.apps.length) note = 'Apps that are playing sound show up here with their own volume.';
      } else note = a ? 'Joyryx couldn\'t read your sound devices: ' + ccErr(a) : 'Reading your sound devices…';
    }
    if (id === 'bluetooth') {
      const radio = PC.btRadio;
      if (radio && !radio.none && !radio.error) rows.push({ t: 'Bluetooth', d: radio.state === 'On' ? 'On' : 'Off', type: 'toggle', get: () => radio.state === 'On',
        set: async (v) => { const r = await R.pcBtSetRadio(v); toast(ccErr(r) || ('Bluetooth ' + (v ? 'on' : 'off'))); PC.btRadio = await R.pcBtRadio(); } });
      rows.push({ t: PC.btBusy === 'scan' ? 'Searching…' : 'Pair a new device', d: 'Put your controller or headset in pairing mode first, then press A', type: 'action', act: PC.btBusy === 'scan' ? '…' : 'Search', hot: true,
        run: async () => { if (PC.btBusy) return; PC.btBusy = 'scan'; renderOverlay(); const r = await R.pcBtScan(); PC.btBusy = ''; PC.btFound = Array.isArray(r) ? r : []; if (r && r.error) toast(ccErr(r)); else if (!PC.btFound.length) toast('Nothing found. Check the device is in pairing mode and search again.'); if (ccLive(o)) renderOverlay(); } });
      (PC.btFound || []).forEach((dv) => rows.push({ t: dv.name, d: (dv.le ? 'Bluetooth LE · ' : '') + 'Not paired', type: 'action', act: PC.btBusy === dv.id ? 'Pairing…' : 'Pair', group: 'FOUND NEARBY',
        run: async () => { if (PC.btBusy) return; PC.btBusy = dv.id; renderOverlay(); const r = await R.pcBtPair(dv.id); PC.btBusy = ''; toast(ccErr(r) || (r.status === 'Paired' || r.status === 'AlreadyPaired' ? dv.name + ' is paired' : 'Pairing didn\'t finish (' + r.status + ')')); PC.btFound = (PC.btFound || []).filter((x) => x.id !== dv.id); ccLoad(o); } }));
      (PC.bt || []).forEach((dv) => rows.push({ t: dv.name, d: dv.connected ? 'Connected' : 'Paired · not connected', type: 'action', act: 'Remove', group: 'YOUR DEVICES', dot: dv.connected,
        run: () => { o.ask = { title: 'Remove ' + dv.name + '?', body: 'You\'ll need to pair it again to use it.', ok: 'Remove', danger: true, onOk: async () => { const r = await R.pcBtUnpair(dv.id); toast(ccErr(r) || dv.name + ' removed'); ccLoad(o); } }; renderOverlay(); } }));
      if (!PC.bt) note = 'Reading Bluetooth devices…'; else if (radio && radio.none) note = 'No Bluetooth adapter found on this PC.';
      else note = 'If Windows asks to confirm a PIN, it shows its own box: press A on your device or use the mouse once.';
    }
    if (id === 'wifi') {
      const w = PC.wifi;
      if (w && !w.error) {
        rows.push({ t: w.ssid ? 'Connected to ' + w.ssid : 'Not connected', d: w.ssid ? 'Signal ' + (w.signal || '?') : (w.hasWifi ? 'Pick a network below' : 'Wired or no Wi-Fi adapter'), type: 'info' });
        (w.known || []).forEach((n) => rows.push({ t: n, d: n === w.ssid ? 'Connected' : ((w.seen || []).includes(n) ? 'In range' : 'Saved network'), type: 'action', act: n === w.ssid ? 'Connected' : 'Connect', hot: n === w.ssid, group: 'SAVED NETWORKS',
          run: async () => { if (n === w.ssid) return; toast('Connecting to ' + n + '…'); await R.pcWifiConnect(n); setTimeout(() => ccLoad(o), 4000); } }));
        if (w.ssid) rows.push({ t: 'Disconnect', d: 'From ' + w.ssid, type: 'action', act: 'Disconnect', run: async () => { await R.pcWifiDisconnect(); setTimeout(() => ccLoad(o), 2000); } });
        rows.push({ t: 'Join a new network', d: 'Opens Windows\' Wi-Fi settings, where you type the password', type: 'action', act: 'Open', run: () => { R.open('ms-settings:network-wifi'); toast('Opening Windows Wi-Fi settings'); } });
      } else note = w ? 'Joyryx couldn\'t read Wi-Fi: ' + ccErr(w) : 'Reading Wi-Fi…';
    }
    if (id === 'remote') {
      const r = PC.remote || {};
      rows.push({ t: 'Phone remote', d: r.on ? 'On · ' + (r.phones ? r.phones + ' phone' + (r.phones === 1 ? '' : 's') + ' used it' : 'waiting for your phone') : 'Off', type: 'toggle', get: () => !!r.on,
        set: async (v) => { PC.remote = v ? await R.remoteStart() : await R.remoteStop(); if (PC.remote && PC.remote.error) toast(PC.remote.error); renderQbar(); } });
      if (r.on) rows.push({ t: 'Make a new secret link', d: 'Phones using the old QR code stop working', type: 'action', act: 'New link', run: async () => { PC.remote = await R.remoteNewLink(); renderOverlay(); } });
      if (r.on && r.url) card = '<div class="ccQr">' + qrSvg(r.url) + '<div><b>Scan with your phone\'s camera</b><p>Your phone and PC need to be on the same Wi-Fi. The page works as a controller, touchpad and keyboard for Joyryx and the PC.</p><code>' + esc(r.url) + '</code></div></div>';
      note = r.on ? 'The first time, Windows may ask whether Joyryx can use your network. Choose Allow for private networks.' : 'Turn it on to use your phone as a remote. Handy for typing passwords and searches.';
    }
    if (id === 'apps') {
      const bo = PC.boost || { on: false, apps: [] };
      rows.push({ t: 'Pre-game boost', d: bo.on ? 'On · closes ' + (bo.apps.length ? bo.apps.join(', ') : 'nothing yet: press X on apps below') + ' when you play, and reopens them after' : 'Close apps you pick when a game starts, and bring them back when you quit', type: 'toggle', get: () => !!bo.on,
        set: async (v) => { PC.boost = await R.pcBoost({ on: v, apps: bo.apps }); } });
      rows.push({ t: 'Refresh', d: 'Apps with a window, biggest first · X adds an app to Pre-game boost', type: 'action', act: 'Refresh', run: () => ccLoad(o) });
      (PC.procs || []).forEach((p) => rows.push({ t: p.title || p.name, d: p.name + ' · ' + mbLabel(p.mem) + (p.responding === false ? ' · NOT RESPONDING' : '') + ((PC.boost && PC.boost.apps.includes(p.name)) ? ' · closes when you play' : ''), type: 'action', act: 'End', danger: p.responding === false,
        x: async () => { const b = PC.boost || { on: true, apps: [] }; const has = b.apps.includes(p.name); PC.boost = await R.pcBoost({ on: true, apps: has ? b.apps.filter((x) => x !== p.name) : b.apps.concat([p.name]) }); toast(has ? p.name + ' stays open when you play' : p.name + ' closes when you play, and comes back after'); renderOverlay(); },
        run: () => { o.ask = { title: 'End ' + (p.title || p.name) + '?', body: 'Anything not saved in it is lost.', ok: 'End it', danger: true, onOk: async () => { const r = await R.pcKill(p.pid); toast(ccErr(r) || 'Ended ' + p.name); setTimeout(() => ccLoad(o), 800); } }; renderOverlay(); } }));
      if (!PC.procs) note = 'Reading running apps…';
    }
    if (id === 'discord') note = dcRows(o, rows);
    if (id === 'doctor') note = doctorRows(o, rows);
    if (id === 'storage') note = storageRows(o, rows);
    if (id === 'files') {
      const pl = PC.places || [], ed = PC.emuDirs || null, go = (dir, title) => () => { closeOv(); openFiles({ dir, title, back: () => openCC('files') }); };
      rows.push({ t: 'Open Files', d: 'Browse everything with the controller', type: 'action', act: 'Open', hot: true, run: () => { closeOv(); openFiles({ back: () => openCC('files') }); } });
      pl.filter((p) => p.group !== 'This PC').forEach((p) => rows.push({ t: p.name, d: p.path, type: 'action', act: 'Open', run: go(p.path, p.name) }));
      if (ed) { rows.push({ t: 'RetroArch BIOS folder', d: ed.system, type: 'action', act: 'Open', group: 'EMULATORS', run: go(ed.system, 'BIOS folder') }); rows.push({ t: 'Save states', d: ed.states, type: 'action', act: 'Open', group: 'EMULATORS', run: go(ed.states, 'Save states') }); }
      pl.filter((p) => p.group === 'This PC').forEach((p) => rows.push({ t: p.name, d: p.free ? fmSize(p.free) + ' free of ' + fmSize(p.total) : p.path, type: 'action', act: 'Open', group: 'DRIVES', run: go(p.path, p.name) }));
    }
    return { rows, card, note };
  }
  function qrSvg(text) {
    try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; }
  }
  function renderCC(o) {
    const sec = CC_SECS[o.sec], c = ccSections(o);
    o.row = clamp(o.row, 0, Math.max(0, c.rows.length - 1));
    let lastG = '';
    const rows = c.rows.map((r, i) => {
      let right = '';
      if (r.type === 'toggle') right = '<span class="sw' + (r.get() ? ' on' : '') + '"></span>';
      if (r.type === 'choice') right = '<span class="val">‹ ' + esc(r.val()) + ' ›</span>';
      if (r.type === 'action') right = '<span class="act' + (r.hot ? ' hot' : '') + (r.danger ? ' danger' : '') + '">' + esc(r.act) + '</span>';
      if (r.type === 'slider') { const v = clamp(Math.round(r.get() || 0), 0, 100); right = '<span class="ccSl' + (r.ro ? ' ro' : '') + '"><span class="ccBar"><i style="width:' + v + '%"></i></span><b>' + v + '%</b></span>'; }
      if (r.type === 'info' && r.good) right = '<span class="ccOk">' + svg('M5 13l4 4L19 7') + '</span>';
      const head = r.group && r.group !== lastG ? '<div class="ccG">' + esc(r.group) + '</div>' : ''; if (r.group) lastG = r.group;
      return head + '<button class="trow' + (r.type === 'info' ? ' info' : '') + (r.indent ? ' indent' : '') + (o.col === 1 && i === o.row ? ' on' : '') + '" data-i="' + i + '">' + (r.avatar ? '<img class="ccAv' + (r.dot ? ' talk' : '') + '" src="' + esc(r.avatar) + '" alt="">' : '') + '<span class="tt"><b>' + (r.dot && !r.avatar ? '<i class="ccDot"></i>' : '') + esc(r.t) + '</b><span>' + esc(r.d || '') + '</span></span>' + right + '</button>';
    }).join('');
    let modal = '';
    if (o.ask) modal = '<div class="fmModal"><div class="dialog"><h2>' + esc(o.ask.title) + '</h2><p style="white-space:pre-line">' + esc(o.ask.body) + (o.ask.countdown ? '\nGoing back in ' + o.ask.left + ' s.' : '') + '</p><div class="btns"><button class="btn ' + (o.ask.danger ? 'danger' : 'primary') + '" data-ask="ok">' + glyph('a') + esc(o.ask.ok) + '</button><button class="btn ghost" data-ask="no">' + glyph('b') + (o.ask.countdown ? 'Go back now' : 'Cancel') + '</button></div></div></div>';
    return '<div class="screen"><div class="settings cc"><div class="snav"><h2>Control Center</h2><div class="who">This PC · ' + esc(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + '</div>' +
      CC_SECS.map((s, i) => '<button data-i="' + i + '" class="' + (i === o.sec ? 'sel' : '') + (i === o.sec && o.col === 0 ? ' on' : '') + '">' + svg(s.ic) + esc(s.t) + '</button>').join('') + '</div>' +
      '<div class="sbody"><h2>' + esc(sec.t) + '</h2>' + (c.card || '') + '<div class="srows">' + rows + '</div>' + (c.note ? '<p class="ccNote">' + esc(c.note) + '</p>' : '') + '</div></div>' + modal + '</div>';
  }
  function ccPress(k) {
    const o = S.ov;
    if (o.ask) {
      if (k === 'a') { const fn = o.ask.onOk; o.ask = null; sfx('ok'); renderOverlay(); fn && fn(); }
      if (k === 'b') { const fn = o.ask.onNo; o.ask = null; sfx('back'); renderOverlay(); fn && fn(); }
      return;
    }
    const c = ccSections(o), r = c.rows[o.row];
    if ((k === 'lb' || k === 'rb') && isGuest()) return;
    if (k === 'lb' || k === 'rb') { o.sec = (o.sec + (k === 'lb' ? CC_SECS.length - 1 : 1)) % CC_SECS.length; o.row = 0; sfx('move'); renderOverlay(); ccLoad(o); return; }
    if (CC_SECS[o.sec].id === 'discord' && DC.st && DC.st.voice && (k === 'y' || (k === 'x' && !(o.col === 1 && r && r.x)))) { const s2 = DC.st.settings || {}; R.discordVoice(k === 'y' ? { mute: !s2.mute } : { deaf: !s2.deaf }).then((x) => { if (x.error) toast(dcErr(x)); else toast(k === 'y' ? (s2.mute ? 'Unmuted' : 'Muted') : (s2.deaf ? 'Undeafened' : 'Deafened')); }); sfx('ok'); return; }
    if (k === 'x' && o.col === 1 && r && r.x) { sfx('ok'); r.x(); return; }
    if (k === 'x') { sfx('ok'); ccLoad(o); toast('Refreshing ' + CC_SECS[o.sec].t); return; }
    if (o.col === 0) {
      if ((k === 'up' || k === 'down') && isGuest()) return;
      if (k === 'up' || k === 'down') { o.sec = wrap(o.sec, k === 'up' ? -1 : 1, CC_SECS.length); o.row = 0; sfx('move'); renderOverlay(); ccLoad(o); }
      if (k === 'right' || k === 'a') { o.col = 1; sfx('move'); renderOverlay(); }
      if (k === 'b') { sfx('back'); closeOv(); }
      return;
    }
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, c.rows.length); sfx('move'); renderOverlay(); return; }
    if (k === 'left' || k === 'right') {
      const d = k === 'left' ? -1 : 1;
      if (r && r.type === 'slider' && r.ro) return;
      if (r && r.type === 'slider') { r.set(clamp(Math.round(r.get() || 0) + d * (r.step || 5), 0, 100)); sfx('move'); renderOverlay(); return; }
      if (r && r.type === 'choice') { sfx('move'); Promise.resolve(r.set(d)).then(() => { if (ccLive(o)) renderOverlay(); }); return; }
      if (k === 'left') { o.col = 0; sfx('move'); renderOverlay(); }
      return;
    }
    if (k === 'a' && r) {
      sfx('ok');
      if (r.type === 'toggle') Promise.resolve(r.set(!r.get())).then(() => { if (ccLive(o)) renderOverlay(); });
      else if (r.type === 'choice') Promise.resolve(r.set(1)).then(() => { if (ccLive(o)) renderOverlay(); });
      else if (r.type === 'slider' && r.a) { r.a(); renderOverlay(); }
      else if (r.type === 'action') r.run();
      return;
    }
    if (k === 'b') { o.col = 0; sfx('back'); renderOverlay(); }
  }

  // ---------- Power, with a countdown you can cancel ----------
  const POWER_WORD = { shutdown: 'Shutting down', restart: 'Restarting', hibernate: 'Hibernating', lock: 'Locking', signout: 'Signing out', firmware: 'Restarting into BIOS' };
  function powerAsk(action, label, back) {
    const o = { type: 'pwr', action, label, left: ['lock'].includes(action) ? 3 : 10, back };
    openOv(o);
    o.timer = setInterval(() => {
      if (S.ov !== o) { clearInterval(o.timer); return; }
      o.left--; if (o.left <= 0) { clearInterval(o.timer); powerNow(o); } else renderOverlay();
    }, 1000);
  }
  async function powerNow(o) {
    clearInterval(o.timer);
    o.left = 0; o.going = true; renderOverlay();
    const r = await R.pcPower(o.action);
    if (r && r.error) { toast('Couldn\'t ' + o.label.toLowerCase() + ': ' + r.error, 6000); if (S.ov === o) { closeOv(); if (o.back) o.back(); } }
    else if (o.action === 'lock' || o.action === 'firmware') { if (S.ov === o) closeOv(); }
  }

  // ---------- Top bar: quick controls next to the clock ----------
  const QBAR = [
    { id: 'cc', t: 'Control Center', ic: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4' },
    { id: 'files', t: 'Files', ic: 'M3 6h6l2 2h10v11H3z' },
    { id: 'sound', t: 'Sound', ic: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6' },
    { id: 'wifi', t: 'Wi-Fi', ic: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01' },
    { id: 'remote', t: 'Phone remote', ic: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2' },
    { id: 'discord', t: 'Discord', ic: 'M7 8c3-1.5 7-1.5 10 0M7 16c3 1.5 7 1.5 10 0M8 8l-2 8M16 8l2 8M9.5 12.5h.01M14.5 12.5h.01' },
    { id: 'power', t: 'Power', ic: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0' }
  ];
  function renderQbar() {
    const el = $('qbar'); if (!el) return;
    const a = PC.audio, w = PC.wifi, rm = PC.remote;
    el.classList.toggle('guest', isGuest());
    el.innerHTML = (isGuest() ? '<span class="guestTag">GUEST</span>' : '') + QBAR.map((q, i) => {
      let extra = '';
      if (q.id === 'sound' && a && !a.error) extra = '<em>' + (a.mute ? 'Muted' : a.volume + '%') + '</em>';
      if (q.id === 'remote' && rm && rm.on) extra = '<i class="qOn"></i>';
      if (q.id === 'discord' && DC.st && DC.st.voice) extra = '<em>' + ((DC.st.settings && DC.st.settings.mute) ? 'Muted' : 'In voice') + '</em><i class="qOn"></i>';
      const off = (q.id === 'wifi' && w && !w.error && !w.ssid) || (q.id === 'sound' && a && a.mute);
      return '<button class="qb' + (S.view !== 'lib' && S.hr === -2 && S.qi === i ? ' on' : '') + (off ? ' off' : '') + '" data-q="' + i + '" title="' + esc(q.t) + '">' + svg(q.ic) + extra + '<span class="qtip">' + esc(q.t) + '</span></button>';
    }).join('');
    el.querySelectorAll('.qb').forEach((b) => b.addEventListener('click', () => { if (busy()) return; qbarAct(+b.getAttribute('data-q')); }));
  }
  function qbarAct(i) {
    const q = QBAR[i]; if (!q) return;
    if (isGuest() && !['sound', 'power'].includes(q.id)) { guestBlock(q.t); return; }
    if (isGuest() && q.id === 'power') { sfx('ok'); restMode(); return; }
    sfx('ok');
    if (q.id === 'files') { openFiles({}); return; }
    openCC(q.id === 'cc' ? 'power' : q.id);
    if (q.id === 'cc') { S.ov.col = 0; renderOverlay(); }
  }
  async function qbarRefresh() {
    try { PC.audio = await R.pcAudio(); } catch (e) {}
    try { PC.remote = await R.remoteStatus(); } catch (e) {}
    renderQbar();
    try { PC.wifi = await R.pcWifi(); } catch (e) {}
    renderQbar();
  }
  setTimeout(qbarRefresh, 2500);
  setInterval(() => { if (!document.hidden && !S.running) R.pcAudio().then((a) => { PC.audio = a; renderQbar(); }).catch(() => {}); }, 20000);
  // Sleep timer
  setInterval(() => {
    if (!S.sleepAt) return;
    const left = S.sleepAt - Date.now();
    if (left <= 60000 && !S.sleepWarned) { S.sleepWarned = true; toast('Sleeping in 1 minute. Open Control Center › Power to cancel.', 6000); }
    if (left <= 0) { S.sleepAt = 0; S.sleepMins = 0; sleepCountdown(); }
  }, 5000);

  // ---------- Phone remote: what Joyryx does with your phone's buttons and typing ----------
  R.onRemote && R.onRemote((ev) => {
    if (ev.t === 'btn') {
      const k = ev.k;
      if (k === 'guide') {
        if (S.ov && S.ov.type === 'wheel') { closeWheel(); return; }
        if (S.ov && ['rest', 'setup', 'intro'].includes(S.ov.type)) { if (S.ov.type === 'intro') endIntro(); return; }
        openWheel(!!ev.fromAway); return;
      }
      if (ACTIONS.includes(k)) { if (S.ov && S.ov.type === 'rest') { press('a'); return; } press(k); flash({ view: viewKey(), menu: menuKey() }[k] || k.toUpperCase()); }
      return;
    }
    if (ev.t === 'queue') { addQueue(ev.id, ev.by); return; }
    if (ev.t === 'apikey') { saveService(ev.kind, ev.values || ev.key, true); return; }
    if (ev.t === 'text') {
      const s = String(ev.s || '');
      if (kbTarget) { kbTarget.type(s); if (ev.enter && kbTarget.key) kbTarget.key('Enter'); toast('Typed from your phone'); return; }
      if (S.ov && S.ov.type === 'browser') { R.browserType(s); if (ev.enter) R.browserKey('Enter'); return; }
      R.remoteTypeOS(s, ev.enter);
    }
  });

  // ---------- Emulators: save states ----------
  function openStates(gameId, back) {
    const o = { type: 'states', i: 0, items: null, dir: '', game: gameId || null, back: back || null };
    openOv(o);
    R.emuStates(S.emu.map((g) => ({ id: g.id, title: g.title, file: g.file, system: g.system }))).then((r) => {
      if (S.ov !== o) return;
      o.dir = (r && r.dir) || ''; o.items = ((r && r.items) || []).filter((x) => !o.game || x.gameId === o.game); renderOverlay();
    });
  }
  function slotName(x) { return x.slot === 'auto' ? 'Auto save' : 'Slot ' + x.slot; }
  function renderStates(o) {
    const g = o.game && byId(o.game);
    let body;
    if (!o.items) body = '<div class="fmEmpty">Looking for save states…</div>';
    else if (!o.items.length) body = '<div class="fmEmpty">No save states yet.<br><small>In a game, open RetroArch\'s menu (Start + Select quits; F1 opens the menu on a keyboard) and choose Save State. Joyryx adds a screenshot to every state from now on.</small></div>';
    else body = '<div class="stGrid' + (o.game ? ' tl' : '') + '">' + o.items.map((x, i) => '<button class="stCard' + (i === o.i ? ' on' : '') + '" data-i="' + i + '">' +
      (x.shot ? '<img src="' + esc(x.shot) + '" alt="">' : '<span class="stPh">' + svg(FM_IC.rom) + '</span>') +
      (o.game ? '<i class="tlDot"></i>' : '') + '<span class="stT"><b>' + esc(o.game ? (i === 0 ? 'Latest' : ago(x.mtime) || fmDate(x.mtime)) : x.title) + '</b><small>' + esc(slotName(x)) + ' · ' + esc(fmDate(x.mtime)) + ' ' + esc(new Date(x.mtime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + '</small></span>' + (x.gameId ? '' : '<em>No matching game</em>') + '</button>').join('') + '</div>';
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">EMULATORS</span><h2>' + esc(g ? 'Save states · ' + g.title : 'Save states') + '</h2></div><div class="fmCrumb">' + svg(FM_IC.folder) + '<span class="last">' + esc(o.dir || 'RetroArch states folder') + '</span></div></div>' + body + '</div>';
  }
  function statesPress(k) {
    const o = S.ov, n = o.items ? o.items.length : 0, x = n ? o.items[o.i] : null, cols = o.game ? 1000 : 4;
    if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, Math.max(0, n - 1)); sfx('move'); renderOverlay(); return; }
    if (k === 'up' || k === 'down') { o.i = clamp(o.i + (k === 'up' ? -cols : cols), 0, Math.max(0, n - 1)); sfx('move'); renderOverlay(); return; }
    if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); return; }
    if (k === 'y') { sfx('ok'); closeOv(); openFiles({ dir: o.dir, title: 'Save states', back: () => openStates(o.game, o.back) }); return; }
    if (k === 'x' && x) {
      openOv({ type: 'confirm', title: 'Recycle this save state?', body: x.title + ' · ' + slotName(x) + '. It goes to the Recycle Bin.', ok: 'Recycle', danger: true,
        onOk: () => R.filesTrash([x.file].concat(x.shotPath ? [x.shotPath] : [])).then(() => { toast('Save state moved to the Recycle Bin'); openStates(o.game, o.back); }) });
      return;
    }
    if (k === 'a' && x) {
      const g = x.gameId && byId(x.gameId);
      if (!g) { toast('Joyryx can\'t find the game for this state. Make sure the game file is in a game folder.'); return; }
      sfx('ok'); closeOv();
      launch(Object.assign({}, g, { resumeSlot: x.slot }));
      toast('Resuming ' + g.title + ' from ' + slotName(x).toLowerCase());
    }
  }

  // ---------- Emulators: BIOS check ----------
  function openBios(back) {
    const o = { type: 'bios', row: 0, data: null, back: back || null };
    openOv(o);
    R.emuBios().then((d) => { if (S.ov === o) { o.data = d; renderOverlay(); } });
  }
  function renderBios(o) {
    const d = o.data;
    let rows = '';
    if (!d) rows = '<div class="fmEmpty">Checking…</div>';
    else if (d.error) rows = '<div class="fmEmpty">' + (d.error === 'noretroarch' ? 'Get RetroArch first (Emulators › Get RetroArch).' : esc(d.error)) + '</div>';
    else rows = d.list.map((b, i) => {
      const st = b.ok ? (b.verified ? 'ok' : 'warn') : (b.need === 'Needed' ? 'bad' : 'none');
      const word = b.ok ? (b.verified ? 'Found · matches the known good copy' : 'Found · a different version (may still work)') : 'Missing';
      return '<button class="trow bios ' + st + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="bI">' + svg(b.ok ? 'M5 13l4 4L19 7' : (st === 'bad' ? 'M12 8v5M12 16.5h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6A2 2 0 0 0 22 18L13.7 3.9a2 2 0 0 0-3.4 0z' : 'M12 8v5M12 16h.01')) + '</span><span class="tt"><b>' + esc(b.t) + ' <small class="bN">' + esc(b.need) + '</small></b><span>' + esc(word) + ' · ' + esc(b.files.map((f) => f.file).join(' or ')) + ' · ' + esc(b.note) + '</span></span></button>';
    }).join('');
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">EMULATORS</span><h2>BIOS check</h2></div><div class="fmCrumb">' + svg(FM_IC.folder) + '<span class="last">' + esc((d && d.dir) || 'RetroArch system folder') + '</span></div></div>' +
      '<div class="biosWrap"><p class="ccNote">Some systems need files from the real console, called BIOS files. Joyryx can\'t supply them: copy your own into the BIOS folder. Press A to open the folder in Files, then paste them in with ' + esc(menuKey()) + '.</p><div class="srows">' + rows + '</div></div></div>';
  }
  function biosPress(k) {
    const o = S.ov, n = o.data && o.data.list ? o.data.list.length : 0;
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, n); sfx('move'); renderOverlay(); return; }
    if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); return; }
    if (k === 'a' && o.data && o.data.dir) { sfx('ok'); closeOv(); openFiles({ dir: o.data.dir, title: 'BIOS folder', back: () => openBios(o.back) }); }
  }

  // ---------- Emulators: controls per system ----------
  function openLayouts(back) {
    const o = { type: 'layouts', row: 0, map: null, back: back || null };
    openOv(o);
    Promise.all([R.emuLayouts(), R.emuShaders()]).then(([m, sh]) => { if (S.ov === o) { o.map = m || {}; o.sh = sh || {}; renderOverlay(); } });
  }
  function layoutSystems() { return ((S.emuInfo && S.emuInfo.systems) || []); }
  function renderLayouts(o) {
    const sy = layoutSystems(), m = o.map || {};
    const rows = sy.map((s, i) => '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b><i class="ccDot" style="background:' + s.c + '"></i>' + esc(s.t) + '</b><span>' + (s.id === 'n64' ? 'The right stick works as the C buttons' : (s.id === 'psx' ? 'Classic games use the D-pad: try "stick as D-pad"' : 'Button layout for this system')) + '</span></span><span class="val sm">' + esc(SHADER_NAMES[(o.sh || {})[s.id] || 'auto']) + '</span><span class="val">‹ ' + esc((LAYOUTS.find((l) => l[0] === (m[s.id] || 'default')) || LAYOUTS[0])[1]) + ' ›</span></button>').join('');
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">EMULATORS</span><h2>Controls and screen per system</h2></div></div><div class="biosWrap"><p class="ccNote">◀ ▶ picks how your controller maps: Nintendo positions swap A/B and X/Y so buttons match Nintendo games. X picks the screen filter: Auto gives home consoles an old-TV CRT look and handhelds an LCD grid. Both are used the next time you start that system.</p><div class="srows">' + (rows || '<div class="fmEmpty">Open Emulators once so Joyryx knows your systems.</div>') + '</div></div></div>';
  }
  const SHADER_NAMES = { auto: 'Screen: Auto', off: 'Screen: Sharp', crt: 'Screen: CRT TV', lcd: 'Screen: LCD grid' };
  async function layoutsPress(k) {
    const o = S.ov, sy = layoutSystems();
    if (k === 'x' && sy[o.row] && o.sh) {
      const s = sy[o.row], modes = ['auto', 'crt', 'lcd', 'off'], nx = modes[(modes.indexOf(o.sh[s.id] || 'auto') + 1) % modes.length];
      sfx('move');
      const r = await R.emuShader(s.id, nx);
      if (r && r.error) toast(r.error === 'noshaders' ? 'RetroArch\'s shaders aren\'t installed. In RetroArch: Online Updater › Update Shaders.' : r.error === 'noretroarch' ? 'Install RetroArch first' : r.error, 7000);
      else { o.sh[s.id] = nx; toast(s.t + ': ' + SHADER_NAMES[nx].replace('Screen: ', '') + (nx === 'auto' && r.applied ? ' (' + r.applied + ')' : '')); }
      if (S.ov === o) renderOverlay(); return;
    }
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, sy.length); sfx('move'); renderOverlay(); return; }
    if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); return; }
    if ((k === 'a' || k === 'left' || k === 'right') && sy[o.row] && o.map) {
      const s = sy[o.row], cur = LAYOUTS.findIndex((l) => l[0] === (o.map[s.id] || 'default')), nx = LAYOUTS[(cur + (k === 'left' ? LAYOUTS.length - 1 : 1)) % LAYOUTS.length];
      sfx('move');
      const r = await R.emuLayout(s.id, nx[0]);
      if (r && r.error) toast(r.error === 'noretroarch' ? 'Install RetroArch first' : r.error, 6000); else { o.map[s.id] = nx[0]; toast(s.t + ': ' + nx[1]); }
      if (S.ov === o) renderOverlay();
    }
  }

  // ---------- Launchers: install, sign in and find games, all by controller ----------
  const LINFO = {
    steam: { maker: 'Valve', signin: 'Sign in inside Steam. Joyryx also reads your games and friends with your free Steam key.', note: '' },
    epic: { maker: 'Epic Games', signin: 'Sign in inside the Epic Games Launcher.', note: 'Joyryx shows the Epic games installed on this PC and starts them through Epic. To install more, use Epic\'s store or app.' },
    gog: { maker: 'GOG', signin: 'Sign in inside GOG Galaxy. Also sign in to gog.com here in Joyryx to see GOG games you own but haven\'t installed.', note: '', web: true },
    ea: { maker: 'Electronic Arts', signin: 'Sign in inside the EA app.', note: 'Joyryx finds EA games installed through the EA app and starts them through it.' },
    ubi: { maker: 'Ubisoft', signin: 'Sign in inside Ubisoft Connect.', note: 'Joyryx starts Ubisoft games through Ubisoft Connect.' },
    bnet: { maker: 'Blizzard', signin: 'Sign in inside the Battle.net app.', note: 'Well-known Blizzard games start straight away. Others open the Battle.net app on that game.' },
    xbox: { maker: 'Microsoft', signin: 'Sign in inside the Xbox app with your Microsoft account.', note: 'PC Game Pass and Microsoft Store games install from the Xbox app. Joyryx finds and starts them once installed.' },
    discord: { maker: 'Discord', signin: 'Sign in inside Discord, then set up Discord in Joyryx (Guide › Discord).', note: '' }
  };
  const PL = { status: null, winget: null, prog: {}, gog: null };
  async function plRefresh() { try { const r = await R.launchersStatus(); PL.status = r.apps || {}; PL.winget = r.winget; } catch (e) {} }
  R.onLaunchersProgress && R.onLaunchersProgress((p) => { PL.prog[p.id] = p; if (S.ov && ['lsetup', 'launchers'].includes(S.ov.type)) renderOverlay(); });
  const lAcct = (id) => (id === 'discord' ? { id: 'discord', t: 'Discord', c: '#5865F2', open: 'discord://', get: 'https://discord.com/download', store: '' } : ACCOUNTS.find((a) => a.id === id));
  const lCount = (id) => S.games.filter((g) => g.launcher === id).length + (id === 'gog' ? S.owned.filter((g) => g.gogId).length : 0);
  function openLaunchers(back) { const o = { type: 'launchers', i: 0, back: back || null }; openOv(o); plRefresh().then(() => { if (S.ov === o) renderOverlay(); }); }
  const LHUB = ['steam', 'epic', 'gog', 'xbox', 'ea', 'ubi', 'bnet', 'discord'];
  function renderLaunchers(o) {
    const cards = LHUB.map((id, i) => {
      const a = lAcct(id), inst = PL.status ? PL.status[id] : null, pr = PL.prog[id], n = lCount(id);
      const st = pr && !pr.done ? (pr.stage || 'Installing') + (pr.percent != null ? ' ' + pr.percent + '%' : '…') : (inst == null ? 'Checking…' : inst ? (id === 'discord' ? 'Installed' : n + ' game' + (n === 1 ? '' : 's')) : 'Not installed');
      return '<button class="lhc' + (i === o.i ? ' on' : '') + (inst === false ? ' off' : '') + '" data-i="' + i + '" style="--lc:' + a.c + '"><span class="mono" style="background:' + a.c + '">' + esc(MONO[id] || 'D') + '</span><b>' + esc(a.t) + '</b><small>' + esc(st) + '</small>' + (inst ? '<i class="ok">' + svg('M5 13l4 4L19 7') + '</i>' : '') + '</button>';
    }).join('');
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">LAUNCHERS</span><h2>Your game launchers</h2></div><div class="fmMeta">Install, sign in and bring your games into Joyryx</div></div><div class="lhGrid">' + cards + '</div>' +
      (PL.winget === false ? '<p class="ccNote">One-press installs need Windows\' App Installer (winget). Joyryx opens each launcher\'s download page instead.</p>' : '') + '</div>';
  }
  function launchersPress(k) {
    const o = S.ov, n = LHUB.length, cols = 4;
    if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, n - 1); sfx('move'); renderOverlay(); }
    if (k === 'up' || k === 'down') { o.i = clamp(o.i + (k === 'up' ? -cols : cols), 0, n - 1); sfx('move'); renderOverlay(); }
    if (k === 'a') { sfx('ok'); openLsetup(LHUB[o.i], () => openLaunchers(o.back)); }
    if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); }
  }
  function openLsetup(id, back) {
    const o = { type: 'lsetup', id, row: 0, back: back || null };
    openOv(o);
    plRefresh().then(() => { if (S.ov === o) renderOverlay(); });
  }
  function lsRows(o) {
    const id = o.id, a = lAcct(id), info = LINFO[id] || {}, inst = PL.status ? PL.status[id] : null, pr = PL.prog[id], n = lCount(id), back = () => openLsetup(id, o.back);
    const rows = [];
    rows.push({ step: 1, t: inst ? a.t + ' is installed' : 'Install ' + a.t, d: inst ? 'Ready' : (PL.winget === false ? 'Opens ' + info.maker + '\'s download page' : 'Downloads the official installer from ' + info.maker + ' with Windows\' installer'), done: !!inst,
      act: pr && !pr.done ? (pr.percent != null ? pr.percent + '%' : '…') : (inst ? 'Reinstall' : 'Install'), hot: !inst, prog: pr && !pr.done ? pr : null, run: () => lsInstall(id, o) });
    rows.push({ step: 2, t: 'Sign in', d: info.signin + ' Joyryx opens it with controller mouse turned on: left stick moves, A clicks, Y types, Home comes back.', act: 'Sign in', hot: !!inst && !n,
      run: () => { if (!inst) { toast('Install ' + a.t + ' first'); return; } R.open(a.open); toast('Opening ' + a.t + '. Press Home when you\'re done.', 6000); setTimeout(() => deskStart(), 1200); } });
    if (info.web) rows.push({ step: 2, t: 'See GOG games you own', d: PL.gog && PL.gog.signedIn ? 'Signed in as ' + (PL.gog.user || 'you') + ' · ' + PL.gog.games.length + ' games' : 'Sign in on gog.com inside Joyryx, then come back', act: PL.gog && PL.gog.signedIn ? 'Refresh' : 'Sign in',
      run: () => { if (PL.gog && PL.gog.signedIn) loadGogOwned(true); else openBrowser('https://www.gog.com/account', 'GOG sign-in', () => { back(); loadGogOwned(true); }); } });
    if (id !== 'discord') rows.push({ step: 3, t: 'Find my games', d: n ? n + ' ' + a.t + ' game' + (n === 1 ? '' : 's') + ' in Joyryx' : 'Scans this PC for ' + a.t + ' games', act: 'Scan', done: n > 0, run: () => { toast('Scanning for games…'); scan(true).then(() => { renderOverlay(); toast(lCount(id) ? 'Found ' + lCount(id) + ' ' + a.t + ' games' : 'No ' + a.t + ' games yet. Install one in ' + a.t + ', then scan again.'); }); } });
    if (n && id !== 'discord') rows.push({ t: 'Show my ' + a.t + ' games', d: 'In your library', act: 'Open', run: () => { closeOv(); openTab(S.tabs.includes(id) ? id : 'all'); } });
    if (id === 'discord') rows.push({ t: 'Set up Discord in Joyryx', d: 'Voice chat, mute, deafen and your status', act: 'Set up', hot: !!inst, run: () => { closeOv(); openCC('discord'); } });
    if (a.store) rows.push({ t: 'Open the ' + a.t + ' store', d: 'Buy and download games inside Joyryx', act: 'Open', run: () => openBrowser(a.store, a.t + ' store', back) });
    if (inst) rows.push({ t: 'Open ' + a.t, d: 'Switch to the app itself, with controller mouse', act: 'Open', run: () => { R.open(a.open); setTimeout(() => deskStart(), 1200); } });
    return rows;
  }
  async function lsInstall(id, o) {
    const a = lAcct(id), info = LINFO[id] || {};
    if (PL.prog[id] && !PL.prog[id].done) { toast('Already installing ' + a.t); return; }
    if (PL.winget === false) { openBrowser(a.get, 'Get ' + a.t, () => openLsetup(id, o.back)); return; }
    PL.prog[id] = { id, stage: 'Starting', percent: null }; renderOverlay();
    toast('Installing ' + a.t + ' from ' + info.maker + '. If Windows asks for permission, choose Yes.', 7000);
    const r = await R.launchersInstall(id);
    PL.prog[id] = { done: true };
    await plRefresh();
    if (r && r.ok) { toast(a.t + ' is installed. Next: sign in.'); if (S.ov && S.ov.type === 'lsetup' && S.ov.id === id) { S.ov.row = 1; renderOverlay(); } scan(true); }
    else if (r && r.error === 'nowinget') { PL.winget = false; openBrowser(a.get, 'Get ' + a.t, () => openLsetup(id, o.back)); }
    else toast('Couldn\'t install ' + a.t + (r && r.error ? ': ' + r.error : ''), 7000);
    if (S.ov && ['lsetup', 'launchers'].includes(S.ov.type)) renderOverlay();
  }
  function renderLsetup(o) {
    const a = lAcct(o.id), info = LINFO[o.id] || {}, rows = lsRows(o);
    o.row = clamp(o.row, 0, rows.length - 1);
    const list = rows.map((r, i) => '<button class="trow lsr' + (i === o.row ? ' on' : '') + (r.done ? ' done' : '') + '" data-i="' + i + '">' + (r.step ? '<span class="lsn">' + (r.done ? svg('M5 13l4 4L19 7') : r.step) + '</span>' : '<span class="lsn ghost">' + svg('M9 6l6 6-6 6') + '</span>') +
      '<span class="tt"><b>' + esc(r.t) + '</b><span>' + esc(r.d) + '</span>' + (r.prog ? '<span class="dlbar"><i style="width:' + (r.prog.percent || 5) + '%"></i></span>' : '') + '</span><span class="act' + (r.hot ? ' hot' : '') + '">' + esc(r.act) + '</span></button>').join('');
    return '<div class="screen fm"><div class="lsHead" style="--lc:' + a.c + '"><span class="mono big" style="background:' + a.c + '">' + esc(MONO[o.id] || 'D') + '</span><div><span class="label">LAUNCHER</span><h2>' + esc(a.t) + '</h2><p>' + esc(info.note || 'Three steps and your games show up in Joyryx.') + '</p></div></div><div class="biosWrap"><div class="srows">' + list + '</div></div></div>';
  }
  function lsetupPress(k) {
    const o = S.ov, rows = lsRows(o);
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, rows.length); sfx('move'); renderOverlay(); }
    if (k === 'a' && rows[o.row]) { sfx('ok'); rows[o.row].run(); }
    if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); }
  }
  // GOG games you own but haven't installed show up under "Not installed"
  async function loadGogOwned(announce) {
    const r = await R.gogOwned().catch(() => null);
    PL.gog = r;
    if (!r || !r.signedIn) { if (announce) toast('Sign in on gog.com in Joyryx first'); return; }
    const have = new Set(S.games.filter((g) => g.launcher === 'gog').map((g) => normTitle(g.title)));
    S.owned = S.owned.filter((g) => !g.gogId).concat(r.games.filter((x) => !have.has(normTitle(x.title))).map((x) => ({ id: 'gogown-' + x.id, gogId: x.id, launcher: 'own', title: x.title, notInstalled: true, minutes: 0, lastPlayed: 0, installDir: '', art: {} })));
    buildTabs(); shelfKey = ''; renderAll();
    if (announce) toast('GOG: ' + r.games.length + ' games you own');
    if (S.ov && S.ov.type === 'lsetup') renderOverlay();
  }

  // ---------- Controller mouse and keyboard for any Windows app ----------
  function deskStart() {
    const gp = activePad(), m = gp ? padMaps[gp.id] : null, map = {};
    if (m) ['a', 'b', 'x', 'y', 'lb', 'rb', 'view', 'menu'].forEach((k) => { if (m[k] && m[k].t === 'b') map[k] = m[k].i; });
    if (closeOv && S.ov && S.ov.type === 'wheel') closeOv();
    R.deskStart({ map });
  }
  R.onDesk && R.onDesk(() => toast('Controller mouse off · back in Joyryx'));

  // ---------- Discord ----------
  const DC = { st: null, guilds: null, chans: {}, open: {}, busy: '' };
  R.onDiscord && R.onDiscord((st) => { DC.st = st; renderQbar(); if (S.ov && S.ov.type === 'cc' && CC_SECS[S.ov.sec].id === 'discord' && !S.ov.ask) renderOverlay(); });
  async function dcLoad(o, interactive) {
    DC.st = await R.discordStatus();
    if (DC.st.setup && (!DC.st.connected || !DC.st.authed)) DC.st = await R.discordConnect(!!interactive);
    if (DC.st.authed && !DC.guilds) { const g = await R.discordGuilds(); DC.guilds = Array.isArray(g) ? g : []; }
    if (o && S.ov === o) renderOverlay();
  }
  const dcAvatar = (m) => (m.avatar ? 'https://cdn.discordapp.com/avatars/' + m.id + '/' + m.avatar + '.png?size=64' : '');
  function dcErr(r) {
    const e = r && r.error; if (!e) return '';
    return ({ notrunning: 'Discord isn\'t running. Open Discord first.', nosetup: 'Set up Discord in Joyryx first', noready: 'Discord didn\'t answer. Restart Discord and try again.', timeout: 'Discord didn\'t answer in time' })[e] ||
      (/invalid_client|401|4000|Invalid Client/i.test(e) ? 'Discord didn\'t accept the app ID or secret. Check them in setup.' : /not authorized|4006|scope/i.test(e) ? 'Discord didn\'t allow voice control for this app (see the note below).' : e);
  }
  function dcRows(o, rows) {
    const st = DC.st || {}, v = st.voice, s = st.settings || {};
    const inst = PL.status ? PL.status.discord : null;
    if (inst === false) rows.push({ t: 'Install Discord', d: 'One press, then sign in with controller mouse', type: 'action', act: 'Set up', hot: true, run: () => openLsetup('discord', () => openCC('discord')) });
    if (!st.setup) {
      rows.push({ t: 'Set up Discord in Joyryx', d: 'About 3 minutes, once. You make a free "Joyryx" app on Discord\'s developer site, all with the controller.', type: 'action', act: 'Start', hot: true, run: () => openDsetup() });
      rows.push({ t: 'Quick keys (no setup)', d: 'Mute and deafen with Discord shortcuts. In Discord › Settings › Keybinds, set Toggle Mute to Ctrl+Shift+M and Toggle Deafen to Ctrl+Shift+D.', type: 'info' });
      rows.push({ t: 'Mute / unmute (shortcut)', d: 'Sends Ctrl+Shift+M to Discord', type: 'action', act: 'Mute', group: 'QUICK KEYS', run: () => R.discordCombo('ctrl+shift+m').then(() => toast('Sent Discord\'s mute shortcut')) });
      rows.push({ t: 'Deafen / undeafen (shortcut)', d: 'Sends Ctrl+Shift+D to Discord', type: 'action', act: 'Deafen', group: 'QUICK KEYS', run: () => R.discordCombo('ctrl+shift+d').then(() => toast('Sent Discord\'s deafen shortcut')) });
      return 'Discord lets apps control voice only through their own app ID, so the setup makes one for you. Go Live streaming can only be started inside Discord.';
    }
    if (!st.connected || !st.authed) {
      rows.push({ t: st.connected ? 'Allow Joyryx in Discord' : 'Connect to Discord', d: st.connected ? 'Discord shows an "Authorize" box. Joyryx turns on controller mouse so you can press Authorize.' : 'Make sure Discord is open and signed in', type: 'action', act: 'Connect', hot: true,
        run: async () => { toast('Look for the Authorize box in Discord'); setTimeout(() => R.open('discord://'), 300); setTimeout(() => deskStart(), 1500); const r = await R.discordConnect(true); DC.st = r; if (r.error) toast(dcErr(r), 7000); else toast('Discord connected'); ccLoad(o); } });
      rows.push({ t: 'Redo Discord setup', d: 'Enter a different app ID or secret', type: 'action', act: 'Setup', run: () => openDsetup() });
      return st.error ? dcErr(st) : '';
    }
    if (v) {
      rows.push({ t: (v.guild ? v.guild + ' › ' : '') + v.name, d: v.members.length + ' in voice · Y mutes, X deafens anywhere on this page', type: 'info', group: 'IN VOICE' });
      rows.push({ t: 'Mute', d: s.mute ? 'You\'re muted' : 'Your mic is on', type: 'toggle', get: () => !!s.mute, set: async (val) => { const r = await R.discordVoice({ mute: val }); if (r.error) toast(dcErr(r)); }, group: 'IN VOICE' });
      rows.push({ t: 'Deafen', d: s.deaf ? 'You can\'t hear anyone' : 'You can hear everyone', type: 'toggle', get: () => !!s.deaf, set: async (val) => { const r = await R.discordVoice({ deaf: val }); if (r.error) toast(dcErr(r)); }, group: 'IN VOICE' });
      if (s.input != null) rows.push({ t: 'Mic volume', d: 'How loud you are', type: 'slider', step: 5, get: () => Math.min(100, s.input), set: (val) => { s.input = val; clearTimeout(DC.inT); DC.inT = setTimeout(() => R.discordVoice({ input: { volume: val } }), 120); }, group: 'IN VOICE' });
      if (s.output != null) rows.push({ t: 'Voice volume', d: 'How loud everyone is', type: 'slider', step: 5, get: () => Math.min(100, s.output / 2), set: (val) => { s.output = val * 2; clearTimeout(DC.outT); DC.outT = setTimeout(() => R.discordVoice({ output: { volume: val * 2 } }), 120); }, group: 'IN VOICE' });
      rows.push({ t: 'Leave voice', d: 'Hang up', type: 'action', act: 'Leave', danger: true, run: async () => { const r = await R.discordLeave(); toast(r.error ? dcErr(r) : 'Left voice'); }, group: 'IN VOICE' });
      rows.push({ t: 'Go Live with your game', d: 'Discord only lets you start this in Discord. Joyryx opens Discord with controller mouse so you can press Go Live (the screen icon by your name).', type: 'action', act: 'Open', group: 'IN VOICE', run: () => { R.open('discord://'); setTimeout(() => deskStart(), 1200); } });
      v.members.filter((m) => !m.me).forEach((m) => rows.push({ t: m.name, d: (v.speaking[m.id] ? 'Talking · ' : '') + (m.localMute ? 'Muted for you · A to unmute' : (m.mute ? 'Muted' : 'Their volume for you · A mutes them for you')), type: 'slider', step: 10, dot: !!v.speaking[m.id], avatar: dcAvatar(m),
        get: () => Math.min(100, m.volume / 2), set: (val) => { m.volume = val * 2; clearTimeout(m.t); m.t = setTimeout(() => R.discordUser(m.id, { volume: val * 2 }), 150); },
        a: () => { m.localMute = !m.localMute; R.discordUser(m.id, { mute: m.localMute }); }, group: 'PEOPLE' }));
    }
    const party = (P.discordParty || null);
    rows.push({ t: party ? 'Start a party in ' + party.name : 'Start a party', d: party ? (party.guild || '') + ' · joins your party channel in one press' : 'Pick a voice channel below and press X on it to make it your party channel', type: 'action', act: 'Start', hot: !!party && !v, group: 'PARTY',
      run: async () => { if (!party) { toast('Open a server below, then press X on a voice channel'); return; } const r = await R.discordJoin(party.id); toast(r.error ? dcErr(r) : 'Party started in ' + party.name + '. Friends can join from Discord.'); } });
    (DC.guilds || []).forEach((g) => {
      rows.push({ t: g.name, d: DC.open[g.id] ? 'Voice channels below' : 'A to show voice channels', type: 'action', act: DC.open[g.id] ? 'Hide' : 'Show', group: 'SERVERS',
        run: async () => { DC.open[g.id] = !DC.open[g.id]; if (DC.open[g.id] && !DC.chans[g.id]) { const c = await R.discordChannels(g.id); DC.chans[g.id] = Array.isArray(c) ? c : []; } renderOverlay(); } });
      if (DC.open[g.id]) (DC.chans[g.id] || []).forEach((ch) => rows.push({ t: '🔊 ' + ch.name, d: (v && v.id === ch.id ? 'You\'re here · ' : '') + 'A joins · X makes it your party channel', type: 'action', act: v && v.id === ch.id ? 'Here' : 'Join', hot: v && v.id === ch.id, group: 'SERVERS', indent: true,
        x: () => { P.discordParty = { id: ch.id, name: ch.name, guild: g.name }; saveP(); toast(ch.name + ' is your party channel'); renderOverlay(); },
        run: async () => { const r = await R.discordJoin(ch.id); toast(r.error ? dcErr(r) : 'Joined ' + ch.name); } }));
    });
    rows.push({ t: 'Disconnect Joyryx from Discord', d: 'Forgets Joyryx\'s Discord app details on this PC', type: 'action', act: 'Forget', group: 'SETUP', run: () => { o.ask = { title: 'Disconnect from Discord?', body: 'You can set it up again any time.', ok: 'Disconnect', danger: true, onOk: async () => { await R.discordForget(); DC.guilds = null; DC.st = null; ccLoad(o); } }; renderOverlay(); } });
    return 'Joyryx can\'t create channels, call friends or start Go Live: Discord keeps those inside its own app.';
  }
  // Setup: make a free Discord app named Joyryx on Discord's developer site, all inside Joyryx.
  function openDsetup() {
    const o = { type: 'dsetup', row: 0, id: (DC.st && DC.st.setup && P.discordId) || '', secret: '' };
    openOv(o);
  }
  function dsRows(o) {
    return [
      { t: '1 · Open Discord\'s developer site', d: 'Sign in with your Discord account, press "New Application", name it Joyryx, and agree to the terms. Joyryx reads the app ID from the page by itself.', act: 'Open', run: () => openBrowser('https://discord.com/developers/applications', 'Discord developers', () => { dsGrabId(o).then(() => openOv(o)); }) },
      { t: '2 · App ID', d: o.id ? o.id : 'Not found yet · or press A to type it (General Information › Application ID)', act: o.id ? 'Change' : 'Type it', done: !!o.id, run: () => openTextIn({ title: 'Discord application ID', sub: 'The long number on General Information', value: o.id, cancel: () => openOv(o), done: (v) => { o.id = String(v || '').replace(/\D/g, ''); openOv(o); } }) },
      { t: '3 · Add the redirect and copy the secret', d: 'In the app\'s OAuth2 page: under Redirects add http://localhost and save. Then press "Reset Secret" and type the secret here (or send it from the phone remote).', act: 'Open page', run: () => { if (!o.id) { toast('Find the app ID first'); return; } openBrowser('https://discord.com/developers/applications/' + o.id + '/oauth2', 'Discord OAuth2', () => openOv(o)); } },
      { t: '4 · Client secret', d: o.secret ? '••••••••' + o.secret.slice(-4) : 'Not entered yet · press A to type it', act: o.secret ? 'Change' : 'Type it', done: !!o.secret, run: () => openTextIn({ title: 'Discord client secret', sub: 'Saved only on this PC', value: '', cancel: () => openOv(o), done: (v) => { o.secret = String(v || '').trim(); openOv(o); } }) },
      { t: '5 · Connect', d: 'Discord shows an "Authorize" box. Joyryx turns on controller mouse so you can press Authorize.', act: 'Connect', hot: !!(o.id && o.secret), run: async () => {
        if (!o.id || !o.secret) { toast('Fill in the app ID and secret first'); return; }
        const r = await R.discordSetup({ clientId: o.id, clientSecret: o.secret });
        if (r.error) { toast(r.error); return; }
        P.discordId = o.id; saveP();
        toast('Look for the Authorize box in Discord', 6000);
        setTimeout(() => R.open('discord://'), 300); setTimeout(() => deskStart(), 1500);
        const c = await R.discordConnect(true);
        DC.st = c; DC.guilds = null;
        if (c.error) { toast(dcErr(c), 8000); openOv(o); return; }
        toast('Discord is connected to Joyryx'); closeOv(); openCC('discord');
      } }
    ];
  }
  async function dsGrabId(o) {
    const u = await R.browserUrl().catch(() => '');
    const m = String(u || '').match(/developers\/applications\/(\d{17,21})/);
    if (m) { o.id = m[1]; toast('Found your app ID'); }
  }
  function renderDsetup(o) {
    const rows = dsRows(o);
    o.row = clamp(o.row, 0, rows.length - 1);
    return '<div class="screen fm"><div class="lsHead" style="--lc:#5865F2"><span class="mono big" style="background:#5865F2">D</span><div><span class="label">DISCORD SETUP</span><h2>Connect Discord to Joyryx</h2><p>Discord only lets apps control voice through their own app ID, so you make a free one named Joyryx. It\'s yours and stays on this PC.</p></div></div><div class="biosWrap"><div class="srows">' +
      rows.map((r, i) => '<button class="trow lsr' + (i === o.row ? ' on' : '') + (r.done ? ' done' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(r.t) + '</b><span>' + esc(r.d) + '</span></span><span class="act' + (r.hot ? ' hot' : '') + '">' + esc(r.act) + '</span></button>').join('') +
      '</div><p class="ccNote">Tip: turn on the phone remote (Control Center) to type the secret from your phone. Discord limits voice control to the app\'s owner and up to 50 testers, which is fine for your own PC.</p></div></div>';
  }
  function dsetupPress(k) {
    const o = S.ov, rows = dsRows(o);
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, rows.length); sfx('move'); renderOverlay(); }
    if (k === 'a') { sfx('ok'); rows[o.row].run(); }
    if (k === 'b') { sfx('back'); closeOv(); openCC('discord'); }
  }

  // ---------- Game Doctor ----------
  const DOC = { data: null, at: 0 };
  function doctorRows(o, rows) {
    const d = DOC.data, g = S.lastGame ? byId(S.lastGame) : null;
    rows.push({ t: DOC.busy ? 'Checking your PC…' : 'Run the checks', d: DOC.at ? 'Last checked ' + new Date(DOC.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Looks for the usual reasons games crash or stutter', type: 'action', act: DOC.busy ? '…' : 'Check', hot: !d,
      run: async () => { if (DOC.busy) return; DOC.busy = true; renderOverlay(); DOC.data = await R.pcDoctor().catch(() => ({ error: 'failed' })); DOC.at = Date.now(); DOC.busy = false; if (ccLive(o)) renderOverlay(); } });
    if (!d) return 'Game Doctor checks your graphics driver, free space, memory, background apps, overlays, Game Mode, power plan and pending restarts, then offers a fix for each.';
    if (d.error) return 'The checks couldn\'t run: ' + ccErr(d);
    const ok = (t, txt) => rows.push({ t, d: txt, type: 'info', good: true, group: 'LOOKS GOOD' });
    const fix = (t, txt, act, run, danger) => rows.push({ t, d: txt, type: 'action', act, run, danger, group: 'CAN BE BETTER' });
    (d.gpu || []).forEach((x) => {
      const age = x.date ? Math.round((Date.now() - new Date(x.date).getTime()) / 86400000) : null;
      const vendor = /nvidia/i.test(x.name) ? 'https://www.nvidia.com/en-us/drivers/' : /amd|radeon/i.test(x.name) ? 'https://www.amd.com/en/support/download/drivers.html' : /intel/i.test(x.name) ? 'https://www.intel.com/content/www/us/en/download-center/home.html' : '';
      if (age != null && age > 150 && vendor) fix(x.name, 'Graphics driver is ' + Math.round(age / 30) + ' months old (' + x.date + '). New games often need a newer one.', 'Get driver', () => openBrowser(vendor, 'Graphics driver', () => openCC('doctor')));
      else ok(x.name, 'Driver ' + (x.version || '') + (x.date ? ' from ' + x.date : ''));
    });
    const free = (PC.places || []).filter((p) => p.total);
    free.forEach((p) => { const pct = p.free / p.total; if (pct < 0.08) fix(p.name + ' is nearly full', fmSize(p.free) + ' free. Games stutter and updates fail when a drive is full.', 'Free space', () => { o.sec = CC_SECS.findIndex((s) => s.id === 'storage'); o.row = 0; ccLoad(o); }); else ok(p.name, fmSize(p.free) + ' free'); });
    if (d.ramTotal) { const pct = 1 - d.ramFree / d.ramTotal; if (pct > 0.85) fix('Memory is almost full', Math.round(pct * 100) + '% in use. Close apps you don\'t need below.', 'See apps', () => { o.sec = CC_SECS.findIndex((s) => s.id === 'apps'); o.row = 0; ccLoad(o); }); else ok('Memory', Math.round(pct * 100) + '% in use of ' + fmSize(d.ramTotal)); }
    (d.heavy || []).forEach((p) => fix(p.title || p.name, p.name + ' is using ' + p.cpu + '% CPU' + (p.mem > 1.5e9 ? ' and ' + fmSize(p.mem) + ' memory' : '') + ' in the background', 'Close it', () => { o.ask = { title: 'Close ' + (p.title || p.name) + '?', body: 'Anything not saved in it is lost.', ok: 'Close it', danger: true, onOk: async () => { await R.pcKill(p.pid); DOC.data.heavy = DOC.data.heavy.filter((x) => x.pid !== p.pid); renderOverlay(); toast('Closed ' + p.name); } }; renderOverlay(); }, true));
    if ((d.overlays || []).length > 1) fix('Several overlays are running', d.overlays.join(', ') + '. Overlays stacked on top of each other are a common cause of crashes.', 'See apps', () => { o.sec = CC_SECS.findIndex((s) => s.id === 'apps'); ccLoad(o); });
    else if ((d.overlays || []).length) ok('Overlays', d.overlays[0] + ' is running');
    if (d.gameMode === 0) fix('Game Mode is off', 'Windows Game Mode gives the game priority over background work.', 'Turn on', async () => { await R.pcGameMode(); d.gameMode = 1; renderOverlay(); toast('Game Mode is on'); });
    else ok('Game Mode', 'On');
    if (/power saver/i.test(d.plan || '')) fix('Power saver is on', 'Your PC is slowed down to save power.', 'Fix', async () => { await R.pcPowerHigh(); d.plan = 'High performance'; renderOverlay(); toast('Switched to High performance'); });
    else ok('Power plan', ((d.plan || '').match(/\(([^)]+)\)/) || [0, 'Balanced'])[1]);
    if (d.reboot) fix('Windows is waiting to restart', 'An update finished installing. Restarting often fixes odd crashes.', 'Restart', () => powerAsk('restart', 'Restart', () => openCC('doctor')));
    else if (d.uptimeHours > 72) fix('Your PC hasn\'t restarted in ' + Math.round(d.uptimeHours / 24) + ' days', 'A restart clears out memory leaks and stuck drivers.', 'Restart', () => powerAsk('restart', 'Restart', () => openCC('doctor')));
    if (g && g.launcher === 'steam') fix('Check ' + g.title + '\'s files', 'Steam re-downloads anything broken or missing', 'Verify', () => { R.steamAction(g.appid, 'validate'); toast('Asked Steam to check ' + g.title); });
    const head = rows.splice(0, 1), rest = rows.splice(0);
    rows.push(...head, ...rest.filter((r) => r.group === 'CAN BE BETTER'), ...rest.filter((r) => r.group !== 'CAN BE BETTER'));
    return rest.some((r) => r.group === 'CAN BE BETTER') ? '' : 'Everything looks good. If a game still crashes, try verifying its files from its game page.';
  }

  // ---------- Storage forecast ----------
  // Joyryx notes each drive's free space twice a day, and works out when it will run out at that pace.
  function diskSample() {
    R.filesPlaces().then((pl) => {
      const log = P.diskLog || {}, now = Date.now();
      (pl || []).filter((p) => p.total).forEach((p) => { const a = log[p.path] || (log[p.path] = []); if (!a.length || now - a[a.length - 1][0] > 12 * 3600e3) { a.push([now, p.free]); if (a.length > 60) a.shift(); } });
      P.diskLog = log; saveP();
    }).catch(() => {});
  }
  setTimeout(diskSample, 20000); setInterval(diskSample, 3 * 3600e3);
  function forecast(path, free) {
    const a = (P.diskLog || {})[path]; if (!a || a.length < 3) return 'Joyryx needs a few days of history to forecast';
    const n = a.length, xs = a.map((x) => x[0] / 86400e3), ys = a.map((x) => x[1]);
    const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
    const slope = xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0) / Math.max(1e-9, xs.reduce((s, v) => s + (v - mx) * (v - mx), 0));
    if (xs[n - 1] - xs[0] < 2 || slope >= -50e6) return 'Not filling up';
    const days = free / -slope;
    return days < 14 ? 'About ' + Math.round(days) + ' days until full' : days < 120 ? 'About ' + Math.round(days / 7) + ' weeks until full' : 'Months of space left';
  }
  const STALE = { list: null, busy: false };
  async function loadStale(o) {
    if (STALE.busy) return; STALE.busy = true;
    const old = S.games.filter((g) => g.launcher === 'steam' && (!g.lastPlayed || Date.now() - g.lastPlayed > 90 * 86400e3));
    const out = [];
    for (const g of old.slice(0, 40)) { try { const f = await R.gameFiles(g); if (f && f.size) out.push({ g, size: f.size }); } catch (e) {} }
    STALE.list = out.sort((a, b) => b.size - a.size).slice(0, 10); STALE.busy = false;
    if (o && ccLive(o)) renderOverlay();
  }
  function storageRows(o, rows) {
    (PC.places || []).filter((p) => p.total).forEach((p) => rows.push({ t: p.name, d: fmSize(p.free) + ' free of ' + fmSize(p.total) + ' · ' + forecast(p.path, p.free), type: 'slider', get: () => Math.round((1 - p.free / p.total) * 100), ro: true, group: 'DRIVES' }));
    if (!STALE.list) { rows.push({ t: STALE.busy ? 'Looking for games you haven\'t played…' : 'Find games you haven\'t played in 3 months', d: 'Steam games, biggest first', type: 'action', act: STALE.busy ? '…' : 'Find', run: () => loadStale(o).then(() => renderOverlay()), group: 'MAKE SPACE' }); }
    else if (!STALE.list.length) rows.push({ t: 'No big games sitting unplayed', d: 'Nice', type: 'info', group: 'MAKE SPACE' });
    else STALE.list.forEach((x) => rows.push({ t: x.g.title, d: fmSize(x.size) + ' · ' + (x.g.lastPlayed ? 'last played ' + ago(x.g.lastPlayed) : 'never played') + ' · you can install it again any time', type: 'action', act: 'Uninstall', danger: true, group: 'MAKE SPACE',
      run: () => { o.ask = { title: 'Uninstall ' + x.g.title + '?', body: 'Steam removes it and frees ' + fmSize(x.size) + '. Your cloud saves stay in Steam.', ok: 'Uninstall', danger: true, onOk: () => { R.steamAction(x.g.appid, 'uninstall'); STALE.list = STALE.list.filter((y) => y !== x); toast('Asked Steam to uninstall ' + x.g.title); renderOverlay(); } }; renderOverlay(); } }));
    return '';
  }

  // ---------- Notes for next time ----------
  function noteFor(id) { return (P.notes || {})[id]; }
  function editNote(g, back) {
    const cur = noteFor(g.id);
    openTextIn({ title: 'Note for next time', sub: g.title + ' · what were you doing?', value: cur ? cur.text : '', cancel: () => back && back(),
      done: (v) => { P.notes = Object.assign({}, P.notes); if (v && v.trim()) P.notes[g.id] = { text: v.trim().slice(0, 140), at: Date.now() }; else delete P.notes[g.id]; saveP(); toast(v && v.trim() ? 'Saved your note for ' + g.title : 'Note removed'); back && back(); } });
  }
  function askNoteAfter(g, mins) {
    if (P.askNotes === false || mins < 8 || !g || g.notInstalled) return;
    openOv({ type: 'notask', id: g.id, mins });
  }

  // ---------- Play ideas: quick play by time, backlog roulette, party queue ----------
  const SHORT_GENRES = /rogue|arcade|fighting|racing|sports|puzzle|card|casual|party|shooter|platformer|beat/i, LONG_GENRES = /rpg|role|strategy|simulation|open world|adventure|mmo/i;
  function sessionAvg(id) { const a = (P.sessions || {})[id]; return a && a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; }
  function logSession(id, mins) { P.sessions = Object.assign({}, P.sessions); const a = (P.sessions[id] || []).concat([Math.round(mins)]).slice(-8); P.sessions[id] = a; saveP(); }
  function quickPicks(limit) {
    const pool = S.games.concat(S.emu).filter((g) => !g.notInstalled);
    return pool.map((g) => {
      let score = 0, why = '';
      const avg = sessionAvg(g.id), genre = (P.genres || {})[g.id] || '';
      if (avg != null) { score += 3 - Math.min(3, Math.abs(avg - limit) / Math.max(10, limit) * 3); why = 'You usually play ~' + Math.round(avg) + ' min'; }
      if (g.launcher === 'emu') { score += limit <= 30 ? 2 : 1; why = why || 'Retro games are quick to pick up'; }
      if (SHORT_GENRES.test(genre)) { score += limit <= 45 ? 2 : 0.5; why = why || genre.split(',')[0] + ': quick runs'; }
      if (LONG_GENRES.test(genre)) { score += limit >= 90 ? 2 : -1.5; why = why || genre.split(',')[0] + ': better with time'; }
      if (S.fav[g.id]) score += 0.5;
      if (g.lastPlayed && Date.now() - g.lastPlayed < 14 * 86400e3) { score += 0.8; why = why || 'Played recently'; }
      return { g, score, why: why || 'From your library' };
    }).sort((a, b) => b.score - a.score).slice(0, 8);
  }
  async function fillGenres() {
    const need = S.games.filter((g) => g.launcher === 'steam' && !(P.genres || {})[g.id]).slice(0, 25);
    for (const g of need) { try { const d = await R.gameDetails(g.appid); const gen = d && d.genres ? d.genres.map((x) => x.description).join(', ') : ''; P.genres = Object.assign({}, P.genres, { [g.id]: gen || '-' }); } catch (e) {} }
    saveP();
  }
  const QP_TIMES = [15, 30, 60, 120];
  function openIdeas(back) { openOv({ type: 'ideas', i: 0, back: back || null }); }
  function openQuick() { const o = { type: 'quick', t: 1, i: 0 }; openOv(o); fillGenres().then(() => { if (S.ov === o) renderOverlay(); }); }
  function renderQuick(o) {
    const lim = QP_TIMES[o.t], picks = quickPicks(lim); o.i = clamp(o.i, 0, Math.max(0, picks.length - 1));
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">PLAY IDEAS</span><h2>How long do you have?</h2></div><div class="qpT">' + QP_TIMES.map((t, i) => '<span class="' + (i === o.t ? 'on' : '') + '">' + (t >= 120 ? '2 h +' : t + ' min') + '</span>').join('') + '<em>LB / RB</em></div></div>' +
      '<div class="stGrid qp">' + picks.map((p, i) => { const a = artOf(p.g); return '<button class="stCard' + (i === o.i ? ' on' : '') + '" data-i="' + i + '">' + (a.cover ? '<img src="' + esc(a.cover) + '" alt="">' : '<span class="stPh" style="background:' + grad(p.g.title) + '"></span>') + '<span class="stT"><b>' + esc(p.g.title) + '</b><small>' + esc(p.why) + '</small></span></button>'; }).join('') + '</div></div>';
  }
  function quickPress(k) {
    const o = S.ov, picks = quickPicks(QP_TIMES[o.t]);
    if (k === 'lb' || k === 'rb') { o.t = clamp(o.t + (k === 'lb' ? -1 : 1), 0, QP_TIMES.length - 1); o.i = 0; sfx('move'); renderOverlay(); }
    if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, picks.length - 1); sfx('move'); renderOverlay(); }
    if (k === 'up' || k === 'down') { o.i = clamp(o.i + (k === 'up' ? -4 : 4), 0, picks.length - 1); sfx('move'); renderOverlay(); }
    if (k === 'a' && picks[o.i]) { sfx('ok'); closeOv(); tryPlay(picks[o.i].g); }
    if (k === 'b') { sfx('back'); closeOv(); }
  }
  // Backlog roulette: a spinning reel of installed games you've barely played
  function rouletteLot() {
    let lot = S.games.concat(S.emu).filter((g) => !g.notInstalled && (g.minutes || 0) < 120);
    if (lot.length < 4) lot = S.games.concat(S.emu).filter((g) => !g.notInstalled);
    return lot;
  }
  function openRoulette() { const lot = rouletteLot(); if (!lot.length) { toast('Install a few games first'); return; } const o = { type: 'roulette', lot, pos: 0, spinning: false, pick: null }; openOv(o); setTimeout(() => spin(o), 400); }
  function spin(o) {
    if (o.spinning) return;
    o.spinning = true; o.pick = null;
    const steps = 28 + Math.floor(Math.random() * o.lot.length * 2);
    let n = 0;
    const step = () => {
      if (S.ov !== o) return;
      o.pos = (o.pos + 1) % o.lot.length; n++; sfx('move'); renderOverlay();
      if (n < steps) setTimeout(step, 40 + Math.pow(n / steps, 3) * 380); else { o.spinning = false; o.pick = o.lot[o.pos]; sfx('ok'); renderOverlay(); }
    };
    step();
  }
  function renderRoulette(o) {
    const L = o.lot, at = (d) => L[(o.pos + d + L.length * 3) % L.length];
    const card = (g, cls) => { const a = artOf(g); return '<div class="rlC ' + cls + '">' + (a.cover ? '<img src="' + esc(a.cover) + '" alt="">' : '<span style="background:' + grad(g.title) + '"></span>') + '<b>' + esc(g.title) + '</b></div>'; };
    const g = at(0);
    return '<div class="screen fm rl"><div class="fmHead"><div><span class="label">PLAY IDEAS</span><h2>Backlog roulette</h2></div><div class="fmMeta">' + L.length + ' games you\'ve barely played</div></div>' +
      '<div class="rlReel">' + card(at(-2), 'far') + card(at(-1), 'near') + card(g, 'mid' + (o.pick ? ' won' : '')) + card(at(1), 'near') + card(at(2), 'far') + '</div>' +
      '<div class="rlInfo">' + (o.pick ? '<h2>Tonight: ' + esc(g.title) + '</h2><p>' + esc((g.minutes ? hours(g.minutes) + ' played so far' : 'Never played') + (g.launcher === 'emu' ? ' · ' + g.systemName : '')) + '</p>' : '<h2>Spinning…</h2>') + '</div></div>';
  }
  function roulettePress(k) {
    const o = S.ov;
    if (k === 'a' && o.pick) { sfx('ok'); closeOv(); tryPlay(o.pick); }
    if (k === 'y' || (k === 'a' && !o.pick && !o.spinning)) spin(o);
    if (k === 'b') { sfx('back'); closeOv(); }
  }
  // Party queue: friends add games from their phones (phone remote › Queue), the TV lines them up
  S.queue = [];
  function pushLists() { R.remoteLists && R.remoteLists({ games: S.games.concat(S.emu).filter((g) => !g.notInstalled).map((g) => ({ id: g.id, title: g.title })).sort((a, b) => a.title.localeCompare(b.title)), queue: S.queue.map((q) => ({ title: (byId(q.id) || {}).title || '?', by: q.by })) }); }
  setInterval(pushLists, 15000); setTimeout(pushLists, 4000);
  function addQueue(id, by) { const g = byId(id); if (!g) return; S.queue.push({ id, by: by || '' }); pushLists(); toast((by ? by + ' added ' : 'Added ') + g.title + ' to the party queue'); if (S.ov && S.ov.type === 'queue') renderOverlay(); }
  function openQueue() { openOv({ type: 'queue', row: 0 }); }
  function renderQueue(o) {
    const rows = S.queue.map((q, i) => { const g = byId(q.id) || { title: '?' }; return '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="lsn">' + (i + 1) + '</span><span class="tt"><b>' + esc(g.title) + '</b><span>' + (q.by ? 'Added by ' + esc(q.by) : 'Added here') + '</span></span><span class="act' + (i === 0 ? ' hot' : '') + '">' + (i === 0 ? 'Play next' : 'Play') + '</span></button>'; }).join('');
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">PLAY IDEAS</span><h2>Party queue</h2></div><div class="fmMeta">Friends add games from their phones: phone remote › Queue</div></div><div class="biosWrap">' +
      (PC.remote && PC.remote.on && PC.remote.url ? '<div class="ccQr small">' + qrSvg(PC.remote.url) + '<div><b>Scan to add games</b><p>Open the Queue tab on the page that opens.</p></div></div>' : '<p class="ccNote">Turn on the phone remote in Control Center so friends can add games from their phones. Press Y to turn it on now.</p>') +
      '<div class="srows">' + (rows || '<div class="fmEmpty">The queue is empty.</div>') + '</div></div></div>';
  }
  function queuePress(k) {
    const o = S.ov, n = S.queue.length;
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, n); sfx('move'); renderOverlay(); }
    if (k === 'a' && n) { const q = S.queue.splice(o.row, 1)[0]; pushLists(); sfx('ok'); closeOv(); tryPlay(byId(q.id)); }
    if (k === 'x' && n) { S.queue.splice(o.row, 1); pushLists(); sfx('back'); renderOverlay(); }
    if (k === 'y') { if (!(PC.remote && PC.remote.on)) R.remoteStart().then((r) => { PC.remote = r; renderOverlay(); renderQbar(); }); }
    if (k === 'b') { sfx('back'); closeOv(); }
  }

  // ---------- Couch handoff: move the game between the TV and the desk ----------
  async function handoff() {
    const prof = P.pcProfiles || {};
    if (!prof.tv || !prof.desk) { toast('Save TV mode and desk mode first (Control Center › Display & TV)', 6000); return; }
    const to = P.pcMode === 'tv' ? 'desk' : 'tv';
    closeOv();
    await applyProfile(to);
    P.pcMode = to; saveP();
    const dd = await R.pcDisplays(); const d = (dd.displays || []).find((x) => x.label === prof[to].rallyLabel);
    if (d && d.w32) { const r = await R.pcHandoff({ x: d.w32.x, y: d.w32.y, w: d.w32.w, h: d.w32.h }); if (r && r.error) toast('Moved screens and sound. Move the game window with Win + Shift + arrow if it stayed behind.', 7000); }
    setTimeout(() => R.win('toGame'), 800);
  }

  // ---------- Guest mode ----------
  const GUEST_OK = ['resume', 'end', 'shot', 'rest', 'guestexit', 'library', 'emu'];
  const isGuest = () => !!P.guestOn;
  function guestBlock(what) { if (!isGuest()) return false; toast((what || 'That') + ' is off in guest mode'); sfx('back'); return true; }
  function startGuest() {
    if (!P.passcode) { openPass('set', () => startGuest()); return; }
    P.guestOn = true; P.guestSince = Date.now(); saveP(); closeOv(); renderAll(); renderQbar(); toast('Guest mode on. Games only, no settings or store. Exit from the Guide with your passcode.', 6000);
  }
  function exitGuest() {
    openPass('check', () => { P.guestMinutes = (P.guestMinutes || 0) + Math.round((Date.now() - (P.guestSince || Date.now())) / 60000); P.guestOn = false; saveP(); renderAll(); renderQbar(); toast('Guest mode off · welcome back'); });
  }
  // A button passcode, like a console's: four presses of A, X, Y or the D-pad (B cancels)
  function openPass(mode, then) { openOv({ type: 'pass', mode, entry: [], first: null, then }); }
  function renderPass(o) {
    const title = o.mode === 'set' ? (o.first ? 'Enter it again' : 'Make a guest mode passcode') : 'Enter your passcode';
    return '<div class="screen pwrScr"><div class="pwrBox"><h2>' + esc(title) + '</h2><p>' + (o.mode === 'set' ? 'Press any four of A, X, Y or the D-pad. You need it to leave guest mode.' : 'Four buttons') + '</p><div class="passDots">' + [0, 1, 2, 3].map((i) => '<i class="' + (i < o.entry.length ? 'on' : '') + '"></i>').join('') + '</div><p class="ccNote">B cancels</p></div></div>';
  }
  function passPress(k) {
    const o = S.ov;
    if (k === 'b') { sfx('back'); closeOv(); return; }
    if (!['a', 'x', 'y', 'up', 'down', 'left', 'right'].includes(k)) return;
    o.entry.push(k); sfx('move'); renderOverlay();
    if (o.entry.length < 4) return;
    const code = o.entry.join(',');
    setTimeout(() => {
      if (o.mode === 'set') {
        if (!o.first) { o.first = code; o.entry = []; renderOverlay(); return; }
        if (o.first !== code) { toast('Those didn\'t match. Try again.'); o.first = null; o.entry = []; renderOverlay(); return; }
        P.passcode = code; saveP(); closeOv(); toast('Passcode saved'); o.then && o.then(); return;
      }
      if (code === P.passcode) { closeOv(); o.then && o.then(); } else { toast('Wrong passcode'); o.entry = []; sfx('back'); renderOverlay(); }
    }, 200);
  }

  // ---------- Ambient TV mode ----------
  S.lastInput = Date.now();
  setInterval(() => {
    const mins = P.ambientMins == null ? 10 : P.ambientMins;
    if (!mins || S.ov || S.panel || S.sheet || S.running || document.hidden) return;
    if (Date.now() - S.lastInput > mins * 60000) openAmbient();
  }, 15000);
  function openAmbient() {
    const pics = S.games.concat(S.emu).map((g) => ({ g, a: artOf(g) })).filter((x) => x.a.hero || x.a.cover).sort(() => Math.random() - 0.5).slice(0, 30);
    if (!pics.length) return;
    const o = { type: 'ambient', pics, i: 0 };
    openOv(o);
    o.timer = setInterval(() => { if (S.ov !== o) { clearInterval(o.timer); return; } o.i = (o.i + 1) % pics.length; renderOverlay(); }, 9000);
  }
  function renderAmbient(o) {
    const p = o.pics[o.i], src = p.a.hero || p.a.cover;
    return '<div class="screen amb"><img class="ambImg" src="' + esc(src) + '" alt=""><div class="ambShade"></div><div class="ambClock">' + esc(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + '<small>' + esc(new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })) + '</small></div>' +
      '<div class="ambT"><b>' + esc(p.g.title) + '</b><span>' + esc(p.g.lastPlayed ? 'Last played ' + ago(p.g.lastPlayed) : (p.g.launcher === 'emu' ? p.g.systemName : 'In your library')) + '</span></div><div class="ambHint">Press any button</div><img class="ambMark" src="' + BRAND.logoMono + '" alt="JOYRYX"></div>';
  }

  // ---------- Retro collections ----------
  function collections() {
    const out = [];
    if (S.emu.some((g) => S.fav[g.id])) out.push({ id: 'c:fav', t: '★ Favorites', test: (g) => S.fav[g.id] });
    if (S.emu.some((g) => g.minutes)) out.push({ id: 'c:most', t: 'Most played', test: (g) => g.minutes > 0, sort: (a, b) => b.minutes - a.minutes });
    if (S.emu.some((g) => !g.lastPlayed)) out.push({ id: 'c:new', t: 'Never played', test: (g) => !g.lastPlayed });
    const key = (t) => t.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !['the', 'of', 'a', 'and'].includes(w)).slice(0, 2).join(' ');
    const groups = {};
    S.emu.forEach((g) => { const k = key(g.title); if (k.split(' ').length === 2) (groups[k] = groups[k] || []).push(g); });
    Object.entries(groups).filter(([, a]) => a.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 8)
      .forEach(([k, a]) => out.push({ id: 'c:s:' + k, t: k.replace(/\b\w/g, (c) => c.toUpperCase()) + ' series', test: (g) => key(g.title) === k }));
    return out;
  }

  // ---------- SteamGridDB art browser ----------
  function openArt(g, kind) {
    if (!g) return;
    const o = { type: 'art', game: g, kind: kind || 'cover', i: 0, items: null, error: null, loading: false, back: arguments[2] || null };
    openOv(o);
    if (!S.cfg.steamGridDbKey) { o.error = 'nokey'; renderOverlay(); return; }
    artLoad(o);
  }
  async function artLoad(o) {
    o.loading = true; o.items = null; o.error = null; renderOverlay();
    const r = await R.art(o.game, o.kind);
    if (S.ov !== o) return;
    o.loading = false;
    if (r.error) o.error = r.error; else o.items = r.items;
    renderOverlay();
  }
  function renderArt(o) {
    const kinds = [['cover', 'Covers'], ['hero', 'Banners'], ['logo', 'Logos']];
    const cur = (P.art[o.game.id] || {})[o.kind];
    let body;
    const errs = { nokey: 'Browsing SteamGridDB needs a free API key from your SteamGridDB account.', badkey: 'SteamGridDB didn\'t accept your key. Enter it again.', notfound: 'SteamGridDB has no art for this game yet.', offline: 'Couldn\'t reach SteamGridDB. Check your internet connection.' };
    if (o.error) body = '<div class="center"><p>' + esc(errs[o.error] || o.error) + '</p>' + (o.error === 'nokey' || o.error === 'badkey' ? '<button class="btn primary" id="artKey">' + glyph('a') + 'Add SteamGridDB key</button>' : '') + '</div>';
    else if (o.loading || !o.items) body = '<div class="center"><div class="spinner"></div><p>Loading artwork from SteamGridDB…</p></div>';
    else if (!o.items.length) body = '<div class="center"><p>No ' + kinds.find((k) => k[0] === o.kind)[1].toLowerCase() + ' for this game yet.</p></div>';
    else body = '<div class="agrid' + (o.kind === 'hero' ? ' wide' : '') + (o.kind === 'logo' ? ' logos' : '') + '">' + o.items.map((it, i) =>
      '<button class="aitem' + (i === o.i ? ' on' : '') + '" data-i="' + i + '"><img class="aimg" src="' + esc(it.thumb) + '" data-full="' + esc(it.url) + '" alt="" decoding="async"><span class="noprev">No preview</span>' + (cur === it.url ? '<span class="use">IN USE</span>' : '') + '<span class="by">' + esc(it.author) + (it.votes ? ' · ♥ ' + it.votes : '') + '</span></button>').join('') + '</div>';
    return '<div class="screen"><div class="artb"><div class="head"><div><div class="label live"><i></i>STEAMGRIDDB</div><div style="font-family:Bahnschrift,sans-serif;font-size:26px;font-weight:700">Art for ' + esc(o.game.title) + '</div></div>' +
      '<div class="tabs"><span class="hint"><span class="k">LB</span></span>' + kinds.map(([k, t]) => '<button data-k="' + k + '" class="' + (k === o.kind ? 'on' : '') + '">' + t + '</button>').join('') + '<span class="hint"><span class="k">RB</span></span></div></div>' + body + '</div></div>';
  }
  // A thumbnail that won't load (SteamGridDB sometimes has none for animated art) falls back to the full image once,
  // then shows "No preview" instead of a broken picture.
  document.addEventListener('error', (e) => {
    const im = e.target;
    if (!im || !im.classList || !im.classList.contains('aimg')) return;
    if (im.dataset.full && im.getAttribute('src') !== im.dataset.full && !im.dataset.tried) { im.dataset.tried = '1'; im.src = im.dataset.full; return; }
    im.closest('.aitem').classList.add('dead');
  }, true);
  function artUse(o) {
    const it = o.items && o.items[o.i]; if (!it) return;
    P.art[o.game.id] = Object.assign({}, P.art[o.game.id], { [o.kind]: it.url }); saveP();
    shelfKey = ''; bgKey = ''; renderAll();
    toast(({ cover: 'Cover', hero: 'Banner', logo: 'Logo' })[o.kind] + ' by ' + it.author + ' applied to ' + o.game.title + (o.back ? ' · B to go back' : ''));
  }
  function artRestore(o) {
    if (P.art[o.game.id]) { delete P.art[o.game.id][o.kind]; saveP(); }
    shelfKey = ''; bgKey = ''; renderAll(); toast('Original ' + ({ cover: 'cover', hero: 'background', logo: 'logo' })[o.kind] + ' restored');
  }

  // ---------- connecting services (API keys), all by controller ----------
  // Every service is added the same three ways: phone (scan a code, paste on the phone), sign in on this PC,
  // or type it with the on-screen keyboard. Keys are saved only on this PC.
  const SERVICES = {
    sgdb: { name: 'SteamGridDB', url: 'https://www.steamgriddb.com/profile/preferences/api', what: 'It\'s free. It turns on community artwork: covers, banners and logos for your games.', done: 'Community artwork is on. You can now pick covers, banners and logos from SteamGridDB.',
      fields: [{ k: 'steamGridDbKey', label: 'API key', re: /^[0-9a-f]{32}$/i, hint: '32 letters and numbers' }], detect: true,
      steps: ['Sign in with your Steam account.', 'Press Generate API Key if you don\'t have one yet.', 'JOYRYX spots the key and saves it.'] },
    steam: { name: 'Steam Web API', url: 'https://steamcommunity.com/dev/apikey', what: 'It\'s free. It turns on your friends list and your Steam games that aren\'t installed.', done: 'Your friends list and your Steam games to install are on.',
      fields: [{ k: 'steamApiKey', label: 'API key', re: /^[0-9a-f]{32}$/i, hint: '32 letters and numbers' }], detect: true,
      steps: ['Sign in with your Steam account.', 'For Domain Name type localhost (X opens the keyboard), tick the box and press Register.', 'JOYRYX spots the key and saves it.'] },
    ra: { name: 'RetroAchievements', url: 'https://retroachievements.org/settings', what: 'It\'s free. It shows achievements for your retro games: your progress on every game, badges and points.', done: 'Your retro achievements now show on the Arcade page, on game pages and in the pause menu.',
      fields: [{ k: 'raUser', label: 'Username', re: /^[A-Za-z0-9_]{2,32}$/, hint: 'your RetroAchievements username' }, { k: 'raKey', label: 'Web API key', re: /^[A-Za-z0-9]{32}$/, hint: '32 letters and numbers, capitals matter' }],
      steps: ['Sign in (or make a free account).', 'Open Settings and find Keys.', 'Copy the Web API key, then add it with your phone or the keyboard.'] },
    igdb: { name: 'IGDB and Twitch', url: 'https://dev.twitch.tv/console/apps/create', what: 'It\'s free. One Twitch developer app turns on game details for every launcher (descriptions, screenshots, ratings) and shows who\'s streaming your games right now.', done: 'Game pages now show details, screenshots and live streams.',
      fields: [{ k: 'igdbId', label: 'Client ID', re: /^[a-z0-9]{20,40}$/, hint: '30 lowercase letters and numbers' }, { k: 'igdbSecret', label: 'Client secret', re: /^[a-z0-9]{20,40}$/, hint: '30 lowercase letters and numbers' }],
      steps: ['Sign in to Twitch (it needs two-step sign-in turned on).', 'Register an application: any name, OAuth redirect http://localhost, category Application Integration, client type Confidential.', 'Open it, copy the Client ID, press New Secret and copy the secret.'] },
    itad: { name: 'IsThereAnyDeal', url: 'https://isthereanydeal.com/apps/my/', what: 'It\'s free. Deals get prices in your own country and currency, more stores and each game\'s lowest price ever.', done: 'Deals now use your country\'s prices and show each game\'s lowest price ever.',
      fields: [{ k: 'itadKey', label: 'API key', re: /^[A-Za-z0-9\-]{16,64}$/, hint: 'the API key of your app' }],
      steps: ['Sign in to IsThereAnyDeal.', 'Register an app (any name).', 'Copy its API key.'] },
    ss: { name: 'ScreenScraper', url: 'https://www.screenscraper.fr/membreinscription.php', what: 'Free. Your own ScreenScraper account makes retro video previews, logos and descriptions download faster. JOYRYX works without one too.', done: 'Retro previews download with your own account now.',
      fields: [{ k: 'ssUser', label: 'Username', re: /^[^\s]{2,40}$/, hint: 'your ScreenScraper username' }, { k: 'ssPass', label: 'Password', re: /^.{3,80}$/, hint: 'your ScreenScraper password', secret: true }],
      steps: ['Make a free ScreenScraper account (or sign in).', 'Then add your username and password with your phone or the keyboard.'] }
  };
  const KEY_RE = SERVICES.sgdb.fields[0].re;
  function svcConnected(kind) { return SERVICES[kind].fields.every((f) => !!S.cfg[f.k]); }
  function keyUrl(kind) { return SERVICES[kind].url; }
  function keyPhoneOn(o) {
    if ((PC.remote && PC.remote.on && PC.remote.url) || o.starting) return;
    o.starting = true; renderOverlay();
    R.remoteStart().then((r) => { PC.remote = r; }).catch(() => { PC.remote = { error: 'The phone remote couldn\'t start' }; }).then(() => { o.starting = false; if (S.ov === o) renderOverlay(); });
  }
  function keyWays(o) {
    const sv = SERVICES[o.kind], ways = [
      { id: 'phone', phone: true, t: 'Use your phone', d: 'Scan a code, sign in on your phone, copy and paste. No typing on the TV.', tip: '', run: () => keyPhoneOn(o) },
      { id: 'pc', t: 'Sign in on this PC', d: sv.detect ? 'Opens ' + sv.name + ' here. JOYRYX spots your key on the page and saves it.' : 'Opens ' + sv.name + ' here so you can get what you need.',
        tip: (sv.detect ? '' : 'When you have it, add it with your phone or the keyboard. ') + 'Left stick moves the pointer, the bottom button clicks, X opens the keyboard.',
        run: () => openBrowser(keyUrl(o.kind), sv.name, () => openKeyAdd(o.kind, o.back)) },
      { id: 'type', t: 'Type it with the controller', d: 'Type ' + sv.fields.map((f) => f.label.toLowerCase()).join(' and ') + ' with the on-screen keyboard.', tip: sv.fields.map((f) => f.label + ': ' + f.hint).join('. ') + '. ' + GLYPHS[prompts()].y + ' deletes a letter and Menu saves. You can also type from the phone remote\'s Keyboard tab.',
        run: () => askKey(o.kind, () => openKeyAdd(o.kind, o.back)) }
    ];
    if (o.have) ways.push({ id: 'off', t: 'Disconnect', d: 'Removes it from this PC. What it added stays.', tip: 'You can connect it again any time.', run: async () => {
      const patch = {}; sv.fields.forEach((f) => { patch[f.k] = ''; }); S.cfg = await R.setSettings(patch); o.saved = 'off'; renderOverlay(); toast(sv.name + ' disconnected');
      setTimeout(() => { if (S.ov === o) { closeOv(); if (o.back) o.back(); } }, 1500); } });
    return ways;
  }
  function openKeyAdd(kind, back) {
    if (!SERVICES[kind]) return;
    const o = { type: 'keyadd', kind, row: 0, back: back || null, have: svcConnected(kind) };
    if (kind === 'ss') o.note = 'Retro previews also need JOYRYX\'s own ScreenScraper access, which comes with official JOYRYX releases.';
    openOv(o);
    if (PC.remote && PC.remote.on && PC.remote.url) return;
    R.remoteStatus().then((r) => { PC.remote = r; if (S.ov === o) renderOverlay(); }).catch(() => {});
  }
  // values: { fieldKey: value } (one-field services also accept a plain string)
  async function saveService(kind, values, from) {
    const sv = SERVICES[kind]; if (!sv) return false;
    if (typeof values === 'string') values = { [sv.fields[0].k]: values };
    const patch = {};
    for (const f of sv.fields) {
      const v = String((values || {})[f.k] == null ? '' : values[f.k]).trim();
      if (!v && S.cfg[f.k] && !from) { continue; }
      if (!f.re.test(v)) { toast(f.label + ' doesn\'t look right. It should be ' + f.hint + '.', 6000); return false; }
      patch[f.k] = v;
    }
    S.cfg = await R.setSettings(patch);
    if (kind === 'steam') { S.fr.list = null; loadFriends(true); loadOwned(); }
    sfx('ok');
    let who = '';
    if (R.svcTest && ['ra', 'igdb', 'itad', 'ss'].includes(kind)) {
      const t = await R.svcTest(kind).catch(() => ({ error: 'offline' }));
      if (t && t.error === 'badkey') { toast(sv.name + ' didn\'t accept that. Check it and add it again.', 7000); return false; }
      if (t && t.name) who = t.name;
    }
    toast(sv.name + ' connected' + (from ? ' from your phone' : '') + (who ? ' · ' + who : ''));
    if (kind === 'sgdb') setTimeout(() => sgdbFillMissing(), 2200);
    if (window.JXS && JXS.onConnected) JXS.onConnected(kind);
    const o = S.ov;
    if (o && o.type === 'keyadd' && o.kind === kind) { o.saved = true; o.who = who; renderOverlay(); setTimeout(() => { if (S.ov === o) { closeOv(); if (o.back) o.back(); } }, 1800); }
    return true;
  }
  function saveApiKey(kind, key, from) { return saveService(kind, key, from); }
  // ---------- SteamGridDB: fill in missing art one time, when a key is first connected ----------
  // Only art that's missing (or won't load) is filled, and only once. After that, art is the person's choice.
  function artLoads(url) {
    return new Promise((res) => {
      if (!url) { res(false); return; }
      const im = new Image(); const t = setTimeout(() => { im.src = ''; res(false); }, 8000);
      im.onload = () => { clearTimeout(t); res(im.naturalWidth > 1); }; im.onerror = () => { clearTimeout(t); res(false); };
      im.src = url;
    });
  }
  function pickStatic(items) { return items.find((x) => /\.(png|jpe?g)(\?|$)/i.test(x.url)) || items[0]; }
  async function sgdbFillMissing(tries) {
    if (P.sgdbFilled || !S.cfg.steamGridDbKey) return;
    if (!S.games.length) { if ((tries || 0) < 40) setTimeout(() => sgdbFillMissing((tries || 0) + 1), 3000); return; } // the library is still loading
    P.sgdbFilled = true; saveP();
    toast('SteamGridDB is connected · adding art to games that don\'t have any…', 6000);
    const queue = S.games.slice(), kinds = ['cover', 'hero', 'logo'];
    let added = 0, games = 0, stop = '';
    async function worker() {
      while (queue.length && !stop) {
        const g = queue.shift(), mine = P.art[g.id] || {}, a = artOf(g), missing = [];
        for (const k of kinds) if (!mine[k] && !(await artLoads(a[k]))) missing.push(k);
        let got = 0;
        for (const k of missing) {
          if (stop) break;
          let r = null; try { r = await R.art(g, k); } catch (e) { r = { error: 'offline' }; }
          if (r && (r.error === 'badkey' || r.error === 'nokey' || r.error === 'offline')) { stop = r.error; break; }
          if (r && r.items && r.items.length) { P.art[g.id] = Object.assign({}, P.art[g.id], { [k]: pickStatic(r.items).url }); added++; got++; }
        }
        if (got) games++;
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    if (stop) { P.sgdbFilled = false; } // the key didn't work or the internet dropped: try again next time a key is saved
    saveP(); shelfKey = ''; bgKey = ''; renderAll();
    if (stop === 'badkey') toast('SteamGridDB didn\'t accept the key, so no art was added. Check the key in Settings.', 8000);
    else if (stop) toast('Couldn\'t reach SteamGridDB, so the missing art wasn\'t added. It tries again when you save your key.', 8000);
    else toast(games ? 'Added ' + added + ' missing ' + (added === 1 ? 'picture' : 'pictures') + ' to ' + games + (games === 1 ? ' game' : ' games') + ' from SteamGridDB. You can change any of it on a game page.' : 'Every game already has its art. Pick other art any time on a game page.', 8000);
  }
  function askKey(kind, back, got, i) {
    const sv = SERVICES[kind]; got = got || {}; i = i || 0;
    const f = sv.fields[i];
    S.kb = { row: 1, col: 0, shift: false, page: 0 };
    openTextIn({ title: (sv.fields.length > 1 ? 'Step ' + (i + 1) + ' of ' + sv.fields.length + ' · ' : '') + sv.name + ' ' + f.label.toLowerCase(),
      sub: 'Find it at ' + sv.url.replace('https://', '').replace(/\/$/, '') + '. It is ' + f.hint + '. Menu saves, ' + GLYPHS[prompts()].b + ' goes back.', secret: !!f.secret,
      value: '', done: async (v) => {
        got[f.k] = v;
        if (i + 1 < sv.fields.length) { askKey(kind, back, got, i + 1); return; }
        if (await saveService(kind, got)) { if (back) back(); } else askKey(kind, back);
      }, cancel: () => { if (back) back(); } });
  }




  // ---------- Store, downloads and Joyryx's built-in browser ----------
  function gb(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB'; }
  // ---------- the Store's look: real game art on every tile, and a living JOYRYX backdrop ----------
  const STORE_ART = { deals: {}, asked: 0 };
  const coverOf = (g) => { const a = artOf(g); return a.cover || a.poster || ''; };
  const wideOf = (g) => { const a = artOf(g); return a.hero || a.header || a.banner || ''; };
  function storeArtFetch() {
    if (Date.now() - STORE_ART.asked < 20 * 60e3 || !R.deals) return;
    STORE_ART.asked = Date.now();
    const sets = ['top', 'cheap', 'big', 'aaa', 'wish'];
    (async () => {
      for (const set of sets) {
        try {
          const r = await (set === 'wish' ? R.wishlistDeals() : R.deals(set));
          const list = r && !r.error && Array.isArray(r.items) ? r.items : [];
          STORE_ART.deals[set] = list.filter((d) => d.art).slice(0, 6).map((d) => ({ art: d.art, cut: d.cut }));
          if (S.ov && S.ov.type === 'store') renderOverlay();
        } catch (e) {}
      }
    })();
  }
  function storeArt(it, ri) {
    // portrait covers for your own games, wide store art for deals
    if (it.ln) return { kind: 'fan', list: S.games.filter((g) => g.launcher === it.id && coverOf(g)).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 3).map(coverOf) };
    if (it.id === 'downloads') return { kind: 'fan', list: S.dl.map((d) => byId(d.id)).filter((g) => g && coverOf(g)).slice(0, 3).map(coverOf) };
    if (it.id === 'owned') return { kind: 'fan', list: S.owned.filter(coverOf).slice(0, 3).map(coverOf) };
    if (it.id === 'accounts') return { kind: 'fan', list: S.games.filter(coverOf).slice(3, 6).map(coverOf) };
    const set = it.set || it.art || (it.id === 'deals' ? 'top' : it.id === 'free' ? 'cheap' : '');
    const d = STORE_ART.deals[set] || [];
    return { kind: 'deal', list: d.slice(0, 2).map((x) => x.art), cut: d[0] && d[0].cut };
  }
  function storeTileArt(it, ri) {
    const a = storeArt(it, ri), u = (x) => 'url(\'' + esc(x) + '\')';
    if (!a.list.length) return '<span class="sWm">' + (it.icon ? svg(it.icon) : esc(it.mono || it.t.charAt(0))) + '</span>';
    if (a.kind === 'fan') return '<span class="sFan n' + a.list.length + '">' + a.list.map((x, i) => '<i style="--k:' + i + ';background-image:' + u(x) + '"></i>').join('') + '</span>';
    return '<span class="sDeal" style="--bg:' + u(a.list[0]) + '">' + a.list.map((x, i) => '<i style="--k:' + i + ';background-image:' + u(x) + '"></i>').join('') + (a.cut ? '<em>−' + a.cut + '%</em>' : '') + '</span>';
  }
  // The backdrop lives beside the overlay (not inside it), so moving between tiles never restarts its motion.
  const SB_GLYPHS = ['M12 4l8 14H4z', 'M12 4a8 8 0 1 0 .01 0z', 'M5 5l14 14M19 5L5 19', 'M5 5h14v14H5z'];
  function syncStoreBg() {
    const want = !!(S.ov && (S.ov.type === 'store' || (S.ov.type === 'wheel' && S.resume && S.resume.type === 'store')));
    let bg = document.getElementById('stBg');
    if (!want) { if (bg) { bg.classList.remove('on'); clearTimeout(bg._t); bg._t = setTimeout(() => { if (!(S.ov && S.ov.type === 'store')) bg.remove(); }, 500); } return; }
    if (bg) { clearTimeout(bg._t); bg.classList.add('on'); return; }
    const ov = $('overlay'); if (!ov) return;
    let covers = S.games.concat(S.owned || []).map(coverOf).filter(Boolean);
    covers = Array.from(new Set(covers)).slice(0, 36);
    if (covers.length < 6) { const pal = ['#FF6542', '#FF9A5C', '#C2410C', '#7C2D12', '#FFB48F', '#3B1D2A', '#5AA9F0', '#2A1A30']; covers = covers.concat(Array.from({ length: 14 }, (_, i) => '#' + i)); covers._pal = pal; }
    const cell = (c, i) => (c.charAt(0) === '#' ? '<i class="ph" style="background:linear-gradient(' + (135 + (i * 37) % 90) + 'deg,' + covers._pal[i % 8] + '55,' + covers._pal[(i + 3) % 8] + '18 70%)"></i>' : '<i style="background-image:url(\'' + esc(c) + '\')"></i>');
    const row = (k) => { if (!covers.length) return ''; const pick = []; for (let i = 0; i < 12; i++) pick.push(covers[(i * 5 + k * 7) % covers.length]); const cells = pick.map((c, i) => cell(c, i + k * 3)).join(''); return '<div class="sbRow r' + k + '"><div>' + cells + cells + '</div></div>'; };
    let rnd = 7; const r = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
    const glyphs = Array.from({ length: 18 }, (_, i) => '<b class="sbG" style="left:' + (r() * 100).toFixed(1) + '%;--d:' + (14 + r() * 16).toFixed(1) + 's;--w:' + (-r() * 30).toFixed(1) + 's;--s:' + (22 + r() * 46).toFixed(0) + 'px;--o:' + (0.05 + r() * 0.1).toFixed(2) + '">' + svg(SB_GLYPHS[i % 4]) + '</b>').join('');
    bg = document.createElement('div'); bg.id = 'stBg'; bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = '<div class="sbWall">' + row(0) + row(1) + row(2) + row(3) + '</div><div class="sbTint"></div><div class="sbFloor"></div>' + glyphs +
      '<span class="sbSlash s1"></span><span class="sbSlash s2"></span><span class="sbSlash s3"></span><div class="sbVig"></div>';
    ov.parentNode.insertBefore(bg, ov);
    requestAnimationFrame(() => bg.classList.add('on'));
  }
  function storeRows() {
    const act = S.dl.filter((d) => d.status !== 'Ready to play');
    return [
      // the whole catalog of every store, inside JOYRYX (buying happens in each store itself)
      { t: 'Shop every store', items: [
        { id: 'sfall', t: 'Browse every store', sub: 'Steam, Epic, GOG, Xbox, EA, Ubisoft, Battle.net', c: '#FF6542', mono: '★', art: 'top' },
        { id: 'sfsearch', t: 'Search every store', sub: 'One search, every catalog', c: '#5CF2C4', icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3' },
        { id: 'sfwish', t: 'Your wishlist', sub: 'Every store · sale alerts', c: '#FF6B8A', mono: '♥', art: 'big' },
        { id: 'sffree', t: 'Free this week', sub: 'Epic\'s free games, and free to play', c: '#D6D9DE', mono: '★', art: 'cheap' }
      ] },
      { t: 'Stores', items: ACCOUNTS.map((a) => ({ t: a.t.replace(' app', '').replace(' Galaxy', '').replace(' Connect', ''), sub: { steam: 'Steam Store', xbox: 'Xbox and PC Game Pass', epic: 'Epic Games Store', gog: 'DRM-free games', ea: 'EA games', bnet: 'Blizzard shop', ubi: 'Ubisoft Store' }[a.id], id: a.id, c: a.c, mono: MONO[a.id], sf: a.id, ln: true, web: a.store, title: a.t })) },
      { t: 'Your games', items: [
        { id: 'downloads', t: 'Downloads', sub: act.length ? act.length + ' active · ' + act[0].name + ' ' + act[0].pct + '%' : (S.dl.length ? 'All done' : 'Nothing downloading'), c: '#FF6542', icon: ICONS.downloads, pct: act.length ? act[0].pct : null },
        { id: 'owned', t: 'Install your Steam games', sub: S.owned.length ? S.owned.length + ' owned, not on this PC' : (S.cfg.steamApiKey ? (S.ownedErr ? 'Couldn\'t load: ' + S.ownedErr : 'Loading…') : 'Needs your free Steam key'), c: '#5AA9F0', icon: ICONS.library },
        { id: 'accounts', t: 'Sign in to stores', sub: 'Steam, Epic, GOG, Xbox and more', c: '#C792FF', icon: ICONS.key },
        { id: 'free', t: 'Free games', sub: 'Epic\'s free game of the week', c: '#D6D9DE', mono: '★', url: 'https://store.epicgames.com/free-games', title: 'Epic free games' },
        { id: 'deals', t: 'Steam deals', sub: 'Games on sale right now', c: '#5AA9F0', mono: '%', url: 'https://store.steampowered.com/specials', title: 'Steam deals' }
      ] },
      { t: 'Deals across every store', items: [
        { id: 'dwish', t: 'Your wishlist on sale', sub: S.info.steam ? 'Steam wishlist games that are cheaper now' : 'Needs a signed-in Steam account', c: '#FF6542', mono: '♥', set: 'wish' },
        { id: 'dtop', t: 'Best deals', sub: 'Great games at great prices', c: '#5CF2C4', mono: '%', set: 'top' },
        { id: 'dcheap', t: 'Under $5', sub: 'Cheap and good', c: '#FFCB70', mono: '$', set: 'cheap' },
        { id: 'dbig', t: 'Biggest discounts', sub: 'Well reviewed, deeply cut', c: '#C792FF', mono: '↓', set: 'big' },
        { id: 'daaa', t: 'Big games on sale', sub: 'AAA games, cheaper', c: '#59C8FF', mono: 'A', set: 'aaa' }
      ] }
    ];
  }
  function storeAct(o) {
    const it = storeRows()[o.row].items[o.col], back = () => openOv({ type: 'store', row: o.row, col: o.col });
    sfx('ok');
    if (window.JXSF) {
      if (it.sf) { JXSF.open(it.sf, back); return; }
      if (it.id === 'sfall') { JXSF.open('all', back); return; }
      if (it.id === 'sffree') { JXSF.open('epic', back); return; }
      if (it.id === 'sfwish' || it.id === 'sfsearch') { JXSF.open('all', back); setTimeout(() => { if (S.ov && S.ov.type === 'sf') OVERLAYS.sf.press(it.id === 'sfwish' ? 'x' : 'y'); }, 60); return; }
    }
    if (it.url) { openBrowser(it.url, it.title, back); return; }
    if (it.set) { if (window.JXS) JXS.openDeals(it.set, back); return; }
    if (it.id === 'downloads') openOv({ type: 'downloads', row: 0, back });
    if (it.id === 'owned') {
      if (!S.cfg.steamApiKey) { openKeyAdd('steam', back); return; }
      if (!S.owned.length) { toast(S.ownedErr ? 'Couldn\'t load your Steam games: ' + S.ownedErr : 'Still loading your Steam games…'); loadOwned(); return; }
      closeOv(); openTab('own');
    }
    if (it.id === 'accounts') openOv({ type: 'accounts', row: 0, back });
  }
  let brBack = null;
  function openBrowser(url, title, back) {
    brBack = back || null;
    S.br = { open: true, title, loading: true, kb: false, src: S.br.src };
    S.kb = { row: 1, col: 0, shift: false, page: 0 };
    openOv({ type: 'browser', title });
    R.browserOpen(url);
  }
  function closeBrowser() {
    R.browserClose(); S.br = { open: false, src: S.br.src };
    closeOv(); sfx('back');
    if (brBack) { const b = brBack; brBack = null; b(); }
  }
  function returnToBrowser(o) { openOv({ type: 'browser', title: o.title }); R.browserVisible(true); }
  function sendBrowserBounds() {
    const el = $('bview'); if (!el) return;
    // offset* ignores the opening animation's scaling, so the page lands in the right place straight away
    let x = 0, y = 0, n = el; while (n) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    const z = S.cfg.uiZoom || 1;
    R.browserBounds({ x: x * z, y: y * z, width: el.offsetWidth * z, height: el.offsetHeight * z });
  }
  window.addEventListener('resize', () => { if (S.ov && S.ov.type === 'browser') sendBrowserBounds(); });
  R.onBrowserState((st) => {
    const was = S.br.kb;
    S.br = Object.assign({}, S.br, st);
    if (!st.open) return;
    if (S.ov && S.ov.type === 'browser') { renderOverlay(); if (was !== S.br.kb) requestAnimationFrame(sendBrowserBounds); }
  });
  R.onBrowserPad((k) => {
    if (!S.ov || S.ov.type !== 'browser') return;
    if (k === 'close') { closeBrowser(); return; }
    if (k === 'kbOpen') { S.br.kb = true; S.kb = Object.assign(S.kb, { row: 1, col: 0 }); renderOverlay(); requestAnimationFrame(sendBrowserBounds); sfx('ok'); return; }
    if (S.br.kb) kbPress(k);
  });
  R.onBrowserKey((d) => {
    if (!S.ov || S.ov.type !== 'browser') return;
    const have = d.kind === 'sgdb' ? S.cfg.steamGridDbKey : S.cfg.steamApiKey;
    if (have === d.key) { toast('This key is already saved'); return; }
    R.browserVisible(false);
    openOv({ type: 'keyfound', kind: d.kind, key: d.key, title: S.br.title });
  });
  R.onBrowserDownload((d) => {
    if (d.state === 'started') toast('Downloading ' + d.name + ' to your Downloads folder…');
    else if (d.state === 'completed') toast('Saved ' + d.name + ' to your Downloads folder', 6000);
    else toast('Download of ' + d.name + ' stopped');
  });
  R.onBrowserExternal((u) => toast(/^web:/.test(u) ? 'Opened in your web browser' : /^steam:/i.test(u) ? 'Sent to Steam' : 'Opened in its launcher'));

  // On-screen keyboard for the browser
  const KB = [
    ['1234567890', 'qwertyuiop', 'asdfghjkl@', 'zxcvbnm.-_'],
    ['1234567890', '!#$%&*()+=', '/:;?\'"<>[]', '~`^{}|\\,_-']
  ];
  const KB_BOTTOM = [['shift', '⇧ Shift'], ['page', '#+='], ['space', 'Space'], ['.com', '.com'], ['back', '⌫'], ['enter', 'Enter ↵'], ['done', 'Done']];
  function kbRows() { const k = S.kb; return KB[k.page].map((r) => r.split('').map((c) => (k.shift && k.page === 0 ? c.toUpperCase() : c))).concat([KB_BOTTOM.map((b) => b[1])]); }
  function kbHtml() {
    const rows = kbRows(), k = S.kb;
    return '<div class="kbd">' + rows.map((r, ri) => '<div class="kr' + (ri === rows.length - 1 ? ' kb' : '') + '">' + r.map((c, ci) =>
      '<button class="kk' + (ri === k.row && ci === k.col ? ' on' : '') + (ri === rows.length - 1 && KB_BOTTOM[ci][0] === 'space' ? ' wide' : '') + (ri === rows.length - 1 && KB_BOTTOM[ci][0] === 'shift' && k.shift ? ' lit' : '') + '" data-r="' + ri + '" data-c="' + ci + '">' + esc(c) + '</button>').join('') + '</div>').join('') +
      '<div class="khint">' + glyph('a') + 'Type ' + glyph('y') + 'Delete <span class="k">LB</span>Shift <span class="k">RB</span>Space <span class="k">Menu</span>' + (kbTarget ? 'Save ' + glyph('b') + 'Cancel' : 'Enter ' + glyph('b') + 'Hide keyboard') + '</div></div>';
  }
  function kbClose() { S.br.kb = false; R.browserKb(false); renderOverlay(); requestAnimationFrame(sendBrowserBounds); sfx('back'); }
  function kbSink() { return kbTarget || { type: R.browserType, key: R.browserKey, done: kbClose }; }
  function kbPress(key) {
    const k = S.kb, rows = kbRows();
    if (key === 'up' || key === 'down') { const r = clamp(k.row + (key === 'up' ? -1 : 1), 0, rows.length - 1); k.col = Math.round(k.col / Math.max(1, rows[k.row].length - 1) * (rows[r].length - 1)); k.row = r; sfx('move'); renderOverlay(); return; }
    if (key === 'left' || key === 'right') { k.col = (k.col + (key === 'left' ? rows[k.row].length - 1 : 1)) % rows[k.row].length; sfx('move'); renderOverlay(); return; }
    if (key === 'y') { kbSink().key('Backspace'); sfx('move'); return; }
    if (key === 'lb') { k.shift = !k.shift; renderOverlay(); return; }
    if (key === 'rb') { kbSink().type(' '); return; }
    if (key === 'menu') { kbSink().key('Enter'); return; }
    if (key === 'b' || key === 'x' || key === 'view') { if (kbTarget) { const o = S.ov; kbTarget = null; closeOv(); if (o && o.cancel) o.cancel(); } else kbClose(); return; }
    if (key !== 'a') return;
    sfx('ok');
    if (k.row === rows.length - 1) {
      const id = KB_BOTTOM[k.col][0];
      if (id === 'shift') { k.shift = !k.shift; renderOverlay(); }
      if (id === 'page') { k.page = 1 - k.page; k.shift = false; renderOverlay(); }
      if (id === 'space') kbSink().type(' ');
      if (id === '.com') kbSink().type('.com');
      if (id === 'back') kbSink().key('Backspace');
      if (id === 'enter') kbSink().key('Enter');
      if (id === 'done') kbSink().done();
      return;
    }
    kbSink().type(rows[k.row][k.col]);
    if (k.shift) { k.shift = false; renderOverlay(); }
  }

  // Downloads (Steam)
  function renderDlChip() {
    const act = S.dl.filter((d) => d.status !== 'Ready to play'), c = $('dlChip');
    c.hidden = !act.length;
    if (act.length) c.innerHTML = svg(ICONS.downloads) + esc(act.length > 1 ? act.length + ' downloads · ' : '') + act[0].pct + '%';
  }
  $('dlChip').addEventListener('click', () => { if (!S.ov) openOv({ type: 'downloads', row: 0 }); });
  R.onDownloads((list) => {
    S.dl = list || []; renderDlChip(); renderShelf();
    if (S.ov && (S.ov.type === 'downloads' || S.ov.type === 'store' || S.ov.type === 'detail')) renderOverlay();
  });
  R.onDownloadStarted(() => { toast('Download started · follow it in Downloads'); if (!S.ov || S.ov.type !== 'browser') openOv({ type: 'downloads', row: 0 }); });
  R.onDownloadDone((d) => { toast(d.name + ' is ready to play', 7000); scan(true).then(loadOwned); });
  R.onToast((t) => toast(t));
  R.onEmuCore((d) => { if (d.state === 'downloading') toast('Getting the ' + d.system + ' emulator (first time only)…', 8000); });

  // Steam games you own but haven't installed
  async function loadOwned() {
    if (!S.cfg.steamApiKey) return;
    const r = await R.owned().catch(() => ({ error: 'offline' }));
    if (r.error) { S.ownedErr = { nokey: 'no key', nosteam: 'no Steam account found', badkey: 'the key was refused', private: 'your Steam game details are private', offline: 'no internet' }[r.error] || r.error; S.owned = []; }
    else {
      S.ownedErr = null;
      const have = new Set(S.games.map((g) => g.id));
      S.owned = r.games.filter((g) => !have.has('steam-' + g.appid) && g.appid !== '1118310').map((g) => {
        const cdn = 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + g.appid + '/';
        return { id: 'steam-' + g.appid, appid: g.appid, launcher: 'own', title: g.name, notInstalled: true, minutes: g.minutes, lastPlayed: 0, installDir: '',
          art: { cover: cdn + 'library_600x900.jpg', coverAlt: cdn + 'header.jpg', hero: cdn + 'library_hero.jpg', logo: cdn + 'logo.png' } };
      }).sort((a, b) => b.minutes - a.minutes || a.title.localeCompare(b.title));
    }
    buildTabs(); shelfKey = ''; renderAll();
  }

  // RetroArch setup choices
  function raOptions() {
    const info = S.emuInfo || {}, o = [];
    if (window.JXRT && JXRT.getEmu) o.push({ t: 'Get RetroArch inside JOYRYX', d: 'JOYRYX downloads the official RetroArch (about 200 MB) and keeps it inside itself. Nothing to install.', act: 'Get', run: () => { closeOv(); JXRT.getEmu('retroarch', null, () => loadEmu(true)); } });
    if (info.steam) o.push({ t: 'Install RetroArch from Steam', d: 'Free. Steam asks you to confirm, then Joyryx finds it automatically.', act: 'Install', run: () => { closeOv(); R.emuGetRetroArch().then(() => toast('Steam is installing RetroArch. Rescan Emulators when it finishes.', 8000)); } });
    o.push({ t: 'I already have RetroArch', d: 'Pick the folder that has retroarch.exe in it', act: 'Choose', run: () => openFolderPicker((dir) => R.emuSetRetroArch(dir).then((i) => { S.emuInfo = i; toast(i.retroarch ? 'RetroArch found' : 'No retroarch.exe in that folder'); renderAll(); })) });
    o.push({ t: 'Get it from retroarch.com', d: 'Opens the official download page in Joyryx\'s browser', act: 'Open', run: () => openBrowser('https://www.retroarch.com/?page=platforms', 'RetroArch', () => openOv({ type: 'raSetup', row: 0 })) });
    o.push({ t: 'Check again', d: info.retroarch ? 'Found at ' + info.retroarch.dir : 'Looks in Steam and the usual folders', act: 'Check', run: () => { closeOv(); loadEmu(true); } });
    return o;
  }
  function openFolderPicker(onPick) {
    const o = { type: 'folders', row: 0, data: null, onPick };
    openOv(o);
    R.emuList('').then((d) => { if (S.ov === o) { o.data = d; renderOverlay(); } });
  }


  // ---------- Game detail page ----------
  // Every game (installed, not installed, downloading, or an emulator game) gets one. Settings made here
  // (performance profile, launch arguments, Perf HUD, sleep afterwards) are saved per game and used at launch.
  function gameOpt(id) { P.games = P.games || {}; return Object.assign({ profile: 'balanced', args: '', hud: false, sleep: false, fps: false, cap: 0, volume: null }, P.games[id] || {}); }
  function setGameOpt(id, patch) { P.games = P.games || {}; P.games[id] = Object.assign(gameOpt(id), patch); saveP(); }
  function steamId(g) { return g.appid || (/^steam-\d+$/.test(g.id) ? g.id.slice(6) : null); }
  function normTitle(t) { return String(t || '').toLowerCase().replace(/[™®©]/g, '').replace(/[^a-z0-9]/g, ''); }
  function sourcesFor(g) {
    const k = normTitle(g.title), seen = {};
    return S.games.concat(S.owned).filter((x) => normTitle(x.title) === k && !seen[x.id] && (seen[x.id] = true))
      .sort((a, b) => (!!a.notInstalled - !!b.notInstalled)) .concat(g.launcher === 'emu' ? [g] : []);
  }
  function srcInfo(x) {
    if (x.launcher === 'emu') return { t: x.systemName || 'Emulator', c: LAUNCHERS.emu.c, mono: '◆' };
    const id = x.notInstalled ? 'steam' : x.launcher, a = ACCOUNTS.find((y) => y.id === id) || { t: id, c: '#888' };
    return { t: a.t.replace(' Galaxy', '').replace(' Connect', '').replace(' app', ''), c: a.c, mono: MONO[id] || '?' };
  }
  const DCACHE = load('rally.details', {});
  function openDetail(g, tab) {
    if (!g) return;
    if (isGuest()) { if (g.notInstalled) guestBlock('Installing'); else tryPlay(g); return; }
    sfx('ok');
    const o = { type: 'detail', id: g.id, tab: tab || 0, zone: 'main', r: 0, c: 0, anim: true, files: null, info: DCACHE[steamId(g)] || null, ach: null };
    const srcs = sourcesFor(g); o.c = Math.max(0, srcs.findIndex((x) => x.id === g.id)) + 0; o.c = srcs.length; // start on PLAY
    openOv(o);
    detLoad(o, g);
    if ((steamId(g) && S.cfg.steamApiKey) || (g.launcher === 'emu' && svcConnected('ra'))) detAch(o, g);
    if (o.tab === 6) detMedia(o, g);
    detSys(o);
  }
  function detLoad(o, g) {
    const sid = steamId(g);
    if (sid && !o.info) R.gameDetails(sid).then((d) => { if (d) { DCACHE[sid] = d; save('rally.details', DCACHE); } if (S.ov === o) { o.info = d || {}; renderOverlay(); } });
    if (!g.notInstalled) R.gameFiles(g).then((f) => { if (S.ov === o) { o.files = f; renderOverlay(); } });
  }
  function detGame(o) { return byId(o.id); }
  const DTABS = [['Overview', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'], ['Install & Files', 'M12 4v11M7 10l5 5 5-5M4 20h16'], ['Launch Options', 'M8 5l11 7-11 7z'], ['Performance', 'M4 18a8 8 0 1 1 16 0M12 18l4-6'], ['Saves', 'M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z'], ['Achievements', 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4v4h-4z'], ['Media & Live', 'M3 6h13v12H3zM16 10l5-3v10l-5-3']];
  const PROFILES = [
    { id: 'balanced', t: 'Balanced', d: 'Best overall experience.', icon: 'M12 4v16M5 8h14M5 8l-2 6a3 3 0 0 0 4 0zM19 8l-2 6a3 3 0 0 0 4 0z', what: 'Leaves your power plan and priorities as they are.' },
    { id: 'quiet', t: 'Quiet', d: 'Lower noise and power.', icon: 'M11 5L6 9H3v6h3l5 4zM16 9l5 6M21 9l-5 6', what: 'Power saver plan while you play, game at lower priority. Fans stay calmer.' },
    { id: 'high', t: 'High Performance', d: 'Maximize FPS and responsiveness.', icon: 'M13 3L4 14h7l-1 7 9-11h-7z', what: 'High performance (or Ultimate) power plan and high priority for the game. Your plan is restored when you quit.' }
  ];
  function updFor(g) { return S.dl.find((d) => d.id === g.id && d.status !== 'Ready to play'); }
  function detState(g) {
    const d = g.notInstalled ? dlFor(g) : null, u = !g.notInstalled && g.launcher === 'steam' ? updFor(g) : null;
    if (u && !(S.running && S.running.id === g.id)) return { k: 'dl', label: 'UPDATING', pct: u.pct, sub: u.status + (u.total ? ' · ' + gb(u.done) + ' of ' + gb(u.total) : ''), icon: ICONS.downloads };
    if (S.running && S.running.id === g.id) return { k: 'running', label: 'RESUME', icon: 'M8 5l11 7-11 7z' };
    if (d) return { k: 'dl', label: d.status === 'Paused' ? 'PAUSED' : 'DOWNLOADING', pct: d.pct, sub: d.status + (d.total ? ' · ' + gb(d.done) + ' of ' + gb(d.total) : ''), icon: ICONS.downloads };
    if (g.notInstalled) return { k: 'install', label: 'INSTALL', icon: ICONS.downloads };
    return { k: 'play', label: 'PLAY', icon: 'M8 5l11 7-11 7z' };
  }
  // The focusable controls on each tab, as rows (left to right, top to bottom)
  function detRows(o) {
    const g = detGame(o); if (!g) return [[]];
    const opt = gameOpt(g.id), st = detState(g), srcs = sourcesFor(g), sid = steamId(g);
    const play = { id: 'play', run: () => detPlay(g) };
    const prof = PROFILES.map((p) => ({ id: 'prof-' + p.id, run: () => { setGameOpt(g.id, { profile: p.id }); toast(p.t + ' profile for ' + g.title); renderOverlay(); } }));
    const args = { id: 'args', run: () => editArgs(g) };
    const hud = { id: 'hud', run: () => { setGameOpt(g.id, { hud: !opt.hud }); renderOverlay(); } };
    const slp = { id: 'sleep', run: () => { setGameOpt(g.id, { sleep: !opt.sleep }); renderOverlay(); } };
    if (o.tab === 0) {
      const emu = g.launcher === 'emu';
      return [srcs.map((x, i) => ({ id: 'src-' + i, run: () => { if (x.id !== o.id) { o.id = x.id; o.files = null; o.info = DCACHE[steamId(x)] || null; o.ach = null; detLoad(o, x); sfx('move'); renderOverlay(); } } })).concat([play]),
        [hud, slp], emu ? prof : prof.concat([args])];
    }
    if (o.tab === 1) {
      const btns = [];
      if (st.k === 'install') btns.push({ id: 'inst', run: () => askInstall(g) });
      if (st.k === 'dl' || S.dl.some((d) => d.status !== 'Ready to play')) btns.push({ id: 'dls', run: () => openOv({ type: 'downloads', row: 0, back: () => openDetail(byId(g.id), 1) }) });
      if (g.launcher === 'steam' && !g.notInstalled) btns.push({ id: 'verify', run: () => { R.steamAction(sid, 'validate'); toast('Steam is checking ' + g.title + '\'s files'); } }, { id: 'props', run: () => { R.steamAction(sid, 'properties'); toast('Opening ' + g.title + ' in Steam'); } }, { id: 'uninst', run: () => confirmBox('Uninstall ' + g.title + '?', 'Steam removes the game from this PC. Your Steam Cloud saves stay safe. You can install it again any time from Library › Not installed.', 'Uninstall', () => { R.steamAction(sid, 'uninstall'); toast('Steam will ask you to confirm'); }, true) });
      if (!g.notInstalled) btns.push({ id: 'note', run: () => { closeOv(); editNote(g, () => openDetail(byId(g.id), 1)); } });
      if (g.launcher === 'emu') btns.push({ id: 'rescan', run: () => { closeOv(); loadEmu(true); } }, { id: 'states', run: () => { closeOv(); openStates(g.id, () => openDetail(byId(g.id), 1)); } });
      { const fdir = (o.files && o.files.path) || g.installDir || (g.file ? g.file.replace(/[\\/][^\\/]+$/, '') : ''); if (fdir && !g.notInstalled) btns.push({ id: 'browse', run: () => { closeOv(); openFiles({ dir: fdir, title: g.title + ' files', back: () => openDetail(byId(g.id), 1) }); } }); }
      if (['epic', 'gog', 'ubi', 'ea', 'bnet', 'xbox'].includes(g.launcher)) btns.push({ id: 'openl', run: () => { const a = ACCOUNTS.find((x) => x.id === g.launcher); R.open(a.open); toast('Opening ' + a.t); } });
      return [btns.length ? btns : [play]];
    }
    const pad = [{ id: 'padset', run: () => { closeOv(); startSetup(activePad()); } }, { id: 'padcombo', run: () => openOv({ type: 'combo' }) }];
    if (o.tab === 2) return (g.launcher === 'emu' ? [[hud], [slp]] : [[args], [hud], [slp]]).concat([pad]);
    const fps = { id: 'fps', run: () => { setGameOpt(g.id, { fps: !opt.fps }); renderOverlay(); } };
    const CAPS = [0, 30, 60, 90, 120, 144, 165, 240];
    const cap = { id: 'cap', adj: (d) => { const i = CAPS.indexOf(opt.cap); setGameOpt(g.id, { cap: CAPS[clamp((i < 0 ? 0 : i) + d, 0, CAPS.length - 1)] }); renderOverlay(); }, run: () => { const i = CAPS.indexOf(opt.cap); setGameOpt(g.id, { cap: CAPS[((i < 0 ? 0 : i) + 1) % CAPS.length] }); renderOverlay(); } };
    const VOLS = [null, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    const vol = { id: 'vol', adj: (d) => { const i = VOLS.indexOf(opt.volume == null ? null : opt.volume); setGameOpt(g.id, { volume: VOLS[clamp((i < 0 ? 0 : i) + d, 0, VOLS.length - 1)] }); renderOverlay(); }, run: () => { const i = VOLS.indexOf(opt.volume == null ? null : opt.volume); setGameOpt(g.id, { volume: VOLS[(i + 1) % VOLS.length] }); renderOverlay(); } };
    if (o.tab === 3) {
      const rt = o.sys && o.sys.rtss;
      const ov = [[hud], [fps], [cap], [vol]];
      if (rt && !rt.installed) ov.push([{ id: 'rtssget', run: () => openBrowser('https://www.guru3d.com/download/rtss-rivatuner-statistics-server-download/', 'RivaTuner Statistics Server', () => openDetail(byId(g.id), 3)) }]);
      return [prof].concat(ov).concat([[{ id: 'tune', run: () => { closeOv(); openPanel('tune'); } }]]);
    }
    if (o.tab === 4) {
      const b = [];
      if (sid) b.push({ id: 'cloudweb', run: () => openBrowser('https://store.steampowered.com/account/remotestorageapp/?appid=' + sid, g.title + ' cloud saves', () => openDetail(byId(g.id), 4)) });
      return [b.length ? b : [play]];
    }
    if (o.tab === 5) {
      const n = o.ach && o.ach.items ? o.ach.items.length : 0;
      if (!n) return [[{ id: 'achk', run: () => { if (g.launcher === 'emu') { if (!svcConnected('ra')) openKeyAdd('ra', () => openDetail(byId(g.id), 5)); else { o.ach = null; detAch(o, g); } return; } if (!S.cfg.steamApiKey) openKeyAdd('steam', () => openDetail(g, 5)); else { o.ach = null; detAch(o, g); } } }]];
      return o.ach.items.map((_, i) => [{ id: 'ach-' + i, run: () => {} }]);
    }
    if (o.tab === 6) return mediaRows(o, g);
    return [[]];
  }
  // ---------- game page: Media & Live (trailers, screenshots, details, live streams) ----------
  function detMedia(o, g) {
    if (o.media) return;
    const m = o.media = { loading: 0 }, sid = steamId(g), ren = () => { if (S.ov === o) renderOverlay(); };
    const go = (p, k) => { m.loading++; p.then((r) => { m[k] = r && !r.error ? r : { error: (r && r.error) || 'error' }; }).catch(() => { m[k] = { error: 'error' }; }).then(() => { m.loading--; ren(); }); };
    if (sid) go(R.steamMedia(sid), 'steam');
    if (g.launcher === 'emu' && S.svc && S.svc.ss) go(R.ssMedia({ id: g.id, title: g.title, system: g.system, file: g.file }), 'ss');
    if (svcConnected('igdb') && g.launcher !== 'emu') {
      m.loading++;
      R.igdb({ steam: sid || '', title: g.title }).then((r) => { m.igdb = r && !r.error ? r : { error: (r && r.error) || 'error' }; ren(); return R.streams({ igdb: m.igdb && m.igdb.id ? m.igdb.id : '', title: g.title }); })
        .then((r) => { m.streams = r && !r.error ? r : { error: (r && r.error) || 'error' }; }).catch(() => {}).then(() => { m.loading--; ren(); });
    }
    ren();
  }
  function mediaLists(o) {
    const m = o.media || {}, vids = [], shots = [];
    if (m.ss && m.ss.video) vids.push({ name: 'Preview', thumb: m.ss.shot ? fileUrl(m.ss.shot) : '', url: fileUrl(m.ss.video) });
    ((m.steam && m.steam.videos) || []).forEach((v) => vids.push(v));
    ((m.igdb && m.igdb.videos) || []).slice(0, vids.length ? 1 : 3).forEach((v) => vids.push({ name: v.name, thumb: v.thumb, youtube: v.youtube }));
    ((m.steam && m.steam.shots) || []).forEach((x) => shots.push(x));
    if (!shots.length) ((m.igdb && m.igdb.shots) || []).forEach((x) => shots.push(x));
    if (m.ss && m.ss.shot && !shots.length) shots.push({ thumb: fileUrl(m.ss.shot), full: fileUrl(m.ss.shot) });
    return { vids: vids.slice(0, 8), shots: shots.slice(0, 14), live: ((m.streams && m.streams.items) || []).slice(0, 8) };
  }
  function fileUrl(p) { return p ? encodeURI('file:///' + String(p).replace(/\\/g, '/')).replace(/#/g, '%23') : ''; }
  function mediaRows(o, g) {
    const L = mediaLists(o), back = () => openDetail(byId(g.id), 6), rows = [];
    if (L.vids.length) rows.push(L.vids.map((v, i) => ({ id: 'vid-' + i, run: () => { if (v.youtube) openBrowser('https://www.youtube.com/watch?v=' + v.youtube, v.name, back); else if (window.JXS) JXS.playVideo(v.url, g.title + ' · ' + v.name, back); } })));
    if (L.shots.length) rows.push(L.shots.map((x, i) => ({ id: 'shot-' + i, run: () => { if (window.JXS) JXS.gallery(L.shots.map((y) => y.full), i, g.title, back); } })));
    if (L.live.length) rows.push(L.live.map((x, i) => ({ id: 'live-' + i, run: () => openBrowser(x.url, x.name + ' on Twitch', back) })));
    if (!svcConnected('igdb') && g.launcher !== 'emu') rows.push([{ id: 'conn-igdb', run: () => openKeyAdd('igdb', back) }]);
    return rows.length ? rows : [[{ id: 'noop', run: () => {} }]];
  }
  function mediaHtml(o, g, F, D, card) {
    const m = o.media || {}, L = mediaLists(o), ig = m.igdb && !m.igdb.error ? m.igdb : null, ss = m.ss && !m.ss.error ? m.ss : null;
    const about = (ig && ig.summary) || (ss && ss.synopsis) || (m.steam && m.steam.about) || '';
    const facts = [];
    if (ig) { if (ig.year) facts.push(['Released', ig.year]); if (ig.developer) facts.push(['Made by', ig.developer]); if (ig.genres.length) facts.push(['Genre', ig.genres.slice(0, 2).join(', ')]); if (ig.rating) facts.push(['Rating', ig.rating + ' / 100']); if (ig.modes.length) facts.push(['Play', ig.modes.slice(0, 2).join(', ')]); }
    else if (ss) { if (ss.year) facts.push(['Released', String(ss.year).slice(0, 4)]); if (ss.developer) facts.push(['Made by', ss.developer]); if (ss.genre) facts.push(['Genre', ss.genre]); if (ss.players) facts.push(['Players', ss.players]); }
    let h = '<div class="dgrid one mediaTab">';
    if (about || facts.length) h += '<div class="mAbout"' + D(0) + '><div class="mAboutTxt"><span class="label">ABOUT</span><p>' + esc(about.length > 520 ? about.slice(0, 517).replace(/\s+\S*$/, '') + '…' : about) + '</p>' + (ig ? '<small class="mSrc">From IGDB</small>' : ss ? '<small class="mSrc">From ScreenScraper</small>' : '') + '</div>' +
      (facts.length ? '<div class="mFacts">' + facts.map((f) => '<span><small>' + esc(f[0]) + '</small><b>' + esc(f[1]) + '</b></span>').join('') + '</div>' : '') + '</div>';
    const strip = (label, icon, items, kind) => '<div class="mStrip"' + D(1) + '><span class="label">' + svg(icon) + esc(label) + '</span><div class="mRow">' + items.join('') + '</div></div>';
    if (L.vids.length) h += strip('TRAILERS', 'M8 5l11 7-11 7z', L.vids.map((v, i) => '<button class="mCard vid' + F('vid-' + i) + '" data-ctl="vid-' + i + '"><span class="mImg"' + (v.thumb ? ' style="background-image:url(\'' + esc(v.thumb) + '\')"' : '') + '><i class="mPlay">' + svg('M8 5l11 7-11 7z') + '</i></span><b>' + esc(v.name || 'Trailer') + '</b>' + (v.youtube ? '<small>YouTube</small>' : '') + '</button>'));
    if (L.shots.length) h += strip('SCREENSHOTS', ICONS.shot, L.shots.map((x, i) => '<button class="mCard shot' + F('shot-' + i) + '" data-ctl="shot-' + i + '"><span class="mImg" style="background-image:url(\'' + esc(x.thumb) + '\')"></span></button>'));
    if (L.live.length) h += strip('LIVE NOW ON TWITCH', 'M4 4h16v11l-4 4h-4l-3 3v-3H4z', L.live.map((x, i) => '<button class="mCard live' + F('live-' + i) + '" data-ctl="live-' + i + '"><span class="mImg" style="background-image:url(\'' + esc(x.thumb) + '\')"><em class="mLive"><i></i>LIVE</em><em class="mViews">' + (x.viewers >= 1000 ? (x.viewers / 1000).toFixed(1) + 'k' : x.viewers) + ' watching</em></span><b>' + esc(x.name) + '</b><small>' + esc(x.title) + '</small></button>'));
    else if (svcConnected('igdb') && m.streams && !m.streams.error && g.launcher !== 'emu') h += '<p class="dp mute"' + D(2) + '>Nobody is streaming ' + esc(g.title) + ' on Twitch right now.</p>';
    if (!svcConnected('igdb') && g.launcher !== 'emu') h += '<div class="mConnect"' + D(3) + '><div><b>See details and live streams for every game</b><small>Connect IGDB and Twitch (free) for descriptions, screenshots and ratings for Epic, GOG and Xbox games, plus who\'s streaming right now.</small></div><button class="dbtn' + F('conn-igdb') + '" data-ctl="conn-igdb">' + svg(ICONS.key) + 'Connect IGDB and Twitch</button></div>';
    if (m.loading) h += '<p class="dp mute"><i class="bspin"></i> Loading media…</p>';
    else if (!about && !L.vids.length && !L.shots.length && !L.live.length && (svcConnected('igdb') || g.launcher === 'emu')) h += '<p class="dp mute">' + (g.launcher === 'emu' ? (S.svc && S.svc.ss ? 'ScreenScraper has no media for this game file yet.' : 'Retro previews need JOYRYX\'s own ScreenScraper access, which comes with official releases.') : 'No media found for this game.') + '</p>';
    return h + '</div>';
  }
  function detAch(o, g) {
    if (g.launcher === 'emu') {
      if (o.ach || !svcConnected('ra')) return;
      o.ach = { loading: true };
      R.raGame({ id: g.id, title: g.title, system: g.system, file: g.file }).then((a) => {
        if (S.ov !== o) return;
        if (!a || a.error) { o.ach = { error: a && a.error === 'nomatch' ? 'ranomatch' : (a && a.error) || 'error' }; renderOverlay(); return; }
        o.ach = { done: a.done, total: a.total, ra: a, items: a.items.map((x) => ({ name: x.title, desc: x.desc + ' · ' + x.points + ' points' + (x.rarity != null ? ' · ' + x.rarity + '% of players' : ''), icon: x.done ? x.badge : x.badgeLocked, done: x.done, date: x.date ? new Date(x.date.replace(' ', 'T')).getTime() : null })) };
        if (!o.ach.total) o.ach = { error: 'ranone' };
        renderOverlay();
      });
      return;
    }
    const sid = steamId(g);
    if (!sid || g.notInstalled && !S.cfg.steamApiKey) return;
    if (o.ach) return;
    o.ach = { loading: true };
    R.gameAchievements(sid).then((a) => { if (S.ov === o) { o.ach = a; renderOverlay(); } });
  }
  function detPlay(g) {
    const st = detState(g);
    if (st.k === 'dl') { openOv({ type: 'downloads', row: 0, back: () => openDetail(g) }); return; }
    closeOv(); tryPlay(g);
  }
  function editArgs(g) {
    const opt = gameOpt(g.id);
    openTextIn({ title: 'Launch arguments', sub: g.launcher === 'steam' ? 'Passed to ' + g.title + ' when Steam starts it. Example: -dx12 -high -nosplash' : (g.launch && g.launch.type === 'exe' ? 'Passed to the game when Joyryx starts it.' : 'This launcher doesn\'t pass arguments to games, so these are saved but not used.'), value: opt.args,
      done: (v) => { setGameOpt(g.id, { args: v.trim() }); toast(v.trim() ? 'Launch arguments saved' : 'Launch arguments cleared'); openDetail(g, S.ov && S.ov.prevTab || 0); }, cancel: () => openDetail(g) });
  }
  function ring(pct, size, stroke) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    return '<svg class="pring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="' + stroke + '"/>' +
      '<circle class="ringv" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="' + stroke + '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - pct / 100)).toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>';
  }
  function heroStats(g, o) {
    const f = o.files, A = o.ach && o.ach.items ? o.ach : null, last = g.lastPlayed;
    const cells = [
      ['M12 4v11M7 10l5 5 5-5M4 20h16', g.launcher === 'emu' ? 'File size' : 'Install size', g.notInstalled ? 'Not installed' : (f && f.size ? (f.sizeNote ? 'over ' : '') + gb(f.size) : '…')],
      ['M5 6h14v14H5zM5 10h14M9 4v4M15 4v4', 'Last played', last ? new Date(last).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'Never'],
      ['M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'Playtime', g.minutes ? Math.floor(g.minutes / 60) + ' h ' + (g.minutes % 60) + ' m' : '—']
    ];
    let html = cells.map((c) => '<div class="hs">' + svg(c[0]) + '<span><small>' + esc(c[1]) + '</small><b>' + esc(c[2]) + '</b></span></div>').join('');
    if (A) { const pct = Math.round(A.done / A.total * 100); html += '<div class="hs wide">' + svg(DTABS[5][1]) + '<span><small>Achievements</small><b>' + A.done + ' / ' + A.total + ' <em>(' + pct + '%)</em></b><i class="hsbar"><i style="width:' + pct + '%"></i></i></span></div>'; }
    return '<div class="dstats">' + html + '</div>';
  }
  function detRender(o) {
    const g = detGame(o);
    if (!g) return '<div class="screen"><p>That game is no longer in your library.</p></div>';
    const a = artOf(g), info = o.info || {}, opt = gameOpt(g.id), st = detState(g), srcs = sourcesFor(g), rows = detRows(o);
    const focusId = o.zone === 'main' && rows[o.r] && rows[o.r][o.c] ? rows[o.r][o.c].id : null;
    const F = (id) => (id === focusId ? ' on' : ''), D = (i) => ' style="animation-delay:' + (0.04 * i + 0.05).toFixed(2) + 's"';
    const hero = a.hero || info.background || a.cover || '';
    const tagI = { genre: 'M6 9h12a3 3 0 0 1 3 3v2a3 3 0 0 1-5.2 2L14 14h-4l-1.8 2A3 3 0 0 1 3 14v-2a3 3 0 0 1 3-3z', mode: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 19a5 5 0 0 0-3-4.6', time: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', pad: ICONS.emu, date: 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4', star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z' };
    const tags = [];
    (info.genres || []).slice(0, 2).forEach((t) => tags.push(['genre', t]));
    if (g.launcher === 'emu') tags.push(['genre', g.systemName]);
    (info.modes || []).slice(0, 1).forEach((t) => tags.push(['mode', t]));
    if (hours(g.minutes)) tags.push(['time', hours(g.minutes) + ' played']);
    if (info.controller === 'full') tags.push(['pad', 'Full controller support']);
    if (info.released) tags.push(['date', info.released]);
    if (info.metacritic) tags.push(['star', 'Metacritic ' + info.metacritic]);
    const heroHtml = '<div class="dhero"><div class="dheroBg"' + (hero ? ' style="background-image:url(\'' + esc(hero) + '\')"' : ' style="background:' + grad(g.title) + '"') + '></div><div class="dheroShade"></div>' +
      '<div class="dheroTxt"><span class="dkick"><i></i>GAME DETAIL' + (g.notInstalled ? ' · NOT INSTALLED' : '') + '</span>' +
      (a.logo ? '<img class="dlogo" src="' + esc(a.logo) + '" alt=""><h1 class="dtitle' + (g.title.length > 16 ? ' long' : '') + '" hidden>' + esc(g.title) + '</h1>' : '<h1 class="dtitle' + (g.title.length > 16 ? ' long' : '') + '">' + esc(g.title) + '</h1>') +
      '<div class="dtags">' + tags.slice(0, 5).map((t) => '<span>' + svg(tagI[t[0]]) + esc(t[1]) + '</span>').join('<i></i>') + '</div>' + (noteFor(g.id) ? '<div class="dnote">' + svg('M4 20h4L19 9l-4-4L4 16z') + '<span>Last time: ' + esc(noteFor(g.id).text) + '</span></div>' : '') + '</div>' +
      (S.running && S.running.id === g.id ? '<span class="dlive"><i></i>RUNNING · ' + clock(Date.now() - S.running.start) + '</span>' : '<button class="dcust' + (o.zone === 'top' ? ' on' : '') + '" data-art="hero">' + svg('M4 20h4L19 9l-4-4L4 16zM14 6l4 4') + 'Banner &amp; logo<span class="k">' + esc(menuKey()) + '</span></button>') +
      heroStats(g, o) + '</div>';
    const nav = '<div class="dnav">' + DTABS.map((t, i) => '<button class="dtab' + (i === o.tab ? ' cur' : '') + (o.zone === 'nav' && i === o.tab ? ' on' : '') + '" data-tab="' + i + '">' + svg(t[1]) + '<span>' + esc(t[0]) + '</span></button>').join('') +
      (() => { const rd = readiness(g, o); return '<div class="dready"><div class="drh">' + svg('M5 13l4 4L19 7') + '<b>LAUNCH READINESS</b></div><span class="drbadge' + (rd.ready ? '' : ' warn') + '">' + (rd.ready ? 'READY TO PLAY' : (g.notInstalled ? 'NOT INSTALLED' : 'CHECK BELOW')) + '</span>' +
        rd.items.map((it, i) => '<div class="dri r-' + it.s + '" style="animation-delay:' + (0.08 * i + 0.2).toFixed(2) + 's"><i>' + svg(it.s === 'ok' ? 'M5 13l4 4L19 7' : it.s === 'bad' ? 'M6 6l12 12M18 6L6 18' : 'M12 8v5M12 16h.01') + '</i><span><b>' + esc(it.t) + '</b><small>' + esc(it.v) + '</small></span></div>').join('') + '</div>'; })() + '</div>';
    const playBtn = '<button class="dplay ' + st.k + F('play') + '" data-ctl="play">' + (st.k === 'dl' ? '<span class="dplayFill" style="width:' + st.pct + '%"></span>' : '') +
      '<span class="dplayIn">' + svg(st.icon) + '<b>' + esc(st.label) + (st.k === 'dl' ? ' ' + st.pct + '%' : '') + '</b></span>' + (st.sub ? '<small>' + esc(st.sub) + '</small>' : '') + '<span class="dshine"></span></button>';
    const card = (icon, title, body, cls, i) => '<div class="dcard ' + (cls || '') + '"' + D(i) + '><div class="dch">' + svg(icon) + '<span>' + esc(title) + '</span></div>' + body + '</div>';
    const toggle = (id, t, d, on) => '<button class="drow' + F(id) + '" data-ctl="' + id + '"><span><b>' + esc(t) + '</b><small>' + esc(d) + '</small></span><span class="sw' + (on ? ' onn' : '') + '"><i></i></span></button>';
    const f = o.files;
    const sizeTxt = f ? (f.size ? (f.sizeNote ? 'over ' : '') + gb(f.size) : '—') : '…';
    const driveTxt = f && f.drive ? 'Drive (' + f.drive.replace(/\\$/, '') + ')' : '—';
    const freeTxt = f && f.free != null ? gb(f.free) : '—';
    const usedPct = f && f.total ? Math.round((1 - f.free / f.total) * 100) : 0;
    const installBody = g.notInstalled
      ? '<div class="dinst"><div><small>Status</small><b class="big">' + (st.k === 'dl' ? st.pct + '%' : 'Not installed') + '</b></div><div class="dsep"></div><div class="dfree"><small>' + (st.k === 'dl' ? esc(st.sub) : 'Steam asks which drive when you install') + '</small>' + (st.k === 'dl' ? '<span class="dlbar"><i style="width:' + st.pct + '%"></i></span>' : '<b>' + (hours(g.minutes) ? hours(g.minutes) + ' played before' : 'Owned on Steam') + '</b>') + '</div></div>'
      : '<div class="dinst"><div><small>' + (g.launcher === 'emu' ? 'File size' : 'Install size') + '</small><b class="big">' + sizeTxt + '</b></div><div class="dsep"></div><div class="dfree"><span class="ddrive">' + svg('M3 7h18v10H3zM7 13h.01M11 13h6') + esc(driveTxt) + '</span><small>Free space: <b class="ok">' + freeTxt + '</b></small><span class="dlbar"><i style="width:' + usedPct + '%"></i></span></div></div>';
    const cloud = (() => {
      if (g.launcher === 'emu') return '<span class="dcl">' + svg('M5 13l4 4L19 7') + 'Saves stay in your ROMs folder, under saves</span>';
      if (g.notInstalled) return '<span class="dcl mute">Steam Cloud brings your saves back when you install</span>';
      if (g.launcher !== 'steam') return '<span class="dcl mute">Saves are handled by ' + esc(srcInfo(g).t) + '</span>';
      if (!f || !f.cloud) return '<span class="dcl mute">' + (g.notInstalled ? 'Steam Cloud restores your saves when you install' : 'Checking…') + '</span>';
      if (!f.cloud.has) return '<span class="dcl mute">No Steam Cloud saves found for this game on this PC</span>';
      return '<span class="dcl">' + svg('M5 13l4 4L19 7') + '<b>Steam Cloud saves</b></span><span class="dsep v"></span><span class="mute">Last saved: ' + esc(new Date(f.cloud.last).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</span><span class="dcl right">' + svg('M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a6 6 0 1 0 1.5 6') + 'Synced by Steam</span>';
    })();
    const profCards = (big) => PROFILES.map((p) => '<button class="dprof' + (opt.profile === p.id ? ' sel' : '') + F('prof-' + p.id) + (big ? ' big' : '') + '" data-ctl="prof-' + p.id + '">' + svg(p.icon) + '<span><b>' + esc(p.t) + '</b><small>' + esc(big ? p.what : p.d) + '</small></span>' + (opt.profile === p.id ? '<i class="dchk">' + svg('M5 13l4 4L19 7') + '</i>' : '') + '</button>').join('');
    const argsBox = '<button class="dargs' + F('args') + '" data-ctl="args"><code>' + esc(opt.args || 'No arguments') + '</code>' + svg('M4 20h4L19 9l-4-4L4 16zM14 6l4 4') + '</button><small class="dnote">' + svg('M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z') + 'Custom command-line arguments (advanced).</small>';
    let main = '';
    if (o.tab === 0) {
      main = '<div class="dsrc"' + D(0) + '><div class="dch">' + svg('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5') + '<span>GAME SOURCE</span>' + (srcs.length > 1 ? '<em>LB / RB to switch</em>' : '') + '</div><div class="dsrcRow">' +
        srcs.map((x, i) => { const si = srcInfo(x); return '<button class="dsrcB' + (x.id === g.id ? ' sel' : '') + F('src-' + i) + '" data-ctl="src-' + i + '" style="--lc:' + si.c + '"><span class="mono" style="background:' + si.c + '">' + esc(si.mono) + '</span><span><b>' + esc(si.t) + '</b><small>' + (x.notInstalled ? 'Owned · not installed' : (x.launcher === 'emu' ? (isBuiltin(x) ? 'JOYRYX Retro' : 'RetroArch') : 'Installed')) + '</small></span>' + (x.id === g.id ? '<i class="dchk">' + svg('M5 13l4 4L19 7') + '</i>' : '') + '</button>'; }).join('') +
        '</div></div>' + playBtn +
        card(ICONS.downloads, 'INSTALLATION', installBody, 'cInst', 1) +
        card('M8 5l11 7-11 7z', 'LAUNCH OPTIONS', toggle('hud', 'Perf HUD in game', 'FPS-friendly stats in a corner', opt.hud) + toggle('sleep', 'Sleep after playing', 'Rest mode when this game closes', opt.sleep), 'cLaunch', 2) +
        card(DTABS[3][1], 'PERFORMANCE PROFILE', '<div class="dprofs">' + profCards(false) + '</div>', 'cPerf', 3) +
        (g.launcher === 'emu' ? card(ICONS.emu, 'EMULATOR', '<p class="dp">' + esc(g.systemName) + (isBuiltin(g) ? ' · plays inside JOYRYX with its built-in emulator. Pause with Home, or hold Select + Start, to save, load or quit.' : ' · runs in RetroArch, full screen. Start + Select quits back to Joyryx.') + '</p>', 'cArgs', 4) : card('M4 17l6-6-6-6M12 19h8', 'LAUNCH ARGUMENTS', argsBox, 'cArgs', 4)) +
        card('M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z', 'CLOUD SYNC', '<div class="dcloud">' + cloud + '</div>', 'cCloud', 5);
      main = '<div class="dgrid">' + main + '</div>';
    } else if (o.tab === 1) {
      const rows1 = detRows(o)[0];
      const label = { inst: ['Install with Steam', ICONS.downloads], dls: ['All downloads', ICONS.downloads], verify: ['Verify files', 'M5 13l4 4L19 7'], props: ['Steam properties', ICONS.settings], uninst: ['Uninstall', 'M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'], note: [noteFor(g.id) ? 'Edit note for next time' : 'Note for next time', 'M4 20h4L19 9l-4-4L4 16z'], states: ['Save states', 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6'], browse: ['Browse files', 'M3 6h6l2 2h10v11H3z'], rescan: ['Rescan game folders', 'M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a6 6 0 1 0 1.5 6'], openl: ['Manage in ' + srcInfo(g).t, ICONS.store], play: ['Play', 'M8 5l11 7-11 7z'] };
      const u = !g.notInstalled ? updFor(g) : dlFor(g), others = S.dl.filter((d) => d.status !== 'Ready to play' && d.id !== g.id);
      const upd = u ? '<div class="dupd"><span class="dspin">' + svg('M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a6 6 0 1 0 1.5 6') + '</span><div><b>' + esc(g.notInstalled ? 'Installing ' + g.title : 'Game update') + '</b><small>' + esc(u.status) + '</small><span class="dlbar big"><i style="width:' + u.pct + '%"></i></span><small>' + (u.total ? gb(u.done) + ' / ' + gb(u.total) : '') + '</small></div><em>' + u.pct + '%</em></div>'
        : '<div class="dupd done"><span>' + svg('M5 13l4 4L19 7') + '</span><div><b>' + (g.notInstalled ? 'Not downloading' : (f && f.needsUpdate ? 'Update waiting' : 'Up to date')) + '</b><small>' + esc(g.launcher === 'steam' ? (f && f.needsUpdate ? 'Steam downloads it before the game starts' : (f && f.updated ? 'Last updated ' + (ago(f.updated) || '') + (f.buildId ? ' · build ' + f.buildId : '') : 'Steam keeps it current')) : (g.launcher === 'emu' ? 'Game files don\'t need updates' : srcInfo(g).t + ' keeps it current')) + '</small></div></div>';
      const queue = others.length ? '<div class="dqueue">' + svg('M4 6h16M4 12h16M4 18h10') + '<span>Queue: ' + others.length + ' more · ' + esc(others[0].name) + ' ' + others[0].pct + '%</span></div>' : '';
      main = '<div class="dgrid two">' + card(ICONS.downloads, 'INSTALLATION', installBody, 'span2', 0) +
        card('M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a6 6 0 1 0 1.5 6', 'UPDATES & DOWNLOADS', upd + queue, '', 1) +
        card('M3 7h6l2 2h10v10H3z', 'LOCATION', '<p class="dpath">' + esc((f && f.path) || g.installDir || g.file || 'Not on this PC yet') + '</p>', '', 2) +
        '<div class="dbtns span2"' + D(3) + '>' + rows1.map((bt) => '<button class="dbtn' + F(bt.id) + (bt.id === 'uninst' ? ' danger' : '') + '" data-ctl="' + bt.id + '">' + svg(label[bt.id][1]) + esc(label[bt.id][0]) + '</button>').join('') + '</div></div>';
    } else if (o.tab === 2) {
      const how = g.launcher === 'emu' ? (isBuiltin(g) ? 'Plays in JOYRYX Retro with its built-in ' + g.systemName + ' emulator.' : 'Starts in RetroArch with the ' + g.systemName + ' emulator.') : (g.launcher === 'steam' || g.notInstalled ? 'Starts through Steam, which handles updates, cloud saves and the overlay.' : 'Starts through ' + srcInfo(g).t + '.');
      const pad = activePad(), bat = pad && o.sys && o.sys.bat && o.sys.bat[0];
      const batTxt = bat ? (bat.wired ? 'Wired' : ['Empty', 'Low', 'Medium', 'Full'][bat.level]) : (pad ? 'Not reported by this controller' : '—');
      const batPct = bat ? (bat.wired ? 100 : [8, 35, 65, 100][bat.level]) : 0;
      const padCard = '<div class="dpad"><div class="dpadArt">' + svg('M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L14 14h-4l-1.8 1.8A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M15.5 12h.01M17.5 13.5h.01') + '</div><div class="dpadInfo">' +
        '<span class="dconn' + (pad ? '' : ' off') + '"><i></i>' + (pad ? 'CONNECTED' : 'NOT CONNECTED') + '</span><b>' + esc(pad ? (S.padName || 'Controller').replace(/\s*\(.*\)\s*$/, '') : 'No controller') + '</b>' +
        '<small>Battery</small><span class="dbat' + (bat && !bat.wired && bat.level <= 1 ? ' low' : '') + '"><i class="bb"><i style="width:' + batPct + '%"></i></i>' + esc(batTxt) + '</span></div></div>' +
        '<div class="dbtns"><button class="dbtn' + F('padset') + '" data-ctl="padset">' + svg(ICONS.settings) + 'Set up buttons</button><button class="dbtn' + F('padcombo') + '" data-ctl="padcombo">' + svg('M12 3v4M12 17v4M3 12h4M17 12h4') + 'Joyryx button: ' + esc(comboLabel() || 'not set') + '</button></div>';
      main = '<div class="dgrid two">' + card('M8 5l11 7-11 7z', 'HOW IT STARTS', '<p class="dp">' + esc(how) + '</p>' + (info.about ? '<p class="dp mute">' + esc(info.about) + '</p>' : ''), '', 0) +
        card('M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L14 14h-4l-1.8 1.8A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4z', 'CONTROLLER', padCard, 'tall', 1) +
        (g.launcher === 'emu' ? '' : card('M4 17l6-6-6-6M12 19h8', 'LAUNCH ARGUMENTS', argsBox, '', 2)) +
        card(ICONS.settings, 'WHILE YOU PLAY', toggle('hud', 'Perf HUD in game', 'CPU, GPU and RAM in a corner while this game runs', opt.hud) + toggle('sleep', 'Sleep after playing', 'Rest mode when this game closes', opt.sleep), 'span2', 3) + '</div>';
    } else if (o.tab === 3) {
      const live = S.running && S.running.id === g.id ? '<div class="dlivestats" id="dLive">' + (o.stats ? ['cpu', 'gpu', 'ram'].map((k) => '<div>' + ring(o.stats[k] || 0, 70, 7) + '<b>' + (o.stats[k] == null ? '—' : o.stats[k] + '%') + '</b><small>' + k.toUpperCase() + '</small></div>').join('') : '<small>Reading…</small>') + '</div>' : '<p class="dp mute">Live CPU, GPU and RAM show here while the game is running.</p>';
      const rt = o.sys && o.sys.rtss;
      const rtNote = !rt ? 'Checking for RivaTuner…' : (rt.installed ? 'FPS counter and frame cap use RivaTuner Statistics Server' + (rt.running ? ' (running).' : ' (Joyryx starts it with the game).') : 'FPS counter and frame cap need RivaTuner Statistics Server, a free app.');
      const capBox = '<div class="drow stepper' + F('cap') + '" data-ctl="cap"><span><b>Frame cap</b><small>Limit the maximum frame rate</small></span><span class="dstep"><i>' + svg('M15 6l-6 6 6 6') + '</i><b>' + (opt.cap ? opt.cap + ' FPS' : 'Off') + '</b><i>' + svg('M9 6l6 6-6 6') + '</i></span></div>';
      main = '<div class="dgrid two">' + card(DTABS[3][1], 'PERFORMANCE PROFILE', '<p class="dp">Applied every time ' + esc(g.title) + ' starts, undone when you quit.</p><div class="dprofs big">' + profCards(true) + '</div>', 'tall', 0) +
        card('M4 5h16v11H4zM9 20h6M12 16v4', 'PERFORMANCE & OVERLAYS', toggle('hud', 'Performance overlay', 'CPU, GPU and RAM in a corner (Joyryx)', opt.hud) + toggle('fps', 'FPS counter', 'Real-time FPS in game (RivaTuner)', opt.fps) + capBox +
          '<div class="drow stepper' + F('vol') + '" data-ctl="vol"><span><b>Volume</b><small>Set when the game starts, put back when it ends</small></span><span class="dstep"><i>' + svg('M15 6l-6 6 6 6') + '</i><b>' + (opt.volume == null ? 'Leave as is' : opt.volume + '%') + '</b><i>' + svg('M9 6l6 6-6 6') + '</i></span></div>' +
          '<p class="dnote">' + svg('M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z') + esc(rtNote) + '</p>' + (rt && !rt.installed ? '<button class="dbtn' + F('rtssget') + '" data-ctl="rtssget">' + svg(ICONS.downloads) + 'Get RivaTuner (free)</button>' : ''), '', 1) +
        card('M4 18l4-6 4 3 4-8 4 5', 'RIGHT NOW', live + '<button class="dbtn' + F('tune') + '" data-ctl="tune">' + svg(ICONS.tune) + 'Open Quick Tune</button>', '', 2) + '</div>';
    } else if (o.tab === 4) {
      const c = f && f.cloud, sid = steamId(g);
      let saves;
      if (g.launcher === 'emu') saves = isBuiltin(g) ? '<div class="dsave">' + svg('M5 4h11l3 3v13H5zM8 4v5h7V4M8 14h8') + '<div><b>Saves</b><small>In-game saves are kept by JOYRYX, and save states go in your ROMs folder under saves. Quitting saves where you are.</small></div></div>' : '<div class="dsave">' + svg('M5 4h11l3 3v13H5zM8 4v5h7V4M8 14h8') + '<div><b>RetroArch saves</b><small>In-game saves and save states stay in RetroArch\'s saves and states folders, next to retroarch.exe.</small></div></div>';
      else if (c && c.has) saves = '<div class="dsave ok">' + svg('M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z') + '<div><b>Cloud save (Steam)</b><small>Last saved ' + esc(new Date(c.last).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + ' · ' + gb(c.bytes || 0) + ' · ' + (c.count || 0) + ' file' + (c.count === 1 ? '' : 's') + '</small></div><i class="dchk2">' + svg('M5 13l4 4L19 7') + '</i></div>' +
        '<div class="dsave">' + svg('M3 7h18v10H3zM7 13h.01M11 13h6') + '<div><b>On this PC</b><small>Steam keeps a local copy and syncs it when the game closes.</small></div></div>';
      else if (g.notInstalled) saves = '<div class="dsave">' + svg('M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z') + '<div><b>Steam Cloud</b><small>If this game uses Steam Cloud, your saves come back when you install it.</small></div></div>';
      else saves = '<div class="dsave">' + svg('M5 4h11l3 3v13H5zM8 4v5h7V4M8 14h8') + '<div><b>' + (g.launcher === 'steam' ? 'No Steam Cloud saves found' : 'Saves handled by ' + esc(srcInfo(g).t)) + '</b><small>' + (g.launcher === 'steam' ? 'This game may save in your Documents or AppData folder instead.' : esc(srcInfo(g).t) + ' syncs this game\'s saves if it supports cloud saves.') + '</small></div></div>';
      main = '<div class="dgrid two">' + card('M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18z', 'SAVE DATA', saves, 'span2', 0) +
        (sid ? '<div class="dbtns span2"' + D(1) + '><button class="dbtn' + F('cloudweb') + '" data-ctl="cloudweb">' + svg(ICONS.store) + 'See cloud save files on Steam</button></div>' : '') + '</div>';
    } else if (o.tab === 5) {
      const A = o.ach;
      let body;
      if (g.launcher === 'emu' && !svcConnected('ra')) body = '<p class="dp">Connect RetroAchievements (free) to see this game\'s achievements, your progress and badges.</p><button class="dbtn' + F('achk') + '" data-ctl="achk">' + svg(ICONS.key) + 'Connect RetroAchievements</button>';
      else if (g.launcher === 'emu' && A && A.error) body = '<p class="dp mute">' + esc({ ranomatch: 'RetroAchievements doesn\'t know this game file. Achievements need the exact version they were made for (usually the USA or world release).', ranone: 'This game has no RetroAchievements yet.', badkey: 'RetroAchievements didn\'t accept your key. Check it in Settings › Connections.', offline: 'Couldn\'t reach RetroAchievements.' }[A.error] || 'Couldn\'t load achievements.') + '</p><button class="dbtn' + F('achk') + '" data-ctl="achk">' + svg(ICONS.key) + 'Try again</button>';
      else if (!steamId(g) && g.launcher !== 'emu') body = '<p class="dp mute">Achievements are shown for Steam and retro games.</p>';
      else if (!S.cfg.steamApiKey) body = '<p class="dp">Joyryx needs your free Steam key to show achievements.</p><button class="dbtn' + F('achk') + '" data-ctl="achk">' + svg(ICONS.key) + 'Get my Steam key</button>';
      else if (!A || A.loading) body = '<p class="dp mute"><i class="bspin"></i> Loading achievements…</p>';
      else if (A.error) body = '<p class="dp mute">' + esc({ none: 'This game has no Steam achievements.', private: 'Steam keeps this game\'s stats private. In Steam, set Profile › Privacy › Game details to Public.', nokey: 'No Steam key saved.', nosteam: 'Steam account not found.' }[A.error] || 'Couldn\'t load achievements.') + '</p><button class="dbtn' + F('achk') + '" data-ctl="achk">' + svg('M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a6 6 0 1 0 1.5 6') + 'Try again</button>';
      else {
        const pct = Math.round(A.done / A.total * 100), start = Math.max(0, Math.min(o.r - 2, A.items.length - 6));
        body = '<div class="dachHead">' + ring(pct, 96, 9) + '<div><b class="big">' + A.done + ' / ' + A.total + '</b><small>' + pct + '% unlocked</small></div></div><div class="dachList">' +
          A.items.slice(start, start + 6).map((it, j) => { const i = start + j; return '<div class="dach' + (it.done ? ' got' : '') + F('ach-' + i) + '" data-ctl="ach-' + i + '"><img src="' + esc(it.icon) + '" alt=""><span><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small></span>' + (it.done ? '<em>' + esc(it.when > 1 ? new Date(it.when).toLocaleDateString() : 'Unlocked') + '</em>' : '<em class="mute">Locked</em>') + '</div>'; }).join('') + '</div>';
      }
      main = '<div class="dgrid one">' + card(DTABS[5][1], 'ACHIEVEMENTS', body, 'wide', 0) + '</div>';
    }
    if (o.tab === 6) main = mediaHtml(o, g, F, D, card);
    const anim = o.anim; o.anim = false;
    return '<div class="screen det">' + heroHtml + '<div class="dbody">' + nav + '<div class="dmain' + (anim ? ' enter' : '') + '">' + main + '</div></div></div>';
  }
  function detPress(k) {
    const o = S.ov, g = detGame(o);
    if (!g) { closeOv(); return; }
    const rows = detRows(o);
    const setTab = (t) => { o.tab = clamp(t, 0, DTABS.length - 1); o.r = 0; o.c = 0; o.anim = true; if (o.tab === 5) detAch(o, g); if (o.tab === 6) detMedia(o, g); if (o.tab === 3 || o.tab === 2) detSys(o); if (o.tab === 3) detStats(o); sfx('move'); renderOverlay(); };
    if (k === 'b') { closeOv(); sfx('back'); return; }
    if (k === 'lb' || k === 'rb') {
      const srcs = sourcesFor(g); if (srcs.length < 2) return;
      const i = srcs.findIndex((x) => x.id === g.id), n = srcs[(i + (k === 'lb' ? srcs.length - 1 : 1)) % srcs.length];
      o.id = n.id; o.files = null; o.info = DCACHE[steamId(n)] || null; o.ach = null; o.media = null; detLoad(o, n); if (o.tab === 5) detAch(o, n); if (o.tab === 6) detMedia(o, n); sfx('move'); renderOverlay(); return;
    }
    if (k === 'y') { o.zone = 'main'; setTab(3); return; }
    if (k === 'x') { if (S.running && S.running.id === g.id) { closeOv(); askEnd(); } else { o.zone = 'main'; setTab(1); } return; }
    const artNow = () => { const t = o.tab; openArt(g, 'hero', () => openDetail(byId(g.id), t)); };
    if (k === 'menu') { artNow(); return; }
    if (o.zone === 'top') {
      if (k === 'a') { sfx('ok'); artNow(); return; }
      if (k === 'down' || k === 'left') { o.zone = o.topFrom || 'main'; sfx('move'); renderOverlay(); }
      return;
    }
    const toTop = () => { if (S.running && S.running.id === g.id) return false; o.topFrom = o.zone; o.zone = 'top'; sfx('move'); renderOverlay(); return true; };
    if (o.zone === 'nav') {
      if (k === 'up' && o.tab === 0) { toTop(); return; }
      if (k === 'up' || k === 'down') setTab(o.tab + (k === 'up' ? -1 : 1));
      if (k === 'right' || k === 'a') { o.zone = 'main'; o.r = 0; o.c = 0; sfx('move'); renderOverlay(); }
      return;
    }
    const cur = rows[o.r] && rows[o.r][o.c];
    if ((k === 'left' || k === 'right') && cur && cur.adj) { cur.adj(k === 'left' ? -1 : 1); sfx('move'); return; }
    if (k === 'left' && o.c === 0) { o.zone = 'nav'; sfx('move'); renderOverlay(); return; }
    if (k === 'left' || k === 'right') { o.c = clamp(o.c + (k === 'left' ? -1 : 1), 0, rows[o.r].length - 1); sfx('move'); renderOverlay(); return; }
    if (k === 'up' && o.r === 0) { toTop(); return; }
    if (k === 'up' || k === 'down') {
      const nr = wrap(o.r, k === 'up' ? -1 : 1, rows.length);
      if (nr !== o.r) { const frac = rows[o.r].length > 1 ? o.c / (rows[o.r].length - 1) : 1; o.r = nr; o.c = Math.round(frac * (rows[nr].length - 1)); if (o.tab === 0 && nr === 0 && k === 'up') o.c = rows[0].length - 1; sfx('move'); renderOverlay(); }
      return;
    }
    if (k === 'a') { const c = rows[o.r] && rows[o.r][o.c]; if (c) { sfx('ok'); c.run(); } }
  }
  function detSys(o) {
    Promise.all([R.battery().catch(() => []), R.rtss().catch(() => null)]).then(([bat, rtss]) => { if (S.ov === o) { o.sys = { bat, rtss }; renderOverlay(); } });
  }
  function readiness(g, o) {
    const f = o.files, st = detState(g), pad = activePad(), items = [];
    const ok = (t, v) => items.push({ s: 'ok', t, v }), bad = (t, v) => items.push({ s: 'bad', t, v }), na = (t, v) => items.push({ s: 'na', t, v });
    if (g.notInstalled) (st.k === 'dl' ? na : bad)('Game installed', st.k === 'dl' ? 'Downloading ' + st.pct + '%' : 'Not installed');
    else ok(g.launcher === 'emu' ? 'Game file found' : 'Game installed', f && f.size ? gb(f.size) : 'Installed');
    if (g.launcher === 'steam' && !g.notInstalled) {
      if (st.k === 'dl') na('Latest version', 'Updating ' + st.pct + '%');
      else if (f && f.needsUpdate) na('Latest version', 'Steam updates it first');
      else ok('Latest version', f && f.buildId ? 'Build ' + f.buildId : 'Up to date');
    } else if (g.launcher === 'emu') { if (isBuiltin(g)) ok('Emulator ready', 'Built into JOYRYX'); else { const ra = S.emuInfo && S.emuInfo.retroarch; (ra ? ok : bad)('Emulator ready', ra ? (S.emuInfo.cores[g.system] ? 'RetroArch + core' : 'Core downloads on first play') : 'Needs RetroArch'); } }
    else if (!g.notInstalled) na('Latest version', 'Kept current by ' + srcInfo(g).t);
    (pad ? ok : bad)('Controller detected', pad ? (S.padName || 'Connected').replace(/\s*\(.*\)\s*$/, '').slice(0, 26) : 'None connected');
    if (g.launcher === 'steam' || g.notInstalled) {
      if (f && f.cloud && f.cloud.has) ok('Cloud sync ready', 'Last save ' + (ago(f.cloud.last) || 'recently'));
      else na('Cloud sync', g.notInstalled ? 'Restores on install' : 'No cloud saves');
      (S.info.steam ? ok : bad)('Steam signed in', S.info.steam ? S.info.steam.name : 'Open Steam to sign in');
    } else na('Cloud sync', g.launcher === 'emu' ? (isBuiltin(g) ? 'Saves on this PC' : 'Saves in RetroArch') : 'Handled by ' + srcInfo(g).t);
    return { items, ready: !items.some((i) => i.s === 'bad') && !g.notInstalled && st.k !== 'dl' };
  }
  let statT = null;
  function detStats(o) {
    clearInterval(statT);
    statT = setInterval(() => {
      if (!S.ov || S.ov !== o || o.tab !== 3) { clearInterval(statT); return; }
      if (!S.running) return;
      R.stats().then((st) => { if (S.ov === o && o.tab === 3) { o.stats = st; const el = $('dLive'); if (el) renderOverlay(); } });
    }, 2000);
  }
  // Joyryx's own text box with the on-screen keyboard (for launch arguments)
  let kbTarget = null;
  function openTextIn(t) {
    const o = { type: 'textin', title: t.title, sub: t.sub, value: t.value || '', done: t.done, cancel: t.cancel, secret: !!t.secret };
    S.kb = { row: 1, col: 0, shift: false, page: 0 };
    kbTarget = { type: (s2) => { o.value += s2; renderOverlay(); }, key: (n) => { if (n === 'Backspace') o.value = o.value.slice(0, -1); if (n === 'Enter') { kbTarget = null; const d = o.done; closeOv(); d(o.value); return; } renderOverlay(); }, done: () => { kbTarget = null; const d = o.done; closeOv(); d(o.value); } };
    openOv(o);
  }

  // ---------- Settings ----------
  function settingsSections() {
    const info = S.info, steam = info.steam, total = S.games.reduce((a, g) => a + (g.minutes || 0), 0);
    const disp = info.displays || [], tw = S.tw.state || {};
    const zooms = [1, 1.25, 1.5, 0.85], zi = Math.max(0, zooms.indexOf(S.cfg.uiZoom || 1));
    return [
      { t: 'Account', desc: 'Your Joyryx profile, launchers and online services', card: 'account', rows: [
        { t: 'Launchers', d: 'Install Steam, Epic, GOG, Xbox, EA, Ubisoft, Battle.net and Discord, sign in, and bring games into Joyryx', type: 'action', act: 'Manage', run: () => openLaunchers(() => openOv({ type: 'settings', sec: 0, row: 0, col: 1 })) },
        { t: 'Steam account', d: steam ? 'Signed in as ' + steam.name : 'No signed-in Steam account found', type: 'info' },
        { t: 'Steam Web API key', d: S.cfg.steamApiKey ? 'Saved · powers your friends list and games to install' : 'Free · turns on your friends list and your Steam games to install', type: 'action', act: S.cfg.steamApiKey ? 'Change' : 'Get key', run: () => openKeyAdd('steam', () => openOv({ type: 'settings', sec: 0, row: 3, col: 1 })) },
        { t: 'SteamGridDB key', d: S.cfg.steamGridDbKey ? 'Saved · community artwork is on' : 'Free · lets you browse community artwork', type: 'action', act: S.cfg.steamGridDbKey ? 'Change' : 'Get key', run: () => openKeyAdd('sgdb', () => openOv({ type: 'settings', sec: 0, row: 4, col: 1 })) },
        { t: 'Installs use Steam Big Picture', d: 'Steam\'s install prompt is controller-friendly in Big Picture. Joyryx comes back when the download starts.', type: 'toggle', get: () => S.cfg.bigPictureInstall !== false, set: async (v) => { S.cfg = await R.setSettings({ bigPictureInstall: v }); } }
      ] },
      { t: 'Connections', desc: 'Free services that add achievements, retro videos, deals, game details and live streams', card: 'account', rows: [
        ...[['ra', 'Achievements for your retro games: progress, badges and points'], ['ss', 'Retro video previews, logos and descriptions on the Arcade page'], ['igdb', 'Game details, screenshots and who\'s streaming, for every launcher'], ['itad', 'Deals in your own currency, more stores and the lowest price ever']].map(([k, what], i) => {
          const on = svcConnected(k), name = SERVICES[k].name;
          let d = on ? 'Connected · ' + what.charAt(0).toLowerCase() + what.slice(1) : 'Free · ' + what.charAt(0).toLowerCase() + what.slice(1);
          if (k === 'ss' && !(S.svc && S.svc.ss)) d = on ? 'Your account is saved · previews need JOYRYX\'s own ScreenScraper access, which comes with official releases' : 'Previews need JOYRYX\'s own ScreenScraper access, which comes with official releases. Your own free account is optional';
          return { t: name, d, type: 'action', act: on ? 'Change' : 'Connect', hot: !on && k !== 'ss', run: () => openKeyAdd(k, () => openOv({ type: 'settings', sec: 1, row: i, col: 1 })) };
        }),
        { t: 'Deals', d: 'Prices from CheapShark, free with nothing to set up. Connect IsThereAnyDeal for your own currency.', type: 'action', act: 'Open', run: () => { closeOv(); if (window.JXS) JXS.openDeals('top', () => openOv({ type: 'settings', sec: 1, row: 4, col: 1 })); } },
        { t: 'Trailers on Home', d: 'Rest on a game for a moment and its trailer (or a slideshow) plays behind it, with no sound', type: 'toggle', get: () => P.trailers !== false, set: (v) => { P.trailers = v; saveP(); if (!v && window.JXS) JXS.stopHero(); } },
        { t: 'Retro video previews', d: 'On a console\'s page, the highlighted game plays a short preview', type: 'toggle', get: () => P.attract !== false, set: (v) => { P.attract = v; saveP(); } },
        { t: 'Sound on retro previews', d: 'Play the previews with their sound', type: 'toggle', get: () => !!P.attractSound, set: (v) => { P.attractSound = v; saveP(); } },
        { t: 'Achievement recap after retro games', d: 'After you play, see the achievements you unlocked', type: 'toggle', get: () => P.raRecap !== false, set: (v) => { P.raRecap = v; saveP(); } }
      ] },
      { t: 'Console mode', desc: 'Make this PC feel like a console: Joyryx first, Windows only when you want it', card: 'console', rows: [
        { t: 'Start Joyryx when I sign in', d: 'Opens Joyryx full screen right after Windows starts', type: 'toggle', get: () => !!tw.b1, set: (v) => quickApply({ b1: v }) },
        { t: 'Keep Joyryx in front', d: 'Joyryx stays on top of the desktop whenever no game is running', type: 'toggle', get: () => !!S.cfg.consoleOnTop, set: async (v) => { S.cfg = await R.setSettings({ consoleOnTop: v }); } },
        { t: 'Switch to Windows desktop', d: 'Use the PC normally. Joyryx keeps running in the background.', type: 'action', act: 'Switch', hot: true, run: () => { closeOv(); goDesktop(); } },
        { t: 'Coming back to Joyryx', d: 'Press ' + overlayComboText() + ' (hold the middle button, then press the bottom button), press Ctrl+Alt+R, or open Joyryx again', type: 'info' },
        { t: 'Create a Joyryx desktop shortcut', d: 'Double-click it to open Joyryx or bring it back', type: 'action', act: 'Create', run: () => R.shortcut().then((p) => toast(p ? 'Shortcut added to your desktop' : 'Couldn\'t create the shortcut')) },
        { t: 'Emergency exit', d: 'Alt+F4 closes Joyryx. Ctrl+Shift+Esc opens Task Manager if anything gets stuck.', type: 'info' }
      ] },
      { t: 'Display & sound', desc: 'Where and how Joyryx shows up', rows: [
        { t: 'Monitor', d: disp.length + ' screen' + (disp.length === 1 ? '' : 's') + ' found', type: 'choice', val: () => { const d = disp[info.current] || {}; return 'Screen ' + ((info.current || 0) + 1) + (d.w ? ' · ' + d.w + '×' + d.h : ''); },
          set: () => { R.win('nextDisplay'); setTimeout(refreshInfo, 1200); } },
        { t: 'Full screen', d: 'F11 also switches', type: 'toggle', get: () => !!info.fullscreen, set: () => { R.win('fullscreen'); setTimeout(refreshInfo, 800); } },
        { t: 'Interface size', d: 'Bigger is easier to read from the couch', type: 'choice', val: () => Math.round(zooms[zi] * 100) + '%', set: async () => { S.cfg = await R.setSettings({ uiZoom: zooms[(zi + 1) % zooms.length] }); setTimeout(renderAll, 300); } },
        { t: 'Interface sounds', d: 'Soft clicks as you move around', type: 'toggle', get: () => P.sfx, set: (v) => { P.sfx = v; saveP(); } }
      ] },
      { t: 'Controllers', desc: 'Buttons, prompts and vibration', rows: [
        { t: 'Connected controller', d: S.padName || 'None yet: connect one and press any button', type: 'info' },
        { t: 'Set up my controller', d: 'Press each button once so Joyryx knows your controller', type: 'action', act: 'Start', run: () => { closeOv(); startSetup(activePad()); } },
        { t: 'Set the Menu button', d: 'Press your Start, Options or + button once. It opens Quick Tune, and Banner & logo on a game page.', type: 'action', act: 'Set', run: () => { closeOv(); learnMenu(); } },
        { t: 'Button prompts', d: 'Which letters or symbols Joyryx shows', type: 'choice', val: () => (P.prompts === 'auto' ? 'Automatic' : ['Xbox', 'PlayStation', 'Nintendo'][P.prompts]), set: () => { const o = ['auto', 0, 1, 2]; P.prompts = o[(o.indexOf(P.prompts) + 1) % 4]; saveP(); } },
        { t: 'Vibration', d: 'A small rumble when you select or go back', type: 'toggle', get: () => P.vib, set: (v) => { P.vib = v; saveP(); } },
        { t: 'Joyryx button (during games)', d: S.cfg.overlayCombo && !S.cfg.overlayCombo.auto && comboLabel() ? comboLabel() + ' brings up Joyryx over a game (your own pick)' : 'Uses ' + overlayComboText() + '. Pick a different button or combo if your controller needs one', type: 'action', act: comboLabel() ? 'Change' : 'Set', run: () => openOv({ type: 'combo' }) },
        { t: 'Open the Guide', d: 'Hold the middle button and press the bottom button: PS + ✕ on PlayStation, Xbox button + A on Xbox, Home + B on Nintendo-style controllers. Works in games too. If Steam takes the button, turn off Steam › Settings › Controller › "Guide Button Focuses Steam".', type: 'info' }
      ] },
      { t: 'Appearance', desc: 'Colors, background and motion', rows: [
        { t: 'Accent color', d: 'Focus rings, buttons and highlights', type: 'choice', val: () => ACCENTS[P.accent][0], set: () => { P.accent = (P.accent + 1) % ACCENTS.length; P.accentOverTheme = true; saveP(); applyLook(); } },
        { t: 'Themes & plugins', d: 'Now: ' + ((themeOn && themeOn.name) || 'Solar Ember (default)') + ' · pick, download or make your own', type: 'action', act: 'Open', run: () => { closeOv(); openAddons('themes'); } },
        { t: 'Background', d: 'Now: ' + bgName() + ' · picture, GIF, video or animated', type: 'action', act: 'Change', run: () => { closeOv(); S.custId = null; S.sheet = true; S.cu = { row: 1, col: 0 }; renderSheet(); renderHints(); } },
        { t: 'Files', d: 'Browse your PC, ROMs, pictures and videos with the controller', type: 'action', act: 'Open', run: () => { closeOv(); openFiles({}); } },
        { t: 'Calm motion', d: 'Stops the moving background and shimmer', type: 'toggle', get: () => P.calm, set: (v) => { P.calm = v; saveP(); applyLook(); } },
        { t: 'Startup intro', d: 'Play the JOYRYX startup animation when it opens. Any button skips it.', type: 'toggle', get: () => P.intro, set: (v) => { P.intro = v; saveP(); } }
      ] },
      { t: 'Power', desc: 'Rest mode and sleep', rows: [
        { t: 'Rest mode now', d: 'Sleeps the PC. A running game stays paused in memory.', type: 'action', act: 'Sleep', run: () => { closeOv(); restMode(); } },
        { t: 'Sleep when I end a game', d: 'Counts down 2 minutes after a game closes, then sleeps unless you press a button', type: 'toggle', get: () => P.sleepAfterGame, set: (v) => { P.sleepAfterGame = v; saveP(); } },
        { t: 'Play time reminder', d: 'A heads-up when one session runs long', type: 'choice', val: () => (P.playLimit ? P.playLimit / 60 + ' h' : 'Off'), set: () => { const o = [0, 120, 180, 240]; P.playLimit = o[(o.indexOf(P.playLimit) + 1) % 4]; saveP(); } },
        { t: 'Wake and idle sleep', d: 'Wake with controller and Sleep after 30 min live in Quick Tune › Power', type: 'action', act: 'Open', run: () => { closeOv(); S.tw.cat = 4; S.tw.row = 0; openPanel('tune'); } }
      ] },
      { t: 'About', desc: 'JOYRYX ' + (info.version || '0.3.0'), card: 'about', rows: [
        { t: 'Check for updates', d: 'JOYRYX looks for a newer version on GitHub. It asks before downloading anything, then updates itself and reopens.', type: 'action', act: 'Check', hot: true, run: () => { if (window.JXS) JXS.checkUpdate(); } },
        { t: 'Capture screenshots', d: 'Takes a picture of each JOYRYX screen and saves them in Documents › JOYRYX Screenshots, for sharing or a website. Takes about 30 seconds.', type: 'action', act: 'Capture', run: () => { closeOv(); captureScreens(); } },
        { t: 'Welcome tour', d: 'A two-minute walk through everything JOYRYX can do. Skip it any time with ' + GLYPHS[prompts()].x + '.', type: 'action', act: 'Watch', hot: true, run: () => { closeOv(); if (window.JXT) JXT.start(0); } },
        { t: 'Refresh library', d: S.games.length + ' games found · scan again after installing something', type: 'action', act: 'Refresh', run: () => { closeOv(); scan(); } },
        { t: 'Screenshots folder', d: 'Your Captures folder in Pictures', type: 'action', act: 'Open', run: () => R.openFolder('captures') },
        { t: 'Joyryx folder', d: 'Program files, config.json and controller-log.json', type: 'action', act: 'Open', run: () => R.openFolder('app') },
        { t: 'Credits', d: 'Artwork from Steam and SteamGridDB · friends from the Steam Web API', type: 'info' },
        { t: 'Reset Joyryx', d: 'Clears favorites, custom art, controller setup and preferences. Your games are untouched.', type: 'action', act: 'Reset', run: () => confirmBox('Reset Joyryx?', 'This clears favorites, custom artwork, controller setup and preferences on this PC. Your games and Windows settings stay as they are.', 'Reset', () => { localStorage.clear(); location.reload(); }) }
      ] }
    ];
  }
  function renderSettings(o) {
    const secs = settingsSections(), cur = secs[o.sec], info = S.info;
    const total = S.games.reduce((a, g) => a + (g.minutes || 0), 0);
    let card = '';
    if (cur.card === 'account') card = '<div class="card"><span class="av">' + esc((info.user || 'P').slice(0, 2).toUpperCase()) + '</span><div><div style="font-size:22px;font-weight:700">' + esc(info.user || 'Player') + '</div><div style="font-size:14px;color:var(--muted)">Joyryx profile on this PC' + (info.steam ? ' · Steam: ' + esc(info.steam.name) : '') + '</div></div>' +
      '<div class="chipsR"><span class="mini"><b>' + (hours(total) || '0 h') + '</b>played</span><span class="mini"><b>' + S.games.length + '</b>games</span><span class="mini"><b>' + Object.keys(S.found).filter((k) => S.found[k].count).length + '</b>launchers</span></div></div>';
    if (cur.card === 'about') card = '<div class="card aboutCard"><img src="' + BRAND.logo + '" alt="JOYRYX"><div class="aboutMeta"><b>Version ' + esc(info.version || '0.4') + '</b><span>Free and open source · made for controllers</span></div></div>';
    if (cur.card === 'console') {
      const on = !!(S.tw.state && S.tw.state.b1);
      card = '<div class="card" style="border-color:' + (on ? 'var(--accent)' : 'rgba(255,255,255,.08)') + '"><svg width="70" height="56" viewBox="0 0 74 60" fill="none" aria-hidden="true"><rect x="2" y="2" width="70" height="44" rx="5" stroke="' + (on ? 'var(--accent)' : '#A89CA5') + '" stroke-width="3"/><path d="M26 56h22M37 46v10" stroke="' + (on ? 'var(--accent)' : '#A89CA5') + '" stroke-width="3" stroke-linecap="round"/></svg>' +
        '<div><div style="font-size:20px;font-weight:700">Console mode is <span style="color:' + (on ? 'var(--accent)' : '#A89CA5') + '">' + (on ? 'ON' : 'OFF') + '</span></div><div style="font-size:14px;color:var(--muted)">' + (on ? 'Joyryx opens as soon as you sign in to Windows.' : 'Turn on "Start Joyryx when I sign in" to boot straight into Joyryx.') + '</div></div></div>';
    }
    const rows = cur.rows.map((r, i) => {
      let right = '';
      if (r.type === 'toggle') right = '<span class="sw' + (r.get() ? ' on' : '') + '"></span>';
      if (r.type === 'choice') right = '<span class="val">‹ ' + esc(r.val()) + ' ›</span>';
      if (r.type === 'action') right = '<span class="act' + (r.hot ? ' hot' : '') + '">' + esc(r.act) + '</span>';
      return '<button class="trow' + (o.col === 1 && i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(r.t) + '</b><span>' + esc(r.d) + '</span></span>' + right + '</button>';
    }).join('');
    return '<div class="screen"><div class="settings"><div class="snav"><h2>Settings</h2><div class="who">' + esc(info.user || '') + ' · this PC</div>' +
      secs.map((s, i) => '<button data-i="' + i + '" class="' + (i === o.sec ? 'sel' : '') + (i === o.sec && o.col === 0 ? ' on' : '') + '">' + esc(s.t) + '</button>').join('') + '</div>' +
      '<div class="sbody"><h2>' + esc(cur.t) + '</h2><div class="sub">' + esc(cur.desc) + '</div>' + card + '<div class="srows">' + rows + '</div></div></div></div>';
  }
  async function activateSetting(o) {
    const r = settingsSections()[o.sec].rows[o.row];
    if (!r) return;
    sfx('ok');
    if (r.type === 'toggle') { await r.set(!r.get()); if (S.ov === o) renderOverlay(); }
    else if (r.type === 'choice') { await r.set(); if (S.ov === o) renderOverlay(); }
    else if (r.type === 'action') r.run();
  }
  async function quickApply(changes) {
    toast('Saving…');
    const res = await R.tweakApply(changes);
    const ok = Object.keys(changes).every((k) => res && res[k] === 'ok');
    await readTweaks();
    toast(ok ? 'Saved' : 'Couldn\'t change that: ' + JSON.stringify(res).slice(0, 100));
    if (S.ov && S.ov.type === 'settings') renderOverlay();
  }
  async function refreshInfo() { S.info = await R.info(); if (S.ov && S.ov.type === 'settings') renderOverlay(); renderHints(); }

  // ---------- games ----------
  function launch(g, head) {
    S.launching = g.id; openOv({ type: 'launch', id: g.id, head });
    if (g.launcher === 'emu') {
      const played = load('rally.played', {}); played[g.id] = Date.now(); save('rally.played', played); g.lastPlayed = played[g.id];
      R.emuLaunch(Object.assign({}, g, { rally: { profile: gameOpt(g.id).profile, fps: gameOpt(g.id).fps, cap: gameOpt(g.id).cap, volume: gameOpt(g.id).volume } })).then((r) => {
        if (r && r.ok && r.firstRun) confirmBox('PCSX2 is setting up', 'This is PCSX2\'s first start, so it asks a few quick questions. Your PS2 BIOS is already in its list: pick it, keep the other choices, and finish. From then on PS2 games start straight away, full screen.', 'Got it', null, false);
        if (r && r.error) {
          S.launching = null; if (S.ov && S.ov.type === 'launch') closeOv();
          if (r.error === 'nopcsx2' || r.error === 'nops2bios') { if (window.JXRT) JXRT.ps2Setup(g, r.error); else toast('PlayStation 2 games need PCSX2', 6000); }
          else if (r.error === 'noretroarch') { if (window.JXRT && JXRT.getEmu) JXRT.getEmu('retroarch', g); else { toast('RetroArch is needed to play ' + g.systemName + ' games'); openOv({ type: 'raSetup', row: 0 }); } }
          else if (r.error === 'nobios') { confirmBox(g.systemName + ' needs its BIOS file', 'Copy ' + (r.files || []).join(' or ') + ' from your own console into your BIOS folder, then try again. JOYRYX can\'t supply BIOS files.\n\nArcade › BIOS files shows what each system needs.', 'Open BIOS files', () => { if (window.JXP) { JXP.go('arcade'); JXP.openRetro && JXP.openRetro('bios'); } }, false); }
          else toast(r.error, 7000);
        }
      });
      return;
    }
    const opt = gameOpt(g.id);
    R.launch(Object.assign({}, g, { rally: { profile: opt.profile, args: opt.args, fps: opt.fps, cap: opt.cap, volume: opt.volume } }));
  }
  function askInstall(g) {
    if (g.gogId) { confirmBox('Install ' + g.title + '?', 'Joyryx opens this game in GOG Galaxy. Press Install there (controller mouse turns on), and it shows up in Joyryx when it\'s done.', 'Open in GOG Galaxy', () => { R.open('goggalaxy://openGameView/' + g.gogId); setTimeout(() => deskStart(), 1500); }, false); return; }
    const d = dlFor(g);
    if (d) { openOv({ type: 'downloads', row: 0 }); return; }
    confirmBox('Install ' + g.title + '?', 'Joyryx asks Steam to install it. ' + (S.cfg.bigPictureInstall !== false ? 'Steam opens its controller-friendly screen for a moment: press A on Install, and Joyryx comes back as soon as the download starts.' : 'Steam shows its install box: confirm it there.') + '\n\nYou can follow the download in Store › Downloads.', 'Install', () => {
      R.steamInstall(g.appid); toast('Asking Steam to install ' + g.title + '…', 6000);
    }, false);
  }
  // Retro games for systems with an emulator built into JOYRYX play in JOYRYX Retro; others need RetroArch.
  function isBuiltin(g) { const x = S.emuInfo && (S.emuInfo.systems || []).find((y) => y.id === g.system); return !!(x && x.builtin); }
  function tryPlay(g, head) {
    if (g.launcher === 'plugin') { launchPluginGame(g); return; }
    if (g.notInstalled) { askInstall(g); return; }
    if (S.running && S.running.id === g.id) { if (g.launcher === 'emu') { R.win('toGame'); return; } R.launch(g); toast('Switching back to ' + g.title); return; }
    if (S.running) {
      const r = byId(S.running.id);
      confirmBox('Switch to ' + g.title + '?', r.title + ' is still running. Joyryx will close it, then start ' + g.title + ' through ' + LAUNCHERS[g.launcher].t + '.', 'End and switch', () => { S.pending = { id: g.id, head }; R.end(r.id); toast('Closing ' + r.title + '…'); });
      return;
    }
    launch(g, head);
  }
  function askEnd() {
    if (!S.running) { toast('No game is running'); return; }
    const r = byId(S.running.id);
    confirmBox('End ' + r.title + '?', 'Joyryx asks the game to close, the same as closing its window, and only force-closes it if it is still open after 8 seconds. Save first if the game has no autosave.', 'End game', () => { S.ending = true; R.end(r.id); toast('Closing ' + r.title + '…'); });
  }

  R.onGameState((s) => {
    const g = byId(s.id);
    if (!g) return;
    if (s.state === 'running') {
      S.launching = null; S.running = { id: g.id, start: Date.now() }; S.limitWarned = false;
      if (S.ov && S.ov.type === 'launch') closeOv();
      toast(g.launcher === 'emu' ? g.title + ' · pause with Home, or hold Select + Start' : g.title + ' is running · press ' + (comboLabel() || 'Guide') + ' to bring up Joyryx');
      syncHud();
    } else if (s.state === 'ended') {
      const played = S.running && S.running.id === g.id ? clock(Date.now() - S.running.start) : null;
      const mins = S.running && S.running.id === g.id ? (Date.now() - S.running.start) / 60000 : 0;
      S.running = null; syncHud(); S.lastGame = g.id;
      if (mins >= 1) logSession(g.id, mins);
      if (mins > 0 && mins < 2 && !S.ending) setTimeout(() => toast(g.title + ' closed quickly. If it crashed, Game Doctor can help: Control Center › Game Doctor.', 7000), 2500);
      S.ending = false;
      toast('Closed ' + g.title + (played ? ' · played ' + played : ''));
      if (S.pending) { const p = byId(S.pending.id), head = S.pending.head; S.pending = null; if (p) setTimeout(() => launch(p, head), 800); }
      else if (S.afterGame === 'shutdown') { S.afterGame = null; setTimeout(() => powerAsk('shutdown', 'Shut down'), 1200); }
      else if (S.afterGame === 'sleep' || P.sleepAfterGame || gameOpt(g.id).sleep) { S.afterGame = null; setTimeout(sleepCountdown, 1200); }
      else if (g.launcher === 'emu' && svcConnected('ra') && P.raRecap !== false && mins >= 0.5 && window.JXS) setTimeout(() => JXS.raRecap(g, mins, () => { if (!S.ov && !S.running) askNoteAfter(g, mins); }), 1500);
      else setTimeout(() => { if (!S.ov && !S.running) askNoteAfter(g, mins); }, 1600);
    } else if (s.state === 'timeout') {
      S.launching = null;
      if (S.ov && S.ov.type === 'launch') closeOv();
      toast(g.title + " didn't seem to start. If it did open, Joyryx just couldn't see its process.");
    } else if (s.state === 'error') {
      S.launching = null; if (S.ov && S.ov.type === 'launch') closeOv();
      toast("Couldn't start " + g.title + ': ' + (s.message || 'unknown error'));
    }
    renderAll();
  });

  // ---------- input dispatcher ----------
  let lastGuide = 0;
  function press(k) {
    S.lastInput = Date.now();
    if (k === 'guide') { if (Date.now() - lastGuide < 350) return; lastGuide = Date.now(); }
    const ov = S.ov;
    if (ov && ov.type === 'setup') return;
    if (ov && !(ov.type === 'detail' && (S.panel || S.sheet))) {
      if ((k === 'guide' || k === 'view') && !['wheel', 'intro', 'rest', 'input', 'countdown', 'browser', 'keyfound', 'learn'].includes(ov.type) && !(OVERLAYS[ov.type] && OVERLAYS[ov.type].noGuide)) { openWheel(false); return; }
      const h = OVERLAYS[ov.type]; if (h && h.press) h.press(k);
      return;
    }
    if (k === 'guide' || k === 'view') { openWheel(false); return; }
    if (S.sheet) {
      const rows = custRows();
      if (k === 'up' || k === 'down') { S.cu.row = wrap(S.cu.row, k === 'up' ? -1 : 1, rows.length); S.cu.col = Math.min(S.cu.col, rows[S.cu.row].opts.length - 1); sfx('move'); renderSheet(); }
      if (k === 'left' || k === 'right') { S.cu.col = clamp(S.cu.col + (k === 'left' ? -1 : 1), 0, rows[S.cu.row].opts.length - 1); sfx('move'); renderSheet(); }
      if (k === 'a') { sfx('ok'); rows[S.cu.row].opts[S.cu.col].run(); }
      if (k === 'b') { S.sheet = false; S.custId = null; S.bgPrev = null; bgKey = ''; renderHero(); renderSheet(); renderHints(); sfx('back'); if (S.custBack) { const b = S.custBack; S.custBack = null; b(); } else if (!S.ov) backToGameIfDone(); }
      return;
    }
    if (S.panel === 'tune') {
      const n = tuneRows().length;
      if (k === 'up' || k === 'down') { S.tw.row = wrap(S.tw.row, k === 'up' ? -1 : 1, n); sfx('move'); renderPanel(); }
      if (k === 'left' || k === 'lb') { S.tw.cat = (S.tw.cat + TUNE_CATS.length - 1) % TUNE_CATS.length; S.tw.row = 0; sfx('move'); renderPanel(); }
      if (k === 'right' || k === 'rb') { S.tw.cat = (S.tw.cat + 1) % TUNE_CATS.length; S.tw.row = 0; sfx('move'); renderPanel(); }
      if (k === 'a') tuneToggle();
      if (k === 'y') tuneApply();
      if (k === 'boost') quickBoost();
      if (k === 'x' && S.running) askEnd();
      if (k === 'b' || k === 'menu') closePanel();
      return;
    }
    if (S.panel === 'friends') {
      const L = S.fr.list || [], f = L[S.fr.row];
      if (k === 'up' || k === 'down') { S.fr.row = wrap(S.fr.row, k === 'up' ? -1 : 1, L.length); sfx('move'); renderPanel(); }
      if (k === 'key') openKeyAdd('steam', () => openPanel('friends'));
      if (k === 'retry') loadFriends(true);
      if (k === 'a' && f) friendJoin(f);
      if ((k === 'x' || k === 'y') && f) { R.open('steam://friends/message/' + f.id); toast(k === 'x' ? 'Opening a chat with ' + f.name + ' so you can send an invite' : 'Opening a chat with ' + f.name); }
      if (k === 'b') closePanel();
      if (k === 'menu') openPanel('tune');
      return;
    }
    if (k === 'menu') { openPanel('tune'); return; }
    // Top-level pages: LB/RB switch pages from Home (not inside the library, which uses LB/RB for launchers)
    if (window.JXP) {
      if (S.tab !== 'home') { JXP.press(k); return; }
      if (S.view !== 'lib' && (k === 'lb' || k === 'rb')) { JXP.step(k === 'lb' ? -1 : 1); return; }
    }
    const g = sel();
    if (k === 'x') { askEnd(); return; }
    if (S.view === 'lib') {
      const n = list().length, f0 = Math.min(S.f, n - 1), C = 7, tab = S.tabs[S.L];
      if (tab === 'emu' && (S.hdr.on || !n) && !['lb', 'rb', 'b'].includes(k)) {
        if (k === 'left' || k === 'right') { S.hdr.i = clamp(S.hdr.i + (k === 'left' ? -1 : 1), 0, emuBarItems().length - 1); sfx('move'); renderFocus(); }
        if (k === 'down' && n) { S.hdr.on = false; sfx('move'); renderFocus(); }
        if (k === 'a') emuBarAct(S.hdr.i);
        return;
      }
      if (tab === 'emu' && k === 'up' && f0 < C) { S.hdr.on = true; sfx('move'); renderFocus(); return; }
      if (k === 'left' || k === 'right') { S.f = clamp(f0 + (k === 'left' ? -1 : 1), 0, n - 1); sfx('move'); renderFocus(); return; }
      if (k === 'up') { if (f0 - C >= 0) S.f = f0 - C; else { const lastRow = Math.floor((n - 1) / C); S.f = Math.min(n - 1, lastRow * C + (f0 % C)); } if (S.f !== f0) { sfx('move'); renderFocus(); } return; }
      if (k === 'down') { const t = Math.min(n - 1, f0 + C); if (Math.floor(t / C) > Math.floor(f0 / C)) S.f = t; else S.f = f0 % C; if (S.f !== f0) { sfx('move'); renderFocus(); } return; }
      if (k === 'lb' || k === 'rb') { S.L = (S.L + (k === 'lb' ? S.tabs.length - 1 : 1)) % S.tabs.length; S.f = 0; S.sys = 0; S.hdr = { on: S.tabs[S.L] === 'emu' && !list().length, i: 0 }; sfx('move'); renderAll(); return; }
      if (k === 'b') { S.view = 'home'; sfx('back'); renderAll(); return; }
    } else {
      if (k === 'up' || k === 'down') {
        const dir = k === 'up' ? -1 : 1; let r = S.hr;
        // round the dashboard's rows: past the bottom comes back to the top, and the other way
        for (let n = 0; n < 5; n++) { r += dir; if (r > 2) r = -2; if (r < -2) r = 2; if (!homeRowHidden(r)) break; }
        if (r !== S.hr && !homeRowHidden(r)) { S.hr = r; sfx('move'); renderFocus(); renderHints(); }
        return;
      }
      if (S.hr === -1) {
        if (k === 'left' || k === 'right') { const h = clamp((S.hh || 0) + (k === 'left' ? -1 : 1), 0, heroItems().length - 1); if (h !== S.hh) { S.hh = h; sfx('move'); renderFocus(); } return; }
        if (k === 'a') { heroAct(S.hh || 0); return; }
        if (k === 'b') { S.hr = 0; sfx('move'); renderFocus(); renderHints(); return; }
        if (k === 'lb' || k === 'rb') return;
      }
      if (S.hr === -2) { if (k === 'left' || k === 'right') { S.qi = clamp((S.qi || 0) + (k === 'left' ? -1 : 1), 0, QBAR.length - 1); sfx('move'); renderQbar(); } if (k === 'a') qbarAct(S.qi || 0); if (k === 'b') { S.hr = 0; sfx('move'); renderFocus(); renderHints(); } return; }
      if (k === 'left' || k === 'right') { S.hc[S.hr] = clamp(S.hc[S.hr] + (k === 'left' ? -1 : 1), 0, Math.max(0, rowLen(S.hr) - 1)); sfx('move'); renderFocus(); return; }
      if (k === 'lb' || k === 'rb' || k === 'b') return;
      if (S.hr === 1) { if (k === 'a') doAction(DOCK[S.hc[1]][0]); return; }
      if (S.hr === 2) { if (k === 'a') openLauncher(lnList()[S.hc[2]]); return; }
    }
    if (k === 'y' && g) { S.fav[g.id] = !S.fav[g.id]; save('rally.fav', S.fav); toast(S.fav[g.id] ? 'Added ' + g.title + ' to favorites' : 'Removed ' + g.title + ' from favorites'); renderShelf(); return; }
    if (k === 'a' && g) openDetail(g);
  }

  R.onPadHome && R.onPadHome((h) => { S.padHome = !!h; if (h) ACTIONS.forEach((k) => (prev[k] = true)); });
  R.onGuide((d) => {
    if (Date.now() - lastGuide < 400) return;
    lastGuide = Date.now();
    if (d && d.combo) comboWas = true;
    if (S.br.open) { if (S.ov && S.ov.type === 'browser') closeBrowser(); else { R.browserClose(); S.br = { open: false }; closeOv(); } return; }
    if (S.ov && S.ov.type === 'wheel') { closeWheel(); return; }
    if (S.ov && (S.ov.type === 'intro')) { endIntro(); return; }
    if (S.ov && (S.ov.type === 'rest' || S.ov.type === 'setup' || S.ov.type === 'input' || (OVERLAYS[S.ov.type] && OVERLAYS[S.ov.type].noGuide))) return;
    lastGuide = Date.now();
    openWheel(d && d.fromAway);
  });
  R.onGuideStatus((ok) => { S.info.guide = ok; renderHints(); });
  R.onFocus((f) => { S.focused = f; });

  // ---------- controller ----------
  const ACTIONS = ['up', 'down', 'left', 'right', 'a', 'b', 'x', 'y', 'lb', 'rb', 'view', 'menu'];
  const STEP_TEXT = { up: 'Move UP (D-pad up)', down: 'Move DOWN (D-pad down)', left: 'Move LEFT (D-pad left)', right: 'Move RIGHT (D-pad right)',
    a: 'SELECT / PLAY (bottom face button)', b: 'BACK (right face button)', x: 'END GAME (left face button)', y: 'FAVORITE / APPLY (top face button)',
    lb: 'LEFT BUMPER', rb: 'RIGHT BUMPER', view: 'GUIDE WHEEL (View, Share or Select button)', menu: 'MENU (Start, Options or + button)' };
  const prev = {}, rep = {};
  let padMaps = load('rally.padmap', {});
  let setup = null;

  function padKind(id) {
    if (/057e|nintendo|pro controller/i.test(id)) return 2;
    if (/054c|dualsense|dualshock|playstation/i.test(id) || (/wireless controller/i.test(id) && !/xbox|xinput|045e/i.test(id))) return 1;
    return 0;
  }
  function snapshot(gp) { return { b: gp.buttons.map((x) => !!(x.pressed || x.value > 0.5)), ax: gp.axes.slice() }; }
  function bound(gp, bd) {
    if (!bd) return false;
    if (bd.t === 'b') { const x = gp.buttons[bd.i]; return !!(x && (x.pressed || x.value > 0.5)); }
    if (bd.t === 'axis') return bd.dir > 0 ? (gp.axes[bd.i] || 0) > 0.5 : (gp.axes[bd.i] || 0) < -0.5;
    if (bd.t === 'hat') return Math.abs((gp.axes[bd.i] === undefined ? 9 : gp.axes[bd.i]) - bd.v) < 0.12;
    return false;
  }
  // 8BitDo controllers in DirectInput mode (like the Ultimate 2): - and + are buttons 10 and 11 (counting from 0)
  const is8bd = (id) => /2dc8|8bitdo/i.test(id || '');
  const EBD = { menu: 11, view: 10 };
  function menuKey() { const gp = activePad(); return gp && (is8bd(gp.id) || padKind(gp.id) === 2) ? '+' : 'Menu'; }
  function viewKey() { const gp = activePad(); return gp && (is8bd(gp.id) || padKind(gp.id) === 2) ? '−' : 'View'; }
  function readActions(gp, noStick) {
    const on = {}, m = padMaps[gp.id];
    if (m) {
      ACTIONS.forEach((k) => { if (bound(gp, m[k])) on[k] = true; });
      if (is8bd(gp.id) && gp.mapping !== 'standard') ['menu', 'view'].forEach((k) => { if (!m[k]) { const b = gp.buttons[EBD[k]]; if (b && b.pressed) on[k] = true; } });
    }
    else {
      const std = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 8: 'view', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
      Object.keys(std).forEach((i) => { const b = gp.buttons[i]; if (b && (b.pressed || b.value > 0.5)) on[std[i]] = true; });
      if (is8bd(gp.id) && gp.mapping !== 'standard') { ['menu', 'view'].forEach((k) => { const b = gp.buttons[EBD[k]]; on[k] = !!(b && b.pressed); }); if (!on.menu) delete on.menu; if (!on.view) delete on.view; }
      if (gp.mapping !== 'standard' && gp.axes.length > 9 && Math.abs(gp.axes[9]) <= 1.05) {
        const h = gp.axes[9], near = (vals) => vals.some((v) => Math.abs(h - v) < 0.1);
        if (near([-1, -0.714, 1])) on.up = true;
        if (near([-0.714, -0.429, -0.143])) on.right = true;
        if (near([-0.143, 0.143, 0.429])) on.down = true;
        if (near([0.429, 0.714, 1])) on.left = true;
      }
    }
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (noStick) return on;
    if (ax < -0.6) on.left = true; if (ax > 0.6) on.right = true; if (ay < -0.6) on.up = true; if (ay > 0.6) on.down = true;
    return on;
  }
  // Learn one button for Menu: wait for every button to be let go, then take the next one pressed
  let learn = null;
  function learnMenu() { const gp = activePad(); if (!gp) { toast('Connect a controller first'); return; } learn = { id: gp.id, free: false, until: performance.now() + 10000 }; openOv({ type: 'learn' }); }
  function learnStep(gp) {
    const p = rawPressed(gp).filter((i) => !(gp.mapping !== 'standard' && i >= gp.buttons.length));
    if (performance.now() > learn.until) { learn = null; closeOv(); toast('Menu button not changed'); return; }
    if (!learn.free) { if (!p.length) learn.free = true; return; }
    if (p.length !== 1) return;
    const i = p[0], m = padMaps[gp.id] || (padMaps[gp.id] = {});
    Object.keys(m).forEach((k) => { if (k !== 'menu' && m[k] && m[k].t === 'b' && m[k].i === i) delete m[k]; });
    m.menu = { t: 'b', i }; save('rally.padmap', padMaps); R.diag({ event: 'menuButton', id: gp.id, button: i, map: m });
    learn = null; ACTIONS.concat(['guide']).forEach((k) => (prev[k] = true));
    closeOv(); sfx('ok'); toast('Menu button set. Press it on a game page for Banner & logo.');
  }
  function startSetup(gp) {
    setup = { step: 0, rest: null, waitRelease: true, map: {}, id: gp ? gp.id : null };
    openOv({ type: 'setup' });
  }
  function setupDetect(gp) {
    const cur = snapshot(gp);
    if (setup.id !== gp.id) { setup.id = gp.id; setup.rest = null; }
    if (!setup.rest) { if (cur.b.every((v) => !v)) setup.rest = cur; return; }
    const rest = setup.rest;
    const moved = (i) => i > 1 && Math.abs(cur.ax[i] - rest.ax[i]) > (Math.abs(rest.ax[i]) > 1.05 ? 0.15 : 0.6);
    const active = cur.b.some((v) => v) || cur.ax.some((v, i) => moved(i));
    if (setup.waitRelease) { if (!active) setup.waitRelease = false; return; }
    let bd = null;
    const bi = cur.b.findIndex((v) => v);
    if (bi >= 0) bd = { t: 'b', i: bi };
    else {
      const ai = cur.ax.findIndex((v, i) => moved(i));
      if (ai >= 0) {
        const v = cur.ax[ai], r = rest.ax[ai];
        const isHat = Math.abs(r) > 1.05 || (Math.abs(Math.abs(v) - 1) > 0.05 && Math.abs(v) > 0.05);
        bd = isHat ? { t: 'hat', i: ai, v: v } : { t: 'axis', i: ai, dir: v > r ? 1 : -1 };
      }
    }
    if (!bd) return;
    setup.map[ACTIONS[setup.step]] = bd;
    setup.step++; setup.waitRelease = true; sfx('tick');
    if (setup.step >= ACTIONS.length) finishSetup(gp); else renderOverlay();
  }
  function finishSetup(gp) {
    padMaps[setup.id] = setup.map; save('rally.padmap', padMaps);
    R.diag({ event: 'setup-done', id: gp.id, mapping: gp.mapping, map: setup.map });
    setup = null; ACTIONS.forEach((k) => (prev[k] = true));
    closeOv(); toast('Controller set up. Every button now does what the bar at the bottom says.');
  }
  function skipStep() {
    if (!setup) return;
    setup.step++; setup.waitRelease = true;
    if (setup.step >= ACTIONS.length) { const gp = activePad(); if (gp) finishSetup(gp); else { setup = null; closeOv(); } }
    else renderOverlay();
  }
  function flash(k) { hitKey = k; renderHints(); clearTimeout(hitT); hitT = setTimeout(() => { hitKey = null; renderHints(); }, 160); }
  function activePad() {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return null; }
    const l = Array.prototype.slice.call(pads || []).filter((p) => p && p.connected);
    return l.find((p) => p.mapping === 'standard') || l[0] || null;
  }
  // Where the right stick and triggers are. Standard controllers use axes 2 and 3. Others (for example 8BitDo
  // controllers in some modes) put the triggers on axes that rest at -1, and the right stick elsewhere, so
  // Joyryx looks at how each axis sits at rest: about 0 for a stick, -1 for a trigger, above 1 for a D-pad hat.
  const restByPad = {};
  function stickRest(gp) { if (!restByPad[gp.id]) restByPad[gp.id] = gp.axes.slice(); return restByPad[gp.id]; }
  const stickCache = {};
  function sticks(gp) {
    if (stickCache[gp.id]) return stickCache[gp.id];
    if (gp.mapping === 'standard') return (stickCache[gp.id] = { rx: 2, ry: 3, lt: null, rt: null });
    const rest = stickRest(gp), n = gp.axes.length;
    const isStick = (i) => i > 1 && i < n && Math.abs(rest[i]) < 0.3;
    const pair = [[2, 5], [3, 4], [2, 3], [3, 5], [4, 5]].find(([a, b]) => isStick(a) && isStick(b)) || [2, 3];
    const trig = []; for (let i = 2; i < n; i++) if (rest[i] < -0.9 && rest[i] > -1.05) trig.push(i);
    const res = { rx: pair[0], ry: pair[1], lt: trig[0] == null ? null : trig[0], rt: trig[1] == null ? null : trig[1] };
    R.diag({ event: 'sticks', id: gp.id, rest: rest.map((v) => +v.toFixed(3)), chosen: res });
    return (stickCache[gp.id] = res);
  }
  // ----- Joyryx button: a button or combo that brings Joyryx up during a game (for controllers without an Xbox Guide button) -----
  function rawPressed(gp) { const out = []; gp.buttons.forEach((b, i) => { if (b && (b.pressed || b.value > 0.5)) out.push(i); }); return out; }
  function btnName(gp, i) {
    const m = gp && padMaps[gp.id], names = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', view: 'View', menu: 'Menu' };
    if (m) { const k = Object.keys(m).find((key) => m[key] && m[key].t === 'b' && m[key].i === i && names[key]); if (k) return names[k]; }
    if (gp && gp.mapping === 'standard') return ({ 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 8: 'View', 9: 'Menu', 10: 'L3', 11: 'R3', 16: 'Home' })[i] || 'Button ' + (i + 1);
    return 'Button ' + (i + 1);
  }
  // ----- Opening the overlay: Home + the bottom face button, on every controller -----
  // PlayStation: PS + ✕. Xbox: Xbox button + A. Nintendo layout: Home + B. It's always the button at the bottom.
  function homeChromeDown(gp) { const b = gp && gp.buttons[16]; return !!(b && (b.pressed || b.value > 0.5)); }
  function homeDown(gp) { return homeChromeDown(gp) || !!S.padHome; }
  function kindNow() { return P.prompts === 'auto' ? (S.autoPrompts || 0) : P.prompts; }
  function overlayCombo(kind) { kind = kind == null ? kindNow() : kind; return [['Xbox', 'A'], ['PS', '✕'], ['Home', 'B']][kind] || ['Home', 'A']; }
  function overlayComboText(kind) { const c = overlayCombo(kind); return (c[0] === 'Xbox' ? 'Xbox button' : c[0] === 'PS' ? 'PS button' : 'Home') + ' + ' + c[1]; }
  // So the buttons also work while a game is in front, JOYRYX tells Windows' controller reader which buttons they are.
  function ensureAutoCombo(gp) {
    const c = S.cfg.overlayCombo;
    if (c && !c.auto) return; // the person picked their own
    if (gp.mapping !== 'standard') return;
    const kind = padKind(gp.id);
    if (c && c.auto && c.pad === gp.id) return;
    const joy = kind === 1 ? [12, 1] : kind === 2 ? [12, 0] : []; // Xbox controllers are read directly (Xbox button + A)
    R.setSettings({ overlayCombo: { auto: true, chrome: [16, 0], joy, label: overlayComboText(kind), pad: gp.id } }).then((cfg) => { S.cfg = cfg; }).catch(() => {});
  }
  // The first time Home + bottom is pressed while JOYRYX is in front, check which numbers Windows uses for them.
  function calibrateCombo(gp) {
    const c = S.cfg.overlayCombo;
    if (!c || !c.auto || c.calibrated || S.padHome) return;
    R.comboHeld().then((joy) => {
      if (joy && joy.length === 2) R.setSettings({ overlayCombo: Object.assign({}, c, { joy, calibrated: true }) }).then((cfg) => { S.cfg = cfg; });
    }).catch(() => {});
  }
  function comboLabel() { const c = S.cfg.overlayCombo; if (!c || !c.chrome || !c.chrome.length) return null; return c.label || c.chrome.map((i) => btnName(activePad(), i)).join(' + '); }
  let comboWas = false, cap = null;
  function comboCheck(gp, pressedNow) {
    const c = S.cfg.overlayCombo;
    if (!c || !c.chrome || !c.chrome.length || c.auto) return false;
    const held = c.chrome.every((i) => pressedNow.includes(i)), fire = held && !comboWas;
    comboWas = held;
    return fire;
  }
  function captureStep(gp) {
    const now = performance.now(), p = rawPressed(gp), key = p.join(',');
    if (!cap) cap = { key: '', since: now, done: false };
    if (cap.done) { if (!p.length) cap = null; return; }
    if (key !== cap.key) {
      // a quick tap of B (alone) cancels
      const m = padMaps[gp.id], bIdx = m && m.b && m.b.t === 'b' ? m.b.i : 1;
      if (!p.length && cap.key === String(bIdx) && now - cap.since < 600) { cap = null; closeOv(); toast('Joyryx button not changed'); return; }
      cap.key = key; cap.since = now;
      if (S.ov && S.ov.type === 'combo') { S.ov.live = p.map((i) => btnName(gp, i)).join(' + '); S.ov.pct = 0; renderOverlay(); }
      return;
    }
    if (!p.length) return;
    const pct = Math.min(100, Math.round((now - cap.since) / 1500 * 100));
    if (S.ov && S.ov.type === 'combo' && pct - (S.ov.pct || 0) >= 10) { S.ov.pct = pct; renderOverlay(); }
    if (pct >= 100) {
      cap.done = true;
      const label = p.map((i) => btnName(gp, i)).join(' + ');
      R.comboHeld().then(async (joyIdx) => {
        S.cfg = await R.setSettings({ overlayCombo: { chrome: p, joy: joyIdx, label, pad: gp.id } });
        comboWas = true; ACTIONS.concat(['guide']).forEach((k) => (prev[k] = true));
        P.comboAsked = true; saveP();
        closeOv(); sfx('ok');
        toast(joyIdx.length ? 'Joyryx button set: ' + label + '. Press it during a game to bring Joyryx up.' : 'Joyryx button set: ' + label + '. Windows didn\'t report it, so it only works while Joyryx is in front.', 8000);
      });
    }
  }
  function maybeAskCombo(gp) {
    if (P.comboAsked || S.cfg.overlayCombo || gp.mapping === 'standard') return;
    if (S.ov) return;
    P.comboAsked = true; saveP();
    openOv({ type: 'combo', first: true });
  }

  function poll() {
    requestAnimationFrame(poll);
    const gp = activePad();
    if (!gp) { if (S.padName) { S.padName = null; $('padIcon').classList.remove('ok'); toast('Controller disconnected'); renderHints(); } return; }
    if (S.padName !== gp.id) {
      S.padName = gp.id; S.autoPrompts = padKind(gp.id);
      $('padIcon').classList.add('ok'); $('padIcon').title = gp.id;
      let all = [];
      try { all = Array.prototype.slice.call(navigator.getGamepads()).filter((p) => p && p.connected).map((p) => ({ id: p.id, mapping: p.mapping, buttons: p.buttons.length, axes: p.axes.length, axesAtRest: p.axes.map((v) => +v.toFixed(3)) })); } catch (e) {}
      R.diag({ event: 'connected', using: gp.id, pads: all, map: padMaps[gp.id] || null });
      ensureAutoCombo(gp);
      renderAll();
      if (!padMaps[gp.id] && !(S.ov && S.ov.type === 'intro')) { toast('Controller connected · quick setup'); startSetup(gp); return; }
      toast(['Xbox', 'PlayStation', 'Nintendo'][S.autoPrompts] + ' controller connected');
    }
    if (S.ov && S.ov.type === 'combo' && !setup) { captureStep(gp); return; }
    if (S.ov && S.ov.type === 'learn' && learn) { learnStep(gp); return; }
    if (S.ov && S.ov.type === 'browser' && !setup) {
      // Joyryx's browser: send the controller to it (Xbox controllers are also read directly by Joyryx's helper)
      const on = readActions(gp, !S.br.kb), BITS = { up: 1, down: 2, left: 4, right: 8, menu: 0x10, view: 0x20, lb: 0x100, rb: 0x200, a: 0x1000, b: 0x2000, x: 0x4000, y: 0x8000 };
      let bits = 0; Object.keys(BITS).forEach((k) => { if (on[k]) bits |= BITS[k]; });
      if (homeChromeDown(gp)) { bits |= 0x400; if (on.a && !prev.a) { prev.a = true; press('guide'); calibrateCombo(gp); } }
      const ax = (i) => (i == null ? 0 : Math.round(((gp.axes[i] || 0) - (stickRest(gp)[i] || 0)) * 32)), st = sticks(gp);
      const trig = (i) => (i == null ? 0 : Math.round(Math.max(0, Math.min(1, ((gp.axes[i] || 0) + 1) / 2)) * 255));
      R.browserFeed({ buttons: S.br.kb ? 0 : bits, lx: ax(0), ly: -ax(1), rx: ax(st.rx), ry: -ax(st.ry), lt: trig(st.lt), rt: trig(st.rt) });
      if (S.br.src === 'xinput' || !S.br.kb) { ACTIONS.concat(['guide']).forEach((k) => (prev[k] = !!on[k])); return; }
      const now = performance.now();
      ACTIONS.forEach((k) => { const was = !!prev[k], is = !!on[k]; if (is && !was) { press(k); rep[k] = now + 380; } else if (is && was && ['up', 'down', 'left', 'right'].includes(k) && now >= rep[k]) { press(k); rep[k] = now + 110; } prev[k] = is; });
      return;
    }
    if (!document.hasFocus()) { ACTIONS.concat(['guide']).forEach((k) => (prev[k] = true)); comboCheck(gp, rawPressed(gp)); return; }
    if (setup) { setupDetect(gp); return; }
    if (S.ov && S.ov.type === 'intro' && !padMaps[gp.id]) { /* setup starts after the intro */ }
    const on = readActions(gp), now = performance.now();
    if (homeDown(gp)) {
      // Home is held: Home + the bottom button opens or closes the overlay, and nothing else reacts
      if (on.a && !prev.a && homeChromeDown(gp)) { press('guide'); calibrateCombo(gp); }
      ACTIONS.concat(['guide']).forEach((k) => (prev[k] = !!on[k]));
      return;
    }
    if (comboCheck(gp, rawPressed(gp))) {
      // the Joyryx button: open or close the Guide, and don't let its buttons do anything else
      ACTIONS.concat(['guide']).forEach((k) => (prev[k] = !!on[k]));
      if (S.ov && S.ov.type === 'wheel') closeWheel(); else if (!S.ov || !(['setup', 'intro', 'input'].includes(S.ov.type) || (OVERLAYS[S.ov.type] && OVERLAYS[S.ov.type].noGuide))) openWheel(false);
      return;
    }
    if (padMaps[gp.id] && !(S.ov && (S.ov.type === 'intro' || S.ov.type === 'tour'))) maybeAskCombo(gp);
    ACTIONS.concat(['guide']).forEach((k) => {
      const was = !!prev[k], is = !!on[k];
      if (is && !was) { press(k); flash({ view: viewKey(), menu: menuKey(), lb: 'LB/RB', rb: 'LB/RB' }[k] || k); rumble(gp, k); rep[k] = now + 380; }
      else if (is && was && ['up', 'down', 'left', 'right'].includes(k) && now >= rep[k]) { press(k); rep[k] = now + 110; }
      prev[k] = is;
    });
  }
  function rumble(gp, k) {
    if (!P.vib || (k !== 'a' && k !== 'b')) return;
    try { const v = gp.vibrationActuator; if (v && v.playEffect) v.playEffect('dual-rumble', { duration: 40, strongMagnitude: 0, weakMagnitude: k === 'a' ? 0.4 : 0.25 }).catch(() => {}); } catch (e) {}
  }

  // ---------- keyboard ----------
  window.addEventListener('keydown', (e) => {
    if (S.ov && S.ov.type === 'input') {
      if (e.key === 'Enter') { e.preventDefault(); $('saveKey').click(); }
      if (e.key === 'Escape') { e.preventDefault(); $('cancelKey').click(); }
      return;
    }
    if (S.ov && S.ov.type === 'setup') {
      if (e.key === ' ') { e.preventDefault(); skipStep(); }
      if (e.key === 'Escape') { e.preventDefault(); setup = null; closeOv(); toast('Controller setup cancelled'); }
      return;
    }
    // Typing boxes (search, rename, notes…): a real keyboard types into them; arrows still move the on-screen keyboard
    if (S.ov && S.ov.type === 'textin' && kbTarget && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (e.key.length === 1) { e.preventDefault(); kbTarget.type(e.key); return; }
      if (e.key === 'Backspace') { e.preventDefault(); kbTarget.key('Backspace'); return; }
      if (e.key === 'Enter') { e.preventDefault(); kbTarget.key('Enter'); return; }
    }
    if (e.key === 'F11') { e.preventDefault(); R.win('fullscreen'); return; }
    if (e.ctrlKey && e.shiftKey && (e.key === 'M' || e.key === 'm')) { e.preventDefault(); R.win('nextDisplay'); return; }
    if ((e.key === 'c' || e.key === 'C') && !S.ov) { e.preventDefault(); startSetup(activePad()); return; }
    const k = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'a', Escape: 'b', Backspace: 'b', x: 'x', X: 'x', Delete: 'x', f: 'y', F: 'y', y: 'y', Y: 'y',
      q: 'lb', Q: 'lb', e: 'rb', E: 'rb', PageUp: 'lb', PageDown: 'rb', g: 'view', G: 'view', Tab: 'menu', m: 'menu', M: 'menu' }[e.key];
    if (k) { e.preventDefault(); press(k); }
  });
  $('friendsBtn').addEventListener('click', () => { if (!S.ov) openPanel('friends'); });

  // ---------- Add-ons: themes and plugins ----------
  const AD = { list: null, catalog: null, busy: {}, guide: [], pgames: {}, frames: {}, ready: {}, showing: null };
  async function adLoad() { try { AD.list = await R.addonsList(); } catch (e) { AD.list = { themes: [], plugins: [], perms: {} }; } return AD.list; }
  const adFind = (kind, id) => (AD.list ? AD.list[kind].find((x) => x.id === id) : null);

  // --- Themes: colors, font, corners, background and the theme's own CSS
  var themeOn = null;
  function hexA(h, a) { const c = hexRgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function themeCss(t) {
    const c = t.colors || {}, out = [];
    const col = (v) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null);
    const acc = col(c.accent), glow = col(c.glow), bg = col(c.bg);
    const root = []; if (acc) root.push('--accent:' + acc); if (glow) root.push('--glow:' + glow); if (bg) root.push('--bg:' + bg);
    if (bg) root.push('--surface:color-mix(in srgb,' + bg + ' 92%,#ffffff 8%)', '--surface-2:color-mix(in srgb,' + bg + ' 86%,#ffffff 14%)', '--border:color-mix(in srgb,' + bg + ' 74%,#ffffff 26%)');
    if (root.length) out.push(':root{' + root.join(';') + '}');
    if (bg) out.push('html,body{background:' + bg + '}', '.shade-l{background:linear-gradient(90deg,' + hexA(bg, 0.95) + ' 0%,' + hexA(bg, 0.62) + ' 40%,' + hexA(bg, 0.08) + ' 72%)}', '.shade-b{background:linear-gradient(0deg,' + bg + ' 0%,' + hexA(bg, 0.92) + ' 36%,' + hexA(bg, 0) + ' 64%)}');
    if (t.font && /^[\w \-]{2,40}$/.test(t.font)) out.push('body,.display,button{font-family:"' + t.font + '","Segoe UI",system-ui,sans-serif}');
    if (t.radius === 'sharp') out.push('.tile,.dk,.trow,.stCard,.lhc,.idCard,.fmRail,.fmList,.fmPrev,.fmr,.gitem,.guide,.qb,.qbar,.btn,.act,.chip,.dialog,.lt,.eb,.snav button,.sheet,.panel{border-radius:4px!important}');
    return out.join('\n') + '\n' + (t.css || '');
  }
  async function applyTheme(id, opts) {
    opts = opts || {};
    let el = $('themeCss'); if (!el) { el = document.createElement('style'); el.id = 'themeCss'; document.head.appendChild(el); }
    if (!id) {
      el.textContent = ''; themeOn = null;
      if (P.bgFile && P.bgFile.fromTheme) P.bgFile = null;
      if (P.bgDyn && P.bgDynFromTheme) { P.bgDyn = null; P.bgDynFromTheme = false; }
    } else {
      const t = opts.data || await R.addonsTheme(id);
      if (!t) { if (!opts.quiet) toast('That theme couldn\'t be loaded'); return false; }
      el.textContent = themeCss(t); themeOn = t;
      if (t.bg && opts.withBg !== false && P.themeBg !== false) {
        if (t.bg.file) { P.bgFile = Object.assign({ fromTheme: true }, t.bg.file); P.bgDyn = null; }
        else if (t.bg.dyn) { if (!P.bgFile || P.bgFile.fromTheme) P.bgFile = null; P.bgDyn = t.bg.dyn; P.bgDynFromTheme = true; }
      }
    }
    if (!opts.preview) { P.theme = id || null; if (!opts.quiet) P.accentOverTheme = false; saveP(); }
    applyLook();
    bgKey = ''; renderHero(); renderQbar();
    plSendAll('theme', themeInfo());
    return true;
  }
  function themeInfo() { const cs = getComputedStyle(document.documentElement); return { accent: cs.getPropertyValue('--accent').trim(), glow: cs.getPropertyValue('--glow').trim(), bg: (themeOn && themeOn.colors && themeOn.colors.bg) || '#100B10' }; }

  // --- Plugins: each runs in its own sandboxed frame, and talks to Joyryx only through messages
  const pluginOn = (id) => !!(P.plugins || {})[id];
  const grants = (id) => ((P.pluginGrants || {})[id] || []);
  function plStart(p) {
    if (AD.frames[p.id] || p.error) return;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.className = 'plFrame'; f.title = p.name;
    f.src = 'rally-plugin://' + p.id + '/' + (p.manifest.main || 'index.html');
    $('plugins').appendChild(f);
    AD.frames[p.id] = f;
  }
  function plStop(id) {
    const f = AD.frames[id]; if (f) f.remove();
    delete AD.frames[id]; delete AD.ready[id]; delete AD.pgames[id];
    AD.guide = AD.guide.filter((g) => g.plugin !== id);
    if (AD.showing === id) plHide();
    mergePluginGames();
  }
  function plStartAll() { if (!AD.list) return; AD.list.plugins.forEach((p) => { if (pluginOn(p.id) && !p.error) plStart(p); }); }
  function plSend(id, event, data) { const f = AD.frames[id]; if (f && f.contentWindow) f.contentWindow.postMessage({ rally: 1, event, data }, '*'); }
  function plSendAll(event, data) { Object.keys(AD.frames).forEach((id) => plSend(id, event, data)); }
  function plShow(id) {
    const f = AD.frames[id]; if (!f) return;
    Object.values(AD.frames).forEach((x) => x.classList.remove('show'));
    f.classList.add('show'); AD.showing = id;
    if (!S.ov || S.ov.type !== 'plugin' || S.ov.id !== id) openOv({ type: 'plugin', id });
    try { window.focus(); } catch (e) {}
    plSend(id, 'page', { visible: true });
  }
  function plHide() {
    const id = AD.showing; AD.showing = null;
    Object.values(AD.frames).forEach((x) => x.classList.remove('show'));
    if (id) plSend(id, 'page', { visible: false });
  }
  const SAFE_URI = /^(steam|com\.epicgames\.launcher|goggalaxy|uplay|origin2|battlenet|xbox|ms-xbl-[a-z0-9]+|discord|retroarch|spotify|minecraft|roblox|itchio|heroic|playnite):/i;
  function mergePluginGames() {
    S.games = S.games.filter((g) => g.launcher !== 'plugin').concat(Object.entries(AD.pgames).flatMap(([pid, list]) => list));
    buildTabs(); shelfKey = ''; renderAll();
  }
  window.addEventListener('message', (e) => {
    const id = Object.keys(AD.frames).find((k) => AD.frames[k].contentWindow === e.source);
    if (!id) return;
    const d = e.data; if (!d || d.rally !== 1 || typeof d.method !== 'string') return;
    const p = adFind('plugins', id), have = grants(id), a = d.args || {};
    const reply = (result, error) => { const f = AD.frames[id]; if (f && f.contentWindow) f.contentWindow.postMessage({ rally: 1, reply: d.id, result, error }, '*'); };
    const need = (perm) => { if (have.includes(perm)) return true; reply(null, 'This plugin doesn\'t have the "' + perm + '" permission'); return false; };
    try {
      switch (d.method) {
        case 'ready': AD.ready[id] = true; reply(true); plSend(id, 'theme', themeInfo()); break;
        case 'hello': reply({ version: 1, plugin: { id, name: p && p.name, version: p && p.version, permissions: have }, theme: themeInfo() }); break;
        case 'toast': toast(((p && p.name) || id) + ': ' + String(a.text || '').slice(0, 160)); reply(true); break;
        case 'guide.add':
          if (!need('ui')) return;
          if (!/^[\w-]{1,40}$/.test(String(a.id || ''))) { reply(null, 'guide item needs an id'); return; }
          AD.guide = AD.guide.filter((g) => !(g.plugin === id && g.id === a.id)).concat([{ plugin: id, id: String(a.id), t: String(a.title || p.name).slice(0, 40), d: String(a.desc || '').slice(0, 90) }]).slice(0, 40);
          reply(true); break;
        case 'guide.remove': AD.guide = AD.guide.filter((g) => !(g.plugin === id && g.id === a.id)); reply(true); break;
        case 'page.show': if (!need('ui')) return; if (isGuest() && !GUEST_OK.includes('plugins')) { reply(null, 'guest mode'); return; } plShow(id); reply(true); break;
        case 'page.close': if (AD.showing === id) { plHide(); if (S.ov && S.ov.type === 'plugin') closeOv(); } reply(true); break;
        case 'games.list':
          if (!need('games:read')) return;
          reply(S.games.concat(S.emu).filter((g) => g.launcher !== 'plugin' || g.pluginId === id).map((g) => ({ id: g.id, title: g.title, launcher: g.launcher, minutes: g.minutes || 0, lastPlayed: g.lastPlayed || 0, installed: !g.notInstalled, cover: (artOf(g) || {}).cover || '' })));
          break;
        case 'games.launch': {
          if (!need('games:launch')) return;
          const g = byId(String(a.id)); if (!g) { reply(null, 'no such game'); return; }
          if (AD.showing) { plHide(); if (S.ov && S.ov.type === 'plugin') closeOv(); }
          tryPlay(g); reply(true); break;
        }
        case 'games.add': {
          if (!need('games:add')) return;
          const list = (Array.isArray(a.games) ? a.games : []).slice(0, 200).map((x) => {
            const url = /^https:\/\//.test(x.url || '') ? String(x.url) : '', uri = !url && SAFE_URI.test(x.uri || '') ? String(x.uri) : '';
            if ((!url && !uri) || !x.title || !/^[\w.-]{1,60}$/.test(String(x.id || ''))) return null;
            const img = (v) => (/^https:\/\//.test(v || '') ? String(v) : '');
            return { id: 'plugin-' + id + '-' + x.id, pluginId: id, launcher: 'plugin', title: String(x.title).slice(0, 80), url, uri, installDir: '', minutes: 0, lastPlayed: (P.pluginPlayed || {})['plugin-' + id + '-' + x.id] || 0, art: { cover: img(x.cover), hero: img(x.hero) } };
          }).filter(Boolean);
          if (url_needs_web(list) && !have.includes('web')) { reply(null, 'web links need the "web" permission'); return; }
          AD.pgames[id] = list; mergePluginGames(); reply(list.length); break;
        }
        case 'web.open': if (!need('web')) return; if (!/^https:\/\//.test(a.url || '')) { reply(null, 'https only'); return; } if (AD.showing) { plHide(); if (S.ov && S.ov.type === 'plugin') closeOv(); } openBrowser(String(a.url), String(a.title || p.name).slice(0, 40)); reply(true); break;
        case 'storage.get': reply(((P.pluginData || {})[id] || {})[String(a.key)]); break;
        case 'storage.set': {
          P.pluginData = Object.assign({}, P.pluginData); const box = Object.assign({}, P.pluginData[id]); box[String(a.key).slice(0, 80)] = a.value;
          if (JSON.stringify(box).length > 100000) { reply(null, 'storage is full (100 KB)'); return; }
          P.pluginData[id] = box; saveP(); reply(true); break;
        }
        default: reply(null, 'unknown method ' + d.method);
      }
    } catch (err) { reply(null, String(err && err.message || err)); }
  });
  function url_needs_web(list) { return list.some((g) => g.url); }
  // Plugin library entries: web links open in Joyryx's browser, launcher links in their launcher
  function launchPluginGame(g) {
    P.pluginPlayed = Object.assign({}, P.pluginPlayed, { [g.id]: Date.now() }); saveP(); g.lastPlayed = Date.now();
    if (g.url) openBrowser(g.url, g.title); else if (g.uri) { R.open(g.uri); toast('Opening ' + g.title); }
  }

  // --- Turning plugins on: show what it can do and ask first
  function askPlugin(p, then) {
    if (!p.permissions.length) { setPlugin(p, true); then && then(); return; }
    const lines = p.permissions.map((x) => '• ' + ((AD.list && AD.list.perms[x]) || x)).join('\n');
    confirmBox('Turn on ' + p.name + '?', 'By ' + p.author + '. It can:\n' + lines + '\n\nPlugins run in Joyryx\'s sandbox and can\'t touch your files or settings.', 'Turn on', () => { setPlugin(p, true); then && then(); }, false);
  }
  function setPlugin(p, on) {
    P.plugins = Object.assign({}, P.plugins, { [p.id]: on });
    P.pluginGrants = Object.assign({}, P.pluginGrants, { [p.id]: on ? p.permissions.slice() : [] });
    saveP();
    if (on) { plStop(p.id); plStart(p); toast(p.name + ' is on'); } else { plStop(p.id); toast(p.name + ' is off'); }
  }
  async function adBoot() {
    await adLoad();
    if (P.theme) { const ok = await applyTheme(P.theme, { quiet: true, withBg: false }); if (!ok) { P.theme = null; saveP(); } }
    // A plugin that now asks for more than you approved stays off until you approve again
    AD.list.plugins.forEach((p) => { if (pluginOn(p.id) && p.permissions.some((x) => !grants(p.id).includes(x))) { P.plugins[p.id] = false; toast(p.name + ' was updated and asks for new permissions. Turn it on again in Add-ons.', 7000); } });
    plStartAll();
  }

  // --- The Add-ons screen (like Batocera's theme and content downloader)
  const AD_TABS = [['themes', 'Themes'], ['plugins', 'Plugins'], ['get', 'Get more'], ['make', 'Make your own']];
  function openAddons(tab, back) {
    const o = { type: 'addons', tab: Math.max(0, AD_TABS.findIndex((t) => t[0] === tab)), i: 0, back: back || null };
    openOv(o);
    adLoad().then(() => { if (S.ov === o) renderOverlay(); });
    if (AD_TABS[o.tab][0] === 'get') adCatalog(o);
  }
  async function adCatalog(o) { AD.catalog = { loading: true, addons: [] }; renderOverlay(); AD.catalog = await R.addonsCatalog(); if (S.ov === o) renderOverlay(); }
  const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
  function adItems(o) {
    const tab = AD_TABS[o.tab][0], L = AD.list || { themes: [], plugins: [] };
    if (tab === 'themes') return [{ id: null, name: 'Solar Ember', author: 'JOYRYX', description: 'The default JOYRYX look: obsidian, warm white and Solar Ember orange', builtin: true, kind: 'themes' }].concat(L.themes.map((t) => Object.assign({ kind: 'themes' }, t)));
    if (tab === 'plugins') return L.plugins.map((p) => Object.assign({ kind: 'plugins' }, p));
    if (tab === 'get') {
      const c = AD.catalog || { addons: [] };
      return [{ special: 'zip', name: 'Install from a zip file', description: 'A theme or plugin someone shared with you. Pick the .zip in Files.' }].concat(c.addons.map((x) => {
        const mine = adFind(x.kind === 'theme' ? 'themes' : 'plugins', x.id);
        return Object.assign({ cat: true }, x, { state: !mine ? 'get' : verCmp(x.version, mine.version) > 0 ? 'update' : 'have' });
      }));
    }
    return [
      { special: 'maker', name: 'Make a theme', description: 'Pick colors, a font, corners and a background. Joyryx builds the theme and you can share it.' },
      { special: 'folder', name: 'Open my add-ons folder', description: (L.mineDir || 'Documents › JOYRYX Add-ons') + ' · templates and the developer guide are inside' },
      { special: 'reload', name: 'Reload add-ons', description: 'After you edit a theme or plugin, press this to see your changes' },
      { special: 'guide', name: 'How to make add-ons', description: 'Themes are a JSON file and some CSS. Plugins are a web page using the Joyryx API.' },
      { special: 'catalog', name: 'Catalog address', description: (AD.catalog && AD.catalog.url) || 'Joyryx\'s community catalog' }
    ];
  }
  function adCard(x, i, o) {
    const tab = AD_TABS[o.tab][0];
    if (x.special) {
      const ic = { zip: 'M5 3h14v18H5zM11 3v2h2v2h-2v2h2v2h-2v3h2', maker: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z', folder: 'M3 6h6l2 2h10v11H3z', reload: 'M4 4v6h6M20 20v-6h-6M5 13a7 7 0 0 0 12 4M19 11A7 7 0 0 0 7 7', guide: 'M4 4h11l5 5v11H4zM14 4v6h6M8 13h8M8 17h6', catalog: 'M4 6h16M4 12h16M4 18h10' }[x.special];
      return '<button class="adC sp' + (i === o.i ? ' on' : '') + '" data-i="' + i + '"><span class="adSp">' + svg(ic) + '</span><span class="adT"><b>' + esc(x.name) + '</b><small>' + esc(x.description) + '</small></span></button>';
    }
    const isTheme = x.kind === 'themes' || x.kind === 'theme';
    let badge = '';
    if (tab === 'themes') badge = (P.theme || null) === x.id ? '<em class="use">IN USE</em>' : '';
    if (tab === 'plugins') badge = x.error ? '<em class="err">PROBLEM</em>' : pluginOn(x.id) ? '<em class="use">ON</em>' : '<em>OFF</em>';
    if (tab === 'get') badge = AD.busy[x.id] ? '<em>' + esc(AD.busy[x.id]) + '</em>' : x.state === 'have' ? '<em class="use">INSTALLED</em>' : x.state === 'update' ? '<em class="upd">UPDATE</em>' : '<em>GET</em>';
    const src = x.source ? ({ builtin: 'Built-in', installed: 'Installed', mine: 'Yours' })[x.source] : (x.cat ? (isTheme ? 'Theme' : 'Plugin') : '');
    const pv = x.preview ? '<img src="' + esc(x.preview) + '" alt="" loading="lazy">' : (x.id === null ? '<img src="' + BRAND.boot + '" alt="">' : '<span class="adPal" style="background:' + grad(x.name) + '">' + (isTheme ? '' : svg('M12 2l2 4h4l-2 4 2 4h-4l-2 4-2-4H6l2-4-2-4h4z')) + '</span>');
    return '<button class="adC' + (i === o.i ? ' on' : '') + (isTheme ? ' th' : ' pl') + '" data-i="' + i + '">' + pv + badge + '<span class="adT"><b>' + esc(x.name) + '</b><small>' + esc((x.author ? 'by ' + x.author : '') + (x.version ? ' · v' + x.version : '') + (src ? ' · ' + src : '')) + '</small>' + (x.error ? '<small class="err">' + esc(x.error) + '</small>' : '') + '</span></button>';
  }
  function renderAddons(o) {
    const items = adItems(o); o.i = clamp(o.i, 0, Math.max(0, items.length - 1));
    const tab = AD_TABS[o.tab][0];
    let note = '';
    if (tab === 'get') { const c = AD.catalog; note = !c || c.loading ? 'Loading the community catalog…' : c.error === 'notyet' ? 'The community catalog isn\'t online yet. You can still install zips people share, and everything in Themes and Plugins.' : c.error ? 'Couldn\'t reach the catalog (' + c.error + ').' : c.addons.length + ' add-ons in the catalog'; }
    if (tab === 'plugins' && !items.length) note = 'No plugins yet.';
    const x = items[o.i];
    const detail = x && !x.special ? '<div class="adD"><h3>' + esc(x.name) + '</h3><p>' + esc(x.description || '') + '</p>' + ((x.permissions || []).length ? '<div class="adPerm"><b>Can:</b>' + x.permissions.map((pm) => '<span>' + esc((AD.list && AD.list.perms[pm]) || pm) + '</span>').join('') + '</div>' : '') + '</div>' : '';
    return '<div class="screen fm"><div class="fmHead"><div><span class="label">ADD-ONS</span><h2>Make Joyryx yours</h2></div><div class="adTabs">' + AD_TABS.map((t, i) => '<span class="' + (i === o.tab ? 'on' : '') + '">' + esc(t[1]) + '</span>').join('') + '<em>LB / RB</em></div></div>' +
      '<div class="adGrid ' + tab + '">' + items.map((it, i) => adCard(it, i, o)).join('') + '</div>' + detail + (note ? '<p class="ccNote">' + esc(note) + '</p>' : '') + '</div>';
  }
  function addonsHints(o) {
    const tab = AD_TABS[o.tab][0], x = adItems(o)[o.i] || {};
    if (tab === 'themes') return [['LB/RB', 'Tabs'], ['a', x.id === undefined ? 'Use' : (P.theme || null) === x.id ? 'In use' : 'Use theme'], ['x', 'Share'], ['y', 'Remove'], ['b', 'Back']];
    if (tab === 'plugins') return [['LB/RB', 'Tabs'], ['a', pluginOn(x.id) ? 'Turn off' : 'Turn on'], ['x', 'Share'], ['y', 'Remove'], ['b', 'Back']];
    if (tab === 'get') return [['LB/RB', 'Tabs'], ['a', x.special ? 'Pick a zip' : x.state === 'have' ? 'Installed' : x.state === 'update' ? 'Update' : 'Install'], ['x', 'Refresh'], ['b', 'Back']];
    return [['LB/RB', 'Tabs'], ['a', 'Open'], ['b', 'Back']];
  }
  async function addonsPress(k) {
    const o = S.ov, items = adItems(o), x = items[o.i], tab = AD_TABS[o.tab][0], cols = tab === 'make' ? 1 : 4;
    if (k === 'lb' || k === 'rb') { o.tab = (o.tab + (k === 'lb' ? AD_TABS.length - 1 : 1)) % AD_TABS.length; o.i = 0; sfx('move'); renderOverlay(); if (AD_TABS[o.tab][0] === 'get' && (!AD.catalog || AD.catalog.error)) adCatalog(o); return; }
    if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, items.length - 1); sfx('move'); renderOverlay(); return; }
    if (k === 'up' || k === 'down') { o.i = clamp(o.i + (k === 'up' ? -cols : cols), 0, items.length - 1); sfx('move'); renderOverlay(); return; }
    if (k === 'b') { sfx('back'); closeOv(); if (o.back) o.back(); return; }
    if (!x) return;
    const back = () => openAddons(tab, o.back);
    if (k === 'x' && tab === 'get') { adCatalog(o); return; }
    if (k === 'x' && !x.special && x.id) { const r = await R.addonsExport(x.kind, x.id); toast(r.error ? r.error : 'Saved ' + r.file.split(/[\\/]/).pop() + ' in your add-ons folder. Share it with anyone.', 7000); return; }
    if (k === 'y' && !x.special && x.id && (tab === 'themes' || tab === 'plugins')) {
      if (x.source !== 'installed') { toast(x.source === 'builtin' ? 'Built-in add-ons can\'t be removed' : 'This one is in your own add-ons folder. Remove it there.'); return; }
      confirmBox('Remove ' + x.name + '?', 'You can install it again from Get more.', 'Remove', async () => { if (tab === 'themes' && P.theme === x.id) await applyTheme(null); if (tab === 'plugins') setPlugin(x, false); const r = await R.addonsRemove(x.kind, x.id); toast(r.error || 'Removed ' + x.name); await adLoad(); back(); }, true);
      return;
    }
    if (k !== 'a') return;
    sfx('ok');
    if (tab === 'themes') { if (await applyTheme(x.id)) { toast(x.id ? 'Theme: ' + x.name : 'Back to Solar Ember, the default look'); renderOverlay(); } return; }
    if (tab === 'plugins') { if (x.error) { toast(x.name + ': ' + x.error, 6000); return; } if (pluginOn(x.id)) { setPlugin(x, false); renderOverlay(); } else askPlugin(x, back); return; }
    if (tab === 'get') {
      if (x.special === 'zip') { openFiles({ pick: ['archive'], startIcon: 'down', title: 'Pick a theme or plugin .zip', onPick: async (it) => { const r = await R.addonsInstallFile(it.path); await adLoad(); if (r.error) toast('Couldn\'t install: ' + r.error, 7000); else { toast('Installed ' + r.name); } openAddons(r.kind || 'themes', o.back); } }); return; }
      if (x.state === 'have' || AD.busy[x.id]) return;
      AD.busy[x.id] = 'Downloading…'; renderOverlay();
      const r = await R.addonsInstall(x);
      delete AD.busy[x.id]; await adLoad();
      if (r.error) toast('Couldn\'t install ' + x.name + ': ' + r.error, 7000);
      else {
        toast((x.state === 'update' ? 'Updated ' : 'Installed ') + x.name);
        if (r.kind === 'plugins' && pluginOn(r.id)) { if (r.permissions.some((pm) => !grants(r.id).includes(pm))) { setPlugin(r, false); askPlugin(r); } else { plStop(r.id); plStart(r); } }
        if (r.kind === 'themes' && P.theme === r.id) applyTheme(r.id);
      }
      if (S.ov === o) renderOverlay();
      return;
    }
    if (x.special === 'maker') { openMaker(back); return; }
    if (x.special === 'folder') { const st = await R.addonsStarter(); closeOv(); openFiles({ dir: st.dir || AD.list.mineDir, title: 'Add-ons folder', back }); return; }
    if (x.special === 'reload') { await adLoad(); Object.keys(AD.frames).forEach((id) => plStop(id)); plStartAll(); if (P.theme) await applyTheme(P.theme, { withBg: false }); toast('Add-ons reloaded'); renderOverlay(); return; }
    if (x.special === 'guide') { R.addonsStarter(); openOv({ type: 'adguide', back }); return; }
    if (x.special === 'catalog') { openTextIn({ title: 'Catalog address', sub: 'An https link to a catalog.json. Leave empty for Joyryx\'s community catalog.', value: (AD.catalog && AD.catalog.url) || '', cancel: back, done: async (v) => { const r = await R.addonsSetCatalog(v); toast(r.error || 'Catalog: ' + r.url); AD.catalog = null; back(); } }); }
  }

  // --- Theme maker: build a theme with the controller, see it live, save and share it
  const MK_ACCENTS = ['#FF6542', '#FFCB70', '#5CF2C4', '#59C8FF', '#7F8CFF', '#B98CFF', '#FF3DF0', '#FF6B6B', '#FF9F43', '#FFB000', '#F5E663', '#5BD68A', '#EEF1F6', '#FF4D8D'];
  const MK_BG = ['#100B10', '#06080C', '#0A0712', '#05101A', '#040A07', '#120806', '#101010', '#0B0B14'];
  const MK_FONTS = ['', 'Bahnschrift', 'Segoe UI', 'Consolas', 'Georgia', 'Trebuchet MS', 'Impact', 'Comic Sans MS'];
  const MK_BACKS = [['keep', 'My current background'], ['stars', 'Starfield'], ['flow', 'Aurora flow'], ['grid', 'Neon grid'], ['web', 'Constellation'], ['waves', 'Liquid waves'], ['none', 'Plain color']];
  function openMaker(back) {
    const o = { type: 'maker', row: 0, back: back || null, t: { name: 'My theme', accent: 0, glow: 1, bg: 0, font: 0, radius: 'round', back: 0, glowFx: false } };
    openOv(o); mkPreview(o);
  }
  function mkTheme(o) {
    const t = o.t, b = MK_BACKS[t.back][0];
    return { name: t.name, colors: { accent: MK_ACCENTS[t.accent], glow: MK_ACCENTS[t.glow], bg: MK_BG[t.bg] }, font: MK_FONTS[t.font], radius: t.radius,
      css: t.glowFx ? '.tile.on, .dk.on, .trow.on { box-shadow: 0 0 36px color-mix(in srgb, var(--accent) 55%, transparent); }\n' : '',
      background: b === 'keep' ? (P.bgFile ? { path: P.bgFile.path } : P.bgDyn ? { dynamic: P.bgDyn } : null) : b === 'none' ? null : { dynamic: b } };
  }
  function mkPreview(o) {
    const t = mkTheme(o);
    let el = $('themeCss'); if (!el) { el = document.createElement('style'); el.id = 'themeCss'; document.head.appendChild(el); }
    el.textContent = themeCss(t);
  }
  function mkRows(o) {
    const t = o.t, cyc = (key, n) => (d) => { t[key] = (t[key] + (d < 0 ? n - 1 : 1)) % n; };
    return [
      { t: 'Name', val: t.name, run: () => openTextIn({ title: 'Theme name', value: t.name, cancel: () => openOv(o), done: (v) => { t.name = String(v || 'My theme').slice(0, 40); openOv(o); mkPreview(o); } }) },
      { t: 'Highlight color', swatch: MK_ACCENTS[t.accent], set: cyc('accent', MK_ACCENTS.length) },
      { t: 'Glow color', swatch: MK_ACCENTS[t.glow], set: cyc('glow', MK_ACCENTS.length) },
      { t: 'Background color', swatch: MK_BG[t.bg], set: cyc('bg', MK_BG.length) },
      { t: 'Background', val: MK_BACKS[t.back][1], set: cyc('back', MK_BACKS.length) },
      { t: 'Font', val: MK_FONTS[t.font] || 'Default (Segoe UI)', set: cyc('font', MK_FONTS.length) },
      { t: 'Corners', val: t.radius === 'sharp' ? 'Sharp' : 'Rounded', set: () => { t.radius = t.radius === 'sharp' ? 'round' : 'sharp'; } },
      { t: 'Glow on the selected item', val: t.glowFx ? 'On' : 'Off', set: () => { t.glowFx = !t.glowFx; } },
      { t: 'Save and use', act: true, run: async () => {
        const th = mkTheme(o), r = await R.addonsSaveTheme(Object.assign({ id: t.name }, th));
        if (r.error) { toast(r.error); return; }
        await adLoad(); await applyTheme(r.id); toast('Saved "' + t.name + '". Share it from Add-ons › Themes with X.', 6000); closeOv(); openAddons('themes');
      } }
    ];
  }
  function renderMaker(o) {
    const rows = mkRows(o); o.row = clamp(o.row, 0, rows.length - 1);
    return '<div class="screen fm mk"><div class="fmHead"><div><span class="label">THEME MAKER</span><h2>' + esc(o.t.name) + '</h2></div><div class="fmMeta">Changes show live behind this panel</div></div><div class="mkPanel"><div class="srows">' +
      rows.map((r, i) => '<button class="trow' + (i === o.row ? ' on' : '') + '" data-i="' + i + '"><span class="tt"><b>' + esc(r.t) + '</b></span>' + (r.act ? '<span class="act hot">Save</span>' : r.swatch ? '<span class="val"><i class="mkSw" style="background:' + r.swatch + '"></i>‹ ›</span>' : '<span class="val">‹ ' + esc(r.val) + ' ›</span>') + '</button>').join('') +
      '</div><div class="mkDemo"><div class="mkTile on"><span></span><b>Selected game</b></div><div class="mkTile"><span></span><b>Another game</b></div><div class="mkBtn">Play</div></div></div></div>';
  }
  function makerPress(k) {
    const o = S.ov, rows = mkRows(o), r = rows[o.row];
    if (k === 'up' || k === 'down') { o.row = wrap(o.row, k === 'up' ? -1 : 1, rows.length); sfx('move'); renderOverlay(); return; }
    if ((k === 'left' || k === 'right') && r.set) { r.set(k === 'left' ? -1 : 1); sfx('move'); mkPreview(o); renderOverlay(); return; }
    if (k === 'a') { sfx('ok'); if (r.run) r.run(); else if (r.set) { r.set(1); mkPreview(o); renderOverlay(); } return; }
    if (k === 'b') { sfx('back'); closeOv(); applyTheme(P.theme || null, { withBg: false, preview: true }); if (o.back) o.back(); }
  }

  // ---------- for ui/pages.js: the existing services the new pages reuse ----------
  window.JX = {
    R, S, get P() { return P; }, saveP, load, save, toast, sfx, glyph, svg, esc, clamp, wrap, ICONS, LAUNCHERS, BRAND,
    artOf, byId, grad, hours, ago, recents, tryPlay, openDetail, doAction, askEnd, confirmBox, openTextIn, openFiles, openBrowser, openOv, closeOv,
    saveApiKey, saveService, openKeyAdd, svcConnected, SERVICES, renderOverlay, steamId: (g) => steamId(g), PC,
    openCC, openStates, openBios, openLayouts, openFolderPicker, openPanel, openQueue, openRoulette, openQuick, openTab, startSetup, activePad, friendJoin, loadFriends,
    addQueue, startGuest, exitGuest, isGuest, gameOpt, PROFILES, adLoad, applyTheme, openAddons, openMaker, themeName: () => (themeOn && themeOn.name) || 'Solar Ember',
    renderAll, renderHints, renderShelf, homeRowHidden, reducedMotion, busy, sel, loadEmu, sysTabs, freshUser: FRESH_USER,
    registerOverlay: (type, def) => { OVERLAYS[type] = def; },
    fileUrl, scan: (quiet) => scan(quiet), ACCOUNTS,
    renderHomeLayout: () => { renderFocus(); }
  };

  // ---------- startup ----------
  async function scan(quiet) {
    if (!quiet) { S.loading = true; renderEmpty(); }
    try { const res = await R.getLibrary(); S.games = (res.games || []).concat(Object.values(AD.pgames).flat()); S.found = res.found || {}; }
    catch (e) { S.games = []; toast('Could not read your libraries: ' + (e.message || e)); }
    S.loading = false;
    buildTabs();
    if (!quiet) { S.f = 0; S.hc = [0, S.hc[1], S.hc[2]]; }
    shelfKey = '';
    renderAll();
    refreshInfo();
    if (S.games.length && !quiet) toast('Found ' + S.games.length + ' installed game' + (S.games.length === 1 ? '' : 's'));
    if (S.cfg.steamApiKey && !quiet) { loadFriends(true); loadOwned(); }
  }

  setInterval(() => {
    $('clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const sc = $('sessionClock'); if (sc && S.running) sc.textContent = clock(Date.now() - S.running.start);
    if (S.running && P.playLimit && !S.limitWarned && Date.now() - S.running.start > P.playLimit * 60000) {
      S.limitWarned = true; toast('You have been playing ' + byId(S.running.id).title + ' for ' + P.playLimit / 60 + ' hours. Time for a break?', 8000);
    }
    if (S.ov && S.ov.type === 'wheel' && S.running) { const c = document.querySelector('.guide .ctx'); if (c) c.textContent = 'GUIDE · ' + byId(S.running.id).title.toUpperCase() + ' · ' + clock(Date.now() - S.running.start); }
  }, 1000);
  setInterval(() => { if (S.cfg.steamApiKey && !S.panel) loadFriends(true); }, 120000);
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  window.addEventListener('resize', () => renderFocus());

  (async function init() {
    applyLook();
    try { S.cfg = await R.getSettings(); } catch (e) { S.cfg = {}; }
    try { S.svc = R.svcStatus ? await R.svcStatus() : {}; } catch (e) { S.svc = {}; }
    // a key saved before this feature existed counts as already connected: its art is left as it is
    if (S.cfg.steamGridDbKey && P.sgdbFilled === undefined) { P.sgdbFilled = true; saveP(); }
    await adBoot().catch(() => {});
    renderAll();
    loadLnIcons(false);
    if (P.intro) startIntro();
    const boot = $('boot'); if (boot) { boot.classList.add('gone'); setTimeout(() => boot.remove(), 450); }
    scan().then(() => loadEmu(false));
    R.downloads().then((l) => { S.dl = l || []; renderDlChip(); });
    R.tweakList().then((l) => { S.tw.list = l; });
    R.tweakRead().then((s) => { S.tw.state = s; });
    requestAnimationFrame(poll);
  })();
})();
