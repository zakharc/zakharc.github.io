/* sw.js — offline support for the Japan app (Lane A). Scope = this folder only (japan/), so the hub and korea.html
   are never served from here. tools/build.py fills BUILD and ASSETS (hashed URLs); unbuilt (dev) copies fall back
   to caching what the page fetches. */
const BUILD = '20261213-074911';
const ASSETS = ['../fonts/inter-latin-wght-normal.woff2','../novartis-game.js?v=0dacecaa7685','../scene-motion.js?v=649a0a0ef137','./app.js?v=8b403c8b83e9','./art.js?v=8778390fc103','./board.js?v=782019fd0862','./city3d.js?v=a0262bf06ba0','./contracts.js?v=471bbe1bc0b5','./core.js?v=d218706f515b','./couple3d.js?v=791fcddb8c1f','./data/trip.json','./day.js?v=eb84633d576c','./delights.js?v=10e2ba93042b','./duel.js?v=57c1c02677d9','./game.js?v=e14abe2be2ce','./holo.css?v=c22fb43631d8','./icons/apple-touch-icon.png','./icons/favicon-32.png','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./interlude.js?v=d309201c2ceb','./manifest.webmanifest','./marks.js?v=f393f84596f6','./play.css?v=702463fc6829','./propose.js?v=d56238f1907e','./quiz.js?v=14e31a0f0a4e','./review.js?v=124cb4453da5','./roles.js?v=8e722a0193a1','./route.js?v=b91add06655d','./scenes-journey.js?v=d0588c709929','./scenes-kyoto.js?v=8e2c20f6299f','./scenes-osaka.js?v=1fbcb2e6750a','./scenes-tokyo.js?v=44da29b105c9','./search.js?v=a26d4b0c9342','./sheet.js?v=59f6116e94cc','./stampbook.js?v=bc1f6f7aaf26','./sync.js?v=6f2cfad5df84','./tokens.css?v=a877e4b79a9e','./ui.css?v=ee92a60f0b07','./vendor/BufferGeometryUtils.js?v=b724892ed90f','./vendor/LICENSE-three.txt','./vendor/three.module.min.js?v=3e690ac7d180','./views.js?v=a71b660963ca','./welcome.js?v=8ffa65c24e86'];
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
    if (SHARED.has(url)) e.respondWith(cacheFirst(req));    // except precached shared files the app uses
    return;                                                 // (../scene-motion.js?v=…, ../fonts/inter….woff2)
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
