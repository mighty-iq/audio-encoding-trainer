# Earshot 1.1 — build contracts (Phase 2 of 1.1). Extends docs/dev/CONTRACTS.md, whose ground rules (§0), APIs and
# lead rulings stay binding unless a section below changes them. One owner per file; cross-owner needs go to
# docs/dev/requests.md (append-only). Times UTC.

## 0. Ground rules added for 1.1
- The approved plan is docs/dev/PLAN-v1.1.md (owner's go 2026-12-03 13:46 UTC, all recommendations kept). Every
  feature names its plan item (A1 … E5) in code comments where it is implemented.
- Research behind each item: docs/research/v1.1/R0 (audit with file:line facts), R7–R13. Design numbers come from
  those notes, never from memory; texts quote only what the notes say a study found.
- Lab probes keep their 1.0 formats, items and scoring unless a milestone below changes them on purpose (baselines
  must stay comparable); any change to a probe bumps its form id and is logged in docs/dev/DECISIONS.md by the lead.
- Saves stay compatible: a 1.0 save loads in 1.1 without loss (versioned migration in the store); export/import
  round-trips. New fields get merge rules.
- Each builder appends a dated progress note to docs/dev/progress/<owner>.md when it finishes a milestone task:
  what changed, files, tests run and their counts, open issues.
- Run the suites you touch before you report: unit `node tests/unit/run.mjs`, sims `node tests/sim/run.mjs`, browser
  suites through `tools/with-browser.sh python3 tests/e2e/run_all.py --only=<owner>` (three machine-wide slots; never
  start a browser outside the wrapper). Write long outputs to a file and read its tail.
- Commit only your own paths: `TZ=UTC git -c user.name=Claude -c user.email=noreply@anthropic.com commit -- <paths>`,
  message ending with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (no session link). Only the
  lead pushes. Never commit anything from /mnt/user-data or outside the repository.

## 1. Owners (1.1)
| Owner | Paths |
|---|---|
| engine | `js/engine/**`, `tests/unit/engine*`, `tests/sim/**` |
| audio | `js/audio/**`, `tests/unit/audio*`, `tests/e2e/audio_*.py` |
| stimuli | `tools/audio/**`, `data/**`, `audio/**`, `docs/dev/STIMULI.md`, `LICENSES-ASSETS.md` |
| shell | `index.html`, `css/**`, `fonts/**`, `js/core/**`, `js/ui/**`, `js/app.js`, `tools/build-*.mjs`, `sw.js`, `manifest.webmanifest`, `tests/unit/core*`, `tests/e2e/**` except other owners' suites |
| exA | `js/ex/{crowd,far,strange,repair,conversation}.js`, `tests/e2e/exA_*.py` |
| exB | `js/ex/{echo,seek,seek-scene,voices,voices-own,missions}.js`, `tests/e2e/exB_*.py` |
| lab | `js/lab/**`, `tests/unit/lab*`, `tests/e2e/lab_*.py` |
| game | `js/game/**`, `tests/unit/game*`, `tests/e2e/game_*.py` |
| guide | `docs/guide/**` |
| lead | `docs/dev/*` (except STIMULI.md), `docs/research/**`, `CLAUDE.md`, `README.md`, releases, integration fixes |
For a milestone the lead may give one builder several owners' paths; the brief says so, and then that builder is the
only writer of those paths until it reports.

## 2. M0 — Earshot 1.0.1 (small fix release)
Builders: m0-app (engine + exA + exB + game paths), m0-shell (shell paths), m0-guide (guide paths). Briefs in
docs/dev/briefs/m0-*.md.
- M0.1 Crowd level cue (plan A1, interim): with exactly one other voice, the delivered target-to-masker ratio never
  goes below 0 dB; the learner is updated with the delivered value; the dial's floor for that case is shown honestly
  where the UI reports the setting. A quieter-voice responder in tests/sim (picks the quieter voice's words whenever the
  target is the quieter voice) stays within chance + 0.05 in every bin of one-voice Crowd trials.
- M0.2 Near-twin (plan B10, interim): the shift direction of the near-twin voice is drawn at random per trial; the
  closest other voice's pitch gap in semitones is recorded in `meta.f0gap`.
- M0.3 Claim fixes (plan C9; R0 §4 and lines cited there): the variety breaker never promises variety it cannot add;
  the "10 voices" / "20 voices" milestones are not offered while unreachable; "A voice from one word" is not awarded
  for phrases (rename to what is played, or withhold); Repair's texts no longer say early or late lost words; Voices'
  bet text matches what the build delivers. Every changed text names the numbers the code keeps.
- M0.4 Options after the sound (plan A2 core): in every keyword exercise the answer options appear (or become
  active) only when the trial's sound has ended; replays never hide them again. Tutorials still teach correctly in two
  minutes. Lab probes are unchanged (they keep 1.0 formats).
- M0.5 Hear it again with the words (plan A5): after every miss in a keyword exercise, the same mix replays
  automatically with the target's words on screen (from the TrialSpec: `feedback.replays[i].showText` /
  `meta.text` / `feedback.text`); the player can skip it with Next. Exercises whose TrialSpec lacks a with-words replay
  gain one (m0-app adds it in the generator; m0-shell renders it).
