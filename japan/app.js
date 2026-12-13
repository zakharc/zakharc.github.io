// app.js — integrator: boot, router, day state, header, global events, view registry (Lane A)
import { EV, TABS, SLOTS, PLAY_MODULES } from './contracts.js';
import * as core from './core.js';
import * as marks from './marks.js';
import * as sync from './sync.js';
import * as roles from './roles.js';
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
/**
 * ctx handed to every view. T is the EFFECTIVE plan (base + agreed changes; == ctx.plan()); core.base() is the base.
 * roles: roles.js (review, proposals, duel, approve, quiz, moments) · play: optional v3.1 modules (see below).
 */
const ctx = { T, core, marks, bus, nav, search, roles, plan: roles.plan, syncStatus: () => sync.snapshot(), heroArt: () => fillHeroArt(), hero: () => heroApi, play: null };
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

/* Browser chrome colour: the warm header in light, the yoru night in dark. Both metas get the in-app theme's colour so the
   toggle wins over the OS scheme (each meta keeps its media query for the first paint). Lane B may provide --theme-color. */
const THEME_COLOR = { light: '#fdf2e2', dark: '#1c1a2e' };
function paintThemeColor() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const c = getComputedStyle(document.documentElement).getPropertyValue('--theme-color').trim() || THEME_COLOR[t];
  ['#meta-theme', '#meta-theme-dark'].forEach(s => { const m = $(s); if (m && m.content !== c) m.content = c; });
}
bus.on(EV.THEME_CHANGE, paintThemeColor);
function applyTheme(t) {
  document.documentElement.dataset.theme = t; paintThemeColor();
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
      else hero3d = m.mountHero(slot, { dayId: id, scene, focus, bus, couple: true, onLandmark: x => nav.open(x) });
      syncTrail(id);
    };
    showScene(curDay);
    // theme + sheet:open/close are handled by city3d through `bus`
    bus.on(EV.DAY_CHANGE, x => safe(() => showScene(x.id)));
    bus.on(EV.STAMP_PRESS, x => heroApi.pulseStamp(x.key));
    bus.on(EV.PLAN_CHANGE, () => syncTrail(curDay));
    const feed = () => { if (hero3d && typeof hero3d.setProgress === 'function') { const b = core.getBoard(); if (b.inAir) safe(() => hero3d.setProgress(b.inAir.p)); } };
    bus.on(EV.TICK_MIN, feed); feed();
  }).catch(e => console.warn('3d', e && e.message));
}
/* ---- the couple on the day's trail: a safe facade for views (ctx.hero()) ---- */
const off3d = () => qs.get('3d') === '0';
const TRAIL_SKIP = new Set(['transit', 'flight']);
let trailDay = null, trailStops = [];
/** Effective plan stops of a day for the 3D trail (no transit/flight legs; removed stops are already gone from T). */
const trailFor = dayId => { const d = T.dayById[dayId]; return d ? d.items.filter(it => it && !TRAIL_SKIP.has(it.kind) && !it._removed)
  .map(it => ({ id: it.id, kind: it.kind, title: it.title, t: it.t || '', lat: it.lat, lng: it.lng })) : []; };
function syncTrail(dayId) {
  trailDay = dayId; trailStops = trailFor(dayId);
  if (hero3d && typeof hero3d.setTrail === 'function') safe(() => hero3d.setTrail(dayId, trailStops));
}
const ARRIVE = { food: 'heart', cafe: 'heart', sight: 'photo', experience: 'photo', nature: 'point', night: 'cheer', shop: 'cheer', stay: 'wave', transit: 'wave', flight: 'wave' };
const wait = ms => new Promise(r => setTimeout(r, ms));
/**
 * ctx.hero(): always an object, never null. Every call is a guarded no-op when the 3D hero isn't mounted, under ?3d=0
 * or (for movement) reduced motion; travelTo always resolves within 1.5 s (true = the couple walked).
 */
