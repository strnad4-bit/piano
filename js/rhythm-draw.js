// Draws a line of rhythm as SVG. The notes sit on one line; stems go up. One staff space is 10 units.
import { el } from "./staff.js";
import { countName } from "./rhythms.js";

const ROW = 96, TOP = 42;                            // height of a row, and how much of it is above the line
const SIGNATURE = 34, PAD = 15;                      // room for the time signature, and before each bar's first note
const room = (d) => Math.max(17, 30 * (d / 12) ** 0.55);   // longer notes get more space, but not in proportion

const BARE = { first: 2, later: 2, pad: 9, right: 0 };
/**
 * Splits the bars into rows and finds the place of every note.
 * first, later: room at the start of the first and the other rows; row, top: height of a row and how much of it is above y = 0
 */
export function arrange(line, perRow, { first = SIGNATURE, later = 6, pad = PAD, right = 6, row: height = ROW, top = TOP } = {}) {
  const rows = [];
  let row = null, real = perRow;
  line.bars.forEach((bar, i) => {
    if (real === perRow && !(row && bar.pickup)) { rows.push(row = { bars: [] }); real = 0; }
    row.bars.push(i);
    if (!bar.pickup) real++;
  });
  const inBar = (i) => line.events.filter((e) => e.bar === i);
  for (const r of rows) {
    r.lead = r === rows[0] ? first : later;
    r.notes = r.bars.flatMap(inBar).reduce((sum, e) => sum + room(e.d), 0);
    r.width = r.lead + r.bars.length * pad + r.notes;
  }
  const width = Math.max(...rows.map((r) => r.width)) + right, place = new Map(), bars = [];
  rows.forEach((r, n) => {
    const stretch = (width - right - r.lead - r.bars.length * pad) / r.notes;
    let x = r.lead;
    r.y = top + n * height;
    for (const i of r.bars) {
      const left = x;
      x += pad;
      for (const e of inBar(i)) { place.set(e, { x, y: r.y, row: n }); x += room(e.d) * stretch; }
      bars[i] = { left, right: x, y: r.y };
    }
    r.right = x;
  });
  return { rows, width, height: rows.length * height, place, bars };
}

/** How many bars per row make the notes largest in the space there is. */
export function bestRows(line, width, height, sizes = {}) {
  const options = [4, 2, 1].map((perRow) => { const a = arrange(line, perRow, sizes); return { perRow, scale: Math.min(width / a.width, height / a.height) }; });
  return options.sort((a, b) => b.scale - a.scale)[0].perRow;
}

function head(g, x, y, d) {
  if (d === 48) el("ellipse", { class: "hollow", cx: x, cy: y, rx: 7, ry: 4.1 }, g);
  else if (d >= 24) el("ellipse", { class: "hollow", cx: x, cy: y, rx: 5.7, ry: 3.6, transform: `rotate(-24 ${x} ${y})` }, g);
  else el("ellipse", { class: "fill", cx: x, cy: y, rx: 6.4, ry: 4.4, transform: `rotate(-22 ${x} ${y})` }, g);
  if ([36, 18, 9].includes(d)) el("circle", { class: "fill", cx: x + 11, cy: y - 4.5, r: 1.9 }, g);
}

export function rest(g, x, y, d) {
  if (d === 24) el("rect", { class: "fill", x: x - 6.5, y: y - 5.4, width: 13, height: 5.4 }, g);
  else if (d === 12) el("path", { class: "fill", d: `M ${x - 2.6},${y - 14} L ${x + 3.8},${y - 5.6} C ${x + 0.6},${y - 2.4} ${x + 0.9},${y + 0.6} ${x + 4.8},${y + 5} ` +
    `C ${x - 0.4},${y + 3.2} ${x - 2.4},${y + 6.2} ${x + 1.6},${y + 11.4} C ${x - 5.6},${y + 8.6} ${x - 5.4},${y + 1.6} ${x + 0.4},${y + 2.6} L ${x - 4.2},${y - 3.2} C ${x - 0.6},${y - 6.8} ${x - 0.4},${y - 9.6} ${x - 2.6},${y - 14} Z` }, g);
  else {
    el("circle", { class: "fill", cx: x - 2.6, cy: y - 5, r: 2.5 }, g);
    el("path", { class: "stem", d: `M ${x - 3.4},${y - 3} C ${x},${y - 2} ${x + 3.2},${y - 4.4} ${x + 4.4},${y - 7.4} L ${x - 0.2},${y + 9}` }, g);
  }
}

