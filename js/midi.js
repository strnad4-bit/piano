// Reads a connected keyboard (the Yamaha) through the browser's MIDI support.

let access = null;
const listeners = new Set(), watchers = new Set();
export const supported = () => "requestMIDIAccess" in navigator && window.isSecureContext;

export const status = { state: "off", names: [] };   // off | asking | refused | none | connected

/** Call fn(midi, time) for every key press. Returns a function that stops it. */
export function onKey(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function onStatus(fn) { watchers.add(fn); return () => watchers.delete(fn); }

function set(state, names = []) {
  Object.assign(status, { state, names });
  for (const fn of watchers) fn(status);
}

function message(e) {
  const [type, note, velocity] = e.data;
  if ((type & 0xf0) !== 0x90 || !velocity) return;    // only key presses
  const now = performance.now();
  const time = Math.abs(now - e.timeStamp) < 1000 ? e.timeStamp : now;
  for (const fn of listeners) fn(note, time);
}

function refresh() {
  const inputs = [...access.inputs.values()].filter((i) => i.state === "connected");
  for (const input of inputs) input.onmidimessage = message;
  if (inputs.length) set("connected", inputs.map((i) => i.name || "keyboard"));
  else set("none");
}

export async function connect() {
  if (!supported()) return set("off");
  set("asking");
  try {
    access = await navigator.requestMIDIAccess();
    access.onstatechange = refresh;
    refresh();
  } catch { set("refused"); }
}

/** Connect without a question if permission was given before. */
export async function reconnect() {
  if (!supported()) return;
  try {
    const permission = await navigator.permissions.query({ name: "midi" });
    if (permission.state === "granted") await connect();
  } catch { /* this browser cannot say; the button in Settings still works */ }
}
