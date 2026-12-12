// propose.js — propose a change from the stop sheet, the "Changes" inbox, inline chips on day cards, a live
// Agree/Decline toast when the other phone proposes something, and a little highlight when the plan updates (Lane A).
import { EV } from './contracts.js';
import { $, $$, esc, ic, arr, T, base, bus, toast, nameOf, openDlg, closeDlg, dEn, optKey, RM, vib } from './core.js';
import { role, other } from './marks.js';
import * as roles from './roles.js';

let ctx = null, composeEl = null, inboxEl = null;
const KINDS = [['swap', 'Swap option'], ['replace', 'Replace'], ['add', 'Add after'], ['remove', 'Remove'], ['time', 'Change time'], ['note', 'Note']];
const STOP_KINDS = [['sight', 'Sight'], ['food', 'Food'], ['cafe', 'Café'], ['shop', 'Shop'], ['nature', 'Nature'], ['night', 'Night'], ['experience', 'Experience']];
const who = w => `<span class="pl-who pl-${w}"><i aria-hidden="true"></i>${esc(nameOf(w))}</span>`;
const itemRef = id => (T.itemById[id] || (base() && base().itemById[id]) || null);
const titleOf = id => { const r = itemRef(id); return r ? r.it.title : 'a stop'; };
const dayLabel = dayId => { const d = T.dayById[dayId]; return d ? `Day ${d._i} · ${dEn(d.date)}` : ''; };
const optTitle = (itemId, key) => { const r = itemRef(itemId); const o = r && arr(r.it.options).find(x => optKey(r.it, x) === key); return o ? o.title : 'another option'; };

/** One-line description of a change, e.g. "● Mykola wants to remove <b>Nakamise-dōri</b>". */
export function changeLine(c) {
  const p = c.payload || {}, t = `<b>${esc(titleOf(c.itemId))}</b>`;
  switch (c.kind) {
    case 'swap': return `${who(c.by)} picks <b>${esc(optTitle(c.itemId, p.optKey))}</b> for ${t}`;
    case 'add': return p.replaces ? `${who(c.by)} suggests <b>${esc(p.title)}</b> instead of <b>${esc(titleOf(p.replaces))}</b>`
      : `${who(c.by)} wants to add <b>${esc(p.title)}</b> ${p.afterItemId ? `after <b>${esc(titleOf(p.afterItemId))}</b>` : `to ${esc(dayLabel(c.dayId))}`}${p.time ? ` at ${esc(p.time)}` : ''}`;
    case 'remove': return `${who(c.by)} suggests dropping ${t}`;
    case 'time': return `${who(c.by)} wants to move ${t} to <b>${esc(p.time)}${p.end ? '–' + esc(p.end) : ''}</b>`;
    case 'note': return `${who(c.by)} on ${t}: “${esc(p.text)}”`;
  }
  return `${who(c.by)} · ${t}`;
}
const STATUS = { open: 'Waiting', agreed: 'In the plan', declined: 'Declined' };
/** Card for a change: actions depend on who proposed it. full = inbox (replies, reply box). */
function changeCard(c, full) {
  const mine = c.by === role, p = c.payload || {};
  const extra = [p.place && `${ic('pin')}${esc(p.place)}`, p.note && c.kind !== 'note' && `“${esc(p.note)}”`].filter(Boolean);
  const acts = c.status === 'open' && role
    ? (mine ? `<button type="button" class="btn pl-btn" data-pl-act="declined" data-chg="${esc(c.id)}">Withdraw</button>`
      : `<button type="button" class="btn btn-go pl-btn" data-pl-act="agreed" data-chg="${esc(c.id)}">Agree</button><button type="button" class="btn pl-btn" data-pl-act="declined" data-chg="${esc(c.id)}">Decline</button>`)
    : `<span class="pl-status pl-st-${esc(c.status)}">${STATUS[c.status] || ''}${c.resolvedBy && c.status !== 'open' ? ` · ${esc(nameOf(c.resolvedBy))}` : ''}</span>`;
  const reps = arr(c.replies).map(r => `<p class="pl-reply">${who(r.by)} ${esc(r.text)}</p>`).join('');
  return `<article class="pl-chg pl-${esc(c.status)}${mine ? ' pl-mine' : ''}" data-chg-card="${esc(c.id)}">
    <p class="pl-line">${changeLine(c)}</p>${extra.length ? `<p class="pl-extra">${extra.join(' · ')}</p>` : ''}${full ? reps : ''}
    <div class="pl-acts">${acts}${full && role ? `<form class="pl-replyf" data-chg="${esc(c.id)}"><label class="sr" for="rp-${esc(c.id)}">Reply</label><input id="rp-${esc(c.id)}" name="t" maxlength="300" placeholder="Reply…" autocomplete="off"><button type="submit" class="btn pl-btn">Send</button></form>` : ''}</div></article>`;
}

