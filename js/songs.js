// Songs: reading the written form, the order the bars are played in, a left hand made from the chord names,
// and judging a performance. No screen code in here.
//
// Times are in ticks: a quarter note is 12. An event is a note, a chord of notes or a rest:
// { t, d, rest, tie, notes: [{ midi, step, letter, acc }], bar } where tie means "held on from the event before".
import { style } from "./naming.js";
import { BOOK, BOOK_TITLE } from "./song-book.js";

const SEMI = [0, 2, 4, 5, 7, 9, 11], LENGTH = { w: 48, h: 24, q: 12, e: 6, s: 3, x: 2, t: 4, T: 8, H: 16 };      // x, t, T, H: a sixteenth, an eighth, a quarter, a half under a 3
/** Time signatures: how many beats, how long a beat is (what the click counts), and how much a beam joins at most. */
const METERS = {
  "2/4": { beats: 2, unit: 4, beat: 12, beam: 12 }, "3/4": { beats: 3, unit: 4, beat: 12, beam: 12 }, "4/4": { beats: 4, unit: 4, beat: 12, beam: 12 },
  "5/4": { beats: 5, unit: 4, beat: 12, beam: 12 }, "6/4": { beats: 6, unit: 4, beat: 12, beam: 12 }, "3/2": { beats: 3, unit: 2, beat: 12, beam: 12 },
  "3/8": { beats: 3, unit: 8, beat: 6, beam: 18 }, "6/8": { beats: 6, unit: 8, beat: 18, beam: 18 },
};
function readMeter(text) {
  const name = String(text).includes("/") ? String(text) : text + "/4", m = METERS[name];
  if (!m) throw new Error("Unknown time signature " + text);
  return { name, ...m, full: (m.beats * 48) / m.unit };
}
const ORDER = [3, 0, 4, 1, 5, 2, 6];                 // f c g d a e b: sharps in this order, flats the other way round
const mod = (n, m) => ((n % m) + m) % m;
export const midiOf = (letter, acc, octave) => 12 * (octave + 1) + SEMI[letter] + acc;
export const stepOf = (letter, octave) => (octave + 1) * 7 + letter;      // counts white keys: c4 = 35

/** The accidental a key signature puts on a letter (0 = c … 6 = b). */
export function keyAcc(fifths, letter) {
  if (fifths > 0) return ORDER.slice(0, fifths).includes(letter) ? 1 : 0;
  if (fifths < 0) return ORDER.slice(7 + fifths).includes(letter) ? -1 : 0;
  return 0;
}

const KEY_NAMES = { 0: "C major", 1: "G major", 2: "D major", 3: "A major", 4: "E major", 5: "B major", 6: "F♯ major", "-1": "F major", "-2": "B♭ major", "-3": "E♭ major", "-4": "A♭ major", "-5": "D♭ major", "-6": "G♭ major" };

/** The minor key with the same signature is named after the note five white keys above: A minor for C major. */
const MINOR_NAMES = { 0: "A minor", 1: "E minor", 2: "B minor", 3: "F♯ minor", 4: "C♯ minor", 5: "G♯ minor", 6: "D♯ minor", "-1": "D minor", "-2": "G minor", "-3": "C minor", "-4": "F minor", "-5": "B♭ minor", "-6": "E♭ minor" };
const minorOf = (key) => "CDEFGAB".indexOf(MINOR_NAMES[key][0]);
/** What to call the key of a song. */
export function keyName(song) {
  const name = (song.minor ? MINOR_NAMES : KEY_NAMES)[song.key];
  return style !== "english" && name.startsWith("B ") ? "H" + name.slice(1) : name;
}

// ---------- Chords ----------
const QUALITY = {
  "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6], maj7: [0, 4, 7, 11],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], sus4: [0, 5, 7], aug: [0, 4, 8], "7#5": [0, 4, 8, 10], mmaj7: [0, 3, 7, 11], m7b5: [0, 3, 6, 10],
  9: [0, 4, 7, 10], "7b9": [0, 4, 7, 10], "7/6": [0, 4, 7, 10], "9sus4": [0, 5, 7, 10],      // the hand plays them without the 9th or 13th
  "7b5": [0, 4, 6, 10], "7sus4": [0, 5, 7, 10], m9: [0, 3, 7, 10], add9: [0, 4, 7], add4: [0, 4, 7],      // and without the added tone
};
const LETTERS = { 6: [0, 2, 4, 5], m6: [0, 2, 4, 5], sus4: [0, 3, 4], "9sus4": [0, 3, 4, 6], "7sus4": [0, 3, 4, 6] };      // how the tones are spelled, where not in thirds

