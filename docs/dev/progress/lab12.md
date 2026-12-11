# Progress — lab12 (Earshot 1.2, M6 Lab; brief docs/dev/briefs/v1.2/lab12.md; times UTC)

## 2026-12-10 23:14 UTC — plan (intent, written before the code)
Owned: js/lab/**, tests/unit/lab*, tests/e2e/lab_*.py, this file; appended lines in docs/dev/requests.md.
Read: CONTRACTS-v1.2 §2.5–§2.6, PLAN-v1.2 F1–F5, R18 §1.1 and §6, R19 §5 and §7, R20 §6, the 1.1 Lab code, engine12's
estimators (js/engine/recovery.js, heldout.js, composure.js) and requests to lab12 (engine12 22:32 and 23:01, shell12 22:39).

New files (classic scripts on ES.lab; pure logic loads in Node):
- `js/lab/probes-12.js` (pure): F1 Through (`through`, proc through-1), F3 New places (`newplace`, newplace-1), F4 Story
  through surprises (`storyev`, storyev-1) and the diary item `sudden` (outside the five-item composite, so 1.1 diary
  trends do not move); every design number in one table P12 with the paper it waits on.
- `js/lab/recovery.js` (pure): F2, the training recovery meter over the `trials` rows (engine12's
  recovery.estimate): the cost now with its 90 % interval (a number only when the interval clears zero), the change
  between the first and the latest period (a claim only when its interval clears zero), the curve by time since an
  event with per-player shrinkage, a pooled-across-players change for community files, and a held-out audit.
- `js/lab/screen-12.js`: the Lab overview's "Through surprises" section (Through due, the meter, the curve).
- Tests: tests/unit/lab-v12.test.mjs (probes, forms, estimators, schedule, export, slim), lab-v12-sim.test.mjs +
  lab-simlib12.mjs (a 10-point gain visible within weeks in pooled data; no false claims from noise),
  lab-v12-engine.test.mjs (held-out kinds never in training records; real engine flow); tests/e2e/lab_v12.py (Through
  and New places at 390×844 and 640×360, overview section, exports).

Design (each number in P12; decisions logged at the end of this file):
- Through (F1): matrix sentence of one probe voice with its call sign shown (as Space), against a different-voice
  matrix sentence (the other probe voice, every slot a different word: intrusions possible), mono so speakers work;
  28 trials = 14 with a surprise + 14 without in balanced pairs (rate 50 %, training draws 25/40/60 %), two Bayesian
  tracks on the target-to-talker ratio; a surprise is a held-out kind (bark, bell, chirp, plus the player's own
  held-out trainable kind when it renders without training clips) at +4 dB re the mix, onset 100–300 ms before the
  number or the kind word (never in the first 0.5 s), talker reaction off (a measurement); scored words = the anchored
  word and the ones after it in both tracks (matched positions, R18 §6.1); result = event − none threshold in dB
  (better −1) with SD √(sa² + sb²). Practice 1, baseline 2 measured runs as soon as surprises are on (before the first
  block if the player comes to the Lab first; a late baseline is flagged), then one run after each dose block
  (composure.block(learner).due → the run → composure.checked(learner)). Needs Surprises on (never an event otherwise).
- New places (F3): 16 matrix sentences at one fixed SNR (the player's Matrix level + an offset per place type) in a
  place this player's seed holds out of training (engine heldout.forSeed: a recorded scene, then a measured room with
  another scene, then an other-language crowd when the build has one); each place is used once (alternate held-out
  conditions for later checks); result = the fitted gain over the 16 sentences (points) with the logistic slope (engine
  adapt.rate), accuracy and first/last. No practice run (the Matrix practice teaches the task).
- F4: diary item "sudden" for everyone; Story through surprises = a Story passage with 3–4 events of the player's
  trained, switched-on kinds (Soft-level, talker reaction on), questions as Story; a no-harm check (its own trend;
  reads "no harm seen" unless below baseline); Story and its event version never repeat a passage.
- F5: pooled export with ROW_V3 training columns (tension column only when the player ticks it), the new probe extras,
  the recovery block (events and changes, periods), the held-out groups, the surprise arm; no device facts.
- shell12's request: ledger.avoid() reads run.codes of slimmed runs; records.slim(run) keeps codes and the answer-time
  pairs E3 needs.

## 2026-12-11 00:00 UTC — F1–F5 built (eb0741d); tests and simulations
What changed (plan items named in code comments):
- F1 Through (js/lab/probes-12.js): as planned above. Rows [i, level, k, n, event, RT1, RT_DONE, code, anchor word,
  kind index (ES.lab.KINDS12), ms the sound outlasts the anchored word's start, masked, before k, before n,
  intrusions]; extra {ev, none, evS, noneS, beforeEv, beforeNone, masked, intrusions, lagMed, delivered, db, rate,
  kinds, mode, block}. The runner keeps the render report on the trial (delivered word and event times), shows a
  Stop button in the bar between trials only (hidden while a sound plays; it ends the run unsaved), and after a
  measured Through run while the dose block is due calls ES.engine.composure.checked(learner) and saves the learner.
  Plan (ES.lab.schedule.through): Surprises on → practice + first measured run, second baseline run another day,
  then one run per finished block; a baseline made after surprise sessions keeps the block in extra (report notes it).
- F2 (js/lab/recovery.js, js/lab/screen-12.js): the overview's "Finding the voice again" section: the Through card,
  the meter after surprises and after scene changes (engine estimate shown; a number only when the data alone clear
  zero and ≥ 60 words), the first surprise of a session apart, the change since the first two weeks, the curve by time
  after the event (shrunk bars, expectation ticks). Two corrections found by simulation: (1) the engine's prior
  (4.5 dB, SD 3) alone made the interval clear zero with 20 words, so claims rest on the likelihood part (prior taken
  out per exercise); (2) the engine treats the player's distance from the plan as known: z-scores of the change had
  SD 1.2; adding the base's variance (Σ slots·p(1−p) over trials without events) gives SD 1.00. Claims: careful-side
  bound (one-sided 98 %, the level's R16 rule) now and a week earlier; repeated weekly looks then stay ≤ 5 % false.
- F3 New places: as planned; places from data/heldout.js (stimuli12's table, now in the working tree) or the engine's
  fallback; the pack wait loads the place's training packs with the Lab's (runner-parts what()).
- F4: Story through surprises (storyev-1; rotation, opted-in players) and the diary item 'sudden' (average unchanged).
- F5 (js/lab/export.js, export-ui.js): trainingCols = ROW_V3; `tense` only with the new tick "Include my tension
  taps"; per-run kinds, place, mode, block; trialColsOf for the 1.2 rows; recovery {events, changes: now, first,
  latest, change (d, se, lo, hi), curve}; heldout groups; surprise {mode, off}. No device facts (1.1's opt-in stays).
- shell12's B-08 request: records.slim(run) (codes + rtk) and ledger.avoid/rtOf read slimmed runs.
- Cards and reports say what a check waits for (surprises off / after training / all places met); New places speaks
  in points ('+12 pts'); "Through check" runs show as such in charts; verdict lines start with a capital.

Tests: unit `node tests/unit/run.mjs lab` 77/77 (new: lab-v12 14, lab-v12-sim 2, lab-v12-engine 2; 1.1 tests adapted:
twelve probes in the order, ROW_V3 export columns). Browser `tools/with-browser.sh python3 tests/e2e/lab_e2e.py v12`:
suites v12-desktop, v12-storyev, v12-through, v12-through-stop, v12-newplace, v12-meter, v12-pool (Through and New
places at 390×844 and 640×360: every key and Done on screen without scrolling; 36-px keys in short landscape windows,
two a row per column). Screenshots tests/out/lab/v12-*.png (looked at: phone, landscape, desktop light/dark).

Simulations (`node tests/unit/lab-simreport12.mjs 100`; models in tests/unit/lab-simlib12.mjs):
| case (100 players, ~3.5 sessions a week, a third of trials with a surprise) | per-player "smaller" by week 5 · 6 · 8 · 10 | judged at week 10 | after-words, latest 2 weeks |
|---|---|---|---|
| gain 20 → 10 points over 4 weeks | 4 · 24 · 37 · 44 % | 85 % | 219 |
| no gain | 2 · 2 · 2 · 2 % | 88 % | 225 |
| no gain, general accuracy drifting up 0.15 logit a week | 0 · 1 · 4 · 5 % | 88 % | 228 |
| pooled community (20 communities each), read "smaller" at weeks 5 · 6 · 8 | gain | no gain |
|---|---|---|
| 10 players | 95 · 95 · 100 % | 0 · 0 · 0 % |
| 20 players | 100 · 100 · 100 % | 0 · 0 · 0 % |
| 40 players | 100 · 100 · 100 % | 0 · 0 · 0 % |
Through (200 simulated runs, true cost 4 dB): bias −0.10 dB, run SD 1.75 dB, reported SD 2.88 dB (conservative, as
Space's); per-form bias −0.32 … +0.05 dB. Reading: one player's 10-point gain shows on their meter for about 4 in 10
by week 10 (R19 §5.3 expected ~480 words per period; the latest two weeks hold ~220); pooled files show it from week 5
with 10 players; no false claims from noise or drift beyond 5 %.

Decisions for the lead to log (DECISIONS.md; all cheap to change, numbers in ES.lab.P12 and ES.lab.recovery.P):
- Through = matrix sentence + a different-sex matrix talker (intrusions countable; mono for speakers), 14 + 14 trials in
  balanced pairs (50 % rate), held-out kinds at +4 dB re the mix 100–300 ms before the number or kind word, react off,
  matched scored positions, one shared prior for both tracks, practice 1 + 2 baseline runs. Reason: R18 §1.1, §6.1, §6.4.
- Through's anchor at the kind word leaves ~1.2 s of speech after the onset (training's rule asks 1.5 s): kept, so the
  timing stays unpredictable across two positions (R18 §1.1: unpredictable timing matters more).
- Recovery claims rest on the data alone, include the base's uncertainty, and need the one-sided 98 % bound on two
  looks a week apart; numbers need ≥ 60 words. Reason: simulations above (prior-only "numbers"; z SD 1.2; 12–31 %
  false claims over six looks with the 90 % rule).
- New places: places in the order scene → room with a second scene → other-language crowd → remaining scenes, each
  once; level = latest Matrix result + 0 / +4 / +1 dB (scene / room / crowd; our guesses), no practice run.
- Story through surprises: trained kinds that render without recordings (siren, horn, alarm, impact, jump), switched
  on and not held out, +3 dB (jump +6 dB for 3 s), talker reaction on; a no-harm check with its own trend.
- Diary 'sudden' for everyone (a comparison group in pooled data), outside the five-item average.
- Pooled export: tension taps only with their own tick (default off); held-out group ids and the surprise arm included.

Open (others): audio12 — honour ev.dur for bark/bell/chirp (requests 23:25; until then long tokens cover words, which
the Through scoring leaves out); shell12 — index.html for probes-12.js, recovery.js, screen-12.js (requests 23:25);
engine12 — the estimator's interval leaves out the base's uncertainty (the Lab adds it; the game's marks may want the
same); the `trials` record keeps 3,000 rows, so after ~10 weeks the meter's "first two weeks" become the earliest kept.

## 2026-12-11 00:30 UTC — verified; done for M6 (commits eb0741d, 5c95742, 2f9f32c, c553cec)
- Unit `node tests/unit/run.mjs lab`: 77/77 (lab-v12 14, lab-v12-sim 2, lab-v12-engine 2, the 1.1 files 59).
- Browser `tools/with-browser.sh python3 tests/e2e/run_all.py --only=lab`: lab_e2e 229 checks, 0 failed (1.1 suites,
  v11-*, v12-*); after the last two commits v12-storyev and v12-newplace again 15/15. One 1.1 check changed on purpose:
  a diary week now saves six items.
- Since the 00:00 note: Through forms are held to the 1.1 tolerance in the unit test (bias −0.08 dB overall, every
  form within 0.35 dB plus its sampling error); "No harm seen" only once Story through surprises has a trend; New places
  leaves out a place whose pack this build cannot have (stimuli12 proposes leaving scenes, music and crowds out of the
  single offline file: data/packs.js `single`), so such a place comes in a build that has it.
- index.html: the working tree (shell12) lists probes-12.js, recovery.js and screen-12.js; `node tools/build-index.mjs
  --check` is clean on the working tree; shell12 commits it.
