# RV11-stimuli — items and audio validity, Earshot 1.1 (independent review)

Reviewer: stimuli and items reviewer (did not build Earshot). Review 2026-12-04 00:16–00:48 UTC (`date -u`), on a
read-only worktree of the frozen commit **07caae4**. Every number below is from that commit.
Method: the snapshot's own tools (`tests/sim/run.mjs --real`, `tests/sim/cues.mjs`, `tests/sim/items.mjs` with and
without `--all-voices`, `tests/sim/beds.mjs`, `node tools/build-single.mjs`, `node tools/build-sw.mjs --check`) plus
reviewer scripts outside the repository (not committed). The reviewer scripts load `data/*.js` and the packs in Node,
decode the shipped base64 MP3/WAV with ffmpeg at 16 kHz, re-run the build-time recognisers (Parakeet TDT 0.6B v2 and
Whisper base.en, sherpa-onnx), re-measure beds and room responses, and drive the real generators, planner and flow on
the real data. CMUdict for the phonetic-hub responder was supplied through `EARSHOT_CMUDICT`. The reviewer cannot
hear; listening judgements are proxies.

## Summary

| # | Sev. | Finding |
|---|---|---|
| S11-01 | high | Conversation gist questions can be answered by reading: 65 of 67 right with no audio (chance 0.25) |
| S11-02 | high | Crowd: the call sign on screen plus memory of earlier feedback answers 0.456 vs chance 0.194 in week 4, no listening |
| S11-03 | high (logged as known) | Item pools vs the 1.1 dose: week-4 replays 69–100 % in 7 of 8 exercises (target ≤ 25 %); memory responder 0.70–0.87 |
| S11-04 | medium | Licence notices for the 1.1 sources do not travel with the app: no Apache-2.0 text (AIR responses), no SCOWL or WordNet notice in the app or single file |
| S11-05 | low | Far: frequent-answer responder 0.280 vs 0.250 overall (n 24,000), 0.29–0.31 in three level bins |
| S11-06 | low | The six-option step (A2) is never exercised by the sims; on real data it passes |
| S11-07 | low | Single offline file 28.06 MB (26.76 MiB): above R6 (about 26 MB) and the M6 brief (≤ 28 MB) |
| S11-08 | low | First visit 6.63 MB raw / 3.23 MB gzip: the 4 MB check holds only with HTTP compression; sw.js stale at 07caae4 (no conversation, probe-weekly) |
| S11-09 | low | Measured rooms are labelled with a broadband T20 that the low frequencies dominate; speech-band decay is shorter (office one dial step drier) |
| S11-10 | low | Conversation: 3 of 147 questions have the answer word said by two talkers, so "Who said it?" has two defensible answers |
| S11-11 | low | Option words: "dong" is offered (for dawn, dog, long); "deaths" passes although the block list has "death" |
| S11-12 | low | Credits text out of date: LibriVox listed as "Background talkers" only; Freesound as "Crowd babble and room hum" |

Passed (no finding): pack files ↔ manifest ↔ `data/packs.js`; train/probe disjointness of voices, readers and texts;
recogniser pass on a 420-clip re-check; day-1 draws only from 'first' packs; beds (levels, seams, provenance,
recurrence); room metadata re-measured; lilt flags; answer-only responders elsewhere; Echo option categories; E1
reader balance. Details under "Passed, with numbers".

## Findings

### S11-01 (high) — Conversation gist questions can be answered without listening
- Files: `js/engine/items/conversation-pick.js:201` (`classDist`: options are the answers of other questions of the
  same talker class) and `:305-329` (`gistSlot`); the authored per-question sound-alike foils in `data/vocab.js`
  (`conversations[].questions[].foils`, from `tools/audio/content_conversation.py`) feed only neighbour links, and
  hardly any pool answer has a sound-alike partner in its class.
- Failing case: 67 closed-set gist slots made by the real generator (random dials, one question per exchange,
  conv-001/002 excluded because the reviewer had seen them). The reviewer answered from the question text and the four
  options only, blind, then scored against a key kept in a file: **65/67 correct (0.97; chance 0.25)**. Examples of
  what the screen shows: "Which bill arrived? gas / scarf / tree / bed"; "A pinch of what? car / salt / post /
  tomato"; "When is the wedding? hook / june / queen / lift". The two misses were deep/shallow and bed/shoe.
  Foil types in that sample: random 149, context 52, neighbour 0.
