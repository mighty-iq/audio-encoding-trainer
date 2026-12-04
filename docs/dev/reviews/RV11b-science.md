# RV11b-science — re-check of the science numbers of Earshot 1.1 after fix round 3

Reviewer: independent (did not build 1.1). Frozen commit 97235c5 on a detached worktree, nothing edited there. Started
2026-12-04 07:08 UTC, written 2026-12-04 07:52 UTC. Brief: docs/dev/briefs/m7-recheck.md (science); earlier review
docs/dev/reviews/RV11-science.md; rulings R14–R17 in docs/dev/CONTRACTS-v1.1.md §7 (R16 final, R17 amended).

Method. New seeds everywhere: a review copy of the worktree (outside the repository) salts every `ES.core.rng` seed
through a two-line wrapper in its `tests/sim/load.mjs` (switch `RV11_SALT`); the repository's own sims and the game's
own sims ran unchanged otherwise, with a new `--seed` as well where the script takes one. Own probes (scripts kept
outside the repository): hedging responders with four candidate sources and a give-up strategy on real generated typed trials; a scan of
real words the scorer takes as typos; the held-out hand-scored set of RV11-science (537 answers, 973 keyword
decisions, 870 clear; never shown to builders); a planned-accuracy probe by answer format; a stage-gate probe with
sittings that cross local midnight. Live repository has moved on (d994e48 retires Conversation questions); every
number below is for 97235c5.

## The numbers

