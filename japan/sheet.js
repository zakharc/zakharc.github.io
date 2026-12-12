// sheet.js — stop detail sheet + "show in Japanese" card (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, ic, str, arr, has, num, RM, dEn, kindOf, MODE, stampable, optKey, mapsQ, mapsUrl, dirUrl, openDlg, closeDlg, bus, ITEM } from './core.js';
import { role } from './marks.js';
import { heartBtn, paintAll, paintOptCard, stationBadge } from './day.js';
import { journeyLeg } from './board.js';

let sh=null, sheetKey=null, closing=false;
/** @param {HTMLDialogElement} el  dialog#sheet */
export function mount(el, ctx) {
  sh = el;
  sh.addEventListener('cancel', e => { e.preventDefault(); close(); });
  let y0 = null, dy = 0;
  sh.addEventListener('touchstart', e => { const g = e.target.closest('.sh-grab'), sc = $('.sh-scroll', sh); if (g || (sc && sc.scrollTop <= 0 && e.target.closest('.sh-kind,h2'))) { y0 = e.touches[0].clientY; dy = 0; } }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
  sh.addEventListener('touchend', () => { if (y0 == null) return; y0 = null; sh.style.transform = ''; if (dy > 90) close(); }, { passive: true });
}
export function update(evt) {}
export const openId = () => sheetKey;

/** Open the sheet for an item id; emits sheet:open. */
export function open(id) {
  const r = ITEM[id]; if (!r || closing) return; const { it, day } = r, k = kindOf(it), t = it.transit || {}, m = MODE[t.mode];
  const leg=journeyLeg(it,day), q = mapsQ(it, day), opts = arr(it.options).filter(o => o && o.title);
  const fact = (icn, l, v) => v ? `<div><dt>${ic(icn)}${l}</dt><dd>${esc(str(v))}</dd></div>` : '';
  const facts = [fact('yen', 'Price', it.price), fact('clock', 'Hours', it.hours), fact('door', 'Closed', it.closed), fact('hour', 'Time needed', it.need), fact('ticket', 'Booking', it.booking)].join('');
  sheetKey = id;
  sh.innerHTML = `<div class="sh-grab" aria-hidden="true"></div><button type="button" class="ib sh-close" aria-label="Close">${ic('close')}</button>
   <div class="sh-scroll k-${esc(it.kind || 'sight')}" data-k="${esc(id)}">
    <p class="sh-kind">${stationBadge(day)}<span class="tl-n" aria-hidden="true">${ic(m ? m.ic : k.ic)}</span>${k.en}<span class="when">· ${dEn(day.date)}${it.t ? ' · ' + esc(it.t) : ''}${it.end ? '–' + esc(it.end) : ''}</span></p>
    <h2 id="sh-title">${esc(it.title)}</h2>
    <div class="sh-acts" aria-label="Quick actions">
      <a class="btn btn-go" href="${esc(dirUrl(leg.from,leg.to,leg.mode))}" target="_blank" rel="noopener">${ic('dir')}Go</a>
      <a class="btn" href="${mapsUrl(q)}" target="_blank" rel="noopener">${ic('pin')}Map</a>
      <a class="btn" href="${esc(dirUrl(leg.from,leg.to,'taxi'))}" target="_blank" rel="noopener">${ic('taxi')}Taxi</a>
      ${stampable(it) ? `${heartBtn(id,true)}<button type="button" class="btn" data-stamp="${esc(id)}" aria-pressed="false">${ic('stamp')}<span class="sbl">Stamp</span></button>`:''}
    </div>
    ${it.ja ? `<p class="jp"><span lang="ja">${esc(it.ja)}</span><button type="button" class="lk" data-jbig="${esc(id)}">${ic('expand')}Show in Japanese</button></p>` : ''}
    <div class="sh-location">${it.area ? `<p class="area-l">${ic('pin')}${esc(it.area)}</p>` : ''}${it.url ? `<a class="lk" href="${esc(it.url)}" target="_blank" rel="noopener">${ic('link')}Official website</a>` : ''}</div>
    <div class="smk" aria-hidden="true" style="top:58px;right:18px"></div>
    ${stampable(it) ? `<p class="pline"><span class="ph" hidden></span><span class="mutual" hidden>● ◆ Both</span></p>` : ''}
    ${it.transit ? `<div class="sh-sec"><h3>Getting there</h3><div class="ticket m-${esc(t.mode || 'train')}"><p class="tk-h"><em>${m ? m.en : 'Transit'}</em>${t.line ? `<span class="tk-line">${esc(t.line)}</span>` : ''}</p>${t.from || t.to ? `<div class="tk-r">${esc(t.from || '')} <span class="ar">→</span> ${esc(t.to || '')}</div>` : ''}<div class="tk-m">${t.duration ? `<span>${ic('clock')}${esc(str(t.duration))}</span>` : ''}${t.cost ? `<span>${ic('yen')}${esc(str(t.cost))}</span>` : ''}</div>${t.note ? `<p class="tk-note">${esc(str(t.note))}</p>` : ''}</div></div>` : ''}
    ${has(it.about) ? `<div class="sh-sec"><h3>About</h3><p>${esc(str(it.about))}</p></div>` : ''}
    ${has(it.cool) ? `<div class="sh-sec"><h3>Why it's special</h3><p class="cool">${ic('spark')}<span>${esc(str(it.cool))}</span></p></div>` : ''}
    ${it.warn ? `<div class="sh-sec"><p class="warnline">${ic('warn')}<span>${esc(str(it.warn))}</span></p></div>` : ''}
    ${facts ? `<div class="sh-sec"><h3>Practical</h3><dl class="facts">${facts}</dl></div>` : ''}
    ${arr(it.tips).length ? `<div class="sh-sec"><h3>Tips</h3><ul class="tips">${arr(it.tips).map(x => `<li>${esc(str(x))}</li>`).join('')}</ul></div>` : ''}
    ${opts.length ? `<div class="sh-sec"><h3>Pick one · heart your favourite</h3><div class="optl">${opts.map(o => optHTML(it, o, day)).join('')}</div></div>` : ''}
   </div>`;
  openDlg(sh); paintAll(sh); $$('.opt', sh).forEach(o => paintOptCard(o));
  if (!history.state || !history.state.sheet) history.pushState({ sheet: 1 }, '');
  if (!RM.matches) sh.animate(matchMedia('(min-width:900px)').matches ? [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translateY(60%)' }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
  $('.sh-close', sh).focus({ preventScroll: true });
  bus.emit(EV.SHEET_OPEN, { id });
}
export function openJbig(key) {
  const [iid, oid] = String(key).split('~'), r = ITEM[iid]; if (!r) return;
  const o = oid ? arr(r.it.options).find(x => (x.id || x.title) === oid) : null, src = o || r.it; if (!src.ja) return;
  const dl = $('#jbig');
  dl.innerHTML = `<button type="button" class="ib sh-close" aria-label="Close">${ic('close')}</button><p class="eyebrow">Show this to your driver</p><h2 id="jbig-title" class="sr">${esc(src.title)} in Japanese</h2><p class="jbig" lang="ja">${esc(src.ja)}</p><p class="en">${esc(src.title)}${r.it.area ? ' · ' + esc(r.it.area) : ''}</p><p class="jreq" lang="ja">ここへ行きたいです。</p><p class="en">“I'd like to go here, please.”</p>`;
  openDlg(dl); $('.sh-close', dl).onclick = () => closeDlg(dl);
}
function optHTML(it, o, day) {
  const key = optKey(it, o), q = num(o.lat) && num(o.lng) ? `${o.lat},${o.lng}` : [o.title, it.area, day.city].filter(Boolean).join(', ');
  return `<article class="opt" data-k="${esc(key)}" data-optcard="1"><h4>${esc(o.title)}</h4>${o.ja ? `<p class="ja" lang="ja">${esc(o.ja)}</p>` : ''}${o.about ? `<p>${esc(str(o.about))}</p>` : ''}${has(o.cool) ? `<p class="cool">${ic('spark')}<span>${esc(str(o.cool))}</span></p>` : ''}
   ${o.price || o.hours ? `<p class="meta">${o.price ? `<span>${ic('yen')}${esc(str(o.price))}</span>` : ''}${o.hours ? `<span>${ic('clock')}${esc(str(o.hours))}</span>` : ''}</p>` : ''}
   ${arr(o.tips).length ? `<ul class="tips" style="margin-top:10px">${arr(o.tips).map(x => `<li>${esc(str(x))}</li>`).join('')}</ul>` : ''}
   <div class="row"><a class="lk" href="${mapsUrl(q)}" target="_blank" rel="noopener">${ic('pin')}Map</a>${heartBtn(key)}<span class="ph" hidden></span><span class="mutual" hidden>● ◆ Both · our pick</span>${o.url ? `<a class="lk" style="margin-left:0" href="${esc(o.url)}" target="_blank" rel="noopener">${ic('link')}Site</a>` : ''}</div></article>`;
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
