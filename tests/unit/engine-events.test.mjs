// Earshot 1.2 sudden events, engine side, end to end (CONTRACTS-v1.2 §2.2–§2.3; PLAN-v1.2 B3–B5, B10; brief
// docs/dev/briefs/v1.2/engine12.md task 2): a Crowd trial with an event, made from a seed by the real flow, controller
// and generator on the data as built; rendered through ES.audio.render in Node (synthetic clips on the manifest's word
// times stand in for the MP3s); annotated from the render report; answered; scored with its tags; the learner leaves
// its thresholds alone; the trial row carries the event and the tags. Also: the set plan (rates, first trials, off by
// default), the timing rules on many trials, the ladder's moves. Run: node tests/unit/run.mjs engine-events
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SR, speechlike } from './audio-helpers.mjs';
import { ENGINE_FILES } from '../sim/load.mjs';

const DATA = ['data/voices.js', 'data/vocab.js', 'data/manifest.js', 'data/packs.js', 'data/phon.js'];
export async function setup(env) {
  const { scriptList } = await import(pathToFileURL(path.join(env.ROOT, 'tools', 'build-index.mjs')).href);
  const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')), DATA, ENGINE_FILES);
  const { ES, errors } = env.spawn({ scripts });
  if (errors.length) throw errors[0].error;
  return ES;
}
// harmonic bursts on the clip's word times (else speech-like sound); recorded beds: pink noise
function clipFor(D, c, id) {
  const dur = Math.max(0.5, +c.dur || 2), n = Math.round(dur * SR);
  if (c.kind === 'bed') return D.scale(D.pink(n, D.rng('bed:' + id)), 0.05);
  if (c.kind === 'rir') { const x = new Float32Array(Math.round(0.4 * SR)), r = D.rng('ir:' + id); x[0] = 1; for (let i = 1; i < x.length; i++) x[i] = (r.next() - 0.5) * Math.exp(-i / (0.06 * SR)) * 0.2; return x; }
  if (!c.wt || !c.wt.length) return speechlike(D, dur, 120 + (id.length % 7) * 15, id.length);
  const x = new Float32Array(n), f0 = 100 + (id.length % 9) * 14, R = Math.round(0.008 * SR);
  c.wt.forEach(([a, b], k) => {
    const ia = Math.round(a * SR), ib = Math.min(n, Math.round(b * SR));
    for (let i = ia; i < ib; i++) { const u = (i - ia) / SR; let v = 0; for (let h = 1; h * f0 < 3000; h++) v += Math.sin(2 * Math.PI * h * f0 * u + h + k) / h; x[i] = 0.1 * v * Math.min(1, (i - ia) / R, (ib - 1 - i) / R); }
  });
  return x;
}
function stub(ES) {
  const A = ES.audio, D = A.dsp, M = ES.data.manifest.clips, cache = {};
  const get = (id) => { if (!M[id]) return null; return cache[id] || (cache[id] = clipFor(D, M[id], id)); };
  A.assets = { sampleRate: () => SR, meta: (id) => M[id] || null,
    samples: (id) => (get(id) ? Promise.resolve(get(id)) : Promise.reject(new Error('missing clip ' + id))),
    level: (id) => (get(id) ? Promise.resolve(D.activeDb(get(id), SR, { tail: D.SOURCE_TAIL })) : Promise.reject(new Error('missing clip ' + id))) };
  A.native.makeBuffer = (chs, sr) => ({ numberOfChannels: chs.length, sampleRate: sr, length: chs[0].length, duration: chs[0].length / sr, getChannelData: (c) => chs[c] });
}
const T0 = Date.UTC(2026, 11, 7, 17, 0, 0);
const FULL = { mode: 'full', kinds: {}, myCall: 'juniper', unlocked: { crowd: 'Mon Dec 07 2026', far: 'Mon Dec 07 2026' }, stops: [] };
/** The first event trial of a Crowd set made from `seed` (the trials before it answered right). */
function firstEventTrial(ES, seed, surprise) {
  const E = ES.engine; let t = T0;
  const lr = E.learner.create(null, () => t);
  const sc = E.flow.start('crowd', { learner: lr, seed, surprise: surprise || FULL });
  let spec;
  while ((spec = E.flow.next(sc))) {
    if (spec.audio.events) return { lr, sc, spec, clock: (x) => { t = x; } };
    E.flow.answer(sc, spec, { picks: spec.question.slots.map((sl) => sl.answer) });
    t += 7000;
  }
  return { lr, sc, spec: null };
}
function hashBuf(buf) {
  let h = 2166136261 >>> 0;
  for (let c = 0; c < buf.numberOfChannels; c++) { const x = buf.getChannelData(c), u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } }
  return h;
}

