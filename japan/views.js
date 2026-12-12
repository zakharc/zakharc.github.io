// views.js — Stays & flights, Stamp book, Know-how, Omikuji, who-picker (dialog + inline banner) (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, ic, str, arr, num, enc, RM, store, save, hash, rng, vib, hm, ymd, dp, dEn, dDM, dW, dur, MON, JST, CET, parseISO, now, kindOf, cityOf, stampable, mapsUrl, airportTz, flightTimes, nameOf, initial, toast, openDlg, closeDlg, LK, TRIP_ID, SCRATCH, TRIP, DAYS, ITEM } from './core.js';
import { role, setRole, stamp, countStamps, hubUrl } from './marks.js';
import { stampSVG, personGlyph, stationBadge, stationPlace, unresolvedVotes, voteRow, voteStatus, paintVotes, afterStampHold } from './day.js';

import { mountOmikuji, setSound } from './delights.js';
import { openStampBook, closeStampBook } from './stampbook.js';
import { mountWelcome, displayName } from './welcome.js';
import { openReview, openSummary, resolveRoles, rolesFor, effectivePlan } from './review.js';
let root = null, context, lastSync = 'off';
const contrastQuery=matchMedia('(prefers-contrast: more)');
const contrast=()=>document.documentElement.dataset.contrast || (contrastQuery.matches?'more':'normal');
function displayChanged(){
  const c=contrast(), btn=$('#sunlight'); if(btn)btn.setAttribute('aria-pressed',String(c==='more'));
  $('#meta-theme').content=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  context.bus.emit(EV.THEME_CHANGE,{theme:document.documentElement.dataset.theme,contrast:c});
}
/** @param {HTMLElement} el  main#main (contains #stays, #stamps, #info, #who-slot) */
export function mount(el, ctx) { root=el;context=ctx;$('#btn-who')?.setAttribute('title','Traveller menu');$('#btn-who')?.setAttribute('aria-haspopup','dialog');contrastQuery.addEventListener('change',displayChanged);renderWhoBanner();mountJourneyTools();mountBookLink();mountReviewEntry(ctx);if(!ctx.play?.welcome)void mountWelcome(ctx); }

