// board.js — journey hero: countdown / in the air / now & next / welcome home, plus to-do and presence (Lane B after CP1)
import { EV } from './contracts.js';
import { $, esc, ic, arr, hm, dDM, dEn, dur, parseISO, JST, CET, now, DAY, DAYS, TRIP, FLAT, DEP, ARR, HOME, nameOf } from './core.js';
import { role, other, countStamps, presence } from './marks.js';

const HERO_ART = `<svg viewBox="0 0 180 120" aria-hidden="true"><defs><radialGradient id="hsun" cx="40%" cy="36%" r="68%"><stop offset="0" style="stop-color:#ff9c7c"/><stop offset=".72" style="stop-color:var(--shu)"/></radialGradient><radialGradient id="hglow"><stop offset=".55" style="stop-color:var(--shu)" stop-opacity=".13"/><stop offset="1" style="stop-color:var(--shu)" stop-opacity="0"/></radialGradient></defs><circle cx="122" cy="44" r="52" fill="url(#hglow)"/><circle cx="122" cy="44" r="27" fill="url(#hsun)"/><path d="M46 119l46-41c5-4.4 8.6-6.4 13-6.4h7c4.4 0 8 2 13 6.4l53 41" style="fill:var(--surface);stroke:var(--ink3)" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M95 82l6 3.6 5.5-3.4 5.5 4 5.5-4 5.5 3.4 5-3" fill="none" style="stroke:var(--ink3)" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/></svg>`;

let root = null;
/** @param {HTMLElement} el  the board wrap (#board: contains #hero and #todo-slot) */
export function mount(el, ctx) { root = el; renderHero(); renderTodo(); }

/** @param {{type:string, detail:Object}} evt */
export function update(evt) {
  if (!root) return;
  if (evt.type === EV.TICK_SEC) tickHero(evt.detail.force);
  else if (evt.type === EV.PRESENCE || evt.type === EV.ROLE_CHANGE) renderPresence();
}

