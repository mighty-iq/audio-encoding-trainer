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
