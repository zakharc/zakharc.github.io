// roles.js — "Play it together" data + logic (Lane A): review (hearts/skips), proposals + the effective plan,
// rock-paper-scissors duels, plan approval, quiz answers, moments and name overrides. All state lives in the trip
// doc (merge-written per leaf through marks.setPath / sync.js); no DOM here.
import { EV, CHANGE_KINDS, HANDS } from './contracts.js';
import { T, base, bus, arr, store, save, LK, setOverlay, refreshPlan, setNames } from './core.js';
import { role, other, get, setPath, setMine, heart, val, pickOf } from './marks.js';

const ROLES = ['me', 'her'];
const newId = () => 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const minStr = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

/* ================= effective plan ================= */
/** The effective plan (base + agreed changes) — the same object as core's T. */
export const plan = () => T;
/** The base plan index (trip.json as loaded). */
export const basePlan = () => base();

const agreedList = () => Object.values(get('changes')).filter(c => c && c.status === 'agreed' && CHANGE_KINDS.includes(c.kind))
  .sort((a, b) => ((a.resolvedAt || a.at || 0) - (b.resolvedAt || b.at || 0)) || String(a.id).localeCompare(String(b.id)));
/** Number of agreed changes (approval version). */
export const agreedCount = () => agreedList().length;

/** Pure overlay: base trip → effective trip (or null when nothing is agreed). Exported for tests. */
export function applyChanges(t, list) {
  list = list || agreedList();
  if (!t || !list.length) return null;
  const days = arr(t.days).map(d => Object.assign({}, d, { items: arr(d.items).slice(), _removed: [] }));
  const owned = new Set(), dirty = new Set();
  const find = id => { for (const d of days) { const k = d.items.findIndex(it => it && it.id === id); if (k >= 0) return { d, k }; } return null; };
  const own = loc => { let it = loc.d.items[loc.k]; if (!owned.has(it)) { it = Object.assign({}, it); loc.d.items[loc.k] = it; owned.add(it); } return it; };
  for (const c of list) {
    const p = c.payload || {};
    if (c.kind === 'add') {
      const loc = p.afterItemId ? find(p.afterItemId) : null;
      const d = (loc && loc.d) || days.find(x => x.id === c.dayId);
      if (!d) continue;
      const it = { id: 'x-' + c.id, t: HM.test(p.time || '') ? p.time : '', kind: p.kind || 'sight', title: String(p.title || 'New stop'),
        area: String(p.place || ''), about: String(p.note || ''), _added: c.id, _by: c.by };
      if (!it.t) delete it.t;
      const at = loc ? loc.k + 1 : (p.afterItemId === '' || p.afterItemId === 'start' ? 0 : d.items.length);
      d.items.splice(at, 0, it); owned.add(it);
      // "replace": the new stop takes the old one's place (and its time unless a time was given)
      if (p.replaces) { const k = d.items.findIndex(x => x && x.id === p.replaces);
        if (k >= 0) { const old = d.items[k]; if (!it.t && old.t) { it.t = old.t; if (old.end) it.end = old.end; } d._removed.push(old); d.items.splice(k, 1); it._replaces = p.replaces; } }
      if (it.t) dirty.add(d);
      continue;
    }
    const loc = find(c.itemId); if (!loc) continue;
    if (c.kind === 'remove') { loc.d._removed.push(loc.d.items[loc.k]); loc.d.items.splice(loc.k, 1); continue; }
    const it = own(loc);
    if (c.kind === 'swap' && p.optKey) it._pick = p.optKey;
    else if (c.kind === 'note' && p.text) it._notes = arr(it._notes).concat({ by: c.by, at: c.at, text: String(p.text) });
    else if (c.kind === 'time' && HM.test(p.time || '')) {
      const old = HM.test(it.t || '') ? toMin(it.t) : null;
      if (HM.test(p.end || '')) it.end = p.end;
      else if (old != null && HM.test(it.end || '')) it.end = minStr(toMin(it.end) + toMin(p.time) - old);
      it.t = p.time; dirty.add(loc.d);
    }
  }
  // re-sort days whose times changed; untimed stops keep their place after the previous stop
  dirty.forEach(d => {
    let last = '';
    const keyed = d.items.map((it, i) => { if (HM.test(it.t || '')) last = it.t; return { it, i, key: last }; });
    keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.i - b.i));
    d.items = keyed.map(x => x.it);
  });
  return Object.assign({}, t, { days });
}
let planSig = '';
const sigOf = () => JSON.stringify(agreedList().map(c => [c.id, c.kind, c.itemId, c.dayId, c.payload]));
function replan(changeId) {
  const sig = sigOf(); if (sig === planSig) return false;
  planSig = sig; refreshPlan();
  bus.emit(EV.PLAN_CHANGE, { changeId: changeId || null });
  return true;
}
setOverlay(t => applyChanges(t));
planSig = sigOf();

