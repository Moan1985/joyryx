#!/usr/bin/env bash
# Builds JOYRYX-Setup-<version>.exe, the animated installer that ships on GitHub Releases.
# Needs: Node.js (with this repo's npm install done), Mono's mcs compiler (or Windows' csc from .NET Framework 4.8),
# Python 3 (only to zip the app) and, once: npm install --no-save resedit pe-library. Run from the repo root:  bash installer/build.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
VER="$(node -p "require('./package.json').version")"
# installer/Setup.cs carries the version too (Version and the Assembly versions): it must match package.json
grep -q "Version = \"$VER\"" installer/Setup.cs || { echo "installer/Setup.cs says another version: set it to $VER first"; exit 1; }
OUT="$ROOT/dist/installer"; mkdir -p "$OUT"

echo "1/4 Packaging the app for Windows (electron-builder, folder only)"
npx electron-builder --win --x64 --dir --publish never

echo "2/4 Zipping the app"
rm -f "$OUT/payload.zip"
( cd dist/win-unpacked && python3 -c "
import zipfile, os
z = zipfile.ZipFile('$OUT/payload.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9)
for r, ds, fs in os.walk('.'):
    for f in fs:
        p = os.path.join(r, f); z.write(p, os.path.relpath(p, '.'))
z.close()" )

echo "3/4 Compiling the uninstaller and the installer"
cd "$ROOT/installer"
REFS="-r:System.dll -r:System.Drawing.dll -r:System.Windows.Forms.dll -r:System.IO.Compression.dll"
RES=""; for f in symbol.png symbol_glow.png wordmark.png glow_ember.png glow_white.png glow_magenta.png spark.png rays.png rays2.png \
  intro.wav done.wav move.wav select.wav engage.wav error.wav app.ico lockup.png lockup_glow.png lock_word.png; do RES="$RES -resource:assets/$f,$f"; done
FLAGS="-sdk:4.8 -target:winexe -optimize+ -nowarn:618,219,649,675,414 -win32icon:assets/app.ico"
mcs $FLAGS $REFS $RES -out:"$OUT/Uninstall JOYRYX.exe" Setup.cs
node post.mjs "$OUT/Uninstall JOYRYX.exe" "Uninstall JOYRYX"
mcs $FLAGS $REFS $RES -resource:"$OUT/payload.zip",payload.zip -resource:"$OUT/Uninstall JOYRYX.exe",uninstaller.exe -out:"$OUT/JOYRYX-Setup-$VER.exe" Setup.cs
node post.mjs "$OUT/JOYRYX-Setup-$VER.exe" "JOYRYX Setup"

echo "4/4 Self-test: unpacking every file into a test folder"
TEST="$(mktemp -d)"; mono "$OUT/JOYRYX-Setup-$VER.exe" --selftest "$TEST/JOYRYX"
echo "Done: $OUT/JOYRYX-Setup-$VER.exe"
