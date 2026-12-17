"use strict";
// Macro's window. The exe sends: init, doc, running, captured, recorded, exported, startup, enabled, error.
// The page sends back: ready, save, capture, record, test, stop, export, startup, folder, open.
// The page owns the macros: it cleans them, edits them and sends the whole file back after every change.

const $ = id => document.getElementById(id);
const host = window.chrome && window.chrome.webview;
const send = m => host && host.postMessage(m);
const icon = (n, cls) => `<svg class="i${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const int = (v, lo, hi, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

const MAX_MS = 3600000;
const DEF = { hold: [40, 90], delay: [120, 220] };   // new steps start random: that's the point of the app
const MODES = ["once", "repeat", "hold", "toggle"];
const MODE_ICONS = { once: "play", repeat: "repeat", hold: "hand", toggle: "toggle-right" };
const ACTIONS = ["press", "down", "up"];
const BUTTONS = ["left", "right", "middle", "x1", "x2", "wheel-up", "wheel-down"];
const TRIGGER_BUTTONS = ["right", "middle", "x1", "x2"];   // never the left one: you need it to use the PC
const MODS = ["ctrl", "shift", "alt", "win"];
const KIND_ICONS = { key: "keyboard", mouse: "mouse", delay: "timer", move: "mouse-pointer-2" };

const TEXT = {
  it: {
    ready: "Pronte", paused: "In pausa", recording: "Registrazione", running: n => `${n} in esecuzione`, master: "Attive",
    settings: "Impostazioni", newMacro: "Nuova macro", newFolder: "Nuova cartella", import: "Importa", exportAll: "Esporta tutto",
    search: "Cerca una macro", noFolder: "Senza cartella", untitled: "Nuova macro", folderName: "Nuova cartella", copy: "copia",
    counts: (m, f) => `${m} ${m === 1 ? "macro" : "macro"} · ${f} ${f === 1 ? "cartella" : "cartelle"}`, noMatch: "Nessuna macro con questo nome.",
    rename: "Rinomina", exportFolder: "Esporta la cartella", deleteFolder: "Elimina la cartella",
    welcome: {
      kicker: "Tastiera e mouse, in automatico",
      title: 'Macro con tempi <span class="serif grad">umani</span>',
      lead: "Ogni attesa e ogni pressione dura un tempo diverso, scelto a caso nell'intervallo che decidi tu. Mai due giri identici al millisecondo.",
      steps: [["Crea una macro", "Dalle un nome e, se vuoi, mettila in una cartella."],
               ["Aggiungi i passi", "Tasti, clic e attese. Oppure premi Registra e falla a mano una volta."],
               ["Scegli il tasto di avvio", "Un tasto, una combinazione o un tasto laterale del mouse."]],
    },
    test: "Prova", stop: "Ferma", testNote: "Parte tra 3 secondi: hai il tempo di passare alla finestra giusta.",
    duplicate: "Duplica", exportMacro: "Esporta", del: "Elimina",
    trigger: "Tasto di avvio", none: "Nessuno: clicca e premi il tasto", pressAny: "Premi un tasto o un tasto del mouse…", clear: "Togli",
    conflict: n => `Lo usa anche «${n}»: parte solo la prima della lista.`, conflictStop: "È anche il tasto di emergenza.",
    folder: "Cartella", mode: "Come gira", times: "volte",
    modes: { once: "Una volta", repeat: "Ripeti", hold: "Finché tieni premuto", toggle: "Accendi e spegni" },
    modeNotes: {
      once: () => "Fa i passi una volta a ogni pressione. Se la premi mentre sta già girando, non succede niente.",
      repeat: n => `Fa i passi ${n} ${n === 1 ? "volta" : "volte"} di fila. Premi di nuovo il tasto di avvio per fermarla prima.`,
      hold: () => "Ripete i passi finché tieni premuto il tasto di avvio. Lo lasci e si ferma, rilasciando quello che teneva giù.",
      toggle: () => "Premi una volta e parte in loop. Premi di nuovo e si ferma, rilasciando quello che teneva giù.",
    },
    block: "Blocca il tasto di avvio", blockNote: "Il gioco o l'app non ricevono il tasto che fa partire la macro.",
    process: "Solo in questo programma", processAny: "Ovunque",
    processNote: "Il nome del file del programma, per esempio Wow.exe. Negli altri il tasto di avvio fa il suo lavoro di sempre, e se cambi finestra la macro si ferma.",
    stats: (n, t) => n ? `${n} ${n === 1 ? "passo" : "passi"} · ${t} a giro` : "Nessun passo",
    add: { key: "Tasto", mouse: "Mouse", delay: "Attesa", move: "Sposta" },
    record: "Registra", stopRec: "Ferma registrazione",
    recNote: "Premi tasti e clic in un'altra finestra: quello che fai qui dentro non viene registrato.", recPos: "Anche dove clicchi",
    randomize: "Rendi casuali", randLead: "Ogni tempo della macro diventa un intervallo di", apply: "Applica",
    randNote: "Le attese registrate o fisse smettono di essere identiche.",
    actions: { press: "Premi", down: "Tieni giù", up: "Rilascia" },
    buttons: { left: "Sinistro", right: "Destro", middle: "Clic rotella", x1: "Tasto 4 (indietro)", x2: "Tasto 5 (avanti)", "wheel-up": "Rotella su", "wheel-down": "Rotella giù" },
    triggerButtons: { right: "Mouse destro", middle: "Clic rotella", x1: "Mouse 4", x2: "Mouse 5" },
    mods: { ctrl: "Ctrl", shift: "Shift", alt: "Alt", win: "Win" },
    pickKey: "Scegli il tasto", pressKey: "Premi il tasto…", held: "tenuto", wait: "Attendi", notches: "scatti",
    moveTo: "Porta il puntatore a", pick: "Scegli il punto sullo schermo", pickNote: "Clicca il punto sullo schermo. Esc per annullare.",
    noSteps: "Nessun passo. Aggiungine uno qui sopra, oppure premi Registra e fai la sequenza a mano.",
    dragHint: "Trascina per spostare", delStep: "Togli il passo", rand: "Casuale tra i due valori", fixed: "Tempo fisso: metti due valori diversi per renderlo casuale",
    toast: {
      deleted: n => `«${n}» eliminata`, stepDeleted: "Passo tolto", folderDeleted: n => `Cartella «${n}» eliminata, le sue macro restano`, undo: "Annulla",
      imported: n => n === 1 ? "Importata 1 macro" : `Importate ${n} macro`, importFail: "In questo file non ci sono macro.", exported: "Esportato",
      recorded: n => `Registrati ${n} passi. «Rendi casuali» varia i tempi.`, nothing: "Non è stato registrato niente.",
      randomized: p => `Tutti i tempi ora variano del ±${p}%`, saveError: m => `Non riesco a salvare: ${m}`,
    },
    set: {
      startup: "Avvia con Windows", startupNote: "Al login va dritto nella tray: le macro funzionano anche senza aprire la finestra.",
      startupPortable: "Versione portable: le macro stanno in macros.json accanto all'exe e Macro non parte da solo.",
      stopKey: "Tasto di emergenza", stopKeyNote: "Ferma tutte le macro in esecuzione. Quando non gira niente, il tasto fa il suo lavoro di sempre.",
      data: "Dove stanno le macro", openFolder: "Apri cartella", close: "Chiudi",
    },
    about: v => `Macro ${v} · licenza MIT · niente internet, niente telemetria, niente admin.`,
    links: ["Codice sorgente", "Offrimi un caffè"],
  },
  en: {
    ready: "Ready", paused: "Paused", recording: "Recording", running: n => `${n} running`, master: "On",
    settings: "Settings", newMacro: "New macro", newFolder: "New folder", import: "Import", exportAll: "Export all",
    search: "Search macros", noFolder: "No folder", untitled: "New macro", folderName: "New folder", copy: "copy",
    counts: (m, f) => `${m} ${m === 1 ? "macro" : "macros"} · ${f} ${f === 1 ? "folder" : "folders"}`, noMatch: "No macro by that name.",
    rename: "Rename", exportFolder: "Export folder", deleteFolder: "Delete folder",
    welcome: {
      kicker: "Keyboard and mouse, on autopilot",
      title: 'Macros with <span class="serif grad">human</span> timing',
      lead: "Every wait and every key press lasts a different time, picked at random inside the range you set. No two runs alike to the millisecond.",
      steps: [["Create a macro", "Give it a name and, if you like, a folder."],
               ["Add the steps", "Keys, clicks and waits. Or press Record and do it by hand once."],
               ["Pick the trigger", "A key, a combination or a side button of your mouse."]],
    },
    test: "Try it", stop: "Stop", testNote: "It starts in 3 seconds: time enough to switch to the right window.",
    duplicate: "Duplicate", exportMacro: "Export", del: "Delete",
    trigger: "Trigger", none: "None: click, then press the key", pressAny: "Press a key or a mouse button…", clear: "Remove",
    conflict: n => `"${n}" uses it too: only the first in the list runs.`, conflictStop: "It's also the emergency key.",
    folder: "Folder", mode: "How it runs", times: "times",
    modes: { once: "Once", repeat: "Repeat", hold: "While held", toggle: "On and off" },
    modeNotes: {
      once: () => "Plays the steps once per press. Pressing it again while it's running does nothing.",
      repeat: n => `Plays the steps ${n} ${n === 1 ? "time" : "times"} in a row. Press the trigger again to stop it early.`,
      hold: () => "Loops the steps for as long as you hold the trigger. Let go and it stops, releasing whatever it held down.",
      toggle: () => "Press once and it loops. Press again and it stops, releasing whatever it held down.",
    },
    block: "Swallow the trigger", blockNote: "The game or app never gets the key that starts the macro.",
    process: "Only in this program", processAny: "Anywhere",
    processNote: "The program's file name, for example Wow.exe. Everywhere else the trigger does its usual job, and switching window stops the macro.",
    stats: (n, t) => n ? `${n} ${n === 1 ? "step" : "steps"} · ${t} per run` : "No steps",
    add: { key: "Key", mouse: "Mouse", delay: "Wait", move: "Move" },
    record: "Record", stopRec: "Stop recording",
    recNote: "Press keys and click in another window: nothing you do in here gets recorded.", recPos: "Where you click too",
    randomize: "Randomize", randLead: "Every time in this macro becomes a range of", apply: "Apply",
    randNote: "Recorded or fixed waits stop being identical.",
    actions: { press: "Press", down: "Hold down", up: "Release" },
    buttons: { left: "Left", right: "Right", middle: "Wheel click", x1: "Button 4 (back)", x2: "Button 5 (forward)", "wheel-up": "Wheel up", "wheel-down": "Wheel down" },
    triggerButtons: { right: "Right button", middle: "Wheel click", x1: "Mouse 4", x2: "Mouse 5" },
    mods: { ctrl: "Ctrl", shift: "Shift", alt: "Alt", win: "Win" },
    pickKey: "Pick the key", pressKey: "Press the key…", held: "held", wait: "Wait", notches: "notches",
    moveTo: "Move the pointer to", pick: "Pick the point on screen", pickNote: "Click the point on screen. Esc to cancel.",
    noSteps: "No steps yet. Add one above, or press Record and do the sequence by hand.",
    dragHint: "Drag to move", delStep: "Remove step", rand: "Random between the two values", fixed: "Fixed time: set two different values to make it random",
    toast: {
      deleted: n => `"${n}" deleted`, stepDeleted: "Step removed", folderDeleted: n => `Folder "${n}" deleted, its macros stay`, undo: "Undo",
      imported: n => n === 1 ? "1 macro imported" : `${n} macros imported`, importFail: "There are no macros in this file.", exported: "Exported",
      recorded: n => `${n} steps recorded. "Randomize" varies the timing.`, nothing: "Nothing was recorded.",
      randomized: p => `Every time now varies by ±${p}%`, saveError: m => `Can't save: ${m}`,
    },
    set: {
      startup: "Start with Windows", startupNote: "At login it goes straight to the tray: macros work without opening the window.",
      startupPortable: "Portable version: macros live in macros.json next to the exe, and Macro doesn't start by itself.",
      stopKey: "Emergency key", stopKeyNote: "Stops every running macro. When nothing is running, the key does its usual job.",
      data: "Where your macros live", openFolder: "Open folder", close: "Close",
    },
    about: v => `Macro ${v} · MIT license · no internet, no telemetry, no admin.`,
    links: ["Source code", "Buy me a coffee"],
  },
};

