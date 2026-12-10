# Brief — lab12 (Earshot 1.2, M6 Lab; lead, 2026-12-10)

You own the Lab paths (`js/lab/**`, `tests/unit/lab*`, `tests/e2e/lab_*.py`) for 1.2. Read first: CLAUDE.md,
docs/dev/CONTRACTS-v1.2.md (binding; §2.5–§2.6), docs/dev/PLAN-v1.2.md (F1–F5), docs/research/v1.2/R18-sudden-events.md
§6 (measurement, the "Through" probe modelled on Space), R19-calm-under-stress.md §5 and §7 (measures, shrinkage, how
many trials a change needs), R20-variation.md §6 (held-out conditions, learning speed), and the 1.1 Lab code
(js/lab/probes*.js, procedures.js, stats.js) in ranges.

Other builders: engine12 (gives `ES.engine.recovery.estimate`, `ES.engine.heldout.forSeed`, `ES.engine.adapt.rate`),
audio12 (renders held-out event kinds `bark`, `bell`, `chirp` for the Lab only), shell12, game12. Requests through
docs/dev/requests.md.

## Work
1. **Through (F1)**: an untrained check at mid distance with held-out event kinds and a different event rate than
   training; alternate forms; adaptive; result as a recovery cost in dB with an interval; baseline before the first
   surprise block; due after each block of 6–8 surprise sessions (engine12's dose helper).
2. **Recovery curve (F2)**: accuracy by time since an event or change from pooled training trials with per-player
   shrinkage; a claim only when the interval clears zero.
3. **New places (F3)**: learning speed (slope over the first 16 trials) in a condition the player never heard
   (`ES.engine.heldout.forSeed`), with alternate held-out conditions for later checks.
4. **Far (F4)**: a diary item ("a time a sudden sound cut into a conversation this week: how fast did you get back
   in?") and an event version of Story as a no-harm check on comprehension.
5. **Export (F5)**: the new fields in the pooled export (event kind, timing, level; change kinds; recovery estimates;
   tension taps only when the player switched that on), no device facts, no name except a typed nickname.

## Acceptance
Unit tests for every estimator and probe; simulations showing that a real 10-point gain becomes visible within weeks
in pooled data and that a player's meter does not claim a gain from noise; alternate forms equivalent within the
tolerance the 1.1 probes use; held-out kinds never appear in training records; browser suite `--only=lab` passes with
new tests for Through and New places at 390×844 and 640×360.

Progress notes: docs/dev/progress/lab12.md. Final reply to the lead: 30–40 lines.
