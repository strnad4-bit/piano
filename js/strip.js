// The moving line of music: the place being played stays under a fixed mark and the music moves past it.
// Swipe it (or drag it with a mouse) to go back or forward.
import { h, fill } from "./dom.js";

const START = 8;                                     // pixels before a touch counts as a swipe
const LARGEST = 1.6, LARGER = 2.1, SMALLEST = 0.5, AHEAD = 290;    // size of the music, also where the keys are hidden; how much of it should be in view, in its own units

export class Strip {
  /** onGrab: a swipe begins. onDrop(x): it ends, with the place now under the mark. */
  constructor({ onGrab, onDrop }) {
    Object.assign(this, { onGrab, onDrop, x: 0, low: 0, high: 0, scale: 1, mark: 0, touch: null, moving: false });
    this.music = h("div", { class: "strip-music" });
    this.head = h("div", { class: "strip-head" });
    this.line = h("div", { class: "strip-line" }, h("div", { class: "strip-mark" }), this.music, this.head);
    this.view = h("div", { class: "strip" }, this.line);          // fills the card, so a swipe can start anywhere on it
    this.view.addEventListener("pointerdown", (e) => this.down(e));
    this.view.addEventListener("pointermove", (e) => this.drag(e));
    this.view.addEventListener("pointerup", (e) => this.up(e, true));
    this.view.addEventListener("pointercancel", (e) => this.up(e, false));
  }

  /** shown: a song drawn as one line. low, high: how far it can be moved. wide: of the mark, in the units of the music. */
  put(shown, width, height, low, high, { wide = 30, large = false } = {}) {
    const tall = shown.height, { head, headWidth } = shown;
    this.scale = Math.max(SMALLEST, Math.min(large ? LARGER : LARGEST, (height - 6) / tall, width / (headWidth + AHEAD)));
    this.mark = headWidth + Math.max(32, (width / this.scale - headWidth) * 0.12);
    Object.assign(this, { low, high });
    const size = (svg, w) => { svg.style.width = w * this.scale + "px"; svg.style.height = tall * this.scale + "px"; };
    size(shown.svg, Math.ceil(shown.width)); size(head, headWidth);
    const { style } = this.line;
    style.height = tall * this.scale + "px";
    style.setProperty("--mark", this.mark * this.scale + "px");
    style.setProperty("--unit", this.scale + "px");
    style.setProperty("--wide", wide * this.scale + "px");
    fill(this.music, shown.svg); fill(this.head, head);
    this.move(this.x);
  }
  /** Brings a place in the music under the mark. smooth: glide there. */
  show(x, smooth = false) { if (!this.moving) { this.music.classList.toggle("glide", smooth); this.move(x); } }
  move(x) { this.x = x; this.music.style.transform = `translate3d(${(this.mark - x) * this.scale}px, 0, 0)`; }

  down(e) {
    if (e.button > 0 || this.touch) return;
    this.touch = { id: e.pointerId, at: e.clientX, x: this.x, trail: [[e.timeStamp, e.clientX]] };
  }
  drag(e) {
    const { touch } = this;
    if (touch?.id !== e.pointerId) return;
    if (!this.moving) {
      if (Math.abs(e.clientX - touch.at) < START) return;
      this.onGrab();
      this.moving = true;
      this.view.setPointerCapture?.(e.pointerId);
      this.music.classList.remove("glide");
      Object.assign(touch, { at: e.clientX, x: this.x });
    }
    touch.trail = [...touch.trail.filter(([t]) => e.timeStamp - t < 100), [e.timeStamp, e.clientX]];
    this.move(this.within(touch.x - (e.clientX - touch.at) / this.scale));
  }
  up(e, carry) {
    const { touch } = this;
    if (touch?.id !== e.pointerId) return;
    this.touch = null;
    if (!this.moving) return;
    this.moving = false;
    // A quick swipe carries on a little after the finger has left, but never past half of what is in view
    const [t, at] = touch.trail[0], speed = carry && e.timeStamp - t > 0 && e.timeStamp - touch.trail.at(-1)[0] < 60 ? (e.clientX - at) / (e.timeStamp - t) : 0;
    const most = this.view.clientWidth / 2, extra = Math.max(-most, Math.min(most, speed * 180));
    this.onDrop(this.within(this.x - extra / this.scale));
  }
  within(x) { return Math.max(this.low, Math.min(this.high, x)); }
}
