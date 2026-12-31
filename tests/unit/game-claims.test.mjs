// Game layer, fix round 2: what the game may claim (RV-play P2, P12, FRESH-B C1, C3). Milestones and venue earshots
// read the careful side of the estimate and never go beyond the hardest level the player has been tested at.
import { spawnGame, trainDial, logTrials } from './game-env.mjs';
export { setup } from './game-env.mjs';

function setDial(ES, key, m, s, n) { const L = ES.engine.learner; L.state.dials[key] = { m, s, n, at: Date.now() }; if (L.save) L.save(); }
let T = Date.now();                                 // trial rows are keyed by (time, exercise): one clock, no collisions
function heard(ES, ex, dial, levels) { logTrials(ES, levels.map((x) => [++T, ex, dial, x, 1, 1, 0])); }

export const tests = {
  async 'a rung needs the careful side of the estimate and a level the player was tested at'(ES0, assert, env) {
    // 1.3 (S3): one rule for rungs, read from the window (marks.check); the bests' careful value (core.claim) stays as it was
    const ES = await spawnGame(env), MK = ES.game.marks, K = ES.game.core, D = ES.engine.dialDef('crowd', 'tmr');
    const rungs = (ES1, ex, id, m, s, n = 40) => { const r = ES1.game.migrate.blank(); r.west[ex] = { at: 1, d: { [ex + '.' + id]: { m, s, n } } }; return ES1.game.marks.check(r, ex, ex, 1).map((x) => x.id); };
    setDial(ES, 'crowd.tmr', -4, 0.5, 20);
    assert.equal(K.claim('crowd', 'tmr'), null, 'no trials of that dial logged: no claim');
    assert.deepEqual(rungs(ES, 'crowd', 'tmr', -4, 0.5), [], 'no answer heard on the dial: no rung');
    heard(ES, 'crowd', 'tmr', [3, 0, -6]);
    const c = K.claim('crowd', 'tmr');
    assert.equal(c.careful, -4 + 1.28 * 0.5); assert.equal(c.tested, -6); assert.equal(c.value, c.careful); assert.equal(c.capped, false);
    const zw = MK.P.zw, at = (x) => 'r:crowd.tmr@' + x;
    assert.ok(rungs(ES, 'crowd', 'tmr', 3 - zw * 0.5, 0.5).includes(at(3)), 'the careful side at 3 dB passes 3 dB');
    assert.ok(!rungs(ES, 'crowd', 'tmr', 3 - zw * 0.5, 0.5).includes(at(1.5)), 'the point estimate alone is not enough for the next step');
    assert.ok(!rungs(ES, 'crowd', 'tmr', 3 - zw * 0.5, 2).includes(at(3)), 'more uncertainty, a more careful claim');
    assert.ok(rungs(ES, 'crowd', 'tmr', -4, 0.5).includes(at(0)) && D.min < 0, 'the hardest rung played is 0 dB, whatever the dial could go to');
    const ES2 = await spawnGame(env);
    setDial(ES2, 'crowd.tmr', -8, 0.5, 30);
    heard(ES2, 'crowd', 'tmr', [6, 3, -1]);
    const c2 = ES2.game.core.claim('crowd', 'tmr');
    assert.equal(c2.value, -1); assert.equal(c2.capped, true);
    heard(ES2, 'far', 'dist', [1, 2, 3]);
    assert.deepEqual(rungs(ES2, 'far', 'dist', 8, 0.6), ['r:far.dist@1', 'r:far.dist@2', 'r:far.dist@3'], 'never beyond the hardest level heard (FRESH-B C3)');
  },
  async 'venue earshots: careful, never beyond the hardest level heard, and say so'(ES0, assert, env) {
    const ES = await spawnGame(env), V = ES.game.venues;
    trainDial(ES, 'crowd', 'tmr', { tmr: 0, talkers: 0, similar: 0 }, Array(30).fill(1), { log: false });
    assert.equal(V.earshot('cafe').status, 'none', 'estimates without logged trials of that dial show nothing');
    heard(ES, 'crowd', 'tmr', [6, 3]);
    const e = V.earshot('cafe');
    assert.equal(e.status, 'in'); assert.equal(e.x, 3); assert.equal(e.capped, true); assert.equal(e.text, '+3 dB');
    assert.ok(/hardest you have heard so far/.test(V.meaning(ES.game.data.venue('cafe').head, e)), V.meaning(ES.game.data.venue('cafe').head, e));
    heard(ES, 'crowd', 'tmr', [0]);                       // the hardest level Crowd plays (1.1 plan A1, ruling R4)
    const e2 = V.earshot('cafe');
    assert.ok(!e2.capped && e2.x < 3, 'uncapped once harder levels were heard: ' + JSON.stringify(e2));
    assert.ok(e2.x >= 0, '1.1: Crowd never below 0 dB: ' + JSON.stringify(e2));
    // careful side and uncertainty with an earshot inside the café's scale (a player whose edge is above 0 dB; the
    // 1.1 model, with the guessing floor of one other voice at 1/2 (B9), puts an estimate of +9 dB at about +5.5 dB)
    const ES3 = await spawnGame(env), V3 = ES3.game.venues;
    setDial(ES3, 'crowd.tmr', 9, 0.5, 30);
    heard(ES3, 'crowd', 'tmr', [9, 6, 3]);
    const b2 = V3.earshot('cafe');
    assert.ok(b2.status === 'in' && !b2.capped && b2.x > 0, JSON.stringify(b2));
    assert.ok(-b2.x <= b2.u0 + 1e-9, 'the careful earshot is never harder than the point solution');
    const rec = ES3.engine.learner.state.dials['crowd.tmr'], s0 = rec.s;
    rec.s = s0 * 3;
    const b3 = V3.earshot('cafe');
    assert.ok(b3.status === 'below' || b3.x > b2.x, 'more uncertainty → an easier earshot: ' + b2.x + ' vs ' + b3.x);
    rec.s = s0;
  },
  'every exercise has a place at a venue open from the start; Seek is at the lecture hall (FRESH-B C1)'(ES, assert) {
    const D = ES.game.data, V = ES.game.venues, start = D.VENUES.filter((v) => !v.opens);
    ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation'].forEach((ex) => {
      assert.ok(start.some((v) => [v.head].concat(v.also).some((c) => c.ex === ex)), ex + ' at a start venue');
    });
    assert.ok(V.forExercise('seek').map((v) => v.id).includes('lecture'));
  },
  'cast news keeps a blurb’s own capitals (RV-play P12)'(ES, assert) {
    const f = ES.game.record._lowerFirst;
    assert.equal(f('Rings the bells on Sundays.'), 'rings the bells on Sundays.');
    assert.equal(f('BBC voice'), 'BBC voice', 'an acronym stays');
    assert.equal(f('Grew up in Lagos and Leeds'), 'grew up in Lagos and Leeds');
  },
  'levels in plain words for cards and stops (RV-play P10)'(ES, assert) {
    const P = ES.game.venues.plainLevel;
    // Crowd (1.1 plan A1, R4): the engine's phrase with the setting's dials; never below 0 dB in play
    assert.equal(P('crowd', 'tmr', 2), 'a voice 2 dB louder or quieter than the other');
    assert.equal(P('crowd', 'tmr', 2, { talkers: 0 }), 'a voice 2 dB louder or quieter than the other');
    assert.equal(P('crowd', 'tmr', 0, { talkers: 1 }), 'a voice about as loud as the others');
    assert.equal(P('far', 'noise', -2), 'noise 2 dB above the speech');
    assert.ok(/^the voice \d+(\.\d)? m away$/.test(P('far', 'dist', 4)), P('far', 'dist', 4));
    const rows = ES.game.milestones.all();                         // every rung of every ladder (1.3: a ladder is made from its dial)
    assert.ok(rows.length > 100);
    rows.forEach((m) => { const t = P(m.ex, m.dial, m.at); assert.ok(t && !/undefined|NaN|index/.test(t), m.id + ': ' + t); });
    const bad = /\b(a|an) (a|an|the)\b|\bthe (a|an)\b/i;          // e.g. "You catch a a harder accented voice"
    ES.game.milestones.all().forEach((m) => assert.ok(!bad.test(m.name) && !bad.test(m.text), m.id + ': ' + m.text));
    rows.forEach((m) => { const t = P(m.ex, m.dial, m.at); assert.ok(!bad.test(t), m.id + ': ' + t); });
    assert.equal(ES.game.core.phrase('an easier accented voice, +10 dB'), 'an easier accented voice');
    assert.equal(ES.game.core.phrase('clear line'), 'a clear line');
  }
};
