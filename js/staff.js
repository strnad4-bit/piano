// The signs of written music as SVG: clefs, accidentals and key signatures. One staff space is 10 units.

const NS = "http://www.w3.org/2000/svg";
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

// Where the sharps and flats of a key signature sit, in order (fis cis gis …, b es as …)
export const SIGNATURE = {
  T: { sharp: [45, 42, 46, 43, 40, 44, 41], flat: [41, 44, 40, 43, 39, 42, 38] },
  B: { sharp: [31, 28, 32, 29, 26, 30, 27], flat: [27, 30, 26, 29, 25, 28, 24] },
};
