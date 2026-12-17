# M7 briefs — Earshot 1.2 independent reviews and fresh-player tests (lead launches; reviewers never built the thing)

Common rules: work on a frozen copy (`git worktree add --detach /tmp/rv12-<name> <commit>`), never edit the live tree;
browser runs only through `tools/with-browser.sh`; findings to `docs/dev/reviews/RV12-<name>.md` with severity (high,
medium, low), file:line, a failing case and a suggested fix; reply in at most 40 lines. Repository-relative paths in
the file, `date -u` times never later than the clock, no personal data, no quotes from the owner's brief. The spec is
docs/dev/PLAN-v1.2.md with docs/dev/CONTRACTS-v1.2.md; the 1.1 contracts and rulings R1–R17 still hold where 1.2 does
not change them. Research behind 1.2: docs/research/v1.2/R18, R19, R20.

## Lean launch (lead, 2026-12-17): five agents instead of nine
To spend less of the weekly usage on repeated reading, the sections below run as five agents on one frozen commit:
- **RV12-code** = RV12-code + RV12-safety, plus the B-06 cut and the parity rule (DECISIONS 2026-12-11 01:06 UTC: the
  offline file, `node tools/build-single.mjs`, and a multi-file test build, `--test --external`, behave as described;
  fixed sets, held-out picks, Lab forms and season places match between the two builds; tests/unit/parity.test.mjs).
- **RV12-play** = RV12-play + RV12-a11y.
- **RV12-claims** as below, plus the offline file's left-out text and the README.
- **RV12-science** = RV12-science + RV12-stimuli.
- **FRESH-12** = FRESH-A-12, then FRESH-B-12, in that order, by one agent (A is the two-minute test, so it comes first).
Each writes docs/dev/reviews/RV12-<name>.md (FRESH-12: docs/dev/reviews/FRESH-12.md) and replies in at most 40 lines.

## RV12-safety (surprises: safety and consent; new for 1.2)
Every path by which a sudden event can reach a player: never without opt-in (fresh profile, 1.1 save migrated, import
of an old backup, two tabs, Wild Night, Storm, daily minute, weekly, Lab probes, tutorials, the sample step); the stop
control between trials and what it stops; Off / Soft / Full and per-kind switches respected everywhere; excluded sounds
never rendered (air-raid wail, explosion, gunfire, scream, eating sounds); levels: event peaks ≤ −5 dBFS and ≤ +15 dB
over the mix's active level, the limiter idle during events, speech never quieter because of an event (measure renders
across kinds, seeds and spatial modes); nothing moves or flashes on screen during a sound; briefing and opt-in texts
accurate (no treatment claims, R19 §6 rules) and readable in under 20 seconds.

## RV12-code (logic and robustness)
Store v3 migration and merge rules (1.1.0 saves, two tabs, old and damaged backups, three-year caps), the event and
change paths from plan to render to score (tags during / after / clear, event trials kept out of thresholds and the
level), coping actions once per set, notice-then-return, tension taps, pressure runs once a day, Wild Night identical
for two profiles in the same week, held-out kinds never in training, lazy packs (the 'events' pack, first-session
size), service worker, memory over a 30-minute surprise run.

## RV12-play (play-through over simulated days)
Fresh profile → tutorials → sessions over at least 21 simulated days with the clock shifted: surprises unlock per
venue family as the rules say, the opt-in flow, Soft then Full, the ladder moving up and down, coping and notice
buttons, timeline feedback, the breathing reset and tension taps never in the way, scene changes entering one kind a
day, switches, Storm, Wild Night, pressure run, composure marks, the Lab's Through and New places, plateau cards, the
Chimera pop-up full then light and invitations only between sets. Screenshots at 360×640, 390×844, 640×360 and
1366×768, light and dark.

## RV12-claims (claims against code and research)
Every player-facing text added or changed in 1.2 (opt-in, briefing, settings, tips, timeline, Results card, Wild
Night, Storm, pressure run, marks, Lab verdicts, About, README, playtest report labels): numbers match the code;
research claims match the v1.2 notes and their read levels; no promised outcomes and no clinical framing; the new bets
worded as bets; nothing counts days in a row; Chimera text exactly as allowed.

## RV12-science (independent check of the numbers)
Re-run tests/sim with new seeds: shortcut and memory responders on event and change trials (including answering from
what was audible before the event and keying on event timing), R16 gates, non-learner drift (B-02, B-09), Edge
easiness (B-07), the recovery estimator's false claims on simulated non-learners and its power on simulated learners
(F2), learning speed in held-out conditions (F3), Wild Night easing (about 80 % predicted).

## RV12-stimuli (content and audio validity)
New content: callout and shout clips, other-language crowds, music beds, party scenes, rooms (synthesized ones
labelled as such), new Conversation exchanges (blind readers per R17 run by the lead), the event library against R18 §4
acoustics; recogniser logs; licences ledger complete; pack sizes and the single-file budget.

## RV12-a11y (texts, accessibility, phone feel)
The opt-in flow, settings, stop control, coping and notice keys, timeline panel, breathing reset (reduced motion),
tension tap, Wild Night, Storm and Lab screens: focus order, labels, live regions, touch targets, no scroll needed
during a trial at 360×640 and 640×360.

## Fresh-player tests (two agents)
FRESH-A-12: from a fresh profile of a release build (playtest off), reach a correct trial in Crowd and then, through
the opt-in, a correct surprise trial within two minutes each; report every moment of doubt and the exact text.
FRESH-B-12: Wild Night, Storm, a pressure run and the Lab's Through check, phone and desktop. Each agent sees only what
a new player sees (screenshots and visible text; no source code).
