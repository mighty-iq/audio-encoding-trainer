# RV11b-stimuli — R14 re-check of items and audio, Earshot 1.1 (independent review)

Reviewer: the RV11-stimuli reviewer, resumed (did not build Earshot). Review 2026-12-04 07:37–08:24 UTC (`date -u`),
on a read-only worktree of the fix round 3 freeze **a28012e**. Every number below is from that commit.
Method: reviewer scripts outside the repository (not committed). Own responders in an own harness that drives the
real planner, flow, controller and generators on the data as built (simulated players from `tests/sim/learners.mjs`
only to answer and move the staircases); new seeds (`rv11b`, `rv11b2`; another start date than the builder's);
24 players × 28 days per run; variety pinned low (0) and high (1); the player's own answer ladder and the six-option
step forced (as `tests/sim/items.mjs` does); weeks 1–4. Also: direct generator draws (uniformity), a direct flow
driver for Voices and Seek, the shipped MP3s decoded with ffmpeg, the build's recogniser (Parakeet TDT 0.6B v2,
sherpa-onnx), `node tools/build-single.mjs` and `node tools/build-sw.mjs` in a copy, and the builder's own
`node tests/sim/items.mjs --learners 12 --days 28 --packs` for comparison. The reviewer cannot hear.

Responders scored on every scored slot (expected accuracy, ties shared; none hears the slot's word):
- r14: R14's responder: every item heard (trials and listen-only items) with its words; prompt, voice and every other
  word of the item known; the option most often right for (voice, rest of item), else (any voice, rest of item).
- strict: r14 plus part-level cues (the clip that holds the word: Echo's fact sentence) and, for "who" slots, a vote
  of the voices remembered saying each word of the item.
- call sign (S11-02): the call sign on screen and the slot label only. Answer frequency (S11-05): the option most often
  right for the exercise and slot, and the option with the highest right-when-shown share. Rotation: the option heard
  longest ago with the cue. Position: the first option. Anti-recent: the options minus the answers of the last 1 or 3
  scored trials of the same set.

## Summary

| # | Sev. | Finding |
|---|---|---|
| S11b-01 | high | Voices "Who is talking?": remembering the last answers answers without sound: 0.59–0.80 vs chance 0.42–0.47 |
| S11b-02 | medium | Lab weekly Two-voices probe: three sentences now have near-twins in attended training (two R14 Repair frames, one Conversation turn) |
| S11b-03 | medium | Repair "strong context" frames: the gap's length tells the ending (34 of 39 frames mix syllable counts; 0.51 vs 0.25) |
| S11b-04 | low | Six-option step: the two extra options are another family's pair; a rhyme-majority guess gets 0.25 (Far) vs 1/6 |
| S11b-05 | low | Recogniser margin: 6 of 194 sampled R14 clips lose a scored word when only the MP3's end padding is kept |
| S11b-06 | low | Word times: 13 clips with an inverted first-word time; two Echo values with a 3–12 ms content word |
| S11b-07 | low | "cracker" in a Strange family; the R14 content skips phon.py's block list (which catches it) |
| S11b-08 | low | Crowd call signs: one name per voice, 10 of 17 voices say a name usually of the other sex ("Follow Daisy", a man) |
| S11b-09 | low | AIR's own MIT notice does not travel (the Apache text now does) |
| S11b-10 | low | The builder's R14 sim fails its own row rule on four small typed rows (noise); build-single's limits are not R14's |

R14's named responders (the ruling's memory responder, the call-sign and answer-frequency responders) pass in every
exercise and week at the default options and the six-option step, low and high variety, both seeds (details under
"Passed, with numbers"); R14's principle still fails in Voices for a simpler memory, the last answers (S11b-01).
S11-04, S11-09, S11-11 and S11-12 are fixed. Budget, packs, train/probe voices and items, day-1 and gate draws pass.

## Findings

### S11b-01 (high) — Voices: the last answers tell this one, without sound
- File: `js/engine/items/voices.js:81-83`. The "who" target is drawn from the met voices minus the last three target
  voices of the set (`tp = met.filter(v => recent.indexOf(v) < 0)`), while its foils come from all met voices
  (`choose(...)`, `:27-36`), so a recently answered voice is often an option and is then never right.
- Failing case (real planner, 24 players × 28 days, seed rv11b2): the anti-recent responder (drop the answers of the
  last 1 or last 3 scored "who" trials of the set, uniform among the rest; no sound):

  | Variety | Week 1 | Week 2 | Week 3 | Week 4 |
  |---|---|---|---|---|
  | low: last 1 / last 3 vs chance | 0.566 / 0.686 vs 0.479 | 0.575 / 0.861 vs 0.455 | 0.608 / 0.847 vs 0.474 | 0.588 / 0.801 vs 0.460 |
  | high: last 1 / last 3 vs chance | 0.513 / 0.551 vs 0.424 | 0.509 / 0.583 vs 0.414 | 0.544 / 0.676 vs 0.432 | 0.513 / 0.601 vs 0.420 |

  (n 377–1,312 slots a row.) Direct flow, 40 players, two sets a day: last 1 / 2 / 3: 0.419 / 0.483 / 0.564 vs
  0.356; with two options 0.743 vs 0.500. Target chance + 0.05 missed in every week; "never the voice of the last
  trial" alone is +0.06 to +0.13. Every other exercise stays at chance with this responder (Crowd, Far, Strange,
  Repair, Echo, Seek, Conversation: within ±0.006). R14's own responder does not see it (Voices 0.44 vs 0.44): it keys
  on the shared line, which every voice says.
