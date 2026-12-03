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
  async 'M0.3 / 1.1 D5: "You know N voices" is offered only for counts a player can meet (the engine’s maxMet)'(ES0, assert, env) {
    for (const realData of [false, true]) {
      const ES = await spawnGame(env, { realData }), M = ES.game.milestones, top = ES.engine.items.voices.maxMet();
      assert.ok(top >= 6, 'D5: the cast grows past six (maxMet ' + top + ')');
      assert.deepEqual(M.castCounts(), M.CAST.filter((n) => n <= top));
      // even a record that knows every cast voice gets only the counts this build can reach
      ES.game.core.update((r) => { r.cast = {}; ES.game.cast.list().forEach((c) => { r.cast[c.id] = { met: 1, n: 12, id: 5, at: 1 }; }); });
      const known = ES.game.cast.counts().known;
      assert.ok(known >= 20, 'fixture record knows ' + known);
      assert.deepEqual(M.check().filter((m) => m.kind === 'cast').map((m) => m.id), M.CAST.filter((n) => n <= top && n <= known).map((n) => 'cast.known@' + n));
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
    assert.equal(W.VERSION, 'w3', 'the routes changed with the ramps (1.1 M5: Crowd’s later rungs add closer and more voices)');
    W.STOPS.crowd.forEach(([venue, ramp]) => {
      const st = { ex: 'crowd', dial: 'tmr', pins: {} };
      assert.ok(Math.min(...ramp.map((x) => W.rungLevel(st, x))) >= 0, venue + ': ' + JSON.stringify(ramp));
      ramp.forEach((x, i) => { if (i) assert.ok(W.rungHarder(st, ramp[i - 1], x), venue + ' rung ' + i + ' harder than the one before'); });
    });
    const hits = weeksWith(ES, (s) => s.ex === 'crowd');
    assert.ok(hits.length >= 2, 'weeks with a Crowd stop: ' + hits.length);
    hits.forEach(({ wk, s }) => W.trials(wk, s.k).forEach((t, i) => {
      Object.entries(W.rungDials(s, s.ramp[i])).forEach(([k, v]) => assert.equal(t.setting.dials[k], v, wk + ' rung ' + i + ' played as named: ' + k));
      assert.ok(!t.meta.limited, wk + ' rung ' + i + ' floored');
    }));
  }
};
