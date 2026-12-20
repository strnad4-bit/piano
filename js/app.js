// Start-up, navigation and the screens around practice.
import { h, fill, seconds, percent, plural, cap } from "./dom.js";
import { NOTES, DISTANCES, LEVELS, ITEMS, setNaming, itemName, midiName, levelOf } from "./notes.js";
import { PATTERNS } from "./rhythms.js";
import { LEVELS as PHRASE_LEVELS } from "./phrases.js";
import { TEMPOS, PACES } from "./beat.js";
import { runDelayCheck, patternPicture } from "./tap.js";
import { drawPhrase } from "./phrase-draw.js";
import { SIZES, GROW_AT } from "./groups.js";
import { CHORDS, KEYS, DEGREES } from "./harmony.js";
import { Model, dayOf, weekStart, median, limitsOf } from "./model.js";
import { Keyboard } from "./keyboard.js";
import { drawStaff, staffRange } from "./staff.js";
import { runSession, runCheck, lineToTry } from "./practice.js";
import { songList, songPage, runSong, decode, encode } from "./song-play.js";
import { allSongs } from "./songs.js";
import * as store from "./store.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

const root = document.getElementById("app");
const app = { model: new Model(), settings: {}, log, save };
let current = null;                 // the running practice screen, if any
let leavePage = null;               // what a plain page needs to stop when it is left
let lastSummary = null, lastCheck = null, installPrompt = null, newVersion = null;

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
const screens = { "": home, check: checkStart, ready, practise: choose, session, result, progress, settings, delay, songs, song, play };
const go = (name) => { if (location.hash.slice(1) === name) show(); else location.hash = name; };
function show() {
  current?.close();
  current = null;
  leavePage?.();
  leavePage = null;
  const [name, arg] = location.hash.slice(1).split("/");
  (screens[name] ?? home)(arg);
  document.body.classList.toggle("playing", current !== null);
  if (!current) window.scrollTo(0, 0);
}
window.addEventListener("hashchange", show);

const link = (text, name, note) => h("a", { class: "item", href: "#" + name }, h("span", {}, text), note ? h("small", {}, note) : null);
const back = (title, to = "") => h("header", { class: "top" }, h("a", { href: "#" + to, class: "back" }, "Back"), h("h1", {}, title));
const page = (...children) => fill(root, h("main", { class: "page" }, ...children));

