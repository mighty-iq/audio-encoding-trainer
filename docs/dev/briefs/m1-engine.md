# Brief m1-engine — Earshot 1.1 M1 (written 2026-12-03 UTC by the lead)

You own `js/engine/{learner,controller,planner,plateau,flow,score,path}.js`, new core files you add under js/engine/
(not items/, not dials.js), `tests/sim/**`, `tests/unit/engine-core*`. Another builder (m2-items) owns
js/engine/dials.js and js/engine/items/** at the same time; agree shapes through docs/dev/requests.md, following
docs/dev/CONTRACTS-v1.1.md §6 (shared shapes), and never edit their files. Read first: CLAUDE.md, CONTRACTS.md §5,
CONTRACTS-v1.1.md (§0, §6), docs/dev/PLAN-v1.1.md B1–B10 (the approved spec, with the study numbers), the research
notes it cites in docs/research/v1.1/ (R7 progression, R10 §5–6, R11 §1–2, R12 for the dose rules),
docs/dev/progress/engine.md (1.0 and M0 history) and R0-internal-audit.md (sim findings, file:line facts).

Tasks: everything listed for m1-engine in CONTRACTS-v1.1 §6 (B1 dose with listen-only blocks and planner.today, B2
stage machine with the confusable/distinct table per exercise, B3 mastery across days, B4 plateau diagnosis with
honest levers only, B6 engine fields, B7 seeded assignment, B9 guessing floor, v1 → v2 migration of learner and log
with a 1.0 save fixture, the sim extensions and responder checks). Where the shell must show something new (the
condition label, listen-only blocks of a new size, "today's amount reached"), expose it in the planner/controller
output and describe it in a dated request to the shell in docs/dev/requests.md; the lead will brief a shell builder.
Keep 1.0 behaviour for modes the plan does not change (Free mode, Lab probes, Weekly challenge replays with
learn:false). Commit after each working step, your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC); never push; never
write home-folder paths in committed files. Run unit tests and sims before each report; browser suites
--only=ex_a/ex_b/game at the end (they exercise the engine). Append a dated note to docs/dev/progress/engine.md.
Reply in under 250 words: what changed, test and sim numbers (1.0 vs 1.1 schedules, responders), open requests.
