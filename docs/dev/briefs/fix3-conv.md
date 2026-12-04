# Brief fix3-conv — every Conversation question needs the sound (R17)

Written 2026-12-04 01:02 UTC by the lead. Times you write: from `date -u` (the container clock is not UTC).

## Your paths (only writer until you report)
`tools/audio/content_conversation.py` (questions, answers and options; the audio and turns stay as they are),
`js/engine/items/conversation.js`, `js/engine/items/conversation-pick.js`, a new `tests/sim/conversation.mjs`
(standalone: `node tests/sim/conversation.mjs`), `tests/unit/engine-conv*` (yours or new), the `conversations` entry of
`data/vocab.js` (see below), appending to `docs/dev/progress/engine.md`, `docs/dev/DECISIONS.md`,
`docs/dev/requests.md`. Other builders work in the same checkout at the same time: fix3-items (all other stimuli and
item generators; it owns the rest of data/ and audio/ and runs the full pipeline), fix3-engine (typed scorer, learner,
planner), fix3-game, fix3-ui (exercise views, including js/ex/conversation.js and the tutorial screens). Commit only
your paths.

## Read first
CONTRACTS-v1.1.md §0, §1, §7 (R13, R14, R17); docs/dev/reviews/FRESH-A-11.md (H1, M1, M2, M5, M6 and the Lows about
Conversation), docs/dev/reviews/RV11-stimuli.md (S11-01, S11-03's Conversation row, S11-10), docs/dev/reviews/RV11-
science.md (Low: conv-003-q2 "pocket", conv-021-q2 "legs"); docs/dev/progress/engine.md (m6-conv and fix-2 notes);
tools/audio/vocab11.py (how `conversations` reaches data/vocab.js).

## Tasks
1. Wrong options that fit (R17). For every content question write at least three wrong options that plausibly answer
   it: the same kind of thing, fitting the question's wording. Prefer words said elsewhere in the same exchange (so
   catching any word does not single out the answer), else sound-alikes of the answer (so a partial hearing does not
   either). Keep them in the source file next to each question, so the picker stops drawing other questions' answers.
   Rewrite unclear questions (FRESH-A M6: "Where are the others bought?", "What is the price of the help?") and any
   whose answer is right without the keyword (conv-003-q2, conv-021-q2).
2. "Who said it?" asks about a stated fact and its answer is the talker who stated it: never a word said only inside
   a question, never a word both talkers say (S11-10's three questions, FRESH-A M2). Keep R13's balance against talk
   length (re-solve the version weights if the question set changes).
3. Tutorial exchanges are never scored and never return as scored trials (FRESH-A M1).
4. R14 (c): an exchange heard before by this player sets `meta.memoryPossible = true` on its trials (returns still
   ask a different question, R13); fix3-engine and fix3-game skip those trials for thresholds, plateau, marks and
   level.
5. Checks in tests/sim/conversation.mjs over every scored question: (a) a "caught any word" responder (picks an option
   said anywhere in the exchange, uniform among those) ≤ chance + 0.10; (b) R13's longest-talker responder within
   chance + 0.05; (c) every question has ≥ 3 written wrong options, none equal to the answer or a homophone of it.
   Also write, outside the repository, /tmp/conv-blind/questions.json (every scored question with its options in
   random order and no answers) and /tmp/conv-blind/key.json (the answers), so the lead can run an independent
   blind reader.

## Regenerating data/vocab.js without the full pipeline
fix3-items owns the pipeline and will rebuild data/vocab.js several times. You change only the `conversations` key:
write a small script `tools/audio/patch_conversations.py` that loads data/vocab.js, rebuilds `conversations` with the
same function the registry uses (vocab11.conversations) from the committed manifest, replaces that one key and writes
the file back with the registry's own serialisation. A full registry run must then give the same `conversations`
value byte for byte (check it once and say so in your report). Commit data/vocab.js together with your source change;
if fix3-items committed data/vocab.js in between, run your patch again before committing.

## Working rules
CONTRACTS-v1.1 §0 (commit with TZ=UTC and a pathspec, last line `Co-Authored-By: Claude Opus 5.5
<noreply@anthropic.com>`, no session links, never push, no home-folder paths in committed files). Unit tests
`node tests/unit/run.mjs`; browser suite for Conversation through `tools/with-browser.sh python3 tests/e2e/run_all.py
--only=ex_a` (rerun a timing-only failure alone). Requests to other builders: SendMessage to "main" (the lead relays)
and a line in docs/dev/requests.md. Append a dated note to docs/dev/progress/engine.md. Reply in under 200 words:
counts of questions rewritten, the three check results, test counts, open issues.
