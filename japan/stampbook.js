// japan/stampbook.js — Eki-stamp book overlay (CSS-3D page turn) + press-and-hold stamp component
// Plain ES module, uses art.js stampArt + Lane A ctx { T, core, marks, bus }.

import { stampArt } from './art.js';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const CITY_META = {
  Tokyo: { code: 'TK', color: 'var(--line-tokyo, #0072bc)' },
  Osaka: { code: 'OS', color: 'var(--osaka-solid, #c8321e)' },
  'Himeji & Kobe': { code: 'HM', color: 'var(--osaka-solid, #c8321e)' },
  Nara: { code: 'NR', color: 'var(--osaka-solid, #c8321e)' },
  Kyoto: { code: 'KY', color: 'var(--line-kyoto, #7a3fa0)' },
  Munich: { code: 'MU', color: 'var(--line-munich, #5b6270)' },
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shortDate(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const m = iso.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso.slice(0, 8);
  return `${m[3]} ${MONTHS[Number(m[2]) - 1] || m[2]}`;
}

function pageCityOfDay(day) {
  if (!day) return 'Tokyo';
  if (day.id === 'j6') return 'Himeji & Kobe';
  if (day.id === 'j7') return 'Nara';
  if (day.id === 'j0' || day.id === 'j14') return 'Munich';
  return day.city || 'Tokyo';
}

function isStampableItem(it, core) {
  if (!it || !it.id) return false;
  if (core && typeof core.stampable === 'function') return Boolean(core.stampable(it));
  return it.kind !== 'transit' && it.kind !== 'stay';
}

function buildCityPages(ctx) {
  const days = ctx?.T?.days || [];
  const core = ctx?.core;
  const order = ['Tokyo', 'Osaka', 'Himeji & Kobe', 'Nara', 'Kyoto', 'Munich'];
  const map = new Map();
  for (const name of order) map.set(name, []);

  for (const day of days) {
    const city = pageCityOfDay(day);
    if (!map.has(city)) map.set(city, []);
    const list = map.get(city);
    for (const it of day.items || []) {
      if (!isStampableItem(it, core)) continue;
      const stampCity = city === 'Himeji & Kobe'
        ? (/kobe|port tower|meriken|kitano|nankin/i.test(it.title || '') ? 'Kobe' : 'Himeji')
        : city;
      list.push({
        key: it.id,
        title: it.title || it.id,
        date: shortDate(day.date),
        dayId: day.id,
        city: stampCity,
      });
    }
  }

  const pages = [];
  for (const [city, items] of map.entries()) {
    if (items.length) pages.push({ city, items });
  }
  return pages;
}

// ── Reusable Press-and-Hold Stamp Component (450ms ring, ripple, keyboard Enter/Space)
export function mountStampPress(btn, { onStamp, duration = 450, color } = {}) {
  if (!btn || typeof onStamp !== 'function') return () => {};
  btn.classList.add('sb-press-host');

  const CIRC = 2 * Math.PI * 44;
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '0 0 100 100');
  ring.setAttribute('class', 'sb-press-ring');
  ring.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '50');
  circle.setAttribute('cy', '50');
  circle.setAttribute('r', '44');
  circle.style.strokeDasharray = `${CIRC.toFixed(1)}`;
  circle.style.strokeDashoffset = `${CIRC.toFixed(1)}`;
  if (color) circle.style.stroke = color;
  ring.appendChild(circle);
  btn.appendChild(ring);

  let active = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let rafId = 0;

  function fireRipple() {
    const rip = document.createElement('span');
    rip.className = 'sb-ripple';
    if (color) rip.style.borderColor = color;
    btn.appendChild(rip);
    setTimeout(() => rip.remove(), 560);
  }

  function cancel() {
    if (!active) return;
    active = false;
    pointerId = null;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    btn.classList.remove('sb-holding');
    circle.style.strokeDashoffset = `${CIRC.toFixed(1)}`;
  }

  function complete() {
    cancel();
    fireRipple();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(14); } catch { /* ignore */ }
    }
    onStamp();
  }

  function step(now) {
    if (!active) return;
    const p = Math.min(1, (now - startTime) / duration);
    circle.style.strokeDashoffset = `${(CIRC * (1 - p)).toFixed(1)}`;
    if (p >= 1) {
      complete();
      return;
    }
    rafId = requestAnimationFrame(step);
  }

  function onPointerDown(e) {
    if (e.button && e.button !== 0) return;
    active = true;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    startTime = performance.now();
    btn.classList.add('sb-holding');
    rafId = requestAnimationFrame(step);
  }

  function onPointerMove(e) {
    if (!active || e.pointerId !== pointerId) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) {
      cancel();
    }
  }

  function onPointerEnd(e) {
    if (!active || e.pointerId !== pointerId) return;
    cancel();
  }

  function onScroll() {
    cancel();
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      complete();
    }
  }

  btn.addEventListener('pointerdown', onPointerDown);
  btn.addEventListener('pointermove', onPointerMove);
  btn.addEventListener('pointerup', onPointerEnd);
  btn.addEventListener('pointercancel', onPointerEnd);
  btn.addEventListener('pointerleave', onPointerEnd);
  btn.addEventListener('keydown', onKeyDown);
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });

  return () => {
    cancel();
    btn.removeEventListener('pointerdown', onPointerDown);
    btn.removeEventListener('pointermove', onPointerMove);
    btn.removeEventListener('pointerup', onPointerEnd);
    btn.removeEventListener('pointercancel', onPointerEnd);
    btn.removeEventListener('pointerleave', onPointerEnd);
    btn.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('scroll', onScroll, true);
    ring.remove();
    btn.classList.remove('sb-press-host');
  };
}

