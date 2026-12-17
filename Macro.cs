using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MacroApp
{
    public class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            // WebView2 (the window) is packed inside the exe: one file to download.
            AppDomain.CurrentDomain.AssemblyResolve += Libs.Resolve;
            Run(args);
        }

        // Kept apart from Main: the JIT must not meet a library type before the resolver is in place.
        [MethodImpl(MethodImplOptions.NoInlining)]
        static void Run(string[] args)
        {
            bool first;
            using (var single = new Mutex(true, "Local\\MacroApp", out first))
            using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\MacroAppShow"))
            {
                if (!first) { show.Set(); return; }   // already running: its window comes up instead
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MacroContext(Array.IndexOf(args, "--startup") >= 0, show));
            }
        }
    }

    // Italian if Windows speaks Italian, English otherwise.
    public static class L
    {
        public static readonly bool It = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "it";
        public static string T(string it, string en) { return It ? it : en; }

        public static Icon AppIcon(string name, Size size)
        {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
                return s == null ? SystemIcons.Application : new Icon(s, size);
        }
    }

    public static class Libs
    {
        static readonly Dictionary<string, Assembly> Loaded = new Dictionary<string, Assembly>();

        public static Stream Open(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }

        static byte[] Resource(string name)
        {
            using (Stream s = Open(name))
            {
                if (s == null) return null;
                var m = new MemoryStream();
                s.CopyTo(m);
                return m.ToArray();
            }
        }

        public static Assembly Resolve(object sender, ResolveEventArgs e)
        {
            string file = new AssemblyName(e.Name).Name + ".dll";
            lock (Loaded)
            {
                Assembly a;
                if (Loaded.TryGetValue(file, out a)) return a;
                byte[] bytes = Resource(file);
                if (bytes == null) return null;
                a = Assembly.Load(bytes);
                Loaded[file] = a;
                return a;
            }
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern IntPtr LoadLibrary(string path);

        // WebView2's loader is native: it can't be loaded from memory, so it goes to disk once, the one for this processor.
        public static void LoadWebViewLoader(string folder)
        {
            string arch = Environment.GetEnvironmentVariable("PROCESSOR_ARCHITECTURE");
            string name = arch == "ARM64" ? "WebView2Loader.arm64.dll" : IntPtr.Size == 4 ? "WebView2Loader.x86.dll" : "WebView2Loader.x64.dll";
            byte[] bytes = Resource(name);
            string path = Path.Combine(folder, "WebView2Loader.dll");
            Directory.CreateDirectory(folder);
            if (!File.Exists(path) || new FileInfo(path).Length != bytes.Length) File.WriteAllBytes(path, bytes);
            if (LoadLibrary(path) == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        }
    }

    public static class Json
    {
        static readonly JavaScriptSerializer S = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        public static string Write(object o) { return S.Serialize(o); }
        public static T Read<T>(string s) { return S.Deserialize<T>(s); }
    }

    // ── The macros file, as the window writes it (ui\app.js cleans it before saving) ──

    public class Doc { public DocSettings settings; public List<MacroDef> macros; }
    public class DocSettings { public bool enabled = true; public Trigger stopKey; }
    public class Trigger { public string type; public int vk; public string btn; public List<string> mods; }
    public class KeyDef { public int vk; }
    public class StepDef { public string type, action, button; public List<KeyDef> keys; public List<int> hold, ms; public int x, y, clicks; }
    public class MacroDef { public string id, mode, process; public int times; public bool block = true; public Trigger trigger; public List<StepDef> steps; }

    // ── Windows: hooks and SendInput ─────────────────────────────────────────

    public static class Native
    {
        // stamped on every event we send: the hooks recognise it and let it through untouched
        public static readonly IntPtr Magic = new IntPtr(0x4D41434F);

        public delegate IntPtr HookProc(int code, IntPtr wParam, IntPtr lParam);

        [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x, y; }
        [StructLayout(LayoutKind.Sequential)] public struct KBDLLHOOKSTRUCT { public uint vkCode, scanCode, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct MSLLHOOKSTRUCT { public POINT pt; public uint mouseData, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public POINT pt; }
        [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
        [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }

        [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr mod, uint thread);
        [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wParam, IntPtr lParam);
        [DllImport("user32.dll")] public static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
        [DllImport("kernel32.dll")] public static extern IntPtr GetModuleHandle(string name);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
        [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
        [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
        [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetKeyNameText(int lParam, StringBuilder name, int size);
        [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
        [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder name, ref int size);
        [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
        [DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint ms);
        [DllImport("winmm.dll")] public static extern uint timeEndPeriod(uint ms);

        // "wow" for C:\...\Wow.exe: how the macros file names a program, whatever the user typed
        public static string ProcessKey(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            s = s.Trim().ToLowerInvariant();
            s = s.Substring(Math.Max(s.LastIndexOf('\\'), s.LastIndexOf('/')) + 1);
            return s.EndsWith(".exe") ? s.Substring(0, s.Length - 4) : s;
        }

        // The program of the window in front, cheap enough to ask every few milliseconds. "" if Windows won't say.
        public static string ForegroundProcess()
        {
            uint pid;
            GetWindowThreadProcessId(GetForegroundWindow(), out pid);
            IntPtr h = OpenProcess(0x1000, false, pid);   // PROCESS_QUERY_LIMITED_INFORMATION
            if (h == IntPtr.Zero) return "";
            try
            {
                var b = new StringBuilder(1024);
                int n = b.Capacity;
                return QueryFullProcessImageName(h, 0, b, ref n) ? ProcessKey(b.ToString(0, n)) : "";
            }
            finally { CloseHandle(h); }
        }

        public static bool InWindow(IntPtr hwnd, IntPtr ours) { return hwnd != IntPtr.Zero && GetAncestor(hwnd, 2) == ours; }   // GA_ROOT

        static void Send(INPUT i) { SendInput(1, new[] { i }, Marshal.SizeOf(typeof(INPUT))); }

        // Scan codes, not just virtual keys: games that read the keyboard directly (DirectInput) see them too.
        public static void Key(int vk, bool down)
        {
            uint sc = MapVirtualKey((uint)vk, 4);   // MAPVK_VK_TO_VSC_EX: 0xE0xx for extended keys (arrows, right Ctrl...)
            var i = new INPUT { type = 1 };
            i.u.ki.wVk = (ushort)vk;
            i.u.ki.wScan = (ushort)(sc & 0xFF);
            i.u.ki.dwFlags = (down ? 0u : 2u) | (sc != 0 ? 8u : 0u) | ((sc >> 8) == 0xE0 || (sc >> 8) == 0xE1 ? 1u : 0u);
            i.u.ki.extra = Magic;
            Send(i);
        }

        public static void Button(string button, bool down)
        {
            uint flags, data = 0;
            switch (button)
            {
                case "left":   flags = down ? 0x0002u : 0x0004u; break;
                case "right":  flags = down ? 0x0008u : 0x0010u; break;
                case "middle": flags = down ? 0x0020u : 0x0040u; break;
                case "x1":     flags = down ? 0x0080u : 0x0100u; data = 1; break;
                case "x2":     flags = down ? 0x0080u : 0x0100u; data = 2; break;
                default: return;
            }
            Mouse(0, 0, data, flags);
        }

        public static void Wheel(int notches) { Mouse(0, 0, unchecked((uint)(notches * 120)), 0x0800); }

        // Absolute move over the whole virtual desktop (every monitor), in real pixels: the app is DPI aware.
        public static void MoveTo(int x, int y)
        {
            int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
            int nx = (int)Math.Round((x - vx) * 65535.0 / Math.Max(1, vw - 1));
            int ny = (int)Math.Round((y - vy) * 65535.0 / Math.Max(1, vh - 1));
            Mouse(nx, ny, 0, 0x0001 | 0x8000 | 0x4000);   // MOVE | ABSOLUTE | VIRTUALDESK
        }

        static void Mouse(int dx, int dy, uint data, uint flags)
        {
            var i = new INPUT { type = 0 };
            i.u.mi.dx = dx; i.u.mi.dy = dy; i.u.mi.mouseData = data; i.u.mi.dwFlags = flags; i.u.mi.extra = Magic;
            Send(i);
        }

        // The key's name in the keyboard layout of this PC: "ò" stays "ò" on an Italian keyboard.
        public static string KeyName(int vk)
        {
            uint sc = MapVirtualKey((uint)vk, 4);
            var b = new StringBuilder(64);
            if (sc != 0 && GetKeyNameText((int)(((sc & 0xFF) << 16) | ((sc >> 8) != 0 ? 1u << 24 : 0u)), b, 64) > 0) return b.ToString();
            return "VK " + vk.ToString("X2");
        }
    }

    // ── The engine: listens to keyboard and mouse, starts and stops macros ────

    // The hooks live on a thread of their own, so a busy window never makes the mouse lag.
    // Each macro plays on its own thread.
    public static class Engine
    {
        public static event Action<Dictionary<string, object>> Event;   // for the window: running, captured, recorded

        static readonly object Sync = new object();
        static readonly HashSet<int> held = new HashSet<int>();            // keys physically down right now
        static readonly HashSet<string> eaten = new HashSet<string>();     // inputs whose "down" we swallowed: the "up" goes too
        static readonly Dictionary<string, Runner> running = new Dictionary<string, Runner>();
        static readonly Native.HookProc keyProc = KeyHook, mouseProc = MouseHook;   // fields: the GC must not collect them

        static List<MacroDef> macros = new List<MacroDef>();
        static Trigger stopKey;
        static bool enabled = true;
        static IntPtr window;                // our own window: what happens there is never recorded
        static string capture;               // null, "trigger", "key" or "point"
        static string modAlone;              // capture: a modifier went down and nothing else yet
        static bool recording;
        static List<Dictionary<string, object>> recorded = new List<Dictionary<string, object>>();

        static readonly int[][] Mods = { new[] { 0xA2, 0xA3, 0x11 }, new[] { 0xA0, 0xA1, 0x10 }, new[] { 0xA4, 0xA5, 0x12 }, new[] { 0x5B, 0x5C } };
        static readonly string[] ModNames = { "ctrl", "shift", "alt", "win" };

        public static void Start(IntPtr ourWindow)
        {
            window = ourWindow;
            var t = new Thread(() =>
            {
                IntPtr mod = Native.GetModuleHandle(null);
                Native.SetWindowsHookEx(13, keyProc, mod, 0);     // WH_KEYBOARD_LL
                Native.SetWindowsHookEx(14, mouseProc, mod, 0);   // WH_MOUSE_LL
                Native.MSG msg;
                while (Native.GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) { }
            });
            t.IsBackground = true;
            t.Priority = ThreadPriority.Highest;
            t.Start();
        }

        public static void SetDoc(Doc doc)
        {
            lock (Sync)
            {
                macros = doc.macros ?? new List<MacroDef>();
                foreach (var m in macros) { if (m.steps == null) m.steps = new List<StepDef>(); m.process = Native.ProcessKey(m.process); }
                enabled = doc.settings == null || doc.settings.enabled;
                stopKey = doc.settings == null ? null : doc.settings.stopKey;
                if (!enabled) foreach (var r in running.Values) r.Stop();
            }
        }

        public static void Capture(string kind) { lock (Sync) { capture = kind; modAlone = null; } }

        public static void Record(bool on)
        {
            List<Dictionary<string, object>> done = null;
            lock (Sync)
            {
                if (on) { recorded = new List<Dictionary<string, object>>(); recording = true; return; }
                if (recording) done = recorded;
                recording = false;
                recorded = new List<Dictionary<string, object>>();
            }
            if (done != null) Notify(new Dictionary<string, object> { { "t", "recorded" }, { "events", done } });
        }

        public static void CancelRecording() { lock (Sync) { recording = false; recorded = new List<Dictionary<string, object>>(); } }

        // "Try it": the same macro, three seconds later, so there is time to switch window.
        public static void Test(string id)
        {
            lock (Sync)
            {
                Runner r;
                if (running.TryGetValue(id, out r)) { r.Stop(); return; }
                var m = macros.Find(x => x.id == id);
                if (m != null) Begin(new Runner(m, null, 3000, true));
            }
        }

        public static void StopAll() { lock (Sync) foreach (var r in running.Values) r.Stop(); }

        // At exit: stop everything and give each macro a moment to let go of the keys it holds down.
        public static void StopAllAndWait(int ms)
        {
            StopAll();
            var until = DateTime.UtcNow.AddMilliseconds(ms);
            while (DateTime.UtcNow < until) { lock (Sync) if (running.Count == 0) return; Thread.Sleep(10); }
        }

        static void Begin(Runner r)
        {
            running[r.M.id] = r;
            r.Start();
            Running();
        }

        internal static void Done(Runner r)
        {
            lock (Sync)
            {
                Runner now;
                if (running.TryGetValue(r.M.id, out now) && now == r) running.Remove(r.M.id);
                Running();
            }
        }

        static void Running() { Notify(new Dictionary<string, object> { { "t", "running" }, { "ids", new List<string>(running.Keys) } }); }

        static void Notify(Dictionary<string, object> m)
        {
            var e = Event;
            if (e != null) e(m);   // the window marshals it to its own thread
        }

        static IntPtr KeyHook(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0)
            {
                var k = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.KBDLLHOOKSTRUCT));
                if (k.extra != Native.Magic)
                {
                    int msg = wParam.ToInt32(), vk = (int)k.vkCode;
                    bool down = msg == 0x100 || msg == 0x104;   // WM_KEYDOWN, WM_SYSKEYDOWN
                    lock (Sync)
                    {
                        bool repeat = down && held.Contains(vk);
                        if (down) held.Add(vk); else held.Remove(vk);
                        if (OnInput("k" + vk, down, repeat, IsMod(vk), Native.GetForegroundWindow() == window,
                                    () => new Dictionary<string, object> { { "k", "key" }, { "vk", vk }, { "name", Native.KeyName(vk) } }))
                            return (IntPtr)1;
                    }
                }
            }
            return Native.CallNextHookEx(IntPtr.Zero, code, wParam, lParam);
        }

        static IntPtr MouseHook(int code, IntPtr wParam, IntPtr lParam)
        {
            int msg = wParam.ToInt32();
            if (code >= 0 && msg != 0x200)   // WM_MOUSEMOVE, by far the busiest, has nothing for us
            {
                var m = (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT));
                if (m.extra != Native.Magic && OnMouse(msg, m)) return (IntPtr)1;
            }
            return Native.CallNextHookEx(IntPtr.Zero, code, wParam, lParam);
        }

        static bool OnMouse(int msg, Native.MSLLHOOKSTRUCT m)
        {
            string btn;
            bool down = false;
            switch (msg)
            {
                case 0x201: btn = "left"; down = true; break;
                case 0x202: btn = "left"; break;
                case 0x204: btn = "right"; down = true; break;
                case 0x205: btn = "right"; break;
                case 0x207: btn = "middle"; down = true; break;
                case 0x208: btn = "middle"; break;
                case 0x20B: btn = (m.mouseData >> 16) == 1 ? "x1" : "x2"; down = true; break;
                case 0x20C: btn = (m.mouseData >> 16) == 1 ? "x1" : "x2"; break;
                case 0x20A:   // wheel: only recorded
                    lock (Sync)
                        if (recording && !Native.InWindow(Native.WindowFromPoint(m.pt), window))
                            Record(new Dictionary<string, object> { { "k", "wheel" }, { "dir", (short)(m.mouseData >> 16) > 0 ? "up" : "down" } }, true);
                    return false;
                default: return false;
            }
            lock (Sync)
            {
                if (capture == "point" && btn == "left" && down)
                {
                    Captured(new Dictionary<string, object> { { "x", m.pt.x }, { "y", m.pt.y } }, null);
                    eaten.Add("mleft");
                    return true;
                }
                bool ours = Native.InWindow(Native.WindowFromPoint(m.pt), window);
                int x = m.pt.x, y = m.pt.y;
                return OnInput("m" + btn, down, false, false, ours,
                               () => new Dictionary<string, object> { { "k", "mouse" }, { "btn", btn }, { "x", x }, { "y", y } });
            }
        }

        // One key or mouse button went down or up. True: swallow it. Called under the lock.
        static bool OnInput(string id, bool down, bool repeat, bool isMod, bool onOurWindow, Func<Dictionary<string, object>> what)
        {
            bool picking = capture == "trigger" || capture == "key";
            if (!down)
            {
                foreach (var r in running.Values) if (r.HeldBy == id) r.Stop();   // "while held" macros end here
                if (picking && isMod && modAlone == id) Captured(what(), id);   // a modifier alone: Ctrl, Shift...
                if (recording && !onOurWindow) Record(what(), false);
                return eaten.Remove(id);
            }

            if (capture == "point")
            {
                if (id != "k27") return false;   // Esc gives up on picking a point
                Captured(null, null);
                eaten.Add(id);
                return true;
            }
            if (picking)
            {
                if (isMod) { if (!repeat) modAlone = id; return false; }   // modifiers pass: one already down would stay stuck
                if (id == "mleft") return false;                            // the left button stays free to press Cancel
                if (capture == "key" && id[0] == 'm') return false;         // a key step takes keys only
                if (!repeat) Captured(what(), id);
                eaten.Add(id);
                return true;
            }
            if (recording)
            {
                if (!repeat && !onOurWindow) Record(what(), true);
                return false;   // nothing swallowed and no macro starts while recording
            }
            if (!enabled) return false;
            if (repeat) return eaten.Contains(id);   // auto-repeat of a held trigger: swallowed like the first press

            string mods = ModsHeld(id);
            if (running.Count > 0 && Matches(stopKey, id, mods))
            {
                foreach (var r in running.Values) r.Stop();
                eaten.Add(id);
                return true;
            }
            foreach (var m in macros)
            {
                if (!Matches(m.trigger, id, mods) || !InFront(m)) continue;   // elsewhere the key does its usual job
                Runner r;
                if (running.TryGetValue(m.id, out r)) { if (m.mode == "repeat" || m.mode == "toggle") r.Stop(); }   // press again: stop
                else Begin(new Runner(m, m.mode == "hold" ? id : null, 0, false));
                if (!m.block) return false;
                eaten.Add(id);
                return true;
            }
            return false;
        }

        static void Record(Dictionary<string, object> e, bool down)
        {
            e["down"] = down;
            e["t"] = Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency;
            recorded.Add(e);
        }

        static void Captured(Dictionary<string, object> d, string id)
        {
            var m = new Dictionary<string, object> { { "t", "captured" }, { "kind", capture } };
            if (d != null)
            {
                foreach (var kv in d) m[kv.Key] = kv.Value;
                if (id != null)
                {
                    m["mods"] = ModsHeld(id).Length == 0 ? new string[0] : ModsHeld(id).Split('+');
                    var keys = new List<Dictionary<string, object>>();   // the modifiers as keys, for a "Ctrl + C" step
                    foreach (int vk in held)
                        if (IsMod(vk) && "k" + vk != id) keys.Add(new Dictionary<string, object> { { "vk", vk }, { "name", Native.KeyName(vk) } });
                    m["modKeys"] = keys;
                }
            }
            else m["cancel"] = true;
            capture = null;
            modAlone = null;
            Notify(m);
        }

        static bool IsMod(int vk) { foreach (var g in Mods) if (Array.IndexOf(g, vk) >= 0) return true; return false; }

        // the modifiers held besides this input, as "ctrl+shift" (always in this order)
        static string ModsHeld(string id)
        {
            var on = new List<string>();
            for (int g = 0; g < Mods.Length; g++)
                foreach (int vk in Mods[g])
                    if (held.Contains(vk) && "k" + vk != id) { on.Add(ModNames[g]); break; }
            return string.Join("+", on);
        }

        // A macro tied to a program plays only while that program is the window in front.
        internal static bool InFront(MacroDef m) { return string.IsNullOrEmpty(m.process) || m.process == Native.ForegroundProcess(); }

        static bool Matches(Trigger t, string id, string mods)
        {
            if (t == null) return false;
            string tid = t.type == "key" ? "k" + t.vk : t.type == "mouse" ? "m" + t.btn : null;
            if (tid != id) return false;
            var want = new List<string>();
            foreach (string n in ModNames) if (t.mods != null && t.mods.Contains(n)) want.Add(n);
            return string.Join("+", want) == mods;
        }
    }

    // One macro playing. Every wait and every press lasts a random time inside its range, drawn again each time.
    public class Runner
    {
        public readonly MacroDef M;
        public readonly string HeldBy;   // "while held" macros: the trigger that keeps them going
        readonly int startDelay;
        readonly bool test;
        readonly ManualResetEvent stop = new ManualResetEvent(false);
        readonly List<int> keysDown = new List<int>();
        readonly List<string> buttonsDown = new List<string>();
        readonly Random rnd = new Random(Guid.NewGuid().GetHashCode());
        const int MaxMs = 3600000;

        public Runner(MacroDef m, string heldBy, int startDelay, bool test)
        {
            M = m; HeldBy = heldBy; this.startDelay = startDelay; this.test = test;
        }

        public void Start()
        {
            var t = new Thread(Run);
            t.IsBackground = true;
            t.Priority = ThreadPriority.AboveNormal;
            t.Start();
        }

        public void Stop() { stop.Set(); }

        void Run()
        {
            Native.timeBeginPeriod(1);   // waits precise to the millisecond, not to Windows' usual 15.6 ms
            try
            {
                if (startDelay > 0 && stop.WaitOne(startDelay)) return;
                int laps = M.mode == "repeat" ? Math.Max(1, M.times) : M.mode == "once" || (test && M.mode == "hold") ? 1 : int.MaxValue;
                for (int i = 0; i < laps && M.steps.Count > 0; i++)
                {
                    foreach (var s in M.steps) if (!Do(s)) return;
                    if (stop.WaitOne(laps == 1 ? 0 : 1)) return;   // 1 ms between laps: a loop with no waits can't flood the PC
                }
            }
            catch { }
            finally
            {
                // whatever the macro still holds down goes up, even if it was stopped halfway
                for (int i = keysDown.Count - 1; i >= 0; i--) Native.Key(keysDown[i], false);
                for (int i = buttonsDown.Count - 1; i >= 0; i--) Native.Button(buttonsDown[i], false);
                Native.timeEndPeriod(1);
                Engine.Done(this);
            }
        }

        // Tied to a program: switch window and the macro stops, even halfway through a long hold.
        bool Wait(int ms)
        {
            if (string.IsNullOrEmpty(M.process)) return !stop.WaitOne(ms);
            var sw = Stopwatch.StartNew();
            for (long left = ms; left > 0; left = ms - sw.ElapsedMilliseconds)
                if (stop.WaitOne((int)Math.Min(left, 50)) || !Engine.InFront(M)) return false;
            return true;
        }

        // Bell-shaped, not flat: the average of two draws. Like a person, it lands near the middle most of the time
        // and only now and then near the edges, never outside them.
        internal int Pick(List<int> r)
        {
            if (r == null || r.Count == 0) return 0;
            int a = Math.Max(0, Math.Min(MaxMs, r[0])), b = Math.Max(0, Math.Min(MaxMs, r.Count > 1 ? r[1] : r[0]));
            if (a > b) { int t = a; a = b; b = t; }
            return a + (int)Math.Round((rnd.NextDouble() + rnd.NextDouble()) / 2 * (b - a));
        }

        bool Do(StepDef s)
        {
            if (stop.WaitOne(0) || !Engine.InFront(M)) return false;
            switch (s.type)
            {
                case "delay":
                    return Wait(Pick(s.ms));
                case "move":
                    Native.MoveTo(s.x, s.y);
                    return true;
                case "key":
                    if (s.keys == null || s.keys.Count == 0) return true;
                    if (s.action != "up")
                        foreach (var k in s.keys) { Native.Key(k.vk, true); keysDown.Add(k.vk); }
                    if (s.action == "press" && !Wait(Pick(s.hold))) return false;
                    if (s.action != "down")
                        for (int i = s.keys.Count - 1; i >= 0; i--) { Native.Key(s.keys[i].vk, false); keysDown.Remove(s.keys[i].vk); }
                    return true;
                case "mouse":
                    if (s.button == "wheel-up" || s.button == "wheel-down")
                    {
                        Native.Wheel((s.button == "wheel-up" ? 1 : -1) * Math.Max(1, Math.Min(100, s.clicks)));
                        return true;
                    }
                    if (s.action != "up") { Native.Button(s.button, true); buttonsDown.Add(s.button); }
                    if (s.action == "press" && !Wait(Pick(s.hold))) return false;
                    if (s.action != "down") { Native.Button(s.button, false); buttonsDown.Remove(s.button); }
                    return true;
            }
            return true;
        }
    }

    // ── The app: tray icon, the macros file, the window's messages ───────────

    public class MacroContext : ApplicationContext
    {
        const string AppName = "Macro";
        const string RunPath = "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run";
        static readonly string ExeDir = Path.GetDirectoryName(Application.ExecutablePath);

        // Portable version: a macros.json next to the exe. The macros live there and nothing touches the registry.
        public static readonly bool Portable = File.Exists(Path.Combine(ExeDir, "macros.json"));
        public static readonly string DataPath = Portable ? Path.Combine(ExeDir, "macros.json")
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Macro", "macros.json");

        readonly NotifyIcon tray;
        readonly MainWindow win;
        readonly Icon iconOn, iconOff;
        readonly ToolStripMenuItem enabledItem;
        string docText = "{}";
        bool enabled = true;
        int runningCount;

        public MacroContext(bool fromStartup, WaitHandle show)
        {
            iconOn = L.AppIcon("Macro.ico", SystemInformation.SmallIconSize);
            iconOff = L.AppIcon("MacroOff.ico", SystemInformation.SmallIconSize);

            win = new MainWindow(Path.Combine(Portable ? Path.GetTempPath() : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Macro", "web"));
            win.Message += OnMessage;
            win.VisibleChanged += (s, e) => { if (!win.Visible) { Engine.Capture(null); Engine.CancelRecording(); } };
            var handle = win.Handle;   // the window must exist, even hidden: the engine posts to its thread

            Engine.Event += m => { try { win.BeginInvoke((Action)(() => OnEngine(m))); } catch { } };
            Load();
            Engine.Start(handle);

            var menu = new ContextMenuStrip();
            var header = new ToolStripMenuItem("Macro");
            header.Enabled = false;
            header.Font = new Font(menu.Font, FontStyle.Bold);
            menu.Items.Add(header);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(L.T("Apri Macro", "Open Macro"), null, (s, e) => ShowWindow());
            enabledItem = new ToolStripMenuItem(L.T("Macro attive", "Macros on"), null, (s, e) => SetEnabled(!enabled));
            menu.Items.Add(enabledItem);
            menu.Items.Add(L.T("Ferma tutte", "Stop all"), null, (s, e) => Engine.StopAll());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(L.T("Esci", "Exit"), null, (s, e) => Exit());

            tray = new NotifyIcon { ContextMenuStrip = menu, Visible = true };
            tray.MouseDoubleClick += (s, e) => ShowWindow();
            UpdateTray();

            if (!Portable && IsStartupEnabled()) SetStartup(true);   // refresh the Run entry: the exe may have moved
            ThreadPool.RegisterWaitForSingleObject(show, (s, t) => { try { win.BeginInvoke((Action)ShowWindow); } catch { } }, null, -1, false);
            if (!fromStartup) ShowWindow();   // at login it stays quiet in the tray
        }

        // ── the macros file ──

        void Load()
        {
            try { if (File.Exists(DataPath)) docText = File.ReadAllText(DataPath, Encoding.UTF8); } catch { }
            if (docText.Trim().Length == 0) docText = "{}";
            try { Apply(docText); }
            catch
            {
                // A broken file is set aside, never overwritten: the macros may still be in there.
                try { File.Copy(DataPath, DataPath + ".broken-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"), true); } catch { }
                docText = "{}";
                Apply(docText);
            }
        }

        void Apply(string text)
        {
            Doc d = Json.Read<Doc>(text) ?? new Doc();
            Engine.SetDoc(d);
            enabled = d.settings == null || d.settings.enabled;
            if (tray != null) UpdateTray();
        }

        bool Save(string text)
        {
            try
            {
                Apply(text);   // throws on anything that isn't a macros file: then nothing is written
                Directory.CreateDirectory(Path.GetDirectoryName(DataPath));
                string tmp = DataPath + ".tmp";
                File.WriteAllText(tmp, text, new UTF8Encoding(false));
                // written aside first and swapped in: a crash halfway leaves the old file whole
                if (!File.Exists(DataPath)) File.Move(tmp, DataPath);
                else try { File.Replace(tmp, DataPath, null); } catch { File.Copy(tmp, DataPath, true); File.Delete(tmp); }
                docText = text;
                return true;
            }
            catch (Exception ex)
            {
                win.Post(new Dictionary<string, object> { { "t", "error" }, { "message", ex.Message } });
                return false;
            }
        }

        // from the tray, with the window maybe closed: the switch is changed in the file itself
        void SetEnabled(bool on)
        {
            try
            {
                var d = Json.Read<Dictionary<string, object>>(docText) ?? new Dictionary<string, object>();
                object s;
                var st = d.TryGetValue("settings", out s) ? s as Dictionary<string, object> : null;
                if (st == null) d["settings"] = st = new Dictionary<string, object>();
                st["enabled"] = on;
                if (Save(Json.Write(d))) win.Post(new Dictionary<string, object> { { "t", "enabled" }, { "on", on } });
            }
            catch { }
        }

        // ── messages ──

        void OnEngine(Dictionary<string, object> m)
        {
            if ((string)m["t"] == "running") { runningCount = ((List<string>)m["ids"]).Count; UpdateTray(); }
            win.Post(m);
        }

        // Everything the window asks for. The page is ours, but what it sends is still checked here.
        void OnMessage(Dictionary<string, object> m)
        {
            object v;
            Func<string, string> str = k => m.TryGetValue(k, out v) && v != null ? Convert.ToString(v, CultureInfo.InvariantCulture) : null;
            switch (str("t"))
            {
                case "ready":
                    win.Post(new Dictionary<string, object> {
                        { "t", "init" }, { "lang", L.It ? "it" : "en" }, { "portable", Portable }, { "dataPath", DataPath },
                        { "startup", !Portable && IsStartupEnabled() }, { "version", Assembly.GetExecutingAssembly().GetName().Version.ToString(3) } });
                    win.Post(new Dictionary<string, object> { { "t", "doc" }, { "text", docText } });
                    break;
                case "save":
                    if (str("text") != null) Save(str("text"));
                    break;
                case "capture":
                    Engine.Capture(str("kind") == "trigger" || str("kind") == "key" || str("kind") == "point" ? str("kind") : null);
                    break;
                case "record":
                    Engine.Record(str("on") == "True");
                    break;
                case "test":
                    if (str("id") != null) Engine.Test(str("id"));
                    break;
                case "stop":
                    Engine.StopAll();
                    break;
                case "export":
                    win.Post(new Dictionary<string, object> { { "t", "exported" }, { "ok", win.SaveText(str("name") ?? "macro.json", str("text") ?? "") } });
                    break;
                case "startup":
                    if (!Portable) SetStartup(str("on") == "True");
                    win.Post(new Dictionary<string, object> { { "t", "startup" }, { "on", !Portable && IsStartupEnabled() } });
                    break;
                case "folder":
                    try { Process.Start("explorer.exe", File.Exists(DataPath) ? "/select,\"" + DataPath + "\"" : "\"" + Path.GetDirectoryName(DataPath) + "\""); } catch { }
                    break;
                case "open":
                    string url = str("url");
                    if (url == "https://github.com/davide-mariotti/macro" || url == "https://ko-fi.com/Z0X32ATNHL")
                        try { Process.Start("explorer.exe", "\"" + url + "\""); } catch { }
                    break;
            }
        }

        // ── tray, startup, exit ──

        void UpdateTray()
        {
            tray.Icon = enabled ? iconOn : iconOff;
            enabledItem.Checked = enabled;
            string state = !enabled ? L.T("in pausa", "paused")
                         : runningCount > 0 ? string.Format(L.T("{0} in esecuzione", "{0} running"), runningCount)
                         : L.T("pronte", "ready");
            string text = (Portable ? "Macro portable: " : "Macro: ") + state;
            tray.Text = text.Length > 63 ? text.Substring(0, 63) : text;
        }

        void ShowWindow()
        {
            if (!win.Visible) { win.Show(); win.Activate(); return; }
            if (win.WindowState == FormWindowState.Minimized) win.WindowState = FormWindowState.Normal;
            win.Activate();
        }

        static bool IsStartupEnabled()
        {
            try { using (var k = Registry.CurrentUser.OpenSubKey(RunPath, false)) return k != null && k.GetValue(AppName) != null; }
            catch { return false; }
        }

        static void SetStartup(bool on)
        {
            try
            {
                using (var k = Registry.CurrentUser.OpenSubKey(RunPath, true))
                {
                    if (on) k.SetValue(AppName, "\"" + Application.ExecutablePath + "\" --startup");   // quoted: folders with spaces
                    else k.DeleteValue(AppName, false);
                }
            }
            catch (Exception ex) { MessageBox.Show(L.T("Avvio automatico non impostato: ", "Couldn't set autostart: ") + ex.Message, "Macro"); }
        }

        void Exit()
        {
            Engine.StopAllAndWait(1000);
            tray.Visible = false;
            win.Dispose();
            Application.Exit();
        }
    }
}
