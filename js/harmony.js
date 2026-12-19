// Chords, key signatures and the notes of a key: the things to learn and the facts about them. No screen code in here.
//
// Order of chords follows the adult methods (Faber, Alfred): C, G7, F first, then the main chords of G, A minor,
// D and F. Keys follow the theory grades: C, G, F and their minor keys, then up to four sharps or flats.
// Hearing starts with the 1st, 3rd and 5th of the key, as suggested in the research notes.
import { style, pitchName } from "./naming.js";

const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const mod = (n, m) => ((n % m) + m) % m;
/** The accidental that makes a letter (0 = c … 6 = h) sound as pitch class pc, from -2 to 2. */
const accFor = (letter, pc) => mod(pc - SEMITONES[letter] + 6, 12) - 6;
const pcOf = (letter, acc) => mod(SEMITONES[letter] + acc, 12);

// ---------- Chords ----------
const ROOTS = { c: [0, 0], d: [1, 0], e: [2, 0], f: [3, 0], g: [4, 0], a: [5, 0], h: [6, 0], b: [6, -1] };
const QUALITY = { "": [[0, 0], [2, 4], [4, 7]], m: [[0, 0], [2, 3], [4, 7]], 7: [[0, 0], [2, 4], [4, 7], [6, 10]] };

/** How a chord symbol writes a root: H and B♭ in Czech, B and B♭ in English. Never a bare B for the Czech H. */
function rootSymbol(letter, acc, english) {
  const base = letter === 6 ? (english || style === "english" || acc < 0 ? "B" : "H") : "CDEFGA"[letter];
  return base + (acc > 0 ? "♯" : acc < 0 ? "♭" : "");
}

// [id, root, quality, bass, written as on an English song sheet]
const CHORD_LIST = [
  ["C", "c", ""], ["G7", "g", "7"], ["F", "f", ""],
  ["G", "g", ""], ["D7", "d", "7"],
  ["Am", "a", "m"], ["Dm", "d", "m"], ["E7", "e", "7"],
  ["Em", "e", "m"], ["H7", "h", "7"],
  ["D", "d", ""], ["A7", "a", "7"],
  ["Bb", "b", ""], ["C7", "c", "7"],
  ["Gm", "g", "m"], ["A", "a", ""], ["E", "e", ""], ["Hm", "h", "m"],
  ["C/E", "c", "", "e"], ["C/G", "c", "", "g"], ["G/H", "g", "", "h"], ["F/A", "f", "", "a"],
  ["xB", "h", "", null, true], ["xB7", "h", "7", null, true], ["xBm", "h", "m", null, true],
];

export const CHORDS = CHORD_LIST.map(([key, root, quality, bass = null, english = false]) => {
  const [letter, acc] = ROOTS[root], rootPc = pcOf(letter, acc);
  const tones = QUALITY[quality].map(([steps, semis]) => {
    const l = (letter + steps) % 7, pc = (rootPc + semis) % 12;
    return { letter: l, acc: accFor(l, pc), pc };
  });
  const low = bass ? tones.find((t) => t.letter === ROOTS[bass][0]) : null;
  return {
    id: "Q" + key, quality, english, tones, pcs: tones.map((t) => t.pc), bassPc: low ? low.pc : null,
    /** What the song sheet shows: G7, Am, H7, B♭, C/E; "B7" for the English-sheet ones. */
    get symbol() { return rootSymbol(letter, acc, english) + quality + (low ? "/" + rootSymbol(low.letter, low.acc, english) : ""); },
    get label() { return this.symbol + (english ? " on an English sheet" : ""); },
    /** The notes: g h d f, or with the bass first for C/E: e g c */
    get spelled() {
      const order = low ? [...tones].sort((x, y) => mod(x.pc - low.pc, 12) - mod(y.pc - low.pc, 12)) : tones;
      return order.map((t) => pitchName(t.letter, t.acc)).join(" ");
    },
    get bassName() { return low ? pitchName(low.letter, low.acc) : null; },
  };
});

