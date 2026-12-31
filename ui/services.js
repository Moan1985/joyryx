/* JOYRYX's connected-service screens, all driven by the controller: trailers behind the Home hero, Deals across
   every store, a game's price list, a full-screen video player, a screenshot gallery and the achievement recap
   after a retro game. */
(function () {
  'use strict';
  const J = window.JX; if (!J) return;
  const { R, S, esc, svg, glyph, toast, sfx, clamp } = J;
  const $ = (id) => document.getElementById(id);
  const ren = () => J.renderOverlay();
  const money = (v, cur) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD' }).format(+v); } catch (e) { return '$' + (+v).toFixed(2); } };
  const country = () => { const m = String(navigator.language || 'en-US').match(/-([A-Z]{2})$/i); return m ? m[1].toUpperCase() : 'US'; };

  // ------------------------------------------------------------ Home: trailers behind the hero
  // Rest on a game for a moment and its trailer fades in behind it, muted. Games without a trailer get a slow
  // slideshow of their screenshots instead. Anything you press stops it at once.
  const H = { id: '', t: null, slide: null, token: 0 };
  function heroBox() {
    let b = $('heroTrailer');
    if (!b) { b = document.createElement('div'); b.id = 'heroTrailer'; const media = $('bgMedia'); media.parentNode.insertBefore(b, media); }
    return b;
  }
  function heroSelect(g) {
    const id = g ? g.id : '';
    if (id === H.id) return;
    stopHero(); H.id = id;
    if (!g || J.P.trailers === false || J.reducedMotion()) return;
    const tok = ++H.token;
    H.t = setTimeout(() => startHero(g, tok), 2600);
  }
  function heroOk() { return !S.ov && !S.running && document.hasFocus() && (!S.tab || S.tab === 'home'); }
  async function startHero(g, tok) {
    if (tok !== H.token || !heroOk()) return;
    const sid = J.steamId(g);
    let vid = '', shots = [];
    if (sid) { const m = await R.steamMedia(sid).catch(() => null); if (m && !m.error) { vid = (m.videos[0] || {}).url || ''; shots = m.shots.map((x) => x.full); } }
    else if (g.launcher === 'emu' && S.svc && S.svc.ss) { const m = await R.ssMedia({ id: g.id, title: g.title, system: g.system, file: g.file }).catch(() => null); if (m && m.video) vid = encodeURI('file:///' + String(m.video).replace(/\\/g, '/')).replace(/#/g, '%23'); }
    else if (J.svcConnected('igdb')) { const m = await R.igdb({ title: g.title }).catch(() => null); if (m && !m.error) shots = m.shots.map((x) => x.full); }
    if (tok !== H.token || !heroOk()) return;
    const b = heroBox();
    if (vid) {
      b.innerHTML = '<video muted playsinline loop preload="auto"></video>';
      const v = b.querySelector('video');
      v.addEventListener('playing', () => { if (tok === H.token) b.classList.add('on'); }, { once: true });
      v.addEventListener('error', () => { if (tok === H.token && shots.length) slideshow(b, shots, tok); }, { once: true });
      v.src = vid; v.play().catch(() => {});
    } else if (shots.length) slideshow(b, shots, tok);
  }
  function slideshow(b, shots, tok) {
    let i = 0;
    b.innerHTML = '<div class="htSlide a"></div><div class="htSlide b"></div>';
    const show = () => {
      if (tok !== H.token) return;
      const front = b.querySelector(i % 2 ? '.b' : '.a'), back = b.querySelector(i % 2 ? '.a' : '.b');
      const img = new Image(); img.onload = () => {
        if (tok !== H.token) return;
        front.style.backgroundImage = 'url("' + shots[i % shots.length] + '")'; front.classList.remove('kb'); void front.offsetWidth; front.classList.add('kb', 'vis'); back.classList.remove('vis');
        b.classList.add('on'); i++; H.slide = setTimeout(show, 6500);
      };
      img.onerror = () => { i++; if (i < shots.length * 2) H.slide = setTimeout(show, 200); };
      img.src = shots[i % shots.length];
    };
    show();
  }
  function stopHero() {
    H.token++; clearTimeout(H.t); clearTimeout(H.slide); H.id = '';
    const b = $('heroTrailer'); if (!b) return;
    b.classList.remove('on');
    const v = b.querySelector('video'); if (v) { try { v.pause(); } catch (e) {} }
    setTimeout(() => { if (!b.classList.contains('on')) b.innerHTML = ''; }, 900);
  }
  // anything on top of Home, a game starting or the window losing focus stops the trailer
  setInterval(() => { const b = $('heroTrailer'); if (b && b.classList.contains('on') && !heroOk()) { const id = H.id; stopHero(); H.id = id; } }, 400);

  // ------------------------------------------------------------ Deals across every store
  const DEAL_TABS = [['wish', 'Wishlist on sale'], ['top', 'Best deals'], ['cheap', 'Under $5'], ['big', 'Biggest discounts'], ['aaa', 'Big games'], ['new', 'Just added']];
  const COLS = 4;
  function openDeals(set, back) {
    const o = { type: 'deals', set: set || 'top', i: 0, data: {}, back: back || null };
    J.openOv(o); loadDeals(o);
  }
  function loadDeals(o) {
    const set = o.set;
    if (o.data[set]) { ren(); return; }
    o.data[set] = { loading: true }; ren();
    (set === 'wish' ? R.wishlistDeals() : R.deals(set)).then((r) => { o.data[set] = r || { error: 'error' }; if (S.ov === o) ren(); }).catch(() => { o.data[set] = { error: 'offline' }; if (S.ov === o) ren(); });
  }
  function dealCard(d, on, i) {
    return '<button class="dlCard' + (on ? ' on' : '') + '" data-i="' + i + '"><span class="dlArt"' + (d.art ? ' style="--a:url(\'' + esc(d.art) + '\')"' : '') + '>' + (d.art ? '<img class="dlImg" src="' + esc(d.art) + '"' + (d.thumb && d.thumb !== d.art ? ' data-alt="' + esc(d.thumb) + '"' : '') + ' alt="" loading="lazy" decoding="async">' : '<span class="dlNo">' + esc(String(d.title || '?').charAt(0)) + '</span>') + (d.cut ? '<em class="dlCut">−' + d.cut + '%</em>' : '') + '</span>' +
      '<span class="dlTxt"><b>' + esc(d.title) + '</b><span class="dlPrice"><strong>' + (d.price === 0 ? 'Free' : money(d.price, 'USD')) + '</strong>' + (d.normal && d.normal > d.price ? '<s>' + money(d.normal, 'USD') + '</s>' : '') + '</span>' +
      '<small>' + esc(d.store || '') + (d.rating ? ' · ' + d.rating + '% liked on Steam' : d.metacritic ? ' · Metacritic ' + d.metacritic : '') + '</small></span></button>';
  }
  J.registerOverlay('deals', {
    render(o) {
      const D = o.data[o.set] || { loading: true }, items = D.items || [];
      const tabs = '<div class="dlTabs">' + DEAL_TABS.map(([k, t]) => '<button class="dlTab' + (k === o.set ? ' on' : '') + '" data-k="' + k + '">' + esc(t) + '</button>').join('') + '</div>';
      let body;
      if (D.loading) body = '<div class="dlEmpty"><div class="spinner"></div><p>Finding deals…</p></div>';
      else if (D.error) body = '<div class="dlEmpty"><p>' + esc({ nosteam: 'Your wishlist needs a signed-in Steam account on this PC.', offline: 'Couldn\'t reach the deals service. Check your internet connection.', busy: 'CheapShark, the deals service, is busy right now. JOYRYX will try again in a few minutes, or press LB or RB to look at another list.' }[D.error] || 'Couldn\'t load deals right now.') + '</p></div>';
      else if (!items.length) body = '<div class="dlEmpty"><p>' + (o.set === 'wish' ? (D.wishlist ? 'Nothing on your wishlist is on sale right now. JOYRYX checks again later.' : 'Your Steam wishlist is empty, or private. In Steam, set Profile › Privacy › Game details to Public.') : 'No deals here right now.') + '</p></div>';
      else body = '<div class="dlGrid">' + items.map((d, i) => dealCard(d, i === o.i, i)).join('') + '</div>';
      return '<div class="screen dlScreen"><div class="dlHead"><div><span class="label live"><i></i>DEALS</span><h2>Deals across every store</h2><p>' + (D.source === 'Steam' ? 'CheapShark is busy, so these are Steam\'s own sales for now' : D.stale ? 'Prices from CheapShark (from earlier: it\'s busy right now)' : 'Prices from CheapShark' + (J.svcConnected('itad') ? ', with IsThereAnyDeal for your country' : '')) + '. A shows every store\'s price. You buy on the store\'s own page.</p></div></div>' + tabs + body + '</div>';
    },
    after(o, el) {
      el.querySelectorAll('.dlTab').forEach((b) => b.addEventListener('click', () => { o.set = b.getAttribute('data-k'); o.i = 0; loadDeals(o); }));
      el.querySelectorAll('.dlImg').forEach((im) => im.addEventListener('error', () => {
        const alt = im.getAttribute('data-alt'), box = im.parentNode;
        if (alt) { im.removeAttribute('data-alt'); box.style.setProperty('--a', 'url(\'' + alt.replace(/'/g, '%27') + '\')'); im.src = alt; return; }
        box.style.removeProperty('--a'); im.remove(); box.classList.add('noart'); const card = box.closest('.dlCard'), t = card && card.querySelector('.dlTxt b'); const n = document.createElement('span'); n.className = 'dlNo'; n.textContent = t ? t.textContent.charAt(0) : '?'; box.prepend(n);
      }));
      el.querySelectorAll('.dlCard').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-i'); ren(); J.openOv && openThis(o); }));
      // keep the chosen card fully in view, a whole row at a time (above the faded bottom edge)
      const on = el.querySelector('.dlCard.on'), G = el.querySelector('.dlGrid');
      if (on && G) { const g = G.getBoundingClientRect(), r = on.getBoundingClientRect(), top = g.top + 10, bottom = g.bottom - 80;
        if (r.bottom > bottom) G.scrollTop += Math.max(r.bottom - bottom, r.top - top);
        else if (r.top < top) G.scrollTop -= top - r.top; }
    },
    press(k) {
      const o = S.ov, D = o.data[o.set] || {}, n = (D.items || []).length;
      if (k === 'lb' || k === 'rb') { const i = DEAL_TABS.findIndex((t) => t[0] === o.set); o.set = DEAL_TABS[(i + (k === 'lb' ? DEAL_TABS.length - 1 : 1)) % DEAL_TABS.length][0]; o.i = 0; sfx('move'); loadDeals(o); return; }
      if (k === 'left' || k === 'right') { o.i = clamp(o.i + (k === 'left' ? -1 : 1), 0, Math.max(0, n - 1)); sfx('move'); ren(); return; }
      if (k === 'up' || k === 'down') {
        if (!n) return;
        const row = Math.floor(o.i / COLS), last = Math.floor((n - 1) / COLS), col = o.i % COLS;
        // round the grid: up from the top row goes to the bottom row, down from the bottom row to the top
        if (k === 'up') o.i = row > 0 ? o.i - COLS : Math.min(n - 1, last * COLS + col);
        else o.i = row < last ? Math.min(n - 1, o.i + COLS) : col;
        sfx('move'); ren(); return;
      }
      if (k === 'a' && n) { sfx('ok'); openThis(o); return; }
      if (k === 'y' && n) { const d = D.items[o.i]; sfx('ok'); openStore(d, d.title, () => J.openOv(o)); return; }
      if (k === 'b') { sfx('back'); J.closeOv(); if (o.back) o.back(); }
    },
    hints() { return [['◀▶▲▼', 'Move'], ['a', 'Game page'], ['y', 'Go to best deal'], ['LB/RB', 'Lists'], ['b', 'Back']]; }
  });
  // a deal opens the game's full page (trailers, every store's price); without a Steam ID, the price list
  function openThis(o) {
    const d = (o.data[o.set].items || [])[o.i]; if (!d) return;
    if (d.steam && window.JXSF) { const id = String(d.steam), A = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' + id + '/';
      return window.JXSF.openGame({ ref: 'steam:' + id, store: 'steam', id, title: d.title, cover: A + 'library_600x900_2x.jpg', coverFb: [A + 'header.jpg'], wide: d.art, hero: A + 'library_hero.jpg', logo: A + 'logo.png', price: { final: d.price, base: d.normal, cut: d.cut, cur: 'USD', free: d.price === 0 } }, () => J.openOv(o)); }
    openDeal({ gameID: d.gameID, steam: d.steam, title: d.title, art: d.art }, () => J.openOv(o));
  }

  // ------------------------------------------------------------ one game's prices
  function openDeal(q, back) {
    const o = { type: 'deal', q, r: null, i: 0, back: back || null };
    J.openOv(o);
    R.dealGame(Object.assign({ country: country() }, q)).then((r) => { o.r = r || { error: 'error' }; if (S.ov === o) ren(); }).catch(() => { o.r = { error: 'offline' }; if (S.ov === o) ren(); });
  }
  J.registerOverlay('deal', {
    render(o) {
      const r = o.r, q = o.q;
      let body;
      if (!r) body = '<div class="dlEmpty"><div class="spinner"></div><p>Checking every store…</p></div>';
      else if (r.error) body = '<div class="dlEmpty"><p>' + esc(r.error === 'notfound' ? 'The deals service doesn\'t know this game yet.' : 'Couldn\'t load prices right now.') + '</p></div>';
      else {
        const best = r.offers[0], cur = r.currency;
        body = '<div class="dgBody"><div class="dgBest">' + (best ? '<small>BEST PRICE NOW</small><strong>' + (best.price === 0 ? 'Free' : money(best.price, cur)) + '</strong><span>at ' + esc(best.store) + (best.cut ? ' · −' + best.cut + '%' : '') + '</span>' : '<small>NOT ON SALE ANYWHERE</small>') +
          (r.lowest ? '<em class="dgLow">' + svg('M12 20V4M6 14l6 6 6-6') + 'Lowest ever: ' + money(r.lowest.price, cur) + (r.lowest.date ? ' · ' + new Date(r.lowest.date).toLocaleDateString([], { month: 'short', year: 'numeric' }) : '') + (best && r.lowest.price >= best.price - 0.01 ? ' <b>That\'s now!</b>' : '') + '</em>' : '') +
          '<small class="dgSrc">Prices from ' + esc(r.source) + ' in ' + esc(cur) + '</small></div>' +
          '<div class="dgList">' + r.offers.slice(0, 12).map((x, i) => '<button class="dgRow' + (i === o.i ? ' on' : '') + '" data-i="' + i + '">' + (x.icon ? '<img src="' + esc(x.icon) + '" alt="">' : '<i class="dgDot"></i>') + '<b>' + esc(x.store) + '</b>' + (x.cut ? '<em>−' + x.cut + '%</em>' : '<span></span>') + (x.normal > x.price ? '<s>' + money(x.normal, cur) + '</s>' : '<span></span>') + '<strong>' + (x.price === 0 ? 'Free' : money(x.price, cur)) + '</strong></button>').join('') + '</div></div>';
      }
      const art = (r && r.art) || q.art;
      return '<div class="screen dgScreen"><div class="dgHero"' + (art ? ' style="background-image:url(\'' + esc(art) + '\')"' : '') + '></div><div class="dgHead"><span class="label live"><i></i>PRICES</span><h2>' + esc((r && r.title) || q.title || 'Game') + '</h2></div>' + body + '</div>';
    },
    after(o, el) { el.querySelectorAll('.dgRow').forEach((b) => b.addEventListener('click', () => { o.i = +b.getAttribute('data-i'); go(o); })); },
    press(k) {
      const o = S.ov, n = o.r && o.r.offers ? Math.min(12, o.r.offers.length) : 0;
      if (k === 'up' || k === 'down') { o.i = J.wrap(o.i, k === 'up' ? -1 : 1, n); sfx('move'); ren(); return; }
      if (k === 'a' && n) { sfx('ok'); go(o); return; }
      if (k === 'x' && o.r && o.r.steam) { sfx('ok'); J.openBrowser('https://store.steampowered.com/app/' + o.r.steam, 'Steam Store', () => J.openOv(o)); return; }
      if (k === 'b') { sfx('back'); J.closeOv(); if (o.back) o.back(); }
    },
    hints() { const o = S.ov; return [['▲▼', 'Stores'], ['a', 'Go to this store']].concat(o && o.r && o.r.steam ? [['x', 'Steam page']] : []).concat([['b', 'Back']]); }
  });
  function go(o) { const x = o.r.offers[o.i]; openStore(Object.assign({ steam: o.r.steam }, x), o.r.title, () => J.openOv(o)); }
  // A deal's link is a tracking link on the deal site (CheapShark, IsThereAnyDeal). Those links sit behind a
  // "verify you are human" check that built-in browsers can't pass, so JOYRYX goes to the store itself:
  //  1. Steam deals open the game's Steam page.
  //  2. Otherwise JOYRYX tries to follow the tracking link in the background to the store's own page.
  //  3. If the deal site won't let it, JOYRYX opens that store's search for the game.
  //  4. For a store it doesn't know, the deal opens in your normal web browser, where the check just works.
  const SEARCH = {
    steam: 'https://store.steampowered.com/search/?term=%s',
    gog: 'https://www.gog.com/en/games?query=%s',
    humblestore: 'https://www.humblebundle.com/store/search?search=%s', humble: 'https://www.humblebundle.com/store/search?search=%s', humblebundle: 'https://www.humblebundle.com/store/search?search=%s',
    fanatical: 'https://www.fanatical.com/en/search?search=%s',
    greenmangaming: 'https://www.greenmangaming.com/search?query=%s',
    epicgamesstore: 'https://store.epicgames.com/en-US/browse?q=%s', epicgamestore: 'https://store.epicgames.com/en-US/browse?q=%s', epicgames: 'https://store.epicgames.com/en-US/browse?q=%s',
    gamersgate: 'https://www.gamersgate.com/games/?query=%s',
    wingamestore: 'https://www.wingamestore.com/search/?SearchWord=%s',
    gamesplanet: 'https://us.gamesplanet.com/search?query=%s', gamesplanetus: 'https://us.gamesplanet.com/search?query=%s', gamesplanetuk: 'https://uk.gamesplanet.com/search?query=%s',
    indiegala: 'https://www.indiegala.com/search/%s', indiegalastore: 'https://www.indiegala.com/search/%s',
    ubisoftstore: 'https://store.ubisoft.com/us/search?q=%s', uplay: 'https://store.ubisoft.com/us/search?q=%s', ubisoft: 'https://store.ubisoft.com/us/search?q=%s',
    microsoftstore: 'https://www.xbox.com/en-US/search/results/games?q=%s',
    amazon: 'https://www.amazon.com/s?k=%s+pc+game', gamestop: 'https://www.gamestop.com/search/?q=%s'
  };
  const storeKey = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const dealHost = (u) => { try { return /(^|\.)(cheapshark\.com|itad\.link|isthereanydeal\.com)$/i.test(new URL(u).hostname); } catch (e) { return true; } };
  let opening = 0;
  async function openStore(d, title, back) {
    const store = d.store || 'Store', label = store + ' · ' + title, key = storeKey(store);
    if (key === 'steam' && d.steam) return J.openBrowser('https://store.steampowered.com/app/' + String(d.steam).replace(/\D/g, '') + '/', label, back);
    const tok = ++opening; J.toast('Opening ' + store + '…', 2500);
    let url = '';
    try { const r = await R.resolveLink(d.url); if (r && r.url && !r.partial && /^https:\/\//i.test(r.url) && !dealHost(r.url)) url = r.url; } catch (e) {}
    if (tok !== opening) return;
    if (url) return J.openBrowser(url, label, back);
    const q = String(title || '').replace(/[™®©]/g, '').trim();
    if (SEARCH[key] && q) { J.toast('Showing ' + title + ' on ' + store, 3500); return J.openBrowser(SEARCH[key].replace('%s', encodeURIComponent(q)), label, back); }
    if (/^https:\/\//i.test(d.url || '')) { R.open(d.url); J.toast('Opened in your web browser: ' + store + ' needs a check that only your normal browser can do', 6000); }
  }

  // ------------------------------------------------------------ full-screen video player
  function playVideo(url, title, back) { J.openOv({ type: 'video', url, title, back: back || null, hud: Date.now() }); }
  J.registerOverlay('video', {
    cover: true,
    render(o) {
      const hls = /\.m3u8(\?|$)/i.test(o.url || '');
      return '<div class="screen vpScreen"><video id="vpV" autoplay playsinline' + (hls ? '' : ' src="' + esc(o.url) + '"') + '></video><div class="vpHud' + (o.paused ? ' show' : '') + '" id="vpHud"><b>' + esc(o.title || '') + '</b><div class="vpBar"><i id="vpFill"></i></div><span id="vpTime"></span></div></div>';
    },
    after(o) {
      const v = $('vpV'); if (!v) return;
      // Steam's trailers stream in pieces (HLS); hls.js plays them
      if (/\.m3u8(\?|$)/i.test(o.url || '') && window.Hls && window.Hls.isSupported()) { if (o._hls) { try { o._hls.destroy(); } catch (e) {} } o._hls = new window.Hls({ enableWorker: false, capLevelToPlayerSize: true }); o._hls.loadSource(o.url); o._hls.attachMedia(v); v.play().catch(() => {}); }
      const fmt = (s) => (isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00');
      const tick = () => { if (!document.body.contains(v)) return; const f = $('vpFill'), t = $('vpTime'); if (f && v.duration) f.style.width = (v.currentTime / v.duration * 100) + '%'; if (t) t.textContent = fmt(v.currentTime) + ' / ' + fmt(v.duration); requestAnimationFrame(tick); };
      tick();
      v.addEventListener('ended', () => { if (S.ov === o) { J.closeOv(); if (o.back) o.back(); } });
      v.addEventListener('error', () => { toast('That video couldn\'t play'); if (S.ov === o) { J.closeOv(); if (o.back) o.back(); } });
      showHud(o);
    },
    press(k) {
      const o = S.ov, v = $('vpV'); if (!v) return;
      if (k === 'a') { if (v.paused) v.play(); else v.pause(); o.paused = v.paused; }
      if (k === 'left' || k === 'right') v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.5, v.currentTime + (k === 'left' ? -10 : 10)));
      if (k === 'up' || k === 'down') v.volume = clamp(v.volume + (k === 'up' ? 0.1 : -0.1), 0, 1);
      if (k === 'b') { sfx('back'); try { v.pause(); } catch (e) {} if (o._hls) { try { o._hls.destroy(); } catch (e) {} o._hls = null; } J.closeOv(); if (o.back) o.back(); return; }
      showHud(o);
    },
    hints() { return [['a', 'Pause'], ['◀▶', '10 seconds'], ['▲▼', 'Volume'], ['b', 'Close']]; }
  });
  let hudT = null;
  function showHud(o) { const h = $('vpHud'); if (!h) return; h.classList.add('show'); clearTimeout(hudT); hudT = setTimeout(() => { const v = $('vpV'); if (h && v && !v.paused) h.classList.remove('show'); }, 2500); }

  // ------------------------------------------------------------ screenshot gallery
  function gallery(list, i, title, back) { J.openOv({ type: 'gallery', list, i: i || 0, title: title || '', back: back || null }); }
  J.registerOverlay('gallery', {
    cover: true,
    render(o) {
      return '<div class="screen glScreen"><div class="glImg" style="background-image:url(\'' + esc(o.list[o.i]) + '\')"></div>' +
        '<div class="glBar"><b>' + esc(o.title) + '</b><span>' + (o.i + 1) + ' / ' + o.list.length + '</span></div>' +
        '<div class="glStrip">' + o.list.map((u, j) => '<i class="' + (j === o.i ? 'on' : '') + '" style="background-image:url(\'' + esc(u) + '\')"></i>').join('') + '</div></div>';
    },
    after(o, el) { const n = new Image(); n.src = o.list[(o.i + 1) % o.list.length]; const on = el.querySelector('.glStrip .on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); },
    press(k) {
      const o = S.ov;
      if (k === 'left' || k === 'right' || k === 'lb' || k === 'rb') { o.i = (o.i + (k === 'left' || k === 'lb' ? o.list.length - 1 : 1)) % o.list.length; sfx('move'); ren(); }
      if (k === 'b' || k === 'a') { sfx('back'); J.closeOv(); if (o.back) o.back(); }
    },
    hints() { return [['◀▶', 'Next picture'], ['b', 'Close']]; }
  });

  // ------------------------------------------------------------ after a retro game: what you unlocked
  async function raRecap(g, mins, after) {
    const r = await R.raRecent(Math.ceil(mins) + 3).catch(() => null);
    const items = r && r.items ? r.items : [];
    if (!items.length || S.ov || S.running) { if (after) after(); return; }
    J.openOv({ type: 'rarecap', g, items, after, t0: Date.now() });
    sfx('ok');
  }
  J.registerOverlay('rarecap', {
    render(o) {
      const pts = o.items.reduce((s, x) => s + (+x.points || 0), 0);
      return '<div class="screen dimmed raCap"><div class="raCapBox"><span class="label live"><i></i>RETROACHIEVEMENTS</span><h2>' + o.items.length + ' achievement' + (o.items.length === 1 ? '' : 's') + ' unlocked</h2><p>' + esc(o.g.title) + ' · +' + pts + ' points</p>' +
        '<div class="raCapList">' + o.items.slice(0, 10).map((a, i) => '<div class="raCapIt" style="animation-delay:' + (0.12 + i * 0.12).toFixed(2) + 's"><img src="' + esc(a.badge) + '" alt=""><span><b>' + esc(a.title) + '</b><small>' + esc(a.desc) + '</small></span><em>' + a.points + '</em></div>').join('') + '</div>' +
        '<div class="btns"><button class="btn primary" id="raCapOk">' + glyph('a') + 'Nice</button><button class="btn ghost" id="raCapAll">' + glyph('x') + 'All achievements</button></div></div></div>';
    },
    after(o) { $('raCapOk').addEventListener('click', () => { J.closeOv(); if (o.after) o.after(); }); $('raCapAll').addEventListener('click', () => { J.closeOv(); J.openDetail(J.byId(o.g.id) || o.g, 5); }); },
    press(k) {
      const o = S.ov;
      if (k === 'x') { J.closeOv(); J.openDetail(J.byId(o.g.id) || o.g, 5); return; }
      if (k === 'a' || k === 'b') { J.closeOv(); if (o.after) o.after(); }
    },
    hints() { return [['a', 'Nice'], ['x', 'All achievements']]; }
  });

  function onConnected(kind) {
    if (kind === 'ra' && S.tab === 'arcade' && window.JXP) JXP.render();
    if (kind === 'igdb' || kind === 'ss') { /* game pages load these the next time they open */ }
  }

  // ------------------------------------------------------------ updates: offered on the TV, installed only when you say so
  const U = { info: null, prog: null, later: 0 };
  J.registerOverlay('update', {
    render(o) {
      const u = U.info || {}, p = U.prog;
      const mb = u.size ? Math.round(u.size / 1048576) + ' MB' : '';
      const notes = String(u.notes || '').split('\n').map((l) => l.trim()).filter((l) => /^[-*•]/.test(l)).slice(0, 6).map((l) => '<li>' + esc(l.replace(/^[-*•]\s*/, '').replace(/\*\*/g, '')) + '</li>').join('');
      let body;
      if (p && p.error) body = '<p class="upErr">' + (p.error === 'check' ? 'The download didn\'t match the release on GitHub, so JOYRYX threw it away. Nothing was changed.' : 'The download stopped. Check your internet and try again.') + '</p>' +
        '<div class="btns"><button class="btn primary" id="upGo">' + glyph('a') + 'Try again</button><button class="btn ghost" id="upNo">' + glyph('b') + 'Not now</button></div>';
      else if (p) body = '<div class="upBar"><i style="width:' + (p.pct || 0) + '%"></i></div><p class="upSub">' + (p.ready ? 'Starting the installer… JOYRYX will close and open again by itself.' : 'Downloading ' + (p.pct || 0) + '%' + (p.total ? ' of ' + Math.round(p.total / 1048576) + ' MB' : '')) + '</p>';
      else body = (notes ? '<ul class="upNotes">' + notes + '</ul>' : '') +
        '<div class="btns"><button class="btn primary" id="upGo">' + glyph('a') + 'Update now' + (mb ? ' · ' + mb : '') + '</button><button class="btn ghost" id="upNo">' + glyph('b') + 'Later</button></div>';
      return '<div class="screen dimmed upScreen"><div class="upBox"><span class="label live"><i></i>UPDATE</span><h2>JOYRYX ' + esc(u.version || '') + ' is ready</h2>' +
        '<p class="upSub">You have ' + esc(S.info.version || 'an older version') + '. It downloads from JOYRYX\'s GitHub, gets checked, then installs into the same folder. Your games, settings and saves stay as they are.</p>' + body + '</div></div>';
    },
    after(o, el) { const g = el.querySelector('#upGo'), n = el.querySelector('#upNo'); if (g) g.addEventListener('click', () => this.press('a')); if (n) n.addEventListener('click', () => this.press('b')); },
    press(k) {
      if (U.prog && !U.prog.error) return; // downloading: nothing to press
      if (k === 'a') { U.prog = { pct: 0 }; sfx('ok'); J.renderOverlay(); R.updateInstall(); return; }
      if (k === 'b') { U.later = Date.now(); U.prog = null; sfx('back'); J.closeOv(); }
    },
    hints: () => (U.prog && !U.prog.error ? [] : [['a', U.prog ? 'Try again' : 'Update now'], ['b', 'Later']]),
    cover: true
  });
  if (R.onUpdate) R.onUpdate((u) => {
    U.info = u; U.prog = null;
    if (!u.manual && Date.now() - U.later < 6 * 3600e3) return;
    if (!S.ov && !S.running) J.openOv({ type: 'update' }); else J.toast('JOYRYX ' + u.version + ' is ready · Settings › About › Check for updates', 6000);
  });
  if (R.onUpdateProgress) R.onUpdateProgress((p) => { U.prog = p; if (S.ov && S.ov.type === 'update') J.renderOverlay(); });
  async function checkUpdate() {
    if (!R.updateCheck) return;
    J.toast('Checking for updates…', 2500);
    const r = await R.updateCheck().catch(() => ({ error: 'offline' }));
    if (r && r.version && !r.latest) { J.openOv({ type: 'update' }); return; }
    J.toast(r && r.latest ? 'You have the newest JOYRYX (' + r.version + ')' : r && r.error === 'source' ? 'This copy runs from source: update it with git pull' : r && r.error === 'notinstalled' ? 'Updates work in the installed JOYRYX (from JOYRYX-Setup)' : 'Couldn\'t reach GitHub. Check your internet and try again.', 5000);
  }
  window.JXS = { checkUpdate, heroSelect, stopHero, openDeals, openDeal, playVideo, gallery, raRecap, onConnected };
})();
