// views.js — Stays & flights, Stamp book, Know-how, Omikuji, who-picker (dialog + inline banner) (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, ic, str, arr, num, enc, RM, store, save, hash, rng, vib, hm, ymd, dp, dEn, dDM, dW, dur, MON, JST, CET, parseISO, now, kindOf, cityOf, stampable, mapsUrl, airportTz, flightTimes, nameOf, initial, toast, openDlg, closeDlg, LK, TRIP_ID, SCRATCH, TRIP, DAYS, ITEM } from './core.js';
import { role, setRole, stamp, countStamps, hubUrl } from './marks.js';
import { stampSVG, personGlyph } from './day.js';

import { mountOmikuji, setSound } from './delights.js';
let root = null, context, lastSync = 'off';
const contrastQuery=matchMedia('(prefers-contrast: more)');
const contrast=()=>document.documentElement.dataset.contrast || (contrastQuery.matches?'more':'normal');
function displayChanged(){
  const c=contrast(), btn=$('#sunlight'); if(btn)btn.setAttribute('aria-pressed',String(c==='more'));
  $('#meta-theme').content=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  context.bus.emit(EV.THEME_CHANGE,{theme:document.documentElement.dataset.theme,contrast:c});
}
/** @param {HTMLElement} el  main#main (contains #stays, #stamps, #info, #who-slot) */
export function mount(el, ctx) { root=el;context=ctx;contrastQuery.addEventListener('change',displayChanged);renderWhoBanner(); }

export function update(evt) {
  if (!root) return;
  const vis = id => !$('#v-' + id).hidden;
  switch (evt.type) {
    case EV.VIEW_SHOW: if (evt.detail.tab === 'stays') renderStays(); if (evt.detail.tab === 'stamps') renderStamps(); if (evt.detail.tab === 'info') renderInfo(); break;
    case EV.MARK_CHANGE: if (vis('stamps')) renderStamps(); break;
    case EV.ROLE_CHANGE: if (vis('info')) renderInfo(); if (vis('stamps')) renderStamps(); renderWhoBanner(); break;
    case EV.SYNC_STATUS: { lastSync = evt.detail.state; const l = $('#sync-line'); if (l) l.textContent = lastSync === 'live' ? 'Live — hearts and stamps sync with the other phone.' : 'Saved on this phone; will sync when online.'; break; }
  }
}

