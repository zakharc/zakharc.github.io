// day.js — the day page (sign + itinerary cards), mark painting (hearts/stamps) and stamp/heart effects (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, ic, str, arr, RM, vib, hash, dp, dEn, MON, kindOf, MODE, cityOf, cleanHol, stampable, optKey, nameOf, DAY, DAYS, ITEM, STAY } from './core.js';
import { role, other, heart, stamp } from './marks.js';

export const CARP = `<svg viewBox="0 0 44 28" aria-hidden="true"><path d="M3 1.5v26" style="stroke:var(--ink3)" stroke-width="1.3" stroke-linecap="round"/><g class="carp"><path d="M4 3.5h19c4 0 7 1.6 9.5 3.5l5.5-3-1.8 5 1.8 5-5.5-3c-2.5 1.9-5.5 3.5-9.5 3.5H4z" style="fill:var(--shu)"/><circle cx="9" cy="8.8" r="1.4" fill="#fff"/></g><g class="carp"><path d="M4 16h14c3 0 5.5 1.2 7.5 2.7l4.5-2.4-1.5 4 1.5 4-4.5-2.4c-2 1.5-4.5 2.7-7.5 2.7H4z" style="fill:var(--her)"/><circle cx="8.5" cy="20.4" r="1.2" fill="#fff"/></g></svg>`;
export const ENSO = `<svg viewBox="0 0 120 120" aria-hidden="true"><path class="enso" d="M86 22C70 10 40 12 25 32 10 52 16 84 40 98c22 13 54 6 66-18 9-18 4-42-12-54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;

/** Rubber-stamp SVG for a mark (who = 'me' | 'her' [+ ' solo']). */
export function stampSVG(key, who, it, day) {
  const h = hash(key), shape = h % 4, city = String((day && day.city) || 'Japan').toUpperCase(), p = dp(day && day.date), icn = kindOf(it).ic;
  const dt = isNaN(p.m) ? '' : `${p.d} ${MON[p.m - 1].toUpperCase()}`;
  const tx = (y, sz, t, ls) => `<text x="50" y="${y}" font-size="${sz}" font-weight="700" letter-spacing="${ls == null ? 1.2 : ls}" text-anchor="middle" fill="currentColor" stroke="none">${esc(t)}</text>`;
  const gl = (cy, sz) => `<use href="#i-${icn}" x="${50 - sz / 2}" y="${cy - sz / 2}" width="${sz}" height="${sz}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  let fr = '';
  if (shape === 0) fr = `<circle cx="50" cy="50" r="45" stroke-width="3.2"/><circle cx="50" cy="50" r="39" stroke-width="1"/>${tx(30, 9, city)}${gl(53, 28)}${tx(80, 8, dt, .6)}`;
  else if (shape === 1) fr = `<rect x="6" y="6" width="88" height="88" rx="18" stroke-width="3.2"/><rect x="12.5" y="12.5" width="75" height="75" rx="12" stroke-width="1"/>${tx(30, 9, city)}${gl(53, 28)}${tx(80, 8, dt, .6)}`;
  else if (shape === 2) fr = `<polygon points="31,5 69,5 95,31 95,69 69,95 31,95 5,69 5,31" stroke-width="3.2" stroke-linejoin="round"/><path d="M18 66h64" stroke-width="1"/>${gl(42, 30)}${tx(80, 8, city + ' · ' + dt, .6)}`;
  else fr = `<path d="M50 5l40 13v34c0 22-17 37-40 43C27 89 10 74 10 52V18z" stroke-width="3.2" stroke-linejoin="round"/>${tx(32, 9, city)}${gl(57, 26)}${tx(82, 7.5, dt, .6)}`;
  return `<svg class="stamp ${who}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor">${fr}</g></svg>`;
}

let root = null, nav = null;
/** @param {HTMLElement} el  #day   ctx.nav.goDay(id,{source}) changes day */
export function mount(el, ctx) {
  root = el; nav = ctx.nav;
  let x0 = null, y0 = 0, t0 = 0;
  el.addEventListener('touchstart', e => { if (e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
  el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 45 && Date.now() - t0 < 600) { const i = DAY[cur]._i, n = DAYS[i + (dx < 0 ? 1 : -1)]; if (n) nav.goDay(n.id, { source: 'swipe' }); } }, { passive: true });
}

let cur = null;
/** day:change detail here also carries {anim:boolean, align:boolean} from app.js */
export function update(evt) {
  if (!root || evt.type !== EV.DAY_CHANGE) return;
  const d = DAY[evt.detail.id]; if (!d) return;
  const first = evt.detail.prev == null; cur = d.id;
  const align = () => { const r = root.getBoundingClientRect().top, rt = $('#route'), want = $('.hdr').offsetHeight + (getComputedStyle(rt).position === 'sticky' ? rt.offsetHeight : 0) - 6;
    if (r < want - 8 || r > innerHeight * .55) window.scrollTo(0, window.scrollY + r - want); };
  const swap = () => { renderDay(d); if (!first) align(); };
  if (!first && evt.detail.align) align();
  if (first || !evt.detail.anim || RM.matches || $('#v-journey').hidden || !document.body.animate) swap(); else slide(evt.detail.dir, swap);
}

