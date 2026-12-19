// Notes, names, levels and distances.
//
// A written note is a "step" plus an accidental. Steps count white keys from the bottom:
// octave * 7 + letter, where octave 5 starts at middle C (c¹ = step 35 = MIDI 60).

import { PATTERNS } from "./rhythms.js";
import { CHORDS, KEYS, DEGREES } from "./harmony.js";
import { style } from "./naming.js";
export { setNaming } from "./naming.js";

const LETTERS = ["c", "d", "e", "f", "g", "a", "h"];
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const SUPERSCRIPT = ["¹", "²", "³", "⁴", "⁵"];

export const toMidi = (step, acc = 0) => Math.floor(step / 7) * 12 + SEMITONES[step % 7] + acc;

// The usual way to write each key when nothing else is known (b rather than ais, es rather than dis).
const SPELLING = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];
export function fromMidi(midi) {
  const [letter, acc] = SPELLING[midi % 12];
  return { step: Math.floor(midi / 12) * 7 + letter, acc };
}

/** Czech: C, c, c¹, fis¹, b, h. English: C2, C3, C4, F♯4, B♭3, B3. */
export function noteName(step, acc = 0) {
  const letter = LETTERS[step % 7], octave = Math.floor(step / 7);
  if (style === "english") {
    const base = letter === "h" ? "B" : letter.toUpperCase();
    return base + (acc > 0 ? "♯" : acc < 0 ? "♭" : "") + (octave - 1);
  }
  let name = letter;
  if (acc > 0) name += "is";
  if (acc < 0) name = { e: "es", a: "as", h: "b" }[letter] ?? letter + "es";
  if (octave >= 5) return name + (SUPERSCRIPT[octave - 5] ?? "");
  return octave === 4 ? name : name[0].toUpperCase() + name.slice(1);
}
export const midiName = (midi) => { const { step, acc } = fromMidi(midi); return noteName(step, acc); };

// ---------- The notes to learn, in order ----------
// "T39" is treble g¹, "B34f" is bass b (h flat). The same key in the other clef is a separate thing to learn.
const parse = (id) => {
  const [, clef, step, mark] = id.match(/^([TB])(\d+)([sf]?)$/);
  const acc = mark === "s" ? 1 : mark === "f" ? -1 : 0;
  return { id, clef, step: +step, acc, midi: toMidi(+step, acc) };
};

export const LEVELS = [
  { title: "Anchor notes", ids: "T35 T39 B31 B35 T42 B28" },
  { title: "Five fingers from c", ids: "T36 T37 T38 B32 B30 B29" },
  { title: "Below middle c", ids: "B34 B33" },
  { title: "Up to c²", ids: "T40 T41" },
  { title: "Upper treble", ids: "T43 T44 T45 T46" },
  { title: "Lower bass", ids: "B25 B27 B26" },
  { title: "First black keys", ids: "T38s T41f B34f B31s" },
  { title: "Ledger lines", ids: "T47 T48 T49 B24 B23 B22 B21 T34 T33 B36 B37" },
].map((level, index) => ({ ...level, number: index + 1, items: level.ids.split(" ").map(parse) }));

export const NOTES = LEVELS.flatMap((level) => level.items);

// ---------- Distances ----------
const ORDINAL = { 2: "2nd", 3: "3rd", 4: "4th", 5: "5th", 6: "6th", 8: "octave" };
export const DISTANCES = [2, 3, 4, 5, 6, 8].flatMap((size) => [1, -1].map((dir) => ({
  id: "I" + size + (dir > 0 ? "u" : "d"), size, dir, move: dir * (size - 1),
  label: ORDINAL[size] + (dir > 0 ? " up" : " down"),
})));

export const ITEMS = new Map([...NOTES, ...DISTANCES, ...PATTERNS, ...CHORDS, ...KEYS, ...DEGREES].map((item) => [item.id, item]));
export const listFor = (exercise) => ({ next: DISTANCES, rhythm: PATTERNS, chord: CHORDS, key: KEYS, ear: DEGREES }[exercise] ?? NOTES);
/** "note", "next", "rhythm", "chord", "key" or "ear", from the first letter of the id */
export const exerciseOf = (id) => ({ I: "next", R: "rhythm", Q: "chord", K: "key", E: "ear" }[id[0]] ?? "note");
export const itemName = (item) => (item.label ?? noteName(item.step, item.acc));
export const levelOf = (id) => LEVELS.find((level) => level.items.some((item) => item.id === id));
