# fixL12 — M7 fix round, measurement (recovery meter, New places, composure marks, Through, Story)

Brief: docs/dev/briefs/v1.2/fixL12.md; rules docs/dev/briefs/v1.2/fix12-common.md. Times UTC.

## 2026-12-17 17:56 UTC — start
Findings to close: RV12-science H1 (meter power on real-engine rows, redesign if needed), M2 (base variance counted
twice), M5 (New places: interval or verdict, never a bare gain), M6 (composure marks: at most 5 % false first marks
at the engine's real word counts, compared at the same rung), L6 (Through's SD from run-to-run variation); Soft kinds
at Soft levels in the Lab's Through and Story-through-surprises checks (DECISIONS 2026-12-17 17:37 UTC).
Related texts in my files: RV12-claims C12-10, C12-19, C12-27, C12-30.

Plan (in order; the meter's power waits for fixE12's placement line in docs/dev/requests.md):
1. M2 — engine reports the fit's own SE and the base's SE apart; the Lab unshrinks with the fit's SE and adds the
   base variance once. Check: no-gain change z SD near 1 on synthetic and real-engine rows.
2. L6 — Through's reported SD calibrated to its run-to-run SD (simulated listeners); texts long-run and pooled.
3. M5 — New places: words weighted per sentence, interval shown, "no change seen" until the claim rule clears.
4. Soft in Through and Story — Soft kinds only, levels re the voice within Soft's cap (coordinate the level reference
   with fixE12's renderer change).
5. M6 — composure marks per rung (baseline and windows at the same rung), calibrated on real-engine word counts.
6. H1 — tests/sim harness on rows from the real engine; power and false claims at weeks 4–10; redesign if one player
   cannot reach a verdict on a 10-point change within 10 weeks with useful power.
