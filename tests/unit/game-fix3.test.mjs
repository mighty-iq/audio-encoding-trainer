// Fix round 3 of the game layer (brief docs/dev/briefs/fix3-game.md): packs of the game's own plans (RV11-code H1),
// mark and season texts (RV11-claims C11-01, C11-02, C11-09, C11-11), sittings that count (FRESH-B-11 M6), sets whose
// answers memory could give (ruling R14 c) and the level that counts growth (ruling R16).
// Run: node tests/unit/run.mjs game-fix3
import fs from 'node:fs';
import path from 'node:path';
import { spawnGame, logTrials } from './game-env.mjs';
import { ROOT } from './game-load.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;
function setDial(ES, key, m, s, n) { const L = ES.engine.learner; L.state.dials[key] = { m, s, n, at: Date.now() }; if (L.save) L.save(); }
function src(f) { return fs.readFileSync(path.join(ROOT, 'js', 'game', f), 'utf8'); }
/** A logged session: sets [{ex, n, partial, learn, kind}], session kind. */
function sess(t, sets, kind) { return { id: 's' + t, start: t, end: t + 6e5, sets, kind }; }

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
  },
  'C11-02: the season texts name both placebo-controlled game studies, as the guide does'(ES, assert) {
    ['screen-season.js', 'ui-home.js', 'season.js'].forEach((f) => assert.ok(!/one placebo-controlled game study/.test(src(f)), f));
    assert.ok(/placebo-controlled game studies we know of, the gains were gone one to two months after play stopped \(Whitton 2017; Lelo de Larrea-Mancera 2022\)/.test(src('screen-season.js')));
    assert.equal((src('ui-home.js').match(/placebo-controlled game studies we know of, the gains were gone one to two months after play stopped/g) || []).length, 2);
  },
  'C11-09: the daily minute and the weekly invite in the fixed form: built by the Chimera community, post your card there'(ES, assert) {
    [['screen-daily.js', 'daily'], ['screen-weekly.js', 'weekly']].forEach(([f, w]) => {
      const t = src(f);
      assert.ok(!/Compare with friends|compare nights with friends/.test(t), f);
      assert.ok(t.includes("Earshot was built by the Chimera community on Discord. Post your card there: ', ES.core.chimera.linkEl('discord.gg/chmr', { where: '" + w + "' })"), f);
    });
  },
  async 'C11-11: a season’s grow goal is the exercise trained most in the last 14 days, and no exercise is offered twice (RV11-play P8)'(ES0, assert, env) {
    const ES = await spawnGame(env), S = ES.game.season, t = Date.UTC(2026, 11, 3, 18), r = ES.game.migrate.blank();
    r.start = { far: { at: t - 30 * DAY, last: t - 20 * DAY }, crowd: { at: t - 30 * DAY, last: t - 3 * DAY }, strange: { at: t - 9 * DAY, last: t } };
    const log = { sessions: [sess(t - 20 * DAY, [{ ex: 'far', n: 400 }]), sess(t - 10 * DAY, [{ ex: 'crowd', n: 40 }, { ex: 'crowd', n: 40 }]), sess(t - 4 * DAY, [{ ex: 'crowd', n: 40 }]),
      sess(t - DAY, [{ ex: 'strange', n: 20 }]), sess(t - DAY, [{ ex: 'strange', n: 60, kind: 'daily', learn: false }], 'daily')] };
    assert.deepEqual(S.trainedRecently(t, log), { crowd: 120, strange: 20 }, 'learning sets of the last two weeks only');
    const o = S.goalOptions(r, t, log);
    assert.equal(o[0].id, 'grow:crowd', 'most in the last 14 days, not the most recent (strange) nor the most ever (far)');
    const exs = o.filter((x) => x.ex).map((x) => x.ex);
    assert.equal(new Set(exs).size, exs.length, 'no exercise twice: ' + JSON.stringify(o));
    // the season's first set: one exercise only, so no second grow goal of the same exercise
    const r1 = ES.game.migrate.blank(); r1.start = { far: { at: t, last: t } };
    const o1 = S.goalOptions(r1, t, { sessions: [] });
    assert.equal(o1.filter((x) => x.ex === 'far').length, 1, JSON.stringify(o1));
    assert.equal(o1.length, 3);
    // while no goal is picked, the options follow the record (built when they are looked at)
    r1.season = { i: 1, start: t, at: t, goal: null, opts: o1, level0: 0 };
    r1.start.crowd = { at: t + DAY, last: t + DAY };
    const cur = S.current(r1, t + DAY);
    assert.ok(cur.opts.some((x) => x.ex === 'crowd'), 'a later look offers the new exercise: ' + JSON.stringify(cur.opts));
    assert.ok(S.pick(r1, cur.opts[1].id, t + DAY) && r1.season.goal.id === cur.opts[1].id);
  },
  'FRESH-B M6 + RV11-play P18: a sitting needs a complete training set; partial tries and fixed sets alone are no sitting'(ES, assert) {
    const R = ES.game.rhythm, t = Date.now();
    assert.equal(R.sitting(sess(t, [{ ex: 'repair', n: 1, partial: true }, { ex: 'echo', n: 1, partial: true }])), false, 'tried, left');
    assert.equal(R.sitting(sess(t, [{ ex: 'repair', n: 1, partial: true }, { ex: 'far', n: 20 }])), true);
    assert.equal(R.sitting(sess(t, [{ ex: 'far', n: 8, kind: 'daily', learn: false }], 'daily')), false, 'a daily minute alone');
    assert.equal(R.sitting(sess(t, [{ ex: 'crowd', n: 12, kind: 'yardstick', learn: false }], 'yardstick')), false, 'a yardstick alone');
    assert.equal(R.sitting(sess(t, [{ ex: 'crowd', n: 24, kind: 'weekly', learn: false }], 'weekly')), false, 'a weekly night out');
    assert.equal(R.sitting(Object.assign(sess(t, [{ ex: 'far', n: 20 }]), { demo: true })), false);
    const log = { sessions: [sess(t, [{ ex: 'repair', n: 1, partial: true }]), sess(t + 1, [{ ex: 'far', n: 20 }]), sess(t + 2, [{ ex: 'far', n: 8, learn: false, kind: 'daily' }], 'daily')] };
    const r = ES.game.migrate.blank(); r.plan = { n: 4, at: t - 30 * DAY };
    assert.equal(R.status(r, t, log).done, 1, 'one sitting this week');
  },
  async 'R14 c: answers memory could give count toward no yardstick claim, surprise first or Trace mark'(ES0, assert, env) {
    const ES = await spawnGame(env), Y = ES.game.yardstick, RC = ES.game.recap, MK = ES.game.marks;
    assert.deepEqual(Y.score([{ correct: true, prop: 1, slots: 2 }, { correct: true, prop: 1, slots: 2, memoryPossible: true }, { correct: false, prop: 0, slots: 2 }]), { k: 2, n: 4 });
    const r = ES.game.migrate.blank(); r.base['far.dist'] = { m: 3, s: 0.5, n: 60, at: 1 };
    logTrials(ES, [[Date.now(), 'far', 'dist', 4, 1, 1, 0]]);
    RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'x' }, [{ correct: true, focus: 'dist', level: 4 }]);
    assert.deepEqual(RC.surprise(r, { ex: 'far', ck: 'far', measuring: false, sid: 'y' }, [{ correct: true, focus: 'dist', level: 7, memoryPossible: true }]), [], 'a remembered answer is no first');
    assert.equal(r.firsts['far.dist'], 4);
    const t = Date.now(), r2 = ES.game.migrate.blank();
    let meter = { boards: 10, finished: 6, ceil: 1, low: 1, corners: 2, recent: 1.2, recentN: 5, yard: [], yardN: 0 };
    ES.ex = ES.ex || {}; ES.ex.seek = { meter: () => meter };
    r2.start.seek = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    MK.check(r2, 'seek', 'seek', t, null, { results: [{ focus: 'ceil', level: 0, correct: true, memoryPossible: true }] });
    assert.ok(!r2.marks['t:seek@0'], 'a remembered board is no Trace pass');
    delete ES.ex.seek;
  },
  async 'R16 + Trace: ceilings at or above the start’s lowest are the start; a lower one counts only while the yardstick boards show a drop'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    let meter = { boards: 10, finished: 6, ceil: 1, low: 3, corners: 2, recent: 1.2, recentN: 5, yard: [1.6, 1.5], yardN: 2 };
    ES.ex = ES.ex || {}; ES.ex.seek = { meter: () => meter };
    r.start.seek = { at: t - 30 * DAY, v1: true, last: t };
    MK.noteSet(r, 'seek', 'seek', t);
    assert.equal(r.start.seek.low0, 3, 'the start: the lowest ceiling finished by the end of the measuring week');
    const res = (lv) => [{ focus: 'ceil', level: lv, correct: true }];
    MK.check(r, 'seek', 'seek', t, null, { results: res(0) });
    meter = Object.assign({}, meter, { finished: 8 });
    const got = MK.check(r, 'seek', 'seek', t + DAY, null, { results: res(0) });
    assert.deepEqual(got.map((m) => m.id + (m.start ? ':start' : '')).sort(), ['t:seek@3:start', 't:seek@6:start'], 'no drop yet: 0 dB waits: ' + JSON.stringify(got));
    meter = Object.assign({}, meter, { finished: 10, yard: [1.6, 1.5, 1.1, 1.0], yardN: 4 });
    MK.check(r, 'seek', 'seek', t + 2 * DAY, null, { results: res(0) });
    meter = Object.assign({}, meter, { finished: 12 });
    const got2 = MK.check(r, 'seek', 'seek', t + 3 * DAY, null, { results: res(0) }).filter((m) => !m.start).map((m) => m.id);
    assert.ok(got2.includes('t:seek@0'), 'with a careful drop on the yardstick boards the lower ceiling counts: ' + got2.join());
    delete ES.ex.seek;
  },
  async 'RV11-play P7: once every cast voice is met, the welcome-back gift is a measured room heard with a known voice'(ES0, assert, env) {
    const ES = await spawnGame(env, { realData: true }), R = ES.game.rhythm, t = Date.UTC(2026, 11, 3, 18);
    const r = ES.game.migrate.blank();
    ES.game.cast.list().forEach((c) => { r.cast[c.id] = { met: t - 40 * DAY, n: 3 }; });
    assert.equal(R.nextVoice(r), null, 'every voice met');
    const log = { sessions: [sess(t - 20 * DAY, [{ ex: 'far', n: 20 }])] };
    const g = R.giftDue(r, t, log);
    assert.ok(g && g.room && /^air\.aachen\.rir\./.test(g.room.id) && g.room.name && g.room.clip, JSON.stringify(g));
    assert.ok(R.give(r, g, t) && r.gifts[g.room.id] === t);
    const g2 = R.nextRoom(r);
    assert.ok(g2 && g2.id !== g.room.id, 'the next return brings another room');
  },
  async 'RV11-play P17 + P19: the bar holds its furthest point toward the same mark; the measuring line is said once'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    r.start.far = { at: t - 20 * DAY, v1: true, done: 1, last: t };
    r.base['far.dist'] = { m: 3, s: 0.6, n: 55, at: t - 10 * DAY };
    logTrials(ES, [1, 2, 3, 4, 5, 6, 7].map((x, i) => [t + i, 'far', 'dist', x, 1, 1, 0]));
    setDial(ES, 'far.dist', 3.4, 0.6, 80);                      // window careful 2.6 of the way from the start (2.23) to 3 m
    MK.noteMeter(r, 'far', t);
    const a = MK.meters(r, t).find((x) => x.ex === 'far').next;
    assert.ok(a.rung === 'far.dist@3' && a.frac > 0.3 && a.frac < 0.7 && !a.held, JSON.stringify(a));
    setDial(ES, 'far.dist', 3.2, 0.6, 90);                      // a weaker day, no mark changed
    const b = MK.meters(r, t + DAY).find((x) => x.ex === 'far').next;
    assert.ok(b.held && Math.abs(b.frac - a.frac) < 1e-3, 'held at ' + a.frac + ': ' + JSON.stringify(b));
    const ES2 = await spawnGame(env), entry = () => ({ ex: 'crowd', n: 20, correct: 16, ctxKey: 'crowd', focus: 'tmr', foci: { tmr: 20 } });
    const n1 = ES2.game.record.settle({ set: entry(), index: 0, results: [] }, { plan: {}, now: t });
    const n2 = ES2.game.record.settle({ set: entry(), index: 1, results: [] }, { plan: {}, now: t + 3600e3 });
    assert.ok(n1.measuring && !n2.measuring, 'said at the first set only');
  }
};
