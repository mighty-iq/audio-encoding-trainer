# Brief fix3-game — the level counts growth (R16), mark and season texts

Written 2026-12-04 01:02 UTC by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`js/game/**`, `tests/unit/game*`, `tests/e2e/game_*.py`; appending to `docs/dev/progress/game.md`,
`docs/dev/DECISIONS.md`, `docs/dev/requests.md`. Others in the same checkout now: fix3-items, fix3-conv
(`js/engine/items/**`, stimuli), fix3-engine (rest of `js/engine/**`, sims), fix3-ui (shell, exercise views, Lab,
Seek). Commit only your paths.

## Read first
CONTRACTS-v1.1.md §0, §1, §7 (R10, R12, R14 c, R16), §9 (M5 game); docs/dev/reviews/RV11-science.md (H2, and its
"Reproduce" section), docs/dev/reviews/RV11-claims.md (C11-01, C11-02, C11-09, C11-11), docs/dev/reviews/FRESH-B-11.md
(M6); docs/dev/progress/game.md (m5-game and later notes); PLAN-v1.1.md C1–C8 and B8.

## Tasks
1. R16: rungs passed by the end of the measuring week are the start (shown as "where you started", not counted); a
   later rung counts when the careful value from a recent window of fixed size beats the start's careful value
   (frozen at the end of the measuring week) by at least one step, on two training days; marks are never taken away.
   Fix the C3 check's "truth" so it is per mark against each dial's own true ability (tests/unit/game-simlib.mjs).
   Check with new seeds: 12 non-learners and 12 improvers × 56 days; a non-learner's median level at day 56 ≤ 10 % of
   an improver's; ≤ 5 % of players hold a confirmed mark their ability does not support. Report the medians at days
   7/14/28/42/56 for both groups, before and after. Save migration: existing 1.1-dev saves keep their confirmed marks
   (never taken away) but a recomputed start applies from now on; 1.0 saves still load.
2. R14 c: marks, the level, personal bests and yardstick claims skip trials whose spec has `meta.memoryPossible ===
   true`.
3. C11-01: mark texts on level-based dials say the real step size ("half a level", "one level", "1.5 levels"); fix
   tests/unit/game-v11.test.mjs:108-113 accordingly; refresh the stale file header (RV11-science M6).
4. C11-02: the season texts name both placebo-controlled game studies we have notes for (R1:116), e.g. "In the
   placebo-controlled game studies we know of, the gains were gone one to two months after play stopped".
5. C11-09: replace "Compare with friends in the Chimera community" by an invitation in the fixed form (built by the
   Chimera community, post your card there, the link https://discord.gg/chmr); say nothing else about Chimera.
6. C11-11: decide whether the season goal grows the exercise trained most or most recently (follow the plan; if the
   plan is silent, "most in the last 14 days"), make the code do it, and tell the lead the wording for the guide.
7. FRESH-B M6: "This week · N sessions" and the rhythm lines count only sittings with at least one complete set; a
   partial one-trial set is not a session. If the text lives outside js/game, tell the lead which file.

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Unit `node tests/unit/run.mjs`; browser `tools/with-browser.sh
python3 tests/e2e/run_all.py --only=game` (rerun a timing-only failure alone). Requests: SendMessage to "main" plus a
line in docs/dev/requests.md. No streaks, nothing that counts days in a row, nothing that punishes a missed day.
Append a dated note to docs/dev/progress/game.md. Reply in under 200 words: the R16 numbers before/after, tests, open
issues.
