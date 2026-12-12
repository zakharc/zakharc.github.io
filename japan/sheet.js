// sheet.js — stop detail sheet + "show in Japanese" card (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, ic, str, arr, has, num, RM, dEn, kindOf, MODE, stampable, optKey, mapsQ, mapsUrl, dirUrl, openDlg, closeDlg, bus, ITEM, T } from './core.js';
import { role } from './marks.js';
import { heartBtn, paintAll, paintOptCard, stationBadge, voteStatus, voteTools, wireStampPresses, clearStampPresses } from './day.js';
import { journeyLeg } from './board.js';
import { effectivePlan, rolesFor } from './review.js';
let sheetCtx;const record=id=>(effectivePlan(sheetCtx)?.itemById||ITEM)[id];

let sh=null, sheetKey=null, closing=false;
/** @param {HTMLDialogElement} el  dialog#sheet */
export function mount(el, ctx) {
  sh=el;sheetCtx=ctx;
  sh.addEventListener('cancel', e => { e.preventDefault(); close(); });
  let swipe=null,drop=null;
  const reset=()=>{swipe=null;drop=null;sh.style.transform='';};
  sh.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0){reset();return;}
    if(e.target.closest('button,a,input,select,[contenteditable]'))return;
    swipe={x:e.clientX,y:e.clientY,id:e.pointerId};
    if(e.target.closest('.sh-grab') || (e.target.closest('.sh-kind,h2') && !$('.sh-scroll',sh)?.scrollTop))drop=e.clientY;
  });
  sh.addEventListener('pointermove',e=>{if(swipe?.id!==e.pointerId)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    if(drop!==null&&dy>10&&Math.abs(dx)<dy*.6)sh.style.transform=`translateY(${dy}px)`;
    else if(Math.abs(dy)>18 && Math.abs(dy)>Math.abs(dx)*1.3)reset();
  });
  sh.addEventListener('pointerup',e=>{if(swipe?.id!==e.pointerId)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y,canDrop=drop!==null;reset();
    if(Math.abs(dx)>=58&&Math.abs(dx)>Math.abs(dy)*1.45)step(dx<0?1:-1);
    else if(canDrop&&dy>90&&Math.abs(dx)<dy*.6)close();});
  sh.addEventListener('pointercancel',reset);sh.addEventListener('close',()=>{reset();clearStampPresses(sh);});
  sh.addEventListener('click',e=>{const b=e.target.closest('[data-sheet-step]');if(b)step(+b.dataset.sheetStep);});
  sh.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();step(e.key==='ArrowRight'?1:-1);});
}
export function update(evt){if(evt.type==='plan:change'&&sheetKey&&!sheetCtx?.plan){if(record(sheetKey))open(sheetKey,1);else close();}}
export const openId = () => sheetKey;

