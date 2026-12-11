# Progress — game12 (Earshot 1.2, M5 game; brief docs/dev/briefs/v1.2/game12.md; times UTC)

## 2026-12-10 23:20 UTC — intent, written before the code
Read: brief, CONTRACTS-v1.2, PLAN-v1.2 (C4, C5, E1, E2), R19 §7–§8, R20 §5, R8 §8–§9, backlog B-15 and B-19, the
engine's wild.js, composure.js, events.js (tags, parseTags, after, end), recovery.js, heldout.js, flow.js (wild and
pressure paths), the shell's session.js (openFlow does not pass the engine's flow options yet), store v3 (`pressure`,
`wild` records), and the 1.1 game layer. Baseline: unit `node tests/unit/run.mjs game` 92/92.

Files (each names its plan item in comments):
- `js/game/composure.js` (C4, pure): from trial:done of event trials (training, Wild Night, pressure runs): events
  weathered (a running total of events played through), words through surprises (words tagged during or after an
  event; a right word on a trial with a coping action counts half), the player's "normal" (words without surprises in
  the same sets). Composure marks against the player's own baseline: the first window of through-words is frozen as
  the baseline (their cost against the plan's expectation without the event, the general distance from the plan taken
  out); a mark k when the recent window beats it by k steps on the careful side, passed on two sitting days (B-15).
  Totals only; nothing is lost or decays; no counter of days in a row. Record: game.comp (game record v6).
- `js/game/pressure.js` (C5, pure): eligibility (surprises on, a family open, an exercise with events), targets and
  the day's counted attempt from ES.engine.composure.pressure, the session plan (flow options), the run record in the
  store's `pressure` record, a pass becomes a composure mark, a miss loses nothing ("try again tomorrow").
- `js/game/wild.js` (E1, pure): the week's plan from ES.engine.wild.plan (stops, trial seeds and slots the same for
  everyone; surprises only for players who opted in), runs recorded in the store's `wild` record (first full run is
  the week's card, later runs practice), result, share text (nickname only if typed, no device facts, Chimera link).
- `js/game/storm.js` (E2, pure): which exercises are past their first variety stage (wild.stormy), the mode switch.
- `js/game/screen-wild.js`, `screen-pressure.js`, `screen-storm.js` (DOM); Home cards; Progress composure section;
  the night-palette Wild Night card (share.js); styles (style.js).
- Season event pool (season.js): featured event kinds and places per season, never a held-out kind (engine asked to
  weight them).
- B-15: marks confirmed by sitting day (the engine's dose.dayOf; a sitting across midnight is one day).
- B-19: level-up news read through the R16 window's careful values, worded as readings, not growth.
- window.js: event, Storm and Wild Night trials stay out of the level window (ES.engine.evidence).
Requests: shell12 (openFlow passes a plan set's `flow` options; session.start mode; Home rows; index.html);
engine12 (season pool weights).
Tests: tests/unit/game-v12.test.mjs; tests/e2e/game_v12.py (Wild Night, Storm, pressure screens at 390×844 and
640×360).

## 2026-12-10 23:50 UTC — first build (commit c84db8d)
- Built: js/game/composure.js (C4), pressure.js (C5), wild.js (E1), storm.js (E2), screen-wild.js, screen-pressure.js,
  screen-storm.js; season pool (season.js: 3 featured kinds a season from the player's seed, never held out or
  Lab-only, fresh against the season before; engine12 weighs them in events.pickKind since 6df5d77; places are drawn
  but the engine does not weigh beds by them, so no text names them); Home cards (Wild Night, Composure); Progress
  "Composure"; Seasons shows the pool; the night-palette card (share.drawCard {night}); news lines after surprise
  sets, pressure runs and Wild Night stops; first composure mark and a finished block of surprise sessions reach the
  Chimera invitation (milestone hook). B-15 (core.sitDay: the set's training day if it is today or yesterday, else
  the engine's dose.dayOf; marks.check and recap's venue marks use it), B-19 (level-up lines from the window's careful
  values, "your recent trials now read …"), window.js leaves event, Storm and Wild Night trials out. Game record v6
  (comp, storm; v5 → v6 without loss; merge keeps every composure mark and the larger count).
- Composure marks, calibrated with the window simulation in tests/unit/game-v12.test.mjs (400 + 400 runs, 12 weeks × 4
  sittings × 30 through-words): baseline 120 words, windows of 120, z 1.645, mark k at a careful gain ≥ (k − 1) × 5
  points (mark 1: > 0), two windows one right after the other on two sitting days. Constant cost: a first mark in
  9.0 % of runs; cost 15 → 5 points over six weeks: 49.5 %, median week 6.75. Tried first (/tmp sims, not kept):
  per-sitting checks with overlapping windows gave 13–38 % false marks (shared baseline noise × many looks).
- Shell12 and engine12 answered every request (flow pass-through, session mode, Storm row and enum, Home rows,
  season weights, Wild Night taps).
- Tests: unit game-v12 14/14 (Wild Night same plan for two seeds, surprises only when opted in, card privacy, window
  exclusions, composure rows and half credit, marks against baseline, calibration, no streak mechanics, pressure
  rules, Storm switch, season pool, B-15, B-19, v6 migration and merge); core + game (no calib) 247/247; browser
  `game_all.py --held v12` 206/206 (fresh and long-term profiles at 390×844, 640×360, 1280×800; screenshots looked at).

## 2026-12-11 00:13 UTC — real sessions through the shell (commit follows)
- tests/e2e/game_v12.py plays, with real data and audio, one Wild Night stop (every trial meta.wild, nothing in the
  learner's thresholds, stages, ladders or bests moves, the stop in the store's `wild` record, the page then offers
  Continue) and one counted pressure run on Crowd at Soft (no surprise on the first two trials; 8–10 of the next 10
  carry one: a trial whose timing rules cannot be met plays without, events.js plan; the verdict in the news and on the
  page; the run in the `pressure` record; surprises weathered = the events of the answered trials, the news says the
  same number). The first composure mark's Chimera invitation shows between sets (screenshot v12_session_pressure_results_390).
- B-19 follow-up: tests/e2e/game_session.py checked the 1.1 posterior snapshot (game.last); it now checks the set's
  rows in the level window (gbuf, west). The weathered line keeps the set's count when a milestone is crossed.
- Browser: `run_all.py --only=game` 435/437 before these two fixes; `game_all.py --held session v12` 245/245 after.
  Unit game-v12, growth, hooks, v11: 53/53.

## 2026-12-11 00:31 UTC — done for M5 (commits c84db8d, cd8c944, b6be5cf + this note)
- Unit: `node tests/unit/run.mjs game` 106/106 (calibration numbers unchanged from the 1.1 baseline: B-15 and B-19 do
  not move them); core + game 247/247 earlier. Browser: `run_all.py --only=game` 437/437 (screens, weekly, session,
  v11, v12; v12 = 224 checks with the real Wild Night stop and pressure run). `build-index.mjs --check` clean;
  `tools/privacy_check.py` clean.
- Storm's text names what the engine does: the place switches on half the trials or on every one, drawn per set.
- Open for others: shell12's Home index row for 'wild' still says "changing every trial" (asked to say "mixed all
  night"); engine12 weighs featured kinds, not places (places drawn, not named).
