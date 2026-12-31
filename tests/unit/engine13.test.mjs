// Earshot 1.3, the engine's interface for the other builders (docs/dev/CONTRACTS-v1.3.md 2.3; RV13-contracts K1, K6, K10,
// K13, K16, K17, K21, K38, K43): warm-ups by the length of a set, Challenge and its guard, aimed sets, what a set pushed,
// one sentence at two settings, how many talks count, levers and surprises under the mix, sets from loaded packs only,
// the seconds of a trial. The repairs themselves: engine13-*.test.mjs.
// Run: node tests/unit/run.mjs engine13.test
import { loadEngine } from '../sim/load.mjs';

const T0 = Date.UTC(2026, 0, 5, 17), DAY = 864e5;
let REAL = null;
const real = () => (REAL = REAL || loadEngine({ realData: true }));
const right = (t) => t.question.slots.map((s) => (s.kind === 'locate' ? { x: s.answer.x, y: s.answer.y } : s.answer));
const wrong = (t) => t.question.slots.map((s) => (s.kind === 'locate' ? { x: 9, y: 9 } : s.options.find((o) => o !== s.answer)));
/** A learner with some answers behind it in every exercise named (so no trial is a first meeting). */
export function learnerWith(E, exs, now = T0, seed = 'e13') {
  const box = { t: now }, lr = E.learner.create(null, () => box.t);
  lr.state.seed = seed; lr.state.assign = { schedule: 'blocked-first', amount: 40, at: now }; lr.state.first = now - 20 * DAY;
  exs.forEach((ex) => { ['base', 'hp', 'room:small', 'room:medium', 'room:large', 'room:hall', 'mixed', 'same', 'similar', 'mixed3', 'same3', 'meet', 'who', 'what', 'both'].forEach((c) => { lr.state.cond[ex + ':' + c] = { n: 20, acc: 0.7, at: now }; }); });
  return { lr, box };
}
/** Plays a set; ok(trial, k) says whether trial k is answered right. */
export function playSet(E, lr, ex, opts = {}, ok = () => true) {
  const sc = E.flow.start(ex, Object.assign({ learner: lr, mode: 'edge', seed: 'e13:' + ex, listen: false }, opts)), out = [];
  let t;
  while ((t = E.flow.next(sc))) { const good = ok(t, out.length); out.push(t); E.flow.answer(sc, t, { picks: good ? right(t) : wrong(t) }); }
  return { sc, out, rec: E.flow.end(sc) };
}
const flags = (out) => out.map((t) => (t.setting.warmup ? 'W' : t.setting.anchor ? 'A' : 'e')).join('');

