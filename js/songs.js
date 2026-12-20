// Songs: reading the written form, the order the bars are played in, a left hand made from the chord names,
// and judging a performance. No screen code in here.
//
// Times are in ticks, as for rhythm: a quarter note is 12. An event is a note, a chord of notes or a rest:
// { t, d, rest, tie, notes: [{ midi, step, letter, acc }], bar } where tie means "held on from the event before".
import { style } from "./naming.js";
import { BOOK } from "./song-book.js";

const SEMI = [0, 2, 4, 5, 7, 9, 11], LENGTH = { w: 48, h: 24, q: 12, e: 6, s: 3 };
const ORDER = [3, 0, 4, 1, 5, 2, 6];                 // f c g d a e b: sharps in this order, flats the other way round
const mod = (n, m) => ((n % m) + m) % m;
export const midiOf = (letter, acc, octave) => 12 * (octave + 1) + SEMI[letter] + acc;
export const stepOf = (letter, octave) => (octave + 1) * 7 + letter;      // c4 = 35, as in the rest of the app

/** The accidental a key signature puts on a letter (0 = c … 6 = b). */
export function keyAcc(fifths, letter) {
  if (fifths > 0) return ORDER.slice(0, fifths).includes(letter) ? 1 : 0;
  if (fifths < 0) return ORDER.slice(7 + fifths).includes(letter) ? -1 : 0;
  return 0;
}

export const KEY_NAMES = { 0: "C major", 1: "G major", 2: "D major", 3: "A major", "-1": "F major", "-2": "B♭ major" };

// ---------- Chords ----------
const QUALITY = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6], maj7: [0, 4, 7, 11] };

