# FRESH-12 — fresh-player review of the 1.2 files

Date: 2026-12-17, runs from 16:57 to 18:22 UTC. Reviewer: a fresh agent that saw only screenshots and visible
text, never source code or repository files.

Files: release build `/tmp/fresh12/earshot.html` (playtest off) and test build `/tmp/fresh12/earshot-test.html`
(playtest on, every surprise family open), both 31.28 MB, opened from disk in headless Chromium with
`--autoplay-policy=no-user-gesture-required`. Phone context 390×844, touch, scale 2; desktop context 1366×768.
A new browser context (fresh profile) for each run. No console errors, page errors or dialogs in any run.

I cannot hear, so every answer outside the tutorial was a guess. Nothing here judges loudness, voice quality or how
the surprises sound.

## Summary

| Task | Result |
|---|---|
| A1, release, phone | First scored trial on screen at **2:00** (careful reader) / **1:30** (brisk reader). First scored answer, right for a hearing player: **2:09** / **1:38** |
| A1, release, desktop | **2:05** to the first scored trial, **2:14** to the first scored answer (careful reader) |
| A2, test, phone | A trial that held a surprise, answered at **6:11** (careful reader) / **4:42** (brisk reader, guessed right). My own first run: 4:42, also right by luck |
| B | Pressure run and the Lab's Through check played on phone and desktop. Wild Night is locked in the first week, even in the test build. I played it on desktop after moving the browser clock 8 days ahead. Storm could not be played on either device: "No exercise is there yet" |

Findings: **2 high, 11 medium, 17 low**.

## Method (times)

- Times run from page load. App waits are real: sounds, transitions and auto-advance.
- Reader models:
  - **Careful**: every instruction word at 230 words a minute.
  - **Brisk**: prose at 300 words a minute, 3 s per navigation screen, 5 s per choice screen where the defaults
    are kept, 1.5 s per feedback.
  - Both: 0.8 s per tap and 1.2 s per answer row after the sound ends. Reading overlaps the sound.
- The Crowd tutorial serves the same items to every fresh profile: step 3 "Felix" said "fan, eight", step 4 "pan,
  seven", step 5 "can, two". So the timed passes answered the tutorial flawlessly with the answers I learned.
- Set items differ for each profile: trial 1 call signs were Kevin, Ruby, Felix, Daisy and Jasper in five fresh
  profiles. A flawless set pass was therefore impossible. For a hearing player, trial 1 (the easiest, "8 dB apart")
  counts as the first correct trial.
- Word counts per screen came from the visible text. For example: welcome 34, Exercises page 52, tutorial step 1
  39, step 2 feedback 44, surprises opt-in 773 over six screens.

## A1 — release build: first scored and first correct Crowd trial

Path: welcome "Start listening" → Home "Play one exercise" → Exercises, Crowd "Play a set" → tutorial (7 steps)
→ "Start the set" → "Crowd, trial 1 of 24".

| Run | Trial 1 on screen | Trial 1 answered | First right by guessing |
|---|---|---|---|
| Phone, careful | 1:59.8 | 2:09.3 | trial 12, 4:43 |
| Phone, brisk | 1:29.9 | 1:37.9 | trial 23, 4:51 |
| Desktop, careful | 2:04.8 (page load 4.7 s) | 2:14.2 | trial 7, 3:36 |
| My first interactive run (phone, my own pace, guesses, 3 tries at step 4, 2 at step 5) | 2:10.6 | — | trial 2, 2:48 |

Where the careful reader's two minutes go on the phone:

| Stage | Time |
|---|---|
| Welcome and Home | 18 s |
| Exercises page | 15 s |
| Tutorial | 85 s (step 1 12 s, step 2 21 s, steps 3–5 36 s, steps 6–7 16 s) |
| Trial 1: lead-in and sound | 3.6 s |
| Trial 1: answer | 6 s |

The tutorial sounds start as each step appears. The answer buttons come 2.5–3.5 s later.

