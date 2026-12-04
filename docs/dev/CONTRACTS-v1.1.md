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

## 6. M1 + M2 engine (two builders after m0-app reports: m1-engine and m2-items)
Ownership split inside the engine: **m1-engine** owns `js/engine/{learner,controller,planner,plateau,flow,score}.js`,
any new core files it adds (e.g. `js/engine/stage.js`, `js/engine/dose.js`), `tests/sim/**`, `tests/unit/engine-core*`;
**m2-items** owns `js/engine/dials.js`, `js/engine/items/**`, `tests/unit/engine-items*`. Shared data shapes below; a
change to them goes through docs/dev/requests.md and a lead ruling.

Shared shapes
- `setting` (controller → items → views → log): `{dials, focus, anchor, warmup, cond:{id, label, family, kind:
  'confusable'|'distinct'}, stage:'blocked'|'runs'|'random', live:{floor:{db,m}, swell?:{range,shape}, pace?:{m}},
  dose:{scored, heard, amount}, assign:{schedule:'blocked-first'|'serial-first', amount:40|80} }`. `cond.label` is
  the name shown on screen ("Same-sex voice", "Uneven pace").
- TrialSpec `meta` additions: `levelRank` (1 = loudest), `f0gap`, `maskerWords`, `bed:{id, offset}` (from the render
  report), `offsets` (per scored word, dB, from the report), `stress` (true when a step is a labelled stress test),
  `catch` (M4), `yardstick` (C2), `planned` (planned accuracy).
- Learner `predict(ex, dials, features)` takes trial features `{levelRank, offsets, live}`; thresholds per condition
  where conditions are mixed (B2); the guessing floor per slot is 1/(1 + k) when the options hold k other voices'
  words (B9).

m1-engine (plan B1–B4, B6 engine side, B7, B9; sims)
- B1 dose per day and exercise (parameters `DOSE = {edge:60, other:40, accent:80, accentScoredMin:40}`; listen-only
  blocks of equal size, adjacent, same talkers and conditions; counted only on days with scored practice of that
  exercise; `planner.today(exId) → {scored, heard, amount, reached}`); at most 3 exercises per sitting, the others on
  other days; a sitting fits `profile.settings.sessionMin` and the day's amount may span two sittings.
- B2 stage machine per exercise and condition family exactly as PLAN B2 (gates in training days with ≥ 40 trials,
  runs ≥ 5 with `cond.label`, runs stage not judged on day 1, no random mix of a newly taught condition's neighbours
  at the end of the sitting that taught it, widening only when thresholds are flat or improving and the switch cost
  ≤ 0.05, variety paid for with easier settings, difficulty or variety never both in one set, focus dial held in runs
  ≥ 5, Crowd headphone rule, new target voices one per set first). Which conditions are confusable vs distinct is a
  table per exercise in the engine, documented in docs/dev/progress/engine.md.
- B3 mastery across days; B4 plateau diagnosis in order with ≤ 1 card per session and only levers that exist (texts
  promise only what the lever does); B9 floor; B6 fields; B7 seeded assignment stored once per player.
- Learner and log migrate from v1 records without loss (unit-tested on a 1.0 save fixture).
- Sims: learners gain a daily-dose threshold, a random-mix penalty for confusable conditions, a switch cost and
  overnight consolidation; responders: shortcut, memory, level (quieter/louder voice) and moving-voice. Checks: 1.0 vs
  1.1 schedules compared (time to threshold, retention); every responder within chance + 0.05 in every bin.

m2-items (plan A1 engine side, B5, B10, D9 dials)
- A1: Far and early Echo build the per-trial noise mix (live babble + room-coloured speech-shaped noise + the
  recorded loop at a lower, jittered level from a random offset, tilt jitter ±3 dB/octave; 'mod' and 'rev' beds join
  the masker choices) with the audio fields of §4; Crowd roves the target's level rank (one other voice: which voice
  is louder drawn at random and the dial becomes |ΔL| 12 → 0 dB, replacing M0's floor; more voices: each other voice
  ±4 dB around the planned level); `meta.levelRank` set.
