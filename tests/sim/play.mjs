// Play-through measures for RV11-play (docs/dev/reviews/RV11-play.md) on simulated learners through the real planner,
// flow, controller and learner (synthetic specs as in run.mjs; the controller decides every dial and condition):
//   P1  a beginner's first two Crowd training days: share of trials at the near-twin step (similar 3) and at ≥ 2;
//       Repair's first two days at "fading out" or past (fill ≥ 4)
//   P2  trials whose run holds a live kind (swell, pace): share at step 0 ("· none"), and labels that say "none"
//   P5  sittings after the dose lever fired: did the exercise reach its amount that day?
//   P6  exercises per sitting, trials past the day's amount, the share of training days with each exercise
//   P9  Strange voices' stage records: days counted and the stage reached
// Usage: node tests/sim/play.mjs [--learners 24] [--days 30] [--json out.json] [--typed 1]
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { makeLearner, respond, synthSpec, newDay, hear } from './learners.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const r3 = (x) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 1000) / 1000);

export function play({ learners = 24, days = 30, seed = 'play' } = {}) {
  const ES = loadEngine(), E = ES.engine;
  const m = { p1: { crowd: 0, twin: 0, two: 0, repair: 0, fade: 0 }, p2: { live: 0, zero: 0, noneLabel: 0, moving: 0 }, p5: { sittings: 0, reached: 0 },
    p6: { sittings: 0, exSum: 0, single: 0, past: 0, trials: 0, dayEx: {}, trainDays: 0 }, p9: { strangeDays: 0, stages: {} } };
  for (let li = 0; li < learners; li++) {
    const r = ES.core.rng(seed + ':' + li), S = makeLearner(ES, li, r.fork('who'));
    let now = DAY0;
    const lr = E.learner.create(null, () => now);
    lr.state.seed = seed + li;
    const log = { sessions: [] }, crowdDays = new Set(), repairDays = new Set(), trainedDays = new Set();
    const synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % 25 === 7) ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i));
    for (let day = 0; day < days; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (r.next() > S.adherence) continue;
      now = DAY0 + day * DAY;
      const dosed = Object.keys(lr.state.plat || {}).filter((ex) => (lr.state.plat[ex].doseN || 0) > 0);
      const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day) });
      const sess = { id: 's' + day, start: now, end: now, mode: 'edge', sets: [] }, exs = new Set(), perEx = {};
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: seed + ':' + li + ':' + day + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
          avoidVoices: st.avoidVoices, synth, daysAway: st.daysAway, trials: st.trials, role: st.role, check: st.check });
        if (!st.check) exs.add(st.exId);
        let spec;
        while ((spec = E.flow.next(sc))) {
          const { response } = respond(S, spec, 0);
          now += 7000;
          const ans = E.flow.answer(sc, spec, response), setg = spec.setting;
          if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
          perEx[st.exId] = (perEx[st.exId] || 0) + 1;
          if (setg.warmup || setg.anchor) continue;
          const dl = setg.dials || {};
          if (st.exId === 'crowd') { crowdDays.add(day); if (crowdDays.size <= 2) { m.p1.crowd++; if (dl.similar >= 3) m.p1.twin++; if (dl.similar >= 2) m.p1.two++; } }
          if (st.exId === 'repair') { repairDays.add(day); if (repairDays.size <= 2) { m.p1.repair++; if (dl.fill >= 4) m.p1.fade++; } }
          const cd = setg.cond;
          if (cd && (cd.family === 'swell' || cd.family === 'pace')) {
            m.p2.live++;
            const d = E.dialDef(st.exId, cd.family === 'swell' ? 'swell' : 'pace'), v = d ? dl[d.id] : null;
            if (typeof v === 'number' && Math.round(v) <= (d ? d.min : 0)) m.p2.zero++;
            if (/none/.test(cd.label || '')) m.p2.noneLabel++;
          }
          if (dl.swell > 0 || dl.pace > 0) m.p2.moving++;
        }
        sess.sets.push(E.flow.end(sc));
      }
      sess.end = now; sess.answered = sess.sets.reduce((a, x) => a + (x.n || 0), 0); log.sessions.push(sess);
      if (!sess.answered) continue;
      trainedDays.add(day);
      m.p6.sittings++; m.p6.exSum += exs.size; if (exs.size === 1) m.p6.single++;
      Object.keys(perEx).forEach((ex) => {
        const row = (lr.state.days[ex] || []).find((x) => x[0] === new Date(DAY0 + day * DAY).toDateString()) || null;
        const amt = E.dose.amountOf(ex, row ? row[3] : 'other', lr), unit = E.dose.UNIT[ex] || 1;
        m.p6.trials += perEx[ex]; m.p6.past += Math.max(0, perEx[ex] - Math.ceil(amt.scored / unit));
        m.p6.dayEx[ex] = (m.p6.dayEx[ex] || 0) + 1;
      });
      dosed.forEach((ex) => { m.p5.sittings++; const td = E.dose.today(ex, { learner: lr, now: DAY0 + day * DAY + 3600000 }); if (td.reached) m.p5.reached++; });
      for (const ex of new Set(sess.sets.map((s) => s.ex))) { const pr = E.plateau.check(ex, { learner: lr, log, now, headphones: S.headphones, mode: 'edge' }); if (pr) E.plateau.apply(ex, pr, { learner: lr, log }); }
    }
    m.p6.trainDays += trainedDays.size;
    m.p9.strangeDays += ((lr.state.days || {}).strange || []).filter((x) => x[1] >= 40).length;
    Object.keys(lr.state.stage || {}).filter((k) => k.indexOf('strange') === 0 && /\|focus$/.test(k)).forEach((k) => { const s = lr.state.stage[k].s; m.p9.stages[s] = (m.p9.stages[s] || 0) + 1; });
  }
  return {
    learners, days,
    P1: { crowdTrials: m.p1.crowd, nearTwinShare: r3(m.p1.twin / m.p1.crowd), similarAtLeast2Share: r3(m.p1.two / m.p1.crowd), repairTrials: m.p1.repair, fadingShare: r3(m.p1.fade / m.p1.repair) },
    P2: { liveRunTrials: m.p2.live, atStep0Share: r3(m.p2.zero / Math.max(1, m.p2.live)), labelledNone: m.p2.noneLabel, trialsWithMovement: m.p2.moving },
    P5: { dosedSittings: m.p5.sittings, reachedShare: r3(m.p5.reached / Math.max(1, m.p5.sittings)) },
    P6: { sittings: m.p6.sittings, exPerSitting: r3(m.p6.exSum / Math.max(1, m.p6.sittings)), oneExerciseShare: r3(m.p6.single / Math.max(1, m.p6.sittings)),
      trialsPastAmountShare: r3(m.p6.past / Math.max(1, m.p6.trials)), dayShareByEx: Object.fromEntries(Object.entries(m.p6.dayEx).map(([ex, n]) => [ex, r3(n / Math.max(1, m.p6.trainDays))])) },
    P9: { strangeDays40: m.p9.strangeDays, strangeStages: m.p9.stages }
  };
}

if (process.argv[1] && process.argv[1].endsWith('play.mjs')) {
  const t0 = Date.now(), out = play({ learners: +opt('learners', 24), days: +opt('days', 30), seed: opt('seed', 'play') });
  out.secs = (Date.now() - t0) / 1000;
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}
