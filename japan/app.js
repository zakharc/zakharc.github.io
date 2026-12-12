// app.js — integrator: boot, router, day state, header, global events, view registry (Lane A)
import { EV, TABS, SLOTS } from './contracts.js';
import * as core from './core.js';
import * as marks from './marks.js';
import * as sync from './sync.js';
import * as search from './search.js';
import * as board from './board.js';
import * as route from './route.js';
import * as day from './day.js';
import * as sheet from './sheet.js';
import * as views from './views.js';

const { $, $$, esc, ic, qs, RM, store, save, vib, ymd, dEn, now, JST, LK, SCRATCH, bus, closeDlg, nameOf, initial, index, T } = core;

/* ================= dialogs: unlock scroll + backdrop close ================= */
['sheet', 'omikuji', 'whodlg', 'jbig'].forEach(id => { const d = document.getElementById(id); d.addEventListener('close', () => { if (!$$('dialog[open]').length) document.documentElement.classList.remove('lock'); }); d.addEventListener('click', e => { if (e.target === d) { if (id === 'sheet') sheet.close(); else closeDlg(d); } }); });

/* ================= view registry ================= */
let curDay = null, curTab = null;
const nav = { goDay, open: id => sheet.open(id), show: tab => { location.hash = tab; } };
/** ctx handed to every view: {T, core, marks, bus} (+ nav: {goDay(id,{source}), open(itemId), show(tab)}, search: search.js, heroArt(): fill #hero-art-slot) */
const ctx = { T, core, marks, bus, nav, search, syncStatus: () => sync.snapshot(), heroArt: () => fillHeroArt() };
/** [module, slot selector] — mounted in order once trip.json is loaded; every bus event is forwarded to update(evt). */
const VIEWS = [[route, '#route'], [day, '#day'], [board, '#board'], [sheet, '#sheet'], [views, '#main']];
const mounted = [];
export function register(mod, sel) {
  const el = typeof sel === 'string' ? $(sel) : sel; if (!el || !mod || typeof mod.mount !== 'function') return null;
  try { mod.mount(el, ctx); mounted.push(mod); } catch (e) { console.error('mount', sel, e); }
  return mod;
}
bus.on('*', (detail, type) => { const evt = { type, detail }; mounted.forEach(m => { if (typeof m.update === 'function') { try { m.update(evt); } catch (e) { console.error('update', type, e); } } }); });

/* ================= header: who / sync / theme ================= */
function paintWho() {
  const r = marks.role; document.documentElement.classList.toggle('me-her', r === 'her');
  const s = $('#who-seal'); s.className = 'pseal ' + (r || 'none'); s.textContent = r ? (r === 'me' ? '●' : '◆') : '?';
  $('#btn-who').setAttribute('aria-label', r ? `You are ${nameOf(r)} — switch person` : 'Who is using this phone?');
  $('#hub').href = marks.hubUrl(); if ($('#hub2')) $('#hub2').href = marks.hubUrl();
}
const paintBadge = () => { const r = marks.role; $('#stamp-badge').textContent = r && marks.countStamps(r) ? String(marks.countStamps(r)) : ''; };
bus.on(EV.ROLE_CHANGE, () => { paintWho(); if (T.trip) { day.paintAll(document); paintBadge(); } });
bus.on(EV.SYNC_STATUS, ({ state: s }) => { const d = $('#sync-dot'); d.className = 'dot' + (s === 'live' ? ' live' : s === 'wait' ? ' wait' : s === 'err' || s === 'offline' ? ' err' : ''); d.title = s === 'live' ? 'Live sync' : s === 'wait' ? 'Connecting…' : s === 'err' || s === 'offline' ? 'Offline — changes saved on this phone' : 'Local only'; });
let dirty = new Set(), dirtyQ = false;
bus.on(EV.MARK_CHANGE, ({ key, remote }) => {
  if (!T.trip) return;
  if (!remote) { day.paint(key); paintBadge(); return; }
  dirty.add(key); if (dirtyQ) return; dirtyQ = true;
  queueMicrotask(() => { dirtyQ = false; const ks = dirty; dirty = new Set(); ks.forEach(k => day.paint(k)); paintBadge(); });
});