export const tests = [
  { name: 'end to end: a Crowd event trial from a seed renders, is tagged from the report, answered and scored with tags; no threshold moves', async fn(ES, assert) {
    stub(ES);
    const E = ES.engine, a = firstEventTrial(ES, 'e2e:1'), b = firstEventTrial(ES, 'e2e:1');
    assert.ok(a.spec, 'the set planned and placed an event');
    assert.equal(JSON.stringify(a.spec.audio), JSON.stringify(b.spec.audio), 'the same seed makes the same trial, events included');
    const sp = a.spec, ev = sp.audio.events[0];
    // the contract's fields and the timing rules (B3)
    ['kind', 'at', 'dur', 'db', 'az', 'p', 'seed'].forEach((k) => assert.ok(ev[k] !== undefined, 'event field ' + k));
    assert.ok(E.events.P.KINDS.includes(ev.kind) && !E.events.P.HELD.includes(ev.kind), ev.kind);
    const words = E.events.targetWords(sp), s0 = words[0].t0;
    // M7 fix round (DECISIONS 2026-12-17 17:37/17:48 UTC): rung 1 covers no key word (scored words, the call sign, the
    // first 0.5 s of target speech); it ends 0.1–0.3 s before the next one or sits in the tail, cut at its length
    const keys = E.events.keySpans(sp, words, E.events.slotWords(sp, words), null);
    keys.forEach((k) => assert.ok(!(ev.at < k.t1 - 1e-9 && ev.at + ev.dur > k.t0 + 1e-9), 'no key word under it: ' + JSON.stringify([ev.at, ev.dur, k.t0, k.t1, k.w.w])));
    assert.ok(ev.hard === true && ['clear', 'tail'].includes(ev.how), 'placed clear of the key words, cut at its length: ' + ev.how);
    const aw = words.find((w) => w.part === ev.anchor.part && w.k === ev.anchor.word);
    assert.ok(aw && Math.abs(aw.t0 + ev.anchor.rel - ev.at) < 1e-6, 'the anchor names the word the onset was placed by');
    if (ev.how === 'clear') { const nx = keys.filter((k) => k.t0 >= ev.at + ev.dur - 1e-9).sort((x, y) => x.t0 - y.t0)[0]; assert.ok(nx && nx.t0 - (ev.at + ev.dur) >= 0.1 - 2e-3 && nx.t0 - (ev.at + ev.dur) <= 0.3 + 2e-3, 'ends 0.1–0.3 s before the next key word'); }
    const dAz = Math.abs(((ev.az - 0 + 540) % 360) - 180);     // angular distance to the target (at 0° without headphones)
    assert.ok(dAz >= 45 - 1e-9, 'at least 45° from the target: ' + ev.az);
    assert.deepEqual(sp.audio.react, { raise: 0.35, pauseAbove: 6, maxPause: 4 });
    assert.ok(sp.meta.ev && sp.meta.ev.rung === 1 && sp.meta.decision.ev > 0, 'rung 1 on a new opt-in; planned easier by the event cost ' + sp.meta.decision.ev);
    assert.ok(Math.abs(sp.meta.planned - (sp.meta.decision.p - (sp.meta.decision.sw || 0) - sp.meta.decision.ev)) < 0.002, 'planned accuracy includes the event cost');
    assert.ok(sp.question.actions && sp.question.actions.again && sp.question.actions.lean, 'C1 actions offered');
    assert.ok(sp.coping && sp.coping.again.audio && !sp.coping.again.audio.events && sp.coping.lean.audio.events, 'C1 renders: again without the event, lean with it');
    // render through the real renderer (events too, once js/audio has them); deterministic from the seed
    const r1 = await ES.audio.render(sp.audio, { seed: String(sp.seed) }), r2 = await ES.audio.render(JSON.parse(JSON.stringify(sp.audio)), { seed: String(sp.seed) });
    assert.equal(hashBuf(r1.buffer), hashBuf(r2.buffer), 'renders identically from its seed');
    const rep = r1.report, delivered = Array.isArray(rep.events) && rep.events.length > 0;
    // once js/audio renders events (audio12: js/audio/events.js, render-events.js), the report must carry them
    if (ES.audio.events && typeof ES.audio.events.source === 'function') assert.ok(delivered, 'the renderer reports the event: ' + JSON.stringify(rep.warnings));
    if (delivered) {
      const re = rep.events.find((x) => x.id === ev.id) || rep.events[0];
      assert.equal(re.kind, ev.kind);
      assert.ok(Math.abs(re.at - ev.at) < 0.35, 'the delivered onset near the planned one: ' + re.at + ' vs ' + ev.at);
      assert.ok(re.end > re.at, 'a delivered end');
      assert.ok(typeof re.db === 'number' && re.db <= 15 + 1e-6, 'delivered level within the cap: ' + re.db);
      if (re.anchored) assert.ok(Math.abs(re.at - (rep.parts[ev.anchor.part].words[ev.anchor.word].t0 + ev.anchor.rel)) < 0.02, 'anchored on the final word time');
    }
    E.items.annotate(sp, rep);
    assert.equal(sp.meta.tags.length, sp.question.slots.length, 'one tag per scored slot');
    if (delivered) { const re0 = rep.events.find((x) => x.id === 'e0'); assert.ok(Math.abs(sp.meta.ev.list[0].db - re0.db) < 0.006, 'the delivered level is the one logged: ' + sp.meta.ev.list[0].db + ' vs ' + re0.db); assert.equal(sp.meta.ev.list[0].end, Math.round(re0.end * 1000) / 1000); }
    sp.meta.tags.forEach((tg) => assert.ok(['during', 'after', 'clear'].includes(tg), tg));
    // by hand from the delivered (or planned) times: the number (the word after the onset) is during or after
    const evs = delivered ? rep.events : sp.audio.events.map((e) => ({ at: e.at, end: e.at + e.dur }));
    const pw = rep.parts[sp.meta.scoredAt[1][0][0]].words[sp.meta.scoredAt[1][0][1][0]];
    const want = pw.t0 < evs[0].end && pw.t1 > evs[0].at ? 'during' : pw.t0 >= evs[0].end && pw.t0 <= Math.max(evs[0].end + 2, evs[0].at + 3) ? 'after' : 'clear';
    assert.equal(sp.meta.tags[1], want, 'the number\'s tag from the report: ' + JSON.stringify(pw) + ' ' + JSON.stringify(evs[0]));
    // answered: the word right, the number wrong
    const before = JSON.stringify(a.lr.state.dials), edge = JSON.stringify(a.lr.state.edge);
    const wrong = sp.question.slots[1].options.find((o) => o !== sp.question.slots[1].answer);
    const out = E.flow.answer(a.sc, sp, { picks: [sp.question.slots[0].answer, wrong], act: 'lean', tense: 2 });
    assert.equal(out.update.skipped, 'event', 'the learner skipped it (B10)');
    assert.equal(JSON.stringify(a.lr.state.dials), before, 'no threshold moved');
    assert.equal(JSON.stringify(a.lr.state.edge), edge, 'no accuracy record moved');
    const tg = out.result.tags, exp = { during: [0, 0], after: [0, 0], clear: [0, 0] };
    sp.meta.tags.forEach((t, i) => { exp[t][1]++; if (i === 0) exp[t][0]++; });
    assert.deepEqual(tg, exp, 'tags scored right/total per tag');
    assert.equal(out.result.act, 'lean'); assert.equal(out.result.tense, 2);
    assert.equal(a.sc.set.ev.act.lean, false, 'lean used for this set'); assert.equal(a.sc.set.ev.act.again, true);
    assert.equal(E.evidence(sp), false, 'an event trial is no evidence');
    const row = E.features.row(sp, out.result, T0), col = (k) => E.features.col(row, k);
    assert.equal(row.length, E.features.ROW_V3.length);
    assert.ok(/^r1f? c[0-9.]+ [a-z]+!?@[0-9.]+[+-][0-9.]+$/.test(col('ev')), col('ev'));
    assert.equal(col('tags').split(' ').length, 2); assert.equal(E.events.parseTags(col('tags')).clear[1] + E.events.parseTags(col('tags')).during[1] + E.events.parseTags(col('tags')).after[1], 2);
    assert.equal(col('act'), 'lean'); assert.equal(col('tense'), 2);
    assert.ok(a.lr.state.ev.crowd.h.length === 1 && a.lr.state.ev.crowd.k[ev.kind] === 1, 'the ladder remembers the trial and the kind met');
    // the set record
    let spec; while ((spec = E.flow.next(a.sc))) { E.items.annotate(spec, { parts: [] }); E.flow.answer(a.sc, spec, { picks: spec.question.slots.map((sl) => sl.answer) }); }
    const rec = E.flow.end(a.sc);
    assert.ok(rec.ev && rec.ev.n >= 1 && rec.ev.rung === 1 && rec.ev.act.lean === true && rec.ev.act.again === false, JSON.stringify(rec.ev));
  } },
  { name: 'off by default: no events without opting in, without an unlocked venue family, or in fixed and Path sets', fn(ES, assert) {
    const E = ES.engine;
    const run = (opts) => { const lr = E.learner.create(null, () => T0), sc = E.flow.start('crowd', Object.assign({ learner: lr, seed: 'off' }, opts)); let n = 0, s; while ((s = E.flow.next(sc))) { if (s.audio.events) n++; E.flow.answer(sc, s, { picks: [] }); } return { n, ev: sc.set.ev }; };
    assert.equal(run({}).n, 0, 'no settings (the profile says off)');
    assert.equal(run({ surprise: Object.assign({}, FULL, { mode: 'off' }) }).n, 0, 'mode off');
    assert.equal(run({ surprise: Object.assign({}, FULL, { unlocked: { far: 'x' } }) }).n, 0, 'crowd family not unlocked');
    assert.equal(run({ surprise: FULL, learn: false }).n, 0, 'fixed set');
    assert.equal(run({ surprise: FULL, mode: 'path' }).n, 0, 'Path');
    assert.equal(E.events.level(E.learner.create(null, () => T0), 'crowd', { surprise: Object.assign({}, FULL, { mode: 'soft' }) }), 1);
    assert.equal(E.events.level(E.learner.create(null, () => T0), 'voices', { surprise: FULL }), 0, 'not in Voices (B8)');
  } },
  { name: 'B5 rates and B3 timing over many sets: 25/40/60 % or none, never the first two trials, the rules hold on every event', fn(ES, assert) {
    const E = ES.engine, P = E.events.P, rates = {}, bad = [];
    let sets = 0, none = 0, n = 0, shortN = 0;
    for (const ex of ['crowd', 'far', 'conversation', 'repair']) {
      for (let s = 0; s < 40; s++) {
        let t = T0 + s * 86400000;
        const lr = E.learner.create(null, () => t);
        // a player who has met events before (the first surprise set of an exercise always holds some: checked below)
        lr.state.ev = { [ex]: { r: 1 + (s % 5), since: 0, d: '', at: 1, n: 3, h: [[1, 0.7, 1 + (s % 5)]], last: [], k: {} } };
        const sc = E.flow.start(ex, { learner: lr, seed: 'rt:' + ex + s, surprise: FULL, headphones: s % 3 === 0 });
        const ev = sc.set.ev; sets++;
        if (!ev.rate) none++; else rates[ev.rate] = (rates[ev.rate] || 0) + 1;
        assert.ok(!ev.at[0] && !ev.at[1], 'never in the first two trials');
        let spec;
        while ((spec = E.flow.next(sc))) {
          if (spec.audio.events) {
            const words = E.events.targetWords(spec), s0 = words[0].t0, s1 = words[words.length - 1].t1;
            const rg = spec.meta.ev.rung, keys = E.events.keySpans(spec, words, E.events.slotWords(spec, words), spec.ex === 'conversation' ? E.events.convOptions(spec) : null);
            spec.audio.events.forEach((e, j) => {
              n++;
              if (rg <= 2) {                // no key word covered, cut at its length (M7 fix round)
                if (!e.hard || !['clear', 'tail'].includes(e.how)) bad.push(ex + ' rung ' + rg + ' placed ' + e.how);
                keys.forEach((k) => { if (e.at < k.t1 - 1e-9 && e.at + e.dur > k.t0 + 1e-9) bad.push(ex + ' rung ' + rg + ' covers ' + (k.lock ? 'the lock zone' : k.w.w)); });
                if (e.how === 'tail' && spec.audio.dur < e.at + e.dur - 1e-9) bad.push(ex + ' tail event outlasts the trial');
              } else {
                if (e.at < s0 + 0.5 - 1e-9) bad.push(ex + ' early ' + e.at + ' ' + s0);
                if (e.short) shortN++; else if (s1 - e.at < 1.5 - 1e-9) bad.push(ex + ' < 1.5 s after the onset');
              }
              const tAz = (spec.audio.parts.find((p) => p.role === 'target') || {}).az || 0, d = Math.abs(((e.az - tAz + 540) % 360) - 180);
              if (d < 45 - 1e-6) bad.push(ex + ' az ' + e.az + ' vs ' + tAz);
              if (!P.LADDER[spec.meta.ev.rung].kinds.includes(e.kind)) bad.push(ex + ' kind ' + e.kind + ' on rung ' + spec.meta.ev.rung);
              if (P.HELD.includes(e.kind)) bad.push('held-out kind ' + e.kind);
              if (j > 0 && spec.meta.ev.rung < 5) bad.push('two events below rung 5');
              if (spec.meta.ev.rung <= 2 && e.how === 'over') bad.push('over a key word on rung ' + spec.meta.ev.rung);
              if (e.db < -10 || e.db > 15) bad.push('level ' + e.db);
            });
          }
          E.flow.answer(sc, spec, { picks: spec.question.slots.map((sl) => sl.answer) });
          t += 7000;
        }
      }
    }
    assert.equal(bad.length, 0, bad.slice(0, 5).join('; '));
    assert.ok(n > 150, 'events placed: ' + n);
    assert.ok(none / sets > 0.08 && none / sets < 0.35, 'about one set in five without events: ' + none + '/' + sets);
    // shell12 (requests 2026-12-11 00:06 UTC): the first surprise set of an exercise never draws the none-rate
    let firstNone = 0;
    for (let s = 0; s < 60; s++) {
      const lr = E.learner.create(null, () => T0);
      lr.state.ev = { crowd: { r: 1, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {} } };
      if (!E.flow.start('crowd', { learner: lr, seed: 'first:' + s, surprise: FULL }).set.ev.rate) firstNone++;
    }
    assert.equal(firstNone, 0, 'a first surprise set always holds events');
    assert.deepEqual(Object.keys(rates).map(Number).sort(), [0.25, 0.4, 0.6]);
    assert.ok(shortN < n / 2, 'the 1.5-s rule holds where the speech allows (short: ' + shortN + ' of ' + n + ')');
  } },
  { name: 'B4 ladder: up after success (one step a training day), down on a stop, high tension or many misses; Soft caps at 2', fn(ES, assert) {
    const E = ES.engine, mv = (r, S, d) => E.events.move({ clock: () => T0 + 1000 }, 'crowd', r, Object.assign({ stops: [] }, S), d);
    const ok = () => ({ r: 1, since: T0 - 1e6, d: '', at: 1, n: 12, h: Array.from({ length: 12 }, () => [0.8, 0.8, 1]), last: [], k: {} });
    let r = ok();
    assert.deepEqual(mv(r, { mode: 'full' }, 'D1'), { dir: 1, why: 'success' }); assert.equal(r.r, 2);
    assert.equal(mv(r, { mode: 'full' }, 'D1'), null, 'once a day');
    r = ok(); r.r = 2; assert.equal(mv(r, { mode: 'soft' }, 'D1'), null, 'Soft stops at rung 2');
    r = ok(); r.r = 3; assert.deepEqual(mv(r, { mode: 'full', stops: [T0] }, 'D1'), { dir: -1, why: 'stop' }); assert.equal(r.r, 2);
    r = ok(); r.r = 3; r.tense = [3, 2, 3]; assert.equal(mv(r, { mode: 'full' }, 'D1').why, 'tense');
    r = ok(); r.r = 3; r.h = Array.from({ length: 8 }, () => [0.25, 0.8, 3]); assert.equal(mv(r, { mode: 'full' }, 'D1').why, 'misses');
    r = ok(); r.r = 1; r.tense = [3, 3, 3]; assert.equal(mv(r, { mode: 'full' }, 'D1'), null, 'never below rung 1 (off is the player\'s switch)');
  } },
  { name: 'C5 pressure run and C6 dose blocks: targets around the player\'s own share, every trial an event, a verdict; 6–8 surprise sitting days make a Lab check due', fn(ES, assert) {
    const E = ES.engine, K = E.composure; let t = T0;
    const lr = E.learner.create(null, () => t);
    lr.state.seed = 'pr1';
    const tg0 = K.targets(lr, 'crowd');
    assert.equal(tg0.base, null); assert.equal(tg0.list.length, 3); assert.ok(tg0.list.some((x) => x.def && Math.abs(x.target - 0.6) < 1e-9), JSON.stringify(tg0));
    const o = K.options(lr, 'crowd', 0.65);
    const sc = E.flow.start('crowd', Object.assign({ learner: lr, seed: 'press', surprise: FULL }, o));
    assert.equal(sc.n, 12); assert.equal(sc.set.ev.rate, 1);
    let spec, evN = 0;
    while ((spec = E.flow.next(sc))) { if (spec.audio.events) evN++; E.flow.answer(sc, spec, { picks: spec.question.slots.map((sl) => sl.answer) }); t += 7000; }
    const rec = E.flow.end(sc);
    assert.ok(evN >= 8, 'events on the trials after the first two: ' + evN);
    assert.ok(rec.ev.pressure && rec.ev.pressure.target === 0.65 && rec.ev.pressure.hit === true && rec.ev.pressure.n > 0, JSON.stringify(rec.ev.pressure));
    assert.equal(K.open(lr, { runs: [{ day: E.dose.dayOf(lr), counted: true }] }), false, 'one counted attempt a day');
    assert.equal(K.open(lr, { runs: [{ day: 'Mon Jan 05 2026', counted: true }] }), true);
    // C6: a block of 6–8 sitting days with event trials
    const b0 = K.block(lr);
    assert.ok(b0.need >= 6 && b0.need <= 8 && b0.n === 1, JSON.stringify(b0));
    for (let d = 1; d < 10 && !K.block(lr).due; d++) { t += 86400000; const s2 = E.flow.start('crowd', Object.assign({ learner: lr, seed: 'press' + d, surprise: FULL }, o)); let sp; while ((sp = E.flow.next(s2))) { E.flow.answer(s2, sp, { picks: sp.question.slots.map((sl) => sl.answer) }); t += 7000; } E.flow.end(s2); }
    const b1 = K.block(lr);
    assert.ok(b1.due && b1.n === b1.need, 'a held-out check is due: ' + JSON.stringify(b1));
    const b2 = K.checked(lr);
    assert.ok(b2.k === 1 && b2.n === 0 && !b2.due);
    // the first event of a sitting is marked, later ones are not
    assert.ok(K.share(lr, 'crowd') > 0.5, 'share of words caught through surprises: ' + K.share(lr, 'crowd'));
  } },
  { name: 'C2 notice and C3 tension: own call sign about 1 in 12 event trials at Full, never the trial\'s own; tension on ≤ 3 a set', fn(ES, assert) {
    const E = ES.engine; let own = 0, n = 0, maxTense = 0;
    for (let s = 0; s < 60; s++) {
      let t = T0;
      const lr = E.learner.create(null, () => t);
      lr.state.ev = { crowd: { r: 4, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {} } };
      const sc = E.flow.start('crowd', { learner: lr, seed: 'nt:' + s, surprise: FULL });
      let spec;
      while ((spec = E.flow.next(sc))) {
        if (spec.audio.events) {
          n++;
          assert.ok(spec.question.notice && spec.question.notice.label, 'offered on every event trial of a Full set');
          if (spec.meta.ev.own) { own++; const e0 = spec.audio.events[0]; assert.equal(e0.kind, 'callout'); assert.equal(e0.p.callsign, 'juniper'); assert.notEqual(spec.meta.callSign.toLowerCase(), 'juniper'); }
          else spec.audio.events.filter((e) => e.kind === 'callout').forEach((e) => { assert.notEqual(e.p.callsign, 'juniper'); assert.notEqual(e.p.callsign, String(spec.meta.callSign).toLowerCase()); });
        }
        E.flow.answer(sc, spec, { picks: spec.question.slots.map((sl) => sl.answer), notice: !!(spec.meta.ev && spec.meta.ev.own) });
        t += 7000;
      }
      maxTense = Math.max(maxTense, sc.set.ev.tense);
      const rec = E.flow.end(sc);
      if (rec.ev && rec.ev.notice) assert.equal(rec.ev.notice.fa, 0);
    }
    assert.ok(own / n > 0.03 && own / n < 0.16, 'own call sign on ' + own + ' of ' + n);
    assert.ok(maxTense <= 3);
  } }
];
