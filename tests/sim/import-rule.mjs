// Which side's estimate is nearer to the truth when two records are joined (js/core/store-import.js; DECISIONS 2026-12-22,
// the import rule)? One simulated listener (tests/sim/learners.mjs) trains for some weeks on one device, then on a second,
// empty one that never gets the backup. At each checkpoint every dial that both records have is compared with the
// listener's true threshold, for the rules below. Real planner, flow and learner; no store. MIT licence.
//   node tests/sim/import-rule.mjs [players per type, default 2] [days on the first device, default 42] [types, default improver,early,stalled,weak]
// The table of DECISIONS: 16 players per type after 42 days; 10 improver,stalled after 84 days; 6 improver,stalled after 180 days.
import { makeWindow, loadScripts } from '../unit/run.mjs';
import { ENGINE_FILES } from './load.mjs';
import * as SIM from './learners.mjs';

const DAY = 86400000, T0 = Date.UTC(2026, 9, 1, 17, 0, 0);
const N = +(process.argv[2] || 2), W = +(process.argv[3] || 42), TYPES = (process.argv[4] || 'improver,early,stalled,weak').split(',');
const CHECKS = W >= 180 ? [7, 14, 28, 42, 56, 84] : [1, 2, 3, 5, 7, 14, 21, 28, 42];
const SCRIPTS = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'tests/fixtures/rng.js', 'tests/fixtures/data-fixture.js', ...ENGINE_FILES];

function device(tag) {
  const win = makeWindow({}), bad = loadScripts(win, SCRIPTS).filter((e) => !/ENOENT/.test(String(e.error && e.error.message)));
  if (bad.length) throw new Error(bad.map((e) => e.file + ': ' + e.error.message).join('; '));
  const d = { ES: win.ES, tag, now: T0, log: { sessions: [] } };
  d.lr = win.ES.engine.learner.create(null, () => d.now);
  d.lr.state.seed = 'p' + tag;
  return d;
}
/** One planned session a day, answered by the listener. */
function train(dev, S, days, day0) {
  const E = dev.ES.engine, r = dev.ES.core.rng('train:' + dev.tag + ':' + day0);
  S.ES = dev.ES;
  const synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % 25 === 7 ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : SIM.synthSpec(dev.ES, ex, setting, ctx, sc.rng.fork('s' + sc.i)));
  for (let d = 0; d < days; d++) {
    const t0 = day0 + d * DAY, sets = [];
    SIM.newDay(S, 'd' + Math.round(t0 / DAY), t0);
    dev.now = t0;
    for (const st of E.planner.session({ learner: dev.lr, log: dev.log, now: t0, mode: 'edge', minutes: 15, rng: r.fork('plan' + d) }).sets) {
      const sc = E.flow.start(st.exId, { mode: 'edge', learner: dev.lr, seed: 'x:' + dev.tag + ':' + t0 + ':' + sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
        avoidVoices: st.avoidVoices, synth, daysAway: st.daysAway, trials: st.trials, role: st.role, check: st.check });
      for (let spec; (spec = E.flow.next(sc));) {
        dev.now += 7000;
        const a = E.flow.answer(sc, spec, SIM.respond(S, spec, 0).response);
        if (a.listen) { const b = E.flow.listen(sc); if (b && b.n) { SIM.hear(S, st.exId, b.n); E.flow.heard(sc, b, b.n); dev.now += b.n * 4500; } }
      }
      sets.push(E.flow.end(sc));
    }
    dev.log.sessions.push({ id: 's' + t0, start: t0, end: dev.now, activeMs: dev.now - t0, mode: 'edge', sets, answered: sets.reduce((a, x) => a + (x.n || 0), 0) });
  }
  SIM.newDay(S, 'end' + day0 + days, day0 + days * DAY);
}

const rows = [];
for (const type of TYPES) {
  for (let i = 1; i <= N; i++) {
    const seed = type[0] + W + ':' + i, one = device('one' + seed), two = device('two' + seed);
    const S = SIM.makeLearner(one.ES, seed, one.ES.core.rng('human:' + seed).fork('who'), type);
    S.adherence = 1;
    train(one, S, W, T0);
    const first = JSON.parse(JSON.stringify(one.lr.state.dials));
    let day = W + 1, done = 0;
    for (const c of CHECKS) {
      train(two, S, c - done, T0 + day * DAY);
      day += c - done; done = c;
      const now = T0 + day * DAY;
      Object.entries(two.lr.state.dials).forEach(([k, b]) => {
        const [ex, id] = k.split('.'), a = first[k], d = two.ES.engine.dialDef(ex, id);
        if (!a || !d || !S.dials[k]) return;
        const age = (x) => Math.sqrt(x.s * x.s + (d.drift * 4) ** 2 * Math.min(30, Math.max(0, (now - x.at) / DAY)));
        // numbers only: an object of a device would keep its whole window in memory
        rows.push({ c, th: SIM.trueTheta(S, ex, ex, d, now), am: a.m, an: a.n, bm: b.m, bn: b.n, wa: 1 / age(a) ** 2, wb: 1 / age(b) ** 2 });
      });
    }
  }
}
const RULES = {
  'the newer one (1.2.0)': (r) => r.bm,
  'the first device': (r) => r.am,
  '60 answers or half': (r) => (r.bn >= 60 || r.bn * 2 >= r.an ? r.bm : r.am),
  'half (1.2.1)': (r) => (r.bn * 2 >= r.an ? r.bm : r.am),
  'weighted by certainty': (r) => (r.wa * r.am + r.wb * r.bm) / (r.wa + r.wb)
};
const mean = (f, q) => (q.length ? q.reduce((s, r) => s + Math.abs(f(r) - r.th), 0) / q.length : NaN).toFixed(2).padStart(6);
console.log(`Mean distance from the true threshold (dial units), ${N * TYPES.length} players, ${W} days on the first device; columns: days on the second`);
console.log(''.padEnd(24) + CHECKS.map((c) => String(c).padStart(6)).join('') + '   all');
Object.entries(RULES).forEach(([name, f]) => console.log(name.padEnd(24) + CHECKS.map((c) => mean(f, rows.filter((r) => r.c === c))).join('') + mean(f, rows)));
