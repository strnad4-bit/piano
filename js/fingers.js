// Which finger plays which note. The songbooks print no fingers, so they are worked out: of all ways to finger a hand's
// notes, the one with the least effort. As in a method book the hand lies on five white keys, a finger for each, and
// moves as seldom as possible. What two fingers can reach follows Parncutt and others (1997), "An ergonomic model of
// keyboard fingering for melodic fragments". Fingers are 1 (thumb) to 5. The left hand is a right hand in a mirror.
// No screen code in here.

// Semitones from the lower to the higher finger of a right hand: at least, relaxed from, relaxed to, comfortable, at most
const REACH = {
  12: [-5, 1, 5, 8, 10], 13: [-4, 3, 7, 10, 12], 14: [-3, 5, 9, 12, 14], 15: [-1, 7, 10, 13, 15], 23: [1, 1, 2, 3, 5],
  24: [1, 3, 4, 5, 7], 25: [2, 5, 6, 8, 10], 34: [1, 1, 2, 2, 4], 35: [1, 3, 4, 5, 7], 45: [1, 1, 2, 3, 5],
};
const UNDER = { 2: 5, 3: 4, 4: 4.5, 5: 20 };         // the thumb goes under this finger, or the finger over the thumb
const STRETCH = { "-1": 0.8, 0: 0, 1: 0.5, 2: 1.5, 3: 3 };      // white keys between a finger and its place in the hand's position
const JUMP = 9, BREATH = 12;                         // the hand has to let go and move; a rest this long gives it time to
const isBlack = (midi) => [1, 3, 6, 8, 10].includes(midi % 12), leap = (d) => Math.min(3, Math.abs(d) / 4);

/** The effort of a finger on a key, whatever comes before it. */
const alone = (f, n) => (f === 4 ? 0.2 : f === 5 ? 0.3 : 0) + (n.black ? (f === 1 ? 3 : f === 5 ? 1.5 : 0) : 0);
/** The effort of going from one key and finger to the next, or of holding both. */
function step(f1, n1, f2, n2) {
  const d = n2.at - n1.at;
  if (f1 === f2) return d ? JUMP + leap(d) : 0;
  if (!d) return 3;
  const low = Math.min(f1, f2), high = Math.max(f1, f2), span = f1 < f2 ? d : -d, [least, tight, wide, far, most] = REACH[low * 10 + high];
  if (span < least || span > most) return JUMP + leap(d) + (span < 0 ? 4 : 2);
  if (span < 0) return UNDER[high] + Math.max(0, -span - 2) * 1.5 + ((f1 === 1 ? n1 : n2).black ? 3 : 0);
  return Math.max(0, tight - span, span - wide) * (low === 1 ? 1 : 2) + Math.max(0, span - far) * 2;
}
/** The effort of moving the hand by some white keys. */
const SHIFT = Array.from({ length: 60 }, (_, by) => (by ? 2 + Math.min(2, by / 4) : 0));

const SETS = [];                                     // for a chord of two or more notes: the fingers that can play it
for (let set = 1; set < 32; set++) { const f = [1, 2, 3, 4, 5].filter((x) => set & (1 << (x - 1))); (SETS[f.length] ??= []).push(f); }

