// Emulator extras: RetroArch save states (with their screenshots), a BIOS checker, and per-system
// button layouts written as RetroArch remap files. Joyryx never supplies BIOS files: you add your own.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

function exists(p) { try { fs.accessSync(p); return true; } catch (e) { return false; } }

function readCfg(ra) {
  const out = {};
  try {
    for (const line of fs.readFileSync(path.join(ra.dir, 'retroarch.cfg'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([a-z0-9_]+)\s*=\s*"(.*)"\s*$/i);
      if (m) out[m[1]] = m[2];
    }
  } catch (e) {}
  return out;
}
function resolveDir(ra, v, fallback) {
  if (!v || v === 'default') return path.join(ra.dir, fallback);
  if (v.startsWith(':')) return path.join(ra.dir, v.slice(1).replace(/^[\\/]+/, ''));
  return v;
}
function dirs(ra) {
  if (!ra) return null;
  const c = readCfg(ra);
  return {
    states: resolveDir(ra, c.savestate_directory, 'states'),
    system: resolveDir(ra, c.system_directory, 'system'),
    remaps: resolveDir(ra, c.input_remapping_directory, path.join('config', 'remaps')),
    saves: resolveDir(ra, c.savefile_directory, 'saves')
  };
}

// ----- Save states -----
const STATE_RE = /^(.+)\.state(\d*)(\.auto)?$/i;
function states(ra, games) {
  const d = dirs(ra); if (!d || !exists(d.states)) return { dir: d && d.states, items: [] };
  const byBase = {};
  (games || []).forEach((g) => { if (g.file) byBase[path.basename(g.file, path.extname(g.file)).toLowerCase()] = g; });
  const items = [];
  const walk = (dir, depth) => {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 2) walk(full, depth + 1); continue; }
      const m = e.name.match(STATE_RE); if (!m) continue;
      let st; try { st = fs.statSync(full); } catch (err) { continue; }
      const g = byBase[m[1].toLowerCase()];
      const png = exists(full + '.png') ? full + '.png' : '';
      items.push({ file: full, base: m[1], slot: m[3] ? 'auto' : (m[2] ? Number(m[2]) : 0), core: depth ? path.basename(dir) : '', mtime: st.mtimeMs, size: st.size,
        shot: png ? pathToFileURL(png).href : '', shotPath: png, gameId: g ? g.id : null, title: g ? g.title : m[1], system: g ? g.system : null });
      if (items.length > 600) return;
    }
  };
  walk(d.states, 0);
  items.sort((a, b) => b.mtime - a.mtime);
  return { dir: d.states, items };
}
// Extra launch settings: always save a screenshot with each state; load the automatic state when asked.
function stateConfig(userData, auto) {
  const f = path.join(userData, auto ? 'joyryx-retroarch-auto.cfg' : 'joyryx-retroarch-states.cfg');
  try { fs.writeFileSync(f, 'savestate_thumbnail_enable = "true"\nvideo_shader_enable = "true"\n' + (auto ? 'savestate_auto_load = "true"\n' : '')); } catch (e) {}
  return f;
}