function applyTheme(t) {
  document.documentElement.dataset.theme = t; $('#meta-theme').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  const b = $('#btn-theme'); b.innerHTML = ic(t === 'dark' ? 'sun' : 'moon'); b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  bus.emit(EV.THEME_CHANGE, { theme: t, contrast: document.documentElement.dataset.contrast || (matchMedia('(prefers-contrast: more)').matches ? 'more' : 'normal') });
}
applyTheme(document.documentElement.dataset.theme);
$('#btn-theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; save('jp27-theme', t); applyTheme(t); };
const mqDark = matchMedia('(prefers-color-scheme: dark)');
mqDark.addEventListener && mqDark.addEventListener('change', e => { if (store('jp27-theme', null)) return; applyTheme(e.matches ? 'dark' : 'light'); });
$('#btn-omikuji').onclick = views.openOmikuji;
$('#btn-who').onclick = views.openWho;
paintWho();

/* ================= day state ================= */
/** Select a day. o: {source, force, noHash, anim:false} → emits day:change {id, prev, dir, source, anim, align}. */
export function goDay(id, o) {
  o = o || {}; const d = T.dayById[id]; if (!d) return; if (id === curDay && !o.force) return;
  const prev = curDay, first = prev == null, dir = !first && T.dayById[prev] && T.dayById[prev]._i > d._i ? -1 : 1; curDay = id; if (!SCRATCH) save(LK('day'), id);
  if (!o.noHash) history.replaceState(history.state, '', '#' + id);
  if (!first) $('#sr-live').textContent = `Day ${d._i}, ${dEn(d.date)}, ${core.stationNo(d)} · ${day.stationPlace(d)}: ${d.title || ''}`;
  if (!first) cityTransition(prev, id, o.source || 'nav');
  bus.emit(EV.DAY_CHANGE, { id, prev, dir, source: o.source || (first ? 'boot' : 'nav'), anim: o.anim !== false, align: !o.noHash });
}

/* ================= router ================= */
function show(tab) {
  const prev = curTab; curTab = tab;
  TABS.forEach(t => { $('#v-' + t).hidden = t !== tab; });
  $$('#tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === tab ? 'page' : 'false'));
  bus.emit(EV.VIEW_SHOW, { tab, prev });
}
function onHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!T.trip) return;
  if (['stays', 'stamps', 'info'].includes(h)) { show(h); window.scrollTo(0, 0); return; }
  show('journey');
  if (T.dayById[h]) goDay(h, { noHash: true, anim: curDay != null, source: 'hash' }); else if (h === 'journey') { window.scrollTo(0, 0); }
}
addEventListener('hashchange', onHash);
addEventListener('popstate', e => { if ($('#sheet').open && !(e.state && e.state.sheet)) sheet.close(true); });

