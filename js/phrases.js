// Short melodies to play in tempo: the levels, making a melody, and judging what was played. No screen code in here.
import { PATTERNS, makeLine, onsets } from "./rhythms.js";
import { NOTES, toMidi, noteName } from "./notes.js";

/**
 * Each level adds one thing. moves: how often each distance comes up (1 = the neighbouring note).
 * rhythms: added once they are known from the Rhythm exercise. needs: the level opens when one of these is known.
 */
export const LEVELS = [
  { title: "Steps", how: "Only neighbouring notes: one up, one down, or the same again.", moves: { 1: 1 }, rhythms: [] },
  { title: "Skips", how: "Some notes now skip one: from a line to the next line, or from a space to the next space.", moves: { 1: 1, 2: 0.7 }, rhythms: ["Rdh"] },
  { title: "Eighths and rests", how: "Shorter notes and silences join in. Keep your eyes a little ahead of your hand.", moves: { 1: 1, 2: 0.5 },
    rhythms: ["Rqr", "Ree", "Reeee", "Rhr"], needs: ["Rqr", "Ree"], opens: "when you know eighth notes or the quarter rest in Rhythm" },
  { title: "Wider jumps", how: "4ths and 5ths. All five notes still lie under one hand, so it doesn't have to move.", moves: { 1: 1, 2: 0.55, 3: 0.4, 4: 0.4 },
    rhythms: [], needs: ["I4u", "I4d", "I5u"], opens: "when you know the 4th in Distances" },
  { title: "Dotted notes and upbeats", how: "Longer and shorter notes side by side, ties, and lines that start before beat 1.", moves: { 1: 1, 2: 0.55, 3: 0.3, 4: 0.3 },
    rhythms: ["Rtie", "Rup", "Rdqe", "Rer", "Reee", "Rqe"], needs: ["Rtie", "Rup", "Rdqe"], opens: "when you know tied or dotted notes in Rhythm" },
  { title: "Beyond five notes", how: "The melody now reaches up to an octave, so your hand has to move.", moves: { 1: 1, 2: 0.6, 3: 0.35, 4: 0.3, 5: 0.15, 7: 0.1 }, rhythms: [] },
];
const BASIC = ["Rq", "Rh", "Rw"];
const HOME = { T: 35, B: 28 };                         // c¹ for the right hand, c for the left

const pick = (list, random, weight = () => 1) => {
  let r = random() * list.reduce((sum, x) => sum + weight(x), 0);
  for (const x of list) { r -= weight(x); if (r < 0) return x; }
  return list.at(-1);
};

/** Lowest notes of the hand positions that can be used: c always, others once most of their notes are known. */
export function positions(clef, known, size) {
  const steps = NOTES.filter((i) => i.clef === clef && !i.acc).map((i) => i.step), top = Math.max(...steps), low = Math.min(...steps), list = [];
  for (let at = low; at + size - 1 <= top; at++) {
    if (![0, 1, 4, 5].includes(at % 7)) continue;      // c, d, g, a: their first five notes need no black keys
    const count = Array.from({ length: size }, (_, i) => known.has(at + i)).filter(Boolean).length;
    if (at === HOME[clef] || count >= size * 0.6) list.push(at);
  }
  return list;
}

function makeRhythm(level, unlocked, random) {
  const added = LEVELS.slice(0, level).flatMap((l) => l.rhythms).filter((id) => unlocked.has(id));
  const active = PATTERNS.filter((p) => BASIC.includes(p.id) || added.includes(p.id));
  const special = active.filter((p) => !BASIC.includes(p.id) && p.id !== "Rdh"), fresh = LEVELS[level - 1].rhythms;
  for (let tries = 0; ; tries++) {
    const must = special.length && random() < 0.75 ? pick(special, random, (p) => (fresh.includes(p.id) ? 2 : 1)) : null;
    const line = makeLine(active, (allowed) => { const l = active.filter(allowed); return l.length ? pick(l, random, (p) => p.common) : null; }, { must, random });
    const count = onsets(line).length;
    if ((count >= 7 && count <= (level < 3 ? 13 : 15)) || tries > 60) return line;
  }
}

