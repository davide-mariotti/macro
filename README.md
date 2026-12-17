<p align="center">
  <img src="icon/macro.png" width="112" alt="Macro icon">
</p>

<h1 align="center">Macro</h1>

<p align="center">
  Keyboard and mouse macros for Windows, with random timing inside the ranges you set.<br>
  <a href="#english">English</a> · <a href="#italiano">Italiano</a> · <a href="https://davide-mariotti.github.io/apps/macro">Website</a>
</p>

<p align="center">
  <a href="https://ko-fi.com/Z0X32ATNHL"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Buy me a coffee on Ko-fi"></a>
</p>

<p align="center">
  <img src="docs/screenshots/window.webp" width="720" alt="Macro's window: macros in folders on the left, on the right a macro started by mouse button 4, each wait and key press with a minimum and a maximum in milliseconds">
</p>

---

## English

### What it does

- Plays sequences of keys, clicks, wheel notches, pointer moves and waits as real input (`SendInput` with scan codes), so games that read the keyboard directly get them too.
- Every wait and every key press has a minimum and a maximum. Each run picks a new time inside the range, more often near the middle and now and then near the edges, like a hand: no two runs are alike to the millisecond.
- **Randomize** turns every exact time of a macro into a range of ±N% around it, in one click. Handy after recording.
- Starts a macro with a key, a combination (Ctrl+Alt+F1) or a mouse button: right, wheel click, side buttons 4 and 5. It can swallow the trigger, so the game never sees it.
- Four ways to run: once, N times, while you hold the trigger, on and off.
- Can be tied to one program (`Wow.exe`): it starts only while that window is in front, and stops if you switch away. Everywhere else the trigger stays a normal key.
- Records what you do in any other window and turns it into steps with the real timing. Clicks on Macro's own window are left out.
- Key combos in a single step (Ctrl + C), or separate "hold down" and "release" steps.
- Folders, drag and drop, search. Import and export a macro, a folder or everything as a readable JSON file; drop a file on the window to import it.
- An emergency key stops every running macro. Stopped halfway, a macro always releases the keys it held down.
- Lives in the tray, starts with Windows if you ask, speaks Italian or English.

### What it doesn't do

- It doesn't need admin rights and doesn't install anything. Your macros live in one file, `%APPDATA%\Macro\macros.json`, or next to the exe in the portable version.
- It doesn't connect to the internet. No telemetry, no account, no auto-updates.
- It doesn't hide from the anti-cheat of online games. Read their rules first: some ban any macro.
- It doesn't send input to windows of programs running as administrator, unless Macro runs as administrator too. That's Windows, not me.
- It doesn't take the left mouse button as a trigger. You need that one.
- It doesn't run on macOS or Linux.

### Download

