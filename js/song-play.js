// Songs: a song's page, and the song played at your own pace, in tempo, or listened to.
import { h, fill, plural } from "./dom.js";
import { Stage } from "./stage.js";
import { songById, leftHand, LEFT_LEVELS, moments, sounds, windows, judgeSong, keyName } from "./songs.js";
import { fingering } from "./fingers.js";
import { drawSong } from "./song-draw.js";
import { Strip } from "./strip.js";
import { midiName } from "./naming.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

export const SPEEDS = [50, 70, 85, 100];
const DEFAULTS = { hands: "R", level: 1, mode: "wait", speed: 70, hints: true, fingers: true, accompany: false };
const HANDS = { R: "right hand", L: "left hand", B: "both hands" };
const IDLE = 15000;                                  // longer than this and you were probably doing something else
const COUNT = 5;                                     // "in tempo" counts down from this, always at the song's full speed

/** One go at a song in the address: "velvary.B2.t.70.0-12.011" */
export const encode = (s) => `${s.id}.${s.hands}${s.level}.${s.mode[0]}.${s.speed}.${s.from}-${s.to}.${+s.hints}${+s.accompany}${+s.fingers}`;
export function decode(text) {
  const m = text?.match(/^([a-z0-9-]+)\.([RLB])([123])\.([wtl])\.(\d+)\.(\d+)-(\d+)\.([01])([01])([01])?$/), song = m && songById(m[1]);
  if (!song) return null;
  const last = song.bars.length - 1, from = Math.min(+m[6], last), to = Math.min(Math.max(+m[7], from), last);
  return { id: song.id, song, hands: m[2], level: +m[3], mode: { w: "wait", t: "tempo", l: "listen" }[m[4]], speed: SPEEDS.includes(+m[5]) ? +m[5] : 70, from, to, hints: m[8] === "1", accompany: m[9] === "1", fingers: m[10] !== "0" };
}

const barName = (song, k) => (song.bars[k].pickup ? "Upbeat" : "Bar " + (k + (song.pickup ? 0 : 1)));
export const facts = (song) => `${keyName(song)} · ${song.meter.name} · ${plural(song.bars.length, "bar")}`;

/** The best that was done with a song, in a few words, or null. */
export function bestOf(model, song) {
  const mine = model.songs.filter((e) => e.s === song.id), whole = mine.filter((e) => e.a === 0 && e.b === song.bars.length - 1);
  const tempo = whole.filter((e) => e.w === "t");
  const good = tempo.filter((e) => e.r / e.n >= 0.9).sort((a, b) => b.sp - a.sp || (b.h === "B") - (a.h === "B"))[0];
  if (good) return `In tempo at ${good.sp}% speed, ${HANDS[good.h]}`;
  const best = [...tempo].sort((a, b) => b.r / b.n - a.r / a.n)[0];
  if (best) return `Best in tempo: ${Math.round((best.r / best.n) * 100)}% right`;
  if (whole.length) return "Played through at your pace";
  return mine.length ? "Started" : null;
}

/** The staves to draw: a hand that the app plays, or that is only there to follow, is faint. The others can have finger numbers. */
function stavesOf(song, left, hands, together, numbers) {
  const right = { clef: "T", events: song.right, faint: hands === "L" }, low = { clef: "B", events: left, faint: hands === "R" };
  if (numbers) for (const [s, hand] of [[right, "R"], [low, "L"]]) if (!s.faint) s.fingers = fingering(s.events, hand);
  return hands === "R" && !together ? [right] : [right, low];
}

