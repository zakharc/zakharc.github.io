// day.js — the day page (sign + itinerary cards), mark painting (hearts/stamps) and stamp/heart effects (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, ic, str, arr, RM, vib, dEn, stationNo, getBoard, fmtTime, now, tzOf, T, sceneOf, kindOf, MODE, cityOf, cleanHol, stampable, optKey, nameOf, DAY, DAYS, ITEM, STAY } from './core.js';
import { role, other, heart, stamp, decision, openDecisions } from './marks.js';
import { heartBurst, chime } from './delights.js';
import { poster } from './art.js';
import { effectivePlan, rolesFor, effectiveBoard } from './review.js';
const livePlan=()=>effectivePlan(dayCtx)||T;
import { mountStampPress } from './stampbook.js';

export const CARP = `<svg viewBox="0 0 44 28" aria-hidden="true"><path d="M3 1.5v26" style="stroke:var(--ink3)" stroke-width="1.3" stroke-linecap="round"/><g class="carp"><path d="M4 3.5h19c4 0 7 1.6 9.5 3.5l5.5-3-1.8 5 1.8 5-5.5-3c-2.5 1.9-5.5 3.5-9.5 3.5H4z" style="fill:var(--shu)"/><circle cx="9" cy="8.8" r="1.4" fill="#fff"/></g><g class="carp"><path d="M4 16h14c3 0 5.5 1.2 7.5 2.7l4.5-2.4-1.5 4 1.5 4-4.5-2.4c-2 1.5-4.5 2.7-7.5 2.7H4z" style="fill:var(--her)"/><circle cx="8.5" cy="20.4" r="1.2" fill="#fff"/></g></svg>`;
export const personGlyph = who => who === 'her' ? '◆' : '●';
export const stationPlace = day => ({ HM: 'Himeji / Kobe', NR: 'Nara', MU: 'Munich' })[stationNo(day).slice(0,2)] || day.city;
export const stationBadge = day => { const code=stationNo(day); return `<span class="badge-station" data-rail="${esc(code.slice(0,2))}">${esc(code)}</span>`; };
/** The frame and signature glyph distinguish people even without colour. */
export function stampSVG(key, who, it, day) {
  const her=who.startsWith('her'), frame=her?'<path d="m50 5 45 45-45 45L5 50zM50 14l36 36-36 36-36-36z"/>':'<circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="36"/>';
  return `<svg class="stamp ${esc(who)}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3">${frame}<use href="#i-${kindOf(it).ic}" x="30" y="22" width="40" height="40" stroke-width="1.7"/></g><text x="50" y="75" text-anchor="middle" fill="currentColor" font-size="16" font-weight="700">${personGlyph(her?'her':'me')}</text></svg>`;
}

let root=null,nav=null,dayCtx=null,stampGesture=null;
const pressKey=el=>{const b=el?.closest?.('[data-stamp],.sb-cell[data-key]');return b?.dataset.stamp||b?.dataset.key;};
// The shared 450ms ring arms a pointer press. Commit on a clean release so that even a
// slow pan starting after the ring fills cannot write. Keyboard activation has no pointer.
export function afterStampHold(key,fn){if(!stampGesture)return fn(false);if(!stampGesture.cancelled&&stampGesture.key===key)stampGesture.confirm=()=>fn(true);return false;}