/* ================= stays & flights ================= */
function passHTML(f) {
  const a = f.from || {}, b = f.to || {}, { dep: ta, arr: tb } = flightTimes(f);
  const tzA = airportTz(a.code), tzB = airportTz(b.code);
  const lab = tz => tz === JST ? 'JST' : 'CEST', alt = tz => tz === JST ? CET : JST, altN = tz => tz === JST ? 'Munich' : 'Tokyo';
  const ap = (x, t, tz, cls) => `<div class="ap${cls || ''}"><b>${esc(x.code || '')}</b><span class="c">${esc(x.city || '')}</span><time>${isFinite(t) ? hm(t, tz) : ''}</time><small>${isFinite(t) ? dEn(ymd(t, tz)) + ' · ' + lab(tz) : ''}${x.terminal ? '<br>' + esc(x.terminal) : ''}</small>${isFinite(t) ? `<small class="alt">${hm(t, alt(tz))} in ${altN(tz)}${ymd(t, alt(tz)) !== ymd(t, tz) ? ' (' + dEn(ymd(t, alt(tz))).split(' ').slice(0, 1) + ')' : ''}</small>` : ''}</div>`;
  return `<article class="pass" id="fl-${esc(f.id || f.no)}">
    <div class="pass-top"><span>${esc(f.airline || '')}</span><b>${esc(f.no || '')}</b></div>
    <div class="pass-r">${ap(a, ta, tzA)}<div class="pass-mid"><span class="pl">${ic('plane', 'f')}</span><span>${isFinite(ta) && isFinite(tb) ? dur(tb - ta).replace(' min', 'm').replace(' h', 'h') : ''}</span></div>${ap(b, tb, tzB, ' to')}</div>
    ${f.cabin || f.aircraft || f.bags ? `<div class="pass-cut" aria-hidden="true"></div><dl>${f.cabin ? `<div><dt>Cabin</dt><dd>${esc(f.cabin)}</dd></div>` : ''}${f.aircraft ? `<div><dt>Aircraft</dt><dd>${esc(f.aircraft)}</dd></div>` : ''}${f.bags ? `<div style="grid-column:1/-1"><dt>Bags</dt><dd>${esc(f.bags)}</dd></div>` : ''}</dl>` : ''}
   </article>`;
}
function stayHTML(s) {
  const c = cityOf(s.city), q = num(s.lat) && num(s.lng) ? `${s.lat},${s.lng}` : [s.name, s.address].filter(Boolean).join(', ');
  const dates = (a, b) => `<div class="sd"><div><small>Check-in</small><b>${dDM(s.checkin)}</b><span>${dW(s.checkin)}${a || ''}</span></div><div class="ar">${ic('arrow')}</div><div><small>Check-out</small><b>${dDM(s.checkout)}</b><span>${dW(s.checkout)}${b || ''}</span></div></div>`;
  if (s.booked === false) {
    const areas = arr(s.areaOptions);
    const ss = enc(s.city || 'Tokyo');
    return `<article class="stay unbooked" id="stay-${esc(s.id)}" style="--c:var(${c.v})">
     <p class="eyebrow"><i class="cdot" aria-hidden="true"></i>${esc(s.city)} · ${esc(s.nights || '')} nights<span class="pill todo-p" style="margin-left:auto">To book</span></p><h3>${esc(s.city)} hotel</h3>
     ${dates()}
     ${s.todo ? `<p class="todo-txt">${esc(str(s.todo))}</p>` : ''}
     ${areas.length ? `<div class="areas">${areas.map(a => { const n = typeof a === 'string' ? a : (a.name || a.title || a.area || ''); const w = typeof a === 'object' ? (a.why || a.about || a.note || '') : ''; const aq = typeof a === 'object' && num(a.lat) && num(a.lng) ? `hotels near ${a.lat},${a.lng}` : `hotels in ${n}, ${s.city}`; return `<a class="area" href="${mapsUrl(aq)}" target="_blank" rel="noopener">${ic('pin')}<span><b>${esc(n)}</b>${w ? `<span>${esc(str(w))}</span>` : ''}</span></a>`; }).join('')}</div>` : ''}
     <div class="sacts"><a class="lk" href="https://www.booking.com/searchresults.html?ss=${ss}&checkin=${esc(s.checkin)}&checkout=${esc(s.checkout)}&group_adults=2&no_rooms=1" target="_blank" rel="noopener">${ic('search')}Search Booking.com</a><a class="lk" href="${mapsUrl('hotels in ' + (s.city || 'Tokyo'))}" target="_blank" rel="noopener">${ic('pin')}Hotels on the map</a></div>
    </article>`;
  }
  let cancel = '';
  if (s.freeCancelUntil) { const u = parseISO(s.freeCancelUntil), left = Math.ceil((u - now()) / 864e5), dt = dEn(ymd(u, JST));
    cancel = left < 0 ? `<p class="srow cancel past">${ic('cal')}Free cancellation ended ${dt}</p>` : `<p class="srow cancel${left <= 14 ? ' soon' : ''}">${ic(left <= 14 ? 'warn' : 'check')}Free cancellation until ${dt}${left <= 60 ? ` · ${left} day${left === 1 ? '' : 's'} left` : ''}</p>`; }
  return `<article class="stay" id="stay-${esc(s.id)}" style="--c:var(${c.v})">
    <p class="eyebrow"><i class="cdot" aria-hidden="true"></i>${esc(s.city)} · ${esc(s.nights || '')} nights</p><h3>${esc(s.name)}</h3>${s.ja ? `<p class="ja" lang="ja">${esc(s.ja)}</p>` : ''}
    ${dates(s.checkinFrom ? ` · from ${esc(s.checkinFrom)}` : '', s.checkoutBy ? ` · by ${esc(s.checkoutBy)}` : '')}
    ${s.room ? `<p class="srow">${ic('bed')}${esc(s.room)}</p>` : ''}${cancel}${s.pay ? `<p class="srow">${ic('yen')}${esc(s.pay)}</p>` : ''}${s.address ? `<p class="srow">${ic('pin')}${esc(s.address)}</p>` : ''}
    <div class="sacts"><a class="lk" href="${mapsUrl(q)}" target="_blank" rel="noopener">${ic('pin')}Map</a>${s.phone ? `<a class="lk" href="tel:${esc(String(s.phone).replace(/[^\d+]/g, ''))}">${ic('phone')}${esc(s.phone)}</a>` : ''}</div>
   </article>`;
}
export function renderStays() {
  const fl = arr(TRIP.flights), st = arr(TRIP.stays).slice().sort((a, b) => String(a.checkin).localeCompare(String(b.checkin)));
  const li = (html, c) => `<li style="--lc:var(${c})">${html}</li>`;
  $('#stays').innerHTML = `<header class="vh"><p class="eyebrow">Stays &amp; flights</p><h2>Where we sleep</h2><p>${st.length} stays · ${fl.length} flights · ${st.reduce((a, s) => a + (+s.nights || 0), 0)} nights in Japan. Flight times shown in Munich and Tokyo time.</p></header>
   <ol class="legs">${fl[0] ? li(passHTML(fl[0]), '--ai') : ''}${st.map(s => li(stayHTML(s), cityOf(s.city).v)).join('')}${fl.length > 1 ? fl.slice(1).map(f => li(passHTML(f), '--ai')).join('') : ''}</ol>`;
}

