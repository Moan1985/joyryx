// JOYRYX Setup: an animated, controller-friendly installer and uninstaller for JOYRYX.
// One source file. Built with -define:UNINSTALLER for the small uninstaller that the installer carries.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.IO;
using System.IO.Compression;
using System.Media;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("JOYRYX Setup")]
[assembly: AssemblyProduct("JOYRYX")]
[assembly: AssemblyCompany("Moan1985")]
[assembly: AssemblyCopyright("JOYRYX contributors, GPL-3.0")]
[assembly: AssemblyVersion("0.3.11.0")]
[assembly: AssemblyFileVersion("0.3.11.0")]

namespace JoyryxSetup
{
    static class Info
    {
        public const string Version = "0.3.11";
        public const string AppExe = "JOYRYX.exe";
        public const string UninstallExe = "Uninstall JOYRYX.exe";
        public const string ListFile = "uninstall.dat";
        public const string RegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\io.github.moan1985.joyryx";
        public static string DefaultDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "JOYRYX"); } }
    }

    static class Res
    {
        static readonly Assembly A = Assembly.GetExecutingAssembly();
        public static bool Has(string n) { foreach (var x in A.GetManifestResourceNames()) if (x == n) return true; return false; }
        public static Stream Open(string n) { return A.GetManifestResourceStream(n); }
        public static Bitmap Img(string n)
        {
            using (var s = Open(n)) using (var b = new Bitmap(s))
            {
                var o = new Bitmap(b.Width, b.Height, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
                using (var g = Graphics.FromImage(o)) g.DrawImage(b, new Rectangle(0, 0, b.Width, b.Height));
                return o;
            }
        }
        public static byte[] Bytes(string n) { using (var s = Open(n)) using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); } }
    }

    static class Ease
    {
        public static float C(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
        public static float Seg(float t, float a, float b) { return C((t - a) / (b - a)); }
        public static float Out(float v) { v = C(v); return 1 - (1 - v) * (1 - v) * (1 - v); }
        public static float InOut(float v) { v = C(v); return v < 0.5f ? 4 * v * v * v : 1 - (float)Math.Pow(-2 * v + 2, 3) / 2; }
        public static float Back(float v) { v = C(v); const float c1 = 1.70158f, c3 = c1 + 1; return 1 + c3 * (float)Math.Pow(v - 1, 3) + c1 * (float)Math.Pow(v - 1, 2); }
        public static float L(float a, float b, float t) { return a + (b - a) * t; }
    }

    // ------------------------------------------------------------------ install / uninstall work
    class Job
    {
        public volatile bool Done, Failed;
        public volatile string Status = "", File = "", Error = "";
        public long Total = 1, Bytes;
        public string Dir;
        public bool Desktop = true, StartMenu = true;
        // what was happening at each point, so the screen can tell the story at the pace it shows it
        public readonly List<KeyValuePair<long, string[]>> Marks = new List<KeyValuePair<long, string[]>>();
        void Mark(string status, string file) { lock (Marks) Marks.Add(new KeyValuePair<long, string[]>(Interlocked.Read(ref Bytes), new[] { status, file })); Status = status; File = file; }
        public string[] At(double frac)
        {
            long b = (long)(frac * Total); string[] r = new[] { Status, File };
            lock (Marks) { if (Marks.Count == 0) return r; r = Marks[0].Value; foreach (var m in Marks) { if (m.Key <= b) r = m.Value; else break; } }
            return r;
        }

        public void RunInstall()
        {
            try
            {
                Status = "Getting ready";
                StopJoyryx();
                using (var zs = Res.Open("payload.zip"))
                using (var zip = new ZipArchive(zs, ZipArchiveMode.Read))
                {
                    long total = 0; foreach (var e in zip.Entries) total += e.Length; Total = Math.Max(1, total);
                    try
                    {
                        var root = Path.GetPathRoot(Path.GetFullPath(Dir));
                        var free = new DriveInfo(root).AvailableFreeSpace;
                        if (free < total + 50L * 1024 * 1024) throw new IOException("There isn't enough free space on " + root + ". JOYRYX needs about " + (total / 1048576 + 50) + " MB.");
                    }
                    catch (IOException) { throw; }
                    catch (Exception) { }
                    Directory.CreateDirectory(Dir);
                    var list = new List<string>();
                    var full = Path.GetFullPath(Dir).TrimEnd('\\', '/') + Path.DirectorySeparatorChar;
                    var buf = new byte[1 << 20];
                    foreach (var e in zip.Entries)
                    {
                        var rel = e.FullName.Replace('/', Path.DirectorySeparatorChar);
                        var dest = Path.GetFullPath(Path.Combine(Dir, rel));
                        if (!dest.StartsWith(full, StringComparison.OrdinalIgnoreCase)) continue;
                        if (e.FullName.EndsWith("/")) { Directory.CreateDirectory(dest); continue; }
                        Mark(StatusFor(e.FullName), e.FullName);
                        Directory.CreateDirectory(Path.GetDirectoryName(dest));
                        long before = Interlocked.Read(ref Bytes);
                        for (int attempt = 0; ; attempt++)
                        {
                            try
                            {
                                using (var src = e.Open())
                                using (var dst = new FileStream(dest, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16))
                                {
                                    int n; while ((n = src.Read(buf, 0, buf.Length)) > 0) { dst.Write(buf, 0, n); Interlocked.Add(ref Bytes, n); }
                                }
                                break;
                            }
                            catch (IOException) when (attempt < 8) { Interlocked.Exchange(ref Bytes, before); Thread.Sleep(500); StopJoyryx(); }
                        }
                        list.Add(e.FullName);
                    }
                    Mark("Finishing up", "");
                    System.IO.File.WriteAllLines(Path.Combine(Dir, Info.ListFile), list.ToArray());
                }
                if (Res.Has("uninstaller.exe")) System.IO.File.WriteAllBytes(Path.Combine(Dir, Info.UninstallExe), Res.Bytes("uninstaller.exe"));
                Register();
                var exe = Path.Combine(Dir, Info.AppExe);
                if (Desktop) Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "JOYRYX.lnk"), exe);
                if (StartMenu) Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "JOYRYX.lnk"), exe);
                Interlocked.Exchange(ref Bytes, Total);
                Done = true;
            }
            catch (Exception ex) { Error = Friendly(ex); Failed = true; }
        }

        public void RunUninstall()
        {
            try
            {
                Status = "Closing JOYRYX";
                StopJoyryx();
                var listPath = Path.Combine(Dir, Info.ListFile);
                var files = System.IO.File.Exists(listPath) ? System.IO.File.ReadAllLines(listPath) : new string[0];
                Total = Math.Max(1, files.Length);
                var full = Path.GetFullPath(Dir).TrimEnd('\\', '/') + Path.DirectorySeparatorChar;
                var dirs = new HashSet<string>();
                Status = "Removing JOYRYX";
                foreach (var f in files)
                {
                    var p = Path.GetFullPath(Path.Combine(Dir, f.Replace('/', Path.DirectorySeparatorChar)));
                    if (p.StartsWith(full, StringComparison.OrdinalIgnoreCase))
                    {
                        if ((Bytes & 7) == 0) Mark("Removing JOYRYX", f);
                        for (int i = 0; i < 4; i++) { try { if (System.IO.File.Exists(p)) System.IO.File.Delete(p); break; } catch { Thread.Sleep(300); } }
                        var d = Path.GetDirectoryName(p);
                        while (d != null && d.Length > full.Length - 1 && d.StartsWith(full, StringComparison.OrdinalIgnoreCase)) { dirs.Add(d); d = Path.GetDirectoryName(d); }
                    }
                    Interlocked.Increment(ref Bytes);
                }
                // JOYRYX's own RetroArch and PCSX2 (downloaded on first use into the emulators folder) go too.
                // Saves and memory cards are in Documents\JOYRYX ROMs\saves, so they stay.
                var emu = Path.Combine(Dir, "emulators");
                if (Directory.Exists(emu))
                {
                    Status = "Removing JOYRYX's emulators"; File = "emulators";
                    for (int i = 0; i < 4; i++)
                    {
                        try
                        {
                            foreach (var f in Directory.GetFiles(emu, "*", SearchOption.AllDirectories)) { try { System.IO.File.SetAttributes(f, FileAttributes.Normal); } catch { } }
                            Directory.Delete(emu, true); break;
                        }
                        catch { Thread.Sleep(400); }
                    }
                }
                var ordered = new List<string>(dirs); ordered.Sort((a, b) => b.Length.CompareTo(a.Length));
                foreach (var d in ordered) { try { if (Directory.Exists(d) && Directory.GetFileSystemEntries(d).Length == 0) Directory.Delete(d); } catch { } }
                try { System.IO.File.Delete(listPath); } catch { }
                Status = "Tidying up"; File = "";
                foreach (var lnk in new[] { Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "JOYRYX.lnk"), Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "JOYRYX.lnk") })
                    try { if (System.IO.File.Exists(lnk)) System.IO.File.Delete(lnk); } catch { }
                try { Registry.CurrentUser.DeleteSubKeyTree(Info.RegKey, false); } catch { }
                try
                {
                    using (var run = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
                        if (run != null) foreach (var name in new[] { "JOYRYX" })
                            { var v = run.GetValue(name) as string; if (v != null && v.IndexOf(Dir, StringComparison.OrdinalIgnoreCase) >= 0) run.DeleteValue(name, false); }
                }
                catch { }
                Interlocked.Exchange(ref Bytes, Total);
                Done = true;
            }
            catch (Exception ex) { Error = Friendly(ex); Failed = true; }
        }

        static string StatusFor(string n)
        {
            n = n.ToLowerInvariant();
            if (n.Contains("emulator/data/cores")) return "Adding the retro consoles";
            if (n.Contains("emulator/")) return "Setting up JOYRYX Retro";
            if (n.Contains("/retro/")) return "Setting up JOYRYX Retro";
            if (n.Contains("/ui/")) return "Building your dashboard";
            if (n.Contains("addons")) return "Adding add-ons";
            if (n.StartsWith("locales/")) return "Adding languages";
            if (n.Contains("resources/app/")) return "Installing JOYRYX";
            if (n == "joyryx.exe" || n.EndsWith(".dll") || n.EndsWith(".pak") || n.EndsWith(".bin") || n.EndsWith(".dat")) return "Installing the JOYRYX engine";
            return "Copying files";
        }

        static string Friendly(Exception ex)
        {
            if (ex is UnauthorizedAccessException) return "Windows didn't let Setup write to that folder. Try the default folder, or close JOYRYX if it's open, then try again.";
            if (ex is IOException) return ex.Message;
            return "Something unexpected happened: " + ex.Message;
        }

        static void StopJoyryx()
        {
            try { foreach (var p in Process.GetProcessesByName("JOYRYX")) { try { p.Kill(); p.WaitForExit(3000); } catch { } } } catch { }
        }

        void Register()
        {
            try
            {
                using (var k = Registry.CurrentUser.CreateSubKey(Info.RegKey))
                {
                    var un = Path.Combine(Dir, Info.UninstallExe);
                    k.SetValue("DisplayName", "JOYRYX");
                    k.SetValue("DisplayVersion", Info.Version);
                    k.SetValue("Publisher", "Moan1985");
                    k.SetValue("DisplayIcon", Path.Combine(Dir, Info.AppExe) + ",0");
                    k.SetValue("InstallLocation", Dir);
                    k.SetValue("UninstallString", "\"" + un + "\"");
                    k.SetValue("URLInfoAbout", "https://github.com/Moan1985/joyryx");
                    k.SetValue("EstimatedSize", (int)(Total / 1024), RegistryValueKind.DWord);
                    k.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                }
            }
            catch { }
        }

        static void Shortcut(string lnk, string target)
        {
            try
            {
                var t = Type.GetTypeFromProgID("WScript.Shell"); if (t == null) return;
                var sh = Activator.CreateInstance(t);
                var s = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, sh, new object[] { lnk });
                var st = s.GetType();
                st.InvokeMember("TargetPath", BindingFlags.SetProperty, null, s, new object[] { target });
                st.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, s, new object[] { Path.GetDirectoryName(target) });
                st.InvokeMember("IconLocation", BindingFlags.SetProperty, null, s, new object[] { target + ",0" });
                st.InvokeMember("Description", BindingFlags.SetProperty, null, s, new object[] { "JOYRYX: your PC, now a console" });
                st.InvokeMember("Save", BindingFlags.InvokeMethod, null, s, null);
            }
            catch { }
        }
    }

    // ------------------------------------------------------------------ the animated scene
    class Particle { public float X, Y, VX, VY, Size, Age, Life, Seed; public int Kind; }
    class Btn { public string Id, Label; public RectangleF R; public bool Primary; public bool Ghost; }

    enum Phase { Intro, Working, Finish, Error }

    class Scene
    {
        public const float W = 960, H = 560;
        public bool Uninstall;
        public Phase Phase = Phase.Intro;
        public float TPhase;            // time the current phase started
        public float Shown;             // eased progress 0..1
        public Job Job;
        public bool Options, ControllerSeen, FocusVisible;
        public int Focus;
        public string Hover;
        public List<Btn> Buttons = new List<Btn>();
        public string FinishHoldReason;
        public float FinishReadyAt = -1;
        readonly Random rnd = new Random(7);
        readonly List<Particle> parts = new List<Particle>();
        Bitmap rays2, bg, symbol, symbolGlow, wordmark, lockup, lockWord, lockupGlow, glowEmber, glowWhite, glowMagenta, spark, rays;
        readonly Dictionary<string, Font> fonts = new Dictionary<string, Font>();
        readonly ImageAttributes ia = new ImageAttributes();
        readonly ColorMatrix cm = new ColorMatrix();
        Bitmap symbolGlowHalf;
        float lastT; Bitmap layer; Graphics layerG; float layerT = -1;
        public float Scale = 1;

        static readonly Color Ember = Color.FromArgb(255, 101, 66);
        static readonly Color EmberLight = Color.FromArgb(255, 168, 110);
        static readonly Color Cream = Color.FromArgb(255, 245, 237);
        static readonly Color Dim = Color.FromArgb(176, 160, 158);

        public Scene(float scale)
        {
            Scale = scale;
            symbol = Res.Img("symbol.png"); symbolGlow = Res.Img("symbol_glow.png"); wordmark = Res.Img("wordmark.png"); lockup = Res.Img("lockup.png"); lockWord = Res.Img("lock_word.png"); lockupGlow = Res.Img("lockup_glow.png");
            glowEmber = Res.Img("glow_ember.png"); glowWhite = Res.Img("glow_white.png"); glowMagenta = Res.Img("glow_magenta.png");
            spark = Res.Img("spark.png"); rays = Res.Img("rays.png"); rays2 = Res.Img("rays2.png");
            BuildBackground();
            for (int i = 0; i < 55; i++) parts.Add(Ambient(true));
        }

        // fonts with fallbacks, cached
        Font F(string key, float size, FontStyle st, params string[] names)
        {
            Font f; var k = key + size + st;
            if (fonts.TryGetValue(k, out f)) return f;
            foreach (var n in names)
            {
                try { var ff = new FontFamily(n); if (ff.Name.Equals(n, StringComparison.OrdinalIgnoreCase) && ff.IsStyleAvailable(st)) { f = new Font(ff, size, st, GraphicsUnit.Pixel); break; } } catch { }
            }
            if (f == null) f = new Font(FontFamily.GenericSansSerif, size, st, GraphicsUnit.Pixel);
            fonts[k] = f; return f;
        }
        Font Head(float s)
        {
            Font f; var k = "head" + s;
            if (fonts.TryGetValue(k, out f)) return f;
            try { var ff = new FontFamily("Segoe UI Black"); if (ff.Name == "Segoe UI Black") f = new Font(ff, s, FontStyle.Regular, GraphicsUnit.Pixel); } catch { }
            if (f == null) f = F("h", s, FontStyle.Bold, "Segoe UI", "DejaVu Sans");
            fonts[k] = f; return f;
        }
        Font Body(float s) { return F("b", s, FontStyle.Regular, "Segoe UI", "DejaVu Sans"); }
        Font Semi(float s) { return F("s", s, FontStyle.Bold, "Segoe UI Semibold", "Segoe UI", "DejaVu Sans"); }
        Font Num(float s) { return F("n", s, FontStyle.Bold, "Bahnschrift", "Segoe UI", "DejaVu Sans"); }

        void BuildBackground()
        {
            int w = (int)Math.Ceiling(W * Scale), h = (int)Math.Ceiling(H * Scale);
            bg = new Bitmap(w, h, PixelFormat.Format32bppPArgb);
            using (var g = Graphics.FromImage(bg))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias; g.ScaleTransform(Scale, Scale);
                using (var b = new LinearGradientBrush(new RectangleF(0, 0, W, H), Color.FromArgb(24, 14, 20), Color.FromArgb(9, 7, 11), 70f)) g.FillRectangle(b, 0, 0, W, H);
                using (var p = new Pen(Color.FromArgb(14, 255, 101, 66), 18))
                    for (float x = -H; x < W + H; x += 46) g.DrawLine(p, x, H, x + H * 0.9f, 0);
                using (var path = new GraphicsPath())
                {
                    path.AddEllipse(-W * 0.25f, -H * 0.45f, W * 1.5f, H * 1.9f);
                    using (var pb = new PathGradientBrush(path)) { pb.CenterColor = Color.FromArgb(0, 0, 0, 0); pb.SurroundColors = new[] { Color.FromArgb(200, 4, 3, 6) }; pb.FocusScales = new PointF(0.55f, 0.5f); g.FillRectangle(pb, 0, 0, W, H); }
                }
                using (var p = new Pen(Color.FromArgb(40, 255, 140, 100), 1)) g.DrawRectangle(p, 0.5f, 0.5f, W - 1, H - 1);
            }
        }

        Particle Ambient(bool anywhere)
        {
            return new Particle
            {
                X = (float)rnd.NextDouble() * W,
                Y = anywhere ? (float)rnd.NextDouble() * H : H + 10,
                VX = (float)(rnd.NextDouble() - 0.5) * 8,
                VY = -(8 + (float)rnd.NextDouble() * 22),
                Size = 1.2f + (float)rnd.NextDouble() * 2.8f,
                Life = 6 + (float)rnd.NextDouble() * 8,
                Age = anywhere ? (float)rnd.NextDouble() * 6 : 0,
                Seed = (float)rnd.NextDouble() * 10,
                Kind = 0
            };
        }

        public void Burst(float x, float y, int n)
        {
            for (int i = 0; i < n; i++)
            {
                var a = rnd.NextDouble() * Math.PI * 2; var sp = 120 + rnd.NextDouble() * 480;
                parts.Add(new Particle { X = x, Y = y, VX = (float)(Math.Cos(a) * sp), VY = (float)(Math.Sin(a) * sp), Size = 1.5f + (float)rnd.NextDouble() * 3.5f, Life = 0.9f + (float)rnd.NextDouble() * 1.3f, Seed = (float)rnd.NextDouble() * 10, Kind = 1 });
            }
        }

        void Sparks(float x, float y, float dt)
        {
            int n = (int)(dt * 70 + rnd.NextDouble());
            for (int i = 0; i < n; i++)
                parts.Add(new Particle { X = x, Y = y + (float)(rnd.NextDouble() - 0.5) * 6, VX = -(20 + (float)rnd.NextDouble() * 90), VY = (float)(rnd.NextDouble() - 0.7) * 70, Size = 1 + (float)rnd.NextDouble() * 2, Life = 0.5f + (float)rnd.NextDouble() * 0.7f, Seed = (float)rnd.NextDouble(), Kind = 2 });
        }

        public void Update(float t)
        {
            float dt = Math.Min(0.05f, Math.Max(0, t - lastT)); lastT = t;
            // progress easing
            if (Job != null)
            {
                float target = (float)((double)Interlocked.Read(ref Job.Bytes) / Job.Total);
                if (Job.Done) target = 1;
                float maxStep = dt * (Uninstall ? 0.3f : 0.12f);   // at least ~8 s for an install (about 3 s to remove), so the show isn't over in a blink
                Shown += Math.Min(maxStep, Math.Max(0, target - Shown) * Math.Min(1, dt * 6));
                if (Job.Done && target - Shown < 0.004f) Shown = 1;
            }
            for (int i = parts.Count - 1; i >= 0; i--)
            {
                var p = parts[i]; p.Age += dt;
                if (p.Kind == 0) { p.X += (p.VX + (float)Math.Sin((t + p.Seed) * 0.9) * 6) * dt; p.Y += p.VY * dt; }
                else { p.VX *= (float)Math.Pow(p.Kind == 1 ? 0.12 : 0.3, dt); p.VY = p.VY * (float)Math.Pow(p.Kind == 1 ? 0.12 : 0.3, dt) + (p.Kind == 1 ? 40 : 10) * dt; p.X += p.VX * dt; p.Y += p.VY * dt; }
                if (p.Age > p.Life || p.Y < -20) { if (p.Kind == 0) parts[i] = Ambient(false); else parts.RemoveAt(i); }
            }
            if (Phase == Phase.Working)
            {
                var head = BarHead(); if (t - TPhase > 1.1f && Shown > 0.01f && Shown < 0.999f) Sparks(head.X, head.Y, dt);
            }
        }

        // ---------------------------------------------------------- drawing helpers
        // ---- the frame cache: every picture is drawn once at its exact size on screen (and its see-through
        // level), then copied pixel for pixel each frame. Scaling and fading pictures every frame is what
        // made the animation stutter.
        class Cached { public Bitmap Bmp; public long Key; public LinkedListNode<long> Node; }
        readonly Dictionary<long, Cached> cache = new Dictionary<long, Cached>();
        readonly LinkedList<long> lru = new LinkedList<long>();
        readonly Dictionary<Bitmap, int> ids = new Dictionary<Bitmap, int>();
        long cachePixels; const long CacheBudget = 34L * 1000 * 1000;
        int IdOf(Bitmap b) { int i; if (!ids.TryGetValue(b, out i)) { i = ids.Count + 1; ids[b] = i; } return i; }
        static int Q(float px) { int v = (int)Math.Round(px); return v > 240 ? (v + 2) / 4 * 4 : v > 60 ? (v + 1) / 2 * 2 : v; }
        Bitmap Variant(Bitmap src, int w, int h, int aq)
        {
            long key = ((long)IdOf(src) << 44) | ((long)w << 28) | ((long)h << 12) | (long)aq;
            Cached c;
            if (cache.TryGetValue(key, out c)) { lru.Remove(c.Node); lru.AddFirst(c.Node); return c.Bmp; }
            var bmp = new Bitmap(Math.Max(1, w), Math.Max(1, h), PixelFormat.Format32bppPArgb);
            using (var g = Graphics.FromImage(bmp))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.CompositingQuality = CompositingQuality.HighQuality;
                if (aq >= 48 && w == src.Width && h == src.Height) g.DrawImageUnscaled(src, 0, 0);
                else { cm.Matrix33 = aq / 48f; ia.SetColorMatrix(cm); g.DrawImage(src, new Rectangle(0, 0, w, h), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, ia); }
            }
            c = new Cached { Bmp = bmp, Key = key, Node = lru.AddFirst(key) };
            cache[key] = c; cachePixels += (long)w * h;
            while (cachePixels > CacheBudget && lru.Count > 1)
            {
                var last = lru.Last.Value; lru.RemoveLast(); Cached old;
                if (cache.TryGetValue(last, out old)) { cache.Remove(last); cachePixels -= (long)old.Bmp.Width * old.Bmp.Height; old.Bmp.Dispose(); }
            }
            return bmp;
        }
        // copy a ready picture to the screen at a device pixel, ignoring the scale transform
        static void Blit(Graphics g, Bitmap b, int x, int y)
        {
            var st = g.Save(); g.ResetTransform();
            g.DrawImage(b, new Rectangle(x, y, b.Width, b.Height), 0, 0, b.Width, b.Height, GraphicsUnit.Pixel);
            g.Restore(st);
        }
        void Sprite(Graphics g, Bitmap b, float cx, float cy, float w, float h, float alpha)
        {
            if (alpha <= 0.012f || w < 0.5f || h < 0.5f) return;
            int dw = Q(w * Scale), dh = Q(h * Scale);
            if (dw < 1 || dh < 1) return;
            // big soft glows fade in fewer, bigger steps, so fewer new pictures are made mid-animation
            long area = (long)dw * dh; int steps = area > 250000 ? 12 : area > 40000 ? 24 : 48;
            int aq = Math.Max(1, Math.Min(48, (int)Math.Round(Math.Min(1, alpha) * steps) * (48 / steps)));
            var v = Variant(b, dw, dh, aq);
            Blit(g, v, (int)Math.Round(cx * Scale - dw / 2f), (int)Math.Round(cy * Scale - dh / 2f));
        }
        // something that's changing size: drawn straight from its picture (a new cached size every frame would be slower)
        void SpriteLive(Graphics g, Bitmap b, float cx, float cy, float w, float h, float alpha)
        {
            if (alpha <= 0.012f || w < 0.5f || h < 0.5f) return;
            var dest = new[] { new PointF(cx - w / 2, cy - h / 2), new PointF(cx + w / 2, cy - h / 2), new PointF(cx - w / 2, cy + h / 2) };
            if (alpha >= 0.99f) g.DrawImage(b, dest, new RectangleF(0, 0, b.Width, b.Height), GraphicsUnit.Pixel);
            else { cm.Matrix33 = alpha; ia.SetColorMatrix(cm); g.DrawImage(b, dest, new RectangleF(0, 0, b.Width, b.Height), GraphicsUnit.Pixel, ia); }
        }
        // very soft glows can change size in coarse steps without anyone seeing it
        void SpriteSoft(Graphics g, Bitmap b, float cx, float cy, float w, float h, float alpha)
        {
            float k = 24 / Scale; Sprite(g, b, cx, cy, (float)Math.Round(w / k) * k, (float)Math.Round(h / k) * k, alpha);
        }
        // a soft white flash, drawn as vectors (a big fading picture would be too slow to make every frame)
        void Flash(Graphics g, float cx, float cy, float size, float a)
        {
            if (a <= 0.01f) return;
            float r = size / 2; var sm = g.SmoothingMode; g.SmoothingMode = SmoothingMode.None; // faint edges don't need smoothing
            foreach (var k in new[] { 1f, 0.7f, 0.46f, 0.26f })
                using (var b = new SolidBrush(Color.FromArgb((int)(255 * Ease.C(a * 0.18f)), 255, 236, 222))) g.FillEllipse(b, cx - r * k, cy - r * k, r * k * 2, r * k * 2);
            g.SmoothingMode = sm;
        }

        static bool bobOn(bool b) { return b; }
        static Color A(Color c, float a) { return Color.FromArgb((int)(Ease.C(a) * c.A), c.R, c.G, c.B); }

        // text is drawn once into a picture (per string, font, colour and spacing) and then copied each frame
        class TextPic { public Bitmap Bmp; public float W; }
        readonly Dictionary<string, TextPic> texts = new Dictionary<string, TextPic>();
        static readonly Bitmap measureBmp = new Bitmap(1, 1);
        static readonly Graphics measureG = Graphics.FromImage(measureBmp);
        TextPic MakeText(string s, Font f, Color rgb, float spacing, float wrapW)
        {
            var key = s + "\u0001" + f.Name + f.Size + (int)f.Style + "\u0001" + rgb.ToArgb() + "\u0001" + spacing + "\u0001" + wrapW;
            TextPic tp; if (texts.TryGetValue(key, out tp)) return tp;
            if (texts.Count > 900) { foreach (var v in texts.Values) v.Bmp.Dispose(); texts.Clear(); }
            float w, h;
            if (wrapW > 0) { var sz = measureG.MeasureString(s, f, new SizeF(wrapW, 2000), StringFormat.GenericTypographic); w = wrapW; h = sz.Height; }
            else if (spacing <= 0) { var sz = measureG.MeasureString(s, f, PointF.Empty, StringFormat.GenericTypographic); w = sz.Width; h = sz.Height; }
            else { w = 0; foreach (var ch in s) w += (ch == ' ' ? f.Size * 0.33f : measureG.MeasureString(ch.ToString(), f, PointF.Empty, StringFormat.GenericTypographic).Width) + spacing; w -= spacing; h = f.Size * 1.4f; }
            int pad = 2, bw = (int)Math.Ceiling((w + pad * 2) * Scale) + 2, bh = (int)Math.Ceiling((h + pad * 2) * Scale) + 2;
            var bmp = new Bitmap(Math.Max(1, bw), Math.Max(1, bh), PixelFormat.Format32bppPArgb);
            using (var g = Graphics.FromImage(bmp))
            using (var br = new SolidBrush(Color.FromArgb(255, rgb)))
            {
                g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit; g.ScaleTransform(Scale, Scale);
                if (wrapW > 0) using (var sf = new StringFormat(StringFormat.GenericTypographic) { Trimming = StringTrimming.EllipsisWord }) g.DrawString(s, f, br, new RectangleF(pad, pad, wrapW, h + 2), sf);
                else if (spacing <= 0) g.DrawString(s, f, br, pad, pad, StringFormat.GenericTypographic);
                else { float px = pad; foreach (var ch in s) { if (ch != ' ') g.DrawString(ch.ToString(), f, br, px, pad, StringFormat.GenericTypographic); px += (ch == ' ' ? f.Size * 0.33f : measureG.MeasureString(ch.ToString(), f, PointF.Empty, StringFormat.GenericTypographic).Width) + spacing; } }
            }
            tp = new TextPic { Bmp = bmp, W = w }; texts[key] = tp; return tp;
        }
        void Text(Graphics g, string s, Font f, Color c, float x, float y, int align, float spacing = 0)
        {
            if (c.A < 3 || string.IsNullOrEmpty(s)) return;
            var tp = MakeText(s, f, Color.FromArgb(255, c), spacing, 0);
            float lx = align == 0 ? x : align == 1 ? x - tp.W / 2 : x - tp.W;
            int aq = Math.Max(1, Math.Min(48, (int)Math.Round(c.A / 255f * 48)));
            var bmp = aq >= 48 ? tp.Bmp : Variant(tp.Bmp, tp.Bmp.Width, tp.Bmp.Height, aq);
            Blit(g, bmp, (int)Math.Round((lx - 2) * Scale), (int)Math.Round((y - 2) * Scale));
        }
        void TextOld(Graphics g, string s, Font f, Color c, float x, float y, int align, float spacing = 0)
        {
            if (c.A == 0) return;
            using (var b = new SolidBrush(c))
            {
                if (spacing <= 0)
                {
                    var sz = g.MeasureString(s, f, PointF.Empty, StringFormat.GenericTypographic);
                    float sx = align == 0 ? x : align == 1 ? x - sz.Width / 2 : x - sz.Width;
                    g.DrawString(s, f, b, sx, y, StringFormat.GenericTypographic);
                    return;
                }
                float total = 0; var ws = new float[s.Length];
                for (int i = 0; i < s.Length; i++) { ws[i] = s[i] == ' ' ? f.Size * 0.33f : g.MeasureString(s[i].ToString(), f, PointF.Empty, StringFormat.GenericTypographic).Width; total += ws[i] + (i < s.Length - 1 ? spacing : 0); }
                float px = align == 0 ? x : align == 1 ? x - total / 2 : x - total;
                for (int i = 0; i < s.Length; i++) { if (s[i] != ' ') g.DrawString(s[i].ToString(), f, b, px, y, StringFormat.GenericTypographic); px += ws[i] + spacing; }
            }
        }

        void Wrapped(Graphics g, string s, Font f, Color c, RectangleF r)
        {
            if (c.A < 3 || string.IsNullOrEmpty(s)) return;
            var tp = MakeText(s, f, Color.FromArgb(255, c), 0, r.Width);
            int aq = Math.Max(1, Math.Min(48, (int)Math.Round(c.A / 255f * 48)));
            var bmp = aq >= 48 ? tp.Bmp : Variant(tp.Bmp, tp.Bmp.Width, tp.Bmp.Height, aq);
            Blit(g, bmp, (int)Math.Round((r.X - 2) * Scale), (int)Math.Round((r.Y - 2) * Scale));
        }
        void WrappedOld(Graphics g, string s, Font f, Color c, RectangleF r)
        {
            using (var b = new SolidBrush(c)) using (var sf = new StringFormat(StringFormat.GenericTypographic) { Trimming = StringTrimming.EllipsisWord })
                g.DrawString(s, f, b, r, sf);
        }

        static GraphicsPath Round(RectangleF r, float rad)
        {
            var p = new GraphicsPath(); float d = rad * 2;
            if (d > r.Height) d = r.Height; if (d > r.Width) d = r.Width;
            p.AddArc(r.X, r.Y, d, d, 180, 90); p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); p.AddArc(r.X, r.Bottom - d, d, d, 90, 90); p.CloseFigure(); return p;
        }

        void Button(Graphics g, string id, string label, RectangleF r, bool primary, float alpha, float t)
        {
            if (alpha <= 0.01f) return;
            Buttons.Add(new Btn { Id = id, Label = label, R = r, Primary = primary });
            int idx = Buttons.Count - 1;
            bool hov = Hover == id, foc = FocusVisible && Focus == idx;
            float lift = (hov || foc) ? 1 : 0;
            if (primary)
            {
                float pulse = 0.55f + 0.45f * (float)Math.Sin(t * 2.6);
                Sprite(g, glowEmber, r.X + r.Width / 2, r.Y + r.Height / 2 + 4, r.Width * 1.5f, r.Height * 3.0f, alpha * (0.35f + 0.25f * pulse + 0.25f * lift));
                using (var path = Round(r, r.Height / 2))
                {
                    using (var b = new LinearGradientBrush(r, A(lift > 0 ? EmberLight : Color.FromArgb(255, 128, 84), alpha), A(Color.FromArgb(232, 70, 48), alpha), 0f)) g.FillPath(b, path);
                    // moving sheen
                    var sx = r.X - 60 + ((t * 0.45f) % 1.6f) * (r.Width + 120) / 1.0f;
                    var old = g.Clip; g.SetClip(path, CombineMode.Intersect);
                    using (var sb = new LinearGradientBrush(new RectangleF(sx - 40, r.Y, 80, r.Height), Color.FromArgb(0, 255, 255, 255), Color.FromArgb((int)(70 * alpha), 255, 255, 255), 0f))
                    { sb.SetBlendTriangularShape(0.5f); g.FillRectangle(sb, sx - 40, r.Y, 80, r.Height); }
                    g.Clip = old;
                    using (var p = new Pen(A(Color.FromArgb(255, 255, 210, 180), alpha * 0.5f), 1)) g.DrawPath(p, path);
                }
                Text(g, label, Semi(17), A(Color.FromArgb(255, 26, 10, 8), alpha), r.X + r.Width / 2, r.Y + r.Height / 2 - 11, 1);
            }
            else
            {
                using (var path = Round(r, r.Height / 2))
                {
                    using (var b = new SolidBrush(A(Color.FromArgb(lift > 0 ? 40 : 18, 255, 245, 237), alpha))) g.FillPath(b, path);
                    using (var p = new Pen(A(Color.FromArgb(lift > 0 ? 150 : 70, 255, 245, 237), alpha), 1.2f)) g.DrawPath(p, path);
                }
                Text(g, label, Semi(16), A(Cream, alpha), r.X + r.Width / 2, r.Y + r.Height / 2 - 10.5f, 1);
            }
            if (foc)
                using (var path = Round(new RectangleF(r.X - 5, r.Y - 5, r.Width + 10, r.Height + 10), (r.Height + 10) / 2))
                using (var p = new Pen(A(Cream, alpha * (0.6f + 0.4f * (float)Math.Sin(t * 5))), 2)) g.DrawPath(p, path);
        }

        void LinkText(Graphics g, string id, string label, float x, float y, Font f, float alpha)
        {
            var sz = g.MeasureString(label, f, PointF.Empty, StringFormat.GenericTypographic);
            var r = new RectangleF(x, y - 3, sz.Width, sz.Height + 6);
            Buttons.Add(new Btn { Id = id, Label = label, R = r, Ghost = true });
            bool hov = Hover == id || (FocusVisible && Focus == Buttons.Count - 1);
            Text(g, label, f, A(hov ? EmberLight : Ember, alpha), x, y, 0);
            using (var p = new Pen(A(Ember, alpha * (hov ? 0.9f : 0.45f)), 1)) g.DrawLine(p, x, y + sz.Height + 1, x + sz.Width, y + sz.Height + 1);
        }

        // ---------------------------------------------------------- warming the cache
        Bitmap scratch; Graphics scratchG;
        public void Warm(Phase ph, float pt, float shown, float now)
        {
            if (scratch == null) { scratch = new Bitmap((int)Math.Ceiling(W * Scale), (int)Math.Ceiling(H * Scale), PixelFormat.Format32bppPArgb); scratchG = Graphics.FromImage(scratch); }
            var keepPh = Phase; var keepT = TPhase; var keepShown = Shown; var keepBtns = new List<Btn>(Buttons); var keepOpt = Options;
            Phase = ph; TPhase = now - pt; Shown = shown; Options = false;
            try { Draw(scratchG, now); } catch { }
            Phase = keepPh; TPhase = keepT; Shown = keepShown; Buttons.Clear(); Buttons.AddRange(keepBtns); Options = keepOpt;
        }

        // ---------------------------------------------------------- the frame
        public void Draw(Graphics g, float t)
        {
            Buttons.Clear();
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            g.InterpolationMode = InterpolationMode.Bilinear;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.CompositingQuality = CompositingQuality.HighSpeed;
            g.ResetTransform();
            float fadeIn = Ease.Seg(t, 0, 0.7f);
            if (layer == null || t - layerT >= 0.05f || t < layerT)
            {
                if (layer == null) { layer = new Bitmap(bg.Width, bg.Height, PixelFormat.Format32bppPArgb); layerG = Graphics.FromImage(layer); }
                layerT = t;
                layerG.CompositingMode = CompositingMode.SourceCopy; layerG.DrawImageUnscaled(bg, 0, 0); layerG.CompositingMode = CompositingMode.SourceOver;
                Sprite(layerG, glowEmber, 300 + 120 * (float)Math.Sin(t * 0.21), 330 + 60 * (float)Math.Cos(t * 0.17), 820, 820, 0.30f * fadeIn);
                Sprite(layerG, glowMagenta, 720 + 110 * (float)Math.Cos(t * 0.19), 180 + 70 * (float)Math.Sin(t * 0.23), 720, 720, 0.22f * fadeIn);
            }
            g.CompositingMode = CompositingMode.SourceCopy; g.DrawImage(layer, new Rectangle(0, 0, layer.Width, layer.Height), 0, 0, layer.Width, layer.Height, GraphicsUnit.Pixel); g.CompositingMode = CompositingMode.SourceOver;
            g.ScaleTransform(Scale, Scale);

            DrawSweep(g, t);
            DrawParticles(g, t, fadeIn);

            float pt = t - TPhase;
            switch (Phase)
            {
                case Phase.Intro: DrawIntro(g, t, t - TPhase, false); break;
                case Phase.Working: DrawWorking(g, t, pt); break;
                case Phase.Finish: DrawFinish(g, t, pt); break;
                case Phase.Error: DrawError(g, t, pt); break;
            }
            if (Options) DrawOptions(g, t);
            DrawChrome(g, t, fadeIn);
        }

        void DrawSweep(Graphics g, float t)
        {
            float cyc = Phase == Phase.Intro && t < 3 ? Ease.Seg(t, 0.85f, 1.9f) : ((t - 3) % 9f) / 1.6f;
            if (cyc <= 0 || cyc >= 1) return;
            float x = Ease.L(-300, W + 300, Ease.InOut(cyc));
            var st = g.Save();
            g.TranslateTransform(x, H / 2); g.RotateTransform(18);
            using (var b = new LinearGradientBrush(new RectangleF(-90, -H, 180, H * 2), Color.FromArgb(0, 255, 200, 170), Color.FromArgb(Phase == Phase.Intro && t < 3 ? 34 : 16, 255, 210, 180), 0f))
            { b.SetBlendTriangularShape(0.5f); g.FillRectangle(b, -90, -H, 180, H * 2); }
            g.Restore(st);
        }

        void DrawParticles(Graphics g, float t, float fadeIn)
        {
            foreach (var p in parts)
            {
                float life = p.Age / p.Life;
                float a;
                if (p.Kind == 0) a = Ease.Seg(p.Age, 0, 1.2f) * (1 - Ease.Seg(life, 0.75f, 1f)) * (0.35f + 0.35f * (float)Math.Sin(t * 2.2f + p.Seed * 3)) * fadeIn;
                else a = 1 - Ease.Seg(life, 0.3f, 1f);
                if (a <= 0.01f) continue;
                float s = (float)Math.Round(p.Size * (p.Kind == 1 ? 7 : 6));
                Sprite(g, spark, p.X, p.Y, s, s, Math.Min(1, a));
            }
        }

        // The approved JOYRYX logo: symbol and wordmark side by side, the X with its orange slash.
        // Measured from the logo art (1400 x 243): symbol box and where the wordmark starts.
        const float LkW = 1400, LkH = 243, LkSplit = 303, LkSymCx = 160f / 1400, LkSymCy = 121f / 243, LkSymH = 216f / 243;
        PointF LockSym(float cx, float cy, float wd) { float hd = wd * LkH / LkW; return new PointF(cx - wd / 2 + LkSymCx * wd, cy - hd / 2 + LkSymCy * hd); }
        float LockSymScale(float wd) { return LkSymH * (wd * LkH / LkW) / 150f; }
        void SpriteSrc(Graphics g, Bitmap b, RectangleF dest, RectangleF src, float alpha)
        {
            if (alpha <= 0.003f || dest.Width < 0.5f) return;
            cm.Matrix33 = Math.Min(1, alpha); ia.SetColorMatrix(cm);
            g.DrawImage(b, new[] { new PointF(dest.X, dest.Y), new PointF(dest.Right, dest.Y), new PointF(dest.X, dest.Bottom) }, src, GraphicsUnit.Pixel, ia);
        }
        void LockGlow(Graphics g, float cx, float cy, float wd, float a)
        {
            Sprite(g, glowEmber, cx, cy, wd * 1.25f, wd * 0.75f, 0.38f * a);
            Sprite(g, lockupGlow, cx, cy, wd * (LkW + 280) / LkW, wd * (LkH + 280) / LkW, 0.7f * a);
        }
        // the wordmark half of the logo, revealed left to right by `wipe`
        void LockWord(Graphics g, float cx, float cy, float wd, float wipe, float a)
        {
            if (wipe <= 0 || a <= 0) return;
            float k = wd / LkW, hd = LkH * k, x0 = cx - wd / 2 + LkSplit * k, y0 = cy - hd / 2, full = (LkW - LkSplit) * k;
            var st = g.Save();
            g.SetClip(new RectangleF(x0 - 2, y0 - 4, full * wipe + 2, hd + 8), CombineMode.Intersect);
            Sprite(g, lockWord, x0 + full / 2, cy, full, hd, a);
            g.Restore(st);
            if (wipe < 1) { float ex = x0 + full * wipe; Sprite(g, glowWhite, ex, cy, 40, hd * 2.2f, 0.9f * a); using (var p = new Pen(Color.FromArgb((int)(220 * a), 255, 240, 230), 2)) g.DrawLine(p, ex, y0 - 6, ex, y0 + hd + 6); }
        }
        void SmallLockup(Graphics g, float x, float y, float wd, float a)
        {
            float hd = wd * LkH / LkW;
            Sprite(g, lockup, x + wd / 2, y + hd / 2, wd, hd, a);
        }

        void DrawLogo(Graphics g, float t, float cx, float cy, float scale, float alpha, float glowBoost, bool bob = true, bool live = false)
        {
            float h = 150 * scale, w = h * symbol.Width / symbol.Height;
            float breathe = 0.85f + 0.15f * (float)Math.Sin(t * 1.7);
            SpriteSoft(g, glowEmber, cx, cy, 520 * scale, 520 * scale, alpha * (0.45f + 0.15f * breathe + glowBoost * 0.4f));
            float gh = h * symbolGlow.Height / symbol.Height, gw = gh * symbolGlow.Width / symbolGlow.Height;
            if (live)
            {
                if (symbolGlowHalf == null)
                {
                    symbolGlowHalf = new Bitmap(symbolGlow.Width / 2, symbolGlow.Height / 2, PixelFormat.Format32bppPArgb);
                    using (var gg = Graphics.FromImage(symbolGlowHalf)) { cm.Matrix33 = 0.75f; ia.SetColorMatrix(cm); gg.InterpolationMode = InterpolationMode.HighQualityBilinear; gg.DrawImage(symbolGlow, new Rectangle(0, 0, symbolGlowHalf.Width, symbolGlowHalf.Height), 0, 0, symbolGlow.Width, symbolGlow.Height, GraphicsUnit.Pixel, ia); }
                }
                SpriteLive(g, symbolGlowHalf, cx, cy, gw * 1.06f, gh * 1.06f, alpha >= 0.99f ? 1 : alpha);
                SpriteLive(g, symbol, cx, cy, w, h, alpha); return;
            }
            SpriteSoft(g, symbolGlow, cx, cy, gw * (1.04f + 0.03f * breathe), gh * (1.04f + 0.03f * breathe), alpha * (0.75f + glowBoost * 0.25f));
            Sprite(g, symbol, cx, cy, w, h, alpha);
        }

        void Ring(Graphics g, float cx, float cy, float r, float alpha, float width)
        {
            if (alpha <= 0.01f) return;
            using (var p = new Pen(A(Ember, alpha), width)) g.DrawEllipse(p, cx - r, cy - r, r * 2, r * 2);
        }

        void DrawIntro(Graphics g, float t, float it, bool leaving)
        {
            const float LW = 600, LY = 206;
            float cx = 480;
            var sp = LockSym(cx, LY, LW);
            float a = Ease.Seg(it, 0.2f, 0.6f), s = LockSymScale(LW) * Ease.L(0.5f, 1f, Ease.Back(Ease.Seg(it, 0.2f, 1.1f)));
            float flash = 1 - Ease.Seg(it, 0.7f, 1.6f);
            if (it > 0.7f) Flash(g, sp.X, sp.Y, Ease.L(120, 700, Ease.Out(Ease.Seg(it, 0.7f, 1.6f))), 0.6f * flash);
            float w1 = Ease.Seg(it, 0.75f, 1.7f), w2 = Ease.Seg(it, 0.95f, 2.1f);
            if (w1 > 0 && w1 < 1) Ring(g, sp.X, sp.Y, Ease.L(60, 380, Ease.Out(w1)), 0.7f * (1 - w1), 3 * (1 - w1) + 0.6f);
            if (w2 > 0 && w2 < 1) Ring(g, sp.X, sp.Y, Ease.L(60, 320, Ease.Out(w2)), 0.4f * (1 - w2), 2 * (1 - w2) + 0.5f);
            float wr = Ease.Out(Ease.Seg(it, 1.0f, 1.65f));
            float breathe = 0.85f + 0.15f * (float)Math.Sin(t * 1.7);
            LockGlow(g, cx, LY, LW, Ease.Seg(it, 0.5f, 1.6f) * breathe);
            DrawLogo(g, t, sp.X, sp.Y, s, a, flash * 0.6f, false, it < 1.2f);
            LockWord(g, cx, LY, LW, wr, 1);
            // a light sheen across the finished logo
            float sh = Ease.Seg(it, 1.9f, 2.7f);
            if (sh > 0 && sh < 1)
            {
                float hd = LW * LkH / LkW; var st = g.Save();
                g.SetClip(new RectangleF(cx - LW / 2, LY - hd / 2, LW, hd));
                float bx = Ease.L(cx - LW / 2 - 120, cx + LW / 2 + 120, Ease.InOut(sh));
                using (var b = new LinearGradientBrush(new RectangleF(bx - 60, LY - hd, 120, hd * 2), Color.FromArgb(0, 255, 255, 255), Color.FromArgb(60, 255, 255, 255), 0f)) { b.SetBlendTriangularShape(0.5f); g.FillRectangle(b, bx - 60, LY - hd, 120, hd * 2); }
                g.Restore(st);
            }
            float ta = Ease.Seg(it, 1.45f, 2.05f);
            string tag = Uninstall ? "THANKS FOR PLAYING" : "YOUR PC, NOW A CONSOLE";
            Text(g, tag, Semi(13), A(Ember, ta), cx, 300 + 8 * (1 - Ease.Out(ta)), 1, 5.5f);

            float ba = Ease.Out(Ease.Seg(it, 1.95f, 2.6f)), dy = 18 * (1 - ba);
            if (Uninstall)
            {
                Text(g, "Remove JOYRYX from this PC?", Semi(18), A(Cream, ba), cx, 396 + dy, 1);
                Text(g, "Your games, ROMs, save states and settings stay where they are.", Body(13.5f), A(Dim, ba), cx, 422 + dy, 1);
                Button(g, "remove", "Remove JOYRYX", new RectangleF(cx - 207, 458 + dy, 250, 52), true, ba, t);
                Button(g, "close", "Keep it", new RectangleF(cx + 57, 458 + dy, 150, 52), false, ba, t);
            }
            else
            {
                Button(g, "install", "Install JOYRYX", new RectangleF(cx - 207, 414 + dy, 260, 56), true, ba, t);
                Button(g, "options", "Options", new RectangleF(cx + 67, 414 + dy, 140, 56), false, ba, t);
                float la = Ease.Seg(it, 2.3f, 2.9f);
                var f = Body(12.5f);
                string pre = "Free and open source under the GNU GPL v3.";
                var pw = MakeText(pre, f, Dim, 0, 0).W + 8;
                var lw = MakeText("View license", f, Ember, 0, 0).W;
                float lx = cx - (pw + lw) / 2;
                Text(g, pre, f, A(Dim, la * 0.9f), lx, 494, 0);
                if (la > 0.05f) LinkText(g, "license", "View license", lx + pw, 494, f, la);
            }
        }

        // layout points for the working screen
        const float RingX = 262, RingY = 238, RingR = 120;
        const float BarX = 514, BarY = 404, BarW = 386;
        PointF BarHead() { return new PointF(BarX + BarW * Shown, BarY + 4); }

        static readonly string[][] Features = {
            new[]{"lib","Every game, one library","Steam, Epic, GOG, EA, Battle.net and Xbox games together, ready for your controller."},
            new[]{"retro","A retro console, built in","Add your own games and play 25 classic consoles, with console art in the black bars."},
            new[]{"bolt","Quick Tune","One press gets your PC ready for a game, and puts it back after."},
            new[]{"phone","Your phone is a remote","Scan a code and steer JOYRYX from the couch with your phone."},
            new[]{"friends","Play with friends","See who's online, start parties and talk with Discord voice."},
            new[]{"palette","Make it yours","Themes, art from SteamGridDB and add-ons for your setup."},
        };
        static readonly string[][] UnFeatures = {
            new[]{"lib","Your games stay","Steam, Epic and your other launchers aren't touched."},
            new[]{"retro","Your ROMs and saves stay","Everything in Documents › JOYRYX ROMs is kept."},
            new[]{"palette","Come back any time","Install JOYRYX again and your settings are still there."},
        };

        void DrawWorking(Graphics g, float t, float wt)
        {
            float m = Ease.InOut(Ease.Seg(wt, 0, 0.85f));
            // the intro leaves
            if (wt < 0.45f) { var st = g.Save(); DrawIntroFade(g, t, 1 - Ease.Seg(wt, 0, 0.4f)); g.Restore(st); }
            var sp0 = LockSym(480, 206, 600);
            float cx = Ease.L(sp0.X, RingX, m), cy = Ease.L(sp0.Y, RingY, m), sc = Ease.L(LockSymScale(600), 0.6f, m);
            float ra = Ease.Seg(wt, 0.35f, 0.95f);

            // ring track, ticks and the rotating outer dash ring
            using (var p = new Pen(Color.FromArgb((int)(22 * ra), 255, 245, 237), 7)) g.DrawEllipse(p, cx - RingR, cy - RingR, RingR * 2, RingR * 2);
            for (int i = 0; i < 60; i++)
            {
                double an = (i / 60.0) * Math.PI * 2 - Math.PI / 2; bool lit = i / 60.0 <= Shown;
                float r1 = RingR + 14, r2 = RingR + (i % 5 == 0 ? 22 : 18);
                using (var p = new Pen(lit ? A(EmberLight, ra * 0.8f) : Color.FromArgb((int)(28 * ra), 255, 245, 237), i % 5 == 0 ? 2 : 1.2f))
                    g.DrawLine(p, cx + (float)Math.Cos(an) * r1, cy + (float)Math.Sin(an) * r1, cx + (float)Math.Cos(an) * r2, cy + (float)Math.Sin(an) * r2);
            }
            using (var p = new Pen(Color.FromArgb((int)(60 * ra), 255, 101, 66), 1.2f) { DashPattern = new[] { 2f, 9f } })
            { var st = g.Save(); g.TranslateTransform(cx, cy); g.RotateTransform(t * 14); g.DrawEllipse(p, -RingR - 34, -RingR - 34, (RingR + 34) * 2, (RingR + 34) * 2); g.Restore(st); }
            using (var p = new Pen(Color.FromArgb((int)(40 * ra), 255, 245, 237), 1f) { DashPattern = new[] { 14f, 22f } })
            { var st = g.Save(); g.TranslateTransform(cx, cy); g.RotateTransform(-t * 22); g.DrawEllipse(p, -RingR + 18, -RingR + 18, (RingR - 18) * 2, (RingR - 18) * 2); g.Restore(st); }

            float sweep = 360 * Shown;
            if (sweep > 0.5f)
            {
                var rect = new RectangleF(cx - RingR, cy - RingR, RingR * 2, RingR * 2);
                using (var p = new Pen(Color.FromArgb((int)(55 * ra), 255, 101, 66), 20) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawArc(p, rect, -90, sweep);
                using (var b = new LinearGradientBrush(new RectangleF(rect.X - 2, rect.Y - 2, rect.Width + 4, rect.Height + 4), A(EmberLight, ra), A(Color.FromArgb(232, 60, 44), ra), 45f))
                using (var p = new Pen(b, 7) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawArc(p, rect, -90, sweep);
                double ha = (sweep - 90) * Math.PI / 180;
                float hx = cx + (float)Math.Cos(ha) * RingR, hy = cy + (float)Math.Sin(ha) * RingR;
                Sprite(g, glowWhite, hx, hy, 60, 60, 0.9f * ra);
                Sprite(g, glowEmber, hx, hy, 120, 120, 0.8f * ra);
            }
            DrawLogo(g, t, cx, cy, sc, 1, 0, true, wt < 0.9f);

            // percent under the ring
            float ia2 = Ease.Seg(wt, 0.6f, 1.1f);
            int pct = (int)Math.Floor(Shown * 100 + 0.0001);
            Text(g, pct + "%", Num(46), A(Cream, ia2), RingX, RingY + RingR + 46, 1);
            Text(g, Uninstall ? "REMOVING" : "INSTALLING", Semi(11), A(Dim, ia2), RingX, RingY + RingR + 102, 1, 4);

            // right side: features
            float fa = Ease.Out(Ease.Seg(wt, 0.55f, 1.2f)), fx = 30 * (1 - fa);
            Text(g, Uninstall ? "REMOVING JOYRYX" : "INSTALLING JOYRYX " + Info.Version, Semi(12), A(Ember, fa), BarX + fx, 128, 0, 4);
            var list = Uninstall ? UnFeatures : Features;
            const float per = 3.8f;
            float ft = Math.Max(0, wt - 0.6f);
            int idx = (int)(ft / per) % list.Length; float local = ft % per;
            float ca = fa * Ease.Seg(local, 0, 0.55f) * (1 - Ease.Seg(local, per - 0.45f, per));
            float cxo = 26 * (1 - Ease.Out(Ease.Seg(local, 0, 0.6f))) - 20 * Ease.Seg(local, per - 0.45f, per);
            var card = new RectangleF(BarX + fx + cxo, 156, BarW, 150);
            using (var path = Round(card, 18))
            {
                using (var b = new LinearGradientBrush(card, Color.FromArgb((int)(34 * ca), 255, 245, 237), Color.FromArgb((int)(8 * ca), 255, 245, 237), 90f)) g.FillPath(b, path);
                using (var p = new Pen(Color.FromArgb((int)(50 * ca), 255, 160, 120), 1)) g.DrawPath(p, path);
            }
            var ic = new RectangleF(card.X + 22, card.Y + 24, 58, 58);
            Sprite(g, glowEmber, ic.X + 29, ic.Y + 29, 150, 150, 0.45f * ca);
            using (var path = Round(ic, 16)) using (var b = new LinearGradientBrush(ic, A(Color.FromArgb(255, 255, 120, 80), ca), A(Color.FromArgb(255, 200, 52, 40), ca), 45f)) g.FillPath(b, path);
            Icon(g, list[idx][0], ic, ca, t);
            Text(g, list[idx][1], Semi(21), A(Cream, ca), card.X + 98, card.Y + 26, 0);
            Wrapped(g, list[idx][2], Body(14), A(Dim, ca), new RectangleF(card.X + 98, card.Y + 60, card.Width - 118, 76));
            // dots
            for (int i = 0; i < list.Length; i++)
            {
                bool on = i == idx; float dw = on ? 22 : 7;
                float dx = BarX + fx + i * 15 + (i > idx ? 15 : 0);
                using (var path = Round(new RectangleF(dx, 322, dw, 7), 3.5f)) using (var b = new SolidBrush(on ? A(Ember, fa) : Color.FromArgb((int)(60 * fa), 255, 245, 237))) g.FillPath(b, path);
            }

            // bar and status
            float ba = Ease.Seg(wt, 0.7f, 1.2f);
            var now = Job != null ? Job.At(Shown) : new[] { "", "" };
            string status = now[0];
            Text(g, status + DotDotDot(t), Semi(15), A(Cream, ba), BarX, BarY - 30, 0);
            if (!Uninstall && Job != null)
                Text(g, (long)(Shown * Job.Total / 1048576) + " of " + (Job.Total / 1048576) + " MB", Body(13), A(Dim, ba), BarX + BarW, BarY - 28, 2);
            var track = new RectangleF(BarX, BarY, BarW, 8);
            using (var path = Round(track, 4)) using (var b = new SolidBrush(Color.FromArgb((int)(26 * ba), 255, 245, 237))) g.FillPath(b, path);
            if (Shown > 0.005f)
            {
                var fill = new RectangleF(BarX, BarY, Math.Max(8, BarW * Shown), 8);
                Sprite(g, glowEmber, fill.Right - 30, BarY + 4, 160, 46, 0.55f * ba);
                using (var path = Round(fill, 4))
                {
                    using (var b = new LinearGradientBrush(new RectangleF(BarX - 1, BarY, BarW + 2, 8), Color.FromArgb(232, 60, 44), EmberLight, 0f)) g.FillPath(b, path);
                    var old = g.Clip; g.SetClip(path, CombineMode.Intersect);
                    float sx = BarX + ((t * 260) % (BarW + 200)) - 100;
                    using (var sb = new LinearGradientBrush(new RectangleF(sx - 50, BarY, 100, 8), Color.FromArgb(0, 255, 255, 255), Color.FromArgb(150, 255, 255, 255), 0f)) { sb.SetBlendTriangularShape(0.5f); g.FillRectangle(sb, sx - 50, BarY, 100, 8); }
                    g.Clip = old;
                }
                Sprite(g, glowWhite, fill.Right, BarY + 4, 26, 26, ba);
            }
            string file = now[1] ?? "";
            if (file.Length > 56) file = "…" + file.Substring(file.Length - 55);
            Text(g, file, F("m", 11, FontStyle.Regular, "Cascadia Mono", "Consolas", "DejaVu Sans Mono"), Color.FromArgb((int)(110 * ba), 176, 160, 158), BarX, BarY + 20, 0);
        }

        static string DotDotDot(float t) { int n = (int)(t * 2.5f) % 4; return new string('.', n); }

        void DrawIntroFade(Graphics g, float t, float a)
        {
            LockGlow(g, 480, 206, 600, a * 0.8f);
            LockWord(g, 480, 206 - 6 * (1 - a), 600, 1, a);
            Text(g, Uninstall ? "THANKS FOR PLAYING" : "YOUR PC, NOW A CONSOLE", Semi(13), A(Ember, a), 480, 300, 1, 5.5f);
        }

        void Icon(Graphics g, string kind, RectangleF r, float a, float t)
        {
            var c = A(Color.FromArgb(255, 30, 10, 8), a);
            using (var p = new Pen(c, 3.2f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
            using (var b = new SolidBrush(c))
            {
                float x = r.X, y = r.Y, cx = r.X + r.Width / 2, cy = r.Y + r.Height / 2;
                switch (kind)
                {
                    case "lib":
                        using (var q = Round(new RectangleF(x + 14, y + 20, 22, 26), 4)) g.DrawPath(p, q);
                        g.DrawLine(p, x + 20, y + 14, x + 40, y + 14); g.DrawLine(p, x + 42, y + 18, x + 42, y + 40); break;
                    case "retro":
                        using (var q = Round(new RectangleF(x + 9, y + 18, 40, 24), 11)) g.DrawPath(p, q);
                        g.DrawLine(p, x + 17, y + 30, x + 25, y + 30); g.DrawLine(p, x + 21, y + 26, x + 21, y + 34);
                        g.FillEllipse(b, x + 35, y + 25, 5, 5); g.FillEllipse(b, x + 40, y + 31, 5, 5); break;
                    case "bolt":
                        g.FillPolygon(b, new[] { new PointF(x + 33, y + 9), new PointF(x + 17, y + 33), new PointF(x + 28, y + 33), new PointF(x + 24, y + 50), new PointF(x + 41, y + 25), new PointF(x + 30, y + 25) }); break;
                    case "phone":
                        using (var q = Round(new RectangleF(x + 19, y + 10, 21, 38), 5)) g.DrawPath(p, q);
                        g.FillEllipse(b, cx - 2.2f, y + 40, 4.4f, 4.4f); break;
                    case "friends":
                        g.DrawEllipse(p, x + 13, y + 14, 12, 12); g.DrawArc(p, x + 8, y + 30, 22, 20, 180, 180);
                        g.DrawEllipse(p, x + 32, y + 17, 10, 10); g.DrawArc(p, x + 29, y + 31, 18, 16, 200, 140); break;
                    default:
                        g.DrawEllipse(p, x + 11, y + 11, 36, 36);
                        g.FillEllipse(b, x + 20, y + 19, 6, 6); g.FillEllipse(b, x + 31, y + 19, 6, 6); g.FillEllipse(b, x + 20, y + 30, 6, 6); break;
                }
            }
        }

        void DrawFinish(Graphics g, float t, float ft)
        {
            float m = Ease.InOut(Ease.Seg(ft, 0, 0.75f));
            const float FW = 560, FY = 186;
            var fsp = LockSym(480, FY, FW);
            float cx = Ease.L(RingX, fsp.X, m), cy = Ease.L(RingY, fsp.Y, m), sc = Ease.L(0.6f, LockSymScale(FW), Ease.Back(Ease.Seg(ft, 0, 0.8f)));
            // ring blows outward
            float rb = Ease.Seg(ft, 0, 0.7f);
            if (rb < 1)
            {
                Ring(g, cx, cy, Ease.L(RingR, RingR * 2.6f, Ease.Out(rb)), (1 - rb) * 0.9f, 7 * (1 - rb) + 1);
                Ring(g, cx, cy, Ease.L(RingR, RingR * 1.8f, Ease.Out(rb)), (1 - rb) * 0.5f, 3);
            }
            float fl = Ease.Seg(ft, 0, 0.8f);
            if (fl < 1) Flash(g, cx, cy, Ease.L(160, 1500, Ease.Out(fl)), 1.2f * (1 - fl));
            // light rays
            float ra = Ease.Seg(ft, 0.35f, 1.3f);
            if (ra > 0)
            {
                Sprite(g, rays, 480, FY, 700, 700, 0.42f * ra);
            }
            LockGlow(g, 480, FY, FW, Ease.Seg(ft, 0.3f, 1.0f));
            DrawLogo(g, t, cx, cy, sc, 1, 1 - Ease.Seg(ft, 0.6f, 2.0f), false, ft < 0.85f);
            LockWord(g, 480, FY, FW, Ease.Out(Ease.Seg(ft, 0.45f, 1.0f)), 1);

            // badge with check
            float bsc = Ease.Back(Ease.Seg(ft, 0.55f, 1.0f));
            if (bsc > 0)
            {
                float bx = 480 + FW / 2 + 34, by = FY, br = 22 * bsc;
                Sprite(g, glowEmber, bx, by, 140 * bsc, 140 * bsc, 0.8f);
                using (var b = new LinearGradientBrush(new RectangleF(bx - br, by - br, br * 2, br * 2), EmberLight, Color.FromArgb(225, 58, 42), 45f)) g.FillEllipse(b, bx - br, by - br, br * 2, br * 2);
                using (var p = new Pen(Color.FromArgb(255, 24, 12, 14), 3)) g.DrawEllipse(p, bx - br, by - br, br * 2, br * 2);
                float ck = Ease.Out(Ease.Seg(ft, 0.85f, 1.2f));
                if (ck > 0)
                {
                    var p1 = new PointF(bx - 10 * bsc, by + 1); var p2 = new PointF(bx - 3 * bsc, by + 8 * bsc); var p3 = new PointF(bx + 11 * bsc, by - 8 * bsc);
                    float l1 = 0.4f;
                    using (var p = new Pen(Color.FromArgb(255, 26, 10, 8), 4.2f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
                    {
                        if (ck <= l1) g.DrawLine(p, p1, Lerp(p1, p2, ck / l1));
                        else { g.DrawLine(p, p1, p2); g.DrawLine(p, p2, Lerp(p2, p3, (ck - l1) / (1 - l1))); }
                    }
                }
            }

            float ta = Ease.Out(Ease.Seg(ft, 0.65f, 1.2f)), dy = 16 * (1 - ta);
            Text(g, Uninstall ? "All done. JOYRYX was removed" : "You're all set", Head(36), A(Cream, ta), 480, 300 + dy, 1);
            float sa = Ease.Out(Ease.Seg(ft, 0.8f, 1.35f));
            Text(g, Uninstall ? "Thanks for playing. Your games and saves are still on this PC." : "JOYRYX is installed. Your PC is now a console, so grab your controller and play.", Body(15), A(Dim, sa), 480, 352 + 12 * (1 - sa), 1);
            float ba = Ease.Out(Ease.Seg(ft, 1.0f, 1.55f)), by2 = 408 + 18 * (1 - ba);
            if (Uninstall) Button(g, "close", "Close", new RectangleF(480 - 90, by2, 180, 56), true, ba, t);
            else
            {
                Button(g, "start", "Start JOYRYX", new RectangleF(480 - 207, by2, 260, 56), true, ba, t);
                Button(g, "close", "Close", new RectangleF(480 + 67, by2, 140, 56), false, ba, t);
                float ha = Ease.Seg(ft, 1.4f, 2.0f);
                Text(g, "JOYRYX is on your Desktop and in the Start menu.", Body(12.5f), A(Dim, ha * 0.85f), 480, 488, 1);
            }
        }

        static PointF Lerp(PointF a, PointF b, float t) { return new PointF(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t); }

        void DrawError(Graphics g, float t, float et)
        {
            float a = Ease.Out(Ease.Seg(et, 0, 0.5f));
            LockGlow(g, 480, 180, 520, 0.5f * a); var esp = LockSym(480, 180, 520);
            DrawLogo(g, t, esp.X, esp.Y, LockSymScale(520), 0.6f * a + 0.2f, 0, false); LockWord(g, 480, 180, 520, 1, 0.6f * a + 0.2f);
            Text(g, "Setup couldn't finish", Head(32), A(Cream, a), 480, 290, 1);
            Wrapped(g, Job != null ? Job.Error : "", Body(14.5f), A(Dim, a), new RectangleF(230, 340, 500, 60));
            Button(g, "retry", "Try again", new RectangleF(480 - 207, 420, 260, 56), true, a, t);
            Button(g, "close", "Close", new RectangleF(480 + 67, 420, 140, 56), false, a, t);
        }

        public string InstallDir = Info.DefaultDir;
        public bool OptDesktop = true, OptStartMenu = true;

        void DrawOptions(Graphics g, float t)
        {
            using (var b = new SolidBrush(Color.FromArgb(190, 6, 4, 8))) g.FillRectangle(b, 0, 0, W, H);
            var card = new RectangleF(200, 92, 560, 380);
            Sprite(g, glowEmber, 480, 280, 900, 600, 0.25f);
            using (var path = Round(card, 22))
            {
                using (var b = new LinearGradientBrush(card, Color.FromArgb(250, 34, 22, 28), Color.FromArgb(250, 18, 12, 16), 90f)) g.FillPath(b, path);
                using (var p = new Pen(Color.FromArgb(70, 255, 150, 110), 1.2f)) g.DrawPath(p, path);
            }
            Text(g, "OPTIONS", Semi(12), Ember, card.X + 34, card.Y + 30, 0, 4);
            Text(g, "Set up JOYRYX your way", Semi(22), Cream, card.X + 34, card.Y + 52, 0);
            Text(g, "Install to", Semi(13), Dim, card.X + 34, card.Y + 106, 0);
            var pr = new RectangleF(card.X + 34, card.Y + 128, card.Width - 68 - 128, 44);
            using (var path = Round(pr, 12)) { using (var b = new SolidBrush(Color.FromArgb(16, 255, 245, 237))) g.FillPath(b, path); using (var p = new Pen(Color.FromArgb(50, 255, 245, 237), 1)) g.DrawPath(p, path); }
            var dir = InstallDir; if (dir.Length > 44) dir = dir.Substring(0, 14) + "…" + dir.Substring(dir.Length - 29);
            Text(g, dir, F("m", 13, FontStyle.Regular, "Cascadia Mono", "Consolas", "DejaVu Sans Mono"), Cream, pr.X + 14, pr.Y + 14, 0);
            Button(g, "browse", "Change", new RectangleF(pr.Right + 12, pr.Y, 116, 44), false, 1, t);
            Toggle(g, "tdesk", "Desktop shortcut", OptDesktop, card.X + 34, card.Y + 200, t);
            Toggle(g, "tstart", "Start menu shortcut", OptStartMenu, card.X + 34, card.Y + 246, t);
            Button(g, "done", "Done", new RectangleF(card.Right - 34 - 150, card.Bottom - 34 - 50, 150, 50), true, 1, t);
        }

        void Toggle(Graphics g, string id, string label, bool on, float x, float y, float t)
        {
            var r = new RectangleF(x, y, 320, 34);
            Buttons.Add(new Btn { Id = id, Label = label, R = r, Ghost = true });
            bool foc = (FocusVisible && Focus == Buttons.Count - 1) || Hover == id;
            var sw = new RectangleF(x, y + 5, 46, 24);
            using (var path = Round(sw, 12))
            using (var b = on ? (Brush)new LinearGradientBrush(sw, EmberLight, Color.FromArgb(232, 60, 44), 0f) : new SolidBrush(Color.FromArgb(40, 255, 245, 237))) g.FillPath(b, path);
            float kx = on ? sw.Right - 21 : sw.X + 3;
            using (var b = new SolidBrush(on ? Color.FromArgb(255, 26, 10, 8) : Cream)) g.FillEllipse(b, kx, sw.Y + 3, 18, 18);
            Text(g, label, Semi(15), foc ? EmberLight : Cream, x + 60, y + 7, 0);
        }

        void DrawChrome(Graphics g, float t, float a)
        {
            SmallLockup(g, 28, 21, 92, a * 0.9f);
            Text(g, Uninstall ? "UNINSTALL" : "SETUP  ·  " + Info.Version, Semi(11), A(Color.FromArgb(150, 255, 245, 237), a), 134, 24, 0, 3);
            bool busy = Phase == Phase.Working;
            ChromeBtn(g, "min", new RectangleF(W - 92, 14, 36, 30), a, t, false);
            if (!busy) ChromeBtn(g, "x", new RectangleF(W - 50, 14, 36, 30), a, t, true);
            // control hints
            if (Phase != Phase.Working && !Options)
            {
                float hy = H - 32;
                string prim = Phase == Phase.Intro ? (Uninstall ? "Remove" : "Install") : Phase == Phase.Finish ? (Uninstall ? "Close" : "Start") : "Try again";
                float x = 28;
                if (ControllerSeen) { x = Glyph(g, "A", Color.FromArgb(86, 196, 92), x, hy, a); x = HintText(g, prim, x, hy, a); x = Glyph(g, "B", Color.FromArgb(228, 80, 64), x + 14, hy, a); HintText(g, "Close", x, hy, a); }
                else { x = Key(g, "Enter", x, hy, a); x = HintText(g, prim, x, hy, a); x = Key(g, "Esc", x + 14, hy, a); HintText(g, "Close", x, hy, a); }
            }
        }

        float Glyph(Graphics g, string s, Color c, float x, float y, float a)
        {
            using (var b = new SolidBrush(A(c, a))) g.FillEllipse(b, x, y, 20, 20);
            Text(g, s, Semi(12), A(Color.White, a), x + 10, y + 3, 1); return x + 26;
        }
        float Key(Graphics g, string s, float x, float y, float a)
        {
            var f = Semi(11); var w = g.MeasureString(s, f, PointF.Empty, StringFormat.GenericTypographic).Width + 14;
            using (var path = Round(new RectangleF(x, y, w, 20), 5)) using (var p = new Pen(A(Color.FromArgb(120, 255, 245, 237), a), 1)) g.DrawPath(p, path);
            Text(g, s, f, A(Cream, a * 0.85f), x + w / 2, y + 4, 1); return x + w + 6;
        }
        float HintText(Graphics g, string s, float x, float y, float a)
        {
            var f = Body(12); Text(g, s, f, A(Dim, a), x, y + 3, 0);
            return x + g.MeasureString(s, f, PointF.Empty, StringFormat.GenericTypographic).Width;
        }

        void ChromeBtn(Graphics g, string id, RectangleF r, float a, float t, bool close)
        {
            Buttons.Add(new Btn { Id = id, R = r, Ghost = true, Label = id });
            bool hov = Hover == id;
            if (hov) using (var path = Round(r, 8)) using (var b = new SolidBrush(close ? Color.FromArgb(200, 210, 60, 48) : Color.FromArgb(40, 255, 245, 237))) g.FillPath(b, path);
            using (var p = new Pen(A(Cream, a * (hov ? 1 : 0.7f)), 1.5f))
            {
                float cx = r.X + r.Width / 2, cy = r.Y + r.Height / 2;
                if (close) { g.DrawLine(p, cx - 5, cy - 5, cx + 5, cy + 5); g.DrawLine(p, cx + 5, cy - 5, cx - 5, cy + 5); }
                else g.DrawLine(p, cx - 5, cy, cx + 5, cy);
            }
        }
    }

    // ------------------------------------------------------------------ sound
    // Each sound is written to a temp folder once and opened through Windows' media interface, so they can
    // overlap (a button click doesn't cut the intro off) and never load on the drawing thread mid-animation.
    static class Sfx
    {
        [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern int mciSendString(string cmd, System.Text.StringBuilder ret, int len, IntPtr cb);
        static readonly HashSet<string> open = new HashSet<string>();
        static bool ok = true; static float lastMove;
        public static void Load(params string[] names)
        {
            try
            {
                var dir = Path.Combine(Path.GetTempPath(), "JOYRYX-Setup-sounds"); Directory.CreateDirectory(dir);
                foreach (var n in names)
                {
                    var f = Path.Combine(dir, n + ".wav");
                    File.WriteAllBytes(f, Res.Bytes(n + ".wav"));
                    if (mciSendString("open \"" + f + "\" type mpegvideo alias jx_" + n, null, 0, IntPtr.Zero) == 0) open.Add(n);
                }
            }
            catch { ok = false; }
        }
        public static void Play(string n, float now = -1)
        {
            if (!ok || !open.Contains(n)) return;
            if (n == "move") { if (now >= 0 && now - lastMove < 0.06f) return; lastMove = now; }
            try { mciSendString("play jx_" + n + " from 0", null, 0, IntPtr.Zero); } catch { ok = false; }
        }
        public static void CloseAll() { try { foreach (var n in open) mciSendString("close jx_" + n, null, 0, IntPtr.Zero); } catch { } open.Clear(); }
    }

    // ------------------------------------------------------------------ the window
    class SetupForm : Form
    {
        [DllImport("user32.dll")] static extern bool ReleaseCapture();
        [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int val, int size);
        [DllImport("dwmapi.dll")] static extern int DwmFlush();
        [DllImport("winmm.dll")] static extern int timeBeginPeriod(int ms);
        [DllImport("winmm.dll")] static extern int timeEndPeriod(int ms);
        [StructLayout(LayoutKind.Sequential)] struct NativeMessage { public IntPtr Handle; public uint Message; public IntPtr WParam; public IntPtr LParam; public uint Time; public Point P; }
        [DllImport("user32.dll")] static extern bool PeekMessage(out NativeMessage m, IntPtr h, uint min, uint max, uint remove);
        [StructLayout(LayoutKind.Sequential)] struct XGamepad { public ushort Buttons; public byte LT, RT; public short LX, LY, RX, RY; }
        [StructLayout(LayoutKind.Sequential)] struct XState { public uint Packet; public XGamepad Pad; }
        [DllImport("xinput1_4.dll", EntryPoint = "XInputGetState")] static extern int XGet14(int i, out XState s);
        [DllImport("xinput9_1_0.dll", EntryPoint = "XInputGetState")] static extern int XGet91(int i, out XState s);

        readonly Scene sc;
        readonly Stopwatch clock = new Stopwatch();
        BufferedGraphics buffer; bool dwm = true, timerRes;
        readonly Stopwatch frameClock = Stopwatch.StartNew(); double lastFrameEnd;
        int warmStep = -1;
        readonly bool uninstall;
        int xinput = 1; ushort lastPad; float padRepeat;
        Thread worker;
        float holdDone = -1;

        public SetupForm(bool uninstall, float scale)
        {
            this.uninstall = uninstall;
            Text = uninstall ? "Uninstall JOYRYX" : "JOYRYX Setup";
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size((int)(Scene.W * scale), (int)(Scene.H * scale));
            BackColor = Color.FromArgb(12, 8, 12);
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            DoubleBuffered = true; KeyPreview = true;
            try { using (var s = Res.Open("app.ico")) Icon = new Icon(s); } catch { }
            sc = new Scene(scale) { Uninstall = uninstall };
            if (uninstall) sc.InstallDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            else if (UpdateDir != null) sc.InstallDir = UpdateDir;
            Sfx.Load("intro", "move", "select", "engage", "done", "error");
            try { timerRes = timeBeginPeriod(1) == 0; } catch { }
            MouseMove += (s, e) => { var id = Hit(e.Location); if (id != sc.Hover) { if (id != null && id != "min" && id != "x") Sfx.Play("move", T); sc.Hover = id; } sc.FocusVisible = false; Cursor = id != null ? Cursors.Hand : Cursors.Default; };
            MouseDown += (s, e) => { if (e.Button == MouseButtons.Left && Hit(e.Location) == null) Drag(); };
            MouseUp += (s, e) => { if (e.Button == MouseButtons.Left) { var id = Hit(e.Location); if (id != null) Act(id); } };
            MouseLeave += (s, e) => sc.Hover = null;
            KeyDown += OnKey;
            Shown += (s, e) => StartShow();
        }

        protected override CreateParams CreateParams { get { var cp = base.CreateParams; cp.ClassStyle |= 0x20000; return cp; } } // drop shadow

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            bool rounded = false;
            try { int v = 2; rounded = DwmSetWindowAttribute(Handle, 33, ref v, 4) == 0; } catch { }
            if (!rounded)
            {
                var r = 18 * sc.Scale; var p = new GraphicsPath(); float d = r * 2, w = ClientSize.Width, h = ClientSize.Height;
                p.AddArc(0, 0, d, d, 180, 90); p.AddArc(w - d, 0, d, d, 270, 90); p.AddArc(w - d, h - d, d, d, 0, 90); p.AddArc(0, h - d, d, d, 90, 90); p.CloseFigure();
                Region = new Region(p);
            }
        }

        string Hit(Point pt)
        {
            float x = pt.X / sc.Scale, y = pt.Y / sc.Scale;
            for (int i = sc.Buttons.Count - 1; i >= 0; i--) if (sc.Buttons[i].R.Contains(x, y)) return sc.Buttons[i].Id;
            return null;
        }

        void Drag()
        {
            try { ReleaseCapture(); SendMessage(Handle, 0xA1, (IntPtr)2, IntPtr.Zero); } catch { }
        }

        float T { get { return (float)clock.Elapsed.TotalSeconds; } }
        public static string UpdateDir = null;
        bool autoBegun, autoStarted; float finishAt = -1;

        void Tick()
        {
            float t = T;
            sc.Update(t);
            if (sc.Phase == Phase.Working && sc.Job != null)
            {
                if (sc.Job.Failed) { Go(Phase.Error); Sfx.Play("error"); }
                else if (sc.Job.Done && sc.Shown >= 1)
                {
                    if (holdDone < 0) holdDone = t;
                    if (t - holdDone > 0.35f)
                    {
                        Go(Phase.Finish); holdDone = -1;
                        sc.Burst(262, 238, 110);
                        Sfx.Play("done");
                    }
                }
            }
            // Updating from inside JOYRYX: install into the same folder by itself, then open JOYRYX again
            if (UpdateDir != null)
            {
                if (sc.Phase == Phase.Intro && !autoBegun && t > 2.6f) { autoBegun = true; Begin(); }
                if (sc.Phase == Phase.Finish) { if (finishAt < 0) finishAt = t; else if (t - finishAt > 2.4f && !autoStarted) { autoStarted = true; Act("start"); } }
            }
            PollPad(t);
            Render();
        }

        void Go(Phase p) { sc.Phase = p; sc.TPhase = T; sc.Focus = 0; }

        // Show the window, get the opening animation's pictures ready while it's still dark, then start the show
        void StartShow()
        {
            Render();
            var w = Stopwatch.StartNew();
            for (float wt = 0.2f; wt <= 3.2f && w.ElapsedMilliseconds < 900; wt += 1 / 24f) sc.Warm(Phase.Intro, wt, 0, wt);
            clock.Restart(); sc.TPhase = 0;
            Sfx.Play("intro");
            bool native = true; try { NativeMessage m; PeekMessage(out m, IntPtr.Zero, 0, 0, 0); } catch { native = false; }
            if (native) Application.Idle += OnIdle;
            else { var tm = new System.Windows.Forms.Timer { Interval = 15 }; tm.Tick += (o, ev) => Tick(); tm.Start(); } // not Windows (only for testing)
        }
        void OnIdle(object s, EventArgs e)
        {
            NativeMessage m;
            while (!IsDisposed && !PeekMessage(out m, IntPtr.Zero, 0, 0, 0))
            {
                if (WindowState == FormWindowState.Minimized) { Thread.Sleep(30); Tick(); continue; }
                Tick();
                double used = frameClock.Elapsed.TotalMilliseconds - lastFrameEnd;
                // Spare time during the install goes into getting the finish screen's pictures ready
                if (sc.Phase == Phase.Working && warmStep >= 0 && warmStep < 70 && used < 7)
                {
                    float wt = warmStep * (2.6f / 70); sc.Warm(Phase.Finish, wt, 1, T + 500 + wt); warmStep++;
                }
                // wait for the screen's next refresh, so every frame is shown for the same time
                bool waited = false;
                if (dwm) { try { waited = DwmFlush() == 0; } catch { dwm = false; } }
                if (!waited) { double left = 16.0 - (frameClock.Elapsed.TotalMilliseconds - lastFrameEnd); if (left > 1) Thread.Sleep((int)left); }
                lastFrameEnd = frameClock.Elapsed.TotalMilliseconds;
            }
        }
        void Render()
        {
            if (IsDisposed || ClientSize.Width < 1) return;
            if (buffer == null) buffer = BufferedGraphicsManager.Current.Allocate(CreateGraphics(), ClientRectangle);
            sc.Draw(buffer.Graphics, T);
            buffer.Render();
        }
        protected override void OnPaint(PaintEventArgs e) { if (buffer != null) buffer.Render(e.Graphics); else Render(); }
        protected override void OnPaintBackground(PaintEventArgs e) { }

        List<int> Focusable()
        {
            var l = new List<int>();
            for (int i = 0; i < sc.Buttons.Count; i++) { var id = sc.Buttons[i].Id; if (id != "min" && id != "x") l.Add(i); }
            return l;
        }
        void MoveFocus(int dir)
        {
            var l = Focusable(); if (l.Count == 0) return;
            int pos = l.IndexOf(sc.Focus); if (pos < 0) pos = 0; else pos = (pos + dir + l.Count) % l.Count;
            sc.Focus = l[pos]; sc.FocusVisible = true; Sfx.Play("move", T);
        }
        void Primary()
        {
            if (sc.FocusVisible && sc.Focus < sc.Buttons.Count) { Act(sc.Buttons[sc.Focus].Id); return; }
            foreach (var b in sc.Buttons) if (b.Primary) { Act(b.Id); return; }
        }
        void Back()
        {
            if (sc.Options) { sc.Options = false; sc.Focus = 0; return; }
            if (sc.Phase != Phase.Working) Close();
        }

        void OnKey(object s, KeyEventArgs e)
        {
            switch (e.KeyCode)
            {
                case Keys.Enter: case Keys.Space: if (!sc.FocusVisible) { var l = Focusable(); if (l.Count > 0) sc.Focus = l[0]; } Primary(); break;
                case Keys.Escape: Back(); break;
                case Keys.Tab: MoveFocus(e.Shift ? -1 : 1); break;
                case Keys.Right: case Keys.Down: MoveFocus(1); break;
                case Keys.Left: case Keys.Up: MoveFocus(-1); break;
            }
        }

        void PollPad(float t)
        {
            if (xinput == 0 || !Focused && Form.ActiveForm != this) return;
            XState st; int r = -1;
            try { r = xinput == 1 ? XGet14(0, out st) : XGet91(0, out st); }
            catch { if (xinput == 1) { xinput = 2; return; } xinput = 0; return; }
            if (r != 0) { lastPad = 0; return; }
            sc.ControllerSeen = true;
            ushort b = st.Pad.Buttons, pressed = (ushort)(b & ~lastPad); lastPad = b;
            bool left = (b & 0x4) != 0 || st.Pad.LX < -16000, right = (b & 0x8) != 0 || st.Pad.LX > 16000, up = (b & 0x1) != 0 || st.Pad.LY > 16000, down = (b & 0x2) != 0 || st.Pad.LY < -16000;
            if (left || right || up || down) { if (t > padRepeat) { if (!sc.FocusVisible) { var l = Focusable(); if (l.Count > 0) sc.Focus = l[0]; sc.FocusVisible = true; } else MoveFocus(left || up ? -1 : 1); padRepeat = t + 0.28f; } }
            else padRepeat = 0;
            if ((pressed & 0x1000) != 0) { if (!sc.FocusVisible) { var l = Focusable(); if (l.Count > 0) sc.Focus = l[0]; } Primary(); }
            if ((pressed & 0x2000) != 0) Back();
        }

        void Act(string id)
        {
            if (id != "min" && id != "x" && id != "install" && id != "remove" && id != "retry") Sfx.Play("select");
            switch (id)
            {
                case "x": case "close": if (sc.Phase != Phase.Working) Close(); break;
                case "min": WindowState = FormWindowState.Minimized; break;
                case "options": sc.Options = true; sc.Focus = 0; break;
                case "done": sc.Options = false; sc.Focus = 0; break;
                case "tdesk": sc.OptDesktop = !sc.OptDesktop; break;
                case "tstart": sc.OptStartMenu = !sc.OptStartMenu; break;
                case "browse":
                    using (var d = new FolderBrowserDialog { Description = "Pick where to install JOYRYX. Setup puts it in a JOYRYX folder inside the folder you pick.", ShowNewFolderButton = true })
                    {
                        if (d.ShowDialog(this) == DialogResult.OK)
                        {
                            var p = d.SelectedPath.TrimEnd('\\', '/');
                            if (!Path.GetFileName(p).Equals("JOYRYX", StringComparison.OrdinalIgnoreCase)) p = Path.Combine(p, "JOYRYX");
                            sc.InstallDir = p;
                        }
                    }
                    break;
                case "license": OpenLicense(); break;
                case "install": case "retry": case "remove": Begin(); break;
                case "start":
                    try { var exe = Path.Combine(sc.InstallDir, Info.AppExe); Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = sc.InstallDir, UseShellExecute = true }); } catch { }
                    Close(); break;
            }
        }

        void OpenLicense()
        {
            try
            {
                var tmp = Path.Combine(Path.GetTempPath(), "JOYRYX-LICENSE.txt");
                using (var zs = Res.Open("payload.zip")) using (var z = new ZipArchive(zs, ZipArchiveMode.Read))
                {
                    var e = z.GetEntry("resources/app/LICENSE");
                    if (e != null) { using (var s = e.Open()) using (var f = File.Create(tmp)) s.CopyTo(f); Process.Start(new ProcessStartInfo("notepad.exe", "\"" + tmp + "\"") { UseShellExecute = true }); return; }
                }
            }
            catch { }
            try { Process.Start(new ProcessStartInfo("https://www.gnu.org/licenses/gpl-3.0.html") { UseShellExecute = true }); } catch { }
        }

        void Begin()
        {
            sc.Options = false;
            var job = new Job { Dir = sc.InstallDir, Desktop = sc.OptDesktop, StartMenu = sc.OptStartMenu };
            sc.Job = job; sc.Shown = 0; warmStep = 0;
            Go(Phase.Working);
            Sfx.Play("engage");
            // the copying runs just below normal priority, so the animation always gets the processor first
            worker = new Thread(() => { if (uninstall) job.RunUninstall(); else job.RunInstall(); }) { IsBackground = true, Priority = ThreadPriority.BelowNormal };
            worker.Start();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (sc.Phase == Phase.Working) { e.Cancel = true; return; }
            base.OnFormClosing(e);
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            Application.Idle -= OnIdle;
            Sfx.CloseAll();
            try { if (timerRes) timeEndPeriod(1); } catch { }
            base.OnFormClosed(e);
            if (uninstall && sc.Phase == Phase.Finish)
            {
                try
                {
                    var me = Application.ExecutablePath; var dir = Path.GetDirectoryName(me);
                    Process.Start(new ProcessStartInfo("cmd.exe", "/c ping 127.0.0.1 -n 3 > nul & del /f /q \"" + me + "\" & rmdir \"" + dir + "\"") { CreateNoWindow = true, UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden, WorkingDirectory = Path.GetTempPath() });
                }
                catch { }
            }
        }
    }

    static class Program
    {
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

        [STAThread]
        static void Main(string[] args)
        {
            bool uninstall = !Res.Has("payload.zip") || Array.IndexOf(args, "--uninstall") >= 0;
            if (args.Length >= 2 && args[0] == "--render") { Render(args[1], uninstall); return; }
            // --update <folder>: started by JOYRYX's updater. Only a folder that already holds JOYRYX is accepted.
            int ui = Array.IndexOf(args, "--update");
            if (!uninstall && ui >= 0 && ui + 1 < args.Length)
            {
                try { var d = Path.GetFullPath(args[ui + 1].Trim('"')).TrimEnd('\\', '/'); if (File.Exists(Path.Combine(d, Info.AppExe))) SetupForm.UpdateDir = d; } catch { }
            }
            if (args.Length >= 1 && args[0] == "--bench")
            {
                float sc = args.Length >= 2 ? float.Parse(args[1], System.Globalization.CultureInfo.InvariantCulture) : 1.5f;
                var scn = new Scene(sc) { Uninstall = uninstall };
                var jb = new Job { Total = 352L * 1048576, Status = "Adding the retro consoles", File = "resources/app/emulator/data/cores/x.data" };
                using (var bmp = new Bitmap((int)(Scene.W * sc), (int)(Scene.H * sc), PixelFormat.Format32bppPArgb))
                using (var g = Graphics.FromImage(bmp))
                {
                    var w0 = Stopwatch.StartNew();
                    for (float wt = 0; wt <= 3.2f; wt += 1 / 30f) scn.Warm(Phase.Intro, wt, 0, wt);
                    Console.WriteLine("warm intro: " + w0.ElapsedMilliseconds + " ms");
                    w0.Restart();
                    for (float wt = 0; wt <= 2.6f; wt += 1 / 30f) scn.Warm(Phase.Finish, wt, 1, 50 + wt);
                    for (float wt = 0; wt <= 1.4f; wt += 1 / 30f) scn.Warm(Phase.Working, wt, wt / 1.4f * 0.1f, 80 + wt);
                    Console.WriteLine("warm finish+working: " + w0.ElapsedMilliseconds + " ms");
                    foreach (var ph in new[] { 0, 1, 2 })
                    {
                        scn.Phase = (Phase)ph; scn.Job = ph == 0 ? null : jb; scn.TPhase = 0; if (ph == 2) scn.Burst(262, 238, 160);
                        var sw = Stopwatch.StartNew(); int n = 120; double worst = 0;
                        for (int i = 0; i < n; i++)
                        {
                            float t = i / 60f + (ph == 0 ? 0.5f : 0.2f);
                            var f0 = sw.Elapsed.TotalMilliseconds;
                            scn.Update(t); if (ph == 1) scn.Shown = Math.Min(1, i / 120f);
                            scn.Draw(g, t);
                            var ft = sw.Elapsed.TotalMilliseconds - f0; worst = Math.Max(worst, ft);
                            if (ft > 14 && Environment.GetEnvironmentVariable("BENCH_SPIKES") != null) Console.WriteLine("  spike " + ph + " frame " + i + " t=" + t.ToString("0.00") + " " + ft.ToString("0.0") + " ms");
                        }
                        Console.WriteLine(((Phase)ph) + ": " + (sw.Elapsed.TotalMilliseconds / n).ToString("0.0") + " ms a frame, worst " + worst.ToString("0.0"));
                    }
                }
                return;
            }
            if (args.Length >= 2 && args[0] == "--selftest")
            {
                var j = new Job { Dir = args[1], Desktop = false, StartMenu = false };
                if (uninstall) j.RunUninstall(); else j.RunInstall();
                Console.WriteLine((j.Failed ? "FAILED: " + j.Error : "OK") + " bytes=" + j.Bytes + " total=" + j.Total);
                return;
            }
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            float scale = 1;
            try { using (var g = Graphics.FromHwnd(IntPtr.Zero)) scale = Math.Max(1, g.DpiX / 96f); } catch { }
            var wa = Screen.PrimaryScreen.WorkingArea;
            while (scale > 1 && (Scene.W * scale > wa.Width * 0.92f || Scene.H * scale > wa.Height * 0.92f)) scale -= 0.25f;
            try { System.Runtime.GCSettings.LatencyMode = System.Runtime.GCLatencyMode.SustainedLowLatency; } catch { }
            try { Thread.CurrentThread.Priority = ThreadPriority.AboveNormal; } catch { }
            Application.ThreadException += (s, e) => MessageBox.Show("JOYRYX Setup hit a problem:\n\n" + e.Exception.Message, "JOYRYX Setup");
            Application.Run(new SetupForm(uninstall, scale));
        }

        // preview frames: --render <folder>
        static void Render(string dir, bool uninstall)
        {
            Directory.CreateDirectory(dir);
            var sc = new Scene(1) { Uninstall = uninstall };
            var job = new Job { Total = 352L * 1048576, Status = "Adding the retro consoles", File = "resources/app/emulator/data/cores/snes9x-legacy-wasm.data" };
            var shots = new List<KeyValuePair<string, float[]>>();
            // name, phase, time-in-phase, progress
            float[][] plan = { new[] { 0f, 0.5f, 0 }, new[] { 0f, 1.25f, 0 }, new[] { 0f, 1.75f, 0 }, new[] { 0f, 3.2f, 0 }, new[] { 1f, 0.3f, 0.02f }, new[] { 1f, 2.0f, 0.38f }, new[] { 1f, 5.0f, 0.74f }, new[] { 2f, 0.25f, 1 }, new[] { 2f, 0.9f, 1 }, new[] { 2f, 2.4f, 1 }, new[] { 4f, 1.0f, 0 } };
            float clock = 0; int n = 0;
            foreach (var p in plan)
            {
                n++;
                using (var bmp = new Bitmap((int)Scene.W, (int)Scene.H, PixelFormat.Format32bppPArgb))
                using (var g = Graphics.FromImage(bmp))
                {
                    if (p[0] == 4) { sc.Options = true; sc.Phase = Phase.Intro; sc.TPhase = clock - 10; }
                    else { sc.Options = false; sc.Phase = (Phase)(int)p[0]; }
                    sc.Job = sc.Phase == Phase.Intro ? null : job;
                    if (sc.Phase == Phase.Working) { job.Status = p[2] < 0.5 ? "Installing the JOYRYX engine" : "Adding the retro consoles"; }
                    float start = clock + 1; if (p[0] != 4) sc.TPhase = start;
                    // advance particles to the moment
                    if (sc.Phase == Phase.Finish) { sc.Burst(262, 238, 160); }
                    for (float tt = clock; tt < start + p[1]; tt += 1 / 30f) { sc.Update(tt); if (sc.Job != null) sc.Shown = p[2]; }
                    sc.Shown = p[2];
                    sc.Draw(g, start + p[1]);
                    clock = start + p[1] + 1;
                    bmp.Save(Path.Combine(dir, n.ToString("00") + ".png"), ImageFormat.Png);
                }
            }
        }
    }
}
