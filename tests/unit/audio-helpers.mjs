// Shared helpers for the audio unit tests (not a test file itself). MIT licence.
import { deflateSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const SR = 16000;
export function near(assert, a, b, tol, what) { assert.ok(Math.abs(a - b) <= tol, `${what}: ${(+a).toFixed(3)} vs ${(+b).toFixed(3)} (tol ${tol})`); }

/** Speech-like synthetic clip: harmonic source, syllable envelope, pauses (as in audio-render.test.mjs). */
export function speechlike(D, sec, f0, seed) {
  const n = Math.round(sec * SR), y = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = f0 * (1 + 0.05 * Math.sin(2 * Math.PI * 0.8 * t));
    ph += 2 * Math.PI * f / SR;
    let v = 0; for (let k = 1; k * f0 < 3500; k++) v += Math.sin(k * ph) / k;
    const syl = Math.max(0, Math.sin(2 * Math.PI * 3.5 * t + seed)) ** 0.7, gap = (t % 1.1) > 0.85 ? 0 : 1;
    y[i] = 0.05 * v * syl * gap * (t > 0.05 && t < sec - 0.05 ? 1 : 0);
  }
  return y;
}
/** "Words" as harmonic bursts with 8 ms ramps between silences; returns {x, words: [[t0, t1] s]}. */
export function burstClip(D, seed, dur = 2.4) {
  const r = D.rng('b' + seed), words = []; let t = 0.15;
  while (t < dur) { const L = 0.18 + 0.2 * r.next(); words.push([t, t + L]); t += L + 0.1 + 0.12 * r.next(); }
  const n = Math.round((t + 0.15) * SR), x = new Float32Array(n), f0 = 110 + 60 * r.next();
  for (const [a, b] of words) {
    const ia = Math.round(a * SR), ib = Math.round(b * SR), R = Math.round(0.008 * SR);
    for (let i = ia; i < ib; i++) {
      const u = (i - ia) / SR; let v = 0;
      for (let k = 1; k * f0 < 3000; k++) v += Math.sin(2 * Math.PI * k * f0 * u + k) / k;
      x[i] = 0.1 * v * Math.min(1, (i - ia) / R, (ib - 1 - i) / R);
    }
  }
  return { x, words };
}
/** Replace ES.audio.assets by synthetic clips (plus `extra` {id: Float32Array}); meta {id: manifest entry}. */
export function stubAssets(ES, extra = {}, meta = {}) {
  const A = ES.audio, D = A.dsp, clips = {};
  [['t', 1.8, 130, 1], ['m1', 1.6, 210, 2], ['m2', 1.7, 100, 3], ['b1', 2.5, 115, 4], ['b2', 2.6, 170, 5], ['b3', 2.4, 145, 6]]
    .forEach(([id, s, f0, seed]) => { clips[id] = speechlike(D, s, f0, seed); });
  const amb = D.scale(D.pink(4 * SR, D.rng('amb')), 0.03);
  for (let k = 0; k < 12; k++) { const p = Math.round((0.2 + 0.3 * k) * SR); for (let i = 0; i < 400; i++) amb[p + i] += 0.6 * Math.exp(-i / 60) * (i % 2 ? 1 : -1); }
  clips.amb = amb;
  const ir = new Float32Array(Math.round(0.6 * SR)), r = D.rng('ir');
  for (let i = 40; i < ir.length; i++) ir[i] = (r.next() - 0.5) * Math.exp(-i / (0.08 * SR)) * 0.3;
  ir[40] = 1; clips.ir = ir;
  Object.assign(clips, extra);
  A.assets = {
    sampleRate: () => SR,
    samples: (id) => clips[id] ? Promise.resolve(clips[id]) : Promise.reject(new Error('missing clip ' + id)),
    level: (id) => clips[id] ? Promise.resolve(D.activeDb(clips[id], SR, { tail: D.SOURCE_TAIL })) : Promise.reject(new Error('missing clip ' + id)),
    meta: (id) => meta[id] || null
  };
  A.native.makeBuffer = (chs, sr) => ({ numberOfChannels: chs.length, sampleRate: sr, length: chs[0].length, duration: chs[0].length / sr, getChannelData: (c) => chs[c] });
  return { A, D, clips };
}
/** FNV-1a over the float32 bytes of every channel of a buffer-like object. */
export function hashBuf(buf) {
  let h = 2166136261 >>> 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const x = buf.getChannelData(c), u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; }
  }
  return h.toString(16);
}
/** Load core ns/util/rng and every js/audio script into THIS realm, bound to a plain window object: global lookups
    (Math etc.) are then as fast as in a browser, unlike inside a node:vm context. Used for timing tests. */
export async function loadMainRealm(ROOT) {
  const { scriptList } = await import(pathToFileURL(path.join(ROOT, 'tools', 'build-index.mjs')).href);
  const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')));
  const win = { performance: globalThis.performance, navigator: { userAgent: 'node' }, location: { search: '', hash: '', protocol: 'file:' }, setTimeout, clearTimeout, console };
  win.window = win;
  for (const rel of scripts) new Function('window', 'globalThis', fs.readFileSync(path.join(ROOT, rel), 'utf8'))(win, win);
  return win.ES;
}
/** Energy-based word edges in y near approximate spans (s): 2 ms frames, threshold 20 dB under the word's peak, the
    search window bounded by the midpoints to the neighbouring words. An alignment independent of any time map. */
export function detectWords(y, approx) {
  const F = 32, res = [];
  for (let k = 0; k < approx.length; k++) {
    const [a, b] = approx[k], pa = k ? (approx[k - 1][1] + a) / 2 : 0, nb = k + 1 < approx.length ? (b + approx[k + 1][0]) / 2 : 1e9;
    const lo = Math.max(0, Math.round(Math.max(a - 0.06, pa) * SR / F)), hi = Math.min(Math.floor(y.length / F) - 1, Math.round(Math.min(b + 0.06, nb) * SR / F));
    const e = []; let mx = 0;
    for (let f = lo; f <= hi; f++) { let s = 0; for (let i = f * F; i < (f + 1) * F; i++) s += y[i] * y[i]; e.push(s); if (s > mx) mx = s; }
    const th = mx * 0.01; let p = 0, q = e.length - 1;
    while (p < e.length && e[p] < th) p++;
    while (q > p && e[q] < th) q--;
    res.push([(lo + p) * F / SR, (lo + q + 1) * F / SR]);
  }
  return res;
}

// ---- How fast is this machine? (C-10) The render budgets are milliseconds on "a desktop CPU"; a slower host must not fail
// them and a faster one must not hide a slow-down. A fixed piece of work is timed beside every measurement: packing 256 KB
// with zlib, native code, so that neither the app's code nor the state of the JIT compiler changes its speed (a loop in
// JavaScript took 2.7 or 3.5 ms by what had run before it). REF_MS is its time on the machine the budgets were set on.
// Times are process CPU time, which other programs inflate little.
export const REF_MS = 3.65;
export const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const refBytes = Buffer.alloc(1 << 18);
for (let i = 0, v = 7; i < refBytes.length; i++) { v = (v * 48271) % 2147483647; refBytes[i] = 64 + (v % 23) * ((i >> 9) % 3); }
export const refWork = () => deflateSync(refBytes, { level: 6 }).length;
/** How many times slower than the reference machine this one is right now (fastest of n runs). */
export function slowness(n = 15) {
  let m = Infinity;
  for (let i = 0; i < n; i++) { const c = cpuMs(); refWork(); m = Math.min(m, cpuMs() - c); }
  return m / REF_MS;
}
