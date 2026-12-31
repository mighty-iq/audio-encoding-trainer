// 1.3, the shell's side of the plan and of a finished set (js/ui/session.js, session-info.js; contracts 1.3 with K4, K5,
// K15, K21 of docs/dev/reviews/RV13-contracts.md). Engine and data as built, the store on an in-memory Storage, no DOM.
// Run: node tests/unit/run.mjs ui13b
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { makeStorage } from './run.mjs';

const CORE = ['js/core/util.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/core/clock.js'];

async function shell(settings) {
  const ES = loadEngine({ realData: true, files: CORE.concat(ENGINE_FILES, ['js/ui/session-info.js', 'js/ui/session-store.js', 'js/ui/session.js']) });
  const said = [], went = [];
  await ES.core.store.init({ storage: makeStorage(), force: true });
  ES.core.clock = { start() {}, stop() {}, resume() {}, activeMs: () => 1000 };
  ES.core.router = { go: (name, p) => went.push([name, p]), has: () => true, current: () => null };
  ES.core.playtest = { enabled: () => false };
  ES.audio.render = ES.audio.play = () => {};
  ES.packs = ES.packs && Object.keys(ES.packs).length ? ES.packs : { x: 1 };
  ES.ui.toast = (t) => said.push(t);
  ES.ui.w = { dialText: () => '' };
  ES.core.store.update('profile', (r) => { r.settings = Object.assign(r.settings || {}, settings || {}); ES.engine.exercises.forEach((x) => { r.tutorials = r.tutorials || {}; r.tutorials[x] = 1; }); });
  return { ES, said, went };
}
export function setup() { return {}; }
const sig = (p) => JSON.stringify(p.sets.map((s) => [s.exId, s.trials, s.kind]));

