# Progress: lab — probes, statistics, exports (resumable notes; newest at the bottom; times UTC)

## 2026-11-26 17:43 UTC — plan (intent, written before the code)
Owned: js/lab/**, tests/unit/lab*, tests/e2e/lab_*.py, tests/fixtures/lab-*.js, this file.

Files (classic scripts on ES.lab; pure logic loads in Node; each ≤ ~400 lines; order pinned in js/lab/load-order.txt):
- `stats.js` (pure): logistic psychometric model with guess/lapse, grid posteriors (threshold × slope), staircase
  summaries, the trend model (Bayesian linear regression: level + weekly slope + practice term with a literature
  prior, noise scale on a grid, mixture posterior), gain ± 90 % interval, smallest detectable change, verdicts.
- `procedures.js` (pure): Bayesian adaptive word-scored track (matrix-style), 1-up/1-down 2 dB staircase (digits:
  SRT = mean of trials 5–25), binary Bayesian track (two voices), distance ladder (rooms, log2 distance), fixed-level
  scoring with an adaptation slope (new voice), question scoring (story), rating scales (diary).
- `materials.js` (pure): index over ES.data that takes only probe-set voices, clips, beds and rooms; availability.
- `probes.js` + `probes-more.js` (pure): ES.lab.probes[id] = {id, name, distance, minutes, core, unit, better,
  available(), make(form, rng, opts) → run {next(), record(trial, resp), progress(), finish()}}; ids match the
  engine's PROBE_MAP: matrix, digits, twovoices, rooms, newvoice, story, diary.
- `schedule.js` (pure): baseline (practice + 2 measured runs per core probe, one block a day over 3–5 days, after
  training) then a weekly check-in (~8 min, rotating); retention check after a break; never blocks training.
- `records.js` (pure-ish): run records in store key `lab`, normalisation of older run shapes, weakest probe for
  Focus mode (ES.lab.context()).
- `export.js` (pure parts): JSON backup (store.exportAll), CSV (runs, sessions), pooled community format (no name
  unless the nickname box is ticked; no user agent, language or time zone unless switched on; relative days only),
  import of every older shape (backup fv 1, bare records, localStorage dumps), damaged files handled.
- `hpcheck.js`: anti-phase headphone check (generic method after Woods et al. 2017; own synthesised tones),
  6 trials, pass ≥ 5/6; manual override with a note; writes profile.settings.headphones/hpCheck.
- UI: `style.js` (injected CSS on tokens), `widgets.js` (matrix grid, keypad, choice list), `runner.js` (probe
  runner: intro → trials without feedback → saved estimate), `charts.js` (trend chart with interval band),
  `screen-lab.js` (lab: due block, headphones, trends, data), `screen-report.js` (report per probe),
  `screen-diary.js` (diary week form + event check-ins), `export-ui.js` (download → copy box, Chimera invite).
Tests: tests/unit/lab-*.test.mjs (stats, procedures, schedule, materials disjointness, export/import round trips,
damaged files, the simulation with reported rates); tests/e2e/lab_*.py (every probe end to end on fixtures,
360×640 fit, light/dark phone/desktop screenshots, exports with downloads blocked, import).
Fixtures: tests/fixtures/lab-data.js (probe materials with the schema requested from stimuli in requests.md),
tests/fixtures/lab-audio.js (short synthetic clips for e2e, built by tests/e2e/lab_fixture_build.py).

## 2026-11-26 18:30 UTC — pure layer done and committed; UI written; browser tests queued on the lock
Committed (cc3144f, 19ce01e): stats, materials, procedures, probes, probes-more, schedule, records, export, hpcheck,
unit tests (tests/unit/lab-core|lab-plan|lab-export|lab-sim.test.mjs: 28 tests pass), lab-data fixture, simulation
(tests/unit/lab-simlib.mjs, report: `node tests/unit/lab-simreport.mjs 400`).
Written since (uncommitted until the e2e run passes): style.js (injected CSS on tokens), widgets.js, charts.js,
runner.js (screen 'probe'), export-ui.js, screen-lab.js ('lab' + ES.lab.homeCard/afterSession), screen-report.js
('report'), screen-diary.js ('diary' + ES.lab.logEvent for Missions), tests/e2e/lab_common.py, lab_e2e.py,
lab_fixture_build.py → tests/fixtures/lab-audio.js.

Design decisions (for the lead's DECISIONS.md; each cheap to change, all in one place per probe in probes*.js):
- Probe parameters: Matrix 20 sentences, grid θ −22…12 dB × slope 0.08–0.26/dB × lapse, guess 0.1, untempered word
  scoring (simulation: reported run SD 0.53 vs true 0.51 dB), sweet points F = 0.7 / 0.5 alternating, first sentence
  +8 dB above the prior. Digits 24 triplets, 1-up/1-down 2 dB, SRT = mean of trials 5–25, SD from a grid fit
  (0.80 reported vs 0.79 true). Two voices 24 trials, 6-AFC keyword, fixed target talker per run with a preview,
  two same-sex maskers. Rooms 12 matrix sentences, log2 distance 0.5–17 m in a held-out 'large' room (rt60 1.4 s,
  seed 10007, levels 'source', room noise −12 dB re the talker at 1 m), stats in dB* (6.02 per doubling), shown
  in metres. New voice 16 tone-vocoded (6 bands) matrix sentences from the two spare probe voices. Story: one
  passage at +3 dB SNR in the probe café bed, 5 questions (4 options) + effort 1–5. Diary: 5 original items, 1–5
  plus "did not happen"; it has no practice run (self-report, not a test).
- Trend priors (literature, R4 table B): practice deficit at the first measured run c0/sd = Matrix 0.5/0.4 dB,
  Digits 0.3/0.4, Two voices 0.8/0.8, Rooms 1.5/1.5 dB*, New voice 8/6 points, Story 5/8, decay 0.35 per run;
  extra day-to-day SD (σx) 0.3 / 0.4 / 0.8 dB …; slope prior N(0, 1 per week); noise scale on a grid with a
  scaled inverse-χ²(6) prior. Literature σw for the displayed 2.77 × σ / √k: Matrix 0.6, Digits 0.9, Two voices 1.8.
- Verdicts: clear = gain ≥ 1.96 × its posterior SD (the detectable change; with k runs averaged before and after
  this is 2.77 × σ / √k) and the 90 % interval above 0; likely = P(gain > 0) ≥ 0.9; below baseline = the mirror of
  clear; otherwise not yet clear. No verdict before a measured run ≥ 5 days after the baseline.
- Schedule: five baseline blocks (one a day, after the first session): M·D practice | M D measured + TV practice |
  M D TV measured | TV measured + Rooms, New voice practice | Rooms, New voice measured + Story practice + Diary.
  Weekly (≥ 6.5 days after the last): Matrix + Two voices + rotating (Digits → Rooms → New voice → Story) + Diary,
  ≈ 8–9 min; retention check after ≥ 14 days away. Lead decision 2026-11-26: while the Matrix verdict is not clear,
  for at most the first 8 check-ins, a check-in holds a second Matrix run (≈ 11–12 min, shown as such); after a clear
  verdict or check-in 8 the second run is an optional extra.
- Provisional references for Focus mode's "weakest" (not norms): Matrix −6 ± 2 dB, Digits −9 ± 2, Two voices −2 ± 3,
  Rooms 14 ± 5 dB*, New voice 60 ± 15 %, Story 70 ± 15 %; the player's own pick in the Lab wins.
- Headphone check: own 200 Hz tones, 1 s, 100 ms ramps, 0.5 s gaps, quiet tone −6 dB, RMS −20 dBFS, 6 rounds,
  pass ≥ 5 (chance 13/729); writes profile.settings.headphones + hpCheck {at, result, score, note, ver 'ap-1'}.
- Chart colour: one series hue validated with the dataviz checks: light #2A56CF, dark #6F8EF0 (the dark token
  #86A6FF fails the lightness band for marks); status colours only on verdict chips with ✓ / ! glyphs + text.

Simulation (real probe code and schedule; listener model in lab-simlib.mjs; n = 300 for the default Matrix rows,
400 for one-run Matrix rows, 300 for Digits and Two voices). Matrix "default" = the Lab's schedule after the lead's
decision (two runs per check-in while not clear, ≤ 8 check-ins); "one run" = one run per check-in (after week 8).
| probe | true gain | shape | clear at check-in 1–4 | ever clear by 4 | likely or clear at 4 | 90 % covers | run SD true / reported |
|---|---|---|---|---|---|---|---|
| matrix, default | 1.5 dB | ramp | 1 · 16 · 41 · 75 % | 79 % | 91 % | 91 % | 0.50 / 0.53 dB |
| matrix, default | 1.5 dB | exp (τ 10 d) | 9 · 35 · 55 · 62 % | 80 % | 88 % | 93 % | 0.50 / 0.53 dB |
| matrix, default | 1.5 dB | step | 39 · 44 · 43 · 36 % | 76 % | 74 % | 89 % | 0.50 / 0.53 dB |
| matrix, default | 0 dB | — | 0 · 1 · 1 · 1 % | 2 % | 8 % | 95 % | 0.51 / 0.53 dB |
| matrix, one run | 1.5 dB | ramp | 1 · 6 · 26 · 52 % | 56 % | 80 % | 96 % | 0.51 / 0.54 dB |
| matrix, one run | 1.5 dB | exp (τ 10 d) | 2 · 23 · 39 · 51 % | 63 % | 82 % | 96 % | 0.50 / 0.53 dB |
| matrix, one run | 1.5 dB | step | 13 · 36 · 40 · 33 % | 64 % | 72 % | 96 % | 0.50 / 0.53 dB |
| matrix, one run | 0 dB | — | 0 · 0 · 1 · 1 % | 2 % | 8 % | 95 % | 0.51 / 0.53 dB |
| digits | 1.5 dB | ramp | 0 · 6 · 17 · 34 % | 41 % | 67 % | 93 % | 0.79 / 0.80 dB |
| digits | 0 dB | — | 0 · 2 · 2 · 3 % | 5 % | 12 % | 92 % | 0.77 / 0.80 dB |
| two voices | 1.5 dB | ramp | 0 · 0 · 0 · 0 % | 0 % | 4 % | 99 % | 1.93 / 2.73 dB |
| two voices | 0 dB | — | 0 % | 0 % | 2 % | 100 % | 1.93 / 2.73 dB |
Reading: with the default schedule a true 1.5 dB Matrix gain reads "clear" by the 4th weekly check-in for 79 % of
simulated players (76–80 % across gain shapes; "likely or clear" 91 %), and a zero gain reads clear for 2 %. One run
per check-in would give 56 %. Players average 10–11 Matrix runs by check-in 4 (doubling stops once the verdict is
clear). Digits needs larger gains or more weeks; Two voices (σ ≈ 1.9 dB, like published speech-on-speech tests)
detects only gains of ~5 dB within 4 weeks and serves longer trends and pooled data. Reproduce: `node
tests/unit/lab-simreport.mjs 300` (≈ 10 min).

## 2026-11-26 19:10 UTC — done (brief complete); how to resume
Status: every probe runs end to end on fixtures (unit: all seven through make/next/record/finish; browser: all seven
through the real screens with real rendering); statistics and simulation checks pass; exports and imports round-trip;
31 unit tests and 93 browser checks pass (after the lead's decision below). In the real app without probe materials the Lab says so per probe
("later build") and offers only the diary (schedule phase 'waiting').
Commands:
- Unit: `node tests/unit/run.mjs lab` (≈ 30 s; LAB_SIM_N=200 for a bigger simulation inside the test).
- Simulation rates: `node tests/unit/lab-simreport.mjs 400 matrix,digits,twovoices` (≈ 6 min; table above).
- Browser: `tools/with-browser.sh python3 tests/e2e/lab_e2e.py [overview baseline probes fit hpcheck export report diary blocked]`
  (≈ 2.5 min; screenshots in tests/out/lab/). Audio fixture: `python3 tests/e2e/lab_fixture_build.py`.
Public API: ES.lab.{probes, probeOrder, schedule, stats, procedures, materials, records, exporter (json, csv, pooled,
importJson, showValue, showGain), exportUi (open, importSheet, deliver), hpcheck.open/status, runner.start(items, kind),
context(), forPlanner(), weakest(), homeCard(), afterSession(el), logEvent(ev), diaryOptions}; screens lab, probe,
report, diary; hooks emitted: lab:run, hpcheck, export; listens to results:done.
Open (other owners; see requests.md): shell — Settings › Headphone check should call ES.lab.hpcheck.open(); Home
could append ES.lab.homeCard(); emit results:done on the session-done screen. Stimuli — probe materials (probe
voices with matrix words, recorded digit talkers, two-voices sentences + labels, story clips + probe café bed); the
Lab picks them up with no code change (materials.js reads the requested shapes; story answers by index work).
Lead decided (2026-11-26): the second Matrix run is part of each check-in while the Matrix verdict is not clear, for
at most the first 8 check-ins (schedule.js DOUBLE_WEEKS; due card says ≈ 11–12 min); see the list at the end. Exercise views/Missions may log diary events via ES.lab.logEvent.

## Decisions for the lead to log (DECISIONS.md; times UTC)
- 2026-11-26 Probe ids follow the engine's PROBE_MAP (matrix, digits, twovoices, rooms, newvoice, story, diary). Reason: Focus mode reads them.
- 2026-11-26 Matrix: 20 sentences, Bayesian track on threshold × slope × lapse, untempered word scoring, sweet points F 0.7/0.5. Reason: simulation shows reported run SD 0.53 vs true 0.51 dB (calibrated), near BPACE precision.
- 2026-11-26 Rooms, New voice and Matrix share the matrix vocabulary; Rooms adapts log2 distance in a held-out hall (seed 10007, rt60 1.4 s, levels 'source', noise −12 dB at 1 m) and is kept in dB* (6.02 per doubling), shown in metres. Reason: one closed-set material across three conditions, word scoring everywhere.
- 2026-11-26 New voice = tone-vocoded (6 bands) matrix sentences from the two spare probe voices; the engine trains noise carriers only. Reason: a never-trained degradation family.
- 2026-11-26 Two voices: fixed target talker per run with a preview, two same-sex maskers, 24 trials, 6-choice keyword. Reason: informational masking with a known voice; σ ≈ 1.9 dB accepted (longer trends, pooled data).
- 2026-11-26 Trend = Bayesian linear model (level, slope per week, practice term with literature priors, noise scale with a scaled inverse-χ²(6) prior); clear = gain ≥ 1.96 × its SD with the 90 % interval above 0; likely = P(gain > 0) ≥ 0.9; no verdict before a measured run ≥ 5 days after the baseline. Reason: the brief's verdicts; reduces to 2.77 × σ / √k for k runs before and after.
- 2026-11-26 Schedule: 5 baseline blocks (one a day, after the first session; core probes Matrix, Digits, Two voices get practice + 2 measured, the others practice + 1), then weekly Matrix + Two voices + rotating probe + Diary; retention check after ≥ 14 days away; never blocks training. Reason: brief; ≈ 8–9 min weeks.
- 2026-11-26 (lead) While the Matrix verdict is not clear, for at most the first 8 check-ins, a check-in holds a second Matrix run (≈ 11–12 min, said on the card); afterwards optional. Reason: 79 % vs 56 % detection of a 1.5 dB gain by check-in 4 at an unchanged 2 % false rate.
- 2026-11-26 Diary has no practice run and uses 1–5 plus "did not happen" on five original items. Reason: self-report, not a test; relevance screening as in established instruments, without copying their items.
- 2026-11-26 Focus mode's "weakest" probe = the player's pick, else the lowest against provisional references (Matrix −6 ± 2 dB, Digits −9 ± 2, Two voices −2 ± 3, Rooms 14 ± 5 dB*, New voice 60 ± 15 %, Story 70 ± 15 %), labelled provisional, never called norms. Reason: units differ across probes; no norms exist for our materials.
- 2026-11-26 Headphone check: own 200 Hz tones, anti-phase method, 6 rounds, pass ≥ 5 (chance 1.8 %), manual override with a note; owned by the Lab. Reason: lab brief; generic published method.
- 2026-11-26 Pooled export: random pooling id, relative days and weeks, no record ids or absolute times, nickname and device facts only when ticked; trial-level arrays included for item calibration. Reason: privacy rules; pooled data must allow item-difficulty work.
- 2026-11-26 Lab chart series colour: light #2A56CF, dark #6F8EF0 (validated; the dark token #86A6FF fails the lightness band for marks). Reason: dataviz checks.
- 2026-11-26 (fix round 2, RV P10) The Lab speaks plain words with the same numbers: "likely range" (the 90 % interval), "give or take" (one SD), reach tags "close to training / a step from training / far from training / everyday life" (probe field `reach`; `distance` near/mid/far stays in data and exports), "our starting guesses" (the provisional references). Unit symbols keep a no-break space on screens (shell's RV P13); CSV cells get plain spaces. Reason: players read the Lab.

## 2026-11-26 20:25 UTC — fix round 1 (docs/dev/reviews/FIX-ROUND-1.md; rulings binding)
- H2 fixed (js/lab/runner.js): a sound that did not play (no audio, suspended or interrupted context, play timed out,
  play threw) never opens the answer panel, is never scored and never saved; the trial waits behind "The sound didn't
  play" + "Tap to try again" (the tap re-unlocks audio, then plays the same never-heard sound). The context is resumed
  before playing when possible. Test: tests/e2e/lab_e2e.py fixround (H2 checks).
- M7 fixed (runner + probes): after a pause the sound replays at most once per trial (only pauses after > 0.5 s of
  playback count); a second pause while it plays voids the trial uncharged, and the next trial keeps the procedure's
  level with new items (run.redraw(); Story moves to the next passage); after 3 voided trials the run ends unsaved.
  Tests: lab-core "M7: a redraw keeps the level…", e2e fixround (M7 checks).
- M9 fixed (js/lab/export.js): before anything is written, every record must pass the store schema without repairs and
  nested checks (learner recent/edge/cond/path/plat/cast, lab runs, diary weeks and moments); any damaged value refuses
  the whole file ("That file is damaged, so nothing was changed (…)"). Tests: lab-export "M9: …" (the review's four
  failing cases + more) and the updated damaged-file test.
- C07 fixed: New voice copy per R2 §1.0 (tone-vocoded starts near floor, ~15 sentences to half its gain) and distance
  'mid' (partial carrier transfer, R2 §1.1); bands stay a one-line constant (probes-more.js fx.bands) to retune if
  playtests show a floor. C13 fixed: Story gets practice + 1 measured run in the baseline (blocks 4–5), like the other
  non-core probes. C14 fixed ("in new combinations every time"). C15 fixed ("usually tells headphones from a speaker
  (some speakers pass, some headphones fail)"; "Sounds like headphones (5/6)"). C20 fixed (Rooms, New voice, Story,
  Diary say "our working estimate … your own runs refine it"; probe field sigmaSource). C34 fixed (Rooms noise in
  direct sound and distance factors, no "dB*"). C38 fixed ("reads clear sooner (in our simulations about 8 in 10 times
  by the fourth check-in, against 6 in 10 with one run)"). "About 1 minutes" fixed (plural). Tests: lab-plan copy test,
  e2e fixround copy checks, hpcheck result text.
- L3 fixed (hidden tab while the sound is prepared pauses the run); L7 fixed (renders time out after 15 s → retry).
  Tests: e2e fixround L3, L7.
- Also found and fixed: a timer from an ended run could advance the next run's first trial (the cause of a flaky M7
  check). Runner timers are now bound to their run. Test: e2e fixround "a stale timer …" (fails without the guard).
- L5 (store reports a key as unsaved when another key fails) is the shell's (js/core/store.js); the Lab's result panel
  reads store.update's return and becomes correct with that fix.
- Unit tests now take the core store files from tools/build-index.mjs (tests/unit/lab-scripts.mjs), so the shell's new
  js/core/store-merge.js loads automatically. Status: 34 unit tests pass; Lab browser suite green (every suite run
  after the fixes; weekly preset updated for C13).

## 2026-11-26 23:59 UTC — fix round 2 (RV-stimuli ST-06/07/14, RV-play-a11y P10, FRESH-A Lab section)
- Story copy (ST-14): passages last 33–40 s in the restaurant scene, not a minute in a café. probes-more.js header,
  short ("A short story (about 40 seconds) in a busy restaurant, then five questions."), measures; the runner says
  "about N seconds" from the clip's real length (35 or 40 with the current stories).
- P10 plain language: verdicts and figure hint say "likely range", run results and tooltips "give or take", the noise
  paragraph "results of tests like this one typically vary by about X from run to run"; eyebrows and cards show the
  reach tag instead of NEAR/MID/FAR; Focus copy and the planner reason say "our starting guesses"; the extra Matrix run
  "narrows the likely range". Tests: e2e round2 (no jargon on overview, three reports, tooltip, table; tags; Story copy).
- Test aid (test builds with ?captions=1 only, same rule as trialview showCaption): after each probe sound the runner
  shows "Test aid · said: …" (Matrix words, digits, the Two voices target with the others, the Story title, and each
  question's answer). Tests: e2e round2 (Matrix, Digits, Two voices, Story; Matrix grid still fits 360×640; nothing
  without ?test).
- FRESH-A: the runner bar's own Note button is hidden on the Lab intro (only the page's Note shows) until a trial runs.
- ST-06 confirmed: af_jessica and af_river each lack one matrix word, so materials never used them; a real-data unit
  test drops their 98 clips and finds availability, voices per role, stories and bed unchanged, every form still runs
  on existing probe clips (tests/unit/lab-realdata.test.mjs; holds before and after the stimuli change lands).
- ST-07: nothing to change; options are shuffled per form and scored by text or index. The real-data test checks the
  options are the story's own, the answer is among them, and most orders differ across seeds.
- Shell's download helper (fe51b23) changed export-ui.js's call site: export → Chimera invite → copy box → import
  round trip re-run, green. Unit spacing follows the shell's pending no-break-space change in util.js either way.
- Status: 37 unit tests pass (`node tests/unit/run.mjs lab`); `tools/with-browser.sh python3 tests/e2e/run_all.py
  --only=lab` 119 checks, 0 failed.

## 2026-12-03 17:44 UTC — 1.1 M6 (m6-lab): plan (intent, written before the code)
Brief docs/dev/briefs/m6-lab.md; CONTRACTS-v1.1 §10 (E1–E5). Files: js/lab/** (new: typed.js fallback scorer, probes-11.js
for E1/E4 and the E2 weekly form, ledger.js for E5 items and E3 response times), tests/unit/lab-*, tests/e2e/lab_*.py,
tests/fixtures/lab-*.js. Existing probes keep proc ids and items (1.0 baselines stay comparable).
- E1 'open' (proc open-1): a sentence of one of the 8 held-out LibriVox readers (pack probe-open), never heard before by
  this player, read into four-talker babble of held-out CREMA-D actors (2 of the target's sex, 2 of the other; each
  talker's level drawn ±4 dB every trial, so the target's level rank roves from the first trial; levelRank logged);
  the reader starts 0.6–0.9 s after the babble; the player types the sentence; keywords (vocab keys) scored one to one
  by ES.engine.score.typed when present, else js/lab/typed.js; Bayesian track on the SNR re the whole babble; 10
  sentences a run. 68 sentences: 2 practice runs + about 4 measured runs; then it says new sentences come later.
- E2 Two voices weekly form (proc twovoices-2): built, tested on fixtures, switches on when ≥ 48 sentences exist in
  vocab.twovoicesWeekly (requested from stimuli); until then Two voices keeps twovoices-1. Trends use one proc.
- E3 response time: first-input time after the answer panel opens, per trial in the run's rows; per run the median on
  fully correct trials adjusted to the player's baseline level (50 ms per dB, R4 §4c), with a coarse device code; the
  report shows the trend on the latest run's device only, beside the score, never merged.
- E4 'space' (proc space-1, headphones): matrix sentences, the same voice three times, the target's name shown
  first (call sign), distracters at 0° or ±90° (HRTF), interleaved tracks, result = co-located − separated SRT.
- E5: practiceRuns per probe (Matrix, Two voices, Open 2; Digits, Rooms, New voice, Story, Space 1); open-set items
  never repeat (ledger from run.items); matrix/digit combinations not repeated (codes in trial rows); a clear verdict
  must exceed a procedural drift allowance; baseline blocks rebuilt; new probes reach 1.0 players through the rotation.
- Lab and diary side by side on the overview and the diary screen. Pooled export: new probes, run RT summaries
  (device as d1, d2 …), trial rows by ROW_V2 names with relative days, the B7 arm.

## 2026-12-03 18:23 UTC — 1.1 M6 (m6-lab): E1–E5 built (commit e769d5f + this note)
What changed (js/lab; plan items named in the code comments):
- E1 Open sentences (`open`, proc open-1; js/lab/probes-11.js): a sentence of one of the 8 held-out LibriVox readers
  (pack probe-open, 68 sentences), read 0.6–0.9 s after four held-out CREMA-D actors start talking (two of the reader's
  sex, two of the other, clips chained to cover the sentence); each talker's level drawn ±6 dB every trial and the
  four normalised so their power sum is −SNR, so the reader's level rank roves from the first trial (unit test: near
  threshold the reader is sometimes the loudest voice and sometimes not); typed answers (js/lab/widgets.js W.typed: no
  autocorrect or spellcheck, 16 px, Enter sends, empty allowed) scored one keyword per typed word by
  ES.engine.score.typedKeys/typed when present, else js/lab/typed.js (exact, digits = number words incl. years,
  plurals, 52 homophone groups, non-word slips within 1 edit for 4–6 letters and 2 for 7+, a known word of the app's
  vocabulary is never a slip); Bayesian track on the SNR (tempered 0.6), 10 sentences, ≈ 3 min; rows keep RT, item,
  level rank and a keyword bit mask. Simulated run SD 0.9–1.6 dB (sentence spread 1–2.5 dB), reported 1.6–1.7 dB
  (conservative); the report's "working estimate" is 1.5 dB.
- E4 Space (`space`, proc space-1, headphones; probes-11.js): Matrix sentences, one voice three times at once; the
  target's name is the call sign (shown ≥ 0.9 s before the sound, static during it); distracters differ in every
  slot, at 0° or ±90° (spatial 'hrtf', the renderer's head model as fallback, saved per run); 14 + 14 trials in
  balanced pairs; result = co-located minus separated SRT (dB, higher is better); intrusions counted. Simulated run
  SD 1.4 dB, reported 2.4; report's working estimate 2.5 dB (PART's limits of agreement, R4). Without headphones the
  card says "headphones" and the report offers the headphone check.
- E2 Two voices weekly form (proc twovoices-2; probes-11.js): one held-out reader per run, that week's six sentences
  never heard before (labels = a keyword unique in the set) plus the other voices' sentences as options (intrusions),
  preview from the set. Switches on when vocab.twovoicesWeekly has ≥ 48 sentences (fixture test
  lab-v11-weekly.test.mjs); until then Two voices stays twovoices-1 (request to stimuli). Trends use one procedure;
  older-procedure runs stay in the record and exports and are counted apart (records.js R.olderOf).
- E5: practiceRuns per probe (Matrix, Two voices, Open 2; Digits, Rooms, New voice, Story, Space 1; Diary 0); the
  practice flag is re-derived by ordinal on read, so a 1.0 Matrix run 2 is practice in 1.1; sentences heard as
  targets are kept in run.items and never given again (ledger.js seen; pool used up → oldest first, counted as
  reused); matrix sentences and digit triplets carry a code in their rows and are not repeated across Matrix, Rooms,
  New voice and Space (one family) or Digits; drift allowance in stats.trend (a clear or likely gain must exceed
  drift × measured check-in days after the baseline: Matrix and Rooms 0.05, Two voices and Open 0.1, others 0).
  Baseline: 6 blocks (≤ 9.5 min); New voice and Story measure at their first rotation turn; rotation = the probe that
  waited longest, a started probe without a measured run keeps the slot; a player who finished the 1.0 baseline or
  reached a weekly check-in is past the baseline and meets Open sentences in the rotation (practice, practice,
  measured). Lab and diary side by side on the overview and the diary screen (W.sideBySide, Oberfeld 2016 text).
- E3 (ledger.js, records.js R.rtTrendOf, report "Answer speed, this device"): RT1 = first tap or key after the answer
  keys open (document capture listeners), RT_DONE = answer; a pause voids the trial's RT; per run the median RT1 of
  fully right trials adjusted to the first measured run's level at 50 ms per dB (R4 §4c: ≈ 150 ms per 3 dB), only runs
  with the latest run's device code (coarse facts hashed; same code across browser updates and rotation); trend in
  seconds (sigmaX 0.08 s, practice sd 0.2 s, slope sd 0.5 s/week: working assumptions).
- Pooled export: procedures by L.procOf; per run rt {med, n}, dev as d1, d2 … (codes never exported), spatial, items
  (shipped clip ids only), new numeric extras; trainingCols/trainingTrials = every `trials` row by
  ES.engine.features.ROW_V2 (t → days from the start; voices-own rows, own clips and ids the app does not ship left
  out; strings capped at 200); assign {schedule, amount} from the learner (B7). CSV runs gain rt_median_ms, rt_n,
  device, sentences, spatial.
- Fixes found on the way: run edges were the grid's word ('lo'/'hi'), so a Matrix run at the poor end read "the true
  value may be better still"; runs now say 'top' (may be better still) or 'bottom' (approximate), older runs converted
  on read. Chart: the "baseline" label steps aside when the latest value's label sits on it. The overview's "Baseline
  n of m runs" line shows only during the baseline.
- Split: js/lab/runner-parts.js holds the Story and Diary stages and the test aid (runner.js 376 lines).
Tests: unit `node tests/unit/run.mjs lab` 54 passed (new: lab-v11 13, lab-v11-weekly 2, realdata +1, plan +1);
browser `tools/with-browser.sh python3 tests/e2e/run_all.py --only=lab`: see the line below. Screenshots
tests/out/lab/v11-*.png (typed field at 360×640 and 360×360, Space at 360×640, the pair light/dark, answer speed).
Simulation (1.1 schedule: Matrix and Two voices practise twice, drift allowance on; `node tests/unit/lab-simreport.mjs
300`; 1.0 values in brackets):
| probe | true gain | ever clear by check-in 4 | likely or clear at 4 | 90 % covers | run SD true / reported |
|---|---|---|---|---|---|
| matrix, default (twice until clear) | 1.5 dB ramp / exp / step | 72 / 76 / 76 % (79 / 80 / 76) | 89 / 85 / 68 % | 92 / 91 / 90 % | 0.49–0.51 / 0.53 dB |
| matrix, default | 0 | 3 % (2) | 4 % | 93 % | 0.51 / 0.53 dB |
| matrix, default | 0 + listener drift 0.1 dB a day (twice the allowance) | 15 % | 34 % | 67 % | 0.50 / 0.53 dB |
| matrix, one run per check-in | 1.5 dB ramp | 49 % (56) | 76 % | 94 % | 0.50 / 0.53 dB |
| digits | 1.5 dB ramp / 0 | 40 % / 5 % | 67 / 12 % | 93 / 92 % | 0.79 / 0.80 dB |
| two voices | 1.5 dB ramp / 0 | 0 / 0 % | 4 / 0 % | 99 / 100 % | 1.93 / 2.72 dB |
Copy updated with these numbers: "about 7 in 10 times by the fourth check-in, against 5 in 10 with one run"
(schedule note, Matrix report).

Decisions for the lead to log (DECISIONS.md; all cheap to change, numbers in js/lab/probes-11.js):
- E1 talkers = held-out CREMA-D actors (four, 2 + 2 by sex), jitter ±6 dB, reader leads 0.6–0.9 s, 10 sentences, open
  practice ×2; maskers never draw on the 68 sentences (they are E1's only material). ±4 dB left the reader the
  loudest voice in 22 of 24 trials near −2 dB; ±6 dB roves the rank between about −12 and 0 dB.
- E4 same-voice call-sign design (CRM-like, matrix names), ±90° vs 0°, jitter ±2 dB, practiceRuns 1 (difference
  scores cancel practice: 0.1 dB mean retest change, R10 §3), not in the baseline blocks (headphones), in the rotation.
- E5 practice runs: Rooms, New voice, Space keep one (the Matrix's practice teaches their sentence task); drift
  allowance values above; baseline 6 blocks; rotation by longest wait; a finished 1.0 baseline counts as done.
- E3 RT1 (first input, not the answer), fully right trials, 50 ms per dB adjustment for every dB probe (assumption),
  device code from coarse facts; never merged with the score.
- E2 waits for material (CREMA-D has 12 texts; E1 needs the 68 sentences); edges 'top'/'bottom'.
Open: stimuli — ≥ 48 weekly Two-voices sentences (E2), more openProbe sentences (68 last 2 practice + 4–5 measured
runs); m4-engine — typed scorer interface, ROW_V2 additions, PROBE_MAP for open/space; shell — node
tools/build-index.mjs for the four new files (until then Story and Diary inside a check-in say "reload"); guide (M7) —
the Lab section's baseline (6 blocks, two practice runs), rotation, 7 in 10 / 5 in 10, Open sentences, Space, the pair
and answer speed.
- 2026-12-03 18:28 UTC — browser: `tools/with-browser.sh python3 tests/e2e/run_all.py --only=lab` 164 checks, 0 failed (119 before 1.1; new suites v11-open, v11-space, v11-side, v11-speed in tests/e2e/lab_v11.py), no page errors from js/lab.
- 2026-12-03 18:32 UTC — scorer: the Lab now scores typed sentences with the engine's ES.engine.typed.scoreLine (js/engine/typed.js, 267f266: one typed word per keyword, a guess list read only a few words past the sentence) whenever it loads, and its own fallback otherwise, which reads data/phon.js when present (real words, homophones, the typo rule {len:[6, 9], max:[1, 2, 3]}; words of 1–3 letters exact). This answers my 17:43 question to m4-engine. Unit `node tests/unit/run.mjs lab` 55 passed; browser v11-open + probes 27 checks, 0 failed after the change.

## 2026-12-03 20:25 UTC — fix-1 (brief docs/dev/briefs/fix-1.md): the Lab's sound packs (plan D1)
- The probe packs (staged 'lab': ES.engine.packsNeeded(['lab'])) start loading quietly when a check-in's intro shows;
  after Start, a pack still missing shows the shell's "Loading sounds…" card in the run's own host (ES.ui.packGate.run:
  "Sounds for the Lab", the size and a bar; after a failure Try again or Back to the Lab, unsaved) before the first
  sound; nothing shows when every pack is in (single file, later check-ins) or within 250 ms; the diary waits for
  nothing. Without the shell's gate, ES.core.loader.ensure with a plain line. Code: js/lab/runner-parts.js
  (P.prefetch, P.sounds), js/lab/runner.js (begin → state 'packs' → start; a second tap on Start is ignored; unmount
  aborts the wait).
- tests/e2e/lab_v11.py 'v11-packs' (7 checks: nothing missing in the fixture world; probe sounds moved to an unloaded
  pack; a 404 → the failed card with Try again and Back to the Lab, no sound; "Loading sounds…" with 1.5 MB while the
  script is held; the run's first sound once it arrives; Back to the Lab unsaved; a pack loaded during the intro shows
  no card). `run_all.py --only=lab`: lab_e2e 171 checks, 0 failed.
- 20:56 UTC — E2 is on with the shipped material (60 sentences in pack probe-weekly; m6-stimuli 20:29 UTC), so Two
  voices runs twovoices-2. Fixed with it: js/lab/schedule.js counted only runs of a probe's current procedure, so a
  player whose baseline held 1.0 Two voices runs (records read runs without a proc as twovoices-1) was sent back to
  "baseline block 2 of 6" (lab_e2e weekly: 5 failures). Now the baseline, the check-in history and the rotation's
  waits count runs of any procedure, and the roles of a probe's runs come from its current procedure (the weekly
  form starts with its two practice runs inside the weekly check-ins). The Lab's pack wait loads probe-weekly with the
  other 'lab' packs. Tests: lab-realdata (weekly material, one real twovoices-2 run on probe clips), lab-v11-weekly +1
  (fails on the old schedule); unit lab 56/56; `run_all.py --only=lab` 171/171 with the new data.

## 2026-12-03 23:59 UTC — fix-2 (lead's list D)
- a37229a: Two voices' short text "Follow one voice you never train with while two others talk over it." True for
  both forms (1.0: held-out recorded talker; weekly: held-out synthetic voices); no comma, as the Lab card shows the
  text up to its first comma. Unit lab 56/56; run_all --only=lab 171/171.

## 2026-12-04 02:36 UTC — fix3-ui (brief docs/dev/briefs/fix3-ui.md)
- schedule.js: a baseline block is done for the day only when its runs are all in; ended runs leave it open (due.resume,
  "Today's block goes on where it stopped."); tests/unit/lab-fix3.test.mjs 3/3.
- runner.js: "Part n of m" in the bar, practice runs in words on the intro; results at the range's end read "about X or
  worse/better" without a margin; every result says which way is better (probe.reads: Matrix, Digits, Two voices,
  Open); pause sheet: ending leaves today's baseline block open. probes: C11-07 wording. Digits: OK key, the third
  digit sends after 1.5 s (⌫ corrects), Enter sends. lab_common taps OK.

## 2026-12-04 09:40 UTC — fix4-ui (RV11b-C13)
- js/lab/probes.js: Matrix and Digits cards name the voice's level against the noise, as their result line does.
