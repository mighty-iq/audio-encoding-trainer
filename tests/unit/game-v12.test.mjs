// Game layer 1.2 (M5; brief docs/dev/briefs/v1.2/game12.md): Wild Night (E1), the Storm entry (E2), pressure runs (C5),
// composure marks and surprises weathered (C4), the season's event pool, B-15 (sitting days), B-19 (level-up lines
// through the window), the level window leaving surprise trials out, the game record v6, and no streak mechanics.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnGame } from './game-env.mjs';
export { setup } from './game-env.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const DAY = 864e5;
const json = (x) => JSON.stringify(x);
const WK = '2026-W50';

/** A learner with its own seed and the change and surprise kinds it has met. */
function player(ES, seed, met = {}) {
  const lr = ES.engine.learner.create();
  lr.state.seed = seed;
  Object.keys(met.changes || {}).forEach((ck) => { lr.state.scn[ck] = { at: 1, k: Object.fromEntries(met.changes[ck].map((k) => [k, 'Mon Dec 07 2026'])) }; });
  Object.keys(met.events || {}).forEach((ex) => { lr.state.ev[ex] = { r: met.rung || 3, since: 1, d: '', at: 1, n: 0, h: [], last: [], k: Object.fromEntries(met.events[ex].map((k) => [k, 3])) }; });
  return lr;
}
function surprises(ES, mode, unlocked = { crowd: 'Mon Nov 30 2026', far: 'Mon Nov 30 2026' }) {
  ES.core.store.update('profile', (p) => { p.settings = p.settings || {}; p.settings.surprise = Object.assign({}, p.settings.surprise || {}, { mode, unlocked, at: Date.now() }); });
}
/** The parts of a night that must be the same for everyone: stops, trial counts, trial seeds, change and surprise slots. */
function scenario(ES, wk, lr) {
  const ep = ES.engine.wild.plan(wk, lr, {});
  return ep.sets.map((s) => ({ ex: s.exId, n: s.n, seed: s.flow.seed, mode: s.flow.mode, learn: s.flow.learn, slots: Object.keys(s.flow.wild.slots).sort(),
    at: s.flow.wild.events ? Object.keys(s.flow.wild.events.at).sort() : null }));
}
/** A composure row as rowOf makes it: n through-words at expectation e and accuracy acc, m normal words at 0.72. */
function row(n, acc, e = 0.77, m = 2 * n, kinds = ['siren'], rg) {
  const x = { ev: kinds, c: Math.round(n * acc), n, e: n * e, v: n * e * (1 - e), rc: Math.round(m * 0.72), m, pe: m * 0.72, pv: m * 0.72 * 0.28, ok: 1 };
  if (rg !== undefined) x.rg = rg;
  return x;
}
/** An event trial and its result as trial:done carries them. */
function evTrial(tags, correct, opts = {}) {
  return { trial: { ex: 'crowd', setting: { dials: { tmr: 3 }, focus: 'tmr' }, question: { slots: tags.map(() => ({ options: ['a', 'b', 'c', 'd'] })) },
    meta: { planned: 0.62, decision: { p: 0.8, ev: 0.12 }, tags, ev: { rung: 3, list: (opts.kinds || ['horn']).map((k, i) => ({ id: 'e' + i, kind: k, at: 1, end: 1.5, db: 3 })) } } },
  result: { prop: correct.filter(Boolean).length / correct.length, correct: correct.every(Boolean), slots: correct.map((c) => ({ correct: c })), act: opts.act } };
}