let T = TEXT.en, init = null, doc = null;
let sel = localStorage.getItem("macro.sel"), selStep = -1;
let running = new Set();
let listening = null;   // { kind: "trigger"|"key"|"point", target: "trigger"|"stop"|"step", i } while the engine waits
let recording = null;   // { id, withPos } while recording
let query = "", renaming = null, showRand = false, randPct = 20;
let undo = null, toastTimer = 0, drag = null;

// ── cleaning: everything that comes from a file goes through here ──

const range = (r, d) => {
  const a = int(Array.isArray(r) ? r[0] : NaN, 0, MAX_MS, d[0]), b = int(Array.isArray(r) ? r[1] : NaN, 0, MAX_MS, a);
  return a <= b ? [a, b] : [b, a];
};
function cleanTrigger(t) {
  if (!t || typeof t !== "object") return null;
  const mods = MODS.filter(m => Array.isArray(t.mods) && t.mods.includes(m));
  if (t.type === "key" && int(t.vk, 1, 254, 0)) return { type: "key", vk: int(t.vk, 1, 254, 0), name: String(t.name || "?").slice(0, 40), mods };
  if (t.type === "mouse" && TRIGGER_BUTTONS.includes(t.btn)) return { type: "mouse", btn: t.btn, mods };
  return null;
}
function cleanStep(s) {
  if (!s || typeof s !== "object") return null;
  const action = ACTIONS.includes(s.action) ? s.action : "press";
  switch (s.type) {
    case "key": return { type: "key", action, hold: range(s.hold, DEF.hold),
      keys: (Array.isArray(s.keys) ? s.keys : []).filter(k => k && int(k.vk, 1, 254, 0)).slice(0, 6).map(k => ({ vk: int(k.vk, 1, 254, 0), name: String(k.name || "?").slice(0, 40) })) };
    case "mouse": return { type: "mouse", action, button: BUTTONS.includes(s.button) ? s.button : "left", hold: range(s.hold, DEF.hold), clicks: int(s.clicks, 1, 100, 1) };
    case "move": return { type: "move", x: int(s.x, -100000, 100000, 0), y: int(s.y, -100000, 100000, 0) };
    case "delay": return { type: "delay", ms: range(s.ms, DEF.delay) };
  }
  return null;
}
function cleanMacro(m, folders) {
  if (!m || typeof m !== "object") return null;
  return {
    id: typeof m.id === "string" && m.id ? m.id.slice(0, 40) : uid(),
    name: String(m.name || T.untitled).slice(0, 80),
    folder: folders.some(f => f.id === m.folder) ? m.folder : "",
    trigger: cleanTrigger(m.trigger),
    mode: MODES.includes(m.mode) ? m.mode : "once",
    times: int(m.times, 1, 9999, 3),
    block: m.block !== false,
    process: String(m.process || "").trim().slice(0, 100),
    steps: (Array.isArray(m.steps) ? m.steps : []).map(cleanStep).filter(Boolean).slice(0, 5000),
  };
}
function cleanDoc(d) {
  d = d && typeof d === "object" ? d : {};
  const s = d.settings && typeof d.settings === "object" ? d.settings : {};
  const folders = (Array.isArray(d.folders) ? d.folders : []).filter(f => f && typeof f.id === "string" && f.id)
    .map(f => ({ id: f.id.slice(0, 40), name: String(f.name || T.folderName).slice(0, 60), open: f.open !== false }));
  const out = { format: 1, settings: { enabled: s.enabled !== false, stopKey: cleanTrigger(s.stopKey) }, folders, macros: [] };
  const ids = new Set();
  for (const m of Array.isArray(d.macros) ? d.macros : []) {
    const c = cleanMacro(m, folders);
    if (!c) continue;
    if (ids.has(c.id)) c.id = uid();
    ids.add(c.id);
    out.macros.push(c);
  }
  return out;
}

