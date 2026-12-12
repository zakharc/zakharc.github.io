// node --test tools/test-game.cjs — Chronicles of Novartis level sets (Korea default unchanged, Japan set well-formed)
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = readFileSync(resolve(__dirname, '../novartis-game.js'), 'utf8');

/* A forgiving fake DOM: every unknown property is another callable, iterable stub. */
function stub() {
  const t = function () { return stub(); };
  return new Proxy(t, {
    get(o, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (Object.prototype.hasOwnProperty.call(o, k) && !['name', 'length'].includes(k)) return o[k];
      if (k === 'name' || k === 'length') return o['$' + k] !== undefined ? o['$' + k] : (o['$' + k] = stub());
      return (o[k] = stub());
    },
    set(o, k, v) { if (k === 'name' || k === 'length') o['$' + k] = v; else o[k] = v; return true; },
    apply() { return stub(); }
  });
}
function boot({ levelSet = null, menu = true, search = '' } = {}) {
  const store = new Map(), appended = [];
  const menuEl = { appendChild(el) { appended.push(el); } };
  const doc = stub();
  doc.currentScript = levelSet ? { dataset: { levelSet } } : null;
  doc.querySelector = sel => (sel === '#moredlg .menu' ? (menu ? menuEl : null) : stub());
  doc.querySelectorAll = () => [];
  doc.createElement = () => { const e = stub(); e.open = false; e.showModal = () => { e.open = true; }; e.close = () => { e.open = false; }; return e; };
  doc.hidden = false;
  const win = {
    document: doc, location: { href: 'http://x/korea.html' + search, search },
    performance: { getEntriesByType: () => [], now: () => 0 },
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    matchMedia: () => ({ matches: false }), navigator: {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800,
    addEventListener() {}, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, URL, URLSearchParams, Event: class {}, console
  };
  win.window = win;
  vm.runInNewContext(source, win);
  return { win, game: win.NovartisGame, store, appended };
}
const plain = v => JSON.parse(JSON.stringify(v)); // vm objects come from another realm
const isHex = h => /^#[0-9a-f]{6}$/i.test(h);

/* The Korea level set as it shipped before the level-set refactor (names, thresholds, weights). */
const KOREA_BEFORE = [
  [0, 'Monday in Innsbruck', { esc: 3, paper: 1.2, friends: .8, truck: .4, vacation: 1.4, meeting: 1.4, sap: .7, training: .6 }],
  [.16, 'Audit Week', { esc: 3.4, paper: 1.4, friends: .5, truck: 1.2, vacation: .8, meeting: 1, sap: 1.2, training: 1.8 }],
  [.32, 'Kufstein Golden Hour', { esc: 1.6, paper: 1, friends: 1.2, truck: 2.2, vacation: 1, meeting: .8, sap: 1.4, training: .6 }],
  [.48, 'Horrors of Azores', { cow: 3, rock: 2.2, vacation: .7, sap: .6, esc: .7 }],
  [.64, 'Bavarian Weekend', { esc: 1.2, paper: 1.1, friends: 3.2, truck: .9, vacation: 1.2, meeting: .6 }],
  [.8, 'München by Night', { esc: 1.4, paper: 3, friends: 1.1, truck: 1, meeting: 1, training: .8, sap: .6 }]
];

test('korea is the default set and keeps its menu entry, keys and levels', () => {
  const { game, appended } = boot();
  assert.equal(game.defaultSet, 'korea');
  assert.equal(game._debug.set, 'korea');
  assert.equal(appended.length, 1, 'Korea "More" menu entry injected');
  const L = game.levelSets.korea.levels;
  assert.deepEqual(plain(L.map(l => [l.at, l.name, l.weights])), KOREA_BEFORE);
  assert.deepEqual(JSON.parse(JSON.stringify(game.levelSets.korea.keys)),
    { sound: 'sbtrip-novartis-sound-v1', best: 'sbtrip-novartis-best-v1', invite: 'sbtrip-novartis-invite-v1', played: 'sbtrip-novartis-played-v1' });
  assert.equal(game.levelSets.korea.ride, 'moped');
});

test('data-level-set="japan" selects the Japan set and skips the Korea menu entry and invite', () => {
  const { game, appended } = boot({ levelSet: 'japan' });
  assert.equal(game.defaultSet, 'japan');
  assert.equal(game._debug.set, 'japan');
  assert.equal(appended.length, 0);
  assert.equal(game.levelSets.japan.keys.best, 'jp27-novartis-best');
  assert.equal(typeof game.open, 'function');
  assert.equal(typeof game.close, 'function');
});

test('open({levelSet}) switches sets; a click event or no options falls back to the default', () => {
  const { game } = boot();
  game.open({ levelSet: 'japan', names: { me: 'M', her: 'K' }, role: 'her' });
  assert.equal(game._debug.set, 'japan');
  assert.equal(game._debug.G.her, 'K');
  game.close();
  const { win, game: g2 } = boot();
  const click = new win.Event('click'); click.levelSet = 'japan';
  g2.open(click);
  assert.equal(g2._debug.set, 'korea');
  const { game: g3 } = boot({ levelSet: 'japan' });
  g3.open();
  assert.equal(g3._debug.set, 'japan');
});

test('Japan levels are well-formed and keep the difficulty curve', () => {
  const { game } = boot();
  const L = game.levelSets.japan.levels, kinds = Object.keys(game._debug.OBST);
  assert.equal(L.length, 8);
  assert.equal(L[0].at, 0);
  for (let i = 1; i < L.length; i++) assert.ok(L[i].at > L[i - 1].at && L[i].at < 1, `at increasing at ${i}`);
  // same pacing as Korea: levels spaced 0.10–0.16 apart, the final one starting late
  assert.ok(L.at(-1).at >= .8);
  for (const l of L) {
    assert.ok(l.name && l.tag && l.sub && l.short, l.name);
    for (const k of ['far', 'near', 'hill', 'hill2', 'ground', 'path', 'sun']) assert.ok(isHex(l[k]), `${l.name}.${k} = ${l[k]}`);
    assert.equal(l.sky.length, 3); l.sky.forEach(h => assert.ok(isHex(h), `${l.name}.sky ${h}`));
    const w = Object.entries(l.weights);
    assert.ok(w.length >= 4, `${l.name}: enough variety`);
    for (const [k, v] of w) { assert.ok(kinds.includes(k), `${l.name}: unknown obstacle ${k}`); assert.ok(v > 0); }
    assert.ok(Array.isArray(l.props) && l.props.length);
    assert.ok(['motes', 'petals', 'rain', 'neon', 'snow', 'leaves', 'fireflies'].includes(l.amb), l.amb);
    assert.equal(typeof l.gag, 'string');
  }
  const named = L.map(l => l.short);
  assert.deepEqual(plain(named), ['Haneda', 'Shibuya', 'Shinkansen', 'Dōtonbori', 'Himeji', 'Nara', 'Kyoto', 'Tokyo night']);
  assert.ok(L.find(l => l.train), 'a moving-train level');
  assert.ok(L.find(l => l.gates && l.hilly), 'the Inari gates climb');
});

test('Japan events, notes and treats line up with the levels', () => {
  const { game } = boot();
  const J = game.levelSets.japan, ev = J.events;
  for (let i = 1; i < J.levels.length; i++) {
    assert.ok(ev[i], `event for level ${i}`); assert.equal(ev[i].opts.length, 3);
    ev[i].opts.forEach(o => assert.ok(['points', 'life', 'shield', 'massage', 'yog', 'wine'].includes(o.fx)));
  }
  const ps = J.notes.map(n => n.p);
  ps.forEach((p, i) => assert.ok(p > 0 && p < 1 && (!i || p > ps[i - 1])));
  assert.deepEqual(Object.keys(J.bonus).sort(), ['cake', 'massage', 'wine', 'yog']);
  assert.equal(J.ride, 'bike');
  // no f=1 landmark (road sign) inside the Shinkansen car
  const tr = J.levels.findIndex(l => l.train), a = J.levels[tr].at, b = J.levels[tr + 1].at;
  J.landmarks.filter(m => m.f >= 1).forEach(m => assert.ok(m.p < a + .012 || m.p > b - .008, `sign at ${m.p} inside the train`));
});

test('Japan uses its own storage keys and is silent by default', () => {
  const { game, store } = boot({ levelSet: 'japan' });
  assert.equal(game._debug.SND.on, false);
  game.open();
  assert.ok(store.has('jp27-novartis-played'));
  assert.ok(![...store.keys()].some(k => k.startsWith('sbtrip-novartis')));
});
