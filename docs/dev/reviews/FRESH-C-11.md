# FRESH-C: fresh-player run of the Earshot test build (first scored trial of Seek, Far, Conversation, Repair, Crowd)

File tested: `/tmp/rv11b-base/dist/earshot-test.html?captions=1` (file:// URL), headless Chromium through `with-browser.sh`.
Profiles: phone 390x844 (touch, mobile, DPR 2) and desktop 1366x768 (mouse and keyboard). Date of run: 2026-12-04.
I judged only what is on screen. Answers were picked from the on-screen caption ("Test aid · said: …").

## How the times were measured

My own wall-clock time is meaningless (agent latency), so each estimate has two parts:
1. **App-imposed waits**, measured in a scripted run on a fresh desktop profile: the time from each tap until the next control
   is usable (audio length, demos, transitions). Phone runs gave the same waits within about 0.5 s.
2. **Human time** added on top: reading at about 3.5 words/s, 1 s per tap, 1.5 s per answer tap including the choice,
   1.5 s to look at a "Right" result, and a slow hearing-player trace for Seek (about 15 s for the 6.6 m practice line).

The clock starts at the tap on the exercise's **Play a set** button and stops when the screen shows "trial 1 of N".
Getting from home to that button takes 1–2 more taps ("Play one exercise", then a chip or a scroll for the lower cards), about 4–6 s.

## Times per exercise

| Exercise | Taps, card → trial 1 | App waits (measured) | Hearing player, right first time | One miss per practice step |
|---|---|---|---|---|
| Seek | 7 taps + 1 drag | demo 10.4 s; practice trace 8 s for a perfect straight trace | **~1:25** | **~2:00** if they give up with "Show the path"; **~2:20** if the 40 s timer runs out (one extra practice board) |
| Far | 11 | example 4.8 s; practice items 5.6 s and 4.9 s | **~1:05** | **~1:45** (a full miss gives "Try a new one": extra item); ~1:25 if the misses are only partly wrong |
| Conversation | 8 | example 11.2 s; practice 11.1 s | **~1:12** | **~1:40** (assumes a full miss gives "Try a new one", as in Repair and Crowd) |
| Repair | 11 | example 2.7 s; practice 2.4 s, 2.8 s, 2.2 s | **~1:05** | **~1:35** |
| Crowd | 14 | example 2.9 s; practice 2.5 s, 2.7 s, 2.6 s | **~1:13** | **~2:00** |

Shortcut: the tutorial's **Skip** button jumps straight into "trial 1 of N" (2 taps), with no practice.
Sum of app-imposed waits only (card → trial 1): Seek about 22 s, Far about 16.5 s, Conversation about 23.6 s,
Repair about 11.3 s, Crowd about 11.6 s. The rest is reading and tapping.
First scored trial, once on screen: answers unlock after 3.4 s (Repair), 4.0 s (Crowd), 5.9 s (Far), 9.4 s (Conversation).
The Seek board is live at once.

### Paths (identical on phone and desktop)
- **Seek**: Play a set → 5-step tutorial (step 2 is a 10 s demo; there is no hands-on step inside the tutorial) → Start the set →
  practice board (straight hidden line, "up to 40 s") → "Finished ✓ … Start the set" → **Seek, trial 1 of 6** (Trace, +9 dB, 1 corner).
  If the practice board fails, the result shows the path, with **Try again** as the main button and Start the set as the second;
  Try again draws a *new* line in another direction. The practice board is shown only once; later sets open on trial 1.
- **Far**: 6 steps: text → example (answer marked) → 2 practice items (2 taps each) → text → "You are ready" → **Far, trial 1 of 20: Distance**.
- **Conversation**: 5 steps: text → example (transcript and marked answers) → 1 practice item (question + "Who said it?") →
  text → ready → **Conversation, trial 1 of 10: Party noise**.
- **Repair**: 7 steps: text → example → 3 practice items (1 tap each) → text → ready → **Repair, trial 1 of 22: Lost part of the word**.
- **Crowd**: 7 steps: text → example → 3 practice items (2 taps each) → text → ready → **Crowd, trial 1 of 24: Level difference**.
- Miss rules seen: a partly right practice answer → feedback, an automatic replay "with the words", and **Continue**.
  A fully wrong answer → **Try a new one** (another item in the same step; seen in Repair and Crowd).

Would a hearing player know what to do? Yes at almost every step: each tutorial card ends with "Next: tap Continue" or
"Next: listen; when the sound ends, tap your answer". Answer rows are labelled ("First word / Second word", "Word / Number",
"Who said it?"). The weak spots are listed below: Repair's strategy text, and Seek's "Show the path" and help sheet.

## Welcome screen (wording and link)

- First launch, as a bottom sheet on the phone and a centred modal on the desktop: "Welcome to Earshot" · "A free listening
  trainer for loud rooms, distant talkers and unfamiliar voices." · "Earshot was built by the Chimera community on Discord." ·
  "You are invited to join us there:" · **discord.gg/chmr** · button **Start listening** (focused; Enter works) · × close.
- The link's href is `https://discord.gg/chmr` with `target=_blank`. Clicking it opened a new tab and the app stayed put.
  The new tab could not load here because the network is blocked.
- If the full welcome is not dismissed, it shows again after a reload. On a later launch a light sheet appears:
  "Built by the Chimera community on Discord. Join us: discord.gg/chmr" + **Continue** (one tap).
- The end of every tutorial repeats the invitation with a link. The footer link is on the home and exercise pages.

## Findings

### High
- **None confirmed.** One possible High (unconfirmed) is listed first under Medium.

### Medium
1. **Phone profile: intermittent freeze on reload after a session** (screen: session-done "#results" → reload).
   In 3 of 5 phone-profile reloads made about 0.5 s after "Finish session", the navigation never committed and the page
   stopped answering scripts. A forced kill was needed. On the phone it never happened before a session or mid-set (0 of 4).
   On desktop, 2 of 2 reloads after a session were fine, one of them from a page open about 300 s.
   No console error and no dialog was logged. The saved progress survived. I could not find the trigger: the three frozen
   phone pages had been open 75–500 s, and the two phone pages that reloaded fine had been open under 30 s. This may be a
   headless-emulation artifact. If it happens on a real phone (pull-to-refresh just after finishing a session), it is High.
2. **Seek: "Show the path" is a hidden give-up** (Seek practice board and scored boards, button under the board while tracing).
   The label reads like a hint, but tapping it ends the board at once as "Not finished ✕" and reveals the path. On a scored
   board it counts as a miss and moves to the next board ("Next board: the same level").
3. **Repair: contradictory strategy text** (Repair tutorial steps 1, 2 and 5; the exercise card).
   Step 1 says "In each sentence one word is lost … Hold the whole sentence in mind". The card says "hold the sentence, then
   repair it". But every item is a three-word call sign ("Daisy, pan, two"). Step 5 then says the name, word and number
   "give no clue to each other: listen for the word itself". A newcomer at step 2 has no idea what "daisy" and "two" are.
4. **Seek help opens on the other game** (Seek "?" sheet on a Trace board). "Seek: how it works" leads with
   "Search: what gets harder as you improve" (decoys, target size, pause between calls) before any Trace help. The Trace
   section is far below. The tutorial says "Seek has two games" but teaches only Trace. I did not check whether Search
   appears later in the set without an example.

### Low
5. Tutorial practice can be answered from memory (Far step 4: the first word "cab" repeats the example's answer.
   Repair step 3: "pan" again, with the same four options as the example).
6. Week ring says **"This week · 0 sessions"** on the session-done screen and on home after sessions that logged answers
   (all my sets were ended early, so this may be by design, but no text says why).
7. "Today" box: **"“2 of 80”: 2 trials done today"** after one Conversation trial (a trial "counts as 2").
   "A full block of up to 3 exercises a day; the others come on other days" can read as a daily limit (the app still let me play a 4th).
8. Far diagram: the dashed room outline runs through the "1 m" / "2 m" ring labels. At the 6 m scale the 4/6/8 m labels are about 5 px tall (Far tutorial step 4, trial screens).
9. Phone tutorial header truncates **"How to play: Convers…"** (test build: the playtest pencil takes the space).
10. Test build only: the vertical **Note** tab (26x72 px) overlaps the right end of "Start session" and the right edge of
    cards (home, exercise list, set summary). The tutorial pencil button is 36 px wide.
11. Light welcome: the inline **discord.gg/chmr** link is 123x19 px (short tap target on a phone).
12. Seek result screen: the header already reads "trial 2 of 6" while trial 1's result is shown.
13. Tutorial **Skip** (top right) goes straight into a scored trial 1 with no confirmation. The label does not say it skips the whole tutorial.
14. Exercise list on the phone: after a chip jump the header and Back link scroll away (no sticky header).

### What worked well
- Layout fits both viewports, with no horizontal overflow on any checked screen. Answer buttons are 180x48 (phone) and all
  real controls are at least 44 px, except items 10–11.
- Keyboard on desktop: Enter on "Start listening"; keys 1–4 answer row by row ("keys 1–4, top row first"); arrow keys trace in Seek.
  Phone text says "tap", desktop text says "click" or "pick".
- Misses get clear feedback: the words, why ("“van” came from the other voice"), an automatic replay with the words, and a
  next step. "I didn't catch it" is explained ("replays it louder and counts as a miss").
- Reload mid-set offers "Your session is waiting" / "Resume session". Ending a set before answering says "nothing was counted".
- No page errors or console errors in any session.

## Limits of this test
- No sound. Captions covered Far, Conversation, Repair and Crowd fully, but **Seek gives no caption or visual cue while
  tracing**, so its path cannot be found without hearing. To see the success screen I used something a player would not do:
  the first practice line turned out to be the same on every fresh profile (revealed once with "Show the path"), and I traced
  it on a new profile. My attempts to steer by output loudness or by the audio values the page sets were unreliable and are
  not used anywhere above.
- The full-miss rule ("Try a new one") was seen in Repair and Crowd. For Far and Conversation only partly wrong misses were
  tried (they give Continue); the full-miss estimates assume the same rule.
- Human times are estimates from measured waits plus a reading and tapping model, not from real players.

## Files (all in /tmp/rv11b-freshC/)
- `driver.py`, `c.py`, `tools/*.py|js`: driver, client and helper scripts.
- `phone/`, `phone2/`–`phone5/`, `desk1/`–`desk3/`: per-run `driver.log` (timestamps per action), `out-*.json`, `shots/`.
- Key screenshots: `phone/shots/001-001-first.png` (welcome), `phone2/shots/001-001-relaunch.png` (light welcome),
  `phone2/shots/007-007-seek-showpath.png` (practice fail), `desk2/shots/001-001-desk2-seek-result.png` (practice success),
  `phone2/shots/018-019-far-2c.png` (Far example, label overlap), `phone2/shots/042-041-rep-2.png` (Repair example),
  `phone2/shots/034-034-conv-2-end.png` (title truncation), `phone2/shots/012-012-seek-help.png` (Seek help),
  first scored trials: `phone2/shots/011-011-seek-scored1.png`, `028-029-far-scored1.png`, `039-039-conv-scored1.png`,
  `052-049-rep-scored1.png`, `063-058-crowd-scored1.png`, desktop `desk1/shots/005-004-desk-crowd-trial1.png`.
