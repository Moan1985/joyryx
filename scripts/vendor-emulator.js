// Copies EmulatorJS and the emulator cores JOYRYX uses into ./emulator, from an npm install.
// Maintainers only: players never run this. Usage:
//   mkdir tmp-ejs && cd tmp-ejs && npm init -y && npm i @emulatorjs/emulatorjs@4.2.3 @emulatorjs/core-<name>@4.2.3 ...
//   node ../scripts/vendor-emulator.js tmp-ejs/node_modules/@emulatorjs
// For each core only the build EmulatorJS will ask for is copied (WebGL2 or the "legacy" WebGL1 build, no threads).
const fs = require('fs');
const path = require('path');
const src = process.argv[2];
if (!src || !fs.existsSync(path.join(src, 'emulatorjs'))) { console.error('Give the @emulatorjs folder from node_modules'); process.exit(1); }
const out = path.join(__dirname, '..', 'emulator');
const CORES = require('../retro-systems').CORES;
fs.rmSync(out, { recursive: true, force: true });
const copy = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); };
const ejs = path.join(src, 'emulatorjs');
for (const f of ['LICENSE', 'README.md', 'package.json']) copy(path.join(ejs, f), path.join(out, f));
for (const f of ['loader.js', 'emulator.css', 'version.json']) copy(path.join(ejs, 'data', f), path.join(out, 'data', f));
for (const dir of ['src', 'compression']) for (const f of fs.readdirSync(path.join(ejs, 'data', dir))) copy(path.join(ejs, 'data', dir, f), path.join(out, 'data', dir, f));
const sources = [];
for (const c of CORES) {
  const dir = path.join(src, 'core-' + c);
  const rep = JSON.parse(fs.readFileSync(path.join(dir, 'reports', c + '.json'), 'utf8'));
  const file = c + (rep.options && rep.options.defaultWebGL2 ? '' : '-legacy') + '-wasm.data';
  copy(path.join(dir, file), path.join(out, 'data', 'cores', file));
  copy(path.join(dir, 'reports', c + '.json'), path.join(out, 'data', 'cores', 'reports', c + '.json'));
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  sources.push('- ' + c + ': ' + ((pkg.repository && pkg.repository.url) || pkg.homepage || '').replace(/^git\+/, '') + ' (license: see that repository)');
}
fs.writeFileSync(path.join(out, 'SOURCES.md'), '# Emulator cores bundled with JOYRYX\n\nEmulatorJS ' + JSON.parse(fs.readFileSync(path.join(ejs, 'package.json'), 'utf8')).version +
  ' (GPL-3.0, https://github.com/EmulatorJS/EmulatorJS) and these libretro cores, compiled to WebAssembly by the EmulatorJS project.\n' +
  'Each core keeps its own license. Some (for example snes9x, genesis_plus_gx, picodrive and fbneo) allow non-commercial use only,\nso JOYRYX must stay free to bundle them.\n\n' + sources.join('\n') + '\n');
console.log('Copied EmulatorJS and', CORES.length, 'cores to', out);