- Second cue (needs hearing, but not following the talk): in 890 of 4,532 gist slots (19.6 %) the answer is the only
  option said anywhere in what was played; a word-spotting listener scores 0.598 vs 0.25. `tests/sim/shortcuts.mjs:134`
  counts the heard-word responder only when two or more options were heard, so these slots never show.
- Fix: give every question 3+ foils that answer it plausibly (same category: "Which bill?" → gas, water, phone,
  council; "When?" → June, July, May), at least one of them said elsewhere in the exchange; keep sound-alikes only in
  pairs. Add a build-time gate: a no-listening rater (two people, or a language model run at build time) answering
  from question + options stays ≤ chance + 0.05. Count single-heard slots in the heard-word responder.

### S11-02 (high) — Crowd: the call sign on screen plus memory answers without listening
- Files: `js/engine/items/crowd.js:192` (prompt "What did <call sign> say?") and `:195-196` (foils from the pool's
  answer distribution and the other talkers' words, not from that call sign's other completions); the phrase set
  (`audio/pack-starter.js`, `audio/pack-words2.js`; 441 call-sign phrases).
- Failing case: a responder that sees only the call sign on screen and the options, and picks the option most often
  right before with the same call sign (from the feedback of earlier trials). 12 simulated players, Edge, 28 days,
  real planner, flow and generators (a copy of `tests/sim/items.mjs` with this responder added):
  **week 4: 0.456 vs chance 0.194 (n 2,362 slots); all four weeks: 0.461 vs 0.216 (n 11,018)**; 79 % of slots had
  a remembered option.
- Cause: in the data, a (voice, name) pair has one completion in 40 of 189 pairs and two in 79; with a narrow voice
  pool a name keeps coming back with the same word and number.
- Fix: draw a call-sign trial's foils from the completions that this call sign has had in the player's reachable
  pool, as often as they are asked (cue-matched foils), and/or render ≥ 4 completions per (voice, name) and pick the
  least-recently-heard. Add this responder to `tests/sim/shortcuts.mjs` (key `spec.meta.callSign`) inside a
  single-player planner loop like `tests/sim/items.mjs`.

### S11-03 (high; logged as known in docs/dev/DECISIONS.md, 2026-12-03 23:59 UTC) — pools vs the 1.1 dose
- Files: `data/vocab.js` pools (Far 163 sentences, Repair 318, Echo 161, SUS 148, natural 42, call-sign phrases
  441); each Far, Repair and Echo text is recorded by one voice (texts per voice: Far 5–10, Repair 13–19, Echo 2–10).
- Failing case: `node tests/sim/items.mjs --learners 12 --days 28` (week 4 = days 22–28):

  | Exercise | Week-4 replays | Memory responder vs chance | With every voice allowed (`--all-voices`, 8 players) |
  |---|---|---|---|
  | Crowd | 68.8 % | 0.732 vs 0.195 | 71.1 % |
  | Far | 84.7 % | 0.866 vs 0.212 | 70.3 % |
  | Repair | 77.0 % | 0.820 vs 0.219 | 58.4 % |
  | Strange | 73.3 % | 0.696 vs 0.202 | 71.0 % |
  | Echo | 100 % | 0.354 vs 0.25 | 100 % |
  | Conversation | 75.5 % | 0.379 vs 0.284 | 67.4 % |
  | Voices | 99.0 % | (who-tasks) | 98.8 % |
  | Seek | 21.7 % | 0.196 vs 0.25 | 5.8 % |

  Target (PLAN-v1.1 A3): ≤ 25 %. Even with every voice allowed the pools are too small for the dose, so it is not
  only the variety limit. Repair is the clearest shortcut: the rest of a heard-before sentence recalls the lost word.
- Fix: grow the reachable text pools to at least the four-week trial count of a low-variety player (about 380 Far,
  270 Strange, 200 Repair, 500 Crowd phrases at the B1 dose), or record the existing texts in all starter voices so
  that low variety narrows voices, not items. Until then, mark a trial whose item was heard in the last N days as
  memory-possible and keep it out of marks, the level, plateau evidence and thresholds.

### S11-04 (medium) — licence notices for the 1.1 sources do not travel with the app
- Files: `tools/build-licences.mjs:31-35` → `js/ui/licence-texts.js` carries the OFL, CMU and AudioMNIST notices
  only; `LICENSES-ASSETS.md:40` (AIR under Apache-2.0) and `:128-148` (SCOWL and WordNet notices, repository only);
  `data/phon.js` line 1 names WordNet without its statement and disclaimer.