/* ================= global events ================= */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-heart],[data-stamp],[data-open],[data-day],[data-stay],[data-omikuji],[data-who],[data-jbig],.sh-close');
  if (!t) return;
  if (t.matches('.sh-close') && t.closest('#sheet')) { sheet.close(); return; }
  if (t.dataset.heart != null) { e.preventDefault(); if (!views.needRole()) return; const on = marks.toggle('hearts', t.dataset.heart); if (on) { day.burst(t); vib(8); } return; }
  if (t.dataset.stamp != null) { e.preventDefault(); if (!views.needRole()) return; const k = t.dataset.stamp, on = marks.toggle('stamps', k); if (on) { bus.emit(EV.STAMP_PRESS, { key: k, rect: t.getBoundingClientRect() }); day.stampFx(k, t); } return; }
  if (t.dataset.open != null) { e.preventDefault(); sheet.open(t.dataset.open); return; }
  if (t.dataset.day != null && t.dataset.day) { e.preventDefault(); goDay(t.dataset.day, { source: t.closest('#route') ? 'route' : 'nav' }); return; }
  if (t.dataset.stay != null) { e.preventDefault(); location.hash = 'stays'; setTimeout(() => { const s = document.getElementById('stay-' + t.dataset.stay); if (s) s.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' }); }, 80); return; }
  if (t.dataset.jbig != null) { e.preventDefault(); sheet.openJbig(t.dataset.jbig); return; }
  if (t.dataset.omikuji != null) { views.openOmikuji(); return; }
  if (t.dataset.who != null) { views.openWho(); return; }
});
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || $$('dialog[open]').length || $('#v-journey').hidden) return;
  if (/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return;
  const i = T.dayById[curDay] ? T.dayById[curDay]._i : -1;
  if (e.key === 'ArrowRight' && T.days[i + 1]) { goDay(T.days[i + 1].id, { source: 'key' }); e.preventDefault(); }
  if (e.key === 'ArrowLeft' && T.days[i - 1]) { goDay(T.days[i - 1].id, { source: 'key' }); e.preventDefault(); }
});
let lastMin = -1;
const tick = force => { const ms = now(); bus.emit(EV.TICK_SEC, { ms, force: !!force }); const m = Math.floor(ms / 6e4); if (m !== lastMin) { lastMin = m; bus.emit(EV.TICK_MIN, { ms }); } };
setInterval(() => { if (document.visibilityState === 'visible' && T.trip) tick(); }, 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && T.trip) tick(true); });

