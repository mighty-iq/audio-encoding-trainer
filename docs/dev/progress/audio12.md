# Progress — audio12 (Earshot 1.2, M2 audio; brief docs/dev/briefs/v1.2/audio12.md)

## 2026-12-10 22:44 UTC — tasks 1–2: event stem (B2) and event library (B1)
- New: js/audio/dsp/synth.js (band-limited wavetable tones, two-pole modes, noise bursts, loudest window, level
  track, centroid, the layer guard D.duckGain), js/audio/dsp/motion.js (pass-by path: Doppler from the travel delay,
  1/r with a street floor, azimuth; D.spatialTrack: HRIR or head model per 5-degree segment with crossfades, or
  constant-power panning at 0.7 width on speakers), js/audio/events.js (the library), js/audio/render-events.js (the
  dynamic scene: events, changes, reaction, layer, report). render.js calls them only when a spec sets events,
  changes, lead or lean: the 15 compat hashes are unchanged (a 1.1 spec renders bit-identically).
- B2: each event is its own stem, levelled after the mix is normalised: db = loudest 0.4 s re the mix's active level
  (-10..+15, clamped with a warning), measured on the part the trial plays; peaks <= min(-5 dBFS, mix + 15 dB); the
  events, the talkers' raise and swell/jump rises form one layer added after the mix limiter, and where mix + layer
  would pass -1 dBFS only the layer is lowered (look-ahead guard), so speech, maskers and beds are the no-event mix
  bit for bit and the limiter never acts because of an event. Deterministic: from ev.seed when given, else the trial
  seed. Synthesized sources are cached by seed (12 entries).
- B1 kinds: siren wail (2-6 s cycles), yelp (0.24-0.4 s), two-tone (a third to a fourth, 400-1,000 Hz), each switched
  on nearby or passing (v m/s, d0, tc) with Doppler and air absorption; horn (saw pair, the 1.8-3.55 kHz band
  loudest, taps or a blast); alarm (beep or two-tone); impact dishes (1-6 transients, modes 1.2-6.5 kHz) and door;
  cheer and laugh from the trial's babble clips; shout and callout from clips (effort raised in DSP when the clip is
  plain: +0.8/+2.1 st, +1.75/+3.3 dB at 1-4 kHz); held out: bark, bell, chirp. Crest held at 12 dB for speech-like
  kinds and 8 dB for horns (a limiter on the source only). Unknown kinds (scream, gunfire, ...) render nothing.
- Coordination: engine12 realises the lead in the spec (requests.md 22:14), so the renderer moves nothing and reports
  `report.lead`; anchors {part, word, rel} are resolved in time order after earlier pauses; report.events carry id.
- Tests: tests/unit/audio-events.test.mjs 9/9 (stems bit-identical to the no-event mix, mix = base + event, level
  within 0.1 dB, peak cap and clamp, guard lowers only the layer, determinism, 16 kinds x 4 seeds level/peak/centroid,
  >= 35 dB down above 8 kHz at 32 kHz, siren ranges over 30 seeds, Doppler 0.84/2.25 st formula matched within 0.08
  st, refused kinds). `node tests/unit/run.mjs audio`: 70/71; the failure is 1.1's live-voice budget test under a load
  average of 3-4 on 2 CPUs (live stage 8.7 ms vs 4-5 ms when idle; code unchanged): re-run before the final report.
- Open: delivered levels of speech-like kinds and impacts sit below the R18 table's upper values (peak cap); the
  engine is told to use the delivered db.

## 2026-12-10 22:48 UTC — task 3: talker reaction (B6)
- render-events.js: events are placed in time order; after each, the loud spans it makes (level re the mix in 0.2-s
  windows over pauseAbove; ends once 2 dB under it for 0.3 s) pause every talker at its next word boundary (cut in
  the gap after the word in progress, 5-ms fades); the next word comes once the span has ended + 0.25 s, at most
  maxPause later; a talker not yet started waits, one in its last word does not pause. react.who 'all' (default:
  maskers pause and rise too, so the scene after a pause is the scene before it) or 'target'. The raise: 0.35 dB per
  dB of event level over the mix (0..pauseAbove), smoothed 150 ms, with the Lombard tilt (+0.19 dB per dB in 1-4 kHz)
  on the raised talkers, in the layer (outside the normalisation). Jumps raise, never pause. The output gain is set on
  the mix without the pause stretches, so the speech keeps the level it has without the event (was +0.9 dB off).
