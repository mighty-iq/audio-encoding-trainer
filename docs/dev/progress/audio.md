# Progress: audio (resumable notes; newest at the bottom; times UTC)

## 2026-11-26 — plan of the audio module (intent; written before the code)
Files (load order; the shell's tools/build-index.mjs lists them, `dsp/reverb.js` comes in through its `dsp/*`):
`js/audio/ctx.js`, `dsp/core.js` (levels, rng fallback), `dsp/fft.js`, `dsp/filter.js`, `dsp/tsm.js` (wsola,
resample), `dsp/vocode.js`, `dsp/whisper.js`, `dsp/noise.js` (ssn, pink, ltasOf, gate), `dsp/room.js` (geometry,
critical distance, Schroeder, air absorption, hrtfLite), `dsp/mix.js` (limiter, placement), `dsp/reverb.js` (room
model, rir, reverb), `assets.js`, `render-prep.js` (fx, beds, room models), `render-native.js` (HRTF pass,
AudioBuffer helpers), `render.js` (pipeline, calibration, report, play), `live.js` (Seek scene).

## 2026-11-26 18:06 — state: everything in CONTRACTS §4 exists; Node tests pass; browser tests pass except timing
How it works (decisions, each cheap to change):
- Render rate 16 kHz (`ES.audio.RENDER_SR`, the packs' rate). Clips decode in a 16 kHz OfflineAudioContext (no
  gesture needed, no resampling). Playback: the browser resamples the 16 kHz buffer to the device rate.
- Stems: every part's direct sound, its room sound and every bed are separate stereo stems, each calibrated by
  measurement before mixing; the mix goes to `out.db` (active level, default −20 dBFS) and a look-ahead limiter
  holds peaks ≤ −1 dBFS. If the limiter cuts > 0.3 dB, stems are rebalanced by their measured level change and the
  mix is redone once, so SNR/TMR stay exact.
- Level definitions (report values are measured the same way): part `db` = active level (P.56-style) at the ears
  (mean of both ears' power) re the reference (target 0); bed `db` = RMS over the target's span re the target's
  reference. Every active level is measured as if followed by 0.5 s of silence (`D.SOURCE_TAIL`): without that, a
  clip measured alone and the same clip near the end of a trial differ by up to 0.25 dB (P.56 hangover).
- Rooms (CONTRACTS §12 R1 sizes): `room.levels` 'ear' (default; engine's request: each part's direct + room sound
  arrives at its db, distance only sets DRR = 20·log10(dc/dist) and air absorption beyond 10 m) or 'source' (db at
  1 m; the direct sound falls 6 dB per doubling, the room sound stays constant). dc = 0.057·√(2V/RT60).
  `part.dist` overrides `room.dist`. `room.ir` = measured clip id(s) (direct sound cut, rest used as room sound).
- Room model (`dsp/reverb.js`): first-order reflections as sparse taps at 16 kHz; higher orders + diffuse tail
  (independent noise per ear and band, own decay per band, faded in over √V ms) at 8 kHz, convolved by one packed
  complex FFT per source (both ears from one inverse FFT), interpolated back. `D.rir` composes the same model at
  16 kHz (unit energy per channel); `D.reverb` matches convolution with it to −49 dB on speech-band input. The late
  field has no energy above ~3.6 kHz (high frequencies decay fastest in real rooms). Chosen because Chrome's
  ConvolverNode cost ~40–70 ms for 4 stems of 3 s (and is CPU-throttled too).
- Beds: ssn (FFT-shaped, LTAS = bed.ltas | from 'target'/'parts' | ES.data.ltas | generic default; stereo =
  real/imag of one inverse FFT), pink, babble (N clips at equal active level, random offsets, looped with 20 ms
  crossfades; stereo: each talker at a seeded azimuth with integer ITD + broadband ILD), ambience (bed clip looped;
  right ear from an offset half a clip away). In a room: ssn/pink are coloured by the room spectrum; babble/ambience
  are reverberated. Beds' transients are held ≤ 15 dB above their RMS (iterated), so the output limiter rarely acts.
- Seeds: `D.rng` uses ES.core.rng when loaded (else a local sfc32); each part and bed gets a child stream labelled
  `role:clip#k` / `bed:kind#k`, so a "target alone" replay processes the target exactly as in the mix.
- fx: wsola `rate` = speed factor (CONTRACTS §12 R2; `speed` alias; valid 0.67–3, clamped with a warning),
  resample (ratio = output/input length), vocode, whisper, band, tilt (dB/oct above 500 Hz), gate, mask (engine's
  request: one stretch [t0,t1] filled with noise at db or silence, 10 ms ramps), lowpass, highpass.
- Spatial: 'hrtf' = PannerNode HRTF in an OfflineAudioContext (latency measured once and compensated; silence →
  falls back to hrtfLite with a warning); 'ild' = hrtfLite (Woodworth ITD + Brown–Duda head shadow + rear cut);
  'mono'. Azimuth: 0 ahead, +90 right.
- Report: {snrDb, tmrDb (vs loudest masker), tmrAllDb, outDb, peakDb, limitDb, bedCrestDb, targetDb, bedDb (dBFS),
  drrDb, dc, rt60, levels, dur, span, sr, spatial, seed, parts:[{role, clip, db, dist, drrDb, airDb}], warnings,
  tm (ms per stage), ms}. `opts.stems` true → role stems; 'all' → every stem (tests).
- Extras: `ES.audio.render.clips(spec)` (ids to preload), `ES.audio.stop()`, `assets.samples/level/pin/stats/
  setLimit/clear`, `ctx.volume(db)/onState/now/supported`, `live.scene(...).snrAt(x,y)/state()`.

Tests: `node tests/unit/run.mjs audio` (23 tests: levels, filters, wsola duration/landmark/F0, resample,
vocoder bands, whisper periodicity, ssn ±2 dB per third octave, pink slope, gate duty, room sizes, RT, reverb vs
convolution, hrtfLite, limiter, render pipeline with stubbed assets). Browser: `flock /tmp/earshot-browser.lock
python3 tests/e2e/audio_render.py [--quick]` (fixture `tests/fixtures/audio-fixture.js` from
`tests/e2e/audio_fixture_build.py`; page `tests/e2e/audio_page.html`; NumPy checker `tests/e2e/audio_p56.py`).

Dead end: native ConvolverNode per stem (too slow, see above). An FDN reverb was considered and not needed.

## 2026-11-26 18:50 — speed work and playback
- Room path: sources reverberate in pairs (two real signals share one forward FFT, separated by conjugate symmetry;
  one inverse FFT per source gives both ears), outputs stop at the trial end, interpolation has a bounds-free inner
  loop. Level meter: specialised mono/stereo loops, histogram bins from a fast log2 (quartic, error < 0.001 dB),
  bins reused while the held maximum does not change. hrtfLite: 8-tap fractional delay.
- HRTF: for a static source the browser's HRTF panner is a fixed filter, so `ES.audio.native.hrirTable(sr)`
  captures it once (72 azimuths, 5° apart, 128-sample kernels starting 16 samples before the latency-compensated
  arrival; at 16 kHz Chrome's HRIR energy lies within ~70 samples) and trials apply it in JS by block FFT
  convolution (`D.convStereo`, two blocks per forward FFT). No offline render per trial any more; the native pass
  (`N.run`) stays for 'conv' jobs. `ES.audio.warm()` prebuilds the table. If the table fails (no output, no
  OfflineAudioContext) renders use hrtfLite with a warning.
- Finding (headless Chromium 158): an offline render with an HRTF PannerNode sometimes never completes (state stays
  'running'); about 1 fresh browser instance in 4, at any sample rate; once stuck, every later HRTF render in that
  instance is stuck too. Guards: contexts in flight are held until they finish and reject after a timeout; the
  latency probe times out at 2.5 s with one retry; a failure is remembered for 10 minutes; a trial waits at most
  `ES.audio.render.hrirWaitMs` (1.5 s) for the table, else uses hrtfLite for that trial; the live scene uses HRTF
  panning only after the probe succeeded (a stuck realtime HRTF panner would be silent). The e2e tests relaunch a
  browser whose HRTF is stuck (up to 3 tries). Whether real phones show this is unknown: the playtest report should
  carry `ES.audio.native.hrtfOk`.
- CPU time per render in Node (3 s, room + 3 parts + babble bed in the room): ild ≈ 40 ms (same room), ≈ 60 ms (new
  room: model ≈ 4.5 ms medium, 16 ms hall, cached per room); mono ≈ 36 ms. Chromium, 4× CPU throttling, fastest
  of 10 (load average 3.1 on 2 CPUs): hrtf 205 ms, mono 175 ms (before the overlap change); medians are 250–400 ms
  because other builders' jobs share the 2 CPUs. The e2e check judges the fastest run and prints the load.
- Playback: `ES.audio.play` upsamples 16 kHz buffers ×k when the device rate is an integer multiple (48 kHz: ×3,
  Kaiser-windowed sinc, 12 zero crossings; images > 50 dB down at 13 kHz; ≈ 5 ms CPU per channel for 3 s; cached per
  buffer); other rates are left to the browser. `opts.hq === false` skips it.
- Requests posted: engine (done), lead (report and spec additions for CONTRACTS §4), shell/lab (ack), shell
  (replays should reuse the trial's seed, or replay the rendered buffer when the audio object is the trial's own).

Open (for the lead): Safari and Firefox are untested here (HRTF in a 16 kHz OfflineAudioContext, 16 kHz decoding);
both fall back safely (hrtfLite; a 48/44.1 kHz decode context makes everything render at that rate, slower).

## 2026-11-26 19:40 — verified (commit 73651fb)
- `node tests/unit/run.mjs audio`: 25 passed. `tools/with-browser.sh python3 tests/e2e/audio_render.py`: 66 checks
  passed (exact SNR/TMR to 0.00–0.02 dB in mono, ild, hrtf and rooms; DRR to 0.02 dB; output −20.00 dB; peaks ≤ −1 dBFS;
  determinism; file://; sandboxed srcdoc; assets LRU; HRIR table; live scene; timing).
- Timing, Chromium with 4× CPU throttling, fastest of 12 interleaved renders, 3 s trial, room + 3 parts + babble bed
  in the room, load average 4.6 on 2 CPUs: same room hrtf 220 ms, ild 220 ms, mono 156 ms; a new room each time
  (model built per render) hrtf 236, ild 256, mono 196 ms. Medians 259–452 ms on this shared machine. Room models
  are cached (6), so the extra cost only hits room changes; CPU time per render in Node is ≈ 40 ms (ild, same room).
- Next if needed: build room models ahead (e.g. in warm() for the rooms a set will use), pack the HRIR block FFTs
  across parts, and a radix-4 FFT.

## 2026-12-03 14:50 UTC — 1.1 M2 (builder m2-audio): live voices, new beds, lazy packs (CONTRACTS-v1.1 §4)
What changed (plan A1, D9, D1; research R13 §5 and §7, R10 §7, R11 §5). Everything is additive: a 1.0 spec renders
bit-identically (15 recorded 1.0 hashes in tests/unit/audio-compat.test.mjs; 120 random 1.0 specs compared with the
1.0 code outside the repository, 0 differ).
- `part.live` (js/audio/render-live.js, before the part's fx and its calibration, so the part keeps its planned
  active level): `lilt {k, maxSt}` (only while `ES.audio.native.liltOk`, false by default; else a warning) → `pace {m,
  hz, phase}` → `swell {range, shape: drift|trail|dip|lean, at, direct}` + `floor {db = 1.5, m = 0.1}`.
  Pace: local duration (1 + m sin(2π hz t + phase)) / norm over the clip's own time, norm = its mean, so the output is
  exactly as long as the input; m is lowered (warning) only where the local speed would leave 0.57-4 (never for
  m <= 0.35 on clips >= 1 s). The floor's wobble is used when it is larger than the asked pace (one curve per voice).
  hz/phase are drawn from the part's stream when absent. WSOLA along the map = `D.wsolaMap` (dsp/tsm.js shares the
  1.0 loop; fast search: coarse match on a 4x decimated copy, full-rate check, no search in near-silence).
  Swell: raised-cosine ramps within 6 dB per 150 ms together with the floor's drift (knots every 0.9 s within ±db,
  <= 0.52·db per 150 ms); drift knots sit on the speech span, so the range is exact there; a guard scales any curve
  that would still break the limit (warning). `at` is in the clip's own time (through the map). `direct: true` in a
  room moves the direct sound only (the room sound keeps the voice's own drift): plan D9/R13 §7.3 for Far, an
  addition to the contract text; the high-frequency roll-off of a turned head is not built (placeholder numbers).
  Word times: manifest `wt` through the realised map (WSOLA frame centres); fx `mask` t0/t1 follow the same map.
- Report: `parts[i]` adds `at`, `dur`, `words: [{w, t0, t1 (s, trial time, also scaled by wsola/resample fx),
  offsetDb}]` for every part (offset 0 without live; one entry over the speech span when a clip has no `wt`) and
  `live` (what was drawn: pace {m, mEff, hz, phase, from}, swell {range, realised, shape, at, direct, scaled?}, floor,
  lilt). offsetDb = the level change the movement causes on that word re the same word in the unmoved clip at the
  same planned level, measured on the moved clip before fx (in a room: the direct sound's). `beds[i]` = {kind (as
  delivered), id, offset, tilt, jitter, clips/offsets (babble, rev, mod's babble envelope), env/depth (mod), db
  (measured re the target)}.
- Beds (render-prep.js): `mod` (speech-shaped noise × (1 − depth + depth·e), e = envelope of live babble from
  bed.clips or exp(0.9·s), s = five 2-8 Hz sinusoids; `bed.env` or drawn), `rev` (babble of time-reversed clips);
  every kind takes `tilt` (±6 dB/oct: five one-octave first-order shelves 177 Hz-2.8 kHz, 0 dB at 1 kHz, within
  0.4 dB/oct of the asked slope over 250 Hz-2 kHz; folded into ssn/pink/mod spectra, IIR `D.slope` for the rest,
  identical responses), `offset` (ambience, s; 'random'/absent = drawn) and `jitterDb` (uniform ±, own stream).
- Lilt (dsp/psola.js, ported from the lead's prototype outside the repository): YIN track on an 8 kHz copy (YIN's
  absolute threshold 0.15, octave repair against ±70 ms neighbours), marks from a copy low-passed at 1.5 × median F0
  (the prototype's 1 kHz low-pass let marks hop between first-formant peaks), TD-PSOLA, contour F0' = med·(F0/med)^k
  within ±5 st. On synthetic vowels (60 signals): contour within 0.21 st p90 frame by frame, F0 SD ratio within
  2.9 % of k, ratio-1 rebuild exact, octave-band shape within 0.4 dB. The M6 gate (recogniser on real clips, owner's
  blind check, third-octave LTAS) is still to run; `D.f0SdSt` (without voicing edges) can give each voice's F0 SD
  for STIMULI.md.
- D1: `assets.buffer(id)` waits for `ES.core.loader.pack(name)` when a clip's pack is absent (one load per pack; a
  failed load rejects with the reason and the next call retries; `has()` counts such clips). No loader = 1.0.
- `js/audio/load-order.txt` pins render-live.js after render-prep.js (dsp/vary.js, dsp/psola.js come via dsp/*).
Tests: `node tests/unit/run.mjs` 248/248 (audio 49: compat 1, live 10, beds 6, assets 3, psola 3, budget 1, 1.0's
25). Measured acceptance numbers: pace duration exact (±3 % allowed); word edges vs an energy alignment of tone-burst
words ≤ 14 ms (48 clips × 3 depths; limit 15); realised speed within 3.3 % of the curve over 0.5 s; swell
peak-to-trough = range ± 0.05 dB, curve ≤ 6 dB per 150 ms, no sample step; word offsets vs measured ≤ 0.5 dB (unit),
0.007 dB worst in the browser; TMR/SNR exact to 0.05 dB with live parts and every new bed, in rooms too.
Render time (live stage = what movement adds; this realm, fastest of 15, machine load 5-7 on 2 CPUs): Crowd 3 voices
(1.6-1.8 s each) 4.3 ms (×4 = 17.3 ms), 4 voices 5.7 ms (×4 = 22.9 ms), one 2.5-s voice 2.0 ms (×4 = 7.9 ms);
budget 30 ms. Chromium with 4x CPU throttling (`audio_render.py --timing`, load 7): live stage of a 3-s Crowd
trial's 3 voices 16.9 ms (budget 30); the 1.0 render checks pass too (fastest hrtf 193, ild 156, mono 182 ms vs 250).
Browser suite `tools/with-browser.sh python3 tests/e2e/run_all.py --only=audio` (quick mode): 81/82, every functional
check passes (new: live crowd with mod and rev beds, word offsets vs NumPy, direct-sound swell in a room, ambience
offset and jitter, lazy packs); the one failure is 1.0's hrtf wall-clock check (312 ms, 6 runs, load average 7; 193 ms
in the full timing run above). The live-stage check now always takes >= 12 runs (27.0 ms at load 7).
Open (for the lead): index.html needs `node tools/build-index.mjs` after the merge (three new scripts; shell file);
run_all.py runs only audio_render.py (new browser checks live there); sw.js precache at release; engine: send
`live` per part with the same distribution for every voice, read `report.parts[i].words[k].offsetDb` for scored
words and `report.beds` for A1's bed log.

## 2026-12-03 18:01 UTC — 1.1 m23 (builder m23-audio): memory budget, 16-bit beds, measured rooms, measurements
What changed (brief docs/dev/briefs/m23-audio.md; plan D1, D3, D4):
- `assets.js`: the budget is bytes of decoded samples, `limitBytes` 40 MiB on every device (`setLimitBytes`;
  `setLimit(sec)` kept = seconds of mono float audio at the render rate). Recorded beds (manifest kind 'bed', >= 20 s:
  the 60-s training beds; the 10-s Lab probe bed stays float, so probes are unchanged) are packed to 16-bit samples
  scaled to their own peak: 1.92 MB a minute instead of 3.84; the step lies 90 dB under the peak (78 dB under the RMS
  of the café bed, whose peak is 22.8 dB over its RMS). Beds leave the cache last: least recently used other clips
  go first; beds only beyond 60 % of the budget (12 beds) or when nothing else is left, so a session decodes each bed
  once. level(id) of such a bed is its RMS (one pass, no buffers; P.56 for every other clip as before). New
  `assets.clip(id)` -> {id, sr, len, lev, x, chs, i16, scale, bed} (renderers use it; a 16-bit bed's x is a float
  copy made only if read); `stats()` adds bytes, beds, decodes, bedDecodes, wav, hits, evictions, decodeMs, syncMs,
  peakBytes. 16-bit PCM WAV clips are read in JS (sample / 32768, as tools/audio reads them); decodeAudioData
  remains the fallback for another rate or format.
- `dsp/mix.js` D.loopTo reads only the excerpt's own samples (1.0 scanned the whole clip per wrap) and takes any
  typed array with a scale; float output bit-identical to 1.0 (60 random cases against the 1.0 loop; the three
  ambience compat hashes unchanged). `render-prep.js`: P.loadClip (assets.clip, or samples + level for stand-ins
  such as the engine's tests); ambience beds read their excerpt from the 16-bit samples.
- Measured rooms (D3): `dsp/room.js` D.irMeasures with tools/audio/rooms.py's definitions (first arrival, T20, EDT,
  DRR over -1/+2.5 ms, C50; `cut` for the shipped responses, which rooms.py already cut at their floor).
  measuredModel cuts the direct sound 2.5 ms after the first arrival (was: after the largest sample). roomModel takes
  the response's rt60 and DRR from its manifest entry (else measured here) and its measuring distance: dc =
  dist x 10^(drr/20), a part with no room.dist sits where the microphone was, room.dist moves it (6 dB per doubling);
  a room.rt60 more than 10 % off is ignored with a warning; a missing response warns and uses a synthetic room; air
  absorption counts only the distance beyond the measured one. render.js builds the room model before the parts
  take their distances; `report.ir` = {ids, from: 'manifest'|'response', rt60, edt, drr, c50, dist, size, name};
  drrDb, dc and rt60 as delivered. Compat: the 'measured ir' hash changed on purpose (reason in the test file; 1.0
  shipped no measured response); the other 14 hashes are unchanged.
Tests: `node tests/unit/run.mjs audio` 62/62 (new: audio-rooms 7, audio-cache 6); full unit run 318/319 (the one
failure is game-m0's voices-milestone test, in game files being edited in the shared tree). Browser
`tools/with-browser.sh python3 tests/e2e/run_all.py --only=audio` 95/95, which now includes tests/e2e/audio_packs.py
(13 checks on the real packs: WAV decode in the headless shell 158.0.8127.36 and the full Chromium 153.0.8010.12,
room.ir, 60-s beds, the budget); audio_packs.py without --quick: all 20 rooms deliver the manifest DRR (worst
0.000 dB; 0.003 dB at twice the distance). Fixed: audio_render.py's launch_ready closed its third browser when HRTF
stayed stuck three times and then used it.
Findings: Chromium's decodeAudioData scales positive 16-bit samples by 1/32767 and negative ones by 1/32768 (156,224
samples of the 20 responses differ from the JS reader, by at most 2.7e-5). D.irMeasures on the shipped responses vs
the manifest: DRR within 0.005 dB, T20 within 1.8 % (church 6.6 %: cut at 3 s), EDT within 1.5 %. Firefox and
WebKit are not installed on this machine; the JS reader keeps the response path off the browser's WAV decoder.
Measured (task 3; `python3 tests/e2e/audio_packs.py --measure`, Chromium 158 headless shell, 4x CPU throttling,
2 CPUs, load average 2.2; full JSON in tests/out/audio_measure.json, not committed):
- One 60-s bed (16-kbps MP3), cold, six beds: decodeAudioData alone 61-94 ms; through assets.clip 84-142 ms, of
  which 30-47 ms on the main thread (base64, 16-bit packing, RMS); 1.92 MB kept (the decoder's 3.84-MB float buffer
  is dropped). Packing with Math.round had cost 124-184 ms (load 4.9); rounding by the 16-bit store gives the same
  values in half the time (best of 8: 22.7 vs 44.5 ms).
- First session (the engine's own plan for a new player: Far, Crowd, Strange, Far, Crowd; 108 scored trials, 39
  with-words replays, 20 listen items = 167 renders; 194 clips from the 5 'first' packs, 2 of them beds): 194
  decodes, 0 evictions, cache 26.9 MB at the end and at its peak (budget 40 MiB); waiting for clips 1.72 s in all;
  per render median 0.6 ms, 90th percentile 25 ms, maximum 197 ms; the first render with a bed 164 ms; this file's
  main-thread work 96 ms in all. Memory: JS heap 93.5 MB with every pack loaded, 144.7 MB after the session (after
  GC), 120.5 MB after clearing the cache; renderer resident memory 203 -> 252 -> 226 MB (the cache's share, about
  26 MB, matches its own count).
Open: (1) a bed's first use adds about 110-160 ms (4x) to that trial's start; decoding the session's likely beds on
the plan screen (`ES.audio.assets.preload(ids)`) would hide it (request to the shell and the engine). (2) The room
sound of measured rooms is band-limited near 4 kHz like the synthetic late field (half-rate convolution); a full-rate
path would cost about twice the reverb FFT. (3) Firefox and Safari untested here.

## 2026-12-03 23:59 UTC — fix-2 task 4 (11b625b; brief docs/dev/briefs/fix-2.md)
- js/audio/live.js bed kind 'seats' (each: true): one looping source per talker over its own clip list (mono, one
  active level, a pause at the seam), placed by a delay and a gain per ear (the babble's ITD and ILD); the crowd's
  power is the bed level; 'mod' puts speech-shaped noise under each talker's envelope. Pure builders
  A.live.build.seatLoops/placeSeats; state() reports the loops. Unit seek-trace (builders, crowd on built data).
