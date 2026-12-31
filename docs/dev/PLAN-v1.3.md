# PLAN v1.3 "No waiting, and your mix"

Status: checked (docs/dev/reviews/RV13-plan.md, 34 points) and corrected on 2026-12-31 (times UTC). Research: docs/research/v1.3/R22-speed.md (measured on the real
engine), R23-pace-dose-choice.md, R24-choice-papers.md; the backlog docs/dev/PLAN-v1.3-backlog.md. 1.2.1 (Earshot as an app)
is finished and not live; it ships inside 1.3.

## 1. Concept
Earshot 1.2 waits where it need not. One exercise never adapts at all, some come once in two weeks, the main dial of Crowd
stands at its end from the first evening, and the largest word on a new player's screen is "measuring" for a week. 1.3 removes
those waits. Every exercise moves with the player's answers and climbs faster to the point where it gets hard. What moved is the
first thing on the screen after a set. And the player says what the mix is made of: what comes often, what comes, what stays out.
What it does not solve: experts still find no hard end in Crowd (88 % of simulated experts, before and after); that needs new
sounds or a new dial (1.4).

Three aims, in this order: (1) faster progress, (2) your mix, (3) progress that can be seen and asked for.

## 2. The two requests against measurement and research
- **Faster progression: kept, aimed at measured causes** (R22). The engine is not slow everywhere. It stands still in named
  places (P1 to P4), it gives half of all players 1.2 exercises a session, and the screens hold back what did move.
  "Harder for everyone" is not the answer: no study found one best success rate for listening, and the plan's 0.72 with a
  quarter of easy trials stays the default (R23, statement 5). A harder pace is offered as a choice (P7).
- **Choosing the mix: kept, in three words** (Off, On, More). A weight alone is not felt: tripling one moved an exercise from
  16 to 29 % of training days. "More" is therefore a place in the plan. What the app will not say is that choosing makes
  anyone learn faster: corrected for missing null results the benefit of choice is about zero (R24, McKay 2022: g 0.11 or 0.05).
  The reasons that hold are wanting to play and a bigger dose of what matters to the player.
- **Interleaving and variability (standing hunches): kept.** A mix holds at least two exercises, sets of two exercises still
  alternate, and variety inside an exercise is untouched by the mix.

## 3. Parts

### P. Pace: the engine stops waiting
Six faults and five levers, each measured alone and together in R22 (sections 4 and 5; names of its levers in code type).
- **P1 Every exercise learns from its answers.**
  (a) Seek's search never moved a level for anybody: the app opens its scenes two at a time and the first two trials of any set are
  warm-ups. Warm-ups follow the length of the set, none below 8 trials, one below 16 (`short`).
  (b) A training day is counted in the day's own unit (`items`). Echo and Conversation count two answers a trial for the day's amount
  and one for the stages, so with 40 answers a day 0 of 16 players ever left the first stage. Seek's Trace boards count too.
  (c) Crowd with headphones no longer trains direction alone for two days (`hpfree`): 192 answers to the edge become 24 for an
  average player.
- **P2 A second dial when the first is at its end** (`stack`). Edge pushes one dial and keeps the others comfortable. In Crowd that
  dial stands at its last step in 72 to 100 % of the edge trials of the first two weeks. Where the pushed dial is at its hardest step
  and the plan is still easier than the target, the next dial is pushed past comfort, the easiest one first, two at once at most; the
  trial's header names both. A very good player reaches Crowd's edge after 120 answers in place of 696. The voice stays at 0 dB or
  above (ruling R4), and places that switch keep at most two other voices (R20 V5), though a third would add a little.
- **P3 A new exercise starts near the player** (`share`, `first`). A dial never met starts from the player's standing on the dials
  already met: 0.7 of it, shrunk by how sure it is, at most one prior SD from the average start. While all edge answers of an
  exercise have been right, its estimates keep a wide spread, so the climb does not slow down. On an exercise's first two days a
  held step stops at the average player's level, as today, or at the player's own start where that is harder. With P1, P2 and P5 the light answers
  of very good players in sessions 4 to 14 fall from 47 to 30 %, of experts from 70 to 43 %, and weak players' too-hard answers in
  sessions 1 to 3 from 29 to 21 %. The price: weak players' too-hard answers in Crowd's first three days rise from 11 to 23 %; the
  engine builder brings that down (check 6).
- **P4 What opens, opens a week earlier.** Each stage of variety needs one training day in place of two, with a night between and the
  same check that the level holds and switching costs little (`gate1`); Strange voices starts with three families in its rotation in
  place of one (`fams`: the third arrives on day 12 in place of 29). The first-week rule for scene changes, moving voices and answer
  formats stays: shortening it changed nothing, because the level held on three training days is what binds.
