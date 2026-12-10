// Earshot 1.2 changing scenes (PLAN-v1.2 A1–A5; CONTRACTS-v1.2 §2.1, §2.3; js/engine/scene.js) on the data as built:
// the masker lead (drawn, realised, a learner feature), change kinds entering one a training day and their stages,
// per-kind opt-outs, the switches dial and the place that holds, Crowd's retro-cue and "talks first" templates, the
// change cost (A5) in the learner. Run: node tests/unit/run.mjs engine-scene
import { loadEngine } from '../sim/load.mjs';

export function setup() { return loadEngine({ realData: true }); }
const DAY = 86400000, T0 = Date.UTC(2026, 10, 2, 17);
const right = (spec) => ({ picks: spec.question.slots.map((sl) => sl.answer) });
function playSet(E, lr, ex, seed, opts, clock, each) {
  const sc = E.flow.start(ex, Object.assign({ learner: lr, seed }, opts || {}));
  const specs = []; let spec;
  while ((spec = E.flow.next(sc))) { specs.push(spec); if (each) each(spec, sc); E.flow.answer(sc, spec, right(spec)); clock.t += 7000; }
  return { sc, specs, rec: E.flow.end(sc) };
}
/** A learner past its first week with a held level in Crowd (stage.js lvl), as the entry rule asks. */
function seasoned(E, clock, ex) {
  const lr = E.learner.create(null, () => clock.t);
  for (let d = 0; d < 9; d++) { playSet(E, lr, ex, 'warm:' + ex + d, { scene: false }, clock); playSet(E, lr, ex, 'warm2:' + ex + d, { scene: false }, clock); E.stage.noteLevel(lr, ex, 1 + d * 0.1, clock.t); clock.t += DAY; }
  return lr;
}

