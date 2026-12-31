# R22 — Where a player waits for progress (speed study for 1.3)

Written 2026-12-31 (UTC). Question: in which exercise does a player wait for progress, for how long, and which rule in the code makes them wait? Basis: the engine and game of 1.2.1 (commit 39c04ea)
with simulated players; nobody real was measured. Method and limits: §8. To repeat it: `node tests/sim/speed.mjs`. "At the edge" means: two sets in a row whose edge trials the player would get right
66–78 % of the time. Day 1 is the first day.

## 1. What the measurement says
1. **Seek's search never adapts, for anybody.** A normal Seek set opens the engine with two scenes, the first two answers of any set are warm-ups, and a warm-up moves nothing. 0 of 80 scenes moved a
   threshold; seen in the running app too. Present since 1.1.
2. **Conversation stops teaching after about 150 answers.** Its 121 conversations are then all heard, and an answer that memory could give moves nothing, for good. Daily players get there around day
   25 (80 of 80), three-a-week players 18 of 80 in 8 weeks.
3. **Echo, Conversation and Voices do not find a strong player.** At three sessions a week, after 8 weeks, 63 / 44 / 13 % of good, 94 / 81 / 81 % of very good and all expert players were never at
   their edge there. They come back every 7–34 days, one dial learns at a time, and each dial starts at the average player.
4. **Crowd has no hard end.** Its pushed dial stands at its last step in 72 % (weak) to 100 % (expert) of the edge trials of the first two weeks. A very good player needs 600 answers to reach the
   edge, an expert mostly never does.
5. **Strong players play light for weeks.** Answers they would get right more than 85 % of the time: very good 69 % of the first session, 49 % of sessions 4–10, 35 % of sessions 11–30; expert 87 / 70
   / 54 %. Average players: 12 / 8 / 4 %.
6. **Weak players wait the other way round:** about 30 % of their answers in sessions 1–3 are below 0.60, and Conversation stays too hard for 63 % of them for 8 weeks.
7. **For a week the app has nothing to say.** Per exercise the first number comes on day 8, the first rung on day 9–12, no best in sessions 1–10 of daily play. In sessions 1–3 a player sees new voices
   and, in one of four, a new place.
8. **The mix decides as much as the dials.** Players whose other exercises get 80 answers a day meet 1.2 exercises a session; Strange, Echo, Conversation and Voices then get no third training day
   within 8 weeks.
9. **What pays:** starting a new exercise near the player's own standing (`share`, with `first`), a second dial in Crowd (`stack`), one amount of 40 (`amt40`), and rungs without a week and with one
   pass. **What does not:** drawing the longest-waiting exercise more often, readier estimates, a shorter first week. Prices are in §5 and §6.

## 2. The waits in numbers
### 2.1 Answers before play sits at the edge, and the day (three a week, 15 minutes; median of 16 players who do not improve; % = never within 8 weeks)
| Exercise | weak | average | good | very good | expert |
|---|---|---|---|---|---|
| Crowd | 24, day 1, 13 % too hard | 48, day 8, 6 % | 204, day 22, 19 % | 600, day 50, 44 % | never (69 %) |
| Far | 60, day 8 | 0, day 1 | 0, day 1 | 46, day 8, 13 % | 696, day 52, 44 % |
| Strange | 26, day 17, 19 % too hard | 0, day 1 | 20, day 3, 13 % | 40, day 26, 13 % | 146, day 45, 25 % |
| Repair | 110, day 24, 19 % too hard | 0, day 3, 6 % too hard | 0, day 3 | 66, day 22, 25 % | never (63 %) |
| Echo | 30, day 19, 25 % too hard | 0, day 3 | never (63 %) | never (94 %) | never (100 %) |
| Conversation | never (63 %, too hard) | 0, day 3, 6 % | 50, day 52, 44 % | never (81 %) | never (100 %) |
| Voices | 66, day 12, 31 % too hard | 0, day 5, 6 % too hard | 66, day 19, 13 % | never (81 %) | never (100 %) |

