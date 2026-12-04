# Brief fix3-core — sound packs never load mid-set (D1), one storage budget, save robustness

Written 2026-12-04 01:04 UTC by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`js/engine/packs.js`, `js/engine/migrate.js`, `js/core/store.js`, `js/core/store-merge.js`, `js/core/store-schema.js`,
`js/core/loader.js`, `js/core/pwa.js`, `js/ui/packgate.js`, `js/ui/session-store.js`, `tests/unit/core*`,
`tests/unit/pwa*`, `tests/unit/engine-packs*` (yours or new), `tests/e2e/shell_packs.py`, `tests/e2e/pwa.py`;
appending to `docs/dev/progress/shell.md`, `docs/dev/DECISIONS.md`, `docs/dev/requests.md`. Others in the same
checkout now: fix3-items (all item generators; it will make babble, masker and bed draws use only loaded packs),
fix3-conv, fix3-engine (rest of js/engine), fix3-game (js/game), and soon fix3-ui (rest of js/ui, js/ex, js/lab, css,
index.html). Commit only your paths.

## Read first
CONTRACTS-v1.1.md §0, §1, §7; docs/dev/reviews/RV11-code.md (all of it); docs/dev/reviews/RV-code.md M10 (1.0);
docs/dev/progress/shell.md (m4-ui D1 notes) and pwa.md; PLAN-v1.1.md D1.

## Tasks
1. RV11-code H1 (D1): a set never waits for a pack between trials. The gate loads, before the set, every pack its
   trials' targets need (Far's open sentences need `natural`, Conversation's café beds need `beds`: check every
   exercise and stage), and fix3-items makes babble, masker and bed draws take only clips of loaded packs (in Node,
   without a loader, everything counts as loaded). Agree the helper with fix3-items through the lead if you need one
   from js/core/loader.js (for example `ES.core.loader.isLoaded(name)`). The Daily minute and yardstick sets get a
   packs field (fix3-game writes it; tell the lead the shape). Make tests/e2e/shell_packs.py count every pack a set
   loads after its first trial starts (must be none), not only the three it holds back. First session stays ≤ 3.6 MB
   compressed.
2. RV11-code M1: one storage budget across all records (about 2.2 M characters together, under a 2.5 M quota): a
   slimmer stored trial row (leave out what the export can rebuild from the log, or keep fewer rows), about 100 full
   log entries, the learner's growing maps (conf, bedx, items) capped by age or count at the store level (ask
   fix3-engine or fix3-items through the lead if a cap needs their code), NEAR_FULL_CHARS set to the budget, and the
   M10 test: a simulated year of daily 1.1 play against a 2.5 M-character quota with no failed write. Saves stay
   compatible: 1.0.0, 1.0.1 and 1.1-dev saves and backups load and import without loss of anything the app shows.
3. RV11-code L1: the service worker's background download pauses while a set plays and resumes after it.
4. RV11-code L2: the saved set state keeps the scored trials waiting for their listen-only block, so a reload keeps
   the block.
5. RV11-code L6: tests/unit/pwa.test.mjs fails (not warns) on a stale sw.js when run with `--release` (the lead runs
   that before pushing `main`).
6. RV11-code L7: a v1 → v2 migration that throws keeps the v1 data and is not saved as v2; the player sees one plain
   line and the export still works.

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Unit `node tests/unit/run.mjs`; browser suites through
`tools/with-browser.sh python3 tests/e2e/run_all.py --only=shell` and `tools/with-browser.sh python3 tests/e2e/pwa.py`
(rerun a timing-only failure alone). If index.html must change (a script added), message the lead: fix3-ui owns it.
Requests: SendMessage to "main" plus a line in docs/dev/requests.md. Append a dated note to docs/dev/progress/shell.md.
Reply in under 200 words: packs loaded mid-set before/after, storage numbers, tests, open issues.
