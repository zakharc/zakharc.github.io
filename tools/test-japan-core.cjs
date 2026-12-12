// node --test tools/test-japan-core.cjs — Japan app core: opening hours, departure board, flights, decisions, search, roles
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// minimal browser globals so the ES modules load under node
const mem = new Map();
globalThis.location = { search: '' };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [] };

const J = path.join(__dirname, '..', 'japan');
const trip = JSON.parse(fs.readFileSync(path.join(J, 'data', 'trip.json'), 'utf8'));
let core, marks, search, roles, EV;
const ready = (async () => {
  core = await import(path.join(J, 'core.js'));
  marks = await import(path.join(J, 'marks.js'));
  search = await import(path.join(J, 'search.js'));
  roles = await import(path.join(J, 'roles.js'));
  EV = (await import(path.join(J, 'contracts.js'))).EV;
  core.index(trip);
})();
const jst = (s) => Date.parse(s + '+09:00');
const at = (open) => ({ open });

test('isOpenAt: open with label and until', async () => {
  await ready;
  const r = core.isOpenAt(at({ d: [['09:00', '17:00']] }), jst('2027-05-07T10:00'));
  assert.equal(r.state, 'open'); assert.equal(r.until, jst('2027-05-07T17:00')); assert.match(r.label, /Open until 17:00/);
});
test('isOpenAt: closing within 45 min of closing time', async () => {
  await ready;
  assert.equal(core.isOpenAt(at({ d: [['09:00', '17:00']] }), jst('2027-05-07T16:20')).state, 'closing');
  assert.equal(core.isOpenAt(at({ d: [['09:00', '17:00']] }), jst('2027-05-07T16:10')).state, 'open');
});
test('isOpenAt: last entry drives closing, then closed', async () => {
  await ready;
  const o = at({ d: [['09:00', '17:00']], last: '16:30' });
  assert.equal(core.isOpenAt(o, jst('2027-05-07T15:40')).state, 'open');
  const c = core.isOpenAt(o, jst('2027-05-07T15:50'));
  assert.equal(c.state, 'closing'); assert.equal(c.until, jst('2027-05-07T16:30')); assert.match(c.label, /Last entry 16:30/);
  const x = core.isOpenAt(o, jst('2027-05-07T16:40'));
  assert.equal(x.state, 'closed'); assert.match(x.label, /Last entry/);
});
test('isOpenAt: closed before opening and after closing', async () => {
  await ready;
  const b = core.isOpenAt(at({ d: [['09:00', '17:00']] }), jst('2027-05-07T08:00'));
  assert.equal(b.state, 'closed'); assert.equal(b.until, jst('2027-05-07T09:00')); assert.match(b.label, /Opens 09:00/);
  assert.equal(core.isOpenAt(at({ d: [['09:00', '17:00']] }), jst('2027-05-07T18:00')).label, 'Closed for the day');
});
test('isOpenAt: weekly closing day (JST weekday)', async () => {
  await ready;
  const o = at({ d: [['09:00', '17:00']], closedDays: [1] });
  assert.equal(core.isOpenAt(o, jst('2027-05-10T10:00')).state, 'closed'); // Mon 10 May
  assert.equal(core.isOpenAt(o, jst('2027-05-11T10:00')).state, 'open');   // Tue
  // 00:30 JST Tuesday is still Monday in UTC — weekday must be taken in Japan time
  assert.equal(core.isOpenAt(at({ d: [['00:00', '24:00']], closedDays: [1] }), jst('2027-05-11T00:30')).state, 'open');
});
test('isOpenAt: Golden Week holiday — closed-on-holidays, holiday hours, lifted Monday closure', async () => {
  await ready;
  assert.equal(core.isOpenAt(at({ d: [['07:00', '14:00']], closedDays: [0], closedHolidays: true }), jst('2027-05-04T09:00')).state, 'closed');
  assert.equal(core.isOpenAt(at({ d: [['08:00', '21:00']], hol: [['08:00', '23:00']] }), jst('2027-05-05T22:20')).state, 'closing');
  assert.equal(core.isOpenAt(at({ d: [['08:00', '21:00']] }), jst('2027-05-05T22:20')).state, 'closed');
  const m = core.isOpenAt(at({ d: [['09:00', '17:00']], closedDays: [1] }), jst('2027-05-03T10:00')); // Mon + Constitution Day
  assert.equal(m.state, 'unknown'); assert.match(m.label, /holiday/);
  assert.match(core.isOpenAt(at({ d: [['09:00', '17:00']], holidayNote: 'Longer in GW' }), jst('2027-05-04T10:00')).label, /Longer in GW/);
});
test('isOpenAt: overnight hours and byDay overrides', async () => {
  await ready;
  const o = at({ d: [['18:00', '02:00']] });
  assert.equal(core.isOpenAt(o, jst('2027-05-07T23:00')).state, 'open');
  assert.equal(core.isOpenAt(o, jst('2027-05-08T01:30')).state, 'closing');
  assert.equal(core.isOpenAt(o, jst('2027-05-08T03:00')).state, 'closed');
  const w = at({ d: [['11:00', '22:00']], byDay: { 6: [['11:00', '21:30']] } });
  assert.equal(core.isOpenAt(w, jst('2027-05-08T21:45')).state, 'closed'); // Sat
  assert.equal(core.isOpenAt(w, jst('2027-05-07T21:45')).state, 'closing'); // Fri
});
test('isOpenAt: unknown without structured hours; 24 h; real trip data', async () => {
  await ready;
  assert.equal(core.isOpenAt({ hours: '≈10:00–20:00' }, jst('2027-05-07T12:00')).state, 'unknown');
  assert.equal(core.isOpenAt(at({ d: [['00:00', '24:00']] }), jst('2027-05-07T03:00')).label, 'Open 24 h');
  const kiyomizu = core.T.itemById['j9-02'].it; // 06:00–18:00
  assert.equal(core.isOpenAt(kiyomizu, jst('2027-05-08T06:20')).state, 'open');
  const toyosu = core.T.itemById['j12-07'].it; // closed Sun/Wed/holidays
  assert.equal(core.isOpenAt(toyosu, jst('2027-05-12T08:00')).state, 'closed');
});
test('flights: NH218 and LH715 absolute times (CEST / JST)', async () => {
  await ready;
  const [out, back] = trip.flights.map(core.flightTimes);
  assert.equal(out.dep, Date.UTC(2027, 3, 29, 9, 15)); assert.equal(out.arr, Date.UTC(2027, 3, 29, 21, 55));
  assert.equal(back.dep, Date.UTC(2027, 4, 13, 0, 25)); assert.equal(back.arr, Date.UTC(2027, 4, 13, 14, 45));
  const lh = core.T.flat.find(x => x.it.id === 'j14-04');
  assert.equal(lh.en - lh.st, (14 * 60 + 20) * 6e4);
  // offset-less times fall back to the airport's zone, not Japan's
  assert.equal(core.flightTimes({ from: { code: 'HND', time: '2027-05-13T09:25' }, to: { code: 'MUC', time: '2027-05-13T16:45' } }).arr, Date.UTC(2027, 4, 13, 14, 45));
});
test('getBoard: phases before / inair / trip / after and in-air progress', async () => {
  await ready;
  assert.equal(core.getBoard(Date.UTC(2027, 0, 1)).phase, 'before');
  const air = core.getBoard(Date.UTC(2027, 3, 29, 15, 35));
  assert.equal(air.phase, 'inair'); assert.ok(Math.abs(air.inAir.p - 0.5) < 0.01); assert.equal(air.inAir.flight.no, 'NH218');
  const t = core.getBoard(jst('2027-05-08T13:10'));
  assert.equal(t.phase, 'trip'); assert.equal(t.day.id, 'j9');
  assert.equal(core.getBoard(Date.UTC(2027, 4, 13, 5)).inAir.flight.no, 'LH715');
  assert.equal(core.getBoard(Date.UTC(2027, 4, 20)).phase, 'after');
});
test('getBoard: leaveBy = next stop − leg duration − 5 min', async () => {
  await ready;
  assert.equal(core.legMinutes('≈25–30 min'), 30); assert.equal(core.legMinutes('≈2 h 15 min'), 135); assert.equal(core.legMinutes('—'), null);
  // 13:10 on j9: next stop Nanzen-ji 13:30, no leg before it → 13:25
  assert.equal(core.getBoard(jst('2027-05-08T13:10')).leaveBy, jst('2027-05-08T13:25'));
  // 05:30 on j9: next stop Kiyomizu-dera 06:25 after a ≈25 min walk starting 06:00 → leave 05:55
  assert.equal(core.getBoard(jst('2027-05-08T05:30')).leaveBy, jst('2027-05-08T05:55'));
  assert.equal(core.getBoard(Date.UTC(2027, 0, 1)).leaveBy, null);
});
test('stationNo / sceneOf use enriched day codes', async () => {
  await ready;
  assert.deepEqual(core.T.days.map(core.stationNo), ['MU00', 'TK01', 'TK02', 'TK03', 'OS04', 'OS05', 'HM06', 'NR07', 'KY08', 'KY09', 'KY10', 'KY11', 'TK12', 'TK13', 'MU14']);
  assert.equal(core.sceneOf('j7'), 'nara'); assert.equal(core.sceneOf('j14'), 'flight-home');
  assert.equal(core.dirUrl('a', 'b', 'walk').split('travelmode=')[1], 'walking');
});
test('marks: decision open → deciding → agreed; openDecisions sorted by day', async () => {
  await ready;
  const list = marks.openDecisions();
  const idx = list.map(d => core.T.dayById[d.dayId]._i * 100 + core.T.itemById[d.itemId].k);
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  const id = list[0].itemId, it = core.T.itemById[id].it, [k1, k2] = it.options.map(o => core.optKey(it, o));
  assert.equal(marks.decision(id).status, 'open');
  marks.setRole('me'); marks.pick(id, k1);
  assert.equal(marks.decision(id).status, 'deciding');
  marks.setRole('her'); marks.pick(id, k2 || k1);
  if (k2) { assert.equal(marks.decision(id).status, 'deciding'); marks.pick(id, k1); }
  const d = marks.decision(id);
  assert.equal(d.status, 'agreed'); assert.equal(d.optKey, k1); assert.equal(d.me, k1); assert.equal(d.her, k1);
  assert.ok(!marks.openDecisions().some(x => x.itemId === id));
  const seen = [];
  const { EV } = await import(path.join(J, 'contracts.js'));
  const off = core.bus.on(EV.MARK_CHANGE, x => seen.push(x));
  marks.pick(id, null); off();
  assert.equal(seen[0].kind, 'picks'); assert.equal(seen[0].key, id); assert.equal(seen[0].on, false);
});
test('search: romaji / diacritics / case, Japanese, ranking', async () => {
  await ready;
  const r = search.search('senso');
  assert.equal(r[0].id, 'j2-02'); assert.match(r[0].title, /Sensō-ji/);
  assert.equal(search.search('SENSOJI')[0].id, 'j2-02');
  assert.equal(search.search('浅草寺')[0].id, 'j2-02');
  assert.ok(search.search('kinkakuji').some(x => x.id === 'j10-07' || /Kinkaku/.test(x.title)));
  assert.ok(search.search('fushimi inari')[0].title.includes('Inari'));
  assert.equal(search.search('forza')[0].type, 'stay');
  assert.ok(search.search('suica').some(x => x.type === 'info'));
  assert.deepEqual(search.search(''), []);
  for (const x of search.search('tokyo')) for (const k of ['type', 'id', 'dayId', 'title', 'sub', 'score']) assert.ok(k in x);
});
test('search: filters open-now / food / today / ours', async () => {
  await ready;
  const ms = jst('2027-05-08T13:10');
  const today = search.search('', { filters: ['today'], ms });
  assert.ok(today.length > 5 && today.every(x => x.dayId === 'j9'));
  assert.ok(search.search('', { filters: ['food'], ms }).every(x => /food|cafe/.test(core.T.itemById[x.itemId || x.id].it.kind)));
  const open = search.search('', { filters: ['open-now'], ms, limit: 500 });
  assert.ok(open.length > 0 && open.every(x => ['open', 'closing'].includes(core.isOpenAt(x.type === 'option' ? core.T.itemById[x.itemId].it.options.find(o => core.optKey(core.T.itemById[x.itemId].it, o) === x.id) : core.T.itemById[x.id].it, ms).state)));
  marks.setRole('me'); marks.toggle('hearts', 'j9-02');
  assert.ok(search.search('', { filters: ['ours'], ms }).some(x => x.id === 'j9-02'));
});
test('search: full data in ≤ 50 ms', async () => {
  await ready;
  search.search('warmup');
  const q = ['senso', 'ramen', 'kyoto temple', 'a', 'golden week', 'tea', 'castle', 'shinkansen', 'deer', 'night'];
  const t0 = performance.now();
  q.forEach(s => search.search(s, { filters: [] }));
  const per = (performance.now() - t0) / q.length;
  assert.ok(per <= 50, `search took ${per.toFixed(1)} ms`);
});

