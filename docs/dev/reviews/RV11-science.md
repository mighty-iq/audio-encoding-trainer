# RV11-science — independent check of the numbers Earshot 1.1 rests on

Reviewer: independent (did not build 1.1). Frozen commit 07caae4, reviewed on a detached worktree. Started
2026-12-04 00:16 UTC, written 2026-12-04 00:50 UTC. Brief: docs/dev/briefs/m7-reviews.md (RV11-science); spec
docs/dev/PLAN-v1.1.md and docs/dev/CONTRACTS-v1.1.md (rulings R4–R13).

Method. Every sim was re-run with new seeds: the review copy's `tests/sim/load.mjs` salted every `ES.core.rng` seed
(an environment switch, review copy only, not committed), and the game calibration got new learner seeds as well.
Typed scorer: 537 typed answers (973 keyword decisions) were written and hand-scored before reading
`js/engine/score.js`, `js/engine/typed.js`, `js/lab/typed.js` or `tests/unit/score-typed.*` (file hashed at
00:27 UTC). They come from the app's real items (call-sign phrases, Far phrases, Strange SUS sentences, Repair keywords,
Echo facts, Conversation questions, cast names, Lab E1 probe sentences) with plausible phone typos. Each case was then
scored the way its exercise calls the scorer ('one'-line `scoreLine` with the trial's sentence; Echo and Conversation per
question; the Lab through `scoreLine` with its keys). 54 cases are flagged borderline: rule-dependent, where
reasonable scorers differ. The case file is kept outside the repository, and the lead can have it on request.

## The numbers

