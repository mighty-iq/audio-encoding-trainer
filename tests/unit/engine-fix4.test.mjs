// fix4-engine (brief docs/dev/briefs/fix4-engine.md): a harder answer format plays only where the plan can still reach
// the floor with it, and the format ladder steps back after sets that could not (RV11b-science H2); the guessing floor
// at six options counts only the options that fit (RV11b-C2: a crossed set plus a pool pair a guesser can drop); the
// delivered p of a typed or six-option trial keeps its format. Run: node tests/unit/run.mjs engine-fix4
import { loadEngine } from '../sim/load.mjs';

const T0 = Date.UTC(2026, 0, 20, 17), DAY = 86400000;
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }
// past the first week, every exercise's level held over `days` training days (as engine-m4's seasoned player)
function seasoned(E, now, days = 4) {
  const lr = E.learner.create(null, () => now.t);
  lr.state.n = 900; lr.state.first = now.t - 12 * DAY; lr.state.seed = 'p-fix4';
  for (const ex of E.exercises) {
    for (const hp of [false, true]) { const ck = lr.ctxKey(ex, hp); lr.state.lvl[ck] = Array.from({ length: days }, (_, i) => [new Date(now.t - (days - i) * DAY).toDateString(), -2 + i * 0.1]); }
    lr.state.days[ex] = Array.from({ length: days }, (_, i) => [new Date(now.t - (days - i) * DAY).toDateString(), 60, 0, 'edge']);
    lr.state.cond[ex + ':base'] = { n: 50, acc: 0.7, at: now.t - DAY };
  }
  return lr;
}
// thresholds `k` prior SDs away from the prior on every dial of an exercise (k > 0: better)
function shift(E, lr, ex, now, k) {
  E.dials[ex].filter((d) => !d.live).forEach((d) => { lr.state.dials[lr.ctxKey(ex, false) + '.' + d.id] = { m: d.prior.m + d.dir * k * d.prior.s, s: 0.4 * d.prior.s, n: 80, at: now.t }; });
}
const fmt = (E, lr, ex, now, write = true) => E.answers.setFormat(lr, ex, { now: now.t, eligible: true }, write);

