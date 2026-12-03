# Brief m6-seek — Earshot 1.1 Seek Trace (D8) (written 2026-12-03 UTC by the lead)

You own `js/ex/seek.js`, `js/ex/seek-scene.js`, a new `js/ex/seek-trace.js`, `js/engine/items/seek.js`,
`js/audio/live.js` and their tests. Others own everything else; coordinate through dated entries in
docs/dev/requests.md. Read first: CLAUDE.md, CONTRACTS.md §4 (ES.audio.live) and §11, CONTRACTS-v1.1.md (§0, §10 D8),
PLAN-v1.1.md D8, docs/research/v1.1/R10-papers-read.md §4 (Whitton 2017: the tracing game, its ratchet and dose),
docs/dev/progress/exB.md and audio.md.

Task: the Trace board as specified in CONTRACTS-v1.1 §10 (keep a finger on a hidden path; the target voice is
clearest on the path and degrades smoothly with distance from it through continuous live audio; score = mean tracking
error, Seek's skill meter; a ratchet lowers the noise ceiling after each finished board; paths gain corners with
level; the search board stays as the second game; opt-in "Seek weeks"; the help text states the study's dose, median
35 h in 30–60-minute sittings, and that 1.0's Seek copied only the search part). Touch and mouse, 360×640, no
decorative motion while sound plays; frame timing logged for playtest. Unit tests for path generation, scoring and the
ratchet; a browser test that traces a path with synthetic pointer moves. Commit your paths only (CONTRACTS-v1.1 §0
command, TZ=UTC on the git command, pathspec); never push; no home-folder paths. Append dated notes to
docs/dev/progress/exB.md. Reply in under 200 words.
