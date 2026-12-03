// Ramp check for the Weekly Night Out and the daily minute (not a test; run by hand): simulated learners
// (tests/sim/learners.mjs, 1.1 assumptions) through the engine's planner and flow (tests/unit/game-simlib.mjs); on
// day 7 and day 42 each learner meets every rung of the challenges (the real generators' trials, as players get
// them) and the chance of a fully right trial is read from the learner's true thresholds (pTrue per slot,
// a quarter of trials coupled across slots as respond() does). Prints, per stop option, the median over learners.
// A good ramp starts near 90 % for a first-week player and ends near 40–55 % for a sixth-week improver.
// Usage: node tests/unit/game-ramps.mjs [--learners 30] [--weeks 8] [--days 14]
import { simulate } from './game-simlib.mjs';
import { pTrue } from '../sim/learners.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? +args[i + 1] : d; };
const N = opt('learners', 30), WEEKS = opt('weeks', 8), DAYS = opt('days', 14);
const snaps = {};      // 'day7'|'day42' → [{li, type, rows:{key: [p per rung]}}]
function trialP(S, spec) {
  const k = spec.question.slots.length, ps = spec.question.slots.map((_, i) => pTrue(S, spec, 0, i)), p = pTrue(S, spec, 0);
  return 0.25 * p + 0.75 * ps.reduce((a, x) => a * x, 1);
}
await simulate({ learners: N, days: 43, seed: 'ramps', onSet: (o) => {
  const tag = o.day === 7 ? 'day7' : o.day === 42 ? 'day42' : null;
  if (!tag || o.out['_' + tag]) return;
  o.out['_' + tag] = 1;
  const G = o.ES.game, rows = {};
  const wk0 = G.weekly.weekKey(Date.UTC(2026, 10, 2));
  for (let w = 0; w < WEEKS; w++) {
    const wk = G.weekly.weekKey(Date.UTC(2026, 10, 2) + w * 7 * 864e5), rt = G.weekly.route(wk);
    rt.stops.forEach((s) => {
      const key = 'weekly ' + s.ex + '@' + s.venue + (s.family ? ':' + s.family : '');
      if (rows[key]) return;
      try { rows[key] = G.weekly.trials(wk, s.k).map((t) => trialP(o.S, Object.assign({}, t, { meta: Object.assign({}, t.meta, { ctxKey: t.ex }) }))); } catch (e) { /* not on this data */ }
    });
  }
  for (let d = 0; d < DAYS; d++) {
    const day = G.daily.dayKey(Date.UTC(2026, 10, 2) + d * 864e5), rt = G.daily.route(day), key = 'daily ' + rt.ex + '@' + rt.venue + (rt.family ? ':' + rt.family : '');
    if (rows[key]) continue;
    try { rows[key] = G.daily.trials(day).map((t) => trialP(o.S, Object.assign({}, t, { meta: Object.assign({}, t.meta, { ctxKey: t.ex }) }))); } catch (e) { /* not on this data */ }
  }
  (snaps[tag] = snaps[tag] || []).push({ type: o.S.type, rows });
} });
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
for (const tag of ['day7', 'day42']) {
  const S = (snaps[tag] || []).filter((x) => tag === 'day7' || x.type === 'improver');
  console.log('\n' + tag + (tag === 'day42' ? ' (improvers)' : ' (all types)') + ', n ' + S.length + ': median chance of a fully right trial per rung');
  const keys = [...new Set(S.flatMap((x) => Object.keys(x.rows)))].sort();
  for (const k of keys) {
    const rungs = Math.max(...S.map((x) => (x.rows[k] || []).length));
    const line = Array.from({ length: rungs }, (_, i) => med(S.map((x) => x.rows[k] && x.rows[k][i]).filter((v) => typeof v === 'number')));
    console.log('  ' + k.padEnd(34) + line.map((v) => v === null ? '  - ' : String(Math.round(v * 100)).padStart(4)).join(''));
  }
}
