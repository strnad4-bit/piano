// Draws a melody for one hand: one staff per row, with bars, stems, beams and rests. One staff space is 10 units,
// y = 0 is the top line.
import { el, trebleClef, bassClef } from "./staff.js";
import { arrange, bestRows, rest, xAt } from "./rhythm-draw.js";
import { onsets } from "./rhythms.js";
import { midiName } from "./notes.js";

const TOP_STEP = { T: 45, B: 33 };                     // the notes on the top lines: f² and a
const LANE = 14;                                       // the strip under a row that shows how you played

/** Heights that don't depend on the width: noteheads, stems and beams. */
function shape(phrase) {
  const y = (e) => (TOP_STEP[phrase.clef] - e.step) * 5, parts = new Map(), groups = new Map();
  for (const e of phrase.events) {
    if (e.rest) continue;
    const key = e.d < 12 ? e.figure + ":" + e.bar : e;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const beams = [];
  for (const group of groups.values()) {
    const ys = group.map(y), up = Math.max(...ys) - 20 > 20 - Math.min(...ys), s = up ? -1 : 1;      // towards the middle line
    if (group.length === 1) {
      const tip = up ? Math.min(ys[0] - 33, 20) : Math.max(ys[0] + 33, 20);
      parts.set(group[0], { y: ys[0], up, tip, flag: group[0].d < 12 });
      continue;
    }
    const n = group.length - 1, slope = Math.max(-9, Math.min(9, ys[n] - ys[0]));
    const at = (i) => ys[0] + s * 32 + slope * (i / n);
    const push = Math.max(0, ...ys.map((v, i) => 27 - s * (at(i) - v)));                             // no stem gets too short
    group.forEach((e, i) => parts.set(e, { y: ys[i], up, tip: at(i) + s * push, flag: false }));
    beams.push({ group, up });
  }
  let top = phrase.clef === "T" ? -18 : -8, bottom = phrase.clef === "T" ? 58 : 46;
  for (const p of parts.values()) { top = Math.min(top, p.y - 8, p.tip - 2); bottom = Math.max(bottom, p.y + 8, p.tip + 2); }
  if (phrase.size <= 5) top -= 12;                      // room for the finger number
  return { parts, beams, top, bottom, sizes: { first: 66, later: 44, pad: 14, right: 4, row: bottom - top + LANE + 8, top: 2 - top } };
}

export const phraseRows = (phrase, width, height) => bestRows(phrase, width, height, shape(phrase).sizes);

/** perRow: bars in one row. result: what judge() returned. tick: length of a tick in ms, needed with result. */
export function drawPhrase(phrase, { perRow = 2, result = null, tick = 1, label = "Melody" } = {}) {
  const { parts, beams, top, bottom, sizes } = shape(phrase), a = arrange(phrase, perRow, sizes);
  const svg = el("svg", { class: "rhythm tune", viewBox: `0 0 ${a.width} ${a.height}`, role: "img", "aria-label": label });
  const boxes = phrase.bars.map((b, i) => el("rect", { class: "bar-box", x: a.bars[i].left, y: a.bars[i].y + top, width: a.bars[i].right - a.bars[i].left, height: bottom - top + LANE, rx: 6 }, svg));

  a.rows.forEach((r, n) => {
    for (let i = 0; i < 5; i++) el("line", { class: "line", x1: 4, x2: r.right, y1: r.y + i * 10, y2: r.y + i * 10 }, svg);
    if (phrase.clef === "T") trebleClef(svg, 22, r.y + 30); else bassClef(svg, 20, r.y + 10);
    if (n === 0) [phrase.meter, phrase.meter === 6 ? 8 : 4].forEach((s, i) => { el("text", { class: "signature", x: 52, y: r.y + 19.4 + i * 20 }, svg).textContent = s; });
    else el("text", { class: "count", x: 8, y: r.y - 6 }, svg).textContent = r.bars[0] + (phrase.bars[0].pickup ? 0 : 1);      // bar number
    for (const i of r.bars) {
      const last = i === phrase.bars.length - 1, x = a.bars[i].right;
      el("path", { class: "bar", d: `M ${last ? x - 5 : x},${r.y} V ${r.y + 40}` }, svg);
      if (last) el("path", { class: "bar end", d: `M ${x - 1.2},${r.y} V ${r.y + 40}` }, svg);
    }
  });

  const layers = phrase.bars.map(() => el("g", {}, svg)), marks = new Map();       // one group per bar, so that a bar can fade
  const state = new Map((result?.notes ?? []).map((n) => [n.event, n.state]));
  for (const e of phrase.events) {
    const { x, y: row } = a.place.get(e), s = state.get(e);
    const g = el("g", { class: "note" + (s ? (s === "right" ? " right" : " wrong") : "") }, layers[e.bar]);
    marks.set(e, g);
    if (e.rest) { rest(g, x, row + 20, e.d); continue; }
    const p = parts.get(e), y = row + p.y, side = p.up ? 5.7 : -5.7;
    for (let k = -10; k >= p.y; k -= 10) el("line", { class: "line", x1: x - 11, x2: x + 11, y1: row + k, y2: row + k }, g);
    for (let k = 50; k <= p.y; k += 10) el("line", { class: "line", x1: x - 11, x2: x + 11, y1: row + k, y2: row + k }, g);
    if (e.d < 48) el("path", { class: "stem", d: `M ${x + side},${y + (p.up ? -1.6 : 1.6)} V ${row + p.tip}` }, g);
    if (e.d === 48) el("ellipse", { class: "hollow", cx: x, cy: y, rx: 7, ry: 4.1 }, g);
    else if (e.d >= 24) el("ellipse", { class: "hollow", cx: x, cy: y, rx: 5.7, ry: 3.6, transform: `rotate(-24 ${x} ${y})` }, g);
    else el("ellipse", { class: "fill", cx: x, cy: y, rx: 6.4, ry: 4.4, transform: `rotate(-22 ${x} ${y})` }, g);
    if ([36, 18].includes(e.d)) el("circle", { class: "fill", cx: x + 11.5, cy: p.y % 10 === 0 ? y - 5 : y, r: 1.9 }, g);        // a dot sits in a space
    if (p.flag) {
      const k = p.up ? 1 : -1;
      el("path", { class: "fill", d: `M ${x + side - 0.6},${row + p.tip} c 0.6,${7 * k} 9.6,${9 * k} 7,${21 * k} c 0.4,${-7 * k} -3,${-10 * k} -7,${-12 * k} Z` }, g);
    }
  }
  for (const { group, up } of beams) {
    const side = up ? 5.7 : -5.7, end = (e) => { const { x, y } = a.place.get(e); return [x + side, y + parts.get(e).tip]; };
    const [x1, y1] = end(group[0]), [x2, y2] = end(group.at(-1)), h = up ? 4.6 : -4.6;
    el("path", { class: "fill", d: `M ${x1 - 0.6},${y1} L ${x2 + 0.6},${y2} v ${h} L ${x1 - 0.6},${y1 + h} Z` }, layers[group[0].bar]);
  }
  phrase.events.forEach((e, i) => {                     // ties, on the side without stems
    if (!e.tie) return;
    const before = phrase.events[i - 1], to = a.place.get(e), from = a.place.get(before), k = parts.get(e).up ? 1 : -1;
    const curve = (x1, x2, y) => el("path", { class: "fill", d: `M ${x1},${y + 7 * k} Q ${(x1 + x2) / 2},${y + 15 * k} ${x2},${y + 7 * k} Q ${(x1 + x2) / 2},${y + 12 * k} ${x1},${y + 7 * k} Z` }, layers[e.bar]);
    if (from.row === to.row) curve(from.x + 3, to.x - 3, to.y + parts.get(e).y);
    else { curve(from.x + 3, from.x + 20, from.y + parts.get(before).y); curve(to.x - 20, to.x - 3, to.y + parts.get(e).y); }
  });
  if (phrase.size <= 5) {                               // which finger starts: 1 = thumb
    const first = onsets(phrase)[0], { x, y } = a.place.get(first), p = parts.get(first), degree = first.step - phrase.low;
    el("text", { class: "finger", x, y: y + Math.min(p.y - 9, p.up ? p.tip - 4 : p.y - 9, -5) }, layers[first.bar]).textContent = phrase.clef === "T" ? degree + 1 : 5 - degree;
  }
  if (result) drawPlayed(svg, phrase, a, result, tick, bottom + LANE / 2 + 2);
  return { svg, bars: boxes, layers, marks };
}

/** Under every note: a green dot for right, an arrow for early or late, the name of a wrong key, an open circle for nothing. */
function drawPlayed(svg, phrase, a, result, tick, lane) {
  for (const { event, state, off, got } of result.notes) {
    const { x, y: row } = a.place.get(event), y = row + lane;
    if (state === "missed") { el("circle", { class: "miss", cx: x, cy: y, r: 3.2 }, svg); continue; }
    if (state === "wrong") { el("text", { class: "played", x, y: y + 4 }, svg).textContent = midiName(got); continue; }
    const there = xAt(phrase, a, Math.max(0, event.t + off / tick)), dx = Math.max(-9, Math.min(9, there.y === row ? there.x - x : 0));
    el("line", { class: "aim", x1: x, x2: x, y1: y - 6, y2: y + 6 }, svg);
    el("circle", { class: "tap " + state, cx: x + dx, cy: y, r: 3.2 }, svg);
    if (state !== "right") {
      const s = state === "early" ? -1 : 1, tip = x + dx + s * 9;
      el("path", { class: "arrow", d: `M ${tip},${y} l ${-s * 4},-3.2 v 6.4 Z` }, svg);
    }
  }
  for (const { tick: t } of result.extra) {
    const { x, y: row } = xAt(phrase, a, Math.max(0, Math.min(phrase.length - 0.1, t)));
    el("path", { class: "extra", d: `M ${x - 3},${row + lane - 3} l 6,6 m 0,-6 l -6,6` }, svg);
  }
}
