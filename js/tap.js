// The rhythm round and the check of the tapping delay.
import { h, fill, cap } from "./dom.js";
import { Stage } from "./stage.js";
import { Picker } from "./model.js";
import { STARTS, patternsUpTo, makeLine, makeExample, makeSample, score, perPattern, measureDelay } from "./rhythms.js";
import { drawRhythm, bestRows } from "./rhythm-draw.js";
import { TEMPOS, mouse, delayKey, perform } from "./beat.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

const NEW_PER_ROUND = 2, GOOD_ENOUGH = 0.75;

/** The large area to tap on, or a few buttons in its place. */
class Pad {
  constructor(stage) {
    this.stage = stage;
    this.number = h("b"); this.note = h("span");
    this.button = h("button", { type: "button", class: "tap-pad" }, this.number, this.note);
    this.button.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); this.tap(e.timeStamp, "screen"); });
    this.button.addEventListener("click", (e) => { if (e.detail === 0 && performance.now() - (this.keyed ?? 0) > 500) this.tap(e.timeStamp, "screen"); });
    this.button.addEventListener("contextmenu", (e) => e.preventDefault());
    const key = (e) => {
      if (e.code !== "Space" || !this.button.isConnected) return;
      e.preventDefault();
      this.keyed = performance.now();
      if (!e.repeat) this.tap(e.timeStamp, "screen");
    };
    document.addEventListener("keydown", key);
    stage.stops.push(() => document.removeEventListener("keydown", key));
  }
  tap(t, source) {
    if (this.stage.closed || !this.button.isConnected || performance.now() < this.from) return;
    this.stage.lastTouch = performance.now();
    this.button.classList.remove("hit");
    void this.button.offsetWidth;                      // restarts the short flash
    this.button.classList.add("hit");
    this.onTap?.(t, source);
  }
  /** quiet: how long taps are ignored at first, because they were meant for what was there before */
  show(number, note, onTap, quiet = this.button.isConnected ? 0 : 350) {
    this.from = performance.now() + quiet;
    this.number.textContent = number; this.note.textContent = note; this.onTap = onTap;
    if (!this.button.isConnected) fill(this.stage.pad, this.button);
  }
  choose(list) {
    this.onTap = null;
    this.stage.choose(this.stage.pad, list);
  }
  clear() { this.onTap = null; fill(this.stage.pad); }
}

const card = (...children) => h("div", { class: "explain" }, ...children);
const cardButton = (text, onclick, main = true) => h("button", { type: "button", class: main ? "main" : "second", onclick }, text);

