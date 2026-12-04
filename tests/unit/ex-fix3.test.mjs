// fix3-ui (fix round 3), exercise views: the Voices tutorial's first two voices differ clearly in pitch (FRESH-B M2);
// Far's tutorial replays the second phrase alone after a miss (FRESH-A M4); "sounds like" only for real sound-alikes
// (FRESH-A L7); every retry of a tutorial step draws a new item (FRESH-A L6); Echo asks which name was heard (FRESH-B L2).
// Run: node tests/unit/run.mjs ex-fix3
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';

const VIEWS = ['js/core/util.js', 'js/core/field.js', 'js/ex/strategies.js', 'js/ex/crowd.js', 'js/ex/far.js', 'js/ex/strange.js', 'js/ex/repair.js', 'js/ex/echo.js', 'js/ex/voices.js'];
export function setup() { return loadEngine({ realData: true, files: ENGINE_FILES.concat(VIEWS) }); }
const keyOf = (t) => { const m = t.meta || {}; return String(m.text || (m.items || []).join(' ')).toLowerCase().replace(/[^a-z0-9 ]+/g, ''); };

export const tests = {
  'Voices: the tutorial meets two voices at least 40 Hz apart, then asks about them'(ES, assert) {
    const M = ES.ex.voices, st = M.tutorial.steps, meets = [];
    st.forEach((s, k) => { if (s.kind === 'practice' && s.force && s.force.task === 'meet') meets.push(k); });
    assert.equal(meets.length, 2);
    const vs = meets.map((k) => { const t = M.tutorialTrial(st[k], k, ES.core.rng('tutorial:voices:' + k + ':x')); return t.meta.newVoice; });
    const f = vs.map((v) => (ES.data.voices[v] || {}).f0);
    if (f.every((x) => typeof x === 'number')) assert.ok(Math.abs(f[0] - f[1]) >= 40, 'apart in pitch: ' + f.join(' / '));
    const who = st.findIndex((s) => s.force && s.force.task === 'who');
    const t = M.tutorialTrial(st[who], who, ES.core.rng('tutorial:voices:' + who + ':x'));
    assert.ok(vs.indexOf((t.meta.cast || [])[0]) >= 0, 'the "who" step plays one of the two voices met');
  },
  'Far: after a miss the tutorial replays the second phrase alone, with its words'(ES, assert) {
    const M = ES.ex.far, st = M.tutorial.steps, k = st.findIndex((s) => s.kind === 'practice');
    assert.equal(st.filter((s) => s.kind === 'practice').length, 2, 'two practice steps');
    const t = M.tutorialTrial(st[k], k, ES.core.rng('tutorial:far:fix3'));
    const r0 = t.feedback.replays[0], cues = (a) => (a.parts || []).filter((p) => p.role === 'cue').length;
    assert.ok(r0.showText && cues(t.audio) === 1 && cues(r0.audio) === 0, 'the with-words replay leaves out the room phrase');
    assert.ok(r0.audio.dur < t.audio.dur - 1, 'and is shorter: ' + r0.audio.dur + ' vs ' + t.audio.dur);
  },
  'kit: "sounds like" only for one-letter changes or rhymes'(ES, assert) {
    const K = ES.ex._kit;
    assert.ok(K.alike('rat', 'bat') && K.alike('cap', 'cup') && K.alike('nail', 'snail'));
    assert.ok(!K.alike('tree', 'tape') && !K.alike('dog', 'sand'));
    const t = { question: { slots: [{ label: 'Word', options: ['tree', 'tape'], answer: 'tape' }] } };
    assert.ok(!/sounds like/.test(K.missLine(t, 0, { picked: 'tree', answer: 'tape', foil: 'neighbour' })), 'a weak pair gets plain words');
  },
  'tutorials: retries draw items not shown before in the run (a whole run remembered)'(ES, assert) {
    for (const ex of ['crowd', 'strange', 'repair']) {
      const M = ES.ex[ex], st = M.tutorial.steps, keys = [];
      st.forEach((s, k) => {
        if (s.kind !== 'practice') return;
        for (let a = 0; a < 3; a++) { const t = M.tutorialTrial(s, k, ES.core.rng('tutorial:' + ex + ':' + k + (a ? ':again:' + a : ''))); if (t) keys.push(keyOf(t)); }
      });
      const uniq = new Set(keys.filter(Boolean));
      assert.ok(uniq.size >= keys.filter(Boolean).length - 1, ex + ': at most one repeat in a run of ' + keys.length + ' (' + uniq.size + ' different)');
    }
  },
  'Echo: the caller question asks which name was heard'(ES, assert) {
    const M = ES.ex.echo;
    const t = M.prepare({ ex: 'echo', question: { slots: [{ label: 'Who was calling?', options: ['Ann', 'Bo'], answer: 'Ann' }] }, meta: { facts: [{ cat: 'caller', value: 'Ann', q: 'Who was calling?' }] }, audio: { parts: [] } });
    assert.equal(t.question.slots[0].label, 'Which name did you hear?');
    assert.equal(t.meta.facts[0].q, 'Which name did you hear?');
  }
};
