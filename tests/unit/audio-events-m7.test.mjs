// Earshot 1.2, M7 fix round (fixE12): event levels against the target voice (DECISIONS 2026-12-17 17:37 UTC; RV12-claims
// C12-02; R18 §5.1): surprise trials made by the real flow on the data as built (Crowd, Far, Repair, Conversation; Soft
// and Full; rungs 1–5; speakers and headphones), rendered through ES.audio.render in Node (synthetic clips on the
// manifest's word times stand in for the MP3s). Every event: its loudest 0.4 s over the voice's active level as asked
// (unless a ceiling lowered it, which the report says), Soft at most +3 dB and Full at most +10 dB over the voice, the
// mix's rules as ceilings (peaks at most −5 dBFS and +15 dB over the mix's active level, the mix limiter idle), and a
// no-cover event's delivered end before the next key word. Run: node tests/unit/run.mjs audio-events-m7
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
// harmonic bursts on the clip's word times (else speech-like sound); recorded beds: pink noise (as engine-events.test)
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
const T0 = Date.UTC(2026, 11, 7, 17, 0, 0), DAY = 864e5;
const SUR = (mode) => ({ mode, kinds: {}, myCall: 'juniper', unlocked: { crowd: 'x', far: 'x' }, stops: [] });
/** Event trials of a pressure-like set (every trial after the first two planned) at `rung`. */
function eventTrials(ES, ex, mode, rung, seed, hp, want) {
  const E = ES.engine; let t = T0;
  const lr = E.learner.create(null, () => t);
  lr.state.seed = seed; lr.state.first = T0 - 9 * DAY; lr.state.ev = { [ex]: { r: rung, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {}, pv: 2 } };
  const sc = E.flow.start(ex, { learner: lr, seed, surprise: SUR(mode), pressure: { target: 0.6 }, trials: 12, headphones: hp }), out = [];
  let spec;
  while ((spec = E.flow.next(sc)) && out.length < want) {
    if (spec.audio.events && !spec.meta.catch) out.push(spec);
    E.flow.answer(sc, spec, { picks: spec.question.slots.map((s) => s.answer) });
    t += 7000;
  }
  return out;
}

