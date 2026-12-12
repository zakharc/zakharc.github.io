// A review is authored only by the person holding this phone. Shared marks stay in roles.js.
import { esc, ic, store, save, arr, str, dEn, dDM, kindOf, optKey } from './core.js';
import { cinemaPoster, closeFrame, dialogFrame, displayName, inkGlyph, showFrame } from './welcome.js';

let loadedRoles=null,active=null;
export const rolesFor=ctx=>ctx?.roles||loadedRoles;
export async function resolveRoles(ctx){
  if(rolesFor(ctx))return rolesFor(ctx);
  try{const map=JSON.parse(document.querySelector('script[type=importmap]')?.textContent||'{}');if(map.imports?.['./roles.js'])loadedRoles=await import('./roles.js');}catch{}
  return rolesFor(ctx);
}
/** CP1 keeps core.T itself effective, including the chronological board index. */
export const effectivePlan=ctx=>rolesFor(ctx)?.plan?.() || ctx?.T || null;
export const effectiveBoard=(ctx,ms)=>ctx.core.getBoard(ms);
const place=(ctx,d)=>({MU:'Munich',HM:'Himeji / Kobe',NR:'Nara'})[ctx.core.stationNo(d).slice(0,2)]||d.city;
const badge=(ctx,d)=>{const s=ctx.core.stationNo(d);return `<span class="badge-station" data-rail="${esc(s.slice(0,2))}">${esc(s)}</span>`;};
const glyphName=(ctx,who)=>`${inkGlyph(who)} ${displayName(ctx,who)}`;
const heroOf=ctx=>ctx.getHero?.()||(typeof ctx.hero==='function'?ctx.hero():ctx.hero)||window.__tabiji?.hero3d;
const progress=(api,who)=>api.reviewProgress(who)||{done:0,total:0};
const meter=(done,total,label)=>`<progress value="${Number(done)||0}" max="${Math.max(1,Number(total)||0)}" aria-label="${esc(label)}"></progress>`;
const realRole=w=>w==='me'||w==='her';
const relevant=new Set(['review:change','mark:change','plan:change','approve:change','quiz:answer','role:change','names:change']);
function overlay(ctx,kind,label){
  active?.close();const dlg=dialogFrame('plan-'+kind,'plan-'+kind+'-title');dlg.classList.add('rv-dialog');let settle;const finished=new Promise(r=>settle=r);const state={dlg,ctx,kind,closed:false,off:[],content:null,scene:null,close,finished};
  function close(){if(state.closed)return;state.closed=true;for(const fn of state.off.splice(0))fn();state.scene?.destroy?.();state.scene=null;closeFrame(dlg);if(!document.querySelector('dialog[open]'))heroOf(ctx)?.resume?.();if(ctx.play?.setMode)ctx.play.setMode('trip');else ctx.bus.emit('play:mode',{mode:'trip'});if(active===state)active=null;settle();}
  dlg.innerHTML=`<div class="rv-page"><header class="rv-bar"><div><p class="cin-kicker">roameo · Japan 2027</p><h1 id="plan-${kind}-title">${label}</h1></div><button type="button" class="cin-skip" data-rv="close">Back to journey ${ic('close')}</button></header><main class="rv-main"></main><p class="sr" role="status" data-announce></p></div>`;
  state.content=dlg.querySelector('.rv-main');dlg.addEventListener('click',e=>{if(e.target.closest('[data-rv=close]'))close();});dlg.addEventListener('close',()=>{if(!state.closed)close();});dlg.addEventListener('cancel',e=>{e.preventDefault();close();});active=state;showFrame(dlg);heroOf(ctx)?.pause?.();if(ctx.play?.setMode)ctx.play.setMode('review');else ctx.bus.emit('play:mode',{mode:'review'});return state;
}
function actionFailed(s){if(s.closed)return;let msg=s.dlg.querySelector('.rv-error');if(!msg){msg=document.createElement('p');msg.className='rv-error';msg.setAttribute('role','alert');s.content.prepend(msg);}msg.textContent='That action could not be saved. Please try again.';}
function subscribe(s,fn){let queued=false;const off=s.ctx.bus.on('*',(_d,t)=>{if(!relevant.has(t))return;if(!queued){queued=true;queueMicrotask(()=>{queued=false;if(!s.closed)fn(t);});}});if(typeof off==='function')s.off.push(off);}
function unavailable(s){s.content.innerHTML='<section class="rv-note"><h2>Review is not available in this copy.</h2><p>The itinerary is still yours to explore.</p><button class="btn" type="button" data-rv="close">Back to journey</button></section>';}
function cursorKey(ctx,who){return ctx.core.LK?.('review-cursor-'+who)||'jp27-review-cursor-'+who;}
function memory(ctx,who){const data=store(cursorKey(ctx,who),{});return {key:data?.key||'',later:Array.isArray(data?.later)?data.later:[]};}
function persist(s){if(s.who)save(cursorKey(s.ctx,s.who),{key:s.key,later:[...s.later]});}
function scrollCard(s){s.dlg.scrollTop=0;s.dlg.querySelector('.rv-main')?.scrollTo(0,0);}
function picks(ctx,it){const opts=arr(it.options).filter(o=>o?.title);if(!opts.length)return '';return `<div class="rv-options"><h3>Pick an option</h3>${opts.map(o=>{const key=optKey(it,o),mine=ctx.marks.pickOf(it.id,ctx.marks.role)===key;return `<button type="button" data-vote="${esc(key)}" aria-pressed="${mine}"><span>${esc(o.title)}</span><b>${mine?'Picked ✓':'Pick'}</b></button>`;}).join('')}</div>`;}
function renderStop(s,entry,queue,pr){
  const {ctx,api}=s,p=effectivePlan(ctx),r=p.itemById[entry.itemId];if(!r)return;const {day,it}=r,city=place(ctx,day),scene=ctx.core.sceneOf(day),key=entry.key;
  const old=s.content.querySelector('.rv-art');const oldKey=s.content.querySelector('.rv-card')?.dataset.key;
  const here=p.days.filter(d=>place(ctx,d)===city),cityDone=here.reduce((n,d)=>n+d.items.filter(i=>(!api.reviewable||api.reviewable(i))&&!!api.review(i.id,s.who)).length,0),cityLeft=queue.filter(q=>p.dayById[q.dayId]&&place(ctx,p.dayById[q.dayId])===city).length;
  s.content.innerHTML=`<article class="rv-card" data-key="${esc(key)}"><div class="rv-art"></div><div class="rv-details"><div class="rv-station">${badge(ctx,day)}<span>${esc(city)} · ${dEn(day.date)}</span></div><h2 tabindex="-1">${esc(it.title)}</h2><div class="rv-pills">${[it.t,kindOf(it).en,it.need,it.price].filter(Boolean).map(v=>`<span class="pill">${esc(str(v))}</span>`).join('')}</div>${it.cool||it.about?`<p class="rv-why">${esc(str(it.cool&&it.cool!=='—'?it.cool:it.about))}</p>`:''}${picks(ctx,it)}</div></article>
    <div class="rv-console"><div class="rv-progress"><div><span class="sum-ink ${s.who}">${esc(glyphName(ctx,s.who))} · ${pr.done} / ${pr.total} reviewed</span>${meter(pr.done,pr.total,'Stops reviewed')}</div><div><strong>${esc(city)} · ${cityDone}/${cityDone+cityLeft}</strong>${meter(cityDone,cityDone+cityLeft,city+' stops reviewed')}</div></div><div class="rv-actions"><button class="btn" data-rv="skip" type="button">Skip</button><button class="btn btn-go" data-rv="heart" type="button">♥ Heart</button><button class="btn" data-rv="later" type="button">Later</button></div><div class="rv-minor"><span>Swipe right to heart, left to skip.</span>${s.undo?'<button data-rv="undo" type="button">Undo</button>':''}</div></div>`;
  const fresh=s.content.querySelector('.rv-art');if(old)fresh.replaceWith(old);const art=old||fresh;
  if(s.scene){if(s.sceneDay!==day.id){s.sceneDay=day.id;s.scene.setDay?.(day.id,{scene});}}
  else{art.innerHTML=`<div class="rv-poster" aria-hidden="true">${cinemaPoster(scene,'rv')}</div><span class="cin-serial">Day ${day._i} · ${esc(city)}</span>${new URLSearchParams(location.search).get('3d')==='0'?'':'<button type="button" class="rv-3d" data-rv="scene">Explore in 3D</button>'}`;}
  if(oldKey!==key){scrollCard(s);const heading=s.content.querySelector('h2');heading.focus({preventScroll:true});s.dlg.querySelector('[data-announce]').textContent=`${pr.done} of ${pr.total} reviewed. ${it.title}`;}
}
function note(s,headline,description,actions){s.scene?.destroy?.();s.scene=null;s.sceneDay=null;s.content.innerHTML=`<section class="rv-note"><p class="cin-kicker">Review desk</p><h2 tabindex="-1">${esc(headline)}</h2><p>${esc(description)}</p><div class="rv-note-actions">${actions}</div></section>`;}
const button=(key,text,primary=false)=>`<button type="button" data-rv="${key}" class="btn${primary?' btn-go':''}">${esc(text)}</button>`;
function celebrate(s){s.celebrating=true;s.scene?.destroy?.();s.scene=null;const {ctx}=s;s.content.innerHTML=`<section class="rv-approve"><div class="rv-burst" aria-hidden="true">${Array.from({length:12},(_,i)=>`<i style="--i:${i}"></i>`).join('')}<b>✓</b></div><p class="cin-kicker">Two inks · One itinerary</p><h2 tabindex="-1">Plan approved.</h2><p><span class="sum-ink me">${esc(glyphName(ctx,'me'))}</span> &amp; <span class="sum-ink her">${esc(glyphName(ctx,'her'))}</span></p><p>The stops are chosen. The rest happens together.</p>${button('summary','Open summary',true)}</section>`;s.content.querySelector('h2').focus({preventScroll:true});}
function renderReview(s){if(s.closed||s.celebrating)return;const {ctx,api}=s,who=ctx.marks.role;
  if(!realRole(who)){note(s,'Whose review is this?','Choose your own traveller. A review is only written in that person’s ink.',button('as-me',glyphName(ctx,'me'))+button('as-her',glyphName(ctx,'her')));return;}
  if(s.who!==who){s.who=who;const saved=memory(ctx,who);s.key=saved.key;s.later=new Set(saved.later);s.undo=null;}
  const p=effectivePlan(ctx),q=api.reviewQueue(who).filter(e=>p.itemById[e.itemId]),keys=new Set(q.map(e=>e.key)),pr=progress(api,who);
  for(const k of s.later)if(!keys.has(k))s.later.delete(k);
  const choices=q.filter(e=>!s.later.has(e.key)),entry=choices.find(e=>e.key===s.key)||choices[0];s.key=entry?.key||'';s.entry=entry||null;persist(s);
  const focus=s.dlg.contains(document.activeElement)?document.activeElement?.closest('[data-rv],[data-vote]'):null,focusVote=focus?.dataset.vote,action=focus?.dataset.rv;
  if(entry)renderStop(s,entry,q,pr);
  else if(q.length)note(s,'Saved for later.',`${q.length} ${q.length===1?'stop is':'stops are'} waiting. Pick up here when you’re ready.`,button('revisit','Review later stops',true)+button('close','Take a break'));
  else{const gate=api.canApprove(),approval=api.approval(),approved=approval&&!approval.stale;
    if(approved)note(s,'The plan is approved.',`Approved by ${displayName(ctx,approval.by)}. Both travellers can open the same summary.`,button('summary','Open summary',true));
    else if(gate.ok)note(s,'That was the last stop.','Ready to stamp the plan with both your names?',button('approve','Approve the plan',true)+button('summary','Preview summary'));
    else{const r=Number(gate.missing?.review)||0,d=Number(gate.missing?.decisions)||0;note(s,'Your review is in.',`${r?r+' stops still need review. ':''}${d?d+' decisions still need agreement. ':''}The summary keeps both travellers’ progress together.`,(d?button('decide','Open decisions',true):'')+button('summary','Preview summary'));}if(s.undo&&!approved)s.content.querySelector('.rv-note-actions')?.insertAdjacentHTML('beforeend',button('undo','Undo last review'));}
  if(focusVote)s.content.querySelector(`[data-vote="${CSS.escape(focusVote)}"]`)?.focus({preventScroll:true});else if(action&&s.content.querySelector(`[data-rv="${CSS.escape(action)}"]`))s.content.querySelector(`[data-rv="${CSS.escape(action)}"]`).focus({preventScroll:true});
}
async function actionReview(s,action){if(s.closed||s.busy)return;const {ctx,api,entry}=s;
  if(action==='summary'){s.close();await openSummary(ctx);return;}
  if(action==='decide'){s.close();document.querySelector('.decision-entry')?.click();return;}
  if(action.startsWith('as-')){const r=action.slice(3);if(realRole(r))ctx.marks.setRole(r);renderReview(s);return;}
  if(action==='revisit'){s.later.clear();renderReview(s);return;}
  if(action==='undo'&&s.undo){const u=s.undo;s.undo=null;if(api.review(u.key,s.who)===u.value){api.setReview(u.key,u.before);s.key=u.key;}renderReview(s);return;}
  if(action==='approve'){if(!api.canApprove().ok){renderReview(s);return;}s.busy=true;try{const ok=await api.approve();if(!s.closed&&ok!==false&&api.approval())celebrate(s);else renderReview(s);}finally{s.busy=false;}return;}
  if(!entry)return;
  if(action==='poster'){s.scene?.destroy?.();s.scene=null;renderReview(s);return;}
  if(action==='scene'){const art=s.content.querySelector('.rv-art'),d=effectivePlan(ctx).dayById[entry.dayId];if(!art||!d||s.scene)return;
    try{const m=await import('./city3d.js');if(s.closed||!art.isConnected||s.entry?.key!==entry.key)return;if(!m.supports3D?.()){art.querySelector('button').textContent='Illustration mode';return;}s.sceneDay=d.id;heroOf(ctx)?.pause?.();s.scene=m.mountHero(art,{dayId:d.id,scene:ctx.core.sceneOf(d),tiltButton:false,theme:document.documentElement.dataset.theme});const back=document.createElement('button');back.type='button';back.dataset.rv='poster';back.className='rv-3d';back.textContent='Show illustration';art.append(back);}catch{if(art.isConnected&&art.querySelector('button'))art.querySelector('button').textContent='Illustration mode';}return;}
  if(action==='later'){s.later.add(entry.key);s.key='';s.undo=null;renderReview(s);return;}
  if(action!=='heart'&&action!=='skip')return;s.busy=true;
  try{const before=api.review(entry.key,s.who)||null;const result=await api.setReview(entry.key,action);if(result!==false){s.undo={key:entry.key,before,value:action};s.key='';s.later.delete(entry.key);}if(!s.closed)renderReview(s);}finally{s.busy=false;}
}
export async function openReview(ctx){const api=await resolveRoles(ctx);if(active?.kind==='review'){active.dlg.focus();return active.finished;}const s=overlay(ctx,'review','Review the plan');if(!api){unavailable(s);return s.finished;}
  Object.assign(s,{api,who:null,key:'',entry:null,later:new Set(),undo:null,busy:false,celebrating:false});subscribe(s,()=>{if(s.celebrating&&(!api.approval()||api.approval().stale))s.celebrating=false;renderReview(s);});
  s.dlg.addEventListener('click',e=>{const vote=e.target.closest('[data-vote]'),b=e.target.closest('[data-rv]');if(vote&&s.entry){const it=effectivePlan(ctx).itemById[s.entry.itemId]?.it,key=vote.dataset.vote;if(!it?.options?.some(o=>optKey(it,o)===key))return;ctx.marks.pick(it.id,ctx.marks.pickOf(it.id,s.who)===key?null:key);renderReview(s);}else if(b&&b.dataset.rv!=='close')void actionReview(s,b.dataset.rv).catch(()=>actionFailed(s));});
  let swipe=null;s.dlg.addEventListener('pointerdown',e=>{swipe=e.isPrimary&&e.button===0&&e.target.closest('.rv-card')&&!e.target.closest('button,a,input,.c3d-slot')?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;});s.dlg.addEventListener('pointercancel',()=>swipe=null);s.dlg.addEventListener('pointermove',e=>{if(swipe&&Math.abs(e.clientY-swipe.y)>22&&Math.abs(e.clientY-swipe.y)>Math.abs(e.clientX-swipe.x))swipe=null;});s.dlg.addEventListener('pointerup',e=>{if(!swipe||swipe.id!==e.pointerId)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;if(Math.abs(dx)>=65&&Math.abs(dx)>1.5*Math.abs(dy))void actionReview(s,dx>0?'heart':'skip').catch(()=>actionFailed(s));});
  renderReview(s);return s.finished;
}
function shareURL(){const url=new URL(location.href),trip=url.searchParams.get('trip');url.search='';if(trip&&/^[\w-]{1,60}$/.test(trip)&&!['seoul-busan-2026','sandbox'].includes(trip))url.searchParams.set('trip',trip);url.hash='summary';return url.href;}
function summaryHTML(ctx,api,opened){const p=effectivePlan(ctx),a=api.approval(),scores=api.quizScore(),who=['me','her'];
  const stat=Object.fromEntries(who.map(w=>[w,{hearts:0,skips:0,stamps:0,picks:0}]));
  const days=p.days.map(d=>{const stops=d.items.filter(i=>!i._removed),rows=stops.map(it=>{const chips=[];for(const w of who){const rev=api.review(it.id,w),pick=ctx.marks.pickOf(it.id,w),selected=(it.options||[]).find(o=>optKey(it,o)===pick),stamped=ctx.marks.stamp(it.id,w);if(rev==='heart')stat[w].hearts++;else if(rev==='skip')stat[w].skips++;if(stamped)stat[w].stamps++;if(selected)stat[w].picks++;
    const bits=[rev==='heart'?'♥ Heart':rev==='skip'?'Skip':'',selected?'Pick: '+selected.title:'',stamped?'Stamped':''].filter(Boolean);if(bits.length)chips.push(`<span class="sum-ink ${w}">${esc(glyphName(ctx,w))} · ${esc(bits.join(' · '))}</span>`);}
    return `<li><time>${esc(it.t||'')}</time><div><b>${esc(it.title)}</b>${chips.length?`<div class="sum-chips">${chips.join('')}</div>`:''}${arr(it._notes).map(n=>`<small class="sum-note">Agreed note: ${esc(n.text)}</small>`).join('')}</div></li>`;}).join('');return `<details class="sum-day" data-dayid="${esc(d.id)}" ${opened.has(d.id)?'open':''}><summary>${badge(ctx,d)}<span>${esc(place(ctx,d))} · ${dEn(d.date)}</span>${ic('chev')}</summary><h3>${esc(d.title)}</h3><ol>${rows}</ol></details>`;});
  return `<section class="sum-cover"><p class="cin-kicker">${a?(a.stale?'Updated since approval':'Approved itinerary'):'Draft itinerary'}</p><h2>Japan, together.</h2><p>${esc(glyphName(ctx,'me'))} &amp; ${esc(glyphName(ctx,'her'))} · ${p.days.length} days</p></section><div class="sum-stats">${who.map(w=>`<section><h3 class="sum-ink ${w}">${esc(glyphName(ctx,w))}</h3><dl>${Object.entries({'Hearts':stat[w].hearts,'Skips':stat[w].skips,'Picks':stat[w].picks,'Stamps':stat[w].stamps,'Quiz':`${scores?.[w]?.ok||0}/${scores?.[w]?.n||0}`}).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`).join('')}</div><div class="sum-tools">${button('share','Share summary',true)}${button('copy','Copy link')}${button('print','Print')}</div><p data-share-status role="status">${ctx.syncStatus?.()?.pending?'Changes are saved on this phone; the shared link updates after sync.':''}</p><div class="sum-days">${days.join('')}</div>`;
}
export async function openSummary(ctx){const api=await resolveRoles(ctx);if(active?.kind==='summary')return active.finished;const s=overlay(ctx,'summary','Journey summary');s.dlg.classList.add('jp-summary');if(!api){unavailable(s);return s.finished;}
  let expanded=new Set(),printState=null;const render=()=>{expanded=new Set([...s.content.querySelectorAll('details[open]')].map(e=>e.dataset.dayid));s.content.innerHTML=summaryHTML(ctx,api,expanded);};render();subscribe(s,render);
  const before=()=>{if(printState)return;printState=[...s.content.querySelectorAll('.sum-day')].map(d=>[d,d.open]);printState.forEach(([d])=>d.open=true);},after=()=>{printState?.forEach(([d,v])=>d.open=v);printState=null;};
  window.addEventListener('beforeprint',before);window.addEventListener('afterprint',after);s.off.push(()=>{window.removeEventListener('beforeprint',before);window.removeEventListener('afterprint',after);if(location.hash==='#summary')history.replaceState(history.state,'','#journey');});
  s.dlg.addEventListener('click',async e=>{const k=e.target.closest('[data-rv]')?.dataset.rv;if(!['share','copy','print'].includes(k))return;const url=shareURL(),message=s.content.querySelector('[data-share-status]');
    if(k==='print'){before();window.print();return;}
    if(k==='share'&&navigator.share){try{await navigator.share({title:'Japan 2027 · Our journey',text:'Our Japan itinerary, picks and stamps.',url});return;}catch(err){if(err?.name==='AbortError')return;}}
    try{await navigator.clipboard.writeText(url);message.textContent='Summary link copied.';}catch{message.innerHTML='Copy this summary link: <input class="sum-url" readonly aria-label="Summary link">';const input=message.querySelector('input');input.value=url;input.focus();input.select();}
  });return s.finished;
}