export const tests = [
  { name: 'P1a, K10: warm-ups follow the length of planned and hand-started sets; Wild Night, venues, pressure runs and the morning check keep two; days away three or one', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerWith(E, E.exercises), warm = (ex, o) => { const sc = E.flow.start(ex, Object.assign({ learner: lr, seed: 'w' + ex }, o)); let n = 0, t; while ((t = E.flow.next(sc)) && t.setting.warmup) { n++; E.flow.answer(sc, t, { picks: right(t) }); } return n; };
    assert.deepEqual([4, 7, 8, 15, 16, 24].map((n) => warm('crowd', { trials: n })), [0, 0, 1, 1, 2, 2]);
    assert.equal(warm('echo', { trials: 10 }), 1);
    assert.equal(warm('seek', { trials: 2 }), 0, 'the two search scenes of a Seek set teach');
    assert.equal(warm('crowd', { trials: 10, kind: 'venue', pin: { talkers: 0, similar: 0 }, focus: 'tmr' }), 2, 'a venue set');
    assert.equal(warm('crowd', { trials: 12, kind: 'pressure', pressure: { target: 0.6 } }), 2, 'a pressure run');
    assert.equal(warm('far', { trials: 8, mode: 'wild', learn: false, wild: { kinds: [], slots: {}, switchP: 0.5 } }), 2, 'a stop of Wild Night');
    assert.equal(warm('far', { trials: 10, kind: 'overnight' }), 2, 'the morning check without its three re-tests');
    assert.deepEqual([[24, 3], [16, 3], [10, 1]].map(([n]) => warm('crowd', { trials: n, kind: 'fresh', daysAway: 3 })), [3, 3, 1], 'after days away');
    assert.equal(warm('crowd', { trials: 16, aim: { dial: 'tmr', at: 6 } }), 1, 'an aimed set');
    const set = { exId: 'crowd' }, w = [0, 1, 2].map((i) => E.controller.next('crowd', { learner: lr, rng: ES.core.rng('d' + i), set, index: i, prev: [] }).warmup);
    assert.deepEqual(w, [true, true, false], 'a caller without the flow keeps two');
  } },
  { name: 'P7: Hard plans at 0.65 with an easy trial every sixth to seventh, never under 0.60 without the flag; Normal is as before; the record says which', fn(ES, assert) {
    const E = ES.engine, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    for (const ex of ['far', 'echo', 'strange']) {
      const run = (challenge) => { const { lr } = learnerWith(E, [ex]); return playSet(E, lr, ex, { trials: 60, challenge }, (t, k) => k % 3 !== 1); };
      const hard = run('hard'), norm = run(undefined), edge = (r) => r.out.filter((t) => !t.setting.warmup && !t.setting.anchor && !t.setting.review && !t.meta.decision.floor);
      assert.ok(Math.abs(mean(edge(hard).map((t) => t.meta.decision.p)) - 0.65) < 0.03, ex + ' hard plan ' + mean(edge(hard).map((t) => t.meta.decision.p)));
      assert.ok(Math.abs(mean(edge(norm).map((t) => t.meta.decision.p)) - 0.72) < 0.03, ex + ' normal plan ' + mean(edge(norm).map((t) => t.meta.decision.p)));
      const share = (r) => r.out.filter((t) => t.setting.anchor).length / r.out.length;
      assert.ok(share(hard) < share(norm), ex + ' easy trials ' + share(hard) + ' vs ' + share(norm));
      assert.equal(hard.rec.challenge, 'hard'); assert.equal(norm.rec.challenge, undefined); assert.equal(hard.rec.eased, undefined);
      hard.out.forEach((t) => { if (!t.setting.warmup && t.meta.decision.p < 0.6 - 1e-9) assert.ok(t.meta.decision.floor, ex + ' p ' + t.meta.decision.p); });
      // between two easy trials lie 5 or 6 edge trials (no two misses in a row here)
      const at = hard.out.map((t, i) => (t.setting.anchor ? i : -1)).filter((i) => i >= 0), gaps = at.slice(1).map((x, i) => x - at[i] - 1);
      assert.ok(gaps.length && gaps.every((g) => g === 5 || g === 6), ex + ' gaps ' + gaps);
    }
  } },
  { name: 'P7, K6: the guard plays Normal when the last 20 answers at the limit are under one half right on average, and says so; fewer than 20 never trip it', fn(ES, assert) {
    const E = ES.engine, G = E.challenge, { lr } = learnerWith(E, ['far']);
    assert.deepEqual([G.HARD.target, G.HARD.floor, G.HARD.gap], [0.65, 0.6, [5, 6]]);
    lr.state.edge.far = Array.from({ length: 19 }, () => 0);
    assert.equal(G.guard(lr, 'far'), 'hard', '19 answers are not enough to tell');
    lr.state.edge.far = Array.from({ length: 20 }, (_, i) => (i % 2 ? 1 : 0));
    assert.equal(G.guard(lr, 'far'), 'hard', 'exactly half');
    lr.state.edge.far[19] = 0.5;
    assert.equal(G.guard(lr, 'far'), 'normal');
    const r = playSet(E, lr, 'far', { trials: 20, challenge: 'hard' });
    assert.equal(r.rec.eased, true); assert.equal(r.rec.challenge, undefined, 'it was not played hard');
    assert.ok(!r.sc.set.hard);
  } },
  { name: 'P7, K21: Hard never reaches Path, Free, Storm, venue sets, pressure runs, checks, aimed sets or sets that do not teach', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerWith(E, E.exercises), hard = (ex, o) => E.flow.start(ex, Object.assign({ learner: lr, seed: 'c', challenge: 'hard' }, o)).challenge === 'hard';
    ['edge', 'focus', 'variety'].forEach((mode) => assert.ok(hard('crowd', { mode }), mode));
    ['path', 'free', 'storm'].forEach((mode) => assert.ok(!hard('crowd', { mode }), mode));
    assert.ok(hard('crowd', { kind: 'fresh' }) && hard('crowd', { kind: 'overnight', trials: 24 }), 'planned opening sets');
    [{ kind: 'venue', pin: { talkers: 0 } }, { focus: 'tmr' }, { kind: 'pressure', pressure: { target: 0.6 } }, { kind: 'overnight', trials: 6 }, { check: true, trials: 6 }, { aim: { dial: 'tmr', at: 3 } }, { learn: false }].forEach((o) => assert.ok(!hard('crowd', o), JSON.stringify(o)));
  } },
  { name: 'S4, K17: an aimed set plays every scored trial at the step asked for, others at comfort, one warm-up, no easy trials, no schedule, tapped answers; it teaches, counts for the day and says what it was', fn(ES, assert) {
    const E = ES.engine;
    for (const [ex, dial, at] of [['far', 'dist', 7], ['crowd', 'talkers', 2], ['echo', 'snr', -2], ['strange', 'fast', 6], ['voices', 'cast', 4]]) {
      const { lr } = learnerWith(E, [ex]), d = E.dialDef(ex, dial), before = JSON.stringify(lr.state.breadth);
      lr.state.lvl = { [ex]: [['a', 0], ['b', 0.1], ['c', 0.2]] };
      lr.state.cond[ex + ':fast'] = { n: 20, acc: 0.7, at: T0 };
      const r = playSet(E, lr, ex, { trials: 16, aim: { dial, at }, kind: 'aim', role: 'other', surprise: { mode: 'full', kinds: {}, unlocked: { crowd: 1, far: 1 }, stops: [] } });
      assert.equal(flags(r.out.slice(0, 2)), 'We', ex + ' ' + flags(r.out)); assert.equal(flags(r.out).replace(/[We]/g, ''), '', ex + ' no easy trials: ' + flags(r.out));
      const sc = r.out.filter((t) => !t.setting.warmup);
      sc.forEach((t) => {
        assert.equal(t.setting.dials[dial], at, ex + ' at ' + t.setting.dials[dial]); assert.equal(t.setting.focus, dial); assert.deepEqual(t.setting.aim, { dial, at });
        assert.ok(!t.meta.ev && !t.question.notThere && t.question.mode === 'tap', ex + ' no surprise, no "not there", tapped');
        assert.ok(t.meta.decision.aim); if (t.meta.decision.p < 0.65) assert.ok(t.meta.decision.floor);
      });
      assert.ok(!r.out[0].setting.dials[dial] || d.dir * (r.out[0].setting.dials[dial] - at) <= 0, 'the warm-up never passes the step');
      assert.deepEqual(r.rec.aim, { dial, at }); assert.equal(r.rec.kind, 'aim'); assert.deepEqual(r.rec.pushed, [[dial, sc.length]]); assert.equal(r.rec.push, undefined);
      assert.ok(lr.state.dials[lr.ctxKey(ex, false) + '.' + dial].n > 0, ex + ' the dial learned');
      assert.equal(E.dose.today(ex, { learner: lr }).scored, 16 * (E.dose.UNIT[ex] || 1), 'counts toward the day');
      assert.equal(JSON.stringify(lr.state.breadth), before); assert.ok(!Object.keys(lr.state.stage).length && !Object.keys(lr.state.sched).length, 'no stage touched');
      // the day's look at the gates is still there for the first other set
      const next = E.flow.start(ex, { learner: lr, seed: 'n' });
      assert.ok(next.set.sched, 'a schedule for the next set');
    }
    const { lr } = learnerWith(E, ['seek']);
    assert.equal(E.flow.start('seek', { learner: lr, aim: { dial: 'snr', at: 0 } }).aim, undefined, 'K8: none for Seek');
    assert.equal(E.flow.start('far', { learner: lr, aim: { dial: 'nothing', at: 0 } }).aim, undefined);
    assert.equal(E.flow.start('far', { learner: lr, mode: 'path', aim: { dial: 'dist', at: 3 } }).mode, 'edge', 'an aimed set runs at the edge in any mode');
  } },
  { name: 'S4: a step that another dial would keep from being delivered is delivered (Conversation: similar pitch needs two voices)', fn(ES0, assert) {
    const E = real().engine, { lr } = learnerWith(E, ['conversation']);
    lr.state.dials['conversation.talkers'] = { m: 4, s: 0.3, n: 60, at: T0, h: [] };
    assert.equal(E.controller.comfortOf(lr, 'conversation', 'conversation', E.dialDef('conversation', 'talkers'), lr.zStar('conversation', 'conversation')), 1, 'three voices would be comfort');
    const r = playSet(E, lr, 'conversation', { trials: 6, aim: { dial: 'similar', at: 2 } });
    r.out.filter((t) => !t.setting.warmup).forEach((t) => { assert.equal(t.setting.dials.similar, 2, JSON.stringify(t.setting.dials)); assert.equal(t.setting.dials.talkers, 0); });
  } },
  { name: 'a set stored in the middle keeps its aim, its Challenge and what the guard did', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerWith(E, ['far', 'crowd']);
    const a = E.flow.start('far', { learner: lr, seed: 's1', trials: 10, aim: { dial: 'dist', at: 6 } }); E.flow.next(a);
    const b = E.flow.resume(JSON.parse(JSON.stringify(E.flow.snapshot(a))), { learner: lr });
    assert.deepEqual(b.aim, { dial: 'dist', at: 6 }); let t; while ((t = E.flow.next(b))) { if (!t.setting.warmup) assert.equal(t.setting.dials.dist, 6); E.flow.answer(b, t, { picks: right(t) }); }
    assert.deepEqual(E.flow.end(b).aim, { dial: 'dist', at: 6 });
    const c = E.flow.start('crowd', { learner: lr, seed: 's2', challenge: 'hard' }), d = E.flow.resume(JSON.parse(JSON.stringify(E.flow.snapshot(c))), { learner: lr });
    assert.equal(d.challenge, 'hard'); assert.ok(d.set.hard && d.set.gap[0] === 5); assert.equal(E.flow.end(d).challenge, 'hard');
  } },
  { name: 'K1: `pushed` counts the dials of the edge trials, most first; `push` keeps saying difficulty or variety', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerWith(E, ['far', 'crowd', 'repair']);
    for (const ex of ['far', 'crowd', 'repair']) {
      const r = playSet(E, lr, ex, { trials: 24 }, (t, k) => k % 4 !== 1), edge = r.out.filter((t) => !t.setting.warmup && !t.setting.anchor && !t.setting.review && !t.meta.catch);
      assert.ok(['difficulty', 'variety'].includes(r.rec.push), ex + ' push ' + r.rec.push);
      const n = {}; edge.forEach((t) => [...new Set([t.setting.focus, t.meta.decision.primary, t.setting.second].filter(Boolean))].forEach((id) => { n[id] = (n[id] || 0) + 1; }));
      assert.deepEqual(Object.fromEntries(r.rec.pushed), n); r.rec.pushed.forEach((x, i, a) => { if (i) assert.ok(x[1] <= a[i - 1][1]); });
      assert.ok(r.rec.pushed.length >= 1);
    }
  } },
  { name: 'S5, K16: one sentence at two settings keeps its words, delivers the dials asked for and touches nothing; none for Echo, Voices and Seek', fn(ES0, assert) {
    const E = real().engine, { lr } = learnerWith(E, E.exercises), was = JSON.stringify(lr.state);
    const pairs = [['crowd', { tmr: 9, talkers: 0, similar: 0 }, { tmr: 0, talkers: 2, similar: 3 }], ['far', { dist: 1, rt60: 0, noise: 20 }, { dist: 10, rt60: 8, noise: -2 }], ['strange', { fast: 0 }, { fast: 9 }], ['strange', { accent: 4 }, { accent: 7 }],
      ['repair', { gap: 0, context: 2, gate: 0, fill: 0 }, { gap: 5, context: 2, gate: 4, fill: 6 }]];
    for (const [ex, a, b] of pairs) for (let i = 0; i < 20; i++) {
      const x = E.flow.example(ex, { learner: lr, dials: a, seed: 'x' + i, packs: 'all' }), y = E.flow.example(ex, { learner: lr, dials: b, seed: 'x' + i, packs: 'all' });
      assert.ok(x && y && x.audio.parts.length && x.text, ex); assert.equal(x.text, y.text, ex + ' seed ' + i);
      Object.keys(b).forEach((k) => { if (!(ex === 'far' && (k === 'dist' || k === 'rt60'))) assert.equal(y.dials[k], b[k], ex + '.' + k); });       // (a measured room reports its own distance)
      assert.deepEqual(E.flow.example(ex, { learner: lr, dials: a, seed: 'x' + i, packs: 'all' }), x, 'the same again');
    }
    assert.equal(new Set(Array.from({ length: 20 }, (_, i) => E.flow.example('far', { learner: lr, dials: { dist: 3 }, seed: i, packs: 'all' }).text)).size > 5, true, 'other seeds, other words');
    const c = E.flow.example('conversation', { learner: lr, dials: { snr: 9, talkers: 0, similar: 0, overlap: 0 }, seed: 'c' }), c2 = E.flow.example('conversation', { learner: lr, dials: { snr: -4, talkers: 0, similar: 0, overlap: 5 }, seed: 'c' });
    assert.equal(c.text, c2.text); assert.equal(c2.dials.snr, -4);
    ['echo', 'voices', 'seek'].forEach((ex) => assert.equal(E.flow.example(ex, { learner: lr, dials: {} }), null, ex));
    assert.equal(JSON.stringify(lr.state), was, 'the learner is untouched');
  } },
  { name: 'K43: how many talks count today, in the packs a set would play with', fn(ES0, assert) {
    const E = real().engine, { lr } = learnerWith(E, []), P = E.items.convPick, k = P.content(), F = E.items.fresh, own = E.items.data;
    assert.equal(F('conversation', T0, { learner: lr }), k.list.length); assert.equal(F('crowd', T0, { learner: lr }), Infinity);
    k.list.slice(0, 30).forEach((e) => E.items.common.noteItem(lr, 'conversation', P.itemKey(e)));
    assert.equal(F('conversation', T0, { learner: lr }), k.list.length - 30);
    const n1 = own.fromPacks(['conversation'], () => F('conversation', T0, { learner: lr, packs: 'present' })), all1 = k.list.filter((e) => e.turns.every((t) => k.man[t.clip].pack === 'conversation')).length;
    assert.ok(all1 < k.list.length && n1 <= all1 && n1 >= all1 - 30, n1 + ' of ' + all1 + ' with one of its packs in');
    assert.equal(own.fromPacks([], () => F('conversation', T0, { learner: lr, packs: 'present' })), 0, 'none without its packs');
    assert.equal(E.items.freshFrom('conversation', T0, { learner: lr }), T0);
  } },
  { name: 'C-13: a set from the packs that are in draws every clip from them, targets too; which exercises can', fn(ES0, assert) {
    const ES = loadEngine({ realData: true }), E = ES.engine, P = ES.data.packs, M = ES.data.manifest.clips, first = Object.keys(P).filter((n) => P[n].stage === 'first');
    const have = new Set(first); ES.core.loader = { present: (n) => have.has(n) };
    const can = E.exercises.filter((ex) => E.packs.canPlay(ex));
    assert.ok(can.includes('crowd') && can.includes('far') && can.includes('strange') && !can.includes('conversation') && !can.includes('echo'), can.join(','));
    const { lr } = learnerWith(E, E.exercises);
    for (const ex of can) {
      const sc = E.flow.start(ex, { learner: lr, seed: 'p' + ex, trials: 12, packs: 'present' }); let t;
      while ((t = E.flow.next(sc))) { E.packs.clipsOf(t).forEach((id) => assert.ok(!M[id].pack || have.has(M[id].pack), ex + ': ' + id + ' in ' + M[id].pack)); E.flow.answer(sc, t, { picks: right(t) }); }
    }
    have.add('conversation');
    assert.ok(E.packs.canPlay('conversation'), 'one of its packs is enough');
    const sc = E.flow.start('conversation', { learner: lr, seed: 'pc', trials: 8, packs: 'present' }); let t;
    while ((t = E.flow.next(sc))) { t.audio.parts.forEach((p) => assert.equal(M[p.clip].pack, 'conversation')); E.flow.answer(sc, t, { picks: right(t) }); }
    Object.keys(P).forEach((n) => have.add(n));
    assert.equal(E.items.data.using('present', () => E.items.data.idx().sig), E.items.data.idx().sig, 'with every pack in it is the whole build');
  } },
  { name: 'K13: no dose or rest lever for an exercise that is off, no rest for one that is More; surprises open by any exercise of the family that is on', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerWith(E, ['far']);
    const sess = Array.from({ length: 16 }, (_, i) => ({ id: 's' + i, start: T0 - (16 - i) * DAY, end: T0 - (16 - i) * DAY + 6e5, answered: 40, sets: [{ ex: 'far', n: 40, idx: 0, avg: { dist: 5 }, end: { dist: 5 }, foci: { dist: 36 }, warmups: 2, focus: 'dist' }] }));
    lr.state.days.far = [1, 2, 3, 4].map((d) => [new Date(T0 - d * DAY).toDateString(), 10, 0, 'other']).reverse();
    const lever = (mix, tried) => { lr.state.plat.far = tried ? { at: 15, tried } : {}; if (tried) lr.state.plat.far.at = 12; const r = E.plateau.check('far', { learner: lr, log: { sessions: sess }, now: T0, mix }); return r && r.breaker.kind; };
    const all = ['stage', 'material', 'anchors', 'strategy', 'sleep', 'focus'], m = (s) => ({ v: 1, ex: { far: s }, goal: 'own', at: 1, asked: 0 });
    assert.equal(lever(null), 'dose'); assert.equal(lever(m('more')), 'dose'); assert.notEqual(lever(m('off')), 'dose');
    assert.equal(lever(null, ['dose'].concat(all)), 'rest'); assert.notEqual(lever(m('more'), ['dose'].concat(all)), 'rest'); assert.notEqual(lever(m('off'), ['dose'].concat(all)), 'rest');
    const days = (n) => Array.from({ length: n }, (_, i) => [new Date(T0 - (10 - i) * DAY).toDateString(), 20, 0, 'other']), V = E.events;
    lr.state.days = { repair: days(3), crowd: days(1) };
    assert.equal(V.ready(lr, 'crowd', { mix: null }).ok, true, 'three days of Repair open the crowd family'); assert.equal(V.ready(lr, 'crowd', { mix: null }).head, 'repair');
    assert.equal(V.ready(lr, 'crowd', { mix: { v: 1, ex: { repair: 'off' } } }).ok, false, 'an exercise that is off opens nothing');
    assert.equal(V.ready(lr, 'far', { mix: null }).ok, false); assert.deepEqual(V.open(lr, { mix: null }), ['crowd']);
  } },
  { name: 'P5c: the seconds of a trial are those measured with the quick next voice (R22, 2.3)', fn(ES, assert) {
    const want = { crowd: 10.4, far: 13.3, strange: 11.8, repair: 9, echo: 11.2, conversation: 22.9, voices: 7.6, seek: 40 };
    Object.keys(want).forEach((ex) => assert.equal(ES.engine.dialMeta[ex].secPerTrial, want[ex], ex));
  } }
];
