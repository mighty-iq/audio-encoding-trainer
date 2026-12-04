# Brief fix3-engine — typed answers commit to one guess (R15), learner and planner follow-ups

Written 2026-12-04 01:12 UTC by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`js/engine/**` except `js/engine/items/**` (fix3-items and fix3-conv own those); `tests/sim/**` except `items.mjs`,
`shortcuts.mjs`, `beds.mjs` (fix3-items) and `conversation.mjs` (fix3-conv); `tests/unit/engine*` except
`engine-items*` and `engine-conv*`; appending to `docs/dev/progress/engine.md`, `docs/dev/DECISIONS.md`,
`docs/dev/requests.md`. Others in the same checkout now: fix3-items, fix3-conv, fix3-game (`js/game/**`), fix3-ui
(shell, exercise views, Lab, Seek). Commit only your paths.

## Read first
CONTRACTS-v1.1.md §0, §1, §7 (R4–R17; R15 is yours, R14 c and R16 touch your code); docs/dev/reviews/RV11-science.md
(all of it); docs/dev/reviews/FRESH-A-11.md (M4); docs/dev/progress/engine.md (m4-engine, fix-1, fix-2 notes);
js/engine/typed.js, answers.js, learner.js, planner.js, stage.js.
Do not open /tmp/rv11sci-private/ or any file the science reviewer wrote outside the repository: those cases are the
held-out set the lead uses to check your scorer.

## Tasks
1. R15 in js/engine/typed.js: a slot is a hedge (wrong, feedback "two answers: pick one") when the line also holds
   another candidate for it (another word of the slot's options or reachable pool, another voice's word from the mix,
   another number in a number slot); harmless extras stay free. Fix M2 (the typo rule accepts real words: match the
   edit limits of tools/audio/phon.py's real-word list, so "manager" ≠ danger, "pardon" ≠ garden), M3 (numbers in
   every common form: "nineteen forty five" = 1945 = "nineteen forty-five"), M7 (times with am/pm attached or spaced:
   "6:30pm", "8 pm", "12pm", "half past six"), and the Low list (joined or split compounds, short phonetic spellings,
   names the app does not know must not match a known name by edit distance alone, "Zoë", irregular plurals, "im",
   hidden-option partial answers). Write your own new test cases (unit) from the app's real items; the lead checks
   agreement on a held-out set (target ≥ 95 % on clear decisions).
2. tests/sim/answers.mjs: a hedging responder ("narrowed to two", "narrowed to three", "typed the options") must score
   no more than a committing responder in every exercise with a typed step.
3. M4: typed slots use B9's guessing floor 1/(1+k) where the tapped step would (Crowd, Voices), and the typed offset
   may go below 0 when typed answers are not harder there (answers.js:105), so typed answers no longer inflate Crowd.
4. M5: the simulated learners type at the planned rate (tests/sim/learners.mjs), so the C3 game checks and the
   staircase sims see typed answers. Tell the lead the planned vs observed typed shares afterwards.
5. R14 c interface: the learner, thresholds and plateau evidence skip trials whose spec has `meta.memoryPossible ===
   true` (still logged and shown as trained); fix3-items and fix3-conv set the flag; fix3-game skips them for marks.
6. Stage gates count training days by the sitting's start date, so a sitting across midnight is one day (Low).
7. FRESH-A M4: the first-week planner opens a new player's first session with Crowd (the owner's first priority and a
   shorter tutorial than Far); keep the rest of the first-week order and say what changed.

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Unit `node tests/unit/run.mjs`; sims `node tests/sim/run.mjs`
(all responders); browser suites that touch typed answers through `tools/with-browser.sh python3 tests/e2e/run_all.py
--only=ex_a` and `--only=ex_b` (rerun a timing-only failure alone). Requests: SendMessage to "main" (the lead
relays) plus a line in docs/dev/requests.md. Append a dated note to docs/dev/progress/engine.md after each task. Reply
in under 200 words: hedging responder before/after, your own agreement count, test counts, open issues.