Moments of doubt, in order (finding IDs in brackets):
1. Step 1: "It is the red dot." No dot is on that screen (L1).
2. Steps 2–5: the sound plays while I am still reading "Your turn. Listen for the call sign, then tap what that
   voice says. Next: listen; when the sound ends, tap your answer." There is no replay before answering (M10).
3. Trial 1 header: "The two voices 8 dB apart" and the line "The voice you follow vs the others". Which voice is
   louder, and what is "apart"? The "?" sheet explains it (L2).
4. "Crowd, trial 1 of 24" is the first place the set's length appears. The Exercises page only says "Play a set of
   one here" (L3).
5. "✕ Partly right" uses the same ✕ as a wrong answer (L5).
6. After a right answer the next trial starts by itself within about 2 s, even though "Next" is on screen. After a
   miss it waits for Next (L6).

## A2 — test build: surprises opt-in to a correct trial with a surprise

Path: welcome → scroll Home to the sixth card "NEW · OPT-IN Surprises are ready in Crowd, Conversation and
Repair" → "See how it works" → six steps (play the loudest, Soft suggested, all eight kinds on, call sign) → "Done"
→ Exercises → Crowd → tutorial (surprises never come in tutorials) → set.

| Run | Opt-in done | Crowd trial 1 | First trial with a surprise answered |
|---|---|---|---|
| Phone, careful | 3:44.3 | 5:38.4 | trial 4, 6:11.2 (my guess missed; a hearing player modelled as right) |
| Phone, brisk | 2:12.3 | 3:37.8 | trial 7, 4:41.8, right |
| My first interactive run (phone) | 1:14.6 | 1:52.7 | trial 3, 2:28.7, missed. First right one: trial 16, 4:41.7, after "Say that again" |

Where the first surprise lands depends on the set: trial 3, 4 and 7 in three sets. The opt-in says "one set in 5
has none".

Moments of doubt (finding IDs in brackets):
1. Opt-in step 1 is 233 words, and the whole opt-in is 773. "Where: Crowd, Conversation and Repair once Crowd is
   ready, Far once Far is ready." What is "ready"? (M11, L7)
2. Step 2: "This is the loudest surprise Full plays". "Full" is not defined on that screen, and "Turn it down" is
   unclear until after playing (L7).
3. Step 6, after I chose Soft: "Now and then at Full, someone calls your call sign". Does this step apply to me?
   "Done" with "None picked yet." is accepted without a word (L7).
4. Done screen: "They come in your next Crowd, Conversation and Repair or Far set." In the set, nothing says that
   surprises are on (L8).
5. On a surprise trial, two buttons appear with no explanation, "Say that again" and "Lean in". The usual line
   "Not sure? “I didn’t catch it” replays it louder and counts as a miss." disappears on those trials (M4).
6. Feedback timeline: "pan ✕ three ✕ … During the siren: 0 of 2 right." The ✕ marks the right answers, which carry
   ✓ in the grid below (M3).
7. I looked for "Stop surprises" in Pause and it is not there (M5).
8. Set summary: "during them 3 of 19" against "Through surprises you caught 2 of 19 words" (M8).

## B — Wild Night, Storm, pressure run, Lab Through check

| Feature | Phone (test build) | Desktop (test build) |
|---|---|---|
| Wild Night | Locked: "Wild Night opens after your first week of training…" | Locked on day 0. Opened after shifting the browser clock +8 days. Played all three stops (Far 8 trials, Conversation 2 exchanges, Crowd 12) and got the card "3/22" |
| Storm | "No exercise is there yet, so a Storm session would play as Edge." "One Storm session" disabled | Same |
| Pressure run | Soft, profile with two Crowd sets: **no surprises in two counted runs** (H1) | Fresh profile: Full counted run with 9 surprises; Soft practice run with 10 |
| Lab Through | Practice and measured run completed by guessing: **best-end result saved** (H2) | Stop and Pause tested: dead-end screens (M6) |

Nothing was slow in headless:
- App load: 0.6–4.7 s.
- Wild Night: first trial about 2 s after skipping the tutorial.
- Through: answer screen 4.7 s after Start, sound included.
- I could not judge real phones.

## Findings

### High