Seek's search: never, for all. Every day instead: very good players reach Crowd's edge on day 27 (6 % never), Repair's on day 11, Voices' on day 36 (19 %), Echo's (69 %) and Conversation's (63 %)
mostly never; experts never reach Echo's and Conversation's (100 %), and Voices' not in 56 % of cases.
### 2.2 Light answers: share above 0.85 / above 0.90 / mean true chance on edge trials (0.72 is the plan)
| Player (three a week) | session 1 | 1–3 | 4–10 | 11–30 |
|---|---|---|---|---|
| weak | 1 / 0 % / 0.63 | 0 / 0 % / 0.61 | 1 / 0 % / 0.67 | 1 / 0 % / 0.67 |
| average | 12 / 2 % / 0.75 | 7 / 1 % / 0.73 | 8 / 1 % / 0.74 | 4 / 1 % / 0.74 |
| good | 39 / 8 % / 0.81 | 30 / 5 % / 0.80 | 26 / 5 % / 0.78 | 16 / 2 % / 0.78 |
| very good | 69 / 27 % / 0.86 | 63 / 18 % / 0.85 | 49 / 15 % / 0.82 | 35 / 7 % / 0.81 |
| expert | 87 / 59 % / 0.90 | 86 / 46 % / 0.89 | 70 / 34 % / 0.86 | 54 / 17 % / 0.83 |

**Players who improve run away from the dials.** Daily play, an average player who gains 1.5 logits a dial, two thirds of it within 200 answers: light answers 9 % in sessions 1–3, 25 % in 4–10, 41 %
in 11–30, mean chance on edge trials 0.81; a good one 34 / 46 / 61 %. Dials with 30 or more answers follow (0.16 logits behind after four weeks); dials with 5–30 lie 0.40 behind, dials with fewer
0.66. So the lag sits in the dials that rest, and an estimate that moves faster (`drift`) does not help.
### 2.3 How often an exercise comes (15 minutes; arm = the seeded amount of the other exercises)
| Exercise | 3 a week, 40 arm: days between (median, 9 in 10 below) | answers a week, that teach | day of the 2nd, 3rd day | 80 arm: days between | answers a week, that teach | day of the 2nd, 3rd day |
|---|---|---|---|---|---|---|
| Crowd | 5, 9 | 81, 71 | 10, 15 | 7, 16 | 87, 76 | 8, 15 |
| Far | 5, 9 | 70, 59 | 8, 15 | 7, 14 | 73, 62 | 8, 15 |
| Strange | 9, 16 | 30, 24 | 8, 19 | 16, 39 | 12, 9 | 19, never |
| Repair | 10, 21 | 31, 28 | 17, 26 | 14, 28 | 27, 25 | 17, 33 |
| Echo | 7, 19 | 18, 11 | 12, 19 | 21, 44 | 11, 7 | 24, never |
| Conversation | 12, 16 | 13, 7 | 15, 22 | 34, 42 | 7, 4 | 38, never |
| Voices | 11, 21 | 26, 22 | 15, 29 | 14, 30 | 15, 13 | 19, never |
| Seek | 21, 35 | 4, 0 | 31, never | 14, 28 | 6, 0 | 19, 54 |

Exercises a session: 2.0 and 1.2 (daily play 1.9 and 1.1). Scored answers a session: 87 and 75; about 4 a minute. Of a session's time 35 % is sound, 20 % answering, 33 % feedback and replays, 3 %
listen-only, 3–4 % checks, 4 % between sets, 2 % tutorials. Of the scored answers 12 % are warm-ups, 18 % anchors, 7 % reviews, 2 % re-tests, 60 % edge trials; 83–85 % move a threshold (in %: Crowd
87, Repair 90, Voices 87, Far 84, Strange 81, Echo 62, Conversation 57, Seek 0). A 15-minute session takes 20–22 minutes in this time model, the first one 25: the planner counts too few seconds for
most exercises (below; answer times are assumed).

**Seconds an answer takes** (average player; model: `--next 0.9` starts the next voice 0.9 s after a fully right answer; Strange keeps its replay after right answers; Seek's boards and scenes are
assumed, 40 s a slot, and unchanged):

| | Crowd | Far | Strange | Repair | Echo | Conversation | Voices | Seek |
|---|---|---|---|---|---|---|---|---|
| planner today | 7 | 9 | 9 | 8 | 18 | 20 | 8 | 45 |
| real today | 12.0 | 15.7 | 12.9 | 10.6 | 13.0 | 25.2 | 9.4 | 40 |
| real, next voice after 0.9 s | 10.4 | 13.3 | 11.8 | 9.0 | 11.2 | 22.9 | 7.6 | 40 |

**What the planner fits with real seconds** (`amt40`, `realsec`, average players who improve, three a week, 6 weeks, 16 players):

