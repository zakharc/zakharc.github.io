// marks.js — who am I + hearts / stamps / picks, local-first (Lane A). sync.js mirrors S to Firestore.
import { EV } from './contracts.js';
import { store, save, LK, qs, bus, now, arr, optKey, ITEM, stampable } from './core.js';

/** Top-level fields of the trip doc that marks/roles mirror (contracts.js DOC_FIELDS). `approved` is an object or null. */
export const KINDS = ['hearts', 'stamps', 'picks', 'presence', 'skips', 'names', 'changes', 'rps', 'approved', 'quiz'];
const MAPS = KINDS.filter(k => k !== 'approved');
/**
 * S.remote = last Firestore snapshot of those fields; S.pending = local writes not yet confirmed by the server,
 * keyed by field path joined with '|' → {path:[…], v, t} (legacy hearts/stamps/picks entries also carry k/key/who).
 */
export const S = { remote: store(LK('remote'), {}), pending: store(LK('pending'), {}) };
MAPS.forEach(k => { if (!S.remote[k] || typeof S.remote[k] !== 'object') S.remote[k] = {}; });
if (S.remote.approved === undefined) S.remote.approved = null;
Object.keys(S.pending).forEach(pk => { const p = S.pending[pk]; if (p && !p.path) p.path = [p.k, p.key, p.who]; });
let seq = Date.now();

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

function queue(path, v) {
  const pk = path.join('|');
  // a write to a path supersedes pending writes below it
  Object.keys(S.pending).forEach(k => { if (k.startsWith(pk + '|')) delete S.pending[k]; });
  S.pending[pk] = Object.assign({ path, v, t: ++seq }, path.length === 3 ? { k: path[0], key: path[1], who: path[2] } : {});
  save(LK('pending'), S.pending);
}
/** Write my value (null deletes); persists to pending, emits mark:change (sync.js flushes). */
export function setMine(kind, key, v) {
  if (!role) return false;
  queue([kind, key, role], v);
  bus.emit(EV.MARK_CHANGE, { kind, key, who: role, on: v != null, remote: false });
  return true;
}
/**
 * Merge-write any field path of the trip doc (e.g. ['changes', id, 'status']); null deletes. Requires a role.
 * Emits data:change {kinds, path, remote:false}; sync.js flushes it like hearts.
 */
export function setPath(path, v) {
  if (!role || !Array.isArray(path) || !path.length || !KINDS.includes(path[0])) return false;
  path = path.map(String);
  queue(path, v == null ? null : v);
  if (path.length === 3 && ['hearts', 'stamps', 'picks', 'skips'].includes(path[0])) bus.emit(EV.MARK_CHANGE, { kind: path[0], key: path[1], who: path[2], on: v != null, remote: false });
  else bus.emit(EV.DATA_CHANGE, { kinds: [path[0]], path, remote: false });
  return true;
}
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
/** Effective value of a top-level field: the remote snapshot with pending local writes applied (in write order). */
export function get(kind) {
  let root = { v: clone(S.remote[kind]) };
  Object.values(S.pending).filter(p => p.path[0] === kind).sort((a, b) => (a.t || 0) - (b.t || 0)).forEach(p => {
    let o = root, key = 'v';
    for (let i = 1; i < p.path.length; i++) { if (!o[key] || typeof o[key] !== 'object') o[key] = {}; o = o[key]; key = p.path[i]; }
    if (p.v == null) delete o[key]; else o[key] = clone(p.v);
  });
  return root.v == null ? (kind === 'approved' ? null : {}) : root.v;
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
  const prev = S.remote, diff = [], kinds = [];
  MAPS.forEach(k => { if (!next[k] || typeof next[k] !== 'object') next[k] = {}; });
  if (!next.approved || typeof next.approved !== 'object') next.approved = null;
  ['skips', 'names', 'changes', 'rps', 'approved', 'quiz'].forEach(k => { if (JSON.stringify(prev[k] == null ? null : prev[k]) !== JSON.stringify(next[k])) kinds.push(k); });
  ['hearts', 'stamps', 'picks', 'skips'].forEach(kind => {
    const keys = new Set([...Object.keys(prev[kind] || {}), ...Object.keys(next[kind])]);
    keys.forEach(key => ['me', 'her'].forEach(who => {
      const a = prev[kind] && prev[kind][key] && prev[kind][key][who], b = next[kind][key] && next[kind][key][who];
      if (JSON.stringify(a == null ? null : a) !== JSON.stringify(b == null ? null : b)) diff.push({ kind, key, who, on: b != null && b !== false });
    }));
  });
  S.remote = next; save(LK('remote'), next);
  return { prev, diff, kinds };
}
export function clearPending(pk, sig) {
  const cur = S.pending[pk]; if (cur && JSON.stringify(cur.v) === sig) { delete S.pending[pk]; save(LK('pending'), S.pending); return true; }
  return false;
}

/** Link back to the roameo hub, keeping who I am. */
export const hubUrl = () => '../' + (role ? '?as=' + role : '');
