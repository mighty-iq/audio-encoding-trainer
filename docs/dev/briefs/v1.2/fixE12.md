# Brief — fixE12 (surprises: placement, levels, stop and Off; lead, 2026-12-17). Rules: fix12-common.md.

Files: js/engine/events.js, js/engine/scene.js, js/engine/items/** where a surprise is placed or scored,
js/audio/render-events.js (and js/audio/** where the event level is set), js/ui/session.js (stop and Off reaching the
running set), js/game/pressure.js (a pressure run's own event slots), and the unit, sim and browser tests of these.

Close: RV12-code H1, H2 (stop and Off at once, Wild Night included), M1 (Soft everywhere), M2 (pressure runs in every
mode), M3 (heard my name), L3, L4, L5, L6; RV12-claims C12-01, C12-02 (levels against the voice), C12-09 (delivered
rates at least half the plan at every step, Conversation included); RV12-science M1 (no covering at rungs 1–2 and for
Soft) and M3 (Conversation placement independent of the answer). Show each with a test or a measurement: renders
across kinds, seeds and spatial modes for levels (event peaks and their dB over the voice and over the mix), sims for
placement, rates and the Conversation responder (within chance + 0.05 pooled), browser checks for stop and Off.
When the placement change is committed, write one line in docs/dev/requests.md for fixL12 (it measures the recovery
meter on the new placement).
