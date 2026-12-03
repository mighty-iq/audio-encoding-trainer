# Brief m7-guide — the player's guide for Earshot 1.1 (written 2026-12-03 UTC by the lead)

You own `docs/guide/**`, `tools/build-pdf.py` and `docs/Earshot-Guide.pdf`. Read first: CLAUDE.md, docs/dev/PLAN-v1.1.md
(the approved spec), docs/dev/CONTRACTS-v1.1.md (rulings R4–R11), docs/dev/DECISIONS.md (1.1 entries),
docs/dev/progress/*.md (what each builder actually built, with numbers), docs/research/v1.1/R7–R13 (the research,
with read levels; R10–R12 were read in full), docs/dev/progress/guide.md (how the 1.0.1 guide and its PDF are built
and fact-checked: the FACTS table in tools/build-pdf.py).

Task: update the guide to 1.1 (version 1.1.0, date UTC, author metadata the Chimera community, licence CC BY-SA 4.0,
the Chimera link in the guide as before). Cover what a player needs: what Earshot trains and why; how a session works
now (up to three exercises a sitting, today's amount, listen-only blocks, condition names, runs, stages over days,
mastery and reviews); answering (options after the sound, typed answers at the top, "Not there", "I didn't catch it");
Live voices (loudness moves, uneven pace, melody only if its gate passed: check ES.audio.native.liltOk in the code);
the noise mixes and the level rule (R4); new and changed exercises (Conversation, Seek Trace with the study's dose);
the Earshot level, marks, meters, yardsticks, seasons, the weekly plan, the daily minute, ghost races; the Lab (E1–E5,
practice runs, what a clear gain means); the transfer portfolio with each exercise's bet, marking new or under-tested
bets; privacy and data. For each design choice, the research behind it in the confident, curious voice of 1.0
(no stacked disclaimers, no section that opens with what training cannot do), with references and clickable links.
Every number matches the code: extend the FACTS table and check each one against the code at the commit you build
from. Screenshots from a simulated player (never real saves). Rebuild the PDF with the release addresses. Commit your
paths only (CONTRACTS-v1.1 §0 command, TZ=UTC on the git command, pathspec); never push; no home-folder paths. Reply
in under 200 words: page count, facts checked, open questions.
