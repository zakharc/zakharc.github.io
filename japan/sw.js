/* sw.js — offline support for the Japan app (Lane A). Scope = this folder only (japan/), so the hub and korea.html
   are never served from here. tools/build.py fills BUILD and ASSETS (hashed URLs); unbuilt (dev) copies fall back
   to caching what the page fetches. */
const BUILD = 'dev';
const ASSETS = [];
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'data/trip.json'].concat(ASSETS.length ? [] :
  ['app.js', 'contracts.js', 'core.js', 'marks.js', 'sync.js', 'search.js', 'board.js', 'route.js', 'day.js', 'sheet.js', 'views.js',
   'tokens.css', 'ui.css', 'icons/favicon-32.png', 'icons/icon-192.png']);

const PREFIX = 'tabiji-';
const STATIC = PREFIX + 'static-' + BUILD;     // shell + hashed modules/css/icons (precached)
const DATA = PREFIX + 'data';                  // trip.json (stale-while-revalidate)
const RUNTIME = PREFIX + 'runtime';            // fonts + Firebase SDK
const SCOPE = new URL('./', self.location).href;
const TRIP = new URL('data/trip.json', SCOPE).href;
const SHARED = new Set(ASSETS.filter(a => a.startsWith('../')).map(a => new URL(a, SCOPE).href));

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(STATIC);
    const list = [...new Set([...SHELL, ...ASSETS])];
    // one missing optional file must not break installation
    await Promise.all(list.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => {
      if (!r.ok) return;
      const put = [c.put(u, r.clone())];
      if (new URL(u, SCOPE).href === TRIP) put.push(caches.open(DATA).then(d => d.put(TRIP, r.clone())));
      return Promise.all(put);
    }).catch(() => {})));
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = [STATIC, DATA, RUNTIME];
    await Promise.all((await caches.keys()).filter(k => k.startsWith(PREFIX) && !keep.includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  const m = e.data || {};
  if (m.type === 'SKIP_WAITING') self.skipWaiting();
  // the first visit isn't controlled yet: the page reports what it loaded (incl. lazy modules) so it works offline next time
  if (m.type === 'CACHE_URLS' && Array.isArray(m.urls)) e.waitUntil(caches.open(STATIC).then(c => Promise.all(m.urls
    .filter(u => typeof u === 'string' && u.startsWith(SCOPE) && !u.startsWith(TRIP))
    .map(u => c.match(u).then(hit => hit || fetch(u).then(r => r.ok && c.put(u, r)).catch(() => {}))))));
});

const RUNTIME_HOSTS = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com\/firebasejs)\//;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;
  if (RUNTIME_HOSTS.test(url)) { e.respondWith(staleWhileRevalidate(req, RUNTIME)); return; }
  if (!url.startsWith(SCOPE)) {                           // outside japan/ (hub, korea.html, APIs): never touched,
    if (url.startsWith(self.location.origin + '/') && /[?&]v=/.test(url) && SHARED.has(url))   // except hashed shared
      e.respondWith(cacheFirst(req));                       // modules the app imports (e.g. ../scene-motion.js?v=…)
    return;
  }
  if (req.mode === 'navigate') { e.respondWith(navigate(req)); return; }
  const u = new URL(url);
  if (u.href.split('?')[0] === TRIP) { e.respondWith(staleWhileRevalidate(req, DATA, TRIP)); return; }
  if (u.searchParams.has('v')) { e.respondWith(cacheFirst(req)); return; }   // content-hashed → immutable
  e.respondWith(staleWhileRevalidate(req, STATIC));
});

async function navigate(req) {
  const c = await caches.open(STATIC);
  try {
    const r = await withTimeout(fetch(req), 3500);
    if (r && r.ok) { c.put('./', r.clone()); return r; }
    throw new Error('bad response');
  } catch (err) {
    return (await c.match('./')) || (await c.match('index.html')) || (await caches.match(req, { ignoreSearch: true })) || Response.error();
  }
}
async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) (await caches.open(STATIC)).put(req, r.clone());
  return r;
}
async function staleWhileRevalidate(req, name, key) {
  const c = await caches.open(name), k = key || req;
  const hit = await c.match(k, { ignoreVary: true });
  const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(k, r.clone()); return r; }).catch(() => null);
  if (hit) { net.catch(() => {}); return hit; }
  return (await net) || Response.error();
}
function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]); }