| Check | Result at 97235c5 (new seeds) | Verdict |
|---|---|---|
| R15 held-out agreement (target ≥ 95 % on clear decisions) | 947/973 keyword decisions = 97.3 %; clear 853/870 = **98.0 %**; whole answers 95.3 % (clear 96.5 %); same with the app's options drawn (50 draws). By exercise: Crowd 99.4, Far 98.4, Strange 97.6, Repair 88.2, Echo 96.8, Voices 95.0, Conversation 93.9, Lab 99.1 % | pass |
| R15 hedging, repository responders (tests/sim/answers.mjs, new salt, 1,000 trials/exercise) | two candidates typed: Crowd 0.079, Far 0.009, Strange 0.010, Repair 0.001, Echo 0, Voices 0.071, Conversation 0.013, against committing 0.46–0.51; three candidates and every option ≤ 0.012; Crowd every word heard 0.018 | pass |
| R15 hedging, own responders (300 trials/exercise; word slots) | two candidates vs committing (0.47–0.59): from the options 0–0.15; from the reachable pool 0–0.23; CMUdict neighbours (data/phon.js) 0–0.013; common one-edit words 0.06–0.17 (Echo names 0.5, n 38: other spellings of the name). Three candidates ≤ 0.28 vs 1/3. Give-up (hedge one slot, leave the other empty; Far, Strange, Crowd's word): 0.003–0.13 vs committing 0.45–0.56 on that slot | pass (holes without a gain: L1) |
| R15 numbers and times | 56 Echo times right in 7 forms each (H:MM, H:MMpm, H:MM pm, H.MM, 24-hour, Hpm, words); "12pm", "12 am", "midday"; 170 Lab and open sentences typed exactly lose no keyword (was 2); "6:30 7:30" and "half past six or seven" score wrong | pass (M3, M7 fixed) |
| R15 "a real word is never a typo" | 165 of the app's own real words (SCOWL lower-case forms in CMUdict, Zipf ≥ 1.5) score right for 124 of 838 typed answers; 161 through the sound-spelling path | **fails** (H3) |
| Guessing on typed rounds (answers.mjs) | typing the most frequent, a random or a list of past answers ≤ a tapped guess in all six exercises (−0.095 … −0.240) | pass |
| R16 final, 5 seeds × (12 non-learners + 12 improvers) × 56 days | players holding an unsupported counted rung: day 28 4.2/0/0/0/0 %, day 56 0/0/0/4.2/0 % (per rung: 1 of 858 at day 28, 1 of 1,401 at day 56); improvers' rise day 14→56: +10.5, +9, +10, +9, +11 | pass |
| R16 median level d7/14/28/42/56 (s1…s5) | non-learners 0/3.5/7/8/10.5 · 0/2.5/6/8.5/10.5 · 0/2/4.5/7/9.5 · 0/2.5/6.5/8/8 · 0/2/7.5/8.5/8.5; improvers 0/4/8/10/13.5 · 0/1/6/8/10 · 0/3/7/9.5/11.5 · 0/3/7/9.5/11 · 0/3/7.5/11.5/14.5 | reported |
| R16 day-28-to-56 ratio (reported, not a gate) | non-learners vs improvers 60.0, 85.7, 90.0, 80.0, 42.9 % (ruling: 27–88 %); on dials the window read by day 28, median change 2 vs 2.5, 1 vs 2.5, 2 vs 3, 2 vs 3, 2.5 vs 3.5 = 40–80 % (ruling: 22–57 %; L6). Non-learners' median level goes from 2–3.5 at day 14 to 8–10.5 at day 56 (improvers 1–4 to 10–14.5); their rungs after day 28 are mostly first rungs on new exercises or dials (29–61 vs 1–6 climbs) | reported |
| C3 non-learner personal bests (40 × 42 days, venues on) | 4.09 % of sessions; per player P90 8.7 %, max 11.5 % | pass (guide: L4) |
| Edge calibration (3 runs: 40 × 60, 40 × 60, 60 × 40 days) | edge accuracy 0.749/0.746/0.753 vs planned 0.717/0.714/0.718; median posterior error 0.394/0.353/0.365 logit; Far +0.049…+0.051 every run | M1 |
| Plateau detection (same runs) | stalls caught 48.1/47.2/52.5 %; false alarms 7.8 % (9/116), 5.8 % (6/104), 5.2 % (8/154), pooled 6.1 %; latency median 5/5/3 sessions | **text false** (H4) |
| Typed share and accuracy (learner sims, typing responder) | planned share = observed share (Crowd 13–15 %, Far 12–15, Strange 10–13, Repair 27–42, Echo 57–68, Voices 7–11 %); planned vs observed typed accuracy within 0.03 (Echo 0.526/0.541, Far 0.657/0.668, Repair 0.673/0.688 in run 1) | calibrated; plans too low (H2) |
| Planned below the 0.65 floor (2 runs, all learner types, after week 1) | 9.7 % / 6.9 % of trials; Echo typed **78 % / 75 %** (planned 0.571/0.581), Repair typed 50/37 %, Far "Type it" 37/29 %; tapped formats ≤ 8 % | **fails** (H2) |
| Non-learner estimate drift (24 × 56 days) | median shift +0.32 step (progress-note target ±0.5: pass); median absolute shift 1.17 (drift.mjs header target ≤ 0.5: fail); worst dial crowd.tmr +1.49 (n 13; builder +0.88), end error +2.59 | L8 |
| Stage gates by sitting (16 × 36 days; every third sitting 8 min before local midnight, 60 min long; 106 with ≥ 40 trials each side) | 163 stage moves; every widening after ≥ 2 sitting days (minimum 2); 0 violations. Second layout (25 min before): 135 moves, 0 violations | pass (L8 of RV11 fixed) |
| Dose (Edge runs) | amount reached on 77.7/77.7/74.4 % of training days; ≤ 3 exercises a sitting (mean 1.58–1.60); runs < 5: 8.1–9.7 %; every trial labelled | pass |
| R7 recorded beds | 4 × 28 days, 1 sitting: most-heard half-second 4 a fortnight (every player); Far 0.440, Echo 0.453 recorded. 3 × 28, 2 sittings: 4; Far 0.438, Echo 0.450. 3 × 28, "I didn't catch it" on 30 %: 4; Far 0.472, Echo 0.420 | pass, at the limit (L9) |
| Catch trials | 0.51 % of scored trials (Crowd 0.66, Far 1.73 %); none in the first week | pass |
| Solver | 8 generators × 4,000 (real data) and 7 × 4,000 (fixture): 0 failures | pass |
| R4/R5 Crowd level and moving-voice responders (30 bins, real data) | quieter worst excess +0.005; louder where not planned above −0.079 (overall +0.125, reported per R5); moving 0.000 | pass |
| R13/R17 Conversation (148 scored questions, exact; Monte Carlo 20,000) | caught-any-word 0.340 (bound 0.35; anywhere 0.319); longest talker = 1/k in every class (MC 0.419 vs 0.417) | pass (margin 0.010: L10) |
| Option-only responders, real data | Strange: 0 of 64 bins at 4,000; at 20,000 only fast=7 'frequent' +0.070 (n 596; was 3 bins). Echo details=0 'seen' and Voices similar=2 'longest': 1 bin each. Conversation 21/25 bins ('frequent' 0.477 vs 0.335) in the mixed-player run only; single players (8 × 400, own history): 'frequent' 0.350, 'seen' 0.329 vs 0.336 | L5, L7 |
| RV11 items | M3, M4, M5, M6 ("half a level"), M7, L1, L3, L5, L8 fixed; L2 mostly (L2 here); L4 uses the whole pool; L9, L10 gone with the R14 and R17 re-texts; M2 now H3 | fixed |

## High

**H1 — The guide's level section describes the old level and calls it growth.**
Where: docs/guide/guide.html:744, :745, :751 against js/game/marks.js:3–22 and :33 (`COUNTED` = rungs, venues,
encores, Trace ceilings) and R16 final.
:744 lists five kinds of marks, among them "steps beyond your own start" and "gains at a yardstick setting (10
points)"; marks.js counts neither (step, growth and yardstick marks "stay in the record and are not counted"). :745
"growth then shows as further rungs" and :751 "These levels are growth in Earshot's own exercises" make the growth
claim R16 final forbids. :745 "no simulated player's level ever counted more marks than their true ability earned" is
false with new seeds: one player of 24 held an unsupported rung at days 14 and 28 (seed rv11b-s1, improver 8,
r:crowd.similar@1) and at days 42 and 56 (rv11b-s4, non-learner 8, r:repair.gate@1). Non-learners' median level went
from 2–3.5 at day 14 to 8–10.5 at day 56 (improvers' median rise +9 … +11), so the level cannot show learning, which
is why R16 final keeps it descriptive. Fix: rewrite for R16 final (the level counts rungs you handle now, read from
your recent trials on two days; it rises when you first meet an exercise or a condition; whether you improved is the
Lab's to say) with the measured numbers (≤ 4.2 % of simulated players held an unsupported rung on any check day). m7-guide's fact check is
still pending; it needs this paragraph.

**H2 — Typed rounds are planned below the adaptation floor; most Echo trials sit near 0.58.**
Where: js/engine/answers.js:45 and :85 (the format ladder only steps up: `r.s++`, no step back), js/engine/controller.js:9
and :336–341 (floor easing reaches the easiest levels, then gives up with `decision.floor`).
Planned-accuracy probe (Edge, all learner types, two salts, trials after week 1): Echo typed trials planned below 0.65
in 78 % and 75 % (mean planned 0.571/0.581, observed 0.580/0.608), in the second run every one of them flagged
`decision.floor` (the easiest levels); Repair typed 50/37 %; Far "Type it" 37/29 %; overall 9.7/6.9 % of trials.
Echo is typed on 57–68 % of its trials in the Edge runs, and once its typed step enters it stays. The engine
predicts these values itself (planned = observed within 0.03).
Texts false: guide.html:246 "Floor: almost no trial is planned below 65 %"; :249 "a harder format or a moving voice
keeps you at your edge"; controller.js:9 "No trial is planned below p = 0.65". The guide's own reason for the floor
(:247, Bradlow 2023: speech understood about half the time produced no adaptation) then applies to most of Echo.
Fix: before a set takes a format, check its planned p at the easiest levels; below the floor, play the step below for
that set (typed → tapped, six → four) and step the ladder back after a few such sets; or ask one typed question per
Echo message. Check: tests/sim/run.mjs typed planned accuracy within 0.05 of the target in every exercise.

**H3 — Real words score right as typos through the sound-spelling path (R15).**
Where: js/engine/typed.js:247–249 and :260–270 (`soundOk` accepts allowed(L) + 1 or + 2 edits, `vowelsDropped`
two dropped letters), tools/audio/phon.py:428–447 and :485–488 (`real` lists real words only within the plain typo
limit), so a real word the scorer reaches only by those paths is unknown to it.
R15: "A real word is never accepted as a typo of another real word". Scan of the app's own real words (SCOWL
lower-case forms in CMUdict, Zipf ≥ 1.5) against the 838 answer words of real typed trials: 165 score right for 124
answers (Repair 46/273 answers, Echo 33/256, Strange 25/178, Far 19/96, Conversation 12/122), 161 of them through the
sound path. Failing cases (each `typed(word, {answer})` right, kind 'typo'): Far "flea" for fly, "forge" for frog,
"trio" for tree, "stray" for star, "dorm" for drum, "dies" for dice, "shear" for chair; Repair "moss" for mouse,
"stroke" for stork, "query" for curry, "prior" for pier, "choke" for shock; Strange "cruise" for course, "fury" for
ferry; Echo "spray" for spare, "bias" for bus, "frame" for farm; Conversation "cure" for car. The plain path misses
"enter" for center (phon.py keys keep "centre"; typed.js SPELL maps it to "center"). Also false: guide.html:261 "a
different real word does not" count; typed.js:9 ("A different real word is wrong"). The held-out agreement stays
98.0 % because such words are rare in typing, so the R15 check passes while its rule fails.
Fix: in phon.py also list common real words within the sound path's reach (same rough sound code, ≤ allowed + 2
edits), and build the keys with the scorer's SPELL map; re-run the scan.

