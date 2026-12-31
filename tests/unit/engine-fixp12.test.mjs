// Earshot 1.2 M7 fix round, planning (fixP12; DECISIONS 2026-12-17 17:37 and 17:48 UTC): Wild Night planned with its
// surprise and change costs and logged with them (RV12-science M4); Storm sets, Wild Night sets and event trials out of
// the plateau windows, and no breaker from a Storm session (RV12-code M4); the plan's per-exercise calibration (B-07,
// RV12-science M7). Run: node tests/unit/run.mjs engine-fixp12
import { loadEngine } from '../sim/load.mjs';

export function setup() { return loadEngine({ realData: true }); }
const DAY = 86400000, T0 = Date.UTC(2026, 10, 2, 17);
const right = (spec) => ({ picks: spec.question.slots.map((sl) => sl.answer) });
const r3 = (x) => Math.round(x * 1000) / 1000;

// A player with history in the night's exercises (more able than the priors, so plans are not at the easiest levels),
// surprise kinds and change kinds met, surprises on (Full).
function nightPlayer(E, clock, seed) {
  const lr = E.learner.create(null, () => clock.t); lr.state.seed = seed;
  const scn = () => ({ at: 1, k: { swell: 'x', retro: 'x' }, d: '', sw: { l: 1, d: '', kn: 0, ks: 0, wn: 0, ws: 0 }, lg: { g: 1.5, sxx: 0, sxy: 0 }, cc: { s: 0, n: 0, b: 0, m: 0 }, rz: { z: 0.4, n: 0 } });
  lr.state.scn = { crowd: scn(), far: scn() };
  lr.state.ev = {}; ['crowd', 'far'].forEach((ex) => { lr.state.ev[ex] = { r: 3, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: { horn: 2, siren: 1 } }; });
  ['crowd', 'far', 'conversation', 'echo'].forEach((ex) => {
    lr.state.cond[ex + ':base'] = { n: 60, acc: 0.75, at: 1 };
    E.dials[ex].forEach((d) => { if (!d.family && !d.live) lr.state.dials[ex + '.' + d.id] = { m: d.prior.m + d.dir * 1.2 * d.prior.s, s: d.prior.s * 0.5, n: 100, at: clock.t, h: [], f: 0, u: 0 }; });
  });
  return lr;
}

// A log of `k` sessions of one exercise whose index moves by `slope` dB-eq per session (as engine-core-plan's).
function log(ex, k, slope, extra = {}, start = T0) {
  const sessions = [];
  for (let i = 0; i < k; i++) sessions.push(Object.assign({ id: 's' + i, start: start + i * DAY, end: start + i * DAY + 900000, mode: 'edge',
    sets: [{ ex, n: 40, warmups: 2, idx: i * slope, end: { tmr: -2 - i * slope }, foci: { tmr: 36 }, pb: false, focus: 'tmr', mode: 'edge' }] }, extra));
  return { sessions };
}

