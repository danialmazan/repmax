/* REPMAX service worker (template). The build fills in VERSION and PRECACHE
 * (see the repmax-sw plugin in vite.config.ts), so every deploy that changes
 * any file produces a byte-different worker and a fresh, versioned cache.
 *
 * Strategy: everything the app needs is precached at install, and served
 * cache-first, so the app opens instantly on poor gym connections and works
 * fully offline. A new version installs in the background and waits; the
 * page offers "Update" and only then does it take over (never mid-use).
 * Scope is /repmax/ and only repmax-* caches are ever touched, so other
 * projects on the same domain are unaffected.
 */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const PREFIX = 'repmax-';
const CACHE = PREFIX + VERSION;

const scopeURL = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' bypasses the HTTP cache so a deploy never mixes old and new files.
      cache.addAll(PRECACHE.map((path) => new Request(scopeURL(path), { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION' && event.source) event.source.postMessage({ type: 'VERSION', version: VERSION });
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    // Pages: the precached shell for this language (/ or /en/), ignoring query strings.
    const path = url.pathname.replace(/index\.html$/, '');
    const shell = path.endsWith('/en/') ? scopeURL('en/') : scopeURL('./');
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match(shell, { ignoreVary: true }))
        .then((cached) => cached || fetch(request)),
    );
    return;
  }

  event.respondWith(
    caches
      .open(CACHE)
      // ignoreVary: module scripts and fonts are requested with an Origin
      // header, and a server's "Vary: Origin" must not hide our own files.
      .then((cache) => cache.match(request, { ignoreSearch: true, ignoreVary: true }))
      .then((cached) => cached || fetch(request)),
  );
});