- Failing case: no file of 07caae4 contains the Apache License 2.0 text (`git grep` of its terms heading finds none),
  yet `audio/pack-rooms.js` ships modified copies of the OpenSLR 28 responses (Apache-2.0 §4(a): give recipients a
  copy). The WordNet 1.6 licence asks for its notice on all copies, including modifications; the single file and
  the app carry `data/phon.js` (SCOWL/WordNet-derived word lists) with a link only.
- Fix: add the Apache-2.0 text and the SCOWL and WordNet 1.6 notices to `tools/build-licences.mjs` (and thus About →
  Credits and the single file), and the Apache-2.0 text to `LICENSES-ASSETS.md` or a `LICENSE-APACHE` file.

### S11-05 (low) — Far frequent-answer cue
- File: `js/engine/items/far.js` (slot draw); `tests/sim/run.mjs --real` flags Far 'frequent' in 4 of 31 bins.
- Failing case (`runChecks`, Far, 12,000 mixed seeds): overall 0.280 vs 0.250 (n 24,000, ≈ 10 SE); dist=5 0.308
  (n 2,204), rt60=2 0.298, dist=7 0.291. Single player at variety 0.3: 0.279, bins to 0.299. Within +0.05 only by
  sampling margin. At six options 0.188 vs 0.167. Every Far option word is an answer somewhere (all 10,213
  neighbour foils in 6,000 trials are pool answers), but how often a word is right when it is shown ranges 0.17–0.35
  (10th–90th percentile of 125 words, chance 0.25): words with few sound-alike partners are shown as foils less often
  than they are asked, so a frequency learner gains.
- Fix: weight each word's foil draws so that its right-when-shown share stays near 1/n (foil probability ∝ answer
  frequency ÷ current foil frequency), and check that share per word in the sims.

### S11-06 (low) — the six-option step is outside the sims
- Files: `tests/sim/solver.mjs:431` (`randomSetting` never sets `setting.answer`), `tests/sim/checks.mjs`.
- On real data with `setting.answer = {n: 6}` (3,000 trials each, mixed and single player): Crowd, Far, Strange and
  Repair give 6 options in ≥ 99.5 % of slots, 0 solver errors, and every answer-only responder within chance + 0.03
  overall (hub 0.142–0.182 vs 0.167). Add the six-option and typed formats to `randomSetting`.

### S11-07 (low) — single offline file size
- `node tools/build-single.mjs` at 07caae4: 28,061,852 bytes (28.06 MB, 26.76 MiB), with the builder's own warning
  against R6 (about 26 MB); the M6 brief asked ≤ 28 MB. Levers already listed in `docs/dev/STIMULI.md` (weekly
  sentences 48, Echo 150, church responses 2 s) give about 0.5 MB.

### S11-08 (low) — first-visit bytes and the stale precache list
- The files a first visit loads (sw.js FILES: page, code, data, fonts, icons and the five 'first' packs) are 6.63 MB
  raw and 3.23 MB gzip-equivalent; `data/manifest.js` alone is 0.97 MB raw (it carries every later and Lab clip).
  STIMULI's 2.97 MB counts packs only. The 4 MB target holds if Pages compresses JavaScript (it does today).
- `node tools/build-sw.mjs --check` fails at 07caae4: `sw.js` LAZY lists 11 packs and lacks `conversation` and
  `probe-weekly`, so an installed app could not play Conversation or the weekly Two voices offline. The release step
  in CLAUDE.md regenerates it; keep the pre-push check. Consider splitting the manifest by stage.

### S11-09 (low) — room responses labelled with broadband T20
- Files: `tools/audio/rooms.py:96` (T20 of the broadband decay); `js/engine/items/far.js:51-70` maps `rt60` to the
  dial step; feedback text quotes it.
- Re-measured on the shipped WAVs (700–1,400 Hz band, Schroeder T20): booth 0.09 / 0.12 s (labelled 0.24 / 0.37),
  office 0.41–0.47 s (labelled 0.59–0.67: step 0.6 instead of 0.45), church 2.7–3.1 s (labelled 4.0–5.9). Lecture,
  meeting and stairwell agree within 0.13 s. `measures()` takes the decay of the unfiltered response. Fix: label and
  map by T_mid (mean of the 500 Hz and 1 kHz octave T20s).

