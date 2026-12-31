// JOYRYX welcome tour. Shown once to new users after the startup intro (and after controller setup, if that comes up).
// It can be skipped at any point with X, and replayed from Settings › About › Welcome tour.
// Everything is drawn with HTML, CSS and inline SVG, so it follows the current theme's colors.
(function () {
  'use strict';
  const J = window.JX; if (!J) return;
  const { S, esc } = J;
  const P = () => J.P;
  const g = (k) => J.glyph(k);
  const letter = (k) => { const m = /<span[^>]*>([^<]*)<\/span>/.exec(J.glyph(k)); return m ? m[1] : k.toUpperCase(); };
  const key = (t) => '<span class="tk">' + esc(t) + '</span>';
  const btn = (k) => (['a', 'b', 'x', 'y'].includes(k) ? g(k) : key({ view: 'View', menu: 'Menu', lb: 'LB', rb: 'RB', lbrb: 'LB / RB', guide: 'Guide' }[k] || k));

  // ---------- scenes ----------
  const tiles = (n, cls) => Array.from({ length: n }, (_, i) => '<i class="' + (cls || 'tt') + ' c' + (i % 6) + '" style="--i:' + i + '"></i>').join('');

  function padSvg() {
    const L = { a: letter('a'), b: letter('b'), x: letter('x'), y: letter('y') };
    const face = (k, cx, cy) => '<g class="pb pb-' + k + '"><circle cx="' + cx + '" cy="' + cy + '" r="21"/><text x="' + cx + '" y="' + (cy + 7) + '">' + esc(L[k]) + '</text></g>';
    return '<svg class="padSvg" viewBox="0 0 600 380" aria-hidden="true">' +
      '<g class="pb pb-lb"><rect x="118" y="38" width="130" height="30" rx="15"/><text x="183" y="59" class="sm">LB</text></g>' +
      '<g class="pb pb-rb"><rect x="352" y="38" width="130" height="30" rx="15"/><text x="417" y="59" class="sm">RB</text></g>' +
      '<path class="padBody" d="M150 70H450C520 70 560 110 575 180L595 290C605 340 570 372 530 357C500 346 480 312 455 287H145C120 312 100 346 70 357C30 372-5 340 5 290L25 180C40 110 80 70 150 70Z"/>' +
      '<circle class="stick" cx="172" cy="168" r="36"/><circle class="stickTop" cx="172" cy="168" r="22"/>' +
      '<circle class="stick" cx="372" cy="250" r="32"/><circle class="stickTop" cx="372" cy="250" r="19"/>' +
      '<path class="dpad" d="M218 222h28v-28h24v28h28v24h-28v28h-24v-28h-28z"/>' +
      '<g class="pb pb-view"><rect x="248" y="140" width="34" height="18" rx="9"/></g>' +
      '<g class="pb pb-menu"><rect x="318" y="140" width="34" height="18" rx="9"/></g>' +
      '<circle class="home" cx="300" cy="200" r="15"/>' +
      face('y', 452, 128) + face('x', 410, 170) + face('b', 494, 170) + face('a', 452, 212) +
      '</svg>';
  }
  // Real controller photos (Wikimedia Commons: "DualSense Edge Controller" by Sonson2, CC0; "Microsoft-Xbox-One-controller"
  // by Evan-Amos, public domain). Hotspots are in each photo's own pixels, so the glow lands on the real buttons.
  const PHOTOS = {
    ps: { src: 'img/pads/dualsense.jpg', w: 960, h: 631, name: 'PlayStation',
      spots: { a: [739, 219, 30], b: [798, 161, 30], x: [676, 159, 30], y: [735, 101, 30], view: [279, 72, 22, 'pill'], menu: [669, 72, 22, 'pill'], lb: [222, 34, 70, 'bumper'], rb: [724, 34, 70, 'bumper'] } },
    xb: { src: 'img/pads/xbox.jpg', w: 960, h: 872, name: 'Xbox',
      spots: { a: [656, 237, 29], b: [680, 172, 29], x: [580, 195, 29], y: [604, 128, 29], view: [381, 258, 21], menu: [493, 225, 21], lb: [178, 178, 64, 'bumper', -32], rb: [548, 62, 64, 'bumper', -6] } }
  };
  function padPhotos() {
    const first = letter('a') === '✕' ? 'ps' : 'xb', order = first === 'ps' ? ['ps', 'xb'] : ['xb', 'ps'];
    const BOX = 960 / 720; // the stage is 4:3
    const layer = (id, i) => {
      const P = PHOTOS[id], r = P.w / P.h;
      const size = r >= BOX ? 'width:100%;height:' + (BOX / r * 100).toFixed(2) + '%' : 'height:100%;width:' + (r / BOX * 100).toFixed(2) + '%';
      const spot = (k) => {
        const [x, y, rad, shape, rot] = P.spots[k];
        const body = shape === 'bumper' ? '<rect x="' + (x - rad) + '" y="' + (y - rad * .3) + '" width="' + rad * 2 + '" height="' + rad * .6 + '" rx="' + rad * .3 + '"' + (rot ? ' transform="rotate(' + rot + ' ' + x + ' ' + y + ')"' : '') + '/>'
          : shape === 'pill' ? '<rect x="' + (x - rad * .7) + '" y="' + (y - rad) + '" width="' + rad * 1.4 + '" height="' + rad * 2 + '" rx="' + rad * .7 + '"/>'
          : '<circle cx="' + x + '" cy="' + y + '" r="' + rad + '"/>';
        return '<g class="hs pb-' + k + '">' + body + '</g>';
      };
      return '<div class="ppL ppL' + i + '"><div class="ppCard" style="' + size + '"><img src="' + P.src + '" alt="' + P.name + ' controller" draggable="false">' +
        '<svg viewBox="0 0 ' + P.w + ' ' + P.h + '" aria-hidden="true">' + ['lb', 'rb', 'view', 'menu', 'y', 'x', 'b', 'a'].map(spot).join('') + '</svg>' +
        '<span class="ppName">' + P.name + '</span></div></div>';
    };
    return '<div class="padPhotos">' + order.map(layer).join('') + '</div>';
  }
  const PAD_ITEMS = [['a', 'Select · Play'], ['b', 'Back'], ['view', 'Open the Guide'], ['menu', 'Quick Tune'], ['lbrb', 'Switch pages'], ['y', 'Favorite'], ['x', 'More actions']];

  const SCENES = {
    welcome: () => '<div class="sc scWelcome">' +
      '<div class="orbit">' + tiles(8, 'ot') + '</div>' +
      '<div class="halo"></div><div class="wLock"><img src="' + J.BRAND.logo + '" alt="JOYRYX"></div></div>',
    controller: () => '<div class="sc scPad"><div class="padWrap photo">' + padPhotos() + '</div><div class="padLegend">' +
      PAD_ITEMS.map(([k, t], i) => '<span class="pl pl-' + k + '" style="--i:' + i + '">' + btn(k) + '<b>' + esc(t) + '</b></span>').join('') + '</div></div>',
    home: () => '<div class="sc scHome"><div class="mock">' +
      '<div class="mTop"><span class="mLogo"></span><span class="mPills"><i class="on"></i><i></i><i></i><i></i><i></i></span><span class="mClock"></span></div>' +
      '<div class="mHero"><span class="mKick"></span><span class="mTitle"></span><span class="mMeta"></span><span class="mBtns"><i class="mPlay">' + g('a') + 'Play</i><i class="mGhost"></i></span></div>' +
      '<div class="mLbl"></div><div class="mRow">' + tiles(5, 'mCard') + '<span class="mRing"></span></div>' +
      '<div class="mDock"><i>Library</i><i>Store</i><i>Friends</i><i>Emulators</i></div>' +
      '<div class="mLaunch">' + tiles(6, 'mDot') + '</div></div></div>',
    pages: () => {
      const P8 = [['Discover', 'What to play next, picked from your library'], ['Playroom', 'Couch multiplayer and game nights'], ['My Journey', 'Play time, recaps and your backlog'], ['Command', 'Your PC: performance, sound, Bluetooth'], ['Workshop', 'Themes, plugins and your layout'], ['Arcade', 'Retro and emulated games'], ['Social Hub', 'Friends, parties and invites']];
      return '<div class="sc scPages"><div class="tbar"><i style="--i:0">Home</i>' + P8.map(([t], i) => '<i style="--i:' + (i + 1) + '">' + esc(t) + '</i>').join('') + '</div>' +
        '<div class="pgList">' + P8.map(([t, d], i) => '<div class="pgI" style="--i:' + i + '"><b>' + esc(t) + '</b><span>' + esc(d) + '</span></div>').join('') + '</div></div>';
    },
    library: () => {
      const L = ['Steam', 'Epic', 'GOG', 'Xbox', 'EA', 'Ubisoft', 'Battle.net'];
      return '<div class="sc scLib"><div class="lnCol">' + L.map((t, i) => '<span class="ln" style="--i:' + i + '">' + esc(t) + '</span>').join('') + '</div>' +
        '<svg class="flow" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + L.map((_, i) => '<path style="--i:' + i + '" d="M0 ' + (8 + i * 14) + ' C45 ' + (8 + i * 14) + ' 55 50 100 50"/>').join('') + '</svg>' +
        '<div class="libGrid"><span class="lgHead">ALL GAMES</span>' + tiles(12, 'lg') + '</div></div>';
    },
    detail: () => '<div class="sc scDetail"><div class="dBanner"><span class="dShine"></span></div><div class="dBody">' +
      '<span class="dLogo"></span><span class="dMeta">42 h played · last played yesterday</span>' +
      '<div class="dBtns"><i class="dPlay">' + g('a') + 'Play</i><i class="dChip">Game profile · Performance</i></div>' +
      '<div class="dRow"><i>Power plan<b>High performance</b></i><i>Volume<b>80%</b></i><i>' + key('Menu') + 'Banner &amp; logo</i></div></div></div>',
    guide: () => {
      const I = ['Friends', 'Quick Tune', 'Screenshot', 'Perf HUD', 'Discord', 'Desktop', 'Rest mode', 'Power'];
      return '<div class="sc scGuide"><div class="gGame"><span class="gHud"><b>CPU 38%</b><b>GPU 71%</b><b>RAM 9.2 GB</b></span></div>' +
        '<div class="gPanel"><span class="gCtx">GUIDE · IN GAME · 1:12:40</span>' + I.map((t, i) => '<span class="gi' + (i === 1 ? ' on' : '') + '" style="--i:' + i + '"><i></i>' + esc(t) + '</span>').join('') + '</div></div>';
    },
    tune: () => {
      const T = [['Game Mode on', 1], ['Hardware GPU scheduling', 1], ['Turn off background apps', 0], ['Turn off telemetry', 1], ['High performance power', 0]];
      return '<div class="sc scTune"><div class="tuneDim"></div><div class="tunePanel"><span class="tpHead">QUICK TUNE</span><span class="tpTabs"><i class="on">Performance</i><i>Gaming</i><i>Privacy</i><i>Debloat</i><i>Power</i></span>' +
        T.map(([t, on], i) => '<span class="tr' + (on ? ' flip' : '') + '" style="--i:' + i + '"><b>' + esc(t) + '</b><i class="sw"></i></span>').join('') +
        '<span class="tpSafe"><i></i>Restore point created first</span><span class="tpApply">' + g('y') + 'Apply</span></div></div>';
    },
    arcade: () => '<div class="sc scArcade"><div class="romFolder"><i></i><b>ROMs</b></div><div class="carts">' + tiles(6, 'cart') + '</div>' +
      '<div class="shelf"><span class="shHead">ARCADE</span><div class="shRow">' + tiles(6, 'sh') + '</div></div>' +
      '<div class="arcChips"><i>RetroArch</i><i>Save states</i><i>BIOS check</i><i>Per-system layouts</i></div></div>',
    couch: () => '<div class="sc scCouch"><div class="phone"><span class="qr">' + Array.from({ length: 49 }, (_, i) => '<i' + ([0, 1, 2, 7, 9, 14, 15, 16, 4, 5, 6, 11, 13, 18, 19, 20, 28, 29, 30, 35, 37, 42, 43, 44, 24, 10, 22, 26, 32, 38, 40, 46, 33].includes(i) ? ' class="on"' : '') + '></i>').join('') + '</span><b>Phone remote</b></div>' +
      '<div class="friends">' + ['Online · in Rocket League', 'Online', 'In a party', 'Away'].map((t, i) => '<span class="fr" style="--i:' + i + '"><i class="av c' + i + '"></i><span><b></b><small>' + esc(t) + '</small></span><em class="' + (i === 3 ? 'away' : '') + '"></em></span>').join('') + '</div>' +
      '<div class="guest"><i></i>Guest mode<small>games only · passcode to exit</small></div></div>',
    yours: () => '<div class="sc scYours"><div class="ycard"><span class="yBar"></span><span class="yTitle"></span><span class="yLine"></span><span class="yBtn"></span></div>' +
      '<div class="swatches">' + ['#FF6542', '#59C8FF', '#C792FF', '#5CF2C4', '#FFCB70'].map((c, i) => '<i style="--c:' + c + ';--i:' + i + '"></i>').join('') + '</div>' +
      '<div class="addons">' + ['Theme', 'Plugin', 'Background', 'Layout'].map((t, i) => '<span style="--i:' + i + '">' + esc(t) + '</span>').join('') + '</div></div>',
    console: () => '<div class="sc scConsole"><div class="tv"><div class="tvScreen"><img src="' + J.BRAND.logo + '" alt="JOYRYX"><span class="tvBar"><i></i></span></div><span class="tvStand"></span></div>' +
      '<div class="cRows"><span class="cr"><b>Start JOYRYX when I sign in</b><i class="sw on"></i></span><span class="cr"><b>Keep JOYRYX in front</b><i class="sw on"></i></span>' +
      '<span class="cr keys">' + key('Ctrl') + '+' + key('Alt') + '+' + key('R') + '<b>Back to JOYRYX</b></span><span class="cr keys">' + key('Alt') + '+' + key('F4') + '<b>Emergency exit</b></span></div></div>',
    done: () => '<div class="sc scDone"><div class="burst">' + Array.from({ length: 18 }, (_, i) => '<i style="--i:' + i + '"></i>').join('') + '</div>' +
      '<div class="halo"></div><div class="wLock"><img src="' + J.BRAND.logo + '" alt="JOYRYX"></div><div class="doneTip"><b>Watch it again anytime</b><span>Settings › About › Welcome tour</span></div></div>'
  };

  // ---------- steps ----------
  const STEPS = [
    { scene: 'welcome', kick: 'Welcome to JOYRYX', title: 'Your PC, now a console.', body: 'JOYRYX turns a Windows gaming PC into a controller-first console: every game from every launcher in one place, made for the couch and the TV. This tour takes about two minutes.', keys: [['a', 'Start the tour'], ['x', 'Skip tour']] },
    { scene: 'controller', kick: 'The basics', title: 'Everything works with a controller', body: 'Move with the D-pad or the left stick. The bar at the bottom of the screen always shows what each button does right now, so you never have to guess.', note: 'No controller? Arrow keys, Enter and Esc work too.' },
    { scene: 'home', kick: 'Home', title: 'Your dashboard', body: 'Home is the heart of JOYRYX. Your featured game sits at the top with Play and details. Below it are Jump back in for recent games, shortcuts to Library, Store, Friends and Emulators, and your launchers.', keys: [['a', 'Play'], ['y', 'Favorite']] },
    { scene: 'pages', kick: 'Pages', title: 'Seven more pages, one button away', body: 'Press LB or RB on Home to move between pages. Each one is built for a different part of gaming, from picking what to play to tuning your PC.', keys: [['lbrb', 'Switch pages']] },
    { scene: 'library', kick: 'Library', title: 'Every launcher, one library', body: 'JOYRYX finds the games you have installed from Steam, Epic, GOG, Xbox, EA, Ubisoft and Battle.net and brings them together with artwork. In the Library, LB and RB jump between launchers.', note: 'Installed something new? Settings › About › Refresh library.' },
    { scene: 'detail', kick: 'Game pages', title: 'Everything about a game', body: 'Press A on any game to open its page. Play it, see your play time, and pick a game profile that sets the power plan and volume just for that game. Press Menu to change its banner and logo.', keys: [['a', 'Open a game'], ['menu', 'Banner & logo']] },
    { scene: 'guide', kick: 'The Guide', title: 'Your menu, anywhere', body: 'Hold the middle button and press the bottom button to open the Guide from anywhere, even in the middle of a game: PS + ✕ on PlayStation, Xbox button + A on Xbox, Home + B on Nintendo-style controllers. Inside JOYRYX, View opens it too.', note: 'The Guide has friends, screenshots, the performance HUD, Discord, the desktop and rest mode.', keys: [['view', 'Guide'], ['x', 'End game']] },
    { scene: 'tune', kick: 'Quick Tune', title: 'Tune Windows from the couch', body: 'Press Menu for Quick Tune: performance, gaming, privacy, debloat and power tweaks. Nothing changes until you press Apply, and JOYRYX makes a Windows restore point first so you can always go back.', keys: [['menu', 'Quick Tune'], ['y', 'Apply']] },
    { scene: 'arcade', kick: 'Emulators & Arcade', title: 'Your retro collection, ready to play', body: 'JOYRYX has a retro console built in. Add your own game files on the Arcade page, pick a console, then a game, and it plays full screen with console art in the black bars. Save states and a BIOS checker are built in.', note: 'JOYRYX never downloads games or BIOS files for you.' },
    { scene: 'couch', kick: 'Couch & friends', title: 'Made for playing together', body: 'See which Steam friends are online and jump into their games. Use your phone as a remote, start a Game Night in Playroom, or turn on Guest mode so friends can play without changing your settings.', note: 'Friends need a free Steam Web API key: Settings › Account.' },
    { scene: 'yours', kick: 'Make it yours', title: 'Themes, plugins and backgrounds', body: 'Change the accent color, set a picture, GIF, video or animated background, and install themes and plugins from Add-ons. You can make your own and share them, too.', note: 'Find it all on the Workshop page or in the Guide › Themes & plugins.' },
    { scene: 'console', kick: 'Console mode', title: 'Boot straight into JOYRYX', body: 'Turn on Start JOYRYX when I sign in (Settings › Console mode) and your PC starts up like a console. Need Windows? Pick Desktop in the Guide, then come back with Home + the bottom button, or Ctrl+Alt+R.', note: 'If anything gets stuck, Alt+F4 closes JOYRYX and Ctrl+Shift+Esc opens Task Manager.' },
    { scene: 'done', kick: 'You\'re all set', title: 'Let\'s play.', body: 'That\'s everything you need to get started. The rest is yours to explore.' }
  ];

  // ---------- overlay ----------
  const T = { active: false, step: 0, dir: 1, first: false };
  const still = () => J.reducedMotion();

  function stepHtml(i) {
    const s = STEPS[i];
    const keys = (s.keys || []).map(([k, t]) => '<span class="tKey">' + btn(k) + esc(t) + '</span>').join('');
    return '<div class="tStep" data-step="' + i + '">' +
      '<div class="tText"><span class="tKick"><i></i>' + esc(s.kick) + '</span><h1>' + esc(s.title) + '</h1><p>' + esc(s.body) + '</p>' +
      (keys ? '<div class="tKeys">' + keys + '</div>' : '') + (s.note ? '<div class="tNote"><i></i>' + esc(s.note) + '</div>' : '') + '</div>' +
      '<div class="tStage">' + SCENES[s.scene]() + '</div></div>';
  }
  function navHtml(i) {
    const last = i === STEPS.length - 1;
    return '<div class="tProg">' + STEPS.map((_, n) => '<i class="' + (n < i ? 'done' : n === i ? 'on' : '') + '"></i>').join('') + '</div>' +
      '<div class="tBtns">' + (i > 0 ? '<button class="btn ghost" data-t="back">' + g('b') + 'Back</button>' : '') +
      '<button class="btn primary" data-t="next">' + g('a') + (i === 0 ? 'Start the tour' : last ? 'Start playing' : 'Next') + '</button></div>';
  }
  function render() {
    const i = T.step;
    return '<div class="tour' + (still() ? ' calm' : '') + '" id="tourEl">' +
      '<div class="tBg"><span class="stripes"></span><span class="tb1"></span><span class="tb2"></span><span class="grid"></span></div>' +
      '<header class="tTop"><img src="' + J.BRAND.logoMono + '" alt="JOYRYX"><span class="tLbl">WELCOME TOUR</span><span class="tCount" id="tCount">' + count(i) + '</span>' +
      '<button class="tSkip' + (i === STEPS.length - 1 ? ' gone' : '') + '" id="tSkip" data-t="skip">' + g('x') + 'Skip tour</button></header>' +
      '<main class="tMain" id="tMain">' + stepHtml(i) + '</main>' +
      '<footer class="tFoot" id="tFoot">' + navHtml(i) + '</footer></div>';
  }
  const count = (i) => String(i + 1).padStart(2, '0') + ' <span>/ ' + String(STEPS.length).padStart(2, '0') + '</span>';

  function go(to) {
    if (to < 0 || to >= STEPS.length || to === T.step) return;
    T.dir = to > T.step ? 1 : -1; T.step = to;
    const main = document.getElementById('tMain'), foot = document.getElementById('tFoot'), c = document.getElementById('tCount');
    if (!main) { J.renderAll(); return; }
    const tmp = document.createElement('div'); tmp.innerHTML = stepHtml(to);
    const nu = tmp.firstElementChild;
    if (still()) { main.innerHTML = ''; main.appendChild(nu); }
    else {
      // every step still on screen slides out, even when buttons are pressed quickly
      [...main.children].forEach((old) => {
        if (old.classList.contains('leaving')) { old.remove(); return; }
        old.classList.add('leaving', T.dir > 0 ? 'outL' : 'outR'); setTimeout(() => old.remove(), 420);
      });
      nu.classList.add(T.dir > 0 ? 'inR' : 'inL');
      main.appendChild(nu);
    }
    foot.innerHTML = navHtml(to); c.innerHTML = count(to);
    const sk = document.getElementById('tSkip'); if (sk) sk.classList.toggle('gone', to === STEPS.length - 1);
    J.renderHints();
  }
  function open(step, first) {
    T.active = true; T.step = step || 0; T.first = !!first;
    J.openOv({ type: 'tour' });
  }
  function finish(skipped) {
    T.active = false;
    P().tourDone = true; J.saveP();
    const el = document.getElementById('tourEl');
    const close = () => { if (S.ov && S.ov.type === 'tour') J.closeOv(); };
    if (el && !still()) { el.classList.add('out'); setTimeout(close, 380); } else close();
    if (skipped) J.toast('Tour skipped · watch it anytime in Settings › About › Welcome tour', 6000);
    else J.toast('Enjoy JOYRYX. The tour is in Settings › About whenever you want it.', 5000);
  }
  function press(k) {
    const last = T.step === STEPS.length - 1;
    if ((k === 'x' && !last) || (k === 'b' && T.step === 0)) { J.sfx('back'); finish(true); return; }
    if (k === 'a' || k === 'right' || k === 'rb' || k === 'down') { if (last) { if (k === 'a') { J.sfx('ok'); finish(false); } return; } J.sfx('move'); go(T.step + 1); return; }
    if (k === 'b' || k === 'left' || k === 'lb' || k === 'up') { J.sfx('back'); go(T.step - 1); }
  }
  function after(o, el) {
    el.onclick = (e) => {
      const b = e.target.closest('[data-t]'); if (!b || !S.ov || S.ov.type !== 'tour') return;
      ({ next: () => press('a'), back: () => press('b'), skip: () => press('x') })[b.dataset.t]();
    };
  }
  function hints() {
    const last = T.step === STEPS.length - 1;
    return [['◀▶', 'Move'], ['a', T.step === 0 ? 'Start' : last ? 'Start playing' : 'Next']].concat(T.step > 0 ? [['b', 'Back']] : []).concat(last ? [] : [['x', 'Skip tour']]);
  }

  J.registerOverlay('tour', { render, press, after, keep: true, hints, cover: true, noGuide: true });

  // Show it to new users once nothing else is on screen (the intro, controller setup and the button-combo question
  // come first). If one of those interrupts the tour, it comes back at the same step.
  let tries = 0;
  setInterval(() => {
    const free = !S.ov && !S.panel && !S.sheet && !document.getElementById('boot') && document.hasFocus();
    if (T.active) { if (free) J.openOv({ type: 'tour' }); return; }
    if (P().tourDone || !free) return;
    if (J.freshUser) { if (++tries >= 2) open(0, true); }
    else if (!P().tourOffered) { P().tourOffered = true; J.saveP(); J.toast('New in JOYRYX: a welcome tour. Find it in Settings › About › Welcome tour.', 7000); }
  }, 700);

  window.JXT = { start: (n) => open(n || 0, false), steps: STEPS.length, get state() { return Object.assign({}, T); } };
})();
