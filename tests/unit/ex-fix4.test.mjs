// fix4-ui (fix round 4), exercise views: Far's feedback states the echo the trial delivered (RV11b-C1); Repair's texts
// follow the pack phase its items come from (FRESH-C 3, RV11b-C2); tutorial practice never repeats the example's
// answer or option set (FRESH-C 5).
// Run: node tests/unit/run.mjs ex-fix4
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';

const VIEWS = ['js/core/util.js', 'js/core/field.js', 'js/ex/strategies.js', 'js/ex/crowd.js', 'js/ex/far.js', 'js/ex/strange.js', 'js/ex/repair.js', 'js/ex/echo.js', 'js/ex/voices.js'];
export function setup() { return loadEngine({ realData: true, files: ENGINE_FILES.concat(VIEWS) }); }

export const tests = {
  'Far: after a miss at 2 m or more the echo line follows the delivered direct-to-echo ratio'(ES, assert) {
    const E = ES.engine, M = ES.ex.far, seen = { much: 0, louder: 0, same: 0, voice: 0 };
    for (const breadth of [0.3, 0.7]) for (let d = 2; d <= 6; d++) for (let r = 0; r <= 8; r += 2) for (let i = 0; i < 6; i++) {
      const t = M.prepare(E.items.far.make(ES.core.rng('fix4-far:' + breadth + ':' + d + ':' + r + ':' + i), { dials: { dist: d, rt60: r, noise: 10 }, focus: 'dist' }, { breadth, playerSeed: 'p' + i, packs: 'all' }));
      const slots = t.question.slots.map((s) => ({ correct: false, picked: s.options.find((o) => o !== s.answer), answer: s.answer, foil: 'random' }));
      const fb = M.review(t, { correct: false, slots });
      const drr = t.meta.acoustics.drrDb, n = Math.round(Math.abs(drr));
      const dist = (t.audio.room || t.meta.room).dist;
      if (dist < 2) continue;
      assert.ok(/weaker against the echo than at 1/.test(fb.text), 'the relative fact stays: ' + fb.text);
      assert.ok(!/\d\.\d\d\d s/.test(fb.text), 'echo time shown with at most two decimals: ' + fb.text);
      if (drr <= -6) { seen.much++; assert.ok(fb.text.includes('the echo is much louder than the voice itself, by about ' + n + ' dB'), drr + ': ' + fb.text); }
      else {
        assert.ok(!/much louder/.test(fb.text), 'never "much louder" at ' + drr + ' dB: ' + fb.text);
        if (drr <= -1.5) { seen.louder++; assert.ok(fb.text.includes('the echo is about ' + n + ' dB louder than the voice itself'), drr + ': ' + fb.text); }
        else if (drr < 1.5) { seen.same++; assert.ok(fb.text.includes('about as loud as the voice itself'), drr + ': ' + fb.text); }
        else { seen.voice++; assert.ok(fb.text.includes('the voice is still about ' + n + ' dB louder than its echo'), drr + ': ' + fb.text); }
      }
    }
    assert.ok(seen.much > 0 && seen.louder > 0 && seen.voice > 0, 'the sample meets the cases: ' + JSON.stringify(seen));
  },
  'Far: without acoustics (an older trial) only the relative fact is said'(ES, assert) {
    const M = ES.ex.far;
    const line = M.echoLine({ meta: {} }, 3, { rt60: 3.409 });
    assert.ok(!/louder/.test(line) && /10 dB weaker/.test(line) && /3\.4 s/.test(line), line);
  }
};