/* ================= composer ================= */
function field(id, label, html) { return `<div class="pl-field"><label for="${id}">${label}</label>${html}</div>`; }
function composeForm(kind, r) {
  const it = r.it, opts = arr(it.options).filter(o => o && o.title);
  const stopFields = (time) => field('pl-title', 'What', `<input id="pl-title" name="title" required maxlength="80" placeholder="Name of the place">`)
    + field('pl-place', 'Where (optional)', `<input id="pl-place" name="place" maxlength="80" placeholder="Area or address">`)
    + `<div class="pl-2">${field('pl-time', 'Time', `<input id="pl-time" name="time" type="time" value="${esc(time || '')}">`)}${field('pl-kind', 'Kind', `<select id="pl-kind" name="kind">${STOP_KINDS.map(([k, l]) => `<option value="${k}"${k === (it.kind === 'transit' ? 'sight' : it.kind) ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}</div>`
    + field('pl-note', 'Why (optional)', `<textarea id="pl-note" name="note" rows="2" maxlength="300" placeholder="A line for ${esc(nameOf(other(role)))}"></textarea>`);
  switch (kind) {
    case 'swap': return `<fieldset class="pl-opts"><legend>Pick the option you'd like</legend>${opts.map((o, i) => `<label class="pl-opt"><input type="radio" name="opt" value="${esc(optKey(it, o))}"${i ? '' : ' checked'}><span>${esc(o.title)}</span></label>`).join('')}</fieldset>`;
    case 'replace': return stopFields(it.t);
    case 'add': return stopFields('');
    case 'remove': return field('pl-note', 'Why (optional)', `<textarea id="pl-note" name="note" rows="2" maxlength="300"></textarea>`);
    case 'time': return `<div class="pl-2">${field('pl-time', 'New start', `<input id="pl-time" name="time" type="time" required value="${esc(it.t || '')}">`)}${field('pl-end', 'End (optional)', `<input id="pl-end" name="end" type="time" value="${esc(it.end || '')}">`)}</div>`;
    case 'note': return field('pl-note', 'Your note', `<textarea id="pl-note" name="note" rows="3" required maxlength="300" placeholder="e.g. Let's go before the crowds"></textarea>`);
  }
  return '';
}
/** Open the composer for a stop. kind preselects a tab. */
export function openComposer(itemId, kind) {
  const r = T.itemById[itemId]; if (!r) return;
  if (!role) { toast('Choose who you are first (tap the seal at the top)'); return; }
  const opts = arr(r.it.options).filter(o => o && o.title);
  const kinds = KINDS.filter(([k]) => k !== 'swap' || opts.length);
  kind = kinds.some(([k]) => k === kind) ? kind : kinds[0][0];
  composeEl.innerHTML = `<button type="button" class="ib sh-close pl-x" aria-label="Close">${ic('close')}</button>
    <p class="eyebrow">Suggest a change</p><h2 id="pl-compose-title">${esc(r.it.title)}</h2><p class="sub">${esc(dayLabel(r.day.id))}${r.it.t ? ' · ' + esc(r.it.t) : ''} — ${esc(nameOf(other(role)))} gets to agree.</p>
    <div class="pl-kinds" role="radiogroup" aria-label="Kind of change">${kinds.map(([k, l]) => `<button type="button" role="radio" class="pl-kind" data-kind="${k}" aria-checked="${k === kind}">${l}</button>`).join('')}</div>
    <form class="pl-form" id="pl-form">${composeForm(kind, r)}<div class="pl-row"><button type="button" class="btn pl-btn" data-pl-cancel>Cancel</button><button type="submit" class="btn btn-go pl-btn">Send to ${esc(nameOf(other(role)))}</button></div></form>`;
  openDlg(composeEl);
  $$('.pl-kind', composeEl).forEach(b => b.onclick = () => openComposer(itemId, b.dataset.kind));
  $('.pl-x', composeEl).onclick = () => closeDlg(composeEl);
  $('[data-pl-cancel]', composeEl).onclick = () => closeDlg(composeEl);
  $('#pl-form', composeEl).onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target), g = k => String(f.get(k) || '').trim();
    let c = { kind, itemId, dayId: r.day.id, payload: {} };
    if (kind === 'swap') c.payload = { optKey: g('opt') };
    else if (kind === 'replace' || kind === 'add') c = { kind: 'add', itemId, dayId: r.day.id, payload: { afterItemId: itemId, title: g('title'), place: g('place'), time: g('time'), kind: g('kind') || 'sight', note: g('note'), ...(kind === 'replace' ? { replaces: itemId } : {}) } };
    else if (kind === 'remove') c.payload = g('note') ? { note: g('note') } : {};
    else if (kind === 'time') c.payload = { time: g('time'), ...(g('end') ? { end: g('end') } : {}) };
    else if (kind === 'note') c.payload = { text: g('note') };
    const id = roles.propose(c);
    if (id) { closeDlg(composeEl); vib(8); toast(`Sent to ${esc(nameOf(other(role)))} 💌`, role); }
  };
  const first = $('#pl-form input:not([type=radio]), #pl-form textarea, #pl-form input[type=radio]', composeEl); if (first) first.focus({ preventScroll: true });
}

