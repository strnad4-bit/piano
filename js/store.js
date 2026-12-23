// Everything is kept in this browser (IndexedDB). Progress is a log of events that is only ever added to,
// so backups from several devices can be merged without losing anything.

const NAME = "piano-practice";
let db = null;
export let saving = true;                        // false when the browser refuses to store anything

const request = (r) => new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });

export async function open() {
  try {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("log", { keyPath: "id" });
      r.result.createObjectStore("settings");
    };
    db = await request(r);
  } catch { saving = false; }
  const settings = { naming: "czech", volume: 0.8, device: crypto.getRandomValues(new Uint32Array(1))[0].toString(36) };
  if (!db) return { log: [], settings };
  const tx = db.transaction(["log", "settings"]);
  const [log, keys, values] = await Promise.all([
    request(tx.objectStore("log").getAll()),
    request(tx.objectStore("settings").getAllKeys()),
    request(tx.objectStore("settings").getAll()),
  ]);
  keys.forEach((key, i) => { settings[key] = values[i]; });
  if (!keys.includes("device")) await saveSetting("device", settings.device);
  log.sort((a, b) => a.t - b.t);
  return { log, settings };
}

function write(store, fn) {
  if (!db) return Promise.resolve();
  return new Promise((ok, fail) => {
    const tx = db.transaction(store, "readwrite");
    fn(tx.objectStore(store));
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => fail(tx.error);
  }).catch((err) => { saving = false; console.error("Could not save", err); });
}
export const saveSetting = (key, value) => write("settings", (s) => s.put(value, key));
export const deleteSetting = (key) => write("settings", (s) => s.delete(key));
export const saveEvents = (events) => write("log", (s) => { for (const e of events) s.put(e); });
export const deleteEvents = (ids) => write("log", (s) => { for (const id of ids) s.delete(id); });

// ---------- Backup ----------
export const makeBackup = (log) => JSON.stringify({ app: NAME, version: 1, saved: new Date().toISOString(), log });

/**
 * Returns the valid events of a backup file. Throws when the file is something else.
 * "m" is a song and "s" practice time; "a", "u", "p" and "g" come from the earlier note training and are kept as they are.
 */
export function readBackup(text) {
  const data = JSON.parse(text);
  if (data?.app !== NAME || !Array.isArray(data.log)) throw new Error("Not a backup of this app");
  const number = (v) => typeof v === "number" && Number.isFinite(v);
  const part = (v, of) => Number.isInteger(v) && v >= 0 && v <= of;
  const item = (v) => typeof v === "string" && /^[A-Z][\w#+/-]{0,15}$/.test(v);
  return data.log.filter((e) => e && typeof e.id === "string" && e.id.length < 60 && number(e.t) && (
    (e.k === "a" && item(e.i) && typeof e.ok === "boolean" && (e.rt === null || number(e.rt)) && (e.got === null || number(e.got)) && (e.ms == null || number(e.ms))) ||
    (e.k === "u" && item(e.i)) ||
    (e.k === "p" && part(e.l, 9) && e.l > 0 && ["T", "B"].includes(e.c) && part(e.n, 99) && e.n > 0 && part(e.p, e.n) && part(e.r, e.p) && part(e.e, 999) && (e.ms === null || number(e.ms))) ||
    (e.k === "g" && ["T", "B"].includes(e.c) && part(e.n, 9) && number(e.ms) && e.ms > 0 && e.ms < 60000 && typeof e.ok === "boolean" && part(e.r, e.n) && (e.rt === null || number(e.rt))) ||
    (e.k === "m" && typeof e.s === "string" && e.s.length < 80 && ["R", "L", "B"].includes(e.h) && part(e.l, 3) && ["w", "t"].includes(e.w) && part(e.sp, 100) &&
      part(e.n, 9999) && e.n > 0 && part(e.r, e.n) && part(e.a, 999) && part(e.b, 999) && (e.ms === null || number(e.ms))) ||
    (e.k === "s" && number(e.sec) && number(e.n))
  )).map((e) => {
    const { id, t, k } = e;
    if (k === "a") {
      const answer = { id, t, k, x: ["next", "check", "rhythm", "chord", "key", "ear"].includes(e.x) ? e.x : "note", i: e.i, ok: e.ok, rt: e.rt, got: e.got };
      return number(e.ms) ? { ...answer, ms: e.ms } : answer;
    }
    if (k === "g") return { id, t, k, c: e.c, n: e.n, ms: e.ms, ok: e.ok, r: e.r, rt: e.rt };
    if (k === "m") return { id, t, k, s: e.s, h: e.h, l: e.l, w: e.w, sp: e.sp, n: e.n, r: e.r, a: e.a, b: e.b, ms: e.ms };
    if (k === "p") return { id, t, k, l: e.l, c: e.c, n: e.n, p: e.p, r: e.r, e: e.e, ms: e.ms };
    return k === "u" ? { id, t, k, i: e.i } : { id, t, k, sec: e.sec, n: e.n };
  });
}

// ---------- Songbooks ----------
/**
 * Reads a songbook file: { app, kind: "songbook", id, title, songs: [{ id, title, origin, page, key, meter, bpm, level, notes }] }.
 * The notes are written as in song-book.js. Throws when the file is something else. Whether the notes can be read is
 * found out when the songs are built. A songbook is kept with the settings, under "book:" and its id.
 */
export function readBook(text) {
  const data = JSON.parse(text);
  if (data?.app !== NAME || data.kind !== "songbook" || !Array.isArray(data.songs)) throw new Error("Not a songbook");
  const id = (v) => typeof v === "string" && /^[a-z0-9-]{1,60}$/.test(v), words = (v) => typeof v === "string" && v.length < 200;
  const whole = (v, from, to) => Number.isInteger(v) && v >= from && v <= to;
  if (!id(data.id) || !words(data.title)) throw new Error("Not a songbook");
  const songs = data.songs.filter((s) => s && id(s.id) && words(s.title) && words(s.origin) && whole(s.page, 0, 9999) && whole(s.key, -6, 6) &&
    words(s.meter) && whole(s.bpm, 20, 240) && whole(s.level, 1, 5) && typeof s.notes === "string" && s.notes.length < 20000)
    .map(({ id, title, origin, page, key, meter, bpm, level, notes }) => ({ id, title, origin, page, key, meter, bpm, level, notes }));
  if (!songs.length) throw new Error("No songs in this songbook");
  return { id: data.id, title: data.title, songs };
}
