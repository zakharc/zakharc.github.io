import { arrivalFor, playCityInterlude } from './interlude.js';
import { EV } from './contracts.js';
import { esc } from './core.js';
let active;
const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
const dates = new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const colours = {MU:'munich',TK:'tokyo',OS:'osaka',HM:'osaka',NR:'osaka',KY:'kyoto'};
const branch = rail => rail === 'HM' || rail === 'NR';
const train = `<svg viewBox="0 0 42 17" aria-hidden="true"><path fill="var(--surface)" stroke="var(--ink)" stroke-width="1.5" d="M2 2.5h17.5c4.2 0 6.6.9 10.1 3.2l8.4 5.6c1.8 1.2 2 3.2-.6 3.2H3c-.9 0-1.6-.7-1.6-1.6V4c0-.8.2-1.2.6-1.5Z"/><path fill="var(--prussian)" d="M21 4.7c2.6 0 4.8 1 7.4 2.6l3.3 2.1H22Z"/><path fill="var(--tokyo-ink)" d="M3 10.7h31.7l2.5 1.7H3zM6 4.9h3.8v3H6zm6 0h3.8v3H12z"/></svg>`;

function stops(ctx) {
  return ctx.T.days.map((d,i)=>{
    const code = ctx.core.stationNo(d), rail = code.slice(0,2);
    const city = {MU:'Munich',HM:'Himeji / Kobe',NR:'Nara'}[rail] || d.city;
    const date = dates.format(new Date(d.date+'T12:00Z')).replace(',','');
    const holiday = d.holiday?.split(/\s*[（(·]/)[0].trim() || '';
    return {id:d.id,code,rail,city,date,holiday,label:`Day ${i} · ${code} · ${city} · ${date}`};
  });
}
function atlas(items,compact) {
  const groups = [];
  for (const [i,s] of items.entries()) {
    if (groups.at(-1)?.rail !== s.rail) groups.push({rail:s.rail,name:s.city,days:[]});
    groups.at(-1).days.push({...s,i});
  }
  const trips=items.map((s,i)=>({...s,i})).filter(s=>branch(s.rail));
  return `<section class="wf-atlas" aria-label="Station index"><div class="wf-atlas-head"><button type="button" class="wf-index-toggle" aria-expanded="${!compact}" aria-controls="rail-directory">${items.length} stations <span aria-hidden="true">⌄</span></button><span><b class="wf-holiday">GW</b> Golden Week</span></div>
    <div class="wf-shortcuts"${compact?'':' hidden'}>${trips.map(s=>`<button type="button" class="wf-branch-link" data-index="${s.i}" data-rail="${esc(s.rail)}"><span class="badge-station">${esc(s.code)}</span> ${esc(s.city)}<span class="sr"> · Day ${s.i} · ${esc(s.date)}</span></button>`).join('')}</div>
    <div class="wf-groups" id="rail-directory"${compact?' hidden':''}>${groups.map(g=>`<div class="wf-group${branch(g.rail)?' wf-branch':''}" data-rail="${esc(g.rail)}" style="--count:${g.days.length}">
      <p class="wf-city">${esc(g.name.replace(' / ','/'))}</p><div class="wf-stops">${g.days.map(s=>`<button class="wf-stop" type="button" data-index="${s.i}"><span class="wf-node" aria-hidden="true"></span><span class="badge-station">${esc(s.code)}</span>${s.holiday?`<span class="wf-holiday" title="${esc(s.holiday)}">GW</span>`:''}<span class="sr"> · Day ${s.i} · ${esc(s.city)} · ${esc(s.date)}${s.holiday?' · '+esc(s.holiday)+' · Golden Week':''}</span></button>`).join('')}</div></div>`).join('')}</div></section>`;
}
function track(items) {
  const last = items.length-1;
  const y = i => branch(items[i].rail)?22:14;
  let lines = '';
  for (let i=1;i<=last;i++) {
    const col = `var(--line-${colours[items[i].rail] || 'munich'})`, x = 100*i;
    lines += `<path d="M${x-100},${y(i-1)}H${x-70}L${x-30},${y(i)}H${x}" stroke="${col}" vector-effect="non-scaling-stroke"/>`;
    if (branch(items[i-1].rail) || branch(items[i].rail)) lines += `<path d="M${x-100},14h100" stroke="${col}" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`;
  }
  return `<div class="wf-scrubber" role="slider" tabindex="0" aria-label="Journey day" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="${last}">
    <div class="wf-readout" aria-hidden="true"><span class="wf-readout-place"><b class="badge-station"></b><strong></strong></span><span class="wf-readout-date"></span></div>
    <div class="wf-track" aria-hidden="true"><svg class="wf-rails" viewBox="0 0 ${Math.max(1,last)*100} 28" preserveAspectRatio="none" fill="none" stroke-width="2.5">${lines}</svg>
    ${items.map((s,i)=>`<span class="wf-point" data-rail="${esc(s.rail)}" style="left:${100*i/Math.max(1,last)}%;top:${y(i)}px"></span>`).join('')}
    <span class="wf-train">${train}</span></div></div>`;
}
function paint(p) {
  const a = active, value = clamp(p,0,a.last), idx = Math.round(value), s = a.items[idx];
  const branchY = i => branch(a.items[i].rail) ? 8 : 0;
  const base = Math.floor(value), ratio = clamp((value-base-.3)/.4,0,1);
  a.train.style.left = `${100*value/Math.max(1,a.last)}%`;
  a.train.style.top = `${14+branchY(base)*(1-ratio)+branchY(Math.min(base+1,a.last))*ratio}px`;
  a.p = value;
  if (idx === a.preview) return;
  a.preview = idx;
  a.slider.dataset.rail = s.rail;
  a.slider.setAttribute('aria-valuenow',String(idx)); a.slider.setAttribute('aria-valuetext',s.label);
  a.readoutBadge.textContent = s.code; a.place.textContent = s.city; a.date.textContent = `Day ${idx} · ${s.date}`;
  a.buttons.forEach((b,i)=>{ b.classList.toggle('is-preview',i===idx); });
}
function scrub(p) {
  paint(p);
  const a = active;
  a.ctx.bus.emit(EV.ROUTE_SCRUB,{p:a.p/Math.max(1,a.last),dayId:a.items[a.preview].id});
}
function select(i,notify) {
  const a = active, old = a.current;
  a.current = i;
  if (notify) scrub(i); else paint(i);
  a.buttons.forEach((b,k)=>{ b.setAttribute('aria-current',k===i?'step':'false'); b.tabIndex = k===i?0:-1; });
  if(notify && old!==i)a.ctx.nav.goDay(a.items[i].id,{source:'route'});
}
function keys(e) {
  const a = active;
  if(!e.target.closest('.wf-scrubber,.wf-stop,.wf-branch-link'))return;
  const to = {ArrowRight:a.current+1,ArrowUp:a.current+1,ArrowLeft:a.current-1,ArrowDown:a.current-1,Home:0,End:a.last,PageUp:a.current+3,PageDown:a.current-3}[e.key];
  if (to == null || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); const idx = clamp(to,0,a.last); select(idx,true);
  if (e.target.closest('.wf-stop')) a.buttons[idx].focus({preventScroll:true});
}
function wire(a) {
  const {el,slider,track} = a;
  el.addEventListener('keydown',keys,{signal:a.abort.signal});
  el.addEventListener('click',e=>{
    const toggle=e.target.closest('.wf-index-toggle');
    if(toggle){const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));el.querySelector('.wf-groups').hidden=!open;el.querySelector('.wf-shortcuts').hidden=open;return;}
    const button = e.target.closest('.wf-stop,.wf-branch-link'); if (button) select(Number(button.dataset.index),true);
  },{signal:a.abort.signal});
  const locate = clientX => { const r = track.getBoundingClientRect(); return clamp((clientX-r.left-a.grabOffset)/Math.max(1,r.width),0,1)*a.last; };
  slider.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button !== 0 || a.drag != null) return;
    const marker = a.train.getBoundingClientRect();
    a.grabOffset = e.clientX >= marker.left && e.clientX <= marker.right && e.clientY >= marker.top && e.clientY <= marker.bottom ? e.clientX-(marker.left+marker.width/2) : 0;
    a.drag = e.pointerId; slider.setPointerCapture(e.pointerId); slider.classList.add('is-dragging');
    slider.focus({preventScroll:true}); scrub(locate(e.clientX));
  },{signal:a.abort.signal});
  slider.addEventListener('pointermove',e=>{ if (e.pointerId === a.drag) scrub(locate(e.clientX)); },{signal:a.abort.signal});
  const end = (e,cancel)=>{
    if (e.pointerId !== a.drag) return;
    a.drag = null; slider.classList.remove('is-dragging');
    if (slider.hasPointerCapture(e.pointerId)) slider.releasePointerCapture(e.pointerId);
    if (cancel) scrub(a.current); else select(Math.round(locate(e.clientX)),true);
  };
  slider.addEventListener('pointerup',e=>end(e,false),{signal:a.abort.signal});
  slider.addEventListener('pointercancel',e=>end(e,true),{signal:a.abort.signal});
  slider.addEventListener('lostpointercapture',e=>end(e,true),{signal:a.abort.signal});
}
export function mount(el,ctx) {
  active?.dispose();
  const items = stops(ctx); if (!items.length) return () => {};
  const board=ctx.core.getBoard(ctx.core.now()),compact=board.phase==='trip' && matchMedia('(max-width:720px)').matches;
  el.classList.add('wf-route'); el.innerHTML = atlas(items,compact)+track(items);
  const slider = el.querySelector('.wf-scrubber');
  const a = {el,ctx,items,slider,last:items.length-1,current:0,preview:-1,drag:null,abort:new AbortController(),
    track:el.querySelector('.wf-track'),train:el.querySelector('.wf-train'),buttons:[...el.querySelectorAll('.wf-stop')],
    readoutBadge:slider.querySelector('.badge-station'),place:slider.querySelector('strong'),date:slider.querySelector('.wf-readout-date'),
    dispose(){ if (active !== a) return; a.abort.abort(); el.replaceChildren(); el.classList.remove('wf-route'); active = null; }};
  active = a; wire(a);
  const replay=document.createElement('button');replay.type='button';replay.className='rail-replay';replay.textContent='Replay arrival';el.querySelector('.wf-atlas').append(replay);a.replay=replay;a.followToday=!location.hash||location.hash==='#journey';
  replay.onclick=()=>{const arrival=arrivalFor(ctx,ctx.T.days[a.current]);if(arrival)playCityInterlude(ctx,arrival.from,arrival.to,{replay:true});};
  const id = board.day?.id || (board.phase === 'after' ? items.at(-1).id : items[0].id);
  select(Math.max(0,items.findIndex(s=>s.id===id)),false);replay.hidden=!arrivalFor(ctx,ctx.T.days[a.current]);return a.dispose;
}
export function update(evt) {
  if(!active)return;
  const {ctx}=active;
  if(evt.type===EV.TICK_MIN){
    const b=ctx.core.getBoard(evt.detail.ms),d=b.inAir?ctx.T.flat.find(r=>r.it.kind==='flight'&&r.st===b.inAir.dep)?.day||b.day:b.day;
    const prev=active.liveDay;active.liveDay=d?.id;
    if(prev&&d&&prev!==d.id&&b.phase==='trip'&&active.followToday&&!document.hidden&&!document.querySelector('dialog[open],.sb-overlay')&&!document.querySelector('#v-journey')?.hidden){
      if(active.items[active.current].id===prev)ctx.nav.goDay(d.id,{source:'clock',noHash:true,anim:false});
      const arrival=arrivalFor(ctx,d);if(d.id===active.items[active.current].id&&arrival?.first===d.id)void playCityInterlude(ctx,arrival.from,arrival.to);
    }return;
  }
  if(evt.type!==EV.DAY_CHANGE)return;
  const {id,prev,source}=evt.detail,i=active.items.findIndex(s=>s.id===id);if(i<0)return;select(i,false);if(source!=='boot'&&source!=='clock')active.followToday=id===active.liveDay;
  const arrival=arrivalFor(ctx,ctx.T.days[i]);active.replay.hidden=!arrival;
  if(prev&&arrival?.first===id&&['route','nav','swipe','key'].includes(source))void playCityInterlude(ctx,arrival.from,arrival.to);
}
