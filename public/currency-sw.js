const cacheName = 'realtravel-currency-v1';
const shell = ['/currency-offline.html', '/currency-converter.js', '/styles.css'];
const pages = ['/', '/flights/', '/stays/', '/advisories/', '/map/'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  // The saved map has its own worker. Never cache API results or private trip data here.
  const path = url.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
  const navigation = request.mode === 'navigate' && pages.includes(path);
  if (!navigation && !shell.includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return cache.match(navigation ? '/currency-offline.html' : url.pathname);
  }));
});