### S11-10 (low) — Conversation "Who said it?" with two speakers of the answer
- `data/vocab.js` conversations: conv-006-q2 "boat" (roles 2 and 0), conv-016-q1 "thursday" (roles 1 and 0),
  conv-050-q1 "cards" (roles 0 and 1, three times). Fix: reword the turns, or ask no "Who said it?" for these;
  add the check to `tools/audio/content_conversation.py` (next to the turn-order checks).

### S11-11 (low) — option word filter
- `tools/audio/phon.py:49` BLOCK lacks "dong" (vulgar slang; offered for dawn, dog and long) and plural "deaths"
  (offered for desk) although it blocks "death"; also offered: torture (corner), tumor (timer), war/wars, missile(s),
  knife, grave, shoot, wound. Fix: block "dong" and inflected forms of blocked words; consider the violent set.

### S11-12 (low) — credits text
- `tools/audio/registry.py:290` and `:297` → `data/credits.js`: LibriVox is "Background talkers" though 1.1 also
  trains on its sentences and the Lab's open-set check uses it; Freesound is "Crowd babble and room hum" though the
  1.1 hum beds are DEMAND (kitchen, living room, office) and Freesound gives babble only.

## Passed, with numbers
- Packs: 18 pack files, 2,220 clips; every clip id, byte count and file size equals `data/packs.js` and the
  manifest; 0 manifest clips without a pack; 129 voices, all with clips.
- Disjointness: no voice has clips in both sets; the 8 held-out LibriVox readers are not Piper training speakers
  (same reader-id space), the 8 held-out Piper speakers (weekly Two voices) are not LibriVox training readers; probe
  voices af_kore and bm_lewis only in probes; 0 identical texts between training and probe; open-set probe sentences
  share no 4-word sequence with training, weekly sentences 3 common phrases ("until the end of the"); matrix words
  are never options or answers (solver 0 failures in 5,000 trials per generator; the engine drops natural items and
  Echo details that hold one) and occur only inside carriers (1.0 Echo messages, some Repair and Far sentences, one
  natural sentence, babble).
- Recognisers: 420 decoded shipped clips from 13 packs (all 42 natural, 68 open-set probe and 60 weekly sentences;
  samples of Conversation, Echo, Far, Repair, Voices lines, babble, call signs): Parakeet matches all 420 under the
  build's alias rule (the 19 differences are spellings, homophones such as Kerry/Carrie, and "iii" for three);
  Whisper base.en exact on 40/42 natural and 66/68 open-set probe sentences.
- AudioMNIST: probe only (80 clips, 8 talkers); no training digits ship (R9).
- Day 1: under `packs: 'first'`, 1,500 trials per exercise reference no later-pack clip (Crowd, Far, Strange, Seek,
  Voices); Repair, Echo and Conversation are not runnable on day 1.
- Beds: 19 training beds of 60.00 s and the party bed of 61.94 s, at −24.37 to −24.56 dBFS RMS (equal to `adb`),
  wrap jump below the 99th percentile of sample steps on 18 of 20 (bus-1 and street-2 1.6×; both cross-faded),
  non-overlapping windows by construction, DEMAND
  CC BY-SA 3.0 (16), Freesound CC0 (3), synthetic party (1); nothing above 6.3 kHz at 12 kbps, as documented.
  `tests/sim/beds.mjs --players 3 --days 28 --sittings 2 --minutes 20`: most-heard half-second 4 in any 14 days
  (pass). Recorded-bed share: Far 20.5 %, Echo 28.5 % (R7 planned about 45 %; the recurrence check passes anyway).
- Rooms: reviewer's T20, EDT and DRR equal the manifest (church T20 within 0.4 s); direct sound at 1.0 ms in all 20.
- Lilt gate: 1,579 clips pass both conditions, 60 neither; `ES.audio.native.liltOk` defaults to false.
- Answer-only responders on real data (`tests/sim/cues.mjs --seeds 4000 --solo 3000`, Strange again with 12,000
  single-player trials): frequent, seen, typical, different, hub, longest, shortest, first and last stay within
  chance + 0.05 beyond 2.5 SE in every bin apart from Far (S11-05) (the single-player memory responder is S11-03);
  R13 talker responders at 1/k; quieter-voice and moving-voice responders at the B9 floor.
- Echo: 40 sampled question/option sets are same-category values (times, days, streets, names), so the question gives
  no plausibility cue.
- Lab E1: 68 sentences by 8 readers (6–10 each); runs interleave readers and sexes. Speech rate differs (r02555 about
  5.1 words/s, the others 2.5–3.7 by median); the interleaving spreads it across runs.