/* ================= stamp book ================= */
export function renderStamps() {
  const runs = []; DAYS.forEach(d => { const its = d.items.filter(stampable); const l = runs[runs.length - 1]; if (l && l.city === d.city) l.list.push(...its.map(it => ({ it, d }))); else runs.push({ city: d.city, list: its.map(it => ({ it, d })) }); });
  const total = Object.keys(ITEM).filter(k => stampable(ITEM[k].it)).length, me = countStamps('me'), her = countStamps('her');
  const both = Object.keys(ITEM).filter(k => stamp(k, 'me') && stamp(k, 'her')).length, any = Object.keys(ITEM).filter(k => stamp(k, 'me') || stamp(k, 'her')).length;
  $('#stamps').innerHTML = `<header class="vh"><p class="eyebrow">Stamp book</p><h2>Collected stamps</h2><p>Tap <b>Stamp</b> on a stop once you've been there. ${personGlyph('me')} ${esc(nameOf('me'))} stamps in pink; ${personGlyph('her')} ${esc(nameOf('her'))} in teal.</p></header>
   <div class="sbook-stats"><div class="me"><b>${me}</b><span>● ${esc(nameOf('me'))}</span></div><div class="her"><b>${her}</b><span>◆ ${esc(nameOf('her'))}</span></div><div><b>${both}</b><span>Together</span></div></div>
   <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${any}" aria-label="Stops visited"><i style="width:${total ? Math.round(any / total * 100) : 0}%"></i></div>
   ${total ? runs.filter(r => r.list.length).map(r => { const c = cityOf(r.city), done = r.list.filter(({ it }) => stamp(it.id, 'me') || stamp(it.id, 'her')).length; return `<section class="spread" style="--c:var(${c.v})"><h3 class="spread-h"><i class="cdot" aria-hidden="true"></i>${c.tz ? 'Departure · ' : ''}${esc(r.city)}<small>${done} / ${r.list.length}</small></h3><div class="slots">${r.list.map(({ it, d }) => { const sm = stamp(it.id, 'me'), sh = stamp(it.id, 'her'); return `<button type="button" class="slot" data-open="${esc(it.id)}" aria-label="${esc(it.title)} — ${sm || sh ? 'stamped' : 'not yet visited'}"><span class="ss">${sm || sh ? (sm ? stampSVG(it.id, 'me', it, d) : '') + (sh ? stampSVG(it.id, 'her', it, d) : '') : `<span class="empty">${ic(kindOf(it).ic)}</span>`}</span><b>${esc(it.title)}</b><small>${dp(d.date).d} ${MON[dp(d.date).m - 1]}</small></button>`; }).join('')}</div></section>`; }).join('') : `<div class="blank"><b>Nothing to stamp yet</b><p>Stamp slots appear as soon as the itinerary is written.</p></div>`}`;
}

