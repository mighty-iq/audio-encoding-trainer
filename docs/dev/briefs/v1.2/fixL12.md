# Brief — fixL12 (measurement: recovery meter, New places, composure marks; lead, 2026-12-17). Rules: fix12-common.md.

Files: js/lab/**, js/engine/recovery.js, js/game/composure.js, js/game/marks.js (composure marks only), their texts,
and their unit and sim tests (tests/unit/lab*, tests/unit/game-*, tests/sim/** for the Lab).

Close: RV12-science H1 and M2 (the recovery meter: count the base variance once; then measure its power on rows from
the real engine, not the idealised rows of tests/unit/lab-simlib12.mjs; redesign per DECISIONS 2026-12-17 17:48 UTC if
one player still cannot reach a verdict on a 10-point change within 10 weeks with useful power), M5 (New places: an
interval or a verdict under the claim rule, never a bare gain), M6 (composure marks: at most 5 % false first marks with
the engine's real word counts, compared at the same rung), L6 (Through's SD from run-to-run variation), and Soft levels
in the Lab's Through and Story checks (Soft kinds at Soft levels against the voice: DECISIONS 2026-12-17 17:37 UTC).
Start with what does not depend on surprise placement; fixE12 changes placement at rungs 1–2 and will post a line in
docs/dev/requests.md when it is committed: measure the meter's power after that line. Replace the claim figures of
DECISIONS 2026-12-11 00:31 with your new measurements (new DECISIONS lines; never edit old ones).
