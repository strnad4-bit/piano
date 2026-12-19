// The round of flashed groups: a few notes appear for a moment, then you play them from memory.
import { h, fill } from "./dom.js";
import { Stage } from "./stage.js";
import { drawStaff, staffRange, el } from "./staff.js";
import { noteName, midiName, toMidi } from "./notes.js";
import { span, makeGroup } from "./groups.js";
import * as sound from "./sound.js";

const LOOK = 700, NEXT = 800;           // ms: the mark before a group, and the pause after a right one
const MAX_SPACE = 14;                   // px between staff lines at most: near printed size, so a group fits in one glance

/** Large screens would draw the group so big that the eyes have to travel. */
function sized(svg) {
  const box = svg.viewBox.baseVal, unit = MAX_SPACE / 10;
  svg.style.maxWidth = box.width * unit + "px";
  svg.style.maxHeight = box.height * unit + "px";
  return svg;
}

export function runFlash(app, root, round, summary, { next, quit }) {
  const { model, settings } = app;
  let phase = "", group = null, svg = null, played = [], shownFor = 0, shownAt = 0, clef = round.clef ?? "B", lastSteps = { T: null, B: null };
  const stage = new Stage(app, root, { onPress: press, onQuit: quit, skipLabel: "Show me", onSkip: () => (phase === "fix" ? nextGroup() : reveal()) });
  stage.title.textContent = "Groups";
  stage.count(round.seconds, summary, () => phase === "card");
  const s = summary.groups;
  // The keys and the part of the staff stay the same for the whole round, so nothing moves between groups
  const clefs = round.clef ? [round.clef] : ["T", "B"], spans = Object.fromEntries(clefs.map((c) => [c, span(c, known(c))]));
  const all = clefs.flatMap((c) => spans[c].map((step) => ({ clef: c, step }))), view = staffRange(all);
  const keys = all.map((n) => toMidi(n.step)), lo = Math.min(...keys), hi = Math.max(...keys);
  stage.board.setRange(lo, hi);
  sound.prepare(lo, hi);

  if (!settings["seen-flash"]) {
    phase = "card";
    stage.skip.hidden = true;
    fill(stage.staff, h("div", { class: "explain" }, h("h2", {}, "Groups"),
      h("p", {}, "A few notes appear for a moment and then disappear. Play them in order, from memory."),
      h("p", {}, "Try to see the whole group at once: where it starts and which way it moves. The time gets shorter when you get them right and longer after a miss, so expect to miss some."),
      h("button", { type: "button", class: "main", onclick: () => { app.save("seen-flash", true); stage.lastTouch = performance.now(); nextGroup(); } }, "Start")));
  } else nextGroup();

  function known(c) { return model.active("note").filter((i) => i.clef === c && !i.acc).map((i) => i.step); }
  /** The largest distance you have learnt, in steps; thirds are always allowed. */
  function big() { return Math.max(2, ...model.active("next").map((i) => i.size - 1)); }

  function nextGroup() {
    if (stage.over) return next();
    if (!round.clef) clef = clef === "T" ? "B" : "T";
    const { size, show } = model.groupState(clef), steps = spans[clef];
    group = makeGroup(size, { clef, steps, big: big(), last: lastSteps[clef] });
    lastSteps[clef] = group.steps;
    group.show = show;
    played = [];
    shownFor = 0;
    stage.skip.textContent = "Show me";
    stage.skip.hidden = true;
    stage.board.clear();
    svg = sized(drawStaff(group.notes, { range: view, label: `A group of ${size} notes, shown briefly` }));
    svg.classList.add("veiled");
    const xs = [...svg.querySelectorAll(".note ellipse")].map((e) => +e.getAttribute("cx")), middle = clef === "T" ? 20 : 120;
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    el("path", { class: "look", d: `M ${x - 7},${middle} h 14 M ${x},${middle - 7} v 14` }, svg);
    fill(stage.staff, svg);
    stage.say(`Watch: ${size} notes`);
    phase = "look";
    stage.after(LOOK, flash);
  }

  /** Shows the notes for group.show ms, counted in screen frames, and measures how long they really were there. */
  function flash() {
    if (phase !== "look" || document.hidden) return;
    phase = "flash";
    const mine = group, pic = svg;
    let first = null, frame = 16.7, before = null;
    const step = (ts) => {
      if (stage.closed || group !== mine || !["flash", "late"].includes(phase)) return;
      if (before !== null) frame = Math.min(50, Math.max(4, ts - before));
      before = ts;
      if (first === null) {
        pic.classList.remove("veiled");
        pic.querySelector(".look")?.remove();
        first = ts;
        shownAt = performance.now();
        stage.say(`Play the ${group.notes.length} notes`);
        stage.skip.hidden = false;
        stage.interrupted = false;
        return requestAnimationFrame(step);
      }
      if (ts - first + frame / 2 < group.show) return requestAnimationFrame(step);
      pic.classList.add("veiled");
      shownFor = Math.round(ts - first);
      if (phase === "flash") phase = "play";
      showCount();
    };
    requestAnimationFrame(step);
  }

  function showCount() {
    if (!["flash", "play"].includes(phase)) return;
    const n = group.notes.length;
    stage.say(`Play the ${n} notes  ` + "●".repeat(played.length) + "○".repeat(n - played.length));
  }

  function press(m, t) {
    if (!["flash", "play"].includes(phase)) return;
    played.push({ midi: m, t });
    showCount();
    if (played.length < group.notes.length) return;
    if (phase === "flash") {                       // all played while still visible: wait for it to go, so the time is known
      phase = "late";
      return waitThenCheck();
    }
    check();
  }
  function waitThenCheck() {
    if (phase === "late" && svg.classList.contains("veiled")) { phase = "play"; return check(); }
    if (phase === "late") requestAnimationFrame(waitThenCheck);
  }

  function check() {
    const want = group.notes.map((n) => toMidi(n.step)), got = played.map((p) => p.midi);
    const right = want.filter((m, i) => m === got[i]).length, ok = right === want.length;
    if (!stage.interrupted && shownFor) {
      app.log({ k: "g", c: clef, n: want.length, ms: shownFor, ok, r: right, rt: Math.max(0, Math.round(played[0].t - shownAt)) });
      s.count++; if (ok) { s.right++; s.best = Math.min(s.best ?? Infinity, shownFor); }
    }
    if (ok) {
      phase = "wait";
      stage.skip.hidden = true;
      group.notes.forEach((n) => { n.state = "right"; });
      redraw();
      stage.say("Right", "good");
      return stage.after(NEXT, nextGroup);
    }
    show(got);
  }

  /** Shows the group with what you played, plays it, and waits for you to go on. */
  function show(got) {
    phase = "fix";
    group.notes.forEach((n, i) => { n.state = toMidi(n.step) === got[i] ? "right" : "now"; });
    redraw();
    stage.board.clear();
    group.notes.forEach((n, i) => { if (toMidi(n.step) !== got[i]) stage.board.mark(toMidi(n.step), "target"); });
    const names = group.notes.map((n) => noteName(n.step)).join(" ");
    stage.say(got.length ? `It was ${names}. You played ${got.map(midiName).join(" ")}.` : `It was ${names}.`, "bad");
    stage.skip.textContent = "Next";
    stage.skip.hidden = false;
    stage.skip.focus({ preventScroll: true });
    group.notes.forEach((n, i) => sound.play(toMidi(n.step), 0.35 + i * 0.4));       // hear how it goes
  }

  function reveal() {
    if (!["flash", "play"].includes(phase)) return;
    const right = group.notes.filter((n, i) => toMidi(n.step) === played[i]?.midi).length;
    if (!stage.interrupted && shownFor) { app.log({ k: "g", c: clef, n: group.notes.length, ms: shownFor, ok: false, r: right, rt: played.length ? Math.max(0, Math.round(played[0].t - shownAt)) : null }); s.count++; }
    show(played.map((p) => p.midi));
  }

  function redraw() {
    svg = sized(drawStaff(group.notes, { range: view, label: `The group: ${group.notes.map((n) => noteName(n.step)).join(" ")}` }));
    fill(stage.staff, svg);
  }

  return { close: () => stage.close() };
}