// ---------- Home ----------
function home() {
  const { model, settings } = app;
  if (!settings.started) return welcome();
  const days = model.practiceDays(), monday = weekStart(Date.now()), today = dayOf(Date.now());
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let count = 0;
  const week = names.map((name, i) => {
    const d = new Date(monday); d.setDate(d.getDate() + i);
    const did = days.has(d.getTime());
    if (did) count++;
    return h("li", { class: (did ? "did" : "") + (d.getTime() === today ? " today" : "") },
      h("i", { "aria-hidden": "true" }, did ? "✓" : ""), name, h("span", { class: "hidden" }, did ? " practised" : " not practised"));
  });
  const active = model.active("note"), next = model.nextNew("note"), rhythms = model.active("rhythm");
  const solid = active.filter((i) => ["solid", "fluent"].includes(model.state(i.id))).length;
  page(
    h("h1", {}, "Piano practice"),
    h("ul", { class: "week" }, week),
    h("p", { class: "soft" }, count ? plural(count, "day") + " practised this week" : "No practice yet this week"),
    h("button", { type: "button", class: "main big", onclick: () => go("session/full") }, "Start practice", h("small", {}, minutes(planFor("full")))),
    h("button", { type: "button", class: "big", onclick: () => go("session/short") }, "Short practice", h("small", {}, "2 minutes")),
    h("section", {},
      h("h2", {}, "Where you are"),
      h("p", {}, `You are working on ${active.length} of ${NOTES.length} notes, and ${solid} ${solid === 1 ? "is" : "are"} solid.`),
      h("p", { class: "soft" }, next ? `Next new note: ${itemName(next)} in ${next.clef === "T" ? "treble" : "bass"} (level ${levelOf(next.id).number}, ${levelOf(next.id).title.toLowerCase()}).` : "You have unlocked every note."),
      h("p", {}, settings["seen-rhythm"] ? `Rhythm: ${plural(rhythms.length, "pattern")} of ${PATTERNS.length}, and ${rhythms.filter((i) => ["solid", "fluent"].includes(model.state(i.id))).length} solid.`
        : "Rhythm is part of the full practice. It starts with a short explanation."),
      model.groups.length ? h("p", {}, "Groups: ", groupLine(model), ".") : null,
      theoryLine(model),
      model.phrases.length ? h("p", {}, `Phrases: level ${model.phraseLevel()} of ${PHRASE_LEVELS.length}, ${PHRASE_LEVELS[model.phraseLevel() - 1].title.toLowerCase()}.`) : null),
    h("nav", { class: "list" },
      link("Practise one thing", "practise"), link("Songs", "songs", plural(allSongs().length, "song")), link("Progress", "progress"), link("Settings", "settings", midi.status.state === "connected" ? "Keyboard connected" : "")),
    notices(),
  );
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

function welcome() {
  page(
    h("h1", {}, "Piano practice"),
    h("p", {}, "Read real notes and press the right key. Short sessions, and more of what you find hard."),
    h("section", {}, h("h2", {}, "Start with a short check"),
      h("p", {}, "It takes about two minutes and finds the notes you still remember, so you don't start from zero."),
      h("button", { type: "button", class: "main big", onclick: () => go("check") }, "Start the check"),
      h("button", { type: "button", class: "big", onclick: async () => { await save("started", true); go(""); show(); } }, "Skip and start from the beginning")),
    h("nav", { class: "list" }, link("Open a backup from another device", "settings")),
    notices(),
  );
}

// ---------- Starting check ----------
async function checkStart() {
  await begin(() => runCheck(app, root, (result) => {
    if (!result) return go("");
    lastCheck = result;
    save("started", true);
    location.replace("#ready");                   // so Back does not restart the check
  }));
}
function ready() {
  if (!lastCheck) return home();
  const { passed, asked, right } = lastCheck, next = app.model.nextNew("note"), known = app.model.active("note").length;
  page(h("h1", {}, "You're ready to start"),
    h("p", {}, `You got ${right} of ${asked} notes right. ` + (passed ? `You'll start with ${known} notes, up to level ${passed} of ${LEVELS.length}.`
      : `You'll start with ${known === 3 ? "three anchor notes" : known + " notes"}, and new ones will follow quickly.`)),
    next ? h("p", { class: "soft" }, "First new note: " + itemName(next) + ".") : null,
    h("button", { type: "button", class: "main big", onclick: () => { location.replace("#session/full"); } }, "Start practice", h("small", {}, "5 minutes")),
    h("a", { class: "button big", href: "#" }, "Later"));
}

/** Sound needs a button press first; after a reload there was none, so go back home. */
async function begin(start) {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) { location.replace("#"); return; }
  current = start();
  document.body.classList.add("playing");
  await sound.unlock();
}

// ---------- Practice ----------
const PLANS = {
  first: [{ exercise: "note", seconds: 120 }, { exercise: "rhythm", seconds: 90 }, { exercise: "next", seconds: 90 }],
  full: [{ exercise: "note", seconds: 90 }, { exercise: "rhythm", seconds: 60 }, { exercise: "next", seconds: 60 }, { exercise: "theory", seconds: 60 }, { exercise: "phrase", seconds: 90 }],
  short: [{ exercise: "note", seconds: 120 }],
};
/** Phrases join rhythm and distances, so they come once you have tried both. */
const readyForPhrases = () => app.model.phrases.length > 0 || ["rhythm", "next"].every((x) => app.model.events.some((e) => e.k === "a" && e.x === x));
const THEORY = ["chord", "key", "ear"];
/**
 * After the first phrases, distances and flashed groups take turns, and so do chords, keys and hearing:
 * whichever was practised least recently. Hearing is left out while the sound is off.
 */