- Fix: choose the option set first (keep recent voices out of all options while the met cast allows, else out of
  none), then the target uniformly among the options; or drop the recency rule for the target. Add this responder to
  `tests/sim/memory.mjs` for "who" slots (Voices, Conversation) with R14's target.

### S11b-02 (medium) — the weekly Two-voices probe shares sentences with attended training
- Files: `tools/audio/content_twovoices.py:27`, `:59`, `:73` (probe-weekly sentences; `data/vocab.js`
  `twovoicesWeekly`, unchanged since 07caae4) against `tools/audio/content_r14.py:240`, `:260` (R14 Repair frames, new) and
  `tools/audio/content_conversation.py:330` (re-texted turn).
- Failing case (probe sentence: its scored keys ← trained text):
  - "He fixed the leaking tap in the kitchen." (fixed, leaking, tap, kitchen) ← Repair "He fixed the broken
    {tap, oven, fridge, cooker} in the kitchen." (three of four keys in the trained frame);
  - "A pigeon landed on the balcony railing." (pigeon, landed, balcony, railing) ← Repair "A {crow, robin, pigeon,
    sparrow} landed on the garden fence." ("railing" is also a Repair ending);
  - "I lost my umbrella on the train." (lost, umbrella, train) ← Conversation "I left my umbrella on the train
    again." (at 07caae4 the turn said "on the bus").
  At 07caae4 probe sentences shared only generic 4-word sequences with training ("until the end of the"). The Lab's
  probes are the only source of improvement claims (R16 second amendment), so trained frames inside a probe inflate
  its verdict for trained players.
- Fix: re-word the two Repair frames (8 renders) and the turn (keep the probes as they are); add a build check that no
  training text shares a content 4-gram, or two keys of one frame, with a probe sentence (`tools/audio/validate.py`
  checks voices and item ids only).

### S11b-03 (medium) — Repair "strong context": the gap's length gives the ending
- File: `tools/audio/content_r14.py:228-269` (`REPAIR_HI`: four class-constrained endings a frame).
- Failing case: syllable counts (data/phon.js pronunciations) are mixed in 34 of 39 "hi" frames, e.g. "The plumber
  came to fix the _": boiler 2, toilet 2, pipe 1, radiator 4; "She painted the fence _ last summer": red, green, blue,
  yellow; "Late at night we heard a _ barking outside": fox, puppy, terrier, beagle. A listener who only counts the
  syllables of the lost stretch (no memory, the word unheard) scores **0.506 vs 0.25** on "hi" frames; one who
  remembers each ending's length in that voice (word times of the shipped clips; duration judged with 10–20 % error)
  0.53–0.39 on "hi" and 0.43–0.33 on "lo" frames (longest/shortest ending: median 1.59 "hi", 1.36 "lo"). "Lo" frames
  are rhymes of equal syllables (0.25). So "strong context" trials get easier through length matching, not
  restoration, and the context dial learns that.
- Fix: four endings of equal syllable count and close duration (ratio ≤ about 1.25) in every frame; check with a
  gap-length responder in the sims.

