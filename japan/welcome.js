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
  let paused=null;const pauseMap=()=>{const h=ctx.getHero?.()||(typeof ctx.hero==='function'?ctx.hero():ctx.hero)||window.__tabiji?.hero3d;if(h&&h!==paused){h.pause?.();paused=h;}};pauseMap();const off=ctx.bus.on?.('tick:sec',pauseMap);
  let resolve;opening=new Promise(r=>resolve=r);const promise=opening;
  function mode(name){if(ctx.play?.setMode)ctx.play.setMode(name);else ctx.bus.emit('play:mode',{mode:name});}
  function finish(r){if(!dlg.isConnected)return;mountSerial++;controller?.destroy?.();controller=null;save(seenKey,Date.now());closeFrame(dlg);if(typeof off==='function')off();if(!document.querySelector('dialog[open]'))paused?.resume?.();opening=null;mode('trip');resolve(r);}
  function confirm(r){if(!validRole(r))return;if(ctx.marks.role!==r)ctx.marks.setRole(r);finish(r);}
  const bar=`<header class="cin-bar"><span class="cin-brand">roameo <span> / Japan</span></span><button type="button" class="cin-skip" data-skip>Go to planner ${ic('arrow')}</button></header>`;
  function intro(){stage=0;mode('welcome');dlg.innerHTML=`<div class="cin-page">${bar}<main class="cin-ticket"><div class="cin-window" aria-hidden="true">${cinemaPoster('shinkansen','intro')}<span class="cin-serial">MUC → HND</span></div><div class="cin-copy"><p class="cin-kicker">Travel journal · For two</p><h1 id="welcome-title">Japan <span>2027</span></h1><p class="cin-lead">Fifteen days, three cities, one trail.</p><p class="cin-date">29 April — 13 May 2027</p><button type="button" class="btn btn-go cin-primary" data-begin>Begin the journey ${ic('arrow')}</button></div></main></div>`;}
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
  function picker(){stage=1;mode('select');dlg.innerHTML=`<div class="cin-page">${bar}<main class="cin-ticket cin-select"><div class="cin-cast"><div class="cin-figures" aria-hidden="true"><div class="cin-figure" data-figure="me">${portrait('me')}</div><div class="cin-figure" data-figure="her">${portrait('her')}</div></div><div class="cin-model"></div><span class="cin-serial">Passenger select</span></div><div class="cin-copy"><p class="cin-kicker">Two travellers · Two inks</p><h1 id="welcome-title">Who’s travelling?</h1><p class="cin-lead">Choose the person holding this phone.</p><div class="cin-player-nav"><button type="button" data-cycle class="ib" aria-label="Previous player">${ic('back')}</button><strong data-name aria-live="polite"></strong><button type="button" data-cycle class="ib" aria-label="Next player">${ic('chevr')}</button></div><div class="cin-players">${['me','her'].map(r=>`<button type="button" data-player="${r}">${inkGlyph(r)} ${esc(displayName(ctx,r))}</button>`).join('')}</div><button type="button" class="btn btn-go cin-primary" data-confirm>That’s me ${ic('check')}</button></div></main></div>`;repaint();dlg.querySelector('[data-confirm]').focus({preventScroll:true});void mountTurntable();}
  dlg.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-skip'))finish(role);else if(b.hasAttribute('data-begin'))validRole(preset)?finish(preset):picker();else if(b.hasAttribute('data-confirm'))confirm(selected);else if(b.dataset.player)choose(b.dataset.player);else if(b.hasAttribute('data-cycle'))choose(selected==='me'?'her':'me');});
  dlg.addEventListener('close',()=>{if(dlg.isConnected)finish(role);});dlg.addEventListener('cancel',e=>{e.preventDefault();finish(role);});dlg.addEventListener('keydown',e=>{if(stage===1&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.closest('.cin-model')){e.preventDefault();e.stopPropagation();choose(selected==='me'?'her':'me');}});
  let swipe=null;dlg.addEventListener('pointerdown',e=>{swipe=stage===1&&e.isPrimary&&e.target.closest('.cin-cast')&&!e.target.closest('.cin-model')?{x:e.clientX,y:e.clientY}:null;});dlg.addEventListener('pointercancel',()=>swipe=null);dlg.addEventListener('pointerup',e=>{if(swipe&&Math.abs(e.clientX-swipe.x)>42&&Math.abs(e.clientY-swipe.y)<36)choose(selected==='me'?'her':'me');swipe=null;});
  if(selectOnly)picker();else intro();showFrame(dlg);dlg.querySelector(selectOnly?'[data-confirm]':'[data-begin]').focus({preventScroll:true});return promise;
}
