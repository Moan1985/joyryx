// JOYRYX Store: every launcher's catalog, browsed inside JOYRYX. Nothing is bought here: "Buy" opens the game in the
// store's own app (or its official page), where the person signs in and pays as usual.
//
// Where the information comes from:
//   Steam   store.steampowered.com (public store data: lists, search, details, trailers, reviews)
//   GOG     catalog.gog.com and api.gog.com (public catalog and details)
//   Epic    store.epicgames.com's catalog (not an official public interface, so it can change) and Epic's free games list
//   Xbox    displaycatalog.mp.microsoft.com and the PC Game Pass list (Microsoft Store data)
//   EA, Ubisoft, Battle.net have no public catalog: their games come from Steam's catalog by publisher and from IGDB,
//           with prices from IsThereAnyDeal / CheapShark, and "Buy" goes to their own store.
//   IGDB    (free Twitch key) fills in any game, from any store, when a store's own page is thin or unreachable.
const fs = require('fs');
const path = require('path');

let O = null, net = null;
let cache = {}, cacheDirty = false, wish = null;
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 JOYRYX';

function init(o) {
  O = o; ({ net } = require('electron'));
  try { cache = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); } catch (e) { cache = {}; }
  try { wish = JSON.parse(fs.readFileSync(wishFile(), 'utf8')); } catch (e) { wish = { items: [] }; }
  setInterval(flush, 60e3).unref();
}
const cacheFile = () => path.join(O.dataDir, 'store-cache.json');
const wishFile = () => path.join(O.dataDir, 'store-wishlist.json');
function flush() { if (!cacheDirty) return; cacheDirty = false; try { fs.writeFileSync(cacheFile(), JSON.stringify(cache)); } catch (e) {} }
function cget(k, age) { const c = cache[k]; return c && Date.now() - c.t < age ? c.v : undefined; }
function cset(k, v) {
  cache[k] = { t: Date.now(), v }; cacheDirty = true;
  const keys = Object.keys(cache);
  if (keys.length > 1500) keys.sort((a, b) => cache[a].t - cache[b].t).slice(0, 300).forEach((x) => delete cache[x]);
  return v;
}
async function cached(k, age, fn) { const hit = cget(k, age); if (hit !== undefined) return hit; const v = await fn(); if (v && !v.error) cset(k, v); return v; }

