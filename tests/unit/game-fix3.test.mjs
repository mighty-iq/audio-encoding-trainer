// Fix round 3 of the game layer (brief docs/dev/briefs/fix3-game.md): packs of the game's own plans (RV11-code H1),
// mark and season texts (RV11-claims C11-01, C11-02, C11-09, C11-11), sittings that count (FRESH-B-11 M6), sets whose
// answers memory could give (ruling R14 c) and the level read from a window of recent trials (ruling R16, second
// amendment).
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
      // 1.2 parity rule: plan.packs leaves out the packs the single offline file does not carry (data/packs.js single: false)
      const need = E.packsNeeded(plan, { phase: null }).filter((n) => G.core.everyBuild(n));
      need.forEach((n) => assert.ok(plan.packs.includes(n), plan.kind + ': plan.packs holds ' + n));
      plan.packs.forEach((n) => assert.ok(G.core.everyBuild(n), plan.kind + ': plan.packs names ' + n + ', which the offline file leaves out'));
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
    // 1.3 (S6): Home says it once; wherever the studies are named, the sentence is whole
    const home = src('ui-home.js'), whole = (home.match(/placebo-controlled game studies we know of, the gains were gone one to two months after play stopped/g) || []).length;
    assert.ok(whole >= 1); assert.equal((home.match(/placebo-controlled/g) || []).length, whole);
  },
  'C11-09: the daily minute and the weekly invite in the fixed form: built by the Chimera community, post your card there'(ES, assert) {
    [['screen-daily.js', 'daily'], ['screen-weekly.js', 'weekly']].forEach(([f, w]) => {
      const t = src(f);
      assert.ok(!/Compare with friends|compare nights with friends/.test(t), f);
      assert.ok(t.includes("Earshot was built by the Chimera community on Discord. Post your card there: ', ES.core.chimera.linkEl('discord.gg/chmr', { where: '" + w + "' })"), f);
    });
  },
  async 'C11-11 + RV11-play P4/P8: three distinct season goals of practice and variety, no growth goal (R16, second amendment)'(ES0, assert, env) {
    const ES = await spawnGame(env), S = ES.game.season, t = Date.UTC(2026, 11, 3, 18);
    const o = S.goalOptions();
    assert.deepEqual(o.map((x) => x.id), ['days', 'exercises', 'firsts']);
    assert.equal(new Set(o.map((x) => x.text)).size, 3, 'three different goals');
    assert.ok(o.every((x) => /^(Train|Find) /.test(x.text) && !/grow|improv|better|beyond/i.test(x.text)), JSON.stringify(o));
    assert.ok(/12 different days/.test(o[0].text) && /4 different exercises/.test(o[1].text) && /3 firsts/.test(o[2].text), JSON.stringify(o));
    const r1 = ES.game.migrate.blank();
    r1.season = { i: 1, start: t, at: t, goal: null, opts: [{ id: 'grow:far', kind: 'grow', ex: 'far', n: 2, text: 'an earlier build’s goal' }], level0: 0 };
    const cur = S.current(r1, t + DAY);
    assert.deepEqual(cur.opts.map((x) => x.id), ['days', 'exercises', 'firsts'], 'an earlier build’s offers are replaced while no goal is picked');
    assert.ok(!S.pick(r1, 'grow:far', t + DAY), 'a growth goal cannot be picked');
    assert.ok(S.pick(r1, 'exercises', t + DAY) && r1.season.goal.kind === 'exercises');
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
  async 'Trace ceilings: every ceiling the last boards show counts, at once (1.3 S3); nothing is subtracted for the start (R16, second amendment)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, t = Date.now(), r = ES.game.migrate.blank();
    ES.ex = ES.ex || {}; ES.ex.seek = { meter: () => ({ boards: 10, finished: 6, ceil: 1, low: 3, corners: 2, recent: 1.2, recentN: 5, yard: [], yardN: 0 }) };
    r.start.seek = { at: t - 30 * DAY, v1: true, done: 1, last: t };
    const two = (lv) => [{ focus: 'ceil', level: lv, correct: true }, { focus: 'ceil', level: lv, correct: true }];
    const got = MK.check(r, 'seek', 'seek', t, null, { results: two(0) }).map((m) => m.id).sort();
    assert.deepEqual(got, ['t:seek@0', 't:seek@3', 't:seek@6'], JSON.stringify(got));
    assert.deepEqual(MK.check(r, 'seek', 'seek', t + DAY, null, { results: two(0) }), [], 'each is said once');
    assert.equal(MK.level(r, t + DAY).level, 3);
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
  async 'RV11-play P17: the bar holds its furthest point toward the same rung; no set speaks of measuring (1.3 S3)'(ES0, assert, env) {
    const ES = await spawnGame(env), MK = ES.game.marks, E = ES.engine, t = Date.now(), r = ES.game.migrate.blank();
    r.start.far = { at: t - 20 * DAY, v1: true, done: 1, last: t };
    const d = E.dialDef('far', 'dist'), rg = ES.game.milestones.all().filter((x) => x.ex === 'far' && x.dial === 'dist')[0];
    const easy = d.dir > 0 ? d.min : d.max, u0 = Math.min(d.dir * easy, d.dir * rg.at - MK.step(d)), u1 = d.dir * rg.at;
    const at = (f) => ({ at: t, d: { 'far.dist': { m: d.dir * (u0 + f * (u1 - u0)) + d.dir * MK.P.zLate * 0.5, s: 0.5, n: 40 } } });   // careful value a share f of the way
    r.west.far = at(0.6);
    MK.noteMeter(r, 'far', t);
    const a = MK.meters(r, t).find((x) => x.ex === 'far').next;
    assert.ok(a && a.rung === rg.id && Math.abs(a.frac - 0.6) < 1e-6 && !a.held && a.n === 40, JSON.stringify(a));
    r.west.far = at(0.3);
    MK.noteMeter(r, 'far', t + DAY);
    const b = MK.meters(r, t + DAY).find((x) => x.ex === 'far').next;
    assert.ok(b.held && Math.abs(b.frac - 0.6) < 1e-3, 'held at 0.6: ' + JSON.stringify(b));
    assert.ok(b.nowText && !/grow|beyond your start/.test(b.nowText), b.nowText);
    const ES2 = await spawnGame(env), entry = () => ({ ex: 'crowd', n: 20, correct: 16, ctxKey: 'crowd', focus: 'tmr', foci: { tmr: 20 } });
    const n1 = ES2.game.record.settle({ set: entry(), index: 0, results: [] }, { plan: {}, now: t });
    const n2 = ES2.game.record.settle({ set: entry(), index: 1, results: [] }, { plan: {}, now: t + 3600e3 });
    assert.ok(!/measur/i.test(JSON.stringify([n1, n2])), 'the first week holds back nothing a player reads about');
  },
  async 'R16 second amendment: the window recovers a known threshold under the engine’s own psychometric; its SD depends on the window, not on time played'(ES0, assert, env) {
    const ES = await spawnGame(env), W = ES.game.window, E = ES.engine, t = Date.UTC(2026, 11, 1, 18);
    ['dist', 'rt60', 'noise'].forEach((id) => { const d = E.dialDef('far', id); setDial(ES, 'far.' + id, d.prior.m, 0.3, 80); });
    const d = E.dialDef('far', 'dist'), rng = ES.core.rng('window-test'), theta = d.prior.m + d.dir * 1.5;
    // trials around a true threshold, outcomes drawn from the engine's own model with the dial there
    const make = (th, n, t0) => {
      const F = W._model('far', 'far.dist', th), rows = [];
      for (let i = 0; i < n; i++) {
        const dials = { dist: Math.max(d.min, Math.min(d.max, Math.round(th + 3 * (rng.next() - 0.5)))), rt60: Math.round(E.dialDef('far', 'rt60').prior.m), noise: E.dialDef('far', 'noise').prior.m };
        const pr = F.predict('far', dials, {}, { ctxKey: 'far', focus: 'dist', gamma: 0.25 });
        rows.push([t0 + i, 'far', dials, 'dist', [], {}, 0.25, rng.next() < pr ? 1 : 0, 1]);
      }
      return rows;
    };
    const r = ES.game.migrate.blank();
    r.gbuf.far = make(theta - d.dir * 4, 150, t - 9 * DAY).concat(make(theta, 150, t));   // older trials, far easier, fall out of the window
    const e = W.estimates(r, 'far')['far.dist'];
    assert.ok(e && e.n === 150 && Math.abs(e.m - theta) < 3 * e.s, 'θ ' + theta + ': ' + JSON.stringify(e));
    assert.ok(e.s > 0.1 && e.s < 2, 'SD ' + e.s);
    setDial(ES, 'far.dist', d.prior.m, 0.05, 5000);                           // years of play: a tight posterior
    const e2 = W.estimates(r, 'far')['far.dist'];
    assert.ok(Math.abs(e2.s - e.s) < 0.02 * e.s && Math.abs(e2.m - e.m) < 0.05, 'the same window, the same estimate: ' + JSON.stringify([e, e2]));
    const few = ES.game.migrate.blank(); few.gbuf.far = make(theta, W.P.minFocus - 1, t);
    assert.equal(W.estimates(few, 'far')['far.dist'], undefined, 'fewer than ' + W.P.minFocus + ' focus trials: no estimate');
    W.add(few, 'far', make(theta, 400, t + DAY));
    assert.equal(few.gbuf.far.length, W.P.keep, 'the buffer keeps the last ' + W.P.keep);
  },
  'R16 second amendment: the window keeps scored training trials only'(ES, assert) {
    const W = ES.game.window, spec = { ex: 'far', setting: { dials: { dist: 4, rt60: 3, noise: 6 }, focus: 'dist' }, question: { slots: [{ options: ['a', 'b', 'c', 'd'] }] }, meta: { ctxKey: 'far' } };
    assert.ok(W.compact(spec, { prop: 1 }), 'a scored trial counts');
    [{ meta: { ctxKey: 'far', memoryPossible: true } }, { meta: { ctxKey: 'far', catch: true } }, { setting: Object.assign({}, spec.setting, { learn: false }) }, { meta: { ctxKey: 'far', daily: { day: 'x' } } },
      { meta: { ctxKey: 'far', listen: true } }, { setting: Object.assign({}, spec.setting, { warmup: true }) }, { meta: { ctxKey: 'far', yardstick: true } }]
      .forEach((o, i) => assert.equal(W.compact(Object.assign({}, spec, o), { prop: 1 }), null, 'left out: ' + i));
    assert.equal(W.compact(spec, { prop: 1, aside: true }), null, 'a set-aside answer is left out');
    assert.equal(W.compact(spec, { prop: 1, isCatch: true }), null, 'a "not there" trial is left out');
  }
};