// ---------- A song's page: what to play and how ----------
export function songPage(app, id, { page, back, go }) {
  const song = songById(id);
  if (!song) return go("");
  // Finger numbers came with version 16, together with marked keys: a choice saved before that has neither
  const saved = app.settings["song-setup"], last = { ...DEFAULTS, ...saved, ...(saved && saved.fingers === undefined ? { hints: true } : {}) }, s = { ...last, id, from: 0, to: song.bars.length - 1 };
  if (!song.chords) Object.assign(s, { hands: "R", accompany: false });      // no chords, no left hand: the choice for other songs stays as it was
  const kept = () => (song.chords ? s : last);
  const remember = () => app.save("song-setup", { hands: kept().hands, level: s.level, mode: s.mode, speed: s.speed, hints: s.hints, fingers: s.fingers, accompany: kept().accompany });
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
  const hints = check("hints", "Mark the keys to press"), numbers = check("fingers", "Show which finger plays each note"), accompany = check("accompany", "The app plays the other hand");
  const preview = h("div", { class: "song-preview" });

  const together = () => s.accompany && s.mode !== "wait" && s.hands !== "B";
  function update() {
    level.hidden = s.hands === "R" && !together();
    how.textContent = LEFT_LEVELS[s.level - 1].how;
    level.append(how);
    speed.hidden = s.mode === "wait";
    hints.hidden = s.mode === "listen";                // listening always shows the keys
    accompany.hidden = s.mode === "wait" || s.hands === "B" || !song.chords;
    hands.hidden = !song.chords;
    from.value = s.from; to.value = s.to;
    draw();
  }
  function draw() {
    const width = preview.clientWidth;
    if (!width) return;
    const shown = drawSong(song, stavesOf(song, leftHand(song, s.level), s.hands, together(), s.fingers), { width, label: `${song.title}, ${HANDS[s.hands]}` });
    shown.bars.forEach((b, k) => b.box.classList.toggle("chosen", (s.from > 0 || s.to < song.bars.length - 1) && k >= s.from && k <= s.to));
    fill(preview, shown.svg);
  }

  page(back(song.title),
    h("p", { class: "soft" }, `${song.origin} · ${facts(song)} · page ${song.page} of ${song.book}`),
    bestOf(app.model, song) ? h("p", {}, "Best so far: " + bestOf(app.model, song).replace(/^Best in tempo: /, "in tempo, ") + ".") : null,
    hands, level, mode, speed, bars, hints, numbers, accompany,
    h("button", { type: "button", class: "main big", onclick: () => go("play/" + encode(s)) }, "Start"),
    preview);
  update();
  const watch = new ResizeObserver(() => draw());
  watch.observe(preview);
  return { close: () => watch.disconnect() };
}

// ---------- Playing ----------
/**
 * The click and the notes on the sound clock, after some beats of counting (count). The counting is as fast as the song
 * at full speed (full), so that it doesn't take longer when practising slowly.
 * onCount gets the beats left. onTime and onFrame get the place in the song in ticks (before the first bar while it
 * counts): onTime steadily, onFrame for each picture on the screen. onEnd gets when tick 0 sounded, in the time of key
 * presses. place() tells the place right now.
 */
function clock(song, from, to, bpm, { count, full, tones, onCount, onTime, onFrame, onEnd, onBreak }) {
  const beat = song.bars[from].meter.beat, tick = 60 / bpm / song.meter.beat, t0 = song.bars[from].start, end = song.bars[to].start + song.bars[to].length;
  // An upbeat that is no whole beat starts between two clicks: off is what is left of its beat, and the counting ends that much sooner
  const off = (b) => (b.pickup ? b.length % b.meter.beat : 0), pulse = beat * 60 / full / song.meter.beat, lead = count * pulse - off(song.bars[from]) * pulse / beat;      // in seconds
  const audible = sound.running(), zero = sound.now() + 0.25, heard = sound.outputDelay() / 1000;
  const at = (t) => zero + lead + (t - t0) * tick;
  for (let c = 0; c < count; c++) sound.click(zero + c * pulse, false);
  for (let k = from; k <= to; k++) {
    const b = song.bars[k];
    for (let x = off(b); x < b.length; x += b.meter.beat) sound.click(at(b.start + x), x === 0 && !b.pickup);
  }
  for (const s of tones) if (s.t >= t0 && s.t < end) sound.tone(s.midi, at(s.t), Math.min(s.d, end - s.t) * tick * 0.95, s.hand === "L" ? 0.5 : 0.75);
  // The sound clock moves in small jumps. Its distance to the clock of the screen is steady, so that one is read.
  const seen = [];
  let toTaps = Infinity, counted = -1, frame = 0;
  const look = () => { seen.push(sound.toTapTime()); if (seen.length > 100) seen.shift(); toTaps = Math.min(...seen); };
  const gone = () => (performance.now() - toTaps) / 1000 - zero - heard;                 // seconds since the first click was heard
  const place = () => (gone() - lead) / tick + t0;
  const stop = () => { clearInterval(timer); cancelAnimationFrame(frame); sound.stopScheduled(); };
  const timer = setInterval(() => {
    if (document.hidden || sound.running() !== audible) { stop(); return onBreak(); }
    look();
    const t = place(), c = Math.floor(gone() / pulse);
    if (c !== counted && c >= 0) { counted = c; if (c <= count) onCount(count - c); }
    onTime(t);
    if (t >= end + 3) { stop(); onEnd({ start: toTaps + (zero + lead - t0 * tick) * 1000, tickMs: tick * 1000 }); }
  }, 15);
  look();
  const paint = () => { onFrame(place()); frame = requestAnimationFrame(paint); };
  frame = requestAnimationFrame(paint);
  return { stop, place };
}

