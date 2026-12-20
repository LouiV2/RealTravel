const cacheName = 'realtravel-map-v22';
const assets = ['/map/', '/map/walk.js', '/map/map.js', '/map/map.css', '/map/leaflet/leaflet.js',
  '/map/library.js', '/map/services.js', '/map/airport-data.js', '/map/airports.js', '/map/leaflet/leaflet.css', '/styles.css', '/currency-converter.js'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || !assets.includes(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(() =>
    caches.open(cacheName).then(cache => cache.match(url.pathname))));
});
