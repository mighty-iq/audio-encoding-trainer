// Game layer 1.1: the daily minute (plan C8), ghost races and the crew card (C6) — js/game/daily.js.
// Run: node tests/unit/run.mjs game-daily
import { spawnGame } from './game-env.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;
const res = (m) => m.split('').map((c) => ({ correct: c === '1', prop: c === '1' ? 1 : 0, slots: 2 }));

export const tests = {
  async 'C8: one challenge per UTC day, identical for every player and record, about a minute, never teaching the learner'(ES0, assert, env) {
    const A = await spawnGame(env), B = await spawnGame(env, { realData: false }), D = A.game.daily;
    assert.equal(D.dayKey(Date.UTC(2026, 11, 3, 23, 59)), '2026-12-03'); assert.equal(D.dayKey(Date.UTC(2026, 11, 4, 0, 1)), '2026-12-04');
    // B has a different record and a trained learner: nothing of it may change the day's trials
    B.game.core.update((r) => { r.daily['2026-12-01'] = { ex: 'crowd', marks: '11111111', at: 1 }; });
    B.engine.learner.state.dials['crowd.tmr'] = { m: -6, s: 0.5, n: 90, at: 1 }; B.engine.learner.save();
    for (const day of ['2026-12-03', '2026-12-04', '2026-12-05']) {
      const ta = A.game.daily.trials(day), tb = B.game.daily.trials(day), rt = D.route(day);
      assert.deepEqual(JSON.parse(JSON.stringify(ta)), JSON.parse(JSON.stringify(tb)), day + ': identical trials');
      assert.ok(ta.length >= 7 && ta.length <= 8, 'about a minute: ' + ta.length);
      ta.forEach((t, i) => {
        assert.equal(t.setting.learn, false); assert.equal(t.setting.noUpdate, true); assert.equal(t.meta.learn, false);
        Object.entries(A.game.weekly.rungDials(rt, rt.ramp[i])).forEach(([k, v]) => assert.equal(t.setting.dials[k], v, 'the fixed ramp: ' + k));
        if (t.ex === 'crowd') assert.ok(t.setting.dials.tmr >= 0, 'Crowd never below 0 dB (R4)');
      });
      const p = D.plan(day);
      assert.equal(p.kind, 'daily'); assert.equal(p.learn, false); assert.equal(p.sets[0].learn, false); assert.equal(p.sets[0].trials, ta.length);
      assert.deepEqual(p.sets[0].make(0), JSON.parse(JSON.stringify(ta[0])));
    }
    const exs = new Set(); for (let d = 1; d <= 28; d++) exs.add(D.route('2026-11-' + String(d).padStart(2, '0')).ex);
    assert.ok(exs.size >= 3, 'the exercise changes from day to day: ' + [...exs].join());
  },
  async 'C8: the first run of the day is its card, later runs are practice; days are counted in all, never in a row'(ES0, assert, env) {
    const ES = await spawnGame(env), D = ES.game.daily, day = '2026-12-03', n = D.route(day).ramp.length;
    let out;
    ES.game.core.update((r) => { out = D.onSet(r, { kind: 'daily', day }, res('1'.repeat(n - 2) + '00'), Date.UTC(2026, 11, 3, 9)); });
    assert.equal(out.practice, false);
    ES.game.core.update((r) => { out = D.onSet(r, { kind: 'daily', day }, res('1'.repeat(n)), Date.UTC(2026, 11, 3, 10)); });
    assert.equal(out.practice, true);
    const rs = D.result(day);
    assert.equal(rs.right, n - 2, 'the card keeps the first run'); assert.equal(rs.practice.length, 1);
    ES.game.core.update((r) => { D.onSet(r, { kind: 'daily', day: '2026-12-05' }, res('1'.repeat(n)), Date.UTC(2026, 11, 5, 9)); });
    assert.equal(D.count(), 2, 'days played in all');
    const txt = D.shareText(rs, { nickname: 'Owl' });
    assert.ok(/Daily minute · 2026-12-03 · Owl/.test(txt) && /discord\.gg\/chmr/.test(txt) && txt.includes(D.code(rs)), txt);
    assert.ok(!/in a row|streak/i.test(txt));
  },
  async 'C6: codes round-trip; a pasted code is checked; a code from another build is named as such'(ES0, assert, env) {
    const ES = await spawnGame(env), D = ES.game.daily;
    const c = D.code({ day: '2026-12-03', marks: '10110110', identity: D.identity() });
    assert.ok(/^ESD-20261203-10110110-[0-9a-z]{4}$/.test(c), c);
    assert.deepEqual(D.parseCode('look: ' + c + ' !'), { kind: 'daily', day: '2026-12-03', marks: '10110110', id: D.idHash() });
    assert.deepEqual(D.parseCode('ESW-2026W49-110100......111000101010-abcd'), { kind: 'weekly', week: '2026-W49', marks: '110100......111000101010', id: 'abcd' });
    assert.equal(D.parseCode('ESD-2026-12-03-101'), null); assert.equal(D.parseCode('<script>'), null);
    let a, b;
    ES.game.core.update((r) => { a = D.addCode(r, 'hello', 1); b = D.addCode(r, 'ESD-20261203-11111100-zzzz', 2); });
    assert.equal(a.ok, false); assert.ok(/ESD- or ESW-/.test(a.why));
    assert.equal(b.ok, true); assert.equal(b.other, true, 'another build: said so');
  },
  async 'C6: the ghost is your best run of the exercise one step further, or a friend’s code; the race comes after the set'(ES0, assert, env) {
    const ES = await spawnGame(env), D = ES.game.daily, day = '2026-12-10', ex = D.route(day).ex, n = D.route(day).ramp.length;
    assert.equal(D.ghost(ES.core.store.get('game'), day), null, 'no earlier run of this exercise: no ghost');
    const other = Array.from({ length: 30 }, (_, i) => '2026-11-' + String(i + 1).padStart(2, '0')).find((d) => D.route(d).ex === ex);
    assert.ok(other, 'an earlier day with the same exercise');
    ES.game.core.update((r) => { r.daily[other] = { ex, marks: '1101' + '0'.repeat(n - 4), at: 1 }; });
    const g = D.ghost(ES.core.store.get('game'), day);
    assert.equal(g.kind, 'own'); assert.equal(g.marks, '1111' + '0'.repeat(n - 4), 'its first miss turned into a hit');
    let out;
    ES.game.core.update((r) => { out = D.onSet(r, { kind: 'daily', day }, res('11111' + '0'.repeat(n - 5)), 5); });
    assert.ok(out.ghost && out.ghost.a === 5 && out.ghost.b === 4 && /You passed your ghost/.test(out.ghost.text), JSON.stringify(out.ghost));
    ES.game.core.update((r) => { D.addCode(r, 'ESD-' + day.replace(/-/g, '') + '-' + '1'.repeat(n) + '-' + D.idHash(), 9); });
    const g2 = D.ghost(ES.core.store.get('game'), day);
    assert.equal(g2.kind, 'friend'); assert.equal(g2.marks, '1'.repeat(n), 'a friend’s run as it is');
    assert.ok(/friend’s run stays ahead/.test(D.race(out.ghost.you, g2).text));
  },
  async 'C6: the crew card adds runs of the same day together, with no ranking, and carries the Chimera link'(ES0, assert, env) {
    const ES = await spawnGame(env), D = ES.game.daily, day = '2026-12-03', n = D.route(day).ramp.length;
    ES.game.core.update((r) => {
      D.onSet(r, { kind: 'daily', day }, res('1100' + '0'.repeat(n - 4)), 1);
      D.addCode(r, 'ESD-20261203-' + ('0011' + '0'.repeat(n - 4)) + '-' + D.idHash(), 2);
      D.addCode(r, 'ESD-20261204-' + '1'.repeat(n) + '-' + D.idHash(), 3);          // another day: not in today's card
    });
    const c = D.crew(ES.core.store.get('game'), 'daily', day);
    assert.equal(c.members, 2); assert.equal(c.right, 4); assert.equal(c.rungs, 4);
    assert.equal(c.cleared.slice(0, 4), '1111');
    assert.ok(/discord\.gg\/chmr/.test(c.text) && /No ranking/.test(c.text) && !/1st|first place|winner|rank \d/i.test(c.text), c.text);
  },
  async 'weekly: the share text carries a crew code too'(ES0, assert, env) {
    const ES = await spawnGame(env), W = ES.game.weekly, wk = '2026-W49';
    ES.game.core.update((r) => { W.recordStop(r, wk, 0, '110100', 1); });
    const t = W.shareText(W.result(wk));
    assert.ok(/ESW-2026W49-110100\.{18}-[0-9a-z]{4}/.test(t), t);
    assert.equal(ES.game.daily.parseCode(t).kind, 'weekly');
  }
};
