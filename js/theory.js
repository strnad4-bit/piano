// Chords, keys and hearing: three short rounds, all answered on the keys in any octave.
//  - Chords: a chord symbol appears; play its notes in any order (a slash chord needs that note lowest).
//  - Keys: a key signature appears; press the home note of the major or minor key it stands for.
//  - Hearing: four chords set up a key, then one note sounds; find it. The keys of the scale are shown.
import { h, fill } from "./dom.js";
import { Stage } from "./stage.js";
import { drawStaff, signatureWidth } from "./staff.js";
import { fromMidi } from "./notes.js";
import { style, pitchName } from "./naming.js";
import { KEYS, voicing, earKeys, degreeName, scaleOf, cadence } from "./harmony.js";
import { Picker } from "./model.js";
import * as sound from "./sound.js";

const NEW_PER_ROUND = 2, BETWEEN_NEW = 5;    // like notes: a few answers between two new things
const MAX_SPACE = 18;                         // px between staff lines at most, for a key signature
const KEY_EVERY = 4;                          // hearing: notes in one key before the key may change

const INFO = {
  chord: { title: "Chords", how: () => [
    "A chord symbol appears, as on a song sheet. Play its notes: any order, any octave.",
    "C is c e g. An m means minor (Am), a 7 adds a fourth note (G7). After a slash comes the lowest note: C/E is c e g with e at the bottom.",
  ] },
  key: { title: "Keys", how: () => [
    "Sharps or flats appear at the start of the staff. Press the home note of the key they stand for, in any octave.",
    `For major keys: with sharps, the home note is one key above the last sharp. With two or more flats, it is the flat before the last one. One flat is ${KEYS[2].label}.`,
  ] },
  ear: { title: "Hearing", how: () => [
    "Four chords set up a key, then one note sounds. Find that note on the keys, in any octave.",
    "The keys of the scale are light and the home note has a dot. Try to sing the note quietly before you look for it.",
  ] },
};

const nameOf = (midi) => { const { step, acc } = fromMidi(midi); return pitchName(step % 7, acc); };

/** Large screens would draw a key signature huge. */
function sized(svg) {
  const box = svg.viewBox.baseVal;
  svg.style.maxWidth = (box.width * MAX_SPACE) / 10 + "px";
  svg.style.maxHeight = (box.height * MAX_SPACE) / 10 + "px";
  return svg;
}

