// Draws the grand staff as SVG. One staff space is 10 units; y = 0 is the top treble line.

const NS = "http://www.w3.org/2000/svg";
const BASS_TOP = 100;                           // y of the top bass line
const CLEF = {
  T: { topStep: 45, offset: 0, middle: 41 },    // top line f², middle line h¹
  B: { topStep: 33, offset: BASS_TOP, middle: 29 },
};
export const noteY = (clef, step) => CLEF[clef].offset + (CLEF[clef].topStep - step) * 5;

export function el(name, attrs, parent) {
  const node = document.createElementNS(NS, name);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  parent?.append(node);
  return node;
}

// Hand-drawn clef shapes, placed so that (0,0) lies on the line the clef names (g¹ or f).
export function trebleClef(parent, x, y) {
  const g = el("g", { class: "clef", transform: `translate(${x} ${y})` }, parent);
  el("path", { class: "ink", d:
    "M 0.6,5.6 C -3.6,4.6 -5.2,0.4 -3.4,-3.6 C -1.4,-7.8 4,-9.4 8,-7 C 12.6,-4.2 13.4,2.6 10.4,6.8 " +
    "C 7.2,11.2 0.4,12 -4.6,9.6 C -11,6.6 -13.4,-0.6 -11,-7.4 C -8.4,-14.8 -1.2,-19.4 3.4,-26 C 6.4,-30.4 7.4,-36 5.4,-40.4 " +
    "C 4.4,-42.6 2.6,-43.4 1.2,-41.8 C -1.4,-38.8 -2.2,-33.4 -1.4,-28.4 L 5.2,16.4 C 6,21.6 3.4,25.4 -0.8,25.4 C -3.4,25.4 -5.4,24 -5.8,21.8" }, g);
  // Thicker parts of the pen stroke
  el("path", { class: "fill", d: "M -4.6,9.6 C -11,6.6 -13.4,-0.6 -11,-7.4 C -8.4,-14.8 -1.2,-19.4 3.4,-26 C -0.6,-17.6 -6.6,-13.6 -8.2,-6.6 C -9.6,-0.4 -8.2,5.8 -4.6,9.6 Z" }, g);
  el("path", { class: "fill", d: "M 8,-7 C 12.6,-4.2 13.4,2.6 10.4,6.8 C 8.4,9.6 5,10.9 1.6,10.8 C 8.6,8.6 11.2,-1 4,-8.2 Z" }, g);
  el("path", { class: "fill", d: "M 5.4,-40.4 C 7.4,-36 6.4,-30.4 3.4,-26 C 1.6,-23.4 -0.6,-21.1 -2.8,-18.8 C 1.4,-25 4.6,-31 3.6,-36.4 Z" }, g);
  el("circle", { class: "fill", cx: -3.6, cy: 21.6, r: 3 }, g);
}
export function bassClef(parent, x, y) {
  const g = el("g", { class: "clef", transform: `translate(${x} ${y})` }, parent);
  el("path", { class: "fill", d:
    "M -10,-0.6 C -10.4,-7 -5.4,-10.6 0.4,-10.6 C 7.6,-10.6 11.6,-5.8 11.4,0.4 C 11.1,10.6 2,18.6 -10.6,23.4 L -11,22.4 " +
    "C -0.6,17.4 6.6,10 6.8,0.2 C 6.9,-5.6 4.2,-9.2 -0.2,-9.2 C -4,-9.2 -7.4,-7 -7.8,-3.4 Z" }, g);
  el("circle", { class: "fill", cx: -6.4, cy: 0, r: 3.7 }, g);
  el("circle", { class: "fill", cx: 16.4, cy: -5, r: 1.9 }, g);
  el("circle", { class: "fill", cx: 16.4, cy: 5, r: 1.9 }, g);
}

/** A sharp (acc > 0), flat (acc < 0) or natural (acc = 0) centred on (x, y). */
export function accidental(parent, acc, x, y) {
  const g = el("g", { class: "acc", transform: `translate(${x} ${y})` }, parent);
  if (acc === 0) {
    el("path", { class: "thin", d: "M -3,-12 V 6 M 3,-6 V 12" }, g);
    el("path", { class: "thick", d: "M -3,-2.4 L 3,-4.4 M -3,4.4 L 3,2.4" }, g);
  } else if (acc > 0) {
    el("path", { class: "thin", d: "M -2,-11 V 13 M 2,-13 V 11" }, g);
    el("path", { class: "thick", d: "M -4.6,-3 L 4.6,-6 M -4.6,6 L 4.6,3" }, g);
  } else {
    el("path", { class: "thin", d: "M -3,-17 V 6" }, g);
    el("path", { class: "fill", d: "M -3,6 C 1,3.4 5,0.4 4.4,-3 C 3.8,-6 -0.4,-5.4 -3,-2.6 L -3,-0.8 C -1,-3.4 1.6,-3.8 1.6,-1.6 C 1.6,0.6 -0.8,2.8 -3,4.2 Z" }, g);
  }
}

