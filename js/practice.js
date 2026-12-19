// The practice screens: rounds of notes and distances, and the starting check.
import { h, fill } from "./dom.js";
import { ITEMS, LEVELS, NOTES, noteName, midiName, fromMidi, toMidi, itemName } from "./notes.js";
import { drawStaff, staffRange } from "./staff.js";
import { Stage } from "./stage.js";
import { runRhythm } from "./tap.js";
import { runPhrases } from "./play.js";
import { runFlash } from "./flash.js";
import { runTheory } from "./theory.js";
import { Picker } from "./model.js";
import * as sound from "./sound.js";

const NEW_PER_ROUND = { note: 4, next: 2 };
const PRACTICE_BETWEEN_NEW = 6;  // answers between two new things, so they never arrive together

const ROUND = {
  note: { title: "Notes", how: "A note appears on the staff. Press that exact key, in the right octave. If you don't know it, choose Show me." },
  next: { title: "Distances", how: "You get five notes. The first key is shown. Play the rest by looking at how far each note moves from the one before." },
};

const rangeOf = (notes) => {
  const keys = notes.map((n) => toMidi(n.step, n.acc ?? 0));
  return [Math.min(...keys), Math.max(...keys)];
};

// ---------- A practice session ----------
/**
 * plan: [{ exercise: "note" | "next" | "rhythm" | "phrase" | "flash" | "chord" | "key" | "ear", seconds, clef?: "T" | "B" }], played one after the other.
 * Calls done(summary) at the end. Returns a function that closes the screen.
 */
export function runSession(app, root, plan, done) {
  const summary = { answers: [], added: [], seconds: 0, rhythm: { lines: 0, notes: 0, right: 0, results: [] },
    phrase: { lines: 0, notes: 0, keys: 0, right: 0, levels: [], last: null },
    groups: { count: 0, right: 0, best: null } };
  let index = -1, current = null, ended = false;
  const close = () => {                          // also runs when you leave with the back button
    if (ended) return;
    ended = true;
    current?.close();
    const n = summary.answers.length + summary.rhythm.results.length + summary.phrase.lines + summary.groups.count;
    if (n) app.log({ k: "s", sec: Math.round(summary.seconds), n });
  };
  const finish = () => { if (!ended) { close(); done(summary); } };
  const next = () => {
    if (ended) return;
    current?.close();
    const round = plan[++index];
    if (!round) return finish();
    current = ({ rhythm: runRhythm, phrase: runPhrases, flash: runFlash, chord: runTheory, key: runTheory, ear: runTheory }[round.exercise] ?? runKeys)(app, root, round, summary, { next, quit: finish });
  };
  next();
  return { close };
}