- **P5 More of the day goes to answers, and minutes are real minutes.** (a) A third of a session is feedback and replays. After a fully
  right answer the next voice starts after 0.9 s in place of 2 to 5 s; a touch or a key holds the screen; "Wait for me" and trials
  with a surprise stay as they are. (b) Every exercise's day is 40 scored items, the main one's too. The lot that gave half of all
  players 80 (B7, amount arm) ends: those players met 1.2 exercises a session. The schedule arm goes on. (c) A "15-minute"
  session takes about 19 minutes after (a). The planner now counts real seconds, and the default is 20 real minutes: 2.7
  exercises a session, modelled gain 0.237 against 0.199 today. At 15 real minutes it would be 0.178, slower than today. A stored
  length keeps its content and gets its true label: 10 becomes 15, 15 becomes 20, 20 becomes 25, 30 becomes 40. The card for
  returning players says so.
- **P6 Nobody waits a month.** An exercise that is on is due after 14 days without a training day and then takes the first free place
  after the lead, one due exercise a session. After two days away the session opens with a More exercise, else with the one that has
  waited longest of those already met; today it is always the one trained most.
- **P7 Challenge: Normal or Hard.** A standing switch, Normal by default. Hard plans at 0.65 in place of 0.72, easy trials every sixth in
  place of every fourth or fifth, never under 0.60. When fewer than half of the last 30 hard answers are right, the next set plays
  Normal and says so (by chance about 3 % of the time at 0.65). The text says what it does ("about 2 in 3 right, more answers at your
  limit") and claims nothing about learning: no study tested it for listening. The pooled export carries the setting.
- **P8 Conversation does not run out.** It has 121 scored talks (69 in the offline file), a talk heard once never counts again, and
  daily players use them up by day 25. Now: talks that count come first; a heard talk counts again after 28 days (R25) once
  two thirds of the stock were heard since; the next wait is 56 days, then it doubles. When none counts, the planner gives the place to
  another exercise unless Conversation is More, and then the set says once that it trains without moving the level. Recorded sentences
  of Strange voices follow the same waits. More talks are content for 1.4.

### S. Progress that can be seen and asked for
- **S1 Where the set went.** Results opens with what the set held, in everyday words with the unit behind it, and a staircase of the set's
  trials with a tick or a cross on each step; the score comes second and small. "Held" is the hardest step with at least three
  trials of which two of three were right. Short sets (Echo, Conversation, Seek) without such a step say where the set ended. A set
  that widened variety says so. The "Played:" line goes. There are two numbers and no third: what this set held, and the rungs shown.
- **S2 The first evening** ends on a list of the rungs shown, one line an exercise ("at least 8 m"). A careful "at least" was right in 94 to
  100 % of simulated first readings; a range would be a third of the scale wide (R22, section 7).
- **S3 The level moves on the first evening.** A rung counts as soon as the careful reading of the recent answers passes it once, on the
  99.5 % side (today: 98 % on two training days after a seven-day "measuring" week). Ladders get a rung at every step the app plays, and a
  harder rung carries the easier ones; venue masteries follow the same rule. The price, said openly: 1 of 48 simulated players
  held a rung their hearing does not support, by one step, against 0 of 76 today (R22, section 6). The level is the number of rungs
  shown. It says what a player has shown so far, so it also climbs while new things are tried, and the text says that. It never
  goes down. "Measuring" is gone from every screen. Personal bests keep their later start: made easier, they came to 13 to 50 % of the
  sessions of strong players who do not improve.
- **S4 Aim.** On any rung not yet shown where the engine expects at least 55 % right, also several steps up: a set at exactly that setting,
  16 trials (Echo and Conversation 10), one an exercise a day. It teaches and counts like any set. The rung counts when the same
  careful reading passes, and the result says how far it is. No second rule and no lower bar.
- **S5 Hear the difference.** Two buttons play one sentence at the player's first firm reading and at the newest rung shown. Offered only
  when the newest lies beyond the range of the first, so a player who did not move is not told that they did.
- **S6 Home in two screens.** Tonight's plan, Start, what waits, the level in one line, today's shared plays in one card, the rest as
  a compact list. No card explains a rule.
- **S7 Progress in two screens.** One exercise at a time: its ladders as marks (shown, next), Aim and Hear the difference beside
  them, charts and details folded. "How this is counted" behind a tap.
- **S9 One card for players with a record** after the update: the level counts finer steps now (8 may read 17, nothing was lost), session
  minutes are real, and there is a mix. Once.
- **S8 Venues say the whole rule,** and a player at the end of a line's dials can open it (measured for every kind of player).

### X. Your mix
- **X1 Off, On, More** for each exercise, on the Exercises screen (renamed "My mix"). More: one of them
  leads every second session, two take turns and lead two sessions in three; otherwise it weighs double. Two at a time. Off: never planned, never in the morning check, still one tap away by hand.
  At least two stay on. The mix changes how often an exercise comes, never how much it gets on its day.
- **X2 Goals that fill the switches:** Loud places (Crowd, Conversation), Far away (Far), Accents (Strange voices), Names and
  details (Echo, Conversation), Everything. A goal sets More and never Off.
- **X3 Tonight's plan on Home** before Start, as chips; a chip opens the exercise's switch, "Not tonight" and "How it works". What
  the chips show is what is played.
- **X4 A forecast** beside the switches: the next four sessions as boxes and one sentence, from dry runs of the real planner. With many
  exercises on and few sessions a week it says that fewer exercises come back sooner.
- **X5 One question on Home before the second session** ("What do you want most?"), skippable, never again.
- **X6 The rest of the app:** Focus, Path, Variety and Storm plan inside the mix; the weekly night out, the daily minute, Wild Night,
  yardsticks and the Lab stay the same for everyone; surprises open by any exercise of their family that is on; the season goal
  "four exercises" needs four on; a rest is never forced on a More exercise.
- **X7 The pooled export carries the mix** of each session, so that narrow and wide mixes can be compared on the Lab's checks.

### U. Easy to understand
The once-only pass for an existing tool, run on the finished parts P, S, X and N, so that its own steps change no difficulty.
- **U1 What stays hard, and what must be effortless.** No hint, no slower voice and no fewer answers is added to make a screen easier.

  | Exercise | Stays hard | Effortless |
  |---|---|---|
  | Crowd | hearing one voice through the others | which voice to follow, where to tap |
  | Far | hearing through distance, echo and noise | that the voice is far, what is asked |
  | Strange voices | understanding speech that is new to you | that the speech is odd on purpose |
  | Repair | filling in what was cut out | that something is missing, and where to answer |
  | Echo | keeping the message until the question comes | what the question asks |
  | Seek | finding a voice and following it | how to search and when it is over |
  | Voices | telling who speaks | the names and their buttons |
  | Conversation | following who said what | which speaker a question means |
  | Aim | the setting itself | which rung it is for |

- **U2 One name for each thing.** CLAUDE.md gets a list of the words players read and of the builders' words that never reach a screen
  (dial, posterior, bound, edge, probe, stage, sitting). Session, set, mix, More, rung, level, Aim, Challenge and morning check are used the same
  way everywhere; "More" names the switch and nothing else. The list is fixed before the screens are built.
- **U3 Play first.** At most 130 words and as few taps as today before the first own answer. The Lab's starting measurement, modes, the mix
  and Pace come after a first taste of the exercises.
- **U4 Back after two weeks or more away from the app:** each exercise shows its rule again before its first trial. An exercise that
  merely did not come up for two weeks does not.
- **U5 One way on.** Session done holds the result, new rungs and one button. Leaving takes no more taps than staying. Deleting, importing over a record
  and a check that counts once get one clear pause.
- **U6 The guide** starts with how to start and ends with what is new; every post says in one line what Earshot is.
- **U7 The check, twice** (before and after the fixes): a fresh player who starts from the post, and one who reads only the guide and answers ten
  questions. The Lab's instructions stay word for word. A test shows that the texts and screens of this pass deal the same trials
  as the commit before it. The final message names what was left alone on purpose and shows three screens before and after.

### B. From the backlog
C-07 and C-08 (surprise trials count as evidence where the words were clear; they no longer lower a held step), C-10 (render times
judged by a reference loop), C-12 (Trace boards given up at the start), C-13 (a set without internet plays with the packs that
are there), C-14 (Safari on a Mac), C-15 (a "best" needs answers behind it), C-17 (200 % text), C-18 (done), C-19 and C-20 (inside
S3 and S6). C-03 (Crowd's drift for players who do not improve) is measured again after P2 and repaired only if it grew.

## 4. Not in 1.3, and why
- **Callback** (details asked again at the end of a session): no source for its bet, three answers a session cannot show a change, and it
  would replay talks that P8 wants forgotten.
- **Tune in** (watch yourself lock on to a stranger within one set): with six words at each end of a set, a true rise of 15 points
  shows as no rise at all in four sets of ten. It needs a measure over many strangers first.
- **Two devices as two real sound sources, the player's own noise, recorded accents, a viewer for pooled files, a code that lets a
  friend hear your level:** good ideas, each a project of its own; 1.4.
- **A "too light?" button after sets:** P2, P3, P7 and S4 answer it without a question during play.

## 5. Order of work
| Step | What | Done when |
|---|---|---|
| M1 | Contracts, checked by a reviewer who did not write them | no contradiction left |
| M2 | Engine: P1 to P4, P7, P8, C-07, C-08, C-12 | checks 1 to 6 |
| M3 | Planner and mix: P5b, P5c, P6, X1, X3 (preview equals played), X4, Aim as a set | checks 9 to 12 |
| M4 | Game: S1 values, S3, S4 rule, S5 values, S8, C-15 | checks 7, 8, 13 |
| M5 | Screens: P5a, S1, S2, S4 to S7, S9, X1 to X5, C-13, C-14, C-17 | checks 14 and 15, screenshots |
| M6 | First playable as a private test build with playtest mode | sent with one line on what to try |
| M7 | Reviews on one frozen commit: engine and scoring by two models, claims, play-through, code, fresh players; one round of fixes; a check of the fixes | no serious finding left |
| M8 | Part U: the check, one round of fixes, a review of the changed texts, the check again | check 16; same trials as the commit before |
| M9 | Guide, README, post, picture, release files, checklist page | verification table; release gate |

## 6. Acceptance checks
Simulated with tests/sim/speed.mjs: five strengths of player, 16 each, daily for 14 days unless a row says "3 a week" (20-minute sessions
for 8 weeks). "Light" is a true chance of a right answer above 0.85, "too hard" below 0.60. The first column of numbers is 1.2.1.

| # | Check | 1.2.1 | 1.3 |
|---|---|---|---|
| 1 | Answers that teach: Seek's scenes; Conversation in the default mix, 3 a week | 0 %; to be measured | ≥ 90 %; ≥ 80 % |
| 2 | Players leaving the first stage in Echo and Conversation after 2 training days | 0 of 16 | 16 of 16 |
| 3 | Very good players: answers to Crowd's edge (exercise alone) | 696 | ≤ 150 |
| 4 | Weak players never at the edge within the fortnight: Conversation / Voices | 56 / 56 % | ≤ 35 / ≤ 35 % |
| 5 | Light answers in sessions 4 to 14: very good / expert | 47 / 70 % | ≤ 33 / ≤ 46 % |
| 6 | Weak players' too-hard answers: sessions 1 to 3; Crowd's first three days | 29 %; 11 % | ≤ 23 %; ≤ 16 % |
| 7 | First rung on day 1; an average player's level on day 8 | nobody; 0 | ≥ 3 in 4; ≥ 12 |
| 8 | Players holding an unsupported rung on day 60 and day 180, with and without a daily Aim | 0 of 76 | ≤ 5 %, none by more than one step |
| 9 | Third training day, 3 a week: Strange / Echo / Voices (median day) | 29 / 31 / 38 | ≤ 20 / ≤ 16 / ≤ 24 |
| 10 | Longest gap of an exercise that is on, 3 a week, 9 in 10 below: default; under one More | 21 to 44 days | ≤ 18; ≤ 30 days |
| 11 | Share of sessions, 3 a week: one More; each of two; Off | – | ≥ 60 %; ≥ 45 %; 0 |
| 12 | Home's plan equals the plan played, and asking for it changes nothing (1,000 random players) | – | always |
| 13 | Saves from 1.0, 1.1, 1.2.0 and 1.2.1: no field lost, no level lower, both directions of import and two tabs | – | holds |
| 14 | Height on 384 × 676, in px: Home; Progress; Results; Session done; My mix | 2,460 to 3,136; 6,500 to 10,800; to be measured | ≤ 1,500; ≤ 1,800; ≤ 1,000; ≤ 900; ≤ 1,400 |
| 15 | After a right answer the next sound starts within 1.3 s at 4× CPU throttling | 2 to 5 s | holds |
| 16 | Words and taps before the first own answer | about 130 words | ≤ 130 words, no more taps |
| 17 | Which venues open by day 60 for each strength; a player at the end of a line's dials can open it | to be measured | holds |

A check that fails is reported with its number. It is not lowered without a line in DECISIONS.md.

## 7. What could go wrong
- **A rating may now jump.** Bests and grades that never fall need their own rule (lesson of another tool of this project: lucky
  blocks set bests 20 to 30 levels too high). Every "never falls" number is simulated for players who do not improve and for
  lucky starts.
- **Strong and weak ends.** Each lever is measured at both ends of the range; a lever that costs weak players trials under 0.65
  does not ship as it is.
- **Players with a long record.** With the mix untouched and Normal pace, a save from 1.2.1 loads without loss, no level number
  falls, and the plan's exercise shares move only as P5 and P6 say.
- **Too much at once on the screens.** S6 and S7 take away more than the new parts add; page heights are part of the acceptance.
