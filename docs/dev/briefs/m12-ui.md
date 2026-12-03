# Brief m12-ui — Earshot 1.1, the interface for M1 and M2 (written 2026-12-03 UTC by the lead)

You own the shell paths (CONTRACTS-v1.1 §1: index.html, css/**, js/core/**, js/ui/**, js/app.js, tools/build-*.mjs,
shell e2e tests), `js/ex/**` and `js/game/**` with their tests. m1-engine and m2-items are still working in
js/engine/** and tests/sim/**: never edit those; coordinate through dated entries in docs/dev/requests.md. Read first:
CLAUDE.md, CONTRACTS.md, CONTRACTS-v1.1.md (§0, §4, §6, §7), docs/dev/PLAN-v1.1.md (A1, B1–B4, B6, D9), the OPEN
requests to shell, exA, exB, game and guide in docs/dev/requests.md (notably m1-engine 16:18 UTC and m2-items 15:53
UTC on 2026-12-03; m0 entries are done), docs/dev/progress/{shell,exA,exB,game}.md.

Tasks: carry out every open request addressed to the shell, exA, exB or game: the annotate call after each trial's
render, dialPhrase with the trial's dials, new ladder levels, the condition label shown before each trial and static
during playback (optional "run k of n"), listen-only blocks (render, play in order with words on screen while the
player rests, Next/End stop early, then flow.heard), planner 1.1 (≤ 3 exercises a sitting, the plan note, interludes
retired), "Today's amount reached" per exercise (never minutes), store v2 migrations (learner, log, trials) with the
1.0.0 save fixture and a 1.0.1 save loading unchanged, trial rows through ES.engine.features.row, one plateau card per
session, and the exercise and game texts that A1, B5 and D9 change (every number must match the code). Live voices
appear to the player only through `cond.label` and the dial phrases; nothing decorative moves during a stimulus.
Keep the 360×640 no-scroll trial layout, the two-minute start and the Chimera rules (never during a set). Run
`node tools/build-index.mjs` after adding scripts. Tests: unit, and the browser suites --only=shell, ex_a, ex_b, game,
with new checks for each task; report counts. Append dated notes to docs/dev/progress/{shell,exA,exB,game}.md.
Commit your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC, pathspec); never push; no home-folder paths in files.
Reply in under 250 words: what changed, test counts, anything still open.