// Chromium's own network stack (looks like a normal browser to the stores)
async function get(url, opts) {
  opts = opts || {};
  try {
    const r = await net.fetch(url, { method: opts.method || 'GET', headers: Object.assign({ 'User-Agent': UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' }, opts.headers || {}), body: opts.body });
    const text = await r.text();
    let body = null; try { body = JSON.parse(text); } catch (e) { body = null; }
    return { status: r.status, ok: r.ok, body, text };
  } catch (e) { return { status: 0, ok: false, body: null, text: '', error: e.message }; }
}
const enc = encodeURIComponent;
const norm = (t) => String(t || '').toLowerCase().replace(/[™®©]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|edition|standard|game of the year|goty|definitive|complete)\b/g, ' ').replace(/\s+/g, ' ').trim();
const cc = () => { const c = String((O.country && O.country()) || 'US').toUpperCase(); return /^[A-Z]{2}$/.test(c) ? c : 'US'; };
const cents = (n) => Math.round(+n) / 100;
const money = (final, base, cur, free) => ({ final: free ? 0 : final, base: base && base > final ? base : final, cut: base && base > final ? Math.round((1 - final / base) * 100) : 0, cur: cur || 'USD', free: !!free || final === 0 });
const stripHtml = (h) => String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d|div)>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();

// ---------------------------------------------------------------- the stores
const STORES = {
  steam: { t: 'Steam', c: '#5AA9F0' }, epic: { t: 'Epic Games', c: '#D6D9DE' }, gog: { t: 'GOG', c: '#B98CFF' }, xbox: { t: 'Xbox', c: '#3FB950' },
  ea: { t: 'EA', c: '#FF6B6B' }, ubi: { t: 'Ubisoft', c: '#7C9BFF' }, bnet: { t: 'Battle.net', c: '#38C3FF' }
};
// "Buy": the store's own app when it's installed, else its official page (inside JOYRYX's browser)
function buyTargets(store, ids, title) {
  const q = enc(String(title || '').replace(/[™®©]/g, '').trim());
  switch (store) {
    case 'steam': return ids.steam ? { app: 'steam://store/' + ids.steam, web: 'https://store.steampowered.com/app/' + ids.steam + '/' } : null;
    // search: true means JOYRYX doesn't know the exact page; a price site's link (if there is one) is followed first
    case 'epic': return ids.epicSlug ? { app: 'com.epicgames.launcher://store/p/' + ids.epicSlug, web: 'https://store.epicgames.com/en-US/p/' + ids.epicSlug } : { web: 'https://store.epicgames.com/en-US/browse?q=' + q, search: true };
    case 'gog': return ids.gogSlug ? { web: 'https://www.gog.com/en/game/' + ids.gogSlug } : { web: 'https://www.gog.com/en/games?query=' + q, search: true };
    case 'xbox': return ids.ms ? { app: 'ms-windows-store://pdp/?productid=' + ids.ms, web: 'https://www.xbox.com/en-US/games/store/x/' + ids.ms } : { web: 'https://www.xbox.com/en-US/search/results/games?q=' + q, search: true };
    case 'ea': return { web: 'https://www.ea.com/search?q=' + q, search: true };
    case 'ubi': return { web: 'https://store.ubisoft.com/us/search?q=' + q, search: true };
    case 'bnet': return { web: 'https://shop.battle.net/en-us/search?q=' + q, search: true };
  }
  return null;
}
// deal sites name stores their own way
function storeOfShop(name) {
  const k = String(name || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  if (k === 'steam') return 'steam'; if (/^epic/.test(k)) return 'epic'; if (k === 'gog' || k === 'gog.com') return 'gog';
  if (/microsoft|xbox/.test(k)) return 'xbox'; if (/^ea|origin/.test(k)) return 'ea'; if (/ubisoft|uplay/.test(k)) return 'ubi'; if (/battle\.?net|blizzard/.test(k)) return 'bnet';
  return '';
}

// ---------------------------------------------------------------- Steam
const SA = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/';
const steamArt = (id) => ({ cover: SA + id + '/library_600x900_2x.jpg', coverFb: [SA + id + '/library_600x900.jpg', SA + id + '/header.jpg'], wide: SA + id + '/header.jpg', hero: SA + id + '/library_hero.jpg', logo: SA + id + '/logo.png' });
const STA = 'https://shared.akamai.steamstatic.com/store_item_assets/';
async function steamItems(ids) {
  ids = [...new Set(ids.map(String).filter((x) => /^\d+$/.test(x)))];
  const want = ids.filter((id) => cget('gi:' + cc() + ':' + id, 12 * HOUR) === undefined);
  for (let i = 0; i < want.length; i += 50) {
    const chunk = want.slice(i, i + 50);
    const input = { ids: chunk.map((appid) => ({ appid: +appid })), context: { language: 'english', country_code: cc() }, data_request: { include_assets: true } };
    const r = await get('https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=' + enc(JSON.stringify(input)));
    const list = r.body && r.body.response && r.body.response.store_items; if (!list) continue;
    for (const it of list) {
      const id = String(it.appid || it.id); if (!id) continue;
      const A = it.assets || {}, f = A.asset_url_format || '', u = (file) => (file && f ? STA + f.replace('${FILENAME}', file) : '');
      const b = it.best_purchase_option || {};
      const fin = b.final_price_in_cents != null ? +b.final_price_in_cents / 100 : null, base = b.original_price_in_cents != null ? +b.original_price_in_cents / 100 : fin;
      cset('gi:' + cc() + ':' + id, { name: it.name || '', cover: u(A.library_capsule_2x) || u(A.library_capsule), coverSmall: u(A.library_capsule), hero: u(A.library_hero_2x) || u(A.library_hero), wide: u(A.header_2x) || u(A.header) || u(A.main_capsule), capsule: u(A.main_capsule), small: u(A.small_capsule), bg: u(A.raw_page_background) || u(A.page_background),
        price: fin != null ? money(fin, base, (b.formatted_final_price || '').includes('€') ? 'EUR' : 'USD', fin === 0) : (it.is_free ? money(0, 0, 'USD', true) : null) });
    }
  }
  const out = {}; for (const id of ids) { const x = cget('gi:' + cc() + ':' + id, 7 * DAY); if (x) out[id] = x; } return out;
}
// put Steam's real art on Steam items (and Steam-sold items from other tabs); the guessed paths stay as backups
async function steamArtOn(items) {
  const ids = items.map((x) => (x.store === 'steam' ? x.id : x.steamId)).filter(Boolean);
  if (!ids.length) return items;
  const info = await steamItems(ids).catch(() => ({}));
  for (const x of items) {
    const g = info[x.store === 'steam' ? x.id : x.steamId]; if (!g) continue;
    const old = [x.cover].concat(x.coverFb || []);
    if (g.cover) { x.cover = g.cover; x.coverFb = [g.coverSmall].concat(old).filter((u, i, a) => u && a.indexOf(u) === i && u !== g.cover); }
    if (g.hero) x.hero = g.hero; if (g.wide) x.wide = g.wide;
  }
  return items;
}
function steamItem(id, title, price, extra) {
  return Object.assign({ ref: 'steam:' + id, store: 'steam', id: String(id), title, ...steamArt(id), price: price || null }, extra || {});
}
const STEAM_LISTS = {
  top: { t: 'Top sellers', q: 'filter=topsellers' }, sale: { t: 'On sale', q: 'specials=1' }, new: { t: 'New and trending', q: 'filter=popularnew' },
  soon: { t: 'Coming soon', q: 'filter=popularcomingsoon' }, free: { t: 'Free to play', q: 'genre=Free%20to%20Play' }, deck: { t: 'Great on a controller', q: 'category2=28&filter=topsellers' },
  action: { t: 'Action', q: 'tags=19&filter=topsellers' }, rpg: { t: 'RPG', q: 'tags=122&filter=topsellers' }, adventure: { t: 'Adventure', q: 'tags=21&filter=topsellers' },
  strategy: { t: 'Strategy', q: 'tags=9&filter=topsellers' }, sim: { t: 'Simulation', q: 'tags=599&filter=topsellers' }, sports: { t: 'Sports and racing', q: 'tags=701&filter=topsellers' },
  indie: { t: 'Indie', q: 'tags=492&filter=topsellers' }, coop: { t: 'Co-op', q: 'category2=9&filter=topsellers' }, horror: { t: 'Horror', q: 'tags=1667&filter=topsellers' },
  ea: { t: 'EA games', q: 'publisher=Electronic%20Arts&filter=topsellers' }, ubi: { t: 'Ubisoft games', q: 'publisher=Ubisoft&filter=topsellers' },
  bnet: { t: 'Activision games', q: 'publisher=Activision&filter=topsellers' }
};
async function steamPrices(ids) {
  const want = ids.filter((id) => cget('sp:' + cc() + ':' + id, 6 * HOUR) === undefined);
  for (let i = 0; i < want.length; i += 40) {
    const chunk = want.slice(i, i + 40);
    const r = await get('https://store.steampowered.com/api/appdetails?filters=price_overview&cc=' + cc() + '&appids=' + chunk.join(','));
    if (!r.body) continue;
    for (const id of chunk) {
      const x = r.body[id]; let v = null;
      if (x && x.success) { const p = x.data && x.data.price_overview; v = p ? money(cents(p.final), cents(p.initial), p.currency) : money(0, 0, 'USD', true); }
      cset('sp:' + cc() + ':' + id, v);
    }
  }
  const out = {}; for (const id of ids) out[id] = cget('sp:' + cc() + ':' + id, 7 * DAY) || null; return out;
}
async function steamList(list, page) {
  const L = STEAM_LISTS[list]; if (!L) return { error: 'nolist' };
  return cached('sl:' + cc() + ':' + list + ':' + page, 2 * HOUR, async () => {
    const r = await get('https://store.steampowered.com/search/results/?query&start=' + page * 50 + '&count=50&json=1&cc=' + cc() + '&category1=998&' + L.q);
    if (!r.body || !Array.isArray(r.body.items)) return { error: r.status === 0 ? 'offline' : 'error' };
    const seen = new Set(), rows = [];
    for (const it of r.body.items) { const m = String(it.logo || '').match(/\/apps\/(\d+)\//); if (m && !seen.has(m[1])) { seen.add(m[1]); rows.push([m[1], it.name]); } }
    const prices = await steamPrices(rows.map((x) => x[0]));
    return { items: await steamArtOn(rows.map(([id, t]) => steamItem(id, t, prices[id]))), more: r.body.items.length >= 45 };
  });
}
async function steamFeatured() {
  return cached('sf:' + cc(), HOUR, async () => {
    const r = await get('https://store.steampowered.com/api/featuredcategories?cc=' + cc() + '&l=english');
    if (!r.body) return { error: 'offline' };
    const conv = (x) => steamItem(x.id, x.name, money(cents(x.final_price), cents(x.original_price), x.currency, !x.final_price && !x.original_price), { wideBig: x.large_capsule_image });
    const pick = (k) => ((r.body[k] && r.body[k].items) || []).filter((x) => x.type === 0 && x.id).map(conv);
    const out = { top: pick('top_sellers'), sale: pick('specials'), new: pick('new_releases'), soon: pick('coming_soon') };
    await steamArtOn([].concat(out.top, out.sale, out.new, out.soon));
    return out;
  });
}
async function steamSearch(q) {
  return cached('ss:' + cc() + ':' + norm(q), 6 * HOUR, async () => {
    const r = await get('https://store.steampowered.com/api/storesearch/?term=' + enc(q) + '&cc=' + cc() + '&l=english');
    if (!r.body) return { error: 'offline' };
    return { items: await steamArtOn((r.body.items || []).filter((x) => x.type === 'app').map((x) => steamItem(x.id, x.name, x.price ? money(cents(x.price.final), cents(x.price.initial), x.price.currency) : money(0, 0, 'USD', true)))) };
  });
}
async function steamDetail(id) {
  return cached('sd:' + cc() + ':' + id, 12 * HOUR, async () => {
    const r = await get('https://store.steampowered.com/api/appdetails?appids=' + id + '&cc=' + cc() + '&l=english');
    const d = r.body && r.body[id] && r.body[id].success ? r.body[id].data : null;
    if (!d) return { error: r.status === 0 ? 'offline' : 'notfound' };
    const rv = await get('https://store.steampowered.com/appreviews/' + id + '?json=1&language=all&purchase_type=all&num_per_page=0');
    const qs = rv.body && rv.body.query_summary;
    const p = d.price_overview, art = steamArt(id), gi = (await steamItems([id]).catch(() => ({})))[id] || {};
    if (gi.cover) { art.coverFb = [gi.coverSmall, art.cover].concat(art.coverFb); art.cover = gi.cover; }
    if (gi.hero) art.hero = gi.hero;
    const req = (h) => stripHtml(h).split('\n').map((l) => l.replace(/^[•\s]+/, '').trim()).filter((l) => l && !/^(minimum|recommended):?$/i.test(l));
    return {
      ref: 'steam:' + id, store: 'steam', title: d.name, ids: { steam: String(id) },
      cover: art.cover, coverFb: art.coverFb, hero: art.hero, heroFb: [gi.bg, d.background_raw || d.background, d.header_image].filter(Boolean), logo: art.logo, wide: d.header_image,
      about: stripHtml(d.short_description), description: stripHtml(d.about_the_game || d.detailed_description).slice(0, 6000),
      shots: (d.screenshots || []).map((s) => ({ thumb: s.path_thumbnail, full: s.path_full })),
      videos: (d.movies || []).map((m) => ({ name: m.name, thumb: m.thumbnail, hls: m.hls_h264 || '', mp4: (m.mp4 && (m.mp4.max || m.mp4['480'])) || '', webm: (m.webm && (m.webm.max || m.webm['480'])) || '' })).filter((m) => m.hls || m.mp4 || m.webm),
      genres: (d.genres || []).map((g) => g.description), features: (d.categories || []).map((c) => c.description).slice(0, 10),
      developer: (d.developers || []).join(', '), publisher: (d.publishers || []).join(', '), released: (d.release_date && d.release_date.date) || '', soon: !!(d.release_date && d.release_date.coming_soon),
      controller: d.controller_support || '', age: d.required_age ? +d.required_age : 0,
      rating: qs && qs.total_reviews ? { label: qs.review_score_desc, pct: Math.round(qs.total_positive / qs.total_reviews * 100), count: qs.total_reviews, source: 'Steam reviews' } : null,
      metacritic: d.metacritic ? d.metacritic.score : null,
      price: p ? money(cents(p.final), cents(p.initial), p.currency) : (d.is_free ? money(0, 0, 'USD', true) : null),
      requirements: { min: req(d.pc_requirements && d.pc_requirements.minimum), rec: req(d.pc_requirements && d.pc_requirements.recommended) }
    };
  });
}

// ---------------------------------------------------------------- GOG
const gogImg = (u, f) => String(u || '').replace('{formatter}', f || 'product_card_v2_mobile_slider_639').replace(/^\/\//, 'https://');
function gogItem(p) {
  const pr = p.price || {};
  const fin = pr.finalMoney ? +pr.finalMoney.amount : null, base = pr.baseMoney ? +pr.baseMoney.amount : fin;
  return { ref: 'gog:' + p.id, store: 'gog', id: String(p.id), title: p.title, slug: p.slug, cover: p.coverVertical, coverFb: [p.coverHorizontal], wide: p.coverHorizontal, hero: p.galaxyBackgroundImage || p.coverHorizontal, logo: p.logo || '',
    price: fin != null ? money(fin, base, (pr.finalMoney && pr.finalMoney.currency) || 'USD', fin === 0) : null };
}
const GOG_LISTS = { trend: { t: 'Trending on GOG', q: 'order=desc:trending' }, sale: { t: 'On sale at GOG', q: 'order=desc:trending&discounted=eq:true' }, best: { t: 'GOG bestsellers', q: 'order=desc:bestselling' },
  new: { t: 'New on GOG', q: 'order=desc:releaseDate' }, classic: { t: 'Classics, DRM-free', q: 'order=desc:bestselling&releaseDateRange=1980,2005' }, free: { t: 'Free on GOG', q: 'order=desc:trending&price=between:0,0' } };
async function gogList(list, page, query) {
  const L = query ? { q: 'query=like:' + enc(query) + '&order=desc:score' } : GOG_LISTS[list]; if (!L) return { error: 'nolist' };
  return cached('gl:' + cc() + ':' + (query ? 'q:' + norm(query) : list) + ':' + page, 2 * HOUR, async () => {
    const r = await get('https://catalog.gog.com/v1/catalog?limit=48&page=' + (page + 1) + '&productType=in:game,pack&countryCode=' + cc() + '&currencyCode=USD&locale=en-US&' + L.q);
    if (!r.body || !Array.isArray(r.body.products)) return { error: r.status === 0 ? 'offline' : 'error' };
    return { items: r.body.products.map(gogItem), more: page + 1 < (r.body.pages || 1) };
  });
}
async function gogDetail(id) {
  return cached('gd:' + cc() + ':' + id, 12 * HOUR, async () => {
    const r = await get('https://api.gog.com/v2/games/' + enc(id) + '?locale=en-US');
    const d = r.body; if (!d || !d._embedded) return { error: r.status === 0 ? 'offline' : 'notfound' };
    const E = d._embedded, L = d._links || {};
    const title = E.product && E.product.title;
    // the catalog has the price and the shop slug
    const c = await get('https://catalog.gog.com/v1/catalog?limit=5&productType=in:game,pack&countryCode=' + cc() + '&currencyCode=USD&locale=en-US&query=like:' + enc(title || ''));
    const cat = c.body && (c.body.products || []).find((p) => String(p.id) === String(id));
    const it = cat ? gogItem(cat) : {};
    const sys = (E.supportedOperatingSystems || []).find((s) => s.operatingSystem && s.operatingSystem.name === 'windows') || (E.supportedOperatingSystems || [])[0];
    const reqOf = (type) => { const x = sys && (sys.systemRequirements || []).find((q) => q.type === type); return x ? (x.requirements || []).map((q) => q.name + ' ' + q.description) : []; };
    return {
      ref: 'gog:' + id, store: 'gog', title, ids: { gog: String(id), gogSlug: cat ? cat.slug : '' },
      cover: it.cover || (L.boxArtImage && L.boxArtImage.href), coverFb: [it.wide], hero: (L.galaxyBackgroundImage && L.galaxyBackgroundImage.href) || (L.backgroundImage && L.backgroundImage.href) || it.hero, logo: (L.logo && L.logo.href) || it.logo, wide: it.wide,
      about: stripHtml(d.overview || '').slice(0, 400), description: stripHtml(String(d.description || '').replace(/<video[\s\S]*?<\/video>/gi, '')).slice(0, 6000),
      shots: (E.screenshots || []).map((s) => ({ thumb: gogImg(s._links.self.href, 'product_card_v2_mobile_slider_639'), full: gogImg(s._links.self.href, '1600') })),
      videos: (E.videos || []).filter((v) => v.provider === 'youtube').map((v) => ({ name: 'Trailer', thumb: 'https://img.youtube.com/vi/' + v.videoId + '/hqdefault.jpg', youtube: v.videoId })),
      genres: (E.tags || []).filter((t) => t.level === 1).map((t) => t.name).slice(0, 4), features: (E.features || []).map((f) => f.name),
      developer: (E.developers || []).map((x) => x.name).join(', '), publisher: (E.publisher && E.publisher.name) || '', released: (E.product && E.product.globalReleaseDate) ? new Date(E.product.globalReleaseDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '',
      age: (E.esrbRating && E.esrbRating.ageRating) || 0, price: it.price || null, drmFree: true,
      requirements: { min: reqOf('minimum'), rec: reqOf('recommended') }
    };
  });
}

// ---------------------------------------------------------------- Epic
// Epic's catalog (the same data the Epic store page uses). It isn't an official public interface, so if Epic refuses
// or changes it, Epic's rows say so and "Buy" still opens Epic itself.
async function epicGraph(query, variables) {
  const url = 'https://store.epicgames.com/graphql?operationName=searchStoreQuery&variables=' + enc(JSON.stringify(variables)) + '&query=' + enc(query);
  const r = await get(url, { headers: { Accept: 'application/json', Referer: 'https://store.epicgames.com/' } });
  return r.body && r.body.data ? r.body.data : null;
}
const EPIC_Q = 'query searchStoreQuery($category: String, $count: Int, $country: String!, $keywords: String, $locale: String, $sortBy: String, $sortDir: String, $start: Int, $onSale: Boolean, $freeGame: Boolean) { Catalog { searchStore(category: $category, count: $count, country: $country, keywords: $keywords, locale: $locale, sortBy: $sortBy, sortDir: $sortDir, start: $start, onSale: $onSale, freeGame: $freeGame) { elements { title id namespace description productSlug urlSlug offerType releaseDate effectiveDate keyImages { type url } seller { name } developerDisplayName publisherDisplayName categories { path } tags { name groupName } catalogNs { mappings(pageType: "productHome") { pageSlug } } offerMappings { pageSlug } price(country: $country) { totalPrice { discountPrice originalPrice currencyCode } } } paging { count total } } } }';
const epicSlug = (e) => (e.catalogNs && e.catalogNs.mappings && e.catalogNs.mappings[0] && e.catalogNs.mappings[0].pageSlug) || (e.offerMappings && e.offerMappings[0] && e.offerMappings[0].pageSlug) || (e.productSlug && e.productSlug.replace(/\/home$/, '')) || '';
function epicItem(e) {
  const img = (t) => ((e.keyImages || []).find((k) => k.type === t) || {}).url || '';
  const p = e.price && e.price.totalPrice, div = p ? Math.pow(10, 2) : 100;
  return { ref: 'epic:' + e.namespace + ':' + e.id, store: 'epic', id: e.id, ns: e.namespace, slug: epicSlug(e), title: e.title,
    cover: img('OfferImageTall') || img('DieselStoreFrontTall') || img('Thumbnail'), coverFb: [img('OfferImageWide'), img('DieselStoreFrontWide')], wide: img('OfferImageWide') || img('DieselStoreFrontWide'), hero: img('OfferImageWide') || img('DieselStoreFrontWide'), logo: img('ProductLogo'),
    price: p ? money(p.discountPrice / div, p.originalPrice / div, p.currencyCode, p.discountPrice === 0) : null, _raw: e };
}
const EPIC_LISTS = { new: { t: 'New on Epic', v: { sortBy: 'releaseDate', sortDir: 'DESC' } }, sale: { t: 'On sale at Epic', v: { sortBy: 'releaseDate', sortDir: 'DESC', onSale: true } },
  top: { t: 'Popular on Epic', v: { sortBy: 'currentPrice', sortDir: 'DESC' } }, free: { t: 'Free to play on Epic', v: { sortBy: 'releaseDate', sortDir: 'DESC', freeGame: true } }, az: { t: 'Every Epic game, A to Z', v: { sortBy: 'title', sortDir: 'ASC' } } };
async function epicList(list, page, keywords) {
  const L = keywords ? { v: { keywords } } : EPIC_LISTS[list]; if (!L) return { error: 'nolist' };
  return cached('el:' + cc() + ':' + (keywords ? 'q:' + norm(keywords) : list) + ':' + page, 2 * HOUR, async () => {
    const d = await epicGraph(EPIC_Q, Object.assign({ category: 'games/edition/base', count: 40, start: page * 40, country: cc(), locale: 'en-US' }, L.v));
    const s = d && d.Catalog && d.Catalog.searchStore;
    if (!s) return { error: 'epic' };
    const items = s.elements.filter((e) => e.title && !/^mock/i.test(e.title)).map(epicItem).map((x) => { delete x._raw; return x; });
    return { items, more: (page + 1) * 40 < ((s.paging && s.paging.total) || 0) };
  });
}
// The free games of the week: Epic's own public list
async function epicFree() {
  return cached('ef:' + cc(), HOUR, async () => {
    const r = await get('https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=' + cc() + '&allowCountries=' + cc());
    const els = r.body && r.body.data && r.body.data.Catalog && r.body.data.Catalog.searchStore && r.body.data.Catalog.searchStore.elements;
    if (!els) return { error: 'offline' };
    const now = Date.now(), items = [];
    for (const e of els) {
      const promo = (e.promotions && ((e.promotions.promotionalOffers || [])[0] || (e.promotions.upcomingPromotionalOffers || [])[0])) || null;
      const off = promo && promo.promotionalOffers && promo.promotionalOffers[0];
      if (!off || !off.discountSetting || off.discountSetting.discountPercentage !== 0) continue;
      const start = Date.parse(off.startDate), end = Date.parse(off.endDate), live = start <= now && now < end;
      const it = epicItem(e); delete it._raw;
      it.price = money(0, it.price ? it.price.base : 0, it.price ? it.price.cur : 'USD', true);
      it.badge = live ? 'FREE NOW' : 'FREE ' + new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      it.until = live ? end : start; it.live = live;
      items.push(it);
    }
    return { items: items.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0)) };
  });
}
async function epicDetail(ns, id, title) {
  return cached('ed:' + cc() + ':' + id, 12 * HOUR, async () => {
    const d = await epicGraph(EPIC_Q, { category: 'games/edition/base', count: 10, start: 0, country: cc(), locale: 'en-US', keywords: title || '' });
    const els = (d && d.Catalog && d.Catalog.searchStore && d.Catalog.searchStore.elements) || [];
    const e = els.find((x) => x.id === id) || els.find((x) => norm(x.title) === norm(title)) || null;
    if (!e) return { error: d ? 'notfound' : 'epic' };
    const it = epicItem(e);
    const gallery = (e.keyImages || []).filter((k) => /featuredMedia|GalleryImage|Screenshot/i.test(k.type)).map((k) => ({ thumb: k.url + (k.url.includes('?') ? '' : '?h=480&quality=medium&resize=1'), full: k.url }));
    return { ref: 'epic:' + e.namespace + ':' + e.id, store: 'epic', title: e.title, ids: { epic: e.id, epicNs: e.namespace, epicSlug: it.slug },
      cover: it.cover, coverFb: it.coverFb, hero: it.hero, logo: it.logo, wide: it.wide, about: stripHtml(e.description || '').slice(0, 500), description: '',
      shots: gallery, videos: [], genres: (e.tags || []).filter((t) => t.groupName === 'genre').map((t) => t.name).slice(0, 4), features: (e.tags || []).filter((t) => t.groupName === 'feature').map((t) => t.name).slice(0, 8),
      developer: e.developerDisplayName || '', publisher: e.publisherDisplayName || (e.seller && e.seller.name) || '', released: e.releaseDate ? new Date(e.releaseDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '',
      price: it.price, requirements: { min: [], rec: [] } };
  });
}

// ---------------------------------------------------------------- Xbox / Microsoft Store
const msImg = (u) => (u ? (u.startsWith('//') ? 'https:' + u : u) : '');
function msItem(p) {
  const L = (p.LocalizedProperties || [])[0] || {}, imgs = L.Images || [];
  const pick = (...purposes) => { for (const k of purposes) { const i = imgs.find((x) => x.ImagePurpose === k); if (i) return msImg(i.Uri); } return ''; };
  let price = null;
  for (const s of p.DisplaySkuAvailabilities || []) for (const a of s.Availabilities || []) { const pr = a.OrderManagementData && a.OrderManagementData.Price; if (pr && (a.Actions || []).includes('Purchase')) { price = money(pr.ListPrice, pr.MSRP, pr.CurrencyCode, pr.ListPrice === 0); break; } }
  return { ref: 'xbox:' + p.ProductId, store: 'xbox', id: p.ProductId, title: L.ProductTitle, cover: pick('Poster', 'BoxArt', 'BrandedKeyArt'), coverFb: [pick('BoxArt')], wide: pick('TitledHeroArt', 'SuperHeroArt', 'BoxArt'), hero: pick('SuperHeroArt', 'TitledHeroArt'), logo: pick('Logo'), price,
    _p: p };
}
async function msProducts(ids) {
  const out = [], want = ids.filter((id) => cget('mp:' + cc() + ':' + id, 12 * HOUR) === undefined);
  for (let i = 0; i < want.length; i += 20) {
    const chunk = want.slice(i, i + 20);
    const r = await get('https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=' + chunk.join(',') + '&market=' + cc() + '&languages=en-us');
    for (const p of (r.body && r.body.Products) || []) cset('mp:' + cc() + ':' + p.ProductId, p);
  }
  for (const id of ids) { const p = cget('mp:' + cc() + ':' + id, 7 * DAY); if (p) out.push(p); }
  return out;
}
// Microsoft's lists: PC Game Pass, and the store's own top lists
const MS_LISTS = { gamepass: { t: 'PC Game Pass', sigl: 'fdd9e2a7-0fee-49f6-ad69-4354098401ff' }, top: { t: 'Top paid on Xbox', reco: 'TopPaid' }, free: { t: 'Free on Xbox', reco: 'TopFree' }, new: { t: 'New on Xbox', reco: 'New' } };
async function msIds(list) {
  const L = MS_LISTS[list]; if (!L) return [];
  return cached('mi:' + cc() + ':' + list, 6 * HOUR, async () => {
    if (L.sigl) {
      const r = await get('https://catalog.gamepass.com/sigls/v2?id=' + L.sigl + '&language=en-us&market=' + cc());
      return Array.isArray(r.body) ? r.body.filter((x) => x.id).map((x) => x.id) : { error: 'offline' };
    }
    const r = await get('https://reco-public.rec.mp.microsoft.com/channels/Reco/V8.0/Lists/Computed/' + L.reco + '?Market=' + cc() + '&Language=en&ItemTypes=Game&deviceFamily=Windows.Desktop&count=200&skipitems=0');
    return r.body && Array.isArray(r.body.Items) ? r.body.Items.map((x) => x.Id) : { error: 'offline' };
  });
}
async function msList(list, page) {
  const ids = await msIds(list); if (!Array.isArray(ids)) return ids;
  const slice = ids.slice(page * 40, page * 40 + 40);
  const items = (await msProducts(slice)).map(msItem).map((x) => { delete x._p; if (list === 'gamepass') x.badge = 'GAME PASS'; return x; }).filter((x) => x.title);
  return { items, more: ids.length > (page + 1) * 40 };
}
async function msSearch(q) {
  return cached('ms:' + cc() + ':' + norm(q), 6 * HOUR, async () => {
    const r = await get('https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/autosuggest?market=' + cc() + '&languages=en-us&query=' + enc(q) + '&mediaType=games&productFamilyNames=Games');
    const ids = []; for (const f of (r.body && r.body.Results) || []) for (const p of f.Products || []) if (p.ProductId) ids.push(p.ProductId);
    const items = (await msProducts(ids.slice(0, 12))).map(msItem).map((x) => { delete x._p; return x; }).filter((x) => x.title);
    return { items };
  });
}
async function msDetail(id) {
  const [p] = await msProducts([id]); if (!p) return { error: 'notfound' };
  const it = msItem(p), L = (p.LocalizedProperties || [])[0] || {}, M = (p.MarketProperties || [])[0] || {};
  const gp = await msIds('gamepass');
  const u = (M.UsageData || []).find((x) => x.AggregateTimeSpan === 'AllTime');
  return { ref: 'xbox:' + id, store: 'xbox', title: L.ProductTitle, ids: { ms: id }, cover: it.cover, coverFb: it.coverFb, hero: it.hero, logo: it.logo, wide: it.wide,
    about: L.ShortDescription || '', description: String(L.ProductDescription || '').slice(0, 6000),
    shots: (L.Images || []).filter((i) => i.ImagePurpose === 'Screenshot').slice(0, 14).map((i) => ({ thumb: msImg(i.Uri) + '?w=640', full: msImg(i.Uri) + '?w=1920' })),
    videos: (L.Videos || []).map((v) => ({ name: v.Caption || 'Trailer', thumb: v.PreviewImage ? msImg(v.PreviewImage.Uri) : '', hls: v.HLS || '', mp4: /\.mp4/i.test(v.Uri || '') ? v.Uri : '' })).filter((v) => v.hls || v.mp4),
    genres: (p.Properties && p.Properties.Categories) || (p.Properties && p.Properties.Category ? [p.Properties.Category] : []), features: [],
    developer: L.DeveloperName || '', publisher: L.PublisherName || '', released: M.OriginalReleaseDate ? new Date(M.OriginalReleaseDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '',
    rating: u && u.RatingCount ? { label: u.AverageRating.toFixed(1) + ' out of 5', pct: Math.round(u.AverageRating / 5 * 100), count: u.RatingCount, source: 'Microsoft Store ratings' } : null,
    price: it.price, gamepass: Array.isArray(gp) && gp.includes(id), requirements: { min: [], rec: [] } };
}

// ---------------------------------------------------------------- Battle.net (no public catalog: Blizzard's own games)
const BNET = [['Diablo IV', 2344520], ['Overwatch', 2357570], ['Call of Duty', 2933620], ['World of Warcraft', 0], ['Diablo II: Resurrected', 0], ['StarCraft II', 0], ['Hearthstone', 0],
  ['Warcraft III: Reforged', 0], ['Diablo III', 0], ['Call of Duty: Modern Warfare III', 2519060], ['Crash Bandicoot 4: It\'s About Time', 1378990], ['Tony Hawk\'s Pro Skater 1 + 2', 2395210], ['StarCraft: Remastered', 0], ['Warcraft Rumble', 0]];
async function bnetList() {
  const ids = BNET.filter((x) => x[1]).map((x) => String(x[1])), prices = await steamPrices(ids);
  const items = BNET.map(([t, sid]) => (sid ? Object.assign(steamItem(sid, t, prices[sid]), { ref: 'bnet:' + enc(t), store: 'bnet', steamId: String(sid) }) : { ref: 'bnet:' + enc(t), store: 'bnet', id: t, title: t, cover: '', wide: '', price: null, needArt: true }));
  await steamArtOn(items);
  return { items };
}

// ---------------------------------------------------------------- IGDB: any game, any store
async function igdbFill(title, steam) {
  if (!O.integrations || !O.integrations.igdbGame) return null;
  try { const g = await O.integrations.igdbGame({ title, steam }); return g && !g.error ? g : null; } catch (e) { return null; }
}

// ---------------------------------------------------------------- art when a store has none
async function sgdb(url) {
  const key = O.sgdbKey && O.sgdbKey(); if (!key) return null;
  const r = await get('https://www.steamgriddb.com/api/v2/' + url, { headers: { Authorization: 'Bearer ' + key } });
  return r.body && r.body.success ? r.body.data : null;
}
const best = (list) => (list || []).filter((x) => /\.(png|jpe?g|webp)$/i.test(x.url)).sort((a, b) => ((b.upvotes || 0) - (b.downvotes || 0)) - ((a.upvotes || 0) - (a.downvotes || 0)))[0];
async function art(q) {
  q = q || {}; const title = String(q.title || '').slice(0, 120), steamId = String(q.steamId || '').replace(/\D/g, '');
  const k = 'art:' + (q.ref || title);
  return cached(k, 7 * DAY, async () => {
    // 1. Steam's own art (for anything Steam sells)
    if (steamId) { const g = (await steamItems([steamId]).catch(() => ({})))[steamId]; if (g && g.cover) return { cover: g.cover, hero: g.hero || '', wide: g.wide || '', from: 'steam' }; }
    // 2. SteamGridDB: community art for any game (needs the free key JOYRYX already uses)
    try {
      let gid = null;
      if (steamId) { const g = await sgdb('games/steam/' + steamId); gid = g && g.id; }
      if (!gid && title) { const s = await sgdb('search/autocomplete/' + enc(title)); const want = norm(title); gid = s && s.length ? (s.find((x) => norm(x.name) === want) || s[0]).id : null; }
      if (gid) {
        const grid = best(await sgdb('grids/game/' + gid + '?dimensions=600x900,342x482,660x930&types=static&nsfw=false'));
        if (grid) { const hero = best(await sgdb('heroes/game/' + gid + '?types=static&nsfw=false')); return { cover: grid.url, hero: hero ? hero.url : '', from: 'steamgriddb' }; }
      }
    } catch (e) {}
    // 3. IGDB's cover and artwork (free Twitch key)
    const ig = await igdbFill(title, steamId);
    if (ig && ig.cover) return { cover: ig.cover.replace('t_cover_big', 't_cover_big_2x'), hero: ig.art || (ig.shots && ig.shots[0] && ig.shots[0].full) || '', from: 'igdb' };
    // 4. a cover JOYRYX makes from the title and the store's colours
    try {
      const sc = require('./scraper');
      const st = STORES[q.store] || { t: 'PC', c: '#FF6542' };
      return { cover: 'data:image/svg+xml;base64,' + Buffer.from(sc.coverSvg({ title, file: title, system: q.store || 'pc' }, { t: st.t, c: st.c })).toString('base64'), hero: '', from: 'made' };
    } catch (e) { return { error: 'none' }; }
  });
}
// deals when CheapShark is busy: Steam's own sale list, and Steam's prices for the Steam wishlist
async function steamSale(set) {
  const pages = await Promise.all([steamList('sale', 0), steamList('sale', 1)]);
  const seen = new Set();
  let items = [].concat(...pages.map((p) => (p && p.items) || [])).filter((x) => x.price && x.price.cut > 0 && !seen.has(x.id) && seen.add(x.id));
  if (set === 'cheap') items = items.filter((x) => x.price.final <= 5);
  if (set === 'big') items.sort((a, b) => b.price.cut - a.price.cut);
  if (set === 'aaa') items = items.filter((x) => x.price.base >= 39.99);
  return { items: items.slice(0, 40).map((x) => ({ title: x.title, price: x.price.final, normal: x.price.base, cut: x.price.cut, store: 'Steam', storeIcon: '', steam: x.id, art: x.wide, thumb: x.cover, url: 'https://store.steampowered.com/app/' + x.id + '/' })), currency: (items[0] && items[0].price.cur) || 'USD', source: 'Steam' };
}

// ---------------------------------------------------------------- public: home, lists, search
const HOME = {
  all: [['steam', 'top'], ['epicfree'], ['steam', 'sale'], ['xbox', 'gamepass'], ['steam', 'new'], ['gog', 'trend'], ['epic', 'new'], ['steam', 'free'], ['gog', 'sale'], ['steam', 'soon'], ['steam', 'deck'], ['steam', 'rpg'], ['steam', 'coop']],
  steam: [['steam', 'top'], ['steam', 'sale'], ['steam', 'new'], ['steam', 'soon'], ['steam', 'free'], ['steam', 'deck'], ['steam', 'action'], ['steam', 'rpg'], ['steam', 'adventure'], ['steam', 'strategy'], ['steam', 'sim'], ['steam', 'sports'], ['steam', 'indie'], ['steam', 'coop'], ['steam', 'horror']],
  epic: [['epicfree'], ['epic', 'new'], ['epic', 'sale'], ['epic', 'top'], ['epic', 'free'], ['epic', 'az']],
  gog: [['gog', 'trend'], ['gog', 'sale'], ['gog', 'best'], ['gog', 'new'], ['gog', 'classic'], ['gog', 'free']],
  xbox: [['xbox', 'gamepass'], ['xbox', 'top'], ['xbox', 'new'], ['xbox', 'free']],
  ea: [['steam', 'ea']], ubi: [['steam', 'ubi']], bnet: [['bnet', 'all'], ['steam', 'bnet']]
};
const rowTitle = (src, list) => (src === 'epicfree' ? 'Free on Epic this week' : src === 'steam' ? (STEAM_LISTS[list] || {}).t : src === 'gog' ? (GOG_LISTS[list] || {}).t : src === 'epic' ? (EPIC_LISTS[list] || {}).t : src === 'xbox' ? (MS_LISTS[list] || {}).t : src === 'bnet' ? 'Blizzard games' : list);
async function list(src, listId, page) {
  page = Math.max(0, +page || 0);
  try {
    if (src === 'steam') {
      if (page === 0 && ['top', 'sale', 'new', 'soon'].includes(listId)) {
        const f = await steamFeatured(); const fast = f && f[listId];
        const full = await steamList(listId, 0).catch(() => null);
        if (full && full.items && full.items.length) return full;
        if (fast && fast.length) return { items: fast, more: true };
      }
      return await steamList(listId, page);
    }
    if (src === 'gog') return await gogList(listId, page);
    if (src === 'epic') return await epicList(listId, page);
    if (src === 'epicfree') return page ? { items: [] } : await epicFree();
    if (src === 'xbox') return await msList(listId, page);
    if (src === 'bnet') return page ? { items: [] } : await bnetList();
  } catch (e) { return { error: 'offline' }; }
  return { error: 'nolist' };
}
async function home(store) {
  const rows = HOME[store] || HOME.all;
  return { store, rows: rows.map(([src, l]) => ({ src, list: l || '', t: rowTitle(src, l) + (store === 'ea' && src === 'steam' ? ' (also on the EA app)' : store === 'ubi' && src === 'steam' ? ' (also on Ubisoft Connect)' : '') })) };
}
// Search every store at once; the same game from several stores shows once, with all its stores
async function search(q, store) {
  q = String(q || '').trim().slice(0, 80); if (!q) return { items: [] };
  const want = store && store !== 'all' ? [store] : ['steam', 'epic', 'gog', 'xbox'];
  const jobs = want.map((s) => (s === 'steam' || s === 'ea' || s === 'ubi' || s === 'bnet' ? steamSearch(q) : s === 'gog' ? gogList('', 0, q) : s === 'epic' ? epicList('', 0, q) : s === 'xbox' ? msSearch(q) : Promise.resolve({ items: [] })).catch(() => ({ items: [] })));
  const res = await Promise.all(jobs);
  return { items: merge(res.flatMap((r) => (r && r.items) || [])).slice(0, 60) };
}
function merge(items) {
  const by = new Map(), out = [];
  for (const it of items) {
    const k = norm(it.title); if (!k) continue;
    const prev = by.get(k);
    if (prev) { if (!prev.also.includes(it.store)) prev.also.push(it.store); continue; }
    const x = Object.assign({}, it, { also: [it.store] }); by.set(k, x); out.push(x);
  }
  return out;
}

// ---------------------------------------------------------------- one game's page
async function detail(ref, hint) {
  hint = hint || {};
  const [store, a, b] = String(ref || '').split(':');
  let d = null;
  try {
    if (store === 'steam') d = await steamDetail(a);
    else if (store === 'gog') d = await gogDetail(a);
    else if (store === 'epic') d = await epicDetail(a, b, hint.title);
    else if (store === 'xbox') d = await msDetail(a);
    else if (store === 'bnet' && hint.steamId) { d = await steamDetail(hint.steamId); if (d && !d.error) d = Object.assign({}, d, { ref, store: 'bnet' }); }
  } catch (e) { d = { error: 'offline' }; }
  const title = (d && d.title) || hint.title || decodeURIComponent(a || '');
  // the spotlight only needs the store's own page: no IGDB, no price lookups (those wait for the game's page)
  if (hint.lite) return d && !d.error ? Object.assign({}, d, { lite: true }) : { error: (d && d.error) || 'notfound', title };
  // IGDB fills whatever the store's own page didn't give (or the whole page, if the store couldn't be reached)
  const ig = await igdbFill(title, (d && d.ids && d.ids.steam) || hint.steamId);
  if (!d || d.error) {
    // nothing from the store or IGDB: still a page with the name and a way to buy it (Battle.net has no public catalog)
    if (!ig && store === 'bnet' && title) {
      d = { ref, store, title, ids: {}, cover: hint.cover || '', hero: hint.wide || '', wide: hint.wide || '', about: 'Sold on Battle.net. Add a free IGDB key in Settings › Connections and JOYRYX shows trailers, screenshots and details for games like this.', description: '', shots: [], videos: [], genres: [], features: [], developer: 'Blizzard Entertainment', publisher: '', released: '', price: null, requirements: { min: [], rec: [] } };
      d.offers = await offers(d, store); d.wished = !!findWish(d.ref, d.title); return d;
    }
    if (!ig) return { error: (d && d.error) || 'notfound', title };
    d = { ref, store: store || 'steam', title: ig.name || title, ids: {}, cover: hint.cover || '', hero: (ig.shots[0] || {}).full || hint.wide || '', wide: hint.wide || '', about: ig.summary.slice(0, 400), description: ig.summary,
      shots: [], videos: [], genres: ig.genres, features: ig.modes || [], developer: ig.developer, publisher: ig.publisher, released: ig.released ? new Date(ig.released).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '', price: hint.price || null, requirements: { min: [], rec: [] }, fromIgdb: true };
  } else d = Object.assign({}, d);
  if (ig) {
    if (!d.description && ig.summary) d.description = ig.summary;
    if (!d.about && ig.summary) d.about = ig.summary.slice(0, 400);
    if (!d.genres || !d.genres.length) d.genres = ig.genres;
    if (!d.developer) d.developer = ig.developer; if (!d.publisher) d.publisher = ig.publisher;
    if ((d.shots || []).length < 4) d.shots = (d.shots || []).concat(ig.shots || []).slice(0, 16);
    if (!(d.videos || []).length) d.videos = (ig.videos || []).map((v) => ({ name: v.name, thumb: v.thumb, youtube: v.youtube }));
    if (ig.rating) d.critic = { score: ig.rating, count: ig.ratings, source: 'IGDB' };
    d.igdb = ig.id;
  }
  // every store that sells it, with its price; the store you came from comes first
  d.offers = await offers(d, store);
  d.wished = !!findWish(d.ref, d.title);
  return d;
}
async function offers(d, from) {
  const out = [], seen = new Set();
  const add = (store, price, extra) => {
    if (!STORES[store] || seen.has(store)) return; seen.add(store);
    const t = buyTargets(store, Object.assign({}, d.ids || {}), d.title); if (!t && !(extra && extra.url)) return;
    out.push(Object.assign({ store, name: STORES[store].t, price: price || null, app: (t && t.app) || '', web: (t && t.web) || '', search: !!(t && t.search) }, extra || {}));
  };
  if (from && STORES[from]) add(from, d.price, from === 'xbox' && d.gamepass ? { gamepass: true } : null);
  if (d.ids && d.ids.steam && from !== 'steam') add('steam', null);
  try {
    const p = O.integrations && O.integrations.dealGame ? await O.integrations.dealGame({ steam: d.ids && d.ids.steam, title: d.title, country: cc() }) : null;
    if (p && Array.isArray(p.offers)) {
      d.lowest = p.lowest || null; d.priceSource = p.source;
      for (const x of p.offers) {
        const s = storeOfShop(x.store);
        const pr = money(x.price, x.normal, p.currency, x.price === 0);
        if (s) { const prev = out.find((o) => o.store === s); if (prev) { if (!prev.price) prev.price = pr; prev.deal = x.url; } else add(s, pr, { deal: x.url }); }
        else if (out.length < 12) out.push({ store: 'other', name: x.store, price: pr, web: '', deal: x.url });
      }
    }
  } catch (e) {}
  return out;
}

// ---------------------------------------------------------------- JOYRYX wishlist (works for every store)
function saveWish() { try { fs.writeFileSync(wishFile(), JSON.stringify(wish)); } catch (e) {} }
function findWish(ref, title) { return wish.items.find((w) => w.ref === ref) || (title ? wish.items.find((w) => norm(w.title) === norm(title)) : null); }
function wishlist() { return { items: wish.items.slice().sort((a, b) => b.added - a.added) }; }
function wishToggle(item) {
  const have = findWish(item.ref, item.title);
  if (have) { wish.items = wish.items.filter((w) => w !== have); saveWish(); return { wished: false }; }
  wish.items.push({ ref: item.ref, store: item.store, title: item.title, cover: item.cover || '', coverFb: item.coverFb || [], wide: item.wide || '', steamId: (item.ids && item.ids.steam) || item.steamId || '', price: item.price || null, added: Date.now(), checked: Date.now(), low: item.price ? item.price.final : null });
  saveWish(); return { wished: true };
}
// Every few hours: has anything on the wishlist gone on sale anywhere?
async function wishCheck(force) {
  const sales = [];
  for (const w of wish.items) {
    if (!force && Date.now() - (w.checked || 0) < 6 * HOUR) { if (w.sale) sales.push(w); continue; }
    try {
      const p = O.integrations && O.integrations.dealGame ? await O.integrations.dealGame({ steam: w.steamId, title: w.title, country: cc() }) : null;
      const best = p && p.offers && p.offers.slice().sort((a, b) => a.price - b.price)[0];
      w.checked = Date.now();
      if (best) {
        const was = w.sale ? w.sale.price : null;
        w.sale = best.cut > 0 || best.price === 0 ? { price: best.price, normal: best.normal, cut: best.cut, store: best.store, cur: p.currency } : null;
        w.fresh = !!(w.sale && (was == null || best.price < was - 0.01));
        if (w.sale) sales.push(w);
      }
    } catch (e) {}
  }
  saveWish();
  return { sales };
}

module.exports = { init, flush, home, list, search, detail, art, steamItems, steamSale, wishlist, wishToggle, wishCheck, STORES };
