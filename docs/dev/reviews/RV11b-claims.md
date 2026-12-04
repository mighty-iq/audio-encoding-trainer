# RV11b-claims — Earshot 1.1 player-facing claims re-checked after fix round 3

Reviewer: independent (did not build Earshot); the RV11-claims role, resumed. Snapshot: commit a28012e, frozen copy,
edited nothing. Written 2026-12-04 07:54 UTC. Scope: every player-facing text changed since 07caae4
(`git diff 07caae4 a28012e` over js/**, index.html, README.md; README.md and index.html have no text change), and the
status of C11-01 … C11-11. The guide (docs/guide/) is updated separately and was not reviewed. Evidence: the code
and data behind each number, rulings R14–R17 (CONTRACTS-v1.1 §7, R16 final and R17 amended), docs/research R1–R4
and v1.1 with their read levels, LICENSES-ASSETS.md. Method: reading, plus Node checks: generators run on the real
data through tests/sim/load.mjs (400 Repair trials at four options and 400 at six; 3,600 Far trials over distance
steps 2–8 m × echo steps 0–8 at variety 0.3 and 0.7), the measured rooms' DRR from data/manifest.js, marks.js
stepWords and boundPct, `node tests/unit/run.mjs game-v11` (23/23). Paths are repository-relative.

Severity as in the brief: high = a text says something false (here: false in a condition that comes up in normal
play); medium = false only in a narrower condition, or misleading; low = polish.

**Counts: high 1 · medium 4 · low 9 (14 findings).**

## Earlier findings (RV11-claims)

| Id | Status at a28012e |
|---|---|
| C11-01 | Fixed. stepWords counts at the real step: half a level, one level, 1.5 levels; 1.5 dB, 3 dB (js/game/marks.js:49-58, checked in Node). Step marks are no longer made, counted or listed (R16 second amendment), so the words only describe legacy marks. |
| C11-02 | Fixed. "In the placebo-controlled game studies we know of, the gains were gone one to two months after play stopped (Whitton 2017; Lelo de Larrea-Mancera 2022)" (js/game/screen-season.js:55; js/game/ui-home.js:146, :160) matches R1:116, :243 (not kept at 1 month) and R10 §4 (gone at 2 months). |
| C11-03 | Fixed. Far, Echo and now Conversation say "on about half" (js/ex/far.js:39, js/ex/echo.js:37, js/ex/conversation.js:37): SHARE 0.45 (js/engine/items/beds.js:25) for Far and Echo, recP 0.45 with party and café recordings only for Conversation (js/engine/items/conversation.js:148-149); Echo's "a real recording" fits `any: true` (js/engine/items/echo.js:163); 10–30 % (js/engine/items/data.js:358). |
| C11-04 | **Open** (RV11b-C5 below): README.md is unchanged since 07caae4. |
| C11-05 | Fixed: js/ui/screens/results.js:122, js/ui/widgets.js:75, js/engine/answers.js:210 say "faster than your own quickest answers" (R8 amended). |
| C11-06 | Fixed: js/ui/screens/about.js:14 "Short trials, answered by tapping or, at some steps, by typing". |
| C11-07 | Fixed for the two probes named (js/lab/probes-11.js:72, js/lab/probes.js:201), and each result now gets a line in words (js/lab/runner.js:325-330). The same pattern remains in two 1.0 probes (RV11b-C13). |
| C11-08 | Fixed: js/ex/far.js:162 "…so the skill can travel to new rooms: that is Far's bet." |
| C11-09 | Fixed: js/game/screen-daily.js:64 and js/game/screen-weekly.js:71 give the fixed text and an invitation ("Earshot was built by the Chimera community on Discord. Post your card there: discord.gg/chmr."). |
| C11-10 | Fixed: js/ui/widgets.js:57, :61 "Sleep between sessions helps learning settle; extra sessions are never needed." |
| C11-11 | Guide, out of scope here. In code the season goals are now practice and variety goals (js/game/season.js:54-60), so the guide must describe those, not either earlier wording. |

## Checked and consistent (no finding)

- Level, rungs and meters (R16 final) against js/game/marks.js and js/game/window.js: the window is the last 150
  scored trials of the exercise (window.js:24 P.n), a meter fills from 15 focus trials of one dial (P.minFocus), "the
  98 % bound" is zw = 2 (marks.js:31; boundPct(2) = 98), two training days within 21 with the second pass on at least
  as many new trials as the window held (marks.js:116-124: "mostly new trials" holds), measuring week 7 days, "measuring"
  then "Your level" (js/game/ui-home.js:20-27, js/game/screen-progress.js:68-72), personal bests 2 dB or one whole
  level on the careful value (marks.js:357), "from your last N trials on this scale" = the dial's focus trials in the
  window. No added text claims improvement: results say "You handled: …" (js/game/ui.js:136), Progress says the Lab's
  check-ins measure change (screen-progress.js:71), the yardstick texts dropped "a sharper ear" (ui-home.js:133-134,
  screen-progress.js:107), season goals ask for days, exercises and firsts (season.js:54-60: 12 days, 4 exercises, 3
  firsts; "firsts" = right answers harder than any before, js/game/recap.js:120); keep it: two sittings a week and a
  Lab re-check 4–6 weeks after the last sitting (season.js:22, P.recheckFrom 28, P.recheckTo 42).
- Seek: the example board's "2.5 m off the path: the voice fades into the crowd" is the practice law (ceiling 12 dB,
  sat 3.5 m): 12 − 15 × 0.87 ≈ −1 dB, the voice about as loud as the crowd (js/engine/items/seek.js:199, :255-262,
  :418-419); the practice board is a straight line, 5–7.5 m, 40 s; boards end at the path's end or on time with a time
  bar (js/ex/seek-trace.js); "traced N % … inside its clear band only M %" follows the tracker's progress and inBand.
- Conversation (R13, R17 amended): one gist question plus "who said it" when tapped, one or two gist questions when
  typed (js/engine/items/conversation.js:157-164), so "At the top step you type your answers to the questions
  instead" holds; "Voice 1 is whoever speaks first" (numbered in speaking order, :173); after a miss the same mix
  plays again with its words (js/ex/conversation.js:101).
- Crowd tutorial "a name first, its call sign, then a word and a number" (call-sign phrases, js/engine/items/crowd.js:31-40);
  Echo's relabelled question "Which name did you hear?" asks for the caller fact (js/ex/echo.js:102-108); "sounds
  like" only for spelled-alike pairs (js/ex/strategies.js:129-152); Strange's "a speech model made for another
  language, reading English" and the label "Voice from another language" (js/engine/stage.js:66).
- Answer keys: "I didn't catch it" replays the mix with the voice 3 dB louder and scores a miss (js/engine/answers.js:34,
  :142-146; js/engine/score.js); the hedge tip and "two answers: pick one" match R15 (js/engine/typed.js:696); the
  plateau dose card: 5 sessions (js/engine/plateau.js:287), the exercise first as the edge with its full amount
  (js/engine/planner.js:212-213, :264), "about N answers in M trials" for multi-question trials (js/engine/dose.js:28-31).
- Lab: Open sentences' value is the reader's level against the four other voices' power sum (js/lab/probes-11.js:99-101),
  so "against the other voices together" is right; Two voices puts each other voice at −tmr (js/lab/probes.js:237), so
  "the two others" is right; "the first of two practice runs" follows practiceRuns (2 for the three sentence probes, 1
  for the others: js/lab/probes-11.js:30-36, :69); the keypad sends 1.5 s after the
  third digit and OK sends at once (js/lab/widgets.js:66-91); a baseline block ended early stays open
  (js/lab/schedule.js:78-81).
- About: after a right answer the next trial starts by itself unless Settings › "Wait for me after each answer" is on
  (js/ui/trialview.js:250-262, js/ui/screens/settings.js:147). Credits and licence texts: Kokoro-82M Apache 2.0; AIR via
  OpenSLR 28 under Apache 2.0, "trimmed, delay-aligned and mixed to mono" as LICENSES-ASSETS.md:40 records; the SCOWL,
  WordNet 1.6 and Apache texts travel with the app (js/ui/licence-texts.js, js/ui/screens/credits.js:64-66).
- Chimera: every share text carries https://discord.gg/chmr (js/game/daily.js:212, :221; js/game/weekly.js:200;
  js/game/season.js:139; js/game/share.js:78, :128; js/ex/missions.js:84); nothing beyond "built by the Chimera
  community" and an invitation; invitations only between sets, on Home or in the Lab. No clinical or IQ framing and no
  commercial trainer or test names in added text. Nothing counts days or weeks in a row ("in a row" only for trials and
  boards; the season goal counts different days).

## High

**RV11b-C1 · high · js/ex/far.js:117 (Far's feedback after a miss at 2 m or more)**
Text: "At 3 m the echo is much louder than the voice itself (its direct sound is 10 dB weaker against the echo than
at 1 m; this room's echo lasts 3.0 s)."
Wrong: the echo is louder than the direct sound only beyond the room's critical distance. The synthetic rooms use
dc = 0.057·√(2V/RT60) for the size word's volume (js/engine/items/far.js:34-35), the measured rooms their own DRR
(far.js:38-50), and the trial carries the delivered value (meta.acoustics.drrDb, far.js:178). Where DRR ≥ 0 the line
says the opposite of what plays: a hall at 3.0 s gives +7.7, +4.2, +1.7 dB at 2, 3, 4 m; a large room at 1.7–2.2 s
+2.8/+1.6 dB at 2 m; 16 of the 20 measured responses are direct-louder at 2 m (lecture room +4.1 to +6.0 dB, church
hall +2.4 to +10.7 dB) and 10 of them at 3 m. Sample (generator on real data, distance steps 2–8 m × all echo steps):
direct ≥ echo in 14 % (variety 0.3) and 19 % (variety 0.7) of trials, and the echo louder by under 6 dB in another
28–29 % ("much louder" overstated); at 2 m with 1.7 s or more of echo, 34–40 of 40. The parenthesis (6 dB per doubling
relative to 1 m) is right.
Fix: build the clause from meta.acoustics.drrDb: "the echo is N dB louder than the voice itself" only when drrDb < 0
("much louder" only from about −6 dB), else keep only the relative fact.

## Medium

**RV11b-C2 · medium · js/ex/repair.js:36 (Help, the Context dial)**
Text: "… to a kind of thing (strong), or hardly at all (little). Every option fits the sentence; the sound decides which
word it was."
Wrong at Repair's six-option step (js/engine/answers.js:45, tap → six → type): the options are the frame's crossed set
of four plus a pool pair from other frames' endings (js/engine/items/common.js:154-160, pairMore). In strong-context
frames those two never fit: "For her birthday she got a … peg / leg", "After school the children went to the … curry /
puppy". Check: 400 of 400 six-option trials had two options outside the frame's set (all 200 strong-context ones); 0 of
400 at four options. The step lasts at least two training days before typing takes over, so most players meet it.
Fix: "At four options every option fits the sentence…", or draw the six-option pair from frames of the same class.

**RV11b-C3 · medium · js/ui/today.js:32-37 (Today card, the explaining line)**
Text: "“10 of 40”: 10 trials done today, of the 40 that make a full day of Conversation."
Wrong for Echo, Seek and Conversation: the day's tally counts items, 2, 3 and 2 per trial (js/engine/dose.js:28-31,
:88), so the numbers are answers, not trials (10 of 40 is 5 of 20 Conversation trials). explain() takes the card's
first row without heard items, which is one of these whenever it is the first exercise on the card other than
Strange; the card's own footnote ("a Conversation trial counts as 2", today.js:43, :59) then contradicts it.
Fix: prefer a row with unit 1 for the example, or say "answers" and give the trials as n / unit.

**RV11b-C4 · medium · js/game/ui-home.js:102, :109 (welcome-back gift once every cast voice is met)**
Text: "A small gift for coming back: a new room. Hear Selma in a real church hall (Aula Carolina, Aachen) (about 3.2 s
of echo), a room measured for its echo."
Wrong: js/game/rhythm.js:72-86 (nextRoom) walks the 20 measured responses by clip id, and they are 6 rooms at
different distances (studio booth 2, church hall 4, lecture room 5, meeting room 3, office 3, stairwell 3;
data/manifest.js), so 14 of the 20 room gifts repeat a room already given (the second gift is the studio booth
again). nextRoom also never checks the rooms the player has heard in Far. The room name's own brackets double up.
Fix: one gift per room name (skip responses whose room.name was given); "a room you may know from Far" unless the
recap shows it unheard; a short name without the bracket.

**RV11b-C5 · medium · README.md:10, :12-16, :22-34, :38, :44 (C11-04, still open)**
Text and code: "What's new in 1.0.1" while ES.VERSION is 1.1.0 (js/core/ns.js:10); "Home → Exercises lists all eight"
(nine: js/ui/screens/exercises.js:8); the table without Conversation; Seek "Move through a noisy room to find a faint
voice" (Trace is the main game, js/ex/seek.js tutorial); "a five-block baseline" (six: js/lab/schedule.js:22-29);
"only the 3D-direction levels need" headphones (also the Lab's Space check); new since R16 final: "growth in real units
(dB and metres)" (the level describes; only the Lab says what changed).
Fix: as C11-04, plus "levels in real units (dB and metres)" and a "What's new in 1.1" list, before the release commit.

## Low

**RV11b-C6 · low · js/ex/crowd.js:182 (new), js/ex/repair.js:208 (edited)**
Text: "The crowd grows harder as you improve." / "…the clues thin out as you improve." The staircase follows the
answers both ways and eases after misses; the replaced Crowd line said it right ("always near your edge"). Suggest
"From here the crowd adapts to your answers, always near your edge."

**RV11b-C7 · low · js/game/screen-progress.js:70-71**
Text: "A rung counts when your recent scored trials of that exercise (up to the last 150) show it on the careful side
(the 98 % bound), on two training days…" Trace ceilings follow another rule: at least 2 finished boards among the last
12 at that ceiling and at least 60 % of the boards there finished (js/game/marks.js:172-205, P.traceN 12). Add
"(Trace ceilings: from your last 12 boards)".

**RV11b-C8 · low · js/game/screen-progress.js:71, js/game/ui-home.js:27**
Text: "Nothing is ever taken away." / "None is ever taken away." A record written by a 1.1 test build (game v2–v4)
loses its confirmed step, growth and yardstick marks from the level on update (js/game/migrate.js:28-34;
js/game/marks.js:33 COUNTED), so a test player's number drops. Only test builds wrote such records; say so in the
release notes, or count those marks once.

**RV11b-C9 · low · js/game/record.js:165-166 (the Chimera invitation after a rung)**
Text: mk.text + " (and N more)" + " Earshot level N." A Trace rung's text has no full stop ("…with the voice at −3 dB
on the path Earshot level 5."), and the bracket follows a full stop on the others ("…about 7 times in 10. (and 2
more)"). Join with the same punctuation rule as js/game/ui.js:136.

**RV11b-C10 · low · js/game/season.js:135-136 (season share text)**
Text: "1 rungs handled · …" (no singular) and "Marks by exercise: …" beside "rungs handled"; the card and the screen
say rungs (js/game/screen-season.js:40-50).

**RV11b-C11 · low · js/game/ui-home.js:133-134 (yardstick card)**
Text: "The same fixed setting as last time, with new items…" After two runs at 85 % or more the next run moves one
tier up (js/game/yardstick.js:19, :143-147), and the result line has just said "Next time the yardstick moves one step
harder", so the card is wrong for that run. Use due.tier against the last run's tier.

**RV11b-C12 · low · js/ui/answerbox.js:147 (tip beside "Not there")**
Text: "“Not there”: the voice you follow said nothing." In Far a "not there" trial keeps the first phrase and drops
the second (js/engine/answers.js:123-137: "The voice said nothing after the first phrase this time"). The tip shows
once, wherever the key first appears (Crowd or Far). Suggest "…the voice you follow did not say the words this time."

**RV11b-C13 · low · js/lab/probes.js:100, :146 (Matrix, Digits)**
Text: "The noise level at which you catch half the words. Lower (more negative) is better." The value is the speech
level against the noise (the C11-07 pattern), and the new result line words it so ("the voice could be 6 dB quieter
than the noise", js/lab/runner.js:325-330), so card and result now name one number two ways. Suggest "The voice's
level against the noise when you catch half the words. Lower (more negative) is better."

**RV11b-C14 · low · js/game/screen-progress.js:92**
Text: "The bar holds the furthest you have reached toward it; today's reading is a little lower." The kept bar
(js/game/marks.js:273-280) can be far above today's reading; "today's reading is lower" says only what is known.

## Notes for the lead

- RV11b-C2 has a measurement side for the science and stimuli re-checks: at Repair's six-option step a context-using
  guesser removes two options in strong frames (chance 1/4), while the learner's floor there is 1/6
  (js/engine/flow.js:78).
- The AIR responses' own MIT notice is not among the notices that travel with the app (LICENSES-ASSETS.md:40: it could
  not be opened from the build machine); the in-app credits name it correctly. A licence question for S11-04, not a
  text error.
- Unchanged and outside this scope, but R16-adjacent: after each set the news still lists level-up lines from the
  posterior mean ("Distance: 3 m → 4 m", js/game/milestones.js:247-260 via js/game/record.js:53-55). They make no
  improvement claim in words; the lead may want them read through the window like the meters.
- "Personal bests count from now on" (js/game/record.js:50, :126) holds per dial once it has its start (50 of its
  trials after the measuring week, js/game/marks.js:106, :353); fine as a simplification.
- Repair's phrase-mode note "doesn't fit here" for a random word (js/ex/repair.js:390) would be wrong for call-sign
  phrases, which give no clue; this build has 312 sentences, so phrase mode does not occur. No finding.