/** A round of notes or distances, answered on the keys. */
function runKeys(app, root, round, summary, { next, quit }) {
  const { model } = app, info = ROUND[round.exercise];
  let card = null, phase = "", added = 0, sinceNew = PRACTICE_BETWEEN_NEW - 3;      // a short warm-up before anything new
  const stage = new Stage(app, root, {
    onPress: (m, t) => press(m, t), onQuit: quit, skipLabel: "Show me", onSkip: () => reveal(null),
  });
  stage.count(round.seconds, summary, () => phase === "intro");

  function begin() {
    stage.title.textContent = info.title;
    const items = model.active(round.exercise).filter((i) => !round.clef || !i.clef || i.clef === round.clef);
    round.picker = new Picker(model, items.length ? items : NOTES.filter((i) => i.clef === round.clef).slice(0, 3));
    setRange();
    if (app.settings["seen-" + round.exercise]) return nextCard();
    phase = "intro";
    stage.skip.hidden = true;
    stage.say("");
    fill(stage.staff, h("div", { class: "explain" }, h("h2", {}, info.title), h("p", {}, info.how),
      h("button", { type: "button", class: "main", onclick: () => { app.save("seen-" + round.exercise, true); stage.lastTouch = performance.now(); nextCard(); } }, "Start")));
  }

  function setRange() {
    const notes = round.exercise === "note" ? round.picker.items
      : ["T", "B"].filter((c) => !round.clef || c === round.clef).flatMap((c) => span(c).map((step) => ({ clef: c, step })));
    round.view = staffRange(notes);
    const [lo, hi] = rangeOf(notes);
    stage.board.setRange(lo, hi);
    sound.prepare(lo, hi);
  }
  /** White keys between the lowest and highest note you know in a clef, at least five. */
  function span(clef) {
    const steps = model.active("note").filter((i) => i.clef === clef).map((i) => i.step);
    let lo = Math.min(...steps), hi = Math.max(...steps);
    if (!steps.length) [lo, hi] = clef === "T" ? [35, 39] : [28, 32];
    while (hi - lo < 4) { if (clef === "T") hi++; else lo--; }
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }

  function nextCard() {
    if (stage.over) return next();
    stage.skip.hidden = true;
    stage.board.clear();
    if (round.exercise === "next") return nextLine();
    if (timeForNew()) return introduce();
    const item = round.picker.next();
    card = { notes: [{ ...item, state: "now" }], at: 0, items: [item] };
    draw();
    stage.say("Press this note");
    phase = "ask";
    stage.ask();
  }

  function timeForNew() {
    return !round.clef && added < NEW_PER_ROUND[round.exercise] && sinceNew >= PRACTICE_BETWEEN_NEW && model.readyForNew(round.exercise);
  }

  function introduce() {
    sinceNew = 0;
    added++;
    const item = model.nextNew("note");
    app.log({ k: "u", i: item.id });
    summary.added.push(item);
    round.picker.addItem(item);
    setRange();
    card = { notes: [{ ...item, state: "now" }], at: 0, items: [item] };
    draw();
    stage.board.mark(item.midi, "target");
    stage.say("New note: " + itemName(item) + ". Press the marked key.");
    phase = "fix";
  }

  // Distances: one line of five notes, the first one given
  function nextLine() {
    if (timeForNew()) {
      sinceNew = 0;
      added++;
      const item = model.nextNew("next");
      app.log({ k: "u", i: item.id });
      summary.added.push(item);
      round.picker.addItem(item);
    }
    const clef = round.clef ?? (card?.clef === "T" ? "B" : "T"), steps = span(clef);
    const known = model.active("note").filter((i) => i.clef === clef && !i.acc && steps.includes(i.step));
    const first = known.length ? known[Math.floor(Math.random() * known.length)].step : steps[0];
    card = { clef, notes: [{ clef, step: first, acc: 0 }], items: [null], at: 0 };
    let at = first;
    while (card.notes.length < 5) {
      const item = round.picker.next((i) => steps.includes(at + i.move));
      if (!item) break;
      at += item.move;
      card.items.push(item);
      card.notes.push({ clef, step: at, acc: 0 });
    }
    card.notes[0].state = "now";
    draw();
    const start = toMidi(first);
    stage.board.mark(start, "target");
    stage.say("Start here: " + noteName(first));
    phase = "given";
  }

  function draw() {
    fill(stage.staff, drawStaff(card.notes, { range: round.view, label: "Grand staff with " + card.notes.length + (card.notes.length > 1 ? " notes" : " note") }));
  }
  const target = () => { const n = card.notes[card.at]; return toMidi(n.step, n.acc ?? 0); };

  function press(m, t) {
    if (phase === "ask") {
      const ok = m === target(), rt = stage.elapsed(t);
      record(ok, rt, m);
      if (ok) right(m); else reveal(m);
    } else if ((phase === "given" || phase === "fix") && m === target()) right(m, true);
  }

  function record(ok, rt, got) {
    const item = card.items[card.at];
    const event = app.log({ k: "a", x: round.exercise, i: item.id, ok, rt: ok ? rt : null, got });
    round.picker.report(item.id, ok, ok ? rt : null);
    summary.answers.push(event);
    sinceNew++;
  }

  function right(m, helped = false) {
    const n = card.notes[card.at];
    stage.board.clear();
    if (round.exercise === "next") {
      n.state = "done";
      if (++card.at < card.notes.length) {
        card.notes[card.at].state = "now";
        draw();
        if (phase === "given") stage.say("Now play the rest");
        else if (!helped) stage.say(noteName(n.step), "good");
        else stage.say("Keep going");
        phase = "ask";
        return stage.ask();
      }
      draw();
      stage.say(noteName(n.step), "good");
      phase = "wait";
      return stage.after(700, nextCard);
    }
    n.state = "right";
    card.notes = [n];
    draw();
    stage.board.mark(m, "right");
    stage.say(noteName(n.step, n.acc), "good");
    phase = "wait";
    stage.after(helped ? 500 : 450, nextCard);
  }

  /** Show the answer and wait until the right key is pressed. got = null when you asked for help. */
  function reveal(got) {
    if (phase !== "ask") return;
    if (got === null) record(false, null, null);
    phase = "fix";
    stage.skip.hidden = true;
    const n = card.notes[card.at], key = target();
    stage.board.clear();
    stage.board.mark(key, "target");
    let text = "This is " + noteName(n.step, n.acc);
    if (round.exercise === "next") text += ", a" + (card.items[card.at].size === 8 ? "n " : " ") + card.items[card.at].label;
    if (got !== null) {
      stage.board.mark(got, "wrong");
      text += ". You pressed " + midiName(got);
      if (round.exercise === "note") {
        const shown = fromMidi(got), view = staffRange([{ clef: n.clef, step: shown.step }]);
        if (view.top >= round.view.top - 12 && view.bottom <= round.view.bottom + 12) {
          card.notes = [n, { clef: n.clef, ...shown, state: "wrong" }];
          draw();
        }
      }
    }
    stage.say(text + ". Press the marked key.", "bad");
    sound.play(key, got === null ? 0 : 0.45);      // hear both, so the ear learns the distance too
  }

  begin();
  return { close: () => stage.close() };
}

