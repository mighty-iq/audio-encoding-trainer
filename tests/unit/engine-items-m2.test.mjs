// Earshot 1.1 M2 items (CONTRACTS-v1.1 §6 m2-items; PLAN-v1.1 A1, B5, B10, D9): Crowd's level-rank roving, the noise
// mixes of Far and Echo, the always-on floor, the swell and pace dials, Strange's 'uneven' family and combined steps,
// Repair's new fill steps, Echo's longer waits, ctx.voices, setting.rotate, installLive, annotate(). Fixture and,
// when present, the data as built. Run: node tests/unit/run.mjs engine-items
import { loadEngine } from '../sim/load.mjs';
import { buildIndex, checkSpec, randomSetting } from '../sim/solver.mjs';

function load(real) { const ES = loadEngine({ realData: real }); return real && ES.data.__fixture ? null : ES; }
function both(ES) { const R = load(true); return R ? [ES, R] : [ES]; }
const tag = (ES) => (ES.data.__fixture ? 'fixture' : 'real');
const clips = (ES) => ES.data.manifest.clips;
function make(ES, ex, seed, dials, ctx = {}, extra = {}) {
  return ES.engine.items[ex].make(ES.core.rng(seed), Object.assign({ dials, focus: Object.keys(dials)[0] }, extra),
    Object.assign({ breadth: 0.3, playerSeed: 'm2', met: ES.engine.items.voices.cast().slice(0, 6) }, ctx));
}
// other voices of a Crowd spec grouped as the solver groups them (voice, shift, place)
function groups(ES, sp) {
  const C = clips(ES), g = {};
  sp.audio.parts.filter((p) => p.role === 'masker').forEach((p) => { const k = C[p.clip].voice + '|' + JSON.stringify(p.fx || null) + '|' + p.az; (g[k] = g[k] || []).push(p); });
  return Object.values(g);
}
const power = (beds) => 10 * Math.log10(beds.reduce((a, b) => a + Math.pow(10, b.db / 10), 0));
const VOICE = ['target', 'masker'];

