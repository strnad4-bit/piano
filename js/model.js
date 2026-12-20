// What you know and what to ask next. No screen code in here.
//
// Rules (the first three are adapted from Mettler & Kellman 2014; the numbers for notes are starting values):
//  - a missed item comes back after at least two others
//  - a slow correct answer brings an item back sooner than a quick one
//  - an item rests for the day once 5 of its last 6 answers were right and under 3 seconds;
//    after that it is due again in 1, 3, 7, 16 and 30 days, and a miss starts this over
//  - a new item is added when 90% of the current ones are solid, or right 9 times out of 10 even if slow
//  - fluent = 9 of the last 10 right, typically under 2 seconds, from at least two different days
//  - rhythm patterns follow the same rules without the seconds; one answer is a whole line of taps,
//    so two right lines in a row are enough to add the next pattern
//  - chords, keys and hearing follow the note rules with more time allowed (LIMITS): a chord has three or four keys
//  - flashed groups follow a staircase of display times, see groups.js
//  - phrases have levels: three good lines out of four open the next one, four poor ones in a row go back one
import { ITEMS, NOTES, DISTANCES, listFor, exerciseOf } from "./notes.js";
import { PATTERNS } from "./rhythms.js";
import { LEVELS } from "./phrases.js";
import { staircase } from "./groups.js";
import { CHORDS, KEYS, DEGREES } from "./harmony.js";

export const QUICK = 3000, FLUENT = 2000;
const DAY = 86400000, REVIEW_AFTER = [0, 1, 3, 7, 16, 30];
const START = Object.fromEntries(Object.entries({ note: NOTES, next: DISTANCES, rhythm: PATTERNS, chord: CHORDS, key: KEYS, ear: DEGREES })
  .map(([exercise, list]) => [exercise, list.slice(0, 3).map((i) => i.id)]));
/** ms for "quick" and "fluent" where notes have QUICK and FLUENT */
const LIMITS = { chord: [6000, 4000], key: [4000, 2500], ear: [4000, 2500] };
export const limitsOf = (id) => LIMITS[exerciseOf(id)] ?? [QUICK, FLUENT];

export const dayOf = (t) => new Date(t).setHours(0, 0, 0, 0);
export function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const GOOD = (e) => e.p / e.n >= 0.85 && e.r / (e.n + e.e) >= 0.75, POOR = (e) => e.r / (e.n + e.e) < 0.45;      // a phrase
const isRhythm = (id) => exerciseOf(id) === "rhythm";
const quick = (a) => a.ok && (isRhythm(a.i) || (a.rt !== null && a.rt < limitsOf(a.i)[0]));

export class Model {
  constructor(events = [], now = () => Date.now()) {
    this.now = now;
    this.events = [];
    this.byItem = new Map([...ITEMS.keys()].map((id) => [id, { answers: [], box: 0, due: 0, restDay: null }]));
    this.unlocked = new Set(Object.values(START).flat());
    this.ids = new Set();
    this.phrases = [];
    this.groups = [];
    this.songs = [];
    for (const e of events) this.add(e);
  }

  add(e) {
    if (this.ids.has(e.id)) return false;
    this.ids.add(e.id);
    this.events.push(e);
    if (e.k === "u") this.unlocked.add(e.i);
    if (e.k === "p") this.phrases.push(e);
    if (e.k === "g") this.groups.push(e);
    if (e.k === "m") this.songs.push(e);
    if (e.k !== "a") return true;
    const item = this.byItem.get(e.i);
    if (!item) return true;
    item.answers.push(e);
    if (!e.ok) Object.assign(item, { box: 0, due: 0, restDay: null });
    else if (item.restDay !== dayOf(e.t)) {
      if (quick(e) && item.answers.slice(-6).filter(quick).length >= 5) {
        item.restDay = dayOf(e.t);
        if (item.due <= e.t) {
          item.box = Math.min(item.box + 1, REVIEW_AFTER.length - 1);
          item.due = dayOf(item.restDay + (REVIEW_AFTER[item.box] + 0.5) * DAY);   // + half a day: safe when clocks change
        }
      }
    }
    return true;
  }