**H4 — The guide's plateau numbers do not hold.**
Where: docs/guide/guide.html:308: "caught about a third to two fifths of true stalls, and raised a false alarm for 2
to 3 % of learners who were in fact still improving". Three new-seed Edge runs (tests/sim/run.mjs, the same summary
code): stalls caught 47–53 %; false alarms 7.8, 5.8, 5.2 % (pooled 23/374 = 6.1 %, about 3.7–8.6 % at 95 %). The
builder's last figure (docs/dev/progress/engine.md: 0.41 and 3.7 %) is also outside "2 to 3 %". Fix: quote the current runs
("about half of true stalls; a false alarm for about 1 in 16 improving learners"), or retune the operating point.

## Medium

**M1 — Edge plans run easy in Far, Crowd and Strange.**
Where: js/engine/dials.js:195 (target 0.72) against tests/sim/run.mjs:277 (`calibByEx`). Planned vs observed, three
runs: Far 0.713/0.762, 0.701/0.752, 0.706/0.755; Crowd +0.037…+0.041; Strange +0.035…+0.041; Repair +0.031…+0.039;
overall +0.032…+0.035, above tests/sim/drift.mjs's own ±0.03. Not only improvers' lag (docs/dev/progress/engine.md):
non-learners show it too (drift sim: Far 0.704/0.741, Repair 0.694/0.732, overall 0.709/0.735). Far's edge trials land
near 0.76, not 0.72. Was +0.078 overall at 07caae4, so the fix round halved it. Suggested: find the per-exercise bias
(it survives for non-learners), or state per-exercise targets and accept them.

