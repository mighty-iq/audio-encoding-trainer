# FRESH-12b: fresh-player re-test (1.2 fix round)

Date: 2026-12-17, 22:47–23:23 UTC (clock: `date -u`).
Tester: a fresh agent that saw only screenshots and visible text. No source, repository file or document was
opened. To check the output path I listed the file names in `docs/dev/reviews/` once; I opened none of them.

Builds: release `/tmp/fresh12b/earshot.html` (playtest off) and test `/tmp/fresh12b/earshot-test.html`.

## Method

- Playwright, Chromium headless, `--autoplay-policy=no-user-gesture-required`, run only through the browser-slot
  wrapper. A new context for every run. Phone: 390×844, touch, device scale 2, mobile, a generic Android Chrome
  user agent. Desktop: 1366×768, a generic desktop Chrome user agent.
- Reading model: before each action, wait until the words of newly visible text are read at 230 words a minute
  (careful) or 300 (brisk). Counted text = text nodes inside the viewport, not covered by an overlay and not
  visually hidden. A line counts again when it left the screen for more than 1 s (the answer options after each
  sound). Reading overlaps the app's own sound time. No motor or decision time was added (15 taps to the first
  scored answer; add about 0.5 s a tap if wanted). The clock starts when the file is opened.
- On desktop the small key digits on the options (1–4) count as words: about 4 s of the careful desktop total.
- First pass by guessing; the tutorial serves the same three items on every fresh profile, so the timed passes
  answered them right. The first scored trial's item changes per profile and was guessed. That does not change
  the time to the answer.
- No page errors, no console errors and no network requests in any timed run.

## A1: release build, time to the first scored Crowd trial and answer

Path (same on phone and desktop): welcome sheet → "Start listening" → Home → "Start session" → "How to play:
Crowd", steps 1–5 → "Start the set" → "Crowd, trial 1 of 24: Loudness gap". Each step needs only the main button.

| Run | Open → tap on welcome | Home | Tutorial (5 steps) | Trial → answer | **First scored trial** | **First scored answer** | Words read |
|---|---|---|---|---|---|---|---|
| Phone, careful 230 wpm | 10.7 s | 23.6 s | 86.8 s | 17.3 s | **2:01** | **2:18** | 505 |
| Phone, brisk 300 wpm | 8.3 s | 18.1 s | 67.6 s | 13.2 s | **1:34** | **1:47** | 505 |
| Desktop, careful 230 wpm | 12.2 s | 36.4 s | 96.7 s | 19.8 s | **2:25** | **2:45** | 592 |
| Desktop, brisk 300 wpm | 7.7 s | 27.4 s | 74.2 s | 15.2 s | **1:49** | **2:05** | 600 |
| Phone, no reading (app time only) | 1.9 s | 1.0 s | 27.1 s | 4.1 s | 0:30 | 0:34 | — |

Largest reading blocks (careful, phone/desktop): Home 87/134 words (22.7/35.0 s); tutorial step 1 with its
example answer screen 107/111 words (27.9/29.0 s); the first scored trial screen 64/73 words (16.7/19.0 s);
step 5 40 words (10.4 s); welcome 34 words (8.9 s).

First pass by guessing: in one pass all three tutorial answers were partly right, so "Continue" came each time.
In another, a fully wrong answer at step 4 replaced "Continue" with "Try a new one": one more item, about
20 s more for a careful reader.

## A2: test build, phone, surprises opt-in to a trial that holds a surprise

Opt-in: **6 screens, 7 taps, 391 words** (431 with the test-build-only paragraph), not counting the footer
(8 words a screen). About 1:42 of reading at 230 wpm, 1:18 at 300 wpm, plus the preview sound (under 5 s).

| Screen | Words | Tap to go on |
|---|---|---|
| Home card "Surprises are ready in Crowd, Conversation and Repair" | 41 | See how it works |
| Step 1 of 4 "A listening game with surprises" | 99 (+40 test-only) | Hear the loudest one |
| Step 2 of 4 "Hear the loudest one first" | 53 | Play it, then Next ("Go on without it" before playing) |
| Step 3 of 4 "Before your first surprise" | 78 | Got it |
| Step 4 of 4 "Your settings" (Soft, all eight kinds) | 37 | Done |
| Confirmation "Surprises: Soft" | 43 | Done |

