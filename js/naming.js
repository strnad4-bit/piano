// How notes are named: Czech (c d e f g a h, fis, b) or English (C D E F G A B, F♯, B♭).
// Kept on its own so that every other module can read it without importing each other.

export let style = "czech";
export const setNaming = (value) => { style = value === "english" ? "english" : "czech"; };

/** A note without its octave. letter: 0 = c … 6 = h; acc: -2 … 2. Czech: fis, es, b. English: F♯, E♭, B♭. */
export function pitchName(letter, acc = 0) {
  const l = "cdefgah"[letter];
  if (style === "english") return (l === "h" ? "B" : l.toUpperCase()) + (acc > 0 ? "♯".repeat(acc) : "♭".repeat(-acc));
  if (acc > 0) return l + "is".repeat(acc);
  if (acc === -1) return { e: "es", a: "as", h: "b" }[l] ?? l + "es";
  if (acc === -2) return { e: "eses", a: "asas", h: "heses" }[l] ?? l + "eses";
  return l;
}