**H1 — Pressure run played no surprises, so it could never count.**
- Where: phone, test build, Surprises Soft (Settings showed "Soft · 8 of 8 kinds"), after two regular Crowd sets.
  "Stop surprises" was never tapped.
- Exact text: the page promises "One counted surprise set a day, at a target you pick: after the first two trials
  every trial has a surprise." After both runs: "This run had no words after surprises to score, so it did not
  count. Today’s counted attempt is still open."
- What happened:
  - Two counted runs, 24 trials: no timeline, no "During the …" line, no "Say that again" button.
  - The regular set before them already showed "Surprises in this set: 1." in 24 trials. The opt-in promises "25 %,
    40 % or 60 % of the trials after the first two … one set in 5 has none".
  - The first set had held 10 surprises, and I scored 3 of 19 words during them.
- On a fresh desktop profile, the same run had surprises on 9 of 10 trials at Full and 10 of 10 at Soft (practice).
  The suppression depends on the player's state and is silent.
- Evidence (relative to the run folder): a2-phone/075-pr-4-fb.png and 092-pr-end.png.
- Suggested change:
  - Make the pressure run schedule its surprises whatever the regular sets' backing-off has done.
  - If surprises have been turned down for a reason, say so on the Pressure run page before the run starts.
  - Make the regular-set rate match the opt-in text, or change the text.

**H2 — The Through check gives a player who cannot hear at all the best possible result, and saves it as the
baseline.**
- Where: Lab › "Start the Through check", phone. I picked four words at random on every trial, 28 trials per part.
- Exact text:
  - Practice: "about +0.1 dB or better / Lower is better. … You reached the far end of this check-in’s range: your
    true value may be better still."
  - Measured: "THROUGH · CHECK-IN · SAVED / about +0.2 dB or better … Baseline in progress."
  - Lab afterwards: "Through +0.2 dB baseline in progress".
- What happened: a chance-level player is told their true value "may be better still", and that number becomes their
  baseline. A real player who later starts to hear the voice would then appear to get worse.
- Suggested change: detect chance-level answering in both conditions, for example with the no-surprise trials as a
  check. Save it as "could not measure: the voice was too hard to follow; try a quieter spot or headphones", never as
  a best-end value.

### Medium

**M1 — Two-minute start missed by a careful reader.**
- Where: A1, release build, phone and desktop.
- What happened:
  - The first scored trial appears at 1:59.8 (phone) and 2:04.8 (desktop).
  - The first answer, right for a hearing player, comes at 2:09 and 2:14. A brisk reader makes it in 1:38.
  - Most of the time is reading: the Exercises page (52 words), step 1 (39), and step 2's marked example (44).
- Suggested change: about 15 s would bring the careful reader under 2:00.
  - Merge step 1 into step 2. Step 2 already shows the red dot and the prompt.
  - Or let a first-time player go from Home straight into the Crowd tutorial without the Exercises list.

**M2 — The Lab's "After surprises · in training" meter collects nothing.**
- Where: Lab, phone and desktop.
- Exact text:
  - Phone: "0 words after a surprise so far, over 11 trials." Desktop: "0 words after a surprise so far, over 19
    trials."
  - Both continue: "A number shows once its likely range clears zero; one player usually needs several hundred such
    words."
- What happened: the same sets reported words during surprises ("during them 5 of 16", "5 of 18"). In every timeline
  I saw, the surprise lasted to the end of the sentence, so no word ever came after one.
- Suggested change: count the words during and after the surprise onset, as the set summaries and the pressure run
  do. Or schedule some surprises to end before the last words.

**M3 — The timeline's ✕ marks the right answer.**
- Where: feedback after a surprise trial, phone and desktop.
- Exact text: "pan ✕ three ✕ / During the siren: 0 of 2 right." Here pan and three are the right answers, shown in red
  with ✕. The grid below shows the same words with ✓ "(the right answer)". Desktop: "can ✕ two ✓".
- Suggested change: in the timeline, mark the word I missed differently. For example, write "missed" or show my
  answer struck through. Do not reuse the grid's ✕ and ✓ for a different meaning.

