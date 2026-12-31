// Earshot 1.1 M4, engine side (CONTRACTS-v1.1 §8; js/engine/answers.js, typed.js, score.js, items/common.js slot()):
// answer formats (4 → 6 options, "Type it" rounds, the typed top step), confusion-based options, "not there" trials,
// "I didn't catch it", fast answers set aside, error profiles and tips. Run: node tests/unit/run.mjs engine-m4
import { loadEngine } from '../sim/load.mjs';

const T0 = Date.UTC(2026, 0, 20, 17), DAY = 86400000;
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }
// a player past the first week whose level has held over three training days, every exercise trained
function seasoned(E, now, days = 4) {
  const lr = E.learner.create(null, () => now.t);
  lr.state.n = 900; lr.state.first = now.t - 12 * DAY; lr.state.seed = 'p-m4';
  for (const ex of E.exercises) {
    for (const hp of [false, true]) { const ck = lr.ctxKey(ex, hp); lr.state.lvl[ck] = Array.from({ length: days }, (_, i) => [new Date(now.t - (days - i) * DAY).toDateString(), -2 + i * 0.1]); }
    lr.state.days[ex] = Array.from({ length: days }, (_, i) => [new Date(now.t - (days - i) * DAY).toDateString(), 60, 0, 'edge']);
    lr.state.cond[ex + ':base'] = { n: 50, acc: 0.7, at: now.t - DAY };
  }
  return lr;
}
// thresholds 1.5 prior SDs better than the prior on every dial of an exercise (room for a harder answer format)
function skilled(E, lr, ex, now) {
  E.dials[ex].filter((d) => !d.live).forEach((d) => { lr.state.dials[lr.ctxKey(ex, false) + '.' + d.id] = { m: d.prior.m + d.dir * 1.5 * d.prior.s, s: 0.4 * d.prior.s, n: 80, at: now.t }; });
}
function playSet(E, lr, ex, now, opts = {}, respond) {
  const sc = E.flow.start(ex, Object.assign({ learner: lr, mode: 'edge', seed: 'm4:' + ex + ':' + (opts.tag || '') + ':' + lr.state.n, trials: opts.trials || 12 }, opts));
  const specs = [];
  let spec;
  while ((spec = E.flow.next(sc))) {
    const resp = respond ? respond(spec) : { picks: spec.question.slots.map((s) => s.answer) };
    const ans = E.flow.answer(sc, spec, resp);
    specs.push({ spec, ans });
    now.t += 8000;
  }
  return { sc, specs, rec: E.flow.end(sc) };
}

