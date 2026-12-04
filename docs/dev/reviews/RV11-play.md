# RV11-play — play-through over simulated days (Earshot 1.1)

Independent reviewer (did not build Earshot). Frozen commit 07caae4 in a detached worktree; nothing in the repository
was changed except this file. Written 2026-12-04 01:48 UTC (`date -u`). Brief: docs/dev/briefs/m7-reviews.md
(RV11-play); spec docs/dev/PLAN-v1.1.md and docs/dev/CONTRACTS-v1.1.md (rulings R4–R13).

## In brief

The 1.1 loop holds together over a 58-day calendar with 16 training days: 1,617 answered trials in 19 sessions, a
yardstick and two daily minutes, no page error, no stall, no sheet, invitation, card or news on screen while a
stimulus played (2,157 samples), the Chimera welcome full once and light on all 15 later opens, the daily minute
identical for two profiles in two time zones on the same UTC date, a friend's race shown only after the set,
"Today's amount reached" on the set that reached it and on Home, stages that moved blocked → runs (5–8 in a row,
labelled) → random only after two training days, catch trials, typed rounds and six options only from day 8, fresh
ears after 10 and 31 days away, a welcome-back gift after the missed week, a finished season with its card, keep-it
and Lab re-check, the level never lowered (32 → 32 ± 2 after a month), at most one plateau card a session.

What needs work, most important first: a new player's **first Crowd sets are held at the hardest voice step**
("Near-twin voice" at 0 dB) for whole sets (P1, high); **every live kind enters at step "none"**, labelled
"Loudness moves · none" — 99 trials so labelled against 44 with any live movement in the whole run (P2, high); the
**Earshot level is front-loaded** (0 for a week, then 0 → 26 in four days from week-one rungs and venue masteries
inferred without playing a venue; P3) and the **season goal "Grow your Far ear" was met by a non-learner** (P4); the
**plateau "dose" lever promises a full block the planner does not give** (P5); **sittings collapse to one exercise
and run past the day's amount** (P6); the **welcome-back gift runs out** (P7); the season offers **two identical
goals** (P8).

| Severity | Findings |
|---|---|
| high | P1, P2 |
| medium | P3, P4, P5, P6, P7, P8 |
| low | P9–P20 |

## Method

- **Serving and browser.** /tmp/rv11-play (07caae4) served over local HTTP like Pages (index.html with lazy packs; the
  service worker stays off under automation); Python Playwright 1.63 Chromium through tools/with-browser.sh. Playwright's
  clock installed per day (time flows naturally) in a new context per day, localStorage carried over. Simulated players
  only. Every sound was stopped after 60 ms (a wrapper on ES.audio.play) so the run fits the shared slots, so "Active"
  times on result screens are not representative. Seek's Trace boards were traced along the path and Search scenes
  walked to the voice with the project's own helpers (tests/e2e/ex_b_trace.py, ex_b_common.py).
