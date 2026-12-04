// Measured rooms (plan 1.1 D3; brief m23-audio task 2): the 16-bit PCM WAV room responses read exactly in JS (every
// browser gets the same samples), D.irMeasures agrees with tools/audio/rooms.py on the shipped responses, and a room
// built from a measured response renders and reports the response's own rt60 and direct-to-reverberant ratio.
// Run: node tests/unit/run.mjs audio-rooms
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SR, near, stubAssets } from './audio-helpers.mjs';

async function audioScripts(env) {
  const { scriptList } = await import(pathToFileURL(path.join(env.ROOT, 'tools', 'build-index.mjs')).href);
  return ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')));
}
export async function setup(env) {
  const { ES, errors } = env.spawn({ scripts: (await audioScripts(env)).concat(['data/manifest.js', 'audio/pack-rooms.js']) });
  if (errors.length) throw errors[0].error;
  return ES;
}

// A WAV file: fmt (PCM 1, float 3, or extensible 0xFFFE with that sub-format), an odd-sized LIST chunk, data.
function wav({ sr = 16000, ch = 1, bits = 16, tag = 1, ext = false, frames }) {
  const B = bits / 8, data = Buffer.alloc(frames.length * ch * B), list = Buffer.from('LIST\x03\x00\x00\x00abc\x00', 'latin1');
  frames.forEach((fr, i) => fr.forEach((v, c) => {
    const o = (i * ch + c) * B;
    if (tag === 3) data.writeFloatLE(v, o); else if (B === 1) data.writeUInt8(v + 128, o); else if (B === 2) data.writeInt16LE(v, o); else if (B === 3) data.writeIntLE(v, o, 3); else data.writeInt32LE(v, o);
  }));
  const fmt = Buffer.alloc(ext ? 48 : 24);
  fmt.write('fmt ', 0, 'latin1'); fmt.writeUInt32LE(ext ? 40 : 16, 4); fmt.writeUInt16LE(ext ? 0xFFFE : tag, 8); fmt.writeUInt16LE(ch, 10);
  fmt.writeUInt32LE(sr, 12); fmt.writeUInt32LE(sr * ch * B, 16); fmt.writeUInt16LE(ch * B, 20); fmt.writeUInt16LE(bits, 22);
  if (ext) { fmt.writeUInt16LE(22, 24); fmt.writeUInt16LE(bits, 26); fmt.writeUInt16LE(tag, 32); }
  const head = Buffer.alloc(12); head.write('RIFF', 0, 'latin1'); head.write('WAVE', 8, 'latin1');
  const dh = Buffer.alloc(8); dh.write('data', 0, 'latin1'); dh.writeUInt32LE(data.length, 4);
  const out = Buffer.concat([head, fmt, list, dh, data]); out.writeUInt32LE(out.length - 8, 4);
  return new Uint8Array(out);
}
const decode16 = (b64) => { const b = Buffer.from(b64, 'base64'); const n = (b.length - 44) / 2, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(44 + 2 * i) / 32768; return x; };
const ROOMS = (ES) => Object.keys(ES.packs.rooms).sort();

