// The frame of the playing screen: top line, music, message and keys.
import { h, fill } from "./dom.js";
import { Keyboard } from "./keyboard.js";
import * as sound from "./sound.js";
import * as midi from "./midi.js";

const FINGER = 42, LOOK = 20;            // the narrowest white key in pixels: to press on the screen, or only to look at

export class Stage {
  /**
   * lit: the keys on the screen show what to press, so they stay large with a connected keyboard too.
   * bare: without the keys, for more room for the music; onBare is told when the player changes that.
   */
  constructor(root, { onPress, onQuit, lit = false, bare = false, onBare }) {
    this.onPress = onPress;
    Object.assign(this, { lit, bare });
    this.title = h("span", { class: "round-title" });
    this.bar = h("div", { class: "bar-fill" });
    this.staff = h("div", { class: "staff-card" });
    this.message = h("p", { class: "message", role: "status" });
    this.keys = h("div");
    this.box = h("div", { class: "pad", hidden: true });          // buttons in place of the keys
    this.toggle = h("button", { type: "button", class: "quiet", onclick: () => { this.bare = !this.bare; this.showBare(); this.showBoard(); onBare?.(this.bare); this.toggle.blur(); } });
    this.frame = h("div", { class: "stage" },
      h("header", {}, h("button", { type: "button", class: "quiet", onclick: onQuit }, "Stop"), this.title,
        h("div", { class: "bar-track", "aria-hidden": "true" }, this.bar), this.toggle),
      this.staff, h("div", { class: "under" }, this.message), this.keys, this.box);
    fill(root, this.frame);
    this.board = new Keyboard(this.keys, { onPress: (m, t) => this.press(m, t, "screen") });
    this.timers = new Set();
    this.stops = [midi.onKey((m, t) => this.press(m, t, "keys")), midi.onStatus(() => this.showKeys())];
    this.seen = () => { if (!document.hidden) this.keepAwake(); };
    document.addEventListener("visibilitychange", this.seen);
    this.keepAwake();
    this.showKeys();
    this.showBare(); this.showBoard();
  }
  showBare() { this.toggle.textContent = this.bare ? "Show keys" : "Hide keys"; this.frame.classList.toggle("bare", this.bare); }
  showKeys() {
    const connected = midi.status.state === "connected";
    this.keys.classList.toggle("small", connected && !this.lit);
    this.board.minKey = connected ? LOOK : FINGER;
    this.board.layout();
  }
  async keepAwake() { try { this.lock = await navigator.wakeLock?.request("screen"); } catch { /* not essential */ } if (this.closed) this.lock?.release(); }
  press(m, t, source) {
    if (this.closed) return;
    if (source === "screen" && this.box.hidden) sound.play(m);      // the Yamaha makes its own sound
    this.onPress(m, t, source);
  }
  say(text, kind = "", more = "") {
    fill(this.message, text, more ? h("small", {}, more) : null);
    this.message.className = "message " + kind;
  }
  /** Buttons in place of the keys: [[text, action, main]]. They start working after a moment, because you may still be playing. */
  choose(list, wait = 500) {
    const buttons = list.map(([text, action, main]) => h("button", { type: "button", class: main ? "main" : null, disabled: wait > 0, onclick: action }, text));
    this.keys.hidden = this.toggle.hidden = true; this.box.hidden = false;
    fill(this.box, h("div", { class: "choices" }, buttons));
    const ready = () => { for (const b of buttons) b.disabled = false; buttons.find((b) => b.classList.contains("main"))?.focus({ preventScroll: true }); };
    if (wait) this.after(wait, ready); else ready();
  }
  showBoard() { this.box.hidden = true; this.keys.hidden = this.bare; this.toggle.hidden = false; }
  after(ms, fn) { const id = setTimeout(() => { this.timers.delete(id); if (!this.closed) fn(); }, ms); this.timers.add(id); }
  close() {
    if (this.closed) return;
    this.closed = true;
    for (const id of this.timers) clearTimeout(id);
    for (const stop of this.stops) stop();
    document.removeEventListener("visibilitychange", this.seen);
    this.board.destroy();
    this.lock?.release().catch(() => {});
  }
}
