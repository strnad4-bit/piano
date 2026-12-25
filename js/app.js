// Start-up, navigation, the list of songs and the settings.
import { h, fill, plural } from "./dom.js";
import { setNaming } from "./naming.js";
import { Model, dayOf, weekStart } from "./model.js";
import { songPage, runSong, decode, encode, facts, bestOf } from "./song-play.js";
import { allSongs, setBooks, kindOf, KIND_NAMES } from "./songs.js";
import * as store from "./store.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

const root = document.getElementById("app");
const app = { model: new Model(), settings: {}, log, save };
let current = null;                 // the running song, if any
let leavePage = null;               // what a plain page needs to stop when it is left
let installPrompt = null, newVersion = null;
let atHome = false, listAt = 0, search = "";      // the list of songs: how far it was scrolled and what was looked for

// ---------- Saving ----------
let counter = 0;
function log(event) {
  const t = Date.now(), full = { id: app.settings.device + "-" + t.toString(36) + "-" + (counter++).toString(36), t, ...event };
  app.model.add(full);
  store.saveEvents([full]);
  return full;
}
function save(key, value) { app.settings[key] = value; return store.saveSetting(key, value); }

// ---------- Navigation: every screen has its own address, so the phone's back button works ----------
const screens = { "": home, song, play, settings };
const go = (name) => { if (location.hash.slice(1) === name) show(); else location.hash = name; };
function show() {
  if (atHome) listAt = window.scrollY;
  atHome = false;
  current?.close();
  current = null;
  leavePage?.();
  leavePage = null;
  const [name, arg] = location.hash.slice(1).split("/");
  (screens[name] ?? home)(arg);
  document.body.classList.toggle("playing", current !== null);
  if (!current) window.scrollTo(0, atHome ? listAt : 0);        // back to the same place in the list of songs
}

const link = (text, name, note) => h("a", { class: "item", href: "#" + name }, h("span", {}, text), note ? h("small", {}, note) : null);
const back = (title) => h("header", { class: "top" }, h("a", { href: "#", class: "back" }, "Back"), h("h1", {}, title));
const page = (...children) => fill(root, h("main", { class: "page" }, ...children));

// ---------- Home: the songs ----------
function home() {
  atHome = true;
  const days = app.model.practiceDays(), monday = weekStart(Date.now()), today = dayOf(Date.now());
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let count = 0;
  const week = names.map((name, i) => {
    const d = new Date(monday); d.setDate(d.getDate() + i);
    const did = days.has(d.getTime());
    if (did) count++;
    return h("li", { class: (did ? "did" : "") + (d.getTime() === today ? " today" : "") },
      h("i", { "aria-hidden": "true" }, did ? "✓" : ""), name, h("span", { class: "hidden" }, did ? " practised" : " not practised"));
  });
  page(
    h("h1", {}, "Piano practice"),
    h("ul", { class: "week" }, week),
    h("p", { class: "soft" }, count ? plural(count, "day") + " practised this week" : "No practice yet this week"),
    notices(),
    songList(),
    h("nav", { class: "list" }, link("Settings", "settings", midi.status.state === "connected" ? "Keyboard connected" : "")),
  );
}

