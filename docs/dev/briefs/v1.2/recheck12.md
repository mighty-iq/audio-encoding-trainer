# Brief — RV12-recheck (lead, 2026-12-17): are the M7 findings closed?

You did not build Earshot and did not write the M7 reviews. Work on a frozen copy (`git worktree add --detach
/tmp/rv12-recheck <commit the lead gives>`), never edit the live tree except your findings file. Common rules as in
docs/dev/briefs/v1.2/m7-reviews.md (browser runs only through tools/with-browser.sh, one at a time; heavy jobs under
`nice -n 10`; repository-relative paths, `date -u` times never later than the clock, simulated clocks never written
as "YYYY-MM-DD HH:MM UTC"; no personal data; no quotes from any owner brief).

Inputs: the five reviews (docs/dev/reviews/RV12-code.md, RV12-claims.md, RV12-science.md, RV12-play.md, FRESH-12.md),
the lead's rulings in docs/dev/DECISIONS.md dated 2026-12-17, the fix agents' notes in docs/dev/progress/fixE12.md,
fixP12.md, fixL12.md, fixT12.md.

Task: for every high and medium finding of the five reviews, decide closed / partly / open against the rulings, with
the check you ran (a test, a sim with a new seed, a render measurement, a browser run with screenshots you looked at).
Then look for regressions the fixes may have caused: the full unit suite, the default sims, the R16 gates, the
shortcut and memory responders (Conversation surprise trials included), event levels over the voice and the mix,
surprise placement at rungs 1–2 and for Soft, Stop and Off within a set and across Wild Night, and the browser suites
--all. Write docs/dev/reviews/RV12-recheck.md: a table of findings with status and evidence, then new findings with
severity, file:line, a failing case and a suggested fix. Commit only that file with the usual command and trailer.
Reply in at most 40 lines.
