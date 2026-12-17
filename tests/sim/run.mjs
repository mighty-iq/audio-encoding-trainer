// Engine verification: generator checks (independent solver + shortcut responders over `--seeds` trials per
// generator) and simulated learners (`--learners` × `--days` per mode) through the real planner, flow, controller,
// learner, path and plateau code. Most simulated trials use a synthetic spec with the fields the engine reads;
// every 25th trial, and every Voices trial, uses the real generator.
// Usage: node tests/sim/run.mjs [--seeds 10000] [--learners 200] [--days 60] [--modes edge,path,variety,focus]
//        [--skip-checks] [--skip-sim] [--json out.json] [--salt s] [--room margin] [--plug-in] [--calib-detail] [--calib-why] [--no-cal] [--cal crowd=0.3,…] [--scene] [--schedule 1.1|1.0] [--assume T=40,rove=0.5,sc=0.25,consol=1,b9=1]
//        [--mixed] (B-01: the answer box shows one typed question beside tapped ones, ES.engine.answers.uiMixed)
//        [--compare] (Edge under the 1.0 and the 1.1 schedule, for several learner assumptions: time to +1 dB-eq,
//        gain at the end, retention 30 days after the last session)
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { runChecks } from './checks.mjs';
import { makeLearner, respond, synthSpec, trueTheta, newDay, hear, endSession, ASSUME, ASSUME_10 } from './learners.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes('--' + k);
const SEEDS = +opt('seeds', 10000), N = +opt('learners', 200), DAYS = +opt('days', 60), SALT = opt('salt', '');   // --salt: new seeds for the learners
const MODES = opt('modes', 'edge,path,variety,focus').split(',');
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const q = (a, p) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * (b.length - 1)))]; };
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const r3 = (x) => x === null || x === undefined ? null : Math.round(x * 1000) / 1000;
function gauss(r) { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); }

const report = { at: new Date().toISOString(), seeds: SEEDS, learners: N, days: DAYS };
function parseAssume(str, base) {
  const a = Object.assign({}, base);
  (str || '').split(',').filter(Boolean).forEach((kv) => { const [k, v] = kv.split('='); a[k] = v === 'true' ? true : v === 'false' ? false : +v; });
  return a;
}
const SCHEDULE = opt('schedule', '1.1'), ASSUMED = parseAssume(opt('assume', ''), SCHEDULE === '1.0' && !opt('assume', '') ? ASSUME_10 : ASSUME);
const ENGINE_B9 = opt('engine-b9', null) === null ? undefined : opt('engine-b9') !== '0';
// Quieter-voice responder on one-voice Crowd trials (contract M0.1): its excess over chance per level bin.
function quietSummary(bins) {
  const out = {};
  for (const r of ['quiet', 'loud', 'moving']) {
    const qs = Object.entries(bins || {}).filter(([, v]) => v.dev && v.dev[r]).map(([bin, v]) => ({ bin, ...v.dev[r] }));
    const all = qs.find((q) => q.bin === 'all');
    // ruling R5: the louder-voice responder fails only where the target is not planned above the others (excess0)
    const ex = (q) => (r === 'loud' ? (q.excess0 === null || q.excess0 === undefined ? -1 : q.excess0) : q.excess);
    out[r] = { bins: qs.length, slots: all ? all.n : 0, acc: all ? all.acc : null, floor: all ? all.chance : null, targetQuieter: all && all.quieter !== undefined ? all.quieter : undefined,
      worstExcess: qs.length ? Math.max(...qs.map(ex)) : null, over005: qs.filter((q) => ex(q) > 0.05).map((q) => q.bin) };
    if (r === 'loud') out[r].reported = { acc: all ? all.acc : null, excessAll: all ? all.excess : null, note: 'R5: reported where the target is planned above the others' };
  }
  return out;
}

// ---------- generator checks ----------
if (!flag('skip-checks')) {
  const ES = loadEngine(), t0 = Date.now();
  const res = runChecks(ES, { seeds: SEEDS });
  report.checks = { secs: (Date.now() - t0) / 1000, solver: res.solver, shortcuts: {} };
  for (const [ex, bins] of Object.entries(res.shortcuts)) {
    // six-option bins are judged against the learner's floor there (report.checks.fits: 1 in the options that fit), not 1/6
    const flagged = Object.entries(bins).filter(([b, v]) => v.flag.length && b.indexOf('answer=six') !== 0).map(([b, v]) => ({ bin: b, n: v.n, flags: v.flag, dev: v.dev }));
    const worst = Math.max(...Object.entries(bins).filter(([b]) => b.indexOf('answer=six') !== 0).map(([, v]) => Math.abs(v.worst)));
    report.checks.shortcuts[ex] = { all: bins.all, bins: Object.keys(bins).length, flagged, worstDev: r3(worst) };
  }
  console.log('checks done in', report.checks.secs, 's');
  for (const [ex, r] of Object.entries(res.solver)) console.log(`  solver ${ex}: ${r.n} trials, ${r.fail} failing`, JSON.stringify(r.errors));
  for (const [ex, s] of Object.entries(report.checks.shortcuts)) console.log(`  shortcuts ${ex}: worst |acc−chance| ${s.worstDev} over ${s.bins} bins; flagged ${s.flagged.length}`, JSON.stringify(s.all.dev));
  report.checks.quieter = quietSummary(res.shortcuts.crowd);
  console.log('  level and moving-voice responders (Crowd) vs the B9 floor:', JSON.stringify(report.checks.quieter));
  report.checks.fits = res.fits;
  console.log('  six options vs the fit floor (RV11b-C2): ' + Object.entries(res.fits).map(([ex, b]) => ex + ' n ' + b.all.n + ' floor ' + b.all.floor + ' best responder ' +
    (b.all.responders ? b.all.responders.top + ' ' + b.all.responders.acc : '–') + ', flagged bins ' + res.fitsFlagged[ex].length).join('; '), JSON.stringify(res.fitsFlagged));
}

