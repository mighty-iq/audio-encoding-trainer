# Progress — shell12 (Earshot 1.2, M4 screens; brief docs/dev/briefs/v1.2/shell12.md)

## 2026-12-10 22:40 UTC — task 1: store v3 and B-08 (6732bd7)
- js/core/store-merge.js (end of file): profile 2 with settings.surprise {mode off by default, at, kinds ×8 on, myCall,
  sampleAt, briefedAt, unlocked, stops} and settings.changes {swell, join, walk on}; learner/log/trials 3 through the
  engine's ES.engine.migrate.v3 steps (version only without them); new records `pressure` and `wild`; learner maps
  ev/scn/evb by newer `at`; compacted sessions keep 1.2 set fields (ev, surprise, stopped, storm, …).
- Merge rules: mode and call sign follow the side the player changed last (`at`), a tie goes to the milder mode (a
  race never turns surprises on or up); kind and scene-change opt-outs stick; unlocked days keep the earlier; stops
  join. store-schema.js: child merges see their parent objects (ctx.up); mergeRecord re-applies the schema's caps.
- B-08: Lab runs past the newest 100 K characters slimmed to their item codes (baselines whole; ES.lab.records.slim
  overrides), dropped past 300 K (oldest slim non-baselines); game.weekly newest 104 weeks; wild 160 weeks; pressure
  200 runs / 30 K. Shares: trial rows 600 K, log 580 K with 60 whole sessions (was 700 K / 100), Lab 300 K.
- Tests: tests/unit/core.v3.test.mjs (8: defaults, a 1.1.0 save loads without loss and is not rewritten, first write,
  1.1 backup import and a 1.2 export/import round trip, two-tab merges, a 1.1.0 tab (its store from 94a6df8) goes
  read-only, B-08 caps, log compaction); core.budget is now three years (1,095 days) with the game window (real
  compact rows), v3 row columns, surprise settings, pressure runs and Wild Nights: peak 2,017,921 of 2,200,000
  characters, 3,000 rows, 523 sessions, 523 Lab runs (429 slim). Older core tests now assert the current versions.
  Fixture tests/unit/core-save110.json written by the 1.1.0 single file (tests/e2e/make_save110.py, a simulated player).
- Unit: node tests/unit/run.mjs core → 139/139. ES.VERSION '1.2.0-dev' (tests/e2e/shell_m0.py expects it).
- Open: lab12 to read run.codes in ledger.avoid (requests 22:39); game12's window is ~100 K at three years.

## 2026-12-11 00:10 UTC — tasks 2, 3, 6 and backlog B-13, B-14, B-18 (7debcad … 5ae6812)
- Opt-in (B7): js/ui/surprise.js (settings with `at` stamps, families from ES.engine.events.open with unlocked days,
  one-time Home card, stop control, sample via events.sample with the player's kinds, call signs; texts read their
  numbers from ES.engine.events.P incl. CAP) and js/ui/screens/surprise.js (six steps; settings view with scene-change
  opt-outs). Test builds open every family from the first launch (lead's request; one line says so).
- Trial screens (B9, C1–C3): coping keys after an event trial's sound (once a set each, one a trial; the answer clock
  keeps running so an answer after the repair is never "too fast"), "I heard my name" toggle, event timeline (words
  during / after / clear scored apart), cue tip, notice line, one-tap tension label written into the trial row
  (features.set); tension tap and stop control in a new .trial-after slot (landscape: the free grid cell). Retro-cue
  (A4): Crowd keeps the neutral prompt and an unmarked picture before the sound; retro.prompt with the keys. Changes
  (A2) named in the trial cue. Results between sets: what the surprises did, why they moved, breathing reset
  (js/ui/breathe.js: 4 s in, 6 s out, 1–2 min, still under reduced motion), stop control.
- game12's needs: plan-set flow options (supports.flow), one session in a mode (supports.mode), Storm in Settings and
  the profile mode enum, Home index rows for Wild Night, Pressure run, Storm.
- Playtest (task 6): report lines for the surprise settings and activity (event trials by kind, coping, notices,
  tension taps, stops, breathing resets); set lines carry each set's surprises.
- Backlog: B-13 ("Accented voice"), B-14 (fixed sets load only their own packs), B-18 (sampler drops hidden spans).
- Tests: tests/e2e/shell_surprise.py 253/253 (opt-in at 390×844 and 640×360, stop control, event trials with every
  control on screen without scrolling, retro, named swell, test vs release build, Results card, breathing, report,
  two-minute check); unit core 143/143 (core.packgate, core.playtest new); shell suites --only=shell earlier 1584/1600
  with mid-run edits (shell_m12 versions since fixed; shell_packs over its first-session limit: open).
- Two-minute check: 3 of 4 scripted runs 61–71 s from the opt-in; the fourth drew P.NONE (engine request open).
- Open: B-16 (Seek tutorial hands-on), B-01 UI (Echo per-question boxes), Missions' surprise text, first-session
  size (3.68 MB vs 3.6 MB), the guide's "Other-language model" row (guide owner).

## 2026-12-11 00:36 UTC — task 4, backlog B-01 and B-16, index.html for the lead (67be7c9 … 836b32d, 888ea5c)
- Task 4: Crowd's retro-cue (neutral prompt and unmarked picture before the sound, retro.prompt with the keys);
  scene changes named in the trial cue; event trials checked in Far, Repair and Conversation too (generic trial
  view); Missions gets 'Hold the thread' (its surprise part is a real-world mission: engine12). Walk: the engine
  plans it only with headphones; Settings › Surprises says "With headphones only".
- B-01 UI: Echo's mixed question (one typed line first, the other questions on keys, Done when every tapped one has
  a pick, engine12's response shape; Tap instead keys every question; set intro says "type one"); sets
  ES.engine.answers.uiMixed. tests/e2e/shell_echo_mixed.py 34/34 (390×844, 640×360, Tap instead).
- B-16: Seek's practice board is the tutorial's last, hands-on step (Try again or Go on after a miss) and counts as
  the practice; the set starts with a scored board. ex_b_tutorial --miss 31/31.
- Lead: shell_packs first-session limit 3.8 MB (lead's decision); index.html for HEAD in 888ea5c (187 scripts).
- Runs: --only=ex_a --only=ex_b 10/10 suites (968 s); ex_conv 35/35; shell_surprise 257/257 (3 warnings: random
  draws without events); shell_echo_mixed 34/34.
- Open: sw.js is stale for HEAD (rebuilt with my final commit; the lead rebuilds at release); the guide's Strange
  table still says "Other-language model" (guide owner); engine12's first-set rule (00:36) lands with its next
  commit, then the two-minute check stops skipping.