Then: Home → "Start session" → the 5-step Crowd how-to (a fresh profile; surprises never play in tutorials) →
the first surprise came in **trial 5 of 24** of the first Crowd set. Its answer screen adds "Say that again /
without the surprise" and "Lean in / the voice louder" (48 words with their rule). The feedback shows a siren bar
on a timeline and "After the siren: 0 of 2." Surprises came in trials 5, 7, 8, 12, 15 and 18.

## B: test build, phone, Wild Night and Storm

- **Wild Night opens.** "Play tonight’s Wild Night" → "How to play: Conversation" (a stop never played) → after
  Skip, "Wild Night · A conversation at the party, trial 1 of 2: Party noise". Pause → "Stop surprises" is the
  first button.
- **Storm opens.** "Storm is a mode for that" → Storm page → "One Storm session" → "How to play: Seek" → Seek
  practice → End set ("Next: Far.") → "Far, trial 1 of 20". Pause in Far has "Stop surprises" first. Seek's
  Pause has none, which fits because Seek has no surprises.
- **Is "Stop surprises" easy to find?** In Pause, yes: it is the first button, with one line of explanation, in Crowd, Wild Night and
  Storm's Far. Between trials it comes late (M3).

## Findings

Counts: **high 1 · medium 4 · low 17**.

