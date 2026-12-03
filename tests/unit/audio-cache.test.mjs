// ES.audio.assets memory budget (brief m23-audio task 1): bytes of decoded samples (40 MiB by default), recorded beds
// of >= 20 s kept as 16-bit samples and decoded once a session (they leave only after every other clip, or beyond
// their share of the budget), excerpts read from them without a float copy of the bed, and D.loopTo unchanged for
// float input. A fake OfflineAudioContext "decodes" payloads 'n=<samples>;s=<seed>' into seeded noise.
// Run: node tests/unit/run.mjs audio-cache
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SR, near, speechlike } from './audio-helpers.mjs';

async function audioScripts(env) {
  const { scriptList } = await import(pathToFileURL(path.join(env.ROOT, 'tools', 'build-index.mjs')).href);
  return ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')));
}
const MIB = 1048576;
const payload = (n, seed) => Buffer.from('n=' + n + ';s=' + seed).toString('base64');
// A fresh realm with fake Web Audio, clips {id: [seconds, kind, seed]} in one pack, and a registry of exact arrays.
async function fresh(env, clips, exact = {}) {
  const s = env.spawn({ scripts: await audioScripts(env) }), ES = s.ES, A = ES.audio, D = A.dsp, log = [];
  s.win.atob = (x) => Buffer.from(x, 'base64').toString('binary');
  s.win.OfflineAudioContext = function (ch, len, sr) { this.sampleRate = sr || SR; };
  s.win.OfflineAudioContext.prototype.decodeAudioData = function (ab) {
    const txt = Buffer.from(new Uint8Array(ab)).toString('latin1'), m = /^n=(\d+);s=(.+)$/.exec(txt);
    let data;
    if (exact[txt]) data = exact[txt];
    else { const n = +m[1], r = D.rng('fake:' + m[2]); data = new Float32Array(n); for (let i = 0; i < n; i++) data[i] = 0.1 * D.gauss(r); }
    log.push(txt);
    return Promise.resolve({ duration: data.length / SR, sampleRate: SR, numberOfChannels: 1, length: data.length, getChannelData: () => data });
  };
  A.native.makeBuffer = (chs, sr) => ({ numberOfChannels: chs.length, sampleRate: sr, length: chs[0].length, duration: chs[0].length / sr, getChannelData: (c) => chs[c] });
  ES.packs = { p: {} };
  ES.data = { manifest: { clips: {} } };
  for (const [id, [sec, kind, seed]] of Object.entries(clips)) {
    ES.packs.p[id] = payload(Math.round(sec * SR), seed || id);
    ES.data.manifest.clips[id] = { pack: 'p', kind: kind || 'sentence', dur: sec };
  }
  return { ES, A, D, log };
}
// 1.0's loop (commit 9731331), kept here to prove the new one gives the same floats.
function loopTo10(x, n, offset, xf) {
  const m = x.length, y = new Float32Array(n);
  if (!m) return y;
  xf = Math.max(0, Math.min(xf == null ? 0 : xf | 0, m >> 2));
  let step = m - xf, pos = -((offset | 0) % step), i;
  while (pos < n) {
    for (i = 0; i < m; i++) {
      const o = pos + i;
      if (o < 0) continue;
      if (o >= n) break;
      let g = 1;
      if (xf && i < xf) g = Math.sin(0.5 * Math.PI * (i + 0.5) / xf);
      else if (xf && i >= m - xf) g = Math.cos(0.5 * Math.PI * (i - (m - xf) + 0.5) / xf);
      y[o] += x[i] * g;
    }
    pos += step;
  }
  return y;
}