  active(exercise) { return listFor(exercise).filter((i) => this.unlocked.has(i.id)); }
  rests(id) { return this.byItem.get(id).restDay === dayOf(this.now()); }

  stats(id) {
    const last = this.byItem.get(id).answers.slice(-20);
    const right = last.filter((a) => a.ok);
    return {
      count: this.byItem.get(id).answers.length,
      accuracy: last.length ? right.length / last.length : null,
      time: median(right.filter((a) => a.rt !== null).map((a) => a.rt)),
      off: median(last.filter((a) => typeof a.ms === "number").map((a) => a.ms)),   // rhythm: how far from the beat
    };
  }

  solid(id) {
    const last = this.byItem.get(id).answers.slice(-6);
    if (last.length >= 3 && last.slice(-3).every(quick)) return true;
    return last.length >= 6 && last.filter((a) => a.ok).length >= 5 && (isRhythm(id) ||
      median(last.filter((a) => a.ok && a.rt !== null).map((a) => a.rt)) < limitsOf(id)[0]);
  }

  fluent(id) {
    const last = this.byItem.get(id).answers.slice(-10), right = last.filter((a) => a.ok);
    const time = median(right.filter((a) => a.rt !== null).map((a) => a.rt));
    return last.length === 10 && right.length >= 9 && (isRhythm(id) || (time !== null && time < limitsOf(id)[1])) &&
      dayOf(last[0].t) !== dayOf(last[9].t);
  }

  /** "none" | "learning" | "solid" | "fluent" */
  state(id) {
    if (!this.unlocked.has(id)) return "none";
    return this.fluent(id) ? "fluent" : this.solid(id) ? "solid" : "learning";
  }

  /** Good enough to add something new: solid, or reliably right even if slow. */
  ready(id) {
    const last = this.byItem.get(id).answers.slice(-10);
    if (isRhythm(id) && last.length >= 2 && last.slice(-2).every((a) => a.ok)) return true;
    return this.solid(id) || (last.length === 10 && last.filter((a) => a.ok).length >= 9);
  }
  nextNew(exercise) { return listFor(exercise).find((i) => !this.unlocked.has(i.id)) ?? null; }
  readyForNew(exercise) {
    const active = this.active(exercise);
    return this.nextNew(exercise) !== null && active.filter((i) => this.ready(i.id)).length >= active.length * 0.9;
  }

  /** 0 = known well, 1 = weak or never practised */
  weakness(id) {
    const { count, accuracy, time } = this.stats(id);
    if (count < 3) return 1;
    if (isRhythm(id)) return Math.min(1, (1 - accuracy) * 1.5);
    const limit = limitsOf(id)[0], slow = time === null ? 1 : Math.min(1, Math.max(0, (time - limit / 3) / limit));
    return Math.min(1, (1 - accuracy) * 1.5 + slow * 0.6);
  }

  /** The level of the phrases, from 1. A level can wait for something from another exercise (see needs in phrases.js). */
  phraseLevel() {
    let level = 1, recent = [];
    for (const e of this.phrases) {
      if (e.l !== level) continue;
      recent = [...recent, e].slice(-4);
      if (recent.filter(GOOD).length >= 3 && level < LEVELS.length && !this.phraseWaits(level + 1)) { level++; recent = []; }
      else if (recent.length === 4 && recent.every(POOR) && level > 1) { level--; recent = []; }
    }
    return level;
  }
  phraseWaits(level) { const { needs } = LEVELS[level - 1]; return Boolean(needs) && !needs.some((id) => this.unlocked.has(id)); }

  /** Flashed groups in one clef: { size, show } for the next group. */
  groupState(clef) { return staircase(this.groups.filter((e) => e.c === clef)); }

