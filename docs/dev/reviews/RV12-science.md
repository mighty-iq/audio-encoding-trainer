# RV12-science — independent check of the numbers, with RV12-stimuli (Earshot 1.2)

Reviewer: RV12-science (did not build 1.2). Freeze 1f874b8, checked out detached in a worktree of its own. Written
2026-12-17 17:39 UTC. Brief: docs/dev/briefs/v1.2/m7-reviews.md (lean launch: RV12-science + RV12-stimuli).
All runs used new seeds (names below), `nice -n 10`, two shared cores. Review harnesses written for this check are
named `rv-*.mjs` below; they are not committed (they sit in the review worktree and can be handed over).

Counts: high 1 · medium 7 · low 6.

## High

### H1 — The recovery meter (F2) gets almost no data in real training: no number and no verdict in 10 weeks
Where: js/engine/recovery.js:89 (only words tagged `after` feed the cost); js/lab/recovery.js:29 (MIN_SHOW 60 words,
MIN_WORDS 150 per 14-day period); event placement js/engine/events.js:59-65, :75, :367-380; the model behind the
power claim tests/unit/lab-simlib12.mjs:49-73 (34 % of trials with a surprise, two slots, `after` on 2/3 and 4/5 of
them: about 1.47 after-words per event trial).
Measurement: harness rv-f2.mjs = tests/sim/surprise.mjs's loop (real planner, flow, controller, generators, events,
scene, data as built), surprises Full from day 0 with the natural ladder (rung 1 up), rows from
`E.features.row(spec, result, t)` as js/ui/session-info.js:89-92 makes them (cap 3,000), Lab meter (js/lab/recovery.js) read
at the end of every week from week 4; listener pays −0.8 logit during a sound and an after-cost on words after it.
- Non-learners, seed rvf2-s, 16 × 70 days, after-cost 0.9 logit constant: 3,060 event trials (4.6 a session, 5.7 % of
  trials); scored slots on event trials during 4,326 · after 83 · clear 1,207 = 0.027 after-words per event trial.
  Meter words at weeks 4-10: median 3-4, max 15; a number shown 0/16 at every look; change verdict `early` 16/16.
- Learners, seed rvf2-l, 16 × 70 days, after-cost 0.9 → 0.45 logit over 4 weeks (about a 10-point gain): 3,380 event
  trials, 0.039 after-words per event trial; words median 3-5, max 22; shown 0/16; `early` 16/16 → power 0 at week 10.
- Against the synthetic rows: about 24 event trials and 35 after-words a session there, 0.12-0.19 after-words a
  session here (about 190-280 times fewer). DECISIONS 2026-12-11 00:31 UTC (44 % of single players by week 10; groups of
  ten 95-100 % from week 5) therefore does not describe the shipped engine; pooling cannot rescue it either, since
  `pool()` takes per-player changes and none is ever formed.
- Tags came from the plan's times (flow.answer does the same when no render report exists). At rungs 1-3 the talker
  never pauses (pauseAbove +6 dB), so delivered word times equal the plan's there; a render check on a sample of
  rung 4-5 trials is cheap, but even ten times more after-words would stay under MIN_WORDS per period.
