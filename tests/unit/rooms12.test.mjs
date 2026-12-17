// Earshot 1.2: simulated room responses (rooms2, the D2 fallback, room.synthetic) are named as simulated in Far's
// feedback and never given as a "measured room" gift. Data as built. Run: node tests/unit/run.mjs rooms12
import { loadEngine } from '../sim/load.mjs';

function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }

export const tests = [
  { name: 'Far: a simulated room is called simulated, a measured room measured', fn(ES0, assert) {
    const ES = real();
    if (!ES) return;                                    // fixture data only: nothing to check
    const E = ES.engine, M = ES.data.manifest.clips;
    if (!Object.values(M).some((c) => c.kind === 'rir' && c.room && c.room.synthetic)) return;
    let sim = 0, mea = 0;
    for (let s = 0; s < 1500 && (sim < 3 || mea < 3); s++) {
      const sp = E.items.far.make(ES.core.rng('rooms12:' + s), { dials: { dist: 2 + (s % 4), rt60: s % 6, noise: 12 }, focus: 'dist' },
        { breadth: 1, playerSeed: 'rooms12', packs: 'all' });
      const ir = sp.audio && sp.audio.room && sp.audio.room.ir, c = ir ? M[ir] : null, text = (sp.feedback && sp.feedback.text) || '';
      if (!c) continue;
      if (c.room.synthetic) { sim++; assert.ok(/a simulated room/.test(text) && !/measured/.test(text), 'simulated room text: ' + text); }
      else { mea++; assert.ok(/a measured room/.test(text), 'measured room text: ' + text); }
    }
    assert.ok(sim > 0 && mea > 0, 'both kinds delivered (simulated ' + sim + ', measured ' + mea + ')');
  } }
];