// ── talking to the exe ──

if (host) host.addEventListener("message", e => {
  const m = e.data;
  switch (m.t) {
    case "init": init = m; T = TEXT[m.lang] || TEXT.en; document.documentElement.lang = m.lang; break;
    case "doc": {
      let d = {};
      try { d = JSON.parse(m.text); } catch (_) { }
      doc = cleanDoc(d);
      if (!current()) sel = doc.macros.length ? doc.macros[0].id : null;
      build();
      break;
    }
    case "running": running = new Set(m.ids); if (doc) { renderHeader(); renderTree(); renderTestBtn(); } break;
    case "captured": onCaptured(m); break;
    case "recorded": onRecorded(m.events || []); break;
    case "exported": if (m.ok) toast(T.toast.exported); break;
    case "startup": if (init) { init.startup = m.on; if ($("startup")) $("startup").checked = m.on; } break;
    case "enabled": if (doc) { doc.settings.enabled = m.on; renderHeader(); } break;
    case "error": toast(T.toast.saveError(m.message)); break;
  }
});
send({ t: "ready" });

const save = () => send({ t: "save", text: JSON.stringify(doc, null, 1) });
const current = () => doc && doc.macros.find(m => m.id === sel);

// ── rendering ──

function build() {
  $("logo").innerHTML = icon("keyboard");
  $("version").textContent = "v" + init.version;
  $("masterText").textContent = T.master;
  $("settingsBtn").innerHTML = icon("settings");
  $("settingsBtn").title = T.settings;
  $("side").innerHTML = `
    <div class="side-top">
      <button class="btn primary" data-act="new-macro">${icon("plus")}${esc(T.newMacro)}</button>
      <button class="icon-btn" data-act="new-folder" title="${esc(T.newFolder)}">${icon("folder-plus")}</button>
      <button class="icon-btn" data-act="import" title="${esc(T.import)}">${icon("file-up")}</button>
      <button class="icon-btn" data-act="export-all" title="${esc(T.exportAll)}">${icon("file-down")}</button>
    </div>
    <label class="search">${icon("search")}<input type="search" id="q" placeholder="${esc(T.search)}" spellcheck="false"></label>
    <nav class="tree" id="tree"></nav>
    <div class="side-foot"><span id="counts"></span></div>`;
  $("q").oninput = e => { query = e.target.value; renderTree(); };
  renderHeader();
  renderTree();
  renderEditor();
}

function renderHeader() {
  const on = doc.settings.enabled;
  document.body.classList.toggle("off", !on);
  $("master").checked = on;
  const [cls, txt] = recording ? ["rec", T.recording] : !on ? ["off", T.paused] : running.size ? ["run", T.running(running.size)] : ["", T.ready];
  $("pill").className = "pill " + cls;
  $("pill").innerHTML = `<span class="dot"></span>${esc(txt)}`;
}

const mainName = t => t.type === "mouse" ? T.triggerButtons[t.btn] : t.name;
const triggerParts = t => t.mods.map(m => T.mods[m]).concat(mainName(t));
const triggerSig = t => t ? [t.type, t.vk || t.btn].concat(t.mods).join(":") : "";
const shortTrigger = t => triggerParts(t).join("+").replace("Mouse ", "M");

