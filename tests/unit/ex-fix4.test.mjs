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

// Repair (FRESH-C 3): the first day draws from the 'first' packs (call-sign phrases), later days from every pack
// (sentences); the tutorial, the card and Help must name what the player gets.
function asPlayer(ES, returning) {
  const L = ES.engine.learner, st = L.state;
  const keep = { n: st.n, d0: st.d0 };
  st.n = returning ? 40 : 0;
  st.d0 = returning ? new Date(Date.now() - 3 * 86400e3).toDateString() : undefined;
  return () => { st.n = keep.n; st.d0 = keep.d0; };
}
Object.assign(tests, {
  'Repair: a first-day player meets call-sign phrases, and the tutorial, card and Help say so'(ES, assert) {
    const back = asPlayer(ES, false);
    try {
      const M = ES.ex.repair, P = ES.engine.packs;
      assert.equal(P.phase(ES.engine.learner), 'first');
      const st = M.tutorial.steps;
      assert.ok(/a name, a word and a number/.test(st[0].text), st[0].text);
      st.forEach((s, k) => {
        if (s.kind !== 'demo' && s.kind !== 'practice') return;
        const t = M.tutorialTrial(s, k, ES.core.rng('fix4-rep-first:' + k));
        assert.ok((t.meta.relaxed || []).some((r) => /call-sign/.test(r)), 'step ' + k + ' plays a call-sign phrase: ' + t.meta.text);
        const text = typeof s.textFor === 'function' ? s.textFor(t) : s.text;
        assert.ok(!/sentence/i.test(text), 'step ' + k + ' text: ' + text);
      });
      assert.ok(/next day of training/.test(st[st.length - 1].text), 'the end says when sentences come: ' + st[st.length - 1].text);
      assert.ok(/Catch them through the gaps/.test(M.card.trains) && !/hold the sentence/.test(M.card.bet), M.card.trains + ' | ' + M.card.bet);
      const H = M.helpData();
      assert.equal(H.dials.context, false);
      assert.ok(/name, a word and a number/.test(H.goal) && /next day of training/.test(H.goal), H.goal);
    } finally { back(); }
  },
  'Repair: a returning player meets sentences; Help says every option fits, also at the six-option step'(ES, assert) {
    const back = asPlayer(ES, true);
    try {
      const M = ES.ex.repair;
      assert.equal(ES.engine.packs.phase(ES.engine.learner), null);
      const st = M.tutorial.steps;
      assert.ok(/In each sentence/.test(st[0].text), st[0].text);
      const k = st.findIndex((s) => s.kind === 'practice'), t = M.tutorialTrial(st[k], k, ES.core.rng('fix4-rep-later'));
      assert.ok(!(t.meta.relaxed || []).some((r) => /call-sign/.test(r)), 'a sentence: ' + t.meta.text);
      assert.ok(/Rebuild them from what came before/.test(M.card.trains) && /hold the sentence/.test(M.card.bet), M.card.trains);
      assert.ok(/Every option fits the sentence, also at the six-option step/.test(M.helpData().dials.context), M.helpData().dials.context);
      // the claim holds on the data: six-option extras are the frame's own unshipped endings (vocab.sixExtra)
      const V = ES.data.vocab.sixExtra || {};
      for (let i = 0; i < 40; i++) {
        const t6 = ES.engine.items.repair.make(ES.core.rng('fix4-six:' + i), { dials: { gap: 2, context: i % 3, gate: 0, fill: 0 }, answer: { n: 6 } }, { breadth: 0.5, playerSeed: 'p' + (i % 5), packs: 'all' });
        const sl = t6.question.slots[0];
        if (sl.options.length !== 6) continue;
        const ex = sl.options.filter((o) => (sl.src || {})[o] !== 'cue' && String(o) !== String(sl.answer));
        assert.ok(ex.every((o) => (V[String(sl.answer).toLowerCase()] || []).includes(String(o).toLowerCase())), t6.meta.text + ': ' + sl.options.join(','));
      }
      assert.ok(!/as you improve/.test(st[st.length - 1].text), st[st.length - 1].text);
    } finally { back(); }
  },
  'tutorials: a practice item avoids the answers of the two trials before it'(ES, assert) {
    for (const ex of ['far', 'crowd', 'repair']) {
      const M = ES.ex[ex], st = M.tutorial.steps, seen = [];
      st.forEach((s, k) => {
        if (s.kind !== 'demo' && s.kind !== 'practice') return;
        const t = M.tutorialTrial(s, k, ES.core.rng('fix4-ans:' + ex + ':' + k));
        const ans = t.question.slots.map((x) => String(x.answer).toLowerCase());
        const prev = [].concat(...seen.slice(-2));
        assert.ok(!ans.some((a) => prev.includes(a)), ex + ' step ' + k + ': ' + ans.join(' ') + ' after ' + prev.join(' '));
        seen.push(ans);
      });
    }
  }
});
