# Brief — the 1.1 backlog for 1.2 (lead, 2026-12-10)

Repository: this working copy (branch `build`; 1.1.0 was released from 94a6df8). Write exactly one file:
docs/dev/PLAN-v1.2-backlog.md. Do not edit any other file, do not commit, do not push. Times from `date -u`, in UTC;
paths repository-relative; no personal data; your own words.

## Question
Which findings and known limits from the 1.1 reviews and logs are still open in the released code, and how much does
each matter for players?

## Sources to read
- docs/dev/DECISIONS.md: every line that says "Not done", "left", "logged", "known" or names a later version.
- docs/dev/reviews/RV11b-claims.md, RV11b-code.md, RV11b-science.md, RV11b-stimuli.md, FRESH-C-11.md: the Medium
  and Low sections. Also docs/dev/reviews/RV11-play.md and RV11-a11y.md for items marked deferred or not fixed.
- docs/dev/STATE.md "Open questions" and docs/dev/VERIFY.md.
- To decide whether an item was fixed after its review, check the later commits (`git log --oneline 4148cee~25..94a6df8`
  and `git show --stat <commit>`), the DECISIONS lines after the review's date, and the code the finding names.

## The file to write
A table, one row per open item: id (e.g. S11b-03), source file, one-line description, player impact (high, medium,
low, none: say why in a few words), the files it touches, and a rough size (S: under an hour, M: a few hours,
L: a day or more). Sort by impact. After the table, a short list of items you checked and found fixed, with the
commit that fixed each. Final reply: 20–30 lines with the top ten open items.
