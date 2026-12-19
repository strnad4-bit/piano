// Flashed note groups: making a group and how long it is shown. No screen code in here.
//
// A group of 3 to 5 notes is shown for a moment and then hidden; you play it from memory.
// The time it is shown follows a staircase: 8% shorter after a right group, 60% longer after a miss.
// That settles where about 85% of the groups come out right (0.6 / (0.6 + 0.08) is near 0.85,
// on a log scale). Above the starting time two right groups in a row take 20% off, so a bad day is soon made up.
// The idea is from Wong & Wong 2016, who trained the recognition of brief note groups.

export const SIZES = [3, 4, 5];
export const START = 1500, SHORTEST = 150, LONGEST = 4000, FASTER = 0.92, QUICKER = 0.8, SLOWER = 1.6;
/** A group gets one note longer once 8 of the last 10 were right and it is shown for this long or less. */
export const GROW_AT = { 3: 600, 4: 800 };

const clamp = (ms) => Math.round(Math.min(LONGEST, Math.max(SHORTEST, ms)));

/**
 * Where the staircase stands for one clef, from the logged groups { c, n, ms, ok } in order.
 * Returns { size, show, first } where first is the time shown for the very first group, for comparison.
 */
export function staircase(events) {
  let size = SIZES[0], show = START, recent = [];
  for (const e of events) {
    if (e.n !== size) continue;
    const streak = e.ok && recent.at(-1) === true && e.ms > START;
    show = clamp(e.ok ? e.ms * (streak ? QUICKER : FASTER) : e.ms * SLOWER);
    recent = [...recent, e.ok].slice(-10);
    const right = recent.filter(Boolean).length;
    if (size < SIZES.at(-1) && recent.length === 10 && right >= 8 && show <= GROW_AT[size]) {
      size++; show = clamp(show * 2); recent = [];
    } else if (size > SIZES[0] && recent.length >= 6 && recent.slice(-6).filter(Boolean).length <= 2 && show >= LONGEST * 0.6) {
      size--; show = GROW_AT[size]; recent = [];
    }
  }
  return { size, show };
}

/** White keys from the lowest to the highest note you know in a clef, at least five. known: steps. */
export function span(clef, known) {
  let lo = Math.min(...known), hi = Math.max(...known);
  if (!known.length) [lo, hi] = clef === "T" ? [35, 39] : [28, 32];
  while (hi - lo < 4) { if (clef === "T") hi++; else lo--; }
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

const pick = (list, random, weight = () => 1) => {
  let r = random() * list.reduce((s, x) => s + weight(x), 0);
  for (const x of list) { r -= weight(x); if (r < 0) return x; }
  return list.at(-1);
};

/** Shapes that turn up in real melodies. Each returns the moves between the notes, or null. */
const SHAPES = [
  (n, up) => Array(n - 1).fill(up),                                        // a run of steps
  (n, up, big) => (big >= 2 ? [2, 2, 3, -3].slice(0, n - 1).map((m) => m * up) : null),   // a broken chord
  (n, up) => [1, -1, -1, 1].slice(0, n - 1).map((m) => m * up),             // around a note and back
  (n, up, big) => (big >= 2 ? [2, -1, 2, -1].slice(0, n - 1).map((m) => m * up) : null),  // skip up, step back
];

/**
 * A group for one clef. steps: the white keys it may use (see span). big: the largest move you know, in steps.
 * last: the previous group's steps, so the same one doesn't come twice in a row.
 */
export function makeGroup(size, { clef, steps, big = 2, last = null, random = Math.random }) {
  const reach = Math.min(steps.length - 1, size <= 4 ? 4 : 5), moves = [[1, 1], [2, 0.6], [3, 0.25], [4, 0.2], [0, 0.12]].filter(([m]) => m <= big);
  for (let tries = 0; tries < 200; tries++) {
    const up = random() < 0.5 ? 1 : -1;
    let list = random() < 0.4 ? SHAPES[Math.floor(random() * SHAPES.length)](size, up, big) : null;
    if (!list) {
      list = [];
      for (let i = 1; i < size; i++) {
        const before = list[i - 2] ?? 0;
        const [m] = pick(moves, random, ([m, w]) => (m === 0 && before === 0 && i > 1 ? 0 : Math.abs(before) >= 3 ? w * (m <= 2 ? 1.5 : 0.2) : w));
        list.push(m === 0 ? 0 : Math.abs(before) >= 3 ? -Math.sign(before) * m : (random() < 0.5 ? 1 : -1) * m);
      }
    }
    const path = [0];
    for (const m of list) path.push(path.at(-1) + m);
    const low = Math.min(...path), high = Math.max(...path);
    if (high - low > reach || new Set(path).size < Math.min(3, size - 1)) continue;
    const room = steps.length - 1 - (high - low), from = steps[0] - low + Math.floor(random() * (room + 1));
    const out = path.map((d) => from + d);
    if (last && out.join() === last.join()) continue;
    return { clef, steps: out, notes: out.map((step) => ({ clef, step, acc: 0 })) };
  }
  const out = Array.from({ length: size }, (_, i) => steps[Math.min(i, steps.length - 1)]);
  return { clef, steps: out, notes: out.map((step) => ({ clef, step, acc: 0 })) };
}
