// Engine backlog items of 1.2 (docs/dev/PLAN-v1.2-backlog.md): B-15 days counted by the sitting day and only forward,
// B-03 Repair's masked span, B-13 plain condition names. Run: node tests/unit/run.mjs engine-backlog12
import { loadEngine } from '../sim/load.mjs';
export function setup() { return loadEngine({ realData: true }); }
const DAY = 86400000, T0 = Date.UTC(2026, 0, 5, 17, 0, 0);

export const tests = [
  { name: 'B-15: a clock set back, or a sitting across midnight, never confirms a Path stage on a second day', fn(ES, assert) {
    const E = ES.engine; let now = T0;
    const lr = E.learner.create(null, () => now), t = { setting: { warmup: false } };
    const steps = E.path.steps('crowd'), last = steps.findIndex((s, j) => steps[j + 1] && steps[j + 1].stage !== s.stage);
    E.path.record('crowd', t, { prop: 1 }, lr);
    lr.state.path.crowd.i = last;
    for (let i = 0; i < 5; i++) E.path.record('crowd', t, { prop: 1 }, lr);
    assert.equal(lr.state.path.crowd.i, last, 'passed today: it holds');
    now -= DAY;                                                      // the clock goes back a day
    for (let i = 0; i < 5; i++) E.path.record('crowd', t, { prop: 1 }, lr);
    assert.equal(lr.state.path.crowd.i, last, 'a day gone back is not a second day');
    // a sitting that runs past midnight stays on its first day (dose.dayOf)
    now = T0 + DAY - 600000; E.dose.sit(lr, E.dose.dayOf(lr, now), now);
    const lr2 = lr; now += 1200000; E.dose.sit(lr2, E.dose.dayOf(lr2, now), now);
    assert.equal(E.stage.dayOf(lr2), new Date(T0 + DAY - 600000).toDateString(), 'the sitting keeps its first day');
    assert.ok(!E.stage.newer('Tue Jan 06 2026', 'Mon Jan 05 2026') && E.stage.newer('', 'Mon Jan 05 2026') && E.stage.newer('Mon Jan 05 2026', 'Tue Jan 06 2026'));
  } },
  { name: 'B-15: stage widening and the events ladder move once a sitting day and never on a day gone back', fn(ES, assert) {
    const E = ES.engine; let now = T0;
    const lr = E.learner.create(null, () => now);
    const r = { r: 2, since: T0 - 10 * DAY, d: new Date(T0).toDateString(), at: T0, n: 20, h: Array.from({ length: 12 }, () => [1, 0.7, 2]), last: [], k: {} };
    const S = { mode: 'full', kinds: {}, stops: [], unlocked: { crowd: 'x' } };
    lr.state.ev = { crowd: r };
    // same day and a day gone back: nothing moves
    assert.equal(E.events.move(lr, 'crowd', r, S, new Date(T0).toDateString()), null);
    assert.equal(E.events.move(lr, 'crowd', r, S, new Date(T0 - DAY).toDateString()), null);
    assert.equal(r.r, 2);
    const m = E.events.move(lr, 'crowd', r, S, new Date(T0 + DAY).toDateString());
    assert.ok(m && m.dir === 1 && r.r === 3, 'a later day with 12 trials at 100 %: one rung up');
  } },
  { name: 'B-03: every ending of a Repair frame gets the same masked stretch in a voice (the mask\'s span)', fn(ES, assert) {
    const E = ES.engine, groups = new Map(); let spans = 0;
    for (let i = 0; i < 160; i++) {
      const g = [2, 3, 4][i % 3], setting = { dials: { gap: g, context: i % 2, gate: 0, fill: i % 4 }, seed: 'b03:' + i };
      const t = E.items.repair.make(ES.core.rng('b03:' + i), setting, { playerSeed: 'p' + (i % 5) });
      const m = t.audio.parts[0].fx[0];
      assert.equal(m.type, 'mask');
      if (m.span != null) { spans++; assert.ok(m.span > m.t1 - m.t0, 'a span only lengthens'); assert.ok(m.span - (m.t1 - m.t0) < 0.4, 'at most 0.4 s inserted'); }
      const k = t.meta.voices[0] + '|' + t.meta.text.split(' ').map((w, j) => (j === t.meta.key ? '_' : w)).join(' ') + '|' + g;
      if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m.span != null ? m.span : m.t1 - m.t0);
    }
    assert.ok(spans >= 60, 'most trials carry a span: ' + spans);
    for (const [k, L] of groups) assert.ok(Math.max(...L) - Math.min(...L) <= 0.0015, 'one stretch per frame, voice and gap: ' + k + ' ' + L.join(','));
  } },
  { name: 'B-01: Echo\'s typed step asks one question typed and the others tapped (only where the answer box can show it)', fn(ES, assert) {
    const E = ES.engine, A = E.answers; let now = T0;
    const lr = E.learner.create(null, () => now), ck = lr.ctxKey('echo', false);
    try {
      A.uiMixed = false;
      assert.ok(!A.fmtPlan(lr, 'echo', ck, 'type').share, 'without the answer box\'s support every question is typed');
      A.uiMixed = true;
      const mix = A.fmtPlan(lr, 'echo', ck, 'type'), all = Object.assign({}, mix); delete all.share;
      assert.ok(Math.abs(mix.share - 1 / 3) < 1e-9, 'one of three questions');
      const pMix = E.controller.room(lr, 'echo', { ck, fmt: mix }), pAll = E.controller.room(lr, 'echo', { ck, fmt: all });
      assert.ok(pMix > pAll + 0.05, 'the easiest plan with one typed question is well above all typed: ' + pMix + ' vs ' + pAll);
      // a forced typed set: one slot typed, the rest tapped; scoring, the learner and the typed offset per slot
      const sc = E.flow.start('echo', { learner: lr, seed: 'b01', trials: 8, answer: { force: true, mode: 'type' } });
      let spec, seen = 0, learned = 0;
      while ((spec = E.flow.next(sc))) {
        const q = spec.question;
        assert.ok(q.mixed && q.typeLayout === 'each', 'a mixed question');
        const ti = q.slots.findIndex((sl) => sl.mode === 'type');
        assert.ok(ti >= 0 && q.slots.filter((sl) => sl.mode === 'type').length === 1 && q.slots.every((sl) => sl.mode === 'type' || sl.mode === 'tap'));
        const wrongTap = q.slots.findIndex((sl, i) => i !== ti && sl.options.length > 1);
        const typed = q.slots.map((sl, i) => (i === ti ? sl.answer : '')), picks = q.slots.map((sl, i) => (i === ti ? null : i === wrongTap ? sl.options.find((o) => o !== sl.answer) : sl.answer));
        const nt0 = (lr.state.fmt && lr.state.fmt[ck] && lr.state.fmt[ck].nt) || 0;
        const out = E.flow.answer(sc, spec, { mode: 'type', typed, picks });
        const r = out.result;
        assert.ok(r.mixed && r.slots[ti].correct, 'the typed line scores its question');
        assert.equal(r.slots[wrongTap].correct, false, 'a wrong tap scores as a miss');
        assert.equal(r.slots.filter((x) => x.correct).length, q.slots.length - 1);
        const nt1 = (lr.state.fmt && lr.state.fmt[ck] && lr.state.fmt[ck].nt) || 0;
        if (!spec.setting.warmup) { assert.equal(nt1 - nt0, 1, 'the typed offset learns once a trial, from the typed slot'); learned++; }
        seen++;
      }
      assert.ok(seen >= 6 && learned >= 3, seen + ' trials, ' + learned + ' learned');
    } finally { A.uiMixed = false; }
  } },
  { name: 'B-13: condition names in plain words (no "Level difference")', fn(ES, assert) {
    const E = ES.engine, c = E.stage.condOf('crowd', 'tmr', 4);
    assert.equal(c.label, 'Loudness gap');   // M7 fix round, FRESH-12 L2 (the trial header's condition, in a player's words)
  } }
];
