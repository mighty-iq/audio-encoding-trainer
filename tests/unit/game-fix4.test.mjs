// Fix round 4 of the game layer (brief docs/dev/briefs/fix4-ui.md; review docs/dev/reviews/RV11b-claims.md): the
// welcome-back room gift is one per room and never says "new" (C4); a record of a 1.1 test build says why its old
// marks no longer count (C8); the rung invitation's punctuation (C9); the season share text's plurals and words (C10);
// the yardstick card after its setting moves one step up (C11).
// Run: node tests/unit/run.mjs game-fix4
import { spawnGame } from './game-env.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;
function sess(t, sets, kind) { return { id: 's' + t, start: t, end: t + 6e5, sets, kind }; }

export const tests = {
  async 'C4: room gifts walk the rooms, not the 20 responses; unheard rooms first, and "heard" when Far played it'(ES0, assert, env) {
    const ES = await spawnGame(env, { realData: true }), R = ES.game.rhythm, t = Date.UTC(2026, 11, 3, 18), M = ES.data.manifest.clips;
    const r = ES.game.migrate.blank();
    ES.game.cast.list().forEach((c) => { r.cast[c.id] = { met: t - 40 * DAY, n: 3 }; });
    const rooms = new Set(Object.values(M).filter((c) => c.kind === 'rir' && c.room && !c.room.synthetic).map((c) => String(c.room.name).replace(/\s*\(.*\)\s*$/, '')));
    // the player heard one measured response of the first room in Far last week (the variety record)
    const firstId = Object.keys(M).find((id) => M[id].kind === 'rir' && M[id].room && !M[id].room.synthetic), firstName = String(M[firstId].room.name).replace(/\s*\(.*\)\s*$/, '');
    r.variety = { [R.weekKey(t - 7 * DAY)]: { v: [], r: ['ir:' + firstId], n: [], c: [], t: 20 } };
    const names = [];
    for (let i = 0; i < 12; i++) {
      const g = R.nextRoom(r);
      if (!g) break;
      assert.ok(!/\(/.test(g.name), 'a short name: ' + g.name);
      assert.ok(g.clip && g.voice, 'heard with a known voice');
      assert.equal(g.heard, g.name === firstName, g.name + ' heard: ' + g.heard);
      names.push(g.name);
      R.give(r, { week: 'w' + i, forWeek: 'v' + i, room: g }, t + i);
    }
    assert.equal(new Set(names).size, names.length, 'no room twice: ' + names.join(', '));
    assert.equal(names.length, rooms.size, 'one gift per room (' + rooms.size + ' rooms)');
    assert.equal(names[names.length - 1], firstName, 'the room Far already played comes last');
  },
  async 'C8: confirmed marks of earlier rules are counted apart and do not change the level'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    r.start.far = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    r.marks['d:far.dist#1'] = { kind: 'dial', ex: 'far', dial: 'dist', k: 1, p: [], n: 2, c: t - 5 * DAY };
    r.marks['y:far:0#1'] = { kind: 'yard', ex: 'far', p: [], n: 2, c: t - 4 * DAY };
    r.marks['r:far:x'] = { kind: 'rung', ex: 'far', dial: 'dist', rung: 'x', p: [], n: 2, c: t - 3 * DAY };
    r.marks['d:far.rt60#0'] = { kind: 'dial', ex: 'far', dial: 'rt60', k: 0, start: 1, p: [], n: 2, c: t - 6 * DAY };
    assert.equal(MK.oldMarks(r), 2, 'two marks of earlier rules (a start mark is not one)');
    assert.equal(MK.level(r, t).level, 1, 'only the rung counts');
  },
  async 'C9: the invitation and the rung line are whole sentences with one full stop each'(ES0, assert, env) {
    // 1.3: the invitation tells one high point (K19), the rungs of a set stand in one line of the news (K15)
    const ES = await spawnGame(env), N = ES.game.news, mk = (id) => ES.game.marks.describe('r:' + id, { kind: 'rung', ex: id.split('.')[0], dial: id.split(/[.@]/)[1], rung: id, c: 1 });
    const h = N.high({ marks: [mk('far.dist@4'), mk('far.dist@5')], level: { from: 3, to: 5 } });
    assert.deepEqual(h, { title: 'New rung: Across the room', text: 'You catch the words with the voice 6 m away, about 7 times in 10. Earshot level 5.' });
    assert.equal(N.rungLine([mk('far.dist@4'), mk('far.dist@5')], { from: 3, to: 5 }), '2 new rungs, up to: “Across the room” (6 m away). Level 3 → 5.');
    assert.equal(N.rungLine([mk('far.noise@9')], { from: 5, to: 6 }), 'New rung: speech only 9 dB above the noise. Level 5 → 6.');
    assert.equal(N.high({ marks: [mk('far.noise@9')], level: { from: 5, to: 6 } }), null, 'a rung without a name of its own is no high point');
  },
  async 'C10: the season share text uses rungs and singulars'(ES0, assert, env) {
    const ES = await spawnGame(env), S = ES.game.season;
    const one = S.shareText({ i: 1, marks: 1, families: { far: 1 }, level0: 0, level1: 1, voices: 1, venues: ['cafe'], sittings: 1, goal: null });
    assert.ok(/^1 new rung · /m.test(one) && /Rungs by exercise: /.test(one) && /1 new voice ·/.test(one) && /1 venue opened/.test(one) && /1 session$/m.test(one), one);
    assert.ok(!/Marks by exercise/.test(one));
    const two = S.shareText({ i: 2, marks: 3, families: {}, level0: 1, level1: 4, voices: 0, venues: [], sittings: 5, goal: null });
    assert.ok(/^3 new rungs · /m.test(two) && /5 sessions/.test(two), two);
    assert.ok(/discord\.gg\/chmr/.test(two), 'the Chimera link stays');
  },
  async 'C11: a yardstick due after its setting moved up names the move'(ES0, assert, env) {
    const ES = await spawnGame(env), Y = ES.game.yardstick, t = Date.UTC(2026, 11, 3, 12), r = ES.game.migrate.blank();
    r.start.far = { at: t - 60 * DAY, v1: true, done: 1, last: t - DAY };
    r.yard.far = { tier: 1, at: t - 20 * DAY, runs: [{ at: t - 34 * DAY, day: 'a', tier: 0, k: 11, n: 12 }, { at: t - 20 * DAY, day: 'b', tier: 0, k: 12, n: 12 }] };
    const d = Y.due(r, t).find((x) => x.ex === 'far');
    assert.ok(d && d.tier === 1 && d.lastTier === 0, JSON.stringify(d));
    r.yard.far.runs.push({ at: t - 14 * DAY, day: 'c', tier: 1, k: 8, n: 12 });
    const d2 = Y.due(r, t).find((x) => x.ex === 'far');
    assert.ok(d2 && d2.tier === 1 && d2.lastTier === 1, 'the same setting again: ' + JSON.stringify(d2));
  }
};