/* ================= Lane C wiring: 3D day hero, city transitions, journey poster ================= */
// city3d.js is listed in the importmap by default (build.py versions it); ?3d=… also forces loading. city3d itself
// shows the poster first and lazy-loads three after idle + visible; ?3d=0 keeps the poster.
let hero3d = null, c3d = null;
function importMapHas(spec) { try { const m = JSON.parse(($('script[type="importmap"]') || {}).textContent || '{}'); return !!(m.imports && m.imports[spec]); } catch (e) { return false; } }
const safe = fn => { try { return fn(); } catch (e) { console.warn('3d', e && e.message); } };
function load3D() {
  const slot = $(SLOTS.day3d); if (!slot || !(qs.has('3d') || importMapHas('./city3d.js'))) return;
  import('./city3d.js').then(m => {
    if (!m || typeof m.mountHero !== 'function') return;   // no WebGL → city3d keeps the poster itself
    c3d = m;
    const showScene = id => {
      const d = T.dayById[id], scene = core.sceneOf(d), family = scene.startsWith('tokyo') ? 'tokyo' : ['osaka','kyoto'].includes(scene) ? scene : 'journey';
      // A partial build can ship a poster before its scene chunk. Don't request an absent module.
      if (qs.get('3d') !== '0' && importMapHas('./city3d.js') && !importMapHas(`./scenes-${family}.js`)) { hero3d?.destroy(); hero3d = null; return; }
      slot.hidden = false;
      const focus = (d && d.focus) || null;
      if (hero3d) hero3d.setDay(id, { scene, focus });
      else hero3d = m.mountHero(slot, { dayId: id, scene, focus, bus, onLandmark: x => nav.open(x) });
    };
    showScene(curDay);
    // theme + sheet:open/close are handled by city3d through `bus`
    bus.on(EV.DAY_CHANGE, x => safe(() => showScene(x.id)));
    bus.on(EV.STAMP_PRESS, x => safe(() => hero3d && hero3d.pulseStamp(x.key)));
    const feed = () => { if (hero3d && typeof hero3d.setProgress === 'function') { const b = core.getBoard(); if (b.inAir) safe(() => hero3d.setProgress(b.inAir.p)); } };
    bus.on(EV.TICK_MIN, feed); feed();
  }).catch(e => console.warn('3d', e && e.message));
}
const USER_NAV = new Set(['route', 'nav', 'key', 'swipe', 'board']);
/** Shinkansen / flight interlude when the city changes on user navigation. Never blocks: the day swaps underneath. */
function cityTransition(prevId, nextId, source) {
  const a = T.dayById[prevId], b = T.dayById[nextId];
  if (!c3d || typeof c3d.playTransition !== 'function' || !a || !b || a.city === b.city || !USER_NAV.has(source)) return;
  const kind = a.city === 'Munich' || b.city === 'Munich' ? 'flight' : 'shinkansen';
  const name = d => d.city === 'Munich' ? 'Munich' : core.cityMeta(d.city).name;
  safe(() => Promise.race([c3d.playTransition(kind, { from: name(a), to: name(b) }), new Promise(r => setTimeout(r, 1600))]).catch(() => {}));
}
/** Journey poster for #hero-art-slot (Lane B decides visibility/styling): scene by trip phase. */
export async function fillHeroArt() {
  const slot = $(SLOTS.heroArt); if (!slot) return;
  try {
    const art = await import('./art.js'), b = core.getBoard();
    const scene = b.phase === 'before' ? 'flight-out' : b.phase === 'after' ? 'flight-home' : b.phase === 'inair' ? (b.inAir && b.inAir.flight === T.trip.flights[0] ? 'flight-out' : 'flight-home') : core.sceneOf(b.day);
    slot.dataset.scene = scene;
    slot.innerHTML = art.poster(scene, { theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light' });
  } catch (e) {}
}
bus.on(EV.THEME_CHANGE, () => { if ($(SLOTS.heroArt) && $(SLOTS.heroArt).dataset.scene) fillHeroArt(); });

/* ================= offline banner · service worker · update toast ================= */
const ago = ms => { const m = Math.round(Math.max(0, Date.now() - ms) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
let netEl = null, netHidden = false;
function paintNet() {
  const off = navigator.onLine === false;
  if (!off) { netHidden = false; if (netEl) { netEl.remove(); netEl = null; } return; }
  if (netHidden) return;
  const last = Math.max(store('jp27-fetched', 0) || 0, sync.updatedAt() || 0);
  const html = `<span><b>Offline</b>${last ? ' · updated ' + ago(last) : ''} — hearts &amp; stamps are saved on this phone</span>`;
  if (!netEl) { netEl = document.createElement('div'); netEl.className = 'toast net'; netEl.setAttribute('role', 'status'); netEl.title = 'Tap to hide';
    netEl.onclick = () => { netHidden = true; netEl.remove(); netEl = null; }; $('#toasts').prepend(netEl); }
  if (netEl.innerHTML !== html) netEl.innerHTML = html;
}
addEventListener('online', paintNet); addEventListener('offline', () => { netHidden = false; paintNet(); });
bus.on(EV.SYNC_STATUS, paintNet); bus.on(EV.TICK_MIN, paintNet);
paintNet();

function updateToast(reg) {
  if ($('#toasts .toast.upd')) return;
  const t = document.createElement('div'); t.className = 'toast upd'; t.setAttribute('role', 'status');
  t.innerHTML = `<span><b>Update ready</b> — tap to refresh</span>`;
  t.onclick = () => { t.remove(); if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); else location.reload(); };
  $('#toasts').appendChild(t);
}
/** SW: only for built pages (importmap filled by tools/build.py) or ?sw=1; ?sw=0 unregisters. Scope = japan/ only. */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  if (qs.get('sw') === '0') { sw.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); return; }
  if (!(qs.get('sw') === '1' || importMapHas('./app.js'))) return;
  let reloading = false;
  sw.addEventListener('controllerchange', () => { if (reloading || !hadController) return; reloading = true; location.reload(); });
  const hadController = !!sw.controller;
  sw.register('sw.js', { scope: './' }).then(reg => {
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) updateToast(reg); });
    if (reg.waiting && sw.controller) updateToast(reg);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    sw.ready.then(r => { const urls = performance.getEntriesByType('resource').map(e => e.name).concat(location.href.split('#')[0]);
      (r.active || sw.controller) && (r.active || sw.controller).postMessage({ type: 'CACHE_URLS', urls }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
if (document.readyState === 'complete') registerSW(); else addEventListener('load', registerSW);

/* ================= boot ================= */
function pickStartDay() {
  const h = decodeURIComponent(location.hash.slice(1)); if (T.dayById[h]) return h;
  const ms = now(), live = core.getBoard(ms);
  if (live.inAir) { const flight = T.flat.find(x => x.it.kind === 'flight' && x.st === live.inAir.dep); if (flight) return flight.day.id; }
  const today = ymd(ms, JST), d = T.days.find(x => x.date === today); if (d) return d.id;
  const last = !SCRATCH && store(LK('day'), null); if (last && T.dayById[last]) return last;
  return live.day?.id || T.days[0]?.id;
}
let booted = false;
function boot(t) {
  if (booted) return; booted = true;
  try { start(t); } catch (e) {
    console.error('boot', e);
    failState('Something went wrong', 'The plan could not be shown. Try again — your hearts and stamps are safe on this phone.', () => location.reload());
    return;
  }
  window.__jpBooted = true; try { sessionStorage.removeItem('jp27-reload'); } catch (e) {}
}
function start(t) {
  index(t); paintWho();
  $('#foot').innerHTML = `<span class="seal" aria-hidden="true"></span><span><b>tabiji</b> · a roameo trip for ${esc(nameOf('me'))} &amp; ${esc(nameOf('her'))}</span><a href="${marks.hubUrl()}" class="lk" style="justify-content:center">${ic('back')}All trips</a>`;
  VIEWS.forEach(([m, sel]) => register(m, sel));
  bus.emit(EV.TRIP_READY, { T });
  bus.emit(EV.SYNC_STATUS, sync.snapshot());   // views mounted after the first status event still get one
  const h = decodeURIComponent(location.hash.slice(1));
  goDay(pickStartDay(), { noHash: true, source: 'boot' });
  if (['stays', 'stamps', 'info'].includes(h)) show(h); else show('journey');
  paintBadge();
  const go = () => { sync.start(); load3D(); fillHeroArt(); }; if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 400);
}
/** Never leave the skeleton up: a blank state with a Retry button. */
function failState(title, msg, retry) {
  $('#day').innerHTML = `<div class="blank"><b>${esc(title)}</b><p>${esc(msg)}</p>${retry ? '<p><button type="button" class="btn" id="load-retry">Retry</button></p>' : ''}</div>`;
  const b = $('#load-retry'); if (b) b.onclick = () => { b.disabled = true; retry(); };
}
const offline = retry => failState('Offline', "Couldn't load the plan. Connect once and it will be kept on this phone.", retry);
/* trip.json: network first; after 4 s the cached copy (jp27-trip) if there is one; without a cache give up at 12 s
   and show Offline + Retry (one automatic retry first). */
function load(attempt) {
  if (booted) return;
  const cached = () => store('jp27-trip', null);
  const ctl = 'AbortController' in window ? new AbortController() : null;
  let done = false;
  const fail = () => {
    if (done || booted) return; done = true; clearTimeout(soft); clearTimeout(hard);
    const c = cached(); if (c) { boot(c); return; }
    if (!attempt) { failState('Loading again…', 'The plan is taking a while. Trying once more.'); setTimeout(() => load(1), 1500); }
    else offline(() => load(attempt + 1));
  };
  const soft = setTimeout(() => { const c = cached(); if (c && !done) { done = true; clearTimeout(hard); if (ctl) ctl.abort(); boot(c); } }, 4000);
  const hard = setTimeout(() => { if (ctl) ctl.abort(); fail(); }, 12000);
  fetch('data/trip.json', { cache: 'no-cache', signal: ctl && ctl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(t => { if (done) return; done = true; clearTimeout(soft); clearTimeout(hard); try { localStorage.setItem('jp27-trip', JSON.stringify(t)); } catch (e) {} save('jp27-fetched', Date.now()); boot(t); })
    .catch(fail);
}
load(0);

window.__tabiji = { get day() { return curDay; }, get tab() { return curTab; }, get hero3d() { return hero3d; }, get state() { return marks.S; }, get role() { return marks.role; }, get status() { return sync.status(); }, goDay, openItem: id => sheet.open(id), core, marks, bus, search, sync };