function planFor(kind) {
  if (kind === "short") return PLANS.short;
  if (!readyForPhrases()) return PLANS.first;
  const last = (test) => app.model.events.findLast(test)?.t ?? 0, answered = (x) => last((e) => e.k === "a" && e.x === x);
  const third = app.model.phrases.length && last((e) => e.k === "g") <= answered("next") ? "flash" : "next";
  const theory = THEORY.filter((x) => x !== "ear" || app.settings.volume > 0).reduce((a, b) => (answered(b) < answered(a) ? b : a));
  return PLANS.full.map((round) => ({ ...round, exercise: { next: third, theory }[round.exercise] ?? round.exercise }));
}
const minutes = (plan) => plural(Math.round(plan.reduce((s, r) => s + r.seconds, 0) / 60), "minute");
function session(kind = "full") {
  const [, exercise, clef, length] = kind.match(/^(note|next|rhythm|phrase|flash|chord|key|ear)-([TBx])-(\d)$/) ?? [];
  const plan = exercise ? [{ exercise, seconds: +length * 60, clef: clef === "x" ? undefined : clef }]
    : planFor(kind).map((round) => ({ ...round }));
  begin(() => runSession(app, root, plan, (summary) => {
    if (!summary.answers.length && !summary.rhythm.lines && !summary.phrase.lines && !summary.groups.count) return go("");
    navigator.storage?.persist?.().catch(() => {});
    lastSummary = summary;
    location.replace("#result");                  // so Back does not restart the session
  }));
}

function choose() {
  const options = { exercise: "note", clef: "x", minutes: "2" };
  const group = (key, title, list) => h("fieldset", {}, h("legend", {}, title), h("div", { class: list.length > 3 ? "options four" : "options" },
    list.map(([value, text]) => h("label", {}, h("input", { type: "radio", name: key, value, checked: options[key] === value, onchange: () => { options[key] = value; update(); } }), h("span", {}, text)))));
  const staff = group("clef", "Staff", [["x", "Both"], ["T", "Treble"], ["B", "Bass"]]), speed = speedChoice("tempo", TEMPOS), pace = speedChoice("pace", PACES);
  const update = () => { staff.hidden = ["rhythm", ...THEORY].includes(options.exercise); speed.hidden = options.exercise !== "rhythm"; pace.hidden = options.exercise !== "phrase"; };
  update();
  page(back("Practise one thing"),
    group("exercise", "Exercise", [["note", "Notes"], ["rhythm", "Rhythm"], ["next", "Distances"], ["flash", "Groups"], ["phrase", "Phrases"], ["chord", "Chords"], ["key", "Keys"], ["ear", "Hearing"]]),
    staff, speed, pace,
    group("minutes", "Length", [["2", "2 minutes"], ["5", "5 minutes"]]),
    h("button", { type: "button", class: "main big", onclick: () => go(`session/${options.exercise}-${staff.hidden ? "x" : options.clef}-${options.minutes}`) }, "Start"));
}

const speedChoice = (key, speeds) => h("fieldset", {}, h("legend", {}, "Speed of the click"), h("div", { class: "options" }, Object.entries(speeds).map(([value, bpm]) =>
  h("label", {}, h("input", { type: "radio", name: key, value, checked: (app.settings[key] ?? "medium") === value, onchange: () => save(key, value) }), h("span", {}, cap(value), h("small", {}, bpm + " a minute"))))));

// ---------- Songs ----------
function songs() { songList(app, { page, back }); }
function song(id) { leavePage = songPage(app, id, { page, back: (title) => back(title, "songs"), go })?.close ?? null; }
function play(arg) {
  const setup = decode(arg);
  if (!setup) return go("songs");
  begin(() => runSong(app, root, setup, { leave: () => history.back(), again: (s) => location.replace("#play/" + encode(s)) }));
}

function delay() {
  begin(() => runDelayCheck(app, root, () => location.replace("#settings")));
}

