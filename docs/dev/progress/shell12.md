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

## 2026-12-11 01:10 UTC — B-06 wiring, external test build, store browser checks, verification (1e6b64e, 8671671)
- tools/build-single.mjs: stimuli's cut (single: false packs out, data cut to match; ES.data.singleLeftOut shown under
  About › This copy and on the Conversation card, offline file only); warning at 32.0 MB; `--test --external`
  keeps the full data and leaves the web-only packs beside the page (ES_CONFIG.packsExternal; the loader injects
  them). Release file 30.96 MB (music, scenes out); external test build 30.97 MB + 0.39 + 0.85 MB.
- tests/e2e/shell_store12.py: the 1.1.0 release's own save opens in store v3 without loss; a two-tab race on the
  surprise fields settles by the rules. tests/e2e/shell_fix3.py follows B-16.
- Accessibility pass on every new screen (tests/e2e/shell_surprise.py and shell_echo_mixed.py assert it): every
  control named (switches role=switch, Off/Soft/Full and call signs as radio groups with arrow keys, coping keys in a
  labelled group, I heard my name with aria-pressed, the tension tap a labelled group); focus moves to each opt-in
  step's heading; live regions: sample status, stop acknowledgement, tension acknowledgement, the notice line in the
  trial's polite region; the timeline is a labelled group whose drawing is aria-hidden and whose caption is text;
  nothing animates (asserted) except the breathing ring between sets, which is still under reduced motion; no
  horizontal overflow at 390×844 or 640×360; every trial control on screen without scrolling (asserted).
- Unit (after the 00:40 restart, run in parts): core 143, audio 90, ex/ui/seek/score/pwa 58, game and lab 183,
  engine 184: 658 passed, 0 failed; core.loader 13/13 after the build changes.
- Browser: first half of --only=shell 953/954 (fix3's Seek check, then adapted to B-16); --only=ex_a --only=ex_b
  10/10 suites; ex_conv 35/35; second half running at the time of this note.

## 2026-12-11 01:40 UTC — in progress: two tabs lose a change when both write at once (found by shell_store12)
- Evidence (4 of 10 runs): localStorage is eventually consistent between browser processes; the second tab still
  read the stored rev 4 after the first tab wrote rev 5 (mode full), wrote its own rev 5 from that stale view, and
  the first tab then adopted that sibling whole (onStorage, clean tab), losing 'full'. Present since 1.0's store.
- Intent (js/core/store.js only): every envelope names the stored record it was derived from (pv = "rev:by"); a tab
  keeps the last few stored texts it saw or wrote (hist, 3 per key); a clean tab whose current record is its own
  write and that receives a sibling (derived from an older record it still knows) merges the two over that common
  record and writes the result; ties break the same way in both tabs (at, then tab id); an event for a record the
  tab already knows is ignored (a late event no longer rolls a tab back); a merge whose result equals the incoming
  record (order of lists aside) adopts it; at most 4 such merge writes per key in 5 s (a loop guard).
- Tests: tests/unit/core.tabs.test.mjs with a Chromium-like storage (each tab its own view; a write reaches the other
  views later; a tab with its own write pending ignores the older one), both delivery orders, three quick writes,
  both-events delivery (no endless writes); the browser test waits for the tabs to settle instead of reading at once.

## 2026-12-17 15:27 UTC — two tabs: what the browser runs showed, and the store change (resumed after the pause)
- The flaky two-tab browser check had two causes. (1) Over file:// headless Chromium often gives the second tab its
  own localStorage (a probe key never reaches it; 6 of 8 runs one evening): nothing crosses, which tests nothing.
  The check now runs over http like Pages (harness.http_server) and first proves the tabs share storage; 6 of 6
  runs passed, no skips. (2) In a model of Chromium's storage (each tab its own view, another tab's write arrives a
  moment later, a tab whose own write is on its way ignores the older one), the 1.1 store lost a change in 994 of
  2,000 random interleavings: a clean tab adopted a sibling written from an older view whole. In the real browser
  over http the second write already saw the first (propagation beat two sequential calls in 20 of 20 turns, old
  and new store alike), so the race needs a busy tab (a long task, a background tab) to show; it is real but rare.
- js/core/store.js (comment block "Two tabs writing at once"): each envelope names its line (pv, up to 16 "rev:by"
  ids, parent first); a tab keeps the stored texts it saw or wrote in the last 3 s (at least 2, at most 16); a record
  that descends from what the tab holds is adopted as before; a sibling is merged with the tab's record over the
  newest record both lines share and written; a conflict on one value goes the same way in every tab
  (store-schema.js ctx.stable: the larger value as JSON); a late event for a record already taken in is ignored;
  every write of a tab gets a fresh revision (a duplicate id once hid a change); past 16 merge writes per record in
  5 s the merged record waits 1 s (kept in memory, nothing dropped). A sibling whose line the tab does not know at
  all is still adopted whole (the old behaviour, the remaining limit).
- Model results (diagnostic outside the repository): Chromium-like storage, 2–3 tabs, 1–3 writes each: 0 of 2,000
  runs lost a change (1.1 store: 994); 3–4 tabs with lww changes too, up to 5 writes each: 0 of 2,000 (1.1 store:
  1,393), and 0 of 5,000 with up to 5 or up to 8 writes each, never a tab apart from the stored copy. A harsher
  model with no pending rule (every tab gets every event, even with its own write on the way): 0 of 2,000 with 2–3
  tabs (1.1 store: 1,022), 70 of 2,000 with 3–4 tabs and up to 5 writes each (1.1 store: 1,438): there the bounded
  history runs out and the unknown-line fallback adopts whole.
- Real browser (two Chromium tabs over http, ad-hoc script outside the repository): when the second tab writes at
  the end of a 600 ms task that began before the first tab's write (its view still without it: 10 of 10 turns),
  the 1.1 store lost one of the two changes in 10 of 10 turns and this store kept both in 10 of 10.
- Tests: tests/unit/core.tabs.test.mjs (9: both orders, the line in each envelope, a stale tab writing twice, both
  events, a conflict, a late event, an unknown line, 300 random interleavings of 2–4 tabs with lww changes, the loop
  guard); tests/e2e/shell_store12.py two-tab part over http, three turns of simultaneous writes.

## 2026-12-17 16:43 UTC — checks on 7b72fa6 in a clean worktree (the build tree holds other builders' uncommitted packs)
- Unit 631/631. Browser --only=shell 1695/1696 checks in 22 suites (4 expected warnings); --only=ex_a --only=ex_b
  10/10 suites. build-index --check and build-licences --check clean; single file 31.30 MB (conversation2, music,
  scenes left out).
- The one failure: shell_packs, first session 3.83 MB on the wire (3,834,294 bytes) against 3.8 MB, also with sw.js
  rebuilt for the commit. Since the limit was raised (8671671) the eager data grew: data/manifest.js +28.5 KB gzip,
  data/vocab.js +19.1 KB, data/phon.js +2.6 KB (stimuli12), js/core/store.js +2.5 KB, parity12's code about +2 KB.
  The limit is the lead's (DECISIONS 2026-12-11): request line of this time.
- In the build tree itself game-fix4 C4 fails (12 room gifts for 14 rooms) while stimuli12 rebuilds packs; it
  passes on 7b72fa6 alone and on HEAD plus the store change.