// ---------- Delay check ----------
/** Sixteen clicks to tap along with. The first four don't count. Method as in dacapo (MIT licence). */
function checkDelay(app, stage, pad, done) {
  const COUNT = 16, PERIOD = 60 / 90;
  let timer = null, left = false;
  stage.stops.push(() => { clearInterval(timer); sound.stopScheduled(); });
  const skip = () => { for (const s of ["screen", "keys"]) if (app.settings[delayKey(s)] === undefined) app.save(delayKey(s), null); left = true; done(); };

  function intro(problem) {
    stage.say("");
    fill(stage.staff, card(h("h2", {}, "Check the tapping delay"),
      problem ? h("p", { class: "problem" }, problem) : null,
      h("p", {}, "You'll hear 16 clicks. Tap along with every one, as exactly as you can. The app then allows for the delay of your device."),
      h("p", {}, "Use the speaker or wired headphones. Bluetooth adds too much delay."),
      cardButton("Skip", skip, false)));
    pad.show("Start", midi.status.state === "connected" ? "Tap here or press any key of your keyboard" : mouse ? "Use the space bar for this" : "Tap here", start, problem ? 1200 : 350);
  }
  async function start() {
    pad.show("", "", null);
    await sound.unlock();
    if (stage.closed || left) return;
    if (!sound.running()) return intro("The sound didn't start. Try once more.");
    const zero = sound.now() + 0.6, taps = [];
    let toTaps = Infinity, last = -1;
    for (let i = 0; i < COUNT; i++) sound.click(zero + i * PERIOD, i % 4 === 0 ? 2 : 0);
    pad.show("", "Tap with every click", (t, source) => taps.push({ t, source }));
    fill(stage.staff, card(h("h2", {}, "Tap with every click")));
    timer = setInterval(() => {
      if (document.hidden || !sound.running()) { clearInterval(timer); sound.stopScheduled(); return intro("That was interrupted. Try once more."); }
      toTaps = Math.min(toTaps, sound.toTapTime());
      const at = (sound.now() - zero - sound.outputDelay() / 1000) / PERIOD, i = Math.floor(at);
      if (i !== last && i >= 0 && i < COUNT) { last = i; pad.number.textContent = (i % 4) + 1; stage.bar.style.width = ((i + 1) / COUNT) * 100 + "%"; }
      if (at < COUNT - 0.2) return;
      clearInterval(timer);
      stage.bar.style.width = "0";
      finish(taps, Array.from({ length: COUNT }, (_, n) => toTaps + (zero + n * PERIOD) * 1000));
    }, 15);
  }
  function finish(taps, clicks) {
    const source = taps.filter((x) => x.source === "keys").length > taps.length / 2 ? "keys" : "screen";
    const found = measureDelay(taps.filter((x) => x.source === source).map((x) => x.t), clicks);
    if (found.problem) return intro(found.problem === "few" ? "Too few taps came through. Tap with every click." : "The taps were too uneven to measure. Try once more, and just follow the click.");
    app.save(delayKey(source), found.delay);
    pad.clear();
    fill(stage.staff, card(h("h2", {}, "Delay measured"),
      h("p", {}, `Your taps arrive ${Math.abs(found.delay)} ms ${found.delay < 0 ? "before" : "after"} the click. The app now allows for that.`),
      found.delay > 220 ? h("p", {}, "That is a lot, so the sound probably goes through Bluetooth. For rhythm, the speaker or wired headphones work better.") : null,
      cardButton("Continue", done)));
  }
  intro();
}

/** The check on its own, opened from Settings. */
export function runDelayCheck(app, root, done) {
  let pad = null;
  const stage = new Stage(app, root, { pad: true, onPress: (m, t, source) => pad.tap(t, source), onQuit: () => { stage.close(); done(); } });
  pad = new Pad(stage);
  stage.skip.hidden = true;
  stage.title.textContent = "Tapping delay";
  checkDelay(app, stage, pad, () => { stage.close(); done(); });
  return { close: () => stage.close() };
}