### S11b-04 (low) — the six-option step offers four real choices
- File: `js/engine/items/common.js:154-160` (cue set first, then `pairMore()` from the slot's pool).
- With cue-matched foils the six options are the four words of the item's family plus a pair from another voice's
  family. A rhyme-majority guess (largest rhyme group, no memory, no sound; 3,000 trials each): Far 0.247, Strange
  0.210, Crowd 0.208, Repair 0.182 vs 1/6. Within R14's 1/4 + 0.05, but A2's "six confusable options" is four for a
  player who notices. Information for the lead (document, or accept).

### S11b-05 (low) — recogniser margin of the new clips
- File: `tools/audio/pack.py:176-183` (one Parakeet pass on the decoded MP3 decides).
- 194 R14 clips (stratified random: Crowd 30, twins 12, Far 30, room cues 6, Strange 36, Repair 40, Echo 40), decoded
  as the pipeline decodes them (ffmpeg reading `-`, which trims the MP3's end padding): every scored word recognised
  under the build's alias rule (the residue: "Pan II", "Gavin's", "tun"). Kept padding (29 ms more at the end, ffmpeg
  reading `pipe:0`; same model, one or two threads): 6 clips lose a scored word: "Felix, lake, five" → like, "The
  stubble paints the fable" → sable, "The shutter chases the heather" → shudder, "The dollar throws the whistle" →
  "dolph rose", "We kept quiet about the ton" → time, "It's Paul again" → pause. About 3 % of the new clips pass on a
  single deterministic pass that a few silent milliseconds flip; a second pass with the end trimmed differently (or
  Whisper as a second opinion) would catch them.

### S11b-06 (low) — word times
- `data/manifest.js` `wt`: 13 R14 clips start with an inverted time for an unscored first word ([0.02, 0.005]):
  12 Strange sentences of p2592, p8152 and p7484 ("the"), and `piper-libritts.p8824.sentence.r14echo-p8824-number-two`
  ("we"). Inside scored Echo spans, "boat" in "the boat house" (p8152) lasts 12 ms and "paint" in "the paint brushes"
  (p8152) 3 ms. Outer span times are sound; only live dips placed by word are affected.

### S11b-07 (low) — a word in the crossed sets
- `tools/audio/content_r14.py:169`: Strange family "cracker, packer, tracker, backer" (im_nicola). "Cracker" has a
  slur reading in US English, and the project's own option filter (`tools/audio/phon.py:363` `blocked()`, stem "crack")
  rejects it; the R14 content does not apply that filter. (The same stem rule also catches "butter" through "butt": a
  false positive.) Otherwise the crossed sets read as neutral; mild words left: dummy, stammer, sinner, bust, chick.

### S11b-08 (low) — call signs read as the talker's name
- `tools/audio/content_r14.py:39-46` (names shuffled per cohort, sex not considered); `js/ex/crowd.js:123` ("Follow
  Daisy: tap its word and number.", shown with the scene before the sound).
- Every voice now says one name, and 10 of 17 say a name usually of the other sex (women: Kevin twice, Victor, Felix,
  Jasper; men: Molly twice, Bella, Ruby, Daisy). At the other-sex level a player who reads "Follow Daisy" and listens
  for a woman follows a masker. Suggest names matched to the voice's sex (or neutral ones), or "the voice that says
  Daisy".

### S11b-09 (low) — AIR's MIT notice
- `LICENSES-ASSETS.md:40` and `data/credits.js` say AIR itself is MIT; the app now carries the Apache-2.0 text
  (S11-04) but no MIT permission notice with AIR's copyright line (the MIT licence asks for both in all copies).

### S11b-10 (low) — checks and limits
- `node tests/sim/items.mjs --learners 12 --days 28 --packs` at a28012e ends "4 row(s) above target": typed rows Far
  low/default weeks 3–4 (0.307, n 308; 0.315, n 274), Far low/six week 2 (0.333, n 118), Strange high/default week 4
  (0.341, n 62). With new seeds and 24 players the same rows are 0.24–0.29 and pooled typed accuracy is 0.20–0.26:
  sampling noise, but `--check` fails. The row rule (`tests/sim/items.mjs:150-152`: n ≥ 20, fixed + 0.05) needs a
  larger minimum or a binomial bound.
- `tools/build-single.mjs:21`, `:94`: warns above 26 MB (R6) and fails only above 32 MiB (33.6 MB), not at R14's
  31.0 MB. Release steps still to run: `sw.js` is stale (`node tools/build-sw.mjs --check` fails) and the committed
  `earshot.html` is the 1.0.1 build (13.0 MB).

## Passed, with numbers
- **R14, own harness** (two seeds; low and high variety; own ladder and six-option step; weeks 1–4; 18 runs-weeks per
  exercise and format): R14's responder and the strict one stay within target in every exercise-week with ≥ 100
  slots. Pooled (default ladder | six-option): Crowd 0.252 vs chance 0.215 | 0.247 vs 0.181; Far 0.251 vs 0.212 |
  0.240 vs 0.167; Strange 0.247 vs 0.236 | 0.246 vs 0.223; Repair 0.249 vs 0.220 | 0.242 vs 0.167; Echo 0.253 vs 0.250;
  Seek 0.251 vs 0.250; Voices 0.437 vs 0.444; Conversation scored slots 0.345 vs 0.345 (memory-possible slots 0.94–0.96,
  kept out as R14 (c) says; Strange's natural ones 1.000, kept out). Highest rows: Seek 0.292–0.295 (126–210 slots, a
  direct Seek run of 13,440 slots is at chance), otherwise ≤ 0.266. Typed
  rounds, answer typed from memory: Crowd 0.25–0.26, Far 0.24–0.25, Repair 0.25–0.26, Strange 0.20–0.24 pooled; Echo
  0.16 (six values). Call-sign responder ≤ 0.260 (four options: 0.243–0.260 vs 0.25). Answer frequency and
  right-when-shown within target everywhere (largest: Seek week 3, 0.317–0.324 on 138–210 slots; a direct Seek run of
  13,440 slots gives 0.254). Position 1/n; rotation responder within noise outside Voices (one Echo row 0.304 on 118 slots).
- **Draws inside crossed sets** (direct generator calls, 16,000 each, random dials and variety): Far 12 voices
  χ² 169 on 180 df; Strange 167 on 195; Crowd 243 on 255; Seek 221 on 255; Repair inside its 78 frames 193 on 234.
- **Sets**: Crowd 17 voices × 16 (cohort A 12 voices in `starter`, B 5 in `words2`), Far 12 × 16 + 2 room cues,
  Strange 13 × 16, Repair 78 frames × 4, Echo 10 voices (frames of 4–6 values); each voice's set sits in one pack,
  so day-1 sets are whole; no R14 word is a matrix (probe) word.
- **S11-04**: `licences/APACHE-2.0.txt` (full text), SCOWL and WordNet 1.6 notices → `js/ui/licence-texts.js`
  (`--check` clean) → About → Credits and the single file (each found once in `dist/earshot.html`).
- **S11-09**: room labels are T_mid; re-measured on the shipped WAVs (500 Hz and 1 kHz octave T20, Schroeder) within
  10 % of every label (booth 0.088/0.096 s, office 0.53–0.54, church 3.15–3.45); Far maps the dial by them.
  (`rt60bb` is not in the manifest, so `tests/unit/audio-rooms.test.mjs:86` skips its T20 comparison.)
- **S11-11**: dong, dongs, deaths (stem rule) and torture, tumor, war, missile, knife, grave, shoot, wound are blocked.
- **S11-12**: `data/credits.js` names LibriVox for Strange voices, background talkers and the Lab's open-set check,
  Freesound for crowd babble only, DEMAND for the ambience. (The fallback list in `js/ui/screens/credits.js:17-22`
  still has the old wording; it shows only when `data/credits.js` is missing.)
- **Budget**: single file 28,779,475 bytes (28.78 MB; limit 31.0 MB). First visit (FILES of a regenerated `sw.js`,
  178 files): 7.30 MB raw, 3.44 MB gzip, 3.22 MB brotli (limit 3.6 MB); the five first packs 3.21 MB raw, 2.23 MB gzip.
- **Packs ↔ manifest**: 18 packs, 2,444 clips; ids, decoded bytes, file sizes, clip counts and durations equal
  `data/packs.js` and the manifest; no manifest clip without a pack.
- **Lab probes**: the three probe packs are byte-identical to 07caae4; the 400 probe manifest entries and the probe
  vocabulary (matrix, openProbe, stories, twovoices, twovoicesWeekly) unchanged; 35 probe and 92 training voices,
  none in both; no identical texts (see S11b-02 for near-twins).
- **Gate (D1)**: in all six harness runs a loader holding exactly the gate's packs (`packsNeeded`) plus the first
  packs: 0 clips outside them (trial audio, replays, "I didn't catch it", listen-only items; day 1 included).
- **Listen-free, all 1,429 R14 clips**: decoded durations equal the manifest; no clipped sample (highest peak
  −0.91 dBFS); RMS −27.4 to −24.5 dBFS; scored word times inside the clip (S11b-06 aside).
- Replays (information; R14 withdrew the 25 % target): week 4, low variety, Crowd 96 %, Far 95 %, Repair 93 %,
  Strange 96 %, Voices 99 %, Echo 4 %, Seek 25 %, Conversation 37 %.
