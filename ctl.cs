// Joyryx's PC controls: display modes, sound devices and volume, and typed input from the phone remote.
// Loaded by pcctl.js into a PowerShell helper with Add-Type. Every method returns a JSON string.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class RallyCtl
{
    static string Q(string s)
    {
        if (s == null) return "null";
        var b = new StringBuilder("\"");
        foreach (char c in s)
        {
            if (c == '"') b.Append("\\\"");
            else if (c == '\\') b.Append("\\\\");
            else if (c < 32) b.AppendFormat("\\u{0:x4}", (int)c);
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }

    // ---------------- Displays ----------------
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct DEVMODE
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
        public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
        public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
        public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
        public short dmLogPixels;
        public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
        public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct DISPLAY_DEVICE
    {
        public int cb;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
        public int StateFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
    }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string dev, uint i, ref DISPLAY_DEVICE dd, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string dev, ref DEVMODE dm, IntPtr hwnd, uint flags, IntPtr lParam);

    public static string Displays()
    {
        var outp = new List<string>();
        for (uint i = 0; i < 16; i++)
        {
            var dd = new DISPLAY_DEVICE(); dd.cb = Marshal.SizeOf(dd);
            if (!EnumDisplayDevices(null, i, ref dd, 0)) break;
            if ((dd.StateFlags & 1) == 0) continue; // not part of the desktop
            var mon = new DISPLAY_DEVICE(); mon.cb = Marshal.SizeOf(mon);
            string monName = EnumDisplayDevices(dd.DeviceName, 0, ref mon, 0) ? mon.DeviceString : "";
            var cur = new DEVMODE(); cur.dmSize = (short)Marshal.SizeOf(cur);
            EnumDisplaySettings(dd.DeviceName, -1, ref cur);
            var seen = new HashSet<string>(); var modes = new List<string>();
            var dm = new DEVMODE(); dm.dmSize = (short)Marshal.SizeOf(dm);
            for (int m = 0; EnumDisplaySettings(dd.DeviceName, m, ref dm); m++)
            {
                if (dm.dmBitsPerPel != 32 || dm.dmPelsWidth < 1024) continue;
                string k = dm.dmPelsWidth + "x" + dm.dmPelsHeight + "@" + dm.dmDisplayFrequency;
                if (seen.Add(k)) modes.Add("[" + dm.dmPelsWidth + "," + dm.dmPelsHeight + "," + dm.dmDisplayFrequency + "]");
            }
            outp.Add("{\"dev\":" + Q(dd.DeviceName) + ",\"gpu\":" + Q(dd.DeviceString) + ",\"monitor\":" + Q(monName) +
                ",\"primary\":" + ((dd.StateFlags & 4) != 0 ? "true" : "false") +
                ",\"x\":" + cur.dmPositionX + ",\"y\":" + cur.dmPositionY + ",\"w\":" + cur.dmPelsWidth + ",\"h\":" + cur.dmPelsHeight + ",\"hz\":" + cur.dmDisplayFrequency +
                ",\"modes\":[" + string.Join(",", modes) + "]}");
        }
        return "[" + string.Join(",", outp) + "]";
    }

    public static string SetMode(string dev, int w, int h, int hz)
    {
        var dm = new DEVMODE(); dm.dmSize = (short)Marshal.SizeOf(dm);
        if (!EnumDisplaySettings(dev, -1, ref dm)) return "{\"error\":\"display not found\"}";
        dm.dmPelsWidth = w; dm.dmPelsHeight = h;
        dm.dmFields = 0x80000 | 0x100000;
        if (hz > 0) { dm.dmDisplayFrequency = hz; dm.dmFields |= 0x400000; }
        int r = ChangeDisplaySettingsEx(dev, ref dm, IntPtr.Zero, 0x01, IntPtr.Zero); // CDS_UPDATEREGISTRY
        return "{\"code\":" + r + "}";
    }

    // ---------------- Keyboard and mouse (phone remote, HDR shortcut) ----------------
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)] struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public INPUTUNION u; }
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);

    static INPUT Key(ushort vk, ushort scan, uint flags) { var i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.wScan = scan; i.u.ki.dwFlags = flags; return i; }
    static INPUT Mouse(int dx, int dy, uint data, uint flags) { var i = new INPUT(); i.type = 0; i.u.mi.dx = dx; i.u.mi.dy = dy; i.u.mi.mouseData = data; i.u.mi.dwFlags = flags; return i; }
    static uint Send(List<INPUT> l) { var a = l.ToArray(); return SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))); }

    public static string Type(string text)
    {
        var l = new List<INPUT>();
        foreach (char c in text)
        {
            if (c == '\n') { l.Add(Key(0x0D, 0, 0)); l.Add(Key(0x0D, 0, 2)); continue; }
            l.Add(Key(0, c, 4)); l.Add(Key(0, c, 4 | 2)); // KEYEVENTF_UNICODE, KEYUP
        }
        return "{\"sent\":" + Send(l) + "}";
    }
    // Named keys: enter, back, tab, esc, up, down, left, right, space, win, alttab, hdr, volup, voldown, mute, playpause
    public static string Press(string name)
    {
        var vk = new Dictionary<string, ushort> { { "enter", 0x0D }, { "back", 0x08 }, { "tab", 0x09 }, { "esc", 0x1B }, { "up", 0x26 }, { "down", 0x28 }, { "left", 0x25 }, { "right", 0x27 },
            { "space", 0x20 }, { "win", 0x5B }, { "volup", 0xAF }, { "voldown", 0xAE }, { "mute", 0xAD }, { "playpause", 0xB3 }, { "next", 0xB0 }, { "prev", 0xB1 } };
        var l = new List<INPUT>();
        if (name == "hdr") // Win + Alt + B turns Windows HDR on or off
        {
            l.Add(Key(0x5B, 0, 0)); l.Add(Key(0x12, 0, 0)); l.Add(Key(0x42, 0, 0));
            l.Add(Key(0x42, 0, 2)); l.Add(Key(0x12, 0, 2)); l.Add(Key(0x5B, 0, 2));
        }
        else if (name == "alttab") { l.Add(Key(0x12, 0, 0)); l.Add(Key(0x09, 0, 0)); l.Add(Key(0x09, 0, 2)); l.Add(Key(0x12, 0, 2)); }
        else if (vk.ContainsKey(name))
        {
            ushort v = vk[name]; uint ext = (v >= 0x25 && v <= 0x28) ? 1u : 0u;
            l.Add(Key(v, 0, ext)); l.Add(Key(v, 0, ext | 2));
        }
        else return "{\"error\":\"unknown key\"}";
        return "{\"sent\":" + Send(l) + "}";
    }
    public static string MouseMove(int dx, int dy) { return "{\"sent\":" + Send(new List<INPUT> { Mouse(dx, dy, 0, 0x0001) }) + "}"; }
    public static string MouseClick(string btn)
    {
        uint down = btn == "right" ? 0x0008u : 0x0002u, up = btn == "right" ? 0x0010u : 0x0004u;
        return "{\"sent\":" + Send(new List<INPUT> { Mouse(0, 0, 0, down), Mouse(0, 0, 0, up) }) + "}";
    }
    public static string MouseButton(string btn, bool down)
    {
        uint f = btn == "right" ? (down ? 0x0008u : 0x0010u) : (down ? 0x0002u : 0x0004u);
        return "{\"sent\":" + Send(new List<INPUT> { Mouse(0, 0, 0, f) }) + "}";
    }
    // Key combos like "ctrl+shift+m" (for Discord's mute shortcut) or "alt+f4"
    public static string Combo(string combo)
    {
        var mods = new Dictionary<string, ushort> { { "ctrl", 0x11 }, { "shift", 0x10 }, { "alt", 0x12 }, { "win", 0x5B } };
        var named = new Dictionary<string, ushort> { { "f1", 0x70 }, { "f2", 0x71 }, { "f3", 0x72 }, { "f4", 0x73 }, { "f5", 0x74 }, { "f6", 0x75 }, { "f7", 0x76 }, { "f8", 0x77 }, { "f9", 0x78 }, { "f10", 0x79 }, { "f11", 0x7A }, { "f12", 0x7B },
            { "enter", 0x0D }, { "esc", 0x1B }, { "tab", 0x09 }, { "space", 0x20 }, { "back", 0x08 }, { "up", 0x26 }, { "down", 0x28 }, { "left", 0x25 }, { "right", 0x27 }, { "home", 0x24 }, { "end", 0x23 } };
        var down = new List<ushort>();
        foreach (var raw in combo.ToLowerInvariant().Split('+'))
        {
            var k = raw.Trim(); ushort v;
            if (mods.ContainsKey(k)) v = mods[k];
            else if (named.ContainsKey(k)) v = named[k];
            else if (k.Length == 1 && char.IsLetterOrDigit(k[0])) v = (ushort)char.ToUpperInvariant(k[0]);
            else return "{\"error\":\"unknown key " + k + "\"}";
            down.Add(v);
        }
        var l = new List<INPUT>();
        foreach (var v in down) l.Add(Key(v, 0, 0));
        for (int i = down.Count - 1; i >= 0; i--) l.Add(Key(down[i], 0, 2));
        return "{\"sent\":" + Send(l) + "}";
    }
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hgt, uint flags);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    // Couch handoff: moves a game's window to another screen (works for windowed and borderless games)
    public static string MoveWin(long hwnd, int x, int y, int w, int h)
    {
        var p = new IntPtr(hwnd);
        bool max = IsZoomed(p);
        if (max) ShowWindow(p, 9); // restore first so it can move
        bool ok = SetWindowPos(p, IntPtr.Zero, x, y, w, h, 0x0004 | 0x0040); // no z-order change, show
        if (max) ShowWindow(p, 3);
        return "{\"ok\":" + (ok ? "true" : "false") + "}";
    }
    public static string Scroll(int amount) { return "{\"sent\":" + Send(new List<INPUT> { Mouse(0, 0, (uint)amount, 0x0800) }) + "}"; }

    // ---------------- Sound ----------------
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom { }
    [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigCom { }

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
        [PreserveSig] int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
    }
    [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int Item(int index, out IMMDevice device);
    }
    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
        [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore store);
        [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        [PreserveSig] int GetState(out int state);
    }
    [StructLayout(LayoutKind.Sequential)] struct PROPERTYKEY { public Guid fmtid; public int pid; }
    [StructLayout(LayoutKind.Sequential)] struct PROPVARIANT { public short vt; short r1, r2, r3; public IntPtr p; IntPtr p2; }
    [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int GetAt(int i, out PROPERTYKEY key);
        [PreserveSig] int GetValue(ref PROPERTYKEY key, out PROPVARIANT value);
    }
    [Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        [PreserveSig] int GetMixFormat(); [PreserveSig] int GetDeviceFormat(); [PreserveSig] int ResetDeviceFormat(); [PreserveSig] int SetDeviceFormat();
        [PreserveSig] int GetProcessingPeriod(); [PreserveSig] int SetProcessingPeriod(); [PreserveSig] int GetShareMode(); [PreserveSig] int SetShareMode();
        [PreserveSig] int GetPropertyValue(); [PreserveSig] int SetPropertyValue();
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
    }
    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        [PreserveSig] int RegisterControlChangeNotify(IntPtr n); [PreserveSig] int UnregisterControlChangeNotify(IntPtr n);
        [PreserveSig] int GetChannelCount(out int c);
        [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid ctx);
        [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
        [PreserveSig] int GetMasterVolumeLevel(out float db);
        [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
        [PreserveSig] int SetChannelVolumeLevel(int ch, float db, ref Guid ctx);
        [PreserveSig] int SetChannelVolumeLevelScalar(int ch, float level, ref Guid ctx);
        [PreserveSig] int GetChannelVolumeLevel(int ch, out float db);
        [PreserveSig] int GetChannelVolumeLevelScalar(int ch, out float level);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }
    [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionManager2
    {
        [PreserveSig] int GetAudioSessionControl(IntPtr guid, int flags, out IntPtr ctl);
        [PreserveSig] int GetSimpleAudioVolume(IntPtr guid, int flags, out IntPtr vol);
        [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator e);
    }
    [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionEnumerator
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int GetSession(int i, out IAudioSessionControl2 s);
    }
    [Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionControl2
    {
        [PreserveSig] int GetState(out int state);
        [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        [PreserveSig] int SetDisplayName(); [PreserveSig] int GetIconPath(); [PreserveSig] int SetIconPath();
        [PreserveSig] int GetGroupingParam(); [PreserveSig] int SetGroupingParam();
        [PreserveSig] int RegisterAudioSessionNotification(); [PreserveSig] int UnregisterAudioSessionNotification();
        [PreserveSig] int GetSessionIdentifier(); [PreserveSig] int GetSessionInstanceIdentifier();
        [PreserveSig] int GetProcessId(out int pid);
        [PreserveSig] int IsSystemSoundsSession();
    }
    [Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISimpleAudioVolume
    {
        [PreserveSig] int SetMasterVolume(float level, ref Guid ctx);
        [PreserveSig] int GetMasterVolume(out float level);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
        [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    static IMMDeviceEnumerator Enum() { return (IMMDeviceEnumerator)new MMDeviceEnumeratorCom(); }
    static string NameOf(IMMDevice d)
    {
        IPropertyStore ps; if (d.OpenPropertyStore(0, out ps) != 0) return "";
        var k = new PROPERTYKEY { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
        PROPVARIANT v; if (ps.GetValue(ref k, out v) != 0 || v.vt != 31) return "";
        return Marshal.PtrToStringUni(v.p);
    }
    static IAudioEndpointVolume Vol(IMMDevice d)
    {
        var iid = typeof(IAudioEndpointVolume).GUID; object o;
        if (d.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return null;
        return (IAudioEndpointVolume)o;
    }
    static IMMDevice DefaultOut() { IMMDevice d; return Enum().GetDefaultAudioEndpoint(0, 1, out d) == 0 ? d : null; }

    // Output devices, which one is in use, and its volume
    public static string Audio()
    {
        var en = Enum(); IMMDeviceCollection col;
        if (en.EnumAudioEndpoints(0, 1, out col) != 0) return "{\"error\":\"no sound devices\"}";
        string defId = ""; var def = DefaultOut(); if (def != null) def.GetId(out defId);
        int n; col.GetCount(out n); var list = new List<string>();
        for (int i = 0; i < n; i++) { IMMDevice d; col.Item(i, out d); string id; d.GetId(out id); list.Add("{\"id\":" + Q(id) + ",\"name\":" + Q(NameOf(d)) + ",\"on\":" + (id == defId ? "true" : "false") + "}"); }
        float lvl = 0; bool mute = false;
        if (def != null) { var v = Vol(def); if (v != null) { v.GetMasterVolumeLevelScalar(out lvl); v.GetMute(out mute); } }
        return "{\"devices\":[" + string.Join(",", list) + "],\"volume\":" + Math.Round(lvl * 100) + ",\"mute\":" + (mute ? "true" : "false") + "}";
    }
    public static string SetDefault(string id)
    {
        var pc = (IPolicyConfig)new PolicyConfigCom();
        int a = pc.SetDefaultEndpoint(id, 0), b = pc.SetDefaultEndpoint(id, 1), c = pc.SetDefaultEndpoint(id, 2);
        return "{\"code\":" + (a | b | c) + "}";
    }
    public static string SetVolume(int pct)
    {
        var d = DefaultOut(); if (d == null) return "{\"error\":\"no sound device\"}";
        var v = Vol(d); var g = Guid.Empty;
        v.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, pct)) / 100f, ref g);
        return "{\"volume\":" + pct + "}";
    }
    public static string SetMute(bool m)
    {
        var d = DefaultOut(); if (d == null) return "{\"error\":\"no sound device\"}";
        var g = Guid.Empty; Vol(d).SetMute(m, ref g); return "{\"mute\":" + (m ? "true" : "false") + "}";
    }
    static IAudioSessionEnumerator Sessions()
    {
        var d = DefaultOut(); if (d == null) return null;
        var iid = typeof(IAudioSessionManager2).GUID; object o;
        if (d.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) return null;
        IAudioSessionEnumerator e; return ((IAudioSessionManager2)o).GetSessionEnumerator(out e) == 0 ? e : null;
    }
    // Apps that are playing sound, each with its own volume
    public static string Apps()
    {
        var e = Sessions(); if (e == null) return "[]";
        int n; e.GetCount(out n); var list = new List<string>(); var seen = new HashSet<int>();
        for (int i = 0; i < n; i++)
        {
            IAudioSessionControl2 s; if (e.GetSession(i, out s) != 0) continue;
            int pid; s.GetProcessId(out pid); if (pid == 0 || !seen.Add(pid)) continue;
            int st; s.GetState(out st); if (st == 2) continue; // expired
            string name = ""; try { var p = Process.GetProcessById(pid); name = string.IsNullOrEmpty(p.MainWindowTitle) ? p.ProcessName : p.ProcessName; } catch { continue; }
            var sv = (ISimpleAudioVolume)s; float lvl; bool mute; sv.GetMasterVolume(out lvl); sv.GetMute(out mute);
            list.Add("{\"pid\":" + pid + ",\"name\":" + Q(name) + ",\"volume\":" + Math.Round(lvl * 100) + ",\"mute\":" + (mute ? "true" : "false") + "}");
        }
        return "[" + string.Join(",", list) + "]";
    }
    public static string SetAppVolume(int pid, int pct)
    {
        var e = Sessions(); if (e == null) return "{\"error\":\"no sound device\"}";
        int n; e.GetCount(out n); int done = 0; var g = Guid.Empty;
        for (int i = 0; i < n; i++)
        {
            IAudioSessionControl2 s; if (e.GetSession(i, out s) != 0) continue;
            int p; s.GetProcessId(out p); if (p != pid) continue;
            ((ISimpleAudioVolume)s).SetMasterVolume(Math.Max(0, Math.Min(100, pct)) / 100f, ref g); done++;
        }
        return "{\"done\":" + done + "}";
    }
}