1. Download [Macro.exe](https://github.com/davide-mariotti/macro/raw/main/Macro.exe) (1.5 MB). Windows 10 or 11, x64, ARM64 or x86, nothing else to install.
2. Put it in a folder that stays put, not in Downloads.
3. Double-click it. SmartScreen may complain because the exe isn't signed: *More info* → *Run anyway*.

**Portable version**: [Macro-portable.zip](https://github.com/davide-mariotti/macro/raw/main/Macro-portable.zip) (570 KB), the same exe with a `macros.json` next to it. As long as that file sits next to the exe, the macros are saved there and the registry is never touched, so this version can't start with Windows.

### How to use it

1. **New macro**, give it a name.
2. Add steps: **Key** (then press the key you want), **Mouse**, **Wait**, **Move**. Or press **Record**, do the sequence by hand in the game, press **Stop recording**.
3. Set the times: two numbers per step, the shortest and the longest. Equal numbers mean a fixed time.
4. Click **Trigger** and press the key or the mouse button that starts it. Pick how it runs. Leave **Swallow the trigger** on and the game only gets the macro's keys, never the one that started it.
5. For a game, write its exe in **Only in this program** (`Wow.exe`). Leave it empty and the macro works everywhere.
6. **Try it** plays the macro 3 seconds later, time enough to switch window.

Closing the window keeps Macro in the tray: that's where the macros keep working. Double-click the tray icon to open it again, right-click for *Macros on*, *Stop all* and *Exit*.

### How it works

- Two low-level hooks (`WH_KEYBOARD_LL`, `WH_MOUSE_LL`) watch keyboard and mouse on a thread of their own, so the pointer never lags even when the window is busy.
- When a trigger matches (key and modifiers, exactly), the macro plays on its own thread. Waits use a 1 ms timer resolution (`timeBeginPeriod`), and each range is drawn again every time.
- A macro tied to a program checks which window is in front (`GetForegroundWindow`, then the exe of its process) when the trigger arrives and every 50 ms while it plays. Wrong program: the trigger goes through untouched, or the macro stops and lets go of what it held.
- Every event Macro sends carries a stamp in `dwExtraInfo`: the hooks let it through, so a macro can never start itself or another one.
- The window is a page packed inside the exe, shown by WebView2. It owns the macros: it cleans every file it reads and saves the whole file after each change, written aside and swapped in, so a crash can't leave half a file. A file that can't be read is set aside as `macros.json.broken-<date>`, never overwritten.

### Build from source

No Visual Studio needed: Windows already ships the C# compiler of .NET Framework 4.

```cmd
build.bat
test.bat
```

`build.bat` gives you `Macro.exe` and `Macro-portable.zip`. `test.bat` checks the engine through the real Windows hooks: reading the file, random ranges, timing, triggers, programs in front, the emergency key, capture and recording (it presses F13-F15 and mouse button 4, harmless keys). The window in `ui\` is plain HTML, CSS and JavaScript, and goes inside the exe with WebView2 from `lib\` (BSD, license in [lib/WebView2-LICENSE.txt](lib/WebView2-LICENSE.txt)). Icons come from `icon/make-icons.py`, with [Lucide](https://lucide.dev) glyphs.

### Support

If Macro took a few thousand clicks off your hands, you can [buy me a coffee on Ko-fi](https://ko-fi.com/Z0X32ATNHL).

### License

[MIT](LICENSE). What your macros do in a game is between you and its rules.

---

## Italiano

### Cosa fa

- Riproduce sequenze di tasti, clic, scatti della rotella, spostamenti del puntatore e attese come input vero (`SendInput` con gli scan code), quindi arrivano anche ai giochi che leggono la tastiera direttamente.
- Ogni attesa e ogni pressione ha un minimo e un massimo. A ogni giro sceglie un tempo nuovo dentro l'intervallo, più spesso verso il centro e ogni tanto vicino ai bordi, come una mano vera: due giri non sono mai uguali al millisecondo.
- **Rendi casuali** trasforma ogni tempo esatto di una macro in un intervallo del ±N% attorno, con un clic. Comodo dopo una registrazione.
- Fa partire una macro con un tasto, una combinazione (Ctrl+Alt+F1) o un tasto del mouse: destro, clic della rotella, laterali 4 e 5. Può bloccare il tasto di avvio, così il gioco non lo vede.
- Quattro modi di girare: una volta, N volte, finché tieni premuto, accendi e spegni.
- Si può legare a un programma (`Wow.exe`): parte solo con quella finestra in primo piano e si ferma se cambi finestra. Altrove il tasto di avvio resta un tasto normale.
- Registra quello che fai in qualsiasi altra finestra e lo trasforma in passi coi tempi veri. I clic sulla finestra di Macro restano fuori.
- Combinazioni in un passo solo (Ctrl + C), oppure passi separati "tieni giù" e "rilascia".
- Cartelle, trascinamento, ricerca. Import ed export di una macro, di una cartella o di tutto in un file JSON leggibile; trascini un file sulla finestra e lo importa.
- Un tasto di emergenza ferma tutte le macro in corsa. Fermata a metà, una macro rilascia sempre i tasti che teneva giù.
- Sta nella tray, parte con Windows se glielo chiedi, parla italiano o inglese.

### Cosa non fa

- Non chiede permessi da amministratore e non si installa. Le macro stanno in un file, `%APPDATA%\Macro\macros.json`, o accanto all'exe nella versione portable.
- Non si collega a internet. Niente telemetria, niente account, niente aggiornamenti automatici.
- Non si nasconde dall'anticheat dei giochi online. Leggi prima le regole: alcuni bannano qualsiasi macro.
- Non manda tasti alle finestre dei programmi avviati come amministratore, a meno che anche Macro lo sia. Lo decide Windows, non io.
- Non accetta il tasto sinistro come avvio. Quello ti serve.
- Non gira su macOS o Linux.

### Scaricarlo

1. Scarica [Macro.exe](https://github.com/davide-mariotti/macro/raw/main/Macro.exe) (1,5 MB). Windows 10 o 11, x64, ARM64 o x86, nient'altro da installare.
2. Mettilo in una cartella che non sposti, non in Download.
3. Doppio clic. SmartScreen potrebbe lamentarsi perché l'exe non è firmato: *Ulteriori informazioni* → *Esegui comunque*.

**Versione portable**: [Macro-portable.zip](https://github.com/davide-mariotti/macro/raw/main/Macro-portable.zip) (570 KB), lo stesso exe con accanto un `macros.json`. Finché quel file sta vicino all'exe, le macro si salvano lì e il registro non viene mai toccato, per questo questa versione non parte con Windows.

### Come si usa

1. **Nuova macro**, dalle un nome.
2. Aggiungi i passi: **Tasto** (poi premi il tasto che vuoi), **Mouse**, **Attesa**, **Sposta**. Oppure premi **Registra**, fai la sequenza a mano nel gioco, premi **Ferma registrazione**.
3. Imposta i tempi: due numeri per passo, il più corto e il più lungo. Due numeri uguali vogliono dire un tempo fisso.
4. Clicca **Tasto di avvio** e premi il tasto o il tasto del mouse che la fa partire. Scegli come gira. Con **Blocca il tasto di avvio** acceso al gioco arrivano solo i tasti della macro, mai quello che l'ha fatta partire.
5. Per un gioco, scrivi il suo exe in **Solo in questo programma** (`Wow.exe`). Vuoto, la macro funziona ovunque.
6. **Prova** fa partire la macro dopo 3 secondi, il tempo di passare alla finestra giusta.

Chiudendo la finestra Macro resta nella tray: è da lì che le macro continuano a funzionare. Doppio clic sull'icona per riaprirla, tasto destro per *Macro attive*, *Ferma tutte* ed *Esci*.

### Come funziona

- Due hook di basso livello (`WH_KEYBOARD_LL`, `WH_MOUSE_LL`) guardano tastiera e mouse su un thread tutto loro, così il puntatore non rallenta mai, anche con la finestra impegnata.
- Quando un tasto di avvio combacia (tasto e modificatori, esatti), la macro gira su un thread suo. Le attese usano un timer da 1 ms (`timeBeginPeriod`) e ogni intervallo viene ripescato ogni volta.
- Una macro legata a un programma controlla quale finestra è in primo piano (`GetForegroundWindow`, poi l'exe del suo processo) quando arriva il tasto di avvio e ogni 50 ms mentre gira. Programma sbagliato: il tasto passa come se niente fosse, oppure la macro si ferma e rilascia quello che teneva giù.
- Ogni evento che Macro manda ha un timbro in `dwExtraInfo`: gli hook lo lasciano passare, quindi una macro non può far partire se stessa o un'altra.
- La finestra è una pagina chiusa dentro l'exe, mostrata da WebView2. È lei che tiene le macro: pulisce ogni file che legge e salva tutto il file dopo ogni modifica, scritto a parte e poi sostituito, così un crash non lascia mezzo file. Un file illeggibile viene messo da parte come `macros.json.broken-<data>`, mai sovrascritto.

### Compilarlo

Non serve Visual Studio: Windows ha già il compilatore C# di .NET Framework 4.

```cmd
build.bat
test.bat
```

`build.bat` produce `Macro.exe` e `Macro-portable.zip`. `test.bat` controlla il motore attraverso gli hook veri di Windows: lettura del file, intervalli casuali, tempi, tasto di avvio, programma in primo piano, tasto di emergenza, cattura e registrazione (preme F13-F15 e il tasto 4 del mouse, tasti innocui). La finestra in `ui\` è HTML, CSS e JavaScript semplici, e finisce dentro l'exe con WebView2 da `lib\` (BSD, licenza in [lib/WebView2-LICENSE.txt](lib/WebView2-LICENSE.txt)). Le icone le genera `icon/make-icons.py`, con i glifi di [Lucide](https://lucide.dev).

### Supporto

Se Macro ti ha tolto qualche migliaio di clic, puoi [offrirmi un caffè su Ko-fi](https://ko-fi.com/Z0X32ATNHL).

### Licenza

[MIT](LICENSE). Quello che le tue macro fanno in un gioco è una faccenda tra te e le sue regole.
