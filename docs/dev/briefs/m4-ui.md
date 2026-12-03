# Brief m4-ui — Earshot 1.1 interface for M4 and D1 (written 2026-12-03 UTC by the lead)

You own the shell paths (CONTRACTS-v1.1 §1: index.html, css/**, js/core/**, js/ui/**, js/app.js, tools/build-*.mjs,
sw.js, manifest.webmanifest, shell e2e tests) and `js/ex/**` with its tests. Others work at the same time: m4-engine
(js/engine, tests/sim), m5-game (js/game), m6-lab (js/lab), m6-stimuli (data, audio packs, tools/audio): never edit
their files; coordinate through dated entries in docs/dev/requests.md. Read first: CLAUDE.md, CONTRACTS-v1.1.md (§0,
§7 R4–R7, §8 M4, §10), PLAN-v1.1.md A2–A7 and D1, docs/dev/progress/{shell,exA,exB}.md (m12-ui's notes), the open
requests to the shell, exA and exB in docs/dev/requests.md (notably m4-engine's), docs/dev/STIMULI.md on pack stages.

Tasks:
1. D1 lazy packs: `ES.core.loader.pack(name) → Promise` that injects `audio/pack-<name>.js` once (classic script tag;
   works on Pages and from file:// in the multi-file build); index.html loads only the 'first' packs plus the code;
   the planner's `ES.engine.packsNeeded(plan)` decides what to load before a set starts (show a short "Loading
   sounds…" state, never during a stimulus; preload the beds a session needs); the single file still inlines every
   pack and never calls the loader; the service worker precaches everything for offline use after the first visit.
   Check: first session on Pages loads ≤ 4 MB (measure in a test with a local server).
2. M4 interface (CONTRACTS-v1.1 §8, fields from m4-engine): the typed answer field (phone keyboard leaves prompt,
   field and Done visible at 360×640: test with a 360×360 visible viewport), the Settings switch "Answer by tapping",
   six-option layouts at the hardest closed step, the "Not there" button on catch trials, the "I didn't catch it" key in
   Crowd and Far, the once-a-session "That was fast — did you hear it?" line, one strategy tip between sets.
   Tutorials never show typed rounds or catch trials; the two-minute start still holds (check with the e2e tutorial
   suites).
3. Index check: commit index.html after `node tools/build-index.mjs` whenever new scripts land (coordinate with
   m6-lab and m4-engine through requests.md).
Tests: unit and browser suites --only=shell, ex_a, ex_b pass with new checks for 1–2. Commit your paths only
(CONTRACTS-v1.1 §0 command, TZ=UTC on the git command, pathspec); never push; no home-folder paths in committed files.
Append dated notes to docs/dev/progress/{shell,exA,exB}.md. Reply in under 250 words.