// generator checks on the stimulus data as built (exercises with material only)
if (flag('real')) {
  const R = loadEngine({ realData: true });
  if (R.data.manifest && !R.data.__fixture) {
    const t0 = Date.now(), res = runChecks(R, { seeds: SEEDS });
    report.checksReal = { secs: (Date.now() - t0) / 1000, ready: Object.fromEntries(R.engine.exercises.map((ex) => [ex, R.engine.items[ex].ready()])), solver: res.solver, shortcuts: {} };
    for (const [ex, bins] of Object.entries(res.shortcuts)) {
      const flagged = Object.entries(bins).filter(([b, v]) => v.flag.length && b.indexOf('answer=six') !== 0).map(([b, v]) => ({ bin: b, n: v.n, flags: v.flag }));
      report.checksReal.shortcuts[ex] = { all: bins.all, bins: Object.keys(bins).length, flagged, worstDev: r3(Math.max(...Object.entries(bins).filter(([b]) => b.indexOf('answer=six') !== 0).map(([, v]) => Math.abs(v.worst)))) };
    }
    console.log('real-data checks: ready', JSON.stringify(report.checksReal.ready));
    for (const [ex, r] of Object.entries(res.solver)) console.log(`  solver ${ex}: ${r.n} trials, ${r.fail} failing`, JSON.stringify(r.errors));
    for (const [ex, s] of Object.entries(report.checksReal.shortcuts)) console.log(`  shortcuts ${ex}: worst |acc−chance| ${s.worstDev}; flagged ${s.flagged.length}/${s.bins}`, JSON.stringify(s.all.dev));
    report.checksReal.quieter = quietSummary(res.shortcuts.crowd);
    console.log('  level and moving-voice responders (Crowd) vs the B9 floor:', JSON.stringify(report.checksReal.quieter));
    report.checksReal.fits = res.fits;
    console.log('  six options vs the fit floor (RV11b-C2): ' + Object.entries(res.fits).map(([ex, b]) => ex + ' n ' + b.all.n + ' floor ' + b.all.floor + ' best responder ' +
      (b.all.responders ? b.all.responders.top + ' ' + b.all.responders.acc : '–') + ', flagged bins ' + res.fitsFlagged[ex].length).join('; '), JSON.stringify(res.fitsFlagged));
  }
}

// ---------- simulated learners ----------
function trueIdx(ES, S, ex, ck, now) {
  const E = ES.engine, meta = E.dialMeta[ex], ref = meta.primary ? E.dialDef(ex, meta.primary).slope : 0.25;
  const act = E.activeDials(ex, { ctxKey: ck, allFamilies: true });
  return act.reduce((a, d) => a + d.dir * d.slope * (trueTheta(S, ex, ck, d, now) - d.prior.m), 0) / act.length / ref;
}

