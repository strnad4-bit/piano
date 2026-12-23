// The names of the keys: Czech (C, c, c¹, fis¹, b, h) or English (C2, C3, C4, F♯4, B♭3, B3).
export let style = "czech";
export const setNaming = (value) => { style = value === "english" ? "english" : "czech"; };

const CZECH = ["c", "cis", "d", "es", "e", "f", "fis", "g", "gis", "a", "b", "h"];
const ENGLISH = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"];
const RAISED = ["", "¹", "²", "³", "⁴", "⁵"];

export function midiName(midi) {
  const octave = Math.floor(midi / 12) - 1, key = midi % 12;            // c¹ = C4 = 60
  if (style === "english") return ENGLISH[key] + octave;
  return octave >= 3 ? CZECH[key] + (RAISED[octave - 3] ?? "") : CZECH[key][0].toUpperCase() + CZECH[key].slice(1);
}