export const tests = [
  { name: 'Formats: tap 4 for a new player; past the first week Crowd, Far, Strange and Repair reach 6 options, every 4th eligible set is a "Type it" round; Repair and Echo end typed', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, now = { t: T0 };
    const fresh = E.learner.create(null, () => now.t), r0 = playSet(E, fresh, 'crowd', now, { trials: 6 });
    assert.deepEqual([r0.sc.answer.mode, r0.sc.answer.n], ['tap', null], 'a new player taps 4 options');
    r0.specs.forEach(({ spec }) => { assert.equal(spec.question.mode, 'tap'); assert.ok(!spec.question.notThere, 'no "Not there" key in the first week'); });
    const lr = seasoned(E, now);
    // six options enter (the level held), then a "Type it" round every 4th eligible set
    const modes = [];
    for (let i = 0; i < 8; i++) { const r = playSet(E, lr, 'crowd', now, { trials: 4, tag: 'c' + i }); modes.push(r.sc.answer.mode + (r.sc.answer.n || '')); }
    assert.deepEqual(modes, ['tap6', 'tap6', 'tap6', 'type', 'tap6', 'tap6', 'tap6', 'type'], 'Crowd: ' + modes);
    const six = playSet(E, lr, 'far', now, { trials: 4, tag: 'f' });
    six.specs.forEach(({ spec }) => spec.question.slots.forEach((sl) => assert.ok(sl.options.length === 6 || sl.options.length >= 3, 'far six: ' + sl.options.length)));
    assert.ok(six.specs.some(({ spec }) => spec.question.slots.some((sl) => sl.options.length === 6)), 'Far plays 6 options');
    six.specs.forEach(({ spec }) => spec.question.slots.forEach((sl) => assert.ok(sl.src && Object.keys(sl.src).length === sl.options.length - 1, 'every foil has a source')));
    // Echo: tap, then the typed top step after two more training days; Repair: tap → 6 → typed. A step plays only where
    // the plan can still reach the floor with it (fix round 4, RV11b-science H2): at the prior Echo's easiest typed plan
    // is below it, so the set taps; with Echo thresholds that leave room it is typed
    const e0 = playSet(E, lr, 'echo', now, { trials: 3, tag: 'e0' });
    assert.deepEqual([e0.sc.answer.mode, e0.sc.answer.fell, e0.sc.answer.why], ['tap', 'type', 'room'], 'Echo at the prior: no room for typing');
    skilled(E, lr, 'echo', now);
    const e1 = playSet(E, lr, 'echo', now, { trials: 3, tag: 'e1' });
    assert.equal(e1.sc.answer.step, 'type', 'Echo with a level that held: its typed top step');
    e1.specs.forEach(({ spec }) => { assert.equal(spec.question.mode, 'type'); assert.equal(spec.question.typeLayout, 'each'); });
    const p1 = playSet(E, lr, 'repair', now, { trials: 3, tag: 'r1' });
    assert.equal(p1.sc.answer.step, 'six', 'Repair first reaches six options');
    // two training days later (the dose tally) the typed top step enters
    const ck = lr.ctxKey('repair', false), dayA = new Date(now.t + DAY).toDateString(), dayB = new Date(now.t + 2 * DAY).toDateString();
    lr.state.days.repair.push([dayA, 60, 0, 'edge'], [dayB, 60, 0, 'edge']); const l0 = lr.state.lvl[ck][lr.state.lvl[ck].length - 1][1]; lr.state.lvl[ck].push([dayA, l0 + 0.1], [dayB, l0 + 0.2]);   // the level held (1.3 P3 starts Repair higher)
    now.t += 3 * DAY;
    skilled(E, lr, 'repair', now);
    const p2 = playSet(E, lr, 'repair', now, { trials: 3, tag: 'r2' });
    assert.equal(p2.sc.answer.step, 'type', 'Repair: typed top step');
    // not in overnight checks, venue sets or Path; never in a tutorial (no flow)
    assert.equal(playSet(E, lr, 'crowd', now, { trials: 3, kind: 'overnight', check: true, tag: 'o' }).sc.answer.mode, 'tap');
    assert.equal(playSet(E, lr, 'crowd', now, { trials: 3, pin: { similar: 1 }, focus: 'tmr', tag: 'v' }).sc.answer.n, null);
    const tut = E.items.crowd.make(ES.core.rng('tut'), { dials: { tmr: 12, talkers: 0, similar: 0 }, focus: 'tmr', anchor: true, warmup: true }, { tutorial: true, mode: 'tutorial' });
    assert.ok(!tut.question.mode && !tut.question.notThere && tut.question.slots.every((s) => s.options.length === 4), 'tutorial trials: 4 options, no typing, no "Not there"');
    // the planner previews the same formats
    const plan = E.planner.session({ learner: lr, log: { sessions: [] }, now: now.t, mode: 'edge', minutes: 20, rng: ES.core.rng('pl') });
    plan.sets.filter((s) => s.kind === 'normal').forEach((s) => assert.ok(s.answer && ['tap', 'type'].includes(s.answer.mode), 'plan set answer'));
  } },
  { name: 'A2 options: a word the player picked for an answer comes back as that answer’s sound-alike partner (source "error"); every option keeps one partner', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, C = E.items.common, lr = E.learner.create(null, () => T0);
    lr.state.conf = { boat: ['goat'] };
    const pool = ['boat', 'goat', 'coat', 'cat', 'hat', 'bat', 'rat', 'cake', 'lake', 'rake', 'mug', 'rug', 'bug', 'jug', 'sock', 'rock', 'lock', 'king', 'ring', 'wing'];
    let err = 0;
    for (let s = 0; s < 60; s++) {
      const sl = C.using({ ex: 'crowd', setting: { answer: { n: 6 } }, ctx: { learner: lr } }, () => C.slot(ES.core.rng('a2:' + s), { answer: 'boat', pool, neighbours: E.items.data.neighbours }));
      assert.equal(sl.options.length, 6);
      if (sl.src.goat === 'error') err++;
      assert.ok(sl.options.includes('goat') || sl.options.includes('coat'), 'a sound-alike partner of the answer');
    }
    assert.ok(err >= 50, 'the player’s own confusion is the partner: ' + err + ' of 60');
  } },
  { name: 'A6 "not there": ≤ 5 % of scored trials, never in the first week, the voice left out, "Not there" is right, no threshold moves, false alarms counted', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, now = { t: T0 }, lr = seasoned(E, now);
    let trials = 0, catches = 0, fa = 0;
    for (let i = 0; i < 40; i++) {
      const ex = i % 2 ? 'far' : 'crowd';
      const r = playSet(E, lr, ex, now, { trials: 20, tag: 'nt' + i }, (spec) => {
        if (spec.meta.catch) {
          assert.ok(!spec.audio.parts.some((p) => p.role === 'target'), 'the voice is left out');
          assert.ok(spec.question.slots.every((s) => s.answer === E.score.NOT_THERE));
          return i % 4 === 0 ? { picks: spec.question.slots.map((s) => s.options[0]) } : { notThere: true };
        }
        return { picks: spec.question.slots.map((s) => s.answer) };
      });
      r.specs.forEach(({ spec, ans }) => {
        trials++;
        assert.ok(spec.question.notThere, 'the "Not there" key is on every trial');
        if (spec.meta.catch) {
          catches++;
          assert.ok(ans.update && ans.update.skipped === 'catch' && !ans.update.updated.length, 'no threshold moves on a "not there" trial');
          if (!ans.result.correct) fa++; else assert.ok(ans.result.notThere);
        }
      });
      assert.ok(!r.rec.catch || r.rec.catch.n <= 1, 'at most one a set');
    }
    assert.ok(catches > 4 && catches / trials <= 0.05, '"not there" share ' + catches + '/' + trials);
    const f = E.answers.faRate(lr, 'crowd'), g = E.answers.faRate(lr, 'far');
    assert.equal(f.n + g.n, catches); assert.equal(f.fa + g.fa, fa);
    // a "Not there" on a normal trial is a miss
    const sp = E.items.crowd.make(ES.core.rng('n1'), { dials: { tmr: 6, talkers: 1, similar: 0 }, focus: 'tmr' }, { learner: lr });
    const res = E.score(sp, { notThere: true });
    assert.ok(!res.correct && res.slots.every((x) => x.foil === 'notthere'));
  } },
  { name: 'A7 "I didn’t catch it": the same mix with the voice 3 dB louder; a miss without a guess, learned as wrong', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, now = { t: T0 }, lr = seasoned(E, now);
    const r = playSet(E, lr, 'crowd', now, { trials: 6, tag: 'ag' }, (spec) => {
      const a = spec.question.again;
      assert.ok(a && a.audio, 'question.again');
      spec.audio.parts.forEach((p, i) => { if (p.role === 'target') assert.equal(a.audio.parts[i].db, Math.round(((+p.db || 0) + 3) * 100) / 100); else assert.equal(a.audio.parts[i].db, p.db); });
      return { again: true };
    });
    r.specs.forEach(({ ans }) => { assert.ok(ans.result.again && ans.result.prop === 0 && ans.result.slots.every((s) => s.foil === 'again')); });
    assert.equal(r.rec.again, 6);
    assert.ok(r.specs.some(({ ans }) => ans.update && ans.update.updated.length), 'learned as wrong');
  } },
  { name: 'A7 fast answers: below max(400 ms, the 1st percentile of correct response times) a tap is set aside, unscored; the line once a set', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, A = E.answers, now = { t: T0 }, lr = seasoned(E, now);
    assert.equal(A.threshold(lr, 'crowd'), 400, 'floor before 40 correct times (R8 as amended: 400 ms after the answers open)');
    lr.state.rt.crowd = Array.from({ length: 200 }, (_, i) => 300 + 10 * i);
    assert.equal(A.threshold(lr, 'crowd'), 400, 'a fast listener whose 1st percentile sits under the floor keeps the floor');
    lr.state.rt.crowd = Array.from({ length: 200 }, (_, i) => 700 + 10 * i);
    assert.equal(A.threshold(lr, 'crowd'), 710, 'p1 of the last 200 correct times');
    let k = 0;
    const r = playSet(E, lr, 'crowd', now, { trials: 10, tag: 'fast' }, (spec) => { k++; return { picks: spec.question.slots.map((s) => s.answer), rt: k % 2 ? 300 : 1500 }; });
    const aside = r.specs.filter(({ ans }) => ans.aside);
    assert.equal(aside.length, 5); assert.equal(aside.filter(({ ans }) => ans.aside.say).length, 1, 'said once a set');
    aside.forEach(({ ans }) => { assert.equal(ans.update, null); assert.equal(ans.aside.why, 'fast'); });
    assert.equal(r.rec.aside, 5); assert.equal(r.rec.scored, 5); assert.equal(r.rec.n, 10);
    assert.ok(r.rec.tip && r.rec.tip.kind === 'fast');
    // typed answers are never set aside for speed
    assert.ok(lr.state.rt.crowd.length === 200);
  } },
  { name: 'Typed answers through flow: per keyword, the format offset learns, intrusions count; error profiles feed a tip and the plateau reason', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, now = { t: T0 }, lr = seasoned(E, now);
    const r = playSet(E, lr, 'far', now, { trials: 10, tag: 'ty', answer: { force: true, mode: 'type' } }, (spec) => ({ typed: spec.question.slots.map((s) => s.answer).join(' '), mode: 'type' }));
    r.specs.forEach(({ spec, ans }) => { assert.equal(spec.question.mode, 'type'); if (!spec.meta.catch) assert.ok(ans.result.correct, 'typed keywords: ' + JSON.stringify(ans.result.slots)); });
    assert.ok(r.rec.typed && r.rec.typed.n >= 9);
    const ck = lr.ctxKey('far', false), z = lr.state.fmt[ck].zt;
    assert.ok(typeof z === 'number' && z < E.answers.P.zPrior.type, 'all right: the typed offset falls (' + z + ')');
    // intrusions: picks of another voice's words in Crowd → a "wrong voice" tip and the plateau's reason
    const c = playSet(E, lr, 'crowd', now, { trials: 16, tag: 'int' }, (spec) => ({ picks: spec.question.slots.map((s) => Object.keys(s.foils || {}).find((f) => s.foils[f] === 'masker') || s.answer) }));
    const misses = c.specs.filter(({ ans }) => ans.result.intrusions > 0).length;
    if (misses >= 8) {
      assert.equal(c.rec.tip && c.rec.tip.kind, 'voice', 'tip ' + JSON.stringify(c.rec.tip));
      assert.ok(/another voice/.test(E.answers.profileText(lr, 'crowd')), E.answers.profileText(lr, 'crowd'));
    }
  } },
  { name: 'A6 Crowd: once its runs are random the call sign comes 0.5–1 s late in about 10 % of trials (never in a tutorial)', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine;
    let late = 0, n = 0;
    for (let s = 0; s < 600; s++) {
      const sp = E.items.crowd.make(ES.core.rng('late:' + s), { dials: { tmr: 6, talkers: s % 3, similar: s % 4 }, focus: 'tmr', stage: 'random' }, { breadth: 0.5, playerSeed: 'l' });
      n++; if (sp.meta.late) { late++; assert.ok(sp.meta.late >= 0.5 && sp.meta.late <= 1); }
      const t = E.items.crowd.make(ES.core.rng('late:' + s), { dials: { tmr: 6, talkers: 0, similar: 0 }, focus: 'tmr', stage: 'random' }, { tutorial: true });
      assert.ok(!t.meta.late);
    }
    assert.ok(late > 0.1 * n * 0.6 && late < 0.1 * n * 1.5, 'late call signs: ' + late + ' of ' + n);
  } }
];
