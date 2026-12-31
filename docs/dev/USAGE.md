# USAGE: what each subagent cost and found (from 1.3 on)

One line per finished subagent. "Found" counts problems it reported, "serious" those that would reach a player as a wrong
answer key, a second right answer, a shortcut, a dead end or lost progress, "missed by the other" what a second reviewer of the
same version did not have. Tokens as the harness reports them when the agent stops. Times are UTC.

| Date | Job | Model | Effort | Tokens | Covered | Found | Serious | Missed by the other |
|---|---|---|---|---|---|---|---|---|
| 2026-12-30 | 1.3 ideas D: the mix, what is missing | Fable | high | 286k | planner, Home, Exercises, Settings | – | – | – |
| 2026-12-30 | 1.3 ideas C: how progress should feel | Fable | high | 283k | first session, simulated days 3 to 60, Results, Home, Progress | 4 faults seen on the way | 0 | – |
| 2026-12-30 | 1.3 research B: pace, dose, choice (searches only; a first try was stopped at a page approval, tokens unknown) | Opus | high | 231k | R23, planner exposure | – | – | – |
| 2026-12-30 | 1.3 papers: self-controlled practice, adaptive or self-chosen, chosen difficulty (R24) | Opus | high | 122k | 3 papers, 2 in full | – | – | – |
| 2026-12-31 | 1.3 speed study A (R22, speed.mjs); interrupted twice, tokens of the last run | Opus | max | 513k | engine, planner, level rule | 6 faults | 6 | – |
| 2026-12-31 | 1.3 plan check (RV13-plan), tokens of the last run | Fable | max | 273k | plan, contracts draft | 34 | 7 | – |
| 2026-12-31 | 1.3 check of the contracts (RV13-contracts) | Fable | max | 714k | contracts, plan, store, planner, game rule | 45 | 8 | – |
| 2026-12-31 | 1.3 build: planner and mix (interrupted twice, tokens of the last run) | Opus | max | 176k | js/engine/mix.js, planner.js, checks 9 to 12 | 1 fault of the engine (set-aside taps) | 0 | – |
