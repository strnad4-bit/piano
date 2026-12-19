// Rhythm patterns, lines made from them, and scoring of taps. No screen code in here.
//
// Lengths are counted in ticks: a quarter note is 12, an eighth 6, a sixteenth 3. Negative means a rest.

const pattern = (id, label, lengths, how, { meters = [4, 3], at = null, common = 1 } = {}) => ({
  id, label, how, meters, at, common,
  events: lengths.map((d) => ({ d: Math.abs(d), rest: d < 0 })),
  length: lengths.reduce((sum, d) => sum + Math.abs(d), 0),
});
const HALVES = { 4: [0, 24], 3: [0] };            // two-beat patterns start on beat 1 or 3

/** In the order they are learned. `at` lists the allowed starting points in a bar; without it, any beat. */
export const PATTERNS = [
  pattern("Rq", "quarter note", [12], "One beat. Tap on the click.", { common: 3 }),
  pattern("Rh", "half note", [24], "Two beats. Tap once, then let it ring through the next click.", { at: HALVES, common: 1.5 }),
  pattern("Rw", "whole note", [48], "Four beats. Tap on 1 and count to 4.", { meters: [4], at: { 4: [0] }, common: 0.5 }),
  pattern("Rqr", "quarter rest", [-12], "One beat of silence. Count it, but don't tap."),
  pattern("Rdh", "dotted half note", [36], "Three beats. It fills a whole bar of 3/4, where you count 1 2 3.", { meters: [3], at: { 3: [0] }, common: 0.5 }),
  pattern("Ree", "two eighth notes", [6, 6], "Two even taps in one beat. Count 1 + and tap on both.", { common: 1.5 }),
  pattern("Reeee", "four eighth notes", [6, 6, 6, 6], "Four even taps over two beats. Count 1 + 2 + and tap on each.", { at: HALVES }),
  pattern("Rhr", "half rest", [-24], "Two beats of silence. It sits on top of the line.", { meters: [4], at: { 4: [24] }, common: 0.5 }),
  pattern("Rtie", "tied notes", [12, 12], "The curve joins two notes into one longer note. Tap only the first."),
  pattern("Rup", "upbeat", [12], "The line starts just before beat 1. Wait through the count and come in on its last beat."),
  pattern("Rdqe", "dotted quarter and eighth", [18, 6], "A beat and a half, then a short note. Count 1 + 2 + and tap on 1 and on the second +.", { at: HALVES }),
  pattern("Rer", "eighth rest", [-6, 6], "Silence on the beat, then a tap halfway. Count 1 + and tap only on +."),
  pattern("Reee", "three eighths in 6/8", [6, 6, 6], "In 6/8 a bar has six quick counts, in two groups of three. Tap on every count.", { meters: [6], at: { 6: [0, 18] } }),
  pattern("Rqe", "quarter and eighth in 6/8", [12, 6], "Long, short. In a group of three counts, tap on the first and the third.", { meters: [6], at: { 6: [0, 18] } }),
  pattern("Reqe", "syncopation", [6, 12, 6], "Short, long, short. Count 1 + 2 + and tap on 1 and on both +.", { at: HALVES }),
  pattern("Rssss", "four sixteenth notes", [3, 3, 3, 3], "Four even taps in one beat. Count 1 e + a and tap on each."),
  pattern("Ress", "eighth and two sixteenths", [6, 3, 3], "Count 1 e + a. Tap on 1, + and a."),
  pattern("Rsse", "two sixteenths and eighth", [3, 3, 6], "Count 1 e + a. Tap on 1, e and +."),
  pattern("Rdes", "dotted eighth and sixteenth", [9, 3], "Count 1 e + a. Tap on 1 and a."),
];
const BY_ID = new Map(PATTERNS.map((p) => [p.id, p]));
const DOTTED_QUARTER = pattern(null, "dotted quarter note", [18], "", { meters: [6], at: { 6: [0, 18] } });   // fills 6/8 bars
const SPECIAL = ["Rtie", "Rup"];

/** Where a returning player can begin: everything up to and including this pattern. */
export const STARTS = [
  { upTo: "Rw", title: "From the beginning", sample: ["Rq", "Rq", "Rh"] },
  { upTo: "Rhr", title: "I can read eighths and rests", sample: ["Ree", "Rq", "Rqr", "Rq"] },
  { upTo: "Rer", title: "I can read dotted rhythms too", sample: ["Rdqe", "Ree", "Rq"] },
];
export const patternsUpTo = (id) => PATTERNS.slice(0, PATTERNS.findIndex((p) => p.id === id) + 1);

