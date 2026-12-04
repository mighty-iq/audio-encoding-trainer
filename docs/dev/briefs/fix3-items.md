# Brief fix3-items — memory must not answer (R14), plus the stimuli review's other item findings

Written 2026-12-04 01:05 UTC by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`tools/audio/**` except `tools/audio/content_conversation.py`; `data/**` and `audio/**` (generated only, never by hand);
`js/engine/items/**` except `conversation*.js` and `seek.js`; `tests/sim/items.mjs`, `tests/sim/shortcuts.mjs`,
`tests/unit/engine-items*` (new files of yours are fine); `docs/dev/STIMULI.md`, `LICENSES-ASSETS.md`;
appending to `docs/dev/progress/stimuli.md`, `docs/dev/progress/engine.md`, `docs/dev/DECISIONS.md`,
`docs/dev/requests.md`. Other builders working at the same time in the same checkout: fix3-conv (Conversation
content: `tools/audio/content_conversation.py`, `js/engine/items/conversation*.js`), fix3-engine (typed scorer,
learner, planner), fix3-game (`js/game/**`), fix3-ui (shell, exercise views, Lab, Seek). Commit only your paths.

## Read first
CLAUDE.md; docs/dev/CONTRACTS-v1.1.md §0, §1, §5, §7 (rulings R4–R17; R14 is your task); docs/dev/reviews/RV11-stimuli.md
(all of it); docs/dev/reviews/RV11-science.md (Low list: R7 beds share, Strange 'frequent' responder, Echo "bus to");
docs/dev/progress/stimuli.md and docs/dev/STIMULI.md (pipeline, dead ends: single TTS words and words cut from
phrases without pauses are unusable); docs/dev/PLAN-v1.1.md A2, A3, D4; tests/sim/items.mjs.

## Task 1 — R14, memory must not answer (the main task)
The reviewers measured, at the 1.1 dose, week-4 memory-responder scores of 0.87 (Far), 0.82 (Repair), 0.73 (Crowd),
0.70 (Strange) against chance near 0.2, and a Crowd responder that uses only the call sign on screen at 0.456 vs
0.194. Make every scored slot need the sound, as R14 defines it:
1. Put R14's memory responder into tests/sim/items.mjs (and the call-sign-only responder of S11-02 into
   tests/sim/shortcuts.mjs). Strict cue model: for each scored slot, everything else in the item counts as heard,
   plus the prompt on screen and the voice; most specific remembered cue first. Report per exercise and week, low- and
   high-variety profiles, default options and the six-option step. Keep the replay rate as information.
2. Cue-matched foils (R14 a) in the generators, through the shared slot helper where possible.
3. Crossed item sets (R14 b), exercise by exercise, re-texted and re-rendered with the existing pipeline. Suggested
   shapes (you decide after measuring; log each choice in DECISIONS.md):
   - Crowd call-sign phrases: per (voice, name) used in one-voice runs, a crossing of a rhyme family of nouns × a set
     of numbers (for example 4 × 4), fewer names per voice; maskers keep using other phrases.
   - Far: per template, a crossing of two confusable noun sets so that each keyword's cue (template + the other
     keyword) has ≥ 4 partners; or score one keyword per sentence over frames with ≥ 4 completions.
   - Repair: frames shared by ≥ 4 final words. High-predictability items cannot be both predictable and crossed:
     replace them by class-constrained frames (the context narrows to a kind of thing; hearing decides among ≥ 4 that
     fit), and keep Repair's teaching point (context helps, the sound decides) in its texts (ask fix3-ui by request
     for any Help wording change).
   - Strange (SUS): crossings so that each scored keyword's cue has ≥ 4 partners, or fewer scored keywords per sentence.
   - Echo: template values crossed; cue-matched foils may suffice (0.354 vs 0.25 now).
   - Natural recordings (LibriVox, conversations' audio): R14 c. Mark such a trial `meta.memoryPossible = true` when
     the player has heard the item before; fix3-engine makes the learner and plateau skip those trials, fix3-game the
     marks and level. Set nothing else in shared shapes without a request.
   Order by how real the shortcut is for a person: Crowd (name on screen), Repair (frame fully audible), Far, Strange,
   Echo. Render on the 2 CPUs one heavy job at a time (others run tests); resumable as before.
4. Budget: single file (`node tools/build-single.mjs`) ≤ 31.0 MB; first session ≤ 3.6 MB compressed (S11-08 method);
   drop replaced clips. Every shipped clip passes the recogniser check on its decoded MP3; licence ledger and credits
   regenerated; validate.py passes; packs ↔ manifest; train/probe separation unchanged (Lab probes untouched).
5. Acceptance: R14's targets in every exercise and week; the solvers still 0 failures; every other responder in
   tests/sim (shortcuts, answers, levels) as before or better; unit tests pass.

## Task 2 — the other findings in your paths
S11-04 licence texts: add the Apache-2.0 text (AIR responses) and the SCOWL and WordNet notices to the sources that
tools/build-licences.mjs reads, or send fix3-ui (owner of tools/build-licences.mjs) a request naming the files;
S11-05 Far answer-frequency cue; S11-09 room reverb measured in the speech band (labels or dial steps); S11-11 "dong"
and "deaths"; S11-12 credits labels; RV11-science Low: R7 beds share 27–41 % vs 45 % and the "I didn't catch it"
replay taking a stretch to 5 hearings; Strange 'frequent' responder +0.065–0.072 in 3 bins; all 10 Echo "bus to"
messages asking "Where is the train going?". S11-06: add the six-option step to the sims.

## Working rules
CONTRACTS-v1.1 §0 (commit command with TZ=UTC and pathspec, `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
as the last line, no session links, never push, no home-folder paths in any committed file). Publish packs atomically
(build aside, validate, then swap) so other builders' tests never see a half-written data/ or audio/. After
`data/` or `audio/` change, if the list of scripts changed (a pack added or removed), message the lead (SendMessage to
"main"): index.html belongs to fix3-ui and the lead relays. Requests to another builder go the same way, and also
into docs/dev/requests.md. Append a dated note to docs/dev/progress/stimuli.md after each step
(resumable: the next person must be able to continue from it). Reply in under 250 words: per-exercise memory
responder before/after, size, clip counts, tests, open issues.
