// Keeps a copy of the app on the phone so it opens without internet.
// Change VERSION whenever any file changes, or phones keep the old copy.
const VERSION = 'v8';
const FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/core.js', 'js/data.js', 'js/engine.js', 'js/exporter.js', 'js/goals.js', 'js/import-screen.js', 'js/importer.js', 'js/near.js', 'js/settings.js', 'js/store.js', 'js/ui.js'];
const CACHE = `spending-points-${VERSION}`;

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('spending-points-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // map lookups go straight to the network
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