function result() {
  if (!lastSummary) return home();
  const { answers, added, rhythm, phrase, groups } = lastSummary, { model } = app, first = answers[0]?.t ?? 0;
  const kinds = [["note", "Notes"], ["next", "Distances"], ["chord", "Chords"], ["key", "Keys"], ["ear", "Hearing"]]
    .map(([x, title]) => [title, answers.filter((a) => a.x === x)]).filter(([, list]) => list.length);
  const several = kinds.length + [rhythm.lines, phrase.lines, groups.count].filter(Boolean).length > 1;
  // Compare each item with how it went before this session
  const faster = [], weak = [];
  for (const id of new Set(answers.map((a) => a.i))) {
    const all = model.byItem.get(id).answers, times = (list) => list.filter((a) => a.ok && a.rt !== null).map((a) => a.rt);
    const before = times(all.filter((a) => a.t < first)).slice(-10), now = times(all.filter((a) => a.t >= first));
    if (before.length >= 3 && now.length >= 3) {
      const gain = median(before) - median(now);
      if (gain >= 300) faster.push({ id, gain, from: median(before), to: median(now) });
    }
    const mine = answers.filter((a) => a.i === id), wrong = mine.filter((a) => !a.ok).length;
    if (wrong >= 2) weak.push({ id, wrong });
  }
  for (const id of new Set(rhythm.results.map((a) => a.i))) {
    const mine = rhythm.results.filter((a) => a.i === id), wrong = mine.filter((a) => !a.ok).length;
    if (wrong && wrong >= mine.length / 2) weak.push({ id, wrong });
  }
  faster.sort((a, b) => b.gain - a.gain); weak.sort((a, b) => b.wrong - a.wrong);
  const name = (id) => {                         // "F chord", so that it can't be read as the note F
    const i = ITEMS.get(id);
    if (id.startsWith("Q")) return `${i.symbol} chord${i.english ? " on an English sheet" : ""}`;
    return itemName(i) + (i.clef ? (i.clef === "T" ? " (treble)" : " (bass)") : "");
  };
  const line = !phrase.last && answers.some((a) => ["note", "next"].includes(a.x)) ? lineToTry(model) : null;
  const rhythmOff = median(rhythm.results.filter((a) => a.ms !== null).map((a) => a.ms));
  page(
    h("h1", {}, "Done for now"),
    kinds.flatMap(([title, list]) => [several ? h("h2", {}, title) : null, h("dl", { class: "numbers" },
      h("div", {}, h("dt", {}, "Answers"), h("dd", {}, String(list.length))),
      h("div", {}, h("dt", {}, "Right"), h("dd", {}, percent(list.filter((a) => a.ok).length / list.length))),
      h("div", {}, h("dt", {}, "Typical time"), h("dd", {}, seconds(median(list.filter((a) => a.ok && a.rt !== null).map((a) => a.rt))))))]),
    rhythm.lines ? [several ? h("h2", {}, "Rhythm") : null, h("dl", { class: "numbers" },
      h("div", {}, h("dt", {}, "Lines"), h("dd", {}, String(rhythm.lines))),
      h("div", {}, h("dt", {}, "Notes in time"), h("dd", {}, percent(rhythm.right / rhythm.notes))),
      h("div", {}, h("dt", {}, "Typically off by"), h("dd", {}, rhythmOff === null ? "–" : Math.round(rhythmOff) + " ms")))] : null,
    groups.count ? [several ? h("h2", {}, "Groups") : null, h("dl", { class: "numbers" },
      h("div", {}, h("dt", {}, "Groups"), h("dd", {}, String(groups.count))),
      h("div", {}, h("dt", {}, "Right"), h("dd", {}, percent(groups.right / groups.count))),
      h("div", {}, h("dt", {}, "Shortest look"), h("dd", {}, groups.best === null ? "–" : seconds(groups.best))))] : null,
    phrase.lines ? [several ? h("h2", {}, "Phrases") : null, h("dl", { class: "numbers" },
      h("div", {}, h("dt", {}, "Lines"), h("dd", {}, String(phrase.lines))),
      h("div", {}, h("dt", {}, "Right keys"), h("dd", {}, percent(phrase.keys / phrase.notes))),
      h("div", {}, h("dt", {}, "Right and in time"), h("dd", {}, percent(phrase.right / phrase.notes))))] : null,
    faster.length ? h("p", {}, "Faster than before: ", faster.slice(0, 2).map((f) => `${name(f.id)} from ${seconds(f.from)} to ${seconds(f.to)}`).join(", "), ".") : null,
    weak.length ? h("p", {}, "Coming back next time: ", weak.slice(0, 3).map((w) => name(w.id)).join(", "), ".") : null,
    added.length ? h("p", {}, "New today: ", added.map((i) => name(i.id)).join(", "), ".") : null,
    phrase.levels.length ? h("p", {}, "New in phrases: ", phrase.levels.map((l) => PHRASE_LEVELS[l - 1].title.toLowerCase()).join(", "), ".") : null,
    phrase.last ? h("section", {}, h("h2", {}, "Play your last melody at the piano"),
      h("div", { class: "staff-card tune-card" }, drawPhrase(phrase.last, { perRow: 2, label: "The last melody you played" }).svg)) : null,
    line ? h("section", {}, h("h2", {}, "Try this at your keyboard"),
      h("div", { class: "staff-card still" }, drawStaff(line, { range: staffRange(line), label: "A short line of six notes to play" }))) : null,
    h("button", { type: "button", class: "main big", onclick: () => go("") }, "Finish"),
    h("button", { type: "button", class: "big", onclick: () => go("session/short") }, "Two more minutes"));
}