export const tests = {
  async 'K5: Start plays the plan that Home was shown, with a mix, a length and "Not tonight"'(_, assert) {
    for (const [st, skip] of [[{}, 0], [{ sessionMin: 40 }, 0], [{ mix: { v: 1, ex: { far: 'more', seek: 'off' }, at: 5 } }, 0], [{ sessionMin: 40 }, 1]]) {
      const { ES } = await shell(st), P = ES.engine.planner, I = ES.ui.sessionInfo, S = ES.ui.session;
      assert.equal(I.planOptions().rng, undefined, 'no generator of the shell\'s own');
      if (skip) { const first = P.tonight(I.planOptions()).exercises[1].ex; S.skip(first); assert.deepEqual(I.planOptions().skip, [first]); assert.ok(!P.tonight(I.planOptions()).exercises.some((x) => x.ex === first), 'not tonight'); }
      const shown = P.tonight(I.planOptions()), s = S.start();
      assert.ok(!s.demo && s.sets.length, 'a real session');
      assert.equal(sig({ sets: s.sets.map((x) => x.plan) }), sig(shown));
    }
  },
  async 'K5: "Not tonight" can be taken back, and ends with the training day'(_, assert) {
    const { ES } = await shell(), S = ES.ui.session;
    S.skip('far'); S.skip('echo'); S.skip('far', false);
    assert.deepEqual(S.skipped(), ['echo']);
    assert.deepEqual(S.skipped(Date.now() + 30 * 3600000), [], 'gone the next day');
  },
  async 'K4: the session\'s log entry carries lead, mix, minutes and plan; a set by hand does not count as planned'(_, assert) {
    const { ES } = await shell({ mix: { v: 1, ex: { far: 'more', seek: 'off' }, at: 5 }, sessionMin: 25 }), S = ES.ui.session;
    const want = ES.engine.planner.tonight(ES.ui.sessionInfo.planOptions()), s = S.start();
    assert.equal(s.log.plan, 1); assert.equal(s.log.mix, 'more:far;off:seek'); assert.equal(s.log.minutes, 25); assert.deepEqual(s.log.lead, want.lead);
    S.abandon({ discard: true });
    const h = S.start({ sets: [{ exId: 'far', trials: 20, kind: 'normal' }], title: 'Far' });
    assert.equal(h.log.plan, undefined); assert.equal(h.log.lead, undefined);
    S.abandon({ discard: true });
    const st = S.start({ mode: 'storm', kind: 'storm', title: 'Storm', only: ['crowd', 'far'] });
    assert.equal(st.log.plan, undefined, 'an extra Storm session is not the evening\'s plan');
  },
  async 'a mix in which nothing can play says so and never starts the demo'(_, assert) {
    const { ES, said } = await shell(), P = ES.engine.planner, was = P.session;
    P.session = () => ({ sets: [], notes: [{ kind: 'mix', text: 'Nothing in your mix can play here yet.' }] });
    assert.equal(ES.ui.session.start(), null); assert.equal(ES.ui.session.state(), null); assert.equal(said.length, 1);
    P.session = was;
  },
  async 'K15: a result carries the trial\'s setting, whether it was an easy one, and the second dial'(_, assert) {
    const { ES } = await shell(), F = ES.engine.flow, I = ES.ui.sessionInfo, sc = F.start('crowd', { seed: 'k15', trials: 16, mode: 'edge' }), out = [];
    for (let i = 0; i < 16; i++) { const t = F.next(sc), r = F.answer(sc, t, { picks: t.question.slots.map((s) => s.answer) }); out.push([t, I.recOf(t, r.result, I.focusLevel)]); }
    assert.ok(out[0][1].easy === true && out.some((x) => !x[1].easy), 'the warm-up is easy, others are not');
    out.forEach(([t, r]) => { assert.equal(!!r.easy, !!(t.setting.warmup || t.setting.anchor)); assert.equal(r.dials[r.focus], r.level); assert.equal(r.second, t.setting.second || undefined); });
    const two = I.recOf({ setting: { focus: 'dist', second: 'snr', dials: { dist: 5, snr: 3, x: null } } }, { correct: true, prop: 1 }, I.focusLevel);
    assert.deepEqual([two.second, two.dials], ['snr', { dist: 5, snr: 3 }]);
  },
  async 'K21, S4: Challenge and Aim reach the set runner, and Challenge only the sets it holds for'(_, assert) {
    const { ES } = await shell({ challenge: 'hard' }), S = ES.ui.session, F = ES.engine.flow, was = F.start, got = [];
    F.start = function (ex, o) { got.push(o); return was(ex, o); };
    S.start(); assert.equal(got[0].challenge, 'hard'); S.abandon({ discard: true });
    S.start({ sets: [{ exId: 'far', trials: 20, kind: 'normal' }] }); assert.equal(got[1].challenge, 'hard', 'Play a set'); S.abandon({ discard: true });
    S.start({ kind: 'venue', sets: [{ exId: 'far', trials: 20, kind: 'venue' }] }); assert.equal(got[2].challenge, undefined, 'a venue set'); S.abandon({ discard: true });
    S.start({ sets: [{ exId: 'far', trials: 16, kind: 'aim', aim: { dial: 'dist', at: 5 }, role: 'other' }] });
    assert.deepEqual(got[3].aim, { dial: 'dist', at: 5 }); assert.deepEqual(S.state().sets[0].sc.aim, { dial: 'dist', at: 5 });
    F.start = was;
  },
  async 'U4: after two weeks or more away each exercise says its rule once more; one that merely did not come up does not'(_, assert) {
    const { ES } = await shell(), I = ES.ui.sessionInfo, DAY = 864e5, now = Date.now();
    const s = (id, ago, ...ex) => ({ id, start: now - ago * DAY, end: now - ago * DAY + 6e5, answered: 20, sets: ex.map((e) => ({ ex: e, n: 20 })) });
    const set = (l) => ES.core.store.update('log', (r) => { r.sessions = l; }), due = (...x) => x.map((ex) => I.ruleDue(ex, null));
    set([s('a', 40, 'crowd', 'far'), s('b', 20, 'crowd', 'echo')]);
    assert.deepEqual(due('crowd', 'far', 'echo'), [true, true, true], 'away for 20 days');
    assert.deepEqual(due('voices'), [false], 'never played: the tutorial');
    set([s('a', 40, 'crowd', 'far'), s('b', 20, 'crowd'), s('c', 1, 'crowd')]);
    assert.deepEqual(due('crowd', 'far'), [false, true], 'the day after the return Far still has its rule to say, Crowd has said it');
    set([s('a', 30, 'far'), s('b', 21, 'crowd'), s('c', 12, 'crowd'), s('d', 2, 'crowd')]);
    assert.deepEqual(due('crowd', 'far'), [false, false], 'Far did not come up for a month, but the player was here');
    set([s('a', 13, 'crowd')]); assert.deepEqual(due('crowd'), [false], '13 days');
    ES.engine.exercises.forEach((ex) => assert.ok(I.RULES[ex], 'a rule for ' + ex));
  },
  async 'C-13: a set can play with the packs that are loaded, a fixed set never'(_, assert) {
    const { ES } = await shell();
    ES.core.loader = { missing: (n) => n.slice(), present: () => false, bytesOf: () => 0 };
    const code = (await import('node:fs')).readFileSync(new URL('../../js/ui/packgate.js', import.meta.url), 'utf8');
    const F = ES.engine.planner.session.constructor; new F('window', code)({ ES, console });
    const G = ES.ui.packGate, was = ES.engine.packs.canPlay;
    ES.engine.packs.canPlay = (ex) => ex === 'crowd';
    assert.equal(G.playable({ exId: 'crowd', plan: { exId: 'crowd' } }), true);
    assert.equal(G.playable({ exId: 'far', plan: { exId: 'far' } }), false, 'nothing here to play');
    for (const plan of [{ clipPacks: ['a'] }, { make() {} }, { learn: false }]) assert.equal(G.playable({ exId: 'crowd', plan }), false, 'a fixed set stays on its own packs');
    assert.ok(G.needed({ exId: 'crowd', plan: { packs: 'all' } }).length > 0); assert.deepEqual(G.needed({ exId: 'crowd', plan: { packs: 'present' } }), []);
    ES.engine.packs.canPlay = was;
  }
};