export const tests = {
  // ---- E1 Wild Night
  async 'Wild Night: two players with different seeds and different kinds met get the same night in the same week; another week differs'(ES, assert) {
    const a = player(ES, 'pA', { changes: { crowd: ['swell', 'join'] } }), b = player(ES, 'pB-other', { changes: { far: ['swell'] } });
    const sa = scenario(ES, WK, a), sb = scenario(ES, WK, b);
    assert.ok(sa.length >= 1, 'the night has stops');
    assert.equal(json(sa), json(sb), 'same stops, trial counts, seeds and slots');
    sa.forEach((s) => { assert.equal(s.mode, 'wild'); assert.equal(s.learn, false, 'a night never teaches the learner'); });
    assert.notEqual(json(scenario(ES, '2026-W51', a)), json(sa), 'another week, another night');
    // the game's code names the same night for both players
    ES.game.core.setLearner(a); const ca = ES.game.wild.route(WK).code;
    ES.game.core.setLearner(b); const cb = ES.game.wild.route(WK).code;
    ES.game.core.setLearner(null);
    assert.ok(ca && ca === cb, 'the night code is the same: ' + ca);
    assert.notEqual(ES.game.wild.route('2026-W51').code, ca);
  },
  async 'Wild Night: surprises only for a player who opted in; the others get the same night without them'(ES, assert) {
    const lr = player(ES, 'pS', { events: { crowd: ['siren', 'horn'], far: ['siren'], conversation: ['cheer'] } });
    ES.game.core.setLearner(lr);
    try {
      surprises(ES, 'off');
      const off = ES.game.wild.plan(WK);
      off.sets.forEach((s) => assert.equal(s.flow.wild.events, null, s.exId + ': no surprises with surprises off'));
      surprises(ES, 'full');
      const on = ES.game.wild.plan(WK), withEv = on.sets.filter((s) => s.flow.wild.events);
      assert.equal(json(on.sets.map((s) => [s.exId, s.trials, s.flow.seed])), json(off.sets.map((s) => [s.exId, s.trials, s.flow.seed])), 'the same night either way');
      if (on.sets.some((s) => ['crowd', 'far', 'conversation', 'repair'].includes(s.exId))) assert.ok(withEv.length >= 1, 'an opted-in player meets surprises in the night');
      withEv.forEach((s) => s.flow.wild.events.kinds.forEach((k) => assert.ok(!['bark', 'bell', 'chirp'].includes(k), 'never a Lab-only kind')));
      assert.equal(on.kind, 'wild'); assert.equal(on.learn, false); assert.deepEqual(on.done.name, 'wild');
      on.sets.forEach((s, k) => { assert.equal(s.kind, 'wild'); assert.equal(s.stop, k); assert.equal(s.stops, on.sets.length); assert.equal(s.code, on.code); });
    } finally { ES.game.core.setLearner(null); surprises(ES, 'off'); }
  },
  async 'Wild Night record: the first complete run is the card, later runs are practice; the share text carries no device facts'(ES, assert) {
    const W = ES.game.wild, rt = W.route(WK), n = rt.stops.length, t0 = Date.UTC(2026, 11, 9, 19);
    assert.ok(n >= 1);
    const res = (s) => Array.from({ length: s.n }, (x, i) => ({ correct: i % 3 !== 0 }));
    rt.stops.forEach((s, k) => {
      const o = W.recordStop({ week: WK, stop: k, ex: s.ex, label: s.label, code: rt.code, stops: n, results: res(s), events: 2, c: 3, tn: 4, now: t0 + k });
      assert.equal(o.complete, k === n - 1, 'complete after the last stop');
    });
    const r1 = W.result(WK);
    assert.ok(r1.complete); assert.equal(r1.events, 2 * n); assert.equal(r1.code, rt.code);
    const again = W.recordStop({ week: WK, stop: 0, ex: rt.stops[0].ex, label: rt.stops[0].label, code: rt.code, stops: n, results: res(rt.stops[0]).map(() => ({ correct: false })), now: t0 + 99 });
    assert.ok(again.practice, 'a later run is practice');
    assert.equal(json(W.result(WK).stops), json(r1.stops), 'the card stays as it was');
    // privacy: the nickname only when typed; no user agent, language, time zone or screen; always the Chimera link
    ES.core.store.update('profile', (p) => { p.nickname = 'Sam'; });
    const plain = W.shareText(r1), named = W.shareText(r1, { nickname: 'nightowl' });
    assert.ok(!/Sam/.test(plain) && /nightowl/.test(named), 'only the nickname passed in, never the stored one by itself');
    [plain, named].forEach((t) => {
      assert.ok(t.includes('https://discord.gg/chmr'));
      assert.ok(!/node|Mozilla|Android|Windows|Linux|en-US|Europe\/|UTC\+|\d{3,4}\s*[x×]\s*\d{3,4}/.test(t), 'no device facts: ' + t);
    });
  },
  async 'Wild Night opens after the first week; trials of a night never enter the level window'(ES, assert) {
    const W = ES.game.wild, now = Date.now();
    assert.equal(W.open({ start: {} }, now).ok, false, 'closed for a new player');
    assert.equal(W.open({ start: { crowd: { at: now - 10 * DAY, day: '2026-11-30' } } }, now).ok, true, 'open after a first exercise’s measuring week');
    const base = { ex: 'crowd', setting: { dials: { tmr: 3 }, focus: 'tmr' }, question: { slots: [{ options: ['a', 'b'] }] }, meta: { ctxKey: 'crowd', cond: 'base' } };
    const res = { prop: 1, correct: true };
    assert.ok(ES.game.window.compact(base, res), 'a plain training trial counts');
    [{ wild: true }, { storm: true }, { ev: { list: [{ kind: 'horn' }] } }].forEach((m) => {
      const t = JSON.parse(json(base)); Object.assign(t.meta, m);
      assert.equal(ES.game.window.compact(t, res), null, 'left out: ' + json(m));
    });
  },

  // ---- C4 composure
  'composure rows: surprises weathered, words through surprises, a repaired word counts half, "not there" and set-aside answers never count'(ES, assert) {
    const C = ES.game.composure;
    const a = evTrial(['after', 'during', 'clear'], [true, false, true], { kinds: ['horn', 'siren'] }), ra = C.rowOf(a.trial, a.result);
    assert.deepEqual(ra.ev, ['horn', 'siren']); assert.equal(ra.n, 2); assert.equal(ra.c, 1); assert.equal(ra.m, 1); assert.equal(ra.rc, 1);
    assert.ok(Math.abs(ra.e - 2 * 0.74) < 1e-9, 'expected at the plan without the event: planned + its cost');
    const b = evTrial(['after', 'after'], [true, true], { act: 'again' }), rb = C.rowOf(b.trial, b.result);
    assert.equal(rb.c, 1, 'two right words after "Say that again" count one');
    const c = evTrial(['after'], [true]); c.result.aside = true;
    assert.equal(C.rowOf(c.trial, c.result), null, 'a fast tap set aside never counts');
    const d = evTrial(['after'], [true]); d.trial.meta.catch = true;
    assert.equal(C.rowOf(d.trial, d.result), null, '"not there" never counts');
    // a set: weathered totals and the news
    const r = {}, out = C.onSet(r, { now: 1, day: '2026-12-10', src: 'train', rows: [ra, rb] });
    assert.equal(out.set.events, 3); assert.equal(r.comp.ev, 3); assert.deepEqual(r.comp.evk, { horn: 2, siren: 1 });
    assert.equal(C.onSet(r, { now: 2, day: '2026-12-10', rows: [C.rowOf({ ex: 'crowd', setting: {}, meta: { planned: 0.7 } }, { prop: 1, slots: [{ correct: true }] })] }).set, null, 'a set without surprises adds nothing');
    assert.equal(r.comp.ev, 3);
    assert.equal(C.throughText(3.5, 5, 72, 100), 'Through surprises you caught 3½ of 5 words (without surprises: 72 %).');
  },
  'composure marks at the same step (RV12-science M6): each step\u2019s first words are its baseline; two windows in a row on two sitting days; a constant cost earns none; a harder step reads no change'(ES, assert) {
    const C = ES.game.composure, P = C.P, k = P.winN / 30, B = P.baseN / 30;
    const at = (acc, rg, kinds) => row(30, acc, 0.77, 60, kinds || ['siren'], rg);
    // an improver at step 2: a 22-point cost at the start (55 % against 77 % expected), then about none
    const r = {};
    for (let i = 0; i < B; i++) C.onSet(r, { now: i, day: 'd' + i, rows: [at(0.55, 2)] });
    assert.ok(r.comp.rb['2'] && r.comp.rb['2'].done, 'step 2\u2019s baseline is set after ' + P.baseN + ' words');
    assert.equal(C.summary(r).toWindow, P.winN);
    let got = [];
    for (let i = 0; i < k; i++) got = got.concat(C.onSet(r, { now: 100 + i, day: 'w1', rows: [at(0.85, 2)] }).marks);
    assert.equal(got.length, 0, 'one window passing is not a mark');
    assert.equal(r.comp.pass[1].n, 1);
    for (let i = 0; i < k; i++) got = got.concat(C.onSet(r, { now: 200 + i, day: 'w1', rows: [at(0.85, 2)] }).marks);
    assert.equal(got.length, 0, 'a second window on the same sitting day does not confirm (B-15)');
    for (let i = 0; i < k; i++) got = got.concat(C.onSet(r, { now: 300 + i, day: 'w2', rows: [at(0.85, 2)] }).marks);
    assert.equal(got.length, 1, 'the second window in a row on another day confirms mark 1');
    assert.equal(got[0].kind, 'through'); assert.ok(/when you first met them at the same step/.test(got[0].text));
    // a player who moves up to a harder step, where surprises cost far more: that step sets its own baseline first, and
    // its windows compare with it, so the climb alone reads neither worse nor better
    const h = {};
    for (let i = 0; i < 8; i++) C.onSet(h, { now: i, day: 'a' + i, rows: [at(0.62, 1)] });
    const before = h.comp.wins.length;
    for (let i = 0; i < 16; i++) C.onSet(h, { now: 100 + i, day: 'b' + i, rows: [at(0.42, 4, ['alarm'])] });
    assert.ok(h.comp.rb['4'] && h.comp.rb['4'].done, 'step 4 has its own baseline');
    assert.ok(h.comp.wins.length >= before + 6 && h.comp.wins.every((w) => Math.abs(w.g) < 1e-9), 'every window reads no change: ' + json(h.comp.wins.map((w) => w.g)));
    assert.deepEqual(h.comp.marks, {});
    // words without a step (older rows) keep a stratum of their own; a set's plain trials take its surprises' step
    const s = {};
    C.onSet(s, { now: 1, day: 'x', rows: [at(0.6, 3), { ev: null, c: 0, n: 0, e: 0, v: 0, rc: 20, m: 30, pe: 21.6, pv: 6.05, ok: 1 }] });
    assert.equal(s.comp.rb['3'].m, 90, 'the plain trial\u2019s words joined step 3: ' + s.comp.rb['3'].m);
    // a player whose cost never changes: no mark
    const q = {};
    for (let i = 0; i < 40; i++) C.onSet(q, { now: i, day: 'd' + i, rows: [at(0.62, 2)] });
    assert.deepEqual(q.comp.marks, {}, 'no mark without a change against the start');
    assert.ok(q.comp.wins.length > 3 && q.comp.wins.every((w) => Math.abs(w.g) < 1e-9), 'windows read no gain');
    // a record from before the per-step windows keeps its totals and marks and starts its baselines afresh
    const old = { comp: { at: 1, ev: 9, evk: { horn: 9 }, w: [5, 9], nm: [10, 14], base: { c: 1, n: 120 }, acc: { c: 1, n: 30 }, wins: [{ g: 0.1 }], pass: { 1: { n: 1 } }, marks: { 1: { c: 5, day: 'd', g: 0.1 } }, ms: { 10: 3 } } };
    C.ensure(old);
    assert.equal(old.comp.wv, P.wv); assert.equal(old.comp.base, undefined); assert.deepEqual(old.comp.rb, {}); assert.deepEqual(old.comp.wins, []);
    assert.equal(old.comp.ev, 9); assert.ok(old.comp.marks[1], 'marks stay');
  },
  'composure marks calibrated on the real engine\u2019s words and steps (RV12-science M6): at most 5 % false first marks in 26 weeks, whether surprises cost the same at every step or more at higher ones'(ES, assert) {
    const C = ES.game.composure, P = C.P, T = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/sim/fixtures/composure-traces.json'), 'utf8'));
    // Each simulated player replays a trace of the real engine (tests/sim/recovery.mjs --traces: per sitting and per
    // surprise step, the words through surprises and the normal words with the plan's expectations) with new outcomes:
    // through-words right at the plan's expectation shifted by a true cost in logits, normal words at the plan's. The
    // words of a sitting are cut into trial-sized rows (at most two through-words each), as the game sees them.
    function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
    const Lg = (z) => 1 / (1 + Math.exp(-z)), lg = (p) => { const q = Math.min(0.99, Math.max(0.01, p)); return Math.log(q / (1 - q)); };
    function run(trace, costAt, seed) {
      const r = {}, rand = rng(seed); let first = null;
      for (const [day, steps] of trace) {
        if (day >= P.calibWeeks * 7) break;
        const rows = [];
        for (const [step, n, e, m, pe] of steps) {
          const p = n ? e / n : 0.75, q = m ? pe / m : 0.72, pc = Lg(lg(p) - costAt(day / 7, step)), k = Math.max(1, Math.ceil(n / 2));
          for (let i = 0; i < k; i++) {
            const nn = Math.max(0, Math.min(2, n - 2 * i)), mm = Math.round(m / k * (i + 1)) - Math.round(m / k * i);
            let c = 0, rc = 0;
            for (let j = 0; j < nn; j++) c += rand() < pc ? 1 : 0;
            for (let j = 0; j < mm; j++) rc += rand() < q ? 1 : 0;
            rows.push({ ev: nn ? ['siren'] : null, rg: step, c, n: nn, e: nn * p, v: nn * p * (1 - p), rc, m: mm, pe: mm * q, pv: mm * q * (1 - q), ok: 1 });
          }
        }
        const o = C.onSet(r, { now: day, day: 'd' + day, src: 'train', rows });
        if (o.marks.length && first === null) first = day / 7;
      }
      return first;
    }
    const players = T.players.filter((t) => t.length > 10), N = 300, flat = [], steps = [], imp = [];
    for (let s = 0; s < N; s++) {
      const tr = players[s % players.length];
      flat.push(run(tr, () => 0.9, s * 7 + 1));
      steps.push(run(tr, (w, st) => 0.3 + 0.3 * st, s * 11 + 3));
      imp.push(run(tr, (w) => 0.9 - 0.45 * Math.min(1, w / 6), s * 13 + 5));    // about a 10-point drop over six weeks
    }
    const any = (a) => a.filter((x) => x !== null).length / N, med = (a) => { const b = a.filter((x) => x !== null).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
    const fp = any(flat), fs2 = any(steps), tp = any(imp);
    console.log('    composure calibration (' + players.length + ' engine traces, ' + N + ' runs each case, ' + P.calibWeeks + ' weeks): false first marks ' + (100 * fp).toFixed(1) + ' % (same cost at every step), ' +
      (100 * fs2).toFixed(1) + ' % (costlier steps); a 10-point drop ' + (100 * tp).toFixed(1) + ' %, median week ' + (med(imp) === null ? '—' : med(imp).toFixed(1)));
    assert.ok(fp <= 0.05 && fs2 <= 0.05, 'false first marks at most 5 %: ' + fp + ', ' + fs2);
    assert.ok(tp >= fp + 0.04, 'a real drop earns marks more often than no change: ' + tp + ' vs ' + fp);
    // the words in composure.js's header and P match this simulation
    const pc = (t) => parseFloat(String(t)) / 100;
    assert.ok(Math.abs(fp - pc(P.calibFalse)) <= 0.025 && Math.abs(tp - pc(P.calibTrue)) <= 0.05, 'P.calibFalse ' + P.calibFalse + ' and P.calibTrue ' + P.calibTrue + ' against ' + fp + ', ' + tp);
  },
  'no streak mechanics: the same sets with days skipped give the same composure, marks and pressure status; nothing counts days in a row'(ES, assert) {
    const C = ES.game.composure, sets = [];
    for (let i = 0; i < 12; i++) sets.push([row(30, i < 4 ? 0.55 : 0.85)]);
    const daily = {}, gappy = {};
    sets.forEach((rows, i) => C.onSet(daily, { now: i * DAY, day: 'D' + i, rows: JSON.parse(json(rows)) }));
    let t = 0;
    sets.forEach((rows, i) => { t += (1 + (i % 4) * 3) * DAY; C.onSet(gappy, { now: t, day: 'G' + i, rows: JSON.parse(json(rows)) }); });
    // times and day names differ by construction; everything else must be identical
    const strip = (c) => JSON.parse(JSON.stringify(c, (k, v) => (k === 'at' || k === 'day' || typeof v === 'number' && v > 1e6 ? undefined : v)));
    assert.equal(json(strip(daily.comp)), json(strip(gappy.comp)), 'skipping days changes nothing');
    assert.ok(Object.keys(daily.comp.marks).length >= 1, 'and marks still come');
    const keys = []; const walk = (o) => { if (o && typeof o === 'object') Object.keys(o).forEach((k) => { keys.push(k); walk(o[k]); }); };
    walk(daily.comp); walk(ES.game.pressure.rec()); walk(ES.game.wild.rec());
    assert.ok(!keys.some((k) => /streak|consec|inarow|chain|freeze/i.test(k)), 'no field counts days in a row');
    // a pressure run's day: after days away today's run is simply open, and nothing was lost
    surprises(ES, 'soft');
    try {
      const P = ES.game.pressure, t0 = Date.UTC(2026, 11, 1, 18);
      P.onSet({ ex: 'crowd', ev: { pressure: { target: 0.6, counted: true, got: 7, n: 10, share: 0.7, hit: true } } }, { now: t0, id: 'a' });
      const st = P.status(t0 + 9 * DAY);
      assert.equal(st.open, true); assert.equal(st.passes, 1, 'a pass stays a pass'); assert.equal(st.runs, 1);
    } finally { surprises(ES, 'off'); }
  },

  // ---- C5 pressure runs
  async 'pressure run: one counted attempt a day; a miss loses nothing; a pass is a composure mark; stopped or short runs never count'(ES, assert) {
    const P = ES.game.pressure, C = ES.game.composure, t0 = Date.UTC(2026, 11, 2, 9);
    ES.core.store.update('pressure', (r) => { r.runs = []; r.goal = null; });          // tests share one store
    let st = P.status(t0);
    assert.equal(st.on, false); assert.equal(st.ready, false, 'closed while surprises are off');
    surprises(ES, 'soft', { crowd: 'Mon Nov 30 2026' });
    try {
      st = P.status(t0);
      assert.ok(st.on && st.ready && st.open, 'open once surprises are on and a family is open');
      assert.ok(st.list.some((x) => x.ex === 'crowd' && x.open));
      assert.ok(!st.list.some((x) => x.ex === 'far' && x.open), 'Far’s family is not open');
      const tg = P.targets('crowd');
      assert.equal(tg.list.length, 3); assert.ok(tg.list.filter((x) => x.def).length === 1);
      const pl = P.plan('crowd', tg.list[1].target, { now: t0 });
      assert.equal(pl.kind, 'pressure'); assert.equal(pl.sets[0].flow.pressure.counted, true); assert.equal(pl.sets[0].flow.kind, 'pressure');
      assert.ok(pl.sets[0].flow.trials >= 10);
      // a run whose surprises were stopped: not counted, today stays open
      const e = (pv, extra = {}) => Object.assign({ ex: 'crowd', ev: { pressure: Object.assign({ target: 0.6, counted: true }, pv) } }, extra);
      let n1 = P.onSet(e({ got: 2, n: 8, share: 0.25, hit: false }, { stopped: true }), { now: t0, id: 's1' });
      assert.equal(n1.run.counted, false); assert.ok(/did not count/.test(n1.text));
      assert.equal(P.status(t0 + 60e3).open, true, 'still open after a stopped run');
      n1 = P.onSet(e({ got: 3, n: 10, share: 0.3, hit: false }), { now: t0 + 1, id: 's2', partial: true });
      assert.equal(n1.run.counted, false, 'a run that ended early does not count');
      // the counted miss: nothing lost
      const miss = P.onSet(e({ got: 5, n: 10, share: 0.5, hit: false }), { now: t0 + 2, id: 's3' });
      assert.ok(miss.run.counted && !miss.pass); assert.ok(/Nothing is lost: try again tomorrow/.test(miss.text));
      assert.equal(P.status(t0 + 3).open, false, 'one counted attempt a day');
      const pr = P.plan('crowd', 0.6, { now: t0 + 3, practice: true });
      assert.equal(pr.sets[0].flow.pressure.counted, false, 'a practice run never counts');
      // the next day: a pass, which is a composure mark
      const pass = P.onSet(e({ got: 8, n: 10, share: 0.8, hit: true }), { now: t0 + DAY, id: 's4' });
      assert.ok(pass.pass && pass.first); assert.ok(/composure mark/.test(pass.text));
      const sm = C.summary({}, P.rec());
      assert.equal(sm.marks.length, 1); assert.equal(sm.marks[0].kind, 'pressure');
      const st2 = P.status(t0 + DAY + 1);
      assert.equal(st2.runs, 2, 'counted runs: the miss and the pass'); assert.equal(st2.passes, 1);
    } finally { surprises(ES, 'off'); }
  },

  // ---- E2 Storm
  async 'Storm: the entry lists exercises and switches the mode on and back to the mode it replaced'(ES, assert) {
    const S = ES.game.storm;
    assert.ok(S.STORM.when.includes('when the normal sets feel settled and you want everything at once'));
    const list = S.ready();
    assert.ok(list.length >= 2 && list.every((x) => typeof x.ready === 'boolean'));
    ES.core.store.update('profile', (p) => { p.settings.mode = 'path'; });
    const modes = ES.core.storeSchema.SCHEMAS.profile.desc.fields.settings.fields.mode.vals || [];
    if (!modes.includes('storm')) { console.log('    ! the profile schema has no mode "storm" yet (shell12, requests.md 2026-12-10 23:37 UTC): Storm cannot be stored'); return; }
    assert.equal(S.set(true), 'storm'); assert.equal(ES.core.store.peek('profile').settings.mode, 'storm'); assert.ok(S.isOn());
    assert.equal(S.set(true), 'storm', 'twice on keeps the way back');
    assert.equal(S.previous(), 'path');
    assert.equal(S.set(false), 'path'); assert.equal(ES.core.store.peek('profile').settings.mode, 'path');
    ES.core.store.update('profile', (p) => { p.settings.mode = 'edge'; });
  },

  // ---- the season's event pool
  async 'season pool: featured kinds are never held out or Lab-only, change from season to season, and weigh more'(ES, assert) {
    const lr = player(ES, 'pool-seed');
    ES.game.core.setLearner(lr);
    try {
      const now = Date.now(), r = { season: { i: 2, start: now - DAY, at: now } };
      const p2 = ES.game.season.pool(r, now), p1 = ES.game.season.pool(r, now, 1);
      assert.ok(p2 && p2.featured.length === ES.game.season.POOL.kinds);
      p2.featured.concat(p1.featured).forEach((k) => {
        assert.ok(!ES.engine.heldout.kindHeld('pool-seed', k), k + ' is not held out');
        assert.ok(!['bark', 'bell', 'chirp'].includes(k));
      });
      assert.ok(p2.featured.some((k) => !p1.featured.includes(k)), 'a fresh mix each season');
      assert.ok(/This season’s surprises: .* come more often than the others\.$/.test(p2.text), p2.text);
      // the engine reads weight(): featured kinds weigh more while the season runs, nothing else changes
      ES.game.core.update((g) => { g.season = { i: 2, start: now - DAY, at: now }; });
      assert.equal(ES.game.season.weight(p2.featured[0]), ES.game.season.POOL.weight);
      const other = ['siren', 'horn', 'alarm', 'impact', 'cheer', 'laugh', 'shout', 'callout', 'jump'].find((k) => !p2.featured.includes(k));
      assert.equal(ES.game.season.weight(other), 1);
      ES.game.core.update((g) => { g.season = null; });
      assert.equal(ES.game.season.weight(p2.featured[0]), 1, 'no season, no weight');
    } finally { ES.game.core.setLearner(null); }
  },

  // ---- B-15, B-19
  async 'B-15: a mark’s day is the sitting day: a sitting across midnight is one day'(ES, assert) {
    const K = ES.game.core, lr = ES.engine.learner.create(), late = new Date(2026, 11, 10, 23, 50).getTime(), after = new Date(2026, 11, 11, 0, 10).getTime();
    lr.state.sit = { d: new Date(late).toDateString(), at: late };
    K.setLearner(lr);
    try {
      assert.equal(K.sitDay(after), '2026-12-10', 'twenty minutes past midnight in the same sitting');
      assert.equal(K.sitDay(after + 2 * 3600e3), '2026-12-11', 'a new sitting the next day');
      assert.equal(K.sitDay(after, { day: 'Thu Dec 10 2026' }), '2026-12-10', 'a set’s own training day wins');
    } finally { K.setLearner(null); }
  },
  async 'B-19: level-up lines read careful values through the window and make no growth claim'(ES, assert) {
    const M = ES.game.milestones, d = ES.engine.dialDef('crowd', 'tmr');
    ES.game.core.setTested(() => (d.dir > 0 ? 99 : -99));
    try {
      const ups = M.levelUps('crowd', { tmr: { m: d.dir > 0 ? 2 : 6, n: 40 } }, { tmr: { m: d.dir > 0 ? 4 : 3, n: 40 } }, { careful: true });
      assert.equal(ups.length, 1);
      assert.ok(/your recent trials now read .* on the careful side \(before this set: /.test(ups[0].text), ups[0].text);
      assert.ok(!/improv|better|grew|gain|progress/i.test(ups[0].text));
    } finally { ES.game.core.setTested(null); }
    assert.equal(typeof M.windowSnapshot, 'function');
  },

  // ---- the game record v6
  async 'game record v6: a v5 record loads without loss; two tabs keep every composure mark and the larger count'(ES0, assert, env) {
    const storage = env.makeStorage(), t0 = Date.UTC(2026, 11, 8, 18);
    const v5 = { v: 5, venues: { cafe: { open: t0 } }, cast: {}, badges: { a: t0 }, pbs: {}, weekly: { '2026-W49': { v: 1, stops: {} } }, last: {}, start: { crowd: { at: t0 - 20 * DAY, day: '2026-11-18' } },
      base: {}, marks: { 'r:crowd.tmr@6': { kind: 'rung', ex: 'crowd', dial: 'tmr', rung: 'crowd.tmr@6', p: ['2026-12-01', '2026-12-02'], n: 80, at: t0 - 9 * DAY, c: t0 - 8 * DAY } },
      yard: {}, seasons: {}, daily: {}, firsts: {}, variety: {}, sure: [], gbuf: {}, west: {}, tb: [], flog: [] };
    storage.setItem('earshot.v1.game', JSON.stringify({ rev: 1, at: t0, by: 't', rec: v5 }));
    const ES = await spawnGame(env, { storage }), g = ES.core.store.get('game');
    assert.equal(g.v, 6);
    ['venues', 'badges', 'weekly', 'start', 'marks'].forEach((k) => assert.deepEqual(g[k], v5[k], k + ' kept'));
    const m = ES.game.migrate.rules.comp;
    const a = { at: 5, ev: 40, evk: { horn: 30 }, w: [50, 80], marks: { 1: { c: 100, day: 'x', g: 0.1 } }, ms: { 25: 3 } };
    const b = { at: 9, ev: 35, evk: { horn: 20, siren: 15 }, w: [40, 60], marks: { 1: { c: 90, day: 'y', g: 0.1 }, 2: { c: 120, day: 'z', g: 0.12 } }, ms: { 25: 4 } };
    const o = m(a, b);
    assert.equal(o.ev, 40); assert.deepEqual(o.evk, { horn: 30, siren: 15 }); assert.deepEqual(o.w, [50, 80], 'the side with more words');
    assert.deepEqual(Object.keys(o.marks).sort(), ['1', '2'], 'no mark is lost'); assert.equal(o.marks[1].c, 90, 'the earlier confirmation');
    assert.equal(o.ms[25], 3);
    // a round trip through export and import
    ES.game.core.update((r) => { ES.game.composure.onSet(r, { now: t0, day: 'd', rows: [row(30, 0.6)] }); });
    const back = ES.core.store.exportAll(), ES2 = await spawnGame(env);
    ES2.core.store.importAll(back);
    assert.deepEqual(ES2.core.store.get('game').comp, ES.core.store.get('game').comp, 'composure survives export and import');
  }
};
