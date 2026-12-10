# Progress — audio12 (Earshot 1.2, M2 audio; brief docs/dev/briefs/v1.2/audio12.md)

## 2026-12-10 22:46 UTC — tasks 1–2: event stem (B2) and event library (B1)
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
