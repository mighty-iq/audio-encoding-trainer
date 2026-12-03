// Seek's Trace board (plan 1.1 D8; CONTRACTS-v1.1 §10): path generation, the path geometry and the clarity law, the
// tracker's scoring (mean tracking error, progress, finishing), the ratchet with its catch, yardstick and stall rules,
// the board generator on the fixture world, a simulated tracer through the ratchet, and the live scene's pure helpers
// (the balanced mix, playlists, the seated crowd). Run: node tests/unit/run.mjs seek-trace
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function setup(env) {
  const { loadEngine } = await import(pathToFileURL(path.join(env.ROOT, 'tests', 'sim', 'load.mjs')).href);
  const ES = loadEngine();
  const { scriptList } = await import(pathToFileURL(path.join(env.ROOT, 'tools', 'build-index.mjs')).href);
  env.audioScripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')));
  // the engine on the data as built (null without it), for the search crowd's check
  env.real = () => { if (env._real === undefined) { const R = loadEngine({ realData: true }); env._real = R.data.manifest && !R.data.__fixture ? R : null; } return env._real; };
  return ES;
}
const T = (ES) => ES.engine.items.seek.trace;
const deg = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
// Points along a polyline (field units) every `step` metres; offset (m) to the left of travel.
function walk(pts, step, offset = 0) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) * 10, n = Math.max(1, Math.ceil(L / step));
    const nx = -(by - ay) / (L / 10), ny = (bx - ax) / (L / 10);
    for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; out.push([ax + t * (bx - ax) + nx * offset / 10, ay + t * (by - ay) + ny * offset / 10]); }
  }
  return out;
}
function feed(tr, list, dtMs, t0 = 0) { let t = t0, r = null; list.forEach((p) => { r = tr.add(p[0], p[1], t); t += dtMs; }); return { r, t }; }
const board0 = (pts, extra = {}) => Object.assign({ path: { pts, len: Math.round(pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) * 1000) / 100 },
  capture: 1.5, endTol: 0.8, ceil: 0, cue: 'level', law: { span: 15, d0: 0.4, sat: 3, mSpan: 6, lpTop: 8000, lpLow: 550 } }, extra);

