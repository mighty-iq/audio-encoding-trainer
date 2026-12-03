# Brief fix-1 — Earshot 1.1 integration follow-ups (written 2026-12-03 UTC by the lead)

You own, for this task only: `js/engine/**` (except nothing is excluded now), the shell paths (CONTRACTS-v1.1 §1),
`js/ex/**`, `js/lab/**`, `js/audio/**`, their tests, and appending to `docs/dev/DECISIONS.md`. Two builders are still
working: m5-game in `js/game/**` and m6-stimuli in data/, audio/ and tools/audio/: never edit their files; coordinate
through dated entries in docs/dev/requests.md. Read first: CLAUDE.md, CONTRACTS-v1.1.md (§0, §7 rulings R4–R9),
docs/dev/progress/{engine,shell,exA,exB,lab,audio}.md, and the OPEN requests in docs/dev/requests.md dated
2026-12-03 18:00 UTC or later that are addressed to the shell, the engine, m4-engine, m4-ui, exA, exB, lab or audio
(m4-ui, m4-engine, m6-seek and m6-lab have finished; their open requests are now yours).

Tasks:
1. Seek Trace follow-ups: keep `learner.state.trace` on reload (engine) with a store merge rule (shell); Seek plateau
   counting; Seek's per-trial time 30 → 45 s; add ex_b_trace.py to run_all; a Home entry for the Trace board if the
   shell has none.
2. The Lab's packs no longer come with the page (D1): show the "Loading sounds…" card before a Lab check needs them,
   in the Lab's own flow, using ES.core.loader.
3. Ruling R8 amendment (lead): the fast-answer floor is 400 ms after the answers open (engine `fastFloor`), not 600:
   a choice among four to six visible options takes a genuine fast listener about half a second; update tests and
   the test helpers' waits.
4. Every other open request addressed to the finished builders, if it is in your paths; list in your reply any you
   leave open and why.
5. Decisions: read the "decisions to log" lists in docs/dev/progress/{engine,exB,lab,shell,audio,stimuli}.md since
   2026-12-03 and append them to docs/dev/DECISIONS.md, one dated line each with its reason (dates and times from the
   notes, UTC); never edit existing lines.
Tests: unit, sims affected by your changes, and the browser suites --only=shell, ex_a, ex_b, lab, audio. Commit your
paths only (CONTRACTS-v1.1 §0 command, TZ=UTC on the git command, pathspec; commit index.html with
`node tools/build-index.mjs --rev HEAD` when you add scripts); never push; no home-folder paths. Append dated notes
to the progress files you touch. Reply in under 250 words.
