// Calibration checks of the game layer 1.1 (CONTRACTS-v1.1 §9 C3, ruling R16; plan M5 check): simulated learners
// through the engine's planner and flow (tests/unit/game-simlib.mjs, 1.1 learner assumptions), the game run after every
// set as the app runs it. Two checks:
// - a simulated non-learner ('stalled': no true change in any threshold) gets a personal best in ≤ 10 % of sessions;
// - R16, the level counts growth: 12 non-learners and 12 improvers × 56 days; a non-learner's median level at day 56 is
//   at most 10 % of an improver's (improvers do earn marks), and counted per mark against each dial's true ability at
//   its confirmation, at most 5 % of players hold a mark that counts and their ability does not support.
// The same check on other seeds: node tests/unit/game-simlib.mjs --r16 --seed <s> (numbers in docs/dev/progress/game.md).
import { simulate, summarize, r16 } from './game-simlib.mjs';

export const scripts = ['js/core/ns.js'];            // the sims load their own vm context (tests/sim/load.mjs)

export const tests = {
  async 'C3: a simulated non-learner gets a personal best in at most 10 % of sessions (dial bests and venue bests)'(ES, assert) {
    const { runs } = await simulate({ learners: 20, days: 42, type: 'stalled', seed: 'calib-pb', venues: true });
    const s = summarize(runs), st = s.types.stalled;
    assert.ok(st.sessions >= 200, 'enough sessions: ' + st.sessions);
    assert.ok(st.pbShare <= 0.10, 'non-learner sessions with a best: ' + (100 * st.pbShare).toFixed(1) + ' %');
  },
  async 'R16: the level counts growth — a non-learner’s median level at day 56 is at most 10 % of an improver’s, and ≤ 5 % of players hold an unsupported mark'(ES, assert) {
    const x = (await r16({ learners: 12, days: 56, seed: 'calib-r16' })).default, st = x.stalled, im = x.improver;
    const row = (t) => Object.entries(t.levelByDay).map(([d, v]) => d + ':' + v).join(' ');
    assert.ok(im.levelByDay[56] >= 1, 'improvers earn marks within eight weeks: ' + row(im));
    assert.ok(st.levelByDay[56] <= 0.1 * im.levelByDay[56] + 1e-9, 'non-learners ' + row(st) + ' vs improvers ' + row(im));
    assert.ok(x.overShare <= 0.05, 'players holding a counted mark their ability does not support: ' + (100 * x.overShare).toFixed(1) + ' %');
    assert.ok(st.startMedian >= 5, 'the start is shown: median ' + st.startMedian + ' start marks');
  }
};
