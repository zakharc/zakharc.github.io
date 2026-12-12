const RANKS=[{r:'dai-kichi',en:'Great blessing',w:14},{r:'kichi',en:'Blessing',w:22},{r:'chū-kichi',en:'Middle blessing',w:20},{r:'shō-kichi',en:'Small blessing',w:16},{r:'sue-kichi',en:'Blessing yet to come',w:16},{r:'kyō · tie it at the shrine',en:'Bad luck',w:12,bad:1}];
const LINES={
  travel:['Travel','The train you need is already on the platform. Walk, don\'t run.','A wrong turn leads to the best alley of the trip.','Sit on the right side of the Shinkansen — Fuji may be watching.','Your suitcase rides ahead by takkyūbin; your heart travels light.','Lost? Follow the smell of grilled eel.'],
  food:['Food','Order whatever the person next to you is having.','The longest ramen queue is worth it. Mostly.','Matcha after three o\'clock brings clarity.','Takoyaki will be eaten too hot. Accept it.','A konbini egg sandwich at midnight is a blessing.'],
  love:['Love','Hold hands on the Shibuya crossing — the crowd will part for you.','Share the last dango; luck doubles.','A photo together under wisteria brings a long, kind year.','Someone will laugh at your Japanese. Laugh with them.','Two hearts on the same stop: the trip is already a success.'],
  wish:['Wish','Granted — bow twice, clap twice, bow once.','Ask again at a quieter shrine.','Write it on an ema and let the wind keep it.','Wished for sunshine? Pack the umbrella anyway.'],
  lost:['Lost things','Will be found at the hotel front desk, folded neatly.','Check the station lost-and-found — Japan returns everything.','Not lost, just at the bottom of the bag.']};

const rm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const read = (key,fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key,v) => { try { localStorage.setItem(key,JSON.stringify(v)); } catch {} };
const cleanups = new WeakMap(), mounts = new WeakMap();
const cssUrl = new URL('./b-delights.css',import.meta.url).href;
function styles() {
  if ([...document.querySelectorAll('link[rel=stylesheet]')].some(l=>l.href===cssUrl)) return;
  const link=document.createElement('link'); link.rel='stylesheet'; link.href=cssUrl; document.head.append(link);
}

/** Local visual feedback; returns a cancellation function. */
export function heartBurst(anchorEl,who) {
  const noop=()=>{};
  if (!anchorEl?.isConnected || !['me','her'].includes(who) || !anchorEl.animate) return noop;
  cleanups.get(anchorEl)?.();
  const animations=[];
  let layer,finished=false,deadline=0;
  function dispose() {
    if (finished) return; finished=true; clearTimeout(deadline); animations.forEach(a=>a.cancel()); layer?.remove(); cleanups.delete(anchorEl);
  }
  if (rm()) {
    animations.push(anchorEl.animate([{scale:1},{scale:1.04},{scale:1}],{duration:140,easing:'ease-out'}));
  } else {
    const target=anchorEl.getBoundingClientRect(); layer=document.createElement('div'); layer.className='dl-burst'; layer.setAttribute('aria-hidden','true');
    // An open dialog is in the top layer; its visual feedback must live there too.
    layer.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:2147483646;overflow:clip;';
    (anchorEl.closest('dialog[open]') || document.body).append(layer);
    const origin=layer.getBoundingClientRect();
    for (let i=0;i<8;i++) {
      const p=document.createElement('span'), angle=(i/8)*Math.PI*2-Math.PI/2,travel=21+(i%3)*7;
      p.className='dl-particle'; p.dataset.who=who; p.textContent=i%3===0?'♥':who==='me'?'●':'◆';
      p.style.cssText=`position:absolute;display:inline-block;font:15px/1 system-ui,sans-serif;color:var(--${who},${who==='me'?'#d6336c':'#0f9488'});text-shadow:1px -1px 0 var(--${who==='me'?'lilac,#b9a6ff':'mint,#9ff3e0'});`;
      const x=target.left+target.width/2-origin.left, y=target.top+target.height/2-origin.top;
      p.style.left=x+'px';p.style.top=y+'px';layer.append(p);
      animations.push(p.animate([{transform:'translate(-50%,-50%) scale(.6)',opacity:0},{opacity:1,offset:.12},
        {transform:`translate(calc(-50% + ${Math.cos(angle)*travel}px),calc(-50% + ${Math.sin(angle)*travel}px)) rotate(${i%2?12:-12}deg) scale(.8)`,opacity:0}],
        {duration:440+(i%3)*42,fill:'both',easing:'cubic-bezier(.15,.65,.25,1)'}));
    }
  }
  cleanups.set(anchorEl,dispose); deadline=setTimeout(dispose,560); Promise.allSettled(animations.map(a=>a.finished)).then(dispose); return dispose;
}