/* ================= inbox ================= */
export function openInbox() { renderInbox(); openDlg(inboxEl); }
function renderInbox() {
  const open = roles.openChanges(), done = allChanges().filter(c => c.status !== 'open').sort((a, b) => (b.resolvedAt || b.at) - (a.resolvedAt || a.at)).slice(0, 12);
  const conflicts = roles.conflicts();
  inboxEl.innerHTML = `<button type="button" class="ib sh-close pl-x" aria-label="Close">${ic('close')}</button>
    <p class="eyebrow">Together</p><h2 id="pl-inbox-title">Changes${open.length ? ` (${open.length})` : ''}</h2>
    <p class="sub">${open.length ? 'Agree and it becomes part of the plan on both phones.' : 'Nothing waiting. Suggest a change from any stop.'}</p>
    ${conflicts.length ? `<section class="pl-group"><h3>Different picks · settle it</h3>${conflicts.map(id => `<button type="button" class="pl-settle" data-open-stop="${esc(id)}"><span aria-hidden="true">✊✋✌️</span><span><b>${esc(titleOf(id))}</b><small>${esc(nameOf('me'))}: ${esc(optTitle(id, (roles.duel(id).picks || {}).me))} · ${esc(nameOf('her'))}: ${esc(optTitle(id, (roles.duel(id).picks || {}).her))}</small></span></button>`).join('')}</section>` : ''}
    ${open.length ? `<section class="pl-group"><h3>Waiting</h3>${open.map(c => changeCard(c, true)).join('')}</section>` : ''}
    ${done.length ? `<section class="pl-group"><h3>Decided</h3>${done.map(c => changeCard(c, true)).join('')}</section>` : ''}`;
  $('.pl-x', inboxEl).onclick = () => closeDlg(inboxEl);
}
const allChanges = () => roles.allChanges();