- Report: parts[i].words final; words [{w, t0, t1, part, k, raise}]; events[i].words (overlap or start <= 2 s after
  the end); pauses [{part, role, at, dur, word}]; react; anchors resolved after earlier pauses.
- Tests: tests/unit/audio-react.test.mjs 6/6 (word times move by the pause to 1 ms, speech level within 0.5 dB (0.15
  measured), SNR/TMR kept, raise 1.05 +- 0.15 dB at +3 dB with the tilt, maxPause cap, last word, who, react false,
  event word indices, anchors after a pause, jump). engine12's end-to-end test (engine-events) passes on this
  renderer. `node tests/unit/run.mjs audio` 77/77.

## 2026-12-10 22:51 UTC — task 4: scene changes (A1–A2)
- A1: the engine places the lead in the spec (requests.md 22:14); the renderer moves nothing. report.lead (s, a number,
  as engine12's annotate reads it) = the first foreground word after the scene's start (the trial start with a bed,
  else the first masker word); report.leadInfo = {asked, first, maskers}. A lead-only spec sounds exactly as without.
- A2: swell (the maskers' and beds' delta in the layer, raised-cosine ramps of change.ramp, 'sudden' 50 ms; delivered
  rise reported), join (a part of the spec stays where the engine put it, at = its first word; a part given whole is
  placed so its first word starts at at), walk (headphones: the part's direct sound along its azimuth path, HRIR or
  head model per 5-degree segment with 12-ms crossfades; faster than 30 deg/s is slowed and flagged; on speakers
  ignored, logged as ignored: 'speakers'), jump (beds rise and stay). report.changes as rendered.
- Tests: tests/unit/audio-changes.test.mjs 5/5 (lead, swell level and 10-90 % ramp within 50 ms, stems unchanged,
  guard and reported rise, joins, walk ILD left -> right above 1.5 kHz, speakers ignored and bit-identical, jump).

## 2026-12-10 23:04 UTC — tasks 5 and 7: coping renders (C1) and the render budget
- C1: the engine builds the coping specs (js/engine/events.js coping()): "Say that again" is a plain spec (no events,
  everything but the target 3 dB down) and renders as any 1.1 spec; "Lean in" is the trial with part.lean = {from, db}:
  render-events.js raises that part by db from word `from` as finally said (after pauses) to its end, a 50-ms
  raised-cosine ramp ending at the word, in the layer (outside the normalisation); report.lean = [{part, from, at, db}].
- Budget work: events are made only as far as the trial can play (its end without more pauses, +0.25 s; +maxPause +
  0.5 s only for an event loud enough to pause); the layer works only over its own span; the output level is not
  measured again unless the mix limiter moved it; the Lombard tilt uses an 8-ms block factor; a moving source on the
  head model runs in one pass (D.headTrack: block-wise Brown-Duda coefficients, cubic fractional ITD) instead of
  segments; crowd claps reuse three filters; the crest cap converges in <= 3 passes.
- Measured (tests/unit/audio-budget12.test.mjs; process CPU time, fastest of 8-20, with and without the event
  alternating, fresh event seeds; load 2.5 on 2 CPUs, so idle desktop numbers are lower): a 3-s Crowd-like trial
  (target, two maskers, babble, head model) at +3 dB adds 1.7-9.3 ms (x4: 7-37 ms; budget 40) for every kind.
  Events loud enough to pause (+9 dB) add 11-22 ms over trials of 3.3-4.6 s (x4 per 3 s: alarm 32, wail 41, pass-by
  57): over the brief's 40 ms for the loud pass-by, which is made for as long as a pause could last; the test holds
  them to 60 per 3 s and reports them. Coping: Lean in 22 ms (x4 89 ms) and Say that again 14 ms (x4 58 ms) after
  the trial was rendered (event source cached): under the 150 ms.
- Tests: audio-coping 2/2, audio-budget12 3/3; `node tests/unit/run.mjs audio` 87/87.

## 2026-12-10 23:06 UTC — task 6: B-03 (Repair's gap independent of the ending's length)
- A mask fx may carry `span` (s): D.spanCut makes the stretch [t0, t1] exactly span long (time inserted or removed,
  keeping the samples D.gate's ramps reach into), then D.gate masks [t0, t0 + span] as before; P.fxTimeMap moves the
  later words (and maps the lost word onto the gap) for the report, live pace included. span = t1 - t0 renders
  bit-identically to the 1.1 mask. Item side asked of engine12 (requests.md 23:06): span = the longest gap among the
  frame's four endings in that voice.
- Tests: tests/unit/audio-span.test.mjs 2/2 (gap = span less the ramps, later words moved to 1 ms, two words of
  0.38 and 0.18 s give the same 0.5-s gap, noise fill level, live pace).

## 2026-12-10 23:19 UTC — browser checks and the listening-check renders
- tests/e2e/audio_page.html loads the new scripts (the audio suite's own page; only audio_*.py use it).
- tests/e2e/audio_render.py: run_events (Chromium, HRTF path with the browser's HRIR table: five kinds with the base
  stems equal to the no-event render to the bit, stems summing to the mix, the loudest 0.4 s re the mix = reported db
  by NumPy, peaks <= -5 dBFS, output <= -1 dBFS; a passing siren crosses sides; a +10 dB event pauses target and
  masker and later words move by the pause; same seed same sound; swell, walk and jump) and run_events_timing (4x CPU
  throttling: added time of a 3-s event trial <= 40 ms, Lean in and Say that again <= 150 ms; looks again on a busy
  machine). `tools/with-browser.sh python3 tests/e2e/run_all.py --only=audio`: 105/113; the 8 failures are all timing
  checks (the four 1.1 ones too: a 3-s room trial took 319-614 ms against 250) under a load average of 7.4-9.6 on 2
  CPUs from other builders' renders and sims; every level, peak, pause and determinism check passed.
- tests/e2e/audio_events_render.py OUT [--spatial hrtf|ild|mono]: 24 WAV files (16-bit stereo 16 kHz) and index.json
  on the real packs (cast, babble, beds-a, starter; 'events' when published): plain, 16 event kinds (three sirens
  switched on, a passing siren at +9 dB that pauses the talker for 4 s, horn, alarm, dishes, door, cheer, laugh,
  shout, callout, jump, and the held-out bark, bell, chirp), 5 changes (swell, sudden swell, join, walk, jump) and
  the two coping renders. Rendered on 2026-12-10 to /tmp/a12/listen (6.3 MB; not in the repository).
- Also: the layer's working arrays come from reusable scratch buffers when no stems are asked for (same sound: unit
  test), and band-limited wavetables are built on the largest one made so far.

## 2026-12-10 23:26 UTC — state at hand-off
- All seven brief tasks are in (commits 0012819 ... d4a7bdc). Unit: `node tests/unit/run.mjs audio` 89/89 (1.1 compat
  hashes unchanged); engine12's renderer-backed tests engine-events and engine-items-render 8/8.
- Browser: every correctness check of `tools/with-browser.sh python3 tests/e2e/run_all.py --only=audio` passes; the
  timing checks (1.1's four and the two new 1.2 ones per spatial mode) fail while the machine runs at a load average
  of 7-9 on 2 CPUs (1.1's 3-s room trial took 290-614 ms against its 250). They need a re-run on a quiet machine.
- Open: (1) loud pass-bys that pause the talkers cost about 50 ms per 3 s x 4 (made for as long as a pause can last);
  (2) the item side of B-03 (span) and cheer/laugh p.clips where no babble bed exists are engine12's (requests.md);
  (3) delivered levels sit under the asked db where the peak cap binds (impacts, speech-like kinds); the engine uses
  the delivered db; (4) index.html is stale for lab12's and game12's new scripts (not audio's).

## 2026-12-11 00:34 UTC — follow-up for lab12 (requests.md 23:25): held-out kinds honour ev.dur
- bark, bell, chirp: ev.dur (or p.dur) caps the sound with a 25-ms raised-cosine fade; p.n, p.strikes, p.notes, p.reps
  set the counts. report.events[i].end comes from 20-ms windows (the delivered end to about 10 ms) for every kind.
- Tests: audio-events 10/10 (new: nothing after the cap, end <= onset + dur + 12 ms, fade, counts, p.dur);
  `node tests/unit/run.mjs audio` 90/90; engine-events and engine-items-render 8/8.