function renderTree() {
  const q = query.trim().toLowerCase();
  const match = m => !q || m.name.toLowerCase().includes(q);
  const row = m => `<button class="m-row${m.id === sel ? " sel" : ""}" data-act="select" data-id="${esc(m.id)}" draggable="true" data-drag-macro="${esc(m.id)}">
      ${icon(m.trigger && m.trigger.type === "mouse" ? "mouse" : "keyboard", "mi")}<span class="mname">${esc(m.name)}</span>
      ${running.has(m.id) ? '<span class="run-dot"></span>' : m.trigger ? `<span class="kbd">${esc(shortTrigger(m.trigger))}</span>` : ""}</button>`;
  let html = "";
  for (const f of doc.folders) {
    const all = doc.macros.filter(m => m.folder === f.id), items = all.filter(match);
    if (q && !items.length) continue;
    const open = f.open || !!q, ren = renaming === f.id;
    html += `<div class="folder${open ? " open" : ""}">
      <div class="f-head" data-drop-folder="${esc(f.id)}">
        <button class="f-toggle" data-act="toggle-folder" data-id="${esc(f.id)}">${icon("chevron-right", "chev")}${icon(open ? "folder-open" : "folder")}${ren ? "" : `<span class="fname">${esc(f.name)}</span>`}</button>
        ${ren ? `<input class="rename" id="rename" value="${esc(f.name)}" maxlength="60" spellcheck="false">` : `<span class="n">${all.length}</span>
        <span class="f-tools">
          <button class="icon-btn sm" data-act="rename-folder" data-id="${esc(f.id)}" title="${esc(T.rename)}">${icon("pencil")}</button>
          <button class="icon-btn sm" data-act="export-folder" data-id="${esc(f.id)}" title="${esc(T.exportFolder)}">${icon("file-down")}</button>
          <button class="icon-btn sm danger" data-act="delete-folder" data-id="${esc(f.id)}" title="${esc(T.deleteFolder)}">${icon("trash-2")}</button>
        </span>`}
      </div>
      <div class="f-items">${items.map(row).join("")}</div></div>`;
  }
  const loose = doc.macros.filter(m => !m.folder && match(m));
  if (doc.folders.length && (loose.length || !q)) html += `<div class="root-head label" data-drop-folder="">${esc(T.noFolder)}</div>`;
  html += loose.map(row).join("");
  $("tree").innerHTML = html || (q ? `<p class="tree-empty">${esc(T.noMatch)}</p>` : "");
  $("counts").textContent = T.counts(doc.macros.length, doc.folders.length);
  const r = $("rename");
  if (r) {
    r.focus(); r.select();
    const done = keep => { if (renaming !== r.closest(".f-head").dataset.dropFolder) return; const f = doc.folders.find(x => x.id === renaming); renaming = null;
      if (keep && f && r.value.trim()) { f.name = r.value.trim(); save(); } renderTree(); if (current()) renderEditor(); };
    r.onkeydown = e => { if (e.key === "Enter") done(true); if (e.key === "Escape") done(false); };
    r.onblur = () => done(true);
  }
}

function welcome() {
  const w = T.welcome;
  return `<div class="welcome reveal">
    <div class="eye"><span class="ring"></span><span class="ring r2"></span><span class="tile">${icon("keyboard")}</span></div>
    <p class="kicker">${esc(w.kicker)}</p><h1>${w.title}</h1><p class="lead">${esc(w.lead)}</p>
    <div class="howto">${w.steps.map((s, i) => `<div class="spot"><span class="idx mono">0${i + 1}</span><b>${esc(s[0])}</b><p class="note">${esc(s[1])}</p></div>`).join("")}</div>
    <div class="row"><button class="btn primary" data-act="new-macro">${icon("plus")}${esc(T.newMacro)}</button><button class="btn" data-act="import">${icon("file-up")}${esc(T.import)}</button></div>
  </div>`;
}

function renderEditor() {
  const m = current(), ed = $("editor");
  if (!m) {
    ed.innerHTML = welcome();
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelectorAll(".reveal").forEach(el => el.classList.add("in"))));
    return;
  }
  ed.innerHTML = `<div class="ed">
    <section class="head spot">
      <div class="head-row">
        <input class="name" id="name" data-f="name" value="${esc(m.name)}" maxlength="80" spellcheck="false" aria-label="${esc(T.untitled)}">
        <button class="btn primary" id="testBtn" data-act="test"></button>
        <button class="icon-btn" data-act="duplicate" title="${esc(T.duplicate)}">${icon("copy")}</button>
        <button class="icon-btn" data-act="export-macro" title="${esc(T.exportMacro)}">${icon("file-down")}</button>
        <button class="icon-btn danger" data-act="delete-macro" title="${esc(T.del)}">${icon("trash-2")}</button>
      </div>
      <p class="sub mono" id="stats"></p>
      <div class="props">
        <div class="prop"><span class="label">${esc(T.trigger)}</span><div class="trigger" id="trigWrap"></div><div id="trigWarn"></div></div>
        <div class="prop"><span class="label">${esc(T.folder)}</span>
          <select class="select" data-f="folder"><option value="">${esc(T.noFolder)}</option>${doc.folders.map(f => `<option value="${esc(f.id)}"${m.folder === f.id ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select></div>
        <div class="prop wide"><span class="label">${esc(T.mode)}</span>
          <div class="mode-row"><div class="seg" role="group">${MODES.map(k => `<button data-act="mode" data-v="${k}" class="${m.mode === k ? "on" : ""}" aria-pressed="${m.mode === k}">${icon(MODE_ICONS[k])}${esc(T.modes[k])}</button>`).join("")}</div>
            <label class="times"${m.mode === "repeat" ? "" : " hidden"}><input class="num" type="number" min="1" max="9999" data-f="times" value="${m.times}">${esc(T.times)}</label></div>
          <p class="note" id="modeNote">${esc(T.modeNotes[m.mode](m.times))}</p></div>
        <label class="prop wide"><span class="label">${esc(T.process)}</span>
          <input class="num text" data-f="process" value="${esc(m.process)}" placeholder="${esc(T.processAny)}" maxlength="100" spellcheck="false">
          <span class="note">${esc(T.processNote)}</span></label>
        <label class="prop wide toggle-row"><input type="checkbox" class="switch" data-f="block"${m.block ? " checked" : ""}><span><b>${esc(T.block)}</b><span class="note">${esc(T.blockNote)}</span></span></label>
      </div>
    </section>
    <section class="steps spot" id="steps"></section>
  </div>`;
  renderTrigger();
  renderStats();
  renderTestBtn();
  renderSteps();
}

function triggerWidget(t, target) {
  const lis = listening && listening.target === target;
  return `<button class="trig-btn${t ? " set" : ""}${lis ? " listening" : ""}" data-act="listen" data-target="${target}" data-listen>
      ${icon(t && t.type === "mouse" ? "mouse" : "keyboard")}<span class="grow">${lis ? esc(T.pressAny) : t ? triggerParts(t).map(p => `<span class="kbd">${esc(p)}</span>`).join('<span class="plus">+</span>') : esc(T.none)}</span></button>
    ${t && !lis ? `<button class="icon-btn" data-act="clear-trigger" data-target="${target}" title="${esc(T.clear)}">${icon("x")}</button>` : ""}`;
}

function renderTrigger() {
  const m = current();
  if (!m || !$("trigWrap")) return;
  $("trigWrap").innerHTML = triggerWidget(m.trigger, "trigger");
  const sig = triggerSig(m.trigger), other = sig && doc.macros.find(x => x !== m && triggerSig(x.trigger) === sig);
  const warn = !sig ? "" : other ? T.conflict(other.name) : sig === triggerSig(doc.settings.stopKey) ? T.conflictStop : "";
  $("trigWarn").innerHTML = warn ? `<p class="warn">${icon("triangle-alert")}${esc(warn)}</p>` : "";
}

const fmt = ms => ms < 1000 ? `${ms} ms` : `${(ms / 1000).toLocaleString(init.lang, { maximumFractionDigits: ms < 10000 ? 2 : 1 })} s`;
function renderStats() {
  const m = current();
  if (!m || !$("stats")) return;
  let a = 0, b = 0;
  for (const s of m.steps) {
    const r = s.type === "delay" ? s.ms : (s.type === "key" || (s.type === "mouse" && !s.button.startsWith("wheel"))) && s.action === "press" ? s.hold : null;
    if (r) { a += r[0]; b += r[1]; }
  }
  $("stats").innerHTML = (a !== b ? icon("shuffle") : "") + esc(T.stats(m.steps.length, a === b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`));
}

