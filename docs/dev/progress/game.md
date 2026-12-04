# Progress: game layer (resumable notes; newest at the bottom; times UTC)

## 2026-11-26 18:14 UTC — plan (intent, written before the code)
Owned: js/game/**, tests/unit/game*, tests/e2e/game_*.py, tests/fixtures/game-*.js, this file.
Read: brief docs/dev/briefs/game.md, CONTRACTS §0 §7 §8 §11 §12, PLAN §9, R5 §5–7.

Files (classic scripts on ES.game; pure parts load in Node; each ≤ ~400 lines; order pinned in js/game/load-order.txt):
- `data.js` (pure): the 12 venues (ids as exA uses them), three lines (Many voices: café → restaurant → bar → house
  party → club → concert; Far & echoey: lecture hall → station → park → stadium → cathedral; Phone line), each a
  family of dial settings (pins follow engine path.js STAGES where the venue has a stage), a headline condition
  ("your earshot here" in real units: dB voice-vs-others, metres, line quality), "also here" conditions, unlock
  rules on the previous venue's earshot, map geometry (rays from "you"; rings = steps).
- `core.js` (pure): learner view (live ES.engine.learner or one built from the stored record, whichever has more
  trials), dial estimates in real units, value formatting, the game record (store key `game`) with guards.
- `venues.js` (pure): earshot at a venue = level on the headline dial where the engine's model predicts p = 0.72
  with the venue's pins (learner.predict; bisection / per level); shown only when the dial has data; unlock state
  (once open, never closes), next venue, venue set plans (the engine's flow honours `pin`/`focus`).
- `cast.js` (pure): cast from ES.data.voices[v].cast {name, venue, blurb}; card states unmet → met → known
  (identified ≥ 3 times in Voices); synthetic voices labelled synthetic.
- `milestones.js` (pure): ability milestones (real-unit thresholds per dial; never for time spent), personal bests
  per dial (engine rule: ability up > 0.1 logit; the set entry's `pbs` win when present) and per venue,
  level-up lines in real units.
- `weekly.js` (pure): ISO week key (local calendar) → seed `weekly:<week>:<content version>`; four stops (Crowd,
  Far, Strange voices, Repair) at seeded venues, six trials each on a fixed easy → hard ramp; every trial built by
  the engine's generators from the seed with a fixed ctx (prior learner, fixed breadth and player seed, no
  headphones), so the set is identical for everyone on the same build; scoring, result record, share text with
  https://discord.gg/chmr and the build version; no leaderboards.
- `returns.js` (pure): fresh ears (≥ 2 days away; planner.freshEars) and the overnight check (planner.overnight)
  framed as chances to see retained skill; never a warning about absence; no streaks or lives.
- `record.js`: hooks — trial:done (cast met/identified, buffered), set:done (estimates before/after, level-ups,
  PBs, venue earshots and openings, milestones, fresh/overnight results → one store write; emits `pb` or
  `milestone` once per set so the shell's Chimera invitation shows between sets), session:done (weekly result).
- `share.js` (DOM): result card PNG on a canvas; copy image / download / show-image fallbacks; copy text.
- `style.js` (injected CSS on the shell's tokens), `ui.js` (news block, home card, small SVG charts, venue glyphs).
- Screens (ES.ui.screens): `map`, `venue`, `cast`, `weekly`, `progress`.
Fresh profile: no sample or fake data anywhere ("—", "play a set here to measure it").
Tests: tests/unit/game-*.test.mjs (venues, weekly determinism and independence from the player, share text
always has the link, milestones, cast, record hooks); tests/e2e/game_*.py (screens on fresh and long-term
profiles, phone 360×640 / 390×844 and desktop, light/dark; weekly identical across two browser runs).
Long-term fixture: tests/fixtures/game-longterm.js from simulated learners (engine flow), no real player data.

## 2026-11-26 19:00 UTC — status (resume from here)
Committed 9bc5f91: pure layer + unit tests. Since then (uncommitted until the browser suites pass): style.js, ui.js,
share.js, screens (map, venue, cast, weekly, progress), tests/e2e/game_common.py, game_screens.py, game_weekly.py,
tests/fixtures/game-longterm.js; fallback.js removed (engine now has controller.supports.pin and flow.start {pin, focus}).

Decisions (each cheap to change; reasons):
- Venue pins and unlock marks calibrated with simulated learners (tests/unit/game-calibrate.mjs: tests/sim learners
  through the real planner and flow, Edge mode, 30 learners × 42 days): the path.js STAGES pins for club/concert and
  for every far venue but the first were out of reach for the simulated population after 6 weeks ("below 1 m").
  Result: café, lecture hall, phone open at start; restaurant opens in session 1 for 87 %, park s2, bar and station
  s3, house party and stadium s6, club s10, concert s15, cathedral s10 for 30 % by day 42; a median improver opens
  10 of 12 in six weeks, stalled learners 7. A venue also needs its own earshot to exist (status 'in') before it
  opens, so a newly opened venue never shows "below 1 m".
- Earshot = 72 % point (the engine's target) on the venue's headline dial with the other dials pinned, computed with
  the stored posterior WITHOUT the engine's day-drift (core.est): time away never shrinks a number on a game screen.
- Map: rays from "you" (Many voices up-right, Far & echoey up-left, Phone line down), one ring per step, the reach in
  ink to the furthest open venue; open venues show the earshot, the next one its mark (≤ 0 dB / ≥ 3 m), later ones
  only their names. The same facts as a list (accessibility; the map is not the only channel).
- Milestones: per-dial ladders in real units, reached when the threshold estimate (≥ 6 updates) is at least that
  hard; cast "know N voices"; whole line / all venues open. Shown as reached + the next per dial only (R5 §5.2).
- PBs: the engine's flow decides dial PBs (the shell emits `pb`); the game adds venue bests (≥ 1 dB or one level
  beyond the stored best) to the news and emits `pb` for them only when the engine's did not fire for the set.
- Weekly: ISO week of the local calendar; seed `weekly:<week>:w1`; four stops (Crowd, Far, Strange, Repair), venue
  per stop seeded among the reachable ones, six fixed rungs easy → hard (calibrated from the same simulation);
  generators get a fresh prior learner, breadth 0.5, player seed `weekly:<week>`, no headphones → identical for
  everyone on one build (identity string `v<app> · w1 · <data version>` on the card). First complete run = the
  card; later runs are practice and never change it. No leaderboard.
- Share card: 1200×675 PNG, light lab paper in both themes, ✓/✕ only (spoiler-free), optional nickname the player
  types (profile.nickname), discord.gg/chmr on the image and the Chimera link on every text.
- Shell integration pending (requests.md 18:12 and 18:52): session.start(plan) with plan.pin/focus to flow.start and
  plan.make for the weekly; `results:news` hook; Home appends ES.game.homeCard(). Until then: Play buttons say the
  feature arrives with the next build; ui.js inserts the news block before `.invites` on route 'results' and the
  home card into `.home-cards` (FALLBACK, marked in code).

Browser tests: run WITHOUT an outer `flock` (harness.browser_lock takes /tmp/earshot-browser.lock itself; wrapping
it deadlocks). Logs: tests/out/game-screens.log, screenshots tests/out/game/.

## 2026-11-26 19:21 UTC — state at hand-off (commits 9bc5f91, b3b9706, f1a6f81, 365e9fd)
Done and verified:
- Unit: `node tests/unit/run.mjs game-` → 30/30 (venues, weekly, growth, hooks; engine flow sets answered in Node).
- Browser: `python3 tests/e2e/game_all.py` (one browser slot via harness.browser_lock; no wrapper) → screens on a fresh
  profile (nothing invented anywhere) and the simulated long-term profile at 390×844 light, 360×640 dark, 1366×768
  light (no horizontal scroll, map fits, charts with tooltip and table view); weekly identical in two separate
  browser runs and for a long-term profile (data fixture page), card image 1200×675, copy text carries the Chimera
  link, PNG download, blocked download → image shown to save by hand; a real session through the shell (real
  packs, audio rendered): nothing from the game during a set, news block between sets, cast met, home card; a venue
  set holds the café pins and returns to the venue; a weekly stop plays exactly the seeded trials and records marks.
- Shell picked up 18:12/18:52: session.start(plan) with pin/focus to flow, plan.make for the weekly, done route,
  plan.title in the trial bar, supports {plan, make, pin}.
Open (requests.md):
- 19:16 game → engine: chooseFamily should take the family of `set.focus` (Phone line venue and every Strange
  "Also here" row currently play a family the bandit picks).
- 18:12 (5)(6) game → shell: `results:news` hook and Home appending ES.game.homeCard(); FALLBACK insertion in
  js/game/ui.js works meanwhile (route 'results' → before `.invites`; route 'home' → `.home-cards`).
- index.html: regenerate with `node tools/build-index.mjs` when files change (shell); all game files are listed now.
Notes for whoever resumes:
- Recalibrate venue pins/marks and weekly ramps with `node tests/unit/game-calibrate.mjs` if the engine's priors or
  dials change; `--fixture` rewrites tests/fixtures/game-longterm.js (simulated learner, no real data).
- The cast follows data/voices.js `cast` fields (20 voices in the current packs); nothing to change when it grows.
- Lesson: `git rm` leaves a staged change in the shared index that another builder's commit can sweep up; stage and
  commit in one command.

## 2026-11-26 20:14 UTC — fix round 1 (docs/dev/reviews/FIX-ROUND-1.md; RV-code, RV-claims on e079caf)
- M8 fixed (game part): weekly plan and every set carry `learn:false`; every weekly trial carries setting.noUpdate
  and meta.learn = false (generators drop extra setting fields, so it is set on the returned spec), so no threshold
  moves on a first run or a replay. Tests: tests/unit/game-weekly.test.mjs "M8 …" (fails on the old weekly.js);
  browser: tests/e2e/game_session.py checks the dial records are unchanged across a real weekly stop. recent/edge/n
  still change until the shell honours `learn:false` (its part of M8; the suite warns until then).
- C19 fixed: overnight lines say "Your last day's hardest (…), retested with other voices where possible", nothing
  about "yesterday" or "voices new to you"; the Home card's added sentence follows R2 (accent learning carried over
  to a new talker only after a night's sleep). The planner's own sentence is the engine's (C19 planner.js part).
- C25 fixed: fresh-ears texts name the source as online training games ("…skill mostly survived breaks and came back
  within a game or two"), not a rule about listening.
- C31 fixed: map intro says "a level in decibels, metres or line quality, never a guess".
- C10 (game part, js/game/returns.js:49-52) fixed: the fresh-ears line no longer prints the engine's index number
  (its sign and units read the wrong way for dB dials); it says held / rose / a little rust.
- C12 (game part, js/game/data.js:28, js/game/weekly.js:21) fixed: venues.condAvailable() hides the Café "Accents" row
  (and ES.game.venues.forExercise('strange') leaves the café out) and the weekly never draws the accent stop when the
  build has no accented voices (engine adapt.isNative). Test: game-weekly "C12 …".
- M4 (game part, the Home card via returns.upcoming) fixed: the overnight card shows only before the day's first
  session. Test: game-growth "returns: the overnight card shows only before the day's first session (M4)".
- FALLBACK removed: the shell's `results:news` hook and Home's ES.game.homeCard() call (64e57ff) host the news block
  and the home card; js/game/ui.js keeps only the hook listener.
- Every new or changed test was run against the pre-fix files (they fail) and the fixed ones (they pass).
- Browser runs now go through `tools/with-browser.sh python3 tests/e2e/game_all.py --held` (one slot).

## 2026-11-27 00:25 UTC — fix round 2 (docs/dev/reviews/FIX-ROUND-2.md; RV-play-a11y, FRESH-B)
- P2 + FRESH-B C3 fixed: what the game claims is the careful side of the estimate. core.claim = the easier of
  m − Z·SD (in the dial's harder direction) and the hardest level of that dial the player was tested at (trials ring
  buffer, focus dial); null before any logged trial of that dial. Milestones need that claim to pass the level (n ≥ 6).
  Venue earshots use the same Z on the solved level, every pinned dial's uncertainty combined in quadrature (each
  dial moved one SD toward easy alone, the delta method; stacking all dials at once was far too strict), and stop at
  the hardest level heard ("That is the hardest you have heard so far"). Z = 1.28, the one-sided 90 % bound: the
  suggested 1 SD left Far at 12.6–14.4 % overclaimed. Results show at most two milestones, then "And N more
  milestones in Progress."; level-up lines appear only for levels the player was tested at, no first-estimate lines.
- Calibration (tests/unit/game-calibrate.mjs, 60 simulated learners × 42 days, Edge, the engine's planner and flow):
  milestones above the learner's true threshold at award: Crowd 3.9 %, Far 9.4 %, Strange 2.5 %, Repair 4.6 %, Echo
  4.0 %, Seek 7.0 %, Voices 6.4 % (all ≤ 10 %); learners with one after their first session with an exercise ≤ 3 %;
  median milestones in a first Crowd session 3 (two show).
- Venues recalibrated on the careful scale (the old marks gave a median improver no opening for two weeks; the
  lecture hall, a start venue, was within reach for 28 % of improvers on day 1): pins lecture hall 0.6 s / 21 dB
  (was 0.8 s / 15 dB), station 1.0 s / 15 dB (was 12 dB), cathedral 1.7 s / 21 dB (was 2.2 s / 18 dB); marks café
  +4 dB → restaurant, restaurant +3 dB → bar, bar +3 dB → house party, house party +3 dB → club, club +1 dB → concert,
  lecture hall 2 m → park, park 3 m → station, station 3 m → stadium, stadium 3 m → cathedral. Crowd pins keep their
  dominance order (each venue at least as hard as the one before on every dial). New distribution: opened by day 41
  for restaurant 90 %, park 80 %, bar 73 %, station 57 %, house party 57 %, club 38 %, stadium 35 %, concert 25 %,
  cathedral 23 %; median day (improvers) restaurant 2, park 5, station 10, bar 14, house party 18, cathedral 23,
  club 28, concert 34; improvers: median 8 of 12 open at day 41, median 3 openings after day 2 (95 % have at least
  one); early improvers 10, stalled 5.
- P3: levelText uses ES.ui.fmt.level as soon as the shell adds it (requests.md, value text only); level-ups read the
  same stored mean as the facts line; milestones and venues read the careful side, so a milestone can sit below the
  facts number but never above it.
- P10: weekly "Everyone plays this same night until Monday." with a small "Night code …"; the home teaser says
  "(not within reach yet)"; out-of-reach earshots read "not yet"; stop cards and rows use plain levels
  (venues.plainLevel: "the others 3 dB louder", "a robot voice with 6 bands").
- P12: cast news keeps a blurb's own capitals ("rings the bells on Sundays"). P15: Cast shows met voices as cards and
  the rest as one line. P18: an overnight check under ten trials is said in words, no percentage.
- A3: venue Play and "Also here" Play, .g-link (All the cast, Add a voice from your life, chart tables), the weekly
  nickname field ≥ 44 px; map nodes have 116 × 48 hit areas (≥ 44 px at 360–390 px; the full-width line rows are the
  equivalent targets).
- FRESH-B C1: Seek at the lecture hall (open from the start); the map lists where each exercise lives.
- FRESH-B D1/D3: results news carries no links while a session runs ("Find it on the map after this session.");
  venue and weekly pages show "A session is running" with "Back to the session" (ES.ui.session.resume()) and a
  disabled Play. Game screens push only on a tap; the router's de-duplication is the shell's (requests.md).
- Found on the way: the engine's new accent level names made "You catch a a harder accented voice" → core.phrase
  builds the noun phrase (test: no "a a"/"a the" in any milestone or plain level); trial rows are keyed by
  (time, exercise) in the store, so the tests now log with a monotonic clock.
- Tests: tests/unit/game-claims.test.mjs (new: claims, capped earshots, Seek at a start venue, P12, plain levels),
  venue texts updated; browser checks for A3, P15, C1, P2 news, P10, the D3 notice and resume. The long-term
  fixture carries the player's trial rows now (tests/fixtures/game-longterm.js, regenerated; 239 KB).
- For the guide (lead): "the −3 dB under House party" is now "+3 dB"; the "> +12 dB" legend is now "not yet";
  milestones need the 90 % careful side of the estimate and a level the player has heard; the marks above.
- Runs: node tests/unit/run.mjs game- (39 passed; full suite 220/221, the one failure is
  engine-controller's 5 ms timing test under load); tools/with-browser.sh python3 tests/e2e/run_all.py --only=game
  (107/107); node tools/build-index.mjs --check (up to date).

## 2026-11-27 02:15 UTC — FINAL-CHECK FC-04 (overnight check wording)
- The overnight re-test is the set's first three trials, so the old "3 trials: too few to judge" showed every time.
  Now a plain count with no verdict and no percentage: "Overnight check: 2 of 3 right at the hardest level of your
  last training day (voice similarity). It counts toward your trend." (record.settle passes the set's answered
  results; without them it says "3 trials at the hardest level … They count toward your trend."). Fresh ears keeps
  its own text (held / rose / a little rust, from the engine's estimates over the whole set; no percentage).
- Tests: game-growth "returns …" and "settle: an overnight set reports its re-test trials as a plain count (FC-04)";
  unit game- 40/40; tools/with-browser.sh python3 tests/e2e/run_all.py --only=game 107/107.

## 2026-12-03 14:59 UTC — 1.0.1 M0 (builder m0-app; contract M0.1, M0.3)
- Milestones (js/game/milestones.js): "You know N voices" only for counts this build can reach (castCounts(): the
  engine's items.voices.maxMet(), 6 → only "You know 5 voices"); dial milestones beyond a dial's reach in this build
  are not offered (engine limits.hardAny: no "A voice from one word" without single-word clips). Crowd keeps its
  milestones below 0 dB (two or more other voices still go there).
- Venues (js/game/venues.js, core.js): game core predict() applies the engine's delivery limits; a venue's scale
  ends where its sets stop, so the café and the restaurant (one other voice) top out at "0 dB (top)" and meaning()
  says "Even the hardest level here (0 dB) goes right more than 7 times in 10." Opening thresholds (+4, +3 dB) are
  unchanged.
- Weekly (js/game/weekly.js): the café and restaurant Crowd stops ramp +12, 9, 6, 4, 2, 0 and +9, 7, 5, 3, 1.5, 0 dB
  (1.0 went to −9 and −8 dB, which one other voice no longer plays). VERSION stays 'w1' so routes and seeds keep
  their week; a card finished on 1.0.0 in the week of the update reads its furthest rung from the new ramp.
- js/game/data.js: the party's Voices row is "Five voices to tell apart" (no short clips without word clips).
- Tests: tests/unit/game-m0.test.mjs (3: cast counts on fixture and real data, the one-word milestone, weekly
  one-voice rungs played as named); game-venues "earshot … moves with ability" now trains above 0 dB, plus "1.0.1:
  with one other voice the earshot stops at 0 dB"; game-claims' uncertainty check uses an edge above 0 dB.
  tests/e2e/game_screens.py accepts the café's "0 dB (top)". Runs: unit game 44/44 (in 241/241);
  `tools/with-browser.sh python3 tests/e2e/run_all.py --only=game` 110/110.

## 2026-12-03 15:49 UTC — 1.0.1 release fix (venue earshots at the one-voice floor)
- venues.condEarshot skipped the careful 90 % shift whenever the floored model was already past 0 dB (solveU gave
  +Infinity), so a player whose careful earshot was still above the floor read "0 dB (top)" (the release check's
  restaurant: 1.0 showed +4 dB). Now the earshot is solved on the dial's own axis (core.predict opts.keep; the
  pins stay delivered), moved to its careful side, then capped at the venue's top: only a careful earshot at or past
  0 dB reads "0 dB (top)". Test: game-venues "a player short of the floor sees their careful earshot …" (fails on
  the previous code: 0 of 10 cases shown short of the top). Calibration (40 learners × 42 days, fixture): bar opens at
  median day 10 (before the fix day 5, 1.0 day 15), restaurant day 2 as in 1.0. Runs: unit 242/242; --only=game 110/110.

## 2026-12-03 17:50 UTC — m12-ui: the game for 1.1 A1 and ruling R4 (builder m12-ui, brief docs/dev/briefs/m12-ui.md)
- Crowd never plays below 0 dB (R4), so every Crowd venue tops out at "0 dB (top)" and its card says what that means
  ("0 dB: the two voices equally loud" at the café and restaurant, "the voices about level" with two or three others).
- Level words for Crowd come from the engine's phrase with the setting's dials (venues.plainLevel(ex, dial, x,
  dials); a venue's pins, a weekly stop's venue pins): "the two voices 6 dB apart, either one louder" with one other
  voice (A1: the louder voice is drawn per trial), "the voice you follow about 3 dB louder than the others" with more.
  meaning() no longer has its own Crowd sentences (which said "N dB louder than each other voice").
- Milestones: below 0 dB they are no longer offered (reachOf = limits.hardAny = 0); the Crowd line reads "You follow
  a voice about 7 times in 10 with <phrase at the dial's easy start: one other voice>".
- Weekly: the bar's ramp ends at 0 dB ([10, 7, 5, 3, 1.5, 0]); VERSION 'w2', so every week's route is new (the seed
  carries it). tests/unit/game-calibrate.mjs could be re-run for the ramps once the engine settles.
- Cast news: "You can now pick out N cast voices by ear." (exB 2026-11-27 00:14; known = picked out by ear often
  enough, cast.js KNOWN_AT).
- Tests: game-venues (every Crowd venue at 0 dB, plain levels; the careful-earshot case sweeps estimates, since the
  1.1 model with the B9 floor reads the same estimate harder than 1.0), game-claims (levels heard at 0 dB; +9 dB
  estimate), game-m0 (no milestone below 0 dB; weekly rungs ≥ 0 dB, played as named), game-growth (sets name tmr as
  their focus: a fresh player's first 1.1 Crowd set may hold another dial for the whole set, and only the focus dial
  learns; finding sent to m1-engine). tests/e2e/game_screens.py's sample news uses 1.1 wording. Runs: unit game
  45/45; `--only=game` game_all 110/110 (shared tree after the M3 merge).

## 2026-12-03 18:18 UTC — M5 game 1.1 (builder m5-game; brief docs/dev/briefs/m5-game.md) — intent, written before the code
Plan items C1–C8, B8 (CONTRACTS-v1.1 §9). New pure files (Node-testable), each named with its plan item in comments:
- `migrate.js`: game record v2 (`v:2`), v1 → v2 without loss (venues, cast, badges, pbs, weekly, last kept), field
  merge rules, installed into ES.core.storeSchema at load (the store migrates at init, after every script loads).
- `marks.js` (C1–C3): families = exercises; the first scored set of an exercise starts its measuring week (7 days,
  "measuring your start"); after it, each dial's start = its estimate then (n ≥ 12). A mark = k steps (3 dB, or one
  level) of careful gain over the start (gain − 1.28·√(s² + s0²), capped at the hardest level heard); passed at a set's
  end with new trials of that dial; confirmed when passed on two different days; never lost. Earshot level = confirmed
  marks (dial, yardstick, encore). Band ± = Glicko-style: √(1 + Σ_f share_f·weeks away_f), capped at the level; never
  lowers the number. Personal bests on the careful value only (beats the best careful value so far), none in the
  measuring week; the game sets entry.pb/pbs in its set:done handler (the shell reads them after the hook).
- `yardstick.js` (C2): fixed tiers per keyword exercise, fresh items, learn:false, setting.yardstick; due ~14 days after
  the measuring week; results per tier feed yardstick marks (careful accuracy gain ≥ k·10 points, two yardsticks).
  Home card offers a due yardstick (plan.make); planner support requested from the engine.
- `daily.js` (C8 + C6): daily minute seeded by the UTC date, identical for everyone, learn:false; share code; ghost =
  own best run of the same exercise one rung further, or a friend's pasted code; race shown after the set only; crew
  card adds friends' codes, no ranking.
- `season.js` (C4, B8): six-week chapters, goal picked from three, season card (nickname only), nothing resets; at a
  season's end the lighter rhythm (two sittings a week) and a Lab re-check 4–6 weeks after the last sitting.
- `rhythm.js` (C5): weekly plan (sittings per week), cumulative counts only, welcome-back gift after a week below the
  plan (meet the next cast voice: its intro clip, real content).
- `recap.js` (C7): weekly variety recap from the trials (voices, rooms, noise types, conditions), surprise firsts
  (first right answer at a new hardest level, after the measuring week, ≤ 1 a session), encore marks (venue mastered at
  its top on two days → an encore variant with its own mastery mark).
Screens/cards: Progress gains the level, meters and yardsticks; new screens `daily` and `season`; the home card(s)
(level, plan, daily, gift, yardstick, season); news after a set (marks, careful PBs, firsts, "how sure were you?"
once a session). Calibration sims in tests/unit/game-calib*.mjs (non-learner PBs ≤ 10 % of sessions; level
overclaims ≤ 5 % of players).

## 2026-12-03 19:52 UTC — M5 game 1.1 built (builder m5-game; commits 14a9c98, a4dd2db, 705a393, 5297623 + this note)
What changed (plan items; files in js/game unless named):
- Record v2 (migrate.js): `v:2`, every 1.0 field kept; `start` per exercise from the 1.0 log (a 1.0 player's measuring
  week is over; their dial starts are taken at their first 1.1 sets); merge rules for two tabs (earliest starts, joined
  pass days, the first daily run, the later season, the newer plan). Installed into ES.core.storeSchema at load (app.js
  calls store.init() after every script); export/import round-trip tested.
- C1/C2/C3 (marks.js, record.js, milestones.js): the Earshot level = confirmed marks of five kinds: rungs of the dial
  ladders in real units (milestones.js LADDERS, lower rungs added so every ear can earn some), steps beyond each dial's
  start (1.5 dB or half a level of careful gain, z = 1.28 on √(s² + s0²)), yardstick gains (10 points), venue masteries
  and encores, Seek's Trace ceilings and yardstick boards. A mark needs passes on two different days within 21 days, the
  second with new trials of that dial; nothing is confirmed in an exercise's measuring week (7 days from its first
  scored set); the first set after it confirms what week one showed ("Your start is measured"). Marks are never lost.
  The ± band: √(1 + Σ share × weeks away beyond a grace week), at most the level. Dial starts need ≥ 50 updates (with 12
  the estimate was still converging and read as false gains). Personal bests: careful value only, the set's main dial,
  ≥ 2 dB or a whole level beyond the best careful value so far, only after the dial's start; the game writes entry.pb/pbs
  in set:done (the shell logs and shows them, the plateau check reads them). Venue bests: 3 dB or a level, said only
  beside a best of the set or after a set at that venue (alone they added 5–7 % of a non-learner's sessions).
  Meters (Progress): per exercise, its start (careful) beside today's careful level, a bar to the nearer of the next
  rung and the next step; "measuring your start until …" in week one. "How sure did your answers feel?" after a set in
  about one session in three, set beside the score (sure in marks.js, the tap in ui.js).
- Calibration (tests/unit/game-simlib.mjs; full runs 100 learners × 84 days, seeds full and full2): the level overclaims
  (confirmed marks above the level the learner's true abilities earn under the same rules) for 0 % of players; strict
  per-mark shortfalls 3.4–3.6 % of marks, mostly marginal (a rung just above the true threshold, still about 7 in 10);
  sessions with a best: stalled 6.5–6.6 % (40 stalled × 42 days: 5.0 %), improvers 15 %, early 19–21 %, weak 4–5 %.
  Level medians: improvers day 14 11, day 28 23, day 42 30, day 84 41; stalled 12, 22, 28, 33; weak 4, 7, 9, 9. Honest
  reading: early levels mostly show what a player can already hear (rungs); growth shows as further rungs and in the
  meters; steps beyond the start are rare in 12 weeks (median 0–1), because the engine's estimates move about as much
  as six weeks of true gain. tests/unit/game-calib.test.mjs checks both contract numbers on smaller runs (≈ 70 s).
- C2 yardsticks (yardstick.js): three fixed tiers per keyword exercise (Crowd ≥ 0 dB, Strange on the phone line), the
  hardest tier where the model expects ≥ 55 % right, two runs ≥ 85 % move one tier up; ~2 minutes, setting.yardstick
  (no live movement), learn:false; due once the measuring week is over and then 13–14 days after the last run, for
  exercises trained in the last two weeks; a Home card starts it (planner support requested from the engine/fix-1).
- C4/B8 (season.js, screen-season.js): 42-day chapters from the first scored set; goals from three (grow the family you
  train most, open the next venue or bring up the family with fewest marks, a mark in four exercises); the card
  (nickname only, Chimera link, image); the Chimera invitation on Home at a season's end; keep it: "Our bet: two
  sittings a week" (P.keepPerWeek) and the Lab re-check 28–42 days after the last sitting, closed by a `lab:run`.
- C5 (rhythm.js, ui-home.js): the weekly plan (1–7, a sheet), "Your plan: x of n sittings this week", weeks with the
  plan met in all; the welcome-back gift after a week below the plan (no plan: a week with no sitting): meet the next
  cast voice (its intro clip, through ES.core.loader first: D1), counted as met for the engine (learner.noteMet).
- C6/C8 (daily.js, screen-daily.js): the daily minute seeded by the UTC date (one exercise and venue, 7–8 rungs,
  learn:false), first run = the day's card, codes ESD-/ESW-, the ghost (own best run of the exercise, first miss turned
  into a hit; or a friend's pasted code as it is), shown after the run only; the crew card (no ranking).
- C7 (recap.js): the week's variety from trial:done (voices, rooms, kinds of noise, named conditions; on Home as "Last
  week you heard …"); surprise firsts (≤ 1 a session, after the measuring week, a mark step beyond the start); venue
  masteries (careful earshot at its top on two days) open encores (closer voices, harsher rooms) with their own marks.
- Weekly w3: Crowd rungs add closer and more voices past 0 dB (a level-only ramp stayed at 80–84 % right for simulated
  players); tests/unit/game-ramps.mjs reads every rung's chance from simulated learners (bar 71 → 41 % in week one).
- Lead items 19:2x: Seek's meter and marks come from ES.ex.seek.meter() (Trace); cast audio loads its pack first.
Tests: unit game- 72/72 (all owners 404/404 at 19:45); browser `--only=game` 201/201 at 19:46 (game_v11.py: Home cards,
plan sheet, Progress meters on a migrated 1.0 profile, daily card, code, ghost and crew, season goal and card, news
block and the tap, no scroll at 360 px, no counter in a row; real sessions of a daily minute and a yardstick).
Open: requests.md 19:19 and 19:35 (fix-1: planner yardsticks, index.html, Home rows, the week card reading the plan,
homeCards; Lab FYI). Contract note: §9 says yardsticks keep "the always-on floor only", §6 says no floor on yardstick
sets; the engine follows §6 (no live movement at all), which keeps the settings fixed.
For the guide: the level counts marks confirmed on two days (five kinds above), never lost; the ± widens after time away
(√(1 + weeks)); week one measures the start; bests need 2 dB or a level on the careful side; yardsticks every ~2 weeks
at a fixed setting; seasons of six weeks; daily minute changes at midnight UTC; the gift after a missed week; "our bet:
two sittings a week" after a season and a Lab re-check after 4–6 weeks (Whitton 2017: transfer gone at ~2 months).

## 2026-12-03 23:59 UTC — fix-2 (brief docs/dev/briefs/fix-2.md; lead's list B)
- Task 1 (7a17b81): Conversation in the progress and map lists, venue rows (café, bar, house party; only where the
  build has exchanges), milestones (ladders, SAY, NAME) and yardstick tiers (random exchanges).
- B (2b3cc85): stress steps (d.stressFrom, meta.stress: Crowd's pace ±50 % and beyond, the uneven talker's matching
  steps) count toward no mark, best or next mark: marks.js countTop stops the careful gain below them; meters never
  aim inside them. Unit game-v11 +1 (a ±65 % pace estimate confirms marks up to ±35 % only).

## 2026-12-04 01:08 UTC — fix3-game (brief docs/dev/briefs/fix3-game.md) — intent, written before the code
Tasks: (1) R16 the level counts growth (start rungs = "where you started", later rungs need a fixed-window careful value
one step past the frozen start on two training days; simlib truth per mark; new-seed 12+12 × 56-day check; save
migration); (2) R14 c memoryPossible trials skipped by marks/level/bests/yardsticks; (3) C11-01 mark step words
(half a level …) + game-v11 test + marks.js header; (4) C11-02 season texts (both placebo-controlled game studies);
(5) C11-09 daily Chimera line in the fixed form; (6) C11-11 season goal = exercise trained most in the last 14 days;
(7) FRESH-B M6 week/rhythm counts only sittings with a complete set. Lead 01:05: RV11-code H1 — daily, yardstick (and
weekly) plans get packs like the planner (plan.phase/packs, set.packs 'all') plus set.clipPacks = exact packs of the
fixed trials' clips; the gate (fix3-core) is asked to read clipPacks.
Resume: check `git log -- js/game` for the fix3 commits; numbers go in the final note of this section.
- (later) H1 committed ed74aac (01:11 UTC) and 6d942b0 (01:18 UTC) (core.withPacks; set.packs 'all', set.clipPacks; unit game-fix3). R16 "before" on the
  unchanged code (new seeds fix3-before:stalled / :improver, 12 + 12 × 56 days, /tmp script, level carried to the
  checkpoint days): median level days 7/14/28/42/56 stalled 0/14/21/26/29, improvers 0/11/20/27/32; players holding a
  mark above their true ability (per mark, old truth) stalled 9/12, improvers 8/12; marks 99 % rungs.
- Lead 01:20 (RV11-a11y lows: cast Hear buttons ≥ 44 px, plan picker radios → buttons with aria-pressed, season goal
  as text) and 01:31 (use ES.engine.packs.packsOf; wrap fixed-set generation in the items data scope fromPacks, name
  to follow) queued.
- (later) R16 in progress (uncommitted: marks.js, recap.js, record.js, ui.js, season.js, rhythm.js, migrate.js v3,
  screen-season/ui-home/screen-daily/screen-weekly texts, game-simlib.mjs). Findings so far (seed fix3-a, 12 + 12 ×
  56 days): engine posteriors are too wide to certify one step per dial (s ≈ 0.8–1.5 levels, Crowd tmr ≈ 3.4 dB);
  simulated improvers' true gain since the start ≈ 1 step by day 56; non-learner posterior means drift harder
  (Δm up to 2 steps on swell, pace, tmr, repair gap). Variants: careful gain (z 1.28) on rungs and steps → everyone 0;
  literal (careful value vs careful start) → 6 vs 9.5, every player holds an unsupported mark; step marks below
  z 1.28 make improvers' marks unsupported (zs 0.75: 12.5 % of players). Candidate: rung/mastery gate zg 0.25 (gain
  Δm − 0.25·√(s_w² + s0²) ≥ 1 step, capped at the hardest level heard − start mean), step marks zs 1.28 → medians
  0 vs 1 at day 56, unsupported counted marks 0 %; start marks (shown, not counted) unsupported for 50 % of players
  (15 of ~600, engine bias; startMinN 50 only brings it to 33 %). Seeds fix3-b/c/d running (/tmp/fix3g_r16_seeds.log).
- (later) lead 01:50 adds RV11-play P3, P4, P7, P8, P17, P18, P19, P20 (text) — queued after R16. R16 numbers so
  far with zg 0.25 / zs 1.28: seeds fix3-a/b/c/d, calib-r16 pass (non-learners 0, improvers 1–2 at day 56;
  unsupported counted marks 0–4.2 %), seed fix3-before fails (0.5 vs 1, 12.5 %): per-dial estimates drift (far.dist
  estimate 4 levels above a stalled player's truth). Looking for a sturdier growth test.
- (later; checked with date -u at 02:37 UTC) R16 rule settled (P in marks.js: winN 50, zg 0.25, corr 0.5, zs 1.28): a later rung (and a venue mastery,
  a Trace ceiling) counts when the window's careful value is past it, the dial's gain Δm − 0.25·√(s_w² + s0²) is at
  least one step and the exercise's mean Δm over its dials with a start is at least half a step; steps beyond the
  start keep z 1.28. Also done (uncommitted): R14 c skips, step words, season texts, Chimera lines (daily, weekly),
  season goal (most trials in 14 days, distinct options, built when looked at), sittings (complete training sets
  only), RV11-play P3 (start said once; venue marks one a day per line unless played there), P4, P7 (room gifts),
  P8, P17 (bar holds its best), P19, P20 text; record v3 (migration clears unconfirmed passes); a11y L6/L7/L9 and H1
  committed earlier. Unit game- all pass; game-calib passes (seed calib-r16). Next: full unit run, browser suite,
  commit, DECISIONS, requests (shell sittings rule, guide wording).

## 2026-12-04 02:49 UTC — fix3-game done (commits ed74aac, 6d942b0, 49b5870, e134083)
- R16 (marks.js P: winN 50, zg 0.25, corr 0.5, zs 1.28; tests/unit/game-simlib.mjs `--r16`). Median level days
  7/14/28/42/56, 12 non-learners + 12 improvers × 56 days:
  before (unchanged code, seed fix3-before): non-learners 0/14/21/26/29, improvers 0/11/20/27/32;
  after (same seed): non-learners 0/0/0/0/0, improvers 0/0/0/0.5/1 (any counted mark by day 56: 25 % vs 75 %; mean
  level 0.33 vs 1.08); players holding a counted mark their ability does not support: 8.3 % (2 of 24).
  Other seeds after: calib-r16 0 vs 1, 0 % (the unit check); fix3-e 0 vs 1, 4.2 %; fix3-a 1 vs 1 (fails the ratio),
  4.2 %; 36 + 36 (fix3-big, earlier engine state) 42 % vs 53 % with a mark, mean 0.67 vs 1.06, 1.4 %. Start marks
  (shown, not counted) are unsupported for 21–42 % of players (about 2 % of start marks; engine bias).
- Honest reading: the level now counts growth (26–29 vs 32–35 before), but simulated improvers gain about one step per
  dial after week one while the engine's posterior SD is 2–3 steps and non-learners' means drift harder after their
  start, so discrimination is about 2 : 1 in means and the 10 % median check passes through the medians' discreteness,
  not on every seed. Stricter gates (z 1.64 on the claim, zg 0.5, three passes, a later start) lower both groups alike;
  looser ones let non-learners through. The engine side is in requests.md (fix3-engine). The sims move while the
  engine changes in the working tree: the same seed gave 36 %/58 % and later 42 %/53 %.
- Tests: unit game- 85/85 (game-fix3 new: 9); full unit 480/481 (engine-core-plan planner B1 fails: fix3-engine's
  planner work in progress); browser `tools/with-browser.sh python3 tests/e2e/run_all.py --only=game` 208/208.
- Open: requests.md 02:38 (fix3-ui: the shell's session count and recOf's memoryPossible; lead: guide wording;
  fix3-engine: estimate drift); fix3-core reads set.plan.clipPacks in the gate (01:09); P3's optional cap on new marks
  per set not added (with R16 a set confirms few marks).

## 2026-12-04 03:45 UTC — fix3-game, R16 amended (lead 03:13): the level counts pooled growth per exercise
- Built: js/game/growth.js (new; load-order and index.html line): compact rows of scored training trials per exercise
  (memory-possible, catch, set-aside, warm-up and fixed sets left out; last 150 kept), the start frozen at the end of
  the measuring week (each dial's own start where it has one, plus one calibration c0 fitted on the week), δ and SE over
  the last 120 trials after the freeze (Newton on the likelihood under learner.predict of a frozen learner copy;
  weights k^0.7), half steps confirmed on two training days, level = Σ highest k + legacy (record v4). Rungs, masteries,
  Trace ceilings and yardsticks are achievements (shown, not counted); per-dial step marks retired. Texts: Progress level
  card, meters ("growth so far +x steps, careful +y"), Growth confirmed / Achievements / Where you started lists, Home
  line, results news ("Growth confirmed: …", "Achievement: …"), season goals in half steps. Harness: respond() →
  response passed to flow.answer (game-simlib, game-calibrate); half steps checked against the true growth of the
  window's focus dials since the freeze.
- Unit: the estimator recovers a known 3-step shift within 3 SE and reads none where there is none (synthetic outcomes
  from the engine's own model); game- 84/85 — game-calib's amended check fails (below). Browser --only=game 208/208.
- Sims, 12 non-learners + 12 improvers × 56 days, median level days 7/14/28/42/56:
  fix3-g1 non-learners 0/0/0/0.5/3, improvers 0/0/0/2.5/4 (unsupported half steps: 58 % of players);
  fix3-g2 0/0/0/0/1 vs 0/0/0/2/5.5 (67 %); fix3-g3 0/0/0/1.5/3 vs 0/0/0/0/5.5 (58 %); fix3-g4 0/0/2/4.5/6.5 vs
  0/0/0/2/3.5 (63 %); calib-r16 improvers 0/0/0/2/6. Targets (improvers ≥ 2 at day 28, ≥ 4 at 56; non-learners ≤ 10 %;
  ≤ 5 % unsupported) are not met on any seed.
- Why (diagnosed, /tmp scripts not kept): a step moves accuracy by about 4 points, so SE ≈ 1.0–1.3 steps over 120
  trials (2–3 over 40–80); the frozen means of non-learners are off their true thresholds by ±2–7 steps per dial
  (engine estimates after one week), and one calibration shift cannot absorb dial-specific errors, so as the trial mix
  changes (later stages, live dials, typed rounds) δ swings from −12 to +8 steps (c0 from −7 to +12). Tried: longer
  windows (200, 300: little change), a calibration per focus dial (worse), priors frozen for unmeasured dials (better
  separation, 3.5 vs 11.5, but 92 % unsupported). Improvers' true growth by day 56 is about one step per dial.
- Open for the lead: a growth measure that does not rest on per-dial starts (fixed-setting yardsticks repeated, or
  accuracy compared on matched settings), or targets the sims can reach; guide wording in requests.md (not final).

## 2026-12-04 04:58 UTC — fix3-game, R16 second amendment (lead 03:47): a descriptive level from a recent window
- Built (bdd2085): js/game/window.js replaces growth.js. Each exercise keeps its last 150 scored training trials in
  compact form (memory-possible, catch, set-aside, listen-only, warm-up and fixed sets left out). After every learning
  set the dials of each context are estimated jointly from that window under the engine's own psychometric (a learner
  copy with no spread or drift), each with the dial's prior; SD from the inverse information, so a dial that trades
  off against another (Far's distance and echo) carries that uncertainty. Dials with ≥ 5 focus trials are free,
  dials with ≥ 15 are reported. record.js reads rungs, venue masteries and encores through these estimates
  (core.useWindow); Seek's Trace ceilings come from its last 12 boards (≥ 2 finished, ≥ 60 % of those played there).
- Level = rungs confirmed: careful value (window m − 2·SD, the one-sided 98 % bound, capped at the hardest level heard)
  past the rung on two training days, the second on at least as many new trials of the dial as the window held at the
  first (marks.P.renew), within 21 days; never taken away, no start subtracted. "measuring" until a first exercise's
  week is over; the first week's rungs are said once ("you handled N rungs"). Texts say "You handled ..."; Progress
  says the level describes what you handle, not how far you have come (the Lab measures change). Season goals: train
  on 12 days, train 4 exercises, find 3 firsts (r.flog). Yardsticks: facts side by side, no marks. Record v5.
- Calibration (tests/unit/game-simlib.mjs --r16; 12 non-learners + 12 improvers × 56 days; the sim also opens venues
  and checks masteries against the venue earshot solved with the true thresholds). Final settings, per seed:
  g1: unsupported rungs 0.0 % of players at day 28 and 0.0 % at 56; level change 28→56 non-learners 3.5 vs improvers 4
  (87.5 %); improvers 14→56 +9.5. g2: 4.2 % / 4.2 %; 1.5 vs 5.5 (27.3 %); +8.5. g3: 0.0 % / 4.2 %; 4 vs 5 (80 %); +7.
  g4: 0.0 % / 0.0 %; 3 vs 4 (75 %); +9.5. calib-r16: 0.0 % / 0.0 %; 3 vs 6 (50 %); +11.
  Median levels at day 56: non-learners 9–10.5, improvers 10.5–13.5.
- What the settings bought (same seeds): one dial at a time, Z 1.28, no renewal: unsupported 8.3–16.7 % of players at
  day 28 and 12.5–25 % at 56 (adding the dial prior, which an all-right window needs for a finite SD: 12.5–29.2 % and
  33.3–41.7 %); Z 2 with renewal: 0–8.3 %; the joint estimate added: 0–4.2 %. Joint with Z 1.645: up to 12.5 %. Joint with
  Z 2.33: 0 % everywhere, improvers +6.5 to +9. A pass rule that clears a first pass when a renewed window fails changed
  nothing (removed). The persistent misses were dials the engine itself misreads for a player (far.dist 2.15 true
  against 6.08 posterior; far.rt60; voices.snr), confirmed by day 14.
- Not met: the non-learner change check (≤ 10 %). Rungs confirmed after day 28 are mostly exploration, not noise:
  non-learners new exercise / new dial / climb 27/17/4 (g1), 19/9/2 (g2), 21/22/2 (g3), 17/16/5 (g4), 24/13/3
  (calib); improvers 17/25/7, 31/24/9, 32/24/6, 18/26/12, 33/25/11. Exercises and Strange's conditions are first
  measured after day 28 (the planner introduces them over weeks), and a descriptive count grows with them; on climbs
  alone non-learners are at 22–57 % of improvers, because improvers' true gain after day 28 is small (tau 600–2000
  trials) against rung spacing and a 98 % bound. Options for the lead: amend the check to climbs on dials measured by
  day 28, or accept that the level also grows with what a player has tried.
- Unit: game-* all pass except game-calib's R16 check (the change ratio); browser --only=game 213/213.

## 2026-12-04 09:40 UTC — fix4-ui (brief docs/dev/briefs/fix4-ui.md; RV11b-claims C4, C7–C11, C14)
- C4 rhythm.nextRoom: one gift per room (the 20 responses are 6 rooms), short names, rooms the variety record has not
  seen in Far first; the card never says "new" and says "that you have heard in Far" when the record has it.
- C7 Progress: "(Trace ceilings: from your last 12 boards)". C8: "A rung, once counted, stays counted." (Progress,
  Home); marks.oldMarks(r) counts confirmed marks of earlier rules (test builds of 1.1 only) and Progress says they
  count toward nothing, so a test player's level may read lower. C9 record.inviteText: "(and N more)" inside one
  sentence. C10 season share text: singulars, "Rungs by exercise". C11 yardstick.due gives lastTier; the Home card
  names a step up after two runs at 85 % or more. C14 "today's reading is lower".
- Tests: tests/unit/game-fix4 (5).