Fix: make recovery measurable where it is trained: score the words of the 1-2 s after an event's onset that the
event does not cover (short kinds with their delivered end), and/or place a share of events so that they END
0.1-0.5 s before a scored word (H1's root, M1); then re-derive MIN_SHOW/MIN_WORDS and every power figure from
real-engine rows (an rv-f2-style harness in tests/sim), and keep power numbers out of texts until then.

## Medium

### M1 — At rungs 1-2 the event covers the scored word: masking, not the capture-and-recover that R18 proposes
Where: js/engine/events.js:59-65 (LADDER: `over: 0` at rungs 1-2) with :367-380 (onset 0.1-0.3 s before a scored
word) and event durations of 1.5-15 s (DUR, :70-71). R18 §8.7 asks rung 1 "never overlapping scored words" and
rung 2 "not overlapping it"; R18 §8.1 says masking is only a lower local SNR that the SNR dials already train.
Measurement (rv-f2 runs above): rung 1 scored slots during 1,174 · after 30 · clear 407 (73 % under the event);
rung 2 1,120 · 27 · 382 (73 %); learners' run 73 % and 71 %. Soft mode is capped at rung 2 (events.js:58), so Soft
players never get the uncovered case. PLAN B3 and CONTRACTS-v1.2 §2.2 copied "100-300 ms before a scored word"
without the duration condition of R18's 250-ms interrupters (§1.1).
Fix: at rungs 1-2 end the event before the anchored word (cap the duration, or anchor the event's end at 0.1-0.5 s
before the word for long kinds); keep `over` for rungs 3+; re-run tests/sim/surprise.mjs and the H1 harness.

### M2 — F2 counts the base variance twice: power on the Lab's own model is 10-13 % by week 10, not 44 %
Where: js/engine/recovery.js:105 (se already includes the base's bf.se); js/lab/recovery.js:62-66 (unshrink with that
inflated se) and :88 (baseVar added again).
Measurement: tests/unit/lab-simreport12.mjs with new seeds (`rv12rep:`, `rv12com:`; 60 players): a 10-point gain is
claimed for 2 · 2 · 3 · 10 % of players by weeks 5 · 6 · 8 · 10 (lab12 reported 4 · 24 · 37 · 44 %); no gain 0 %,
drifting accuracy 0 %; groups of 10 read "smaller" 92 · 83 · 92 % (reported 95 · 95 · 100); one of 12 no-gain groups
of 40 read "smaller" at week 8. Harness rv-f2-basevar.mjs (40 players, seed `rv12bv:`): frozen code 5 · 8 · 13 % by
weeks 6 · 8 · 10, no-gain change z SD 0.94; with the Lab's extra term left out (dataOnly without rows) 13 · 23 · 28 %,
z SD 1.03, still no false claim. Through reproduces: bias −0.13 dB, run SD 1.76 dB, reported SD 2.89 dB (120 runs).
Fix: count the base variance once (drop baseVar in dataOnly, or drop bf.se in the engine and keep the Lab's), and
unshrink with the posterior SD without the base term; correct DECISIONS 2026-12-11 00:31 UTC.

### M3 — Conversation surprise trials: "the first option word after the sound" scores 0.39-0.42 against 0.25
Where: js/engine/events.js:254-260 (Conversation anchors on any content word of 4+ letters), :367-380; judged only
per bin at 2.5 SE in tests/sim/surprise.mjs (its `after` responder, :72-78).
Measurement: tests/sim/surprise.mjs seeds rv12sci-1 (24 × 28), rv12sci-2 (48 × 28) and the low-variety variant
rv12sci-low (24 × 28): responder 0.336 (n 151), 0.409 (290), 0.405 (142) on tapped content questions of event
trials (chance 0.25); pooled 0.389 (n 583); on `during` slots 0.373 / 0.440 / 0.435, pooled 0.421 (n 476, six SE
above chance + 0.05). One bin flagged by the script's own rule (rv12sci-2: `ev r2 swell | during` 0.447, n 89); the
others hide in small bins. Harness rv-conv-after.mjs (forced events, rung 2, 200 sets, 1,200 questions): the anchor
is the answer's word in only 0.063, yet the answer is said after the onset in 0.497 of questions against 1.24 of
its three wrong options; first option word after the onset = answer 0.307, none 0.215 → about 0.36. This is above
CONTRACTS-v1.2 §0 (chance + 0.05 for new trial kinds) and above R17's word-catcher bound (chance + 0.10).
Fix: place Conversation events so that the words after the onset hold the answer no more often than each said
wrong option (anchor on an occurrence of a uniformly drawn option word among those in the played part, or before a
stretch with no option word); add pooled rows per exercise × responder to surprise.mjs beside the bins.

### M4 — Wild Night eases plain trials only; surprise and change trials are planned without their cost
Where: js/engine/controller.js:324 (decideRun only for scheduled sets) holds the event and scene easing (:419-420,
:447-450); Wild sets are unscheduled (js/engine/wild.js:23, :54). js/engine/flow.js:233 then logs `planned` without
the event's cost while the `ev` column still carries it (events.js:421-422), so recovery.estimate's
p0 = planned + cost overstates the expectation on Wild rows. Screen text: js/game/screen-wild.js:76 ("about 4 in 5").
Measurement: harness rv-wild.mjs (16 players, surprises Full, Edge training, then that week's night; seeds
rvwild-21, rvwild-1, rvwild-35 for weeks after 21, 28 and 35 days): night trials 288 / 128 / 288; meta.planned mean
0.787 / 0.762 / 0.788 (controller target 0.813-0.817); event trials planned without their cost 55/55, 25/25, 59/59
(mean cost 0.043 / 0.053 / 0.071); trials whose scene cost was not applied 65 / 32 / 73; expected accuracy with the
costs training would plan 0.770 / 0.744 / 0.767; event trials with the --paired listener costs 0.809 / 0.740 /
0.686. Dials untouched by the night 48/48.
Fix: apply events.cost and scene.cost in the unscheduled path (or route Wild sets through the same easing), so the
night sits at about 0.8 on every trial kind and `planned` agrees with `ev`.

### M5 — F3 New places shows a per-run "Gain" with no interval; for a player who does not adapt it is noise
Where: js/lab/screen-12.js:119-129 (table column "Gain ±N pts"); js/lab/probes-12.js:378-391 (learningRate);
PLAN-v1.2 F ("claims appear only when the interval clears zero").
Measurement: harness rv-f3.mjs (2,000 runs a cell; 16 matrix sentences, 5 or 3 words, sentence effect SD 0.5 logit,
start 0.6-0.7): a stationary listener shows SD 17.5-18.3 points (5 words; 20.9-22.4 with 3), 5-95 % about −29..+30;
"+10 pts" or more in 28-29 % of runs; a true +10-point adaptation shows it in 46-47 %. The fit's own gainSd (median
33-38 points) is about twice the real spread, because js/engine/recovery.js:145 treats each sentence's proportion
as one Bernoulli.
Fix: show the gain only with its interval (weight each sentence by its scored words) and say "no change seen" until
it clears zero, or keep F3 a pooled measure as R20 §6 intends.

### M6 — Composure marks: 9 % false first marks by design, calibrated on three times the real word rate
Where: js/game/composure.js:22-23, :37-38 (calib 30 words a sitting, calibFalse 9 %), :137 ("Surprises cost you
less than at your start"); judged against the no-event plan (DECISIONS 2026-12-11 00:17 UTC).
Measurement: the code's own calibration (tests/unit/game-v12.test.mjs:146-171) gives 9.0 % false first marks in 12
weeks for a constant cost (the test allows 12 %), above the ≤ 5 % used for R16 rungs and F2 claims. Real-engine
rate (rv-f2, non-learners): 4.6 event trials and about 6.6 words through surprises a session, not 30. The judge
compares with the cost without the event at whatever rung is current: the baseline window comes from rungs 1-2,
and a step down (stop, tension taps, misses) brings quieter, gradual events, which reads as "cost you less".
Fix: claim with the F2 rule (careful side z 2.05 on two windows) and calibrate at the engine's word rate; compare
windows at the same rung (or judge against `planned`, which includes the rung's cost).

### M7 — B-07 is larger than logged: Edge runs at 0.78 observed against a 0.72 target (Crowd 0.80)
Where: js/engine/dials.js:195 (target 0.72); plans as in DECISIONS 2026-12-04 09:27 UTC.
Measurement: `node tests/sim/run.mjs --skip-checks --learners 40 --days 42 --modes edge --salt rv12sci-edge
--calib-detail` (fixture): edge trials planned 0.744, observed 0.778; by exercise planned → observed: Crowd 0.757 →
0.803, Far 0.741 → 0.782, Repair 0.732 → 0.773, Echo 0.714 → 0.754, Strange 0.729 → 0.765, Voices 0.745 → 0.771,
Seek 0.721 → 0.735. Real data with surprises (rv-wild training): +0.031 / +0.042 / +0.046 over plan. Stalled players
(drift.mjs seed rv12sci-d): +0.020 (n 38,869). Both parts add up: plans sit above the target and players beat plans.
Fix: target the observed accuracy (shift the plan target by the measured gap per exercise, or recentre the plan on
the posterior means as tried for M1 in 1.1), then re-check B-09 and R16 together.

## Low

- **L1 · Paired "never lower a dial" has a thin margin.** `tests/sim/surprise.mjs --paired --learners 16 --days 28
  --seed rv12sci-p`: median (on − off) −0.234 step (target ≥ −0.25), 55 % of dials lower (engine12: −0.140, −0.128).
  Exercises with no events or changes read Seek −0.52 and Strange +0.52, so the noise floor per exercise is ±0.5 at
  this size. Fix: ≥ 48 players and several seeds; report the share lower with its SE.
- **L2 · B-09 persists and is not 1.2's doing.** Harness rv-drift.mjs (drift.mjs with switches), 24 stalled × 56 days,
  seed rv12sci-d, fixture: crowd.tmr shift +1.37 step (scene changes off, n 13), +1.30 (on, n 9), +1.11 (on, with
  surprises Full, n 13); end error +1.23 / +2.13 / +1.07. Pooled signed shift +0.224 / +0.268 / +0.224 (target ±0.5):
  no rise from A or B (M1 acceptance met at the pooled level); end error with surprises +0.64 vs +0.29 on one seed.
- **L3 · The Repair flags of the default run are a fixture artifact.** Harness rv-checks.mjs (run.mjs's generator
  checks with salted seeds), 10,000 Repair trials on the fixture: flagged bins 5 · 3 · 4 · 1 · 0 for the original
  seeds and salts rvA-rvD, every one BELOW chance (phonetic hub, once `frequent`); context=0 hub 0.183, 0.195, 0.194,
  0.187, 0.210, 0.194, 0.197 over seven seed sets against 0.25 (avoid-the-hub ≈ 0.27). Real data (salt rvA): Repair
  0 of 21 bins. Fix: correct the fixture's Repair options or judge below-chance flags with a sampling allowance.
- **L4 · R13 talker responders flag at random.** Real data, 10,000 Conversation trials: 6 (rvA) and 4 (rvB) of 25
  bins, different bins each time, n 41-266, excess +0.05..+0.11; pooled (rvB, n 994) talkLongest 0.426, talkMost
  0.424, talkLast 0.423 against 0.418. tests/sim/shortcuts.mjs:235 and :244 have no sampling allowance (add 2.5 SE).
- **L5 · Other-language crowds share talkers across languages** (tools/audio/content_babble_lang.py:11-93: ef_dora,
  pf_dora, if_sara, em_alex, im_nicola recur), so a held-out language crowd is new in language but not in voices.
  Document it beside data/heldout.js, or hold out by talker set where the voice count allows.
- **L6 · Individual Through verdicts will be slow.** Reported SD 2.89 dB against a real run SD of 1.76 dB (1.6×
  conservative, as Space's): a 2-dB halving of a 4-dB cost needs many runs at one run per dose block. Keep Through's
  texts to pooled and long-run language (R18 §8.9, risk 3).

## Checked and within target
- Memory responder (R14) and the 1.2 responders on event and change trials: every bin within target in rv12sci-1 and
  rv12sci-low (variety pinned low, harness rv-surprise.mjs), and every non-Conversation bin in rv12sci-2. Pooled over
  each exercise: memory − chance Crowd +0.025..+0.034, Far +0.030..+0.038 (the six-option floor), Echo ±0.002,
  Repair −0.001..+0.051 (its target 0.30); answering from what was audible before the onset Crowd 0.235-0.263 vs
  0.214-0.222, Far 0.238-0.252 vs 0.219-0.221, Repair 0.234-0.296 (target 0.30); keying on event timing Crowd
  within 0.024 of chance, Far 0.250-0.274 and Repair 0.262-0.310 against their 0.30 target (inside noise).
- Event trials planned above the 0.65 floor: 0 below in 3,954 and 8,113 event trials (mean planned 0.710-0.711, cost
  0.064-0.065).
- R16 binding gates, `node tests/unit/game-simlib.mjs --r16` seeds rv12sci-r16a and rv12sci-r16b (12 + 12 × 56 days):
  unsupported counted rungs 0.0 % at days 7, 14, 28, 42, 56 on both; improvers +8.5 and +8 from day 14 to 56. Reported,
  not gated: non-learners' change 28 → 56 is 133 % and 83 % of improvers', climbs on dials measured by day 28 medians
  3 vs 2 and 2 vs 2 (the level is descriptive: R16 final).
- Real data, salt rvA: solvers 0 failures in 10,000 trials for each of 8 generators; no shortcut flags outside L4.
- Stimuli: single offline file 31.28 MB (31,284,754 bytes; left out conversation2, music, rooms2, scenes), 0.72 MB
  under the 32.0 MB warning; packs as data/packs.js and docs/dev/STIMULI.md say (events 312 = 254 callouts + 58
  shouts; crowds 5; music 4 instrumental; scenes 7; rooms2 20 synthesised, web-only); recogniser flag on 3,046 of
  3,046 clips; every clip's voice (133) has a licence string in data/voices.js, 14 source groups, each in
  LICENSES-ASSETS.md (the trumpet loop in the scenes credited); event recipes match R18 §8.2 (wail 2-6 s cycles
  500-800 → 1,300-2,000 Hz, yelp 0.24-0.4 s, two-tone 400-1,000 Hz a minor third to a fourth, Doppler 30-80 km/h,
  horn peak 2-3 kHz under a 3.55-kHz low-pass, alarm 0.5-3 kHz or 760-840 Hz alternation, impacts band-limited
  below 7 kHz with a ~50-ms decay, levels per kind; the overlap rung's 0..+6 dB is milder than R18's +3..+10);
  rendered at 16 kHz.