| # | Sev | Task · screen | Exact text on screen | Suggested change |
|---|---|---|---|---|
| H1 | high | A1 · whole path | Careful reader 2:18 phone / 2:45 desktop to the first scored answer; brisk 1:47 / 2:05 (goal 1:50 careful). | Take Home out of the first path (M1: −24 s phone, −36 s desktop) and trim step 1 (M2: about −5 s). The phone then lands at about 1:50; desktop at about 2:04 still needs a shorter first trial screen. |
| M1 | medium | A1 · welcome → Home | "Start listening" leads to Home, not to listening. Home then costs 23.6 s phone / 36.4 s desktop, incl. "Measuring your first week. Then your level counts the rungs you handle: steps on each exercise’s ladders, venues mastered and Trace ceilings, each seen on two training days." | On first launch let "Start listening" open the Crowd how-to directly. Hide the level, plan, daily-minute and weekly cards until the first set is done. |
| M2 | medium | A1 · tutorial step 1 (example) | 107/111 words: "The right answer has a ✓", sub-labels under all eight options ("the blue voice said this", "sounds alike", "the answer", "another number") and "Next: listen; when the sound ends, the answer is marked." | Label only the answer and the blue voice's two words; drop "sounds alike", "another number" and the "Next:" line. |
| M3 | medium | A2/B · feedback between trials | Opt-in: "“Stop surprises”, between trials or in Pause, ends them for the session". Wild Night: "The stop control works here too, between trials." The button appears only once the automatic replay ends: 0.0 s after a right answer, 3.5–5.5 s after a wrong one, 6.3–6.8 s after the two surprise trials measured. A player who taps "Next" sooner never sees it. | Show "Stop surprises" at once on every feedback screen of a set with surprises (or at least after a surprise trial), away from "Next". |
| M4 | medium | B · Storm session | "One Storm session" opens "How to play: Seek", though Seek is not under "Where Storm plays for you now". The trials that follow show "Far · Distance · 1 m · Surprises", and nothing says Storm. | Add a "Storm" chip in the trial header, like "Surprises". Start with an exercise from the Storm list, or say on the page that the others play as Edge. |
| L1 | low | A1 · step 1 | "Follow the red dot: it says its call sign, a name, then a word and a number." (reads as four things) | "…it says its call sign (a name), then a word and a number." |
| L2 | low | A1 · answer screens | Phone "Your answers, one per row:"; desktop "Your answers, one per row (keys 1–4, top row first):". Each group is a 2×2 grid, and both groups use keys 1–4. | "Pick one word and one number" / "Keys 1–4: the word, then the number." |
| L3 | low | A1 · step 2 answer stage | "Next: listen; when the sound ends, tap your answer." stays after the sound has ended. | Hide it, or switch to "Now tap your answer." |
| L4 | low | A1 · step 4 | "Now a voice of the same sex talks over it." | "…talks over the red voice." |
| L5 | low | A1 · first scored trial | "The two voices 7 dB apart" plus "Loudness gap". dB is not explained, and nothing says which voice is louder. | "Voices 7 dB apart (either may be louder)". Drop the duplicate "Loudness gap" line. |
| L6 | low | A1 · feedback after a wrong answer | "Again, with the words…" replays on its own while "Again, with the words" and "“Jasper” alone" are greyed and "Next" is live. | Add "(replaying; Next skips it)". |
| L7 | low | A1 · tutorial, fully wrong answer | "Not quite" + "Try a new one" replaces "Continue", and nothing says what lets the player pass. | "Get one of the two right to go on", or offer "Continue" after two tries. |
| L8 | low | A2 · step 1 of 4 | "Where: training sets (not in Path or Free mode) and two Lab check-ins that say so first; never in tutorials or the daily minute." | Drop the mode names a newcomer has not met: "in normal training sets and two Lab check-ins (they say so first)…" |
| L9 | low | A2 · step 2 of 4 | "Full, the stronger setting: its loudest surprise, over a voice." Full and Soft are named before the player learns there are two strengths. "Play it" plays Full, though step 4 picks Soft. | "Two strengths: Soft (suggested) and Full. Hear each one’s loudest:" with "Soft’s loudest" first. |
| L10 | low | A2 · step 3, surprise feedback | "Find the voice again by its pitch and timbre, then the words." | Plainer words: "by how it sounds (high or low, its colour)". |
| L11 | low | A2 · step 4, confirmation | "Done" is what switches surprises on (no button says turn on). Then a second "Done". "The Lab’s Through check" is not explained. | Step 4 button "Turn on"; one line on what Through is. |
| L12 | low | A2 · Home after opt-in | "Surprises now also come in Far", right after the confirmation said "They come in your next Crowd, Conversation, Repair or Far set." (may be test-build only) | Skip the Far card when Far was already listed. |
| L13 | low | A2 · surprise trial, answer screen | "Say that again / without the surprise", "Lean in / the voice louder". Their rule ("Once a set each; a word you catch after either counts half.") is below the fold at 390×844. | Put "counts half" in the sub-labels, or the rule just under the buttons. |
| L14 | low | A2 · first Crowd set | All six surprises in 18 trials were sirens, while step 4 says "Kinds · All eight on". | If this is by design, say so ("first surprises: sirens"). Otherwise check how kinds are picked. |
| L15 | low | B · Pause (all exercises) | "Stop surprises ends them for the rest of this session; this trial goes on without its sound." ("its sound" reads like the voice) | "…this trial goes on without the surprise." |
| L16 | low | B · Wild Night page and trial | "the scene changes you have met come and go"; "The stop control works here too, between trials." (unnamed); "Night code n1-2026W51-9yrc-g1" (unexplained); "Everything you have met", though two of three stops were never played. Header cut to "Wild Night · A co…" with a bare "+11.5 dB". Skip dialog "its first trial counts" against "It never moves your levels." | Name the control "Stop surprises", say what the night code is for, label the dB chip and shorten the header to the stop name. |
| L17 | low | B · Storm page | "in Crowd who to report may come after the sound", "once past its first stage of variety; until then it plays as Edge". The page never says whether surprises are part of Storm. | Short plain sentences; one line on surprises in Storm. |

## Notes (not counted)

- Seek practice on the emulated phone says "press on the ring and drag with the mouse, or press an arrow key".
  Headless emulation reports `pointer: fine` and `hover: hover`, so this may not happen on a real phone. Crowd's
  "tap" wording follows touch support instead, so the two can disagree on touch laptops.
- A bot answer within half a second drew "That was fast — did you hear it? This one is set aside, not scored."
  The timed passes answered 7–20 s after the options appeared and were scored.
- Screenshots and logs are in the tester's scratch folder (for example `p_careful_after_scored1.png`,
  `t_play1_fb05.png`, `t_17_fb_with_stop.png`, `t_33_storm_far_first.png`, `run-p_careful.json`).
