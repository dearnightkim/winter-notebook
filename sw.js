// Bump this version before publishing a change. The build sets the HTML release marker from it.
const CACHE_VERSION = '13';
const scope = new URL(self.registration.scope);
const cachePrefix = 'winter-notebook:' + scope.pathname + ':';
const cacheName = cachePrefix + CACHE_VERSION;
const indexURL = new URL('index.html', scope).href;
const precacheURLs = new Set([
  indexURL,
  new URL('manifest.webmanifest', scope).href,
  new URL('register.js', scope).href,
  new URL('icons/icon-192.png', scope).href,
  new URL('icons/icon-512.png', scope).href,
]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Fetch and verify the entire release before taking control.
    const entries = await Promise.all([...precacheURLs].map(async url => {
      const response = await fetch(url, { cache: 'reload', redirect: 'error' });
      if (!response.ok) throw new Error('Precache failed: ' + url);
      return [url, response];
    }));

    const responses = new Map(entries);
    const html = await responses.get(indexURL).clone().text();
    if (!html.includes('<meta name="winter-notebook-release" content="' + CACHE_VERSION + '">')) {
      throw new Error('The notebook and service worker belong to different releases.');
    }

    const cache = await caches.open(cacheName);
    try {
      await Promise.all(entries.map(([url, response]) => cache.put(url, response)));
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const stale = names.filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(stale.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const reply = event.ports[0];
  if (event.data !== 'check-notebook-cache' || !reply) return;
  event.waitUntil((async () => {
    try {
      const cached = await Promise.all([...precacheURLs].map(url => caches.match(url, { cacheName })));
      reply.postMessage(cached.every(response => response?.ok) ? CACHE_VERSION : null);
    } catch {
      reply.postMessage(null);
    }
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin) return;

  const isIndex = event.request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL(indexURL).pathname);
  const key = isIndex ? indexURL : url.href;
  if (!precacheURLs.has(key)) return;

  event.respondWith((async () => {
    return await caches.match(key, { cacheName }) || fetch(event.request);
  })());
});