/** @param {HTMLElement} el  #day   ctx.nav.goDay(id,{source}) changes day */
export function mount(el, ctx) {
  root=el;nav=ctx.nav;dayCtx=ctx;
  el.addEventListener('click',e=>{const b=e.target.closest('.tl .open[data-open]');if(!b||e.defaultPrevented)return;e.preventDefault();e.stopPropagation();travelToStop(b.dataset.open);});
  window.addEventListener('scroll',queueTrail,{passive:true});window.addEventListener('resize',queueTrail,{passive:true});window.addEventListener('pagehide',cancelTravel);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelTravel();});
  const cancel=()=>{if(stampGesture){stampGesture.cancelled=true;stampGesture.confirm=null;}};
  document.addEventListener('pointerdown',e=>{cancel();const key=pressKey(e.target);if(e.isPrimary&&e.button===0)stampGesture=key?{key,id:e.pointerId,x:e.clientX,y:e.clientY}:null;},true);
  document.addEventListener('pointermove',e=>{if(stampGesture?.id===e.pointerId&&Math.hypot(e.clientX-stampGesture.x,e.clientY-stampGesture.y)>8)cancel();},{capture:true,passive:true});
  document.addEventListener('pointerup',e=>{const g=stampGesture;if(g?.id!==e.pointerId)return;stampGesture=null;
    if(!g.cancelled&&g.confirm&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<=8&&pressKey(document.elementFromPoint(e.clientX,e.clientY))===g.key)g.confirm();},true);
  document.addEventListener('pointercancel',e=>{if(stampGesture?.id===e.pointerId)stampGesture=null;},true);
  window.addEventListener('scroll',cancel,{capture:true,passive:true});window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  let x0 = null, y0 = 0, t0 = 0;
  el.addEventListener('touchstart', e => { x0=null;if(e.touches.length!==1 || e.target.closest('#day-3d-slot,.dh-nav,[data-heart],[data-stamp],a'))return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
  el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 45 && Date.now() - t0 < 600) { const i = DAY[cur]._i, n = DAYS[i + (dx < 0 ? 1 : -1)]; if (n) nav.goDay(n.id, { source: 'swipe' }); } }, { passive: true });
}

let cur = null;
/** day:change detail here also carries {anim:boolean, align:boolean} from app.js */
export function update(evt) {
  if(!root)return;
  if(evt.type===EV.VIEW_SHOW){if(evt.detail.tab!=='journey')cancelTravel();queueTrail();return;}
  if(evt.type===EV.SHEET_OPEN || evt.type===EV.SHEET_CLOSE){queueTrail();return;}
  if(evt.type===EV.STAMP_PRESS){chime('stamp');return;}
  if(evt.type==='plan:change'){if(dayCtx.plan)return;const d=livePlan().dayById[cur];if(d){cancelTravel();renderDay(d);}return;}
  if(evt.type==='review:change'||evt.type==='names:change'||evt.type===EV.ROLE_CHANGE){paintHerNotes();return;}
  if(evt.type===EV.TICK_MIN){paintTimeline(evt.detail.ms);queueTrail();return;}
  if(evt.type===EV.THEME_CHANGE&&cur){paintDayWindow(livePlan().dayById[cur]);return;}
  if(evt.type!==EV.DAY_CHANGE)return;
  const d=livePlan().dayById[evt.detail.id];if(!d)return;
  const first=evt.detail.prev==null;if(!first && evt.detail.prev!==d.id && !['boot','hash'].includes(evt.detail.source))chime('station');cur=d.id;cancelTravel();cancelDoors();renderDay(d);
  if(!first && evt.detail.align){
    const want=$('.hdr').offsetHeight+($('.wf-scrubber')?.offsetHeight||0)+4, top=root.getBoundingClientRect().top;
    if(top<want-8 || top>innerHeight*.55)window.scrollTo(0,scrollY+top-want);
  }
  if(!first && evt.detail.anim && !$('#v-journey').hidden)openDoors();
}
let cancelDoors=()=>{};
function openDoors(){
  if(!root.animate)return;
  let overlay=null,animations=[];
  if(RM.matches){animations=[root.animate([{opacity:.78},{opacity:1}],{duration:120,easing:'linear'})];}
  else{
    overlay=document.createElement('div');overlay.className='platform-doors';overlay.setAttribute('aria-hidden','true');overlay.innerHTML='<i></i><i></i>';root.append(overlay);
    animations=[...overlay.children].map((panel,i)=>panel.animate([{transform:'none'},{transform:`translateX(${i?102:-102}%)`}],{duration:340,easing:'cubic-bezier(.22,.72,.25,1)',fill:'forwards'}));
  }
  let done=false;const finish=()=>{if(done)return;done=true;animations.forEach(a=>a.cancel());overlay?.remove();if(cancelDoors===finish)cancelDoors=()=>{};};
  cancelDoors=finish;Promise.allSettled(animations.map(a=>a.finished)).then(finish);
}
function paintDayWindow(d){
  const art=$('#day-3d-slot');if(!art)return;art.hidden=false;art.dataset.scene=sceneOf(d);art.setAttribute('aria-label',`${stationPlace(d)} day scene`);
  // The integrator's single renderer owns its subtree once mounted. Never replace its canvas.
  if(!art.querySelector('.c3d-slot'))art.innerHTML=poster(sceneOf(d),{theme:document.documentElement.dataset.theme});
}