| Planner, minutes, main exercise | real minutes | answers, exercises a session | third training day: Strange / Repair / Echo / Conv. / Voices | modelled gain |
|---|---|---|---|---|
| today's seconds, 15, 60; next voice as today | 21.3 | 84, 2.05 | 19 / 26 / 22 / 31 / 24 | 0.220 |
| the same with the quick next voice | 18.7 | the same | the same | 0.220 |
| real seconds, 15, 60 | 15.7 | 74, 2.17 | 31 / 22 / 17 / 24 / 19 | 0.179 |
| real seconds, 15, 40 | 15.5 | 73, 2.16 | 31 / 22 / 17 / 24 / 19 | 0.178 |
| real seconds, 20, 60 | 21.2 | 92, 2.69 | 17 / 22 / 10 / 19 / 22 | 0.222 |
| real seconds, 20, 40 | 21.3 | 91, 2.70 | 17 / 22 / 10 / 19 / 22 | 0.237 |

The quick next voice saves 2.6 minutes a session. An honest clock takes more away than that: at 15 real minutes the modelled gain falls by a fifth (−0.041 ± 0.005, less for all 16 players), and it is
even below today's plan with its 80 arm (0.199, at 20 real minutes). Twenty real minutes bring it back. 60 or 40 for the main exercise makes no difference at 15 minutes (−0.001 ± 0.001); at 20 minutes
40 gives 0.015 ± 0.004 more, in Echo, Conversation and Voices. The runs used a first measurement on 6 players (within 0.8 s of the row above); build with that row.
### 2.4 What opens (median day; share of players within 8 weeks)
| | three a week | daily |
|---|---|---|
| Crowd leaves single-condition sets / mixes freely | 10 (95 %) / 29 (91 %) | 6 / 16 |
| Far / Repair / Strange / Voices mix freely | 24 (93 %) / 50 (56 %) / 40 (70 %) / never (26 %) | 15 / 21 / 13 / 37 (85 %) |
| Echo, Conversation leave single-condition sets / mix freely | only in the serial-first arm or with 80 a day / never (6 %, 0 %) | 13, 18 (75 %) / never (35 %, 6 %) |
| A first scene change in Far / Crowd / Echo / Conversation | 17 / 22 / 40 (68 %) / 54 (50 %) | 13 / 14 / 16 / 22 |
| Six options in Far, Crowd / typed answers in Echo | 17 / 38 (70 %) | 12–13 / 14 |
| Strange's third family / muffled, uneven / whisper / robot | 31 (66 %) / never (34–39 %) / never (9 %) / never (0 %) | 11 / 18–25 / 29 (77 %) / 41 (69 %) |

Path, three a week, steps passed after 8 weeks: Crowd 22 of 28 for an average player (very good 27), Far 12 of 28 (20), Strange 6 of 41 (14), Repair 8 of 18 (12), Echo 6 of 15 (8), Voices 8 of 19 (8),
Seek 0 of 15 (0, the same fault). A very good player meets 65 % light answers.
### 2.5 What the app shows (daily play)
| Player | first number, first rung | level on day 7 / 14 / 28 / 56 | sessions with a best: 1–10 / 11–30 / 31–56 | any sign in sessions 1–3 |
|---|---|---|---|---|
| weak | day 8, 12 | 0 / 1 / 2 / 3 | 0 / 1 / 1 % | 8 % |
| average | day 8, 9 | 0 / 6 / 12 / 15 | 0 / 4 / 6 % | 17 % |
| good | day 8, 9 | 0 / 10 / 22 / 26 | 0 / 4 / 8 % | 29 % |
| very good | day 8, 9 | 0 / 15 / 29 / 39 | 0 / 5 / 12 % | 29 % |
| expert | day 8, 9 | 0 / 18 / 34 / 47 | 0 / 7 / 13 % | 33 % |

At three sessions a week the level reads 0 / 1 / 5 / 7 for an average and 0 / 5 / 13 / 18 for a very good player. "Any sign" is a rung, a best, an "up" line, a first or a new place; in sessions 1–3 it
was always a new place. No counted rung was beyond a player's true threshold (0 of 2,071 on day 56): the rule is stricter than its own limit (≤ 5 % of players), so there is room.

