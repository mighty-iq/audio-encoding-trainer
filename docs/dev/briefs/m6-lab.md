# Brief m6-lab — Earshot 1.1 Lab (written 2026-12-03 UTC by the lead)

You own `js/lab/**`, `tests/unit/lab*`, `tests/e2e/lab_*.py`. Other builders work at the same time in js/engine,
js/audio, the shell paths, js/ex and js/game: never edit their files; coordinate through dated entries in
docs/dev/requests.md. Read first: CLAUDE.md, CONTRACTS.md §11 (Lab API), CONTRACTS-v1.1.md (§0, §10 Lab E1–E5),
docs/dev/PLAN-v1.1.md E1–E5 and C2, docs/dev/progress/lab.md, docs/dev/STIMULI.md (1.1: pack 'probe-open' with the 8
held-out LibriVox readers, 68 sentences; Lab packs staged 'lab'), docs/research/R4-measurement-probes.md, and
docs/research/v1.1/R10 §3 (Cameron & Dillon: difference scores), R11 on Yund & Woods 2010 and Smits 2013, R12 on
Oberfeld 2016.

Tasks (CONTRACTS-v1.1 §10, Lab): E1 open-set check (typed sentences from the held-out natural voices, level rank
roved from the start, scored per keyword with the engine's typed scorer when it lands — ES.engine.score.typed, ask
m4-engine through requests.md for its exact interface, and use a local fallback scorer until then), E2 weekly new
sentences for Two voices, E3 response-time trend, E4 headphone spatial-release check, E5 no repeated probe items for a
player and the practice-run rules, Lab and diary side by side. Existing probes keep their forms and items so 1.0
baselines stay comparable; a new probe gets a new form id. Pooled export: add the new probes and the B6/B7 fields the
engine records (ask m4-engine for the field list) without player names, raw user-agent, locale or timezone. Unit tests
and `--only=lab` browser tests pass with new checks. Commit your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC on the
git command); never push; no home-folder paths in committed files. Append a dated note to docs/dev/progress/lab.md.
Reply in under 200 words.
