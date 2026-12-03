# Brief fix-2 — Earshot 1.1 integration of Conversation and remaining follow-ups (written 2026-12-03 UTC by the lead)

You own every path under js/**, index.html, css/**, tools/build-*.mjs, sw.js, tests/** and you may append to
docs/dev/DECISIONS.md and docs/dev/requests.md; nobody else is building now. Read first: CLAUDE.md, CONTRACTS-v1.1.md
(§0, §7 rulings R4–R13), docs/dev/progress/{engine,shell,exA,exB}.md (fix-1 and m6-conv notes), and the OPEN requests
in docs/dev/requests.md from m6-conv (2026-12-03 21:28 UTC) and fix-1's "left open" list.

Tasks:
1. Make Conversation a full exercise in the app: index.html (`node tools/build-index.mjs --rev HEAD` after
   committing), planner and the day's amount, condition-table entries, packs (its pack is staged 'later'), the typed
   top step with one line per question and accurate typed-round wording, Exercises list, Home tile, run_all entry,
   game hooks if the game reads exercise lists. Split js/engine/items/conversation.js under ~400 lines.
2. R13: balance "Who said it?" against talk length (add the longest-talker responder to the sims; within chance +
   0.05 in every bin); returns of an exchange ask a different question or turn where one is left.
3. Measured rooms: the learner and the trial record use the delivered reverberation and direct-to-reverberant ratio of
   the measured response (as M0.1 does for delivered levels).
4. Seek Search's babble loop (8.2 s repeating for a whole search): build the scene's crowd from fresh live babble or a
   longer non-repeating stretch, so no stretch repeats within a scene.
5. Wording: the overnight check's phrase and the "Accented voice" condition label (fix-1's open list; read its
   notes): make both plain and accurate.
Tests: unit, sims (all responders), and the browser suites --all through tools/with-browser.sh (rerun any timing-only
failure alone). Commit after each task (CONTRACTS-v1.1 §0 command, TZ=UTC on the git command, pathspec); never push;
no home-folder paths. Append dated notes to the progress files you touch. Reply in under 200 words with test counts.