const LEVELS = ["", "Very easy", "Easy", "Medium", "Harder", "Hard"];
const PLAYED = { new: "Not played yet", yes: "Already played" };
const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function songList() {
  const all = allSongs(), books = [...new Set(all.map((s) => s.book))], list = h("nav", { class: "list songs", "aria-label": "Songs" });
  const order = app.settings["song-order"] === "name" ? "name" : "level";
  const item = (song) => h("a", { class: "item", href: "#song/" + song.id },
    h("span", {}, song.title, h("small", {}, facts(song) + (books.length > 1 ? " · " + song.book : ""))), h("small", {}, bestOf(app.model, song) ?? ""));
  // What to show: { book, kind, level, played }. A choice that no longer exists, like a book that was removed, counts as none.
  const played = new Set(app.model.songs.map((e) => e.s)), count = (test) => all.filter(test).length;
  const some = (names, test) => names.map((name) => [name, name, count((s) => test(s, name))]).filter(([, , n]) => n);
  const filters = [
    ["book", "Songbook", "All books", some(books.sort((a, b) => a.localeCompare(b, "cs")), (s, b) => s.book === b), (s, v) => s.book === v],
    ["kind", "Kind of song", "All kinds", some(KIND_NAMES, (s, k) => kindOf(s) === k), (s, v) => kindOf(s) === v],
    ["level", "Difficulty", "All levels", [1, 2, 3, 4, 5].map((l) => [String(l), LEVELS[l], count((s) => s.level === l)]).filter(([, , n]) => n), (s, v) => s.level === +v],
    ["played", "Played", "Played or not", [["new", PLAYED.new, count((s) => !played.has(s.id))], ["yes", PLAYED.yes, count((s) => played.has(s.id))]], (s, v) => played.has(s.id) === (v === "yes")],
  ];
  const chosen = () => filters.map(([key, , , options, test]) => ({ value: app.settings["song-filter"]?.[key], options, test })).filter((f) => f.options.some(([v]) => v === f.value));
  const boxes = filters.map(([key, title, none, options]) => h("select", { "aria-label": title, onchange: (e) => { save("song-filter", { ...app.settings["song-filter"], [key]: e.target.value }); draw(); } },
    h("option", { value: "" }, none), options.map(([value, text, n]) => h("option", { value }, `${text} (${n})`))));
  const field = h("input", { type: "search", "aria-label": "Find a song", value: search, oninput: (e) => { search = e.target.value; draw(); } });
  const summary = h("p", { class: "soft found", role: "status" });
  const everything = h("button", { type: "button", class: "quiet", onclick: () => { save("song-filter", {}); search = field.value = ""; draw(); } }, "Show all songs");
  const draw = () => {
    const on = chosen(), here = all.filter((s) => on.every((f) => f.test(s, f.value)));
    boxes.forEach((box, i) => { box.value = on.find((f) => f.options === filters[i][3])?.value ?? ""; box.classList.toggle("on", box.value !== ""); });
    field.placeholder = `Find one of ${here.length} songs`;
    const words = plain(search).split(/\s+/).filter(Boolean), found = here.filter((s) => { const t = plain(s.title); return words.every((w) => t.includes(w)); });
    fill(summary, on.length || words.length ? [plural(found.length, "song"), everything] : null);
    if (!found.length) return fill(list, h("p", { class: "soft" }, words.length ? "No song here has this in its name." : "No song fits all of these."));
    if (order === "name") return fill(list, [...found].sort((a, b) => a.title.localeCompare(b.title, "cs")).map(item));
    fill(list, [1, 2, 3, 4, 5].flatMap((level) => { const here = found.filter((s) => s.level === level); return here.length ? [h("h3", {}, LEVELS[level]), ...here.map(item)] : []; }));
  };
  draw();
  const pick = (value, text) => h("button", { type: "button", "aria-pressed": String(order === value), onclick: () => { save("song-order", value); listAt = window.scrollY; home(); window.scrollTo(0, listAt); } }, text);
  return h("div", {},
    h("h2", { class: "songs-title" }, "Songs"),
    h("div", { class: "find" },
      field,
      h("div", { class: "order", role: "group", "aria-label": "Order" }, pick("level", "Easiest first"), pick("name", "A to Z"))),
    h("div", { class: "filters" }, boxes), summary,
    list);
}

function notices() {
  const out = [];
  if (newVersion) out.push(h("button", { type: "button", onclick: () => newVersion.postMessage("activate") }, "Update the app"));
  if (installPrompt) out.push(h("button", { type: "button", onclick: async () => { const p = installPrompt; installPrompt = null; await p.prompt(); show(); } }, "Install on this device"));
  if (!store.saving) out.push(h("p", { class: "bad" }, "This browser isn't saving your progress. A private window can cause this."));
  const sessions = app.model.events.filter((e) => e.k === "s").length;
  if (sessions >= 10 && Date.now() - (app.settings.backup ?? 0) > 30 * 86400000) {
    out.push(h("p", { class: "soft" }, "It's time to save a backup. You'll find it in Settings."));
  }
  return out.length ? h("div", { class: "notices" }, out) : null;
}