function renderTestBtn() {
  const m = current(), b = $("testBtn");
  if (!m || !b) return;
  const on = running.has(m.id);
  b.className = "btn " + (on ? "stop" : "primary");
  b.innerHTML = on ? `${icon("square")}${esc(T.stop)}` : `${icon("play")}${esc(T.test)}`;
}

function timeRange(r, label) {
  const rand = r[0] !== r[1];
  return `${label ? `<span class="lbl">${esc(label)}</span>` : ""}<span class="dice${rand ? " on" : ""}" title="${esc(rand ? T.rand : T.fixed)}">${icon("shuffle")}</span>
    <input class="num sm" type="number" min="0" max="${MAX_MS}" data-f="min" value="${r[0]}" aria-label="min"><span>–</span>
    <input class="num sm" type="number" min="0" max="${MAX_MS}" data-f="max" value="${r[1]}" aria-label="max"><span class="u">ms</span>`;
}

function stepRow(s, i) {
  const lis = listening && listening.target === "step" && listening.i === i;
  const opts = (list, names, v) => list.map(x => `<option value="${x}"${x === v ? " selected" : ""}>${esc(names[x])}</option>`).join("");
  const act = `<select class="select mini" data-f="action">${opts(ACTIONS, T.actions, s.action)}</select>`;
  let what = "", time = "";
  if (s.type === "key") {
    what = act + `<button class="keycap${s.keys.length ? "" : " empty"}${lis ? " listening" : ""}" data-act="pick-key" data-listen>${esc(lis ? T.pressKey : s.keys.length ? s.keys.map(k => k.name).join(" + ") : T.pickKey)}</button>`;
    if (s.action === "press") time = timeRange(s.hold, T.held);
  } else if (s.type === "mouse") {
    const wheel = s.button.startsWith("wheel");
    what = (wheel ? "" : act) + `<select class="select mini" data-f="button">${opts(BUTTONS, T.buttons, s.button)}</select>`
         + (wheel ? `<label class="inline"><input class="num sm" type="number" min="1" max="100" data-f="clicks" value="${s.clicks}">${esc(T.notches)}</label>` : "");
    if (!wheel && s.action === "press") time = timeRange(s.hold, T.held);
  } else if (s.type === "move") {
    what = `<span>${esc(T.moveTo)}</span><label class="inline">X <input class="num sm" type="number" data-f="x" value="${s.x}"></label>
      <label class="inline">Y <input class="num sm" type="number" data-f="y" value="${s.y}"></label>
      <button class="icon-btn sm${lis ? " listening" : ""}" data-act="pick-point" data-listen title="${esc(T.pick)}">${icon("crosshair")}</button>`;
  } else {
    what = `<span>${esc(T.wait)}</span>`;
    time = timeRange(s.ms, "");
  }
  return `<li class="step${i === selStep ? " sel" : ""}" data-i="${i}">
    <span class="grip" data-grip title="${esc(T.dragHint)}">${icon("grip-vertical")}</span>
    <span class="idx">${String(i + 1).padStart(2, "0")}</span>
    <span class="kind ${s.type}">${icon(KIND_ICONS[s.type])}</span>
    <div class="what">${what}</div>
    <div class="time">${time}</div>
    <button class="icon-btn sm danger" data-act="del-step" title="${esc(T.delStep)}">${icon("x")}</button></li>`;
}

function renderSteps() {
  const m = current(), box = $("steps");
  if (!m || !box) return;
  const rec = recording && recording.id === m.id;
  box.innerHTML = `<div class="toolbar">
      ${["key", "mouse", "delay", "move"].map(k => `<button class="btn sm" data-act="add" data-v="${k}">${icon(KIND_ICONS[k])}${esc(T.add[k])}</button>`).join("")}
      <span class="sep"></span>
      <button class="btn sm${rec ? " recording" : ""}" data-act="record">${rec ? icon("square") : icon("circle", "rec-i")}${esc(rec ? T.stopRec : T.record)}</button>
      <span class="grow"></span>
      <button class="btn sm${showRand ? " on" : ""}" data-act="rand-toggle">${icon("shuffle")}${esc(T.randomize)}</button>
    </div>
    ${rec ? `<div class="bar rec"><span class="rec-dot"></span><span class="grow">${esc(T.recNote)}</span>
      <label><input type="checkbox" class="check" id="recPos"${recording.withPos ? " checked" : ""}>${esc(T.recPos)}</label></div>` : ""}
    ${showRand ? `<div class="bar rand">${icon("shuffle")}<span>${esc(T.randLead)}</span><label>± <input class="num sm" id="randPct" type="number" min="1" max="90" value="${randPct}"> %</label>
      <button class="btn sm primary" data-act="rand-apply">${esc(T.apply)}</button><span class="note grow">${esc(T.randNote)}</span></div>` : ""}
    <ol class="list" id="list">${m.steps.length ? m.steps.map(stepRow).join("") : `<li class="empty-steps">${esc(T.noSteps)}</li>`}</ol>`;
  if ($("recPos")) $("recPos").onchange = e => { recording.withPos = e.target.checked; };
  if ($("randPct")) $("randPct").oninput = e => { randPct = int(e.target.value, 1, 90, 20); };
}