function ledgerLines(parent, clef, step, x) {
  const { topStep } = CLEF[clef], bottomStep = topStep - 8;
  for (let s = topStep + 2; s <= step; s += 2) line(parent, x - 11, x + 11, noteY(clef, s), "ledger");
  for (let s = bottomStep - 2; s >= step; s -= 2) line(parent, x - 11, x + 11, noteY(clef, s), "ledger");
}
const line = (parent, x1, x2, y, cls) => el("line", { class: cls, x1, x2, y1: y, y2: y }, parent);

// Where the sharps and flats of a key signature sit, in order (fis cis gis …, b es as …)
export const SIGNATURE = {
  T: { sharp: [45, 42, 46, 43, 40, 44, 41], flat: [41, 44, 40, 43, 39, 42, 38] },
  B: { sharp: [31, 28, 32, 29, 26, 30, 27], flat: [27, 30, 26, 29, 25, 28, 24] },
};
const SIGN_X = 67, SIGN_GAP = 10;
/** Room a key signature takes after the clefs: fifths > 0 sharps, < 0 flats. */
export const signatureWidth = (fifths) => (fifths ? Math.abs(fifths) * SIGN_GAP + 9 : 0);
function signature(parent, fifths) {
  const g = el("g", { class: "signature" }, parent);
  for (const clef of ["T", "B"]) {
    SIGNATURE[clef][fifths > 0 ? "sharp" : "flat"].slice(0, Math.abs(fifths))
      .forEach((step, i) => accidental(g, Math.sign(fifths), SIGN_X + i * SIGN_GAP, noteY(clef, step)));
  }
}

/**
 * notes: [{ clef, step, acc, state }] left to right; state is "", "now", "done", "right" or "wrong".
 * A "wrong" note is drawn just after the one before it and takes no space of its own.
 * range: { top, bottom } in y units keeps the size steady from one card to the next.
 * key: sharps (> 0) or flats (< 0) at the start. width: to make a card narrower or wider than the notes need.
 */
export function drawStaff(notes, { range, spacing = 46, label = "Two staves", key = 0, width: wanted = null } = {}) {
  const ys = notes.map((n) => noteY(n.clef, n.step));
  const top = Math.min(-20, ...ys.map((y) => y - 14), range?.top ?? 0);
  const bottom = Math.max(152, ...ys.map((y) => y + 14), range?.bottom ?? 0);
  const count = notes.filter((n) => n.state !== "wrong").length;
  const shift = signatureWidth(key), width = wanted ?? Math.max(190, 92 + shift + count * spacing);
  const svg = el("svg", { class: "staff", viewBox: `0 ${top} ${width} ${bottom - top}`, role: "img", "aria-label": label });

  for (const start of [0, BASS_TOP]) for (let i = 0; i < 5; i++) line(svg, 14, width - 6, start + i * 10, "line");
  el("path", { class: "bar", d: `M 14,0 V ${BASS_TOP + 40} M ${width - 6},0 V ${BASS_TOP + 40}` }, svg);
  el("path", { class: "fill", d: "M 9.6,0 C 4,16 11.6,48 3,70 C 11.6,92 4,124 9.6,140 C 0,122 8,92 1.6,70 C 8,48 0,18 9.6,0 Z" }, svg);
  trebleClef(svg, 35, 30);
  bassClef(svg, 34, BASS_TOP + 10);
  if (key) signature(svg, key);

  let x = count === 1 ? 70 + shift + (width - 76 - shift) / 2 : 70 + shift + spacing * 0.6;
  notes.forEach((n, i) => {
    if (i) x += n.state === "wrong" ? 30 : spacing;
    const y = ys[i], { middle, offset, topStep } = CLEF[n.clef];
    const g = el("g", { class: "note " + (n.state ?? "") }, svg);
    ledgerLines(g, n.clef, n.step, x);
    const up = n.step < middle, midY = offset + (topStep - middle) * 5;
    const end = up ? Math.min(y - 34, midY) : Math.max(y + 34, midY);
    el("path", { class: "stem", d: up ? `M ${x + 5.7},${y - 1.6} V ${end}` : `M ${x - 5.7},${y + 1.6} V ${end}` }, g);
    el("ellipse", { class: "fill", cx: x, cy: y, rx: 6.6, ry: 4.5, transform: `rotate(-22 ${x} ${y})` }, g);
    if (n.acc) accidental(g, n.acc, x - 15, y);
  });
  return svg;
}

/** The vertical space a set of notes needs, so every card in a round has the same size. */
export function staffRange(notes) {
  const ys = notes.map((n) => noteY(n.clef, n.step));
  return { top: Math.min(...ys) - 14, bottom: Math.max(...ys) + 14 };
}
