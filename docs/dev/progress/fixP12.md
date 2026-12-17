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