let dayTok = 0;
function slide(dir, swap) {
  const el = root, tok = ++dayTok;
  if (el.getAnimations) el.getAnimations().forEach(a => a.cancel());
  const out = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 14}px)` }], { duration: 120, easing: 'ease-in', fill: 'forwards' });
  out.finished.catch(() => {}).then(() => {
    if (tok !== dayTok) return; swap(); out.cancel();
    el.animate([{ opacity: 0, transform: `translateX(${dir * 22}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}

const timeOf = it => it.t ? `<time>${esc(it.t)}${it.end ? '–' + esc(it.end) : ''}</time>` : '';
const SEP = '<span class="sep" aria-hidden="true"></span>';
function cardHTML(it, day, i) {
  const k = kindOf(it), key = it.id;
  if (it.kind === 'transit' || (it.transit && it.kind !== 'flight' && it.kind !== 'stay' && !it.about)) return legHTML(it, day);
  const meta = []; if (it.need) meta.push(`<span>${ic('hour')}${esc(str(it.need))}</span>`);
  if (it.hours) meta.push(`<span>${ic('clock')}${esc(str(it.hours))}</span>`);
  if (it.price) meta.push(`<span>${ic('yen')}${esc(str(it.price))}</span>`);
  if (it.closed) meta.push(`<span class="warn">${ic('door')}Closed ${esc(str(it.closed))}</span>`);
  if (it.booking) meta.push(`<span>${ic('ticket')}Book ahead</span>`);
  const opts = arr(it.options).filter(o => o && o.title);
  return `<li class="tl-i k-${esc(it.kind || 'sight')}" id="it-${esc(key)}">
    <div class="tl-n" aria-hidden="true">${ic(k.ic)}</div>
    <article class="card" data-k="${esc(key)}">
      <p class="card-top">${it.t ? timeOf(it) + SEP : ''}<span class="kd">${k.en}</span>${it.area ? SEP + `<span>${esc(it.area)}</span>` : ''}${it.fixed ? `<span class="fixed">${ic('check')}Fixed</span>` : ''}</p>
      <h4><button type="button" class="open" data-open="${esc(key)}">${esc(it.title)}</button></h4>
      ${it.about ? `<p class="about">${esc(str(it.about))}</p>` : ''}
      ${meta.length ? `<p class="meta">${meta.join('')}</p>` : ''}
      ${it.warn ? `<p class="warnline">${ic('warn')}<span>${esc(str(it.warn))}</span></p>` : ''}
      ${opts.length ? `<div class="opts"><p>${opts.length === 1 ? 'Or try this instead' : opts.length + ' options · pick one'}</p><ul>${opts.map(o => `<li data-ok="${esc(optKey(it, o))}">${esc(o.title)}</li>`).join('')}</ul></div>` : ''}
      ${stampable(it) ? `<div class="card-foot">${heartBtn(key)}<span class="ph" hidden></span><span class="mutual" hidden>Both ♥</span>${stampBtn(key)}</div><div class="smk" aria-hidden="true"></div>` : ''}
    </article></li>`;
}
export const heartBtn = (key, big) => `<button type="button" class="${big ? 'btn hb2' : 'hb'}" data-heart="${esc(key)}" aria-pressed="false" aria-label="Heart this">${ic('heart')}${big ? '<span>Heart</span>' : ''}</button>`;
export const stampBtn = key => `<button type="button" class="sb" data-stamp="${esc(key)}" aria-pressed="false">${ic('stamp')}<span class="sbl">Stamp</span></button>`;
const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9\u3040-\u9fff]/g, '');
function legHTML(it, day) {
  const t = it.transit || {}, m = MODE[t.mode] || (it.kind === 'flight' ? MODE.flight : MODE.train);
  return `<li class="tl-i leg m-${esc(t.mode || 'train')}" id="it-${esc(it.id)}">
   <div class="tl-n" aria-hidden="true">${ic(m.ic)}</div>
   <article class="ticket"><p class="tk-h">${timeOf(it)}<em>${m.en}</em>${t.line ? `<span class="tk-line">${esc(t.line)}</span>` : ''}</p>
    <div class="tk-r"><button type="button" class="open" data-open="${esc(it.id)}">${t.from || t.to ? `${esc(t.from || '')} <span class="ar" aria-label="to">→</span> ${esc(t.to || '')}` : esc(it.title)}</button></div>
    ${(t.from || t.to) && norm(it.title) !== norm((t.from || '') + (t.to || '')) ? `<p class="tk-note" style="margin-top:2px">${esc(it.title)}</p>` : ''}
    ${t.duration || t.cost || it.price ? `<div class="tk-m">${t.duration ? `<span>${ic('clock')}${esc(str(t.duration))}</span>` : ''}${t.cost ? `<span>${ic('yen')}${esc(str(t.cost))}</span>` : ''}${it.price && !t.cost ? `<span>${ic('yen')}${esc(str(it.price))}</span>` : ''}</div>` : ''}
    ${t.note ? `<p class="tk-note">${esc(str(t.note))}</p>` : ''}${it.warn ? `<p class="warnline">${ic('warn')}<span>${esc(str(it.warn))}</span></p>` : ''}
   </article></li>`;
}
function renderDay(d) {
  const i = d._i, c = cityOf(d.city), prev = DAYS[i - 1], next = DAYS[i + 1], stay = d.stay && STAY[d.stay];
  const kid = /children|こどもの日/i.test(d.holiday || '') || String(d.date).slice(5) === '05-05';
  const hol = cleanHol(d.holiday), gw = !!d.holiday && /golden|昭和|憲法|みどり|こども|children/i.test(d.holiday) && !/golden week/i.test(hol);
  const nStops = d.items.filter(stampable).length;
  root.innerHTML = `<div class="day-grid">
   <aside class="day-side">
    <section class="sign" style="--c:var(${c.v})" aria-label="Day ${i}">
      <div class="dh-top"><p class="eyebrow"><b><i class="cdot" aria-hidden="true"></i>${esc(d.city || '')}</b><span>${i ? `Day ${i}` : 'Departure'} · ${dEn(d.date)}</span></p>
        <div class="dh-nav"><button type="button" class="nb" data-day="${prev ? esc(prev.id) : ''}" ${prev ? '' : 'disabled'} aria-label="Previous day${prev ? ': ' + esc(dEn(prev.date)) : ''}">${ic('back')}</button><button type="button" class="nb" data-day="${next ? esc(next.id) : ''}" ${next ? '' : 'disabled'} aria-label="Next day${next ? ': ' + esc(dEn(next.date)) : ''}">${ic('chevr')}</button></div></div>
      <h2 class="dh-title">${esc(d.title || d.city || '')}</h2>
      ${hol || gw ? `<div class="tags">${hol ? `<span class="tag hol">${kid ? CARP : '<i aria-hidden="true"></i>'}${esc(hol)}</span>` : ''}${gw ? `<span class="tag gw">Golden Week</span>` : ''}</div>` : ''}
      ${d.summary ? `<p class="summary">${esc(str(d.summary))}</p>` : ''}
      ${d.weather ? `<p class="wx">${ic('weather')}<span>${esc(str(d.weather))}</span></p>` : ''}
      ${stay ? `<a class="tonight${stay.booked === false ? ' todo-n' : ''}" href="#stays" data-stay="${esc(stay.id)}">${ic('bed')}<span><small>Tonight${stay.booked === false ? ' · <em>not booked yet</em>' : ''}</small><b>${esc(stay.booked === false ? (stay.city || '') + ' hotel' : stay.name)}</b></span>${ic('chevr')}</a>` : ''}
    </section>
   </aside>
   <div class="day-main">
    <h3 class="sec-h">Itinerary<small>${nStops ? nStops + (nStops === 1 ? ' stop' : ' stops') : ''}</small></h3>
    ${d.items.length ? `<ol class="tl">${d.items.map((it, k) => cardHTML(it, d, k)).join('')}</ol>` : `<div class="blank">${ENSO}<b>A blank page</b><p>This day is still being planned. Check back soon — or simply wander.</p></div>`}
    ${next ? `<button type="button" class="day-next" data-day="${esc(next.id)}"><span><small>Next · ${dEn(next.date)} · ${esc(next.city || '')}</small><b>${esc(next.title || next.city || '')}</b></span>${ic('arrow')}</button>` : ''}
   </div></div>`;
  paintAll(root);
}

