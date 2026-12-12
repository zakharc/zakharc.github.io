// game.js — Chronicles of Novartis inside the Japan app (Lane D): a thin loader/adapter for the shared ../novartis-game.js
// (the Korea runner) with its Japan level set, plus a gentle once-a-day invite chip.
//   openGame(ctx?)            → Promise<{levelSet, score, best}> resolved when the game closes (null if it can't load)
//   maybeInvite(ctx?, {force}) → boolean: shows the invite chip at most once per day, never during the trip/in-air phases
//                                 unless the Know-how tab is open, never while a dialog is open; no sound, ever.
// ctx is the app ctx ({core, marks, …}); everything is optional so the module also works from a bare dev page.

const INVITE_KEY = 'jp27-novartis-invite';
const DEFAULT_NAMES = { me: 'Mykola', her: 'Киця' };
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

let loading = null;
/* The game is a classic IIFE; importing it as a module runs it the same way. A literal import() lets tools/build.py follow
   the specifier: it content-hashes ../novartis-game.js into the import map, so the service worker precaches it too. */
function load() {
  if (window.NovartisGame && window.NovartisGame.open) return Promise.resolve(window.NovartisGame);
  if (!loading) {
    loading = import('../novartis-game.js').then(() => window.NovartisGame || viaScript(), () => viaScript())
      .then(g => { if (!g) loading = null; return g || null; });
  }
  return loading;
}
function viaScript() {
  return new Promise(resolve => {
    const s = document.createElement('script');
    s.src = new URL('../novartis-game.js', import.meta.url).href; s.dataset.levelSet = 'japan';
    s.onload = () => resolve(window.NovartisGame || null); s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

function names(ctx) {
  const nameOf = ctx && ctx.core && typeof ctx.core.nameOf === 'function' ? ctx.core.nameOf : null;
  const pick = w => { try { return (nameOf && nameOf(w)) || DEFAULT_NAMES[w]; } catch (e) { return DEFAULT_NAMES[w]; } };
  return { me: pick('me'), her: pick('her') };
}
function role(ctx) {
  const r = ctx && ctx.marks ? ctx.marks.role : store('sbtrip-role', null);
  return r === 'me' || r === 'her' ? r : null;
}
const hero3d = () => (window.__tabiji && window.__tabiji.hero3d) || null;

let open = null;
/** Open the runner with the Japan level set. Resolves when it closes. */
export async function openGame(ctx) {
  if (open) return open;
  closeInvite();
  const g = await load();
  if (!g) { console.warn('game: novartis-game.js could not be loaded'); return null; }
  let done;
  const result = new Promise(r => { done = r; });
  open = result;
  const h = hero3d(); if (h && typeof h.pause === 'function') try { h.pause(); } catch (e) { /* optional */ }
  document.documentElement.classList.add('lock');
  const finish = res => {
    if (open !== result) return;
    open = null;
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('lock');
    const h2 = hero3d(); if (h2 && typeof h2.resume === 'function') try { h2.resume(); } catch (e) { /* optional */ }
    done(res || null);
  };
  g.open({ levelSet: 'japan', names: names(ctx), role: role(ctx), onClose: finish });
  // open() is a no-op when the game can't show (e.g. ?visual-preview)
  if (!document.querySelector('dialog#nvx-game[open]')) finish(null);
  return result;
}

/* ---------- the invite chip ---------- */
const CSS = `
.jp-game-invite{position:fixed;z-index:60;left:max(12px,var(--sal,0px));right:max(12px,var(--sar,0px));bottom:calc(var(--tabbar,60px) + var(--sab,0px) + var(--next-space,0px) + 12px);
  max-width:440px;margin-inline:auto;display:grid;grid-template-columns:44px 1fr auto auto;gap:10px;align-items:center;padding:10px 10px 10px 12px;
  border-radius:var(--radius-lg,18px);background:var(--paper,#fff);color:var(--ink-primary,#18243a);border:1px solid var(--rule,#d3dae0);box-shadow:var(--shadow-float,0 12px 40px -16px #0006);
  font:500 var(--type-label,.875rem)/1.35 var(--font-ui,system-ui,sans-serif);transition:opacity var(--motion-state,220ms) var(--ease-out,ease),translate var(--motion-state,220ms) var(--ease-out,ease)}
.jp-game-invite[data-state=enter],.jp-game-invite[data-state=leave]{opacity:0;translate:0 12px}
.jp-game-invite .gi-ic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--holo,linear-gradient(112deg,#ff8fb1,#b9a6ff 35%,#9ff3e0 72%,#ffd28f));color:var(--prussian,#1d2a4d)}
.jp-game-invite .gi-ic svg{width:24px;height:24px}
.jp-game-invite b{display:block;font-weight:700;font-size:var(--type-body,1rem)}
.jp-game-invite small{display:block;color:var(--ink-secondary,#3e4c60);font-size:var(--type-meta,.8125rem)}
.jp-game-invite .gi-play{min-height:44px;padding:0 16px;border:0;border-radius:var(--radius-pill,999px);background:var(--action,#005b9d);color:var(--on-action,#fff);font:700 var(--type-label,.875rem) var(--font-ui,system-ui);cursor:pointer}
.jp-game-invite .gi-x{width:44px;height:44px;border:0;border-radius:50%;background:transparent;color:var(--ink-muted,#526074);cursor:pointer;display:grid;place-items:center}
.jp-game-invite .gi-x svg{width:16px;height:16px}
.jp-game-invite button:focus-visible{outline:3px solid var(--focus,#0059a2);outline-offset:2px}
@media (prefers-reduced-motion: reduce){.jp-game-invite{transition:none}}
`;
const RUNNER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="4.5" r="2"/><path d="m7 21 3-6 3 2v5M6 11l3-3 4 1 3 3 3 1M10 15l2-6"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
let chip = null, chipTimer = 0;

function today(ctx) {
  const ms = ctx && ctx.core && typeof ctx.core.now === 'function' ? ctx.core.now() : Date.now();
  const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function phase(ctx) {
  try { return ctx && ctx.core && typeof ctx.core.getBoard === 'function' ? ctx.core.getBoard().phase : null; } catch (e) { return null; }
}
function currentTab() {
  const t = window.__tabiji && window.__tabiji.tab;
  return t || (location.hash || '').slice(1) || null;
}
/** Why an invite would not show right now (null = allowed). Exported for tests and for Lane A's wiring. */
export function inviteBlocker(ctx, { force = false } = {}) {
  if (chip) return 'shown';
  if (!force && store(INVITE_KEY, null) === today(ctx)) return 'today';
  const ph = phase(ctx);
  if ((ph === 'trip' || ph === 'inair') && currentTab() !== 'info') return 'trip';
  if (document.querySelector('dialog[open]') || open) return 'busy';
  if (document.hidden) return 'hidden';
  return null;
}
/** Show the invite chip if allowed. Returns true when shown. */
export function maybeInvite(ctx, opts = {}) {
  if (inviteBlocker(ctx, opts)) return false;
  if (!document.getElementById('jp-game-style')) { const st = document.createElement('style'); st.id = 'jp-game-style'; st.textContent = CSS; document.head.appendChild(st); }
  const n = names(ctx), r = role(ctx);
  const line = r === 'me' ? `Help ${n.her} run from Haneda to the return check-in.` : `${n.her}, run from Haneda to the check-in — ${n.me} has the passports.`;
  chip = document.createElement('aside');
  chip.className = 'jp-game-invite'; chip.setAttribute('role', 'complementary'); chip.setAttribute('aria-label', 'Game invitation');
  chip.innerHTML = `<span class="gi-ic">${RUNNER}</span><span><b>Two-minute break?</b><small>${esc(line)}</small></span>`
    + '<button type="button" class="gi-play">Play</button><button type="button" class="gi-x" aria-label="Not now">' + CLOSE + '</button>';
  chip.querySelector('.gi-play').addEventListener('click', () => { openGame(ctx); });
  chip.querySelector('.gi-x').addEventListener('click', () => closeInvite());
  chip.addEventListener('keydown', e => { if (e.key === 'Escape') closeInvite(); });
  if (!RM()) chip.dataset.state = 'enter';
  document.body.appendChild(chip);
  if (!RM()) requestAnimationFrame(() => requestAnimationFrame(() => { if (chip) delete chip.dataset.state; }));
  save(INVITE_KEY, today(ctx));
  chipTimer = setTimeout(closeInvite, 20000);
  return true;
}
export function closeInvite() {
  clearTimeout(chipTimer);
  const el = chip; chip = null; if (!el) return;
  if (RM()) { el.remove(); return; }
  el.dataset.state = 'leave'; setTimeout(() => el.remove(), 260);
}
