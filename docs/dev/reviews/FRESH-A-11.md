# FRESH-A: fresh-player walkthrough of earshot.html (Crowd, Far, Strange voices, Conversation)

Tester: a fresh agent that saw only the page (screenshots and `document.body.innerText`); no source, repository or
docs read. App: `/tmp/rv11-fresh/earshot.html`, Playwright Chromium headless with
`--autoplay-policy=no-user-gesture-required`, run through `tools/with-browser.sh`.
- Phone: new context, 390×844, touch, DPR 2 (`shots-phone/`, `session-phone.log`, `timeline-phone.txt`).
- Desktop: new context, 1366×768, mouse and keyboard (`shots-desktop/`, `session-desktop.log`).
I cannot hear the audio. On the phone I answered by guessing, so I missed most tutorial practice trials (each step
allows 3 tries). On desktop the tutorials served the same items, so I answered them correctly to time a flawless
pass. No page errors or console errors in either run.

## Times to the first scored trial

"Page time" means the app's own waits (examples, sounds, lead-ins), measured from a tap until the answer keys appear.
Reading time is estimated at about 230 words a minute, with labels skimmed.

| Exercise (route) | Tutorial | Taps (flawless) | Page time, flawless (measured) | Est. hearing player: flawless / 1 miss per practice step / 3-try cap | My phone run (wall, incl. my latency + 2 extra tries per step) |
|---|---|---|---|---|---|
| Far (Home → Start session: the first set) | 7 steps, 3 practice | 14 | ~37 s (example 5.6 s; sounds 4.8 / 7.1 / 6.5 s; lead-in 6.5 s) | ~1:45 / ~2:55 / ~4:00 (+~0:15 welcome and home) | 4:20 (my own pauses 2:24) |
| Crowd (Next set; desktop: Exercises → Play a set) | 7 steps, 3 practice | 14 | ~15 s (sounds ~3 s each; lead-in 3.9 s) | ~1:20 / ~2:05 / ~2:55 | 1:54 (pauses 0:59); desktop flawless 0:56 incl. ~23 s of my own pauses |
| Strange voices (Next set) | 7 steps, 3 practice | 14 | 18.5 s (sounds ~2 s; lead-in 3.5 s) | ~1:20 / ~2:00 / ~2:40 | 1:52 (pauses 1:00, incl. a "How it works" detour) |
| Conversation (Home → scroll → Exercises → 8th card → Play a set) | 6 steps, 2 practice | 11 + ~4 to navigate | 51.7 s (example 12.5 s; conversations 11.5 / 10.2 s; lead-in + conversation 11.9 s) | ~2:00–2:30 / ~3:10 / ~4:30, assuming the same 3-try cap (not observed) (+~0:15 to navigate) | 1:29 + 0:13 to navigate (no misses: guessed right) |

A miss in a practice step costs about 23 s in Far (7.5 s replay with words, then a new 6 s phrase), about 15 s in
Crowd, about 14 s in Strange and about 35 s in Conversation.

## First-launch welcome: pass
Phone: a bottom sheet over Home (`shots-phone/001-first-screen.png`). Desktop: a centred modal
(`shots-desktop/001-step.png`). Text: "Welcome to Earshot / A free listening trainer for loud rooms, distant talkers
and unfamiliar voices. / Earshot was built by the Chimera community on Discord. / You are invited to join us there:
/ discord.gg/chmr / Start listening". The link goes to `https://discord.gg/chmr` with `target=_blank`; its target is
189×44. A footer link appears on Home and Exercises, and every tutorial ends with "Join us: discord.gg/chmr".

## Findings

### High
**H1. Conversation can be answered without hearing.** I heard nothing and finished the phone set with "8 of 8 answers
right / 4 of 4 trials fully right" (`shots-phone/097-End set.png`), after getting both tutorial practice items right
too. Across both runs I answered 10 content questions with no sound and got 9 right. On conversations I had not
seen before, I got 6 of 7 by meaning alone (eggs, fan, wallet, fine, beach, lunch; missed bar vs station). The other 3
were tutorial repeats, all right (M1). Chance is 25 %. The foils do not fit the question:
- "Where is the receipt?" screen / tile / lock / **wallet**
- "What might have to be paid?" tape / books / **fine** / rice
- "What were most photos of, besides the cliffs?" **beach** / crashing / rice / bank
- "What does the laptop keep doing?" fan / lock / station / **crashing**
- "What is the price of the help?" **lunch** / rice / chickens / hose
- The one miss was "Where will they meet?" **bar** / fine / screen / station, which narrows to 2 of 4.

"Who said it?" is a 50/50. I got 8 of 10.
Fix: draw all four options from the same slot type, so each one answers the question sensibly (four places, four
prices, four objects), with at least two of them said in the conversation. Then check that a text-only guesser that
sees only the question and options scores near 25 %.

### Medium
**M1. Tutorial conversations come back as scored trials.** On the phone, "Conversation, trial 1 of 10" asked "Where are
the others bought?" (chickens / mud / shop / beach). It was the tutorial step-3 conversation (chickens, eggs, shop),
whose full transcript had been on screen about 45 s earlier (`shots-phone/088-step.png`, `089-step.png`). I answered
it from memory. On desktop, trial 2 used the tutorial step-4 laptop conversation and trial 3 used the eggs
conversation again. Fix: keep tutorial items out of the scored pool, at least during the first week, which Home says
"measures your start".

**M2. "Who said it?" is ambiguous.** The question asks about a fact. The app scores the voice that spoke the answer
word, and that is often the voice asking the question, not the voice stating the fact.
- Tutorial step 3: "What do they give away?" Voice 2: "Do they ever give you any eggs?" Voice 1: "Every Monday, a
  whole box of them." Answer: "Voice 2 said “eggs”."