export const tests = [
  { name: 'levels re the voice across exercises, modes, rungs and spatial modes; the mix rules as ceilings; no-cover events end before the next key word', async fn(ES, assert) {
    stub(ES);
    const A = ES.audio, D = A.dsp, E = ES.engine, bad = [], T = { tail: D.SOURCE_TAIL };
    const st = { n: 0, capped: 0, maxErr: 0, maxPeak: -99, maxOverMix: -99, soft: -99, full: -99, voice: [], kinds: {}, renders: 0, limiter: 0 };
    const cases = [];
    for (const ex of ['crowd', 'far', 'repair', 'conversation']) {
      cases.push([ex, 'soft', 1, false], [ex, 'soft', 2, true], [ex, 'full', 3, false], [ex, 'full', 4, true], [ex, 'full', 5, false]);
    }
    for (const [ex, mode, rung, hp] of cases) {
      for (const spec of eventTrials(ES, ex, mode, rung, 'lv:' + ex + mode + rung, hp, 2)) {
        const res = await A.render(spec.audio, { seed: String(spec.seed), stems: true }), r = res.report;
        st.renders++;
        if (r.limitDb < -1e-9) { st.limiter++; bad.push(ex + ' the mix limiter acted: ' + r.limitDb); }
        const vDb = D.activeDb(res.stems.target, SR, T), outDb = r.outDb;
        st.voice.push(vDb - outDb);
        (r.events || []).forEach((e) => {
          if (e.kind === 'jump') return;                // a jump is a rise of the beds (checked by the engine's cap)
          st.n++; st.kinds[e.kind] = (st.kinds[e.kind] || 0) + 1;
          const capped = e.capDb < -0.05;
          if (capped) st.capped++;
          else { const err = Math.abs(e.db - e.asked); st.maxErr = Math.max(st.maxErr, err); if (err > 0.3) bad.push(ex + ' ' + e.kind + ' asked ' + e.asked + ' got ' + e.db); }
          st.maxPeak = Math.max(st.maxPeak, e.peakDb); st.maxOverMix = Math.max(st.maxOverMix, e.peakDb - outDb);
          if (e.peakDb > -5 + 1e-6) bad.push(ex + ' peak ' + e.peakDb);
          if (e.peakDb - outDb > 15 + 1e-6) bad.push(ex + ' peak over the mix ' + (e.peakDb - outDb));
          if (mode === 'soft') { st.soft = Math.max(st.soft, e.db); if (e.db > 3 + 0.05) bad.push(ex + ' soft ' + e.db); }
          else { st.full = Math.max(st.full, e.db); if (e.db > 10 + 0.05) bad.push(ex + ' full ' + e.db); }
        });
        // the event stem's loudest 0.4 s over the voice, measured on the stems, is the reported level (one event)
        const ev0 = (r.events || []).filter((e) => e.kind !== 'jump');
        if (ev0.length === 1 && res.stems.event) {
          const m = D.loudest(res.stems.event, SR, 0.4).db - vDb;
          if (Math.abs(m - ev0[0].db) > 0.1) bad.push(ex + ' stem level ' + m.toFixed(2) + ' vs report ' + ev0[0].db);
        }
        // a no-cover event's delivered end comes before the next key word (report times)
        if (spec.meta.ev.rung <= 2) {
          E.events.tag(spec, r);
          (spec.meta.tags || []).forEach((tg) => { if (tg === 'during') bad.push(ex + ' r' + spec.meta.ev.rung + ' a scored word under the delivered event'); });
        }
      }
    }
    const vs = st.voice.slice().sort((a, b) => a - b), med = vs[vs.length >> 1];
    console.log('    ' + st.renders + ' renders, ' + st.n + ' events (' + Object.entries(st.kinds).map(([k, v]) => k + ' ' + v).join(', ') + '); capped by a ceiling ' + st.capped +
      '; max |delivered − asked| uncapped ' + st.maxErr.toFixed(3) + ' dB; max over the voice Soft ' + st.soft.toFixed(2) + ', Full ' + st.full.toFixed(2) +
      '; max peak ' + st.maxPeak.toFixed(2) + ' dBFS, ' + st.maxOverMix.toFixed(2) + ' dB over the mix; voice re the mix median ' + med.toFixed(2) + ' dB (' + vs[0].toFixed(2) + '…' + vs[vs.length - 1].toFixed(2) + '); limiter acted ' + st.limiter);
    assert.deepEqual(bad, [], bad.slice(0, 6).join('; '));
    assert.ok(st.n >= 30 && st.renders >= 30, 'enough renders: ' + st.renders + ' / ' + st.n);
  } }
,
  { name: 'talkers who pause keep their speech level and their turns (RV12-code L6): the target as without the pauses, later turns move with the one that paused', async fn(ES, assert) {
    stub(ES);
    const A = ES.audio, D = A.dsp, E = ES.engine, diffs = [], bad = [];
    for (const [ex, hp, k0] of [['far', false, 0], ['crowd', false, 1], ['conversation', false, 2], ['conversation', true, 3]]) for (let k = k0; k < k0 + 40 && diffs.length < 6; k += 10) {
      if (diffs.found && diffs.found[ex + hp]) break;
      let t = T0;
      const lr = E.learner.create(null, () => t);
      lr.state.seed = 'l6' + k; lr.state.first = T0 - 9 * DAY; lr.state.ev = { [ex]: { r: 5, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {}, pv: 2 } };
      const sc = E.flow.start(ex, { learner: lr, seed: 'l6:' + ex + k, surprise: SUR('full'), pressure: { target: 0.6 }, trials: 8, headphones: hp });
      let spec, done = false;
      while ((spec = E.flow.next(sc)) && !done) {
        if (spec.audio.events) {
          spec.audio.events.forEach((e) => { if (e.kind !== 'jump') e.db = 10; });        // loud enough to make the talkers pause
          const r1 = await A.render(spec.audio, { seed: String(spec.seed) });
          if (r1.report.pauses && r1.report.pauses.length) {
            // the same trial without its events, with the same length rule (a dynamic scene with no effect)
            const a0 = JSON.parse(JSON.stringify(spec.audio)); delete a0.events; delete a0.react; a0.lean = true;
            const r0 = await A.render(a0, { seed: String(spec.seed) });
            diffs.push(r1.report.targetDb - r0.report.targetDb); diffs.found = Object.assign(diffs.found || {}, { [ex + hp]: 1 });
            // turns: no two parts of the voice(s) to follow overlap by more than they did without the pauses
            const span = (rep) => rep.parts.map((p, i) => ({ i, role: p.role, w: p.words || [] })).filter((x) => (x.role === 'target' || x.role === 'cue') && x.w.length)
              .map((x) => [x.w[0].t0, x.w[x.w.length - 1].t1]).sort((a, b) => a[0] - b[0]);
            const ov = (sp) => sp.slice(1).map((x, j) => sp[j][1] - x[0]);
            const o0 = ov(span(r0.report)), o1 = ov(span(r1.report));
            o1.forEach((v, j) => { if (v > (o0[j] || 0) + 0.05) bad.push(ex + ': turn ' + (j + 1) + ' overlaps the one before by ' + v.toFixed(2) + ' s (without the pauses ' + (o0[j] || 0).toFixed(2) + ')'); });
            done = true;
          }
        }
        E.flow.answer(sc, spec, { picks: spec.question.slots.map((q) => q.answer) });
        t += 7000;
      }
    }
    console.log('    paused renders ' + diffs.length + '; target level with − without the pauses: ' + diffs.map((d) => d.toFixed(2)).join(', ') + ' dB');
    assert.ok(diffs.length >= 3, 'renders whose talkers paused: ' + diffs.length);
    assert.deepEqual(bad, [], bad.join('; '));
    assert.ok(diffs.every((d) => Math.abs(d) <= 0.25), 'the speech keeps its level (within 0.25 dB): ' + diffs.map((d) => d.toFixed(2)).join(', '));
  } }
];
