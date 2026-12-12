// core.js — utilities, time, vocabulary, trip index, board, event bus (Lane A)
import { EV } from './contracts.js';

/* ================= utilities ================= */
export const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const arr = v => Array.isArray(v) ? v.filter(x => x != null && x !== '') : (v == null || v === '' ? [] : [v]);
export const str = v => v == null ? '' : (typeof v === 'object' ? Object.values(v).filter(x => x != null && typeof x !== 'object').join(' · ') : String(v));
export const has = v => { const t = str(v).trim(); return t.length > 1 && !/^[—–\-·.\s]+$/.test(t); };
export const num = v => typeof v === 'number' && isFinite(v);
export const enc = encodeURIComponent;
export const qs = new URLSearchParams(location.search);
export const RM = matchMedia('(prefers-reduced-motion: reduce)');
export const store = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
export const ic = (n, cls) => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
export const openDlg = d => { if (d.open) return; if (d.showModal) d.showModal(); else d.setAttribute('open', ''); document.documentElement.classList.add('lock'); };
export const closeDlg = d => { if (d.close) d.close(); else d.removeAttribute('open'); };

/* ================= event bus ================= */
const H = new Map();
export const bus = {
  /** @param {string} evt event name from EV, or '*' for every event (fn receives (detail, type)) */
  on(evt, fn) { if (!H.has(evt)) H.set(evt, new Set()); H.get(evt).add(fn); return () => bus.off(evt, fn); },
  off(evt, fn) { const s = H.get(evt); if (s) s.delete(fn); },
  emit(evt, detail) {
    detail = detail || {};
    for (const k of [evt, '*']) { const s = H.get(k); if (!s) continue;
      for (const fn of [...s]) { try { fn(detail, evt); } catch (e) { console.error('bus', evt, e); } } }
  },
};

/* ================= identity / trip doc ================= */
export const TRIP_ID = /^[\w-]{1,60}$/.test(qs.get('trip') || '') ? qs.get('trip') : 'japan-2027';
if (TRIP_ID === 'seoul-busan-2026') throw new Error('tabiji must never use the Korea trip document');
export const SCRATCH = TRIP_ID !== 'japan-2027';
export const LK = k => 'jp27-' + k + (SCRATCH ? '@' + TRIP_ID : '');

