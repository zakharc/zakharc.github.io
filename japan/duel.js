// duel.js — "Settle it" rock-paper-scissors when the two of you picked different options (Lane A).
// Both throw in secret (async through sync), reveal animation once both threw, tie → rematch, winner's pick agreed.
import { EV } from './contracts.js';
import { $, esc, arr, T, bus, nameOf, optKey, RM, vib } from './core.js';
import { role, other } from './marks.js';
import * as roles from './roles.js';
import { injectSection } from './propose.js';

const HAND = { rock: ['✊', 'Rock'], paper: ['✋', 'Paper'], scissors: ['✌️', 'Scissors'] };
const seen = {};            // itemId → last state shown, to animate the reveal once
let ctx = null;
const optTitle = (itemId, key) => { const r = T.itemById[itemId]; const o = r && arr(r.it.options).find(x => optKey(r.it, x) === key); return o ? o.title : '—'; };
const whoTag = w => `<span class="pl-who pl-${w}"><i aria-hidden="true"></i>${esc(nameOf(w))}</span>`;

/** Should the stop sheet show a duel card for this item? (different picks, or a duel in progress / decided) */
export const hasDuel = id => roles.conflicts().includes(id) || roles.duel(id).state !== 'idle';

function cardHTML(id) {
  const d = roles.duel(id), o = role ? other(role) : 'her', me = role || 'me';
  const picks = `<p class="pl-picks">${whoTag('me')} <b>${esc(optTitle(id, d.picks.me))}</b> <span aria-hidden="true">vs</span><span class="sr">versus</span> ${whoTag('her')} <b>${esc(optTitle(id, d.picks.her))}</b></p>`;
  const hands = (dis) => `<div class="pl-hands" role="group" aria-label="Throw your hand">${Object.keys(HAND).map(h => `<button type="button" class="pl-hand" data-throw="${h}" data-item="${esc(id)}" aria-label="${HAND[h][1]}"${dis ? ' disabled' : ''}><span aria-hidden="true">${HAND[h][0]}</span><small>${HAND[h][1]}</small></button>`).join('')}</div>`;
  const reveal = (cls) => `<div class="pl-reveal ${cls}" aria-hidden="true"><span class="pl-fist pl-${me}">${HAND[d.mine] ? HAND[d.mine][0] : '✊'}</span><span class="pl-vs">vs</span><span class="pl-fist pl-${o}">${HAND[d.theirs] ? HAND[d.theirs][0] : '✊'}</span></div>`;
  let body = '', head = 'Different picks — settle it';
  if (!role) body = `<p class="pl-help">Choose who you are first, then throw.</p>`;
  else if (d.state === 'idle') body = `<p class="pl-help">Rock, paper, scissors — both throw in secret. Winner's pick goes in the plan.</p>${hands(false)}`;
  else if (d.state === 'their-turn') body = `<p class="pl-help"><b>${esc(nameOf(o))} has thrown.</b> Your move…</p>${hands(false)}`;
  else if (d.state === 'waiting') body = `<p class="pl-help">You threw ${HAND[d.mine][0]} — waiting for ${esc(nameOf(o))}…</p>${hands(true)}`;
  else if (d.state === 'tie') { head = 'Draw!'; body = `${reveal('pl-tie')}<p class="pl-help" role="status">Both ${HAND[d.mine][1].toLowerCase()} — once more.</p><button type="button" class="btn btn-go pl-btn" data-rematch="${esc(id)}">Again</button>`; }
  else if (d.state === 'won') {
    const w = d.winner; head = `${esc(nameOf(w))} wins!`;
    body = `${reveal('pl-won')}<p class="pl-help" role="status">👑 <b>${esc(optTitle(id, roles.duel(id).picks[w] || d.picks[w]))}</b> it is — agreed for both of you.</p>`;
  }
  return `<section class="pl-sec pl-duel pl-st-${d.state}" data-pl="duel" aria-labelledby="pl-duel-${esc(id)}"><h3 id="pl-duel-${esc(id)}"><span aria-hidden="true">✊✋✌️</span> ${head}</h3>${d.state === 'won' ? '' : picks}${body}<p class="pl-round">Round ${d.round}</p></section>`;
}
function paint() {
  const sh = $('#sheet'); if (!sh || !sh.open) return;
  const sc = $('.sh-scroll', sh), id = sc && sc.dataset.k; if (!id || !T.itemById[id]) return;
  if (!hasDuel(id)) { const old = $('[data-pl="duel"]', sc); if (old) old.remove(); return; }
  const prev = seen[id], d = roles.duel(id); seen[id] = d.state;
  const el = injectSection(sh, cardHTML(id), 'duel');
  // reveal: shake both fists, then show the hands (skipped under reduced motion)
  if (el && (d.state === 'tie' || d.state === 'won') && prev && prev !== d.state && !RM.matches) {
    const rv = $('.pl-reveal', el); if (rv) { rv.classList.add('pl-shaking'); setTimeout(() => rv.classList.remove('pl-shaking'), 900); }
    vib(d.state === 'won' ? [20, 60, 20] : 12);
    // couple: throw ('rps'), then cheer / sad for the local player (think on a draw)
    const hero = ctx && ctx.hero && ctx.hero();
    if (hero && hero.gesture) { hero.gesture('rps'); setTimeout(() => hero.gesture(d.state === 'tie' ? 'think' : d.winner === role ? 'cheer' : 'sad'), 950); }
  }
}
export function mount(c) {
  ctx = c;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-throw]'); if (t) { e.preventDefault(); if (roles.throwHand(t.dataset.item, t.dataset.throw)) vib(8); return; }
    const r = e.target.closest('[data-rematch]'); if (r) { e.preventDefault(); roles.rematch(r.dataset.rematch); }
  });
  bus.on(EV.SHEET_OPEN, () => paint());
  [EV.DUEL_CHANGE, EV.ROLE_CHANGE, EV.NAMES_CHANGE].forEach(ev => bus.on(ev, paint));
  bus.on(EV.MARK_CHANGE, d => { if (d.kind === 'picks') paint(); });
  paint();
}
