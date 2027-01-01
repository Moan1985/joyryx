(function () {
  'use strict';
  var K = /*K*/, W = /*W*/, P = /*P*/;
  var root = document.documentElement, $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var ac = '#FF6542';
  var AC = 'var(--ac)';

  // ---- colors: the whole page follows the chosen color
  var sw = $$('.sw');
  function setAc(c, save) {
    ac = c; root.style.setProperty('--ac', c);
    sw.forEach(function (b, i) { var on = W[i][1] === c; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.style.borderColor = on ? '#FFF5ED' : 'transparent'; });
    var n = W.filter(function (w) { return w[1] === c; })[0], el = document.getElementById('acname');
    if (el) el.textContent = n ? n[0] : 'Custom color';
    if (save) try { localStorage.setItem('joyryx.site.accent', c); } catch (e) {}
  }
  sw.forEach(function (b, i) { b.addEventListener('click', function () { setAc(W[i][1], true); }); });
  var saved = null; try { saved = localStorage.getItem('joyryx.site.accent'); } catch (e) {}
  setAc(W.some(function (w) { return w[1] === saved; }) ? saved : '#FF6542', false);

  // ---- "Eight pages": list, screen and progress bars
  var btns = $$('.pgb'), shotBox = document.querySelector('#pages [style*="aspect-ratio"]');
  var shots = shotBox ? $$('img', shotBox) : [], bars = btns.length ? $$('#pages [style*="height: 4px"]') : [];
  var cur = 0, prev = -1, dir = 1, auto = true;
  function paintPages() {
    btns.forEach(function (b, i) {
      var on = i === cur;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.style.background = on ? 'color-mix(in srgb, ' + AC + ' 14%, #140E14)' : 'transparent';
      b.style.borderColor = on ? AC : 'transparent';
      var t = b.querySelector('span'); if (t) t.style.color = on ? AC : '#FFF5ED';
    });
    shots.forEach(function (im, i) {
      var st;
      if (i === cur) st = 'transform: none; opacity: 1; filter: none; z-index: 3; box-shadow: -40px 0 80px rgba(0,0,0,.6); transition: transform .55s cubic-bezier(.2,.8,.2,1), opacity .3s';
      else if (i === prev) st = 'transform: translateX(' + (-dir * 25) + '%); opacity: 0; filter: brightness(.45); z-index: 2; transition: transform .55s cubic-bezier(.2,.8,.2,1), opacity .55s, filter .55s';
      else st = 'transform: translateX(' + (i > cur ? 100 : -100) + '%); opacity: 1; z-index: 1; transition: none';
      im.style.cssText = 'position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; ' + st;
    });
    bars.forEach(function (b, i) { b.style.background = i === cur ? AC : (i < cur ? 'color-mix(in srgb, ' + AC + ' 45%, transparent)' : 'rgba(255,255,255,.12)'); });
  }
  function go(d, user) { prev = cur; cur = (cur + d + P.length) % P.length; dir = d > 0 ? 1 : -1; if (user) auto = false; paintPages(); }
  btns.forEach(function (b, i) { b.addEventListener('click', function () { auto = false; if (i === cur) return; prev = cur; dir = i > cur ? 1 : -1; cur = i; paintPages(); }); });
  var lb = document.querySelector('[aria-label="Previous page"]'), rb = document.querySelector('[aria-label="Next page"]');
  if (lb) lb.addEventListener('click', function () { go(-1, true); });
  if (rb) rb.addEventListener('click', function () { go(1, true); });
  paintPages();
  var timer = null;
  function startAuto() { if (!timer && !rmq.matches) timer = setInterval(function () { if (auto && !document.hidden) go(1, false); }, 4200); }
  function stopAuto() { clearInterval(timer); timer = null; }
  startAuto();
  if (rmq.addEventListener) rmq.addEventListener('change', function () { if (rmq.matches) stopAuto(); else startAuto(); });

  // ---- controller buttons
  var chips = $$('.chipb'), key = 'a';
  function paintKeys() {
    chips.forEach(function (b, i) { var on = K[i][0] === key; b.style.background = on ? 'color-mix(in srgb, ' + AC + ' 16%, #140E14)' : '#140E14'; b.style.borderColor = on ? AC : 'rgba(255,255,255,.08)'; });
    $$('[data-hs]').forEach(function (el) { var id = el.getAttribute('data-hs'); el.style.opacity = (id === key || (id === 'a' && key === 'view')) ? '1' : '0'; });
    var fill = function (id, on, off) { var el = document.getElementById(id); if (el) el.style.fill = on ? AC : off; };
    fill('k-lb1', key === 'lb', '#2A2028'); fill('k-lb2', key === 'lb', '#2A2028');
    fill('k-view', key === 'view', '#3A2E38'); fill('k-menu', key === 'menu', '#3A2E38');
    ['a', 'b', 'y'].forEach(function (k) { var el = document.getElementById('k-' + k); if (el) el.setAttribute('stroke-width', key === k ? '5' : '0'); });
    var kk = K.filter(function (k) { return k[0] === key; })[0];
    document.getElementById('k-title').textContent = kk[4];
    document.getElementById('k-desc').textContent = kk[5];
  }
  chips.forEach(function (b, i) { var f = function () { key = K[i][0]; paintKeys(); }; b.addEventListener('mouseenter', f); b.addEventListener('focus', f); b.addEventListener('click', f); });
  paintKeys();

  // ---- the TV in the hero tilts toward the pointer
  var tv = document.getElementById('tv'), screen = tv && tv.firstElementChild;
  if (tv && screen) {
    tv.addEventListener('mousemove', function (e) {
      if (rmq.matches) return;
      var r = tv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width - .5) * -10, y = ((e.clientY - r.top) / r.height - .5) * 8;
      screen.style.transform = 'rotateY(' + x.toFixed(2) + 'deg) rotateX(' + y.toFixed(2) + 'deg)';
    });
    tv.addEventListener('mouseleave', function () { screen.style.transform = 'rotateY(0deg) rotateX(0deg)'; });
  }

  // ---- download: always the newest installer from GitHub
  fetch('https://api.github.com/repos/Moan1985/joyryx/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (rel) {
      if (!rel || !rel.assets) return;
      var exe = rel.assets.filter(function (a) { return /^JOYRYX-Setup-.*\.exe$/i.test(a.name); })[0];
      var v = String(rel.tag_name || '').replace(/^v/i, '');
      if (exe) $$('a[data-dl]').forEach(function (a) { a.href = exe.browser_download_url; a.setAttribute('download', ''); });
      if (v) {
        var b = document.getElementById('badgever'); if (b) b.textContent = 'Version ' + v;
        var p = document.getElementById('ver');
        if (p) p.textContent = 'Version ' + v + ' · Windows 10 and 11 · ' + (exe ? 'about ' + Math.round(exe.size / 1048576) + ' MB' : 'free') + ' · Updates itself';
      }
    }).catch(function () {});
})();
