// Songs: the list, a song's page, and the song played at your own pace, in tempo, or listened to.
import { h, fill, plural } from "./dom.js";
import { Stage } from "./stage.js";
import { allSongs, songById, leftHand, LEFT_LEVELS, moments, sounds, judgeSong, KEY_NAMES } from "./songs.js";
import { drawSong } from "./song-draw.js";
import { delayKey } from "./beat.js";
import { midiName } from "./notes.js";
import * as sound from "./sound.js";

export const SPEEDS = [50, 70, 85, 100];
const DEFAULTS = { hands: "R", level: 1, mode: "wait", speed: 70, hints: false, other: true };
const HANDS = { R: "right hand", L: "left hand", B: "both hands" };
const IDLE = 15000;
const mod = (n, m) => ((n % m) + m) % m;

/** One go at a song in the address: "velvary.B2.t.70.0-12.01" */
export const encode = (s) => `${s.id}.${s.hands}${s.level}.${s.mode[0]}.${s.speed}.${s.from}-${s.to}.${+s.hints}${+s.other}`;
export function decode(text) {
  const m = text?.match(/^([a-z0-9-]+)\.([RLB])([123])\.([wtl])\.(\d+)\.(\d+)-(\d+)\.([01])([01])$/), song = m && songById(m[1]);
  if (!song) return null;
  const last = song.bars.length - 1, from = Math.min(+m[6], last), to = Math.min(Math.max(+m[7], from), last);
  return { id: song.id, song, hands: m[2], level: +m[3], mode: { w: "wait", t: "tempo", l: "listen" }[m[4]], speed: SPEEDS.includes(+m[5]) ? +m[5] : 70, from, to, hints: m[8] === "1", other: m[9] === "1" };
}

const barName = (song, k) => (song.bars[k].pickup ? "Upbeat" : "Bar " + (k + (song.pickup ? 0 : 1)));
const facts = (song) => `${KEY_NAMES[song.key]} · ${song.meter}/4 · ${plural(song.bars.length, "bar")}`;

/** The best that was done with a song, in a few words, or null. */
function bestOf(model, song) {
  const mine = model.songs.filter((e) => e.s === song.id), whole = mine.filter((e) => e.a === 0 && e.b === song.bars.length - 1);
  const tempo = whole.filter((e) => e.w === "t");
  const good = tempo.filter((e) => e.r / e.n >= 0.9).sort((a, b) => b.sp - a.sp || (b.h === "B") - (a.h === "B"))[0];
  if (good) return `In tempo at ${good.sp}% speed, ${HANDS[good.h]}`;
  const best = [...tempo].sort((a, b) => b.r / b.n - a.r / a.n)[0];
  if (best) return `Best in tempo: ${Math.round((best.r / best.n) * 100)}% right`;
  if (whole.length) return "Played through at your pace";
  return mine.length ? "Started" : null;
}

// ---------- The list ----------
export function songList(app, { page, back }) {
  page(back("Songs"),
    h("p", { class: "soft" }, "Songs from the songbook Já, písnička I., the easiest first. The right hand plays the melody, the left hand plays the chords."),
    h("nav", { class: "list songs" }, allSongs().map((song) => {
      const best = bestOf(app.model, song);
      return h("a", { class: "item", href: "#song/" + song.id }, h("span", {}, song.title, h("small", {}, facts(song))), h("small", {}, best ?? ""));
    })));
}

