using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

namespace MacroApp
{
    // test.bat: the engine through the real Windows hooks. Fake "physical" presses go in with SendInput
    // and no stamp, the way a keyboard's would. Takes a couple of seconds, touches nothing outside itself.
    public static class Selftest
    {
        [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
        [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);

        static readonly List<Dictionary<string, object>> events = new List<Dictionary<string, object>>();
        static int failed;

        static void Check(bool ok, string what) { Console.WriteLine((ok ? "ok    " : "FAIL  ") + what); if (!ok) failed++; }

        static Dictionary<string, object> Last(string t)
        {
            lock (events) for (int i = events.Count - 1; i >= 0; i--) if ((string)events[i]["t"] == t) return events[i];
            return null;
        }

        static void Press(byte vk) { keybd_event(vk, 0, 0, UIntPtr.Zero); Thread.Sleep(20); keybd_event(vk, 0, 2, UIntPtr.Zero); Thread.Sleep(150); }

        static int Main()
        {
            // 1. the file the window writes
            var doc = Json.Read<Doc>(@"{""format"":1,""settings"":{""enabled"":true,""stopKey"":{""type"":""key"",""vk"":125,""name"":""F14"",""mods"":[]}},
              ""folders"":[{""id"":""f1"",""name"":""Game""}],
              ""macros"":[{""id"":""m1"",""name"":""Toggle"",""folder"":""f1"",""mode"":""toggle"",""times"":3,""block"":true,
                ""trigger"":{""type"":""key"",""vk"":124,""name"":""F13"",""mods"":[]},
                ""steps"":[{""type"":""delay"",""ms"":[30,60]},{""type"":""key"",""action"":""press"",""keys"":[{""vk"":126,""name"":""F15""}],""hold"":[5,10]}]}]}");
            Check(doc.settings.enabled && doc.settings.stopKey.vk == 125, "settings read");
            Check(doc.macros.Count == 1 && doc.macros[0].trigger.vk == 124 && doc.macros[0].mode == "toggle", "macro read");
            Check(doc.macros[0].steps[0].ms[1] == 60 && doc.macros[0].steps[1].keys[0].vk == 126, "steps read");
            Check(Json.Read<Doc>("{}").macros == null, "an empty file is fine");

            // 2. random times stay inside their range, and do vary
            var r = new Runner(doc.macros[0], null, 0, false);
            int lo = int.MaxValue, hi = 0, middle = 0, edges = 0;
            for (int i = 0; i < 5000; i++)
            {
                int v = r.Pick(new List<int> { 50, 90 });
                lo = Math.Min(lo, v); hi = Math.Max(hi, v);
                if (v >= 65 && v <= 75) middle++; else if (v <= 55 || v >= 85) edges++;
            }
            Check(lo >= 50 && hi <= 90 && lo <= 54 && hi >= 86, "random range 50-90 drew " + lo + "-" + hi);
            Check(middle > edges * 2, "bell-shaped: " + middle + " near 70, " + edges + " near the edges");
            Check(r.Pick(new List<int> { 90, 50 }) >= 50 && r.Pick(new List<int> { 70 }) == 70 && r.Pick(null) == 0, "reversed, single and missing ranges");

            // 3. timing: 10 laps of a 20-40 ms wait last 200-400 ms (plus the 1 ms between laps)
            var timed = new MacroDef { id = "t", mode = "repeat", times = 10, steps = new List<StepDef> { new StepDef { type = "delay", ms = new List<int> { 20, 40 } } } };
            Engine.Event += m => { lock (events) events.Add(m); };
            Engine.SetDoc(new Doc { macros = new List<MacroDef> { timed } });
            var sw = Stopwatch.StartNew();
            Engine.Test("t");   // starts 3 s later
            while (sw.ElapsedMilliseconds < 6000) { Thread.Sleep(5); var run = Last("running"); if (run != null && ((List<string>)run["ids"]).Count == 0 && sw.ElapsedMilliseconds > 3000) break; }
            long took = sw.ElapsedMilliseconds - 3000;
            Check(took >= 200 && took <= 520, "10 laps of 20-40 ms took " + took + " ms");

            // 4. the real hooks: trigger starts, the macro's own keys don't retrigger it, trigger again stops
            Engine.SetDoc(doc);
            Engine.Start(IntPtr.Zero);
            Thread.Sleep(300);
            lock (events) events.Clear();
            Native.Key(124, true); Native.Key(124, false); Thread.Sleep(150);
            Check(Last("running") == null, "F13 sent by the app itself starts nothing");
            Press(0x7C);
            var on = Last("running");
            Check(on != null && ((List<string>)on["ids"]).Contains("m1"), "F13 from the keyboard starts the toggle macro");
            Thread.Sleep(200);
            Press(0x7C);
            Thread.Sleep(150);
            var off = Last("running");
            Check(off != null && ((List<string>)off["ids"]).Count == 0, "F13 again stops it");
            Press(0x7C);
            Press(0x7D);
            Thread.Sleep(150);
            off = Last("running");
            Check(off != null && ((List<string>)off["ids"]).Count == 0, "the emergency key (F14) stops it too");

            // 4b. tied to a program: only while that program is in front, and elsewhere the key is not swallowed
            Check(Native.ProcessKey(@" C:\Games\WoW.EXE ") == "wow" && Native.ProcessKey("Notepad") == "notepad" && Native.ProcessKey(null) == "", "program names: path, case and .exe don't matter");
            string front = Native.ForegroundProcess();
            Check(front != "", "the program in front: " + front);
            doc.macros[0].process = "not-a-program.exe";
            Engine.SetDoc(doc);
            lock (events) events.Clear();
            Press(0x7C);
            Check(Last("running") == null, "with another program in front, F13 starts nothing");
            doc.macros[0].process = front + ".exe";
            Engine.SetDoc(doc);
            Press(0x7C);
            on = Last("running");
            Check(on != null && ((List<string>)on["ids"]).Contains("m1"), "with its program in front, F13 starts it");
            doc.macros[0].process = "not-a-program";
            Engine.SetDoc(doc);   // as if the window in front changed: it stops by itself
            Thread.Sleep(200);
            off = Last("running");
            Check(off != null && ((List<string>)off["ids"]).Count == 0, "another program in front stops it");
            doc.macros[0].process = null;
            Engine.SetDoc(doc);

            // 5. picking a trigger: Shift + mouse button 4
            Engine.Capture("trigger");
            keybd_event(0xA0, 0, 0, UIntPtr.Zero); Thread.Sleep(30);
            mouse_event(0x0080, 0, 0, 1, UIntPtr.Zero); Thread.Sleep(30);   // XBUTTON1 down: swallowed by the capture
            mouse_event(0x0100, 0, 0, 1, UIntPtr.Zero); Thread.Sleep(30);
            keybd_event(0xA0, 0, 2, UIntPtr.Zero); Thread.Sleep(150);
            var cap = Last("captured");
            Check(cap != null && (string)cap["btn"] == "x1" && string.Join("+", (string[])cap["mods"]) == "shift", "capture: Shift + Mouse 4");

            // 6. recording
            Engine.Record(true);
            Press(0x7E);
            Engine.Record(false);
            Thread.Sleep(50);
            var rec = Last("recorded");
            var evs = rec == null ? null : (List<Dictionary<string, object>>)rec["events"];
            Check(evs != null && evs.Count == 2 && (int)evs[0]["vk"] == 0x7E && (bool)evs[0]["down"] && !(bool)evs[1]["down"], "recording: F15 down and up");

            Console.WriteLine(failed == 0 ? "\nAll good." : "\n" + failed + " failed.");
            return failed;
        }
    }
}
