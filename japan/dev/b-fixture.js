/* Network-free stand-ins (apart from the local JSON) until core.js is available. */
const params = new URLSearchParams(location.search);
const jstDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'});
const clock = value => {
  if (!value) return NaN;
  // URLSearchParams treats a literal '+' as a space in an unescaped ISO offset.
  value = value.trim().replace(/(\d:\d\d(?:\.\d+)?) (\d\d:?\d\d)$/, '$1+$2');
  if (/^\d{4}-\d\d-\d\d$/.test(value)) value += 'T00:00';
  if (!/(Z|[+-]\d\d:?\d\d)$/i.test(value)) value += '+09:00';
  return Date.parse(value);
};
function fixture(trip,base) {
  const days = trip.days, dayById = Object.fromEntries(days.map(d=>[d.id,d]));
  const flat = days.flatMap(day => day.items.map(it=>{
    const offset = day.city === 'Munich'?'+02:00':'+09:00';
    const st = Date.parse(day.date+'T'+it.t+offset);
    const flight = it.kind === 'flight' && trip.flights.find(f=>it.title.includes(f.no));
    const en = flight ? Date.parse(flight.to.time) : it.end ? Date.parse(day.date+'T'+it.end+offset) : st+3600000;
    return {it,day,st,en};
  })).sort((a,b)=>a.st-b.st);
  const start = Date.now(), now = () => base+(Date.now()-start);
  function getBoard(ms,dayId) {
    const flights = trip.flights, inAir = flights.find(f=>Date.parse(f.from.time)<=ms && ms<Date.parse(f.to.time));
    const phase = ms<Date.parse(flights[0].from.time)?'before':inAir?'inair':ms>=Date.parse(flights.at(-1).to.time)?'after':'trip';
    const day = dayById[dayId] || (phase==='before'?days[0]:phase==='after'?days.at(-1):days.find(d=>d.date===jstDate.format(ms)) || days[0]);
    const items = dayId ? flat.filter(x=>x.day===day) : flat;
    return {phase,day,inAir:inAir?{flight:inAir}:null,now:items.filter(x=>x.st<=ms && ms<x.en).at(-1),next:items.find(x=>x.st>ms),leaveBy:null};
  }
  function stationNo(d) {
    const i = days.indexOf(d);
    const rail = i===0 || i===days.length-1 ? 'MU' : /himeji/i.test(d.items[0]?.title) ? 'HM' : /nara/i.test(d.items[0]?.title) ? 'NR' : {Tokyo:'TK',Osaka:'OS',Kyoto:'KY'}[d.city];
    return rail+String(i).padStart(2,'0');
  }
  function dirUrl(from,to,mode) {
    const q = new URLSearchParams({api:1,destination:to,travelmode:mode==='walk'?'walking':mode==='taxi'?'driving':'transit'});
    if (from) q.set('origin',from); return 'https://www.google.com/maps/dir/?'+q;
  }
  function isOpenAt(it,ms) {
    const pair = /^[≈~]?(\d\d?:\d\d)[–−-](\d\d?:\d\d)(?:\s*\(.*\))?$/.exec(it.hours || '');
    if (!pair || it.closed) return {state:'unknown',until:null,label:it.transit?'':'Check hours'};
    const t = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
    const open = t >= pair[1].padStart(5,'0') && t < pair[2].padStart(5,'0');
    return {state:open?'open':'closed',until:open?pair[2]:null,label:open?'Open until '+pair[2]:'Closed now'};
  }
  const events = new Map(), bus = {
    on(k,fn){ if (!events.has(k)) events.set(k,new Set()); events.get(k).add(fn); },
    off(k,fn){ events.get(k)?.delete(fn); }, emit(k,v){ events.get(k)?.forEach(fn=>fn(v)); }
  };
  return {T:{trip,days,dayById,flat},core:{now,getBoard,stationNo,dirUrl,isOpenAt},marks:{},bus};
}
const scenarios = {Before:'2027-04-20T08:30:00+02:00','In flight':'2027-04-29T18:00:00+02:00','On trip':'2027-05-03T08:45:00+09:00',Home:'2027-05-13T17:00:00+02:00'};
function theme(value) {
  document.documentElement.dataset.theme = value==='dark'?'dark':'light';
  if (value==='sunlight') document.documentElement.dataset.contrast = 'more'; else delete document.documentElement.dataset.contrast;
}
function showDay(d) {
  const host = document.querySelector('#fixture-day'); if (!host) return;
  host.querySelector('h2').textContent = d.title; host.querySelector('p').textContent = d.summary;
  host.querySelector('ol').replaceChildren(...d.items.map(it=>{
    const li = document.createElement('li'), t = document.createElement('time'), text = document.createElement('span');
    t.textContent = it.t; text.textContent = it.title; li.append(t,text); return li;
  }));
}
export async function boot(mod) {
  const display = document.querySelector('select');
  display.value = params.get('contrast')==='more'?'sunlight':params.get('theme') || 'light';
  theme(display.value);
  display.addEventListener('change',()=>{ theme(display.value); const u = new URL(location); u.searchParams.delete('contrast'); u.searchParams.set('theme',display.value); history.replaceState(null,'',u);
    document.querySelectorAll('#scenarios a').forEach(a=>{const dest = new URL(a.href); dest.searchParams.delete('contrast'); dest.searchParams.set('theme',display.value); a.href = dest;}); });
  const res = await fetch('../data/trip.json'); if (!res.ok) throw new Error('Trip fixture unavailable');
  const base = clock(params.get('now'));
  const ctx = fixture(await res.json(),Number.isFinite(base)?base:Date.now());
  mod.mount(document.querySelector('#instrument'),ctx);
  ['tick:min','day:change'].forEach(type=>ctx.bus.on(type,detail=>mod.update({type,detail})));
  ctx.bus.on('day:change',({id})=>showDay(ctx.T.dayById[id]));
  const current = ctx.core.getBoard(ctx.core.now());
  const initial = ctx.T.dayById[params.get('day')] || current.day;
  mod.update({type:'day:change',detail:{id:initial.id}}); showDay(initial);
  const scenariosEl = document.querySelector('#scenarios');
  if (scenariosEl) for (const [label,value] of Object.entries(scenarios)) {
    const link = document.createElement('a'), url = new URL(location); url.searchParams.set('now',value);
    link.textContent = label; link.href = url;
    if (ctx.core.getBoard(clock(value)).phase===current.phase) link.setAttribute('aria-current','true'); scenariosEl.append(link);
  }
  window.setInterval(()=>ctx.bus.emit('tick:min',{ms:ctx.core.now()}),60000);
  document.documentElement.dataset.ready = 'true';
}
