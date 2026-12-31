// JOYRYX Store: every launcher's catalog inside JOYRYX, made for the TV and a controller.
//   Home     store tabs (LB/RB), a spotlight that follows whatever you're on (and plays its trailer after a moment),
//            and rows of games from every store
//   Grid     a whole list, page after page
//   Search   every store at once (Y)
//   Wishlist JOYRYX's own, for every store, with sale alerts (X)
//   Game     a full game page: trailers, screenshots, about, every store's price, reviews, requirements
// Buying always happens in the store itself: "Buy" opens the game in the store's own app, or its official page.
(function () {
  const J = window.JX, R = J.R, S = J.S, esc = J.esc, sfx = J.sfx, toast = J.toast, svg = J.svg, glyph = J.glyph;
  const STORES = [['all', 'All stores', '#FF6542'], ['steam', 'Steam', '#5AA9F0'], ['epic', 'Epic Games', '#D6D9DE'], ['gog', 'GOG', '#B98CFF'], ['xbox', 'Xbox', '#3FB950'], ['ea', 'EA', '#FF6B6B'], ['ubi', 'Ubisoft', '#7C9BFF'], ['bnet', 'Battle.net', '#38C3FF']];
  const SNAME = Object.fromEntries(STORES.map((s) => [s[0], s[1]])), SCOL = Object.fromEntries(STORES.map((s) => [s[0], s[2]]));
  const SHORT = { steam: 'STEAM', epic: 'EPIC', gog: 'GOG', xbox: 'XBOX', ea: 'EA', ubi: 'UBISOFT', bnet: 'BATTLE.NET', other: 'STORE' };
  const I = {
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.3-4.3', heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    play: 'M8 5l11 7-11 7z', img: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4', tag: 'M3 12l9-9h8v8l-9 9zM15 8h.01', bag: 'M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0',
    check: 'M5 13l4 4L19 7', down: 'M12 4v12M6 11l6 6 6-6M5 20h14', ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', star: 'M12 3l2.7 5.6 6.3.9-4.5 4.4 1 6.1-5.5-2.9-5.5 2.9 1-6.1L3 9.5l6.3-.9z',
    pad: 'M7 9h10a4 4 0 0 1 4 4v3a2 2 0 0 1-3.5 1.3L15 15H9l-2.5 2.3A2 2 0 0 1 3 16v-3a4 4 0 0 1 4-4zM8 12v2M7 13h2M16 12h.01M17.5 13.5h.01', chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'
  };
  const country = () => { const m = String(navigator.language || 'en-US').match(/-([A-Z]{2})$/i); return m ? m[1].toUpperCase() : 'US'; };
  const fmt = (n, cur) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD' }).format(n); } catch (e) { return '$' + (+n).toFixed(2); } };
  const priceText = (p) => (!p ? '' : p.free ? 'Free' : fmt(p.final, p.cur));
  const norm = (t) => String(t || '').toLowerCase().replace(/[™®©]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|edition|standard|game of the year|goty|definitive|complete)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const fb = (it) => [].concat(it.coverFb || [], it.wide || []).filter(Boolean).join('|');
  const calm = () => !!(J.reducedMotion && J.reducedMotion());

  // ---------------------------------------------------------------- data (kept for the whole session)
  const D = { home: {}, rows: {}, detail: {}, lite: {}, wish: null, items: {}, art: {} };
  const rowKey = (r) => r.src + ':' + r.list;
  async function loadHome(store) {
    if (D.home[store]) return D.home[store];
    const h = await R.storeHome(store, country()).catch(() => ({ error: 'offline' }));
    if (h && h.rows) D.home[store] = h;
    return h;
  }
  function loadRow(r, page) {
    const k = rowKey(r), cur = D.rows[k] || (D.rows[k] = { items: [], page: -1, more: true, loading: false });
    if (cur.loading || (page <= cur.page) || !cur.more) return Promise.resolve(cur);
    cur.loading = true;
    return R.storeList(r.src, r.list, page).then((res) => {
      cur.loading = false;
      if (!res || res.error) { cur.error = (res && res.error) || 'offline'; cur.more = false; return cur; }
      const have = new Set(cur.items.map((x) => x.ref));
      cur.items = cur.items.concat((res.items || []).filter((x) => x.title && !have.has(x.ref)));
      cur.page = page; cur.more = !!res.more && (res.items || []).length > 0; cur.error = '';
      return cur;
    }).catch(() => { cur.loading = false; cur.error = 'offline'; cur.more = false; return cur; });
  }
  async function loadWish() { const r = await R.storeWishlist().catch(() => null); D.wish = (r && r.items) || []; return D.wish; }
  // lite: just the store's own page (for the spotlight while you move around); the full page adds every store's price
  function getDetail(it, lite) {
    const k = it.ref, C = lite ? D.lite : D.detail;
    if (lite && D.detail[k] && !D.detail[k].then && !D.detail[k].error) return Promise.resolve(D.detail[k]);
    if (C[k] && !C[k].error) return C[k].then ? C[k] : Promise.resolve(C[k]);
    const p = R.storeDetail(k, { title: it.title, steamId: it.steamId || (it.store === 'steam' ? it.id : ''), cover: it.cover, wide: it.wide, price: it.price, lite: !!lite })
      .then((d) => { C[k] = d || { error: 'offline' }; return C[k]; }).catch(() => { C[k] = { error: 'offline' }; return C[k]; });
    C[k] = p; return p;
  }
  // a card whose art is missing everywhere asks for some: Steam, then SteamGridDB fan art, then IGDB, then a JOYRYX cover
  let artBusy = 0; const artQueue = [];
  function needArt(it, done) {
    if (!it || !it.ref) return;
    if (D.art[it.ref]) { if (!D.art[it.ref].then) done(D.art[it.ref]); else D.art[it.ref].then(done); return; }
    D.art[it.ref] = new Promise((res) => { artQueue.push([it, res]); pumpArt(); }).then((a) => { D.art[it.ref] = a || {}; return D.art[it.ref]; });
    D.art[it.ref].then(done);
  }
  function pumpArt() {
    while (artBusy < 3 && artQueue.length) {
      const [it, res] = artQueue.shift(); artBusy++;
      R.storeArt({ ref: it.ref, title: it.title, steamId: it.steamId || (it.store === 'steam' ? it.id : ''), store: it.store }).then((a) => res(a && !a.error ? a : {})).catch(() => res({})).finally(() => { artBusy--; pumpArt(); });
    }
  }
  function useArt(img, it) {
    needArt(it, (a) => {
      if (!a || !a.cover || !document.body.contains(img)) return;
      it.cover = a.cover; if (a.hero && !it.hero) it.hero = a.hero;
      img.classList.remove('imgDead'); img.removeAttribute('data-fb'); img.src = a.cover;
      img.closest('.sfImg') && img.closest('.sfImg').classList.add('got');
    });
  }

  // ---------------------------------------------------------------- what you already have
  function ownedState(d) {
    const sid = String((d.ids && d.ids.steam) || (d.store === 'steam' ? String(d.ref).split(':')[1] : '') || '');
    if (sid) {
      const g = (S.games || []).find((x) => x.launcher === 'steam' && String(x.id).replace('steam-', '') === sid);
      if (g) return { state: 'installed', g };
      const o = (S.owned || []).find((x) => String(x.appid) === sid);
      if (o) return { state: 'owned', g: o };
    }
    const n = norm(d.title);
    const g = (S.games || []).find((x) => x.launcher !== 'emu' && norm(x.title) === n);
    if (g) return { state: 'installed', g };
    const o = (S.owned || []).find((x) => norm(x.title) === n);
    if (o) return { state: 'owned', g: o };
    return null;
  }
  function launcherReady(store) {
    if (store === 'xbox') return true; // the Microsoft Store app comes with Windows
    if (store === 'steam') return !!((S.info && S.info.steam) || (S.found && S.found.steam && S.found.steam.installed));
    return !!(S.found && S.found[store] && S.found[store].installed);
  }

  // ---------------------------------------------------------------- the screen
  // One screen with its own views; it updates itself (no full redraw on every press), so art and trailers stay smooth.
  function open(store, back) {
    const o = { type: 'sf', stack: [{ v: 'home', store: store || 'all', r: 0, cols: {} }], back: back || null };
    J.openOv(o);
  }
  function openGame(item, back) {
    const o = { type: 'sf', stack: [{ v: 'game', it: item, zone: 0, idx: {} }], back: back || null, single: true };
    J.openOv(o);
  }
  const top = (o) => o.stack[o.stack.length - 1];
  J.registerOverlay('sf', {
    cover: true, keep: true,
    render() { return '<div class="screen sfScreen"><div class="sfBg"><img class="sfBgA" alt=""><img class="sfBgB" alt=""><video class="sfBgV" muted playsinline loop></video><i class="sfBgShade"></i></div><div class="sfView"></div><div class="sfToast"></div></div>'; },
    after(o, el) { o.el = el.querySelector('.sfScreen'); mount(o, true); },
    press(k) { const o = S.ov; if (!o || !o.el || !document.body.contains(o.el)) return; const v = top(o); VIEWS[v.v].press(o, v, k); },
    hints() { const o = S.ov; if (!o || !o.stack) return []; const v = top(o); return VIEWS[v.v].hints(o, v); }
  });
  function watchArt(o) {
    if (o.el._art) return; o.el._art = true;
    o.el.addEventListener('error', (e) => {
      const img = e.target; if (!img || img.tagName !== 'IMG') return;
      setTimeout(() => { // the page-wide handler tries the backups first; once it gives up, find art elsewhere
        if (!img.classList.contains('imgDead')) return;
        const card = img.closest('.sfCard'); if (card) useArt(img, D.items[card.getAttribute('data-ref')]);
      }, 0);
    }, true);
    new MutationObserver(() => fillMissingArt(o)).observe(o.el.querySelector('.sfView'), { childList: true, subtree: true });
  }
  function fillMissingArt(o) {
    o.el.querySelectorAll('.sfCard img.imgDead:not([data-asked])').forEach((img) => { img.setAttribute('data-asked', '1'); const card = img.closest('.sfCard'); useArt(img, D.items[card.getAttribute('data-ref')]); });
  }
  function mount(o, first) {
    watchArt(o);
    const v = top(o), box = o.el.querySelector('.sfView');
    stopVideo(o);
    box.classList.remove('sfIn'); void box.offsetWidth;
    box.innerHTML = VIEWS[v.v].html(o, v);
    if (!first || !calm()) box.classList.add('sfIn');
    VIEWS[v.v].mounted(o, v, box);
    J.renderHints && J.renderHints();
  }
  function push(o, v) { sfx('ok'); o.stack.push(v); mount(o); }
  function pop(o) {
    sfx('back'); stopVideo(o);
    if (o.stack.length > 1) { o.stack.pop(); mount(o); return; }
    J.closeOv(); if (o.back) o.back();
  }
  const reopen = (o) => () => J.openOv(o);

  // background: two pictures that cross-fade, and a muted trailer that fades in over them
  function setBg(o, url, alt) {
    if (!o.el) return;
    const a = o.el.querySelector('.sfBgA'), b = o.el.querySelector('.sfBgB');
    const showing = a.classList.contains('on') ? a : b.classList.contains('on') ? b : null, next = showing === a ? b : a;
    const src = url || alt || '';
    if (showing && showing.getAttribute('src') === src) return;
    next.onload = () => { next.classList.add('on'); if (showing) showing.classList.remove('on'); };
    next.onerror = () => {
      if (alt && next.getAttribute('src') !== alt) { next.src = alt; return; }
      next.classList.remove('on');
      const cur = VIEWS[top(o).v].current && VIEWS[top(o).v].current(o, top(o));
      if (cur && !next._fan) { next._fan = 1; needArt(cur, (a) => { next._fan = 0; const u = a && (a.hero || (a.from !== 'made' && a.cover)); if (u) { next.onerror = () => next.classList.remove('on'); next.src = u; } }); }
    };
    if (src) next.src = src; else { a.classList.remove('on'); b.classList.remove('on'); }
  }
  let hlsInst = null;
  function playIn(video, v) {
    if (!video || !v) return false;
    if (hlsInst) { try { hlsInst.destroy(); } catch (e) {} hlsInst = null; }
    if (v.mp4 || v.webm) { video.src = v.mp4 || v.webm; }
    else if (v.hls && window.Hls && window.Hls.isSupported()) { hlsInst = new window.Hls({ enableWorker: false, capLevelToPlayerSize: true, maxBufferLength: 12 }); hlsInst.loadSource(v.hls); hlsInst.attachMedia(video); }
    else return false;
    video.play().catch(() => {});
    return true;
  }
  function stopVideo(o) {
    clearTimeout(o && o.dwell);
    const video = o && o.el && o.el.querySelector('.sfBgV');
    if (video) { video.classList.remove('on'); try { video.pause(); } catch (e) {} video.removeAttribute('src'); try { video.load(); } catch (e) {} }
    if (hlsInst) { try { hlsInst.destroy(); } catch (e) {} hlsInst = null; }
  }
  // after a moment on a game, its trailer plays (silently) behind everything
  function dwellTrailer(o, it, wait) {
    clearTimeout(o.dwell);
    if (calm() || !it || !it.ref) return;
    o.dwell = setTimeout(async () => {
      const d = await getDetail(it, true); if (!o.el || S.ov !== o) return;
      const cur = VIEWS[top(o).v].current && VIEWS[top(o).v].current(o, top(o));
      if (!cur || cur.ref !== it.ref || !d || d.error) return;
      const vid = (d.videos || []).find((x) => x.hls || x.mp4 || x.webm); if (!vid) return;
      const video = o.el.querySelector('.sfBgV');
      video.onplaying = () => video.classList.add('on');
      playIn(video, vid);
    }, wait || 2200);
  }

  // ---------------------------------------------------------------- cards
  function card(it, i, r, extra) {
    const p = it.price, sale = p && p.cut > 0;
    const also = (it.also || [it.store]).filter(Boolean);
    D.items[it.ref] = it;
    return '<button class="sfCard" data-r="' + r + '" data-c="' + i + '" data-ref="' + esc(it.ref) + '">' +
      '<span class="sfImg"><img src="' + esc(it.cover || it.wide || '') + '" data-fb="' + esc(fb(it)) + '" alt="" loading="lazy" decoding="async"' + (it.cover || it.wide ? '' : ' class="imgDead"') + '><em class="sfNoArt">' + esc(it.title) + '</em></span>' +
      '<span class="sfStores">' + also.slice(0, 3).map((s) => '<i style="--sc:' + (SCOL[s] || '#888') + '">' + esc(SHORT[s] || s) + '</i>').join('') + '</span>' +
      (it.badge ? '<span class="sfBadge' + (/GAME PASS/.test(it.badge) ? ' gp' : '') + '">' + esc(it.badge) + '</span>' : '') +
      (extra || '') +
      '<span class="sfMeta"><b>' + esc(it.title) + '</b>' + (p ? '<span class="sfPrice">' + (sale ? '<i class="cut">−' + p.cut + '%</i>' : '') + '<strong>' + esc(priceText(p)) + '</strong>' + (sale ? '<s>' + esc(fmt(p.base, p.cur)) + '</s>' : '') + '</span>' : '<span class="sfPrice dim">See price</span>') + '</span></button>';
  }
  const moreCard = (r) => '<button class="sfCard sfMore" data-r="' + r + '" data-c="more"><span class="sfImg"><em>' + svg(I.down.replace('M12 4v12M6 11l6 6 6-6M5 20h14', 'M5 12h14M13 6l6 6-6 6')) + 'See all</em></span><span class="sfMeta"><b>Browse everything</b><span class="sfPrice dim">Page after page</span></span></button>';
  // keep the focused card in view by sliding the track, not the page
  function slideTrack(track, el, pad) {
    if (!track || !el) return;
    const max = Math.max(0, track.scrollWidth - track.parentNode.clientWidth);
    const want = Math.min(max, Math.max(0, el.offsetLeft - (pad == null ? track.parentNode.clientWidth * 0.08 : pad)));
    track.style.transform = 'translateX(' + -want + 'px)';
  }

  // ---------------------------------------------------------------- spotlight (home)
  function spot(o, it) {
    const box = o.el && o.el.querySelector('.sfSpot'); if (!box) return;
    if (!it) { box.innerHTML = ''; return; }
    const p = it.price, also = (it.also || [it.store]).filter(Boolean);
    box.innerHTML = '<div class="sfSpotIn" data-ref="' + esc(it.ref) + '">' +
      '<span class="sfKick">' + also.map((s) => '<i style="--sc:' + (SCOL[s] || '#888') + '">' + esc(SNAME[s] || s) + '</i>').join('') + (it.badge ? '<i class="hot">' + esc(it.badge) + '</i>' : '') + '</span>' +
      (it.logo ? '<img class="sfLogo" src="' + esc(it.logo) + '" alt="' + esc(it.title) + '" onerror="this.remove();this.parentNode.querySelector(\'.sfTitle\').hidden=false">' : '') +
      '<h1 class="sfTitle' + (String(it.title).length > 34 ? ' long' : String(it.title).length > 20 ? ' mid' : '') + '"' + (it.logo ? ' hidden' : '') + '>' + esc(it.title) + '</h1>' +
      '<p class="sfAbout"></p>' +
      '<div class="sfSpotPrice">' + (p ? (p.cut ? '<i class="cut">−' + p.cut + '%</i>' : '') + '<strong>' + esc(priceText(p)) + '</strong>' + (p.cut ? '<s>' + esc(fmt(p.base, p.cur)) + '</s>' : '') : '') + '<span class="sfOwn"></span></div></div>';
    setBg(o, it.hero || it.wide, it.wide);
    // details (about, ownership) fill in once they arrive
    getDetail(it, true).then((d) => {
      const cur = box.querySelector('.sfSpotIn'); if (!cur || cur.getAttribute('data-ref') !== it.ref || !d || d.error) return;
      const ab = cur.querySelector('.sfAbout'); if (ab) ab.textContent = (d.about || d.description || '').slice(0, 220);
      const own = ownedState(d), ow = cur.querySelector('.sfOwn');
      if (own && ow) ow.innerHTML = '<b>' + svg(I.check) + (own.state === 'installed' ? 'Installed' : 'In your library') + '</b>';
      if (d.hero && d.hero !== it.hero) setBg(o, d.hero, (d.heroFb || [])[0] || it.wide);
    });
  }

  // ---------------------------------------------------------------- views
  const VIEWS = {};

  // ---- Home: store tabs, spotlight, rows
  VIEWS.home = {
    html(o, v) {
      const n = (D.wish || []).length;
      return '<header class="sfTop"><span class="sfBrand"><i></i>STORE</span>' +
        '<nav class="sfTabs">' + STORES.map(([id, t, c]) => '<button class="sfTab' + (id === v.store ? ' on' : '') + '" data-s="' + id + '" style="--sc:' + c + '">' + esc(t) + '</button>').join('') + '</nav>' +
        '<span class="sfTools"><button data-t="search">' + glyph('y') + svg(I.search) + 'Search</button><button data-t="wish">' + glyph('x') + svg(I.heart) + 'Wishlist' + (n ? ' <b>' + n + '</b>' : '') + '</button></span></header>' +
        '<section class="sfSpot"></section><div class="sfRows"><div class="sfRowsIn"><div class="sfLoading"><div class="spinner"></div><p>Opening ' + esc(SNAME[v.store]) + '…</p></div></div></div>';
    },
    async mounted(o, v, box) {
      box.querySelectorAll('.sfTab').forEach((b) => b.addEventListener('click', () => { switchStore(o, v, b.getAttribute('data-s')); }));
      box.querySelector('[data-t="search"]').addEventListener('click', () => VIEWS.home.press(o, v, 'y'));
      box.querySelector('[data-t="wish"]').addEventListener('click', () => VIEWS.home.press(o, v, 'x'));
      if (!D.wish) await loadWish();
      const h = await loadHome(v.store);
      if (top(o) !== v || !o.el) return;
      if (!h || h.error) { box.querySelector('.sfRowsIn').innerHTML = '<div class="sfEmpty"><p>Couldn\'t reach the stores right now. Check your internet connection.</p></div>'; return; }
      v.rows = h.rows.slice();
      if (D.wish.length) v.rows.unshift({ src: 'wish', list: '', t: 'Your wishlist' });
      drawRows(o, v);
    },
    current(o, v) { const r = v.rows && v.rows[v.r]; const items = r ? rowItems(r) : []; return items[v.cols[v.r] || 0] || null; },
    press(o, v, k) {
      if (k === 'lb' || k === 'rb') { const i = STORES.findIndex((s) => s[0] === v.store); switchStore(o, v, STORES[J.wrap(i, k === 'lb' ? -1 : 1, STORES.length)][0]); return; }
      if (k === 'y') return openSearch(o);
      if (k === 'x') return push(o, { v: 'wish', i: 0 });
      if (k === 'b') return pop(o);
      if (!v.rows || !v.rows.length) return;
      if (k === 'up' || k === 'down') { v.r = J.wrap(v.r, k === 'up' ? -1 : 1, v.rows.length); sfx('move'); focusRow(o, v); return; }
      const r = v.rows[v.r], items = rowItems(r), n = items.length + (hasMore(r) ? 1 : 0);
      if (!n) return;
      if (k === 'left' || k === 'right') { v.cols[v.r] = J.wrap(v.cols[v.r] || 0, k === 'left' ? -1 : 1, n); sfx('move'); focusCard(o, v); return; }
      if (k === 'a') {
        const c = v.cols[v.r] || 0;
        if (c >= items.length) return push(o, { v: 'grid', src: r.src, list: r.list, t: r.t, i: 0 });
        return push(o, { v: 'game', it: items[c], zone: 0, idx: {} });
      }
    },
    hints(o, v) { return [['◀▶▲▼', 'Move'], ['a', 'Open'], ['LB/RB', 'Stores'], ['y', 'Search'], ['x', 'Wishlist'], ['b', 'Back']]; }
  };
  const rowItems = (r) => (r.src === 'wish' ? (D.wish || []) : ((D.rows[rowKey(r)] || {}).items || []));
  const hasMore = (r) => r.src !== 'wish' && rowItems(r).length >= 8;
  function switchStore(o, v, s) {
    if (!s || s === v.store) return;
    sfx('move'); stopVideo(o);
    Object.assign(v, { store: s, r: 0, cols: {}, rows: null });
    for (const k of Object.keys(D.rows)) if (D.rows[k].error) delete D.rows[k];
    mount(o, true);
  }
  function drawRows(o, v) {
    const inner = o.el.querySelector('.sfRowsIn'); if (!inner) return;
    inner.innerHTML = v.rows.map((r, ri) => '<div class="sfRow" data-r="' + ri + '"><h3>' + esc(r.t) + '<small></small></h3><div class="sfClip"><div class="sfTrack">' + (r.src === 'wish' ? '' : '<div class="sfSkel">' + '<i></i>'.repeat(8) + '</div>') + '</div></div></div>').join('');
    v.rows.forEach((r, ri) => { if (r.src === 'wish') fillRow(o, v, ri); });
    focusRow(o, v);
  }
  function fillRow(o, v, ri) {
    const r = v.rows[ri], row = o.el && o.el.querySelector('.sfRow[data-r="' + ri + '"]'); if (!row) return;
    const items = rowItems(r), cur = D.rows[rowKey(r)];
    const track = row.querySelector('.sfTrack');
    if (!items.length) {
      if ((cur && cur.error) || (cur && !cur.loading && !cur.more)) {
        row.classList.add('sfGone');
        // every row came back empty: almost always no internet
        const all = o.el.querySelectorAll('.sfRow'), gone = o.el.querySelectorAll('.sfRow.sfGone');
        if (all.length && all.length === gone.length && !o.el.querySelector('.sfRowsIn .sfEmpty')) { o.el.querySelector('.sfRowsIn').insertAdjacentHTML('beforeend', '<div class="sfEmpty"><p>Couldn\'t reach the stores right now. Check your internet connection, then press LB or RB to try again.</p></div>'); spot(o, null); }
        else if (row.classList.contains('on')) focusRow(o, v);
      }
      return;
    }
    track.innerHTML = items.slice(0, 40).map((it, i) => card(it, i, ri, r.src === 'wish' && it.sale ? '<span class="sfBadge sale">ON SALE −' + it.sale.cut + '%</span>' : '')).join('') + (hasMore(r) ? moreCard(ri) : '');
    row.querySelector('h3 small').textContent = r.src === 'wish' ? items.length + ' game' + (items.length === 1 ? '' : 's') : '';
    track.querySelectorAll('.sfCard').forEach((b) => b.addEventListener('click', () => { v.r = +b.getAttribute('data-r'); const c = b.getAttribute('data-c'); v.cols[v.r] = c === 'more' ? rowItems(v.rows[v.r]).length : +c; VIEWS.home.press(o, v, 'a'); }));
    if (ri === v.r) focusCard(o, v);
  }
  const row = (o, ri) => o.el && o.el.querySelector('.sfRow[data-r="' + ri + '"] .sfCard');
  // rows load as you get near them
  function ensureRows(o, v) {
    for (let ri = v.r; ri < Math.min(v.rows.length, v.r + 3); ri++) {
      const r = v.rows[ri]; if (r.src === 'wish') continue;
      const cur = D.rows[rowKey(r)];
      if (cur && (cur.page >= 0 || cur.loading || cur.error || !cur.more)) { if (cur.page >= 0 && !row(o, ri)) fillRow(o, v, ri); continue; }
      loadRow(r, 0).then(() => { if (top(o) === v && o.el) { fillRow(o, v, ri); if (ri === v.r) focusCard(o, v); } });
    }
  }
  function focusRow(o, v) {
    const inner = o.el.querySelector('.sfRowsIn'); if (!inner) return;
    // skip rows a store couldn't fill
    let guard = 0; while (guard++ < v.rows.length && inner.querySelector('.sfRow[data-r="' + v.r + '"].sfGone')) v.r = J.wrap(v.r, 1, v.rows.length);
    inner.querySelectorAll('.sfRow').forEach((r) => r.classList.toggle('on', +r.getAttribute('data-r') === v.r));
    const row = inner.querySelector('.sfRow[data-r="' + v.r + '"]');
    if (row) inner.style.transform = 'translateY(' + -row.offsetTop + 'px)';
    ensureRows(o, v); focusCard(o, v);
  }
  function focusCard(o, v) {
    const row = o.el.querySelector('.sfRow[data-r="' + v.r + '"]'); if (!row) return;
    const c = v.cols[v.r] || 0;
    o.el.querySelectorAll('.sfCard.on').forEach((x) => x.classList.remove('on'));
    const cards = row.querySelectorAll('.sfCard'), el = cards[Math.min(c, cards.length - 1)];
    if (el) { el.classList.add('on'); slideTrack(row.querySelector('.sfTrack'), el); }
    const it = rowItems(v.rows[v.r])[c] || null;
    spot(o, it); stopVideo(o); dwellTrailer(o, it);
    // the end of a row: fetch more so "See all" has something behind it
    const r = v.rows[v.r]; if (it && r.src !== 'wish' && c > rowItems(r).length - 6) { const cur = D.rows[rowKey(r)]; if (cur && cur.more && !cur.loading && cur.page === 0) loadRow(r, 1).then(() => { if (top(o) === v) fillRow(o, v, v.r); }); }
  }

  // ---- Grid: a whole list, page after page (also used for search results and the wishlist)
  const COLS = 7;
  function gridView(kind) {
    return {
      html(o, v) {
        const head = kind === 'wish' ? 'Your wishlist' : kind === 'search' ? 'Results for “' + esc(v.q) + '”' : esc(v.t);
        const sub = kind === 'wish' ? 'Games you\'re watching, from every store. JOYRYX tells you when one goes on sale.' : kind === 'search' ? 'From every store. The same game from several stores shows once.' : '';
        return '<header class="sfGridHead"><span class="sfBrand"><i></i>' + (kind === 'wish' ? 'WISHLIST' : kind === 'search' ? 'SEARCH' : 'STORE') + '</span><h2>' + head + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '<small class="sfCount"></small></header>' +
          '<div class="sfGridWrap"><div class="sfGrid"><div class="sfLoading"><div class="spinner"></div></div></div></div>';
      },
      async mounted(o, v) {
        if (kind === 'wish') { await loadWish(); v.items = D.wish; }
        else if (kind === 'search') { if (!v.items) { const r = await R.storeSearch(v.q, v.store || 'all').catch(() => ({ error: 'offline' })); v.items = (r && r.items) || []; v.error = r && r.error; } }
        else { const cur = await loadRow({ src: v.src, list: v.list }, 0); v.items = cur.items; }
        if (top(o) !== v || !o.el) return;
        drawGrid(o, v, kind);
      },
      current(o, v) { return (v.items || [])[v.i] || null; },
      press(o, v, k) {
        const n = (v.items || []).length;
        if (k === 'b') return pop(o);
        if (k === 'y' && kind !== 'wish') return openSearch(o, v.q);
        if (!n) return;
        if (k === 'left' || k === 'right') { v.i = J.wrap(v.i, k === 'left' ? -1 : 1, n); }
        else if (k === 'up' || k === 'down') {
          const row = Math.floor(v.i / COLS), last = Math.floor((n - 1) / COLS), col = v.i % COLS;
          v.i = k === 'up' ? (row > 0 ? v.i - COLS : Math.min(n - 1, last * COLS + col)) : (row < last ? Math.min(n - 1, v.i + COLS) : col);
        } else if (k === 'a') return push(o, { v: 'game', it: v.items[v.i], zone: 0, idx: {} });
        else if (k === 'x' && kind === 'wish') {
          const it = v.items[v.i];
          R.storeWishToggle(it).then(async () => { await loadWish(); v.items = D.wish; v.i = Math.min(v.i, Math.max(0, v.items.length - 1)); toast('Removed from your wishlist'); drawGrid(o, v, kind); });
          return;
        } else return;
        sfx('move'); focusGrid(o, v, kind);
      },
      hints(o, v) { return [['◀▶▲▼', 'Move'], ['a', 'Open']].concat(kind === 'wish' ? [['x', 'Remove']] : [['y', 'Search']]).concat([['b', 'Back']]); }
    };
  }
  function drawGrid(o, v, kind) {
    const g = o.el.querySelector('.sfGrid'); if (!g) return;
    const items = v.items || [];
    if (!items.length) {
      g.innerHTML = '<div class="sfEmpty"><p>' + (kind === 'wish' ? 'Your wishlist is empty. On any game page, choose Wishlist and JOYRYX will tell you when it goes on sale.' : kind === 'search' ? (v.error ? 'Couldn\'t search right now. Check your internet connection.' : 'Nothing found. Press Y to try other words.') : 'Nothing here right now.') + '</p></div>';
      return;
    }
    g.innerHTML = items.map((it, i) => card(it, i, 0, kind === 'wish' && it.sale ? '<span class="sfBadge sale">ON SALE −' + it.sale.cut + '%</span>' : '')).join('');
    g.querySelectorAll('.sfCard').forEach((b) => b.addEventListener('click', () => { v.i = +b.getAttribute('data-c'); VIEWS[top(o).v].press(o, v, 'a'); }));
    const c = o.el.querySelector('.sfCount'); if (c) c.textContent = items.length + (kind === 'list' && (D.rows[rowKey(v)] || {}).more ? '+' : '') + ' games';
    focusGrid(o, v, kind);
  }
  function focusGrid(o, v, kind) {
    const g = o.el.querySelector('.sfGrid'), wrapEl = o.el.querySelector('.sfGridWrap'); if (!g) return;
    g.querySelectorAll('.sfCard.on').forEach((x) => x.classList.remove('on'));
    const el = g.querySelectorAll('.sfCard')[v.i]; if (!el) return;
    el.classList.add('on');
    const want = Math.max(0, el.offsetTop - wrapEl.clientHeight * 0.18);
    g.style.transform = 'translateY(' + -want + 'px)';
    const it = v.items[v.i]; setBg(o, it.hero || it.wide, it.wide); stopVideo(o); dwellTrailer(o, it, 2600);
    // near the bottom: the next page
    if (kind === 'list' && v.i > v.items.length - COLS * 2) {
      const cur = D.rows[rowKey(v)];
      if (cur && cur.more && !cur.loading) loadRow({ src: v.src, list: v.list }, cur.page + 1).then((c2) => {
        if (top(o) !== v) return; const before = v.items.length; v.items = c2.items;
        if (v.items.length > before) { const frag = v.items.slice(before).map((it, i) => card(it, before + i, 0)).join(''); g.insertAdjacentHTML('beforeend', frag);
          g.querySelectorAll('.sfCard').forEach((b, i) => { if (i >= before) b.addEventListener('click', () => { v.i = i; VIEWS.list.press(o, v, 'a'); }); });
          const cc = o.el.querySelector('.sfCount'); if (cc) cc.textContent = v.items.length + (c2.more ? '+' : '') + ' games'; }
      });
    }
  }
  VIEWS.grid = gridView('list'); VIEWS.list = VIEWS.grid; VIEWS.search = gridView('search'); VIEWS.wish = gridView('wish');
  function openSearch(o, q) {
    J.openTextIn({ title: 'Search every store', sub: 'Steam, Epic, GOG and Xbox at once', value: q || '',
      done: (val) => { J.openOv(o); const t = String(val || '').trim(); if (t) push(o, { v: 'search', q: t, i: 0, store: top(o).v === 'home' ? top(o).store : 'all' }); },
      cancel: () => J.openOv(o) });
  }

  // ---- Game page
  // zones, top to bottom: the buttons, trailers and screenshots, every store's price, about, details
  VIEWS.game = {
    html(o, v) {
      const it = v.it;
      return '<div class="sfGame"><div class="sfGameIn">' +
        '<section class="sfGHero"><span class="sfKick">' + esc(SNAME[it.store] || '') + '</span>' +
        (it.logo ? '<img class="sfLogo" src="' + esc(it.logo) + '" alt="" onerror="this.remove();this.parentNode.querySelector(\'.sfTitle\').hidden=false">' : '') + '<h1 class="sfTitle"' + (it.logo ? ' hidden' : '') + '>' + esc(it.title) + '</h1>' +
        '<div class="sfGMeta"></div><div class="sfGPrice"></div><div class="sfZone sfActs" data-z="0"><div class="sfLoading inline"><div class="spinner"></div><p>Getting everything about this game…</p></div></div></section>' +
        '<div class="sfGBody"></div></div></div>';
    },
    async mounted(o, v) {
      setBg(o, v.it.hero || v.it.wide, v.it.wide);
      const d = await getDetail(v.it);
      if (top(o) !== v || !o.el) return;
      v.d = d;
      if (!d || d.error) { o.el.querySelector('.sfActs').innerHTML = '<p class="sfErr">' + esc(d && d.error === 'epic' ? 'Epic\'s store didn\'t answer just now. Try again in a moment.' : d && d.error === 'notfound' ? 'This store doesn\'t have a page for this game any more.' : 'Couldn\'t load this game. Check your internet connection.') + '</p>'; v.zones = []; return; }
      drawGame(o, v);
    },
    current(o, v) { return v.it; },
    press(o, v, k) {
      if (k === 'b') return pop(o);
      if (!v.zones || !v.zones.length) return;
      const z = v.zones[v.zone], n = z.n;
      if (k === 'up' || k === 'down') { v.zone = J.wrap(v.zone, k === 'up' ? -1 : 1, v.zones.length); sfx('move'); focusZone(o, v); return; }
      if (k === 'left' || k === 'right') { if (n > 1) { v.idx[v.zone] = J.wrap(v.idx[v.zone] || 0, k === 'left' ? -1 : 1, n); sfx('move'); focusZone(o, v); } return; }
      if (k === 'x') return toggleWish(o, v);
      if (k === 'y') { const vid = (v.d.videos || [])[0]; if (vid) return playTrailer(o, v, vid); return; }
      if (k === 'a') return zoneAct(o, v, z, v.idx[v.zone] || 0);
    },
    hints(o, v) {
      const z = v.zones && v.zones[v.zone];
      return [['◀▶▲▼', 'Move'], ['a', z ? z.label : 'Choose']].concat(v.d && (v.d.videos || []).length ? [['y', 'Trailer']] : []).concat([['x', v.d && v.d.wished ? 'Unwishlist' : 'Wishlist'], ['b', 'Back']]);
    }
  };
  function bestOffer(d) {
    const offers = (d.offers || []).filter((x) => x.store !== 'other');
    return offers[0] || (d.offers || [])[0] || null;
  }
  function drawGame(o, v) {
    const d = v.d, el = o.el, own = ownedState(d), best = bestOffer(d);
    // hero
    const hero = el.querySelector('.sfGHero');
    if (d.logo && !hero.querySelector('.sfLogo')) { hero.querySelector('.sfTitle').insertAdjacentHTML('beforebegin', '<img class="sfLogo" src="' + esc(d.logo) + '" alt="" onerror="this.remove();this.parentNode.querySelector(\'.sfTitle\').hidden=false">'); hero.querySelector('.sfTitle').hidden = true; }
    hero.querySelector('.sfTitle').textContent = d.title;
    const year = (String(d.released).match(/\d{4}/) || [''])[0];
    hero.querySelector('.sfGMeta').innerHTML = [d.developer && esc(d.developer.split(',')[0]), year, (d.genres || []).slice(0, 3).map(esc).join(' · ')].filter(Boolean).join('<i>·</i>') +
      (d.rating ? '<span class="sfRate ' + (d.rating.pct >= 80 ? 'good' : d.rating.pct >= 60 ? 'ok' : 'low') + '">' + svg(I.star) + esc(d.rating.label || d.rating.pct + '%') + ' <small>' + d.rating.pct + '% of ' + d.rating.count.toLocaleString() + '</small></span>' : '') +
      (d.metacritic ? '<span class="sfMc">' + d.metacritic + '</span>' : '') + (d.gamepass ? '<span class="sfGp">GAME PASS</span>' : '') + (d.drmFree ? '<span class="sfDrm">DRM-FREE</span>' : '') +
      (own ? '<span class="sfHave">' + svg(I.check) + (own.state === 'installed' ? 'Installed' : 'In your library') + '</span>' : '');
    const p = best && best.price;
    hero.querySelector('.sfGPrice').innerHTML = p ? (p.cut ? '<i class="cut">−' + p.cut + '%</i>' : '') + '<strong>' + esc(priceText(p)) + '</strong>' + (p.cut ? '<s>' + esc(fmt(p.base, p.cur)) + '</s>' : '') + '<em>on ' + esc(best.name) + '</em>' +
      (d.lowest && d.lowest.price != null ? '<small>' + (Math.abs(d.lowest.price - p.final) < 0.01 ? 'Lowest price ever' : 'Lowest ever ' + esc(fmt(d.lowest.price, p.cur))) + '</small>' : '') : (d.soon ? '<strong class="soon">Coming soon</strong>' : '');
    // buttons
    const acts = [];
    if (own && own.state === 'installed') acts.push({ id: 'play', t: 'Play', ic: I.play, primary: true });
    else if (own) acts.push({ id: 'lib', t: 'Install from your library', ic: I.down, primary: true });
    if (best && !(own && own.state === 'installed')) acts.push({ id: 'buy', t: (own ? 'Store page on ' : (p && p.free ? 'Get it free on ' : 'Buy on ')) + best.name, ic: I.bag, primary: !own, offer: best });
    acts.push({ id: 'wish', t: d.wished ? 'On your wishlist' : 'Wishlist', ic: I.heart, on: d.wished });
    if ((d.videos || []).length) acts.push({ id: 'trailer', t: 'Trailer', ic: I.play });
    if ((d.shots || []).length) acts.push({ id: 'shots', t: 'Screenshots', ic: I.img });
    if ((d.offers || []).length > 1) acts.push({ id: 'stores', t: 'Every store', ic: I.tag });
    v.acts = acts;
    el.querySelector('.sfActs').innerHTML = acts.map((a, i) => '<button class="sfBtn' + (a.primary ? ' primary' : '') + (a.on ? ' lit' : '') + '" data-z="0" data-i="' + i + '">' + svg(a.ic) + '<span>' + esc(a.t) + '</span>' + (a.id === 'buy' && p ? '<b>' + esc(priceText(p)) + '</b>' : '') + '</button>').join('');
    // body
    const media = (d.videos || []).map((x) => ({ kind: 'video', x })).concat((d.shots || []).map((x) => ({ kind: 'shot', x })));
    v.media = media;
    const offers = d.offers || [];
    const reqs = d.requirements || { min: [], rec: [] };
    const facts = [['Developer', d.developer], ['Publisher', d.publisher], ['Released', d.released], ['Genres', (d.genres || []).join(', ')], ['Features', (d.features || []).slice(0, 8).join(', ')], ['Controller', d.controller === 'full' ? 'Full controller support' : d.controller === 'partial' ? 'Partial controller support' : ''], ['Critics', d.critic ? d.critic.score + ' / 100 (' + d.critic.source + ')' : '']].filter((x) => x[1]);
    let body = '';
    if (media.length) body += '<section class="sfSec"><h3>Trailers and screenshots</h3><div class="sfClip"><div class="sfTrack sfMedia sfZone" data-z="m">' + media.map((m, i) => '<button class="sfThumb' + (m.kind === 'video' ? ' vid' : '') + '" data-i="' + i + '"><img src="' + esc(m.x.thumb) + '" alt="" loading="lazy" decoding="async">' + (m.kind === 'video' ? '<i>' + svg(I.play) + '</i><b>' + esc(m.x.name || 'Trailer') + '</b>' : '') + '</button>').join('') + '</div></div></section>';
    if (offers.length) body += '<section class="sfSec"><h3>Where to buy</h3><p class="sfSecSub">' + (d.priceSource ? 'Prices from ' + esc(d.priceSource) + ' and the stores. ' : '') + 'You buy on the store itself.</p><div class="sfOffers sfZone" data-z="o">' + offers.slice(0, 10).map((x, i) => {
      const pr = x.price;
      return '<button class="sfOffer" data-i="' + i + '" style="--sc:' + (SCOL[x.store] || '#888') + '"><span class="sfOfS">' + esc(x.name) + '</span>' + (x.gamepass ? '<span class="sfGp">GAME PASS</span>' : '') +
        '<span class="sfOfP">' + (pr ? (pr.cut ? '<i class="cut">−' + pr.cut + '%</i>' : '') + '<strong>' + esc(priceText(pr)) + '</strong>' + (pr.cut ? '<s>' + esc(fmt(pr.base, pr.cur)) + '</s>' : '') : '<strong class="dim">See price</strong>') + '</span>' +
        '<small>' + (x.app && launcherReady(x.store) ? 'Opens the ' + esc(x.name) + ' app' : 'Opens ' + esc(x.name) + '\'s page') + '</small></button>';
    }).join('') + '</div></section>';
    if (d.description || d.about) body += '<section class="sfSec"><h3>About this game</h3><button class="sfAboutBox sfZone" data-z="a"><p>' + esc(d.description || d.about).replace(/\n/g, '<br>') + '</p><span class="sfMoreTxt">' + glyph('a') + 'Read more</span></button></section>';
    if (facts.length || reqs.min.length || reqs.rec.length) body += '<section class="sfSec"><h3>Details</h3><button class="sfFacts sfZone" data-z="d"><dl>' + facts.map(([t, x]) => '<dt>' + esc(t) + '</dt><dd>' + esc(x) + '</dd>').join('') + '</dl>' +
      (reqs.min.length || reqs.rec.length ? '<div class="sfReqs">' + (reqs.min.length ? '<div><b>Minimum</b>' + reqs.min.slice(0, 9).map((l) => '<span>' + esc(l) + '</span>').join('') + '</div>' : '') + (reqs.rec.length ? '<div><b>Recommended</b>' + reqs.rec.slice(0, 9).map((l) => '<span>' + esc(l) + '</span>').join('') + '</div>' : '') + '</div>' : '') + '</button></section>';
    body += '<p class="sfFoot">Game information from ' + esc(SNAME[d.store] || 'the store') + (d.igdb ? ' and IGDB' : '') + '. JOYRYX never takes payments: you buy on the store itself.</p>';
    el.querySelector('.sfGBody').innerHTML = body;
    v.zones = [{ z: 0, n: acts.length, label: 'Choose' }];
    if (media.length) v.zones.push({ z: 'm', n: media.length, label: 'Watch / view' });
    if (offers.length) v.zones.push({ z: 'o', n: Math.min(10, offers.length), label: 'Go to this store' });
    if (d.description || d.about) v.zones.push({ z: 'a', n: 1, label: 'Read more' });
    if (el.querySelector('.sfFacts')) v.zones.push({ z: 'd', n: 1, label: 'Details' });
    el.querySelectorAll('.sfBtn').forEach((b) => b.addEventListener('click', () => { v.zone = 0; v.idx[0] = +b.getAttribute('data-i'); zoneAct(o, v, v.zones[0], v.idx[0]); }));
    el.querySelectorAll('.sfThumb').forEach((b) => b.addEventListener('click', () => { v.zone = v.zones.findIndex((z) => z.z === 'm'); v.idx[v.zone] = +b.getAttribute('data-i'); zoneAct(o, v, v.zones[v.zone], v.idx[v.zone]); }));
    el.querySelectorAll('.sfOffer').forEach((b) => b.addEventListener('click', () => { v.zone = v.zones.findIndex((z) => z.z === 'o'); v.idx[v.zone] = +b.getAttribute('data-i'); zoneAct(o, v, v.zones[v.zone], v.idx[v.zone]); }));
    focusZone(o, v);
    J.renderHints && J.renderHints();
    // the background becomes the game's own art, then its trailer
    setBg(o, d.hero, (d.heroFb || [])[0] || d.wide);
    if (!calm()) { const vid = (d.videos || []).find((x) => x.hls || x.mp4 || x.webm); if (vid) { clearTimeout(o.dwell); o.dwell = setTimeout(() => { if (top(o) !== v) return; const video = o.el.querySelector('.sfBgV'); video.onplaying = () => video.classList.add('on'); playIn(video, vid); }, 1500); } }
  }
  function focusZone(o, v) {
    const el = o.el, z = v.zones[v.zone]; if (!z) return;
    el.querySelectorAll('.sfGame .on').forEach((x) => x.classList.remove('on'));
    const box = el.querySelector('.sfZone[data-z="' + z.z + '"]'); if (!box) return;
    const i = v.idx[v.zone] || 0;
    const target = z.z === 'a' || z.z === 'd' ? box : box.querySelectorAll('button')[i] || box;
    target.classList.add('on');
    if (z.z === 'm') slideTrack(box, target, 40);
    // the page scrolls so the zone sits comfortably on screen
    const inner = el.querySelector('.sfGameIn'), sec = z.z === 0 ? null : box.closest('.sfSec');
    const y = sec ? Math.max(0, sec.offsetTop - el.querySelector('.sfGame').clientHeight * 0.16) : 0;
    inner.style.transform = 'translateY(' + -y + 'px)';
    el.querySelector('.sfGame').classList.toggle('scrolled', !!sec);
  }
  function zoneAct(o, v, z, i) {
    const d = v.d;
    if (z.z === 0) {
      const a = v.acts[i]; if (!a) return;
      if (a.id === 'play') { sfx('ok'); const own = ownedState(d); J.closeOv(); J.tryPlay(own.g); return; }
      if (a.id === 'lib') { sfx('ok'); const own = ownedState(d); J.openDetail(own.g); return; }
      if (a.id === 'buy') return buy(o, v, a.offer);
      if (a.id === 'wish') return toggleWish(o, v);
      if (a.id === 'trailer') return playTrailer(o, v, (d.videos || [])[0]);
      if (a.id === 'shots') { sfx('ok'); stopVideo(o); window.JXS.gallery((d.shots || []).map((s) => s.full), 0, d.title, reopen(o)); return; }
      if (a.id === 'stores') { v.zone = v.zones.findIndex((x) => x.z === 'o'); v.idx[v.zone] = 0; sfx('move'); focusZone(o, v); return; }
    }
    if (z.z === 'm') {
      const m = v.media[i]; if (!m) return;
      if (m.kind === 'video') return playTrailer(o, v, m.x);
      sfx('ok'); stopVideo(o);
      const shots = v.media.filter((x) => x.kind === 'shot'); window.JXS.gallery(shots.map((s) => s.x.full), shots.indexOf(m), d.title, reopen(o)); return;
    }
    if (z.z === 'o') return buy(o, v, (d.offers || [])[i]);
    if (z.z === 'a') { sfx('ok'); const b = o.el.querySelector('.sfAboutBox'); b.classList.toggle('open'); b.querySelector('.sfMoreTxt').innerHTML = glyph('a') + (b.classList.contains('open') ? 'Show less' : 'Read more'); focusZone(o, v); return; }
  }
  function toggleWish(o, v) {
    const d = v.d; if (!d) return;
    sfx('ok');
    R.storeWishToggle({ ref: d.ref, store: d.store, title: d.title, cover: d.cover, coverFb: d.coverFb, wide: d.wide, ids: d.ids, price: (bestOffer(d) || {}).price || d.price }).then(async (r) => {
      d.wished = !!(r && r.wished); await loadWish();
      toast(d.wished ? 'Added to your wishlist. JOYRYX will tell you when it goes on sale.' : 'Removed from your wishlist', 4000);
      if (top(o) === v) { const zi = v.zone, ii = Object.assign({}, v.idx); drawGame(o, v); v.zone = Math.min(zi, v.zones.length - 1); v.idx = ii; focusZone(o, v); }
    });
  }
  function playTrailer(o, v, vid) {
    if (!vid) return;
    sfx('ok'); stopVideo(o);
    if (vid.youtube) { J.openBrowser('https://www.youtube.com/embed/' + encodeURIComponent(vid.youtube) + '?autoplay=1&rel=0', (vid.name || 'Trailer') + ' · ' + v.d.title, reopen(o)); return; }
    window.JXS.playVideo(vid.mp4 || vid.webm || vid.hls, (vid.name || 'Trailer') + ' · ' + v.d.title, reopen(o));
  }

  // ---------------------------------------------------------------- buying: in the store itself
  function buy(o, v, offer) {
    if (!offer) return;
    sfx('ok'); stopVideo(o);
    const d = v.d, label = offer.name + ' · ' + d.title;
    if (offer.app && launcherReady(offer.store)) {
      R.open(offer.app).then((ok) => { if (!ok) J.openBrowser(offer.web, label, reopen(o)); });
      J.openOv({ type: 'sfHand', offer, d, from: o, at: Date.now() });
      return;
    }
    const back = () => { J.openOv(o); afterShop(o, v); };
    // the exact page from a price site's link, when JOYRYX only knows the store's search
    if (offer.deal && (offer.search || !offer.web)) {
      toast('Opening ' + offer.name + '…', 2500);
      R.resolveLink(offer.deal).then((r) => {
        const u = r && r.url && !r.partial && /^https:\/\//i.test(r.url) && !/(cheapshark|itad\.link|isthereanydeal)/i.test(r.url) ? r.url : '';
        if (u || offer.web) J.openBrowser(u || offer.web, label, back); else toast('Couldn\'t open ' + offer.name + ' right now');
      }).catch(() => { if (offer.web) J.openBrowser(offer.web, label, back); else toast('Couldn\'t open ' + offer.name + ' right now'); });
      return;
    }
    if (offer.web) J.openBrowser(offer.web, label, back);
  }
  // back from a store: look for the new game, and turn "Buy" into "Install" or "Play"
  async function afterShop(o, v) {
    try { if (J.scan) await J.scan(true); } catch (e) {}
    if (top(o) === v && v.d && o.el) { const was = v.d && ownedState(v.d); drawGame(o, v); const now = ownedState(v.d); if (now && !was) toast(v.d.title + ' is in your library now', 5000); }
  }
  J.registerOverlay('sfHand', {
    cover: true,
    render(o) {
      const x = o.offer, c = SCOL[x.store] || '#FF6542', btns = o.btns = ['done', 'web', 'back'];
      const lbl = { done: 'I\'m done: check my library', web: 'Use ' + x.name + '\'s web page instead', back: 'Back to the game' };
      return '<div class="screen sfHand" style="--sc:' + c + '"><div class="sfHandBox"><span class="sfHandOrb"><i></i><i></i><i></i></span>' +
        '<span class="label live"><i></i>FINISH IN ' + esc(x.name.toUpperCase()) + '</span><h2>' + esc(o.d.title) + ' is open in ' + esc(x.name) + '</h2>' +
        '<p>Buy it there the way you always do: you\'re signed in, and your saved payment is there. JOYRYX never sees or handles your payment.</p>' +
        '<ol><li>Finish the purchase in ' + esc(x.name) + '.</li><li>Come back to JOYRYX (Alt+Tab, or the Guide button).</li><li>JOYRYX finds the game in your library, ready to install.</li></ol>' +
        '<div class="btns">' + btns.map((b, i) => '<button class="btn ' + (i === 0 ? 'primary' : 'ghost') + ((o.i || 0) === i ? ' on' : '') + '" data-i="' + i + '">' + esc(lbl[b]) + '</button>').join('') + '</div></div></div>';
    },
    after(o, el) { el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-i'); this.press('a'); })); },
    press(k) {
      const o = S.ov;
      if (k === 'left' || k === 'right' || k === 'up' || k === 'down') { o.i = J.wrap(o.i || 0, k === 'left' || k === 'up' ? -1 : 1, 3); sfx('move'); J.renderOverlay(); return; }
      if (k === 'b') return backFromHand(o);
      if (k !== 'a') return;
      const b = o.btns[o.i || 0]; sfx('ok');
      if (b === 'web') { J.openBrowser(o.offer.web, o.offer.name + ' · ' + o.d.title, () => backFromHand(o)); return; }
      backFromHand(o, b === 'done');
    },
    hints() { return [['◀▶', 'Move'], ['a', 'Choose'], ['b', 'Back']]; }
  });
  function backFromHand(o, check) {
    const f = o.from; J.openOv(f);
    const v = top(f);
    if (v && v.v === 'game') { if (check) toast('Checking your library…', 2500); afterShop(f, v); }
  }
  // coming back to JOYRYX after buying in a launcher
  window.addEventListener('focus', () => { const o = S.ov; if (o && o.type === 'sfHand' && Date.now() - o.at > 4000) { toast('Welcome back. Checking your library…', 2500); backFromHand(o, true); } });

  // ---------------------------------------------------------------- sale alerts for the wishlist
  if (R.onStoreWishSale) R.onStoreWishSale((list) => {
    (list || []).slice(0, 3).forEach((w, i) => setTimeout(() => toast('On your wishlist: ' + w.title + ' is ' + fmt(w.sale.price, w.sale.cur) + (w.sale.cut ? ' (−' + w.sale.cut + '%)' : '') + ' on ' + w.sale.store, 7000), i * 7500));
    D.wish = null;
  });

  window.JXSF = { open, openGame, stores: STORES };
})();
