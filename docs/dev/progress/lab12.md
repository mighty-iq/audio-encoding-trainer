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
