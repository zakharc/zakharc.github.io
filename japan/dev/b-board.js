/* The application owns the clock and forwards tick:min to update(). No background timers. */
let active;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const svg = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const sign = svg('<rect x="3" y="4.5" width="18" height="14" rx="2.5"/><path d="M7 9h3m4 0h3m-10 5h10M8 19v2m8-2v2"/>');
const go = svg('<path d="M5 18l11-11m-8 0h8v8"/>');
const plane = svg('<path d="M3 9.5l4 2h3l-2-7 2-.4 5 7.4h4c1.4 0 2 .7 2 1.4s-.7 1.3-2 1.3h-4l-5 5.2-1.6-.4 1.7-4.8h-4L3 11z"/>');
const book = svg('<path d="M4 5.5c2.5-1.3 5.5-1.1 8 .5 2.5-1.6 5.5-1.8 8-.5v13c-2.5-1.4-5.5-1.2-8 .5-2.5-1.7-5.5-1.9-8-.5zM12 6v13"/>');
const loc = it => !it ? '' : Number.isFinite(it.lat) && Number.isFinite(it.lng) ? `${it.lat},${it.lng}` : [it.title,it.area].filter(Boolean).join(', ');
// A transfer's destination can precede a completely different stop after a break.
const nearby = (a,b) => [a?.lat,a?.lng,b?.lat,b?.lng].every(Number.isFinite) && Math.hypot((a.lat-b.lat)*111,(a.lng-b.lng)*111*Math.cos(b.lat*Math.PI/180)) <= 1.5;
const time = iso => String(iso || '').slice(11,16);
const dateFmt = new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const civilDate = iso => dateFmt.format(new Date(iso.slice(0,10)+'T12:00Z')).replace(',','');
const modeName = {walk:'walk',taxi:'taxi',train:'train',shinkansen:'Shinkansen',metro:'metro',bus:'bus',flight:'flight',ferry:'ferry',transit:'transit'};
const heading = (label, meta) => `<header class="wf-board-head"><p>${sign}${esc(label)}</p>${meta}</header>`;
const pill = (text,tone='',description='') => `<span class="pill${tone?' wf-'+tone:''}"${description?' title="'+esc(description)+'"':''}>${esc(text)}</span>`;
const badge = station => `<span class="badge-station" data-rail="${esc(station.slice(0,2))}">${esc(station)}</span>`;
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

function nextBoard(b, ms, {core,T}) {
  const row = b.next || b.now, it = row?.it || row?.item || row;
  if (!it?.title) return heading('Departure board',pill('Japan time'))+'<h2 class="wf-title">Free time</h2><p class="wf-summary">No more scheduled stops. The rest of the day is yours.</p>';
  const day = row.day || T.days.find(d => d.items.some(i => i.id === it.id)) || b.day;
  const i = day?.items.findIndex(v => v.id === it.id) ?? -1;
  const previous = day?.items[i-1];
  const leg = it.transit || (previous?.kind === 'transit' && nearby(previous,it) ? previous.transit : null);
  const mode = leg?.mode || 'transit';
  const from = leg?.from || loc(previous);
  const to = it.transit?.to || loc(it);
  const url = to && core.dirUrl(from,to,mode);
  const open = core.isOpenAt(it,ms);
  const kind = it.kind === 'cafe' ? 'Café' : (it.kind || 'Stop').replace(/^./, c=>c.toUpperCase());
  const legText = leg ? [leg.duration,modeName[mode] || 'transit'].filter(Boolean).join(' ') : '';
  const price = it.price || it.transit?.cost;
  const priceLabel = price?.split(';')[0].trim();
  const station = day && core.stationNo(day);
  return heading(b.next ? 'Next stop' : 'At this stop',station ? badge(station) : '')+
    `<div class="wf-next-main"><div class="wf-next-when"><time>${esc(it.t || '—')}</time><span>${esc(kind)}</span></div><h2 class="wf-title">${esc(it.title)}</h2></div>
    <div class="wf-next-foot"><div class="wf-details">${legText ? pill(legText) : ''}${open?.label ? pill(open.label,open.state==='open'?'open':'') : (!it.transit ? pill('Check hours') : '')}${price ? pill(priceLabel,'price',priceLabel!==price?price:'') : ''}</div>
    ${url ? `<a class="btn btn-go" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Go: directions to ${esc(it.title)}">Go ${go}</a>` : ''}</div>`;
}

function flightBoard(b, ms, {T}) {
  const flights = T.trip.flights;
  if (b.phase === 'after') {
    const home = flights.at(-1)?.to;
    return heading('Journey complete',pill('Arrived'))+`<div class="wf-arrived"><div><h2 class="wf-title">${home?.city?'Back in '+esc(home.city):'Welcome home'}.</h2><p class="wf-summary">Revisit the stops you stamped along the way.</p></div><a class="btn btn-go" href="#stamps">${book}Stamp book</a></div>`;
  }
  const air = b.phase === 'inair';
  const f = air ? (flights.find(f => Date.parse(f.from.time) <= ms && ms < Date.parse(f.to.time)) || b.inAir?.flight) : flights[0];
  if (!f?.from || !f?.to) return heading('Departure board','')+'<p class="wf-summary">No scheduled flight.</p>';
  const end = air ? f.to : f.from;
  return heading(air?'In the air':'Departure board',`<span class="wf-service">${plane}${esc(f.no)}</span>`)+
    `<div class="wf-flight-grid"><div class="wf-flight-route"><p class="wf-meta">${air?'En route':'Outbound flight'}</p><h2 class="wf-airports"><span>${esc(f.from.code)}</span><span class="wf-flight-arrow" aria-label="to">→</span><span>${esc(f.to.code)}</span></h2><p class="wf-summary">${esc(f.from.city)} to ${esc(f.to.city)}</p></div>
    ${timer(air?['hours','minutes']:['days','hours','minutes'])}</div>
    <div class="wf-flight-foot"><span class="wf-meta">${air?'Landing':'Departure'}</span><span><b>${esc(civilDate(end.time))}</b> · <time datetime="${esc(end.time)}">${esc(time(end.time))}</time> ${esc(end.city)} time</span></div>`;
}

function render(ms) {
  if (!active) return;
  const {el,ctx} = active;
  ms = Number.isFinite(ms) ? ms : Number(ctx.core.now());
  const b = ctx.core.getBoard(ms);
  const html = b.phase === 'trip' ? nextBoard(b,ms,ctx) : flightBoard(b,ms,ctx);
  if (html !== active.html) {
    const focusedGo = document.activeElement?.matches('.btn-go') && el.contains(document.activeElement);
    active.html = html; el.innerHTML = html; el.dataset.phase = b.phase;
    if (focusedGo) el.querySelector('.btn-go')?.focus({preventScroll:true});
  }
  if (el.querySelector('[role=timer]')) {
    const air = b.phase === 'inair', f = air ? (ctx.T.trip.flights.find(f => Date.parse(f.from.time) <= ms && ms < Date.parse(f.to.time)) || b.inAir?.flight) : ctx.T.trip.flights[0];
    paintTime(el,Date.parse((air?f.to:f.from).time)-ms,air?'Time to landing':'Time to take-off');
  }
}
export function mount(el,ctx) {
  active?.dispose();
  el.classList.add('wf-board','board','strip-shinkansen');
  const state = {el,ctx,dispose() {
    if (active !== state) return;
    el.replaceChildren(); el.classList.remove('wf-board','board','strip-shinkansen'); delete el.dataset.phase; active = null;
  }};
  active = state; render(); return state.dispose;
}
export function update(evt) { render(evt?.detail?.ms ?? evt?.ms); }
