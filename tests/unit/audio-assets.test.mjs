// ES.audio.assets and lazy packs (plan 1.1 D1, CONTRACTS-v1.1 §4): buffer(id) waits for ES.core.loader.pack(name)
// when the clip's pack is not loaded; without a loader, 1.0 behaviour (a missing pack is a missing clip).
// A fake OfflineAudioContext decodes any base64 into a short buffer. Run: node tests/unit/run.mjs audio-assets

function fakeWeb(win) {
  win.atob = (s) => Buffer.from(s, 'base64').toString('binary');
  win.OfflineAudioContext = function (ch, len, sr) { this.sampleRate = sr || 16000; };
  win.OfflineAudioContext.prototype.decodeAudioData = function (ab, ok) {
    const n = new Uint8Array(ab).length * 100, data = new Float32Array(n).fill(0.01);
    const b = { duration: n / this.sampleRate, sampleRate: this.sampleRate, numberOfChannels: 1, length: n, getChannelData: () => data };
    if (ok) ok(b);
    return Promise.resolve(b);
  };
}
function fresh(env) {
  const s = env.spawn({}), ES = s.ES;
  fakeWeb(s.win);
  ES.data = { manifest: { clips: { 'a.one': { pack: 'starter' }, 'b.one': { pack: 'late' }, 'b.two': { pack: 'late' }, 'c.one': { pack: 'broken' } } } };
  ES.packs = { starter: { 'a.one': 'AAAA' } };
  return { ES, A: ES.audio };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const tests = [
  { name: 'without ES.core.loader: a clip of a missing pack is a missing clip (1.0); present packs decode', async fn(ES0, assert, env) {
    const { A } = fresh(env);
    assert.ok(A.assets.has('a.one') && !A.assets.has('b.one'), 'has');
    const b = await A.assets.buffer('a.one');
    assert.equal(b.sampleRate, 16000);
    await assert.rejects(A.assets.buffer('b.one'), /missing clip b\.one/);
  } },
  { name: 'with ES.core.loader: buffer waits for the pack (one load per pack), then decodes; preload too', async fn(ES0, assert, env) {
    const { ES, A } = fresh(env), calls = [];
    ES.core.loader = { pack: (name) => { calls.push(name); return wait(20).then(() => { if (name === 'late') ES.packs.late = { 'b.one': 'AAAAAAAA', 'b.two': 'AAAA' }; else throw new Error('offline'); }); } };
    assert.ok(A.assets.has('b.one') && A.assets.has('b.two'), 'has counts clips of packs the loader can fetch');
    const [x, y] = await Promise.all([A.assets.buffer('b.one'), A.assets.samples('b.two')]);
    assert.ok(x.length === 600 && y.length === 300, 'decoded after the pack arrived');
    assert.deepEqual(calls, ['late'], 'one load for the pack');
    const p = await A.assets.preload(['a.one', 'b.one']);
    assert.equal(p.failed.length, 0);
    assert.deepEqual(calls, ['late'], 'no second load');
  } },
  { name: 'a pack that fails to load rejects with the reason; a later call asks again; a pack without the clip rejects', async fn(ES0, assert, env) {
    const { ES, A } = fresh(env); let n = 0;
    ES.core.loader = { pack: (name) => { n++; if (name === 'broken' && n === 1) return Promise.reject(new Error('network')); ES.packs[name] = ES.packs[name] || {}; if (name === 'broken') ES.packs.broken['c.one'] = 'AAAA'; return Promise.resolve(); } };
    await assert.rejects(A.assets.buffer('c.one'), /cannot load the pack of clip c\.one \(broken\): network/);
    const b = await A.assets.buffer('c.one');
    assert.ok(b && n === 2, 'retried and loaded');
    ES.data.manifest.clips['d.one'] = { pack: 'empty' };
    await assert.rejects(A.assets.buffer('d.one'), /missing clip d\.one \(pack empty loaded without it\)/);
  } }
];
