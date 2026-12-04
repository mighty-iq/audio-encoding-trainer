// Fix round 3 of the game layer (brief docs/dev/briefs/fix3-game.md): packs of the game's own plans (RV11-code H1),
// mark and season texts (RV11-claims C11-01, C11-02, C11-09, C11-11), sittings that count (FRESH-B-11 M6), sets whose
// answers memory could give (ruling R14 c) and the level that counts growth (ruling R16).
// Run: node tests/unit/run.mjs game-fix3
import { spawnGame } from './game-env.mjs';
export { setup } from './game-env.mjs';

/** Every pack a trial plays from (its sound and its replays), read the long way. */
function packsPlayed(ES, t) {
  const man = ES.data.manifest.clips, out = new Set();
  const walk = (x) => {
    if (typeof x === 'string') { if (man[x] && man[x].pack) out.add(man[x].pack); return; }
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x && typeof x === 'object') Object.values(x).forEach(walk);
  };
  walk(t.audio); walk(t.feedback);
  return out;
}

export const tests = {
  async 'H1: the daily minute, the weekly and a yardstick name their packs as planner plans do, and every pack their trials play'(ES0, assert, env) {
    const ES = await spawnGame(env, { realData: true, extra: ['data/packs.js'] }), G = ES.game, E = ES.engine;
    assert.ok(Object.keys(ES.data.packs || {}).length > 5, 'the real pack table is loaded');
    // a brand-new player is in the first-day phase; the game's fixed sets still read every pack they play from
    assert.equal(E.packs.phase(E.learner), 'first');
    const plans = [G.daily.plan('2026-12-04'), G.daily.plan('2026-12-09'), G.weekly.plan('2026-W49', { all: true })];
    Object.keys(G.yardstick.TIERS).forEach((ex) => { const p = G.yardstick.plan(ex); if (p) plans.push(p); });
    assert.ok(plans.length >= 6, 'plans: ' + plans.length);
    let wider = 0;
    for (const plan of plans) {
      assert.equal(plan.phase, 'all', plan.kind);
      const need = E.packsNeeded(plan, { phase: null });
      need.forEach((n) => assert.ok(plan.packs.includes(n), plan.kind + ': plan.packs holds ' + n));
      for (const s of plan.sets) {
        assert.equal(s.packs, 'all', plan.kind + ' ' + s.exId + ': the set reads every pack');
        assert.ok(Array.isArray(s.clipPacks) && s.clipPacks.length > 0, plan.kind + ' ' + s.exId + ': clipPacks');
        for (let i = 0; i < s.trials; i++) {
          packsPlayed(ES, s.make(i)).forEach((n) => assert.ok(s.clipPacks.includes(n), plan.kind + ' ' + s.exId + ' trial ' + i + ' plays from ' + n));
        }
        s.clipPacks.forEach((n) => assert.ok(plan.packs.includes(n), plan.kind + ': plan.packs holds ' + n));
        if (s.clipPacks.some((n) => !need.includes(n))) wider++;
        // with the engine's device-independent scope, a fixed set draws only from the 'first' packs and its exercise's own
        if (E.items.data && typeof E.items.data.fromPacks === 'function') {
          const fixed = G.core.fixedPacks(s.exId);
          s.clipPacks.forEach((n) => assert.ok(fixed.includes(n), plan.kind + ' ' + s.exId + ': ' + n + ' is one of its fixed packs'));
        }
      }
    }
    // the reason for clipPacks: babble and beds come from other exercises' packs (packsNeeded names the exercise's own)
    assert.ok(wider > 0, 'some fixed set plays from a pack its exercise is not tagged with');
  }
};