// ---------- Playing a song ----------
function song(id) { leavePage = songPage(app, id, { page, back, go })?.close ?? null; }
function play(arg) {
  const setup = decode(arg);
  if (!setup) return go("");
  // Sound needs a button press first; after a reload there was none, so go back to the song's page
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return location.replace("#song/" + setup.id);
  current = runSong(app, root, setup, { leave: () => history.back(), again: (s) => location.replace("#play/" + encode(s)) });
  navigator.storage?.persist?.().catch(() => {});
}

// ---------- Settings ----------
function settings() {
  const { settings: s } = app;
  const note = h("p", { class: "soft", role: "status" });
  const file = h("input", { type: "file", accept: ".json,application/json", class: "hidden", "aria-label": "Backup file", onchange: () => restore(file, note) });
  const confirmBox = h("dialog", {}, h("h2", {}, "Delete all song results?"), h("p", {}, "This removes the results of every song on this device. It can't be undone. Save a backup first if you may want them later. Your progress from the earlier note training stays."),
    h("div", { class: "buttons" }, h("button", { type: "button", onclick: () => confirmBox.close() }, "Keep my results"),
      h("button", { type: "button", class: "danger", onclick: async () => {
        await store.deleteEvents(app.model.songs.map((e) => e.id));
        app.model = new Model(app.model.events.filter((e) => e.k !== "m"));
        confirmBox.close(); go("");
      } }, "Delete all song results")));
  const bookNote = h("p", { class: "soft", role: "status" }), bookList = h("ul", { class: "books" });
  const bookFile = h("input", { type: "file", class: "hidden", "aria-label": "Songbook file", onchange: () => openBook(bookFile, bookNote, showBooks) });
  function showBooks() {
    const books = openBooks();
    bookList.hidden = !books.length;
    fill(bookList, books.map((b) => h("li", {}, h("span", {}, b.title, h("small", {}, plural(b.songs.length, "song"))),
      h("button", { type: "button", onclick: async () => { delete app.settings["book:" + b.id]; await store.deleteSetting("book:" + b.id); setBooks(openBooks()); showBooks(); bookNote.textContent = `Removed: ${b.title} Your results stay, and opening the file brings the songs back.`; } }, "Remove"))));
  }
  showBooks();
  const yamaha = h("p", { role: "status" });
  const connectButton = h("button", { type: "button", onclick: () => midi.connect() }, "Connect the keyboard");
  const tellMidi = () => {
    const st = midi.status;
    yamaha.textContent = !midi.supported() ? "This browser can't read a keyboard. On Android and on a PC, use Chrome."
      : { off: "Not connected.", asking: "Waiting for your answer to Chrome's question.", refused: "Chrome did not allow it. Tap the icon to the left of the address, open Permissions and allow MIDI devices.",
        none: "Allowed, but no keyboard found. Switch the Yamaha on, then plug in the cable.", connected: "Connected: " + st.names.join(", ") + ". Press its keys while you play a song." }[st.state];
    connectButton.hidden = !midi.supported() || st.state === "connected";
  };
  const stop = midi.onStatus(() => (yamaha.isConnected ? tellMidi() : stop()));
  tellMidi();
  page(back("Settings"),
    h("section", {}, h("h2", {}, "Note names"), h("div", { class: "options" }, [["czech", "C D E F G A H"], ["english", "C D E F G A B"]].map(([value, text]) =>
      h("label", {}, h("input", { type: "radio", name: "naming", value, checked: s.naming === value, onchange: () => { save("naming", value); setNaming(value); } }), h("span", {}, text))))),
    h("section", {}, h("h2", {}, h("label", { for: "volume" }, "Sound")),
      h("input", { type: "range", id: "volume", min: 0, max: 100, value: Math.round(s.volume * 100), oninput: (e) => sound.setVolume(e.target.value / 100),
        onchange: async (e) => { save("volume", e.target.value / 100); await sound.unlock(); sound.play(60); } })),
    h("section", {}, h("h2", {}, "Yamaha keyboard"), yamaha, connectButton,
      h("p", { class: "soft" }, "If something doesn't work, ", h("a", { href: "test.html" }, "open the connection test"), ".")),
    h("section", {}, h("h2", {}, "Songbooks"), h("p", {}, "Add songs from a songbook file. They stay on this device, so open the file once on each device. Opening a newer file of the same book replaces the older one."),
      bookList, h("div", { class: "buttons" }, h("button", { type: "button", onclick: () => bookFile.click() }, "Open a songbook")), bookFile, bookNote),
    h("section", {}, h("h2", {}, "Backup"), h("p", {}, "Your results are stored only on this device. To use them on another one, save a backup here and open it there. Nothing gets lost when you combine them. The backup also keeps your progress from the earlier note training."),
      h("div", { class: "buttons" }, h("button", { type: "button", onclick: () => backup(note) }, "Save a backup"), h("button", { type: "button", onclick: () => file.click() }, "Open a backup")), file, note),
    h("section", {}, h("h2", {}, "Start again"), h("div", { class: "buttons" },
      h("button", { type: "button", class: "danger", onclick: () => confirmBox.showModal() }, "Delete all song results"))),
    confirmBox, notices());
}