/** "F#7" → its tones, spelled: [{ letter, acc, pc }], root first. */
export function readChord(symbol) {
  const m = symbol.match(/^([A-G])(#|b)?(m7|maj7|m|7|dim)?$/);
  if (!m) throw new Error("Unknown chord " + symbol);
  const letter = "CDEFGAB".indexOf(m[1]), acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0, quality = m[3] ?? "";
  const rootPc = mod(SEMI[letter] + acc, 12);
  const tones = QUALITY[quality].map((semis, i) => {
    const l = (letter + [0, 2, 4, 6][i]) % 7, pc = (rootPc + semis) % 12;
    return { letter: l, acc: mod(pc - SEMI[l] + 6, 12) - 6, pc };
  });
  return { symbol, letter, acc, quality, tones, rootPc };
}

/** As the app writes chords elsewhere: H7 and B♭ in Czech, B7 in English. */
export function chordName(chord) {
  const { letter, acc, quality } = chord;
  const base = letter === 6 ? (style === "english" || acc < 0 ? "B" : "H") : "CDEFGA"[letter];
  return base + (acc > 0 ? "♯" : acc < 0 ? "♭" : "") + quality;
}

// ---------- Reading a song ----------
const NOTE = /^([a-g])(#|b|n)?(\d)([whqes])?(\.)?(~)?$/, REST = /^r([whqes])?(\.)?$/;

/** The bars as written: items, chords, repeat signs and endings. Throws if a token or a bar length is wrong. */
export function readBars(def) {
  const bars = [];
  let bar, meter = def.meter, d = 12, first = false;
  const open = () => { bar = { items: [], chords: [], meter, start: false, end: false, volta: first ? 1 : 0, length: 0 }; bars.push(bar); };
  const next = () => { if (bar.items.length) open(); };
  open();
  for (const token of def.notes.trim().split(/\s+/)) {
    let m;
    if (token === "|" || token === "||") next();
    else if (token === "|:") { next(); bar.start = true; }
    else if (token === ":|") { bar.end = true; first = false; next(); }
    else if (token === "[1") { bar.volta = 1; first = true; }
    else if (token === "[2") bar.volta = 2;
    else if ((m = token.match(/^M([234])$/))) bar.meter = meter = +m[1];
    else if (token[0] === "^") bar.chords.push({ at: bar.length, chord: readChord(token.slice(1)) });
    else if ((m = token.match(NOTE))) {
      if (m[4]) d = LENGTH[m[4]];
      const length = m[5] ? d * 1.5 : d;
      bar.items.push({ letter: "cdefgab".indexOf(m[1]), written: m[2] ? { "#": 1, b: -1, n: 0 }[m[2]] : null, octave: +m[3], d: length, tie: Boolean(m[6]) });
      bar.length += length;
    } else if ((m = token.match(REST))) {
      if (m[1]) d = LENGTH[m[1]];
      const length = m[2] ? d * 1.5 : d;
      bar.items.push({ rest: true, d: length });
      bar.length += length;
    } else throw new Error(`${def.title}: can't read "${token}"`);
  }
  if (!bar.items.length) bars.pop();

  // Pitches: the key signature, then accidentals that last to the end of the bar, and ties that keep the pitch
  let before = null;
  for (const b of bars) {
    const memory = new Map();
    for (const item of b.items) {
      if (item.rest) { before = null; continue; }
      const place = item.letter + ":" + item.octave;
      if (item.written !== null) memory.set(place, item.written);
      item.acc = item.written ?? memory.get(place) ?? (before?.tie && before.letter === item.letter && before.octave === item.octave ? before.acc : keyAcc(def.key, item.letter));
      item.midi = midiOf(item.letter, item.acc, item.octave);
      before = item;
    }
  }

  // Lengths: every bar full, except an upbeat at the start and the bar that completes it at the end
  const full = (b) => b.meter * 12, pickup = bars[0].length < full(bars[0]) ? bars[0].length : 0;
  bars.forEach((b, i) => {
    b.number = pickup ? i : i + 1;
    const ok = b.length === full(b) || (i === 0 && pickup) || (i === bars.length - 1 && pickup && b.length === full(b) - pickup);
    if (!ok) throw new Error(`${def.title}: bar ${b.number} lasts ${b.length / 12} beats, not ${b.meter}`);
  });
  // The chord that sounds at the start of each bar, as written
  let sounding = null;
  for (const b of bars) {
    b.chordBefore = sounding;
    if (b.chords.length) sounding = b.chords.at(-1).chord;
  }
  return { bars, pickup };
}

/** The order the written bars are played in, with repeats and endings written out. */
export function unroll(bars) {
  const order = [];
  let from = 0, endAt = -1;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (b.start && i > endAt) from = i;
    if (b.volta === 1 && i <= endAt) continue;          // the second time round, the first ending is skipped
    order.push(i);
    if (b.end && i > endAt) { endAt = i; i = from - 1; }
  }
  return order;
}

/** A song ready to play: its bars in playing order and the melody as events. */
export function buildSong(def) {
  const { bars: written, pickup } = readBars(def);
  const order = unroll(written), bars = [], right = [], segments = [];
  let t = 0, tieNext = false;
  order.forEach((i, k) => {
    const w = written[i], jumped = k > 0 && order[k - 1] !== i - 1;
    bars.push({ start: t, length: w.length, meter: w.meter, number: w.number, written: i, pickup: k === 0 && pickup > 0, newMeter: k > 0 && w.meter !== bars[k - 1].meter, volta: w.volta });
    let at = t;
    for (const item of w.items) {
      const notes = item.rest ? [] : [{ midi: item.midi, letter: item.letter, acc: item.acc, step: stepOf(item.letter, item.octave) }];
      right.push({ t: at, d: item.d, rest: Boolean(item.rest), tie: !item.rest && tieNext, notes, bar: k, hand: "R" });
      tieNext = Boolean(item.tie);
      at += item.d;
    }
    // Chords in this bar: the one carried in from before, then the ones written here
    const list = w.chords.map((c) => ({ at: c.at, chord: c.chord, shown: true }));
    if (!list.length || list[0].at > 0) if (w.chordBefore) list.unshift({ at: 0, chord: w.chordBefore, shown: jumped });
    segments.push(list.map((c, n) => ({ ...c, end: list[n + 1]?.at ?? w.length })));
    t += w.length;
  });
  const midis = right.flatMap((e) => e.notes.map((n) => n.midi));
  return {
    id: def.id, title: def.title, origin: def.origin, page: def.page, key: def.key, bpm: def.bpm, level: def.level,
    meter: def.meter, pickup, bars, length: t, right, segments, low: Math.min(...midis), high: Math.max(...midis),
    writtenBars: written.length,
  };
}

// ---------- The left hand ----------
export const LEFT_LEVELS = [
  { title: "Bass notes", how: "One low note for each chord: the note the chord is named after." },
  { title: "Chords", how: "The three notes of each chord together, held until the next one." },
  { title: "Bass and chord", how: "The low note on the first beat, then the chord on the other beats." },
];
/**
 * Three notes of a chord in close position, the lowest of them from low to low + 11: of those, the ones that move
 * least from the chord before, or for the first chord the ones nearest to the middle.
 */
function voice(chord, before, low, middle) {
  const tones = chord.tones.length === 4 ? [chord.tones[0], chord.tones[1], chord.tones[3]] : chord.tones;      // a 7th chord without its 5th
  let best = null;
  for (let r = 0; r < tones.length; r++) {
    const turn = [...tones.slice(r), ...tones.slice(0, r)];
    let first = low;
    while (first % 12 !== turn[0].pc) first++;
    const midis = [first];
    for (const tone of turn.slice(1)) { let m = midis.at(-1) + 1; while (m % 12 !== tone.pc) m++; midis.push(m); }
    const mean = midis.reduce((a, b) => a + b) / midis.length, away = Math.abs(mean - middle);
    const cost = before ? midis.reduce((s, m, i) => s + Math.abs(m - before[i]), 0) + away * 0.1 : away;
    if (!best || cost < best.cost) best = { cost, notes: midis.map((m, i) => spell(turn[i], m)) };
  }
  return best.notes;
}
function spell(tone, midi) {
  const octave = Math.round((midi - SEMI[tone.letter] - tone.acc) / 12) - 1;
  return { midi, letter: tone.letter, acc: tone.acc, step: stepOf(tone.letter, octave) };
}
/** The root as a bass note, from F to the E above it, around the bass C. */
function bass(chord) {
  let m = 41;
  while (m % 12 !== chord.rootPc) m++;
  return spell(chord.tones[0], m);
}
/** Note lengths that can be written, longest first, for a stretch of time from a place in the bar. */
function pieces(length) {
  const out = [];
  for (const d of [48, 36, 24, 18, 12, 9, 6, 3]) while (length >= d) { out.push(d); length -= d; }
  return out;
}

/** The left hand at level 1, 2 or 3 as events, bar by bar. */
export function leftHand(song, level) {
  const events = [];
  let before = null;
  const held = (t, length, notes, bar) => {
    let at = t;
    pieces(length).forEach((d, i) => { events.push({ t: at, d, rest: !notes.length, tie: i > 0 && notes.length > 0, notes, bar, hand: "L" }); at += d; });
  };
  song.bars.forEach((b, k) => {
    const segs = song.segments[k];
    if (!segs.length || segs[0].at > 0) held(b.start, segs.length ? segs[0].at : b.length, [], k);       // nothing to play before the first chord
    for (const seg of segs) {
      const t = b.start + seg.at, length = seg.end - seg.at;
      const low = bass(seg.chord);
      const block = level === 3 ? voice(seg.chord, before, low.midi + 1, low.midi + 9) : voice(seg.chord, before, 45, 52);
      before = block.map((n) => n.midi);
      if (level === 1) { held(t, length, [low], k); continue; }
      if (level === 2) { held(t, length, block, k); continue; }
      // Bass and chord: the bass on the first beat of the chord and on beat 3 of 4/4, the chord on the others
      for (let at = seg.at; at < seg.end;) {
        const nextBeat = Math.min(seg.end, (Math.floor(at / 12) + 1) * 12), onBass = at === seg.at || (b.meter === 4 && at === 24);
        held(b.start + at, nextBeat - at, onBass ? [low] : block, k);
        at = nextBeat;
      }
    }
  });
  return events;
}

// ---------- Playing ----------
/**
 * The moments to play: notes that start together, from the hands chosen, in bars from…to.
 * A key that both hands play at once is pressed once: the second hand's note is kept in also.
 */
export function moments(events, from, to) {
  const map = new Map();
  for (const e of events) {
    if (e.rest || e.tie || e.bar < from || e.bar > to) continue;
    if (!map.has(e.t)) map.set(e.t, { t: e.t, notes: [] });
    const here = map.get(e.t);
    for (const n of e.notes) {
      const same = here.notes.find((x) => x.midi === n.midi);
      if (same) same.also.push(e); else here.notes.push({ midi: n.midi, event: e, also: [] });
    }
  }
  return [...map.values()].sort((a, b) => a.t - b.t);
}

/** How long each note sounds, ties joined: [{ t, d, midi, hand }] for listening. */
export function sounds(events) {
  const out = [], open = new Map();
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    if (e.rest) continue;
    for (const n of e.notes) {
      const key = e.hand + n.midi, last = open.get(key);
      if (e.tie && last && last.t + last.d === e.t) { last.d += e.d; continue; }
      const s = { t: e.t, d: e.d, midi: n.midi, hand: e.hand };
      out.push(s); open.set(key, s);
    }
  }
  return out;
}

/** The middle value of a list. */
const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/**
 * Judges a performance in tempo. list: moments(); presses: [{ t, midi }] in ms; start: when tick 0 sounded.
 * Every note gets right, early, late, wrong (another key at that moment) or missed; extra keys are listed too.
 * An even lead or lag is forgiven, as in the phrase round.
 */
export function judgeSong(list, presses, start, tickMs, { measured = false } = {}) {
  const times = list.map((m) => start + m.t * tickMs);
  const gap = times.map((t, i) => Math.min(i ? t - times[i - 1] : Infinity, i < times.length - 1 ? times[i + 1] - t : Infinity));
  const reach = gap.map((g) => Math.min(650, Math.max(220, g * 0.6)));
  const played = [...presses].sort((a, b) => a.t - b.t);

  const pair = (shift) => {
    // Each key goes to the nearest note of the same pitch in reach; a note keeps the nearest of the keys that chose it
    const chosen = new Map();
    for (const p of played) {
      let best = null;
      list.forEach((m, i) => {
        const off = Math.abs(p.t - shift - times[i]);
        if (off > reach[i]) return;
        m.notes.forEach((n, j) => { if (n.midi === p.midi && (!best || off < best.off)) best = { off, key: i + ":" + j }; });
      });
      if (!best) continue;
      const had = chosen.get(best.key);
      if (!had || best.off < had.off) chosen.set(best.key, { off: best.off, p });
    }
    const used = new Set([...chosen.values()].map((c) => c.p));
    const left = played.filter((p) => !used.has(p));
    return { chosen, left };
  };
  const first = pair(0), offs = [];
  for (const [key, { p }] of first.chosen) offs.push(p.t - times[+key.split(":")[0]]);
  const lean = offs.length >= 4 ? middle(offs) : 0, forgive = measured ? 60 : 120, shift = Math.max(-forgive, Math.min(forgive, lean));
  const { chosen, left } = shift ? pair(shift) : first;

  const notes = [];
  list.forEach((m, i) => m.notes.forEach((n, j) => {
    const c = chosen.get(i + ":" + j);
    if (!c) { notes.push({ moment: m, note: n, state: "missed", off: null, got: null }); return; }
    const off = Math.round(c.p.t - shift - times[i]), allowed = Math.min(160, Math.max(90, gap[i] * 0.25));
    notes.push({ moment: m, note: n, state: Math.abs(off) <= allowed ? "right" : off < 0 ? "early" : "late", off, got: c.p.midi });
  }));
  // A key that matched nothing, close to a note that nobody played, is a wrong key for that note
  const extra = [];
  for (const p of left) {
    let best = null;
    for (const x of notes) {
      if (x.state !== "missed") continue;
      const i = list.indexOf(x.moment), off = Math.abs(p.t - shift - times[i]);
      if (off <= reach[i] && (!best || off < best.off)) best = { off, x };
    }
    if (best) { best.x.state = "wrong"; best.x.got = p.midi; best.x.off = Math.round(p.t - shift - times[list.indexOf(best.x.moment)]); }
    else extra.push({ tick: (p.t - shift - start) / tickMs, midi: p.midi });
  }
  const end = (times.at(-1) ?? start) + 12 * tickMs;
  return {
    notes, lean: Math.round(lean), measured,
    extra: extra.filter((x) => start + x.tick * tickMs < end),
    right: notes.filter((n) => n.state === "right").length,
    keys: notes.filter((n) => ["right", "early", "late"].includes(n.state)).length,
  };
}

// ---------- The list ----------
let built = null;
/** All songs, built once, easiest first. A song that can't be read is left out and reported in the console. */
export function allSongs() {
  if (built) return built;
  built = [];
  for (const def of BOOK) {
    try { built.push(buildSong(def)); } catch (err) { console.error(err.message); }
  }
  built.sort((a, b) => a.level - b.level || a.bars.length - b.bars.length);
  return built;
}
export const songById = (id) => allSongs().find((s) => s.id === id) ?? null;
