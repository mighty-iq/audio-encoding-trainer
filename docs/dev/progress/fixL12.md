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

## 2026-12-17 18:44 UTC — closed so far (commits on build)
- RV12-science M2 (e8d9537): the engine reports seFit and seBase apart; the Lab's data-only part is the flat-prior fit
  with the base variance once. Check: tests/unit/lab-v12-sim.test.mjs (SD identity; no-gain change z SD 0.79–0.93 on
  synthetic rows: conservative, as the base SE treats a trial's proportion as one coin).
- Soft in the Lab + RV12-science L6 + C12-10, C12-19 (aa9cb47): Through's sound ends 50–250 ms before the anchored word,
  +3 dB re the voice for everyone, Soft own kinds only; Story through surprises Soft kinds only; Through's SD = posterior
  × 0.72 (simulated run-to-run SD over word slopes 4–15 %/dB: 2.14 vs 2.99 dB), sigmaW 2.1. Check: tests/unit/lab-v12.
- RV12-science M5 + C12-27 (45e0ebc): New places weighted by words with a quasi-binomial dispersion; verdict "easier"
  only under the claim rule (2.1–3.5 % false in simulation), else "no change seen", always with the 90 % range on every
  screen. Check: tests/unit/lab-v12-engine (no adaptation: reported SD within the real spread, ≤ 5 % false), lab-v12.
- FRESH-12 H2, M6, L12, L13, L16 (1b2791e): a guessed Through run is "Not measured" and kept as set aside; Back to the
  Lab on every intro, after Stop, and from the Pause control. Check: browser v12-through* 43/43, unit lab 82/82.

In progress: M6 composure marks per step (code done in the working tree; calibration on real-engine traces from
tests/sim/recovery.mjs --traces, waiting on fixE12's placement commit); H1 meter power on real-engine rows (same wait).

## 2026-12-17 20:29 UTC — H1, M6 and the per-trial checks closed (commits on build)
- RV12-science H1 (338c87a, 340cb0e, 4591d47, DECISIONS fdb2c62): measured on real-engine rows (tests/sim/recovery.mjs
  at 338c87a, 24 + 24 players × 70 days, Full): 7.6–8.6 words after surprises a session, almost all from rungs 1–2;
  14-day periods hold 91–129 words at the start and 33–81 later; a verdict of one's own (150 a period) never forms:
  0/24 learners by week 10. Redesign: honest counts for one player (K of N right against the plan's expectation; the
  first and latest two weeks), the cost in dB once its data-only range clears zero (19–24 of 24 from week 4), per-player
  changes formed from 20 words a period for pooled files; pooled groups of 10 read a 10-point gain in 68 % (week 6) and
  88–91 % (weeks 7–9), groups of 20 in 100 % (weeks 7–9); no-gain groups 0 %. The first two weeks are frozen once
  complete (the 3,000-row cap had moved them: week 10 fell to 20 %). Check: tests/unit/lab-v12.test.mjs (pooled
  changes, counts, freezing through the cap), browser v12-meter.
- RV12-science M6 (1e5d4b6, fb1ddf9, f2ebdf3): per-step baselines (40 words), windows of 60, observed-share variances,
  z 1.96, two windows in a row on different days; 26-week real-engine traces (tests/sim/fixtures/composure-traces.json):
  false first marks 2.0 % / 2.3 %, a 10-point drop 13 % (median week 13); post-B-07 traces over 10 weeks 0.8 % / 1.3 %.
  Check: tests/unit/game-v12.test.mjs (per-step logic; calibration replaying the traces).
- 17:37 ruling for the Lab (973c35c): Through and Story through surprises read the settings and the session's stop
  before every trial with sounds; FRESH-12 L17 (fb1ddf9) "without surprises".
- Running at hand-back: confirmation runs of the meter with the frozen first period (tests/sim/recovery.mjs at 4591d47,
  seeds fxL12le2, fxL12nl2; outputs under /tmp/fixL12/h1-*2.*).

## 2026-12-17 21:10 UTC — done
- Confirmation of the meter with the frozen first period (4591d47, new seeds; DECISIONS 21:10 UTC): no verdict of a
  player's own (0/24 learners, 0/24 non-learners); pooled groups of 20 read the 10-point gain in 40–100 % of weekly
  looks (median 100 %), groups of 10 in 6–91 %; non-learner groups 0 %; week 10 for groups of 10: 86 % (20 % before
  freezing).
- Final checks: unit lab + engine-estimators + game-v11/v12/claims 130/130; browser lab_e2e all 237/237 (before the
  freeze), v12 suites 67/67 after it; game_all v12 217/217; privacy check clean; build-index check clean.