function renderSettings() {
  const S = T.set;
  $("settings").innerHTML = `
    <div class="dlg-head"><h2>${esc(T.settings)}</h2><button class="icon-btn" data-act="close-settings" title="${esc(S.close)}">${icon("x")}</button></div>
    <div class="dlg-body">
      <div class="setting"><div class="set-row"><span class="set-ic">${icon("power")}</span><b>${esc(S.startup)}</b>
        <input type="checkbox" class="switch" id="startup"${init.startup ? " checked" : ""}${init.portable ? " disabled" : ""}></div>
        <p class="note">${esc(init.portable ? S.startupPortable : S.startupNote)}</p></div>
      <div class="setting"><div class="set-row"><span class="set-ic">${icon("octagon-x")}</span><b>${esc(S.stopKey)}</b></div>
        <div class="trigger" id="stopWrap">${triggerWidget(doc.settings.stopKey, "stop")}</div><p class="note">${esc(S.stopKeyNote)}</p></div>
      <div class="setting"><div class="set-row"><span class="set-ic">${icon("folder-open")}</span><b>${esc(S.data)}</b>
        <button class="btn sm" data-act="open-folder">${esc(S.openFolder)}</button></div><p class="path">${esc(init.dataPath)}</p></div>
    </div>
    <div class="dlg-foot"><span class="about">${esc(T.about(init.version))}</span>
      <button class="btn sm" data-act="open" data-url="https://github.com/davide-mariotti/macro">${icon("code-xml")}${esc(T.links[0])}</button>
      <button class="btn sm" data-act="open" data-url="https://ko-fi.com/Z0X32ATNHL">${icon("coffee")}${esc(T.links[1])}</button></div>`;
  $("startup").onchange = e => send({ t: "startup", on: e.target.checked });
}

function toast(msg, withUndo) {
  const t = $("toast");
  t.innerHTML = `<span>${esc(msg)}</span>${withUndo ? `<button class="btn sm" data-act="undo">${icon("undo-2")}${esc(T.toast.undo)}</button>` : ""}`;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), withUndo ? 7000 : 3500);
}

// ── listening for a key, a button or a point (the engine's hooks do it: they see everything, mouse buttons included) ──

function listen(kind, target, i) {
  listening = { kind, target, i };
  send({ t: "capture", kind });
  refreshListening();
  if (kind === "point") toast(T.pickNote);
}
function stopListening() {
  if (!listening) return;
  listening = null;
  send({ t: "capture", kind: null });
  refreshListening();
}
function refreshListening() {
  renderTrigger();
  renderSteps();
  if ($("stopWrap")) $("stopWrap").innerHTML = triggerWidget(doc.settings.stopKey, "stop");
}
function onCaptured(c) {
  const l = listening, m = current();
  listening = null;
  if (l && !c.cancel) {
    if (l.target === "trigger" || l.target === "stop") {
      const t = cleanTrigger(c.k === "mouse" ? { type: "mouse", btn: c.btn, mods: c.mods } : { type: "key", vk: c.vk, name: c.name, mods: c.mods });
      if (l.target === "stop") doc.settings.stopKey = t; else if (m) m.trigger = t;
    } else if (m && m.steps[l.i]) {
      const s = m.steps[l.i];
      if (l.kind === "point") { s.x = c.x; s.y = c.y; }
      else s.keys = (c.modKeys || []).filter(k => k.vk !== c.vk).concat([{ vk: c.vk, name: c.name }]).slice(0, 6);
    }
    save();
    renderTree();
    renderStats();
  }
  refreshListening();
}

// ── recording: raw events from the engine become steps ──

function stepsFromRecording(events, withPos) {
  const out = [];
  let last = null;
  const same = (a, b) => b && a.k === b.k && (a.k === "key" ? a.vk === b.vk : a.btn === b.btn);
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (last != null && Math.round(e.t - last) > 0) { const ms = Math.round(e.t - last); out.push({ type: "delay", ms: [ms, ms] }); }
    last = e.t;
    if (e.k === "wheel") { out.push({ type: "mouse", action: "press", button: e.dir === "up" ? "wheel-up" : "wheel-down", hold: DEF.hold.slice(), clicks: 1 }); continue; }
    if (e.k === "mouse" && e.down && withPos) out.push({ type: "move", x: e.x, y: e.y });
    let action = e.down ? "down" : "up", hold = DEF.hold.slice();
    const next = events[i + 1];
    if (e.down && next && !next.down && same(e, next)) {   // down then straight up: one press, held as long as you held it
      const ms = Math.max(0, Math.round(next.t - e.t));
      action = "press"; hold = [ms, ms]; last = next.t; i++;
    }
    out.push(e.k === "key" ? { type: "key", action, hold, keys: [{ vk: e.vk, name: e.name }] }
                           : { type: "mouse", action, button: e.btn, hold, clicks: 1 });
  }
  return out.map(cleanStep).filter(Boolean);
}
function onRecorded(events) {
  const r = recording;
  recording = null;
  if (!doc) return;
  renderHeader();
  const m = r && doc.macros.find(x => x.id === r.id);
  if (m) {
    const steps = stepsFromRecording(events, r.withPos);
    if (steps.length) {
      const at = m === current() && selStep >= 0 ? selStep + 1 : m.steps.length;
      m.steps.splice(at, 0, ...steps);
      save();
      toast(T.toast.recorded(steps.length));
    } else toast(T.toast.nothing);
  }
  renderTree();
  renderEditor();
}

// ── import / export ──

function payload(macros) {
  const used = new Set(macros.map(m => m.folder).filter(Boolean));
  return JSON.stringify({ app: "Macro", format: 1, folders: doc.folders.filter(f => used.has(f.id)).map(f => ({ id: f.id, name: f.name })), macros }, null, 2);
}
const exportFile = (name, macros) => send({ t: "export", name: name + ".json", text: payload(macros) });

