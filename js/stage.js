// The frame that every practice screen shares.
import { h, fill } from "./dom.js";
import { Keyboard } from "./keyboard.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

const IDLE = 15000;            // longer than this and you were probably doing something else

/**
 * Shared frame: top line, staff, message, input and time keeping.
 * With pad: true there is a free area (this.pad) in place of the keys, and any key of a connected keyboard counts as a tap.
 */
export class Stage {
  constructor(app, root, { onPress, onQuit, skipLabel = "", onSkip = () => {}, pad = false, tune = false }) {
    this.app = app;
    this.onPress = onPress;
    this.title = h("span", { class: "round-title" });
    this.bar = h("div", { class: "bar-fill" });
    this.staff = h("div", { class: "staff-card" });
    this.message = h("p", { class: "message", role: "status" });
    this.skip = h("button", { type: "button", class: "quiet", onclick: () => onSkip() }, skipLabel);
    this.keys = h("div", { class: pad ? "pad" : null });
    fill(root, h("div", { class: pad ? "stage with-pad" : tune ? "stage with-tune" : "stage" },
      h("header", {}, h("button", { type: "button", class: "quiet", onclick: onQuit }, "Stop"), this.title,
        h("div", { class: "bar-track", "aria-hidden": "true" }, this.bar)),
      this.staff, h("div", { class: "under" }, this.message, this.skip), this.keys));
    if (pad) this.pad = this.keys;
    else this.board = new Keyboard(this.keys, { onPress: (m, t) => this.press(m, t, "screen") });
    this.used = 0;
    this.stops = [midi.onKey((m, t) => this.press(m, t, "keys")), midi.onStatus(() => this.showKeys())];
    this.timers = new Set();
    this.hidden = () => { if (document.hidden) this.interrupted = true; else this.keepAwake(); };
    document.addEventListener("visibilitychange", this.hidden);
    this.keepAwake();
    this.showKeys();
  }
  // With the Yamaha connected the on-screen keys are only needed as a hint
  showKeys() { this.keys.classList.toggle("small", midi.status.state === "connected"); }
  async keepAwake() { try { this.lock = await navigator.wakeLock?.request("screen"); } catch { /* not essential */ } if (this.closed) this.lock?.release(); }
  press(m, t, source) {
    if (this.closed) return;
    this.lastTouch = performance.now();
    if (source === "screen" && this.board) sound.play(m);      // the Yamaha makes its own sound
    this.onPress(m, t, source);
  }
  /** Counts practice time, without the minutes when nobody is playing. */
  count(seconds, summary, waiting = () => false) {
    this.length = seconds * 1000;
    let tick = performance.now();
    this.clock = setInterval(() => {
      const now = performance.now(), step = Math.min(1000, now - tick);
      tick = now;
      if (document.hidden || waiting() || now - (this.lastTouch ?? now) > IDLE) return;
      this.used += step; summary.seconds += step / 1000;
      this.bar.style.width = Math.min(100, (this.used / this.length) * 100) + "%";
    }, 250);
  }
  get over() { return this.used >= this.length; }
  say(text, kind = "") { this.message.textContent = text; this.message.className = "message " + kind; }
  /** Buttons in place of the keys: [[text, action, main]]. They start working after a moment, because you may still be playing. */
  choose(host, list) {
    const buttons = list.map(([text, action, main]) => h("button", { type: "button", class: main ? "main" : null, disabled: true, onclick: action }, text));
    fill(host, h("div", { class: "choices" }, buttons));
    this.after(500, () => { for (const b of buttons) b.disabled = false; buttons.find((b) => b.classList.contains("main"))?.focus({ preventScroll: true }); });
  }
  after(ms, fn) { const id = setTimeout(() => { this.timers.delete(id); if (!this.closed) fn(); }, ms); this.timers.add(id); }
  /** Start the clock once the new card is really on the screen. */
  ask() {
    const drawn = this.asked = performance.now();
    this.skip.hidden = false;
    this.interrupted = false;
    requestAnimationFrame(() => { if (this.asked === drawn) this.asked = Math.min(performance.now(), drawn + 50); });
  }
  elapsed(t) { const ms = Math.round(t - this.asked); return this.interrupted || ms > IDLE ? null : Math.max(0, ms); }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.clock);
    for (const id of this.timers) clearTimeout(id);
    for (const stop of this.stops) stop();
    document.removeEventListener("visibilitychange", this.hidden);
    this.board?.destroy();
    this.lock?.release().catch(() => {});
  }
}
