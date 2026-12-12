// route.js — the day-by-day route strip with the little Shinkansen (Lane B after CP1)
import { EV } from './contracts.js';
import { $, $$, esc, RM, ymd, now, JST, dp, dEn, MON, WD, cityOf, cleanHol, DAYS } from './core.js';

const TRAIN = `<svg viewBox="0 0 30 9" aria-hidden="true"><path d="M1 1.2h16.5c5 0 9 2.3 11.3 5.6v.9H1z" style="fill:var(--surface);stroke:var(--ink2)" stroke-width=".8"/><path d="M1 5.4h26.6" style="stroke:var(--ai)" stroke-width="1.2"/><path d="M18.6 2.1c3.2.3 5.8 1.5 7.4 3.1h-7.4z" style="fill:var(--ink2)"/></svg>`;

let root = null, cur = null;
/** @param {HTMLElement} el  nav#route (contains #route-track) */
export function mount(el, ctx) {
  root = el; renderRoute();
  if ('IntersectionObserver' in window) { const s = document.createElement('div'); s.style.cssText = 'height:1px;margin-top:-1px'; el.parentNode.insertBefore(s, el);
    new IntersectionObserver(([en]) => el.classList.toggle('stuck', !en.isIntersecting), { rootMargin: `-${$('.hdr').offsetHeight + 1}px 0px 0px 0px` }).observe(s); }
  addEventListener('resize', () => { clearTimeout(window.__rz); window.__rz = setTimeout(() => routeActive(cur, false), 120); });
}

export function update(evt) {
  if (!root) return;
  if (evt.type === EV.DAY_CHANGE) { cur = evt.detail.id; routeActive(cur, evt.detail.prev != null); }
  else if (evt.type === EV.VIEW_SHOW && evt.detail.tab === 'journey') requestAnimationFrame(() => routeActive(cur, false));
}

function renderRoute() {
  const tr = $('#route-track', root), today = ymd(now(), JST);
  tr.innerHTML = DAYS.map((d, i) => {
    const c = cityOf(d.city), prev = DAYS[i - 1], first = !prev || prev.city !== d.city, p = dp(d.date);
    const cl = first && prev ? `var(${cityOf(prev.city).v})` : `var(${c.v})`, hol = cleanHol(d.holiday), lone = first && DAYS[i + 1] && DAYS[i + 1].city !== d.city;
    return `<button type="button" class="st${first ? ' first' : ''}${i === 0 ? ' s0' : ''}${i === DAYS.length - 1 ? ' sN' : ''}${d.holiday ? ' hol' : ''}${d.date < today ? ' pastd' : ''}" style="--c:var(${c.v});--cl:${cl}" data-day="${esc(d.id)}" aria-label="Day ${i}, ${dEn(d.date)}: ${esc(d.title || d.city)}${hol ? ' — holiday: ' + esc(hol) : ''}">
      ${first && !lone ? `<span class="cl">${esc(d.city)}</span>` : ''}<span class="ln"></span><span class="dt"></span><span class="dd">${p.d}${p.d === 1 || i === 0 ? `<small>${MON[p.m - 1]}</small>` : ''}</span><span class="dw">${WD[p.wd]}</span></button>`; }).join('') + `<span class="train" id="train" aria-hidden="true">${TRAIN}</span>`;
}
function routeActive(id, smooth) {
  const tr = $('#route-track', root); let on = null;
  $$('.st', tr).forEach(b => { const a = b.dataset.day === id; b.setAttribute('aria-current', a ? 'true' : 'false'); if (a) on = b; });
  if (!on) return;
  const tn = $('#train'); tn.style.transform = `translateX(${on.offsetLeft + on.offsetWidth / 2 - 15}px)`;
  const left = on.offsetLeft - (tr.clientWidth - on.offsetWidth) / 2;
  try { tr.scrollTo({ left, behavior: smooth && !RM.matches ? 'smooth' : 'auto' }); } catch (e) { tr.scrollLeft = left; }
}
