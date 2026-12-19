// The steady click and the timing that rhythm and phrases share.
import { onsets, barLength, beatLength } from "./rhythms.js";
import * as sound from "./sound.js";

// Quarter notes per minute. Reading a melody is harder than tapping, so phrases are slower.
export const TEMPOS = { slow: 60, medium: 76, fast: 96 }, PACES = { slow: 42, medium: 52, fast: 66 };
export const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;      // a computer, so there is a keyboard to type on
/** Where the measured delay is kept: the Yamaha and the screen each have their own. */
export const delayKey = (source) => (source === "keys" ? "delayKeys" : "delayScreen");

/** Plans clicks (and, for listening, the notes) ahead on the sound clock, so the beat stays steady. */
export function perform(line, bpm, { listen = false, onBeat, onTime, onEnd, onBreak }) {
  const tick = 60 / bpm / 12, bar = barLength(line.meter), beat = beatLength(line.meter);
  const lead = line.pickup ? 2 * bar - line.pickup : bar;     // one full bar of counting, plus the silent part of an upbeat bar
  const audible = sound.running(), zero = sound.now() + 0.2, heard = sound.outputDelay() / 1000 / tick;
  const notes = onsets(line), end = lead + (listen ? line.length : Math.min(line.length, notes.at(-1).t + 12));
  for (let t = 0; t < end; t += beat) sound.click(zero + t * tick, t % bar === 0 ? 2 : line.meter === 6 && t % bar === 18 ? 1 : 0);
  if (listen) {
    for (const e of notes) {
      let length = e.d;
      for (let i = line.events.indexOf(e) + 1; line.events[i]?.tie; i++) length += line.events[i].d;
      sound.tone(e.midi ?? 67, zero + (lead + e.t) * tick, length * tick);
    }
  }
  let toTaps = Infinity, last = -1;
  const stop = () => { clearInterval(timer); sound.stopScheduled(); };
  const timer = setInterval(() => {
    if (document.hidden || sound.running() !== audible) { stop(); return onBreak(); }
    toTaps = Math.min(toTaps, sound.toTapTime());
    const at = (sound.now() - zero) / tick - heard, count = Math.floor(at / beat);
    if (count >= 0 && count !== last && at < end) { last = count; onBeat(((count * beat) % bar) / beat + 1, count * beat < lead); }
    onTime?.(at - lead);
    if (at >= end) { stop(); onEnd({ start: toTaps + (zero + lead * tick) * 1000, tickMs: tick * 1000 }); }
  }, 15);
  return { stop };
}
