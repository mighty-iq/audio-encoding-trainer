# Brief fix4-engine — typed rounds at the floor, real words as typos (fix round 4)

Written 2026-12-04 by the lead (time from `date -u` in the commit). Times you write: from `date -u` (the container
clock is not UTC).

## Your paths (only writer until you report)
`js/engine/**` except `js/engine/items/**`; `tools/audio/phon.py` and the file it builds, `data/phon.js` (run only the
phon step, never the whole pipeline); `tests/sim/**` except `items.mjs`, `shortcuts.mjs`, `beds.mjs`,
`conversation.mjs`; `tests/unit/engine*` except `engine-items*` and `engine-conv*`, plus `tests/unit/score-typed*`;
appending to `docs/dev/progress/engine.md`, `docs/dev/DECISIONS.md`, `docs/dev/requests.md`. A guide builder works in
the same checkout on docs/guide/**, README.md and docs/dev/announcement.md; reviewers may commit files under
docs/dev/reviews/. Commit only your paths.

## Read first
CONTRACTS-v1.1.md §0, §7 (R14–R17); docs/dev/reviews/RV11b-science.md (H2, H3, M1 and the Lows that touch the engine);
docs/dev/progress/engine.md (fix3-engine's notes: R15, typed floors, sims); js/engine/answers.js, controller.js,
typed.js; tools/audio/phon.py.

## Tasks
1. RV11b-science H2: no typed round is planned below the 0.65 floor. Before a set takes a format, check its planned
   p at the easiest levels; below the floor, play the step below for that set (typed → tapped, six options → four) and
   let the format ladder step back after a few such sets (answers.js:85 only steps up today). Echo may ask one typed
   question per message instead of all of them if that is what keeps it above the floor. Check: in tests/sim/run.mjs,
   typed trials' planned accuracy within 0.05 of the target in every exercise, and the share of typed trials planned
   below the floor under 2 %. Keep R15's hedging responders at or below committing.
2. RV11b-science H3: R15's "a real word is never accepted as a typo of another real word" must hold on the sound-
   spelling path too: phon.py lists every common real word within the sound path's reach (same rough sound code,
   within the allowed edits + 2), keys built with the scorer's SPELL map ("centre"/"center"); rebuild data/phon.js;
   re-run the reviewer's scan idea (every real word in the app's lexicon typed against every answer word of real
   typed trials: none scores right unless it is a homophone of the answer). Keep ≥ 95 % agreement on your own cases;
   the lead re-runs the held-out set.
3. RV11b-science M1, if it fits in this round: Edge's observed accuracy runs +0.03 above planned (Far +0.05). Find
   the cause and bring planned and observed within ±0.02 overall, or report why not.
4. Any RV11b-science Low in your paths that takes minutes.

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Unit `node tests/unit/run.mjs` (490/490 now); sims
`node tests/sim/run.mjs`; browser suites through `tools/with-browser.sh python3 tests/e2e/run_all.py --only=ex_a` and
`--only=ex_b` for typed rounds. Append a dated note to docs/dev/progress/engine.md. You cannot message other builders:
write requests in docs/dev/requests.md and say so in your reply. Reply in under 200 words: before/after numbers for
each task, tests, open issues.
