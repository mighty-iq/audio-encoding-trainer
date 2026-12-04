// Calibration checks of the game layer 1.1 (CONTRACTS-v1.1 §9 C3, ruling R16 amended 2026-12-04 03:13 UTC; plan M5
// check): simulated learners through the engine's planner and flow (tests/unit/game-simlib.mjs, 1.1 learner
// assumptions), the game run after every set as the app runs it. Two checks:
// - a simulated non-learner ('stalled': no true change in any threshold) gets a personal best in ≤ 10 % of sessions;
// - R16 amended, the level counts pooled growth per exercise: 12 non-learners and 12 improvers × 56 days; improvers'
//   median level ≥ 2 at day 28 and ≥ 4 at day 56, a non-learner's median at day 56 ≤ 10 % of an improver's, and ≤ 5 %
//   of players hold a counted half-step their true growth (the window's focus dials, since the start was frozen) does
//   not support. The ruling asks for ≥ 4 seeds: node tests/unit/game-simlib.mjs --r16 --seed <s>; numbers in
//   docs/dev/progress/game.md.
import { simulate, summarize, r16 } from './game-simlib.mjs';

export const scripts = ['js/core/ns.js'];            // the sims load their own vm context (tests/sim/load.mjs)

export const tests = {
  async 'C3: a simulated non-learner gets a personal best in at most 10 % of sessions (dial bests and venue bests)'(ES, assert) {
    const { runs } = await simulate({ learners: 20, days: 42, type: 'stalled', seed: 'calib-pb', venues: true });
    const s = summarize(runs), st = s.types.stalled;
    assert.ok(st.sessions >= 200, 'enough sessions: ' + st.sessions);
    assert.ok(st.pbShare <= 0.10, 'non-learner sessions with a best: ' + (100 * st.pbShare).toFixed(1) + ' %');
  },
  async 'R16 amended: improvers grow (median ≥ 2 by day 28, ≥ 4 by day 56), non-learners ≤ 10 % of that, ≤ 5 % of players with an unsupported half-step'(ES, assert) {
    const x = (await r16({ learners: 12, days: 56, seed: 'calib-r16' })).default, st = x.stalled, im = x.improver;
    const row = (t) => Object.entries(t.levelByDay).map(([d, v]) => d + ':' + v).join(' ');
    assert.ok(im.levelByDay[28] >= 2 && im.levelByDay[56] >= 4, 'improvers: ' + row(im));
    assert.ok(st.levelByDay[56] <= 0.1 * im.levelByDay[56] + 1e-9, 'non-learners ' + row(st) + ' vs improvers ' + row(im));
    assert.ok(x.overShare <= 0.05, 'players holding a counted half-step their true growth does not support: ' + (100 * x.overShare).toFixed(1) + ' %');
  }
};
