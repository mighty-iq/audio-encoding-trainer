# Brief m23-audio — Earshot 1.1 audio follow-ups (written 2026-12-03 UTC by the lead)

You own `js/audio/**`, `tests/unit/audio*`, `tests/e2e/audio_*.py`. Read first: CONTRACTS-v1.1.md (§4, §7 R6–R7),
docs/dev/progress/audio.md, docs/dev/STIMULI.md (1.1: 20 recorded beds of 60 s in packs beds-a and beds, 20 measured
room impulse responses shipped as WAV in pack rooms, packs staged 'first'/'later'/'lab').
Tasks: (1) the asset cache holds at most 60 s of decoded audio, and one 60-s bed fills it: make the cache budget
memory-based (about 40 MB of decoded samples on phones), keep beds decoded once per session, and slice a bed's
excerpt without copying the whole buffer where possible; (2) make sure the WAV impulse responses decode and convolve
(supplied `room.ir` path) on every browser the tests cover, and that a room built from a measured response reports
its rt60 and direct-to-reverberant ratio; (3) measure decode time and memory for a first session and for a 60-s bed
on a 4× throttled CPU and report them. Unit and `--only=audio` browser tests pass (the 250-ms timing check is known to
fail when the machine is loaded: rerun it alone if it fails). Commit your paths only (CONTRACTS-v1.1 §0 command, TZ=UTC
on the git command); never push; no home-folder paths in committed files. Append a dated note to
docs/dev/progress/audio.md. Reply in under 150 words.
