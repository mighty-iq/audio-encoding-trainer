# RV12-play — play-through over simulated days, with texts, accessibility and phone feel (Earshot 1.2)

Independent reviewer (did not build Earshot). Frozen commit 1f874b8 in a detached worktree; nothing in the repository
was changed except this file. Written 2026-12-17 18:28 UTC (`date -u`). Brief: docs/dev/briefs/v1.2/m7-reviews.md
(lean launch: RV12-play together with RV12-a11y); spec docs/dev/PLAN-v1.2.md and docs/dev/CONTRACTS-v1.2.md, with
docs/dev/DECISIONS.md up to 2026-12-17 16:54 UTC. Simulated players only; sounds could not be heard, so sound timing is
judged from the app's state, its render reports and its texts.

## In brief

The 1.2 loop holds together over a 28-day calendar (23 training days, 1,873 answered trials, 190 of them with a
surprise, 23 planned sessions besides one-exercise sets, Wild Nights and pressure runs, no page error): surprises
open per venue family only after the engine's rule (Crowd's family on day 9, Far's on day 20), the opt-in runs in six
steps with the focus on each heading, Soft then Full, events never in tutorials, the daily minute, fixed sets,
overnight checks or a set's first two trials, coping once a set each,
tension taps at most three a set, a scene-change kind entering one a training day, Wild Night on two weeks (one of
them 2026-W53) with its card and the Chimera invitation between sets, pressure runs counted and practice, the Lab's
Through and New places, the breathing reset still under reduced motion, the Chimera welcome full once and light on 22
later opens. With sounds at their real length nothing moved or changed on screen during a sound except one toast (M2).

What needs work, most important first: **"Stop surprises" does not stop the surprises of a Wild Night's later stops**
(H1; RV12-code H1 found the same in the code); **one tap on Stop at the first rung freezes the surprise ladder at
that rung for good**, and in this run Crowd stayed on "distant" for 104 event trials over the next 17 days (H2);
**switching off two kinds (sirens, and cheers with laughter) silently ends all surprises, pressure runs included**
(H3); **on portrait
phones the event feedback is drawn under the answer keys**, and on 1366×768 Next falls below the window (H4). Then a
stop does not step the rung down on the day it moved up (M1), the stop's toast covers Next and stays into the next
sound (M2), Storm opens for every exercise on day 1–2 (M3), the opt-in says the Lab's check-ins never have surprises
(M4), "Say that again" / "Lean in" come unexplained and Lean in is a replay (M5), and Pause offers no Stop surprises
(M6).

| Severity | Findings |
|---|---|
| high | H1, H2, H3, H4 |
| medium | M1, M2, M3, M4, M5, M6 |
| low | L1–L10 |

## Method

- **Serving and browser.** The worktree served over local HTTP like Pages (index.html, lazy packs; the service worker
  stays off under automation); Python Playwright Chromium, every run through tools/with-browser.sh. One browser context
  per simulated day with Playwright's clock installed at the day's time (it then runs freely); localStorage carried
  between days in a state file. In the long run every sound was stopped after 60 ms (a wrapper on `ES.audio.play`),
  so "Active" times are not representative; a separate run kept every sound at its real length (below).
- **Profile A** (main): phone 390×844, dark, touch, time zone UTC, day 1 = Monday 2026-12-21, 18:00 on a browser clock set to UTC. Days 1–5, 7–15,
  18–20, 22, 23, 25–28 (23 training days; days 6, 16–17, 21, 24 away). Each answer slot right with probability = the
  engine's planned p plus a learning bonus (Crowd +0.08 to day 14, Far 0, others +0.03 to +0.05); "Not there" on 85 %
  of catch trials; Seek played with the project's own Trace and Search helpers (tests/e2e/ex_b_trace.py,
  ex_b_common.py). Steps: two sessions on day 1; the daily minute on days 5 and 12; "Play one exercise" Crowd on days
  7, 8, 9, 11, 13 (the planner brought Crowd up on one day in the first week, see L10); the opt-in on day 9 (Soft,
  every kind on, call sign Daisy); Stop surprises on day 10; the breathing reset armed day 11; the Lab's Through check
  day 12 (practice + measured) and day 18 (second baseline run); Full from day 13; Wild Night days 14 (2026-W53) and 22
  (2027-W02); one Storm session day 15; sirens switched off day 19; pressure runs day 15 (counted) and day 27 (counted,
  then practice); New places day 28; Progress, Lab and Settings texts on days 20, 26, 28. Coping actions on about a
  third of event trials while unused, "I heard my name" when offered, tension taps on about two thirds of the offered
  ones. Day 15 was played but not saved (a fault in the driver after its pressure run), so day 18 follows day 14's
  saved state; day 15's screens and trials are still counted above.
