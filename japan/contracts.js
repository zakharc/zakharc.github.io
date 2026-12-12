// roameo Japan v3 — shared contracts (frozen at CP1). Types are JSDoc only; runtime exports are constants.
// Owners: core.js / marks.js / sync.js / app.js = Lane A · board/route/day/sheet/views + css = Lane B · art/city3d/scenes = Lane C.

/**
 * @typedef {Object} Item          one itinerary stop (data/trip.json days[].items[])
 * @property {string} id            e.g. "j4-03"
 * @property {string} [t]           local start "HH:MM" (city time of the day)
 * @property {string} [end]         local end "HH:MM"
 * @property {string} kind          flight|transit|stay|sight|food|cafe|shop|nature|night|experience
 * @property {string} title
 * @property {string} [area]
 * @property {number} [lat]
 * @property {number} [lng]
 * @property {Object} [transit]     {mode,line,from,to,duration,cost,note}
 * @property {Array<Object>} [options]
 *
 * @typedef {Object} Day
 * @property {string} id            "j0" … "j14"
 * @property {string} date          "YYYY-MM-DD"
 * @property {string} city          Munich|Tokyo|Osaka|Kyoto
 * @property {string} [title]
 * @property {Item[]} items
 * @property {number} _i            index in T.days (added by core.index)
 *
 * @typedef {Object} FlatEntry      chronological stop with absolute times
 * @property {Item} it
 * @property {Day} day
 * @property {number} st            start, epoch ms
 * @property {number} en            end, epoch ms
 *
 * @typedef {Object} Trip           T — live, filled once data/trip.json is loaded
 * @property {Object|null} trip     raw trip.json
 * @property {Day[]} days
 * @property {Object<string,Day>} dayById
 * @property {Object<string,{it:Item,day:Day,k:number}>} itemById
 * @property {Object<string,Object>} stayById
 * @property {FlatEntry[]} flat
 *
 * @typedef {Object} CityMeta
 * @property {string} code          station-badge prefix: TK|OS|KY|MU|HM|NR
 * @property {string} name
 * @property {string} colorVar      CSS custom property name, e.g. "--c-osaka"
 * @property {string} scene         one of SCENES
 *
 * @typedef {Object} OpenState
 * @property {'open'|'closing'|'closed'|'unknown'} state
 * @property {number|null} until    epoch ms of the next state change, if known
 * @property {string} label         short human label ("Open until 17:00")
 *
 * @typedef {Object} Board
 * @property {'before'|'inair'|'trip'|'after'} phase
 * @property {Day|null} day         the day "now" belongs to (or the requested dayId)
 * @property {FlatEntry|null} now   stop in progress
 * @property {FlatEntry|null} next  next stop
 * @property {number|null} leaveBy  epoch ms to leave for the next stop (start − leg duration − 5 min); trip phase only
 * @property {{flight:Object,dep:number,arr:number,p:number}|null} inAir
 *
 * @typedef {Object} Decision
 * @property {'open'|'deciding'|'agreed'} status
 * @property {string|null} optKey   agreed option key ("<itemId>~<optId>")
 * @property {string|null} me       Mykola's pick
 * @property {string|null} her      Киця's pick
 *
 * @typedef {Object} Ctx            passed to every view module's mount(el, ctx)
 * @property {Trip} T
 * @property {Object} core          namespace import of core.js
 * @property {Object} marks         namespace import of marks.js
 * @property {{on:Function,off:Function,emit:Function}} bus
 *
 * @typedef {Object} BusEvent       what view modules' update(evt) receive
 * @property {string} type          one of EV.*
 * @property {Object} detail
 *
 * @typedef {Object} Change          trips/<id>.changes[id] — propose / agree
 * @property {string} id            "c-<base36 time><rand>"
 * @property {'me'|'her'} by
 * @property {number} at            epoch ms
 * @property {'swap'|'add'|'remove'|'time'|'note'} kind
 * @property {string} itemId        target stop (for add: the stop to insert after, or '' for the start of the day)
 * @property {string} dayId
 * @property {Object} payload       swap {optKey} · add {afterItemId, title, time, place, kind, note, replaces?} · remove {note?} · time {time, end} · note {text}
 *                                  (add + replaces = "replace this stop": the new stop takes the old one's place)
 * @property {'open'|'agreed'|'declined'} status
 * @property {'me'|'her'|null} resolvedBy
 * @property {number|null} resolvedAt
 * @property {{by:string,at:number,text:string}[]} replies
 *
 * @typedef {Object} Duel            roles.duel(itemId) — rps[itemId] as seen by me (the other hand stays secret until both threw)
 * @property {number} round
 * @property {'idle'|'waiting'|'their-turn'|'tie'|'won'} state   waiting = I threw; their-turn = they threw, I haven't
 * @property {string|null} mine     my hand
 * @property {string|null} theirs   their hand (only once both threw)
 * @property {'me'|'her'|null} winner
 * @property {{me:string|null, her:string|null}} picks   the two option keys being settled
 *
 * @typedef {Object} Approval
 * @property {'me'|'her'} by
 * @property {number} at
 * @property {number} version       agreed changes at approval time
 * @property {boolean} stale        an agreed change happened after approval
 *
 * @typedef {Object} QuizQ           trip.json quiz[]
 * @property {string} id
 * @property {string} itemId
 * @property {string} q
 * @property {string[]} a           3 answers
 * @property {number} ok            index of the right answer
 * @property {string} fact          one-line fact shown after answering
 *
 * @typedef {Object} Moment          trip.json moments.byItem[itemId] / moments.byKind[kind]
 * @property {string} emoji
 * @property {string} title
 * @property {string} text
 * @property {string} gesture       one of GESTURES
 *
 * Effective plan: T / core live bindings always hold base trip.json + agreed changes (roles.plan() === T);
 * core.base() is the untouched base. Added stops get ids "x-<changeId>" (flag _added = change id), removed stops are
 * left out of day.items (kept in day._removed), agreed time changes set t/end (items re-sorted by time), agreed
 * notes appear in item._notes [{by, at, text}], agreed swaps set item._pick and both picks.
 *
 * View module shape (B, C):  export function mount(el, ctx) {}   export function update(evt) {}   (update optional)
 *
 * art.js (C):    poster(sceneId,{theme}) → SVG string · stampArt({city,title,date,who}) → SVG string · attachHolo(el) → detach fn
 * city3d.js (C): supports3D() · mountHero(el,{dayId,scene,focus}) → {setDay(dayId,focus),pulseStamp(key),setTheme(t),pause(),resume(),destroy(),getStats()}
 *                playTransition('shinkansen'|'flight',{from,to}) → Promise (always resolves, ≤1.6 s)
 */