// ----- BIOS -----
// md5 values are the known-good dumps listed in libretro's documentation.
const BIOS = [
  { sys: 'psx', t: 'PlayStation', need: 'Needed', note: 'One of these is enough', anyOf: [['scph5501.bin', '490f666e1afb15b7362b406ed1cea246'], ['scph5500.bin', '8dd7d5296a650fac7319bce665a6a53c'], ['scph5502.bin', '32736f17079d0b2b7024407c39bd3050'], ['scph1001.bin', '924e392ed05558ffdb115408c263dccf']] },
  { sys: 'dreamcast', t: 'Dreamcast', need: 'Recommended', note: 'Goes in a folder named dc', anyOf: [['dc/dc_boot.bin', 'e10c53c2f8b90bab96ead2d368858623']] },
  { sys: 'nes', t: 'Famicom Disk System', need: 'For disk games', note: 'Only for .fds games', anyOf: [['disksys.rom', 'ca30b50f880eb660a320674ed365ef7a']] },
  { sys: 'pce', t: 'TurboGrafx-CD', need: 'For CD games', note: 'Only for CD games', anyOf: [['syscard3.pce', '38179df8f4ac870017db21ebcbf53114']] },
  { sys: 'gba', t: 'Game Boy Advance', need: 'Optional', note: 'Shows the real boot logo', anyOf: [['gba_bios.bin', 'a860e8c0b6d573d191e4ec7db1b1e4f6']] },
  { sys: 'nds', t: 'Nintendo DS', need: 'Optional', note: 'melonDS has built-in replacements', anyOf: [['bios7.bin', 'df692a80a5b1bc90728bc3dfc76cd948'], ['bios9.bin', 'a392174eb3e572fed6447e956bde4b25']], all: true },
  { sys: 'arcade', t: 'Neo Geo (Arcade)', need: 'For Neo Geo games', note: 'Can also sit next to your arcade games', anyOf: [['neogeo.zip', '']] }
];
function md5(p) { try { const st = fs.statSync(p); if (st.size > 8 * 1024 * 1024) return ''; return crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex'); } catch (e) { return ''; } }
function bios(ra) {
  const d = dirs(ra);
  if (!d) return { error: 'noretroarch' };
  const list = BIOS.map((b) => {
    const files = b.anyOf.map(([f, sum]) => {
      const p = path.join(d.system, ...f.split('/'));
      const here = exists(p), got = here && sum ? md5(p) : '';
      return { file: f, path: p, present: here, match: here ? (!sum || got === sum) : false };
    });
    const ok = b.all ? files.every((f) => f.present) : files.some((f) => f.present);
    return { sys: b.sys, t: b.t, need: b.need, note: b.note, files, ok, verified: ok && files.filter((f) => f.present).every((f) => f.match) };
  });
  return { dir: d.system, exists: exists(d.system), list };
}

// ----- Button layouts per system (RetroArch remap files) -----
const CORE_NAMES = { mesen: 'Mesen', snes9x: 'Snes9x', mupen64plus_next: 'Mupen64Plus-Next', gambatte: 'Gambatte', mgba: 'mGBA', melondsds: 'melonDS DS', dolphin: 'dolphin-emu',
  genesis_plus_gx: 'Genesis Plus GX', flycast: 'Flycast', swanstation: 'SwanStation', ppsspp: 'PPSSPP', mednafen_pce_fast: 'Beetle PCE Fast', stella: 'Stella', fbneo: 'FinalBurn Neo' };
const MARK = '# Made by JOYRYX';
const OLD_MARK = '# Made by Rally'; // files written before the rename are still ours
const ours = (cur) => cur.startsWith(MARK) || cur.startsWith(OLD_MARK);
function setLayout(ra, core, mode) {
  const d = dirs(ra); const name = CORE_NAMES[core];
  if (!d || !name) return { error: 'unknown' };
  const dir = path.join(d.remaps, name), f = path.join(dir, name + '.rmp');
  let cur = ''; try { cur = fs.readFileSync(f, 'utf8'); } catch (e) {}
  if (cur && !ours(cur)) return { error: 'You already made your own remap for this system in RetroArch, so Joyryx left it alone.' };
  if (mode === 'default') { if (cur) try { fs.unlinkSync(f); } catch (e) {} return { ok: true }; }
  const lines = [MARK];
  if (mode === 'nintendo' || mode === 'nintendo_dpad') lines.push('input_player1_btn_a = "0"', 'input_player1_btn_b = "8"', 'input_player1_btn_x = "1"', 'input_player1_btn_y = "9"');
  if (mode === 'dpad' || mode === 'nintendo_dpad') lines.push('input_player1_analog_dpad_mode = "1"');
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, lines.join('\n') + '\n'); return { ok: true, file: f }; } catch (e) { return { error: e.message }; }
}

// ----- Screen filters per system (RetroArch shader presets) -----
// "crt" gives old TV scanlines, "lcd" the grid of a handheld screen. Joyryx writes a small core preset
// that points at a shader RetroArch already ships, for both shader kinds RetroArch can use.
const SHADERS = { crt: { slang: 'crt/zfast-crt.slangp', glsl: 'crt/zfast-crt.glslp' }, lcd: { slang: 'handheld/lcd-grid-v2.slangp', glsl: 'handheld/lcd-grid-v2.glslp' } };
const HANDHELD = ['gb', 'gba', 'nds', 'gg'];
function autoShader(sysId) { return HANDHELD.includes(sysId) ? 'lcd' : (['gamecube', 'psp'].includes(sysId) ? 'off' : 'crt'); }
function setShader(ra, core, sysId, mode) {
  const name = CORE_NAMES[core]; if (!ra || !name) return { error: 'unknown' };
  const c = readCfg(ra);
  const cfgDir = resolveDir(ra, c.rgui_config_directory, 'config'), dir = path.join(cfgDir, name);
  const want = mode === 'auto' ? autoShader(sysId) : mode;
  let wrote = 0, missing = false;
  for (const kind of ['slang', 'glsl']) {
    const f = path.join(dir, name + '.' + kind + 'p');
    let cur = ''; try { cur = fs.readFileSync(f, 'utf8'); } catch (e) {}
    if (cur && !ours(cur)) return { error: 'You already set a shader for this system in RetroArch, so Joyryx left it alone.' };
    if (want === 'off') { if (cur) try { fs.unlinkSync(f); } catch (e) {} continue; }
    const target = path.join(ra.dir, 'shaders', 'shaders_' + kind, ...SHADERS[want][kind].split('/'));
    if (!exists(target)) { missing = true; continue; }
    const rel = path.relative(dir, target).split(path.sep).join('/');
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, MARK + '\n#reference "' + rel + '"\n'); wrote++; } catch (e) { return { error: e.message }; }
  }
  if (want !== 'off' && !wrote && missing) return { error: 'noshaders' };
  return { ok: true, applied: want };
}

module.exports = { dirs, states, stateConfig, bios, setLayout, setShader, autoShader };