  /** The most frequent mix-ups in note reading: [{ asked, got, times }] */
  mixups(limit = 5) {
    const pairs = new Map();
    const wrong = this.events.filter((e) => e.k === "a" && exerciseOf(e.i) === "note" && !e.ok && e.got !== null).slice(-200);
    for (const e of wrong) {
      const key = e.i + ">" + e.got;
      const pair = pairs.get(key) ?? { asked: ITEMS.get(e.i), got: e.got, times: 0 };
      pair.times++;
      pairs.set(key, pair);
    }
    return [...pairs.values()].filter((p) => p.times > 1).sort((a, b) => b.times - a.times).slice(0, limit);
  }

  /** Days with a finished session, or at least ten answers when the app was closed half-way. */
  practiceDays() {
    const days = new Set(), answers = new Map();
    for (const e of this.events) {
      const day = dayOf(e.t);
      if (e.k === "s") days.add(day);
      if (e.k === "a" && e.x !== "check") {
        answers.set(day, (answers.get(day) ?? 0) + 1);
        if (answers.get(day) >= 10) days.add(day);
      }
    }
    return days;
  }

  /** Note reading by week, oldest first: [{ start, time, accuracy, count }] */
  weeks(limit = 8) {
    const groups = new Map();
    for (const e of this.events) {
      if (e.k !== "a" || exerciseOf(e.i) !== "note") continue;
      const start = weekStart(e.t);
      if (!groups.has(start)) groups.set(start, []);
      groups.get(start).push(e);
    }
    return [...groups].sort((a, b) => a[0] - b[0]).slice(-limit).map(([start, list]) => {
      const right = list.filter((a) => a.ok);
      return { start, count: list.length, accuracy: right.length / list.length,
        time: median(right.filter((a) => a.rt !== null).map((a) => a.rt)) };
    });
  }
}

/** Monday 0:00 of the week of t */
export function weekStart(t) {
  const d = new Date(dayOf(t));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Chooses the next item within one round. */
export class Picker {
  constructor(model, items, random = Math.random) {
    Object.assign(this, { model, items: [...items], random, turn: 0, seen: new Map() });
  }
  addItem(item) {
    this.items.push(item);
    this.seen.set(item.id, { turn: this.turn - 1, missed: true, rt: null });   // comes up soon and then again
  }
  score(item) {
    const { model } = this, seen = this.seen.get(item.id);
    let score;
    if (!seen) score = model.byItem.get(item.id).due <= model.now() ? 12 + 10 * model.weakness(item.id) : 4;
    else {
      const gap = this.turn - seen.turn;
      if (seen.missed) score = 100 + gap;
      else score = gap * Math.log2(1 + (seen.rt ?? 4000) / 1000);
    }
    if (model.rests(item.id)) score *= 0.05;         // only when nothing else is left
    const spread = this.items.length <= 5 ? 0.7 : 0.35;      // with few items the order would become a fixed loop
    return score * (1 - spread + 2 * spread * this.random());
  }
  /** allowed: optional filter, used for distances that would leave the staff. */
  next(allowed = () => true) {
    const pool = this.items.filter(allowed);
    const free = pool.filter((i) => {
      const s = this.seen.get(i.id);
      if (!s) return true;
      const others = s.missed || this.items.length > 5 ? 2 : 1;     // at least this many in between
      return this.turn - s.turn > Math.min(others, pool.length - 1);
    });
    let best = null, top = -1;
    for (const item of free.length ? free : pool) {
      const score = this.score(item);
      if (score > top) { top = score; best = item; }
    }
    if (!best) return null;
    this.seen.set(best.id, { ...(this.seen.get(best.id) ?? { missed: false, rt: null }), turn: this.turn++ });
    return best;
  }
  report(id, ok, rt) { const s = this.seen.get(id); if (s) Object.assign(s, { missed: !ok, rt }); }
}