export const tests = [
  { name: 'A1 Crowd, one other voice: the dial is the level difference, the louder voice drawn 50/50 in every bin; bed under the quieter voice', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const bins = {}, TMRS = [0, 1.5, 3, 6, 9, 12];
      let n = 0, floored = 0;
      for (let s = 0; s < 1500; s++) {
        const tmr = s % 10 === 9 ? -6 : TMRS[s % TMRS.length], sp = make(ES, 'crowd', 'a1one:' + s, { tmr, talkers: 0, similar: s % 4 }, { breadth: (s % 5) / 4, playerSeed: 'p' + (s % 7) });
        const g = groups(ES, sp), d = sp.setting.dials;
        if (g.length !== 1) continue;
        n++;
        const db = g[0][0].db;
        g[0].forEach((p) => assert.equal(p.db, db, 'one level per voice'));
        assert.ok(Math.abs(Math.abs(db) - d.tmr) < 1e-9, tag(ES) + ' |ΔL| ' + db + ' vs dial ' + d.tmr);
        if (tmr < 0) { floored++; assert.equal(d.tmr, 0); assert.deepEqual(sp.meta.limited, { tmr }); }
        assert.equal(sp.meta.levelSign, d.tmr === 0 ? 0 : db < 0 ? 1 : -1);
        assert.equal(sp.meta.levelRank, db > 1e-9 ? 2 : 1);
        assert.equal(sp.meta.maskers[0].db, db);
        assert.ok(Math.abs(sp.audio.beds[0].db - (Math.min(0, db) - 10)) < 1e-9, 'bed 10 dB under the quieter voice: ' + sp.audio.beds[0].db + ' vs ' + db);
        if (d.tmr > 0) { const B = (bins[d.tmr] = bins[d.tmr] || { n: 0, q: 0 }); B.n++; if (db > 0) B.q++; }
      }
      assert.ok(n > 1200 && floored > 100, tag(ES) + ' one-voice trials ' + n + ', floored ' + floored);
      // a follow-the-quieter (or louder) responder is right only when the target is that voice: at the B9 floor 0.5
      Object.entries(bins).forEach(([b, B]) => assert.ok(Math.abs(B.q / B.n - 0.5) <= 0.1, tag(ES) + ' tmr ' + b + ': target quieter in ' + B.q + '/' + B.n));
      // tutorials keep the voice to follow the louder one (js/ex/crowd.js captions: the other voice talks quietly)
      for (let s = 0; s < 60; s++) {
        const sp = make(ES, 'crowd', 'tut:' + s, { tmr: [12, 3, 6][s % 3], talkers: 0, similar: s % 2 }, { tutorial: true, breadth: 0 });
        groups(ES, sp).forEach((g) => g.forEach((p) => assert.ok(p.db < 0, 'tutorial: the other voice is quieter')));
      }
    }
  } },
  { name: 'A1 + R4 Crowd, two or three other voices: the ratio stops at 0 dB, each other voice within ±4 dB of −tmr, levelRank; level responders', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const offs = [], R = {}, ranks = { 1: 0, 2: 0, 3: 0, 4: 0 };
      for (let s = 0; s < 1050; s++) {
        const tmr = [-9, -3, 0, 0, 1.5, 3, 6][s % 7], sp = make(ES, 'crowd', 'a1many:' + s, { tmr, talkers: 1 + (s % 2), similar: s % 3 }, { breadth: 0.4 });
        const g = groups(ES, sp);
        if (g.length < 2) continue;
        const d = sp.setting.dials.tmr;
        assert.ok(d >= 0, tag(ES) + ' ratio below 0 dB with ' + g.length + ' other voices: ' + d);
        if (tmr < 0) { assert.equal(d, 0); assert.deepEqual(sp.meta.limited, { tmr }); }
        g.forEach((x) => { const o = x[0].db + d; assert.ok(o >= -4 - 1e-9 && o <= 4 + 1e-9, tag(ES) + ' spread ' + o); offs.push(o); });
        assert.equal(sp.meta.levelRank, 1 + g.filter((x) => x[0].db > 1e-9).length);
        assert.equal(sp.meta.levelSign, null);
        ranks[sp.meta.levelRank]++;
        assert.ok(Math.abs(sp.audio.beds[0].db - (-d - 10)) < 1e-9, 'bed under the planned level of the others');
        assert.deepEqual(sp.meta.maskerWords, sp.meta.maskers.map((m) => [m.name, m.word, m.num]));
        // level responders (expected accuracy): follow the quietest / the loudest voice, right only when the target is
        // that voice, against the B9 floor 1/(1 + k); trials where the target leads every other voice by ≥ 4 dB are
        // the audible easy end (R4: reported, not failed)
        const dbs = g.map((x) => x[0].db), k = g.length, key = (dbs.every((x) => x <= -4 + 1e-9) ? 'lead≥4' : 'tmr ' + d) + ', ' + k + ' others';
        const B = (R[key] = R[key] || { n: 0, q: 0, l: 0, floor: 1 / (1 + k) });
        B.n++; if (dbs.every((x) => x > 1e-9)) B.q++; if (dbs.every((x) => x < -1e-9)) B.l++;
      }
      const mean = offs.reduce((a, x) => a + x, 0) / offs.length;
      assert.ok(offs.length > 1200 && Math.abs(mean) < 0.35 && offs.some((o) => o < -3) && offs.some((o) => o > 3), tag(ES) + ' spread mean ' + mean);
      assert.ok(ranks[1] > 30 && ranks[2] > 30 && ranks[3] > 30, JSON.stringify(ranks));
      // the quietest-voice responder (the shortcut R4 closes) sits at or under the floor in every bin
      Object.entries(R).forEach(([b, r]) => assert.ok(r.q / r.n <= r.floor + 0.05, tag(ES) + ' ' + b + ': quietest-voice responder ' + (r.q / r.n).toFixed(3) + ' vs ' + r.floor.toFixed(3)));
      // at the planned level (0 dB) the loudest-voice responder is at the floor too; above it the target is the louder
      // voice by design (reported below)
      Object.entries(R).filter(([b]) => b.startsWith('tmr 0,')).forEach(([b, r]) => assert.ok(r.l / r.n <= r.floor + 0.05, tag(ES) + ' ' + b + ': loudest-voice responder ' + (r.l / r.n).toFixed(3)));
      if (tag(ES) === 'real') console.log('    R4 level responders (real data; quietest / loudest vs floor, n): ' + Object.entries(R).sort().map(([b, r]) => b + ' ' + (r.q / r.n).toFixed(2) + '/' + (r.l / r.n).toFixed(2) + ' vs ' + r.floor.toFixed(2) + ' (' + r.n + ')').join('; '));
    }
  } },
  { name: 'B10 similarity level 1: a same-sex voice 2–6 semitones from the target when the build has one', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const C = clips(ES), V = ES.data.voices, A = ES.engine.items.adapt;
      // R14: the other talkers come from the target's cohort, so "the build has one" means the cohort has an unused
      // same-sex voice 2–6 semitones away (as tests/sim/solver.mjs judges B10)
      const coh = (v) => (A && A.cohortOf ? A.cohortOf(v) : '') || '';
      const crowdV = [...new Set(Object.values(C).filter((c) => c.set === 'train' && ((c.kind === 'phrase' && (c.words || []).length === 3) || c.kind === 'word')).map((c) => c.voice))];
      const band = (a, b) => { const st = Math.abs(12 * Math.log2(V[a].f0 / V[b].f0)); return st >= 2 - 1e-9 && st <= 6 + 1e-9; };
      let n = 0, inBand = 0, missed = 0;
      for (let s = 0; s < 300; s++) {
        const sp = make(ES, 'crowd', 'b10:' + s, { tmr: 3, talkers: s % 3, similar: 1 }, { breadth: (s % 4) / 3 });
        if (sp.setting.dials.similar !== 1) continue;
        const tv = C[sp.audio.parts.find((p) => p.role === 'target').clip].voice, gs = groups(ES, sp), usedV = gs.map((g) => C[g[0].clip].voice);
        gs.forEach((g) => {
          const v = C[g[0].clip].voice; if (v === tv) return;
          n++; assert.equal(V[v].sex, V[tv].sex, 'same sex at level 1');
          if (band(v, tv)) inBand++;
          else if (crowdV.some((u) => u !== tv && !usedV.includes(u) && V[u] && V[u].sex === V[tv].sex && coh(u) === coh(tv) && band(u, tv))) missed++;
        });
      }
      assert.ok(n > 150 && missed / n <= 0.03, tag(ES) + ' level-1 voices 2–6 st: ' + inBand + '/' + n + ', out of band while the cohort had one: ' + missed);
    }
  } },
  { name: 'A1 Far and Echo: a fresh mix each trial (babble, ssn|mod|rev, a recording on about 45 % of trials at 10–30 % from an offset: R7), one tilt, powers add up to the dial', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const C = clips(ES);
      for (const ex of ['far', 'echo']) {
        const kinds = {}, ids = {}, byKind = {};
        let rec = 0;
        for (let s = 0; s < 360; s++) {
          const dl = ex === 'far' ? { dist: s % 11, rt60: s % 9, noise: -6 + (s % 37) } : { snr: -8 + (s % 29), details: s % 4, rate: 0, delay: 0 };
          const sp = make(ES, ex, 'a1mix:' + ex + ':' + s, dl, { breadth: (s % 5) / 4 }), b = sp.audio.beds, want = ex === 'far' ? -dl.noise : -dl.snr;
          assert.ok(Math.abs(power(b) - want) < 0.02, tag(ES) + ' ' + ex + ' total ' + power(b).toFixed(3) + ' vs ' + want);
          assert.ok(b.every((x) => x.tilt === b[0].tilt) && Math.abs(b[0].tilt) <= 3, 'one tilt within ±3: ' + b.map((x) => x.tilt));
          const tv = C[sp.audio.parts.find((p) => p.role === 'target').clip].voice, syn = b.filter((x) => ['ssn', 'mod', 'rev'].includes(x.kind));
          assert.equal(syn.length, 1, 'one synthetic noise'); kinds[syn[0].kind] = (kinds[syn[0].kind] || 0) + 1;
          b.filter((x) => x.clips).forEach((x) => {
            const vs = x.clips.map((id) => C[id].voice);
            assert.ok(x.clips.length >= 3 && new Set(vs).size === vs.length && !vs.includes(tv) && x.clips.every((id) => C[id].kind === 'sentence'), x.kind + ' talkers ' + vs);
          });
          const amb = b.filter((x) => x.kind === 'ambience');
          assert.ok(amb.length <= 1);
          if (amb.length) {
            rec++; const a = amb[0], share = Math.pow(10, (a.db - want) / 10);
            assert.ok(share >= 0.1 - 0.002 && share <= 0.3 + 0.002, 'recording share ' + share);
            assert.ok(a.offset >= 0 && a.offset <= C[a.bed].dur + 1e-9, 'offset ' + a.offset);
            assert.deepEqual(sp.meta.bed, { id: a.bed, offset: a.offset });
            ids[a.bed] = (ids[a.bed] || 0) + 1; (byKind[C[a.bed].bed] = byKind[C[a.bed].bed] || new Set()).add(a.bed);
            if (ex === 'far') assert.ok(!a.room && b.filter((x) => x !== a).every((x) => x.room === true), 'Far: babble and synthetic noise in the room');
          } else assert.equal(sp.meta.bed, null);
          assert.equal(sp.meta.masker.mix.length, b.length); assert.equal(sp.meta.masker.tilt, b[0].tilt);
        }
        // R7: a recording on about 45 % of trials (binomial, 360 trials: 162 ± 4 SD)
        assert.ok(Math.abs(rec - 0.45 * 360) <= 4 * Math.sqrt(360 * 0.45 * 0.55), ex + ' recordings ' + rec + ' of 360');
        ['ssn', 'mod', 'rev'].forEach((k) => assert.ok((kinds[k] || 0) > 70, tag(ES) + ' ' + ex + ' ' + k + ': ' + JSON.stringify(kinds)));
        // no recording is heard on more than its planned share: the ids of one kind come up about equally often
        Object.values(byKind).forEach((set) => {
          const a = [...set].map((id) => ids[id]), tot = a.reduce((x, y) => x + y, 0), e = tot / a.length;
          a.forEach((k) => assert.ok(Math.abs(k - e) <= 4 * Math.sqrt(e) + 2, tag(ES) + ' ' + ex + ' bed counts ' + a));
        });
      }
    }
  } },
  { name: 'A1 floor: every voice of every training trial (cues: the floor only); none on yardstick sets or with setting.live false', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const st = (ex, s) => randomSetting(ES, ex, ES.core.rng('fl:' + ex + ':' + s));
      for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices']) {
        if (!ES.engine.items[ex].ready()) continue;
        for (let s = 0; s < 60; s++) {
          const r = st(ex, s), task = ex === 'voices' ? ['who', 'find', 'meet'][s % 3] : undefined;
          const sp = make(ES, ex, 'fl:' + ex + ':' + s, r.dials, { breadth: r.breadth, headphones: r.hp, task });
          sp.audio.parts.forEach((p) => {
            assert.deepEqual(p.live && p.live.floor, { db: 1.5, m: 0.1 }, tag(ES) + ' ' + ex + ' ' + p.role + ' without the floor');
            if (p.role === 'cue') assert.deepEqual(Object.keys(p.live), ['floor'], 'a cue gets the floor only');
          });
          assert.deepEqual(sp.setting.live.floor, { db: 1.5, m: 0.1 });
          for (const extra of [{ yardstick: true }, { live: false }]) {
            const y = ES.engine.items[ex].make(ES.core.rng('fl:' + ex + ':' + s), Object.assign({ dials: r.dials, focus: Object.keys(r.dials)[0] }, extra), { breadth: r.breadth, headphones: r.hp, task, met: ES.engine.items.voices.cast().slice(0, 6) });
            // nothing but the condition the dials name (Strange's uneven pace, Repair's fade) moves there
            y.audio.parts.forEach((p) => assert.ok(!p.live || (!p.live.floor && ((ex === 'strange' && p.live.pace) || (ex === 'repair' && p.live.swell))), ex + ' moves on a yardstick set: ' + JSON.stringify(p.live)));
            assert.equal(y.setting.live.floor, null);
            if (extra.yardstick) assert.equal(y.meta.yardstick, true);
          }
        }
      }
      const sk = make(ES, 'seek', 'fl:seek', { snr: 3, decoys: 1, size: 1, gap: 1 });
      assert.ok(sk.audio.parts.length === 0 && !sk.meta.live, 'Seek plays a live scene: no part.live');
    }
  } },
  { name: 'D9 swell and pace: one distribution for every voice of the mix, shapes, keyword dips, direct sound in Far, Echo caps, stress', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const C = clips(ES), shapes = { target: {}, masker: {} };
      for (let s = 0; s < 300; s++) {
        const sw = 1 + (s % 5), pc = s % 6, sp = make(ES, 'crowd', 'd9:' + s, { tmr: 3, talkers: s % 3, similar: s % 3, swell: sw, pace: pc }, { breadth: 0.5 });
        const voices = sp.audio.parts.filter((p) => VOICE.includes(p.role));
        voices.forEach((p) => {
          assert.equal(p.live.swell.range, [0, 3, 6, 9, 12, 15][sw]);
          assert.deepEqual(p.live.pace, pc ? { m: [0, 0.2, 0.35, 0.5, 0.65, 0.75][pc] } : undefined);
          shapes[p.role][p.live.swell.shape] = (shapes[p.role][p.live.swell.shape] || 0) + 1;
          if (p.live.swell.at !== undefined) {
            const c = C[p.clip], k = c.wt.findIndex((w) => p.live.swell.at >= w[0] - 1e-9 && p.live.swell.at <= w[1] + 1e-9);
            assert.ok(k >= 0 && (c.kind !== 'phrase' || k === 1 || k === 2), tag(ES) + ' dip/lean off a keyword: ' + k);
          }
        });
        assert.equal(sp.meta.stress, pc >= 3, 'stress from ±50 %');
        assert.deepEqual(sp.setting.dials.swell, sw);
      }
      ['drift', 'trail', 'dip', 'lean'].forEach((k) => {
        const t = shapes.target[k] / Object.values(shapes.target).reduce((a, x) => a + x, 0), m = shapes.masker[k] / Object.values(shapes.masker).reduce((a, x) => a + x, 0);
        assert.ok(Math.abs(t - 0.25) < 0.08 && Math.abs(m - 0.25) < 0.08, tag(ES) + ' shape ' + k + ' target ' + t.toFixed(2) + ' others ' + m.toFixed(2));
      });
      const named = make(ES, 'crowd', 'd9named', { tmr: 3, talkers: 2, similar: 0 }, {}, { live: { floor: { db: 1.5, m: 0.1 }, swell: { range: 9, shape: 'trail' }, pace: { m: 0.35 } } });
      named.audio.parts.filter((p) => VOICE.includes(p.role)).forEach((p) => { assert.deepEqual(p.live.swell, { range: 9, shape: 'trail' }); assert.deepEqual(p.live.pace, { m: 0.35 }); });
      // Far: the swell moves the direct sound in the room; the close-up replay is the same voice without the room flag
      const far = make(ES, 'far', 'd9far', { dist: 5, rt60: 4, noise: 10, swell: 3 });
      const t = far.audio.parts.find((p) => p.role === 'target'), near = far.feedback.replays.find((r) => /close/i.test(r.label)).audio.parts[0];
      assert.ok(t.live.swell.direct === true && t.live.swell.range === 9 && near.live.swell.range === 9 && near.live.swell.direct === undefined);
      assert.deepEqual(far.audio.parts.find((p) => p.role === 'cue').live, { floor: { db: 1.5, m: 0.1 } });
      // Echo: pace to ±35 %; swell 6 dB and pace ±20 % while the rate dial is above normal (meta.limited)
      const e1 = make(ES, 'echo', 'd9echo', { snr: 5, details: 0, rate: 0, delay: 0, swell: 5, pace: 2 });
      assert.ok(e1.audio.parts[0].live.swell.range === 15 && e1.audio.parts[0].live.pace.m === 0.35 && !e1.meta.stress);
      const e2 = make(ES, 'echo', 'd9echo', { snr: 5, details: 0, rate: 2, delay: 0, swell: 5, pace: 2 });
      assert.ok(e2.audio.parts[0].live.swell.range === 6 && e2.audio.parts[0].live.pace.m === 0.2, JSON.stringify(e2.audio.parts[0].live));
      assert.deepEqual(e2.meta.limited, { swell: 5, pace: 2 }); assert.equal(e2.setting.dials.swell, 2); assert.equal(e2.setting.dials.pace, 1);
    }
  } },
  { name: 'Strange: the uneven family (pace in babble, stress from ±50 %) and two combined top steps per family (B5)', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const E = ES.engine, M = [0.2, 0.2, 0.35, 0.35, 0.35, 0.35, 0.5, 0.65, 0.75], N = [null, 10, 10, 6, 3, 0, 0, 0, -3];
      for (let l = 0; l < 9; l++) {
        const sp = make(ES, 'strange', 'un:' + l, { uneven: l });
        assert.equal(sp.meta.family, 'uneven'); assert.deepEqual(sp.audio.parts[0].live.pace, { m: M[l] });
        assert.equal(sp.meta.stress, l >= 6); assert.deepEqual(sp.setting.live.pace, { m: M[l] });
        if (N[l] === null) assert.equal(sp.audio.beds.length, 0); else assert.ok(sp.audio.beds[0].kind === 'babble' && sp.audio.beds[0].db === -N[l]);
        assert.ok(/uneven talker/.test(sp.meta.levelLabel));
      }
      const top = (f, k) => { const d = E.dialDef('strange', f); return make(ES, 'strange', 'b5:' + f + k, { [f]: d.max - k }); };
      const fx = (sp) => (sp.audio.parts[0].fx || []).map((x) => x.type).join('+');
      assert.equal(fx(top('fast', 0)), 'wsola+band'); assert.equal(top('fast', 0).audio.parts[0].fx[0].rate, 3);
      assert.equal(fx(top('phone', 1)), 'wsola+band'); assert.equal(top('phone', 0).audio.parts[0].fx[0].rate, 1.5); assert.equal(top('phone', 0).audio.beds[0].kind, 'pink');
      assert.ok(top('muffled', 0).audio.beds[0].db === -6 && top('muffled', 0).audio.parts[0].fx[0].f === 550);
      assert.ok(top('vocoded', 1).audio.beds[0].db === -10 && top('vocoded', 1).audio.parts[0].fx[0].bands === 6);
      for (const f of ['whisper', 'accent']) {
        const sp = top(f, 0);
        if (f === 'accent' && !sp.meta.relaxed.every((r) => !/accent →/.test(r))) continue;
        assert.ok(sp.audio.room && sp.audio.room.rt60 === 0.8 && sp.audio.parts[0].room && sp.audio.beds.every((b) => b.room), f + ' in a room');
        assert.equal(sp.audio.beds[0].db, f === 'accent' ? 3 : 0);
      }
      E.dials.strange.forEach((d) => assert.ok(d.levels.length === d.values.length && d.max === d.values.length - 1, d.id));
    }
  } },
  { name: 'Repair: the word fades out, a second word lost, babble behind (B5, D9); the whole-sentence replay keeps the floor only', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const C = clips(ES);
      for (let s = 0; s < 120; s++) {
        const fill = 3 + (s % 4), sp = make(ES, 'repair', 'rp:' + s, { gap: s % 6, context: s % 3, gate: s % 5, fill }, { breadth: (s % 3) / 2 });
        const p = sp.audio.parts[0], c = C[p.clip], masks = p.fx.filter((x) => x.type === 'mask'), k = sp.meta.key, w = c.wt[k];
        assert.ok(masks[0].t1 <= w[1] + 1e-3 && masks[0].t0 >= w[0] - 0.0605, 'the key word is the first mask');
        if (fill >= 4) {
          const last = k === c.words.length - 1, sw = p.live.swell;
          assert.equal(sw.range, 12); assert.equal(sw.shape, last ? 'trail' : 'dip');
          if (!last) assert.ok(sw.at >= w[0] && sw.at <= w[1]);
        } else assert.ok(!p.live.swell);
        if (fill >= 5) {
          assert.ok(sp.meta.lost2 && sp.meta.lost2.index !== k && Math.abs(sp.meta.lost2.index - k) >= 1, JSON.stringify(sp.meta.lost2));
          const w2 = c.wt[sp.meta.lost2.index];
          assert.equal(masks.length, 2); assert.ok(masks[1].t0 <= w2[0] + 1e-3 && masks[1].t1 >= w2[1] - 1e-3 && masks[1].fill === 'silence');
          const hit = c.words.filter((x, i) => c.wt[i][0] < masks[1].t1 && c.wt[i][1] > masks[1].t0);
          assert.equal(hit.length, 1, 'the second mask covers one word');
          assert.ok((sp.feedback.text.match(/\[/g) || []).length === 2);
          assert.ok(!sp.question.slots[0].options.map((o) => o.toLowerCase()).includes(sp.meta.lost2.word.toLowerCase()));
        } else { assert.equal(sp.meta.lost2, null); assert.equal(masks.length, 1); }
        if (fill === 6) assert.ok(sp.audio.beds.length === 1 && sp.audio.beds[0].kind === 'babble' && sp.audio.beds[0].db === -6);
        else assert.equal(sp.audio.beds.length, 0);
        const clear = sp.feedback.replays.find((r) => /whole/i.test(r.label)).audio.parts[0];
        assert.ok(!clear.fx && clear.live && !clear.live.swell && clear.live.floor);
      }
    }
  } },
  { name: 'Echo waits up to 20 s (B5); phrases name every new level', fn(ES, assert) {
    assert.equal(make(ES, 'echo', 'dl5', { snr: 6, details: 0, rate: 0, delay: 5 }).question.delayMs, 20000);
    assert.equal(make(ES, 'echo', 'dl4', { snr: 6, details: 0, rate: 0, delay: 4 }).question.delayMs, 15000);
    const P = ES.engine.dialPhrase;
    assert.equal(P('crowd', 'tmr', 6, { talkers: 0 }), 'the two voices 6 dB apart, either one louder');
    assert.equal(P('crowd', 'tmr', 0, { talkers: 0 }), 'the two voices equally loud');
    assert.equal(P('crowd', 'tmr', -2, { talkers: 1 }), 'the voice you follow 2 dB quieter than the others');
    assert.equal(P('crowd', 'tmr', 0, { talkers: 1 }), 'the voices about level');
    assert.equal(P('crowd', 'tmr', 6, { talkers: 2 }), 'the voice you follow about 6 dB louder than the others');
    assert.deepEqual(ES.engine.deliver('crowd', { tmr: -5, talkers: 2, similar: 0 }), { tmr: 0, talkers: 2, similar: 0 });
    assert.equal(ES.engine.limits.hardAny('crowd', 'tmr'), 0);
    assert.equal(P('crowd', 'swell', 3), 'loudness moving by 9 dB'); assert.equal(P('crowd', 'pace', 0), 'a steady pace');
    assert.equal(P('repair', 'fill', 5), 'the lost word fading out and a second word lost');
    assert.equal(P('strange', 'uneven', 2), 'an uneven talker, +10 dB'); assert.equal(P('strange', 'fast', 9), 'speech at 3× speed on a thin phone line');
    assert.equal(P('strange', 'phone', 7), 'a phone call with a bad line, talking fast'); assert.equal(P('strange', 'muffled', 8), 'speech muffled to 550 Hz in babble, +6 dB');
    assert.equal(P('echo', 'delay', 5), 'a 20 s wait before the questions');
  } },
  { name: 'annotate(): per-slot offsets from the render report, the bed as delivered, what the renderer drew', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const I = ES.engine.items, fake = (sp, f) => ({ parts: sp.audio.parts.map((p, i) => ({ role: p.role, words: I.common.clipWords(p.clip).map((w, k) => ({ w, offsetDb: f(i, k) })), live: { pace: { hz: 1 + i / 10 } } })),
        beds: sp.audio.beds.map((b) => (b.kind === 'ambience' ? { kind: 'ambience', id: b.bed, offset: b.offset } : { kind: b.kind })) });
      const cr = make(ES, 'crowd', 'an:c', { tmr: 3, talkers: 1, similar: 0 });
      const feat = I.annotate(cr, fake(cr, (i, k) => 10 * i + k));
      cr.meta.scoredAt.forEach((sa, j) => assert.equal(cr.meta.offsets[j], 10 * sa[0][0] + sa[0][1][0]));
      assert.deepEqual(feat.offsets, cr.meta.offsets); assert.equal(feat.levelRank, cr.meta.levelRank);
      assert.ok(cr.meta.live.parts.every((lp) => lp.drawn && lp.drawn.pace.hz === 1 + lp.i / 10));
      const ec = make(ES, 'echo', 'an:e', { snr: 3, details: 2, rate: 0, delay: 0 });
      I.annotate(ec, fake(ec, (i, k) => k));
      ec.meta.scoredAt.forEach((sa, j) => { if (!sa) return; const ws = sa[0][1]; assert.equal(ec.meta.offsets[j], Math.round(ws.reduce((a, x) => a + x, 0) / ws.length * 100) / 100); });
      assert.ok(ec.meta.scoredAt.filter(Boolean).length >= 1, 'echo details found in the message');
      if (ec.meta.bed) assert.equal(ec.meta.bed.id, ec.audio.beds.find((b) => b.kind === 'ambience').bed);
      // every scored slot of every keyword exercise is placed in a target part
      for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices']) for (let s = 0; s < 40; s++) {
        const r = randomSetting(ES, ex, ES.core.rng('sa:' + ex + s)), sp = make(ES, ex, 'sa:' + ex + s, r.dials, { breadth: r.breadth, task: ex === 'voices' ? ['who', 'find'][s % 2] : undefined });
        assert.equal(sp.meta.scoredAt.length, sp.question.slots.length, ex);
        sp.meta.scoredAt.forEach((sa, j) => {
          if (ex === 'echo' && !sa) return;
          assert.ok(sa && sa.length && sa.every((pw) => sp.audio.parts[pw[0]].role === 'target'), tag(ES) + ' ' + ex + ' slot ' + j + ' ' + JSON.stringify(sa));
          if (ex !== 'voices' || sp.meta.task === 'find') {
            const ws = I.common.clipWords(sp.audio.parts[sa[0][0]].clip), said = sa[0][1].map((k) => ws[k]).join(' ');
            assert.equal(said, I.common.norm(sp.question.slots[j].answer), ex + ' scored words');
          }
        });
      }
    }
  } },
  { name: 'ctx.voices: the target comes from the named talkers, else meta.relaxed says so', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const C = clips(ES);
      for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek']) {
        if (!ES.engine.items[ex].ready()) continue;
        let hit = 0, n = 0;
        for (let s = 0; s < 30; s++) {
          const r = randomSetting(ES, ex, ES.core.rng('cv:' + ex + s)), task = ex === 'voices' ? ['who', 'find'][s % 2] : undefined;
          const first = make(ES, ex, 'cv0:' + ex + s, r.dials, { breadth: r.breadth, task }), v = first.meta.voices[0];
          const sp = make(ES, ex, 'cv1:' + ex + s, r.dials, { breadth: r.breadth, task, voices: [v] });
          n++; if (sp.meta.voices[0] === v) hit++; else assert.ok(sp.meta.relaxed.includes('voices'), ex + ' missed ' + v + ' without saying so');
        }
        assert.ok(hit / n >= 0.9, tag(ES) + ' ' + ex + ' target from ctx.voices ' + hit + '/' + n);
        const none = make(ES, ex, 'cvx:' + ex, randomSetting(ES, ex, ES.core.rng('cvx' + ex)).dials, { voices: ['no.such.voice'], task: ex === 'voices' ? 'who' : undefined });
        assert.ok(none.meta.relaxed.includes('voices'), ex + ' relaxed');
      }
    }
  } },
  { name: 'A1 lead-ins vary: 0–0.3 s more before the voices, every part moved together; tutorials keep their timing', fn(ES, assert) {
    const seen = new Set();
    for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices']) for (let s = 0; s < 20; s++) {
      const r = randomSetting(ES, ex, ES.core.rng('li:' + ex + s)), ctx = { breadth: r.breadth, task: ex === 'voices' ? 'who' : undefined };
      const sp = make(ES, ex, 'li:' + ex + s, r.dials, ctx), L = sp.meta.leadIn;
      assert.ok(L >= 0 && L <= 0.3, ex + ' lead-in ' + L); seen.add(L);
      const t = make(ES, ex, 'li:' + ex + s, r.dials, Object.assign({ tutorial: true }, ctx));
      assert.equal(t.meta.leadIn, 0);
      sp.audio.parts.forEach((p, i) => assert.ok(Math.abs(p.at - L - t.audio.parts[i].at) < 1e-6 || ex === 'voices', ex + ' part ' + i + ' moved by the lead-in'));
    }
    assert.ok(seen.size > 15, 'lead-ins drawn per trial: ' + seen.size);
  } },
  { name: 'Crowd with headphones: setting.rotate === false keeps the scene unrotated', fn(ES, assert) {
    let turned = 0;
    for (let s = 0; s < 80; s++) {
      const dl = { tmr: 3, talkers: 1, similar: 0, space: 2 };
      const a = make(ES, 'crowd', 'rot:' + s, dl, { headphones: true, breadth: 0.9 }, { rotate: false });
      assert.equal(a.audio.parts.find((p) => p.role === 'target').az, 0);
      if (make(ES, 'crowd', 'rot:' + s, dl, { headphones: true, breadth: 0.9 }).audio.parts.find((p) => p.role === 'target').az !== 0) turned++;
    }
    assert.ok(turned > 40, 'rotation otherwise: ' + turned);
  } },
  { name: 'installLive(): the live dials join the exercises once, with margins, only when a learner asks for them', fn(ES0, assert) {
    const D0 = loadEngine({ files: ['js/engine/dials.js'] }).engine;
    assert.ok(!D0.dials.crowd.some((d) => d.live) && D0.live.installed() === false, 'dials.js alone installs nothing');
    D0.installLive(); D0.installLive();
    assert.deepEqual(D0.dials.crowd.filter((d) => d.live).map((d) => d.id), ['swell', 'pace']);
    const ES = loadEngine({}), E = ES.engine;
    // the learner installs them at load (handshake, requests 2026-12-03 15:36) and keeps them out of its active set
    // until a context's kind has entered (m1-engine's stage machine)
    assert.ok(E.live.installed(), 'installed by the learner at load');
    if (E.learner && typeof E.learner.active === 'function') assert.ok(!E.learner.active('crowd', { ctxKey: 'crowd' }).some((d) => d.live), 'live dials out of the active set');
    E.installLive();
    assert.deepEqual(E.dials.crowd.filter((d) => d.live).map((d) => d.id), ['swell', 'pace']);
    assert.deepEqual(E.dials.far.filter((d) => d.live).map((d) => d.id), ['swell']);
    assert.deepEqual(E.dials.echo.filter((d) => d.live).map((d) => [d.id, d.max]), [['swell', 5], ['pace', 2]]);
    E.dials.crowd.filter((d) => d.live).forEach((d) => { assert.ok(d.start === 0 && d.comfort === 0 && d.margin > 0 && d.kind === 'ord' && d.dir === 1, d.id); });
    assert.deepEqual(E.deliver('echo', { snr: 3, details: 0, rate: 1, delay: 0, swell: 4, pace: 2 }), { snr: 3, details: 0, rate: 1, delay: 0, swell: 2, pace: 1 });
    assert.deepEqual(E.deliver('crowd', { tmr: -4, talkers: 0, similar: 1, swell: 5, pace: 5 }), { tmr: 0, talkers: 0, similar: 1, swell: 5, pace: 5 });
    // with the dials installed, trials with every live level pass the solver
    const X = buildIndex(ES);
    for (const ex of ['crowd', 'far', 'echo']) for (let s = 0; s < 60; s++) {
      const r = randomSetting(ES, ex, ES.core.rng('il:' + ex + s)), sp = make(ES, ex, 'il:' + ex + s, r.dials, { breadth: r.breadth, headphones: r.hp });
      const errs = checkSpec(ES, X, sp); assert.equal(errs.length, 0, ex + ': ' + errs.join('; '));
    }
  } }
];
