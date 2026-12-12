// sync.js — live sync of marks with Firestore trips/<TRIP_ID> (Lane A). Local-first: marks.js works offline.
import { EV } from './contracts.js';
import { $, bus, TRIP_ID, TRIP, LK, store, save, toast, esc, nameOf, titleOfKey } from './core.js';
import { S, KINDS, role, other, applyRemote, clearPending } from './marks.js';

const FB = { cfg: null, fs: null, ref: null, status: 'off', first: true, inflight: {}, updatedAt: store(LK('synced'), null), view: '' };
try { FB.cfg = JSON.parse($('#firebase-config').textContent); } catch (e) {}

export const status = () => FB.status;
/** epoch ms of the last Firestore snapshot (persisted), or null */
export const updatedAt = () => FB.updatedAt;
/**
 * Current sync:status payload. state: 'off' (no sync) | 'wait' (connecting) | 'live' | 'err' | 'offline' (no network);
 * pending = local marks not yet confirmed by the server; updatedAt = last snapshot (epoch ms) or null.
 */
export function snapshot() {
  const state = navigator.onLine === false && FB.status !== 'off' ? 'offline' : FB.status;
  return { state, pending: Object.keys(S.pending).length, updatedAt: FB.updatedAt };
}
let lastSig = '';
/** Emit sync:status whenever state, pending count or updatedAt changed (or always with force). */
function emitStatus(force) {
  const d = snapshot(), sig = d.state + '|' + d.pending + '|' + d.updatedAt;
  if (!force && sig === lastSig) return;
  lastSig = sig; bus.emit(EV.SYNC_STATUS, d);
}
function setSync(s) { FB.status = s; emitStatus(); }

/** Connect (dynamic import of the Firebase SDK). Safe to call once; no-op without a config. */
export async function start() {
  const cfg = FB.cfg; if (!cfg || !cfg.projectId || !cfg.apiKey || FB.ref) return;
  setSync('wait');
  try {
    const V = '10.12.4';
    const [app, fs] = await Promise.all([import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`), import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)]);
    const a = app.getApps().find(x => x.name === 'tabiji') || app.initializeApp(cfg, 'tabiji');
    let db; try { db = fs.initializeFirestore(a, { localCache: fs.memoryLocalCache() }); } catch (e) { db = fs.getFirestore(a); }
    const ref = fs.doc(db, 'trips', TRIP_ID);
    if (ref.id === 'seoul-busan-2026') throw new Error('Refusing the Korea trip document');
    FB.fs = fs; FB.ref = ref;
    setTimeout(() => { if (FB.status === 'wait') setSync('err'); }, 20000);
    fs.onSnapshot(ref, snap => {
      if (!snap.exists()) { if (!FB.creating) { FB.creating = true; fs.setDoc(ref, { app: 'tabiji-japan', hearts: {}, stamps: {}, createdAt: fs.serverTimestamp() }, { merge: true }).then(() => { FB.creating = false; }).catch(() => { FB.creating = false; setSync('err'); }); } return; }
      const d = snap.data() || {}, next = {}; KINDS.forEach(k => { next[k] = d[k] == null ? (k === 'approved' ? null : {}) : d[k]; });
      const prevPresence = S.remote.presence || {};
      const { prev, diff, kinds } = applyRemote(next), wasFirst = FB.first;
      FB.updatedAt = Date.now(); save(LK('synced'), FB.updatedAt);
      if (FB.status !== 'live') setSync('live'); else emitStatus();
      if (wasFirst) { FB.first = false; flush(); beat(); }
      notifyPartner(prev, next, wasFirst);
      diff.forEach(x => bus.emit(EV.MARK_CHANGE, Object.assign({ remote: true }, x)));
      if (kinds.length) bus.emit(EV.DATA_CHANGE, { kinds, remote: true, first: wasFirst });
      ['me', 'her'].forEach(w => { const a = prevPresence[w], b = next.presence[w]; if (JSON.stringify(a || null) !== JSON.stringify(b || null)) bus.emit(EV.PRESENCE, Object.assign({ who: w }, b || {})); });
    }, err => { setSync('err'); console.warn('sync', err && err.code); });
  } catch (e) { setSync('err'); console.warn('sync', e && e.message); }
}

/** Push pending local marks (idempotent; retried on next change / online). */
export function flush() {
  if (!FB.ref || FB.first) return; const fs = FB.fs;
  // in write order (the SDK applies queued writes in the order they are issued)
  Object.keys(S.pending).sort((a, b) => (S.pending[a].t || 0) - (S.pending[b].t || 0)).forEach(pk => { const p = S.pending[pk]; const sig = JSON.stringify(p.v); if (FB.inflight[pk] === sig) return; FB.inflight[pk] = sig;
    const v = p.v == null ? fs.deleteField() : p.v, path = p.path || [p.k, p.key, p.who];
    const nested = () => path.slice().reverse().reduce((acc, seg) => ({ [seg]: acc }), v);
    fs.updateDoc(FB.ref, new fs.FieldPath(...path), v)
      .catch(e => { if (e && e.code === 'not-found') return fs.setDoc(FB.ref, nested(), { merge: true }); throw e; })
      .then(() => { delete FB.inflight[pk]; if (!clearPending(pk, sig)) flush(); emitStatus(); })
      .catch(() => { delete FB.inflight[pk]; setSync('err'); }); });
}

function notifyPartner(prev, next, first) {
  if (!role || !TRIP) return; const o = other(role), nm = esc(nameOf(o)); let h = [], s = [];
  Object.keys(next.hearts || {}).forEach(k => { if (next.hearts[k] && next.hearts[k][o] && !(prev.hearts[k] && prev.hearts[k][o])) h.push(k); });
  Object.keys(next.stamps || {}).forEach(k => { if (next.stamps[k] && next.stamps[k][o] && !(prev.stamps[k] && prev.stamps[k][o])) s.push(k); });
  if (first) { if (h.length + s.length && Object.keys(prev.hearts).length + Object.keys(prev.stamps).length) toast(`Since your last visit ${nm} added ${s.length ? s.length + ' stamp' + (s.length > 1 ? 's' : '') : ''}${s.length && h.length ? ' and ' : ''}${h.length ? h.length + ' heart' + (h.length > 1 ? 's' : '') : ''}.`, o); return; }
  s.slice(0, 2).forEach(k => toast(`${nm} stamped <b>${esc(titleOfKey(k))}</b>`, o));
  h.slice(0, 2).forEach(k => toast(`${nm} ♥ <b>${esc(titleOfKey(k))}</b>`, o));
}

let lastBeat = 0;
/** Presence heartbeat {at, view} for my role (≤ 1/55 s unless forced). */
export function beat(force) {
  if (!FB.ref || FB.first || !role || document.visibilityState !== 'visible') return; if (!force && Date.now() - lastBeat < 55000) return; lastBeat = Date.now();
  FB.fs.updateDoc(FB.ref, new FB.fs.FieldPath('presence', role), { at: Date.now(), view: FB.view || '' }).catch(() => {});
}

bus.on(EV.MARK_CHANGE, d => { if (!d.remote) { flush(); emitStatus(); } });
bus.on(EV.DATA_CHANGE, d => { if (!d.remote) { flush(); emitStatus(); } });
bus.on(EV.ROLE_CHANGE, () => { beat(); flush(); });
bus.on(EV.DAY_CHANGE, d => { FB.view = d.id || ''; beat(true); });
setInterval(() => beat(), 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') beat(true); });
addEventListener('online', () => { emitStatus(); flush(); });
addEventListener('offline', () => emitStatus());
queueMicrotask(() => emitStatus(true));
