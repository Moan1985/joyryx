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
    screen: () => [['bezel', 'Bars beside the game'], ['look', 'Picture'], ['size', 'Shape'], ['scope', 'Remember for'], ['back', 'Done']]
  };
  function label(k) { if (k === 'scope') return scope === 'system' ? SY.t + ' games' : 'All systems'; const o = OPT[k].find((x) => x[0] === SET[k]); return o ? o[1] : ''; }
  function renderMenu() {
    const m = $('menu');
    const side = '<div class="mSide"><span class="k">PAUSED · ' + esc(SY.t.toUpperCase()) + '</span><h1>' + esc(G.title) + '</h1><p>' + esc(view === 'screen' ? 'Left and right change a setting. It shows straight away.' : view === 'save' ? 'Pick a slot to save in. Saving over a slot replaces it.' : view === 'load' ? 'Pick a save to go back to.' : view === 'controls' ? 'Your controller works like the console\'s own.' : 'Your game is paused.') + '</p></div>';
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
    } else if (view === 'controls') {
      list = '<div class="ctl"><b>Pause</b><span>Home, or hold Select + Start</span><b>Move</b><span>D-pad or left stick</span><b>Buttons</b><span>A, B, X, Y and the shoulder buttons match the console\'s</span><b>Start / Select</b><span>Menu / View on Xbox-style controllers</span><b>Keyboard</b><span>Arrows, X, Z, A, S, Enter, Shift · Esc pauses</span></div><button class="mi on" data-i="0" style="margin-top:3vh">Back</button>';
    } else {
      const items = views[view]();
      list = items.map(([id, t, sub], i) => '<button class="mi' + (i === sel ? ' on' : '') + (id === 'quit' ? ' danger' : '') + '" data-i="' + i + '">' + esc(t) + (OPT[id] || id === 'scope' ? '<span class="val">' + esc(label(id)) + '</span>' : sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>').join('') +
        '<div class="mHint"><kbd>A</kbd> choose · <kbd>B</kbd> ' + (view === 'main' ? 'resume' : 'back') + (view === 'screen' ? ' · <kbd>◀ ▶</kbd> change' : '') + '</div>';
    }
    m.innerHTML = side + '<div class="mList">' + list + '</div>';
  }
  function count() { return view === 'save' ? 3 : view === 'load' ? 4 : view === 'controls' ? 1 : view === 'ach' ? ACH.items.length : views[view]().length; }
  async function openMenu() {
    if (!started) { if (failed) quit(); return; }
    if (menuOpen) return closeMenu();
    menuOpen = true; view = 'main'; sel = 0;
    lastShot = await shot();
    try { EJS_emulator.pause(); } catch (e) {}
    states = await JXR.states();
    $('menu').hidden = false; renderMenu();
  }
  function closeMenu() { menuOpen = false; $('menu').hidden = true; try { EJS_emulator.play(); } catch (e) {} }
  function change(k, d) {
    if (k === 'scope') { scope = scope === 'system' ? 'all' : 'system'; renderMenu(); return; }
    const o = OPT[k], i = o.findIndex((x) => x[0] === SET[k]);
    SET[k] = o[(i + d + o.length) % o.length][0];
    applySettings(); renderMenu();
    JXR.setSettings({ [k]: SET[k] }, scope === 'system');
  }
  async function choose() {
    if (view === 'save') { const n = [1, 2, 3][sel]; await saveTo(n); view = 'main'; sel = 1; return renderMenu(); }
    if (view === 'load') { const n = [0, 1, 2, 3][sel]; if (await loadFrom(n)) return closeMenu(); return; }
    if (view === 'controls') { view = 'main'; sel = 4; return renderMenu(); }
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
  function back() { if (view === 'main') return closeMenu(); const was = view; view = 'main'; sel = { save: 1, load: 2, screen: 3, controls: 4, ach: 5 }[was] || 0; renderMenu(); }
  function nav(k) {
    if (!menuOpen) return;
    const grid = view === 'save' || view === 'load', n = count();
    if (k === 'up') sel = grid ? Math.max(0, sel - 2) : (sel - 1 + n) % n;
    else if (k === 'down') sel = grid ? Math.min(n - 1, sel + 2) : (sel + 1) % n;
    else if (k === 'left' || k === 'right') { if (grid) sel = Math.max(0, Math.min(n - 1, sel + (k === 'left' ? -1 : 1))); else if (view === 'screen') { const id = views.screen()[sel][0]; if (id !== 'back') return change(id, k === 'left' ? -1 : 1); } else return; }
    else if (k === 'a') return choose();
    else if (k === 'b') return back();
    renderMenu();
  }
  $('menu').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; sel = Number(b.dataset.i); choose(); });
  JXR.onMenu(openMenu);

  // keyboard: Esc or F1 pauses; in the menu, arrows / Enter / Backspace
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'F1') { e.preventDefault(); e.stopPropagation(); if (failed) return quit(); if (menuOpen && view !== 'main') return back(); return openMenu(); }
    if (!menuOpen) return;
    const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'a', ' ': 'a', Backspace: 'b' }[e.key];
    if (k) { e.preventDefault(); e.stopPropagation(); nav(k); }
  }, true);

  // controllers: Home, or Select + Start held together, opens the menu; the menu is driven by the D-pad, stick, A and B.
  // Every connected controller is merged into one: Windows often shows the same pad twice (a PlayStation pad plus
  // Steam's virtual copy, or the same pad through two drivers), and counting each copy made the menu skip items.
  // A direction moves one step per press; held, it repeats at a steady pace.
  let prevB = [], comboSince = 0, comboUsed = false;
  const held = {}, FIRST = 380, NEXT = 120;
  function merged() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    const b = [], dir = { up: false, down: false, left: false, right: false };
    for (const p of pads) {
      p.buttons.forEach((x, i) => { if (x && x.pressed) b[i] = true; });
      const ax = p.axes || [];
      if (ax[1] < -0.6) dir.up = true; if (ax[1] > 0.6) dir.down = true; if (ax[0] < -0.6) dir.left = true; if (ax[0] > 0.6) dir.right = true;
    }
    if (b[12]) dir.up = true; if (b[13]) dir.down = true; if (b[14]) dir.left = true; if (b[15]) dir.right = true;
    return { b, dir };
  }
  function poll() {
    const { b, dir } = merged(), t = performance.now();
    const hit = (i) => b[i] && !prevB[i];
    if (hit(16)) { if (failed) quit(); else openMenu(); }
    if (menuOpen) {
      for (const d of ['up', 'down', 'left', 'right']) {
        if (!dir[d]) { held[d] = 0; continue; }
        if (!held[d]) { held[d] = t + FIRST; nav(d); }
        else if (t >= held[d]) { held[d] = t + NEXT; if (d === 'up' || d === 'down') nav(d); }
      }
      if (hit(0)) nav('a'); else if (hit(1)) nav('b'); else if (hit(9) && !b[8]) closeMenu();
    } else { for (const d in held) held[d] = 0; if (failed && (hit(1) || hit(0))) quit(); }
    prevB = b;
    if (b[8] && b[9]) { if (!comboSince) comboSince = t; if (!comboUsed && t - comboSince > 450) { comboUsed = true; openMenu(); } }
    else { comboSince = 0; comboUsed = false; }
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);

  let tt;
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 2600); }
})();
