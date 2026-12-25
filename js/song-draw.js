// Draws a song in rows of bars, or in one long line: the melody on the treble staff, the left hand on the bass staff,
// chord names above.
// One staff space is 10 units. Within a row, y = 0 is the top treble line and BASS the top bass line.
import { el, trebleClef, bassClef, accidental, SIGNATURE } from "./staff.js";
import { chordName, keyAcc } from "./songs.js";

const TOP = { T: 45, B: 33 }, MIDDLE = { T: 41, B: 29 }, BASS = 92;
const PAD = 10, SIGN_X = 46, SIGN_GAP = 10, METER_ROOM = 26, LEAST = 0.8;      // LEAST: the smallest size of the rows
const yOf = (clef, step) => (clef === "T" ? 0 : BASS) + (TOP[clef] - step) * 5;
const onLine = (clef, step) => (TOP[clef] - step) % 2 === 0;
const DOTTED = [72, 36, 18, 9], LOOK = { 2: 3, 4: 6, 8: 12, 16: 24 };                   // LOOK: lengths under a 3, and the usual ones that look the same
const beamed = (e) => e.d < 12 && e.d !== 8, sixteenth = (e) => e?.d === 3 || e?.d === 2;
let pen = null;                                                             // measures chord names in the font of style.css
const nameWidth = (text) => { if (!pen) { pen = document.createElement("canvas").getContext("2d"); pen.font = '700 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; } return pen.measureText(text).width; };

/**
 * staves: [{ clef: "T" | "B", events, faint, fingers }], with fingers from fingers.js or without. width: the pixels there are, to choose how many bars go in a row.
 * line: true draws one long line instead, for the player: its clefs and key signature are a picture of their own
 * (head), so that they can stay in place while the music moves.
 * Returns the picture and what is needed to mark notes and to find the place of a moment.
 */
export function drawSong(song, staves, { width = 600, label = "", line = false } = {}) {
  // Longer notes get more space, but not in proportion. In the moving line nearly so, or it would speed up and slow down.
  const room = (d) => Math.max(17, line ? 30 * (d / 12) ** 0.8 : 28 * (d / 12) ** 0.55);
  const grand = staves.some((s) => s.clef === "B"), all = [];
  for (const s of staves) for (const e of s.events) all.push({ e, clef: s.clef, faint: s.faint });
  const info = new Map(all.map((x) => [x.e, { clef: x.clef, faint: x.faint }])), numbered = staves.some((s) => s.fingers);

  // ---------- Stems, beams, heads beside each other, accidentals: all that doesn't depend on where a note is ----------
  const groups = [];
  for (const s of staves) {
    let group = [];
    const close = () => { if (group.length > 1) groups.push({ clef: s.clef, events: group }); else if (group.length) info.get(group[0]).single = true; group = []; };
    for (const e of s.events) {
      if (e.rest) { close(); continue; }
      const beat = Math.floor((e.t - song.bars[e.bar].start) / song.bars[e.bar].meter.beam), last = group.at(-1);
      if (!beamed(e) || !last || last.bar !== e.bar || last.beat !== beat) close();
      if (beamed(e)) { e.beat = beat; group.push(e); } else info.get(e).single = true;
    }
    close();
  }
  const farthest = (clef, events) => events.flatMap((e) => e.notes).reduce((a, n) => (Math.abs(n.step - MIDDLE[clef]) > Math.abs(a.step - MIDDLE[clef]) ? n : a));
  for (const g of groups) { g.up = farthest(g.clef, g.events).step < MIDDLE[g.clef]; for (const e of g.events) Object.assign(info.get(e), { up: g.up, group: g }); }
  // Notes under a 3: as many as fill one or more beats. Three eighths have the 3 at their beam, others a bracket, with the stems on one side
  const thirds = [];
  for (const s of staves) for (let n = 0; n < s.events.length; n++) {
    if (!LOOK[s.events[n].d]) continue;
    const events = [s.events[n]];
    const whole = events[0].d === 2 ? 6 : 12;                                  // sixteenths under a 3 fill half a beat
    let sum = events[0].d;
    while (sum % whole && LOOK[s.events[n + 1]?.d] && s.events[n + 1].bar === events[0].bar) { events.push(s.events[++n]); sum += events.at(-1).d; }
    const notes = events.filter((e) => !e.rest);
    if (sum % whole || !notes.length || (events.length === 3 && events.every((e) => e.d === 4 && info.get(e).group?.events.length === 3))) continue;
    const up = notes.map((e) => info.get(e)).find((i) => i.group)?.up ?? farthest(s.clef, notes).step < MIDDLE[s.clef];
    for (const e of notes) { info.get(e).bracket = true; if (!info.get(e).group) info.get(e).up = up; }
    thirds.push({ events, up, clef: s.clef });
  }
  for (const { e, clef } of all) {
    const i = info.get(e);
    if (e.rest) continue;
    if (i.up === undefined) i.up = farthest(clef, [e]).step < MIDDLE[clef];
    // A second in a chord: one of the two heads goes to the other side of the stem
    const order = e.notes.map((n, k) => k).sort((a, b) => e.notes[a].step - e.notes[b].step);
    i.shift = e.notes.map(() => 0);
    if (i.up) { for (let k = 1; k < order.length; k++) if (e.notes[order[k]].step - e.notes[order[k - 1]].step === 1 && !i.shift[order[k - 1]]) i.shift[order[k]] = 11.4; }
    else for (let k = order.length - 2; k >= 0; k--) if (e.notes[order[k + 1]].step - e.notes[order[k]].step === 1 && !i.shift[order[k + 1]]) i.shift[order[k]] = -11.4;
  }
  // Accidentals as on paper: whatever the key signature or an earlier sign in the bar doesn't already say
  for (const s of staves) {
    let memory = new Map(), bar = -1;
    for (const e of s.events) {
      if (e.bar !== bar) { memory = new Map(); bar = e.bar; }
      if (e.rest) continue;
      const i = info.get(e);
      i.accs = e.notes.map((n) => {
        const now = memory.has(n.step) ? memory.get(n.step) : keyAcc(song.key, n.letter);
        if (e.tie || n.acc === now) return null;
        memory.set(n.step, n.acc);
        return n.acc;
      });
      // Columns for the signs, so that signs close together don't overlap
      const columns = [];
      i.accCol = i.accs.map(() => 0);
      e.notes.map((n, k) => k).filter((k) => i.accs[k] !== null).sort((a, b) => e.notes[b].step - e.notes[a].step).forEach((k) => {
        let c = 0;
        while ((columns[c] ?? []).some((st) => Math.abs(st - e.notes[k].step) < 6)) c++;
        (columns[c] ??= []).push(e.notes[k].step);
        i.accCol[k] = c;
      });
      i.accColumns = columns.length;
    }
  }

  // ---------- Across: columns of notes that start together, bars, rows ----------
  const inBar = song.bars.map(() => []);
  for (const { e } of all) inBar[e.bar].push(e);
  const columns = song.bars.map((b, k) => {
    const times = [...new Set(inBar[k].map((e) => e.t))].sort((x, y) => x - y);
    return times.map((t, n) => {
      const here = inBar[k].filter((e) => e.t === t), end = times[n + 1] ?? b.start + b.length;
      const signs = Math.max(0, ...here.map((e) => info.get(e).accColumns ?? 0)), lefts = here.some((e) => info.get(e).shift?.some((s) => s < 0));
      const rights = here.some((e) => info.get(e).shift?.some((s) => s > 0)), dots = here.some((e) => DOTTED.includes(e.d));
      return { t, before: (signs ? 5 + signs * 9 : 0) + (lefts ? 11 : 0), width: room(end - t) + (rights ? 10 : 0) + (dots ? 6 : 0) };
    });
  });
  // Two chord names in a row need room beside each other: the notes between them move apart
  let name = null;                                      // the last name: how wide it is, how far it is to here, and the columns since then with the part that counts
  const upTo = (c, part) => { if (name && part) { name.there += c.width * part; name.since.push([c, part]); } };
  song.bars.forEach((b, k) => {
    columns[k].forEach((c, n) => {
      const end = columns[k][n + 1]?.t ?? b.start + b.length;
      let from = 0;                                     // a chord may also come in while a long note goes on
      if (name) name.there += c.before;
      for (const seg of song.segments[k]) {
        const at = b.start + seg.at, part = (at - c.t) / (end - c.t);
        if (!seg.shown || at < c.t || at >= end) continue;
        upTo(c, part - from);
        // xAt leaves 6 free at the end of a row, which brings a chord inside a long note nearer
        if (name) { const more = Math.max(0, name.width + (part ? 6 : 0) - name.there) / name.since.reduce((s, [, p]) => s + p, 0); for (const [s] of name.since) s.width += more; }
        name = { width: nameWidth(chordName(seg.chord)) + 5 + (part ? PAD : 0), there: 0, since: [] };
        from = part;
      }
      upTo(c, 1 - from);
    });
    if (name) name.there += PAD + (song.bars[k + 1]?.newMeter ? METER_ROOM : 0);
  });
  const barWidth = (k) => PAD + (song.bars[k].newMeter ? METER_ROOM : 0) + columns[k].reduce((s, c) => s + c.before + c.width, 0);
  const keyWidth = song.key ? Math.abs(song.key) * SIGN_GAP : 0, lead = (first) => (line ? 4 : SIGN_X + keyWidth) + (first ? METER_ROOM : 0);
  const rowsFor = (perRow) => {
    const rows = [];
    let row = null, real = perRow;
    song.bars.forEach((b, k) => {
      if (real >= perRow && !(row && b.pickup)) { rows.push(row = { bars: [] }); real = 0; }
      row.bars.push(k);
      if (!b.pickup) real++;
    });
    rows.forEach((r, n) => { r.natural = lead(n === 0) + r.bars.reduce((s, k) => s + barWidth(k), 0) + 6; });
    return rows;
  };
  let rows = null;
  for (const perRow of line ? [song.bars.length] : [4, 3, 2, 1]) {               // four bars at most, the length of a phrase
    rows = rowsFor(perRow);
    rows.perRow = perRow;
    if (width / Math.max(...rows.map((r) => r.natural)) >= LEAST) break;
  }
  const W = Math.max(...rows.map((r) => r.natural));
  const stretchOf = (r) => 1 + (W - r.natural) / r.bars.reduce((s, k) => s + columns[k].reduce((a, c) => a + c.width, 0), 0);
  const usual = rows.length > 1 ? stretchOf(rows[0]) : 1;
  const place = new Map(), bars = [];
  rows.forEach((r, n) => {
    const short = n === rows.length - 1 && rows.length > 1 && r.bars.filter((k) => !song.bars[k].pickup).length < rows.perRow;
    const stretch = short ? Math.min(stretchOf(r), usual) : stretchOf(r);
    let x = lead(n === 0);
    for (const k of r.bars) {
      const left = x;
      x += PAD + (song.bars[k].newMeter ? METER_ROOM : 0);
      for (const c of columns[k]) { x += c.before; c.x = x; x += c.width * stretch; }
      bars[k] = { left, right: x, row: n, meterX: left + PAD / 2 + METER_ROOM / 2 };
    }
    r.right = x;
    for (const k of r.bars) for (const e of inBar[k]) place.set(e, columns[k].find((c) => c.t === e.t).x);
  });

  // ---------- Stem ends, now that the places are known ----------
  for (const { e, clef } of all) {
    const i = info.get(e);
    if (e.rest || e.d >= 48 || i.group) continue;
    const ys = e.notes.map((n) => yOf(clef, n.step)), middle = yOf(clef, MIDDLE[clef]);
    i.tip = i.up ? Math.min(Math.min(...ys) - 33, middle) : Math.max(Math.max(...ys) + 33, middle);
    i.flags = beamed(e) ? (sixteenth(e) ? 2 : 1) : 0;
  }
  for (const g of groups) {
    const s = g.up ? -1 : 1, near = g.events.map((e) => { const ys = e.notes.map((n) => yOf(g.clef, n.step)); return g.up ? Math.min(...ys) : Math.max(...ys); });
    const x0 = place.get(g.events[0]), x1 = place.get(g.events.at(-1)), slope = Math.max(-8, Math.min(8, near.at(-1) - near[0]));
    const at = (e) => near[0] + s * 32 + slope * ((place.get(e) - x0) / (x1 - x0 || 1));
    const push = Math.max(0, ...g.events.map((e, k) => 26 - s * (at(e) - near[k])));
    for (const e of g.events) info.get(e).tip = at(e) + s * push;
  }

  // ---------- Finger numbers: above the melody, below the left hand, clear of stems, beams, brackets and ties ----------
  for (const s of staves) {
    if (!s.fingers) continue;
    const inThird = new Map(thirds.filter((x) => x.clef === s.clef).flatMap((x) => x.events.map((e) => [e, x])));
    let before = null;
    s.events.forEach((e, n) => {
      const f = s.fingers.get(e), i = info.get(e);
      if (!f) { if (e.rest) before = null; return; }
      const same = f.length > 1 && before?.f.join() === f.join() && before.notes === e.notes.map((x) => x.midi).join();      // the same chord again
      before = { f, notes: e.notes.map((x) => x.midi).join() };
      if (same) return;
      const up = s.clef === "T", k = up ? -1 : 1, edge = up ? Math.min : Math.max, ys = e.notes.map((x) => yOf(s.clef, x.step));
      let y = edge(up ? -4 : BASS + 44, edge(...ys) + 8 * k);
      const group = i.group;
      if (i.tip !== undefined && i.up === up) y = edge(y, i.tip + 4 * k);
      if (group && i.up === up && e !== group.events[up ? 0 : group.events.length - 1]) {      // a slanted beam is higher beside the stem, over the number
        const [a, b] = [group.events[0], group.events.at(-1)], slant = (info.get(b).tip - info.get(a).tip) / (place.get(b) - place.get(a));
        y = edge(y, i.tip + slant * 9.5 * k + 3 * k);
      }
      if (i.up !== up && s.events[n + 1]?.tie) y = edge(y, edge(...ys) + 13 * k);
      if (group && i.up === up && group.events.length === 3 && group.events.every((x) => x.d === 4)) y = edge(y, i.tip + 15 * k);
      const third = inThird.get(e);
      if (third && third.up === up) y = edge(y, edge(...third.events.map((x) => (x.rest ? yOf(s.clef, MIDDLE[s.clef]) + 14 * k : info.get(x).tip))) + 16 * k);
      // The lowest key of a chord has the lowest number under it
      const order = f.map((x, j) => j).sort((a, b) => (e.notes[a].step - e.notes[b].step) * k * -1);
      i.fingers = order.map((j, m) => ({ text: f[j], y: up ? y - (order.length - 1 - m) * 11.5 : y + 9.5 + m * 11.5 }));
    });
  }

  // ---------- Down: the height of each row ----------
  let y = 0;
  rows.forEach((r) => {
    let top = -12, bottom = grand ? BASS + 40 : 40;
    for (const k of r.bars) for (const e of inBar[k]) {
      const i = info.get(e);
      if (e.rest) continue;
      for (const n of e.notes) { const ny = yOf(i.clef, n.step); top = Math.min(top, ny - 7); bottom = Math.max(bottom, ny + 7); }
      for (const f of i.fingers ?? []) { top = Math.min(top, f.y - 11); bottom = Math.max(bottom, f.y + 2); }
      if (i.tip !== undefined) { const beyond = i.bracket ? 16 : 3; top = Math.min(top, i.tip - beyond); bottom = Math.max(bottom, i.tip + beyond); }
    }
    r.top = top - 24;                                   // room for the chord names
    r.y = y - r.top;
    r.bottom = bottom + (line && numbered ? 20 : 10);     // and in the moving line for the bar numbers, where fingers are above the notes
    y = r.y + r.bottom;
  });
  const H = y;

  // ---------- Drawing ----------
  const svg = el("svg", { class: "song", viewBox: `0 0 ${Math.ceil(W)} ${Math.ceil(H)}`, role: "img", "aria-label": label, ...(line ? {} : { style: `max-width: ${Math.round(W * 1.7)}px` }) });
  const boxes = song.bars.map((b, k) => { const r = rows[bars[k].row]; return el("rect", { class: "bar-box", x: bars[k].left + 2, y: r.y + r.top + 18, width: bars[k].right - bars[k].left - 2, height: r.bottom - r.top - 20, rx: 6 }, svg); });
  const low = grand ? BASS + 40 : 40;
  const staffLines = (g, x1, x2) => { for (const s of staves) for (let l = 0; l < 5; l++) { const ly = (s.clef === "T" ? 0 : BASS) + l * 10; el("line", { class: "line", x1, x2, y1: ly, y2: ly }, g); } };
  /** The start of a row: bracket, clefs and key signature. */
  const rowStart = (g) => {
    for (const s of staves) {
      if (s.clef === "T") trebleClef(g, 24, 30); else bassClef(g, 22, BASS + 10);
      SIGNATURE[s.clef][song.key > 0 ? "sharp" : "flat"].slice(0, Math.abs(song.key))
        .forEach((step, i) => accidental(g, Math.sign(song.key), SIGN_X + i * SIGN_GAP, yOf(s.clef, step)));
    }
    el("path", { class: "bar", d: `M 8,0 V ${low}` }, g);
    if (grand) el("path", { class: "fill", transform: `translate(0 0) scale(0.8 ${low / 140})`, d: "M 9.6,0 C 4,16 11.6,48 3,70 C 11.6,92 4,124 9.6,140 C 0,122 8,92 1.6,70 C 8,48 0,18 9.6,0 Z" }, g);
  };
  const headWidth = SIGN_X + keyWidth, head = line ? el("svg", { class: "song", viewBox: `0 0 ${headWidth} ${Math.ceil(H)}`, "aria-hidden": "true" }) : null;
  if (line) { const g = el("g", { transform: `translate(0 ${rows[0].y})` }, head); staffLines(g, 8, headWidth); rowStart(g); }
  const barNumber = (k) => k + (song.pickup ? 0 : 1);
  rows.forEach((r, n) => {
    const g = el("g", { transform: `translate(0 ${r.y})` }, svg);
    staffLines(g, line ? -600 : 8, r.right);              // the line goes on to the left, under the clefs
    if (!line) {
      rowStart(g);
      el("text", { class: "bar-number", x: 10, y: -16 }, g).textContent = barNumber(r.bars.find((k) => !song.bars[k].pickup));
    }
    if (n === 0) for (const s of staves) meter(g, line ? METER_ROOM / 2 + 2 : SIGN_X + keyWidth + 8, s.clef === "T" ? 0 : BASS, song.bars[0].meter);
    for (const k of r.bars) {
      if (line && !song.bars[k].pickup) el("text", { class: "bar-number", x: bars[k].left + 3, y: numbered ? r.bottom - 5 : -5 }, g).textContent = barNumber(k);
      const last = k === song.bars.length - 1, x = bars[k].right;
      el("path", { class: "bar", d: `M ${last ? x - 5 : x},0 V ${low}` }, g);
      if (last) el("path", { class: "bar end", d: `M ${x - 1.5},0 V ${low}` }, g);
      if (song.bars[k].newMeter) for (const s of staves) meter(g, bars[k].meterX, s.clef === "T" ? 0 : BASS, song.bars[k].meter);
      // Chord names
      for (const seg of song.segments[k]) {
        if (!seg.shown) continue;
        const at = song.bars[k].start + seg.at, c = columns[k].find((c) => c.t === at);
        el("text", { class: "chord-name", x: (c ? c.x : xAt(at).x) - 6, y: r.top + 13 }, g).textContent = chordName(seg.chord);
      }
    }
  });

  const marks = new Map(), layer = rows.map((r) => el("g", { transform: `translate(0 ${r.y})` }, svg));
  for (const { e, clef, faint } of all) {
    const i = info.get(e), x = place.get(e), g = el("g", { class: "note" + (faint ? " faint" : "") }, layer[bars[e.bar].row]);
    const middle = yOf(clef, MIDDLE[clef]);
    if (e.rest) {
      const whole = !song.bars[e.bar].pickup && e.d === song.bars[e.bar].length && inBar[e.bar].filter((x) => info.get(x).clef === clef).length === 1;
      if (whole) wholeRest(g, (bars[e.bar].left + bars[e.bar].right) / 2, middle);
      else restOf(g, x, middle, e.d);
      marks.set(e, { g, heads: [] });
      continue;
    }
    const ys = e.notes.map((n) => yOf(clef, n.step)), side = i.up ? 5.7 : -5.7;
    // Ledger lines, as wide as the heads beside each other
    const xs = i.shift.map((s) => x + s), from = Math.min(...xs) - 11, to = Math.max(...xs) + 11, topY = clef === "T" ? 0 : BASS;
    for (let ly = topY - 10; ly >= Math.min(...ys); ly -= 10) el("line", { class: "line", x1: from, x2: to, y1: ly, y2: ly }, g);
    for (let ly = topY + 50; ly <= Math.max(...ys); ly += 10) el("line", { class: "line", x1: from, x2: to, y1: ly, y2: ly }, g);
    if (e.d < 48) {
      const start = i.up ? Math.max(...ys) : Math.min(...ys);
      el("path", { class: "stem", d: `M ${x + side},${start + (i.up ? -1.6 : 1.6)} V ${i.tip}` }, g);
    }
    for (let f = 0; f < (i.flags ?? 0); f++) {
      const k = i.up ? 1 : -1, tip = i.tip + f * 8 * k;
      el("path", { class: "fill", d: `M ${x + side - 0.6},${tip} c 0.6,${7 * k} 9.6,${9 * k} 7,${21 * k} c 0.4,${-7 * k} -3,${-10 * k} -7,${-12 * k} Z` }, g);
    }
    const heads = e.notes.map((n, k) => {
      const hx = x + i.shift[k], hy = ys[k], head = el("g", { class: "head" }, g);
      if (e.d >= 48) el("ellipse", { class: "hollow", cx: hx, cy: hy, rx: 7, ry: 4.3 }, head);
      else if (e.d >= 24 || e.d === 16) el("ellipse", { class: "hollow", cx: hx, cy: hy, rx: 5.8, ry: 3.7, transform: `rotate(-24 ${hx} ${hy})` }, head);
      else el("ellipse", { class: "fill", cx: hx, cy: hy, rx: 6.4, ry: 4.4, transform: `rotate(-22 ${hx} ${hy})` }, head);
      if (DOTTED.includes(e.d)) el("circle", { class: "fill", cx: Math.max(...xs) + 11.5, cy: onLine(clef, n.step) ? hy - 5 : hy, r: 1.9 }, head);
      if (i.accs[k] !== null) accidental(head, i.accs[k], Math.min(...xs) - 14 - i.accCol[k] * 9, hy);
      return head;
    });
    for (const f of i.fingers ?? []) el("text", { class: "finger", x, y: f.y }, g).textContent = f.text;
    marks.set(e, { g, heads });
  }
  for (const g of groups) {
    const side = g.up ? 5.7 : -5.7, h = g.up ? 4.6 : -4.6, row = layer[bars[g.events[0].bar].row];
    const end = (e) => [place.get(e) + side, info.get(e).tip];
    const beam = (a, b, shift, cut = null) => {
      const [x1, y1] = end(a), [x2, y2] = end(b), slope = (y2 - y1) / (x2 - x1 || 1);
      const [u, v] = cut ?? [x1 - 0.6, x2 + 0.6], k = g.up ? 1 : -1;
      el("path", { class: "fill beam", d: `M ${u},${y1 + slope * (u - x1) + shift * k} L ${v},${y1 + slope * (v - x1) + shift * k} v ${h} L ${u},${y1 + slope * (u - x1) + shift * k + h} Z` }, row);
    };
    beam(g.events[0], g.events.at(-1), 0);
    if (g.events.length === 3 && g.events.every((e) => e.d === 4)) {              // three eighths in a quarter: a small 3 at the beam
      const [x1, y1] = end(g.events[0]), [x2, y2] = end(g.events.at(-1));
      el("text", { class: "bar-number", x: (x1 + x2) / 2 - 3, y: (y1 + y2) / 2 + (g.up ? -4 : 12) }, row).textContent = 3;
    }
    g.events.forEach((e, k) => {                       // the second beam of sixteenths
      if (!sixteenth(e)) return;
      const next = g.events[k + 1], before = g.events[k - 1], [x] = end(e);
      if (sixteenth(next)) beam(e, next, 7.5);
      else if (!sixteenth(before)) beam(g.events[0], g.events.at(-1), 7.5, next ? [x - 0.6, x + 8] : [x - 8, x + 0.6]);
    });
  }
  for (const { events, up, clef } of thirds) {
    const side = up ? 5.7 : -5.7, k = up ? -1 : 1, row = layer[bars[events[0].bar].row];
    const tips = events.map((e) => (e.rest ? yOf(clef, MIDDLE[clef]) + 14 * k : info.get(e).tip));
    const x1 = place.get(events[0]) + side - 3, x2 = place.get(events.at(-1)) + side + 3, mid = (x1 + x2) / 2, by = (up ? Math.min(...tips) : Math.max(...tips)) + 9 * k;
    el("path", { class: "bar", d: `M ${x1},${by - 5 * k} V ${by} H ${mid - 7} M ${mid + 7},${by} H ${x2} V ${by - 5 * k}` }, row);
    el("text", { class: "bar-number", x: mid - 3, y: by + 3.5 }, row).textContent = 3;
  }
  // Ties, on the side away from the stems
  for (const s of staves) s.events.forEach((e, n) => {
    if (!e.tie || e.rest) return;
    const before = s.events[n - 1], i = info.get(e), k = i.up ? 1 : -1;
    const from = { x: place.get(before), row: bars[before.bar].row }, to = { x: place.get(e), row: bars[e.bar].row };
    for (const note of e.notes) {
      const ny = yOf(s.clef, note.step) + 7 * k;
      const curve = (row, x1, x2) => el("path", { class: "fill tie", d: `M ${x1},${ny} Q ${(x1 + x2) / 2},${ny + 8 * k} ${x2},${ny} Q ${(x1 + x2) / 2},${ny + 5 * k} ${x1},${ny} Z` }, layer[row]);
      if (from.row === to.row) curve(to.row, from.x + 4, to.x - 4);
      else { curve(from.row, from.x + 4, rows[from.row].right - 2); curve(to.row, to.x - 22, to.x - 4); }
    }
  });

  /** Where a moment in the song is drawn: between the notes around it. */
  function xAt(t) {
    const k = Math.max(0, song.bars.findLastIndex((b) => b.start <= t)), list = columns[k], b = song.bars[k];
    const c = list.findLast((c) => c.t <= t) ?? list[0], after = list[list.indexOf(c) + 1] ?? (bars[k + 1]?.row === bars[k].row ? columns[k + 1][0] : null);
    const endT = after ? after.t : b.start + b.length, endX = after ? after.x : bars[k].right - 6;
    return { x: c.x + Math.max(0, Math.min(1, (t - c.t) / (endT - c.t || 1))) * (endX - c.x), row: bars[k].row };
  }
  return {
    svg, head, headWidth, rows, width: W, height: H, marks, bars: bars.map((b, k) => ({ ...b, box: boxes[k] })), xAt,
  };
}

function meter(g, x, top, { beats, unit }) {
  [beats, unit].forEach((s, i) => { el("text", { class: "signature", x, y: top + 19.4 + i * 20 }, g).textContent = s; });
}
function wholeRest(g, x, middle) {
  el("rect", { class: "fill", x: x - 6.5, y: middle - 10, width: 13, height: 5.4 }, g);
}
function restOf(g, x, middle, d) {
  if (d === 48) return wholeRest(g, x, middle);
  const base = { 72: 48, 36: 24, 18: 12, 9: 6 }[d] ?? LOOK[d] ?? d;
  if (base === 48) wholeRest(g, x, middle);
  else if (base === 3) {
    rest(g, x, middle, 6);
    el("circle", { class: "fill", cx: x - 4.4, cy: middle + 4, r: 2.4 }, g);
    el("path", { class: "stem", d: `M ${x - 5.2},${middle + 6} C ${x - 2},${middle + 7} ${x + 1},${middle + 5} ${x + 2},${middle + 2}` }, g);
  } else rest(g, x, middle, base);
  if (DOTTED.includes(d)) el("circle", { class: "fill", cx: x + 9, cy: middle - 5, r: 1.9 }, g);
}
function rest(g, x, y, d) {
  if (d === 24) el("rect", { class: "fill", x: x - 6.5, y: y - 5.4, width: 13, height: 5.4 }, g);
  else if (d === 12) el("path", { class: "fill", d: `M ${x - 2.6},${y - 14} L ${x + 3.8},${y - 5.6} C ${x + 0.6},${y - 2.4} ${x + 0.9},${y + 0.6} ${x + 4.8},${y + 5} ` +
    `C ${x - 0.4},${y + 3.2} ${x - 2.4},${y + 6.2} ${x + 1.6},${y + 11.4} C ${x - 5.6},${y + 8.6} ${x - 5.4},${y + 1.6} ${x + 0.4},${y + 2.6} L ${x - 4.2},${y - 3.2} C ${x - 0.6},${y - 6.8} ${x - 0.4},${y - 9.6} ${x - 2.6},${y - 14} Z` }, g);
  else {
    el("circle", { class: "fill", cx: x - 2.6, cy: y - 5, r: 2.5 }, g);
    el("path", { class: "stem", d: `M ${x - 3.4},${y - 3} C ${x},${y - 2} ${x + 3.2},${y - 4.4} ${x + 4.4},${y - 7.4} L ${x - 0.2},${y + 9}` }, g);
  }
}
