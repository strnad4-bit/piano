// Keeps a copy of the app on the device so it works offline.
// Change VERSION with every upload: that is how devices notice there is something new.
const VERSION = "8";
const PREFIX = "piano-practice-", CACHE = PREFIX + VERSION;
const FILES = [
  "./", "index.html", "style.css", "manifest.webmanifest", "test.html",
  "js/app.js", "js/beat.js", "js/dom.js", "js/flash.js", "js/groups.js", "js/harmony.js", "js/keyboard.js", "js/midi.js", "js/model.js", "js/naming.js", "js/notes.js", "js/phrase-draw.js", "js/phrases.js", "js/play.js", "js/practice.js",
  "js/rhythm-draw.js", "js/rhythms.js", "js/song-book.js", "js/song-draw.js", "js/song-play.js", "js/songs.js", "js/sound.js", "js/staff.js", "js/stage.js", "js/store.js", "js/tap.js", "js/theory.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  // Other projects on the same github.io address have their own caches: leave those alone
  e.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "activate") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