export const barLength = (meter) => (meter === 6 ? 36 : meter * 12);
export const beatLength = (meter) => (meter === 6 ? 6 : 12);

// ---------- Making a line ----------
const pickOne = (list, random, weight = () => 1) => {
  let r = random() * list.reduce((sum, x) => sum + weight(x), 0);
  for (const x of list) { r -= weight(x); if (r < 0) return x; }
  return list.at(-1);
};
const fits = (p, meter, pos, end) => p.meters.includes(meter) && pos + p.length <= end && (p.at ? p.at[meter].includes(pos) : pos % 12 === 0);
const silent = (p) => p.events[0].rest;

/** Fills the free parts of a bar. placed: [{ p, at }] */
function fillBar(placed, meter, from, end, pool, random, first) {
  const filler = meter === 6 ? DOTTED_QUARTER : BY_ID.get("Rq");
  let pos = from;
  while (pos < end) {
    const here = placed.find((x) => x.at === pos);
    if (here) { pos += here.p.length; continue; }
    const limit = Math.min(end, ...placed.filter((x) => x.at > pos).map((x) => x.at));
    const rests = placed.filter((x) => silent(x.p)).length;
    const choices = [...pool, filler].filter((p) => fits(p, meter, pos, limit) && !(silent(p) && (rests > 0 || (first && pos === from))));
    const p = choices.length ? pickOne(choices, random, (c) => c.common) : filler;
    placed.push({ p, at: pos });
    pos += p.length;
  }
  return placed.sort((a, b) => a.at - b.at);
}

/** Meters in which a pattern can be practised with what is unlocked. */
export function metersFor(p, active) {
  return p.meters.filter((m) => m !== 3 || active.some((a) => a.id === "Rdh"));
}

/**
 * Four bars. choose(filter) returns the pattern that needs practice most (the Picker).
 * must: a pattern that has to appear, used when it is new.
 */
export function makeLine(active, choose, { must = null, random = Math.random } = {}) {
  const lead = must ?? choose(() => true);
  const meter = pickOne(metersFor(lead, active), random);
  const len = barLength(meter), here = active.filter((p) => p.meters.includes(meter));
  const repeat = random() < 0.5;                        // bar 3 = bar 1, as in many simple tunes
  const focus = [lead];
  for (let i = repeat ? 1 : 2; i > 0; i--) { const p = choose((x) => here.includes(x)); if (p && !focus.includes(p)) focus.push(p); }
  // Few different patterns per line, so that it sounds like a tune and each one returns
  const others = here.filter((p) => !focus.includes(p)).sort(() => random() - 0.5).slice(0, 1);
  const pool = [...focus, ...others, ...here.filter((p) => p.id === "Rq" && !focus.includes(p) && !others.includes(p))]
    .filter((p) => !SPECIAL.includes(p.id));

  const upbeat = focus.some((p) => p.id === "Rup") ? 12 : 0;
  const bars = [[], [], [], []];
  let tieFrom = -1;
  if (focus.some((p) => p.id === "Rtie")) {
    tieFrom = Math.floor(random() * 2);
    bars[tieFrom].push({ p: { ...BY_ID.get("Rtie"), length: 12, events: [{ d: 12, rest: false }] }, at: len - 12 });
    bars[tieFrom + 1].push({ p: { ...BY_ID.get("Rtie"), length: 12, events: [{ d: 12, rest: false, tie: true }], continues: true }, at: 0 });
  }
  const free = [0, 1, 2].sort(() => random() - 0.5);
  if (must) free.sort((a) => (a === 0 ? -1 : 0));       // something new comes right in bar 1
  for (const p of focus) {
    if (SPECIAL.includes(p.id)) continue;
    for (const bar of free) {
      const spots = [];
      for (let pos = 0; pos < len; pos += 6) {
        if (fits(p, meter, pos, len) && !bars[bar].some((x) => pos < x.at + x.p.length && x.at < pos + p.length) &&
          !(silent(p) && bar === 0 && pos === 0)) spots.push(pos);
      }
      if (!spots.length) continue;
      bars[bar].push({ p, at: pickOne(spots, random) });
      free.push(free.splice(free.indexOf(bar), 1)[0]);
      break;
    }
  }
  // The last bar ends on a long note
  const end = len - upbeat, half = BY_ID.get("Rh"), long = meter === 6 ? DOTTED_QUARTER
    : end === 36 ? BY_ID.get("Rdh") : end === 24 ? half : here.includes(BY_ID.get("Rw")) && random() < 0.5 ? BY_ID.get("Rw") : half;
  bars[3].push({ p: long, at: end - long.length });

  for (let i = 0; i < 4; i++) fillBar(bars[i], meter, 0, i === 3 ? end : len, pool, random, i === 0);
  if (repeat && tieFrom < 0 && !bars[2].some((x) => focus.includes(x.p) && !bars[0].some((y) => y.p === x.p))) bars[2] = bars[0].map((x) => ({ ...x }));
  const parts = bars.map((placed, i) => ({ length: i === 3 ? end : len, offset: 0, placed }));
  if (upbeat) parts.unshift({ length: upbeat, offset: len - upbeat, pickup: true, placed: [{ p: BY_ID.get("Rup"), at: 0 }] });
  return finishLine(meter, parts);
}