- **Side checks from copies of the saved state** (origin moved to another local port; never written back), some with
  the ladder record and surprise settings injected to reach a case quickly: Wild Night with Stop pressed in its first
  stop (H1); a Crowd set that starts a step stronger, Stop, and a second session 30 minutes later (M1); a pressure
  practice run with every sound at its real length, using Say that again, Lean in, "I didn't catch it", a tension tap
  and Stop (M2, motion); a screenshot and layout matrix at 360×640, 390×844, 640×360 and 1366×768, light and dark (H4,
  accessibility): Home, Settings › Surprises, the opt-in steps, Wild Night, Storm, Pressure run (before and after),
  Lab, Progress, two event trials in answer and feedback state, the Results card, the breathing reset with and
  without reduced motion. Node checks on the same frozen code for H1, H2, H3 and M1 (scripts below).
- **Where things are** (outside the repository): driver and checks in /tmp/rv12-play-work (drive12.py, matrix12.py,
  motion12.py, wildstop.py, samedaystop.py, node_checks.mjs, node_freeze.mjs, node_kinds.mjs; logs A.jsonl,
  matrix.jsonl, motion.jsonl, wildstop.jsonl, samedaystop.jsonl); screenshots in /tmp/rv12-play-out (run/ from the long
  run, matrix/ for the four sizes, motion-stop-toast.png). I looked at every screenshot named below.

## The brief, item by item