/* ================= info ================= */
export function renderInfo() {
  const info = arr(TRIP.info).filter(x => x && x.title), half = Math.ceil(info.length / 2);
  const body = b => arr(b).map(p => String(p).split(/\n{2,}/).map(x => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('')).join('');
  const item = (x, i) => `<details class="info"${i === 0 ? ' open' : ''}><summary><span class="ic" aria-hidden="true">${esc(x.icon || '•')}</span><b>${esc(x.title)}</b>${ic('chev')}</summary><div class="bd">${body(x.body)}${arr(x.tips).length ? `<ul class="tips">${arr(x.tips).map(t => `<li>${esc(str(t))}</li>`).join('')}</ul>` : ''}</div></details>`;
  $('#info').innerHTML = `<header class="vh"><p class="eyebrow">Know before you go</p><h2>The essentials</h2><p>The small things that make Japan smooth — money, trains, manners, Golden Week.</p></header>
   ${info.length ? `<div class="info-cols"><div class="info-list">${info.slice(0, half).map(item).join('')}</div><div class="info-list">${info.slice(half).map((x, i) => item(x, i + half)).join('')}</div></div>` : `<div class="blank"><b>Coming soon</b><p>Practical notes are being written.</p></div>`}
   <div class="cards2">
     <div class="panel"><h3>${ic('sun')}Display &amp; sound</h3><p>Stronger contrast outdoors. Station chimes play only when you choose.</p><div class="display-actions"><button class="btn" id="sunlight" type="button" aria-pressed="${contrast()==='more'}">Sunlight</button><button class="btn" id="sound-setting" type="button" aria-pressed="${store('jp27-sound',false)===true}">Station sound</button></div></div>
     <div class="panel"><h3>${ic('fortune')}Omikuji · today's fortune</h3><p>Shrines sell paper fortunes for ¥100–200. Ours is free: one draw per person per day.</p><div style="margin-top:14px"><button type="button" class="btn shu" data-omikuji="1">Draw a fortune</button></div></div>
     <div class="panel"><h3><span class="pseal ${role || 'none'}" aria-hidden="true">${role ? personGlyph(role) : '?'}</span>${role ? `You are ${esc(nameOf(role))}` : 'Who are you?'}</h3><p id="sync-line">${lastSync === 'live' ? 'Live — hearts and stamps sync with the other phone.' : 'Hearts and stamps sync between both phones.'}</p><div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-who="1">${ic('swap')}Switch person</button><a class="btn" id="hub2" href="../">${ic('back')}All trips</a></div></div>
   </div>`;
  $('#hub2').href = hubUrl();
  $('#sunlight').onclick=()=>{const c=contrast()==='more'?'normal':'more'; save('jp27-contrast',c);document.documentElement.dataset.contrast=c;displayChanged();};
  $('#sound-setting').onclick=e=>{const b=e.currentTarget;b.setAttribute('aria-pressed',String(setSound(b.getAttribute('aria-pressed')!=='true')));};
}

/* ================= omikuji ================= */
export function openOmikuji() {
  const dl=$('#omikuji');mountOmikuji(dl,context);openDlg(dl);
}

/* ================= who am I ================= */
const pickRole = w => { setRole(w); toast(`Hi ${esc(nameOf(w))} — your ink is ${w === 'me' ? '● pink' : '◆ teal'}.`, w); };
export function openWho() {
  const dl = $('#whodlg'), on = lastSync;
  dl.innerHTML = `<button type="button" class="ib sh-close" aria-label="Close">${ic('close')}</button><p class="eyebrow">Welcome</p><h2 id="who-title">Who's holding this phone?</h2><p class="sub">Your hearts and stamps are inked in your colour and synced to the other phone.</p>
   <div class="picks">${['me', 'her'].map(w => `<button type="button" class="pick" data-role="${w}" aria-pressed="${role === w}"><span class="pseal ${w}" aria-hidden="true">${personGlyph(w)}</span><b>${esc(nameOf(w))}</b><small>${w === 'me' ? 'Pink ink' : 'Teal ink'}</small></button>`).join('')}</div>
   <div class="kv"><div><span>Sync</span><b>${on === 'live' ? 'Live' : on === 'wait' ? 'Connecting…' : on === 'err' ? 'Offline — saved on this phone' : 'Local only'}</b></div>${SCRATCH ? `<div><span>Test doc</span><b>${esc(TRIP_ID)}</b></div>` : ''}</div>
   ${role ? '' : `<button type="button" class="linkbtn" id="who-skip">Just looking</button>`}`;
  openDlg(dl);
  $('.sh-close', dl).onclick = () => closeDlg(dl);
  $$('.pick', dl).forEach(b => b.onclick = () => { closeDlg(dl); pickRole(b.dataset.role); });
  const sk = $('#who-skip', dl); if (sk) sk.onclick = () => closeDlg(dl);
}
/** true if a role is set; otherwise opens the who-dialog (user-initiated actions only). */
export const needRole = () => { if (role) return true; openWho(); return false; };

const LATER = 'jp27-who-later';
/** Non-blocking inline "Who's this phone?" banner, shown while no role is set (never a modal at boot). */
function renderWhoBanner() {
  const slot = $('#who-slot'); if (!slot) return;
  let later = false; try { later = sessionStorage.getItem(LATER) === '1'; } catch (e) {}
  if (role || later) { slot.innerHTML = ''; slot.hidden = true; return; }
  slot.hidden = false;
  slot.innerHTML = `<section class="who-banner" aria-label="Who is using this phone">
    <p><b>Who's here?</b></p>
    <div class="who-btns">${['me', 'her'].map(w => `<button type="button" class="who-chip ${w}" data-pick-role="${w}"><span class="pseal ${w}" aria-hidden="true">${personGlyph(w)}</span>${esc(nameOf(w))}</button>`).join('')}</div>
    <button type="button" class="ib who-later" aria-label="Just looking — hide">${ic('close')}</button></section>`;
  $$('[data-pick-role]', slot).forEach(b => b.onclick = () => pickRole(b.dataset.pickRole));
  $('.who-later', slot).onclick = () => { try { sessionStorage.setItem(LATER, '1'); } catch (e) {} renderWhoBanner(); };
}