export const EV = Object.freeze({
  DAY_CHANGE: 'day:change',       // {id, prev, dir, source}            source: 'route'|'nav'|'swipe'|'key'|'hash'|'boot'|'board'
  ROUTE_SCRUB: 'route:scrub',     // {p, dayId}                          p = 0…1 along the whole route
  MARK_CHANGE: 'mark:change',     // {kind, key, who, on, remote}        kind: 'hearts'|'stamps'|'picks'
  STAMP_PRESS: 'stamp:press',     // {key, rect}
  SHEET_OPEN: 'sheet:open',       // {id}
  SHEET_CLOSE: 'sheet:close',     // {}
  SYNC_STATUS: 'sync:status',     // {state, pending, updatedAt}         state: 'off'|'wait'|'live'|'err'|'offline'; also sync.snapshot()
  TICK_MIN: 'tick:min',           // {ms}
  THEME_CHANGE: 'theme:change',   // {theme, contrast}                  theme: 'light'|'dark', contrast: 'normal'|'more'
  // additional (Lane A, CP1)
  TICK_SEC: 'tick:sec',           // {ms, force}                         1 Hz while visible (countdowns)
  ROLE_CHANGE: 'role:change',     // {role, prev}                        role: 'me'|'her'|null
  PRESENCE: 'presence:change',    // {who, at, view}
  VIEW_SHOW: 'view:show',         // {tab, prev}                         tab: 'journey'|'stays'|'stamps'|'info'
  TRIP_READY: 'trip:ready',       // {T}
  // v3.1 "Play it together" (Lane A, CP1)
  PLAN_CHANGE: 'plan:change',     // {changeId|null}                    effective plan (T) was rebuilt; re-render from T
  REVIEW_CHANGE: 'review:change', // {key, who, state, remote}          state: 'heart'|'skip'|null
  CHANGE_NEW: 'change:new',       // {id, change}                       a proposal by the other person arrived (remote, open)
  CHANGE_UPDATE: 'change:update', // {id, change, remote}               any proposal created/resolved/replied
  DUEL_CHANGE: 'duel:change',     // {itemId, duel, remote}             rps throw / reveal / tie / winner / rematch
  APPROVE_CHANGE: 'approve:change', // {approval, remote}               approval() snapshot (null = not approved)
  QUIZ_ANSWER: 'quiz:answer',     // {qid, who, a, ok, remote}
  PLAY_MODE: 'play:mode',         // {mode}                             mode: 'welcome'|'select'|'review'|'trip'
  NAMES_CHANGE: 'names:change',   // {names}
  DATA_CHANGE: 'data:change',     // {kinds, path?, remote, first?}     internal (marks/sync → roles): raw doc fields changed
});

export const SCENES = Object.freeze(['tokyo', 'tokyo-bay', 'osaka', 'himeji-kobe', 'nara', 'kyoto', 'flight-out', 'flight-home', 'shinkansen']);

export const TABS = Object.freeze(['journey', 'stays', 'stamps', 'info']);

export const ROLES = Object.freeze(['me', 'her']);

export const MARK_KINDS = Object.freeze(['hearts', 'stamps', 'picks']);

/** Top-level fields of trips/<id> (all merge-written per leaf; see roles.js for shapes). */
export const DOC_FIELDS = Object.freeze(['hearts', 'stamps', 'picks', 'presence', 'skips', 'names', 'changes', 'rps', 'approved', 'quiz']);
export const CHANGE_KINDS = Object.freeze(['swap', 'add', 'remove', 'time', 'note']);
export const CHANGE_STATUS = Object.freeze(['open', 'agreed', 'declined']);
export const HANDS = Object.freeze(['rock', 'paper', 'scissors']);
export const GESTURES = Object.freeze(['idle', 'wave', 'bow', 'point', 'heart', 'photo', 'cheer', 'sad', 'think', 'rps']);
export const PLAY_MODES = Object.freeze(['welcome', 'select', 'review', 'trip']);
/** Optional v3.1 modules app.js loads on demand (a missing file is a no-op): name → module file. */
export const PLAY_MODULES = Object.freeze({ welcome: './welcome.js', review: './review.js', interlude: './interlude.js', couple3d: './couple3d.js', game: './game.js', propose: './propose.js', duel: './duel.js', quiz: './quiz.js' });

export const SLOTS = Object.freeze({ heroArt: '#hero-art-slot', day3d: '#day-3d-slot' });