/* ================= mark painting (shared by day, sheet, views) ================= */
export function paintEl(el, key) {
  const mine = role ? heart(key, role) : false, theirs = role ? heart(key, other(role)) : (heart(key, 'me') || heart(key, 'her'));
  $$('[data-heart]', el).forEach(b => { if (b.dataset.heart !== key) return; b.setAttribute('aria-pressed', mine ? 'true' : 'false'); b.setAttribute('aria-label', mine ? 'Remove your heart' : 'Heart this'); });
  const ph = $('.ph', el); if (ph) { ph.hidden = !theirs; ph.innerHTML = theirs ? `${ic('heart')}${esc(role ? nameOf(other(role)) : '♥')}` : ''; }
  const mu = $('.mutual', el); if (mu) mu.hidden = !(heart(key, 'me') && heart(key, 'her'));
  const sb = $('[data-stamp]', el); if (sb) { const s = !!stamp(key, role); sb.setAttribute('aria-pressed', s ? 'true' : 'false'); const l = $('.sbl', sb); if (l) l.textContent = s ? 'Stamped' : 'Stamp'; sb.setAttribute('aria-label', s ? 'Visited — remove your stamp' : 'Mark as visited — stamp it'); }
  const smk = $('.smk', el); if (smk) { const r = ITEM[key]; const sig = ['me', 'her'].map(w => stamp(key, w) ? w : '').join(); if (smk.dataset.sig !== sig) { smk.dataset.sig = sig; smk.innerHTML = r ? ['me', 'her'].filter(w => stamp(key, w)).map((w, _, a) => stampSVG(key, w + (a.length === 1 ? ' solo' : ''), r.it, r.day)).join('') : ''; } }
  el.classList.toggle('done', !!(stamp(key, 'me') || stamp(key, 'her')));
  if (el.dataset.optcard) paintOptCard(el);
}
export function paintOpt(li) {
  const key = li.dataset.ok, m = role ? heart(key, role) : false, t = role ? heart(key, other(role)) : (heart(key, 'me') || heart(key, 'her')), both = heart(key, 'me') && heart(key, 'her');
  li.className = both ? 'both' : m ? 'mine' : t ? 'theirs' : '';
  const hs = (heart(key, 'me') ? '<span style="color:var(--me)">♥</span>' : '') + (heart(key, 'her') ? '<span style="color:var(--her)">♥</span>' : '');
  const base = li.dataset.t || (li.dataset.t = li.textContent); li.innerHTML = esc(base) + (hs ? ' ' + hs : '');
}
export function paintOptCard(el) { const key = el.dataset.k; el.classList.toggle('mine', !!role && heart(key, role)); el.classList.toggle('both', heart(key, 'me') && heart(key, 'her')); }
/** Repaint every element bound to one mark key. */
export function paint(key) {
  const sel = CSS.escape(key);
  $$(`[data-k="${sel}"]`).forEach(el => paintEl(el, key));
  $$(`[data-ok="${sel}"]`).forEach(paintOpt);
}
export function paintAll(r) {
  $$('[data-k]', r).forEach(el => paintEl(el, el.dataset.k));
  $$('[data-ok]', r).forEach(paintOpt);
}

