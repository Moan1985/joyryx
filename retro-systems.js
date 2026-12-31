// The retro systems JOYRYX knows. "core" is the emulator built into JOYRYX (EmulatorJS, running inside JOYRYX's own
// window); systems without one can still be played through RetroArch if it is installed ("ra").
// "aspect" is the shape of the console's picture, used to size the screen and the art around it.
// "bios" lists files some systems need. Players supply these themselves: JOYRYX never downloads them.
const SYSTEMS = [
  { id: 'nes', t: 'NES', full: 'Nintendo Entertainment System', maker: 'Nintendo', year: 1983, family: 'cart', c: '#E4473C', core: 'fceumm', aspect: 4 / 3, ext: ['nes', 'fds', 'unf', 'unif'], ra: 'mesen' },
  { id: 'snes', t: 'SNES', full: 'Super Nintendo', maker: 'Nintendo', year: 1990, family: 'cart', c: '#8F7CFF', core: 'snes9x', aspect: 4 / 3, ext: ['sfc', 'smc', 'swc', 'fig', 'bs'], ra: 'snes9x' },
  { id: 'n64', t: 'Nintendo 64', full: 'Nintendo 64', maker: 'Nintendo', year: 1996, family: 'cart', c: '#2FA84F', core: 'mupen64plus_next', aspect: 4 / 3, ext: ['n64', 'z64', 'v64'], ra: 'mupen64plus_next' },
  { id: 'gb', t: 'Game Boy', full: 'Game Boy', maker: 'Nintendo', year: 1989, family: 'handheld', c: '#9BBC0F', core: 'gambatte', aspect: 10 / 9, ext: ['gb'], ra: 'gambatte' },
  { id: 'gbc', t: 'Game Boy Color', full: 'Game Boy Color', maker: 'Nintendo', year: 1998, family: 'handheld', c: '#B44CE0', core: 'gambatte', aspect: 10 / 9, ext: ['gbc'], ra: 'gambatte' },
  { id: 'gba', t: 'Game Boy Advance', full: 'Game Boy Advance', maker: 'Nintendo', year: 2001, family: 'handheld', c: '#5B5BE0', core: 'mgba', aspect: 3 / 2, ext: ['gba'], ra: 'mgba',
    bios: [{ files: ['gba_bios.bin'], required: false, note: 'optional, makes a few games more accurate' }] },
  { id: 'nds', t: 'Nintendo DS', full: 'Nintendo DS', maker: 'Nintendo', year: 2004, family: 'dual', c: '#B8BEC8', core: 'melonds', aspect: 2 / 3, ext: ['nds'], ra: 'melondsds',
    bios: [{ files: ['bios7.bin', 'bios9.bin', 'firmware.bin'], required: false, note: 'optional, all three together' }] },
  { id: 'virtualboy', t: 'Virtual Boy', full: 'Virtual Boy', maker: 'Nintendo', year: 1995, family: 'handheld', c: '#E0283C', core: 'beetle_vb', aspect: 384 / 224, ext: ['vb', 'vboy'] },
  { id: 'gamecube', t: 'GameCube', full: 'GameCube', maker: 'Nintendo', year: 2001, family: 'disc', c: '#6A5ACD', core: null, aspect: 4 / 3, ext: ['gcm', 'rvz', 'gcz'], ra: 'dolphin' },
  { id: 'mastersystem', t: 'Master System', full: 'Master System', maker: 'Sega', year: 1985, family: 'cart', c: '#D9363E', core: 'genesis_plus_gx', aspect: 4 / 3, ext: ['sms'], ra: 'genesis_plus_gx' },
  { id: 'genesis', t: 'Genesis', full: 'Genesis / Mega Drive', maker: 'Sega', year: 1988, family: 'cart', c: '#3D7BE0', core: 'genesis_plus_gx', aspect: 4 / 3, ext: ['md', 'gen', 'smd'], ra: 'genesis_plus_gx' },
  { id: 'gamegear', t: 'Game Gear', full: 'Game Gear', maker: 'Sega', year: 1990, family: 'handheld', c: '#4A4A58', core: 'genesis_plus_gx', aspect: 10 / 9, ext: ['gg'], ra: 'genesis_plus_gx' },
  { id: 'segacd', t: 'Sega CD', full: 'Sega CD / Mega-CD', maker: 'Sega', year: 1991, family: 'disc', c: '#2C6FB8', core: 'genesis_plus_gx', aspect: 4 / 3, ext: [], ra: 'genesis_plus_gx',
    bios: [{ files: ['bios_CD_U.bin', 'bios_CD_E.bin', 'bios_CD_J.bin'], required: true, note: 'one for your region (U = USA, E = Europe, J = Japan)' }] },
  { id: 'sega32x', t: 'Sega 32X', full: '32X', maker: 'Sega', year: 1994, family: 'cart', c: '#E8B21E', core: 'picodrive', aspect: 4 / 3, ext: ['32x'], ra: 'picodrive' },
  { id: 'saturn', t: 'Saturn', full: 'Saturn', maker: 'Sega', year: 1994, family: 'disc', c: '#5C6B8A', core: 'yabause', aspect: 4 / 3, ext: [], ra: 'mednafen_saturn',
    bios: [{ files: ['saturn_bios.bin'], required: true, note: 'needed to start games' }] },
  { id: 'dreamcast', t: 'Dreamcast', full: 'Dreamcast', maker: 'Sega', year: 1998, family: 'disc', c: '#F08A24', core: null, aspect: 4 / 3, ext: ['gdi', 'cdi'], ra: 'flycast' },
  { id: 'psx', t: 'PlayStation', full: 'PlayStation', maker: 'Sony', year: 1994, family: 'disc', c: '#8E9AAF', core: 'pcsx_rearmed', aspect: 4 / 3, ext: ['cue', 'chd', 'pbp', 'm3u'], ra: 'swanstation',
    bios: [{ files: ['scph5501.bin', 'scph5500.bin', 'scph5502.bin', 'scph1001.bin', 'scph7001.bin'], required: false, note: 'recommended: most games run without it, some need it' }] },
  // PlayStation 2 plays through PCSX2, the free PS2 emulator (JOYRYX can install it). Any PS2 BIOS file works: JOYRYX recognises it by its contents.
  { id: 'ps2', t: 'PlayStation 2', full: 'PlayStation 2', maker: 'Sony', year: 2000, family: 'disc', c: '#2E5BBA', core: null, standalone: 'pcsx2', aspect: 4 / 3, ext: [],
    bios: [{ files: [], any: 'ps2', required: true, note: 'any PS2 BIOS file (.bin, about 4 MB) copied from your own console' }] },
  { id: 'psp', t: 'PSP', full: 'PlayStation Portable', maker: 'Sony', year: 2004, family: 'handheld', c: '#2B3A55', core: null, aspect: 16 / 9, ext: ['cso'], ra: 'ppsspp' },
  { id: 'pce', t: 'TurboGrafx-16', full: 'TurboGrafx-16 / PC Engine', maker: 'NEC', year: 1987, family: 'cart', c: '#F2C94C', core: 'mednafen_pce', aspect: 4 / 3, ext: ['pce'], ra: 'mednafen_pce_fast',
    bios: [{ files: ['syscard3.pce'], required: false, note: 'only for CD games' }] },
  { id: 'atari2600', t: 'Atari 2600', full: 'Atari 2600', maker: 'Atari', year: 1977, family: 'cart', c: '#C4572B', core: 'stella2014', aspect: 4 / 3, ext: ['a26'], ra: 'stella' },
  { id: 'atari5200', t: 'Atari 5200', full: 'Atari 5200', maker: 'Atari', year: 1982, family: 'cart', c: '#7A5A3A', core: 'a5200', aspect: 4 / 3, ext: ['a52'],
    bios: [{ files: ['5200.rom'], required: true, note: 'needed to start games' }] },
  { id: 'atari7800', t: 'Atari 7800', full: 'Atari 7800', maker: 'Atari', year: 1986, family: 'cart', c: '#B0413E', core: 'prosystem', aspect: 4 / 3, ext: ['a78'] },
  { id: 'lynx', t: 'Atari Lynx', full: 'Lynx', maker: 'Atari', year: 1989, family: 'handheld', c: '#E07A1F', core: 'handy', aspect: 160 / 102, ext: ['lnx'],
    bios: [{ files: ['lynxboot.img'], required: true, note: 'needed to start games' }] },
  { id: 'jaguar', t: 'Atari Jaguar', full: 'Jaguar', maker: 'Atari', year: 1993, family: 'cart', c: '#C0272D', core: 'virtualjaguar', aspect: 4 / 3, ext: ['j64', 'jag'] },
  { id: 'ngp', t: 'Neo Geo Pocket', full: 'Neo Geo Pocket Color', maker: 'SNK', year: 1998, family: 'handheld', c: '#3AA0D8', core: 'mednafen_ngp', aspect: 160 / 152, ext: ['ngp', 'ngc'] },
  { id: 'wswan', t: 'WonderSwan', full: 'WonderSwan Color', maker: 'Bandai', year: 1999, family: 'handheld', c: '#7FB3D5', core: 'mednafen_wswan', aspect: 224 / 144, ext: ['ws', 'wsc'] },
  { id: '3do', t: '3DO', full: '3DO Interactive Multiplayer', maker: 'Panasonic', year: 1993, family: 'disc', c: '#A33A3A', core: 'opera', aspect: 4 / 3, ext: [],
    bios: [{ files: ['panafz10.bin', 'panafz1.bin', 'goldstar.bin'], required: true, note: 'one of these' }] },
  { id: 'arcade', t: 'Arcade', full: 'Arcade (FinalBurn Neo)', maker: 'Arcade', year: null, family: 'arcade', c: '#FF4D8D', core: 'fbneo', aspect: 4 / 3, ext: [], ra: 'fbneo' }
];
// The cores bundled in ./emulator (see scripts/vendor-emulator.js).
const CORES = [...new Set(SYSTEMS.map((s) => s.core).filter(Boolean))];
// File types used by several systems: they only count inside that system's own folder.
const SHARED_EXT = ['zip', '7z', 'iso', 'bin', 'chd', 'cue', 'img', 'rvz', 'm3u', 'ccd', 'pbp', 'cso'];
const ALIASES = { famicom: 'nes', 'super nintendo': 'snes', superfamicom: 'snes', sfc: 'snes', megadrive: 'genesis', 'mega drive': 'genesis', md: 'genesis',
  sms: 'mastersystem', 'master system': 'mastersystem', gg: 'gamegear', 'game gear': 'gamegear', ps1: 'psx', playstation: 'psx', 'playstation 1': 'psx', ps2: 'ps2', playstation2: 'ps2', 'playstation 2': 'ps2', 'sony playstation 2': 'ps2', 'sony - playstation 2': 'ps2', pcsx2: 'ps2', psone: 'psx', 'sony playstation': 'psx',
  ds: 'nds', gc: 'gamecube', ngc: 'gamecube', turbografx: 'pce', 'pc engine': 'pce', tg16: 'pce', mame: 'arcade', fbneo: 'arcade', fba: 'arcade', '2600': 'atari2600',
  '5200': 'atari5200', '7800': 'atari7800', dc: 'dreamcast', megacd: 'segacd', 'mega cd': 'segacd', 'sega cd': 'segacd', '32x': 'sega32x', vb: 'virtualboy',
  'virtual boy': 'virtualboy', neogeopocket: 'ngp', ngpc: 'ngp', wonderswan: 'wswan', ws: 'wswan', '3do': '3do', ss: 'saturn' };

module.exports = { SYSTEMS, CORES, SHARED_EXT, ALIASES };