/** Mutual hearts are useful suggestions, not votes. Preserve the legacy marks API's explicit picks. */
export function voteDecision(id){const d=decision(id);return d.me||d.her?d:{...d,status:'open',optKey:null};}
export function unresolvedVotes(){
  const plan=livePlan(),rows=openDecisions().filter(r=>plan.itemById[r.itemId]), ids=new Set(rows.map(r=>r.itemId));
  for(const d of plan.days)for(const it of d.items){if(it.options?.length&&!ids.has(it.id)&&voteDecision(it.id).status!=='agreed')rows.push({itemId:it.id,dayId:d.id});}
  return rows.sort((a,b)=>plan.itemById[a.itemId].day._i-plan.itemById[b.itemId].day._i || plan.itemById[a.itemId].k-plan.itemById[b.itemId].k);
}
const statusText={open:'To decide',deciding:'Deciding',agreed:'Agreed ✓'};
export function voteStatus(id){const status=voteDecision(id).status;return `<span class="vote-status" data-vote-status="${esc(id)}" data-state="${status}">${statusText[status]}</span>`;}
function voters(d,key){return ['me','her'].filter(w=>d[w]===key).map(w=>`<span class="voter ${w}">${personGlyph(w)} ${esc(nameOf(w))}</span>`).join('');}
export function voteTools(it,o){const key=optKey(it,o),d=voteDecision(it.id),mine=!!role && d[role]===key;
  return `<div class="vote-tools" data-owner="${esc(it.id)}"><span class="voters">${voters(d,key)}</span><button type="button" class="pick-option" data-pick="${esc(key)}" data-name="${esc(o.title)}" aria-label="${mine?'Picked ✓ — remove':'Pick'} ${esc(o.title)}" aria-pressed="${mine}">${mine?'Picked ✓':'Pick'}</button></div>`;
}
export function voteRow(it,o,likes=true){const key=optKey(it,o);return `<li class="vote-row" data-k="${esc(key)}"><span class="option-title">${esc(o.title)}</span>${likes?heartBtn(key):''}${voteTools(it,o)}</li>`;}
export function paintVotes(id,scope=document){
  const sel=id?`="${CSS.escape(id)}"`:'', cache=new Map();const get=k=>{if(!cache.has(k))cache.set(k,voteDecision(k));return cache.get(k);};
  for(const b of $$(`[data-vote-status${sel}]`,scope)){const s=get(b.dataset.voteStatus).status;b.dataset.state=s;b.textContent=statusText[s];}
  for(const row of $$(`.vote-tools[data-owner${sel}]`,scope)){const d=get(row.dataset.owner),b=row.querySelector('[data-pick]'),key=b.dataset.pick,mine=!!role&&d[role]===key;
    row.querySelector('.voters').innerHTML=voters(d,key);b.setAttribute('aria-pressed',String(mine));b.textContent=mine?'Picked ✓':'Pick';b.setAttribute('aria-label',(mine?'Picked ✓ — remove ':'Pick ')+b.dataset.name);}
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
      <p class="card-top">${stationBadge(day)}${it.t ? timeOf(it) + SEP : ''}<span class="kd">${k.en}</span>${it.area ? SEP + `<span>${esc(it.area)}</span>` : ''}${it.fixed ? `<span class="fixed">${ic('check')}Fixed</span>` : ''}</p>
      <h4><button type="button" class="open" data-open="${esc(key)}">${esc(it.title)}</button></h4>
      <span class="her-review" data-her-review="${esc(key)}" hidden></span>
      ${it.about ? `<p class="about">${esc(str(it.about))}</p>` : ''}
      ${meta.length ? `<p class="meta">${meta.join('')}</p>` : ''}
      ${it.warn ? `<p class="warnline">${ic('warn')}<span>${esc(str(it.warn))}</span></p>` : ''}
      ${opts.length ? `<div class="vote-card"><div class="vote-heading"><b>Choose an option</b>${voteStatus(it.id)}</div><ul class="vote-list">${opts.map(o=>voteRow(it,o)).join('')}</ul></div>` : ''}
      ${stampable(it) ? `<div class="card-foot">${heartBtn(key)}<span class="ph" hidden></span><span class="mutual" hidden>● ◆ Both</span>${stampBtn(key)}</div><div class="smk" aria-hidden="true"></div>` : ''}
    </article></li>`;
}
export const heartBtn = (key, big) => `<button type="button" class="${big ? 'btn hb2' : 'hb'}" data-heart="${esc(key)}" aria-pressed="false" aria-label="Heart this">${ic('heart')}${big ? '<span>Heart</span>' : ''}</button>`;
export const stampBtn = key => `<button type="button" class="sb" data-stamp="${esc(key)}" aria-pressed="false">${ic('stamp')}<span class="sbl">Hold to stamp</span></button>`;
const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9\u3040-\u9fff]/g, '');
function legHTML(it, day) {
  const t = it.transit || {}, m = MODE[t.mode] || (it.kind === 'flight' ? MODE.flight : MODE.train);
  return `<li class="tl-i leg m-${esc(t.mode || 'train')}" id="it-${esc(it.id)}">
   <div class="tl-n" aria-hidden="true">${ic(m.ic)}</div>
   <article class="ticket"><p class="tk-h">${stationBadge(day)}${timeOf(it)}<em>${m.en}</em>${t.line ? `<span class="tk-line">${esc(t.line)}</span>` : ''}</p>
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
  if(!root.querySelector('.day-grid')){
    const art=$('#day-3d-slot');
    root.innerHTML='<div class="day-grid"><aside class="day-side"><section class="sign"><div class="day-print"><div class="sign-head"></div></div><div class="sign-body"></div></section></aside><div class="day-main"></div></div>';
    if(art){const frame=document.createElement('div'),band=document.createElement('div');frame.className='trail-window';band.className='trail-band';frame.append(band);$('.day-print',root).append(frame);band.append(art);
      const cap=document.createElement('div');cap.className='trail-caption';cap.innerHTML='<span></span><button type="button" aria-label="Hide compact trail">Hide trail</button>';band.append(cap);cap.lastElementChild.onclick=()=>{trailHidden=trailHidden===cur?null:cur;queueTrail();};new MutationObserver(queueTrail).observe(art,{childList:true});}

  }
  const sign=$('.sign',root), focused=document.activeElement?.closest('.dh-nav [data-day]');sign.style.setProperty('--c',`var(${c.v})`);sign.setAttribute('aria-label',`Day ${i}`);
  $('.sign-head',root).innerHTML=`      <div class="dh-top"><p class="eyebrow"><b>${stationBadge(d)}${esc(stationPlace(d))}</b><span>${i ? `Day ${i}` : 'Departure'} · ${dEn(d.date)}</span></p>
        <div class="dh-nav"><button type="button" class="nb" data-day="${prev ? esc(prev.id) : ''}" ${prev ? '' : 'disabled'} aria-label="Previous day${prev ? ': ' + esc(dEn(prev.date)) : ''}">${ic('back')}</button><button type="button" class="nb" data-day="${next ? esc(next.id) : ''}" ${next ? '' : 'disabled'} aria-label="Next day${next ? ': ' + esc(dEn(next.date)) : ''}">${ic('chevr')}</button></div></div>
      <h2 class="dh-title">${esc(d.title || d.city || '')}</h2>
  `;
  paintDayWindow(d);
  $('.sign-body',root).innerHTML=`${hol || gw ? `<div class="tags">${hol ? `<span class="tag hol">${kid ? CARP : '<i aria-hidden="true"></i>'}${esc(hol)}</span>` : ''}${gw ? `<span class="tag gw">Golden Week</span>` : ''}</div>` : ''}
      ${d.summary ? `<p class="summary">${esc(str(d.summary))}</p>` : ''}
      ${d.weather ? `<p class="wx">${ic('weather')}<span>${esc(str(d.weather))}</span></p>` : ''}
      ${stay ? `<a class="tonight${stay.booked === false ? ' todo-n' : ''}" href="#stays" data-stay="${esc(stay.id)}">${ic('bed')}<span><small>Tonight${stay.booked === false ? ' · <em>not booked yet</em>' : ''}</small><b>${esc(stay.booked === false ? (stay.city || '') + ' hotel' : stay.name)}</b></span>${ic('chevr')}</a>` : ''}
  `;
  $('.day-main',root).innerHTML=`    <h3 class="sec-h">Itinerary<small>${nStops ? nStops + (nStops === 1 ? ' stop' : ' stops') : ''}</small></h3>
    ${d.items.length ? `<ol class="tl">${d.items.map((it, k) => cardHTML(it, d, k)).join('')}</ol>` : `<div class="blank"><b>A blank page</b><p>This day is still being planned. Check back soon — or simply wander.</p></div>`}
    ${next ? `<button type="button" class="day-next" data-day="${esc(next.id)}"><span><small>Next · ${dEn(next.date)} · ${esc(next.city || '')}</small><b>${esc(next.title || next.city || '')}</b></span>${ic('arrow')}</button>` : ''}
   `;
  if(focused){const direction=focused.getAttribute('aria-label')?.startsWith('Previous')?'Previous':'Next';const btn=$(`.dh-nav [aria-label^="${direction}"]:not(:disabled)`,root)||$('.dh-nav button:not(:disabled)',root);btn?.focus({preventScroll:true});}
  paintAll(root);paintHerNotes();wireStampPresses(root);paintTimeline(now());trailDay=d;trailHidden=null;trailRows=dayPins(d).map(it=>document.getElementById('it-'+it.id)).filter(Boolean);trailVersion++;queueTrail();
}
function paintHerNotes(){const api=rolesFor(dayCtx);for(const n of root.querySelectorAll('[data-her-review]')){const v=role==='me'&&api?.review?.(n.dataset.herReview,'her');n.hidden=!v;n.dataset.state=v||'';if(v)n.textContent=`◆ ${nameOf('her')} · ${v==='heart'?'♥ Heart':'Skipped'}`;}}
/* Keep one renderer mounted. A reserved window prevents a scroll jump when its band pins. */
let trailDay=null,trailRows=[],trailVersion=0,paintedVersion=-1,trailHero=null,trailCompact=false,trailHidden=null,trailRaf=0,travelJob=null;
const controller=()=>dayCtx?.getHero?.() || (typeof dayCtx?.hero==='function'?dayCtx.hero():dayCtx?.hero) || window.__tabiji?.hero3d;
// The shell's trail excludes rides and flights: interpolate between physical destination pins.
const dayPins=d=>(d?.items||[]).filter(it=>!it._removed&&!['transit','flight'].includes(it.kind));
function queueTrail(){if(!trailRaf)trailRaf=requestAnimationFrame(paintTrail);}
function paintTrail(){
  trailRaf=0;if(!trailDay||!root)return;const frame=root.querySelector('.trail-window'),main=root.querySelector('.day-main');if(!frame||!main)return;
  const hero=controller(),raw=hero&&'raw' in hero?hero.raw:hero,changed=raw!==trailHero||paintedVersion!==trailVersion;
  if(raw&&changed){if(!hero.stopIndex){hero.setCouple?.(true);hero.setTrail?.(cur,dayPins(trailDay));}trailHero=raw;paintedVersion=trailVersion;}
  const visible=!document.hidden&&!document.querySelector('#v-journey')?.hidden,top=(document.querySelector('.hdr')?.offsetHeight||0)+(document.querySelector('.wf-scrubber')?.offsetHeight||0),r=main.getBoundingClientRect();
  const narrow=matchMedia('(max-width:899px)').matches,inWindow=!!(visible&&trailRows.length&&r.top<top-12&&r.bottom>top+180&&innerHeight>400),compact=inWindow&&trailHidden!==cur;
  const mini=inWindow&&!compact;frame.classList.toggle('is-minimized',mini);const toggle=frame.querySelector('.trail-caption button');if(toggle){const text=mini?'Show trail':'Hide trail';if(toggle.textContent!==text)toggle.textContent=text;toggle.setAttribute('aria-label',text+' on this day');}
  frame.classList.toggle('is-compact',compact);if(changed||compact!==trailCompact)hero?.setCompact?.(compact);trailCompact=compact;
  if(inWindow){const box=(narrow?root:frame).getBoundingClientRect();frame.style.setProperty('--trail-left',box.left+'px');frame.style.setProperty('--trail-width',box.width+'px');frame.style.setProperty('--trail-top',top+'px');}
  if(!visible||!trailRows.length||travelJob||document.querySelector('dialog[open]'))return;
  const target=top+(narrow&&compact?Math.min(140,innerHeight*.18):0)+52,ys=trailRows.map(el=>el.getBoundingClientRect().top);
  let i=0;while(i+1<ys.length&&ys[i+1]<=target)i++;const part=i+1<ys.length?Math.max(0,Math.min(1,(target-ys[i])/Math.max(1,ys[i+1]-ys[i]))):0;
  const p=(i+(RM.matches?0:part))/Math.max(1,ys.length-1);if(changed||paintTrail.p!==p){hero?.setTrailProgress?.(p,{scrub:true});paintTrail.p=p;}
  const cap=frame.querySelector('.trail-caption span'),text=`${stationNo(trailDay)} · Stop ${i+1} of ${ys.length}`;if(cap&&cap.textContent!==text)cap.textContent=text;
}
function cancelTravel(){travelJob?.(false);}
function travelToStop(key){
  cancelTravel();const hero=controller(),items=trailDay?.items||[],row=items.findIndex(it=>it.id===key),idx=hero?.stopIndex?hero.stopIndex(key):dayPins(trailDay).findIndex(it=>it.id===key);
  if(row<0||idx<0||RM.matches||!hero?.travelTo||hero.available===false){nav.open(key);return;}
  const it=items[row],leg=it.transit||items[row-1]?.transit,mode=({walk:'walk',taxi:'taxi',ferry:'boat',boat:'boat',train:'train',metro:'train',shinkansen:'train',bus:'train'})[leg?.mode]||'walk';
  const prompt=document.createElement('div');prompt.className='trail-travel';prompt.innerHTML=`<span role="status">${esc(({walk:'Walking',train:'Riding',taxi:'Driving',boat:'Sailing'})[mode])} to ${esc(it.title)}</span><button class="btn" type="button">Open now</button>`;document.body.append(prompt);
  let ended=false,timer;const stopKey=e=>{if(e.key==='Escape'){e.preventDefault();finish(true);}};
  function finish(open){if(ended)return;ended=true;clearTimeout(timer);document.removeEventListener('keydown',stopKey,true);prompt.remove();travelJob=null;
    if(open){const moment=rolesFor(dayCtx)?.momentFor?.(key);hero.gesture?.(moment?.gesture||'point');nav.open(key);}queueTrail();}
  travelJob=finish;prompt.querySelector('button').onclick=()=>finish(true);document.addEventListener('keydown',stopKey,true);timer=setTimeout(()=>finish(true),1200);
  try{Promise.resolve(hero.travelTo(idx,{mode})).then(()=>finish(true),()=>finish(true));}catch{finish(true);}
}
function paintTimeline(ms){
  const list=root?.querySelector('.tl');if(!cur||!list)return;
  const live=effectiveBoard(dayCtx,ms), rows=livePlan().flat.filter(r=>r.day.id===cur), today=live.phase==='trip'&&live.day?.id===cur;
  let line=list.querySelector('.timeline-now');
  for(const row of rows){const el=document.getElementById('it-'+row.it.id);if(!el)continue;
    el.classList.toggle('is-past',row.en<=ms);el.classList.toggle('is-now',today&&live.now?.it.id===row.it.id);
  }
  if(!today){line?.remove();return;}
  if(!line){line=document.createElement('li');line.className='timeline-now';line.innerHTML='<span></span>';}
  line.firstChild.textContent=`Now · ${fmtTime(ms,tzOf(live.day))}`;
  const at=(live.now?.day.id===cur?live.now:rows.find(r=>r.st>ms));
  const next=at&&document.getElementById('it-'+at.it.id);
  if(next){if(line.nextElementSibling!==next)list.insertBefore(line,next);}else if(line!==list.lastElementChild)list.append(line);
}

