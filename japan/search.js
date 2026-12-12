// search.js — local search over stops, options, know-how cards and stays (Lane A). No network, no index build step.
import { T, arr, str, dEn, dDM, ymd, now, JST, optKey, isOpenAt } from './core.js';
import { heart, stamp, pickOf } from './marks.js';

/** Lower-case, strip diacritics (ō→o), fold romaji long vowels (ou/oo→o, uu→u), keep latin/digits/kana/kanji. */
export function norm(s) {
  return String(s == null ? '' : s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/g, ' ').replace(/ou|oo/g, 'o').replace(/uu/g, 'u').trim();
}
const compact = s => s.replace(/ /g, '');

let corpus = null, corpusOf = null;
function build() {
  const out = [];
  const add = (e, title, near, body) => {
    const t = norm(title);
    e._t = t; e._tc = compact(t); e._w = t.split(' ');
    e._n = norm(near.join(' ')); e._nc = compact(e._n); e._b = norm(body.join(' '));
    e._raw = [title, ...near].join(' ');
    out.push(e);
  };
  T.days.forEach(d => d.items.forEach(it => {
    const tr = it.transit || {};
    add({ type: 'item', id: it.id, dayId: d.id, title: it.title, sub: `${dEn(d.date)}${it.t ? ' · ' + it.t : ''}${it.area ? ' · ' + it.area : ''}`, kind: it.kind, src: it, order: out.length },
      it.title, [it.ja, it.area, d.city, tr.from, tr.to, tr.line], [str(it.about), str(it.cool), arr(it.tips).map(str).join(' '), it.kind]);
    arr(it.options).filter(o => o && o.title).forEach(o => {
      add({ type: 'option', id: optKey(it, o), itemId: it.id, dayId: d.id, title: o.title, sub: `Option · ${it.title} · ${dEn(d.date)}`, kind: it.kind, src: o, order: out.length },
        o.title, [o.ja, it.area, d.city], [str(o.about), str(o.cool), arr(o.tips).map(str).join(' ')]);
    });
  }));
  arr(T.trip && T.trip.info).filter(c => c && c.title).forEach(c => add({ type: 'info', id: c.id, dayId: null, title: c.title, sub: 'Know-how', src: c, order: out.length },
    c.title, [], [arr(c.body).map(str).join(' '), arr(c.tips).map(str).join(' ')]));
  arr(T.trip && T.trip.stays).forEach(s => add({ type: 'stay', id: s.id, dayId: (T.days.find(d => d.stay === s.id) || {}).id || null, title: s.booked === false ? `${s.city} hotel` : s.name,
    sub: `${s.city} · ${dDM(s.checkin)} – ${dDM(s.checkout)}`, src: s, order: out.length }, s.name, [s.ja, s.jaName, s.city, s.address, s.addrJa], [str(s.room), str(s.todo), arr(s.tips).map(str).join(" ")]));
  return out;
}
const ensure = () => { if (corpusOf !== T.trip) { corpus = build(); corpusOf = T.trip; } return corpus; };

function scoreTok(e, q) {
  if (e._tc === q) return 100;
  if (e._tc.startsWith(q)) return 80;
  if (e._w.some(w => w.startsWith(q))) return 60;
  if (e._tc.includes(q)) return 40;
  if (e._nc.includes(q)) return 20;
  if (e._b.includes(q)) return 8;
  return 0;
}
const ourKey = e => e.type === 'option' ? e.id : e.type === 'item' ? e.id : null;
const FILTERS = {
  'open-now': (e, ms) => (e.type === 'item' || e.type === 'option') && /^(open|closing)$/.test(isOpenAt(e.src, ms).state),
  ours: e => { const k = ourKey(e); if (!k) return false; return ['me', 'her'].some(w => heart(k, w) || stamp(k, w) || (e.type === 'item' && pickOf(k, w)) || (e.type === 'option' && pickOf(e.itemId, w) === k)); },
  food: e => e.kind === 'food' || e.kind === 'cafe',
  today: (e, ms) => { const d = e.dayId && T.dayById[e.dayId]; return !!d && d.date === ymd(ms, JST); },
};

/**
 * Ranked search. query: free text (romaji/diacritics/case-insensitive; Japanese matches `ja`). filters: any of
 * 'open-now' | 'ours' | 'food' | 'today' (AND). Empty query + filters lists matches in trip order.
 * @returns {{type:'item'|'option'|'info'|'stay', id:string, dayId:string|null, title:string, sub:string, score:number, itemId?:string}[]}
 */
export function search(query, opts) {
  opts = opts || {};
  const ms = opts.ms == null ? now() : opts.ms, limit = opts.limit || 50, fs = arr(opts.filters).filter(f => FILTERS[f]);
  if (!T.trip) return [];
  const raw = String(query || '').trim(), toks = norm(raw).split(' ').filter(Boolean), q = compact(norm(raw)), cjk = /[\u3040-\u30ff\u3400-\u9fff]/.test(raw);
  if (!toks.length && !fs.length) return [];
  const res = [];
  for (const e of ensure()) {
    let score = 0;
    if (toks.length) {
      let all = true;
      for (const t of toks) { const s = scoreTok(e, t); if (!s) { all = false; break; } score += s; }
      if (!all && toks.length > 1) { const s = scoreTok(e, q); if (s) { all = true; score = s; } }
      if (!all && cjk && e._raw.includes(raw)) { all = true; score = 50; }
      if (!all) continue;
      if (e.type === 'item' && e.kind === 'transit') score -= 5;
      if (e.type === 'stay') score += 6;
    }
    if (fs.length && !fs.every(f => FILTERS[f](e, ms))) continue;
    res.push({ type: e.type, id: e.id, dayId: e.dayId, title: e.title, sub: e.sub, score, order: e.order, itemId: e.itemId });
  }
  res.sort((a, b) => b.score - a.score || a.order - b.order);
  return res.slice(0, limit).map(({ order, itemId, ...r }) => itemId ? Object.assign(r, { itemId }) : r);
}
