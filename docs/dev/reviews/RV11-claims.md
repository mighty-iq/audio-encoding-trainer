# RV11-claims — Earshot 1.1 player-facing claims checked against code and research

Reviewer: independent (did not build Earshot). Snapshot: commit 07caae4, frozen copy. Written 2026-12-04 00:30 UTC.
Scope: every player-facing text added or changed since 1.0.0 (`git diff c5fbb63 07caae4` over js/**, index.html,
README.md, docs/guide/guide.html): Help sheets, tutorials, condition labels, tips, plateau cards, level and mark texts,
season and keep-it texts, Seek Trace help and Seek weeks, Lab texts and verdicts (incl. the "7 in 10" line), About,
README and the guide draft. Evidence: docs/research/v1.1 R0, R7–R13 and the 1.0 notes R1–R4 with their read levels,
docs/dev/PLAN-v1.1.md, docs/dev/CONTRACTS-v1.1.md (rulings R4–R13), docs/dev/progress/*.md and the code behind each
number. Method: reading, plus Node checks of single modules (marks.js) and `node tests/unit/run.mjs game-v11` (20/20).
Paths are repository-relative.

**Counts: high 1 · medium 3 · low 7 (11 findings).**

## Checked and consistent (no finding)

- Research claims against v1.1 notes and read levels: Brungart 2001 (most errors the other voice's words; same sex
  ≈ 20, same talker ≈ 40 points when the other voice is louder; plateau below 0 dB; R10 §1, full text) in
  js/ex/crowd.js:30-31, js/ex/strategies.js:282 and the guide; Darwin 2003 (pitch + size super-additive; 1 st ≈ 0,
  2 st +12, 12 st +24; R10 §2) in js/ex/voices.js:268 and the guide; Whitton 2017 (median 35 h, goal 3.5 h a week,
  30–60-min sittings, ≈ 25 % ≈ 1.5 dB vs ≈ 4 %, single words unchanged, gone at 2 months, tracing gain predicted
  transfer; R10 §4) in js/ex/seek.js:274-275 and the guide; Lin & Carlile 2015 (≈ 10 points of words, 7–9 of
  comprehension; R3:330-335, full text) in js/ex/conversation.js:24, :44, :132; Wright et al. 2015 (40 + 40 heard =
  80 practised, new talker; R12 §1, full text) in js/ex/strange.js:74; Oberfeld 2016 (self-report r = 0.12; R12 §4,
  main results read) in js/lab/screen-lab.js:55; verbal RT ≈ 0.15 s per 3 dB (R4:111) in js/lab/screen-report.js:56;
  McAuley 2020, Sommers 1994, Felty 2009, Agus 2010, Clopper 2006, Bosker 2021, Rodrigues 2022, Feltz 2012, Silverman
  2023 in the guide (R13, R10 §7, R11 §4–5, R9, R8), each with its read level marked where it is below full text.
- The live-voices bet is worded as untested (guide:164, :281); the app never claims it transfers. No clinical or IQ
  framing in added text; no commercial trainer or test names in js/**, README.md or the guide (the guide's reference
  for Cameron & Dillon 2011 replaces the product name, guide:874). Nothing counts days or weeks in a row (only
  cumulative counts: js/game/ui-home.js:31, js/game/screen-daily.js:76; "in a row" appears only for trials and boards).
- Numbers that match the code: Crowd level roving and ±4 dB spread (js/ex/crowd.js:38 vs js/engine/items/crowd.js:141);
  live-kind entry "after your first week … two training days … or sooner" (js/engine/stage.js:221-232, GATE.liveDays 7);
  stress tests from ±50 % (dials.js stressFrom); Strange family ladders and the uneven talker (js/ex/strange.js:85-91
  vs js/engine/dials.js:69-101); Repair fill steps 12 dB / second word / babble +6 dB (js/ex/repair.js:37 vs
  dials.js:115-119); Echo's 6 dB / ±20 % caps; Conversation dials, 45 % recordings, "two voices only" limit
  (js/ex/conversation.js:37-42 vs js/engine/items/conversation.js:44-57, :143-144); Trace ratchet, yardstick boards
  (+6 dB, 3 corners, 3rd and every 8th), Seek weeks (25/40/55 min) (js/ex/seek.js:264-272 vs
  js/engine/items/seek.js:160-163); plateau 1.1 cards (dose 5 sessions, runs of 5–8, 40 anchor trials, 3 listen sets,
  rest 3 sessions; js/engine/plateau.js:236-246 vs :262-271, planner.js:218-226, flow.js:255, :421); season 42 days,
  re-check 4–6 weeks, two sittings a week, goal of 4 exercises (js/game/season.js:18); yardstick ~14 days, 55 % / 85 %
  tiers, 10-point marks; the 90 % careful bound (Z 1.28); daily minute seeded by UTC date, 7–8 trials; "7 in 10 …
  against 5 in 10" (js/lab/schedule.js:143, js/lab/screen-report.js:92 vs docs/dev/progress/lab.md:270-276: 72–76 %
  vs 49 %); Lab baseline text, drift allowances (0.05 / 0.1 dB), six blocks; guide pool sizes (163 / 161 / 318 items,
  69 exchanges = 40 + 29 voiced by 42 voices, cast of 38); guide set lengths and daily amounts (dials.js:180-190,
  dose.js:21-27); guide plateau timing (earliest 8th session).
- Chimera: every new share text carries https://discord.gg/chmr with "Built by the Chimera community"
  (js/game/daily.js:210, :219; js/game/season.js:126; js/game/share.js:128); the season-end invitation sits on Home,
  never in a set (js/game/ui-home.js:129). One borderline line: L5.

## High

**C11-01 · high · js/game/marks.js:44-47 (P.stepOrd at :29); shown via :214, :277, js/game/screen-progress.js:87,
js/game/ui.js:135, js/game/record.js:146**
Text: "Distance: one level beyond your start" (mark confirmed, results news, Chimera milestone detail); "Next mark:
Distance — one level beyond your start" (Progress meter).
Wrong: on ordinal dials a mark step is half a level (`stepOrd: 0.5`, `steps = g / step(d)`), but `stepWords(d, k)`
prints k whole levels. Every ordinal mark (Far distance and echo, Crowd voices and similarity, all Strange families,
Repair, Echo details/rate/wait, Voices, Conversation turn-taking and similarity, live dials) states twice the gain the
player has shown. The guide says it right ("1.5 dB, or half a level", guide:744), so app and guide disagree.
Failing case: `node -e` loading js/game/marks.js: k=1 needs 0.5 level, text "one level"; k=2 needs 1 level, text
"two levels"; k=3 needs 1.5, text "3 levels". tests/unit/game-v11.test.mjs:108-113 enshrines it: a careful gain of
≈ 1.11 levels ("two half-level steps") must read "Distance: two levels beyond your start".
Fix: in stepWords use the step size for ordinal dials too: k × stepOrd → "half a level", "one level", "1.5 levels"…;
correct the unit test's expected text to "one level" for k = 2.

## Medium

**C11-02 · medium · js/game/screen-season.js:53; js/game/ui-home.js:122, :136 (also js/game/season.js:9, PLAN B8)**
Text: "In the one placebo-controlled game study with transfer, the gain was gone about two months after play stopped
(Whitton 2017)."
Wrong: our own notes list a second one: Lelo de Larrea-Mancera et al. 2022, double-blind with an active placebo game,
between-group d = 0.68 on speech in competition, not kept at one month (R1:116, R1:196). The guide says so itself
(guide:127, :139, :304: "two game-based programmes … gone one to two months"), so the app contradicts the guide.
Fix: "In the placebo-controlled game studies we found with transfer, the gains were gone one to two months after play
stopped" (or "In one placebo-controlled game study …").

**C11-03 · medium · js/ex/far.js:38; js/ex/echo.js:36**
Text: Far "… a babble of other talkers, a synthetic noise (…) and a stretch of a real room recording at 10 to 30 % of
it …"; Echo "… a synthetic noise and a stretch of a real café or party recording, so no background repeats exactly."
Wrong: a recording joins only about 45 % of Far and Echo trials (js/engine/items/beds.js:21 SHARE 0.45;
js/engine/items/data.js:317), and none when every stretch has reached its cap; the 10–30 % share (data.js:321) applies
only then. Echo's recording may also be another kind (`any: true`, js/engine/items/echo.js:177-178). Conversation's help
says "sometimes" (conversation.js:37) and the guide says "on about 45 % of trials" (guide:273): three wordings, two
wrong.
Fix: Far "… and on about half the trials a stretch of a real recording at 10 to 30 % of it …"; Echo "… and on about
half the messages a stretch of a real recording …".

**C11-04 · medium · README.md:10, :12-16, :23-34, :38**
Text: "Home → Exercises lists all eight"; the exercise table without Conversation; Seek "Move through a noisy room to
find a faint voice"; "a five-block baseline"; "only the 3D-direction levels need" headphones; "What's new in 1.0.1".
Wrong for 1.1: nine exercises (js/ui/screens/exercises.js:8; home.js counts them), Trace is Seek's main game
(js/ex/seek.js:30-31), the baseline has six blocks (js/lab/schedule.js:22-29, :95), the Lab's Space check needs
headphones (js/lab/probes-11.js:142, :149), and nothing in the README names 1.1 (level, seasons, daily minute, typed
answers, Conversation, Lab Open sentences and Space).
Fix: update the table (add Conversation; Seek: "Trace a hidden path by ear; then find a faint voice"), "all nine",
"a six-block baseline", headphones for 3D levels and the Space check, and a "What's new in 1.1" list before release.

## Low

**C11-05 · low · js/ui/screens/results.js:112; js/ui/widgets.js:70; js/engine/answers.js:199**
Text: "… answers came faster than you can hear …"; "Set aside: answered faster than you can hear"; "Some answers came
before you could have heard much".
Wrong: options open only after the sound has ended; the rule is the player's own 1st percentile of correct response
times with a 400-ms floor after the answers open (answers.js:17-20; ruling R8 amended), i.e. a reflex tap, not
"before hearing". Fix: "… came faster than your own quickest answers, so … set aside".

**C11-06 · low · js/ui/screens/about.js:14**
Text: "Short closed-set trials push one dial at a time …". Wrong since 1.1: Repair, Echo and Conversation end in typed
answers and four exercises play Type it rounds (answers.js:41-43). Fix: "Short trials, answered by tap or by typing, …".

**C11-07 · low · js/lab/probes-11.js:71 (same pattern in 1.0's js/lab/probes.js:198)**
Text: "How loud the other voices can be while you still catch half the key words of a sentence. Lower is better."
Wrong: the value is the reader's level against the others (`better: -1`); "how loud the others can be" would be
better when higher. Fix: "Your reader's level against the other voices when you catch half the key words. Lower
(more negative) is better."

**C11-08 · low · js/ex/far.js:146**
Text: "… and the rooms keep changing so the skill travels." States the bet's outcome as fact; the guide says it is
untested for distant speech (guide:156, :429). Fix: "… so the skill can travel to new rooms: that is Far's bet."

**C11-09 · low · js/game/screen-daily.js:63**
Text: "Compare with friends in the Chimera community, discord.gg/chmr." Borderline: implies the player has friends
there; the fixed text is that Earshot was built by the Chimera community and an invitation in. Owner to confirm, or:
"Share your card in the Chimera community on Discord."

**C11-10 · low · js/ui/widgets.js:52**
Text: "Beyond your plan this week. Rest days help learning settle." No note supports rest days as such; the notes
support consolidation between days and after sleep (R10 §5, Wright & Sabin 2007; Mednick 2002 via R5). Fix: "Sleep
between sessions helps learning settle; extra sessions are never needed."

**C11-11 · low · docs/guide/guide.html:754**
Text: season goals "grow the exercise you train most". Code picks the exercise trained most recently
(js/game/season.js:40 sorts by `start[ex].last`). Fix the guide ("the exercise you trained last") or the code.

## Notes for the lead

- C11-01 also feeds the Chimera milestone invitation (record.js:146), so the overstated gain leaves the results
  screen. The level count itself is unaffected (marks are counted, not their words); calibration claims stand.
- C11-02 and C11-03 are app/guide disagreements: the guide is right in both, the app texts are not.
- Strange's listen-only blocks show the words and ask for attention, while the cited study played its 40 heard
  sentences in the background without text during a written task (R12:54-55, :100); the tip states only the
  dose result, which is accurate, so no finding.
