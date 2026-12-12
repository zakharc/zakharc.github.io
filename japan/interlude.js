import { esc, ic, store, save } from './core.js';
import { dialogFrame, showFrame, closeFrame, cinemaPoster } from './welcome.js';
const seenKey='jp27-interlude-seen';let current=null;
const chapters={
  Tokyo:['tokyo','The cabin lights lift.','A ribbon of river. A thousand little roofs.','Hello, Tokyo.'],
  Osaka:['osaka','The Nozomi eases to a stop.','Under the neon, the first takoyaki is still too hot to share.','Hello, Osaka.'],
  'Himeji / Kobe':['himeji-kobe','The castle lifts its white wings.','Save a little daylight for the harbour.','Hello, Himeji & Kobe.'],
  Nara:['nara','A bell carries across the grass.','Someone with antlers has come to meet us.','Hello, Nara.'],
  Kyoto:['kyoto','The river takes the noise away.','Two shadows, one lantern-lit lane.','Hello, Kyoto.'],
  Munich:['flight-home','One last look through the oval window.','The suitcase is heavier. So is the stamp book.','Home, together.']
};
const tokyoAgain=['tokyo-bay','Kyoto slips behind the glass.','This time, the bay lights feel familiar.','Tokyo, again.'];
const canonical=s=>({Himeji:'Himeji / Kobe','Himeji & Kobe':'Himeji / Kobe','Himeji/Kobe':'Himeji / Kobe'})[s]||s;
export const arrivalCity=(ctx,d)=>{if(!d)return '';const code=ctx.core.stationNo(d).slice(0,2);return ({MU:'Munich',HM:'Himeji / Kobe',NR:'Nara'})[code]||d.city;};
export function arrivalFor(ctx,d){if(!d)return null;const days=ctx.T.days;let i=days.findIndex(x=>x.id===d.id);if(i<0)return null;const to=arrivalCity(ctx,d);while(i>0 && arrivalCity(ctx,days[i-1])===to)i--;return i>0?{from:arrivalCity(ctx,days[i-1]),to,first:days[i].id}:null;}
/** An optional, bounded arrival scene. Tapping anywhere, Escape or backgrounding always ends it. */
export function playCityInterlude(ctx,fromCity,toCity,{replay=false}={}){
  const from=canonical(fromCity),to=canonical(toCity),chapter=to==='Tokyo'&&from==='Kyoto'?tokyoAgain:chapters[to];
  const seen=store(seenKey,{}),rm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!chapter||from===to||(!replay&&(seen?.[to]||rm||document.hidden||document.querySelector('dialog[open],.sb-overlay'))))return Promise.resolve();
  if(current)current();
  document.querySelector('body > .c3d-trans')?.click(); // the full arrival replaces the short, skippable platform transition
  const dlg=dialogFrame('city-arrival','arrival-title'),[scene,a,b,title]=chapter;dlg.classList.add('cin-interlude');
  dlg.innerHTML=`<div class="cin-page"><header class="cin-bar"><span class="cin-brand">roameo <span>/ Arrivals</span></span><button type="button" class="cin-skip">Skip ${ic('chevr')}</button></header><main class="cin-ticket"><div class="cin-window" aria-hidden="true">${cinemaPoster(scene,'arrival')}<span class="cin-serial">${esc(from)} → ${esc(to)}</span><div class="cin-backdrop"></div></div><div class="cin-copy"><p class="cin-kicker">Arrival · ${esc(to)}</p><p class="cin-line line-one">${esc(a)}</p><p class="cin-line line-two">${esc(b)}</p><h1 class="cin-hello" id="arrival-title">${esc(title)}</h1><p class="cin-date">Tap anywhere to continue</p></div></main></div>`;
  return new Promise(resolve=>{let done=false,cleanup,standalone;const abort=new AbortController();const finish=()=>{if(done)return;done=true;clearTimeout(timer);abort.abort();try{standalone?.click();cleanup?.destroy?.();}catch{}if(current===finish)current=null;closeFrame(dlg);resolve();};
    const timer=setTimeout(finish,rm?3000:6600);current=finish;dlg.addEventListener('click',finish);dlg.addEventListener('cancel',e=>{e.preventDefault();finish();});document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();},{signal:abort.signal});
    showFrame(dlg);save(seenKey,{...(typeof seen==='object'&&seen||{}),[to]:true});
    // A renderer can draw into this host without delaying the caption or extending the deadline.
    if(!rm)void (async()=>{
      const map=JSON.parse(document.querySelector('script[type=importmap]')?.textContent||'{}');
      const play=ctx.playInterludeBackdrop || ctx.couple3d?.playInterlude || (map.imports?.['./city3d.js']?(await import('./city3d.js')).playInterlude:null);
      if(done||!play)return;const host=dlg.querySelector('.cin-backdrop');const old=document.querySelector('body > .c3d-interlude');
      const result=play(from==='Munich'||to==='Munich'?'flight':'shinkansen',{from,to,lines:[a,b,title],el:host,signal:abort.signal});
      // Older renderer versions produce a standalone panel. Host its artwork inside our one
      // native dialog; the renderer keeps ownership of its own dismissal and animation timers.
      const layer=document.querySelector('body > .c3d-interlude');if(layer&&layer!==old){standalone=layer;layer.removeAttribute('aria-modal');layer.setAttribute('role','presentation');layer.setAttribute('aria-hidden','true');layer.inert=true;
        layer.querySelectorAll('button,.c3d-interlude-lines').forEach(el=>el.hidden=true);const svg=layer.querySelector('.c3d-poster svg');if(svg)svg.outerHTML=svg.outerHTML.replaceAll('jp-','arrival-back-jp-');host.append(layer);}
      cleanup=await result;if(done)cleanup?.destroy?.();
    })().catch(()=>{});
  });
}
