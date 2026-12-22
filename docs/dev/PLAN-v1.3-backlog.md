# PLAN v1.3: backlog of items deferred during 1.2

Started 2026-12-17 16:06 UTC. One line per item: where it was decided, what is open, and the files it touches.

| Id | Source | Open item | Files |
|---|---|---|---|
| C-01 | DECISIONS 2026-12-17 16:06 UTC | Music beds with vocals (a real party sings): no clean source was reachable in 1.2; a generated fallback (music with TTS vocals) needs the owner to listen first | tools/audio/**, data/** |
| C-02 | stimuli12 D2 | Measured room responses from a second corpus (the owner was asked about a host in 1.2 and has not answered); 1.2 uses simulated rooms as a fallback | tools/audio/**, data/** |
| C-03 | RV12-science L2; backlog B-09 | Crowd's tmr estimate drifts about +1.1 to +1.4 steps for simulated non-learners (pooled drift +0.22 to +0.27); 1.2 adds no rise | js/engine/learner.js, tests/sim/drift.mjs |
| C-04 | RV12-science L5 | Other-language crowds reuse the same talkers across languages, so a held-out language is new in language but not in voices | tools/audio/**, data/** |
| C-05 | fixL12 (2026-12-17) | No in-app viewer for pooled recovery files: one player's recovery change cannot be detected within weeks at 1.2's surprise rates (R18 §6.3: about 600 words a period), so the change verdict lives in pooled exports | js/lab/** |
| C-06 | RV12-recheck N4 | tests/sim/learners.mjs draws each dial's true threshold from the same random stream as the answers, so `--paired` runs are not paired; give the truths their own stream before using the paired check as a gate again | tests/sim/learners.mjs, tests/sim/surprise.mjs |
| C-07 | RV12-recheck (the Far question) | Event trials are not evidence, so Far loses 20–28 % of its evidence trials and tracks a rising listener more slowly (about 0.3 step in sims); count an event trial's 'clear' scored words as evidence | js/engine/evidence or flow, tests/sim/** |
| C-08 | RV12-recheck N5 | An event trial's plan can lower the run's held step and set a capped set's caps (controller.js:481, :503, :511; 8.5 % of event plans against 0.17 % of plain ones); no effect on estimates was measurable | js/engine/controller.js |
| C-09 | RV12-recheck N3 | Conversation's surprises at rungs 1–2 play almost all in the tail, after every key word (the trade-off of the M3 fix); find placements that keep the answer-position independence and land between turns | js/engine/events.js, js/engine/items/conversation*.js |
| C-10 | DECISIONS 2026-12-22 13:38 UTC | The render-time budgets measure milliseconds on whatever machine runs them; scale them by a fixed reference loop so that a slower host does not fail them | tests/unit/audio-budget*.test.mjs |
| C-11 | RV121 L7, L8 | Back on the welcome that opens at every start leaves the app, and an update waits while another Earshot window stays open: both kept in 1.2.1; look again if players report them | js/core/backkey.js, js/core/pwa.js |
| C-12 | RV121b, fresh player on Android | Seek's Trace: a board given up before the finger leaves the start ring is stored with a tracking error of about 0 m (`after()` pushes it into the history and into the yardsticks), so giving up flatters the tracking meter and can fake a gain between yardstick boards. Leave such boards out of both lists (they still count as a miss), decide what to do with the stored ones, and have the scoring change reviewed twice. 1.2.1 only corrects the sentence shown after the board | js/engine/items/seek.js, js/game/marks.js, tests/sim/** |
