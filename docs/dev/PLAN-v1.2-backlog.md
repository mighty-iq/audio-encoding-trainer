# PLAN v1.2: backlog of open 1.1 items

Written 2026-12-10 16:54 UTC from the code at 9c719f5 (release 94a6df8 plus docs). Sources: DECISIONS.md, the RV11b
reviews, FRESH-C-11, RV11-play and RV11-a11y, STATE and VERIFY. Each item was looked for in the current code; items
I could not confirm either way are marked "unverified". Sizes: S under an hour, M a few hours, L a day or more.

## Open items (sorted by player impact)

| Id | Source | Description | Impact | Files | Size |
|---|---|---|---|---|---|
| B-01 | DECISIONS 2026-12-04 08:49 (RV11b-science H2) | Echo asks one typed question per message: the per-question answer boxes, mixed-format scoring and a per-slot typed model are not built, so Echo's typed step is reached only where the plan can hold the 0.65 floor (rarely) | medium: typed answers are the strongest no-guessing format and Echo is where memory work lives | js/ex/echo.js, js/ui/answerbox.js, js/engine/typed.js, js/engine/answers.js, js/engine/flow.js | L |
| B-02 | DECISIONS 2026-12-04 04:58 (R16 second amendment) | The Earshot level check is not met: a non-learner's level change from day 28 to 56 is 27-88 % of an improver's (new seeds 43-90 %), mostly rungs of exercises first measured late; the number can still rise for someone who has not improved | medium: the level is the headline of the game layer and must not flatter | js/game/window.js, js/game/marks.js, tests/unit/game-simlib.mjs | L |
| B-03 | RV11b-stimuli S11b-03 (second route) and STATE open questions | Repair's gap length still partly tells the ending to a player who remembers every ending (remember-every-length responder about 0.40 vs 0.25 chance); the masked span independent of the ending needs the audio engine to insert time | medium: weakens the "sound decides" claim for long-term players | js/audio/, js/engine/items/repair.js, js/ex/repair.js, tools/audio/ | L |
| B-04 | RV11b-science R13 and DECISIONS 2026-12-03 21:48 | Conversation has a small pool (69 exchanges, 62 scored); long-term players will meet repeats, and the memory-proof design leans on rotation | medium: a daily player runs through the pool in weeks | tools/audio/ (content, render_conversation.py), data/, js/engine/items/conversation.js | L |
| B-05 | STATE open questions, owner's brief 2026-12-03 | D9 melody (lilt) stays off until the owner's blind check passes; the checklist for 1.1 was never tapped | medium: one of the owner's "dials" is unavailable; owner action, then S to enable | js/audio/ (lilt gate), docs/research R11 | S (after the owner's answer) |
| B-06 | STATE open questions | Single file is 28.86 MB (limit about 28-32 MiB); no real-phone report of load time or memory on the owner's phone with the release file | medium: a failed load on a mid-range phone loses the whole player; nothing measured on a device | tools/build-single.mjs, data/ packs | M (pack levers) |
| B-07 | RV11b-science M1 (DECISIONS 2026-12-04 09:27) | Edge plans run easy: observed accuracy about +0.03 above plan (Far +0.04 to +0.05), cause measured, plan unchanged | low to medium: the default mode sits a little below the edge, mainly in Far | js/engine/dials.js, js/engine/learner.js, tests/sim/run.mjs | M |
| B-08 | RV11b-code L1b, STATE, VERIFY | Storage passes the 2.2 M-character budget near day 750; Lab runs, weekly entries and season cards are uncapped; the year test leaves out the game window | low now, medium after year two: a long-term player gets only "Export a backup soon" | js/core/store-merge.js, js/game/weekly.js, js/game/season.js, js/lab/, tests/unit/core.budget.test.mjs | M |
| B-09 | RV11b-science L8 | Non-learner drift: crowd.tmr estimate +1.49 steps (n 13), median absolute shift 1.17 vs the 0.5 header target | low to medium: a stalled player's Crowd dial can read too high, feeding B-02 | js/engine/learner.js, tests/sim/drift.mjs | M |
| B-10 | RV11b-science L1, L2, L10 | R15 holes that give no gain (a function word is never a second guess, "can" in Crowd words, number slots ignore non-number options, a one-edit pool word is excused); held-out misses on homophones and "oven stove"; Conversation caught-any-word responder margin only 0.010 | low: only one direction passes, committing scores the same; the margin matters when texts change | js/engine/typed.js, tests/sim/answers.mjs, tests/sim/conversation.mjs | M |
| B-11 | RV11b-stimuli S11b-05 | About 3 % of new clips pass on one recogniser pass that a few silent milliseconds flip (6 of 194 sampled lost a scored word); a second pass or a second recogniser was reported, nothing re-rendered | low: those clips may be a little harder to hear, uncounted | tools/audio/pack.py, tools/audio/asr_margin.py | M |
| B-12 | RV11b-stimuli S11b-04 | Six-option step: a guesser who learns which words are ever an answer reaches 1/4 (like the memory floor); rhyme-majority is 1/6 | low: inside R14's target, documented | js/engine/items/common.js, js/engine/vocab* | S (document) or M |
| B-13 | RV11-a11y L8, RV11-play P12 | Condition names "Other-language model" (js/ex/strange.js:20) and "Level difference" (js/engine/stage.js:50) are jargon; the bar beside them uses plain words | low: reads oddly, nothing breaks | js/ex/strange.js, js/engine/stage.js | S |
| B-14 | RV11b-code L3b | A fixed set (Daily minute, yardstick) loads its exercise's whole pack list as well as its own clipPacks; first-day Daily loads beds for nothing | low: extra download, mostly on first visits | js/ui/packgate.js (parse joins w.exId with clipPacks) | S |
| B-15 | RV11b-code L4b, RV11b-science L3 | Day comparisons by equality (js/engine/stage.js:306 and :316, js/engine/path.js:91) and marks by calendar day rather than the sitting day: a clock set back or a sitting across midnight can confirm a step on two "days" | low: rare | js/engine/stage.js, js/engine/path.js, js/game/marks.js | S |
| B-16 | FRESH-C-11 Seek, Medium list (open part) | Seek's tutorial has no hands-on step; with a miss a new player needs about 2:00 to 2:20 to the first scored board (the other exercises 1:35 to 2:00) | low: two-minute start missed only for Seek with misses | js/ui/tutorial.js, js/ex/seek.js | M |
| B-17 | RV11b-science L6, L9, L4; RV11b-stimuli S11b-10 | Checks and numbers: R16 note quotes 22-57 % (new seeds 40-80 %); R7 beds have no margin (exactly 4 hearings a fortnight); tests/sim/items.mjs row rule (n >= 20) flags noise rows; the guide's honest-start figure was updated to about 4 % (the item is the rule) | none for players: protects the next release's checks | tests/sim/items.mjs, docs/dev/CONTRACTS-v1.1.md | S |
| B-18 | DECISIONS 2026-12-08 09:51 | Playtest frame sampler keeps a sample during which the page became hidden (the owner's 10.75 s gap) | none: playtest is off at release; the owner's test builds only | js/core/playtest.js sampleFrames | S |
| B-19 | RV11b-claims Notes for the lead | After each set the news lists level-up lines from the posterior mean ("Distance: 3 m to 4 m"), not through the R16 window; they make no gain claim in words. Unverified in the current code | low: could read as growth the level does not count | js/game/milestones.js, js/game/record.js | S |
| B-20 | CLAUDE.md map, dead ends | Repository rename and Pages switch need the owner (gh token invalid, API refused); a rename changes the Pages address and needs the guide and announcement rebuilt | none for play; admin | repository settings, docs/ | S (after owner) |

Unverified, not counted above: RV11-a11y L3 (Loading status region inserted with its text), L4 (typed marks in the
live text), L10 (consent checkbox size); RV11-play P9 (Strange stays in the blocked stage for a long run), P11, P13,
P14; FRESH-C 6 ("This week · 0 sessions" with no explanation) and its test-build items. They were routed to fix round 3
and 4 builders but I found no line saying each was closed.

## Checked and found fixed

| Item | Fixed by |
|---|---|
| S11b-01 Voices last-answers shortcut | a5f04b1 |
| S11b-02 training near Lab probe sentences | a26c86e |
| S11b-03 first route (endings matched in syllables and length) | a26c86e |
| S11b-04 six-option extras | a5f04b1, a26c86e |
| S11b-06 inverted word times; S11b-07 "cracker" | a26c86e (tools/audio/fix_wt.py) |
| S11b-08 call-sign wording ("Follow the voice that says ...") | 68f0feb |
| S11b-09 AIR MIT notice; S11b-10 single-file limits | bb800e5, 68f0feb |
| RV11b-code H1b, L2b (Voices pack draws) | e466f7a |
| RV11b-code H2b (Path mode and Conversation; failure causes) | 41e459e, d8fac30 |
| RV11b-science H2 (typed floor) | 823dd34; H3 (real words as typos) 06d95c6; H4/H1 guide numbers 97e949f, b1cccc9 |
| RV11b-science L5 (Conversation per player in sims) | 5b978fa |
| RV11b-claims C2 (Repair Help), C3 (Today line), C4 (room gifts), C6, C9, C10, C12, C13, C14 | 68f0feb, 84d5f5f, d88f2cf; checked in the current text |
| RV11b-claims C5 (README: What's new in 1.1, nine exercises, six-block baseline) | checked in README.md; "in real units" is gone from the lead line |
| RV11b-claims C7 (Trace ceilings), C8 ("a rung, once counted, stays counted") | 84d5f5f, text checked in screen-progress.js |
| FRESH-C 1 (reload freeze) | 9724b01, 4148cee (render-native waits for HRTF data) |
| FRESH-C 2, 3, 4, 7, 8, 9, 11, 13 (Seek give-up label and Help, Repair texts, Today, rings, header, link size, Skip) | 121738c, f84de0a, 84d5f5f, d88f2cf, fix3-ui |
| RV11-play P15 ("Skip the rest"), P16 (no plateau card in a fresh-ears sitting) | js/ui/listen.js, js/engine/plateau.js (fix round 3) |

The RV11b-claims Low items C11 (yardstick card wording after a tier move) was not re-found open or fixed in my
check; treat it as unverified with the list above.

## Status during the 1.2 build (lead, from builder reports; 2026-12-11 01:13 UTC; the M7 reviews verify)

| Item | Status |
|---|---|
| B-01 | Done: engine side (engine12, 7eaa19e; Echo's typed share 0 → 14.3 % in sims), answer boxes (shell12, 67be7c9) |
| B-02 | Closed by design (DECISIONS 2026-12-11 01:13 UTC): the level counts what a player handles now and makes no growth claim |
| B-03 | Done: gap responder 0.40 → 0.24–0.27 (engine12, item side); renderer (audio12) |
| B-04 | On the web: conversation2 adds 64 exchanges (stimuli12, pass 2 running); the offline file keeps the 69 (B-06) |
| B-05 | Unchanged: lilt stays behind the owner's blind check |
| B-06 | Decided (DECISIONS 2026-12-11 01:06 UTC); wired in 8671671 (30.96 MB); parity12 running |
| B-07 | Open: +0.022 for stalled players, Far/Repair/Crowd +0.04 for mixed learners (engine12); for M7 |
| B-08 | Done: store v3, three-year peak 2.02 M of 2.2 M characters (shell12, 6732bd7) |
| B-09 | Open: crowd.tmr +1.05 / +1.25 steps for stalled players (engine12, three tries recorded); for M7 |
| B-10 | Done (engine12): two-candidate hedging right 0 % in every exercise |
| B-11 | Running: padded recogniser pass (stimuli12) |
| B-12 | Documented at the six-option extras (engine12, js/engine/items/common.js) |
| B-13, B-14, B-18 | Done (shell12, 3e68416) |
| B-15 | Done: sitting days in stage.js, path.js, plateau.js and the 1.2 modules (engine12); marks by sitting day (game12) |
| B-16 | Done (shell12, 836b32d) |
| B-17 | Not reported by any builder; for the M7 claims and science reviews |
| B-19 | Done (game12): news lines through the R16 window, no growth claims |
| B-20 | Owner only (unchanged) |
