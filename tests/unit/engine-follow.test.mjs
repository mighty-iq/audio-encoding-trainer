// Earshot 1.1 engine follow-ups (brief m4-engine part 1): R7 recorded beds (least-heard stretch per player, about 45 %
// of Far and Echo trials, the record and its counts) and D1 first days (only 'first' packs, packsNeeded). Fixture,
// and the data as built where packs and beds matter. Run: node tests/unit/run.mjs engine-follow
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { buildIndex, checkSpec, randomSetting } from '../sim/solver.mjs';

const T0 = Date.UTC(2026, 0, 5, 17), DAY = 86400000;
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }
const stage = (ES, id) => ES.data.packs[ES.data.manifest.clips[id].pack].stage;

export const tests = [
  { name: 'R7 beds: the least-heard stretch first, counts per half-second over three weeks, a cap that stands in live noise', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine, B = E.items.beds;
    let now = T0;
    const lr = E.learner.create(null, () => now), rng = ES.core.rng('r7');
    const cands = B.candidates(['cafe']);
    if (!cands.length) return;
    const id = cands[0].id, ctx = { learner: lr };
    // a fresh player: any stretch; after hearing one stretch it is avoided while others are unheard
    const a = B.pick(rng.fork('a'), { ctx, kinds: ['cafe'], secs: 4 });
    assert.ok(a && typeof a.offset === 'number');
    B.note(lr, { dur: 4, beds: [{ kind: 'ambience', bed: a.id, offset: a.offset, db: -10 }] }, 1);
    const tot = B.totals(lr, a.id, now), heardBins = tot.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    assert.ok(heardBins.length >= 8 && heardBins.length <= 10, 'a 4-s stretch touches 8–10 half-seconds: ' + heardBins.length);
    for (let s = 0; s < 40; s++) {
      const b = B.pick(rng.fork('b' + s), { ctx, kinds: ['cafe'], secs: 4 });
      if (b.id !== a.id) continue;
      const bins = [Math.floor(b.offset / 0.5)];
      assert.ok(!heardBins.includes(bins[0]), 'a heard stretch is not drawn again while unheard ones exist');
    }
    // the record rolls by calendar week: three weeks later the hearings are gone
    now = T0 + 22 * DAY;
    assert.equal(B.totals(lr, a.id, now).reduce((x, y) => x + y, 0), 0, 'counts older than three weeks drop out');
    // the cap: when every stretch of every candidate has been heard CAP times, no recording plays
    now = T0;
    const one = { learner: E.learner.create(null, () => now) };
    B.candidates(['hum']).forEach((c) => {
      const n = Math.round(ES.data.manifest.clips[c.id].dur / 0.5);
      for (let k = 0; k < B.P.CAP; k++) for (let i = 0; i < n; i += 4) B.note(one.learner, { dur: 2, beds: [{ kind: 'ambience', bed: c.id, offset: i * 0.5, db: 0 }] }, 1);
    });
    assert.equal(B.pick(rng.fork('cap'), { ctx: one, kinds: ['hum'], secs: 3 }), null, 'every stretch heard enough: live noise stands in');
    // a record survives load (v2 learner map)
    const copy = E.learner.create(JSON.parse(JSON.stringify(lr.state)), () => now);
    assert.deepEqual(copy.state.bedx, lr.state.bedx);
  } },
  { name: 'R7 Far and Echo: a recording on about 45 % of trials; flow counts the trial and the with-words replay after a miss', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine;
    let now = T0;
    const lr = E.learner.create(null, () => now);
    lr.state.n = 50; lr.state.d0 = 'x';            // not a first day: every pack in play
    for (const ex of ['far', 'echo']) {
      const sc = E.flow.start(ex, { learner: lr, mode: 'edge', seed: 'r7f:' + ex, trials: 200 });
      let spec, rec = 0, n = 0, before = 0;
      while ((spec = E.flow.next(sc))) {
        const played = E.items.beds.played(spec.audio);
        if (played.length) rec++;
        n++;
        const miss = n % 3 === 0, picks = spec.question.slots.map((sl) => (miss ? sl.options.find((o) => o !== sl.answer) : sl.answer));
        const sumBefore = played.length ? E.items.beds.totals(lr, played[0].id, now).reduce((x, y) => x + y, 0) : 0;
        E.flow.answer(sc, spec, { picks });
        if (played.length) {
          const after = E.items.beds.totals(lr, played[0].id, now).reduce((x, y) => x + y, 0);
          assert.ok(after > sumBefore, 'the stretch is counted');
          before++;
        }
        now += 9000;
      }
      assert.ok(n === 200 && rec >= 60 && rec <= 110, ex + ': recordings on ' + rec + ' of ' + n + ' trials (45 % offered; the cap may take a few)');
    }
  } },
  { name: 'D1 first day: only packs staged first (Far, Crowd, Strange, Seek, Voices); from the second day every pack; packsNeeded', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, P = ES.data.packs;
    let now = T0;
    const lr = E.learner.create(null, () => now);
    assert.equal(E.packs.phase(lr), 'first', 'a new player starts in the first phase');
    const plan = E.planner.session({ learner: lr, log: { sessions: [] }, now, mode: 'edge', minutes: 15, rng: ES.core.rng('d1') });
    assert.equal(plan.phase, 'first');
    assert.ok(plan.sets.length && plan.sets.every((s) => ['far', 'crowd', 'strange', 'seek', 'voices'].includes(s.exId)), plan.sets.map((s) => s.exId).join());
    assert.ok(plan.packs.length && plan.packs.every((p) => P[p].stage === 'first'), 'first-day packs: ' + plan.packs);
    assert.deepEqual(E.packs.runnable(E.exercises, 'first').sort(), ['crowd', 'far', 'seek', 'strange', 'voices']);
    // Conversation (D7) is never planned on a first day; opened from the Exercises list its turns come from its own
    // (later) packs, which packsNeeded names (on the web the 1.1 turns and the web-only 1.2 exchanges, conversation2;
    // the offline file's data has 'conversation' alone: tests/unit/engine-packs), while its party noise stays in the
    // first packs
    const convOwn = Object.keys(P).filter((p) => (P[p].exercises || []).length && P[p].exercises.every((x) => x === 'conversation')).sort();
    assert.ok(convOwn.includes('conversation'), 'Conversation\'s own packs: ' + convOwn.join(','));
    assert.deepEqual(E.packsNeeded(['conversation'], { phase: 'first' }), convOwn);
    assert.deepEqual(E.packsNeeded(['far'], { phase: 'first' }).filter((p) => P[p].stage !== 'first'), [], 'Far needs no later pack on a first day');
    for (const ex of E.exercises) {
      const sc = E.flow.start(ex, { learner: lr, mode: 'edge', seed: 'd1:' + ex, trials: 12 });
      let spec;
      while ((spec = E.flow.next(sc))) {
        const turns = ex === 'conversation' ? new Set(spec.audio.parts.map((p) => p.clip)) : new Set();
        turns.forEach((id) => assert.ok(convOwn.includes(ES.data.manifest.clips[id].pack), 'a turn ' + id + ' in ' + ES.data.manifest.clips[id].pack));
        E.flow.clipsOf(spec).forEach((id) => { if (!turns.has(id)) assert.equal(stage(ES, id), 'first', ex + ' plays ' + id + ' on the first day'); });
        E.flow.answer(sc, spec, { picks: spec.question.slots.map((s) => s.answer) });
        now += 8000;
      }
    }
    // a tutorial on the first day (no flow, no ctx.packs) takes the app learner's phase (a new player: first)
    const t = E.items.far.make(ES.core.rng('tut'), { dials: { dist: 0, rt60: 0, noise: 24 }, focus: 'dist', anchor: true, warmup: true }, { tutorial: true });
    E.flow.clipsOf(t).forEach((id) => assert.equal(stage(ES, id), 'first', 'tutorial clip ' + id));
    assert.equal(lr.state.d0, new Date(T0).toDateString(), 'the first day is stamped');
    assert.equal(E.packs.phase(lr), 'first', 'still the first day');
    now = T0 + DAY;
    assert.equal(E.packs.phase(lr), null, 'the second day plays every pack');
    const plan2 = E.planner.session({ learner: lr, log: { sessions: [] }, now, mode: 'edge', minutes: 15, rng: ES.core.rng('d1b') });
    assert.equal(plan2.phase, 'all');
    const exs = new Set(plan2.sets.map((s) => s.exId));
    // a pack an exercise of the plan reads as its own, or one of its targets (packs.TARGETS: Conversation's beds and
    // natural voices, Far's and Seek's natural voices; fix3-core)
    plan2.packs.forEach((p) => assert.ok(P[p].stage !== 'lab' && (P[p].exercises.some((ex) => exs.has(ex)) || [...exs].some((ex) => ((E.packs.TARGETS || {})[ex] || []).includes(p))), p));
    // later material is drawn from the second day (natural voices, measured rooms, later packs)
    let later = 0;
    const sc2 = E.flow.start('far', { learner: lr, mode: 'edge', seed: 'd1:later', trials: 40, breadth: 1 });
    let sp;
    while ((sp = E.flow.next(sc2))) { if (E.flow.clipsOf(sp).some((id) => stage(ES, id) === 'later')) later++; E.flow.answer(sc2, sp, { picks: sp.question.slots.map((s) => s.answer) }); now += 9000; }
    assert.ok(later > 10, 'Far draws later packs from day 2: ' + later);
    // a 1.0 player (trials before 1.1) never has a first phase
    const old = E.learner.create({ n: 300, dials: {} }, () => now);
    assert.equal(E.packs.phase(old), null);
    // 'lab' asks for every pack staged 'lab' (probe, probe-open, and since M6 probe-weekly), nothing else
    const labPacks = Object.keys(P).filter((n) => P[n].stage === 'lab').sort();
    assert.ok(labPacks.includes('probe') && labPacks.includes('probe-open'), 'lab packs: ' + labPacks);
    assert.deepEqual(E.packsNeeded(['lab']), labPacks);
    assert.ok(E.packsNeeded(['voices'], { phase: null }).includes('cast') && !E.packsNeeded(['voices'], { phase: 'first' }).includes('cast'));
  } },
  { name: 'D4/D5 Voices: who-trials play a line every voice on offer says (the words never name the talker); the cast keeps growing past six', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, V = E.items.voices, cast = V.cast(), man = ES.data.manifest.clips, lines = ES.data.vocab.voicesLines;
    const byText = {};
    for (let s = 0; s < 300; s++) {
      const sp = V.make(ES.core.rng('d5:' + s), { dials: { cast: s % 5, similar: s % 3, snr: 30, length: 0 }, focus: 'cast' }, { met: cast.slice(0, 10), task: 'who', playerSeed: 'p', packs: 'all' });
      const t = man[sp.audio.parts[0].clip].text, line = lines.find((l) => l.id === sp.meta.line);
      assert.ok(line && line.text === t, 'a shared line: ' + t);
      const offer = sp.question.slots[0].options.map((n) => cast.find((v) => V.nameOf(v) === n));
      offer.forEach((v) => assert.ok(line.voices.includes(v), 'every voice on offer says the line'));
      (byText[t] = byText[t] || new Set()).add(sp.meta.voices[0]);
    }
    Object.entries(byText).forEach(([t, vs]) => assert.ok(vs.size >= 6, t + ': said by ' + vs.size + ' targets'));
    assert.equal(V.maxMet(), cast.length);
    // rotation: six met voices, each heard ROTATE.heard times → new voices are met (at most one per set)
    const lr = E.learner.create(null, () => T0); cast.slice(0, 6).forEach((v) => { lr.state.cast[v] = V.ROTATE.heard; });
    let meets = 0;
    for (let s = 0; s < 200; s++) { const sp = V.make(ES.core.rng('rot:' + s), { dials: { cast: 4, similar: 0, snr: 30, length: 0 }, focus: 'cast' }, { learner: lr, playerSeed: 'p', packs: 'all' }); if (sp.meta.task === 'meet') { meets++; assert.ok(!cast.slice(0, 6).includes(sp.meta.newVoice)); } }
    assert.ok(meets > 5 && meets < 45, 'new voices met past six: ' + meets + ' of 200 trials');
    const lr2 = E.learner.create(null, () => T0); cast.slice(0, 6).forEach((v) => { lr2.state.cast[v] = 5; });
    const set = { __flow: true };
    for (let s = 0; s < 100; s++) assert.notEqual(V.make(ES.core.rng('rot2:' + s), { dials: { cast: 4, similar: 0, snr: 30, length: 0 }, focus: 'cast' }, { learner: lr2, set, playerSeed: 'p', packs: 'all' }).meta.task, 'meet', 'no new voice before the known ones are familiar');
  } },
  { name: 'D2/D3: natural read sentences as Strange targets (not the accent family) and measured rooms in Far, both through the solver', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, X = buildIndex(ES), man = ES.data.manifest.clips;
    let nat = 0, meas = 0;
    for (let s = 0; s < 500; s++) {
      const fam = ['fast', 'whisper', 'phone', 'muffled', 'vocoded', 'accent'][s % 6];
      const sp = E.items.strange.make(ES.core.rng('d2:' + s), { dials: { [fam]: s % 7 }, focus: fam }, { breadth: 0.7, playerSeed: 'x', packs: 'all' });
      if (sp.meta.natural) { nat++; assert.notEqual(fam, 'accent'); assert.equal(ES.data.voices[sp.meta.voices[0]].src, 'librivox'); }
      assert.deepEqual(checkSpec(ES, X, sp), [], 'strange ' + s);
      const rng = ES.core.rng('d3:' + s), st = randomSetting(ES, 'far', rng.fork('set'));
      const fr = E.items.far.make(rng.fork('m'), { dials: st.dials, focus: 'dist' }, { breadth: 0.6, playerSeed: 'x', packs: 'all' });
      if (fr.audio.room.ir) { meas++; assert.equal(man[fr.audio.room.ir].kind, 'rir'); assert.equal(fr.meta.measured, fr.audio.room.ir); }
      assert.deepEqual(checkSpec(ES, X, fr), [], 'far ' + s);
    }
    assert.ok(nat > 0.2 * 500 * 5 / 6 * 0.6 && nat < 0.2 * 500 * 5 / 6 * 1.5, 'natural targets on about a fifth of non-accent trials: ' + nat);
    assert.ok(meas > 50, 'measured rooms in Far: ' + meas + ' of 500');
    // never on the first day (their packs are later)
    for (let s = 0; s < 100; s++) {
      const sp = E.items.strange.make(ES.core.rng('d2f:' + s), { dials: { fast: 2 }, focus: 'fast' }, { breadth: 1, playerSeed: 'x', packs: 'first', natural: true });
      assert.ok(!sp.meta.natural);
      const fr = E.items.far.make(ES.core.rng('d3f:' + s), { dials: { dist: 3, rt60: 3, noise: 10 }, focus: 'dist' }, { breadth: 1, playerSeed: 'x', packs: 'first' });
      assert.ok(!fr.audio.room.ir);
    }
  } }
];
// lead's list (2026-12-03): the level dial learns inside held conditions; measured rooms by distance; beds to decode early
tests.push(
  { name: 'B2 runs: in a set that holds a condition step, the level dial that carried the staircase learns (Crowd tmr), the held step at a fraction', fn(ES, assert) {
    const E = ES.engine;
    let now = T0;
    const lr = E.learner.create(null, () => now);
    // (scene: false — 1.2's switches dial caps Crowd's talkers while the place sometimes holds: scene.js talkerCap)
    const sc = E.flow.start('crowd', { learner: lr, mode: 'edge', seed: 'test:crowd:1', trials: 24, scene: false });
    let spec, held = 0;
    while ((spec = E.flow.next(sc))) {
      const pr = spec.meta.decision.primary;
      if (pr) { held++; assert.equal(pr, 'tmr'); assert.notEqual(spec.setting.focus, 'tmr'); }
      const before = JSON.parse(JSON.stringify(lr.state.dials));
      // (learner heldPlan: tmr delivered at its 0 dB limit with its estimate already past it learns nothing there, and the
      // held step learns fully; with the plan's calibration, B-07, plans reach that limit more often)
      const dt = E.dialDef('crowd', 'tmr'), lim = E.limits.hardAt('crowd', 'tmr', spec.setting.dials), pt = lr.post('crowd', dt, spec.meta.ctxKey || 'crowd');
      const atLimit = lim !== null && Math.abs(spec.setting.dials.tmr - lim) < 1e-9 && dt.dir * (pt.m - lim) >= 0;
      const up = E.flow.answer(sc, spec, { picks: spec.question.slots.map((s, i) => (i % 2 ? s.answer : s.options.find((o) => o !== s.answer))) }).update;
      if (pr && up && up.updated.length && atLimit) {
        const k = 'crowd.' + spec.setting.focus, nb = before[k] ? before[k].n : 0;
        assert.deepEqual(up.updated, [spec.setting.focus], 'at the delivery limit only the held step learns');
        assert.ok(Math.abs(lr.state.dials[k].n - nb - 1) < 0.011, 'fully: ' + (lr.state.dials[k].n - nb));
      } else if (pr && up && up.updated.length) {
        assert.equal(up.updated[0], 'tmr', 'the level dial learns first');
        const k = 'crowd.' + spec.setting.focus, nb = before[k] ? before[k].n : 0;
        assert.ok(Math.abs(lr.state.dials[k].n - nb - 0.3) < 0.011, 'the held step learns at 0.3: ' + (lr.state.dials[k].n - nb));
      }
      now += 7000;
    }
    E.flow.end(sc);
    assert.ok(held >= 8, 'trials with a held step: ' + held);
    assert.ok(lr.state.dials['crowd.tmr'] && lr.state.dials['crowd.tmr'].n >= 8, 'tmr learned: ' + JSON.stringify(lr.state.dials['crowd.tmr']));
  } },
  { name: 'D3 measured rooms: the response measured nearest the trial’s distance (among the nearest reverberation step); bedsNeeded lists beds to decode early', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, man = ES.data.manifest.clips, F = E.items.far;
    for (let s = 0; s < 200; s++) {
      const dist = [1, 1.5, 2, 3, 4, 6][s % 6], lvl = s % 9, got = F.measuredRoom(ES.core.rng('mr:' + s), lvl, dist);
      if (!got) continue;
      const rivals = E.items.data.idx().rirs.map((id) => man[id]).filter((c) => dist <= 0.8 * E.items.data.ROOM_LEN[c.room.size] && Math.abs(F.rtLevel(c.rt60) - lvl) === Math.abs(got.L - lvl));
      const d = (c) => Math.abs(Math.log(c.room.dist / dist));
      assert.ok(rivals.every((c) => d(c) >= d(got.c) - 0.011), 'nearest measured distance for ' + dist + ' m: ' + got.c.room.dist);
    }
    const fresh = E.learner.create(null, () => T0), old = E.learner.create({ n: 9, dials: {} }, () => T0);
    const b1 = E.bedsNeeded(['far', 'crowd'], { learner: fresh }), b2 = E.bedsNeeded({ sets: [{ exId: 'echo' }] }, { learner: old, limit: 6 });
    assert.ok(b1.length && b1.every((id) => ES.data.packs[man[id].pack].stage === 'first'), 'first day: first-pack beds ' + b1);
    assert.equal(b2.length, 6); b2.forEach((id) => assert.equal(man[id].kind, 'bed'));
    assert.deepEqual(E.bedsNeeded(['strange', 'repair']), [], 'exercises without recorded beds');
  } }
);
// Lab probes open and space (m6-lab; lead 2026-12-03) and the M4 columns of the trial row
tests.push(
  { name: 'Lab probes open and space map to Crowd (level and spatial dials); space counts only with headphones; Focus plans follow', fn(ES, assert) {
    const E = ES.engine, M = E.controller.PROBE_MAP;
    for (const [id, t] of Object.entries(M)) {
      assert.ok(E.exercises.includes(t.ex), id);
      if (t.dial) assert.ok(E.dials[t.ex].some((d) => d.id === t.dial), id + ' → ' + t.ex + '.' + t.dial);
    }
    assert.deepEqual([M.open.ex, M.open.dial, M.space.ex, M.space.dial, !!M.space.headphones], ['crowd', 'tmr', 'crowd', 'space', true]);
    assert.ok(E.controller.hasTarget({ weakest: 'open' }, false) && E.controller.hasTarget({ weakest: 'space' }, true));
    assert.ok(!E.controller.hasTarget({ weakest: 'space' }, false), 'space without headphones: Focus trains like Edge');
    const lr = E.learner.create(null, () => T0); lr.state.n = 400; lr.state.first = T0 - 20 * DAY;
    E.exercises.forEach((ex) => { lr.state.recent[ex] = [0.7]; });
    const plan = (lab, hp, d) => E.planner.session({ learner: lr, log: { sessions: [] }, now: T0 + d * DAY, mode: 'focus', minutes: 20, rng: ES.core.rng('pf' + d), lab, headphones: hp });
    assert.equal(plan({ weakest: 'space' }, false, 0).effective, 'edge');
    // 1.3 (P5b, P5c): by practice time and sessions; the main exercise has 40 answers like the others, not 60
    let crowd = 0, all = 0, came = 0;
    for (let d = 0; d < 10; d++) { const p = plan({ weakest: 'open' }, false, d); assert.equal(p.effective, 'focus'); came += p.sets.some((s) => s.exId === 'crowd') ? 1 : 0; p.sets.forEach((s) => { const t = s.trials * E.dialMeta[s.exId].secPerTrial; all += t; if (s.exId === 'crowd') crowd += t; }); }
    assert.ok(crowd / all > 0.3 && came >= 7, 'Focus on open: Crowd ' + Math.round(100 * crowd / all) + ' % of the time, in ' + came + ' of 10 sessions');
    const pHp = plan({ weakest: 'space' }, true, 1);
    assert.equal(pHp.effective, 'focus');
  } },
  { name: 'Trial rows carry the M4 columns (answered, options, "not there", set aside, rt, foil sources, typed kinds); v2 rows from before pad', fn(ES, assert) {
    const E = ES.engine, F = E.features;
    assert.deepEqual(F.ROW_V2.slice(-9, -2), ['answered', 'options', 'catch', 'aside', 'rt', 'src', 'kinds']);
    assert.deepEqual(F.ROW_V2.slice(-2), ['rt60', 'drr'], 'the delivered room last (fix-2 task 3)');
    const sp = E.items.far.make(ES.core.rng('row'), { dials: { dist: 2, rt60: 2, noise: 10 }, focus: 'dist' }, { breadth: 0.3 });
    sp.question.mode = 'type';
    const res = E.score(sp, { typed: sp.question.slots.map((s) => s.answer).join(' '), mode: 'type' }); res.rt = 2400;
    const row = F.row(sp, res, T0), at = (k) => row[F.ROW_V2.indexOf(k)];
    assert.equal(row.length, F.ROW_V3.length, 'a 1.2 row: ROW_V2 then the 1.2 columns');
    assert.deepEqual(F.ROW_V3.slice(0, F.ROW_V2.length), F.ROW_V2, 'the 1.1 columns keep their places');
    assert.deepEqual([at('answered'), at('catch'), at('aside'), at('rt')], ['type', 0, 0, 2400]);
    assert.ok(/exact/.test(at('kinds')), at('kinds'));
    const tap = E.score(sp, { picks: sp.question.slots.map((s) => s.options.find((o) => o !== s.answer)) });
    const r2 = F.row(sp, tap, T0);
    assert.ok(r2[F.ROW_V2.indexOf('src')] === null || /pool|neighbour|error|phoneme|masker|context/.test(r2[F.ROW_V2.indexOf('src')]));
    assert.equal(E.migrate.row(row.slice(0, F.ROW_V2.length - 9)).length, F.ROW_V2.length, 'an earlier v2 row pads');
  } }
);
// fix-1 (2026-12-03): Seek Trace follow-ups (requests 18:53 and 19:15 UTC, m6-seek) and the typed scorer reading
// data/phon.js by its published names (19:17 UTC, m6-stimuli)
tests.push(
  { name: 'D8 Seek Trace: the learner keeps state.trace on reload (junk dropped; kept as stored before items/seek.js loads); a Seek slot is budgeted 40 s', fn(ES, assert) {
    const E = ES.engine, TR = E.items.seek.trace, now = T0;
    const lr = E.learner.create(null, () => now);
    assert.deepEqual(lr.state.trace, {}, 'a fresh learner has an empty trace map');
    const st = TR.fresh(); st.at = T0; st.n = 5; st.fin = 3; st.ceil = 5; st.weeks = { on: true, goal: 120, since: '2026-01-05' };
    TR.save(lr, st);
    const saved = JSON.parse(JSON.stringify(lr.state)), back = E.learner.create(saved, () => now);
    assert.deepEqual(JSON.parse(JSON.stringify(TR.load(back))), JSON.parse(JSON.stringify(TR.clean(st))), 'the ratchet record survives a reload');
    assert.equal(back.state.trace.seek.weeks.goal, 120, 'Seek weeks stay on with their goal');
    const junk = E.learner.create(Object.assign({}, saved, { trace: { seek: { v: 9, at: 3 }, other: 'x' } }), () => now);
    assert.deepEqual(junk.state.trace, {}, 'a record that is not v1 is dropped, never the learner');
    const early = loadEngine({ files: ENGINE_FILES.filter((f) => !f.includes('items/seek.js')) }).engine.learner.create(saved, () => now);
    assert.equal(early.state.trace.seek && early.state.trace.seek.ceil, 5, 'before the Seek file loads, a v1 record is kept as stored');
    // 1.3 P5c: 45 s until 1.2.1; R22 §2.3 counts 40
    assert.equal(E.dialMeta.seek.secPerTrial, 40, 'about four Trace boards and two Search scenes in six slots: 40 s a slot');
  } },
  { name: 'D8 Seek plateau: only the Search part of a Seek set counts (n − trace.b), trace-only sets are left out, so a stall of Trace boards never calls a Search plateau', fn(ES, assert) {
    const E = ES.engine, P = E.plateau;
    const set = (i, trace) => Object.assign({ ex: 'seek', n: 6, correct: 4, acc: 0.7, idx: 0, focus: 'snr', foci: { snr: 2 }, end: { snr: 5 }, avg: { snr: 5 }, warmups: 0 }, trace ? { trace } : {});
    const logOf = (trace) => ({ sessions: Array.from({ length: 14 }, (_, i) => ({ id: 's' + i, start: T0 + i * DAY, end: T0 + i * DAY + 600000, answered: 6, sets: [set(i, trace)] })) });
    const mixed = logOf({ b: 4, f: 3 }), traceOnly = logOf({ b: 6, f: 5 }), search = logOf(null);
    assert.deepEqual(P.sessionsWith(mixed, 'seek').map((x) => x.trials).slice(0, 3), [2, 2, 2], 'four boards of six slots: two Search trials a set');
    assert.equal(P.sessionsWith(traceOnly, 'seek').length, 0, 'a set of Trace boards only is no Search session');
    assert.deepEqual(P.sessionsWith(search, 'seek').map((x) => x.trials).slice(0, 2), [6, 6], 'a Search-only set counts all its trials');
    const chk = (log) => P.check('seek', { learner: E.learner.create(null, () => T0 + 15 * DAY), log, now: T0 + 15 * DAY, mode: 'edge', lab: null });
    assert.ok(chk(search), 'sensitivity: the same flat Search values without Trace boards make a plateau');
    assert.equal(chk(mixed), null, 'two Search trials a set stay under the window’s trial minimum');
    assert.equal(chk(traceOnly), null, 'Trace boards never make a Search plateau');
  } },
  { name: 'A4 typed scorer: data/phon.js read by its published names (real, hom) and the shape first requested (words, homo)', fn(ES0, assert) {
    const ES = real() || ES0, T = ES.engine.typed, saved = ES.data.phon;
    try {
      ES.data.phon = { v: 1, real: ['kit', 'malt'], hom: { tail: ['tale'] } };
      assert.equal(T.typed('kit', { answer: 'kite' }).kind, 'other-real-word', 'a real word from phon.real is a mishearing');
      assert.equal(T.typed('tale', { answer: 'tail' }).kind, 'homophone', 'phon.hom: same-sounding spellings count');
      ES.data.phon = { v: 1, words: ['malt'], homo: { tail: ['tale'] } };
      assert.equal(T.typed('malt', { answer: 'salt' }).kind, 'other-real-word', 'the first-requested names still read');
      assert.equal(T.typed('tale', { answer: 'tail' }).kind, 'homophone');
    } finally { ES.data.phon = saved; }
  } }
);