## 3. The rules that make a player wait
| Rule | Where | The wait it makes | Why it is there | What goes wrong without it |
|---|---|---|---|---|
| The first two answers of every set are warm-ups and move nothing | js/engine/controller.js:324, js/engine/learner.js:471 | Seek: all of it; 31 % of Conversation's answers, 21 % of Echo's, 9–17 % elsewhere | the ear settles before the level is judged (CONTRACTS.md) | shorter warm-ups in short sets: nothing measurable |
| The first three answers of a new condition move nothing | js/engine/learner.js:458 | up to 3 of 10 answers in Echo and Conversation | rapid adaptation to a new condition (R2) | not tested |
| An answer that memory could give moves nothing; a heard conversation counts as heard for ever | js/engine/learner.js:437, js/engine/items/conversation-pick.js:264 | Conversation stops after about 150 answers | memory must not answer (ruling R14) | answers from memory would lift the level |
| A stage day needs 40 answers, counted in trials | js/engine/stage.js:31, :291 | with 40 items a day Echo (2 a trial) and Conversation (2) never leave single-condition sets, Seek (3) never at all | two days of 40 before conditions mix (plan 1.1 B2) | mixing before a cue is known |
| With headphones Crowd trains only direction until two such days are over | js/engine/stage.js:223 | 190 answers for an average, 860 for a very good player | separation as a fine cue (Nahum 2010) | direction is met among other dials |
| On an exercise's first two days a held step stops at the average player's level | js/engine/controller.js:553, :587 | two training days, about a week at three sessions | beginners met near-twin voices in their first set | weak players' hard answers 29 → 33 % in sessions 1–3 |
| One dial is pushed, the others wait at a comfortable step | js/engine/controller.js (decideRun) | no edge in Crowd at all for 31 % of good, 81 % of very good players and every expert | an answer can teach only one threshold | see `stack`, §4 |
| Crowd ends at 0 dB; at most two other voices while places switch | js/engine/dials.js:283, js/engine/scene.js:65, :246 | the same players | below 0 dB "follow the quietest voice" wins 86–100 % (ruling R4); no adaptation with four talkers (Brungart & Simpson 2007) | 0 dB must stay; a third voice: §4 |
| Every dial starts at the average player, whatever the other dials say | js/engine/learner.js:232 | each exercise finds the player anew: 40–230 answers for a very good player | independent thresholds | see `share`, §5 |
| A day's amount: 60 answers for the edge exercise, 40 or 80 for the others; another exercise joins only when its whole amount fits | js/engine/dose.js:24, :31, js/engine/planner.js:235 | the 80 arm: 1.2 exercises a session | below a daily amount tone and accent training gained nothing (Wright & Sabin 2007, Wright 2010, 2015); the number is a working rule here | thin practice of everything (R23) |
| What has waited longest weighs 1 + days/4 | js/engine/planner.js:229, :282 | gaps up to 21–44 days | variety by chance | see `longest`, §5 |
| After two days away the session opens with the exercise trained most | js/engine/planner.js:91–101, :205 | at three sessions a week one in three belongs to Crowd or Far | how much was kept is re-tested | the re-test lands elsewhere |
| Scene changes, moving voices and answer formats wait for the first week and a level held on 2–3 days | js/engine/stage.js:32, :240, js/engine/answers.js:43 | §2.4 | variety costs beginners most (R9, R20) | see `open3`, §5 |
| Variety widens by 0.1 a training day; Strange meets one more family per 0.2 | js/engine/stage.js:32, js/engine/controller.js:183 | whisper, robot, uneven and muffled speech stay where they started | few conditions first | see `broad`, `fams`, §5 |
| A measuring week per exercise | js/game/marks.js:33 (measureDays) | first number on day 8, anew for every exercise | in 1.0 non-learners got a best in 67–98 % of sessions (plan 1.1 C3) | no unsupported rung: §6 |
| A rung counts on its second day, on mostly new answers, read on the 98 % side of the last 150 | js/game/marks.js:33, js/game/window.js:24 | one to three more weeks after a first pass | ≤ 5 % of players may hold an unsupported rung (ruling R16) | §6 |
| A best needs 2 dB or a whole level on the set's main dial, after 50 answers past the week | js/game/marks.js:33–34 | none in sessions 1–10 of daily play, 1–13 % later | ≤ 10 % of a non-learner's sessions (C3) | §6 |

## 4. Six faults and the smallest repair of each
16 simulated players a cell, the exercise alone and daily, unless the row says otherwise. Names in code type are the levers of tests/sim/speed.mjs.

