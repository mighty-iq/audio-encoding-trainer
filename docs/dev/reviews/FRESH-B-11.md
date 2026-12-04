# Fresh-player test B: Repair, Echo, Voices, Seek (Trace), Lab first check-in

App: /tmp/rv11-fresh/earshot.html (single file, 28.06 MB, loaded in 0.95 s phone / 0.69 s desktop).
Method: Playwright Chromium headless (--autoplay-policy=no-user-gesture-required), fresh contexts, phone 390×844
(touch emulation, real touch events on the Trace board) and desktop 1366×768 (Seek with Enter, arrow keys and the
mouse). Judged only from screenshots (shots/) and document.body.innerText. No source read. I cannot hear audio,
so every answer was a guess; "would a hearing player know what to do" is judged from the instructions.
Action log with timestamps: actions.log. Date of run: 2026-12-04 (UTC 02:17–02:38).

## Times to the first scored trial or step

Wall-clock counts from tapping "Play a set" on the Exercises list (Lab: from "Open the Lab") until the first
scored answer screen. My times include my own think time between steps and my missed practice items.
Reaching the list from a fresh start takes 2 more taps (welcome "Start listening", then "Exercises", which sits
about 1.6 phone screens down Home).

| Exercise | Tutorial steps | My wall-clock | My taps (from list) | Minimum taps if all practice is right | Estimate for a hearing player |
|---|---|---|---|---|---|
| Repair | 7 (1 example, 3 practice items) | 2:51 (about 2:12 without a 39-s tool timeout of mine) | 17 (4 misses) | 11 | about 1:30–1:45 |
| Echo | 6 (1 example, 2 practice steps, 2 questions each) | 2:14 | 23 (6 practice items, 4 extra) | 11 | about 1:30 |
| Voices | 6 (2 introductions of about 6 s, 1 test) | 1:18 | 12 (1 miss) | 10 | about 1:05 |
| Seek (Trace) | 5 text cards, then practice boards inside the set | 3:06 (phone) | 12 taps + 4 trace gestures | about 7 taps + 1 trace | about 1:00–1:30 if the first practice board is finished; about 3:00 if not (each practice board runs up to 45–48 s; the way on appears after the third) |
| Lab, first check-in (Matrix) | Lab page + 1 intro card | 0:23 | 3 | 3 | about 0:45 to read; the Matrix practice run is then 19 sentences (98 s at my guessing speed; "about 3 min" as stated), then Digits |

Could a hearing player answer correctly by following the instructions?
- Repair: yes (tap the word heard). The "repair from context" idea is not demonstrated (see M1).
- Echo: yes. Two questions at once are clear.
- Voices: yes. The first discrimination in my run was the hardest kind (near-identical pitch, see M2).
- Seek: mostly. "Slide and keep the voice clearest" is understandable; how the end is signalled, the time limit and
  what "Hear the voice" does are not explained (H1).
- Lab Matrix and Digits: yes, both are clear.

## Findings

### HIGH

H1. Seek: the only tutorial with no example or practice. It teaches by text, then drops the player on a timed board.
- Screen: Seek tutorial steps 2–5, then the practice board.
- Text: "Put your finger on the start ring and slide. Where the voice fades, you have left the path: feel your way back
  to where it is clearest." / "Follow the path to its end. Your score is how far from it you were on average." /
  "You are ready." Then the board: "Practice: … Keep it clear until the board ends." "A straight line · up to 48 s."
  and one button, "Hear the voice".
- Why unsure: (a) the player never hears the difference between on-path "clear" and off-path "faded" before a timed
  board, while Repair, Echo and Voices all play a marked example first; (b) "follow it to its end" never says how the
  end shows itself (does the board stop by itself?); (c) the time limit is shown only before the start, and no
  countdown shows while tracing; my first board ended mid-trace with "The time ran out…"; (d) "Hear the voice" gives
  no visible response (no playing state) and does not say whether it must be tapped before sliding.
- Effect: first scored board at 3:06. A player who fails practice spends up to about 2.5 min on practice boards.
- Fix: put one 10-second demo step in the tutorial: the voice on the path, then off the path, with a picture of
  the corridor. Add "The board ends by itself when you reach the end." Show a thin time bar while tracing.
  Label the button "Hear the voice clearly (preview)" and show a "Playing…" state.

### MEDIUM

M1. Repair: the "context" lesson contradicts the material shown.
- Screen: Repair tutorial step 2, step 3 feedback, step 5, the help sheet.
- Text: step 2 "An example first: 30 % of the word is covered, and the sentence gives a strong clue." The phrase
  shown is "daisy [wing] nine". The foils are labelled "not in the sentence" (dice, rice). Step 3 feedback says
  "Repaired: 30 % of the word lost, little context." Step 5: "Now the sentence gives little away". The help tip
  says "the words before the gap can point to the word that was lost."
- Why unsure: every item ("Kevin, [gum], three.", "Logan, [rug], four.") is name–word–number, with no meaning clue,
  so the strong-versus-little contrast and the tip cannot be seen. "not in the sentence" reads as nonsense for a
  wrong option.
- Fix: use a real high-context sentence in step 2, for example "She stirred her tea with a [spoon].", or
  change the wording to "only 4 words can go here". Replace "not in the sentence" with "doesn't fit here".
  Make step 5 match what changes.