/** The ways to play these keys: { f: fingers, place: the white key under the thumb (for single notes), own: effort }. */
function ways(keys) {
  if (keys.length === 1) return [1, 2, 3, 4, 5].flatMap((f) => Object.entries(STRETCH).map(([by, own]) => ({ f: [f], place: keys[0].step - (f - 1) - by, own: own + alone(f, keys[0]) })));
  return SETS[keys.length].map((f) => {
    let own = keys.length > 2 ? step(f[0], keys[0], f.at(-1), keys.at(-1)) : 0;
    f.forEach((x, i) => { own += alone(x, keys[i]) + (i ? step(f[i - 1], keys[i - 1], x, keys[i]) + Math.abs(keys[i].step - keys[i - 1].step - (x - f[i - 1])) * 0.5 : 0); });
    return { f, place: null, own };
  });
}
/** The effort of going on from a chord, or to one. */
function move(x, a, y, b) {
  if (a.place === null && b.place === null) return a.f.reduce((s, f, i) => { const j = y.keys.findIndex((n) => n.at === x.keys[i].at); return s + (j >= 0 && b.f[j] !== f ? 0.6 : 0); }, 0);      // a key that stays keeps its finger
  // A low note and the chord after it, or the other way round: the hand opens towards the little finger
  const [one, chord, single, many] = a.place !== null ? [x, y, a, b] : [y, x, b, a], beyond = one.keys[0].at > chord.keys.at(-1).at;
  return chord.keys.reduce((s, n, i) => s + step(many.f[i], n, single.f[0], one.keys[0]), 0) / chord.keys.length * 0.4 + (!beyond ? 0 : single.f[0] < many.f.at(-1) ? 8 : (single.f[0] === 5 ? 0 : 2) + (many.f.at(-1) === 5 ? 2 : 0));
}

/** events: one hand's notes and rests in order. Returns a Map: event → the finger of each of its notes. Notes held on by a tie have none. */
export function fingering(events, hand) {
  const mirror = hand === "L" ? -1 : 1, list = [], out = new Map();
  let end = 0;
  for (const e of events) {
    if (e.rest) continue;
    if (!e.tie && e.notes.length <= 5) {
      const order = e.notes.map((n, i) => i).sort((a, b) => (e.notes[a].midi - e.notes[b].midi) * mirror);      // from the thumb's side
      const keys = order.map((i) => ({ at: e.notes[i].midi * mirror, step: e.notes[i].step * mirror, black: isBlack(e.notes[i].midi) }));
      list.push({ e, order, keys, ways: ways(keys), free: e.t - end >= BREATH });
    }
    end = e.t + e.d;
  }
  // A chord that comes back keeps its fingers: those that it got most often
  let chosen = best(list);
  const seen = new Map(), name = (x) => x.keys.map((n) => n.at).join();
  list.forEach((x, k) => {
    if (x.keys.length < 2) return;
    if (!seen.has(name(x))) seen.set(name(x), new Map());
    const f = chosen[k].f.join(), uses = seen.get(name(x));
    uses.set(f, (uses.get(f) ?? 0) + 1);
  });
  if ([...seen.values()].some((uses) => uses.size > 1)) {
    for (const x of list) if (x.keys.length > 1) { const f = [...seen.get(name(x))].sort((a, b) => b[1] - a[1])[0][0]; x.ways = x.ways.filter((w) => w.f.join() === f); }
    chosen = best(list);
  }
  list.forEach(({ e, order }, k) => { const fingers = []; order.forEach((i, n) => { fingers[i] = chosen[k].f[n]; }); out.set(e, fingers); });
  return out;
}
/** The way to play each of the notes that costs the least in all: the best way up to each choice, then back from the end. */
function best(list) {
  let cost = list[0]?.ways.map((w) => w.own);
  for (let k = 1; k < list.length; k++) {
    const x = list[k - 1], y = list[k];
    y.from = [];
    const before = cost, single = x.keys.length === 1 && y.keys.length === 1, ease = y.free ? 0.3 : 1;
    const steps = single ? [1, 2, 3, 4, 5].map((f) => [1, 2, 3, 4, 5].map((g) => step(f, x.keys[0], g, y.keys[0]))) : null;
    cost = y.ways.map((b, j) => {
      let least = Infinity;
      for (let i = 0; i < before.length; i++) {
        if (before[i] >= least) continue;
        const a = x.ways[i], v = before[i] + (single ? (steps[a.f[0] - 1][b.f[0] - 1] + SHIFT[Math.abs(b.place - a.place)]) * ease : move(x, a, y, b));
        if (v < least) { least = v; y.from[j] = i; }
      }
      return least + b.own;
    });
  }
  const chosen = [];
  let at = cost ? cost.indexOf(Math.min(...cost)) : 0;
  for (let k = list.length - 1; k >= 0; k--) { chosen[k] = list[k].ways[at]; if (k) at = list[k].from[at]; }
  return chosen;
}