/* ================= mark painting (shared by day, sheet, views) ================= */
export function paintEl(el, key) {
  const mine = role ? heart(key, role) : false, theirs = role ? heart(key, other(role)) : (heart(key, 'me') || heart(key, 'her'));
  $$('[data-heart]', el).forEach(b => { if (b.dataset.heart !== key) return; b.setAttribute('aria-pressed', mine ? 'true' : 'false'); b.setAttribute('aria-label', mine ? 'Remove your heart' : 'Heart this'); });
  const ph = $('.ph', el); if (ph) { const who=role?other(role):heart(key,'me')?'me':'her'; ph.hidden=!theirs; ph.dataset.by=who; ph.textContent=theirs?`${personGlyph(who)} ${nameOf(who)}`:''; }
  const mu = $('.mutual', el); if (mu) mu.hidden = !(heart(key, 'me') && heart(key, 'her'));
  const sb = $('[data-stamp]', el); if (sb) { const s = !!stamp(key, role); sb.setAttribute('aria-pressed', s ? 'true' : 'false'); const l = $('.sbl', sb); if(l)l.textContent=s?'Stamped':'Hold to stamp';sb.setAttribute('aria-label',`${s?'Stamped — hold to remove':'Hold to stamp'} ${livePlan().itemById[key]?.it.title||'this stop'}. Enter or Space also works.`); }
  const smk = $('.smk', el); if (smk) { const r = livePlan().itemById[key]; const sig = ['me', 'her'].map(w => stamp(key, w) ? w : '').join(); if (smk.dataset.sig !== sig) { smk.dataset.sig = sig; smk.innerHTML = r ? ['me', 'her'].filter(w => stamp(key, w)).map((w, _, a) => stampSVG(key, w + (a.length === 1 ? ' solo' : ''), r.it, r.day)).join('') : ''; } }
  el.classList.toggle('done', !!(stamp(key, 'me') || stamp(key, 'her')));
  if (el.dataset.optcard) paintOptCard(el);
}
export function paintOptCard(el) { const key = el.dataset.k; el.classList.toggle('mine', !!role && heart(key, role)); el.classList.toggle('both', heart(key, 'me') && heart(key, 'her')); }
/** Repaint every element bound to one mark key. */
export function paint(key) {
  const sel = CSS.escape(key);
  $$(`[data-k="${sel}"]`).forEach(el => paintEl(el, key));
  if(livePlan().itemById[key]?.it.options?.length)paintVotes(key);
}
export function paintAll(r) {
  $$('[data-k]', r).forEach(el => paintEl(el, el.dataset.k));
  paintVotes(null,r);
}

