# Brief m4-engine — Earshot 1.1: engine follow-ups and M4 answers, engine side (written 2026-12-03 UTC by the lead)

You own `js/engine/**`, `tests/unit/engine*`, `tests/unit/score*`, `tests/sim/**`. A UI builder (m12-ui, then m4-ui)
works at the same time in the shell, js/ex and js/game paths: never edit those; coordinate through dated entries in
docs/dev/requests.md. Read first: CLAUDE.md, CONTRACTS-v1.1.md (§0, §6, §7 rulings R4–R7, §8 M4), PLAN-v1.1.md (A1–A7,
D4–D5), docs/dev/progress/engine.md (M1 and items notes, the condition table), docs/dev/STIMULI.md (1.1 packs: stage
'first'/'later'/'lab' in data/packs.js, beds of 60 s, shared Voices lines, natural voices, rooms), the open requests
to the engine in docs/dev/requests.md, docs/research/v1.1/R11 §4 (Clopper: options from real confusions) and R9 on
typed scoring (Bosker 2021).

Part 1, follow-ups (do first, commit each):
1. R7 recorded beds: least-heard offset per player (keep what each player has heard of each bed in the learner or a
   new small record, with a v2 merge rule) and a recorded bed on about 45 % of Far and Echo trials; extend the sim so
   the M3 check runs (no 0.5-s stretch heard more than 4 times a fortnight by a daily player).
2. D1 first sessions: a player's first sessions draw voices, items, beds and rooms only from packs with stage
   'first'; 'later' material enters after the first sessions, through ES.audio.assets (which waits for a pack via
   ES.core.loader.pack when present). Expose `ES.engine.packsNeeded(plan) → [packNames]` for the shell's loader.
3. D5/D4 use the new pools: Voices uses the shared lines said by every cast voice so the words never reveal the talker;
   natural voices (LibriVox, AudioMNIST) join as targets and maskers where STIMULI.md says; measured rooms join Far's
   room choices next to the synthetic ones; nothing hard-codes pool sizes.
4. Retire or rewrite the two M0.1 floor tests in tests/unit/engine-m0.test.mjs for the 1.1 rule (R4); update the sim
   checks for R5.
Part 2, M4 engine side (CONTRACTS-v1.1 §8): the typed scorer with ≥ 200 hand-scored cases (cmudict lives in the
corpora folder outside the repository: ship only a small generated word list or neighbour table in data/ through a
request to the stimuli owner, or derive what you need from data/vocab.js), confusion-based options (6 at the hardest
closed step), "not there" trials, the fields for strategy spotting and the "I didn't catch it" key, typed rounds in
the planner and flow (question.mode), and sims (a guessing responder gains nothing from typed rounds; catch share
≤ 5 %). Describe for the UI builder, in a dated request, every field it must show or send.
Commit after each working step, your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC on the git command); never push;
no home-folder paths in committed files. Run unit tests and sims before each report. Append dated notes to
docs/dev/progress/engine.md. Reply in under 250 words: what changed, tests and sims, open requests.