## Low

- **L1** R15 holes that give no gain: a function word is never a second guess (typed.js:583), and `can` is in Crowd's and
  Voices' word pools (663 of 1,600 Crowd slots; answer `can` in 8 % of slots), as are what, how, over, up, like, said
  in Strange (7 % of slots); a number slot ignores non-number options (typed.js:584: Conversation "two midnight" for
  two, 40 of 1,563 slots); a pool word one edit from a frame word is excused (typed.js:660: Far "nest vest" for vest,
  frame "Is the … still next to the …?"). Only one direction passes, so committing scores the same, but "pan can" scores right without the "two answers"
  note. Both directions pass only for two function-word options in Strange (5 of 3,000 slots).
- **L2** Held-out residuals (clear): "oven stove" (Repair, a semantic second guess) right; homophones "fir" (fur),
  "breaks", "tied" wrong; "twelf", "budder", "north gat" ("gat" is in `phon.real`) wrong. Several held-out keywords
  left the data with R14 (mittens, cough, thread, luggage, brakes, tide, songs); new hand-scored cases for R14's
  Conversation and Echo answers would keep the check representative.
- **L3** Marks count calendar days (js/game/marks.js:37, :120; js/game/migrate.js:48–51), while the engine's training
  day is the sitting's day (js/engine/dose.js:38–43). A sitting across midnight with 150 new trials of a dial after
  the first pass can confirm a rung, against R16's "two training days".
