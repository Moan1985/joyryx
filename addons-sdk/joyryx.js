/* JOYRYX plugin SDK, version 1.
   Include it in your plugin page:  <script src="rally-plugin://sdk/joyryx.js"></script>
   Then use window.Joyryx. Everything returns a Promise. Full guide: DEVELOPERS.md in your JOYRYX add-ons folder.
   Compatibility: the rally-plugin:// address, the old sdk/rally.js address and window.Rally still work, because
   plugins made before the rename use them. */
(function () {
  'use strict';
  var pending = {}, seq = 0, handlers = {};
  function call(method, args) {
    return new Promise(function (resolve, reject) {
      var id = ++seq; pending[id] = { resolve: resolve, reject: reject };
      parent.postMessage({ rally: 1, id: id, method: method, args: args || {} }, '*');
      setTimeout(function () { if (pending[id]) { delete pending[id]; reject(new Error('JOYRYX did not answer: ' + method)); } }, 15000);
    });
  }
  window.addEventListener('message', function (e) {
    if (e.source !== parent) return;
    var d = e.data; if (!d || d.rally !== 1) return;
    if (d.reply) { var p = pending[d.reply]; if (!p) return; delete pending[d.reply]; if (d.error) p.reject(new Error(d.error)); else p.resolve(d.result); return; }
    if (d.event) (handlers[d.event] || []).forEach(function (fn) { try { fn(d.data); } catch (err) { console.error(err); } });
  });
  window.Joyryx = window.Rally = {
    version: 1,
    /* Events: 'input' {key: up|down|left|right|a|b|x|y|lb|rb|menu|view}, 'guide' {id}, 'page' {visible}, 'theme' {accent, glow, bg} */
    on: function (evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); },
    info: function () { return call('hello'); },
    toast: function (text) { return call('toast', { text: String(text) }); },
    guide: { add: function (item) { return call('guide.add', item); }, remove: function (id) { return call('guide.remove', { id: id }); } },
    page: { show: function () { return call('page.show'); }, close: function () { return call('page.close'); } },
    games: {
      list: function () { return call('games.list'); },
      launch: function (id) { return call('games.launch', { id: id }); },
      add: function (games) { return call('games.add', { games: games }); }
    },
    web: { open: function (url, title) { return call('web.open', { url: url, title: title }); } },
    storage: { get: function (key) { return call('storage.get', { key: key }); }, set: function (key, value) { return call('storage.set', { key: key, value: value }); } }
  };
  call('ready').catch(function () {});
})();