/* ================= review (hearts / skips) ================= */
/** Stops that take part in the review run (not transit, flights or hotel logistics). */
export const reviewable = it => !!it && !['transit', 'flight', 'stay'].includes(it.kind);
/** @returns {'heart'|'skip'|null} */
export function review(key, who) {
  who = who || role; if (!who) return null;
  if (heart(key, who)) return 'heart';
  if (val('skips', key, who)) return 'skip';
  return null;
}
/** Set my review of a stop (heart and skip are exclusive; null clears both). */
export function setReview(key, state) {
  if (!role || !['heart', 'skip', null, undefined].includes(state)) return false;
  state = state || null;
  if (state === 'heart') { setMine('hearts', key, true); if (val('skips', key, role)) setMine('skips', key, null); }
  else if (state === 'skip') { setMine('skips', key, Date.now()); if (heart(key, role)) setMine('hearts', key, null); }
  else { if (heart(key, role)) setMine('hearts', key, null); if (val('skips', key, role)) setMine('skips', key, null); }
  bus.emit(EV.REVIEW_CHANGE, { key, who: role, state, remote: false });
  return true;
}
const reviewStops = () => T.days.flatMap(d => d.items.filter(reviewable).map(it => ({ key: it.id, itemId: it.id, dayId: d.id })));
/** Stops `who` hasn't hearted or skipped yet, in trip order. */
export const reviewQueue = (who = 'her') => reviewStops().filter(x => !review(x.key, who));
export function reviewProgress(who = 'her') { const all = reviewStops(); return { done: all.filter(x => review(x.key, who)).length, total: all.length }; }

/* ================= proposals ================= */
const changes = () => get('changes');
/** Propose a change; returns its id (or null without a role / bad kind). */
export function propose(c) {
  if (!role || !c || !CHANGE_KINDS.includes(c.kind)) return null;
  const r = c.itemId && T.itemById[c.itemId];
  const id = newId();
  const ch = { id, by: role, at: Date.now(), kind: c.kind, itemId: c.itemId || '', dayId: c.dayId || (r && r.day.id) || '',
    payload: c.payload || {}, status: 'open', resolvedBy: null, resolvedAt: null, replies: [] };
  setPath(['changes', id], ch);   // → data:change → change:update (onData)
  return id;
}
/** Agree or decline (the proposer declining = withdraw). Agreed swaps also set both picks. */
export function resolve(id, status) {
  const ch = changes()[id];
  if (!role || !ch || !['agreed', 'declined'].includes(status) || ch.status === status) return false;
  batch(() => {
    setPath(['changes', id, 'status'], status);
    setPath(['changes', id, 'resolvedBy'], role);
    setPath(['changes', id, 'resolvedAt'], Date.now());
    if (status === 'agreed' && ch.kind === 'swap' && ch.payload && ch.payload.optKey) ROLES.forEach(w => setPath(['picks', ch.itemId, w], ch.payload.optKey));
  }, ['changes'], id);
  return true;
}
export function reply(id, text) {
  const ch = changes()[id]; text = String(text || '').trim().slice(0, 500);
  if (!role || !ch || !text) return false;
  setPath(['changes', id, 'replies'], arr(ch.replies).concat({ by: role, at: Date.now(), text }));
  return true;
}
const byAt = (a, b) => (a.at || 0) - (b.at || 0);
/** Open proposals, oldest first. */
export const openChanges = () => Object.values(changes()).filter(c => c && c.status === 'open').sort(byAt);
/** All proposals touching a stop (incl. the one that added it), newest first. */
export const changesFor = itemId => Object.values(changes()).filter(c => c && (c.itemId === itemId || 'x-' + c.id === itemId)).sort((a, b) => byAt(b, a));
/** Every proposal, oldest first. */
export const allChanges = () => Object.values(changes()).filter(Boolean).sort(byAt);
/** One proposal by id (effective, incl. my pending edits). */
export const change = id => changes()[id] || null;