- **L4** The guide's honest-start figure (guide.html:749, "about 5 to 7 % of sessions") is above the measured 4.1 %
  (P90 8.7 %, max 11.5 % per player); harmless, but not the current number.
- **L5** tests/sim/run.mjs `--real` flags Conversation in 21/25 bins because the mixed-player run shares one answer
  table across players (tests/sim/checks.mjs:50–52; tests/sim/shortcuts.mjs past key); single players show no cue.
  Score Conversation per player there, or the report keeps raising a false alarm.
- **L6** R16 final quotes "climbs on dials measured by day 28: 22–57 %" (CONTRACTS-v1.1.md:353); new seeds give 40–80 %
  (medians) and 59–103 % (means). Reported only, but the ruling's reassurance rests on it.
- **L7** Strange 'frequent' at 20,000 trials: fast=7 +0.070 (n 596), one bin of 64 (RV11 L7 had three).
- **L8** Non-learner drift: crowd.tmr +1.49 steps (n 13), end error +2.59 (the builder's +0.88 does not reproduce);
  median absolute shift 1.17 against drift.mjs:5's "median |Δm| ≤ 0.5 step" (the progress note's target is the signed
  median, +0.32 here). Make the header say which.
- **L9** R7: every simulated player reaches exactly 4 hearings a fortnight, with the "I didn't catch it" replay now
  counted (also at 30 %); no margin, as before.
- **L10** Conversation's caught-any-word responder is 0.340 against its 0.35 bound: a margin of 0.010 for the
  retirements in d994e48 and later re-texts to keep.

## Reproduce (review copy with the salt wrapper)

| What | Command |
|---|---|
| R16 | `RV11_SALT=rv11b-s1 node tests/unit/game-simlib.mjs --r16 --seed rv11b-s1 --held` (s1 … s5) |
| Non-learner bests | `simulate({learners: 40, days: 42, type: 'stalled', venues: true})`, salt rv11b-pb |
| Edge learners | `RV11_SALT=rv11b-edge node tests/sim/run.mjs --skip-checks --learners 40 --days 60 --modes edge` (also edge2; edge3 with 60 × 40) |
| Drift | `RV11_SALT=rv11b-drift node tests/sim/drift.mjs --learners 24 --days 56 --seed rv11b-drift` |
| Typed answers | `RV11_SALT=rv11b-ans node tests/sim/answers.mjs --trials 2000 --hedge-trials 1000 --players 4 --days 21` |
| Beds | `RV11_SALT=rv11b-beds1 node tests/sim/beds.mjs --players 4 --days 28` (`--sittings 2`; `--again 0.3`) |
| Generators | `RV11_SALT=rv11b-chk node tests/sim/run.mjs --seeds 4000 --skip-sim --real` |
| Conversation | `RV11_SALT=rv11b-conv node tests/sim/conversation.mjs --trials 20000 --blind <a folder outside /tmp/conv-blind>` |

The hedging, real-word, planned-accuracy, gate, time and single-player scripts and the held-out cases are kept outside
the repository; the lead can have them on request.
