// 1.2 B-18: the playtest frame sampler (js/core/playtest.js sampleFrames) never keeps a sample across a hidden page
// or a suspended tab: the owner's report once carried a 10.75 s "frame" (DECISIONS 2026-12-08 09:51). A fake frame
// clock drives requestAnimationFrame; the document's hidden flag and visibilitychange are faked too.
export const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js',
  'js/core/clock.js', 'js/core/router.js', 'js/core/ui.js', 'js/core/playtest.js'];

/** Frames at `gaps` (ms between frames); hideAt: the frame index after which the page is hidden (event fired). */
function drive(ES, win, gaps, hideAt) {
  let t = 1000, i = 0;
  const listeners = {}, had = win.document, doc = {};
  doc.addEventListener = (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); };
  doc.removeEventListener = (type, fn) => { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); };
  Object.defineProperty(doc, 'hidden', { configurable: true, get: () => i > hideAt });
  win.document = doc;
  const queue = [];
  win.requestAnimationFrame = (fn) => { queue.push(fn); return queue.length; };
  ES.ui.isQuiet = () => false;
  const p = ES.core.playtest.sampleFrames('test', 1500);
  return (async () => {
    while (queue.length && i < 400) {
      const fn = queue.shift();
      if (i === hideAt + 1) (listeners.visibilitychange || []).slice().forEach((f) => f());
      t += i ? gaps[Math.min(i - 1, gaps.length - 1)] : 0;
      i++;
      fn(t);
      await null;
    }
    const st = await p;
    win.document = had;
    return st;
  })();
}

export const tests = {
  async 'B-18: a smooth sample is kept whole'(ES, assert, env) {
    const st = await drive(ES, env.win, [16.7], 1e9);
    assert.ok(st && st.n >= 80 && st.max < 20, JSON.stringify(st));
  },
  async 'B-18: a 10.75 s stall ends the sample before it (the frames before are kept)'(ES, assert, env) {
    const gaps = Array.from({ length: 30 }, () => 16.7).concat([10750], Array.from({ length: 60 }, () => 16.7));
    const st = await drive(ES, env.win, gaps, 1e9);
    assert.ok(st && st.max < 20 && st.n === 30, 'no 10.75 s frame: ' + JSON.stringify(st));
  },
  async 'B-18: a page hidden mid-sample ends it there'(ES, assert, env) {
    const st = await drive(ES, env.win, [16.7], 20);
    assert.ok(st && st.n <= 20 && st.max < 20, JSON.stringify(st));
  },
  async 'B-18: too few frames before the break give no sample'(ES, assert, env) {
    const st = await drive(ES, env.win, [16.7, 16.7, 5000, 16.7], 1e9);
    assert.equal(st, null);
  }
};