let enabled=read('jp27-sound',false)===true, audio=null;
const motifs={heart:[659.25,830.61],stamp:[523.25,783.99],station:[523.25,659.25,783.99],fortune:[587.33,739.99,880]};
function closeAudio(ctx) {
  if (audio===ctx) audio=null;
  if (ctx && ctx.state!=='closed') { try { ctx.close().catch(()=>{}); } catch {} }
}
/** Save a preference only. Enabling sound never starts an AudioContext. */
export function setSound(on) {
  enabled=on===true; write('jp27-sound',enabled); if (!enabled) closeAudio(audio); return enabled;
}
/** Returns false when muted, gestureless, unavailable or already ringing. */
export function chime(kind='station') {
  const gesture=navigator.userActivation?.isActive ?? (window.event?.isTrusted && /^(click|pointerup|touchend|keydown)$/.test(window.event.type));
  const Audio=window.AudioContext||window.webkitAudioContext;
  if (!enabled || !gesture || document.hidden || !Audio || audio) return false;
  let ctx;
  try {
    ctx = new Audio(); audio=ctx;
    if (ctx.state!=='running') ctx.resume().catch(()=>closeAudio(ctx));
    const notes=Object.hasOwn(motifs,kind)?motifs[kind]:motifs.station;
    notes.forEach((f,i)=>{
      const osc=ctx.createOscillator(), gain=ctx.createGain(), start=ctx.currentTime+.015+i*.085;
      osc.type='sine';osc.frequency.value=f;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.04,start+.015);gain.gain.exponentialRampToValueAtTime(.0001,start+.18);
      osc.connect(gain);gain.connect(ctx.destination);osc.onended=()=>{osc.disconnect();gain.disconnect();if(i===notes.length-1)closeAudio(ctx);};
      osc.start(start);osc.stop(start+.2);
    });
    setTimeout(()=>{if(audio===ctx)closeAudio(ctx);},700); return true;
  } catch { closeAudio(ctx); return false; }
}