export const tests = [
  { name: 'paths: corners as asked, inside the board, segment lengths and turns in range, separate parts at least `gap` apart, same seed same path', fn(ES, assert) {
    const X = T(ES), G = X.TR.GEOM;
    let n = 0;
    for (let k = 0; k <= 6; k++) for (let s = 0; s < 500; s++) {
      const p = X.genPath(ES.core.rng('g' + k + ':' + s), k);
      assert.ok(p, 'a path for ' + k + ' corners, seed ' + s);
      assert.equal(p.length, k + 2);
      const lenMax = Math.max(G.lenMin + 0.12, G.lenMax - 0.05 * Math.max(0, k - 2));
      p.forEach((q) => assert.ok(Math.abs(q[0]) <= G.lim + 1e-9 && Math.abs(q[1]) <= G.lim + 1e-9, 'inside: ' + q));
      const hs = [];
      for (let i = 0; i + 1 < p.length; i++) {
        const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
        assert.ok(L >= G.lenMin - 0.002 && L <= lenMax + 0.002, 'segment ' + L);
        hs.push(Math.atan2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) * 180 / Math.PI);
      }
      for (let i = 1; i < hs.length; i++) { const d = deg(hs[i], hs[i - 1]); assert.ok(d >= G.turnMin - 0.5 && d <= G.turnMax + 0.5, 'turn ' + d); }
      // parts that do not meet: sample one segment densely against the other
      for (let i = 0; i + 1 < p.length; i++) for (let j = i + 2; j + 1 < p.length; j++) {
        for (let u = 0; u <= 20; u++) {
          const x = p[j][0] + u / 20 * (p[j + 1][0] - p[j][0]), y = p[j][1] + u / 20 * (p[j + 1][1] - p[j][1]);
          const d = X.near([p[i], p[i + 1]], x, y).d / 10;
          assert.ok(d >= G.gap - 0.003, 'segments ' + i + ' and ' + j + ' ' + d.toFixed(3) + ' apart');
        }
      }
      n++;
    }
    assert.deepEqual(X.genPath(ES.core.rng('same'), 4), X.genPath(ES.core.rng('same'), 4));
    assert.equal(n, 3500);
  } },
  { name: 'near(): distance and arc position agree with dense sampling of the path', fn(ES, assert) {
    const X = T(ES), r = ES.core.rng('near');
    for (let s = 0; s < 60; s++) {
      const p = X.genPath(ES.core.rng('n' + s), 1 + (s % 6)), dense = walk(p, 0.01);
      for (let q = 0; q < 20; q++) {
        const x = r.next() * 1.9 - 0.95, y = r.next() * 1.9 - 0.95, got = X.near(p, x, y);
        let best = Infinity; dense.forEach((d) => { best = Math.min(best, Math.hypot(d[0] - x, d[1] - y) * 10); });
        assert.ok(Math.abs(got.d - best) < 0.006, 'distance ' + got.d + ' vs ' + best);
      }
      let last = -1;
      walk(p, 0.25).forEach((pt) => { const g = X.near(p, pt[0], pt[1]); assert.ok(g.d < 1e-6, 'on the path'); assert.ok(g.s >= last - 1e-6, 'arc position grows along the path'); last = g.s; });
      assert.ok(Math.abs(last - X.pathLen(p)) < 1e-6, 'the end is at the path length');
    }
  } },
  { name: 'clarity law: ceiling on the path, logarithmic fade, flat beyond `sat`; muffle boards low-pass 8 kHz → 550 Hz with a 6 dB fade', fn(ES, assert) {
    const X = T(ES), law = X.TR.LAW, b = board0([[0, 0], [0.5, 0]], { ceil: 4 });
    assert.equal(X.fade(0, law), 0); assert.equal(X.fade(law.sat, law), 1); assert.equal(X.fade(10, law), 1);
    let prev = -1;
    for (let d = 0; d <= law.sat; d += 0.05) { const f = X.fade(d, law); assert.ok(f >= prev - 1e-12, 'monotone'); prev = f; }
    assert.ok(X.fade(1, law) > 0.5 && X.fade(0.4, law) > 0.25, 'most of the change near the path');
    assert.deepEqual(X.mixAt(b, 0), { snrDb: 4, lpHz: null });
    assert.deepEqual(X.mixAt(b, 5), { snrDb: 4 - law.span, lpHz: null });
    const m = Object.assign({}, b, { cue: 'muffle' });
    assert.deepEqual(X.mixAt(m, 0), { snrDb: 4, lpHz: 8000 });
    assert.deepEqual(X.mixAt(m, 3), { snrDb: 4 - law.mSpan, lpHz: 550 });
    assert.ok(X.mixAt(m, 1).lpHz < 3000 && X.mixAt(m, 1).lpHz > 1000);
  } },
  { name: 'tracker: on the path → finished, error ≈ 0; 1 m off → finished, error ≈ 1 m; 2 m off → nothing traced; a jump ahead does not count', fn(ES, assert) {
    const X = T(ES);
    for (let s = 0; s < 40; s++) {
      const p = X.genPath(ES.core.rng('t' + s), s % 4), b = board0(p);
      let tr = X.tracker(b), out = feed(tr, walk(p, 0.05), 50), res = tr.result(out.t);
      assert.ok(res.finished && res.err < 0.01 && res.prog === 1, 'on the path: ' + JSON.stringify(res));
      assert.ok(Math.abs(res.ms - (walk(p, 0.05).length - 1) * 50) <= 50, 'time counted');
      if (s % 4 === 0) {      // a straight path: a parallel walk 1 m and 2 m to the side
        tr = X.tracker(b); out = feed(tr, walk(p, 0.05, 1.0), 50); res = tr.result(out.t);
        assert.ok(res.finished && Math.abs(res.err - 1) < 0.03, '1 m off: ' + JSON.stringify(res));
        tr = X.tracker(b); out = feed(tr, walk(p, 0.05, 2.0), 50); res = tr.result(out.t);
        assert.ok(!res.finished && res.prog === 0 && Math.abs(res.err - 2) < 0.05, '2 m off: ' + JSON.stringify(res));
      }
      const w = walk(p, 0.05), cut = Math.floor(w.length * 0.3);
      tr = X.tracker(b); out = feed(tr, w.slice(0, cut), 50); out = feed(tr, w.slice(Math.floor(w.length * 0.8)), 50, out.t); res = tr.result(out.t);
      assert.ok(!res.finished && res.prog < 0.45, 'a jump ahead: ' + JSON.stringify(res));
    }
  } },
  { name: 'tracker: error weighted by time, paused time never counts, one sample capped at 5 m', fn(ES, assert) {
    const X = T(ES), b = board0([[0, 0], [0.8, 0]]), tr = X.tracker(b);
    tr.add(0, 0, 0); tr.add(0.1, 0, 2000);              // 2 s on the path
    tr.add(0.1, 0.2, 2000); tr.add(0.1, 0.2, 4000);     // 2 s at 2 m
    tr.pause(4000);
    tr.add(0.1, 0.2, 60000); tr.add(0.1, 0, 61000);     // 1 s at 2 m after a long pause
    let r = tr.result(61000);
    assert.ok(Math.abs(r.ms - 5000) < 1 && Math.abs(r.err - (0 * 2 + 2 * 3) / 5) < 1e-6, JSON.stringify(r));
    const t2 = X.tracker(b); t2.add(0.5, 0.95, 0); r = t2.result(4000);   // 4 s at 9.5 m: capped at 5 m
    assert.equal(r.err, 5);
    assert.equal(r.ms, 4000);
  } },
  { name: 'ratchet: −2 dB per finished board above +3 dB then −1 dB down to −20; a corner every 4 finished boards up to 6; yardsticks and practice leave it alone', fn(ES, assert) {
    const X = T(ES), R = X.TR.R;
    let st = X.fresh(), ceils = [];
    for (let i = 0; i < 60; i++) {
      const b = { ceil: st.ceil, corners: st.k, yard: X.isYard(st.n), practice: false, cue: 'level' }, c0 = st.ceil, k0 = st.k, n0 = st.n;
      const out = X.after(st, b, { finished: true, err: 0.5, ms: 30000 }, 1000 + i);
      st = out.st;
      assert.equal(st.n, n0 + 1);
      if (b.yard) { assert.equal(st.ceil, c0); assert.equal(st.k, k0); assert.ok(out.notes.some((n) => n.kind === 'yard')); continue; }
      ceils.push(st.ceil);
      assert.equal(st.ceil, Math.max(R.floor, c0 - (c0 > R.hiAbove ? R.stepHi : R.stepLo)));
    }
    assert.deepEqual(ceils.slice(0, 6), [7, 5, 3, 2, 1, 0]);
    assert.equal(st.ceil, R.floor);
    assert.equal(st.k, R.maxCorners);
    assert.equal(st.y.length, [2, 10, 18, 26, 34, 42, 50, 58].length);
    assert.ok([0, 1, 3, 9, 11].every((n) => !X.isYard(n)) && [2, 10, 18].every((n) => X.isYard(n)));
    const p = X.after(X.fresh(), { practice: true, ceil: 12, corners: 0 }, { finished: true, err: 0.2, ms: 9000 }, 5);
    assert.equal(p.st.n, 0); assert.equal(p.st.prac, 1); assert.equal(p.st.ceil, R.start);
    assert.equal(X.after(X.fresh(), { practice: true }, { finished: false, err: 2, ms: 9000 }, 5).st.prac, 0);
  } },
  { name: 'ratchet: three unfinished boards in a row → 2 dB easier (never above +12); ten boards without a new lowest level → three eased boards, said once', fn(ES, assert) {
    const X = T(ES), R = X.TR.R;
    let st = Object.assign(X.fresh(), { ceil: -4, low: -4, n: 20, fin: 15, k: 3 }), notes = [];
    for (let i = 0; i < 3; i++) { const o = X.after(st, { ceil: st.ceil, corners: 3, cue: 'level' }, { finished: false, err: 2, ms: 1 }, i + 1); st = o.st; notes = notes.concat(o.notes); }
    assert.equal(st.ceil, -2); assert.equal(st.miss, 0);
    assert.deepEqual(notes.map((n) => n.kind), ['hold', 'hold', 'catch']);
    let top = Object.assign(X.fresh(), { ceil: 11.5, n: 20 });
    for (let i = 0; i < 3; i++) top = X.after(top, { ceil: top.ceil, corners: 1 }, { finished: false, err: 2, ms: 1 }, i).st;
    assert.equal(top.ceil, R.top);
    // a stall: finished boards at levels above the lowest so far, then the breaker
    let s2 = Object.assign(X.fresh(), { ceil: 2, low: -6, n: 30, fin: 20, k: 4 }), saw = [];
    for (let i = 0; i < 14; i++) {
      const b = { ceil: s2.ceil, corners: s2.k - (s2.ease > 0 ? 1 : 0), eased: s2.ease > 0, cue: 'level' };
      const o = X.after(s2, b, { finished: i % 2 === 0, err: 1, ms: 1 }, 100 + i);
      s2 = o.st; saw = saw.concat(o.notes.map((n) => n.kind));
    }
    assert.equal(saw.filter((k) => k === 'stall').length, 1, saw.join(','));
    const st1 = Object.assign(X.fresh(), { ceil: 0, low: 0, n: 30, fin: 20, k: 1, stall: 9 });
    const o1 = X.after(st1, { ceil: 0, corners: 1, cue: 'level' }, { finished: false, err: 1, ms: 1 }, 1).notes.filter((n) => n.kind === 'stall')[0];
    assert.equal(o1.how, 'wide');
    const eased = X.board(ES.core.rng('e1'), Object.assign(X.fresh(), { ceil: 0, n: 31, k: 1, ease: 2 }), {});
    assert.ok(eased.eased && eased.law.sat === 4.5 && eased.corners === 1, 'a one-corner board widens its band');
    const eased4 = X.board(ES.core.rng('e2'), Object.assign(X.fresh(), { ceil: 0, n: 31, k: 4, ease: 1 }), {});
    assert.ok(eased4.eased && eased4.corners === 3 && eased4.law.sat === 3, 'one corner fewer');
  } },
  { name: 'record: clean() repairs entries, keeps a valid record as it is, refuses other versions; load() and save() use learner.state.trace.seek', fn(ES, assert) {
    const X = T(ES);
    let st = X.fresh();
    for (let i = 0; i < 50; i++) st = X.after(st, { ceil: st.ceil, corners: st.k, yard: X.isYard(st.n), cue: i % 3 ? 'level' : 'muffle' }, { finished: i % 4 !== 3, err: 0.7, ms: 20000 }, 1e12 + i).st;
    st.weeks = { on: true, goal: 120, since: '2026-12-01' }; st.sec = 3600; st.wk = { k: '2026-W49', s: 900 };
    assert.deepEqual(X.clean(JSON.parse(JSON.stringify(st))), st);
    assert.equal(st.h.length, X.TR.HIST);
    assert.equal(X.clean({ v: 2, ceil: 3 }), null);
    assert.equal(X.clean(null), null);
    const bad = X.clean({ v: 1, ceil: 'x', low: 99, k: 40, n: -3, h: [[1, 2], 'x', [1, 2, 3, 4, 5, 'a', 7, 8]], weeks: { on: 'yes', goal: 45 }, wk: { k: 3 } });
    assert.equal(bad.ceil, X.TR.R.start); assert.equal(bad.low, X.TR.R.start + 1); assert.equal(bad.k, X.TR.R.maxCorners); assert.equal(bad.n, 0);
    assert.deepEqual(bad.h, [[1, 2, 3, 4, 5, 0, 7]]); assert.deepEqual(bad.weeks, { on: false, goal: 60, since: '' }); assert.deepEqual(bad.wk, { k: '', s: 0 });
    const lr = { state: {} };
    assert.deepEqual(X.load(lr), X.fresh());
    X.save(lr, st);
    assert.deepEqual(X.load(lr), st);
    const m = X.meter(st);
    assert.ok(m.recentN === 5 && m.recent === 0.7 && m.yardN === st.y.length && m.boards === 50);
  } },
  { name: 'boards on the fixture world: the voice’s own clips, a crowd of 3–6 other talkers, practice and yardstick settings, about a third muffled from board 8, deterministic', fn(ES, assert) {
    const X = T(ES), clip = (id) => ES.data.manifest.clips[id];
    let muffled = 0, late = 0;
    for (let s = 0; s < 200; s++) {
      const st = Object.assign(X.fresh(), { n: s % 40, ceil: 3, k: 1 + (s % 6) }), b = X.board(ES.core.rng('b' + s), st, { playerSeed: 'p1' });
      assert.ok(b.live && b.voice, 'sound');
      b.live.target.clips.forEach((id) => assert.equal(clip(id).voice, b.voice));
      const seats = b.live.bed.seats;
      assert.ok(seats.length >= 3 && seats.length <= 6, 'seats ' + seats.length);
      seats.forEach((ids) => ids.forEach((id) => assert.notEqual(clip(id).voice, b.voice, 'a seat never holds the voice to follow')));
      assert.equal(b.yard, X.isYard(st.n));
      assert.equal(b.corners, b.yard ? 3 : st.k);
      assert.equal(b.ceil, b.yard ? 6 : 3);
      assert.equal(b.limitS, Math.round(Math.min(150, Math.max(45, 25 + 3 * X.pathLen(b.path.pts)))));
      assert.equal(b.live.mix.snrDb, b.ceil);
      if (b.cue === 'muffle') assert.ok(st.n >= 8 && !b.yard);
      if (st.n >= 8 && !b.yard) { late++; if (b.cue === 'muffle') muffled++; }
      const sp = X.spec(b);
      assert.ok(sp.question.slots[0].kind === 'trace' && sp.setting.focus === 'ceil' && sp.setting.dials.ceil === b.ceil && sp.meta.voices[0] === b.voice);
    }
    for (let s = 0; s < 400; s++) { late++; if (X.board(ES.core.rng('m' + s), Object.assign(X.fresh(), { n: 20 }), {}).cue === 'muffle') muffled++; }
    assert.ok(Math.abs(muffled / late - 1 / 3) < 0.06, 'muffled share ' + muffled + '/' + late);
    const pr = X.board(ES.core.rng('pr'), X.fresh(), { practice: true });
    assert.ok(pr.practice && pr.corners === 0 && pr.ceil === 12 && pr.law.sat === 3.5 && pr.cue === 'level' && pr.live.bed.seats.length === 4);
    assert.ok(pr.path.len >= 6 - 0.01, 'the practice line is at least 6 m');
    const fx = X.board(ES.core.rng('fx'), Object.assign(X.fresh(), { n: 5, ceil: -8 }), { fixed: true });
    assert.ok(fx.yard && fx.ceil === 6 && fx.corners === 3, 'a set that does not teach plays the yardstick settings');
    assert.deepEqual(X.board(ES.core.rng('same'), X.fresh(), {}), X.board(ES.core.rng('same'), X.fresh(), {}));
    assert.ok(X.clips(pr).length >= pr.live.target.clips.length);
  } },
  { name: 'a simulated tracer: the ceiling settles near the level where the player finishes about half the boards and never runs away', fn(ES, assert) {
    const X = T(ES), r = ES.core.rng('sim');
    for (const thr of [6, 0, -7, -13]) {
      let st = X.fresh(), tail = [];
      for (let i = 0; i < 160; i++) {
        const b = { ceil: st.ceil, corners: st.k - (st.ease > 0 && st.k > 1 ? 1 : 0), eased: st.ease > 0, yard: X.isYard(st.n), cue: 'level' };
        const p = 1 / (1 + Math.exp(-((b.ceil - thr) / 1.5 - 0.15 * (b.corners - 3))));
        st = X.after(st, b, { finished: r.next() < p, err: 1, ms: 1 }, i).st;
        if (i >= 100) tail.push(st.ceil);
      }
      const mean = tail.reduce((a, x) => a + x, 0) / tail.length;
      assert.ok(Math.abs(mean - thr) <= 3.5 || (thr < -15 && mean <= -14), 'player at ' + thr + ' dB: ceiling ' + mean.toFixed(1));
      assert.ok(Math.max(...tail) - Math.min(...tail) <= 8, 'it stays near: ' + Math.min(...tail) + '…' + Math.max(...tail));
    }
  } },
  { name: 'live scene helpers: the balanced mix keeps the total power and the ratio; playlists and the seated crowd place every clip at one level', fn(ES0, assert, env) {
    const { ES } = env.spawn({ scripts: env.audioScripts }), A = ES.audio, D = A.dsp;
    for (const s of [-25, -10, -3, 0, 2.5, 9, 30]) { const g = A.live.mixGains(s); assert.ok(Math.abs(g.t * g.t + g.b * g.b - 1) < 1e-12); assert.ok(Math.abs(20 * Math.log10(g.t / g.b) - s) < 1e-9); }
    const sr = 16000, tone = (f, n, a) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = a * Math.sin(2 * Math.PI * f * i / sr); return x; };
    const clips = { a: { id: 'a', x: tone(300, 8000, 0.5), lev: 20 * Math.log10(0.5 / Math.SQRT2) }, b: { id: 'b', x: tone(500, 12000, 0.05), lev: 20 * Math.log10(0.05 / Math.SQRT2) } };
    const y = A.live.build.playlist(['a', 'b', 'missing'], [200, 200], sr, D.rng('pl'), clips, -20);
    assert.equal(y.length, 8000 + 12000 + 2 * 3200);
    const lvA = 10 * Math.log10(D.meanSquare(y, 0, 8000)), lvB = 10 * Math.log10(D.meanSquare(y, 8000 + 3200, 8000 + 3200 + 12000));
    assert.ok(Math.abs(lvA + 20) < 0.05 && Math.abs(lvB + 20) < 0.05, lvA + ' ' + lvB);
    const ch = A.live.build.seats({ seats: [['a', 'b'], ['b'], ['missing']] }, 64000, sr, true, D.rng('seats'), clips);
    assert.equal(ch.length, 2); assert.equal(ch[0].length, 64000);
    assert.ok(ch.every((x) => x.every(Number.isFinite)) && D.meanSquare(ch) > 0, 'a crowd made of the two lists');
    const mono = A.live.build.seats({ seats: [['b']] }, 40000, sr, false, D.rng('m'), clips)[0];
    let pk = 0; mono.forEach((v) => { pk = Math.max(pk, Math.abs(v)); });
    assert.ok(Math.abs(pk - Math.SQRT2) < 0.01, 'each clip at 0 dB active (a sine of peak √2) before the bed is scaled: ' + pk);
  } },
  { name: 'search crowd (fix-2 task 4): each talker its own loop of its own list, lists of different lengths, every clip at one level, the crowd at the bed level', fn(ES0, assert, env) {
    const { ES } = env.spawn({ scripts: env.audioScripts }), A = ES.audio, D = A.dsp, sr = 16000;
    const tone = (f, n, a) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = a * Math.sin(2 * Math.PI * f * i / sr); return x; };
    const clip = (id, f, n, a) => ({ id, x: tone(f, n, a), lev: 20 * Math.log10(a / Math.SQRT2) });
    const clips = { a: clip('a', 300, 32000, 0.5), b: clip('b', 450, 24000, 0.05), c: clip('c', 520, 40000, 0.2), d: clip('d', 610, 28000, 0.3), e: clip('e', 700, 36000, 0.1) };
    const bed = { kind: 'seats', each: true, seats: [['a', 'b'], ['c', 'missing'], ['d', 'e'], ['b', 'c']] };
    for (const style of ['babble', 'rev', 'mod']) {
      const sl = A.live.build.seatLoops(Object.assign({ style }, bed), sr, D.rng('crowd:' + style), clips, null);
      assert.equal(sl.length, 4, style);
      const lens = sl.map((x) => x.y.length);
      assert.equal(new Set(lens).size, 4, style + ': loops of different lengths ' + lens);
      sl.forEach((x, k) => {
        const ids = bed.seats[k].filter((id) => clips[id]), speech = ids.reduce((a, id) => a + clips[id].x.length, 0);
        assert.ok(x.y.length >= speech + ids.length * 0.15 * sr - 1 && x.y.length <= speech + ids.length * 0.5 * sr + 1, style + ' seat ' + k + ' length');
        assert.ok(x.off >= 0 && x.off < x.y.length / sr && x.ms > 0 && x.y.every(Number.isFinite), style + ' seat ' + k);
        // the seam is a pause: the loop ends in silence
        if (style !== 'mod') assert.ok(Math.max(...Array.from(x.y.subarray(x.y.length - Math.round(0.1 * sr))).map(Math.abs)) < 1e-6, style + ' seat ' + k + ' seam');
      });
      if (style === 'babble') {
        // every clip at 0 dB active before scaling (a sine of peak √2): the quiet clip b as loud as the others
        let pk = 0; for (let i = 0; i < clips.b.x.length; i++) pk = Math.max(pk, Math.abs(sl[3].y[i]));
        assert.ok(Math.abs(pk - Math.SQRT2) < 0.01, 'clip b at the common level: ' + pk);
      }
      if (style === 'rev') { const fw = A.live.build.seatLoops(Object.assign({ style: 'babble' }, bed), sr, D.rng('crowd:rev'), clips, null); assert.ok(Math.abs(sl[0].y[100] - fw[0].y[clips.a.x.length - 1 - 100]) < 1e-6, 'reversed clips'); }
      // the crowd's power (mean over the ears) at the bed level, mono and stereo
      for (const stereo of [false, true]) {
        const placed = A.live.build.placeSeats(sl.map((x) => Object.assign({}, x)), sr, stereo, -26);
        const pw = placed.reduce((a, x) => a + x.g * x.g * x.ms * (x.ild * x.ild + 1 / (x.ild * x.ild)) / 2, 0);
        assert.ok(Math.abs(10 * Math.log10(pw) + 26) < 1e-6, style + (stereo ? ' stereo' : ' mono') + ' level ' + 10 * Math.log10(pw));
        if (stereo) assert.ok(placed.every((x) => Math.abs(x.itd) <= Math.round(0.0007 * sr) && x.ild >= D.db2g(-4) - 1e-9 && x.ild <= D.db2g(4) + 1e-9), 'ITD and ILD as the babble');
      }
    }
  } },
  { name: 'search crowd on the data as built: three to eight talkers reading at least 12 s each (or all their voices have), no clip twice, none of the scene’s voices, first-day packs on a first day', fn(ES0, assert, env) {
    const R = env.real ? env.real() : null;
    if (!R) return;
    const E = R.engine, C = R.data.manifest.clips, P = R.data.packs;
    let n = 0;
    for (let s = 0; s < 240; s++) {
      const packs = s % 3 ? 'all' : 'first', st = { dials: { snr: 4, decoys: s % 5, size: 1, gap: 1 }, focus: 'snr' };
      const sp = E.items.seek.make(R.core.rng('crowd:' + s), st, { breadth: [0.2, 0.5, 0.9][s % 3], playerSeed: 'c' + (s % 4), packs, headphones: !!(s % 2) });
      const L = sp.audio.live, b = L.bed;
      if (b.kind === 'pink') continue;
      n++;
      assert.ok(b.kind === 'seats' && b.each === true && ['babble', 'rev', 'mod'].includes(b.style), 'bed ' + JSON.stringify(b).slice(0, 80));
      assert.ok(b.seats.length >= 3 && b.seats.length <= 8, 'talkers ' + b.seats.length);
      const all = b.seats.flat(), scene = new Set(sp.meta.voices);
      assert.equal(new Set(all).size, all.length, 'no clip twice in a crowd');
      all.forEach((id) => { assert.equal(C[id].kind, 'sentence'); assert.ok(!scene.has(C[id].voice), 'a scene voice in the crowd'); if (packs === 'first') assert.equal(P[C[id].pack].stage, 'first', id); });
      const secs = b.seats.map((ids) => ids.reduce((a, id) => a + C[id].dur + 0.3, 0));
      assert.ok(secs.filter((x) => x >= 12).length >= Math.min(3, b.seats.length), 'seats of 12 s: ' + secs.map((x) => x.toFixed(1)));
    }
    assert.ok(n > 200, 'crowds ' + n);
  } }
];
