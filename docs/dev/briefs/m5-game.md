# Brief m5-game — Earshot 1.1 game layer M5 (written 2026-12-03 UTC by the lead)

You own `js/game/**`, `tests/unit/game*`, `tests/e2e/game_*.py`, and the screens and cards the game registers
(CONTRACTS.md §11: ES.ui.screens, game cards; the shell renders them). Others work at the same time: m4-engine
(js/engine, tests/sim), m4-ui (shell paths, js/ex), m6-lab (js/lab), m6-stimuli (data, audio): never edit their
files; ask through dated entries in docs/dev/requests.md (e.g. yardstick sets from the planner, a Home slot).
Read first: CLAUDE.md, CONTRACTS-v1.1.md (§0, §9 your contract), PLAN-v1.1.md C1–C8 and B8 (the approved spec with
its studies), docs/research/v1.1/R8-game-features.md, docs/dev/progress/game.md (1.0, M0 and m12-ui notes; the weekly
ramps may need recalibrating), RULES-derived rules in CLAUDE.md (no streaks or anything counting days in a row,
Chimera invitations at personal bests, marks, season ends and exports, never during a set; share cards carry no name
but the nickname).

Tasks: everything in CONTRACTS-v1.1 §9 (C1 Earshot level from confirmed marks with an uncertainty band, C2 skill
meters with next-mark bars and the yardstick sets, C3 honest start, C4 seasons, C5 weekly plan and welcome-back gift,
C6 ghost race and crew card, C7 encore marks, surprise firsts and the weekly variety recap, C8 daily minute, B8 the
keep-it rhythm and Lab re-check), the game record v2 with migration from v1, and the calibration sims (a simulated
non-learner gets a personal best in ≤ 10 % of sessions; the level overclaims for ≤ 5 % of simulated players; use or
extend tests/sim through requests to m4-engine, or keep game-side sims under tests/unit/game*). Every number in a
text matches the code. Unit tests and `--only=game` browser tests pass with new checks. Commit your paths only
(CONTRACTS-v1.1 §0 command, TZ=UTC on the git command, pathspec); never push; no home-folder paths in committed
files. Append a dated note to docs/dev/progress/game.md. Reply in under 250 words.