function fortune(ctx) {
  const ms=Number(ctx?.core?.now?.() ?? Date.now()), day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
  const role=(typeof ctx?.marks?.role==='function'?ctx.marks.role():ctx?.marks?.role) || null;
  const q=new URLSearchParams(location.search).get('trip');
  const trip=q && /^[\w-]{1,60}$/.test(q) && q!=='seoul-busan-2026' ? q : ctx?.T?.trip?.id || 'japan-2027';
  let seed=2166136261;
  for(const char of `${role||'guest'}|${day}|${trip}`){seed^=char.charCodeAt(0);seed=Math.imul(seed,16777619);}
  const rand=()=>{seed=(seed|0)+0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  let x=rand()*100,rank=RANKS.at(-1);
  for (const k of RANKS) { if(x<k.w){rank=k;break;}x-=k.w; }
  const no=1+Math.floor(rand()*100), lines=Object.values(LINES).map(([field,...options])=>({field,text:options[Math.floor(rand()*options.length)]}));
  for(let i=lines.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[lines[i],lines[j]]=[lines[j],lines[i]];}
  return {rank,no,lines:lines.slice(0,4),day,role,key:'jp27-omikuji'+(trip==='japan-2027'?'':'@'+trip)};
}
const boxArt='<svg viewBox="0 0 100 118" aria-hidden="true"><g transform="rotate(7 50 59)" stroke="#1d2a4d" stroke-width="2" stroke-linejoin="round"><path fill="#fff2df" d="m21 24 28-11 30 9v74l-30 12-28-10z"/><path fill="#dfc2f4" d="m49 35 30-13v74l-30 12z"/><path fill="#a5dedd" d="m21 24 28 11 30-13-30-9z"/><ellipse cx="50" cy="24" rx="8" ry="3" fill="#1d2a4d"/><path fill="#ffd69b" d="m49 24-2-17 4-1 2 17Z"/><path fill="#0072bc" d="m21 58 28 10v12L21 70z"/><path fill="#1d2a4d" d="m49 68 30-12v12L49 80z"/></g></svg>';
/** Mount in a panel or dialog; call the returned disposer before removing the slot. */
export function mountOmikuji(el,ctx) {
  mounts.get(el)?.();styles();
  const initial=fortune(ctx), seen=read(initial.key,null), already=seen && seen.day===initial.day && seen.role===initial.role;
  el.innerHTML=`<section class="dl-fortune"><div class="dl-intro"><div><p class="dl-kicker">Omikuji</p><h2>Today’s fortune</h2><p class="dl-sub">One slip per person, per day in Japan.</p></div><div class="dl-box">${boxArt}</div></div><div class="dl-slip" hidden></div><div class="dl-actions"><button class="btn btn-go" type="button" data-draw>${already?'Show my slip':'Draw a slip'}</button><button class="btn" type="button" data-shake>Enable shake</button></div><p class="dl-status" role="status" aria-live="polite"></p></section>`;
  const get=s=>el.querySelector(s), actions=get('.dl-actions'), draw=get('[data-draw]'), shake=get('[data-shake]'), status=get('.dl-status'), slip=get('.dl-slip'), dialog=el.closest('dialog');
  let done=false, disposed=false, generation=0, motion=null, timeout=0;
  const signal=new AbortController();
  if(dialog===el){
    const title=get('h2');title.id=dialog.getAttribute('aria-labelledby')?.split(/\s+/)[0] || (dialog.id||'daily-fortune')+'-title';dialog.setAttribute('aria-labelledby',title.id);
    const close=document.createElement('button');close.type='button';close.className='btn dl-close';close.textContent='Close';close.setAttribute('aria-label','Close fortune');get('.dl-fortune').append(close);
    close.addEventListener('click',()=>dialog.close(),{signal:signal.signal});
  }
  function disarm(message='') {
    generation++; if(motion)window.removeEventListener('devicemotion',motion);motion=null;clearTimeout(timeout);
    shake.disabled=false;shake.textContent='Enable shake'; if(message)status.textContent=message;
  }
  const available=window.isSecureContext && typeof window.DeviceMotionEvent!=='undefined';
  shake.hidden=!available || already;
  function show() {
    if(done || disposed)return;
    done=true;disarm();const f=fortune(ctx);write(f.key,{day:f.day,role:f.role});
    slip.innerHTML='<p class="dl-slip-id"></p><h3 tabindex="-1"></h3><p class="dl-rank" lang="ja-Latn"></p><dl></dl>';
    slip.querySelector('.dl-slip-id').textContent=`Slip ${String(f.no).padStart(2,'0')} · ${f.day}`;
    const h=slip.querySelector('h3');h.textContent=f.rank.en;slip.querySelector('.dl-rank').textContent=f.rank.r.split(' · ')[0];
    for(const line of f.lines){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=line.field;dd.textContent=line.text;slip.querySelector('dl').append(dt,dd);}
    slip.hidden=false;actions.replaceChildren();const keep=document.createElement('button');keep.type='button';keep.className='btn';keep.textContent=f.rank.bad?'Tie it at the shrine':'Keep my slip';actions.append(keep);
    keep.addEventListener('click',()=>{status.textContent=f.rank.bad?'Bad luck left at the shrine.':'Slip kept for today.';if(dialog?.open)dialog.close();else{status.tabIndex=-1;status.focus({preventScroll:true});keep.hidden=true;}},{once:true,signal:signal.signal});
    status.textContent='';h.focus({preventScroll:true}); if(!rm() && slip.animate){get('.dl-box').animate([{transform:'rotate(0)'},{transform:'rotate(-5deg)'},{transform:'rotate(4deg)'},{transform:'rotate(0)'}],{duration:280,easing:'ease-out'});slip.animate([{opacity:.6,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});}
  }
  draw.addEventListener('click',()=>{show();chime('fortune');},{signal:signal.signal});
  shake.addEventListener('click',async event=>{
    if(!event.isTrusted || !available || done || disposed || document.hidden)return;
    if(motion){disarm('Shake turned off. You can still draw a slip.');return;}
    const id=++generation;shake.disabled=true;
    try {
      // iOS requires the permission call itself (not just its result) inside this tap.
      if(typeof DeviceMotionEvent.requestPermission==='function'){
        const allowed=await DeviceMotionEvent.requestPermission();if(id!==generation)return;
        if(allowed!=='granted'){disarm('Motion wasn’t enabled. Use Draw a slip instead.');return;}
      }
      if(id!==generation || done || disposed || document.hidden || !el.isConnected || (dialog&&!dialog.open))return;
      let prev=null,peak=-Infinity;shake.disabled=false;shake.textContent='Stop listening';status.textContent='Gently shake twice, or draw with the button.';
      motion=e=>{if(document.hidden || !el.isConnected || (dialog&&!dialog.open)){disarm();return;}
        const v=Number.isFinite(e.acceleration?.x)?e.acceleration:e.accelerationIncludingGravity;
        if(!v || ![v.x,v.y,v.z].every(Number.isFinite))return;
        const delta=prev?Math.hypot(v.x-prev[0],v.y-prev[1],v.z-prev[2]):0;prev=[v.x,v.y,v.z];
        if(delta<11)return;const ms=performance.now(),dt=ms-peak;if(dt>65&&dt<800){show();return;}if(dt>65)peak=ms;
      };
      window.addEventListener('devicemotion',motion,{passive:true});timeout=setTimeout(()=>disarm('Shake paused. Draw a slip or enable shake again.'),12000);
    } catch {if(id===generation)disarm('Motion isn’t available. Use Draw a slip instead.');}
  },{signal:signal.signal});
  const stop=()=>disarm(motion?'Shake paused. Use the button or enable shake again.':'');
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{signal:signal.signal});
  window.addEventListener('pagehide',stop,{signal:signal.signal});dialog?.addEventListener('close',stop,{signal:signal.signal});
  const dispose=()=>{if(disposed)return;disposed=true;disarm();signal.abort();el.replaceChildren();mounts.delete(el);};
  mounts.set(el,dispose);return dispose;
}