/* ================= time ================= */
export function parseISO(s, defOff) {
  if (!s) return NaN;
  const m = String(s).trim().match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)?$/);
  if (!m) return Date.parse(s);
  const off = m[7] || defOff || '+09:00'; let om = 0;
  if (off !== 'Z') { const sg = off[0] === '-' ? -1 : 1; om = sg * (+off.slice(1, 3) * 60 + +off.slice(-2)); }
  return Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - om * 60000;
}
export const NOW_OFF = (() => { const n = qs.get('now'); if (!n) return 0; const t = parseISO(n); return isFinite(t) ? t - Date.now() : 0; })();
/** Current time in epoch ms; respects ?now=ISO (shifted clock that keeps ticking). */
export const now = () => Date.now() + NOW_OFF;
const FC = {};
export const fmt = (ms, tz, o) => { const k = tz + JSON.stringify(o); return (FC[k] || (FC[k] = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: tz }, o)))).format(ms); };
export const hm = (ms, tz) => fmt(ms, tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const ymd = (ms, tz) => { const p = fmt(ms, tz, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/'); return p[2] + '-' + p[1] + '-' + p[0]; };
export const JST = 'Asia/Tokyo', CET = 'Europe/Berlin';
export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dp = s => { const [y, m, d] = String(s || '').slice(0, 10).split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return { y, m, d, wd }; };
export const dEn = s => { const p = dp(s); return isNaN(p.wd) ? '' : `${WD[p.wd]} ${p.d} ${MON[p.m - 1]}`; };
export const dDM = s => { const p = dp(s); return isNaN(p.wd) ? '' : `${p.d} ${MON[p.m - 1]}`; };
export const dW = s => { const p = dp(s); return isNaN(p.wd) ? '' : WD[p.wd]; };
export const isoDate = iso => ymd(parseISO(iso), JST);
export const dur = ms => { ms = Math.max(0, ms); const m = Math.round(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24); if (d >= 2) return `${d} days`; if (h >= 1) return `${h} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim(); return `${m} min`; };
/** "HH:MM" of an epoch ms in a time zone (default Japan). */
export const fmtTime = (ms, tz) => hm(ms, tz || JST);
/** "Thu 29 Apr" from "YYYY-MM-DD…" or epoch ms (date taken in tz, default Japan). */
export const fmtDate = (v, tz) => dEn(typeof v === 'number' ? ymd(v, tz || JST) : v);

/* ================= vocab ================= */
export const KIND = { flight: { en: 'Flight', ic: 'plane' }, transit: { en: 'Transit', ic: 'train' }, stay: { en: 'Stay', ic: 'stay' }, sight: { en: 'Sight', ic: 'torii' }, food: { en: 'Food', ic: 'bowl' }, cafe: { en: 'Café', ic: 'cup' }, shop: { en: 'Shop', ic: 'bag' }, nature: { en: 'Nature', ic: 'leaf' }, night: { en: 'Night', ic: 'lantern' }, experience: { en: 'Experience', ic: 'fan' } };
export const kindOf = it => KIND[it && it.kind] || KIND.sight;
export const MODE = { shinkansen: { en: 'Shinkansen', ic: 'shinkansen' }, train: { en: 'Train', ic: 'train' }, metro: { en: 'Metro', ic: 'metro' }, walk: { en: 'On foot', ic: 'walk' }, taxi: { en: 'Taxi', ic: 'taxi' }, bus: { en: 'Bus', ic: 'bus' }, flight: { en: 'Flight', ic: 'plane' }, ferry: { en: 'Ferry', ic: 'ferry' } };
export const CITY = { Munich: { v: '--c-munich', tz: CET, off: '+02:00' }, Tokyo: { v: '--c-tokyo' }, Osaka: { v: '--c-osaka' }, Kyoto: { v: '--c-kyoto' } };
export const cityOf = name => CITY[name] || { v: '--c-tokyo' };
export const tzOf = day => cityOf(day && day.city).tz || JST;
export const offOf = day => cityOf(day && day.city).off || '+09:00';
const JP_AIRPORT = /^(HND|NRT|KIX|ITM|UKB|NGO|CTS|FUK|OKA)$/;
/** Time zone + default UTC offset of an airport (Japan vs. Munich/CEST during the trip). */
export const airportTz = code => JP_AIRPORT.test(code || '') ? JST : CET;
export const airportOff = code => JP_AIRPORT.test(code || '') ? '+09:00' : '+02:00';
/** Absolute departure / arrival of a trip.json flight; times without an offset use the airport's zone. */
export const flightTimes = f => ({
  dep: f && f.from ? parseISO(f.from.time, airportOff(f.from.code)) : NaN,
  arr: f && f.to ? parseISO(f.to.time, airportOff(f.to.code)) : NaN,
});
export const NM = { me: 'Mykola', her: 'Киця' };
let NAMES = {};
/** Name overrides synced in the trip doc (`names`), set by roles.js. */
export const setNames = n => { NAMES = n && typeof n === 'object' ? n : {}; };
export const nameOf = w => (NAMES[w] && String(NAMES[w]).trim()) || (TRIP && TRIP.travellers && TRIP.travellers[w]) || NM[w] || '';
export const initial = w => (String(nameOf(w) || '?').trim().charAt(0) || '?').toUpperCase();
export const CJK = /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;
export const cleanHol = h => String(h || '').replace(/\s*[（(][^)）]*[)）]/g, m => CJK.test(m) ? '' : m).replace(/\s{2,}/g, ' ').trim();

const CITY_META = {
  Tokyo: { code: 'TK', name: 'Tokyo', colorVar: '--c-tokyo', scene: 'tokyo' },
  Osaka: { code: 'OS', name: 'Osaka', colorVar: '--c-osaka', scene: 'osaka' },
  Kyoto: { code: 'KY', name: 'Kyoto', colorVar: '--c-kyoto', scene: 'kyoto' },
  Munich: { code: 'MU', name: 'Munich', colorVar: '--c-munich', scene: 'flight-out' },
  Himeji: { code: 'HM', name: 'Himeji & Kobe', colorVar: '--c-osaka', scene: 'himeji-kobe' },
  Nara: { code: 'NR', name: 'Nara', colorVar: '--c-osaka', scene: 'nara' },
};
/** @returns {import('./contracts.js').CityMeta} */
export const cityMeta = city => CITY_META[city] || { code: String(city || 'JP').slice(0, 2).toUpperCase(), name: city || 'Japan', colorVar: '--c-tokyo', scene: 'tokyo' };
const isFlightDay = d => !!d && arr(d.items).some(it => it && it.kind === 'flight');
/** Day-trip base for station codes: explicit day.base, else where most of the day's stops are (Himeji/Kobe, Nara). */
const dayTripOf = d => {
  if (!d) return null; if (d.base) return d.base;
  const stops = arr(d.items).filter(it => it && it.kind !== 'transit'), n = re => stops.filter(it => re.test((it.area || '') + ' ' + (it.title || ''))).length;
  if (!stops.length) return null;
  return n(/himeji|kobe/i) * 2 >= stops.length ? 'Himeji' : n(/\bnara\b/i) * 2 >= stops.length ? 'Nara' : null;
};
/** Station badge of a day, e.g. "TK01", "OS05", "HM06", "MU00". */
export function stationNo(day) {
  if (typeof day === 'string') day = DAY[day];
  if (!day) return '';
  if (day.code || day.station) return String(day.code || day.station);
  const i = day._i != null ? day._i : DAYS.indexOf(day);
  const code = isFlightDay(day) && (i === 0 || i === DAYS.length - 1) ? 'MU' : cityMeta(dayTripOf(day) || day.city).code;
  return code + String(Math.max(0, i)).padStart(2, '0');
}
/** Scene id (contracts SCENES) for a day. */
export function sceneOf(day) {
  if (typeof day === 'string') day = DAY[day];
  if (!day) return 'tokyo';
  if (day.scene) return day.scene;
  const i = day._i != null ? day._i : DAYS.indexOf(day);
  if (isFlightDay(day) && i === 0) return 'flight-out';
  if (isFlightDay(day) && i === DAYS.length - 1) return 'flight-home';
  const b = dayTripOf(day); if (b) return cityMeta(b).scene;
  if (day.city === 'Tokyo' && /\bbay\b/i.test(day.title || '')) return 'tokyo-bay';
  return cityMeta(day.city).scene;
}

/* ================= data ================= */
export let TRIP = null, DAYS = [], DAY = {}, ITEM = {}, STAY = {}, FLAT = [];
/**
 * T and the live bindings above always hold the EFFECTIVE plan: the base trip.json plus agreed changes (roles.js
 * registers the overlay with setOverlay). Views can therefore keep reading T / DAYS / ITEM unchanged.
 * base() returns the unmodified base plan index.
 * @type {import('./contracts.js').Trip}
 */
export const T = { trip: null, days: DAYS, dayById: DAY, itemById: ITEM, stayById: STAY, flat: FLAT };
let BASE = null, OVERLAY = null;
const flightOf = (t, it) => it && it.kind === 'flight' && t ? arr(t.flights).find(f => f && f.no && (it.flight === f.no || it.flight === f.id || String(it.title || '').includes(f.no))) : null;
/** Pure: index a trip object → {trip, days, dayById, itemById, stayById, flat} (days/items keep their identity). */
export function buildIndex(t) {
  const days = arr(t.days), dayById = {}, itemById = {}, stayById = {}, flat = [];
  arr(t.stays).forEach(s => { if (s && s.id) stayById[s.id] = s; });
  days.forEach((d, i) => { d.items = arr(d.items).filter(x => x && typeof x === 'object'); d._i = i; dayById[d.id] = d;
    d.items.forEach((it, k) => { if (!it.id) it.id = d.id + '-' + k; itemById[it.id] = { it, day: d, k };
      const fl = flightOf(t, it), ft = fl && flightTimes(fl);
      if (ft && isFinite(ft.dep) && isFinite(ft.arr)) { flat.push({ it, day: d, st: ft.dep, en: ft.arr }); return; }
      const st = parseISO(d.date + 'T' + (/^\d\d:\d\d$/.test(it.t || '') ? it.t : '12:00'), offOf(d));
      let en = /^\d\d:\d\d$/.test(it.end || '') ? parseISO(d.date + 'T' + it.end, offOf(d)) : NaN; if (isFinite(en) && en < st) en += 864e5;
      flat.push({ it, day: d, st, en: isFinite(en) ? en : st + (it.kind === 'transit' ? 36e5 : 5.4e6) }); }); });
  flat.sort((a, b) => a.st - b.st);
  return { trip: t, days, dayById, itemById, stayById, flat };
}
function publish(x) {
  TRIP = x.trip; DAYS = x.days; DAY = x.dayById; ITEM = x.itemById; STAY = x.stayById; FLAT = x.flat;
  Object.assign(T, x);
}
/** Index the base trip.json (once per load) and publish the effective plan. */
export function index(t) {
  BASE = buildIndex(t);
  return refreshPlan();
}
/** The base plan index (trip.json as loaded, no agreed changes). */
export const base = () => BASE;
/** Register fn(baseTrip) → effective trip object (or null for "no changes"); used by roles.js. */
export function setOverlay(fn) { OVERLAY = fn; if (BASE) refreshPlan(); }
/** Recompute the effective plan from BASE + overlay and publish it into T / live bindings. */
export function refreshPlan() {
  if (!BASE) return T;
  let eff = null;
  try { eff = OVERLAY ? OVERLAY(BASE.trip) : null; } catch (e) { console.error('plan overlay', e); }
  publish(eff ? buildIndex(eff) : BASE);
  return T;
}
export const stampable = it => it && it.kind !== 'transit';
export const optKey = (it, o) => it.id + '~' + (o.id || o.title);
export function titleOfKey(key) { const [iid, oid] = key.split('~'); const r = ITEM[iid]; if (!r) return 'a stop'; if (oid) { const o = arr(r.it.options).find(o => (o.id || o.title) === oid); return o ? o.title : r.it.title; } return r.it.title; }
export const mapsQ = (it, day) => num(it.lat) && num(it.lng) ? `${it.lat},${it.lng}` : [it.title, it.area, day && day.city !== 'Munich' ? day.city : '', day && day.city === 'Munich' ? 'Germany' : 'Japan'].filter(Boolean).join(', ');
export const mapsUrl = q => 'https://www.google.com/maps/search/?api=1&query=' + enc(q);
const TRAVELMODE = { walk: 'walking', walking: 'walking', taxi: 'driving', car: 'driving', driving: 'driving' };
/** Google Maps directions; mode = transit mode from trip.json (walk→walking, taxi→driving, else transit). */
export const dirUrl = (a, b, mode) => 'https://www.google.com/maps/dir/?api=1&origin=' + enc(a) + '&destination=' + enc(b) + '&travelmode=' + (TRAVELMODE[mode] || 'transit');

/* ================= trip clock ================= */
export const DEP = () => { const f = arr(TRIP.flights)[0]; const t = flightTimes(f).dep; return isFinite(t) ? t : parseISO(TRIP.start + 'T00:00', '+02:00'); };
export const ARR = () => { const f = arr(TRIP.flights)[0]; const t = flightTimes(f).arr; return isFinite(t) ? t : DEP() + 13 * 36e5; };
export const HOME = () => { const fl = arr(TRIP.flights), f = fl[fl.length - 1]; const t = flightTimes(f).arr; return isFinite(t) ? t : parseISO(TRIP.end + 'T23:59'); };

/* ================= opening hours ================= */
/** Japanese national holidays during the trip window (2027 Golden Week). */
export const HOLIDAYS = new Set(['2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05']);
export const isHoliday = ms => HOLIDAYS.has(typeof ms === 'number' ? ymd(ms, JST) : String(ms).slice(0, 10));
const toMin = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const pad2 = n => String(n).padStart(2, '0');
const minStr = m => pad2(Math.floor(m / 60) % 24) + ':' + pad2(m % 60);
const CLOSING_MIN = 45;
/**
 * Opening state of an item/option at a time (JST), from `open` (added to trip.json by tools/jp_enrich.py):
 * {d:[["09:00","17:00"]], last?, closedDays?:[0-6], closedHolidays?, byDay?:{"0":[[…]]}, hol?:[[…]], holidayNote?}.
 * 'closing' = within 45 min of the last entry (or of closing time without one). `until` = when it closes (open/closing)
 * or next opens today (closed). Without `open` → 'unknown'.
 * @returns {import('./contracts.js').OpenState}
 */
export function isOpenAt(item, ms) {
  const o = item && item.open; ms = ms == null ? now() : ms;
  if (!o || !Array.isArray(o.d)) return { state: 'unknown', until: null, label: '' };
  const j = new Date(ms + 9 * 36e5), wd = j.getUTCDay(), mins = j.getUTCHours() * 60 + j.getUTCMinutes();
  const mid = ms - (mins * 6e4 + j.getUTCSeconds() * 1e3 + j.getUTCMilliseconds()), at = m => mid + m * 6e4;
  const hol = isHoliday(ms), note = hol && o.holidayNote ? ' · ' + o.holidayNote : '';
  const ranges = (w, h) => ((h && o.hol) || (o.byDay && o.byDay[w]) || o.d).map(([a, b]) => [toMin(a), toMin(b)]);
  const closedOn = (w, h) => h ? !!o.closedHolidays : arr(o.closedDays).includes(w);
  // Golden Week: a weekly closing day that falls on a holiday is often lifted — don't claim either way
  if (hol && !o.closedHolidays && !o.hol && arr(o.closedDays).includes(wd))
    return { state: 'unknown', until: null, label: `Usually closed ${WD[wd]} — holiday, check${note}` };
  if (closedOn(wd, hol)) return { state: 'closed', until: null, label: (hol ? 'Closed on holidays' : `Closed on ${WD[wd]}days`) + note };
  // spans: today's ranges (overnight ones run past midnight) + yesterday's overnight tail
  const spans = ranges(wd, hol).map(([a, b]) => [a, b <= a ? b + 1440 : b]);
  const yms = ms - 864e5, ywd = (wd + 6) % 7, yhol = isHoliday(yms);
  if (!closedOn(ywd, yhol)) ranges(ywd, yhol).forEach(([a, b]) => { if (b < a) spans.push([a - 1440, b]); });
  spans.sort((x, y) => x[0] - y[0]);
  const lastM = o.last ? toMin(o.last) : null, final = spans.length ? spans[spans.length - 1] : null;
  for (const s of spans) {
    const [a, b] = s; if (mins < a || mins >= b) continue;
    if (a <= 0 && b >= 1440 && spans.length === 1) return { state: 'open', until: null, label: 'Open 24 h' + note };
    const last = s === final && lastM != null ? (lastM < a ? lastM + 1440 : lastM) : null, entry = last != null ? last : b;
    if (last != null && mins >= last) return { state: 'closed', until: at(b), label: `Last entry ${o.last} has passed${note}` };
    if (entry - mins <= CLOSING_MIN) return { state: 'closing', until: at(entry), label: (last != null ? `Last entry ${o.last}` : `Closes ${minStr(b)}`) + note };
    return { state: 'open', until: at(entry), label: `Open until ${minStr(b)}${last != null ? ` · last entry ${o.last}` : ''}${note}` };
  }
  const nxt = spans.find(([a]) => a > mins);
  return nxt ? { state: 'closed', until: at(nxt[0]), label: `Opens ${minStr(nxt[0])}${note}` } : { state: 'closed', until: null, label: 'Closed for the day' + note };
}

/* ================= departure board ================= */
/** Minutes from a transit duration text ("≈25–30 min", "1 h 10 min"); ranges take the upper bound. */
export function legMinutes(t) {
  const s = String(t || ''), h = s.match(/(\d+(?:\.\d+)?)\s*h/), m = s.match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*min/);
  const v = (h ? parseFloat(h[1]) * 60 : 0) + (m ? +(m[2] || m[1]) : 0);
  return h || m ? Math.round(v) : null;
}
export const LEAVE_BUFFER_MIN = 5;
/** When to leave for the next stop after `ms`: stop start − leg duration − 5 min (or a timed leg's own start − 5 min). */
export function leaveByFor(stop) {
  if (!stop) return null;
  const r = ITEM[stop.it.id]; if (!r) return null;
  const legIt = r.k > 0 && r.day.items[r.k - 1] && r.day.items[r.k - 1].kind === 'transit' ? r.day.items[r.k - 1] : null;
  const legE = legIt && FLAT.find(x => x.it === legIt), dur = legIt && legMinutes(legIt.transit && legIt.transit.duration);
  let t = stop.st - (dur || 0) * 6e4;
  if (legE && legIt.t && legE.st < t) t = legE.st;
  return t - LEAVE_BUFFER_MIN * 6e4;
}
/** Departure-board snapshot: phase, the day, stop in progress, next entry, leaveBy for the next stop, in-air progress (0–1). */
export function getBoard(ms, dayId) {
  ms = ms == null ? now() : ms;
  if (!TRIP) return { phase: 'before', day: null, now: null, next: null, leaveBy: null, inAir: null };
  const dep = DEP(), home = HOME();
  const fl = arr(TRIP.flights).map(f => Object.assign({ flight: f }, flightTimes(f))).find(x => x.dep <= ms && x.arr > ms);
  const inAir = fl ? { flight: fl.flight, dep: fl.dep, arr: fl.arr, p: Math.min(1, Math.max(0, (ms - fl.dep) / (fl.arr - fl.dep))) } : null;
  const phase = ms < dep ? 'before' : inAir ? 'inair' : ms < home ? 'trip' : 'after';
  let day = dayId && DAY[dayId];
  if (!day) { const today = ymd(ms, JST); day = DAYS.find(d => d.date === today) || (phase === 'before' ? DAYS[0] : phase === 'after' ? DAYS[DAYS.length - 1] : null) || null; }
  const list = dayId ? FLAT.filter(x => x.day === day) : FLAT;
  const cur = list.filter(x => x.st <= ms && x.en > ms).pop() || null, nxt = list.find(x => x.st > ms) || null;
  const stop = list.find(x => x.st > ms && x.it.kind !== 'transit') || null;
  const leaveBy = phase === 'trip' || (phase === 'before' && dayId) ? leaveByFor(stop) : null;
  return { phase, day, now: cur, next: nxt, leaveBy, inAir };
}

/* ================= toasts ================= */
export function toast(html, who) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = (who ? `<span class="pseal ${who}" aria-hidden="true">${esc(initial(who))}</span>` : '') + `<span>${html}</span>`;
  $('#toasts').appendChild(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3800);
}

export { EV };
