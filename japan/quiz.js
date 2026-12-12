// quiz.js — "Did you know?" at stops with quiz questions (score per person) + the stop's little couple moment (Lane A).
import { EV } from './contracts.js';
import { $, esc, arr, T, bus, nameOf, vib, toast } from './core.js';
import { role } from './marks.js';
import * as roles from './roles.js';
import { injectSection } from './propose.js';

let ctx = null;
const step = {};            // itemId → index of the question shown
const whoTag = w => `<span class="pl-who pl-${w}"><i aria-hidden="true"></i>${esc(nameOf(w))}</span>`;

function scoreLine() {
  const s = roles.quizScore();
  return ['me', 'her'].map(w => `${whoTag(w)} <b>${s[w].ok}</b>/${s[w].n}`).join(' · ');
}
function quizHTML(id) {
  const qs = roles.quizFor(id); if (!qs.length) return '';
  let i = step[id]; if (i == null) { i = qs.findIndex(q => !roles.quizAnswer(q.id, role)); if (i < 0) i = 0; step[id] = i; }
  const q = qs[i], mine = role && roles.quizAnswer(q.id, role), o = role === 'her' ? 'me' : 'her', theirs = roles.quizAnswer(q.id, o);
  const answers = q.a.map((a, k) => {
    const cls = mine ? (k === q.ok ? ' pl-right' : k === mine.a ? ' pl-wrong' : '') : '';
    return `<button type="button" class="pl-ans${cls}" data-quiz="${esc(q.id)}" data-a="${k}"${mine ? ' disabled' : ''} aria-pressed="${mine && mine.a === k ? 'true' : 'false'}">${esc(a)}${mine && k === q.ok ? '<span class="sr"> (right answer)</span>' : ''}</button>`;
  }).join('');
  const result = mine ? `<p class="pl-fact" role="status"><b>${mine.ok ? 'Right! ' : 'Not quite — '}</b>${esc(q.fact)}</p>${theirs ? `<p class="pl-their">${whoTag(o)} ${theirs.ok ? 'got it right' : 'missed this one'}</p>` : ''}` : '';
  const nav = qs.length > 1 ? `<div class="pl-qnav"><span>${i + 1} of ${qs.length}</span>${i < qs.length - 1 ? `<button type="button" class="btn pl-btn" data-quiz-next="${esc(id)}">Next question</button>` : ''}</div>` : '';
  return `<section class="pl-sec pl-quiz" data-pl="quiz" aria-labelledby="pl-quiz-${esc(id)}"><h3 id="pl-quiz-${esc(id)}">💡 Did you know?</h3>
    <p class="pl-q">${esc(q.q)}</p><div class="pl-answers">${answers}</div>${role ? '' : '<p class="pl-help">Choose who you are to keep score.</p>'}${result}${nav}
    <p class="pl-score">Quiz score · ${scoreLine()}</p></section>`;
}
function momentHTML(id) {
  const m = roles.momentFor(id); if (!m) return '';
  return `<section class="pl-sec pl-moment" data-pl="moment" aria-labelledby="pl-mo-${esc(id)}"><h3 id="pl-mo-${esc(id)}"><span aria-hidden="true">${esc(m.emoji)}</span> Moment · ${esc(m.title)}</h3>
    <p>${esc(m.text)}</p><button type="button" class="btn pl-btn" data-moment="${esc(id)}">${esc(m.emoji)} Let's do it</button></section>`;
}
const showMoment = it => !!it && !['transit', 'flight', 'stay'].includes(it.kind);
function paint() {
  const sh = $('#sheet'); if (!sh || !sh.open) return;
  const sc = $('.sh-scroll', sh), id = sc && sc.dataset.k, r = id && T.itemById[id]; if (!r) return;
  const q = quizHTML(id); if (q) injectSection(sh, q, 'quiz'); else { const x = $('[data-pl="quiz"]', sc); if (x) x.remove(); }
  if (showMoment(r.it)) injectSection(sh, momentHTML(id), 'moment');
}
export function mount(c) {
  ctx = c;
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-quiz]');
    if (a) { e.preventDefault(); if (!role) { toast('Choose who you are first (tap the seal at the top)'); return; }
      const ok = roles.answer(a.dataset.quiz, +a.dataset.a); if (ok != null) vib(ok ? [8, 30, 8] : 20); return; }
    const n = e.target.closest('[data-quiz-next]'); if (n) { e.preventDefault(); step[n.dataset.quizNext] = (step[n.dataset.quizNext] || 0) + 1; paint(); const b = $('.pl-quiz .pl-ans'); if (b) b.focus(); return; }
    const m = e.target.closest('[data-moment]');
    if (m) { e.preventDefault(); const mo = roles.momentFor(m.dataset.moment); if (!mo) return;
      const hero = ctx && ctx.hero && ctx.hero(); if (hero && hero.gesture) try { hero.gesture(mo.gesture); } catch (err) {}
      toast(`${esc(mo.emoji)} ${esc(mo.title)} — enjoy!`, role); vib(10); }
  });
  bus.on(EV.SHEET_OPEN, () => paint());
  [EV.QUIZ_ANSWER, EV.ROLE_CHANGE, EV.NAMES_CHANGE].forEach(ev => bus.on(ev, paint));
  paint();
}