/** Keys to mark for a chord, from the lower C octave up: the bass (or root) first, the rest above it in close position. */
export function voicing(chord, from = 48) {
  const lowPc = chord.bassPc ?? chord.pcs[0], low = from + lowPc;
  return [low, ...chord.pcs.filter((pc) => pc !== lowPc).map((pc) => low + mod(pc - lowPc, 12)).sort((a, b) => a - b)];
}

// ---------- Keys ----------
const SHARP_LETTERS = [3, 0, 4, 1, 5, 2, 6], FLAT_LETTERS = [6, 2, 5, 1, 4, 0, 3];      // fis cis gis …, b es as …
// [sharps (+) or flats (-), minor]
const KEY_LIST = [[0], [1], [-1], [0, true], [1, true], [2], [-1, true], [-2], [2, true], [3], [-2, true], [-3],
  [3, true], [4], [-3, true], [-4], [4, true], [-4, true]];

export const KEYS = KEY_LIST.map(([fifths, minor = false]) => {
  const majorLetter = mod(fifths * 4, 7), majorPc = mod(fifths * 7, 12);
  const letter = minor ? mod(majorLetter - 2, 7) : majorLetter, tonicPc = minor ? mod(majorPc - 3, 12) : majorPc;
  const acc = accFor(letter, tonicPc), count = Math.abs(fifths);
  const name = (l, a, m) => {
    const n = pitchName(l, a);
    if (style === "english") return n + (m ? " minor" : " major");
    return m ? n + " moll" : n[0].toUpperCase() + n.slice(1) + " dur";
  };
  return {
    id: "K" + (fifths ? count + (fifths > 0 ? "s" : "f") : "0") + (minor ? "m" : ""), fifths, minor, letter, acc, tonicPc,
    get label() { return name(letter, acc, minor); },
    /** The major key with the same signature, for a minor key */
    get partner() { return name(majorLetter, accFor(majorLetter, majorPc), false); },
    /** "fis, cis" or "b, es"; "" for none */
    get marks() { return (fifths > 0 ? SHARP_LETTERS : FLAT_LETTERS).slice(0, count).map((l) => pitchName(l, Math.sign(fifths))).join(", "); },
    get signature() { return count ? `${count} ${fifths > 0 ? (count === 1 ? "sharp" : "sharps") : (count === 1 ? "flat" : "flats")}: ${this.marks}` : "no sharps or flats"; },
  };
});

// ---------- Hearing: the notes of a key ----------
const ORDINAL = ["home note", "2nd", "3rd", "4th", "5th", "6th", "7th"];
export const DEGREES = [1, 3, 5, 2, 4, 6, 7].map((degree) => ({
  id: "E" + degree, degree, offset: SEMITONES[degree - 1],
  label: degree === 1 ? "home note" : ORDINAL[degree - 1] + " of the key",
}));

/** Major keys for hearing, each with the key its window starts on (a white key, so one octave fits the screen). */
export const EAR_KEYS = [[0, 60], [1, 55], [-1, 53], [2, 62], [3, 57]].map(([fifths, from]) => ({ key: KEYS.find((k) => k.fifths === fifths && !k.minor), from }));
/** Other keys join as more notes of the key are learnt: C only with three, all five with seven. */
export const earKeys = (learnt) => EAR_KEYS.slice(0, Math.min(EAR_KEYS.length, Math.max(1, learnt - 2)));
/** The name of a step of a key, spelled for that key: fis in D dur, not ges. */
export function degreeName(key, degree) {
  const letter = (key.letter + degree - 1) % 7, pc = mod(key.tonicPc + SEMITONES[degree - 1], 12);
  return pitchName(letter, accFor(letter, pc));
}
/** The pitch classes of a major key's scale */
export const scaleOf = (key) => SEMITONES.map((s) => mod(key.tonicPc + s, 12));
/** I – IV – V – I around the home note t, each chord with its bass an octave lower. */
export const cadence = (t) => [[t - 12, t, t + 4, t + 7], [t - 7, t, t + 5, t + 9], [t - 5, t - 1, t + 2, t + 7], [t - 12, t, t + 4, t + 7]];
