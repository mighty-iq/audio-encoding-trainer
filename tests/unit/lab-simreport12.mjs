// Full rates for the Lab 1.2 simulations (docs/dev/progress/lab12.md): `node tests/unit/lab-simreport12.mjs [players]`.
// Per-player meter (gain and no gain, weekly looks 4–10), pooled communities of 10, 20 and 40 players, and the Through
// check's bias and spread. Models: tests/unit/lab-simlib12.mjs. MIT licence.
import { loadLab12, trainingRows, meterAt, throughListener } from './lab-simlib12.mjs';

const ES = loadLab12(), R = ES.lab.recovery, T0 = Date.UTC(2027, 0, 4, 17), N = +(process.argv[2] || 100);
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const pct = (x) => Math.round(100 * x) + ' %';
const CASES = [['gain 20 → 10 points (4 weeks)', { cost: 0.2, costEnd: 0.1, gainWeeks: 4 }], ['no gain', { cost: 0.2, costEnd: 0.2 }],
  ['no gain, general accuracy drifting up', { cost: 0.9, costEnd: 0.9, logit: true, drift: 0.15 }]];

console.log('| case | per-player claim "smaller" by week 5 · 6 · 8 · 10 (ever) | judged at week 10 | words in the latest 2 weeks | mean change (dB) |');
console.log('|---|---|---|---|---|');
for (const [label, cfg] of CASES) {
  const ever = { 5: 0, 6: 0, 8: 0, 10: 0 }, words = [], ds = [];
  let judged = 0;
  for (let p = 0; p < N; p++) {
    const rows = trainingRows(ES, Object.assign({ seed: 'rep:' + label, player: p, weeks: 10, t0: T0 }, cfg));
    let e = false;
    for (const w of [4, 5, 6, 7, 8, 9, 10]) {
      const m = meterAt(ES, rows, w, T0);
      if (m.change.verdict === 'smaller') e = true;
      if (ever[w] !== undefined && e) ever[w]++;
      if (w === 10) { if (m.change.d !== null) { judged++; ds.push(m.change.d); } words.push(m.change.n2 || 0); }
    }
  }
  console.log('| ' + label + ' | ' + [5, 6, 8, 10].map((w) => pct(ever[w] / N)).join(' · ') + ' | ' + pct(judged / N) + ' | ' + Math.round(mean(words)) + ' | ' + mean(ds).toFixed(2) + ' |');
}
console.log('\n| community | weeks 5 · 6 · 8: read "smaller" (gain) | weeks 5 · 6 · 8: read "smaller" (no gain) |');
console.log('|---|---|---|');
const C = Math.max(10, Math.round(N / 5));
for (const k of [10, 20, 40]) {
  const g = { 5: 0, 6: 0, 8: 0 }, z = { 5: 0, 6: 0, 8: 0 };
  for (let c = 0; c < C; c++) {
    for (const [cfg, acc] of [[CASES[0][1], g], [CASES[1][1], z]]) {
      const per = {};
      for (let p = 0; p < k; p++) {
        const rows = trainingRows(ES, Object.assign({ seed: 'com:' + k + ':' + c + ':' + (acc === g ? 'g' : 'z'), player: p, weeks: 8, t0: T0 }, cfg));
        for (const w of [5, 6, 8]) { const m = meterAt(ES, rows, w, T0); if (m.change.d !== null) (per[w] = per[w] || []).push({ d: m.change.d, se: m.change.se }); }
      }
      for (const w of [5, 6, 8]) if (R.pool(per[w] || []).verdict === 'smaller') acc[w]++;
    }
  }
  console.log('| ' + k + ' players (' + C + ' communities) | ' + [5, 6, 8].map((w) => pct(g[w] / C)).join(' · ') + ' | ' + [5, 6, 8].map((w) => pct(z[w] / C)).join(' · ') + ' |');
}
const errs = [], sds = [];
for (let p = 0; p < N * 2; p++) { const { fin, truth } = throughListener(ES, { seed: 'rep', player: p, form: p % 4, cost: 4 }); errs.push(fin.est.m - truth); sds.push(fin.est.s); }
const sd = Math.sqrt(mean(errs.map((e) => (e - mean(errs)) ** 2)));
console.log('\nThrough (' + errs.length + ' simulated runs, true cost 4 dB): bias ' + mean(errs).toFixed(2) + ' dB, run SD ' + sd.toFixed(2) + ' dB, reported SD ' + mean(sds).toFixed(2) + ' dB');