- M0.6 Guide 1.0.1: claim fixes from docs/research/v1.1/R10 §8 and R11/R12 where the guide cites those studies;
  texts for M0.1–M0.5; version 1.0.1. PDF rebuilt.
- Version string 1.0.1 (shell); release steps (single file, sw.js, README) by the lead after the reviews.

## 3. Interfaces planned for M1–M6 (to be detailed in each milestone's section before its builders start)
- TrialSpec additions: `setting.cond` (named condition shown on screen), `setting.stage` ('blocked'|'runs'|'random'),
  `setting.live` ({swell:{range, shape}, pace:{m, hz}, lilt:{kind}}), `meta.levelRank`, `meta.offsets` (dB per scored
  word), `meta.bed` ({id, offset}), `meta.masker`, `meta.f0gap`, `meta.catch`, `question.mode` ('tap'|'type').
- Audio spec additions: `part.live` (applied before calibration; word times remapped), new bed kinds (modulated,
  reversed speech), `bed.tilt`, `bed.offset`; report adds per-part word offsets.
- Engine: controller returns `cond`, `stage`, `live`; planner returns listen-only blocks and the day's amount;
  learner takes trial features (level rank, live offsets) in `predict`.
- Store v2 records with migration from v1: learner stages and mastery days; game level, marks, seasons, weekly plan,
  ghost runs; log listen counts; compact trials with condition and answer mode.

## 4. M2 audio (builder m2-audio, worktree branch, merged into `build` after 1.0.1 is cut)
Owner paths: audio's (§1). Brief: docs/dev/briefs/m2-audio.md. Everything below is additive: a 1.0 spec renders
exactly as before (bit-identical where no new field is set).
- A1 beds. New bed kinds: `'mod'` (speech-shaped noise multiplied by a speech-like envelope drawn per trial: either
  the envelope of live babble or 2–8 Hz random modulation; `bed.depth` 0–1) and `'rev'` (live babble from reversed
  training clips; `bed.clips` as for babble). New bed fields for every kind: `tilt` (dB per octave, applied after
  generation, ±6), `offset` (s into a recorded ambience; `'random'` draws one from the trial rng), `jitterDb` (random
  level jitter ± this, drawn per trial). `report.beds[i]` gives `{kind, id, offset, db, tilt}` as delivered.
- D9 live voices on parts: `part.live = { swell?:{range, shape:'drift'|'trail'|'dip'|'lean', at?}, pace?:{m, hz,
  phase}, floor?:{db, m} }`. Order: pace (WSOLA with a time-varying analysis hop; output duration within ±3 % of the
  input; returns a time map) → swell and floor gain curve (raised-cosine segments; slope ≤ 6 dB per 150 ms; `at` is
  the time in s, in the original clip's time, of the word a `dip`/`lean` targets; mean level kept) → existing fx →
  calibration to `part.db` (the part's mean active level stays the planned level within 0.5 dB). Word times from the
  manifest (`wt`) are remapped through the time map. `report.parts[i].words` = `[{w, t0, t1, offsetDb}]` with each
  word's local level offset re the part's planned level (within 0.5 dB of measured), and `report.parts[i].dur`.
  Every random draw comes from the trial seed (ES.core.rng fork per part).
- `part.live.lilt` (pitch contour ×k, TD-PSOLA with build-free pitch tracking) is implemented in
  `js/audio/dsp/psola.js` behind `ES.audio.native.liltOk` (false by default) and is not used by the engine until M6's
  quality gate passes. A prototype exists outside the repository (the lead will paste it into the brief's folder as
  a starting point); port, test and improve it.
- Budget: added render time for swell + pace ≤ 30 ms per 3-s trial on a desktop CPU × 4 (measured in unit tests and
  reported), no allocation per sample in inner loops.
- D1 lazy packs, audio side: `ES.audio.assets.buffer(id)` waits for the clip's pack when it is not loaded yet, by
  calling `ES.core.loader.pack(name)→Promise` (shell provides it in M2; until then the function may be absent and
  every pack is present, as in 1.0).

## 5. M3 stimuli (builder m3-stimuli, worktree branch, merged into `build` after 1.0.1 is cut)
Owner paths: stimuli's (§1). Brief: docs/dev/briefs/m3-stimuli.md. Raw corpora stay in the container's corpora folder
(never committed). Plan items D2 (natural voices), D3 (measured rooms), D4 (bigger pools, recorded beds ≥ 60 s), the
F0-movement column for every training voice, the licence ledger, and a pack layout for D1 (which packs a first
session needs; sizes). Formats stay those of CONTRACTS.md §6, extended additively (new fields get documented in
STIMULI.md): e.g. `kind:'rir'` clips with `rt60`, `drr`, `room` metadata; `voices[id].f0sd` (semitones);
`manifest.clips[id].wt` for every speech clip.