function renderHero() {
  const nights = Math.round((parseISO(TRIP.end) - parseISO(TRIP.start)) / 864e5);
  const route = [...new Set(DAYS.filter(d => d.city && d.city !== 'Munich').map(d => d.city))];
  const cities = DAYS.reduce((a, d) => { if (d.city && d.city !== 'Munich' && a[a.length - 1] !== d.city) a.push(d.city); return a; }, []);
  $('#hero', root).innerHTML = `<div class="hero-art" aria-hidden="true">${HERO_ART}</div>
   <div class="hero-l">
     <p class="eyebrow">Golden Week · ${esc(String(TRIP.start || '2027').slice(0, 4))}</p>
     <h1>${esc(TRIP.title || 'Japan')}</h1>
     <p class="cities">${cities.map(c => `<span>${esc(c)}</span>`).join(ic('arrow'))}</p>
     <p class="dates">${dDM(TRIP.start)} – ${dDM(TRIP.end)} · ${nights} nights · ${route.length} cities</p>
     <p class="presence" id="presence" hidden><b aria-hidden="true"></b><span></span></p>
   </div>
   <div class="hero-r" id="hero-live" aria-live="off"></div>`;
  heroMode = '';
  tickHero(true); renderPresence();
}
let heroMode = '';
function tickHero(force) {
  if (!TRIP) return;
  const t = now(), dep = DEP(), arrv = ARR(), home = HOME(), el = $('#hero-live'); if (!el) return;
  const mode = t < dep ? 'count' : t < arrv ? 'air' : t < home ? 'trip' : 'home';
  const f = arr(TRIP.flights)[0] || {};
  if (mode !== heroMode || force) { heroMode = mode;
    if (mode === 'count') el.innerHTML = `<div class="count"><p class="lbl"><b>Until take-off</b><span>· ${esc(f.no || '')} from ${esc((f.from && f.from.city) || 'Munich')} at ${hm(dep, CET)}</span></p>
      <div class="cd" role="timer" aria-label="Countdown to departure">${[['d', 'days'], ['h', 'hours'], ['m', 'minutes'], ['s', 'seconds']].map(([k, e]) => `<div><b id="cd-${k}">–</b><span>${e}</span></div>`).join('')}</div>
      <p class="clocks"><span>Munich<b id="ck-muc"></b></span><span>Tokyo<b id="ck-tyo"></b></span></p></div>`;
    else if (mode === 'air') el.innerHTML = `<div class="count"><p class="lbl"><b>In the air</b><span>· ${esc(f.no || '')} to ${esc((f.to && f.to.city) || 'Tokyo')}</span></p><div class="cd two"><div><b id="cd-h">–</b><span>hours</span></div><div><b id="cd-m">–</b><span>minutes</span></div></div><p class="clocks"><span>Lands ${hm(arrv, JST)} Japan time</span><span>Tokyo<b id="ck-tyo"></b></span></p></div>`;
    else if (mode === 'trip') el.innerHTML = `<div class="count"><p class="lbl"><b>Now &amp; next</b><span>· Japan time</span><span id="ck-tyo" style="color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums"></span></p><div class="nn" id="nn"></div></div>`;
    else el.innerHTML = `<div class="count"><p class="lbl"><b>Welcome home</b></p><p class="summary">${countStamps('me') + countStamps('her')} stamps in the book — see you on the next trip.</p><a class="btn shu" style="margin-top:12px" href="#stamps">${ic('stamp')}Open the stamp book</a></div>`;
  }
  const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
  set('ck-muc', hm(t, CET)); set('ck-tyo', hm(t, JST));
  if (mode === 'count' || mode === 'air') { const left = Math.max(0, (mode === 'count' ? dep : arrv) - t);
    set('cd-d', String(Math.floor(left / 864e5))); set('cd-h', String(Math.floor(left / 36e5) % 24).padStart(2, '0'));
    set('cd-m', String(Math.floor(left / 6e4) % 60).padStart(2, '0')); set('cd-s', String(Math.floor(left / 1e3) % 60).padStart(2, '0')); }
  if (mode === 'trip' && (force || Math.floor(t / 1e3) % 20 === 0)) renderNowNext(t);
}
function renderNowNext(t) {
  const el = $('#nn'); if (!el) return;
  const cur = FLAT.filter(x => x.st <= t && x.en > t).pop(), nxt = FLAT.find(x => x.st > t);
  const row = (x, lbl, cls, extra) => x ? `<button type="button" data-open="${esc(x.it.id)}"><span class="nk ${cls}">${lbl}</span><span><b>${esc(x.it.title)}</b><span>${esc(x.it.t || '')}${x.it.end ? '–' + esc(x.it.end) : ''}${x.it.area ? ' · ' + esc(x.it.area) : ''}</span></span>${extra || ic('chevr')}</button>` : '';
  el.innerHTML = (row(cur, 'Now', 'now') + row(nxt, 'Next', '', nxt ? `<span class="in">in ${dur(nxt.st - t)}</span>` : '')) || `<p class="summary">Free time — wander, the best way to see Japan.</p>`;
}
function renderTodo() {
  const todo = arr(TRIP.stays).filter(s => s.booked === false);
  $('#todo-slot', root).innerHTML = todo.map(s => `<a class="todo" href="#stays" data-stay="${esc(s.id)}"><span class="tdot" aria-hidden="true"></span><span><b>Book the ${esc(s.city)} hotel</b><span>${dDM(s.checkin)} – ${dDM(s.checkout)} · ${esc(s.nights || '')} nights · Golden Week fills up fast</span></span>${ic('chevr')}</a>`).join('');
}
function renderPresence() {
  const el = $('#presence'); if (!el) return; const o = role ? other(role) : null, p = o && presence(o);
  const on = p && p.at && Date.now() - p.at < 150000;
  el.hidden = !on; if (on) { const d = DAY[p.view]; $('span', el).textContent = `${nameOf(o)} is here now${d ? ' · looking at ' + dEn(d.date) : ''}`; }
}
setInterval(renderPresence, 30000);