const heroApi = {
  get available() { return !!hero3d && !off3d(); },
  get raw() { return hero3d; },
  stopIndex: itemId => trailStops.findIndex(x => x.id === itemId),
  setTrail(dayId, stops) { if (hero3d && hero3d.setTrail) safe(() => hero3d.setTrail(dayId, stops || trailFor(dayId))); },
  setTrailProgress(p, o) { if (hero3d && !off3d() && hero3d.setTrailProgress) safe(() => hero3d.setTrailProgress(p, o)); },
  travelTo(i, o) {
    if (!hero3d || off3d() || RM.matches || !hero3d.travelTo) return Promise.resolve(false);
    if (typeof i === 'string') i = heroApi.stopIndex(i);
    if (!(i >= 0)) return Promise.resolve(false);
    let p; try { p = Promise.resolve(hero3d.travelTo(i, Object.assign({ duration: 1100 }, o || {}))); } catch (e) { return Promise.resolve(false); }
    return Promise.race([p.then(() => true, () => false), wait(1500).then(() => true)]);
  },
  gesture(name) { if (hero3d && !off3d() && hero3d.gesture && name) safe(() => hero3d.gesture(name)); },
  setCompact(on) { if (hero3d && hero3d.setCompact) safe(() => hero3d.setCompact(!!on)); },
  setCouple(on) { if (hero3d && hero3d.setCouple) safe(() => hero3d.setCouple(!!on)); },
  pulseStamp(key) { if (hero3d && hero3d.pulseStamp) safe(() => hero3d.pulseStamp(key)); },
  getStats() { return Object.assign({ mode: 'none' }, hero3d && hero3d.getStats ? safe(() => hero3d.getStats()) : {}, { couple: !!hero3d && !off3d(), trailDay, trailStops: trailStops.length }); },
};
// arrival gestures: a stop sheet opens (after travel or a tap) → the stop's moment gesture, else by kind
bus.on(EV.SHEET_OPEN, ({ id }) => { const r = T.itemById[id]; if (!r) return; const m = roles.momentFor(id); heroApi.gesture((m && m.gesture) || ARRIVE[r.it.kind] || 'photo'); });
bus.on(EV.REVIEW_CHANGE, d => { if (!d.remote && d.state === 'heart') heroApi.gesture('heart'); });