// ---------- Progress ----------
const STATES = [["fluent", "Fluent"], ["solid", "Solid"], ["learning", "Learning"], ["none", "Not started"]];
function progress() {
  const { model } = app;
  let clef = "T";
  const map = h("div", { class: "map" }), detail = h("p", { class: "detail", role: "status" });
  const keys = new Keyboard(map, { minKey: 40, maxKey: 46, onPress: (m) => tell(m) });
  const itemsOn = (m) => NOTES.filter((i) => i.clef === clef && i.midi === m);
  function tell(m) {
    const item = itemsOn(m)[0];
    if (!item) { detail.textContent = midiName(m) + " isn't part of the " + (clef === "T" ? "treble" : "bass") + " notes."; return; }
    const s = model.stats(item.id), state = STATES.find(([id]) => id === model.state(item.id))[1];
    detail.textContent = s.count ? `${itemName(item)}: ${state.toLowerCase()}. ${percent(s.accuracy)} of the last ${plural(Math.min(s.count, 20), "answer")} right, typically in ${seconds(s.time)}.`
      : `${itemName(item)}: ${model.unlocked.has(item.id) ? "unlocked, no answers yet" : "not started"}.`;
  }
  function paint() {
    keys.clear();
    const items = NOTES.filter((i) => i.clef === clef);
    keys.setRange(Math.min(...items.map((i) => i.midi)), Math.max(...items.map((i) => i.midi)));
    for (const i of items) keys.mark(i.midi, "is-" + model.state(i.id));
    detail.textContent = "Tap a key to see the details.";
    fill(legend, STATES.map(([id, text]) => h("li", {}, h("i", { class: "swatch is-" + id, "aria-hidden": "true" }), `${text} (${items.filter((i) => model.state(i.id) === id).length})`)),
      h("li", {}, h("i", { class: "swatch unused", "aria-hidden": "true" }), "Not in this clef's list"));
  }
  const legend = h("ul", { class: "legend" });
  const clefs = h("div", { class: "options" }, [["T", "Treble"], ["B", "Bass"]].map(([value, text]) =>
    h("label", {}, h("input", { type: "radio", name: "map", value, checked: value === clef, onchange: () => { clef = value; paint(); } }), h("span", {}, text))));
  const mixups = model.mixups(), weeks = model.weeks(), slowest = Math.max(...weeks.map((w) => w.time ?? 0), 1);
  const row = (i) => { const s = model.stats(i.id); return h("tr", {}, h("th", { scope: "row" }, itemName(i)), h("td", {}, i.clef ? (i.clef === "T" ? "treble" : "bass") : ""),
    h("td", {}, STATES.find(([id]) => id === model.state(i.id))[1]), h("td", {}, percent(s.accuracy)), h("td", {}, seconds(s.time))); };
  page(back("Progress"),
    h("section", {}, h("h2", {}, "Notes on the keyboard"), clefs, map, detail, legend),
    h("section", {}, h("h2", {}, "Typical time per note"),
      weeks.length ? h("ul", { class: "weeks" }, weeks.map((w) => h("li", {},
        h("span", {}, new Date(w.start).toLocaleDateString("en-GB", { day: "numeric", month: "short" })),
        h("span", { class: "track", "aria-hidden": "true" }, h("i", { style: `width:${((w.time ?? 0) / slowest) * 100}%` })),
        h("span", {}, `${seconds(w.time)}, ${percent(w.accuracy)} right`)))) : h("p", { class: "soft" }, "Your first week will appear here."),
      weeks.length ? h("p", { class: "soft" }, "Each line is one week, starting on the date shown. Shorter is faster.") : null),
    h("section", {}, h("h2", {}, "Rhythm patterns"), rhythmTable(model)),
    h("section", {}, h("h2", {}, "Flashed groups"), groupProgress(model)),
    h("section", {}, h("h2", {}, "Phrases"), phraseProgress(model)),
    h("section", {}, h("h2", {}, "Chords, keys and hearing"), theoryProgress(model)),
    h("section", {}, h("h2", {}, "Mix-ups"),
      mixups.length ? h("ul", {}, mixups.map((m) => h("li", {}, `You read ${itemName(m.asked)} (${m.asked.clef === "T" ? "treble" : "bass"}) as ${midiName(m.got)}, ${plural(m.times, "time")}.`)))
        : h("p", { class: "soft" }, "No repeated mix-ups so far.")),
    h("section", {}, h("details", {}, h("summary", {}, "All notes and distances as a table"),
      h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, ["Name", "Staff", "State", "Right", "Time"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, [...NOTES, ...DISTANCES].map(row)))))),
    h("section", {}, h("h2", {}, "What the words mean"),
      h("p", {}, "Solid: recent answers are right and take under 3 seconds. New notes arrive when nine in ten of your current ones are solid, or right nearly every time even if slower."),
      h("p", {}, "Fluent: at least 9 of the last 10 answers right, typically in under 2 seconds, and not all on the same day."),
      h("p", {}, "Rhythm patterns follow the same rules without the seconds. A pattern counts as right when every note of it is in time, and only your first try at a line counts."),
      h("p", {}, "Phrases have levels. The next one opens after three good lines out of four: at least 85% of the keys right, and three notes in four right and in time."),
      h("p", {}, `Chords, keys and hearing follow the rules for notes, with more time: a chord is solid under ${seconds(limitsOf("QC")[0])}, keys and hearing under ${seconds(limitsOf("K0")[0])}. When you choose Hear again, the answer still counts but its time doesn't.`),
      h("p", {}, `Groups: after a right group the next one is shown a little shorter, after a miss longer, so about five in six come out right. A group gets one note longer once 8 of the last 10 were right and it is shown for ${seconds(GROW_AT[3])} or less (${seconds(GROW_AT[4])} for four notes).`)));
  paint();
}