/* ================= rock-paper-scissors ================= */
const beats = (a, b) => (a === 'rock' && b === 'scissors') || (a === 'paper' && b === 'rock') || (a === 'scissors' && b === 'paper');
/** Winner of a round: 'me'|'her'|null (null = not both thrown, or a tie). */
export function rpsWinner(g) { const m = g && g.me && g.me.c, h = g && g.her && g.her.c; if (!m || !h || m === h) return null; return beats(m, h) ? 'me' : 'her'; }
const rpsOf = itemId => get('rps')[itemId] || null;
/** @returns {import('./contracts.js').Duel} */
export function duel(itemId) {
  const g = rpsOf(itemId) || {}, r = role || 'me', o = other(r);
  const mine = (g[r] && g[r].c) || null, th = (g[o] && g[o].c) || null, winner = g.winner || rpsWinner(g);
  const state = winner ? 'won' : mine && th ? 'tie' : mine ? 'waiting' : th ? 'their-turn' : 'idle';
  return { round: g.round || 1, state, mine, theirs: mine && th ? th : null, theirThrown: !!th, winner, picks: { me: pickOf(itemId, 'me'), her: pickOf(itemId, 'her') } };
}
/** Items whose two picks differ and no duel winner yet (candidates for "Settle it"). */
export const conflicts = () => Object.keys(T.itemById).filter(id => { const a = pickOf(id, 'me'), b = pickOf(id, 'her'); return a && b && a !== b && !(rpsOf(id) || {}).winner; });
function settle(itemId) {
  const g = rpsOf(itemId); if (!role || !g || g.winner) return false;
  const w = rpsWinner(g); if (!w) return false;
  setPath(['rps', itemId, 'winner'], w);
  const wp = pickOf(itemId, w);
  if (wp) ROLES.forEach(x => setPath(['picks', itemId, x], wp));
  return true;
}
/** Throw a hand for the current round (secret until both threw). Resolves the duel when it decides. */
export function throwHand(itemId, c) {
  if (!role || !HANDS.includes(c)) return false;
  const g = rpsOf(itemId) || {};
  if (g.winner || (g[role] && g[role].c)) return false;
  batch(() => {
    if (!g.round) setPath(['rps', itemId, 'round'], 1);
    setPath(['rps', itemId, role], { c, at: Date.now() });
    settle(itemId);
  }, ['rps']);
  return true;
}
/** After a tie (or to restart an undecided duel): next round, both hands cleared. */
export function rematch(itemId) {
  const g = rpsOf(itemId);
  if (!role || (g && g.winner)) return false;
  setPath(['rps', itemId], { round: ((g && g.round) || 1) + 1, me: null, her: null, winner: null });
  return true;
}

/* ================= approval ================= */
/** @returns {import('./contracts.js').Approval|null} */
export function approval() {
  const a = get('approved'); if (!a || !a.by) return null;
  return { by: a.by, at: a.at, version: a.version || 0, stale: agreedCount() > (a.version || 0) };
}
/** ok when `who` (default: me, else her) reviewed every stop and no picks are in conflict. */
export function canApprove(who) {
  who = who || role || 'her';
  const review = reviewQueue(who).length, decisions = conflicts().length;
  return { ok: !review && !decisions, missing: { review, decisions } };
}
export function approve() {
  if (!role) return false;
  setPath(['approved'], { by: role, at: Date.now(), version: agreedCount() });   // → approve:change (onData)
  return true;
}