/* ================= sheet section + day chips ================= */
function sheetSection(id) {
  const list = roles.changesFor(id).filter(c => c.status === 'open' || (c.status === 'agreed' && (c.kind === 'note' || c.kind === 'add')));
  const r = T.itemById[id], added = r && r.it._added && roles.change(r.it._added);
  return `<section class="pl-sec" data-pl="propose" aria-labelledby="pl-sec-${esc(id)}"><h3 id="pl-sec-${esc(id)}">Plan together</h3>
    ${added ? `<p class="pl-added">✨ Added by ${who(added.by)}${added.payload && added.payload.note ? ` — “${esc(added.payload.note)}”` : ''}</p>` : ''}
    ${list.map(c => changeCard(c, false)).join('')}
    <button type="button" class="btn pl-suggest" data-pl-suggest="${esc(id)}">${ic('swap')}<span>Suggest a change<small>swap · replace · add · remove · time · note</small></span></button></section>`;
}
export function injectSection(sheet, html, key) {
  const scroll = $('.sh-scroll', sheet); if (!scroll) return null;
  const old = $(`[data-pl="${key}"]`, scroll); if (old) old.remove();
  const tmp = document.createElement('div'); tmp.innerHTML = html.trim(); const el = tmp.firstElementChild; if (!el) return null;
  // play sections sit together before the stop pager, always in the order duel · quiz · moment · propose
  const order = ['duel', 'quiz', 'moment', 'propose'], mine = order.indexOf(key);
  const next = $$('[data-pl]', scroll).find(x => order.indexOf(x.dataset.pl) > mine);
  const pager = $('.sheet-pager', scroll);
  if (next) next.before(el); else if (pager) pager.before(el); else scroll.appendChild(el);
  return el;
}
function paintSheet() {
  const sh = $('#sheet'); if (!sh || !sh.open) return;
  const sid = $('.sh-scroll', sh) && $('.sh-scroll', sh).dataset.k; if (!sid || !T.itemById[sid]) return;
  injectSection(sh, sheetSection(sid), 'propose');
}
function chipsFor(id) {
  const out = [];
  const open = roles.changesFor(id).filter(c => c.status === 'open');
  if (open.length) out.push(`<span class="pl-chip pl-chip-open">${ic('swap')}${open.length === 1 ? '1 change waiting' : open.length + ' changes waiting'}</span>`);
  const r = T.itemById[id];
  if (r && r.it._added) { const c = roles.change(r.it._added); if (c) out.push(`<span class="pl-chip pl-chip-new">✨ Added by ${esc(nameOf(c.by))}</span>`); }
  if (r && arr(r.it._notes).length) out.push(`<span class="pl-chip">📝 ${arr(r.it._notes).length === 1 ? 'Note' : arr(r.it._notes).length + ' notes'}</span>`);
  ['me', 'her'].forEach(w => { if (roles.review(id, w) === 'skip') out.push(`<span class="pl-chip pl-chip-skip pl-${w}"><i aria-hidden="true"></i>${esc(nameOf(w))} would skip</span>`); });
  if (roles.conflicts().includes(id)) out.push(`<button type="button" class="pl-chip pl-chip-duel" data-open-stop="${esc(id)}">✊ Settle it</button>`);
  return out.join('');
}
function decorateDay() {
  const day = $('#day'); if (!day) return;
  $$('[id^="it-"]', day).forEach(li => {
    const id = li.id.slice(3), host = $('article', li) || li;
    let box = $(':scope > .pl-chips', host); const html = chipsFor(id);
    if (!html) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.className = 'pl-chips'; host.appendChild(box); }
    if (box.innerHTML !== html) box.innerHTML = html;
  });
}
function paintBadge() {
  const b = $('#btn-changes'), n = role ? roles.openChanges().filter(c => c.by !== role).length + roles.conflicts().length : 0;
  if (!b) return;
  b.hidden = false;
  const em = $('#chg-badge'); if (em) em.textContent = n ? String(n) : '';
  b.setAttribute('aria-label', n ? `Changes — ${n} waiting for you` : 'Changes');
}

