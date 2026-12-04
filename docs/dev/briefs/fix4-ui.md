# Brief fix4-ui — texts that must match the build, Seek and Repair tutorials, a reload freeze (fix round 4)

Written 2026-12-04 by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`index.html`, `css/**`, `js/app.js`, `js/core/**`, `js/ui/**`, `js/ex/**`, `js/lab/**`, `js/game/**`,
`js/engine/items/seek.js`, `tests/unit/{core,lab,ui,ex,game}*`, `tests/e2e/**`; appending to
`docs/dev/progress/{shell,exA,exB,lab,game}.md`, `docs/dev/DECISIONS.md`, `docs/dev/requests.md`. Others now:
fix4-engine (rest of `js/engine/**`, `data/phon.js`, tools/audio/phon.py, engine tests and sims) and a guide builder
(`docs/guide/**`, `README.md`, `docs/dev/announcement.md`). Reviewers commit files under docs/dev/reviews/. Commit
only your paths.

## Read first
CONTRACTS-v1.1.md §0, §7 (R14–R17; R16 final: the level is descriptive and no text claims improvement except the
Lab's verdicts); docs/dev/reviews/RV11b-claims.md (all findings except C5, the README, which the guide builder owns);
/tmp/rv11b-freshC/FRESH-C.md (fresh player C: findings 1–14; its driver and screenshots are in that folder);
docs/dev/progress/{shell,exA,exB,game}.md (fix round 3 notes).

## Tasks
1. RV11b-C1 (high): Far's feedback after a miss at 2 m or more must state what the trial delivered: build the sentence
   from meta.acoustics.drrDb (voice louder than its echo, about as loud, or the echo louder by N dB), never "much
   louder" when it is not.
2. The other RV11b-claims findings in your paths: C2 (Repair Help: at the six-option step two options do not fit),
   C3 (Today card: answers, not trials, for Echo, Seek and Conversation), C4 (the welcome-back room gift names a
   room the player has not heard, or says what it is: the 20 responses are 6 rooms at several distances), C6–C14.
3. FRESH-C 1: a phone-profile reload about 0.5 s after "Finish session" froze the page in 3 of 5 runs (navigation
   never committed; no error; progress survived; never on desktop or mid-set). Reproduce with the fresh player's
   driver (/tmp/rv11b-freshC/driver.py, phone profile), find the cause (for example heavy synchronous work on pagehide
   or unload, a write loop, the playtest recorder), and fix it if it is the app's; if it is a headless artifact, say
   why you think so.
4. FRESH-C 2–14 in your paths: Seek's "Show the path" (say that it ends the board and counts as a miss, or make it a
   true hint that does not end the board on practice), Repair's tutorial and card text that must fit the items a
   beginner actually gets (call-sign phrases first, then sentences: check which stage plays which and word it so),
   Seek's Help opening on the game being played, tutorial practice answers that repeat the example, the week ring's
   "0 sessions" without a reason, the Today card wording, the Far diagram labels, the phone tutorial header, the test
   build's Note tab overlap, the welcome link's tap height, the Seek result header, a confirmation or clearer label for
   the tutorial's Skip, and the sticky header in the Exercises list.
5. More findings may come from the code and stimuli re-checks still running; the lead will send them.

## Working rules
CONTRACTS-v1.1 §0 (TZ=UTC commit with pathspec, last line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`,
no session links, never push, no home-folder paths). Look at phone (360×640, 390×844) and desktop screenshots of every
screen you change. Unit `node tests/unit/run.mjs`; browser suites through `tools/with-browser.sh python3
tests/e2e/run_all.py --only=<owner>` (shell, ex_a, ex_b, lab, game). No streaks; the Chimera text stays as it is.
You cannot message other builders: requests go into docs/dev/requests.md; say so in your reply. Append dated notes to
the progress files you touch. Reply in under 250 words: what changed per task, tests, open issues.
