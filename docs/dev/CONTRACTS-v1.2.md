# Earshot 1.2 — build contracts (Phase 2 of 1.2). Extends docs/dev/CONTRACTS.md and docs/dev/CONTRACTS-v1.1.md,
# whose ground rules, APIs and lead rulings (R1–R17) stay binding unless a section below changes them. One owner per
# file; cross-owner needs go to docs/dev/requests.md (append-only). Times UTC.

## 0. Ground rules added for 1.2
- The approved plan is docs/dev/PLAN-v1.2.md. The owner's go came on 2026-12-10 21:59 UTC with no board answers, so
  every recommendation stands: surprises are opt-in; extreme variation is a weekly Wild Night plus an optional Storm
  mode; event sounds are synthesized (no recordings); "Say that again" / "Lean in" are on. Every feature names its
  plan item (A1 … G) in a code comment where it is implemented.
- Research: docs/research/v1.2/R18-sudden-events.md, R19-calm-under-stress.md, R20-variation.md, and the backlog
  docs/dev/PLAN-v1.2-backlog.md (items B-01 … B-20). Design numbers come from those notes, never from memory. Where a
  note marks a number as an assumption pending a paper ("Papers needed"), keep it in one named constant with a comment
  naming the paper, so that it can be corrected in minutes.
- 1.1 rulings stay binding, above all R14 (memory must not answer), R15 (one typed guess per slot), R16 (the level is
  descriptive), R17 (Conversation questions need real hearing). Every new trial kind passes the shortcut and memory
  responders (tests/sim/shortcuts.mjs) within chance + 0.05 per bin, judged as R14–R17 say.
- Saves: a 1.1 save loads in 1.2 without loss (versioned migration); new fields get merge rules; export/import
  round-trips. Surprise settings default to off for every existing and new player.
- Safety rules for events (R18 §5, §8.3; R19 §6) are binding on every owner: no air-raid or civil-defence wail, no
  explosion, gunfire, scream or eating sound; event peaks at most −5 dBFS and at most +15 dB over the mix's active
  level; never an event in a player's trials unless that player opted in; a stop control between trials whenever
  events are on; nothing on screen moves or flashes while a sound plays.
- Progress notes, test runs, commits and privacy as in CONTRACTS-v1.1 §0: append to docs/dev/progress/<owner>.md;
  run the suites you touch (unit `node tests/unit/run.mjs`, sims `node tests/sim/run.mjs`, browser suites only through
  `tools/with-browser.sh python3 tests/e2e/run_all.py --only=<owner>`); commit only your own paths with
  `TZ=UTC git -c user.name=Claude -c user.email=noreply@anthropic.com commit -- <paths>` and a message ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; only the lead pushes. Before writing any time, run
  `date -u`; never write a time later than the real clock. Repository-relative paths only in committed files.
- After adding a script file: `node tools/build-index.mjs` (and `--check` before you report).

## 1. Owners (1.2)
As in CONTRACTS-v1.1 §1 (engine, audio, stimuli, shell, exA, exB, lab, game, guide, lead). For 1.2 the builders are:
| Builder | Owner paths | Plan items |
|---|---|---|
| engine12 | engine | A1–A5, B4, B5, B10, C1–C2 scoring, C5–C6 logic, D3, E2 planning, F2–F3 estimators, G: B-02, B-07, B-09, B-10, B-13 |
| audio12 | audio | B1–B3, B6, A1–A2 rendering, C1 renders, G: B-03 |
| stimuli12 | stimuli | D1–D2, held-out tables for D3, G: B-04, B-06 (pack budget), B-11, B-12 |
| shell12 (later) | shell, exA, exB | B7–B9, C1–C4 screens, E entry points, G: B-01 UI, B-08, B-14–B-16, B-18 |
| game12 (later) | game | C4, C5, E1, events weathered, share cards, season event pool |
| lab12 (later) | lab | F1–F5 |

## 2. Shared interfaces (new in 1.2)
Times are seconds from the start of the rendered trial unless a field says otherwise. Every random draw comes from the
trial seed (ES.core.rng forks), so a trial renders identically from its seed.

### 2.1 Scene changes (A1–A3), engine → audio
- `spec.lead` (A1): seconds by which the maskers and beds start before the target's first word; the engine draws it
  per trial (0.3–3 s, mean about 1 s, R20 V1) and logs it; the learner model takes it as a feature.
- `spec.changes = [ … ]` (A2), each `{kind, at, dur, …}`:
  `{kind:'swell', at, dur, db}` (the whole masker bus rises by `db`, 4–10, for `dur`, 0.5–2 s, with ≤ 50 ms ramps for
  sudden swells, raised-cosine otherwise); `{kind:'join', at, part}` (a new masker part starts at `at`);
  `{kind:'walk', part, at, dur, from, to}` (azimuth in degrees, ≤ 30°/s; headphones only, else ignored and logged);
  `{kind:'jump', at, db}` (the bed rises 6–12 dB abruptly and stays: R18 "scene jump").
- `report.changes` echoes what was rendered, with times after any talker pause.

### 2.2 Sudden events (B1–B3, B6), engine → audio
- `spec.events = [ {kind, at, db, az, p, seed} ]`. Kinds: `siren` (p: {type:'wail'|'yelp'|'twotone', d0, v, tc, fade}),
  `horn`, `alarm`, `impact` (p.type 'dishes'|'door'), `cheer`, `laugh`, `shout` (p.voice: a cast voice id; raised effort),
  `callout` (p.callsign: a call sign that is not the player's target, said from elsewhere), `jump` (as in 2.1, also
  usable as an event). Held out for the Lab only: `bark`, `bell`, `chirp` (the engine never puts these in training).
