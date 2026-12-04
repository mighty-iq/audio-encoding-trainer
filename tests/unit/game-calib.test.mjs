// Calibration checks of the game layer 1.1 (CONTRACTS-v1.1 §7, §9 C3; ruling R16 final; plan M5 check): simulated
// learners through the engine's planner and flow (tests/unit/game-simlib.mjs, 1.1 learner assumptions), the game run
// after every set as the app runs it. Checks:
// - a simulated non-learner ('stalled': no true change in any threshold) gets a personal best in ≤ 10 % of sessions;
// - R16 final, the level counts the rungs a player handles now, read from a window of recent trials (12 non-learners
//   and 12 improvers × 56 days). Gates: ≤ 5 % of players hold a counted rung their true ability does not support at
//   day 28 and at day 56; improvers' median level rises by ≥ 2 from day 14 to day 56. Reported, not a gate: a
//   non-learner's median level change from day 28 to day 56 against an improver's (the level also rises with first
//   measurements of exercises and conditions), and the same for climbs on dials that had a rung by day 28.
//   More seeds: node tests/unit/game-simlib.mjs --r16 --seed <s>; numbers in docs/dev/progress/game.md.
import { simulate, summarize, r16 } from './game-simlib.mjs';

export const scripts = ['js/core/ns.js'];            // the sims load their own vm context (tests/sim/load.mjs)

export const tests = {
  async 'C3: a simulated non-learner gets a personal best in at most 10 % of sessions (dial bests and venue bests)'(ES, assert) {
    const { runs } = await simulate({ learners: 20, days: 42, type: 'stalled', seed: 'calib-pb', venues: true });
    const s = summarize(runs), st = s.types.stalled;
    assert.ok(st.sessions >= 200, 'enough sessions: ' + st.sessions);
    assert.ok(st.pbShare <= 0.10, 'non-learner sessions with a best: ' + (100 * st.pbShare).toFixed(1) + ' %');
  },
  async 'R16 final: ≤ 5 % of players hold an unsupported rung at days 28 and 56; improvers rise by ≥ 2 from day 14 to 56 (the 28→56 ratio reported)'(ES, assert) {
    const x = (await r16({ learners: 12, days: 56, seed: 'calib-r16' })).default, st = x.stalled, im = x.improver;
    const row = (t) => Object.entries(t.levelByDay).map(([d, v]) => d + ':' + v).join(' '), pc = (v) => (v === Infinity ? '∞' : (100 * v).toFixed(1) + ' %');
    const climbs = im.late.climb > 0 ? st.late.climb / im.late.climb : (st.late.climb > 0 ? Infinity : 0);
    // reported, not a gate (R16 final)
    console.log('    R16 calib-r16: level change 28→56 non-learners ' + x.stChange + ' vs improvers ' + x.imChange + ' (' + pc(x.ratio) + '); climbs on dials with a rung by day 28 ' +
      st.late.climb + ' vs ' + im.late.climb + ' (' + pc(climbs) + '); rungs after day 28 (new exercise/new dial/climb) ' + JSON.stringify(st.late) + ' vs ' + JSON.stringify(im.late) +
      '; median levels ' + row(st) + ' | ' + row(im));
    const checks = [
      ['unsupported rungs at day 28 ≤ 5 %: ' + pc(x.overAt[28]), x.overAt[28] <= 0.05],
      ['unsupported rungs at day 56 ≤ 5 %: ' + pc(x.overAt[56]), x.overAt[56] <= 0.05],
      ['improvers +2 from day 14 to 56: ' + x.imRise, x.imRise >= 2]];
    const bad = checks.filter((c) => !c[1]);
    assert.ok(!bad.length, bad.map((c) => c[0]).join('; ') + ' | levels ' + row(st) + ' / ' + row(im));
  }
};