- **Profile A** (main): phone 390×844, dark, touch, time zone UTC; its seeded B7 arm is blocked-first, 40 a day. From
  Monday 2026-11-02 18:00 UTC: days 1 (two sessions), 2 (weekly plan 4), 3 (+ daily minute), 4, 5 (season goal), 7
  (+ Progress), 8 (+ Crowd yardstick), 9 (two sessions), 10, 11; away days 12–21 (a whole missed calendar week); 22
  (gift), 23 (a friend's code pasted, then the daily minute), 24, 25, 26 (two sessions); away; 58 (season over). Each
  answer slot right with probability = the engine's planned p + a learning bonus: Crowd +0.10 to day 12 then 0, Far 0
  (a non-learner), Strange and Repair +0.06, Conversation +0.05, Echo and Voices +0.04, Seek 0. Catch trials answered
  "Not there" 85 % of the time; "I didn't catch it" on some all-wrong Crowd/Far draws; typed rounds typed.
- **Profile B**: fresh, desktop 1366×768, light, time zone Pacific/Auckland (local date a day ahead of UTC), day 3:
  full welcome, Far tutorial, the daily minute.
- **Node replays** of the same frozen code (store, data, engine and game record; the shell's set loop of
  js/ui/session.js mirrored: planner → flow → `set:done` → log → plateau check): **N** = profile A's calendar for a
  serial-first player (Seek left out); **P** = a non-learner (bonus 0) with one session a day for 45 days, for plateau
  cards and their levers. Scripts and per-trial logs: /tmp/rv11-play-work/ (drive.py, nodesim.mjs, A.jsonl, N.jsonl,
  P.jsonl); outside the repository.
- **Screenshots** (outside the repository): /tmp/rv11-play-shots/ (A-dNN-open/home/progress/season, listen-block-*,
  daily-after-*, A-d23-daily-before-race) and /tmp/rv11-play-shots/matrix/ (360×640, 390×844, 1366×768 × light, dark:
  open, home, progress, season, set-intro, trial, feedback, pause, results; 54 files, from A's day-26 record). Every
  trial screen fits without scrolling.

## The brief, item by item

| Brief item | Result | Evidence |
|---|---|---|
| Fresh profile → tutorials → ≥ 21 simulated days | pass | A: 58-day calendar, 16 training days; every exercise's tutorial on days 1–2 (Seek's practice board inside its first set); B fresh on day 3 |
| Stages blocked → runs → random only after two training days | pass (see P1, P9) | A: Far blocked d1–4 (d2 only a 6-trial check) → runs d5 → random d22; Crowd and Repair runs d9, Repair random d24; Strange blocked throughout (only days 3 and 26 had ≥ 40 of its trials); runs 5–8 long, "n of m in a row" |
| Condition labels are clear | fail in part | Short, static, "New" when they change; but "Loudness moves · none" / "Uneven pace · none" on 99 trials (P2), "Other-language model" (P12), Results' level ≠ label (P13) |
| "Today's amount reached", never minutes | pass (P6, P10, P14) | 29 times on the set that reached it, and on Home; counts trials or items; Results still print "Active 0:25" / "Active time 2:36" (P14) |
| Listen-only blocks feel like rest | pass (P15) | 19 blocks in Strange: 8 answered then 8 heard (the last 4), "Rest and listen · Nothing to answer", words first, nothing moves (listen-block-A-d1.png) |
| Live kinds unlock after the first week | pass, but P2 | First kind day 8–9 (N: Strange "uneven talker" d8; A: Far "Loudness moves" d9), none earlier |
| Plateau cards ≤ 1 a session, honest levers | partial | P: 14 cards in 45 sessions, never two in one; the dose lever over-promises (P5); N: a card on the first sitting back after a month (P16). A: no card in 16 training days (the 1.1 window needs about 9 sessions with one exercise) |
| Level and meters move only on confirmed marks | pass (P3, P17) | Level 0 through the measuring week, then only on confirmed marks: 7 (d8), 17 (d9), 26 (d11), 29 (d23), 32 (d26), 32 ± 2 (d58, never lowered) |
| Seasons | partial | Season 1 from the first set; goal pick; "SEASON 1 COMPLETE · 0 → 32", keep-it (two sittings a week), Lab re-check on d58; duplicate goals (P8), growth goal met without growth (P4) |
| Weekly plan and welcome-back gift | partial | Plan 4 set on d2; only cumulative counts ("weeks with your plan met, in all: 3"); gifts on d22 and d58; gift runs out (P7); daily minutes count as sittings (P18) |
| Daily minute identical for two profiles, same UTC date | pass | 2026-11-04: A (UTC, 1,000+ trials played) and B (fresh, Auckland, local 5 Nov) had the same route (Far, station) and the same seeds, texts, voices, dials, options and audio-spec hashes for all 7 trials |
| Ghost race only after the set | pass | A d23: a friend's code added before playing: no race on screen; "Race with a friend … stays ahead, 6 to 3" after the set (daily-after-A-d23.png) |
| Chimera pop-up full then light | pass | Full welcome on A d1 and B d3, link to discord.gg/chmr in a new tab; the light one-tap card on all 15 later opens of A |
| Invitations only between sets | pass (P11) | Mark, milestone and season invitations on Results and Home only; the stimulus watcher saw none; only a Home toast lingered into a label lead-in (P11) |
| Screenshots 360×640, 390×844, 1366×768, light and dark | done | matrix/ folder above; no horizontal or vertical scroll on any trial screen |

## Findings

### P1 (high) — A beginner's first Crowd sets are held at the hardest voice step
Failing case (A, day 1, first session, set 2 = the player's first Crowd set): after 4 trials of "Level difference"
(other-sex voices, 5 dB apart), trials 5–24 are all "Near-twin voice" (similar = 3, level difference 0 dB, planned
p 0.72–0.75); set 5 again 22 trials of "Near-twin voice"; day 3 again. Node N (serial-first): the first Crowd set
already mixes "Three other voices" and "Near-twin voice". Repair's first set (A, day 2): 18 trials "Fading out"
(step 4 of 6, past "Silent gap"). Cause: Crowd's level-difference prior is m = −3 dB (js/engine/dials.js:47) while
delivery stops at 0 dB (ruling R4; `deliver`, js/engine/dials.js:282), so the model credits every beginner with about
3 dB the sets can never use and spends it on the focus dial: voice similarity (prior m = 2, dials.js:51) goes to its
top. The blocked stage then holds the chosen step for the whole set (js/engine/stage.js:245 run length 1e9;
js/engine/controller.js:497, 500), so a beginner who cannot separate near-twins stays there for 20 trials while only
the level difference eases. If the model is right, Crowd has no voice ladder left to climb from day 1 (its rungs
"Same-sex voices", "Close in pitch", "Near-twins" are confirmed with the week-one backlog, P3); if it is optimistic
(near-twins at 0 dB act as one talker in the papers PLAN B10 cites), the owner's top exercise opens near chance.
Fix: re-centre the level-difference prior on what the sets can deliver (or feed `deliver` back into the prior); for a
player's first two training days cap held steps of confusable ordinal dials at the prior mean; let a blocked set step
its held condition down after, say, 4 misses in 6. Ask RV11-science to check the model's p at near-twin, 0 dB.

### P2 (high) — Every live kind enters at step "none", labelled as if it moved
Failing case (A): the sets in which a live kind entered played it at level 0 for the whole set, with the label
"Loudness moves · none" (screen reader: "Condition: Loudness moves · none, new") and the same text in the play bar:
Far day 9 (18 trials), Crowd day 10 (22), Conversation days 11 and 22 (8 + 8), Far day 22 (13), Crowd "Uneven pace ·
none" day 23 (22), Echo day 25 (8) — 99 trials labelled "· none" against 44 trials with any live movement in the whole
run (Far 3 dB on day 22; Crowd 9–12 dB on day 23). In the Far entry set the other dials sat at their easiest (1–4 m,
noise +24–30 dB): an easy set in which nothing moves. Node N: "Loudness moves · none" in 10 Far sets, never above
"none" in Far. Cause: the entry set is a variety push (js/engine/stage.js:215 `capLevels`), the forced kind's run
level steps down to `d.min` when p falls below the floor (js/engine/controller.js:448) and is then held for the
blocked set and capped (controller.js:463–468); the label is `LIVE + ' · ' + levels[0]` (stage.js:108). This is the
owner's own 1.1 idea (D9), so it mostly does not reach the player. Fix: start an entering kind at its first moving
step (3 dB / ±20 %) with the primary dial eased by the predicted cost (PLAN D9), never at 0; never show a condition
label for step 0.

### P3 (medium) — The Earshot level is front-loaded and partly counts one estimate many times
Failing case (A, browser): level 0 for days 1–7; day 8 one Far set: "Marks from week one: 7 … Earshot level 0 → 7";
day 9: 7 → 17 (Crowd's week-one rungs, Conversation, Repair); day 11 one Crowd set: "Café · mastered", "Restaurant ·
mastered", "Bar · mastered" + 2 → 24, then 26; then only 26 → 32 over days 22–26. Node N: 0 → 35 in days 8–11
(four encores confirmed the day after their masteries without a single venue set), then +10 in five more training
days. Every Crowd beginner gets the 9, 6 and 3 dB rungs for free because the dial starts at 0 dB (P1). Cause: marks
passed in the measuring week are confirmed together by the first set after it (js/game/marks.js:136–149); venue
masteries and encores are inferred from the same Crowd estimates (js/game/recap.js:128–140), so one estimate yields
up to ten marks within two days. Fix: show the week-one backlog once as "Your start: N marks" (kept, but not as news
per set and not toward growth goals, P4); count a venue mastery or encore only after a set played there (or one a day
per venue line); consider a cap on new marks per set.

### P4 (medium) — "Grow your Far ear" reached by a player who never grew in Far
Failing case (A): goal picked on day 5 (Seasons, first option); Far was simulated as a non-learner (bonus 0); day 8,
first Far set after the measuring week: "Season goal reached: Grow your Far ear: 3 new marks in Far" — the three were
week-one rungs ("Arm's length and more", "Across the table", "Across the room"). Node N: the same on day 9. Cause:
js/game/season.js:55 counts every mark confirmed since the season's start, the start backlog included. Fix: count
only marks above the start (dial marks, or rungs beyond the start's careful level) for "grow" goals.

### P5 (medium) — The plateau "dose" lever promises a full block it does not get
Failing case (Node P, non-learner): "Far got less than its daily amount … Its next 5 sessions give it the full block
(about 60 trials)": Far's next five sessions gave 40 trials each; Conversation ("about 60 trials") got 20-trial sets
(40 items) and 6-trial checks; Voices 44 trials in two of three. Cause: js/engine/plateau.js:272 sets doseN = 5; the
planner only doubles the weight and makes it the edge exercise (js/engine/planner.js:218, 226) while the sitting's time
budget still drops its third set (planner.js:252). The text (plateau.js:238) also calls items "trials" (Conversation
and Echo count 2 items a trial, Seek 3). Fix: reserve the time (plan the dose exercise first, drop another) or reword
("the next 5 sessions put it first and aim for its full amount"); say items, or convert to trials.

### P6 (medium) — Sittings collapse to one exercise and run past the day's amount
Failing case (A, day 4): a 6-trial Strange check, then five Far sets: Results "Far 59 of 60" → "79 of 60 · Today's
amount reached" → a fifth Far set to "99 of 60" — 100 Far trials in one sitting. Strange voices (the owner's third
priority) was trained on only 3 of A's 16 training days. Cause: the draw stops at the first exercise that does not fit
(js/engine/planner.js:221 `break`; Strange with its listen-only blocks needs about 540 s) instead of trying the next
candidate, and the leftover loop (planner.js:258–266) fills the time with more sets of the same exercise past its
amount. Fix: skip a misfit and keep drawing; stop adding sets of an exercise once its amount is reached (end the
sitting early or add a second exercise).

### P7 (medium) — The welcome-back gift runs out
Failing case: the only gift is "the next cast voice not met yet" (js/game/rhythm.js:44–56, nextVoice :58), and voices
are met as trial targets: profile A had met 36 of the 38 cast voices by its 16th training day (a gift was offered on
days 22 and 58, from the last unmet ones); Node N met 37 by day 10 and all 38 by day 23, after which a missed week brings no gift
(day 58). PLAN C5 says "a new voice or room". Fix: add rooms (the D3 measured rooms) and other real content as gifts,
or keep some voices back for gifts.

### P8 (medium) — Two identical season goals
Failing case (A, day 5, Seasons; A-d05-season.png; Node N the same): "Grow your Far ear: 3 new marks in Far" / "Bring
up Far: 3 new marks in Far" / "Widen your ear: a new mark in 4 different exercises". Cause: goalOptions runs at the
season's first set, when only one exercise has a start, so "most" and "fewest" are both Far (js/game/season.js:37–47,
fallback `|| 'far'` at :41), and the options are frozen in the season record. Fix: build the options when the Seasons
screen opens (or after the measuring week) and never offer the same exercise twice.

### Low
- **P9** Strange voices stays in the blocked stage for the whole run (A: only days 3 and 26 had ≥ 40 of its trials; its
  sets are 20 trials); with P6 fixed it may move, else consider counting a Strange day at ≥ 2 sets.
- **P10** Counts past the amount read as overshot targets: "Crowd 48 of 40", "99 of 60" (js/ui/today.js:38–42); show
  "40 of 40 (+8)" or stop at the amount.
- **P11** A toast set off on Home ("Weekly plan: 4 sittings") stayed visible into the first trial's label lead-in
  (state "cue", before the sound; A day 2). Clear toasts when a set starts.
- **P12** "Other-language model" (js/engine/stage.js:66) is jargon as a condition name; "Accented voice" or "Voice from
  another language" reads better (the prompt already explains it).
- **P13** Results' level line uses the set's end estimates (js/ui/screens/results.js:9–16): after 20 trials labelled
  "Near-twin voice", Results said "Voice similarity: same sex" (A day 1, set 2).
- **P14** Results still show minutes: "Active 0:25" per set and "Active time 2:36" per session (results.js:113, 152),
  which B1 avoids everywhere else; keep them for playtest reports only.
- **P15** The listen-only "Next" ends the whole block, while the card says "Next goes on whenever you like"
  (js/ui/listen.js:41, 45); label it "Skip the rest" and say that the sentences heard so far count.
- **P16** Node N, day 58 (first sitting after 31 days away): a plateau card for Far, "its level has slipped a little
  over the last 6 sessions" + the dose lever. The slip is the break; skip the check in a fresh-ears sitting or when the
  window spans more than 14 days (js/engine/plateau.js check). A's day 58 had no card.
- **P17** The next-mark bar can go back without any mark change (js/game/marks.js:275): Node N Far 85 % → 82 % → 71 %,
  Voices 10 % → 6 % across days 11–58; show the best since the last mark, or "held".
- **P18** Daily minutes and Weekly Night Outs count as sittings toward the weekly plan (js/game/rhythm.js:23 counts every
  logged session): A's "7 of 4 sittings this week" on day 7 included a one-minute daily; four daily minutes meet a
  plan of four.
- **P19** "Measuring your start in X until …" is repeated after every set of that exercise for a week
  (js/game/record.js:45; A day 4: five times in one sitting); say it once per exercise.
- **P20** Fixed-item sets show a misleading Today card: after the daily minute "Far 0 of 40", after the yardstick
  "Crowd 0 of 40" (they never count; hide the card there). Also "Season 1 starts … Pick a goal for it in Progress"
  (js/game/season.js:77): goals are picked on the Seasons screen.

## Notes for the lead

- Per-trial logs (exercise, stage, label, run, live kinds, dials, answer mode, catch, aside, result) are in
  /tmp/rv11-play-work/A.jsonl; Node replays in N.jsonl and P.jsonl.
- Test infrastructure (not a product finding): tests/e2e/harness.py:22 lists two browser slots while
  tools/with-browser.sh has three, so `run_all.py` started on slot 3 also takes slot 1 or 2 (`inherited_slot()` does
  not know lock3) and holds two of the three machine-wide slots for its whole run (about 45 minutes during this review).
- Version string is still "1.1.0-dev" at this commit (js/core/ns.js:10); daily-minute codes carry it in their build
  hash, so codes from the test build and the release will read as "another build".