export function update(evt) {
  if (!root) return;
  const vis = id => !$('#v-' + id).hidden;
  if(['review:change','approve:change','plan:change','names:change',EV.MARK_CHANGE,EV.ROLE_CHANGE].includes(evt.type))queueReviewEntry();
  if(evt.type==='plan:change'){queueVotes();if(vis('stamps'))renderStamps();if(searchDialog?.open)renderSearch();}
  switch (evt.type) {
    case EV.VIEW_SHOW: if(evt.detail.tab!=='stamps')closeStampBook();if(evt.detail.tab==='stays')renderStays();if(evt.detail.tab==='stamps'){renderStamps();if(requestedBook){requestedBook=false;showBook();}}if(evt.detail.tab==='info')renderInfo();break;
    case EV.MARK_CHANGE: if(vis('stamps')&&evt.detail.kind==='stamps')renderStamps(); if(['picks','hearts'].includes(evt.detail.kind)) queueVotes();if(searchDialog?.open && filters.has('ours'))renderSearch();break;
    case EV.TICK_MIN: if(searchDialog?.open && (filters.has('open-now')||filters.has('today')))renderSearch();break;
    case EV.ROLE_CHANGE: queueVotes();if (vis('info')) renderInfo(); if (vis('stamps')) renderStamps(); renderWhoBanner(); break;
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
function stayTips(raw) {
  const tips = arr(raw).map(str).map(t => t.trim()).filter(Boolean);
  if (!tips.length) return '';
  const list = rows => `<ul class="stay-tips-list">${rows.map(t => `<li class="pill">${esc(t)}</li>`).join('')}</ul>`;
  const extra = tips.slice(3);
  return `<section class="stay-tips"><h4>${ic('info')}Stay tips</h4>${list(tips.slice(0, 3))}${extra.length ? `<details><summary>${extra.length} more ${extra.length === 1 ? 'tip' : 'tips'}${ic('chev')}</summary>${list(extra)}</details>` : ''}</section>`;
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
     ${stayTips(s.tips)}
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
    ${stayTips(s.tips)}
    <div class="sacts"><a class="lk" href="${mapsUrl(q)}" target="_blank" rel="noopener">${ic('pin')}Map</a><button type="button" class="lk" data-jbig="stay:${esc(s.id)}">${ic('taxi')}Show driver</button>${s.phone ? `<a class="lk" href="tel:${esc(String(s.phone).replace(/[^\d+]/g, ''))}">${ic('phone')}${esc(s.phone)}</a>` : ''}</div>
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
  const plan=effectivePlan(context),runs=[];plan.days.forEach(d => { const its = d.items.filter(stampable); const l = runs[runs.length - 1]; if (l && l.city === d.city) l.list.push(...its.map(it => ({ it, d }))); else runs.push({ city: d.city, list: its.map(it => ({ it, d })) }); });
  const keys=Object.keys(plan.itemById).filter(k=>stampable(plan.itemById[k].it)),total=keys.length,me=keys.filter(k=>stamp(k,'me')).length,her=keys.filter(k=>stamp(k,'her')).length;
  const both = Object.keys(plan.itemById).filter(k => stamp(k, 'me') && stamp(k, 'her')).length, any = Object.keys(plan.itemById).filter(k => stamp(k, 'me') || stamp(k, 'her')).length;
  $('#stamps').innerHTML = `<header class="vh"><p class="eyebrow">Stamp book</p><h2>Collected stamps</h2><p>Hold <b>Stamp</b>, then release. Enter or Space stamps immediately; scrolling never does. ${personGlyph('me')} ${esc(nameOf('me'))} stamps in pink; ${personGlyph('her')} ${esc(nameOf('her'))} in teal.</p></header>
   <button class="btn btn-go eki-launch" type="button" data-open-book>${ic('book')}Open stamp book</button><div class="sbook-stats"><div class="me"><b>${me}</b><span>● ${esc(nameOf('me'))}</span></div><div class="her"><b>${her}</b><span>◆ ${esc(nameOf('her'))}</span></div><div><b>${both}</b><span>Together</span></div></div>
   <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${any}" aria-label="Stops visited"><i style="width:${total ? Math.round(any / total * 100) : 0}%"></i></div>
   ${total ? runs.filter(r => r.list.length).map(r => { const c = cityOf(r.city), done = r.list.filter(({ it }) => stamp(it.id, 'me') || stamp(it.id, 'her')).length; return `<section class="spread" style="--c:var(${c.v})"><h3 class="spread-h"><i class="cdot" aria-hidden="true"></i>${c.tz ? 'Departure · ' : ''}${esc(r.city)}<small>${done} / ${r.list.length}</small></h3><div class="slots">${r.list.map(({ it, d }) => { const sm = stamp(it.id, 'me'), sh = stamp(it.id, 'her'); return `<button type="button" class="slot" data-open="${esc(it.id)}"><span class="ss">${sm || sh ? (sm ? stampSVG(it.id, 'me', it, d) : '') + (sh ? stampSVG(it.id, 'her', it, d) : '') : `<span class="empty">${ic(kindOf(it).ic)}</span>`}</span><b>${esc(it.title)}</b><small>${dp(d.date).d} ${MON[dp(d.date).m - 1]}</small><span class="sr"> · ${sm||sh?'stamped':'not yet visited'}</span></button>`; }).join('')}</div></section>`; }).join('') : `<div class="blank"><b>Nothing to stamp yet</b><p>Stamp slots appear as soon as the itinerary is written.</p></div>`}`;
}

let requestedBook=false, bookOff=null;
function mountBookLink(){
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const trigger=e.target.closest('a[href="#stamps"],[data-open-book]');if(!trigger)return;
    if(trigger.matches('[data-open-book]')||!$('#v-stamps').hidden){e.preventDefault();showBook();}else requestedBook=true;
  });
}
function showBook(){
  if($('.sb-overlay'))return;
  const active=$('.wf-stop[aria-current=step]'),d=context.T.days[Number(active?.dataset.index)] || context.core.getBoard(now()).day;
  const city=d?stationPlace(d).replace(' / ',' & '):undefined;
  // The book may be browsed as a guest. Never silently assign the first person's marks.
  const guardedMarks={get role(){return role;},stamp:context.marks.stamp,toggle:(kind,key)=>{
    return afterStampHold(key,deferred=>{
      if(!role){queueMicrotask(()=>{closeStampBook();bookOff?.();openWho();});return false;}
      const rect=$(`.sb-overlay [data-key="${CSS.escape(key)}"]`)?.getBoundingClientRect();const on=context.marks.toggle(kind,key);
      if(deferred&&on)context.bus.emit(EV.STAMP_PRESS,{key,rect});return on;
    });
  }};
  const prior=document.activeElement;
  const focusOff=context.bus.on(EV.MARK_CHANGE,d=>{const e=document.activeElement;if(d.kind!=='stamps'||!e?.closest('.sb-overlay')||!e.dataset.key)return;
    const k=e.dataset.key;queueMicrotask(()=>{if(!e.isConnected&&document.activeElement===document.body)$(`.sb-overlay [data-key="${CSS.escape(k)}"]`)?.focus({preventScroll:true});});});
  openStampBook({...context,T:effectivePlan(context),marks:guardedMarks},{city});const overlay=$('.sb-overlay');if(!overlay){focusOff();return;}
  const behind=[$('.skip'),$('.hdr'),$('#tabs'),$('#main')].filter(e=>e&&!e.inert);behind.forEach(e=>e.inert=true);
  const trap=e=>{if(e.key!=='Tab'||$('dialog[open]'))return;const buttons=$$('button:not(:disabled)',overlay),first=buttons[0],last=buttons.at(-1),focused=document.activeElement;
    if(e.shiftKey&&(focused===first||!overlay.contains(focused))){e.preventDefault();last?.focus();}else if(!e.shiftKey&&(focused===last||!overlay.contains(focused))){e.preventDefault();first?.focus();}};
  document.addEventListener('keydown',trap);const watch=new MutationObserver(()=>{if(!overlay.isConnected)release();});watch.observe(document.body,{childList:true});
  const release=()=>{focusOff();watch.disconnect();document.removeEventListener('keydown',trap);behind.forEach(e=>e.inert=false);bookOff=null;
    if(!document.activeElement||document.activeElement===document.body){const back=prior?.isConnected&&prior.getClientRects().length?prior:$('#tabs [aria-current=page]');back?.focus({preventScroll:true});}};
  bookOff=release;
}