// The model's p for a trial's delivered setting with every component at its posterior mean (no uncertainty), in the
// trial's answer format (offset and slot floors): --calib-detail compares it with the plan's p (RV11b-science M1).
const CALIB_DETAIL = flag('calib-detail'), CALIB_WHY = flag('calib-why');
// B-07 (M7 fix round): the synthetic specs carry no scene (flow applies scene.js only to real specs), so a set planned
// with scene changes (1.2 A2–A5) eased trials by changes that never played: planned and observed both sat above the
// edge. Scene planning is off here unless --scene (the 1.2 runs before this fix); scenes are simulated with real
// stimuli in tests/sim/calib.mjs and tests/sim/surprise.mjs.
const SCENE = flag('scene');
function plugIn(E, lr, spec) {
  const ex = spec.ex, ck = spec.meta.ctxKey || lr.ctxKey(ex, false), dials = spec.setting.dials || {}, zs = lr.zStar(ex, ck), L = E.math.L, lg = E.math.logit;
  const act = lr.active(ex, { ctxKey: ck, family: lr.familyOf(ex, dials) }).filter((d) => typeof dials[d.id] === 'number');
  let F = 1;
  for (const d of act) { const p = lr.post(ex, d, ck); F *= lr.compP(d, dials[d.id], { m: p.m, s: 0 }, zs, 0); }
  const q = spec.question || {}, a = spec.setting.answer, typed = q.mode === 'type', six = !typed && a && a.n === 6, A = E.answers;
  const z = A ? (typed ? A.fmtZ(lr, ck, 'type') : six ? A.fmtZ(lr, ck, 'six') : 0) : 0;
  if (z) F = L(lg(Math.max(1e-6, Math.min(1 - 1e-6, F))) - z);
  const sl = (q.slots || []).filter((x) => x.kind !== 'locate');
  const g = sl.length && (typed || six) ? sl.reduce((t, x) => t + (typed ? lr.typedFloor(ex, x) : lr.slotFloor(x)), 0) / sl.length : lr.gammaOf(ex, dials);
  return Math.max(0, g + (1 - g - E.model.lapse) * F - (spec.meta.decision.sw || 0));
}
function simMode(mode, sopt = {}) {
  const ES = loadEngine(), E = ES.engine, schedule = sopt.schedule || SCHEDULE, assume = sopt.assume || ASSUMED, NL = sopt.learners || N;
  E.SCHEDULE = schedule;
  if (flag('mixed') && E.answers) E.answers.uiMixed = true;        // B-01: Echo's typed step as one typed question a message
  if (sopt.b9 !== undefined) E.B9 = sopt.b9; else if (ENGINE_B9 !== undefined) E.B9 = ENGINE_B9;
  if (opt('drift', null)) E.model.driftScale = +opt('drift', 1);
  if (opt('room', null) !== null && E.answers) E.answers.P.roomMargin = +opt('room');      // answers.setFormat's margin (H2)
  if (flag('plug-in')) E.model.plugIn = true;                                                // plans at the posterior means (M1 experiment)
  // B-07: the plan's per-exercise calibration (controller.js calOf): --no-cal turns it off, --cal ex=z,… overrides it
  if (flag('no-cal')) E.model.calib = false;
  (opt('cal', '') || '').split(',').filter(Boolean).forEach((kv) => { const [ex, z] = kv.split('='); E.model.cal = Object.assign({}, E.model.cal, { [ex]: +z }); });
  const out = { mode, schedule, assume, learners: [], times: [], plateau: [], path: [], first: { n: 0, all: 0, maxNew: 0 }, variety: { diffVoice: 0, n: 0, diffFam: 0, nFam: 0 },
    focus: { dist: 0, farEdge: 0, farSets: 0, sets: 0 }, runs: { n: 0, short: 0, labelled: 0, trials: 0, perSetEx: [], dose: { days: 0, reached: 0 }, exPerSession: [] },
    calib: {}, calibD: {}, calibW: {}, condP: {}, typed: {}, fell: {}, target: E.model.target, floor: E.model.floor };
  const lab = mode === 'focus' ? { weakest: 'rooms' } : null, targetEx = E.controller.hasTarget(lab) ? E.controller.PROBE_MAP[lab.weakest].ex : null;
  const ctrlNext = E.controller.next;
  E.controller.next = function (ex, ctx) { const t = performance.now(); const r = ctrlNext(ex, ctx); out.times.push(performance.now() - t); return r; };
  for (let li = 0; li < NL; li++) {
    const r = ES.core.rng(SALT + 'sim:' + mode + ':' + li), S = makeLearner(ES, li, r.fork('who'), null, assume);
    let now = DAY0;
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'sim' + li;
    const log = { sessions: [] }, L = { type: S.type, trials: 0, days: [], acc7: [], edge7: [], anch: 0, warm: 0, floorPlanned: 0, predEdge: [], obsEdge: [], series: {}, sessionsWith: {},
      learn: {} };
    const ck0 = (ex) => lr.ctxKey(ex, S.headphones);
    for (const ex of E.exercises) L.learn[ex] = { i0: trueIdx(ES, S, ex, ck0(ex)), t1: null, trained: 0 };
    let sid = 0, prevVoice = null, prevFam = null;
    const synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % 25 === 7) ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i));
    for (let day = 0; day < DAYS; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      for (const ex of E.exercises) { const lx = L.learn[ex]; if (lx.t1 === null && trueIdx(ES, S, ex, ck0(ex)) >= lx.i0 + 1) lx.t1 = day; }
      if (r.next() > S.adherence) continue;
      const nSess = r.next() < 0.1 ? (r.next() < 0.3 ? 3 : 2) : 1;
      for (let k = 0; k < nSess; k++) {
        now = DAY0 + day * DAY + k * 3 * 3600000;
        const dayOff = 0.12 * gauss(r), plan = E.planner.session({ learner: lr, log, now, mode, lab, rng: r.fork('plan' + day + ':' + k) });
        // first weeks (FRESH-B C1): exercises met by the third session, new ones per session
        if (log.sessions.length < 3) {
          const metBefore = new Set(log.sessions.flatMap((x) => x.sets.map((t) => t.ex)));
          const nNew = new Set(plan.sets.map((x) => x.exId).filter((ex) => !metBefore.has(ex))).size;
          out.first.maxNew = Math.max(out.first.maxNew, nNew);
          if (log.sessions.length === 2) { const met = new Set([...metBefore, ...plan.sets.map((x) => x.exId)]); out.first.n++; if (E.exercises.filter((ex) => !E.items[ex].ready || E.items[ex].ready()).every((ex) => met.has(ex))) out.first.all++; }
        }
        const sess = { id: 's' + sid++, start: now, end: now, activeMs: 0, mode, sets: [] };
        out.runs.exPerSession.push(new Set(plan.sets.filter((x) => !x.check).map((x) => x.exId)).size);
        for (const st of plan.sets) {
          out.focus.sets++; if (st.exId === 'far') out.focus.farSets++;
          const sc = E.flow.start(st.exId, { mode, learner: lr, seed: SALT + 'sim:' + li + ':' + sid + ':' + st.exId + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
            avoidVoices: st.avoidVoices, lab, synth, daysAway: st.daysAway, trials: st.trials, role: st.role, scene: SCENE ? undefined : false });
          let spec, runLen = 0, prevC = null, prevKind = null, prevStage = null;
          while ((spec = E.flow.next(sc))) {
            const pre = CALIB_DETAIL && day >= 7 ? plugIn(E, lr, spec) : null;      // before the answer updates the posterior
            const { response, typed } = respond(S, spec, dayOff);
            now += 7000;
            const ans = E.flow.answer(sc, spec, response), res = ans.result, setg = spec.setting;
            // typed answers (RV11-science M5): the planned share (sets in the typed format) and accuracy, planned vs observed
            if (!setg.warmup && !setg.anchor && !spec.meta.catch && !res.aside) {
              const ty = (out.typed[st.exId] = out.typed[st.exId] || { n: 0, planned: 0, typed: 0, p: 0, o: 0, below: 0, six: 0, sixBelow: 0, sixP: 0, tap: 0, tapBelow: 0 });
              const pl = spec.meta.planned !== undefined ? spec.meta.planned : spec.meta.decision.p, low = pl < E.model.floor - 1e-9;
              ty.n++; if (sc.answer && sc.answer.mode === 'type') ty.planned++;
              // RV11b-science H2: planned accuracy of typed trials against the target, and trials planned below the floor
              if (typed) {
                ty.typed++; ty.p += pl; ty.o += res.prop;
                // why: the switch cost took a plan at or above the floor below it, the easiest levels were not enough, other
                if (low) { ty.below++; const dp = spec.meta.decision; ty.why = ty.why || { sw: 0, easiest: 0, other: 0 }; ty.why[dp.p >= E.model.floor - 1e-9 ? 'sw' : dp.floor ? 'easiest' : 'other']++; }
              }
              else if (setg.answer && setg.answer.n === 6) { ty.six++; ty.sixP += pl; if (low) ty.sixBelow++; }
              else { ty.tap++; if (low) { ty.tapBelow++; ty.tapBy = ty.tapBy || {}; ty.tapBy[li] = (ty.tapBy[li] || 0) + 1; } }
            }
            if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
            // runs of one condition (B2): lengths of maximal runs of confusable conditions, warm-ups left out
            const cid = setg.cond ? setg.cond.id : null;
            if (setg.cond && setg.cond.label) out.runs.labelled++;
            out.runs.trials++;
            // a finished run of a confusable condition under the runs stage (the set's last run is cut by its end)
            if (!setg.warmup) {
              if (cid === prevC) runLen++;
              else { if (prevC && prevStage === 'runs' && prevKind === 'confusable') { out.runs.n++; if (runLen < 5) out.runs.short++; } runLen = 1; prevC = cid; }
              prevKind = setg.cond ? setg.cond.kind : null; prevStage = setg.stage; if (setg.review) prevKind = 'review';
            }
            L.trials++;
            if (setg.anchor) L.anch++;
            if (setg.warmup) L.warm++;
            if (!setg.warmup && spec.meta.decision.p < E.model.floor - 1e-9 && mode !== 'path') L.floorPlanned++;
            // planned vs observed accuracy per exercise on edge trials (B9 check), planned p per mixed condition (R7 §13.5)
            if (day >= 7 && !setg.anchor && !setg.warmup && !spec.meta.decision.overnight) {
              const c = (out.calib[st.exId] = out.calib[st.exId] || { n: 0, p: 0, o: 0 }); c.n++; c.p += spec.meta.planned !== undefined ? spec.meta.planned : spec.meta.decision.p; c.o += res.prop;
              // --calib-why (B-07, fix round M7): the same trials by what set their plan (first that applies): a review of a
              // mastered level, a capped set, a saturated or floored plan, a held step carried by the primary dial, another
              // trial of a run, an unscheduled edge trial
              if (CALIB_WHY) {
                const dq = spec.meta.decision, cat = setg.review ? 'review' : dq.capped ? 'capped' : dq.saturated ? 'saturated' : dq.floor ? 'floor' : dq.run && dq.primary ? 'held' : dq.run ? 'run' : 'plain';
                const w = (out.calibW[st.exId + '|' + cat] = out.calibW[st.exId + '|' + cat] || { n: 0, p: 0, o: 0 }); w.n++; w.p += spec.meta.planned !== undefined ? spec.meta.planned : dq.p; w.o += res.prop;
              }
              // --calib-detail (RV11b-science M1): the same trials planned without the switch cost, and at the posterior
              // means (no uncertainty in the components), by learner type
              if (CALIB_DETAIL && pre) {
                const k = st.exId + '|' + S.type, cd = (out.calibD[k] = out.calibD[k] || { n: 0, planned: 0, p: 0, plug: 0, o: 0, sw: 0 });
                cd.n++; cd.planned += spec.meta.planned !== undefined ? spec.meta.planned : spec.meta.decision.p; cd.p += spec.meta.decision.p; cd.plug += pre; cd.o += res.prop; cd.sw += spec.meta.decision.sw || 0;
              }
              // reviews of mastered levels (B3) and capped sets (difficulty or variety) are easier by design
              if (setg.stage && setg.stage !== 'blocked' && setg.cond && !spec.meta.decision.floor && !spec.meta.decision.saturated && !setg.review && !spec.meta.decision.capped) {
                const k = st.exId + '|' + setg.cond.id, q = (out.condP[k] = out.condP[k] || { n: 0, p: 0 }); q.n++; q.p += spec.meta.planned !== undefined ? spec.meta.planned : spec.meta.decision.p;
              }
            }
            if (day >= 7) {
              L.acc7.push(res.prop);
              if (!setg.anchor && !setg.warmup && !spec.meta.decision.overnight) { L.edge7.push(res.prop); L.predEdge.push(spec.meta.decision.p); }
            }
            if (mode === 'focus' && st.exId === 'far' && !setg.anchor && !setg.warmup) { out.focus.farEdge++; if (setg.focus === 'dist') out.focus.dist++; }
            if (mode === 'variety' && spec.id !== 'syn') {
              const v = spec.meta.voices[0]; if (prevVoice) { out.variety.n++; if (v !== prevVoice) out.variety.diffVoice++; } prevVoice = v;
            }
            if (mode === 'variety' && spec.meta.family && !setg.warmup) {
              if (prevFam) { out.variety.nFam++; if (spec.meta.family !== prevFam) out.variety.diffFam++; } prevFam = spec.meta.family;
            }
          }
          // H2: sets that left their format at the start (answers.setFormat) or during the set (flow's guard)
          if (sc.answer && sc.answer.fell) { const fx = (out.fell[st.exId] = out.fell[st.exId] || { start: 0, mid: 0 }); fx[sc.answer.mid ? 'mid' : 'start']++; }
          const rec = E.flow.end(sc);
          sess.sets.push(rec);
          prevVoice = null; prevFam = null;
        }
        sess.end = now; sess.answered = sess.sets.reduce((a, x) => a + (x.n || 0), 0);
        log.sessions.push(sess);
        endSession(S);
        const exs = [...new Set(sess.sets.map((s) => s.ex))];
        for (const ex of exs) {
          const ck = lr.ctxKey(ex, S.headphones);
          L.sessionsWith[ex] = (L.sessionsWith[ex] || 0) + 1;
          (L.series[ex] = L.series[ex] || []).push({ n: L.sessionsWith[ex], est: sess.sets.filter((s) => s.ex === ex).pop().idx, tru: trueIdx(ES, S, ex, ck), practice: S.practice[ex] || 0 });
          const pr = flag('no-breakers') ? null : E.plateau.check(ex, { learner: lr, log, now, headphones: S.headphones, mode, lab });
          if (pr) {
            E.plateau.apply(ex, pr, { learner: lr, log });
            const ser = L.series[ex], w = ser.slice(-6), trueSlope = w.length >= 2 ? (w[w.length - 1].tru - w[0].tru) / (w.length - 1) : 0;
            out.plateau.push({ li, type: S.type, ex, at: L.sessionsWith[ex], kind: pr.breaker.kind, trueSlope, estSlope: pr.trend.slope, target: ex === targetEx });
          }
        }
      }
    }
    newDay(S, 'end', DAY0 + DAYS * DAY);
    // learning: time to +1 dB-eq (days), gain at the end, retention 30 days after the last day (no practice)
    for (const ex of E.exercises) {
      const lx = L.learn[ex], ck = ck0(ex);
      // every exercise the learner played counts, whether or not its practice was ever kept (a day below the dose)
      lx.gain = trueIdx(ES, S, ex, ck) - lx.i0; lx.ret = trueIdx(ES, S, ex, ck, DAY0 + (DAYS + 30) * DAY) - lx.i0; lx.trained = (lr.state.recent[ex] || []).length;
    }
    // dose days: days an exercise was trained, and how many reached today's amount (B1)
    for (const ex of E.exercises) ((lr.state.days || {})[ex] || []).forEach((row) => {
      if (!(row[1] > 0) || !E.dose) return;
      const a = E.dose.amountOf(ex, row[3], lr); out.runs.dose.days++;
      if (row[1] >= a.scored && row[1] + Math.min(row[2], a.total - a.scored) >= a.total) out.runs.dose.reached++;
    });
    // end-of-run calibration: posterior mean vs true threshold, in logits
    const errs = [];
    for (const ex of E.exercises) {
      const ck = lr.ctxKey(ex, S.headphones);
      E.learner.active(ex, { ctxKey: ck, allFamilies: true }).forEach((d) => {
        const p = lr.post(ex, d, ck);
        if (p.n >= 20) errs.push(d.slope * Math.abs(p.m - trueTheta(S, ex, ck, d)));
      });
    }
    if (mode === 'path') for (const ex of E.exercises) { const ps = lr.state.path[ex]; if (ps) out.path.push({ li, ex, i: ps.i, best: ps.best, of: E.path.steps(ex).length }); }
    if (flag('dump')) (out.dump = out.dump || []).push({ li, type: S.type, headphones: S.headphones, log, series: L.series });
    out.learners.push({ type: L.type, trials: L.trials, acc7: mean(L.acc7), edge7: mean(L.edge7), pred7: mean(L.predEdge), anchors: L.anch / Math.max(1, L.trials),
      warm: L.warm / Math.max(1, L.trials), floorPlanned: L.floorPlanned, calibErr: errs, series: L.series, breadth: { ...lr.state.breadth }, learn: L.learn,
      stages: Object.fromEntries(Object.entries(lr.state.stage || {}).map(([k, v]) => [k, v.s])) });
    if ((li + 1) % 50 === 0) console.log(`  ${mode}: ${li + 1}/${N} learners`);
  }
  return out;
}

