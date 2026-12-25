// On-screen keyboard. When the screen is too narrow, octaves are stacked in rows (highest on top)
// so that keys stay wide enough for a finger and every octave stays visible.
import { midiName } from "./naming.js";

const isBlack = (midi) => [1, 3, 6, 8, 10].includes(midi % 12);
const LETTERS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK"], BETWEEN = ["KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI"];
const LOWEST = 36, HIGHEST = 96;      // the 61 keys of the Yamaha

export class Keyboard {
  constructor(host, { onPress, minKey = 42, maxKey = 68 } = {}) {
    Object.assign(this, { host, minKey, maxKey, lo: 48, hi: 72, marks: new Map(), fingers: new Map(), keys: new Map() });
    host.classList.add("keyboard");
    host.addEventListener("pointerdown", (e) => {
      const key = e.target.closest("[data-midi]");
      if (!key || e.button > 0) return;
      e.preventDefault();
      onPress?.(+key.dataset.midi, e.timeStamp);
    });
    // Enter or Space on a focused key
    host.addEventListener("click", (e) => {
      const key = e.target.closest("[data-midi]");
      if (key && e.detail === 0) onPress?.(+key.dataset.midi, e.timeStamp);
    });
    host.addEventListener("contextmenu", (e) => e.preventDefault());
    this.observer = new ResizeObserver(() => { if (host.clientWidth !== this.width) this.layout(); });
    this.observer.observe(host);
  }

  /** Show at least these keys, rounded out to whole octaves. */
  setRange(lo, hi) {
    this.lo = Math.max(LOWEST, lo - (lo % 12));
    this.hi = Math.min(HIGHEST, Math.ceil(hi / 12) * 12);
    if (this.hi === this.lo) this.hi += 12;
    this.layout();
  }

  layout() {
    const width = this.width = this.host.clientWidth;
    if (!width) return;
    let { lo, hi } = this;
    const fits = Math.max(1, Math.floor((width / this.minKey - 1) / 7));
    const octaves = (hi - lo) / 12, rows = Math.ceil(octaves / fits), perRow = rows === 1 ? octaves : fits;
    for (let spare = rows * perRow - octaves; spare > 0; spare--) {   // fill the last row
      if (hi + 12 <= HIGHEST) hi += 12; else if (lo - 12 >= LOWEST) lo -= 12;
    }
    this.keys.clear();
    const list = [];
    for (let start = lo; start < hi; start += perRow * 12) list.unshift(this.row(start, Math.min(hi, start + perRow * 12), perRow));
    this.host.replaceChildren(...list);
    this.host.style.setProperty("--rows", list.length);
    for (const [midi, cls] of this.marks) { this.paint(midi, cls, true); this.number(midi, this.fingers.get(midi)); }
  }

  row(from, to, perRow) {
    const row = document.createElement("div");
    row.className = "key-row";
    const whites = ((to - from) / 12) * 7 + 1, full = perRow * 7 + 1, w = 100 / whites;
    row.style.maxWidth = whites * this.maxKey + "px";
    row.style.width = (whites / full) * 100 + "%";
    let x = 0;
    for (let midi = from; midi <= to; midi++) {
      const key = document.createElement("button"), black = isBlack(midi);
      key.type = "button"; key.tabIndex = -1; key.dataset.midi = midi;
      key.className = black ? "key black" : "key white";
      key.setAttribute("aria-label", midiName(midi));
      key.style.width = (black ? w * 0.62 : w) + "%";
      key.style.left = (black ? x * w - w * 0.31 : x * w) + "%";
      if (!black) x++;
      if (midi % 12 === 0) { const tag = document.createElement("span"); tag.textContent = midiName(midi); key.append(tag); }
      if (!this.keys.has(midi)) this.keys.set(midi, []);
      this.keys.get(midi).push(key);
      row.append(key);
    }
    return row;
  }

  /** The piano key that a computer key stands for: A to K are the white keys, the row above the black ones. */
  keyFor(code) {
    const all = this.keys.size ? [...this.keys.keys()] : Array.from({ length: this.hi - this.lo + 1 }, (_, i) => this.lo + i);      // none while the keys are hidden
    const whites = all.filter((m) => !isBlack(m)).sort((a, b) => a - b), i = LETTERS.indexOf(code), j = BETWEEN.indexOf(code);
    if (i >= 0) return whites[i] ?? null;
    return j >= 0 && whites[j + 1] - whites[j] === 2 ? whites[j] + 1 : null;
  }
  /** A short flash for a key that was not touched on the screen. */
  flash(midi) { this.paint(midi, "down", true); setTimeout(() => this.paint(midi, "down", false), 140); }
  paint(midi, cls, on) { for (const key of this.keys.get(midi) ?? []) key.classList.toggle(cls, on); }
  /** The number of the finger on a key, or none. */
  number(midi, finger) {
    for (const key of this.keys.get(midi) ?? []) {
      key.querySelector(".finger")?.remove();
      if (finger) { const b = document.createElement("b"); b.className = "finger"; b.textContent = finger; key.append(b); }
    }
  }
  mark(midi, cls, finger = null) { this.unmark(midi); this.marks.set(midi, cls); this.paint(midi, cls, true); if (finger) { this.fingers.set(midi, finger); this.number(midi, finger); } }
  unmark(midi) {
    const cls = this.marks.get(midi);
    if (!cls) return;
    this.paint(midi, cls, false); this.marks.delete(midi);
    if (this.fingers.delete(midi)) this.number(midi, null);
  }
  clear() { for (const midi of [...this.marks.keys()]) this.unmark(midi); }
  destroy() { this.observer.disconnect(); }
}
