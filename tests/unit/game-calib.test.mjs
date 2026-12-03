// Calibration checks of the game layer 1.1 (CONTRACTS-v1.1 §9 C3; plan M5 check): simulated learners through the
// engine's planner and flow (tests/unit/game-simlib.mjs, 1.1 learner assumptions), the game run after every set as the
// app runs it. Two checks:
// - a simulated non-learner ('stalled': no true change in any threshold) gets a personal best in ≤ 10 % of sessions;
// - the Earshot level overclaims for ≤ 5 % of simulated players: at every confirmation, the confirmed marks (rungs and
//   steps beyond the start) are compared with the level the learner's TRUE abilities earn under the same rules (the
//   rungs its true thresholds pass on the dials it trained, plus its true steps gained over each dial's start); a
//   player overclaims when the level is ever above that.
// Smaller runs than the full calibration (node tests/unit/game-simlib.mjs --learners 100 --days 84; numbers in
// docs/dev/progress/game.md), with margins that hold at these sizes.
import { simulate, summarize } from './game-simlib.mjs';

export const scripts = ['js/core/ns.js'];            // the sims load their own vm context (tests/sim/load.mjs)

export const tests = {
  async 'C3: a simulated non-learner gets a personal best in at most 10 % of sessions (dial bests and venue bests)'(ES, assert) {
    const { runs } = await simulate({ learners: 20, days: 42, type: 'stalled', seed: 'calib-pb', venues: true });
    const s = summarize(runs), st = s.types.stalled;
    assert.ok(st.sessions >= 200, 'enough sessions: ' + st.sessions);
    assert.ok(st.pbShare <= 0.10, 'non-learner sessions with a best: ' + (100 * st.pbShare).toFixed(1) + ' %');
  },
  async 'C1/C3: the Earshot level overclaims for at most 5 % of simulated players'(ES, assert) {
    const { runs } = await simulate({ learners: 30, days: 56, seed: 'calib-level' });
    const s = summarize(runs);
    assert.ok(s.all.marks > 100, 'marks are earned: ' + s.all.marks);
    assert.ok(s.all.aggShare <= 0.05, 'players whose level overclaimed: ' + (100 * s.all.aggShare).toFixed(1) + ' %');
    const imp = s.types.improver;
    if (imp) assert.ok(imp.levelMedian >= 5, 'an improver earns marks within eight weeks: median level ' + imp.levelMedian);
  }
};
