# M7 briefs — Earshot 1.1 independent reviews and fresh-player tests (lead launches; reviewers never built the thing)

Common rules (as in docs/dev/briefs/phase3.md for 1.0): work on a frozen copy (`git worktree add /tmp/rv11-<name>
<commit>`), never edit the live tree; browser runs through `tools/with-browser.sh`; findings to
`docs/dev/reviews/RV11-<name>.md` with severity (high / medium / low), file:line, a failing case and a suggested fix;
reply in ≤ 40 lines. Repository-relative paths, `date -u` times, no personal data, no quotes from the owner's brief.
The spec is docs/dev/PLAN-v1.1.md with docs/dev/CONTRACTS-v1.1.md (rulings R4–R10 in §7); the 1.0 contracts still
hold where 1.1 does not change them.

## RV11-code (logic and robustness)
As RV-code for 1.0, plus: store v2 migrations and merge rules (1.0.0 and 1.0.1 saves, two tabs, import of old and
damaged backups), lazy packs (D1: loader failures, Skip/Try again, the single file never fetching, the service worker
never fetching during a set), listen-only blocks, typed answers and catch trials in the flow, live voices in render
(memory over a 30-minute run with 60-s beds), stage machine and dose across midnight UTC and across time zones.

## RV11-play (play-through over simulated days)
Fresh profile → tutorials → sessions over ≥ 21 simulated days with the clock shifted: stages move blocked → runs →
random only after two training days, condition labels are clear, "Today's amount reached" appears and never minutes,
listen-only blocks feel like rest, live kinds unlock after the first week, plateau cards ≤ 1 a session with honest
levers, the Earshot level and meters move only on confirmed marks, seasons, weekly plan and welcome-back gift, daily
minute identical for two profiles on the same UTC date, ghost race only after the set, Chimera pop-up full then light,
invitations only between sets. Screenshots at 360×640, 390×844, 1366×768, light and dark.

## RV11-claims (claims against code and research)
Every player-facing text added or changed in 1.1 (Help, tutorials, condition labels, tips, plateau cards, level and
mark texts, season and keep-it texts, Seek Trace help with the study's dose, Lab verdicts and the "7 in 10" line,
About, README): numbers match the code; research claims match docs/research/v1.1 notes and their read levels; no
promised outcomes; the live-voices bet worded as untested; no clinical or IQ framing; no commercial trainer names;
nothing counts days or weeks in a row; Chimera text exactly as allowed.

## RV11-stimuli (items and audio validity)
New content: bigger pools, natural voices (LibriVox, AudioMNIST unused by ruling R9), measured rooms, 60-s beds,
conversation scripts, phon table; recogniser logs and pass rates; train/probe disjointness (the 8 held-out readers
never in training); foils and confusion options plausible; shortcut cues in option sets on real data per level;
licences ledger complete (DEMAND CC BY-SA 3.0, Freesound CC0, AIR via OpenSLR 28, LibriVox public domain, others);
pack sizes and the first-session 4 MB check.

## RV11-science (independent check of the numbers the design rests on)
Re-run tests/sim and the game calibration with new seeds; check B9's floor, stage gates in days, dose amounts, the
quieter/louder/moving-voice responders (rulings R4, R5), the bed-exposure check (R7), level overclaim and non-learner
personal bests. Hand-score ≥ 200 fresh typed answers yourself (not from tests/unit) against the scorer
(ES.engine.score / scoreLine) and report agreement (target ≥ 95 %, R8 context).

## RV11-a11y (texts, accessibility, phone feel)
As RV-a11y for 1.0, plus: the typed field with the phone keyboard open (prompt, field and Done visible), six-option
layouts, "Not there" and "I didn't catch it" keys, the Loading sounds card, the Trace board by touch, mouse and keys,
condition labels for screen readers, no motion while a stimulus plays.

## Fresh-player tests (two agents: Crowd, Far, Strange, Conversation / Repair, Echo, Voices, Seek Trace, Lab)
Each agent sees only what a new player sees (screenshots and visible text through Playwright; no source code): from a
fresh profile, reach correct play in each exercise within two minutes; report time to the first scored trial, every
moment of doubt, and the exact text that caused it. Phone (390×844) and desktop.
