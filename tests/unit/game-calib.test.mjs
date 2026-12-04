// Calibration checks of the game layer 1.1 (CONTRACTS-v1.1 §7, §9 C3; ruling R16, second amendment; plan M5 check):
// simulated learners through the engine's planner and flow (tests/unit/game-simlib.mjs, 1.1 learner assumptions), the
// game run after every set as the app runs it. Two checks:
// - a simulated non-learner ('stalled': no true change in any threshold) gets a personal best in ≤ 10 % of sessions;
// - R16 second amendment, the level counts the rungs a player handles now, read from a window of recent trials: 12
//   non-learners and 12 improvers × 56 days; ≤ 5 % of players hold a counted rung their true ability does not support
//   at day 28 and at day 56; a non-learner's median level change from day 28 to day 56 ≤ 10 % of an improver's;
//   improvers' median level rises by ≥ 2 from day 14 to day 56. The ruling asks for ≥ 4 seeds:
//   node tests/unit/game-simlib.mjs --r16 --seed <s>; numbers in docs/dev/progress/game.md.
import { simulate, summarize, r16 } from './game-simlib.mjs';

export const scripts = ['js/core/ns.js'];            // the sims load their own vm context (tests/sim/load.mjs)

export const tests = {
  async 'C3: a simulated non-learner gets a personal best in at most 10 % of sessions (dial bests and venue bests)'(ES, assert) {
    const { runs } = await simulate({ learners: 20, days: 42, type: 'stalled', seed: 'calib-pb', venues: true });
    const s = summarize(runs), st = s.types.stalled;
    assert.ok(st.sessions >= 200, 'enough sessions: ' + st.sessions);
    assert.ok(st.pbShare <= 0.10, 'non-learner sessions with a best: ' + (100 * st.pbShare).toFixed(1) + ' %');
  },
  async 'R16 second amendment: ≤ 5 % of players hold an unsupported rung at days 28 and 56; non-learners’ level change ≤ 10 % of improvers’; improvers +2 from day 14 to 56'(ES, assert) {
    const x = (await r16({ learners: 12, days: 56, seed: 'calib-r16' })).default, st = x.stalled, im = x.improver;
    const row = (t) => Object.entries(t.levelByDay).map(([d, v]) => d + ':' + v).join(' '), pc = (v) => (100 * v).toFixed(1) + ' %';
    const checks = [
      ['unsupported rungs at day 28 ≤ 5 %: ' + pc(x.overAt[28]), x.overAt[28] <= 0.05],
      ['unsupported rungs at day 56 ≤ 5 %: ' + pc(x.overAt[56]), x.overAt[56] <= 0.05],
      ['level change 28→56, non-learners ≤ 10 % of improvers: ' + x.stChange + ' vs ' + x.imChange + ' (rungs after day 28, new exercise/new dial/climb: ' +
        JSON.stringify(st.late) + ' vs ' + JSON.stringify(im.late) + ')', x.imChange > 0 && x.stChange <= 0.1 * x.imChange + 1e-9],
      ['improvers +2 from day 14 to 56: ' + x.imRise, x.imRise >= 2]];
    const bad = checks.filter((c) => !c[1]);
    assert.ok(!bad.length, bad.map((c) => c[0]).join('; ') + ' | all: ' + checks.map((c) => (c[1] ? 'ok ' : 'FAIL ') + c[0]).join('; ') + ' | levels ' + row(st) + ' / ' + row(im));
  }
};