const pressCleanups=new WeakMap();
export function clearStampPresses(host){pressCleanups.get(host)?.();pressCleanups.delete(host);}
/** An ordinary click must never reach the shell's delegated stamp toggler. Only the completed
 * hold (or accessible keyboard activation) forwards one action. Unmount cancels in-flight holds. */
export function wireStampPresses(host){
  clearStampPresses(host);const offs=[];
  for(const btn of $$('[data-stamp]',host)){
    let forwarding=false,last=-Infinity;
    function commit(){if(!btn.isConnected || !btn.getClientRects().length || document.hidden || btn.closest('[inert]') || ($('dialog[open]')&&!btn.closest('dialog[open]')))return;last=performance.now();forwarding=true;try{btn.click();}finally{forwarding=false;}}
    const click=e=>{if(forwarding)return;e.preventDefault();e.stopPropagation();if(e.isTrusted&&e.detail===0&&performance.now()-last>260)commit();};
    const repeats=e=>{if(e.repeat&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();}};
    const secondary=e=>{if(!e.isPrimary || e.button!==0)e.stopImmediatePropagation();};
    const noMenu=e=>e.preventDefault();btn.addEventListener('click',click);btn.addEventListener('keydown',repeats,true);btn.addEventListener('pointerdown',secondary,true);btn.addEventListener('contextmenu',noMenu);
    const off=mountStampPress(btn,{onStamp:()=>afterStampHold(btn.dataset.stamp,commit),duration:450,color:'var(--my-paint)'});
    offs.push(()=>{off();btn.removeEventListener('click',click);btn.removeEventListener('keydown',repeats,true);btn.removeEventListener('pointerdown',secondary,true);btn.removeEventListener('contextmenu',noMenu);});
  }
  pressCleanups.set(host,()=>offs.forEach(fn=>fn()));
}

/* ================= fx ================= */
export function burst(btn) { heartBurst(btn,role); }
export function stampFx(key, anchor) {
  const r = livePlan().itemById[key]; if (!r) return;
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