| Check | Result (new seeds) | Verdict |
|---|---|---|
| Typed scorer vs hand scoring (target ≥ 95 %, R8 context) | 893/973 keyword decisions = **91.8 %**; clear cases 819/870 = **94.1 %**; whole answers 86.2 % (clear 90.5 %). The builder's own 309 cases: 308/309 (99.7 %) | **fails** (H1, M1–M3, M7, L1–L5) |
| Hedging on typed rounds (real generated trials, 400 per exercise) | a listener who narrowed each slot to two candidates and types both: 100 % right in Crowd, Voices, Far, Strange, Repair and Conversation, 85.5 % in Echo (committing to one: 47–50 %); three candidates: 74–100 %; Crowd "every word heard": 77 % | **fails** (H1) |
| Solver, 8 generators × 4,000 trials, fixture and real data | 0 failures | pass |
| R4/R5 level and moving-voice responders vs the B9 floor (Crowd, 30 bins) | quieter voice worst excess −0.002; louder voice where the target is not planned above −0.068 (overall +0.122, reported per R5); moving voice 0.000 | pass |
| R13 Conversation talker responders | longest +0.000, most speech +0.010, last +0.001 | pass |
| Option-only shortcut responders, real data | within tolerance except Strange: 'frequent' +0.065…+0.072 in 3 bins at 20,000 trials | L7 |
| B9 floor | `learner.slotFloor` = 1/(1 + k masker options), Crowd predictions 1/(1 + talkers) (js/engine/learner.js:336–341, 554–557) | pass for taps; typed slots ignore it (M4) |
| Stage gates in days (20 learners × 40 days, 183 stage moves) | every widening (blocked→runs 63, runs→random 101, Strange talker blocked→random 18) came after ≥ 2 training days with ≥ 40 trials in the stage (min 2) | pass (L8) |
| Dose (js/engine/dose.js:21; Edge sim 40 × 60 days) | edge 60, other 40, accent 80 with ≥ 40 scored, B7 arm 80; amount reached on 78.3 % of training days; ≤ 3 exercises a sitting (max 3, mean 1.5); runs < 5: 7.7 %; every trial labelled | pass |
| R7 recorded beds (4 players × 28 days, 1 sitting; 3 × 28, 2 sittings) | most-heard half-second 4 per fortnight in every player (= the limit); recorded share Far 0.384 / 0.318, Echo 0.413 / 0.274 | pass at the limit (L6) |
| Non-learner personal bests (C3; 40 stalled × 42 days, venues on) | 4.65 % of sessions; per player P90 8.7 %, max 11.1 % | pass |
| Level overclaim (C3, the contract's aggregate measure; 60 players × 56 days) | 0 % of players | passes by its definition; the measure is lenient (H2) |
| Level per mark (same run) | 26/60 players (43 %) hold ≥ 1 confirmed mark their true ability does not support (37 of 1,879 marks); non-learners 8/13 | H2 |
| Level of non-learners vs improvers (12 + 12 × 56 days) | median level, days 7/14/28/42/56: non-learners 0/11/20/22/26, improvers 0/15/28/31/35; marks are rungs for 330/331 and 430/436 | **fails C1's intent** (H2) |
| Edge calibration (40 × 60 days) | edge accuracy 0.785 vs planned 0.707; median posterior error 0.363 logit; plateau detection 45.7 %, false alarms 3.6 %, latency 4 sessions | see M5 |

## High

**H1 — A typed line with two or three guesses counts as right.**
Where: js/engine/typed.js:195–259 (`matchOne`: a one-word answer is right when any read token matches it, whatever
else was typed) and :277–282 (`capOf`: a line is read up to the sentence's content words + 1, which is 4 in Crowd and
Strange, 5–9 in Far, 4–11 in Repair, and 3 in Echo and Conversation for a one-word answer). The comments at :11 and :275–276 say a list of guesses
gains nothing. tests/sim/answers.mjs only tests responders that hear nothing, so short hedges were never measured.
Failing cases (all scored right): Crowd "hat cat 6" and "hat 6 5" (Ruby, hat, six); Far "hat cat chain train"
(far-009); Repair "oven stove", "honey or money"; Conversation "rain train"; Echo "monday tuesday wednesday".
Measured on real typed trials: hedging two candidates scores 100 % where committing scores about 50 %. This undoes A4,
which exists to make answers depend on hearing, and it inflates the staircase, marks and level for anyone who notices it.
Suggested fix: score a slot as 'hedge' (wrong) when the line also holds another candidate for it: another word of the
slot's pool or options, another voice's word (foils marked 'masker'), or another number in a number slot. Keep the
harmless extras ("the van", "oat milk", the call sign, the whole sentence). Add a "narrowed to two" hedging responder to
tests/sim/answers.mjs.

**H2 — The Earshot level grows for players who do not improve.**
Where: js/game/marks.js:134–150 (rungs: the careful claim at or past an absolute rung, passed on 2 days, never lost)
and tests/unit/game-simlib.mjs:103–110 (the C3 "truth" adds fractional true gains across every dial, plus rungs that
unchanged thresholds pass).
With new seeds, a simulated non-learner reaches a median level of 26 by day 56, against 35 for an improver. The
non-learner's marks are 99.7 % rungs. Rungs keep arriving as the careful bound tightens with more trials and as harder
levels are first played. Because they are never lost, a non-learner's level tracks time played. That breaks C1 ("never
from time or trials played") and the concept's "see it grow". By the contract's measure, overclaim is 0 %. Counted per
mark, 43 % of all players and 62 % of non-learners hold a confirmed mark above their true ability. The builder's note
(docs/dev/progress/game.md:288–290, "growth shows as further rungs") does not hold, because non-learners earn further
rungs too.
Suggested fix: rungs found by the end of the measuring week become the start (shown, not counted as growth). Later rungs
count only when the careful value beats the start's careful value by at least one step. Then add a C3 check that a
non-learner's level growth stays ≤ 10 % of an improver's at 8 weeks.

## Medium

**M1 — Scorer agreement is 91.8 % (clear cases 94.1 %), below the 95 % target.**
The 51 clear disagreements:
- the scorer accepts what a person rejects (19): hedges 8 (H1); real words taken as typos 11 (6 missing from the
  lexicon, M2, among them "crisp" for "christ"; 4 names, L3; "magnate" for magnet, a homophone only through one CMUdict
  variant);
- the scorer rejects what a person accepts (32):
  - compounds joined or split 8: "northgate", "boathouse", "backdoor", "lake side", "river side", "guestlist",
    "spiral note book", "tool box";
  - phonetic spellings and short-word typos 11: "chane", "frute", "hunny", "coff", "Jamey", "spair", "sameer",
    "lorrie", "enuff", "bagg", "jugg";
  - the Lab number bug 6 (M3); irregular plurals 2 ("mice", "women"); "im" for "i'm"; "Zoë"; "12pm" for noon;
    "a quater to eight"; "north gat".

The 309 builder cases were written knowing the rules, so the 99.7 % they reach does not measure agreement with a person.
Suggested fix: H1, M2, M3 and M7 alone bring the clear cases to 840/870 (96.6 %); with L1–L5 too, about 99 %.
Re-score this review's cases after the fix.

**M2 — Real words outside the lexicon are accepted as typos (the core rule "a different real word is wrong").**
Where: js/engine/typed.js:109 `allowed()` accepts 2 edits for 6–8 letters and 3 for more than 8. tools/audio/phon.py:43
`TYPO` builds `phon.real` with 1 edit up to 6 letters and 2 up to 9, and :471 keeps only Zipf ≥ 2.5. So real words at 2
edits from 6-letter keys never enter the lexicon.
Failing cases: "pardon" for garden, "hamlet" for helmet, "screams" for screws, "basked" for basket, "kink" for king.
Counted with wordfreq over the 776 typed keywords, at Zipf ≥ 3: 430 keywords have a common word the scorer would take as
a typo (2,377 pairs); at Zipf ≥ 4: 184 keywords (danger ← manager, forest ← honest, dinner ← manner, butter ← button,
candle ← candy).
Suggested fix: build `real` with the scorer's own allowance (or let the scorer read `phon.typo`), and lower the Zipf
cut for `real` to about 1.5.

**M3 — Exact Lab transcriptions lose number keywords.**
Where: js/engine/typed.js:223–224 (the "24 is not twenty" rule) applies across separate keyword slots.
Failing cases: "…known by nineteen forty five" typed exactly scores 7/9 (forty and five are wrong), and "1945" loses
nineteen and five. This hits openProbe librivox.r01328 open-5, a Lab E1 probe sentence, which biases a measurement. It
also hits open librivox.r01717 open-1 ("twenty four miles"). These are the only 2 of 170 typed sentences that lose a
keyword when typed exactly.
Suggested fix: when consecutive keywords form one number, match them as one number value.

**M4 — Typed slots ignore B9.**
Where: js/engine/learner.js:385 gives every typed slot `typedGamma` 0.02. In Crowd and Voices' find task, a listener
who cannot tell the voices apart types one of the heard words and is right 1/(1 + k) of the time, which is B9's reason
for the tapped floor. The typed offset is clamped at ≥ 0 (js/engine/answers.js:105), so it cannot absorb the gap.
Correct typed answers therefore push Crowd's posterior upward.
Suggested fix: a typed slot with k > 0 masker foils gets the floor 1/(1 + k); other typed slots keep `typedGamma`.

**M5 — No sim types.**
Where: tests/sim/learners.mjs:110 `respond()` returns taps, so typed sets are scored as tapped. The typed offset never
learns (js/engine/flow.js:248), and the typed scorer, typed floors and hedging lie outside every sim, including the C3
checks.
New-seed planned vs observed accuracy on typed sets (answered by taps): Crowd 0.593/0.866, Echo 0.529/0.763, Far
0.652/0.814, Repair 0.664/0.835, Strange 0.718/0.859, Voices 0.622/0.885. The typed share of trials is Echo 76 %,
Repair 46 %, and 14–17 % elsewhere. The plans also put typed sets well below the ≈ 0.72 target.
Suggested fix: add a typed responder (types the answer when right, else a heard foil or sound-alike, plus a hedging
variant) and re-run the calibration and C3 checks with it.

**M6 — Ordinal-dial mark texts double the gain.**
Where: js/game/marks.js:43–46. `step()` uses `P.stepOrd` = 0.5, but `stepWords()` says "one level" for k = 1 and "two
levels" for k = 2, in the mark text and the next-mark goal (:214, :277). The header (:7, :18) still says 3 dB, one
level and a 1-dB best, while `P` has 1.5 dB, 0.5 level and 2 dB (:29).
Suggested fix: write k × stepOrd ("half a level"), or set stepOrd = 1 and recalibrate; update the header.

**M7 — Times typed with am/pm attached are wrong.**
Where: js/engine/typed.js:44, whose regex needs a word boundary after the minutes.
Failing cases: all 19 non-o'clock Echo times typed "H:MMpm" fail ("6:30pm" for half past six, "7:45pm"), while "6:30 pm"
passes. "8pm", "12pm" / "12 pm" / "12" for noon and "12am" for midnight also fail. Echo's typed top step asks a time in
most messages.
Suggested fix: strip a trailing am/pm (with or without dots); read 12 pm as noon and 12 am as midnight.

## Low

- **L1** Compounds: match with the spaces removed in both directions (Echo places and items, Repair keywords).
- **L2** Phonetic misspellings of 4–5-letter words and doubled letters in 3-letter words are rejected (typed.js:109).
  A non-word whose sound code (from the `phon.pron` letters, or Metaphone) equals the key's could count.
- **L3** Names: typed.js:183 counts any name the app does not know as a typo of an app name. "Evan" for Ivan, "Charles"
  for Charlie, "rose" for Rosa and "jess" for Tess are right, against the contract (cmudict words).
  typed.js:46 also turns "Zoë" into "zo"; fold accents to plain letters first.
- **L4** Partial multi-word answers are judged against options the player never saw (typed.js:245–256): "salad" for
  "a fruit salad" is right in 94 % of draws and wrong when a hidden option is another salad. Use the question's whole
  answer pool.
- **L5** Irregular plurals ("mice", "women", "teeth"/"tooth") are missing from `forms()` (typed.js:160); `phon.forms`
  could supply them. "im" fails for "i'm" (3-letter rule); contractions spelled out ("I am", "did not") are rejected.
  Borderline, but common.
- **L6** R7: the bound is met at exactly 4 in every simulated player, with no margin. The recorded share falls to
  27–41 %, against the ruling's "about 45 %". The sims never press "I didn't catch it", which js/engine/flow.js:280
  counts as a hearing; with CAP 3 (js/engine/items/beds.js:21) plus the trial, its replay after a miss and the key, a
  stretch can reach 5.
- **L7** Strange, real data, 20,000 trials: the 'frequent' option responder is +0.065…+0.072 over chance in fast=1,
  fast=6 and vocoded=5 (n 540–620, above 3.5 SE), above the plan's chance + 0.05. At 4,000 trials, whisper=3 was
  flagged and did not replicate.
- **L8** Stage gates count calendar days with ≥ 40 trials (js/engine/stage.js:138–143, :266), not nights. One sitting
  that crosses midnight with ≥ 40 trials on each side counts as two training days.
- **L9** Content: all 10 Echo "The bus to …" messages (for example echo-109, echo-112) ask "Where is the train going?".
- **L10** Conversation items where a true answer lacks the keyword: conv-003-q2 ("pocket"; the keys were in the coat
  pocket) and conv-021-q2 ("legs" of the table).

## Reproduce (review copy)

| What | Command |
|---|---|
| Generator checks | `RV11_SALT=rv11a node tests/sim/run.mjs --seeds 4000 --skip-sim --real` |
| Edge learner sim | `RV11_SALT=rv11b node tests/sim/run.mjs --skip-checks --learners 40 --days 60 --modes edge` |
| Recorded beds, one sitting a day | `RV11_SALT=rv11beds node tests/sim/beds.mjs --players 4 --days 28` |
| Recorded beds, two sittings a day | `--sittings 2` |
| Game calibration | `tests/unit/game-simlib.mjs` `simulate()` with the seeds rv11-pb, rv11-level and rv11-lvl-* |

The salt needs a two-line patch in `tests/sim/load.mjs` that wraps `ES.core.rng` when `RV11_SALT` is set. The hedging,
gate and format-calibration scripts and the hand-scored cases are kept outside the repository.
