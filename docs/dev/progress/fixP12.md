# fixP12 — progress (Earshot 1.2 M7 fix round: planning; times UTC)

Brief: docs/dev/briefs/v1.2/fixP12.md; common rules: docs/dev/briefs/v1.2/fix12-common.md. Rulings: DECISIONS
2026-12-17 17:37 and 17:48 UTC. Files: js/engine/controller.js, plateau.js, planner.js, dials.js, learner.js (only
where the Edge target needs it), tests/unit/engine*, tests/sim/**.

## 2026-12-17 17:52 UTC — intent
- RV12-science M4 (Wild Night planned with its surprise and change costs, logged with them): controller.js's
  unscheduled path (Wild sets have no `set.sched`) adds events.cost and scene.cost to the target and the floor as
  decideRun does and sets out.ev / out.scn, so flow.js logs `planned` = p − ev − scn (no flow.js change needed).
- RV12-code M4 (Storm, Wild Night and event trials out of plateau windows; no breaker from a Storm session):
  plateau.js sessionsWith leaves out sets played in Storm (set or session mode 'storm', or a storm flag) and Wild
  Night sets (mode 'wild'; already learn:false); check() returns null when the current session is a Storm session.
  The stage-record counts of Storm trials (stage.js, no owner this round) go to the lead in requests.md.
- RV12-science M7 / B-07: a per-exercise Edge target correction (dials.js table, read by the controller for the
  edge target in Edge, Focus, Variety and Storm), tuned in tests/sim/run.mjs --calib-detail (mixed learners, Edge)
  and checked with surprises (tests/sim/surprise.mjs) so that observed accuracy lands within ±0.02 of 0.72.
- Keep RV12-science L1 (paired never-lower-a-dial) passing with margin: ≥ 48 players, several seeds, share lower with
  its SE. Then the R16 gates, shortcut and memory responders, drift (B-09 must not rise).

## 2026-12-17 18:18 UTC — committed 4c5ce9a: RV12-science M4 and RV12-code M4
- M4 (science): Wild Night's unscheduled plans add events.cost + scene.cost to the target (cap 0.95) and floor, set
  decision.ev / decision.scn (flow then logs planned = p − sw − ev − scn; the event column's cost = the plan's); where
  the night's 0.8 plus a cost lies beyond the focus dial's easiest level, the other dials ease (equal shares). Check:
  tests/unit/engine-fixp12.test.mjs on 10 seeded nights with a seasoned player: planned (costs left out) surprise
  0.797, change 0.802, plain 0.815 (before: surprise trials planned without their cost, 0.74–0.76 with it).
- M4 (code): plateau.sessionsWith leaves out Storm sets (set mode, a compacted session's mode, storm flag) and Wild
  sets; check() returns null in a Storm session. Check: the same file reproduces the review's probe (10 Edge sessions,
  then 12 Storm sessions with a frozen index: no card, default record untouched); the tests fail on the previous code.
- Not mine: stage.after still counts Storm trials into the stage records (requests 18:18, to the lead).

## 2026-12-17 18:44 UTC — B-07 diagnosis; RV12-play M3 (new item from the lead)
- run.mjs's synthetic specs never play scene changes, but sets planned with changes eased trials by their cost:
  Crowd's held steps planned 0.738 (tmr pinned at its easiest by a retro or change cost that never played). Fixed in the
  harness (scene planning off unless --scene). With it off (40 × 42, salt fxp-a, no calibration): edge-planned trials
  (held steps, runs, unscheduled edge) planned 0.705–0.722, observed +0.013 (Echo) … +0.046 (Repair) above.
- Reviews of mastered levels (16–22 % of Crowd/Far/Repair/Voices trials, planned 0.78–0.82), capped sets (6–17 %) and
  saturated plans (Crowd 14 %: tmr's delivered range ends at 0 dB) sit above the edge by design or by the dials'
  limits; all non-anchor trials together cannot reach 0.72 ± 0.02 in Crowd without changing those, so B-07's target is
  read on edge-planned trials (DECISIONS), all trials reported beside it.
- A pure target shift would put Crowd's target at the 0.65 floor (floor easing and flow's event floor check on most
  trials) → the plan's prediction is calibrated per exercise instead (E.model.cal, logits on the hearing term).
- Stimuli as built (tests/sim/calib.mjs, 32 × 35, no calibration): edge-planned off target Crowd +0.042/+0.041 (off/full
  surprises), Far +0.025/+0.022, Repair +0.043/+0.047, Seek +0.040/+0.048, Strange +0.012/+0.008, Voices +0.017/+0.016,
  Echo +0.004/+0.008, Conversation −0.037/−0.007 (planned 0.68–0.70: easiest levels and change costs; observed ≈
  planned). flow.deliveredP re-predicts with the uncalibrated learner model where a generator delivers another setting:
  Conversation 59–64 %, Repair 14 %, Far 4–8 %, Voices 5 % (requests 18:39: one line in flow.js; controller exports
  calibrate()).
- RV12-play M3: wild.stormy also needs the exercise's measuring week over (7 days from its first training day, dose
  tallies; v1days counts as over); new wild.weekOver. Test: tests/unit/engine-fixp12.test.mjs (Crowd opens on its
  eighth day, Far three days later; a Storm set in the week plays as Edge; 1.0 history; still blocked → shut), in three
  time zones; fails on 4c5ce9a. fixE12's engine-scene "E2 Storm" fixture needs one line (requests 18:44).

## 2026-12-17 19:15 UTC — committed e8dc4da (B-07, RV12-play M3, stage skip), requests ee368f0/cd17b22
- B-07 values (E.model.cal): crowd 0.45, far 0.23, strange 0.18, repair 0.30, echo 0.05, seek 0.15, voices 0.19,
  conversation 0. Evidence so far (edge-planned trials, observed − 0.72):
  - synthetic, scenes off, 40 × 42: candidate set CAL3 (repair 0.34, echo 0.07, conversation 0.03, rest as above)
    salt fxp-c crowd +0.003, far +0.011, voices +0.006, strange −0.001, echo +0.016, seek −0.008, repair −0.006;
    salt fxp-d −0.008, −0.010, −0.002, −0.003, −0.005, −0.015, −0.012 (same salts uncalibrated: +0.041/+0.028,
    +0.036/+0.022, +0.026/+0.021, +0.024/+0.025, +0.013/−0.002, +0.021/+0.010, +0.036/+0.029).
  - stimuli as built, 32 × 35, CAL3, seed cb3, surprises off / full: crowd −0.004/+0.005, far −0.007/−0.003, repair
    −0.008/−0.012, seek +0.017/+0.011, strange −0.001/+0.005, voices −0.003/+0.003, echo −0.028/−0.032,
    conversation −0.062/−0.018 (its plans sit at 0.68–0.69: observed − planned −0.025/+0.013).
  - Same salts with and without calibration: learning unchanged (fxp-c reached +1 dB-eq 0.61 vs 0.60, gain 1.944 vs
    1.945; fxp-d 0.547 vs 0.532, 1.466 vs 1.469); trials planned below the floor fewer (2,355 → 1,294; 213 → 105);
    typed trials within 0.015–0.024 of the target, ≤ 0.6 % below the floor.
  - Side effect to report: plateau cards fire about 40 % less often in the calibrated sims (firings 35→21, 53→31,
    69→41 on three salts; true stalls caught 11→6, 18→13, 24→17; false alarms 4→2, 2→0, 2→1).
- Final validation running (values above): run.mjs salts fxp-e, fxp-f; calib.mjs seed cb4 off and full (+ Wild Night
  pass); drift.mjs seeds fxp-dr1, fxp-dr2 with and without calibration; R16 seeds fxp-r16a, fxp-r16b; paired
  surprise.mjs 48 × 28 seed fxp-p1 (outputs in /tmp/fixP12, not committed).

## 2026-12-17 20:23 UTC — B-07 against B-09 and R16: the calibration strength (runs in /tmp/fixP12, not committed)
Edge-planned trials, observed − 0.72, synthetic learners (run.mjs, 40 × 42, scenes off):
| strength | salts | crowd | far | repair | voices | strange | echo | seek |
| 0 | a c d | +.038 +.041 +.028 | +.037 +.036 +.022 | +.046 +.036 +.029 | +.027 +.026 +.021 | +.034 +.024 +.025 | +.013 +.013 −.002 | +.019 +.021 +.010 |
| 1.0 | e f (c d ≈) | −.006 +.002 | +.004 +.011 | −.005 +.008 | +.004 +.004 | +.004 +.018 | +.011 +.015 | −.026 −.001 |
| 0.7 | g h | +.011 +.009 | +.013 +.017 | +.011 +.016 | +.004 +.010 | +.009 +.020 | +.011 +.027 | −.005 −.004 |
| 0.5 | g h | +.020 +.022 | +.021 +.019 | +.010 +.024 | +.019 +.021 | +.015 +.028 | +.010 +.023 | −.002 +.012 |
Stimuli as built (calib.mjs, 32 × 35) at 1.0: cb4 off/full crowd +.020/+.012, far −.007/−.016, repair −.002/−.003,
voices +.004/−.011, strange −.007/−.006, echo −.014/−.033, seek +.030/+.024, conversation −.030/−.017 (its plans sit at
0.683/0.694). Wild Night pass (32 nights): 271/316 event trials planned with their cost (the rest: zero-cost tail sounds),
event trials planned 0.735, observed 0.729; plans below 0.8 where the easiest levels cap them (anchors 0.736).
Non-learners (drift.mjs, 24 stalled × 56 days, pooled signed median shift in steps; target ±0.5), seeds dr1 / dr2:
strength 0: +0.195 / +0.250 · 0.5: +0.431 / +0.326 · 0.7: +0.403 / +0.716 · 1.0: +0.575 / +0.573 (on dials present in
both runs, weighted: 0.23/0.34 → 0.34/0.38 → 0.33/0.55 → 0.43/0.59). Stalled learners' edge planned − observed: 0: −0.021/
−0.023, 0.5: −0.003/−0.004, 0.7: +0.005/0, 1.0: +0.011/+0.008 (the mixed calibration overshoots for non-learners).
R16 (game-simlib --r16, 12 + 12 × 56 days), unsupported counted rungs at days 28/56, seed r16a: 0: 0 %/0 % · 0.5: 8.3 %/
8.3 % · 0.7: 4.2 %/4.2 % · 1.0: 8.3 %/12.5 %; seed r16b 1.0: 0 %/0 %. One player is 4.2 %: noisy; larger runs going.
Paired never-lower-a-dial (surprise.mjs --paired 48 × 28, strength 1.0): seed p1 −0.123 (53 % ± 1.8 % lower), seed p2
−0.324 (57 % ± 1.8 %): per exercise without events or changes the noise floor reads ±0.3–0.5 (Voices −0.47, Strange
+0.28, Seek −0.28); Far −1.10/−0.68 and Crowd −0.53/−0.45 on both seeds (change trials); same seed without calibration
and at 0.5 going.
Plateau cards at 1.0 fire about 40 % less (PB share of stalled learners' sets 0.212 → 0.252).

## 2026-12-17 21:01 UTC — final: the calibration ships at half strength (DECISIONS 20:39 UTC), FRESH-12 L2, checks
- Half strength (crowd 0.225, far 0.115, strange 0.09, repair 0.15, echo 0.025, seek 0.075, voices 0.095,
  conversation 0): edge-planned observed − 0.72 (run.mjs 40 × 42) salt g: crowd +.020, far +.021, repair +.010, voices
  +.019, strange +.015, echo +.010, seek −.002; salt h: +.022, +.019, +.024, +.021, +.028, +.023, +.012 (uncalibrated
  +.010 … +.046); all non-anchor trials accEdge 0.755/0.757 (uncalibrated 0.757–0.769, review's 0.778).
- B-09 drift at half strength +0.431/+0.326 (target ±0.5; uncalibrated +0.195/+0.250, full +0.575/+0.573). R16 at half
  strength: seed r16a 8.3 % (24 players), r16b 0 %, r16c 0 % (48 players; uncalibrated 0 %): 2 of 96 players pooled.
- R14 memory responders (tests/sim/items.mjs, 12 × 28, variety low and high, default and six-option steps): every row
  within target. Generator checks on the stimuli as built (run.mjs --real --skip-sim, 10,000 trials each): solvers 0
  failures; shortcut flags crowd 0/30, far 0/31, strange 1/64, repair 0/21, echo 0/29, seek 0/20, voices 0/18,
  conversation 5/25 (the R13 talker responders without a sampling allowance, RV12-science L4; generator-level, no
  planner code involved).
- L1 (never lower a dial, surprise.mjs --paired 48 × 28): seed p1 −0.123 (full strength), seed p2 −0.324 (full) and
  −0.378 (half): below −0.25 on p2 at both strengths, so not the calibration; the exercises with events or changes read
  lower on both seeds (Far −0.68/−1.10/−0.56, Crowd −0.45/−0.53/−0.44, Echo −0.11/−0.69/−0.90) against ±0.3 for those
  without (Seek, Strange, Voices). Passed to fixE12 and the lead (requests).
- FRESH-12 L2: stage.js condition label for Crowd's level dial "Loudness gap" (engine-backlog12 test); the bar's phrase
  is unchanged (shared with the game's venue texts and other owners' tests).
- engine-follow "B2 runs" now allows learner.heldPlan's delivery-limit case (tmr at 0 dB with its estimate past it: the
  held step learns fully), which calibrated plans reach more often. Unit: engine 201/201 at the half-strength tree.
- Full unit suite on the working tree at 059d620 (others' uncommitted files included): 658/658 passed (21:32 UTC).
  Browser suites not run: the changes are engine-only (controller, plateau, stage, wild, dials) and the machine ran at a
  load of 10–17 for most of the round.