/** Walks from note to note: mostly small moves, the main notes on strong beats, home at the end. */
function makeMelody(line, level, size, weight, random) {
  const { moves } = LEVELS[level - 1], notes = onsets(line), full = line.bars[0].pickup ? 1 : 0;
  const shape = (bar) => notes.filter((e) => e.bar === bar).map((e) => e.t - line.bars[bar].start + ":" + e.d).join(" ");
  const echo = shape(full) === shape(full + 2) && random() < 0.65;        // bar 3 answers bar 1 with the same movement
  const options = Object.entries(moves).flatMap(([m, w]) => [[+m, w], [-m, w]]).concat([[0, 0.3]]);
  const chord = (d) => [0, 2, 4, 7].includes(d);
  const list = [pick([0, 2, 4], random, (d) => [3, 0, 1, 0, 1.5][d])];
  for (let i = 1; i < notes.length; i++) {
    const at = list[i - 1], before = i > 1 ? at - list[i - 2] : 0, e = notes[i], last = i === notes.length - 1;
    const strong = (e.t - line.bars[e.bar].start + line.bars[e.bar].offset) % (line.meter === 6 ? 18 : 24) === 0;
    if (last) {
      const ends = size > 5 ? [0, 7] : [0], end = ends.find((d) => d === at || options.some(([m]) => at + m === d));
      if (end === undefined) return null;
      list.push(end);
      continue;
    }
    if (echo && e.bar === full + 2 && notes[i - 1].bar === e.bar) {
      const here = notes.findIndex((x) => x.bar === e.bar), there = notes.findIndex((x) => x.bar === full), k = i - here;
      const to = at + list[there + k] - list[there + k - 1];
      if (to >= 0 && to < size) { list.push(to); continue; }
    }
    const open = options.filter(([m]) => at + m >= 0 && at + m < size);
    const [move] = pick(open, random, ([m, w]) => {
      const to = at + m;
      let x = w * (m ? weight(m) : 1);
      if (Math.abs(before) >= 3) x *= Math.sign(m) === -Math.sign(before) && Math.abs(m) <= 2 ? 1.6 : 0.2;     // turn back after a jump
      if (m === 0 && before === 0 && i > 1) x *= 0.1;
      if (i > 1 && to === list[i - 2]) x *= 0.6;
      if (strong || e.d >= 24) x *= chord(to) ? 1.8 : 0.8;
      if (e.bar === full + 1 && notes[i + 1]?.bar !== e.bar && to === 0) x *= 0.25;      // half-way it should not sound finished
      return x;
    });
    list.push(at + move);
  }
  return list;
}

function goodEnough(list, level, size) {
  const moves = list.slice(1).map((d, i) => Math.abs(d - list[i])), count = (from) => moves.filter((m) => m >= from).length;
  const range = Math.max(...list) - Math.min(...list), kinds = new Set(list).size;
  if (kinds < (size > 5 ? 5 : 4) || range < (size > 5 ? 6 : 3)) return false;
  if (moves.filter((m) => m === 0).length > 3) return false;
  if (level === 2 && (count(2) < 2 || count(2) > 6)) return false;
  if (level >= 4 && (count(3) < 1 || count(3) > 4)) return false;
  return true;
}

/**
 * A melody of four bars for one hand. known: steps of the notes you are learning in this clef.
 * unlocked: ids of everything you are learning. weight(move): more than 1 for distances that need practice.
 * Returns a line as in rhythms.js; its notes also have step and midi.
 */