// Accepts an export of this app (one macro, a folder, everything), a bare list of macros or a single macro.
function importText(text) {
  let d;
  try { d = JSON.parse(text); } catch (_) { return 0; }
  if (Array.isArray(d)) d = { macros: d };
  else if (d && Array.isArray(d.steps)) d = { macros: [d] };
  if (!d || !Array.isArray(d.macros)) return 0;
  const map = {};
  for (const f of Array.isArray(d.folders) ? d.folders : []) {
    if (!f || typeof f.name !== "string" || !f.name.trim()) continue;
    const name = f.name.trim().slice(0, 60);
    let mine = doc.folders.find(x => x.name === name);
    if (!mine) { mine = { id: uid(), name, open: true }; doc.folders.push(mine); }
    map[f.id] = mine.id;
  }
  const added = d.macros.map(m => m && typeof m === "object" ? cleanMacro(Object.assign({}, m, { id: uid(), folder: map[m.folder] || "" }), doc.folders) : null).filter(Boolean);
  doc.macros.push(...added);
  if (added.length) { sel = added[0].id; selStep = -1; }
  return added.length;
}
async function importFiles(files) {
  let n = 0;
  for (const f of files) { try { n += importText(await f.text()); } catch (_) { } }
  if (n) { save(); renderTree(); renderEditor(); }
  toast(n ? T.toast.imported(n) : T.toast.importFail);
}
$("importFile").onchange = e => { importFiles(Array.from(e.target.files)); e.target.value = ""; };

// ── actions ──

function select(id) {
  sel = id; selStep = -1;
  localStorage.setItem("macro.sel", id || "");
  renderTree();
  renderEditor();
}
function snapshot() { undo = JSON.stringify(doc); }
function newMacro() {
  const cur = current();
  const m = cleanMacro({ id: uid(), name: T.untitled, folder: cur ? cur.folder : "", block: true, steps: [] }, doc.folders);
  doc.macros.push(m);
  save();
  select(m.id);
  $("name").focus(); $("name").select();
}
function addStep(kind) {
  const m = current();
  const s = cleanStep(kind === "delay" ? { type: "delay" } : kind === "mouse" ? { type: "mouse" } : kind === "move" ? { type: "move" } : { type: "key" });
  const at = selStep >= 0 && selStep < m.steps.length ? selStep + 1 : m.steps.length;
  m.steps.splice(at, 0, s);
  selStep = at;
  save();
  renderStats();
  if (kind === "key") listen("key", "step", at); else renderSteps();
  const row = document.querySelector(`.step[data-i="${at}"]`);
  if (row) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

const ACT = {
  "new-macro": newMacro,
  "new-folder": () => { const f = { id: uid(), name: T.folderName, open: true }; doc.folders.push(f); renaming = f.id; save(); renderTree(); if (current()) renderEditor(); },
  "import": () => $("importFile").click(),
  "export-all": () => exportFile("Macro " + new Date().toISOString().slice(0, 10), doc.macros),
  "select": el => select(el.dataset.id),
  "toggle-folder": el => { const f = doc.folders.find(x => x.id === el.dataset.id); if (f) { f.open = !f.open; save(); renderTree(); } },
  "rename-folder": el => { renaming = el.dataset.id; renderTree(); },
  "export-folder": el => { const f = doc.folders.find(x => x.id === el.dataset.id); if (f) exportFile(f.name, doc.macros.filter(m => m.folder === f.id)); },
  "delete-folder": el => {
    const f = doc.folders.find(x => x.id === el.dataset.id);
    if (!f) return;
    snapshot();
    doc.folders = doc.folders.filter(x => x !== f);
    doc.macros.forEach(m => { if (m.folder === f.id) m.folder = ""; });
    save(); renderTree(); if (current()) renderEditor();
    toast(T.toast.folderDeleted(f.name), true);
  },
  "test": () => { const m = current(); if (!running.has(m.id)) toast(T.testNote); send({ t: "test", id: m.id }); },
  "duplicate": () => {
    const m = current(), i = doc.macros.indexOf(m);
    const c = cleanMacro(Object.assign(JSON.parse(JSON.stringify(m)), { id: uid(), name: `${m.name} (${T.copy})`, trigger: null }), doc.folders);
    doc.macros.splice(i + 1, 0, c);
    save(); select(c.id);
  },
  "export-macro": () => { const m = current(); exportFile(m.name, [m]); },
  "delete-macro": () => {
    const m = current(), i = doc.macros.indexOf(m);
    snapshot();
    doc.macros.splice(i, 1);
    const next = doc.macros[Math.min(i, doc.macros.length - 1)];
    save(); select(next ? next.id : null);
    toast(T.toast.deleted(m.name), true);
  },
  "listen": el => {
    if (listening && listening.target === el.dataset.target) return stopListening();
    listen("trigger", el.dataset.target);
  },
  "clear-trigger": el => {
    if (el.dataset.target === "stop") doc.settings.stopKey = null; else current().trigger = null;
    save(); refreshListening(); renderTree();
  },
  "mode": el => { current().mode = el.dataset.v; save(); renderEditor(); },
  "add": el => addStep(el.dataset.v),
  "record": () => {
    if (recording) { send({ t: "record", on: false }); return; }   // the steps come back with "recorded"
    stopListening();
    recording = { id: current().id, withPos: false };
    send({ t: "record", on: true });
    renderHeader(); renderSteps();
  },
  "rand-toggle": () => { showRand = !showRand; renderSteps(); if (showRand) $("randPct").focus(); },
  "rand-apply": () => {
    const m = current(), p = int(randPct, 1, 90, 20) / 100;
    for (const s of m.steps) {
      const key = s.type === "delay" ? "ms" : s.hold ? "hold" : null;
      if (!key) continue;
      const base = Math.round((s[key][0] + s[key][1]) / 2);
      s[key] = [Math.max(0, Math.round(base * (1 - p))), Math.min(MAX_MS, Math.round(base * (1 + p)))];
    }
    showRand = false;
    save(); renderSteps(); renderStats();
    toast(T.toast.randomized(Math.round(p * 100)));
  },
  "pick-key": el => {
    const i = +el.closest(".step").dataset.i;
    if (listening && listening.target === "step" && listening.i === i) return stopListening();
    listen("key", "step", i);
  },
  "pick-point": el => {
    const i = +el.closest(".step").dataset.i;
    if (listening && listening.target === "step" && listening.i === i) return stopListening();
    listen("point", "step", i);
  },
  "del-step": el => {
    const i = +el.closest(".step").dataset.i;
    snapshot();
    current().steps.splice(i, 1);
    if (selStep >= i) selStep--;
    save(); renderSteps(); renderStats();
    toast(T.toast.stepDeleted, true);
  },
  "undo": () => {
    if (!undo) return;
    doc = cleanDoc(JSON.parse(undo));
    undo = null;
    if (!current()) sel = null;
    save(); renderTree(); renderEditor();
    $("toast").classList.remove("show");
  },
  "settings": () => { renderSettings(); $("settings").showModal(); document.activeElement.blur(); },
  "close-settings": () => $("settings").close(),
  "open-folder": () => send({ t: "folder" }),
  "open": el => send({ t: "open", url: el.dataset.url }),
};

document.addEventListener("click", e => {
  if (!doc) return;
  const el = e.target.closest("[data-act]");
  if (el && ACT[el.dataset.act]) { ACT[el.dataset.act](el); return; }
  if (e.target === $("settings")) $("settings").close();   // click on the backdrop
  const row = e.target.closest(".step");
  if (row && !e.target.closest("input, select, button")) {
    selStep = +row.dataset.i;
    document.querySelectorAll(".step.sel").forEach(r => r.classList.remove("sel"));
    row.classList.add("sel");
  }
});

// a click anywhere else gives up on listening
document.addEventListener("pointerdown", e => {
  const g = e.target.closest("[data-grip]");
  if (g) g.closest(".step").draggable = true;
  if (listening && !e.target.closest("[data-listen]")) stopListening();
}, true);

$("master").onchange = e => { doc.settings.enabled = e.target.checked; save(); renderHeader(); };
$("settings").addEventListener("close", () => { if (listening && listening.target === "stop") stopListening(); });

// fields: "input" while typing (saved straight away: closing the window loses nothing), "change" when done
function field(el, done) {
  const m = current(), f = el.dataset.f;
  if (!m || !f || (!done && (el.tagName === "SELECT" || el.type === "checkbox"))) return;
  const row = el.closest(".step");
  if (row) return stepField(el, m.steps[+row.dataset.i], f, done);
  switch (f) {
    case "name":
      m.name = el.value.slice(0, 80);
      if (done && !m.name.trim()) el.value = m.name = T.untitled;
      renderTree();
      break;
    case "folder": m.folder = el.value; renderTree(); break;
    case "times":
      if (el.value === "" && !done) return;
      m.times = int(el.value, 1, 9999, 3);
      if (done) el.value = m.times;
      $("modeNote").textContent = T.modeNotes[m.mode](m.times);
      break;
    case "block": m.block = el.checked; break;
    case "process":
      m.process = el.value.slice(0, 100);
      if (done) el.value = m.process = m.process.trim();
      break;
  }
  save();
}
function stepField(el, s, f, done) {
  if (!s) return;
  if (el.type === "number" && el.value === "" && !done) return;
  switch (f) {
    case "action": s.action = el.value; break;
    case "button": s.button = el.value; break;
    case "clicks": s.clicks = int(el.value, 1, 100, 1); break;
    case "x": case "y": s[f] = int(el.value, -100000, 100000, 0); break;
    case "min": case "max": {
      const r = s.type === "delay" ? s.ms : s.hold, row = el.closest(".step");
      r[f === "min" ? 0 : 1] = int(el.value, 0, MAX_MS, 0);
      if (done) {   // min above max: the other end follows
        if (r[0] > r[1]) { if (f === "min") r[1] = r[0]; else r[0] = r[1]; }
        row.querySelector('[data-f="min"]').value = r[0];
        row.querySelector('[data-f="max"]').value = r[1];
      }
      const dice = row.querySelector(".dice");
      dice.classList.toggle("on", r[0] !== r[1]);
      dice.title = r[0] !== r[1] ? T.rand : T.fixed;
      renderStats();
      break;
    }
  }
  save();
  if (done && (f === "action" || f === "button")) { renderSteps(); renderStats(); }
}
document.addEventListener("input", e => { if (e.target.dataset.f) field(e.target, false); });
document.addEventListener("change", e => { if (e.target.dataset.f) field(e.target, true); });
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.id === "name") e.target.blur();
});

