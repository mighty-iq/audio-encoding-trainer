// Earshot 1.0.1 (contract M0.1, M0.3): the game offers only what the build can deliver. Milestones for knowing more
// voices than a player can meet, a one-word milestone without word clips, weekly rungs and labels below what is played.
// Run: node tests/unit/run.mjs game-m0
import { spawnGame } from './game-env.mjs';
export { setup } from './game-env.mjs';

function weeksWith(ES, pred, max = 160) {
  const out = [];
  for (let w = 1; w <= max && out.length < 6; w++) {
    const wk = (2026 + Math.floor((w - 1) / 52)) + '-W' + String(((w - 1) % 52) + 1).padStart(2, '0');
    ES.game.weekly.route(wk).stops.forEach((s) => { if (pred(s)) out.push({ wk, s }); });
  }
  return out;
}

export const tests = {
  async 'M0.3 "You know 10 / 20 voices" are not offered while a player can meet at most six cast voices'(ES0, assert, env) {
    for (const realData of [false, true]) {
      const ES = await spawnGame(env, { realData }), M = ES.game.milestones;
      assert.equal(ES.engine.items.voices.maxMet(), 6, 'meeting stops at the cast dial’s largest size');
      assert.deepEqual(M.castCounts(), [5]);
      // even a record that knows every cast voice gets only the count this build can reach
      ES.game.core.update((r) => { r.cast = {}; ES.game.cast.list().forEach((c) => { r.cast[c.id] = { met: 1, n: 12, id: 5, at: 1 }; }); });
      assert.ok(ES.game.cast.counts().known >= 20, 'fixture record knows ' + ES.game.cast.counts().known);
      assert.deepEqual(M.check().filter((m) => m.kind === 'cast').map((m) => m.id), ['cast.known@5']);
    }
  },
  async 'M0.3 "A voice from one word" waits for single-word clips (none in the 1.0 data)'(ES0, assert, env) {
    const F = await spawnGame(env), R = await spawnGame(env, { realData: true });
    const has = (ES) => ES.game.milestones.all().some((m) => m.id === 'voices.length@2');
    assert.equal(has(F), true, 'the fixture has word clips, so the milestone exists');
    if (R.data.manifest && !R.data.__fixture) {
      assert.equal(has(R), false, 'no word clips: no one-word milestone');
      assert.ok(!R.game.milestones.all().some((m) => /^crowd\.tmr@-/.test(m.id)), '1.1 (R4): no Crowd milestone below 0 dB, which is never played');
      assert.ok(R.game.milestones.all().some((m) => m.id === 'crowd.tmr@0'), 'the 0 dB milestone stays');
    }
    const labels = JSON.stringify(R.game.data.VENUES) + JSON.stringify(R.engine.path.STAGES);
    assert.ok(!/short clips/.test(labels), 'no venue or Path label promises short clips');
  },
  '1.1 weekly: no Crowd stop asks for a level below 0 dB (plan A1, ruling R4), so every rung is played as named'(ES, assert) {
    const W = ES.game.weekly;
    assert.equal(W.VERSION, 'w2', 'the routes changed with the ramps');
    W.STOPS.crowd.forEach(([venue, ramp]) => {
      assert.ok(Math.min(...ramp) >= 0, venue + ': ' + ramp);
      ramp.forEach((x, i) => { if (i) assert.ok(x < ramp[i - 1], venue + ' rungs get harder'); });
    });
    const hits = weeksWith(ES, (s) => s.ex === 'crowd');
    assert.ok(hits.length >= 2, 'weeks with a Crowd stop: ' + hits.length);
    hits.forEach(({ wk, s }) => W.trials(wk, s.k).forEach((t, i) => {
      assert.equal(t.setting.dials.tmr, s.ramp[i], wk + ' rung ' + i + ' played as named');
      assert.ok(!t.meta.limited, wk + ' rung ' + i + ' floored');
    }));
  }
};
