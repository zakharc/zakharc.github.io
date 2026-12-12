// A ticket for two. The planner is already mounted behind this optional first-run introduction.
import { poster } from './art.js';
import { esc, ic, store, save } from './core.js';

let opening=null;
const seenKey='jp27-welcomed';
export const inkGlyph=who=>who==='her'?'◆':'●';
export const displayName=(ctx,who)=>(typeof ctx.roles?.names==='function'?ctx.roles.names():ctx.roles?.names)?.[who] || ctx.marks?.S?.remote?.names?.[who] || ctx.core.nameOf(who);
export function dialogFrame(id,title){
  const dlg=document.createElement('dialog');dlg.id=id;dlg.className='jp-cinema';dlg.setAttribute('aria-labelledby',title);document.body.append(dlg);return dlg;
}
export function closeFrame(dlg){if(dlg.open)dlg.close();dlg.remove();if(!document.querySelector('dialog[open]'))document.documentElement.classList.remove('lock');}
export function showFrame(dlg){dlg.showModal();document.documentElement.classList.add('lock');}
export const cinemaPoster=(scene,prefix)=>poster(scene,{theme:document.documentElement.dataset.theme}).replaceAll('jp-',prefix+'-jp-');
/** Missing optional modules must not generate a failed network request on an offline/partial build. */
export async function characters(ctx){
  if(ctx.couple3d)return ctx.couple3d;
  if(ctx.play?.load)return ctx.play.load('couple3d');
  try {const map=JSON.parse(document.querySelector('script[type=importmap]')?.textContent||'{}');if(map.imports?.['./couple3d.js'])return await import('./couple3d.js');}catch{}
  return null;
}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export const filmBar=(chapter,skip='Skip intro')=>`<header class="film-bar"><span class="film-mast">roameo <span>${esc(chapter)}</span></span><button type="button" class="film-skip" data-skip>${esc(skip)} ${ic('chevr')}</button></header>`;
/** One accessible string; the individually masked pieces can move without stuttering in a screen reader. */
export function filmType(text,{letters=false,start=0,stagger=65}={}){
  let n=0;const words=String(text).split(/\s+/).filter(Boolean).map(word=>`<span class="film-word">${(letters?[...word]:[word]).map(part=>`<span class="film-mask"><span style="--cue:${start+stagger*n++}ms">${esc(part)}</span></span>`).join('')}</span>`).join(' ');
  return `<span class="sr">${esc(text)}</span><span class="film-type" aria-hidden="true">${words}</span>`;
}
export function filmPlate(scene,prefix){
  // Use the same illustration as the planner, but remove its inset print border for projection.
  const svg=cinemaPoster(scene,prefix).replace(/<rect x="8" y="8" width="624"[^>]*\/>/,'');
  return scene==='shinkansen'?svg.replace('xMidYMid slice','xMaxYMid slice'):svg;
}
export async function filmEngine(ctx){
  if(ctx.cinema)return ctx.cinema;
  if(ctx.couple3d?.playWelcome)return ctx.couple3d;
  try{const map=JSON.parse(document.querySelector('script[type=importmap]')?.textContent||'{}');if(map.imports?.['./city3d.js'])return await import('./city3d.js');}catch{}
  return null;
}
/** Release both early-skippable controllers and completed-but-idling renderers. */
export function releaseFilm(handle){try{handle?.skip?.();}catch{}try{handle?.destroy?.();}catch{}}
/** The movie and map share a renderer. Pause the raw controller, including one mounted
 * asynchronously while the film is open; restore it only after the presentation is gone. */
