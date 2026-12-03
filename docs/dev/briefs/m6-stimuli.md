# Brief m6-stimuli — Earshot 1.1 content for M4 and M6 (written 2026-12-03 UTC by the lead)

You own `tools/audio/**`, `data/**`, `audio/**`, `docs/dev/STIMULI.md`, `LICENSES-ASSETS.md`, working in the main
checkout on `build` (other builders work in js/** and tests at the same time: never edit those; coordinate through
dated entries in docs/dev/requests.md). Read first: CLAUDE.md, CONTRACTS.md §6, CONTRACTS-v1.1.md (§0, §5, §7 R6–R7,
§8 M4, §10 M6), docs/dev/STIMULI.md (the 1.1 pipeline and packs), docs/dev/progress/stimuli.md, PLAN-v1.1.md A2, A4,
D7, D9. Raw corpora and models live in the container's corpora folder (see the pipeline in STIMULI.md); never commit
them; never write home-folder paths in committed files.

Tasks, committing after each working step:
1. For M4 (requested by m4-engine in requests.md; read its entries): a compact phoneme-neighbour table and word list
   generated from cmudict for the words the app can ask for (data/phon.js), so the engine can build confusion-based
   options and the typed scorer can tell a real word from a typo, with its licence in LICENSES-ASSETS.md.
2. D7 Conversation content: ≥ 60 original scripted exchanges (3–5 turns of one sentence each, everyday topics, no
   copied material), each with 2–3 gist questions (closed-set answer + typed keywords + sound-alike foils), voiced by
   cast and natural voices (2–3 talkers per exchange, mixed sexes and similar pairs), word times per turn, recogniser
   pass on every turn; a pack staged 'later'.
3. D9 lilt gate, build-time part: run the audio's pitch-contour code (js/audio/dsp/psola.js in Node) over the training
   speech clips at ×1.5 and ×0.25, pass the results through the recogniser, flag per clip (`lilt:{ok15, ok025}` in the
   manifest) and report the pass rates; then prepare 20 random processed clips (mixed conditions, unlabelled, plus a
   private key) as files outside the repository for the owner's blind check page, which the lead will build.
4. Budget (R6): keep the single offline file ≤ 28 MB; if the new content pushes past it, lower bitrates of beds and
   masker-only material first (report before/after sizes and recogniser rates).
Validation (tools/audio/validate.py) passes; unit tests pass. Append a dated note to docs/dev/progress/stimuli.md.
Commit your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC on the git command, pathspec); never push. Reply in under
200 words: counts, pass rates, sizes, where the blind-check files are.