export function makePhrase(level, { clef, known, unlocked, weight = () => 1, random = Math.random }) {
  const size = level === 6 ? 8 : 5;
  let best = null;
  for (let tries = 0; tries < 400; tries++) {
    const line = tries % 20 === 0 || !best ? makeRhythm(level, unlocked, random) : best.line;
    const list = makeMelody(line, level, size, weight, random);
    if (!list) { best ??= { line, list: null }; continue; }
    best = { line, list };
    if (goodEnough(list, level, size)) break;
  }
  const line = best.line, degrees = best.list ?? onsets(line).map(() => 0), low = pick(positions(clef, known, size), random);
  let n = -1;
  const events = line.events.map((e) => {
    if (e.rest) return e;
    if (!e.tie) n++;
    const step = low + degrees[n];
    return { ...e, step, midi: toMidi(step) };
  });
  return { ...line, events, clef, level, low, size };
}

/** The white key where the on-screen keys begin: c when the melody fits from there, otherwise just below it. */
export function firstKey(phrase) {
  const steps = onsets(phrase).map((e) => e.step), c = phrase.low - (phrase.low % 7);
  if (Math.max(...steps) <= c + 7) return toMidi(c);
  return toMidi(phrase.size > 5 ? phrase.low : phrase.low - 1);
}

// ---------- Judging ----------
const middle = (list) => {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * presses: [{ t, midi }] with t in ms on the same clock as start (the moment the first beat of the line is heard).
 * Finds the pairing of presses and notes, in order, that explains best what happened. A wrong key followed by the
 * right one counts as the right key, late, with one extra.
 * measured: the delay of this device is known, so a steady lean is mostly the player's and less of it is forgiven.
 * Returns { notes: [{ event, state: "right" | "early" | "late" | "wrong" | "missed", off, got }], extra: [{ tick, midi }],
 * keys: how many right keys, right: how many of them in time, lean }
 */
export function judge(phrase, presses, start, tickMs, { measured = false } = {}) {
  const list = onsets(phrase), times = list.map((e) => start + e.t * tickMs), beat = 12 * tickMs;
  const gap = times.map((t, i) => Math.min(i ? t - times[i - 1] : Infinity, i < times.length - 1 ? times[i + 1] - t : Infinity));
  const reach = gap.map((g) => Math.min(650, Math.max(250, g * 0.6)));
  const played = presses.filter((p) => p.t > start - beat * 0.6).sort((a, b) => a.t - b.t);
  const N = list.length, M = played.length;

  const pair = (shift) => {
    const cost = Array.from({ length: N + 1 }, () => new Float64Array(M + 1)), from = Array.from({ length: N + 1 }, () => new Uint8Array(M + 1));
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      if (!i && !j) continue;
      let least = Infinity, way = 0;
      if (i && cost[i - 1][j] + 1 < least) { least = cost[i - 1][j] + 1; way = 1; }                 // note missed
      if (j && cost[i][j - 1] + 1 < least) { least = cost[i][j - 1] + 1; way = 2; }                 // extra key
      if (i && j) {
        const off = Math.abs(played[j - 1].t - shift - times[i - 1]), same = played[j - 1].midi === list[i - 1].midi;
        const c = cost[i - 1][j - 1] + off / reach[i - 1] * 0.8 + (same ? 0 : 0.9);
        if (off <= reach[i - 1] && c < least) { least = c; way = 3; }
      }
      cost[i][j] = least; from[i][j] = way;
    }
    const match = new Array(N).fill(null), extra = [];
    for (let i = N, j = M; i || j;) {
      if (from[i][j] === 3) match[--i] = played[--j];
      else if (from[i][j] === 2) extra.unshift(played[--j]);
      else i--;
    }
    return { match, extra };
  };
  const first = pair(0), offs = first.match.flatMap((p, i) => (p && p.midi === list[i].midi ? [p.t - times[i]] : []));
  const lean = offs.length >= 4 ? middle(offs) : 0, forgive = measured ? 60 : 120, shift = Math.max(-forgive, Math.min(forgive, lean));     // an even lead or lag is forgiven
  const { match, extra } = shift ? pair(shift) : first;
  const notes = list.map((event, i) => {
    const p = match[i];
    if (!p) return { event, state: "missed", off: null, got: null };
    const off = Math.round(p.t - shift - times[i]), allowed = Math.min(160, Math.max(90, gap[i] * 0.25));
    return { event, off, got: p.midi, state: p.midi !== event.midi ? "wrong" : Math.abs(off) <= allowed ? "right" : off < 0 ? "early" : "late" };
  });
  const end = times.at(-1) + beat;
  return {
    notes, lean: Math.round(lean), measured, behind: fellBehind(list, times, played, beat, shift),
    extra: extra.filter((p) => p.t < end).map((p) => ({ tick: (p.t - shift - start) / tickMs, midi: p.midi })),
    keys: notes.filter((n) => ["right", "early", "late"].includes(n.state)).length,
    right: notes.filter((n) => n.state === "right").length,
  };
}

