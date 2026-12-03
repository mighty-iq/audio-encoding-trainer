# Brief m2-items — Earshot 1.1 M2, generators and dials (written 2026-12-03 UTC by the lead)

You own `js/engine/dials.js`, `js/engine/items/**`, `tests/unit/engine-items*`. Another builder (m1-engine) owns the
rest of js/engine and tests/sim at the same time; agree shapes through docs/dev/requests.md, following
docs/dev/CONTRACTS-v1.1.md §6 (shared shapes), and never edit their files. Read first: CLAUDE.md, CONTRACTS.md §5–6,
CONTRACTS-v1.1.md (§0, §4 the audio fields now merged on `build`: bed kinds mod/rev, tilt, offset, jitterDb,
part.live swell/pace/floor with swell.direct for Far, report.parts[i].words offsets; §6), docs/dev/PLAN-v1.1.md A1,
B5, B10, D9 (approved spec with numbers), docs/research/v1.1/R13-changing-voices.md §7 (live voices design and
checks), R10 §1–2 and §7, docs/dev/progress/audio.md (what the renderer now does) and progress/engine.md (M0 notes:
Crowd's one-voice 0-dB floor and the near-twin, which your level-rank roving replaces or keeps as described).

Tasks: everything listed for m2-items in CONTRACTS-v1.1 §6 (A1 noise mixes for Far and early Echo, Crowd level-rank
roving with meta.levelRank, the always-on floor on every voice of every training trial but never in Lab probes or
yardstick sets, the swell and pace dials with stress flags and Repair's fades-out fill, B10 voice ladder, B5 raised
ceilings), every new field in TrialSpec meta per §6, unit tests per generator change; solvers and shortcut
responders still pass on 10,000 trials per generator (ask m1-engine through requests.md for the sim runs you need,
or run tests/sim read-only). The data pools may grow later (a stimuli builder is making bigger pools on its own
branch); read pool sizes from data at run time, never hard-code them. Commit after each working step, your paths only
(CONTRACTS-v1.1 §0 command, TZ=UTC); never push; never write home-folder paths in committed files. Append a dated note
to docs/dev/progress/engine.md under an "items" heading. Reply in under 250 words: what changed, tests, open requests.
