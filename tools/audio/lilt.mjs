#!/usr/bin/env node
// Plan 1.1 D9 lilt gate, build-time part (CONTRACTS-v1.1 §10): runs the app's own pitch-contour code
// (js/audio/dsp/psola.js, D.lilt) in Node over decoded training clips, exactly as the renderer would at 16 kHz.
// Input: a folder of raw float32 little-endian mono files <name>.f32 (16 kHz, written by tools/audio/lilt_gate.py).
// Output: <out>/<name>.k<k>.f32 per contour scale k, and one JSON line per input in <out>/info.jsonl with the input's
// median F0, its within-utterance F0 SD (semitones) and the SD measured again on each output, so the report can say
// how far the contour actually moved. Usage: node tools/audio/lilt.mjs IN_DIR OUT_DIR [k ...]   (default k: 1.5 0.25)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SR = 16000;
const [inDir, outDir, ...ks] = process.argv.slice(2);
if (!inDir || !outDir) { console.error('usage: node tools/audio/lilt.mjs IN_DIR OUT_DIR [k ...]'); process.exit(2); }
const K = (ks.length ? ks : ['1.5', '0.25']).map(Number);

const ctx = { console, Math, Float32Array, Float64Array, Int32Array, Uint8Array, Array, Object, JSON };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['dsp/core.js', 'dsp/fft.js', 'dsp/filter.js', 'dsp/psola.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'audio', f), 'utf8'), ctx, { filename: f });
}
const D = ctx.ES.audio.dsp;
if (typeof D.lilt !== 'function') { console.error('js/audio/dsp/psola.js has no D.lilt'); process.exit(1); }

fs.mkdirSync(outDir, { recursive: true });
const done = new Set();
const infoPath = path.join(outDir, 'info.jsonl');
if (fs.existsSync(infoPath)) for (const l of fs.readFileSync(infoPath, 'utf8').split('\n')) if (l.trim()) done.add(JSON.parse(l).name);
const files = fs.readdirSync(inDir).filter((f) => f.endsWith('.f32')).sort();
let n = 0;
const t0 = Date.now();
for (const f of files) {
  const name = f.slice(0, -4);
  if (done.has(name)) continue;
  const b = fs.readFileSync(path.join(inDir, f));
  const x = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
  const tr = D.pitchTrack(x, SR), info = { name, median: Math.round(tr.median * 10) / 10, sdIn: Math.round(D.f0SdSt(tr) * 1000) / 1000, out: {} };
  for (const k of K) {
    const r = D.lilt(x, SR, { k });
    const y = r.y;
    fs.writeFileSync(path.join(outDir, `${name}.k${String(k).replace('.', '')}.f32`), Buffer.from(y.buffer, y.byteOffset, y.byteLength));
    const t2 = D.pitchTrack(y, SR);
    info.out[k] = { marks: r.marks, sd: Math.round(D.f0SdSt(t2) * 1000) / 1000, median: Math.round(t2.median * 10) / 10 };
  }
  fs.appendFileSync(infoPath, JSON.stringify(info) + '\n');
  n++;
}
console.log(`lilt: ${n} clips processed (${files.length - n} already done) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
