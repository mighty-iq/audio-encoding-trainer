# PLAN v1.3 "No waiting, and your mix"

Status: DRAFT for the plan check (2026-12-30, times UTC). Research: docs/research/v1.3/R22-speed.md (measured on the real
engine), R23-pace-dose-choice.md, R24-choice-papers.md; the backlog docs/dev/PLAN-v1.3-backlog.md. 1.2.1 (Earshot as an app)
is finished and not live; it ships inside 1.3.

## 1. Concept
Earshot 1.2 waits where it need not. One exercise never adapts at all, some come once in two weeks, the headline dial of Crowd
stands at its end from the first evening, and the largest word on a new player's screen is "measuring" for a week. 1.3 removes
those waits. Every exercise finds the player's edge within its first sets and keeps moving. What moved is the first thing on
the screen after a set. And the player says what the mix is made of: what comes often, what comes, what stays out.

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
  held step stops at the average player's level, as today, or at the player's own start where that is harder. Very good players' light answers in
  sessions 4 to 14 fall from 47 to 35 %, weak players' too-hard answers in sessions 1 to 3 from 29 to 19 %.
- **P4 What opens, opens a week earlier.** Each stage of variety needs one training day in place of two, with a night between and the
  same check that the level holds and switching costs little (`gate1`); Strange voices starts with three families in its rotation in
  place of one (`fams`: the third arrives on day 12 in place of 29). The first-week rule for scene changes, moving voices and answer
  formats stays: shortening it changed nothing, because the level held on three training days is what binds.
- **P5 More of the day goes to answers.** (a) A third of a session is feedback and replays. After a fully right answer the next voice
  starts after 0.9 s in place of 2 to 5 s; a touch or a key holds the screen; "Wait for me" and trials with a surprise stay as they
  are. (b) Every exercise's day is 40 scored items (60 for the day's main one). The lot that gave half of all players 80 (B7, amount
  arm) ends: those players met 1.2 exercises a session, and Strange, Echo, Conversation and Voices never reached a third training day
  in 8 weeks. The schedule arm goes on. (c) The planner's seconds per trial are set to what a trial takes after (a).
- **P6 Nobody waits a month.** An exercise that is on is due after 14 days without a training day and then takes the next free place.
  After two days away the session opens with a More exercise, else with the one that has waited longest of those already met; today
  it is always the one trained most, so one session in three goes to Crowd or Far.
- **P7 Pace: Normal or Hard.** A standing switch, Normal by default. Hard plans at 0.65 in place of 0.72, easy trials every sixth in
  place of every fourth or fifth, never under 0.60. When fewer than 55 % of the last 20 edge answers are right, the next set plays
  Normal and says so. Two stops and no "easy" one: offered three, 40 to 44 % of learners chose easy and gained less (R24, Horn, online
  appendix). One true sentence on why harder can pay: said once, it moved the share choosing hard from 28 to 55 % (R24).
- **P8 Conversation does not run out** (`again`). It has 121 scored talks, a talk heard once never counts again, and daily players use
  them up by day 25. A talk last heard at least 21 days ago, with at least 60 others since, counts again (R25, a working rule; the
  pooled export can check it). Before that it trains without moving a level, as today, and the screen says so once. The same rule
  holds for the recorded sentences of Strange voices. More talks are content for 1.4.

### S. Progress that can be seen and asked for
- **S1 Where the set went.** Results opens with the level held on the dial the set pushed, in real units, and a staircase of the
  set's trials with a tick or a cross on each step; the score comes second and small. "Held" is the hardest step with at least
  three trials of which two of three were right. In an exercise's first sets the line reads "The set found your edge near …". A
  set that widened variety says so. The "Played:" line goes.
- **S2 A first reading on the first evening.** The end of session 1 gives a reading per exercise in real units with its range.
- **S3 The level moves on the first evening.** A rung counts as soon as the careful reading of the recent answers passes it once, on
  the 99 % side (today: the 98 % side on two training days after a seven-day "measuring" week). In simulation this gives a new
  player's first rungs on day 1 and leaves no more unsupported rungs than today's rule (R22, section 6). Ladders get a rung at every
  step the app plays, and a harder rung carries the easier ones of its dial; venue masteries follow the same rule. The level is the
  number of rungs shown: what a player handles, no claim of growth, never taken away. "Measuring" is gone from every screen.
  Personal bests keep their later start (50 answers after the first week): made easier, they came to 13 to 50 % of the sessions of
  strong players who do not improve (R22).