| Fault | Smallest repair | Before → after |
|---|---|---|
| Seek's search never adapts | warm-ups follow the set's length: none below 8 trials, one below 16 (js/engine/controller.js:324; js/engine/flow.js:43 passes the length): `short` | scenes that teach 0 → 97 %. Very good players find 0.89 → 0.89 of the calls before, 0.87 → 0.81 after, in 14 Seek days; their gap on the voice's level 1.6 logits for ever → 0.3 after 7 days; weak players' −1.4 → −0.1 |
| Conversation runs out | a heard conversation counts as new again once 90 others were heard since (js/engine/items/conversation-pick.js:264, js/engine/items/conversation.js:171): `again` | answers that teach on days 1–3 / 4–7 / 8–14 / 15–28 of Conversation alone: 73 / 9 / 0 / 0 % → 67 / 48 / 39 / 46 %; very good players' light answers in days 15–28 21 → 4 % (12 players each). Whether 90 others are enough to forget one is a guess |
| Stage days counted in trials | count items as js/engine/dose.js does (js/engine/stage.js:291): `items` | 40 arm: 0 of 16 → 16 of 16 leave single-condition sets after 2 training days, in Echo and in Conversation; Echo then mixes freely in 16 of 16 within 28 days. Seek needs its Trace boards counted too: its two scenes a set never add up to 40 items |
| Crowd in headphones trains direction only | drop the hold (js/engine/stage.js:223): `hpfree` | answers to the edge 192 → 24 (average), 864 → 720 (very good); with `nocap`, `stack` and `voices3` 0 and 96 |
| Crowd has no hard end | when the pushed dial stands at its last step and the plan is still easy, push the next dial past comfort, the easiest first (about 15 lines in js/engine/controller.js decideRun): `stack`; a third other voice while places switch (js/engine/scene.js:65): `voices3` | very good 696 → 120 (`stack`) → 96 (both), never within 10 days 38 → 19 → 0 %, light answers 57 → 37 → 32 %. Expert never 75 → 69 → 63 %, light 84 → 66 → 52 %. Average unchanged at its edge (0.73 → 0.71); answers below 0.60 stay at 0–1 % |
| Nothing to see for a week | measureDays 0 (js/game/marks.js:33); for a rung on the first day also one pass on the 99 % side | first rung day 9 → 5 → 1; players with an unsupported rung on day 60 0 → 0 → 3 %: §6 |

## 5. Levers: what a change buys and what it costs
First 14 days, daily, 16 players a cell, the same players and answers. Light: share of answers above 0.85. Never: players not at their edge within the fortnight.

| Lever | Very good: light in sessions 1–3, 4–14 | never: Crowd / Far / Repair / Echo / Conv. / Voices, % | Weak: answers below 0.60 in sessions 1–3, 4–14 | never, the same order, % |
|---|---|---|---|---|
| none | 61 %, 47 % | 88 / 6 / 50 / 100 / 94 / 81 | 29 %, 13 % | 25 / 0 / 44 / 31 / 56 / 56 |
| `share`: an unmet dial starts from the player's standing on the dials already met (0.7 of it, shrunk by how sure that is; js/engine/learner.js:232) | 53 %, 37 % | 88 / 0 / 25 / 50 / 81 / 44 | 20 %, 10 % | 19 / 0 / 31 / 25 / 25 / 31 |
| `first`: while an exercise's edge answers have all been right, its estimates keep a wide spread (js/engine/learner.js:513) | 60 %, 44 % | 88 / 0 / 38 / 88 / 88 / 56 | 28 %, 12 % | 25 / 0 / 31 / 31 / 56 / 56 |
| `share` + `first` | 54 %, 35 % | 81 / 0 / 25 / 44 / 44 / 38 | 19 %, 9 % | 25 / 0 / 19 / 13 / 25 / 19 |
| `nocap` + `heldup`: no cap on days 1–2, held steps also go up inside a set | 58 %, 46 % | 81 / 6 / 56 / 100 / 94 / 81 | 33 %, 13 % | 38 / 0 / 38 / 31 / 50 / 56 |

- **`share` pays most** and costs nothing that shows here: for uneven players (each dial its own standing, spread 1 SD) the gap of the dials not met yet stays the same (0.45 logits with and without),
  as do light and hard answers. The first exercise of the first day gets nothing from it.
