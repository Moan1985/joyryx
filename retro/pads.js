// JOYRYX Retro controllers. Reads every connected controller, wired or Bluetooth, and turns each one into the
// standard layout (A B X Y, bumpers, triggers, Select, Start, stick clicks, D-pad, Home), whatever its own layout:
//  - controllers Windows already reports in the standard layout are used as they are;
//  - controllers set up in Pause > Controls > Set up my controller use what the person pressed;
//  - anything else gets a best guess: the D-pad "hat" that many Bluetooth controllers report, 8BitDo's
//    DirectInput Select and Start, and sticks and triggers found by where each axis rests.
// EmulatorJS is not shown the controllers at all (it would pick one at random as player 1, often a second,
// virtual copy of the same pad); JOYRYX passes the buttons to the game itself, through the layout for that console.
window.JXPads = (function () {
  'use strict';
  const realGet = () => (Navigator.prototype.getGamepads ? Navigator.prototype.getGamepads.call(navigator) : []);
  try { Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] }); } catch (e) {}
  try { Object.defineProperty(navigator, 'webkitGetGamepads', { configurable: true, value: undefined }); } catch (e) {}

  const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home'];
  let profiles = {};
  const rests = {}, stickCache = {};
  const keyOf = (p) => p.index + '|' + p.id;
  const pressed = (b) => !!(b && (b.pressed || b.value > 0.5));
  // Layouts of well-known controllers when Windows doesn't report them in the standard layout (often over
  // Bluetooth): standard button -> that controller's button number.
  const KNOWN = [
    // PlayStation (DualShock 4, DualSense): □ ✕ ○ △, L1 R1 L2 R2, Share/Create, Options, L3, R3, PS
    { test: /054c|dualsense|dualshock|wireless controller/i, not: /xbox|045e|057e/i, map: { 0: 1, 1: 2, 2: 0, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11, 16: 12 } },
    // Nintendo Switch Pro and lookalikes: B A Y X are already bottom, right, left, top; Home is 12
    { test: /057e|pro controller/i, map: { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11, 16: 12 } }
  ];
  const knownFor = (id) => KNOWN.find((k) => k.test.test(id) && !(k.not && k.not.test(id)));

  function list() { try { return Array.prototype.slice.call(realGet() || []).filter((p) => p && p.connected); } catch (e) { return []; } }
  function rest(p) { const k = keyOf(p); if (!rests[k]) rests[k] = p.axes.slice(); return rests[k]; }
  // a D-pad reported as one axis: it rests outside -1..1 (about 1.29) and points in eight steps
  function hatIndex(p) {
    const r = rest(p);
    for (let i = 0; i < r.length; i++) if (Math.abs(r[i]) > 1.05) return i;
    if (p.axes.length > 9 && p.mapping !== 'standard') return 9;
    return -1;
  }
  function hatDirs(v) {
    const near = (vals) => vals.some((x) => Math.abs(v - x) < 0.1);
    return { up: near([-1, -0.714, 1]), right: near([-0.714, -0.429, -0.143]), down: near([-0.143, 0.143, 0.429]), left: near([0.429, 0.714, 1]) };
  }
  function sticks(p) {
    const k = keyOf(p); if (stickCache[k]) return stickCache[k];
    if (p.mapping === 'standard') return (stickCache[k] = { rx: 2, ry: 3, lt: null, rt: null });
    const r = rest(p), n = p.axes.length, h = hatIndex(p);
    const isStick = (i) => i > 1 && i < n && i !== h && Math.abs(r[i]) < 0.3;
    const pair = [[2, 5], [3, 4], [2, 3], [3, 5], [4, 5]].find(([a, b]) => isStick(a) && isStick(b)) || [2, 3];
    const trig = []; for (let i = 2; i < n; i++) if (i !== h && r[i] < -0.9 && r[i] > -1.05) trig.push(i);
    return (stickCache[k] = { rx: pair[0], ry: pair[1], lt: trig[0] == null ? null : trig[0], rt: trig[1] == null ? null : trig[1] });
  }
  function bound(p, bd) {
    if (!bd) return 0;
    if (bd.t === 'b') { const x = p.buttons[bd.i]; return x ? Math.max(x.value || 0, x.pressed ? 1 : 0) : 0; }
    if (bd.t === 'axis') { const v = (p.axes[bd.i] || 0) * bd.dir; return v > 0.5 ? Math.min(1, v) : 0; }
    if (bd.t === 'hat') return Math.abs((p.axes[bd.i] === undefined ? 9 : p.axes[bd.i]) - bd.v) < 0.12 ? 1 : 0;
    return 0;
  }
  const dead = (v) => (Math.abs(v || 0) < 0.15 ? 0 : Math.max(-1, Math.min(1, v)));

  // One controller in the standard layout: v[0..16] from 0 to 1, and the two sticks from -1 to 1.
  function read(p) {
    const v = new Array(17).fill(0), prof = profiles[p.id];
    let known = p.mapping === 'standard';
    const st = sticks(p);
    if (prof && prof.b) {
      known = true;
      for (let i = 0; i < 17; i++) if (prof.b[i]) v[i] = bound(p, prof.b[i]);
      if (!prof.b[6] && st.lt != null) v[6] = Math.max(0, ((p.axes[st.lt] || -1) + 1) / 2);
      if (!prof.b[7] && st.rt != null) v[7] = Math.max(0, ((p.axes[st.rt] || -1) + 1) / 2);
    } else if (p.mapping === 'standard') {
      for (let i = 0; i < 17; i++) { const b = p.buttons[i]; if (b) v[i] = Math.max(b.value || 0, b.pressed ? 1 : 0); }
    } else {
      const kn = knownFor(p.id);
      if (kn) { known = true; for (const [sIdx, raw] of Object.entries(kn.map)) { const b = p.buttons[raw]; if (b) v[sIdx] = Math.max(b.value || 0, b.pressed ? 1 : 0); } }
      else for (let i = 0; i < 16 && i < p.buttons.length; i++) { const b = p.buttons[i]; if (b) v[i] = Math.max(b.value || 0, b.pressed ? 1 : 0); }
      // 8BitDo in DirectInput mode: - and + are buttons 10 and 11 (the same numbers JOYRYX's main screens use)
      if (/2dc8|8bitdo/i.test(p.id)) { v[8] = pressed(p.buttons[10]) ? 1 : 0; v[9] = pressed(p.buttons[11]) ? 1 : 0; v[10] = v[11] = 0; }
      const h = hatIndex(p);
      if (h >= 0 && p.axes[h] !== undefined && Math.abs(p.axes[h]) <= 1.05) { const d = hatDirs(p.axes[h]); v[12] = d.up ? 1 : v[12]; v[13] = d.down ? 1 : v[13]; v[14] = d.left ? 1 : v[14]; v[15] = d.right ? 1 : v[15]; }
      else if (h >= 0) { v[12] = v[13] = v[14] = v[15] = 0; }
      if (st.lt != null) v[6] = Math.max(v[6], ((p.axes[st.lt] || -1) + 1) / 2);
      if (st.rt != null) v[7] = Math.max(v[7], ((p.axes[st.rt] || -1) + 1) / 2);
    }
    return { key: keyOf(p), id: p.id, index: p.index, known, v, b: v.map((x) => x > 0.5),
      lx: dead(p.axes[0]), ly: dead(p.axes[1]), rx: dead(p.axes[st.rx]), ry: dead(p.axes[st.ry]) };
  }
  function readAll() { return list().map(read); }

  // A short name for a controller, from what Windows calls it
  function nameOf(id) {
    const s = String(id || '');
    if (/dualsense|054c.*0ce6|054c.*0df2/i.test(s)) return 'PlayStation DualSense';
    if (/dualshock|054c/i.test(s) || /wireless controller/i.test(s) && !/xbox|045e/i.test(s)) return 'PlayStation controller';
    if (/xbox|xinput|045e/i.test(s)) return 'Xbox controller';
    if (/8bitdo|2dc8/i.test(s)) return '8BitDo controller';
    if (/pro controller|057e/i.test(s)) return 'Nintendo Switch Pro';
    const clean = s.replace(/\(.*?\)/g, '').replace(/vendor:.*$/i, '').trim();
    return clean ? clean.slice(0, 40) : 'Controller';
  }

  // ---------- players ----------
  // The first controller to press a button is player 1. A controller that presses exactly what an assigned
  // controller is pressing at the same moment is a copy of it (Windows often lists one pad twice) and follows it;
  // any other controller that presses a button becomes the next player.
  const players = {}; // controller key -> player (0..3)
  const downAt = {}, wasDown = {};
  function assign(pads) {
    const live = new Set(pads.map((x) => x.key)), now = performance.now();
    Object.keys(players).forEach((k) => { if (!live.has(k)) delete players[k]; });
    for (const x of pads) { const d = x.b.some(Boolean); if (d && !wasDown[x.key]) downAt[x.key] = now; wasDown[x.key] = d; }
    for (const x of pads) {
      if (players[x.key] != null) continue;
      if (!x.b.some(Boolean)) continue;
      // a copy presses exactly the same buttons, or starts pressing in the same instant as a controller already playing
      const sig = x.b.join(''), twin = pads.find((y) => players[y.key] != null && (y.b.join('') === sig || (wasDown[y.key] && Math.abs((downAt[y.key] || 0) - (downAt[x.key] || 0)) < 90)));
      if (twin) { players[x.key] = players[twin.key]; continue; }
      const used = new Set(Object.values(players));
      let n = 0; while (used.has(n) && n < 3) n++;
      players[x.key] = used.has(n) ? 0 : n;
    }
    return players;
  }
  // everything pressed on every controller at once: for menus, where anyone may drive
  function merged(pads) {
    const v = new Array(17).fill(0); let lx = 0, ly = 0;
    for (const x of pads) { x.v.forEach((n, i) => { if (n > v[i]) v[i] = n; }); if (Math.abs(x.lx) > Math.abs(lx)) lx = x.lx; if (Math.abs(x.ly) > Math.abs(ly)) ly = x.ly; }
    return { v, b: v.map((n) => n > 0.5), lx, ly };
  }

  // ---------- teaching JOYRYX a controller ----------
  // Watches one controller: waits until nothing is held, then takes the next button, axis or hat direction pushed.
  function learner() {
    let restSnap = null, waitRelease = true, key = null;
    return function step(p) {
      if (key && key !== keyOf(p)) return null;
      const cur = { b: p.buttons.map(pressed), ax: p.axes.slice() };
      if (!restSnap) { if (cur.b.every((b) => !b)) { restSnap = cur; key = keyOf(p); } return null; }
      const moved = (i) => Math.abs(cur.ax[i] - restSnap.ax[i]) > (Math.abs(restSnap.ax[i]) > 1.05 ? 0.15 : 0.6);
      const active = cur.b.some(Boolean) || cur.ax.some((x, i) => moved(i));
      if (waitRelease) { if (!active) waitRelease = false; return null; }
      let bd = null;
      const bi = cur.b.findIndex(Boolean);
      if (bi >= 0) bd = { t: 'b', i: bi };
      else {
        const ai = cur.ax.findIndex((x, i) => moved(i));
        if (ai >= 0) {
          const x = cur.ax[ai], r = restSnap.ax[ai];
          const isHat = Math.abs(r) > 1.05 || (Math.abs(Math.abs(x) - 1) > 0.05 && Math.abs(x) > 0.05 && Math.abs(r) < 0.05 && ai > 3);
          bd = isHat ? { t: 'hat', i: ai, v: +x.toFixed(3) } : { t: 'axis', i: ai, dir: x > r ? 1 : -1 };
        }
      }
      if (bd) waitRelease = true;
      return bd;
    };
  }

  return {
    NAMES, list, read, readAll, assign, merged, nameOf, learner, players,
    setProfiles(p) { profiles = Object.assign({}, p || {}); Object.keys(stickCache).forEach((k) => delete stickCache[k]); },
    profiles: () => profiles,
    reset() { Object.keys(players).forEach((k) => delete players[k]); }
  };
})();
