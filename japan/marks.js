// marks.js — who am I + hearts / stamps / picks, local-first (Lane A). sync.js mirrors S to Firestore.
import { EV } from './contracts.js';
import { store, save, LK, qs, bus, now, arr, optKey, ITEM, stampable } from './core.js';

const KINDS = ['hearts', 'stamps', 'picks', 'presence'];
/** S.remote = last Firestore snapshot {hearts:{key:{me,her}}, stamps:{…}, picks:{itemId:{me,her}}, presence:{me:{at,view}}}; S.pending = local writes not yet confirmed. */
export const S = { remote: store(LK('remote'), { hearts: {}, stamps: {}, picks: {}, presence: {} }), pending: store(LK('pending'), {}) };
KINDS.forEach(k => { if (!S.remote[k] || typeof S.remote[k] !== 'object') S.remote[k] = {}; });

/* ================= identity ================= */
const asQ = qs.get('as');
/** 'me' | 'her' | null — live binding */
export let role = asQ === 'her' || asQ === 'me' ? asQ : (r => r === 'her' || r === 'me' ? r : null)(store('sbtrip-role', null));
if (role && (asQ === 'her' || asQ === 'me')) save('sbtrip-role', role);
export const other = r => r === 'her' ? 'me' : 'her';
/** Set who holds this phone; emits role:change. */
export function setRole(r) {
  r = r === 'me' || r === 'her' ? r : null;
  const prev = role; role = r; if (r) save('sbtrip-role', r);
  bus.emit(EV.ROLE_CHANGE, { role: r, prev });
}

/* ================= values ================= */
export function val(kind, key, who) {
  const p = S.pending[kind + '|' + key + '|' + who]; if (p) return p.v;
  const o = S.remote[kind] && S.remote[kind][key]; return o && o[who] != null ? o[who] : null;
}
export const heart = (key, who) => !!val('hearts', key, who || role);
export const stamp = (key, who) => val('stamps', key, who || role);
export const presence = who => (S.remote.presence && S.remote.presence[who]) || null;
export const countStamps = w => Object.keys(ITEM).filter(k => stampable(ITEM[k].it) && stamp(k, w)).length;

/** Write my value (null deletes); persists to pending, emits mark:change (sync.js flushes). */
export function setMine(kind, key, v) {
  if (!role) return false;
  S.pending[kind + '|' + key + '|' + role] = { k: kind, key, who: role, v };
  save(LK('pending'), S.pending);
  bus.emit(EV.MARK_CHANGE, { kind, key, who: role, on: v != null, remote: false });
  return true;
}
/** Toggle my heart (true/null) or stamp (timestamp/null). Returns the new on-state, or null without a role. */
export function toggle(kind, key) {
  if (!role) return null;
  const on = kind === 'stamps' ? !stamp(key, role) : !heart(key, role);
  setMine(kind, key, on ? (kind === 'stamps' ? now() : true) : null);
  return on;
}

/* ================= picks & decisions ================= */
/** My explicit choice for an item with options (optKey "<itemId>~<optId>", or null to clear). */
export function pick(itemId, key) { return setMine('picks', itemId, key || null); }
export const pickOf = (itemId, who) => val('picks', itemId, who || role);
const optsOf = itemId => { const r = ITEM[itemId]; return r ? arr(r.it.options).filter(o => o && o.title).map(o => optKey(r.it, o)) : []; };
/**
 * open: nobody has picked or hearted an option · deciding: one pick, two different picks, or hearts without a match ·
 * agreed: both picked the same option (or, with no picks yet, both hearted the same option).
 * @returns {import('./contracts.js').Decision}
 */
export function decision(itemId) {
  const me = pickOf(itemId, 'me'), her = pickOf(itemId, 'her');
  if (me && her && me === her) return { status: 'agreed', optKey: me, me, her };
  if (me || her) return { status: 'deciding', optKey: null, me, her };
  const both = optsOf(itemId).find(k => heart(k, 'me') && heart(k, 'her'));
  if (both) return { status: 'agreed', optKey: both, me, her };
  return { status: optsOf(itemId).some(k => heart(k, 'me') || heart(k, 'her')) ? 'deciding' : 'open', optKey: null, me, her };
}
/** Items with options that are not agreed yet, sorted by day then time: [{itemId, dayId, ...Decision}] */
export function openDecisions() {
  return Object.keys(ITEM).filter(id => optsOf(id).length)
    .sort((a, b) => (ITEM[a].day._i - ITEM[b].day._i) || (ITEM[a].k - ITEM[b].k))
    .map(id => Object.assign({ itemId: id, dayId: ITEM[id].day.id }, decision(id))).filter(d => d.status !== 'agreed');
}

/* ================= remote merge (used by sync.js) ================= */
/** Replace the remote snapshot; returns [{kind,key,who,on}] of values that changed. */
export function applyRemote(next) {
  const prev = S.remote, diff = [];
  KINDS.forEach(k => { if (!next[k] || typeof next[k] !== 'object') next[k] = {}; });
  ['hearts', 'stamps', 'picks'].forEach(kind => {
    const keys = new Set([...Object.keys(prev[kind] || {}), ...Object.keys(next[kind])]);
    keys.forEach(key => ['me', 'her'].forEach(who => {
      const a = prev[kind] && prev[kind][key] && prev[kind][key][who], b = next[kind][key] && next[kind][key][who];
      if (JSON.stringify(a == null ? null : a) !== JSON.stringify(b == null ? null : b)) diff.push({ kind, key, who, on: b != null && b !== false });
    }));
  });
  S.remote = next; save(LK('remote'), next);
  return { prev, diff };
}
export function clearPending(pk, sig) {
  const cur = S.pending[pk]; if (cur && JSON.stringify(cur.v) === sig) { delete S.pending[pk]; save(LK('pending'), S.pending); return true; }
  return false;
}

/** Link back to the roameo hub, keeping who I am. */
export const hubUrl = () => '../' + (role ? '?as=' + role : '');