**M4 — "Say that again" and "Lean in" appear unexplained.**
- Where: answer screen of surprise trials only.
- What happened: tapping "Say that again" showed "Again: the words after the surprise…" and replayed, then both
  buttons disappeared. Nothing says whether either one counts as a miss. The usual line about "I didn’t catch it"
  vanishes on these trials.
- Suggested change: add one line, for example "Missed it under the surprise? Say that again replays the words after
  it (still scored)", and say what "Lean in" does. Introduce both in opt-in step 3.

**M5 — "Stop surprises" is hard to reach mid-set.**
- Where: Pause sheet ("Trial 1 of 24 in this set. Nothing is lost while you pause." with "End set", "Help",
  "Resume") and the feedback screen.
- What happened:
  - "Stop surprises" ("Ends the surprises for the rest of this session. Nothing else changes.") appears only on the
    feedback screen.
  - After a right answer that screen moves on by itself in about 2 s.
  - After a missed surprise trial it appears only once the replay ends: it was absent at 0.7 s and present at 6 s.
- Suggested change: put "Stop surprises" in the Pause sheet as well. It is the control a startled player looks for.

**M6 — The Through check-in has dead-end screens.**
- Where: Through intro (Part 1 and Part 2) and the screen after Stop.
- What happened:
  - The intro offers only "Start". The Pause icon does nothing there, and there is no Back.
  - After "Stop": "THROUGH · NOT SAVED / Run set aside / You stopped the check-in, so nothing was saved." The only
    button is "Next: Through · 4.5 min", and Pause does nothing.
  - The only way out is to start a trial and use Pause › "End without saving".
- Suggested change: add "Back to the Lab" on the intro and after-Stop screens. A player who stops because of the
  sudden sounds should not be offered only "Next".

**M7 — Soft's promise does not match the timeline.**
- Where: opt-in step 4 and Settings › Surprises, then the set feedback.
- Exact text: Soft is "Gentler surprises, from the side, never over the words that count, at most 3 dB louder than
  the voice." At Soft, the timelines showed the siren bar over the scored words: "During the siren: 0 of 2 right."
- Suggested change: either keep Soft surprises off the reported words, or say what "the words that count" means.

**M8 — The set summary gives two numbers for one thing.**
- Where: end of my first surprise set, phone.
- Exact text: "Surprises in this set: 10. Words right: during them 3 of 19 · away from them 0 of 1." and lower down
  "Through surprises you caught 2 of 19 words (your normal: 17 %)."
- Note: I used "Say that again" once in that set. The desktop sets showed matching numbers.
- Suggested change: one count, or a stated difference, for example "2 of 19 without a replay".

**M9 — B's Wild Night and Storm are out of a fresh player's reach.**
- Where: Home rows, the Wild Night page and the Storm page. This applies to the test build too.
- Exact text:
  - Home rows: "Wild Night — Everything you have met, mixed all night; the same night for everyone this week" and
    "Storm — Everything at once, when you want it".
  - Wild Night page: "Wild Night opens after your first week of training…"
  - Storm page: "No exercise is there yet, so a Storm session would play as Edge." It also says "Once a week everyone
    can also play Wild Night", which a first-week player cannot.
  - Storm's condition, "past its first stage of variety", has no progress shown.
- Suggested change:
  - Mark both Home rows "opens after week 1" and "opens as exercises advance", and show Storm's progress toward each
    exercise.
  - In the test build, a playtest switch that opens both would let testers reach them.

**M10 — Tutorial sounds start before the step text can be read.**
- Where: Crowd tutorial steps 2–5.
- What happened: the sound starts within a second of the step appearing and ends 2.5–3.5 s later. Reading the step
  text takes 5–9 s. There is no replay before answering; "Again, with the words" comes only after.
- Suggested change: start the sound on a tap ("Play"), or wait about 2 s after the step appears and let "Listen
  again" be used once before answering in the tutorial.

**M11 — The surprises opt-in is long.**
- Where: the opt-in, six screens and 773 words.
- What happened: a careful reader finishes at 3:44, before any set. The rates and the "Where" list repeat in steps 1,
  3 and 4.
