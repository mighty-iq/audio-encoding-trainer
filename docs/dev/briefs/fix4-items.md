# Brief fix4-items — the stimuli re-check's findings (fix round 4)

Written 2026-12-04 by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`js/engine/items/**` except `seek.js` (fix4-ui's); `tools/audio/**` except `phon.py`; `data/**` and `audio/**`
(generated only) except `data/phon.js`, which fix4-engine rebuilds now (if your publish rewrites it, restore the
committed version before you commit); `licences/**` and `tools/build-licences.mjs` (regenerate js/ui/licence-texts.js
with it: that one generated file is yours for this task); `tools/build-single.mjs`; `tests/sim/items.mjs`,
`tests/sim/shortcuts.mjs`, `tests/sim/beds.mjs`, `tests/unit/engine-items*`; `docs/dev/STIMULI.md`,
`LICENSES-ASSETS.md`; appending to `docs/dev/progress/stimuli.md`, `docs/dev/DECISIONS.md`, `docs/dev/requests.md`.
Others now: fix4-engine (rest of js/engine, phon.py, data/phon.js), fix4-ui (shell, exercise views, Lab, game, Seek),
a guide builder (docs/guide, README, announcement). Commit only your paths.

## Read first
CONTRACTS-v1.1.md §0, §7 (R14 especially); docs/dev/reviews/RV11b-stimuli.md (all findings);
docs/dev/progress/stimuli.md (fix3-items' notes: pipeline, render lock ../stimwork/render.lock, publish steps);
docs/dev/STIMULI.md (R14 section).

## Tasks
1. S11b-01 (high): Voices "Who is talking?" must not be answerable from the last answers: pick the options first,
   then draw the target uniformly among them (or keep recent targets out of the options as well); add the
   "drop the last 1 / last 3 answers" responders to tests/sim/shortcuts.mjs; within chance + 0.05 in every week.
2. S11b-02: training must not hold the Lab's weekly Two-voices sentences (two Repair frames and one Conversation turn
   nearly match). Prefer changing the training side (drop or re-text the two frames; re-text and re-voice the one
   Conversation turn with tools/audio/render_conversation.py under the render lock) so the probe stays as it is; add
   a build-time check that no training text shares a near-match with any Lab probe sentence.
3. S11b-03: Repair's strong-context gap length must not give away the ending: make the masked span independent of
   the actual ending (for example the longest ending of the frame's set), or choose endings of equal syllable count;
   add the syllable-counting responder to the sims (within chance + 0.05).
4. S11b-04: at the six-option step, picking from the largest rhyme group must not beat 1/4 + 0.05 (Far): balance the
   extra options.
5. S11b-07: replace "cracker" in its Strange family (re-render that family's sentences under the render lock; the
   voice ships only with its whole crossed set).
6. S11b-06, S11b-05 if cheap; S11b-08 (names of the other sex) only if it needs no re-render: log it otherwise.
7. S11b-09: AIR's own MIT notice travels with the app (licences/ and tools/build-licences.mjs).
8. S11b-10: tools/build-single.mjs warns at R14's 31.0 MB budget and fails above 32 MiB.
Checks: R14 responders as before (tests/sim/items.mjs), solvers 0 failures with `--real`, unit tests, validate.py,
single file ≤ 31.0 MB, first visit ≤ 3.6 MB compressed.

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Publish packs atomically. Heavy renders only under the render
lock. You cannot message other builders: requests go into docs/dev/requests.md; say so in your reply. Append dated
notes to docs/dev/progress/stimuli.md (resumable). Reply in under 250 words: before/after per task, tests, open issues.
