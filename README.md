# roameo · our trips

*Two leaves. One shared adventure.* Trip companions for two. The site root is a small **trip hub** where you pick a country; each trip is its own app.

## Site structure

| Path | What it is |
| --- | --- |
| `/` (`index.html`) | **Trip hub.** roameo logo, wordmark and motto, plus one card per trip: **Japan** (upcoming, 29 Apr – 13 May 2027, live countdown to the Munich departure) and **Korea** (previous trip, 28 Oct – 7 Nov 2026). Tapping a card opens that trip (`japan/` or `korea.html`); `?as=me|her` on the hub remembers who holds the phone for both apps. One self-contained file with inline CSS/JS and no 3D. To add a country, add an entry to `TRIPS` (and its illustration) in the inline script. |
| `korea.html` | **Korea app** (Seoul ⇄ Busan, 2026). This was the site's `index.html` until Dec 2026. It is now framed as a past trip: the splash shows *Past trip · Oct–Nov 2026* and ⋯ → **All trips** goes back to the hub. Data, sync (`trips/seoul-busan-2026`) and storage keys are unchanged. |
| `japan/` | **Japan app** "tabiji" (2027): an HTML shell plus plain ES modules, offline-capable. See [Japan app](#japan-app-tabiji-2027) below. Trip data: `japan/data/trip.json`. |
| `visual-review/` | Korea's 40-place scene gallery (its iframe loads `korea.html?visual-preview=1`). |

**Old links keep working.** The hub runs a tiny script before it renders. Any link carrying `trip`, `fb`, `game`, `game-invite`, `visual-preview`, `motion-preview`, `visual-before`, `debug`, `freeze` or `p` (shared picks), or a non-empty `#hash`, is replaced with `korea.html` + the same query and hash. For example, `/?trip=sandbox&as=her` becomes `korea.html?trip=sandbox&as=her`. A plain `/?as=her` (or `as=me`) stays on the hub. It stores the role exactly like the Korea app does (`localStorage["sbtrip-role"]`) and adds `as=` to the trip it opens. Home-screen icons use the manifest's `start_url: "./"`, so they now open the hub.

## Japan app (tabiji, 2027)

Trip companion for 29 Apr – 13 May 2027 (Tokyo · Osaka · Kyoto · Tokyo, with Himeji/Kobe and Nara day trips). The itinerary is the instrument panel; the art and 3D frame it. No bundler or framework: `japan/index.html` loads `app.js` as an ES module, and an import map resolves every module (with a content hash once built). `japan/package.json` (`"type": "module"`) lets Node check and test the modules.

| File | Role |
| --- | --- |
| `index.html` | Shell: header, tabs, SVG icon sprite, mount slots (`#hero-art-slot`, `#day-3d-slot`, `#who-slot`), import map, theme bootstrap, Firebase config |
| `contracts.js` | Shared contracts: JSDoc types, event names (`EV`), scene ids, slots |
| `core.js` | Utilities, time (`now()` honours `?now=`), trip index `T`, `cityMeta`, `stationNo`, `sceneOf`, `dirUrl`, flight times, `isOpenAt`, `getBoard` (phase, now/next, leave-by, in-air progress), event `bus`, toasts |
| `marks.js` | Who holds the phone, hearts, stamps, picks and decisions (local-first) |
| `sync.js` | Firestore mirror of marks in `trips/japan-2027` (hearts/stamps/picks/presence) |
| `search.js` | Local search over stops, options, know-how and stays (romaji/diacritic-insensitive; filters open-now, ours, food, today) |
| `app.js` | Integrator: boot, router, day state, view registry, 3D/art wiring, service-worker registration, offline banner |
| `board.js`, `route.js`, `day.js`, `sheet.js`, `views.js` | Views — departure board, route, day page, stop sheet, stays/stamps/know-how/omikuji/who-picker. Each exports `mount(el, ctx)` and `update(evt)` |
| `tokens.css`, `ui.css` | Design tokens and UI styles (Shinkansen-wayfinding look, dark and Sunlight contrast) |
| `art.js`, `holo.css` | Original ukiyo-e-style posters and stamp art, holographic surfaces |
| `city3d.js`, `scenes-*.js`, `vendor/` | 3D day hero: poster first, Three.js r160 loaded lazily after idle when visible; city transitions |
| `sw.js` | Service worker (scope `japan/` only) |
| `data/trip.json` | Days, items, options, stays, flights, know-how |

**Data.** Edit `japan/data/trip.json`, then run `python3 tools/jp_enrich.py`. It adds per-day station `code`, `scene` and 3D `focus`, structured opening hours (`open`) where the free-text hours are unambiguous, and Japanese names/addresses for booked stays. Re-running it is safe. Public site: no booking numbers, PINs, prices paid or full surnames.

**URL parameters** (Japan app)

| Param | Effect |
| --- | --- |
| `?as=me` / `?as=her` | Who holds the phone (stored as `sbtrip-role`, shared with Korea and the hub) |
| `?trip=<id>` | Use another Firestore doc and separate local storage (tests use `qa-…` docs and delete them afterwards; `seoul-busan-2026` is refused) |
| `?now=2027-05-08T13:10+09:00` | Pretend it is that time (countdown, in-air, now & next, open/closed, today) |
| `?3d=0` / `?3d=debug` / `?3d=1` | Poster only / 3D with stats overlay / force the 3D loader |
| `?sw=0` / `?sw=1` | Unregister the service worker / register it on an unbuilt (dev) copy |

**Offline.** On built pages `sw.js` precaches the shell, every hashed module and stylesheet, the icons, `trip.json` and the Three.js files. A cold start without network renders the trip from cache. `trip.json` is served from cache and refreshed in the background, and the app also keeps a copy in `localStorage` (`jp27-trip`; the fetch gives up after 4 s). Hearts, stamps and picks made offline are queued and sync when the phone is back online. A new deploy shows **Update ready — tap to refresh**. The worker never handles the hub or `korea.html`.

**Dev harnesses.** `japan/dev/*.html` (for example `b-board.html`, `b-route.html`, `b-delights.html`, `c-scenes.html`) test single modules with fixture data. They are not linked from the app and never published: `deploy.sh` takes every `*/dev/` folder out of the commit it pushes (the files stay on disk, untracked), and refuses to publish if any are still staged. Unbuilt copies don't register the service worker unless `?sw=1`.

## Build and test

```bash
./deploy.sh --check                     # build + syntax check (no commit/push)
node --test tools/test-japan-core.cjs   # Japan: opening hours, departure board, flights, decisions, search
node tools/test-city-scenes.mjs         # Japan: posters, 3D scene budgets
node --test tools/test-place-search.cjs tools/test-trip-map.cjs tools/test-scene-transitions.cjs tools/test-scene-motion.cjs   # Korea
python3 tools/jp_enrich.py              # Japan data enrichment (idempotent)
```

`tools/build.py` (run by `deploy.sh`, including `--check`) **rewrites tracked files**: the `<meta name="build">` stamp in `korea.html`, `index.html` and `japan/index.html`, the Korea data/asset versions, `visual-review/index.html`, `seoul-busan-trip.kml`, the Japan import map (`./x.js → ./x.js?v=<hash>` for every module reachable from the page, including dynamic imports and shared modules like `../scene-motion.js`) and `japan/sw.js` (`BUILD` cache name + `ASSETS` precache list). Module files themselves are never rewritten, and running it twice only changes the stamp. After a local `--check`, revert those files with `git checkout` if you only wanted the check. `--check` also runs `node --check` on every `japan/**/*.js` module (except `vendor/`).

The Korea app's history continues below.

**Version 2.0** — roameo becomes a trip hub: the start page lets you pick a country (Japan 2027 upcoming and selected by default, Korea 2026 as a past trip). Korea moved to `korea.html` (old links redirect). New Japan app at `japan/` — "tabiji 旅路": washi/sumi/vermilion design, Shinkansen route navigator, noren transitions, hanko stamp book, kanji of the day, Golden Week touches, omikuji, hearts and stamps synced between both phones, and a researched 15-day itinerary (`japan/data/trip.json`).

**Version 1.18.1** — Completes the monitor-framing follow-up: game characters are 20% larger than v1.18 on mouse/trackpad monitors. Phone and touch-tablet framing is unchanged. Includes all prior game v4, map/3D smoothness, Discover, sandbox and comfort integrations.

**Version 1.18** — Integrates game v4: six levels including the Azores, moped pickups, more work obstacles, readable slow-motion notifications and step-based invites. Monitor framing is another 40% smaller than the first v4 view; phone and touch-tablet framing is unchanged. Retains the sandbox, Discover, map smoothness and cinematic integrations.

**Version 1.17** — Smoother map and 3D world: map open/close and day "unfold" animations, the 3D world rests while the map covers it; flick inertia, rubber-band tilt/zoom, trackpad pinch and double-tap reset in the 3D scene; idle shader/stage warm-up for the next stop.

**Version 1.16** — Trip map Discover: scored places around any stop from OpenStreetMap, Wikipedia and Wikidata (estimated "worth visiting" 0–100 with reasons), shadow marks on the map, and ♡ saves that sync between both phones (`saved` in the trip doc).

**Version 1.15** — Chronicles of Novartis v3: springy pop-up cards, 3-2-1 countdown, level events with choices (🛡️ shield, ❤️, slow-mo), pause/game-over/win toys (coffee, excuse generator, RCA slot machine, signature + RELEASED stamp).

**Version 1.14** — Test as her: a safe test copy (`?trip=sandbox&as=her`, ⋯ → Test as Киця) seeded read-only from the real trip, with its own device storage, switch person, reset and leave.

**Version 1.13** — Final combined UX review: narrow-phone day capsule, 44px game controls and ribbons that fit, reduced-motion game messages keep their reading time, driver card traps focus, map search focus and ARIA clean-up.

**Version 1.12** — Trip map convenience pass: time check (leave-by, time at each stop, tight-connection warnings), Today view with Next up, KakaoMap links and a 🚕 driver card in Hangul, find, ▶ Play the day, smoother sheet and transitions, layered Esc; fixes Esc not closing the map after a popup.

**Version 1.11** — Chronicles of Novartis v2: five levels with their own scenery and songs, comic splashes, combos, phone-notification gags, its own music/SFX toggle; smoother 120 Hz physics.

**Version 1.10** — Integrated cinematic miniature worlds: 40 distinct atmospheres, soft-edged architecture, sculpted terrain, continuous scene transitions and frame-rate-independent camera/pose motion. Preserves Spotlight/Scout, the comfort interface, trip map and mini-game.

**Version 1.9.1** — Trip map returns instantly after a suggestion closes (no gap where another pop-up could slip in).

**Version 1.9** — Trip map (`trip-map.js`): a keyless street/satellite map of the plan with day routes, options, Explore ideas and open suggestions; swap, move, add or remove a stop straight from the map (through the usual agree-together flow).

**Version 1.8** — Chronicles of Novartis mini-game (`novartis-game.js`): a two-minute runner from ⋯ or an occasional invite; the 3D scene pauses while it's open.

**Version 1.7** — Apple-inspired comfort layer (`experience.css` / `experience.js`): trip overview with all days, top-bar search, glass surfaces, system typography, visible focus, 44px touch targets, **Back to the scene** on the phone sheet; integrated with Spotlight search and Scout report.

**Version 1.6** — Spotlight-style change search (⌘K / ⋯ → Search places): one field with live suggestions, commands (`move`, `remove`, `swap`, `note`), ↑↓/↵ and a short review step. New **Scout report** on every stop: generated at-a-glance summary, live surroundings from OpenStreetMap, one-tap rating links (Google, Tripadvisor, Naver, Kakao, Michelin, blogs) and **Swap ideas** with reasons (nearby, cheaper, rain plan, open later, similar dish/vibe, our pick) that turn into a suggestion in one tap.

**Version 1.5** — 40 place-specific scene designs, sheet-aware framing, cache-versioned visuals, fast intro transition fixes and an expanded Before/After gallery. Search and shared itinerary changes are preserved.

**Version 1.4** — Changes to the plan: propose add / replace / move / drop / note from any stop, day or Explore card; search places, Wikipedia photo lookup; agree together; agreed changes become part of the trail on both phones.

**Version 1.3** — polish round from her first test: no ground flicker (depth offsets on stacked ground layers, tighter near plane), landmarks no longer pop up/down on arrival, nothing stands between camera and couple (street trees/poles and stage props keep out of the camera corridor, neighbouring landmarks in the corridor are hidden, Namsan pines removed, lanterns rise behind the landmark), tall buildings sit off-axis.

**Version 1.2** — roameo branding: animated splash (two-leaf logo, Nunito wordmark, motto, Start button) before the welcome hill; roameo app icons, manifest, OG card.

**Version 1.1** — twenty authored place scenes (external visual patch) merged: fade in/out on arrival, phone-aware framing that keeps the couple readable, clouds/stage handled, review gallery kept offline from live sync.

**Version 1.0** — shared with Киця 💗. Set-dressing keeps a clear corridor between camera and couple (no more props in front of their faces), Common Ground sign fixed, umbrella held above both heads, shared data reset for a fresh start.

**Version 0.3** — Explore more places (찜): 20 extra Seoul + 5 Busan ideas with the catch, fit, cost and route; auto-shown once per session when each city's trail is done; marks sync between phones and appear in the summary, itinerary and My Maps export.

**Version 0.2** — visual direction pass: per-entry scene overrides (127), painted horizon backdrops with day/night cross-fade, neighbourhood kits (Myeongdong neon, Seongsu brick, hanok lanes, Gamcheon/Ihwa hill houses), real Hangul venue signs, the chosen dish at every meal, low three-quarter arrival camera, autumn welcome hill.

**Version 0.1** — first complete release (Oct 2026): full 11-day trail, character pick, per-stop stages and moments, quiz, live two-phone sync, Busan interlude, finale.

The Korea app (`korea.html`, formerly `index.html`) is a single-file trip companion with a 3D trail, choice cards with ♥ picks for two people, live sync (Firebase), Google My Maps export and an illustrated itinerary.

## Deploy / redeploy (one command)

```bash
./deploy.sh                 # build → check → commit → push → wait until live
./deploy.sh "Added day 3"   # same, with your own commit message
./deploy.sh --check         # build + syntax check only
```

`tools/build.py` injects the Korea data into `korea.html` and versions its assets, stamps the same build into the hub and both apps, and versions the Japan modules and service worker (see [Build and test](#build-and-test); `ROAMEO_SKIP_JAPAN_STAMP=1` leaves `japan/` alone). `--check` runs `node --check` on the inline scripts of `korea.html`, `index.html` and `japan/index.html` and on every Japan module. After a push, the deploy waits until the live root `index.html` (the hub) serves the new stamp.

The first run logs you into GitHub in the browser, creates the public repo `zakharc.github.io` (a GitHub *user site*, served at the domain root) and switches GitHub Pages on. Every later run just pushes your changes and prints the live URL once the new build is served.

Site: `https://zakharc.github.io/` — a GitHub *user site* served at the domain root: hub at `/`, Korea at `/korea.html`, Japan at `/japan/` (link previews point at `https://zakharc.github.io/japan/`). The repo was renamed from `seoul-busan`, and the tiny `zakharc/seoul-busan` repo redirects every old `…/seoul-busan/…` link, keeping query and #hash; the Japan app and its service worker use relative paths, so they also work under the old prefix. The move itself is scripted in `tools/move_to_user_site.sh --redirect-dir <redirect site> [--dry-run]`: it renames the repo, points Pages and `origin` at it, publishes the redirect repo under the old name and verifies both with curl. `deploy.sh` derives the live URL from the repo `origin` actually points at. Her hub link adds `?as=her`. Inside the Korea app, ⋯ → Sync copies a `korea.html?as=her…` link that carries the sync key.

## On the phone

- **Trip overview:** the day capsule at the top opens all eleven days, with dates, cities and stop counts. Choose a day to open its timeline directly. Search, shared picks and bookings are also one tap away in the overview; sound remains in More.
- **Quick research:** the search icon in the top bar opens the Spotlight place search. On a keyboard, use **Cmd/Ctrl+K**.
- **Comfortable controls:** quieter glass surfaces, system UI typography, visible keyboard focus, 44px primary touch targets and an explicit **Back to the scene** button on the phone's place sheet. Hidden trail panels are excluded from keyboard navigation; arrow keys inside a dialog no longer move the trail behind it. Reduced-motion preferences remove UI delays and looping decoration; scene motion remains managed by the 3D layer.
- **Moving around the 3D scene:** drag to look around. A quick flick keeps turning and slows down by itself. Tilt and zoom stretch a little past their limits and spring back instead of stopping hard. Pinch (or a trackpad pinch on a computer) zooms the scene, not the page. **Double-tap** anywhere but on the couple to glide back to the usual view. While you stand at a stop, the app quietly prepares the next stop's stage and the day's places (building them hidden and compiling their shaders in idle time), so the next walk and arrival start without a stall. With *reduce motion* on there's no fling or stretch.
- On narrow phones the day capsule keeps the day number visible alongside Search, Map, Picks and More; its accessible label still includes the city. Map search returns focus to the map after choosing a result, and **Show the driver** keeps keyboard focus inside its card until Done or Escape.
- Phone flow is staged: pick a character → the 3D scene fills the screen with a **Start the day** pill → the couple walks → an arrival pill pulls up the info sheet. Swipe the sheet down (big handle) or tap the scene to put it away; tap the pill or the title in the bottom bar to bring it back. `?debug=1` shows an on-screen diagnostics overlay.
- Android (Samsung Internet / Chrome): open the link → menu → **Add to Home screen** — the page ships a web manifest and icons, so it installs as a standalone app with its own icon. iPhone: Share → **Add to Home Screen**.
- **Trip map:** the map icon in the top bar (also **See it on the map** in the trip overview, **Map** on each day card and ⋯ → **Trip map**) shows the plan on a street map. The day list sits in a bottom sheet that follows your finger: drag or flick its handle, or tap it. Swipe the day title left or right, or use ‹ ›, to change the day. Tap a stop to fly to it with its actions in the list, or tap a pin for a card. Long-press anywhere on the map to suggest that spot. 🔍 finds any stop, option, idea or hotel. **✨ Discover** scores what's around the stop you're looking at; ♡ saves a place for both of you.
- **Chronicles of Novartis** (`novartis-game.js`, self-contained): a two-minute satirical 2D runner in six levels. Her figurine (a 2D port of the 3D one, same palette) runs from Innsbruck to München, where Mykola waits.
  - **Levels:** Monday in Innsbruck → Audit Week → Kufstein Golden Hour → **Horrors of Azores** → Bavarian Weekend → München by Night.
    - The Azores level has her on a rental moped on rolling hills, with the Atlantic, volcanic islands, fog, rain and lightning, and a fado-style tune.
    - Obstacles there are cows on the road and landslides.
  - **Obstacles:** escalations, the truck waiting for sign-off, weekend guests and the parents' paperwork, plus more work life: a colleague on vacation, an all-day "quick sync", the system stuck at loading 99%, and overdue trainings.
  - **Moped power-up:** collect 3 🛵 tokens (HUD shows ●●○) to ride faster for 8 s. Hitting something while riding costs the moped, not a heart.
  - **Phone notifications:** they wait until the level banner has gone, then the game slows to 30% while the message is on screen (about 5 s) so it can be read comfortably.
  - **Big screens:** mouse/trackpad monitors show characters 28% smaller than the first v4 framing (a 40% zoom-out, then 20% closer at the user's request): 36% of the original scale at ≥1100×640 and 48% at ≥900×560, so she is about 85 px tall on a 1440×900 laptop. Touch tablets keep the half/two-thirds framing, and phones keep the original close-up view. World labels remain readable and the canvas backing store stays near 2.6 MP.
  - **Invite:** pops up automatically after a random 3–7 steps through the trip (counted from the app's navigation events), only in her role and never over dialogs, overlays or typing.
  - **Japan edition:** the same game, opened from the Japan app through `japan/game.js` (`openGame(ctx)`, `maybeInvite(ctx)`), or with `window.NovartisGame.open({levelSet: 'japan', names, role, onClose})` / `<script data-level-set="japan">`. Eight levels: Haneda 06:55 jet-lag sprint → Shibuya Scramble Rush Hour → Shinkansen: Seat E for Fuji (a cut-away train car; the scenery rushes past the windows) → Dōtonbori Neon Night → Himeji: Children's Day → Nara: Deer Ambush → Kyoto: Lanterns & 1,000 Gates (rain, umbrella, the Inari climb) → Tokyo by Night: return check-in. Japanese obstacles (suitcase, vending machine, scramble crowd, ekiben trolley, bowing conductor, crab, deer, tour group, fox, Children's Day parade, umbrellas) join the work ones; treats are onigiri, onsen, giant matcha and a sake box; three 🚲 give a mamachari ride. It keeps its own best score (`jp27-novartis-best`), starts with sound off, and adds no Korea menu entry or invite. Korea is unchanged and stays the default.
- **Game pop-ups and interactions:** cards spring in and out over a dimmed scrim, their content appears in a staggered sequence, and on desktop they tilt toward the pointer with a soft glare. Buttons ripple, and the main button shimmers.
  - **Start and resume:** a 3-2-1 / READY? countdown, then GO, after which she eases back up to speed.
  - **Title card:** tap her to make her jump and talk.
  - **Level events:** at levels 2–6 a typewriter pop-up appears (the Auditor, Hans the truck driver, SATA in the Azores, WhatsApp about Kevin, Mama about the Vollmacht) with three choices: points, a 🛡️ shield, +1 ❤️, slow motion, wine or yoghurt. Use keys 1–3 or tap; Esc means "left on read".
  - **Pause card:** a coffee cup you can sip (+100 when fully caffeinated) and an excuse-for-the-boss generator.
  - **Game over:** a root-cause-analysis slot machine.
  - **Win:** sign the release on a signature pad, or tap "Sign for me", and the RELEASED stamp slams down while the stats count up.
  - **Invite card:** "Maybe later" gets a playful sad goodbye.
  - **Reduced motion:** cards fade, and text appears without the typewriter effect.
- Game sound, pause and close controls have 44px touch targets; the compact HUD keeps five hearts and a four-digit score visible even at 320px. Level ribbons fit narrow phones; reduced-motion mode fades timed messages without shortening their reading time.
- Regression checks use Node's built-in test runner; browser QA also walks the app in a phone-emulated browser (360×780 Galaxy profile) and checks framing, overflow, touch targets and console errors.

## Editing

- Content lives in `data/meta.json`, `data/days-a.json`, `data/days-b.json`. After changing stops/options run `python3 tools/commutes.py` (OSRM routing, cached) and then deploy.
- The Korea UI/3D code is in `korea.html`. `tools/build.py` injects the data and stamps the build; `deploy.sh` runs it for you.
- The additive interface layer lives in `experience.css` and `experience.js`, loaded by two tags at the end of the document head. It uses the existing app/navigation handlers, leaves 3D geometry and camera framing untouched, and does not run in `?visual-preview=1`. `tools/build.py` versions both tags (`?v=` content hash), like `place-scenes.js`, so phones never keep a stale copy.
- The trip map lives in `trip-map.js`, loaded by one `defer` tag after `experience.js` and versioned the same way. It injects its own styles. It loads Leaflet, MapLibre GL and the Leaflet–MapLibre bridge from unpkg (pinned versions with SRI) only the first time the map opens. It reads `APP.days`, `APP.placeOf`, the trip-data commutes and Explore ideas, and the `sbtrip-props-v1` cache; it never writes them. Every change goes through `APP.openComposer`. It does not run in `?visual-preview=1`.
- Street scenery (ginkgo trees, hanok lamps, lantern wires, gates, Hangul signs, benches, flowers) is generated per day in `buildStreet()`; the Hangul sign words live in the `hangulTex` atlas next to it. Counts scale down automatically on phones (`lowEnd`).
- Local preview: `python3 -m http.server 8765` → http://127.0.0.1:8765/ (hub) · http://127.0.0.1:8765/korea.html (Korea app) · add `?debug=1` for the on-screen diagnostics overlay.

## Cinematic visual revision

The revision developed on `visual/cinematic-scenes` is integrated into `main`: **cinematic miniature worlds** with softened architectural edges, bevelled terrain, textured surfaces, slower coastal water, distinct sky/light/haze palettes and a named atmosphere for each visit. The itinerary and couple stay intact, alongside the comfort interface, Spotlight/Scout, map and mini-game.

Travel now connects scenes with continuous world reveals, lighting handoffs and frame-rate-independent camera/pose springs instead of blank-canvas fades at every stop. Phone sheet framing, interactive camera controls and reduced-motion support are preserved.

Open `/visual-review/` for the 40-place comparison gallery, or `/korea.html?motion-preview=1` for the real trail and controls without live sync. See [VISUAL-SCENES.md](./VISUAL-SCENES.md) for visual direction, motion behavior and validation commands. Integration and local validation do not deploy the site; publishing remains a separate step.

## Live sync

In the app: ⋯ → **Sync between phones** → follow the 4 steps (free Firebase project, Firestore, rules, paste `firebaseConfig`). Then **Copy her link** and send it.

Places saved on the trip map live in the trip document under `saved.<place>.<her|me>` (title, Korean name, position, kind, score, top reasons, where it was found). They are written only when someone taps ♡. `korea.html` hands the map `APP.syncSet` and an `APP` `"remote"` event for this; nothing else in the plan is touched. In a test copy (`?trip=sandbox…`), saves go to the copy like everything else.

### Test as her (safe copy)

To see the app exactly as Киця does without touching her history: ⋯ → **Test as Киця** (shown on your phone, not hers), or open `https://zakharc.github.io/?trip=sandbox&as=her` directly.

- It opens a **test copy**: a separate Firestore document (`trips/sandbox`) made once from a read-only copy of the real trip. Hearts, picks, quiz answers, suggestions, pokes and "who's online" all go to the copy. The real trip (`trips/seoul-busan-2026`) is only ever read, never written.
- The copy also gets its **own storage on the device** (keys prefixed `sbx:<trip>:<person>:`), so your real role, picks and caches on this phone stay exactly as they were. Leaving test mode brings back your real app.
- An amber frame and a **🧪 Test copy · Киця** tag show you're in test mode. Tap the tag (or ⋯ → **Test copy**) to switch to Mykola's view of the same copy, open the other person's view in a new tab (to try suggest → agree from both sides), **reset the copy** from the real trip as it is now, or **leave test mode**.
- The copy persists between test sessions until you reset it. Any `?trip=…` link (including QA scratch trips) uses its own device storage the same way.

### Finale

After the last stop (→ at the airport, the ✨ pill, or ♥ → *Roll the credits*) the camera returns to the autumn hill from the welcome screen: golden hour slides into a starry night while the couple plays through their gestures, lanterns rise, a heart blooms, fireworks go up over Seoul, and the words build up to **An amazing trip is coming.**

### Changes to the plan (her research, his research)

Either of you can propose a change from any stop (**💡 Suggest a change** in the sheet), from the **＋** on a day card, from the summary, or from an Explore card (**＋ Plan**): **replace** a stop with another place, **add** a place anywhere in a day (search Korea on OpenStreetMap, paste a link, say why, optionally pull photo/blurb from Wikipedia), **move** a stop to another day/time, **drop** it, or just leave a **note**. The other one gets a badge in ⋯ and a toast, can reply, and taps **💞 Agree** or **Not this one**. Agreed changes are written into both phones' plan (`props` in Firestore, applied at boot): added places become real stops on the 3D trail with their own stage, moment, quiz-less sheet, route links, itinerary entry and My Maps placemark; dropped stops are struck through and skipped by →; replaced stops get the new option pre-selected. A change that lands while the app is open shows a *Reload to see it* pill.

**⋯ → Search places** (or ⌘K / Ctrl+K on a computer) opens a Spotlight-style panel: one search field, suggestions update while typing (trip places and Explore ideas, matched by English or Korean name), ↑↓ to select, ↵ to choose, Esc to close. Typing a command finds stops across all days: `move …`, `remove …` / `drop …`, `swap …` / `replace …`, `note …` (e.g. `remove day 2`). Opened from a stop, the first rows are that stop's actions, followed by 💡 swap ideas. **Search more places** queries OpenStreetMap (Nominatim) across Korea for the chosen city; **Use "…" as a new place** accepts a name or a research link. Choosing a row opens a short review (who/where/when, a mini scout report and rating links, optional place details) and **Send suggestion**: nothing in the plan changes until the other one agrees.

### Scout report & swap ideas

Every stop sheet has a **Scout report**:
- **At a glance** chips generated from the trip notes: cost tier (Free / ₩ / ₩₩ / ₩₩₩), time needed, rain-proof or outdoors, best at sunset / after dark, some climbing, book ahead, vibe, and closing days. A warning appears if the place is usually closed on that day of the week.
- **Around you**, live from OpenStreetMap (Overpass API, cached 14 days per place, loaded only when the card scrolls into view): nearest subway station, cafés and eateries within 500 m, nearest toilet, convenience store and ATM, step-free access, the map's listed opening hours and the official website when OSM has them. Walk times are estimates.
- **Ratings & reviews — check on**: one-tap links to the exact Google Maps place (using the stored place ID when available), Tripadvisor, Naver Map, Kakao Map, Michelin (food) and Naver blog reviews. The app does not show star ratings itself: Tripadvisor has no open API and Google ratings need a paid Places API key, so the links open the live scores on those sites instead of showing copied or invented numbers.
- **Swap ideas**: up to six alternatives of the same kind (sight ↔ sight, food ↔ food, café ↔ café) from Explore, unused options on other days and nearby OpenStreetMap places, each tagged with why it's suggested: 📍 walking distance, 💸 cheaper/free, ☔ rain plan, 🌙 open later (evening stops), ✨ similar dish / same vibe, 💎 our pick. Places closed that weekday are skipped. **Swap in** or **＋** opens the suggestion with the reason pre-filled; 🎲 **Surprise me** picks one at random.

Hotels, stations and transfers get only the practical parts (cost, time, around you, links).

Search, Spotlight and Scout regression tests: `node --test tools/test-place-search.cjs`.

### Trip map

A Google-Maps-style view of the itinerary for checking a day at a glance and reworking it together. No API key: the street map is [OpenFreeMap](https://openfreemap.org) (vector OpenStreetMap data, labels in Latin and Hangul, a dark style when the app is dark). The satellite view is Esri World Imagery. Without WebGL, or if the vector style can't load, the map falls back to standard OpenStreetMap tiles. If nothing can load, the day list still works and every stop opens in Google Maps.

- **See the plan:** day chips (or **All days**, with Seoul ⇄ Busan and the KTX) colour each day's route. The numbered pins follow the chosen options and agreed changes. Dotted lines are walks, solid lines are taxi rides. The walk or taxi verdict, minutes, distance and fare come from the same OSRM table as the stop sheet, with estimates (marked *est.*) for places added later. Each day shows its total walking and taxi time, and flags hops over 30 minutes.
- **Compare:** layers (top right) show the unchosen options (A/B rings joined to the current pick), Explore ideas (◇), open suggestions (💡, dashed lines to the stop they would replace), other days' stops (faded), and a satellite view. **📍** shows your own position once you are in Korea.
- **Time check:** every leg shows when to **leave by** (the next stop's time minus the ride and 5 minutes), and every stop shows how long you have there. When a change leaves too little time for a stop's usual visit length, or no time at all, the stop and the day get a ⏱ **tight connection** warning.
- **Today:** during the trip (on Korea time) the map opens on today, marks the chip **Today**, and shows a **Next up** card: the next stop, when to leave and how many minutes are left. One tap flies to it.
- **Getting around in Korea:** Google Maps has no walking or driving directions in Korea, so each stop and leg also links to **KakaoMap**. Walking legs open Kakao's walking route, and the others offer transit, car or taxi. **🚕 Show the driver** turns the screen into a large card with the Korean name and "이곳으로 가 주세요" (please take me here), plus **Copy Korean name**.
- **▶ Play the day:** a dot travels the day stop by stop while the camera and the list follow, with how you get there and when you arrive. Touching the map, pressing Esc or tapping **■ Stop** ends it.
- **Rework:** every stop has **Open in trip**, **KakaoMap**, **Google Maps**, **🔁 Swap**, **🕒 Move**, **✖ Remove** and **📝 Note**. **💎 Ideas near this day** lists up to five Explore places within 4 km, and **＋ Add** suggests one right after the stop it is closest to. Tapping a faded stop from another day offers **Move to Day N**. On a computer, drag a stop (⠿) onto another stop or onto a day chip. Right-click or long-press the map to name that spot (OpenStreetMap reverse lookup) and suggest it. All of these open the usual suggestion review with day, slot, place and a short "📍 x km from …" note filled in. Nothing changes until you both agree, and the map comes back after you send or cancel.
- **Take it along:** **Day in Google Maps** opens the whole day as a multi-stop route. **Google My Maps (KML)** on the All-days view exports the chosen plan, like the summary does.
- **Smooth by default:** the map opens and closes with a short animation, flies between days and stops, slides the list when the day changes, and highlights the pin under the row you point at (and the reverse). When a day comes up, it **unfolds**: taxi legs draw themselves and walks fade in leg by leg, and the numbered pins drop in in the order you visit them. Cards scale in from their pin, the chosen pin gets a soft pulsing halo, and a stop's actions slide open. On first open the panel animates in over a soft shimmer, and the map is built and faded in once it has drawn, so the opening animation never stutters. The 3D world behind rests while the map covers it (as with the mini-game) and wakes as the map fades away; a map opened mid-walk leaves the walk running. Reopening it on the same day within 15 minutes keeps your place. The map libraries are fetched quietly in idle time after the splash (not on Save-Data or 2G) and loaded the moment you point at or touch a map button, so it usually opens instantly. With *reduce motion* switched on, the animations become instant cuts.
- **✨ Discover around a stop:** **Discover around** on any stop (or **✨ Discover nearby** on the day, or **D**) scans up to a 20-minute walk around it. Five open sources are asked at once, and results appear while they arrive, with a radar sweep:
  - **OpenStreetMap** (sights, heritage, parks, markets, stages, and restaurants, cafés and bars that list an English name);
  - **Wikipedia** in English and Korean (geosearch with last month's page views; non-places such as dynasties, events or stations are left out);
  - **Wikidata** (how many language wikis cover a place, its English name, and protected-heritage status);
  - **our own research** (Explore ideas and unchosen options).

  The same place from different sources is merged. Each one gets a **worth-visiting score** from 0 to 100, made of: how well known it is (up to 35, from Wikipedia views and languages), protected heritage (12), our own research (20), listing detail (13; for food 25, judged on local cuisine, English name, hours, website, and minus points for chains, because open data has no restaurant ratings), and the walk from the stop (20). Tiers: Must see 70+, Worth the detour 55+, Nice if nearby 40+.

  Results show as **shadow marks**: a ring filled to the score, the kind as an icon, and hearts for saves. They pop in by rank, count up and lift live as Wikidata and heritage answers arrive. Overlapping lower scores are hidden at the current zoom and appear when you zoom in. Filter by Sights, Food & cafés, Views & parks, Night or ♥ Saved, and choose a 5, 10 or 20-minute walk. **Follow the stop I pick** re-centres the scan when you choose another stop. A place's card shows the score breakdown, its sources (with links) and **♡ Save**, **Add after** the stop, **Swap it in**, **Show the driver**, KakaoMap and Google Maps. Add and Swap open the usual suggestion with the score and reasons in the note. Answers are kept for a week per spot, so going back is instant. With no connection, only our own research is scored.
- **♥ Saved places:** a saved place stays on the map as a shadow mark with its score and the heart of whoever saved it (pink for her, blue for him). It syncs to the other phone live, with a "💗 … saved …" note, and is listed under **♥ Saved places** for the city, with **Add** to the day, **Save too**, and **Discover around** it.
- **Keys** (computer, while the map is open): **[** and **]** change the day, **A** shows all days, **/** searches, **D** discovers around the stop, **P** plays the day, **F** fits the map, the arrow keys pan. **Esc** closes whatever is on top: the open card, the driver screen, search, layers, the tour, the selected discovery result, Discover itself, and then the map.

Map model tests: `node --test tools/test-trip-map.cjs`.

### Explore more places (찜)

`data/explore.json` holds 20 extra Seoul places and 5 extra Busan places that are **not** in the plan — each with why it's great, the catch, where it could fit, time, cost and how to get there. The page opens by itself once per session after the last Seoul stop before the KTX (Sun 1 Nov) and after the last Busan stop (Wed 4 Nov), and any time from ⋯ → **Explore more places** or the summary page. Tap **찜** (or double-tap a photo) to mark a place; marks sync like hearts (`review/x-…/her|me`), show on the summary, in the illustrated itinerary and in the My Maps export. After editing places run `python3 tools/explore.py` (taxi/walk from the nearest hotel, OSRM, cached) and deploy.

### Hello, Busan (interlude)

The first time the trail reaches a Busan place (the KTX on day 6) the app cuts to a camellia cliff above Gwangalli: the sea shader slides from azure to gold, the Gwangan bridge cycles its lamp colours, gulls and sailboats drift by, and **Hello, Busan.** builds up word by word. *Step off the train →* carries on to the stop you were heading for. It plays once per session; the 🌊 button on any Busan day card replays it.

### Place scenes

Forty scene designs serve 41 selectable visits with place-specific Three.js environments (`place-scenes.js`, described and tested in `VISUAL-SCENES.md`). They now include the cable cars, Gwanghwamun, Jogyesa, Gyeonghuigung, Seonyudo, Café Onion, coastal paths, lighthouses, Spa Land, book and food markets, and the glasshouse alongside the original twenty. When the couple arrives, the generic world fades out and the authored scene takes over with its own sky and light. The phone framing keeps the figurines above the half-height information sheet. The Before/After gallery is at `/visual-review/`; `?visual-before=1` retains generic models in the normal trip. Scene imports are content-versioned during the build.

### Stages

Each of the 127 selectable entries has a scene override in `SCENE` (`korea.html`): a painted horizon backdrop (Bugaksan ridge, Namsan forest, Seoul/Busan skylines, Han River bridges, Gwangan bridge over the sea, Gamcheon hill houses, Jagalchi harbour, Seongsu brick), a neighbourhood kit, and — for every meal — the actual dish on a table beside the couple (cutlet, kalguksu, gukbap, dumplings, BBQ, skewers, chimaek, clams, grilled fish, eomuk, tteokbokki, bindaetteok, yukhoe…). Restaurants and shops carry their real Hangul sign. Backdrops cross-fade between day and night versions.

Every stop gets its own little environment (`STAGE_KIT` in `korea.html`): a themed ground (flagstones, grass, sand, rock, boardwalk, market tiles, café brick, city paving — canvas textures, three variants each) and a ring of set dressing chosen by the place type — stone lanterns, onggi jars and pines at palaces and temples; picnic blankets, flower beds, a kite, butterflies by day and fireflies after dark in parks; umbrellas, buoys, a sandcastle and gulls on beaches; railings, a life ring, bunting and bobbing boats on waterfronts; food carts with steam and string lights at markets; café tables with people and a cat at restaurants. Only the current stop's stage (plus the one you are walking from) is built and animated.

### Moments

Every special place has a little scene (`MOMENTS` in `korea.html`, keyed by option id, with fall-backs per landmark type): the figurines act it out in 3D (lock on the fence, coin into the stream, lantern release, leaf storm, selfie, a toast…) and a small caption tells something nice about the place itself. It starts about a second after arrival, repeats quietly every half-minute or so while you stand there, and can be triggered by tapping the couple. The places marked `r:1` get a slightly warmer gesture set and a soft sparkle instead of hearts.

### When you're both online

- A dock under the day chips shows where the other one is (**Join** jumps there) and a 💌 tray to send a kiss / wave / hug / lantern / fireworks — the figurines act it out on both phones, with sparkles and sound.
- Standing at the same stop triggers a "You're both here 💞" moment; taps on the scene are mirrored.
- Hearted different options at the same stop? A **가위바위보** (rock-paper-scissors) card appears — winner's pick becomes the plan once the other taps along.
- Pokes sent while the other phone was closed are delivered on the next open ("…while you were away").
- `?trip=some-id` points the app at a separate Firestore doc (handy for testing without touching the real plan).