const THEORY_LISTS = { chord: ["Chords", CHORDS, ""], key: ["Keys", KEYS, ""], ear: ["Hearing", DEGREES, " notes of the key"] };
/** "Chords: 5 of 25. Keys: 3 of 18." for the ones practised so far */
function theoryLine(model) {
  const parts = THEORY.filter((x) => model.events.some((e) => e.k === "a" && e.x === x))
    .map((x) => { const [title, list, what] = THEORY_LISTS[x]; return `${title}: ${model.active(x).length} of ${list.length}${what}`; });
  return parts.length ? h("p", {}, parts.join(". ") + ".") : null;
}

function theoryProgress(model) {
  const tried = THEORY.filter((x) => model.events.some((e) => e.k === "a" && e.x === x));
  if (!tried.length) return h("p", { class: "soft" }, "Chord symbols, key signatures and hearing the notes of a key. One of them comes in each full practice once phrases have started, or choose them in Practise one thing.");
  return tried.flatMap((x) => {
    const [title, list] = THEORY_LISTS[x], active = model.active(x), next = model.nextNew(x);
    const row = (i) => { const s = model.stats(i.id); return h("tr", {}, h("th", { scope: "row" }, x === "ear" ? cap(itemName(i)) : itemName(i)),
      h("td", {}, i === next ? "Next" : STATES.find(([id]) => id === model.state(i.id))[1]), h("td", {}, percent(s.accuracy)), h("td", {}, seconds(s.time))); };
    return [h("h3", {}, `${title}: ${active.length} of ${list.length}`), h("div", { class: "scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, ["", "State", "Right", "Time"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", {}, active.map(row), next ? row(next) : null)))];
  });
}

