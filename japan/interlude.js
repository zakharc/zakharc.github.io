import { esc, store, save } from './core.js';
import { dialogFrame, showFrame, closeFrame, filmBar, filmType, filmPlate, filmEngine, releaseFilm, pauseDayForFilm } from './welcome.js';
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
  // The shell can claim an arrival with a timestamp before its lazy import completes.
  // Only a boolean true acknowledges that this presenter actually opened it.
  const stamp=seen?.[to],age=Date.now()-stamp;
  const claimed=!!ctx.play?.interlude&&typeof stamp==='number'&&age>=0&&age<8000;
  const shown=Boolean(stamp)&&!claimed;
  if(!chapter||from===to||(!replay&&(shown||rm||document.hidden||document.querySelector('dialog[open],.sb-overlay'))))return Promise.resolve();
  if(current)current();
  document.querySelector('body > .c3d-trans')?.click(); // the full arrival replaces the short, skippable platform transition
  const dlg=dialogFrame('city-arrival','arrival-title'),[scene,a,b,title]=chapter;dlg.classList.add('cin-interlude');
  const kind=from==='Munich'||to==='Munich'?'flight':'shinkansen',transit=kind==='flight'?(to==='Munich'?'flight-home':'flight-out'):'shinkansen';
  dlg.innerHTML=`<div class="cin-film film-arrival">${filmBar('Arrivals','Skip arrival')}
    <div class="film-screen" aria-hidden="true"><div class="film-plate film-travelling">${filmPlate(transit,'passing')}</div><div class="film-plate film-destination">${filmPlate(scene,'destination')}</div><div class="film-backdrop"></div></div>
    <main class="film-lower"><div class="film-copy"><div class="film-rule" aria-hidden="true"></div><p class="film-slug">Arrival <i aria-hidden="true"></i> ${esc(from)} → ${esc(to)}</p>
    <div class="film-captions"><p>${filmType(a,{start:240,stagger:80})}</p><p>${filmType(b,{start:1950,stagger:55})}</p></div><h1 id="arrival-title">${filmType(title,{letters:true,start:3400,stagger:65})}</h1>
    <div class="film-foot"><p>Tap anywhere to continue</p><span class="film-clock" aria-hidden="true"><i></i></span></div></div></main></div>`;
  const resumeMap=pauseDayForFilm(ctx);
  return new Promise(resolve=>{
    let done=false,cleanup,standalone;const abort=new AbortController();const finish=()=>{
      if(done)return;done=true;clearTimeout(timer);abort.abort();standalone?.click();releaseFilm(cleanup);if(current===finish)current=null;closeFrame(dlg);resumeMap();resolve();
    };
    const timer=setTimeout(finish,rm?3500:7700);current=finish;
    dlg.addEventListener('click',finish);dlg.addEventListener('close',finish);dlg.addEventListener('cancel',e=>{e.preventDefault();finish();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();},{signal:abort.signal});
    showFrame(dlg);dlg.tabIndex=-1;dlg.focus({preventScroll:true});save(seenKey,{...(typeof seen==='object'&&seen||{}),[to]:true});
    void (async()=>{
      if(rm||new URLSearchParams(location.search).get('3d')==='0'||navigator.connection?.saveData)return;
      const engine=await filmEngine(ctx),play=ctx.playInterludeBackdrop||ctx.couple3d?.playInterlude||engine?.playInterlude;
      if(done||!play)return;
      const host=dlg.querySelector('.film-backdrop'),old=document.querySelector('body > .c3d-interlude');
      const result=play(kind,{from,to,lines:[a,b,title],el:host,theme:document.documentElement.dataset.theme,signal:abort.signal});
      // A v3 renderer emits its own poster dialog. Retire that layer rather than covering the
      // edge-to-edge print animation with a second card. v3.1 renderers draw inside host.
      const layer=document.querySelector('body > .c3d-interlude');if(layer&&layer!==old){standalone=layer;layer.click();standalone=null;}
      if(result?.skip||result?.destroy)cleanup=result;
      const handle=await result;if(handle?.skip||handle?.destroy)cleanup=handle;if(done)releaseFilm(cleanup);
    })().catch(()=>{if(!done)dlg.querySelector('.film-backdrop')?.replaceChildren();});
  });
}
