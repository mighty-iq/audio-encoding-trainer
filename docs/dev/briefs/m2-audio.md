# Brief m2-audio — Earshot 1.1 M2, audio side (written 2026-12-03 UTC by the lead)

You work in your own git worktree on your own branch (the lead merges it into `build` after 1.0.1 is cut). You own
`js/audio/**`, `tests/unit/audio*`, `tests/e2e/audio_*.py`. Read first: CLAUDE.md, docs/dev/CONTRACTS.md (§4 audio API,
§5 TrialSpec, §12 rulings), docs/dev/CONTRACTS-v1.1.md (§0 rules, §4 your contract), docs/dev/progress/audio.md,
docs/dev/PLAN-v1.1.md items A1 and D9, docs/research/v1.1/R13-changing-voices.md §5 and §7 (implementation notes and
acceptance checks), R10-papers-read.md §7 (Felty: recurring babble) and R11-papers-fetched.md on Agus 2010.

A working prototype of the live-voice DSP (time-varying WSOLA, YIN-style pitch tracker with octave repair, TD-PSOLA
with asymmetric grains, two-band head turn, gain curves) is vary.js in the lead's proto folder with node tests
test.js, ksd.js and sanity.js (they decode MP3 with ffmpeg; outside the repository; written by the
lead under MIT for this project). Port what fits into js/audio/dsp (match the existing dsp style and the 16 kHz
render-prep pipeline in js/audio/render-prep.js; reuse D.wsola/D.f0 where they exist rather than duplicating).

Tasks: implement contract §4 (bed kinds and fields, part.live swell/pace/floor with the time map and per-word offsets
in the report, psola.js behind ES.audio.native.liltOk = false, the lazy-pack wait in assets.buffer guarded so 1.0
behaviour is unchanged when ES.core.loader is absent). Unit tests for every acceptance number in contract §4 and in
PLAN M2 (levels within 0.5 dB, offsets within 0.5 dB, duration ±3 %, word times within 15 ms of the time map,
m = 0 returns the input unchanged, slope limit, render-time budget), plus a determinism test (same seed → same
buffer). Run unit tests and `tools/with-browser.sh python3 tests/e2e/run_all.py --only=audio`; a 1.0 spec must render
as before. Append a dated note to docs/dev/progress/audio.md. Commit your paths on your branch (CONTRACTS-v1.1 §0
command); never push. Reply in under 200 words: branch name, what changed, test counts, measured render times.