export const tests = [
  { name: 'WAV reader: 16-bit exact (v / 32768), stereo, 24-bit, float, extensible, odd chunks; anything else -> null', fn(ES, assert) {
    const R = ES.audio.assets._wavRead, vals = [0, 1, -1, 32767, -32768, 12345, -23456, 77];
    const m = R(wav({ frames: vals.map((v) => [v]) }));
    assert.equal(m.sr, 16000); assert.equal(m.chs.length, 1);
    assert.deepEqual(Array.from(m.chs[0]), vals.map((v) => Math.fround(v / 32768)));
    const st = R(wav({ ch: 2, sr: 44100, frames: [[100, -100], [32767, -32768]] }));
    assert.ok(st.sr === 44100 && st.chs.length === 2 && st.chs[1][1] === -1 && st.chs[0][0] === Math.fround(100 / 32768), 'stereo');
    const b24 = R(wav({ bits: 24, frames: [[8388607], [-8388608], [-1]] }));
    assert.deepEqual(Array.from(b24.chs[0]), [Math.fround(8388607 / 8388608), -1, Math.fround(-1 / 8388608)]);
    const fl = R(wav({ bits: 32, tag: 3, frames: [[0.25], [-0.5]] }));
    assert.deepEqual(Array.from(fl.chs[0]), [0.25, -0.5]);
    const ex = R(wav({ ext: true, frames: [[16384]] }));
    assert.equal(ex.chs[0][0], 0.5, 'extensible PCM');
    assert.equal(R(wav({ bits: 8, frames: [[1], [-1]] })), null, '8-bit (decodeAudioData reads it)');
    assert.equal(R(new Uint8Array([0xff, 0xfb, 0x90, 0x64].concat(new Array(60).fill(0)))), null, 'MP3 frame');
    assert.equal(R(wav({ ext: true, tag: 2, frames: [[1]] })), null, 'ADPCM sub-format');
  } },
  { name: 'assets: a 16-kHz WAV clip is read in JS (no decodeAudioData); another rate goes to decodeAudioData', async fn(ES0, assert, env) {
    const s = env.spawn({ scripts: await audioScripts(env) }), ES = s.ES, A = ES.audio, calls = [];
    s.win.atob = (x) => Buffer.from(x, 'base64').toString('binary');
    s.win.OfflineAudioContext = function (ch, len, sr) { this.sampleRate = sr || 16000; };
    s.win.OfflineAudioContext.prototype.decodeAudioData = function (ab) {
      calls.push(ab.byteLength); const data = new Float32Array(10).fill(0.5);
      return Promise.resolve({ duration: 10 / this.sampleRate, sampleRate: this.sampleRate, numberOfChannels: 1, length: 10, getChannelData: () => data });
    };
    const b64 = (u) => Buffer.from(u).toString('base64');
    ES.packs = { p: { 'r.a': b64(wav({ frames: [[0], [16384], [-16384], [0]] })), 'r.b': b64(wav({ sr: 44100, frames: [[1], [2]] })) } };
    ES.data = { manifest: { clips: { 'r.a': { pack: 'p', kind: 'rir', fmt: 'wav' }, 'r.b': { pack: 'p', kind: 'rir', fmt: 'wav' } } } };
    const c = await A.assets.clip('r.a');
    assert.deepEqual(Array.from(c.x), [0, 0.5, -0.5, 0]);
    assert.equal(c.sr, 16000); assert.equal(calls.length, 0, 'JS reader');
    const b = await A.assets.samples('r.b');
    assert.ok(b.length === 10 && calls.length === 1, 'decodeAudioData for a 44.1-kHz WAV');
    const stt = A.assets.stats();
    assert.ok(stt.wav === 1 && stt.decodes === 2, JSON.stringify(stt));
  } },
  { name: 'the shipped room responses: 16 kHz mono at the manifest length; D.irMeasures = tools/audio/rooms.py (DRR 0.05 dB, EDT 3 %; T20 3 %, church 8 % when the broadband T20 ships)', fn(ES, assert) {
    const D = ES.audio.dsp, man = ES.data.manifest.clips, R = ES.audio.assets._wavRead, ids = ROOMS(ES);
    assert.equal(ids.length, 20);
    let worst = { drr: 0, edt: 0, rt: 0, rtChurch: 0 };
    for (const id of ids) {
      const w = R(new Uint8Array(Buffer.from(ES.packs.rooms[id], 'base64'))), c = man[id];
      assert.ok(w && w.sr === SR && w.chs.length === 1 && Math.abs(w.chs[0].length / SR - c.dur) < 0.001, id + ' format');
      const m = D.irMeasures(w.chs[0], SR, { cut: true });
      assert.equal(m.k, 16, id + ': the direct sound 1 ms after the start (rooms.py keeps 1 ms before it)');
      worst.drr = Math.max(worst.drr, Math.abs(m.drr - c.drr)); worst.edt = Math.max(worst.edt, Math.abs(m.edt / c.edt - 1));
      // S11-09: the manifest's rt60 is now T_mid (500 Hz and 1 kHz octaves); D.irMeasures gives the broadband T20, which the
      // manifest does not carry (rooms.py checks it at build time), so T20 is compared only when rt60bb ships
      const k = /church/.test(id) ? 'rtChurch' : 'rt'; if (typeof c.rt60bb === 'number') worst[k] = Math.max(worst[k], Math.abs(m.rt60 / c.rt60bb - 1));
    }
    assert.ok(worst.drr <= 0.05 && worst.edt <= 0.03 && worst.rt <= 0.03 && worst.rtChurch <= 0.08, JSON.stringify(worst));
  } },
  { name: 'D.irMeasures on a synthetic exponential decay: T20, EDT and DRR as built (noise floor found without cut)', fn(ES, assert) {
    const D = ES.audio.dsp, r = D.rng('irm'), rt = 0.6, n = Math.round(1.6 * SR), h = new Float32Array(n);
    for (let i = 40; i < n; i++) h[i] = D.gauss(r) * Math.exp(-6.9078 * (i - 40) / (rt * SR)) * 0.05 + D.gauss(r) * 1e-5;
    h[16] = 1; // direct sound
    const m = D.irMeasures(h, SR);
    let eD = 0, eR = 0; for (let i = 0; i < 56; i++) eD += h[i] * h[i]; for (let i = 56; i < m.end; i++) eR += h[i] * h[i];
    assert.equal(m.k, 16);
    near(assert, m.drr, 10 * Math.log10(eD / eR), 1e-6, 'drr');
    near(assert, m.rt60 / rt, 1, 0.05, 'T20 / rt60');
    assert.ok(m.end < n - SR * 0.2, 'stops at the noise floor: end ' + m.end + ' of ' + n);
  } },
  { name: 'measured room: delivers and reports the response DRR at its distance, 6 dB less per doubling, its rt60 (manifest values)', async fn(ES, assert) {
    const man = ES.data.manifest.clips, ids = ['air.aachen.rir.booth-1', 'air.aachen.rir.lecture-3', 'air.aachen.rir.stairway-2', 'air.aachen.rir.church-6'];
    const extra = {}, meta = {};
    ids.forEach((id) => { extra[id] = decode16(ES.packs.rooms[id]); meta[id] = man[id]; });
    const { A, D } = stubAssets(ES, extra, meta);
    const drrOf = (res) => { let d = 0, r = 0; res.stemList.forEach((s) => { if (s.role !== 'target') return; const e = D.energy(s.ch); if (s.kind === 'dir') d += e; else if (s.kind === 'rev') r += e; }); return 10 * Math.log10(d / r); };
    for (const id of ids) {
      const c = man[id];
      for (const spatial of ['mono', 'ild']) {
        const res = await A.render({ audio: { spatial, room: { ir: id }, parts: [{ clip: 't', at: 0.2, db: 0, role: 'target', room: true, az: 30 }] } }, { seed: 4, stems: 'all' });
        const rep = res.report;
        assert.deepEqual(rep.warnings, [], id + ' warnings');
        near(assert, drrOf(res), c.drr, 0.05, id + ' ' + spatial + ': delivered DRR = the response DRR');
        near(assert, rep.drrDb, c.drr, 0.011, id + ': report.drrDb');
        near(assert, rep.rt60, c.rt60, 0.006, id + ': report.rt60');
        near(assert, rep.parts[0].dist, c.room.dist, 1e-9, id + ': the part sits where the microphone was');
        near(assert, rep.dc, c.room.dist * Math.pow(10, c.drr / 20), 0.011, id + ': dc');
        assert.deepEqual(rep.ir, { ids: [id], from: 'manifest', rt60: c.rt60, edt: c.edt, drr: c.drr, c50: c.c50, dist: c.room.dist, size: c.room.size, name: c.room.name });
        assert.equal(rep.parts[0].airDb, 0, id + ': no extra air absorption at the measured distance');
      }
      const far = await A.render({ audio: { spatial: 'mono', room: { ir: id, dist: 2 * c.room.dist }, parts: [{ clip: 't', at: 0.2, db: 0, role: 'target', room: true }] } }, { seed: 4, stems: 'all' });
      const air = far.report.parts[0].airDb || 0;
      near(assert, drrOf(far), c.drr - 6.0206 + air, 0.05, id + ': twice as far, 6 dB less (air ' + air + ' dB)');
      near(assert, far.report.drrDb, c.drr - 6.0206, 0.011, id + ': report at twice the distance');
    }
  } },
  { name: 'measured room without metadata: measured on the response at the asked distance; rt60 in the spec is ignored with a warning; a missing response warns', async fn(ES, assert) {
    const man = ES.data.manifest.clips, id = 'air.aachen.rir.office-2', x = decode16(ES.packs.rooms[id]), D = ES.audio.dsp;
    const { A } = stubAssets(ES, { [id]: x }, {});
    const res = await A.render({ audio: { spatial: 'mono', room: { ir: id, dist: 3, rt60: 0.2 }, parts: [{ clip: 't', at: 0.2, db: 0, role: 'target', room: true }] } }, { seed: 2, stems: 'all' });
    const m = D.irMeasures(x, SR, { cut: true }), rep = res.report;
    assert.equal(rep.ir.from, 'response'); assert.equal(rep.ir.dist, null);
    near(assert, rep.ir.drr, man[id].drr, 0.05, 'drr measured here');
    near(assert, rep.drrDb, m.drr, 0.011, 'the response DRR at the asked distance');
    near(assert, rep.rt60, m.rt60, 0.006, 'rt60 measured here');
    assert.ok(rep.warnings.some((w) => /room\.rt60 0\.2 s ignored/.test(w)), JSON.stringify(rep.warnings));
    const miss = await A.render({ audio: { spatial: 'mono', room: { ir: 'nope', rt60: 0.5, dist: 2 }, parts: [{ clip: 't', at: 0.2, db: 0, role: 'target', room: true }] } }, { seed: 2 });
    assert.ok(miss.report.warnings.some((w) => /measured room response unavailable/.test(w)) && miss.report.ir === undefined, JSON.stringify(miss.report.warnings));
  } },
  { name: 'measured room: babble and ssn beds in the room keep their SNR; two responses give L and R', async fn(ES, assert) {
    const man = ES.data.manifest.clips, a = 'air.aachen.rir.meeting-1', b = 'air.aachen.rir.meeting-3';
    const { A, D } = stubAssets(ES, { [a]: decode16(ES.packs.rooms[a]), [b]: decode16(ES.packs.rooms[b]) }, { [a]: man[a], [b]: man[b] });
    for (const bed of [{ kind: 'babble', clips: ['b1', 'b2', 'b3'], db: -3, room: true }, { kind: 'ssn', db: 2, room: true }]) {
      const res = await A.render({ audio: { spatial: 'ild', room: { ir: [a, b] }, parts: [{ clip: 't', at: 0.3, db: 0, role: 'target', room: true }], beds: [bed] } }, { seed: 6, stems: true });
      const rep = res.report, sp = rep.span.map((t) => Math.round(t * SR));
      const snr = D.activeDb(res.stems.target, SR, { tail: D.SOURCE_TAIL }) - D.rmsDb(res.stems.bed, sp[0], sp[1]);
      near(assert, snr, -bed.db, 0.05, bed.kind + ' in a measured room: SNR');
      assert.deepEqual(rep.warnings, []);
      assert.deepEqual(rep.ir.ids, [a, b]);
      near(assert, rep.ir.drr, (man[a].drr + man[b].drr) / 2, 0.001, 'drr of the pair');
      const L = res.stems.target[0], R = res.stems.target[1];
      let dot = 0, ll = 0, rr = 0; for (let i = 0; i < L.length; i++) { dot += L[i] * R[i]; ll += L[i] * L[i]; rr += R[i] * R[i]; }
      assert.ok(dot / Math.sqrt(ll * rr) < 0.999, 'ears differ (' + (dot / Math.sqrt(ll * rr)).toFixed(4) + ')');
    }
  } }
];