- **S4 Aim at the next rung.** On the next rung of any ladder and on Home: a set of 16 trials at exactly that setting. Its answers go
  into the same careful reading; the rung counts when the reading passes, and the result says how far it is. No second rule and
  no lower bar. Offered where the engine expects at least 55 % right, one per exercise a day.
- **S5 Hear the difference.** Two buttons play one sentence at the setting of the player's first sets and at the newest rung they have
  shown. Offered only when the two lie at least two rungs apart.
- **S6 Home in two screens.** Tonight's plan, Start, what waits, the level in one line, today's shared plays in one card, the rest as
  a compact list. No card explains a rule.
- **S7 Progress in two screens.** One exercise at a time: its ladders as marks (shown, next), Aim and Hear the difference beside
  them, charts and details folded. "How this is counted" behind a tap.
- **S8 Venues say the whole rule,** and a player at the end of a line's dials can open it (measured for every kind of player).

### X. Your mix
- **X1 Off, On, More** for each exercise, on the Exercises screen (renamed "My mix"). More: leads every second sitting with its full
  amount and weighs double otherwise, two at a time. Off: never planned, never in the morning check, still one tap away by hand.
  At least two stay on. The mix changes how often an exercise comes, never how much it gets on its day.
- **X2 Goals that fill the switches:** Loud places (Crowd, Conversation), Far away (Far), Accents (Strange voices), Names and
  details (Echo, Conversation), Everything. A goal sets More and never Off.
- **X3 Tonight's plan on Home** before Start, as chips; a chip opens the exercise's switch, "Not tonight" and "How it works". What
  the chips show is what is played.
- **X4 A forecast** beside the switches: the next four sittings as boxes and one sentence, from dry runs of the real planner.
- **X5 One question after the first session** ("What do you want most?"), skippable, never again.
- **X6 The rest of the app:** Focus, Path, Variety and Storm plan inside the mix; the weekly night out, the daily minute, Wild Night,
  yardsticks and the Lab stay the same for everyone; surprises open by any exercise of their family that is on; the season goal
  "four exercises" needs four on; a rest is never forced on a More exercise.
- **X7 The pooled export carries the mix** of each session, so that narrow and wide mixes can be compared on the Lab's checks.

### N. One new play
- **N1 Callback.** At the end of a sitting with Echo or Conversation: "Three from earlier." Details that were heard and never asked,
  minutes later, then the message again with its words. "Kept 2 of 3 after nine minutes." Its own count, never a level. The bet:
  knowing that a detail may come back changes how it is taken in. Untested for speech heard in noise (R23 has nothing on it).

### U. Easy to understand
The once-only pass for an existing tool, run on the finished parts P, S, X and N, so that its own steps change no difficulty.
- **U1 What stays hard, what must be effortless.** Hard, because it is the training: hearing the words through voices, distance, damage and
  odd speech; choosing whom to follow; keeping the message. Effortless: knowing whom to follow, what is asked, where to tap, what the
  result says, what comes next. No hint, no slower voice and no fewer answers is added to make a screen easier. A table by
  exercise goes into the contracts.
- **U2 One name for each thing.** CLAUDE.md gets a list of the words players read and of the builders' words that never reach a screen
  (dial, posterior, bound, edge trials, probe, stage). Mix, rung, level, Aim, Pace and tonight's plan are used the same way everywhere.
- **U3 Play first.** At most 130 words and as few taps as today before the first own answer. The Lab's starting measurement, modes, the mix
  and Pace come after a first taste of the exercises.
- **U4 Back after two weeks or more:** an exercise shows its rule again before its first trial.
- **U5 One way on.** Session done ends on the result and one button. Leaving takes no more taps than staying. Deleting, importing over a record
  and a check that counts once get one clear pause.
- **U6 The guide** starts with how to start and ends with what is new; every post says in one line what Earshot is.
- **U7 The check, twice** (before and after the fixes): a fresh player who starts from the post, and one who reads only the guide and answers ten
  questions. The Lab's instructions stay word for word. A test shows that the texts and screens of this pass deal the same trials
  as the commit before it.