export const tests = [
  { name: 'RV12-science M4: Wild Night plans surprise and change trials with their costs, logs them (planned = p − sw − ev − scn; ev = the event\'s cost), about 0.8 on every trial kind', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, sur = { mode: 'full', unlocked: { crowd: 'x', far: 'x' } }, rows = { ev: [], scn: [], plain: [] };
    let evTrials = 0;
    for (let w = 40; w < 50; w++) {
      const A = nightPlayer(E, clock, 'pa'), plan = E.wild.plan('2026-W' + w, A, { surprise: sur }), before = JSON.stringify(A.state.dials);
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, Object.assign({ learner: A, surprise: sur }, st.flow));
        let spec;
        while ((spec = E.flow.next(sc))) {
          const m = spec.meta, d = m.decision, s = spec.setting;
          assert.equal(m.planned, r3(Math.max(0, d.p - (d.sw || 0) - (d.ev || 0) - (d.scn || 0))), 'planned without the costs: ' + JSON.stringify(d));
          if (m.ev) {
            evTrials++;
            assert.ok(typeof d.ev === 'number' && d.ev >= 0, 'a surprise trial of the night carries its cost in the plan: ' + JSON.stringify(d));
            assert.equal(m.ev.cost, d.ev, 'the event column carries the cost the plan paid');
            // (a sound placed in the tail, after every key word, costs nothing: events.plan, M7 fix round C12-09; a player
            // whose own event trials beat their plans can learn a cost of 0 at a rung, but these players have no event
            // history, so every other event carries its rung's prior cost)
            if (m.ev.list.some((e) => e.how !== 'tail')) assert.ok(d.ev > 0, 'a surprise over or near the words is planned with its cost: ' + JSON.stringify(d));
          }
          if (!s.warmup && !s.anchor && !d.floor && !d.saturated) (m.ev ? rows.ev : d.scn ? rows.scn : rows.plain).push(m.planned);
          E.flow.answer(sc, spec, right(spec)); clock.t += 7000;
        }
        assert.equal(E.flow.end(sc).learn, false);
      }
      assert.equal(JSON.stringify(A.state.dials), before, 'the night moves no dial');
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(evTrials >= 10 && rows.ev.length >= 8 && rows.plain.length >= 8, 'surprise trials played: ' + evTrials);
    const me = mean(rows.ev), mp = mean(rows.plain), ms = rows.scn.length ? mean(rows.scn) : mp;
    assert.ok(Math.abs(me - 0.8) <= 0.04 && Math.abs(mp - 0.8) <= 0.04 && Math.abs(ms - 0.8) <= 0.04, 'planned (costs left out) surprise ' + me.toFixed(3) + ', change ' + ms.toFixed(3) + ', plain ' + mp.toFixed(3));
  } },
  { name: 'RV12-code M4: Storm sets and Wild Night sets are no plateau evidence (set mode, a compacted session\'s mode, flags); event trials leave the windows\' trial counts', fn(ES, assert) {
    const E = ES.engine, P = E.plateau, need = P.config().window + P.config().persist - 1, mk = () => E.learner.create(null, () => T0);
    assert.ok(P.check('crowd', { learner: mk(), log: log('crowd', need, 0) }), 'control: a flat Edge log gets a card');
    const st = log('crowd', need, 0); st.sessions.forEach((s) => { s.mode = 'storm'; s.sets[0].mode = 'storm'; });
    assert.equal(P.sessionsWith(st, 'crowd').length, 0, 'Storm sets left out');
    assert.equal(P.check('crowd', { learner: mk(), log: st }), null, 'a flat run of Storm sessions is no plateau');
    const cp = log('crowd', need, 0); cp.sessions.forEach((s) => { s.mode = 'storm'; delete s.sets[0].mode; s.c = 1; });
    assert.equal(P.sessionsWith(cp, 'crowd').length, 0, 'a compacted Storm session (sets without their mode) is left out by the session\'s mode');
    const fl = log('crowd', need, 0); fl.sessions.forEach((s) => { s.sets[0].storm = true; });
    assert.equal(P.sessionsWith(fl, 'crowd').length, 0, 'the storm flag counts');
    const wd = log('crowd', need, 0); wd.sessions.forEach((s) => { s.sets[0].mode = 'wild'; });
    assert.equal(P.sessionsWith(wd, 'crowd').length, 0, 'Wild Night sets left out (even without learn:false)');
    // a pressure run carried mode 'edge' in a Storm-mode session: its own mode wins over the session's
    const pr = log('crowd', need, 0); pr.sessions.forEach((s) => { s.mode = 'storm'; });
    assert.equal(P.sessionsWith(pr, 'crowd').length, need, 'a set\'s own mode wins over its session\'s');
    // event trials (set record ev.n) are out of the trial count: a window of event trials only is too thin to judge
    const ev = log('crowd', need, 0); ev.sessions.forEach((s) => { s.sets[0].ev = { n: 38, rung: 3 }; });
    assert.ok(P.sessionsWith(ev, 'crowd').every((x) => x.trials === 0), 'event trials do not count');
    assert.equal(P.check('crowd', { learner: mk(), log: ev }), null, 'no card from event trials');
  } },
  { name: 'RV12-code M4: a Storm session fires no breaker (the card waits for a session in the player\'s own mode); the review\'s case: Edge sessions, then Storm sessions with a frozen index', fn(ES, assert) {
    const E = ES.engine, P = E.plateau, need = P.config().window + P.config().persist - 1;
    // a flat Edge history, then a Storm session: no card in it; the next Edge session gets it
    const L = mk(E), g = log('crowd', need, 0);
    g.sessions.push({ id: 'storm', start: T0 + need * DAY, end: T0 + need * DAY + 900000, mode: 'storm', sets: [{ ex: 'crowd', n: 40, idx: 0, end: { tmr: -2 }, foci: { tmr: 36 }, focus: 'tmr', mode: 'storm' }] });
    assert.equal(P.check('crowd', { learner: L, log: g, now: T0 + need * DAY + 900000 }), null, 'no card in a Storm session');
    assert.equal(P.check('crowd', { learner: L, log: g, mode: 'storm' }), null);
    g.sessions.push({ id: 'edge', start: T0 + (need + 1) * DAY, end: T0 + (need + 1) * DAY + 900000, mode: 'edge', sets: [{ ex: 'crowd', n: 40, warmups: 2, idx: 0, end: { tmr: -2 }, foci: { tmr: 36 }, focus: 'tmr', mode: 'edge' }] });
    assert.ok(P.check('crowd', { learner: L, log: g, now: T0 + (need + 1) * DAY + 900000 }), 'the next Edge session gets the card');
    // RV12-code M4's probe: an improving player, 10 Edge sessions of Crowd, then 12 Storm sessions whose index never moves
    const imp = { sessions: [] }, Lr = mk(E);
    for (let i = 0; i < 22; i++) {
      const storm = i >= 10, idx = storm ? 5.98 : 0.6 * i;
      imp.sessions.push({ id: 'i' + i, start: T0 + i * DAY, end: T0 + i * DAY + 900000, mode: storm ? 'storm' : 'edge',
        sets: [{ ex: 'crowd', n: 40, warmups: 2, idx, end: { tmr: -2 - idx }, foci: { tmr: 36 }, focus: 'tmr', pb: !storm && i % 3 === 0, mode: storm ? 'storm' : 'edge' }] });
      const r = P.check('crowd', { learner: Lr, log: { sessions: imp.sessions.slice() }, now: T0 + i * DAY + 900000 });
      assert.equal(r, null, 'no card at session ' + (i + 1) + (r ? ': ' + r.breaker.kind : ''));
    }
    assert.ok(!Lr.state.plat.crowd, 'the default record is untouched');
  } },
  { name: 'RV12-play M3: Storm opens per exercise once that exercise\'s measuring week is over (and past its first variety stage); before, a Storm set plays as Edge', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, lr = E.learner.create(null, () => clock.t); lr.state.seed = 'm3';
    const play = (ex, day, mode) => {
      clock.t = T0 + day * DAY + 3600000;
      const sc = E.flow.start(ex, { learner: lr, seed: 'm3:' + ex + ':' + day + ':' + (mode || 'edge'), trials: 12, mode: mode || 'edge' });
      const specs = []; let spec;
      while ((spec = E.flow.next(sc))) { specs.push(spec); E.flow.answer(sc, spec, right(spec)); clock.t += 7000; }
      E.flow.end(sc);
      return { sc, specs };
    };
    const open = (ex) => E.wild.stormy(lr, ex, lr.ctxKey(ex, false));
    const days = { crowd: [], far: [] };
    for (let d = 0; d <= 12; d++) {
      play('crowd', d);
      if (d >= 3) play('far', d);
      clock.t = T0 + d * DAY + 3600000 + 600000;           // ten minutes after the day's sets (the same local day)
      days.crowd.push(open('crowd')); days.far.push(open('far'));
    }
    assert.ok(lr.state.stage['crowd|focus'] && lr.state.stage['crowd|focus'].s !== 'blocked', 'Crowd left its first variety stage early: ' + JSON.stringify(lr.state.stage['crowd|focus']));
    assert.deepEqual(days.crowd.map(Number), [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1], 'Crowd opens on its eighth day (one week after its first)');
    assert.deepEqual(days.far.map(Number), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1], 'Far, started three days later, opens three days later');
    // a Storm set in the measuring week plays as Edge (its trials move the record); after it, Storm
    const lr2 = E.learner.create(null, () => clock.t); lr2.state.seed = 'm3b';
    clock.t = T0; const early = (() => { const s = E.flow.start('crowd', { learner: lr2, seed: 'm3b0', trials: 6 }); let x; while ((x = E.flow.next(s))) { E.flow.answer(s, x, right(x)); } E.flow.end(s); })();
    void early;
    clock.t = T0 + 2 * DAY;
    lr2.state.stage['crowd|focus'] = Object.assign({}, lr2.state.stage['crowd|focus'] || {}, { s: 'runs' });
    const sEarly = E.flow.start('crowd', { learner: lr2, seed: 'm3b2', trials: 6, mode: 'storm' });
    assert.ok(!(sEarly.set.scn && sEarly.set.scn.storm), 'a Storm set on day 3 plays as Edge');
    clock.t = T0 + 8 * DAY;
    const sLate = E.flow.start('crowd', { learner: lr2, seed: 'm3b8', trials: 6, mode: 'storm' });
    assert.ok(sLate.set.scn && sLate.set.scn.storm, 'a Storm set after the week is Storm');
    // a 1.0 player's history counts as a measuring week over; a stage still blocked keeps Storm shut
    const lr3 = E.learner.create(null, () => clock.t);
    lr3.state.v1days = { crowd: 5 }; lr3.state.stage = { 'crowd|focus': { s: 'runs', since: '', d: '', dn: 0, days: 0, n: 0, back: 0, sw: { sn: 0, ss: 0, rn: 0, rs: 0 }, at: 1 } };
    assert.ok(E.wild.stormy(lr3, 'crowd', 'crowd'), 'a 1.0 player with history is past the week');
    lr3.state.stage['crowd|focus'].s = 'blocked';
    assert.ok(!E.wild.stormy(lr3, 'crowd', 'crowd'), 'still in the first variety stage: no Storm');
  } },
  { name: 'RV12-code M4 (stage): Storm trials add nothing to the stage records\' days and trials; Edge trials do', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 + 20 * DAY }, lr = E.learner.create(null, () => clock.t); lr.state.seed = 'm4s';
    lr.state.days = { crowd: [[new Date(clock.t - 9 * DAY).toDateString(), 60, 0, 'edge'], [new Date(clock.t - 8 * DAY).toDateString(), 60, 0, 'edge']] };
    lr.state.stage = { 'crowd|focus': { s: 'runs', since: '', d: new Date(clock.t - 8 * DAY).toDateString(), dn: 10, days: 3, n: 500, back: 0, sw: { sn: 0, ss: 0, rn: 0, rs: 0 }, at: 1 } };
    lr.state.cond['crowd:base'] = { n: 60, acc: 0.75, at: 1 };
    const play = (mode, seed) => { const sc = E.flow.start('crowd', { learner: lr, seed, trials: 10, mode }); let s, k = 0; while ((s = E.flow.next(sc))) { E.flow.answer(sc, s, right(s)); clock.t += 7000; k++; } E.flow.end(sc); return { sc, k }; };
    const st = () => JSON.parse(JSON.stringify(lr.state.stage['crowd|focus']));
    const a = play('storm', 'm4s-storm'), r1 = st();
    assert.ok(a.sc.set.scn && a.sc.set.scn.storm, 'a real Storm set');
    assert.equal(r1.n, 500, 'no trials counted at the stage');
    // 1.3 K37: the stage reads its days from the day's amount; a Storm set leaves its day, and the day's look at the gates, alone
    assert.equal(r1.d, new Date(T0 + 12 * DAY).toDateString(), 'the stage\'s last day is the last one with other sets');
    assert.equal(r1.days, 3, 'no day counted');
    assert.equal(r1.s, 'runs', 'no gate moved');
    const b = play('edge', 'm4s-edge'), r2 = st();
    assert.equal(r2.n, 500 + b.k, 'Edge trials count');
    assert.equal(r2.d, new Date(clock.t).toDateString()); assert.equal(r2.days, 4, 'the day of 60 items before it counts now');
  } },
  { name: 'B-07: the plan\'s accuracy is calibrated per exercise (E.model.cal, logits on the hearing term); plans aim harder at the same target; off, plans are the uncalibrated ones; the learner\'s predictions are untouched', fn(ES, assert) {
    const E = ES.engine, md = E.model;
    for (const ex of E.exercises.filter((x) => x !== 'missions')) {
      const c = (md.cal || {})[ex];
      assert.ok(typeof c === 'number' && isFinite(c) && c >= -0.3 && c <= 0.8, 'a calibration for ' + ex + ': ' + c);
    }
    const lr = E.learner.create(null, () => T0), off = (fn) => { md.calib = false; try { return fn(); } finally { delete md.calib; } };
    for (const ex of ['crowd', 'far', 'repair', 'voices']) {
      const ck = lr.ctxKey(ex, false), zs = lr.zStar(ex, ck), act = lr.active(ex, { ctxKey: ck }), dials = {};
      act.forEach((d) => { dials[d.id] = E.controller.comfortOf(lr, ex, ck, d, zs); });
      const pOn = E.controller.pAt(lr, ex, ck, act, dials, zs), pOff = off(() => E.controller.pAt(lr, ex, ck, act, dials, zs));
      const dl = E.deliver ? E.deliver(ex, dials) : dials, g = lr.gammaOf(ex, dl), F = (pOff - g) / (1 - g - md.lapse);
      const want = g + (1 - g - md.lapse) * E.math.L(E.math.logit(F) + md.cal[ex]);
      assert.ok(Math.abs(pOn - want) < 1e-9, ex + ' calibrated p ' + pOn + ' vs ' + want);
      assert.ok(md.cal[ex] > 0 ? pOn > pOff : pOn <= pOff, ex + ' calibrated above the model where players beat it');
      // the edge level for the primary (or first) dial: harder with the calibration, each at the target
      const d = E.dialDef(ex, E.dialMeta[ex].primary) || act[0], a = Object.assign({}, dials), b = Object.assign({}, dials);
      const ra = E.controller.levelFor(lr, ex, ck, act, d, a, md.target, ES.core.rng('l'), zs), rb = off(() => E.controller.levelFor(lr, ex, ck, act, d, b, md.target, ES.core.rng('l'), zs));
      if (!ra.saturated && !rb.floor) assert.ok(d.kind === 'ord' ? a[d.id] >= b[d.id] : d.dir * (a[d.id] - b[d.id]) > 0, ex + '.' + d.id + ' harder with the calibration: ' + a[d.id] + ' vs ' + b[d.id]);
      if (d.kind !== 'ord' && !ra.saturated && !ra.floor) assert.ok(Math.abs(ra.p - md.target) < 0.03, ex + ' at the target: ' + ra.p);
      // the learner's own prediction does not read the calibration
      assert.equal(lr.predict(ex, dials, 0, { ctxKey: ck }), off(() => lr.predict(ex, dials, 0, { ctxKey: ck })));
    }
  } }
];
function mk(E) { return E.learner.create(null, () => T0); }