/** Did you stop somewhere and then play the rest correctly, but one or two beats late? Returns { beats, bar } or null. */
function fellBehind(list, times, played, beat, shift) {
  const hit = (i, late) => played.some((p) => p.midi === list[i].midi && Math.abs(p.t - shift - times[i] - late) < beat * 0.3);
  const count = (marks, from, to = marks.length) => marks.slice(from, to).filter(Boolean).length, now = list.map((_, i) => hit(i, 0));
  let best = null;
  for (const beats of [1, 2]) {
    const late = list.map((_, i) => hit(i, beats * beat));
    for (let from = 1; from <= list.length - 4; from++) {
      const rest = list.length - from;
      if (count(late, from) < rest * 0.8 || count(now, from) >= rest * 0.5) continue;
      const fit = count(now, 0, from) + count(late, from);            // in time before, one or two beats late after
      if (!best || fit > best.fit) best = { beats, bar: list[from].bar, fit };
    }
  }
  return best && { beats: best.beats, bar: best.bar };
}

/** Right and in time, as a part of everything that was asked or played. */
export const shareOf = (result) => result.right / (result.notes.length + result.extra.length);

/** One or two short sentences about a line. name(midi) gives the name of a key. */
export function describe(phrase, result, name) {
  const total = result.notes.length, { keys, right, extra } = result;
  const barName = (i) => (phrase.bars[0].pickup ? (i ? "Bar " + i : "Upbeat") : "Bar " + (i + 1));
  const steady = result.measured && Math.abs(result.lean) >= 90 && result.notes.filter((n) => n.state === (result.lean > 0 ? "late" : "early")).length <= 2;
  if (right === total && !extra.length) return { text: steady ? `Every note right, all a little ${result.lean > 0 ? "late" : "early"}. Play together with the click.` : "Every note right and in time.", perfect: !steady };
  if (right === total) return { text: `Every note right, plus ${extra.length} extra ${extra.length === 1 ? "key" : "keys"}.`, perfect: false };
  if (result.behind) {
    return { text: `From ${barName(result.behind.bar).toLowerCase()} on you were ${result.behind.beats === 1 ? "one beat" : "two beats"} behind. When that happens, leave notes out and join in again on the next 1.`, perfect: false };
  }
  const side = ["early", "late"].find((s) => result.notes.filter((n) => n.state === s).length >= total * 0.6);
  if (keys === total && side) return { text: `All the right keys, but most of them ${side}. Play together with the click.`, perfect: false };
  const text = keys === total ? `All the right keys, ${right} of ${total} in time.` : `${keys} of ${total} keys right, ${right} of them in time.`;
  const wrong = result.notes.find((n) => n.state === "wrong");
  if (wrong) return { text: `${text} ${barName(wrong.event.bar)}: ${name(wrong.got)} instead of ${noteName(wrong.event.step)}.`, perfect: false };
  const bars = phrase.bars.map((_, i) => result.notes.filter((n) => n.event.bar === i && n.state !== "right"));
  const worst = bars.reduce((best, b, i) => (b.length > bars[best].length ? i : best), 0);
  const parts = ["missed", "early", "late"].map((s) => [bars[worst].filter((n) => n.state === s).length, s]).filter(([n]) => n).map(([n, s]) => n + " " + s);
  return { text: `${text} ${barName(worst)}: ${parts.join(", ")}.`, perfect: false };
}
