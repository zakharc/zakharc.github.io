/* Chronicles of Novartis — a tiny satirical runner hidden in the trip apps.
   Self-contained: injects its own styles and a full-screen game dialog. Two level sets:
   - "korea" (default, korea.html): also adds a "More" menu entry and an occasional invite, exactly as before.
   - "japan" (japan/game.js, or <script data-level-set="japan">): Japan levels, own best-score key, no Korea menu/invite.
   API: window.NovartisGame = { open({levelSet, names, role, onClose}), close(), levelSets }.
   Only reads the apps' localStorage keys (names, role, sound, best score). */
(() => {
  "use strict";
  // the app strips ?as=/?fb= (and everything else but ?trip=) from the address bar before deferred scripts run
  const navUrl = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0] || {}).name || location.href;
  const qs = new URLSearchParams(location.search + "&" + (new URL(navUrl, location.href).search.slice(1)));
  if (qs.has("visual-preview") || window.__novartisGame) return;
  window.__novartisGame = true;
  // classic <script data-level-set="japan"> picks the Japan set; loaded as a module (japan/game.js) currentScript is null
  const script = document.currentScript, DEFAULT_SET = script && script.dataset && script.dataset.levelSet === "japan" ? "japan" : "korea";

  const KEYS = {
    korea: { sound: "sbtrip-novartis-sound-v1", best: "sbtrip-novartis-best-v1", invite: "sbtrip-novartis-invite-v1", played: "sbtrip-novartis-played-v1" },
    japan: { sound: "jp27-novartis-sound", best: "jp27-novartis-best", invite: "jp27-novartis-invite", played: "jp27-novartis-played" }
  };
  let KEY = KEYS.korea;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  let NAMES = null, ROLE = null; // names/role passed to open() win over the Korea app's stored names
  const names = () => Object.assign({ me: "Mykola", her: "Киця" }, read("sbtrip-names-v1", {}), NAMES || {});
  let FF = "Outfit, Manrope"; // canvas font family (Korea loads Outfit; Japan uses Inter)
  const touchFirst = () => matchMedia("(pointer: coarse)").matches;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /* the figurine's palette (same values as the 3D couple in index.html) */
  const P = { skin: "#f4dcc8", skinB: "#e7c6ae", dress: "#d8a7a7", dressB: "#c18d8f", hair: "#2b1f1d", eye: "#3b2a22",
    blush: "rgba(238,164,164,.8)", lip: "#c9646f", shoe: "#7a4b55", belt: "#b98b5e", collar: "#fafbff", gold: "#d59a17",
    lanyard: "#3b62d8", manTop: "#4a5370", manTopB: "#3c4460", manLegs: "#2f3650", hairM: "#8a6744", eyeM: "#4d6a48" };

  /* ---------- styles ---------- */
  const css = `
dialog#nvx-game{background:#cfe9f7;color:#111628;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
dialog#nvx-game[open]{animation:nvx-open .45s var(--ease,cubic-bezier(.2,.8,.2,1))}
dialog#nvx-game::backdrop{background:rgba(15,19,32,.55)}
@keyframes nvx-open{from{opacity:0;transform:scale(1.04)}to{opacity:1;transform:none}}
#nvx-game>canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#nvx-game .nvx-hud{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 0;display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;pointer-events:none;font-family:var(--body,system-ui)}
#nvx-game .nvx-pill{pointer-events:auto;display:flex;align-items:center;gap:6px;height:38px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,.78);backdrop-filter:blur(14px) saturate(1.4);-webkit-backdrop-filter:blur(14px) saturate(1.4);box-shadow:0 4px 16px rgba(17,22,40,.12);font:700 14px var(--display,system-ui);white-space:nowrap}
#nvx-game .nvx-lives{letter-spacing:1px;font-size:15px}
#nvx-game .nvx-lives i{font-style:normal;transition:transform .3s,opacity .3s}
#nvx-game .nvx-lives i.off{opacity:.22;filter:grayscale(1)}
#nvx-game .nvx-route{justify-self:center;width:min(440px,100%);display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;font:700 11px var(--body,system-ui);color:#3b4260;text-shadow:0 1px 0 rgba(255,255,255,.7)}
#nvx-game .nvx-track{grid-column:2;position:relative;height:8px;border-radius:99px;background:rgba(255,255,255,.7);box-shadow:inset 0 1px 2px rgba(17,22,40,.15)}
#nvx-game .nvx-fill{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:linear-gradient(90deg,#e8557a,#d59a17)}
#nvx-game .nvx-me{position:absolute;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#2b1f1d;border:2px solid #fff;box-shadow:0 2px 6px rgba(17,22,40,.25);display:grid;place-items:center;font-size:11px}
#nvx-game .nvx-right{display:flex;gap:8px;align-items:center}
#nvx-game .nvx-ib{pointer-events:auto;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.78);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 4px 16px rgba(17,22,40,.12);color:#111628;border:0;cursor:pointer}
#nvx-game .nvx-ib svg{width:16px;height:16px}
#nvx-game .nvx-fx{grid-column:1/-1;display:flex;gap:6px;justify-content:center;min-height:30px}
#nvx-game .nvx-chip{display:flex;align-items:center;gap:6px;height:28px;padding:0 10px 0 8px;border-radius:999px;background:rgba(255,255,255,.85);font:700 12px var(--body,system-ui);box-shadow:0 3px 10px rgba(17,22,40,.12);animation:nvx-chip .4s cubic-bezier(.34,1.56,.64,1)}
#nvx-game .nvx-mop em{font-style:normal;letter-spacing:2px;color:#2fb3a0;font-size:11px}
#nvx-game .nvx-mop{animation:nvx-pop .4s cubic-bezier(.34,1.8,.64,1)}
@media (max-width:600px){ #nvx-game .nvx-level{top:40%} }
#nvx-game .nvx-chip b{display:block;width:34px;height:4px;border-radius:9px;background:rgba(17,22,40,.1);overflow:hidden}
#nvx-game .nvx-chip b i{display:block;height:100%;background:var(--k,#e8557a)}
@keyframes nvx-chip{from{transform:scale(.6);opacity:0}to{transform:none;opacity:1}}
#nvx-game .nvx-quip{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);max-width:min(88vw,520px);transform:translate(-50%,-8px);opacity:0;padding:10px 16px;border-radius:16px;background:rgba(17,22,40,.86);color:#fff;font:600 14px/1.35 var(--body,system-ui);text-align:center;pointer-events:none;box-shadow:0 10px 30px rgba(17,22,40,.25)}
#nvx-game .nvx-quip.show{animation:nvx-quip 2.6s var(--ease,ease) forwards}
#nvx-game .nvx-quip.good{background:linear-gradient(135deg,#e8557a,#d59a17)}
@keyframes nvx-quip{0%{opacity:0;transform:translate(-50%,-8px) scale(.94)}10%,78%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,-6px)}}
#nvx-game .nvx-card{position:absolute;left:50%;top:50%;translate:-50% -50%;transform:perspective(1100px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .35s cubic-bezier(.2,.8,.2,1);width:min(460px,calc(100vw - 28px));max-height:calc(100dvh - 120px);overflow:auto;padding:22px 22px 18px;border-radius:26px;background:rgba(255,255,255,.9);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);box-shadow:0 24px 70px rgba(17,22,40,.28);font-family:var(--body,system-ui);text-align:center;touch-action:auto}
#nvx-game .nvx-card[hidden]{display:none}
#nvx-game .nvx-card.in{animation:nvx-card .62s cubic-bezier(.22,.9,.32,1) both}
#nvx-game .nvx-card.out{animation:nvx-card-out .24s cubic-bezier(.5,0,.75,0) forwards;pointer-events:none}
@keyframes nvx-card{0%{opacity:0;scale:.62;rotate:-4deg}55%{opacity:1;scale:1.045;rotate:1deg}78%{scale:.985;rotate:-.4deg}100%{opacity:1;scale:1;rotate:0deg}}
@keyframes nvx-card-out{to{opacity:0;scale:.86;rotate:2.5deg}}
#nvx-game .nvx-card.in>:not(.nvx-stamp){animation:nvx-rise .55s cubic-bezier(.2,.9,.3,1.25) both;animation-delay:calc(var(--i,0) * 55ms + 130ms)}
#nvx-game .nvx-card.in>h2{animation:nvx-rise .55s cubic-bezier(.2,.9,.3,1.25) both,nvx-shine 5s linear infinite;animation-delay:calc(var(--i,0) * 55ms + 130ms),0s}
@keyframes nvx-rise{from{opacity:0;translate:0 16px;scale:.95}}
#nvx-game .nvx-card::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(circle at var(--gx,50%) var(--gy,0%),rgba(255,255,255,.7),transparent 46%);opacity:0;transition:opacity .35s;mix-blend-mode:soft-light}
#nvx-game .nvx-card.tilt::after{opacity:1}
#nvx-game .nvx-scrim{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,rgba(15,19,32,.12),rgba(15,19,32,.42));opacity:0;pointer-events:none;transition:opacity .35s ease}
#nvx-game .nvx-scrim.on{opacity:1;pointer-events:auto}
#nvx-game .nvx-eyebrow{margin:0 0 6px;font:800 11px var(--body,system-ui);letter-spacing:.14em;text-transform:uppercase;color:#e8557a}
#nvx-game h2{margin:0;font:800 clamp(24px,6vw,32px)/1.05 var(--display,system-ui);letter-spacing:-.02em;background:linear-gradient(100deg,#111628 20%,#e8557a 50%,#111628 80%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:nvx-shine 5s linear infinite}
@keyframes nvx-shine{from{background-position:100% 0}to{background-position:-150% 0}}
#nvx-game .nvx-sub{margin:10px auto 0;max-width:380px;color:#4b5270;font-size:14px;line-height:1.45}
#nvx-game .nvx-legend{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0 4px;text-align:left}
#nvx-game .nvx-legend h3{margin:0 0 6px;font:800 11px var(--body,system-ui);letter-spacing:.12em;text-transform:uppercase;color:#6b7392}
#nvx-game .nvx-legend ul{list-style:none;margin:0;padding:10px;border-radius:16px;background:#f3f4f8;display:grid;gap:7px}
#nvx-game .nvx-legend li{display:grid;grid-template-columns:22px 1fr;gap:6px;font-size:12.5px;line-height:1.25;color:#2a3048}
#nvx-game .nvx-legend li small{display:block;color:#6b7392;font-size:11px}
#nvx-game .nvx-keys{margin:12px 0 0;font:600 12.5px var(--body,system-ui);color:#6b7392}
#nvx-game kbd{display:inline-block;padding:1px 7px;border-radius:6px;background:#fff;border:1px solid rgba(17,22,40,.15);border-bottom-width:2px;font:700 11px var(--body,system-ui);color:#111628}
#nvx-game .nvx-stats{display:flex;justify-content:center;gap:8px;margin:16px 0 2px;flex-wrap:wrap}
#nvx-game .nvx-stats span{padding:8px 12px;border-radius:14px;background:#f3f4f8;font:600 12px var(--body,system-ui);color:#6b7392}
#nvx-game .nvx-stats b{display:block;font:800 18px var(--display,system-ui);color:#111628}
#nvx-game .nvx-actions{display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap}
.nvx-btn{position:relative;overflow:hidden;appearance:none;border:0;cursor:pointer;height:46px;padding:0 20px;border-radius:999px;font:700 15px var(--display,system-ui);display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:transform .18s cubic-bezier(.34,1.56,.64,1),translate .2s ease,box-shadow .2s}
.nvx-btn:active{transform:scale(.93)}
@media (hover:hover){ .nvx-btn:hover{translate:0 -2px} .nvx-btn.go:hover::before{left:130%;transition:left .7s ease} }
.nvx-btn.go::before{content:"";position:absolute;top:0;bottom:0;left:-60%;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.45),transparent);transform:skewX(-20deg);pointer-events:none}
#nvx-game .nvx-card .nvx-btn.go{animation:nvx-glow 2.4s ease-in-out 1s infinite}
@keyframes nvx-glow{50%{box-shadow:0 8px 30px rgba(232,85,122,.6),0 0 0 6px rgba(232,85,122,.12)}}
.nvx-ripple{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:rgba(255,255,255,.55);pointer-events:none;animation:nvx-ripple .55s ease-out forwards}
.nvx-btn.ghost .nvx-ripple{background:rgba(17,22,40,.14)}
@keyframes nvx-ripple{to{scale:22;opacity:0}}
.nvx-btn.small{height:38px;padding:0 14px;font-size:13.5px}
.nvx-btn.go{color:#fff;background:linear-gradient(135deg,#e8557a,#f2a25c);box-shadow:0 8px 22px rgba(232,85,122,.35)}
.nvx-btn.ghost{color:var(--ink,#111628);background:var(--soft,#f0f2f8)}
#nvx-game .nvx-btn.ghost{color:#111628;background:#eef0f6}
.nvx-btn:focus-visible,#nvx-game .nvx-ib:focus-visible{outline:3px solid rgba(232,85,122,.5);outline-offset:2px}
@media (max-width:600px){
  #nvx-game .nvx-legend{grid-template-columns:1fr}
  #nvx-game .nvx-route span{display:none}
  #nvx-game .nvx-card{padding:18px 16px 14px}
  #nvx-game .nvx-hud{grid-template-columns:minmax(0,1fr) repeat(3,44px);row-gap:6px}
  #nvx-game .nvx-right{display:contents}
  #nvx-game .nvx-lives{grid-column:1;grid-row:1;justify-self:start;gap:4px;letter-spacing:0;padding-inline:10px}
  #nvx-game .nvx-right .nvx-ib{grid-row:1}
  #nvx-game .nvx-snd{grid-column:2}
  #nvx-game .nvx-right [data-a="pause"]{grid-column:3}
  #nvx-game .nvx-right [data-a="close"]{grid-column:4}
  #nvx-game .nvx-score{grid-column:1;grid-row:2;justify-self:start}
  #nvx-game .nvx-route{grid-column:2/-1;grid-row:2;width:100%;padding:0 4px}
}
@media (max-height:520px){ #nvx-game .nvx-legend,#nvx-game .nvx-levels{display:none} #nvx-game .nvx-quip{bottom:10px} #nvx-game .nvx-note{top:58px} }

#nvx-game .nvx-route{position:relative}
#nvx-game .nvx-track u{position:absolute;top:-2px;bottom:-2px;width:2px;margin-left:-1px;background:rgba(255,255,255,.95);border-radius:2px;box-shadow:0 0 0 1px rgba(17,22,40,.08)}
#nvx-game .nvx-lvlname{grid-column:1/-1;text-align:center;font:800 10.5px var(--body,system-ui);font-style:normal;letter-spacing:.08em;text-transform:uppercase;color:#2a3048;text-shadow:0 1px 0 rgba(255,255,255,.8);margin-top:-2px}
#nvx-game .nvx-lives i.gain{display:inline-block;animation:nvx-pop .5s cubic-bezier(.34,1.8,.64,1)}
#nvx-game .nvx-lives i.lost{display:inline-block;animation:nvx-lost .7s ease-in}
@keyframes nvx-pop{0%{transform:scale(1.7)}100%{transform:none}}
@keyframes nvx-lost{0%{transform:scale(1.4) rotate(0)}30%{transform:translateX(-3px) rotate(-14deg)}60%{transform:translateX(3px) rotate(10deg)}100%{transform:none}}
#nvx-game .nvx-score.bump{animation:nvx-pop .35s cubic-bezier(.34,1.8,.64,1)}
#nvx-game .nvx-fx{align-items:center}
#nvx-game .nvx-chips{display:flex;gap:6px}
#nvx-game .nvx-combo{display:flex;align-items:center;height:28px;padding:0 11px;border-radius:999px;background:linear-gradient(135deg,#ff7a45,#e8557a);color:#fff;font:900 12.5px var(--display,system-ui);box-shadow:0 4px 14px rgba(232,85,122,.35);white-space:nowrap}
#nvx-game .nvx-combo[hidden]{display:none}
#nvx-game .nvx-combo.pop{animation:nvx-pop .45s cubic-bezier(.34,1.8,.64,1)}
#nvx-game .nvx-level{position:absolute;left:0;right:0;top:34%;display:grid;place-items:center;pointer-events:none;overflow:hidden;padding:20px 0}
#nvx-game .nvx-level .rib{position:relative;width:min(560px,84vw);min-width:0;padding:12px 24px 14px;border-radius:8px;text-align:center;color:#fff;background:linear-gradient(100deg,#e8557a,var(--a,#4f5fe6) 72%);box-shadow:0 18px 50px rgba(17,22,40,.3);transform:skewX(-10deg) translateX(-130vw);overflow:hidden;overflow-wrap:anywhere}
#nvx-game .nvx-level .rib::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(-45deg,rgba(255,255,255,.14) 0 12px,transparent 12px 24px);animation:nvx-stripes 1s linear infinite}
#nvx-game .nvx-level .rib>*{position:relative;display:block;transform:skewX(10deg);text-shadow:0 2px 0 rgba(17,22,40,.25)}
#nvx-game .nvx-level small{font:900 11px var(--body,system-ui);letter-spacing:.24em;text-transform:uppercase;opacity:.92}
#nvx-game .nvx-level b{font:900 clamp(24px,6.2vw,42px)/1.05 var(--display,system-ui);letter-spacing:-.01em;margin:2px 0 4px}
#nvx-game .nvx-level span{font:700 13px/1.3 var(--body,system-ui);opacity:.95}
#nvx-game .nvx-level.show .rib{animation:nvx-rib 3.2s cubic-bezier(.2,.9,.2,1) forwards}
@keyframes nvx-rib{0%{transform:skewX(-10deg) translateX(-130vw)}13%{transform:skewX(-10deg) translateX(4vw)}19%,80%{transform:skewX(-10deg) translateX(0)}100%{transform:skewX(-10deg) translateX(130vw)}}
@keyframes nvx-stripes{to{background-position:34px 0}}
#nvx-game .nvx-note{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 104px);width:min(380px,calc(100vw - 24px));display:grid;grid-template-columns:40px 1fr;gap:10px;align-items:center;padding:10px 12px;border-radius:18px;background:rgba(255,255,255,.9);backdrop-filter:blur(18px) saturate(1.6);-webkit-backdrop-filter:blur(18px) saturate(1.6);box-shadow:0 14px 36px rgba(17,22,40,.24);transform:translate(-50%,-220%);opacity:0;pointer-events:none;font-family:var(--body,system-ui);color:#111628}
#nvx-game .nvx-note.show{animation:nvx-note 5.4s cubic-bezier(.34,1.35,.64,1) forwards}
@keyframes nvx-note{0%{transform:translate(-50%,-220%);opacity:0}8%,90%{transform:translate(-50%,0);opacity:1}100%{transform:translate(-50%,-220%);opacity:0}}
#nvx-game .nvx-note>i{width:40px;height:40px;border-radius:11px;display:grid;place-items:center;font-style:normal;font-size:21px;background:linear-gradient(135deg,#eef0f6,#fff);box-shadow:inset 0 0 0 1px rgba(17,22,40,.07)}
#nvx-game .nvx-note .h{display:flex;justify-content:space-between;font:800 10.5px var(--body,system-ui);color:#6b7392;text-transform:uppercase;letter-spacing:.06em}
#nvx-game .nvx-note b{display:block;font:800 13.5px/1.25 var(--display,system-ui)}
#nvx-game .nvx-note p{margin:1px 0 0;font:500 12.5px/1.35 var(--body,system-ui);color:#3b4260}
#nvx-game .nvx-levels{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin:14px 0 0}
#nvx-game .nvx-levels span{display:flex;align-items:center;gap:5px;padding:4px 9px 4px 4px;border-radius:999px;background:linear-gradient(135deg,var(--a),color-mix(in srgb,var(--a) 68%,#111628));color:#fff;font:800 11px var(--body,system-ui);text-shadow:0 1px 1px rgba(17,22,40,.3);box-shadow:0 3px 8px rgba(17,22,40,.12)}
#nvx-game .nvx-levels b{display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.9);color:#111628;font:900 10px var(--display,system-ui);text-shadow:none}
#nvx-game .nvx-stamp{position:absolute;right:16px;top:16px;padding:5px 11px;border:3px solid currentColor;border-radius:8px;font:900 15px var(--display,system-ui);font-style:normal;letter-spacing:.1em;opacity:0;transform:rotate(14deg);animation:nvx-stamp .5s .5s cubic-bezier(.2,1.6,.4,1) forwards}
#nvx-game .nvx-card:has(.nvx-stamp) .nvx-eyebrow{padding:0 88px}
#nvx-game .nvx-stamp.no{color:#d7263d}
#nvx-game .nvx-stamp.ok{color:#1f9a5a}
@keyframes nvx-stamp{from{opacity:0;transform:scale(2.6) rotate(-6deg)}to{opacity:.9;transform:rotate(14deg)}}
@media (max-width:600px){ #nvx-game .nvx-note{top:calc(env(safe-area-inset-top,0px) + 136px)} #nvx-game .nvx-card:has(.nvx-stamp) .nvx-eyebrow{padding:0;margin-top:30px} }
@keyframes nvx-ribfade{0%,100%{opacity:0;transform:skewX(-10deg)}10%,85%{opacity:1;transform:skewX(-10deg)}}
@keyframes nvx-notefade{0%,100%{opacity:0;transform:translate(-50%,0)}8%,90%{opacity:1;transform:translate(-50%,0)}}
@keyframes nvx-quipfade{0%,100%{opacity:0;transform:translate(-50%,0)}10%,78%{opacity:1;transform:translate(-50%,0)}}
/* These durations are reading time, not decorative motion; retain them over the app's reduced-motion reset. */
@media (prefers-reduced-motion: reduce){
  #nvx-game .nvx-level.show .rib{animation:nvx-ribfade 3.2s linear forwards;animation-duration:3.2s!important}
  #nvx-game .nvx-note.show{animation:nvx-notefade 5.4s linear forwards;animation-duration:5.4s!important}
  #nvx-game .nvx-quip.show{animation:nvx-quipfade 2.6s linear forwards;animation-duration:2.6s!important}
  #nvx-game .nvx-level .rib::before{animation:none}
}

#nvx-game .nvx-hero{display:flex;align-items:center;justify-content:center;gap:4px;margin:-4px 0 4px}
#nvx-game .nvx-hero canvas{width:96px;height:120px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#nvx-game .nvx-bubble{position:relative;margin:0;max-width:190px;padding:9px 13px;border-radius:16px 16px 16px 4px;background:#fff;box-shadow:0 6px 18px rgba(17,22,40,.12);font:700 13px/1.3 var(--body,system-ui);color:#2a3048;text-align:left}
#nvx-game .nvx-bubble.pop{animation:nvx-pop .45s cubic-bezier(.34,1.8,.64,1)}
#nvx-game .nvx-wiggle,#nvx-game .nvx-card .nvx-wiggle.nvx-wiggle{animation:nvx-wiggle .6s ease-in-out}
@keyframes nvx-wiggle{20%{rotate:-6deg}40%{rotate:5deg}60%{rotate:-3deg}80%{rotate:2deg}}
#nvx-game .nvx-ev-head{display:flex;align-items:center;gap:12px;text-align:left}
#nvx-game .nvx-ava{flex:0 0 auto;width:58px;height:58px;border-radius:20px;display:grid;place-items:center;font-size:30px;background:linear-gradient(135deg,#fff,#eef0f6);box-shadow:0 8px 20px rgba(17,22,40,.14),inset 0 0 0 1px rgba(17,22,40,.06);animation:nvx-ring 1.4s ease-in-out infinite}
#nvx-game .nvx-ava.happy{animation:nvx-hop .5s cubic-bezier(.34,1.8,.64,1) 2}
@keyframes nvx-ring{0%,60%,100%{rotate:0deg}65%{rotate:-12deg}70%{rotate:10deg}75%{rotate:-8deg}80%{rotate:6deg}85%{rotate:0deg}}
@keyframes nvx-hop{50%{translate:0 -10px;scale:1.08}}
#nvx-game .nvx-ev-head .nvx-eyebrow{margin:0 0 2px}
#nvx-game .nvx-ev-name{display:block;font:800 19px/1.15 var(--display,system-ui);color:#111628}
#nvx-game .nvx-speech{position:relative;margin:14px 0 0;padding:12px 14px;min-height:44px;border-radius:4px 18px 18px 18px;background:#f3f4f8;text-align:left;font:600 14.5px/1.4 var(--body,system-ui);color:#2a3048}
#nvx-game .nvx-speech.reply{background:linear-gradient(135deg,#fff0f4,#fff6e6);box-shadow:inset 0 0 0 1px rgba(232,85,122,.18)}
#nvx-game .nvx-typed::after{content:"▍";margin-left:1px;color:#e8557a;animation:nvx-caret .8s steps(1) infinite}
#nvx-game .nvx-typed.done::after{content:none}
@keyframes nvx-caret{50%{opacity:0}}
#nvx-game .nvx-opts{display:grid;gap:8px;margin-top:14px}
#nvx-game .nvx-opt{position:relative;overflow:hidden;display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:10px;min-height:50px;padding:6px 12px;border:0;border-radius:16px;background:#fff;box-shadow:0 3px 10px rgba(17,22,40,.08),inset 0 0 0 1.5px rgba(17,22,40,.07);text-align:left;cursor:pointer;font:700 14.5px/1.2 var(--display,system-ui);color:#111628;transition:transform .2s cubic-bezier(.34,1.56,.64,1),box-shadow .2s,opacity .25s,scale .25s,translate .2s}
#nvx-game .nvx-opt>i{font-style:normal;font-size:22px;display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:#f3f4f8;transition:rotate .3s,scale .3s}
#nvx-game .nvx-opt small{display:block;margin-top:2px;font:700 11.5px var(--body,system-ui);color:#e8557a}
#nvx-game .nvx-opt kbd{opacity:.7}
@media (hover:hover){ #nvx-game .nvx-opt:hover{translate:4px 0;box-shadow:0 6px 16px rgba(17,22,40,.12),inset 0 0 0 2px rgba(232,85,122,.45)} #nvx-game .nvx-opt:hover>i{rotate:-10deg;scale:1.15} }
#nvx-game .nvx-opt:active{transform:scale(.97)}
#nvx-game .nvx-opt:focus-visible{outline:3px solid rgba(232,85,122,.5);outline-offset:2px}
#nvx-game .nvx-opts.chosen .nvx-opt{pointer-events:none}
#nvx-game .nvx-opts.chosen .nvx-opt:not(.pick){opacity:0;scale:.85}
#nvx-game .nvx-opts.chosen .nvx-opt.gone{display:none}
#nvx-game .nvx-card[data-kind=title] .nvx-actions{position:sticky;bottom:-18px;z-index:2;margin:12px -22px -18px;padding:12px 0 16px;background:linear-gradient(rgba(255,255,255,0),rgba(255,255,255,.96) 40%);border-radius:0 0 26px 26px}
@media (max-width:600px){ #nvx-game .nvx-card[data-kind=title] .nvx-actions{bottom:-14px;margin:10px -16px -14px;padding:10px 0 14px} }
#nvx-game .nvx-scrim.on~.nvx-note{visibility:hidden}
@media (min-width:900px) and (min-aspect-ratio:5/4){ #nvx-game .nvx-card[data-kind=event]{left:auto;right:max(24px,7vw);translate:0 -50%} }
#nvx-game .nvx-opts.chosen .nvx-opt.pick{box-shadow:0 8px 24px rgba(232,85,122,.3),inset 0 0 0 2px #e8557a;animation:nvx-pop .5s cubic-bezier(.34,1.8,.64,1)}
#nvx-game .nvx-tapnext{margin:10px 0 0;font:700 12px var(--body,system-ui);color:#6b7392;opacity:0;transition:opacity .3s}
#nvx-game .nvx-tapnext.on{opacity:1}
#nvx-game .nvx-play{display:flex;gap:12px;align-items:center;margin:14px 0 0;padding:12px;border-radius:18px;background:#f3f4f8;text-align:left}
#nvx-game .nvx-play>div{flex:1;min-width:0}
#nvx-game .nvx-play b{display:block;font:800 13px var(--display,system-ui);color:#111628}
#nvx-game .nvx-play small{display:block;font:600 11.5px var(--body,system-ui);color:#6b7392;margin-top:2px}
#nvx-game .nvx-meter{height:7px;margin-top:6px;border-radius:9px;background:rgba(17,22,40,.08);overflow:hidden}
#nvx-game .nvx-meter i{display:block;height:100%;width:var(--m,0%);border-radius:9px;background:linear-gradient(90deg,#8a5a3c,#d59a17);transition:width .4s cubic-bezier(.34,1.56,.64,1)}
#nvx-game .nvx-cup{position:relative;flex:0 0 auto;width:64px;height:64px;border:0;border-radius:18px;background:#fff;box-shadow:0 4px 14px rgba(17,22,40,.1);cursor:pointer;padding:0}
#nvx-game .nvx-cup .mug{position:absolute;left:13px;top:20px;width:30px;height:30px;border-radius:4px 4px 10px 10px;background:#fff;box-shadow:inset 0 0 0 2.5px #2a3048;overflow:hidden}
#nvx-game .nvx-cup .mug::after{content:"";position:absolute;inset:auto 0 0;height:var(--lvl,80%);background:linear-gradient(#a0673e,#6e4426);transition:height .4s ease}
#nvx-game .nvx-cup .handle{position:absolute;left:41px;top:25px;width:11px;height:14px;border:2.5px solid #2a3048;border-left:0;border-radius:0 8px 8px 0}
#nvx-game .nvx-cup .steam{position:absolute;top:4px;width:4px;height:14px;border-radius:4px;background:rgba(160,166,186,.55);animation:nvx-steam 1.8s ease-in-out infinite}
#nvx-game .nvx-cup .steam:nth-of-type(2){left:22px;animation-delay:.3s}
#nvx-game .nvx-cup .steam:nth-of-type(3){left:30px;animation-delay:.9s}
#nvx-game .nvx-cup .steam:nth-of-type(4){left:38px;animation-delay:.6s}
@keyframes nvx-steam{0%{opacity:0;translate:0 6px;scale:1 .6}40%{opacity:1}100%{opacity:0;translate:3px -8px;scale:1 1.2}}
#nvx-game .nvx-cup.sip{animation:nvx-sip .5s ease-in-out}
@keyframes nvx-sip{40%{rotate:-18deg;translate:-4px -4px}}
#nvx-game .nvx-excuse{margin:10px 0 0;padding:12px;border-radius:18px;background:#f3f4f8;text-align:left}
#nvx-game .nvx-excuse p{margin:8px 2px 0;min-height:38px;font:600 13.5px/1.4 var(--body,system-ui);color:#2a3048}
#nvx-game .nvx-rca{margin:14px 0 0;padding:12px;border-radius:18px;background:linear-gradient(135deg,#1d2133,#33375a);color:#fff;text-align:center}
#nvx-game .nvx-rca h3{margin:0 0 8px;font:800 11px var(--body,system-ui);letter-spacing:.14em;text-transform:uppercase;color:#ffd166}
#nvx-game .nvx-reels{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#nvx-game .nvx-reel{position:relative;height:34px;overflow:hidden;border-radius:10px;background:#fff;box-shadow:inset 0 3px 6px rgba(17,22,40,.25)}
#nvx-game .nvx-reel::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(17,22,40,.18),transparent 30%,transparent 70%,rgba(17,22,40,.18));pointer-events:none}
#nvx-game .nvx-strip{display:block;font-style:normal;transition:transform 1s cubic-bezier(.15,.85,.25,1.08)}
#nvx-game .nvx-strip span{display:flex;align-items:center;justify-content:center;height:34px;padding:0 4px;font:800 12px/1.05 var(--display,system-ui);color:#111628;white-space:nowrap;overflow:hidden}
#nvx-game .nvx-rca p{margin:10px 0 8px;min-height:20px;font:700 13px/1.35 var(--body,system-ui);color:#fff}
#nvx-game .nvx-rca .nvx-btn.ghost{background:rgba(255,255,255,.14);color:#fff}
#nvx-game .nvx-sign{position:relative;margin:14px 0 0;border-radius:16px;background:repeating-linear-gradient(#fffef8 0 27px,#e9edf5 27px 28px);box-shadow:inset 0 0 0 1.5px rgba(17,22,40,.1);overflow:hidden}
#nvx-game .nvx-sign canvas{display:block;width:100%;height:88px;touch-action:none;cursor:crosshair}
#nvx-game .nvx-sign .hint{position:absolute;left:12px;right:96px;bottom:9px;font:700 12px var(--body,system-ui);color:#8a91ad;pointer-events:none;text-align:left;transition:color .3s}
#nvx-game .nvx-sign .x{position:absolute;left:10px;top:32px;font:900 18px var(--display,system-ui);color:#c7cbe0;pointer-events:none}
#nvx-game .nvx-sign.done .hint{color:#1f9a5a}
#nvx-game .nvx-sign .nvx-btn{position:absolute;right:8px;bottom:8px;height:32px;padding:0 12px;font-size:12px}
#nvx-game .nvx-stamp.wait{opacity:0;animation:none;pointer-events:none}
#nvx-game .nvx-stamp.slam{animation:nvx-stamp .5s cubic-bezier(.2,1.6,.4,1) forwards;cursor:pointer}
#nvx-game .nvx-stats span.best{background:linear-gradient(135deg,#fff3c4,#ffe0ea);color:#b5651d;animation:nvx-wiggle .8s ease-in-out 1.3s 2}
.nvx-dc{position:absolute;left:0;top:0;z-index:5;pointer-events:none;font-style:normal;line-height:1;animation:nvx-dc var(--d,1s) cubic-bezier(.2,.7,.3,1) forwards}
@keyframes nvx-dc{0%{translate:0 0;scale:.4;opacity:1}35%{translate:calc(var(--dx) * .6) var(--dy);scale:1;opacity:1}100%{translate:var(--dx) calc(var(--dy) + 140px);rotate:var(--r);opacity:0}}
.nvx-invite.bye .nvx-inv-art{animation:nvx-sad .8s ease-in-out forwards}
@keyframes nvx-sad{30%{rotate:-8deg}60%{rotate:6deg;scale:.94}100%{rotate:0deg;scale:.9;filter:grayscale(.6)}}
@media (hover:hover){ .nvx-invite:hover .nvx-inv-art{animation:nvx-wiggle .6s ease-in-out} }
@media (max-width:600px){ #nvx-game .nvx-hero{margin:-8px 0 0} #nvx-game .nvx-hero canvas{width:80px;height:100px} #nvx-game .nvx-strip span{font-size:11px} #nvx-game .nvx-opt{font-size:14px;min-height:48px} }

.nvx-invite{position:fixed;z-index:80;left:12px;right:12px;bottom:calc(var(--bar-h,68px) + var(--sab,0px) + 12px);display:grid;grid-template-columns:92px 1fr;gap:12px 14px;align-items:center;padding:14px;border-radius:26px;background:color-mix(in srgb,var(--surface,#fff) 90%,transparent);backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);border:1px solid var(--line,rgba(17,22,40,.08));box-shadow:0 22px 60px rgba(17,22,40,.25);color:var(--ink,#111628);font-family:var(--body,system-ui);overflow:hidden;opacity:0;transform:translateY(calc(100% + 40px)) scale(.94)}
.nvx-invite.in{animation:nvx-inv-in .8s cubic-bezier(.34,1.56,.64,1) forwards}
.nvx-invite.out{animation:nvx-inv-out .38s ease-in forwards}
@keyframes nvx-inv-in{0%{opacity:0;transform:translateY(calc(100% + 40px)) scale(.94)}60%{opacity:1}100%{opacity:1;transform:none}}
@keyframes nvx-inv-out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(30px) scale(.96)}}
.nvx-invite::before{content:"";position:absolute;inset:-1px;border-radius:inherit;padding:1.5px;background:conic-gradient(from var(--nvx-a,0deg),transparent 0 55%,#e8557a 70%,#d59a17 82%,transparent 95%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:nvx-spin 3.2s linear infinite;pointer-events:none}
@property --nvx-a{syntax:"<angle>";inherits:false;initial-value:0deg}
@keyframes nvx-spin{to{--nvx-a:360deg}}
.nvx-inv-art{position:relative;width:92px;height:92px;border-radius:22px;overflow:visible;grid-row:span 2}
.nvx-inv-art canvas{width:92px;height:92px;border-radius:22px;display:block;box-shadow:inset 0 0 0 1px rgba(17,22,40,.06)}
.nvx-inv-art .orb{position:absolute;left:50%;top:50%;font-size:18px;line-height:1;margin:-9px 0 0 -9px;animation:nvx-orbit 6s linear infinite;animation-delay:calc(var(--i) * -1.5s);filter:drop-shadow(0 2px 3px rgba(17,22,40,.2))}
@keyframes nvx-orbit{from{transform:rotate(0deg) translateX(54px) rotate(0deg) scale(.9)}50%{transform:rotate(180deg) translateX(54px) rotate(-180deg) scale(1.1)}to{transform:rotate(360deg) translateX(54px) rotate(-360deg) scale(.9)}}
.nvx-inv-copy p{margin:0}
.nvx-inv-copy .nvx-eyebrow{font:800 10.5px var(--body,system-ui);letter-spacing:.14em;text-transform:uppercase;color:#e8557a;margin-bottom:3px}
.nvx-inv-copy h3{margin:0 0 4px;font:800 19px/1.1 var(--display,system-ui);letter-spacing:-.01em}
.nvx-inv-copy .t{font-size:13px;line-height:1.4;color:var(--muted,#6b7392)}
.nvx-inv-actions{grid-column:2;display:flex;gap:8px;justify-content:flex-end}
.nvx-inv-actions .nvx-btn{height:40px;padding:0 16px;font-size:14px}
.nvx-inv-x{position:absolute;top:8px;right:8px;width:30px;height:30px;border-radius:50%;border:0;background:transparent;color:var(--muted,#6b7392);cursor:pointer;display:grid;place-items:center}
.nvx-inv-x svg{width:14px;height:14px}
.nvx-inv-time{position:absolute;left:0;bottom:0;height:3px;width:100%;background:linear-gradient(90deg,#e8557a,#d59a17);transform-origin:left;animation:nvx-time var(--life,30s) linear forwards;opacity:.7}
@keyframes nvx-time{to{transform:scaleX(0)}}
@media (min-width:900px){ .nvx-invite{left:auto;right:24px;width:430px;bottom:calc(var(--bar-h,68px) + 36px)} }
@media (prefers-reduced-motion: reduce){ .nvx-invite.in{animation-duration:.01s} .nvx-inv-art .orb,.nvx-invite::before,#nvx-game h2{animation:none} }
/* standalone host (Japan app): the page has no full-screen dialog reset and no Outfit/Manrope */
dialog#nvx-game.nvx-solo{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;outline:none;--body:var(--font-ui,Inter,system-ui,sans-serif);--display:var(--font-ui,Inter,system-ui,sans-serif);--ease:cubic-bezier(.2,.8,.2,1)}
dialog#nvx-game.nvx-solo .nvx-level small,dialog#nvx-game.nvx-solo .nvx-lvlname{letter-spacing:.06em}
`;
  const style = document.createElement("style");
  style.id = "nvx-style";
  style.textContent = css;
  document.head.appendChild(style);

  /* ---------- drawing helpers ---------- */
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function heart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * .35);
    c.bezierCurveTo(x - s * .9, y - s * .35, x - s * .45, y - s * 1.05, x, y - s * .5);
    c.bezierCurveTo(x + s * .45, y - s * 1.05, x + s * .9, y - s * .35, x, y + s * .35); c.closePath();
  }
  function limb(c, x, y, a1, l1, a2, l2, w1, w2, col1, col2) {
    const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1;
    const ex = kx + Math.sin(a2) * l2, ey = ky + Math.cos(a2) * l2;
    c.lineCap = "round";
    c.strokeStyle = col2; c.lineWidth = w2; c.beginPath(); c.moveTo(kx, ky); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = col1; c.lineWidth = w1; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.stroke();
    return [ex, ey, a2];
  }
  function text(c, s, x, y, size, col, weight = 800, align = "center") {
    c.font = `${weight} ${size}px ${FF}, system-ui, sans-serif`; c.textAlign = align; c.textBaseline = "middle";
    c.fillStyle = col; c.fillText(s, x, y);
  }

  /* ---------- the figurine, in 2D: origin at the feet, facing right, ~118 units tall ----------
     mode: run | idle | air | hurt | fall | hug | wave */
  function drawHer(c, ph, mode, t, o) {
    const ride = mode === "ride", run = mode === "run", air = mode === "air", sw = run ? Math.sin(ph) : 0;
    const bob = run ? -Math.abs(Math.cos(ph)) * 3.2 : mode === "idle" || mode === "hug" ? Math.sin(t * 2.4) * .8 : 0;
    c.save(); c.translate(0, bob);
    if (mode === "fall") { c.translate(-6, 0); c.rotate(-.42); }
    if (mode === "hurt") c.rotate(-.16);
    // long straight hair down her back, streaming behind while she runs
    const flow = (o && o.flow != null ? o.flow : run ? 7 : air ? 10 : mode === "fall" ? 2 : 1.5) + (run ? Math.sin(ph * 2) * 2.5 : 0);
    const lift = o && o.lift != null ? o.lift : air ? -10 : run ? -2 : 0;
    c.fillStyle = P.hair; c.beginPath(); c.moveTo(-2, -117);
    c.bezierCurveTo(-24, -114, -27, -96, -24 - flow * .4, -80);
    c.bezierCurveTo(-23 - flow * .8, -70 + lift * .4, -22 - flow * 1.3, -60 + lift, -20 - flow * 1.6, -50 + lift);
    c.lineTo(-11 - flow * .8, -52 + lift * .6); c.bezierCurveTo(-8, -64, -6, -74, -4, -80); c.closePath(); c.fill();
    // back arm + back leg
    let aB = ride ? 1.2 : run ? .95 * sw : air ? 2.3 : mode === "fall" ? 2.6 : mode === "hug" ? 1.45 : mode === "wave" ? .2 : .12;
    limb(c, -1, -71, aB, 11, aB + (ride ? .35 : run ? 1.1 : air ? .3 : mode === "hug" ? .25 : .1), 11, 6.4, 5, P.dressB, P.skinB);
    const legs = (side) => {
      const phase = ph + (side ? 0 : Math.PI), s = Math.sin(phase);
      let a1, a2;
      if (run) { a1 = .78 * s; a2 = a1 - (.18 + .95 * Math.max(0, Math.cos(phase))); }
      else if (air) { a1 = side ? .95 : -.35; a2 = side ? -.15 : -1.35; }
      else if (ride) { a1 = side ? 1.3 : 1.2; a2 = side ? .18 : .1; }
      else if (mode === "fall") { a1 = side ? 1.3 : 1.1; a2 = side ? 1.2 : .9; }
      else { a1 = side ? .06 : -.06; a2 = a1; }
      const [fx, fy, fa] = limb(c, side ? 2 : -2, -34, a1, 17, a2, 17, 7.4, 6.6, side ? P.skin : P.skinB, side ? P.skin : P.skinB);
      c.save(); c.translate(fx, fy); c.rotate(-fa * .6); c.fillStyle = P.shoe; c.beginPath(); c.ellipse(3.2, 0, 6.2, 3.4, 0, 0, Math.PI * 2); c.fill(); c.restore();
    };
    legs(false); legs(true);
    // skirt
    const fl = run ? -2 - sw * 2.2 : air || ride ? -3 : 0, wide = air ? 3 : run || ride ? 1.5 : 0;
    c.fillStyle = P.dress; c.beginPath(); c.moveTo(-11.5, -58); c.lineTo(11.5, -58);
    c.quadraticCurveTo(16 + wide, -46, 19 + wide + fl, -31); c.quadraticCurveTo(0 + fl, -27.5, -19 - wide + fl, -31);
    c.quadraticCurveTo(-16 - wide, -46, -11.5, -58); c.fill();
    c.strokeStyle = P.dressB; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-19 - wide + fl, -31); c.quadraticCurveTo(fl, -27.5, 19 + wide + fl, -31); c.stroke();
    c.beginPath(); c.moveTo(-4, -56); c.lineTo(-7 + fl * .6, -33); c.moveTo(5, -56); c.lineTo(8 + fl * .6, -33); c.strokeStyle = "rgba(160,110,112,.35)"; c.stroke();
    // torso, belt, collar, neck
    c.fillStyle = P.dress; rr(c, -11, -77, 22, 21, 8); c.fill();
    c.fillStyle = P.belt; rr(c, -11.6, -59.5, 23.2, 3.2, 1.4); c.fill();
    c.fillStyle = P.skin; c.fillRect(-3, -80, 7, 5);
    c.fillStyle = P.collar; c.beginPath(); c.ellipse(1, -76, 7.5, 2.6, 0, 0, Math.PI * 2); c.fill();
    // QA badge on a lanyard — of course
    c.strokeStyle = P.lanyard; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-3.5, -75); c.lineTo(3, -66); c.lineTo(7, -75); c.stroke();
    c.save(); c.translate(3, -62); c.rotate(run ? sw * .25 : 0); c.fillStyle = "#fff"; rr(c, -3.6, -4, 7.2, 9, 1.5); c.fill();
    c.fillStyle = "#e8557a"; c.fillRect(-3.6, -4, 7.2, 2.4); text(c, "QA", 0, 1.6, 3.4, "#111628", 900); c.restore();
    // head
    c.fillStyle = P.skin; c.beginPath(); c.arc(3, -96, 21, 0, Math.PI * 2); c.fill();
    // face (three-quarter view to the right)
    const blink = (t % 3.4) < .12 && mode !== "fall";
    [[8, 0], [18, 1]].forEach(([ex], i) => {
      if (blink) { c.strokeStyle = P.eye; c.lineWidth = 1.3; c.beginPath(); c.moveTo(ex - 2.6, -94); c.lineTo(ex + 2.6, -94); c.stroke(); return; }
      if (mode === "fall" || mode === "hurt") { c.strokeStyle = P.eye; c.lineWidth = 1.4; c.beginPath(); c.moveTo(ex - 2.4, -96.5); c.lineTo(ex + 2.4, -92); c.moveTo(ex + 2.4, -96.5); c.lineTo(ex - 2.4, -92); c.stroke(); return; }
      c.fillStyle = P.eye; c.beginPath(); c.ellipse(ex, -94.5, 2.7 - i * .2, 3.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(ex - .9, -95.8, 1, 0, Math.PI * 2); c.fill();
      c.strokeStyle = P.hair; c.lineWidth = 1; c.beginPath(); c.moveTo(ex + 2, -97.5); c.lineTo(ex + 3.6, -99.2); c.stroke();
    });
    c.strokeStyle = P.hair; c.lineWidth = 1.2; c.beginPath(); c.moveTo(5, -101.5); c.quadraticCurveTo(8, -103.5, 11, -102); c.moveTo(15.5, -102); c.quadraticCurveTo(18.5, -103.5, 21, -101.5); c.stroke();
    c.fillStyle = P.blush; c.beginPath(); c.ellipse(6, -88.5, 3.4, 1.9, 0, 0, Math.PI * 2); c.ellipse(20.5, -88.5, 2.6, 1.8, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = P.lip; c.lineWidth = 1.5; c.beginPath();
    if (mode === "fall" || mode === "hurt") { c.fillStyle = P.lip; c.ellipse(14, -84.5, 1.8, 2.2, 0, 0, Math.PI * 2); c.fill(); }
    else if (air || ride || mode === "hug" || mode === "wave") { c.fillStyle = P.lip; c.arc(14, -86, 3, 0, Math.PI); c.fill(); }
    else { c.arc(14, -87.5, 3, .2 * Math.PI, .8 * Math.PI); c.stroke(); }
    // hair cap + side-parted fringe
    c.fillStyle = P.hair; c.beginPath(); c.moveTo(-17, -80);
    c.bezierCurveTo(-26, -100, -14, -120, 4, -119.5); c.bezierCurveTo(18, -119, 27, -109, 24.5, -97);
    c.bezierCurveTo(21, -104, 13, -107.5, 4, -104.5); c.bezierCurveTo(-2, -102, -6, -96, -8, -88);
    c.bezierCurveTo(-10, -84, -13, -80, -17, -80); c.fill();
    c.fillStyle = "rgba(255,255,255,.14)"; c.beginPath(); c.ellipse(-4, -112, 9, 3, -.35, 0, Math.PI * 2); c.fill();
    // ear + gold earring
    c.fillStyle = P.skin; c.beginPath(); c.ellipse(-7.5, -91, 2.6, 3.8, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = P.gold; c.beginPath(); c.arc(-7.5, -85.6, 1.7, 0, Math.PI * 2); c.fill();
    // front arm
    let aF = ride ? 1.05 : run ? -.95 * sw : air ? 2.65 : mode === "fall" ? 2.9 : mode === "hug" ? 1.6 : mode === "wave" ? 2.7 + Math.sin(t * 9) * .3 : -.12;
    const [hx, hy] = limb(c, 3, -71, aF, 11, aF + (ride ? .35 : run ? 1.15 : air ? .25 : mode === "hug" ? .2 : .1), 11, 6.6, 5.2, P.dress, P.skin);
    c.fillStyle = P.skin; c.beginPath(); c.arc(hx, hy, 3.1, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  /* Mykola, waiting in München: same proportions, facing left */
  function drawHim(c, t, mode) {
    c.save(); c.scale(-1.07, 1.07); const b = Math.sin(t * 2.2) * .8; c.translate(0, b);
    [-1, 1].forEach(s => {
      const [fx, fy] = limb(c, s * 3, -36, s * .05, 18, s * .05, 18, 8.4, 8, P.manLegs, P.manLegs);
      c.fillStyle = "#262a3a"; c.beginPath(); c.ellipse(fx + 3, fy, 6.6, 3.4, 0, 0, Math.PI * 2); c.fill();
    });
    const wave = mode === "wave" ? Math.sin(t * 8) * .35 : 0, open = mode === "hug" ? 1.55 : 2.5 + wave;
    limb(c, -2, -74, mode === "hug" ? 1.4 : .5, 12, mode === "hug" ? 1.6 : .9, 12, 7.4, 6, P.manTopB, P.skinB);
    c.fillStyle = P.manTop; rr(c, -13, -80, 26, 46, 10); c.fill();
    c.fillStyle = P.manLegs; c.fillRect(-13, -40, 26, 5);
    c.strokeStyle = "#3b4360"; c.lineWidth = 2; c.beginPath(); c.moveTo(-1, -78); c.lineTo(4, -62); c.moveTo(7, -78); c.lineTo(4, -62); c.stroke();
    c.fillStyle = P.skin; c.fillRect(-3, -84, 8, 6);
    c.beginPath(); c.arc(3, -100, 22, 0, Math.PI * 2); c.fill();
    [[8], [18.5]].forEach(([ex]) => { c.fillStyle = P.eyeM; c.beginPath(); c.ellipse(ex, -99, 2.4, 3, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(ex - .8, -100, .9, 0, Math.PI * 2); c.fill(); });
    c.strokeStyle = "#6a4c30"; c.lineWidth = 1.8; c.beginPath(); c.moveTo(5, -105.5); c.lineTo(11, -105.5); c.moveTo(15.5, -105.5); c.lineTo(21, -105.5); c.stroke();
    c.strokeStyle = "#9a6358"; c.lineWidth = 1.6; c.beginPath(); c.arc(14, -92, 3.2, .15 * Math.PI, .85 * Math.PI); c.stroke();
    c.fillStyle = "rgba(238,164,164,.55)"; c.beginPath(); c.ellipse(6, -93, 3, 1.6, 0, 0, Math.PI * 2); c.ellipse(20.5, -93, 2.4, 1.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = P.hairM; c.beginPath(); c.moveTo(-18, -94); c.bezierCurveTo(-24, -116, -6, -127, 8, -124);
    c.bezierCurveTo(22, -122, 28, -112, 25, -103); c.bezierCurveTo(18, -110, 6, -112, -4, -108); c.bezierCurveTo(-8, -104, -11, -98, -12, -92); c.closePath(); c.fill();
    c.fillStyle = P.skin; c.beginPath(); c.ellipse(-8, -96, 2.8, 4, 0, 0, Math.PI * 2); c.fill();
    const [hx, hy] = limb(c, 4, -74, open, 12, open + (mode === "hug" ? .1 : .4), 12, 7.6, 6, P.manTop, P.skin);
    c.fillStyle = P.skin; c.beginPath(); c.arc(hx, hy, 3.3, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  /* ---------- obstacles: origin at the left of the ground footprint ---------- */
  const OBST = {
    esc: { w: 52, h: 60, min: 0, wt: 3.2, label: "Escalation!", vars: ["P1!", "URGENT", "CAPA", "AUDIT", "RE: RE:", "DEVIATION"],
      hit: ["Escalated to your manager's manager. Of course.", "“Can we hop on a quick call?” — 2 hours ago", "Reply-all storm. 47 people now CC'd.", "Root cause: Friday 16:55."],
      ok: ["Escalation dodged", "Deferred to next quarter", "Marked as read"] },
    paper: { w: 58, h: 94, min: .04, wt: 2.1, label: "Parents' legal paperwork", vars: ["Vollmacht", "Notar", "Form 27B", "Apostille", "Grundbuch"],
      hit: ["Please bring the original. And a copy. And a copy of the copy.", "The notary is open Tuesdays, 9:00–9:15.", "Wrong form. You need form 27B/6.", "Stamp missing. Start again."],
      ok: ["Paperwork filed", "Signed in triplicate", "Stamp acquired"] },
    friends: { w: 118, h: 64, min: .08, wt: 2, label: "Friends coming for the weekend", vars: [""],
      hit: ["Surprise! We're staying till Monday 🎉", "Who's cooking? …you are.", "They brought three more friends."],
      ok: ["Guests settled on the sofa", "Weekend survived"] },
    truck: { w: 184, h: 90, min: .16, wt: 1.35, label: "Truck waiting for QA sign-off", vars: ["4711", "0815", "1312", "2207"],
      hit: ["The driver has been waiting since 6:00.", "No signature — no release!", "Batch on hold. Driver honks politely."],
      ok: ["Batch released ✍️", "Truck signed off", "QA approved — off you go"] },
    vacation: { w: 96, h: 66, min: 0, label: "Colleague on vacation", vars: ["OOO till 2027", "Back in Q3", "OOO · no signal"],
      hit: ["Their inbox was forwarded to you. 1,204 unread.", "Handover note: “everything is in the folder.” There is no folder.", "Auto-reply: “For urgent matters please contact… you.”"],
      ok: ["Handover survived", "Out-of-office dodged", "Not your inbox (today)"] },
    meeting: { w: 62, h: 86, min: 0, label: "All-day “quick sync”", vars: ["Quick sync", "Alignment", "Pre-meeting", "Sync on sync"],
      hit: ["This meeting could have been an email.", "“Can everyone see my screen?” Nobody can.", "You've been on mute for 40 minutes."],
      ok: ["Declined politely", "Left early", "Sent regrets"] },
    sap: { w: 62, h: 74, min: 0, label: "System loading…", vars: ["99%", "Please wait…", "Session expired"],
      hit: ["Session expired. Please log in again. Again.", "Transaction is locked by user… you.", "Loading… 99%… 99%… 99%…"],
      ok: ["Transaction posted", "Logged in on the first try", "Saved before the crash"] },
    training: { w: 60, h: 78, min: 0, label: "Overdue trainings", vars: ["47", "112", "9001"],
      hit: ["Mandatory training on how to complete mandatory trainings.", "Read & Understand: 214 pages. Quiz: 1 question.", "Certificate expired yesterday."],
      ok: ["Training completed (skimmed)", "Certified!", "Read & understood (mostly)"] },
    cow: { w: 84, h: 56, min: 0, label: "Cow on the road", vars: [""],
      hit: ["The cow had right of way. The cow always has right of way.", "Muuuh. (Translation: this is my road.)", "Cow 1 – Moped 0."],
      ok: ["Moo-ved on", "Udderly avoided", "Cow politely ignored"] },
    rock: { w: 62, h: 46, min: 0, label: "Landslide (again)", vars: [""],
      hit: ["Road closed due to landslide. Detour: also closed.", "Volcanic rock. Very authentic. Very hard.", "Rental insurance does not cover rocks."],
      ok: ["Rock hopped", "Boulder dodged", "Lava-ly jump"] },
    /* ---- Japan set ---- */
    suitcase: { w: 66, h: 74, min: 0, label: "Overweight suitcase", vars: ["23.4 kg", "HND", "FRAGILE", "OMIYAGE"],
      hit: ["Overweight by 0.4 kg. Repack on the floor. In public.", "It's full of KitKats. 31 flavours.", "A wheel broke. It now only turns left."],
      ok: ["Bag tagged", "Under 23 kg (barely)", "Omiyage secured"] },
    vending: { w: 52, h: 96, min: 0, label: "Vending machine · 500 drinks", vars: ["HOT", "COLD", "¥130"],
      hit: ["Bought a hot corn soup. It's 27 °C.", "It said “arigatō”. You said “sorry” back. Twice.", "47 × ¥1 coins. Accepted: none."],
      ok: ["Resisted the vending machine", "Only bought one (1) drink", "Exact change!"] },
    crowd: { w: 128, h: 66, min: 0, label: "The scramble crossing", vars: [""],
      hit: ["Swept three blocks in the wrong direction.", "You're now in 400 tourist selfies.", "Green light. 3,000 people. One of them is you."],
      ok: ["Crossed diagonally like a local", "Scramble survived", "Clean line through the crowd"] },
    trolley: { w: 76, h: 70, min: 0, label: "Wagon service · ekiben!", vars: ["EKIBEN", "ICE ✦", "BEER"],
      hit: ["Bought three ekiben and an ice cream as hard as a brick.", "The trolley lady bowed. You bowed. Fuji passed.", "The ice cream needs 20 minutes to thaw. Fuji needs 4."],
      ok: ["Ekiben acquired", "Polite bow, perfect timing", "Trolley dodged"] },
    conductor: { w: 46, h: 86, min: 0, label: "Conductor bowing at the door", vars: [""],
      hit: ["He bowed. You bowed. He bowed deeper. You lost.", "Ticket check: wrong car. Car 7 is that way.", "Precisely 0 seconds late. Unacceptable."],
      ok: ["Bowed back 🙇", "Ticket valid", "On time to the second"] },
    crab: { w: 98, h: 58, min: 0, label: "A crab escaped from its sign", vars: [""],
      hit: ["Pinched! The crab wanted a selfie.", "Crab 1 – QA 0.", "It walks sideways. Now so do you."],
      ok: ["Crab sidestepped", "Snip snap — missed", "Crab politely ignored"] },
    deer: { w: 84, h: 72, min: 0, label: "Nara deer (bows… then eats papers)", vars: ["", "", "paper"],
      hit: ["The deer ate your boarding pass.", "It bowed. You bowed. It ate the Vollmacht.", "No cracker? Then it takes your map."],
      ok: ["Deer bowed back 🙇‍♀️", "Papers saved from the deer", "Deer distracted by a cracker"] },
    tour: { w: 132, h: 94, min: .04, label: "Tour group · follow the flag", vars: ["TOUR 42", "GROUP B", "TOUR 7"],
      hit: ["You've joined Tour 42. Next stop: a souvenir shop.", "Headcount: 31. You're number 31.", "The flag said “follow me”. You did."],
      ok: ["Overtook the tour group", "Left the group politely", "Flag dodged"] },
    fox: { w: 50, h: 82, min: 0, label: "Fox guardian (wants paperwork)", vars: [""],
      hit: ["The fox asked for form 27B/6. In triplicate.", "Offering required: one inari sushi. You have a granola bar.", "Gate 4,712 of 10,000. The fox is counting."],
      ok: ["Fox approved", "Offering accepted", "Passed the fox"] },
    kids: { w: 104, h: 64, min: 0, label: "Children's Day parade", vars: [""],
      hit: ["A tiny samurai challenged you to a duel. You lost.", "Mini carp streamer to the face.", "They're faster than you. They're six."],
      ok: ["Parade passed", "Bowed to the tiny samurai", "High-fived a carp"] },
    umbrella: { w: 96, h: 86, min: 0, label: "Umbrella traffic", vars: [""],
      hit: ["Umbrella spoke to the eye. Classic.", "Your ¥500 umbrella flipped inside out.", "Shared someone's umbrella. You're dating now."],
      ok: ["Ducked under the umbrellas", "Kept dry (ish)", "Umbrella etiquette: perfect"] }
  };
  function drawObstacle(c, o, t) {
    const w = o.w;
    if (o.type === "esc") {
      for (let i = 0; i < 3; i++) { c.fillStyle = i % 2 ? "#eef1f8" : "#fff"; rr(c, 3 + (i % 2 ? 3 : 0), -12 - i * 7, w - 9, 12, 2); c.fill(); c.strokeStyle = "rgba(17,22,40,.12)"; c.lineWidth = 1; c.stroke(); }
      c.fillStyle = "#fff"; rr(c, 1, -46, w - 2, 32, 4); c.fill(); c.strokeStyle = "rgba(17,22,40,.15)"; c.stroke();
      c.fillStyle = "#e23b4e"; rr(c, 1, -46, w - 2, 10, 4); c.fill(); c.fillRect(1, -40, w - 2, 4);
      text(c, o.v, w / 2, -27, o.v.length > 6 ? 7.2 : 9, "#e23b4e", 900);
      c.fillStyle = "rgba(17,22,40,.18)"; c.fillRect(8, -20, w - 16, 1.6);
      const on = Math.floor(t * 5 + o.seed * 9) % 2 === 0;
      if (on) { const g = c.createRadialGradient(w / 2, -52, 2, w / 2, -52, 34); g.addColorStop(0, "rgba(255,70,90,.55)"); g.addColorStop(1, "rgba(255,70,90,0)"); c.fillStyle = g; c.fillRect(w / 2 - 34, -86, 68, 68); }
      c.fillStyle = "#2a2f45"; rr(c, w / 2 - 11, -51, 22, 6, 2); c.fill();
      c.fillStyle = on ? "#ff4b5c" : "#b8283a"; c.beginPath(); c.arc(w / 2, -51, 9.5, Math.PI, 0); c.fill();
      c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.ellipse(w / 2 - 3, -56, 2.4, 3.4, -.4, 0, Math.PI * 2); c.fill();
    } else if (o.type === "paper") {
      const cols = ["#f2c14e", "#7fb3e6", "#f19a8f", "#b9d98a", "#fbfbfd", "#c9b4f0", "#f2c14e", "#7fb3e6", "#fbfbfd"];
      cols.forEach((col, i) => { const jx = (hash(i + o.seed * 10) - .5) * 7; c.fillStyle = col; rr(c, 3 + jx, -10 - i * 9, w - 6, 9.5, 2); c.fill(); c.strokeStyle = "rgba(17,22,40,.14)"; c.lineWidth = 1; c.stroke(); });
      c.save(); c.translate(w / 2 + 2, -46); c.rotate(-.08); c.fillStyle = "#fffbe0"; rr(c, -22, -8, 44, 16, 2); c.fill(); text(c, o.v, 0, 0, o.v.length > 8 ? 6.6 : 7.6, "#3b2a22", 800); c.restore();
      c.fillStyle = "#c7283b"; c.beginPath(); c.arc(w / 2, -88, 7, 0, Math.PI * 2); c.fill(); text(c, "§", w / 2, -87.5, 9, "#fff", 900);
      const fly = (t * 1.3 + o.seed) % 1; c.save(); c.globalAlpha = 1 - fly; c.translate(w / 2 + 14 + fly * 20, -96 - fly * 24); c.rotate(fly * 3); c.fillStyle = "#fff"; c.fillRect(-5, -6, 10, 12); c.restore();
    } else if (o.type === "friends") {
      const tops = ["#3fb3a9", "#f2a25c", "#8a7be0"], hairs = ["#6b4a33", "#e4c27a", "#2b1f1d"];
      c.fillStyle = "#e8557a"; rr(c, 10, -64, w - 20, 13, 3); c.fill(); text(c, "WEEKEND! 🎉", w / 2, -57.5, 8.5, "#fff", 900);
      [0, 1, 2].forEach(i => {
        const x = 20 + i * 39, j = Math.sin(t * 6 + i * 2) * 1.5;
        c.fillStyle = ["#5a6dd8", "#e8557a", "#2f9b8f"][i]; rr(c, x + 9, -22, 15, 20, 3); c.fill(); c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(x + 14, -26, 5, 4);
        c.fillStyle = "#2f3650"; c.fillRect(x - 4, -14, 3.5, 14); c.fillRect(x + 1.5, -14, 3.5, 14);
        c.fillStyle = tops[i]; rr(c, x - 6, -32 + j, 13, 19, 5); c.fill();
        c.fillStyle = P.skin; c.beginPath(); c.arc(x + .5, -39 + j, 8, 0, Math.PI * 2); c.fill();
        c.fillStyle = hairs[i]; c.beginPath(); c.arc(x + .5, -41 + j, 8.4, Math.PI * 1.05, Math.PI * 1.95); c.fill();
        c.fillStyle = "#2b1f1d"; c.beginPath(); c.arc(x - 2, -39 + j, 1.1, 0, Math.PI * 2); c.arc(x + 3, -39 + j, 1.1, 0, Math.PI * 2); c.fill();
        c.strokeStyle = "#c9646f"; c.lineWidth = 1.1; c.beginPath(); c.arc(x + .5, -36.5 + j, 2.2, .1 * Math.PI, .9 * Math.PI); c.stroke();
        c.strokeStyle = P.skin; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(x - 5, -29 + j); c.lineTo(x - 10, -47 + Math.sin(t * 10 + i) * 4); c.stroke();
      });
    } else if (o.type === "truck") {
      c.fillStyle = "rgba(17,22,40,.12)"; c.beginPath(); c.ellipse(w / 2, 0, w / 2, 4, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fbfcff"; rr(c, 0, -90, 132, 72, 5); c.fill(); c.strokeStyle = "rgba(17,22,40,.18)"; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = "#3b62d8"; c.fillRect(0, -33, 132, 6);
      text(c, "BATCH #" + o.v, 66, -72, 12, "#111628", 900);
      text(c, "waiting for QA sign-off", 66, -58, 7.6, "#4b5270", 700);
      text(c, "since 06:00 ⏱", 66, -47, 7.2, "#e8557a", 800);
      c.fillStyle = "#3b62d8"; rr(c, 135, -70, 48, 54, 8); c.fill();
      c.fillStyle = "#cfe6ff"; rr(c, 158, -64, 20, 18, 4); c.fill();
      c.fillStyle = "#2a2f45"; c.fillRect(135, -20, 49, 6);
      c.fillStyle = "#ffd25a"; c.fillRect(180, -30, 4, 6);
      [22, 52, 160].forEach(x => { c.fillStyle = "#1d2133"; c.beginPath(); c.arc(x, -9, 9.5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#9aa1b8"; c.beginPath(); c.arc(x, -9, 3.6, 0, Math.PI * 2); c.fill(); });
      const pop = .5 + .5 * Math.sin(t * 3 + o.seed * 5);
      c.save(); c.translate(150, -84 - pop * 3); c.fillStyle = "#fff"; rr(c, -24, -11, 50, 20, 8); c.fill(); c.beginPath(); c.moveTo(-2, 8); c.lineTo(6, 8); c.lineTo(4, 15); c.fill();
      text(c, "Sign pls? ✍️", 1, -1, 7.6, "#111628", 800); c.restore();
      for (let i = 0; i < 3; i++) { const k = (t * .8 + i / 3) % 1; c.fillStyle = `rgba(160,166,186,${.5 * (1 - k)})`; c.beginPath(); c.arc(140 - k * 18, -72 - k * 26, 3 + k * 6, 0, Math.PI * 2); c.fill(); }
    } else if (o.type === "vacation") {
      c.fillStyle = "rgba(17,22,40,.12)"; c.beginPath(); c.ellipse(w / 2, 0, w / 2, 4, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#8a5a3c"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(16, 0); c.lineTo(16, -60); c.stroke();
      ["#ff6b6b", "#ffd166", "#ff6b6b", "#ffd166"].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.moveTo(16, -64); c.arc(16, -60, 34, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); c.closePath(); c.fill(); });
      c.fillStyle = "#3fb3a9"; c.save(); c.translate(52, -12); c.rotate(-.35); rr(c, -22, -6, 44, 7, 2); c.fill(); c.restore();
      c.strokeStyle = "#6b4a33"; c.lineWidth = 2; c.beginPath(); c.moveTo(34, 0); c.lineTo(44, -12); c.moveTo(70, 0); c.lineTo(62, -18); c.stroke();
      c.fillStyle = P.skin; c.beginPath(); c.arc(66, -34, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#2f3650"; rr(c, 59, -36, 14, 4, 2); c.fill();
      c.fillStyle = "#e8557a"; rr(c, 48, -27, 18, 12, 4); c.fill();
      c.strokeStyle = P.skin; c.lineWidth = 3.4; c.lineCap = "round"; c.beginPath(); c.moveTo(50, -18); c.lineTo(36, -12); c.stroke();
      c.fillStyle = "#ffd166"; c.beginPath(); c.arc(78, -40, 4, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#e8557a"; c.lineWidth = 1; c.beginPath(); c.moveTo(78, -44); c.lineTo(82, -52); c.stroke();
      c.fillStyle = "#fff"; rr(c, 30, -82 + Math.sin(t * 2) * 1.5, 64, 18, 4); c.fill(); c.strokeStyle = "rgba(17,22,40,.18)"; c.lineWidth = 1; c.stroke();
      text(c, "🏝️ " + o.v, 62, -73 + Math.sin(t * 2) * 1.5, 7, "#e8557a", 900);
      const z = (t * .7 + o.seed) % 1; c.globalAlpha = 1 - z; text(c, "z", 80 + z * 8, -50 - z * 14, 7 + z * 4, "#4b5270", 900); c.globalAlpha = 1;
    } else if (o.type === "meeting") {
      c.fillStyle = "#fff"; rr(c, 2, -84, w - 4, 82, 6); c.fill(); c.strokeStyle = "rgba(17,22,40,.16)"; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = "#3b62d8"; rr(c, 2, -84, w - 4, 18, 6); c.fill(); c.fillRect(2, -72, w - 4, 6);
      text(c, "MEETING", w / 2, -75, 8, "#fff", 900);
      c.fillStyle = "#c9cfe0"; [14, w / 2, w - 14].forEach(x => { c.beginPath(); c.arc(x, -86, 3, 0, Math.PI * 2); c.fill(); });
      for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? "#eef1f8" : "#dfe6fb"; c.fillRect(6, -62 + i * 9.6, w - 12, 9.6); }
      c.fillStyle = "#7c95ef"; rr(c, 8, -60, w - 16, 54, 4); c.fill();
      text(c, o.v, w / 2, -44, o.v.length > 10 ? 6.4 : 7.6, "#fff", 900); text(c, "09:00–17:00", w / 2, -32, 6.4, "#eef1ff", 700);
      text(c, "🔇 you're muted", w / 2, -16, 5.8, "#ffe08a", 800);
      const blink = Math.floor(t * 2 + o.seed * 4) % 2; c.fillStyle = blink ? "#e23b4e" : "#ff8fa0"; c.beginPath(); c.arc(w - 10, -10, 3, 0, Math.PI * 2); c.fill();
    } else if (o.type === "sap") {
      c.fillStyle = "#8d93a6"; c.fillRect(w / 2 - 4, -16, 8, 14); c.fillStyle = "#5b6178"; rr(c, w / 2 - 16, -4, 32, 4, 2); c.fill();
      c.fillStyle = "#2a2f45"; rr(c, 0, -74, w, 58, 5); c.fill();
      c.fillStyle = "#e9eef7"; rr(c, 4, -70, w - 8, 50, 3); c.fill();
      c.fillStyle = "#0a6ed1"; c.fillRect(4, -70, w - 8, 10); text(c, "SAP", 14, -65, 6.6, "#fff", 900, "left");
      c.save(); c.translate(w / 2, -46); c.rotate(t * 5); for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.fillStyle = `rgba(10,110,209,${(i + 1) / 8})`; c.beginPath(); c.arc(0, -8, 1.8, 0, Math.PI * 2); c.fill(); } c.restore();
      text(c, o.v, w / 2, -29, o.v.length > 8 ? 5.6 : 6.6, "#2a2f45", 800);
      c.fillStyle = "rgba(10,110,209,.2)"; c.fillRect(8, -25, w - 16, 3); c.fillStyle = "#0a6ed1"; c.fillRect(8, -25, (w - 16) * .99, 3);
    } else if (o.type === "training") {
      ["#7fb3e6", "#f2c14e", "#b9d98a", "#f19a8f"].forEach((col, i) => { c.fillStyle = col; rr(c, 4 + (i % 2) * 2, -10 - i * 9, w - 10, 9, 2); c.fill(); c.strokeStyle = "rgba(17,22,40,.12)"; c.lineWidth = 1; c.stroke(); });
      c.fillStyle = "#2a2f45"; c.save(); c.translate(6, -46); c.fillRect(0, 0, w - 12, 4); c.beginPath(); c.moveTo(4, 0); c.lineTo(10, -30); c.lineTo(w - 22, -30); c.lineTo(w - 16, 0); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.moveTo(8, -2); c.lineTo(12.6, -27); c.lineTo(w - 24.6, -27); c.lineTo(w - 20, -2); c.fill();
      text(c, "Read &", (w - 12) / 2, -20, 5.6, "#2a2f45", 900); text(c, "Understand", (w - 12) / 2, -13, 5.6, "#2a2f45", 900);
      c.fillStyle = "#e8557a"; c.fillRect(14, -7, (w - 40) * .17, 2.4); c.fillStyle = "rgba(17,22,40,.12)"; c.fillRect(14 + (w - 40) * .17, -7, (w - 40) * .83, 2.4);
      c.restore();
      const bob = Math.sin(t * 4 + o.seed * 7) * 1.6; c.fillStyle = "#e23b4e"; c.beginPath(); c.arc(w - 10, -76 + bob, 10, 0, Math.PI * 2); c.fill();
      text(c, o.v, w - 10, -76 + bob, o.v.length > 3 ? 5.6 : 7.4, "#fff", 900); text(c, "OVERDUE", w / 2 - 6, -64, 6.6, "#e23b4e", 900);
    } else if (o.type === "cow") {
      c.fillStyle = "rgba(17,22,40,.12)"; c.beginPath(); c.ellipse(w / 2, 0, w / 2, 4, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#2b2b2b"; [12, 22, 58, 68].forEach(x => c.fillRect(x, -18, 5, 18));
      c.fillStyle = "#fbfbf6"; rr(c, 6, -46, 68, 30, 12); c.fill();
      c.fillStyle = "#2b2b2b"; c.beginPath(); c.ellipse(26, -34, 10, 8, .4, 0, Math.PI * 2); c.ellipse(52, -28, 8, 6, 0, 0, Math.PI * 2); c.ellipse(60, -42, 6, 4, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#f1a7b0"; c.beginPath(); c.ellipse(40, -15, 7, 4, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#fbfbf6"; c.lineWidth = 2; c.beginPath(); c.moveTo(6, -40); c.quadraticCurveTo(-4, -30 + Math.sin(t * 6) * 4, 0, -20); c.stroke();
      c.save(); c.translate(-2, -42 + Math.sin(t * 3 + o.seed) * 1.5); c.rotate(-.15);
      c.fillStyle = "#fbfbf6"; rr(c, -12, -10, 22, 22, 8); c.fill(); c.fillStyle = "#f1a7b0"; rr(c, -14, 2, 16, 10, 4); c.fill();
      c.fillStyle = "#2b2b2b"; c.beginPath(); c.arc(-9, 7, 1.3, 0, Math.PI * 2); c.arc(-4, 7, 1.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(-6, -3, 3.4, 0, Math.PI * 2); c.fill(); c.fillStyle = "#2b2b2b"; c.beginPath(); c.arc(-7, -3, 1.8, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#c9b28a"; c.beginPath(); c.moveTo(-6, -10); c.lineTo(-10, -18); c.lineTo(-2, -11); c.fill(); c.beginPath(); c.moveTo(4, -10); c.lineTo(8, -18); c.lineTo(8, -9); c.fill();
      c.restore();
      c.fillStyle = "#c9a227"; c.beginPath(); c.arc(4, -26, 3.4, 0, Math.PI * 2); c.fill();
      const say = (t * .6 + o.seed * 3) % 2.4; if (say < 1.4) { c.fillStyle = "rgba(255,255,255,.96)"; rr(c, -30, -82, 46, 16, 8); c.fill(); text(c, "MUUUH!", -7, -74, 7.4, "#111628", 900); }
    } else if (o.type === "rock") {
      c.fillStyle = "rgba(17,22,40,.14)"; c.beginPath(); c.ellipse(w / 2, 0, w / 2, 4, 0, 0, Math.PI * 2); c.fill();
      [[18, -12, 18, 13, "#4a4a52"], [44, -14, 17, 15, "#3d3d45"], [30, -30, 16, 14, "#55555f"], [8, -6, 9, 7, "#5f5f69"], [56, -5, 9, 6, "#4a4a52"]].forEach(([x, y, rx, ry, col]) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, .2, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "rgba(255,255,255,.12)"; c.beginPath(); c.ellipse(26, -36, 7, 3, -.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#c7332f"; c.globalAlpha = .55 + .45 * Math.sin(t * 6 + o.seed * 3); c.beginPath(); c.arc(38, -18, 2, 0, Math.PI * 2); c.arc(22, -10, 1.6, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      c.save(); c.translate(w - 2, -2); c.fillStyle = "#8d93a6"; c.fillRect(-1.5, -40, 3, 40);
      c.fillStyle = "#ffcc00"; c.beginPath(); c.moveTo(0, -60); c.lineTo(12, -40); c.lineTo(-12, -40); c.closePath(); c.fill(); c.strokeStyle = "#c7332f"; c.lineWidth = 2; c.stroke(); text(c, "!", 0, -46, 10, "#111628", 900); c.restore();
      for (let i = 0; i < 3; i++) { const k = (t * 1.2 + i / 3 + o.seed) % 1; c.fillStyle = `rgba(120,110,100,${.4 * (1 - k)})`; c.beginPath(); c.arc(30 + (i - 1) * 14, -40 - k * 30, 3 + k * 5, 0, Math.PI * 2); c.fill(); }
    } else drawObstacleJP(c, o, t);
  }

  /* ---------- Japan obstacles (same conventions: origin at the left of the footprint, y up is negative) ---------- */
  function shadowE(c, w) { c.fillStyle = "rgba(17,22,40,.12)"; c.beginPath(); c.ellipse(w / 2, 0, w / 2, 4, 0, 0, Math.PI * 2); c.fill(); }
  function bubble(c, x, y, msg, size = 7.4, col = "#111628") {
    c.font = `900 ${size}px ${FF}, system-ui`; const w = c.measureText(msg).width + 12;
    c.fillStyle = "rgba(255,255,255,.96)"; rr(c, x - w / 2, y - 8, w, 16, 8); c.fill(); c.beginPath(); c.moveTo(x - 3, y + 7); c.lineTo(x + 4, y + 7); c.lineTo(x - 1, y + 13); c.fill();
    text(c, msg, x, y, size, col, 900);
  }
  /* a small passer-by, feet at y = 0, centred on x */
  function folk(c, x, j, top, hair, o = {}) {
    const skin = o.skin || P.skin, s = o.s || 1;
    c.save(); c.translate(x, 0); c.scale(s, s);
    c.fillStyle = o.legs || "#2f3650"; c.fillRect(-5, -14, 3.6, 14); c.fillRect(1.4, -14, 3.6, 14);
    c.fillStyle = top; rr(c, -7, -33 + j, 14, 20, 5); c.fill();
    c.fillStyle = skin; c.beginPath(); c.arc(0, -40 + j, 8, 0, Math.PI * 2); c.fill();
    c.fillStyle = hair; c.beginPath(); c.arc(0, -42 + j, 8.4, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    if (o.hat) { c.fillStyle = o.hat; c.beginPath(); c.ellipse(0, -46 + j, 12, 3, 0, 0, Math.PI * 2); c.fill(); rr(c, -6.5, -53 + j, 13, 7, 4); c.fill(); }
    c.fillStyle = "#2b1f1d"; c.beginPath(); c.arc(2.5, -40 + j, 1.1, 0, Math.PI * 2); c.arc(-2.5, -40 + j, 1.1, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawObstacleJP(c, o, t) {
    const w = o.w, sd = o.seed;
    if (o.type === "suitcase") {
      shadowE(c, w);
      c.fillStyle = "#1d2133"; [12, w - 12].forEach(x => { c.beginPath(); c.arc(x, -4, 4, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "#5b6178"; c.fillRect(w / 2 - 11, -76, 3, 14); c.fillRect(w / 2 + 8, -76, 3, 14); rr(c, w / 2 - 12, -79, 24, 4.5, 2); c.fill();
      // omiyage boxes poking out of the strained zip
      ["#e23b4e", "#ffd166", "#7cc4ff", "#8be38b"].forEach((col, i) => { c.save(); c.translate(12 + i * 13, -62); c.rotate((i - 1.5) * .22 + Math.sin(t * 3 + i + sd * 5) * .05); c.fillStyle = col; rr(c, -6, -9, 12, 12, 2); c.fill(); c.restore(); });
      const bulge = 1 + Math.sin(t * 5 + sd * 9) * .025;
      c.save(); c.translate(w / 2, -34); c.scale(bulge, 1); c.translate(-w / 2, 34);
      c.fillStyle = "#e8557a"; rr(c, 3, -64, w - 6, 58, 10); c.fill();
      c.fillStyle = "rgba(255,255,255,.18)"; for (let i = 0; i < 4; i++) c.fillRect(12 + i * 13, -60, 4, 50);
      c.strokeStyle = "#b9365c"; c.lineWidth = 1.4; c.setLineDash([3, 2]); c.beginPath(); c.moveTo(6, -38); c.lineTo(w - 6, -38); c.stroke(); c.setLineDash([]);
      c.restore();
      c.save(); c.translate(w - 10, -48); c.rotate(.18 + Math.sin(t * 4 + sd * 3) * .08); c.fillStyle = "#fffbe0"; rr(c, -2, 0, 26, 14, 2); c.fill(); c.strokeStyle = "#8d93a6"; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -2); c.lineTo(0, 4); c.stroke();
      text(c, o.v, 11, 7, o.v.length > 5 ? 5 : 6.4, o.v === "23.4 kg" ? "#d7263d" : "#2a2f45", 900); c.restore();
      if (o.v === "23.4 kg" && (t * .6 + sd * 2) % 2 < 1.2) bubble(c, w / 2, -94, "+0.4 kg!", 7, "#d7263d");
    } else if (o.type === "vending") {
      c.fillStyle = "rgba(17,22,40,.14)"; c.fillRect(2, -2, w - 4, 3);
      c.fillStyle = "#f4f6fa"; rr(c, 0, -96, w, 95, 4); c.fill(); c.strokeStyle = "rgba(17,22,40,.18)"; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = "#e23b4e"; rr(c, 0, -96, w, 12, 4); c.fill(); c.fillRect(0, -88, w, 4); text(c, "DRINKS", w / 2, -90, 6.4, "#fff", 900);
      c.fillStyle = "#dfe9f5"; rr(c, 4, -82, w - 8, 44, 3); c.fill();
      const cans = ["#e23b4e", "#2fb3a0", "#ffd166", "#4f8fe6", "#8a5a3c", "#f2a25c", "#8be38b", "#c9b4f0"];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) { const cx = 8 + q * ((w - 16) / 3.4), cy = -78 + r * 14; c.fillStyle = cans[(r * 4 + q + Math.floor(sd * 8)) % 8]; rr(c, cx, cy, 6, 10, 2); c.fill();
        c.fillStyle = r === 0 && q < 2 ? "#e23b4e" : "#3b62d8"; c.fillRect(cx, cy + 11, 6, 2); }
      c.fillStyle = "#c7ccd9"; c.fillRect(w - 14, -34, 8, 10); c.fillStyle = "#2a2f45"; c.fillRect(w - 11, -32, 2, 6);
      c.fillStyle = "#2a2f45"; rr(c, 6, -20, w - 12, 12, 3); c.fill();
      const drop = (t * .8 + sd) % 2.2; if (drop < 1) { c.fillStyle = "#2fb3a0"; rr(c, 14 + drop * 6, -18, 12, 6, 2); c.fill(); }
      text(c, o.v, w / 2, -31, 6.6, o.v === "HOT" ? "#e23b4e" : o.v === "COLD" ? "#3b62d8" : "#2a2f45", 900);
      if ((t * .5 + sd * 3) % 3 < 1.2) bubble(c, w / 2, -110, "ARIGATŌ!", 7.2);
    } else if (o.type === "crowd") {
      shadowE(c, w);
      const tops = ["#3fb3a9", "#f2a25c", "#8a7be0", "#e8557a", "#4a5370"], hairs = ["#2b1f1d", "#6b4a33", "#2b1f1d", "#e4c27a", "#1d2133"];
      for (let i = 0; i < 5; i++) {
        const x = 14 + i * 25, j = Math.sin(t * 7 + i * 1.7 + sd * 5) * 1.6;
        folk(c, x, j, tops[i], hairs[i], { s: .92 + (i % 2) * .08 });
        if (i % 2 === 0) { c.fillStyle = "#1d2133"; c.save(); c.translate(x + 6, -50 + j); c.rotate(-.2); rr(c, -3, -6, 6, 10, 1.5); c.fill(); c.fillStyle = "rgba(160,220,255,.9)"; c.fillRect(-2, -5, 4, 7); c.restore();
          c.strokeStyle = P.skin; c.lineWidth = 2.6; c.lineCap = "round"; c.beginPath(); c.moveTo(x + 4, -30 + j); c.lineTo(x + 6, -46 + j); c.stroke(); }
      }
      const flash = (t * 3 + sd * 4) % 1 < .12; if (flash) { c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath(); c.arc(70, -58, 9, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "#1d2133"; rr(c, w - 4, -64, 10, 22, 2); c.fill(); c.fillStyle = "#8d93a6"; c.fillRect(w, -42, 2, 42);
      const go = Math.floor(t * .7 + sd * 3) % 2; c.fillStyle = go ? "#45d07a" : "#5a2b2b"; c.beginPath(); c.arc(w + 1, -58, 3.4, 0, Math.PI * 2); c.fill(); c.fillStyle = go ? "#5a2b2b" : "#ff5a5a"; c.beginPath(); c.arc(w + 1, -48, 3.4, 0, Math.PI * 2); c.fill();
    } else if (o.type === "trolley") {
      shadowE(c, w);
      c.fillStyle = "#1d2133"; [10, 44].forEach(x => { c.beginPath(); c.arc(x, -4, 4, 0, Math.PI * 2); c.fill(); });
      c.strokeStyle = "#8d93a6"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(2, -40); c.lineTo(-6, -52); c.stroke();
      c.fillStyle = "#f3eee4"; rr(c, 0, -60, 54, 52, 6); c.fill(); c.strokeStyle = "rgba(17,22,40,.16)"; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = "#e8557a"; c.fillRect(0, -38, 54, 4);
      [["#c7332f", "#2fb3a0", "#ffd166", "#8a5a3c"], ["#fff", "#4f8fe6", "#e23b4e", "#fff"]].forEach((row, r) => row.forEach((col, q) => { c.fillStyle = col; rr(c, 4 + q * 12.5, -56 + r * 11, 10, 8, 2); c.fill(); }));
      c.fillStyle = "#fff"; rr(c, 6, -31, 42, 14, 3); c.fill(); text(c, o.v, 27, -24, o.v.length > 5 ? 6.4 : 7.4, "#e8557a", 900);
      // the attendant, bowing every few seconds
      const bow = Math.max(0, Math.sin(t * 1.6 + sd * 6)) * .75;
      c.save(); c.translate(64, 0);
      c.fillStyle = "#2f3650"; c.fillRect(-4, -16, 3.4, 16); c.fillRect(1, -16, 3.4, 16);
      c.translate(0, -16); c.rotate(-bow); c.fillStyle = "#e8557a"; rr(c, -6, -20, 12, 22, 4); c.fill(); c.fillStyle = "#fff"; c.fillRect(-6, -8, 12, 3);
      c.fillStyle = P.skin; c.beginPath(); c.arc(1, -27, 7, 0, Math.PI * 2); c.fill(); c.fillStyle = "#2b1f1d"; c.beginPath(); c.arc(0, -29, 7.4, Math.PI * .95, Math.PI * 2.05); c.fill(); c.beginPath(); c.arc(-6, -27, 3.4, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (o.type === "conductor") {
      shadowE(c, w);
      const bow = Math.max(0, Math.sin(t * 1.3 + sd * 6)) ** 2 * 1.05, x = w / 2;
      c.fillStyle = "#1d2a4d"; c.fillRect(x - 6, -30, 5, 30); c.fillRect(x + 1, -30, 5, 30); c.fillStyle = "#111628"; c.fillRect(x - 7, -3, 7, 3); c.fillRect(x + 1, -3, 7, 3);
      c.save(); c.translate(x, -30); c.rotate(bow);
      c.fillStyle = "#1d2a4d"; rr(c, -9, -34, 18, 36, 5); c.fill(); c.fillStyle = "#d59a17"; [-26, -18, -10].forEach(y => { c.beginPath(); c.arc(2, y, 1.3, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "#fff"; c.beginPath(); c.arc(-6, -6, 3.2, 0, Math.PI * 2); c.arc(7, -6, 3.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = P.skin; c.beginPath(); c.arc(1, -42, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#1d2a4d"; rr(c, -8, -55, 17, 8, 3); c.fill(); c.fillRect(-2, -49, 14, 2.4); c.fillStyle = "#d59a17"; c.fillRect(-1, -53, 4, 3);
      c.fillStyle = "#2b1f1d"; c.beginPath(); c.arc(4, -42, 1.1, 0, Math.PI * 2); c.fill();
      c.restore();
      if (bow > .5) bubble(c, x + 2, -96, "🙇 …", 7.4);
    } else if (o.type === "crab") {
      shadowE(c, w);
      const cx = w / 2, cy = -24, sc = Math.sin(t * 9 + sd * 7);
      c.strokeStyle = "#c7332f"; c.lineWidth = 3.4; c.lineCap = "round";
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 3; i++) { const a = Math.sin(t * 10 + i * 1.4 + (s > 0 ? 1 : 0)) * .18, bx = cx + s * (12 + i * 7);
        c.beginPath(); c.moveTo(bx, cy + 4); c.lineTo(bx + s * 12, cy - 6 + a * 20); c.lineTo(bx + s * 18, 0); c.stroke(); }
      c.fillStyle = "#e4472f"; c.beginPath(); c.ellipse(cx, cy, 30, 17, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#f0745b"; c.beginPath(); c.ellipse(cx - 6, cy - 6, 13, 5, -.2, 0, Math.PI * 2); c.fill();
      for (let s = -1; s <= 1; s += 2) {
        c.strokeStyle = "#c7332f"; c.lineWidth = 4; c.beginPath(); c.moveTo(cx + s * 22, cy - 6); c.lineTo(cx + s * 34, cy - 22); c.stroke();
        c.save(); c.translate(cx + s * 36, cy - 26); c.rotate(s * .3); c.fillStyle = "#e4472f";
        const open = .25 + .25 * (s > 0 ? sc : -sc);
        c.beginPath(); c.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2); c.fill();
        c.save(); c.rotate(-open); c.beginPath(); c.ellipse(s * 7, -4, 7, 3, 0, 0, Math.PI * 2); c.fill(); c.restore();
        c.save(); c.rotate(open); c.beginPath(); c.ellipse(s * 7, 3, 6, 2.6, 0, 0, Math.PI * 2); c.fill(); c.restore();
        c.restore();
        c.strokeStyle = "#c7332f"; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + s * 7, cy - 14); c.lineTo(cx + s * 9, cy - 24); c.stroke();
        c.fillStyle = "#fff"; c.beginPath(); c.arc(cx + s * 9, cy - 26, 4, 0, Math.PI * 2); c.fill(); c.fillStyle = "#111628"; c.beginPath(); c.arc(cx + s * 9 + 1, cy - 26, 2, 0, Math.PI * 2); c.fill();
      }
      c.strokeStyle = "#8c1f1a"; c.lineWidth = 1.6; c.beginPath(); c.arc(cx, cy - 2, 6, .2 * Math.PI, .8 * Math.PI); c.stroke();
      if ((t * .7 + sd * 3) % 2.6 < 1.2) bubble(c, cx + 34, -68, "SNIP SNAP!", 7);
    } else if (o.type === "deer") {
      shadowE(c, w);
      const bow = Math.max(0, Math.sin(t * 1.5 + sd * 6)) ** 2;
      c.fillStyle = "#7a4f2e"; [16, 24, 56, 64].forEach(x => c.fillRect(x, -26, 4.4, 26)); c.fillStyle = "#3a2a1d"; [16, 24, 56, 64].forEach(x => c.fillRect(x, -3, 4.4, 3));
      c.fillStyle = "#a8703f"; rr(c, 10, -46, 62, 26, 13); c.fill();
      c.fillStyle = "#f6ead8"; [[24, -38], [34, -41], [44, -37], [54, -41], [30, -32], [48, -31]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 1.8, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "#fff4e6"; c.beginPath(); c.ellipse(11, -40, 5, 6, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(66, -42); c.rotate(.15 + bow * 1.05);
      c.fillStyle = "#a8703f"; c.beginPath(); c.moveTo(-6, 2); c.lineTo(6, 2); c.lineTo(9, -22); c.lineTo(-1, -24); c.closePath(); c.fill();
      c.save(); c.translate(4, -26); c.fillStyle = "#a8703f"; rr(c, -6, -8, 22, 13, 6); c.fill();
      c.fillStyle = "#3a2a1d"; c.beginPath(); c.arc(16, -2, 2.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#8a5a34"; c.beginPath(); c.ellipse(-4, -10, 3, 7, -.6, 0, Math.PI * 2); c.ellipse(4, -11, 3, 7, .3, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#111628"; c.beginPath(); c.arc(7, -3, 1.6, 0, Math.PI * 2); c.fill();
      if (o.v === "paper") { c.save(); c.translate(17, 3); c.rotate(.3 + Math.sin(t * 6) * .1); c.fillStyle = "#fffbe0"; c.fillRect(-2, -1, 16, 20); c.fillStyle = "#c7283b"; c.beginPath(); c.arc(10, 14, 3, 0, Math.PI * 2); c.fill(); text(c, "§", 6, 5, 7, "#3b2a22", 900); c.restore(); }
      c.restore(); c.restore();
      c.fillStyle = "#a8703f"; c.beginPath(); c.moveTo(8, -42); c.lineTo(2, -48); c.lineTo(9, -46); c.fill();
      if (bow > .55) bubble(c, 72, -92, o.v === "paper" ? "*munch*" : "*bow*", 7.4);
    } else if (o.type === "tour") {
      shadowE(c, w);
      const hats = ["#ffd166", "#fff", "#7cc4ff"], tops = ["#f2a25c", "#3fb3a9", "#c9b4f0"];
      [0, 1, 2].forEach(i => folk(c, 58 + i * 26, Math.sin(t * 6 + i * 2 + sd * 3) * 1.4, tops[i], "#6b4a33", { hat: hats[i] }));
      [0, 2].forEach(i => { const x = 58 + i * 26; c.fillStyle = "#1d2133"; rr(c, x - 3, -28, 9, 7, 2); c.fill(); c.fillStyle = "#9aa1b8"; c.beginPath(); c.arc(x + 1.5, -24.5, 2, 0, Math.PI * 2); c.fill(); });
      folk(c, 18, Math.sin(t * 5 + sd) * 1, "#e23b4e", "#2b1f1d");
      const wave = Math.sin(t * 3 + sd * 4) * .12;
      c.save(); c.translate(24, -34); c.rotate(wave); c.strokeStyle = "#5b6178"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -58); c.stroke();
      c.fillStyle = "#ffcc00"; c.beginPath(); c.moveTo(0, -58); c.quadraticCurveTo(22, -54 + Math.sin(t * 8) * 3, 40, -50); c.lineTo(0, -40); c.closePath(); c.fill();
      text(c, o.v, 16, -50, 5.4, "#111628", 900); c.restore();
      c.strokeStyle = P.skin; c.lineWidth = 2.6; c.lineCap = "round"; c.beginPath(); c.moveTo(20, -28); c.lineTo(24, -34); c.stroke();
    } else if (o.type === "fox") {
      c.fillStyle = "rgba(17,22,40,.14)"; c.fillRect(0, -2, w, 3);
      c.fillStyle = "#9aa0ad"; rr(c, 2, -30, w - 4, 28, 2); c.fill(); c.fillStyle = "#b8bdc8"; c.fillRect(0, -34, w, 6); c.fillStyle = "#858b98"; c.fillRect(6, -22, w - 12, 2);
      const cx = w / 2 - 2, tw = Math.sin(t * 2 + sd * 5) * .06;
      c.save(); c.translate(cx + 12, -44); c.rotate(-.5 + tw); c.fillStyle = "#e8e6df"; c.beginPath(); c.ellipse(0, -14, 7, 20, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.ellipse(0, -30, 5, 6, 0, 0, Math.PI * 2); c.fill(); c.restore();
      c.fillStyle = "#e8e6df"; rr(c, cx - 11, -62, 22, 28, 9); c.fill();
      c.fillStyle = "#d7263d"; c.beginPath(); c.moveTo(cx - 10, -56); c.lineTo(cx + 10, -56); c.lineTo(cx, -44); c.closePath(); c.fill();
      c.fillStyle = "#e8e6df"; c.beginPath(); c.moveTo(cx - 8, -66); c.lineTo(cx + 9, -66); c.lineTo(cx + 15, -72); c.lineTo(cx + 2, -78); c.lineTo(cx - 9, -72); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(cx - 8, -74); c.lineTo(cx - 6, -86); c.lineTo(cx - 1, -76); c.fill(); c.beginPath(); c.moveTo(cx + 3, -77); c.lineTo(cx + 7, -88); c.lineTo(cx + 9, -75); c.fill();
      c.strokeStyle = "#c7332f"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(cx - 5, -71); c.lineTo(cx - 1, -70); c.moveTo(cx + 4, -71); c.lineTo(cx + 8, -70); c.stroke();
      c.fillStyle = "#d59a17"; c.save(); c.translate(cx + 14, -67); c.rotate(.2); c.fillRect(0, -1.2, 10, 2.4); c.beginPath(); c.arc(11, 0, 2.6, 0, Math.PI * 2); c.fill(); c.restore();
      if ((t * .5 + sd * 3) % 3 < 1.2) bubble(c, cx, -100, "FORM 27B?", 7.2, "#d7263d");
    } else if (o.type === "kids") {
      shadowE(c, w);
      [0, 1, 2].forEach(i => {
        const x = 16 + i * 34, j = Math.abs(Math.sin(t * 7 + i * 1.9 + sd * 4)) * -4;
        c.save(); c.translate(0, j);
        folk(c, x, 0, ["#3b62d8", "#e8557a", "#2fb3a0"][i], "#2b1f1d", { s: .72 });
        c.fillStyle = "#3a3f5c"; c.beginPath(); c.ellipse(x, -33, 9, 4, 0, Math.PI, 0); c.fill(); c.beginPath(); c.arc(x, -34, 6.6, Math.PI, 0); c.fill();
        c.strokeStyle = "#d59a17"; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 2, -38); c.quadraticCurveTo(x - 9, -44, x - 7, -50); c.moveTo(x + 2, -38); c.quadraticCurveTo(x + 9, -44, x + 7, -50); c.stroke();
        c.strokeStyle = "#8a5a3c"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + 6, -18); c.lineTo(x + 12, -52); c.stroke();
        const cols = [["#e23b4e", "#ffd166"], ["#3b62d8", "#fff"], ["#1d2133", "#ffd166"]][i];
        c.save(); c.translate(x + 12, -50); c.fillStyle = cols[0]; c.beginPath(); c.moveTo(0, 0);
        for (let k = 0; k <= 6; k++) c.lineTo(k * 3.2, Math.sin(t * 9 + k * .9 + i) * 1.6 - 2.6);
        for (let k = 6; k >= 0; k--) c.lineTo(k * 3.2, Math.sin(t * 9 + k * .9 + i) * 1.6 + 3.4);
        c.closePath(); c.fill(); c.fillStyle = cols[1]; c.beginPath(); c.arc(3.5, .2, 1.6, 0, Math.PI * 2); c.fill(); c.restore();
        c.restore();
      });
      if ((t * .6 + sd * 3) % 2.4 < 1.1) bubble(c, 30, -70, "EI! YA!", 7.2);
    } else if (o.type === "umbrella") {
      shadowE(c, w);
      folk(c, 26, Math.sin(t * 6 + sd) * 1.2, "#4a5370", "#2b1f1d");
      folk(c, 70, Math.sin(t * 6 + sd + 2) * 1.2, "#c9b4f0", "#6b4a33");
      const brolly = (x, r, col, rim, clear) => {
        c.strokeStyle = "#5b6178"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, -26); c.lineTo(x, -74); c.stroke();
        c.fillStyle = col; c.beginPath(); c.moveTo(x - r, -66); for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI; c.lineTo(x + Math.cos(a) * r, -66 + Math.sin(a) * r * .55 + (k % 2 ? 0 : 3)); } c.closePath(); c.fill();
        c.strokeStyle = rim; c.lineWidth = 1; for (let k = 1; k < 8; k++) { const a = Math.PI + k / 8 * Math.PI; c.beginPath(); c.moveTo(x, -66 - r * .55); c.lineTo(x + Math.cos(a) * r, -66 + Math.sin(a) * r * .55); c.stroke(); }
        if (clear) { c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(x - r * .3, -76, r * .3, 3, -.2, 0, Math.PI * 2); c.fill(); }
        for (let k = 0; k < 3; k++) { const f = (t * 1.4 + k / 3 + sd) % 1; c.fillStyle = `rgba(170,200,235,${.8 * (1 - f)})`; c.beginPath(); c.arc(x - r + 3 + k * r, -62 + f * 26, 1.4, 0, Math.PI * 2); c.fill(); }
      };
      brolly(26, 26, "rgba(225,235,245,.62)", "rgba(120,140,170,.6)", true);
      brolly(70, 28, "#d23a3a", "#f2d29a", false);
    }
  }

  /* the rental moped, wheels on the ground at y = 0, facing right */
  function drawMoped(c, t, spin, on) {
    c.save();
    const wheel = x => { c.save(); c.translate(x, -9); c.fillStyle = "#1d2133"; c.beginPath(); c.arc(0, 0, 9.5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#9aa1b8"; c.beginPath(); c.arc(0, 0, 4.6, 0, Math.PI * 2); c.fill();
      c.rotate(spin); c.strokeStyle = "#5b6178"; c.lineWidth = 1.2; for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(-4.6, 0); c.lineTo(4.6, 0); c.stroke(); } c.restore(); };
    wheel(-24); wheel(26);
    c.fillStyle = "#2fb3a0"; c.beginPath(); c.moveTo(-40, -16); c.quadraticCurveTo(-42, -40, -18, -38); c.lineTo(-4, -36); c.lineTo(-4, -18); c.quadraticCurveTo(-20, -12, -40, -16); c.fill();
    c.fillStyle = "#24907f"; c.beginPath(); c.moveTo(-36, -18); c.quadraticCurveTo(-24, -24, -8, -20); c.lineTo(-8, -17); c.quadraticCurveTo(-24, -14, -36, -16); c.fill();
    c.fillStyle = "#6b3f2a"; rr(c, -34, -44, 30, 7, 3.5); c.fill();
    c.fillStyle = "#3a3f5c"; rr(c, -6, -19, 24, 5, 2); c.fill();
    c.fillStyle = "#2fb3a0"; c.beginPath(); c.moveTo(14, -16); c.lineTo(20, -16); c.quadraticCurveTo(30, -36, 18, -56); c.lineTo(12, -56); c.quadraticCurveTo(22, -36, 14, -16); c.fill();
    c.fillStyle = "#2fb3a0"; c.beginPath(); c.arc(26, -12, 11, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    c.strokeStyle = "#3a3f5c"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(14, -56); c.lineTo(10, -64); c.lineTo(4, -64); c.stroke();
    c.fillStyle = "#fff7c2"; c.beginPath(); c.arc(19, -56, 4.4, 0, Math.PI * 2); c.fill();
    if (on) { const g = c.createRadialGradient(24, -56, 2, 40, -52, 60); g.addColorStop(0, "rgba(255,247,194,.5)"); g.addColorStop(1, "rgba(255,247,194,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(22, -58); c.lineTo(90, -76); c.lineTo(90, -34); c.closePath(); c.fill(); }
    c.fillStyle = "#c7332f"; c.beginPath(); c.arc(-40, -26, 2.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#8d93a6"; rr(c, -44, -10, 12, 3.4, 1.7); c.fill();
    c.fillStyle = "#fff"; rr(c, -36, -32, 22, 8, 2); c.fill(); text(c, "RENT·A·🛵", -25, -28, 4.2, "#24907f", 900);
    c.restore();
  }
  function drawMopedToken(c, t, seed) {
    const bob = Math.sin(t * 4 + seed * 6) * .1;
    const g = c.createRadialGradient(0, 0, 3, 0, 0, 26); g.addColorStop(0, "rgba(94,224,200,.65)"); g.addColorStop(1, "rgba(94,224,200,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#2fb3a0"; c.lineWidth = 2.4; c.stroke();
    c.save(); c.rotate(bob); c.translate(1, 8); c.scale(.36, .36); drawMoped(c, t, t * 8, false); c.restore();
  }
  /* Japan: the rental mamachari (a leek in the basket, naturally), wheels on the ground at y = 0, facing right */
  function drawBike(c, t, spin, on) {
    c.save();
    const wheel = x => { c.save(); c.translate(x, -12); c.strokeStyle = "#1d2133"; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, 11.5, 0, Math.PI * 2); c.stroke();
      c.rotate(spin); c.strokeStyle = "rgba(90,97,120,.7)"; c.lineWidth = .8; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(-11, 0); c.lineTo(11, 0); c.stroke(); } c.restore(); };
    wheel(-24); wheel(26);
    c.strokeStyle = "#e8557a"; c.lineWidth = 3.2; c.lineCap = "round"; c.lineJoin = "round";
    c.beginPath(); c.moveTo(-24, -12); c.lineTo(-8, -36); c.lineTo(16, -30); c.lineTo(26, -12); c.moveTo(-8, -36); c.lineTo(0, -12); c.lineTo(16, -30); c.moveTo(-24, -12); c.lineTo(0, -12); c.stroke();
    c.strokeStyle = "#5b6178"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(16, -30); c.lineTo(14, -50); c.lineTo(6, -52); c.moveTo(-8, -36); c.lineTo(-10, -42); c.stroke();
    c.fillStyle = "#3a3f5c"; rr(c, -18, -46, 16, 5, 2.5); c.fill();
    c.fillStyle = "#c8ccd8"; c.beginPath(); c.arc(0, -12, 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#8d93a6"; c.lineWidth = 2; c.beginPath(); c.arc(26, -12, 13.5, Math.PI * 1.1, Math.PI * 1.8); c.stroke(); c.beginPath(); c.arc(-24, -12, 13.5, Math.PI * 1.2, Math.PI * 1.9); c.stroke();
    // basket with a leek and an omiyage bag
    c.strokeStyle = "#4f9a58"; c.lineWidth = 3; c.beginPath(); c.moveTo(22, -50); c.lineTo(36, -74); c.stroke(); c.strokeStyle = "#f4f6ef"; c.beginPath(); c.moveTo(22, -50); c.lineTo(27, -59); c.stroke();
    c.fillStyle = "#e23b4e"; rr(c, 14, -60, 10, 10, 2); c.fill();
    c.fillStyle = "#c8ccd8"; rr(c, 12, -54, 22, 13, 2); c.fill(); c.strokeStyle = "#8d93a6"; c.lineWidth = 1; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(14 + i * 5, -54); c.lineTo(14 + i * 5, -41); c.stroke(); }
    c.fillStyle = "#fff7c2"; c.beginPath(); c.arc(34, -38, 3, 0, Math.PI * 2); c.fill();
    if (on) { const g = c.createRadialGradient(36, -38, 2, 50, -34, 60); g.addColorStop(0, "rgba(255,247,194,.45)"); g.addColorStop(1, "rgba(255,247,194,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(36, -40); c.lineTo(100, -56); c.lineTo(100, -16); c.closePath(); c.fill(); }
    c.fillStyle = "#d59a17"; c.beginPath(); c.arc(9, -52, 2.4, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawBikeToken(c, t, seed) {
    const bob = Math.sin(t * 4 + seed * 6) * .1;
    const g = c.createRadialGradient(0, 0, 3, 0, 0, 26); g.addColorStop(0, "rgba(255,143,177,.6)"); g.addColorStop(1, "rgba(255,143,177,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#e8557a"; c.lineWidth = 2.4; c.stroke();
    c.save(); c.rotate(bob); c.translate(-1, 9); c.scale(.33, .33); drawBike(c, t, t * 8, false); c.restore();
  }

  /* ---------- bonuses (centred) ---------- */
  const BONUS_KR = {
    cake: { col: "255,214,140", label: "Homemade cheesecake", quip: "Homemade cheesecake: +1 ❤️ and morale fully restored", wt: 1.1 },
    massage: { col: "190,160,255", label: "Massage", quip: "Massage booked. The world slows down… shoulders unlocked 💆‍♀️", wt: 1 },
    yog: { col: "150,200,255", label: "Giant yoghurt", quip: "GIANT YOGHURT! Protein-powered QA — nothing can stop her 💪", wt: .9 },
    wine: { col: "240,120,160", label: "The wine box", quip: "Wine box opened 🍷 Problems look smaller · points ×2", wt: 1 }
  };
  /* Japan: same four effects, Japanese treats */
  const BONUS_JP = {
    cake: { col: "255,236,200", label: "Konbini onigiri", quip: "Konbini onigiri: +1 ❤️ (tuna-mayo, obviously)", look: "onigiri" },
    massage: { col: "150,210,255", label: "Onsen", quip: "Onsen soak ♨️ The world slows down… shoulders unlocked", look: "onsen" },
    yog: { col: "160,230,140", label: "Giant matcha", quip: "GIANT MATCHA! Ceremonial-grade strength — nothing can stop her 💪", look: "matcha" },
    wine: { col: "240,170,200", label: "The sake box", quip: "Sake box opened 🍶 Problems look smaller · points ×2", look: "sake" }
  };
  let BONUS = BONUS_KR;
  function drawBonus(c, b, t) {
    if (b.type === "moped") { if (SET.ride === "bike") drawBikeToken(c, t, b.seed); else drawMopedToken(c, t, b.seed); return; }
    if (b.type === "heart") { c.fillStyle = "#e8557a"; heart(c, 0, 2, 9); c.fill(); c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.arc(-3, -2, 1.8, 0, Math.PI * 2); c.fill(); return; }
    const pulse = .75 + .25 * Math.sin(t * 5 + b.seed * 6), g = c.createRadialGradient(0, 0, 4, 0, 0, 34 * pulse);
    g.addColorStop(0, `rgba(${BONUS[b.type].col},.75)`); g.addColorStop(1, `rgba(${BONUS[b.type].col},0)`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 36, 0, Math.PI * 2); c.fill();
    c.save(); c.rotate(Math.sin(t * 2.4 + b.seed) * .08);
    const look = BONUS[b.type].look;
    if (look) drawTreatJP(c, look, t, b.seed);
    else if (b.type === "cake") {
      c.fillStyle = "#c58b4b"; c.beginPath(); c.moveTo(-18, 10); c.lineTo(18, 10); c.lineTo(18, 5); c.lineTo(-18, 6.5); c.fill();
      c.fillStyle = "#fbe7bd"; c.beginPath(); c.moveTo(-18, 6.5); c.lineTo(18, 5); c.lineTo(18, -9); c.lineTo(-18, 0); c.fill();
      c.fillStyle = "#d8344f"; c.beginPath(); c.moveTo(-18, 0); c.lineTo(18, -9); c.lineTo(13, -14); c.lineTo(-21, -3); c.closePath(); c.fill();
      c.fillStyle = "#e23b4e"; c.beginPath(); c.arc(9, -15, 5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#4caf50"; c.beginPath(); c.ellipse(9, -20, 3.4, 1.6, .3, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,255,255,.7)"; c.fillRect(-10, 2, 14, 1.5);
    } else if (b.type === "massage") {
      [["#7d8499", 0, 9, 17, 5.5], ["#9aa1b5", 1, 0, 13.5, 4.6], ["#b7bccc", -1, -8, 10, 4]].forEach(([col, x, y, rx, ry]) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "#f19ac0"; [-.6, 0, .6].forEach(a => { c.save(); c.translate(0, -12); c.rotate(a); c.beginPath(); c.ellipse(0, -6, 3.2, 7, 0, 0, Math.PI * 2); c.fill(); c.restore(); });
      c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 1.6; c.lineCap = "round";
      [-9, 9].forEach((x, i) => { const k = (t * .9 + i * .5) % 1; c.globalAlpha = 1 - k; c.beginPath(); c.moveTo(x, -16 - k * 10); c.quadraticCurveTo(x + 4, -21 - k * 10, x, -26 - k * 10); c.stroke(); }); c.globalAlpha = 1;
    } else if (b.type === "yog") {
      c.fillStyle = "#fff"; c.beginPath(); c.moveTo(-17, -15); c.lineTo(17, -15); c.lineTo(12.5, 19); c.lineTo(-12.5, 19); c.closePath(); c.fill(); c.strokeStyle = "rgba(17,22,40,.15)"; c.lineWidth = 1; c.stroke();
      c.fillStyle = "#4f8fe6"; c.beginPath(); c.moveTo(-15.6, -4); c.lineTo(15.6, -4); c.lineTo(14.2, 7); c.lineTo(-14.2, 7); c.fill();
      text(c, "XXL", 0, 1.6, 8.5, "#fff", 900);
      c.fillStyle = "#cfd5e3"; c.beginPath(); c.ellipse(0, -15, 17.5, 4, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fdf8ee"; c.beginPath(); c.ellipse(0, -15.5, 15, 3, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(8, -18); c.rotate(.5); c.fillStyle = "#c9ced9"; rr(c, -1.6, -18, 3.2, 18, 1.6); c.fill(); c.beginPath(); c.ellipse(0, -19, 3.6, 5, 0, 0, Math.PI * 2); c.fill(); c.restore();
    } else if (b.type === "wine") {
      c.fillStyle = "#6e1a33"; c.beginPath(); c.moveTo(14, -12); c.lineTo(20, -17); c.lineTo(20, 9); c.lineTo(14, 14); c.fill();
      c.fillStyle = "#8c2442"; rr(c, -16, -12, 30, 26, 3); c.fill();
      c.fillStyle = "#a83357"; c.beginPath(); c.moveTo(-16, -12); c.lineTo(-10, -17); c.lineTo(20, -17); c.lineTo(14, -12); c.fill();
      c.fillStyle = "#3a0d1b"; rr(c, -4, -16, 12, 2.6, 1.3); c.fill();
      c.fillStyle = "#fff"; c.fillRect(-14, -1, 26, 7); text(c, "VINO", -1, 2.6, 6.4, "#8c2442", 900);
      c.fillStyle = "#b07ad8"; [[-8, -7], [-4, -7], [0, -7], [-6, -4], [-2, -4], [-4, -1.5]].forEach(([x, y]) => { c.beginPath(); c.arc(x + 3, y, 2.1, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "#1d2133"; c.fillRect(4, 14, 5, 4); c.fillRect(5.5, 18, 2, 3);
    }
    c.restore();
  }
  function drawTreatJP(c, look, t, seed) {
    if (look === "onigiri") {
      c.fillStyle = "#fdfdf8"; c.beginPath(); c.moveTo(0, -19); c.quadraticCurveTo(5, -18, 19, 6); c.quadraticCurveTo(21, 13, 13, 14); c.lineTo(-13, 14); c.quadraticCurveTo(-21, 13, -19, 6); c.quadraticCurveTo(-5, -18, 0, -19); c.fill();
      c.strokeStyle = "rgba(17,22,40,.12)"; c.lineWidth = 1; c.stroke();
      c.fillStyle = "#1f3b2c"; rr(c, -9, 1, 18, 13, 2); c.fill(); c.fillStyle = "rgba(255,255,255,.14)"; c.fillRect(-7, 3, 2, 9);
      c.fillStyle = "#2b1f1d"; c.beginPath(); c.arc(-5, -5, 1.6, 0, Math.PI * 2); c.arc(5, -5, 1.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(238,140,150,.8)"; c.beginPath(); c.ellipse(-8, -2, 2.6, 1.4, 0, 0, Math.PI * 2); c.ellipse(8, -2, 2.6, 1.4, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#2b1f1d"; c.lineWidth = 1.2; c.beginPath(); c.arc(0, -3, 2.2, .15 * Math.PI, .85 * Math.PI); c.stroke();
    } else if (look === "onsen") {
      c.fillStyle = "#b07a4a"; c.beginPath(); c.moveTo(-18, -2); c.lineTo(18, -2); c.lineTo(14, 15); c.lineTo(-14, 15); c.closePath(); c.fill();
      c.strokeStyle = "#7a4f2e"; c.lineWidth = 2; [3, 10].forEach(y => { c.beginPath(); c.moveTo(-17 + y * .25, y); c.lineTo(17 - y * .25, y); c.stroke(); });
      c.fillStyle = "#7cc4ff"; c.beginPath(); c.ellipse(0, -2, 18, 5, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.ellipse(-6, -3, 6, 1.6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fff"; rr(c, 4, -8, 13, 6, 2); c.fill();
      c.strokeStyle = "rgba(226,59,78,.9)"; c.lineWidth = 2.2; c.lineCap = "round";
      [-8, 0, 8].forEach((x, i) => { const k = (t * .8 + i * .33) % 1; c.globalAlpha = 1 - k * .7; c.beginPath(); c.moveTo(x, -8 - k * 4); c.quadraticCurveTo(x + 4, -13 - k * 4, x, -18 - k * 4); c.quadraticCurveTo(x - 4, -23 - k * 4, x, -28 - k * 4); c.stroke(); });
      c.globalAlpha = 1;
    } else if (look === "matcha") {
      c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath(); c.moveTo(-14, -12); c.lineTo(14, -12); c.lineTo(10, 19); c.lineTo(-10, 19); c.closePath(); c.fill();
      const g = c.createLinearGradient(0, -6, 0, 19); g.addColorStop(0, "#9cd36a"); g.addColorStop(1, "#4f8a3a"); c.fillStyle = g; c.beginPath(); c.moveTo(-13, -6); c.lineTo(13, -6); c.lineTo(10, 18); c.lineTo(-10, 18); c.closePath(); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.ellipse(0, -13, 15, 5, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(-5, -17, 6, 0, Math.PI * 2); c.arc(4, -18, 7, 0, Math.PI * 2); c.arc(0, -23, 5, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#4f8a3a"; c.beginPath(); c.arc(1, -22, 1.4, 0, Math.PI * 2); c.arc(-4, -18, 1, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(6, -18); c.rotate(.35); c.fillStyle = "#e8557a"; c.fillRect(-1.6, -18, 3.2, 20); c.restore();
      text(c, "XL", 0, 6, 8.5, "#fff", 900);
    } else if (look === "sake") {
      c.fillStyle = "#e9c98f"; c.beginPath(); c.moveTo(-18, -2); c.lineTo(-2, -2); c.lineTo(-4, 14); c.lineTo(-16, 14); c.closePath(); c.fill();
      c.strokeStyle = "#b89458"; c.lineWidth = 1; c.strokeRect(-17, -2, 14, 1);
      c.fillStyle = "#fdfcf6"; c.beginPath(); c.moveTo(6, -20); c.lineTo(12, -20); c.lineTo(12, -12); c.quadraticCurveTo(22, -2, 20, 10); c.quadraticCurveTo(18, 15, 9, 15); c.quadraticCurveTo(0, 15, -1, 10); c.quadraticCurveTo(-2, -2, 6, -12); c.closePath(); c.fill();
      c.strokeStyle = "rgba(17,22,40,.15)"; c.stroke();
      c.fillStyle = "#3b62d8"; c.fillRect(1, -2, 18, 4); c.fillStyle = "#1d2a4d"; c.fillRect(6, -22, 6, 3);
      c.fillStyle = "#fdfcf6"; rr(c, -15, -12, 12, 9, 3); c.fill(); c.fillStyle = "#9fd0f2"; c.beginPath(); c.ellipse(-9, -12, 6, 2, 0, 0, Math.PI * 2); c.fill();
      text(c, "KANPAI", 0, 22, 5.4, "#8c2442", 900);
    }
  }

  /* ---------- levels: each stretch of road has its own light, props, ambience, music and jokes ---------- */
  const LEVELS_KR = [
    { at: 0, tag: "Level 1", name: "Monday in Innsbruck", sub: "Inbox: 214 unread · Coffee: not enough",
      sky: ["#4fa6ec", "#9fd3f4", "#eaf6fc"], far: "#a9bcd8", near: "#7f99bd", hill: "#93cf7a", hill2: "#64ad58", ground: "#86c072", path: "#efe3c6", sun: "#fff3c4",
      props: ["fir", "fir", "birch", "chalet"], amb: "snow", gag: "glider", weights: { esc: 3, paper: 1.2, friends: .8, truck: .4, vacation: 1.4, meeting: 1.4, sap: .7, training: .6 } },
    { at: .16, tag: "Level 2", name: "Audit Week", sub: "The auditor would like to see the logbook. From 2019.",
      sky: ["#3f8fd0", "#94cbe6", "#e0f3f1"], far: "#9fb3cc", near: "#7189ab", hill: "#7fc28e", hill2: "#58a370", ground: "#78b879", path: "#e4ddcb", sun: "#f4fbff",
      props: ["tank", "fir", "pipe", "round"], amb: "motes", gag: "blimp", weights: { esc: 3.4, paper: 1.4, friends: .5, truck: 1.2, vacation: .8, meeting: 1, sap: 1.2, training: 1.8 } },
    { at: .32, tag: "Level 3", name: "Kufstein Golden Hour", sub: "The truck is still waiting. The driver made friends with the forklift.",
      sky: ["#6a86dc", "#f2a988", "#ffdca6"], far: "#c3a3bd", near: "#9a7fa6", hill: "#bcc26a", hill2: "#94a24f", ground: "#a6bd62", path: "#f2dcb0", sun: "#ffcf73",
      props: ["autumn", "autumn", "fir", "round"], amb: "leaves", gag: "balloon", weights: { esc: 1.6, paper: 1, friends: 1.2, truck: 2.2, vacation: 1, meeting: .8, sap: 1.4, training: .6 } },
    { at: .48, tag: "Level 4", name: "Horrors of Azores", sub: "Wrong turn at Kufstein. Rental moped, steep hills, four seasons per hour.", azores: 1,
      sky: ["#5b6c7c", "#93a6ac", "#d6e0da"], far: "#58706c", near: "#3f5c55", hill: "#4f9a58", hill2: "#357843", ground: "#5aa955", path: "#b3ada2", sun: "#eef3ee",
      props: ["hydrangea", "hydrangea", "cow", "lighthouse", "hydrangea", "round"], amb: "rain", gag: "sata", weights: { cow: 3, rock: 2.2, vacation: .7, sap: .6, esc: .7 } },
    { at: .64, tag: "Level 5", name: "Bavarian Weekend", sub: "Friends arriving in 3… 2… 1… (they brought Kevin)",
      sky: ["#3796e8", "#9ad0f6", "#fbf1cf"], far: "#bfcbe0", near: "#9fb2d0", hill: "#b6d85e", hill2: "#8fbd45", ground: "#9fcd5b", path: "#f1e3bd", sun: "#fff6c8",
      props: ["cow", "maypole", "round", "sunflower", "chapel", "cow"], amb: "petals", gag: "plane", weights: { esc: 1.2, paper: 1.1, friends: 3.2, truck: .9, vacation: 1.2, meeting: .6 } },
    { at: .8, tag: "Final level", name: "München by Night", sub: "Mama called. Bring the Vollmacht. The ORIGINAL.", fade: .05,
      sky: ["#10163f", "#33296a", "#9c5389"], far: "#3a3b6a", near: "#2b2d58", hill: "#2c5658", hill2: "#22464a", ground: "#35624e", path: "#8a8198", sun: "#fff6d8", night: 1,
      props: ["lamp", "building", "lamp", "building", "round"], amb: "fireflies", gag: "banner", weights: { esc: 1.4, paper: 3, friends: 1.1, truck: 1, meeting: 1, training: .8, sap: .6 } }
  ];
  /* Japan: Haneda → across the country → back at Haneda for the return check-in. Same difficulty curve (speed and gaps
     depend on overall progress only); weights reference OBST kinds; flags: city skyline, overcast, train (cut-away
     Shinkansen car), hilly + gates (Fushimi Inari), noRide (no bikes), umbrella (rain) */
  const LEVELS_JP = [
    { at: 0, tag: "Level 1", name: "Haneda 06:55 — jet-lag sprint", short: "Haneda", sub: "Body clock: 23:55. Inbox: already awake.", city: .55,
      sky: ["#5a78c4", "#f3a99b", "#ffd9b8"], far: "#9aa3c8", near: "#7b86b4", hill: "#8cbf86", hill2: "#5f9c66", ground: "#94bd84", path: "#ece4d6", sun: "#ffd2a0",
      props: ["sakura", "pine", "vendingS", "office"], amb: "motes", gag: "jetlag", weights: { suitcase: 2.6, esc: 2.2, vending: 1.2, meeting: 1.2, sap: .8, vacation: .8 } },
    { at: .12, tag: "Level 2", name: "Shibuya Scramble Rush Hour", short: "Shibuya", sub: "3,000 people per green light. One of them is late.", city: 1,
      sky: ["#3f8fe0", "#9dd0f5", "#eef7fb"], far: "#a3b3d2", near: "#8193b8", hill: "#9ccf8e", hill2: "#6fae6a", ground: "#a7c48e", path: "#8d93a1", sun: "#fff7d6",
      props: ["office", "neon", "sakura", "vendingS", "office"], amb: "petals", gag: "drone", zebra: 1, weights: { crowd: 2.6, esc: 1.6, vending: 1.4, meeting: 1.2, suitcase: .8, training: .6 } },
    { at: .25, tag: "Level 3", name: "Shinkansen: Seat E for Fuji", short: "Shinkansen", sub: "Fuji on the right in 4 minutes. You're in seat C.", train: 1, noRide: 1,
      sky: ["#4a9be6", "#a6d6f6", "#f2f8fb"], far: "#9db5d0", near: "#86a6c4", hill: "#9ccc6a", hill2: "#6fa94a", ground: "#8fc06a", path: "#d9d4c8", sun: "#fff6d0",
      props: ["paddy", "pole", "tea", "house", "pole"], amb: "motes", gag: "kite", weights: { trolley: 2.6, suitcase: 1.6, conductor: 1.6, meeting: 1, esc: 1, sap: .8 } },
    { at: .38, tag: "Level 4", name: "Dōtonbori Neon Night", short: "Dōtonbori", sub: "The crab is waving. The runner on the sign has been running since 1935.", night: 1, city: 1,
      sky: ["#140f3a", "#3d1f6b", "#b8407a"], far: "#3a2f6e", near: "#2c2558", hill: "#2d3a5a", hill2: "#232c48", ground: "#3a3550", path: "#8a7f9c", sun: "#ffe9d0",
      props: ["neon", "lanternP", "neon", "office"], amb: "neon", gag: "adblimp", weights: { crab: 2.6, crowd: 1.4, vending: 1.2, esc: 1.2, tour: .8, paper: .6 } },
    { at: .5, tag: "Level 5", name: "Himeji: Children's Day", short: "Himeji", sub: "5 May. Carp in the sky, tiny samurai on the ground.",
      sky: ["#2f8be8", "#8fcdf7", "#f4fbff"], far: "#a9bfdc", near: "#88a3c7", hill: "#a9d46a", hill2: "#79b04c", ground: "#98c867", path: "#efe6cc", sun: "#fff8d8",
      props: ["koinobori", "pine", "house", "koinobori", "round"], amb: "petals", gag: "carp", weights: { kids: 2.8, tour: 1.6, esc: 1.2, paper: 1, training: .8, meeting: .6 } },
    { at: .62, tag: "Level 6", name: "Nara: Deer Ambush", short: "Nara", sub: "They bow politely. Then they eat your paperwork.",
      sky: ["#5aa0d8", "#b5dcec", "#eef6ea"], far: "#9fb7b0", near: "#7f9e92", hill: "#86bf73", hill2: "#5c9a57", ground: "#7fb86a", path: "#e6dcc0", sun: "#fff4cc",
      props: ["deerP", "pine", "stoneL", "deerP", "round"], amb: "motes", gag: "paperplane", weights: { deer: 3.4, tour: 1.2, paper: 1.2, esc: 1, vacation: .6 } },
    { at: .74, tag: "Level 7", name: "Kyoto: Lanterns & 1,000 Gates", short: "Kyoto", sub: "Rain. Lantern alley, then the gates up Inari. The fox is counting.",
      night: .3, overcast: 1, hilly: 1, noRide: 1, umbrella: 1, gates: [.785, .862],
      sky: ["#4b5a7a", "#9a8fa6", "#e7c9b5"], far: "#6b6f8a", near: "#5a5e80", hill: "#5f8f5a", hill2: "#477448", ground: "#5d8a55", path: "#c9b9a6", sun: "#ffd9a8",
      props: ["bamboo", "lanternP", "bamboo", "house", "toriiP"], amb: "rain", gag: "umbrellafly", weights: { fox: 2.6, umbrella: 2, tour: 1, esc: 1.2, training: .8, meeting: .6 } },
    { at: .87, tag: "Final level", name: "Tokyo by Night: Return check-in", short: "Tokyo night", sub: "Check-in closes in 60 minutes. Bags: 2. KitKats: 14 boxes.", fade: .05, night: 1, city: 1,
      sky: ["#0b1440", "#24306e", "#6e4a8f"], far: "#2a3366", near: "#20285a", hill: "#22385a", hill2: "#1a2c4a", ground: "#2c4058", path: "#7f8aa6", sun: "#fff6d8",
      props: ["office", "neon", "lamp", "office", "vendingS"], amb: "neon", gag: "nightplane", weights: { suitcase: 2.6, paper: 2, esc: 1.4, vending: 1, meeting: 1, sap: .8 } }
  ];
  let LEVELS = LEVELS_KR, AZ = -1, AZ0 = 2, AZ1 = 2;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const PKEYS = ["far", "near", "hill", "hill2", "ground", "path", "sun"];
  [LEVELS_KR, LEVELS_JP].forEach(set => set.forEach(L => { L.rgb = { sky: L.sky.map(hex) }; PKEYS.forEach(k => { L.rgb[k] = hex(L[k]); }); }));
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const levelAt = p => { let i = 0; while (i < LEVELS.length - 1 && p >= LEVELS[i + 1].at) i++; return i; };
  function palette(p) {
    const o = { sky: LEVELS[0].rgb.sky.map(c => c.slice()), n: 0, az: 0, city: LEVELS[0].city || 0, oc: 0 };
    PKEYS.forEach(k => { o[k] = LEVELS[0].rgb[k].slice(); });
    for (let j = 1; j < LEVELS.length; j++) {
      const L = LEVELS[j], w = L.fade || .02, k = smooth(L.at - w, L.at + w, p); if (k <= 0) break;
      o.sky.forEach((c, i) => c.forEach((v, m) => { c[m] = lerp(v, L.rgb.sky[i][m], k); }));
      PKEYS.forEach(key => o[key].forEach((v, m) => { o[key][m] = lerp(v, L.rgb[key][m], k); }));
      o.n = lerp(o.n, L.night || 0, k); o.az = lerp(o.az, L.azores || 0, k);
      o.city = lerp(o.city, L.city || 0, k); o.oc = lerp(o.oc, L.overcast || 0, k);
    }
    return o;
  }

  /* ---------- scenery ---------- */
  const ridge = (x, s) => Math.sin(x * .0042 + s) * .5 + Math.sin(x * .0113 + s * 2.1) * .3 + Math.sin(x * .027 + s * .7) * .2;
  function sky(c, x0, y0, w, h, pal, t, VWv) {
    const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, rgb(pal.sky[0])); g.addColorStop(.55, rgb(pal.sky[1])); g.addColorStop(1, rgb(pal.sky[2]));
    c.fillStyle = g; c.fillRect(x0, y0, w, h);
    if (pal.n > .02) {
      for (let i = 0; i < 60; i++) { const x = hash(i * 3.1) * VWv, y = y0 + 20 + hash(i * 7.3) * (h * .55), tw = .5 + .5 * Math.sin(t * (1.5 + hash(i) * 3) + i), s = 1.6 + hash(i * 5) * 1.4;
        c.fillStyle = `rgba(255,255,240,${pal.n * (.35 + .65 * tw)})`; c.fillRect(x, y, s, s); }
    }
  }
  function sunMoon(c, VWv, p, pal, t) {
    const sx = VWv * .8, sy = lerp(62, 150, smooth(.28, .58, p)) - 30 * smooth(.58, .7, p), day = (1 - pal.n) * (1 - .8 * (pal.az || 0)) * (1 - .8 * (pal.oc || 0));
    if (day > .02) {
      c.save(); c.globalCompositeOperation = "lighter";
      const glow = c.createRadialGradient(sx, sy, 10, sx, sy, 150); glow.addColorStop(0, rgb(pal.sun, .55 * day)); glow.addColorStop(1, rgb(pal.sun, 0)); c.fillStyle = glow; c.fillRect(sx - 150, sy - 150, 300, 300);
      if (!reduced()) for (let i = 0; i < 9; i++) { const a = t * .05 + i * Math.PI * 2 / 9; c.fillStyle = rgb(pal.sun, .022 * day); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a - .07) * 520, sy + Math.sin(a - .07) * 520); c.lineTo(sx + Math.cos(a + .07) * 520, sy + Math.sin(a + .07) * 520); c.fill(); }
      c.restore();
      c.fillStyle = rgb(pal.sun, day); c.beginPath(); c.arc(sx, sy, 26, 0, Math.PI * 2); c.fill();
    }
    if (pal.n > .02) {
      const mx = VWv * .2, my = 70; c.save(); c.globalAlpha = pal.n;
      const mg = c.createRadialGradient(mx, my, 8, mx, my, 90); mg.addColorStop(0, "rgba(255,245,210,.35)"); mg.addColorStop(1, "rgba(255,245,210,0)"); c.fillStyle = mg; c.fillRect(mx - 90, my - 90, 180, 180);
      c.fillStyle = "#fff6d8"; c.beginPath(); c.arc(mx, my, 20, 0, Math.PI * 2); c.fill(); c.fillStyle = "rgba(200,190,160,.45)"; [[-6, -5, 4], [6, 4, 5], [-3, 8, 3], [8, -8, 2.4]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(mx + dx, my + dy, r, 0, Math.PI * 2); c.fill(); }); c.restore();
    }
  }
  function mountains(c, VWv, GYv, d, p, pal) {
    pal = pal || palette(p);
    const alps = SET.alps ? SET.alps(p) : 1 - .8 * smooth(.32, .86, p);
    const layer = (f, base, amp, s, col, snow) => {
      const off = d * f, pts = [];
      for (let x = -40; x <= VWv + 40; x += 8) pts.push([x, GYv - (base + amp * ridge(x + off, s)) * alps - 10]);
      const g = c.createLinearGradient(0, GYv - base - amp, 0, GYv); g.addColorStop(0, rgb(col)); g.addColorStop(1, rgb(col.map((v, i) => lerp(v, pal.sky[2][i], .35))));
      c.beginPath(); c.moveTo(-40, GYv + 4); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(VWv + 40, GYv + 4); c.closePath(); c.fillStyle = g; c.fill();
      if (snow && alps > .45 && SET.snow !== false) {
        const line = GYv - snow; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
        for (let i = pts.length - 1; i >= 0; i--) { const [x, y] = pts[i], wx = x + off; c.lineTo(x, Math.max(y, Math.min(line + 9 * Math.sin(wx * .09) + 5 * Math.sin(wx * .23), y + 30))); }
        c.closePath(); c.fillStyle = `rgba(255,255,255,${.92 * smooth(.45, .8, alps) * (1 - pal.n * .6)})`; c.fill();
      }
    };
    layer(.06, 150, 80, 1.3, pal.far, 168);
    const hz = c.createLinearGradient(0, GYv - 120, 0, GYv); hz.addColorStop(0, rgb(pal.sky[2], 0)); hz.addColorStop(1, rgb(pal.sky[2], .55)); c.fillStyle = hz; c.fillRect(-40, GYv - 120, VWv + 80, 124);
    layer(.12, 96, 52, 4.1, pal.near, 132);
    const hz2 = c.createLinearGradient(0, GYv - 60, 0, GYv); hz2.addColorStop(0, rgb(pal.sky[2], 0)); hz2.addColorStop(1, rgb(pal.sky[2], .3)); c.fillStyle = hz2; c.fillRect(-40, GYv - 60, VWv + 80, 64);
  }
  /* Japan city levels: a distant skyline between the mountains and the hills, windows lit at night */
  function skyline(c, VWv, GYv, d, pal) {
    const k = pal.city; if (!(k > .01)) return;
    c.save(); c.globalAlpha = k;
    const f = .18, sp = 44, o = d * f, first = Math.floor((o - 80) / sp), lit = pal.n;
    const col = rgb(pal.near.map((v, i) => lerp(v, pal.sky[2][i], .22))), col2 = rgb(pal.far.map((v, i) => lerp(v, pal.sky[2][i], .3)));
    for (let i = first; i < first + VWv / sp + 4; i++) {
      const x = i * sp - o + hash(i + 11) * 10, h = 36 + hash(i * 1.7) * 84 + (hash(i * 3.1) > .86 ? 64 : 0), w = 28 + hash(i + 2) * 22, back = hash(i * 7.7) > .55;
      c.fillStyle = back ? col2 : col; c.fillRect(x, GYv - 28 - h, w, h + 28);
      if (hash(i * 5.3) > .78) { c.fillRect(x + w / 2 - 1, GYv - 46 - h, 2, 18); if (lit > .05) { c.fillStyle = `rgba(255,80,90,${(.5 + .5 * Math.sin(i)) * lit})`; c.fillRect(x + w / 2 - 1.5, GYv - 48 - h, 3, 3); } }
      if (lit > .05) {
        const rows = Math.min(11, Math.floor(h / 10)), cols = Math.min(4, Math.floor(w / 8));
        for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) if (hash(i * 13 + r * 7 + q * 3) > .58) { c.fillStyle = `rgba(255,${hash(i + r) > .5 ? 226 : 196},${hash(q + i) > .5 ? 150 : 120},${.75 * lit})`; c.fillRect(x + 4 + q * 7.5, GYv - 22 - h + r * 10, 3.4, 4.4); }
      }
    }
    c.restore();
  }
  function clouds(c, VWv, d, t, pal, high = 0) {
    const n = pal ? pal.n : 0, warm = pal ? pal.sky[2] : [255, 255, 255];
    for (let i = 0, count = Math.round(7 * Math.max(1, Math.sqrt(VWv / 720))); i < count; i++) {
      const span = VWv + 360, x = ((i * 241 - d * .05 - t * (5 + i)) % span + span) % span - 180, y = 34 + hash(i) * 100 - (high ? hash(i + 9) * high * .8 : 0), s = (high ? 1 + hash(i + 9) * .9 : 1) * (.65 + hash(i + 2) * .8);
      c.fillStyle = n > .5 ? `rgba(120,110,170,${.35 + .2 * hash(i)})` : rgb([255, 255, 255].map((v, k) => lerp(v, warm[k], .25)), .9);
      c.beginPath(); c.ellipse(x, y, 40 * s, 12 * s, 0, 0, Math.PI * 2); c.ellipse(x - 17 * s, y - 6 * s, 19 * s, 14 * s, 0, 0, Math.PI * 2); c.ellipse(x + 13 * s, y - 10 * s, 21 * s, 16 * s, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(x + 8 * s, y - 16 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2); c.fill();
    }
  }

  /* level props on the hill line; light sources are collected so they can glow above the night tint */
  function prop(c, type, i, t, lights, x, y) {
    const k = hash(i + 19);
    if (type === "fir") {
      c.fillStyle = "#6d4f39"; c.fillRect(-2, -10, 4, 10); c.fillStyle = "#3a7a57";
      [[0, 18], [10, 14], [19, 10]].forEach(([yy, r]) => { c.beginPath(); c.moveTo(-r, -8 - yy); c.lineTo(r, -8 - yy); c.lineTo(0, -8 - yy - r * 1.5); c.fill(); });
      c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath(); c.moveTo(-4, -37); c.lineTo(4, -37); c.lineTo(0, -44); c.fill();
    } else if (type === "birch") {
      c.fillStyle = "#f2efe6"; c.fillRect(-2.5, -34, 5, 34); c.fillStyle = "#2b2b2b"; for (let j = 0; j < 4; j++) c.fillRect(-2.5 + (j % 2) * 2, -30 + j * 7, 3, 1.4);
      c.fillStyle = "#9bd06a"; c.beginPath(); c.ellipse(0, -40, 12, 16, 0, 0, Math.PI * 2); c.fill();
    } else if (type === "chalet") {
      c.fillStyle = "#f4efe4"; c.fillRect(-20, -18, 40, 18); c.fillStyle = "#9a6238"; c.fillRect(-20, -34, 40, 16);
      c.fillStyle = "#6e4426"; c.beginPath(); c.moveTo(-26, -34); c.lineTo(0, -48); c.lineTo(26, -34); c.fill();
      c.fillStyle = "#e8557a"; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(-16 + j * 8, -19, 2.2, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "#5a7aa8"; c.fillRect(-12, -30, 7, 7); c.fillRect(5, -30, 7, 7);
    } else if (type === "tank") {
      c.fillStyle = "#c9d2de"; c.fillRect(-16, -40, 32, 40); c.beginPath(); c.ellipse(0, -40, 16, 6, 0, Math.PI, 0); c.fill();
      c.fillStyle = "#3b62d8"; c.fillRect(-16, -26, 32, 5); text(c, "QA", 0, -12, 9, "#3b62d8", 900);
      c.strokeStyle = "#8d96a8"; c.lineWidth = 1.2; c.beginPath(); for (let j = 0; j < 7; j++) { c.moveTo(12, -4 - j * 5); c.lineTo(15, -4 - j * 5); } c.stroke();
      const pf = (t * .5 + k) % 1; c.fillStyle = `rgba(255,255,255,${.7 * (1 - pf)})`; c.beginPath(); c.arc(-4 + pf * 8, -50 - pf * 30, 5 + pf * 9, 0, Math.PI * 2); c.fill();
    } else if (type === "pipe") {
      c.fillStyle = "#8d96a8"; [-26, 0, 26].forEach(xx => c.fillRect(xx - 1.5, -22, 3, 22));
      c.strokeStyle = "#aab4c4"; c.lineWidth = 6; c.lineCap = "butt"; c.beginPath(); c.moveTo(-36, -24); c.lineTo(36, -24); c.stroke(); c.strokeStyle = "#c9d2de"; c.lineWidth = 2; c.beginPath(); c.moveTo(-36, -26); c.lineTo(36, -26); c.stroke();
      c.fillStyle = "#e8557a"; c.beginPath(); c.arc(10, -24, 5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#fff"; c.fillRect(8, -26, 4, 4);
    } else if (type === "round" || type === "autumn") {
      c.fillStyle = "#6d4f39"; c.fillRect(-2, -12, 4, 12);
      const cols = type === "autumn" ? [["#e9823a", "#d9572f"], ["#f2b33d", "#e08a2a"], ["#c9483a", "#a83a30"]][Math.floor(k * 3)] : ["#62ab66", "#4f945a"];
      c.fillStyle = cols[1]; c.beginPath(); c.arc(-8, -18, 9, 0, Math.PI * 2); c.arc(8, -18, 9, 0, Math.PI * 2); c.fill();
      c.fillStyle = cols[0]; c.beginPath(); c.arc(0, -25, 14, 0, Math.PI * 2); c.fill(); c.fillStyle = "rgba(255,255,255,.18)"; c.beginPath(); c.arc(-4, -30, 6, 0, Math.PI * 2); c.fill();
    } else if (type === "cow") {
      const chew = Math.sin(t * 3 + i) * 1.2;
      c.fillStyle = "#fbfbf6"; rr(c, -16, -22, 30, 15, 6); c.fill();
      c.fillStyle = "#2b2b2b"; c.beginPath(); c.ellipse(-6, -17, 5, 4, .3, 0, Math.PI * 2); c.ellipse(7, -14, 4, 3, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#3a3a3a"; [-13, -7, 6, 11].forEach(xx => c.fillRect(xx - 1.2, -8, 2.6, 8));
      c.save(); c.translate(15, -18 + chew); c.fillStyle = "#fbfbf6"; rr(c, -2, -4, 11, 10, 4); c.fill(); c.fillStyle = "#f1a7b0"; rr(c, 4, 1, 6, 5, 2); c.fill();
      c.fillStyle = "#c9b28a"; c.fillRect(-1, -7, 2, 4); c.fillRect(5, -7, 2, 4); c.fillStyle = "#2b2b2b"; c.fillRect(3, -2, 1.6, 1.6); c.restore();
      if (i % 4 === 0) { c.strokeStyle = P.lanyard; c.lineWidth = 1; c.beginPath(); c.moveTo(13, -18); c.lineTo(16, -11); c.stroke(); c.fillStyle = "#fff"; c.fillRect(14, -11, 5, 6); }
      const say = (t * .35 + k * 3) % 3;
      if (say < 1.3) { const msg = i % 4 === 0 ? "QA approved 🐄" : k > .5 ? "Muuh?" : "Muuuh!"; c.font = `800 8px ${FF}, system-ui`; const w = c.measureText(msg).width + 12;
        c.fillStyle = "rgba(255,255,255,.95)"; rr(c, 10, -46, w, 15, 7); c.fill(); c.beginPath(); c.moveTo(16, -32); c.lineTo(22, -32); c.lineTo(16, -26); c.fill(); text(c, msg, 10 + w / 2, -38.5, 8, "#111628", 800); }
    } else if (type === "maypole") {
      c.fillStyle = "#fff"; c.fillRect(-2.5, -96, 5, 96); c.fillStyle = "#3a78d0"; for (let j = 0; j < 12; j++) { c.save(); c.translate(0, -8 - j * 7.6); c.rotate(-.5); c.fillRect(-4, -1.6, 8, 3.2); c.restore(); }
      c.strokeStyle = "#3a8a4c"; c.lineWidth = 3; c.beginPath(); c.ellipse(0, -84, 14, 4, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#3a8a4c"; c.beginPath(); c.moveTo(-6, -96); c.lineTo(0, -112); c.lineTo(6, -96); c.fill();
      [[-1, -64, "🍺"], [1, -48, "🥨"]].forEach(([sd, yy, e]) => { c.fillStyle = "#fff"; rr(c, sd > 0 ? 3 : -17, yy - 6, 14, 12, 2); c.fill(); text(c, e, sd > 0 ? 10 : -10, yy, 8, "#111628", 400); });
    } else if (type === "sunflower") {
      c.strokeStyle = "#4f8a3a"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -34); c.stroke();
      c.save(); c.translate(0, -36); c.rotate(Math.sin(t * 1.5 + i) * .12); c.fillStyle = "#ffcd2e"; for (let j = 0; j < 10; j++) { c.rotate(Math.PI / 5); c.beginPath(); c.ellipse(0, -7, 2.6, 5, 0, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "#7a4b2a"; c.beginPath(); c.arc(0, 0, 4.4, 0, Math.PI * 2); c.fill(); c.restore();
    } else if (type === "chapel") {
      c.fillStyle = "#fbf7ee"; c.fillRect(-16, -26, 26, 26); c.fillRect(10, -44, 10, 44); c.fillStyle = "#b5674d"; c.beginPath(); c.moveTo(-19, -26); c.lineTo(-3, -38); c.lineTo(13, -26); c.fill();
      c.fillStyle = "#6f9f88"; c.beginPath(); c.ellipse(15, -46, 7, 8, 0, Math.PI, 0); c.fill(); c.beginPath(); c.ellipse(15, -53, 4, 5, 0, Math.PI, 0); c.fill(); c.fillRect(14.4, -62, 1.4, 5);
    } else if (type === "lamp") {
      c.fillStyle = "#3a3f5c"; c.fillRect(-1.6, -58, 3.2, 58); c.beginPath(); c.moveTo(-1.6, -58); c.quadraticCurveTo(0, -66, 10, -64); c.lineTo(10, -61); c.quadraticCurveTo(2, -62, 1.6, -56); c.fill();
      c.fillStyle = "#ffe9a8"; c.beginPath(); c.ellipse(10, -60, 4, 2.4, 0, 0, Math.PI * 2); c.fill(); lights.push([x + 10, y - 58, 34, "255,220,140"]);
    } else if (type === "hydrangea") {
      c.fillStyle = "#3f7d4a"; c.beginPath(); c.ellipse(0, -10, 22, 13, 0, 0, Math.PI * 2); c.fill();
      const cols = [["#7aa7ff", "#a9c4ff"], ["#c08bff", "#dcb9ff"], ["#ff9bc6", "#ffc4dd"]];
      for (let j = 0; j < 5; j++) { const [a, b] = cols[(i + j) % 3], fx = -15 + j * 7.5, fy = -18 - (j % 2) * 5;
        c.fillStyle = a; c.beginPath(); c.arc(fx, fy, 6.5, 0, Math.PI * 2); c.fill(); c.fillStyle = b; c.beginPath(); c.arc(fx - 1.6, fy - 1.6, 3, 0, Math.PI * 2); c.fill(); }
    } else if (type === "lighthouse") {
      c.fillStyle = "#f4f1ea"; c.beginPath(); c.moveTo(-9, 0); c.lineTo(-6, -62); c.lineTo(6, -62); c.lineTo(9, 0); c.fill();
      c.fillStyle = "#c7332f"; [[-8.4, -14], [-7.4, -34], [-6.5, -52]].forEach(([x, y]) => c.fillRect(x, y, -x * 2, 7));
      c.fillStyle = "#2a2f45"; c.fillRect(-7, -70, 14, 8); c.fillStyle = "#c7332f"; c.beginPath(); c.moveTo(-8, -70); c.lineTo(0, -78); c.lineTo(8, -70); c.fill();
      c.fillStyle = "#fff7c2"; c.fillRect(-4, -69, 8, 6);
      c.save(); c.globalAlpha = .28; c.fillStyle = "#fff7c2"; c.translate(0, -66); c.rotate(Math.sin(t * .9 + i) * .6); c.beginPath(); c.moveTo(0, 0); c.lineTo(120, -18); c.lineTo(120, 18); c.closePath(); c.fill(); c.restore();
    } else if (type === "building") {
      const h = 46 + k * 40, w = 34 + hash(i + 4) * 16;
      c.fillStyle = ["#e6cdb4", "#d8b9a4", "#cfd6e2", "#e9d8b6"][Math.floor(k * 4)]; c.fillRect(-w / 2, -h, w, h); c.fillStyle = "#9c5a44"; c.fillRect(-w / 2 - 2, -h - 5, w + 4, 5);
      for (let r = 0; r < Math.floor(h / 14); r++) for (let q = 0; q < Math.floor(w / 11); q++) { const lit = hash(i * 13 + r * 7 + q) > .45, wx = -w / 2 + 4 + q * 11, wy = -h + 6 + r * 14;
        c.fillStyle = lit ? "#ffd97a" : "rgba(60,70,100,.45)"; c.fillRect(wx, wy, 6, 8); if (lit) lights.push([x + wx + 3, y + wy + 4, 7, "255,210,120"]); }
    } else propJP(c, type, i, t, lights, x, y, k);
  }
  /* Japan hill-line props (origin at the foot, ~unit scale like the Korea props) */
  function propJP(c, type, i, t, lights, x, y, k) {
    if (type === "sakura") {
      c.strokeStyle = "#6d4f39"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-2, -14, 4, -24); c.moveTo(1, -12); c.lineTo(-9, -22); c.stroke();
      [["#ffc3d5", -10, -26, 11], ["#ffb0c8", 8, -30, 12], ["#ffd6e2", -1, -38, 11], ["#ff9fbe", 13, -22, 8], ["#ffd6e2", -16, -18, 7]].forEach(([col, xx, yy, r]) => { c.fillStyle = col; c.beginPath(); c.arc(xx, yy, r, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.arc(-4, -42, 4, 0, Math.PI * 2); c.fill();
    } else if (type === "pine") {
      c.strokeStyle = "#5b4030"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-6, -10, 8, -18, 0, -30); c.moveTo(1, -18); c.lineTo(14, -26); c.moveTo(-2, -24); c.lineTo(-14, -30); c.stroke();
      c.fillStyle = "#2f6a4a"; [[0, -34, 15, 6], [15, -28, 10, 4.6], [-15, -32, 10, 4.6], [3, -41, 9, 4]].forEach(([xx, yy, rx, ry]) => { c.beginPath(); c.ellipse(xx, yy, rx, ry, 0, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = "rgba(255,255,255,.12)"; c.beginPath(); c.ellipse(-2, -36, 8, 2, 0, 0, Math.PI * 2); c.fill();
    } else if (type === "vendingS") {
      c.fillStyle = i % 2 ? "#f4f6fa" : "#e23b4e"; rr(c, -9, -34, 18, 34, 2); c.fill(); c.fillStyle = "#dfe9f5"; c.fillRect(-7, -30, 14, 14);
      ["#e23b4e", "#2fb3a0", "#ffd166", "#4f8fe6"].forEach((col, j) => { c.fillStyle = col; c.fillRect(-6 + (j % 2) * 7, -29 + Math.floor(j / 2) * 7, 4, 5); });
      c.fillStyle = "#2a2f45"; c.fillRect(-6, -8, 12, 4); lights.push([x, y - 22, 26, "200,230,255"]);
    } else if (type === "office") {
      const h = 48 + k * 52, w = 26 + hash(i + 4) * 16;
      c.fillStyle = ["#9fb4cf", "#b8c6d8", "#8ea3c0", "#c9d3df"][Math.floor(k * 4)]; c.fillRect(-w / 2, -h, w, h); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(-w / 2, -h, 3, h);
      for (let r = 0; r < Math.floor(h / 9); r++) for (let q = 0; q < Math.floor(w / 7); q++) { const lit = hash(i * 13 + r * 7 + q) > .55, wx = -w / 2 + 3 + q * 7, wy = -h + 4 + r * 9;
        c.fillStyle = lit ? "#ffe3a0" : "rgba(40,60,100,.35)"; c.fillRect(wx, wy, 4, 5); if (lit && (r + q) % 3 === 0) lights.push([x + wx + 2, y + wy + 2, 6, "255,220,150"]); }
    } else if (type === "neon") {
      const h = 56 + k * 34, w = 30;
      c.fillStyle = "#2c2f4a"; c.fillRect(-w / 2, -h, w, h); c.fillStyle = "#3a3d5c"; c.fillRect(-w / 2, -h, w, 4);
      const cols = ["#ff4fa3", "#3fe0ff", "#ffd23f", "#7dff7a", "#ff7a3f"], fl = Math.sin(t * 17 + i * 3) > -.92 ? 1 : .35;
      [[-w / 2 - 4, -h + 8, 8, h * .62, cols[i % 5]], [4, -h + 12, 9, h * .4, cols[(i + 2) % 5]]].forEach(([sx, sy, sw, sh, col], j) => {
        c.fillStyle = "#1d2133"; rr(c, sx, sy, sw, sh, 2); c.fill(); c.strokeStyle = col; c.globalAlpha = j ? 1 : fl; c.lineWidth = 1.6; rr(c, sx + 1.5, sy + 1.5, sw - 3, sh - 3, 1.5); c.stroke();
        c.fillStyle = col; for (let q = 0; q < sh / 9 - 1; q++) c.fillRect(sx + sw / 2 - 1.6, sy + 5 + q * 9, 3.2, 4.4); c.globalAlpha = 1;
        lights.push([x + sx + sw / 2, y + sy + sh / 2, 30, col === "#ff4fa3" ? "255,80,170" : col === "#3fe0ff" ? "70,220,255" : col === "#ffd23f" ? "255,210,70" : col === "#7dff7a" ? "120,255,120" : "255,130,70"]);
      });
      c.fillStyle = "rgba(255,230,160,.5)"; for (let r = 0; r < 4; r++) c.fillRect(-6, -h + 16 + r * 12, 8, 5);
    } else if (type === "lanternP") {
      c.fillStyle = "#3a2a22"; c.fillRect(-1.4, -46, 2.8, 46); c.fillRect(-1.4, -46, 12, 2.4);
      const sw = Math.sin(t * 2 + i) * .08; c.save(); c.translate(9, -44); c.rotate(sw);
      c.fillStyle = "#1d2133"; c.fillRect(-4, 2, 8, 2); c.fillStyle = "#e4402b"; c.beginPath(); c.ellipse(0, 12, 7.5, 9.5, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(60,10,10,.35)"; c.lineWidth = .8; c.beginPath(); for (let j = 0; j < 4; j++) { c.moveTo(-7, 7 + j * 3.4); c.lineTo(7, 7 + j * 3.4); } c.stroke();
      c.fillStyle = "#1d2133"; c.fillRect(-4, 20.5, 8, 2); c.restore(); lights.push([x + 9, y - 32, 30, "255,150,90"]);
    } else if (type === "stoneL") {
      c.fillStyle = "#a6a9b0"; c.fillRect(-8, -4, 16, 4); c.fillRect(-3, -22, 6, 18); c.fillRect(-8, -26, 16, 4);
      c.fillStyle = "#8d9099"; c.fillRect(-6, -36, 12, 10); c.fillStyle = "#ffd98a"; c.fillRect(-3, -34, 6, 6); lights.push([x, y - 31, 18, "255,210,130"]);
      c.fillStyle = "#9a9da5"; c.beginPath(); c.moveTo(-12, -36); c.lineTo(0, -44); c.lineTo(12, -36); c.closePath(); c.fill(); c.fillRect(-1.6, -48, 3.2, 4);
    } else if (type === "koinobori") {
      c.fillStyle = "#c8ccd8"; c.fillRect(-1.4, -96, 2.8, 96);
      c.save(); c.translate(0, -98); c.rotate(t * 3); c.strokeStyle = "#d59a17"; c.lineWidth = 1.4; for (let j = 0; j < 4; j++) { c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(-5, 0); c.lineTo(5, 0); c.stroke(); } c.restore();
      [["#1d2133", "#ffd166", 0, 30], ["#e23b4e", "#fff", 18, 25], ["#3b62d8", "#fff", 34, 20]].forEach(([col, eye, dy, len], j) => {
        c.save(); c.translate(1, -90 + dy); c.fillStyle = col; c.beginPath(); c.moveTo(0, -5);
        for (let q = 0; q <= 8; q++) c.lineTo(q / 8 * len, -5 + Math.sin(t * 5 - q * .7 + j) * 2.2 * q / 8 + q / 8 * 1);
        c.lineTo(len + 4, Math.sin(t * 5 - 6 + j) * 2.2 - 3); c.lineTo(len + 1, Math.sin(t * 5 - 6 + j) * 2.2); c.lineTo(len + 4, Math.sin(t * 5 - 6 + j) * 2.2 + 3);
        for (let q = 8; q >= 0; q--) c.lineTo(q / 8 * len, 5 + Math.sin(t * 5 - q * .7 + j) * 2.2 * q / 8 - q / 8 * 1);
        c.closePath(); c.fill();
        c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = .8; for (let q = 1; q < 4; q++) { c.beginPath(); c.arc(len * q / 4, Math.sin(t * 5 - q * 1.6 + j) * 1.2, 2.4, -1.2, 1.2); c.stroke(); }
        c.fillStyle = "#fff"; c.beginPath(); c.arc(4, -.5, 2.6, 0, Math.PI * 2); c.fill(); c.fillStyle = "#1d2133"; c.beginPath(); c.arc(4.4, -.5, 1.2, 0, Math.PI * 2); c.fill();
        c.restore();
      });
    } else if (type === "deerP") {
      const bow = Math.max(0, Math.sin(t * 1.2 + i * 1.7)) ** 3;
      c.fillStyle = "#7a4f2e"; [-10, -6, 7, 11].forEach(xx => c.fillRect(xx - 1.2, -12, 2.4, 12));
      c.fillStyle = "#a8703f"; rr(c, -13, -22, 28, 12, 6); c.fill(); c.fillStyle = "#f6ead8"; [[-6, -17], [0, -19], [6, -17]].forEach(([xx, yy]) => { c.beginPath(); c.arc(xx, yy, 1.1, 0, Math.PI * 2); c.fill(); });
      c.save(); c.translate(12, -20); c.rotate(.2 + bow * 1.1); c.fillStyle = "#a8703f"; c.fillRect(-2.5, -12, 5, 12); c.translate(2, -14); rr(c, -3, -4, 11, 7, 3); c.fill();
      c.fillStyle = "#8a5a34"; c.beginPath(); c.ellipse(-2, -5, 1.6, 3.6, -.5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#111628"; c.fillRect(3, -2, 1.4, 1.4); c.fillRect(7, -1, 1.4, 1.4); c.restore();
      if (bow > .6 && i % 2) { c.fillStyle = "rgba(255,255,255,.95)"; rr(c, 6, -50, 28, 13, 6); c.fill(); text(c, "*bow*", 20, -43.5, 7, "#111628", 800); }
    } else if (type === "house") {
      c.fillStyle = "#efe6d6"; c.fillRect(-20, -20, 40, 20); c.fillStyle = "#6b4a33"; c.fillRect(-20, -20, 40, 3); for (let j = 0; j < 7; j++) c.fillRect(-18 + j * 6, -17, 1.6, 17);
      c.fillStyle = "#3d4250"; c.beginPath(); c.moveTo(-28, -19); c.quadraticCurveTo(-18, -22, -14, -32); c.lineTo(14, -32); c.quadraticCurveTo(18, -22, 28, -19); c.closePath(); c.fill();
      c.fillStyle = "#565c6c"; c.fillRect(-16, -34, 32, 3); c.fillStyle = "#2a5d9f"; rr(c, -6, -16, 12, 9, 1); c.fill(); c.fillStyle = "#fff"; c.fillRect(-.5, -16, 1, 9);
      if (k > .6) lights.push([x, y - 10, 16, "255,200,130"]);
    } else if (type === "bamboo") {
      for (let j = 0; j < 4; j++) { const bx = -12 + j * 8 + hash(i + j) * 3, h = 70 + hash(i * 3 + j) * 40, sw = Math.sin(t * 1.3 + j + i) * 3;
        c.strokeStyle = j % 2 ? "#6fae4a" : "#88c25c"; c.lineWidth = 3.4; c.lineCap = "butt"; c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(bx, -h / 2, bx + sw, -h); c.stroke();
        c.strokeStyle = "rgba(40,80,30,.5)"; c.lineWidth = 1; for (let q = 1; q < h / 14; q++) { const yy = -q * 14; c.beginPath(); c.moveTo(bx - 2, yy); c.lineTo(bx + 2 + sw * q * 14 / h, yy); c.stroke(); }
        c.fillStyle = "#79b84e"; c.save(); c.translate(bx + sw, -h); c.rotate(-.5 + sw * .05); c.beginPath(); c.ellipse(6, 0, 8, 2, 0, 0, Math.PI * 2); c.ellipse(-5, 4, 7, 1.8, .9, 0, Math.PI * 2); c.fill(); c.restore(); }
    } else if (type === "toriiP") {
      c.fillStyle = "#e0471f"; c.fillRect(-13, -36, 4, 36); c.fillRect(9, -36, 4, 36); c.fillRect(-16, -30, 32, 3.4);
      c.fillStyle = "#1d2133"; c.beginPath(); c.moveTo(-20, -38); c.quadraticCurveTo(0, -35, 20, -38); c.lineTo(19, -42); c.quadraticCurveTo(0, -39, -19, -42); c.closePath(); c.fill();
      c.fillStyle = "#e0471f"; c.fillRect(-17, -37, 34, 2.4); c.fillStyle = "#1d2133"; c.fillRect(-14, -3, 6, 3); c.fillRect(8, -3, 6, 3);
    } else if (type === "pole") {
      c.fillStyle = "#8d93a6"; c.fillRect(-1.6, -70, 3.2, 70); c.fillRect(-1.6, -66, 22, 2); c.fillRect(-1.6, -56, 16, 1.6);
      c.strokeStyle = "rgba(60,66,90,.55)"; c.lineWidth = .8; c.beginPath(); c.moveTo(-40, -64); c.quadraticCurveTo(-10, -60, 20, -64); c.moveTo(-40, -54); c.lineTo(40, -54); c.stroke();
    } else if (type === "paddy") {
      c.fillStyle = "#6e8f52"; c.fillRect(-34, -3, 68, 3); c.fillStyle = "rgba(170,210,240,.9)"; c.fillRect(-32, -6, 64, 3.4); c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(-20, -5, 14, 1);
      c.strokeStyle = "#7fbf4a"; c.lineWidth = 1.2; for (let j = 0; j < 9; j++) { c.beginPath(); c.moveTo(-28 + j * 7, -4); c.lineTo(-29 + j * 7, -10); c.moveTo(-28 + j * 7, -4); c.lineTo(-26 + j * 7, -9); c.stroke(); }
      if (k > .55) { c.fillStyle = "#efe6d6"; c.fillRect(14, -20, 18, 14); c.fillStyle = "#3d4250"; c.beginPath(); c.moveTo(10, -19); c.lineTo(23, -28); c.lineTo(36, -19); c.fill(); }
    } else if (type === "tea") {
      for (let j = 0; j < 3; j++) { c.fillStyle = j % 2 ? "#4f9a3a" : "#5fae46"; c.beginPath(); c.ellipse(-20 + j * 20, -6, 11, 8, 0, Math.PI, 0); c.fill(); c.fillStyle = "rgba(255,255,255,.12)"; c.beginPath(); c.ellipse(-22 + j * 20, -10, 5, 1.6, 0, 0, Math.PI * 2); c.fill(); }
    }
  }
  function hills(c, VWv, GYv, d, p, pal, t = 0) {
    pal = pal || palette(p);
    const off = d * .3; c.beginPath(); c.moveTo(-40, GYv + 4);
    for (let x = -40; x <= VWv + 40; x += 10) c.lineTo(x, GYv - 34 - 18 * ridge(x + off, 7.7));
    c.lineTo(VWv + 40, GYv + 4); c.closePath();
    const g = c.createLinearGradient(0, GYv - 60, 0, GYv); g.addColorStop(0, rgb(pal.hill)); g.addColorStop(1, rgb(pal.hill2)); c.fillStyle = g; c.fill();
    const lights = [], f = .55, sp = 72, o = d * f, first = Math.floor((o - 80) / sp);
    for (let i = first; i < first + VWv / sp + 4; i++) {
      if (hash(i) < .3) continue;
      // which level this prop belongs to: the progress at which it passes her
      const x = i * sp - o + hash(i + 3) * 36, pAt = clamp(odInv((i * sp - PX) / f) / TOTAL, 0, 1), L = LEVELS[levelAt(pAt)];
      const type = L.props[Math.floor(hash(i + 5) * L.props.length)], s = .75 + hash(i + 7) * .5;
      c.save(); c.translate(x, GYv - 4); c.scale(s, s); prop(c, type, i, t, lights, x, GYv - 4); c.restore();
    }
    return lights;
  }
  function ground(c, VWv, GYv, d, p, pal, yBot = 900, tf = null) {
    pal = pal || palette(p);
    const hill = tf && [-60, VWv * .25, VWv * .5, VWv * .75, VWv + 60].some(x => tf(x) > .1);
    if (!hill) tf = () => 0;
    const STEP = 8, xs = []; for (let x = -64; x <= VWv + 72; x += STEP) xs.push(x);
    const ys = xs.map(x => GYv - tf(x));
    const g = c.createLinearGradient(0, GYv - 80, 0, GYv + 200); g.addColorStop(0, rgb(pal.ground)); g.addColorStop(1, rgb(pal.ground.map(v => v * .82))); c.fillStyle = g;
    if (!hill) c.fillRect(-60, GYv, VWv + 120, yBot - GYv + 200);
    else { c.beginPath(); c.moveTo(xs[0], yBot + 200); xs.forEach((x, k) => c.lineTo(x, ys[k] + 8)); c.lineTo(xs[xs.length - 1], yBot + 200); c.closePath(); c.fill(); }
    const band = (dy, w, col) => { if (!hill) { c.fillStyle = col; c.fillRect(-60, GYv + dy - w / 2, VWv + 120, w); return; }
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = "butt"; c.lineJoin = "round"; c.beginPath(); xs.forEach((x, k) => k ? c.lineTo(x, ys[k] + dy) : c.moveTo(x, ys[k] + dy)); c.stroke(); };
    band(7, 18, rgb(pal.path)); band(-1, 2, "rgba(255,255,255,.35)"); band(15.5, 3, rgb(pal.path.map(v => v * .86)));
    const o = d % 46;
    if (!hill) { c.fillStyle = "rgba(255,255,255,.75)"; for (let x = -o - 46; x < VWv + 60; x += 46) c.fillRect(x, GYv + 6, 22, 2.4); }
    else { c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 2.4; for (let x = -o - 46; x < VWv + 60; x += 46) { c.beginPath(); c.moveTo(x, GYv - tf(x) + 7); c.lineTo(x + 22, GYv - tf(x + 22) + 7); c.stroke(); } }
    c.fillStyle = rgb(pal.ground.map(v => v * .85)); const o2 = d % 31; for (let x = -o2 - 31; x < VWv + 60; x += 31) { const k = hash(Math.floor((x + d) / 31)), yy = GYv - tf(x) * .5; c.beginPath(); c.moveTo(x, yy + 30 + k * 30); c.lineTo(x + 3, yy + 22 + k * 30); c.lineTo(x + 6, yy + 30 + k * 30); c.fill(); }
    const o3 = d % 157; for (let x = -o3 - 157; x < VWv + 160; x += 157) { const k = hash(Math.floor((x + d) / 157) + 50); if (k < .5) continue; const yy = GYv - tf(x) * .5; c.fillStyle = ["#ff8fab", "#ffd166", "#ffffff", "#b39cff"][Math.floor(k * 8) % 4]; for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(x + j * 6, yy + 40 + k * 26 + (j % 2) * 3, 2.2, 0, Math.PI * 2); c.fill(); } }
  }

  /* Azores backdrop: the Atlantic, volcanic islands and drifting fog, faded in by k */
  function azoresBack(c, VWv, GYv, d, t, k) {
    if (k <= .01) return;
    c.save(); c.globalAlpha = k;
    const sea = c.createLinearGradient(0, GYv - 70, 0, GYv); sea.addColorStop(0, "#5f8a96"); sea.addColorStop(1, "#2f5d6b"); c.fillStyle = sea; c.fillRect(-60, GYv - 70, VWv + 120, 74);
    c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1.2; for (let r = 0; r < 4; r++) { const yy = GYv - 62 + r * 15, off = (d * (.02 + r * .01) + t * 6) % 40; c.beginPath(); for (let x = -off; x < VWv + 40; x += 40) { c.moveTo(x, yy); c.quadraticCurveTo(x + 6, yy - 2, x + 12, yy); } c.stroke(); }
    const isle = (cx, w, h, col, crater) => { c.fillStyle = col; c.beginPath(); c.moveTo(cx - w, GYv - 56); c.quadraticCurveTo(cx - w * .35, GYv - 56 - h, cx - w * .14, GYv - 56 - h); c.lineTo(cx + w * .14, GYv - 56 - h); c.quadraticCurveTo(cx + w * .35, GYv - 56 - h, cx + w, GYv - 56); c.fill();
      if (crater) { c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.ellipse(cx, GYv - 58 - h, w * .2, 6, 0, 0, Math.PI * 2); c.fill(); } };
    const span = VWv + 900, ox = (x0, f) => ((x0 - d * f) % span + span) % span - 300;
    isle(ox(200, .05), 230, 130, "#4d6b63", true); isle(ox(760, .05), 170, 90, "#57766c", false); isle(ox(1250, .05), 280, 150, "#46625b", true);
    for (let i = 0; i < 4; i++) { const fx = ((i * 380 - d * .12 - t * 14) % (VWv + 600) + VWv + 600) % (VWv + 600) - 300, fy = GYv - 110 + i * 22;
      const g = c.createRadialGradient(fx, fy, 10, fx, fy, 220); g.addColorStop(0, "rgba(235,240,238,.55)"); g.addColorStop(1, "rgba(235,240,238,0)"); c.fillStyle = g; c.fillRect(fx - 220, fy - 60, 440, 120); }
    c.restore();
  }

  /* one sky gag per level, drifting across while that level plays */
  function skyGag(c, kind, x, t, her, me) {
    c.save(); c.translate(x, 0);
    if (kind === "glider") {
      const y = 92 + Math.sin(t * .8) * 8; c.fillStyle = "#e8557a"; c.beginPath(); c.ellipse(0, y - 24, 30, 9, 0, Math.PI, 0); c.fill(); c.fillStyle = "#ffd166"; c.beginPath(); c.ellipse(0, y - 24, 30, 9, 0, Math.PI * 1.35, Math.PI * 1.65); c.fill();
      c.strokeStyle = "rgba(40,46,70,.6)"; c.lineWidth = .8; c.beginPath(); c.moveTo(-28, y - 24); c.lineTo(0, y); c.lineTo(28, y - 24); c.stroke(); c.fillStyle = "#2f3650"; c.beginPath(); c.arc(0, y + 2, 3, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(40,46,70,.5)"; c.beginPath(); c.moveTo(0, y + 4); c.lineTo(-18, y + 10); c.stroke(); c.fillStyle = "#fff"; rr(c, -118, y + 3, 100, 15, 3); c.fill(); text(c, "OUT OF OFFICE ✈︎", -68, y + 10.5, 8, "#e8557a", 900);
    } else if (kind === "blimp") {
      const y = 70 + Math.sin(t * .6) * 5; c.fillStyle = "#c9d2de"; c.beginPath(); c.ellipse(0, y, 62, 20, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#3b62d8"; c.beginPath(); c.moveTo(52, y); c.lineTo(72, y - 16); c.lineTo(72, y + 16); c.fill();
      c.fillStyle = "#2f3650"; rr(c, -12, y + 18, 24, 7, 3); c.fill(); text(c, "AUDITOR ON SITE", 0, y, 9, "#3b62d8", 900);
      c.strokeStyle = "rgba(40,46,70,.5)"; c.beginPath(); c.moveTo(72, y); c.lineTo(96, y + 6); c.stroke(); c.fillStyle = "#fff"; rr(c, 96, y - 3, 150, 17, 3); c.fill(); text(c, "WHERE IS THE LOGBOOK?", 171, y + 5.5, 8, "#e23b4e", 900);
    } else if (kind === "balloon") {
      const y = 96 + Math.sin(t * .7) * 10; ["#e8557a", "#ffd166", "#e8557a", "#ffd166", "#e8557a"].forEach((col, j) => { c.fillStyle = col; c.beginPath(); c.ellipse(0, y - 30, 26 - j * 5.2, 30, 0, 0, Math.PI * 2); c.fill(); });
      c.strokeStyle = "rgba(60,40,30,.6)"; c.lineWidth = .8; c.beginPath(); c.moveTo(-14, y - 4); c.lineTo(-6, y + 12); c.moveTo(14, y - 4); c.lineTo(6, y + 12); c.stroke(); c.fillStyle = "#8a5a3c"; c.fillRect(-7, y + 12, 14, 10);
      c.fillStyle = "#fff"; rr(c, -40, y + 26, 80, 14, 3); c.fill(); text(c, "TRUCK STILL WAITING", 0, y + 33, 6.6, "#111628", 900);
    } else if (kind === "sata") {
      const y = 78 + Math.sin(t * 1.3) * 5, tilt = Math.sin(t * 2.1) * .08;
      c.save(); c.translate(0, y); c.rotate(tilt);
      c.fillStyle = "#f4f6f8"; rr(c, -30, -6, 60, 12, 6); c.fill(); c.fillStyle = "#1e6db5"; c.fillRect(-30, -1, 60, 3);
      c.fillStyle = "#e9eef4"; c.fillRect(-6, -2, 12, -16); c.fillRect(-6, 2, 12, 14); c.fillStyle = "#1e6db5"; c.beginPath(); c.moveTo(-30, -6); c.lineTo(-38, -18); c.lineTo(-24, -6); c.fill();
      [[-4, -16], [-4, 14]].forEach(([x, yy]) => { c.fillStyle = "#2a2f45"; c.fillRect(x, yy - 2, 4, 4); const pr = Math.abs(Math.sin(t * 38)) * 6 + 1; c.fillRect(x + 4, yy - pr, 1.4, pr * 2); });
      c.restore();
      c.strokeStyle = "rgba(240,244,240,.6)"; c.lineWidth = .8; c.beginPath(); c.moveTo(-30, y); c.lineTo(-50, y); c.stroke();
      c.fillStyle = "rgba(255,255,255,.95)"; rr(c, -232, y - 9, 182, 18, 3); c.fill(); text(c, "FLIGHT DELAYED · FOG 🌫️ · AGAIN", -141, y, 8.2, "#c7332f", 900);
    } else if (kind === "plane" || kind === "banner") {
      const night = kind === "banner", y = 64 + Math.sin(t * 1.1) * 4, blink = Math.floor(t * 2) % 2;
      c.fillStyle = night ? "#c9cde0" : "#f7f7fb"; rr(c, -22, y - 5, 44, 10, 5); c.fill(); c.fillStyle = night ? "#9aa0bc" : "#e8557a"; c.fillRect(-2, y - 14, 6, 28); c.fillRect(-20, y - 10, 4, 8);
      if (night) { c.fillStyle = blink ? "#ff4b5c" : "#4bff8a"; c.beginPath(); c.arc(1, y - 14, 2, 0, Math.PI * 2); c.fill(); }
      const pr = Math.abs(Math.sin(t * 40)) * 7 + 1; c.fillStyle = "#2f3650"; c.fillRect(23, y - pr, 2, pr * 2);
      c.strokeStyle = night ? "rgba(255,255,255,.4)" : "rgba(40,46,70,.45)"; c.lineWidth = .8; c.beginPath(); c.moveTo(-22, y); c.lineTo(-44, y); c.stroke();
      const msg = night ? `${her} ♥ MÜNCHEN` : "KEVIN IS COMING TOO 🎉", w = night ? 170 : 176;
      c.fillStyle = night ? "rgba(255,245,250,.95)" : "#fff"; rr(c, -44 - w, y - 8, w, 16, 3); c.fill(); text(c, msg, -44 - w / 2, y, 8.6, night ? "#e8557a" : "#2f6b3a", 900);
    } else skyGagJP(c, kind, t, her, me);
    c.restore();
  }
  /* a towed banner ending at x (or starting at x when left is set) */
  function banner(c, x, y, msg, col, bg = "#fff", size = 8.4, left = false) {
    c.font = `900 ${size}px ${FF}, system-ui`; const w = c.measureText(msg).width + 16, x0 = left ? x : x - w;
    c.fillStyle = bg; rr(c, x0, y - 8, w, 16, 3); c.fill(); text(c, msg, x0 + w / 2, y, size, col, 900); return w;
  }
  function skyGagJP(c, kind, t, her, me) {
    const tow = (x0, y, x1) => { c.strokeStyle = "rgba(40,46,70,.45)"; c.lineWidth = .8; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); };
    if (kind === "jetlag" || kind === "nightplane") {
      const night = kind === "nightplane", y = 66 + Math.sin(t * 1.1) * 4, blink = Math.floor(t * 2) % 2;
      c.fillStyle = night ? "#c9cde0" : "#f7f7fb"; rr(c, -24, y - 5, 48, 10, 5); c.fill(); c.fillStyle = night ? "#9aa0bc" : "#3b62d8"; c.fillRect(-2, y - 15, 7, 30); c.fillRect(-22, y - 11, 4, 9);
      c.fillStyle = "#e8557a"; c.fillRect(-20, y - 1, 40, 1.6);
      if (night) { c.fillStyle = blink ? "#ff4b5c" : "#4bff8a"; c.beginPath(); c.arc(1, y - 15, 2, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = night ? "rgba(255,255,255,.4)" : "rgba(40,46,70,.45)"; c.fillRect(-48, y - .4, 24, .8);
      banner(c, -48, y, night ? `${me} HAS BOTH PASSPORTS 🛂` : "BODY CLOCK: 23:55 😴", night ? "#e8557a" : "#3b62d8", night ? "rgba(255,245,250,.95)" : "#fff");
    } else if (kind === "drone") {
      const y = 84 + Math.sin(t * 1.7) * 6;
      c.fillStyle = "#2a2f45"; rr(c, -10, y - 4, 20, 8, 3); c.fill(); c.fillRect(-18, y - 6, 36, 2);
      [-18, 18].forEach(x => { c.fillStyle = "rgba(42,47,69,.5)"; c.beginPath(); c.ellipse(x, y - 7, 9 * Math.abs(Math.sin(t * 30 + x)) + 2, 1.4, 0, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = Math.floor(t * 3) % 2 ? "#45d07a" : "#e23b4e"; c.beginPath(); c.arc(0, y + 5, 1.6, 0, Math.PI * 2); c.fill();
      tow(-10, y, -30); banner(c, -30, y + 2, "TEAMS: “got a sec?” · 00:30 AT HOME", "#5b5fc7");
    } else if (kind === "kite") {
      const y = 150 + Math.sin(t * 1.4) * 8, a = Math.sin(t * 2) * .15;
      c.save(); c.translate(0, y); c.rotate(a); c.fillStyle = "#e8557a"; c.beginPath(); c.moveTo(0, -18); c.lineTo(13, 0); c.lineTo(0, 22); c.lineTo(-13, 0); c.closePath(); c.fill();
      c.fillStyle = "#ffd166"; c.beginPath(); c.moveTo(0, -18); c.lineTo(13, 0); c.lineTo(0, 0); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0, 22); c.lineTo(-13, 0); c.lineTo(0, 0); c.closePath(); c.fill();
      c.strokeStyle = "rgba(40,46,70,.55)"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 22); for (let k = 1; k < 6; k++) c.lineTo(Math.sin(t * 4 + k) * 4, 22 + k * 7); c.stroke(); c.restore();
      tow(-13, y, -30); banner(c, -30, y, "SEAT E = FUJI SIDE 🗻 · YOU: SEAT C", "#1d4fa3");
    } else if (kind === "adblimp") {
      const y = 78 + Math.sin(t * .6) * 5;
      c.fillStyle = "#2c2f4a"; c.beginPath(); c.ellipse(0, y, 66, 21, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#ff4fa3"; c.beginPath(); c.moveTo(56, y); c.lineTo(76, y - 16); c.lineTo(76, y + 16); c.fill();
      c.strokeStyle = "#3fe0ff"; c.lineWidth = 1.6; c.beginPath(); c.ellipse(0, y, 62, 17, 0, 0, Math.PI * 2); c.stroke();
      text(c, "TAKOYAKI · 8 PCS", 0, y, 9.4, Math.floor(t * 2) % 2 ? "#ffd23f" : "#fff", 900);
      c.fillStyle = "#1d2133"; rr(c, -12, y + 19, 24, 7, 3); c.fill();
      c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = .8; c.beginPath(); c.moveTo(76, y); c.lineTo(98, y + 6); c.stroke();
      banner(c, 98, y + 6, "OKONOMIYAKI OR TAKOYAKI? YES.", "#ff4fa3", "rgba(255,245,250,.95)", 8.4, true);
    } else if (kind === "carp") {
      const y = 82 + Math.sin(t * .9) * 8, L = 120;
      c.save(); c.translate(0, y); c.scale(-1, 1);
      c.fillStyle = "#e23b4e"; c.beginPath(); c.moveTo(0, -14);
      for (let q = 0; q <= 10; q++) c.lineTo(q / 10 * L, -14 + q * .6 + Math.sin(t * 4 - q * .6) * 4 * q / 10);
      c.lineTo(L + 16, -12 + Math.sin(t * 4 - 6) * 4); c.lineTo(L + 6, Math.sin(t * 4 - 6) * 4); c.lineTo(L + 16, 12 + Math.sin(t * 4 - 6) * 4);
      for (let q = 10; q >= 0; q--) c.lineTo(q / 10 * L, 14 - q * .6 + Math.sin(t * 4 - q * .6) * 4 * q / 10);
      c.closePath(); c.fill();
      c.strokeStyle = "rgba(255,255,255,.45)"; c.lineWidth = 1.4; for (let q = 1; q < 7; q++) { c.beginPath(); c.arc(L * q / 7 + 6, Math.sin(t * 4 - q) * 2.4, 6, -1.2, 1.2); c.stroke(); }
      c.fillStyle = "#fff"; c.beginPath(); c.arc(10, -2, 7, 0, Math.PI * 2); c.fill(); c.fillStyle = "#1d2133"; c.beginPath(); c.arc(9, -2, 3.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#ffd166"; c.beginPath(); c.ellipse(0, 0, 3, 14, 0, 0, Math.PI * 2); c.fill();
      c.restore();
      banner(c, -L - 24, y, "OUT OF OFFICE: CHILDREN'S DAY 🎏", "#e23b4e");
    } else if (kind === "paperplane") {
      const y = 92 + Math.sin(t * 2.2) * 10, r = Math.sin(t * 2.2 + 1) * .18;
      c.strokeStyle = "rgba(40,46,70,.35)"; c.lineWidth = 1; c.setLineDash([4, 5]); c.beginPath(); c.moveTo(-10, y); for (let k = 1; k < 8; k++) c.lineTo(-10 - k * 14, y + Math.sin(t * 2.2 - k * .5) * 10); c.stroke(); c.setLineDash([]);
      c.save(); c.translate(0, y); c.rotate(r); c.fillStyle = "#fffbe0"; c.beginPath(); c.moveTo(22, 0); c.lineTo(-14, -9); c.lineTo(-6, 0); c.lineTo(-14, 10); c.closePath(); c.fill();
      c.fillStyle = "#e9e1bd"; c.beginPath(); c.moveTo(22, 0); c.lineTo(-6, 0); c.lineTo(-14, 10); c.closePath(); c.fill(); c.fillStyle = "#c7283b"; c.beginPath(); c.arc(-2, -3, 2.4, 0, Math.PI * 2); c.fill(); c.restore();
      banner(c, -120, y + 10, "THE VOLLMACHT (ORIGINAL), FLYING AWAY", "#c7283b");
    } else if (kind === "umbrellafly") {
      const y = 74 + Math.sin(t * 1.6) * 12; c.save(); c.translate(0, y); c.rotate(t * 1.5);
      c.strokeStyle = "#5b6178"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -16); c.lineTo(0, 16); c.arc(-3, 16, 3, 0, Math.PI); c.stroke();
      c.fillStyle = "rgba(225,235,245,.75)"; c.beginPath(); c.moveTo(0, -16); c.lineTo(-18, -30); c.quadraticCurveTo(0, -24, 18, -30); c.closePath(); c.fill();
      c.strokeStyle = "rgba(120,140,170,.8)"; c.lineWidth = .8; [-18, -9, 0, 9, 18].forEach(x => { c.beginPath(); c.moveTo(0, -16); c.lineTo(x, -29 + Math.abs(x) * .05); c.stroke(); }); c.restore();
      banner(c, -34, y, "¥500 UMBRELLA · R.I.P. ☂️", "#3b62d8");
    }
  }

  /* landmarks along the way: x = PX + (p·TOTAL − dist)·f + off */
  function post(c, h) { c.fillStyle = "#8d93a6"; c.fillRect(-2, -h, 4, h); }
  function signBoard(c, w, h, y, bg, border, lines) {
    c.fillStyle = bg; rr(c, -w / 2, y, w, h, 4); c.fill(); c.strokeStyle = border; c.lineWidth = 2.4; rr(c, -w / 2 + 3, y + 3, w - 6, h - 6, 3); c.stroke();
    lines.forEach(([s, dy, sz, col]) => text(c, s, 0, y + dy, sz, col, 800));
  }
  const LANDMARKS_KR = [
    { p: 0, f: .45, off: -40, draw(c) {
      [["#f3d9a6", -110, 70], ["#e7b9a8", -74, 80], ["#efe2c8", -30, 92], ["#cfe0c3", 18, 74], ["#f0c9a1", 52, 66]].forEach(([col, x, h]) => { c.fillStyle = col; c.fillRect(x, -h, 36, h); c.fillStyle = "#a35b44"; c.beginPath(); c.moveTo(x - 3, -h); c.lineTo(x + 18, -h - 14); c.lineTo(x + 39, -h); c.fill(); c.fillStyle = "rgba(60,70,100,.35)"; for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) c.fillRect(x + 6 + k * 16, -h + 12 + r * 20, 8, 10); });
      c.fillStyle = "#e6d3ae"; c.fillRect(-25, -66, 26, 34); c.fillStyle = "#8a5a3c"; c.fillRect(-25, -50, 26, 3); c.fillStyle = "rgba(60,70,100,.4)"; c.fillRect(-20, -62, 6, 9); c.fillRect(-10, -62, 6, 9); c.fillRect(-20, -44, 6, 9); c.fillRect(-10, -44, 6, 9);
      c.fillStyle = "#e0a826"; c.beginPath(); c.moveTo(-29, -66); c.lineTo(-19, -86); c.lineTo(-5, -86); c.lineTo(5, -66); c.closePath(); c.fill();
      c.strokeStyle = "#b9831a"; c.lineWidth = 1; for (let i = 1; i < 4; i++) { const y = -66 - i * 5, k = i * 5 / 20 * 10; c.beginPath(); c.moveTo(-29 + k, y); c.lineTo(5 - k, y); c.stroke(); }
      c.fillStyle = "rgba(255,240,170,.8)"; c.fillRect(-17, -84, 3, 16);
      text(c, "Goldenes Dachl", -12, -100, 9, "rgba(40,46,70,.7)", 700); } },
    { p: 0, f: 1, off: -120, draw(c) { post(c, 56); signBoard(c, 92, 34, -86, "#fff", "#d7263d", [["INNSBRUCK", 13, 11, "#d7263d"], ["start · Tirol", 25, 7, "#4b5270"]]); } },
    { p: .1, f: .45, off: 0, draw(c, t) {
      c.fillStyle = "#e9edf5"; c.fillRect(-90, -64, 180, 64); c.fillStyle = "#3b62d8"; c.fillRect(-90, -20, 180, 5);
      c.fillStyle = "rgba(80,110,170,.45)"; for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++) c.fillRect(-82 + k * 19, -56 + r * 18, 12, 10);
      c.fillStyle = "#d5dbe8"; c.fillRect(54, -104, 14, 40);
      for (let i = 0; i < 3; i++) { const k = (t * .4 + i / 3) % 1; c.fillStyle = `rgba(255,255,255,${.8 * (1 - k)})`; c.beginPath(); c.arc(61 + k * 14, -110 - k * 40, 6 + k * 10, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "#fff"; rr(c, -58, -88, 94, 22, 6); c.fill(); text(c, "🧪 QA · Release", -11, -77, 10, "#3b62d8", 900);
      text(c, "open Mon–Sun (apparently)", 0, 10, 8, "rgba(40,46,70,.7)", 700); } },
    { p: .27, f: 1, off: 0, draw(c) { post(c, 60); c.fillStyle = "#8d93a6"; c.fillRect(-40, -60, 4, 60); signBoard(c, 104, 36, -96, "#2457c5", "#fff", [["München", 15, 12, "#fff"], ["120 km", 27, 9, "#fff"]]); } },
    { p: .35, f: .4, off: 0, draw(c) {
      c.fillStyle = "#7cb56b"; c.beginPath(); c.ellipse(0, 0, 130, 70, 0, Math.PI, 0); c.fill();
      c.fillStyle = "#e7e1d2"; c.fillRect(-60, -86, 120, 22); c.fillRect(-14, -118, 30, 54); c.beginPath(); c.arc(1, -118, 15, Math.PI, 0); c.fill();
      c.fillStyle = "#b9b2a0"; for (let i = 0; i < 8; i++) c.fillRect(-60 + i * 16, -92, 8, 6);
      text(c, "Festung Kufstein", 0, -136, 9, "rgba(40,46,70,.7)", 700); } },
    { p: .474, f: 1, off: 0, draw(c) { post(c, 58); signBoard(c, 112, 38, -98, "#fff", "#1d6b3a", [["AÇORES 🌋", 15, 12, "#1d6b3a"], ["wrong turn · welcome!", 28, 7, "#4b5270"]]); } },
    { p: .56, f: .42, off: 0, draw(c) {
      c.fillStyle = "#3f6f57"; c.beginPath(); c.moveTo(-170, 0); c.quadraticCurveTo(-120, -96, -60, -104); c.lineTo(60, -104); c.quadraticCurveTo(120, -96, 170, 0); c.fill();
      c.fillStyle = "#2f8fa3"; c.beginPath(); c.ellipse(-28, -98, 30, 5, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#4f9a6a"; c.beginPath(); c.ellipse(28, -98, 30, 5, 0, 0, Math.PI * 2); c.fill();
      text(c, "Sete Cidades · one lake blue, one green", 0, -122, 9, "rgba(240,244,240,.85)", 700); } },
    { p: .642, f: 1, off: 0, draw(c) {
      post(c, 58); c.fillStyle = "#1f49b6"; rr(c, -46, -102, 92, 46, 5); c.fill();
      c.fillStyle = "#ffcc00"; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.beginPath(); c.arc(Math.cos(a) * 11, -86 + Math.sin(a) * 11, 1.6, 0, Math.PI * 2); c.fill(); }
      text(c, "DEUTSCHLAND", 0, -66, 9, "#fff", 900); text(c, "Freistaat Bayern", 0, -48, 7, "#2f3650", 700); } },
    { p: .7, f: 1, off: 0, draw(c) { post(c, 60); c.fillStyle = "#8d93a6"; c.fillRect(-40, -60, 4, 60); signBoard(c, 104, 36, -96, "#2457c5", "#fff", [["München", 15, 12, "#fff"], ["60 km", 27, 9, "#fff"]]); } },
    { p: .76, f: 1, off: 0, draw(c) { post(c, 50); signBoard(c, 98, 34, -84, "#ffd400", "#111628", [["Rosenheim", 14, 11.5, "#111628"], ["Landkreis Rosenheim", 25, 6, "#111628"]]); } },
    { p: .9, f: 1, off: 0, draw(c) { post(c, 60); c.fillStyle = "#8d93a6"; c.fillRect(-40, -60, 4, 60); signBoard(c, 104, 36, -96, "#2457c5", "#fff", [["München", 15, 12, "#fff"], ["16 km", 27, 9, "#fff"]]); } },
    { p: 1, f: .45, off: 170, draw(c) {
      [["#e7cfb6", -150, 54], ["#efe2c8", -110, 64], ["#e2c3a8", 80, 58], ["#f3d9a6", 116, 48]].forEach(([col, x, h]) => { c.fillStyle = col; c.fillRect(x, -h, 38, h); c.fillStyle = "#b5674d"; c.fillRect(x - 2, -h - 6, 42, 6); });
      c.fillStyle = "#b5674d"; c.fillRect(-70, -70, 140, 70); c.beginPath(); c.moveTo(-74, -70); c.lineTo(0, -112); c.lineTo(74, -70); c.fill();
      [-38, 38].forEach(x => { c.fillStyle = "#c27358"; c.fillRect(x - 15, -170, 30, 170); c.fillStyle = "#6f9f88"; c.beginPath(); c.ellipse(x, -172, 17, 20, 0, Math.PI, 0); c.fill(); c.beginPath(); c.ellipse(x, -186, 10, 14, 0, Math.PI, 0); c.fill(); c.fillRect(x - 1, -206, 2, 10);
        c.fillStyle = "rgba(60,30,20,.35)"; c.fillRect(x - 5, -150, 10, 18); c.fillRect(x - 5, -110, 10, 18); });
      text(c, "Frauenkirche", 0, -222, 9, "rgba(40,46,70,.7)", 700); } },
    { p: 1, f: 1, off: -60, draw(c) { post(c, 50); signBoard(c, 98, 34, -84, "#ffd400", "#111628", [["München", 15, 12.5, "#111628"], ["Landeshauptstadt", 25, 6, "#111628"]]); } }
  ];
  /* Japan landmarks. back: drawn right behind the mountains (Fuji), f < 1 ones scroll with the (train-boosted) scenery */
  function stationSign(c, name, sub, line) {
    c.fillStyle = "#8d93a6"; c.fillRect(-36, -58, 3, 58); c.fillRect(33, -58, 3, 58);
    c.fillStyle = "#fff"; rr(c, -48, -96, 96, 40, 4); c.fill(); c.strokeStyle = "rgba(17,22,40,.25)"; c.lineWidth = 1; c.stroke();
    c.fillStyle = line; c.fillRect(-48, -66, 96, 6); text(c, name, 0, -84, 12.5, "#111628", 900); text(c, sub, 0, -71, 6.6, "#3e4c60", 700);
  }
  function glow(c, x, y, r, col, a) { const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  const LANDMARKS_JP = [
    { p: 0, f: .45, off: -40, draw(c, t) {
      c.fillStyle = "#c9d6e6"; c.fillRect(-150, -46, 250, 46); c.fillStyle = "#e9eef5"; c.beginPath(); c.moveTo(-160, -46); c.quadraticCurveTo(-25, -72, 110, -46); c.closePath(); c.fill();
      c.fillStyle = "rgba(80,120,180,.45)"; for (let k = 0; k < 12; k++) c.fillRect(-142 + k * 20, -38, 14, 26);
      c.fillStyle = "#dfe5ee"; c.fillRect(124, -118, 10, 118); c.fillStyle = "#c9d6e6"; c.beginPath(); c.moveTo(116, -118); c.lineTo(142, -118); c.lineTo(138, -134); c.lineTo(120, -134); c.closePath(); c.fill();
      c.fillStyle = "rgba(80,120,180,.6)"; c.fillRect(121, -131, 16, 9); c.fillStyle = Math.floor(t * 2) % 2 ? "#ff4b5c" : "#ffb3bc"; c.beginPath(); c.arc(129, -138, 2, 0, Math.PI * 2); c.fill();
      text(c, "Haneda · arrivals, 06:55", -25, -84, 9, "rgba(40,46,70,.7)", 700); } },
    { p: 0, f: 1, off: -120, draw(c) { post(c, 56); signBoard(c, 100, 34, -86, "#0b5fb0", "#fff", [["HANEDA ✈︎", 13, 11, "#fff"], ["Arrivals · welcome to Japan", 25, 6.4, "#dfe9ff"]]); } },
    { p: .1, f: 1, off: 0, draw(c) { stationSign(c, "SHIBUYA", "JY20 · Yamanote line", "#3aa34a"); } },
    { p: .17, f: .45, off: 0, draw(c, t) {
      c.fillStyle = "#b9c4d6"; c.fillRect(-130, -150, 80, 150); c.fillStyle = "#cfd8e6"; c.fillRect(0, -124, 96, 124); c.fillStyle = "#a7b3c8"; c.fillRect(-50, -90, 50, 90);
      const scr = (x, y, w, h, i) => { c.fillStyle = "#1d2133"; c.fillRect(x - 3, y - 3, w + 6, h + 6); const hue = (t * 40 + i * 120) % 360; c.fillStyle = `hsl(${hue},70%,58%)`; c.fillRect(x, y, w, h);
        c.fillStyle = "rgba(255,255,255,.85)"; text(c, ["QUICK SYNC?", "🙇 SUMIMASEN", "OOO ✈︎"][Math.floor(t / 2.5 + i) % 3], x + w / 2, y + h / 2, 8, "#fff", 900); };
      scr(-124, -138, 68, 40, 0); scr(8, -112, 80, 46, 1);
      c.fillStyle = "rgba(60,70,100,.3)"; for (let r = 0; r < 5; r++) for (let k = 0; k < 4; k++) c.fillRect(-124 + k * 18, -90 + r * 16, 10, 8);
      text(c, "Shibuya crossing", -20, -164, 9, "rgba(40,46,70,.7)", 700); } },
    { p: .2, f: 1, off: 0, draw(c, t) {
      c.fillStyle = "#9aa0ad"; rr(c, -16, -22, 32, 22, 2); c.fill(); c.fillStyle = "#b8bdc8"; c.fillRect(-18, -24, 36, 4);
      c.fillStyle = "#7c6a52"; c.beginPath(); c.ellipse(-2, -34, 12, 9, 0, 0, Math.PI * 2); c.fill(); c.fillRect(-12, -36, 4, 12); c.fillRect(4, -34, 4, 10);
      c.beginPath(); c.arc(10, -46, 7, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(6, -51); c.lineTo(8, -58); c.lineTo(11, -52); c.fill(); c.beginPath(); c.moveTo(12, -52); c.lineTo(15, -58); c.lineTo(16, -50); c.fill();
      c.fillRect(13, -46, 8, 5); c.fillStyle = "#3a2a1d"; c.beginPath(); c.arc(20, -44, 1.6, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#7c6a52"; c.lineWidth = 4; c.beginPath(); c.arc(-14, -40, 5, Math.PI * .5, Math.PI * 1.9); c.stroke();
      c.fillStyle = "rgba(255,255,255,.95)"; rr(c, -40, -82, 80, 16, 8); c.fill(); text(c, "Hachikō · also waiting", 0, -74, 7.4, "#111628", 800); } },
    { p: .243, f: 1, off: -40, draw(c, t) {
      c.fillStyle = "#8d93a6"; c.fillRect(-2, -60, 4, 60);
      c.fillStyle = "#1d2133"; rr(c, -56, -100, 112, 42, 4); c.fill(); c.fillStyle = "#2a2f45"; c.fillRect(-52, -80, 104, 1);
      text(c, "NOZOMI 21 ▸ Shin-Osaka", 0, -89, 8.6, "#ffd23f", 900); text(c, Math.floor(t * 1.5) % 2 ? "Car 7 · Seat E 🗻" : "Departs 08:00:00", 0, -69, 7.6, "#fff", 800); } },
    { p: .315, f: .1, off: 0, back: 1, draw(c) {
      const g = c.createLinearGradient(0, -160, 0, 0); g.addColorStop(0, "#5d7bb0"); g.addColorStop(1, "#9fb6d8"); c.fillStyle = g;
      c.beginPath(); c.moveTo(-320, 4); c.quadraticCurveTo(-120, -90, -30, -160); c.lineTo(30, -160); c.quadraticCurveTo(120, -90, 320, 4); c.closePath(); c.fill();
      c.fillStyle = "#fbfdff"; c.beginPath(); c.moveTo(-30, -160); c.lineTo(30, -160); c.quadraticCurveTo(52, -142, 72, -118);
      [[58, -112], [44, -122], [30, -108], [14, -120], [0, -104], [-14, -119], [-30, -106], [-46, -121], [-62, -113]].forEach(([x, y]) => c.lineTo(x, y));
      c.quadraticCurveTo(-52, -142, -30, -160); c.closePath(); c.fill();
      c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(-120, -40, 120, 10, -.12, 0, Math.PI * 2); c.fill();
      text(c, "Fuji-san · seat E side", 0, -176, 9, "rgba(40,46,70,.75)", 700); } },
    { p: .388, f: 1, off: 0, draw(c) { stationSign(c, "SHIN-OSAKA", "Nozomi · arrived on time (to the second)", "#e8442e"); } },
    { p: .45, f: .45, off: 0, draw(c, t) {
      c.fillStyle = "#2c2f4a"; c.fillRect(-190, -120, 120, 120); c.fillStyle = "#353a5c"; c.fillRect(-70, -150, 90, 150); c.fillStyle = "#2a2d48"; c.fillRect(20, -110, 130, 110);
      c.save(); c.globalCompositeOperation = "lighter"; glow(c, -130, -90, 90, "255,90,70", .35); glow(c, 85, -80, 90, "80,170,255", .3); glow(c, -25, -120, 70, "255,80,170", .3); c.restore();
      // the crab on its sign, legs waving
      c.save(); c.translate(-130, -92); const sw = Math.sin(t * 3);
      c.strokeStyle = "#e4472f"; c.lineWidth = 5; c.lineCap = "round";
      for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 3; k++) { const a = Math.sin(t * 3 + k + (s > 0 ? 1.5 : 0)) * .3; c.beginPath(); c.moveTo(s * 18, 4 + k * 5); c.lineTo(s * (40 + k * 6), -8 + k * 9 + a * 20); c.lineTo(s * (50 + k * 4), 14 + k * 6); c.stroke(); }
      c.fillStyle = "#ff5a3c"; c.beginPath(); c.ellipse(0, 6, 34, 20, 0, 0, Math.PI * 2); c.fill();
      for (let s = -1; s <= 1; s += 2) { c.save(); c.translate(s * 30, -18); c.rotate(s * (.4 + sw * .15)); c.fillStyle = "#ff5a3c"; c.beginPath(); c.ellipse(0, -10, 10, 16, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = "#2c2f4a"; c.beginPath(); c.moveTo(0, -26); c.lineTo(-3, -12); c.lineTo(3, -12); c.fill(); c.restore(); }
      c.fillStyle = "#fff"; c.beginPath(); c.arc(-8, -12, 5, 0, Math.PI * 2); c.arc(8, -12, 5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#111628"; c.beginPath(); c.arc(-7, -12, 2.4, 0, Math.PI * 2); c.arc(9, -12, 2.4, 0, Math.PI * 2); c.fill();
      c.restore();
      // the running-man billboard (original drawing): arms up, one knee high, forever crossing a finish line
      c.fillStyle = "#1d2133"; c.fillRect(32, -106, 104, 84); c.fillStyle = "#2f7fe0"; c.fillRect(36, -102, 96, 76);
      c.save(); c.globalAlpha = .9 + .1 * Math.sin(t * 9); c.translate(84, -48); c.strokeStyle = "#fff"; c.lineWidth = 5; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath(); c.moveTo(0, -10); c.lineTo(0, 10); c.moveTo(0, -6); c.lineTo(-14, -24); c.moveTo(0, -6); c.lineTo(14, -24); c.moveTo(0, 10); c.lineTo(-12, 24); c.moveTo(0, 10); c.lineTo(10, 12); c.lineTo(14, 26); c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(0, -18, 5.5, 0, Math.PI * 2); c.fill(); c.restore();
      c.strokeStyle = "#ffd23f"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(44, -40); c.lineTo(124, -40); c.stroke();
      c.fillStyle = "rgba(255,230,160,.55)"; for (let r = 0; r < 6; r++) for (let k = 0; k < 3; k++) if ((r + k) % 2) c.fillRect(-62 + k * 26, -140 + r * 20, 12, 9);
      text(c, "Dōtonbori", -20, -168, 9, "rgba(255,240,250,.85)", 700); } },
    { p: .505, f: 1, off: 0, draw(c) { stationSign(c, "HIMEJI", "5 May · Children's Day (public holiday)", "#e8442e"); } },
    { p: .57, f: .4, off: 0, draw(c) {
      c.fillStyle = "#8f949f"; c.beginPath(); c.moveTo(-110, 0); c.lineTo(-84, -40); c.lineTo(84, -40); c.lineTo(110, 0); c.fill();
      const tier = (y, w, h) => { c.fillStyle = "#fbfaf6"; c.fillRect(-w / 2, y - h, w, h); c.fillStyle = "#59606e"; c.beginPath(); c.moveTo(-w / 2 - 14, y - h + 2); c.quadraticCurveTo(-w / 2, y - h - 2, -w / 2 + 6, y - h - 9); c.lineTo(w / 2 - 6, y - h - 9); c.quadraticCurveTo(w / 2, y - h - 2, w / 2 + 14, y - h + 2); c.closePath(); c.fill();
        c.fillStyle = "rgba(60,70,100,.35)"; for (let k = 0; k < Math.floor(w / 18); k++) c.fillRect(-w / 2 + 6 + k * 18, y - h + 6, 6, 6); };
      tier(-40, 150, 30); tier(-79, 124, 26); tier(-114, 98, 24); tier(-147, 74, 22); tier(-178, 52, 20);
      c.fillStyle = "#59606e"; c.beginPath(); c.moveTo(-18, -198); c.lineTo(0, -214); c.lineTo(18, -198); c.fill();
      c.fillStyle = "#fbfaf6"; [[-40, -106], [32, -141]].forEach(([x, y]) => { c.beginPath(); c.moveTo(x - 12, y); c.lineTo(x, y - 12); c.lineTo(x + 12, y); c.fill(); });
      c.fillStyle = "#d59a17"; c.fillRect(-21, -201, 4, 4); c.fillRect(17, -201, 4, 4);
      text(c, "Himeji Castle · the White Heron", 0, -230, 9, "rgba(40,46,70,.7)", 700); } },
    { p: .628, f: 1, off: 0, draw(c) {
      post(c, 60); c.save(); c.translate(0, -84); c.rotate(Math.PI / 4); c.fillStyle = "#ffd400"; rr(c, -22, -22, 44, 44, 4); c.fill(); c.strokeStyle = "#111628"; c.lineWidth = 2.4; rr(c, -18, -18, 36, 36, 3); c.stroke(); c.restore();
      c.fillStyle = "#111628"; c.save(); c.translate(-2, -84); rr(c, -10, -2, 18, 8, 4); c.fill(); [-8, -4, 4, 7].forEach(x => c.fillRect(x, 4, 2, 8)); c.fillRect(6, -10, 3, 10); rr(c, 6, -13, 9, 5, 2); c.fill(); c.fillRect(7, -17, 1.6, 4); c.restore();
      c.fillStyle = "#fff"; rr(c, -30, -48, 60, 14, 3); c.fill(); text(c, "DEER · they bow", 0, -41, 7, "#111628", 900); } },
    { p: .68, f: .42, off: 0, draw(c) {
      c.fillStyle = "#b5b0a4"; c.fillRect(-150, -18, 300, 18);
      c.fillStyle = "#8a5a3c"; c.fillRect(-120, -78, 240, 60); c.fillStyle = "#f2ead8"; for (let k = 0; k < 7; k++) c.fillRect(-114 + k * 34, -70, 26, 46);
      c.fillStyle = "#3d4250"; c.beginPath(); c.moveTo(-160, -76); c.quadraticCurveTo(-120, -84, -110, -104); c.lineTo(110, -104); c.quadraticCurveTo(120, -84, 160, -76); c.closePath(); c.fill();
      c.fillStyle = "#8a5a3c"; c.fillRect(-96, -124, 192, 20);
      c.fillStyle = "#3d4250"; c.beginPath(); c.moveTo(-140, -122); c.quadraticCurveTo(-100, -128, -86, -156); c.lineTo(86, -156); c.quadraticCurveTo(100, -128, 140, -122); c.closePath(); c.fill();
      c.fillStyle = "#d59a17"; c.beginPath(); c.ellipse(-80, -162, 6, 9, -.4, 0, Math.PI * 2); c.ellipse(80, -162, 6, 9, .4, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#f2ead8"; rr(c, -24, -122, 48, 16, 8); c.fill();
      text(c, "Tōdai-ji · the Great Buddha is inside", 0, -180, 9, "rgba(40,46,70,.7)", 700); } },
    { p: .745, f: 1, off: 0, draw(c) { stationSign(c, "KYOTO", "Gion · Higashiyama · Fushimi Inari", "#7a3fa0"); } },
    { p: .772, f: .45, off: 0, draw(c, t) {
      c.fillStyle = "#b5b0a4"; c.fillRect(-36, -10, 72, 10);
      for (let k = 0; k < 5; k++) { const y = -10 - k * 34, w = 44 - k * 5;
        c.fillStyle = "#8a3b2a"; c.fillRect(-w / 2, y - 24, w, 24); c.fillStyle = "#f2ead8"; c.fillRect(-w / 2 + 6, y - 18, w - 12, 10);
        c.fillStyle = "#3d4250"; c.beginPath(); c.moveTo(-w / 2 - 22, y - 22); c.quadraticCurveTo(-w / 2 - 4, y - 24, -w / 2 + 2, y - 32); c.lineTo(w / 2 - 2, y - 32); c.quadraticCurveTo(w / 2 + 4, y - 24, w / 2 + 22, y - 22); c.closePath(); c.fill(); }
      c.fillStyle = "#b08a3a"; c.fillRect(-1.6, -222, 3.2, 44); for (let k = 0; k < 6; k++) c.fillRect(-5, -214 + k * 6, 10, 2);
      c.save(); c.globalCompositeOperation = "lighter"; glow(c, 0, -60, 70, "255,170,90", .18); c.restore();
      text(c, "Yasaka pagoda", 0, -236, 9, "rgba(255,240,230,.85)", 700); } },
    { p: .78, f: 1, off: 0, draw(c) { post(c, 58); signBoard(c, 116, 38, -98, "#fff", "#e0471f", [["FUSHIMI INARI ⛩", 15, 11, "#e0471f"], ["gates ahead: 1,000 (of 10,000)", 28, 6.4, "#4b5270"]]); } },
    { p: .885, f: 1, off: 0, draw(c) { post(c, 60); c.fillStyle = "#8d93a6"; c.fillRect(-40, -60, 4, 60); signBoard(c, 112, 36, -96, "#1f7a4d", "#fff", [["Haneda Airport ✈︎", 15, 10.4, "#fff"], ["18 km", 27, 9, "#fff"]]); } },
    { p: .95, f: 1, off: 0, draw(c) { post(c, 60); c.fillStyle = "#8d93a6"; c.fillRect(-40, -60, 4, 60); signBoard(c, 112, 36, -96, "#1f7a4d", "#fff", [["Haneda Airport ✈︎", 15, 10.4, "#fff"], ["4 km", 27, 9, "#fff"]]); } },
    { p: 1, f: .45, off: 170, draw(c, t) {
      c.fillStyle = "#c9d6e6"; c.fillRect(-190, -40, 110, 40); c.fillStyle = "rgba(255,220,150,.6)"; for (let k = 0; k < 6; k++) c.fillRect(-184 + k * 18, -32, 12, 20);
      c.save(); c.translate(40, 0); const lat = (y0, y1, w0, w1, col) => { c.strokeStyle = col; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-w0, y0); c.lineTo(-w1, y1); c.moveTo(w0, y0); c.lineTo(w1, y1);
        const n = Math.round((y0 - y1) / 10); for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, ya = lerp(y0, y1, a), yb = lerp(y0, y1, b), wa = lerp(w0, w1, a), wb = lerp(w0, w1, b); c.moveTo(-wa, ya); c.lineTo(wb, yb); c.moveTo(wa, ya); c.lineTo(-wb, yb); } c.stroke(); };
      lat(0, -70, 44, 24, "#e4472f"); lat(-70, -120, 24, 14, "#f4f1ea"); lat(-130, -190, 12, 4, "#e4472f");
      c.fillStyle = "#e4472f"; c.fillRect(-28, -76, 56, 8); c.fillStyle = "#f4f1ea"; c.fillRect(-18, -130, 36, 10); c.fillStyle = "#e4472f"; c.fillRect(-1.4, -230, 2.8, 42);
      c.save(); c.globalCompositeOperation = "lighter"; glow(c, 0, -110, 120, "255,150,80", .22); c.restore();
      c.fillStyle = Math.floor(t * 2) % 2 ? "#ff4b5c" : "#ffb3bc"; c.beginPath(); c.arc(0, -232, 2.4, 0, Math.PI * 2); c.fill(); c.restore();
      text(c, "Tokyo Tower", 40, -248, 9, "rgba(255,240,230,.85)", 700); } },
    { p: 1, f: 1, off: -60, draw(c) { post(c, 50); signBoard(c, 108, 36, -86, "#0b5fb0", "#fff", [["DEPARTURES ✈︎", 14, 11, "#fff"], ["Check-in · Counter L", 26, 6.6, "#dfe9ff"]]); } }
  ];
  let LANDMARKS = LANDMARKS_KR;

  /* ---------- the game ---------- */
  const TOTAL = 34000, GRAV = 2300, JUMP = 780, DJUMP = 690, VH = 380, GY = 300;
  let KM = 165;
  const FX_LIFE = { massage: 6, yog: 6.5, wine: 8, shield: 6, moped: 8 };
  const READ_T = 5;
  /* stretches of road with special rules, in world distance (set by useSet) */
  let AZD0 = AZ0 * TOTAL, AZD1 = AZ1 * TOTAL, HD0 = AZD0, HD1 = AZD1, TRA = null, GATES = null, ZEB = null, NORIDE = [];
  /* hilly stretch (Azores, Fushimi Inari): road height above the flat road line at world distance d (0 everywhere else) */
  function terrain(d) {
    if (d <= HD0 || d >= HD1) return 0;
    const env = smooth(HD0, HD0 + 900, d) * (1 - smooth(HD1 - 900, HD1, d));
    return env * 38 * (1 + .55 * Math.sin(d * .0052) + .3 * Math.sin(d * .0121 + 1.7) + .15 * Math.sin(d * .027 + .4));
  }
  const slopeAt = d => (terrain(d + 4) - terrain(d - 4)) / 8;
  const inAz = d => d >= AZD0 && d < AZD1;
  const noRide = d => inAz(d) || NORIDE.some(([a, b]) => d >= a && d < b);
  /* Shinkansen level: inside the cut-away car the scenery outside runs TR_M times faster. od(d) is the scenery distance
     for world distance d (a pure function, so props and landmarks keep their places); odInv is its inverse. */
  const TR_RAMP = 520; let TR_M = 4;
  function od(d) {
    if (!TRA) return d;
    const [A, B] = TRA, R = TR_RAMP; let e;
    if (d <= A) e = 0;
    else if (d <= A + R) e = (d - A) * (d - A) / (2 * R);
    else if (d <= B - R) e = R / 2 + (d - A - R);
    else if (d <= B) e = B - A - R - (B - d) * (B - d) / (2 * R);
    else e = B - A - R;
    return d + TR_M * e;
  }
  function odInv(x) {
    if (!TRA) return x;
    let lo = x - TR_M * (TRA[1] - TRA[0]), hi = x;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (od(m) < x) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const insideTrain = d => !!TRA && d > TRA[0] && d < TRA[1];
  const FX_ICON_KR = { massage: ["💆‍♀️", "#8a7be0"], yog: ["🥛", "#4f8fe6"], wine: ["🍷", "#e8557a"], shield: ["🛡️", "#2fb3a0"], moped: ["🛵", "#e8a317"] };
  const HIT_WORD = { esc: ["ESCALATED!", "P1!!", "RE: RE: RE:"], paper: ["FORM 27B?!", "WRONG STAMP!", "NOTARY!"], friends: ["SURPRISE!!", "KEVIN?!", "SLEEPOVER!"], truck: ["HOOONK!", "SIGN IT!", "BEEP BEEP!"],
    vacation: ["OOO!", "HANDOVER?!", "BEACH!?"], meeting: ["MEETING!", "ON MUTE!", "SYNC!!"], sap: ["LOADING…", "ERROR!", "RE-LOGIN!"],
    training: ["OVERDUE!", "QUIZ!", "R&U!"], cow: ["MUUUH!", "VACA!", "MOOO!"], rock: ["CRUNCH!", "BONK!", "OUCH!"],
    suitcase: ["+0.4 KG!", "REPACK!", "THUD!"], vending: ["ARIGATŌ!", "CORN SOUP?!", "CLUNK!"], crowd: ["SCRAMBLE!", "SUMIMASEN!", "SELFIE!"],
    trolley: ["EKIBEN?!", "WAGON!", "ICE BRICK!"], conductor: ["🙇 BOW-OFF!", "TICKET!", "CAR 7!"], crab: ["SNIP!", "PINCH!", "CRAB!"],
    deer: ["*BOW*", "MUNCH!", "SENBEI?!"], tour: ["FOLLOW ME!", "TOUR 42!", "HEADCOUNT!"], fox: ["FORM 27B!", "OFFERING?!", "KON!"],
    kids: ["EI! YA!", "DUEL!", "CARP!"], umbrella: ["DRIP!", "POKE!", "SPLASH!"] };
  const FX_ICON_JP = { massage: ["♨️", "#4f8fe6"], yog: ["🍵", "#4f9a3a"], wine: ["🍶", "#e8557a"], shield: ["🛡️", "#2fb3a0"], moped: ["🚲", "#e8557a"] };
  let FX_ICON = FX_ICON_KR;
  const SMASH_WORD = ["POW!", "KABOOM!", "BONK!", "YEET!", "SMASH!", "DELETED!"];
  const BONUS_FX_KR = {
    cake: { txt: "CHEESECAKE!", col: "#ffd166", flash: "255,214,140" }, massage: { txt: "AHHHHH…", col: "#c9b4f0", flash: "200,180,255" },
    yog: { txt: "YOGHURT POWER!", col: "#7cc4ff", flash: "150,200,255" }, wine: { txt: "PROST! 🍷", col: "#ff7aa2", flash: "255,140,180" }
  };
  const BONUS_FX_JP = {
    cake: { txt: "ONIGIRI!", col: "#ffd166", flash: "255,236,200" }, massage: { txt: "AHHH… ONSEN ♨️", col: "#9fd0f2", flash: "170,215,255" },
    yog: { txt: "MATCHA POWER!", col: "#9cd36a", flash: "170,230,150" }, wine: { txt: "KANPAI! 🍶", col: "#ff7aa2", flash: "255,170,200" }
  };
  let BONUS_FX = BONUS_FX_KR;
  const COMBO_WORDS = { 5: "COMBO ×2!", 10: "×3 · ON FIRE!", 15: "×4 · QA LEGEND!", 25: "UNSTOPPABLE!", 40: "CEO MATERIAL!" };
  const NOTES_KR = [
    { p: .05, ic: "📧", app: "Outlook", title: "RE: RE: RE: FW: URGENT", text: "Please see below. And below that. And below that." },
    { p: .12, ic: "💬", app: "Teams", title: "Boss: “got a sec?”", text: "Status automatically set to: 🏃‍♀️ Running away" },
    { p: .2, ic: "📋", app: "Audit", title: "Auditor on site", text: "Could you print the logbook from 2019? In colour, please." },
    { p: .27, ic: "🏖️", app: "Outlook", title: "Colleague: Out of office", text: "Back in 3 weeks. Your deputy for everything: you." },
    { p: .36, ic: "🤖", app: "Outlook", title: "Automatic reply", text: "I'm running to München. For escalations, please contact the void." },
    { p: .43, ic: "🚚", app: "Hans (truck)", title: "Still here 🙂", text: "Brought sandwiches. Made friends with the forklift." },
    { p: .5, ic: "🌦️", app: "Weather · Azores", title: "Next 10 minutes", text: "Sun, rain, fog, hail, rainbow. Then all of it again." },
    { p: .565, ic: "🛵", app: "Rent-a-Moped", title: "Booking confirmed", text: "Brakes are included at no extra charge. Mostly." },
    { p: .615, ic: "🐄", app: "Translate", title: "Cow → English", text: "“Muuuh” means: this is my road and you are late." },
    { p: .67, ic: "🥨", app: "Bayern", title: "Willkommen in Bayern!", text: "Weißwurst must be eaten before noon. It's the law (probably)." },
    { p: .72, ic: "🎉", app: "WhatsApp", title: "WEEKEND!!! (47 new)", text: "Can we bring the dog? And Kevin? Kevin is coming." },
    { p: .765, ic: "🍰", app: "Reminders", title: "Cheesecake for 12", text: "Due: tomorrow. Status: optimistic." },
    { p: .835, ic: "📞", app: "Mama", title: "Missed calls (3)", text: "Did you bring the Vollmacht? The ORIGINAL?" },
    { p: .925, ic: "💗", app: "{me}", title: "I can see you on the map 👀", text: "Wine is chilled. Run, {her}, run!" }
  ];
  /* interactive pop-ups at each level change: three choices, each with its own effect */
  const EVENTS_KR = {
    1: { who: "📋", name: "The Auditor", line: "Good morning! Could I see the logbook… from 2019? In colour, please?", opts: [
      { ic: "🖨️", t: "Print it in colour", hint: "+250 points", fx: "points", v: 250, reply: "Toner empty. Of course. Still — +250 for effort." },
      { ic: "🥼", t: "Hide in the cleanroom", hint: "🛡️ shield · 6 s", fx: "shield", reply: "Gowned up. Nothing can touch you for 6 seconds." },
      { ic: "🍰", t: "Offer cheesecake", hint: "+1 ❤️", fx: "life", reply: "The auditor is now your best friend. +1 ❤️" }] },
    2: { who: "🚚", name: "Hans · truck driver", line: "Still waiting for that signature 🙂 I brought sandwiches.", opts: [
      { ic: "✍️", t: "Sign it right now", hint: "+300 points", fx: "points", v: 300, reply: "Batch released! Hans honks happily. +300" },
      { ic: "🥪", t: "Share his sandwich", hint: "💆‍♀️ slow motion", fx: "massage", reply: "Lunch break with Hans. Everything slows down…" },
      { ic: "🙊", t: "“QA? Never heard of her.”", hint: "🛡️ shield · 6 s", fx: "shield", reply: "Incognito mode on. Shield for 6 seconds." }] },
    3: { who: "🌫️", name: "SATA · Azores Airlines", line: "Your flight to München is delayed due to fog. New departure time: whenever.", opts: [
      { ic: "🛵", t: "Rent a moped and ride", hint: "+300 points", fx: "points", v: 300, reply: "Moped acquired. Brakes: optimistic. +300" },
      { ic: "🥖", t: "Eat a bolo lêvedo", hint: "+1 ❤️", fx: "life", reply: "Sweet Azorean bread. Morale restored. +1 ❤️" },
      { ic: "🐄", t: "Ask a cow for directions", hint: "🛡️ shield · 6 s", fx: "shield", reply: "The cow escorts you. Nothing dares to touch you for 6 seconds." }] },
    4: { who: "🎉", name: "WhatsApp · WEEKEND!!!", line: "Can we come Friday? And bring Kevin? And the dog? 🐶", opts: [
      { ic: "🍷", t: "Yes! Open the wine box", hint: "🍷 points ×2", fx: "wine", reply: "PROST! Problems shrink, points double." },
      { ic: "🤔", t: "Who is Kevin?", hint: "+200 points", fx: "points", v: 200, reply: "Nobody knows. Kevin is coming anyway. +200" },
      { ic: "🔕", t: "Phone on silent", hint: "🛡️ shield · 6 s", fx: "shield", reply: "Do not disturb: ON. Shield for 6 seconds." }] },
    5: { who: "📞", name: "Mama", line: "Did you bring the Vollmacht? The ORIGINAL? With the stamp?", opts: [
      { ic: "📜", t: "Yes, the ORIGINAL", hint: "+350 points", fx: "points", v: 350, reply: "Mama is proud. The notary is speechless. +350" },
      { ic: "😬", t: "…define “original”", hint: "🥛 panic strength", fx: "yog", reply: "Panic strength unlocked! Smash everything." },
      { ic: "💗", t: "Ask {me} to bring it", hint: "+1 ❤️", fx: "life", reply: "{me}: “Already in my bag, together with the wine.” +1 ❤️" }] }
  };
  const HERO_LINES_KR = ["Ready when you are! 🏃‍♀️", "Is it Friday yet?", "Coffee first ☕", "Who escalated THIS?", "{me}, I'm coming!", "Hehe, that tickles 😄", "Cheesecake? Where?!", "QA approved ✓", "Boing!"];
  const EXCUSE_KR = [["Sorry, I'm", "Can't talk, I'm", "Out of office —", "BRB, I'm", "Per SOP-4711 I'm"],
    ["re-validating the coffee machine", "auditing a cheesecake", "signing off a very patient truck", "running to München", "in a meeting with Kevin", "deleting RE: RE: RE:", "notarising a Vollmacht", "laminating the logbook"],
    ["🙏", "(urgent)", "— back Monday", "😇", "— it's GMP-critical", "— with love, QA"]];
  const RCA_KR = [["Kevin", "Auditor", "Hans", "Mama", "Printer", "Fri 16:55", "Rogue CC", "Intern"],
    ["deleted", "escalated", "laminated", "re-replied to", "forgot", "stamped", "lost", "CC'd"],
    ["logbook", "Vollmacht", "cheesecake", "batch #4711", "wine box", "CC list", "truck", "SOP-12"]];

  /* ---------- Japan: the same running gags (work follows her on holiday), Japanese world ---------- */
  const NOTES_JP = [
    { p: .04, ic: "📧", app: "Outlook", title: "RE: RE: URGENT (sent 02:14)", text: "Time zones are just a suggestion, apparently." },
    { p: .085, ic: "🛂", app: "Immigration", title: "QR code ready", text: "Battery: 3%. Queue: 400 people. Vibe: optimistic." },
    { p: .15, ic: "💬", app: "Teams", title: "Boss: “got a sec?”", text: "07:30 in Tokyo, 00:30 at home. Why is he awake." },
    { p: .2, ic: "🚦", app: "Health", title: "Step goal reached", text: "…by crossing Shibuya once. Diagonally." },
    { p: .275, ic: "🗻", app: "Shinkansen", title: "Fuji in 4 minutes", text: "Window seat E. You're in seat C. Run." },
    { p: .335, ic: "🍱", app: "Wagon service", title: "Ekiben sold out", text: "Except the eel one. There's always eel." },
    { p: .41, ic: "🦀", app: "Dōtonbori", title: "Crab sign status", text: "Legs: moving. Diet: cancelled until Kyoto." },
    { p: .455, ic: "🏖️", app: "Outlook", title: "Colleague: Out of office", text: "Your deputy for everything: you. Even in Osaka." },
    { p: .53, ic: "🎏", app: "Calendar", title: "5 May · Children's Day", text: "Public holiday in Japan. Not in your inbox." },
    { p: .585, ic: "📋", app: "Audit", title: "Auditor on site (back home)", text: "Could you scan the 2019 logbook? From the castle?" },
    { p: .65, ic: "🦌", app: "Nara Park", title: "Deer bow to ask for crackers", text: "They also accept documents. Especially originals." },
    { p: .7, ic: "📞", app: "Mama", title: "Missed calls (3)", text: "Did a deer eat the Vollmacht? The ORIGINAL?" },
    { p: .765, ic: "☔", app: "Weather · Kyoto", title: "Rain until you buy an umbrella", text: "Then sun. Then rain on the umbrella you left at the shrine." },
    { p: .825, ic: "⛩️", app: "Fushimi Inari", title: "Gates passed: 1,000", text: "Remaining: 9,000. The fox is judging your cardio." },
    { p: .895, ic: "✈️", app: "Airline", title: "Check-in closes in 60 min", text: "Bags: 2. Omiyage: 14 boxes of KitKats." },
    { p: .935, ic: "💗", app: "{me}", title: "At check-in, holding both passports 🛂", text: "Run, {her}, run! I saved you a melon pan." }
  ];
  const EVENTS_JP = {
    1: { who: "💬", name: "Teams · Boss (00:30 at home)", line: "Got a sec? Quick sync about the audit? Camera on, please 🙂", opts: [
      { ic: "📵", t: "Airplane mode. In Shibuya.", hint: "🛡️ shield · 6 s", fx: "shield", reply: "Officially “in transit”. Nothing can touch you for 6 seconds." },
      { ic: "🍙", t: "Join from a konbini", hint: "+250 points", fx: "points", v: 250, reply: "Joined with an onigiri in hand. The boss is impressed. +250" },
      { ic: "🙇‍♀️", t: "Bow and decline", hint: "+1 ❤️", fx: "life", reply: "The politest “no” in history. +1 ❤️" }] },
    2: { who: "🚄", name: "Conductor · Nozomi 21", line: "Mount Fuji will appear on the right in 4 minutes. Seat E is… occupied by a sleeping salaryman.", opts: [
      { ic: "🙇‍♀️", t: "Bow until he wakes up", hint: "+300 points", fx: "points", v: 300, reply: "He woke up, bowed back and swapped seats. +300" },
      { ic: "🍱", t: "Bribe him with an ekiben", hint: "+1 ❤️", fx: "life", reply: "Eel ekiben accepted. Morale restored. +1 ❤️" },
      { ic: "📸", t: "Shoot Fuji over his head", hint: "♨️ slow motion", fx: "massage", reply: "Time slows down… Fuji, perfectly framed." }] },
    3: { who: "🦀", name: "The giant crab (sign)", line: "Psst. Takoyaki or okonomiyaki? Choose wisely. I'm watching.", opts: [
      { ic: "🐙", t: "Takoyaki, 8 pieces", hint: "🍵 lava strength", fx: "yog", reply: "Molten inside! Lava-powered strength — smash everything." },
      { ic: "🍶", t: "Kanpai with strangers", hint: "🍶 points ×2", fx: "wine", reply: "KANPAI! Problems shrink, points double." },
      { ic: "🏃‍♀️", t: "Do the runner pose", hint: "+300 points", fx: "points", v: 300, reply: "Arms up, one knee up. The whole street claps. +300" }] },
    4: { who: "🎏", name: "A tiny samurai (age 6)", line: "It is Children's Day! You must pass the test of the tiny samurai!", opts: [
      { ic: "⚔️", t: "Duel with a paper sword", hint: "+250 points", fx: "points", v: 250, reply: "You lost gracefully. He is very proud. +250" },
      { ic: "🎏", t: "Fly a carp streamer", hint: "🛡️ shield · 6 s", fx: "shield", reply: "The carp protects you. 6 seconds of carp power." },
      { ic: "🍡", t: "Share a kashiwa-mochi", hint: "+1 ❤️", fx: "life", reply: "Oak-leaf mochi. Morale restored. +1 ❤️" }] },
    5: { who: "🦌", name: "A Nara deer", line: "*bows* … *bows again* … *stares at the Vollmacht in your bag*", opts: [
      { ic: "🍘", t: "Offer a deer cracker", hint: "🛡️ shield · 6 s", fx: "shield", reply: "The deer escorts you. Nothing touches you for 6 seconds." },
      { ic: "🙇‍♀️", t: "Bow back. Deeper.", hint: "+300 points", fx: "points", v: 300, reply: "Bow-off won. The deer respects you now. +300" },
      { ic: "📄", t: "Feed it the copy", hint: "+1 ❤️", fx: "life", reply: "It ate the copy. The ORIGINAL is safe. Mama would be proud. +1 ❤️" }] },
    6: { who: "☔", name: "Kyoto weather", line: "Rain in 3… 2… Umbrella? ¥500, valid until the next shrine.", opts: [
      { ic: "☂️", t: "Buy the ¥500 umbrella", hint: "🛡️ shield · 6 s", fx: "shield", reply: "Umbrella up. 6 seconds of dry invincibility." },
      { ic: "🍵", t: "Hide in a tea house", hint: "♨️ slow motion", fx: "massage", reply: "Matcha. Tatami. The world slows down…" },
      { ic: "⛩️", t: "Run the 1,000 gates anyway", hint: "+350 points", fx: "points", v: 350, reply: "Wet, fast and spiritually aligned. +350" }] },
    7: { who: "📞", name: "Mama", line: "Did you get the Vollmacht stamped in Japan too? With a hanko? The ORIGINAL?", opts: [
      { ic: "🖋️", t: "Yes — with a hanko!", hint: "+350 points", fx: "points", v: 350, reply: "A hanko! Mama is speechless. So is the notary. +350" },
      { ic: "😬", t: "…define “hanko”", hint: "🍵 panic strength", fx: "yog", reply: "Panic strength unlocked! Smash everything." },
      { ic: "💗", t: "Ask {me} — he has the passports", hint: "+1 ❤️", fx: "life", reply: "{me}: “Passports, boarding passes and the Vollmacht. All in my bag.” +1 ❤️" }] }
  };
  const HERO_LINES_JP = ["Ready when you are! 🏃‍♀️", "Is it 06:55 or 23:55? 🥱", "Konbini first 🍙", "Who escalated THIS? On holiday?!", "{me}, I'm coming!", "Hehe, that tickles 😄", "Onigiri? Where?!", "QA approved ✓ (in Japan too)", "Sumimasen! 🙇‍♀️", "Boing!"];
  const EXCUSE_JP = [["Sorry, I'm", "Can't talk, I'm", "Out of office —", "BRB, I'm", "Per SOP-4711 I'm"],
    ["bowing to a deer", "auditing a vending machine", "on a Shinkansen (no signal, honest)", "re-validating the onsen temperature", "in a quick sync with a crab", "counting torii gates", "queuing for takoyaki", "getting the Vollmacht a hanko"],
    ["🙏", "— it's 3 a.m. for you", "— back after Golden Week", "🙇‍♀️", "— it's GMP-critical", "— with love, QA"]];
  const RCA_JP = [["Kevin", "A deer", "The crab", "Mama", "Conductor", "Jet lag", "Rogue CC", "Hachikō"],
    ["ate", "escalated", "laminated", "bowed to", "forgot", "stamped", "lost", "CC'd"],
    ["Vollmacht", "logbook", "ekiben", "seat E", "boarding pass", "CC list", "umbrella", "SOP-12"]];
  /* Japan copy for the cards and splashes; Korea keeps its original inline strings */
  const TX_JP = {
    route: ["Haneda", "Check-in"], finish: "CHECK-IN!", km: 1200,
    rideStart: "CHIRIN CHIRIN! 🚲", rideQuip: "Rental mamachari unlocked! Faster for 8 seconds — still jump the obstacles 🚲", rideSfx: "bell",
    rideCrash: "BIKE TOWED!", rideCrashQuip: "The bike got towed (parked on a crossing) 🚲 Running again — no hearts lost.", rideNoun: "bikes",
    noRide: "No bikes on this stretch — parked it neatly 🚲",
    eyebrow: "Japan edition · eight levels",
    sub: (her, me, role) => role === "me"
      ? `${her} lands at <b>Haneda</b> at 06:55 and has to cross Japan to the <b>return check-in</b> — you're waiting with both passports. Help her jump over the work that followed her on holiday.`
      : `${her} lands at <b>Haneda</b> at 06:55 and has to cross Japan to the <b>return check-in</b> — ${me} is waiting with both passports. Jump over the work that followed her on holiday, grab the good stuff, keep the combo alive.`,
    legend: `<div class="nvx-legend"><div><h3>Jump over</h3><ul>
<li><span>🚨</span><span>Work from home<small>Escalations, 3 a.m. “quick syncs”, SAP, trainings</small></span></li>
<li><span>🧳</span><span>Overweight suitcase<small>23.4 kg of KitKats</small></span></li>
<li><span>🚦</span><span>Crowds &amp; tour groups<small>Scramble crossing, follow the flag</small></span></li>
<li><span>🦌</span><span>Nara deer<small>They bow. Then they eat your papers.</small></span></li>
<li><span>🦀</span><span>Japan's characters<small>A runaway crab, a fox with forms, the ekiben trolley</small></span></li></ul></div>
<div><h3>Grab</h3><ul>
<li><span>🍙</span><span>Konbini onigiri<small>+1 ❤️ morale</small></span></li>
<li><span>♨️</span><span>Onsen<small>The world slows down</small></span></li>
<li><span>🍵</span><span>Giant matcha<small>Strength — smash everything</small></span></li>
<li><span>🍶</span><span>The sake box<small>Problems shrink · points ×2</small></span></li>
<li><span>🚲</span><span>Bike ×3<small>Collect three — ride faster for 8 s</small></span></li></ul></div></div>`,
    pause: ["The escalations will wait. It's 3 a.m. there anyway.", "The deer are fine. They have crackers.", "Out of office: 5 minutes. Maybe 6. It's Golden Week."],
    refill: "Empty. The vending machine has 40 more ☕",
    overTitles: ["Escalated. Across 8 time zones.", "Ticket closed: won't fix", "The deer won", "Lost in Shibuya", "Deviation #4711"],
    overSub: (her, me, km, total) => `${her} made it ${km} km of ${total} — ${me} is still waiting at check-in with the passports. Have an onigiri and try again.`,
    winEyebrow: "Checked in · see you at the gate", winSign: "✍️ Sign here to release batch “Japan 2027”"
  };
  let NOTES = NOTES_KR, EVENTS = EVENTS_KR, HERO_LINES = HERO_LINES_KR, EXCUSE = EXCUSE_KR, RCA = RCA_KR, TX = {};
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const ICON = {
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
    snd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m16 9 6 6M22 9l-6 6"/></svg>',
    game: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="4.5" r="2"/><path d="m7 21 3-6 3 2v5M6 11l3-3 4 1 3 3 3 1M10 15l2-6"/></svg>'
  };
  /* ---------- sound: a tiny look-ahead sequencer (one song per level) + layered effects ---------- */
  const SND = { on: read(KEY.sound, true), ctx: null, master: null, music: null, sfx: null, noise: null, timer: 0, step: 0, next: 0, song: 0, pending: -1, playing: false };
  const midi = m => 440 * Math.pow(2, (m - 69) / 12);
  function audio() {
    if (!SND.on) return null;
    try {
      if (!SND.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
        const a = SND.ctx = new AC(), comp = a.createDynamicsCompressor();
        comp.threshold.value = -16; comp.ratio.value = 3.5; comp.connect(a.destination);
        SND.master = a.createGain(); SND.master.gain.value = .9; SND.master.connect(comp);
        SND.music = a.createGain(); SND.music.gain.value = .3; SND.music.connect(SND.master);
        SND.sfx = a.createGain(); SND.sfx.gain.value = .75; SND.sfx.connect(SND.master);
        const buf = a.createBuffer(1, a.sampleRate, a.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        SND.noise = buf;
      }
      if (SND.ctx.state === "suspended") SND.ctx.resume();
      return SND.ctx;
    } catch (e) { return null; }
  }
  function note(f, t0, dur, o = {}) {
    const a = SND.ctx, osc = a.createOscillator(), g = a.createGain(), vol = o.vol == null ? .08 : o.vol;
    osc.type = o.type || "triangle"; osc.frequency.setValueAtTime(f, t0); if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = o.vibRate || 6; lg.gain.value = o.vib; l.connect(lg).connect(osc.frequency); l.start(t0); l.stop(t0 + dur + .1); }
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + (o.attack || .005)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    let n = osc; if (o.lp) { const fl = a.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = o.lp; fl.Q.value = o.q || .8; osc.connect(fl); n = fl; }
    n.connect(g).connect(o.bus || SND.sfx); osc.start(t0); osc.stop(t0 + dur + .05);
  }
  function hiss(t0, dur, o = {}) {
    const a = SND.ctx, s = a.createBufferSource(), g = a.createGain(); s.buffer = SND.noise; let n = s;
    if (o.hp) { const f = a.createBiquadFilter(); f.type = "highpass"; f.frequency.value = o.hp; n.connect(f); n = f; }
    if (o.lp) { const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; n.connect(f); n = f; }
    if (o.bp) { const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = o.bp; f.Q.value = o.q || 1; n.connect(f); n = f; }
    g.gain.setValueAtTime(o.vol || .1, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); n.connect(g).connect(o.bus || SND.sfx);
    s.start(t0, Math.random() * .4); s.stop(t0 + dur + .02);
  }
  const play = fn => { const a = audio(); if (a) try { fn(a.currentTime + .005); } catch (e) { /* sound is optional */ } };

  /* songs: chords as MIDI notes, 4 bars each; style picks the groove */
  const SONGS_KR = [
    { bpm: 116, style: "pop", prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], lead: [72, 74, 76, 79, 81] },
    { bpm: 126, style: "drive", prog: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], lead: [69, 72, 74, 76, 79] },
    { bpm: 120, style: "pop", prog: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]], lead: [74, 76, 78, 81, 83] },
    { bpm: 98, style: "fado", prog: [[57, 60, 64], [50, 53, 57], [52, 56, 59], [57, 60, 64]], lead: [69, 71, 72, 76, 77] },
    { bpm: 138, style: "oompah", prog: [[53, 57, 60], [60, 64, 67], [60, 64, 67], [53, 57, 60]], lead: [77, 79, 81, 84, 86] },
    { bpm: 88, style: "lofi", prog: [[63, 67, 70, 74], [60, 63, 67, 70], [56, 60, 63, 67], [58, 62, 65, 68]], lead: [75, 77, 79, 82, 84] }
  ];
  /* Japan: the same grooves, leads drawn from the in / yo pentatonic scales */
  const SONGS_JP = [
    { bpm: 84, style: "lofi", prog: [[62, 65, 69, 72], [58, 62, 65, 69], [60, 64, 67, 70], [57, 60, 64, 67]], lead: [74, 75, 79, 81, 82] },
    { bpm: 124, style: "pop", prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], lead: [72, 74, 77, 79, 81] },
    { bpm: 132, style: "drive", prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], lead: [69, 71, 72, 76, 77] },
    { bpm: 128, style: "pop", prog: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], lead: [69, 70, 74, 76, 77] },
    { bpm: 132, style: "oompah", prog: [[62, 66, 69], [67, 71, 74], [62, 66, 69], [64, 67, 71]], lead: [74, 76, 79, 81, 83] },
    { bpm: 96, style: "fado", prog: [[57, 60, 64], [50, 53, 57], [52, 56, 59], [57, 60, 64]], lead: [69, 70, 74, 76, 77] },
    { bpm: 80, style: "lofi", prog: [[62, 65, 69, 72], [58, 62, 65, 69], [55, 58, 62, 65], [57, 61, 64, 67]], lead: [74, 75, 79, 81, 82] },
    { bpm: 120, style: "drive", prog: [[60, 63, 67], [56, 60, 63], [58, 62, 65], [55, 59, 62]], lead: [72, 73, 77, 79, 80] }
  ];
  let SONGS = SONGS_KR;
  const M = () => ({ bus: SND.music });
  function kick(t, v = .5) { note(150, t, .22, { ...M(), type: "sine", f2: 42, glide: .14, vol: v }); }
  function snare(t, v = .14) { hiss(t, .16, { ...M(), hp: 1400, vol: v }); note(190, t, .08, { ...M(), type: "triangle", vol: v * .6 }); }
  function hat(t, v = .05, len = .04) { hiss(t, len, { ...M(), hp: 7000, vol: v }); }
  function playStep(song, step, t, spb) {
    const bar = Math.floor(step / 16), s = step % 16, ch = song.prog[bar % song.prog.length], root = ch[0] - 24;
    const leadRnd = hash(bar * 31 + s * 7 + SND.song * 101);
    if (song.style === "pop") {
      if (s === 0 || s === 8 || (s === 10 && bar % 2)) kick(t);
      if (s === 4 || s === 12) snare(t);
      if (s % 2 === 0) hat(t, s % 4 ? .035 : .05);
      if ([0, 3, 6, 8, 11, 14].includes(s)) note(midi(root), t, spb * 2.2, { ...M(), type: "triangle", vol: .16, lp: 900 });
      if (s % 2 === 0) note(midi(ch[(s / 2) % ch.length] + 12), t, spb * 1.6, { ...M(), type: "square", vol: .022, lp: 2600 });
      if ([0, 3, 6, 10, 12].includes(s) && leadRnd > .35) note(midi(song.lead[Math.floor(leadRnd * 5)]), t, spb * 2.6, { ...M(), type: "triangle", vol: .06, vib: 3 });
    } else if (song.style === "drive") {
      if (s % 4 === 0) kick(t, .55);
      if (s === 4 || s === 12) snare(t, .12);
      if (s % 4 === 2) hat(t, .07, .09);
      if (s % 2 === 0) note(midi(root + (s % 4 ? 12 : 0)), t, spb * 1.5, { ...M(), type: "sawtooth", vol: .07, lp: 700 + 300 * Math.sin(bar) });
      note(midi(ch[s % ch.length] + 12), t, spb * .9, { ...M(), type: "sawtooth", vol: .018, lp: 1800 });
      if ((s === 0 || s === 6 || s === 12) && leadRnd > .4) note(midi(song.lead[Math.floor(leadRnd * 5)]), t, spb * 3, { ...M(), type: "square", vol: .035, lp: 2200 });
    } else if (song.style === "oompah") {
      if (s === 0 || s === 8) { kick(t, .35); note(midi(s ? ch[2] - 24 : root), t, spb * 3, { ...M(), type: "triangle", vol: .22, lp: 600 }); }
      if (s === 4 || s === 12) { snare(t, .08); ch.forEach(n => note(midi(n), t, spb * 1.2, { ...M(), type: "square", vol: .03, lp: 2000 })); }
      if (s % 2 === 0 && leadRnd > .3) note(midi(song.lead[Math.floor(leadRnd * 5)]), t, spb * 1.8, { ...M(), type: "square", vol: .04, lp: 3000, detune: 8 });
      if (s % 2 === 0 && leadRnd > .3) note(midi(song.lead[Math.floor(leadRnd * 5)]), t, spb * 1.8, { ...M(), type: "square", vol: .03, lp: 3000, detune: -8 });
    } else if (song.style === "fado") {
      if (s === 0 || s === 10) kick(t, .32);
      if (s === 8) snare(t, .06);
      note(midi(ch[[0, 1, 2, 1][s % 4]] + 12), t, spb * 2.4, { ...M(), type: "triangle", vol: .05, lp: 2400 });
      if (s % 2 === 0) note(midi(ch[[0, 1, 2, 1][s % 4]] + 12), t + spb * .5, spb * 1.2, { ...M(), type: "triangle", vol: .025, lp: 2400 });
      if (s === 0 || s === 8) note(midi(root + 12), t, spb * 7, { ...M(), type: "sine", vol: .15 });
      if ([0, 6, 12].includes(s) && leadRnd > .35) note(midi(song.lead[Math.floor(leadRnd * 5)]), t, spb * 5, { ...M(), type: "sawtooth", vol: .028, lp: 1500, vib: 6, vibRate: 5, attack: .06 });
      if (s === 0 && bar % 4 === 3) hiss(t, 1.8, { ...M(), lp: 260, vol: .16 });
    } else if (song.style === "lofi") {
      if (s === 0 || s === 10) kick(t, .4);
      if (s === 8) snare(t, .07);
      if (s % 2 === 0) hat(t, .025, .05);
      if (s === 0) ch.forEach((n, i) => note(midi(n), t + i * .02, spb * 15, { ...M(), type: "sine", vol: .045, attack: .08 }));
      if (s === 0 || s === 8) note(midi(root + 12), t, spb * 6, { ...M(), type: "sine", vol: .16 });
      if ([2, 5, 9, 13].includes(s) && leadRnd > .45) note(midi(song.lead[Math.floor(leadRnd * 5)]), t, spb * 4, { ...M(), type: "sine", vol: .05, vib: 4 });
    }
  }
  function musicTick() {
    const a = SND.ctx; if (!a || !SND.playing) return;
    while (SND.next < a.currentTime + .14) {
      if (SND.step % 16 === 0 && SND.pending >= 0) { SND.song = SND.pending; SND.pending = -1; SND.step = 0; hiss(SND.next, 1.4, { ...M(), hp: 3000, vol: .07 }); }
      const song = SONGS[SND.song], spb = 60 / song.bpm / 4, swing = song.style === "lofi" ? (SND.step % 2 ? .8 : 1.2) : 1;
      try { playStep(song, SND.step, SND.next, spb); } catch (e) { /* ignore */ }
      SND.next += spb * swing; SND.step++;
    }
  }
  function musicStart(level) {
    const a = audio(); if (!a) return;
    SND.song = level; SND.pending = -1; SND.step = 0; SND.next = a.currentTime + .08; SND.playing = true;
    SND.music.gain.cancelScheduledValues(a.currentTime); SND.music.gain.setTargetAtTime(.3, a.currentTime, .3);
    clearInterval(SND.timer); SND.timer = setInterval(musicTick, 25);
  }
  function musicLevel(level) { if (SND.playing && level !== SND.song) SND.pending = level; }
  function musicDuck(on) { if (SND.ctx && SND.music) SND.music.gain.setTargetAtTime(on ? .07 : .3, SND.ctx.currentTime, .15); }
  function musicStop(fade = .4) { SND.playing = false; clearInterval(SND.timer); if (SND.ctx && SND.music) SND.music.gain.setTargetAtTime(0, SND.ctx.currentTime, fade / 3); }
  function setSound(on) {
    SND.on = on; write(KEY.sound, on);
    if (!on) { musicStop(.1); if (SND.master) SND.master.gain.setTargetAtTime(0, SND.ctx.currentTime, .05); }
    else { audio(); if (SND.master) SND.master.gain.setTargetAtTime(.9, SND.ctx.currentTime, .05); if (G && (G.state === "run" || G.state === "finish")) musicStart(G.level); }
  }

  /* a small two-stroke hum while she rides */
  function engine(on, rate) {
    const a = SND.ctx; if (!a || !SND.sfx) return;
    if (!SND.eng) {
      if (!on) return;
      const o = a.createOscillator(), o2 = a.createOscillator(), lp = a.createBiquadFilter(), g = a.createGain();
      o.type = "sawtooth"; o2.type = "square"; lp.type = "lowpass"; lp.frequency.value = 600; g.gain.value = 0;
      o.connect(lp); o2.connect(lp); lp.connect(g).connect(SND.sfx); o.start(); o2.start(); SND.eng = { o, o2, lp, g, on: false };
    }
    const e = SND.eng, now = a.currentTime, want = on && SND.on;
    if (want !== e.on) { e.on = want; e.g.gain.setTargetAtTime(want ? .04 : 0, now, .08); }
    if (want) { const f = 52 + clamp(rate, 0, 2) * 40; e.o.frequency.setTargetAtTime(f, now, .12); e.o2.frequency.setTargetAtTime(f * .505, now, .12); e.lp.frequency.setTargetAtTime(480 + rate * 520, now, .12); }
  }
  const SFX = {
    jump: () => play(t => { const p = 1 + Math.random() * .08; note(520 * p, t, .16, { type: "square", f2: 900 * p, vol: .045, lp: 2600 }); }),
    dbl: () => play(t => { [76, 79, 84].forEach((m, i) => note(midi(m), t + i * .045, .14, { type: "triangle", vol: .05 })); hiss(t, .18, { hp: 2500, vol: .05 }); }),
    land: () => play(t => { note(110, t, .12, { type: "sine", f2: 50, vol: .12 }); hiss(t, .08, { lp: 500, vol: .06 }); }),
    coin: n => play(t => { const b = 84 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n)]; note(midi(b), t, .08, { type: "square", vol: .03, lp: 4000 }); note(midi(b + 7), t + .06, .14, { type: "square", vol: .03, lp: 4000 }); }),
    clear: n => play(t => note(midi(72 + [0, 2, 4, 7, 9, 12][n % 6]), t, .12, { type: "triangle", vol: .05 })),
    close: () => play(t => { hiss(t, .3, { bp: 1800, q: 2, vol: .12 }); note(1760, t + .05, .25, { type: "sine", vol: .05 }); }),
    hit: () => play(t => { hiss(t, .3, { lp: 1400, vol: .22 }); note(320, t, .4, { type: "sawtooth", f2: 60, vol: .1, lp: 1200 }); note(90, t, .2, { type: "sine", vol: .2 }); }),
    smash: () => play(t => { note(130, t, .3, { type: "sine", f2: 35, vol: .3 }); hiss(t, .4, { lp: 2400, vol: .2 }); note(240, t, .12, { type: "square", f2: 80, vol: .06, lp: 900 }); }),
    cake: () => play(t => [72, 76, 79, 84, 88].forEach((m, i) => { note(midi(m), t + i * .07, .5, { type: "sine", vol: .07 }); note(midi(m + 12), t + i * .07, .25, { type: "triangle", vol: .02 }); })),
    massage: () => play(t => { hiss(t, 1, { lp: 900, vol: .08 }); [79, 84, 88].forEach((m, i) => note(midi(m), t + .15 + i * .18, 1.2, { type: "sine", vol: .05, vib: 5, attack: .05 })); }),
    yog: () => play(t => { note(180, t, .55, { type: "sawtooth", f2: 1300, vol: .07, lp: 2400 }); [60, 64, 67, 72, 76, 79].forEach((m, i) => note(midi(m + 12), t + .25 + i * .05, .12, { type: "square", vol: .03, lp: 3000 })); }),
    wine: () => play(t => { [0, .12, .24].forEach(d => note(420, t + d, .1, { type: "sine", f2: 190, vol: .1 })); note(2600, t + .45, .5, { type: "sine", vol: .05 }); note(3400, t + .46, .4, { type: "sine", vol: .035 }); }),
    combo: () => play(t => [67, 72, 76, 79].forEach((m, i) => note(midi(m), t + i * .06, .22, { type: "triangle", vol: .06 }))),
    level: () => play(t => { hiss(t, 1.2, { hp: 3000, vol: .08 }); [[60, 64, 67], [65, 69, 72], [67, 71, 74, 79]].forEach((ch, i) => ch.forEach(m => note(midi(m), t + i * .14, .4 + (i === 2 ? .5 : 0), { type: "sawtooth", vol: .025, lp: 2200 }))); }),
    ding: () => play(t => { note(1568, t, .25, { type: "sine", vol: .05 }); note(2093, t + .11, .35, { type: "sine", vol: .05 }); }),
    over: () => play(t => [[62, .32], [61, .32], [60, .32], [59, 1.3]].reduce((at, [m, d], i) => { note(midi(m - 12), at, d, { type: "sawtooth", vol: .1, lp: 900, vib: i === 3 ? 7 : 0, vibRate: 5, attack: .03 }); return at + d * (i === 3 ? 1 : .95); }, t)),
    win: () => play(t => { hiss(t, 1.6, { hp: 2500, vol: .1 }); [[60, 0], [64, .12], [67, .24], [72, .36], [67, .6], [72, .72]].forEach(([m, d]) => { note(midi(m), t + d, .5, { type: "sawtooth", vol: .045, lp: 2600 }); note(midi(m + 12), t + d, .3, { type: "square", vol: .02, lp: 3000 }); }); }),
    pop: () => play(t => { hiss(t, .35, { hp: 500, vol: .14 }); for (let i = 0; i < 5; i++) hiss(t + .1 + Math.random() * .3, .04, { hp: 3000, vol: .05 }); }),
    tap: () => play(t => note(1200, t, .04, { type: "sine", vol: .03 })),
    tick: n => play(t => { note(n > 1 ? 660 : 880, t, .14, { type: "square", vol: .05, lp: 3000 }); hiss(t, .05, { hp: 4000, vol: .04 }); }),
    go: () => play(t => { [72, 79, 84].forEach((m, i) => note(midi(m), t + i * .04, .4, { type: "sawtooth", vol: .04, lp: 3200 })); hiss(t, .45, { hp: 2500, vol: .07 }); }),
    whoosh: () => play(t => hiss(t, .32, { bp: 900, q: .7, vol: .09 })),
    bubble: () => play(t => note(480 + Math.random() * 120, t, .1, { type: "sine", f2: 1300, glide: .08, vol: .07 })),
    type: () => play(t => hiss(t, .025, { hp: 3500, vol: .025 })),
    stamp: () => play(t => { note(120, t, .28, { type: "sine", f2: 45, vol: .32 }); hiss(t, .14, { lp: 900, vol: .2 }); }),
    slurp: () => play(t => { hiss(t, .38, { bp: 650, q: 3, vol: .14 }); note(320, t, .32, { type: "sine", f2: 170, vol: .04 }); }),
    blocked: () => play(t => { note(midi(88), t, .18, { type: "triangle", vol: .06 }); note(midi(95), t + .05, .28, { type: "sine", vol: .05 }); hiss(t, .15, { hp: 3000, vol: .05 }); }),
    choose: () => play(t => [79, 84, 88, 91].forEach((m, i) => note(midi(m), t + i * .05, .28, { type: "triangle", vol: .05 }))),
    reel: () => play(t => note(1500 + Math.random() * 300, t, .03, { type: "square", vol: .02, lp: 5000 })),
    vroom: () => play(t => { note(80, t, 1, { type: "sawtooth", f2: 300, glide: .7, vol: .08, lp: 1100 }); note(160, t, .9, { type: "square", f2: 420, glide: .6, vol: .03, lp: 900 }); hiss(t, .5, { lp: 800, vol: .08 }); }),
    thunder: () => play(t => { hiss(t, 2.4, { lp: 160, vol: .55 }); hiss(t + .04, .6, { lp: 900, vol: .16 }); }),
    mopedTok: n => play(t => { note(midi(76 + n * 3), t, .09, { type: "square", vol: .035, lp: 3500 }); note(midi(76 + n * 3), t + .12, .12, { type: "square", vol: .035, lp: 3500 }); }),
    sad: () => play(t => { note(midi(67), t, .25, { type: "triangle", vol: .05, f2: midi(63), glide: .25 }); note(midi(62), t + .22, .45, { type: "triangle", vol: .05, f2: midi(58), glide: .45, vib: 6 }); }),
    bell: () => play(t => [0, .16].forEach(d => { note(2637, t + d, .4, { type: "sine", vol: .05 }); note(3951, t + d, .22, { type: "sine", vol: .02 }); }))
  };

  /* ---------- level sets: everything that differs between the Korea and the Japan game ---------- */
  const SETS = {
    korea: { id: "korea", name: "Chronicles of Novartis", levels: LEVELS_KR, landmarks: LANDMARKS_KR, notes: NOTES_KR, events: EVENTS_KR, bonus: BONUS_KR, bonusFx: BONUS_FX_KR,
      fxIcon: FX_ICON_KR, hero: HERO_LINES_KR, excuse: EXCUSE_KR, rca: RCA_KR, songs: SONGS_KR, tx: {}, keys: KEYS.korea, font: "Outfit, Manrope", ride: "moped", sound: true },
    japan: { id: "japan", name: "Chronicles of Novartis · Japan", levels: LEVELS_JP, landmarks: LANDMARKS_JP, notes: NOTES_JP, events: EVENTS_JP, bonus: BONUS_JP, bonusFx: BONUS_FX_JP,
      fxIcon: FX_ICON_JP, hero: HERO_LINES_JP, excuse: EXCUSE_JP, rca: RCA_JP, songs: SONGS_JP, tx: TX_JP, keys: KEYS.japan, font: "Inter", ride: "bike", sound: false, snow: false,
      // low hills around the cities, real mountains along the Tōkaidō and around Kyoto
      alps: p => .42 + .3 * smooth(.2, .3, p) * (1 - smooth(.36, .46, p)) + .22 * smooth(.66, .76, p) * (1 - smooth(.86, .9, p)) - .2 * smooth(.08, .16, p) * (1 - smooth(.22, .26, p)) }
  };
  let SET = SETS.korea;
  const zone = (L, i, a, b) => [(L.at + a) * TOTAL, ((SET.levels[i + 1] || { at: 1 }).at + b) * TOTAL];
  function useSet(id) {
    SET = SETS[id] || SETS.korea;
    ({ levels: LEVELS, landmarks: LANDMARKS, notes: NOTES, events: EVENTS, bonus: BONUS, bonusFx: BONUS_FX, fxIcon: FX_ICON, hero: HERO_LINES, excuse: EXCUSE, rca: RCA, songs: SONGS, tx: TX, keys: KEY, font: FF } = SET);
    KM = TX.km || 165;
    AZ = LEVELS.findIndex(L => L.azores); AZ0 = AZ >= 0 ? LEVELS[AZ].at : 2; AZ1 = AZ >= 0 ? LEVELS[AZ + 1].at : 2;
    AZD0 = AZ0 * TOTAL; AZD1 = AZ1 * TOTAL;
    const hi = LEVELS.findIndex(L => L.hilly || L.azores); [HD0, HD1] = hi >= 0 ? [LEVELS[hi].at * TOTAL, (LEVELS[hi + 1] || { at: 1 }).at * TOTAL] : [2 * TOTAL, 2 * TOTAL];
    const tr = LEVELS.findIndex(L => L.train); TRA = tr >= 0 ? zone(LEVELS[tr], tr, .012, -.008) : null; TR_M = reduced() ? 1.6 : 4;
    const gl = LEVELS.find(L => L.gates); GATES = gl ? gl.gates.map(p => p * TOTAL) : null;
    const zb = LEVELS.findIndex(L => L.zebra); ZEB = zb >= 0 ? zone(LEVELS[zb], zb, 0, 0) : null;
    NORIDE = LEVELS.map((L, i) => L.noRide ? zone(L, i, -.01, 0) : null).filter(Boolean);
    SND.on = read(KEY.sound, SET.sound);
  }
  useSet(DEFAULT_SET);
  let G = null, cv, ctx, W = 0, H = 0, dpr = 1, VW = 720, S = 1, TOP = 0, PX = 300, VK = 1, ZOOM = 1, TS = 1, raf = 0, last = 0;
  const bag = [];
  function reset() {
    G = { state: "title", t: 0, dist: 0, lives: 3, score: 0, y: 0, vy: 0, jumps: 0, buffer: 0, inv: 0, shake: 0, v: 0, v0: 0,
      fx: { massage: 0, yog: 0, wine: 0, shield: 0, moped: 0 }, slow: 1, giant: 1, shrink: 1, ph: 0, obs: [], bon: [], parts: [], pops: [], spl: [], lines: [], rockets: [], amb: [],
      nextObs: 560, nextBonus: 1500, lastType: "", seen: {}, endT: 0, hug: 0, cleared: 0, smashed: 0, picked: 0, closeCalls: 0,
      combo: 0, bestCombo: 0, level: 0, levelT: 0, noteIdx: 0, coinN: 0, coinT: -9, freeze: 0, flash: 0, flashCol: "255,255,255",
      sq: 1, sqv: 0, lean: 0, hair: 2, hlift: 0, camY: 0, zoom: 1, punch: 0, fwT: 0, her: names().her, me: names().me,
      count: 0, countStep: .6, countWords: [], countN: -1, ramp: 0, pendingBanner: -1, blocked: 0, sips: 0, coffeeDone: false,
      air: false, boost: 1, mopeds: 0, rides: 0, nextMoped: 1300, ts: 1, readT: 0, lightT: 4, bolt: null,
      best: read(KEY.best, 0), newBest: false, cardShown: false };
    bag.length = 0;
  }
  const progress = () => clamp(G.dist / TOTAL, 0, 1);
  const mult = () => 1 + Math.min(3, Math.floor(G.combo / 5));

  function layout() {
    W = dlg.clientWidth || innerWidth; H = dlg.clientHeight || innerHeight; dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.6e6 / Math.max(1, W * H)));
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    // big screens show the world at half scale (zoomed out), phones keep the close-up framing
    // monitors (mouse) show her about 28% smaller than touch tablets, so the world reads as a wide landscape
    const monitor = matchMedia("(hover: hover) and (pointer: fine)").matches, MON = .72;
    ZOOM = W >= 1100 && H >= 640 ? (monitor ? 2 / MON : 2) : W >= 900 && H >= 560 ? (monitor ? 1.5 / MON : 1.5) : 1;
    VW = clamp(VH * W / H, W > H ? 720 : 500, 1200) * ZOOM; S = W / VW; TOP = (H - VH * S) * (ZOOM > 2.4 ? .8 : ZOOM > 1 ? .72 : .6); PX = VW * (W > H ? .45 : .34);
    TS = clamp(1 / S, 1, 1.8); // labels, score pops and splashes keep a readable on-screen size when zoomed out
    VK = clamp((VW - PX) / 396, .8, 1); // narrow screens see less road ahead: run a little slower so reaction time stays the same
  }

  function weighted(list) { const sum = list.reduce((a, [, w]) => a + w, 0); let r = Math.random() * sum; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; }
  function spawnObstacle(p, v) {
    const wts = LEVELS[G.level].weights;
    const type = weighted(Object.keys(OBST).filter(k => (wts[k] || 0) > 0 && p >= OBST[k].min && !(k === "truck" && G.lastType === "truck")).map(k => [k, wts[k]]));
    const d = OBST[type], o = { type, x: VW + 40, w: d.w, h: d.h, v: pick(d.vars), seed: Math.random(), k: G.shrink, gap: 999 };
    o.wd = G.dist + o.x + o.w / 2 - PX; o.base = terrain(o.wd);
    if (!G.seen[type]) { G.seen[type] = 1; o.label = d.label; }
    G.obs.push(o); G.lastType = type;
    if (!o.label && Math.random() < .5) [[-34, 26], [d.w / 2, 46], [d.w + 34, 26]].forEach(([dx, dy]) => G.bon.push({ type: "heart", x: o.x + dx, h: d.h * G.shrink + dy, base: (o.base || 0), seed: Math.random() }));
    G.nextObs = G.dist + d.w + v * rand(1.12, 1.95) * (1 - .18 * p) + (type === "truck" ? v * .35 : 0);
  }
  function spawnBonus() {
    if (!bag.length) bag.push(...["cake", "massage", "yog", "wine"].sort(() => Math.random() - .5));
    const type = bag.pop(); let x = VW + 60;
    while (G.obs.some(o => x > o.x - 90 && x < o.x + o.w + 90)) x += 120;
    const b = { type, x, h: rand(118, 170), base: terrain(G.dist + x - PX), seed: Math.random() };
    if (!G.seen[type]) { G.seen[type] = 1; b.label = BONUS[type].label; }
    G.bon.push(b); G.nextBonus = G.dist + rand(2500, 3900);
  }
  function spawnMoped() {
    let x = VW + 80; while (G.obs.some(o => x > o.x - 80 && x < o.x + o.w + 80) || G.bon.some(b => Math.abs(b.x - x) < 60)) x += 90;
    G.bon.push({ type: "moped", x, h: rand(60, 150), base: terrain(G.dist + x - PX), seed: Math.random() });
    G.nextMoped = G.dist + rand(1000, 1700);
  }
  const riding = () => G.fx.moped > 0 || inAz(G.dist);

  /* ---------- juice: particles, splashes, flashes ---------- */
  function burst(x, y, n, cols, kind = "dot", spread = 1) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = rand(60, 260) * spread;
      G.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: rand(.5, 1.1), max: 1.1, col: pick(cols), size: rand(2, 5), kind, rot: rand(0, 6), vr: rand(-10, 10) }); }
    if (G.parts.length > 420) G.parts.splice(0, G.parts.length - 420);
  }
  const confetti = (x, y, n) => burst(x, y, n, ["#e8557a", "#ffd166", "#7cc4ff", "#8be38b", "#c9b4f0", "#fff"], "conf", 1.3);
  function popText(txt, x, y, col = "#111628") { G.pops.push({ txt, x, y, life: 1.1, col }); }
  function addScore(n, label, x, y, col) { G.score += n * (G.fx.wine > 0 ? 2 : 1); if (label) popText(label, x, y, col); }
  function splash(txt, x, y, o = {}) {
    if (G.spl.length > 5) G.spl.shift();
    G.spl.push({ txt, x, y, t: 0, life: o.life || .95, size: o.size || 20, col: o.col || "#ffd23f", ink: o.ink || "#1d2133", fg: o.fg || "#fff",
      rot: o.rot != null ? o.rot : rand(-.16, .16), spikes: o.spikes || 11, rays: !!o.rays, vy: o.vy == null ? -20 : o.vy });
  }
  const easeBack = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
  function drawSplash(c, s) {
    const k = s.t / s.life, a = clamp(k > .72 ? 1 - (k - .72) / .28 : 1, 0, 1), sc = easeBack(Math.min(1, s.t / .22)) * (1 + Math.max(0, k - .72) * .5);
    c.save(); c.globalAlpha = a; c.translate(s.x, s.y + s.vy * s.t); c.rotate(s.rot); c.scale(sc * TS, sc * TS);
    c.font = `italic 900 ${s.size}px ${FF}, system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    const R = Math.max(c.measureText(s.txt).width * .66, s.size * 1.3);
    if (s.rays) { c.save(); c.rotate(s.t * .9); for (let i = 0; i < 16; i++) { c.rotate(Math.PI / 8); c.globalAlpha = a * .17; c.fillStyle = i % 2 ? s.col : "#fff"; c.beginPath(); c.moveTo(0, 0); c.lineTo(R * 1.9, -R * .26); c.lineTo(R * 1.9, R * .26); c.fill(); } c.restore(); c.globalAlpha = a; }
    c.beginPath(); for (let i = 0; i < s.spikes * 2; i++) { const an = i / (s.spikes * 2) * Math.PI * 2, r = i % 2 ? R * .74 : R * (1.04 + .08 * Math.sin(i * 2.3)); c.lineTo(Math.cos(an) * r, Math.sin(an) * r * .6); }
    c.closePath(); c.fillStyle = s.col; c.fill(); c.lineWidth = 3; c.lineJoin = "round"; c.strokeStyle = s.ink; c.stroke();
    c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(-R * .2, -R * .2, R * .45, R * .13, -.2, 0, Math.PI * 2); c.fill();
    c.lineWidth = s.size * .24; c.strokeStyle = s.ink; c.strokeText(s.txt, 0, 1); c.fillStyle = s.fg; c.fillText(s.txt, 0, 1);
    c.restore();
  }
  function flash(col, a) { if (reduced()) return; G.flash = Math.max(G.flash, a); G.flashCol = col; }
  function shake(a) { if (!reduced()) G.shake = Math.max(G.shake, a); }
  function vibrate(p) { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* ignore */ } }

  /* ---------- actions ---------- */
  function press() {
    if (!G) return;
    if (G.state === "title") { start(); return; }
    if (G.state === "pause") { resume(); return; }
    if (G.state === "run") G.buffer = .14;
    else if (G.state === "count" && G.count < .25) G.buffer = .14;
  }
  function tryJump() {
    if (G.buffer <= 0) return;
    if (!G.air) { G.vy = JUMP; G.air = true; G.jumps = 1; G.buffer = 0; G.sq = 1.24; G.sqv = 0; SFX.jump(); burst(PX, GY - G.y, 7, ["#d6c49e", "#e9dcbf", "#fff"], "dot", .4); }
    else if (G.jumps < 2) {
      G.vy = DJUMP; G.jumps = 2; G.buffer = 0; G.sq = 1.28; G.sqv = 0; SFX.dbl();
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; G.parts.push({ x: PX, y: GY - G.y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 60, life: .45, max: .45, col: "#fff", size: 2.6, kind: "dot" }); }
      if (Math.random() < .3) splash(pick(["WHEE!", "BOING!", "HOP!"]), PX - 40, GY - G.y - 70, { size: 14, col: "#7cc4ff", life: .7 });
    }
  }
  function land(vy) {
    G.sq = clamp(.9 + vy / 6000, .72, .92); G.sqv = 0; if (vy < -600) SFX.land();
    burst(PX, GY - G.y, 6, ["#d6c49e", "#e9dcbf"], "dot", .35);
  }
  function clearObstacle(o, cx, hw) {
    o.cleared = true; G.cleared++; G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
    const m = mult(), nth = G.seen[o.type] = (G.seen[o.type] || 1) + 1;
    addScore(25 * m, nth <= 3 ? `+${25 * m} ${pick(OBST[o.type].ok)}` : `+${25 * m}`, cx, GY - (o.base || 0) - o.h * o.k - 24, "#2f9b8f");
    SFX.clear(G.combo);
    if (o.gap < 14) { G.closeCalls++; addScore(15, null); splash(pick(["CLOSE ONE!", "PHEW!", "NAILED IT!"]), cx, GY - (o.base || 0) - o.h * o.k - 70, { size: 15, col: "#8be38b", life: .8 }); SFX.close(); }
    const word = COMBO_WORDS[G.combo];
    if (word) { splash(word, PX + 140, GY - 200, { size: 22, col: "#ff9f43", rays: true, life: 1.2 }); SFX.combo(); comboPop(); confetti(PX + 140, GY - 200, 24); }
    updateCombo();
  }
  function crashMoped(o) {
    o.hit = true; G.fx.moped = 0; G.inv = 1.3; G.freeze = .08; shake(.35); flash("255,200,80", .3); SFX.hit(); SFX.sad(); vibrate(60);
    splash(TX.rideCrash || "MOPED IN THE SHOP!", PX + 20, GY - G.y - 150, { size: 18, col: "#ffb347", life: 1.1 });
    burst(PX + 10, GY - G.y - 20, 18, ["#2fb3a0", "#1d2133", "#fff"], "conf", 1.2);
    G.combo = 0; updateCombo(); updateFx(true); quip(TX.rideCrashQuip || "The moped is in the shop 🔧 Running again — no hearts lost.");
  }
  function startMoped() {
    G.fx.moped = FX_LIFE.moped; G.rides++; G.punch = .06; flash("255,230,150", .35); SFX[TX.rideSfx || "vroom"](); vibrate([20, 40, 20]);
    splash(TX.rideStart || "VROOOM! 🛵", Math.min(VW - 140, PX + 200), GY - 210, { size: 28, col: "#ffd166", rays: true, life: 1.3, vy: -6 });
    confetti(PX, GY - G.y - 60, 30); updateFx(true); quip(TX.rideQuip || "Rental moped unlocked! Faster for 8 seconds — still jump the obstacles 🛵", true);
  }
  function hurt(o) {
    o.hit = true; G.lives--; G.inv = 1.6; G.freeze = .09; shake(.4); flash("255,60,80", .28); SFX.hit(); vibrate(70); updateLives(-1);
    splash(pick(HIT_WORD[o.type]), PX + 10, GY - G.y - 150, { size: 20, col: "#ff5a6e", life: 1 });
    burst(PX + 10, GY - G.y - 60, 16, ["#e23b4e", "#ffb3c1", "#fff"]);
    const lost = G.combo >= 5; G.combo = 0; updateCombo();
    if (G.lives <= 0) gameOver(); else quip(lost ? `${pick(OBST[o.type].hit)} (combo lost 💔)` : pick(OBST[o.type].hit));
  }
  function smash(o) {
    o.smashed = true; G.smashed++; G.freeze = .05; shake(.25); G.punch = .05; SFX.smash(); vibrate(30);
    burst(o.x + o.w / 2, GY - (o.base || 0) - o.h / 2, 30, o.type === "truck" ? ["#3b62d8", "#fff", "#1d2133"] : o.type === "paper" ? ["#f2c14e", "#7fb3e6", "#fff", "#f19a8f"] : ["#e23b4e", "#fff", "#f2a25c"], "conf", 1.5);
    splash(pick(SMASH_WORD), o.x + o.w / 2, GY - (o.base || 0) - o.h - 30, { size: 22, col: "#7cc4ff", life: .8 });
    addScore(50, "+50", o.x + o.w / 2, GY - (o.base || 0) - o.h - 10, "#4f8fe6");
  }
  function block(o) {
    o.smashed = true; G.blocked++; SFX.blocked(); G.punch = .03; vibrate(20);
    burst(o.x + o.w / 2, GY - (o.base || 0) - o.h / 2, 22, ["#5ee0c8", "#fff", "#b8fff1"], "spark", 1.1);
    splash(pick(["NOPE!", "BLOCKED!", "NOT TODAY!", "DENIED!"]), o.x + o.w / 2, GY - (o.base || 0) - o.h - 30, { size: 18, col: "#5ee0c8", life: .8 });
    addScore(25, "+25", o.x + o.w / 2, GY - (o.base || 0) - o.h - 10, "#2fb3a0");
  }
  function collect(b) {
    b.taken = true;
    if (b.type === "moped") {
      G.mopeds = Math.min(3, G.mopeds + 1); SFX.mopedTok(G.mopeds); burst(b.x, GY - (b.base || 0) - b.h, 12, ["#5ee0c8", "#fff", "#ffd166"], "spark", .7);
      if (G.mopeds >= 3 && G.fx.moped <= 0) { G.mopeds = 0; startMoped(); }
      else splash(`${FX_ICON.moped[0]} ${G.mopeds}/3`, b.x, GY - (b.base || 0) - b.h - 30, { size: 15, col: "#5ee0c8", life: .8 });
      updateFx(true); return;
    }
    if (b.type === "heart") {
      G.coinN = G.t - G.coinT < 1.2 ? G.coinN + 1 : 0; G.coinT = G.t; SFX.coin(G.coinN);
      addScore(10, "+10", b.x, GY - (b.base || 0) - b.h - 14, "#e8557a"); burst(b.x, GY - (b.base || 0) - b.h, 8, ["#e8557a", "#ffd1dc", "#fff"], "spark", .5); return;
    }
    const f = BONUS_FX[b.type]; G.picked++; SFX[b.type](); vibrate([15, 30, 15]); G.punch = .06; flash(f.flash, .4);
    splash(f.txt, Math.min(VW - 120, PX + 190), 92, { size: 28, col: f.col, rays: true, life: 1.4, vy: -6, rot: rand(-.06, .06) });
    confetti(b.x, GY - (b.base || 0) - b.h, 40);
    if (b.type === "cake") { if (G.lives < 5) { G.lives++; updateLives(1); addScore(100, "+1 ❤️", b.x, GY - (b.base || 0) - b.h - 20, "#e8557a"); } else addScore(300, "+300", b.x, GY - (b.base || 0) - b.h - 20, "#d59a17"); }
    else { G.fx[b.type] = FX_LIFE[b.type]; addScore(100, "+100", b.x, GY - (b.base || 0) - b.h - 20, "#d59a17"); updateFx(true); }
    quip(BONUS[b.type].quip, true);
  }
  function showLevel(li) {
    levelBanner(li);
    if (li > 0) { SFX.level(); flash("255,255,255", .45); G.punch = .04; confetti(PX, GY - 140, 30); }
  }
  function enterLevel(li) {
    G.level = li; G.levelT = 0; musicLevel(li);
    if (LEVELS[li].noRide && G.fx.moped > 0) { G.fx.moped = 0; updateFx(true); if (TX.noRide) setTimeout(() => quip(TX.noRide), 400); }
    if (EVENTS[li]) openEvent(li); else showLevel(li);
  }
  /* countdown: the world holds still while the numbers pop, then GO eases her back up to speed */
  function countdown(words, stepT, ramp) {
    G.state = "count"; G.countWords = words; G.countStep = stepT; G.count = words.length * stepT; G.countN = -1; G.ramp = ramp; G.buffer = 0;
  }
  function countTick(dt) {
    G.count -= dt;
    const n = Math.ceil(G.count / G.countStep);
    if (n !== G.countN && n > 0) { G.countN = n; const w = G.countWords[G.countWords.length - n]; splash(w, PX + 70, GY - 185, { size: w.length > 2 ? 26 : 40, col: "#ffd166", life: G.countStep * .96, vy: 0, rot: rand(-.08, .08), spikes: 9 }); SFX.tick(n); }
    if (G.count > 0) return;
    G.state = "run"; G.countN = -1; musicDuck(false);
    splash("GO!", PX + 70, GY - 185, { size: 44, col: "#8be38b", rays: true, life: .85, vy: -14, rot: -.06 }); SFX.go();
    if (G.pendingBanner >= 0) { showLevel(G.pendingBanner); G.pendingBanner = -1; G.levelT = 0; }
  }
  function start() {
    const best = G.best; reset(); G.best = best; hideCard(); dlg.focus({ preventScroll: true });
    musicStart(0); G.level = 0; G.pendingBanner = 0; updateLives(0); updateFx(true); updateCombo();
    countdown(["3", "2", "1"], .6, 0);
  }
  function pause() { if (G.state !== "run" && G.state !== "count") return; G.state = "pause"; musicDuck(true); showCard("pause"); }
  function resume() { if (G.state !== "pause") return; hideCard(); dlg.focus({ preventScroll: true }); last = performance.now(); countdown(["READY?"], .8, .45); }

  /* ---------- level events ---------- */
  let evLi = 0, evDone = false;
  function openEvent(li) {
    G.state = "event"; evLi = li; evDone = false; G.pendingBanner = li; musicDuck(true); vibrate(25);
    G.obs = G.obs.filter(o => o.x > PX + 330 || o.x + o.w < PX - 30);
    G.nextObs = Math.max(G.nextObs, G.dist + 380);
    showCard("event", li);
  }
  function chooseEvent(i) {
    if (G.state !== "event" || evDone) return;
    evDone = true;
    const ev = EVENTS[evLi], o = ev.opts[i], fill = t => t.replace(/\{me\}/g, G.me).replace(/\{her\}/g, G.her);
    const opts = hud.card.querySelector(".nvx-opts"), btn = o && hud.card.querySelector(`.nvx-opt[data-i="${i}"]`);
    if (opts) opts.classList.add("chosen");
    if (btn) { btn.classList.add("pick"); domBurst(btn, 22); }
    if (opts) later(() => opts.querySelectorAll(".nvx-opt:not(.pick)").forEach(b => b.classList.add("gone")), reduced() ? 0 : 260);
    if (o) {
      SFX.choose();
      if (o.fx === "points") addScore(o.v, null);
      else if (o.fx === "life") { if (G.lives < 5) { G.lives++; updateLives(1); } else addScore(200, null); }
      else { G.fx[o.fx] = FX_LIFE[o.fx]; if (SFX[o.fx]) SFX[o.fx](); updateFx(true); }
    } else SFX.sad();
    const ava = hud.card.querySelector(".nvx-ava"); if (ava) { ava.classList.remove("happy"); void ava.offsetWidth; ava.classList.add("happy"); }
    const sp = hud.card.querySelector(".nvx-speech"); if (sp) sp.classList.add("reply");
    typeInto(hud.card.querySelector(".nvx-speech .nvx-typed"), o ? fill(o.reply) : "Left on read 👀 …they will call again.", () => {
      const nx = hud.card.querySelector(".nvx-tapnext"); if (nx) nx.classList.add("on");
      later(endEvent, reduced() ? 900 : 1300);
    });
  }
  function endEvent() {
    if (G.state !== "event") return;
    hideCard(); dlg.focus({ preventScroll: true }); countdown(["READY?"], .8, .5);
  }
  function saveBest() { const s = Math.round(G.score); if (s > G.best) { G.best = s; G.newBest = true; write(KEY.best, s); refreshMenu(); } }
  function gameOver() { G.state = "over"; G.endT = 0; G.v0 = G.v; saveBest(); musicStop(.3); setTimeout(() => SFX.over(), 250); }
  function finish() {
    G.state = "finish"; G.endT = 0; G.vy = Math.max(G.vy, 0); G.combo = 0; updateCombo();
    addScore(500 + G.lives * 100, null); splash(TX.finish || "MÜNCHEN!", PX + 40, GY - 210, { size: 30, col: "#ffd166", rays: true, life: 1.6, vy: -4 });
    saveBest(); SFX.win(); flash("255,240,200", .5); musicDuck(true);
  }

  /* ---------- simulation (fixed 120 Hz steps) ---------- */
  function step(h) {
    const p = progress();
    for (const k in G.fx) G.fx[k] = Math.max(0, G.fx[k] - h);
    const e4 = 1 - Math.exp(-h * 4);
    G.slow = lerp(G.slow, G.fx.massage > 0 ? .55 : 1, e4);
    G.giant = lerp(G.giant, G.fx.yog > 0 ? 1.45 : 1, 1 - Math.exp(-h * 6));
    G.shrink = lerp(G.shrink, G.fx.wine > 0 ? .58 : 1, e4);
    G.inv = Math.max(0, G.inv - h); G.buffer = Math.max(0, G.buffer - h);
    let v = 0;
    G.boost = lerp(G.boost, G.fx.moped > 0 ? 1.45 : inAz(G.dist) ? 1.1 : 1, 1 - Math.exp(-h * 3));
    if (G.state === "run") { G.ramp = Math.min(1, G.ramp + h * 1.6); v = (300 + 170 * p) * VK * G.slow * G.boost * (.25 + .75 * G.ramp * G.ramp * (3 - 2 * G.ramp)); const rem = TOTAL - G.dist; if (rem < 560) v = Math.min(v, 28 + rem * .85); }
    else if (G.state === "over") v = G.v0 * Math.max(0, 1 - G.endT * 2.4);
    G.v = v; const dx = v * h; G.dist = Math.min(TOTAL, G.dist + dx);
    G.ph += h * (v > 0 ? 9 + v / 300 * 5 : 0);
    if (G.state === "run") tryJump();
    const gh = terrain(G.dist);
    if (G.air) {
      const vyBefore = G.vy; G.vy -= GRAV * h; G.y += G.vy * h;
      if (G.y <= gh) { G.y = gh; G.air = false; G.vy = 0; G.jumps = 0; if (G.state !== "over") land(vyBefore); }
    } else { G.y = gh; G.vy = 0; G.jumps = 0; }
    if (G.state === "run") {
      if (G.dist >= G.nextObs && G.dist < TOTAL - 1400) spawnObstacle(p, v / G.slow);
      if (G.dist >= G.nextBonus && G.dist < TOTAL - 1400) spawnBonus();
      if (G.dist >= G.nextMoped && G.dist < TOTAL - 1400) { if (G.fx.moped > 0 || noRide(G.dist + VW) || noRide(G.dist)) G.nextMoped = G.dist + 400; else spawnMoped(); }
      const li = levelAt(p); if (li !== G.level) enterLevel(li);
      // notes wait while a level pop-up is open, so they are never hidden behind it
      while (G.state === "run" && G.levelT > 3.3 && G.noteIdx < NOTES.length && p >= NOTES[G.noteIdx].p) showNote(NOTES[G.noteIdx++]);
    }
    G.obs.forEach(o => { o.x -= dx; o.k = G.shrink; }); G.bon.forEach(b => { b.x -= dx; });
    G.parts.forEach(q => { q.x -= dx * .9; }); G.lines.forEach(l => { l.x -= dx * 2.2; });
    G.obs = G.obs.filter(o => o.x + o.w > -160); G.bon = G.bon.filter(b => !b.taken && b.x > -80);
    if (G.state === "run") {
      const gs = G.giant, ride = riding(), pl = PX - (ride ? 24 : 12) * gs, pr = PX + (ride ? 30 : 12) * gs, cy = G.y + 55 * gs;
      for (const o of G.obs) {
        if (o.hit || o.smashed) continue;
        const cx = o.x + o.w / 2, hw = o.w * o.k / 2 - 7, top = o.h * o.k - 5, pb = G.y - (o.base || 0);
        if (pr > cx - hw && pl < cx + hw) {
          if (pb < top) { if (G.god) continue; if (G.fx.yog > 0) smash(o); else if (G.fx.shield > 0) block(o); else if (G.inv <= 0) { if (G.fx.moped > 0) crashMoped(o); else hurt(o); } if (G.state !== "run") break; continue; }
          o.gap = Math.min(o.gap, pb - top);
        }
        if (!o.cleared && cx + hw < pl) clearObstacle(o, cx, hw);
      }
      for (const b of G.bon) { if (b.taken) continue; const r = 34 * gs + (b.type === "heart" ? 10 : b.type === "moped" ? 16 : 20); if (Math.hypot(b.x - PX, b.h + (b.base || 0) - cy) < r) collect(b); }
      G.score += dx * .02 * (G.fx.wine > 0 ? 2 : 1);
      if ((v > 400 || G.fx.yog > 0 || G.fx.moped > 0) && Math.random() < h * 30) G.lines.push({ x: VW + 20, y: rand(GY - 230, GY - 8), len: rand(40, 110), a: rand(.25, .5) });
      if (TOTAL - G.dist < 1) { G.dist = TOTAL; finish(); }
    }
    G.lines = G.lines.filter(l => l.x + l.len > -20);
    if (G.state === "finish" || G.state === "over") G.endT += h;
    if (G.state === "finish") G.hug = Math.min(1, G.hug + h * .9);
  }

  /* ---------- per-frame visuals ---------- */
  function ambType() { return LEVELS[G.level].amb; }
  function ambSpawn(q, init) {
    const type = ambType(), yTop = -TOP / S; q.type = type; q.ph = rand(0, 6); q.life = rand(4, 9);
    q.x = rand(-20, VW + 60);
    if (type === "rain") { q.y = init ? rand(yTop, GY) : yTop - 10; q.vx = rand(-170, -120); q.vy = rand(560, 680); q.s = rand(8, 16); q.col = "205,218,232"; q.x = rand(-20, VW + 200); return; }
    if (type === "fireflies") { q.y = rand(GY - 150, GY - 10); q.vx = rand(-20, 10); q.vy = rand(-8, 8); q.s = rand(1.4, 2.6); q.col = "255,230,120"; }
    else if (type === "neon") { q.y = rand(GY - 200, GY - 16); q.vx = rand(-20, 10); q.vy = rand(-8, 8); q.s = rand(1.4, 2.6); q.col = pick(["255,80,170", "70,220,255", "255,210,70", "170,120,255"]); }
    else if (type === "motes") { q.y = init ? rand(yTop, GY) : GY + 10; q.vx = rand(-40, -10); q.vy = rand(-14, -6); q.s = rand(1, 2.2); q.col = "255,255,255"; }
    else { q.y = init ? rand(yTop, GY) : yTop - 10; q.vx = type === "snow" ? rand(-30, -8) : rand(-70, -30); q.vy = type === "snow" ? rand(16, 36) : rand(24, 48); q.s = type === "snow" ? rand(1.4, 3) : rand(2.4, 4);
      q.col = type === "snow" ? "255,255,255" : type === "leaves" ? pick(["233,130,58", "217,87,47", "242,179,61", "201,72,58"]) : pick(["255,170,200", "255,255,255", "255,214,232"]); }
  }
  function visuals(dt) {
    const run = G.state === "run";
    G.sqv += ((1 - G.sq) * 260 - G.sqv * 16) * dt; G.sq += G.sqv * dt;
    const ride = riding(), gh = terrain(G.dist);
    const leanT = G.state === "over" ? 0 : G.air ? clamp(.08 - G.vy / 6000, -.08, .22) * (ride ? .6 : 1) : ride ? -Math.atan(slopeAt(G.dist)) * .9 + .02 : run ? .04 + (G.v - 300) / 5000 : 0;
    G.lean = lerp(G.lean, leanT, 1 - Math.exp(-dt * 8));
    G.hair = lerp(G.hair, G.air ? 10 : ride && run ? 12 : run ? 5 + G.v / 110 : 1.5, 1 - Math.exp(-dt * 5));
    G.hlift = lerp(G.hlift, G.air ? clamp(G.vy / 60, -12, 4) : ride && run ? -4 : run ? -2 : 0, 1 - Math.exp(-dt * 7));
    G.camY = lerp(G.camY, clamp(gh * .6 + (G.y - gh) * .22, 0, 80), 1 - Math.exp(-dt * 6));
    G.zoom = lerp(G.zoom, G.state === "finish" ? (ZOOM > 2.4 ? 1.8 : 1.28) : 1, 1 - Math.exp(-dt * (G.state === "finish" ? 1.4 : 5)));
    G.punch = Math.max(0, G.punch - dt * .25); G.flash = Math.max(0, G.flash - dt * 2.6); G.shake = Math.max(0, G.shake - dt);
    if (run) G.levelT += dt;
    if (run && inAz(G.dist)) { G.lightT -= dt; if (G.lightT <= 0) { G.lightT = rand(5, 10); flash("235,240,255", .5); G.bolt = { x: rand(VW * .15, VW * .9), t: .22, seed: Math.random() }; setTimeout(SFX.thunder, 220); } }
    if (G.bolt) { G.bolt.t -= dt; if (G.bolt.t <= 0) G.bolt = null; }
    const ambMax = Math.round((W < 600 ? 22 : 36) * VW / (W < 600 ? 500 : 720) * (ambType() === "rain" ? 1.8 : 1));
    if (G.amb.length < ambMax) { const q = {}; ambSpawn(q, true); G.amb.push(q); } else if (G.amb.length > ambMax + 8) G.amb.length = ambMax;
    const yTop = -TOP / S - 20;
    G.amb.forEach(q => {
      q.ph += dt; q.life -= dt;
      q.x += (q.vx + (q.type === "rain" ? 0 : Math.sin(q.ph * 1.7) * 14)) * dt - G.v * dt * .25; q.y += (q.vy + (q.type === "fireflies" || q.type === "neon" ? Math.sin(q.ph * 2.3) * 12 : 0)) * dt;
      if (q.x < -30 || q.y > GY + 60 || q.y < yTop - 20 || ((q.type === "fireflies" || q.type === "neon") && q.life < 0) || (q.type !== ambType() && Math.random() < dt * .8)) ambSpawn(q, false);
    });
    G.spl.forEach(s => { s.t += dt; }); G.spl = G.spl.filter(s => s.t < s.life);
    G.parts.forEach(q => { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.kind === "heart" ? -40 : q.kind === "spark" ? 140 : q.kind === "conf" ? 260 : 520) * dt; if (q.kind === "conf") { q.vx *= 1 - dt * 1.6; q.rot += q.vr * dt; } else if (q.kind === "spark") { q.vx *= 1 - dt * 1.5; q.vy *= 1 - dt * 1.2; } q.life -= dt; });
    G.parts = G.parts.filter(q => q.life > 0);
    G.pops.forEach(q => { q.y -= 40 * dt; q.life -= dt; }); G.pops = G.pops.filter(q => q.life > 0);
    if (G.state === "finish") {
      if (Math.random() < dt * 6) burst(PX + 52, GY - 120, 1, ["#e8557a", "#ff8fab"], "heart", .35);
      G.fwT -= dt; if (G.fwT <= 0 && G.endT > .4) { G.fwT = rand(.35, .7); G.rockets.push({ x: rand(VW * .2, VW * .95), y: GY, vy: -rand(330, 420), tgt: rand(40, 150), col: pick(["#ff6b9a", "#ffd166", "#7cc4ff", "#8be38b", "#c9b4f0", "#fff"]) }); }
      if (G.endT > 2.6 && !G.cardShown) showCard("win");
    }
    G.rockets.forEach(r => { r.y += r.vy * dt; if (r.y <= r.tgt) { r.done = true; SFX.pop(); for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, sp = rand(90, 170); G.parts.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(1, 1.6), max: 1.6, col: r.col, size: rand(1.6, 2.6), kind: "spark" }); } } });
    G.rockets = G.rockets.filter(r => !r.done);
    if (G.state === "over" && G.endT > 1 && !G.cardShown) showCard("over");
  }

  function update(dt) {
    G.t += dt; visuals(dt); cardTick(dt);
    engine(G.state === "run" && riding() && SET.ride !== "bike", G.v / 400);
    if (G.state === "count") { countTick(dt); if (G.state === "count") return; }
    if (G.state === "title" || G.state === "pause" || G.state === "event") return;
    if (G.freeze > 0) { G.freeze -= dt; return; }
    // a phone notification is on screen: the world slows right down so it can be read
    if (G.state === "run") G.readT = Math.max(0, G.readT - dt);
    G.ts = lerp(G.ts, G.readT > 0 && G.state === "run" ? .3 : 1, 1 - Math.exp(-dt * (G.readT > 0 ? 8 : 2.5)));
    let acc = dt * G.ts; while (acc > 1e-6 && G.state !== "event") { const h = Math.min(acc, 1 / 120); step(h); acc -= h; }
    updateHud();
  }

  /* ---------- rendering ---------- */
  /* Japan: the Fushimi Inari gate tunnel along the climb (drawn behind her, on the terrain) */
  function gates(c, terr) {
    const [g0, g1] = GATES, sp = 30, last = Math.floor((g1 - g0) / sp);
    for (let k = Math.max(0, Math.ceil((G.dist - PX - 60 - g0) / sp)); k <= last; k++) {
      const x = PX + (g0 + k * sp - G.dist); if (x > VW + 60) break;
      const big = k === 0 || k === last, yb = GY + 2 - terr(x), h = big ? 132 : 112;
      c.fillStyle = "#c93a17"; c.fillRect(x - 16, yb - h + 14, 32, 6);
      c.fillStyle = "#1d2133"; c.beginPath(); c.moveTo(x - 18 - (big ? 8 : 0), yb - h - 2); c.quadraticCurveTo(x, yb - h + 3, x + 18 + (big ? 8 : 0), yb - h - 2); c.lineTo(x + 17 + (big ? 8 : 0), yb - h - 9); c.quadraticCurveTo(x, yb - h - 4, x - 17 - (big ? 8 : 0), yb - h - 9); c.closePath(); c.fill();
      c.fillStyle = "#e0471f"; c.fillRect(x - 17, yb - h - 1, 34, 5); c.fillRect(x - 4.5, yb - h, 9, h);
      c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(x - 3.5, yb - h + 4, 2, h - 16);
      c.fillStyle = "#1d2133"; c.fillRect(x - 5.5, yb - 12, 11, 12);
    }
  }
  /* Japan: zebra crossings on the road through Shibuya */
  function zebras(c) {
    const [z0, z1] = ZEB, sp = 820;
    for (let k = Math.max(0, Math.floor((G.dist - PX - 200 - z0) / sp)); z0 + k * sp < z1; k++) {
      const x = PX + (z0 + 300 + k * sp - G.dist); if (x > VW + 40) break; if (x < -200) continue;
      c.fillStyle = "rgba(255,255,255,.92)"; for (let j = 0; j < 9; j++) c.fillRect(x + j * 18, GY - 1, 11, 15);
    }
  }
  /* sub-path rounded rectangle (no beginPath, so several can share one path) */
  function rrSub(c, x, y, w, h, r) { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* Japan: a cut-away Shinkansen car spanning the train stretch — she runs down the aisle, the scenery rushes past the windows */
  function trainCar(c, t, D) {
    const [A, B] = TRA, x0 = PX + (A - G.dist), x1 = PX + (B - G.dist);
    if (x1 < -260 || x0 > VW + 260) return;
    const roof = GY - 262, wTop = GY - 178, wH = 74, l = Math.max(x0, -60), r = Math.min(x1, VW + 60), spW = 170;
    const nose = (xe, dir) => {
      c.save(); c.translate(xe, 0); c.scale(dir, 1);
      c.fillStyle = "#f5f7fa"; c.beginPath(); c.moveTo(0, roof); c.bezierCurveTo(70, roof, 150, GY - 130, 200, GY - 24); c.quadraticCurveTo(206, GY - 6, 192, GY + 4); c.lineTo(0, GY + 34); c.closePath(); c.fill();
      c.strokeStyle = "#1d4fa3"; c.lineWidth = 5; c.beginPath(); c.moveTo(0, GY - 96); c.bezierCurveTo(60, GY - 96, 140, GY - 70, 198, GY - 22); c.stroke();
      c.strokeStyle = "#1d4fa3"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, GY - 86); c.bezierCurveTo(60, GY - 86, 130, GY - 64, 186, GY - 14); c.stroke();
      c.fillStyle = "#1d2a4d"; c.beginPath(); c.moveTo(40, roof + 18); c.quadraticCurveTo(96, roof + 26, 120, GY - 150); c.lineTo(84, GY - 150); c.quadraticCurveTo(70, roof + 40, 40, roof + 36); c.closePath(); c.fill();
      c.fillStyle = "#fff7c2"; c.beginPath(); c.ellipse(176, GY - 34, 6, 3, .5, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(17,22,40,.18)"; c.fillRect(0, roof, 4, GY + 34 - roof);
      c.restore();
    };
    if (r > l) {
      // back wall with the windows cut out
      const k0 = Math.floor((G.dist - PX + l - A - 50) / spW) - 1, k1 = Math.ceil((G.dist - PX + r - A) / spW);
      c.beginPath(); c.rect(l, roof, r - l, GY - roof);
      const wins = [];
      for (let k = Math.max(0, k0); k <= k1; k++) { const wx = PX + (A + 60 + k * spW - G.dist); if (wx + 124 > B - G.dist + PX - 30) break; wins.push(wx); rrSub(c, wx, wTop, 124, wH, 14); }
      const wall = c.createLinearGradient(0, roof, 0, GY); wall.addColorStop(0, "#f1efe9"); wall.addColorStop(.62, "#e7e3da"); wall.addColorStop(.63, "#d6d0c4"); wall.addColorStop(1, "#cbc4b6");
      c.fillStyle = wall; c.fill("evenodd");
      // glass sheen + the scenery streaking past
      c.save(); c.beginPath(); wins.forEach(wx => rrSub(c, wx, wTop, 124, wH, 14)); c.clip();
      c.fillStyle = "rgba(200,225,255,.12)"; c.fillRect(l, wTop, r - l, wH);
      if (!reduced()) { c.strokeStyle = "rgba(255,255,255,.45)"; c.lineWidth = 1; for (let i = 0; i < 16; i++) { const span = VW + 400, x = ((hash(i * 3.3) * span - D * 1.4) % span + span) % span - 200, y = wTop + 6 + hash(i * 7.1) * (wH - 12); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 + hash(i) * 60, y); c.stroke(); } }
      c.restore();
      c.strokeStyle = "#b9b3a6"; c.lineWidth = 3; wins.forEach(wx => { c.beginPath(); rrSub(c, wx, wTop, 124, wH, 14); c.stroke(); });
      c.fillStyle = "rgba(255,255,255,.5)"; wins.forEach(wx => c.fillRect(wx + 8, wTop + 4, 30, 3));
      // ceiling, luggage rack with suitcases and seat numbers
      c.fillStyle = "#f8f8f6"; c.fillRect(l, roof, r - l, 22); c.fillStyle = "rgba(255,250,220,.9)"; c.fillRect(l, roof + 22, r - l, 4);
      c.fillStyle = "#9aa0ad"; c.fillRect(l, GY - 206, r - l, 5); c.fillStyle = "#c4c8d2"; c.fillRect(l, GY - 201, r - l, 2);
      for (let k = Math.max(0, k0); k <= k1; k++) { const sx = PX + (A + 60 + k * spW - G.dist);
        if (hash(k * 5.1) > .45) { c.fillStyle = ["#e8557a", "#3b62d8", "#2fb3a0", "#ffd166"][k % 4]; rr(c, sx + 20 + hash(k) * 50, GY - 230, 34, 24, 4); c.fill(); }
        c.fillStyle = "#fff"; rr(c, sx + 46, GY - 199, 30, 11, 2); c.fill(); text(c, `${k + 1}E`, sx + 61, GY - 193.5, 6.6, "#1d4fa3", 900); }
      // seats in profile (facing the direction of travel), sleepy passengers
      for (let k = Math.max(0, k0 * 2); k <= k1 * 2 + 1; k++) {
        const sx = PX + (A + 56 + k * spW / 2 - G.dist); if (sx < l - 60 || sx > r + 20 || sx > PX + (B - G.dist) - 80) continue;
        const busy = hash(k * 2.7) > .38;
        if (busy) {
          c.fillStyle = ["#3a4058", "#5b4a3a", "#2f3650"][k % 3]; rr(c, sx + 4, GY - 82, 18, 34, 6); c.fill();
          const nod = Math.sin(t * 1.3 + k) * .12; c.save(); c.translate(sx + 14, GY - 90); c.rotate(.35 + nod);
          c.fillStyle = P.skin; c.beginPath(); c.arc(0, 0, 8, 0, Math.PI * 2); c.fill(); c.fillStyle = k % 4 ? "#1d1d24" : "#8a8a90"; c.beginPath(); c.arc(-1, -2, 8.4, Math.PI * .95, Math.PI * 2.05); c.fill();
          c.strokeStyle = "#2b1f1d"; c.lineWidth = 1; c.beginPath(); c.moveTo(2, 1); c.lineTo(5, 1); c.stroke(); c.restore();
          if (k % 3 === 0) { const z = (t * .6 + hash(k)) % 1; c.globalAlpha = 1 - z; text(c, "z", sx + 24 + z * 6, GY - 104 - z * 14, 7 + z * 4, "#4b5270", 900); c.globalAlpha = 1; }
        }
        c.save(); c.translate(sx, GY - 46); c.rotate(-.12);
        c.fillStyle = "#2c5aa0"; rr(c, -6, -66, 13, 70, 6); c.fill(); c.fillStyle = "#f4f4f2"; rr(c, -7, -66, 15, 16, 5); c.fill(); c.restore();
        c.fillStyle = "#2c5aa0"; rr(c, sx - 2, GY - 50, 34, 10, 4); c.fill(); c.fillStyle = "#3a3f5c"; c.fillRect(sx + 6, GY - 40, 5, 34); c.fillRect(sx - 2, GY - 8, 22, 4);
        c.fillStyle = "#8d93a6"; rr(c, sx - 4, GY - 60, 26, 4, 2); c.fill();
      }
      // floor and under-floor: the aisle she runs on, then bogies on the rails
      c.fillStyle = "#4b5470"; c.fillRect(l, GY - 2, r - l, 16); c.fillStyle = "rgba(255,255,255,.12)"; c.fillRect(l, GY - 2, r - l, 2);
      c.fillStyle = "#f5f7fa"; c.fillRect(l, GY + 14, r - l, 22); c.fillStyle = "#1d4fa3"; c.fillRect(l, GY + 20, r - l, 4);
      c.fillStyle = "#3a3f5c"; c.fillRect(-60, GY + 50, VW + 120, 3);
      for (let k = Math.max(0, Math.floor((G.dist - PX + l - A) / 340)); ; k++) { const bx = PX + (A + 80 + k * 340 - G.dist); if (bx > r - 40 || bx > PX + (B - G.dist) - 100) break;
        c.fillStyle = "#2a2f45"; c.fillRect(bx - 4, GY + 36, 64, 8); [bx + 6, bx + 50].forEach(wx => { c.fillStyle = "#1d2133"; c.beginPath(); c.arc(wx, GY + 44, 8, 0, Math.PI * 2); c.fill(); c.fillStyle = "#8d93a6"; c.beginPath(); c.arc(wx, GY + 44, 2.6, 0, Math.PI * 2); c.fill(); }); }
      // the roof outside: white shell, a pantograph or two
      c.fillStyle = "#f5f7fa"; c.fillRect(l, roof - 16, r - l, 16); c.fillStyle = "rgba(17,22,40,.12)"; c.fillRect(l, roof - 1, r - l, 1);
      c.fillStyle = "#1d4fa3"; c.fillRect(l, roof - 6, r - l, 2);
      [A + 900, B - 1100].forEach(px => { const x = PX + (px - G.dist); if (x < l - 40 || x > r + 40) return;
        c.strokeStyle = "#5b6178"; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 18, roof - 16); c.lineTo(x, roof - 40); c.lineTo(x + 18, roof - 16); c.moveTo(x - 14, roof - 44); c.lineTo(x + 14, roof - 44); c.moveTo(x, roof - 40); c.lineTo(x, roof - 44); c.stroke(); });
    }
    nose(x0, -1); nose(x1, 1);
  }
  /* Japan rain: she runs with a ¥500 umbrella on her shoulder */
  function umbrellaOn(c, t, mode) {
    c.save(); c.translate(2, -70); c.rotate(-.5 + (mode === "run" ? Math.sin(G.ph) * .04 : 0));
    c.strokeStyle = "#5b6178"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 10); c.lineTo(0, -62); c.stroke();
    c.fillStyle = "rgba(232,85,122,.82)"; c.beginPath(); c.moveTo(-38, -56);
    for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI; c.lineTo(Math.cos(a) * 38, -60 + Math.sin(a) * 22 + (k % 2 ? 0 : 4)); }
    c.closePath(); c.fill(); c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = 1; for (let k = 1; k < 8; k++) { const a = Math.PI + k / 8 * Math.PI; c.beginPath(); c.moveTo(0, -82); c.lineTo(Math.cos(a) * 38, -60 + Math.sin(a) * 22); c.stroke(); }
    c.fillStyle = "rgba(255,255,255,.3)"; c.beginPath(); c.ellipse(-14, -76, 12, 3, -.4, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function draw() {
    const c = ctx, p = progress(), t = G.t, pal = palette(p), D = od(G.dist);
    c.setTransform(dpr * S, 0, 0, dpr * S, 0, TOP * dpr);
    const yTop = -TOP / S - 4, yBot = (H - TOP) / S + 4;
    c.save();
    if (G.shake > 0) c.translate(rand(-1, 1) * 16 * G.shake, rand(-1, 1) * 10 * G.shake);
    c.translate(0, G.camY);
    const z = G.zoom + G.punch, fx = G.state === "finish" ? PX + 40 : PX, fy = G.state === "finish" ? GY - 70 : GY - 60;
    if (Math.abs(z - 1) > .001) { c.translate(fx, fy); c.scale(z, z); c.translate(-fx, -fy); }
    const wineK = smooth(.98, .6, G.shrink);
    if (wineK > .01 && !reduced()) { c.translate(VW / 2, GY); c.rotate(Math.sin(t * 1.7) * .012 * wineK); c.translate(-VW / 2, -GY); }
    sky(c, -80, yTop - 140, VW + 160, GY - yTop + 144, pal, t, VW);
    sunMoon(c, VW, p, pal, t);
    const L = LEVELS[G.level], gx = G.state === "title" ? VW + 200 - (t * 30) % (VW + 700) : VW + 140 - G.levelT * 44;
    if (gx > -420) skyGag(c, L.gag, gx, t, G.her, G.me);
    clouds(c, VW, D, t, pal, ZOOM > 1 ? TOP / S : 0);
    if (G.bolt) { const b = G.bolt; c.save(); c.globalAlpha = clamp(b.t / .22, 0, 1); c.strokeStyle = "#f4f7ff"; c.lineWidth = 3; c.lineJoin = "round"; c.shadowColor = "#bcd2ff"; c.shadowBlur = 14;
      c.beginPath(); let bx = b.x, by = yTop; c.moveTo(bx, by); for (let i = 1; i <= 7; i++) { bx += (hash(b.seed * 99 + i) - .5) * 60; by += (GY - 90 - yTop) / 7; c.lineTo(bx, by); } c.stroke(); c.restore(); }
    mountains(c, VW, GY, D, p, pal);
    const lmX = l => PX + (l.f < 1 ? od(l.p * TOTAL) - D : l.p * TOTAL - G.dist) * l.f + l.off, covers = [];
    LANDMARKS.forEach(l => { if (!l.back) return; const x = lmX(l); if (x < -420 || x > VW + 420) return; c.save(); c.translate(x, GY - 8); l.draw(c, t); c.restore(); });
    skyline(c, VW, GY, D, pal);
    const azK = smooth(AZ0 - .012, AZ0 + .012, p) * (1 - smooth(AZ1 - .012, AZ1 + .012, p)), terr = x => terrain(G.dist + x - PX);
    azoresBack(c, VW, GY, G.dist, t, azK);
    const lights = hills(c, VW, GY, D, p, pal, t);
    LANDMARKS.forEach(l => { if (l.f >= 1 || l.back) return; const x = lmX(l); if (x < -320 || x > VW + 320) return; covers.push(x); c.save(); c.translate(x, GY - 8); l.draw(c, t); c.restore(); });
    if (pal.n > .01) {
      c.fillStyle = `rgba(12,14,44,${.34 * pal.n})`; c.fillRect(-80, yTop - 140, VW + 160, GY - yTop + 150);
      c.save(); c.globalCompositeOperation = "lighter";
      lights.forEach(([x, y, r, col]) => { if (covers.some(cx => Math.abs(x - cx) < 160)) return; const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, `rgba(${col},${.38 * pal.n})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); });
      c.restore();
    }
    G.rockets.forEach(r => { c.fillStyle = r.col; c.fillRect(r.x - 1.2, r.y, 2.4, 9); c.fillStyle = "rgba(255,220,160,.5)"; c.fillRect(r.x - .6, r.y + 9, 1.2, 14); });
    ground(c, VW, GY, G.dist, p, pal, yBot + 80, terr);
    if (ZEB) zebras(c);
    if (GATES) gates(c, terr);
    if (TRA) trainCar(c, t, D);
    LANDMARKS.forEach(l => { if (l.f < 1) return; const x = lmX(l); if (x < -120 || x > VW + 120) return; c.save(); c.translate(x, GY - 1 - terr(x)); l.draw(c, t); c.restore(); });
    G.lines.forEach(l => { const g = c.createLinearGradient(l.x, 0, l.x + l.len, 0); g.addColorStop(0, `rgba(255,255,255,${l.a * (1 - .6 * pal.n)})`); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(l.x, l.y, l.len, 1.6); });
    G.obs.forEach(o => {
      if (o.smashed) return;
      c.save(); c.translate(o.x + o.w / 2, GY + 1 - (o.base || 0)); if (o.base) c.rotate(-Math.atan(slopeAt(o.wd)) * .7); c.scale(o.k, o.k * (1 + Math.sin(t * 6 + o.seed * 9) * .015)); c.translate(-o.w / 2, 0); if (o.hit) c.globalAlpha = .55; drawObstacle(c, o, t); c.restore();
      if (o.label && o.x < VW) { const lx = o.x + o.w / 2, ly = GY - (o.base || 0) - o.h * o.k - 20 - 11 * TS + Math.sin(t * 4) * 2; c.save(); c.translate(lx, ly); c.scale(TS, TS); c.font = `800 11px ${FF}, system-ui`; const tw = c.measureText(o.label).width + 18;
        c.fillStyle = "rgba(17,22,40,.88)"; rr(c, -tw / 2, -11, tw, 22, 11); c.fill(); text(c, o.label, 0, 0, 11, "#fff", 800); c.restore(); }
    });
    G.bon.forEach(b => {
      const by = GY - (b.base || 0) - b.h + Math.sin(t * 3 + b.seed * 6) * 4; c.save(); c.translate(b.x, by); if (b.type !== "heart") c.scale(1 + Math.sin(t * 5 + b.seed) * .05, 1 + Math.sin(t * 5 + b.seed) * .05); drawBonus(c, b, t); c.restore();
      if (b.type !== "heart" && b.type !== "moped") for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1 + b.seed * 6, r = 26 + Math.sin(t * 3 + i) * 4, tw = .5 + .5 * Math.sin(t * 7 + i * 3); c.fillStyle = `rgba(255,255,255,${.9 * tw})`; c.save(); c.translate(b.x + Math.cos(a) * r, by + Math.sin(a) * r); c.rotate(Math.PI / 4); c.fillRect(-1.6, -1.6, 3.2, 3.2); c.restore(); }
      if (b.label) { c.save(); c.translate(b.x, by - 30 - 11 * TS); c.scale(TS, TS); c.font = `800 11px ${FF}, system-ui`; const tw = c.measureText(b.label).width + 18; c.fillStyle = "rgba(232,85,122,.94)"; rr(c, -tw / 2, -11, tw, 22, 11); c.fill(); text(c, b.label, 0, 0, 11, "#fff", 800); c.restore(); }
    });
    const hx = PX + (TOTAL - G.dist) + 74;
    if (hx < VW + 80) { c.save(); c.translate(hx, GY); c.fillStyle = "rgba(17,22,40,.14)"; c.beginPath(); c.ellipse(0, 1, 18, 4, 0, 0, Math.PI * 2); c.fill(); drawHim(c, t, G.state === "finish" && G.hug > .85 ? "hug" : "wave"); c.restore(); }
    // her
    const gs = G.giant, ox = G.state === "finish" ? G.hug * 34 : 0, sy = G.sq, sx = 1 + (1 - G.sq) * .7;
    const ride = riding() && G.state !== "finish" && G.state !== "title", ghH = terrain(G.dist);
    c.fillStyle = "rgba(17,22,40,.16)"; c.beginPath(); c.ellipse(PX + ox, GY + 1 - ghH, (ride ? 34 : 16) * gs * (1 - Math.min(.6, (G.y - ghH) / 300)) * sx, 4, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(PX + ox, GY - G.y); c.rotate(G.lean); c.scale(gs * sx, gs * sy);
    if (G.fx.yog > 0) { const g = c.createRadialGradient(0, -60, 10, 0, -60, 84); g.addColorStop(0, "rgba(150,200,255,.6)"); g.addColorStop(1, "rgba(150,200,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, -60, 84, 0, Math.PI * 2); c.fill(); }
    if (G.inv > 0 && G.state === "run" && Math.floor(t * 14) % 2) c.globalAlpha = .4;
    let mode = "idle";
    if (G.state === "run" || G.state === "pause") mode = G.air ? "air" : G.inv > 1.25 ? "hurt" : "run";
    else if (G.state === "count" || G.state === "event") mode = G.air ? "air" : G.state === "event" ? "wave" : "idle";
    else if (G.state === "over") mode = "fall";
    else if (G.state === "finish") mode = G.hug < .95 ? "run" : "hug";
    else if (G.state === "title") mode = t % 5 < 1.4 ? "wave" : "idle";
    if (ride && mode !== "fall") {
      if (G.fx.moped > 0 && G.fx.moped < 1.6 && Math.floor(t * 8) % 2) c.globalAlpha = .55;
      if (SET.ride === "bike") drawBike(c, t, G.dist / 11.5, pal.n > .3); else drawMoped(c, t, G.dist / 9.5, pal.n > .3 || azK > .3);
      c.save(); c.translate(-14, -8); drawHer(c, G.ph, "ride", t, { flow: G.hair, lift: G.hlift }); c.restore();
      if (G.state === "run" && !G.air) for (let i = 0; i < 2; i++) { const k = (t * 3 + i * .5) % 1; c.fillStyle = `rgba(170,176,190,${.45 * (1 - k)})`; c.beginPath(); c.arc(-48 - k * 26, -10 - k * 8, 3 + k * 6, 0, Math.PI * 2); c.fill(); }
    } else {
      if (ride && mode === "fall") { c.save(); c.translate(40, 0); c.rotate(.45); if (SET.ride === "bike") drawBike(c, t, 0, false); else drawMoped(c, t, 0, false); c.restore(); }
      drawHer(c, G.ph, mode, t, { flow: G.hair, lift: G.hlift });
      if (L.umbrella && mode !== "fall" && G.state !== "title") umbrellaOn(c, t, mode);
    }
    c.restore();
    if (G.fx.shield > 0) {
      const sx0 = PX + ox, sy0 = GY - G.y - 58 * gs, R = 66 * gs, fade = G.fx.shield < 1.5 ? (Math.floor(t * 10) % 2 ? .35 : 1) : 1;
      c.save(); c.globalAlpha = fade;
      const g = c.createRadialGradient(sx0, sy0, R * .55, sx0, sy0, R); g.addColorStop(0, "rgba(94,224,200,0)"); g.addColorStop(.85, "rgba(94,224,200,.22)"); g.addColorStop(1, "rgba(184,255,241,.75)");
      c.fillStyle = g; c.beginPath(); c.arc(sx0, sy0, R * (1 + Math.sin(t * 5) * .02), 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 2.4; c.lineCap = "round"; c.beginPath(); c.arc(sx0, sy0, R * .86, t * 2, t * 2 + .9); c.stroke();
      c.beginPath(); c.arc(sx0, sy0, R * .86, t * 2 + Math.PI, t * 2 + Math.PI + .4); c.stroke();
      c.restore();
    }
    // ambience, particles, pops, splashes
    c.save(); c.globalCompositeOperation = "source-over";
    G.amb.forEach(q => {
      if (q.type === "fireflies" || q.type === "neon") { const b = .5 + .5 * Math.sin(q.ph * 4); c.save(); c.globalCompositeOperation = "lighter"; const g = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, 9); g.addColorStop(0, `rgba(${q.col},${.85 * b})`); g.addColorStop(1, `rgba(${q.col},0)`); c.fillStyle = g; c.fillRect(q.x - 9, q.y - 9, 18, 18); c.restore(); }
      else if (q.type === "rain") { c.strokeStyle = `rgba(${q.col},.55)`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * q.s / 600, q.y - q.s); c.stroke(); }
      else if (q.type === "leaves" || q.type === "petals") { c.save(); c.translate(q.x, q.y); c.rotate(q.ph * 2.2); c.fillStyle = `rgba(${q.col},.9)`; c.beginPath(); c.ellipse(0, 0, q.s, q.s * .5, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
      else { c.fillStyle = `rgba(${q.col},${q.type === "motes" ? .45 : .85})`; c.beginPath(); c.arc(q.x, q.y, q.s, 0, Math.PI * 2); c.fill(); }
    });
    c.restore();
    G.parts.forEach(q => {
      const a = clamp(q.life / q.max * 1.4, 0, 1); c.globalAlpha = a; c.fillStyle = q.col;
      if (q.kind === "heart") { heart(c, q.x, q.y, q.size * 2.2); c.fill(); }
      else if (q.kind === "conf") { c.save(); c.translate(q.x, q.y); c.rotate(q.rot); c.fillRect(-q.size, -q.size * .5, q.size * 2, q.size); c.restore(); }
      else if (q.kind === "spark") { c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = q.col; c.lineCap = "round"; c.lineWidth = q.size; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * .06, q.y - q.vy * .06); c.stroke(); c.globalAlpha = a * .3; c.beginPath(); c.arc(q.x, q.y, q.size * 2.2, 0, Math.PI * 2); c.fill(); c.restore(); }
      else { c.beginPath(); c.arc(q.x, q.y, q.size, 0, Math.PI * 2); c.fill(); }
    });
    c.globalAlpha = 1;
    G.pops.forEach(q => { c.globalAlpha = clamp(q.life * 1.6, 0, 1); c.save(); c.translate(q.x, q.y); c.scale(TS, TS); c.font = `900 14px ${FF}, system-ui`; c.lineWidth = 4; c.strokeStyle = "rgba(255,255,255,.9)"; c.textAlign = "center"; c.strokeText(q.txt, 0, 0); text(c, q.txt, 0, 0, 14, q.col, 900); c.restore(); });
    c.globalAlpha = 1;
    G.spl.forEach(s => drawSplash(c, s));
    c.restore();
    // screen-space overlays
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const calm = smooth(1, .6, G.slow);
    if (calm > .01) { c.fillStyle = `rgba(160,130,230,${.16 * calm})`; c.fillRect(0, 0, W, H); }
    if (wineK > .01) { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.max(W, H) * .75); g.addColorStop(0, "rgba(200,40,90,0)"); g.addColorStop(1, `rgba(200,40,90,${.3 * wineK})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    const vg = c.createRadialGradient(W / 2, H * .55, Math.min(W, H) * .45, W / 2, H * .55, Math.max(W, H) * .8); vg.addColorStop(0, "rgba(10,12,30,0)"); vg.addColorStop(1, `rgba(10,12,30,${.16 + .14 * pal.n})`); c.fillStyle = vg; c.fillRect(0, 0, W, H);
    if (G.state === "over") { c.fillStyle = `rgba(30,24,52,${Math.min(.28, G.endT * .35)})`; c.fillRect(0, 0, W, H); }
    if (azK > .01) { for (let i = 0; i < 3; i++) { const fx = ((i * W * .55 - G.dist * .35 * S - t * 20) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * .3, fy = TOP + (GY - 30 + i * 18) * S;
      const g = c.createRadialGradient(fx, fy, 10, fx, fy, W * .35); g.addColorStop(0, `rgba(235,240,238,${.22 * azK})`); g.addColorStop(1, "rgba(235,240,238,0)"); c.fillStyle = g; c.fillRect(fx - W * .35, fy - 120 * S, W * .7, 240 * S); } }
    const readK = clamp((1 - G.ts) / .7, 0, 1);
    if (readK > .01) { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .8); g.addColorStop(0, "rgba(40,50,110,0)"); g.addColorStop(1, `rgba(40,50,110,${.22 * readK})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (G.flash > .01) { c.fillStyle = `rgba(${G.flashCol},${G.flash})`; c.fillRect(0, 0, W, H); }
    if (G.state === "run" && G.t < 9 && touchFirst()) { const yy = (TOP + (GY + 70) * S + H) / 2; c.globalAlpha = smooth(9, 6, G.t) * .8; const hc = pal.n > .5 ? "#f4f1ff" : "#1f4d2a"; text(c, "Tap anywhere to jump", W / 2, yy, 15, hc, 800); text(c, "tap again in the air for a double jump", W / 2, yy + 22, 12, hc, 600); c.globalAlpha = 1; }
  }

  function loop(now) {
    if (!dlg.open) { raf = 0; return; }
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    update(dt); draw();
  }

  /* ---------- dialog, HUD, cards ---------- */
  const dlg = document.createElement("dialog");
  dlg.id = "nvx-game"; dlg.tabIndex = -1; dlg.setAttribute("aria-label", "Chronicles of Novartis");
  dlg.innerHTML = `<canvas aria-hidden="true"></canvas>
<div class="nvx-scrim" aria-hidden="true"></div>
<div class="nvx-hud">
  <div class="nvx-pill nvx-lives" role="img" aria-label="Lives"></div>
  <div class="nvx-route" aria-hidden="true"><span>Innsbruck</span><div class="nvx-track"><i class="nvx-fill"></i>${[20, 40, 60, 80].map(x => `<u style="left:${x}%"></u>`).join("")}<b class="nvx-me"></b></div><span>München</span><em class="nvx-lvlname"></em></div>
  <div class="nvx-right"><div class="nvx-pill nvx-score">★ 0</div><button type="button" class="nvx-ib nvx-snd" data-a="sound" aria-label="Sound" aria-pressed="true"></button><button type="button" class="nvx-ib" data-a="pause" aria-label="Pause">${ICON.pause}</button><button type="button" class="nvx-ib" data-a="close" aria-label="Close the game">${ICON.x}</button></div>
  <div class="nvx-fx"><span class="nvx-combo" hidden></span><span class="nvx-chips"></span></div>
</div>
<div class="nvx-level" aria-hidden="true"><div class="rib"><small></small><b></b><span></span></div></div>
<div class="nvx-note" role="status" aria-live="polite"></div>
<div class="nvx-quip" role="status" aria-live="polite"></div>
<div class="nvx-card" hidden></div>`;
  document.body.appendChild(dlg);
  cv = dlg.querySelector(":scope > canvas"); ctx = cv.getContext("2d");
  const $g = sel => dlg.querySelector(sel);
  const hud = { lives: $g(".nvx-lives"), score: $g(".nvx-score"), fill: $g(".nvx-fill"), me: $g(".nvx-me"), chips: $g(".nvx-chips"), combo: $g(".nvx-combo"), lvl: $g(".nvx-lvlname"),
    quip: $g(".nvx-quip"), card: $g(".nvx-card"), scrim: $g(".nvx-scrim"), level: $g(".nvx-level"), note: $g(".nvx-note"), snd: $g(".nvx-snd") };
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  function paintSound() { hud.snd.innerHTML = SND.on ? ICON.snd : ICON.mute; hud.snd.setAttribute("aria-pressed", String(SND.on)); hud.snd.title = SND.on ? "Sound on" : "Sound off"; }
  function updateLives(change) {
    const n = Math.max(3, G.lives); let h = "";
    for (let i = 0; i < n; i++) h += `<i class="${i < G.lives ? "" : "off"}">❤️</i>`;
    hud.lives.innerHTML = h; hud.lives.setAttribute("aria-label", `${G.lives} lives`);
    const icons = hud.lives.querySelectorAll("i");
    if (change > 0 && icons[G.lives - 1]) icons[G.lives - 1].classList.add("gain");
    if (change < 0 && icons[G.lives]) icons[G.lives].classList.add("lost");
  }
  function updateCombo() {
    const on = G.combo >= 2; hud.combo.hidden = !on;
    if (on) hud.combo.textContent = `🔥 ${G.combo} · ×${mult()}`;
  }
  function comboPop() { restart(hud.combo, "pop"); }
  let fxKey = "", hudScore = -1, hudShown = 0, hudP = -1, lvlShown = -1;
  function updateFx(force) {
    const on = Object.keys(G.fx).filter(k => G.fx[k] > 0), key = on.join() + "|" + G.mopeds;
    if (force || key !== fxKey) {
      fxKey = key;
      hud.chips.innerHTML = on.map(k => `<span class="nvx-chip" style="--k:${FX_ICON[k][1]}" data-k="${k}">${FX_ICON[k][0]}<b><i></i></b></span>`).join("") +
        (G.mopeds > 0 && G.fx.moped <= 0 ? `<span class="nvx-chip nvx-mop" aria-label="${G.mopeds} of 3 ${TX.rideNoun || "mopeds"}">${FX_ICON.moped[0]}<em>${"●".repeat(G.mopeds)}${"○".repeat(3 - G.mopeds)}</em></span>` : "");
    }
    hud.chips.querySelectorAll(".nvx-chip[data-k]").forEach(ch => { ch.querySelector("i").style.width = (G.fx[ch.dataset.k] / FX_LIFE[ch.dataset.k] * 100).toFixed(1) + "%"; });
  }
  function updateHud() {
    const s = Math.round(G.score); if (s !== hudScore) { if (s - hudScore >= 25 && hudScore >= 0) restart(hud.score, "bump"); hudScore = s; }
    hudShown = Math.abs(hudShown - s) < 1 ? s : hudShown + (s - hudShown) * .25; hud.score.textContent = `★ ${Math.round(hudShown)}`;
    const p = Math.round(progress() * 1000) / 10; if (p !== hudP) { hudP = p; hud.fill.style.width = p + "%"; hud.me.style.left = p + "%"; }
    if (lvlShown !== G.level) { lvlShown = G.level; hud.lvl.textContent = `${LEVELS[G.level].tag} · ${W < 600 && LEVELS[G.level].short ? LEVELS[G.level].short : LEVELS[G.level].name}`; }
    updateFx(false);
  }
  let quipTimer = 0;
  function quip(msg, good) {
    const q = hud.quip; q.textContent = msg; q.classList.toggle("good", !!good); restart(q, "show");
    clearTimeout(quipTimer); quipTimer = setTimeout(() => q.classList.remove("show"), 2700);
  }
  function levelBanner(li) {
    const L = LEVELS[li], el = hud.level; el.style.setProperty("--a", L.sky[0]); el.style.setProperty("--b", L.sky[1]); el.style.setProperty("--c", L.sun);
    el.querySelector("small").textContent = L.tag; el.querySelector("b").textContent = L.name; el.querySelector("span").textContent = L.sub;
    restart(el, "show");
  }
  const noteQueue = []; let noteBusy = false;
  function showNote(n) { if (noteBusy) noteQueue.length = 0; noteQueue.push(n); if (!noteBusy) nextNote(); }
  function nextNote() {
    const n = noteQueue.shift(); if (!n) { noteBusy = false; return; } noteBusy = true;
    const fill = s => esc(s.replace("{me}", G.me).replace("{her}", G.her));
    hud.note.innerHTML = `<i>${n.ic}</i><div><div class="h"><span>${fill(n.app)}</span><span>now</span></div><b>${fill(n.title)}</b><p>${fill(n.text)}</p></div>`;
    restart(hud.note, "show"); SFX.ding(); if (G) G.readT = READ_T; setTimeout(nextNote, 5500);
  }
  /* ---------- pop-up cards: spring in/out, staggered content, little toys inside ---------- */
  const stat = (label, n, pre = "", cls = "") => `<span class="${cls}"><b data-n="${n}" data-pre="${esc(pre)}">${esc(pre)}${n}</b>${label}</span>`;
  const levelStrip = () => `<div class="nvx-levels">${LEVELS.map((L, i) => `<span style="--a:${L.sky[0]};--b:${L.sky[2]}"><b>${i + 1}</b>${esc(L.short || L.name.replace("Kufstein ", "").replace(" in Innsbruck", "").replace("Horrors of ", "😱 "))}</span>`).join("")}</div>`;
  const fillNames = t => t.replace(/\{me\}/g, G.me).replace(/\{her\}/g, G.her);
  let timers = [], hideTok = 0, cardKind = "", cardT0 = 0;
  const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
  const clearLater = () => { timers.forEach(clearTimeout); timers = []; };
  const fine = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

  function typeInto(el, txt, done) {
    if (!el) return;
    if (el._tw) clearInterval(el._tw);
    el.classList.remove("done");
    if (reduced()) { el.textContent = txt; el.classList.add("done"); if (done) later(done, 0); return; }
    const chars = [...txt]; let i = 0; el.textContent = "";
    el._tw = setInterval(() => {
      if (!el.isConnected) { clearInterval(el._tw); return; }
      el.textContent += chars[i++]; if (i % 2) SFX.type();
      if (i >= chars.length) { clearInterval(el._tw); el._tw = 0; el.classList.add("done"); if (done) done(); }
    }, 24);
  }
  /* confetti made of DOM sparks, launched from an element */
  function domBurst(el, n, glyphs) {
    if (reduced() || !el) return;
    const r = el.getBoundingClientRect(), d = dlg.getBoundingClientRect(), x = r.left - d.left + r.width / 2, y = r.top - d.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const sp = document.createElement("i"); sp.className = "nvx-dc";
      const a = rand(-Math.PI * .95, -Math.PI * .05), v = rand(70, 190);
      sp.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * v * 1.4}px;--dy:${Math.sin(a) * v}px;--r:${rand(-540, 540)}deg;--d:${rand(.8, 1.3)}s;`;
      if (glyphs) { sp.textContent = pick(glyphs); sp.style.fontSize = rand(14, 22) + "px"; }
      else { sp.style.width = rand(6, 10) + "px"; sp.style.height = rand(4, 6) + "px"; sp.style.background = pick(["#e8557a", "#ffd166", "#7cc4ff", "#8be38b", "#c9b4f0", "#ff9f43"]); sp.style.borderRadius = "2px"; }
      dlg.appendChild(sp); setTimeout(() => sp.remove(), 1500);
    }
  }
  function ripple(btn, e) {
    if (reduced()) return;
    const r = btn.getBoundingClientRect(), k = btn.offsetWidth / (r.width || 1), sp = document.createElement("span");
    sp.className = "nvx-ripple"; sp.style.left = (e.clientX - r.left) * k + "px"; sp.style.top = (e.clientY - r.top) * k + "px";
    btn.appendChild(sp); setTimeout(() => sp.remove(), 600);
  }

  function showCard(kind, arg) {
    const her = esc(G.her), me = esc(G.me), km = Math.round(progress() * KM), score = Math.round(G.score);
    clearLater(); hideTok++; cardKind = kind; cardT0 = performance.now();
    let h = "";
    if (kind === "title") {
      if (TX.sub) h = `<p class="nvx-eyebrow">${esc(TX.eyebrow)}</p><h2>Chronicles of Novartis</h2>
<div class="nvx-hero"><canvas width="${96 * dpr}" height="${120 * dpr}" aria-label="Tap ${her} to say hi" role="button" tabindex="0"></canvas><p class="nvx-bubble">Psst… tap me! 👋</p></div>
<p class="nvx-sub">${TX.sub(her, me, ROLE)}</p>
${levelStrip()}
${TX.legend}
<p class="nvx-keys">${touchFirst() ? "Tap anywhere to jump · tap again in the air for a double jump" : "<kbd>Space</kbd> to jump · again in the air for a double jump · <kbd>P</kbd> pause · <kbd>M</kbd> sound"}</p>
<div class="nvx-actions"><button type="button" class="nvx-btn go" data-a="start">Start running ▸</button></div>
${G.best ? `<p class="nvx-keys">Best so far: ★ ${G.best}</p>` : ""}`;
      else h = `<p class="nvx-eyebrow">A satirical runner in six levels</p><h2>Chronicles of Novartis</h2>
<div class="nvx-hero"><canvas width="${96 * dpr}" height="${120 * dpr}" aria-label="Tap ${her} to say hi" role="button" tabindex="0"></canvas><p class="nvx-bubble">Psst… tap me! 👋</p></div>
<p class="nvx-sub">${her} has to get from <b>Innsbruck</b> to <b>München</b> — ${me} is waiting there. Jump over the QA life, grab the good stuff, keep the combo alive.</p>
${levelStrip()}
<div class="nvx-legend"><div><h3>Jump over</h3><ul>
<li><span>🚨</span><span>Escalations<small>P1, CAPA, audits, RE: RE:</small></span></li>
<li><span>🚚</span><span>Truck waiting for sign-off<small>A big one — jump twice</small></span></li>
<li><span>🧳</span><span>Friends for the weekend<small>…staying till Monday</small></span></li>
<li><span>📑</span><span>Parents' legal paperwork<small>Bring the original. And a copy.</small></span></li>
<li><span>🏖️</span><span>More work stuff<small>Colleague on vacation, all-day “quick sync”, SAP loading, overdue trainings</small></span></li></ul></div>
<div><h3>Grab</h3><ul>
<li><span>🍰</span><span>Her cheesecake<small>+1 ❤️ morale</small></span></li>
<li><span>💆‍♀️</span><span>Massage<small>The world slows down</small></span></li>
<li><span>🥛</span><span>Giant yoghurt<small>Strength — smash everything</small></span></li>
<li><span>🍷</span><span>The wine box<small>Problems shrink · points ×2</small></span></li>
<li><span>🛵</span><span>Moped ×3<small>Collect three — ride faster for 8 s</small></span></li></ul></div></div>
<p class="nvx-keys">${touchFirst() ? "Tap anywhere to jump · tap again in the air for a double jump" : "<kbd>Space</kbd> to jump · again in the air for a double jump · <kbd>P</kbd> pause · <kbd>M</kbd> sound"}</p>
<div class="nvx-actions"><button type="button" class="nvx-btn go" data-a="start">Start running ▸</button></div>
${G.best ? `<p class="nvx-keys">Best so far: ★ ${G.best}</p>` : ""}`;
    } else if (kind === "pause") {
      const lvl = Math.max(0, 100 - G.sips * 20);
      h = `<p class="nvx-eyebrow">Coffee break ☕</p><h2>Paused</h2><p class="nvx-sub">${pick(TX.pause || ["The escalations will wait. Probably.", "Hans the truck driver is fine. He has sandwiches.", "Out of office: 5 minutes. Maybe 6."])}</p>
<div class="nvx-play"><button type="button" class="nvx-cup" data-a="sip" aria-label="Sip the coffee"><i class="steam"></i><i class="steam"></i><i class="steam"></i><span class="mug" style="--lvl:${lvl * .8}%"></span><span class="handle"></span></button>
<div><b>Caffeine level</b><div class="nvx-meter"><i style="--m:${Math.min(100, G.sips * 20)}%"></i></div><small class="nvx-cupnote">${G.coffeeDone ? "Fully caffeinated ⚡" : "Tap the cup to sip"}</small></div></div>
<div class="nvx-excuse"><button type="button" class="nvx-btn ghost small" data-a="excuse">🎲 Excuse for the boss</button><p><span class="nvx-typed done">Need a reason to stay on this break?</span></p></div>
<div class="nvx-actions"><button type="button" class="nvx-btn ghost" data-a="close">Back to the trip</button><button type="button" class="nvx-btn go" data-a="resume">Resume ▸</button></div>`;
    } else if (kind === "over") {
      h = `<i class="nvx-stamp no">REJECTED</i><p class="nvx-eyebrow">Out of office · ${esc(LEVELS[G.level].tag)}</p><h2>${pick(TX.overTitles || ["Escalated. Again.", "Ticket closed: won't fix", "Batch on hold", "Too many CCs", "Deviation #4711"])}</h2>
<p class="nvx-sub">${TX.overSub ? TX.overSub(her, me, km, KM) : `${her} made it ${km} km of ${KM} — ${me} is still waiting in München. Have a slice of cheesecake and try again.`}</p>
<div class="nvx-stats">${stat("score", score, "★ ")}${stat("km run", km)}${stat("best combo", G.bestCombo, "🔥 ")}${stat(G.newBest ? "new best!" : "best", G.best, "★ ", G.newBest ? "best" : "")}</div>
<div class="nvx-rca"><h3>Root-cause analysis</h3><div class="nvx-reels">${[0, 1, 2].map(i => `<span class="nvx-reel"><i class="nvx-strip"><span>???</span></i></span>`).join("")}</div><p><span class="nvx-typed done">Spinning up the CAPA machine…</span></p><button type="button" class="nvx-btn ghost small" data-a="rca">🎰 Spin again</button></div>
<div class="nvx-actions"><button type="button" class="nvx-btn ghost" data-a="close">Back to the trip</button><button type="button" class="nvx-btn go" data-a="start">Run again ▸</button></div>`;
    } else if (kind === "win") {
      h = `<i class="nvx-stamp ok wait" data-a="stamp">RELEASED ✓</i><p class="nvx-eyebrow">${TX.winEyebrow || "Willkommen in München"}</p><h2>Made it to ${me} 💗</h2>
<p class="nvx-sub">${G.cleared} problems jumped, ${G.smashed + G.blocked} smashed or blocked, ${G.closeCalls} close call${G.closeCalls === 1 ? "" : "s"}, ${G.picked} treats grabbed.</p>
<div class="nvx-sign"><span class="x">✕</span><canvas aria-label="Signature pad"></canvas><span class="hint">${TX.winSign || "✍️ Sign here to release batch “Weekend”"}</span><button type="button" class="nvx-btn ghost" data-a="autosign">Sign for me</button></div>
<div class="nvx-stats">${stat("score", score, "★ ")}${stat("lives left", G.lives, "❤️ ")}${stat("best combo", G.bestCombo, "🔥 ")}${stat(G.newBest ? "new best!" : "best", G.best, "★ ", G.newBest ? "best" : "")}</div>
<div class="nvx-actions"><button type="button" class="nvx-btn ghost" data-a="close">Back to the trip</button><button type="button" class="nvx-btn go" data-a="start">Run again ▸</button></div>`;
    } else if (kind === "event") {
      const ev = EVENTS[arg], L = LEVELS[arg];
      h = `<div class="nvx-ev-head"><span class="nvx-ava" aria-hidden="true">${ev.who}</span><div><p class="nvx-eyebrow">${esc(L.tag)} · incoming</p><b class="nvx-ev-name">${esc(ev.name)}</b></div></div>
<p class="nvx-speech"><span class="nvx-typed"></span></p>
<div class="nvx-opts">${ev.opts.map((o, i) => `<button type="button" class="nvx-opt" data-a="opt" data-i="${i}"><i>${o.ic}</i><span>${esc(fillNames(o.t))}<small>${esc(o.hint)}</small></span>${fine() ? `<kbd>${i + 1}</kbd>` : ""}</button>`).join("")}</div>
<p class="nvx-tapnext">${touchFirst() ? "Tap to continue" : "Click or press Enter to continue"}</p>`;
    }
    const c = hud.card;
    c.innerHTML = h; c.hidden = false; c.dataset.kind = kind; c.classList.remove("out", "armed", "tilt"); c.style.removeProperty("--rx"); c.style.removeProperty("--ry");
    [...c.children].forEach((el, i) => el.style.setProperty("--i", i));
    restart(c, "in"); hud.scrim.classList.add("on"); G.cardShown = true;
    if (kind !== "title") SFX.whoosh();
    // cards that interrupt play ignore taps for a moment so a jump-tap can't press a button by accident
    if (kind === "title" || kind === "pause") c.classList.add("armed"); else later(() => c.classList.add("armed"), reduced() ? 120 : 420);
    const btn = c.querySelector(".nvx-btn.go"); if (btn && kind !== "title") later(() => btn.focus({ preventScroll: true }), 380);
    if (kind === "title") heroInit();
    if (kind === "event") later(() => typeInto(c.querySelector(".nvx-speech .nvx-typed"), fillNames(EVENTS[arg].line)), reduced() ? 0 : 320);
    if (kind === "over") later(spinRca, reduced() ? 0 : 750);
    if (kind === "win") signInit();
  }
  function hideCard() {
    G.cardShown = false; clearLater(); hud.scrim.classList.remove("on"); cardKind = "";
    const c = hud.card; if (c.hidden) return;
    const tok = ++hideTok; c.classList.remove("in", "armed", "tilt"); c.classList.add("out");
    setTimeout(() => { if (tok !== hideTok) return; c.hidden = true; c.classList.remove("out"); c.innerHTML = ""; }, reduced() ? 0 : 250);
  }

  /* title: tap her to say hi */
  const hero = { y: 0, vy: 0, taps: 0, tapT: -9, cv: null, c: null };
  function heroInit() { hero.cv = hud.card.querySelector(".nvx-hero canvas"); hero.c = hero.cv && hero.cv.getContext("2d"); hero.y = 0; hero.vy = 0; hero.taps = 0; }
  function heroTap() {
    if (!hero.cv) return;
    hero.taps++; hero.tapT = G.t;
    if (hero.y <= 0) { hero.vy = 300; SFX.jump(); } else { hero.vy = 260; SFX.dbl(); }
    const b = hud.card.querySelector(".nvx-bubble");
    if (b) { b.textContent = hero.taps >= 7 ? "OKAY OKAY, let's run! 🏃‍♀️💨" : fillNames(HERO_LINES[(hero.taps - 1) % HERO_LINES.length]); restart(b, "pop"); }
    if (hero.taps >= 7) { const go = hud.card.querySelector(".nvx-btn.go"); if (go) restart(go, "nvx-wiggle"); }
    domBurst(hero.cv, 6, ["💗", "✨", "⭐"]);
  }
  function heroDraw(dt) {
    if (!hero.c || !hero.cv.isConnected) { hero.c = null; return; }
    hero.vy -= 1300 * dt; hero.y = Math.max(0, hero.y + hero.vy * dt); if (hero.y <= 0) hero.vy = 0;
    const c = hero.c, k = dpr; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, 96, 120);
    c.fillStyle = "rgba(17,22,40,.12)"; c.beginPath(); c.ellipse(48, 115, 15 * (1 - Math.min(.5, hero.y / 60)), 3.4, 0, 0, Math.PI * 2); c.fill();
    c.translate(48, 114 - hero.y); c.scale(.78, .78);
    const mode = hero.y > 0 ? "air" : G.t - hero.tapT < 1.4 ? "wave" : (G.t % 6) < 1.2 ? "wave" : "idle";
    drawHer(c, G.t * 8, mode, G.t, { flow: hero.y > 0 ? 9 : 2, lift: hero.y > 0 ? -8 : 0 });
  }

  /* pause: coffee + excuse generator */
  function sip() {
    const cup = hud.card.querySelector(".nvx-cup"); if (!cup) return;
    if (G.sips >= 5) { const n = hud.card.querySelector(".nvx-cupnote"); if (n) { n.textContent = TX.refill || "Empty. Hans is making a refill ☕"; restart(n, "nvx-wiggle"); } SFX.sad(); return; }
    G.sips++; SFX.slurp(); restart(cup, "sip");
    cup.querySelector(".mug").style.setProperty("--lvl", Math.max(0, 100 - G.sips * 20) * .8 + "%");
    hud.card.querySelector(".nvx-meter i").style.setProperty("--m", G.sips * 20 + "%");
    const n = hud.card.querySelector(".nvx-cupnote");
    if (G.sips >= 5 && !G.coffeeDone) { G.coffeeDone = true; addScore(100, null); updateHud(); if (n) n.textContent = "Fully caffeinated ⚡ +100"; domBurst(cup, 16, ["⚡", "☕", "✨"]); SFX.choose(); }
    else if (n) n.textContent = ["Mmm…", "Better.", "Getting there…", "Eyes open! 👀", "Fully caffeinated ⚡"][G.sips - 1];
  }
  function excuse() { const el = hud.card.querySelector(".nvx-excuse .nvx-typed"); typeInto(el, EXCUSE.map(pick).join(" ")); SFX.bubble(); }

  /* game over: root-cause slot machine */
  function spinRca() {
    const reels = [...hud.card.querySelectorAll(".nvx-reel .nvx-strip")]; if (!reels.length) return;
    const res = RCA.map(pick), H = 34;
    reels.forEach((st, i) => {
      const items = []; for (let k = 0; k < 14 + i * 4; k++) items.push(pick(RCA[i])); items.push(res[i]);
      st.innerHTML = items.map(w => `<span>${esc(w)}</span>`).join("");
      st.style.transition = "none"; st.style.transform = "translateY(0)"; void st.offsetWidth;
      st.style.transition = `transform ${.9 + i * .35}s cubic-bezier(.15,.85,.25,1.08)`; st.style.transform = `translateY(${-(items.length - 1) * H}px)`;
    });
    const out = hud.card.querySelector(".nvx-rca .nvx-typed"); if (out) { out.textContent = "Analysing…"; out.classList.remove("done"); }
    if (!reduced()) for (let k = 0; k < 18; k++) later(SFX.reel, k * k * 5.2);
    later(() => { SFX.stamp(); typeInto(out, `Root cause: ${res[0]} ${res[1]} the ${res[2]}. CAPA opened 📋`); }, reduced() ? 0 : 1650);
  }

  /* win: sign the release, then the stamp slams */
  const sign = { cv: null, c: null, len: 0, last: null, done: false };
  function signInit() {
    const cv2 = hud.card.querySelector(".nvx-sign canvas"); sign.cv = cv2; sign.done = false; sign.len = 0; sign.last = null;
    if (!cv2) return;
    const w = cv2.offsetWidth || 300, hh = cv2.offsetHeight || 88; cv2.width = w * dpr; cv2.height = hh * dpr;
    sign.c = cv2.getContext("2d"); sign.c.setTransform(dpr, 0, 0, dpr, 0, 0); sign.c.lineCap = "round"; sign.c.lineJoin = "round"; sign.c.strokeStyle = "#1d2a6b";
    const pos = e => { const r = cv2.getBoundingClientRect(); return [(e.clientX - r.left) * cv2.offsetWidth / r.width, (e.clientY - r.top) * cv2.offsetHeight / r.height, performance.now()]; };
    cv2.addEventListener("pointerdown", e => { e.preventDefault(); sign.last = pos(e); try { cv2.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ } });
    cv2.addEventListener("pointermove", e => {
      if (!sign.last) return; const p = pos(e), [x0, y0, t0] = sign.last, d = Math.hypot(p[0] - x0, p[1] - y0); if (d < 1) return;
      const sp = d / Math.max(1, p[2] - t0); sign.c.lineWidth = clamp(3.4 - sp * 1.2, 1.3, 3.4);
      sign.c.beginPath(); sign.c.moveTo(x0, y0); sign.c.lineTo(p[0], p[1]); sign.c.stroke(); sign.len += d; sign.last = p;
    });
    const up = () => { sign.last = null; if (sign.len > 110) release(); };
    cv2.addEventListener("pointerup", up); cv2.addEventListener("pointercancel", up);
  }
  function autoSign() {
    if (sign.done || !sign.c) return;
    const c = sign.c, w = sign.cv.offsetWidth, name = G.her, t0 = performance.now(), dur = reduced() ? 1 : 1100;
    c.font = 'italic 600 34px "Snell Roundhand","Segoe Script","Brush Script MT",cursive'; c.textBaseline = "middle"; c.fillStyle = "#1d2a6b";
    const tw = Math.min(w - 40, c.measureText(name).width);
    const stepDraw = () => {
      if (!sign.cv || !sign.cv.isConnected) return;
      const k = clamp((performance.now() - t0) / dur, 0, 1);
      c.save(); c.beginPath(); c.rect(28, 0, tw * k + 4, 88); c.clip(); c.clearRect(28, 0, w, 88); c.fillText(name, 30, 46, w - 40); c.restore();
      if (k < 1) { if (Math.random() < .5) SFX.type(); requestAnimationFrame(stepDraw); }
      else { c.lineWidth = 2; c.beginPath(); c.moveTo(30, 66); c.quadraticCurveTo(30 + tw / 2, 76, 34 + tw, 62); c.stroke(); release(); }
    };
    stepDraw();
  }
  function release() {
    if (sign.done) return; sign.done = true;
    const st = hud.card.querySelector(".nvx-stamp"), box = hud.card.querySelector(".nvx-sign"), hint = box && box.querySelector(".hint"), auto = box && box.querySelector("[data-a=autosign]");
    if (box) box.classList.add("done");
    if (hint) hint.textContent = `Signed by ${G.her} · ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ✓`;
    if (auto) auto.remove();
    if (st) { st.classList.remove("wait"); restart(st, "slam"); }
    later(() => { SFX.stamp(); vibrate(40); domBurst(st, 26); domBurst(st, 8, ["💗", "✨"]); }, reduced() ? 0 : 160);
    later(SFX.choose, 380);
  }

  function cardTick(dt) {
    if (!G.cardShown) return;
    if (cardKind === "title") heroDraw(dt);
    if (cardKind === "over" || cardKind === "win") {
      const k = reduced() ? 1 : clamp((performance.now() - cardT0 - 380) / 900, 0, 1), e = 1 - Math.pow(1 - k, 3);
      hud.card.querySelectorAll("[data-n]").forEach(b => { if (b.dataset.fin) return; const n = +b.dataset.n; b.textContent = b.dataset.pre + Math.round(n * e); if (k >= 1) b.dataset.fin = 1; });
    }
  }

  /* desktop: cards tilt toward the pointer with a soft glare */
  hud.card.addEventListener("pointermove", e => {
    if (!fine() || reduced() || cardKind === "win" || !hud.card.classList.contains("in")) return;
    const r = hud.card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    hud.card.style.setProperty("--ry", ((x - .5) * 7).toFixed(2) + "deg"); hud.card.style.setProperty("--rx", (-(y - .5) * 5).toFixed(2) + "deg");
    hud.card.style.setProperty("--gx", (x * 100).toFixed(1) + "%"); hud.card.style.setProperty("--gy", (y * 100).toFixed(1) + "%"); hud.card.classList.add("tilt");
  });
  hud.card.addEventListener("pointerleave", () => { hud.card.style.setProperty("--rx", "0deg"); hud.card.style.setProperty("--ry", "0deg"); hud.card.classList.remove("tilt"); });
  hud.card.addEventListener("pointerdown", e => {
    const b = e.target.closest(".nvx-btn, .nvx-opt"); if (b) ripple(b, e);
    if (e.target.closest(".nvx-hero canvas")) { e.preventDefault(); heroTap(); }
    if (cardKind === "event" && evDone && !e.target.closest("button")) endEvent();
  });
  hud.card.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest(".nvx-hero canvas")) { e.preventDefault(); heroTap(); } });
  hud.scrim.addEventListener("pointerdown", e => { e.preventDefault(); if (G && (G.state === "title" || G.state === "pause")) press(); else if (G && G.state === "event" && evDone) endEvent(); });

  dlg.addEventListener("click", e => {
    const el = e.target.closest("[data-a]"), a = el && el.dataset.a; if (!a) return;
    if (el.closest(".nvx-card") && !hud.card.classList.contains("armed")) return;
    if (a !== "sound" && a !== "opt" && a !== "sip") SFX.tap();
    if (a === "start") start(); else if (a === "resume") resume(); else if (a === "pause") { if (G.state === "run" || G.state === "count") pause(); else if (G.state === "pause") resume(); }
    else if (a === "sound") { setSound(!SND.on); paintSound(); dlg.focus({ preventScroll: true }); }
    else if (a === "close") dlg.close();
    else if (a === "opt") chooseEvent(+el.dataset.i);
    else if (a === "sip") sip();
    else if (a === "excuse") excuse();
    else if (a === "rca") spinRca();
    else if (a === "autosign") autoSign();
    else if (a === "stamp" && sign.done) { restart(el, "slam"); SFX.stamp(); domBurst(el, 10); }
  });
  cv.addEventListener("pointerdown", e => { e.preventDefault(); press(); });
  addEventListener("keydown", e => {
    if (!dlg.open) return;
    e.stopPropagation();
    const jumpKey = e.code === "Space" || e.key === " " || e.code === "ArrowUp" || e.code === "KeyW";
    if (G.state === "event") {
      const d = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
      if (d && hud.card.classList.contains("armed")) { e.preventDefault(); chooseEvent(+d[1] - 1); }
      else if (e.key === "Enter" && evDone) { e.preventDefault(); endEvent(); }
      else if (jumpKey) e.preventDefault();
      return;
    }
    if (jumpKey && e.target.closest && e.target.closest("button") && G.state !== "run") return;
    if (jumpKey) { e.preventDefault(); if (!e.repeat) press(); return; }
    if (e.code === "KeyP") { e.preventDefault(); if (G.state === "run" || G.state === "count") pause(); else if (G.state === "pause") resume(); }
    if (e.code === "KeyM") { e.preventDefault(); setSound(!SND.on); paintSound(); }
  }, true);
  addEventListener("keyup", e => { if (dlg.open && (e.code === "Space" || e.key === " ") && !(e.target.closest && e.target.closest("button"))) e.preventDefault(); }, true);
  dlg.addEventListener("cancel", e => {
    if (!G) return;
    if (G.state === "run" || G.state === "count") { e.preventDefault(); pause(); }
    else if (G.state === "event") { e.preventDefault(); if (evDone) endEvent(); else chooseEvent(-1); }
  });
  let onCloseCb = null;
  dlg.addEventListener("close", () => {
    cancelAnimationFrame(raf); raf = 0; musicStop(.2); engine(false, 0); noteQueue.length = 0; noteBusy = false; clearLater(); hud.scrim.classList.remove("on");
    if (window.APP) window.APP.renderPaused = false;
    if (G && (G.state === "run" || G.state === "pause" || G.state === "count" || G.state === "event")) saveBest();
    const cb = onCloseCb; onCloseCb = null;
    if (cb) try { cb({ levelSet: SET.id, score: G ? Math.round(G.score) : 0, best: G ? G.best : 0 }); } catch (e) { /* the host's problem */ }
  });
  addEventListener("resize", () => { if (dlg.open) layout(); });
  document.addEventListener("visibilitychange", () => {
    if (!dlg.open || !G) return;
    if (document.hidden) { if (G.state === "run" || G.state === "count") pause(); if (SND.ctx) SND.ctx.suspend(); } else if (SND.ctx && SND.on) SND.ctx.resume();
  });

  /* the route strip in the HUD: end points and level ticks of the current set */
  function paintRoute() {
    const ends = TX.route || ["Innsbruck", "München"], sp = dlg.querySelectorAll(".nvx-route > span"), track = hud.me.parentNode;
    sp[0].textContent = ends[0]; sp[1].textContent = ends[1];
    track.querySelectorAll("u").forEach(u => u.remove());
    (TX.route ? LEVELS.slice(1).map(L => L.at * 100) : [20, 40, 60, 80]).forEach(x => { const u = document.createElement("u"); u.style.left = `${x}%`; track.insertBefore(u, hud.me); });
  }
  /* open({levelSet:'korea'|'japan', names:{me,her}, role:'me'|'her', onClose(result)}); a click event counts as no options */
  function openGame(opts) {
    if (dlg.open) return;
    opts = opts && typeof opts === "object" && !(typeof Event === "function" && opts instanceof Event) ? opts : {};
    useSet(opts.levelSet === "japan" || opts.levelSet === "korea" ? opts.levelSet : DEFAULT_SET);
    NAMES = opts.names && typeof opts.names === "object" ? opts.names : null;
    ROLE = opts.role === "me" || opts.role === "her" ? opts.role : null;
    onCloseCb = typeof opts.onClose === "function" ? opts.onClose : null;
    dlg.classList.toggle("nvx-solo", SET.id !== "korea"); dlg.setAttribute("aria-label", SET.name); paintRoute();
    closeInvite(false); resetSteps();
    document.querySelectorAll("dialog[open]").forEach(d => { if (d !== dlg) d.close(); });
    try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); }
    if (window.APP) window.APP.renderPaused = true;
    write(KEY.played, Date.now());
    reset(); layout(); updateLives(0); updateFx(true); updateCombo(); paintSound(); hudScore = hudP = lvlShown = -1; hudShown = 0; updateHud(); showCard("title");
    dlg.focus({ preventScroll: true });
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }

  /* ---------- the occasional invite ---------- */
  const INVITE = { minSteps: 3, maxSteps: 7, quietMs: 1200, life: 28 };
  const nextNeed = () => INVITE.minSteps + Math.floor(Math.random() * (INVITE.maxSteps - INVITE.minSteps + 1));
  const INV_TITLES = ["Chill for two minutes?", "Escalation-free break?", "A tiny run to München?"];
  const INV_LINES = [
    "the escalations can wait. Run from Innsbruck to München — cheesecake and a wine box on the way.",
    "the truck can wait a bit longer for its signature. Fancy a quick run to {me}?",
    "dodge some paperwork, grab a giant yoghurt and find {me} in München. Two minutes, promise."
  ];
  let inv = null, invRaf = 0, invTimer = 0, lastInput = 0;
  addEventListener("pointerdown", () => { lastInput = Date.now(); }, { capture: true, passive: true });
  addEventListener("keydown", () => { lastInput = Date.now(); }, { capture: true, passive: true });

  function closeInvite(later) {
    if (!inv) return;
    const el = inv; inv = null; clearTimeout(invTimer); cancelAnimationFrame(invRaf);
    el.classList.remove("in"); el.classList.add("out"); setTimeout(() => el.remove(), 420);
  }
  function showInvite() {
    if (inv || dlg.open) return;
    const n = names();
    inv = document.createElement("div"); inv.className = "nvx-invite"; inv.setAttribute("role", "dialog"); inv.setAttribute("aria-labelledby", "nvx-inv-h");
    inv.style.setProperty("--life", INVITE.life + "s");
    inv.innerHTML = `<div class="nvx-inv-art" aria-hidden="true"><canvas width="184" height="184"></canvas>${["🍰", "🍷", "💆‍♀️", "🥛"].map((e, i) => `<span class="orb" style="--i:${i}">${e}</span>`).join("")}</div>
<div class="nvx-inv-copy"><p class="nvx-eyebrow">Chronicles of Novartis</p><h3 id="nvx-inv-h">${pick(INV_TITLES)}</h3><p class="t">${esc(n.her)}, ${esc(pick(INV_LINES).replace("{me}", n.me))}</p></div>
<div class="nvx-inv-actions"><button type="button" class="nvx-btn ghost" data-a="later">Maybe later</button><button type="button" class="nvx-btn go" data-a="play">Let's play ▸</button></div>
<button type="button" class="nvx-inv-x" data-a="later" aria-label="Close">${ICON.x}</button><i class="nvx-inv-time"></i>`;
    inv.addEventListener("pointerdown", e => { const b = e.target.closest(".nvx-btn"); if (b) ripple(b, e); });
    inv.addEventListener("click", e => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "play") openGame();
      else if (a === "later") {
        const el = inv; if (!el || el.classList.contains("bye")) return;
        if (reduced()) { closeInvite(true); return; }
        el.classList.add("bye");
        el.querySelector("h3").textContent = pick(["Okay… 🥲", "Fine. The truck will wait. 🚚", "Next time then! 💗"]);
        el.querySelector(".t").textContent = pick(["Hans the truck driver is a bit sad now.", "The escalations say hi. 👋", "Cheesecake will be here when you're back."]);
        setTimeout(() => { if (inv === el) closeInvite(true); }, 1100);
      }
    });
    inv.addEventListener("keydown", e => { if (e.key === "Escape") closeInvite(true); });
    document.body.appendChild(inv);
    requestAnimationFrame(() => inv && inv.classList.add("in"));
    write(KEY.invite, Date.now());
    invTimer = setTimeout(() => closeInvite(true), INVITE.life * 1000);
    // a looping mini-scene: she runs in place and hops over an escalation
    const c = inv.querySelector("canvas").getContext("2d"), t0 = performance.now(), PXm = 96, T = 2.4;
    const fake = { type: "esc", w: 52, h: 60, v: "P1!", seed: .3 };
    const frame = now => {
      if (!inv) return; invRaf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000, k = 184 / 240, cyc = (t % T) / T, ox = 300 - cyc * 400, cx = ox + 26;
      c.setTransform(k, 0, 0, k, 0, 0);
      const g = c.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, "#9fd0f2"); g.addColorStop(1, "#fde4d0"); c.fillStyle = g; c.fillRect(0, 0, 240, 240);
      mountains(c, 240, 196, t * 60, .1); hills(c, 240, 196, t * 120, .1); ground(c, 240, 196, t * 240, .1);
      c.save(); c.translate(ox, 197); drawObstacle(c, fake, t); c.restore();
      const s = clamp((PXm + 80 - cx) / 160, 0, 1), y = s > 0 && s < 1 ? Math.sin(s * Math.PI) * 92 : 0;
      c.fillStyle = "rgba(17,22,40,.14)"; c.beginPath(); c.ellipse(PXm, 197, 15, 3.5, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(PXm, 196 - y); drawHer(c, t * 12, reduced() ? "idle" : y > 0 ? "air" : "run", t); c.restore();
      if (reduced()) cancelAnimationFrame(invRaf);
    };
    invRaf = requestAnimationFrame(frame);
  }

  /* the invite pops up on its own after a random 3–7 steps through the trip (never for Mykola's role) */
  const sess = { steps: 0, need: nextNeed(), shown: 0, pending: false };
  const resetSteps = () => { sess.steps = 0; sess.need = nextNeed(); sess.pending = false; };
  const brandUp = () => { const b = document.getElementById("brand"); return !!(b && !b.hidden); };
  function autoAllowed() { return read("sbtrip-role", null) !== "me"; }
  function quietMoment() {
    const a = document.activeElement, mode = window.APP && window.APP.state && window.APP.state.mode;
    if (document.querySelector("dialog[open]")) return false;
    // full-screen overlays of the trip app: quiz, explore, interlude/finale, itinerary document
    if (["quiz", "xp", "inter", "finale", "pick"].some(id => { const el = document.getElementById(id); return el && !el.hidden; }) || document.querySelector("#doc.show")) return false;
    if (window.APP && window.APP.state && window.APP.state.quiz) return false;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return false;
    if (mode === "start" || mode === "pick") return false;
    return Date.now() - lastInput > INVITE.quietMs;
  }
  /* Korea only (auto-mounted in korea.html): step counting, the invite, the "More" menu entry */
  const KOREA_HOST = DEFAULT_SET === "korea";
  if (KOREA_HOST && window.APP && typeof window.APP.on === "function") window.APP.on("move", m => {
    if (!m || m.kind === "start" || m.kind === "pick" || dlg.open || inv) return;
    if (++sess.steps >= sess.need) sess.pending = true;
  });
  if (KOREA_HOST) setInterval(() => {
    if (!sess.pending || inv || dlg.open || document.hidden || brandUp()) return;
    if (!autoAllowed()) { resetSteps(); return; }
    if (!quietMoment()) return;
    resetSteps(); sess.shown++; showInvite();
  }, 400);

  /* ---------- More menu entry + deep links ---------- */
  let menuBtn = null;
  function refreshMenu() { const st = menuBtn && menuBtn.querySelector(".st"); if (st) { const b = read(KEYS.korea.best, 0); st.textContent = b ? `★ ${b}` : "Play"; } }
  const menu = KOREA_HOST && document.querySelector("#moredlg .menu");
  if (menu) {
    menuBtn = document.createElement("button"); menuBtn.type = "button"; menuBtn.className = "mi"; menuBtn.id = "btn-novartis";
    menuBtn.innerHTML = `<span class="ic">${ICON.game}</span><span><b>Chronicles of Novartis</b><small>A two-minute satirical runner · Innsbruck → München</small></span><span class="st">Play</span>`;
    menuBtn.addEventListener("click", openGame); menu.appendChild(menuBtn); refreshMenu();
  }
  if (qs.has("game")) setTimeout(openGame, 400);
  if (KOREA_HOST && qs.has("game-invite")) { const w = setInterval(() => { if (!brandUp() && !document.querySelector("dialog[open]")) { clearInterval(w); setTimeout(showInvite, 1200); } }, 500); }
  const levelSets = {};
  Object.keys(SETS).forEach(id => { const S0 = SETS[id]; levelSets[id] = { id, name: S0.name, levels: S0.levels, landmarks: S0.landmarks, notes: S0.notes, events: S0.events, bonus: S0.bonus, keys: S0.keys, ride: S0.ride }; });
  window.NovartisGame = { open: openGame, close: () => { if (dlg.open) dlg.close(); }, invite: showInvite, levelSets, defaultSet: DEFAULT_SET,
    _debug: { get G() { return G; }, SND, press, get PX() { return PX; }, TOTAL, OBST, get set() { return SET.id; }, get level() { return G ? G.level : -1; },
      /* jump to progress p (0…1) without the level pop-up; used by tests and screenshots */
      warp(p) {
        if (!G) return; G.dist = clamp(p, 0, 1) * TOTAL; G.level = levelAt(progress()); G.levelT = 0; G.obs = []; G.bon = []; G.y = terrain(G.dist); G.air = false;
        G.nextObs = G.dist + 260; G.nextBonus = G.dist + 700; G.nextMoped = G.dist + 500;
        while (G.noteIdx < NOTES.length && NOTES[G.noteIdx].p <= p) G.noteIdx++;
        musicLevel(G.level); updateHud();
      },
      sess: () => ({ ...sess, allowed: autoAllowed(), quiet: quietMoment(), hidden: document.hidden }) } };
})();