// ---------- A song's page: what to play and how ----------
export function songPage(app, id, { page, back, go }) {
  const song = songById(id);
  if (!song) return go("songs");
  const s = { ...DEFAULTS, ...(app.settings["song-setup"] ?? {}), id, from: 0, to: song.bars.length - 1 };
  const remember = () => app.save("song-setup", { hands: s.hands, level: s.level, mode: s.mode, speed: s.speed, hints: s.hints, other: s.other });
  const group = (key, title, list) => h("fieldset", {}, h("legend", {}, title), h("div", { class: list.length > 3 ? "options four" : "options" },
    list.map(([value, text, note]) => h("label", {}, h("input", { type: "radio", name: key, value, checked: String(s[key]) === String(value), onchange: () => { s[key] = typeof s[key] === "number" ? +value : value; remember(); update(); } }),
      h("span", {}, text, note ? h("small", {}, note) : null)))));
  const check = (key, text) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: s[key], onchange: (e) => { s[key] = e.target.checked; remember(); update(); } }), h("span", {}, text));
  const pick = (key) => h("select", { onchange: (e) => { s[key] = +e.target.value; if (s.from > s.to) { if (key === "from") s.to = s.from; else s.from = s.to; } update(); } },
    song.bars.map((b, k) => h("option", { value: k, selected: s[key] === k }, barName(song, k))));

  const hands = group("hands", "Hands", [["R", "Right"], ["L", "Left"], ["B", "Both"]]);
  const level = group("level", "Left hand", LEFT_LEVELS.map((l, i) => [i + 1, l.title]));
  const how = h("p", { class: "soft small" });
  const mode = group("mode", "How", [["wait", "At my pace"], ["tempo", "In tempo"], ["listen", "Listen"]]);
  const speed = group("speed", "Speed", SPEEDS.map((sp) => [sp, sp + "%", Math.round((song.bpm * sp) / 100) + " a minute"]));
  const from = pick("from"), to = pick("to");
  const bars = h("fieldset", {}, h("legend", {}, "Bars"), h("div", { class: "range" }, from, h("span", {}, "to"), to));
  const hints = check("hints", "Mark the keys to press"), other = check("other", "The app plays the other hand");
  const preview = h("div", { class: "song-preview" });

  function update() {
    level.hidden = s.hands === "R" && (s.mode === "wait" || !s.other);
    how.textContent = LEFT_LEVELS[s.level - 1].how;
    level.append(how);
    speed.hidden = s.mode === "wait";
    hints.hidden = s.mode !== "wait";
    other.hidden = s.mode === "wait" || s.hands === "B";
    from.value = s.from; to.value = s.to;
    draw();
  }
  function draw() {
    const width = preview.clientWidth;
    if (!width) return;
    const left = leftHand(song, s.level), staves = s.hands === "R" ? [{ clef: "T", events: song.right }] : [{ clef: "T", events: song.right, faint: s.hands === "L" }, { clef: "B", events: left }];
    const shown = drawSong(song, staves, { width, label: `${song.title}, ${HANDS[s.hands]}` });
    shown.bars.forEach((b, k) => b.box.classList.toggle("chosen", (s.from > 0 || s.to < song.bars.length - 1) && k >= s.from && k <= s.to));
    fill(preview, shown.svg);
  }

  page(back(song.title),
    h("p", { class: "soft" }, `${song.origin} · ${facts(song)} · page ${song.page} of the songbook`),
    bestOf(app.model, song) ? h("p", {}, "Best so far: " + bestOf(app.model, song).replace(/^Best in tempo: /, "in tempo, ") + ".") : null,
    hands, level, mode, speed, bars, hints, other,
    h("button", { type: "button", class: "main big", onclick: () => go("play/" + encode(s)) }, "Start"),
    preview);
  update();
  const watch = new ResizeObserver(() => draw());
  watch.observe(preview);
  return { close: () => watch.disconnect() };
}

// ---------- Playing ----------
/**
 * The click and the notes on the sound clock. One bar is counted first; before an upbeat, the rest of its bar too.
 * onTime gets the place in the song in ticks, onEnd when tick 0 sounded, in the time of key presses.
 */
function clock(song, from, to, bpm, { tones, onBeat, onTime, onEnd, onBreak }) {
  const tick = 60 / bpm / 12, first = song.bars[from], last = song.bars[to], full = first.meter * 12;
  const t0 = first.start, end = last.start + last.length, lead = first.pickup ? 2 * full - first.length : full, down = lead + (first.pickup ? first.length : 0);
  const audible = sound.running(), zero = sound.now() + 0.25, heard = sound.outputDelay() / 1000 / tick;
  const at = (t) => zero + (lead + t - t0) * tick;
  for (let c = 0; c < lead; c += 12) sound.click(zero + c * tick, mod(c - down, full) === 0 ? 2 : 0);
  for (let k = from; k <= to; k++) {
    const b = song.bars[k];
    for (let x = 0; x < b.length; x += 12) sound.click(at(b.start + x), x === 0 && !b.pickup ? 2 : 0);
  }
  for (const s of tones) if (s.t >= t0 && s.t < end) sound.tone(s.midi, at(s.t), Math.min(s.d, end - s.t) * tick * 0.95, s.hand === "L" ? 0.5 : 0.75);
  let toTaps = Infinity, lastBeat = -1;
  const stop = () => { clearInterval(timer); sound.stopScheduled(); };
  const timer = setInterval(() => {
    if (document.hidden || sound.running() !== audible) { stop(); return onBreak(); }
    toTaps = Math.min(toTaps, sound.toTapTime());
    const c = (sound.now() - zero) / tick - heard, t = c - lead + t0, beat = Math.floor(c / 12);
    if (c >= 0 && beat !== lastBeat && t < end) {
      lastBeat = beat;
      if (c < lead) onBeat(Math.floor(mod(c - down, full) / 12) + 1, true);
      else { const b = song.bars.findLast((b) => b.start <= t); onBeat(Math.floor((t - b.start + (b.pickup ? b.meter * 12 - b.length : 0)) / 12) + 1, false); }
    }
    onTime(t);
    if (t >= end + 3) { stop(); onEnd({ start: toTaps + (zero + (lead - t0) * tick) * 1000, tickMs: tick * 1000 }); }
  }, 15);
  return { stop };
}

