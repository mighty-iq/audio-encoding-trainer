// B-03 (plan 1.2 G; docs/dev/PLAN-v1.2-backlog.md): Repair's masked gap as a span independent of the lost word's length.
// fx {type:'mask', t0, t1, fill, db, span}: the stretch [t0, t1] lasts exactly `span` s (time inserted or removed), the
// words after it move by span - (t1 - t0), and span = t1 - t0 sounds exactly like the 1.1 mask.
// Run: node tests/unit/run.mjs audio-span
import { stubAssets, burstClip, near, SR, hashBuf } from './audio-helpers.mjs';

function setup(ES) {
  const D = ES.audio.dsp, t = burstClip(D, 1, 2.4);
  return stubAssets(ES, { tw: t.x }, { tw: { words: t.words.map((_, k) => 'w' + k), wt: t.words } });
}
// words (s, clip time): [0.15,0.365] [0.49,0.811] [0.996,1.267] [1.397,1.775] [1.889,2.072] [2.288,2.529]
const spec = (mask, extra) => ({ audio: Object.assign({ spatial: 'mono', parts: [{ clip: 'tw', at: 0.3, db: 0, role: 'target', fx: [Object.assign({ type: 'mask' }, mask)] }] }, extra || {}) });
// length (s) of the quiet stretch (more than 50 dB under the loudest 5-ms frame) that holds time t
function quietAround(D, x, t) {
  const F = 80, e = []; let mx = 0;
  for (let i = 0; i + F <= x.length; i += F) { const v = D.meanSquare(x, i, i + F); e.push(v); mx = Math.max(mx, v); }
  let k = Math.floor(t * SR / F), a = k, b = k; const th = mx * 1e-5;
  if (e[k] > th) return 0;
  while (a > 0 && e[a - 1] <= th) a--; while (b + 1 < e.length && e[b + 1] <= th) b++;
  return (b - a + 1) * F / SR;
}

export const tests = [
  { name: 'B-03: with span the masked stretch lasts span s, later words move by span - (t1 - t0); span = t1 - t0 is the 1.1 mask', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const m3 = { t0: 1.397, t1: 1.775, fill: 'silence' }, plain = await A.render(spec(m3), { seed: 3 });
    const same = await A.render(spec(Object.assign({ span: 1.775 - 1.397 }, m3)), { seed: 3 });
    assert.equal(hashBuf(same.buffer), hashBuf(plain.buffer), 'span = t1 - t0: the 1.1 sound');
    for (const span of [0.6, 0.25]) {
      const res = await A.render(spec(Object.assign({ span }, m3)), { seed: 3 }), w = res.report.parts[0].words, w0 = plain.report.parts[0].words, d = span - (1.775 - 1.397);
      near(assert, w[3].t0, w0[3].t0, 0.0011, 'lost word starts where it did'); near(assert, w[3].t1 - w[3].t0, span, 0.0011, 'lost word spans the gap');
      for (const k of [4, 5]) near(assert, w[k].t0 - w0[k].t0, d, 0.0011, 'word ' + k + ' moved by ' + d.toFixed(3));
      for (const k of [0, 1, 2]) assert.equal(w[k].t0, w0[k].t0, 'word ' + k + ' unchanged');
      near(assert, res.report.dur - plain.report.dur, d, 0.011, 'the trial grows by the change (dur in 10 ms)');
      const x = res.buffer.getChannelData(0), gap = quietAround(D, x, 0.3 + 1.397 + span / 2);
      near(assert, gap, span - 0.01, 0.012, 'silent for the span less the 10-ms edge ramps (' + gap.toFixed(3) + ' s)');
      near(assert, w[4].t0 - w[2].t1, (1.889 - 1.267) + d, 0.0011, 'from word 2 to word 4');
    }
  } },
  { name: 'B-03: two lost words of different lengths, the same span: the same gap; noise fill at its level; live parts keep the map', async fn(ES, assert) {
    const { A, D } = setup(ES);
    const g = async (t0, t1, k) => {
      const r = await A.render(spec({ t0, t1, fill: 'noise', db: 0, span: 0.5 }), { seed: 5 });
      return r.report.parts[0].words[k].t1 - r.report.parts[0].words[k].t0;
    };
    near(assert, await g(1.397, 1.775, 3), 0.5, 0.0011, 'long word (0.378 s) -> 0.5 s'); near(assert, await g(1.889, 2.072, 4), 0.5, 0.0011, 'short word (0.183 s) -> 0.5 s');
    const res = await A.render(spec({ t0: 1.397, t1: 1.775, fill: 'noise', db: -3, span: 0.5 }), { seed: 5, stems: true });
    const x = res.stems.target[0], lev = D.activeDb(x, SR, { tail: D.SOURCE_TAIL }), a = Math.round((0.3 + 1.397 + 0.05) * SR), b = Math.round((0.3 + 1.397 + 0.45) * SR);
    near(assert, D.rmsDb(x, a, b) - lev, -3, 1.5, 'the noise fills the whole span at about db re the speech');
    const live = { spatial: 'mono', parts: [{ clip: 'tw', at: 0.3, db: 0, role: 'target', live: { pace: { m: 0.3 } }, fx: [{ type: 'mask', t0: 1.397, t1: 1.775, fill: 'silence', span: 0.6 }] }] };
    const lr = (await A.render({ audio: live }, { seed: 2 })).report.parts[0].words;
    near(assert, lr[3].t1 - lr[3].t0, 0.6, 0.0011, 'with live pace: the lost word still spans 0.6 s');
  } }
];