/* ================= info ================= */
export function renderInfo() {
  const info = arr(TRIP.info).filter(x => x && x.title), half = Math.ceil(info.length / 2);
  const body = b => arr(b).map(p => String(p).split(/\n{2,}/).map(x => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('')).join('');
  const item = (x, i) => `<details class="info" id="know-${esc(x.id)}"${i === 0 ? ' open' : ''}><summary><span class="ic" aria-hidden="true">${esc(x.icon || '•')}</span><b>${esc(x.title)}</b>${ic('chev')}</summary><div class="bd">${body(x.body)}${arr(x.tips).length ? `<ul class="tips">${arr(x.tips).map(t => `<li>${esc(str(t))}</li>`).join('')}</ul>` : ''}</div></details>`;
  $('#info').innerHTML = `<header class="vh"><p class="eyebrow">Know before you go</p><h2>The essentials</h2><p>The small things that make Japan smooth — money, trains, manners, Golden Week.</p></header>
   ${info.length ? `<div class="info-cols"><div class="info-list">${info.slice(0, half).map(item).join('')}</div><div class="info-list">${info.slice(half).map((x, i) => item(x, i + half)).join('')}</div></div>` : `<div class="blank"><b>Coming soon</b><p>Practical notes are being written.</p></div>`}
   <div class="cards2">
     <div class="panel"><h3>${ic('heart')}Plan together</h3><p>Review one stop at a time, then share your chosen itinerary.</p><div class="display-actions"><button type="button" class="btn" data-review-entry>Review the plan</button><button type="button" class="btn" data-summary-entry>Journey summary</button></div></div>
     <div class="panel"><h3>${ic('sun')}Display &amp; sound</h3><p>Stronger contrast outdoors. Station chimes play only when you choose.</p><div class="display-actions"><button class="btn" id="sunlight" type="button" aria-pressed="${contrast()==='more'}">Sunlight</button><button class="btn" id="sound-setting" type="button" aria-pressed="${store('jp27-sound',false)===true}">Station sound</button><button type="button" class="btn" id="replay-intro">Replay intro</button></div></div>
     <div class="panel"><h3>${ic('fortune')}Omikuji · today's fortune</h3><p>Shrines sell paper fortunes for ¥100–200. Ours is free: one draw per person per day.</p><div style="margin-top:14px"><button type="button" class="btn shu" data-omikuji="1">Draw a fortune</button></div></div>
     <div class="panel"><h3><span class="pseal ${role || 'none'}" aria-hidden="true">${role ? personGlyph(role) : '?'}</span>${role ? `You are ${esc(nameOf(role))}` : 'Who are you?'}</h3><p id="sync-line">${lastSync === 'live' ? 'Live — hearts and stamps sync with the other phone.' : 'Hearts and stamps sync between both phones.'}</p><div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-who="1">${ic('swap')}Switch person</button><a class="btn" id="hub2" href="../">${ic('back')}All trips</a></div></div>
   </div>`;
  $('#hub2').href = hubUrl();
  $('#replay-intro').onclick=()=>mountWelcome(context,{replay:true});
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
  dl.innerHTML = `<button type="button" class="ib sh-close" aria-label="Close">${ic('close')}</button><p class="eyebrow">Journey menu</p><h2 id="who-title">${role?'Traveller menu':"Who’s holding this phone?"}</h2><p class="sub">Your hearts and stamps are inked in your colour and synced to the other phone.</p>
   <div class="picks">${['me', 'her'].map(w => `<button type="button" class="pick" data-role="${w}" aria-pressed="${role === w}"><span class="pseal ${w}" aria-hidden="true">${personGlyph(w)}</span><b>${esc(nameOf(w))}</b><small>${w === 'me' ? 'Pink ink' : 'Teal ink'}</small></button>`).join('')}</div>
   <nav class="traveller-tools" aria-label="Journey menu"><button type="button" class="btn" data-menu-tool="review">Review the plan</button><button type="button" class="btn" data-menu-tool="summary">Journey summary</button><button type="button" class="btn" data-menu-tool="replay">Replay intro</button>${context?.play?.game && $('#btn-play') && !$('#btn-play').hidden?'<button type="button" class="btn" data-menu-tool="game">Play the game</button>':''}</nav>
   <div class="kv"><div><span>Sync</span><b>${on === 'live' ? 'Live' : on === 'wait' ? 'Connecting…' : on === 'err' ? 'Offline — saved on this phone' : 'Local only'}</b></div>${SCRATCH ? `<div><span>Test doc</span><b>${esc(TRIP_ID)}</b></div>` : ''}</div>
   ${role ? '' : `<button type="button" class="linkbtn" id="who-skip">Just looking</button>`}`;
  openDlg(dl);
  $('.sh-close', dl).onclick = () => closeDlg(dl);
  $$('.pick', dl).forEach(b => b.onclick = () => { closeDlg(dl); pickRole(b.dataset.role); });
  $$('[data-menu-tool]',dl).forEach(b=>b.onclick=()=>{const action=b.dataset.menuTool;closeDlg(dl);if(action==='review')void openReview(context);else if(action==='summary')void openSummary(context);else if(action==='replay')void mountWelcome(context,{replay:true});else if(action==='game')void context.play.game();});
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
  if(context&&!['inair','trip'].includes(context.core.getBoard(now()).phase)){
    slot.innerHTML=`<section class="who-banner" aria-label="Choose your traveller"><p><b>Two travellers, one plan.</b></p><button type="button" class="btn" data-choose-player>Choose player</button><button type="button" class="ib who-later" aria-label="Just looking — hide">${ic('close')}</button></section>`;
    slot.querySelector('[data-choose-player]').onclick=()=>mountWelcome(context,{replay:true,selectOnly:true});slot.querySelector('.who-later').onclick=()=>{try{sessionStorage.setItem(LATER,'1');}catch{}renderWhoBanner();};return;
  }
  slot.innerHTML = `<section class="who-banner" aria-label="Who is using this phone">
    <p><b>Who's here?</b></p>
    <div class="who-btns">${['me', 'her'].map(w => `<button type="button" class="who-chip ${w}" data-pick-role="${w}"><span class="pseal ${w}" aria-hidden="true">${personGlyph(w)}</span>${esc(nameOf(w))}</button>`).join('')}</div>
    <button type="button" class="ib who-later" aria-label="Just looking — hide">${ic('close')}</button></section>`;
  $$('[data-pick-role]', slot).forEach(b => b.onclick = () => pickRole(b.dataset.pickRole));
  $('.who-later', slot).onclick = () => { try { sessionStorage.setItem(LATER, '1'); } catch (e) {} renderWhoBanner(); };
}

/* Search and decisions use native modal dialogs; the shell remains owned by the router. */
let searchDialog, decisionsDialog, decideButton, refreshQueued=false, results=[], filters=new Set();
const RECENT='jp27-recent', TYPES={day:'Days',item:'Stops',option:'Options',stay:'Stays',info:'Know-how'};
const FILTER_LABELS={'open-now':'Open now',ours:'♥ Ours',food:'Food',today:'Today'};
function utilityDialog(id,title,layout){
  const d=document.createElement('dialog');d.id=id;d.className=layout;d.setAttribute('aria-labelledby',id+'-title');document.body.append(d);
  d.innerHTML=`<div class="utility-inner"><header class="utility-top"><div><p class="eyebrow">Japan · Journey tools</p><h2 id="${id}-title">${title}</h2></div><button class="ib" type="button" data-dismiss aria-label="Close ${title.toLowerCase()}">${ic('close')}</button></header><div class="utility-content"></div></div>`;
  d.addEventListener('click',e=>{if(e.target===d || e.target.closest('[data-dismiss]'))closeDlg(d);});
  d.addEventListener('close',()=>{if(!$('dialog[open]'))document.documentElement.classList.remove('lock');});return d;
}
function mountJourneyTools(){
  const header=$('.hdr-act'), launch=$('#btn-search') || document.createElement('button');launch.type='button';launch.id='btn-search';launch.className='ib';launch.innerHTML=ic('search');launch.setAttribute('aria-label','Search the trip');launch.setAttribute('aria-haspopup','dialog');if(!launch.isConnected)header.prepend(launch);
  searchDialog=utilityDialog('trip-search','Search the trip','tool-search');decisionsDialog=utilityDialog('trip-decisions','To decide','tool-drawer');
  decideButton=document.createElement('button');decideButton.type='button';decideButton.className='decision-entry';decideButton.setAttribute('aria-haspopup','dialog');$('#board').append(decideButton);
  decideButton.onclick=()=>{renderDecisions(true);openDlg(decisionsDialog);};launch.onclick=openSearch;
  const sc=$('.utility-content',searchDialog);
  sc.innerHTML=`<label class="search-box">${ic('search')}<input type="search" id="trip-query" aria-label="Search by place, day or station" placeholder="Place, day or station" autocomplete="off" enterkeyhint="search" autofocus></label>
    <div class="search-filters" aria-label="Search filters">${Object.entries(FILTER_LABELS).map(([k,t])=>`<button type="button" data-filter="${k}" aria-pressed="false">${t}</button>`).join('')}</div><p class="sr" role="status" id="search-count"></p><div class="tool-results" id="search-results"></div>`;
  $('#trip-query').addEventListener('input',()=>renderSearch());
  searchDialog.addEventListener('click',e=>{const f=e.target.closest('[data-filter]'),hit=e.target.closest('[data-hit]'),recent=e.target.closest('[data-term]');
    if(f){const k=f.dataset.filter;if(filters.has(k))filters.delete(k);else filters.add(k);f.setAttribute('aria-pressed',String(filters.has(k)));renderSearch();}
    if(hit)openResult(results[Number(hit.dataset.hit)]);
    if(recent){$('#trip-query').value=recent.dataset.term;renderSearch();$('#trip-query').focus();}
  });
  searchDialog.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeDlg(searchDialog);return;}const hits=$$('[data-hit]',searchDialog),index=hits.indexOf(document.activeElement),input=$('#trip-query');
    if(e.key==='ArrowDown'&&(e.target===input||index>=0)&&hits.length){e.preventDefault();hits[Math.min(index+1,hits.length-1)].focus();}
    if(e.key==='ArrowUp'&&index>=0){e.preventDefault();(hits[index-1]||input).focus();}
    if(e.key==='Enter'&&e.target===input&&hits[0]){e.preventDefault();hits[0].click();}
  });
  document.addEventListener('click',e=>{const b=e.target.closest('[data-pick]');if(!b)return;e.preventDefault();if(!needRole())return;
    const id=b.closest('[data-owner]')?.dataset.owner, it=effectivePlan(context).itemById[id]?.it;
    if(!it?.options.some(o=>context.core.optKey(it,o)===b.dataset.pick))return;
    context.marks.pick(id,context.marks.pickOf(id,role)===b.dataset.pick?null:b.dataset.pick);
  });
  document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!$('dialog[open]')&&!$('.sb-overlay')){e.preventDefault();openSearch();}});
  queueVotes();
}
function queueVotes(){if(refreshQueued)return;refreshQueued=true;queueMicrotask(()=>{refreshQueued=false;const rows=unresolvedVotes();
  if(decideButton)decideButton.innerHTML=`${ic('route')}<span>To decide (${rows.length})</span>${ic('chevr')}`;
  if(decisionsDialog?.open)renderDecisions(false,rows);paintVotes(null);
});}
function renderDecisions(first=false,rows=unresolvedVotes()){
  const list=$('.utility-content',decisionsDialog), active=document.activeElement, key=list.contains(active)?active.closest('[data-pick]')?.dataset.pick:null;
  const expanded=new Set($$('details[open]',list).map(d=>d.dataset.voteDay));const grouped=new Map();
  for(const row of rows){if(!grouped.has(row.dayId))grouped.set(row.dayId,[]);grouped.get(row.dayId).push(effectivePlan(context).itemById[row.itemId].it);}
  if(first){expanded.clear();const today=context.core.getBoard(now()).day?.id;expanded.add(grouped.has(today)?today:grouped.keys().next().value);}
  list.innerHTML=`<p class="tool-intro"><b>${rows.length} ${rows.length===1?'stop':'stops'} to decide.</b> Both pick the same option to agree. A heart just means you like it.</p>`+
    (rows.length?[...grouped].map(([id,items])=>{const d=context.T.dayById[id];return `<details class="decision-day" data-vote-day="${esc(id)}" ${expanded.has(id)?'open':''}><summary>${stationBadge(d)}<span>${esc(stationPlace(d))}<small>${dEn(d.date)}</small></span><b>${items.length}</b>${ic('chev')}</summary><div class="decision-group">${items.map(it=>`<article><header><time>${esc(it.t)}</time>${voteStatus(it.id)}</header><h3>${esc(it.title)}</h3><ul class="vote-list">${it.options.map(o=>voteRow(it,o,false)).join('')}</ul></article>`).join('')}</div></details>`;}).join(''):'<p class="tool-empty">All agreed ✓</p>');
  if(key){(list.querySelector(`[data-pick="${CSS.escape(key)}"]`) || list.querySelector('summary') || decisionsDialog.querySelector('[data-dismiss]'))?.focus({preventScroll:true});}
}
function recentTerms(){const terms=store(RECENT,[]);return Array.isArray(terms)?terms.filter(s=>typeof s==='string'&&s.trim()).slice(0,6):[];}
function rememberTerm(term){term=term.trim().slice(0,80);if(term)save(RECENT,[term,...recentTerms().filter(s=>s.toLowerCase()!==term.toLowerCase())].slice(0,6));}
function openSearch(){if(!searchDialog||searchDialog.open)return;filters.clear();$$('[data-filter]',searchDialog).forEach(b=>b.setAttribute('aria-pressed','false'));$('#trip-query').value='';renderSearch();openDlg(searchDialog);$('#trip-query').focus({preventScroll:true});}
function dayMatches(term){
  if(['ours','food','open-now'].some(f=>filters.has(f)))return [];
  const {core,T,search}=context,today=ymd(now(),JST),tokens=search.norm(term).split(' ').filter(Boolean);
  const exactDay=/^(?:day\s*|j)(\d{1,2})$/i.exec(term);
  return T.days.filter(d=>(!exactDay||d._i===+exactDay[1])&&(!filters.has('today')||d.date===today)&&tokens.every(tok=>search.norm(`${d.id} ${core.stationNo(d)} Day ${d._i} ${d.date} ${dEn(d.date)} ${stationPlace(d)} ${d.title}`).split(' ').some(word=>word.startsWith(tok)))).map(d=>({type:'day',id:d.id,dayId:d.id,title:d.title,sub:`Day ${d._i} · ${dEn(d.date)} · ${stationPlace(d)}`}));
}
function renderSearch(){const list=$('#search-results'),term=$('#trip-query').value.trim();results=[];
  if(!term&&!filters.size){const recent=recentTerms();list.innerHTML=`<p class="tool-intro">Search your itinerary, stays and Know-how offline.</p><h3>${recent.length?'Recent searches':'Try a search'}</h3><div class="recent-terms">${(recent.length?recent:['Shibuya','Nara','Suica']).map(s=>`<button type="button" data-term="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;$('#search-count').textContent='';return;}
  const raw=context.search.search(term,{filters:[...filters],ms:now(),limit:250}).filter(h=>!['item','option'].includes(h.type)||effectivePlan(context).itemById[h.itemId||h.id]),days=dayMatches(term),all=[...days,...raw],grouped=new Map();
  for(const hit of all){if(!grouped.has(hit.type))grouped.set(hit.type,[]);grouped.get(hit.type).push(hit);}
  $('#search-count').textContent=`${all.length} results`;
  list.innerHTML=all.length?[...grouped].map(([type,hits])=>`<section class="result-group"><h3>${TYPES[type]} <span>${hits.length}</span></h3>${hits.map(h=>{const n=results.push(h)-1,d=context.T.dayById[h.dayId];return `<button type="button" class="result-row" data-hit="${n}" data-result-id="${esc(h.id)}" data-result-type="${type}">${d?stationBadge(d):ic('info')}<span><b>${esc(h.title)}</b><small>${esc(h.sub)}</small></span>${ic('chevr')}</button>`;}).join('')}</section>`).join(''):'<p class="tool-empty">No matches. Try another word or remove a filter.</p>';
}
function onTab(tab,fn){if(!$('#v-'+tab).hidden){fn();return;}const off=context.bus.on(EV.VIEW_SHOW,d=>{if(d.tab!==tab)return;off();requestAnimationFrame(fn);});context.nav.show(tab);}
function focusEntry(el){if(!el)return;el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'center',behavior:'instant'});}
function openResult(hit){if(!hit)return;rememberTerm($('#trip-query').value);closeDlg(searchDialog);
  if(hit.type==='item'||hit.type==='option'){context.nav.open(hit.itemId||hit.id);if(hit.type==='option')focusEntry($('#sheet [data-optcard][data-k="'+CSS.escape(hit.id)+'"]'));}
  else if(hit.type==='day')onTab('journey',()=>context.nav.goDay(hit.id,{source:'search',force:true}));
  else if(hit.type==='info')onTab('info',()=>{const d=document.getElementById('know-'+hit.id);if(d){d.open=true;focusEntry(d.querySelector('summary'));}});
  else if(hit.type==='stay')onTab('stays',()=>focusEntry(document.getElementById('stay-'+hit.id)));
}


