# Progress: engine (resumable notes; times UTC)

Owner paths: js/engine/**, tests/unit/engine*, tests/sim/**, tests/fixtures/{data-fixture,rng}.js. Never pushes.

## Status (2026-11-27 02:37 UTC)
CONTRACTS §5 implemented for all seven exercises (missions has no dials). Unit tests: 38 engine tests pass with
`node tests/unit/run.mjs engine` (whole suite green). Full verification: `node tests/sim/run.mjs --real` (results in
the Results section). Engine files load in the order of tools/build-index.mjs (items/adapt.js loads via `items/*`).
Lead follow-ups of 19:40 UTC done in 61c3b41 (Seek live fields and preview, noteMet, foil types, plateau retune),
plus game's 19:16 request (venue sets keep their Strange family). Fix round 1: every engine finding fixed (section
"Fix round 1"). Round 2 (section "Round 2"): answer-only cues at chance + 0.05 on real data for mixed and single
players; 51 engine tests pass. Final check FC-01/02/03 (section "Final check"): 53 engine tests, 224 in the suite.

## Files
- dials.js — dials per exercise (real units; ordinal ladders easy → hard, model unit = level index), slope priors
  (R4: 4 × %/dB / 100), threshold priors, drift; `ES.engine.dialMeta` (guess rate, slots, primary dB dial, set
  length), `ES.engine.model` (target 0.72, anchor 0.90, warm-up 0.85, floor 0.65, lapse 0.04, comfort F 0.92,
  driftScale 1.5). `comfort` = fixed easy level (= start; null for Strange family dials); `margin` = how far below
  a player's edge the other dials sit.
- learner.js — model p = γ + (1−γ−λ)·Π F_i(x_i), one logistic component per active dial; θ_i = level where p = 0.72
  with the other typical dials at comfort (z* per context). Posterior per (context, dial) stored {m,s,n,at,h,f,lf,u};
  each trial updates the FOCUS dial only, on a 61-point grid (per-slot likelihood, slots discounted k^0.7), then
  moment-matches; drift per trial (×1.5) and per day away (cap 1.5 × prior SD). New-condition (< 3 items), warm-up,
  tutorial and `noUpdate` trials do not move thresholds. Crowd with headphones keeps its own posteriors
  ('crowd@hp', seeded from the plain ones). Breadth: +0.1 when the last 20 EDGE trials ≥ 0.75, −0.15 below 0.55.
  `E.lrOf(x)` accepts an instance or a stored record; the default instance loads lazily from the store; the
  shell saves. `noteMet(id | [ids])` counts voices met outside trials (Voices tutorial; the app's learner saves at
  once), `met()` lists them.
- controller.js — `next(exId, ctx)` → {dials, focus, anchor, warmup, p, target, breadth, ctxKey, family, floor?,
  saturated?, overnight?, pinned?, eased?, coach?}. Edge: focus at p 0.72, others at comfort; anchors every 4th–5th
  and after two misses (prop < 0.5); warm-ups: first 2 trials of a set (3 after a break) and new conditions; focus by
  learning-progress bandit + uncertainty + staleness, 20 % exploration; floored dials re-tested 12 % of the time.
  Variety: uniform focus, breadth 1. Focus: 60 % on the dial behind `ctx.lab.weakest` (PROBE_MAP), else the dial
  furthest below its prior. Free: overrides + coach suggestion. Pins (`set.pin`, `set.focus`): `supports.pin`.
  A venue set keeps its Strange family (`set.family`, or the family of `set.focus`), and venue sets (pins, a focus
  dial or a family) run at the edge in Path mode too. Direct callers (shell style: plain set object + index + prev)
  get a hidden per-set memo that carries pin/focus/family.
- path.js — STAGES per exercise (venue, fixed dials, primary ladder) → blocked steps then a mixed step; mastery at 5
  fully right in a row or ≥ 80 % of the last 15; floor eases the primary dial; 15 trials < 50 % → one step back.
- items/common.js (option builder, memo), items/data.js (index, voice pools, maskers by similarity, beds, rooms),
  items/adapt.js (reads the stimulus schema as built; ready(ex)), items/{crowd,far,strange,repair,echo,seek,voices}.js.
  Seek's audio.live = {bed, target, decoys, found (field units = the locate radius), spatial, seed, start, headTurn}
  (no `radius`: the live scene reads that as metres per field unit); meta.preview = another clip by the target
  voice with none of the scene's words (relaxed: none of the called words; null + 'no preview'), never an option.
- score.js, plateau.js, planner.js, flow.js (set runner: start/next/answer/skip/end/snapshot/resume/exposure; `end`
  = log entry with end/avg/sd/idx/foci/pb/pbs, plus partial/planned/why, replaced, learn:false when they apply).
  flow.start(…, {learn:false}) leaves the learner untouched; flow.skip(sc, {reason:'error'|'void'|'skip', bad})
  drops the pending trial unscored and draws a NEW one at the same level (same decision, new item, failing clips
  avoided), cap 3 per set, then {ended:true} and a partial record; flow.end(sc, {early:true}) is partial below half
  the planned trials; flow.snapshot(sc) is plain JSON, flow.resume(snap, {learner}) continues after a reload (the
  trial in flight is replaced, not charged). Partial and learn:false sets never set a personal best and stay out of
  plateau windows and the overnight check.

## Option design (shortcut-proof)
Foils come from each slot's own answer distribution (item-sampled: the same slot's answer in a random other
eligible item), neighbours only when they can be answers for that slot, symmetric similarity structure: no maskers
→ (T, T') (R, R') with T', R' sound-alikes of the SAME length and R drawn among words that have one (when T has
none: four unpaired words that have none either); one masker → (T, nT) (M, nM); two → T, M1, M2, R; three → all
spoken. Neighbour lists are symmetric (either word listing the other), and a pair partner is the neighbour
closest in length. Pairs or none: when a twin is missing (small pools) every option is unpaired. Homophones never
shown. Foils come from the answers reachable with the player's voice pool and level (the answer's own filter), and
in one-slot builds the answer word is drawn first, uniformly among those answers, with foils drawn uniformly too
(Seek, Crowd's word, Echo's lead detail), so no option is more familiar than the answer (round 2).
A slot is asked only if the build has ≥ 3 different answers for it. Foil types: 'masker' (another voice said it),
'neighbour' (sound-alike from vocab neighbours), 'context' (fits the sentence / said in Echo's message for another
question), 'number' (another number: numbers are never called sound-alikes; set by number slots and inferred when
answer and foils are all numbers), 'similar' (Voices: a voice of the same sex < 2 semitones away), 'random'. Cue and
preview clips never say an option.

## Decisions for the lead to log (DECISIONS.md is lead-owned)
- Product of per-dial logistic components (bottlenecks) instead of an additive logit: per-dial abilities are not
  identifiable in an additive model. Limitation: a secondary dial limits accuracy even when the primary dB dial is
  very easy (e.g. talkers at +12 dB TMR); a cost-per-level model on the primary dial is the candidate fix once pooled
  data exist.
- Focus-only updates: updating non-focus dials made confounded posteriors wander below their easiest level.
- Plateau operating point (retuned 20:00 UTC on simulated learners, replaying dumped logs of 200 learners × 60 days
  in Edge, Path and Focus, then confirmed with breakers in all four modes): windows of 10 sessions with the
  exercise, each holding ≥ 80 scored trials or six sets' worth (Seek: 36), widened up to 16 sessions;
  focus-weighted index over a fixed dial set, set-average posterior means, residual SD floor 0.35 dB-eq, slope prior
  N(0, 0.5²); flat = one-sided 80 % bound < +0.15 dB-eq/session in 4 windows in a row (earliest call at the 13th
  session); no personal best in 4 sessions; ≥ 3 sessions between breakers. Longer windows were the one change that
  cut false alarms without losing detection (6 → 10 sessions); persistence 3 → 4 halved the band-edge alarms; the
  old 80-trial minimum with a 12-session cap made Seek (4 scored trials a session) undetectable. Rejected: a
  stricter bound (90 %), a lower band, a slope-estimate cap, a second short rule (each traded detection for FA).
  The literal two-sided "within ±0.15" never fires on training data.
- Foil types 'number' and 'similar' (CONTRACTS lists four types; views treat unknown types generically).
- Venue sets in Path mode run at the edge with their pins (Path's staged steps are for normal sets).
- Babble beds: 6 talkers (4–8 at wide variety), one sentence each, never the target's or a talker's voice; the
  recorded crowd bed only as an ambience (it cannot be split into talkers).
- Replacements keep the trial's decision (same level), draw a new item, and avoid a failed trial's clips; 3 per
  set, then the set ends as partial. A reload is not charged against the cap. "End set" below half = partial.
- Option pairs are same-length sound-alikes (symmetric neighbour lists), so option length carries no information.
- Personal bests per dial (≥ 0.10 logit beyond the best), in real units, so a dial joining the index cannot fake one.
- Breadth judged on edge trials only (anchors and warm-ups would make it saturate at once).
- Distance ladder tops at 30 m; room size always fits the distance (CONTRACTS §12 R1).
- Held-out family for the New-voice probe: tone-vocoded speech (never generated by the engine).
- Trials planned below p 0.65 happen only when even the easiest levels are predicted below it (flagged `floor`).

## Verification
- Independent solver (tests/sim/solver.mjs; own index of ES.data, never the generators' helpers): one correct option
  per slot, answer once among unique options, ≥ 2 options, no homophone, maskers' asked words differ from the
  target's, foil labels true, no probe clip/voice/word, room seeds < 10000, dials in range and on step, audio matches
  the dials (masker levels, talker count, separation, rt60/dist/room fit, noise, family fx, mask fraction, details,
  decoys, radius, cast size); number slots typed 'masker'/'context'/'number' only; Voices foils 'similar' exactly
  when close in pitch; Crowd cue and Seek preview by the target voice and never saying an option; Seek live.found
  = locate radius, live.spatial, live.seed, no live.radius; preview words none of the called (or scene) words;
  babble beds ≥ 3 sentence clips from distinct voices, none the target's; bed ids only on ambience beds.
- Shortcut responders (tests/sim/shortcuts.mjs): first, last, most frequent past answer, only options seen as answers,
  most different, most typical (bigram similarity), longest, shortest, heard-word (vs 1/heard), answer position per
  option count; per generator and per dial level; flag beyond max(0.04, 3.5 SE).
- Simulated learners (tests/sim/learners.mjs, run.mjs): improver 60 %, early (stalls after ~2 weeks) 15 %,
  stalled 20 %, weak 5 %; true slopes ×0.75–1.3, lapse 1–6 %, day offsets, rapid-adaptation dips for new
  conditions, item effects only partly known, correlated slots; adherence 45–85 % of days, sometimes 2–3 sessions a
  day. Most trials use a synthetic spec; every 25th trial and all Voices trials use the real generators.

## Results after the follow-ups (2026-11-26 20:05 UTC, commit 61c3b41; same commands, modes run in two processes)
- Solver: fixture 7 × 10,000 seeds, 0 failures; real build (vocab of c562c20) 7 × 10,000, 0 failures, with the new
  checks (number/similar types, cue and preview words, Seek live fields).
- Shortcuts, fixture: 1 flagged bin of 163 (Strange fast=0, 'shortest' +0.08 at n 418; 0.251 at 30,000 seeds, so
  sampling noise). Real build: the most-frequent-answer bias is gone in Crowd/Far/Strange/Echo/Seek (0.25–0.26)
  after stimuli's vocab fix; left: option length in the call-sign fallbacks of Far (longest 0.279, shortest 0.227;
  4/25 bins) and Repair (0.288 / 0.218; 6/17 bins), Voices most-frequent 0.298 (1/18), Seek 1/20.
- Plateau, new operating point, with breakers, 200 learners × 60 days:

  | mode    | flat stretches detected | false alarms (improving ≥ 0.15) | latency median / p90 |
  |---------|-------------------------|---------------------------------|----------------------|
  | Edge    | 73.6 % (483/656)        | 5.6 % (22/392)                  | 9 / 17 sessions      |
  | Path    | 68.7 % (531/773)        | 6.2 % (23/370)                  | 9 / 19               |
  | Variety | 86.0 % (607/706)        | 6.3 % (22/347)                  | 9 / 18               |
  | Focus   | 46.9 % (211/450)        | 3.3 % (14/424)                  | 8 / 17               |
  | pooled  | 70.9 %                  | 5.3 %                           |                      |

  Before (window 6, 3 in a row, 80 trials ≤ 12 sessions): Edge 61.1 % / 13.3 %, Path 57.8 / 15.4, Variety 63.2 /
  14.7, Focus 49.3 / 11.6. Seek was never detected before (0 of 144 stalled Edge pairs: 4 scored trials a session
  never reached 80 within 12 sessions). Focus stays lower in both: its other exercises get few sessions (most missed
  pairs have < 16 sessions with the exercise; none can be called before the 13th).
- Accuracy, edge-trial accuracy, anchors, warm-ups, Variety and Focus shares in every mode: within ±0.001 of the run
  below; calibration median within 0.01 logit; Variety breadth 0.97 (was 0.95: more variety breakers fire);
  controller.next median 0.006–0.027 ms, p99 ≤ 0.1 ms.

## Results (full run 2026-11-26 18:51 UTC: `node tests/sim/run.mjs --seeds 10000 --learners 200 --days 60 --real`)
- Solver, fixture: 7 generators × 10,000 seeds, 0 failures. Real starter build: 0 failures × 10,000 for the six
  generators ready then (Far became ready after the clips-only fix; covered by engine-realdata.test.mjs since).
- Shortcut responders, fixture: 0 flagged bins in 163 (worst |acc − chance| 0.014–0.07 within the 3.5 SE tolerance;
  heard-word responder at 1/heard). Real starter build (3,000 seeds, after the fixes): most-frequent-answer responder
  0.27–0.285 in Crowd/Far/Strange/Echo/Seek, longest-option 0.297 in Repair's call-sign fallback — uneven answer
  frequencies in the starter phrases (balance requested from stimuli).
- Edge (200 learners × 60 days, ~3,960 trials each): accuracy from day 7 mean 0.779 (5th–95th pct 0.740–0.818);
  edge trials 0.749 (planned 0.727: improving learners stay ahead of the estimate); anchors 18.4 %; warm-ups 10.7 %;
  posterior vs true threshold median 0.31 logit (95th pct 1.05; 56 of 5,240 dials > 1.5); breadth mean 0.93.
- Plateau (old operating point, superseded above): 61 % of truly flat stretches detected in Edge, false alarms
  11–16 % across modes. Breakers used in order (variety 44 %, focus 24 %, anchors 17 %, strategy 9 %, switch 5 %,
  sleep < 1 %; similar shares now).
- Path: mean step reached crowd 24/28, far 19/28, strange 33/41, repair 16/18, echo 9/15, seek 7/15, voices 17/19;
  ≥ 3 steps advanced by 94–100 % of learners; accuracy 0.726.
- Variety: a new target voice on 94.5 % of consecutive real-generator trials, a new family on 79 %; accuracy 0.776.
- Focus (weakest probe = rooms): Far 60 % of sets, distance the focus on 65.5 % of Far edge trials; accuracy 0.773.
- controller.next over 3.2 M calls: median 0.03 ms, p99 0.1 ms, p99.9 0.7–2.6 ms; maxima 16–229 ms are garbage-
  collection pauses of the simulation process (unit test: p99 < 5 ms in a clean process).
- Trials planned below p 0.65: 0.1–0.3 % of trials, all flagged `floor` (the easiest levels are predicted below the
  floor for weak simulated dimensions; asserted in engine-controller.test.mjs).

## Fix round 1 (docs/dev/reviews/FIX-ROUND-1.md; snapshot e079caf; 2026-11-26 20:40 UTC)
Each finding in engine files or assigned to the engine, with its test (tests/unit/engine-*.test.mjs unless noted):
- M2 fixed: a 'find' trial only for a met voice with a call-sign phrase (or a word clip of the noun pool); else
  'who' with two met voices, else 'meet' (meta.relaxed 'find → who' / 'find → meet'); 61c3b41 had still allowed an
  unmet friend. Test: realdata "M2" (the review's case, 40 seeds, plus a Variety set with phrase-less met voices).
- M3 fixed: X.bedSpec — a babble bed is {kind:'babble', clips:[one train sentence per talker], db} from voices other
  than the target's (and the other talkers'); bed ids only on ambience beds; < 3 talkers in the build → the recorded
  crowd bed as an ambience, else speech-shaped noise. Talkers: 6, 4–8 once variety is wide (no dial sets the bed's
  talker count; Crowd's talkers dial counts the competing voices, which are parts). Solver check + realdata "M3".
- M4 fixed: overnight() returns null once a session has started today. Test: planner (M4…).
- M6, M11 (flow support) fixed: flow.skip / end({early}) / snapshot / resume as in Files; stale answers to a
  skipped trial change nothing. Tests: flow (M6), flow (M11). Wiring is the shell's.
- M8 fixed: flow learn:false (spec.setting.learn = false on every trial) and learner.update ignores such trials on
  any path (the shell's record() too). Test: flow (M8) — learner byte-identical after a set and its replay.
- M9 (engine part) fixed: learner.load keeps only well-formed entries per map (recent/edge arrays of 0–1 numbers
  capped 30/20, cond {n, acc, at}, path {i, hist, run, n, best}, plat fields, numeric best/breadth/cast, dials with
  finite m and s > 0); path clamps a step index out of range. Test: learner (M9) with the review's four bad values.
- H1 (engine part): plateau.js documents that the caller applies the breaker right after check().
- C03, C33 fixed (strategy texts); C05 fixed (anchors text promises no replay with words); C10 fixed (reason: "no
  new best in 4 sessions, and its level moved less than 0.15 dB a session over the last N" / "has slipped a little"
  / no unit for Strange and Repair); C24 fixed (variety, sleep, switch texts; planner sleep note); C04 fixed
  (plateau ordinal(today) since the current session is in the log; planner "You have trained three times today"
  at the fourth session); C19 fixed in the planner ("Yesterday's" only for the previous calendar day, else "Your
  last day's hardest"; "a voice that was not in that set"). Tests: plateau texts (…), planner (M4, C04, C19, L9).
- L9 fixed: Focus-mode plan sets carry focusEx:true (flow ignores a non-string focus).
- fixlist [engine] items fixed in 61c3b41 (number foil types; chooseFamily honours the set's family).
- Option-length bias (lead's request) fixed in the option builder (see Option design); Repair foils now follow the
  answers of the item's own voice pool. Real build, 10,000 seeds: Far longest/shortest 0.255/0.247 (were
  0.279/0.227, 4/25 bins flagged → 0/25), Repair 0.255/0.249 (were 0.288/0.218, 6/17 → 0), Repair most-frequent
  0.265 (was 0.266–0.278). Fixture: 0 flagged bins in 163; solver 0 failures × 7 on both.
- Sanity simulation after the round (100 learners × 60 days per mode): accuracy, edge accuracy, anchors and
  warm-ups as before; plateau false alarms 5.5–7.2 % and detection 51–83 % across modes (sampling noise ±2 %).

## Round 2 (docs/dev/reviews/RV-stimuli.md, FRESH-A/B, RV-play-a11y; lead's decisions 2026-11-26/27)
- Echo frequency (lead): a question is asked only with ≥ 3 answers among the messages in play, its foils are those
  answers (uniform; "Where is the train going?" → destinations); trials are drawn through a lead detail (question,
  answer uniformly, message); the other details use weights calibrated by simulated draws (cached); one detail fewer
  than the message holds is asked (2–3 questions). A question with 3 answers shows 3 options: a same-form extra is
  never an answer, which re-opened the "seen" cue. Echo uses every voice (one voice per message).
- ST-03 fixed: foils from the reachable answers (X.reach/slotDist) in Crowd, Far, Strange, Repair, Seek, Voices,
  Echo; decoys (Seek), maskers (Crowd) and the crowd (Voices find) from the player's pool first; Seek and Crowd draw
  the answer word first; tests/sim/checks.mjs has single players (fixed pool, variety 0.3 or 1).
- ST-02 fixed: Repair no longer shows the authored sound-alikes as a set; they are options only when reachable
  answers, labelled 'neighbour'; pairs-or-none in every option structure. Phonetic-hub responder (CMUdict via
  $EARSHOT_CMUDICT or ../corpora next to the repository; letters without it) in tests/sim/shortcuts.mjs.
- ST-11 fixed: a full gap starts 60 ms before the timed onset (never into the word before); a clip without word
  times is never a target (realdata test). ST-05 side note: isNum accepts "twenty-four" (solver and engine).
- Strange: the accent family's fallback stays among accented voices (the one solver failure in 10,000).
- FRESH-A #3 fixed: no Echo message repeats within a set while others are left (neighbouring levels join), and the
  tutorial's messages are avoided; test: ≥ 8 different messages in 10 trials, also at five details.
- FRESH-B C1 fixed: in Edge, Path and Variety up to three not-yet-played exercises open a session (priority order)
  and no other new one joins: every exercise by the third session (sim 100 %, ≤ 3 new a session; Focus excluded).
- Session counting: only sessions with an answered trial (`answered > 0` when logged, else a set with n ≥ 1) count
  for the sleep note, the overnight check, fresh ears, played exercises and the sleep breaker.
- Copy: overnight text from E.dialPhrase ("the voice you follow 2 dB quieter than the others", "speech muffled to
  1.2 kHz", "little context"); Crowd "The voice you follow vs the others", "The voice you followed said …";
  whisper levels "in quiet" / "in noise, +6 dB"; accent levels "an easier / a harder accented voice", "the hardest
  accented voices" (ST-08: tiers rank intelligibility).
- Verification (real data, `node tests/sim/cues.mjs --solo 6000`; 10,000 mixed seeds; solver 0 failures in every
  run). Largest excess over chance in any level bin, before (2bd6a8d) → after:

| Exercise · run | frequent | seen | typical | hub | longest | shortest | heard |
|---|---|---|---|---|---|---|---|
| crowd · mixed | +0.06 → +0.01 | +0.01 → +0.01 | +0.03 → +0.02 | +0.01 → +0.02 | +0.02 → +0.02 | +0.02 → +0.02 | +0.02 → +0.02 |
| crowd · solo 0.3 | +0.13 → +0.04 | +0.07 → +0.03 | +0.02 → +0.03 | +0.02 → +0.01 | +0.05 → +0.01 | +0.03 → +0.03 | +0.02 → +0.01 |
| crowd · solo 1 | +0.07 → +0.03 | +0.04 → +0.02 | +0.03 → +0.03 | +0.01 → +0.03 | +0.04 → +0.03 | +0.02 → +0.01 | +0.04 → +0.03 |
| far · mixed | +0.08 → +0.03 | +0.02 → +0.03 | +0.02 → +0.01 | +0.00 → +0.01 | +0.02 → +0.01 | +0.03 → +0.00 | +0.00 → +0.00 |
| far · solo 0.3 | +0.29 → +0.04 | +0.27 → +0.02 | +0.01 → +0.03 | −0.01 → +0.00 | +0.04 → +0.03 | +0.04 → +0.02 | +0.00 → +0.00 |
| far · solo 1 | +0.05 → +0.07 | +0.03 → +0.01 | +0.01 → +0.02 | +0.04 → +0.01 | +0.05 → +0.02 | +0.03 → +0.02 | +0.00 → +0.00 |
| strange · mixed | +0.16 → +0.04 | +0.04 → +0.03 | +0.04 → +0.04 | +0.06 → +0.05 | +0.07 → +0.06 | +0.04 → +0.04 | +0.00 → +0.00 |
| strange · solo 0.3 | +0.33 → +0.10 | +0.11 → +0.03 | +0.07 → +0.07 | +0.08 → +0.08 | +0.10 → +0.05 | +0.04 → +0.06 | +0.00 → +0.00 |
| strange · solo 1 | +0.13 → +0.06 | +0.06 → +0.06 | +0.07 → +0.06 | +0.08 → +0.04 | +0.06 → +0.08 | +0.09 → +0.08 | +0.00 → +0.00 |
| repair · mixed | +0.13 → +0.03 | +0.01 → +0.01 | +0.29 → +0.02 | +0.54 → +0.01 | +0.09 → +0.00 | −0.07 → +0.01 | +0.00 → +0.00 |
| repair · solo 0.3 | +0.30 → +0.03 | +0.26 → +0.02 | +0.34 → +0.03 | +0.57 → +0.01 | +0.04 → +0.00 | −0.02 → +0.03 | +0.00 → +0.00 |
| repair · solo 1 | +0.06 → +0.04 | +0.01 → +0.01 | +0.33 → +0.00 | +0.56 → +0.01 | +0.08 → +0.01 | −0.03 → +0.04 | +0.00 → +0.00 |
| echo · mixed | +0.20 → +0.05 | +0.09 → +0.01 | +0.01 → −0.00 | +0.00 → +0.01 | −0.00 → +0.00 | +0.00 → +0.01 | +0.00 → +0.00 |
| echo · solo 0.3 | +0.42 → +0.04 | +0.21 → +0.01 | −0.00 → +0.00 | +0.03 → +0.02 | +0.01 → +0.01 | −0.00 → +0.01 | +0.00 → +0.00 |
| echo · solo 1 | +0.21 → +0.03 | +0.10 → +0.01 | +0.00 → +0.01 | +0.02 → +0.01 | −0.00 → +0.01 | −0.00 → +0.01 | +0.00 → +0.00 |
| seek · mixed | +0.09 → +0.01 | +0.01 → +0.01 | +0.02 → +0.02 | +0.01 → +0.02 | +0.04 → +0.01 | +0.00 → +0.02 | +0.03 → +0.02 |
| seek · solo 0.3 | +0.23 → +0.05 | +0.07 → +0.01 | +0.01 → +0.01 | +0.01 → +0.02 | +0.07 → +0.01 | +0.02 → +0.03 | +0.06 → +0.01 |
| seek · solo 1 | +0.04 → +0.02 | +0.03 → +0.02 | +0.03 → +0.04 | +0.03 → +0.02 | +0.05 → +0.01 | +0.02 → +0.03 | +0.05 → +0.00 |
| voices · mixed | +0.11 → +0.02 | +0.02 → +0.02 | +0.01 → +0.01 | +0.01 → +0.02 | +0.02 → +0.01 | +0.01 → +0.01 | +0.01 → +0.03 |
| voices · solo 0.3 | +0.20 → +0.03 | +0.13 → +0.02 | +0.02 → +0.00 | +0.04 → +0.04 | +0.04 → +0.03 | +0.01 → +0.01 | +0.05 → +0.00 |
| voices · solo 1 | +0.21 → +0.03 | +0.13 → +0.04 | +0.01 → +0.00 | +0.04 → +0.04 | +0.06 → +0.05 | +0.01 → +0.01 | +0.03 → +0.05 |

  No bin exceeds chance + 0.05 beyond 2.5 standard errors after the change. The nominal maxima above 0.05 (Strange,
  Far solo 1) sit in bins of 250–900 trials; with 16,000 single-player trials they are Strange 0.058 (z 0.5) at
  variety 0.3, 0.050 at variety 1, Far 0.030, Crowd 0.020. Position: no flag. Sanity simulation (100 learners × 60
  days): accuracy and anchors unchanged; plateau false alarms 3.8–7.5 %, detection 54–81 %.

## Final check (docs/dev/reviews/FINAL-CHECK.md FC-01, FC-02, FC-03; 2026-11-27 02:37 UTC)
- FC-02: Focus without a Lab target (no Lab result, or a weakest check-in that PROBE_MAP does not map) trains
  exactly like Edge. `E.controller.hasTarget(lab)`; the controller (nextRaw, so dial choice and Strange's family) and
  the planner switch the effective mode to Edge before any random draw, so weights, first-week intros, overnight /
  fresh-ears notes and dials match Edge draw for draw. The plan reports `mode: 'focus'`, `effective: 'edge'`; a
  trial's `meta.decision.mode` is the effective mode. Unit test: same seed → identical plans (empty and played log;
  lab null, {} and {weakest: null}) and identical Crowd and Strange sets (40 trials: focus dial, dials, anchors,
  warm-ups, p, answers, learner state); with {weakest: 'rooms'} Focus still pushes Far's distance dial (> Edge + 0.2).
- FC-01/FC-03: the rest stays as coded (draw weight × 0.2 for the next three planned sessions). New breaker text:
  "<Exercise> comes up much less often in your next three sessions, so the plan trains other situations; you can
  still pick it from Exercises." The current Focus target never gets the rest: the next breaker in the order is
  used. plateau.check takes `mode` and `lab` from opts, else (in the app) from the profile settings and ES.lab
  (context(), then forPlanner(), as the shell's labInfo). Edge case left as is: an exercise rested earlier keeps
  the Focus share (60 %) if it becomes the Focus target during its rest (mode switch or a new Lab result).
  Unit test: a flat Crowd log under Focus with Crowd as the target ('digits') gets ≥ 6 breakers and never the rest;
  under Edge, and with another target, it does. The sim passes mode and Lab to plateau.check (`restsOnFocusTarget`).
- Runs: `node tests/unit/run.mjs` 224/224. `EARSHOT_CMUDICT=… node tests/sim/run.mjs --modes edge,focus`: solver
  7 × 10,000, 0 failures; fixture shortcut bins: 1 flagged (Repair context=0, 'hub' 0.19, below chance; generators
  unchanged since e519238). Learners 200 × 60 days: Edge acc 0.78, edge 0.75, plateau FA 6.1 %, detection 74.7 %,
  first weeks 100 %, ≤ 3 new a session (unchanged); Focus (target Far) acc 0.773, Far 60 % of sets, plateau FA
  3.8 %, detection 48.9 % (was 50.9 %), rests 53 → 3, none on the target.

## Log
- 2026-11-26 17:05 UTC — Started; requests to stimuli/audio/shell.
- 2026-11-26 17:40 UTC — Core engine, generators, solver, shortcut responders landed; foils made answer-matched.
- 2026-11-26 18:10 UTC — Simulated learners; focus-only updates; plateau and drift tuned; shell-style callers.
- 2026-11-26 18:40 UTC — Adapter for the built stimulus schema (call-sign phrases, 8 voices); ready() per exercise;
  pins for venue sets; unit tests.
- 2026-11-26 19:00 UTC — No throws on small real pools (stated relaxation ladders, call-sign fallbacks for Strange,
  Repair, Echo; clips-only content); real-data unit test on the build, one voice per sex and a single voice; full run.
- 2026-11-26 20:05 UTC — Lead follow-ups (61c3b41): Seek live fields + preview, noteMet, number/similar foil types,
  Crowd cue words never options, venue families held (game 19:16), Voices find without call-sign voices (the new
  build's first voices have sentences only), plateau retuned (tuner: replay of dumped logs; numbers above).
- 2026-11-26 20:40 UTC — Fix round 1: M2, M3, M4, M6/M11 flow support, M8, M9 (engine part), H1 doc, C03–C05, C10,
  C19, C24, C33, L9, option-length bias; tests per finding.
- 2026-11-26 23:06 UTC — Final set (eab5150): Echo never asks for or offers a Lab matrix word (token match; lead's
  decision), a185d3b; test over 2,000 real seeds.
- 2026-11-27 00:15 UTC — Round 2: answer-only cues (ST-02, ST-03, Echo frequency), ST-11, ST-05 note, Echo
  variety, first-weeks planner, answered sessions, copy (P10, P11, ST-08); before/after table above.
- 2026-11-27 02:37 UTC — Final check: FC-02 Focus without a target = Edge; FC-01/FC-03 rest text and no rest for the Focus
  target; tests and sims above.

## Open issues
- Starter pack: Strange, Repair and Echo run on the call-sign fallback until their own clips land; residual
  answer-frequency biases on the real build (see Results). Re-run `node tests/sim/run.mjs --real` on every new pack.
- Voices length dial has no effect on phrase-only builds (no word or sentence clips).
- Strange text-first aid trials (exA's "Same or different?") not implemented; exposure interludes are text-first.
- Plateau: Focus mode detects 49 % of flat stretches (structural: few sessions for its other exercises); the
  earliest call is at the 13th session with an exercise. All false alarms are at the band edge (0.15–0.3).
- Answer-only cues: re-run `node tests/sim/cues.mjs` on every new pack (single players need ≥ 16,000 trials to
  resolve 0.05 in Strange's many small bins).
- Shell wiring of flow.skip / end({early}) / snapshot / resume (M6, M7, M11) and of learn:false (game, M8).
- Echo's five-detail level has 5 messages: a set there borrows four-detail messages (meta.relaxed) to stay varied.

## 1.0.1 M0 (builder m0-app, 2026-12-03 UTC; contract M0.1–M0.3, M0.5 generator side)
- M0.1 delivery limits (js/engine/dials.js `ES.engine.limits` {hardAt, hardAny, deliver}, `ES.engine.deliver`): Crowd
  with exactly one other voice (talkers level 0) never goes below 0 dB (Brungart 2001, R10 §1); Voices' clip length
  stops at the level the build can play (items/voices.js lengthTop(): 0 without single-word clips, 2 with them).
  controller.js: pAt computes p at the delivered setting, levelFor stops a dial at its limit (saturated), next()
  returns delivered dials; path.js returns delivered dials, the restaurant ladder is +6, +4, +2, 0 dB (step count
  unchanged, so stored Path indices stay valid). items/crowd.js floors the ratio when one other voice is delivered
  (relaxations included), masker and bed levels follow, dials.tmr reports 0 and meta.limited = {tmr: planned}.
  flow.js: when a generator delivers other dials than planned, meta.decision.p is the model's p for what was played
  (learner.predict at spec.setting.dials) and decision.planned keeps the controller's. learner.predict stays the model
  at the setting given (callers pass delivered settings). The learner already updates from spec.setting.dials.
- M0.2 (items/data.js twinRatio, f0Of; items/crowd.js): the near-twin's direction (resample 1.06 = −1.0 st, 0.94 =
  +1.1 st) is drawn per trial from rng.fork('twin') (no other draw moves); a second twin goes the other way; the
  one-voice fallback twin too. meta.f0gap = the closest other voice's pitch gap in semitones (+ = higher; median F0
  from data/voices.js, divided by the resample ratio; chosen on the unrounded value), and meta.maskers[i].f0gap.
- M0.3: plateau.js varietyGain(): the variety breaker is used only when a rise of 0.3 (to at most 1) adds something
  the exercise varies, as each generator's variety(b0, b1) lists it from its own thresholds (crowd, far, strange,
  repair, echo, seek, voices); never at variety 1, in Variety mode or in Path mode; the text names both numbers
  ("The next Crowd sets widen their variety from 20 % to 50 %: more voices, …") and apply() sets the same value.
  items/repair.js: header fixed (every 1.0 lost word is the last), hasLaterWords() for texts about later clues.
  items/voices.js: maxMet() (a player meets at most the cast dial's largest size, 6), the delivered clip length in
  'who' trials (meta.limited), "<name> said “…”" as the words.
- M0.5: every scored keyword TrialSpec's first replay is `{label:'Again, with the words', audio: spec.audio (same
  object), showText:true}` (items/common.js withWords); 1.0's same-sound replays became it; exposures look replays
  up by label. Voices who and find get it too (meet has nothing to miss).
- Tests: tests/unit/engine-m0.test.mjs (8: floor in the generator, controller/levelFor/Path, flow p and learner
  input, the quieter-voice responder with a negative control, twin directions and f0gap, variety breaker, claims
  against the build, with-words replays in generators and views; fixture and real data). tests/sim/shortcuts.mjs:
  quieterVoice() responder (expected accuracy: right when the target is the quieter of two voices, else 1/options),
  reported per bin by run.mjs and cues.mjs. tests/sim/solver.mjs: one voice never above the target, meta.limited,
  twin ratios and opposite pairs, meta.f0gap recomputed, the with-words replay first in every scored keyword trial.
- Runs: unit 241/241 (`node tests/unit/run.mjs`). `node tests/sim/run.mjs --real` (10,000 seeds, 200 learners × 60
  days × 4 modes): solver 7 × 10,000, 0 failures on the fixture and on real data; quieter-voice responder 6,832
  one-voice Crowd trials each, target never the quieter voice, excess over chance 0.000 in all 16 bins; shortcut
  flags unchanged from 1.0 (real: Echo 4/17 'frequent', Strange 1/43, Seek 1/20; fixture: Repair 1/19; the real
  Crowd space=0 'typical' bin seen at 3,000–4,000 seeds is the same on an untouched HEAD copy). Edge: accuracy 0.781,
  edge trials 0.751 (planned 0.728), anchors 18.5 %, warm-ups 10.9 %, calibration median 0.318 logit, plateau
  detection 73.0 %, false alarms 7.3 % (1.0: 74.7 / 6.1; sanity runs varied 5.5–7.5 %), variety breakers 258 of 2,182
  firings (1.0: about a third, two thirds of them no-ops). Path: Crowd mean step 24.2/28 (as 1.0), calibration 0.452.
  Variety: accuracy 0.778, new voice on 94.4 % of trials, new family 79.8 %, detection 83.4 %, false alarms 7.7 %, no
  variety breakers. Focus (target Far): accuracy 0.774, Far 60 % of sets, distance 65.4 % of Far edge trials,
  detection 46.1 %, false alarms 3.6 %, no rest on the target. controller.next median 0.03 ms in every mode.
  `node tests/sim/cues.mjs --gens crowd --seeds 10000 --solo 6000` (real data): quieter-voice responder 0.000 excess
  in all 16 bins for mixed players and single players at variety 0.3 and 1; option-only responders ≤ +0.053, none
  beyond 2.5 standard errors; solver 0 failures.
- Open: the tmr estimate (edge, PBs, charts) is still the model threshold at comfort and can sit below 0 dB for a
  player whose comfort is one other voice; 1.1 A1 (level-rank roving) redefines the dial. The near-twin stays below
  the F0 and tract thresholds (≈ the same talker, R10 §2), as planned until B10.

## Items 1.1 M2 (builder m2-items, 2026-12-03 UTC; CONTRACTS-v1.1 §6, PLAN-v1.1 A1, B5, B10, D9)
Owner paths: js/engine/dials.js, js/engine/items/**, tests/unit/engine-items*; the solver's Crowd/Far/Echo/Strange/
Repair blocks for these rules (handed over by m1-engine for this task, handed back in requests 2026-12-03 16:14).
- A1 level roving (items/crowd.js): with one other voice the tmr dial is the size of the level difference (12 → 0 dB,
  the 1.0.1 limit keeps it ≥ 0 and meta.limited the planned value) and which voice is louder is drawn 50/50 per trial
  from rng.fork('level') (meta.levelSign ±1, 0 at 0 dB); two or three others sit each U(−4, +4) dB around −tmr;
  meta.levelRank = 1 + other voices louder than the target (ties count as not louder), meta.maskers[i].db,
  meta.maskerWords. Bed: 10 dB under the quieter of two voices (the same scene whichever is the target; 1.0's rule
  when the target is louder), else −tmr − 10 as in 1.0. Tutorials (ctx.tutorial) keep the target louder: their
  captions say the other voice is quieter. Residual by design of the plan's ±4 dB: with two or three others and
  tmr < −4 the target is always the quietest voice (m1-engine's level responder covers it).
- A1 fresh noise (items/data.js noiseMix; far.js, echo.js): babble (4–8 talkers) + one synthetic noise drawn among ssn,
  mod (env babble or random, depth 1) and rev + the recording of the room's kind (Echo: café, from variety 0.4 café or
  party) at a 10–30 % share from an engine-drawn offset; one tilt U(−3, 3) dB/oct for every bed; the rest split
  35–65 % babble / synthetic. Powers add up to the dial exactly (engine-drawn shares, not the renderer's jitterDb, so
  the delivered SNR is the plan). Far: babble and synthetic noise in the room, the recording dry. meta.masker {mix,
  tilt, synth, bed}, meta.bed {id, offset}; every ambience bed (Crowd, Voices too) gets an engine-drawn offset.
  Lead-ins vary: every rendered trial starts 0–0.3 s later (meta.leadIn; tutorials 0).
- A1 floor + D9 (items/common.js liveFor/applyLive/liveCopy/liveSetting/leadIn; dials.js ES.engine.live, liveDials,
  installLive): part.live.floor {1.5, 0.1} on every target, masker and cue of every rendered training trial (not
  Seek's live scene); none when setting.yardstick or ctx.yardstick is true or setting.live is false (meta.yardstick).
  Live dials (ordinal, level 0 = floor only): crowd swell + pace, far swell (direct sound only; the close-up replay
  keeps the movement without the room flag), echo swell + pace ≤ ±35 % (and ≤ 6 dB / ±20 % while echo.rate > 1:
  dials.js LIMITS). Every voice of a mix gets the same range and m; shapes come from setting.live.swell.shape for all,
  else each voice draws drift/trail/dip/lean on its own (a dip or lean on one of that voice's keywords); cues get the
  floor only. meta.stress = pace ≥ 0.5. learner.js (m1-engine) calls installLive() at load and keeps live dials out of
  its active set until a context's kind has entered. Slope priors: pace 0.2 logit/step (R13 §7.3), swell 0.25/step
  (our estimate).
- D9/B5 Repair fill (dials.js, repair.js): 4 'fading out' (12-dB trail on a last word, else a dip on it), 5 '…, 2 words
  lost' (a second silence mask on a content word ≥ 1 word away, after the key mask; meta.lost2; feedback brackets
  both; never an option), 6 '…, babble' (+6 dB). B5 Strange: two combined top steps per family (fast + thin phone
  line; whisper / accent in noise in a 0.8-s room; phone line talking fast; muffled / vocoded in babble); D9 family
  'uneven' (pace m 0.2–0.75 with babble, stress from level 6; not in the 1.0 family order: m1-engine's stage machine
  brings it in as the pace kind). B5 Echo delay 15 and 20 s. All appended, so stored level indices keep their meaning;
  the step order of the new levels is our judgement (no data), to be checked against pooled exports (B6).
- B10 (data.js maskers): similarity level 1 = same sex 2–6 st apart (pool, then wider list, then the nearest to the
  band); the phrase-mode stand-in voice prefers the band too. Real data: every call-sign voice has ≥ 8 such voices.
- Also: ctx.voices (target from it in every generator incl. Voices who/find and Seek; else 'voices' in meta.relaxed),
  setting.rotate === false, meta.scoredAt per slot, ES.engine.items.annotate(spec, report) → meta.offsets (mean dB
  offset of each slot's scored words from report.parts[i].words), meta.bed, meta.live.parts[j].drawn; returns
  {levelRank, offsets, live}. dialPhrase(ex, id, v, dials): Crowd's one-voice tmr reads "6 dB apart, either one louder".
- Tests (all pass): tests/unit/engine-items-m2.test.mjs 14 (roving sign balance per bin and the tutorial rule, ±4 dB
  spread and ranks, B10, the mixes incl. equal use of each recording of a kind, floor/yardstick, live dials, Strange,
  Repair, Echo waits and phrases, annotate, ctx.voices, rotate, installLive, lead-ins), engine-items-render 2 (specs
  from every rendered generator through js/audio with synthetic clips on the manifest's word times: no field warnings,
  Far/Echo noise and Crowd levels delivered within 0.5 dB, every voice reports its words, annotate offsets),
  engine-items 6 (solver on 300 seeds per generator, fixture and data as built). Planner/plateau/path tests moved to
  m1-engine (tests/unit/engine-core-plan.test.mjs).
- Checks (read-only runs of tests/sim/checks.mjs, live dials installed, 10,000 seeds per generator, fixture and data
  as built): solver 0 failures for all seven generators with the 1.1 rules; option-only responders flag nothing new:
  fixture Repair context=0 'hub' and real Echo 'frequent' (0.291 overall; 0.290 and the same bins at 3eeacb6, a
  content imbalance from 1.0) are unchanged. The quieter-voice responder still scores the 1.0 way and flags every
  one-voice bin until m1-engine's 1.1 responder lands (expected 0.50 against the B9 floor 0.5).
- Open: shell to call items.annotate() after each trial render; exA/guide/game texts (Crowd's one-voice level
  difference, Repair levels 5–6 say "one word is lost", new Strange steps); engine-m0.test.mjs's two M0.1 floor tests
  (lead names who rewrites them); Voices 'find' keeps the friend louder than the crowd at snr > 0 (a level cue; not in
  this task); a recorded bed's 0.5-s stretches still recur more than 4 times a fortnight until D4's longer beds.
- 16:48 UTC, lead ruling R4 (CONTRACTS-v1.1 §7) in 249ec98: Crowd's ratio stops at 0 dB for any number of other voices
  (dials.js LIMITS crowd.tmr at() = any() = 0; crowd.js floors the plan, meta.limited.tmr keeps it), the others stay
  ±4 dB around −tmr, one other voice unchanged; dialPhrase: "the voices about level" at 0 dB, "the voice you follow
  about N dB louder than the others" above it. Generator-side responders (real data, 1,050 multi-voice trials,
  expected accuracy vs the B9 floor): quietest-voice 0.27 / 0.09 at 0 dB (2 / 3 others; floor 0.33 / 0.25), ≤ 0.07
  above it; loudest-voice 0.25 / 0.12 at 0 dB but 0.58 / 0.33 at +1.5 dB and 0.82 / 0.58 at +3 dB outside the trials
  where the target leads by ≥ 4 dB (the target is the loudest with probability ((4 + tmr)/8)^k): R4's check as worded
  fails for that responder above 0 dB (asked the lead, requests 16:35). Solver after R4: 0 failures on 10,000 seeds for
  Crowd, Strange and Repair, fixture and data as built. Option-only flags that showed up after m1-engine's responder
  rewrite (783f77b: fixture Repair 'hub' below chance in 5 bins) vanish with the previous shortcuts.mjs on the same
  generators; fixture Strange vocoded=8 'shortest' and fast=5 'longest' at 10,000 seeds were noise (within tolerance
  at 30,000 seeds).

## 1.1 M1 (builder m1-engine, 2026-12-03 UTC; CONTRACTS-v1.1 §6, PLAN-v1.1 B1–B4, B6, B7, B9)
Files: js/engine/{dose,stage,migrate}.js (new), learner, controller, flow, planner, plateau, path; tests/sim/{learners,
run,shortcuts,cues,load}.mjs; tests/unit/engine-core-{plan,v11}.test.mjs, engine-core-save10.json (a real 1.0.0 save,
generated with the engine of c5fbb63). `ES.engine.SCHEDULE = '1.0'` runs the 1.0 schedule (sims, comparisons); without
dose.js/stage.js loaded the engine also runs 1.0's.
- B1 dose.js: amounts per exercise and day — the day's main exercise ("edge" role) ≥ 60 scored items, the others ≥ 40,
  accent work (Strange voices) 80 items of which ≥ 40 scored, listen-only items in blocks of 8 after every 8 scored
  trials (flow.listen / flow.heard: new items of the same voices and conditions, words shown, never scored, counted
  only on a day with scored practice). Echo counts 2 items a trial, Seek 3 (working rule). planner.today(exId) →
  {scored, heard, amount, reached, left, role}. Planner 1.1: ≤ 3 exercises a sitting, each given what is left of its
  amount while the sitting's time allows (trials × seconds per trial + 4.5 s per heard item), unfinished exercises of
  the day first (two sittings), new players' first exercises first (FRESH-B C1 kept), then a weighted draw by the
  owner's priorities × days since last trained; sets alternate A B A B; an overnight check of yesterday's hardest
  condition opens the day as a full set when its exercise is trained today, else as a 6-trial check (measurement, not
  one of the three; never re-checked from a check). The 1.0 25-s exposure interludes are retired (R12).
- B2 stage.js: records per context and family (`focus`, live kinds, Strange's `talker`) go blocked → runs → random;
  gates: ≥ 2 training days (days with ≥ 40 trials) in the stage, checked only at the day's first set; runs → random
  also needs ≥ 8 switch samples, a shrunk switch cost ≤ 0.05 (prior 0.03, weight 40) and the exercise's level flat or
  improving over its last training days; random → runs when the cost exceeds 0.10 (≥ 20 samples); the runs stage
  collects no switch samples on its first day. A known condition (≥ 40 trials on ≥ 2 days, 1.0 history included)
  starts in runs; a new one by the B7 arm; Crowd's headphone context and Strange's talker block start blocked.
  Controller: the focus dial (and its step where steps are conditions) is chosen at a run's start and held (blocked:
  the set; runs: 5–8 trials; distinct conditions and random: one trial); anchors keep the run's confusable steps and
  ease the rest; warm-ups ease everything (as 1.0) and stand before the run; a switch outside the blocked stage is
  planned easier by the measured cost (decision.sw; the learner discounts it); a set that widens (stage, breadth, a
  live kind) caps every edge level at its first value (difficulty or variety, never both); breadth moves one step per
  training day by readiness (the 1.0 per-trial rule runs only on the 1.0 schedule). Crowd with headphones: focus on
  the spatial dial and `setting.rotate = false` while crowd@hp is blocked. Strange: one target voice per family per
  set while the talker block holds (ctx.voices; the last 3 block voices rotated out), mixed after ≥ 2 training days.
  A day that taught a new confusable condition plays no random-stage set of that exercise afterwards. Live kinds
  (D9): out of the model (learner.active) until they enter — after the player's first week once the level held over
  3 training days, or by the plateau lever — then a set of their own and a stage record of their own; Strange's
  'uneven' family enters as the pace kind.
- B3: an ordinal level the edge moved past counts as mastered when passed on 2 days and again on a later day; it then
  comes back as 5–8-trial review runs in about 12 % of new runs on its next 4 training days. Path: a stage (venue) is
  left only after its last step was passed on two different days; the stage left behind is reviewed (12 % of trials,
  4 training days); mixed steps hold each condition for runs of 5–8.
- B4 plateau.js (1.1 schedule): the 1.0 detector, then diagnosis in order — dose (< amount on ≥ half of the last 4
  training days → 5 sessions with the full block and double weight), stage (random with cost > 0.05 → runs; blocked for
  ≥ 4 days → runs), material (a live kind not yet met → unlocked), anchors (40 trials; plus 3 sets of listen-only
  blocks outside accent work), strategy card, sleep (≥ 2 sessions today), rest (weight × 0.2 for 3 sessions; never
  the Focus target), focus switch; a lever tried in this stall is skipped until all applicable ones were tried; at
  most one card a session (the current session's id). Texts name only what the lever does.
- B6: setting.{cond, stage, live, dose, assign, rotate, review}; meta.planned (expected accuracy incl. switch cost),
  meta.decision.{sw, run, capped}; ES.engine.features.row(spec, result, t) → the v2 compact row (ROW_V2).
- B7: dose.assign(lr) once per player from its seed: schedule blocked-first | serial-first, amount 40 | 80 (80: edge
  and others 80 scored a day; accent work unchanged); in every trial's setting, the set record and the row.
- B9: learner.slotFloor(slot) = 1/(1 + k) with k options typed 'masker', else 1/options; Crowd's predictions use
  1/(1 + other voices) (E.B9 = false turns it off).
- Features: learner.predict(ex, dials, features) with {offsetDb, levelRank, tmrDb, offsets, sw}: a quieter target with
  one other voice counts as 0 dB (Brungart's plateau), word offsets from the render report shift the primary dial,
  the switch cost lowers p; update() uses per-slot floors and offsets.
- Migration (migrate.js): learner v1 → v2 keeps every v1 field and adds the 1.0 log's training days (v1days, days);
  log v1 → v2 adds heard: 0 to each set; trial rows are padded to ROW_V2. learner.load() migrates a v1 record itself
  (with the stored log when there is one), so nothing waits for the store.

Condition table (stage.js DIALS; plan B2: which steps are confusable and which mix freely)
| Exercise | level (adapted every trial; the dial is the condition) | confusable (each step a condition) | distinct (mix freely) |
|---|---|---|---|
| Crowd | tmr | similar 1–3 (same sex … near-twin), space (headphones), swell, pace | talkers, similar 0 (other sex) |
| Far | dist, noise | swell | rt60 (rooms) |
| Strange | every family's ladder | — | the families (accent, fast, whisper, phone, muffled, vocoded, uneven) |
| Repair | gap, gate | — | context, fill |
| Echo | snr, rate, delay | swell, pace | details |
| Seek | snr, size, gap | — | decoys |
| Voices | snr, length | similar 1–2 | cast, similar 0 (mixed) |
A change of the dial that carries the difficulty (the focus dial) counts as a confusable switch (R7 rec 2: the focus
dial is held in runs); a dial not in the table: ordinal → confusable, continuous → level.

Verification (2026-12-03, `build` with m2-items' generators as committed or in the working tree at the time)
- Unit: `node tests/unit/run.mjs engine-core` 23/23 (engine-core-plan: the 11 planner, plateau and Path tests carried
  over from engine-items.test.mjs and updated for 1.1; engine-core-v11: 12 tests incl. the 1.0.0 save). Changed in
  others' engine tests: engine-learner (z*'s definition checked with B9 off), engine-m0 M0.3 (runs on the 1.0
  schedule, where the variety breaker lives), engine-controller Free mode (a value every limit allows).
- Schedules compared (`run.mjs --compare --sets 0,2,3 --learners 60 --days 60`, Edge; improvers, early and weak
  learners; per (learner, exercise) played): 1.0 sim assumptions (no daily threshold, no roving cost) — 1.0 schedule
  85 % reach +1 dB-eq, median 18 days, gain 3.28, 1.1 schedule 84 %, 17 days, 3.18 (costs little when its assumptions
  are false); dose threshold 40 items a day with roving and switch costs (the default 1.1 learner) — 1.0 25 % (of the
  289 pairs whose practice was ever kept), gain 0.86, retained 0.56 30 days on; 1.1 77 %, 19 days, gain 2.58, retained
  2.03; threshold 40 without roving costs — 1.0 34 %, gain 1.14; 1.1 79 %, 18 days, gain 2.82. Per exercise (default):
  1.1 gains Crowd 4.3, Far 3.2, Strange 3.4, Repair 2.4, Echo 1.3, Seek 0.9, Voices 2.6 dB-eq (1.0: 0.3–1.5).
- B9 (learners whose floor is attribution between voices, 40 × 40 days): with B9, Crowd planned 0.746 vs observed
  0.784; without, 0.725 vs 0.794; median posterior error 0.333 vs 0.381 logit → B9 stays on.
- Planned accuracy across mixed conditions (runs and random stages, edge trials, reviews and capped sets aside):
  spread ≤ 0.02 in every exercise (R7 §13.5 asks ≤ 0.05) once the dB dial (Repair: a level dial) carries the
  staircase inside a held condition.
- Generator checks with m2-items' generators (`run.mjs --real --seeds 4000`): solver 0 failures × 7, fixture and data
  as built; option-only responders as in 1.0 (real: Echo 'frequent' 4/28 bins, Voices 1/18, Far 1/31). Hearing
  responders (Crowd, vs the B9 floor): moving voice exactly at the floor everywhere; quieter voice at the floor in
  every bin now that the ratio stays ≥ 0 dB (all: 0.246 vs 0.364); with one other voice both level responders sit at
  the floor; louder voice above the floor where the target leads by ≥ 4 dB with two or three others (the easy end;
  asked the lead, requests 16:35/16:48). Memory responder (single players, answers from the last 300 trials of the
  exercise, real data, `cues.mjs --seeds 6000 --solo 3000`): repeats of a known item 47–99 % and the responder at
  0.53–0.99 vs 0.25–0.28 in Crowd, Far, Strange, Repair, Seek and Voices (Echo 0.33: its questions change) — the item
  pools of 1.0 (A3/D4, not M1's).
- Modes, 1.1 schedule (`run.mjs --skip-checks`, 60 learners × 60 days for Edge and Variety, 40 × 50 for Path and
  Focus after the last changes; fixture data, learners with the 1.1 assumptions). Edge: edge-trial accuracy 0.767
  (planned 0.739), anchors 18 %, warm-ups 11 %, posterior error median 0.343 logit; ≤ 3 exercises a session (mean
  1.58); 81 % of training days reach the day's amount; confusable runs under the runs stage shorter than 5: 8 % (set
  ends, floor easing, a forced step); every trial labelled; every new player met all seven exercises by session 3,
  ≤ 3 new a session; plateau (1.1 windows: 6 sessions, 3 in a row, 160 trials) detects 40 % of flat stretches with
  2.5 % false alarms, median latency 5 sessions (1.0 windows under 1.1: 21 % / 1.2 %); no rest for the Focus target.
  Variety: 0.762 vs 0.748 planned, 68 % reach +1 dB-eq (Edge 77 %; random mixing costs in this learner model), new
  voice on 94 % of real-generator trials. Path: mean step after 50 days crowd 22.6/28, far 15.8/28, strange 16.8/41,
  repair 13.1/18, echo 5.8/15, seek 4.2/15, voices 11.7/19 (slower than 1.0's 60-day steps by design: stages are left
  after two days). Focus (target Far): Far 62 % of sets, distance the focus on 54 % of Far edge trials.
- Browser (index.html regenerated locally for the run, then restored; the lead integrates it): `--only=ex_a` 3/3;
  `--only=ex_b --only=game` 5/6 — ex_b_layout fails "help echo: ranges match js/engine/dials.js: ['1 s → 10 s']"
  (Echo's wait now goes to 20 s: m2-items' B5, exB's help text).
- Full unit suite: 301/303; the 2 failures are engine-m0's M0.1 floor tests that A1's level roving retires (lead).

Decisions for the lead to log (DECISIONS.md is lead-owned)
- B9 on by default after the simulation above; Crowd's floor 1/(1 + other voices), every slot 1/(1 + masker options).
- The condition table above; a change of the focus dial counts as a confusable switch; anchors stay inside the run's
  condition, warm-ups ease everything; inside a held step the dB dial (Repair: a level dial) carries the staircase.
- Gates read "≥ 2 training days with ≥ 40 trials in the stage", checked at the day's first set; runs → random also
  needs ≥ 8 switch samples (prior 0.03 at weight 40) and a level flat or improving (last day vs two before, −0.3 dB-eq).
- 1.0 players: known conditions start in runs (1.0 history: ≥ 40 trials on ≥ 2 days); learner.load migrates v1.
- B7 on by default (seeded 50/50 arms); arm 80 = 80 scored trials for every exercise of the day (one main exercise in a
  15-minute sitting); accent work stays 40 + 40 in both arms.
- Dose units: Echo 2 items a trial, Seek 3. Overnight check: a 6-trial set when its exercise is not trained that day
  (not one of the three; not counted in the day's amount; a check is never itself re-checked).
- The 1.0 25-s exposure interludes are retired; listen-only blocks (8 + 8) for accent work and for 3 sets after the
  plateau lever 'anchors'.
- Live kinds enter after the first week once the exercise's level held over 3 training days (the plan's "primary
  dial's edge held ≥ 2 days", read on the exercise index), or by the plateau lever; Strange's 'uneven' family is the
  pace kind; live dials stay out of the exercise index.
- B4 order: dose, stage, material (a live kind), anchors (+ listen-only), strategy, sleep, rest, focus; the 1.0
  'variety' and 'switch' kinds remain only on the 1.0 schedule.
- Focus mode: its target is the day's main exercise about every other day (≈ 60 % of sets, as 1.0).
- Plateau windows on the 1.1 schedule: 6 sessions with the exercise, 3 in a row, ≥ 160 trials (Seek: 10 sets).

Open
- A1 with two or three other voices: the louder-voice responder exceeds the B9 floor where the target leads by ≥ 4 dB
  (m2-items asked the lead, requests 16:35/16:48); my finding, requests 16:17.
- Memory responder far above chance on 1.0's pools (A3 least-heard-first sampling and D4 pools are not in M1).
- Shell: requests 16:18 (labels, listen-only blocks, planner fields, today's amount, store v2 migrations, v2 rows,
  plateau kinds) and index.html (build-index) — until then the app runs the engine on the 1.0 schedule.
- engine-m0's two M0.1 tests (lead's call; I can rewrite them as 1.1 level-responder tests).

## 1.1 m4-engine (builder m4-engine, 2026-12-03 UTC; brief docs/dev/briefs/m4-engine.md; owner of js/engine/** since)
Part 1, follow-ups
- R7 recorded beds (js/engine/items/beds.js, new; data.js recorded/bedSpec/noiseMix; far, echo, crowd, voices): every
  recorded ambience is this player's least-heard stretch, pooled over the recordings the trial may use (the scene's
  kinds first: 1 hearing per half-second of penalty for other kinds), and none when even that stretch reaches 3
  hearings somewhere (live babble and synthetic noise stand in). Far and Echo offer a recording on 45 % of trials and
  may use any kind. Record: learner.state.bedx[bed] = {w: UTC week, c: [this week, last week, the week before] as
  base-36 digit strings, one per half-second, at}; any 14-day window lies inside three calendar weeks, so the sum is
  an upper bound. flow counts each trial, its with-words replay after a miss, the "I didn't catch it" replay and
  listen-only items. Seek's scene loops a short stretch of its bed for the whole search, so Seek now uses live babble
  (from variety 0.4 also reversed or modulated babble), never a recording (Seek is m6-seek's file since the handover).
  Check (tests/sim/beds.mjs, planner + flow + real generators, data as built): the most-heard half-second in any 14-day
  window is 4 for daily players (one 15-min sitting: Far 0.35, Echo 0.33, Crowd 0.22, Voices 0.27 of trials with a
  recording; two 20-min sittings: 4, shares about 0.21 — the cap takes what the dose would push past 4).
- D1 first day (js/engine/packs.js, new; data.js indexes per pack phase): a player with no answered trial yet, or whose
  first answered trial was today (learner.state.d0, stamped by flow.start for a new player; never for a 1.0 player),
  draws only from packs staged 'first'; the planner then plans only exercises whose own material is there (Far,
  Crowd, Strange, Seek, Voices; Repair and Echo from the second day). Every generator call runs in the phase ctx.packs
  names (flow and the planner pass it; a tutorial takes the app learner's phase). ES.engine.packsNeeded(plan) and
  bedsNeeded(plan) for the loader (interface in requests.md for m4-ui); plans carry phase and packs.
- D2–D5 pools: Voices who-trials play one of the four lines every cast voice says (only a line every voice on offer
  says; meta.line), and the cast grows past six (once every met voice was heard 30 times a set may meet one new voice;
  maxMet = the cast). Strange plays a LibriVox reader's sentence (vocab.open) through the family's condition on 20 %
  of non-accent trials from variety 0.4 (two content words asked, no word of the sentence as a foil); LibriVox
  sentences also join every live babble (they are train 'sentence' clips). Far draws a measured room (kind rir) on
  20 % + 20 % × variety of new rooms when its size holds the distance and its T20 is within a step of the dial's (the
  nearest step, then the response measured nearest the trial's distance); the dial reports the nearest step.
  itemVoice tries every item (no cap of 80). AudioMNIST training digits are not used: no exercise asks for lone digits
  except the Lab's digits check, whose format (digits in noise, AudioMNIST talkers) training should not copy; a use
  that fits (natural non-native talkers in Strange's accent family, as digit strings) is left for the lead to decide.
- R4/R5: engine-m0's two M0.1 floor tests are rewritten as 1.1 level checks (one other voice ± the dial with the louder
  voice drawn per trial, every count stops at 0 dB, the bed under the quieter voice; the quieter-voice responder at
  the B9 floor though the target is the quieter voice in about a fifth of one-voice trials). shortcuts.mjs: the
  louder-voice responder is judged only on trials where the target is not planned above the others (R5) and
  reported otherwise; quieter and moving stay judged in every bin.
- Lead's items: inside a run that holds a condition step, the level dial that carried the staircase
  (decision.primary, now on spec.meta.decision) learns first and fully, the held step at 0.3 (Crowd's tmr stayed at
  n = 0 through a first set before). Edge sim after it (40 learners × 40 days, fixture): edge accuracy 0.764 vs 0.741
  planned, median posterior error 0.365 logit (M1: 0.767 vs 0.739, 0.343 at 60 × 60).
Part 2, M4
- Typed answers (js/engine/typed.js, new; score.js): per keyword in any order, each typed word used once; the keyword
  or its plural, a homophone, digits for number words, the same time in any wording, British/American and a few
  informal spellings, and a non-word typo within 0/1/2/3 edits by length (an adjacent swap in 3-letter words) count;
  a different real word, another option, a stray content word next to a partial answer, or nothing close is wrong;
  names accept other spellings unless they are another name the app uses; a multi-word answer (Echo) counts with
  every content word, or with words that name it and no other option. A line is read up to one content word more
  than the sentence holds. 309 hand-scored cases (tests/unit/score-typed.cases.json): 95.5 % agreement with the
  vocabulary as lexicon (1,760 words); every disagreement left is a real word the vocabulary lacks (kit, malt,
  better, password, …) — with every CMUdict word 97.7 %, the misses then being rare words that a frequency cut drops,
  so data/phon.js is requested from m6-stimuli (format in requests.md). The cases were scored by this builder by the
  stated rules, not by an independent person.
- Formats (js/engine/answers.js, new): a ladder per exercise entered by readiness like the live kinds (the level held
  over ≥ 2 training days, after the first week): Crowd, Far, Strange, Repair 4 → 6 options; Repair (after 6) and Echo
  end typed (their top step: every set typed); Crowd, Far, Strange and Voices play every 4th eligible set as a "Type it"
  round. Eligible: Edge, Focus, Variety sets of the 1.1 schedule, not checks, venues, Path, Free or tutorials. A
  format's extra difficulty is a logit offset on the hearing term (priors 0.15 for six options, 0.5 for typing:
  Clopper 2006, 67 % vs 47 %), learned per exercise context from its trials; the controller plans with it (ctx.fmt:
  floor 1/6 or 0.02 and the offset), the learner predicts and updates with it, so typed rounds stay at the target and
  never drag thresholds. The planner previews each set's format.
- Options (items/common.js slot()): six options are three sound-alike pairs; a word's partner comes from the player's
  own confusions (learner.state.conf: answer → words picked for it), then phoneme neighbours (data/phon.js nb), then the
  vocabulary's neighbours, same length first as before; slot.src logs each foil's source.
- "Not there" (A6): Crowd and Far, at most one a set after the third trial, 3.5 % chance a trial, never in the first
  week or a tutorial: the voice is left out (meta.catch), "Not there" is right, no threshold moves, false alarms per
  player (learner.state.fa; answers.faRate). Crowd's call sign comes 0.5–1 s late in 10 % of trials once its runs are
  random (meta.late).
- A7: question.again (Crowd, Far) = the same mix with the voice 3 dB louder; a miss without a guess (foil 'again'),
  learned as wrong. Taps faster than max(600 ms, the 5th percentile of the player's correct response times over the
  last 200) are set aside (not scored, no learner update; every correct time is kept, set aside or not, so the
  threshold does not creep). Misses are kept by kind (learner.state.ep); a set's dominant kind gives rec.tip, and the
  plateau card's reason names it (answers.profileText; diagnosis.errors).
Tests (unit): engine-follow 9, engine-m4 7, score-typed 2 (309 cases), engine-m0 rewritten. Sims: tests/sim/beds.mjs (above), tests/sim/answers.mjs — responders that hear nothing:
typing the most frequent, a random past answer or a list of six is below tapping a random option in every exercise
(crowd 0.08 / 0.06 / 0.03 vs 0.24; far 0.03 / 0.02 / 0.10 vs 0.24; strange 0.08 / 0.02 / 0.17 vs 0.25; repair 0.02 /
0.01 / 0.10 vs 0.25; echo 0.09 / 0.08 / 0.20 vs 0.25; voices 0.02 / 0.01 / 0.07 vs 0.25); "not there" 0.47 % of
scored trials for daily players over 21 days (far 1.5 %, crowd 0.7 %), none in the first week.
Decisions for the lead to log
- R7: least-heard stretch pooled over the trial's recorded kinds (the scene's first), 3-week count cap 3; Far and Echo
  45 % offered, any kind; Seek never plays a recording (its scene loops the bed).
- D1: the first phase is the player's first training day (learner.state.d0); Repair and Echo start on day 2.
- D5: the cast grows past six (30 hearings of every met voice, one new voice a set at most, chance 0.1 a trial).
- D2: LibriVox sentences as Strange targets (20 % of non-accent trials from variety 0.4) and in every babble;
  AudioMNIST digits unused (see above). D3: measured rooms on 20–40 % of new Far rooms, nearest step then distance.
- Held conditions: the level dial learns, the held step at 0.3.
- M4: the format ladder and its gates (above); "Type it" = every 4th eligible set; typed top step = every Repair and
  Echo set once entered; format offsets learned (priors 0.15 / 0.5 logit); "not there" Crowd and Far only, 3.5 %, one
  a set; the fast-answer rule as written in the contract (max(600 ms, p5)), which by construction sets aside about
  5 % of a player's correct taps as well as their rapid guesses — answers.js P.fastPct if the lead prefers a lower cut.
Later the same evening (lead's lists): Lab probes open → Crowd tmr and space → Crowd space (headphones only: without
them Focus trains like Edge; controller.targetOf(lab, headphones)); ROW_V2 gains answered, options, catch, aside, rt,
src, kinds (m6-lab's export reads them by name); natural Strange items label sound-alikes from every authored list
(data.js neighboursAll: the vocabulary's and Repair's keyword ↔ foils, the solver's definition).
Verification (2026-12-03 UTC, build after f21547c plus the neighbour fix): unit `node tests/unit/run.mjs` 360 passed,
1 failed — game-m0's 'You know 10 / 20 voices … at most six' asserts maxMet() === 6, which D5 changes on purpose
(game asked to rewrite it, requests.md); engine files alone 105/105 after the last fix. Generator checks
`run.mjs --seeds 10000 --skip-sim --real`: solver 0 failures for all seven generators on the fixture and, after the
neighbour fix, on the data as built (Strange re-run over the same 10,000 seeds); option-only responders flag 1 bin of
fixture Repair ('hub', known since 783f77b), 1 of 64 Strange and 1 of 31 Far on real data (noise level at 10,000
seeds, as in M1/M2); level responders: quieter-voice and moving-voice at or under the B9 floor in every bin, the
louder-voice one judged only where the target is not planned above the others (R5) and under the floor there.
tests/sim/beds.mjs after M4: max 4 half-second hearings in any 14 days (Far 0.35, Echo 0.33 of trials recorded).
tests/sim/answers.mjs: typed guessing gains nothing in any exercise; "not there" 0.47 % of scored trials.
Open
- data/phon.js (m6-stimuli) for real words, homophones and phoneme neighbours; until then options use the vocabulary's
  neighbours and the scorer the vocabulary's words.
- m4-ui: the fields above (requests.md 2026-12-03 18:2x), index.html for beds.js, packs.js, typed.js, answers.js, and
  store merge rules for bedx, d0, fmt, rt, fa, ep, conf.
- exB/game texts for D5 (no "up to six"; the "know N voices" milestones can come back).

## 2026-12-03 20:25 UTC — fix-1 (brief docs/dev/briefs/fix-1.md; integration follow-ups; owner of js/engine/** for this task)
- Seek Trace (requests 18:53, 19:15 UTC, m6-seek): learner.js keeps `state.trace` on load (fresh() `trace: {}`; CLEAN
  `trace` calls items/seek.js trace.clean, and keeps a v1 record as stored when that file has not loaded yet, so no
  load order drops it); plateau.js counts only the Search part of a Seek set (dialTrials = n − trace.b), leaves sets
  without Search trials out of the windows and of the focus count (leastFocused); dials.js META.seek.secPerTrial 45.
- R8 as amended by the lead: answers.js fastFloor 400 ms after the answers open (was 600); the 1st percentile stays.
- typed.js reads data/phon.js by its published names (`real`, `hom`) and the first-requested ones (`words`, `homo`)
  (requests 19:17 UTC, m6-stimuli). tests/sim/load.mjs loads data/phon.js with the real data (as index.html does), and
  tests/sim/solver.mjs counts phon.js phoneme neighbours (answer → foil, as the generators read them) as sound-alikes;
  without that, every real-data Strange check failed on 'neighbour' foils drawn from phon.js.
- Tests: tests/unit/engine-follow.test.mjs +3 (the trace record across a reload, junk dropped, kept before the Seek file
  loads, 45 s a slot; Seek plateau counting with a sensitivity check; phon.js names), engine-m4 (floor 400 ms).
  Unit 408/408. Typed scorer with data/phon.js: 308/309 (99.7 %; the one left: "hunny" for honey).
  Real-data generator checks (`run.mjs --real --skip-checks --skip-sim --seeds 3000`, phon.js loaded): solver 0
  failures × 7; option-only flags Far 1/31 and Echo 1/28 (noise level, as in M4); level and moving-voice responders at
  or under the B9 floor in every bin. Learners, Edge 120 × 40 days, this tree vs HEAD (git archive, same command):
  edge accuracy 0.782 vs 0.783, calibration 0.363 both, trials per learner 2,586 vs 2,670 (Seek's sets now take their
  real time), days reaching the amount 76.5 vs 79 %, plateau detection 32 vs 39 % of 71 stalled pairs and false alarms
  3.1 vs 2.2 % (both within sampling noise at this size; Edge+Focus 40 × 40 gave the same picture).
- Open, left to the lead (requests.md 20:5x): planner-included yardsticks (m5-game 19:19) would make a session with
  a make() set non-resumable after a reload; delivered DRR of measured rooms in the model (m23 18:02); Search's 8.2-s
  live babble loop (m23/m4-engine); planner's overnight phrase without the trial's dials (m2-items 16:35).
- 20:56 UTC, after m6-stimuli's M6 data (70ef4aa, a1b97bf; lead's items of 20:29): packs.js runs a first-day call
  for an exercise with no material at all in the 'first' packs on every pack (its ready() under 'first' is false):
  engine-realdata's one-voice-per-sex subset (kokoro.af_alloy, kokoro.am_echo: clips only in later packs) threw
  "crowd: no voice material" in tutorials; the full build is ready in 'first' for every exercise (Repair and Echo
  through the call-sign fallback), so nothing changes there. engine-follow's D1 test now expects every pack staged
  'lab' (probe-weekly joined). ES.audio.native.liltOk untouched (false). Unit 409/409 with the new data.

## 2026-12-03 21:44 UTC — m6-conv: Conversation generator (brief docs/dev/briefs/m6-conv.md; CONTRACTS-v1.1 §10 D7)
Files (new): js/engine/items/conversation.js; tests/unit/engine-conv.test.mjs, engine-conv-solver.mjs, engine-conv-view.test.mjs.
- Registered at load, js/engine/dials.js untouched: ES.engine.dials.conversation = snr (cont, −10 … 25 dB, start 15, slope
  0.25, prior 2 ± 5), talkers (2 | 3), overlap (six steps of the gap from a turn's last word to the next turn's first,
  drawn per change: [0.5, 0.9], [0.25, 0.5], [0.05, 0.25], [−0.15, 0.1], [−0.3, 0], [−0.5, −0.15] s; our steps), similar
  (women and men; same sex; same sex, similar pitch = the stimuli's pair classes); live swell (0–15 dB) and pace (to
  ±35 %, as Echo) through ES.engine.liveDials + installLive; dialMeta {gamma 0.33, gammaOf (1/4 + 1/k)/2, slots 2,
  primary snr, setTrials 10, secPerTrial 20}; delivery limit 'conversation.similar' (similar pitch with two talkers only);
  ES.engine.dialPhrase wrapped for 'conversation' only; margins computed as dials.js does.
- A trial: one exchange of the class the dials name; turns placed by the overlap step; a fresh party mix (items/data.js
  noiseMix: live babble, a synthetic noise, a party or café recording on 45 % of trials, one tilt) at −snr; a room on 25 %
  of trials from variety 0.6; talkers placed ±25–45° with headphones (else drawn together, one place); the always-on floor
  and the live dials on every talker (a dip or lean on the asked word); lead-in. Questions: the gist question (4
  options) and "Who said it?" (Voice 1 … k in the order they speak in what is played); at the typed top step
  (setting.answer.mode 'type') two gist questions. meta per §6 (items, voices with the asked talker first, cond = the
  class, levelRank 1, f0gap from the content, bed, masker = the mix, scoredAt, live, stress, yardstick) plus exchange,
  question(s), skip, speakers, turns with their times, gaps.
- A3 least-heard-first: per player and class a fresh order each pass (pass = learner.state.cond['conversation:<class>'].n
  over the class size), no exchange back within six trials of the class, none twice in a set (memo on the flow's set);
  a returning exchange repeats its last question in 0.28 of returns.
- Voices balanced (the scripts give one voice 0.58–0.62 of the asked words with two talkers): two-talker classes play a
  share overheard from the second turn (mixed 0.22, same 0.37, similar 0.27; the other talker then speaks first, and
  first-turn questions are asked more often in the full version, so every answer word keeps its share); three-talker
  classes scale each question by its talker's factor (fitted). Every voice is the answer 1/k ± 0.002 in every class.
- Options (house rule; Repair's ST-02): only answers of the same class, drawn as often as they are asked (a word that
  answers two questions, 'work' and 'bridge', counts once); one context foil = a said word that answers no question
  asked here, drawn by how often it is asked; said words that nearly sound like the answer (data/phon.js phonemes,
  distance ≤ 0.75, or listed sound-alikes) are no context foils (in mixed3 they made the answer the phonetic centre);
  words of the question, homophones and forms of the answer never; a second sound-alike of the answer → redraw.
- Tutorials: the 12 shortest woman-and-man exchanges, heard from the start; the step's voice; the example takes a
  question whose answer and another said word have same-length sound-alikes (all three option kinds), practice other
  exchanges; the last four tutorial exchanges avoided; no recording, no lead-in.
- Tests (all pass): unit engine-conv 12 + engine-conv-view 4; full unit suite 425/425. Solver (independent, own index):
  0 failures on 10,000 seeds over every dial level, typed and tapped, headphones, yardsticks. House shortcut responders
  (tests/sim/shortcuts.mjs, the gist label keyed as one word list = a vocabulary responder): all-bin accuracy vs chance
  both 0.325–0.345 vs 0.333, gist 0.231–0.264 vs 0.250, who 0.406–0.426 vs 0.416; every bin within chance + 0.05 (+2.5
  SE in small bins). Reported, not failed: a responder that hears which voice talked longest picks the asked word's
  speaker 0.472 vs 0.416 (two-talker classes 0.66–0.69 vs 0.50; three-talker at chance); guard +0.10.
Decisions for the lead to log (DECISIONS.md is lead-owned)
- Who said it: options = the voices in the order they speak in what was played; a share of two-talker trials overheard
  from the second turn and talker factors for three talkers keep every voice the answer equally often.
- Options from the class's answers only (Repair's ST-02 rule): the authored sound-alike foils appear only where they are
  answers of the class; the typed top step carries the precision.
- Typed top step = two gist questions, no who-question (the answer box cannot mix a typed and a tapped question).
- Overlap steps and the 25 % room share from variety 0.6 are our choices (no study sets them).
Open: requests 2026-12-03 21:28 UTC (fix-1: index, planner, condition table, answers STEPS, typeLayout, packs, shell;
stimuli: packs lists, content size; lead: the talk-time responder, A3 with 69 exchanges, file length 457 lines).

## 2026-12-03 23:59 UTC — fix-2 (brief docs/dev/briefs/fix-2.md, then the lead's list A–E of 2026-12-03)
- Task 1 (7a17b81, 4def1d6): Conversation is a full exercise. 'conversation' in ES.engine.exercises; planner weight
  0.12 (relative weights) from a player's second day (its turns are all in a later pack); dose.UNIT 2; stage.js
  condition table (snr and overlap ladders; two or three voices distinct; similarity confusable except women and men);
  answers STEPS tap → type, the "Who said it" miss kind and its tip; flow gives Conversation one typed line per
  question; packsNeeded names its own later pack on a first day; BED_USE party and café; plateau name and strategy.
  js/engine/items/conversation.js split: conversation-pick.js (exchanges, who-answers balance, least-heard-first,
  answer slots) + the generator (213 lines).
- Task 2, R13 (325da44): what is heard of an exchange (whole, joined at its second turn, left before its last; ≥ 3
  turns and every talker) is solved per class by minimum relative entropy from a prior favouring the whole exchange,
  so Voice 1…k, the last speaker, the most speech and the most turns each say the answer in 1/k of trials; questions
  are never reweighted. Per player an exchange's questions rotate (a return never asks its last question). Real data,
  20,000 seeds: longest-talker responder 0.413 vs chance 0.416 (was 0.472); worst bin +0.029 (most turns +0.013, last
  word +0.018); single players +0.041 at worst.
- Task 3 (62aa9c6): Far's measured rooms learn the delivered step (far.js acoustics(): DRR from the response's
  manifest entry → the step whose distance gives that DRR in the synthetic room of its size and RT60, as M0.1);
  meta.acoustics keeps planned step, RT60, DRR, critical distance; trial rows v2 end with rt60, drr. The step moved in
  74 % of 1,467 measured-room trials (−3…+1).
- Task 4 (11b625b): Seek Search's crowd: 3–8 talkers, each its own ≥ 12-s list (no clip twice, none of the scene's
  voices), bed kind 'seats' (audio); loops 12–18 s never line up again within a scene.
- Task 5 (9d9c01d): overnight text: "Yesterday's hardest: <level>. The first three trials check it again after a
  night's sleep[, with voices that were not in that set]." (ES.engine.dialPhraseAny: true for any other dials; the
  voices clause only where voices come from a pool; flow keeps the set's voices out of Strange and Voices for those
  trials). FAMILY.accent label "Other-language model".
- A, A3 (d48141d): learner `items` {ex: {n, k: {hash: n}, at}} (≤ 900 an exercise, CLEAN on load, store-merge max);
  flow notes every answered trial and listen-only item; Far, Strange, Repair, Echo, Crowd draw never-heard items
  first, else the least recently heard quarter. Week 4 (12 players, Edge, on vs off): replays Far 84.7/86.4 %,
  Strange 73.3/80.2, Repair 77.0/79.8, Echo 100/88, Crowd 68.8/69.8, Voices 99, Seek 21.7, Conversation 75.5;
  memory responder Far 0.87, Repair 0.82, Strange 0.70, Crowd 0.73, Echo 0.35, Voices 0.17 (chance 0.46). Target
  ≤ 25 % missed except Seek: one voice per sentence and variety's voice limits cap what a player can reach.
- Tests: unit 433/433; sims and browser counts in the lead report and shell.md.
Open: A3 needs PLAN A3's larger pools (more sentences per voice, or voices per sentence); R13's memory responder
with one player reaches 0.43 vs 0.334 (69 exchanges); Echo's fresh preference raises replays (100 vs 88 %), as its
balanced draw keeps fewer candidates.

## 2026-12-04 01:10 UTC — fix3-engine (brief docs/dev/briefs/fix3-engine.md; R15, R14 c, RV11-science M4/M5/L8, RV11-code L3/L4, FRESH-A M4)
Plan (resume here after a restart; tick tasks off below as they land, each with its own commit):
- T1 R15 scorer (js/engine/typed.js): hedge = another candidate for a matched slot in the line (other options, the
  slot's non-enumerable `pool` from items/common.js slot() — requested from fix3-items 01:08 —, other voices' words
  (foils 'masker'), another number value in a number slot, a sound-alike real word not attributable to another
  sentence word) → kind 'hedge', note 'two answers: pick one'; typo limits = data/phon.js typo (≤ 6 letters 1 edit,
  ≤ 9 two, else 3; ≤ 3 letters 0 + one swap); numbers as values (consecutive number keywords = one value; "1945" =
  "nineteen forty five"); times with am/pm attached/spaced, 12 pm noon, 12 am midnight; compounds joined/split;
  sound-code spellings of non-words; names: no edit-distance match for real words or other names; accents folded;
  irregular plurals from phon.forms; "im"/"i am"; L4 partials judged against slot.pool. New unit cases from real items.
- T2 tests/sim/answers.mjs hedging responders (two, three, typed the options) ≤ committing responder per exercise.
- T3 typed slots: B9 floor 1/(1+k) where k masker foils (learner.js, flow.fmtCtx); typed offset may go below 0.
- T4 tests/sim/learners.mjs types on typed sets (planned rate), incl. hedging off; report planned vs observed shares.
- T5 learner/plateau/thresholds skip spec.meta.memoryPossible === true (still logged).
- T6 days by the sitting's start (stage roll, dose rows by key, set counts on the sitting's day; L8, L3, L4).
- T7 first-week planner opens with Crowd.

## 2026-12-04 01:19 UTC — fix3-conv (brief docs/dev/briefs/fix3-conv.md; R17, R14 c, FRESH-A M1/M2/M6, S11-01, S11-10)
Status: in progress (notes written to resume after a restart).
- 01:19 Read the brief and its files. Finding sent to the lead (SendMessage, 01:19): with the turns fixed, few
  exchanges name ≥ 3 things of one kind, so R17 (1) blind ≤ 0.30 and (2) caught-any ≤ 0.35 conflict (by hand: k =
  options said in the exchange incl. the answer is 1 for ~45 % of questions, 2 for ~45 %). Asked: "re-text" (new turns
  in content_conversation.py, fix3-items re-renders) or "keep turns". Waiting; building the parts that hold either way.
- Plan: (a) picker: authored wrong options (q.foils = ≥ 3 written per question), said-in-played first; slot.pool
  non-enumerable (fix3-engine 01:08); (b) who rule in content check(); (c) 4 mixed exchanges tutorial-only (questions
  carry `tutorial: true`; JS keeps them out of the scored classes); (d) meta.memoryPossible on returns (learner
  `items` record: meta.itemKey = 'conv:' + exchange id; FRESH.ex.conversation registered at load); (e)
  tests/sim/conversation.mjs + /tmp/conv-blind; (f) tools/audio/patch_conversations.py.
- 01:23 Lead: "re-text" (keep topic, talkers, turn count, voices; kind named ≥ 3 times; the fact in one talker's
  statement). Renders run by fix3-conv under ../stimwork/render.lock (fix3-items' request 01:23); packing and publish
  stay with fix3-items.
- 01:32 render 1 (14 re-texted: 001–011, 025, 041, 051): all 14 voiced; conv-002 and -005 went back to their planned
  voice for one role (class unchanged). 01:43 render 2 queued for the other 55 (log /tmp/fix3conv/render2.out; it
  reads the content when it gets the lock, after fix3-items' crowd14).
- Content after review (4dc8a75): every talker states something (11 question-only turns rewritten; the generator
  plays only parts in which every talker states: the statement-maker responder was +0.05–0.10, now at chance);
  stereotyped answers turned into wrong options (lorry→tractor, carrot→pepper, coffee→tea "bitter", green bin
  →cans, chickens→ducks, battery→fuel, packed beach→market, the son's part question replaced); fillers tuned for
  the option-text responders. Tutorial-only conv-009, -025, -041 (the tutorial is now example + one practice).
- Preview (synthetic word times for unrendered turns, /tmp/fix3conv/scripts/overlay.py --synthetic): R17 sim PASS:
  caught-any 0.333 (bound 0.35; per class 0.324–0.343), R13 and statement-maker exact at 1/k, every question passes
  (c); unit engine-conv 20/20 on the preview, 20/20 on the old data (7 checks waiting for the R17 data, logged).
  Blind set (150 scored questions): /tmp/conv-blind/questions.json and key.json.
- Still to do after fix3-items publishes the clips: python3 -I tools/audio/patch_conversations.py (refuses while
  any turn's words differ from its clip) → node tests/unit/run.mjs engine-conv (the R17 checks then run in full) →
  node tests/sim/conversation.mjs (real word times; rewrites /tmp/conv-blind) → registry equivalence (vocab11 on the
  stage manifest = the patched value) → commit data/vocab.js; browser suite --only=ex_a.
- 03:12 render 2 done: 69 of 69 voiced (56 in it, none dropped; 10 roles re-voiced within the class). On the rendered
  clips (overlay of the render rows; 268 of 277 with recogniser word times): unit engine-conv 20/20 (solver 0
  failures on 10,000 seeds; option responders within chance ± 0.05 per bin on first hearings; R13 talker responders
  0.413–0.415 vs 0.416); tests/sim/conversation.mjs PASS: (a) caught-any 0.333 overall (0.323–0.345 per class;
  anywhere in the exchange 0.308), (b) longest/most/last/each voice and statement-maker exact at 1/k in every class,
  (c) all 150 scored questions; Monte Carlo through the generator (20,000) agrees. Registry equivalence on a
  simulated publish: patch = registry.build_vocab, 86,128 bytes identical. Browser ex_conv 38/38 (on the old data,
  new code). Full unit suite 462/465 (3 failures in others' files: controller timing, planner B1, game C7).
- Open: data/vocab.js waits for fix3-items' publish (their registry run writes the same value; then
  patch_conversations.py --check, unit engine-conv without overlay, the sim, commit if anything differs); the lead's
  blind reader on /tmp/conv-blind; fix3-engine's checks.mjs will flag frequent/seen for Conversation (requests
  02:08); 65→66 scored exchanges give each player 66 counted Conversation trials in all (R13/R14 limit).
- 06:05 UTC R17 amended (lead, resume round; isolated blind readers 0.460 = 69/150; flagged list
  /tmp/fix3conv/conv-guessable.json). Text only. Of the 55 questions both readers got: 37 reworded or re-optioned, 16
  ask another detail of the same turns, 2 dropped (conv-012 midnight, conv-060 data). Of the 28 one reader got: 22
  reworded or re-optioned, 6 kept (neutral, same-kind options). Unflagged: 4 reworded (hint words, one leak), 10
  fillers swapped to keep the option-text responders at chance (static shares per test bin within 0.035 of 0.25).
  Scored questions 150 → 148. check() now rejects hint words (HINTS) and allows one said option only for conv-028-q2.
  Blind set rewritten (/tmp/conv-blind, 148 questions; ids in shuffled order). Checks on the working-tree data (the
  rendered clips are published there): content check clean; tests/sim/conversation.mjs PASS ((a) caught-any 0.340,
  (b) R13 and statement-maker exact at 1/k in every class, (c) all 148); unit engine-conv 20/20 (also on the overlay);
  browser ex_conv 38/38; full unit 478/489, the 11 failures in others' in-flight data (rooms, pack gate, near-twin,
  crowd, echo, repair; engine-packs' "a first-day Conversation reads its own pack only" and H1 are the pack gate's).
  data/vocab.js: conversations patched in the working tree (patch --check "current"), not committed: the file also
  holds fix3-items' unpublished keys; their publish carries it (a registry run gives the same bytes).
- 07:20 UTC R17 amended, retirements (lead: 25 questions right for both fresh reader sets, /tmp/conv-retire.json):
  content_conversation.PRACTICE marks them `practice: true`, plus conv-012-q2 and conv-026-q2 so that same3's R13 solve
  stays exact (without them: residual 0.10). Generator: practice questions are never asked; 4 exchanges with nothing
  else (conv-014, -059, -067, -068) are practice only and play in listen-only blocks of their class, first. Now 62
  scored exchanges, 121 scored questions, 27 practice questions, 3 tutorial exchanges. Fillers of 45 questions
  re-chosen for the option-text and answer-memory responders (search with a model of the memory responders, checked
  with a replica of the unit test). Checks: content check clean; tests/sim/conversation.mjs PASS (caught-any 0.342,
  per class 0.331–0.349; R13 and statement-maker exact at 1/k); unit engine-conv 21/21 (new: practice never asked,
  practice-only exchanges listen-only; returns check per exchange with ≥ 2 scored questions); browser ex_conv 38/38.
  data/vocab.js patched (conversations only). /tmp/conv-blind is left as the lead's readers used it.
- 01:37 UTC T1 done: 3126f09 (R15 scorer, score.js hedge foil and intrusions by value, answers.js hedge kind/tip),
  7750139 (held-out categories 1, 3, 4, 5 from the lead's 01:35 check: 97.3 % / clear 99.0 % at 3126f09; new
  tests/unit/engine-typed-r15.test.mjs 301/301 over 175 lines + hedging on real trials; score-typed 309/309). Side
  tasks from the lead: 9eb03d8 (C11-05 fast-answer tip wording), ce47e15 (RV11-code L2 flow snapshot blockSpecs).
- 01:40 UTC T2 done: tests/sim/answers.mjs hedging() (real generated trials, 400 a exercise; second candidates the
  closest options): share right committing to one of two vs typing two / three / every option (Crowd: every word
  heard): crowd 0.516 vs 0.004/0/0 (heard 0.001), far 0.497 vs 0.015/0.003/0.031, strange 0.500 vs 0.015/0.109/0.116,
  repair 0.500 vs 0/0/0, echo 0.503 vs 0.001/0/0, voices 0.507 vs 0/0/0, conversation 0.497 vs 0.004/0/0 (review at
  07caae4: two candidates 100 % everywhere but Echo 85.5 %). Typed guessing (hears nothing) still below tapping in
  every exercise. Lead's held-out rerun on 7750139: 98.3 % of decisions, clear 99.1 %, whole answers 97.0 %.
- 02:00 UTC T3, T5, T6, T7 done (b3efa39): typed slots keep B9's floor where they hold other voices' words and Voices'
  tapped floor (learner.typedFloor; flow.fmtCtx plans typed Crowd/Voices with the exercise's own floor), typed offset
  down to −1.5; memory-possible trials (R14 c) train, are logged (set record `memory`) and move nothing (learner,
  learnFmt, noteRT, switch cost, Path, focus counts; plateau windows subtract them); dose.dayOf: a sitting counts on
  the day it started (a pause > 45 min ends it; learner `sit` = {d, at}); dose rows by key in day order, stage records
  roll only forward, level days by key (RV11-code L3/L4); set records carry `day`; Crowd opens a new player's first
  session (planner introOrder). tests/unit/engine-fix3.test.mjs. Full unit suite on HEAD + these files 454/454.
- 02:01 UTC 66c2266: R15 cases with fixed word lists; engine-a3's Far replay test → R14 within-voice χ² (fix3-items).
- 02:46 UTC RV11-play (lead 01:50) and M5 done: 2597822 (engine: P1 prior 0 dB, early-day cap, step-down after 4
  misses in 6; P2 live kinds never held at step 0, no label at step 0; P5 dose lever first with time kept, text in
  answers/trials; P6 misfits skipped, no sets past the amount, a third exercise only when its amount fits; P12 "Voice
  from another language"; P16 no card in a fresh-ears sitting or across a > 14-day break), 30093dc (sims: learners type,
  run.mjs typed shares, tests/sim/play.mjs, solver R14 prep, checks.mjs Conversation first hearings).
  tests/sim/play.mjs, 24 learners × 30 days, Edge (before = b3efa39 → after = 30093dc, learners typing):
  P1 near-twin share of a beginner's first two Crowd days 0.414 → 0; Repair "fading out" 0.084 → 0;
  P2 live-run trials at step 0 0.384 → 0, labelled "none" 1,957 → 0, trials with movement 3,469 → 4,964;
  P5 dosed sittings reaching the amount: no lever fired before (30 days), 2 of 2 after;
  P6 exercises per sitting 1.67 → 1.73, one-exercise sittings 43 % → 37 % (the B7 80-trial arm: one exercise
  fills 15 min by design; 40-trial players ≈ 2), trials past the amount 12.4 % → 5.7 %; Strange training-day share
  0.355 → 0.369; P9 Strange stages runs 21 / blocked 3 of 24 (unchanged; the 40-trial day rule stays).
  tests/sim/run.mjs --skip-checks --learners 60 --days 40 --modes edge (before → after; after with typing off):
  edge accuracy 0.785 → 0.754 (0.787) vs planned 0.720; calibration median 0.359 → 0.374 (0.358) logit; plateau
  detection 0.452 → 0.222 (0.212), false alarms 0.010 → 0.032 (0.027); dose reached 0.769 → 0.770; exercises per
  sitting 1.53 → 1.59; trials per learner 2,625 → 2,413; gain 2.21 → 2.09 dB-eq. Cause of the detection and gain
  drop: P6 (with the old leftover loop restored: detection 0.455, gain 2.20, trials 2,622); not P16 (no effect) nor
  typing (no effect). Typed, planned share = observed share (crowd 13.8 %, far 13.2, strange 10.2, repair 31.9, echo
  60.5, voices 7.4 %); planned vs observed typed accuracy crowd 0.729/0.736, far 0.661/0.667, strange 0.717/0.723,
  repair 0.682/0.696, echo 0.554/0.571, voices 0.741/0.752 (review at 07caae4 with taps: e.g. crowd 0.593/0.866).
  Open: the plateau operating point (DEFAULTS11) was tuned with sittings that ran past the amount; retune or accept.
- 03:00 UTC fix3-game's R16 drift (lead 02:50): be29593. tests/sim/drift.mjs (stalled learners, real planner/flow,
  24 × 56 days; per dial the estimate's shift day 7 → 56 and its error against the true threshold, in mark steps).
  Found: most dials' estimates end about a step better than the truth (median error +0.25 at day 7 → +0.79 at day 56):
  the update multiplied the focus dial's likelihood by the other dials' predictive E[F], which with their wide (drifted)
  posteriors understated how easy their comfort levels are, so the focus dial absorbed the gap on every trial; and
  Crowd's tmr, stuck at its 0-dB delivery limit while a held step varied, absorbed that step's evidence. Fix: the other
  dials at their estimates (plug-in) in the update; a level dial delivered at its limit with its estimate past it does
  not learn from a held-step trial (the held step learns fully). Tried and dropped: splitting held-step evidence by
  uncertainty (worse: shift +0.52). After: median shift +0.32 → +0.15 steps (target ±0.5), median end error +0.79 →
  +0.44; worst dial strange.accent +1.04 (before crowd.tmr +1.51; tmr now +0.88, its end error still +1.68); median
  |shift| ≈ 1.1 steps either way (the posterior's random-walk drift, driftScale 1.5, not a bias). Edge planned vs
  observed: stalled 0.707/0.730; all learners (run.mjs 60 × 40) 0.721/0.760 (b3efa39: 0.720/0.785; improvers keep
  beating a lagging estimate); plateau detection 0.22 → 0.41, false alarms 0.037; learning unchanged. Without typing
  or without the sim's switch cost the drift stays (typing is not the cause; switch-cost fading explains a little).
  Open: Crowd tmr past 0 dB; per-player noise of 24-learner runs is about ±0.5 step per dial.

## 2026-12-04 07:57 UTC — fix4-engine (brief docs/dev/briefs/fix4-engine.md; RV11b-science H2, H3, M1, Lows)
Plan (resume here after a restart; each task gets its own commit and a dated line below):
- T1 H2 typed rounds at the floor: answers.setFormat checks the format's planned p at the easiest levels
  (controller helper) before a set takes it; below the bar the set plays the step below (type → six/tap, six → four,
  "Type it" → tapped); after a few such sets the ladder steps back (record field, learner CLEAN). Per-trial guard in
  flow.next (a typed decision still below the floor → that trial tapped). Echo: one typed question per message if
  needed. run.mjs: typed planned accuracy vs target per exercise, share of typed trials planned below the floor.
- T2 H3 real words as typos on the sound path: phon.py lists real words within the sound path's reach (same rough
  sound code as typed.js sound(), ≤ allowed + 2 edits, vowelsDropped too), keys through typed.js SPELL; rebuild
  data/phon.js from the repo's data (phon step only); scan: every lexicon real word vs every answer word of real
  typed trials → none right unless a homophone.
- T3 M1 Edge calibration gap (Far +0.05): find the per-exercise bias.
- T4 Lows in my paths (L5 checks.mjs Conversation per player, L8 drift.mjs header).
- 08:50 UTC T1 (RV11b-science H2) and the lead's RV11b-C2 item done: 823dd34. answers.setFormat checks a format's
  room (controller.room: every dial at its easiest level with the format's offset and floor, the lowest of the
  families a Strange set rotates through) against the floor + roomMargin 0.05; without room the set plays the step
  below (answer.why 'room', answer.fell), 3 such sets in a row step the ladder back (fmt record `fb`, kept by learner
  CLEAN); flow fmtGuard switches a set mid-set when its room falls under the floor + 0.02 (answer.mid); decideRun's
  floor holds for p − switch cost. Six options: answers.fitOf/planFloor (1 in 4 from crossed sets), flow.answer11
  sets slot.fit, learner.slotFloor reads it; flow.deliveredP keeps typed/six formats. Edge 40 × 60, before → after
  (salts '' and b2): typed below the floor 27.6/29.0 % → 0.3/0.1 % (Echo 75.4/83.3 % → no typed trials; Far
  26.9/26.4 → 0.7/0.3; Repair 20.8/24.9 → 0.4/0.1); typed planned accuracy worst gap to 0.72: 0.154/0.155 →
  0.025/0.022 (crowd 0.735/0.733, far 0.718/0.711, strange 0.734/0.736, repair 0.724/0.719, voices 0.745/0.742);
  typed shares crowd 15.6 → 13.6, far 14.6 → 6.6, strange 12.7 → 7.2, repair 42.8 → 6.9, echo 69.2 → 0, voices 11.3
  → 11.1 %; all trials with decision.p below the floor 8,471/7,528 → 641/135 (≈ 0.1–0.5 %); learning gain 2.48/2.05 →
  2.49/2.03; plateau detection 0.50/0.38 → 0.31/0.40, false alarms 3.4/6.5 % → 4.8/5.7 %. Sets that left their
  format: at the start 1,062/975 (Echo 552/529), mid-set 66/52. Six options (real data, 2,000 seeds a generator): the
  pool-pair-dropping guesser 1/4 vs the old floor 1/6 (+0.083 Far, Repair; +0.073 Strange) → 0; best option responder
  vs the floor: Far hub +0.006, Strange typical +0.004, Repair neutral typical +0.023. Tests: unit 498/498;
  engine-fix4 6/6 (new), engine-m4 7/7 (Echo/Repair typed step now needs room: test players given good thresholds);
  browser ex_a 3/3 suites, ex_b 7/7 suites (tools/with-browser.sh, --only=ex_a / ex_b).
- 08:50 UTC T2 (RV11b-science H3): tools/audio/phon.py mirrors typed.js's sound(), vgroups/vowelsFit, soundOk and
  vowelsDropped (keep in step); `real` = every SCOWL lower-case word with Zipf ≥ 1.5 (CMUdict or not: "kink") that
  the scorer could take as a typo of a key by the plain limit, the sound path or dropped vowels, keys and pool read
  through SPELL, number and time words as keys. `python3 -I tools/audio/phon.py --repo` rebuilds data/phon.js from
  data/vocab.js and data/voices.js (phon step only); `--words FILE` writes the scan list. data/phon.js: real 7,718 →
  10,132 words (432 only by sound or dropped vowels), 158 → 179 kB; pron, nb, hom, forms unchanged.
  tests/sim/realwords.mjs (new; 66,554 words, answer words of 200 typed trials an exercise + every phon key, 550,759
  pairs): real words scoring right as a typo 281 → 0 (the reviewer's list: flea, forge, trio, stray, dorm, dies,
  shear, moss, stroke, query, prior, choke, cruise, fury, spray, bias, frame, cure, enter all wrong now). R15 cases
  307/307 (the "kink" case no longer waits), typed agreement 309/309; tests/sim/answers.mjs: two candidates typed
  0–0.102 vs committing 0.475–0.529, three ≤ 0.007, every option ≤ 0.016; typed guessing below tapping everywhere.
- 09:27 UTC T3 (RV11b-science M1, Edge planned vs observed): not fixed in the shipped model; cause found and two
  fixes tried (numbers in DECISIONS 09:27). tests/sim/run.mjs --calib-detail splits each edge trial's plan: Edge 24 ×
  60 (T1 code): planned 0.734 (p − switch cost), p 0.738, at the posterior means ("plug-in") 0.751, observed 0.774;
  by type gap/gap-to-plug-in: stalled +0.029/+0.012, improvers +0.037/+0.020, early +0.052/+0.034. So about 0.017 is
  the plan's expected components over wide posteriors (each component pulled toward one half; the update fits each
  dial with the others at their means), 0.004 the switch cost the plan subtracts, the rest learners improving
  between updates (and, for non-learners, +0.01 of lapse and slope mismatch). Tried: (a) a learned plan calibration
  z0 per context (edge trials' residual, rate 0.03): gap +0.013/+0.015 at 40 × 60, but non-learners' estimates drift
  further (drift.mjs signed median shift over 8 weeks, seeds drift3/drift2/drift/drift4: +0.24/+0.31/+0.51/+0.76 vs
  +0.19/+0.19/+0.16/+0.31 without; drift2's from before this round), removed; (b) plans at the posterior means (E.model.plugIn, kept as an off switch; run.mjs/drift.mjs
  --plug-in): gap +0.025 overall, non-learners +0.002…+0.010, drift +0.12/+0.40 (2 seeds), but a beginner's first
  plans lose the margin their wide posteriors give. Left for the lead: accept per-exercise gaps (+0.01…+0.05) or
  enable (b) after a multi-seed check of first-week trials.
- 09:27 UTC Lows: L5 done (tests/sim/checks.mjs: Conversation's 'frequent' and 'seen' tables per player in the mixed
  run; 2,000 seeds: frequent 0.492 → 0.313, seen 0.477 → 0.351 vs chance 0.339; the 7 bins still flagged are the R13
  talker responders in bins of 70–278 trials); L8 done (drift.mjs header: the target is the signed median shift
  ±0.5; the median |Δm| is reported). engine-m0's M0.3 claim test follows f84de0a's pack-phase Repair card.
- 09:51 UTC fix4-engine done (823dd34, 06d95c6, c2f7a70 requests, 5b978fa). Final checks on 5b978fa's engine: unit
  511/511 (node tests/unit/run.mjs), browser ex_a 3/3 and ex_b 7/7 suites (tools/with-browser.sh), Edge 40 × 60:
  typed below the floor 0.2 %, worst typed planned gap 0.028. Open: Echo is rarely typed (one typed question per
  message would need the answer box per question); M1's gap stays (DECISIONS 09:27); requests to the items owner
  (six alike options), the play screen (intro from sc.answer) and the guide (numbers).

## 2026-12-04 09:58 UTC — fix4-engine, the lead's three more items (resume here)
- R1 RV11b-code H2b: Path mode and Conversation (no Path steps; path.js:86 throws). Plan: Conversation (any exercise
  without STAGES) runs at the edge in Path mode, as venue sets do (controller, flow.answer's path.record, path.next and
  record guards); the engine tags errors thrown by flow.next (err.earshot = {kind 'code' | 'material', where}) and
  keeps sc.lastError, so the shell can tell a code error from sounds (fix4-ui owns the text).
- R2 fix4-items 09:38: rebuild data/phon.js (their publish's new words); phon.py blocked() via SCOWL's own derivations
  ("butter" is not "butt" + er); checks.mjs: six-option slots in their own shortcut state, judged against the fit floor.
- R3 engine-conv 'hub' 0.291 vs 0.25 (RV11b-code, at 97235c5): passes at HEAD (17/17); check and report.
- 10:10 UTC R1 done (uncommitted until the suites end): path.has(); controller.nextRaw sends only exercises with steps
  to path.next; flow.answer and path.record skip Path progress for Conversation; flow.next → nextRaw wrapped, errors
  tagged (err.earshot {kind code|material, where plan|make}), sc.lastError, flow.skip returns error, flow.errorKind.
  Real data, Path mode, 2 players × 8 days through the planner and flow: 0 errors (Conversation 2 sets, 16 trials;
  before: every trial threw). engine-fix4 8/8 (two new tests). R2 done: data/phon.js rebuilt from a26c86e's vocab
  (1,422 keys, 127 new, 97 gone; nb 601; real 10,362); realwords 0 of 557,174 pairs; NOT_FORMS in blocked();
  checks.mjs six-option state (real data 2,000 seeds: four-option bins 0 flagged in the 7 option exercises; six-option
  best responders within +0.004 of the fit floor; Strange phone=1 flagged at n 12, 'first' 0.75, was noise: 0.263 vs
  0.241 at n 76 with 8,000 seeds, hence the 30-slot minimum). R3: engine-conv passes 17/17 at HEAD; its 'hub' failure
  (0.291 vs 0.25, bin gist similar=1) was at 97235c5, before d994e48 re-chose 45 questions' wrong options for the
  option-text responders: content, fixed; the test is unchanged.
- 10:24 UTC checks before the commit: unit 516/516; browser ex_a 3/3 and ex_b 7/7 suites; run.mjs Path and Edge (12 ×
  30, fixture) run clean; real-data generator checks as above.