// ---------- The rhythm round ----------
export function runRhythm(app, root, round, summary, { next, quit }) {
  const { model, settings } = app, bpm = TEMPOS[settings.tempo] ?? TEMPOS.medium;
  let pad = null, phase = "", line = null, shown = null, result = null, tickMs = 1, counts = true;
  let player = null, firstTry = true, linesSinceNew = 0, added = 0, marked = -1, checked = false, afterResult = null;
  const stage = new Stage(app, root, { pad: true, onQuit: quit, onPress: (m, t, source) => (phase === "result" ? afterResult?.() : pad.tap(t, source)) });
  pad = new Pad(stage);
  stage.skip.hidden = true;
  stage.title.textContent = "Rhythm";
  stage.count(round.seconds, summary, () => phase === "card");
  const picker = new Picker(model, model.active("rhythm"));
  const watch = new ResizeObserver(() => { if (phase !== "card" && line) draw(); });
  watch.observe(stage.staff);
  stage.stops.push(() => { watch.disconnect(); player?.stop(); });

  // ---------- First time ----------
  function begin() {
    if (!settings["seen-rhythm"]) return explain();
    if (settings[delayKey(midi.status.state === "connected" ? "keys" : "screen")] === undefined) return measure();
    nextLine();
  }
  function showCard(...children) {
    phase = "card";
    pad.clear();
    stage.say("");
    fill(stage.staff, card(...children));
  }
  function explain() {
    showCard(h("h2", {}, "Rhythm"),
      h("p", {}, "You see four bars. The app counts one bar, then you tap the rhythm along with the click: one tap at the start of each note."),
      h("p", {}, "If you slip, keep going. You'll see afterwards which taps were in time."),
      cardButton("Continue", whereToStart));
  }
  function whereToStart() {
    showCard(h("h2", {}, "Where do you want to start?"),
      ...STARTS.map((s) => {
        const button = cardButton("", () => {
          for (const p of patternsUpTo(s.upTo)) if (!model.unlocked.has(p.id)) app.log({ k: "u", i: p.id });
          picker.items = model.active("rhythm");
          app.save("seen-rhythm", true);
          begin();
        }, false);
        button.classList.add("start-here");
        button.append(h("span", {}, s.title), drawRhythm(makeSample(s.sample), { bare: true, label: "Example" }).svg);
        return button;
      }));
  }
  function measure() {
    phase = "card";
    checked = true;
    checkDelay(app, stage, pad, () => { stage.title.textContent = "Rhythm"; nextLine(); });
  }

  // ---------- One line ----------
  function nextLine(must = null) {
    if (stage.over) return next();
    stage.lastTouch = performance.now();
    if (!must && added < NEW_PER_ROUND && linesSinceNew >= 1 && model.readyForNew("rhythm")) return introduce(model.nextNew("rhythm"));
    line = makeLine(picker.items, (allowed) => picker.next(allowed), { must });
    linesSinceNew++;
    firstTry = true;
    counts = line.figures.some((f) => f.id && !model.solid(f.id));       // the counting disappears once you don't need it
    ready("Look through the line first.");
  }
  function introduce(item) {
    app.log({ k: "u", i: item.id });
    summary.added.push(item);
    picker.addItem(item);
    added++;
    linesSinceNew = 0;
    const example = makeExample(item.id), picture = drawRhythm(example, { counts: true, label: item.label });
    const hear = cardButton("Hear it", async () => {
      await sound.unlock();
      if (stage.closed || phase !== "card") return;
      player?.stop();
      player = perform(example, bpm, { listen: true, onBeat: () => {}, onTime: (t) => follow(example, picture, t), onEnd: () => follow(example, picture, -1), onBreak: () => {} });
    }, false);
    showCard(h("h2", {}, "New: " + item.label), h("div", { class: "example" }, picture.svg), h("p", {}, item.how),
      h("div", { class: "pair" }, hear, cardButton("Continue", () => { player?.stop(); nextLine(item); })));
  }

  function draw() {
    const { clientWidth: w, clientHeight: height } = stage.staff;
    shown = drawRhythm(line, { perRow: bestRows(line, w - 12, height - 12), counts: counts || result !== null, result, tick: tickMs, label: "Four bars of rhythm" });
    marked = -1;
    fill(stage.staff, shown.svg);
  }
  function follow(which, picture, t) {
    which.events.forEach((e) => picture.marks.get(e).classList.toggle("sounding", !e.rest && t >= e.t && t < e.t + e.d));
  }
  function markBar(t) {
    const bar = t < 0 ? -1 : line.bars.findIndex((b) => t >= b.start && t < b.start + b.length);
    if (bar === marked) return;
    shown.bars.forEach((box, i) => box.classList.toggle("now", i === bar));
    marked = bar;
  }

  function ready(text, quiet) {
    phase = "ready"; result = null; afterResult = null;
    draw();
    stage.say(text);
    pad.show("Start", midi.status.state === "connected" ? "Then tap here or on any key" : mouse ? "Then tap the rhythm with the space bar" : "Then tap the rhythm here", start, quiet);
  }
  async function start() {
    phase = "busy";
    const taps = [];
    pad.show("", "", null);
    await sound.unlock();
    if (stage.closed) return;
    stage.say(settings.volume === 0 ? "The sound is off, so follow the numbers." : "Listen to the count.");
    pad.show("", "", (t, source) => taps.push({ t, source }));
    player = perform(line, bpm, {
      onBeat: (n, counting) => {
        pad.number.textContent = n;
        pad.note.textContent = counting ? "Get ready" : "Tap the rhythm";
        pad.button.classList.toggle("counting", counting);
        if (!counting && stage.message.textContent) stage.say("");
      },
      onTime: markBar,
      onEnd: (timing) => { markBar(-1); finish(taps, timing); },
      onBreak: () => ready("That was interrupted. Start the line again.", 1000),
    });
  }

  function finish(taps, timing) {
    phase = "wait";
    pad.button.classList.remove("counting");
    if (!taps.length) return ready("No taps came through. Tap the large area while the line plays.");
    const source = taps.filter((x) => x.source === "keys").length > taps.length / 2 ? "keys" : "screen";
    const delay = settings[delayKey(source)] ?? sound.outputDelay();
    tickMs = timing.tickMs;
    result = score(line, taps.filter((x) => x.source === source).map((x) => x.t), timing.start + delay, tickMs);
    const right = result.notes.filter((n) => n.state === "right").length, share = right / (result.notes.length + result.extra.length);
    const device = result.even && Math.abs(result.lean) > 90, unfair = device && share < 0.9 && !checked;
    if (firstTry && !unfair) {                          // repeating a line is practice; only the first reading counts
      for (const p of perPattern(result.figures)) {
        summary.rhythm.results.push(app.log({ k: "a", x: "rhythm", i: p.id, ok: p.ok, rt: null, got: null, ms: p.ms }));
        picker.report(p.id, p.ok, null);
      }
      summary.rhythm.lines++; summary.rhythm.notes += result.notes.length; summary.rhythm.right += right;
    }
    firstTry = false;
    showResult(share, device);
  }

  function showResult(share, device) {
    phase = "result";
    draw();
    const text = describe(result, line), again = share < GOOD_ENOUGH, suspect = device && share < 0.9;
    if (suspect) text.text = `Your rhythm was even, but about ${Math.round(Math.abs(result.lean) / 10) * 10} ms ${result.lean < 0 ? "early" : "late"} all the way. That usually comes from the device.`;
    const first = !settings["seen-dots"];
    if (first) app.save("seen-dots", true);
    stage.say(text.text + (first ? " The dots under the notes are your taps." : ""), text.perfect ? "good" : "");
    const repeat = () => ready("The same line once more."), onward = () => nextLine();
    const choices = [[stage.over ? "Finish rhythm" : "Next line", onward, !again && !suspect], ["Hear it", () => listen(share, device), false]];
    if (!suspect) choices.splice(1, 0, ["Try again", repeat, again]);
    if (device) choices.push(["Check the delay", measure, suspect]);
    pad.choose(choices);
    afterResult = null;
    stage.after(1500, () => { if (phase === "result" && !suspect) afterResult = again ? repeat : onward; });    // any key of the Yamaha
  }
  function listen(share, device) {
    phase = "listen";
    const kept = result, back = () => { result = kept; showResult(share, device); };
    result = null;
    counts = true;
    draw();
    stage.say("This is how it goes.");
    pad.show("", "", null);
    player = perform(line, bpm, {
      listen: true,
      onBeat: (n, counting) => { pad.number.textContent = n; pad.note.textContent = counting ? "Get ready" : "Listen"; },
      onTime: (t) => { markBar(t); follow(line, shown, t); }, onEnd: back, onBreak: back,
    });
  }

  begin();
  return { close: () => stage.close() };
}