| Brief item | Result | Evidence |
|---|---|---|
| Fresh profile → tutorials → ≥ 21 simulated days | pass | 28-day calendar, 23 training days; 17 tutorial trials, none with a surprise |
| Surprises unlock per venue family as the rules say | pass (L10) | Crowd family card on day 9, the day after Crowd's third training day and the first week; Far opened on day 20 after its third training day ("Surprises now also come in Far" at the next Home visit, day 22); nothing earlier |
| The opt-in flow | pass, texts M4, L1 | what → sample → briefing → Soft preselected → eight kind switches → call sign → summary; focus on each H1; no unnamed control; no sideways scroll at four sizes; stored as chosen |
| Soft, then Full | pass | Soft sets capped at rung 2 (rung 1 in practice); Full from day 13; Results and Settings texts match the engine's caps (3 and 10 dB) |
| The ladder moving up and down | fail (H2, M1) | Crowd: 104 event trials at rung 1 after one stop on day 10; Repair (ladder begun day 25) climbed 1 → 2 → 3 by day 28; no step down seen in the run (rung 1); same-day stop: no step down |
| Coping and notice buttons | partial (M5, H2) | 35 coping uses, never two of a kind in a set, row hidden afterwards, focus to the first key; "I heard my name" never offered in the run (needs rung 4); in the matrix it scored ("You heard your name, Daisy …") |
| Timeline feedback | pass on content, fail on layout (H4) | the caption's counts match each trial's scored result on all 190 event trials, and its ✓/✕ word marks on the 188 whose questions are words; drawn under the keys on portrait phones |
| Breathing reset and tension taps never in the way | pass (L5, L9) | reset only from the Results card, 1 or 2 minutes, words every 4 and 6 s; reduced motion: ring still, no transition; tension ≤ 3 a set (44 offered, 27 tapped), never blocks Next |
| Scene changes entering one kind a day | pass | Crowd swell day 8, Conversation swell day 10, Crowd join day 14, Crowd "who to report after" by day 22, Far swell day 26; one new kind a training day per exercise; labels "… · The crowd swells", with New |
| Switches | partial (H3, L10) | sirens off on day 19: none in Wild Night 2027-W02 (cheers, laughs) or later training; Settings › Scene changes switches present; but two kinds off ends every surprise (H3) |
| Storm | partial (M3) | One Storm session from its page: trials flagged Storm, Seek played as Edge; Storm opens for all six exercises on day 2 |
| Wild Night | fail on Stop (H1), else pass | 2026-W53 (Conversation 2, Echo 4, Crowd 12) and 2027-W02 (Crowd 12, Conversation 2, Far 8); codes, card, "practice" after the first full run, invitation on the last stop's Results |
| Pressure run | pass (L7) | events on every trial after the first two (10 of 12); counted miss "Nothing is lost: try again tomorrow", practice "never count"; verdict counts = Results card during + after |
| Composure marks | pass (none expected) | Progress day 28: 179 surprises weathered, 199 of 265 words, one window read 12 points worse ± 11; no mark yet (DECISIONS 2026-12-11 00:17: median week 6.75) |
| Lab: Through and New places | pass | Through: practice + two measured runs, held-out bark, bell, chirp and alarm, results in dB; New places: 16 trials, "+0 pts give or take 34" |
| Plateau cards | not seen | none in 23 training days (1.1's window needs about nine sittings of one exercise) |
| Chimera pop-up full, then light | pass | full welcome day 1, light one-tap card on 22 later opens, link to discord.gg/chmr in a new tab |
| Invitations only between sets | pass | 2,445 sounds watched: no sheet or Chimera card at any sound's start; 17 invitations, all on Results |
| Nothing moves during a sound | fail in one case (M2) | real-length run: 25 sounds, 82 s, no DOM change and no animation during sounds, except the stop's toast; long run: tension row visible during with-words replays (L5) |
| Screenshots 360×640, 390×844, 640×360, 1366×768, light and dark | done | /tmp/rv12-play-out/matrix, 88 files (H4 for what they show) |
| A11y: focus order, labels, live regions, touch targets, no scroll in a trial | partial (H4, L2–L4) | every new control named; live region says the verdict and the notice line; keys and new buttons ≥ 44 px except the call sign select (L3); overflow and overlap in H4 |

## Findings

### High

**H1 — "Stop surprises" does not stop a Wild Night's later stops.**
- Where: js/engine/events.js:172–179 (`begin`: the Wild Night branch returns the night's events before the session's
  stop is read); js/engine/flow.js:61–63; the shell passes `surprise: {mode: 'off'}` after a stop (js/ui/session.js:111),
  which that branch never looks at. RV12-code H1 reports the same from the code.
- Failing case (browser, wildstop.jsonl): Wild Night 2027-W02 at Full, stops Crowd 12 → Conversation 2 → Far 8, the
  night's events at Crowd trial 4 and Far trials 2–3. Stop pressed after Crowd's trial-4 crash: "Surprises are off for
  the rest of this session.", and Results: "You stopped the surprises: the rest of this session has none." Far trial 2
  then carried a siren at +6 dB, and no stop control was offered there, because the shell believes surprises are off.
  Node, four weeks of plans: every later stop with planned events keeps all of them.
- Fix: in `events.begin`, return null for a Wild Night set when `opts.surprise` says off (or strip `flow.wild.events`
  in the shell when `S.evOff`); a unit test that a night started after a stop has no event trials.

**H2 — One Stop at the first rung freezes the surprise ladder there for good.**
- Where: js/engine/events.js:152–157. `stop` compares the global list `settings.surprise.stops` with the ladder's
  `r.since`; on rung 1 the signal cannot step down, and the `if (why) … return null` branch returns without moving
  `r.since`, so the same old stop is "new" at every later set and blocks every step up.
- Failing case (run): Stop pressed on day 10 in a Conversation set while Crowd's ladder (begun day 9) was on rung 1.
  Crowd then played 104 event trials on rung 1 on days 14, 15, 18, 22 and 27 (day 14: 32 event trials, 21 of 21 words
  right during surprises in its last set) and never moved, at Full: only sirens, cheers and laughs, never a horn,
  crash, alarm, call or jump, and "I heard my name" was never offered (callouts start at rung 4). Repair, whose
  ladder began on day 25, after the stop, climbed to rung 2 that day and to rung 3 on day 28. Node
  (node_freeze.mjs): rung 1, one stop after `since`, 12 good outcomes each day: no move on 5 days; without the stop:
  one rung a day.
- Fix: treat a safety signal as handled even when the rung cannot go lower (set `r.since = t`, or keep the time of the
  last stop handled), and test that rung 1 climbs again after it. The players this hits are the cautious ones who tap
  Stop early.

**H3 — Switching off "Sirens" and "Cheers and laughter" silently ends every surprise, pressure runs included.**
- Where: js/engine/events.js:61 (rung 1, "distant", has only siren, cheer and laugh), :186 (the rung's kinds minus the
  switches), :190 (no kind left → rate 0), :193 (a pressure run needs a kind too); laughs follow the cheer switch
  (:53). The ladder climbs only on event trials at its rung (:158–160), so it never leaves rung 1.
- Failing case (Node, node_kinds.mjs): Full or Soft, both families open, sirens and cheers off (Settings reads
  "Full · 6 of 8 kinds"): 0 event trials in 30 sets over 10 days (Crowd, Far, Repair), every ladder still on rung 1;
  a pressure run plans rate 0 and no event, so it can never count ("This run had no words after surprises to score …").
  With only sirens off, 180 event trials and rungs 4–5 in the same calendar. Wild Night and the training meter in the
  Lab stay empty too, and nothing on screen says why.
- Fix: when the switches leave a rung without a kind, draw from the nearest rung that has one on (keeping the lower
  rung's level and onset rules), or start such a player one rung up; say it on the kinds step ("With these off,
  surprises start at the second step").

**H4 — Event-trial screens overflow on phones: the feedback is drawn under the answer keys.**
- Where: css/screens.css:75–78 (portrait trial grid in a fixed-height, overflow-hidden `.trial`) and :112–123 (low
  landscape), with the 1.2 additions in the text column (js/ui/eventview.js strip, tip, notice line) and in the answer
  box (js/ui/answerbox.js notice key, coping row).
- Failing cases (pressure practice run, Crowd, Full; matrix.jsonl and the screenshots named):
  - 360×640 after a miss: the timeline lies under the first key row and the tip and the notice line under the Number
    keys; only the caption ("During the jump in noise: 0 of 2 right.") shows, between two key rows
    (matrix/360x640-light-event-feedback-0.png);
    after a right answer the caption, the word marks and the tip sit under the first key row
    (360x640-dark-event-feedback-1.png). The page does not scroll, so the layout checks that look only for scrolling
    pass.
  - 390×844: the tip runs under the Word label and the first key row (390x844-light-event-feedback-0.png).
  - 640×360 answer state: with "I heard my name" and the coping row the keys move up over the prompt's second line and
    the keys hint (640x360-dark-event-answer-0.png); feedback: the notice line is cut and the page scrolls 12 px
    (640x360-dark-event-feedback-0.png).
  - 1366×768 feedback with a notice line: Next and both replay buttons start at y 755 and end at 799 in a 768 px window
    that does not scroll (1366x768-dark-event-feedback-0.png).
- Fix: in the feedback state give the text column priority (hide the keys that were neither picked nor right, or move
  the strip and tip below the keys, or let `.trial-body` scroll with Next pinned); fold the coping row into the extras
  row in the answer state; add an event trial (strip, tip, notice line, tension row, stop control) to the layout suites
  at the four sizes, checking overlap as tests/e2e/ex_b_common.py `fits()` does.

### Medium

**M1 — A stop on a day the rung moved up does not step it down until the next day.**
- Where: js/engine/events.js:150 (`move` returns at once when the ladder already moved on this sitting day, so the
  stop is not seen until tomorrow).
- Failing case (browser, samedaystop.jsonl): a Crowd set starts a step stronger (rung 3; Results: "They were a step
  stronger this set: you held the voice through the last ones."); Stop at its first surprise, a siren at +5.4 dB; 30
  minutes later a new session's Crowd set starts on rung 3 again (moved: none). Node: the same, then a step down the
  next day. The opt-in says they "step back down when you stop them".
- Fix: let a safety signal step down whatever the once-a-day rule (that rule is for steps up).

**M2 — The stop's toast covers Next and stays into the next trial's sound.**
- Where: js/ui/surprise.js:182 (a toast with a Settings button, 8 s: js/core/ui.js:144); quiet mode only holds new
  toasts back (js/core/ui.js:130); toasts are cleared only when a set starts (js/ui/screens/play.js:76).
- Failing case: at 390×844 the toast (y 764–828) covers Next (790–834), and the point at the centre of Next is the
  toast's Settings button (motion.jsonl), so the usual tap on Next opens Settings in the middle of the set
  (run/stop-pressed-d10.png shows the toast over Next and over the "Surprises are off" line). With Next activated by
  the keyboard, the toast stayed through about 3 s of the next trial's sound and its replay and vanished during it
  (30 watcher samples).
- Fix: drop the toast (the inline line already says it), or clear toasts when a trial's sound starts and show this one
  above the actions without a button.

**M3 — Storm opens for every exercise on day 1–2, so a novice can make it the standing mode and freeze their levels.**
- Where: js/engine/wild.js:71–74 (`stormy`: any stage but "blocked") with js/engine/stage.js:140 (a context with
  history starts in "runs"); js/game/storm.js:40–52; js/game/screen-storm.js:30–34.
- Failing case (run, day-state): after one set each on day 1, Crowd, Far and Strange read "Storm"; on day 2 all six;
  Wild Night stayed closed until day 8 ("after your first week"). Storm trials never move a level or a rung (its own
  page says so), so "Make Storm my mode" on day 2 would hold every level where it is, with no reminder elsewhere. PLAN
  E2 and R20 §5.2–§5.3 meant Storm for players whose levels have held.
- Fix: open Storm after the first measuring week (as Wild Night) and per exercise from a later stage or a held level;
  show the mode on Home with one tap back to Edge.

**M4 — The opt-in says surprises never come in the Lab's check-ins; two check-ins play them.**
- Where: js/ui/screens/surprise.js:33; the same flow's last step points to "The Lab’s check-in" (js/ui/surprise.js:94).
- Failing case: step 1, "Where: … Never in tutorials, the Lab’s check-ins or the daily minute."; the Lab then offers
  "Through: your baseline" (a sudden sound in half its sentences; in this run bark, bell, chirp and alarm) and lists
  "Story through surprises … with a few sudden sounds". R19 §6.4 rule 1 allows the held-out check that the player
  chooses; the consent text should name it.
- Fix: "Never in tutorials or the daily minute; in the Lab only in the check-ins that say so, which you start yourself."

**M5 — "Say that again" and "Lean in" come without a word on what they do, and Lean in is a replay.**
- Where: js/ui/answerbox.js:220–240 (two buttons and their labels only; "I didn't catch it" has a first-time tip at
  :211); js/ui/trialview.js:213 (the status reads "Again: the words after the surprise…" while the sound is the whole
  trial again without the surprise: js/engine/events.js:440–455); PLAN C1 and R19 §8.3 describe Lean in as a small
  gain for the rest of the sentence and the pair as a real-life repair (the bridging bet).
- Failing case (run, 35 uses): the first event trial shows both buttons with no line saying that they count half in
  composure marks or that they mirror asking someone to repeat or leaning in at a loud table; Lean in replays the whole
  trial, surprise included, with the voice 3 dB up from the surprise on. No decision on the after-the-sound form is in
  docs/dev/DECISIONS.md.
- Fix: a one-time tip on the first event trial ("Missed it? Do what you would at a loud table: Say that again plays it
  again without the surprise; Lean in plays it again with the voice a little louder from the surprise on. Either
  counts half."); correct the status line; log the design as a decision.

**M6 — During a surprise, Pause offers no "Stop surprises".**
- Where: js/ui/screens/play.js:236–240 (pause sheet: End set, Help, Resume).
- Failing case: while a sound plays, Pause is the only control that silences it at once (R19 §6.4 rule 3 asks for a
  stop that silences the event at once); its sheet cannot end the surprises, and End set leaves the set while the next
  set brings surprises again (its Results card offers the stop control only afterwards).
- Fix: add "Stop surprises" to the pause sheet whenever `ES.ui.surprise.active(exId)`: it calls `stopNow()` and resumes
  the trial without its event.

### Low

- **L1 — The sample's Stop reads as heard.** js/ui/surprise.js:203–207 with js/ui/trialaudio.js:65 (the `stopped` flag
  is dropped): after "Turn it down" then Stop the status read "That was Soft’s loudest. Soft is suggested to start."
  60 ms later, and `sampleAt` was saved. Fix: pass `stopped` through and keep "Stopped.".
- **L2 — The focus is lost after Stop surprises and after a tension tap**: the pressed button is replaced
  (js/ui/surprise.js:180, js/ui/eventview.js:136), the focus falls to the page body (matrix: BODY). Fix: focus the new
  status line or Next.
- **L3 — Small targets on Settings › Surprises**: the call sign select is 68×20 px (js/ui/screens/surprise.js:163), the
  Off segment 43 px wide (:171), against 44 px elsewhere. Fix: style the select as a row control.
- **L4 — The timeline is read twice**: the figure's label repeats the visible caption (js/ui/eventview.js:90–92). Fix:
  label the figure with the spans only, or `aria-describedby` the caption.
- **L5 — The tension row stays visible and tappable during the with-words replay**, while the stop control is hidden
  there (css/screens.css:343); a tap then replaces the row during the sound (12 watcher samples, days 25 and 28). Fix:
  hide it the same way.
- **L6 — Missing comma**: "You heard your name, Daisy and went back to the voice." (js/ui/eventview.js:118).
- **L7 — Two pressure targets with "the middle one"**: with a share of 97 % the targets clip to 90 % and 95 % while the
  note says "the middle one is about that share, the others five points either side" (day 15;
  js/game/screen-pressure.js:73, js/engine/composure.js:66–72). Fix: three distinct targets, or another note.
- **L8 — "Your full setting applies there too"** (lower-case mode name; js/ui/surprise.js:156).
- **L9 — "An optional minute of slow breathing"** above a choice of one or two minutes (js/ui/breathe.js:37).
- **L10 — The opt-in waits on the planner, and Far's first rung has only crowd bursts with sirens off.** With the plan
  alone Crowd was trained on one day in the first week (days 3, 5, 9, 22 and 23 were 88-trial Voices sittings), so its
  family would have opened well after "your first week"; this run used "Play one exercise". Far opened on day 20,
  and with sirens off its rung-1 surprises were cheers and laughs (12 of 12 on day 26), odd outdoors. Fix: count any
  family exercise's days toward the family, or let the planner bring the head exercise up in week 2; give Far a rung-1
  outdoor kind besides the siren (a distant horn).

## Screens and accessibility, in numbers

- New screens at 360×640, 390×844, 640×360 and 1366×768, light and dark: every control has a name; no sideways
  overflow; focus on the heading at each opt-in step; no text under 4.5:1 that is not disabled (the strip's word marks
  and band labels, computed from the colour tokens against the page: 4.97:1 or more in light, 6.65:1 in dark).
- Trial answer state with an event at 360×640: keys, "I heard my name", "I didn't catch it", the coping row all on
  screen without scrolling (keys 209–578 px); the overlap cases are in H4.
- Results card after a surprise set, Pressure run before and after, Wild Night, Storm, Lab, Progress: no control under
  44 px, no overflow. The breathing ring animates (4 s / 6 s) only between sets and stays still under reduced motion.