function summarise(o) {
  const Ls = o.learners, acc = Ls.map((l) => l.acc7).filter((x) => x !== null), edge = Ls.map((l) => l.edge7).filter((x) => x !== null);
  const calib = Ls.flatMap((l) => l.calibErr), times = o.times;
  const s = { mode: o.mode, learners: Ls.length, trialsPerLearner: r3(mean(Ls.map((l) => l.trials))),
    accAll: { mean: r3(mean(acc)), p5: r3(q(acc, 0.05)), p50: r3(q(acc, 0.5)), p95: r3(q(acc, 0.95)) },
    accEdge: { mean: r3(mean(edge)), p5: r3(q(edge, 0.05)), p95: r3(q(edge, 0.95)), predicted: r3(mean(Ls.map((l) => l.pred7).filter((x) => x !== null))) },
    anchors: r3(mean(Ls.map((l) => l.anchors))), warmups: r3(mean(Ls.map((l) => l.warm))), floorPlannedTrials: Ls.reduce((a, l) => a + l.floorPlanned, 0),
    calibration: { dials: calib.length, medianLogitErr: r3(q(calib, 0.5)), p95LogitErr: r3(q(calib, 0.95)), over1_5: calib.filter((e) => e > 1.5).length },
    controllerMs: { median: r3(q(times, 0.5)), p99: r3(q(times, 0.99)), p999: r3(q(times, 0.999)), max: r3(times.reduce((a, b) => (b > a ? b : a), 0)), calls: times.length } };
  // plateau: stalled = true trailing-6 slope < 0.05 dB-eq/session; improving = ≥ 0.15
  const pairs = [];
  Ls.forEach((l, li) => Object.entries(l.series).forEach(([ex, ser]) => { if (ser.length >= 6) pairs.push({ li, ex, ser, type: l.type }); }));
  const fired = {}; o.plateau.forEach((p) => { (fired[p.li + ':' + p.ex] = fired[p.li + ':' + p.ex] || []).push(p); });
  const slopeAt = (ser, k) => { const w = ser.slice(Math.max(0, k - 6), k); return w.length >= 2 ? (w[w.length - 1].tru - w[0].tru) / (w.length - 1) : null; };
  let stalledPairs = 0, stalledDetected = 0, latencies = [], improvPairs = 0, improvFalse = 0, firings = o.plateau.length, falseFirings = 0;
  pairs.forEach((p) => {
    const f = fired[p.li + ':' + p.ex] || [];
    f.forEach((x) => { const sl = slopeAt(p.ser, x.at); if (sl !== null && sl >= 0.15) falseFirings++; });
    // first session index from which the true trend stays flat to the end
    let flatFrom = null;
    for (let k = 6; k <= p.ser.length; k++) { const sl = slopeAt(p.ser, k); if (sl !== null && sl < 0.05) { if (flatFrom === null) flatFrom = k; } else flatFrom = null; }
    if (flatFrom !== null && p.ser.length - flatFrom >= 4) {
      stalledPairs++;
      const hit = f.find((x) => x.at >= flatFrom);
      if (hit) { stalledDetected++; latencies.push(hit.at - flatFrom); }
    }
    const improving = p.ser.some((_, k) => k >= 6 && slopeAt(p.ser, k) >= 0.15);
    if (improving) { improvPairs++; if (f.some((x) => { const sl = slopeAt(p.ser, x.at); return sl !== null && sl >= 0.15; })) improvFalse++; }
  });
  s.plateau = { firings, falseFirings, stalledPairs, stalledDetected, detectRate: r3(stalledDetected / Math.max(1, stalledPairs)),
    latencyMedian: q(latencies, 0.5), latencyP90: q(latencies, 0.9), improvingPairs: improvPairs, improvingWithFalseAlarm: improvFalse,
    falseAlarmRate: r3(improvFalse / Math.max(1, improvPairs)), byKind: o.plateau.reduce((a, p) => { a[p.kind] = (a[p.kind] || 0) + 1; return a; }, {}),
    // FC-01: the current Focus target is never rested
    restsOnFocusTarget: o.plateau.filter((p) => p.kind === 'switch' && p.target).length };
  s.firstWeeks = { learners: o.first.n, metAllBySession3: r3(o.first.all / Math.max(1, o.first.n)), maxNewPerSession: o.first.maxNew };
  if (o.mode === 'path') {
    const byEx = {};
    o.path.forEach((p) => { (byEx[p.ex] = byEx[p.ex] || []).push(p); });
    s.path = Object.fromEntries(Object.entries(byEx).map(([ex, a]) => [ex, { learners: a.length, meanStep: r3(mean(a.map((p) => p.i))), of: a[0].of,
      advanced3plus: r3(a.filter((p) => p.best >= 3).length / a.length), stuckAt0: a.filter((p) => p.best === 0).length }]));
  }
  if (o.mode === 'variety') s.variety = { newVoiceShare: r3(o.variety.diffVoice / Math.max(1, o.variety.n)), newFamilyShare: r3(o.variety.diffFam / Math.max(1, o.variety.nFam)),
    breadthMean: r3(mean(Ls.flatMap((l) => Object.values(l.breadth)))) };
  else s.breadthMean = r3(mean(Ls.flatMap((l) => Object.values(l.breadth))));
  if (o.mode === 'focus') s.focus = { farShareOfSets: r3(o.focus.farSets / Math.max(1, o.focus.sets)), distShareOfFarEdge: r3(o.focus.dist / Math.max(1, o.focus.farEdge)) };
  s.schedule = o.schedule;
  s.calibByEx = Object.fromEntries(Object.entries(o.calib).map(([ex, c]) => [ex, { n: c.n, planned: r3(c.p / c.n), observed: r3(c.o / c.n), gap: r3((c.o - c.p) / c.n) }]));
  if (Object.keys(o.calibW).length) {
    s.calibWhy = Object.fromEntries(Object.entries(o.calibW).sort().map(([k, c]) => [k, { n: c.n, share: r3(c.n / o.calib[k.split('|')[0]].n), planned: r3(c.p / c.n), observed: r3(c.o / c.n) }]));
    // trials planned at the edge target (held steps, other run trials, unscheduled edge trials): B-07's target is their
    // observed accuracy within ±0.02 of the target per exercise; reviews, capped sets, saturated and floored plans are
    // easier (or harder) by design or by the dials' limits and stay in calibByEx
    const eg = {};
    Object.entries(o.calibW).forEach(([k, c]) => { const [ex, cat] = k.split('|'); if (!['held', 'run', 'plain'].includes(cat)) return; const e = (eg[ex] = eg[ex] || { n: 0, p: 0, o: 0 }); e.n += c.n; e.p += c.p; e.o += c.o; });
    s.calibEdge = Object.fromEntries(Object.entries(eg).map(([ex, c]) => [ex, { n: c.n, planned: r3(c.p / c.n), observed: r3(c.o / c.n), offTarget: r3(c.o / c.n - o.target) }]));
  }
  if (Object.keys(o.calibD).length) s.calibDetail = Object.fromEntries(Object.entries(o.calibD).map(([k, c]) => [k, { n: c.n, planned: r3(c.planned / c.n), p: r3(c.p / c.n),
    plugIn: r3(c.plug / c.n), observed: r3(c.o / c.n), sw: r3(c.sw / c.n), gap: r3((c.o - c.planned) / c.n), gapPlugIn: r3((c.o - c.plug) / c.n) }]));
  s.typedByEx = Object.fromEntries(Object.entries(o.typed).map(([ex, c]) => [ex, { trials: c.n, plannedShare: r3(c.planned / Math.max(1, c.n)), typedShare: r3(c.typed / Math.max(1, c.n)),
    plannedAcc: c.typed ? r3(c.p / c.typed) : null, observedAcc: c.typed ? r3(c.o / c.typed) : null,
    belowFloor: c.typed ? r3(c.below / c.typed) : null, belowWhy: c.why || null, sixPlanned: c.six ? r3(c.sixP / c.six) : null, sixBelow: c.six ? r3(c.sixBelow / c.six) : null,
    tapBelow: c.tap ? r3(c.tapBelow / c.tap) : null, tapBelowByLearner: c.tapBy || null }]));
  // RV11b-science H2 check: typed trials planned within 0.05 of the target in every exercise; < 2 % of them below the floor
  const tyAll = Object.values(o.typed).reduce((a, c) => ({ typed: a.typed + c.typed, below: a.below + c.below }), { typed: 0, below: 0 }), tgt = o.target;
  s.typedCheck = { target: tgt, worstGap: r3(Math.max(0, ...Object.values(s.typedByEx).filter((x) => x.plannedAcc !== null).map((x) => Math.abs(x.plannedAcc - tgt)))),
    belowFloor: r3(tyAll.below / Math.max(1, tyAll.typed)), typedTrials: tyAll.typed };
  s.typedCheck.pass = s.typedCheck.worstGap <= 0.05 && s.typedCheck.belowFloor < 0.02;
  s.typedCheck.setsFell = o.fell;
  const cp = {}; Object.entries(o.condP).forEach(([k, q]) => { if (q.n < 50) return; const ex = k.split('|')[0]; (cp[ex] = cp[ex] || []).push(q.p / q.n); });
  s.plannedSpread = Object.fromEntries(Object.entries(cp).map(([ex, a]) => [ex, { conds: a.length, spread: r3(Math.max(...a) - Math.min(...a)), min: r3(Math.min(...a)), max: r3(Math.max(...a)) }]));
  s.learning = learning(Ls);
  s.schedule11 = { runsUnder5: r3(o.runs.short / Math.max(1, o.runs.n)), runs: o.runs.n, labelled: r3(o.runs.labelled / Math.max(1, o.runs.trials)),
    exPerSessionMax: Math.max(0, ...o.runs.exPerSession), exPerSessionMean: r3(mean(o.runs.exPerSession)), doseDays: o.runs.dose.days, doseReached: r3(o.runs.dose.reached / Math.max(1, o.runs.dose.days)),
    stages: Ls.reduce((a, l) => { Object.values(l.stages || {}).forEach((x) => { a[x] = (a[x] || 0) + 1; }); return a; }, {}) };
  return s;
}
// Learning per (learner, exercise) for learners who were trained in it: improvers and early learners (stalled
// learners cannot gain) — median days to +1 dB-eq (null when not reached: counted as not reached), mean gain at the
// end, mean retention 30 days later.
function learning(Ls) {
  const rows = [];
  Ls.forEach((l) => { if (l.type === 'stalled') return; Object.entries(l.learn || {}).forEach(([ex, x]) => { if (x.trained > 0) rows.push({ ex, type: l.type, ...x }); }); });
  const by = (f) => rows.filter(f), t1 = (a) => { const v = a.map((x) => (x.t1 === null ? Infinity : x.t1)).sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const sum = (a) => ({ pairs: a.length, reached: r3(a.filter((x) => x.t1 !== null).length / Math.max(1, a.length)), medianDaysTo1dB: t1(a), gain: r3(mean(a.map((x) => x.gain))), retained: r3(mean(a.map((x) => x.ret))) });
  const out = { all: sum(rows) };
  ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices'].forEach((ex) => { out[ex] = sum(by((x) => x.ex === ex)); });
  return out;
}

if (flag('compare')) {
  // 1.0 vs 1.1 schedules (Edge), the same simulated learners under each set of assumptions (R7 §13.2–13.3)
  const sets = [['1.0 sim (no dose, no roving cost)', ASSUME_10], ['dose T=20', { ...ASSUME, T: 20 }], ['dose T=40 (default)', ASSUME],
    ['T=40, no roving or switch cost', { ...ASSUME, rove: 0, sc: 0 }], ['T=80', { ...ASSUME, T: 80 }]];
  report.compare = [];
  const nl = +opt('learners', 100), pickSets = opt('sets', null);
  for (const [name, as] of pickSets ? pickSets.split(',').map((i) => sets[+i]) : sets) for (const sch of ['1.0', '1.1']) {
    const t0 = Date.now(), o = simMode('edge', { schedule: sch, assume: as, learners: nl }), sm = summarise(o);
    const row = { assumption: name, schedule: sch, learning: sm.learning.all, perEx: Object.fromEntries(['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices'].map((ex) => [ex, sm.learning[ex]])),
      accEdge: sm.accEdge, calibration: sm.calibration.medianLogitErr, plateau: { fa: sm.plateau.falseAlarmRate, detect: sm.plateau.detectRate }, s11: sm.schedule11, secs: (Date.now() - t0) / 1000 };
    report.compare.push(row);
    console.log(JSON.stringify({ assumption: name, schedule: sch, ...row.learning, accEdge: sm.accEdge.mean, pred: sm.accEdge.predicted, calib: row.calibration, s11: row.s11, secs: row.secs }));
  }
}

if (!flag('skip-sim') && !flag('compare')) {
  report.sim = {};
  for (const m of MODES) {
    const t0 = Date.now(), o = simMode(m), s = summarise(o);
    s.secs = (Date.now() - t0) / 1000;
    report.sim[m] = s;
    if (o.dump) fs.writeFileSync(opt('dump-file', '/tmp/earshot-dump.json'), JSON.stringify(o.dump));
    console.log(JSON.stringify(s));
  }
}
const jf = opt('json', null);
if (jf) fs.writeFileSync(jf, JSON.stringify(report, null, 1));
