// Journey cover, departure countdown and the live NEXT dock. All time comes from core.
import { EV } from './contracts.js';
import { poster } from './art.js';
import { effectiveBoard } from './review.js';
import { $, esc, arr, ic, dDM, dEn, kindOf, mapsQ, fmtTime, tzOf, JST, ymd, now, flightTimes, sceneOf } from './core.js';
import { role, other, presence, countStamps } from './marks.js';
import { stationBadge, stationPlace, personGlyph } from './day.js';

let state=null;
const label=(s,icon='route')=>`<p class="eyebrow instrument-label">${ic(icon)}${esc(s)}</p>`;
const timer = units => `<div class="wf-countdown" role="timer" aria-live="off"><span class="wf-meta" data-timer-label></span><div class="wf-flaps" aria-hidden="true">${units.map(unit => `<div><div class="wf-digits" data-unit="${unit}"></div><small>${unit}</small></div>`).join('')}</div></div>`;

function paintTime(el, left, label) {
  const mins = Math.max(0,Math.ceil(left / 60000));
  const days = Math.floor(mins/1440), hrs = Math.floor(mins/60);
  const values = {days:String(days).padStart(2,'0'),hours:String(el.querySelector('[data-unit=days]') ? hrs%24 : hrs).padStart(2,'0'),minutes:String(mins%60).padStart(2,'0')};
  const rows = [...el.querySelectorAll('[data-unit]')];
  for (const row of rows) {
    const value = values[row.dataset.unit], hasCells = row.children.length > 0;
    if (row.children.length !== value.length) row.replaceChildren(...Array.from(value, () => {
      const cell = document.createElement('span'); cell.className = 'flap'; cell.append(document.createElement('span')); return cell;
    }));
    [...row.children].forEach((cell,i) => {
      if (cell.firstChild.textContent === value[i]) return;
      if (hasCells) { cell.classList.remove('is-turning'); void cell.offsetWidth; cell.classList.add('is-turning'); }
      cell.firstChild.textContent = value[i];
    });
  }
  el.querySelector('[data-timer-label]').textContent = label;
  el.querySelector('[role=timer]').setAttribute('aria-label',`${label}: ${rows.map(r => { const n = +values[r.dataset.unit]; return n+' '+(n===1?r.dataset.unit.slice(0,-1):r.dataset.unit); }).join(', ')}`);
}