### B. From the backlog
C-07 and C-08 (surprise trials count as evidence where the words were clear; they no longer lower a held step), C-10 (render times
judged by a reference loop), C-12 (Trace boards given up at the start), C-13 (a set without internet plays with the packs that
are there), C-14 (Safari on a Mac), C-15 (a "best" needs answers behind it), C-17 (200 % text), C-18 (done), C-19 and C-20 (inside
S3 and S6). C-03 (Crowd's drift for players who do not improve) is measured again after P2 and repaired only if it grew.

## 4. Not in 1.3, and why
- **Tune in** (watch yourself lock on to a stranger within one set): with six words at each end of a set, a true rise of 15 points
  shows as no rise at all in four sets of ten. It needs a measure over many strangers first.
- **Two devices as two real sound sources, the player's own noise, recorded accents, a viewer for pooled files, a code that lets a
  friend hear your level:** good ideas, each a project of its own; 1.4.
- **A "too light?" button after sets:** P2, P3, P7 and S4 answer it without a question during play.

## 5. Order of work
| Step | What | Done when |
|---|---|---|
| M1 | Contracts for engine, planner, game and screens, checked by a reviewer who did not write them | no contradiction left |
| M2 | Engine: P1 to P4, P7, P8, C-07, C-08 | acceptance 1 to 4 on the simulation |
| M3 | Planner: P5b, P6, X1, X3 (preview equals played), X4, S4 as a set | acceptance 6 and 7 |
| M4 | Game: S1 and S2 values, S3, S4 rule, S5 values, S8, C-12, C-15 | acceptance 5 |
| M5 | Screens: P5a, S1, S2, S4 to S7, X1 to X5, N1, C-13, C-14, C-17 | screenshots on phone and desktop; browser suites |
| M6 | First playable as a private test build with playtest mode | sent with one line on what to try |
| M7 | Reviews: engine and scoring twice (two models, one frozen commit), claims, play-through, code, fresh players; one round of fixes; a check of the fixes | no serious finding left |
| M8 | Part U: check, one round of fixes, a review of the changed texts against the code, check again | words and taps before and after in the table; same trials as the commit before |
| M9 | Guide, README, post, picture, release files, checklist page | verification table; release gate |

## 6. Acceptance checks
Simulated with tests/sim/speed.mjs: five strengths of player, 16 each, the same players and answers as 1.2.1 (R22). "3 a week" is three
15-minute sessions a week for 8 weeks. "Light" is a true chance of a right answer above 0.85, "too hard" below 0.60.

| # | Check | 1.2.1 | 1.3 |
|---|---|---|---|
| 1 | Answers that teach: Seek's scenes; Conversation alone, days 15 to 28 | 0 %; 0 % | ≥ 90 %; ≥ 35 % |
| 2 | Players leaving the first stage in Echo and Conversation after 2 training days | 0 of 16 | 16 of 16 |
| 3 | Very good players, 3 a week, at the edge of Crowd / Repair (median day) | 50 / 22 | ≤ 12 / ≤ 10 |
| 4 | The same players never at the edge of Echo / Conversation / Voices in 8 weeks | 94 / 81 / 81 % | ≤ 50 / ≤ 50 / ≤ 40 % |
| 5 | Light answers in sessions 4 to 10: good / very good / expert | 26 / 49 / 70 % | ≤ 18 / ≤ 32 / ≤ 48 % |
| 6 | Weak players: too-hard answers in sessions 1 to 3; day at Crowd's edge | 30 %; day 1 to 8 | not above 1.2.1 |
| 7 | First rung; level on day 8 for an average player who trains daily | day 9; 0 | day 1 for 3 in 4; ≥ 8 |
| 8 | Players holding a rung their hearing does not support, day 60, players who do not improve | 0 % | ≤ 5 %, none by more than one step |
| 9 | Third training day, 3 a week: Strange / Echo / Voices (median day) | 29 / 31 / 38 | ≤ 20 / ≤ 24 / ≤ 26 |
| 10 | Longest gap between training days of an exercise that is on, 3 a week, 9 in 10 below | 9 to 44 days | ≤ 16 days |
| 11 | One More: share of its sessions; two Mores: each; Off | – | ≥ 60 %; ≥ 40 %; 0 |
| 12 | Home's plan equals the plan played, and asking for it changes nothing (1,000 random players) | – | always |
| 13 | A save from 1.2.1: no field lost, no level number lower, both directions of import and two tabs | – | holds |
| 14 | On a 384 × 676 screen: Home, Progress (px) | 2,460 to 3,136; 6,500 to 10,800 | ≤ 1,500; ≤ 1,800 |
| 16 | Words and taps before the first own answer | about 130 words | ≤ 130 words, no more taps |
| 15 | After a right answer the next sound starts within 1.3 s at 4× CPU throttling | 2 to 5 s | holds |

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
