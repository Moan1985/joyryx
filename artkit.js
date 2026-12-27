// Artwork helpers for the dashboard:
//  - tone(url): the main colors of a game's artwork, so the background gradients and text shading can follow it
//  - launcherIcons(...): the real app icons of the launchers installed on this PC, taken from their own .exe files
//    (or the Xbox app's own package images), saved as PNGs in JOYRYX's app-data folder
const fs = require('fs');
const path = require('path');
const { nativeImage, net, app } = require('electron');
const { execFile } = require('child_process');

// ---------- artwork tone ----------
const toneCache = new Map();
async function loadImage(url) {
  if (/^file:/i.test(url)) return nativeImage.createFromPath(decodeURIComponent(new URL(url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
  if (/^https:/i.test(url)) {
    const r = await net.fetch(url);
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) return null;
    return nativeImage.createFromBuffer(buf);
  }
  if (/^[A-Za-z]:[\\/]|^\//.test(url)) return nativeImage.createFromPath(url);
  return null;
}
// Average color (weighted toward colorful pixels), plus how bright the left side is, where the title and
// buttons sit, so the shading can be made stronger over bright art.
async function tone(url) {
  if (!url || typeof url !== 'string') return null;
  if (toneCache.has(url)) return toneCache.get(url);
  let out = null;
  try {
    const img = await loadImage(url);
    if (img && !img.isEmpty()) {
      const W = 48, small = img.resize({ width: W, quality: 'good' }), size = small.getSize(), px = small.toBitmap(); // BGRA
      let r = 0, g = 0, b = 0, wsum = 0, lumAll = 0, lumLeft = 0, nLeft = 0, n = 0;
      for (let y = 0; y < size.height; y++) for (let x = 0; x < size.width; x++) {
        const i = (y * size.width + x) * 4, B = px[i], G = px[i + 1], R = px[i + 2];
        const mx = Math.max(R, G, B), mn = Math.min(R, G, B), sat = mx ? (mx - mn) / mx : 0;
        const lum = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
        const w = 0.15 + sat * sat * 2 * (mx > 40 ? 1 : 0.2);
        r += R * w; g += G * w; b += B * w; wsum += w; lumAll += lum; n++;
        if (x < size.width * 0.5) { lumLeft += lum; nLeft++; }
      }
      if (n) {
        out = { r: Math.round(r / wsum), g: Math.round(g / wsum), b: Math.round(b / wsum), lum: +(lumAll / n).toFixed(3), leftLum: +(lumLeft / Math.max(1, nLeft)).toFixed(3) };
      }
    }
  } catch (e) { out = null; }
  if (toneCache.size > 300) toneCache.clear();
  toneCache.set(url, out);
  return out;
}

// ---------- launcher icons ----------
const ICON_PS = `
param([string]$jobsFile)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class JxIcon {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, IntPtr[] icons, int[] ids, uint count, uint flags);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr icon);
}
"@
$jobs = Get-Content -Raw -LiteralPath $jobsFile | ConvertFrom-Json
foreach ($j in $jobs) {
  try {
    $src = $j.src
    if ($j.appx) {
      $p = Get-AppxPackage -Name $j.appx | Select-Object -First 1
      if (-not $p) { continue }
      [xml]$m = Get-Content -Raw -LiteralPath (Join-Path $p.InstallLocation 'AppxManifest.xml')
      $ve = @($m.Package.Applications.Application)[0].VisualElements
      $logo = $ve.Square150x150Logo; if (-not $logo) { $logo = $ve.Square44x44Logo }
      if (-not $logo) { continue }
      $full = Join-Path $p.InstallLocation $logo
      $dir = Split-Path $full; $base = [IO.Path]::GetFileNameWithoutExtension($full); $ext = [IO.Path]::GetExtension($full)
      $best = Get-ChildItem -LiteralPath $dir -Filter ($base + '*' + $ext) | Sort-Object Length -Descending | Select-Object -First 1
      if ($best) { Copy-Item -LiteralPath $best.FullName -Destination $j.out -Force }
      continue
    }
    if (-not (Test-Path -LiteralPath $src)) { continue }
    $h = New-Object IntPtr[] 1; $ids = New-Object int[] 1
    $n = [JxIcon]::PrivateExtractIcons($src, 0, 256, 256, $h, $ids, 1, 0)
    if ($n -ge 1 -and $h[0] -ne [IntPtr]::Zero) {
      $ic = [System.Drawing.Icon]::FromHandle($h[0]); $bmp = $ic.ToBitmap()
      $bmp.Save($j.out, [System.Drawing.Imaging.ImageFormat]::Png)
      $bmp.Dispose(); $ic.Dispose(); [JxIcon]::DestroyIcon($h[0]) | Out-Null
    }
  } catch {}
}
'ok'
`;

const iconDir = () => path.join(app.getPath('userData'), 'launcher-icons');
const iconUrl = (f) => { try { return 'file:///' + f.replace(/\\/g, '/') + '?v=' + Math.round(fs.statSync(f).mtimeMs); } catch (e) { return null; } };
let iconRun = null;
// sources: { id: { exe } or { appx } }
function launcherIcons(sources, refresh) {
  if (iconRun && !refresh) return iconRun;
  iconRun = (async () => {
    const dir = iconDir(), out = {};
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    const jobs = [];
    for (const [id, s] of Object.entries(sources || {})) {
      if (!/^[a-z0-9]+$/.test(id) || !s) continue;
      const f = path.join(dir, id + '.png');
      let stale = !fs.existsSync(f) || refresh;
      if (!stale && s.exe) { try { stale = fs.statSync(s.exe).mtimeMs > fs.statSync(f).mtimeMs; } catch (e) {} }
      if (stale && (s.exe ? fs.existsSync(s.exe) : s.appx)) jobs.push({ id, src: s.exe || '', appx: s.appx || '', out: f });
    }
    if (jobs.length && process.platform === 'win32') {
      const tmp = path.join(require('os').tmpdir(), 'joyryx-icons');
      try {
        fs.mkdirSync(tmp, { recursive: true });
        fs.writeFileSync(path.join(tmp, 'icons.ps1'), ICON_PS);
        fs.writeFileSync(path.join(tmp, 'jobs.json'), JSON.stringify(jobs));
        await new Promise((resolve) => execFile('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(tmp, 'icons.ps1'), path.join(tmp, 'jobs.json')], { windowsHide: true, timeout: 45000 }, () => resolve()));
      } catch (e) {}
    }
    // If PowerShell couldn't make one, Electron's own (smaller) file icon is the fallback
    for (const j of jobs) {
      if (fs.existsSync(j.out) || !j.src) continue;
      try { const im = await app.getFileIcon(j.src, { size: 'large' }); if (im && !im.isEmpty()) fs.writeFileSync(j.out, im.toPNG()); } catch (e) {}
    }
    for (const id of Object.keys(sources || {})) { const f = path.join(dir, id + '.png'); if (fs.existsSync(f)) out[id] = iconUrl(f); }
    return out;
  })();
  return iconRun;
}

module.exports = { tone, launcherIcons, ICON_PS };