/** A short example of one pattern, for introducing it. */
export function makeExample(id) {
  const p = BY_ID.get(id), meter = p.meters[0], len = barLength(meter);
  const fill = (placed, end = len) => fillBar(placed, meter, 0, end, [], () => 0, true);
  if (id === "Rup") return finishLine(4, [{ length: 12, offset: 36, pickup: true, placed: [{ p, at: 0 }] }, { length: 48, offset: 0, placed: fill([]) }]);
  if (id === "Rtie") {
    const part = (tie) => ({ ...p, length: 12, events: [{ d: 12, rest: false, tie }], continues: tie });
    return finishLine(4, [{ length: 48, offset: 0, placed: fill([{ p: part(false), at: 36 }]) }, { length: 48, offset: 0, placed: fill([{ p: part(true), at: 0 }]) }]);
  }
  const at = p.at ? p.at[meter][0] : silent(p) ? 12 : 0;
  return finishLine(meter, [{ length: len, offset: 0, placed: fill([{ p, at }]) }]);
}

/** Patterns in a row without bars, for small pictures. */
export function makeSample(ids) {
  let at = 0;
  const placed = ids.map((id) => { const p = BY_ID.get(id), x = { p, at }; at += p.length; return x; });
  if (ids.length === 1 && ids[0] === "Rtie") placed[0].p = { ...placed[0].p, events: [{ d: 12, rest: false }, { d: 12, rest: false, tie: true }] };
  return finishLine(4, [{ length: at, offset: 0, placed }]);
}

/** Turns placed patterns into one list of notes and rests with their times. */
function finishLine(meter, parts) {
  const events = [], figures = [], bars = [];
  let start = 0;
  for (const part of parts) {
    bars.push({ start, length: part.length, offset: part.offset, pickup: Boolean(part.pickup) });
    for (const { p, at } of part.placed) {
      if (!p.continues) figures.push({ id: p.id, start: start + at, end: start + at });
      let t = start + at;
      for (const e of p.events) {
        events.push({ t, d: e.d, rest: e.rest, tie: Boolean(e.tie), bar: bars.length - 1, figure: figures.length - 1 });
        t += e.d;
      }
      figures.at(-1).end = t;
    }
    start += part.length;
  }
  return { meter, bars, events, figures, length: start, pickup: parts[0].pickup ? parts[0].length : 0 };
}

export const onsets = (line) => line.events.filter((e) => !e.rest && !e.tie);

/** What to say on a tick of a bar: 1, +, 2 ... or 1 e + a for sixteenths. */
export function countName(meter, tick) {
  if (meter === 6) return tick % 6 === 0 ? String(tick / 6 + 1) : "";
  return tick % 12 === 0 ? String(tick / 12 + 1) : { 3: "e", 6: "+", 9: "a" }[tick % 12];
}

// ---------- Scoring ----------
const WIDEST = 120, NARROWEST = 50;                     // how far off still counts as in time (ms)
const SHIFT = 60;                                       // an even lead or lag up to this is forgiven