- **`first` helps a little, and with `share` more. `quick` (bigger steps when ten edge answers are far off the plan), `short` outside Seek and `heldup` do not pay.** `nocap` alone costs weak players a
  few hard answers (29 → 33 %) and gains the strong ones little; with `share` it can move to the player's own estimate (`capown`, below).
- **A readier estimate does not follow a fast improver better:** `drift` (scale 3 instead of 1.5) leaves 42 % light answers in place of 41 %. Letting the other measured dials of an exercise move with
  the pushed one by 0.3 of its change (`spill`) gives 38 % (14 players; its noise for players who do not improve was not measured).

**How often an exercise comes** (average players who improve, three sessions a week, 6 weeks, 16 players):

| Change | exercises a session | day of the third training day: Strange / Repair / Echo / Conv. / Voices | modelled gain, logits a dial |
|---|---|---|---|
| none (15 minutes) | 1.67 | 29 / 31 / 31 / 33 / 38 | 0.199 |
| `amt40`: 40 a day for everyone, no 80 arm | 2.05 | 19 / 26 / 22 / 31 / 24 | 0.220 |
| `longest`: weight 1 + (days/3)² | 1.66 | 26 / 31 / 29 / 33 / never | 0.196 |
| 10 minutes a session | 1.28 | never outside Crowd and Far | 0.133 |
| 20 minutes a session | 2.38 | 10 / 26 / 26 / 29 / 29 | 0.279 |
| a mix of three only: Crowd, Echo, Conversation | 1.50 | Crowd 8 (15 with all eight), Echo 17 (31), Conversation 12 (33) | in the three 0.81 / 0.23 / 0.20, with all eight 0.47 / 0.08 / 0.05 |

`amt40` ends the seeded 40/80 test (js/engine/dose.js:31), whose answer would need pooled exports. The gain is a model's, so read the order, not the size. **What opens** (same players): one training
day a stage (`gate1`) lets conditions mix a week earlier (Crowd day 29 → 22, Far 24 → 17, Strange 33 → 19); three Strange families from the start (`fams`) bring the third on day 12 instead of 29.
Shortening the first week to 3 days (`open3`) changes nothing at three sessions a week: the level held on three training days is what binds. None of these has a cost here because the model gives
mixing neither a price nor a worth.

**Together.** The plan's package: `share`, `first`, `short`, `stack`, `hpfree`, `items`, `again`, `amt40`, `gate1`, `fams`, and the early cap moved up to the player's own estimate where that is harder
(`capown`); no third voice. 14 days, daily, 16 players a cell:

| | very good, today → package | expert | weak |
|---|---|---|---|
| light in sessions 1–3; 4–14 (weak: below 0.60) | 61 → 43 %; 47 → 30 % | 86 → 65 %; 70 → 43 % | 29 → 21 %; 13 → 10 % |
| never at the edge: Crowd / Far / Repair | 88 / 6 / 50 → 25 / 13 / 19 % | 88 / 81 / 94 → 88 / 38 / 50 % | 25 / 0 / 44 → 19 / 6 / 19 % |
| Echo / Conversation / Voices | 100 / 94 / 81 → 44 / 31 / 38 % | 100 / 100 / 100 → 69 / 69 / 88 % | 31 / 56 / 56 → 19 / 19 / 19 % |

- **Its price: Crowd's first three days get harder for weak players.** Answers below 0.60 there: 11 % today, 23 % with the package. The same package with `voices3` in place of the cap and the opening
  levers gives 42 %, so the third voice is rightly left out. Over all exercises weak players still meet fewer such answers. Crowd stays out of reach for experts: its end at 0 dB is a rule, not a pace.
- The plan's package was not run at three a week; an earlier one was (`nocap`, `voices3`; no `first`, `capown`, `gate1`, `fams`; 4 players a kind): Crowd's edge on day 8 instead of 38 (very good),
  light answers in sessions 4–10 good 21 → 14 %, very good 51 → 29 %, expert 71 → 44 %.

## 6. The rule by which a rung counts
Level (median) on day 3 / 8 / 15 / 30 / 60, daily play, 60 players who do not improve (12 of each strength) and 16 who do. Every rule is scored on the same training. Unsupported: the player's true
threshold does not reach the rung. Finer ladder: a rung at every step the app plays (203 on the dials instead of 103), an easier rung counting with a harder one.

