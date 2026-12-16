// service-worker.js - lets the installed app open without internet.
//
// The first visit stores all app files on the phone. After that the app opens
// from those stored copies straight away, and quietly fetches newer versions in
// the background (you get them the next time you open the app).
// Your beers are NOT stored here; they live in the browser's local storage.
// Only the place search still needs internet.
//
// When you change the list of files below, also raise the version number.

const CACHE = "beer-atlas-v10";
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "js/storage.js",
  "js/sea-art.js",
  "js/map.js",
  "js/flags.js",
  "js/achievements.js",
  "js/app.js",
  "data/map-data.js",
  "data/glyphs.js",
  "vendor/maplibre/maplibre-gl.js",
  "vendor/maplibre/maplibre-gl.css",
  "fonts/EBGaramond.ttf",
  "fonts/EBGaramond-Italic.ttf",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Throw away stored copies from older versions.
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Only our own files; the place search (OpenStreetMap) goes straight to the internet.
  if (event.request.method !== "GET" || url.origin !== location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const stored = await cache.match(event.request, { ignoreSearch: true });
      const fresh = fetch(event.request)
        .then((response) => {
          if (response.ok) cache.put(event.request, response.clone());
          return response;
        })
        .catch(() => stored);
      return stored || fresh;
    })
  );
});