// ── drag and drop: steps to reorder, macros into folders, .json files to import ──

const clearDrop = () => document.querySelectorAll(".drop-before, .drop-after, .drop-in").forEach(x => x.classList.remove("drop-before", "drop-after", "drop-in"));
document.addEventListener("dragstart", e => {
  const st = e.target.closest && e.target.closest(".step"), mr = e.target.closest && e.target.closest("[data-drag-macro]");
  if (st && st.draggable) drag = { kind: "step", i: +st.dataset.i };
  else if (mr) drag = { kind: "macro", id: mr.dataset.dragMacro };
  else return;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "");
});
document.addEventListener("dragover", e => {
  clearDrop();
  if (!drag) { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); return; }
  if (drag.kind === "step") {
    const st = e.target.closest(".step");
    if (!st) return;
    e.preventDefault();
    const b = st.getBoundingClientRect();
    st.classList.add(e.clientY < b.top + b.height / 2 ? "drop-before" : "drop-after");
    return;
  }
  const r = e.target.closest("[data-drag-macro]"), f = e.target.closest("[data-drop-folder]");
  if (r && r.dataset.dragMacro !== drag.id) { e.preventDefault(); r.classList.add("drop-before"); }
  else if (f) { e.preventDefault(); f.classList.add("drop-in"); }
});
document.addEventListener("drop", e => {
  e.preventDefault();
  const d = drag;
  drag = null;
  if (!d) { if (e.dataTransfer.files.length) importFiles(Array.from(e.dataTransfer.files)); return; }
  const before = e.target.closest(".drop-before, .drop-after, .drop-in");
  clearDrop();
  if (d.kind === "step") {
    const m = current(), st = e.target.closest(".step");
    if (!m || !st || !before) return;
    let to = +st.dataset.i + (before.classList.contains("drop-after") ? 1 : 0);
    const [s] = m.steps.splice(d.i, 1);
    if (to > d.i) to--;
    m.steps.splice(to, 0, s);
    selStep = to;
    save(); renderSteps();
    return;
  }
  const mac = doc.macros.find(x => x.id === d.id), r = e.target.closest("[data-drag-macro]"), f = e.target.closest("[data-drop-folder]");
  if (!mac) return;
  if (r && r.dataset.dragMacro !== mac.id) {
    const target = doc.macros.find(x => x.id === r.dataset.dragMacro);
    doc.macros.splice(doc.macros.indexOf(mac), 1);
    doc.macros.splice(doc.macros.indexOf(target), 0, mac);
    mac.folder = target.folder;
  } else if (f) {
    mac.folder = f.dataset.dropFolder;
    const fo = doc.folders.find(x => x.id === mac.folder);
    if (fo) fo.open = true;
  } else return;
  save(); renderTree();
  if (mac.id === sel) renderEditor();
});
document.addEventListener("dragend", () => {
  clearDrop();
  drag = null;
  document.querySelectorAll('.step[draggable="true"]').forEach(s => s.draggable = false);
});

document.addEventListener("pointermove", e => {
  const el = e.target.closest && e.target.closest(".spot");
  if (!el) return;
  const b = el.getBoundingClientRect();
  el.style.setProperty("--x", e.clientX - b.left + "px");
  el.style.setProperty("--y", e.clientY - b.top + "px");
});
