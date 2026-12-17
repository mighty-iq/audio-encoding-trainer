// Lab 1.2 simulations (brief lab12 acceptance; PLAN-v1.2 F2; R18 §6.3, R19 §5.3): simulated players train with
// surprises (tests/unit/lab-simlib12.mjs: about 3.5 sessions a week, a third of trials with a surprise, a 20-point cost
// on the words after it). A real 10-point gain (20 → 10 points over four weeks) becomes visible in pooled data within
// weeks; a player's meter does not claim a gain from noise (no gain, with or without drift in general accuracy) over
// six weekly looks. Small n here (fast); `node tests/unit/lab-simreport12.mjs` prints the full table (docs/dev/progress/lab12.md).
import { loadLab12, trainingRows, meterAt } from './lab-simlib12.mjs';

export function setup() { return loadLab12(); }
const T0 = Date.UTC(2027, 0, 4, 17), N = +(process.env.LAB_SIM_N || 20);
const LOOKS = [5, 6, 7, 8, 9, 10];

function community(ES, k, label, cfg, week) {
  const R = ES.lab.recovery, out = [];
  for (let p = 0; p < k; p++) {
    const m = meterAt(ES, trainingRows(ES, Object.assign({ seed: label, player: p, weeks: week, t0: T0 }, cfg)), week, T0);
    if (m.change.d !== null) out.push({ d: m.change.d, se: m.change.se });
  }
  return R.pool(out);
}

export const tests = {
  'RV12-science M2: the data-only part counts the base variance once (the fit\'s SD and the base\'s SD in quadrature); non-learners\' change z-scores have SD near 1'(ES, assert) {
    const R = ES.lab.recovery, E = ES.engine.recovery;
    const rows = trainingRows(ES, { seed: 'm2-once', player: 1, weeks: 4, t0: T0, cost: 0.9, costEnd: 0.9, logit: true });
    const f = E.estimate(rows, { prior: false, z: 1.645 }), b = f.byEx.crowd, d = R.dataOnly(f);
    assert.ok(b.seFit > 0 && b.seBase > 0, 'the engine reports the fit\'s SD and the base\'s SD apart');
    assert.ok(Math.abs(d.se - Math.sqrt(b.seFit * b.seFit + b.seBase * b.seBase)) <= 0.011, 'SD ' + d.se + ' = √(' + b.seFit + '² + ' + b.seBase + '²)');
    assert.ok(Math.abs(d.costDb - b.costDb) <= 0.011, 'one exercise: the data-only cost is the flat fit\'s');
    // the shrunk estimate's interval counts the base once too (its half-width over z, against the fit with the prior)
    const s = E.estimate(rows, { z: 1.645 }).byEx.crowd;
    assert.ok(Math.abs((s.hi - s.lo) / (2 * 1.645) - Math.sqrt(s.seFit * s.seFit + s.seBase * s.seBase)) <= 0.011);
    const zs = [];
    for (let p = 0; p < 3 * N; p++) {
      const m = meterAt(ES, trainingRows(ES, { seed: 'm2-z', player: p, weeks: 10, t0: T0, cost: 0.9, costEnd: 0.9, logit: true }), 10, T0);
      if (m.change.d !== null) zs.push(m.change.d / m.change.se);
    }
    const mz = zs.reduce((a, x) => a + x, 0) / zs.length, sz = Math.sqrt(zs.reduce((a, x) => a + (x - mz) ** 2, 0) / zs.length);
    console.log('    no gain: change z at week 10, mean ' + mz.toFixed(2) + ', SD ' + sz.toFixed(2) + ' (' + zs.length + ' players)');
    assert.ok(zs.length >= 2 * N && sz >= 0.7 && sz <= 1.15 && Math.abs(mz) < 0.5, 'calibrated: SD ' + sz.toFixed(2) + ', mean ' + mz.toFixed(2));
  },
  'pooled data: a real 10-point gain reads "smaller" by week 6 in nearly every simulated community of 20 players; no gain never does'(ES, assert) {
    const C = Math.max(4, Math.round(N / 3)), gain = { cost: 0.2, costEnd: 0.1, gainWeeks: 4 }, none = { cost: 0.2, costEnd: 0.2 };
    let hit = 0, false1 = 0;
    for (let c = 0; c < C; c++) {
      const g = community(ES, 20, 'pool-gain-' + c, gain, 6), z = community(ES, 20, 'pool-none-' + c, none, 6);
      if (g.verdict === 'smaller') hit++;
      if (z.verdict === 'smaller') false1++;
    }
    console.log('    pooled (20 players, week 6): gain read ' + hit + '/' + C + ', no gain read ' + false1 + '/' + C);
    assert.ok(hit >= C - 1, 'gain visible in pooled data: ' + hit + '/' + C);
    assert.ok(false1 <= 1, 'no false pooled claims: ' + false1 + '/' + C);
  },
  'a player\'s meter never claims a gain from noise: no gain (points or logits, with drift in general accuracy) over six weekly looks'(ES, assert) {
    const cases = [['no gain', { cost: 0.2, costEnd: 0.2 }], ['no gain, drift', { cost: 0.9, costEnd: 0.9, logit: true, drift: 0.15 }]];
    const P = 3 * N;
    for (const [label, cfg] of cases) {
      let ever = 0, shown = 0;
      for (let p = 0; p < P; p++) {
        const rows = trainingRows(ES, Object.assign({ seed: 'noise:' + label, player: p, weeks: 10, t0: T0 }, cfg));
        let e = false;
        for (const w of LOOKS) { const m = meterAt(ES, rows, w, T0); if (m.change.verdict === 'smaller') e = true; if (w === 10 && m.now.show) shown++; }
        if (e) ever++;
      }
      console.log('    ' + label + ': a gain claimed at any of 6 weekly looks by ' + ever + '/' + P + ' players; the cost itself shown for ' + shown + '/' + P);
      assert.ok(ever / P <= 0.08, label + ': false claims ' + ever + '/' + P);
      assert.ok(shown / P >= 0.9, 'a real 20-point cost is shown as a number');
    }
  }
};