let runEntry=null,reviewQueued=false,shownEntry='';
function queueReviewEntry(){if(reviewQueued)return;reviewQueued=true;queueMicrotask(()=>{reviewQueued=false;paintReviewEntry();});}
function mountReviewEntry(ctx){
  runEntry=document.createElement('section');runEntry.className='review-entry';runEntry.hidden=true;$('#board').append(runEntry);
  document.addEventListener('click',e=>{if(e.target.closest('[data-review-entry]'))void openReview(ctx);if(e.target.closest('[data-summary-entry]'))void openSummary(ctx);});
  const deepLink=()=>{if(location.hash==='#summary')void openSummary(ctx);};window.addEventListener('hashchange',deepLink);
  void resolveRoles(ctx).then(()=>{paintReviewEntry();deepLink();});
}
function paintReviewEntry(){if(!runEntry)return;const api=rolesFor(context);if(!api?.reviewProgress){runEntry.hidden=true;return;}runEntry.hidden=false;
  const who=context.marks.role==='me'?'me':'her',p=api.reviewProgress(who),her=api.reviewProgress('her'),a=api.approval(),ready=context.marks.role==='me'&&her.total>0&&her.done===her.total;
  const title=ready?'Her picks are in':a&&!a.stale?'The plan is approved':'Review the plan',desc=ready?`◆ ${displayName(context,'her')} reviewed ${her.done} stops.`:`${personGlyph(who)} ${displayName(context,who)} · ${p.done} of ${p.total} reviewed`;
  const html=`<div class="review-entry-main"><p>${esc(title)}</p><small>${esc(desc)}${a?.stale?' · Plan changed since approval':''}</small><progress aria-label="Review progress" value="${ready?her.done:p.done}" max="${Math.max(1,ready?her.total:p.total)}"></progress></div><button type="button" class="btn" ${ready||a&&!a.stale?'data-summary-entry':'data-review-entry'}>${ready||a&&!a.stale?'Open summary':p.done||store(context.core.LK('review-cursor-'+who),{})?.key?'Resume review':'Start review'}</button>`;
  if(shownEntry!==html){const focused=runEntry.contains(document.activeElement);shownEntry=html;runEntry.innerHTML=html;if(focused)runEntry.querySelector('button').focus({preventScroll:true});}
}