export const tests = [
  { name: 'H2: a typed or six-option set plays only where the easiest plan with it reaches the floor + margin; else the step below', fn(ES, assert) {
    const E = ES.engine, now = { t: T0 }, A = E.answers, M = E.model;
    const lr = seasoned(E, now), ck = lr.ctxKey('echo', false);
    // the room of each format at the prior: typing costs Echo the most (four ordered dials, a 2 % typed floor)
    const room = (ex, f) => E.controller.room(lr, ex, { ck: lr.ctxKey(ex, false), fmt: A.fmtPlan(lr, ex, lr.ctxKey(ex, false), f) });
    assert.ok(room('echo', 'type') < room('echo', null) - 0.1, 'typed Echo has less room: ' + room('echo', 'type') + ' vs ' + room('echo', null));
    assert.ok(room('echo', 'type') < M.floor + A.P.roomMargin, 'Echo typed at the prior: below the bar');
    assert.ok(room('crowd', 'type') >= M.floor + A.P.roomMargin, 'Crowd typed at the prior: room');
    const a = fmt(E, lr, 'echo', now);
    assert.deepEqual([a.mode, a.n, a.step, a.why, a.fell], ['tap', null, 'tap', 'room', 'type'], 'Echo plays its tapped step: ' + JSON.stringify(a));
    assert.equal(lr.state.fmt[ck].s, 1, 'the ladder itself stays on its typed step after one such set');
    // the preview (planner) says the same
    assert.deepEqual(fmt(E, lr, 'echo', now, false), Object.assign({}, a), 'preview = set');
    // Repair's typed step falls to its six-option step, which has room (a typed offset that leaves no room even on the
    // plan's calibrated scale, B-07: at zt 0.5 the calibrated typed plan has room)
    const rk = lr.ctxKey('repair', false);
    lr.state.fmt[rk] = { s: 2, d: new Date(now.t - 3 * DAY).toDateString(), k: 0, z6: 0.15, n6: 0, zt: 0.8, nt: 0, at: 0 };
    const r = fmt(E, lr, 'repair', now);
    assert.deepEqual([r.mode, r.n, r.step, r.fell], ['tap', 6, 'six', 'type'], 'Repair typed → six options: ' + JSON.stringify(r));
    // a player with room types
    shift(E, lr, 'echo', now, 1.5);
    const b = fmt(E, lr, 'echo', now);
    assert.deepEqual([b.mode, b.step, b.why, b.fell], ['type', 'type', 'top', undefined], 'Echo with room: typed');
    assert.equal(lr.state.fmt[ck].fb || 0, 0, 'a set that played its step resets the count');
  } },
  { name: 'H2: after three sets in a row without room the ladder steps back; it steps up again by the usual rule', fn(ES, assert) {
    const E = ES.engine, now = { t: T0 }, A = E.answers;
    const lr = seasoned(E, now), ck = lr.ctxKey('echo', false);
    shift(E, lr, 'echo', now, -0.5);
    const outs = [];
    for (let i = 0; i < A.P.backAfter; i++) outs.push(fmt(E, lr, 'echo', now));
    assert.ok(outs.every((o) => o.mode === 'tap' && o.fell === 'type'), 'each set tapped');
    assert.ok(outs[outs.length - 1].back, 'the last one stepped the ladder back');
    assert.equal(lr.state.fmt[ck].s, 0, 'Echo back on its tapped step');
    const again = fmt(E, lr, 'echo', now);
    assert.deepEqual([again.mode, again.fell, lr.state.fmt[ck].s], ['tap', undefined, 0], 'not the same day');
    // two training days later, with room, the typed step enters again
    const d1 = new Date(now.t + DAY).toDateString(), d2 = new Date(now.t + 2 * DAY).toDateString();
    lr.state.days.echo.push([d1, 60, 0, 'edge'], [d2, 60, 0, 'edge']); lr.state.lvl[ck].push([d1, -1.6], [d2, -1.5]);
    now.t += 3 * DAY;
    shift(E, lr, 'echo', now, 1.5);
    const up = fmt(E, lr, 'echo', now);
    assert.deepEqual([up.mode, up.step, lr.state.fmt[ck].s], ['type', 'type', 1], 'typed again: ' + JSON.stringify(up));
    // the count survives a reload (learner CLEAN keeps fb)
    lr.state.fmt[ck].fb = 2;
    assert.equal(E.learner.create(JSON.parse(JSON.stringify(lr.state))).state.fmt[ck].fb, 2);
  } },
  { name: 'H2: a "Type it" round without room plays the step\'s own tapped format and does not count toward stepping back', fn(ES, assert) {
    const E = ES.engine, now = { t: T0 }, A = E.answers;
    const lr = seasoned(E, now), ck = lr.ctxKey('far', false);
    shift(E, lr, 'far', now, -2.5);
    lr.state.fmt[ck] = { s: 1, d: new Date(now.t - 3 * DAY).toDateString(), k: A.P.typeItEvery - 1, z6: 0.15, n6: 0, zt: 0.5, nt: 0, at: 0 };
    const o = fmt(E, lr, 'far', now);
    assert.equal(o.mode, 'tap', 'tapped');
    assert.ok(o.fell === 'type' || o.fell === 'six', 'fell from typing: ' + JSON.stringify(o));
    assert.equal(lr.state.fmt[ck].k, A.P.typeItEvery, 'the rhythm of "Type it" rounds goes on');
  } },
  { name: 'RV11b-C2: six options from a crossed set plus a pool pair count 1 in 4 (Repair, Far); other slots 1 in their options', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, A = E.answers, lr = E.learner.create(null, () => T0);
    const six = { mode: 'tap', n: 6, step: 'six' };
    let hi = 0, lo = 0;
    for (let s = 0; s < 40; s++) {
      const ctxLvl = s % 2 ? 2 : 0, sp = E.items.repair.make(ES.core.rng('fx4r:' + s), { dials: { gap: 2, context: ctxLvl, gate: 0, fill: 0 }, focus: 'gap', answer: six }, { learner: lr, breadth: 0.5, playerSeed: 'p' + (s % 5) });
      const sl = sp.question.slots[0];
      if (sl.options.length < 6 || !Object.values(sl.src || {}).includes('cue')) continue;
      const f = A.fitOf(sp, sl);
      assert.equal(f, 4, 'answer + three crossed-set endings: ' + JSON.stringify(sl.src));
      assert.equal(lr.slotFloor(Object.assign({}, sl, { fit: f })), 0.25);
      assert.equal(lr.slotFloor(sl), 1 / 6, 'without the mark: 1/options');
      if (sp.meta.pred === 'hi') hi++; else lo++;
    }
    if (!ES.data.__fixture) assert.ok(hi > 5 && lo > 5, 'both frame kinds met: ' + hi + '/' + lo);
    // four options, or six without a crossed set: no mark; a generator's own fit wins
    assert.equal(A.fitOf({ ex: 'far' }, { options: ['a', 'b', 'c', 'd'], src: { b: 'cue', c: 'cue', d: 'cue' } }), null);
    assert.equal(A.fitOf({ ex: 'far' }, { options: ['a', 'b', 'c', 'd', 'e', 'f'], src: { b: 'phoneme', c: 'pool', d: 'pool', e: 'pool', f: 'neighbour' } }), null);
    assert.equal(A.fitOf({ ex: 'far' }, { options: ['a', 'b', 'c', 'd', 'e', 'f'], fit: 6, src: { b: 'cue', c: 'cue', d: 'cue', e: 'pool', f: 'phoneme' } }), 6);
    // Crowd: other voices' words stay among the options that fit (B9 keeps 1/(1 + k))
    const cs = { options: ['a', 'b', 'c', 'd', 'e', 'f'], foils: { b: 'masker', c: 'masker', d: 'cue', e: 'pool', f: 'phoneme' }, src: { b: 'masker', c: 'masker', d: 'cue', e: 'pool', f: 'phoneme' } };
    assert.equal(A.fitOf({ ex: 'crowd' }, cs), 4);
    assert.equal(lr.slotFloor(Object.assign({}, cs, { fit: 4 })), 1 / 3);
    // the plan's floor at six options
    assert.equal(A.planFloor('repair', 'six'), 0.25); assert.equal(A.planFloor('far', 'six'), 0.25); assert.equal(A.planFloor('crowd', 'six'), null);
    assert.equal(A.planFloor('echo', 'type'), A.P.typedGamma); assert.equal(A.planFloor('crowd', 'type'), null);
  } },
  { name: 'RV11b-C2: flow marks the options that fit on a six-option trial, and the learner updates with that floor', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, now = { t: T0 };
    if (ES.data.__fixture) return;
    const lr = seasoned(E, now);
    const sc = E.flow.start('repair', { learner: lr, mode: 'edge', seed: 'fx4-flow', trials: 6, answer: { force: true, mode: 'tap', n: 6, step: 'six' } });
    let spec, marked = 0;
    while ((spec = E.flow.next(sc))) {
      const sl = spec.question.slots[0];
      if (sl.options.length === 6 && Object.values(sl.src || {}).includes('cue')) { assert.equal(sl.fit, 4, 'fit marked'); marked++; }
      E.flow.answer(sc, spec, { picks: [sl.answer] });
      now.t += 8000;
    }
    assert.ok(marked >= 3, 'six-option trials marked: ' + marked);
  } },
  { name: 'RV11b-code H2b: in Path mode an exercise without a path (Conversation) plays at the edge; nothing is read or written for its path', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, now = { t: T0 };
    assert.equal(E.path.has('conversation'), false, 'Conversation has no path');
    assert.ok(['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices'].every((ex) => E.path.has(ex)), 'the others have one');
    assert.deepEqual(E.path.record('conversation', { setting: {} }, { prop: 1 }, E.learner.create(null, () => now.t)), { advanced: false, back: false, i: 0, none: true });
    if (ES.data.__fixture) return;
    const lr = seasoned(E, now), sc = E.flow.start('conversation', { learner: lr, mode: 'path', seed: 'fx4-path', trials: 6 });
    let spec, n = 0;
    while ((spec = E.flow.next(sc))) {
      assert.equal(spec.meta.decision.mode, 'path'); assert.equal(spec.meta.decision.path, null, 'no path step');
      E.flow.answer(sc, spec, { picks: spec.question.slots.map((x) => x.answer) }); now.t += 9000; n++;
    }
    assert.equal(n, 6, 'every trial played');
    assert.ok(!lr.state.path.conversation, 'no path record');
  } },
  { name: 'RV11b-code H2b: an error while a trial is planned or made is tagged code or material, and the set that ends on it says which', fn(ES, assert) {
    const E = ES.engine, now = { t: T0 }, lr = seasoned(E, now);
    const run = (msg) => {
      const sc = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'fx4-err:' + msg, trials: 4, synth: () => { throw new Error(msg); } });
      let kind = null, end = null;
      for (let i = 0; i < 6 && !end; i++) { try { E.flow.next(sc); } catch (e) { kind = E.flow.errorKind(e); assert.equal(e.earshot.where, 'make'); } const r = E.flow.skip(sc, { reason: 'error' }); if (r.ended) end = r; }
      return { kind, end, last: sc.lastError };
    };
    const a = run('Cannot read properties of undefined (reading \'mix\')');
    assert.equal(a.kind, 'code'); assert.equal(a.end.error.kind, 'code', 'the ended set reports a code error');
    const b = run('far: no speech material in this build');
    assert.equal(b.kind, 'material'); assert.equal(b.last.kind, 'material');
    // an error while planning is 'plan'
    const sc = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'fx4-err-plan', trials: 2 }), ctl = E.controller.next;
    E.controller.next = () => { throw new TypeError('x is undefined'); };
    try { E.flow.next(sc); assert.fail('threw'); } catch (e) { assert.deepEqual([E.flow.errorKind(e), e.earshot.where], ['code', 'plan']); } finally { E.controller.next = ctl; }
  } },
  { name: 'Delivered p keeps the trial\'s format: a typed trial whose delivered setting differs is predicted with its typed floor and offset', fn(ES, assert) {
    const E = ES.engine, now = { t: T0 }, A = E.answers;
    const lr = seasoned(E, now);
    shift(E, lr, 'far', now, 1.5);
    // a generator stand-in that delivers one distance step easier than planned
    const synth = (ex, setting) => ({ id: 'syn', ex, setting: { dials: Object.assign({}, setting.dials, { dist: Math.max(0, (setting.dials.dist || 0) - 1) }), focus: setting.focus, anchor: setting.anchor, warmup: setting.warmup, answer: setting.answer },
      question: { slots: [{ label: 'w', answer: 'o0', options: ['o0', 'o1', 'o2', 'o3'], foils: {} }, { label: 'x', answer: 'o0', options: ['o0', 'o1', 'o2', 'o3'], foils: {} }] },
      audio: { parts: [] }, feedback: {}, picture: {}, meta: { ctxKey: 'far', cond: 'base', voices: ['v'] } });
    const sc = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'fx4-dl', trials: 8, synth, answer: { force: true, mode: 'type', why: 'type-it' } });
    let spec, seen = 0;
    while ((spec = E.flow.next(sc))) {
      if (spec.meta.decision.planned !== undefined && !spec.setting.warmup) {
        const dl = spec.setting.dials, ck = 'far';
        // on the plan's calibrated scale (B-07: flow.deliveredP applies controller.calibrate over the slots' floor)
        const typed = E.controller.calibrate(lr, 'far', lr.predict('far', dl, 0, { ctxKey: ck, family: undefined, focus: spec.setting.focus, fmtZ: A.fmtZ(lr, ck, 'type'), gamma: A.P.typedGamma }), dl, A.P.typedGamma);
        const tapped = E.controller.calibrate(lr, 'far', lr.predict('far', dl, 0, { ctxKey: ck, focus: spec.setting.focus }), dl);
        assert.ok(Math.abs(spec.meta.decision.p - Math.round(typed * 1000) / 1000) < 0.002, 'typed delivered p ' + spec.meta.decision.p + ' vs ' + typed);
        assert.ok(tapped > typed + 0.015, 'a tapped prediction would be higher: ' + tapped + ' vs ' + typed);
        seen++;
      }
      E.flow.answer(sc, spec, { typed: 'o0 o0', mode: 'type' });
      now.t += 8000;
    }
    assert.ok(seen >= 3, 'delivered trials: ' + seen);
  } }
];