M2. Voices: the tutorial's first discrimination used two voices with almost the same pitch.
- Screen: Voices tutorial step 4 (in my run).
- Text: step 2 says "Listen for its pitch (high or low), its pace and its voice quality". Step 4 feedback: "That was
  Zoe, not Ada. Zoe and Ada are close in pitch (about 210 Hz and about 205 Hz): listen for pace and voice quality."
  Step 5: "…the voices get more alike…". The test clip lasted about 1 s; the introductions lasted about 6 s.
- Fix: choose the first tutorial pair far apart in pitch (for example ≥ 40 Hz), so the first try succeeds, as step 5
  promises. Consider a 2-s test clip in the tutorial.

M3. Lab: ending an unfinished run closes the whole block for today.
- Screen: Lab, Digits practice run → Pause → "End without saving".
- Text: pause sheet "This run is saved only when it is complete." Afterwards the Lab card says "Today's baseline
  block is done. The next one opens tomorrow (any later day works too)." with "Baseline 1 of 19 runs". Digits never
  ran.
- Fix: keep the block open ("Digits is still waiting: Continue the block"), or say on the pause sheet that ending
  here closes today's block.

M4. Lab: the first result contradicts itself and doesn't say which way is better.
- Screen: end of the Matrix practice run.
- Text: "+12 dB give or take 0 dB" next to "This run reached the easiest setting this check-in has, so the result
  is only approximate." The Lab page promises "an honest margin".
- Fix: at the floor, show "about +12 dB or worse" instead of "± 0 dB". Add a single line: "Lower is better: the
  voice needed to be 12 dB louder than the noise."

M5. Seek feedback: the "traced" percentage reads as success while the trail was far from the path.
- Screen: practice board result.
- Text: "The time ran out with 80 % of the path traced (on average 4.4 m from it)." My trail never entered the
  revealed corridor.
- Fix: count only progress made inside the corridor, or word it as "you got 80 % of the way along, but 4.4 m off
  it on average".

M6. Exploring inflates the week and nudges the player to stop.
- Screen: Home and "Session done" after one partial trial each of Repair, Echo, Voices and Seek.
- Text: "This week · 4 sessions", "You are in the good rhythm for this week.", "That is 4 sessions today. Sleep
  consolidates practice, so tomorrow is a good time for the next session." Each set had 1 answered trial and was
  logged as partial.
- Fix: don't count a set that was ended early with fewer than about 5 trials as a session, or label it "tried".

### LOW

L1. Repair/Echo/Voices tutorials: "Try again" loads a different item, not the same one. Rename it "Another one".
L2. Echo: "Who was calling?" asks for the name spoken in the message, while the app also names its cast voices
    (summary: "New voice: Jonah …"). Use "Which name did you hear?".
L3. Echo (two questions): a selected key gets only a slightly darker outline, and "Your answers:" stays empty until
    both are answered. Fill the key, as the Lab grid does, or echo the picks after "Your answers:".
L4. Repair step 6 is one 46-word paragraph previewing four later changes ("…later a word fades out, or two are
    lost…"). Split it, or show each change when it first appears (the "New" tag already does this).
L5. Echo step 4 repeated an earlier practice message ("Harper, snake, eight.").
L6. Seek: practice was "A straight line"; the first scored board says "1 corner" with no word that paths can turn.
    Add "Later paths turn corners" to step 3.
L7. Seek counters: the practice board and the first scored board both show "Seek, trial 1 of 6"; after the
    first scored board the header moved to trial 2 while the pause sheet said "Trial 1 of 6 in this set."
L8. Seek on desktop: before tracing, the visible text says only "Put your finger on the ring and slide." The arrow-key
    hint appears only after tracing starts. Mouse users see "lift your finger to pause" and "Touch the end of your
    trail". After keyboard tracing, a mouse drag from the trail's dot did nothing. A drag from the start ring works,
    and arrow keys work without a click because the board takes focus.
L9. Voices header at 390 px is cut off: "Voices to choose fr… 2 voices".
L10. Lab Matrix intro shows two different "1 of 2" counters: the header "1 of 2" (check-in in block) and "Practice run
    1 of 2". Name them "Check-in 1 of 2" and "Practice 1 of 2".
L11. Lab: "it teaches the task" next to "There is no right-or-wrong feedback during check-ins". Practice could show
    the answer.
L12. Lab Digits submits about 0.5 s after the third digit, so a mis-tapped third digit can't be fixed with ⌫.
L13. Today card: "Repair 1 of 40", "An Echo trial counts as 2." The 40 is not explained (a daily dose?).
L14. Phone Home: "Exercises" is about 1.6 screens below the fold. That's fine if "Start session" is the intended
    path, but a player who wants one specific exercise has to scroll.

## What worked well
- Every tutorial (except Seek) plays a marked example, then practice with clear feedback such as "“rat” sounds like
  “bat”." and replay options ("Again, with the words", "The whole phrase", "Compare: Ada").
- After three misses the tutorial always offers "Continue" or "Start the set", so no one gets stuck.
- Pause sheets are clear ("Nothing is lost while you pause.", "This run is saved only when it is complete.").
- The Lab Matrix grid (5×10) fits a 390×844 screen, and "Done" enables only after five picks. Digits keypad is clear.
- Desktop: Enter advances every tutorial step. The Trace board takes focus, so the arrow keys work immediately.
  The layout puts the board on the left and the text on the right.
- No page errors or console errors were seen in either context.

## Files
- Screenshots: /tmp/rv11-freshB/shots/ (p*/r* Repair, e* Echo, v* Voices, k* Seek phone, l* Lab, d* desktop).
- Action log: /tmp/rv11-freshB/actions.log; per-step outputs: /tmp/rv11-freshB/out/.