- `db` is the level of the event's loudest 0.4 s relative to the mix's active level (−10 … +15). Events render as
  their own stem after the mix is normalised (speech never gets quieter because an event plays), peaks ≤ −5 dBFS, the
  limiter never acts during an event; energy kept below 8 kHz (R18 §8.3).
- Timing rules (engine, R18 §8.4): never in the first 0.5 s of target speech; onset 100–300 ms before a scored word on
  two thirds of events, over a scored word on one third; at least 1.5 s of target speech after the onset; from 45° to
  180° away from the target, never from its place.
- Talker reaction (B6, audio): `spec.react = {raise: 0.35, pauseAbove: 6, maxPause: 4}`. While an event is more than
  `pauseAbove` dB over the mix, the target pauses at the next word boundary (manifest word times) and resumes when it
  falls below, at most `maxPause` s later; below that, the target rises `raise` dB per dB of event level over the mix
  with the Lombard tilt. `report.words` gives the final word times after pauses; `report.events` gives
  `[{kind, at, end, peakDb, words:[indices of target words that overlap or start within 2 s after the end]}]`.
- Scoring tags (engine): every scored word is tagged `during` (overlaps an event or a change), `after` (starts within
  2 s after an event's end or a change), or `clear`. Event trials never update a dial's threshold or the Earshot level
  (B10); their words feed the recovery model. Words less than 1 s after a scene change carry the change cost in the
  learner model (A5) and are excluded from threshold updates until that cost is estimated.

### 2.3 Dials and modes (engine)
- `events` dial, levels 0–5: none · distant · sudden · overlap · mixed · rush (R18 §8.7; R19 §8.2 axes: predictability,
  intensity, overlap with key words, density, novelty). It exists on Crowd, Conversation, Repair, Far and Missions,
  only for players with `settings.surprise.mode !== 'off'` and an unlocked venue family; Soft caps it at 2. Rate per
  set 25, 40 or 60 % (drawn), one set in five without events, two events in one trial only at level 5 (B5).
- `switches` dial, levels 0–4: p = 0, 1/8, 1/4, 1/2, 1 that the place changes between trials, constant within a set
  of at least 20 trials; at most three talkers while it is above 0 (A3, R20 V5).
- Change kinds `swell`, `join`, `walk` enter like the 1.1 live kinds (blocked → runs → random; one new kind per training
  day; after the exercise's level held for two training days); `lead` is always on and roved (A1, A2).
- Modes: `storm` (E2: opt-in; all change kinds and switches at p ≥ 1/2 for exercises past their first variety stage;
  never moves the default record's dials) and the weekly Wild Night plan (E1, built by game12 from an engine helper
  `ES.engine.wild.plan(weekKey, learner)`; eased to about 80 % predicted correct; never moves a dial).

### 2.4 Settings, actions and records (store schema v3, shell owns migration; engine and game read)
- `settings.surprise = {mode:'off'|'soft'|'full', kinds:{siren, horn, alarm, impact, cheer, shout, callout, jump},
  sampleAt, briefedAt, unlocked:{<venueFamily>: dayKey}}`; default `mode:'off'`, every kind true.
- Coping actions (C1): per set, one `again` (the target phrase is said again over a lighter bed, +3 dB) and one `lean`
  (+3 dB on the target from the next word). Answers to repaired words are logged with `act`, count for half in composure
  marks and never update thresholds.
- Notice-then-return (C2): on about 1 in 12 event trials at full, a `callout` of the player's own call sign comes from
  elsewhere; the answer UI offers "I heard my name" after the sound; noticed or missed is logged as `notice`.
- Tension tap (C3): `tense` 1–3 on a sample of event trials (about 1 in 4, at most 3 per set), logged on the trial.
- Trial records gain compact fields: `lead`, `ch` (changes), `ev` (events: kind, at, db), `tags` ({during, after, clear}
  counts right/total), `act`, `notice`, `tense`. Pressure runs (C5) and Wild Night results are records of their own.

### 2.5 Estimators and held-out sets (engine; read by lab and game)
- `ES.engine.recovery.estimate(records, opts) → {costDb, lo, hi, n, curve:[{lag, acc, n}], firstEvent:{…}}`: the
  cost of an event in dB (through the psychometric slope) with an interval, from training trials pooled per player with
  shrinkage to a prior (R19 §7, R18 §6); the first event of each session is reported apart.
- `ES.engine.heldout.forSeed(playerSeed) → {beds, rooms, maskerKinds, eventKinds}`: deterministic; training never draws
  these; different players hold out different items (D3).
- `ES.engine.adapt.rate(records, condition)`: the slope over the first 16 trials in a condition never heard (F3).

### 2.6 Lab (lab12)
- Probe `through` (form `through-1`, mid distance): an adaptive check with held-out event kinds and a different event
  rate, alternate forms; result in dB with an interval (modelled on the Space probe; R18 §6).
- Probe `newplace` (form `newplace-1`): learning speed in held-out conditions (F3).
- F4: a diary item and an event version of Story (no-harm check on comprehension). F5: export fields for the above,
  with no device facts.

## 3. Milestones and order
- Now: engine12 (M1), audio12 (M2), stimuli12 (M3) in parallel, each from its brief in docs/dev/briefs/v1.2/.
- shell12 (M4) starts at once with the work that needs no engine or audio interface (store v3, opt-in flow, settings,
  backlog items) and wires events, coping and the timeline when engine12 and audio12 land them. When an event trial
  renders and scores end to end in Crowd, the lead builds the first playable test build.
- Then game12 (M5) and lab12 (M6); then reviews (M7) as in 1.1.
