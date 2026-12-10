# Brief — game12 (Earshot 1.2, M5 game; lead, 2026-12-10)

You own the game paths (`js/game/**`, `tests/unit/game*`, `tests/e2e/game_*.py`) for 1.2. Read first: CLAUDE.md,
docs/dev/CONTRACTS-v1.2.md (binding), docs/dev/PLAN-v1.2.md (C4, C5, E1, E2), docs/research/v1.2/R19-calm-under-stress.md
§7–§8 (what makes surprises fun, composure marks, pressure runs), R20-variation.md §5 (extreme variation: Wild Night),
and your backlog rows in docs/dev/PLAN-v1.2-backlog.md (B-15 marks by sitting day, B-19 news lines).

Other builders: engine12 (gives `ES.engine.wild.plan`, the pressure-run helper, recovery estimates, tags), shell12
(store v3, screens, the opt-in flow), audio12, stimuli12, lab12. Requests through docs/dev/requests.md.

## Work
1. **Wild Night (E1)**: a weekly seeded challenge that is the same for every player that week (from
   `ES.engine.wild.plan(weekKey, learner)`): every place, voice and surprise kind the player has met, changing every
   trial, eased to about 80 % predicted correct; it never moves a dial; a result card to share (no device facts, the
   nickname only if the player typed one); a Chimera invitation at the end. Surprises inside it only for players who
   opted in; others get the same night without them.
2. **Storm (E2)**: the entry and its screen (opt-in; explains in one line when it is the right mode: "when the normal
   sets feel settled and you want everything at once").
3. **Pressure run (C5)**: one counted attempt a day at a surprise set with a target the player picks; a miss loses
   nothing ("try again tomorrow"); a pass becomes a mark.
4. **Composure marks and events weathered (C4)**: marks against the player's own baseline (words caught during and
   in the 2 s after events; repaired answers count half); a running total of events weathered; totals only, never
   streaks; nothing that punishes a missed day.
5. **Season event pool**: each season brings a fresh mix of event kinds and places (held-out kinds stay out).
6. **Backlog**: B-15 (marks by sitting day), B-19 (news lines through the R16 window, no growth claims).

## Acceptance
Unit tests: the same Wild Night plan for two different players' seeds in the same week; marks against baseline;
no streak mechanics (a test that skipping days changes nothing); share card privacy. Browser suite `--only=game`
passes with new tests for the Wild Night, Storm entry and pressure run screens at 390×844 and 640×360.

Progress notes: docs/dev/progress/game12.md. Final reply to the lead: 30–40 lines.