/** The screen for one go at a song. leave: back to the song's page; again(setup): another go. */
export function runSong(app, root, setup, { leave, again }) {
  const { song, hands, level, mode, from, to } = setup;
  const left = leftHand(song, level);
  const mine = [...(hands !== "L" ? song.right : []), ...(hands !== "R" ? left : [])];
  const other = hands === "B" ? [] : hands === "R" ? left : song.right;
  const staves = hands === "R" ? [{ clef: "T", events: song.right }] : [{ clef: "T", events: song.right, faint: hands === "L" }, { clef: "B", events: left }];
  const list = moments(mine, from, to), total = list.reduce((n, m) => n + m.notes.length, 0);
  const bpm = Math.round((song.bpm * setup.speed) / 100), t0 = song.bars[from].start, tEnd = song.bars[to].start + song.bars[to].length;
  let phase = "", shown = null, row = -1, nowBar = -1, k = 0, pressed = new Set(), misses = 0, firstRight = 0, started = 0;
  let presses = [], player = null, songT = -Infinity, tickMs = 1, used = 0, lastTouch = performance.now();
  const states = new Map();                            // event → class of each of its notes

  const stage = new Stage(app, root, { tune: true, onQuit: leave, onPress: press });
  stage.title.textContent = song.title;
  stage.staff.classList.add("song-card");
  root.querySelector(".stage").classList.add("song-stage");
  stage.skip.hidden = true;
  const box = h("div", { class: "pad", hidden: true }), beat = h("b", { class: "beat", "aria-hidden": "true" }), words = h("span");
  stage.keys.after(box);
  const notes = [...song.right, ...left].flatMap((e) => e.notes.map((n) => n.midi)), mineNotes = list.flatMap((m) => m.notes.map((n) => n.midi));
  const span = mineNotes.length ? mineNotes : notes;
  stage.board.setRange(Math.min(...span), Math.max(...span));
  sound.prepare(Math.min(...notes), Math.max(...notes));

  const watch = new ResizeObserver(() => {
    const size = stage.staff.clientWidth + "x" + stage.staff.clientHeight;
    if (size !== watch.size) { watch.size = size; draw(); }
  });
  watch.observe(stage.staff);
  const typed = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || stage.keys.hidden) return;
    if (e.code === "Space" && phase === "ready") { e.preventDefault(); return startTempo(); }
    const m = stage.board.keyFor(e.code);
    if (m === null) return;
    e.preventDefault();
    stage.board.flash(m);
    stage.press(m, e.timeStamp, "screen");
  };
  document.addEventListener("keydown", typed);
  // Practice time, without the minutes when nobody plays
  let tick = performance.now();
  const timeClock = setInterval(() => {
    const now = performance.now(), step = Math.min(1000, now - tick);
    tick = now;
    if (!document.hidden && ["wait", "play", "listen"].includes(phase) && now - lastTouch < IDLE) used += step;
  }, 250);
  stage.stops.push(() => {
    watch.disconnect(); player?.stop(); clearInterval(timeClock); document.removeEventListener("keydown", typed);
    if (used >= 15000) app.log({ k: "s", sec: Math.round(used / 1000), n: 0 });
  });

  function draw() {
    const width = stage.staff.clientWidth - 12;
    if (width <= 0) return;
    const height = stage.staff.clientHeight - 12;
    shown = drawSong(song, staves, { width, height, label: `${song.title}, ${HANDS[hands]}` });
    // A whole row must fit in the height there is, or the notes being played could be out of sight
    const tall = Math.max(...shown.rows.map((r) => r.bottom - r.top));
    if (height > 0 && tall * Math.min(1.7, width / shown.width) > height) shown.svg.style.maxWidth = Math.round(Math.max(height / tall, 0.5) * shown.width) + "px";
    fill(stage.staff, shown.svg);
    row = -1; nowBar = -1;
    for (const [e, list] of states) list.forEach((cls, i) => { if (cls) shown.marks.get(e)?.heads[i]?.classList.add(cls); });
    if (phase === "wait" && list[k]) showBar(list[k].notes[0].event.bar);
    else if (phase !== "play" && phase !== "listen") showBar(from);
  }
  function setState(note, cls) {
    for (const e of [note.event, ...(note.also ?? [])]) {
      const i = e.notes.findIndex((n) => n.midi === note.midi);
      if (!states.has(e)) states.set(e, e.notes.map(() => ""));
      const was = states.get(e)[i], head = shown?.marks.get(e)?.heads[i];
      if (was) head?.classList.remove(was);
      states.get(e)[i] = cls;
      if (cls) head?.classList.add(cls);
    }
  }
  function clearStates() {
    for (const [e, list] of states) list.forEach((cls, i) => { if (cls) shown?.marks.get(e)?.heads[i]?.classList.remove(cls); });
    states.clear();
  }
  /** The bar being played has a tint, and its row is scrolled to the top. */
  function showBar(bar) {
    if (!shown || bar === nowBar) return;
    shown.bars.forEach((b, i) => b.box.classList.toggle("now", i === bar));
    nowBar = bar;
    const r = shown.bars[bar].row;
    if (r === row) return;
    row = r;
    const scale = shown.svg.clientWidth / shown.width, place = shown.rows[r];
    stage.staff.scrollTo({ top: Math.max(0, (place.y + place.top) * scale - 2), behavior: "smooth" });
  }
  function choices(list) {
    stage.keys.hidden = true; box.hidden = false;
    stage.choose(box, list);
  }
  function keysBack() { stage.keys.hidden = false; box.hidden = true; }

  function press(m, t, source) {
    lastTouch = performance.now();
    if (phase === "wait") pressWait(m);
    else if (phase === "ready") startTempo();
    else if (phase === "play") { presses.push({ t, midi: m, source }); live(m); }
  }

  // ---------- At my pace ----------
  function startWait() {
    phase = "wait"; k = 0; firstRight = 0; started = performance.now();
    clearStates(); keysBack();
    stage.say(setup.hints ? "Play the marked keys. The song waits for you." : "Play the notes as they come. The song waits for you.");
    showMoment();
  }
  function showMoment() {
    pressed = new Set(); misses = 0;
    stage.board.clear();
    const m = list[k];
    for (const n of m.notes) setState(n, "now");
    showBar(m.notes[0].event.bar);
    if (setup.hints) for (const n of m.notes) stage.board.mark(n.midi, "target");
    stage.bar.style.width = (k / list.length) * 100 + "%";
  }
  function pressWait(midi) {
    const m = list[k];
    if (!m.notes.some((n) => n.midi === midi)) {
      misses++;
      stage.board.mark(midi, "wrong");
      stage.after(500, () => { if (stage.board.marks.get(midi) === "wrong") stage.board.unmark(midi); });
      stage.say(`That was ${midiName(midi)}.` + (misses >= 2 ? " The marked key is the right one." : ""), "bad");
      if (misses >= 2) for (const n of m.notes) if (!pressed.has(n.midi)) stage.board.mark(n.midi, "target");
      return;
    }
    pressed.add(midi);
    stage.board.mark(midi, "right");
    if (!m.notes.every((n) => pressed.has(n.midi))) return;
    for (const n of m.notes) setState(n, misses ? "near" : "right");
    if (!misses) firstRight += m.notes.length;
    if (misses) stage.say("");
    k++;
    if (k < list.length) return showMoment();
    phase = "done";
    stage.board.clear();
    stage.bar.style.width = "100%";
    const ms = Math.round(performance.now() - started);
    app.log({ k: "m", s: song.id, h: hands, l: hands === "R" ? 0 : level, w: "w", sp: 0, n: total, r: firstRight, a: from, b: to, ms });
    stage.say(firstRight === total ? `All ${total} notes right the first time.` : `${firstRight} of ${total} notes right the first time.`, firstRight === total ? "good" : "");
    choices([["Again", () => again(setup), true], ["In tempo", () => again({ ...setup, mode: "tempo" })], ["Back", leave]]);
  }

  // ---------- In tempo ----------
  function readyTempo(note = "") {
    phase = "ready"; presses = [];
    player = null;
    clearStates(); keysBack();
    shown?.cursorAt(null);
    stage.board.clear();
    stage.bar.style.width = "0";
    showBar(from);
    stage.say(note + "Press any key to start. The click counts one bar first.");
  }
  async function startTempo() {
    phase = "busy";
    await sound.unlock();
    if (stage.closed) return;
    phase = "play"; presses = []; songT = -Infinity;
    beat.textContent = ""; words.textContent = "Get ready";
    fill(stage.message, beat, words);
    player = clock(song, from, to, bpm, {
      tones: setup.other ? sounds(other) : [],
      onBeat: (n, counting) => { beat.textContent = n; if (!counting && words.textContent !== "Keep going") words.textContent = "Keep going"; },
      onTime: follow,
      onEnd: finishTempo,
      onBreak: () => readyTempo("That was interrupted. "),
    });
    tickMs = 60000 / bpm / 12;
  }
  function follow(t) {
    songT = t;
    lastTouch = performance.now();
    if (t < t0 || !shown) return;
    showBar(Math.min(to, song.bars.findLastIndex((b) => b.start <= t)));
    shown.cursorAt(Math.min(t, tEnd - 0.01));
    stage.bar.style.width = Math.min(100, ((t - t0) / (tEnd - t0)) * 100) + "%";
  }
  /** A quick sign while playing: the note turns green if it was the right key about now. The full verdict comes at the end. */
  function live(midi) {
    const near = 250 / tickMs;
    for (const m of list) {
      if (Math.abs(m.t - songT) > near) continue;
      const n = m.notes.find((x) => x.midi === midi && !states.get(x.event)?.[x.event.notes.findIndex((y) => y.midi === midi)]);
      if (n) return setState(n, "right");
    }
    stage.board.mark(midi, "wrong");
    stage.after(300, () => { if (stage.board.marks.get(midi) === "wrong") stage.board.unmark(midi); });
  }
  function finishTempo(timing) {
    phase = "done";
    shown?.cursorAt(null);
    const source = presses.filter((p) => p.source === "keys").length >= presses.length / 2 ? "keys" : "screen";
    const delay = app.settings[delayKey(source)];
    const result = judgeSong(list, presses, timing.start + (delay ?? sound.outputDelay()), timing.tickMs, { measured: typeof delay === "number" });
    clearStates();
    for (const x of result.notes) setState(x.note, x.state === "right" ? "right" : x.state === "early" || x.state === "late" ? "near" : "wrong");
    const near = result.notes.filter((x) => x.state === "early" || x.state === "late").length, missed = result.notes.filter((x) => x.state === "missed").length;
    const wrong = result.notes.filter((x) => x.state === "wrong").length, share = result.right / total;
    if (presses.length) app.log({ k: "m", s: song.id, h: hands, l: hands === "R" ? 0 : level, w: "t", sp: setup.speed, n: total, r: result.right, a: from, b: to, ms: null });
    const parts = [near && `${near} early or late`, wrong && plural(wrong, "wrong key"), missed && `${missed} not played`].filter(Boolean);
    stage.say(`${result.right} of ${total} notes right` + (parts.length ? ": " + parts.join(", ") + "." : "."), share >= 0.9 ? "good" : "");
    const speedTo = (sp) => () => again({ ...setup, speed: sp }), i = SPEEDS.indexOf(setup.speed);
    const change = share >= 0.9 && i < SPEEDS.length - 1 ? ["Faster", speedTo(SPEEDS[i + 1])] : share < 0.7 && i > 0 ? ["Slower", speedTo(SPEEDS[i - 1])] : ["At my pace", () => again({ ...setup, mode: "wait" })];
    choices([["Again", () => readyTempo(), true], change, ["Back", leave]]);
  }

  // ---------- Listening ----------
  async function listen() {
    phase = "busy";
    await sound.unlock();
    if (stage.closed) return;
    phase = "listen";
    stage.say("Listen and follow the notes.");
    stage.keys.hidden = false;
    player = clock(song, from, to, bpm, {
      tones: sounds([...mine, ...(setup.other ? other : [])]),
      onBeat: () => {}, onTime: follow,
      onEnd: () => { phase = "done"; shown?.cursorAt(null); stage.say(""); choices([["Again", () => again(setup), true], ["Play it", () => again({ ...setup, mode: "wait" })], ["Back", leave]]); },
      onBreak: () => { phase = "done"; stage.say("That was interrupted."); choices([["Again", () => again(setup), true], ["Back", leave]]); },
    });
  }

  draw();
  if (!list.length) { stage.say("There are no notes for this hand in these bars."); choices([["Back", leave, true]]); }
  else if (mode === "wait") startWait();
  else if (mode === "tempo") readyTempo();
  else listen();
  return stage;
}