/* ---- city changes: first arrival in a city → interlude (once per city per device), else a short transition ---- */
const USER_NAV = new Set(['route', 'nav', 'key', 'swipe', 'board']);
const cityName = d => d.city === 'Munich' ? 'Munich' : core.cityMeta(d.city).name;
/** Full city interlude (Lane B's interlude.js, else Lane C's 3D/poster interlude); ≤ 8 s, skippable, always resolves. */
async function playInterlude(fromDay, toDay) {
  const kind = fromDay.city === 'Munich' || toDay.city === 'Munich' ? 'flight' : 'shinkansen';
  const run = async () => {
    const m = await loadPlay('interlude');
    if (m && typeof m.playCityInterlude === 'function') return m.playCityInterlude(ctx, fromDay.city, toDay.city);
    if (c3d && typeof c3d.playInterlude === 'function') return c3d.playInterlude(kind, { from: cityName(fromDay), to: cityName(toDay),
      lines: [`Day ${toDay._i} · ${kind === 'flight' ? 'wheels up' : 'the Nozomi slows down…'}`, `${cityName(fromDay)}, that was wonderful.`, `Hello, ${cityName(toDay)}.`] });
    if (c3d && typeof c3d.playTransition === 'function') return c3d.playTransition(kind, { from: cityName(fromDay), to: cityName(toDay) });
  };
  interludeOn = true;
  try { await Promise.race([run(), wait(8000)]); } catch (e) { console.warn('interlude', e && e.message); } finally { interludeOn = false; }
}
function cityTransition(prevId, nextId, source) {
  const a = T.dayById[prevId], b = T.dayById[nextId];
  if (!a || !b || a.city === b.city || !USER_NAV.has(source)) return;       // never during scrub-drag / hash / plan
  const seen = store('jp27-interlude-seen', {});
  // arriving = moving forward into the city (browsing back to an earlier city only gets the short transition)
  if (!seen[b.city] && b._i > a._i) { seen[b.city] = Date.now(); save('jp27-interlude-seen', seen); playInterlude(a, b); return; }
  if (!c3d || typeof c3d.playTransition !== 'function') return;
  const kind = a.city === 'Munich' || b.city === 'Munich' ? 'flight' : 'shinkansen';
  safe(() => Promise.race([c3d.playTransition(kind, { from: cityName(a), to: cityName(b) }), wait(1600)]).catch(() => {}));
}
/** During the trip the interlude plays by itself only on the first app open of a new city's day. */
function bootInterlude() {
  const b = core.getBoard(); if (b.phase !== 'trip' || !b.day) return;
  const d = b.day, prev = T.days[d._i - 1]; if (!prev || prev.city === d.city || d.id !== curDay) return;
  const seen = store('jp27-interlude-seen', {}); if (seen[d.city]) return;
  seen[d.city] = Date.now(); save('jp27-interlude-seen', seen); playInterlude(prev, d);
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

/* ================= v3.1 play layer: optional modules, effective plan, welcome ================= */
// Optional modules owned by other lanes. On a built page only modules present in the import map are loaded (build.py
// drops entries for missing files), so a missing file is a silent no-op; failures are swallowed.
const PLAY = { welcome: () => import('./welcome.js'), review: () => import('./review.js'), interlude: () => import('./interlude.js'),
  couple3d: () => import('./couple3d.js'), game: () => import('./game.js'), propose: () => import('./propose.js'), duel: () => import('./duel.js'), quiz: () => import('./quiz.js') };
const playCache = {};
/** Load an optional module by name ('welcome'|'review'|…); resolves to the module or null. */
function loadPlay(name) {
  if (!PLAY[name] || !importMapHas(PLAY_MODULES[name])) return Promise.resolve(null);
  return playCache[name] || (playCache[name] = PLAY[name]().catch(e => { console.warn('play', name, e && e.message); return null; }));
}
let playMode = null;
function setPlayMode(mode) { if (mode === playMode) return; playMode = mode; bus.emit(EV.PLAY_MODE, { mode }); }
ctx.play = {
  load: loadPlay,
  mode: () => playMode,
  setMode: setPlayMode,
  /** Cinematic welcome (+ player select when no role). Resolves to the role. */
  welcome: async () => {
    const m = await loadPlay('welcome'); if (!m || typeof m.mountWelcome !== 'function') return marks.role;
    setPlayMode(marks.role ? 'welcome' : 'select');
    let r = null; try { r = await m.mountWelcome(ctx); } catch (e) { console.warn('welcome', e && e.message); }
    if ((r === 'me' || r === 'her') && r !== marks.role) marks.setRole(r);
    save('jp27-welcomed', Date.now()); setPlayMode('trip');
    return marks.role;
  },
  /** City interlude by city name or day id: ctx.play.interlude('Tokyo', 'Osaka'). */
  interlude: (from, to) => { const f = T.days.find(d => d.id === from || d.city === from), t = T.days.find(d => d.id === to || d.city === to); return f && t ? playInterlude(f, t) : Promise.resolve(); },
  review: async () => { const m = await loadPlay('review'); if (m && m.openReview) { setPlayMode('review'); try { await m.openReview(ctx); } finally { setPlayMode('trip'); } } },
  summary: async () => { const m = await loadPlay('review'); if (m && m.openSummary) return m.openSummary(ctx); },
  game: async () => { const m = await loadPlay('game'); if (m && m.openGame) return m.openGame(ctx); },
};
/** First open per device (outside the trip / in-air phases), ?welcome=1 forces, ?welcome=0 skips. */
function maybeWelcome() {
  const q = qs.get('welcome');
  if (q === '0') return setPlayMode('trip');
  const ph = core.getBoard().phase;
  if (q !== '1' && (store('jp27-welcomed', null) || ph === 'trip' || ph === 'inair')) return setPlayMode('trip');
  ctx.play.welcome();
}
// the game: header entry once game.js is part of the build (Lane B's menu shows "Play the game" when it's visible)
if (importMapHas(PLAY_MODULES.game)) { const b = $('#btn-play'); if (b) { b.hidden = false; b.onclick = () => ctx.play.game(); } }
let interludeOn = false;
/** A quiet moment: no welcome / review / interlude / transition overlay, no open dialog or sheet, page visible. */
function quietNow() {
  return (playMode === 'trip' || playMode == null) && !interludeOn && !$$('dialog[open]').length && !document.querySelector('.c3d-interlude, .c3d-trans, [class*="interlude"][role=dialog]')
    && document.visibilityState === 'visible' && T.trip;
}
/** Offer the game (game.js applies its own once-a-day / not-during-the-trip rules). */
async function invite() {
  if (!importMapHas(PLAY_MODULES.game) || store('jp27-no-invite', null) || !quietNow()) return false;   // jp27-no-invite: opt-out (also used by QA)
  const m = await loadPlay('game'); return !!(m && m.maybeInvite && quietNow() && m.maybeInvite(ctx));
}
// quiet moments: opening the Know-how tab, or ~20 s after boot once idle (retried twice if busy)
bus.on(EV.VIEW_SHOW, d => { if (d.tab === 'info') setTimeout(invite, 1200); });
function inviteLater(n) { setTimeout(() => { const go = () => invite().then(ok => { if (!ok && n > 1 && !quietNow()) inviteLater(n - 1); });
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 3000 }); else go(); }, 20000); }
// agreed changes rebuilt T: re-render the current day, the open tab and the sheet
bus.on(EV.PLAN_CHANGE, () => {
  if (!T.trip) return;
  if (curDay && T.dayById[curDay]) goDay(curDay, { force: true, anim: false, noHash: true, source: 'plan' });
  if (curTab && curTab !== 'journey') bus.emit(EV.VIEW_SHOW, { tab: curTab, prev: curTab });
  const open = sheet.openId && sheet.openId();
  if (open) { if (T.itemById[open]) sheet.open(open); else sheet.close(); }
  paintBadge();
});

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
  maybeWelcome();
  inviteLater(3);
  const go = () => { sync.start(); load3D(); fillHeroArt(); if (!qs.has('welcome') || qs.get('welcome') === '0') bootInterlude(); ['propose', 'duel', 'quiz'].forEach(n => loadPlay(n).then(m => { if (m && m.mount) try { m.mount(ctx); } catch (e) { console.error(n, e); } })); }; if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 400);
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

window.__tabiji = { get day() { return curDay; }, get tab() { return curTab; }, get hero3d() { return hero3d; }, get state() { return marks.S; }, get role() { return marks.role; }, get status() { return sync.status(); }, goDay, openItem: id => sheet.open(id), core, marks, bus, search, sync, roles, ctx };