- Suggested change: keep the safety note, "what you hear" and the loudest-sound check. Move the rates, "Where" and
  "The plan" into Help. Keep the defaults on one screen with "Change" links.

### Low

| ID | Screen | Exact text, and what happened | Suggested change |
|---|---|---|---|
| L1 | Tutorial step 1 | "It is the red dot." No dot is on that screen | Show the map on step 1, or say "the red dot on the map" in step 2 |
| L2 | Trial header | "The two voices 8 dB apart"; "The voice you follow vs the others" | Write "Your voice 8 dB louder" or "Same loudness"; label the condition "Getting harder: loudness gap" |
| L3 | Exercises | "Play a set of one here". The length appears first as "trial 1 of 24" | "Play one set (24 trials, about 4 min)" |
| L4 | Home and Exercises | "All nine by name". Missions sits among the exercise chips and cards | "Eight exercises and Missions" |
| L5 | Feedback | "✕ Partly right" | A half mark, or no icon |
| L6 | Feedback after a right answer | Auto-advance in about 2 s. A surprise trial's timeline and tip ("To find Kevin again: …") cannot be read in time | Pause auto-advance after surprise trials, or point to Settings' "Wait for me after each answer" |
| L7 | Opt-in wording | "once Crowd is ready"; "the loudest surprise Full plays" before Full is defined; "Turn it down"; step 6 "at Full" after I chose Soft; Done screen "Crowd, Conversation and Repair or Far set"; "The Lab’s check-in shows your own answer." | Define "ready" or drop it; hide step 6 at Soft; name the check-in ("Through") |
| L8 | Set screen | No sign that surprises are on; none before trial 3; "one set in 5 has none" | A small "surprises on" mark in the header. Make the first set after opting in hold at least one |
| L9 | Phone feedback, with the "How tense?" row | The tip's second line "front of you), then the words." collides with the "Word" row label | Reserve the space or let the content flow |
| L10 | Phone header (test build) | "Pressure run · Cr…" next to "…B apart" / "…her sex" | Shorten to "Pressure · Crowd" or drop the dial label on narrow screens |
| L11 | Phone answer screens (test-build profile, from the 2nd set) | "Your answers, one per row (keys 1–4, top row first):", numbers on the options, "pick" instead of "tap". Not reproduced on a fresh release-build phone profile | Base key hints on a real key press, not on state that a touch device can reach |
| L12 | Through intro | "The Stop button above ends the check-in between trials". Only a Pause icon is visible; Stop appears during trials | "A Stop button appears at the top during trials" |
| L13 | Through after Stop | Part 1 stopped, then "Part 2 of 2" is labelled "PRACTICE RUN" | Restart at Part 1, or retitle the parts |
| L14 | Wild Night (desktop, day 8) | "Everything you have met", yet Far and Conversation, which I had never played, open with their tutorials inside the night. The seed "Night n1-2026W52-2pey-g1" and "WILD NIGHT · 2026-W51" are visible | Say "new stops start with a short how-to"; hide the seed or label it "Night code" |
| L15 | Pressure run (desktop, Full) | "every trial has a surprise", but the summary read "Surprises in this set: 9." for 10 trials | Match the text or the schedule |
| L16 | Through result | "about +0.2 dB or better / Lower is better." without saying what is measured | One line: what the dB is and what lower means |
| L17 | Summaries and Home | "(your normal: 17 %)", "(your normal: 25 %)"; never defined | "your rate without surprises" |

## What I could not test

- Any audio judgement: loudness, how sudden the surprises feel, voice quality, the Soft/Full difference.
- Storm play: no exercise reached "past its first stage of variety".
- Wild Night on the phone: still locked on day 8 for a release-build profile with only partial sets.
- Real devices: frame timing, memory or load on a phone.
- Share and clipboard texts.

## Evidence

Screenshots and logs are kept outside the repository in the fresh12 run folder, in subfolders a1-phone, a2-phone,
b-desk, hint-phone, a1-timed-*, a2-timed-*.
