// Earshot 1.2 held-out sets and estimators (PLAN-v1.2 D3, F2, F3; CONTRACTS-v1.2 §2.5; js/engine/heldout.js,
// js/engine/recovery.js) on the data as built: per-player held-out beds, rooms and event kinds are deterministic, differ
// between players and never reach training; the recovery estimator finds a simulated event cost (and the first-event
// cost apart) inside its interval with the player's general distance from the plan taken out; learning speed has the
// right sign. Run: node tests/unit/run.mjs engine-estimators
import { loadEngine } from '../sim/load.mjs';

export function setup() { return loadEngine({ realData: true }); }
const T0 = Date.UTC(2026, 10, 2, 17);
const L = (z) => 1 / (1 + Math.exp(-z)), lg = (p) => Math.log(p / (1 - p));

export const tests = [
  { name: 'D3 held out: deterministic per seed, different players differ, every category keeps a scene, Lab-only kinds for everyone', fn(ES, assert) {
    const E = ES.engine, H = E.heldout;
    assert.deepEqual(H.forSeed('pA'), H.forSeed('pA'));
    const groups = new Set(), kinds = new Set();
    for (let i = 0; i < 60; i++) {
      const h = H.forSeed('p' + i);
      groups.add(h.groups.beds.join(',') + '|' + h.groups.rooms.join(',')); h.groups.eventKinds.forEach((k) => kinds.add(k));
      ['bark', 'bell', 'chirp'].forEach((k) => assert.ok(h.eventKinds.includes(k)));
      assert.ok(!h.eventKinds.includes('siren') && !h.eventKinds.includes('callout'), 'never the siren or the callout');
      assert.ok(h.beds.length > 0 && h.rooms.length > 0, 'beds and a room held out');
      // every bed category keeps a recording this player trains with
      const man = ES.data.manifest.clips, cats = {};
      Object.entries(man).forEach(([id, c]) => { if (c.kind === 'bed' && c.set === 'train' && !h.set[id]) cats[c.bed] = 1; });
      ['station', 'cafe', 'hall', 'hum', 'street', 'babble', 'party'].forEach((c) => assert.ok(cats[c], 'category ' + c + ' keeps a recording for p' + i));
    }
    assert.ok(groups.size > 20, 'players hold out different things: ' + groups.size + ' combinations in 60');
    assert.ok(kinds.size >= 3, 'event kinds held out vary: ' + [...kinds]);
  } },
  { name: 'D3: training never plays a held-out bed, room or event kind for that player', fn(ES, assert) {
    const E = ES.engine, clock = { t: T0 }, lr = E.learner.create(null, () => clock.t);
    lr.state.seed = 'pHeld7';
    const h = E.heldout.forSeed('pHeld7'), seen = [], kindsSeen = new Set();
    lr.state.ev = { crowd: { r: 4, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {} }, far: { r: 4, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {} } };
    const surprise = { mode: 'full', unlocked: { crowd: 'x', far: 'x' } };
    for (let s = 0; s < 14; s++) for (const ex of ['far', 'crowd', 'echo']) {
      const sc = E.flow.start(ex, { learner: lr, seed: 'held:' + ex + s, surprise, breadth: 1 });
      let spec;
      while ((spec = E.flow.next(sc))) {
        (spec.audio.beds || []).forEach((b) => { if (b.bed) seen.push(b.bed); });
        if (spec.audio.room && spec.audio.room.ir) seen.push(spec.audio.room.ir);
        (spec.audio.events || []).forEach((e) => kindsSeen.add(e.kind));
        E.flow.answer(sc, spec, { picks: spec.question.slots.map((sl) => sl.answer) });
        clock.t += 7000;
      }
      E.flow.end(sc);
    }
    assert.ok(seen.length > 30, 'recordings and rooms played: ' + seen.length);
    assert.equal(seen.filter((id) => h.set[id]).length, 0, 'no held-out recording or room');
    h.eventKinds.forEach((k) => assert.ok(!kindsSeen.has(k), 'held-out kind ' + k + ' never trained'));
  } },
  { name: 'F2 recovery: a simulated after-event cost is found inside its 90 % interval, the player\'s distance from the plan taken out; first events apart', fn(ES, assert) {
    const E = ES.engine, r = ES.core.rng('rec-test');
    for (const [trueL, base] of [[0.8, 0.3], [0.2, -0.3], [0.5, 0]]) {
      const rows = [];
      for (let i = 0; i < 3000; i++) {
        const pl = 0.6 + 0.2 * r.next();
        if (i % 3) { const p = L(lg(pl) - base); rows.push({ ex: 'crowd', planned: pl, prop: ((r.next() < p) + (r.next() < p)) / 2 }); continue; }
        const p0 = pl + 0.1, pa = L(lg(p0) - base - trueL), pc = L(lg(p0) - base), t1 = r.next() < pc ? 1 : 0, t2 = r.next() < pa ? 1 : 0;
        rows.push({ ex: 'crowd', planned: pl, ev: 'r2' + (i % 30 === 0 ? 'f' : '') + ' c0.1 horn@1.2+4', tags: 'c' + t1 + ' a' + t2 + '@' + (r.next() * 2.5).toFixed(2), prop: (t1 + t2) / 2 });
      }
      const est = E.recovery.estimate(rows), want = trueL / E.dialDef('crowd', 'tmr').slope;
      assert.ok(est.lo <= want && want <= est.hi, 'cost ' + want.toFixed(2) + ' dB in [' + est.lo + ', ' + est.hi + ']');
      assert.ok(est.hi - est.lo < 2, 'a usable interval from 1,000 words: ' + (est.hi - est.lo).toFixed(2) + ' dB');
      assert.ok(est.firstEvent && est.firstEvent.n === 100);
      assert.equal(est.curve.length, 6);
    }
    // rows as stored (ROW_V3 arrays) read the same as objects
    const sp = { ex: 'crowd', setting: { dials: {}, focus: 'tmr' }, meta: { planned: 0.7, decision: { p: 0.8 }, ev: { rung: 2, cost: 0.1, list: [{ id: 'e0', kind: 'horn', at: 1.2, db: 4 }] }, tags: ['clear', 'after'], lags: [null, 0.4] }, audio: { parts: [] }, question: { slots: [{}, {}] } };
    const row = E.features.row(sp, { correct: false, prop: 0.5, slots: [{ correct: true }, { correct: false }] }, T0);
    const e2 = E.recovery.estimate([row]);
    assert.equal(e2.n, 1); assert.equal(e2.curve[1].n, 1, 'the after word sits in the 0–0.5 s bin');
    // lab12 (requests 2026-12-11 00:01 UTC): the base's own uncertainty widens the interval, and with few words and no
    // true cost the data-only fit (prior: false) does not claim one, whatever the research prior says
    let hits = 0;
    for (let k = 0; k < 20; k++) {
      const few = [];
      for (let i = 0; i < 400; i++) {
        const pl = 0.65 + 0.15 * r.next(), p = L(lg(pl));
        if (i % 20) { few.push({ ex: 'crowd', planned: pl, prop: ((r.next() < p) + (r.next() < p)) / 2 }); continue; }
        const t1 = r.next() < L(lg(pl + 0.1)) ? 1 : 0, t2 = r.next() < L(lg(pl + 0.1)) ? 1 : 0;
        few.push({ ex: 'crowd', planned: pl, ev: 'r2 c0.1 horn@1.2+4', tags: 'a' + t1 + '@0.3 a' + t2 + '@0.8', prop: (t1 + t2) / 2 });
      }
      const ePrior = E.recovery.estimate(few), eFlat = E.recovery.estimate(few, { prior: false });
      assert.ok(ePrior.byEx.crowd.baseSe > 0, 'the base carries its own standard error');
      if (eFlat.lo <= 0 && 0 <= eFlat.hi) hits++;
    }
    assert.ok(hits >= 16, 'with 40 words and no cost the data-only interval holds 0 in ' + hits + ' of 20 (90 % intervals)');
  } },
  { name: 'F3 learning speed: a rising run gives a positive slope, a flat one about none; too few trials say so', fn(ES, assert) {
    const E = ES.engine, r = ES.core.rng('rate');
    let up = 0, flat = 0;
    for (let k = 0; k < 40; k++) {
      const a = [], b = [];
      for (let i = 0; i < 20; i++) { a.push({ cond: 'room:x', prop: r.next() < 0.35 + 0.5 * i / 15 ? 1 : 0, planned: 0.7 }); b.push({ cond: 'room:x', prop: r.next() < 0.6 ? 1 : 0, planned: 0.7 }); }
      up += E.adapt.rate(a, 'room:x').slope; flat += E.adapt.rate(b, 'room:x').slope;
    }
    assert.ok(up / 40 > 0.1, 'rising: ' + (up / 40).toFixed(3)); assert.ok(Math.abs(flat / 40) < 0.06, 'flat: ' + (flat / 40).toFixed(3));
    assert.equal(E.adapt.rate([{ cond: 'x', prop: 1 }], 'x').slope, null);
    assert.equal(E.adapt.rate(Array.from({ length: 30 }, () => ({ cond: 'x', prop: 1 })), 'x').n, 16, 'the first 16 trials only');
  } }
];
