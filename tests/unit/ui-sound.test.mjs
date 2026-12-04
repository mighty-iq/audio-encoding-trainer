// fix4-ui (FRESH-C 1): the HRTF warm-up runs only for headphone players, and only after the browser's HRTF data has
// had HRTF_PRELOAD_MS to load from a panner that never renders (a render that starts while the data loads can
// deadlock Chromium's Web Audio, and the page then freezes on its next reload). Everyone else gets the DSP warm-up.
// Run: node tests/unit/run.mjs ui-sound
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/ui/sound.js'];

function rig(env, headphones) {
  const { win, ES } = env.spawn({ scripts });   // a fresh window per test: the module keeps its state per page
  const log = [];
  let hp = headphones;
  win.OfflineAudioContext = function (ch, len, sr) {
    log.push(['offline', sr]);
    this.sampleRate = sr;
    this.createPanner = () => { const p = { set panningModel(v) { log.push(['panner', v]); } }; return p; };
    this.startRendering = () => { log.push(['render']); return Promise.resolve(null); };
  };
  const ctx = { state: 'running', sampleRate: 48000, destination: {}, resume() {}, createBuffer: () => ({}),
    createBufferSource: () => ({ connect() {}, start() {} }) };
  ES.core.store = { peek: () => ({ settings: { headphones: hp } }) };
  ES.audio = {
    RENDER_SR: 16000, ctx: { ensure: () => ctx, unlock() {} }, assets: { sampleRate: () => 16000 },
    dsp: { roomModel: () => ({}), reverb: () => { log.push(['dsp']); } },
    warm: () => { log.push(['warm', Date.now()]); return Promise.resolve({ hrtf: true }); }
  };
  return { ES, log, setHp(v) { hp = v; } };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const tests = {
  async 'speaker players: no HRTF panner, no HRTF warm-up, the DSP warm-up once'(_, assert, env) {
    const r = rig(env, false), ES = r.ES;
    ES.hooks.emit('app:ready', {});
    await ES.ui.sound.unlock();
    await ES.ui.sound.unlock();
    await sleep(30);
    assert.equal(r.log.filter((x) => x[0] === 'panner').length, 0, JSON.stringify(r.log));
    assert.equal(r.log.filter((x) => x[0] === 'warm').length, 0);
    assert.equal(r.log.filter((x) => x[0] === 'dsp').length, 1);
  },
  async 'headphone players: HRTF data preloaded at start-up, the warm-up at least 700 ms later, never a preload render'(_, assert, env) {
    const r = rig(env, true), ES = r.ES;
    ES.hooks.emit('app:ready', {});
    const pre = ES.ui.sound.warmState().preload;
    assert.ok(pre > 0, 'preloaded at app:ready');
    assert.deepEqual(r.log.slice(0, 2), [['offline', 16000], ['panner', 'HRTF']]);
    await ES.ui.sound.unlock();
    await sleep(760);
    const w = r.log.filter((x) => x[0] === 'warm');
    assert.equal(w.length, 1, JSON.stringify(r.log));
    assert.ok(w[0][1] - pre >= 690, 'warm-up waited for the data: ' + (w[0][1] - pre) + ' ms');
    assert.equal(r.log.filter((x) => x[0] === 'render').length, 0, 'the preload context never renders');
  },
  async 'headphones switched on after sound started: preload, then the HRTF warm-up'(_, assert, env) {
    const r = rig(env, false), ES = r.ES;
    await ES.ui.sound.unlock();
    await sleep(20);
    assert.equal(r.log.filter((x) => x[0] === 'warm').length, 0);
    r.setHp(true);
    ES.hooks.emit('store:changed', { key: 'profile', source: 'local' });
    assert.ok(ES.ui.sound.warmState().preload > 0);
    await sleep(760);
    assert.equal(r.log.filter((x) => x[0] === 'warm').length, 1, JSON.stringify(r.log));
  }
};

// fix4-ui (RV11b-code H2b): a set that ends after failed trials blames the sounds only when sounds failed to load or
// prepare; a trial the app could not make is the app's error (js/ui/session.js failKind; Results' texts).
import { loadScripts, ROOT } from './run.mjs';
Object.assign(tests, {
  'H2b: failed trials are told apart: sounds that could not load or prepare, the app\'s own errors, interruptions'(_, assert, env) {
    const { win, ES } = env.spawn({ scripts: ['js/core/ns.js', 'js/core/util.js'] });
    ES.ui.sessionStore = { save() {}, load() { return null; }, clear() {}, rebuild() { return null; } };
    ES.ui.sessionInfo = { NAMES: {}, flowOk() { return true; }, engineReady() { return true; }, runnable() { return true; }, exInfo() { return {}; } };
    const errs = loadScripts(win, ['js/ui/session.js']);
    assert.deepEqual(errs.map((e) => String(e.error)), [], 'session.js loads');
    const f = ES.ui.session.failKind;
    assert.equal(f('voided'), 'voided');
    assert.equal(f('generator: Cannot read properties of undefined (reading \'mix\')'), 'error', 'a trial the app could not make');
    assert.equal(f('TypeError: x is not a function'), 'error', 'a render that threw for another reason');
    assert.equal(f('generator: repair: no timed speech in this build', 'material'), 'material', "the engine's tag: nothing in this build");
    assert.equal(f('generator: Cannot read properties of undefined', 'code'), 'error', "the engine's tag: a fault in the app");
    for (const m of ['cannot load the pack of clip a (echo): pack echo could not be loaded (audio/pack-echo.js)', 'pack cast took too long to load',
      'missing clip x', 'cannot decode clip y: bad', 'The sound took too long to prepare.', 'offline render timed out', 'Web Audio is not available', 'skipped', undefined]) {
      assert.equal(f(m), 'sounds', String(m));
    }
    const src = require_src();
    assert.ok(/error: 'Earshot could not make its trials \(an error in the app, not your connection or device\)/.test(src), 'Results has the app-error text');
    assert.ok(/material: 'This version of Earshot has no sounds for this set yet \(not your connection or device\)/.test(src), 'and the no-material text');
  }
});
import fs2 from 'node:fs';
import path2 from 'node:path';
function require_src() { return fs2.readFileSync(path2.join(ROOT, 'js', 'ui', 'screens', 'results.js'), 'utf8'); }