/* ================= quiz & moments ================= */
const quizList = () => arr(T.trip && T.trip.quiz);
export const quizFor = itemId => quizList().filter(q => q && q.itemId === itemId);
export const quizAnswer = (qid, who) => ((get('quiz')[qid] || {})[who || role]) || null;
/** Answer a question (idx 0..2); returns whether it was right (null without a role / unknown question). */
export function answer(qid, idx) {
  const q = quizList().find(x => x.id === qid);
  if (!role || !q || !(idx >= 0 && idx < arr(q.a).length)) return null;
  const ok = idx === q.ok;
  setPath(['quiz', qid, role], { a: idx, ok, at: Date.now() });
  bus.emit(EV.QUIZ_ANSWER, { qid, who: role, a: idx, ok, remote: false });
  return ok;
}
export function quizScore() {
  const out = { me: { ok: 0, n: 0 }, her: { ok: 0, n: 0 } }, qz = get('quiz'), ids = new Set(quizList().map(q => q.id));
  Object.keys(qz).forEach(qid => { if (!ids.has(qid)) return; ROLES.forEach(w => { const x = qz[qid] && qz[qid][w]; if (x) { out[w].n++; if (x.ok) out[w].ok++; } }); });
  return out;
}
/** The little couple prompt for a stop: by item, else by kind, else the default. */
export function momentFor(itemId) {
  const r = T.itemById[itemId], m = (T.trip && T.trip.moments) || {};
  if (!r) return null;
  return (m.byItem && m.byItem[itemId]) || (m.byKind && (m.byKind[r.it.kind] || m.byKind.default)) || null;
}

/* ================= names ================= */
export const names = () => Object.assign({}, get('names'));
export function setName(who, name) {
  if (!ROLES.includes(who)) return false;
  return setPath(['names', who], String(name || '').trim().slice(0, 40) || null);
}
setNames(get('names'));

/* ================= remote → events ================= */
// several writes that belong together (resolve, throw + settle) produce one round of events
let muted = 0;
function batch(fn, kinds, changeId) {
  muted++; try { fn(); } finally { muted--; }
  onData({ kinds, remote: false, changeId });
}
let seenChanges = store(LK('changes-seen'), {});
let lastRps = JSON.stringify(get('rps')), lastQuiz = get('quiz'), lastApproved = JSON.stringify(get('approved')), lastChanges = JSON.stringify(get('changes'));
function onData(d) {
  if (muted) return;
  const k = new Set(d.kinds || []);
  if (k.has('names')) { setNames(get('names')); bus.emit(EV.NAMES_CHANGE, { names: names() }); }
  if (k.has('changes')) {
    const cur = get('changes'), prev = JSON.parse(lastChanges || '{}'); lastChanges = JSON.stringify(cur);
    Object.keys(cur).forEach(id => {
      const c = cur[id]; if (!c) return;
      if (JSON.stringify(prev[id]) !== JSON.stringify(c)) bus.emit(EV.CHANGE_UPDATE, { id, change: c, remote: !!d.remote });
      if (d.remote && role && c.by && c.by !== role && c.status === 'open' && !seenChanges[id]) {
        seenChanges[id] = Date.now(); save(LK('changes-seen'), seenChanges);
        bus.emit(EV.CHANGE_NEW, { id, change: c });
      }
    });
    replan(d.changeId || null);
  }
  if (k.has('rps')) {
    const cur = get('rps'), prev = JSON.parse(lastRps || '{}'); lastRps = JSON.stringify(cur);
    Object.keys(Object.assign({}, prev, cur)).forEach(id => {
      if (JSON.stringify(prev[id]) === JSON.stringify(cur[id])) return;
      if (d.remote) settle(id);
      bus.emit(EV.DUEL_CHANGE, { itemId: id, duel: duel(id), remote: !!d.remote });
    });
  }
  if (k.has('approved')) { const a = JSON.stringify(get('approved')); if (a !== lastApproved) { lastApproved = a; bus.emit(EV.APPROVE_CHANGE, { approval: approval(), remote: !!d.remote }); } }
  if (k.has('quiz') && d.remote) {
    const cur = get('quiz');
    Object.keys(cur).forEach(qid => ROLES.forEach(w => {
      const a = cur[qid] && cur[qid][w], b = lastQuiz[qid] && lastQuiz[qid][w];
      if (a && JSON.stringify(a) !== JSON.stringify(b)) bus.emit(EV.QUIZ_ANSWER, Object.assign({ qid, who: w, remote: true }, a));
    }));
    lastQuiz = cur;
  }
}
bus.on(EV.DATA_CHANGE, onData);
// hearts/skips by the other phone → review:change
bus.on(EV.MARK_CHANGE, d => {
  if (!d.remote || !['hearts', 'skips'].includes(d.kind)) return;
  const r = T.itemById[d.key]; if (!r || !reviewable(r.it)) return;
  bus.emit(EV.REVIEW_CHANGE, { key: d.key, who: d.who, state: review(d.key, d.who), remote: true });
});