/** "F#7" → its tones, spelled: [{ letter, acc, pc }], root first. "D/A" is D with another bass note. */
export function readChord(symbol) {
  const m = symbol.match(/^([A-G])(#|b)?(mmaj7|m7b5|m7|m9|maj7|m6|m|7#5|7b9|7b5|7sus4|7\/6|7|6|dim|9sus4|sus4|9|add9|add4|aug)?(?:\/([A-G])(#|b)?)?$/);
  if (!m) throw new Error("Unknown chord " + symbol);
  const letter = "CDEFGAB".indexOf(m[1]), acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0, quality = m[3] ?? "";
  const rootPc = mod(SEMI[letter] + acc, 12);
  const tones = QUALITY[quality].map((semis, i) => {
    const l = (letter + (LETTERS[quality] ?? [0, 2, 4, 6])[i]) % 7, pc = (rootPc + semis) % 12;
    return { letter: l, acc: mod(pc - SEMI[l] + 6, 12) - 6, pc };
  });
  const low = m[4] ? { letter: "CDEFGAB".indexOf(m[4]), acc: m[5] === "#" ? 1 : m[5] === "b" ? -1 : 0 } : tones[0];
  return { symbol, letter, acc, quality, tones, bass: { letter: low.letter, acc: low.acc, pc: mod(SEMI[low.letter] + low.acc, 12) }, slash: Boolean(m[4]) };
}

/** H7 and B♭ with Czech note names, B7 with English ones. With another bass note D/a, or D/A in English. */
export function chordName(chord) {
  const { quality, bass } = chord;
  const name = ({ letter, acc }) => (letter === 6 ? (style === "english" || acc < 0 ? "B" : "H") : "CDEFGA"[letter]) + (acc > 0 ? "♯" : acc < 0 ? "♭" : "");
  return name(chord) + quality.replace("mmaj7", "m(maj7)").replace("#", "♯").replace("b5", "♭5").replace("b9", "♭9") + (chord.slash ? "/" + (style === "english" ? name(bass) : name(bass).toLowerCase()) : "");
}

// ---------- Reading a song ----------
const NOTE = /^([a-g])(#|b|n)?(\d)([whqestTHx])?(\.)?(~)?$/, REST = /^r([whqestTHx])?(\.)?$/;

/** The bars as written: items, chords, repeat signs and endings. Throws if a token or a bar length is wrong. */
export function readBars(def) {
  const bars = [];
  let bar, meter = readMeter(def.meter), d = 12, first = false;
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
    else if (token[0] === "M") bar.meter = meter = readMeter(token.slice(1));
    else if (token[0] === "^") {                                    // ^G@3 comes in on beat 3, where no note starts
      const [symbol, beat] = token.slice(1).split("@");
      bar.chords.push({ at: beat ? ((beat - 1) * 48) / meter.unit : bar.length, chord: readChord(symbol) });
      bar.chords.sort((a, b) => a.at - b.at);
    }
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
  const full = (b) => b.meter.full, pickup = bars[0].length < full(bars[0]) ? bars[0].length : 0;
  bars.forEach((b, i) => {
    b.number = pickup ? i : i + 1;
    const ok = b.length === full(b) || (i === 0 && pickup) || (i === bars.length - 1 && pickup && b.length === full(b) - pickup);
    if (!ok) throw new Error(`${def.title}: bar ${b.number} lasts ${b.length / 12} quarters, not ${full(b) / 12}`);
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
    bars.push({ start: t, length: w.length, meter: w.meter, number: w.number, written: i, pickup: k === 0 && pickup > 0, newMeter: k > 0 && w.meter.name !== bars[k - 1].meter.name, volta: w.volta });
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
  const midis = right.flatMap((e) => e.notes.map((n) => n.midi)), chords = segments.flat().map((s) => s.chord);
  // In minor when it ends on that chord, or without chords on that note
  const minor = chords.length ? chords.at(-1).quality[0] === "m" && chords.at(-1).quality !== "maj7" && chords.at(-1).letter === minorOf(def.key)
    : right.findLast((e) => !e.rest).notes[0].letter === minorOf(def.key);
  return {
    id: def.id, title: def.title, origin: def.origin, page: def.page, book: def.book, key: def.key, bpm: def.bpm, level: def.level,
    meter: written[0].meter, pickup, bars, length: t, right, segments, low: Math.min(...midis), high: Math.max(...midis),
    writtenBars: written.length, minor, chords: chords.length > 0,
  };
}

// ---------- The left hand ----------
export const LEFT_LEVELS = [
  { title: "Bass notes", how: "One low note for each chord: the note the chord is named after, or the one after a stroke, as in D/a." },
  { title: "Chords", how: "The three notes of each chord together, held until the next one." },
  { title: "Bass and chord", how: "The low note on the first beat, then the chord on the other beats." },
];
/**
 * Three notes of a chord in close position, the lowest of them from low to low + 11: of those, the ones that move
 * least from the chord before, or for the first chord the ones nearest to the middle.
 */
function voice(chord, before, low, middle) {
  const tones = chord.tones.filter((tone, i) => i !== (chord.quality.endsWith("5") ? 3 : chord.tones.length === 4 ? 2 : -1));      // a 7th chord without its 5th, unless that is what is special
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
/** The bass note of a chord, mostly its root, from F to the E above it, around the bass C. */
function bass(chord) {
  let m = 41;
  while (m % 12 !== chord.bass.pc) m++;
  return spell(chord.bass, m);
}
/** Note lengths that can be written, longest first, for a stretch of time from a place in the bar. */
function pieces(length, at) {
  const out = [], first = (12 - (at % 12)) % 12, third = first % 3 && first <= length ? first : 0;      // up to the next beat, if a triplet is split there
  length -= third;
  const last = length % 3 ? length % 12 : 0;
  length -= last;
  for (const d of [72, 48, 36, 24, 18, 12, 9, 6, 3]) while (length >= d) { out.push(d); length -= d; }
  return [third, ...out, last].filter(Boolean);
}

const STRONG = { "4/4": [24], "6/4": [36], "3/2": [24, 48] };                  // where a bar has another strong beat, in ticks
/** The left hand at level 1, 2 or 3 as events, bar by bar. */
export function leftHand(song, level) {
  const events = [];
  let before = null;
  const held = (t, length, notes, bar) => {
    let at = t;
    pieces(length, t - song.bars[bar].start).forEach((d, i) => { events.push({ t: at, d, rest: !notes.length, tie: i > 0 && notes.length > 0, notes, bar, hand: "L" }); at += d; });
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
      // Bass and chord: the bass on the first beat of the chord and on the strong beats, the chord on the others
      for (let at = seg.at; at < seg.end;) {
        const beat = b.meter.beat, nextBeat = Math.min(seg.end, (Math.floor(at / beat) + 1) * beat), onBass = at === seg.at || (STRONG[b.meter.name]?.includes(at) ?? false);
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

/** How long each note sounds, ties joined: [{ t, d, midi, hand, event }] for listening. */
export function sounds(events) {
  const out = [], open = new Map();
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    if (e.rest) continue;
    for (const n of e.notes) {
      const key = e.hand + n.midi, last = open.get(key);
      if (e.tie && last && last.t + last.d === e.t) { last.d += e.d; continue; }
      const s = { t: e.t, d: e.d, midi: n.midi, hand: e.hand, event: e };
      out.push(s); open.set(key, s);
    }
  }
  return out;
}

/** The middle value of a list. */
const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/**
 * How far off a key may be, in ms, for each moment: allowed counts as right, up to reach it is early or late.
 * It grows with the time between the notes, so that slow practice isn't harder than fast, and ends well before the next note.
 */
export function windows(list, tickMs) {
  return list.map((m, i) => {
    const gap = Math.min(i ? m.t - list[i - 1].t : Infinity, i < list.length - 1 ? list[i + 1].t - m.t : Infinity) * tickMs;
    return { allowed: Math.min(450, Math.max(150, gap * 0.4)), reach: Math.min(800, Math.max(300, gap * 0.7)) };
  });
}

/**
 * Judges a performance in tempo. list: moments(); presses: [{ t, midi }] in ms; start: when tick 0 sounded.
 * Every note gets right, early, late, wrong (another key at that moment) or missed; extra keys are listed too.
 * An even lead or lag is forgiven, where that helps: it comes from the device or the way of playing, not from the rhythm.
 */
export function judgeSong(list, presses, start, tickMs) {
  const times = list.map((m) => start + m.t * tickMs);
  const limits = windows(list, tickMs), reach = limits.map((w) => w.reach);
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
  const lean = offs.length >= 4 ? middle(offs) : 0, shift = Math.max(-120, Math.min(120, lean));
  const plain = verdict(list, first, times, limits, 0, start, tickMs), moved = shift ? verdict(list, pair(shift), times, limits, shift, start, tickMs) : plain;
  return { ...(moved.right > plain.right ? moved : plain), lean: Math.round(lean) };
}
/** What became of each note when all keys are moved by shift ms. */
function verdict(list, { chosen, left }, times, limits, shift, start, tickMs) {
  const notes = [];
  list.forEach((m, i) => m.notes.forEach((n, j) => {
    const c = chosen.get(i + ":" + j);
    if (!c) { notes.push({ moment: m, note: n, state: "missed", off: null, got: null }); return; }
    const off = Math.round(c.p.t - shift - times[i]), { allowed } = limits[i];
    notes.push({ moment: m, note: n, state: Math.abs(off) <= allowed ? "right" : off < 0 ? "early" : "late", off, got: c.p.midi });
  }));
  // A key that matched nothing, close to a note that nobody played, is a wrong key for that note
  const extra = [];
  for (const p of left) {
    let best = null;
    for (const x of notes) {
      if (x.state !== "missed") continue;
      const i = list.indexOf(x.moment), off = Math.abs(p.t - shift - times[i]);
      if (off <= limits[i].reach && (!best || off < best.off)) best = { off, x };
    }
    if (best) { best.x.state = "wrong"; best.x.got = p.midi; best.x.off = Math.round(p.t - shift - times[list.indexOf(best.x.moment)]); }
    else extra.push({ tick: (p.t - shift - start) / tickMs, midi: p.midi });
  }
  const end = (times.at(-1) ?? start) + 12 * tickMs;
  return {
    notes,
    extra: extra.filter((x) => start + x.tick * tickMs < end),
    right: notes.filter((n) => n.state === "right").length,
    keys: notes.filter((n) => ["right", "early", "late"].includes(n.state)).length,
  };
}

// ---------- The list ----------
/** Kinds of songs, told from the words about their origin, as "Moravian folk song" or "Karel Kryl": the first that fits. */
const KINDS = [
  ["Carols", /carol|jingle|nowell/i],
  ["Slovak folk songs", /slovak.*(folk|children)/i],
  ["Czech and Moravian folk songs", /(czech|moravian|silesian|bohemian|lachian|ostrava|prague).*(folk|ballad|children|dance|song)|^folk song/i],
  ["Hymns, anthems and canons", /hymn|anthem|canon|mazurek/i],
  ["Other folk songs and traditionals", /folk|traditional|spiritual|gospel|lullaby|french dance|english|author unknown|australian song|ancient/i],
];
export const COMPOSED = "Songs by known authors", KIND_NAMES = [...KINDS.map(([name]) => name), COMPOSED];
export const kindOf = (song) => KINDS.find(([, words]) => words.test(song.origin))?.[0] ?? COMPOSED;
let built = null, books = [];
/** The songbooks opened on this device: [{ id, title, songs }]. A song with the id of a built-in one takes its place. */
export function setBooks(list) { books = list; built = null; }
/** All songs, built once, easiest first. A song that can't be read is left out and reported in the console. */
export function allSongs() {
  if (built) return built;
  const defs = new Map(BOOK.map((def) => [def.id, { book: BOOK_TITLE, ...def }]));
  for (const book of books) for (const def of book.songs) defs.set(def.id, { ...def, book: book.title });
  built = [];
  for (const def of defs.values()) {
    try { built.push(buildSong(def)); } catch (err) { console.error(err.message); }
  }
  built.sort((a, b) => a.level - b.level || a.bars.length - b.bars.length);
  return built;
}
export const songById = (id) => allSongs().find((s) => s.id === id) ?? null;