function km(a,b) {
  if(![a?.lat,a?.lng,b?.lat,b?.lng].every(Number.isFinite))return Infinity;
  return Math.hypot((a.lat-b.lat)*111,(a.lng-b.lng)*111*Math.cos((a.lat+b.lat)*Math.PI/360));
}
/** Use recorded transfers first; estimate only short walks, never an unverified transit time. */
export function journeyLeg(it,day) {
  const i=day.items.findIndex(p=>p.id===it.id), prev=day.items[i-1], dist=km(prev,it);
  const t=it.transit || (prev?.kind==='transit' && dist<=1.5 ? prev.transit : null);
  const mode=t?.mode || (dist<=1.5?'walk':'transit');
  const from=t?.from || (prev?mapsQ(prev,day):''), to=it.transit?.to || mapsQ(it,day);
  const duration=t?.duration || (mode==='walk'&&Number.isFinite(dist)?`≈${Math.max(1,Math.round(dist*1.25/.075))} min`:'');
  return {from,to,mode,text:[duration,({walk:'walk',shinkansen:'Shinkansen',taxi:'taxi',train:'train',metro:'metro',bus:'bus',flight:'flight',ferry:'ferry'})[mode]||'transit'].filter(Boolean).join(' ')};
}
function priceLabel(raw) {
  if(!raw)return '';
  if(raw.length<25)return raw;
  const yen=[...new Set(raw.match(/(?:≈|from\s+)?¥[\d,]+(?:[–—−-](?:¥)?[\d,]+)?/gi)||[])];
  return [...(/\bfree\b/i.test(raw)?['Free']:[]),...yen.slice(0,2)].join(' / ') || raw.split(/[;(]/)[0].trim();
}
function section(el,html) {
  if(el.__content===html)return;
  const focus=el.contains(document.activeElement)?document.activeElement?.closest('[data-open],.btn-go'):null;
  el.__content=html;el.innerHTML=html;
  if(focus)el.querySelector(focus.matches('.btn-go')?'.btn-go':'[data-open]')?.focus({preventScroll:true});
}
function renderDock(b,ms) {
  const {ctx,dock}=state, row=b.next;
  dock.hidden=b.phase!=='trip'||!row;
  if(dock.hidden){document.documentElement.style.removeProperty('--next-space');return;}
  const {it,day}=row, leg=journeyLeg(it,day), url=ctx.core.dirUrl(leg.from,leg.to,leg.mode);
  const open=ctx.core.isOpenAt(it,ms), price=String(it.price || it.transit?.cost || ''), short=priceLabel(price);
  const browsing=state.selected && state.selected!==day.id;
  const when=day.id===b.day?.id&&!browsing?'':dDM(day.date)+' · ';
  const meta=[`<span>${ic(leg.mode==='walk'?'walk':leg.mode==='taxi'?'taxi':'dir')}${esc(leg.text)}</span>`];
  if(open.label || it.hours)meta.push(`<span class="open-${esc(open.state)}" title="${esc(open.label)}">${esc(open.label?.split(' · ')[0]||'Check hours')}</span>`);
  if(short)meta.push(`<span title="${esc(price)}">${esc(short)}</span>`);
  section(dock,`<div class="next-card"><div class="next-copy"><p class="next-label"><b>${browsing?'Live next':'Next'}</b><time>${esc(when+it.t)}</time><span>${esc(kindOf(it).en)}</span>${Number.isFinite(b.leaveBy)?`<strong>Leave by ${fmtTime(b.leaveBy,tzOf(day))}</strong>`:''}</p>
    <button type="button" class="next-title" data-open="${esc(it.id)}">${esc(it.title)}</button></div><a class="btn btn-go" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Go: directions to ${esc(it.title)}">Go ${ic('dir')}</a><div class="next-facts">${meta.join('')}</div></div>`);
  reserveDock();
}
function reserveDock(){if(!state)return;const d=state.dock;document.documentElement.style.setProperty('--next-space',d.hidden||$('#v-journey').hidden?'0px':`${Math.ceil(d.getBoundingClientRect().height)+12}px`);}
function renderCover(b,ms) {
  const {ctx,head,art,reading,flight}=state, trip=ctx.T.trip, today=b.phase==='trip';
  const d=b.day || ctx.T.days[0];
  const cities=ctx.T.days.filter(day=>day.city!=='Munich').map(day=>day.city).filter((c,i,a)=>i===0||c!==a[i-1]);
  section(head,today?`${label('Journey · Today')}<h1>Today in ${esc(stationPlace(d))}</h1><p class="cover-date">${stationBadge(d)} ${dEn(d.date)} · <time>${fmtTime(ms)} JST</time></p>`:
    `${label('Golden Week · '+String(trip.start).slice(0,4))}<h1>${esc(trip.title)}</h1><p class="cover-route">${cities.map(esc).join(' · ')}</p><p class="cover-date">${dDM(trip.start)} – ${dDM(trip.end)} · ${ctx.T.days.length} days</p>`);
  const scene=today?sceneOf(d):b.phase==='inair'?(b.inAir?.flight===trip.flights[0]?'flight-out':'flight-home'):'shinkansen';
  const theme=document.documentElement.dataset.theme, artKey=scene+'/'+theme;
  if(art.dataset.key!==artKey){art.dataset.key=artKey;art.innerHTML=poster(scene,{theme}).replaceAll('jp-','cover-jp-');}
  reading.hidden=!today;
  if(today){const current=b.now;section(reading,current?`<button type="button" data-open="${esc(current.it.id)}"><b>Now</b><span>${esc(current.it.title)}</span>${ic('chevr')}</button>`:'<p><b>Now</b> Free time before the next stop.</p>');}
  flight.hidden=today;
  if(today)return;
  if(b.phase==='after'){
    section(flight,`<div class="wf-arrived"><div>${label('Journey complete','stamp')}<h2 class="wf-title">Welcome home.</h2><p class="wf-summary">${countStamps('me')+countStamps('her')} stamps collected together.</p></div><a class="btn btn-go" href="#stamps">${ic('stamp')}Stamp book</a></div>`);return;
  }
  const air=b.phase==='inair', f=air?b.inAir.flight:trip.flights[0], end=air?f.to:f.from;
  const timeMs=air?b.inAir.arr:flightTimes(f).dep;
  section(flight,`<div class="wf-board-head">${label(air?'In the air':'Departure board','plane')}<span class="wf-service">${esc(f.no)}</span></div>
    <div class="wf-flight-grid"><div><p class="wf-meta">${air?'En route':'Outbound flight'}</p><h2 class="wf-airports">${esc(f.from.code)}<span class="wf-flight-arrow" aria-label="to">→</span>${esc(f.to.code)}</h2><p class="wf-summary">${esc(f.from.city)} to ${esc(f.to.city)}</p></div>${timer(air?['hours','minutes']:['days','hours','minutes'])}</div>
    <div class="wf-flight-foot"><span>${air?'Landing':'Departure'}</span><span>${dEn(end.time)} · <time>${esc(end.time.slice(11,16))}</time> ${esc(end.city)} time</span></div>`);
  paintTime(flight,timeMs-ms,air?'Time to landing':'Time to take-off');
}
function renderTodo(ms){
  const {ctx,todo}=state, today=ymd(ms,JST), stays=arr(ctx.T.trip.stays).filter(s=>s.booked===false&&s.checkout>today);
  section(todo,stays.map(s=>`<a class="todo" href="#stays" data-stay="${esc(s.id)}"><span class="tdot" aria-hidden="true"></span><span><b>Book the ${esc(s.city)} hotel</b><span>${dDM(s.checkin)} – ${dDM(s.checkout)} · ${s.nights} nights</span></span>${ic('chevr')}</a>`).join(''));
}
function renderPresence(){
  const {ctx,online}=state, who=role&&other(role), p=who&&presence(who);online.dataset.by=who||'';online.hidden=!(p?.at&&Date.now()-p.at<150000);
  if(!online.hidden)online.textContent=`${personGlyph(who)} ${ctx.core.nameOf(who)} is here${p.view&&ctx.T.dayById[p.view]?' · '+dEn(ctx.T.dayById[p.view].date):''}`;
}
function render(ms){
  if(!state)return;ms=Number.isFinite(ms)?ms:now();const b=effectiveBoard(state.ctx,ms);
  state.root.dataset.phase=b.phase;renderCover(b,ms);renderDock(b,ms);renderTodo(ms);renderPresence();
}
export function mount(el,ctx){
  const hero=$('#hero',el),art=$('#hero-art-slot',el);hero.className='journey-cover';
  hero.innerHTML='<div class="cover-top"><div class="cover-copy"></div></div><div class="cover-now" hidden></div><div class="cover-flight wf-board board strip-shinkansen"></div><p class="presence" id="presence" hidden></p>';
  art.hidden=false;art.setAttribute('aria-hidden','true');hero.querySelector('.cover-top').append(art);
  const dock=document.createElement('aside');dock.className='next-dock';dock.hidden=true;dock.setAttribute('aria-label','Next stop');$('#v-journey').append(dock);
  state={ctx,root:el,head:$('.cover-copy',hero),flight:$('.cover-flight',hero),reading:$('.cover-now',hero),online:$('#presence',hero),todo:$('#todo-slot',el),art,dock};
  if(window.ResizeObserver)new ResizeObserver(reserveDock).observe(dock);
  let queued=false;const shrink=()=>{queued=false;if(scrollY>90)document.documentElement.classList.add('chrome-compact');else if(scrollY<20)document.documentElement.classList.remove('chrome-compact');};
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(shrink);}},{passive:true});shrink();render(now());
}
export function update(evt){
  if(!state)return;
  if(evt.type==='plan:change' || evt.type===EV.TICK_MIN || evt.type===EV.THEME_CHANGE || evt.type===EV.TRIP_READY)render(evt.detail.ms);
  else if(evt.type===EV.DAY_CHANGE){state.selected=evt.detail.id;if(state.root.dataset.phase==='trip'){const ms=now();renderDock(effectiveBoard(state.ctx,ms),ms);}}
  else if(evt.type===EV.PRESENCE||evt.type===EV.ROLE_CHANGE)renderPresence();
  else if(evt.type===EV.VIEW_SHOW)reserveDock();
  else if(evt.type===EV.MARK_CHANGE&&state.root.dataset.phase==='after')render(now());
}
