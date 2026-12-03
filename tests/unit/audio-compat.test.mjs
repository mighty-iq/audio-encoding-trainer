// 1.0 compatibility (CONTRACTS-v1.1 §4: "a 1.0 spec renders exactly as before, bit-identical where no new field is
// set"). The hashes below were taken from the 1.0 audio code (commit 9731331) on these specs and synthetic clips.
// If a Node/V8 upgrade ever changes Math results, re-run this file against 9731331 (git worktree) before updating them.
// One deliberate change (brief m23-audio, 2026-12-03): 'measured ir'. A measured room now keeps the response's own
// rt60 and direct-to-reverberant ratio (plan 1.1 D3; render-prep.js roomModel) instead of the synthetic critical
// distance of room.size, so that spec sounds different. No 1.0 trial used a measured response (1.0 shipped none).
// Run: node tests/unit/run.mjs audio-compat
import { stubAssets, hashBuf } from './audio-helpers.mjs';

const BAB = { kind: 'babble', clips: ['b1', 'b2', 'b3'] };
const P = (clip, at, db, role, extra) => Object.assign({ clip, at, db, role }, extra || {});
const SPECS = {
  'mono crowd + babble': { spatial: 'mono', parts: [P('t', 0.4, 0, 'target'), P('m1', 0.5, -2, 'masker'), P('m2', 0.45, -5, 'masker')], beds: [Object.assign({ db: -4 }, BAB)] },
  'ild crowd + ssn': { spatial: 'ild', parts: [P('t', 0.4, 0, 'target', { az: 20 }), P('m1', 0.5, 1, 'masker', { az: 60 })], beds: [{ kind: 'ssn', db: -6 }] },
  'hrtf->ild + pink': { spatial: 'hrtf', parts: [P('t', 0.3, 0, 'target'), P('m2', 0.35, -3, 'masker', { az: -45 })], beds: [{ kind: 'pink', db: -8 }] },
  'room ear medium': { spatial: 'ild', room: { rt60: 0.7, dist: 3, size: 'medium', seed: 4 }, parts: [P('t', 0.3, 0, 'target', { room: true }), P('m1', 0.4, -3, 'masker', { az: 50, room: true, dist: 2 })], beds: [Object.assign({ db: -2, room: true }, BAB)] },
  'room ear hall + ssn in room': { spatial: 'mono', room: { rt60: 2.2, dist: 14, size: 'hall', seed: 9 }, parts: [P('t', 0.3, 0, 'target', { room: true })], beds: [{ kind: 'ssn', db: -3, room: true }] },
  'room source': { spatial: 'mono', room: { rt60: 0.6, dist: 4, size: 'medium', seed: 2, levels: 'source' }, parts: [P('t', 0.3, 0, 'target', { room: true })], beds: [{ kind: 'ssn', db: -10 }] },
  'measured ir': { spatial: 'ild', room: { dist: 2, size: 'small', ir: 'ir' }, parts: [P('t', 0.2, 0, 'target', { room: true })], beds: [{ kind: 'pink', db: -6, room: true }] },
  'ambience transients': { spatial: 'ild', parts: [P('t', 0.3, 0, 'target')], beds: [{ kind: 'ambience', bed: 'amb', db: 2 }] },
  'ambience in room': { spatial: 'mono', room: { rt60: 0.9, dist: 5, size: 'large', seed: 3 }, parts: [P('t', 0.3, 0, 'target', { room: true })], beds: [{ kind: 'ambience', bed: 'amb', db: -1, room: true }] },
  'ssn from target + parts': { spatial: 'mono', parts: [P('t', 0.2, 0, 'target'), P('m1', 0.2, -4, 'masker')], beds: [{ kind: 'ssn', from: 'target', db: -2 }, { kind: 'ssn', from: 'parts', db: -9, fadeMs: 20 }] },
  'fx chain': { spatial: 'mono', parts: [P('t', 0.1, 0, 'target', { fx: [{ type: 'wsola', rate: 1.4 }, { type: 'band', lo: 300, hi: 3400 }, { type: 'tilt', db: -4 }] }), P('m1', 0.2, -6, 'masker', { fx: [{ type: 'resample', ratio: 1.05 }] })], beds: [{ kind: 'pink', db: -6 }] },
  'fx degrade': { spatial: 'mono', parts: [P('t', 0.1, 0, 'target', { fx: [{ type: 'vocode', bands: 6 }, { type: 'gate', rateHz: 4, duty: 0.6, fill: 'noise' }] })], beds: [] },
  'fx whisper mask': { spatial: 'mono', parts: [P('t', 0.1, 0, 'target', { fx: [{ type: 'whisper' }, { type: 'mask', t0: 0.5, t1: 0.8, fill: 'noise', db: 0 }, { type: 'lowpass', f: 2500 }, { type: 'highpass', f: 200 }] })], beds: [{ kind: 'ssn', db: 0 }] },
  'slow wsola + dur': { spatial: 'ild', dur: 3.2, parts: [P('t', 0.2, 0, 'target', { fx: [{ type: 'wsola', rate: 0.67 }] })], beds: [Object.assign({ db: 3 }, BAB)] },
  'loud limiter': { spatial: 'mono', out: { db: -6 }, parts: [P('t', 0.2, 0, 'target')], beds: [{ kind: 'ambience', bed: 'amb', db: 6 }] }
};
// Taken from the 1.0 code (commit 9731331); seed 3 unless the key says otherwise.
const HASHES = {
  "mono crowd + babble": "6c3efd79",
  "ild crowd + ssn": "1bc17c5e",
  "hrtf->ild + pink": "78b78f75",
  "room ear medium": "ecfeeb4a",
  "room ear hall + ssn in room": "94c1bafd",
  "room source": "ffb26f41",
  "measured ir": "66bde09c", // 1.0: "cfe70900" (see above)
  "ambience transients": "8acfae1f",
  "ambience in room": "491a30d9",
  "ssn from target + parts": "6b64b5b9",
  "fx chain": "d53688ed",
  "fx degrade": "225b1f25",
  "fx whisper mask": "35ed524d",
  "slow wsola + dur": "277e3598",
  "loud limiter": "1cdf730d"
};

export const tests = [
  { name: '1.0 specs render bit-identically to the 1.0 code (no new field set)', async fn(ES, assert) {
    const { A } = stubAssets(ES), got = {};
    for (const [name, audio] of Object.entries(SPECS)) {
      const res = await A.render({ audio: JSON.parse(JSON.stringify(audio)) }, { seed: 3 });
      got[name] = hashBuf(res.buffer);
    }
    if (!HASHES) { console.log(JSON.stringify(got, null, 1)); return; }
    for (const name of Object.keys(SPECS)) assert.equal(got[name], HASHES[name], name);
  } }
];
