# fixE12 — M7 fix round, surprises: placement, levels, stop and Off (times UTC)

Brief: docs/dev/briefs/v1.2/fixE12.md; rules docs/dev/briefs/v1.2/fix12-common.md; rulings DECISIONS 2026-12-17
17:37 and 17:48 UTC. Files: js/engine/events.js, js/engine/scene.js, js/engine/items/** (placement and scoring of a
surprise), js/audio/render-events.js (and js/audio/** where the event level is set), js/ui/session.js, js/game/pressure.js,
and their tests (tests/unit/engine-events, engine-scene, audio-events, game-v12 pressure parts; tests/sim/surprise.mjs;
tests/e2e/shell_surprise.py, audio_events_render.py).

## 2026-12-17 17:56 UTC — start
To close: RV12-code H1, H2, M1, M2, M3, L3, L4, L5, L6; RV12-claims C12-01, C12-02, C12-09; RV12-science M1, M3.

Plan (in order):
1. Engine, events.js: stop and Off at once (plan re-reads the settings and the set's stop; Wild Night branch reads the
   settings: Off, family, Soft cap, kinds switched off), one Soft filter (kinds of the Soft ladder, Soft cap) used in
   training, Wild Night and the sample; the sample skips held-out kinds (L5); a pressure run carries its slots in any
   mode (M2, with js/game/pressure.js planning the run in Edge; L3 two tabs); "I heard my name" right whenever the
   call sign was spoken in the trial (M3); event tags from events only (L4).
2. Placement: rungs 1–2 and Soft never cover a key word (C12-01, science M1): the event ends 0.1–0.3 s before an
   anchor word and starts after the previous key word, else in the lead-in or tail; Conversation's anchor drawn
   independently of the answer (science M3). Delivered rates at least half the plan at every rung (C12-09).
3. Levels against the voice (C12-02): the renderer sets each event's loudest 0.4 s re the target's active level;
   the mix caps stay ceilings; renders across kinds, seeds and spatial modes. L6 (speech level with pauses).
4. Shell: the stop control stays on screen after a stop until the set ends (H1/H2 ruling); browser checks.

## 2026-12-17 18:54 UTC — first batch committed (9357b55), decisions (76c8bf9)
Routed to me on top of the brief: FRESH-12 H1, M5 (lead 18:29); RV12-play H1, H2, H3, M1, M2, M6, js/ui/surprise.js
and the Pause sheet of js/ui/screens/play.js (lead 18:39).
Closed, with the check that shows it (unit suite: tests/unit/engine-events-m7, audio-events-m7, engine-events,
audio-events, audio-coping, audio-react: 35/35 in a worktree of HEAD with my files; sims in /tmp, numbers below):
- RV12-code H1 / RV12-play H1 (Wild Night after a stop): engine-events-m7 "stop and Off": 0 event trials in stops
  started with surprise {mode: 'off'} (4 weeks of nights; the same stops with Full: events).
- RV12-code H2 (Off or a kind switched off mid-set): same test, 0 events and 0 planned after Off; 0 sirens after
  Sirens off, other kinds go on.
- RV12-code M1 (Soft everywhere): engine-events-m7 "Soft everywhere": training (4 exercises), Wild Night, the sample:
  Soft kinds only, rung ≤ 2, db ≤ 3. L5: the sample never plays the seed's held-out kind.
- RV12-code M2 (pressure runs in Path/Free): every trial after the first two has a surprise in Path, Free, Edge.
- RV12-code M3 (heard my name): own flag = callout or said by the target/a talker; taps scored hit/false alarm.
- RV12-code L4 (tags): events alone tag an event trial; a change-only trial keeps its change tags.
- RV12-claims C12-01, RV12-science M1 (no cover at rungs 1–2): 0 of 1,406 rung 1–2 events over a key word (sim
  12 × 28 days, seed fx1, plan times); 0 scored words under a delivered event (audio-events-m7, report times).
- RV12-claims C12-09 (rates): delivered ÷ planned 0.94–1.00 per exercise and rung (same sim); Conversation's rung 5
  steps down to rung 4 (its cost 0.17 does not fit the floor), so its own-rung share at rung 5 is 0.
- RV12-science M3 (Conversation): forced surprises, 3,000 trials: first option word after the onset 0.272 pooled
  (0.249–0.294 by rung), after the end 0.256; avoiding that word 0.326 against the word-catcher's 0.329.
- RV12-claims C12-02 (levels): audio-events-m7, 40 renders, 38 events, 4 exercises, Soft/Full, rungs 1–5, mono and
  ild: uncapped events at the asked dB over the voice (max error 0.000 dB), Soft ≤ 2.50, Full ≤ 5.50 dB over the
  voice (15 lowered by a ceiling), peaks ≤ −5.00 dBFS and ≤ +15.00 dB over the mix, the limiter never acted.
- RV12-play H2, M1, H3: engine-events-m7 "the ladder" and "kinds switched off".
- FRESH-12 H1: engine-events-m7 "the floor keeps the rate" (a Soft player at the cost cap: surprises delivered,
  in the tail at no cost); pressure.check dry-runs a run before it starts (screen-pressure says why, practice only).
- RV12-code L3: pressure.onSet makes a second counted run of a day practice.
- RV12-play M2, M6 / FRESH-12 M5, L2: inline stopped line with a settings link, focus to it; Stop surprises in Pause.
Open: browser checks (shell_surprise), L6, the trial view's dropEvents (requested from fixT12), full unit suite,
Soft sim, paired check.

## 2026-12-17 20:31 UTC — second batch (4061cdc, f0dda4e, 12b6bbc, 333258d)
- Placement: outside Conversation, gaps that lead into scored words come first; Far's carrier sentence is no key word
  (only Crowd's preview cue is). Sim tests/sim/surprise.mjs, 12 × 28 days, Full, seed fx3: after-words per event trial
  Crowd 1.09 / 1.48, Far 1.80 / 1.76, Repair 0.40 / 0.81 at rungs 1 / 2 (before: Far 0.07 / 0.67); delivered ÷
  planned 0.81–1.00 (Conversation r1 0.81, every other row ≥ 0.91); 0 of 1,110 rung 1–2 events over a key word; every
  responder bin within target. Soft (seed fx3s): rates 0.97–1.00, 0 of 3,679 over a key word, Conversation after 0.238.
  --conv (3,000 forced Conversation trials): first option word after the onset 0.272 pooled, after the end 0.256.
- RV12-code L6: speech level with pauses equals the event-free render (audio-events-m7: 0.03, 0.00, 0.00, 0.00 dB in
  Far, Crowd, Conversation mono and headphones; before up to 0.38, mean 0.19); turns no longer overlap after a pause.
- FRESH-12 H1: the pressure check now passes a fresh Soft player (shell_surprise_m7 64/64) and stops a costly one.
- fixT12's trialview dropEvents (Pause stop): such trials stay out of the ladder's history.
- C12-04: the Full text drops "two close together" (0 two-event trials in 385 rung-5 trials).
- Browser (worktree of build, tools/with-browser.sh): shell_surprise_m7 64/64; shell_surprise 252/253 → the last
  check's wording fixed in 12b6bbc (Results says "Trials with a surprise").
Open: full unit suite on the final tree (running, the machine is loaded), paired check (running).

## 2026-12-17 21:00 UTC — third batch (8022d5d, c3e379c)
- C12-02 (levels), the pass-by case: a pause can let a louder part of a long event into the trial (a pass-by siren
  asked 9 dB over the voice came out 9.54 in Chromium HRTF renders). dynLayer now takes each event's level from the
  loudest 0.4 s of the part the final trial plays and lowers it to the asked level when it is louder (8022d5d).
  Chromium renders (tests/e2e/audio_events_render.py on a worktree with the change): HRTF, every event at its asked
  level (pass-by 9.00, peak −5.54 dBFS; the pause kept, trial 7.87 s) or lowered by the −5 dBFS peak ceiling
  (impacts, bark); ILD the same (pass-by 8.97 and cheer 1.95 at the peak ceiling; alarm 2.99). Unit audio-events,
  audio-events-m7, audio-react, audio-coping, engine-events: 36/36.
- fixP12's 18:44 note: engine-scene "E2 Storm" gives the exercise a finished measuring week (c3e379c); 6/6.
- Browser, clean worktree of 8022d5d: shell_surprise 253/253, shell_surprise_m7 64/64 (317/317 checks).
- Paired check (tests/sim/surprise.mjs --paired, 16 players × 28 days, seed fxE-p1): median (on − off) −0.134
  steps over 252 dials, gate ≥ −0.25: pass.
- Full unit suite on a clean worktree of c3e379c: running (/tmp only; the count goes in the final report).

## 2026-12-17 22:38 UTC — RV12-science L1 (routed by the lead at about 21:50 UTC), commits 757a94f, 2635577
- Diagnostics (tests/sim/surprise.mjs --paired, 16 players, seed fxE-d1, on c3e379c): on − off −0.302 with surprises
  and the scene, −0.188 scene only, −0.268 surprises only, −0.046 without the listener's cost; against the simulated
  listener's true thresholds, Far ended 1.7 (scene only 2.0) steps low with changes, +0.25 with the scene but no
  changes, +0.16 off. A change-only trial keeps its change tags, so the listener pays −0.8 under a change and −0.4 up
  to 2 s after it besides −0.5 near its onset: A5's 1-s window missed the after-words and its 0.2 cap sat under the
  marked words' cost (0.16–0.26 against estimates 0.14–0.19).
- Fix (2635577): A5's window = the change tags' window, cap 0.4, change trials planned with the learned touched share;
  the sim's listener keeps its own near rule (simNear). Paired at 48 players × 28 days: fxp-p1 −0.172, fxp-p2 −0.170
  (was −0.324 / −0.378), fxE-p3 −0.112 (limit −0.25). Unit 659/659 on a worktree of 757a94f with the change.
- Left (DECISIONS 2026-12-17 22:38 UTC): Far still ends about 1 step under the off run on two seeds; calib.mjs and recovery.mjs read
  m.near for their listener; R16 not re-run.
