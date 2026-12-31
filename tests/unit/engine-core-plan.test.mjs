// Engine core (m1-engine): planner, plateau and Path — the 1.0 tests that lived in engine-items.test.mjs, carried
// over and updated for 1.1 (B1 daily amounts, B3 Path mastery across days, B4 diagnosis). Run: node tests/unit/run.mjs engine-core
const T0 = 1764000000000, DAY = 86400000;
// A log of `k` sessions of one exercise whose index moves by `slope` dB-eq per session.
function log(ex, k, slope, start = T0) {
  const sessions = [];
  for (let i = 0; i < k; i++) sessions.push({ id: 's' + i, start: start + i * DAY, end: start + i * DAY + 900000,
    sets: [{ ex, n: 40, warmups: 2, idx: i * slope, end: { tmr: -2 - i * slope }, foci: { tmr: 36 }, pb: false, focus: 'tmr' }] });
  return { sessions };
}
const all = (E) => ({ sessions: [{ id: 'p', start: T0 - 3600000, end: T0 - 3000000, answered: 70, sets: E.exercises.map((ex) => ({ ex, n: 10 })) }] });
const trainEx = (p) => [...new Set(p.sets.filter((s) => !s.check).map((s) => s.exId))];

export const tests = [
  { name: 'planner (B1): a sitting trains at most three exercises, alternates them, and the owner\'s priorities weigh in', fn(ES, assert) {
    const E = ES.engine, cnt = {};
    for (let i = 0; i < 300; i++) {
      const lr = E.learner.create(null, () => T0);
      lr.state.assign = { schedule: 'blocked-first', amount: i % 2 ? 40 : 80, at: 0 };
      const p = E.planner.session({ learner: lr, log: all(E), minutes: 20, rng: ES.core.rng('pl' + i), now: T0 });
      // a sitting ends once its exercises have their amounts (RV11-play P6: no sets past the day's amount), so it may hold
      // only the two sets of one exercise's amount (Strange voices: 40 answered and 40 heard)
      assert.ok(p.sets.length >= 2 && p.sets.length <= 7, 'sets ' + p.sets.length);
      assert.ok(trainEx(p).length <= 3, trainEx(p).join(','));
      p.sets.forEach((s, k) => { cnt[s.exId] = (cnt[s.exId] || 0) + s.trials * E.dialMeta[s.exId].secPerTrial; if (k && trainEx(p).length > 1) assert.notEqual(s.exId, p.sets[k - 1].exId, 'twice in a row'); });
      assert.ok(p.sets.every((s) => !s.interlude), 'no 1.0 exposure interludes');
      assert.ok(p.notes.some((n) => n.kind === 'plan' && /^Today: /.test(n.text)));
    }
    // 1.3 (P5c, R22's real seconds): by time, not by sets; Echo's whole amount is under four minutes and fits where
    // Crowd's eight do not, so it comes in more sessions and still gets less of them
    assert.ok(cnt.crowd > cnt.voices && cnt.far > cnt.echo, JSON.stringify(cnt));
  } },
  { name: 'planner (B1; 1.3 P5b): the day\'s amounts — 40 for every exercise, accent work 40 answered + 40 heard; a second sitting continues the day', fn(ES, assert) {
    const E = ES.engine, D = E.dose;
    const lr = E.learner.create(null, () => T0);
    lr.state.assign = { schedule: 'blocked-first', amount: 40, at: 0 };
    // 1.3 (P5b): the main exercise's 60 and the lot of 80 ended; a record that still says 80 gets 40 too
    for (const amount of [40, 80]) {
      lr.state.assign.amount = amount;
      assert.deepEqual([D.amountOf('crowd', 'edge', lr).scored, D.amountOf('crowd', 'other', lr).scored, D.amountOf('far', 'other', lr).scored], [40, 40, 40]);
      assert.deepEqual([D.amountOf('strange', 'edge', lr).scored, D.amountOf('strange', 'other', lr).scored, D.amountOf('strange', 'other', lr).total], [40, 40, 80]);
    }
    assert.equal(D.amountOf('echo', 'other', lr).trials, 20, 'Echo counts two items a trial');
    lr.state.assign.amount = 40;
    // today(): heard items count only on a day with scored practice, and never beyond the listen-only share
    let t = D.today('strange', { learner: lr, now: T0 });
    assert.equal(t.reached, false);
    D.note(lr, 'strange', 'h', 40, T0);
    t = D.today('strange', { learner: lr, now: T0 });
    assert.equal(t.heard, 0, 'listening alone, with nothing answered, does not count');
    D.note(lr, 'strange', 's', 40, T0);
    t = D.today('strange', { learner: lr, now: T0 });
    assert.ok(t.reached && t.scored === 40 && t.heard === 40, JSON.stringify(t));
    // a second sitting the same day continues an exercise whose amount is not reached
    const lr2 = E.learner.create(null, () => T0);
    lr2.state.assign = { schedule: 'blocked-first', amount: 40, at: 0 };
    D.role(lr2, 'repair', 'edge', T0); D.note(lr2, 'repair', 's', 22, T0);
    const p = E.planner.session({ learner: lr2, log: all(E), minutes: 15, rng: ES.core.rng('cont'), now: T0 + 3600000 });
    assert.equal(p.sets.filter((s) => !s.check)[0].exId, 'repair', p.sets.map((s) => s.exId).join(' '));
    assert.equal(p.sets.filter((s) => s.exId === 'repair').reduce((a, s) => a + s.trials, 0), 22, 'what is left of its 40, in one set');
    assert.equal(E.planner.today('repair', { learner: lr2, now: T0 }).amount.scored, 40);
  } },
  { name: 'planner: overnight re-test, fresh ears after 2 days, sleep note after 3 sessions', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => T0), L = log('crowd', 1, 0, T0 - DAY);
    L.sessions[0].sets[0].voices = ['v1'];
    let p = E.planner.session({ learner: lr, log: L, now: T0 + 3600000 });
    assert.equal(p.sets[0].kind, 'overnight'); assert.equal(p.sets[0].hint.focus, 'tmr'); assert.deepEqual(p.sets[0].avoidVoices, ['v1']);
    if (!trainEx(p).includes('crowd')) assert.ok(p.sets[0].check && p.sets[0].trials === 6, 'a short check when Crowd is not trained today');
    p = E.planner.session({ learner: lr, log: log('crowd', 1, 0, T0 - 3 * DAY), now: T0 });
    assert.equal(p.sets[0].kind, 'fresh');
    const today = { sessions: [0, 1, 2].map((i) => ({ id: 't' + i, start: T0 + i * 3600000, end: T0 + i * 3600000 + 600000, sets: [{ ex: 'far', n: 5 }] })) };
    p = E.planner.session({ learner: lr, log: today, now: T0 + 4 * 3600000 });
    assert.ok(p.notes.some((n) => n.kind === 'sleep'));
  } },
  { name: 'planner (M4, C04, C19, L9): overnight only in a day\'s first session; never re-checking a check; truthful texts; focusEx flag', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => T0), L = log('crowd', 1, 0, T0 - DAY);
    let p = E.planner.session({ learner: lr, log: L, now: T0 + 3600000 });
    assert.equal(p.sets[0].kind, 'overnight');
    // 1.3 (E.mix.NOUN): the exercise's own word for its items, never "trials"
    // fix-2 task 5: words true whatever the check's other dials turn out to be, and voices left out where the exercise
    // pools them (Crowd: one other voice or several, so the level difference is "apart", not "louder")
    assert.ok(/^Yesterday's hardest: .+\. The first three calls check it again after a night's sleep, with voices that were not in that set\.$/.test(p.sets[0].text), p.sets[0].text);
    if (p.sets[0].exId === 'crowd' && p.sets[0].hint.focus === 'tmr') assert.ok(/apart|about level/.test(p.sets[0].text) && !/louder/.test(p.sets[0].text), p.sets[0].text);
    assert.equal(E.dialPhraseAny('crowd', 'tmr', 6), 'the voice you follow and the others about 6 dB apart');
    assert.equal(E.dialPhraseAny('crowd', 'tmr', 0), 'the voices about level');
    assert.equal(E.dialPhraseAny('far', 'dist', 4), E.dialPhrase('far', 'dist', 4));
    const L2 = { sessions: L.sessions.concat([{ id: 'today', start: T0, end: T0 + 900000, sets: [{ ex: 'far', n: 4 }] }]) };
    const L2e = { sessions: L.sessions.concat([{ id: 'opened', start: T0, end: T0 + 60000, sets: [] }]) };
    assert.ok(E.planner.overnight({ learner: lr, log: L2e, now: T0 + 3600000 }), 'an empty session does not count as the day\'s first');
    assert.equal(E.planner.overnight({ learner: lr, log: L2, now: T0 + 3600000 }), null);
    const L3 = log('crowd', 1, 0, T0 - DAY); L3.sessions[0].sets[0].partial = true;
    assert.equal(E.planner.overnight({ learner: lr, log: L3, now: T0 + 3600000 }), null, 'a partial set is never the hardest');
    const L4 = log('crowd', 1, 0, T0 - DAY); L4.sessions[0].sets[0].kind = 'overnight';
    assert.equal(E.planner.overnight({ learner: lr, log: L4, now: T0 + 3600000 }), null, 'yesterday\'s check is not today\'s');
    const pf = E.planner.session({ learner: lr, log: { sessions: [] }, mode: 'focus', lab: { weakest: 'rooms' }, rng: ES.core.rng('fx') });
    assert.ok(pf.sets.some((x) => x.focusEx === true) && pf.sets.every((x) => x.focus === undefined));
  } },
  { name: 'planner (FRESH-B C1): a new player meets every exercise within three sessions, at most three new a session', fn(ES, assert) {
    const E = ES.engine;
    for (const mode of ['edge', 'path', 'variety']) for (const amount of [40, 80]) {
      const lr = E.learner.create(null, () => T0), L = { sessions: [] }, met = new Set();
      lr.state.assign = { schedule: 'blocked-first', amount, at: 0 };
      for (let k = 0; k < 3; k++) {
        const p = E.planner.session({ learner: lr, log: L, mode, now: T0 + k * DAY, rng: ES.core.rng(mode + k) });
        const fresh = [...new Set(p.sets.map((x) => x.exId))].filter((ex) => !met.has(ex));
        assert.ok(fresh.length <= 3, mode + ' session ' + (k + 1) + ': ' + fresh.length + ' new');
        fresh.forEach((ex) => met.add(ex));
        L.sessions.push({ id: 's' + k, start: T0 + k * DAY, end: T0 + k * DAY + 900000, sets: p.sets.map((x) => ({ ex: x.exId, n: 10 })) });
      }
      // every exercise with material in this world (the fixture has no Conversation exchanges, so it is never planned)
      assert.deepEqual([...met].sort(), E.exercises.filter((ex) => !E.items[ex].ready || E.items[ex].ready()).sort(), mode + ' ' + amount);
    }
  } },
  { name: 'Focus without a Lab target plans and chooses exactly like Edge; with a target it is unchanged (FC-02)', fn(ES, assert) {
    const E = ES.engine;
    const L = { sessions: [{ id: 'y', start: T0 - DAY, end: T0 - DAY + 900000, sets: E.exercises.map((ex) => ({ ex, n: 10, focus: E.dials[ex][0].id, end: { [E.dials[ex][0].id]: E.dials[ex][0].kind === 'ord' ? 2 : 0 }, voices: [] })) }] };
    for (const lab of [null, {}, { weakest: null }]) for (const lg of [{ sessions: [] }, L]) {
      const a = E.planner.session({ learner: E.learner.create(null, () => T0), log: lg, mode: 'edge', lab, now: T0 + 3600000, rng: ES.core.rng('same') });
      const b = E.planner.session({ learner: E.learner.create(null, () => T0), log: lg, mode: 'focus', lab, now: T0 + 3600000, rng: ES.core.rng('same') });
      assert.deepEqual(b.sets, a.sets); assert.deepEqual(b.notes, a.notes); assert.equal(b.mode, 'focus'); assert.equal(b.effective, 'edge');
    }
    const run = (ex, mode, lab) => { const lr = E.learner.create(null, () => T0), sc = E.flow.start(ex, { learner: lr, mode, lab, seed: 'fc02', trials: 40 }), out = []; let t;
      while ((t = E.flow.next(sc))) { out.push([t.setting.focus, JSON.stringify(t.setting.dials), t.setting.anchor, t.setting.warmup, t.meta.decision.p, JSON.stringify(t.question.slots.map((x) => x.answer))]); E.flow.answer(sc, t, { picks: t.question.slots.map((x, i) => (out.length % 3 ? x.answer : x.options.find((o) => o !== x.answer))) }); }
      return { out, state: JSON.stringify(lr.state) }; };
    for (const ex of ['crowd', 'strange']) for (const lab of [null, { weakest: 'nope' }]) {
      const e = run(ex, 'edge', null), f = run(ex, 'focus', lab);
      assert.deepEqual(f.out, e.out, ex); assert.equal(f.state, e.state, ex);
    }
    const share = (mode) => { const lr = E.learner.create(null, () => T0), sc = E.flow.start('far', { learner: lr, mode, lab: { weakest: 'rooms' }, seed: 'fc02t', trials: 60 }); let t, n = 0, d = 0;
      while ((t = E.flow.next(sc))) { if (!t.setting.anchor && !t.setting.warmup) { n++; if (t.setting.focus === 'dist') d++; } E.flow.answer(sc, t, { picks: t.question.slots.map((x) => ((n * 0.618) % 1 < 0.72 ? x.answer : x.options.find((o) => o !== x.answer))) }); } return d / n; };   // (1.3 P3: with every answer right the target's dial reaches its end within the set)
    // Focus puts about 60 % of edge trials on the target's dial; Edge's share there is the bandit's (about 0.4 with the
    // plan's calibration, B-07, where Far's other dials reach their delivered ends sooner)
    const fs = share('focus'), es = share('edge');
    assert.ok(fs >= 0.55 && fs > es + 0.15, 'focus ' + fs + ' edge ' + es);
  } },
  { name: 'planner: Focus mode makes the weakest probe\'s exercise the day\'s main exercise about every other day, and trains it on most others', fn(ES, assert) {
    const E = ES.engine; let days = 0, far = 0, n = 0, on = 0;
    for (let i = 0; i < 200; i++) {
      const lr = E.learner.create(null, () => T0 + i * DAY); lr.state.assign = { schedule: 'blocked-first', amount: i % 2 ? 40 : 80, at: 0 }; lr.state.seed = 'f';
      const yday = { sessions: [{ id: 'y', start: T0 + (i - 1) * DAY, end: T0 + (i - 1) * DAY + 600000, answered: 70, sets: E.exercises.map((ex) => ({ ex, n: 10 })) }] };
      const p = E.planner.session({ learner: lr, log: yday, mode: 'focus', lab: { weakest: 'rooms' }, rng: ES.core.rng('f' + i), now: T0 + i * DAY });
      const main = p.sets.some((s) => s.exId === 'far' && s.focusEx);
      if (main) { days++; assert.ok(p.sets.filter((s) => s.exId === 'far').every((s) => s.role === 'edge' && s.focusEx)); }
      n += p.sets.length; far += p.sets.filter((s) => s.exId === 'far').length; if (trainEx(p).includes('far')) on++;
    }
    assert.ok(days / 200 > 0.4 && days / 200 < 0.6, 'focus days ' + days / 200);
    // 1.3 (P5b): its day is 40 like every other's, so of three exercises it gets a third of the sets (until 1.2: about 60 %)
    assert.ok(on / 200 >= 0.85, 'trained on ' + on + ' of 200 days');
    assert.ok(far / n >= 0.28 && far / n <= 0.5, 'share of sets ' + far / n);
  } },
  { name: 'plateau: the current Focus target is never rested (FC-01)', fn(ES, assert) {
    const E = ES.engine, C = E.plateau.config(), need = C.window + C.persist - 1;
    const kinds = (ex, opts) => { const lr = E.learner.create(null, () => T0), out = [];
      for (let k = need; k < need + 60; k++) { const L = log(ex, k, 0);
        const r = E.plateau.check(ex, Object.assign({ learner: lr, log: L, now: T0 + k * DAY }, opts)); if (r) { out.push(r.breaker.kind); E.plateau.apply(ex, r, { learner: lr, log: L }); } }
      return out; };
    assert.ok(kinds('crowd', { mode: 'edge', lab: null }).includes('rest'));
    const target = kinds('crowd', { mode: 'focus', lab: { weakest: 'digits' } });   // digits → crowd.tmr
    assert.ok(target.length >= 6 && !target.includes('rest'), target.join(','));
    assert.ok(kinds('crowd', { mode: 'focus', lab: { weakest: 'rooms' } }).includes('rest'), 'another exercise is the target');
  } },
  { name: 'plateau (B4): silent without enough sessions; diagnoses a flat log in order; quiet on a climbing one; one card a session', fn(ES, assert) {
    const E = ES.engine, P = E.plateau, D = P.config(), need = D.window + D.persist - 1;
    const lr = E.learner.create(null, () => T0);
    assert.equal(P.check('crowd', { learner: lr, log: log('crowd', 4, 0) }), null);
    assert.equal(P.check('crowd', { learner: lr, log: log('crowd', need - 1, 0) }), null);
    // no dose history, a new schedule record, live kinds not yet met: new material comes first
    const flat = P.check('crowd', { learner: lr, log: log('crowd', need, 0) });
    assert.ok(flat && flat.breaker.kind === 'material' && /voices that change while they talk/.test(flat.breaker.text), flat && flat.breaker.text);
    assert.equal(flat.reason, 'Crowd has set no new best in 3 sessions, and its level moved less than 0.15 dB a session over the last 6.');
    assert.equal(P.check('crowd', { learner: lr, log: log('crowd', need + 4, 0.6) }), null);
    // under-dosed days come first
    const ld = E.learner.create(null, () => T0); ld.state.assign = { schedule: 'blocked-first', amount: 40, at: 0 };
    for (let d = 0; d < 4; d++) ES.engine.dose.note(ld, 'crowd', 's', 20, T0 - (6 - d) * DAY);
    const dz = P.check('crowd', { learner: ld, log: log('crowd', need, 0) });
    assert.ok(dz && dz.breaker.kind === 'dose' && /less than its daily amount on 4 of its last 4 training days/.test(dz.breaker.text), dz && dz.breaker.text);
    P.apply('crowd', dz, { learner: ld, log: log('crowd', need, 0) });
    assert.equal(ld.state.plat.crowd.doseN, 5);
    // one card a session: a second exercise's flat log in the same session gets none
    const L = log('crowd', need + 3, 0); L.sessions.forEach((s) => s.sets.push({ ex: 'far', n: 40, warmups: 2, idx: 0, end: { noise: 6 }, foci: { noise: 36 }, pb: false, focus: 'noise' }));
    const l1 = E.learner.create(null, () => T0), r1 = P.check('crowd', { learner: l1, log: L });
    assert.ok(r1); P.apply('crowd', r1, { learner: l1, log: L });
    assert.equal(P.check('far', { learner: l1, log: L }), null, 'a second card in the same session');
  } },
  { name: 'plateau (B4) texts; no lever twice in a row; partial and learn:false sets stay out of the windows', fn(ES, assert) {
    const E = ES.engine, P = E.plateau, need = P.config().window + P.config().persist - 1, mk = () => E.learner.create(null, () => T0);
    const fall = P.check('crowd', { learner: mk(), log: log('crowd', need, -0.4) });
    assert.ok(fall && /has slipped a little over the last \d+ sessions\.$/.test(fall.reason), fall && fall.reason);
    assert.ok(/about 30° to one side/.test(P.STRATEGY.seek) && /listen for the sounds this voice changes/.test(P.STRATEGY.strange));
    const L = mk(), seen = [];
    for (let k = need; k < need + 60; k++) {
      const g = log('crowd', k, 0); g.sessions.push({ id: 'x' + k, start: T0 + (k - 1) * DAY + 3600000, end: T0 + (k - 1) * DAY + 4000000, sets: [{ ex: 'far', n: 6 }] });
      const r = P.check('crowd', { learner: L, log: g, now: T0 + (k - 1) * DAY + 4000000 });
      if (r) { seen.push(r.breaker); P.apply('crowd', r, { learner: L, log: g }); }
    }
    const kinds = seen.map((b) => b.kind);
    for (let i = 1; i < kinds.length; i++) assert.notEqual(kinds[i], kinds[i - 1], kinds.join(','));
    const text = (k) => (seen.find((b) => b.kind === k) || {}).text;
    assert.ok(/^More easy trials go in between the hard ones for the next 40 trials of Crowd, and its next 3 sets add listen-only blocks/.test(text('anchors')), text('anchors'));
    assert.ok(/^This is your second session today\./.test(text('sleep')), text('sleep'));
    assert.equal(text('rest'), 'Crowd comes up much less often in your next three sessions, so the plan trains other situations; you can still pick it from Exercises.');
    assert.equal(L.state.plat.crowd.listenN !== undefined || L.state.plat.crowd.anchorBoost !== undefined, true);
    const pl = log('crowd', need, 0); pl.sessions.forEach((s) => { s.sets[0].partial = true; });
    assert.equal(P.check('crowd', { learner: mk(), log: pl }), null, 'partial sets are not plateau evidence');
    const nl = log('crowd', need, 0); nl.sessions.forEach((s) => { s.sets[0].learn = false; });
    assert.equal(P.check('crowd', { learner: mk(), log: nl }), null, 'learn:false sets are not plateau evidence');
  } },
  { name: 'path: five in a row advances inside a stage; leaving a stage needs two days (B3); fifteen under 50 % steps back', fn(ES, assert) {
    const E = ES.engine; let now = T0;
    const lr = E.learner.create(null, () => now), t = { setting: { warmup: false } };
    for (let i = 0; i < 5; i++) E.path.record('crowd', t, { prop: 1 }, lr);
    assert.equal(lr.state.path.crowd.i, 1);
    for (let i = 0; i < 15; i++) E.path.record('crowd', t, { prop: 0 }, lr);
    assert.equal(lr.state.path.crowd.i, 0);
    const steps = E.path.steps('crowd'), last = steps.findIndex((s, j) => steps[j + 1] && steps[j + 1].stage !== s.stage);
    lr.state.path.crowd.i = last;
    for (let i = 0; i < 5; i++) E.path.record('crowd', t, { prop: 1 }, lr);
    assert.equal(lr.state.path.crowd.i, last, 'passed today: it holds');
    now += DAY;
    for (let i = 0; i < 5; i++) E.path.record('crowd', t, { prop: 1 }, lr);
    assert.equal(lr.state.path.crowd.i, last + 1, 'passed on a second day: the next stage');
    assert.ok(lr.state.path.crowd.rv && lr.state.path.crowd.rv.left === 4, 'the stage left behind is reviewed');
    const st = E.path.steps('strange');
    assert.ok(st.every((s) => !s.mix || s.mix.every((j) => st[j] && !st[j].mix)));
  } }
];