- Always-on floor `part.live.floor = {db:1.5, m:0.1}` on every voice of every training trial (not Lab probes, not
  yardstick sets).
- D9 dials: `swell` (Crowd, Far on the direct sound, Echo) steps 0, 3, 6, 9, 12, 15 dB with shapes; `pace` (Crowd; a
  Strange family "an uneven talker"; Echo low steps only) steps m = 0, 0.2, 0.35, 0.5, 0.65, 0.75 with `meta.stress`
  for m ≥ 0.5; every voice in a mix draws from the same distribution; Repair gets a "the word fades out" fill step.
  Entry and staging follow §6 m1-engine B2 (first week: floor only).
- B10 Crowd's voice ladder evened (step 1 = same sex at 2–6 st; near-twin as in M0); B5 raised ceilings where a dial
  sits at its maximum (Repair two lost words or background noise, Strange combined families, Echo longer delays).
- Unit tests for every generator change; solvers and shortcut responders still pass on 10,000 trials per generator.

## 7. Lead rulings for 1.1 (binding)
- R4 (2026-12-03 16:28 UTC; answers m1-engine 16:17) Crowd level rank with two or three other voices: the ratio stops at
  0 dB for any number of other voices (the target is never planned below the others' level), and the others keep their
  ±4 dB spread around the planned level, so near 0 dB the target is not always the loudest. Below 0 dB the spread
  cannot hide the rank (sim: the quietest-voice responder wins 86–100 %), and at a party a talker is followed by voice,
  not by being the quietest. Difficulty beyond 0 dB comes from more voices, closer voices, live movement (swell flips
  the rank inside a trial), noise beds and space. Check: every level responder within chance + 0.05 in every bin
  except bins where the target is ≥ 4 dB louder than every other voice (the audible easy end, reported, not failed).

## 8. M4 — answers (A2, A4, A6, A7); builders after M1/M2 report: m4-engine (score.js, items, dials, sims) and
## m4-ui (shell, ex, game paths)
- A4 typed answers. `question.mode = 'type'` on a slot set means the player types; the view shows a text field (the
  phone keyboard must leave the prompt, the field and Done visible at 360×640) and a "Tap instead" link only when the
  Settings switch "Answer by tapping" is on. Where: Repair's and Echo's top step, a "Type it" round (one set in four
  once the player's edge has held ≥ 2 days) in Crowd, Far, Strange and Voices, and the Lab's open-set check (M6).
  Scoring `ES.engine.score.typed(answer, slot) → {correct, matched, kind:'exact'|'typo'|'homophone'|'number'|
  'wrong'|'other-real-word'}` per keyword: non-word typos within an edit distance scaled to word length count, a
  different real word (in cmudict or the vocab) is wrong, homophones and number words or digits count, plurals of the
  keyword count, order of keywords does not matter (Bosker 2021 fuzzy matching). A test set of ≥ 200 hand-scored
  cases in tests/unit/score-typed.cases.json; agreement ≥ 95 %.
- A2 options from real confusions: each closed-set slot draws foils from (1) the player's own recent errors on that
  word family, (2) phoneme neighbours (one or two phoneme substitutions from cmudict, same syllable count), (3) the
  pool; 6 options at the hardest closed step of Crowd, Far, Strange and Repair, 4 below. Foil sources logged.
- A6 "not there" trials (≤ 5 % of scored trials, never in a tutorial or the first week): the call sign or keyword is
  absent; the view offers "Not there"; scoring and the learner treat them apart (no threshold update; a false alarm
  rate per player). Occasional uncertainty about where or who the target is (Crowd: the call sign comes 0.5–1 s late
  in 10 % of trials once runs are random).
- A7 strategy spotting: answers faster than the player's own guessing threshold (1st percentile of their response
  time on correct trials over the last 200, floor 400 ms after the answers open; ruling R8) are set aside, not scored, with a gentle
  "That was fast — did you hear it?" line once a session; error profiles (intrusions, sound-alikes, wrong voice) feed
  one tip between sets and the plateau reasons. "I didn't catch it" key in Crowd and Far: replays the same mix once
  at +3 dB target level and records a miss without a guess (the learner counts it as wrong at the original level).
- Checks: scorer agreement ≥ 95 %; phone typing layout at 360×640 with the keyboard open (simulated viewport 360×360
  for the visible area); catch-trial share ≤ 5 %; sims: a guessing responder gains nothing from typed rounds; the
  two-minute start unchanged (typed rounds never appear in tutorials).
- R5 (2026-12-03 17:26 UTC; answers m2-items and m1-engine on R4's check) A louder-voice responder is reported, not
  failed, wherever the target is planned above the others (ratio > 0 dB): following the most audible voice is the
  easy end of real listening, not a cue that the lab adds. The quieter-voice and moving-voice responders must stay
  within chance + 0.05 in every bin.
- R6 (same time; answers m3-stimuli's size question) The single offline file may grow to about 26 MB to keep every
  pack (Pages loads lazily: a first session needs the 'first' packs, 3.3 MB). Test builds are published with
  publish_files (32 MiB per file). If the owner's phone loads it badly, a lighter offline file is the fallback.
- R7 (same time) Recorded beds: the engine draws each recorded bed's offset where this player has heard it least,
  and a recorded bed plays on about 45 % of Far and Echo trials (m3-stimuli's exposure check passes at that share).
  The M3 check stays: no 0.5-s stretch of a recorded bed heard more than 4 times a fortnight by a simulated player.

## 9. M5 — game (C1–C8, B8); builder m5-game owns js/game/** and its tests, plus the screens it registers
## (CONTRACTS.md §11); engine and shell needs go through requests.md
- C1 Earshot level (board decision: a number): built only from confirmed marks, a mark confirmed once passed on two
  different days; never lost; a break widens an uncertainty band shown as "±" (Glicko-style), it never lowers the
  number; never from time or trials played. Marks per exercise family on the player's own scale (C2).
- C2 Skill meters per family with a "next mark" bar measured against the player's own first-week level (everyone can
  earn marks); an occasional "how sure were you?" tap after a set (at most one a session). Yardstick sets every
  ~14 days per exercise: fixed settings, fresh items, no live movement at all (ruling R10), `meta.yardstick = true` (engine
  supplies them through the planner; request it); their results feed the marks; in-game dB and Lab results never
  merged on one chart.
- C3 Honest start: the first week of each exercise reads "measuring your start"; personal bests and milestones only
  on the careful estimate (m − 1.28 s beats the best careful value so far). Check: a simulated non-learner gets a
  personal best in ≤ 10 % of sessions; the level overclaims for ≤ 5 % of simulated players.
- C4 Seasons of about six weeks: a goal the player picks from three, a season card at the end (shareable, no name
  but the nickname), nothing resets or expires; B8 at a season's end offers a lighter rhythm (two sittings a week) and
  schedules a Lab re-check 4–6 weeks after the last sitting.
- C5 Weekly plan the player sets (sittings per week); after a missed week a welcome-back gift (a new voice or room,
  real content); cumulative counts only; nothing anywhere counts days or weeks in a row.
- C6 Ghost race: race your own best run of the same exercise and step, or a friend's share code, set one step ahead;
  the race shows only after the set (never during a stimulus); Crew card adds friends' share codes, no ranking.
- C7 Encore marks for mastered venues; surprise firsts only for real firsts; a weekly variety recap ("5 rooms,
  9 voices, 4 noise types") from the trial rows.
- C8 Daily minute: one seeded one-minute challenge per day (seed = UTC date), identical for everyone, a result card
  to post with the Chimera link, no streak.
- Store: game record v2 with migration from v1 (venues, cast, badges, pbs, weekly kept). Chimera invitations at
  personal bests, marks, season ends and exports only, never during a set.

## 10. M6 — Conversation, Seek Trace, lilt gate, Lab (builders m6-content, m6-seek, m6-lab; paths per §1)
- D7 Conversation (new exercise `conversation`): two or three talkers take turns (and sometimes overlap by up to
  0.5 s) in party noise; the player follows who is speaking (tap the speaker on the field after each turn, or at the
  end) and answers gist questions about what was said (closed set below the top step, typed at the top step). Dials:
  noise level, talkers (2–3), overlap, similarity of voices, live movement once unlocked. Content: original scripted
  exchanges (≥ 60, each 3–5 turns of one sentence, everyday topics), synthesised with the cast's voices and natural
  voices; recogniser pass on every turn. Two-minute start with its own tutorial. Bet tag: following a conversation
  (attention switching between talkers; under-tested as training).
- D8 Seek Trace (bet): a board where the player keeps a finger on a hidden path; the target voice is clearest on the
  path and degrades with distance from it (continuous audio feedback through ES.audio.live); score = mean tracking
  error; a ratchet lowers the noise ceiling after each finished board; paths gain corners with level; the search
  board stays. "Seek weeks" opt-in plan; the help text states the study's dose (median 35 h in 30–60-minute sittings)
  and that 1.0's Seek copied only the search part.
- D9 lilt gate: `ES.audio.native.liltOk` stays false until (1) the recogniser passes ≥ 98 % of training clips at
  ×1.5 and ×0.25 (build-time run in tools/audio, clips failing are flagged per clip and excluded) and (2) the owner
  marks 20 random processed clips blind on a private check page with ≤ 1 "broken". Then the engine may use the lilt
  conditions (everyone natural, everyone lively, everyone flat, target apart).
- Lab E1–E5 (lab builder): E1 open-set check (typed sentences, the 8 held-out natural voices, level rank roved from
  the start; new form id); E2 Two voices draws new sentences each week; E3 response-time trend on correct trials (same
  device only); E4 headphone spatial-release check (co-located vs ±90°, difference score); E5 probe items never repeat
  for a player, sentence probes count from the third run and digits from the second; Lab and diary side by side.
  Existing probes keep their forms so 1.0 baselines stay comparable.
- R8 (2026-12-03 19:03 UTC; answers m4-engine) The fast-answer threshold uses the 1st percentile of the player's own
  correct response times (floor 600 ms after the sound), not the 5th, which by definition set aside 5 % of genuine
  correct taps. Options already appear only after the sound, so this rule only catches reflex taps.
- R9 (same time) AudioMNIST digits stay out of training: training on them would turn the Lab's digits check from a
  mid-distance probe into a near one.
- R10 (2026-12-03 20:01 UTC; answers m5-game's conflict between §6 and §9) Yardstick sets play with no live movement,
  not even the always-on floor, as §6 says: a yardstick is a fixed measurement and should be the cleanest repeatable
  sound; PLAN D9's "stay at the floor" meant "no live dials".
- R11 (2026-12-03 20:31 UTC; answers m6-stimuli's lilt-gate result) The recogniser part of the lilt gate compares
  processed clips with a matched no-change control under the same test noise: ×1.5 passed 93.0 %, ×0.25 92.3 %, the
  control 92.3 %, so the processing costs nothing measurable there; the 98 % bar assumed clean audio and is replaced by
  "not below the matched control", with per-clip flags (1,579 clips pass both conditions and only those are eligible).
  The owner's blind check (20 clips, ≤ 1 marked broken among the processed ones) stays; liltOk stays false until then.
- R8 amended (2026-12-03 21:02 UTC by fix-1 on the lead's instruction): the floor is 400 ms after the answers open.
- R12 (2026-12-03 21:29 UTC; answers fix-1) Yardstick sets stay outside planned sessions: Home offers a due yardstick as
  its own card, like a Lab check-in; a reload during one restarts it; they never count toward the day's amount.
- R13 (2026-12-03 21:48 UTC; answers m6-conv) Conversation's "Who said it?" must not be answerable by "whoever talked
  longest": choose the question's turn so that the talker with the most speech is the answer in about 1/k of trials
  (k talkers); check with the longest-talker responder within chance + 0.05 in every bin. Item memory: returns of an
  exchange ask a different question or turn where one is left; the 69-exchange pool is a known 1.1 limit (more in 1.2).
- R14 (2026-12-04 00:59 UTC; answers RV11-stimuli S11-02, S11-03) Memory must not answer. A scored answer needs this
  trial's sound, also for a player who remembers every earlier trial. Check (tests/sim/items.mjs; real planner, flow and
  generators; ≥ 12 players × 28 days; a low-variety and a high-variety profile): a memory responder remembers every item
  it heard with its answers; for each scored slot it knows everything else a player can take in without that word: the
  prompt on screen, the voice, and every other word of the item, scored or not. It picks the option most often right
  before for the most specific cue it remembers (voice + rest of the item before rest of the item alone), uniform among
  options it cannot tell apart. Target: within chance + 0.05 in every exercise and week at the default option count; at
  the six-option step within 1/4 + 0.05. PLAN A3's "≤ 25 % replays" is withdrawn: a pool that fits the offline file
  cannot meet it at the 1.1 dose; replays stay reported as information. Means, in this order: (a) cue-matched foils: a
  slot's foils come first from the answers that items sharing its cue have had in the player's reachable pool; (b)
  crossed item sets: every cue is shared by at least four items with different answers in each stage's reachable pool,
  preferably one rhyme family or confusion set so that the closed set stays confusable (re-text and re-render where
  needed; every new clip passes the recogniser check on its decoded MP3; items that cannot be crossed are dropped);
  (c) only where (a) and (b) cannot reach the target (natural recordings): the item counts toward thresholds, marks, the
  level and plateau evidence on its first hearing per player only and trains unscored afterwards (reported). Budget:
  single file ≤ 31.0 MB; first session ≤ 3.6 MB compressed.
- R15 (same time; answers RV11-science H1, M2, M3, M7) Typed answers commit to one guess per slot. A line scores a slot
  right only when it holds no other candidate for that slot: another word of the slot's options or reachable pool, a
  word another voice said in the mix, or another number in a number slot; such a slot scores wrong and the feedback says
  "two answers: pick one". Harmless extras stay free (function words, the call sign, the rest of the sentence, a repeated
  word). A real word is never accepted as a typo of another real word (the typo limits match the real-word list built by
  tools/audio/phon.py). Numbers and times are read in every common form ("nineteen forty five", "1945", "6:30pm",
  "8 pm", "half past six"). Check: a hedging responder (two or three candidates) in tests/sim/answers.mjs scores no more
  than a committing one; agreement with a held-out human-scored set (kept by the lead, not shown to builders) ≥ 95 % on
  clear decisions.
- R16 (same time; answers RV11-science H2) The Earshot level counts growth, never time played. Rungs passed by the end
  of the measuring week are the start (shown as "where you started", not counted). A later rung counts when the careful
  value from a recent window of fixed size (so its precision does not keep growing with trials played) beats the start's
  careful value, frozen at the end of the measuring week, by at least one step on two training days. Marks are still
  never taken away. Check (C3 sims with new seeds; 12 non-learners and 12 improvers × 56 days): a non-learner's median
  level at day 56 ≤ 10 % of an improver's; counted per mark against each dial's true ability, ≤ 5 % of players hold a
  confirmed mark their ability does not support.
- R17 (same time; answers FRESH-B-11/FRESH-A-11 Conversation findings, RV11-stimuli S11-01, S11-10, RV11-science L)
  Every Conversation question needs the sound. Each content question gets at least three wrong options that plausibly
  answer it (same kind of thing, fits the question), where possible words said elsewhere in the same exchange, else
  sound-alikes of the answer. "Who said it?" asks about a stated fact; its answer is the talker who stated it (never a
  word said only inside a question, never one both talkers say). Tutorial exchanges are never scored. Check: (1) an
  independent blind reader answering from question and options only scores ≤ chance + 0.05 (run by the lead with a
  fresh agent); (2) a "caught any word" responder (picks an option said anywhere in the exchange, uniform among those)
  ≤ chance + 0.10 in tests/sim; (3) R13's longest-talker responder stays within chance + 0.05.
- R16 amended (2026-12-04 03:13 UTC; answers fix3-game's report and the unit check at be29593: improvers earn no
  counted mark in eight weeks) A one-step gain cannot be certified dial by dial (per-dial posterior SD 2–3 steps), so
  the level counts growth per exercise from pooled evidence. (1) At the end of an exercise's measuring week, freeze its
  start model: the learner's posterior means for that exercise plus one calibration offset (an ability shift in
  steps fitted so the frozen model's predicted accuracy equals the observed accuracy over the measuring week's scored
  trials). (2) Over a window of the exercise's last N scored trials (N fixed; memory-possible, catch, set-aside and
  listen-only trials left out), estimate the growth δ: the single ability shift, in steps, that best explains the
  window's outcomes under the frozen start model, with its standard error from the Fisher information. (3) The
  exercise has grown k half-steps when δ − 1.28·SE ≥ k/2 on two training days; the level is the sum over exercises
  of the highest k reached, never taken away. Start marks stay shown as "where you started"; rungs, venue masteries
  and Trace ceilings stay as achievements and count toward the level only through (3). Check (C3 sims, ≥ 4 seeds,
  12 non-learners and 12 improvers × 56 days): improvers' median level ≥ 2 at day 28 and ≥ 4 at day 56; a non-learner's
  median level at day 56 ≤ 10 % of an improver's; ≤ 5 % of players hold a counted half-step their true ability does
  not support (true δ from the sim's abilities).
- R16 second amendment (2026-12-04 03:47 UTC; answers fix3-game's report on the pooled test: one step moves accuracy
  by about 4 points, so 120 trials give an SE of 1–1.3 steps, and per-dial start values are off by 2–7 steps; no
  in-app measure certifies a one-step gain within weeks except the Lab's probes, which were designed for it). The
  Earshot level describes what a player handles now; it makes no growth claim. Level = the number of rungs (absolute
  levels of the dials, venue masteries, Trace ceilings) whose careful value from a fixed-size recent window of the
  exercise's scored trials (memory-possible, catch, set-aside and listen-only trials left out) is past them on two
  training days; never taken away. The measuring week shows "measuring", then the level appears as "your level". Texts
  say "you handled X" (a fact), never "you improved"; claims of improvement come only from the Lab's verdicts. Season
  goals are practice and variety goals (days trained, exercises, firsts), not growth goals. Check (C3 sims, ≥ 4 seeds,
  12 non-learners and 12 improvers × 56 days): ≤ 5 % of players hold a counted rung their true ability does not support
  at day 28 and at day 56; a non-learner's median level change from day 28 to day 56 ≤ 10 % of an improver's over the
  same days; improvers' median level rises by ≥ 2 from day 14 to day 56.
- R17 amended (2026-12-04 05:14 UTC; answers the lead's blind readers on fix3-conv's re-text: 0.533 for one reader
  seeing all 150 questions, who used cross-question cues; 0.46–0.49 for isolated readers who saw one question per
  exchange, from typical answers and wording): a scored trial shows one content question (taps) or two typed ones (no
  options), so the measure is isolated readers. Questions right for an isolated reader are rewritten (text only, the
  audio stays): neutral wording with no hint word ("already", "finally", "must"), and wrong options at least as typical
  as the answer for that question, said in the exchange where possible. Check: two fresh sets of isolated readers
  average ≤ chance + 0.05; a question right for both fresh readers is retired from scoring (practice only).
- R16 final (2026-12-04 05:01 UTC; answers fix3-game, bdd2085): the level is descriptive, so it may rise when a player
  first plays an exercise or a condition and when the window confirms what the player already handles; that is not a
  claim of improvement and no text calls it one. The binding checks are: ≤ 5 % of players hold a rung their true
  ability does not support (day 28 and day 56; passes on 5 seeds: 0–4.2 %) and improvers' visible rise (+7 to +11 from
  day 14 to day 56). The day-28-to-56 ratio is reported, not a gate (non-learners 27–88 % of improvers, mostly first
  measurements of exercises and conditions; climbs on dials measured by day 28: 22–57 %).