export function runTheory(app, root, round, summary, { next, quit }) {
  const { model, settings } = app, ex = round.exercise, info = INFO[ex];
  let item = null, phase = "", held = [], fixed = new Set(), shown = [], added = 0, sinceNew = BETWEEN_NEW - 2;
  let place = null, inKey = 0, target = null, replayed = false, heard = 0, noteDone = false;
  const stage = new Stage(app, root, { onPress: press, onQuit: quit, skipLabel: "Show me", onSkip: () => reveal(null) });
  stage.title.textContent = info.title;
  stage.count(round.seconds, summary, () => phase === "intro");
  const picker = new Picker(model, model.active(ex));
  if (ex === "chord") { stage.board.setRange(48, 72); sound.prepare(48, 72); }
  if (ex === "key") { stage.board.setWindow(60); sound.prepare(60, 72); }

  if (ex === "ear" && settings.volume === 0) intro(["Hearing needs sound, and the sound is turned off in Settings."], "Go on without it", next);
  else if (!settings["seen-" + ex]) intro(info.how(), "Start", () => { app.save("seen-" + ex, true); nextQuestion(); });
  else nextQuestion();

  function intro(lines, button, action) {
    phase = "intro";
    stage.skip.hidden = true;
    stage.say("");
    fill(stage.staff, h("div", { class: "explain" }, h("h2", {}, info.title), lines.map((line) => h("p", {}, line)),
      h("button", { type: "button", class: "main", onclick: () => { stage.lastTouch = performance.now(); action(); } }, button)));
  }

  function nextQuestion() {
    if (stage.over) return next();
    held = []; fixed = new Set(); shown = []; replayed = false;
    stage.skip.hidden = true;
    if (ex === "ear") chooseKey();
    if (added < NEW_PER_ROUND && sinceNew >= BETWEEN_NEW && model.readyForNew(ex)) return introduce();
    item = picker.next();
    setTarget();
    paint();
    draw();
    if (ex === "ear") { phase = "listen"; stage.say("Listen…"); return listen(); }
    phase = "ask";
    stage.say(ex === "chord" ? "Play this chord" : `Which ${item.minor ? "minor" : "major"} key? Press its home note.`);
    stage.ask();
  }

  /** Something new: shown with its keys marked, and played or explained once. */
  function introduce() {
    sinceNew = 0;
    added++;
    item = model.nextNew(ex);
    app.log({ k: "u", i: item.id });
    summary.added.push(item);
    picker.addItem(item);
    setTarget();
    paint();
    draw(ex === "chord" ? item.spelled : null);
    phase = "fix";
    showTargets();
    if (ex === "chord") {
      const bass = item.bassPc !== null ? `, with ${item.bassName} at the bottom` : "";
      const english = item.english && style === "czech" ? ". On an English song sheet, B means H" : "";
      stage.say(`New chord: ${item.symbol} is ${item.spelled}${bass}${english}. Play the marked keys.`);
      strum(shown, 0.3);
    }
    if (ex === "key") stage.say(`New key: ${item.label}, ${item.signature}${item.minor ? `, like ${item.partner}. Its home note is three keys lower` : ""}. Press the marked key.`);
    if (ex === "ear") { stage.say(`New: the ${item.label}. Listen, then press the marked key.`); listen(); }
  }

  function setTarget() {
    if (ex === "ear") target = place.from + item.offset + (item.degree === 1 && Math.random() < 0.5 ? 12 : 0);
  }
  const targetPc = () => (ex === "key" ? item.tonicPc : target % 12);

  // ---------- Hearing ----------
  function chooseKey() {
    const keys = earKeys(model.active("ear").length);
    if (place && keys.includes(place) && (inKey < KEY_EVERY || keys.length === 1)) { inKey++; return; }
    const others = keys.filter((k) => k !== place);
    place = others[Math.floor(Math.random() * others.length)] ?? keys[0];
    inKey = 1;
    stage.board.setWindow(place.from);
  }

  /** I – IV – V – I in the key, then the note. The question starts when the note can be heard. */
  async function listen() {
    const mine = ++heard;
    noteDone = false;
    if (!sound.running()) await sound.unlock();
    await sound.prepare(place.from - 12, place.from + 12);
    if (stage.closed || mine !== heard) return;
    if (!sound.running()) stage.say("No sound is coming out. Check the volume, then choose Hear again.", "bad");
    sound.stopScheduled();
    const beat = 0.55, start = sound.now() + 0.1, at = start + 4 * beat + 0.35;
    cadence(place.from).forEach((chord, i) => chord.forEach((m) => sound.tone(m, start + i * beat, beat * 0.95, 0.26)));
    sound.tone(target, at, 1.6, 0.8);
    stage.after(Math.max(0, (at - sound.now()) * 1000 + sound.outputDelay()), () => {
      if (mine !== heard) return;
      noteDone = true;
      if (phase !== "listen") return;
      phase = "ask";
      stage.say("Which note was it? Press it.");
      stage.ask();
    });
  }
  function again() {
    if (!["listen", "ask", "fix"].includes(phase)) return;
    if (phase === "ask") replayed = true;           // still counts, but not its time
    listen();
  }

  // ---------- The screen ----------
  /** Clears the keys; for hearing, dims the keys outside the scale and puts a dot on the home note. */
  function paint() {
    stage.board.clear();
    if (ex !== "ear") return;
    const scale = scaleOf(place.key);
    for (let k = place.from; k <= place.from + 12; k++) {
      if (!scale.includes(k % 12)) stage.board.mark(k, "off");
      else if (k % 12 === place.key.tonicPc) stage.board.mark(k, "home");
    }
  }

  function draw(answer = null) {
    if (ex === "chord") {
      fill(stage.staff, h("div", { class: "symbol" }, h("b", {}, item.symbol), item.english ? h("small", {}, "on an English song sheet") : null,
        h("span", { class: "spelled" }, answer ?? "")));
    } else if (ex === "key") {
      fill(stage.staff, sized(drawStaff([], { key: item.fifths, width: 112 + signatureWidth(item.fifths), label: "Key signature: " + item.signature })));
    } else {
      fill(stage.staff, h("div", { class: "symbol" }, h("b", { class: "key-name" }, place.key.label),
        h("span", { class: "spelled" }, answer ?? ""),
        h("button", { type: "button", class: "quiet", onclick: again }, "Hear again")));
    }
  }

  function showTargets() {
    shown = ex === "chord" ? voicing(item) : ex === "key" ? (item.tonicPc ? [60 + item.tonicPc] : [60, 72]) : [target];
    for (const k of shown) stage.board.mark(k, "target");
  }
  function strum(keys, delay) {
    const at = sound.now() + delay;
    keys.forEach((k, i) => sound.tone(k, at + i * 0.03, 1.4, 0.3));
  }

  // ---------- Answers ----------
  function press(m, t, source) {
    const pc = m % 12;
    if (phase === "ask") {
      if (ex === "chord") return chordKey(m, t, source);
      const ok = pc === targetPc();
      record(ok, stage.elapsed(t), m);
      return ok ? right([m]) : reveal(m);
    }
    if (phase !== "fix" || (ex === "ear" && !noteDone)) return;      // hear the example before it can be done
    const want = ex === "chord" ? item.pcs : [targetPc()];
    if (!want.includes(pc) || fixed.has(pc)) return;
    fixed.add(pc);
    for (const k of shown.filter((k) => k % 12 === pc)) stage.board.mark(k, "right");
    if (fixed.size === want.length) { phase = "wait"; stage.after(600, nextQuestion); }
  }

  /** The keys of a chord may come one by one (screen) or nearly together (Yamaha). */
  function chordKey(m, t, source) {
    if (!item.pcs.includes(m % 12)) { record(false, null, m); return reveal(m); }
    if (!held.includes(m)) held.push(m);
    stage.board.mark(m, "chosen");
    const have = new Set(held.map((k) => k % 12));
    if (!item.pcs.every((pc) => have.has(pc))) return;
    const low = Math.min(...held);
    if (item.bassPc !== null && low % 12 !== item.bassPc) { record(false, null, low); return reveal(low, true); }
    record(true, stage.elapsed(t), null);
    right(held, source === "screen");
  }

  function record(ok, rt, got) {
    const event = app.log({ k: "a", x: ex, i: item.id, ok, rt: ok && !replayed ? rt : null, got });
    picker.report(item.id, ok, event.rt);
    summary.answers.push(event);
    sinceNew++;
  }

  function right(keys, together = false) {
    phase = "wait";
    stage.skip.hidden = true;
    for (const k of keys) stage.board.mark(k, "right");
    if (ex === "chord") {
      draw(item.spelled);
      stage.say("Right", "good");
      if (together) strum([...keys].sort((a, b) => a - b), 0.15);      // the Yamaha already sounded them together
    }
    if (ex === "key") stage.say(item.label + (item.marks ? ": " + item.marks : ""), "good");
    if (ex === "ear") { draw(`${degreeName(place.key, item.degree)}, the ${item.label}`); stage.say("Right", "good"); }
    stage.after(ex === "chord" ? 1000 : 750, nextQuestion);
  }

  /** Shows the answer and waits until it is played. got = null when you asked for help; bass = the lowest note was wrong. */
  function reveal(got, bass = false) {
    if (phase !== "ask") return;
    if (got === null) record(false, null, null);
    phase = "fix";
    stage.skip.hidden = true;
    paint();
    showTargets();
    if (got !== null && !bass) stage.board.mark(got, "wrong");
    const pressed = got !== null && !bass ? `. You pressed ${nameOf(got)}` : "";
    if (ex === "chord") {
      draw(item.spelled);
      const low = item.bassPc !== null ? `, with ${item.bassName} at the bottom` : "";
      stage.say(`${item.symbol} is ${item.spelled}${low}${pressed}. Play the marked keys.`, "bad");
      strum(shown, 0.45);
    }
    if (ex === "key") stage.say(`This is ${item.label}, ${item.signature}${item.minor ? `, like ${item.partner}` : ""}${pressed}. Press the marked key.`, "bad");
    if (ex === "ear") {
      draw(`${degreeName(place.key, item.degree)}, the ${item.label}`);
      stage.say(`It was ${degreeName(place.key, item.degree)}, the ${item.label}${pressed}. Press the marked key.`, "bad");
      sound.play(target, got === null ? 0 : 0.45);
    }
  }

  return { close: () => { heard++; if (ex === "ear") sound.stopScheduled(); stage.close(); } };
}
