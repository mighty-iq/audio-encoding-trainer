# Brief m6-conv — Earshot 1.1 Conversation exercise (D7) (written 2026-12-03 UTC by the lead)

You own the new files `js/engine/items/conversation.js` (it also registers the exercise's dials into
ES.engine.dials at load, so you never edit js/engine/dials.js, which another builder may be editing), `js/ex/conversation.js`,
`tests/unit/engine-conv*`, `tests/e2e/ex_conv*.py`. Others own everything else; coordinate through dated entries in docs/dev/requests.md (e.g. the
planner and condition table entries from the engine owner, the script index, a Home tile from the shell owner).
Read first: CLAUDE.md, CONTRACTS.md §5 and §11 (TrialSpec, exercise modules, tutorials), CONTRACTS-v1.1.md (§0, §6
shared shapes, §8 M4 typed answers, §10 D7), PLAN-v1.1.md D7 and A1–A7, docs/dev/STIMULI.md (the conversation pack
and its manifest fields from m6-stimuli), docs/dev/progress/exA.md and engine.md.

Task: the Conversation exercise as specified in CONTRACTS-v1.1 §10 (two or three talkers take turns, sometimes
overlapping by up to 0.5 s, in party noise; the player follows who is speaking and answers gist questions, closed set
below the top step and typed at the top; dials for noise level, talkers, overlap, voice similarity, live movement once
unlocked; the always-on floor; options after the sound; replay with the words after a miss; meta fields per §6; a
two-minute tutorial ending with the Chimera link; bet tag "following a conversation", marked under-tested). Unit tests
(generator, solver: 0 failures on 10,000 seeds; shortcut responders within chance + 0.05), a browser test of the
tutorial and a scored set at 360×640. Commit your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC on the git command,
pathspec); never push; no home-folder paths. Append dated notes to docs/dev/progress/exA.md and engine.md. Reply in
under 200 words.