export function pauseDayForFilm(ctx){
  let paused=null;const map=document.getElementById('day-3d-slot');
  const pause=()=>{const h=ctx.getHero?.()||(typeof ctx.hero==='function'?ctx.hero():ctx.hero)||window.__tabiji?.hero3d;const raw=h&&'raw' in h?h.raw:h;if(raw){raw.pause?.();paused=raw;}};
  pause();const observer=new MutationObserver(pause);if(map)observer.observe(map,{childList:true,subtree:true});const off=ctx.bus.on?.('tick:sec',pause);
  return ()=>{observer.disconnect();if(typeof off==='function')off();if(!document.querySelector('dialog[open]'))paused?.resume?.();};
}
function portrait(who){
  const her=who==='her',colour=her?'#0f9488':'#d6336c';
  return `<svg viewBox="0 0 120 135" aria-hidden="true"><ellipse cx="60" cy="125" rx="33" ry="6" fill="#1d2a4d" opacity=".14"/><g stroke="#1d2a4d" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M44 76h30l-1 44-12 1-3-31-3 31-12-1z" fill="${her?'#39404d':'#445b76'}"/><path d="M40 118q7-3 16 1l1 5H38q-1-3 2-6zm22 1q8-3 14-1l6 6H61z" fill="#f7f7f5"/><path d="M40 51q18-10 35 0l11 30-7 4-9-18 4 23-34 1 4-26-8 20-7-4z" fill="${her?'#30394c':'#d7e5df'}"/><path d="m50 50 9 10 10-10-4 9-6 7-8-7Z" fill="${colour}"/><path d="M48 22q10-12 24 0l1 15q-3 13-14 14-12-1-14-14z" fill="#f5c69d"/>${her?'<path d="M43 40q-6-27 12-29 23-4 23 23l3 15-9-4-1-20q-7 8-21 7l-4 15z" fill="#382e37"/>':'<path d="m44 32-2-9q4-16 20-13l9 4 5 7-4 10-3-10q-8 7-22 8z" fill="#463538"/>'}<path d="m53 36 2 .3m8 0 2-.3m-10 5q4 3 8-1" fill="none"/><path d="m47 55 21 24" stroke="${colour}" stroke-width="4"/><rect x="61" y="72" width="17" height="16" rx="4" fill="${colour}"/></g></svg>`;
}
const validRole=r=>r==='me'||r==='her';
/** First open only; replay bypasses the seen/phase guards but still honours a preset ?as=. */
export function mountWelcome(ctx,{replay=false,selectOnly=false}={}){
  if(opening)return opening;
  const qs=new URLSearchParams(location.search),preset=qs.get('as'),role=!selectOnly&&validRole(preset)?preset:ctx.marks.role;
  const phase=ctx.core.getBoard(ctx.core.now()).phase;
  if(!replay&&qs.get('welcome')==='0')return Promise.resolve(role);
  if(!replay&&qs.get('welcome')!=='1'&&(store(seenKey,false)||['trip','inair'].includes(phase)||location.hash.length>1||document.querySelector('dialog[open]')))return Promise.resolve(role);
  const dlg=dialogFrame('journey-welcome','welcome-title');let selected=validRole(role)?role:'her',controller=null,kit=null,stage=0,mountSerial=0;
  let backdrop=null,deadline=0,fallthrough=0,sceneAbort=null;
  const resumeMap=pauseDayForFilm(ctx);
  let resolve;opening=new Promise(r=>resolve=r);const promise=opening;
  function mode(name){if(ctx.play?.setMode)ctx.play.setMode(name);else ctx.bus.emit('play:mode',{mode:name});}
  function stopFilm(){clearTimeout(deadline);clearTimeout(fallthrough);sceneAbort?.abort();sceneAbort=null;releaseFilm(backdrop);backdrop=null;}
  function finish(r){if(!dlg.isConnected)return;mountSerial++;stopFilm();controller?.destroy?.();controller=null;save(seenKey,Date.now());closeFrame(dlg);resumeMap();opening=null;mode('trip');resolve(r);}
  function confirm(r){if(!validRole(r))return;if(ctx.marks.role!==r)ctx.marks.setRole(r);finish(r);}
  function intro(){
    stage=0;mode('welcome');dlg.dataset.stage='welcome';
    dlg.innerHTML=`<div class="cin-film film-departure">${filmBar('Departures')}
      <div class="film-screen" aria-hidden="true"><div class="film-plate" data-plate="train">${filmPlate('shinkansen','intro')}</div><div class="film-backdrop"></div></div>
      <main class="film-lower"><div class="film-copy"><div class="film-rule" aria-hidden="true"></div><p class="film-slug">Journey for two <i aria-hidden="true"></i> MUC → HND</p>
      <h1 id="welcome-title">${filmType('Japan',{letters:true,start:300,stagger:95})} <em>${filmType('2027',{letters:true,start:1000,stagger:80})}</em></h1>
      <p class="film-lead">${filmType('Fifteen days, three cities, one trail.',{start:1550,stagger:95})}</p>
      <div class="film-foot"><p>29 April — 13 May 2027</p><div class="film-call"><button type="button" class="btn film-primary" data-begin hidden>Begin the journey ${ic('arrow')}</button></div></div></div></main></div>`;
    const host=dlg.querySelector('.film-backdrop'),begin=dlg.querySelector('[data-begin]'),alive=()=>dlg.isConnected && stage===0 && host.isConnected;
    // The print version has a small train arrival of its own when a renderer is absent or declined.
    const train=dlg.querySelector('.film-plate svg g:has(> rect[y="258"])');train?.classList.add('film-ink-train');
    function ready(){if(!alive()||!begin.hidden)return;clearTimeout(deadline);clearTimeout(fallthrough);begin.hidden=false;dlg.dataset.ready='true';}
    sceneAbort=new AbortController();const signal=sceneAbort.signal;
    // Never leave an invisible primary action if a module/driver hangs. Stop the cinematic first.
    deadline=setTimeout(()=>{if(alive()){stopFilm();ready();}},reduced()?1800:10000);
    const fallback=()=>{if(alive())fallthrough=setTimeout(ready,reduced()?0:3650);};
    void (async()=>{
      if(reduced()||qs.get('3d')==='0'||navigator.connection?.saveData){fallback();return;}
      const engine=await filmEngine(ctx),play=ctx.playWelcomeBackdrop||engine?.playWelcome;
      if(!alive()||signal.aborted)return;
      if(typeof play!=='function'||(!ctx.playWelcomeBackdrop&&engine?.supports3D?.()===false)){fallback();return;}
      const h=await play(host,{theme:document.documentElement.dataset.theme,role:role||null,signal});
      if(!alive()||signal.aborted){releaseFilm(h);return;}backdrop=h;
      if(!h?.done){fallback();return;}await h.done;ready();
    })().catch(()=>{if(alive()){releaseFilm(backdrop);backdrop=null;host.replaceChildren();fallback();}});
  }
  function repaint(){
    const name=displayName(ctx,selected);dlg.querySelector('[data-name]').textContent=`${inkGlyph(selected)} ${name}`;dlg.querySelector('[data-name]').dataset.who=selected;
    for(const b of dlg.querySelectorAll('[data-player]'))b.setAttribute('aria-pressed',String(b.dataset.player===selected));
    const art=dlg.querySelector('.cin-cast');art.dataset.selected=selected;
  }
  async function mountTurntable(){
    const serial=++mountSerial;kit ||= await characters(ctx);if(!dlg.isConnected||stage!==1||mountSerial!==serial||!kit?.mountCharacterSelect)return;
    const host=dlg.querySelector('.cin-model');controller?.destroy?.();controller=null;
    try{const next=await kit.mountCharacterSelect(host,{selected,controls:false,theme:document.documentElement.dataset.theme,onChange:r=>choose(r,true),onConfirm:confirm});
      if(!dlg.isConnected||serial!==mountSerial){next?.destroy?.();return;}controller=next;if(controller?.setSelected){controller.setSelected(selected);for(const b of host.querySelectorAll('button,[role=radiogroup]')){b.hidden=true;b.inert=true;}}if(host.childNodes.length)dlg.querySelector('.cin-cast').classList.add('has-model');}catch{dlg.querySelector('.cin-cast')?.classList.remove('has-model');}
  }
  function choose(r,fromModel=false){if(!validRole(r)||r===selected||stage!==1)return;selected=r;repaint();if(!fromModel&&controller){if(controller.setSelected)controller.setSelected(r);else void mountTurntable();}}
  function picker(){
    stage=1;stopFilm();mode('select');dlg.dataset.stage='select';delete dlg.dataset.ready;
    dlg.innerHTML=`<div class="cin-player-film">${filmBar('Passengers','Go to planner')}
      <div class="cin-cast"><div class="cin-figures" aria-hidden="true"><div class="cin-figure" data-figure="me">${portrait('me')}</div><div class="cin-figure" data-figure="her">${portrait('her')}</div></div><div class="cin-model"></div></div>
      <main class="player-desk"><div class="player-inner"><div class="film-rule" aria-hidden="true"></div><p class="cin-kicker">Player select</p><h1 id="welcome-title">Who’s travelling?</h1>
      <p class="player-hint">Choose the person holding this phone.</p><div class="player-line"><div class="cin-player-nav"><button type="button" data-cycle class="ib" aria-label="Previous player">${ic('back')}</button>
      <div class="cin-players">${['me','her'].map(r=>`<button type="button" data-player="${r}">${inkGlyph(r)} ${esc(displayName(ctx,r))}</button>`).join('')}</div><button type="button" data-cycle class="ib" aria-label="Next player">${ic('chevr')}</button></div>
      <button type="button" class="btn btn-go cin-primary" data-confirm>That’s me ${ic('check')}</button></div><span class="sr" data-name aria-live="polite"></span></div></main></div>`;
    repaint();dlg.querySelector('[data-confirm]').focus({preventScroll:true});void mountTurntable();
  }
  dlg.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-skip'))finish(role);else if(b.hasAttribute('data-begin'))validRole(preset)?finish(preset):picker();else if(b.hasAttribute('data-confirm'))confirm(selected);else if(b.dataset.player)choose(b.dataset.player);else if(b.hasAttribute('data-cycle'))choose(selected==='me'?'her':'me');});
  dlg.addEventListener('close',()=>{if(dlg.isConnected)finish(role);});dlg.addEventListener('cancel',e=>{e.preventDefault();finish(role);});dlg.addEventListener('keydown',e=>{if(stage===1&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.closest('.cin-model')){e.preventDefault();e.stopPropagation();choose(selected==='me'?'her':'me');}});
  let swipe=null;dlg.addEventListener('pointerdown',e=>{swipe=stage===1&&e.isPrimary&&e.target.closest('.cin-cast')&&!e.target.closest('.cin-model')?{x:e.clientX,y:e.clientY}:null;});dlg.addEventListener('pointercancel',()=>swipe=null);dlg.addEventListener('pointerup',e=>{if(swipe&&Math.abs(e.clientX-swipe.x)>42&&Math.abs(e.clientY-swipe.y)<36)choose(selected==='me'?'her':'me');swipe=null;});
  if(selectOnly)picker();else intro();showFrame(dlg);dlg.tabIndex=-1;if(selectOnly)dlg.querySelector('[data-confirm]').focus({preventScroll:true});else dlg.focus({preventScroll:true});return promise;
}