/* ================= fx ================= */
export function burst(btn) {
  if (RM.matches) return; const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, col = getComputedStyle(btn).color;
  for (let i = 0; i < 7; i++) { const p = document.createElement('i'); p.className = 'spark'; p.style.background = col; document.body.appendChild(p);
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2 + Math.random() * .3, d = 18 + Math.random() * 10;
    p.animate([{ transform: `translate(${cx - 3}px,${cy - 3}px) scale(1)`, opacity: 1 }, { transform: `translate(${cx - 3 + Math.cos(a) * d}px,${cy - 3 + Math.sin(a) * d}px) scale(.25)`, opacity: 0 }], { duration: 520 + Math.random() * 120, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove(); }
  btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
}
export function stampFx(key, anchor) {
  vib(14); const r = ITEM[key]; if (!r) return;
  const host = anchor && anchor.closest('.card,.sheet,.slot'); const smk = host && $('.smk', host);
  const box = (smk || anchor).getBoundingClientRect(); const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  if (RM.matches) { paint(key); return; }
  const fx = document.createElement('div'); fx.className = 'fx fx-st';
  fx.innerHTML = `${stampSVG(key, role, r.it, r.day)}<span class="fx-ripple" style="color:var(--${role})"></span>`;
  fx.style.transform = `translate(${cx}px,${cy}px)`; document.body.appendChild(fx);
  const svg = $('svg', fx), rp = $('.fx-ripple', fx);
  if (smk) smk.style.visibility = 'hidden';
  svg.animate([{ transform: 'scale(1.7) rotate(-24deg)', opacity: 0 }, { transform: 'scale(.92) rotate(-8deg)', opacity: 1, offset: .55 }, { transform: 'scale(1.03) rotate(-11deg)', opacity: 1, offset: .75 }, { transform: 'scale(1) rotate(-10deg)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'both' });
  rp.animate([{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(.7)', opacity: .4, offset: .5 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 720, easing: 'ease-out', fill: 'both' });
  if (host) setTimeout(() => { host.classList.remove('shake-card'); void host.offsetWidth; host.classList.add('shake-card'); }, 300);
  setTimeout(() => { fx.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = () => fx.remove(); if (smk) smk.style.visibility = ''; paint(key); }, 700);
}