export const tests = [
  { name: 'D.loopTo: the same floats as the 1.0 loop (offsets, wraps, crossfades); 16-bit input with its scale', async fn(ES0, assert, env) {
    const { D } = await fresh(env, {}), r = D.rng('loop');
    for (let k = 0; k < 60; k++) {
      const m = 1 + Math.floor(r.next() * 3000), x = new Float32Array(m);
      for (let i = 0; i < m; i++) x[i] = D.gauss(r);
      const n = Math.floor(r.next() * 9000), off = Math.floor(r.next() * 5 * m), xf = [0, 1, 7, 160, 900][k % 5];
      const a = D.loopTo(x, n, off, xf), b = loopTo10(x, n, off, xf);
      assert.ok(a.length === b.length && a.every((v, i) => Object.is(v, b[i])), `case ${k}: m ${m} n ${n} off ${off} xf ${xf}`);
      const q = Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 8000)))), f = Float32Array.from(q, (v) => v / 8000);
      const c = D.loopTo(q, n, off, xf, 1 / 8000), d = D.loopTo(f, n, off, xf);
      let worst = 0; for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(c[i] - d[i]));
      assert.ok(worst < 1e-6, `16-bit case ${k}: ${worst}`);
    }
  } },
  { name: 'budget in bytes: least recently used clips leave first; setLimit(seconds) still works; stats', async fn(ES0, assert, env) {
    const clips = {}; for (let i = 0; i < 20; i++) clips['c' + i] = [1, 'sentence'];
    const { A } = await fresh(env, clips);
    assert.equal(A.assets.limitBytes, 40 * MIB);
    assert.equal(A.assets.setLimitBytes(10 * 4 * SR), 640000);
    for (let i = 0; i < 20; i++) { await A.assets.clip('c' + i); if (i >= 3) await A.assets.clip('c0'); } // c0 stays in use
    const st = A.assets.stats();
    assert.ok(st.bytes <= 640000 && st.decoded === 10 && st.bytes === 10 * 4 * SR, JSON.stringify(st));
    assert.ok(A.assets.stats().decodes === 20, 'each clip decoded once so far');
    await A.assets.clip('c0'); assert.equal(A.assets.stats().decodes, 20, 'c0 kept (recently used)');
    await A.assets.clip('c1'); assert.equal(A.assets.stats().decodes, 21, 'c1 had left (least recently used)');
    assert.equal(A.assets.setLimit(5), 5); assert.equal(A.assets.limitBytes, 5 * 4 * SR);
    assert.ok(A.assets.stats().bytes <= 5 * 4 * SR && A.assets.stats().limitSec === 5);
    for (const k of ['seconds', 'clips', 'bytes', 'limitBytes', 'beds', 'decodes', 'bedDecodes', 'hits', 'evictions', 'decodeMs', 'syncMs', 'peakBytes']) assert.ok(k in st, 'stats.' + k);
  } },
  { name: 'a 60-s bed is kept as 16-bit samples: half the memory, floats within half a step, level = its RMS; a 10-s bed stays float', async fn(ES0, assert, env) {
    const { A, D } = await fresh(env, { bed: [60, 'bed', 'b'], short: [10, 'bed', 'c'] });
    const c = await A.assets.clip('bed'), st = A.assets.stats();
    assert.ok(Object.prototype.toString.call(c.i16) === '[object Int16Array]' && c.i16.length === 60 * SR && c.chs === null, 'stored as 16-bit');
    assert.ok(st.beds.n === 1 && st.beds.bytes === 2 * 60 * SR && st.bytes === 2 * 60 * SR, JSON.stringify(st));
    const r = D.rng('fake:b'), orig = new Float32Array(60 * SR); for (let i = 0; i < orig.length; i++) orig[i] = 0.1 * D.gauss(r);
    let worst = 0, ss = 0; for (let i = 0; i < orig.length; i++) { worst = Math.max(worst, Math.abs(c.x[i] - orig[i])); ss += orig[i] * orig[i]; }
    assert.ok(worst <= c.scale / 2 + 1e-7, 'within half a step: ' + worst + ' vs step ' + c.scale);
    near(assert, c.lev, 10 * Math.log10(ss / orig.length), 1e-6, 'level = RMS');
    const s1 = await A.assets.samples('bed'), s2 = await A.assets.samples('bed');
    assert.ok(s1 !== s2 && s1.length === 60 * SR, 'samples() of a 16-bit bed is a copy');
    const sh = await A.assets.clip('short');
    assert.ok(sh.i16 === null && sh.chs && sh.x === sh.chs[0], 'a 10-s bed (the Lab probe bed) stays float');
  } },
  { name: 'beds stay decoded while speech comes and goes; beyond their share the least recently used bed leaves', async fn(ES0, assert, env) {
    const clips = { b1: [60, 'bed'], b2: [60, 'bed'], b3: [60, 'bed'], b4: [60, 'bed'] };
    for (let i = 0; i < 300; i++) clips['s' + i] = [3, 'sentence'];
    const { A } = await fresh(env, clips);
    for (let i = 0; i < 300; i++) { await A.assets.clip('s' + i); if (i % 50 === 0) await A.assets.clip('b' + (1 + (i / 50) % 3)); }
    let st = A.assets.stats();
    assert.ok(st.bytes <= 40 * MIB && st.evictions > 0 && st.beds.n === 3 && st.bedDecodes === 3, JSON.stringify(st));
    for (const b of ['b1', 'b2', 'b3']) await A.assets.clip(b);
    assert.equal(A.assets.stats().bedDecodes, 3, 'no bed decoded twice');
    A.assets.setLimitBytes(10 * MIB); // beds may hold 6 MiB = three 60-s beds
    st = A.assets.stats();
    assert.ok(st.beds.n === 3 && st.bytes <= 10 * MIB, JSON.stringify(st));
    await A.assets.clip('b1'); await A.assets.clip('b4');
    st = A.assets.stats();
    assert.ok(st.beds.n === 3 && st.beds.bytes <= 0.6 * 10 * MIB, JSON.stringify(st));
    await A.assets.clip('b1'); assert.equal(A.assets.stats().bedDecodes, 4, 'b1 (used last) kept');
    await A.assets.clip('b2'); assert.equal(A.assets.stats().bedDecodes, 5, 'b2 (least recently used) had left');
  } },
  { name: 'pinned clips stay; a clip released while decoding still reaches its caller; clear()', async fn(ES0, assert, env) {
    const clips = {}; for (let i = 0; i < 8; i++) clips['c' + i] = [1, 'sentence'];
    const { A } = await fresh(env, clips);
    A.assets.setLimit(3);
    await A.assets.clip('c0'); A.assets.pin(['c0']);
    for (let i = 1; i < 8; i++) await A.assets.clip('c' + i);
    const d0 = A.assets.stats().decodes; await A.assets.clip('c0');
    assert.equal(A.assets.stats().decodes, d0, 'pinned c0 kept');
    const p = A.assets.clip('c1'); A.assets.release(['c1']);
    const c1 = await p; assert.ok(c1.x.length === SR, 'released while decoding: still resolved');
    A.assets.clear(); assert.equal(A.assets.stats().bytes, 0);
  } },
  { name: 'render: an ambience excerpt read from a 16-bit bed equals the float bed to >= 80 dB (dry, stereo, in a room)', async fn(ES0, assert, env) {
    const t = speechlike(null, 1.8, 130, 1), r = new Float32Array(60 * SR);
    const { A, D } = await fresh(env, { t: [1.8, 'sentence'], bed: [60, 'bed'] }, { ['n=' + t.length + ';s=t']: t, ['n=' + r.length + ';s=bed']: r });
    const rr = D.rng('amb'); for (let i = 0; i < r.length; i++) r[i] = 0.05 * D.gauss(rr) * (1 + 0.5 * Math.sin(i / 900));
    const specs = [{ spatial: 'mono', parts: [{ clip: 't', at: 0.2, db: 0, role: 'target' }], beds: [{ kind: 'ambience', bed: 'bed', db: -3, offset: 31.25 }] },
      { spatial: 'ild', parts: [{ clip: 't', at: 0.2, db: 0, role: 'target' }], beds: [{ kind: 'ambience', bed: 'bed', db: 2, offset: 59.5 }] },
      { spatial: 'mono', room: { rt60: 0.7, dist: 3, size: 'medium', seed: 2 }, parts: [{ clip: 't', at: 0.2, db: 0, role: 'target', room: true }], beds: [{ kind: 'ambience', bed: 'bed', db: 0, room: true, offset: 12 }] }];
    const real = A.assets, flt = { sampleRate: () => SR, meta: (id) => real.meta(id),
      samples: (id) => Promise.resolve(id === 'bed' ? r : t), level: (id) => Promise.resolve(D.activeDb(id === 'bed' ? r : t, SR, { tail: D.SOURCE_TAIL })) };
    for (const spec of specs) {
      A.assets = real; const a = await A.render({ audio: spec }, { seed: 9, stems: true });
      A.assets = flt; const b = await A.render({ audio: spec }, { seed: 9, stems: true });
      A.assets = real;
      assert.equal(a.report.beds[0].offset, spec.beds[0].offset);
      let e = 0, s = 0; const x = a.stems.bed, y = b.stems.bed;
      for (let c = 0; c < 2; c++) for (let i = 0; i < x[c].length; i++) { e += (x[c][i] - y[c][i]) ** 2; s += y[c][i] ** 2; }
      assert.ok(10 * Math.log10(e / s) < -80, spec.spatial + (spec.room ? ' room' : '') + ': ' + (10 * Math.log10(e / s)).toFixed(1) + ' dB');
      near(assert, a.report.snrDb, b.report.snrDb, 0.001, 'same SNR');
    }
    assert.equal(A.assets.stats().bedDecodes, 1, 'the bed decoded once for three renders');
  } }
];