/* ===================== v3.1 roles ===================== */
const ids = d => core.T.dayById[d].items.map(it => it.id);
test('plan overlay (pure): add after, remove, time (re-sorted, end shifted), note, swap; base untouched', async () => {
  await ready;
  const base = core.base().trip, j2 = base.days.find(d => d.id === 'j2');
  const t04 = j2.items.find(i => i.id === 'j2-04');
  const eff = roles.applyChanges(base, [
    { id: 'c1', kind: 'add', dayId: 'j2', payload: { afterItemId: 'j2-02', title: 'Rickshaw ride', kind: 'experience', place: 'Asakusa' }, by: 'me', at: 1 },
    { id: 'c2', kind: 'remove', itemId: 'j2-03', dayId: 'j2', payload: {}, by: 'her', at: 2 },
    { id: 'c3', kind: 'time', itemId: 'j2-04', dayId: 'j2', payload: { time: '05:50' }, by: 'me', at: 3 },
    { id: 'c4', kind: 'note', itemId: 'j2-06', dayId: 'j2', payload: { text: 'Bring the camera' }, by: 'her', at: 4 },
    { id: 'c5', kind: 'swap', itemId: 'j2-07', dayId: 'j2', payload: { optKey: 'j2-07~j2-07-a' }, by: 'me', at: 5 }]);
  const d = eff.days.find(x => x.id === 'j2'), order = d.items.map(i => i.id);
  assert.equal(order[order.indexOf('j2-02') + 1], 'x-c1');
  assert.ok(!order.includes('j2-03') && d._removed.some(i => i.id === 'j2-03'));
  const moved = d.items.find(i => i.id === 'j2-04');
  assert.equal(moved.t, '05:50'); assert.ok(order.indexOf('j2-04') < order.indexOf('j2-02'), 'time change re-sorts the day');
  if (t04.end) assert.notEqual(moved.end, t04.end, 'end shifts with the start');
  assert.equal(d.items.find(i => i.id === 'j2-06')._notes[0].text, 'Bring the camera');
  assert.equal(d.items.find(i => i.id === 'j2-07')._pick, 'j2-07~j2-07-a');
  // base untouched
  assert.ok(j2.items.some(i => i.id === 'j2-03')); assert.equal(t04.t, j2.items.find(i => i.id === 'j2-04').t);
  assert.equal(roles.applyChanges(base, []), null);
});
test('propose → agree rebuilds T (effective plan) and emits plan:change; decline leaves it; approval goes stale', async () => {
  await ready;
  const seen = []; const off = core.bus.on(EV.PLAN_CHANGE, x => seen.push(x));
  marks.setRole('her'); roles.approve();
  assert.equal(roles.approval().by, 'her'); assert.equal(roles.approval().stale, false);
  marks.setRole('me');
  const id = roles.propose({ kind: 'remove', itemId: 'j3-04' });
  const keep = roles.propose({ kind: 'note', itemId: 'j3-02', payload: { text: 'early!' } });
  assert.ok(id && roles.openChanges().some(c => c.id === id) && roles.changesFor('j3-04')[0].id === id);
  assert.ok(core.T.itemById['j3-04'], 'open proposals do not change the plan');
  marks.setRole('her');
  assert.equal(roles.resolve(id, 'agreed'), true);
  assert.equal(roles.resolve(keep, 'declined'), true);
  assert.equal(core.T.itemById['j3-04'], undefined); assert.ok(core.base().itemById['j3-04'], 'base keeps it');
  assert.ok(!ids('j3').includes('j3-04'));
  assert.equal(core.T.itemById['j3-02'].it._notes, undefined, 'declined note not applied');
  assert.ok(seen.some(x => x.changeId === id)); off();
  assert.equal(roles.change(id).resolvedBy, 'her');
  assert.equal(roles.approval().stale, true, 'an agreed change after approval makes it stale');
  roles.reply(id, 'ok, more time for brunch');
  assert.equal(roles.change(id).replies[0].text, 'ok, more time for brunch');
});
test('agreed swap sets both picks; added stop gets id x-<id> and is a real stop', async () => {
  await ready;
  marks.setRole('me');
  const sw = roles.propose({ kind: 'swap', itemId: 'j3-05', payload: { optKey: 'j3-05~j3-05-a' } });
  const ad = roles.propose({ kind: 'add', dayId: 'j3', payload: { afterItemId: 'j3-06', title: 'Photo booth', time: '15:20', kind: 'experience' } });
  marks.setRole('her'); roles.resolve(sw, 'agreed'); roles.resolve(ad, 'agreed');
  assert.equal(marks.pickOf('j3-05', 'me'), 'j3-05~j3-05-a'); assert.equal(marks.pickOf('j3-05', 'her'), 'j3-05~j3-05-a');
  assert.equal(marks.decision('j3-05').status, 'agreed');
  const x = core.T.itemById['x-' + ad];
  assert.ok(x && x.day.id === 'j3' && x.it.t === '15:20' && x.it._added === ad);
  assert.ok(core.T.flat.some(f => f.it.id === 'x-' + ad), 'added stop is on the timeline');
});
test('duel: secret throws, tie → rematch, winner writes both picks', async () => {
  await ready;
  const item = 'j1-09', A = 'j1-09~j1-09-a', B = 'j1-09~j1-09-b';
  marks.setRole('me'); marks.pick(item, A); marks.setRole('her'); marks.pick(item, B);
  assert.ok(roles.conflicts().includes(item));
  const events = []; const off = core.bus.on(EV.DUEL_CHANGE, d => events.push(d.duel.state));
  marks.setRole('me'); assert.equal(roles.throwHand(item, 'rock'), true);
  assert.equal(roles.duel(item).state, 'waiting'); assert.equal(roles.throwHand(item, 'paper'), false, 'one throw per round');
  marks.setRole('her'); let d = roles.duel(item);
  assert.equal(d.state, 'their-turn'); assert.equal(d.theirs, null, 'the other hand stays secret');
  roles.throwHand(item, 'rock'); d = roles.duel(item);
  assert.equal(d.state, 'tie'); assert.equal(d.theirs, 'rock'); assert.equal(d.winner, null);
  assert.equal(roles.rematch(item), true); assert.equal(roles.duel(item).round, 2); assert.equal(roles.duel(item).state, 'idle');
  roles.throwHand(item, 'scissors');            // her
  marks.setRole('me'); roles.throwHand(item, 'rock');   // me wins
  d = roles.duel(item);
  assert.equal(d.state, 'won'); assert.equal(d.winner, 'me');
  assert.equal(marks.pickOf(item, 'her'), A); assert.equal(marks.pickOf(item, 'me'), A);
  assert.ok(!roles.conflicts().includes(item)); assert.equal(roles.rematch(item), false, 'no rematch after a win');
  assert.ok(events.includes('waiting') && events.includes('tie') && events.includes('won')); off();
  assert.equal(roles.rpsWinner({ me: { c: 'paper' }, her: { c: 'rock' } }), 'me');
  assert.equal(roles.rpsWinner({ me: { c: 'paper' }, her: { c: 'scissors' } }), 'her');
});
test('review: heart/skip exclusive, queue in trip order, progress, canApprove', async () => {
  await ready;
  marks.setRole('her');
  const q0 = roles.reviewQueue('her'), p0 = roles.reviewProgress('her');
  assert.ok(q0.length > 50 && p0.total >= q0.length);
  assert.ok(q0.every(x => roles.reviewable(core.T.itemById[x.itemId].it)), 'no transit / hotel logistics');
  const order = q0.map(x => core.T.dayById[x.dayId]._i * 1000 + core.T.itemById[x.itemId].k);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const k = q0[0].key;
  roles.setReview(k, 'heart'); assert.equal(roles.review(k, 'her'), 'heart');
  roles.setReview(k, 'skip'); assert.equal(roles.review(k, 'her'), 'skip'); assert.equal(marks.heart(k, 'her'), false);
  assert.equal(roles.reviewQueue('her').length, q0.length - 1); assert.equal(roles.reviewProgress('her').done, p0.done + 1);
  roles.setReview(k, null); assert.equal(roles.review(k, 'her'), null);
  const ca = roles.canApprove('her'); assert.equal(ca.ok, false); assert.equal(ca.missing.review, q0.length);
  roles.reviewQueue('her').forEach(x => roles.setReview(x.key, 'heart'));
  const ca2 = roles.canApprove('her'); assert.equal(ca2.missing.review, 0); assert.equal(ca2.ok, ca2.missing.decisions === 0);
});
test('quiz answers + score per person; moments by stop and by kind', async () => {
  await ready;
  const qs = roles.quizFor('j2-02'); assert.ok(qs.length >= 1 && qs.every(q => q.a.length === 3));
  marks.setRole('me'); assert.equal(roles.answer(qs[0].id, qs[0].ok), true);
  marks.setRole('her'); assert.equal(roles.answer(qs[0].id, (qs[0].ok + 1) % 3), false);
  const sc = roles.quizScore(); assert.deepEqual(sc.me, { ok: 1, n: 1 }); assert.deepEqual(sc.her, { ok: 0, n: 1 });
  assert.equal(roles.answer('nope', 0), null);
  assert.equal(roles.momentFor('j7-03').gesture, 'bow');
  assert.equal(roles.momentFor('j1-09').title, 'Share a plate');
  assert.ok(trip.quiz.every(q => core.base().itemById[q.itemId]), 'every quiz question points at a real stop');
});
test('plan overlay: replace = add with payload.replaces takes the old stop\'s place and time', async () => {
  await ready;
  const base = core.base().trip, old = base.days.find(d => d.id === 'j5').items.find(i => i.id === 'j5-08');
  const eff = roles.applyChanges(base, [{ id: 'r1', kind: 'add', dayId: 'j5', itemId: 'j5-08', payload: { afterItemId: 'j5-08', replaces: 'j5-08', title: 'Takoyaki stand', kind: 'food' }, by: 'me', at: 1 }]);
  const d = eff.days.find(x => x.id === 'j5'), x = d.items.find(i => i.id === 'x-r1');
  assert.ok(x && !d.items.some(i => i.id === 'j5-08') && d._removed.some(i => i.id === 'j5-08'));
  assert.equal(x.t, old.t); assert.equal(x._replaces, 'j5-08');
});
