# Brief — engine12 (Earshot 1.2, M1 engine; lead, 2026-12-10)

You own the engine paths (CONTRACTS-v1.1 §1: `js/engine/**`, `tests/unit/engine*`, `tests/sim/**`) for 1.2. Read
first, in this order: CLAUDE.md, docs/dev/CONTRACTS-v1.2.md (binding), docs/dev/PLAN-v1.2.md (items A–G),
docs/research/v1.2/R18-sudden-events.md §6–§8, R19-calm-under-stress.md §7–§8, R20-variation.md §4–§8, and the
backlog rows you own in docs/dev/PLAN-v1.2-backlog.md. Read code in ranges, never whole large files.

Other builders now: audio12 (js/audio/**: renders events, changes, talker reaction, coping replays) and stimuli12
(tools/audio/**, data/**, audio/**: new beds, rooms, callout phrases, Conversation exchanges, held-out tables). Ask
them through docs/dev/requests.md (append-only: date -u, from, to, what, why); read it at every task boundary.
shell12 (screens) starts after the event path works end to end; write the engine side so that screens only read it.

## Order of work (report to the lead after task 2; the first playable test build waits on it)
1. **Events, engine side (B3–B5, B10, contract §2.2–§2.3).** The `events` dial (levels 0–5, axes as R18 §8.7 and R19
   §8.2), kinds chosen from `settings.surprise` (mode, kinds) and never a held-out kind, timing rules from the manifest
   word times, placement, rate per set (25/40/60 %, one set in five without), seeded. Crowd first, then Conversation,
   Repair, Far, Missions. Event trials never update thresholds or the level; words tagged during / after / clear
   from the renderer's report (`report.words`, `report.events`), scored per tag.
2. **An end-to-end unit test**: a Crowd trial with an event, made from a seed, rendered through `ES.audio.render` in
   Node if the audio side allows (otherwise against audio12's report fixture), answered, scored with tags. Report.
3. **Scene changes (A1–A5)**: `spec.lead` drawn per trial (0.3–3 s, mean about 1 s) with the learner taking it as a
   feature; `swell`, `join`, `walk` entering like the 1.1 live kinds (blocked → runs → random, one new kind per
   training day, after the level held two training days; per-kind opt-outs read from `settings.changes`); the
   `switches` dial (p 0, 1/8, 1/4, 1/2, 1, constant within a set of ≥ 20 trials, ≤ 3 talkers while on); A4 template
   variety (Crowd: the call sign to report shown only after the audio on some trials, flagged `question.retro`; the
   key word at any position); A5 change cost (words < 1 s after a change excluded from threshold updates until the
   learner has estimated the cost).
4. **Composure logic**: C1 (one `again` and one `lean` per set; repaired answers logged with `act`, half weight in
   composure marks, never in thresholds); C2 notice-then-return (`callout` of the player's own call sign,
   `settings.surprise.myCall`, about 1 in 12 event trials at full; logged `notice`); C3 tension-tap sampling rule
   (about 1 in 4 event trials, at most 3 per set); C5 pressure-run helper (one counted attempt per day at a target the
   player picks; nothing lost on a miss); C6 dose blocks (6–8 surprise sessions, then a held-out Lab check is due).
5. **Held-out sets and estimators (D3, F2, F3)**: `ES.engine.heldout.forSeed`, `ES.engine.recovery.estimate`,
   `ES.engine.adapt.rate` (contract §2.5); use the current beds and rooms until stimuli12's tables land.
6. **Modes (E1, E2)**: `storm` in the planner; `ES.engine.wild.plan(weekKey, learner)` for game12 (eased to about 80 %
   predicted correct; never moves a dial).
7. **Backlog**: B-01 engine side (per-slot typed model, mixed-format scoring, per-question answers in Echo); B-02 and
   B-09 (a non-learner's level and Crowd's level-difference dial must not drift up: find the cause, fix it, show the
   sims); B-07 (Edge about +0.03 easy, Far +0.04–0.05: correct the plan); B-10; B-12 (fix or document); B-13 (the
   jargon label in js/engine/stage.js); B-15 (day comparisons by sitting day in stage.js and path.js).

## Acceptance (sims and tests, reported with numbers)
- Shortcut and memory responders (tests/sim/shortcuts.mjs, R14 sims) within chance + 0.05 per bin on every new trial
  kind, including a responder that answers from what was audible before the event and one that keys on event timing.
- Event and change trials never lower a dial or the level; the R16 gates still hold; B-02/B-09 non-learner drift
  within the header target with new seeds; improvers still rise.
- Predicted correct on event trials stays at or above the 0.65 floor for the trial's other dials (events add
  difficulty; the planner backs off the other dials so that a surprise set is never a wall).
- A year-long simulated player stays within the storage budget with the new record fields (tell shell12 the sizes).
- All unit tests and sims pass; `node tools/build-index.mjs --check` clean.

Progress notes: docs/dev/progress/engine12.md after each task (what, files, tests and counts, open issues).
Final reply to the lead: 30–40 lines.
