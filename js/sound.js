// A small synthesised piano: no downloads, works offline. Each key is calculated once and kept.

let ctx = null, output = null, volume = 0.8;
const buffers = new Map();
const SECONDS = 1.8;

/** Call from a button press: browsers only allow sound after one. */
export async function unlock() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    output = ctx.createGain();
    output.gain.value = volume;
    output.connect(ctx.destination);
  }
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
}
export function setVolume(value) {
  volume = Math.min(1, Math.max(0, value));
  if (output) output.gain.value = volume;
}

function build(midi) {
  const rate = Math.min(ctx.sampleRate, 24000);                   // enough for these tones, half the work
  const length = Math.floor(rate * SECONDS), data = new Float32Array(length);
  const base = 440 * 2 ** ((midi - 69) / 12);
  const ring = 2.6 * (261.6 / base) ** 0.4;                       // low strings ring longer
  for (let n = 1; n <= 10; n++) {
    const freq = base * n * Math.sqrt(1 + 0.0004 * n * n);        // real strings are slightly sharp up high
    if (freq > rate * 0.45) break;
    const level = (n === 1 ? 1 : 0.9 / n ** 1.25) * (n === 7 ? 0.3 : 1);
    const fade = Math.exp(-1 / (rate * (ring / (1 + 0.45 * (n - 1)))));
    // A rotating vector gives the sine wave without calling Math.sin for every sample
    const cos = Math.cos((2 * Math.PI * freq) / rate), sin = Math.sin((2 * Math.PI * freq) / rate);
    let re = level, im = 0;
    for (let i = 0; i < length; i++) {
      data[i] += im;
      const next = (re * cos - im * sin) * fade;
      im = (re * sin + im * cos) * fade;
      re = next;
    }
  }
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const attack = rate * 0.003, tail = rate * 0.25;
  for (let i = 0; i < length; i++) {
    data[i] *= (0.75 / peak) * Math.min(1, i / attack) * Math.min(1, (length - i) / tail);
  }
  const buffer = ctx.createBuffer(1, length, rate);
  buffer.copyToChannel(data, 0);
  buffers.set(midi, buffer);
  return buffer;
}

/** Calculate the keys of a round in small pieces so the screen never freezes. */
export async function prepare(from, to) {
  if (!ctx) return;
  for (let midi = from; midi <= to; midi++) {
    if (buffers.has(midi)) continue;
    build(midi);
    await new Promise((done) => setTimeout(done, 0));
  }
}

// ---------- Clicks and timing for rhythm ----------
let scheduled = [], steady = null;

/** Seconds on the clock that sounds are scheduled with. Without sound the normal clock is used. */
export const running = () => ctx !== null && ctx.state === "running";
export const now = () => (running() ? ctx.currentTime : performance.now() / 1000);
/** What to add to that clock (in ms) to get the time that taps are measured in. */
export const toTapTime = () => (running() ? performance.now() - ctx.currentTime * 1000 : 0);
/** The browser's own estimate of how long a sound takes to leave the speaker, in ms. */
export const outputDelay = () => Math.min(400, Math.max(0, (ctx?.outputLatency || ctx?.baseLatency || 0) * 1000));

function schedule(buffer, at, gain, stopAt = null) {
  const source = ctx.createBufferSource(), level = ctx.createGain();
  source.buffer = buffer;
  level.gain.value = gain;
  if (stopAt !== null) { level.gain.setValueAtTime(gain, Math.max(at, stopAt - 0.06)); level.gain.linearRampToValueAtTime(0, stopAt); }
  source.connect(level).connect(output);
  source.start(at);
  scheduled.push(source);
}
/** level: 2 = first beat of the bar, 1 = middle, 0 = the others */
export function click(at, level) {
  if (!running()) return;
  if (!steady) {
    const rate = ctx.sampleRate, length = Math.floor(rate * 0.05);
    steady = [1100, 1300, 1760].map((freq) => {
      const buffer = ctx.createBuffer(1, length, rate), data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.sin((2 * Math.PI * freq * i) / rate) * Math.exp(-i / (rate * 0.009)) * Math.min(1, i / 20);
      return buffer;
    });
  }
  schedule(steady[level], at, [0.5, 0.65, 0.95][level]);
}
/** gain: lower for the notes of a chord, so that together they don't get too loud */
export function tone(midi, at, seconds, gain = 0.9) {
  if (running()) schedule(buffers.get(midi) ?? build(midi), at, gain, at + Math.min(seconds, SECONDS));
}
export function stopScheduled() {
  for (const source of scheduled) { try { source.stop(); } catch { /* already over */ } }
  scheduled = [];
}

export function play(midi, delay = 0) {
  if (!ctx || volume === 0) return;
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  const source = ctx.createBufferSource();
  source.buffer = buffers.get(midi) ?? build(midi);
  source.connect(output);
  source.start(ctx.currentTime + delay);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && ctx && ctx.state !== "running") ctx.resume().catch(() => {});
});