/* ================= live toast + agreed highlight ================= */
function liveToast(c) {
  const t = document.createElement('div'); t.className = 'toast pl-toast'; t.setAttribute('role', 'alert');
  t.innerHTML = `<span class="pl-tt">${changeLine(c)}</span><span class="pl-tacts"><button type="button" class="btn btn-go pl-btn" data-pl-act="agreed" data-chg="${esc(c.id)}">Agree</button><button type="button" class="btn pl-btn" data-pl-act="declined" data-chg="${esc(c.id)}">Decline</button><button type="button" class="btn pl-btn" data-pl-view>View</button></span>`;
  $('#toasts').appendChild(t); vib([10, 40, 10]);
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 400); };
  t.addEventListener('click', e => { if (e.target.closest('[data-pl-act]')) setTimeout(kill, 50); if (e.target.closest('[data-pl-view]')) { kill(); openInbox(); } });
  setTimeout(kill, 30000);
}
function flash(id) {
  const el = $(`#day #it-${CSS.escape(id)}`) || $(`#day [data-k="${CSS.escape(id)}"]`); if (!el) return;
  el.classList.remove('pl-flash'); void el.offsetWidth; el.classList.add('pl-flash');
  if (!RM.matches) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  setTimeout(() => el.classList.remove('pl-flash'), 2200);
}

/* ================= wiring ================= */
function ensureDom() {
  const mk = (id, label) => { let d = document.getElementById(id); if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'dlg pl-dlg'; d.setAttribute('aria-labelledby', label); document.body.appendChild(d);
    d.addEventListener('close', () => { if (!$$('dialog[open]').length) document.documentElement.classList.remove('lock'); });
    d.addEventListener('click', e => { if (e.target === d) closeDlg(d); }); } return d; };
  composeEl = mk('pl-compose', 'pl-compose-title'); inboxEl = mk('pl-inbox', 'pl-inbox-title');
}
function wire() {
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-pl-act]');
    if (a) { e.preventDefault(); const ok = roles.resolve(a.dataset.chg, a.dataset.plAct); if (ok) { vib(8); if (a.dataset.plAct === 'agreed') toast('Agreed 💞 — the plan is updated for both of you'); } return; }
    const s = e.target.closest('[data-pl-suggest]'); if (s) { e.preventDefault(); openComposer(s.dataset.plSuggest); return; }
    const o = e.target.closest('[data-open-stop]'); if (o) { e.preventDefault(); if ($('#pl-inbox').open) closeDlg($('#pl-inbox')); ctx.nav.open(o.dataset.openStop); return; }
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('.pl-replyf'); if (!f) return; e.preventDefault();
    const v = f.elements.t.value; if (roles.reply(f.dataset.chg, v)) { f.elements.t.value = ''; }
  });
  const btn = $('#btn-changes'); if (btn) btn.onclick = openInbox;
  bus.on(EV.SHEET_OPEN, () => paintSheet());
  bus.on(EV.CHANGE_NEW, d => { if (d.change) liveToast(d.change); });
  const refresh = () => { decorateDay(); paintBadge(); paintSheet(); if (inboxEl.open) renderInbox(); };
  [EV.CHANGE_UPDATE, EV.REVIEW_CHANGE, EV.DUEL_CHANGE, EV.ROLE_CHANGE, EV.NAMES_CHANGE].forEach(ev => bus.on(ev, refresh));
  bus.on(EV.MARK_CHANGE, d => { if (d.kind === 'picks' || d.kind === 'skips') refresh(); });
  bus.on(EV.CHANGE_UPDATE, d => {
    const c = d.change; if (!d.remote || !c || !role || c.by !== role || c.status === 'open') return;
    const by = c.resolvedBy || other(role), what = esc(c.kind === 'add' ? (c.payload || {}).title || 'the new stop' : titleOf(c.itemId));
    toast(c.status === 'agreed' ? `${esc(nameOf(by))} agreed 💞 — <b>${what}</b> is updated in the plan` : `${esc(nameOf(by))} declined your change to <b>${what}</b>`, by);
  });
  bus.on(EV.PLAN_CHANGE, d => {
    const c = d.changeId && roles.change(d.changeId);
    setTimeout(() => { decorateDay(); if (c) flash(c.kind === 'add' ? 'x-' + c.id : c.itemId); }, 420);
  });
  const day = $('#day'); if (day && 'MutationObserver' in window) new MutationObserver(() => decorateDay()).observe(day, { childList: true });
}
/** View module entry (called by app.js once loaded). */
export function mount(c) { ctx = c; ensureDom(); wire(); paintBadge(); decorateDay(); paintSheet(); }
export { renderInbox as refreshInbox };