| Rule | weak | average | good | very good | expert | average, improving | very good, improving | days with a new rung: 1–7 / 8–14 / 15–30 / 31–60 | unsupported on day 60 |
|---|---|---|---|---|---|---|---|---|---|
| today: a week, two passes, 98 % side, last 150 | 0 / 0 / 1 / 3 / 3 | 0 / 0 / 8 / 13 / 16 | 0 / 0 / 9 / 23 / 27 | 0 / 0 / 16 / 31 / 40 | 0 / 0 / 19 / 37 / 48 | 0 / 0 / 6 / 15 / 21 | 0 / 0 / 16 / 33 / 44 | 0.0 / 3.1 / 5.3 / 3.8 | 0 of 76 players, 0 of 2119 rungs |
| no week | 0 / 1 / 2 / 4 / 5 | 0 / 4 / 10 / 15 / 18 | 0 / 6 / 13 / 23 / 29 | 0 / 10 / 20 / 32 / 40 | 0 / 11 / 23 / 38 / 48 | 0 / 5 / 9 / 16 / 23 | 0 / 11 / 20 / 35 / 44 | 2.0 / 3.4 / 4.9 / 3.8 | 0 of 76 players, 0 of 2191 rungs |
| no week, one pass, 99 % | 2 / 3 / 4 / 5 / 7 | 4 / 9 / 16 / 19 / 23 | 6 / 15 / 24 / 31 / 36 | 7 / 22 / 34 / 44 / 50 | 8 / 24 / 38 / 51 / 60 | 4 / 11 / 19 / 22 / 28 | 7 / 23 / 38 / 48 / 57 | 4.8 / 4.3 / 4.2 / 3.9 | 2 of 76 players, 2 of 2726 rungs (0 by more than a step) |
| no week, one pass, 99.5 % (48 players) | 2 / 2 / 3 / 3 / 4 | 3 / 8 / 14 / 17 / 20 | 5 / 14 / 21 / 27 / 32 | 7 / 21 / 31 / 40 / 47 | 8 / 23 / 38 / 49 / 57 | 5 / 10 / 16 / 18 / 24 | 8 / 22 / 35 / 44 / 51 | 4.8 / 4.1 / 4.5 / 3.5 | 1 of 48 players, 1 of 1571 rungs (0 by more than a step) |
| finer ladder, no week | 0 / 4 / 8 / 12 / 15 | 0 / 8 / 21 / 29 / 38 | 0 / 12 / 27 / 42 / 52 | 0 / 21 / 37 / 55 / 69 | 0 / 20 / 41 / 65 / 82 | 0 / 10 / 20 / 31 / 43 | 0 / 19 / 37 / 61 / 78 | 2.5 / 3.7 / 5.9 / 5.0 | 0 of 76 players, 0 of 4040 rungs |
| finer ladder, no week, one pass, 99 % | 4 / 9 / 13 / 15 / 17 | 9 / 19 / 32 / 38 / 43 | 11 / 28 / 43 / 54 / 63 | 15 / 41 / 58 / 73 / 85 | 17 / 41 / 66 / 87 / 104 | 8 / 22 / 35 / 40 / 49 | 13 / 39 / 64 / 80 / 96 | 5.6 / 5.0 / 5.3 / 5.3 | 3 of 76 players, 3 of 4826 rungs (0 by more than a step) |
| finer ladder, no week, one pass, 99.5 % (48 players) | 4 / 8 / 11 / 13 / 14 | 10 / 18 / 28 / 35 / 38 | 11 / 28 / 40 / 50 / 59 | 16 / 38 / 52 / 68 / 79 | 17 / 42 / 61 / 83 / 98 | 12 / 22 / 31 / 36 / 45 | 17 / 39 / 59 / 72 / 86 | 5.5 / 4.8 / 5.4 / 5.2 | 1 of 48 players, 1 of 2804 rungs (0 by more than a step) |

- **The week can go at no risk:** first rung on day 5 instead of 9, nothing unsupported. Measuring until the third training day buys nothing. The window (last 75 or 300 answers), half as many new
  answers for the second pass and the 95 % side move little.
- **The second pass is the longer wait.** With one pass on the 99 % side 70 % of players have a rung on day 1 (84 % with the finer ladder; weak 2 of 12 and 7 of 12). It is not free: 2 and 3 of 76
  players hold a rung they should not, against 0 today. That is within ruling R16 (≤ 5 %), at its edge for the finer ladder among players who do not improve (3 of 60), and no rung is off by more than
  a step; all of them are Strange's fast and uneven speech. The 98 % side fails (6 of 76, finer ladder 9). On the 99.5 % side it is 1 of 48; it costs one to four rungs on day 8 and 6–14 % of them on
  day 60.
