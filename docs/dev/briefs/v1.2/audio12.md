# Brief — audio12 (Earshot 1.2, M2 audio; lead, 2026-12-10)

You own the audio paths (`js/audio/**`, `tests/unit/audio*`, `tests/e2e/audio_*.py`) for 1.2. Read first: CLAUDE.md,
docs/dev/CONTRACTS-v1.2.md (binding; §2.1–§2.2 are yours to implement), docs/dev/PLAN-v1.2.md (B1–B3, B6, A1–A2, C1),
docs/research/v1.2/R18-sudden-events.md §4 (real acoustics), §5 (safety), §8.2–§8.6 (event kinds, engine rules,
timing, talker reaction), R20-variation.md V1–V4, and the header of js/audio/render.js. Read code in ranges.

Other builders now: engine12 (js/engine/**: makes `spec.events`, `spec.changes`, `spec.lead`, scores with your report)
and stimuli12 (tools/audio/**, data/**, audio/**). Requests through docs/dev/requests.md (append-only; read it at every
task boundary).

A prototype written for the 1.2 decision board (MIT, ours) sits outside the repository at
../checkin/board3/siren.js and ../checkin/board3/events.js (paths relative to the repository root): band-limited odd-harmonic siren sources
(wail, yelp, two-tone), a pass-by with Doppler from the travel delay, 1/r loss, distance-dependent air absorption and
panning, a car horn and a dish crash. Port what helps, improve it, and test it; do not copy its normalisation (it adds
events to a normalised scene with a soft limiter, which the contract forbids).

## Order of work (report to the lead after task 3)
1. **Event stem (B2)**: events render as their own stem after the mix is normalised; `db` is the loudest 0.4 s re the
   mix's active level (−10 … +15); peaks ≤ −5 dBFS; the limiter never acts during an event (if a mix would need it,
   lower the event, log it in the report); energy kept below 8 kHz; deterministic from the trial seed.
2. **Event library (B1)**: siren wail, yelp and two-tone (R18 §4 numbers: wail 10–30 cycles a minute, yelp 150–250,
   fundamental about 500–2,000 Hz; Doppler 0.8–2.3 semitones at 30–80 km/h), passing or switched on nearby; horn
   (most energy 1.8–3.5 kHz); alarm beeps; impacts (dishes: transients of 100–300 ms, about 5 a second, peaks about
   20 dB over their RMS; a door); cheer and laugh bursts built from babble; `shout` and `callout` from recorded phrases
   that stimuli12 renders (raise effort in DSP if those are not there yet: Lombard tilt and a pitch rise); `jump`. Held
   out for the Lab: `bark`, `bell`, `chirp`. No air-raid wail, explosion, gunfire, scream or eating sound. Spatial:
   panning on speakers, the HRTF path on headphones. Each kind gets a unit test (level, peak, spectral centroid range,
   determinism, and for sirens the Doppler direction).
3. **Talker reaction (B6)**: pause at the next word boundary while an event is more than `pauseAbove` dB over the mix,
   resume when it falls below (≤ `maxPause` s); below that, raise the target `raise` dB per dB with the Lombard tilt.
   `report.words` (final word times) and `report.events` (with the target word indices hit during and within 2 s after)
   as in the contract. Unit test: an event trial's speech active level within 0.5 dB of the same trial without the
   event; word times shift exactly by the pause.
4. **Scene changes (A1–A2)**: masker lead (maskers and beds start `spec.lead` s before the target), `swell`, `join`,
   `walk` (headphones; ≤ 30°/s; ignored and logged on speakers), `jump`; `report.changes`.
5. **Coping renders (C1)**: `again` (the target phrase alone over a lighter bed, +3 dB) and `lean` (+3 dB on the target
   from the next word to the end), each ready in under 150 ms after a tap on a mid-range phone (estimate from desktop
   × 4 and say how you measured).
6. **B-03**: let Repair's masked gap be a span independent of the ending's length (insert time in the audio so that
   the gap's duration no longer tells which ending was said); coordinate the item side with engine12.
7. **Render budget**: added time per 3-s event trial ≤ 40 ms on a desktop CPU × 4, no allocation per sample in inner
   loops; cache synthesized sources by seed within a set.

## Acceptance
Unit tests for every item above; existing audio tests pass (a 1.1 spec renders bit-identically when no new field is
set); `tools/with-browser.sh python3 tests/e2e/run_all.py --only=audio` passes; a script
`tests/e2e/audio_events_render.py` writes one example file per event kind and per change kind to a folder given on
its command line (the lead builds the owner's listening-check page from them).

Progress notes: docs/dev/progress/audio12.md after each task. Final reply to the lead: 30–40 lines.