/** "treble 4 notes in 0.6 s, bass 3 notes in 1.2 s" */
function groupLine(model) {
  return ["T", "B"].filter((c) => model.groups.some((e) => e.c === c)).map((c) => {
    const { size, show } = model.groupState(c);
    return `${c === "T" ? "treble" : "bass"} ${size} notes in ${seconds(show)}`;
  }).join(", ");
}

function groupProgress(model) {
  if (!model.groups.length) return h("p", { class: "soft" }, "A few notes shown for a moment, then played from memory. They take turns with distances in the full practice once phrases have started.");
  const last = model.groups.slice(-20), rows = ["T", "B"].filter((c) => model.groups.some((e) => e.c === c)).map((c) => {
    const mine = model.groups.filter((e) => e.c === c), { size, show } = model.groupState(c), first = mine[0];
    return h("tr", {}, h("th", { scope: "row" }, c === "T" ? "Treble" : "Bass"), h("td", {}, `${size} notes, ${seconds(show)}`), h("td", {}, `${first.n} notes, ${seconds(first.ms)}`));
  });
  return [
    h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, ["", "Now", "At the start"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", {}, rows))),
    h("p", {}, `${last.length === 1 ? "Your last group" : `Your last ${last.length} groups`}: ${percent(last.filter((e) => e.ok).length / last.length)} right. Groups grow up to ${SIZES.at(-1)} notes.`)];
}

function phraseProgress(model) {
  if (!model.phrases.length) return h("p", { class: "soft" }, "Short melodies to play with the click. They join the full practice once you have tried rhythm and distances.");
  const level = model.phraseLevel(), last = model.phrases.slice(-10), sum = (key) => last.reduce((n, e) => n + e[key], 0), next = PHRASE_LEVELS[level];
  return [
    h("p", {}, last.length === 1 ? "Your last line" : `Your last ${last.length} lines`, `: ${percent(sum("p") / sum("n"))} right keys, ${percent(sum("r") / sum("n"))} right and in time.`),
    h("ol", { class: "levels" }, PHRASE_LEVELS.map((l, i) => h("li", { class: i + 1 < level ? "past-level" : i + 1 === level ? "here" : null, "aria-current": i + 1 === level ? "step" : null },
      h("i", { "aria-hidden": "true" }, i + 1 < level ? "✓" : String(i + 1)), h("span", {}, l.title, i + 1 === level ? h("small", {}, "You are here") : null)))),
    next && model.phraseWaits(level + 1) ? h("p", { class: "soft" }, `Level ${level + 1} opens ${next.opens}.`) : null];
}

function rhythmTable(model) {
  const active = model.active("rhythm"), next = model.nextNew("rhythm"), later = PATTERNS.length - active.length - 1;
  const row = (p) => {
    const s = model.stats(p.id), state = STATES.find(([id]) => id === model.state(p.id))[1];
    return h("tr", {}, h("td", { class: "picture" }, patternPicture(p)), h("th", { scope: "row" }, cap(p.label)),
      h("td", {}, p === next ? "Next" : s.count ? state : "New"), h("td", {}, percent(s.accuracy)));
  };
  return [h("div", { class: "scroll" }, h("table", { class: "patterns" },
    h("thead", {}, h("tr", {}, ["", "Pattern", "State", "Right"].map((t) => h("th", { scope: "col" }, t)))),
    h("tbody", {}, active.map(row), next ? row(next) : null))), later > 0 ? h("p", { class: "soft" }, `${later} more ${later === 1 ? "pattern" : "patterns"} to come.`) : null];
}

// ---------- Settings ----------
function settings() {
  const { settings: s } = app;
  const note = h("p", { class: "soft", role: "status" });
  const file = h("input", { type: "file", accept: ".json,application/json", class: "hidden", "aria-label": "Backup file", onchange: () => restore(file, note) });
  const confirmBox = h("dialog", {}, h("h2", {}, "Delete all progress?"), h("p", {}, "This removes every answer on this device. It can't be undone. Save a backup first if you may want it later."),
    h("div", { class: "buttons" }, h("button", { type: "button", onclick: () => confirmBox.close() }, "Keep my progress"),
      h("button", { type: "button", class: "danger", onclick: async () => { await store.deleteLog(); app.model = new Model(); lastSummary = null; await save("started", false); confirmBox.close(); go(""); } }, "Delete all progress")));
  const yamaha = h("p", { role: "status" });
  const connectButton = h("button", { type: "button", onclick: () => midi.connect() }, "Connect the keyboard");
  const tellMidi = () => {
    const st = midi.status;
    yamaha.textContent = !midi.supported() ? "This browser can't read a keyboard. On Android and on a PC, use Chrome."
      : { off: "Not connected.", asking: "Waiting for your answer to Chrome's question.", refused: "Chrome did not allow it. Tap the icon to the left of the address, open Permissions and allow MIDI devices.",
        none: "Allowed, but no keyboard found. Switch the Yamaha on, then plug in the cable.", connected: "Connected: " + st.names.join(", ") + ". Press its keys during practice." }[st.state];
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
    h("section", {}, h("h2", {}, "Rhythm"), speedChoice("tempo", TEMPOS),
      h("p", {}, "Tapping delay: " + [["delayScreen", "on this screen"], ["delayKeys", "with your keyboard"]].map(([key, where]) => (typeof s[key] === "number" ? s[key] + " ms " : "not measured ") + where).join(", ") + "."),
      h("button", { type: "button", onclick: () => go("delay") }, "Check the delay"),
      h("p", { class: "soft" }, "Do this again if you change from the speaker to headphones.")),
    h("section", {}, h("h2", {}, "Phrases"), speedChoice("pace", PACES), h("p", { class: "soft" }, "The speed for playing melodies. Slow is a good start: it is better to keep going slowly than to stop.")),
    h("section", {}, h("h2", {}, "Yamaha keyboard"), yamaha, connectButton,
      h("p", { class: "soft" }, "This part hasn't been tested with a real keyboard yet. ", h("a", { href: "test.html" }, "Open the connection test"), ".")),
    h("section", {}, h("h2", {}, "Backup"), h("p", {}, "Your progress is stored only on this device. To use it on another one, save a backup here and open it there. Nothing gets lost when you combine them."),
      h("div", { class: "buttons" }, h("button", { type: "button", onclick: () => backup(note) }, "Save a backup"), h("button", { type: "button", onclick: () => file.click() }, "Open a backup")), file, note),
    h("section", {}, h("h2", {}, "Start again"), h("div", { class: "buttons" }, h("button", { type: "button", onclick: () => go("check") }, "Repeat the starting check"),
      h("button", { type: "button", class: "danger", onclick: () => confirmBox.showModal() }, "Delete all progress"))),
    confirmBox, notices());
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
    if (events.length) await save("started", true);
    note.textContent = events.length ? `Added ${plural(events.length, "entry", "entries")} from the backup.` : "Everything in this backup is already here.";
  } catch { note.textContent = "That file isn't a backup from this app."; }
}

// ---------- Start ----------
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; if (!current && !location.hash.slice(1)) home(); });
midi.onStatus(() => { if (!current && !location.hash.slice(1)) home(); });

async function registerWorker() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!("serviceWorker" in navigator) || (local && !location.search.includes("offline"))) return;
  const registration = await navigator.serviceWorker.register("sw.js");
  const offer = (worker) => { if (navigator.serviceWorker.controller) { newVersion = worker; if (!current && !location.hash.slice(1)) home(); } };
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
sound.setVolume(app.settings.volume);
show();
midi.reconnect();
registerWorker().catch((err) => console.error("Offline mode is not available", err));