// ── Stamp Book Modal Overlay (CSS-3D page turn per city) ────────────────────
let activeOverlay = null;
let activeCleanup = null;

export function closeStampBook() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  if (activeOverlay) {
    activeOverlay.remove();
    activeOverlay = null;
  }
}

export function openStampBook(ctx, { city } = {}) {
  if (typeof document === 'undefined') return;
  closeStampBook();

  const pages = buildCityPages(ctx);
  if (!pages.length) return;

  const prevFocus = document.activeElement;
  let pageIdx = 0;
  if (city) {
    const q = String(city).toLowerCase();
    const found = pages.findIndex((p) => p.city.toLowerCase().includes(q));
    if (found >= 0) pageIdx = found;
  }

  const overlay = document.createElement('div');
  overlay.className = 'sb-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Japan Eki-Stamp Book');

  overlay.innerHTML = `
    <div class="sb-shell">
      <div class="sb-head">
        <h2 class="sb-title">Eki-Stamp Book <span class="sb-count" data-sb-total></span></h2>
        <button type="button" class="sb-close" aria-label="Close stamp book">✕</button>
      </div>
      <div class="sb-tabs" role="tablist" aria-label="Cities"></div>
      <div class="sb-book">
        <div class="sb-page" data-sb-page></div>
      </div>
      <div class="sb-foot">
        <button type="button" class="sb-nav-btn" data-sb-prev aria-label="Previous city page">← Prev</button>
        <span class="sb-foot-hint">Hold 450 ms (or Enter) to press stamp · Swipe or ←/→ to turn</span>
        <button type="button" class="sb-nav-btn" data-sb-next aria-label="Next city page">Next →</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  activeOverlay = overlay;
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  const tabsEl = overlay.querySelector('.sb-tabs');
  const bookEl = overlay.querySelector('.sb-book');
  const pageEl = overlay.querySelector('[data-sb-page]');
  const totalEl = overlay.querySelector('[data-sb-total]');
  const closeBtn = overlay.querySelector('.sb-close');
  const prevBtn = overlay.querySelector('[data-sb-prev]');
  const nextBtn = overlay.querySelector('[data-sb-next]');

  let cellDetachers = [];
  let freshKey = null;

  function hasStamp(key, who) {
    return Boolean(ctx?.marks?.stamp?.(key, who));
  }

  function updateTotals() {
    let meN = 0, herN = 0, all = 0;
    for (const p of pages) {
      for (const it of p.items) {
        all++;
        if (hasStamp(it.key, 'me')) meN++;
        if (hasStamp(it.key, 'her')) herN++;
      }
    }
    totalEl.textContent = `● ${meN} · ◆ ${herN} / ${all}`;
  }

  function renderTabs() {
    tabsEl.innerHTML = pages.map((p, i) => {
      const m = CITY_META[p.city] || { code: 'JP', color: '#0072bc' };
      return `<button type="button" class="sb-tab" role="tab" aria-selected="${i === pageIdx ? 'true' : 'false'}" data-idx="${i}" style="--sb-rail:${m.color}"><span class="sb-badge">${m.code}</span>${esc(p.city)}</button>`;
    }).join('');
  }

  function renderPage(turnDir = 0) {
    for (const fn of cellDetachers) fn();
    cellDetachers = [];

    const page = pages[pageIdx];
    const meta = CITY_META[page.city] || { code: 'JP', color: '#0072bc' };
    pageEl.style.setProperty('--sb-rail', meta.color);
    let stampedCount = 0;
    for (const it of page.items) {
      if (hasStamp(it.key, 'me') || hasStamp(it.key, 'her')) stampedCount++;
    }

    pageEl.classList.remove('sb-turn-next', 'sb-turn-prev');
    if (turnDir !== 0) {
      void pageEl.offsetWidth;
      pageEl.classList.add(turnDir > 0 ? 'sb-turn-next' : 'sb-turn-prev');
    }

    pageEl.innerHTML = `
      <div class="sb-page-head">
        <span class="sb-page-title"><span class="sb-badge">${meta.code}</span><span class="sb-page-city">${esc(page.city)}</span></span>
        <span class="sb-page-meta">${stampedCount} / ${page.items.length} stamped</span>
      </div>
      <div class="sb-grid">
        ${page.items.map((it) => {
          const me = hasStamp(it.key, 'me');
          const her = hasStamp(it.key, 'her');
          const any = me || her;
          const fresh = freshKey === it.key ? ' sb-stamp-fresh' : '';
          let visual = `<div class="sb-empty-pad">Hold<br>to stamp</div>`;
          if (me && her) {
            visual = `
              <div class="sb-stamp-stack">
                <div class="sb-stamp sb-stamp-main${fresh}">${stampArt({ city: it.city, title: it.title, date: it.date, who: 'me' })}</div>
                <div class="sb-stamp sb-stamp-second${fresh}">${stampArt({ city: it.city, title: it.title, date: it.date, who: 'her' })}</div>
              </div>`;
          } else if (me || her) {
            const who = me ? 'me' : 'her';
            visual = `<div class="sb-stamp-stack"><div class="sb-stamp sb-stamp-main${fresh}">${stampArt({ city: it.city, title: it.title, date: it.date, who })}</div></div>`;
          }
          return `<button type="button" class="sb-cell${any ? ' sb-pressed' : ''}" data-key="${esc(it.key)}" aria-label="${esc(it.title)} — ${any ? 'stamped' : 'hold to stamp'}">
            ${visual}
            <span class="sb-cell-label">${esc(it.title)}</span>
            <span class="sb-cell-who">
              ${me ? '<span class="sb-who-me" aria-label="Mykola stamped">●</span>' : ''}
              ${her ? '<span class="sb-who-her" aria-label="Киця stamped">◆</span>' : ''}
              ${!any ? `<span>${esc(it.date)}</span>` : ''}
            </span>
          </button>`;
        }).join('')}
      </div>
    `;

    // Wire press-and-hold stamping onto every cell
    const who = ctx?.marks?.role || 'me';
    const ringColor = who === 'her' ? '#0f9488' : '#d6336c';
    for (const cell of pageEl.querySelectorAll('.sb-cell')) {
      const key = cell.dataset.key;
      const detach = mountStampPress(cell, {
        color: ringColor,
        onStamp() {
          if (ctx?.marks?.toggle) {
            if (!ctx.marks.role && typeof ctx.marks.setRole === 'function') ctx.marks.setRole('me');
            const on = ctx.marks.toggle('stamps', key);
            if (on && ctx.bus?.emit) {
              ctx.bus.emit('stamp:press', { key, rect: cell.getBoundingClientRect() });
            }
            freshKey = on ? key : null;
            updateTotals();
            renderPage(0);
          }
        },
      });
      cellDetachers.push(detach);
    }

    prevBtn.disabled = pageIdx === 0;
    nextBtn.disabled = pageIdx === pages.length - 1;
    renderTabs();
    updateTotals();
    freshKey = null;
  }

  function goPage(nextIdx) {
    const clamped = Math.max(0, Math.min(pages.length - 1, nextIdx));
    if (clamped === pageIdx) return;
    const dir = clamped > pageIdx ? 1 : -1;
    pageIdx = clamped;
    bookEl.scrollTop = 0;
    renderPage(dir);
  }

  // Swipe left/right on book to turn pages
  let swipeX = null;
  let swipeY = null;
  const onBookDown = (e) => { swipeX = e.clientX; swipeY = e.clientY; };
  const onBookUp = (e) => {
    if (swipeX == null) return;
    const dx = e.clientX - swipeX;
    const dy = e.clientY - swipeY;
    swipeX = swipeY = null;
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      goPage(pageIdx + (dx < 0 ? 1 : -1));
    }
  };

  const onTabClick = (e) => {
    const b = e.target.closest('.sb-tab');
    if (b) goPage(Number(b.dataset.idx));
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeStampBook(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); goPage(pageIdx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goPage(pageIdx - 1); }
  };

  const onBackdrop = (e) => {
    if (e.target === overlay) closeStampBook();
  };

  const onMarkChange = (detail) => {
    if (detail && detail.kind === 'stamps') {
      updateTotals();
      renderPage(0);
    }
  };

  closeBtn.addEventListener('click', closeStampBook);
  prevBtn.addEventListener('click', () => goPage(pageIdx - 1));
  nextBtn.addEventListener('click', () => goPage(pageIdx + 1));
  tabsEl.addEventListener('click', onTabClick);
  bookEl.addEventListener('pointerdown', onBookDown);
  bookEl.addEventListener('pointerup', onBookUp);
  overlay.addEventListener('click', onBackdrop);
  window.addEventListener('keydown', onKeyDown);
  if (ctx?.bus?.on) ctx.bus.on('mark:change', onMarkChange);

  activeCleanup = () => {
    for (const fn of cellDetachers) fn();
    cellDetachers = [];
    window.removeEventListener('keydown', onKeyDown);
    if (ctx?.bus?.off) ctx.bus.off('mark:change', onMarkChange);
    document.documentElement.style.overflow = prevOverflow;
    if (prevFocus && typeof prevFocus.focus === 'function') {
      try { prevFocus.focus(); } catch { /* ignore */ }
    }
  };

  renderPage(0);
  closeBtn.focus();
}
