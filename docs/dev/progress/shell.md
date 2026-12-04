# Progress: shell (resumable notes; newest at the bottom; times UTC)

## 2026-11-26 16:59 UTC — plan
Owned: index.html, css/**, fonts/**, js/core/**, js/ui/**, js/app.js, tools/build-*.mjs, tests/unit/run.mjs,
tests/unit/core*, tests/e2e/**. Lead's §11 (screen registry, ES.ex modules, tutorial runner) is part of the job.
`.gitignore` now ignores `dist/` (lead allowed this edit; `tests/out/` was already ignored).

File plan (each ≤ ~400 lines):
- js/core: ns, util, rng, store-schema (pure guard + 3-way merge), store, clock, router, ui, field, answer,
  chimera, playtest.
- js/ui: sound (tiny player; delegates to ES.audio), demo (tone trials, pure synth), trialview (keyword trial
  loop), tutorial (step runner), session (plan → sets → log), screens/{home, play, results, settings,
  settings-data, volume, about, placeholders}.
- js/app.js boot: store.init → theme → router → Chimera welcome.
- css: tokens, base, components, screens. fonts: Archivo 400/600/700, JetBrains Mono 400/600 (latin woff2) + OFL.
- tools/build-index.mjs (regenerates the script block in index.html from disk in CONTRACTS §9 order; honours an
  optional `js/<area>/load-order.txt` per owner), tools/build-single.mjs (dist/earshot.html, all inlined).
- tests/unit/run.mjs (vm contexts, window/localStorage shim, tolerant loading) + core.*.test.mjs;
  tests/e2e/run_all.py + harness + shell_*.py (file://, http, srcdoc, blocked storage, sizes, themes, two tabs).

Interpretations (logged here; lead may overrule):
- Azimuth in the field: 0° = ahead (up), +90° = right, ±180° = behind; distance in metres.
- Store envelope per key: `{rev, at, by, rec}`; record keeps `v`. Unknown fields pass through untouched.
- Extra store API: `hold()`/`release()` (no writes during a stimulus), key `playtest` (shell-owned record).
- Router `on(name, fn)` = listener for entering a route ('*' for any); screens come from `ES.ui.screens`,
  else the shell's placeholder registry `ES.ui.placeholders`.
- Custom exercise `api.rate()` opens the playtest rating (no-op Promise when playtest is off).

## 2026-11-26 17:59 UTC — status
Done (committed 4a38bd6 and later): core modules, store (envelope, schema guard, 3-way merge, quota probe, blocked →
memory, newer → read-only, corrupt → kept aside, hold/release), clock, router (+ ES.ui.screens registry, placeholders),
UI kit, field, answer panel, Chimera (welcome full/light, invites queued during sets), playtest (ratings, notes,
report, frame sampler), sound player, demo trials, trial view (+ exA hooks: prepare, prime, review/auto replays,
openHelp, tutorialTrial, Try again, step title/next/notes/replayOnMiss), tutorial runner, session runner (planner →
sets → results → log; real trials when planner + audio + clips exist, demo otherwise), screens (home, play,
results, settings + data, volume, about, placeholders), app boot, CSS (tokens/base/components/screens), fonts.
Tools: build-index.mjs (script block from disk; per-area load-order.txt), build-single.mjs (--test, --srcdoc).
Tests: unit run.mjs + core.* (45 pass); e2e harness + run_all + shell_open (36/36), shell_session (39/39),
shell_layout (172/172), shell_storage, shell_srcdoc, shell_ui (written; runs queued behind the browser lock).
Screens looked at: home 390/1366, trial + feedback 360×640 light/dark, 640×360, 1366×768, results, session done,
settings, pause, map placeholder. Fixed from them: landscape feedback overlap, heading focus ring, unreadable
labels on the home picture, "?:" in feedback lines, the "you" marker, title truncation in the trial bar.
Next: run storage/srcdoc/ui suites; look at their screenshots; final full run; commit.

## 2026-11-26 18:15 UTC — resumed after a restart
- Session runner now drives sets through ES.engine.flow (start/next/answer/end); learner load at boot, before each
  session and after other tabs' changes; saves only where the store-bound learner does not (set end, plateau).
- Real sessions start when planner + audio engine + voice clips exist (data/ and audio/ landed 18:10 UTC); shell
  suites force the demo with ES_CONFIG.demo; new suite tests/e2e/shell_real.py covers real trials.
- Pending: run storage, srcdoc, ui, real suites (the browser lock was held by another builder's test); final full
  run; look at real-trial screenshots; commit.

## 2026-11-26 18:39 UTC — verification round
- e2e (each suite under the shared lock): open 36/36, session 39/39 (now at 390×844 and 1366×768), layout 195/195
  (4 sizes × light/dark + tutorial at 360×640), ui 26/26, real 16/16 (real voice trials through flow + ES.audio),
  storage 21/21, srcdoc 17/17 (sandboxed preview: no console errors after the focus/clipboard guards).
- Unit: 57 with the core filter (45 core + lab-core), 96 across all owners' unit files.
- Interlude player (js/ui/interlude.js) fills the Results slot for planner sets with interlude (flow.exposure).
- Pausing during a replay now stops it. Learner saves skipped when the engine's learner is store-bound.
- Looked at: real trial 360×640 (Far, room outline), real feedback 390×844 (Voices), tutorial example 360×640,
  real results, sandboxed trial with Not-saved chip, storage-full banner, copy box, blocked banner.
Open for the lead: CLAUDE.md commands could list `node tools/build-index.mjs` (regenerate the script block after new
files land; `--check` in CI); Far rooms: the picture draws room {w, d, cx, cy} in metres (cy default 0.18·d ahead).

## 2026-11-26 19:24 UTC — done (wave 1 shell) and integration round
- Lead's blocker fixed (7d6081f): tutorial practice scored with plain ES.engine.score; the set's flow opens after
  the tutorial; regression test in shell_real. Replays use the trial's own seed (audio request).
- Playtest report saved to the artifact database in test builds (8672d30); Settings shows "Saved for the developer".
- Integration requests answered (64e57ff): game-started sessions (start(opts), plan.make, pins, titles, done route,
  log fields, set:done before the log write), Echo's held panel (question.delayMs), exercise help with actions,
  custom view handles + api.record/level/progress/flow, results:news and results:done hooks, Home module cards,
  Lab headphone check, own voices row and wipe, learner saved after every answer.
- Verified: e2e 420/420 in 8 suites (open, session ×2 sizes, layout 4 sizes × 2 themes + tutorial, ui, storage,
  srcdoc, real, playtest), 0 warnings with 111 scripts; unit: shell/core all pass; failures left are engine-owned
  solver tests in progress. Single file builds (3.15 MB test build with the starter pack).
- Next for whoever continues: rerun `node tools/build-index.mjs` whenever modules land; Far's room picture uses
  room {w, d, cx, cy} in metres; Lab card copy says "About 1 minutes" (lab's text).

## 2026-11-26 21:18 UTC — fix round 1 (docs/dev/reviews/FIX-ROUND-1.md)
Verified with tests/e2e/shell_round1.py (104 checks; 30 of its 53 reachable checks fail on the shell as committed
before the round, run on a copy with the old js/ui and js/core files) and tests/unit/core.round1.test.mjs (7 tests,
all failing before). Status per finding:
- H1 fixed: after plateau.check() returns a breaker, finishSet() calls plateau.apply(ex, result, {log}) and saves the
  learner (breadth +0.3 for variety, plat.k stored); only for sets that teach the learner and are not partial.
- H2 fixed (trial view): a play whose context never runs, or that returns ok:false, shows "The sound didn't play. Tap
  to try again." (state nosound, button data-retry that unlocks audio); no answer panel, no score, no learner update.
- M1 fixed (8f990f7): the store merges learner saves per record (dials/cond newest at, path/plat larger n, best/cast
  max, recent/edge/breadth with the newer dial side, n as a counter).
- M5 fixed: Delete everything (here or a wipe in another tab) drops the waiting session without writing, resets the
  learner and returns to Home.
- M6 fixed: a skipped trial goes through flow.skip (new item at the same level; 'error' avoids its clips); trials the
  flow did not draw get a new seed; past 3 replacements the set ends as partial. No switch to demo tones.
- M7 fixed: the first pause during the stimulus allows one replay; the second voids the trial, which is replaced by
  a new one and charged nothing (tutorial steps re-run with a new trial).
- M8 fixed (shell part): learn:false on the session or set, setting.noUpdate or meta.learn=false: a learn:false flow
  (or none for plan.make sets), no learner update or save, no plateau input; checked on real trials.
- M9 fixed (8f990f7): typed schemas for every key's nested fields; imports are all or nothing ('damaged',
  'newer-version').
- M10 fixed (8f990f7): log compaction (200 full sessions, older ones compact, size cap 2.2 M chars): 3,000 sessions
  stay under the near-full mark.
- M11 fixed: the session (plan, results, flow snapshot) is stored between trials and after each draw; Home offers
  "Resume session" after a reload (restored before the first route; a second tab does not take it over); the flow
  resumes from flow.snapshot(); End set with fewer than half answered is logged partial (no PB, not a completed set
  in the week ring; Results says so).
- L1 fixed: replays check a token that Pause bumps, so a replay still rendering never starts under the sheet.
- L2 fixed: the tutorial pauses its trial in a hidden tab and resumes on return.
- L5, L6, L8 fixed (8f990f7). L7 fixed: renders time out after 15 s into the error state with Skip
  (ES_CONFIG.renderTimeoutMs for tests). L9 (shell part) fixed: focus goes to the flow only as a dial id.
- L3, L4 and the rest of L9 belong to lab, audio and engine.
- C02 fixed: Credits screen (About → Credits and licence texts): ES.data.credits when present (data/credits.js now
  ships), else a fallback list; MIT and CC BY-SA 4.0 lines; the OFL, CMU and AudioMNIST notices from
  js/ui/licence-texts.js, generated by the new tools/build-licences.mjs (--check). The single file inlines both.
- C06 fixed: Settings → Free shows a picker (exercise, each dial within its range or left comfortable, a coach line
  with the current edge, "Use the coach's levels"); saved as profile.settings.free; the session plans that exercise
  and passes the dials as flow overrides. Seek is not offered (its own screen sets its levels).
- C01 (About lines) no change: LICENSE and LICENSE-TEXTS.md now exist (lead). C24 (home sleep note), C26 (interlude),
  C27 (volume: audiologist line, Seek exception; also the Settings level line), C28 (nickname), C29 (week ring 4–5,
  matching PLAN; the guide must say 4–5 too), C30 (invitations: built by the Chimera community on Discord + join us),
  C40 (Edge mode and About texts) fixed as RV-claims rewrote them.
- Fixlist shell items: Help CSS, openHelp actions, strategy-card memory, results:news and Home's game card were done
  in 64e57ff; run_all.py now runs every other owner's suite with --all (or --only=<name>), inside one browser slot.
- Also: harness.browser_lock() takes no second slot when the process inherits one from tools/with-browser.sh;
  session.js split (pure helpers in session-info.js, the stored session in session-store.js); shell_real.py leaves
  Seek sets out of its planner run; refused imports say why (damaged / newer version) and change nothing.
- M11 detail: headless Chromium under heavy CPU load sometimes dropped a page's localStorage writes across a reload
  (the record was there before, gone at the next document start; sessionStorage kept). The running session is
  therefore also kept in this tab's sessionStorage, which a reload restores from (case m11_drop removes the shared
  record before a reload; a real drop happened in one run and the session came back). Separately the test browser
  sometimes never commits the reload navigation (an idle new renderer; about 1 in 4 under load): the M11 cases
  repeat, up to three attempts, with a warning. Last run: shell_round1 117/117 (8d79e75 + test changes).

## 2026-11-26 23:28 UTC — round 2, item 1: one download helper
- js/core/download.js: `ES.core.download.save(name, data, mime, opts)`; claude.use('downloads') asked once at start-up
  (polls up to 4 s for window.claude.use; only that member is read; a request in flight is awaited up to 2 s by a save;
  null after ~12 s); toast with an optional button (js/core/ui.js, .toast.has-action). Call sites: Settings backup,
  Lab exports (ES.lab.exportUi.deliver), weekly card (ES.game.share.save). Test: tests/e2e/shell_download.py
  (fake window.claude Proxy: resolves; rejects with declined, rate_limited, host_unavailable, unavailable, no code;
  without it: anchor download, toast Copy, blocked Blob URLs).

## 2026-11-27 — round 2 (lead's list after FRESH-A, FRESH-B, RV-play-a11y)
- A1 fixed: sideways phones (≤ 480 px tall) use a narrow field column, four keys in a row (answer grids carry
  data-n), no empty actions row while answering, and in feedback the picture gives its room to the words (text
  left, marked keys and Next right). shell_layout now holds 640×360 and 740×360 to the no-scroll rule with all six
  keyword exercises (answer and feedback states) and checks the trial body's own scrolling and Next's position.
- A5 fixed: the ✓/✕ mark is a small badge on the key's corner, so it never covers the end of a long label.
- P13 held back: a no-break space inside U.fmtDb/fmtM also lands in lab's CSV export and changes two lab tests;
  proposed to the lead (lab strips U+00A0 in CSV, then the formatter changes in one line).
- P1 fixed: a tutorial step whose sound cannot be prepared allows two tries, then says so and moves on.
- P16 and P7 fixed: a set with no answered trial (sounds not prepared, too many interruptions, or End set before the
  first answer) is passed over with the reason on its own screen, and the session goes on with the next set.
- FRESH-A #6 fixed: one definition of a session (≥ 1 answered trial) for the log (`answered` on each entry; empty
  sessions are never logged), the week ring and today's note; Session done says when nothing was logged.
- FRESH-A #2 / FRESH-B C5 fixed: tutorial Continue is never greyed out; it acts from 0.6 s (an earlier tap is kept),
  has the focus, and Enter or Space press it on every card, "You are ready" included. Also C24 on Session done.
- Tests: tests/e2e/shell_round2.py (P1, P16, P7, #6); shell_session checks the new Continue and Enter.
- FRESH-A #1 / FRESH-B D1 fixed: the router never keeps two entries for the same screen in a row (same name and
  id), so one Back leaves a venue after any number of sets and after Finish session (unit test in core.router).
- FRESH-A #7 / FRESH-B D4, D6 fixed: no key focus or tab stop before answers open; when they open the panel takes
  the focus; the focus follows a pick; hover is a lighter border only, on hover pointers, after the pointer moves;
  key focus is a dashed outline; after a replay Next takes the focus, and a disabled control does not swallow Enter.
- FRESH-A #4 / FRESH-B C1 fixed: Home → Exercises lists all eight (line, bet, Play a set with the tutorial first,
  How it works; Missions opens its screen); Play's help is the same sheet (ES.ui.exerciseHelp); the Free picker
  offers Seek, and Free's hand-set dials reach Seek's flow.
- P3: one level formatter (ES.ui.fmt.level / ES.ui.w.fmtLevel) for the bar, facts and personal bests, and for the
  game. P5: multi-answer sets count answers in the headline, trials on the line below; partly right trials get a
  half mark. P13: no-break space in U.fmtDb/fmtM (lab adapted first).
- C6: the bar's level keeps the dial value whole (only the dial name shortens). P19: the in-bar Note is small (an
  icon at ≤ 420 px) and the floating Note is a slim tab in the right gutter. A4: an sr-only h1 per trial.
- A2: "Listen…" is no longer announced; an sr-only live region says when to answer, the verdict and the feedback,
  and problems. A3: the welcome's Discord link is 44 px tall. A6: Settings choices are aria-pressed toggles.
- P6: Settings shows what Focus aims at (Choose, through ES.lab.records) and Home notes when Focus has no target.
  P8: the plateau card shows the breaker text without "Next:", and its invitation does not repeat it. P9: one
  invitation card per screen (later ones are merged into it). P14: the pause count follows the trial on screen.
- P4: Path mode shows "<stage>" and "Path step k of m · value" in the bar, and a Path card on Results with the
  moves (on, or a step back with no penalty), and at the last step "the path is complete" with Switch to Edge.
- Tests: tests/e2e/shell_round2.py (42 checks), the router unit test and the layout suite.
- Test-browser finding: on file:// URLs headless Chromium sometimes gives a page a storage area of its own (no
  storage events from the other tab; a reload that starts empty). That is behind the flaky two-tab M5 case and
  the dropped writes across reloads. The two-tab M5 case now runs on the suite's http origin (0 of 8 failed,
  against about 1 in 6 on file://). The store also takes either `$wipe` event, with the old value as the signal
  when only the removal arrives. The tab copy of the running session stays as the guard for reloads.

## 2026-12-03 14:37 UTC — M0 (Earshot 1.0.1): options after the sound, hear it again with the words, version
- M0.4 (plan A2 core), js/ui/trialview.js: every trial view (Play, tutorials, voices-own) starts with
  `.trial-answer.is-held` (visibility hidden, its space kept) and shows the options only when the sound has ended
  (openAnswer; showExample for tutorial examples; Echo's delayMs still holds them for its delay). A pause during the
  sound replays it with the options still hidden; replays in feedback never hide them. Tutorial hints (js/ui/tutorial.js):
  "Next: listen; when the sound ends, the answer is marked." / "…when the sound ends, tap your answer." No tutorial
  step text in js/ex relied on seeing the options during the sound (checked every keyword exercise's steps).
- M0.5 (plan A5): after every miss (`!result.correct`, partly right included; set and practice) the first replay with
  `showText:true` plays by itself. Words: the review's words line, else feedback.text on its own line
  (`.fb-words[data-words]`; the generic feedback line then leaves it out), unless the review text already holds it.
  When it plays first it starts WORDS_LEAD_MS = 1000 ms after the words appear (Sohoglu & Davis 2016 showed each word
  about 1 s before the degraded one; text any time before word onset helped equally, Sohoglu 2014; R2 §3.3). A review
  `auto` list that names it keeps its order, else it plays first and the list follows. The status shows each replay's
  label. Next stops it; a pause in the lead or during it stops it for good (RV L1 token). A tapped with-words replay
  shows the words too; it always has a replay key. Trials without one keep the 1.0 behaviour. The shell's tone demo
  now marks its "Again" (the mix) as its with-words replay (tips text updated).
- Version 1.0.1 (js/core/ns.js); About, the backup's appVersion and the playtest report read ES.VERSION. About's "How it
  works" now says what 1.0.1 does (answers after the sound; after a miss most exercises replay with the words; Seek is
  the exception). 1.0.0 saves load unchanged: tests/unit/core.version.test.mjs carries a save and a backup written by the
  1.0.0 store code (release commit) for a simulated player: same records, no rewrite on load, the backup imports whole.
- js/ui/trialaudio.js: the trial view's render/play/time-out helpers moved out of trialview.js (now 373 lines);
  tools/build-index.mjs order and index.html updated; sw.js precache needs its usual rebuild at release (+1 file).
- Trial bar (seen in 360 px screenshots, pre-existing): a level value longer than the bar (Strange's "an easier accented
  voice, +10 dB") ran over the exercise title. It now stays in its own box and loses its start, never its number; the
  dial name still shortens first; the space after " · " is kept (css/screens.css .tb-*, js/ui/screens/play.js setLevel).
- tests/e2e/run_all.py: `--only=shell` ran no suite at all; it now runs the shell suites.
- Tests: new suite tests/e2e/shell_m0.py (56 checks: options hidden and closed during the sound, number key inert,
  shown after it in the same place, no scroll at 360×640, replay and pause keep them; with-words after a miss, words
  first by ~1 s, same mix, Next stops it, review order kept or with-words first, no-showText trials unchanged, right
  answers no replay, practice too, pause during the lead; tutorial example and practice; real Crowd and Strange;
  version in About, backup, playtest report). shell_round1 L1 now runs on 1.0-style trials (its scenario: a replay key
  tapped while its sound still renders). Results: unit 229/229 on HEAD + these changes (5 new), 230/230 in the shared
  tree; browser `--only=shell` in the shared tree 1,010/1,011 (L1's setup, then fixed), m0 + round1 again 173/173;
  one full run on a clean export of HEAD + these changes 1,013/1,013 (layout 549, round1 117, session 80, m0 55,
  round2 42, open 40, ui 32, download 26, real 21, storage 21, srcdoc 17, playtest 13; its one warning: HEAD's Crowd
  has no with-words replay yet, a check that passed in the shared tree with m0-app's work). Other owners' suites on HEAD + these changes: 11 of 12 pass (ex_a ×3, ex_b ×5, lab, game, pwa);
  audio_render --quick misses only its 250 ms render-time budget at a load average of 8–11 on 2 CPUs (js/audio
  untouched). Single file 12.99 MB builds and plays from file:// (Crowd, Echo, Repair checked).
- Open: exA's FRESH-A p-072 request (bigger field minimum in the tutorial example) is still open; the 12 MB budget
  (single file 12.99 MB) is the lead's lazy-pack item.

## 2026-12-03 17:35 UTC — m12-ui: the interface for 1.1 M1 and M2 (brief docs/dev/briefs/m12-ui.md)
Builder m12-ui (shell, exA, exB and game paths). Requests carried out: m1-engine 2026-12-03 16:18 (all eight
points), m2-items 15:53 and 16:35, m2-items 17:13 (exB), exA 2026-11-26 23:42 (FRESH-A p-072); replies in
docs/dev/requests.md (17:13, 17:28, 17:29 UTC).
- Store v2 (CONTRACTS-v1.1 §0, §3): learner, log and trials are schema 2. js/core/store-merge.js registers the v1 → v2
  steps as calls into ES.engine.migrate (looked up when a record is read; the engine loads after the core) and adds
  rules for the learner's 1.1 maps: days and lvl merge per day (larger count per column), stage by the newer move
  then more trials, sched by the newer write, live kinds as a union, mast by progress, cseen and v1days by max, tvoice,
  bday and unlock last-writer, `first` the earliest, the B7 `assign` kept once made. js/core/store.js loads the log
  first and migrates a learner with the log that belongs with it (the device's; a backup's own log on import); set()
  migrates an older record given whole. Nothing is written back on load. Compacted sessions keep heard, answered and
  learn:false. The trial ring buffer (3,000 rows) is also capped at 1,000,000 characters of JSON (a Far v2 row is ≈ 550).
  Fixtures: tests/unit/core-saves.mjs (the 1.0.0 save and backup, the engine's 1.0.0 save as envelopes) and
  tests/unit/core-save101.json, a save and backup written by the 1.0.1 single file of the release commit for a
  simulated player (tests/e2e/make_save101.py).
- Condition label (B2): js/ui/trialcue.js; the trial view shows `setting.cond.label` above the prompt from the trial's
  start, unchanged while the sound plays, hidden in feedback; "k of n in a row" from meta.decision.run (1 < len < 99),
  "review" for a mastered level's review; a new condition (differs from the set's previous trial) is on screen
  LEAD_MS = 1000 ms before the sound (state 'cue'; a pause there pauses). Path mode leaves it out when it equals the
  stage shown as the title. Live voices reach the player only through this label and the dial phrases.
- Listen-only blocks (B1): js/ui/listen.js, run by Play between trials whenever flow.listenDue(sc) (so after the
  set's last trial too, before flow.end): items rendered with their seeds (the next one while one plays), words first
  (600 ms) and static while playing, "Listen only" in the bar, Next / End set / Back stop early; flow.heard(sc, blk,
  played) once with the items heard to the end, then the learner is saved. The pause sheet says where the player is.
- Planner 1.1 and today's amount (B1): flow.start gets the plan's role and check; the plan note's exercises feed a
  Today card (js/ui/today.js) on every Results screen, the session-done screen and Home ("Today so far"): items done
  of the day's amount, answered and heard for accent work, "Today's amount reached" per exercise, never minutes;
  units > 1 are said ("an Echo trial counts as 2"). "Today's amount reached for X." heads the screen of the set in
  which it turns true (planner.today before the set vs flow.end's dose). The 1.0 exposure interlude is retired
  (js/ui/interlude.js removed; the `results:interlude` hook stays for modules).
- B4: after a plateau card the session never calls plateau.check again (S.plateauShown, kept across a reload).
- B6: trial rows through ES.engine.features.row (session-info rowOf; demo trials keep the 7 columns).
- M2 (m2-items): ES.engine.items.annotate(trial, report) after each stimulus render, never for replays
  (js/ui/trialaudio.js); the trial bar uses dialPhrase with the trial's dials where they change the phrase, up to its
  first comma ("The two voices 6 dB apart"; at the full phrase the title shrank to "Cro…" at 360 px).
- Also: Echo's wait is no longer cut at 15 s (cap 30 s; B5 goes to 20 s); About says a sitting trains up to 3
  exercises (DOSE.maxEx); FRESH-A p-072: the tutorial's "Next: listen…" hint steps aside once the example has played
  (CSS :has), the field gets the line back; R6: tools/build-single.mjs warns above 26 MB, fails above 32 MiB (the file
  with the M3 packs is 25.56 MB). session.js stays under 400 lines (rebuild of a stored session moved to
  session-store.js; rowOf, today, needsTutorial to session-info.js).
- Files: js/core/{store-schema,store-merge,store}.js; js/ui/{trialaudio,trialcue,trialview,listen,today,session,
  session-info,session-store}.js; js/ui/screens/{play,results,home,about}.js; css/screens.css; index.html;
  tools/build-index.mjs, tools/build-single.mjs; tests/unit/core.{v2,version}.test.mjs, core-saves.mjs,
  core-save101.json; tests/e2e/shell_m12.py (new, 46 checks), make_save101.py, shell_round1.py (H1 now applies a 1.1
  lever, 'anchors': the 1.1 engine no longer widens breadth for 'variety'), shell_srcdoc.py (size < 32 MiB).
- Runs: unit 300/303 on the shared tree (the 3: audio-budget's render-time budget under the box's load, and
  engine-m0's two M0.1 floor tests that A1/R4 retire, the lead's file); core 104/104. Browser `--only=shell` on the
  shared tree after the M3 merge (single file 25.56 MB): 1,060/1,060 (layout 549, round1 117, session 80, m0 56,
  m12 46, round2 42, open 40, ui 32, download 26, real 21, storage 21, srcdoc 17, playtest 13), 0 warnings.
  Other owners' suites run by this builder: ex_a 68 + 76 + 35, ex_b 61 + 99 + 15 + 21 + 12, game 110, all passing.
- Open: D1 lazy packs (ES.core.loader.pack) are not in this brief (index.html loads every pack); the m1-engine
  finding in requests 17:13 (a blocked set that holds a condition dial never updates tmr).

## 2026-12-03 19:24 UTC — m4-ui: D1 lazy packs and the M4 answers (brief docs/dev/briefs/m4-ui.md)
Builder m4-ui (shell and js/ex paths, Seek files excepted from 19:00 UTC: m6-seek's). Requests answered in
docs/dev/requests.md (18:13 proposal, superseded by m4-engine 18:29; replies 19:07 UTC). Version 1.1.0-dev (lead).
- D1, loading: js/core/loader.js `ES.core.loader.pack(name)` injects audio/pack-<name>.js once as a classic script
  (Pages, the worker's cache, file:// multi-file) and resolves when ES.packs[name] is in; ensure(names, {onProgress})
  never rejects; a failure rejects and a later call retries; the single file sets ES_CONFIG.packsInline and never
  injects. js/ui/packgate.js: before a set's first trial (custom views too) and before a tutorial, the packs the set
  reads in its planned phase (ES.engine.packsNeeded; set.plan.packs) load behind "Loading sounds…" (shown after 250 ms,
  MB on a bar; failure: Try again or Skip this set → "passed over"), then the likely beds decode (bedsNeeded →
  assets.preload); only packs that hold manifest clips are waited for. Results loads the next set's packs between
  sets. The session passes the planned phase to flow.start.
- D1, files: tools/build-index.mjs lists only packs staged 'first' (others load on demand) and has --rev REV (a block
  of committed files only: how index.html is committed now) and --lazy; tools/build-single.mjs inlines every lazy pack;
  sw.js installs FILES (index.html's files, first packs included), copies LAZY packs an older cache holds, and fetches
  the rest on {type:'fill'}, which js/core/pwa.js sends after a logged session or 15 s into a later visit of a player
  who has trained, never in a set; a lazy pack fetched on demand is kept when its bytes match.
- D1 measured (tests/e2e/shell_packs.py, a server that serves like Pages: gzip, ETag/304, max-age 600, worker on):
  a new player's first session through three answers and the worker's install: 3.45 MB on the wire (6.55 MB of files
  before gzip), no later or Lab pack requested; after the session every lazy pack is in the worker cache and loads
  offline. Single file: every pack at load, no injection.
- M4: js/ui/answerbox.js (keys, typed lines, Tap instead, Not there, I didn't catch it, rt), trialview.js (state
  'again', M4 feedback lines, the fast line, answerAt()), session-info.js (m4Out: the fast line once a session; recOf:
  aside, notThere, again, typed), widgets.js tally/glyph row (set-aside trials out of the counts, a dot), results.js
  (one tip card from flow.end's tip, never beside a plateau card; the set-aside line), play.js (set intros for Type it
  rounds and the first six-choice set; profile.cards m4-six-<ex>), settings.js ("Answer by tapping",
  profile.settings.answerTap, not in the schema so 1.0 profiles read back unchanged), store-merge.js (bedx, fmt, fa,
  ep newer at; rt the longer list; conf theirs; d0 the earlier day), playtest.js (a Sounds line: packs, decoded MB).
- Tests: unit 377/377 (core.loader 11, core.m4 3 new); browser shell 1,166/1,168 on the shared tree at 19:20 UTC (the
  two: shell_m4's typo case, fixed since: no typo is allowed in a 3-letter word; shell_packs' first page load timed
  out under four browsers, given 90 s since); shell_m4 75/75 and shell_packs 37/37 on their own; pwa 63/63 (now:
  core at install, a fill, lazy packs across an update, a lazy pack offline). e2e helpers tap 650–1,050 ms after the
  answers open (harness.wait_open): a faster tap is set aside by the engine (600 ms floor).
- Open: the Lab's and the game's pack waits (requests to m6-lab and m5-game, 19:07 UTC); disk vs HEAD index: other
  builders' uncommitted scripts stay out until they commit and rebuild with --rev HEAD.

## 2026-12-03 20:25 UTC — fix-1 (brief docs/dev/briefs/fix-1.md; shell paths for this task)
- Store: js/core/store-merge.js learner `trace` (Seek Trace, D8) merges per game by the newer `at` (two-way V2 map and
  the field rule for the three-way merge); compacted log entries keep a Seek set's `trace: {b}` (Trace boards are not
  Search trials, for the plateau check).
- Home (js/ui/screens/home.js): ES.ex.seek.homeCard beside the other module cards (Seek weeks, opted-in players only);
  ES.game.homeCards() (an array) used when the game offers it, else homeCard (an element or a group); index rows
  "Daily minute" and "Seasons" when the game registers those screens (requests 18:53 and 19:19 UTC).
- Week card (js/ui/widgets.js): the player's own plan from the game (ES.game.rhythm.status(), only once set): "Your
  plan: 3 sessions …", the ring has max(5, plan + 1) segments with the plan's first; without a plan, 4–5 as before.
- index.html: the committed block now loads the game's committed files (ui-home, screen-daily, screen-season), built
  with `node tools/build-index.mjs --rev HEAD` (unchanged otherwise). sw.js still needs its release rebuild (lead).
- Tests: tests/e2e/run_all.py runs ex_b_trace.py with --only=ex_b; harness.wait_open taps 500–900 ms after the answers
  open (R8 floor 400 ms); tests/e2e/shell_fix1.py (new, 9 checks: the trace record across a reload, the Seek weeks
  card, the index rows, the week card with a plan, 360 px). Note: a reload within a few ms of a store write could miss
  it in headless Chromium on file:// (seen only in this suite, never with a pause); the suite waits 0.8 s.
  tests/unit/core.m4.test.mjs +1 (trace merges, compacted trace.b). Unit 408/408.
- 2026-12-03 21:05 UTC correction to the note above: the reload flake is not timing. On file:// headless Chromium sometimes starts
  a reloaded page with empty localStorage (every key gone, plain setItem writes too: 1 run in 4 here), so
  shell_fix1.py now runs over the http server (like Pages) without a pause: 9/9 in 4 runs. Suites that reload a
  file:// page (e.g. shell_m4's settings check) can meet the same browser quirk.

## 2026-12-03 23:59 UTC — fix-2 (brief docs/dev/briefs/fix-2.md; lead's list C and E)
- Task 1 (7a17b81): Exercises list ORDER and session-info NAMES with Conversation after Voices; Home's index says
  "{n} by name" from the Exercises list (nine); answerbox intro for Conversation: one line per question.
- C (7f45efc): ES.ui.fmt.level (Results, the game's news and cards) reads a value past a delivery limit
  (ES.engine.limits.hardAny) as that limit, "(top)": the long-term player's 1.0 Crowd −6 dB shows "0 dB (top)".
- E (a703ce5): css/screens.css .tb-title no longer shrinks (max-width calc(100% − 72px)); the level gives way first
  (dial name, then its value's start). All names whole at 360/390 px with and without the Note button; tutorial:
  .tut-count whole, its title takes the rest; own-voices practice splits "level" from its value.
- tests/e2e/shell_fix2.py 33/33 (C and E). layout 549/549, m4 75/75, playtest 13/13, round2 42/42.

## 2026-12-04 01:12 UTC — fix3-core started (brief docs/dev/briefs/fix3-core.md; resumable notes)
Plan, in order: (1) H1 packs: js/engine/packs.js gets one table of target needs beyond data/packs.js tags
(conversation → beds, …), clipsOf(spec)/packsOf(specs) (a complete walk incl. live seats and target.clips); the gate
(js/ui/packgate.js) unions set.plan.clipPacks (fix3-game's shape, relayed 01:12) and reads plan.packs 'all' as phase
null; tests/unit/engine-packs.test.mjs checks reach with a fake ES.core.loader (strict part needs fix3-items' filter:
incidental draws use ES.core.loader.present at draw time); tests/e2e/shell_packs.py counts every pack loaded after a
set's first trial starts. (2) M1 storage budget (store-merge caps, slimmer v2 row, NEAR_FULL_CHARS, the year test).
(3) L1 SW pause (needs sw.js: asked the lead), L2 listen-block specs in the snapshot (flow.js is fix3-engine's: the
snapshot's KEEP list), L6 pwa.test --release, L7 migration that throws.
Probes (scratch, /tmp/fix3core, not committed): planner 3 players × 21 days — trials reading a pack the gate did not
load: Conversation 376/376, Far 900/900, Echo 363/364, Crowd 814/1032, Voices 246/508, Strange 378/1176, Seek 30/162
(+ seats, not walked by flow.clipsOf), Repair 0/772; first-day sets 0.

## 2026-12-04 01:15 UTC — fix3-ui: plan (intent, written before the code; brief docs/dev/briefs/fix3-ui.md)
Builder fix3-ui: shell, js/ex/**, js/lab/**, js/engine/items/seek.js, tools/build-{index,licences,single}.mjs,
licences/ (new). Inputs: FRESH-A-11, FRESH-B-11 (not Conversation content), RV11-claims C11-03/05/06/07/08/10,
RV11-code L5, RV11-stimuli S11-04, RV11-a11y (lead 01:20: M1–M5 and the Lows in my paths), fix3-core (01:31: Seek's
incidental draws only from loaded packs, at draw time). Order of work (commit after each; resume from the first open):
1. Tutorial runner (js/ui/tutorial.js): per-step tries (default 3), a partly-right answer moves on, retries say
   "Another one" and never reuse an item shown in this run (kit RECENT keyed per run, not the last 5), Discord link
   ≥ 44 px, "I didn't catch it"/New chip/desktop 1–4 keys explained at first sight. Far: 2 practice steps, shorter end
   caption. Conversation: shorter example and captions. Voices: first pair far apart in pitch. Repair: wording per
   fix3-items' new shape (ask the lead). Echo "Which name did you hear?".
2. Answer box: selected key filled + tick, "Your answers:" filled at the first tap; typed hedge note (fix3-engine);
   a11y M3 (typing layout while focus is in the answer box), L2 (focus after extra keys), L4 (typed marks announced).
3. Trial view: L9/M5 (wait after a right answer; short live verdict; no speech over sounds), L1 (spaces between
   paragraphs), M1 (condition in the heading and the announcement), M2 (label wraps / run text short), M4 (extras
   hidden in sideways feedback), set summary marks labelled.
4. Seek: an example step before the first timed board, how a board ends, time bar while tracing, Hear the voice
   playing state, "paths turn", practice not counted as trial 1, pause sheet = header, mouse/keyboard wording, mouse
   drag after keys; seek.js: progress only inside the band + honest text; loaded-pack draws (fix3-core).
5. Home/Exercises reach, "1 of 40" explained. 6. Lab M3/M4/Lows, C11-07. 7. Texts C11-03/05/06/08/10, jargon,
   headers at 360/390. 8. Licences (S11-04). 9. L5 logged n/correct. 10. Screenshots, suites, notes.

## 2026-12-04 01:46 UTC — fix3-core: H1, L1, L2, L6 done (M1, L7 next)
- H1 (d7e8554 + this commit): js/engine/packs.js TARGETS (conversation: beds, natural; far, seek: natural) from the
  second day, clipsOf/packsOf; js/ui/packgate.js unions clipPacks (fixed sets) or the packs of plan.make's trials;
  js/core/loader.js emits 'pack:start'. Incidental draws: fix3-items' packOk/fromPacks (d49cee2), Seek's (7d95f35).
  tests/unit/engine-packs (every exercise × phase: flow, listen-only, make, exposure, tutorials, Trace with a loader
  that holds only first ∪ packsNeeded: 0 clips outside), core.packgate. tests/e2e/shell_packs.py part 7 (midset;
  run alone: `tools/with-browser.sh python3 tests/e2e/shell_packs.py --part=midset`, ~4.5 min): returning player,
  8 exercises + Daily minute + yardstick, packs held 0.4 s, no worker: loads that start inside a set before (07caae4,
  same test in a scratch worktree) 4 of 13 (far, cast, repair at Crowd's first trial, echo at its third); now 0 of 10.
- L1: sw.js fill takes no new file after {type:'pause'} and answers paused; pwa.js pauses on route/lab:run/trial:done
  when not free and asks again when free (state: paused, pauses, resumed). tests/e2e/pwa.py 67/67 (L1: 2 of 13 lazy
  packs before the set, none during it, completed after).
- L2: flow.js keeps blockSpecs (fix3-engine ce47e15); tests/unit/core.session-store.test.mjs: same 8-item block after
  a save/load/rebuild/resume. L6: `node tests/unit/run.mjs --release` (run.mjs ignores -- flags as filters) fails on a
  stale sw.js; without it a warning.
- 2026-12-04 01:54 UTC — fix3-ui status: committed 7d95f35 (Seek engine), d524d9c (tasks 1–8 main work). Done since: toast.clear on set
  start (P11), Today "40 of 40 (+8)" (P10), Results "Played:" levels and minutes only in playtest (P13, P14), no Today
  card after fixed sets (P20), listen block "Skip the rest" (P15), bar value fallbacks, shorter extra-key tips. Open:
  run shell/ex_a/ex_b/lab suites and fix; desktop + 360 screenshots of Seek, Lab, Credits; final notes per file.

## 2026-12-04 02:36 UTC — fix3-ui: done (brief docs/dev/briefs/fix3-ui.md; commits 7d95f35 d524d9c d11ca4d 2acd15b e430b2c eeaf453)
- Tutorial runner (js/ui/tutorial.js): step.tries (default 3), a partly right answer moves on (step.partOk), retries say
  "Try a new one" and "A new one." (the kit remembers a whole run: never words just shown), step.textFor(trial), kind
  'show' (an exercise's own example: Seek), Chimera link a 44 px target (.chimera-tap; footer too), click/pick wording
  with a mouse.
- Trials (answer.js, answerbox.js, trialview.js, trialcue.js, play.js): a picked key is filled and "Your answers: lamp ·
  …" echoes picks (desktop: "keys 1–4, top row first"); extra keys explained once (profile.cards x-again, x-notthere)
  and keep focus (aria-disabled); typing layout holds while focus is in the answer box; hedge note on typed slots;
  live region: short verdict + typed counts; the condition in the hidden heading and the "Answer now" announcement;
  condition label wraps, "Condition:" hidden word, "New" only on a change, explained once (cue-new); a right answer
  moves on after 2–5 s (1.2 s + 0.22 s a word), a tap holds it, Settings "Wait for me after each answer" (waitNext);
  sideways: extras hidden in feedback, typing drops the picture column; viewport interactive-widget=resizes-content.
- Play bar: dial names that do not fit step aside, values fall back to after the last comma or the first number;
  Path keeps its step; practice boards (api.practice) are not trial 1; dots, heading and Pause agree (onScreen).
- Home "Play one exercise"; Exercises jump chips; Today explains its counts and stops at the amount (+n); Results
  "Played:" levels, labelled trial marks, minutes only in playtest builds, no Today card after fixed sets; toasts
  cleared at a set's start; listen-only "Skip the rest"; About, Results, widgets texts (C11-05, C11-06, C11-10);
  storage banner for a record kept un-migrated (fix3-core L7); licences/ + build-licences (S11-04); session log n and
  correct = scored trials (L5); harness knows three browser slots.
- Tests: unit 30 new (ex-seek-fix3 3, ex-fix3 5, lab-fix3 3; exa-views updated); shell_fix3.py (new, 30 checks).
  Browser: shell 1,212/1,220 then the 8 updated checks 366/366 on rerun (m0, m12, m4, round1, round2, fix3); ex_a
  tutorial 66/66 and --miss 74/74; ex_a_layout 35/35; ex_b_tutorial (seek) 26/26 and --miss 29/29; ex_b_trace 44/44,
  ex_b_layout 99/99, map 15/15, own 21/21, sound 12/12, crowd 17/17; ex_conv 38/38.
- Open: tests/unit/engine-conv-view.test.mjs:19 expects the five-step Conversation tutorial (now four; requests);
  FRESH-B M6/FRESH-A L14 (a set ended after one trial counts as a session: the shared definition in widgets, the
  planner and the game); engine condition names ("Level difference", "Other-language model"), FRESH-A L13 (a word in
  both rows, Strange generator), packgate's L2/L3 (fix3-core).
- 2026-12-04 02:54 UTC — fix3-ui follow-ups: 71c09e8 (widgets.counts uses ES.game.rhythm.sitting for real sessions: FRESH-B M6, P18;
  recOf keeps memoryPossible: R14 c), fix3-core L7 banner (2acd15b). Seek R14 search code (d11ca4d) waits for the
  crossed call-sign data (today's data: 0 crossed voices) for its full check. Browser after the last changes: shell
  fix1 9/9, session 80/80, fix3 30/30, round2 42/42, ui 32/32; lab 171/171; ex_conv 38/38. Unit 486/487 (the one:
  engine-core-plan's planner test, fix3-engine's in-progress planner).

## 2026-12-04 03:02 UTC — fix3-core done (H1, M1, L1, L2, L6, L7; commits d7e8554, 04c3fe9, f09a3b6, 76d8440 and this one)
- M1 budget (js/core/store-merge.js, store-schema.js, store.js; js/engine/migrate.js): BUDGET_CHARS 2.2 M =
  NEAR_FULL_CHARS (status().budget); log 700 K (100 whole sessions; beyond them each exercise's 16 newest sets stay
  whole for the plateau window, the rest as summaries; oldest summaries dropped past the cap); trial rows 600 K
  (3,000 rows, newest 150 K whole, older ones ES.engine.features.slim: no clip/voice/masker strings, trailing nulls
  trimmed); masker column = kinds and shares of the noise mix; learner caps: conf 400 words written last (merge keeps
  the saving side's order), bedx drops recordings unheard for over two weeks; playtest lists capped by characters.
  tests/unit/core.budget.test.mjs: 14 real days + the rest of a year (learner maps at their caps, game, weekly Lab,
  diary, playtest, session record) against a 2.5 M quota: peak 1.76 M, 2,729 writes, none failed, 3,000 rows and a
  year of sessions kept.
- L7: a migration step that throws keeps the record at its old version (repaired in memory, never written back);
  status lastError 'migrate', migrate:[keys]; export carries it; such an import is refused ('migrate').
- shell_packs.py first-session limit now 3.6 MB (measured 3.40 MB on the wire, 6.90 MB of files).
- Runs: unit 473/475 on the shared tree at 02:50 UTC (the 2: engine-core-plan, game-fix3, other builders' work in
  progress; both pass alone now), my files 165/165; browser --only=shell 1,251/1,251 (3 expected 404 warnings from
  the failed-pack part); pwa.py 67/67; shell_packs --part=midset: 0 loads inside sets (07caae4: 4 of 13).
- Open: requests 02:24 UTC to fix3-engine (answers.js: move a re-noted confusion to the end; engine-follow:115 and
  TARGETS) and fix3-ui (a plain line for lastError 'migrate'); the Lab record grows ~0.22 M a year at weekly 4-probe
  check-ins (runs' trials feed the RT trend and item avoidance: no store-side slimming); sw.js precache needs the
  release rebuild (worker code changed for L1).

## 2026-12-04 08:24 UTC — fix4-ui: plan (intent, written before the code; brief docs/dev/briefs/fix4-ui.md)
Builder fix4-ui: shell, js/ex/**, js/lab/**, js/game/**, js/engine/items/seek.js, tests (core, lab, ui, ex, game, e2e).
Inputs: docs/dev/reviews/RV11b-claims.md (C1–C4, C6–C14; C5 README is the guide builder's), fresh player C
(/tmp/rv11b-freshC/FRESH-C.md findings 1–14; driver /tmp/rv11b-freshC/driver.py). Order (commit after each; resume
from the first open one; per-task notes below as they land):
1. C1 Far feedback from meta.acoustics.drrDb (voice louder / about as loud / echo louder by N dB; "much" only ≤ −6).
2. FRESH-C 1 phone reload freeze after "Finish session": reproduce with the driver (phone profile), find the cause.
3. Repair: texts follow the pack phase the trials are drawn in (day 1 = call-sign phrases from 'first' packs, later
   days = sentences; view's sentences() ran outside the phase), card and bet too; C2 six-option Help wording.
4. Seek: "Show the path" says it ends the board (or a true hint on practice); Help opens on the game being played;
   result header trial number (FRESH-C 2, 4, 12).
5. Today card (C3, FRESH-C 7), week ring "0 sessions" (6), welcome-back room gift (C4), game texts C6–C11, C14,
   answerbox tip C12, Lab C13.
6. Layout: Far diagram labels (8), phone tutorial header (9), Note tab overlap (10), light-welcome link height (11),
   tutorial Skip confirmation (13), Exercises sticky header (14); tutorial practice not repeating the example (5).
7. Screenshots 360×640, 390×844, desktop for every changed screen; unit + browser suites; notes; report.
- 09:20 UTC — task 1 done (43e2542): Far's echo line from meta.acoustics.drrDb (tests/unit/ex-fix4).
- 09:20 UTC — task 2 (FRESH-C 1) found and fixed: not the session, not the store. Reproduced with /tmp/fix4ui/freeze.py
  (phone and desktop, headless shell and full Chromium new headless; mid-set reloads too): a reload freezes in runs
  where the HRTF warm-up's offline render got stuck in Chromium (hrtfOk false 2/2 frozen; hrtfOk true 0/16 frozen;
  warm-up off 0/8). gdb on a frozen renderer: main thread in pthread_join on an OfflineAudioRender thread, the HRTF
  database loader and a second render thread blocked on one mutex, 0 % CPU. js/ui/sound.js: the HRIR warm-up only
  with headphones on (others: the DSP half), and for headphone players the HRTF data preloaded (panner in a small
  offline context that never renders, at app:ready or when headphones go on) ≥ 700 ms before ES.audio.warm().
  After: 10/10 speaker runs and 10/10 headphone runs (hrtfOk true) reload fine under CPU load; bare page 5/30 stuck
  → 0/30 with the preload. tests/unit/ui-sound (3). Request to the audio owner for render-native.js (requests.md).
- 09:40 UTC — task 5/6 shell texts and layout: Today's example uses a trial-counted row, or says "N Conversation
  trials, each counted as 2" (RV11b-C3, FRESH-C 7), and its lead says the plan rotates and any exercise can be played;
  the week card says why sessions with answers did not count (FRESH-C 6: a set played at least halfway; fixed sets
  apart); "Not there" tip (C12); ring labels drawn above the room outline with a halo, 8.5 units (FRESH-C 8);
  tutorial header stacks title and count under 560 px (9); Skip asks first ("Skip the tutorial?", Back / Skip it;
  harness.skip_tutorial; 13); the floating Note keeps a clear right gutter (pt-note) and the bar's pencil is 44 px
  (10); light welcome and invitation links are 44 px targets (11); Exercises header sticky (14).
- 09:58 UTC — resume note (session restarted at ~09:57): all tasks coded and committed through 68f0feb;
  open: tests/e2e/shell_fix4.py extended (today/exercises at 360 and desktop, Crowd prompt, Credits AIR notice) not yet
  run; full browser suites running (shell, ex_a, then ex_b; outputs /tmp/fix4ui/e2e-*.out); full unit run to redo
  (/tmp/fix4ui/unit-all.out); shell_fix2's value-width check relaxed for short whole values (in 68f0feb).
- 10:02 UTC — RV11b-code H2b text: js/ui/session.js failKind tells a sound that could not load or prepare
  ('sounds') from the app's own error ('error': a generator throw, or a render that threw for another reason) and an
  interruption ('voided'); Results says "Earshot could not make its trials (an error in the app, not your connection or
  device)" for 'error'. tests/unit/ui-sound (4).
- 10:25 UTC — browser runs: full --only=shell 1,299/1,313 at 09:48 (failures were checks that the round's
  own or other builders' changes outdated); fixed tests and reruns: shell_fix2 33/33, shell_fix4 94/94 (extended: Today
  and Exercises at 360 and desktop, Crowd prompt, Credits AIR), shell_m4 73/73 (Echo's easiest message asks one question
  since R14: one typed line; six options for a returning player, since a first day's packs hold four numbers),
  shell_round1 117/117 (seven notices), shell_round2 44/44 (a simulated pack failure says sounds; an app error says the
  app's), shell_packs returning 15/15 (expects the packs the gate names) and fresh_sets 32/32 (Voices on a first day:
  no load at all; returning: beds, cast, words2 before the set, none inside it). ex_a 3/3 and ex_b 7/7 suites passed.
  Unit 512/512 (full run).
- 10:26 UTC — fix4-engine's H2b tags (flow.errorKind 'code' | 'material') reach the set's end: 'error' and 'material'
  texts in Results; Settings' Path line says Conversation plays at the edge. tests/unit/ui-sound (4).
- 10:40 UTC — fix4-ui done (commits 43e2542 … 3ed0a71). Final runs: unit 516/516 (full); browser --only=shell
  1,299/1,313 at 09:48, then every failing or changed suite rerun green (fix2 33, fix4 94, m4 73, round1 117, round2 44,
  session 80, ui 32, packs returning 15 and fresh_sets 32); ex_a 3/3, ex_b 7/7, lab 171/171, game 213/213. Open for
  others: render-native.js's own HRTF preload (audio owner, requests 09:20); guide texts (requests 09:50).