/**
 * options:
 *  perRow   bars in one row
 *  counts   show what to count under the notes
 *  result   what score() returned: colours the notes and shows the taps
 *  tick     length of a tick in ms, needed with result
 *  bare     a small picture without time signature and bar lines
 */
export function drawRhythm(line, { perRow = 2, counts = false, result = null, tick = 1, bare = false, label = "Rhythm" } = {}) {
  const a = arrange(line, perRow, bare ? BARE : {});
  const svg = el("svg", { class: "rhythm", viewBox: bare ? `0 5 ${a.width} 55` : `0 0 ${a.width} ${a.height}`, role: "img", "aria-label": label });
  const barBoxes = line.bars.map((b, i) => el("rect", { class: "bar-box", x: a.bars[i].left, y: a.bars[i].y - TOP + 2, width: a.bars[i].right - a.bars[i].left, height: ROW - 6, rx: 6 }, svg));

  a.rows.forEach((r, n) => {
    if (!bare) el("line", { class: "line", x1: 4, x2: r.right, y1: r.y, y2: r.y }, svg);
    if (!bare && n === 0) {
      const text = (s, y) => { el("text", { class: "signature", x: 15, y }, svg).textContent = s; };
      text(line.meter, r.y - 3); text(line.meter === 6 ? 8 : 4, r.y + 17);
    }
    if (!bare) for (const i of r.bars) {
      const last = i === line.bars.length - 1, x = a.bars[i].right;
      el("path", { class: "bar", d: last ? `M ${x - 4},${r.y - 18} V ${r.y + 18}` : `M ${x},${r.y - 18} V ${r.y + 18}` }, svg);
      if (last) el("path", { class: "bar end", d: `M ${x},${r.y - 18} V ${r.y + 18}` }, svg);
    }
  });

  const state = new Map((result?.notes ?? []).map((n) => [n.event, n]));
  const groups = new Map();
  for (const e of line.events) {
    const key = e.figure + ":" + e.bar;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const marks = new Map();
  for (const group of groups.values()) {
    const beamed = group.length > 1 && group.every((e) => !e.rest && e.d < 12);
    for (const e of group) {
      const { x, y } = a.place.get(e), s = state.get(e)?.state;
      const g = el("g", { class: "note" + (s ? (s === "right" ? " right" : " wrong") : "") }, svg);
      marks.set(e, g);
      if (e.rest) { rest(g, x, y, e.d); continue; }
      head(g, x, y, e.d);
      if (e.d < 48) el("path", { class: "stem", d: `M ${x + 5.6},${y - 1.6} V ${y - 33}` }, g);
      if (e.d < 12 && !beamed) el("path", { class: "fill", d: `M ${x + 5},${y - 33} c 0.6,7 9.6,9 7,21 c 0.4,-7 -3,-10 -7,-12 Z` }, g);
    }
    if (!beamed) continue;
    const at = (e) => a.place.get(e).x + 5.6, y = a.place.get(group[0]).y, g = el("g", { class: "note" }, svg);
    el("rect", { class: "fill", x: at(group[0]) - 0.6, y: y - 34, width: at(group.at(-1)) - at(group[0]) + 1.2, height: 4.6 }, g);
    group.forEach((e, i) => {                          // the second beam of sixteenths
      if (e.d !== 3) return;
      const next = group[i + 1], before = group[i - 1];
      if (next?.d === 3) el("rect", { class: "fill", x: at(e) - 0.6, y: y - 26.4, width: at(next) - at(e) + 1.2, height: 4.6 }, g);
      else if (before && before.d !== 3) el("rect", { class: "fill", x: at(e) - 7.5, y: y - 26.4, width: 8, height: 4.6 }, g);
    });
  }
  // Ties
  line.events.forEach((e, i) => {
    if (!e.tie) return;
    const to = a.place.get(e), from = a.place.get(line.events[i - 1]);
    const curve = (x1, x2, y) => el("path", { class: "fill", d: `M ${x1},${y + 8} Q ${(x1 + x2) / 2},${y + 17} ${x2},${y + 8} Q ${(x1 + x2) / 2},${y + 14} ${x1},${y + 8} Z` }, svg);
    if (from.row === to.row) curve(from.x + 2, to.x - 2, to.y);
    else { curve(from.x + 2, from.x + 20, from.y); curve(to.x - 20, to.x - 2, to.y); }
  });

  if (counts) drawCounts(svg, line, a);
  if (result) drawTaps(svg, line, a, result, tick);
  return { svg, bars: barBoxes, marks };
}

/** x of any moment in the line, between the notes around it. */
export function xAt(line, a, t) {
  const e = line.events.findLast((x) => x.t <= t) ?? line.events[0];
  const here = a.place.get(e), next = line.events[line.events.indexOf(e) + 1], there = next && a.place.get(next);
  const end = there && there.row === here.row ? there.x : a.bars[e.bar].right;
  return { x: here.x + ((t - e.t) / e.d) * (end - here.x), y: here.y };
}

function drawCounts(svg, line, a) {
  // Inside dotted notes the counts in between are shown too, because that is where they help most
  const inside = (at) => line.meter !== 6 && line.events.some((e) => ((e.d === 18 && at === e.t + 6) || (e.d === 9 && (at - e.t) % 3 === 0)) && at > e.t && at < e.t + e.d);
  const played = new Set(line.events.filter((e) => !e.rest && !e.tie).map((e) => e.t)), starts = new Set(line.events.map((e) => e.t));
  for (const bar of line.bars) for (let t = 0; t < bar.length; t += 3) {
    const at = bar.start + t, name = countName(line.meter, t + bar.offset);
    const beat = /\d/.test(name);
    if (!name || (!beat && !starts.has(at) && !inside(at))) continue;
    const { x, y } = xAt(line, a, at);
    el("text", { class: "count" + (played.has(at) ? " on" : ""), x, y: y + 31 }, svg).textContent = name;
  }
}

/** Your taps under the notes: a thin mark where the note is, a dot where you tapped. */
function drawTaps(svg, line, a, result, tick) {
  for (const { event, state, off } of result.notes) {
    const { x, y } = a.place.get(event);
    el("line", { class: "aim", x1: x, x2: x, y1: y + 37, y2: y + 49 }, svg);
    if (state === "missed") { el("circle", { class: "miss", cx: x, cy: y + 43, r: 3.2 }, svg); continue; }
    const there = xAt(line, a, Math.max(0, event.t + off / tick)), dx = Math.max(-16, Math.min(16, there.y === y ? there.x - x : 0));
    el("circle", { class: "tap " + state, cx: x + dx, cy: y + 43, r: 3.2 }, svg);
    if (state !== "right") {
      const s = state === "early" ? -1 : 1, tip = x + dx + s * 9;
      el("path", { class: "arrow", d: `M ${tip},${y + 43} l ${-s * 4},-3.2 v 6.4 Z` }, svg);
    }
  }
  for (const t of result.extra) {
    const { x, y } = xAt(line, a, Math.max(0, Math.min(line.length - 0.1, t)));
    el("path", { class: "extra", d: `M ${x - 3},${y + 40} l 6,6 m 0,-6 l -6,6` }, svg);
  }
}