- Scored: "What might have to be paid?" Voice 1: "Do you have to pay a fine?" Voice 2: "Only a small one…" Answer:
  "Voice 1 said “fine”."

A hearing player who follows the thread can pick the stating voice and be marked wrong. Fix: ask "Who said the word?"
(say so in tutorial step 1), or use items where the answer word appears only in a statement.

**M3. The first tap gives no clear confirmation (all four exercises, phone and desktop).** The tapped key only gets a
darker outline, which looks like a focus ring, and the line "Your answers:" stays empty. The second tap submits at
once (`shots-phone/010-step.png`, `038-step.png`, `shots-desktop/007-step.png`). I was unsure whether my first tap
counted. Fix: fill the chosen key and add a tick, echo the choice ("Your answers: lamp · …"), and say "one per row" in
the prompt.

**M4. Far is the first tutorial most players meet, and it is the longest.** "Start session" opens "How to play: Far,
Step 1 of 7". Each practice step (1.5 m, 4 m, 6 m) needs a fully right answer, or "Try again" up to 3 times. With one
miss per step, a hearing player takes about 2:55 to reach "Far, trial 1 of 20". Fix: offer Continue after a "Partly
right" answer, or after one try on steps 4–5. Trim step 6 (46 words). Or open the first session with Crowd or
Strange, whose sounds take about 3 s.

**M5. Conversation takes over two minutes and is hard to find.** Even a flawless pass needs about 52 s of audio and
about 350 words of text before the first scored trial. To reach it, a player scrolls about 1,450 px down Home to
"Exercises", then down to the 8th card. Conversation was not in the "Today" block that Start session used (Far, Crowd,
Strange voices). Fix: shorten the example transcript step, and put a Conversation entry on Home in its first week.

**M6. Conversation questions without a clear referent.** "Where are the others bought?" (meaning the speaker's own
eggs: "I have to buy mine at the shop") and "What is the price of the help?" Fix: write self-contained questions, for
example "Where does one of them have to buy eggs?"

### Low
- **L1. Truncated condition header at 390 px.** "Strange voices  …ented voice, +10 dB" (full text "Accent in babble · an
  easier accented voice, +10 dB") and "Conversation  Speech vs th… +11.5 dB" (`shots-phone/069-step.png`,
  `088-step.png`). Fix: use a short form on phones ("Accent · +10 dB") or wrap the line.
- **L2. Jargon at first contact.**
  - "The marked key is the answer" (every example)
  - "call sign" (Crowd step 1; only the example explains it)
  - "a room that rings for 0.6 s"
  - "At 4 m the direct sound is 12 dB weaker against the echo than at 1 m" (Far feedback)
  - "Last one: a voice from another-language model reading English." (Strange step 5)
  - "synthetic voice" (map label)
  - "+10 dB", "5 dB apart", "Level difference"

  Fix: plain words first ("the echo is now much louder than the voice"), with the numbers after.
- **L3. "I didn't catch it" appears only in scored trials.** No tutorial mentions it, so a new player cannot tell
  whether it counts as wrong. Fix: one line in each step-6 card.
- **L4. An unexplained "New" chip on first scored trials.** "New Distance", "New Level difference", "New Other-language
  model", "New Party noise". Fix: a tooltip, or "New dial: …".
- **L5. Set summary.** A lone "✕" in a box under "0 of 1 trials fully right." looks like a close button
  (`shots-phone/032-End set.png`). It is a per-trial mark: the Conversation summary shows ticks in the same place.
  Fix: add a label ("Trials:") or use smaller marks.
- **L6. Tutorial retries can be answered from memory.**
  - Strange step 5, try 2, replays "The dragon fills the forest." just after showing its words.
  - Strange step 4, try 3, repeats step 3's "The needle drinks the blanket."
- **L7. A weak sound-alike claim.** Far feedback: "“tree” sounds like “tape”."
- **L8. Small Discord tap targets.** Tutorial end card 109×16 px; footer 94×14 px. The welcome link is fine.
- **L9. Auto-advance after a fully right scored answer.** The next trial starts about 1.3 s later, so the transcript and
  the "Again, with the words" and "The voices alone" buttons vanish, and my "Next" tap found nothing.
- **L10. Desktop answer keys.** Each key shows a number 1–4, and both rows use 1–4; the first press picks the top row.
  No text explains this, and the copy still says "tap".
- **L11. Exercises page.** "Your mode stays as it is." A new player does not know what a mode is.
- **L12. Conversation map.** During listening, talkers "1" and "2" are drawn as two touching red dots that read as one
  blob.
- **L13. Strange voices, trial 1.** "onion" appears in both the First-word row and the Second-word row.
- **L14. Session count.** A single Conversation set played right after ending a session counted as a second session
  ("This week · 2 sessions").

## Would a hearing player know what to do?
- **Far:** yes. Step 1 explains the two phrases ("The first lets you hear the room"), and the rows are labelled First
  word and Second word.
- **Crowd:** yes, after the example. "Follow Jasper: tap its word and number", with keys labelled "the blue voice said
  this" and "sounds alike".
- **Strange voices:** yes.
- **Conversation:** mostly. The ambiguity in M2 and the wording in M6 can mark a careful listener wrong.

## What worked well
- Every step ends with a "Next: …" line saying exactly what to do.
- Examples mark the answer and label every foil.
- Feedback after a miss names the error ("“four” came from the other voice; Sasha said “five”. … lock on at the call
  sign.") and replays the phrase with its words on screen.
- A 3-try cap means no one gets stuck.
- The pause sheet says "Nothing is lost while you pause."
- On desktop the map sits beside the keys and everything fits within 768 px.
