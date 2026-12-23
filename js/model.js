// What was played. Every event stays in the log, also those of the earlier note training (version 8 and before):
// they are kept for backups and in case the training comes back, but only songs and practice days are used here.

export const dayOf = (t) => new Date(t).setHours(0, 0, 0, 0);
/** Monday 0:00 of the week of t */
export function weekStart(t) {
  const d = new Date(dayOf(t));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export class Model {
  constructor(events = []) {
    this.events = [];
    this.ids = new Set();
    this.songs = [];
    for (const e of events) this.add(e);
  }
  add(e) {
    if (this.ids.has(e.id)) return;
    this.ids.add(e.id);
    this.events.push(e);
    if (e.k === "m") this.songs.push(e);
  }
  /** Days with some practice time or a finished song. */
  practiceDays() { return new Set(this.events.filter((e) => e.k === "s" || e.k === "m").map((e) => dayOf(e.t))); }
}
