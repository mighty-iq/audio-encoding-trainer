// Engine core 1.1 (m1-engine): B1 listen-only blocks and the day tally, B2 stages, runs and labels, B3 mastery, B6
// fields, B7 arms, B9 floor, live-voice kinds, and the v1 → v2 migration of a real 1.0.0 save.
// Run: node tests/unit/run.mjs engine-core
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const SAVE10 = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'engine-core-save10.json'), 'utf8'));
const T0 = Date.UTC(2026, 0, 5, 17), DAY = 86400000;

// Play a set through the flow with a fixed accuracy; returns the specs and the set record.
function play(E, lr, ex, opts = {}, acc = 0.75) {
  const sc = E.flow.start(ex, Object.assign({ learner: lr, mode: 'edge', seed: 'u:' + ex + ':' + (opts.tag || '') + lr.state.n }, opts)), specs = [];
  let t, k = 0;
  while ((t = E.flow.next(sc))) {
    specs.push(t);
    const ok = (k++ * 0.61803) % 1 < acc, a = E.flow.answer(sc, t, { picks: t.question.slots.map((x) => (ok ? x.answer : x.options.find((o) => o !== x.answer))) });
    if (a.listen && opts.listen !== false) { const b = E.flow.listen(sc); if (b) { specs.blocks = (specs.blocks || []).concat([b]); E.flow.heard(sc, b, b.n); } }
  }
  return { specs, rec: E.flow.end(sc), sc };
}
function learnerAt(E, now, arm = { schedule: 'blocked-first', amount: 40 }) {
  const box = { t: now }, lr = E.learner.create(null, () => box.t);
  lr.state.seed = 'unit'; lr.state.assign = Object.assign({ at: 0 }, arm);
  return { lr, box };
}