- **A finer ladder gives twice the count, not twice the good days:** new rungs come in the same sets (one or two more days in the second month).
- **Bests cannot come faster honestly.** Strong players who do not improve already get one in 11–13 % of sessions 11–60 under today's rule (limit 10 %); easier rules give 13–50 % (20 players, 4 of
  each strength).

## 7. What a reading after the first sets is worth
68 players who do not improve, daily, read within what the app plays (Crowd ends at 0 dB). Each cell: answers that taught the dial, median distance of the estimate from the truth, ± the range that
holds 9 in 10. The last column: how often the player's truth is at or past the careful side (2 SD to the easy side of the estimate) after set 1 / 2 / 3.

| Dial | first set | second | third | the careful side (98 %) holds |
|---|---|---|---|---|
| Crowd, loudness gap (dB) | 7: 0.0, ±0.6 | 22: 0.0, ±4.5 | 31: 0.0, ±2.7 | 100 / 94 / 98 % |
| Crowd, likeness of voices (levels 0–3) | 20: 0.5, ±1.3 | 20: 0.4, ±0.9 | 31: 0.3, ±0.9 | 100 / 100 / 100 % |
| Far, distance (levels 0–10) | 5: 1.9, ±3.7 | 12: 1.5, ±2.9 | 19: 1.4, ±2.9 | 100 / 96 / 100 % |
| Far, noise (dB) | 10: 2.8, ±6.0 | 18: 2.2, ±4.8 | 31: 1.6, ±5.4 | 100 / 95 / 100 % |
| Strange, accents (levels 0–9) | 16: 1.4, ±2.7 | 16: 1.0, ±2.7 | 30: 0.8, ±2.3 | 100 / 99 / 99 % |
| Echo, noise (dB) | 6: 4.7, ±7.9 | 10: 4.1, ±7.8 | 15: 4.1, ±7.3 | 100 / 100 / 100 % |
| Voices, noise (dB) | 14: 4.8, ±8.6 | 34: 2.6, ±6.7 | 55: 1.4, ±3.8 | 100 / 99 / 98 % |
| Conversation, noise (dB) | 6: 4.9, ±9.9 | 11: 4.1, ±9.2 | 15: 4.1, ±8.5 | 100 / 100 / 100 % |

- **The estimate's own spread is honest:** 1.9 SDs after the first set and 1.7 after the third hold 9 in 10 (1.65 would be exact; weak and very good players are over-represented here). A range shown
  as "between A and B" should therefore use ± 1.9 SD.
- **After one set that range is wide:** 6 to 10 dB either way on the noise dials, a third of the scale on the level dials. "At least X" (the careful side) is right in 94–100 % of cases from the first
  set on, so it is the better first number; a single value is not. Crowd's dials and Voices' noise narrow within three sets; Echo and Conversation stay at ± 7 to 9 dB.

## 8. Method, and what it cannot say
- **Players.** Five strengths (−1.2, 0, +0.75, +1.5, +2.25 prior SDs on every dial, ±0.4 per dial), 16 of each unless a table says otherwise, from the first day, arms and headphones (one in three)
  balanced. Their truths have a random stream of their own (C-06), so every lever meets the same players. They answer by the engine's own psychometric with their own slopes, lapses and day-to-day
  form, find quieter targets, short leads and changed words harder, and do not improve (`still`) unless a row says so: then as in tests/sim/learners.mjs.
- **App.** The real planner, flow, controller, generators, scene changes, stages, plateau check and end-of-set step, on the sounds as built, in the app's order: rows reach the store after the
  end-of-set step, a Seek set is four Trace boards and two search scenes. Checked: Seek's two scenes in the running app; the tests' caches and the rule copies give the same numbers as the plain code,
  byte for byte; the training is the same with and without the game layer.
- **Not measured:** real answer times (minutes are a model: 1.2 s and 0.9 s a question); how far real players' dials go together, which decides `share` (it did no harm when they do not, §5); Trace
  boards are a simple model; whether players practise less when nothing is shown; what mixing, changes and formats do for learning, so §5 gives their days, not their worth.
- **Built in, not found:** practice of an exercise counts here only on days with 40 items of it. That is the working rule of plan 1.1 B1, so no run can say whether 20 a day would do.