// ---------- The starting check ----------
export function runCheck(app, root, done) {
  const ASK = 3, SLOW = 8000;
  let level = 0, queue = [], right = 0, item = null, open = false;
  const results = [];
  const stage = new Stage(app, root, {
    onPress: (m, t) => answer(m, t), onQuit: () => { stage.close(); done(null); },
    skipLabel: "I don't know", onSkip: () => answer(null, performance.now()),
  });
  stage.title.textContent = "Starting check";
  stage.board.setRange(36, 84);
  sound.prepare(36, 84);
  const view = staffRange(NOTES);

  function pickThree(list) {
    const pool = [...list], out = [];
    while (out.length < ASK && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }
  function next() {
    if (!queue.length) {
      if (level > 0 && right < Math.min(2, LEVELS[level - 1].items.length)) return finish(level - 1);
      if (level === LEVELS.length) return finish(level);
      queue = pickThree(LEVELS[level++].items);
      right = 0;
    }
    item = queue.shift();
    fill(stage.staff, drawStaff([{ ...item, state: "now" }], { range: view, label: "Grand staff with one note" }));
    stage.say("Press this note");
    stage.bar.style.width = ((level - 1) / LEVELS.length) * 100 + "%";
    open = true;
    stage.ask();
  }
  function answer(got, t) {
    if (!open) return;
    open = false;
    const ok = got === item.midi, rt = ok ? stage.elapsed(t) : null;
    results.push({ k: "a", x: "check", i: item.id, ok, rt, got });
    if (ok && rt !== null && rt < SLOW) right++;
    stage.say("Thanks");                        // no right or wrong during the check
    stage.after(350, next);
  }
  function finish(passed) {
    stage.close();
    const items = LEVELS.slice(0, passed).flatMap((l) => l.items);
    for (const r of results) app.log(r);
    for (const i of items) if (!app.model.unlocked.has(i.id)) app.log({ k: "u", i: i.id });
    done({ passed, asked: results.length, right: results.filter((r) => r.ok).length });
  }
  next();
  return { close: () => stage.close() };
}

/** A short line of known white-key notes to try on the real keyboard: mostly steps, ending where it began. */
export function lineToTry(model) {
  const clef = Math.random() < 0.5 ? "T" : "B";
  const steps = [...new Set(model.active("note").filter((i) => i.clef === clef && !i.acc).map((i) => i.step))].sort((a, b) => a - b);
  if (steps.length < 3) return null;
  let at = Math.floor(Math.random() * (steps.length - 2));
  const home = at, line = [at];
  while (line.length < 5) {
    const move = [1, 1, -1, 2, -1][Math.floor(Math.random() * 5)];
    const to = at + move;
    if (to < 0 || to >= steps.length) continue;
    line.push(at = to);
  }
  line.push(home);
  return line.map((i) => ({ clef, step: steps[i], acc: 0 }));
}

export const describeItem = (id) => itemName(ITEMS.get(id));
