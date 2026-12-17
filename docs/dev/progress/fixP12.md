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
