// Posterior drift of non-learners (fix3-game's R16 finding, 2026-12-04): simulated stalled learners (true thresholds
// fixed) through the real planner, flow, controller and learner. Per (learner, context, dial) with data: the posterior
// mean at the end of the measuring week (day 7) and at the last day, in mark steps (js/game/marks.js: 1.5 dB on a dB
// dial, half a level on an ordinal one), and its distance from the true threshold; and Edge's planned vs observed
// accuracy after the first week. Targets (RV11b-science L8: which median): the signed median shift within ±0.5 step
// (a bias: estimates that creep one way); the median |Δm| is reported, not a target (a posterior that tracks with drift
// wanders about a step either way over 8 weeks: driftScale 1.5); worst dial reported; planned vs observed ±0.03.
// Usage: node tests/sim/drift.mjs [--learners 24] [--days 56] [--type stalled] [--json out.json] [--assume k=v,…] [--plug-in] [--no-cal] [--cal ex=z,…]
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { makeLearner, respond, synthSpec, newDay, hear, trueTheta, ASSUME } from './learners.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const r3 = (x) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 1000) / 1000);
const med = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.floor((b.length - 1) / 2)]; };
function stepOf(d) { return d.kind === 'ord' ? 0.5 : d.unit === 'dB' ? 1.5 : (d.step || 1) * 6; }

export function drift({ learners = 24, days = 56, type = 'stalled', seed = 'drift', assume = {}, tune = null } = {}) {
  const ES = loadEngine(), E = ES.engine, rows = [], cal = { n: 0, p: 0, o: 0, byEx: {} };
  if (typeof tune === 'function') tune(E);                      // engine switches for experiments (--plug-in)
  for (let li = 0; li < learners; li++) {
    const r = ES.core.rng(seed + ':' + li), S = makeLearner(ES, li, r.fork('who'), type, Object.assign({}, ASSUME, assume));
    let now = DAY0;
    const lr = E.learner.create(null, () => now);
    lr.state.seed = seed + li;
    const log = { sessions: [] }, synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % 25 === 7) ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i));
    let snap7 = null;
    for (let day = 0; day < days; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (day === 7) snap7 = JSON.parse(JSON.stringify(lr.state.dials));
      if (r.next() > S.adherence) continue;
      now = DAY0 + day * DAY;
      const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day) });
      const sess = { id: 's' + day, start: now, end: now, mode: 'edge', sets: [] };
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: seed + ':' + li + ':' + day + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
          avoidVoices: st.avoidVoices, synth, daysAway: st.daysAway, trials: st.trials, role: st.role, check: st.check });
        let spec;
        while ((spec = E.flow.next(sc))) {
          const { response } = respond(S, spec, 0.12 * (r.next() - 0.5));
          now += 7000;
          const ans = E.flow.answer(sc, spec, response), res = ans.result, s = spec.setting;
          if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
          if (day >= 7 && !s.anchor && !s.warmup && !spec.meta.decision.overnight && !spec.meta.catch && !res.aside) {
            const pl = spec.meta.planned !== undefined ? spec.meta.planned : spec.meta.decision.p, c = (cal.byEx[st.exId] = cal.byEx[st.exId] || { n: 0, p: 0, o: 0 });
            cal.n++; cal.p += pl; cal.o += res.prop; c.n++; c.p += pl; c.o += res.prop;
          }
        }
        sess.sets.push(E.flow.end(sc));
      }
      sess.end = now; sess.answered = sess.sets.reduce((a, x) => a + (x.n || 0), 0); log.sessions.push(sess);
    }
    if (!snap7) continue;
    Object.keys(lr.state.dials).forEach((k) => {
      const i = k.lastIndexOf('.'), ck = k.slice(0, i), id = k.slice(i + 1), ex = ck.split('@')[0], d = E.dialDef(ex, id), a = snap7[k], b = lr.state.dials[k];
      if (!d || !a || !(a.n >= 10)) return;
      const st = stepOf(d), tru = trueTheta(S, ex, ck, d);
      rows.push({ li, key: k, dial: ex + '.' + id, d7: a.m, dN: b.m, n7: a.n, nN: b.n, dm: d.dir * (b.m - a.m) / st, e7: d.dir * (a.m - tru) / st, eN: d.dir * (b.m - tru) / st });
    });
  }
  const byDial = {};
  rows.forEach((x) => { (byDial[x.dial] = byDial[x.dial] || []).push(x); });
  const dials = Object.fromEntries(Object.entries(byDial).map(([k, a]) => [k, { n: a.length, medianShift: r3(med(a.map((x) => x.dm))), medianAbsShift: r3(med(a.map((x) => Math.abs(x.dm)))),
    medianErr7: r3(med(a.map((x) => x.e7))), medianErrEnd: r3(med(a.map((x) => x.eN))) }]));
  const worst = Object.entries(dials).filter(([, v]) => v.n >= 5).sort((a, b) => Math.abs(b[1].medianShift) - Math.abs(a[1].medianShift))[0];
  return { learners, days, type, pairs: rows.length, medianShiftSteps: r3(med(rows.map((x) => x.dm))), medianAbsShiftSteps: r3(med(rows.map((x) => Math.abs(x.dm)))),
    medianErrDay7: r3(med(rows.map((x) => x.e7))), medianErrEnd: r3(med(rows.map((x) => x.eN))), worstDial: worst ? { dial: worst[0], ...worst[1] } : null, dials,
    edge: { n: cal.n, planned: r3(cal.p / Math.max(1, cal.n)), observed: r3(cal.o / Math.max(1, cal.n)), byEx: Object.fromEntries(Object.entries(cal.byEx).map(([ex, c]) => [ex, { n: c.n, planned: r3(c.p / c.n), observed: r3(c.o / c.n) }])) } };
}

if (process.argv[1] && process.argv[1].endsWith('drift.mjs')) {
  const as = {}; (opt('assume', '') || '').split(',').filter(Boolean).forEach((kv) => { const [k, v] = kv.split('='); as[k] = +v; });
  // E.model.plugIn: M1 experiment; --no-cal / --cal ex=z,…: B-07's per-exercise calibration off or overridden (controller.js)
  const plug = args.includes('--plug-in'), noCal = args.includes('--no-cal'), cal = (opt('cal', '') || '').split(',').filter(Boolean).map((kv) => kv.split('='));
  const tune = plug || noCal || cal.length ? (E) => { if (plug) E.model.plugIn = true; if (noCal) E.model.calib = false; cal.forEach(([ex, z]) => { E.model.cal = Object.assign({}, E.model.cal, { [ex]: +z }); }); } : null;
  const t0 = Date.now(), out = drift({ learners: +opt('learners', 24), days: +opt('days', 56), type: opt('type', 'stalled'), seed: opt('seed', 'drift'), assume: as, tune });
  out.secs = (Date.now() - t0) / 1000;
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
  const { dials, ...head } = out;
  console.log(JSON.stringify(head, null, 1));
}