/** One or two short sentences about a line. */
export function describe(result, line) {
  const right = result.notes.filter((n) => n.state === "right").length, total = result.notes.length;
  const lean = Math.abs(result.lean) < 40 ? "" : ` You were a little ${result.lean < 0 ? "early" : "late"} throughout, which is fine.`;
  if (right === total && !result.extra.length) return { text: "All in time." + lean, perfect: !lean };
  const bars = line.bars.map(() => ({ early: 0, late: 0, missed: 0, extra: 0, sum: 0 }));
  for (const n of result.notes) if (n.state !== "right") { bars[n.event.bar][n.state]++; bars[n.event.bar].sum++; }
  for (const t of result.extra) {
    const i = Math.max(0, line.bars.findLastIndex((b) => t >= b.start - 3));
    bars[i].extra++; bars[i].sum++;
  }
  const worst = bars.reduce((best, b, i) => (b.sum > bars[best].sum ? i : best), 0), b = bars[worst];
  const parts = [b.early && `${b.early} early`, b.late && `${b.late} late`, b.missed && `${b.missed} missed`, b.extra && `${b.extra} extra`].filter(Boolean);
  const name = line.bars[0].pickup ? (worst === 0 ? "Upbeat" : "Bar " + worst) : "Bar " + (worst + 1);
  return { text: `${right} of ${total} in time. ${name}: ${parts.join(", ")}.`, perfect: false };
}

/** A small picture of a pattern for lists. */
export const patternPicture = (p) => drawRhythm(makeSample([p.id]), { bare: true, label: cap(p.label) }).svg;