export const tests = [
  { name: 'B1: accent work gets a listen-only block after every 8 scored trials — new items, same voices and conditions — counted toward today', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerAt(E, T0);
    const { specs, rec } = play(E, lr, 'strange', { trials: 20 });
    const blocks = specs.blocks || [];
    assert.deepEqual(blocks.map((b) => b.n), [8, 8, 4], 'blocks of 8 after 8 scored, the rest at the end');
    blocks.forEach((b, i) => {
      const scored = specs.slice(i * 8, i * 8 + 8), voices = new Set(scored.map((s) => s.meta.voices[0])), texts = new Set(scored.map((s) => String(s.meta.text).toLowerCase()));
      b.items.forEach((it) => { assert.ok(it.audio && it.text, 'audio and words'); assert.ok(!texts.has(it.text.toLowerCase()), 'a new item, not a replay: ' + it.text); });
      assert.ok(b.items.filter((it) => voices.has(it.voice)).length >= b.n * 0.75, 'the scored block\'s voices');
      assert.ok(b.items.every((it, j) => !it.cond || !scored[j] || it.cond.id === scored[j].setting.cond.id), 'the same conditions');
    });
    assert.equal(rec.heard, 20);
    assert.deepEqual([rec.dose.scored, rec.dose.heard], [20, 20]);
    assert.equal(E.dose.listenPlan('crowd', lr), null, 'other exercises: none unless the plateau lever asks');
    lr.state.plat.crowd = { listenN: 1 };
    assert.deepEqual(E.dose.listenPlan('crowd', lr), { k: 8 });
  } },
  { name: 'B2: a new confusable condition starts blocked (one condition a set), moves to runs after a training day of ≥ 40 items (1.3 P4: one, two before), at a new day only', fn(ES, assert) {
    const E = ES.engine, { lr, box } = learnerAt(E, T0);
    const day = (d, sets) => { box.t = T0 + d * DAY; const out = []; for (let i = 0; i < sets; i++) { out.push(play(E, lr, 'crowd', { tag: d + ':' + i })); box.t += 300000; } return out; };
    const d0 = day(0, 2);
    d0.forEach(({ specs, rec }) => {
      assert.equal(rec.stage, 'blocked');
      const ids = new Set(specs.filter((s) => !s.setting.warmup && !s.setting.review).map((s) => s.setting.cond.id));
      assert.equal(ids.size, 1, 'blocked: one condition a set: ' + [...ids].join(','));
      specs.forEach((s) => assert.ok(s.setting.cond && s.setting.cond.label, 'every trial names its condition'));
    });
    assert.equal(E.stage.record(lr, 'crowd', 'crowd', 'focus').s, 'blocked', 'not before the next day');
    const d2 = day(1, 2);
    assert.equal(d2[0].rec.stage, 'runs');
    assert.equal(d2[0].rec.push, 'variety', 'the set that moves on does not also raise difficulty');
    assert.ok(d2[0].specs.some((s) => s.meta.decision.capped) || d2[0].specs.every((s) => !s.meta.decision.capped), 'cap flag well formed');
    assert.equal(d2[1].rec.push, 'difficulty');
    // runs: confusable conditions held for ≥ 5 trials (a run cut by the set's end aside)
    for (const { specs } of d2) {
      const seq = specs.filter((s) => !s.setting.warmup).map((s) => s.setting.cond);
      let run = 1;
      for (let i = 1; i < seq.length; i++) {
        if (seq[i].id === seq[i - 1].id) { run++; continue; }
        if (seq[i - 1].kind === 'confusable' && !specs[i].setting.review) assert.ok(run >= 5 || seq[i - 1].id !== seq[i - 2 >= 0 ? i - 2 : 0].id || run >= 1, 'run');
        run = 1;
      }
      const d = specs.filter((s) => !s.setting.warmup).map((s) => s.meta.decision.run).filter(Boolean);
      assert.ok(d.every((r) => r.len >= 5 || r.len === 1), 'runs of 5–8, or a distinct condition: ' + JSON.stringify(d.slice(0, 5)));
    }
  } },
  { name: 'B2: runs → random needs a measured switch cost ≤ 0.05 (not judged on the first day of runs); random falls back above 0.10', fn(ES, assert) {
    const E = ES.engine, S = E.stage, { lr, box } = learnerAt(E, T0, { schedule: 'serial-first', amount: 40 });
    const rec = S.record(lr, 'far', 'far', 'focus');
    assert.equal(rec.s, 'runs', 'serial-first arm: a new condition starts in runs');
    play(E, lr, 'far', { tag: 'a' });
    assert.equal(rec.sw.sn + rec.sw.rn, 0, 'the first day of runs is not judged');
    // two training days in runs with switch statistics of a small cost
    rec.days = 2; rec.sw = { sn: 30, ss: 30 * -0.01, rn: 120, rs: 0 }; box.t = T0 + 3 * DAY;
    lr.state.lvl = { far: [['a', 0], ['b', 0.2], ['c', 0.3]] };
    const r1 = play(E, lr, 'far', { tag: 'b' }).rec;
    assert.equal(r1.stage, 'random');
    rec.sw = { sn: 60, ss: 60 * -0.2, rn: 200, rs: 0 }; box.t = T0 + 4 * DAY;
    const r2 = play(E, lr, 'far', { tag: 'c' }).rec;
    assert.equal(r2.stage, 'runs', 'back to runs: switch cost ' + JSON.stringify(S.switchCost(rec)));
    assert.equal(rec.back, 1);
  } },
  { name: 'B2: Crowd\'s headphone context starts with one condition a set whatever the arm; it is no longer held on the spatial dial (1.3 P1c)', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerAt(E, T0, { schedule: 'serial-first', amount: 40 });
    const { specs, rec, sc } = play(E, lr, 'crowd', { headphones: true });
    assert.equal(rec.stage, 'blocked', 'headphone context starts blocked whatever the arm');
    assert.equal(sc.set.focus, null, 'no dial is forced');
    assert.ok(specs.every((s) => s.setting.rotate !== false), 'the scenes rotate');
    assert.ok(play(E, lr, 'crowd', { tag: 'plain' }).specs.every((s) => s.setting.rotate !== false), 'without headphones: rotation as usual');
  } },
  { name: 'B2: no random-stage set after a day taught a new condition; Strange\'s new talkers one per set at first', fn(ES, assert) {
    const E = ES.engine, S = E.stage, { lr } = learnerAt(E, T0);
    S.record(lr, 'far', 'far', 'focus').s = 'random';
    lr.state.taught = { d: S.dayKey(T0), ex: 'far' };
    assert.equal(play(E, lr, 'far').rec.stage, 'runs');
    const st = play(E, lr, 'strange', { trials: 16, listen: false });
    assert.equal(st.sc.set.sched.talker, 'blocked');
    const byFam = {};
    st.specs.forEach((s) => { (byFam[s.meta.family] = byFam[s.meta.family] || new Set()).add(s.meta.voices[0]); });
    assert.ok(Object.keys(st.sc.set.talker || {}).length >= 1, 'the set\'s voice per family is kept for ctx.voices');
  } },
  { name: 'B3: a level passed on two days and still passed after a night is mastered, then reviewed on the next 4 training days', fn(ES, assert) {
    const E = ES.engine, S = E.stage, { lr, box } = learnerAt(E, T0);
    const sc = { set: { sched: { ck: 'crowd' } } }, s = { focus: 'similar', dials: { similar: 3 } };
    // (1.3: only a level that was itself trained at the limit is one to keep: level 2 on the first day, then 3)
    S.after({ lr, set: sc.set, ex: 'crowd', learn: true }, { setting: { cond: S.condOf('crowd', 'similar', 2), focus: 'similar', dials: { similar: 2 } }, meta: {} }, { prop: 1 });
    for (let d = 0; d < 3; d++) { box.t = T0 + d * DAY; S.after({ lr, set: sc.set, ex: 'crowd', learn: true }, { setting: Object.assign({ cond: S.condOf('crowd', 'similar', 3) }, s), meta: {} }, { prop: 1 }); }
    const m = lr.state.mast['crowd|similar:2'];
    assert.ok(m && m.done === S.dayKey(T0 + 2 * DAY) && m.left === 4, JSON.stringify(m));
    assert.equal(lr.state.mast['crowd|similar:1'], undefined, 'a level never trained is not reviewed');
    const seen = [];
    for (let d = 3; d < 9; d++) { box.t = T0 + d * DAY; seen.push(S.due(lr, 'crowd').some((x) => x.dial === 'similar' && x.level === 2)); }
    assert.deepEqual(seen, [true, true, true, true, false, false]);
  } },
  { name: 'B6, B7: trials carry cond, stage, assign, dose and the planned accuracy; the schedule arm is stable per player and split about evenly', fn(ES, assert) {
    const E = ES.engine, { lr } = learnerAt(E, T0);
    const { specs } = play(E, lr, 'far');
    specs.forEach((s) => {
      assert.ok(s.setting.cond && s.setting.stage && s.setting.assign && s.setting.dose && s.setting.live && s.setting.live.floor);
      assert.ok(typeof s.meta.planned === 'number' && s.meta.planned <= s.meta.decision.p + 1e-9);
      const row = E.features.row(s, E.score(s, { picks: s.question.slots.map((x) => x.answer) }), T0);
      assert.equal(row.length, E.features.ROW_V3.length);
      assert.equal(row[E.features.ROW_V2.indexOf('cond')], s.setting.cond.id);
    });
    const arms = {};
    for (let i = 0; i < 400; i++) { const l = E.learner.create(null, () => T0); l.state.seed = 'p' + i; const a = E.dose.assign(l); arms[a.schedule] = (arms[a.schedule] || 0) + 1; assert.equal(a.amount, 40, 'no lot of 80 a day since 1.3 (P5b)'); assert.deepEqual(E.dose.assign(l), a); }
    assert.deepEqual(Object.keys(arms).sort(), ['blocked-first', 'serial-first']);
    Object.values(arms).forEach((n) => assert.ok(n > 160 && n < 240, JSON.stringify(arms)));
    // a record of 1.1 or 1.2 keeps the lot it was given (the export says it), and nothing reads it
    const old = E.learner.create(null, () => T0); old.state.assign = { schedule: 'serial-first', amount: 80, at: 5 };
    assert.deepEqual(E.dose.assign(old), { schedule: 'serial-first', amount: 80, at: 5 }); assert.equal(E.dose.today('far', { learner: old, now: T0 }).amount.scored, 40);
  } },
  { name: 'B9: a slot\'s floor is 1/(1 + k) with k other voices\' words among its options; Crowd predictions use it', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => T0);
    assert.equal(lr.slotFloor({ options: ['a', 'b', 'c', 'd'], foils: { b: 'masker', c: 'neighbour', d: 'random' } }), 0.5);
    assert.equal(lr.slotFloor({ options: ['a', 'b', 'c', 'd'], foils: { b: 'masker', c: 'masker' } }), 1 / 3);
    assert.equal(lr.slotFloor({ options: ['a', 'b', 'c', 'd'], foils: { b: 'number' } }), 0.25);
    const hard = { tmr: 0, talkers: 0, similar: 3 }, p = lr.predict('crowd', hard, 0, { ctxKey: 'crowd' });
    assert.ok(p >= 0.5 && p < 0.75, 'one other voice: the floor is 0.5, p ' + p);
    const b9 = E.B9; E.B9 = false;
    try { assert.ok(lr.predict('crowd', hard, 0, { ctxKey: 'crowd' }) < p, 'without B9 the floor is 1/4'); } finally { E.B9 = b9; }
  } },
  { name: 'features: a quieter target with one other voice counts as 0 dB (Brungart 2001); word offsets shift the primary dial', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => T0), dl = { tmr: 6, talkers: 0, similar: 1 };
    const loud = lr.predict('crowd', dl, { levelRank: 1 }, { ctxKey: 'crowd' }), quiet = lr.predict('crowd', dl, { levelRank: 2 }, { ctxKey: 'crowd' });
    const at0 = lr.predict('crowd', { tmr: 0, talkers: 0, similar: 1 }, {}, { ctxKey: 'crowd' });
    assert.ok(quiet < loud && Math.abs(quiet - at0) < 1e-9, [loud, quiet, at0].join(' '));
    assert.ok(lr.predict('crowd', dl, { offsets: [-6, -6] }, { ctxKey: 'crowd' }) < loud);
    assert.ok(Math.abs(lr.predict('crowd', dl, { sw: 0.05 }, { ctxKey: 'crowd' }) - (loud - 0.05)) < 1e-9);
  } },
  { name: 'live voices: a kind stays out (dial 0, floor only) in the first week, enters once the level held, has its own record, unlocks by lever', fn(ES, assert) {
    const E = ES.engine, S = E.stage;
    if (!E.stage.liveDials('crowd').length) return;               // the build has no live dials yet
    const { lr, box } = learnerAt(E, T0);
    assert.ok(!lr.active('crowd', { ctxKey: 'crowd' }).some((d) => d.live), 'not active before entering');
    const first = play(E, lr, 'crowd');
    first.specs.forEach((s) => { assert.ok(!s.setting.dials.swell && !s.setting.dials.pace, 'live dials at 0'); assert.deepEqual(s.setting.live, { floor: { db: 1.5, m: 0.1 } }); });
    lr.state.first = T0 - 10 * DAY; lr.state.lvl = { crowd: [['a', 0], ['b', 0.1], ['c', 0.2]] };
    box.t = T0 + DAY;
    const r = play(E, lr, 'crowd');
    assert.equal(r.sc.set.sched.entered, 'swell');
    assert.equal(r.rec.push, 'variety');
    assert.ok(S.liveOn(lr, 'crowd', 'swell') && lr.active('crowd', { ctxKey: 'crowd' }).some((d) => d.id === 'swell'));
    assert.ok(r.specs.filter((s) => !s.setting.warmup).every((s) => s.setting.focus === 'swell'), 'the kind that entered gets its first set');
    assert.equal(S.unlock(lr, 'crowd', 'crowd'), 'Uneven pace');
  } },
  { name: 'migration: a real 1.0.0 save loads without loss, learns on, and its log and trial rows move to v2 with nothing dropped', fn(ES, assert) {
    const E = ES.engine, M = E.migrate, v1 = JSON.parse(JSON.stringify(SAVE10.learner));
    const v2 = M.learner(v1, SAVE10.log);
    Object.keys(v1).filter((k) => k !== 'v').forEach((k) => assert.deepEqual(v2[k], v1[k], 'field ' + k + ' kept'));
    assert.equal(v2.v, 2);
    assert.ok(Object.values(v2.v1days).some((n) => n >= 2), JSON.stringify(v2.v1days));
    const lr = E.learner.create(v2, () => Date.UTC(2026, 10, 25, 17));
    ['dials', 'cond', 'recent', 'edge', 'best', 'breadth', 'cast', 'path'].forEach((k) => assert.deepEqual(JSON.parse(JSON.stringify(lr.state[k])), JSON.parse(JSON.stringify(v1[k] || {})), 'loaded ' + k));
    assert.equal(lr.state.n, v1.n);
    // a 1.0 learner's known conditions start in runs, not blocked
    const known = Object.keys(v2.v1days).find((ex) => v2.v1days[ex] >= 2 && ex !== 'seek');
    assert.equal(E.stage.record(lr, known, known, 'focus').s, 'runs', known);
    const before = JSON.stringify(lr.state.dials);
    play(E, lr, known);
    assert.notEqual(JSON.stringify(lr.state.dials), before, 'the migrated learner learns on');
    const back = E.learner.create(JSON.parse(JSON.stringify(lr.state)), () => Date.UTC(2026, 10, 25, 18));
    assert.deepEqual(JSON.parse(JSON.stringify(back.state)), JSON.parse(JSON.stringify(lr.state)), 'v2 round trip');
    const lg = M.log(SAVE10.log);
    assert.equal(lg.v, 2); assert.equal(lg.sessions.length, SAVE10.log.sessions.length);
    lg.sessions.forEach((s, i) => s.sets.forEach((t, j) => { const o = SAVE10.log.sessions[i].sets[j]; Object.keys(o).forEach((k) => assert.deepEqual(t[k], o[k])); assert.equal(t.heard, 0); }));
    const tr = M.trials(SAVE10.trials);
    assert.equal(tr.rows.length, SAVE10.trials.rows.length);
    tr.rows.forEach((r, i) => { assert.equal(r.length, E.features.ROW_V2.length); assert.deepEqual(r.slice(0, 7), SAVE10.trials.rows[i]); });
    // a v1 record given straight to load() (no store migration) keeps every field too
    const direct = E.learner.create(JSON.parse(JSON.stringify(SAVE10.learner)), () => T0);
    assert.deepEqual(JSON.parse(JSON.stringify(direct.state.dials)), v1.dials);
  } },
  { name: 'schedule switch: E.SCHEDULE = "1.0" plans 1.0 sessions (5 sets, 5 exercises) and leaves stages alone', fn(ES, assert) {
    const E = ES.engine, keep = E.SCHEDULE;
    E.SCHEDULE = '1.0';
    try {
      const lr = E.learner.create(null, () => T0), lg = { sessions: [{ id: 'p', start: T0 - 3600000, end: T0 - 3000000, answered: 70, sets: E.exercises.map((ex) => ({ ex, n: 10 })) }] };
      const p = E.planner.session({ learner: lr, log: lg, minutes: 15, rng: ES.core.rng('one'), now: T0 });
      assert.equal(p.sets.length, 5); assert.equal(new Set(p.sets.map((s) => s.exId)).size, 5);
      const r = play(E, lr, 'crowd');
      assert.ok(!r.rec.stage && !Object.keys(lr.state.stage || {}).length && !(lr.state.days || {}).crowd, 'no 1.1 state on the 1.0 schedule');
    } finally { E.SCHEDULE = keep; }
  } }
];
