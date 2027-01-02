/* JOYRYX pages: Discover, Playroom, My Journey, Command, Workshop, Arcade, Social Hub.
   Home stays in app.js. This file adds the top tab row, a shared controller focus engine and the pages.
   Data comes from the existing app (window.JX) and the main-process services in hub.js.
   Rule everywhere: real data only. Unknown is shown as unknown, never guessed. */
(function () {
  const J = window.JX; if (!J) return;
  const { R, S, esc, svg, glyph, toast, sfx, clamp } = J;
  const wrap = J.wrap || ((i, d, n) => (n > 0 ? (((i + d) % n) + n) % n : 0));
  const $ = (id) => document.getElementById(id);
  const P = () => J.P;

  // ---------------------------------------------------------------- shared data
  const D = { meta: {}, tags: {}, ses: { list: [], open: null }, shots: [], mon: null, free: null, fgames: {}, loaded: {} };
  const backlog = () => J.load('rally.backlog', {});
  const setBacklog = (id, v) => { const b = backlog(); if (v) b[id] = Object.assign({}, b[id], v, { t: Date.now() }); else delete b[id]; J.save('rally.backlog', b); };
  const STATUSES = [['want', 'Want to play'], ['playing', 'Playing'], ['paused', 'Paused'], ['completed', 'Completed'], ['dropped', 'Dropped']];
  const statusName = (s) => (STATUSES.find((x) => x[0] === s) || [0, ''])[1];
  const appidOf = (g) => (g.appid ? String(g.appid) : (/^steam-(\d+)$/.exec(g.id) || [])[1] || null);
  const allGames = () => { const seen = new Set(), out = []; S.games.concat(S.emu, S.owned || []).forEach((g) => { if (g && !seen.has(g.id)) { seen.add(g.id); out.push(g); } }); return out; };
  const installed = (g) => !g.notInstalled;
  // Combined facts for a game: Steam store info plus the user's own tags (tags win). null = unknown.
  function info(g) {
    const m = D.meta[appidOf(g)] || {}, t = D.tags[g.id] || {};
    const pick = (k) => (t[k] === true || t[k] === false ? t[k] : (m.missing || m[k] === undefined ? null : m[k]));
    return {
      genres: m.genres || [], local: pick('local'), online: pick('online'), coop: pick('coop'), split: pick('split'),
      year: t.year || m.year || null, age: t.age != null ? t.age : (m.age || null), family: t.family === true, players: t.players || null,
      moods: t.moods || [], known: !!(m.t && !m.missing) || Object.keys(t).length > 0, src: m.t && !m.missing ? 'Steam store' : (Object.keys(t).length ? 'your tags' : null)
    };
  }
  async function loadMeta() {
    try { D.tags = await R.hubTags(); } catch (e) {}
    const ids = allGames().map(appidOf).filter(Boolean);
    try { Object.assign(D.meta, await R.hubGameInfo(ids)); } catch (e) {}
  }
  let metaT = null;
  R.onHubGameInfo && R.onHubGameInfo((m) => { D.meta[m.appid] = m.info; clearTimeout(metaT); metaT = setTimeout(() => { if (S.tab !== 'home' && !J.busy()) render(); }, 1200); });
  async function loadSessions() { try { D.ses = await R.hubSessions(); } catch (e) {} }
  // Tracked time per game from the session log (JOYRYX's own record; separate from launcher playtime)
  function tracked(fromMs, toMs) {
    const per = {}; let total = 0, n = 0; const days = new Set();
    (D.ses.list || []).forEach((s) => {
      const a = Math.max(s.start, fromMs || 0), b = Math.min(s.end, toMs || Date.now());
      if (b <= a) return;
      const ms = b - a; total += ms; n++;
      per[s.gameId] = per[s.gameId] || { id: s.gameId, title: s.title, ms: 0, n: 0, last: 0 };
      per[s.gameId].ms += ms; per[s.gameId].n++; per[s.gameId].last = Math.max(per[s.gameId].last, s.end);
      days.add(new Date(s.start).toDateString());
    });
    return { total, n, days: days.size, games: Object.values(per).sort((x, y) => y.ms - x.ms) };
  }
  const dur = (ms) => { const m = Math.round(ms / 60000); if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };
  const art = (g) => J.artOf(g) || {};

  // ---------------------------------------------------------------- shell: tabs + engine
  const PAGES = [
    { id: 'home', t: 'Home' }, { id: 'discover', t: 'Discover' }, { id: 'playroom', t: 'Playroom' }, { id: 'journey', t: 'My Journey' },
    { id: 'command', t: 'Command' }, { id: 'workshop', t: 'Workshop' }, { id: 'arcade', t: 'Arcade' }, { id: 'social', t: 'Social Hub' }
  ];
  const PG = {}; // page objects, filled below
  const focus = {}; // per page: { r, c, scroll }
  let root = null, monT = null;

  function mountShell() {
    if ($('tabs')) return;
    const nav = document.createElement('nav'); nav.id = 'tabs'; nav.setAttribute('aria-label', 'Pages');
    const top = $('top'); top.insertBefore(nav, top.children[1] || null);
    root = document.createElement('section'); root.id = 'pages'; root.setAttribute('aria-live', 'polite');
    $('app').insertBefore(root, $('hints'));
    nav.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b && !J.busy()) go(b.dataset.tab); });
    root.addEventListener('click', (e) => {
      if (J.busy()) return;
      const el = e.target.closest('.pf'); if (!el) return;
      const rows = getRows(); rows.forEach((row, r) => { const c = row.indexOf(el); if (c >= 0) { focus[S.tab].r = r; focus[S.tab].c = c; } });
      applyFocus(); act(el);
    });
    renderTabs();
  }
  function renderTabs() {
    const nav = $('tabs'); if (!nav) return;
    nav.innerHTML = PAGES.map((p) => '<button data-tab="' + p.id + '" class="' + (S.tab === p.id ? 'on' : '') + '"' + (S.tab === p.id ? ' aria-current="page"' : '') + '>' + esc(p.t) + '</button>').join('') +
      (NIGHT.on ? '<span class="nightTag">GAME NIGHT</span>' : '');
    const on = nav.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  // ---------- page transition: parallax stack ----------
  // The new page slides in over the old one from the side you pressed (RB from the right, LB from the left),
  // while the old page drifts a quarter of the way the other way, dims and fades. Home takes part too.
  // Calm motion and reduced-motion settings switch it off. A new press finishes a running transition at once.
  const PX_MS = 320, PX_EASE = 'cubic-bezier(.2,.8,.2,1)';
  let pxRun = null;
  function pxUnscroll() { const a = $('app'); if (a) { a.scrollLeft = 0; a.scrollTop = 0; } const d = document.scrollingElement; if (d) { d.scrollLeft = 0; d.scrollTop = 0; } }
  function pxFinish() { if (!pxRun) return; const r = pxRun; pxRun = null; r.anims.forEach((a) => { try { a.cancel(); } catch (e) {} }); r.done(); pxUnscroll(); }
  function homeEls() { return ['hero', 'side', 'home', 'library'].map((i) => $(i)).filter((e) => e && getComputedStyle(e).display !== 'none'); }
  function pxIn(el, s, wide) {
    return el.animate([{ transform: 'translateX(' + (s * 100) + (wide ? 'vw' : '%') + ')', boxShadow: (s > 0 ? '-' : '') + '3vw 0 6vw rgba(0,0,0,.55)' }, { transform: 'none', boxShadow: (s > 0 ? '-' : '') + '3vw 0 6vw rgba(0,0,0,0)' }], { duration: PX_MS, easing: PX_EASE });
  }
  function pxOut(el, s) {
    return el.animate([{ transform: 'none', opacity: 1, filter: 'brightness(1)' }, { transform: 'translateX(' + (-s * 25) + 'vw)', opacity: 0, filter: 'brightness(.45)' }], { duration: PX_MS, easing: PX_EASE, fill: 'forwards' });
  }
  function ghostOf(inner) { // a still copy of the page that is leaving, laid exactly where it was
    const g = document.createElement('div'); g.className = 'pxGhost'; g.setAttribute('aria-hidden', 'true');
    const c = inner.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    c.style.animation = 'none'; c.style.transform = 'translateY(' + (-root.scrollTop) + 'px)';
    g.appendChild(c); root.after(g); return g;
  }
  function go(id, opts) {
    if (!PAGES.some((p) => p.id === id)) return;
    pxFinish();
    const was = S.tab;
    if (was !== 'home' && root) focus[was] = Object.assign(focus[was] || {}, { scroll: root.scrollTop });
    if (was !== id) { sfx('move'); }
    const animate = was !== id && !J.reducedMotion() && root && typeof root.animate === 'function';
    const wi = PAGES.findIndex((p) => p.id === was), ni = PAGES.findIndex((p) => p.id === id);
    const s = (opts && opts.dir) || (ni >= wi ? 1 : -1);
    let ghost = null, oldHome = [];
    if (animate && was !== 'home' && root.firstElementChild) ghost = ghostOf(root.firstElementChild);
    if (animate && was === 'home') { oldHome = homeEls(); document.body.classList.add('pxHomeOut'); }
    S.tab = id; document.body.classList.toggle('tab-page', id !== 'home'); document.body.dataset.tab = id;
    clearInterval(monT); monT = null;
    renderTabs();
    if (id === 'home') {
      root.innerHTML = ''; J.renderAll(); J.renderHints();
      if (animate) {
        const ins = homeEls(), anims = ins.map((e) => pxIn(e, s, true)).concat(ghost ? [pxOut(ghost, s)] : []);
        pxRun = { anims, done: () => { if (ghost) ghost.remove(); } };
        Promise.all(anims.map((a) => a.finished)).then(() => { if (pxRun && pxRun.anims === anims) pxFinish(); }, () => {});
      }
      return;
    }
    focus[id] = focus[id] || { r: 0, c: 0, scroll: 0 };
    if (opts && opts.sub) PG[id].sub = opts.sub;
    const p = PG[id];
    subSeen = { tab: id, sub: p.sub };
    render();
    if (animate) {
      pxUnscroll();
      const anims = [pxIn(root, s, false)].concat(ghost ? [pxOut(ghost, s)] : oldHome.map((e) => pxOut(e, s)));
      pxRun = { anims, done: () => { if (ghost) ghost.remove(); document.body.classList.remove('pxHomeOut'); } };
      Promise.all(anims.map((a) => a.finished)).then(() => { if (pxRun && pxRun.anims === anims) pxFinish(); }, () => {});
    }
    if (p.enter) Promise.resolve(p.enter()).then(() => { if (S.tab === id) render(); });
  }
  function step(d) { const i = PAGES.findIndex((p) => p.id === S.tab); go(PAGES[(i + d + PAGES.length) % PAGES.length].id, { dir: d > 0 ? 1 : -1 }); }
  let subSeen = { tab: null, sub: null };
  function render() {
    if (!root || S.tab === 'home') return;
    const p = PG[S.tab], f = focus[S.tab];
    let html = '';
    try { html = p.render(); } catch (e) { html = '<div class="pgError"><h2>Something went wrong on this page</h2><p>' + esc(String(e && e.message || e)) + '</p></div>'; console.error(e); }
    // Fade in only when opening or leaving a view inside the page. Switching pages has its own transition,
    // and a page refreshing its own data (live stats, art arriving) redraws in place without fading again.
    const fresh = subSeen.tab === S.tab && subSeen.sub !== p.sub;
    subSeen = { tab: S.tab, sub: p.sub };
    root.innerHTML = '<div class="pgInner pg-' + S.tab + (p.sub ? ' sub' : '') + (fresh ? ' enter' : '') + '">' + html + '</div>';
    root.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.classList.add('broken')));
    root.scrollTop = f.scroll || 0;
    applyFocus(true);
    J.renderHints();
  }
  function getRows() { return [...root.querySelectorAll('.prow')].map((r) => [...r.querySelectorAll('.pf')]).filter((r) => r.length); }
  function applyFocus(keepScroll) {
    const rows = getRows(), f = focus[S.tab];
    root.querySelectorAll('.pf.on').forEach((e) => e.classList.remove('on'));
    if (!rows.length) return;
    f.r = clamp(f.r, 0, rows.length - 1); f.c = clamp(f.c, 0, rows[f.r].length - 1);
    const el = rows[f.r][f.c]; el.classList.add('on');
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: J.reducedMotion() || keepScroll ? 'auto' : 'smooth' });
    root.querySelectorAll('.prow').forEach((r) => r.classList.toggle('cur', r.contains(el)));
  }
  function move(k) {
    const rows = getRows(), f = focus[S.tab]; if (!rows.length) return;
    if (k === 'left' || k === 'right') {
      const c = clamp(f.c + (k === 'left' ? -1 : 1), 0, rows[f.r].length - 1);
      if (c !== f.c) { f.c = c; sfx('move'); applyFocus(); }
      return;
    }
    const r = wrap(f.r, k === 'up' ? -1 : 1, rows.length);
    if (r === f.r) return;
    const cur = rows[f.r][f.c].getBoundingClientRect(), cx = cur.left + cur.width / 2;
    let best = 0, bd = Infinity;
    rows[r].forEach((el, i) => { const b = el.getBoundingClientRect(), d = Math.abs(b.left + b.width / 2 - cx); if (d < bd) { bd = d; best = i; } });
    const jumped = Math.abs(r - f.r) > 1;
    f.r = r; f.c = best; sfx('move'); applyFocus(jumped);
    if (jumped && r === 0) { let p = rows[0][0].parentElement; while (p && p !== document.body) { const st = getComputedStyle(p); if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight) { p.scrollTop = 0; break; } p = p.parentElement; } }
  }
  function focused() { const rows = getRows(), f = focus[S.tab]; return rows.length ? rows[f.r][f.c] : null; }
  function act(el) { if (!el || el.disabled) return; const p = PG[S.tab]; sfx('ok'); p.act && p.act(el.dataset.a, el.dataset, el); }
  function press(k) {
    const p = PG[S.tab];
    if (p.press && p.press(k, focused())) return;
    if (['up', 'down', 'left', 'right'].includes(k)) { move(k); return; }
    if (k === 'a') { act(focused()); return; }
    if (k === 'lb' || k === 'rb') { step(k === 'lb' ? -1 : 1); return; }
    if (k === 'b') {
      if (p.sub) { p.sub = null; sfx('back'); focus[S.tab] = p.subFocus || { r: 0, c: 0 }; render(); return; }
      sfx('back'); go('home'); return;
    }
    const el = focused();
    if (k === 'y' && el && el.dataset.id) { cycleBacklog(el.dataset.id); return; }
    if (k === 'x') { if (S.running) J.askEnd(); return; }
  }
  function openSub(page, sub) { const p = PG[page]; p.subFocus = Object.assign({}, focus[page]); p.sub = sub; focus[page] = { r: 0, c: 0, scroll: 0 }; render(); }
  function hints() {
    const p = PG[S.tab], el = focused();
    const h = (p.hints && p.hints(el)) || [['◀▶▲▼', 'Move'], ['a', el && el.dataset.hint ? el.dataset.hint : 'Select']];
    if (el && el.dataset.id && !(p.hints && p.hints(el))) h.push(['y', 'Backlog']);
    if (S.running) h.push(['x', 'End game']);
    h.push(['LB/RB', 'Pages']); h.push(['b', p.sub ? 'Back' : 'Home']);
    return h;
  }
  function cycleBacklog(id) {
    const g = J.byId(id) || allGames().find((x) => x.id === id); if (!g) return;
    const cur = (backlog()[id] || {}).status, i = STATUSES.findIndex((s) => s[0] === cur), next = i + 1 < STATUSES.length ? STATUSES[i + 1][0] : null;
    setBacklog(id, next ? { status: next } : null);
    toast(g.title + ': ' + (next ? statusName(next) : 'removed from your backlog'));
    render();
  }

  // ---------------------------------------------------------------- building blocks
  const ic = (d) => svg(d);
  const I = {
    play: 'M8 5v14l11-7z', dice: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01', clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-5-6.7', trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8',
    pad: 'M6 9h12a4 4 0 0 1 0 8c-1.5 0-2.3-1-3-2H9c-.7 1-1.5 2-3 2a4 4 0 0 1 0-8zM8 11v4M6 13h4', cpu: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
    brush: 'M14 4l6 6-9 9H5v-6zM12 6l6 6', star: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z', cal: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5',
    image: 'M4 5h16v14H4zM8 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM20 16l-5-5-9 8', gift: 'M4 10h16v10H4zM12 10v10M3 7h18v3H3zM12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0',
    bolt: 'M13 3L4 14h7l-1 7 9-11h-7z', screen: 'M3 4h18v12H3zM8 20h8M12 16v4', sound: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6', wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0',
    disk: 'M3 14h18v6H3zM5 14l2-9h10l2 9', layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', time: 'M3 12h18M7 8v8M12 6v12M17 9v6', chat: 'M4 5h16v11H9l-5 4z', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', plus: 'M12 5v14M5 12h14', back: 'M15 6l-6 6 6 6', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4'
  };
  function hero(kicker, title, sub, buttons, side) {
    const kick = kicker && kicker.logo ? '<img class="kickLogo" src="brand/joyryx-horizontal-solar-ember.svg" alt="JOYRYX">' + esc(kicker.logo) : esc(kicker);
    return '<header class="pgHero"><div class="pgHeroMain"><span class="pgKick"><i></i>' + kick + '</span><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') +
      (buttons ? '<div class="prow pgBtns">' + buttons + '</div>' : '') + '</div>' + (side || '') + '</header>';
  }
  const btn = (a, label, opts) => { opts = opts || {}; return '<button class="pf pbtn' + (opts.primary ? ' primary' : '') + '" data-a="' + a + '"' + (opts.data || '') + (opts.hint ? ' data-hint="' + esc(opts.hint) + '"' : '') + '>' + (opts.icon ? ic(opts.icon) : (opts.primary ? glyph('a') : '')) + '<span>' + esc(label) + '</span></button>'; };
  function rail(title, sub, items, opts) {
    opts = opts || {};
    if (!items.length && !opts.empty) return '';
    return '<section class="pgSec"><h2 class="pgH"><i></i>' + esc(title) + (sub ? ' <span>' + sub + '</span>' : '') + '</h2>' +
      (items.length ? '<div class="prow rail' + (opts.cls ? ' ' + opts.cls : '') + '">' + items.join('') + '</div>' : '<div class="pgEmpty">' + opts.empty + '</div>') + '</section>';
  }
  function grid(title, sub, items, opts) {
    opts = opts || {};
    if (!items.length && !opts.empty) return '';
    const cols = opts.cols || 4, rows = [];
    for (let i = 0; i < items.length; i += cols) rows.push('<div class="prow pgGridRow" style="--cols:' + cols + '">' + items.slice(i, i + cols).join('') + '</div>');
    return '<section class="pgSec"><h2 class="pgH"><i></i>' + esc(title) + (sub ? ' <span>' + sub + '</span>' : '') + '</h2>' + (items.length ? rows.join('') : '<div class="pgEmpty">' + opts.empty + '</div>') + '</section>';
  }
  function gameCard(g, a, reason, extra) {
    const A = art(g), b = (backlog()[g.id] || {}).status;
    return '<button class="pf gcard" data-a="' + (a || 'game') + '" data-id="' + esc(g.id) + '" data-hint="' + (g.notInstalled ? 'Details · install' : 'Details') + '"' + (extra || '') + '>' +
      '<span class="gcArt" style="background:' + J.grad(g.title) + '">' + (A.cover ? '<img src="' + esc(A.cover) + '" alt="">' : '<b>' + esc(g.title) + '</b>') + '</span>' +
      (g.notInstalled ? '<em class="gcTag">Not installed</em>' : '') + (b ? '<em class="gcTag bl">' + esc(statusName(b)) + '</em>' : '') +
      '<span class="gcText"><b>' + esc(g.title) + '</b>' + (reason ? '<small>' + esc(reason) + '</small>' : '') + '</span><span class="wedge"></span></button>';
  }
  function tile(a, icon, title, sub, opts) {
    opts = opts || {};
    return '<button class="pf ptile' + (opts.cls ? ' ' + opts.cls : '') + '" data-a="' + a + '"' + (opts.data || '') + (opts.hint ? ' data-hint="' + esc(opts.hint) + '"' : '') + (opts.disabled ? ' aria-disabled="true"' : '') + '>' +
      '<span class="ptIco">' + ic(icon) + '</span><span class="ptText"><b>' + esc(title) + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (opts.badge ? '<em class="ptBadge">' + esc(opts.badge) + '</em>' : '') + '<span class="wedge"></span></button>';
  }
  const stat = (label, value, note) => '<div class="pstat"><span>' + esc(label) + '</span><b>' + value + '</b>' + (note ? '<small>' + note + '</small>' : '') + '</div>';
  function openGame(id) { const g = J.byId(id) || allGames().find((x) => x.id === id); if (g) J.openDetail(g); }
  function playGame(id) { const g = J.byId(id) || allGames().find((x) => x.id === id); if (g) J.tryPlay(g); }

  // ---------------------------------------------------------------- DISCOVER
  const hiddenPicks = () => J.load('rally.discoverHide', {});
  function genreAffinity() {
    const w = {};
    allGames().forEach((g) => { const m = info(g), h = (g.minutes || 0) / 60 + (tracked(0).games.find((x) => x.id === g.id) || { ms: 0 }).ms / 3.6e6; if (h > 0.5) m.genres.forEach((gn) => { w[gn] = (w[gn] || 0) + Math.log2(1 + h); }); });
    return w;
  }
  // A transparent local score. Each point comes with the reason it is shown to the player.
  function recommend(filter) {
    const now = Date.now(), aff = genreAffinity(), favs = S.fav || {}, bl = backlog(), hide = hiddenPicks();
    const top = Object.entries(aff).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
    return allGames().filter((g) => g.launcher !== 'plugin' && !(hide[g.id] && now - hide[g.id] < 30 * 864e5)).filter(filter || (() => true)).map((g) => {
      const m = info(g), b = (bl[g.id] || {}).status; let s = 0; const why = [];
      if (installed(g)) s += 2; else why.push('Owned, not installed');
      if (favs[g.id]) { s += 2; why.push('A favorite'); }
      if (b === 'want') { s += 3; why.push('On your want-to-play list'); } else if (b === 'playing') { s += 2.5; why.push('You are playing it'); } else if (b === 'paused') { s += 1; why.push('Paused, pick it back up'); }
      if (b === 'completed' || b === 'dropped') s -= 6;
      const days = g.lastPlayed ? (now - g.lastPlayed) / 864e5 : null;
      if (days != null && days < 4) { s += 2; why.unshift('Played ' + J.ago(g.lastPlayed)); }
      if (days != null && days > 60 && (g.minutes || 0) > 300) { s += 1.5; why.push('You put ' + J.hours(g.minutes) + ' into it'); }
      if (g.launcher !== 'emu' && g.minutes === 0 && appidOf(g)) { s += 1; why.push('Never played'); }
      const match = m.genres.filter((x) => top.includes(x));
      if (match.length) { s += 1.2 * match.length; why.push('You like ' + match.slice(0, 2).join(' and ')); }
      return { g, s, why: why.slice(0, 2).join(' · ') || (m.genres[0] ? m.genres.slice(0, 2).join(', ') : 'In your library') };
    }).sort((a, b) => b.s - a.s || a.g.title.localeCompare(b.g.title));
  }
  const DF = () => Object.assign({ installedOnly: false, genre: '', mp: 'any' }, P().discoverFilters || {});
  function dFilter(f) {
    return (g) => (!f.installedOnly || installed(g)) && (!f.genre || info(g).genres.includes(f.genre)) &&
      (f.mp === 'any' || (f.mp === 'local' ? info(g).local === true : info(g).online === true));
  }
  function allGenres() { const s = new Set(); allGames().forEach((g) => info(g).genres.forEach((x) => s.add(x))); return [...s].sort(); }
  const MOODS = [
    ['relax', 'Relax', ['Casual', 'Simulation', 'Puzzle', 'Indie']], ['adventure', 'Adventure', ['Adventure', 'RPG', 'Action']], ['competitive', 'Competitive', ['Sports', 'Racing', 'Massively Multiplayer']],
    ['multiplayer', 'Multiplayer', []], ['retro', 'Retro', []], ['surprise', 'Surprise me', []]
  ];
  const TIMES = [[30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [0, 'No limit']];
  const SHORT_GENRES = ['Casual', 'Racing', 'Sports', 'Puzzle', 'Action', 'Indie'], LONG_GENRES = ['RPG', 'Strategy', 'Massively Multiplayer'];
  function sessionPicks(o) {
    const mood = MOODS.find((m) => m[0] === o.mood) || MOODS[5];
    let list = recommend((g) => (!o.installedOnly || installed(g)) && (o.where === 'any' || (o.where === 'local' ? info(g).local === true : info(g).online === true)));
    list = list.map((r) => {
      const m = info(r.g), why = [r.why]; let s = r.s;
      if (mood[0] === 'retro') { if (r.g.launcher === 'emu') { s += 5; why.unshift('Retro'); } else s -= 10; }
      else if (mood[0] === 'multiplayer') { if (m.local || m.online || m.coop) { s += 4; why.unshift(m.local ? 'Local multiplayer' : 'Online multiplayer'); } else s -= 10; }
      else if (mood[0] !== 'surprise') { const hit = m.genres.filter((x) => mood[2].includes(x)); if (hit.length) { s += 2 + hit.length; why.unshift(hit[0]); } else if (m.genres.length) s -= 3; }
      else s += Math.random() * 6;
      if (o.minutes && o.minutes <= 60) {
        if (m.genres.some((x) => SHORT_GENRES.includes(x)) || r.g.launcher === 'emu') { s += 1; why.push('Usually works in short sessions (by genre)'); }
        if (m.genres.some((x) => LONG_GENRES.includes(x))) s -= 1.5;
      }
      return { g: r.g, s, why: why.filter(Boolean).slice(0, 2).join(' · ') };
    }).filter((r) => r.s > -5).sort((a, b) => b.s - a.s);
    if (!list.length) return [];
    const start = ((o.reroll || 0) * 5) % list.length, rot = list.slice(start).concat(list.slice(0, start));
    return rot.slice(0, Math.min(5, list.length));
  }
  PG.discover = {
    async enter() { await loadMeta(); await loadSessions(); if (!D.free) R.hubFreeGames && R.hubFreeGames().then((f) => { D.free = f; if (S.tab === 'discover' && !this.sub) render(); }).catch(() => {}); },
    render() {
      if (this.sub && this.sub.type === 'session') return renderSession(this.sub);
      if (this.sub && this.sub.type === 'roulette') return renderRoulette(this.sub);
      const f = DF(), recs = recommend(dFilter(f)), feat = recs[0], now = Date.now();
      const featArt = feat ? art(feat.g) : {};
      const side = feat ? '<button class="pf featCard" data-a="game" data-id="' + esc(feat.g.id) + '" data-hint="Details" style="background:' + (J.grad ? J.grad(feat.g.title) : 'var(--surface)') + '">' +
(() => { const list = [featArt.hero, featArt.coverAlt, featArt.header, featArt.cover].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i); return list.length ? '<img src="' + esc(list[0]) + '"' + (list.length > 1 ? ' data-fb="' + esc(list.slice(1).join('|')) + '"' : '') + ' alt="">' : ''; })() + '<span class="fcText"><small>TOP PICK FOR YOU</small><b>' + esc(feat.g.title) + '</b><em>' + esc(feat.why) + '</em></span><span class="wedge"></span></button>' : '';
      let h = hero('DISCOVER', 'What should I play?', allGames().length ? 'Picks from your own library, ranked on this PC. Nothing is sent anywhere.' : 'Your library is empty. Install or add games and they show up here.',
        btn('session', 'Start a Gaming Session', { primary: true }) + (feat ? btn('playFeat', feat.g.notInstalled ? 'Install top pick' : 'Play top pick', { icon: I.play, data: ' data-id="' + esc(feat.g.id) + '"' }) : '') + btn('roulette', 'Surprise me', { icon: I.dice }), '<div class="prow featRow">' + side + '</div>');
      h += '<div class="prow pgFilters">' +
        btn('fInstalled', f.installedOnly ? 'Installed only' : 'Installed and owned', { icon: I.layers, hint: 'Change' }) +
        btn('fGenre', f.genre ? 'Genre: ' + f.genre : 'Any genre', { icon: I.star, hint: 'Next genre' }) +
        btn('fMp', f.mp === 'any' ? 'Any players' : (f.mp === 'local' ? 'Local multiplayer' : 'Online multiplayer'), { icon: I.people, hint: 'Change' }) + '</div>';
      const cont = allGames().filter((g) => g.lastPlayed && now - g.lastPlayed < 14 * 864e5).sort((a, b) => b.lastPlayed - a.lastPlayed);
      const never = allGames().filter((g) => g.launcher === 'steam' || g.launcher === 'own').filter((g) => g.minutes === 0 && appidOf(g) && dFilter(f)(g));
      const gems = allGames().filter((g) => installed(g) && g.minutes > 0 && g.minutes < 120 && (!g.lastPlayed || now - g.lastPlayed > 60 * 864e5) && dFilter(f)(g));
      const bl = backlog(), blp = allGames().filter((g) => ['want', 'paused', 'playing'].includes((bl[g.id] || {}).status));
      const pals = (S.fr.list || []).filter((p) => p.state === 'game' && p.appid);
      h += rail('Top picks for you', recs.length ? 'why each one is shown is under its name' : '', recs.slice(1, 13).map((r) => gameCard(r.g, 'game', r.why, ' data-feedback="1"')), { empty: 'No games match these filters.' });
      h += rail('Continue your adventure', '', cont.slice(0, 12).map((g) => gameCard(g, 'game', 'Played ' + J.ago(g.lastPlayed))));
      h += rail('Backlog picks', 'Y on any game changes its backlog status', blp.slice(0, 12).map((g) => gameCard(g, 'game', statusName(bl[g.id].status))));
      h += rail('Never played', 'Steam games with zero recorded playtime', never.slice(0, 12).map((g) => gameCard(g, 'game', g.notInstalled ? 'Owned, not installed' : 'Installed')));
      h += rail('Hidden gems', 'installed, barely played, not opened in two months', gems.slice(0, 12).map((g) => gameCard(g, 'game', J.hours(g.minutes) + ' played')));
      if (pals.length) {
        h += rail('Friends are playing', 'from Steam', pals.slice(0, 12).map((p) => { const mine = allGames().find((g) => appidOf(g) === String(p.appid)); return mine ? gameCard(mine, 'game', p.name + ' is playing') : tile('friendGame', I.people, p.game || 'A game', esc(p.name) + ' · not in your library', { data: ' data-appid="' + esc(p.appid) + '"', hint: 'Open in Steam store' }); }));
      }
      const fr = D.free;
      if (fr && fr.list && fr.list.length) {
        h += rail('Free right now', 'source: ' + esc(fr.source || 'GamerPower') + (fr.stale ? ' · could not refresh, showing saved list' : '') + ' · offers change, check the store page', fr.list.slice(0, 12).map((x) =>
          '<button class="pf fgcard" data-a="freeGame" data-url="' + esc(x.url) + '" data-title="' + esc(x.title) + '" data-hint="Open the offer">' + (x.image ? '<img src="' + esc(x.image) + '" alt="">' : '') +
          '<span><b>' + esc(x.title) + '</b><small>' + esc([x.platforms.split(',').slice(0, 2).join(', '), x.ends ? 'ends ' + x.ends.slice(0, 10) : 'no end date given', x.worth ? 'normally ' + x.worth : ''].filter(Boolean).join(' · ')) + '</small></span><span class="wedge"></span></button>'));
      }
      return h;
    },
    hints(el) {
      if (this.sub) return null;
      if (el && el.dataset.feedback) return [['◀▶▲▼', 'Move'], ['a', 'Details'], ['y', 'Backlog'], ['x', 'Not interested']];
      return null;
    },
    press(k, el) {
      if (this.sub && this.sub.type === 'session') return sessionPress(this.sub, k, el);
      if (this.sub && this.sub.type === 'roulette') return roulettePress(this.sub, k, el);
      if (k === 'x' && el && el.dataset.feedback) { const h = hiddenPicks(); h[el.dataset.id] = Date.now(); J.save('rally.discoverHide', h); toast('Got it. That game stays out of your picks for 30 days.'); render(); return true; }
      return false;
    },
    act(a, d) {
      const f = DF(), saveF = () => { P().discoverFilters = f; J.saveP(); render(); };
      if (a === 'game') return openGame(d.id);
      if (a === 'playFeat') return playGame(d.id);
      if (a === 'session') return openSub('discover', Object.assign({ type: 'session', step: 0, minutes: 60, mood: 'surprise', installedOnly: true, where: 'any', reroll: 0 }, P().sessionPrefs || {}, { step: 0 }));
      if (a === 'roulette') return openSub('discover', { type: 'roulette', installedOnly: true, genre: '', mp: 'any', pick: null });
      if (a === 'fInstalled') { f.installedOnly = !f.installedOnly; return saveF(); }
      if (a === 'fGenre') { const gs = [''].concat(allGenres()); f.genre = gs[(gs.indexOf(f.genre) + 1) % gs.length]; if (gs.length === 1) toast('Genres show up once game info has loaded from Steam'); return saveF(); }
      if (a === 'fMp') { f.mp = { any: 'local', local: 'online', online: 'any' }[f.mp]; return saveF(); }
      if (a === 'freeGame') return J.openBrowser(d.url, d.title);
      if (a === 'friendGame') return J.openBrowser('https://store.steampowered.com/app/' + encodeURIComponent(d.appid), 'Steam store');
    }
  };
  // ---- Gaming Session (signature)
  function renderSession(o) {
    const steps = ['How long?', 'What mood?', 'Anything else?', 'Your picks'];
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>GAMING SESSION · STEP ' + (o.step + 1) + ' OF 4</span><h1>' + esc(steps[o.step]) + '</h1></div></header><div class="sesSteps">' + steps.map((s, i) => '<span class="' + (i === o.step ? 'on' : (i < o.step ? 'done' : '')) + '">' + esc(s) + '</span>').join('') + '</div>';
    if (o.step === 0) h += '<div class="prow choiceRow">' + TIMES.map(([m, t]) => '<button class="pf choice' + (o.minutes === m ? ' picked' : '') + '" data-a="time" data-v="' + m + '">' + ic(I.clock) + '<b>' + esc(t) + '</b></button>').join('') + '</div>';
    if (o.step === 1) h += '<div class="prow choiceRow">' + MOODS.map(([id, t]) => '<button class="pf choice' + (o.mood === id ? ' picked' : '') + '" data-a="mood" data-v="' + id + '">' + ic(id === 'retro' ? I.pad : id === 'multiplayer' ? I.people : id === 'surprise' ? I.dice : id === 'competitive' ? I.trophy : id === 'relax' ? I.sound : I.star) + '<b>' + esc(t) + '</b></button>').join('') + '</div>';
    if (o.step === 2) h += '<div class="prow choiceRow">' + '<button class="pf choice' + (o.installedOnly ? ' picked' : '') + '" data-a="opt" data-v="installed">' + ic(I.layers) + '<b>' + (o.installedOnly ? 'Installed games only' : 'Include games to install') + '</b></button>' +
      '<button class="pf choice picked" data-a="opt" data-v="where">' + ic(I.people) + '<b>' + ({ any: 'Solo or with others', local: 'With people on this couch', online: 'With people online' }[o.where]) + '</b></button>' +
      '<button class="pf choice primary" data-a="see">' + ic(I.play) + '<b>Show my picks</b></button></div>';
    if (o.step === 3) {
      const picks = sessionPicks(o);
      h += picks.length ? '<div class="prow rail sesPicks">' + picks.map((r, i) => gameCard(r.g, 'sesPick', (i === 0 ? 'Best match · ' : '') + r.why)).join('') + '</div>' +
        '<p class="pgNote">Session length is your plan, not a promise about the game. ' + (o.minutes ? 'JOYRYX can remind you when ' + esc(TIMES.find((t) => t[0] === o.minutes)[1]) + ' is up; it never closes your game.' : '') + '</p>' +
        '<div class="prow pgBtns">' + btn('reroll', 'Show other picks', { icon: I.dice }) + (o.minutes ? btn('remind', o.remind ? 'Reminder on' : 'Remind me when time is up', { icon: I.clock }) : '') + btn('restart', 'Start over', { icon: I.back }) + '</div>'
        : '<div class="pgEmpty">Nothing matches all of that. <div class="prow pgBtns">' + btn('relax', 'Loosen the filters', { primary: true }) + btn('restart', 'Start over', { icon: I.back }) + '</div></div>';
    }
    return h;
  }
  function sessionPress(o, k, el) {
    if (k === 'b' && o.step > 0) { o.step--; focus.discover = { r: 0, c: 0 }; sfx('back'); render(); return true; }
    return false;
  }
  function savePrefs(o) { P().sessionPrefs = { minutes: o.minutes, mood: o.mood, installedOnly: o.installedOnly, where: o.where }; J.saveP(); }
  Object.assign(PG.discover, {});
  const sesAct = (a, d) => {
    const o = PG.discover.sub, next = () => { o.step++; focus.discover = { r: 0, c: 0 }; render(); };
    if (a === 'time') { o.minutes = +d.v; return next(); }
    if (a === 'mood') { o.mood = d.v; return next(); }
    if (a === 'opt') { if (d.v === 'installed') o.installedOnly = !o.installedOnly; else o.where = { any: 'local', local: 'online', online: 'any' }[o.where]; return render(); }
    if (a === 'see') { savePrefs(o); return next(); }
    if (a === 'reroll') { o.reroll = (o.reroll || 0) + 1; return render(); }
    if (a === 'restart') { o.step = 0; o.reroll = 0; focus.discover = { r: 0, c: 0 }; return render(); }
    if (a === 'relax') { o.installedOnly = false; o.where = 'any'; o.mood = 'surprise'; return render(); }
    if (a === 'remind') { o.remind = !o.remind; toast(o.remind ? 'JOYRYX will remind you when your time is up. It will not close the game.' : 'Reminder off'); return render(); }
    if (a === 'sesPick') {
      const g = J.byId(d.id) || allGames().find((x) => x.id === d.id); if (!g) return;
      if (o.remind && o.minutes) REMIND.plan = { id: g.id, title: g.title, minutes: o.minutes };
      J.openDetail(g);
    }
  };
  const discAct = PG.discover.act;
  PG.discover.act = function (a, d) { if (this.sub && this.sub.type === 'session') return sesAct(a, d); if (this.sub && this.sub.type === 'roulette') return roulAct(a, d); return discAct.call(this, a, d); };
  // Session reminders and recap: from the real launch/exit events
  const REMIND = { plan: null, active: null };
  R.onGameState && R.onGameState((s) => {
    if (s.state === 'running' && REMIND.plan && S.running && S.running.id === REMIND.plan.id) { REMIND.active = Object.assign({ at: Date.now() + REMIND.plan.minutes * 60000 }, REMIND.plan); REMIND.plan = null; }
  });
  setInterval(() => { const r = REMIND.active; if (r && Date.now() >= r.at) { REMIND.active = null; if (S.running) { toast('Your ' + dur(r.minutes * 60000) + ' with ' + r.title + ' is up. Keep going or save and stop, your call.', 12000); sfx('ok'); } } }, 20000);
  R.onSessionEnded && R.onSessionEnded((s) => {
    REMIND.active = null; D.ses.list = (D.ses.list || []).concat([s]);
    if (P().recapOff) return;
    toast('Session recap: ' + s.title + ' for ' + dur(s.end - s.start) + '. See it in My Journey.', 8000);
  });
  // ---- Roulette
  function renderRoulette(o) {
    const pool = allGames().filter((g) => g.launcher !== 'plugin' && (!o.installedOnly || installed(g)) && (!o.genre || info(g).genres.includes(o.genre)) && (o.mp === 'any' || (o.mp === 'local' ? info(g).local === true : info(g).online === true)));
    o.pool = pool.length;
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>GAME ROULETTE</span><h1>Let fate pick</h1><p>' + pool.length + ' game' + (pool.length === 1 ? '' : 's') + ' in the draw. Nothing starts until you press Play.</p></div></header>';
    h += '<div class="prow pgFilters">' + btn('rInst', o.installedOnly ? 'Installed only' : 'Installed and owned', { icon: I.layers }) + btn('rGenre', o.genre ? 'Genre: ' + o.genre : 'Any genre', { icon: I.star }) +
      btn('rMp', o.mp === 'any' ? 'Any players' : (o.mp === 'local' ? 'Local multiplayer' : 'Online multiplayer'), { icon: I.people }) + btn('spin', o.pick ? 'Spin again' : 'Spin', { primary: true }) + '</div>';
    const g = o.pick && (J.byId(o.pick) || allGames().find((x) => x.id === o.pick));
    if (g) {
      const A = art(g), m = info(g);
      h += '<div class="rouPick">' + (A.hero || A.cover ? '<img src="' + esc(A.hero || A.cover) + '" alt="">' : '') + '<div><small>THE WHEEL SAYS</small><h2>' + esc(g.title) + '</h2><p>' + esc([J.LAUNCHERS[g.launcher] ? J.LAUNCHERS[g.launcher].t : '', m.genres.slice(0, 3).join(', '), g.minutes ? J.hours(g.minutes) + ' played' : ''].filter(Boolean).join(' · ')) + '</p>' +
        '<div class="prow pgBtns">' + btn('rPlay', g.notInstalled ? 'Install' : 'Play', { primary: true, data: ' data-id="' + esc(g.id) + '"' }) + btn('rDet', 'Details', { icon: I.layers, data: ' data-id="' + esc(g.id) + '"' }) + btn('spin', 'Spin again', { icon: I.dice }) + btn('rNo', 'Dismiss', { icon: I.back }) + '</div></div></div>';
    } else if (!pool.length) h += '<div class="pgEmpty">No games fit those filters. Loosen one and spin.</div>';
    return h;
  }
  function roulettePress() { return false; }
  function roulAct(a, d) {
    const o = PG.discover.sub;
    if (a === 'rInst') { o.installedOnly = !o.installedOnly; o.pick = null; return render(); }
    if (a === 'rGenre') { const gs = [''].concat(allGenres()); o.genre = gs[(gs.indexOf(o.genre) + 1) % gs.length]; o.pick = null; return render(); }
    if (a === 'rMp') { o.mp = { any: 'local', local: 'online', online: 'any' }[o.mp]; o.pick = null; return render(); }
    if (a === 'spin') {
      const pool = allGames().filter((g) => g.launcher !== 'plugin' && (!o.installedOnly || installed(g)) && (!o.genre || info(g).genres.includes(o.genre)) && (o.mp === 'any' || (o.mp === 'local' ? info(g).local === true : info(g).online === true)) && g.id !== o.pick);
      if (!pool.length) { toast('Nothing else in the draw'); return; }
      o.pick = pool[Math.floor(Math.random() * pool.length)].id; focus.discover = { r: 1, c: 0 }; return render();
    }
    if (a === 'rPlay') return playGame(d.id);
    if (a === 'rDet') return openGame(d.id);
    if (a === 'rNo') { o.pick = null; focus.discover = { r: 0, c: 3 }; return render(); }
  }

  // ---------------------------------------------------------------- PLAYROOM
  const NIGHT = { on: false, players: 2, before: null };
  const TOUR = () => J.load('rally.tournament', null);
  function localGames(n) {
    return allGames().filter((g) => installed(g) && info(g).local === true && (!n || !info(g).players || info(g).players >= n));
  }
  function familyOk(g, mode) {
    if (mode !== 'family') return true;
    const m = info(g); return m.family || (m.age != null && m.age < 13);
  }
  PG.playroom = {
    async enter() { await loadMeta(); try { D.pads = await R.battery(); } catch (e) { D.pads = null; } },
    render() {
      if (this.sub && this.sub.type === 'tour') return renderTour(this.sub);
      const pads = Array.isArray(D.pads) ? D.pads.map((p) => ({ index: p.pad, level: p.wired ? 'wired' : ['empty', 'low', 'medium', 'full'][p.level] || null })) : null, fam = P().playroomFamily || 'all', n = NIGHT.on ? NIGHT.players : 0;
      const guests = (P().nightGuests || []).slice(0, 4);
      const lg = localGames(n).filter((g) => familyOk(g, fam)), split = lg.filter((g) => info(g).split === true);
      const unknownLocal = allGames().filter((g) => installed(g) && info(g).local === null && g.launcher !== 'emu').length;
      const favs = lg.filter((g) => S.fav[g.id]);
      const t = TOUR();
      const slots = [0, 1, 2, 3].map((i) => {
        const p = pads && pads.find((x) => +x.index === i), name = guests[i] || (i === 0 ? (P().profileName || 'Player 1') : 'Player ' + (i + 1));
        return '<button class="pf slot' + (p ? ' live' : '') + '" data-a="slot" data-i="' + i + '" data-hint="Rename"><span class="slotN">P' + (i + 1) + '</span><b>' + esc(name) + '</b><small>' + (p ? 'Controller ' + (i + 1) + (p.level ? ' · battery ' + esc(p.level) : '') : (pads ? 'No Xbox-type controller in this slot' : 'Controller info unavailable')) + '</small></button>';
      });
      let h = '';
      if (this.ask) { const g = J.byId(this.ask); if (g) h += '<div class="pgAsk"><b>Can people play ' + esc(g.title) + ' together on this PC?</b><div class="prow pgBtns">' + btn('askYes', 'Yes, local multiplayer', { primary: true }) + btn('askNo', 'No', { icon: I.back }) + btn('askCancel', 'Not sure', { icon: I.back }) + '</div></div>'; }
      h += hero(NIGHT.on ? 'GAME NIGHT IS ON' : 'PLAYROOM', NIGHT.on ? 'Game Night: ' + NIGHT.players + ' players' : 'Couch multiplayer', NIGHT.on ? 'Picks below fit ' + NIGHT.players + ' people on one screen. Exit puts everything back.' : 'Local co-op, split screen, guests and tournaments for everyone on the couch.',
        (NIGHT.on ? btn('nightOff', 'Exit Game Night', { primary: true }) + btn('players', NIGHT.players + ' players', { icon: I.people, hint: 'Change' }) : btn('nightOn', 'Start Game Night', { primary: true })) + btn('queue', 'Party queue (' + (S.queue || []).length + ')', { icon: I.layers }) + btn('tour', t ? 'Tournament in progress' : 'Tournament', { icon: I.trophy }) + btn('guest', J.isGuest() ? 'Exit guest mode' : 'Guest mode', { icon: I.shield }) + ((P().nightGuests || []).some(Boolean) ? btn('clearGuests', 'Clear guest names', { icon: I.back }) : ''),
        '<div class="pstats">' + stat('Controllers seen', pads ? String(pads.length) : '—', pads ? 'Xbox-type (XInput) pads' : 'not available') + stat('Local multiplayer games', String(localGames(0).length), unknownLocal ? unknownLocal + ' still unknown' : 'from Steam info and your tags') + '</div>');
      h += '<section class="pgSec"><h2 class="pgH"><i></i>Players <span>slots are for JOYRYX only; each game decides its own player order</span></h2><div class="prow rail slots">' + slots.join('') + tile('identify', I.pad, 'Test controllers', 'press buttons and see them light up', { hint: 'Open the test' }) + '</div></section>';
      h += '<div class="prow pgFilters">' + btn('family', fam === 'family' ? 'Family friendly only' : 'All games', { icon: I.shield, hint: 'Change' }) + '</div>' + (fam === 'family' ? '<p class="pgNote">Family friendly means rated under 13 in the Steam store or marked family-friendly by you. Games with no rating are left out. This helps you choose; it is not parental control.</p>' : '');
      h += rail('Local multiplayer', n ? 'fits ' + n + ' players where the player count is known' : 'everyone on one PC', lg.slice(0, 20).map((g) => gameCard(g, 'game', [info(g).split ? 'Split screen' : 'Shared screen', info(g).players ? 'up to ' + info(g).players : ''].filter(Boolean).join(' · '))), { empty: 'No local multiplayer games found yet. Steam info loads in the background; for other games, open one in Unknown below and tag it.' });
      if (split.length) h += rail('Split screen', '', split.slice(0, 20).map((g) => gameCard(g, 'game', 'Split screen')));
      if (favs.length) h += rail('Party favorites', 'your favorites that are local multiplayer', favs.map((g) => gameCard(g, 'game', 'Favorite')));
      const unk = allGames().filter((g) => installed(g) && info(g).local === null && g.launcher !== 'emu').slice(0, 20);
      if (unk.length) h += rail('Unknown: tag these', 'A marks a game as local multiplayer or not', unk.map((g) => gameCard(g, 'tagLocal', 'Local multiplayer? unknown')));
      return h;
    },
    hints(el) {
      if (this.sub) return tourHints(this.sub, el);
      if (el && el.dataset.a === 'tagLocal') return [['◀▶▲▼', 'Move'], ['a', 'Tag local multiplayer'], ['y', 'Backlog']];
      return null;
    },
    press(k, el) { if (this.sub && this.sub.type === 'tour') return tourPress(this.sub, k, el); return false; },
    act(a, d) {
      if (this.sub && this.sub.type === 'tour') return tourAct(a, d);
      if (a === 'game') return openGame(d.id);
      if (a === 'nightOn') { NIGHT.on = true; NIGHT.players = Math.max(2, Array.isArray(D.pads) ? D.pads.length : 2); NIGHT.before = { tab: 'home' }; renderTabs(); toast('Game Night is on'); return render(); }
      if (a === 'nightOff') { NIGHT.on = false; renderTabs(); render(); toast('Game Night is over. Your normal Home and settings were never changed.' + ((P().nightGuests || []).length ? ' Clear guest names below if you like.' : '')); return; }
      if (a === 'clearGuests') { P().nightGuests = []; J.saveP(); toast('Guest names cleared'); return render(); }
      if (a === 'players') { NIGHT.players = NIGHT.players >= 8 ? 2 : NIGHT.players + 1; return render(); }
      if (a === 'queue') return J.openQueue();
      if (a === 'tour') return openSub('playroom', { type: 'tour' });
      if (a === 'guest') return J.isGuest() ? J.exitGuest() : J.startGuest();
      if (a === 'family') { P().playroomFamily = (P().playroomFamily || 'all') === 'all' ? 'family' : 'all'; J.saveP(); return render(); }
      if (a === 'slot') {
        const i = +d.i, g = (P().nightGuests || []).slice();
        return J.openTextIn({ title: 'Name for player ' + (i + 1), sub: 'Only used in JOYRYX tonight. Leave empty to reset.', value: g[i] || '', cancel: () => go('playroom'), done: (v) => { g[i] = String(v || '').slice(0, 20); P().nightGuests = g; J.saveP(); go('playroom'); } });
      }
      if (a === 'identify') return J.startSetup(J.activePad());
      if (a === 'tagLocal') { this.ask = d.id; focus.playroom = { r: 0, c: 0 }; return render(); }
      if (a === 'askYes' || a === 'askNo') {
        const id = this.ask; this.ask = null;
        return R.hubSetTags(id, Object.assign({}, D.tags[id], { local: a === 'askYes' })).then((t) => { D.tags[id] = t; render(); });
      }
      if (a === 'askCancel') { this.ask = null; return render(); }
    }
  };
  // Cancel in that dialog marks the game as not local (handled after the dialog closes)
  // ---- Tournament (single elimination with byes, saved locally)
  function newBracket(names) {
    let size = 2; while (size < names.length) size *= 2;
    const seeds = names.slice(), slots = [];
    for (let i = 0; i < size; i++) slots.push(seeds[i] || null);
    // spread byes: pair 1 vs last etc.
    const first = [];
    for (let i = 0; i < size / 2; i++) first.push({ a: slots[i], b: slots[size - 1 - i], sa: null, sb: null, w: null });
    first.forEach((m) => { if (m.a && !m.b) m.w = m.a; if (m.b && !m.a) m.w = m.b; });
    const rounds = [first];
    while (rounds[rounds.length - 1].length > 1) rounds.push(Array.from({ length: rounds[rounds.length - 1].length / 2 }, () => ({ a: null, b: null, sa: null, sb: null, w: null })));
    return advance({ v: 1, names, rounds, created: Date.now() });
  }
  function advance(t) {
    for (let r = 0; r < t.rounds.length - 1; r++) t.rounds[r].forEach((m, i) => { const nx = t.rounds[r + 1][Math.floor(i / 2)]; if (i % 2 === 0) nx.a = m.w; else nx.b = m.w; });
    for (let r = 1; r < t.rounds.length; r++) t.rounds[r].forEach((m) => { if (m.w && m.w !== m.a && m.w !== m.b) { m.w = null; m.sa = m.sb = null; } });
    const fin = t.rounds[t.rounds.length - 1][0]; t.champion = fin.w || null;
    return t;
  }
  function renderTour(o) {
    const t = TOUR();
    if (!t) {
      const names = o.names || [];
      return '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>TOURNAMENT</span><h1>Who is playing?</h1><p>Add 2 to 16 players or teams. Odd numbers get byes. Saved on this PC.</p></div></header>' +
        '<div class="prow rail">' + names.map((n, i) => '<button class="pf slot live" data-a="tRemove" data-i="' + i + '" data-hint="Remove"><span class="slotN">' + (i + 1) + '</span><b>' + esc(n) + '</b></button>').join('') + tile('tAdd', I.plus, 'Add player', '', { hint: 'Type a name' }) + '</div>' +
        '<div class="prow pgBtns">' + btn('tStart', 'Make the bracket', { primary: true }) + '</div>';
    }
    const roundName = (r) => (r === t.rounds.length - 1 ? 'Final' : r === t.rounds.length - 2 ? 'Semifinals' : 'Round ' + (r + 1));
    let h = '';
    if (o.choose) { const m = t.rounds[o.choose.r][o.choose.i]; h += '<div class="pgAsk"><b>Who won ' + esc(m.a) + ' vs ' + esc(m.b) + '?</b><div class="prow pgBtns">' + btn('tWin', m.a, { primary: true, data: ' data-w="a"' }) + btn('tWin', m.b, { icon: I.trophy, data: ' data-w="b"' }) + btn('tCancel', 'Cancel', { icon: I.back }) + '</div></div>'; }
    h += '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>TOURNAMENT · ' + t.names.length + ' ENTRANTS</span><h1>' + (t.champion ? esc(t.champion) + ' wins!' : 'Bracket') + '</h1><p>Pick a match, then press A on the winner. Left and right on a score change it.</p></div></header><div class="bracket">';
    t.rounds.forEach((round, r) => {
      h += '<div class="bRound"><h3>' + roundName(r) + '</h3><div class="prow bCol">' + round.map((m, i) => {
        const can = m.a && m.b;
        const side = (who, sc, key) => '<span class="bSide' + (m.w && m.w === who ? ' win' : '') + '">' + esc(who || (r === 0 ? 'bye' : 'TBD')) + (can ? '<em>' + (sc == null ? '–' : sc) + '</em>' : '') + '</span>';
        return '<button class="pf bMatch' + (can ? '' : ' wait') + '" data-a="tMatch" data-r="' + r + '" data-i="' + i + '" data-hint="' + (can ? 'Set winner' : 'Waiting') + '">' + side(m.a, m.sa) + side(m.b, m.sb) + '</button>';
      }).join('') + '</div></div>';
    });
    h += '</div><div class="prow pgBtns">' + btn('tReset', 'Reset tournament', { icon: I.back }) + '</div>';
    return h;
  }
  function tourHints(o, el) {
    if (el && el.dataset.a === 'tMatch') return [['▲▼◀▶', 'Move'], ['a', 'Pick winner'], ['x', 'Score A +1'], ['y', 'Score B +1'], ['b', 'Back']];
    return null;
  }
  function tourPress(o, k, el) {
    const t = TOUR();
    if (t && el && el.dataset.a === 'tMatch' && (k === 'x' || k === 'y')) {
      const m = t.rounds[+el.dataset.r][+el.dataset.i]; if (!m.a || !m.b) return true;
      if (k === 'x') m.sa = (m.sa || 0) + 1; else m.sb = (m.sb || 0) + 1;
      J.save('rally.tournament', t); render(); return true;
    }
    return false;
  }
  function tourAct(a, d) {
    const o = PG.playroom.sub;
    if (a === 'tAdd') return J.openTextIn({ title: 'Player or team name', value: '', cancel: () => go('playroom'), done: (v) => { v = String(v || '').trim().slice(0, 24); if (v) { o.names = (o.names || []).concat([v]).slice(0, 16); } go('playroom'); } });
    if (a === 'tRemove') { o.names.splice(+d.i, 1); return render(); }
    if (a === 'tStart') { if ((o.names || []).length < 2) { toast('Add at least two players'); return; } J.save('rally.tournament', newBracket(o.names)); focus.playroom = { r: 0, c: 0 }; return render(); }
    if (a === 'tReset') return J.confirmBox('Reset the tournament?', 'The bracket and scores are deleted.', 'Reset', () => { J.save('rally.tournament', null); o.names = []; go('playroom'); }, true);
    if (a === 'tMatch') {
      const t = TOUR(), m = t.rounds[+d.r][+d.i]; if (!m.a || !m.b) { toast('This match is waiting for earlier results'); return; }
      o.choose = { r: +d.r, i: +d.i }; focus.playroom = { r: 0, c: 0 }; return render();
    }
    if (a === 'tWin') {
      const t = TOUR(), c = o.choose; if (!c) return; const m = t.rounds[c.r][c.i];
      m.w = d.w === 'a' ? m.a : m.b; o.choose = null; advance(t); J.save('rally.tournament', t); render();
      if (t.champion) toast(t.champion + ' wins the tournament!', 6000);
      return;
    }
    if (a === 'tCancel') { o.choose = null; return render(); }
  }

  // ---------------------------------------------------------------- MY JOURNEY
  PG.journey = {
    async enter() { await loadSessions(); await loadMeta(); try { D.shots = await R.hubScreenshots(); } catch (e) { D.shots = []; } },
    render() {
      if (this.sub && this.sub.type === 'shot') return renderShot(this.sub);
      if (this.sub && this.sub.type === 'trophies') return renderTrophies();
      if (this.sub && this.sub.type === 'privacy') return renderPrivacy();
      const now = new Date(), wk = Date.now() - 7 * 864e5, mo = new Date(now.getFullYear(), now.getMonth(), 1).getTime(), yr = new Date(now.getFullYear(), 0, 1).getTime();
      const all = tracked(0), w = tracked(wk), m = tracked(mo), y = tracked(yr);
      const steamMin = S.games.filter((g) => g.launcher === 'steam').reduce((a, g) => a + (g.minutes || 0), 0);
      const aff = genreAffinity(), favGenre = Object.entries(aff).sort((a, b) => b[1] - a[1])[0];
      const bl = backlog(), name = P().profileName || 'Player 1';
      const since = (D.ses.list || [])[0];
      let h = hero('MY JOURNEY', esc(name), since ? 'JOYRYX has recorded your play since ' + new Date(since.start).toLocaleDateString() + '.' : 'Play something through JOYRYX and your history starts here.',
        btn('rename', 'Edit name', { icon: I.brush }) + btn('trophies', 'Trophy Room', { primary: true }) + btn('privacy', 'History and privacy', { icon: I.shield }),
        '<div class="pstats">' + stat('Recorded by JOYRYX', all.total ? dur(all.total) : '—', all.n ? all.n + ' sessions' : 'no sessions yet') + stat('Steam playtime', steamMin ? J.hours(steamMin) : '—', 'Steam\'s own total, counted separately') + stat('Favorite genre', favGenre ? esc(favGenre[0]) : '—', favGenre ? 'from your playtime' : 'needs Steam game info') + '</div>');
      const recap = (t, label) => '<button class="pf recap" data-a="recap" data-hint="Top games"><small>' + label + '</small><b>' + (t.total ? dur(t.total) : 'No play yet') + '</b><span>' + (t.total ? t.n + ' session' + (t.n === 1 ? '' : 's') + ' · ' + t.days + ' day' + (t.days === 1 ? '' : 's') + (t.games[0] ? ' · most: ' + esc(t.games[0].title) : '') : 'Recaps use only what JOYRYX recorded') + '</span><span class="wedge"></span></button>';
      h += '<section class="pgSec"><h2 class="pgH"><i></i>Recaps <span>JOYRYX-recorded play only</span></h2><div class="prow rail">' + recap(w, 'LAST 7 DAYS') + recap(m, now.toLocaleString(undefined, { month: 'long' }).toUpperCase()) + recap(y, String(now.getFullYear())) + '</div></section>';
      const recent = (D.ses.list || []).slice(-30).reverse();
      h += rail('Recent activity', '', recent.slice(0, 16).map((s) => { const g = J.byId(s.gameId); return '<button class="pf act' + (g ? '' : ' gone') + '" data-a="game" data-id="' + esc(s.gameId) + '" data-hint="Details"><small>' + esc(new Date(s.start).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })) + '</small><b>' + esc(s.title) + '</b><span>' + dur(s.end - s.start) + (s.how === 'recovered' ? ' · ended unexpectedly, time up to the last check' : '') + '</span></button>'; }), { empty: 'No sessions recorded yet. Start a game from JOYRYX and it appears here when you finish.' });
      const top = all.games.slice(0, 12).map((x) => { const g = J.byId(x.id); return g ? gameCard(g, 'game', dur(x.ms) + ' recorded') : ''; }).filter(Boolean);
      h += rail('Most played', 'recorded by JOYRYX', top);
      STATUSES.forEach(([st, label]) => {
        const list = allGames().filter((g) => (bl[g.id] || {}).status === st);
        if (list.length) h += rail(label, st === 'completed' ? 'A opens, Y changes status' : '', list.map((g) => gameCard(g, 'game', bl[g.id].rating ? '★'.repeat(bl[g.id].rating) : (bl[g.id].t ? 'since ' + new Date(bl[g.id].t).toLocaleDateString() : ''))));
      });
      if (!Object.keys(bl).length) h += '<section class="pgSec"><h2 class="pgH"><i></i>Backlog</h2><div class="pgEmpty">Press Y on any game here, in Discover or anywhere on these pages to put it on your backlog: Want to play, Playing, Paused, Completed or Dropped.</div></section>';
      h += rail('Screenshots', D.shots.length + ' from JOYRYX and Steam', D.shots.slice(0, 24).map((s, i) => '<button class="pf shot" data-a="shot" data-i="' + i + '" data-hint="View"><img src="' + esc('file:///' + s.path.replace(/\\/g, '/')) + '" alt="" loading="lazy"><small>' + esc(s.source + ' · ' + new Date(s.time).toLocaleDateString()) + '</small></button>'), { empty: 'No screenshots yet. Use Screenshot in the Guide while you play.' });
      return h;
    },
    hints(el) {
      if (this.sub && this.sub.type === 'shot') return [['◀▶', 'Previous / next'], ['y', P().shotFav && P().shotFav[(D.shots[this.sub.i] || {}).path] ? 'Unfavorite' : 'Favorite'], ['x', 'Recycle'], ['a', 'Show in folder'], ['b', 'Back']];
      return null;
    },
    press(k, el) {
      if (this.sub && this.sub.type === 'shot') {
        const o = this.sub, s = D.shots[o.i];
        if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, D.shots.length - 1); sfx('move'); render(); return true; }
        if (k === 'y' && s) { const f = P().shotFav || {}; f[s.path] = !f[s.path]; P().shotFav = f; J.saveP(); render(); return true; }
        if (k === 'x' && s) { J.confirmBox('Move this screenshot to the Recycle Bin?', s.name + '\nYou can restore it from the Recycle Bin.', 'Recycle', () => R.hubTrashShot(s.path).then((r) => { if (r.error) toast(r.error); else { D.shots.splice(o.i, 1); o.i = Math.min(o.i, D.shots.length - 1); if (!D.shots.length) this.sub = null; } go('journey'); }), true); return true; }
        if (k === 'a' && s) { R.hubShowShot(s.path); return true; }
      }
      if (this.sub && this.sub.type === 'trophies' && k === 'x') { const el2 = focused(); if (el2 && el2.dataset.pin) { togglePin(el2.dataset.pin); render(); } return true; }
      return false;
    },
    act(a, d) {
      if (a === 'game') return openGame(d.id);
      if (a === 'rename') return J.openTextIn({ title: 'Your name in JOYRYX', value: P().profileName || '', cancel: () => go('journey'), done: (v) => { P().profileName = String(v || '').trim().slice(0, 24); J.saveP(); go('journey'); } });
      if (a === 'trophies') return openSub('journey', { type: 'trophies' });
      if (a === 'privacy') return openSub('journey', { type: 'privacy' });
      if (a === 'shot') return openSub('journey', { type: 'shot', i: +d.i });
      if (a === 'recap') return toast('Your top games are in Most played below');
      if (a === 'retention') { const opts = [0, 30, 90, 365]; const cur = D.ses.keepDays || 0; const nx = opts[(opts.indexOf(cur) + 1) % opts.length]; return R.hubRetention(nx).then((r) => { D.ses.keepDays = r.keepDays; loadSessions().then(render); }); }
      if (a === 'clearHist') return J.confirmBox('Delete your JOYRYX play history?', 'Recorded sessions and recaps are deleted from this PC. Steam\'s own playtime is not affected.', 'Delete history', () => R.hubClearSessions(0).then(() => loadSessions().then(() => go('journey'))), true);
      if (a === 'recapToggle') { P().recapOff = !P().recapOff; J.saveP(); return render(); }
      if (a === 'pinAch') return pinAchievements(d.id);
    }
  };
  function renderShot(o) {
    const s = D.shots[o.i]; if (!s) return '<div class="pgEmpty">No screenshot</div>';
    const fav = P().shotFav && P().shotFav[s.path];
    return '<div class="shotView"><img src="' + esc('file:///' + s.path.replace(/\\/g, '/')) + '" alt=""><div class="shotBar"><b>' + (fav ? '★ ' : '') + esc(s.name) + '</b><span>' + esc(s.source + ' · ' + new Date(s.time).toLocaleString() + ' · ' + (o.i + 1) + ' of ' + D.shots.length) + '</span></div></div><div class="prow" style="display:none"><button class="pf" data-a="none"></button></div>';
  }
  function renderPrivacy() {
    const k = D.ses.keepDays || 0;
    return '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>HISTORY AND PRIVACY</span><h1>Your history stays on this PC</h1><p>JOYRYX records when games start and stop, only on this PC. Nothing is uploaded.</p></div></header>' +
      '<div class="prow pgList">' + tile('retention', I.clock, 'Keep history', k ? 'for ' + k + ' days, older sessions are deleted' : 'forever (until you delete it)', { hint: 'Change' }) +
      tile('recapToggle', I.layers, 'Recap after each game', P().recapOff ? 'off' : 'on', { hint: 'Change' }) + tile('clearHist', I.shield, 'Delete play history', (D.ses.list || []).length + ' sessions recorded', { hint: 'Delete' }) + '</div>';
  }
  // ---- Trophy Room (signature): completed games, pinned real achievements, milestones from real records
  const pins = () => P().trophyPins || [];
  function togglePin(key) { const p = pins().slice(), i = p.indexOf(key); if (i >= 0) p.splice(i, 1); else p.push(key); P().trophyPins = p.slice(-60); J.saveP(); }
  function milestones() {
    const t = tracked(0), out = [];
    if ((D.ses.list || []).length) out.push(['First session recorded', new Date(D.ses.list[0].start).toLocaleDateString()]);
    [[10, '10 hours'], [50, '50 hours'], [100, '100 hours']].forEach(([h, l]) => { if (t.total >= h * 3.6e6) out.push([l + ' recorded in JOYRYX', '']); });
    const done = Object.values(backlog()).filter((b) => b.status === 'completed').length;
    [[1, 'First game completed'], [10, '10 games completed']].forEach(([n, l]) => { if (done >= n) out.push([l, 'marked by you']); });
    return out;
  }
  function renderTrophies() {
    const bl = backlog(), done = allGames().filter((g) => (bl[g.id] || {}).status === 'completed'), p = pins();
    const pinned = (P().trophyAch || []).filter((a) => p.includes('ach:' + a.key));
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>TROPHY ROOM</span><h1>Your collection</h1><p>Completed games you marked, real achievements you pin, and milestones from your recorded play. X pins or unpins.</p></div></header>';
    h += grid('Completed games', done.length + ' marked completed', done.map((g) => '<button class="pf trophy" data-a="game" data-id="' + esc(g.id) + '" data-pin="game:' + esc(g.id) + '" data-hint="Details"><span class="tArt">' + (art(g).cover ? '<img src="' + esc(art(g).cover) + '" alt="">' : '') + '</span><b>' + (p.includes('game:' + g.id) ? '📌 ' : '') + esc(g.title) + '</b><small>' + (bl[g.id].rating ? '★'.repeat(bl[g.id].rating) : 'Completed') + '</small></button>'), { cols: 6, empty: 'Mark a game Completed with Y and it takes a place here.' });
    const steamGames = S.games.filter((g) => g.launcher === 'steam').sort((a, b) => (b.minutes || 0) - (a.minutes || 0)).slice(0, 10);
    h += rail('Achievements to pin', 'Steam, with your Steam Web API key · pick a game to load its unlocked achievements', steamGames.map((g) => gameCard(g, 'pinAch', J.hours(g.minutes) + ' played')));
    h += grid('Pinned achievements', 'real unlocks from Steam', pinned.map((a) => '<button class="pf trophy ach" data-a="none" data-pin="ach:' + esc(a.key) + '" data-hint="Unpin with X">' + (a.icon ? '<img src="' + esc(a.icon) + '" alt="">' : '') + '<b>' + esc(a.name) + '</b><small>' + esc(a.game + (a.when ? ' · ' + new Date(a.when).toLocaleDateString() : '')) + '</small></button>'), { cols: 5, empty: 'None pinned yet.' });
    h += grid('JOYRYX milestones', 'from your own records, not launcher achievements', milestones().map(([t, s]) => '<button class="pf trophy mile" data-a="none"><span class="tIco">' + ic(I.trophy) + '</span><b>' + esc(t) + '</b><small>' + esc(s) + '</small></button>'), { cols: 5, empty: 'Milestones appear as you play through JOYRYX.' });
    return h;
  }
  async function pinAchievements(id) {
    const g = J.byId(id), appid = g && appidOf(g); if (!appid) return;
    toast('Loading achievements for ' + g.title + '…');
    let r; try { r = await R.gameAchievements(appid); } catch (e) { r = null; }
    const list = r && r.items;
    if (!r || r.error || !Array.isArray(list)) { toast(r && r.error === 'nokey' ? 'Add your Steam Web API key in Settings to load achievements' : r && r.error === 'private' ? 'Your Steam game details are private, so achievements cannot be read' : r && r.error === 'none' ? g.title + ' has no Steam achievements' : 'Could not load achievements for this game'); return; }
    const got = list.filter((a) => a.done).slice(0, 200);
    if (!got.length) { toast('No unlocked achievements in ' + g.title + ' yet'); return; }
    const store = (P().trophyAch || []).filter((a) => a.appid !== appid);
    got.forEach((a) => store.push({ key: appid + ':' + a.name, appid, game: g.title, name: a.name, icon: /^https:/.test(a.icon || '') ? a.icon : '', when: a.when > 1 ? a.when : 0 }));
    P().trophyAch = store.slice(-500); J.saveP();
    const p = pins().slice(); got.slice(0, 3).forEach((a) => { const k = 'ach:' + appid + ':' + a.name; if (!p.includes(k)) p.push(k); }); P().trophyPins = p; J.saveP();
    toast(got.length + ' unlocked achievement' + (got.length === 1 ? '' : 's') + ' found. The first three are pinned; X unpins.');
    render();
  }

  // ---------------------------------------------------------------- COMMAND
  const pct = (v) => (v == null ? '<span class="na">n/a</span>' : v + '%');
  const gb = (b) => (b / 1073741824).toFixed(b > 107374182400 ? 0 : 1) + ' GB';
  PG.command = {
    async enter() {
      const tick = async () => { try { D.mon = await R.hubMonitor(); } catch (e) { D.mon = null; } if (S.tab === 'command' && !J.busy() && !this.sub) updateMon(); };
      await tick(); clearInterval(monT);
      // Sample every 3 s only while this page is open; stops on leaving and while a game runs
      monT = setInterval(() => { if (S.tab !== 'command') { clearInterval(monT); monT = null; return; } if (!S.running) tick(); }, 3000);
    },
    render() {
      if (this.sub && this.sub.type === 'profiles') return renderProfiles();
      const m = D.mon;
      let h = hero('COMMAND', 'Your PC', m ? esc(m.cpuName || 'This PC') + ' · ' + m.cores + ' threads · up ' + dur(m.uptime * 1000) : 'Reading this PC…',
        btn('cc', 'Control Center', { primary: true }) + btn('tune', 'Quick Tune', { icon: I.bolt }) + btn('profiles', 'Game Profiles', { icon: I.layers }),
        '<div class="pstats" id="monStats">' + monStats(m) + '</div>');
      h += grid('Settings', '', [
        tile('ccSec', I.screen, 'Display & TV', 'resolution, refresh rate, HDR, TV mode', { data: ' data-sec="display"' }),
        tile('ccSec', I.sound, 'Sound', 'output device, volume, per-app volume', { data: ' data-sec="sound"' }),
        tile('ccSec', I.wifi, 'Wi-Fi', 'networks and connection', { data: ' data-sec="wifi"' }),
        tile('ccSec', I.link, 'Bluetooth', 'pair controllers and headsets', { data: ' data-sec="bluetooth"' }),
        tile('pads', I.pad, 'Controllers', 'set up buttons, battery, Menu button'),
        tile('ccSec', I.disk, 'Storage', 'free space, what is filling your drives', { data: ' data-sec="storage"' }),
        tile('ccSec', I.shield, 'Game Doctor', 'checks for common game problems', { data: ' data-sec="doctor"' }),
        tile('ccSec', I.cpu, 'Running apps', 'see and close apps you started', { data: ' data-sec="apps"' }),
        tile('ccSec', I.bolt, 'Power', 'sleep, restart, shut down', { data: ' data-sec="power"' })
      ], { cols: 3 });
      return h;
    },
    press() { return false; },
    act(a, d) {
      if (this.sub && this.sub.type === 'profiles') return profAct(a, d);
      if (a === 'cc') return J.openCC('power');
      if (a === 'ccSec') return J.openCC(d.sec);
      if (a === 'tune') return J.openPanel('tune');
      if (a === 'pads') return J.startSetup(J.activePad());
      if (a === 'profiles') return openSub('command', { type: 'profiles' });
    }
  };
  function monStats(m) {
    if (!m) return stat('CPU', '—') + stat('Memory', '—');
    const d = (m.drives || [])[0];
    return stat('CPU', pct(m.cpu), 'all cores') + stat('Graphics', pct(m.gpu), m.gpu == null ? 'not reported on this PC' : '3D engine') +
      stat('Memory', Math.round(m.ram.used / m.ram.total * 100) + '%', gb(m.ram.used) + ' of ' + gb(m.ram.total)) +
      (d ? stat('Drive ' + esc(d.root.replace(/\\$/, '')), gb(d.free) + ' free', 'of ' + gb(d.total)) : '') + stat('Temperatures', '<span class="na">n/a</span>', 'Windows does not report them without vendor tools');
  }
  function updateMon() { const el = $('monStats'); if (el) el.innerHTML = monStats(D.mon); }
  // ---- Game Profiles (signature): reuses the per-game launch settings JOYRYX already applies and undoes
  function renderProfiles() {
    const games = (P().games ? Object.keys(P().games) : []).map((id) => J.byId(id)).filter(Boolean);
    const withProf = games.filter((g) => { const o = J.gameOpt(g.id); return o.profile !== 'balanced' || o.fps || o.cap || o.volume != null; });
    const last = P().profileLog || [];
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>GAME PROFILES</span><h1>Per-game settings</h1><p>JOYRYX applies a game\'s profile only when that game actually starts, and puts your previous settings back when it ends, fails to start, or JOYRYX restarts after a crash.</p></div></header>';
    h += grid('Games with a profile', withProf.length + ' set up', withProf.map((g) => { const o = J.gameOpt(g.id), p = J.PROFILES.find((x) => x.id === o.profile) || {}; return tile('editProf', I.layers, g.title, [p.t, o.volume != null ? 'volume ' + o.volume + '%' : '', o.fps ? 'FPS counter' : '', o.cap ? 'cap ' + o.cap + ' fps' : ''].filter(Boolean).join(' · '), { data: ' data-id="' + esc(g.id) + '"', hint: 'Edit' }); }), { cols: 3, empty: 'No profiles yet. Pick a game below.' });
    const recentG = J.recents().filter((g) => !withProf.includes(g)).slice(0, 12);
    h += rail('Add a profile', 'opens the game\'s launch settings', recentG.map((g) => gameCard(g, 'editProf', 'No profile')));
    if (withProf.length) h += '<div class="prow pgBtns">' + btn('resetProf', 'Turn off all profiles', { icon: I.back }) + '</div>';
    if (last.length) h += '<section class="pgSec"><h2 class="pgH"><i></i>Recent results</h2><div class="pgLog">' + last.slice(-6).reverse().map((l) => '<p><b>' + esc(l.title) + '</b> ' + esc(l.note) + ' <small>' + esc(new Date(l.t).toLocaleString()) + '</small></p>').join('') + '</div></section>';
    return h;
  }
  function profAct(a, d) {
    if (a === 'editProf' || a === 'game') return openGame(d.id);
    if (a === 'resetProf') return J.confirmBox('Turn off every game profile?', 'Games launch with your normal settings again. Nothing on the PC changes right now.', 'Turn off', () => { Object.keys(P().games || {}).forEach((id) => { P().games[id] = Object.assign({}, P().games[id], { profile: 'balanced', fps: false, cap: 0, volume: null }); }); J.saveP(); go('command'); }, true);
  }

  // ---------------------------------------------------------------- WORKSHOP
  const STUDIO_SECTIONS = [['hero', 'Featured game'], ['side', 'Library panel'], ['recent', 'Jump back in'], ['dock', 'Library, Store, Friends, Emulators'], ['launchers', 'Launchers']];
  function studio() { return Object.assign({ hide: {}, order: ['dock', 'launchers'], presets: {} }, P().studio || {}); }
  function applyStudio() {
    const st = studio(), h = st.hide || {}, b = document.body;
    STUDIO_SECTIONS.forEach(([id]) => b.classList.toggle('hide-' + id, !!h[id]));
    b.classList.toggle('studio-swap', st.order[0] === 'launchers');
  }
  PG.workshop = {
    async enter() { await J.adLoad(); },
    render() {
      if (this.sub && this.sub.type === 'studio') return renderStudio(this.sub);
      let h = hero('WORKSHOP', 'Make JOYRYX yours', 'Theme: <b>' + esc(J.themeName()) + '</b>. Everything here can be undone; Reset to Solar Ember is always on this page.',
        btn('studio', 'Dashboard Studio', { primary: true }) + btn('themes', 'Themes', { icon: I.brush }) + btn('plugins', 'Plugins', { icon: I.layers }) + btn('get', 'Get more', { icon: I.gift }) + btn('reset', 'Reset to Solar Ember', { icon: I.back }));
      h += grid('Create', '', [
        tile('maker', I.brush, 'Make a theme', 'colors, font, corners, background, live preview'),
        tile('intro', I.film, 'Boot animation', P().introVideo ? 'your video · A to change' : 'official JOYRYX intro · A to use your own video'),
        tile('introReset', I.back, 'Official intro', P().introVideo ? 'switch back to the JOYRYX animation' : 'in use', { disabled: !P().introVideo }),
        tile('folder', I.layers, 'My add-ons folder', 'templates and the developer guide'),
        tile('guide', I.chat, 'How to make add-ons', 'themes, plugins and the catalog')
      ], { cols: 3 });
      return h;
    },
    press() { return false; },
    act(a, d) {
      if (this.sub && this.sub.type === 'studio') return studioAct(a, d);
      if (a === 'studio') return openSub('workshop', { type: 'studio', draft: JSON.parse(JSON.stringify(studio())) });
      if (a === 'themes') return J.openAddons('themes', () => go('workshop'));
      if (a === 'plugins') return J.openAddons('plugins', () => go('workshop'));
      if (a === 'get') return J.openAddons('get', () => go('workshop'));
      if (a === 'maker') return J.openMaker(() => go('workshop'));
      if (a === 'folder' || a === 'guide') return J.openAddons('make', () => go('workshop'));
      if (a === 'reset') return J.confirmBox('Reset to Solar Ember?', 'Your themes stay installed; only the active one changes. Your accent color goes back to Solar Ember too.', 'Reset', () => { P().accent = 0; P().accentOverTheme = false; J.saveP(); J.applyTheme(null).then(() => go('workshop')); }, false);
      if (a === 'intro') return J.openFiles({ pick: ['video'], title: 'Pick a boot video (MP4 or WebM, it is cut off after 8 seconds)', onPick: (it) => { if (!/\.(mp4|webm)$/i.test(it.path)) { toast('Use an MP4 or WebM video'); return; } P().introVideo = it.path; J.saveP(); toast('Boot animation set. It plays next time JOYRYX starts (muted, skippable).'); go('workshop'); }, back: () => go('workshop') });
      if (a === 'introReset') { if (!P().introVideo) return; P().introVideo = null; J.saveP(); toast('Back to the official JOYRYX intro'); return render(); }
    }
  };
  // ---- Dashboard Studio (signature)
  function renderStudio(o) {
    const st = o.draft;
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>DASHBOARD STUDIO</span><h1>Arrange Home</h1><p>Show, hide and reorder Home sections. Save to apply; Cancel leaves Home as it was. The tab row, Guide and this page always stay reachable.</p></div></header>';
    h += '<div class="prow pgList">' + STUDIO_SECTIONS.map(([id, t]) => tile('sToggle', st.hide[id] ? I.back : I.layers, t, st.hide[id] ? 'hidden' : 'shown', { data: ' data-id2="' + id + '"', hint: st.hide[id] ? 'Show' : 'Hide', cls: st.hide[id] ? 'off' : '' })).join('') + '</div>';
    h += '<div class="prow pgList">' + tile('sOrder', I.layers, 'Lower rows order', st.order[0] === 'dock' ? 'shortcut cards first, then launchers' : 'launchers first, then shortcut cards', { hint: 'Swap' }) + '</div>';
    const names = Object.keys(st.presets || {});
    h += '<div class="prow pgList">' + names.map((n) => tile('sLoad', I.star, n, 'saved layout · A loads it, X deletes', { data: ' data-name="' + esc(n) + '"' })).join('') + tile('sSave', I.plus, 'Save as a named layout', '') + '</div>';
    h += '<div class="prow pgBtns">' + btn('sApply', 'Save and apply', { primary: true }) + btn('sCancel', 'Cancel', { icon: I.back }) + btn('sReset', 'Default layout', { icon: I.back }) + '</div>';
    return h;
  }
  function studioAct(a, d) {
    const o = PG.workshop.sub, st = o.draft;
    if (a === 'sToggle') { st.hide[d.id2] = !st.hide[d.id2]; if (['hero', 'recent', 'dock', 'launchers'].every((k) => st.hide[k])) { st.hide[d.id2] = false; toast('Keep at least one Home row'); } return render(); }
    if (a === 'sOrder') { st.order = st.order.slice().reverse(); return render(); }
    if (a === 'sSave') return J.openTextIn({ title: 'Name this layout', value: '', cancel: () => go('workshop'), done: (v) => { v = String(v || '').trim().slice(0, 30); if (v) { st.presets = Object.assign({}, st.presets, { [v]: { hide: Object.assign({}, st.hide), order: st.order.slice() } }); } go('workshop'); } });
    if (a === 'sLoad') { const p = st.presets[d.name]; if (p) { st.hide = Object.assign({}, p.hide); st.order = p.order.slice(); toast('Loaded ' + d.name + '. Save to apply.'); } return render(); }
    if (a === 'sApply') { P().studio = st; J.saveP(); applyStudio(); J.renderAll(); toast('Home layout saved'); PG.workshop.sub = null; return render(); }
    if (a === 'sCancel') { PG.workshop.sub = null; return render(); }
    if (a === 'sReset') { st.hide = {}; st.order = ['dock', 'launchers']; return render(); }
  }
  const wsPress = PG.workshop.press;
  PG.workshop.press = function (k, el) {
    if (this.sub && this.sub.type === 'studio' && k === 'x' && el && el.dataset.a === 'sLoad') { delete this.sub.draft.presets[el.dataset.name]; render(); return true; }
    return wsPress.call(this, k, el);
  };

  // ---------------------------------------------------------------- ARCADE
  // Console generations and when each system came out (facts about the systems, not the games)
  const ERAS = [
    { id: 'g2', t: '1977–1983', n: 'Second generation', sys: { atari2600: 1977 } },
    { id: 'g3', t: '1983–1990', n: 'Third generation', sys: { nes: 1983, mastersystem: 1985, atari7800: 1986 } },
    { id: 'g4', t: '1987–1994', n: 'Fourth generation', sys: { pce: 1987, genesis: 1988, megadrive: 1988, gb: 1989, gamegear: 1990, snes: 1990, neogeo: 1990 } },
    { id: 'g5', t: '1994–1999', n: 'Fifth generation', sys: { saturn: 1994, psx: 1994, n64: 1996, gbc: 1998 } },
    { id: 'g6', t: '1998–2005', n: 'Sixth generation', sys: { dreamcast: 1998, ps2: 2000, gba: 2001, gamecube: 2001, xbox: 2001 } },
    { id: 'g7', t: '2004–2012', n: 'Seventh generation', sys: { nds: 2004, psp: 2004, wii: 2006 } },
    { id: 'arcade', t: 'Arcade', n: 'Arcade', sys: { arcade: null, mame: null, fbneo: null } }
  ];
  const eraOf = (g) => ERAS.find((e) => g.system in e.sys) || null;
  // JOYRYX Retro: your own game files, played with the emulators built into JOYRYX. Pick a console, then a game.
  const RDEV = {
    cart: '<svg viewBox="0 0 200 140" aria-hidden="true"><rect class="fl" x="62" y="14" width="76" height="58" rx="6"/><rect class="sc" x="74" y="24" width="52" height="26" rx="3"/><rect class="fl" x="14" y="56" width="172" height="70" rx="16"/><path class="ln" d="M54 56v-6h92v6M14 108h172"/><circle class="lt" cx="40" cy="92" r="5"/><rect class="sc" x="120" y="84" width="44" height="14" rx="7"/></svg>',
    handheld: '<svg viewBox="0 0 200 140" aria-hidden="true"><rect class="fl" x="52" y="4" width="96" height="132" rx="14"/><rect class="sc" x="64" y="16" width="72" height="56" rx="4"/><path class="ln" d="M78 92v20M68 102h20M90 126h20"/><circle class="lt" cx="122" cy="106" r="7"/><circle class="lt" cx="136" cy="94" r="7"/></svg>',
    dual: '<svg viewBox="0 0 200 140" aria-hidden="true"><rect class="fl" x="44" y="2" width="112" height="64" rx="10"/><rect class="sc" x="62" y="10" width="76" height="48" rx="3"/><rect class="fl" x="44" y="72" width="112" height="66" rx="10"/><rect class="sc" x="72" y="80" width="56" height="42" rx="3"/><path class="ln" d="M56 96v14M49 103h14"/><circle class="lt" cx="144" cy="100" r="5"/><circle class="lt" cx="144" cy="114" r="5"/></svg>',
    disc: '<svg viewBox="0 0 200 140" aria-hidden="true"><rect class="fl" x="14" y="50" width="172" height="76" rx="14"/><ellipse class="sc" cx="100" cy="50" rx="56" ry="18"/><ellipse class="ln" cx="100" cy="50" rx="14" ry="5"/><circle class="lt" cx="34" cy="104" r="5"/><rect class="sc" x="128" y="96" width="40" height="12" rx="6"/><path class="ln" d="M14 88h172"/></svg>',
    arcade: '<svg viewBox="0 0 200 140" aria-hidden="true"><path class="fl" d="M62 2h76l6 16v52l14 26v42H42V96l14-26V18z"/><rect class="sc" x="70" y="22" width="60" height="44" rx="3"/><path class="ln" d="M60 86h80M80 98v-10M62 10h76"/><circle class="lt" cx="80" cy="86" r="5"/><circle class="lt" cx="112" cy="92" r="5"/><circle class="lt" cx="126" cy="92" r="5"/></svg>'
  };
  const RX = { info: null, states: null, importing: false, ra: null, raLib: null, raAt: 0, ss: {}, carts: {}, cartsAsked: {} };
  // console photos (from Wikipedia, saved on this PC); asked for once per console
  // A console that got no photo (offline, Wikipedia busy) is asked again after a couple of minutes.
  async function cartsLoad(ids) {
    const now = Date.now();
    const want = ids.filter((id) => id && !RX.carts[id] && !(RX.cartsAsked[id] > now)); if (!want.length || !R.retroConsoleArt) return;
    want.forEach((id) => { RX.cartsAsked[id] = now + 120e3; });
    const r = await R.retroConsoleArt(want).catch(() => ({}));
    let any = false; for (const [id, f] of Object.entries(r || {})) if (f) { RX.carts[id] = f; any = true; }
    if (any && S.tab === 'arcade') render();
  }
  // every console card asks for its photo when it's drawn (collected into one request per screen)
  let cartsQ = null;
  function cartsWant(id) {
    if (RX.carts[id] || RX.cartsAsked[id] > Date.now()) return;
    if (!cartsQ) { cartsQ = new Set(); setTimeout(() => { const ids = [...cartsQ]; cartsQ = null; cartsLoad(ids); }, 0); }
    cartsQ.add(id);
  }
  // RetroAchievements: the person's profile and their progress on every retro game in the library
  async function raLoad(force) {
    if (!J.svcConnected || !J.svcConnected('ra')) { RX.ra = null; RX.raLib = null; return; }
    if (!force && Date.now() - RX.raAt < 5 * 60e3 && RX.raLib) return;
    RX.raAt = Date.now();
    const [p, lib] = await Promise.all([R.raProfile().catch(() => null), R.raLibrary((S.emu || []).map((g) => ({ id: g.id, title: g.title, system: g.system, file: g.file }))).catch(() => null)]);
    RX.ra = p && !p.error ? p : { error: (p && p.error) || 'error' };
    RX.raLib = lib && lib.games ? lib.games : {};
    if (S.tab === 'arcade') render();
  }
  async function retroLoad(force) { if (!RX.info || force) { try { RX.info = await R.retroInfo(); } catch (e) {} } return RX.info; }
  if (R.onRetroInfo) R.onRetroInfo((i) => { RX.info = i; if (S.tab === 'arcade') render(); });
  const rsys = (id) => ((RX.info && RX.info.systems) || []).find((x) => x.id === id) || { id, t: id, c: '#888', family: 'cart', maker: '', builtin: true };
  const OPTS = {
    bezel: [['console', 'Console art'], ['art', 'Game art'], ['minimal', 'Minimal'], ['off', 'Off (black bars)']],
    look: [['sharp', 'Sharp pixels'], ['smooth', 'Smooth'], ['crt', 'CRT TV'], ['lcd', 'Handheld LCD']],
    size: [['fit', 'Original shape'], ['full', 'Fill the screen']],
    hint: [[true, 'Show'], [false, 'Hide']], autosave: [[true, 'On'], [false, 'Off']], engine: [['builtin', 'Built into JOYRYX'], ['retroarch', 'RetroArch']]
  };
  const optName = (k, v) => ((OPTS[k] || []).find((o) => o[0] === v) || [v, String(v)])[1];
  function consoleCard(id, n) {
    const x = rsys(id);
    const ph = RX.carts[id];
    if (!ph) cartsWant(id);
    return '<button class="pf rsys' + (ph ? ' photo' : '') + '" data-a="rsys" data-sys="' + esc(id) + '" data-hint="Open" style="--sc:' + esc(x.c) + '">' + (ph ? '<span class="rsStage"><img src="' + esc(J.fileUrl(ph)) + '" alt="' + esc(x.full || x.t) + '"></span>' : '<span class="rsDev">' + (RDEV[x.family] || RDEV.cart) + '</span>') +
      '<span class="rsText"><small>' + esc((x.maker || '') + (x.year ? ' · ' + x.year : '')) + '</small><b>' + esc(x.t) + '</b><span>' + n + ' game' + (n === 1 ? '' : 's') + (x.builtin ? '' : x.standalone === 'pcsx2' ? ' · PCSX2' : ' · RetroArch') + '</span></span><span class="rsStripe"></span></button>';
  }
  function retroCard(g) {
    const A = art(g), x = rsys(g.system);
    return '<button class="pf gcard rgame" data-a="rplay" data-id="' + esc(g.id) + '" data-hint="Play" style="--sc:' + esc(x.c) + '">' +
      '<span class="gcArt rArt" style="--sc:' + esc(x.c) + (A.cover ? ';--a:url(\'' + esc(A.cover) + '\')' : '') + '"><span class="rLabel"><small>' + esc(x.t) + '</small><b>' + esc(g.title) + '</b></span>' + (A.cover ? '<img src="' + esc(A.cover) + '" alt="" loading="lazy" decoding="async">' : '') + '</span>' +
      (S.fav[g.id] ? '<em class="gcTag">★</em>' : '') + raBadge(g) + '<span class="gcText"><b>' + esc(g.title) + '</b><small>' + esc(g.lastPlayed ? 'played ' + J.ago(g.lastPlayed) : x.t) + '</small></span><span class="wedge"></span></button>';
  }
  function raBadge(g) {
    const p = RX.raLib && RX.raLib[g.id]; if (!p || !p.total) return '';
    const all = p.done >= p.total, pct = Math.round(p.done / p.total * 100);
    return '<em class="raBadge' + (all ? ' all' : p.done ? '' : ' none') + '" title="RetroAchievements">' + svg(I.trophy) + (all ? 'Mastered' : p.done + '/' + p.total) + '<i style="width:' + pct + '%"></i></em>';
  }
  const rstep = (n, t, d, extra) => '<div class="rStep"><span class="rN">' + n + '</span><div><b>' + esc(t) + '</b><p>' + d + '</p>' + (extra || '') + '</div></div>';
  PG.arcade = {
    async enter() { try { await R.hubTags().then((t) => { D.tags = t; }); } catch (e) {} await retroLoad(true); raLoad(false); cartsLoad([...new Set((S.emu || []).map((g) => g.system))]); },
    render() {
      const o = this.sub;
      if (o && o.type === 'time') return renderTime(o);
      if (o && o.type === 'rsys') return renderSystem(o);
      if (o && o.type === 'radd') return renderAdd(o);
      if (o && o.type === 'rbios') return renderBios();
      if (o && o.type === 'rset') return renderRetroSettings(o);
      if (o && o.type === 'rstates') return renderStates();
      if (o && o.type === 'rach') return renderAch(o);
      const emu = S.emu || [];
      const recent = emu.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed), favs = emu.filter((g) => S.fav[g.id]);
      const cont = recent[0];
      const bySys = {}; emu.forEach((g) => { bySys[g.system] = (bySys[g.system] || 0) + 1; });
      const order = Object.keys(bySys).sort((a, b) => { const A = rsys(a), B = rsys(b); return (A.maker || '').localeCompare(B.maker || '') || (A.year || 9999) - (B.year || 9999); });
      const biosMissing = ((RX.info && RX.info.bios) || []).filter((b) => b.required && !b.ok && bySys[b.id]);
      let h = hero({ logo: 'RETRO' }, cont ? 'Continue ' + esc(cont.title) : 'Your retro console',
        emu.length ? emu.length + ' game' + (emu.length === 1 ? '' : 's') + ' on ' + order.length + ' console' + (order.length === 1 ? '' : 's') + ' · emulators built in, nothing else to install' : 'Play your own retro games with emulators built right into JOYRYX. Add your game files and they show up here, sorted by console.',
        (cont ? btn('rcont', 'Continue', { primary: true, data: ' data-id="' + esc(cont.id) + '"' }) : btn('radd', 'Add games', { primary: true })) + (cont ? btn('radd', 'Add games', { icon: I.plus }) : '') + btn('scan', 'Rescan', { icon: I.dice }) + btn('rscrape', 'Scrape art', { icon: I.layers }) + btn('rset', 'Retro settings', { icon: I.brush }),
        '<div class="pstats">' + stat('Consoles', String(order.length), '') + stat('Games', String(emu.length), '') + stat('BIOS', biosMissing.length ? '<span class="na">' + biosMissing.length + ' missing</span>' : 'OK', biosMissing.length ? 'some games need them' : '') + '</div>');
      if (!emu.length) {
        h += '<section class="pgSec rOnboard"><h2 class="pgH"><i></i>Set up your retro console <span>about two minutes</span></h2><div class="rSteps">' +
          rstep(1, 'Get your games ready', 'Use game files (ROMs) you own. Cartridge games are single files like <code>.sfc</code> or <code>.zip</code>. For disc games, <code>.chd</code> works best.') +
          rstep(2, 'Add them to JOYRYX', 'Press <b>Import games</b> and pick the folder or USB stick they are on. JOYRYX copies each game into the right console for you.') +
          rstep(3, 'Add BIOS files if a console needs them', 'A few consoles (PlayStation, Sega CD, Saturn and others) use a BIOS file from the real console. BIOS files shows which.') +
          rstep(4, 'Pick a console, pick a game, play', 'Pause any time with <b>Home</b>, or hold <b>Select + Start</b>, to save, load or quit.') + '</div>' +
          '<div class="prow pgBtns">' + btn('rimport', 'Import games', { primary: true }) + btn('ropen', 'Open my games folder', { icon: I.disk }) + btn('rbios', 'BIOS files', { icon: I.shield }) + '</div></section>';
      }
      if (order.length) h += '<section class="pgSec"><h2 class="pgH"><i></i>Pick a console <span>A opens its games</span></h2><div class="prow rail rsysRail">' + order.map((id) => consoleCard(id, bySys[id])).join('') + '</div></section>';
      if (biosMissing.length) h += '<div class="prow pgBtns rWarn">' + btn('rbios', biosMissing.map((b) => b.t).join(', ') + ' need' + (biosMissing.length === 1 ? 's' : '') + ' a BIOS file to start', { icon: I.shield }) + '</div>';
      h += rail('Recently played', '', recent.slice(0, 16).map(retroCard));
      if (RX.ra && !RX.ra.error) {
        const r = RX.ra, lib = Object.values(RX.raLib || {}), mastered = lib.filter((x) => x.total && x.done >= x.total).length, playing = lib.filter((x) => x.done && x.done < x.total).length;
        h += '<section class="pgSec"><h2 class="pgH"><i></i>Achievements <span>RetroAchievements · A opens</span></h2><div class="prow rail raRail">' +
          '<button class="pf raMe" data-a="rach" data-hint="Open achievements">' + (r.pic ? '<img src="' + esc(r.pic) + '" alt="">' : '') + '<span><small>RETROACHIEVEMENTS</small><b>' + esc(r.user) + '</b><span>' + r.points.toLocaleString() + ' points' + (r.rank ? ' · rank ' + Number(r.rank).toLocaleString() : '') + '</span><span>' + mastered + ' mastered · ' + playing + ' in progress</span></span></button>' +
          r.recent.slice(0, 8).map((a) => '<button class="pf raAch" data-a="rach" data-hint="Open achievements"><img src="' + esc(a.badge) + '" alt=""><span><b>' + esc(a.title) + '</b><small>' + esc(a.game) + ' · ' + a.points + ' pts</small></span></button>').join('') + '</div></section>';
      }
      h += rail('Favorites', '', favs.map(retroCard));
      h += grid('Tools', '', [
        tile('rscrape', I.layers, 'Scraper', 'box art, screenshots and logos, like Batocera'), tile('radd', I.plus, 'Add games', 'import from a folder or USB, step by step'), tile('rbios', I.shield, 'BIOS files', 'what each console needs, and add them'),
        tile('rset', I.brush, 'Retro settings', 'console art, CRT look, screen shape'), tile('rstates', I.layers, 'Save states', 'every save you made in JOYRYX'),
        tile('time', I.time, 'Time Machine', 'your games by console generation'), tile('files', I.disk, 'Game files', 'copy, move and sort ROMs'),
        tile('rach', I.trophy, 'Achievements', RX.ra && !RX.ra.error ? RX.ra.points.toLocaleString() + ' points on RetroAchievements' : 'connect RetroAchievements, free'),
        tile('rconn', I.link || I.plus, 'Retro previews & more', J.svcConnected && J.svcConnected('ra') ? 'connected services' : 'achievements, videos, art'),
        tile('rps2', I.pad, 'PlayStation 2', 'set up PCSX2 and your PS2 BIOS'), tile('remus', I.layers, 'Emulators inside JOYRYX', 'RetroArch and PCSX2: get, update or remove'), tile('rbiosadd', I.shield, 'Add BIOS files', 'from a folder or USB stick')
      ], { cols: 4 });
      return h;
    },
    press(k, el) {
      const o = this.sub;
      if (k === 'b' && o && o.parent) { this.sub = o.parent; render(); return true; }
      if (k === 'x' && el && (el.dataset.a === 'rplay' || el.dataset.a === 'rachgame')) { openGame(el.dataset.id); return true; }
      if (k === 'y' && el && el.dataset.a === 'rplay') { const id = el.dataset.id; S.fav[id] = !S.fav[id]; J.save('rally.fav', S.fav); toast(S.fav[id] ? 'Added to favorites' : 'Removed from favorites'); render(); return true; }
      if ((k === 'left' || k === 'right') && el && el.dataset.a === 'ropt') { cycleOpt(el.dataset.k, k === 'left' ? -1 : 1); return true; }
      return false;
    },
    hints(el) {
      spotlight(el);
      if (el && el.dataset.a === 'rplay') return [['◀▶▲▼', 'Move'], ['a', 'Play'], ['x', 'Details'], ['y', S.fav[el.dataset.id] ? 'Unfavorite' : 'Favorite']];
      if (el && el.dataset.a === 'rachgame') return [['◀▶▲▼', 'Move'], ['a', 'Achievements'], ['x', 'Details']];
      if (el && el.dataset.a === 'ropt') return [['▲▼', 'Move'], ['◀▶', 'Change'], ['a', 'Next option']];
      return null;
    },
    act(a, d) {
      const o = this.sub;
      if (o && o.type === 'time') return timeAct(a, d);
      if (a === 'rplay' || a === 'play') return playGame(d.id);
      if (a === 'game') return openGame(d.id);
      if (a === 'rsys') return openSub('arcade', { type: 'rsys', id: d.sys });
      if (a === 'radd') return openSub('arcade', { type: 'radd', parent: o || null });
      if (a === 'rbios') return openSub('arcade', { type: 'rbios', parent: o || null });
      if (a === 'rset') return openSub('arcade', { type: 'rset', sys: d.sys || null, parent: o || null });
      if (a === 'rstates') { RX.states = null; R.retroAllStates(S.emu || []).then((l) => { RX.states = l; render(); }); return openSub('arcade', { type: 'rstates', parent: o || null }); }
      if (a === 'time') return openSub('arcade', { type: 'time', era: null });
      if (a === 'rach') { if (!J.svcConnected('ra')) return J.openKeyAdd('ra', () => { J.closeOv(); raLoad(true); render(); }); raLoad(true); return openSub('arcade', { type: 'rach', parent: o || null }); }
      if (a === 'rconn') { J.closeOv(); return J.openOv({ type: 'settings', sec: 1, row: 0, col: 1 }); }
      if (a === 'rscrape') return window.JXRT && JXRT.openScraper(d.sys || null);
      if (a === 'rps2') return window.JXRT && JXRT.ps2Setup(null);
      if (a === 'remus') return window.JXRT && JXRT.openEmus(() => retroLoad(true).then(() => render()));
      if (a === 'rbiosadd') return window.JXRT && JXRT.addBios(() => retroLoad(true).then(() => render()));
      if (a === 'rachgame') return J.openDetail(J.byId(d.id), 5);
      if (a === 'scan') { toast('Looking for games…'); return J.loadEmu(true).then(() => retroLoad(true)).then(() => render()); }
      if (a === 'ropen') return R.retroOpen(d.which || 'root').then((r) => toast(r && r.ok ? 'Opened ' + r.path + ' on the desktop' : 'Couldn\'t open that folder'));
      if (a === 'rimport') return J.openFolderPicker((dir) => doImport(dir));
      if (a === 'raddsys') return J.openFolderPicker((dir) => doImport(dir, d.sys));
      if (o && o.type === 'rsys' && /^rf/.test(a)) return sysFilterAct(o, a, d);
      if (a === 'rpic') return J.openFiles({ pick: ['image', 'gif'], startIcon: 'pics', title: 'Pick a picture for ' + rsys(d.sys).t, onPick: async (it) => {
        const r = await R.retroSetConsoleArt(d.sys, it.path);
        if (!r || r.error) return toast((r && r.error) || 'Couldn\'t use that picture');
        RX.carts[d.sys] = r.file; toast(rsys(d.sys).t + ' uses your picture now'); render();
      } });
      if (a === 'rpicoff') return R.retroClearConsoleArt(d.sys).then((r) => { delete RX.carts[d.sys]; RX.cartsAsked[d.sys] = 0; toast(rsys(d.sys).t + ' is back to the default picture'); render(); });
      if (a === 'ropt') return cycleOpt(d.k, 1);
      if (a === 'rreset') return R.retroResetSystem(d.sys).then((i) => { RX.info = i; toast(rsys(d.sys).t + ' now uses your settings for all consoles'); render(); });
      if (a === 'rsysset') return openSub('arcade', { type: 'rset', sys: d.sys, parent: o || null });
      if (a === 'files') return J.openFiles({ dir: (RX.info && RX.info.root) || (S.emuInfo && S.emuInfo.root) || '', title: 'Game files' });
    }
  };
  async function doImport(dir, sys) {
    if (!sys) go('arcade');
    RX.importing = dir; render();
    toast('Copying your games into JOYRYX…', 8000);
    let r; try { r = await R.retroImport(dir, sys || null); } catch (e) { r = { error: String(e) }; }
    RX.importing = false;
    if (r.error) { toast(r.error); return render(); }
    await J.loadEmu(false); await retroLoad(true);
    const parts = Object.entries(r.bySystem || {}).map(([t, n]) => n + ' ' + t);
    J.confirmBox(r.copied ? 'Added ' + r.copied + ' game' + (r.copied === 1 ? '' : 's') : 'No new games found',
      (parts.length ? parts.join(', ') + '.' : '') + (r.bios ? '\n' + r.bios + ' BIOS file' + (r.bios === 1 ? '' : 's') + ' added.' : '') + (r.already ? '\n' + r.already + ' already in JOYRYX, skipped.' : '') +
      (r.unknown && r.unknown.length ? '\n\nJOYRYX couldn\'t tell which console these are for: ' + r.unknown.slice(0, 6).join(', ') + (r.unknown.length > 6 ? '…' : '') + '. Put them in a folder named after the console (for example psx) and import that folder, or copy them into the console\'s folder yourself.' : '') +
      (!r.copied && !r.bios ? '\n\nCheck that the folder has game files in it (for example .sfc, .gba, .chd or .zip).' : ''), 'Done', () => render(), false);
    render();
  }
  function cycleOpt(k, dir) {
    const o = PG.arcade.sub, sys = o && o.sys, cur = sys ? rsys(sys).settings : RX.info.defaults, list = OPTS[k];
    const i = list.findIndex((x) => x[0] === cur[k]), v = list[(i + dir + list.length) % list.length][0];
    J.sfx('move');
    R.retroSetSettings({ [k]: v }, sys || undefined).then((i2) => { RX.info = i2; render(); });
  }
  function sysFilterAct(o, a, d) {
    J.sfx('move');
    if (a === 'rfq') return J.openTextIn({ title: 'Search ' + rsys(o.id).t + ' games', sub: 'Type part of a name. Menu searches, ' + 'B goes back.', value: o.q || '',
      done: (v) => { o.q = String(v || '').trim().slice(0, 60); o.letter = ''; render(); }, cancel: () => render() });
    if (a === 'rff') o.f = d.f;
    if (a === 'rfl') o.letter = o.letter === d.l ? '' : d.l;
    if (a === 'rfsort') { const i = RSORT.findIndex((x) => x[0] === (o.sort || 'az')); o.sort = RSORT[(i + 1) % RSORT.length][0]; }
    if (a === 'rfclear') { o.q = ''; o.letter = ''; o.f = 'all'; }
    render();
  }
  // Search, filters and A–Z for a console's games, so a big collection is quick to get through.
  const normT = (t) => String(t || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const RF = [['all', 'All'], ['fav', 'Favorites'], ['played', 'Played'], ['new', 'Not played yet']];
  const RSORT = [['az', 'A to Z'], ['recent', 'Recently played'], ['most', 'Most played']];
  function sysFiltered(o, all) {
    const f = o.f || 'all', L = o.letter || '', words = normT(o.q).split(' ').filter(Boolean);
    let out = all.filter((g) => {
      if (f === 'fav' && !S.fav[g.id]) return false;
      if (f === 'played' && !g.lastPlayed) return false;
      if (f === 'new' && g.lastPlayed) return false;
      const n = normT(g.title);
      if (L && (L === '#' ? /^[a-z]/.test(n) : !n.startsWith(L.toLowerCase()))) return false;
      return words.every((w) => n.includes(w));
    });
    if (o.sort === 'recent') out = out.slice().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || a.title.localeCompare(b.title));
    if (o.sort === 'most') out = out.slice().sort((a, b) => (b.minutes || 0) - (a.minutes || 0) || a.title.localeCompare(b.title));
    return out;
  }
  function sysTools(o, all) {
    const chip = (a, label, on, data) => '<button class="pf pbtn rfChip' + (on ? ' sel' : '') + '" data-a="' + a + '"' + (data || '') + '><span>' + esc(label) + '</span></button>';
    const busy = !!(o.q || o.letter || (o.f && o.f !== 'all'));
    const sortName = (RSORT.find((x) => x[0] === (o.sort || 'az')) || RSORT[0])[1];
    let h = '<div class="prow pgBtns rfBar">' +
      '<button class="pf pbtn rfSearch' + (o.q ? ' sel' : '') + '" data-a="rfq" data-hint="Search">' + ic('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5') + '<span>' + esc(o.q ? '“' + o.q + '”' : 'Search') + '</span></button>' +
      RF.map((x) => chip('rff', x[1], (o.f || 'all') === x[0], ' data-f="' + x[0] + '"')).join('') +
      chip('rfsort', 'Sort: ' + sortName, false, ' data-hint="Change order"') +
      (busy ? chip('rfclear', 'Clear', false, ' data-hint="Show every game"') : '') + '</div>';
    const have = new Set(all.map((g) => { const c = normT(g.title).charAt(0); return /[a-z]/.test(c) ? c.toUpperCase() : '#'; }));
    const letters = ['#'].concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')).filter((c) => have.has(c));
    if (all.length > 24 && letters.length > 1) h += '<div class="prow rfLetters">' + letters.map((c) => '<button class="pf rfLet' + (o.letter === c ? ' sel' : '') + '" data-a="rfl" data-l="' + c + '" data-hint="' + (o.letter === c ? 'Show all letters' : 'Games starting with ' + c) + '">' + c + '</button>').join('') + '</div>';
    return h;
  }
  function renderSystem(o) {
    const x = rsys(o.id), all = (S.emu || []).filter((g) => g.system === o.id).sort((a, b) => a.title.localeCompare(b.title)), list = all;
    let h = '<header class="pgHero rsysHero" style="--sc:' + esc(x.c) + '"><div class="pgHeroMain"><span class="pgKick"><i></i>' + esc((x.maker || '').toUpperCase() + (x.year ? ' · ' + x.year : '')) + '</span><h1>' + esc(x.full || x.t) + '</h1><p>' +
      list.length + ' game' + (list.length === 1 ? '' : 's') + (x.builtin ? ' · plays inside JOYRYX' : x.standalone === 'pcsx2' ? ' · plays through PCSX2, full screen' : ' · plays through RetroArch') + '</p><div class="prow pgBtns">' +
      (list.length ? btn('rplay', 'Play ' + (list[0].title.length > 22 ? 'first game' : list[0].title), { primary: true, data: ' data-id="' + esc(list[0].id) + '"' }) : '') +
      btn('raddsys', RX.importing ? 'Adding…' : 'Add ' + x.t + ' games', { icon: I.plus, data: ' data-sys="' + esc(o.id) + '"' }) + (x.standalone === 'pcsx2' ? btn('rps2', 'PS2 setup', { icon: I.shield }) : btn('rsysset', x.t + ' settings', { icon: I.brush, data: ' data-sys="' + esc(o.id) + '"' })) + btn('rscrape', 'Scrape art', { icon: I.layers, data: ' data-sys="' + esc(o.id) + '"' }) + btn('ropen', 'Open folder', { icon: I.disk, data: ' data-which="' + esc(o.id) + '"' }) + btn('rpic', 'Console picture', { icon: I.image, data: ' data-sys="' + esc(o.id) + '"' }) + (String(RX.carts[o.id] || '').includes('.mine') ? btn('rpicoff', 'Default picture', { icon: I.back, data: ' data-sys="' + esc(o.id) + '"' }) : '') + '</div></div>' +
      '<div class="rsysArt' + ((RX.carts[o.id] || cartsWant(o.id)) ? ' photo' : '') + '">' + (RX.carts[o.id] ? '<span class="rsStage"><img src="' + esc(J.fileUrl(RX.carts[o.id])) + '" alt=""></span>' : (RDEV[x.family] || RDEV.cart)) + '</div><div class="rSpot" id="rSpot"></div></header>';
    const shown = sysFiltered(o, all), cols = 6, rows = [];
    for (let i = 0; i < shown.length; i += cols) rows.push('<div class="prow pgGridRow rgrid" style="--cols:' + cols + '">' + shown.slice(i, i + cols).map(retroCard).join('') + '</div>');
    const count = shown.length === all.length ? '' : shown.length + ' of ' + all.length + ' · ';
    h += '<section class="pgSec"><h2 class="pgH"><i></i>Games <span>' + count + 'A plays · X details · Y favorite</span></h2>' + (all.length ? sysTools(o, all) : '') +
      (rows.join('') || (all.length ? '<div class="pgEmpty">No games match. Try fewer letters, or choose Clear.</div>' : '<div class="pgEmpty">No ' + esc(x.t) + ' games yet. Choose Add ' + esc(x.t) + ' games and pick the folder your ' + esc(x.t) + ' games are in.</div>')) + '</section>';
    return h;
  }
  function renderAch(o) {
    const r = RX.ra, lib = RX.raLib || {}, emu = (S.emu || []).filter((g) => lib[g.id] && lib[g.id].total);
    if (!r) return '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>ACHIEVEMENTS</span><h1>Loading your achievements…</h1></div></header>';
    if (r.error) return '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>ACHIEVEMENTS</span><h1>Couldn\'t load RetroAchievements</h1><p>' + esc(r.error === 'badkey' ? 'RetroAchievements didn\'t accept your username and key. Check them in Settings › Connections.' : 'Check your internet connection and try again.') + '</p><div class="prow pgBtns">' + btn('rconn', 'Connections', { primary: true }) + '</div></div></header>';
    emu.sort((a, b) => (lib[b.id].done / lib[b.id].total) - (lib[a.id].done / lib[a.id].total) || a.title.localeCompare(b.title));
    const pts = r.points.toLocaleString(), mastered = emu.filter((g) => lib[g.id].done >= lib[g.id].total).length;
    let h = '<header class="pgHero raHero"><div class="pgHeroMain"><span class="pgKick"><i></i>RETROACHIEVEMENTS</span><h1>' + esc(r.user) + '</h1><p>' + pts + ' points' + (r.rank ? ' · rank ' + Number(r.rank).toLocaleString() + (r.total ? ' of ' + Number(r.total).toLocaleString() : '') : '') + (r.motto ? ' · “' + esc(r.motto) + '”' : '') + '</p>' +
      '<div class="pstats">' + stat('Games with achievements', String(emu.length), 'in your library') + stat('Mastered', String(mastered), 'every achievement') + stat('Recent', String(r.recent.length), 'unlocked lately') + '</div></div>' + (r.pic ? '<img class="raPic" src="' + esc(r.pic) + '" alt="">' : '') + '</header>';
    if (r.recent.length) h += '<section class="pgSec"><h2 class="pgH"><i></i>Recently unlocked</h2><div class="prow rail raRail">' + r.recent.map((a) => '<button class="pf raAch big" data-a="none" data-hint="Recently unlocked"><img src="' + esc(a.badge) + '" alt=""><span><b>' + esc(a.title) + '</b><small>' + esc(a.desc) + '</small><small>' + esc(a.game) + ' · ' + a.points + ' points</small></span></button>').join('') + '</div></section>';
    const cols = 6, rows = [];
    for (let i = 0; i < emu.length; i += cols) rows.push('<div class="prow pgGridRow rgrid" style="--cols:' + cols + '">' + emu.slice(i, i + cols).map((g) => retroCard(g).replace('data-a="rplay"', 'data-a="rachgame"').replace('data-hint="Play"', 'data-hint="Achievements"')).join('') + '</div>');
    h += '<section class="pgSec"><h2 class="pgH"><i></i>Your retro games <span>A shows achievements · X details</span></h2>' + (rows.join('') || '<div class="pgEmpty">None of your retro games have RetroAchievements yet. They need the exact game versions the achievements were made for, usually the USA or world release.</div>') + '</section>';
    return h;
  }
  // The console page's spotlight: the highlighted game's video preview (ScreenScraper), logo, description and progress
  let spotT = null, spotId = '';
  function spotlight(el) {
    const o = PG.arcade.sub; if (!o || o.type !== 'rsys') return;
    const id = el && el.dataset.a === 'rplay' ? el.dataset.id : '';
    if (id === spotId) return;
    spotId = id; clearTimeout(spotT);
    const box = document.getElementById('rSpot'); if (!box) return;
    box.classList.remove('on');
    const v = box.querySelector('video'); if (v) { try { v.pause(); } catch (e) {} }
    if (!id) return;
    spotT = setTimeout(() => showSpot(id), 650);
  }
  async function showSpot(id) {
    const g = J.byId(id), box = document.getElementById('rSpot'); if (!g || !box || spotId !== id) return;
    const A = art(g), p = RX.raLib && RX.raLib[g.id];
    let m = RX.ss[g.id];
    if (m === undefined && S.svc && S.svc.ss && J.P.attract !== false) { RX.ss[g.id] = null; m = await R.ssMedia({ id: g.id, title: g.title, system: g.system, file: g.file }).catch(() => null); RX.ss[g.id] = m || null; }
    if (spotId !== id) return;
    const fu = (f) => (f && /^(data|https?):/.test(f) ? f : f ? encodeURI('file:///' + String(f).replace(/\\/g, '/')).replace(/#/g, '%23') : '');
    const hasVid = m && m.video && J.P.attract !== false;
    box.innerHTML = '<div class="rsMedia">' + (hasVid ? '<video src="' + esc(fu(m.video)) + '" autoplay loop playsinline' + (J.P.attractSound ? '' : ' muted') + '></video>' : (m && (m.shot || m.fanart) ? '<img src="' + esc(fu(m.shot || m.fanart)) + '" alt="">' : A.cover ? '<img class="cv" src="' + esc(A.cover) + '" alt="">' : '')) + '</div>' +
      '<div class="rsInfo">' + (m && m.wheel ? '<img class="rsWheel" src="' + esc(fu(m.wheel)) + '" alt="' + esc(g.title) + '">' : '<b>' + esc(g.title) + '</b>') +
      (m && (m.year || m.genre || m.players) ? '<small>' + esc([String(m.year || '').slice(0, 4), m.genre, m.players ? m.players + ' players' : ''].filter(Boolean).join(' · ')) + '</small>' : '') +
      (m && m.synopsis ? '<p>' + esc(m.synopsis.length > 230 ? m.synopsis.slice(0, 227).replace(/\s+\S*$/, '') + '…' : m.synopsis) + '</p>' : '') +
      (p && p.total ? '<span class="rsRa">' + svg(I.trophy) + (p.done >= p.total ? 'Mastered · ' + p.total + ' achievements' : p.done + ' of ' + p.total + ' achievements') + '<i><i style="width:' + Math.round(p.done / p.total * 100) + '%"></i></i></span>' : '') + '</div>';
    // a missing or broken file never shows as a broken picture
    const wh = box.querySelector('.rsWheel'); if (wh) wh.addEventListener('error', () => { const b = document.createElement('b'); b.textContent = g.title; wh.replaceWith(b); }, { once: true });
    const mb = box.querySelector('.rsMedia'), fall = () => { if (A.cover && !mb.querySelector('img.cv')) mb.innerHTML = '<img class="cv" src="' + esc(A.cover) + '" alt="">'; else mb.innerHTML = ''; };
    box.querySelectorAll('.rsMedia img, .rsMedia video').forEach((x) => x.addEventListener('error', fall, { once: true }));
    requestAnimationFrame(() => box.classList.add('on'));
  }
  function renderAdd() {
    const info = RX.info || {}, sys = (info.systems || []);
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>ADD GAMES</span><h1>Add your games in three steps</h1><p>JOYRYX plays game files (ROMs) that you own. It never downloads games or BIOS files for you.</p></div></header>';
    h += '<section class="pgSec"><div class="rSteps">' +
      rstep(1, 'Put your game files somewhere JOYRYX can reach', 'A folder on this PC, your Downloads, or a USB stick all work. Zipped files are fine.') +
      rstep(2, 'Import them', 'JOYRYX looks at each file, works out which console it is for, and copies it into the right place. Files in a folder named after a console (like <code>psx</code> or <code>snes</code>) always go to that console.',
        '<div class="prow pgBtns">' + btn('rimport', RX.importing ? 'Importing…' : 'Import games', { primary: true }) + '</div>') +
      rstep(3, 'Or copy them in yourself', 'Your games folder has one folder per console. Put each game in its console\'s folder, then press Rescan on the Arcade page.',
        '<div class="rPath">' + esc(info.root || '') + '</div><div class="prow pgBtns">' + btn('ropen', 'Open my games folder', { icon: I.disk }) + btn('scan', 'Rescan', { icon: I.dice }) + '</div>') + '</div></section>';
    h += '<section class="pgSec"><h2 class="pgH"><i></i>Which files go where <span>folder name · file types</span></h2><div class="rTable">' +
      sys.map((x) => '<div class="rRow" style="--sc:' + esc(x.c) + '"><i></i><b>' + esc(x.full) + '</b><code>' + esc(x.id) + '</code><span>' + esc(x.ext.length ? x.ext.map((e) => '.' + e).join(' ') : x.family === 'arcade' ? '.zip (keep the original names)' : (x.id === 'ps2' ? '.iso .chd .cso .bin/.cue (found anywhere: JOYRYX reads the disc)' : '.chd .cue/.bin .iso')) + (x.builtin ? '' : x.standalone === 'pcsx2' ? ' · plays through PCSX2 (free, JOYRYX can install it)' : ' · needs RetroArch') + '</span></div>').join('') + '</div></section>';
    h += '<section class="pgSec"><h2 class="pgH"><i></i>Good to know</h2><div class="rTips"><p><b>Disc games</b> (PlayStation, Sega CD, Saturn): <code>.chd</code> files are smallest and load fastest. A <code>.cue</code> file needs its <code>.bin</code> files next to it.</p><p><b>Arcade</b> games are <code>.zip</code> sets made for FinalBurn Neo. Don\'t rename or unzip them.</p><p><b>Cover art</b> appears by itself when the file name matches the game\'s usual name, like <code>Super Mario World (USA).sfc</code>.</p></div></section>';
    return h;
  }
  function renderBios() {
    const info = RX.info || {}, list = info.bios || [];
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>BIOS FILES</span><h1>BIOS files</h1><p>Some consoles need a small file copied from the real console, called a BIOS. JOYRYX can\'t give you these: copy them from a console you own into your BIOS folder, named exactly as shown.</p>' +
      '<div class="prow pgBtns">' + btn('rbiosadd', 'Add BIOS files', { primary: true }) + btn('ropen', 'Open BIOS folder', { icon: I.disk, data: ' data-which="bios"' }) + btn('scan', 'Check again', { icon: I.dice }) + '</div></div></header>';
    h += '<div class="rPath">' + esc(info.biosDir || '') + '</div>';
    // Each console is a card you can move to with the d-pad (so the page scrolls); consoles that still need a BIOS come first.
    const rank = (b) => (b.ok ? 2 : b.required ? 0 : 1);
    const cards = list.slice().sort((a, b) => rank(a) - rank(b)).map((b) => '<button class="pf rBi ' + (b.ok ? 'ok' : b.required ? 'bad' : 'opt') + '" data-a="rbiosadd" data-hint="Add BIOS files"><span class="rDot"></span><div><b>' + esc(b.t) + '</b><small>' + (b.ok ? (b.groups.some((g) => g.found.length) ? 'Found ' + esc(b.groups.flatMap((g) => g.found).join(', ')) : 'Not needed to play') : b.required ? 'Needed to start games' : 'Optional') + '</small>' +
      b.groups.map((g) => '<p>' + g.files.map((f) => '<code class="' + (g.found.includes(f) ? 'have' : '') + '">' + esc(f) + '</code>').join(' ') + ' <span>' + esc(g.note || '') + '</span></p>').join('') + '</div></button>');
    const missing = list.filter((b) => !b.ok && b.required).length;
    h += '<section class="pgSec"><h2 class="rBiosHead">' + (missing ? missing + (missing === 1 ? ' console needs' : ' consoles need') + ' a BIOS to start games' : 'Every console has what it needs') + '</h2><div class="rBios">';
    for (let i = 0; i < cards.length; i += 2) h += '<div class="prow rBiRow">' + cards.slice(i, i + 2).join('') + '</div>';
    h += '</div></section>';
    return h;
  }
  function renderRetroSettings(o) {
    const info = RX.info || {}, sys = o.sys ? rsys(o.sys) : null, cur = sys ? sys.settings : (info.defaults || {});
    const row = (k, t, d) => '<button class="pf rOpt" data-a="ropt" data-k="' + k + '"><span><b>' + esc(t) + '</b><small>' + esc(d) + '</small></span><em>‹ ' + esc(optName(k, cur[k])) + ' ›</em></button>';
    let h = '<header class="pgHero slim"' + (sys ? ' style="--sc:' + esc(sys.c) + '"' : '') + '><div class="pgHeroMain"><span class="pgKick"><i></i>RETRO SETTINGS</span><h1>' + (sys ? esc(sys.t) + ' settings' : 'For all consoles') + '</h1><p>' +
      (sys ? 'Changes here are only for ' + esc(sys.t) + ' games.' : 'These apply to every console, unless you change a console on its own below. You can also change them while playing, in the pause menu.') + '</p></div></header>';
    h += '<section class="pgSec"><div class="rOpts">';
    h += '<div class="prow">' + row('bezel', 'Bars beside the game', 'What fills the black bars: art of the console, your game\'s cover, or nothing') + '</div>';
    h += '<div class="prow">' + row('look', 'Picture', 'Sharp pixels, smoothed, an old CRT TV or a handheld screen') + '</div>';
    h += '<div class="prow">' + row('size', 'Shape', 'Keep the console\'s own shape, or stretch to fill the TV') + '</div>';
    h += '<div class="prow">' + row('autosave', 'Save when you quit', 'Quitting saves where you are, so Continue picks up there') + '</div>';
    h += '<div class="prow">' + row('hint', 'Show how to pause', 'A reminder at the start of each game') + '</div>';
    if (sys && sys.builtin && S.emuInfo && S.emuInfo.retroarch && sys.id !== 'arcade') h += '<div class="prow">' + row('engine', 'Play with', 'Built in is simplest. RetroArch if you already set it up for this console') + '</div>';
    h += '</div></section>';
    if (sys) h += '<div class="prow pgBtns">' + btn('rreset', 'Use the settings for all consoles', { icon: I.back, data: ' data-sys="' + esc(sys.id) + '"' }) + '</div>';
    else {
      const owned = [...new Set((S.emu || []).map((g) => g.system))];
      h += grid('Change one console', 'its own settings win over these', owned.map((id) => { const x = rsys(id), custom = info.perSystem && info.perSystem[id] && Object.keys(info.perSystem[id]).length; return tile('rsysset', I.pad, x.t, custom ? 'has its own settings' : 'uses these settings', { data: ' data-sys="' + esc(id) + '"' }); }), { cols: 4 });
    }
    return h;
  }
  function renderStates() {
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>SAVE STATES</span><h1>Your saves</h1><p>Saves you made from the pause menu, newest first. A plays from that save.</p></div></header>';
    if (!RX.states) return h + '<div class="pgEmpty">Loading…</div>';
    if (!RX.states.length) return h + '<div class="pgEmpty">No saves yet. While playing, pause with Home or Select + Start and choose Save state.</div>';
    const items = RX.states.map((x) => '<button class="pf gcard rgame" data-a="rresume" data-id="' + esc(x.gameId) + '" data-slot="' + x.slot + '" data-hint="Play from here"><span class="gcArt">' + (x.shot ? '<img src="' + esc(x.shot) + '" alt="" style="image-rendering:pixelated">' : '') + '</span><span class="gcText"><b>' + esc(x.title) + '</b><small>' + esc((x.slot ? 'Slot ' + x.slot : 'Auto save') + ' · ' + J.ago(x.mtime)) + '</small></span><span class="wedge"></span></button>');
    const rows = []; for (let i = 0; i < items.length; i += 5) rows.push('<div class="prow pgGridRow" style="--cols:5">' + items.slice(i, i + 5).join('') + '</div>');
    return h + '<section class="pgSec">' + rows.join('') + '</section>';
  }
  const arcAct0 = PG.arcade.act;
  PG.arcade.act = function (a, d) {
    if (a === 'rresume') { const g = J.byId(d.id); if (g) J.tryPlay(Object.assign({}, g, { resumeSlot: Number(d.slot) })); return; }
    if (a === 'rcont') { const g = J.byId(d.id); if (g) J.tryPlay(Object.assign({}, g, { resumeSlot: 'auto' })); return; }
    return arcAct0.call(this, a, d);
  };
  // ---- Time Machine (signature)
  function renderTime(o) {
    const emu = S.emu || [];
    const counts = ERAS.map((e) => ({ e, n: emu.filter((g) => eraOf(g) === e).length })).filter((x) => x.n);
    const other = emu.filter((g) => !eraOf(g));
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>TIME MACHINE</span><h1>' + (o.era ? esc((ERAS.find((e) => e.id === o.era) || { n: 'Other systems' }).n) : 'Travel through your collection') + '</h1><p>Grouped by console generation. A game\'s own year is shown only if you set it (Y); otherwise it sits under Year unknown.</p></div></header>';
    h += '<div class="prow timeline">' + counts.map(({ e, n }) => '<button class="pf era' + (o.era === e.id ? ' picked' : '') + '" data-a="era" data-era="' + e.id + '"><small>' + esc(e.t) + '</small><b>' + esc(e.n) + '</b><span>' + n + ' game' + (n === 1 ? '' : 's') + '</span></button>').join('') +
      (other.length ? '<button class="pf era' + (o.era === 'other' ? ' picked' : '') + '" data-a="era" data-era="other"><small>?</small><b>Other systems</b><span>' + other.length + '</span></button>' : '') + '</div>';
    if (!counts.length && !other.length) return h + '<div class="pgEmpty">No retro games yet.</div>';
    const era = o.era || (counts[0] && counts[0].e.id);
    const list = era === 'other' ? other : emu.filter((g) => eraOf(g) && eraOf(g).id === era);
    const years = {}; list.forEach((g) => { const y = (D.tags[g.id] || {}).year || 'unknown'; (years[y] = years[y] || []).push(g); });
    Object.keys(years).sort((a, b) => (a === 'unknown') - (b === 'unknown') || a - b).forEach((y) => {
      h += rail(y === 'unknown' ? 'Year unknown' : String(y), '', years[y].map((g) => gameCard(g, 'game', g.systemName + (y === 'unknown' ? '' : ' · ' + y), ' data-year="1"')));
    });
    return h;
  }
  function timeAct(a, d) {
    if (a === 'era') { PG.arcade.sub.era = d.era; return render(); }
    if (a === 'game') return openGame(d.id);
  }
  const arcPress = PG.arcade.press;
  PG.arcade.press = function (k, el) {
    if (this.sub && this.sub.type === 'time' && k === 'y' && el && el.dataset.year) {
      const g = J.byId(el.dataset.id); if (!g) return true;
      J.openTextIn({ title: 'Release year of ' + g.title, sub: 'Four digits, for example 1994. Leave empty if you do not know.', value: String((D.tags[g.id] || {}).year || ''), cancel: () => go('arcade'), done: (v) => { const y = parseInt(v, 10); R.hubSetTags(g.id, Object.assign({}, D.tags[g.id], { year: y > 1950 && y < 2100 ? y : undefined })).then((t) => { D.tags[g.id] = t; go('arcade'); }); } });
      return true;
    }
    return arcPress.call(this, k, el);
  };
  const arcHints0 = PG.arcade.hints;
  PG.arcade.hints = (el) => (PG.arcade.sub && PG.arcade.sub.type === 'time' && el && el.dataset.year ? [['◀▶▲▼', 'Move'], ['a', 'Details'], ['y', 'Set year']] : arcHints0(el));

  // ---------------------------------------------------------------- SOCIAL HUB
  PG.social = {
    async enter() { if (!S.fr.list && S.cfg && S.cfg.steamApiKey) { try { await J.loadFriends(); } catch (e) {} } await loadMeta(); },
    render() {
      if (this.sub && this.sub.type === 'together') return renderTogether(this.sub);
      if (this.sub && this.sub.type === 'plan') return renderPlan(this.sub);
      const L = S.fr.list, online = (L || []).filter((f) => f.state !== 'offline'), plans = (P().nightPlans || []).filter((p) => p.at > Date.now() - 6 * 3600e3).sort((a, b) => a.at - b.at);
      let h = hero('SOCIAL HUB', online.length ? online.length + ' friend' + (online.length === 1 ? '' : 's') + ' online' : 'Friends', L ? 'From Steam. Only what Steam shares with your key is shown.' : (S.cfg && S.cfg.steamApiKey ? 'Loading your Steam friends…' : 'Connect Steam friends with your free Steam Web API key (Settings › Accounts).'),
        btn('together', 'Play Together', { primary: true }) + btn('plan', 'Plan a game night', { icon: I.cal }) + btn('discord', 'Discord', { icon: I.chat }) + btn('panel', 'Friends list', { icon: I.people }));
      h += rail('Online now', 'source: Steam', online.slice(0, 30).map((f) => '<button class="pf friend' + (f.state === 'game' ? ' ingame' : '') + '" data-a="friend" data-fid="' + esc(f.id) + '" data-hint="' + (f.state === 'game' ? 'Join or message' : 'Message') + '">' + (f.avatar ? '<img src="' + esc(f.avatar) + '" alt="">' : '<span class="av0"></span>') + '<b>' + esc(f.name) + '</b><small>' + esc(f.state === 'game' ? 'Playing ' + (f.game || 'a game') : f.state) + '</small></button>'),
        { empty: L ? 'Nobody is online right now.' : 'Friends show up here once Steam friends are connected.' });
      h += rail('Planned game nights', 'saved on this PC', plans.map((p) => tile('planOpen', I.cal, p.title, new Date(p.at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + (p.game ? ' · ' + esc(p.game) : '') + ' · ' + (p.who || []).length + ' invited', { data: ' data-pid="' + esc(p.id) + '"', hint: 'Open' })), { empty: 'No plans yet. Plan a game night to pick a time, a game and who is coming.' });
      const pals = online.filter((f) => f.state === 'game' && f.appid).map((f) => ({ f, g: allGames().find((g) => appidOf(g) === String(f.appid)) })).filter((x) => x.g);
      if (pals.length) h += rail('Join in', 'friends playing games you have', pals.map(({ f, g }) => gameCard(g, 'game', f.name + ' is playing')));
      h += grid('Privacy', '', [tile('privacy', I.shield, 'What JOYRYX shares', 'nothing is uploaded; Discord status only if you turn it on in Discord'), tile('clearFriends', I.back, 'Forget friends\' games', 'clears the friend game lists saved for Play Together')], { cols: 2 });
      return h;
    },
    hints(el) { if (this.sub && this.sub.type === 'together' && el && el.dataset.a === 'pickF') return [['◀▶▲▼', 'Move'], ['a', 'Select friend'], ['b', 'Back']]; return null; },
    press() { return false; },
    act(a, d) {
      if (this.sub && this.sub.type === 'together') return togAct(a, d);
      if (this.sub && this.sub.type === 'plan') return planAct(a, d);
      if (a === 'together') return openSub('social', { type: 'together', picked: [], result: null });
      if (a === 'plan') return openSub('social', { type: 'plan', p: { id: 'p' + Date.now(), title: 'Game night', at: nextEvening(), game: '', who: [] } });
      if (a === 'planOpen') { const p = (P().nightPlans || []).find((x) => x.id === d.pid); if (p) return openSub('social', { type: 'plan', p: JSON.parse(JSON.stringify(p)), saved: true }); return; }
      if (a === 'discord') return J.openCC('discord');
      if (a === 'panel') return J.openPanel('friends');
      if (a === 'game') return openGame(d.id);
      if (a === 'friend') { const f = (S.fr.list || []).find((x) => x.id === d.fid); if (f) J.friendJoin(f); return; }
      if (a === 'privacy') return toast('JOYRYX keeps friends and play history on this PC. It never posts or uploads them.', 7000);
      if (a === 'clearFriends') { D.fgames = {}; toast('Saved friend game lists cleared'); return; }
    }
  };
  function nextEvening() { const d = new Date(); d.setHours(20, 0, 0, 0); if (d.getTime() < Date.now() + 3600e3) d.setDate(d.getDate() + 1); return d.getTime(); }
  // ---- Play Together (signature)
  function renderTogether(o) {
    const L = S.fr.list || [];
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>PLAY TOGETHER</span><h1>Games you all have</h1><p>Pick friends, then JOYRYX compares their Steam libraries with yours. A friend with a private library counts as unknown, never as a match.</p></div></header>';
    if (!L.length) return h + '<div class="pgEmpty">Steam friends are not connected yet. Add your Steam Web API key in Settings › Accounts.</div>';
    h += '<div class="prow rail">' + L.slice(0, 40).map((f) => '<button class="pf friend' + (o.picked.includes(f.id) ? ' picked' : '') + '" data-a="pickF" data-fid="' + esc(f.id) + '">' + (f.avatar ? '<img src="' + esc(f.avatar) + '" alt="">' : '<span class="av0"></span>') + '<b>' + esc(f.name) + '</b><small>' + (o.picked.includes(f.id) ? 'Selected' : esc(f.state)) + '</small></button>').join('') + '</div>';
    h += '<div class="prow pgBtns">' + btn('compare', o.picked.length ? 'Compare with ' + o.picked.length + ' friend' + (o.picked.length === 1 ? '' : 's') : 'Select friends first', { primary: true }) + '</div>';
    const r = o.result;
    if (r) {
      if (r.loading) h += '<div class="pgEmpty">Comparing libraries…</div>';
      else {
        h += '<p class="pgNote">' + esc(r.note) + '</p>';
        h += rail('Everyone has it · multiplayer', 'confirmed by Steam info', r.mp.map((x) => gameCard(x.g, 'game', [x.g.notInstalled ? 'Not installed for you' : 'Installed', x.why].filter(Boolean).join(' · '))), { empty: 'No confirmed multiplayer matches.' });
        if (r.other.length) h += rail('Everyone has it · multiplayer not confirmed', 'Steam info missing or says single player', r.other.map((x) => gameCard(x.g, 'game', x.g.notInstalled ? 'Not installed for you' : 'Installed')));
        if (r.unknown.length) h += '<p class="pgNote">Unknown for: ' + esc(r.unknown.join(', ')) + ' (library is private or Steam did not answer).</p>';
      }
    }
    return h;
  }
  async function togAct(a, d) {
    const o = PG.social.sub;
    if (a === 'pickF') { const i = o.picked.indexOf(d.fid); if (i >= 0) o.picked.splice(i, 1); else o.picked.push(d.fid); return render(); }
    if (a === 'game') return openGame(d.id);
    if (a === 'compare') {
      if (!o.picked.length) { toast('Select at least one friend'); return; }
      o.result = { loading: true }; render();
      const mine = allGames().filter((g) => appidOf(g)), lists = [], unknown = [];
      for (const fid of o.picked) {
        const f = (S.fr.list || []).find((x) => x.id === fid);
        let r = D.fgames[fid];
        if (!r) { try { r = await R.hubFriendGames(fid); } catch (e) { r = { error: 'offline' }; } if (!r.error) D.fgames[fid] = r; }
        if (r.error || r.private) unknown.push(f ? f.name : fid); else lists.push(new Set(r.games.map((x) => x.appid)));
      }
      const common = lists.length ? mine.filter((g) => lists.every((s) => s.has(appidOf(g)))) : [];
      const mp = [], other = [];
      common.forEach((g) => { const m = info(g); if (m.online || m.coop || m.local || (D.meta[appidOf(g)] || {}).remotePlay) mp.push({ g, why: m.online ? 'Online' : m.local ? 'Local' : 'Co-op' }); else other.push({ g }); });
      o.result = { mp, other: other.slice(0, 20), unknown, note: lists.length ? common.length + ' game' + (common.length === 1 ? '' : 's') + ' in common with ' + lists.length + ' friend' + (lists.length === 1 ? '' : 's') + ' whose library is visible.' + (unknown.length ? ' Unknown friends are left out of the comparison.' : '') + ' Crossplay and free access are not checked.' : 'No selected friend has a visible library, so nothing can be confirmed.' };
      focus.social = { r: 2, c: 0 };
      return render();
    }
  }
  // ---- Game night planner (local, share by copying the text)
  function renderPlan(o) {
    const p = o.p, L = S.fr.list || [];
    let h = '<header class="pgHero slim"><div class="pgHeroMain"><span class="pgKick"><i></i>PLAN A GAME NIGHT</span><h1>' + esc(p.title) + '</h1><p>Saved on this PC with a reminder. To invite people, copy the invite text and send it however you like; JOYRYX does not message anyone for you.</p></div></header>';
    h += '<div class="prow pgList">' + tile('pTitle', I.brush, 'Name', esc(p.title)) + tile('pDay', I.cal, 'Day', new Date(p.at).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }), { hint: 'Next day' }) +
      tile('pHour', I.clock, 'Time', new Date(p.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + ' (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')', { hint: '+30 minutes' }) + tile('pGame', I.pad, 'Game', p.game ? esc(p.game) : 'not chosen', { hint: 'Next game' }) + '</div>';
    if (L.length) h += '<section class="pgSec"><h2 class="pgH"><i></i>Who is coming <span>A selects</span></h2><div class="prow rail">' + L.slice(0, 40).map((f) => '<button class="pf friend' + (p.who.includes(f.name) ? ' picked' : '') + '" data-a="pWho" data-name="' + esc(f.name) + '">' + (f.avatar ? '<img src="' + esc(f.avatar) + '" alt="">' : '<span class="av0"></span>') + '<b>' + esc(f.name) + '</b><small>' + (p.who.includes(f.name) ? 'Invited' : '') + '</small></button>').join('') + '</div></section>';
    h += '<div class="prow pgBtns">' + btn('pSave', 'Save plan', { primary: true }) + btn('pCopy', 'Copy invite text', { icon: I.link }) + (o.saved ? btn('pDel', 'Delete plan', { icon: I.back }) : '') + '</div>';
    return h;
  }
  function planText(p) { return 'Game night: ' + p.title + '\n' + new Date(p.at).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) + (p.game ? '\nGame: ' + p.game : '') + (p.who.length ? '\nWith: ' + p.who.join(', ') : ''); }
  function planAct(a, d) {
    const o = PG.social.sub, p = o.p;
    if (a === 'pTitle') return J.openTextIn({ title: 'Name this game night', value: p.title, cancel: () => go('social'), done: (v) => { p.title = String(v || 'Game night').slice(0, 40); go('social'); } });
    if (a === 'pDay') { p.at += 864e5; if (p.at > Date.now() + 60 * 864e5) p.at = nextEvening(); return render(); }
    if (a === 'pHour') { const dd = new Date(p.at); dd.setMinutes(dd.getMinutes() + 30); if (dd.getHours() === 0 && dd.getMinutes() === 0) dd.setDate(dd.getDate() - 1); p.at = dd.getTime(); return render(); }
    if (a === 'pGame') { const pool = [''].concat(localGames(0).concat(allGames().filter((g) => info(g).online)).map((g) => g.title)); const u = [...new Set(pool)]; p.game = u[(u.indexOf(p.game) + 1) % u.length]; return render(); }
    if (a === 'pWho') { const i = p.who.indexOf(d.name); if (i >= 0) p.who.splice(i, 1); else p.who.push(d.name); return render(); }
    if (a === 'pSave') { const list = (P().nightPlans || []).filter((x) => x.id !== p.id); list.push(p); P().nightPlans = list.slice(-50); J.saveP(); toast('Plan saved. JOYRYX reminds you 30 minutes before.'); PG.social.sub = null; return render(); }
    if (a === 'pCopy') { const t = planText(p); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Invite text copied. Paste it in any chat app.'), () => toast(t, 9000)); return; }
    if (a === 'pDel') return J.confirmBox('Delete this plan?', p.title, 'Delete', () => { P().nightPlans = (P().nightPlans || []).filter((x) => x.id !== p.id); J.saveP(); PG.social.sub = null; go('social'); }, true);
  }
  // reminders for planned game nights
  setInterval(() => {
    const plans = P().nightPlans || []; let changed = false;
    plans.forEach((p) => { if (!p.reminded && p.at - Date.now() < 30 * 60000 && p.at > Date.now() - 3600e3) { p.reminded = true; changed = true; toast('Game night "' + p.title + '" starts at ' + new Date(p.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + (p.game ? ' · ' + p.game : ''), 12000); sfx('ok'); } });
    if (changed) J.saveP();
  }, 60000);


  R.onProfileLog && R.onProfileLog((l) => { P().profileLog = (P().profileLog || []).concat([l]).slice(-30); J.saveP(); });

  // ---------------------------------------------------------------- start
  mountShell(); applyStudio();
  document.body.classList.toggle('tab-page', S.tab !== 'home');
  window.JXP = { openRetro: (t) => { const m = { bios: 'rbios', add: 'radd', settings: 'rset' }; if (m[t]) openSub('arcade', { type: m[t] }); }, press, step, go, hints, render, renderTabs, applyStudio, info, backlog, recommend, newBracket, advance, tracked, _D: D, _PG: PG, _focus: focus, NIGHT };
})();
