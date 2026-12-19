// The phrase round: read a short melody and play it while the click keeps going.
import { h, fill } from "./dom.js";
import { Stage } from "./stage.js";
import { noteName, midiName } from "./notes.js";
import { onsets } from "./rhythms.js";
import { LEVELS, makePhrase, firstKey, judge, shareOf, describe } from "./phrases.js";
import { drawPhrase, phraseRows } from "./phrase-draw.js";
import { PACES, mouse, delayKey, perform } from "./beat.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

const GOOD_ENOUGH = 0.7, SLOWER = 0.8, SLOWEST = 34;

export function runPhrases(app, root, round, summary, { next, quit }) {
  const { model, settings } = app;
  let phase = "", phrase = null, shown = null, result = null, tickMs = 1, bpm = 0, presses = [], firstTry = true, player = null;
  let clef = round.clef ?? (Math.random() < 0.5 ? "T" : "B"), marked = -1, lit = null, kept = null;
  const stage = new Stage(app, root, { tune: true, onQuit: quit, onPress: press, skipLabel: "Skip", onSkip: () => { if (phase === "listen") { player?.stop(); endListening(); } } });
  const box = h("div", { class: "pad", hidden: true }), beat = h("b", { class: "beat", "aria-hidden": "true" }), words = h("span");
  stage.keys.after(box);
  stage.skip.hidden = true;
  stage.title.textContent = "Phrases";
  stage.count(round.seconds, summary, () => phase === "card");
  const watch = new ResizeObserver(() => { if (phase !== "card" && phrase) draw(); });
  watch.observe(stage.staff);
  const typed = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || stage.keys.hidden) return;
    const m = stage.board.keyFor(e.code);
    if (m === null) return;
    e.preventDefault();
    stage.board.flash(m);
    stage.press(m, e.timeStamp, "screen");
  };
  document.addEventListener("keydown", typed);
  stage.stops.push(() => { watch.disconnect(); player?.stop(); document.removeEventListener("keydown", typed); });

  function showKeys(on) { stage.keys.hidden = !on; box.hidden = on; }
  function card(title, texts, action) {
    phase = "card";
    stage.say("");
    stage.keys.hidden = box.hidden = true;
    fill(stage.staff, h("div", { class: "explain" }, h("h2", {}, title), texts.map((t) => h("p", {}, t)), h("button", { type: "button", class: "main", onclick: action }, "Continue")));
  }

  function nextLine() {
    if (stage.over) return next();
    stage.lastTouch = performance.now();
    const level = model.phraseLevel(), told = settings["seen-phrase"] ?? 0;
    if (!told) {
      return card("Phrases", ["A short melody for one hand. The app counts one bar, then you play along with the click.",
        "Keep going, even after a wrong key. If you get lost, leave notes out and join in again on the next 1. You'll see afterwards how it went."], () => { app.save("seen-phrase", level); nextLine(); });
    }
    if (level > told) {
      summary.phrase.levels.push(level);
      return card("New: " + LEVELS[level - 1].title.toLowerCase(), [LEVELS[level - 1].how], () => { app.save("seen-phrase", level); nextLine(); });
    }
    if (!round.clef) clef = clef === "T" ? "B" : "T";
    const weight = (move) => { const id = "I" + (Math.abs(move) + 1) + (move > 0 ? "u" : "d"); return model.stats(id).count < 3 ? 1 : 1 + model.weakness(id); };
    phrase = makePhrase(level, { clef, weight, unlocked: model.unlocked, known: new Set(model.active("note").filter((i) => i.clef === clef && !i.acc).map((i) => i.step)) });
    bpm = PACES[settings.pace] ?? PACES.medium;
    firstTry = true;
    sound.prepare(firstKey(phrase), firstKey(phrase) + 12);
    ready();
  }

  function draw() {
    const { clientWidth: w, clientHeight: height } = stage.staff;
    shown = drawPhrase(phrase, { perRow: phraseRows(phrase, w - 12, height - 12), result, tick: tickMs, label: `Melody of four bars for the ${phrase.clef === "T" ? "right" : "left"} hand` });
    marked = -1;
    fill(stage.staff, shown.svg);
  }

  const start = () => onsets(phrase)[0];
  function ready(note = "") {
    phase = "ready"; result = null; lit = null;
    showKeys(true);
    stage.board.clear();
    stage.board.setWindow(firstKey(phrase), mouse && midi.status.state !== "connected");
    stage.board.mark(start().midi, "target");
    draw();
    stage.say(`${note || (phrase.clef === "T" ? "Right hand." : "Left hand.")} Look it through, then press ${noteName(start().step)} to start the count.`);
  }

  function press(m, t, source) {
    if (phase === "ready" && m === start().midi) play();
    else if (phase === "play") presses.push({ t, midi: m, source });
  }

  async function play() {
    phase = "busy";
    stage.board.clear();
    stage.say("");
    await sound.unlock();
    if (stage.closed) return;
    phase = "play";
    presses = [];
    beat.textContent = "";
    words.textContent = "Get ready";
    fill(stage.message, beat, words);
    player = perform(phrase, bpm, {
      onBeat: (n, counting) => {
        beat.textContent = n;
        if (!counting && words.textContent !== "Keep going") words.textContent = "Keep going";
      },
      onTime: mark,
      onEnd: finish,
      onBreak: () => ready("That was interrupted."),
    });
  }

  /** The bar you are in has a tint, and bars fade shortly after they are over, so that your eyes move on. */
  function mark(t) {
    const bar = t < 0 ? -1 : phrase.bars.findIndex((b) => t >= b.start && t < b.start + b.length);
    phrase.bars.forEach((b, i) => { if (phase === "play" && t > b.start + b.length + 3) shown.layers[i].classList.add("past"); });
    if (bar === marked) return;
    shown.bars.forEach((r, i) => r.classList.toggle("now", i === bar));
    marked = bar;
  }

  function finish(timing) {
    phase = "wait";
    const source = presses.filter((p) => p.source === "keys").length > presses.length / 2 ? "keys" : "screen";
    tickMs = timing.tickMs;
    const delay = settings[delayKey(source)];
    result = judge(phrase, presses, timing.start + (delay ?? sound.outputDelay()), tickMs, { measured: typeof delay === "number" });
    if (!result.notes.some((n) => n.state !== "missed")) return ready("Nothing came through.");
    if (firstTry) {                                     // only reading it for the first time counts
      firstTry = false;
      const offs = result.notes.filter((n) => n.off !== null && n.state !== "wrong").map((n) => Math.abs(n.off)).sort((a, b) => a - b);
      app.log({ k: "p", l: phrase.level, c: phrase.clef, n: result.notes.length, p: result.keys, r: result.right, e: result.extra.length, ms: offs.length ? offs[offs.length >> 1] : null });
      const s = summary.phrase;
      s.lines++; s.notes += result.notes.length; s.keys += result.keys; s.right += result.right;
      s.last = phrase;
    }
    showResult();
  }

  function showResult() {
    phase = "result"; lit = null;
    draw();
    const { text, perfect } = describe(phrase, result, midiName), weak = shareOf(result) < GOOD_ENOUGH;
    stage.say(text, perfect ? "good" : "");
    const again = (tempo) => () => { bpm = tempo; ready("The same line."); }, slower = Math.max(SLOWEST, Math.round(bpm * SLOWER));
    showKeys(false);
    stage.choose(box, [
      [stage.over ? "Finish phrases" : "Next line", nextLine, !weak],
      weak && slower < bpm ? ["Try again, slower", again(slower), true] : ["Try again", again(bpm), weak],
      ["Hear it", listen, false]]);
  }

  function endListening() {
    stage.skip.hidden = true;
    stage.board.clear();
    [result, kept] = [kept, null];
    showResult();
  }
  function listen() {
    phase = "listen";
    [kept, result] = [result, null];
    stage.skip.hidden = false;
    showKeys(true);
    stage.board.clear();
    draw();
    stage.say("This is how it goes.");
    player = perform(phrase, bpm, { listen: true, onBeat: () => {}, onEnd: endListening, onBreak: endListening,
      onTime: (t) => {
        mark(t);
        const now = phrase.events.find((e) => t >= e.t && t < e.t + e.d) ?? null;
        if (now === lit) return;
        if (lit) shown.marks.get(lit).classList.remove("sounding");
        stage.board.clear();
        if (now && !now.rest) { shown.marks.get(now).classList.add("sounding"); stage.board.mark(now.midi, "target"); }
        lit = now;
      } });
  }

  nextLine();
  return { close: () => stage.close() };
}
