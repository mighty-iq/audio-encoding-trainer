// The planner of 1.3 (js/engine/planner.js): Home's plan is the plan that plays, the player's mix, what is due, whole
// amounts in real minutes, "Not tonight", the forecast, Aim. Planner only: the fixture with every exercise ready, seconds
// a trial from R22 (tests/sim/mix.mjs world). Rates and gaps over weeks: node tests/sim/mix.mjs.
// Run: node tests/unit/run.mjs engine-planner13
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, makeWindow, loadScripts } from './run.mjs';
import { world, same, playPlan, talks, DAY, HOUR } from '../sim/mix.mjs';

export function setup() { return world(); }

const at = (d, h = 18, m = 0) => new Date(2026, 0, 5 + d, h, m).getTime();            // local days: day 0 is a Monday
const key = (t) => new Date(t).toDateString();
/** A learner who has met every exercise: ages[ex] = days since its last training day (default 3). */
function known(ES, now, ages = {}, seed = 'k') {
  const E = ES.engine, lr = E.learner.create(null, () => now);
  lr.state.seed = seed; lr.state.n = 900; lr.state.first = now - 60 * DAY;
  E.exercises.forEach((ex) => { lr.state.recent[ex] = [0.7]; const a = ages[ex] === undefined ? 3 : ages[ex]; if (a !== null) E.dose.note(lr, ex, 's', 60, key(now - a * DAY)); });
  return lr;
}
const some = (now, ago, sets = [{ ex: 'crowd', n: 20 }], more) => Object.assign({ id: 'x' + ago, start: now - ago * DAY, end: now - ago * DAY + 900000, answered: 20, sets }, more || {});
const exs = (p) => p.exercises.map((x) => x.ex);
const first = (p) => p.sets.filter((s) => !s.check)[0];
/** The planner's source with one text replaced, running in this engine's window; returns a function that puts the real one back. */
function mutate(ES, from, to) {
  const file = path.join(ROOT, 'js', 'engine', 'planner.js'), src = fs.readFileSync(file, 'utf8'), F = ES.engine.planner.session.constructor, win = new F('return this')(), end = "(typeof window !== 'undefined' ? window : globalThis)";
  const run = (s) => new F('window', s.replace(end, () => '(window)'))(win);
  if (src.split(from).length !== 2) throw new Error('mutation: text not found once: ' + from);
  run(src.replace(from, () => to));
  return () => run(src);
}