/** Open the sheet for an item id; emits sheet:open. */
function step(dir){const r=record(sheetKey);if(!r || !r.day.items[r.k+dir])return;open(r.day.items[r.k+dir].id,dir);}
export function open(id,stepping=0) {
  const r = record(id); if (!r || closing) return; const { it, day } = r, k = kindOf(it), t = it.transit || {}, m = MODE[t.mode];
  const leg=journeyLeg(it,day), q = mapsQ(it, day), opts = arr(it.options).filter(o => o && o.title);
  const fact = (icn, l, v) => v ? `<div><dt>${ic(icn)}${l}</dt><dd>${esc(str(v))}</dd></div>` : '';
  const facts = [fact('yen', 'Price', it.price), fact('clock', 'Hours', it.hours), fact('door', 'Closed', it.closed), fact('hour', 'Time needed', it.need), fact('ticket', 'Booking', it.booking)].join('');
  const moment=rolesFor(sheetCtx)?.momentFor?.(id);
  sheetKey = id;
  sh.innerHTML = `<div class="sh-grab" aria-hidden="true"></div><button type="button" class="ib sh-close" aria-label="Close">${ic('close')}</button>
   <div class="sh-scroll k-${esc(it.kind || 'sight')}" data-k="${esc(id)}">
    <p class="sh-kind">${stationBadge(day)}<span class="tl-n" aria-hidden="true">${ic(m ? m.ic : k.ic)}</span>${k.en}<span class="when">· ${dEn(day.date)}${it.t ? ' · ' + esc(it.t) : ''}${it.end ? '–' + esc(it.end) : ''}</span></p>
    <h2 id="sh-title">${esc(it.title)}</h2>
    <div class="sh-acts" aria-label="Quick actions">
      <a class="btn btn-go" href="${esc(dirUrl(leg.from,leg.to,leg.mode))}" target="_blank" rel="noopener">${ic('dir')}Go</a>
      <a class="btn" href="${mapsUrl(q)}" target="_blank" rel="noopener">${ic('pin')}Map</a>
      <button type="button" class="btn" data-jbig="${esc(id)}" aria-label="Taxi: show driver card">${ic('taxi')}Taxi</button>
      ${stampable(it) ? `${heartBtn(id,true)}<button type="button" class="btn" data-stamp="${esc(id)}" aria-pressed="false">${ic('stamp')}<span class="sbl">Hold to stamp</span></button>`:''}
    </div>
    ${it.ja ? `<p class="jp"><span lang="ja">${esc(it.ja)}</span><button type="button" class="lk" data-jbig="${esc(id)}">${ic('expand')}Show in Japanese</button></p>` : ''}
    <div class="sh-location">${it.area ? `<p class="area-l">${ic('pin')}${esc(it.area)}</p>` : ''}${it.url ? `<a class="lk" href="${esc(it.url)}" target="_blank" rel="noopener">${ic('link')}Official website</a>` : ''}</div>
    <div class="smk" aria-hidden="true" style="top:58px;right:18px"></div>
    ${stampable(it) ? `<p class="pline"><span class="ph" hidden></span><span class="mutual" hidden>● ◆ Both</span></p>` : ''}
    ${it.transit ? `<div class="sh-sec"><h3>Getting there</h3><div class="ticket m-${esc(t.mode || 'train')}"><p class="tk-h"><em>${m ? m.en : 'Transit'}</em>${t.line ? `<span class="tk-line">${esc(t.line)}</span>` : ''}</p>${t.from || t.to ? `<div class="tk-r">${esc(t.from || '')} <span class="ar">→</span> ${esc(t.to || '')}</div>` : ''}<div class="tk-m">${t.duration ? `<span>${ic('clock')}${esc(str(t.duration))}</span>` : ''}${t.cost ? `<span>${ic('yen')}${esc(str(t.cost))}</span>` : ''}</div>${t.note ? `<p class="tk-note">${esc(str(t.note))}</p>` : ''}</div></div>` : ''}
    ${arr(it._notes).length?`<section class="sh-sec"><h3>Agreed notes</h3><ul class="tips">${arr(it._notes).map(n=>`<li>${esc(n.text)}</li>`).join('')}</ul></section>`:''}
    ${moment?.text?`<section class="sh-sec" data-pl="moment"><h3>${esc(moment.emoji||'')} ${esc(moment.title||'A moment together')}</h3><p>${esc(moment.text)}</p></section>`:''}
    ${has(it.about) ? `<div class="sh-sec"><h3>About</h3><p>${esc(str(it.about))}</p></div>` : ''}
    ${has(it.cool) ? `<div class="sh-sec"><h3>Why it's special</h3><p class="cool">${ic('spark')}<span>${esc(str(it.cool))}</span></p></div>` : ''}
    ${it.warn ? `<div class="sh-sec"><p class="warnline">${ic('warn')}<span>${esc(str(it.warn))}</span></p></div>` : ''}
    ${facts ? `<div class="sh-sec"><h3>Practical</h3><dl class="facts">${facts}</dl></div>` : ''}
    ${arr(it.tips).length ? `<div class="sh-sec"><h3>Tips</h3><ul class="tips">${arr(it.tips).map(x => `<li>${esc(str(x))}</li>`).join('')}</ul></div>` : ''}
    ${opts.length ? `<div class="sh-sec"><h3 class="vote-heading">Choose an option ${voteStatus(it.id)}</h3><p class="vote-help">Pick to vote. Heart to save a favourite.</p><div class="optl">${opts.map(o => optHTML(it, o, day)).join('')}</div></div>` : ''}
    <nav class="sheet-pager" aria-label="Stops on this day"><button type="button" class="btn" data-sheet-step="-1" ${r.k===0?'disabled':''}>${ic('back')}Previous</button><span>${r.k+1} of ${day.items.length}</span><button type="button" class="btn" data-sheet-step="1" ${r.k===day.items.length-1?'disabled':''}>Next${ic('chevr')}</button></nav>
   </div>`;
  openDlg(sh); paintAll(sh);wireStampPresses(sh); $$('.opt', sh).forEach(o => paintOptCard(o));
  if (!history.state || !history.state.sheet) history.pushState({ sheet: 1 }, '');
  if (!stepping && !RM.matches) sh.animate(matchMedia('(min-width:900px)').matches ? [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateY(60%)' }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
  if(stepping){const h=$('#sh-title',sh);h.tabIndex=-1;h.focus({preventScroll:true});$('.sh-scroll',sh).scrollTop=0;}else $('.sh-close', sh).focus({ preventScroll: true });
  bus.emit(EV.SHEET_OPEN, { id });
}
export function openJbig(key) {
  const direct=String(key).startsWith('stay:'), [iid,oid]=String(key).split('~'),r=record(iid);
  if(!direct&&!r)return;
  const it=r?.it, src=(oid&&arr(it?.options).find(o=>(o.id||o.title)===oid))||it;
  let hotel=direct?T.stayById[String(key).slice(5)]:null;
  if(!direct&&!oid&&(it.kind==='stay'||/hotel/i.test(it.transit?.to||''))){
    const leaving=/check[ -]?out/i.test(it.title), night=leaving?T.days[r.day._i-1]:r.day;
    hotel=Object.values(T.stayById).find(s=>s.name && (it.transit?.to||'').includes(s.name))||T.stayById[night?.stay];
  }
  if(direct&&!hotel)return;
  const unbooked=hotel?.booked===false;
  const name=unbooked?null:hotel?.jaName || hotel?.ja || src?.ja, title=hotel?.name||src?.title||'Hotel',address=hotel?.addrJa;
  const destination=hotel?mapsQ({...hotel,title:hotel.name},r?.day):mapsQ(src,r.day), from=r?journeyLeg(it,r.day).from:'';
  const dl=$('#jbig');dl.classList.add('driver-card');
  dl.innerHTML=`<div class="driver-wrap"><header><p class="eyebrow">Taxi · Show driver</p><button type="button" class="ib sh-close" aria-label="Close driver card">${ic('close')}</button></header>
    <div class="driver-main">${unbooked?'<p class="driver-request">No hotel address yet</p>':'<p class="driver-request" lang="ja">ここへ行きたいです。</p>'}<h2 id="jbig-title" ${name?'lang="ja"':''}>${esc(name||title)}</h2>${address?`<p class="driver-address" lang="ja">${esc(address)}</p>`:''}${hotel&&!unbooked&&src?.ja&&src.ja!==name?`<p class="driver-item" lang="ja">${esc(src.ja)}</p>`:''}
    <p class="driver-english">${esc(title)}${!hotel&&it?.area?' · '+esc(it.area):''}</p></div><footer>${unbooked?'<span>Confirm a destination before showing this card to a driver.</span>':`<span>“I’d like to go here, please.”</span><a class="btn" href="${esc(dirUrl(from,destination,'taxi'))}" target="_blank" rel="noopener">${ic('dir')}Driving route</a>`}</footer></div>`;
  openDlg(dl);const closer=$('.sh-close',dl);closer.onclick=()=>closeDlg(dl);closer.focus({preventScroll:true});
}
function optHTML(it, o, day) {
  const key = optKey(it, o), q = num(o.lat) && num(o.lng) ? `${o.lat},${o.lng}` : [o.title, it.area, day.city].filter(Boolean).join(', ');
  return `<article class="opt" data-k="${esc(key)}" data-optcard="1"><h4>${esc(o.title)}</h4>${o.ja ? `<p class="ja" lang="ja">${esc(o.ja)}</p>` : ''}${o.about ? `<p>${esc(str(o.about))}</p>` : ''}${has(o.cool) ? `<p class="cool">${ic('spark')}<span>${esc(str(o.cool))}</span></p>` : ''}
   ${o.price || o.hours ? `<p class="meta">${o.price ? `<span>${ic('yen')}${esc(str(o.price))}</span>` : ''}${o.hours ? `<span>${ic('clock')}${esc(str(o.hours))}</span>` : ''}</p>` : ''}
   ${arr(o.tips).length ? `<ul class="tips" style="margin-top:10px">${arr(o.tips).map(x => `<li>${esc(str(x))}</li>`).join('')}</ul>` : ''}
   ${voteTools(it,o)}<div class="row"><a class="lk" href="${mapsUrl(q)}" target="_blank" rel="noopener">${ic('pin')}Map</a>${heartBtn(key)}<span class="ph" hidden></span><span class="mutual" hidden>● ◆ Both like this</span>${o.url ? `<a class="lk" style="margin-left:0" href="${esc(o.url)}" target="_blank" rel="noopener">${ic('link')}Site</a>` : ''}</div></article>`;
}
/** Close (animated); fromPop = triggered by history back. Emits sheet:close. */
export function close(fromPop) {
  if(!sh.open || closing)return;
  closing=true;sheetKey=null;
  let popped=fromPop || !history.state?.sheet, animated=RM.matches || !sh.animate, fallback=0;
  const finish=()=>{if(!popped||!animated||!closing)return;clearTimeout(fallback);window.removeEventListener('popstate',onPop);closeDlg(sh);closing=false;bus.emit(EV.SHEET_CLOSE,{});};
  const onPop=()=>{popped=true;finish();};
  // Keep the modal above the tabs until its own history entry has been consumed.
  if(!popped){window.addEventListener('popstate',onPop,{once:true});fallback=setTimeout(onPop,500);history.back();}
  if(!animated){
    const frames=matchMedia('(min-width:900px)').matches?[{transform:'none',opacity:1},{transform:'translateX(40px)',opacity:0}]:[{transform:'none'},{transform:'translateY(100%)'}];
    sh.animate(frames,{duration:220,easing:'ease-in'}).finished.catch(()=>{}).then(()=>{animated=true;finish();});
  }
  finish();
}