function middle(list) {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Looks for one even shift that explains all taps, up to 350 ms. Needed for fast notes: there a late tap
 * lands closer to the next note, so comparing each tap with its nearest note is not enough.
 */
function evenShift(times, taps) {
  const near = (list, t) => list.reduce((best, x) => Math.min(best, Math.abs(x - t)), 120);
  const misfit = (s) => (times.reduce((sum, t) => sum + near(taps, t + s), 0) / times.length + taps.reduce((sum, t) => sum + near(times, t - s), 0) / taps.length) / 2;
  let best = 0, least = misfit(0);
  const none = least;
  for (let s = -350; s <= 350; s += 10) { const m = misfit(s) + Math.abs(s) * 0.02; if (m < least) { least = m; best = s; } }
  return least < none * 0.6 ? best : 0;                 // only when it fits far better than no shift
}

/**
 * taps: times in ms on the same clock as `start` (the moment tick 0 is heard).
 * Returns { notes: [{ event, state: "right" | "early" | "late" | "missed", off }], extra: [tick], figures, lean, even }
 * lean: how early (-) or late (+) all taps were together; even: the rhythm itself was right, apart from that lean
 */
export function score(line, taps, start, tickMs) {
  const list = onsets(line), times = list.map((e) => start + e.t * tickMs);
  const gap = times.map((t, i) => Math.min(i ? t - times[i - 1] : Infinity, i < times.length - 1 ? times[i + 1] - t : Infinity));
  const reach = gap.map((g) => Math.min(300, g / 2));
  const clean = [...taps].sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - all[i - 1] > 45);   // one finger bouncing
  const match = (shift) => {
    const best = times.map(() => null), extra = [];
    for (const tap of clean) {
      let j = -1, near = Infinity;
      times.forEach((t, i) => { const off = Math.abs(tap - shift - t); if (off < near) { near = off; j = i; } });
      if (j < 0 || near > reach[j]) { extra.push(tap - shift); continue; }
      if (best[j] === null) best[j] = tap - shift;
      else if (near < Math.abs(best[j] - times[j])) { extra.push(best[j]); best[j] = tap - shift; }
      else extra.push(tap - shift);
    }
    return { best, extra };
  };
  const rough = clean.length >= 4 ? evenShift(times, clean) : 0;
  let result = match(rough);
  const offs = result.best.flatMap((t, i) => (t === null ? [] : [t - times[i]]));
  const lean = rough + (offs.length >= 4 ? middle(offs) : 0), allowed = gap.map((g) => Math.max(NARROWEST, Math.min(WIDEST, g * 0.4)));
  const fitting = match(lean), even = fitting.best.filter((t, i) => t !== null && Math.abs(t - times[i]) <= allowed[i]).length >= 0.85 * (times.length + fitting.extra.length);
  const shift = Math.max(-SHIFT, Math.min(SHIFT, lean));
  result = match(shift);

  const notes = list.map((event, i) => {
    if (result.best[i] === null) return { event, state: "missed", off: null };
    const off = Math.round(result.best[i] - times[i]);
    return { event, off, state: Math.abs(off) <= allowed[i] ? "right" : off < 0 ? "early" : "late" };
  });
  const last = times.at(-1) + reach.at(-1);
  const extra = result.extra.map((t) => (t - start) / tickMs).filter((tick) => tick > -6 && tick * tickMs + start < last + 300);
  const figures = line.figures.map((f, n) => {
    const own = notes.filter((x) => x.event.figure === n);
    const stray = extra.some((tick) => tick >= f.start - 2 && tick < f.end - 2);
    return { id: f.id, ok: !stray && own.every((x) => x.state === "right"), offs: own.flatMap((x) => (x.off === null ? [] : [x.off])) };
  });
  return { notes, extra, figures, lean: Math.round(lean), even };
}

/** One result per pattern in the line: [{ id, ok, ms }]. One slip among four or more of the same is allowed. */
export function perPattern(figures) {
  const groups = new Map();
  for (const f of figures) if (f.id) { if (!groups.has(f.id)) groups.set(f.id, []); groups.get(f.id).push(f); }
  return [...groups].map(([id, list]) => {
    const wrong = list.filter((f) => !f.ok).length, offs = list.flatMap((f) => f.offs).map(Math.abs);
    return { id, ok: wrong === 0 || (list.length >= 4 && wrong === 1), ms: offs.length ? Math.round(middle(offs)) : null };
  });
}

/** The delay between a click and your tap. taps and clicks in ms. Returns { delay } or { problem }. */
export function measureDelay(taps, clicks, ignore = 4) {
  const period = clicks[1] - clicks[0], offs = [];
  clicks.slice(ignore).forEach((c) => {
    const near = taps.filter((t) => t - c > -period * 0.35 && t - c <= period * 0.65).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))[0];
    if (near !== undefined) offs.push(near - c);
  });
  if (offs.length < 8) return { problem: "few" };
  const delay = middle(offs), spread = middle(offs.map((o) => Math.abs(o - delay))) * 1.48;
  return spread > 60 ? { problem: "uneven" } : { delay: Math.round(delay), spread: Math.round(spread) };
}