export const tests = [
  { name: 'tonight() is what session() returns next, at any hour of the training day, and leaves no trace (random players; check 12)', fn(ES, assert) {
    const res = same(ES, 250, 'unit');
    assert.deepEqual(res.bad, {}, JSON.stringify(res.first));
    assert.ok(res.seen.skip > 80 && res.seen.off > 60 && res.seen.midnight > 5 && res.seen.more > 30 && res.seen.stock > 5, JSON.stringify(res.seen));
  } },
  { name: 'control: the same check calls out planners that are wrong on purpose', fn(ES, assert) {
    for (const [what, from, to, sign] of [
      ['a draw by the clock', 'c.day, same,', 'now, same,', 'later that day'],
      ['a preview that writes', 'var p = plan(opts); delete p.owes; return p;', 'return session(opts);', 'a trace'],
      ['Off left in', 'c.on = X().on(c.mix, c.ready);', 'c.on = c.ready.slice();', 'Off was planned'],
      ['skips in the seed', 'X().key(c.mix), mode, c.minutes]', "X().key(c.mix), mode, c.minutes, (opts.skip || []).join()]", 'a skip moved another exercise'],
      ['a rest counted twice', 'lr.state.plat[ex].rest--;', 'lr.state.plat[ex].rest -= 2;', 'wrote more than it owes']]) {
      const back = mutate(ES, from, to);
      try { assert.ok(same(ES, 200, 'unit').bad[sign] > 0, what); } finally { back(); }
    }
    assert.deepEqual(same(ES, 60, 'unit').bad, {}, 'the real one is back');
  } },
  { name: 'reading the day’s amount writes nothing to the record', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => at(0)), was = JSON.stringify(lr.state);
    E.exercises.forEach((ex) => { E.dose.today(ex, { learner: lr, now: at(0) }); E.dose.trainingDays(lr, ex, 1); E.dose.days(lr, ex); E.dose.amountOf(ex, 'edge', lr); });
    E.dose.trainedToday(lr, at(0));
    assert.equal(JSON.stringify(lr.state), was);
  } },
  { name: 'the draw’s seed counts planned sessions only: a set by hand, the daily minute or a session’s id change nothing, a planned session does', fn(ES, assert) {
    const P = ES.engine.planner, now = at(10, 20), old = some(now, 3), fixed = { id: 'd', start: at(10, 9), end: at(10, 9) + 60000, answered: 6, kind: 'daily', sets: [{ ex: 'far', n: 6, learn: false }] };
    let moved = 0;
    for (let i = 0; i < 40; i++) {
      const lr = known(ES, now, {}, 's' + i), ask = (ss) => exs(P.tonight({ learner: lr, log: { sessions: ss }, now })).join();
      const base = ask([old]);
      assert.equal(ask([Object.assign({}, old, { id: 'other' })]), base);
      const gone = P.tonight({ learner: lr, log: { sessions: [old] }, now }).sets[0].kind;           // three days without a session: a gentle opening
      assert.equal(gone, 'fresh');
      // (the daily minute is a session of that day, so there is no opening set after it: the same exercises otherwise)
      const last = some(now, 1), b2 = ask([old, last]);
      assert.equal(ask([old, last, fixed]), b2, 'the daily minute');
      assert.equal(ask([old, last, Object.assign({}, fixed, { sets: [{ ex: 'far', n: 6 }] })]), b2, 'a set by hand (its tallies are the learner’s)');
      if (ask([old, last, Object.assign({}, fixed, { plan: 1 })]) !== b2) moved++;
    }
    assert.ok(moved > 25, 'another planned session draws anew: ' + moved + ' of 40');
  } },
  { name: 'one plan a training day: the morning and the evening ask alike, a sitting past midnight stays on its day', fn(ES, assert) {
    const E = ES.engine, P = E.planner;
    // last session on Monday evening: on Wednesday it is a day away (the overnight check), on Thursday two (a gentle opening)
    const end = { focus: 'dist', end: { dist: 6 }, voices: [] }, log = { sessions: [{ id: 'a', start: at(0, 20), end: at(0, 20, 20), answered: 20, sets: [Object.assign({ ex: 'far', n: 20 }, end)] }] };
    [6, 13, 19, 23].forEach((h) => {
      const w = P.tonight({ learner: known(ES, at(2, h), { far: 2 }), log, now: at(2, h) }), t = P.tonight({ learner: known(ES, at(3, h), { far: 3 }), log, now: at(3, h) });
      assert.equal(w.sets[0].kind, 'overnight', 'Wednesday ' + h); assert.ok(/^Your last day's hardest: /.test(w.sets[0].text));
      assert.equal(t.sets[0].kind, 'fresh', 'Thursday ' + h); assert.equal(t.sets[0].daysAway, 2);
    });
    // 23:50, then ten past midnight with the sitting going on, then an hour later: a new day
    const lr = known(ES, at(4, 23, 30)), L = { sessions: [some(at(4), 1)] }, p = P.session({ learner: lr, log: L, now: at(4, 23, 30) });
    playPlan(ES, lr, L, p, at(4, 23, 30), undefined, p.sets[0].trials + 9);
    const a = P.tonight({ learner: lr, log: L, now: at(4, 23, 50) }), b = P.tonight({ learner: lr, log: L, now: at(5, 0, 10) }), c = P.tonight({ learner: lr, log: L, now: at(5, 1, 30) });
    assert.deepEqual(b, a); assert.ok([exs(p)[0], exs(p)[1]].includes(a.exercises[0].ex), 'an unfinished exercise first');
    assert.equal(c.sets[0].kind, 'overnight', 'after a pause the next day begins');
  } },
  { name: 'Off is never planned: weeks of plans, the morning check, the opening set, a new player’s first exercises, the forecast', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix;
    E.exercises.forEach((off) => {
      const mix = M.set(M.set(null, off, 'off', 1).mix, off === 'far' ? 'crowd' : 'far', 'more', 2).mix;
      for (const fresh of [false, true]) {
        let now = at(0); const lr = fresh ? E.learner.create(null, () => now) : known(ES, now, { [off]: 40 }), log = { sessions: [] };
        for (let d = 0; d < 24; d += [1, 1, 2, 3][d % 4]) {
          now = at(d);
          const o = { learner: lr, log, now, mix }, f = P.forecast(o, 3), p = P.session(o);
          assert.ok(!p.sets.some((s) => s.exId === off) && !p.notes.some((n) => (n.exercises || []).some((x) => x.ex === off)), off + ' on day ' + d);
          assert.ok(!f.share[off] && !(P.freshEars(o) && P.freshEars(o).exId === off) && !(P.overnight(o) && P.overnight(o).exId === off));
          playPlan(ES, lr, log, p, now);
          if (d % 5 === 0) log.sessions.push({ id: 'hand' + d, start: now + HOUR, end: now + HOUR, answered: 20, sets: [{ ex: off, n: 20, day: key(now), focus: E.dials[off][0].id, end: { [E.dials[off][0].id]: E.dials[off][0].max }, voices: [] }] });   // by hand it still plays
        }
      }
    });
  } },
  { name: 'More leads: one exercise every second session, two in turn two sessions in three, from the log, first set and main exercise', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix;
    const run = (mix, n, week) => {
      const lr = known(ES, at(0)), log = { sessions: [some(at(0), 2)] }, out = [];
      for (let i = 0; i < n; i++) {
        const now = at(week ? Math.floor(i / 3) * 7 + [0, 2, 4][i % 3] : i), p = P.session({ learner: lr, log, now, mix });
        const m = p.lead && M.state(mix, p.lead.ex) === 'more' ? p.lead.ex : '-';
        // (the morning check opens the day where its exercise is trained tonight anyway)
        if (m !== '-') { const s = p.sets.filter((x) => x.kind !== 'overnight' || x.exId === m)[0]; assert.equal(p.lead.by, 'more'); assert.equal(s.exId, m, 'its set comes first'); assert.equal(s.role, 'edge'); assert.equal(p.exercises.filter((x) => x.role === 'edge').length, 1); }
        assert.equal(p.mix, M.key(mix));
        out.push(m); playPlan(ES, lr, log, p, now);
      }
      return out.join(' ');
    };
    const one = M.set(null, 'repair', 'more', 1).mix, two = M.set(one, 'far', 'more', 2).mix;
    for (const week of [false, true]) {                                     // every day, and Monday, Wednesday, Friday
      assert.equal(run(one, 8, week), 'repair - repair - repair - repair -');
      assert.match(run(two, 9, week), /^(far repair - ){3}$|^(repair far - ){3}$|^(far repair -|repair far -)( far repair -| repair far -){2}$/);
    }
  } },
  { name: 'More’s turn: only a planned session it led and was played in uses it up; a new More leads the same evening; an old log counts for nothing', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, now = at(9), mix = M.set(null, 'voices', 'more', 1).mix, lr = known(ES, now), lead = (last, m = mix) => { const p = P.tonight({ learner: lr, log: { sessions: [some(now, 2), last] }, now, mix: m }); return p.lead && p.lead.by === 'more' ? p.lead.ex : null; };
    const by = { plan: 1, lead: { ex: 'voices', by: 'more' }, mix: M.key(mix), minutes: 20 };
    assert.equal(lead(some(now, 1, [{ ex: 'voices', n: 22 }], by)), null, 'it led last time');
    assert.equal(lead(some(now, 1, [{ ex: 'voices', n: 22 }], Object.assign({}, by, { lead: { ex: 'far', by: 'fresh' } }))), 'voices', 'it came, and another one led');
    assert.equal(lead(some(now, 1, [{ ex: 'far', n: 6, kind: 'overnight' }], by)), 'voices', 'left during the morning check, before its first set');
    assert.equal(lead(some(now, 1, [{ ex: 'voices', n: 22 }], Object.assign({}, by, { plan: undefined }))), 'voices', 'not a planned session');
    assert.equal(lead(some(now, 1, [{ ex: 'voices', n: 22 }])), 'voices', 'a session of 1.2');
    assert.equal(lead(some(now, 1, [{ ex: 'voices', n: 22 }], by), M.goal(null, 'far', 3)), 'far', 'the switch was moved after it: the new one leads tonight');
    // reached today: its turn waits
    const done = known(ES, now, { voices: 0 }); const p = P.tonight({ learner: done, log: { sessions: [some(now, 2)] }, now, mix });
    assert.ok(!exs(p).includes('voices') && !(p.lead && p.lead.ex === 'voices'));
  } },
  { name: 'a new player: the introduction’s order for two sessions, without what is off, whatever is on More; from the third session More leads with the unmet ones behind it', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, lr = E.learner.create(null, () => at(0)), log = { sessions: [] };
    const mix = M.set(M.set(null, 'voices', 'more', 1).mix, 'far', 'off', 2).mix, met = [];
    for (let i = 0; i < 3; i++) {
      const p = P.session({ learner: lr, log, now: at(2 * i), mix });
      if (i < 2) { assert.deepEqual(p.lead, { ex: exs(p)[0], by: 'intro' }); assert.ok(p.sets.filter((s) => s.newEx).length === 3); }
      if (!i) assert.equal(exs(p)[0], 'crowd');
      if (i === 2) { assert.deepEqual(p.lead, { ex: 'voices', by: 'more' }); assert.equal(first(p).exId, 'voices'); }
      exs(p).forEach((ex) => { if (!met.includes(ex)) met.push(ex); });
      playPlan(ES, lr, log, p, at(2 * i));
    }
    assert.deepEqual(met.slice().sort(), E.exercises.filter((ex) => ex !== 'far').sort(), 'every other exercise is met in three sessions');
  } },
  { name: 'Focus and a dose lever lead first, More the session after; a More exercise is never at rest; both levers are counted down once', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, mix = M.set(null, 'repair', 'more', 1).mix, lab = { weakest: 'rooms' };
    const run = (o, plat) => {
      const lr = known(ES, at(0), {}, o.seed || 'k'), log = { sessions: [some(at(0), 1)] }, out = [];
      if (plat) lr.state.plat = plat;
      for (let i = 0; i < 12; i++) { const p = P.session(Object.assign({ learner: lr, log, now: at(i), mix }, o)); out.push(p.lead ? p.lead.by : '-'); playPlan(ES, lr, log, p, at(i)); }
      return [out, lr];
    };
    const [f] = run({ mode: 'focus', lab });
    f.forEach((x, i) => { if (x === 'focus' && f[i + 1]) assert.equal(f[i + 1], 'more', f.join(' ')); });
    assert.ok(f.filter((x) => x === 'focus').length >= 3, f.join(' '));
    const [d, lr] = run({}, { far: { doseN: 5, n: 1 } });
    assert.deepEqual(d.slice(0, 9), ['dose', 'more', 'dose', 'more', 'dose', 'more', 'dose', 'more', 'dose'].slice(0, d.lastIndexOf('dose') + 1).concat(d.slice(d.lastIndexOf('dose') + 1, 9)), d.join(' '));
    assert.equal(lr.state.plat.far.doseN, 0);
    // a rest makes an exercise rare, unless the player has put it on More
    const seen = (m) => { let n = 0; for (let i = 0; i < 200; i++) { const l = known(ES, at(0), {}, 'r' + i); l.state.plat = { crowd: { rest: 3, n: 1 } }; const p = P.tonight({ learner: l, log: { sessions: [some(at(0), 1, [], { plan: 1, lead: { ex: 'crowd', by: 'more' }, sets: [{ ex: 'crowd', n: 9 }] })] }, now: at(0), mix: m }); if (exs(p).includes('crowd')) n++; } return n; };
    const rest = seen(null), more = seen(M.set(null, 'crowd', 'more', 1).mix);
    assert.ok(rest < 45 && more > rest + 50, rest + ' at rest, ' + more + ' on More');
    const l = known(ES, at(0)); l.state.plat = { crowd: { rest: 3, n: 1 }, far: { rest: 1, n: 1 } }; P.session({ learner: l, log: { sessions: [] }, now: at(0) });
    assert.deepEqual([l.state.plat.crowd.rest, l.state.plat.far.rest], [2, 0]);
  } },
  { name: 'P6: fourteen days without a training day bring an exercise back, the longest first and one a session; an exercise at rest or never met is not due', fn(ES, assert) {
    const E = ES.engine, P = E.planner, count = (ages, plat, o) => { const n = {}; for (let i = 0; i < 120; i++) { const lr = known(ES, at(0), ages, 'due' + i); if (plat) lr.state.plat = plat; exs(P.tonight(Object.assign({ learner: lr, log: { sessions: [some(at(0), 1)] }, now: at(0) }, o || {}))).forEach((ex) => { n[ex] = (n[ex] || 0) + 1; }); } return n; };
    assert.equal(count({ voices: 14 }).voices, 120, 'on the fourteenth day');
    const early = count({ voices: 13 }).voices || 0; assert.ok(early < 90, 'the day before it is the draw’s: ' + early);
    const two = count({ voices: 20, seek: 16 }); assert.equal(two.voices, 120, 'the longest'); assert.ok((two.seek || 0) < 60, 'the other waits for the next session: ' + two.seek);
    const rest = count({ voices: 20 }, { voices: { rest: 2, n: 1 } }); assert.ok((rest.voices || 0) < 60, 'at rest: ' + rest.voices);
    // a row that only names the day's main exercise is no training day
    const lr = known(ES, at(0), { echo: 20 }); E.dose.role(lr, 'echo', 'edge', key(at(-1)));
    assert.ok(exs(P.tonight({ learner: lr, log: { sessions: [some(at(0), 1)] }, now: at(0) })).includes('echo'));
  } },
  { name: 'after two days without a session the exercise that waited longest opens gently, on More’s turn the More one; freshEars() names the same', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, now = at(0), log = { sessions: [some(now, 5), some(now, 3)] }, ages = { crowd: 3, far: 3, voices: 9 };
    const p = P.tonight({ learner: known(ES, now, ages), log, now });
    assert.equal(p.sets[0].kind, 'fresh'); assert.equal(p.sets[0].exId, 'voices', 'until 1.2: the one trained most'); assert.deepEqual(p.lead, { ex: 'voices', by: 'fresh' });
    assert.ok(p.sets[0].trials >= 20 && p.exercises[0].ex === 'voices');
    assert.ok(!/\d|away|missed|edge|fresh/i.test(p.sets[0].text), p.sets[0].text);
    const mix = M.set(null, 'far', 'more', 1).mix, o = { learner: known(ES, now, ages), log, now, mix };
    assert.deepEqual([P.tonight(o).sets[0].exId, P.tonight(o).sets[0].kind, P.tonight(o).lead], ['far', 'fresh', { ex: 'far', by: 'more' }]);
    const led = { sessions: [some(now, 3, [{ ex: 'far', n: 20 }], { plan: 1, lead: { ex: 'far', by: 'more' } })] };
    assert.equal(P.tonight(Object.assign({}, o, { log: led })).sets[0].exId, 'voices', 'far led last time');
    for (const q of [{ learner: known(ES, now, ages), log, now }, o, Object.assign({}, o, { log: led })]) assert.equal(P.freshEars(q).exId, P.tonight(q).sets[0].exId);
    assert.equal(P.freshEars({ learner: known(ES, now), log: { sessions: [some(now, 2)] }, now }), null, 'one day without a session is no break');
    // skipped tonight: the gentle start stays, on the next exercise
    const s = P.tonight({ learner: known(ES, now, ages), log, now, skip: ['voices'] });
    assert.equal(s.sets[0].kind, 'fresh'); assert.ok(!exs(s).includes('voices'));
  } },
  { name: 'every exercise of a plan gets its whole amount, at every length, inside the time; at most three; the main one first, A B A B', fn(ES, assert) {
    const E = ES.engine, P = E.planner, U = E.dose.UNIT, sizes = {};
    for (const minutes of P.MINUTES.choices) for (let i = 0; i < 120; i++) {
      const lr = known(ES, at(0), {}, 'len' + i), p = P.tonight({ learner: lr, log: { sessions: [some(at(0), 1)] }, now: at(0), minutes }), sets = p.sets.filter((s) => !s.check), names = exs(p);
      p.exercises.forEach((x) => { assert.ok(x.trials * (U[x.ex] || 1) >= 40, `${minutes} min: ${x.ex} ${x.trials}`); assert.ok(x.trials * (U[x.ex] || 1) <= 50, `${x.ex} ${x.trials}`); assert.equal(x.scored, 40); });
      assert.ok(names.length <= 3); assert.equal(p.minutes, minutes);
      assert.ok(p.seconds <= minutes * 60 * (names.length > 1 ? 1.1 : 1.25) + 1, minutes + ' min: ' + p.seconds + ' s, ' + names);
      sets.forEach((s, k) => { if (k && names.length > 1 && sets.slice(k).some((x) => x.exId !== s.exId)) assert.notEqual(s.exId, sets[k - 1].exId, names + ''); });
      assert.equal(sets[0].role, 'edge'); assert.ok(sets.filter((s) => s.role === 'edge').every((s) => s.exId === sets[0].exId));
      (sizes[minutes] = sizes[minutes] || []).push(names.length);
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(mean(sizes[20]) > 2.4 && mean(sizes[10]) >= 1 && mean(sizes[25]) > mean(sizes[20]), JSON.stringify(Object.fromEntries(Object.entries(sizes).map(([k, a]) => [k, mean(a)]))));
    assert.equal(P.tonight({ learner: known(ES, at(0)), log: { sessions: [] }, now: at(0) }).minutes, P.MINUTES.def);
    // Seek's 40 items are two sets of seven boards; a day broken off is finished, not doubled
    const seek = P.tonight({ learner: known(ES, at(0), { seek: 30 }), log: { sessions: [some(at(0), 1)] }, now: at(0) }).sets.filter((s) => s.exId === 'seek').map((s) => s.trials);
    assert.deepEqual(seek, [7, 7]);
    const lr = known(ES, at(0)); E.dose.note(lr, 'crowd', 's', 10, key(at(0)));
    assert.deepEqual(P.tonight({ learner: lr, log: { sessions: [some(at(0), 0.05)] }, now: at(0) }).sets.filter((s) => s.exId === 'crowd').map((s) => s.trials), [15, 15]);
    // an answer or two set aside as too quick leave the day full
    const lf = known(ES, at(0)); E.dose.note(lf, 'far', 's', 38, key(at(0)));
    assert.ok(!exs(P.tonight({ learner: lf, log: { sessions: [some(at(0), 0.05)] }, now: at(0) })).includes('far'));
  } },
  { name: '"Not tonight" takes out its exercise and keeps the others; the last one that can play stays; the mix is not touched', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, now = at(0), log = { sessions: [some(now, 1)] };
    for (let i = 0; i < 60; i++) {
      const lr = known(ES, now, {}, 'skip' + i), o = { learner: lr, log, now }, all = exs(P.tonight(o));
      const skip = [];
      while (skip.length < 8) {
        const p = P.tonight(Object.assign({}, o, { skip })), here = exs(p);
        assert.ok(here.length >= 1 && !here.some((ex) => skip.includes(ex)) || here.length === 1, here + ' skip ' + skip);
        all.filter((ex) => !skip.includes(ex)).forEach((ex) => assert.ok(here.includes(ex), ex + ' lost its place when ' + skip + ' went'));
        skip.push(E.exercises.filter((ex) => !skip.includes(ex))[i % (8 - skip.length)]);
      }
      const last = P.tonight(Object.assign({}, o, { skip })); assert.deepEqual(exs(last), [skip[7]], 'all eight skipped: the last one tapped stays');
    }
    const mix = M.set(null, 'crowd', 'more', 1).mix, was = JSON.stringify(mix), p = P.tonight({ learner: known(ES, now), log, now, mix, skip: ['crowd'] });
    assert.ok(!exs(p).includes('crowd')); assert.ok(!(p.lead && p.lead.by === 'more')); assert.equal(JSON.stringify(mix), was);
  } },
  { name: 'when little or nothing can play the plan says so: K29, one exercise left, Focus on an exercise that is off, everything played today', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, now = at(0), log = { sessions: [some(now, 1)] }, kinds = (p) => p.notes.map((n) => n.kind);
    const off = ['crowd', 'far'].reduce((m, ex) => M.set(m, ex, 'off', 1).mix, null);
    const none = P.session({ learner: known(ES, now), log, now, mix: off, available: ['crowd', 'far'] });
    assert.deepEqual([none.sets, none.exercises, kinds(none)], [[], [], ['mix']]); assert.equal(none.seconds, 0);
    const one = P.tonight({ learner: known(ES, now), log, now, mix: off, available: ['crowd', 'far', 'echo'] });
    assert.deepEqual([exs(one), kinds(one)], [['echo'], ['mix', 'plan']]); assert.ok(/only Echo/.test(one.notes[0].text));
    assert.deepEqual(kinds(P.tonight({ learner: known(ES, now), log, now, available: ['echo'] })), ['plan'], 'a caller’s own list (Storm’s page) is no matter of the mix');
    const fo = P.tonight({ learner: known(ES, now), log, now, mode: 'focus', lab: { weakest: 'rooms' }, mix: M.set(null, 'far', 'off', 1).mix });
    assert.deepEqual([fo.mode, fo.effective, fo.notes[0].kind, fo.notes[0].ex], ['focus', 'edge', 'focus-off', 'far']);
    const edge = P.tonight({ learner: known(ES, now), log, now, mode: 'edge', mix: M.set(null, 'far', 'off', 1).mix }); assert.deepEqual(exs(fo), exs(edge), 'as Edge would plan');
    // a mix of two, both played today: Start gives another round, not an empty plan (1.2: the demo session)
    const two = E.exercises.filter((ex) => ex !== 'crowd' && ex !== 'far').reduce((m, ex) => M.set(m, ex, 'off', 1).mix, null), lr = known(ES, now, { crowd: 0, far: 0 });
    const again = P.session({ learner: lr, log, now, mix: two });
    assert.deepEqual([exs(again).sort(), kinds(again)], [['crowd', 'far'], ['again', 'plan']]);
  } },
  { name: 'Conversation plays only talks that count: sets as long as they allow, ten at most, five at least; fewer give the place away, under More too', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, now = at(0), log = { sessions: [some(now, 1)] }, mix = M.goal(null, 'names', 1);
    const ask = (n, o) => { E.items.fresh = (ex) => (ex === 'conversation' ? n : Infinity); E.items.freshFrom = (ex, t) => t + 6 * DAY; return P.tonight(Object.assign({ learner: known(ES, now, { conversation: 20, echo: 3 }), log, now }, o || {})); };
    try {
      for (const [n, want] of [[121, [10, 10]], [20, [10, 10]], [14, [7, 7]], [11, [6, 5]], [10, [10]], [7, [7]], [5, [5]]]) {
        const p = ask(n, { mix }); assert.deepEqual(p.lead, { ex: 'conversation', by: 'more' }); assert.deepEqual(p.sets.filter((s) => s.exId === 'conversation').map((s) => s.trials), want, n + ' talks');
      }
      const p = ask(4, { mix }), note = p.notes.filter((x) => x.kind === 'stock')[0];
      assert.ok(!p.sets.some((s) => s.exId === 'conversation')); assert.deepEqual(p.lead, { ex: 'echo', by: 'more' }, 'the turn goes to the other one on More');
      assert.deepEqual([note.ex, note.days], ['conversation', 6]); assert.ok(/no new talks/.test(note.text) && /back in 6 days/.test(note.text), note.text);
      assert.equal(ask(4, { mix: M.set(null, 'conversation', 'more', 1).mix }).lead, null, 'alone on More: the draw');
      // a forecast uses the talks up
      E.items.fresh = (ex) => (ex === 'conversation' ? 26 : Infinity);
      const f = P.forecast({ learner: known(ES, now), log, now, mix: M.set(null, 'conversation', 'more', 1).mix }, 8);
      assert.ok(f.share.conversation <= 2, 'twenty and six talks: ' + JSON.stringify(f.share));
    } finally { delete E.items.fresh; delete E.items.freshFrom; }
    // the model of the wait (28, 56, … days and two thirds of the stock) used by tests/sim/mix.mjs
    const t = talks(121); assert.equal(t.play(121, 0), 121); assert.equal(t.count(27), 0); assert.equal(t.count(28), 41); assert.equal(t.play(20, 28), 20); assert.equal(t.count(28), 41);
  } },
  { name: 'forecast(): the first session is tonight’s, the next lie as far apart as the last ones did, all from the real rule, without a trace', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, now = at(28), lr = known(ES, now), log = { sessions: [0, 2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25].map((d) => some(at(d), 0)) }, mix = M.goal(null, 'loud', 1);
    const was = JSON.stringify([lr.state, log]), f = P.forecast({ learner: lr, log, now, mix, skip: ['far'] }, 6);
    assert.equal(JSON.stringify([lr.state, log]), was);
    assert.equal(f.gap, 2); assert.equal(f.sessions.length, 6); assert.deepEqual(f.sessions[0].exercises, exs(P.tonight({ learner: lr, log, now, mix, skip: ['far'] })));
    E.exercises.forEach((ex) => assert.equal(f.share[ex] || 0, f.sessions.filter((s) => s.exercises.includes(ex)).length, ex));
    assert.ok(f.share.crowd >= 2 && f.share.conversation >= 2 && f.share.crowd + f.share.conversation >= 5, JSON.stringify(f.share));
    assert.equal(P.forecast({ learner: lr, log: { sessions: [] }, now }).sessions.length, 4);
    // played as planned, the sessions come as they were forecast
    const l2 = known(ES, now), L2 = { sessions: log.sessions.slice() }, g = P.forecast({ learner: l2, log: L2, now, mix }, 5).sessions.map((s) => s.exercises.slice().sort().join()), real = [];
    for (let i = 0; i < 5; i++) { const t = now + 2 * i * DAY, p = P.session({ learner: l2, log: L2, now: t, mix }); real.push(exs(p).sort().join()); playPlan(ES, l2, L2, p, t); }
    assert.ok(g.filter((x, i) => x === real[i]).length >= 4, g.join(' | ') + ' against ' + real.join(' | '));
  } },
  { name: 'aim(): one set at exactly that rung, or why not; one an exercise a day; none for Seek', fn(ES, assert) {
    const E = ES.engine, P = E.planner, now = at(0), lr = known(ES, now), log = { sessions: [some(now, 1)] }, aim = (exId, dial, a, o) => P.aim(Object.assign({ learner: lr, exId, dial, at: a, now, log }, o || {})), was = JSON.stringify([lr.state, log]);
    const ok = aim('far', 'dist', 5);
    assert.ok(ok.ok && ok.why === null && ok.p >= 0.55, JSON.stringify(ok));
    assert.deepEqual([ok.set.exId, ok.set.trials, ok.set.kind, ok.set.aim, ok.set.role], ['far', 16, 'aim', { dial: 'dist', at: 5 }, 'other']);
    assert.equal(aim('echo', 'snr', 6).set.trials, 10); assert.equal(aim('conversation', 'snr', 6).set ? aim('conversation', 'snr', 6).set.trials : 10, 10);
    assert.deepEqual(['seek', 'far', 'far', 'crowd', 'nope'].map((ex, i) => aim(ex, ['snr', 'nope', 'dist', 'tmr', 'x'][i], [0, 1, 99, NaN, 1][i]).why), ['seek', 'unknown', 'unknown', 'unknown', 'unknown']);
    assert.equal(aim('crowd', 'tmr', -3).why, 'build', 'never under 0 dB');
    assert.equal(aim('crowd', 'space', 2).why, 'headphones');
    assert.equal(aim('crowd', 'swell', 2).why, 'later', 'voices that move have not come yet');
    const hard = aim('far', 'dist', 10); assert.ok(hard.why === 'hard' && hard.p < 0.55, JSON.stringify(hard));
    // several rungs ahead for a player who is far beyond them
    const good = known(ES, now); good.state.dials['far.dist'] = { m: 11, s: 0.8, n: 200, at: now, h: [] };
    assert.ok(P.aim({ learner: good, exId: 'far', dial: 'dist', at: 10, now, log }).ok);
    // fine steps wait for the exercise's second stage; nameable ones do not
    assert.equal(aim('crowd', 'similar', 2).why, 'stage'); assert.notEqual(aim('crowd', 'similar', 0).why, 'stage');
    const st = known(ES, now); E.stage.record(st, 'crowd', 'crowd', 'focus').s = 'runs'; assert.notEqual(P.aim({ learner: st, exId: 'crowd', dial: 'similar', at: 2, now, log }).why, 'stage');
    // once a day, on the training day
    const day = (h, ex) => ({ sessions: [{ id: 'q', start: at(0, h), end: at(0, h) + 600000, answered: 16, sets: [{ ex, n: 16, kind: 'aim', day: key(at(0)) }] }] });
    assert.equal(aim('far', 'dist', 5, { log: day(9, 'far') }).why, 'today'); assert.ok(aim('far', 'dist', 5, { log: day(9, 'crowd') }).ok); assert.ok(aim('far', 'dist', 5, { log: day(9, 'far'), now: at(1) }).ok);
    assert.equal(JSON.stringify([lr.state, log]), was, 'asking leaves no trace');
    E.items.fresh = (ex) => (ex === 'conversation' ? 3 : Infinity);
    try { assert.equal(aim('conversation', 'snr', 6).why, 'stock'); E.items.fresh = () => 7; const c = aim('conversation', 'snr', 8); assert.ok(!c.ok || c.set.trials === 7, JSON.stringify(c)); } finally { delete E.items.fresh; }
  } },
  { name: 'the texts name a trial by its exercise’s noun and use no builder’s word', fn(ES, assert) {
    const E = ES.engine, P = E.planner, M = E.mix, seen = new Set(), bad = /\b(sitting|block|trials?|items?|slot|weight|lead|due|dial|stage|overnight|fresh ears|edge)\b/i;
    for (let i = 0; i < 80; i++) {
      const now = at(i), mix = i % 3 ? M.goal(null, M.GOALS[i % 5].id, 1) : M.set(null, 'far', 'off', 1).mix, end = { focus: 'dist', end: { dist: 6 }, voices: [] };
      E.items.fresh = (ex) => (ex === 'conversation' && i % 4 === 0 ? 2 : Infinity); E.items.freshFrom = () => null;
      const p = P.tonight({ learner: known(ES, now, {}, 't' + i), log: { sessions: i % 5 === 4 ? [] : [some(now, 1 + (i % 4), [Object.assign({ ex: 'far', n: 20 }, end), Object.assign({ ex: 'crowd', n: 20 }, { focus: 'tmr', end: { tmr: 0 }, voices: [] })])] }, now, mix, mode: i % 6 ? 'edge' : 'focus', lab: { weakest: 'rooms' } });
      p.notes.map((n) => n.text).concat(p.sets.map((s) => s.text)).filter(Boolean).forEach((t) => { seen.add(t.replace(/\d+/g, 'n')); assert.ok(!bad.test(t.replace(/like Edge/, '')), t); });
      assert.match(p.notes.filter((n) => n.kind === 'plan')[0].text, /^Today: .*\(\d+ (calls|sentences|messages|talks|voices|boards)/);
    }
    delete E.items.fresh; delete E.items.freshFrom;
    assert.ok([...seen].some((t) => /^Yesterday's hardest: .* The first three (calls|sentences) check it again after a night's sleep/.test(t)), [...seen].join('\n'));
  } },
  { name: 'saves of 1.0.1 to 1.2.1 plan without a word, in every mode, at 40 a day; the store’s converted lengths are the planner’s choices', fn(ES, assert, env) {
    const E = ES.engine, P = E.planner, load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'unit', f), 'utf8'));
    for (const f of ['core-save101.json', 'core-save110.json', 'core-save120.json', 'core-save121.json']) {
      const s = load(f).storage, rec = (k) => JSON.parse(s['earshot.v1.' + k]).rec, log = rec('log'), learner = rec('learner');
      assert.ok(Array.isArray(log.sessions) && log.sessions.length && learner.dials, f);
      const last = log.sessions[log.sessions.length - 1], now = (last ? last.end : at(0)) + DAY, lr = E.learner.create(learner, () => now);
      for (const mode of ['edge', 'path', 'variety', 'focus', 'storm']) {
        const p = P.tonight({ learner: lr, log, now, mode, lab: { weakest: 'open' } });
        assert.ok(p.exercises.length >= 1 && p.exercises.every((x) => x.scored === 40), f + ' ' + mode); assert.deepEqual(P.session({ learner: E.learner.create(learner, () => now), log, now, mode, lab: { weakest: 'open' } }), p);
      }
    }
    const win = makeWindow(); assert.deepEqual(loadScripts(win, ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js']), []);
    const SC = win.ES.core.storeSchema;
    for (let m = 5; m <= 60; m++) assert.ok(P.MINUTES.choices.includes(SC.realMinutes(m)), m + ' → ' + SC.realMinutes(m));
    assert.deepEqual([10, 15, 20, 30].map(SC.realMinutes), [15, 20, 25, 25]); assert.equal(SC.realMinutes(undefined), P.MINUTES.def);
  } }
];