const openBooks = () => Object.entries(app.settings).filter(([key]) => key.startsWith("book:")).map(([, book]) => book);
async function openBook(input, note, done) {
  const picked = input.files[0];
  input.value = "";
  if (!picked) return;
  try {
    const book = store.readBook(await picked.text());
    await save("book:" + book.id, book);
    setBooks(openBooks());
    const readable = new Set(allSongs().map((s) => s.id)), lost = book.songs.filter((s) => !readable.has(s.id)).length;
    note.textContent = `Added ${plural(book.songs.length - lost, "song")}: ${book.title}` + (lost ? ` (${plural(lost, "song")} could not be read)` : "");
    done();
  } catch { note.textContent = "That file isn't a songbook for this app."; }
}

async function backup(note) {
  const name = "piano-practice-" + new Date().toISOString().slice(0, 10) + ".json";
  const url = URL.createObjectURL(new Blob([store.makeBackup(app.model.events)], { type: "application/json" }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  await save("backup", Date.now());
  note.textContent = "Saved as " + name + ".";
}
async function restore(input, note) {
  const picked = input.files[0];
  input.value = "";
  if (!picked) return;
  try {
    const events = store.readBackup(await picked.text()).filter((e) => !app.model.ids.has(e.id));
    await store.saveEvents(events);
    app.model = new Model([...app.model.events, ...events].sort((a, b) => a.t - b.t));
    note.textContent = events.length ? `Added ${plural(events.length, "entry", "entries")} from the backup.` : "Everything in this backup is already here.";
  } catch { note.textContent = "That file isn't a backup from this app."; }
}

// ---------- Start ----------
// Nothing is drawn before the store has been read: a songbook opened earlier than that would be lost. Until then atHome is false.
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; if (atHome) home(); });
midi.onStatus(() => { if (atHome) home(); });

async function registerWorker() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!("serviceWorker" in navigator) || (local && !location.search.includes("offline"))) return;
  const registration = await navigator.serviceWorker.register("sw.js");
  const offer = (worker) => { if (navigator.serviceWorker.controller) { newVersion = worker; if (atHome) home(); } };
  if (registration.waiting) offer(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker.addEventListener("statechange", () => { if (worker.state === "installed") offer(worker); });
  });
  let had = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) location.reload(); had = true; });
}

const opened = await store.open();
app.settings = opened.settings;
app.model = new Model(opened.log);
setNaming(app.settings.naming);
setBooks(openBooks());
sound.setVolume(app.settings.volume);
window.addEventListener("hashchange", show);
show();
midi.reconnect();
registerWorker().catch((err) => console.error("Offline mode is not available", err));
