// JOYRYX Retro player. Runs one game with EmulatorJS, sized to the console's own picture shape, with JOYRYX's
// console art in the bars either side and JOYRYX's own pause menu (Home, or hold Select + Start, or Esc).
(async function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const body = document.body;
  const ctx = await JXR.ctx();
  if (!ctx) { $('ldSub').textContent = 'Nothing to play'; return; }
  const G = ctx.game, SY = ctx.sys;
  let SET = Object.assign({}, ctx.settings), states = ctx.states || [], aspect = SY.aspect || 4 / 3, started = false, menuOpen = false;
  document.documentElement.style.setProperty('--c', SY.c);
  JXPads.setProfiles(ctx.pads || {});
  // ---------- button layout: which controller button (standard layout) presses each of the console's buttons ----------
  // "By position" matches the original controller's shape (the bottom button is the bottom button: B on a SNES, A on an
  // N64, Cross on a PlayStation). "By letter" matches the letters printed on an Xbox controller instead.
  const BY_POS = { 0: 0, 8: 1, 1: 2, 9: 3, 10: 4, 11: 5, 12: 6, 13: 7, 2: 8, 3: 9, 14: 10, 15: 11, 4: 12, 5: 13, 6: 14, 7: 15 };
  const BY_LETTER = Object.assign({}, BY_POS, { 8: 0, 0: 1, 9: 2, 1: 3 });
  const SCHEME = (window.JX_SCHEMES || {})[SY.id] || [[0, 'B'], [8, 'A'], [1, 'Y'], [9, 'X'], [10, 'L'], [11, 'R'], [12, 'L2'], [13, 'R2'], [2, 'Select'], [3, 'Start'], [4, 'Up'], [5, 'Down'], [6, 'Left'], [7, 'Right']];
  // only the console's own buttons are pressed in the game (and the D-pad, for the left stick)
  const SCHEME_IDS = [...new Set(SCHEME.map((x) => x[0]).concat([4, 5, 6, 7]))];
  const layoutOf = () => Object.assign({ style: 'position', map: {} }, SET.layout || {});
  function srcFor(r) { const L = layoutOf(); if (L.map && L.map[r] != null) return L.map[r]; return (L.style === 'letter' ? BY_LETTER : BY_POS)[r]; }
  const stickMode = () => SET.stick || (SY.id === 'n64' ? 'analog' : 'dpad');
  const PADNAME = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
  document.title = G.title + ' · JOYRYX';

  // ---------- console art ----------
  const DEVICES = {
    cart: '<svg viewBox="0 0 200 140"><rect class="fl" x="62" y="14" width="76" height="58" rx="6"/><rect class="sc" x="74" y="24" width="52" height="26" rx="3"/><path class="ln" d="M70 62h60"/>' +
      '<rect class="fl" x="14" y="56" width="172" height="70" rx="16"/><path class="ln" d="M54 56v-6h92v6"/><circle class="lt" cx="40" cy="92" r="5"/><rect class="sc" x="120" y="84" width="44" height="14" rx="7"/><path class="ln" d="M14 108h172"/></svg>',
    handheld: '<svg viewBox="0 0 200 140"><rect class="fl" x="52" y="4" width="96" height="132" rx="14"/><rect class="sc" x="64" y="16" width="72" height="56" rx="4"/>' +
      '<path class="ln" d="M78 92v20M68 102h20"/><circle class="lt" cx="122" cy="106" r="7"/><circle class="lt" cx="136" cy="94" r="7"/><path class="ln" d="M90 126h20"/></svg>',
    dual: '<svg viewBox="0 0 200 140"><rect class="fl" x="44" y="2" width="112" height="64" rx="10"/><rect class="sc" x="62" y="10" width="76" height="48" rx="3"/>' +
      '<rect class="fl" x="44" y="72" width="112" height="66" rx="10"/><rect class="sc" x="72" y="80" width="56" height="42" rx="3"/><path class="ln" d="M56 96v14M49 103h14"/><circle class="lt" cx="144" cy="100" r="5"/><circle class="lt" cx="144" cy="114" r="5"/></svg>',
    disc: '<svg viewBox="0 0 200 140"><rect class="fl" x="14" y="50" width="172" height="76" rx="14"/><ellipse class="sc" cx="100" cy="50" rx="56" ry="18"/>' +
      '<ellipse class="ln" cx="100" cy="50" rx="14" ry="5"/><circle class="lt" cx="34" cy="104" r="5"/><rect class="sc" x="128" y="96" width="40" height="12" rx="6"/><path class="ln" d="M14 88h172"/></svg>',
    arcade: '<svg viewBox="0 0 200 140"><path class="fl" d="M62 2h76l6 16v52l14 26v42H42V96l14-26V18z"/><rect class="sc" x="70" y="22" width="60" height="44" rx="3"/>' +
      '<path class="ln" d="M60 86h80"/><path class="ln" d="M80 98v-10"/><circle class="lt" cx="80" cy="86" r="5"/><circle class="lt" cx="112" cy="92" r="5"/><circle class="lt" cx="126" cy="92" r="5"/><path class="ln" d="M62 10h76"/></svg>'
  };
  const device = () => '<div class="device">' + (DEVICES[SY.family] || DEVICES.cart) + '</div>';
  const cover = () => '<div class="cover">' + (G.cover ? '<img src="' + esc(G.cover) + '" alt="">' : '') + '<b' + (G.cover ? ' hidden' : '') + '>' + esc(G.title) + '</b></div>';
  function paintBezels() {
    const art = SET.bezel === 'art' && G.cover ? '<div class="artBg" style="background-image:url(&quot;' + esc(G.cover) + '&quot;)"></div>' : '';
    $('bzL').innerHTML = art + '<div class="stripes"></div><div class="glow"></div><div class="bzIn"><span class="maker">' + esc(SY.maker) + '</span>' + (SET.bezel === 'art' ? '' : device()) +
      '<span class="sysName">' + esc(SY.t) + '</span>' + (SY.year ? '<span class="year">' + SY.year + '</span>' : '') + '</div><span class="brand"><img src="joyryx-logo.svg" alt="JOYRYX"><b>RETRO</b></span>';
    $('bzR').innerHTML = art + '<div class="stripes"></div><div class="bzIn">' + (SET.bezel === 'minimal' ? '<span class="sysName">' + esc(SY.t) + '</span>' : cover() + '<span class="gTitle">' + esc(G.title) + '</span>') +
      '<span class="pad">Pause <kbd>Home</kbd> or hold <kbd>Select</kbd><kbd>Start</kbd></span></div>';
  }
  // a cover that can't load (offline, or no art for this file name) becomes the game's name instead
  document.addEventListener('error', (e) => { const im = e.target; if (im && im.tagName === 'IMG' && im.closest('.cover')) { const b = im.parentNode.querySelector('b'); im.remove(); if (b) b.hidden = false; } }, true);
  function applySettings() {
    body.className = body.className.replace(/\b(bz|look)-\w+/g, '').trim() + ' bz-' + SET.bezel + ' look-' + SET.look;
    paintBezels(); layout();
    const em = window.EJS_emulator;
    if (em && started && typeof em.menuOptionChanged === 'function') { try { em.menuOptionChanged('shader', SET.look === 'crt' ? 'crt-easymode.glslp' : 'disabled'); } catch (e) {} }
  }
  function layout() {
    const W = innerWidth, H = innerHeight;
    let w, h;
    if (SET.size === 'full') { w = W; h = H; }
    else { h = H; w = Math.round(h * aspect); if (w > W) { w = W; h = Math.round(W / aspect); } }
    const bw = Math.max(0, Math.floor((W - w) / 2));
    const r = document.documentElement.style;
    r.setProperty('--gw', w + 'px'); r.setProperty('--gh', h + 'px'); r.setProperty('--bw', bw + 'px');
    body.classList.toggle('narrow', bw < Math.max(140, W * 0.1));
  }
  addEventListener('resize', layout);

  // ---------- loading screen ----------
  $('ldArt').innerHTML = device();
  $('ldTitle').textContent = G.title;
  $('ldSub').textContent = 'Starting ' + SY.t + '…';
  applySettings();
  function fail(msg) { $('loading').classList.add('err'); body.classList.add('booting'); $('ldSub').innerHTML = esc(msg) + '<br><br>Press <kbd>B</kbd> or <kbd>Esc</kbd> to go back to JOYRYX.'; failed = true; }
  let failed = false;

  // ---------- EmulatorJS ----------
  const off = {}; ['playPause', 'restart', 'mute', 'settings', 'fullscreen', 'saveState', 'loadState', 'screenRecord', 'gamepad', 'cheat', 'volume', 'saveSavFiles', 'loadSavFiles', 'quickSave', 'quickLoad', 'screenshot', 'cacheManager', 'exitEmulation', 'netplay', 'diskButton', 'contextMenu'].forEach((k) => { off[k] = false; });
  Object.assign(window, {
    EJS_player: '#game', EJS_pathtodata: 'joyryx-retro://app/ejs/data/', EJS_DEBUG_XX: true, EJS_core: SY.core, EJS_gameUrl: ctx.urls.game, EJS_gameName: G.title,
    EJS_biosUrl: ctx.urls.bios || '', EJS_externalFiles: ctx.urls.disc || {}, EJS_startOnLoaded: true, EJS_Buttons: off, EJS_color: SY.c, EJS_backgroundColor: '#000000',
    EJS_language: 'en-US', EJS_disableAutoLang: false, EJS_threads: false, EJS_volume: 1, EJS_defaultOptions: { shader: SET.look === 'crt' ? 'crt-easymode.glslp' : 'disabled' },
    EJS_onGameStart: onStart
  });
  const sc = document.createElement('script');
  sc.src = 'joyryx-retro://app/ejs/data/loader.js';
  sc.onerror = () => fail('The emulator files are missing from this copy of JOYRYX.');
  document.body.appendChild(sc);
  // EmulatorJS writes its progress and errors into its own text line, which JOYRYX hides; show them in JOYRYX's style.
  const watch = setInterval(() => {
    if (started || failed) { clearInterval(watch); return; }
    const t = document.querySelector('.ejs_loading_text, .ejs_error_text');
    const txt = t ? t.textContent.trim() : '';
    if (/outdated graphics/i.test(txt)) { fail('This PC\'s graphics can\'t run the ' + SY.t + ' emulator (it needs WebGL 2). Updating your graphics driver from NVIDIA, AMD or Intel usually fixes this.'); clearInterval(watch); }
    else if (/error|failed|outdated|not found/i.test(txt)) { fail(txt); clearInterval(watch); }
    else if (txt) $('ldSub').textContent = txt.replace(/^Download Game Core/i, 'Getting the ' + SY.t + ' emulator ready').replace(/^Download Game Data/i, 'Loading the game').replace(/^Decompress Game Data/i, 'Unpacking the game');
  }, 250);
  setTimeout(() => { if (!started && !failed) fail('The game didn\'t start. The file may be damaged, or in a format this emulator can\'t read (for disc games try .chd or .cue/.bin).'); }, 90000);

  async function onStart() {
    started = true; body.classList.remove('booting'); JXR.ready();
    const pads = JXPads.readAll();
    if (pads.length) toast(pads.length === 1 ? JXPads.nameOf(pads[0].id) + ' ready' : pads.length + ' controllers ready');
    applySettings();
    if (ctx.resume === 'auto' || typeof ctx.resume === 'number') {
      const slot = ctx.resume === 'auto' ? 0 : ctx.resume;
      const data = await JXR.loadState(slot);
      if (data) { try { EJS_emulator.gameManager.loadState(new Uint8Array(data)); toast('Picked up where you left off'); } catch (e) {} }
    }
    if (SET.hint) { const h = $('hint'); h.innerHTML = 'Pause any time: <kbd>Home</kbd> or hold <kbd>Select</kbd> + <kbd>Start</kbd>'; h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 6000); }
    // the core knows the real picture shape (an upright arcade game, for example): follow it
    setInterval(() => {
      try { const a = EJS_emulator.gameManager.getVideoDimensions('aspect'); if (a > 0.3 && a < 4 && Math.abs(a - aspect) > 0.02) { aspect = a; layout(); } } catch (e) {}
    }, 1000);
  }

  // ---------- save states ----------
  async function shot() {
    try { const png = await Promise.race([EJS_emulator.gameManager.screenshot(), new Promise((r) => setTimeout(() => r(null), 2500))]); if (!png) return '';
      let s = ''; const b = new Uint8Array(png); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return 'data:image/png;base64,' + btoa(s); } catch (e) { return ''; }
  }
  let lastShot = '';
  async function saveTo(slot, quiet) {
    try {
      const data = EJS_emulator.gameManager.getState(), png = menuOpen ? lastShot : await shot();
      const r = await JXR.saveState(slot, data, png);
      if (r && r.states) states = r.states;
      if (!quiet) toast(slot ? 'Saved to slot ' + slot : 'Saved');
      return true;
    } catch (e) { if (!quiet) toast('This game can\'t be saved here'); return false; }
  }
  async function loadFrom(slot) {
    const data = await JXR.loadState(slot);
    if (!data) { toast('Nothing saved in that slot yet'); return false; }
    try { EJS_emulator.gameManager.loadState(new Uint8Array(data)); toast('Loaded'); return true; } catch (e) { toast('Couldn\'t load that save'); return false; }
  }
  let quitting = false;
  async function quit() {
    if (quitting) return; quitting = true;
    if (started) {
      try { EJS_emulator.gameManager.saveSaveFiles(); } catch (e) {}
      if (SET.autosave) await saveTo(0, true);
    }
    JXR.quit();
  }
  JXR.onQuit(quit);

  // ---------- pause menu ----------
  const OPT = {
    bezel: [['console', 'Console art'], ['art', 'Game art'], ['minimal', 'Minimal'], ['off', 'Off (black)']],
    look: [['sharp', 'Sharp pixels'], ['smooth', 'Smooth'], ['crt', 'CRT TV'], ['lcd', 'Handheld LCD']],
    size: [['fit', 'Original shape'], ['full', 'Fill the screen']]
  };
  let view = 'main', sel = 0, scope = 'system';
  // RetroAchievements for this game (when connected in JOYRYX)
  let ACH = null;
  if (JXR.ach) JXR.ach().then((r) => { if (r && !r.error && r.total) ACH = r; }).catch(() => {});
  const views = {
    main: () => [['resume', 'Resume'], ['save', 'Save state', states.filter((s) => s.slot).length + ' saved'], ['load', 'Load state'], ['screen', 'Screen & art'], ['controls', 'Controls']].concat(ACH && ACH.total ? [['ach', 'Achievements', ACH.done + ' of ' + ACH.total]] : []).concat([['restart', 'Restart game'], ['quit', 'Quit to JOYRYX', SET.autosave ? 'progress is saved' : '']]),
    screen: () => [['bezel', 'Bars beside the game'], ['look', 'Picture'], ['size', 'Shape'], ['scope', 'Remember for'], ['back', 'Done']],
    controls: () => [['layout', 'Button layout', 'change what each button does'], ['style', 'Layout style'], ['stick', 'Left stick'], ['teach', 'Set up my controller', 'if buttons are mixed up'], ['back', 'Done']],
    layout: () => SCHEME.map(([r, t]) => ['btn' + r, t]).concat([['reset', 'Reset to default'], ['back', 'Done']])
  };
  let listen = null, teach = null;
  function label(k) {
    if (k === 'scope') return scope === 'system' ? SY.t + ' games' : 'All systems';
    if (k === 'style') return layoutOf().style === 'letter' ? 'By letter (like Xbox)' : 'By position (like the original)';
    if (k === 'stick') return stickMode() === 'analog' ? 'Analog stick' : 'Moves the D-pad';
    if (/^btn\d+$/.test(k)) { const r = +k.slice(3); if (listen && listen.r === r) return 'Press a button…'; const src = srcFor(r); return src == null || src < 0 ? 'Not set' : PADNAME[src]; }
    const o = OPT[k].find((x) => x[0] === SET[k]); return o ? o[1] : '';
  }
  const hasVal = (id) => OPT[id] || id === 'scope' || id === 'style' || id === 'stick' || /^btn\d+$/.test(id);
  function whoPlays() {
    const pads = JXPads.readAll(); if (!pads.length) return 'No controller found yet. Press a button on it, or check that it\'s on and paired.';
    const pl = JXPads.players, seen = {};
    return pads.map((x) => { const n = pl[x.key]; const name = JXPads.nameOf(x.id); if (seen[name + n]) return ''; seen[name + n] = 1; return (n == null ? 'Press a button to join' : 'Player ' + (n + 1)) + ': ' + name + (x.known ? '' : ' (unusual layout)'); }).filter(Boolean).join(' · ');
  }
  function renderMenu() {
    const m = $('menu');
    const sideTxt = view === 'screen' ? 'Left and right change a setting. It shows straight away.' : view === 'save' ? 'Pick a slot to save in. Saving over a slot replaces it.' : view === 'load' ? 'Pick a save to go back to.'
      : view === 'controls' ? whoPlays() : view === 'layout' ? (listen ? 'Press the button you want for ' + SCHEME.find((x) => x[0] === listen.r)[1] + '. Nothing for a few seconds keeps it as it is.' : 'Pick a ' + SY.t + ' button, press A, then press the button you want for it. Saved for ' + SY.t + ' games.')
      : view === 'teach' ? 'Teaching JOYRYX your controller. Press each button as it\'s shown. Nothing for a few seconds skips one; Esc stops.' : 'Your game is paused.';
    const side = '<div class="mSide"><span class="k">PAUSED · ' + esc(SY.t.toUpperCase()) + '</span><h1>' + esc(view === 'layout' ? 'Button layout' : view === 'teach' ? 'Set up my controller' : view === 'controls' ? 'Controls' : G.title) + '</h1><p>' + esc(sideTxt) + '</p></div>';
    let list = '';
    if (view === 'save' || view === 'load') {
      const slots = view === 'save' ? [1, 2, 3] : [0, 1, 2, 3];
      list = '<div class="slots">' + slots.map((n, i) => { const s = states.find((x) => x.slot === n); const name = n === 0 ? 'Auto save' : 'Slot ' + n;
        return '<button class="slot' + (s ? '' : ' empty') + (i === sel ? ' on' : '') + '" data-i="' + i + '">' + (s && s.shot ? '<img src="' + esc(s.shot) + '" alt="">' : '') + '<span>' + esc(name) + (s ? ' · ' + new Date(s.mtime).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : view === 'load' ? ' · empty' : ' · empty') + '</span></button>'; }).join('') + '</div><div class="mHint"><kbd>A</kbd> choose · <kbd>B</kbd> back</div>';
    } else if (view === 'ach') {
      const it = ACH.items, start = Math.max(0, Math.min(sel - 2, it.length - 6));
      list = '<div class="achHead"><b>' + ACH.done + ' of ' + ACH.total + ' unlocked</b><span>' + ACH.points + ' of ' + ACH.max + ' points · RetroAchievements</span><i><i style="width:' + Math.round(ACH.done / ACH.total * 100) + '%"></i></i></div>' +
        '<div class="achList">' + it.slice(start, start + 6).map((a, j) => '<div class="achIt' + (a.done ? ' got' : '') + (start + j === sel ? ' on' : '') + '"><img src="' + esc(a.done ? a.badge : a.badgeLocked) + '" alt=""><span><b>' + esc(a.title) + '</b><small>' + esc(a.desc) + '</small></span><em>' + a.points + '</em></div>').join('') + '</div>' +
        '<div class="mHint"><kbd>▲ ▼</kbd> scroll · <kbd>B</kbd> back · unlocking works when playing through RetroArch</div>';
    } else if (view === 'teach') {
      const stp = TEACH[teach.step] || TEACH[TEACH.length - 1], left = Math.max(0, Math.ceil((teach.until - performance.now()) / 1000));
      list = '<div class="teach"><div class="tProg"><i style="width:' + Math.round(teach.step / TEACH.length * 100) + '%"></i></div><span class="tStep">' + (teach.step + 1) + ' of ' + TEACH.length + '</span><b class="tAsk">Press ' + esc(stp[1]) + '</b>' +
        '<span class="tPad">' + esc(teach.key ? JXPads.nameOf(teach.id) : 'on the controller you want to set up') + '</span><span class="tSkip">' + (left <= 4 ? 'Skipping in ' + left + '…' : '') + '</span></div><div class="mHint"><kbd>Esc</kbd> stop · nothing pressed skips a button</div>';
    } else {
      const items = views[view]();
      const start = view === 'layout' ? Math.max(0, Math.min(sel - 3, items.length - 8)) : 0, shown = view === 'layout' ? items.slice(start, start + 8) : items;
      list = shown.map(([id, t, sub], j) => { const i = start + j; return '<button class="mi' + (i === sel ? ' on' : '') + (listen && id === 'btn' + listen.r ? ' listening' : '') + (id === 'quit' ? ' danger' : '') + '" data-i="' + i + '">' + esc(t) + (hasVal(id) ? '<span class="val' + (/^btn/.test(id) ? ' plain' : '') + '">' + esc(label(id)) + '</span>' : sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>'; }).join('') +
        '<div class="mHint"><kbd>A</kbd> ' + (view === 'layout' ? 'change' : 'choose') + ' · <kbd>B</kbd> ' + (view === 'main' ? 'resume' : 'back') + (view === 'screen' || view === 'controls' ? ' · <kbd>◀ ▶</kbd> change' : '') + '</div>';
    }
    m.innerHTML = side + '<div class="mList">' + list + '</div>';
  }
  function count() { return view === 'save' ? 3 : view === 'load' ? 4 : view === 'teach' ? 1 : view === 'ach' ? ACH.items.length : views[view]().length; }
  async function openMenu() {
    if (!started) { if (failed) quit(); return; }
    if (menuOpen) return closeMenu();
    menuOpen = true; view = 'main'; sel = 0;
    lastShot = await shot();
    try { EJS_emulator.pause(); } catch (e) {}
    states = await JXR.states();
    $('menu').hidden = false; renderMenu();
  }
  function closeMenu() { if (teach) return; listen = null; menuOpen = false; $('menu').hidden = true; try { EJS_emulator.play(); } catch (e) {} }
  function change(k, d) {
    if (k === 'scope') { scope = scope === 'system' ? 'all' : 'system'; renderMenu(); return; }
    const o = OPT[k], i = o.findIndex((x) => x[0] === SET[k]);
    SET[k] = o[(i + d + o.length) % o.length][0];
    applySettings(); renderMenu();
    JXR.setSettings({ [k]: SET[k] }, scope === 'system');
  }
  function saveLayout(L) { SET.layout = L; JXR.setSettings({ layout: L }, true); }
  function setStyle(d) { const L = layoutOf(); saveLayout({ style: L.style === 'letter' ? 'position' : 'letter', map: {} }); renderMenu(); toast(layoutOf().style === 'letter' ? 'Buttons match the letters on an Xbox controller' : 'Buttons match the original controller\'s shape'); }
  function setStick() { SET.stick = stickMode() === 'analog' ? 'dpad' : 'analog'; JXR.setSettings({ stick: SET.stick }, true); renderMenu(); }
  async function choose() {
    if (view === 'teach') return;
    if (view === 'controls') {
      const id = views.controls()[sel][0];
      if (id === 'back') { view = 'main'; sel = 4; return renderMenu(); }
      if (id === 'layout') { view = 'layout'; sel = 0; return renderMenu(); }
      if (id === 'style') return setStyle(1);
      if (id === 'stick') return setStick();
      if (id === 'teach') return startTeach();
    }
    if (view === 'layout') {
      const id = views.layout()[sel][0];
      if (id === 'back') { view = 'controls'; sel = 0; return renderMenu(); }
      if (id === 'reset') { saveLayout({ style: layoutOf().style, map: {} }); toast('Layout reset'); return renderMenu(); }
      listen = { r: +id.slice(3), ready: false, until: performance.now() + 6000 }; return renderMenu();
    }
    if (view === 'save') { const n = [1, 2, 3][sel]; await saveTo(n); view = 'main'; sel = 1; return renderMenu(); }
    if (view === 'load') { const n = [0, 1, 2, 3][sel]; if (await loadFrom(n)) return closeMenu(); return; }
    if (view === 'ach') return;
    const id = views[view]()[sel][0];
    if (view === 'screen') { if (id === 'back') { view = 'main'; sel = 3; return renderMenu(); } return change(id, 1); }
    if (id === 'resume') return closeMenu();
    if (id === 'save') { view = 'save'; sel = 0; return renderMenu(); }
    if (id === 'load') { view = 'load'; sel = Math.max(0, [0, 1, 2, 3].findIndex((n) => states.some((s) => s.slot === n))); return renderMenu(); }
    if (id === 'screen') { view = 'screen'; sel = 0; return renderMenu(); }
    if (id === 'controls') { view = 'controls'; sel = 0; return renderMenu(); }
    if (id === 'ach') { view = 'ach'; sel = 0; return renderMenu(); }
    if (id === 'restart') { try { EJS_emulator.gameManager.restart(); } catch (e) {} toast('Restarted'); return closeMenu(); }
    if (id === 'quit') { $('menu').innerHTML = '<div class="mSide"><span class="k">SAVING</span><h1>See you soon</h1><p>Going back to JOYRYX…</p></div>'; return quit(); }
  }
  function back() {
    if (teach) return stopTeach('Controller setup stopped');
    if (listen) { listen = null; return renderMenu(); }
    if (view === 'main') return closeMenu();
    const was = view;
    if (was === 'layout') { view = 'controls'; sel = 0; return renderMenu(); }
    view = 'main'; sel = { save: 1, load: 2, screen: 3, controls: 4, ach: 5 }[was] || 0; renderMenu();
  }
  function nav(k) {
    if (!menuOpen) return;
    const grid = view === 'save' || view === 'load', n = count();
    if (k === 'up') sel = grid ? Math.max(0, sel - 2) : (sel - 1 + n) % n;
    else if (k === 'down') sel = grid ? Math.min(n - 1, sel + 2) : (sel + 1) % n;
    else if (k === 'left' || k === 'right') {
      if (grid) sel = Math.max(0, Math.min(n - 1, sel + (k === 'left' ? -1 : 1)));
      else if (view === 'screen') { const id = views.screen()[sel][0]; if (id !== 'back') return change(id, k === 'left' ? -1 : 1); }
      else if (view === 'controls') { const id = views.controls()[sel][0]; if (id === 'style') return setStyle(); if (id === 'stick') return setStick(); return; }
      else return;
    }
    else if (k === 'a') return choose();
    else if (k === 'b') return back();
    renderMenu();
  }
  const TEACH = [[12, 'D-pad up'], [13, 'D-pad down'], [14, 'D-pad left'], [15, 'D-pad right'], [0, 'A (the bottom face button)'], [1, 'B (the right face button)'], [2, 'X (the left face button)'], [3, 'Y (the top face button)'],
    [4, 'the left bumper (LB, L1 or L)'], [5, 'the right bumper (RB, R1 or R)'], [6, 'the left trigger (LT, L2 or ZL)'], [7, 'the right trigger (RT, R2 or ZR)'], [8, 'Select (View, Share, Create or −)'], [9, 'Start (Menu, Options or +)'],
    [10, 'the left stick, pushed in'], [11, 'the right stick, pushed in'], [16, 'Home (the Xbox, PS or Home button)']];
  function startTeach() { teach = { step: 0, key: null, id: null, map: {}, learners: {}, until: performance.now() + 7000 }; view = 'teach'; sel = 0; renderMenu(); }
  function stopTeach(msg) { teach = null; view = 'controls'; sel = 3; renderMenu(); if (msg) toast(msg); }
  function teachTick() {
    const t = performance.now(), pads = JXPads.list();
    if (t > teach.until) { teach.step++; teach.until = t + 7000; if (teach.step >= TEACH.length) return finishTeach(); renderMenu(); return; }
    for (const p of pads) {
      const k = p.index + '|' + p.id; if (teach.key && teach.key !== k) continue;
      const L = teach.learners[k] || (teach.learners[k] = JXPads.learner());
      const bd = L(p); if (!bd) continue;
      teach.key = k; teach.id = p.id;
      teach.map[TEACH[teach.step][0]] = bd; teach.step++; teach.until = t + 7000;
      if (teach.step >= TEACH.length) return finishTeach();
      renderMenu(); return;
    }
    if (Math.floor((teach.until - t) / 1000) !== teach.shown) { teach.shown = Math.floor((teach.until - t) / 1000); renderMenu(); }
  }
  function finishTeach() {
    const id = teach.id, map = teach.map;
    if (!id || !Object.keys(map).length) return stopTeach('Nothing was pressed, so nothing changed');
    const prof = { b: map, n: JXPads.nameOf(id) }, all = Object.assign({}, JXPads.profiles(), { [id]: prof });
    JXPads.setProfiles(all); JXR.setSettings({ pads: { [id]: prof } }, false);
    teach = null; view = 'controls'; sel = 0; renderMenu(); toast(prof.n + ' is set up. Every button now does what it says.');
  }
  $('menu').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; sel = Number(b.dataset.i); choose(); });
  JXR.onMenu(openMenu);

  // keyboard: Esc or F1 pauses; in the menu, arrows / Enter / Backspace
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'F1') { e.preventDefault(); e.stopPropagation(); if (failed) return quit(); if (menuOpen && (view !== 'main' || listen || teach)) return back(); return openMenu(); }
    if (!menuOpen) return;
    const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'a', ' ': 'a', Backspace: 'b' }[e.key];
    if (k) { e.preventDefault(); e.stopPropagation(); nav(k); }
  }, true);

  // controllers: Home, or Select + Start held together, opens the menu; the menu is driven by the D-pad, stick, A and B
  // of any controller. In the game, each player's controller (see pads.js) presses that console's buttons through the
  // layout above. A direction moves one step per press in menus; held, it repeats at a steady pace.
  let prevB = [], comboSince = 0, comboUsed = false, padCount = -1;
  const held = {}, FIRST = 380, NEXT = 120;
  const sent = [{}, {}, {}, {}];
  function gm() { try { return EJS_emulator && EJS_emulator.gameManager; } catch (e) { return null; } }
  function sendVal(pl, r, val) { if ((sent[pl][r] || 0) === val) return; sent[pl][r] = val; const g = gm(); if (g) { try { g.simulateInput(pl, r, val); } catch (e) {} } }
  function releaseAll() { for (let pl = 0; pl < 4; pl++) for (const r of Object.keys(sent[pl])) if (sent[pl][r]) sendVal(pl, +r, 0); }
  function feed(pads) {
    const pl = JXPads.assign(pads), A = 0x7fff, stick = stickMode();
    for (let n = 0; n < 4; n++) {
      const mine = pads.filter((x) => pl[x.key] === n);
      if (!mine.length) { for (const r of Object.keys(sent[n])) if (sent[n][r]) sendVal(n, +r, 0); continue; }
      const c = JXPads.merged(mine); let rx = 0, ry = 0;
      for (const x of mine) { if (Math.abs(x.rx) > Math.abs(rx)) rx = x.rx; if (Math.abs(x.ry) > Math.abs(ry)) ry = x.ry; }
      const out = {};
      for (const r of SCHEME_IDS) { const src = srcFor(r); out[r] = src != null && src >= 0 && c.v[src] > 0.5 ? 1 : 0; }
      if (stick === 'dpad') { if (c.ly < -0.5) out[4] = 1; if (c.ly > 0.5) out[5] = 1; if (c.lx < -0.5) out[6] = 1; if (c.lx > 0.5) out[7] = 1; }
      const lx = stick === 'analog' ? c.lx : 0, ly = stick === 'analog' ? c.ly : 0;
      out[16] = lx > 0 ? Math.round(lx * A) : 0; out[17] = lx < 0 ? Math.round(-lx * A) : 0; out[18] = ly > 0 ? Math.round(ly * A) : 0; out[19] = ly < 0 ? Math.round(-ly * A) : 0;
      out[20] = rx > 0 ? Math.round(rx * A) : 0; out[21] = rx < 0 ? Math.round(-rx * A) : 0; out[22] = ry > 0 ? Math.round(ry * A) : 0; out[23] = ry < 0 ? Math.round(-ry * A) : 0;
      for (const r in out) sendVal(n, +r, out[r]);
    }
  }
  function poll() {
    const pads = JXPads.readAll(), m = JXPads.merged(pads), b = m.b, t = performance.now();
    JXPads.assign(pads);
    if (pads.length !== padCount) {
      if (padCount >= 0 && started) {
        if (pads.length > padCount) { const nw = pads[pads.length - 1]; toast(JXPads.nameOf(nw.id) + ' connected' + (nw.known ? '' : ' · buttons mixed up? Pause › Controls › Set up my controller')); }
        else toast('A controller disconnected');
      }
      padCount = pads.length; if (menuOpen && view === 'controls') renderMenu();
    }
    const dir = { up: b[12] || m.ly < -0.6, down: b[13] || m.ly > 0.6, left: b[14] || m.lx < -0.6, right: b[15] || m.lx > 0.6 };
    const hit = (i) => b[i] && !prevB[i];
    if (teach) { teachTick(); prevB = b; requestAnimationFrame(poll); return; }
    if (listen) {
      const any = b.findIndex((x, i) => x && i < 16);
      if (!listen.ready) { if (any < 0) listen.ready = true; }
      else if (any >= 0) {
        const L = layoutOf(), map = Object.assign({}, L.map), r = listen.r, old = srcFor(r);
        const other = SCHEME.map((x) => x[0]).find((q) => q !== r && srcFor(q) === any);
        map[r] = any; if (other != null) map[other] = old;
        saveLayout({ style: L.style, map }); listen = null; renderMenu();
        toast(SCHEME.find((x) => x[0] === r)[1] + ' is now ' + PADNAME[any] + (other != null ? ' (swapped)' : ''));
      }
      if (listen && t > listen.until) { listen = null; renderMenu(); toast('Not changed'); }
      prevB = b; requestAnimationFrame(poll); return;
    }
    if (hit(16)) { if (failed) quit(); else openMenu(); }
    if (menuOpen) {
      releaseAll();
      for (const d of ['up', 'down', 'left', 'right']) {
        if (!dir[d]) { held[d] = 0; continue; }
        if (!held[d]) { held[d] = t + FIRST; nav(d); }
        else if (t >= held[d]) { held[d] = t + NEXT; if (d === 'up' || d === 'down') nav(d); }
      }
      if (hit(0)) nav('a'); else if (hit(1)) nav('b'); else if (hit(9) && !b[8]) closeMenu();
    } else {
      for (const d in held) held[d] = 0;
      if (failed && (hit(1) || hit(0))) quit();
      if (started) feed(pads);
    }
    prevB = b;
    if (b[8] && b[9]) { if (!comboSince) comboSince = t; if (!comboUsed && t - comboSince > 450) { comboUsed = true; openMenu(); } }
    else { comboSince = 0; comboUsed = false; }
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);

  let tt;
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 2600); }
})();
