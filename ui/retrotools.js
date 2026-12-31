/* JOYRYX Retro tools, all driven by the controller:
   - the Scraper: finds box art, screenshots, title screens and logos for your retro games (like Batocera's)
   - Pick art: choose the right box yourself from the closest matches, or search by name
   - PlayStation 2 setup: get PCSX2 (the free PS2 emulator) and your PS2 BIOS in place
   - Add BIOS files: pick a folder or USB stick and JOYRYX copies every BIOS it recognises */
(function () {
  'use strict';
  const J = window.JX; if (!J) return;
  const { R, S, esc, svg, glyph, toast, sfx } = J;
  const ren = () => J.renderOverlay();
  const fu = (u) => (!u ? '' : /^(https?|file|data):/i.test(u) ? u : J.fileUrl(u));
  const I = { scan: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M4 12h16', box: 'M4 4h16v16H4zM4 9h16', shot: 'M3 5h18v14H3zM3 15l5-4 4 3 3-2 6 5', title: 'M4 5h16M7 5v14M12 9h8M12 13h8M12 17h5', logo: 'M4 15c2-6 6-9 8-9s2 3 0 6-6 3-6 3M14 6l6 12', disc: 'M12 3a9 9 0 1 0 .01 0zM12 10a2 2 0 1 0 .01 0z', chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', check: 'M5 12l5 5 9-10' };
  const gameRef = (g) => ({ id: g.id, title: g.title, system: g.system, file: g.file });
  const sysName = (id) => { const s = ((S.emuInfo && S.emuInfo.systems) || []).find((x) => x.id === id); return s ? s.t : id; };

  // ------------------------------------------------------------------ the Scraper
  const SC = { kinds: { box: true, snap: true, title: false, logo: true }, fill: 'fan', mode: 'missing', sys: 'all', prog: null, recent: [], stats: null, result: null };
  const KIND = [['box', 'Box art', I.box, 'the cover on every game card'], ['snap', 'Screenshots', I.shot, 'a picture of the game being played'],
    ['title', 'Title screens', I.title, 'the game\'s start screen'], ['logo', 'Game logos', I.logo, 'the title as a logo, for previews']];
  const FILL = { fan: 'Fan art, then a JOYRYX cover', make: 'A JOYRYX cover', '': 'Leave it empty' };
  function consoles() { return [...new Set((S.emu || []).map((g) => g.system))]; }
  function setupRows() {
    const c = consoles();
    return KIND.map((k) => ({ id: 'k:' + k[0], t: k[1], d: k[3], ico: k[2], v: SC.kinds[k[0]] ? 'On' : 'Off' }))
      .concat([{ id: 'mode', t: 'Which games', d: SC.mode === 'all' ? 'every game, replacing art you already have' : 'only games that don\'t have art yet', ico: I.scan, v: SC.mode === 'all' ? 'All games' : 'Missing art only' },
        { id: 'fill', t: 'When nothing is found', ico: I.box, v: FILL[SC.fill],
          d: SC.fill === 'fan' ? (SC.stats && !SC.stats.fanKey ? 'fan art needs a free SteamGridDB key (Settings › Connections); until then JOYRYX makes a cover' : 'fan art from SteamGridDB, or a cover JOYRYX makes, so every game has art') : SC.fill === 'make' ? 'JOYRYX makes a cover with the title and the console\'s colours' : 'the game shows its name, like before' },
        { id: 'sys', t: 'Consoles', d: 'scrape one console or all of them', ico: I.disc, v: SC.sys === 'all' ? 'All consoles' : sysName(SC.sys), dis: c.length < 2 },
        { id: 'go', t: 'Start scraping', go: true }]);
  }
  J.registerOverlay('scrape', {
    render(o) {
      const p = SC.prog;
      if (p && p.state === 'running') return runView(p);
      if (o.view === 'done' && SC.result) return doneView(o);
      const rows = setupRows(), st = SC.stats, n = (S.emu || []).length;
      return '<div class="screen scScreen"><div class="scSide"><span class="label live"><i></i>SCRAPER</span><h2>Find art for your games</h2>' +
        '<p>Box art, screenshots, title screens and logos from libretro\'s free art collection, the same art RetroArch shows. When a game isn\'t there, JOYRYX finds fan art or makes a cover, so every game gets art. Everything is saved on this PC, so it shows instantly and works offline.</p>' +
        (st ? '<div class="scStats"><span><b>' + n + '</b>games</span><span><b>' + st.have + '</b>have art</span><span><b>' + (st.unknown + st.none) + '</b>without</span></div>' : '') +
        '<div class="scDeco">' + (SC.recent.length ? SC.recent.slice(0, 6) : []).map((u, i) => '<i style="--k:' + i + ';background-image:url(\'' + esc(fu(u)) + '\')"></i>').join('') + '</div></div>' +
        '<div class="scRows">' + rows.map((r, i) => r.go ? '<button class="scGo' + (o.i === i ? ' on' : '') + '" data-i="' + i + '">' + svg(I.scan) + 'Start scraping</button>' :
          '<button class="scRow' + (o.i === i ? ' on' : '') + (r.dis ? ' dis' : '') + '" data-i="' + i + '">' + svg(r.ico) + '<span><b>' + esc(r.t) + '</b><small>' + esc(r.d) + '</small></span><em>' + (r.id.startsWith('k:') ? '<i class="tg' + (r.v === 'On' ? ' on' : '') + '"></i>' : '‹ ' + esc(r.v) + ' ›') + '</em></button>').join('') + '</div></div>';
    },
    after(o, el) {
      el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-i'); this.press('a'); }));
      el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { o.m = +b.getAttribute('data-m'); this.press('a'); }));
      keepInView(el.querySelector('.scRows'), o, o.view || 'setup');
    },
    press(k) {
      const o = S.ov, p = SC.prog;
      if (p && p.state === 'running') {
        if (k === 'y') { R.scrapeStop(); toast('Stopping after the games in progress…'); return; }
        if (k === 'b') { J.closeOv(); toast('Scraping keeps going. You\'ll get a message when it\'s done.', 4000); return; }
        return;
      }
      if (o.view === 'done') {
        const list = (SC.result && SC.result.missedList) || [], n = Math.min(list.length, 500) + 1;
        if (k === 'up' || k === 'down') { o.m = J.wrap(o.m || 0, k === 'up' ? -1 : 1, n); sfx('move'); return ren(); }
        if (k === 'a') { if (!o.m || o.m >= n) { J.closeOv(); return; } const it = list[o.m - 1], g = J.byId(it.id); if (g) openArtPick(g, () => J.openOv(o)); return; }
        if (k === 'b') { sfx('back'); J.closeOv(); }
        return;
      }
      const rows = setupRows(), r = rows[o.i];
      if (k === 'up' || k === 'down') { o.i = J.wrap(o.i, k === 'up' ? -1 : 1, rows.length); sfx('move'); return ren(); }
      if (k === 'b') { sfx('back'); J.closeOv(); return; }
      if (k === 'left' || k === 'right' || k === 'a') {
        if (r.go) { if (k === 'a') begin(); return; }
        if (r.dis) return;
        const d = k === 'left' ? -1 : 1;
        if (r.id.startsWith('k:')) { const id = r.id.slice(2); SC.kinds[id] = !SC.kinds[id]; if (!Object.values(SC.kinds).some(Boolean)) SC.kinds.box = true; }
        if (r.id === 'mode') SC.mode = SC.mode === 'all' ? 'missing' : 'all';
        if (r.id === 'fill') { const f = ['fan', 'make', '']; SC.fill = f[J.wrap(f.indexOf(SC.fill), d, f.length)]; }
        if (r.id === 'sys') { const c = ['all'].concat(consoles()); SC.sys = c[J.wrap(Math.max(0, c.indexOf(SC.sys)), d, c.length)]; }
        sfx('move'); ren();
      }
    },
    hints() {
      const o = S.ov, p = SC.prog;
      if (p && p.state === 'running') return [['y', 'Stop'], ['b', 'Keep going in the background']];
      if (o && o.view === 'done') return [['▲▼', 'Move'], ['a', o.m ? 'Pick its art' : 'Done'], ['b', 'Close']];
      return [['▲▼', 'Move'], ['◀▶', 'Change'], ['a', 'Choose'], ['b', 'Back']];
    },
    cover: true
  });
  function runView(p) {
    const pct = p.total ? Math.round(p.done / p.total * 100) : 0, c = p.cur;
    return '<div class="screen scScreen running"><div class="scScan"><div class="scBeam"></div>' +
      '<div class="scCard">' + (c && c.box ? '<img src="' + esc(fu(c.box)) + '" alt="">' : '<b>' + esc(c ? c.title : 'Getting the art lists…') + '</b>') + '</div>' +
      '<div class="scWall">' + SC.recent.slice(0, 14).map((u, i) => '<i style="--k:' + i + ';background-image:url(\'' + esc(fu(u)) + '\')"></i>').join('') + '</div></div>' +
      '<div class="scInfo"><span class="label live"><i></i>SCRAPING</span><h2>' + esc(c ? c.title : 'Starting…') + '</h2><p>' + esc(c ? sysName(c.system) : 'Reading libretro\'s art lists for your consoles') + '</p>' +
      '<div class="scBar"><i style="width:' + pct + '%"></i></div><div class="scNums"><span><b>' + p.done + '</b> of ' + p.total + '</span><span class="ok"><b>' + p.found + '</b> found</span>' + (p.fan ? '<span class="fan"><b>' + p.fan + '</b> fan art</span>' : '') + (p.made ? '<span class="made"><b>' + p.made + '</b> JOYRYX covers</span>' : '') + (p.missed ? '<span class="no"><b>' + p.missed + '</b> not found</span>' : '') + '</div>' +
      '<small>Y stops · B keeps it going in the background</small></div></div>';
  }
  // The overlay is redrawn on every move, so the list would jump back to the top. Put it back where it was, then scroll
  // just enough that the highlighted item (and the label above it) is fully on screen. Works for wrap-around too.
  function keepInView(box, o, key) {
    if (!box) return;
    o.scroll = o.scroll || {};
    box.scrollTop = o.scroll[key] || 0;
    const on = box.querySelector('.on');
    if (on) {
      const pad = Math.round(innerHeight * 0.055), b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
      const prev = on.previousElementSibling, top = prev && !prev.matches('button') ? prev.getBoundingClientRect().top : r.top;
      if (!prev || box.querySelector('button') === on) box.scrollTop = 0;
      else if (r.bottom > b.bottom - pad) box.scrollTop += r.bottom - b.bottom + pad;
      else if (top < b.top + pad) box.scrollTop -= b.top + pad - top;
    }
    o.scroll[key] = box.scrollTop;
    box.classList.toggle('more', box.scrollTop + box.clientHeight < box.scrollHeight - 2);
    box.classList.toggle('less', box.scrollTop > 2);
    box.addEventListener('scroll', () => { o.scroll[key] = box.scrollTop; box.classList.toggle('more', box.scrollTop + box.clientHeight < box.scrollHeight - 2); box.classList.toggle('less', box.scrollTop > 2); }, { passive: true });
  }
  function doneView(o) {
    const r = SC.result, list = (r.missedList || []).slice().sort((a, b) => (a.how ? 1 : 0) - (b.how ? 1 : 0));
    r.missedList = list;
    const filled = (r.fan || 0) + (r.made || 0), none = list.filter((x) => !x.how).length;
    const head = r.state === 'error' ? 'Paused: GitHub\'s limit' : r.state === 'stopped' ? 'Stopped' : 'All done';
    const sub = r.state === 'error' ? 'libretro\'s art lists come from GitHub, which allows about 60 lists an hour. JOYRYX kept everything it found. Try again in an hour to finish.' :
      'Art found for ' + r.found + ' of ' + r.done + ' game' + (r.done === 1 ? '' : 's') + (r.secs ? ' in ' + (r.secs < 90 ? r.secs + ' seconds' : Math.round(r.secs / 60) + ' minutes') : '') + '.' +
      (filled ? ' ' + filled + ' more got ' + (r.fan && r.made ? 'fan art or a JOYRYX cover' : r.fan ? 'fan art' : 'a JOYRYX cover') + '.' : '') +
      (list.length ? ' Press A on any game below to pick different art: libretro matches, fan art, or a JOYRYX cover.' : '');
    return '<div class="screen scScreen"><div class="scSide"><span class="label live"><i></i>SCRAPER</span><h2>' + head + '</h2><p>' + esc(sub) + '</p>' +
      '<div class="scStats"><span><b>' + r.found + '</b>found</span>' + (r.fan ? '<span><b>' + r.fan + '</b>fan art</span>' : '') + (r.made ? '<span><b>' + r.made + '</b>JOYRYX covers</span>' : '') + (none || !filled ? '<span><b>' + none + '</b>not found</span>' : '') + '</div>' +
      '<div class="scDeco">' + SC.recent.slice(0, 6).map((u, i) => '<i style="--k:' + i + ';background-image:url(\'' + esc(fu(u)) + '\')"></i>').join('') + '</div></div>' +
      '<div class="scRows">' + '<button class="scGo' + (!o.m ? ' on' : '') + '" data-m="0">' + svg(I.check) + 'Done</button>' +
      list.slice(0, 500).map((it, i) => (i === 0 && !it.how ? '<div class="scLbl">Not found · A picks the art</div>' : (it.how && (i === 0 || !list[i - 1].how)) ? '<div class="scLbl">Fan art and JOYRYX covers · A picks different art</div>' : '') +
        '<button class="scRow miss' + (it.how ? ' ' + it.how : '') + (o.m === i + 1 ? ' on' : '') + '" data-m="' + (i + 1) + '">' + svg(I.box) + '<span><b>' + esc(it.title) + '</b><small>' + esc(sysName(it.system)) + (it.how === 'fan' ? ' · fan art' : it.how === 'made' ? ' · JOYRYX cover' : '') + '</small></span><em>' + (it.how ? 'Change ›' : 'Pick art ›') + '</em></button>').join('') + '</div></div>';
  }
  async function begin() {
    const kinds = Object.keys(SC.kinds).filter((k) => SC.kinds[k]);
    SC.prog = { state: 'running', total: 0, done: 0, found: 0, missed: 0 }; SC.recent = []; ren();
    const games = (S.emu || []).map(gameRef);
    R.scrapeStart(games, { kinds, mode: SC.mode, fill: SC.fill, systems: SC.sys === 'all' ? [] : [SC.sys] });
  }
  if (R.onScrape) R.onScrape(async (p) => {
    if (p.cur && p.cur.box) { SC.recent.unshift(p.cur.box); SC.recent = SC.recent.slice(0, 20); }
    SC.prog = p;
    if (p.state !== 'running') {
      SC.prog = null; SC.result = p;
      await J.loadEmu(false);
      SC.stats = await R.scrapeStats((S.emu || []).map(gameRef)).catch(() => null);
      if (S.ov && S.ov.type === 'scrape') { S.ov.view = 'done'; S.ov.m = 0; ren(); }
      else toast(p.state === 'error' ? 'Scraping paused (GitHub\'s hourly limit). Art found for ' + p.found + ' games so far.' : 'Scraping done: art found for ' + p.found + ' of ' + p.done + ' games', 6000);
      return;
    }
    if (S.ov && S.ov.type === 'scrape') ren();
  });
  async function openScraper(sys) {
    if (!(S.emu || []).length) { toast('Add some retro games first'); return; }
    if (sys && consoles().includes(sys)) SC.sys = sys;
    J.openOv({ type: 'scrape', i: SC.prog ? 0 : KIND.length + 2, view: SC.prog ? 'run' : 'setup', m: 0 });
    SC.stats = await R.scrapeStats((S.emu || []).map(gameRef)).catch(() => null);
    if (S.ov && S.ov.type === 'scrape') ren();
  }

  // ------------------------------------------------------------------ Pick art for one game
  J.registerOverlay('artpick', {
    render(o) {
      const g = o.g, r = o.r;
      let body;
      if (!r) body = '<div class="apEmpty"><div class="spinner"></div><p>Looking through libretro\'s ' + esc(sysName(g.system)) + ' art and fan art…</p></div>';
      else if (r.error) body = '<div class="apEmpty"><p>' + esc(r.error === 'ratelimit' ? 'GitHub\'s hourly limit is reached. Try again in a little while.' : 'Couldn\'t reach libretro\'s art right now. Check your internet.') + '</p></div>';
      else if (!r.items.length) body = '<div class="apEmpty"><p>Nothing close to "' + esc(o.q || g.title) + '". Press Y to search with other words.</p></div>';
      else body = '<div class="apGrid">' + r.items.map((it, i) => {
        const src = it.preview || it.url, label = it.src === 'fan' ? 'Fan art' + (it.author ? ' by ' + it.author : '') : it.src === 'make' ? 'Make a JOYRYX cover' : it.name;
        return '<button class="apCard ' + (it.src || '') + (o.i === i ? ' on' : '') + '" data-i="' + i + '"><span class="apImg" style="--a:url(\'' + esc(src) + '\')"><img src="' + esc(src) + '" alt="" loading="lazy"></span>' +
          (it.src === 'fan' ? '<i class="apTag">FAN ART</i>' : it.src === 'make' ? '<i class="apTag mk">JOYRYX</i>' : '') + '<b>' + esc(label) + '</b></button>';
      }).join('') + '</div>' + (r.fan === 'nokey' ? '<p class="apNote">Add a free SteamGridDB key in Settings › Connections to see fan art here too.</p>' : '');
      return '<div class="screen apScreen"><div class="apHead"><span class="label live"><i></i>PICK ART</span><h2>' + esc(g.title) + '</h2><p>' + esc(sysName(g.system)) + ' · ' + (o.q ? 'results for "' + esc(o.q) + '"' : 'libretro\'s closest matches, fan art from SteamGridDB, and a cover JOYRYX can make') + '</p></div>' + body + '</div>';
    },
    after(o, el) {
      el.querySelectorAll('.apCard').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-i'); this.press('a'); }));
      keepInView(el.querySelector('.apGrid'), o, 'grid');
    },
    press(k) {
      const o = S.ov, n = o.r && o.r.items ? o.r.items.length : 0, C = 4;
      if ((k === 'left' || k === 'right') && n) { o.i = J.wrap(o.i, k === 'left' ? -1 : 1, n); sfx('move'); return ren(); }
      if ((k === 'up' || k === 'down') && n) {
        const row = Math.floor(o.i / C), last = Math.floor((n - 1) / C), col = o.i % C;
        o.i = k === 'up' ? (row > 0 ? o.i - C : Math.min(n - 1, last * C + col)) : (row < last ? Math.min(n - 1, o.i + C) : col);
        sfx('move'); return ren();
      }
      if (k === 'a' && n) {
        const it = o.r.items[o.i]; sfx('ok'); toast(it.src === 'make' ? 'Making a cover…' : it.src === 'fan' ? 'Getting the fan art…' : 'Getting ' + it.name + '…', 3000);
        R.scrapePick(gameRef(o.g), it.name).then(async (r) => {
          if (r && r.ok) { await J.loadEmu(false); toast('Art updated'); J.closeOv(); if (o.back) o.back(); else J.renderAll(); }
          else toast(r && r.error === 'ratelimit' ? 'GitHub\'s hourly limit is reached. Try again soon.' : 'Couldn\'t get that picture', 5000);
        });
        return;
      }
      if (k === 'y') { J.openTextIn({ title: 'Search art', sub: 'Type part of the game\'s name', value: o.q || o.g.title, done: (v) => { const q = String(v || '').trim(); J.openOv(o); if (q) { o.q = q; o.r = null; o.i = 0; ren(); load(o); } }, cancel: () => J.openOv(o) }); return; }
      if (k === 'x') { R.scrapeClear(gameRef(o.g)).then(() => J.loadEmu(false)).then(() => { toast('Art removed: the game shows its name instead'); J.closeOv(); if (o.back) o.back(); }); return; }
      if (k === 'b') { sfx('back'); J.closeOv(); if (o.back) o.back(); }
    },
    hints() { const o = S.ov; return (o && o.r && o.r.items && o.r.items.length ? [['◀▶▲▼', 'Move'], ['a', 'Use this art']] : []).concat([['y', 'Search'], ['x', 'No art'], ['b', 'Back']]); },
    cover: true
  });
  async function load(o) { o.r = await R.scrapeCandidates(gameRef(o.g), o.q || '').catch(() => ({ error: 'offline' })); if (!o.r.items) o.r.items = o.r.items || []; if (S.ov === o) ren(); }
  function openArtPick(g, back) { const o = { type: 'artpick', g, r: null, i: 0, q: '', back }; J.openOv(o); load(o); }

  // ------------------------------------------------------------------ PlayStation 2: PCSX2 and the BIOS
  const PS = { st: null, prog: null };
  J.registerOverlay('ps2', {
    render(o) {
      const st = PS.st || {}, p = PS.prog;
      const step = (n, done, t, d, act) => '<div class="psStep' + (done ? ' done' : '') + '"><span class="psN">' + (done ? svg(I.check) : n) + '</span><div><b>' + esc(t) + '</b><p>' + d + '</p>' + (act || '') + '</div></div>';
      const btns = o.btns = [];
      const B = (id, t, primary) => { btns.push(id); const i = btns.length - 1; return '<button class="btn ' + (primary ? 'primary' : 'ghost') + (o.i === i ? ' on' : '') + '" data-b="' + i + '">' + esc(t) + '</button>'; };
      let s1 = '';
      if (!st.found) {
        if (p && !p.error && !p.done) s1 = '<div class="upBar"><i style="width:' + (p.state === 'checking' ? 3 : p.state === 'setting up' ? 100 : p.pct || 0) + '%"></i></div><p class="psSub">' + busyLine(p) + '</p>';
        else s1 = (p && p.error ? '<p class="psErr">' + esc('The download didn\'t work (' + p.error + '). Try again in a moment.') + '</p>' : '') +
          '<div class="btns">' + B('install', 'Get PCSX2 for me', true) + B('locate', 'I already have PCSX2') + '</div>';
      }
      const s2 = st.bios && st.bios.length ? '' : '<div class="btns">' + B('bios', 'Add BIOS files', !!st.found) + B('biosfolder', 'Open BIOS folder') + '</div>';
      const ready = st.found && st.bios && st.bios.length;
      return '<div class="screen psScreen"><div class="psBox"><span class="label live"><i></i>PLAYSTATION 2</span><h2>' + (ready ? 'Ready to play PS2 games' : 'Set up PlayStation 2') + '</h2>' +
        '<p class="psSub">PS2 games play through <b>PCSX2</b>, the free, open-source PS2 emulator. JOYRYX starts it for you full screen and brings you back when you quit.</p>' +
        step(1, !!st.found, 'Get PCSX2', st.found ? (st.own ? 'Inside JOYRYX, set up for your TV and controller' : 'Found at ' + esc(st.path)) : 'JOYRYX downloads the official PCSX2 from its GitHub (about 50 MB) and keeps it inside JOYRYX. Nothing to install.', s1) +
        step(2, !!(st.bios && st.bios.length), 'Add a PS2 BIOS', st.bios && st.bios.length ? 'Found ' + esc(st.bios.join(', ')) : 'PCSX2 needs a BIOS file copied from your own PS2 (a .bin file of about 4 MB). Point JOYRYX at the folder or USB stick it\'s on and it finds it, whatever it\'s called. JOYRYX can\'t download BIOS files.', s2) +
        (ready ? '<div class="btns">' + B('play', o.g ? 'Play ' + o.g.title : 'Done', true) + '</div>' : '') + '</div></div>';
    },
    after(o, el) { el.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-b'); this.press('a'); })); },
    press(k) {
      const o = S.ov, n = (o.btns || []).length;
      if ((k === 'left' || k === 'right' || k === 'up' || k === 'down') && n) { o.i = J.wrap(o.i || 0, k === 'left' || k === 'up' ? -1 : 1, n); sfx('move'); return ren(); }
      if (k === 'b') { sfx('back'); J.closeOv(); return; }
      if (k !== 'a' || !n) return;
      const id = o.btns[Math.min(o.i || 0, n - 1)]; sfx('ok');
      if (id === 'install') { PS.prog = { pct: 0 }; ren(); R.pcsx2Install(); }
      if (id === 'check') { PS.prog = null; refresh(o); }
      if (id === 'site') J.openBrowser('https://pcsx2.net/downloads', 'PCSX2', () => J.openOv(o));
      if (id === 'locate') J.openFolderPicker(async (dir) => { PS.st = await R.pcsx2SetPath(dir); J.openOv(o); if (!PS.st.found) toast('PCSX2 isn\'t in that folder (look for the folder with pcsx2-qt.exe)', 6000); });
      if (id === 'bios') addBios(() => { J.openOv(o); refresh(o); });
      if (id === 'biosfolder') R.retroOpen('bios').then((r) => toast(r && r.ok ? 'Opened your BIOS folder on the desktop: put the PS2 BIOS there' : 'Couldn\'t open the folder'));
      if (id === 'play') { J.closeOv(); if (o.g) J.tryPlay(o.g); }
    },
    hints() { return [['◀▶', 'Move'], ['a', 'Choose'], ['b', 'Back']]; },
    cover: true
  });
  async function refresh(o) { PS.st = await R.pcsx2Status().catch(() => ({})); o.i = 0; if (S.ov === o) ren(); }
  if (R.onPcsx2Progress) R.onPcsx2Progress((p) => { PS.prog = p; if (p && p.done && S.ov && S.ov.type === 'ps2') { PS.prog = null; return refresh(S.ov); } if (S.ov && S.ov.type === 'ps2') ren(); });
  function ps2Setup(g) { const o = { type: 'ps2', g: g || null, i: 0 }; J.openOv(o); refresh(o); }

  // ------------------------------------------------------------------ Add BIOS files from any folder
  function addBios(after) {
    J.openFolderPicker(async (dir) => {
      toast('Looking for BIOS files…', 4000);
      const r = await R.retroAddBios(dir).catch(() => ({ error: 'failed' }));
      if (r.error) { toast(r.error, 5000); if (after) after(); return; }
      const by = {}; r.added.forEach((x) => { (by[x.sys] = by[x.sys] || []).push(x.file); });
      J.confirmBox(r.added.length ? 'Added ' + r.added.length + ' BIOS file' + (r.added.length === 1 ? '' : 's') : 'No new BIOS files found',
        (r.added.length ? Object.entries(by).map(([s, f]) => s + ': ' + f.join(', ')).join('\n') : 'JOYRYX checked ' + r.checked + ' file' + (r.checked === 1 ? '' : 's') + ' in that folder.') +
        (r.already.length ? '\n\nAlready in JOYRYX: ' + r.already.map((x) => x.file).join(', ') : '') +
        (!r.added.length && !r.already.length ? '\n\nBIOS files are copied from your own console. PS2 BIOS files are about 4 MB, PlayStation ones 512 KB.' : ''), 'OK', () => { if (after) after(); else J.renderAll(); }, false);
    });
  }

  // ------------------------------------------------------------------ JOYRYX's own RetroArch and PCSX2
  // Downloaded from their makers the first time they're needed and kept inside JOYRYX (nothing to install in Windows).
  const EM = { st: null, prog: {} };
  const EMU = {
    retroarch: { t: 'RetroArch', plays: 'GameCube · Dreamcast · PSP', size: 'about 200 MB', ico: I.chip, from: 'libretro.com' },
    pcsx2: { t: 'PCSX2', plays: 'PlayStation 2', size: 'about 50 MB', ico: I.disc, from: 'PCSX2\'s GitHub' }
  };
  const busyLine = (p) => p.state === 'checking' ? 'Finding the newest version…' : p.state === 'downloading' ? 'Downloading ' + (p.version ? 'version ' + esc(p.version) + ' · ' : '') + (p.pct || 0) + '%' +
    (p.total ? ' · ' + Math.round((p.got || 0) / 1048576) + ' of ' + Math.round(p.total / 1048576) + ' MB' : '') : p.state === 'unpacking' ? 'Unpacking · ' + (p.pct || 0) + '%' : 'Setting it up for your TV and controller…';
  J.registerOverlay('emus', {
    render(o) {
      const st = EM.st || {}, btns = o.btns = [];
      const B = (id, t, primary) => { btns.push(id); const i = btns.length - 1; return '<button class="btn ' + (primary ? 'primary' : 'ghost') + (o.i === i ? ' on' : '') + '" data-b="' + i + '">' + esc(t) + '</button>'; };
      const card = (name) => {
        const e = EMU[name], s = st[name] || {}, p = EM.prog[name], busy = p && !['done', 'error'].includes(p.state);
        const mine = s.using && s.using !== 'joyryx';
        const line = busy ? 'Getting ' + e.t + ' from ' + e.from + ' and putting it inside JOYRYX' : s.installed ? 'Inside JOYRYX · version ' + esc(s.version) + (mine ? ' (but JOYRYX is set to use your own copy)' : '') :
          mine ? 'Using your own copy at ' + esc(s.using) + '. JOYRYX can keep its own instead.' : 'Not downloaded yet · ' + e.size + ' from ' + e.from;
        let act = '';
        if (busy) act = '<div class="upBar"><i style="width:' + (p.state === 'downloading' || p.state === 'unpacking' ? p.pct || 0 : p.state === 'checking' ? 3 : 100) + '%"></i></div><p class="emBusy">' + busyLine(p) + '</p>';
        else act = (p && p.state === 'error' ? '<p class="psErr">' + esc('That didn\'t work: ' + p.error) + '</p>' : '') + '<div class="btns">' +
          (s.installed ? B('upd:' + name, 'Check for an update', o.need === name) + B('rm:' + name, 'Remove') : B('get:' + name, (o.need === name && o.g ? 'Get ' + e.t + ' and play' : 'Get ' + e.t), o.need === name || !o.need)) + '</div>';
        return '<div class="emCard' + (s.installed ? ' have' : '') + (o.need === name ? ' need' : '') + '"><span class="emIco">' + svg(e.ico) + '</span><div><small>' + esc(e.plays) + '</small><b>' + e.t + '</b><p>' + line + '</p>' + act + '</div></div>';
      };
      const names = o.need ? [o.need].concat(Object.keys(EMU).filter((n) => n !== o.need)) : Object.keys(EMU);
      const head = o.g ? esc(o.g.systemName || 'These') + ' games need ' + EMU[o.need].t : 'Emulators inside JOYRYX';
      return '<div class="screen psScreen emScreen"><div class="psBox"><span class="label live"><i></i>EMULATORS</span><h2>' + head + '</h2>' +
        '<p class="psSub">JOYRYX downloads the official ' + (o.need ? EMU[o.need].t : 'RetroArch and PCSX2') + ' from ' + (o.need ? EMU[o.need].from : 'their makers') + ' and keeps it inside JOYRYX, set up for your TV and controller. ' +
        'Nothing is installed in Windows, uninstalling JOYRYX removes it, and your saves stay in Documents\\JOYRYX ROMs\\saves.</p>' +
        names.map(card).join('') + (o.g ? '' : '<div class="btns">' + B('done', 'Done') + '</div>') + '</div></div>';
    },
    after(o, el) { el.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-b'); this.press('a'); })); },
    press(k) {
      const o = S.ov, n = (o.btns || []).length;
      if ((k === 'left' || k === 'right' || k === 'up' || k === 'down') && n) { o.i = J.wrap(o.i || 0, k === 'left' || k === 'up' ? -1 : 1, n); sfx('move'); return ren(); }
      if (k === 'b') { sfx('back'); J.closeOv(); if (o.back) o.back(); return; }
      if (k !== 'a' || !n) return;
      const [act, name] = String(o.btns[Math.min(o.i || 0, n - 1)]).split(':'); sfx('ok');
      if (act === 'done') { J.closeOv(); if (o.back) o.back(); return; }
      if (act === 'get') return emuGet(o, name);
      if (act === 'upd') {
        toast('Checking for a newer ' + EMU[name].t + '…');
        R.emuhomeLatest(name).then((l) => {
          const cur = ((EM.st || {})[name] || {}).version;
          if (!l || l.error) return toast(l && l.error ? l.error : 'Couldn\'t check right now', 6000);
          if (cur && !newerVer(l.version, cur)) return toast(EMU[name].t + ' ' + cur + ' is the newest version');
          emuGet(o, name);
        });
      }
      if (act === 'rm') J.confirmBox('Remove JOYRYX\'s ' + EMU[name].t + '?', 'Its program files are removed from JOYRYX. Your saves and memory cards stay in Documents\\JOYRYX ROMs\\saves, and JOYRYX can download it again any time.', 'Remove', () => {
        R.emuhomeRemove(name).then((r) => { toast(r && r.ok ? EMU[name].t + ' removed' : 'Couldn\'t remove it. Close ' + EMU[name].t + ' and try again.', 6000); emusOpen(o); });
      });
    },
    hints() { return [['◀▶', 'Move'], ['a', 'Choose'], ['b', 'Back']]; },
    cover: true
  });
  const newerVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  function emuGet(o, name) {
    EM.prog[name] = { state: 'checking', pct: 0 }; ren();
    R.emuhomeInstall(name).then(async (r) => {
      EM.st = await R.emuhomeStatus().catch(() => EM.st);
      if (r && r.ok) {
        EM.prog[name] = { state: 'done' };
        toast(EMU[name].t + (r.version ? ' ' + r.version : '') + ' is ready inside JOYRYX');
        if (o.g && o.need === name && S.ov === o) { J.closeOv(); J.tryPlay(o.g); return; }
      } else EM.prog[name] = { state: 'error', error: (r && r.error) || 'unknown problem' };
      if (S.ov === o) ren();
    });
  }
  if (R.onEmuhome) R.onEmuhome((p) => { if (!p || !p.name) return; if (p.state !== 'done' && p.state !== 'error') EM.prog[p.name] = p; if (S.ov && S.ov.type === 'emus') ren(); });
  async function emusOpen(o) { o.i = o.i || 0; if (S.ov !== o) J.openOv(o); EM.st = await R.emuhomeStatus().catch(() => ({})); if (S.ov === o) ren(); }
  // getEmu('retroarch', game): from a game that needs it (plays the game when ready); openEmus(): the manage screen
  function getEmu(name, g, back) { emusOpen({ type: 'emus', need: name, g: g || null, back, i: 0 }); }
  function openEmus(back) { emusOpen({ type: 'emus', need: null, g: null, back, i: 0 }); }

  window.JXRT = { openScraper, openArtPick, ps2Setup, addBios, getEmu, openEmus };
})();
