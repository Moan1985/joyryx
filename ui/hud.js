(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  window.rally.onHud((d) => {
    $('t').textContent = d.title || 'Joyryx';
    if (d.start) $('c').textContent = fmt(Date.now() - d.start);
    $('cpu').textContent = d.cpu + '%';
    $('gpu').textContent = d.gpu == null ? '–' : d.gpu + '%';
    $('ram').textContent = d.ram + '%';
  });
})();
