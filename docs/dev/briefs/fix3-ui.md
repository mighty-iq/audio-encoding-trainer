# Brief fix3-ui — the first two minutes, Seek's tutorial, Lab and texts (fix round 3)

Written 2026-12-04 01:10 UTC by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`index.html`, `css/**`, `fonts/**`, `js/app.js`, `js/core/**` except `store.js`, `store-merge.js`, `store-schema.js`,
`loader.js`, `pwa.js`; `js/ui/**` except `packgate.js`, `session-store.js`; `js/ex/**` (every exercise view,
including js/ex/conversation.js); `js/lab/**`; `js/engine/items/seek.js`; `tools/build-index.mjs`,
`tools/build-licences.mjs`, `tools/build-single.mjs`; a new `licences/` folder for licence texts; `tests/unit/{core,lab,ui,ex}*`
except store and pwa tests; `tests/e2e/**` except `shell_packs.py`, `pwa.py`, `game_*.py`; appending to
`docs/dev/progress/{shell,exA,exB,lab}.md`, `docs/dev/DECISIONS.md`, `docs/dev/requests.md`.
Others in the same checkout now: fix3-items (item generators, stimuli), fix3-conv (Conversation questions and
js/engine/items/conversation*.js), fix3-engine (typed scorer, learner, planner), fix3-game (js/game), fix3-core
(packs gate, loader, storage, service worker, js/ui/packgate.js, js/ui/session-store.js). Commit only your paths.
When another builder needs index.html regenerated (a script added or removed), the lead tells you: run
`node tools/build-index.mjs --rev HEAD` after their commit and commit index.html.

## Read first
CONTRACTS-v1.1.md §0, §1, §7; docs/dev/reviews/FRESH-A-11.md and FRESH-B-11.md (all findings except Conversation
content, which fix3-conv owns); docs/dev/reviews/RV11-claims.md (C11-03, 05, 06, 07, 08, 10); docs/dev/reviews/
RV11-code.md (L5); docs/dev/reviews/RV11-stimuli.md (S11-04); docs/dev/progress/{shell,exA,exB,lab}.md.

## Tasks
1. Seek (FRESH-B H1, M5 and its Seek Lows): a marked example before the first timed board (about 10 s: on the path vs
   off it, with what the sound does), say how a board ends, a visible time bar while tracing, a playing state on
   "Hear the voice" and whether it is needed before sliding, a warning that paths turn ("1 corner"), practice boards
   not counted as "trial 1 of 6", the pause sheet agreeing with the header, mouse and keyboard wording on desktop
   (no "finger"/"Touch" for a mouse; arrow keys named before tracing; a mouse drag works after keyboard tracing).
   Fix the feedback that says "80 % of the path traced" when the trail never entered the corridor
   (js/engine/items/seek.js scoring and its text). Target: a hearing player reaches the first scored board in ≤ 2:00.
2. The first two minutes in every exercise: Far's tutorial (FRESH-A M4: first and slowest; fewer steps, a near miss
   moves on, shorter waits) and Conversation's (M5: about 52 s of audio and 350 words to read) fit two minutes for a
   hearing player who misses once per step; the Voices tutorial starts with a clearly different pair (FRESH-B M2);
   Repair's wording matches its items (FRESH-B M1; fix3-items is reshaping Repair's sentences under R14: ask the lead
   for the new shape before you write the Help); the first tap shows a clear selected state and fills "Your answers:"
   (FRESH-A M3); "Try again" replays the same item or says it is a new one; tutorial retries never repeat a phrase
   whose words were just shown; the tutorial-end Discord link is a ≥ 44 px target; "I didn't catch it", the "New"
   chip and the desktop 1–4 keys are explained where they first appear; the set summary's lone "✕" reads as a miss,
   not a close button; after a fully right answer the next trial waits long enough to read the feedback (or for a
   tap); Echo's "Who was calling?" is unambiguous and a picked answer is clearly marked.
3. Home and Exercises: Exercises easier to reach on a phone (FRESH-B: 1.6 screens down), Conversation findable;
   explain "1 of 40" on the Today card.
4. Lab (FRESH-B M3, M4 and Lab Lows): "End without saving" on an unstarted run does not close the day's baseline
   block; results say which way is better and never "give or take 0 dB" next to "only approximate"; one counter on
   the intro; Digits lets a player correct the third digit before it submits; C11-07 ("How loud the other voices can
   be … Lower is better" in probes-11.js:71 and probes.js:198).
5. Texts: C11-03 (Far and Echo Help: a real recording joins about 45 % of trials), C11-05 (the fast-answer wording in
   results.js and widgets.js; the same wording in js/engine/answers.js:199 belongs to fix3-engine), C11-06 (About:
   typed answers exist), C11-08 (Far: a bet, not a fact), C11-10 (no "rest days" claim; sleep between sessions is
   what the notes support); FRESH-A jargon list; headers cut off at 360 and 390 px ("…ented voice, +10 dB", "Speech vs
   th… +11.5 dB", the Voices header).
6. S11-04: the Apache-2.0 text (AIR room responses) and the SCOWL and WordNet notices travel with the app: add them to
   the sources of tools/build-licences.mjs (new files under licences/; the notices' wording is in LICENSES-ASSETS.md
   lines 128–148), regenerate js/ui/licence-texts.js, keep `--check` passing.
7. Typed feedback (fix3-engine's request): a slot that comes back with kind 'hedge' (correct false, note "two
   answers: pick one") shows its note; answerbox.js markTyped() today shows notes only on right slots.
8. RV11-code L5: the logged n and correct of a set count the same trials (set-aside and "not there" trials either in
   both or in neither; say which).

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Look at phone (360×640, 390×844) and desktop screenshots of every
screen you change. Unit `node tests/unit/run.mjs`; browser suites through `tools/with-browser.sh python3
tests/e2e/run_all.py --only=<owner>` (shell, ex_a, ex_b, lab; rerun a timing-only failure alone). Requests:
SendMessage to "main" plus a line in docs/dev/requests.md. Append dated notes to the progress files you touch. More
findings may come from two reviews still running; the lead will send them. Reply in under 250 words: what changed per
task, time to first scored trial per exercise (estimate), tests, open issues.