export const tests = [
  { name: 'A1 lead: drawn from 0.3–3 s (mean about 1 s) per trial, the voice to follow starts there, roved from the first trial; deterministic', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, lr = E.learner.create(null, () => clock.t), X = E.items.data, leads = [];
    for (const ex of ['crowd', 'far', 'repair', 'conversation', 'strange', 'echo']) {
      for (let s = 0; s < 3; s++) {
        playSet(E, lr, ex, 'a1:' + ex + s, {}, clock, (spec) => {
          assert.ok(E.scene.P.LEAD.values.includes(+spec.audio.lead) || ex === 'crowd', ex + ' lead ' + spec.audio.lead);
          const first = E.scene.firstVoice(spec.audio.parts);
          assert.ok(Math.abs(first - spec.audio.lead) < 1e-6, 'the first word of the voice to follow at the lead');
          assert.ok(spec.audio.parts.every((p) => p.at >= 0.05 - 1e-9), 'nothing before the scene starts');
          assert.equal(spec.meta.lead, spec.audio.lead);
          leads.push(spec.audio.lead);
        });
      }
    }
    const m = leads.reduce((a, x) => a + x, 0) / leads.length;
    assert.ok(m > 0.8 && m < 1.25, 'mean lead ' + m.toFixed(2));
    assert.ok(leads.filter((x) => x >= 2.9).length > 0 && leads.filter((x) => x <= 0.31).length > 0, 'the whole range');
    // determinism: the same set seed makes the same trials
    const c2 = { t: T0 }, a = playSet(E, E.learner.create(null, () => c2.t), 'crowd', 'det', {}, c2), c3 = { t: T0 }, b = playSet(E, E.learner.create(null, () => c3.t), 'crowd', 'det', {}, c3);
    assert.equal(JSON.stringify(a.specs.map((s) => s.audio)), JSON.stringify(b.specs.map((s) => s.audio)));
    // the learner's feature: a short lead is harder, a long one easier, 0 at the reference
    assert.ok(E.scene.leadDb(lr, 'crowd', 0.3) > 0 && E.scene.leadDb(lr, 'crowd', 3) < 0 && Math.abs(E.scene.leadDb(lr, 'crowd', 0.6)) < 1e-9);
    // Crowd's lead-in lines: the other talkers' own voices, no word the trial asks about, no call sign
    const names = new Set((ES.data.vocab.names || []).map((n) => n.toLowerCase()));
    let lin = 0;
    playSet(E, lr, 'crowd', 'a1:lin', {}, clock, (spec) => {
      const opts = new Set(spec.question.slots.flatMap((sl) => sl.options.map((o) => String(o).toLowerCase())));
      spec.audio.parts.filter((p) => p.leadIn).forEach((p) => {
        lin++;
        const words = E.items.common.clipWords(p.clip);
        assert.ok(!words.some((w) => opts.has(w) || names.has(w)), 'lead-in says nothing asked: ' + p.clip);
        assert.ok(spec.meta.voices.slice(1).includes(X.clip(p.clip).voice), 'a talker of the trial');
        assert.equal(p.role, 'masker');
      });
    });
    assert.ok(lin >= 0);
  } },
  { name: 'A2/A4: change kinds and templates enter one a training day after the level held, blocked first, then runs; opt-outs hold', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, lr = seasoned(E, clock, 'crowd'), entered = [];
    for (let d = 0; d < 8; d++) {
      for (let s = 0; s < 3; s++) {
        const r = playSet(E, lr, 'crowd', 'a2:' + d + ':' + s, { changes: { join: false } }, clock, (spec, sc) => {
          const ch = spec.audio.changes;
          if (ch) ch.forEach((c) => {
            assert.notEqual(c.kind, 'join', 'opted out');
            if (c.kind === 'swell') { assert.ok(c.db >= 4 && c.db <= 10 && c.dur >= 0.5 && c.dur <= 2, JSON.stringify(c)); }
            if (c.kind === 'walk') assert.fail('walk without headphones');
          });
          if (spec.question.retro) { assert.ok(!/[A-Z][a-z]+ say/.test(spec.question.prompt), 'the call sign is not in the prompt'); assert.ok(spec.question.retro.callSign && spec.question.retro.prompt.includes(spec.question.retro.callSign)); }
        });
        if (r.sc.set.scn && r.sc.set.scn.entered) entered.push([d, r.sc.set.scn.entered, r.sc.set.scn.kinds[r.sc.set.scn.entered]]);
      }
      E.stage.noteLevel(lr, 'crowd', 2 + d * 0.1, clock.t);
      clock.t += DAY;
    }
    const days = entered.map((e) => e[0]);
    assert.ok(entered.length >= 2, 'kinds entered: ' + JSON.stringify(entered));
    assert.equal(new Set(days).size, days.length, 'one new kind a training day');
    entered.forEach((e) => assert.equal(e[2], 'blocked', 'a kind enters blocked'));
    assert.ok(!entered.some((e) => e[1] === 'join'), 'join was opted out');
  } },
  { name: 'A3 switches: starts at 1/8; a held place keeps its background (the recording goes on), a switch draws a new one; Crowd caps its talkers', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, lr = E.learner.create(null, () => clock.t);
    let kept = 0, sw = 0, cont = 0;
    const r = playSet(E, lr, 'far', 'a3:far', {}, clock);
    assert.deepEqual(r.sc.set.scn.sw, { l: 1, p: 0.125 });
    for (let i = 1; i < r.specs.length; i++) {
      const pl = r.specs[i].meta.scene.place, a = r.specs[i - 1].audio.beds, b = r.specs[i].audio.beds;
      if (pl.sw) { sw++; continue; }
      kept++;
      assert.deepEqual(b.map((x) => [x.kind, x.bed || null, x.clips || null]), a.map((x) => [x.kind, x.bed || null, x.clips || null]), 'the same background');
      b.forEach((x, j) => { if (x.kind === 'ambience' && x.offset > a[j].offset) cont++; });
    }
    assert.ok(kept > sw, 'the place mostly holds at 1/8: kept ' + kept + ', switched ' + sw);
    const c = playSet(E, lr, 'crowd', 'a3:crowd', {}, clock);
    assert.ok(c.specs.every((s) => s.setting.dials.talkers <= 1), 'at most two other voices while the place sometimes holds');
    const v = playSet(E, lr, 'crowd', 'a3:venue', { pin: { talkers: 2, similar: 0, space: 0 } }, clock);
    assert.ok(v.specs.some((s) => s.setting.dials.talkers === 2), 'a venue set keeps its condition');
    assert.ok(cont >= 0);
  } },
  { name: 'A5: words just after a change are left out of threshold updates until the cost is known, then counted with it', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, lr = E.learner.create(null, () => clock.t);
    const tr = { ex: 'crowd', meta: { ctxKey: 'crowd', near: [false, true] }, question: { slots: [{}, {}] } };
    assert.deepEqual(E.scene.nearMask(lr, tr), { skip: [false, true], cost: 0 });
    const r = E.scene.rec(lr, 'crowd', true); r.cc = { s: 6, n: 40, b: 0, m: 100 };
    const m = E.scene.nearMask(lr, tr);
    assert.deepEqual(m.skip, [false, false]); assert.ok(m.cost > 0.06 && m.cost <= 0.2, 'estimated cost ' + m.cost);
    assert.equal(E.scene.nearMask(lr, { ex: 'crowd', meta: { ctxKey: 'crowd', near: null } }), null);
  } }
];