/** The screen for one go at a song. leave: back to the song's page; again(setup): a go with other choices. */
export function runSong(app, root, setup, { leave, again }) {
  const { song, hands, level, mode, from, to, hints, fingers } = setup;
  const left = leftHand(song, level), together = setup.accompany && mode !== "wait" && hands !== "B";
  const mine = [...(hands !== "L" ? song.right : []), ...(hands !== "R" ? left : [])], others = together ? (hands === "R" ? left : song.right) : [];
  const staves = stavesOf(song, left, hands, together, fingers);
  const fingerOf = (e, midi) => staves.find((s) => s.fingers?.has(e))?.fingers.get(e)[e.notes.findIndex((n) => n.midi === midi)] ?? null;
  const all = moments(mine, from, to), barOf = (m) => m.notes[0].event.bar, sizeOf = (ms) => ms.reduce((n, m) => n + m.notes.length, 0);
  const heard = sounds(mode === "listen" ? [...mine, ...others] : others).filter((s) => s.t >= song.bars[from].start && s.t < song.bars[to].start + song.bars[to].length);
  const bpm = Math.round((song.bpm * setup.speed) / 100), tickMs = 60000 / bpm / song.meter.beat, tEnd = song.bars[to].start + song.bars[to].length;
  // phase: wait | ready | busy | play | listen | moving (a swipe) | done
  let phase = "", shown = null, player = null, run = 0, used = 0, lastTouch = performance.now(), lastPress = -Infinity, doneAt = 0, main = () => {};
  let k = 0, pressed = new Set(), misses = 0, verdicts = [], started = null;       // at my pace: the moment to play, and how each one went
  let list = all, first = from, presses = [], songT = -Infinity;                   // in tempo: from which bar this go started, and its moments
  const states = new Map();                            // event → class of each of its notes

  const stage = new Stage(root, { onQuit: leave, onPress: press, lit: hints || mode === "listen", bare: Boolean(app.settings["keys-hidden"]), onBare: (on) => { app.save("keys-hidden", on); rebuild(); } });
  const limits = new Map(windows(all, tickMs).map((w, i) => [all[i], w]));          // how early or late each moment may be played
  const strip = new Strip({ onGrab: grab, onDrop: drop });
  stage.title.textContent = song.title;
  const keysShown = [...mine, ...(mode === "listen" ? others : [])].filter((e) => e.bar >= from && e.bar <= to).flatMap((e) => e.notes.map((n) => n.midi));
  if (keysShown.length) stage.board.setRange(Math.min(...keysShown), Math.max(...keysShown));
  // What the app plays has to be there before the click starts; the keys on the screen can follow
  const ready = sound.unlock().then(() => sound.prepare(heard.map((s) => s.midi)));
  ready.then(() => sound.prepare(stage.board.keys.keys()));

  const watch = new ResizeObserver(() => {
    const size = stage.staff.clientWidth + "x" + stage.staff.clientHeight;
    if (size !== watch.size) { watch.size = size; draw(); }
  });
  watch.observe(stage.staff);
  const typed = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space" && phase === "ready") { e.preventDefault(); return startTempo(); }
    if (["ArrowLeft", "ArrowRight"].includes(e.code) && ["wait", "ready", "play", "listen"].includes(phase)) { e.preventDefault(); return step(e.code === "ArrowLeft" ? -1 : 1); }
    const m = stage.board.keyFor(e.code);
    if (m === null) return;
    e.preventDefault();
    stage.board.flash(m);
    stage.press(m, e.timeStamp, "screen");
  };
  document.addEventListener("keydown", typed);
  stage.stops.push(midi.onStatus(() => { if (stage.bare) rebuild(); }));        // a keyboard was plugged in or out: the words change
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

  // ---------- The music on the screen: one moving line while playing, the whole song in rows afterwards ----------
  function draw() {
    const width = stage.staff.clientWidth, height = stage.staff.clientHeight, label = `${song.title}, ${HANDS[hands]}`;
    if (!width) return;
    const rows = phase === "done";
    stage.staff.classList.toggle("rows", rows);
    if (rows) {
      shown = drawSong(song, staves, { width: width - 24, label });
      // On a low screen no larger than that one whole line can be seen
      const most = (height - 12) / Math.max(...shown.rows.map((r) => r.bottom - r.top));
      shown.svg.style.maxWidth = shown.width * Math.max(0.7, Math.min(1.7, most)) + "px";
      fill(stage.staff, shown.svg);
      shown.svg.addEventListener("click", pickBar);
    } else {
      shown = drawSong(song, staves, { line: true, label });
      if (strip.view.parentNode !== stage.staff) fill(stage.staff, strip.view);
      strip.put(shown, width, height, xOf(song.bars[from].start), all.length ? xOf(all.at(-1).t) : 0, { wide: markWidth(), large: stage.bare });
      strip.show(xOf(phase === "wait" ? all[k].t : phase === "play" || phase === "listen" ? Math.max(songT, song.bars[first].start) : song.bars[first].start));
    }
    for (const [e, list] of states) list.forEach((cls, i) => { if (cls) shown.marks.get(e)?.heads[i]?.classList.add(cls); });
  }
  const xOf = (t) => shown.xAt(t).x;
  /** The bar in the music: in tempo as wide as the timing allows, so that a note counts while it is inside. */
  function markWidth() {
    if (mode !== "tempo" || !all.length) return 30;
    const wide = all.map((m) => { const by = limits.get(m).allowed / tickMs; return xOf(m.t + by) - xOf(m.t - by); }).sort((a, b) => a - b);
    return Math.max(34, Math.min(60, wide[Math.floor(wide.length / 2)] + 13));                // 13: a note head
  }
  function setPhase(next) {
    const other = (phase === "done") !== (next === "done");
    phase = next;
    if (other || !shown) draw();
  }
  function setState(note, cls) {
    for (const e of [note.event, ...note.also]) {
      const i = e.notes.findIndex((n) => n.midi === note.midi);
      if (!states.has(e)) states.set(e, e.notes.map(() => ""));
      const was = states.get(e)[i], head = shown?.marks.get(e)?.heads[i];
      if (was) head?.classList.remove(was);
      states.get(e)[i] = cls;
      if (cls) head?.classList.add(cls);
    }
  }
  const stateOf = (note) => states.get(note.event)?.[note.event.notes.findIndex((n) => n.midi === note.midi)] ?? "";
  function clearStates() {
    for (const [e, list] of states) list.forEach((cls, i) => { if (cls) shown?.marks.get(e)?.heads[i]?.classList.remove(cls); });
    states.clear();
  }
  /** What to do when nothing can be played: the keys are hidden and no keyboard is connected. */
  const unplugged = () => (stage.bare && midi.status.state !== "connected" ? "No keyboard is connected. Press Show keys to play on the screen." : null);
  const progress = (part) => { stage.bar.style.width = Math.max(0, Math.min(1, part)) * 100 + "%"; };
  /** Lights exactly these keys (key → finger), and leaves the green and red ones alone. */
  function light(keys) {
    const { marks, fingers } = stage.board;
    for (const [m, cls] of marks) if (cls === "target" && (!keys.has(m) || (fingers.get(m) ?? null) !== keys.get(m))) stage.board.unmark(m);
    for (const [m, finger] of keys) if (!marks.has(m)) stage.board.mark(m, "target", finger);
  }
  const keysOf = (notes) => new Map(notes.map((n) => [n.midi, fingerOf(n.event, n.midi)]));
  function flash(midi, cls, ms) {
    stage.board.mark(midi, cls);
    stage.after(ms, () => { if (stage.board.marks.get(midi) === cls) stage.board.unmark(midi); });
  }

  /** The keys were hidden or shown: the music gets its new size by itself, the words follow here. */
  function rebuild() {
    if (phase === "wait") startWait(k);
    else if (phase === "ready") readyTempo(first);
  }

  // ---------- Going back or forward ----------
  function grab() {
    player?.stop(); player = null; run++;
    if (phase === "wait") for (const n of all[k].notes) setState(n, "");
    if (phase === "play") clearStates();
    phase = "moving";
    stage.board.clear();
    stage.say("Let go where you want to play from.");
  }
  function drop(x) {
    const nearest = (xs) => xs.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(xs[best] - x) ? i : best), 0);
    if (mode === "wait") return startWait(nearest(all.map((m) => xOf(m.t))));
    goTo(from + nearest(song.bars.slice(from, to + 1).map((b) => xOf(b.start))));
  }
  function goTo(bar) {
    if (mode === "wait") startWait(Math.max(0, all.findIndex((m) => barOf(m) >= bar)));
    else if (mode === "tempo") readyTempo(bar);
    else listen(bar);
  }
  /** One bar back or forward, with the arrow keys of a computer. */
  function step(by) {
    const now = phase === "wait" ? barOf(all[k]) : phase === "ready" ? first : Math.max(first, song.bars.findLastIndex((b) => b.start <= songT));
    grab();
    goTo(Math.max(from, Math.min(to, now + by)));
  }

  function press(m, t, source) {
    const now = performance.now(), quiet = now - lastPress;
    lastTouch = lastPress = now;
    if (phase === "wait") pressWait(m);
    else if (phase === "ready") startTempo();
    else if (phase === "play") { presses.push({ t, midi: m, source }); live(m); }
    else if (phase === "done" && now - doneAt > 1000 && quiet > 500) main();        // not the last notes of the song
  }

  // ---------- The end ----------
  /** choices: [[text, action]], the first one also for any key. A tap on a bar offers to start there. */
  function finish(text, kind, choices) {
    doneAt = performance.now();
    stage.board.clear();
    setPhase("done");
    stage.staff.scrollTo({ top: 0 });
    stage.say(text, kind, "Press any key to play again, or tap a bar to start there.");
    offer(choices);
  }
  function offer(choices, wait) { main = choices[0][1]; stage.choose(choices.map(([text, action], i) => [text, action, i === 0]), wait); }
  function pickBar(e) {
    const box = shown.svg.getBoundingClientRect(), scale = shown.width / box.width, x = (e.clientX - box.left) * scale, y = (e.clientY - box.top) * scale;
    const row = shown.rows.findIndex((r) => y < r.y + r.bottom), bar = shown.bars.findIndex((b) => b.row === row && x >= b.left && x <= b.right);
    if (bar < from || bar > to) return;
    shown.bars.forEach((b, i) => b.box.classList.toggle("chosen", i === bar));
    offer([["From " + barName(song, bar).toLowerCase(), () => begin(bar)], ["From the start", () => begin(from)], ["Back", leave]], 0);
  }
  /** After the end: once more, without another question. */
  function begin(bar) {
    stage.showBoard();
    goTo(bar);
    if (mode === "tempo") startTempo();
  }

  // ---------- At my pace ----------
  /** From a moment on; what was played before it stays. */
  function startWait(at = 0) {
    started = at === 0 ? performance.now() : null;
    for (let i = at; i < all.length; i++) for (const n of all[i].notes) setState(n, "");
    verdicts.length = Math.min(verdicts.length, at);
    k = at;
    stage.showBoard();
    setPhase("wait");
    stage.say(hints && !stage.bare ? "Play the marked keys." : "Play the notes as they come.", "", unplugged() ?? "The song waits for you. Swipe the music to go back.");
    showMoment();
  }
  function showMoment() {
    pressed = new Set(); misses = 0;
    stage.board.clear();
    for (const n of all[k].notes) setState(n, "now");
    if (hints) light(keysOf(all[k].notes));
    strip.show(xOf(all[k].t), true);
    progress(k / all.length);
  }
  function pressWait(midi) {
    const m = all[k];
    if (!m.notes.some((n) => n.midi === midi)) {
      const left = m.notes.filter((n) => !pressed.has(n.midi));
      misses++;
      flash(midi, "wrong", 500);
      stage.say(`That was ${midiName(midi)}.` + (misses < 2 ? "" : stage.bare ? ` Play ${left.map((n) => midiName(n.midi)).join(" and ")}.` : " The marked key is the right one."), "bad");
      if (misses >= 2) for (const n of left) stage.board.mark(n.midi, "target", fingerOf(n.event, n.midi));
      return;
    }
    pressed.add(midi);
    stage.board.mark(midi, "right");
    if (!m.notes.every((n) => pressed.has(n.midi))) return;
    verdicts[k] = misses ? "near" : "right";
    for (const n of m.notes) setState(n, verdicts[k]);
    if (misses) stage.say("");
    k++;
    if (k < all.length) return showMoment();
    // Bars that were passed over by a swipe don't count; what follows them does, from the next whole bar
    let s = all.length;
    while (s > 0 && verdicts[s - 1]) s--;
    while (s > 0 && s < all.length && barOf(all[s]) === barOf(all[s - 1])) s++;
    const part = all.slice(s), n = sizeOf(part), right = sizeOf(part.filter((m, i) => verdicts[s + i] === "right"));
    if (n) app.log({ k: "m", s: song.id, h: hands, l: hands === "R" ? 0 : level, w: "w", sp: 0, n, r: right, a: s ? barOf(all[s]) : from, b: to, ms: s === 0 && started !== null ? Math.round(performance.now() - started) : null });
    k = all.length - 1;
    progress(1);
    finish(!n ? "That was the end." : right === n ? `All ${n} notes right the first time.` : `${right} of ${n} notes right the first time.`, n && right === n ? "good" : "",
      [["Again", () => begin(from)], ["In tempo", () => again({ ...setup, mode: "tempo" })], ["Back", leave]]);
  }

  // ---------- In tempo ----------
  function readyTempo(bar = from, note = "") {
    first = bar;
    while (!(list = all.filter((m) => barOf(m) >= first)).length) first--;     // the last bars can be only rests for this hand
    presses = []; songT = -Infinity;
    stage.showBoard();
    setPhase("ready");
    clearStates();
    stage.board.clear();
    if (hints) light(due(-Infinity));
    strip.show(xOf(song.bars[first].start), true);
    progress((song.bars[first].start - song.bars[from].start) / (tEnd - song.bars[from].start));
    stage.say(note + (first > from ? `From ${barName(song, first).toLowerCase()}. ` : "") + "Press any key to start.", "", unplugged() ?? `It counts down from ${COUNT} first. A note counts while it is inside the bar. Swipe the music to go back.`);
  }
  async function startTempo() {
    const id = ++run;
    phase = "busy";
    stage.say("Get ready");
    await ready;
    if (stage.closed || id !== run) return;
    phase = "play"; presses = []; songT = -Infinity;
    const number = h("b", { class: "beat" });
    player = clock(song, first, to, bpm, {
      count: COUNT, full: song.bpm, tones: heard,
      onCount: (n) => { if (n === COUNT) fill(stage.message, number, "Get ready"); number.textContent = n; if (!n) stage.say("Keep going, even after a slip."); },
      onTime: (t) => { songT = t; if (hints) light(due(t)); },
      onFrame: follow,
      onEnd: finishTempo,
      onBreak: () => readyTempo(first, "That was interrupted. "),
    });
  }
  function follow(t) {
    lastTouch = performance.now();
    strip.show(xOf(Math.max(song.bars[first].start, Math.min(t, tEnd - 0.01))));
    progress((t - song.bars[from].start) / (tEnd - song.bars[from].start));
  }
  /** The keys to press about now, with their fingers: from half-way after the notes before. They go dark in between, so that a repeated key can be seen. */
  function due(t) {
    const out = new Map();
    list.forEach((m, i) => {
      const before = i ? m.t - list[i - 1].t : Infinity, after = (list[i + 1]?.t ?? tEnd) - m.t;
      if (t < m.t - Math.min(18, before * 0.5) && !(i === 0 && t < m.t)) return;
      if (t < m.t + after * 0.35) for (const n of m.notes) if (!stateOf(n)) out.set(n.midi, fingerOf(n.event, n.midi));
    });
    return out;
  }
  /** A quick sign while playing: the note turns green inside the bar, yellow just outside it. The full verdict comes at the end. */
  function live(midi) {
    const now = player.place(), off = (m) => Math.abs(m.t - now) * tickMs, open = (n) => n.midi === midi && stateOf(n) !== "right";
    const near = list.filter((m) => off(m) <= limits.get(m).reach && m.notes.some(open)).sort((a, b) => off(a) - off(b))[0];
    if (!near) return flash(midi, "wrong", 300);
    setState(near.notes.find(open), off(near) <= limits.get(near).allowed ? "right" : "near");
    flash(midi, "right", 200);
  }
  function finishTempo(timing) {
    player = null;
    const result = judgeSong(list, presses, timing.start + sound.outputDelay(), timing.tickMs), total = sizeOf(list), count = (state) => result.notes.filter((x) => x.state === state).length;
    clearStates();
    for (const x of result.notes) setState(x.note, x.state === "right" ? "right" : x.state === "early" || x.state === "late" ? "near" : "wrong");
    const near = count("early") + count("late"), wrong = count("wrong"), missed = count("missed"), share = result.right / total;
    if (presses.length) app.log({ k: "m", s: song.id, h: hands, l: hands === "R" ? 0 : level, w: "t", sp: setup.speed, n: total, r: result.right, a: first, b: to, ms: null });
    const parts = [near && `${near} early or late`, wrong && plural(wrong, "wrong key"), missed && `${missed} not played`].filter(Boolean);
    const speedTo = (sp) => () => again({ ...setup, speed: sp }), i = SPEEDS.indexOf(setup.speed);
    const change = share >= 0.9 && i < SPEEDS.length - 1 ? ["Faster", speedTo(SPEEDS[i + 1])] : share < 0.7 && i > 0 ? ["Slower", speedTo(SPEEDS[i - 1])] : ["At my pace", () => again({ ...setup, mode: "wait" })];
    finish(`${result.right} of ${total} notes right` + (parts.length ? ": " + parts.join(", ") + "." : "."), share >= 0.9 ? "good" : "", [["Again", () => begin(from)], change, ["Back", leave]]);
  }

  // ---------- Listening ----------
  async function listen(bar = from) {
    const id = ++run;
    first = bar;
    songT = song.bars[first].start;
    stage.showBoard();
    setPhase("busy");
    strip.show(xOf(songT), true);
    stage.say("Listen and follow the notes.", "", "Swipe the music to go back.");
    await ready;
    if (stage.closed || id !== run) return;
    phase = "listen";
    const end = (text) => finish(text, "", [["Again", () => begin(from)], ["Play it", () => again({ ...setup, mode: "wait" })], ["Back", leave]]);
    player = clock(song, first, to, bpm, {
      count: 2, full: song.bpm, tones: heard, onCount: () => {},
      onTime: (t) => { songT = t; light(new Map(heard.filter((s) => s.t <= t && t < s.t + s.d * 0.85).map((s) => [s.midi, fingerOf(s.event, s.midi)]))); },
      onFrame: follow,
      onEnd: () => end("That was the end."),
      onBreak: () => end("That was interrupted."),
    });
  }

  if (!all.length) { phase = "done"; draw(); stage.say("There are no notes for this hand in these bars."); stage.choose([["Back", leave, true]]); }
  else goTo(from);
  return stage;
}
