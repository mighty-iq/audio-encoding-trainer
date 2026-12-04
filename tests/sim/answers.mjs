// M4 sims (CONTRACTS-v1.1 §8 checks): (A) a guessing responder gains nothing from typed rounds — responders that hear
// nothing, on the data as built: tapping a random option (the closed-set chance) against typing the most frequent
// past answer of the slot, a random past answer, or a list of the six most frequent in one line; (B) "not there"
// trials stay ≤ 5 % of scored trials for daily players past their first week, through the planner and flow; (C) R15:
// typing two or three candidates, every option, or every word heard never beats committing to one of two.
// Usage: node tests/sim/answers.mjs [--trials 3000] [--hedge-trials 1500] [--players 3] [--days 21] [--json out.json]
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { randomSetting } from './solver.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);

export function guessing({ trials = 3000 } = {}) {
  const ES = loadEngine({ realData: true }), E = ES.engine, out = {};
  if (ES.data.__fixture) return { skipped: 'no data as built' };
  const rr = ES.core.rng('guess');
  for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices']) {
    if (!E.items[ex].ready()) continue;
    const past = {}, r = { slots: 0, tap: 0, typeFrequent: 0, typeRandom: 0, typeList: 0, tapChance: 0 };
    for (let s = 0; s < trials; s++) {
      const rng = ES.core.rng('g:' + ex + ':' + s), st = randomSetting(ES, ex, rng.fork('set'));
      const sp = E.items[ex].make(rng.fork('m'), { dials: st.dials, focus: Object.keys(st.dials)[0], answer: { mode: 'type' } },
        { breadth: st.breadth, playerSeed: 'g', task: ex === 'voices' ? 'find' : undefined, met: ex === 'voices' ? E.items.voices.cast().slice(0, 8) : undefined, packs: 'all' });
      const slots = sp.question.slots.filter((sl) => sl.kind !== 'locate' && sl.options && sl.options.length > 1);
      if (!slots.length) continue;
      sp.question.slots = slots;
      sp.question.mode = 'type'; if (ex === 'echo') sp.question.typeLayout = 'each';
      const freq = (lbl) => { const m = past[lbl] || {}; return Object.keys(m).sort((a, b) => m[b] - m[a]); };
      const pick = (a) => a[Math.floor(rr.next() * a.length)];
      const tap = E.score(sp, { picks: slots.map((sl) => pick(sl.options)) });
      const lbl = (sl) => sl.label.replace(/What did .* say\?/, 'say');
      const one = (f) => (ex === 'echo' ? { typed: slots.map((sl) => f(sl)), mode: 'type' } : { typed: slots.map((sl) => f(sl)).join(' '), mode: 'type' });
      const tf = E.score(sp, one((sl) => freq(lbl(sl))[0] || ''));
      const tr = E.score(sp, one((sl) => { const k = Object.keys(past[lbl(sl)] || {}); return k.length ? pick(k) : ''; }));
      const tl = E.score(sp, one((sl) => freq(lbl(sl)).slice(0, 6).join(' ')));
      slots.forEach((sl, i) => {
        r.slots++; r.tap += tap.slots[i].correct ? 1 : 0; r.typeFrequent += tf.slots[i].correct ? 1 : 0; r.typeRandom += tr.slots[i].correct ? 1 : 0; r.typeList += tl.slots[i].correct ? 1 : 0;
        r.tapChance += 1 / sl.options.length;
        const m = (past[lbl(sl)] = past[lbl(sl)] || {}); m[sl.answer] = (m[sl.answer] || 0) + 1;
      });
    }
    const f = (x) => +(x / r.slots).toFixed(3);
    out[ex] = { slots: r.slots, tapGuess: f(r.tap), tapChance: f(r.tapChance), typeFrequent: f(r.typeFrequent), typeRandom: f(r.typeRandom), typeList: f(r.typeList) };
    out[ex].gain = +(Math.max(out[ex].typeFrequent, out[ex].typeRandom, out[ex].typeList) - out[ex].tapGuess).toFixed(3);
    out[ex].pass = out[ex].gain <= 0;
  }
  return out;
}

// (C) R15 (RV11-science H1): a listener who narrowed a slot to two or three candidates and types them all, or types
// every option, or (Crowd) every word heard, scores no more than one who commits to one of the two. Real generated
// trials of every exercise with a typed step; the second candidates are the closest options (another voice's word or a
// sound-alike first), the way a listener's doubt would run.
const TYPED_EX = ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'conversation'];
export function hedging({ trials = 1500 } = {}) {
  const ES = loadEngine({ realData: true }), E = ES.engine, out = {};
  if (ES.data.__fixture) return { skipped: 'no data as built' };
  const rr = ES.core.rng('hedge'), RANK = { masker: 0, neighbour: 1, error: 1, phoneme: 1, context: 2, number: 2 };
  for (const ex of TYPED_EX) {
    if (!E.items[ex] || (E.items[ex].ready && !E.items[ex].ready())) continue;
    const r = { slots: 0, commit: 0, two: 0, three: 0, options: 0, heard: 0, heardN: 0 }, each = ex === 'echo' || ex === 'conversation';
    for (let s = 0; s < trials; s++) {
      const rng = ES.core.rng('h:' + ex + ':' + s), st = randomSetting(ES, ex, rng.fork('set'));
      let sp;
      try {
        sp = E.items[ex].make(rng.fork('m'), { dials: st.dials, focus: Object.keys(st.dials)[0], answer: { mode: 'type' } },
          { breadth: st.breadth, headphones: st.hp, playerSeed: 'h', task: ex === 'voices' ? (s % 2 ? 'find' : 'who') : undefined, met: ex === 'voices' ? E.items.voices.cast().slice(0, 8) : undefined, packs: 'all' });
      } catch (e) { continue; }
      const slots = sp.question.slots.filter((sl) => sl.kind !== 'locate' && sl.options && sl.options.length > 2);
      if (!slots.length || slots.length !== sp.question.slots.length) continue;
      sp.question.mode = 'type'; if (each) sp.question.typeLayout = 'each';
      const near = (sl) => sl.options.filter((o) => o !== sl.answer).map((o) => ({ o, k: RANK[(sl.foils || {})[o]] ?? 3, x: rr.next() })).sort((a, b) => a.k - b.k || a.x - b.x).map((z) => z.o);
      const shuffle = (a) => a.map((x) => [rr.next(), x]).sort((p, q) => p[0] - q[0]).map((z) => z[1]);
      const resp = (f) => (each ? { typed: slots.map(f), mode: 'type' } : { typed: slots.map(f).join(' '), mode: 'type' });
      const cand = slots.map((sl) => near(sl));
      const rc = E.score(sp, resp((sl, i) => (rr.next() < 0.5 ? sl.answer : cand[i][0])));
      const r2 = E.score(sp, resp((sl, i) => shuffle([sl.answer, cand[i][0]]).join(' ')));
      const r3 = E.score(sp, resp((sl, i) => shuffle([sl.answer, cand[i][0], cand[i][1]]).join(' ')));
      const ro = E.score(sp, resp((sl) => shuffle(sl.options.slice()).join(' ')));
      // Crowd: every word every voice said, the call sign first (the review's "every word heard")
      const rh = ex === 'crowd' ? E.score(sp, resp((sl) => shuffle([sl.answer].concat(sl.options.filter((o) => (sl.foils || {})[o] === 'masker'))).join(' '))) : null;
      slots.forEach((sl, i) => {
        r.slots++; r.commit += rc.slots[i].correct ? 1 : 0; r.two += r2.slots[i].correct ? 1 : 0; r.three += r3.slots[i].correct ? 1 : 0; r.options += ro.slots[i].correct ? 1 : 0;
        if (rh && Object.values(sl.foils || {}).includes('masker')) { r.heardN++; r.heard += rh.slots[i].correct ? 1 : 0; }
      });
    }
    const f = (x, n) => +(x / Math.max(1, n)).toFixed(3);
    out[ex] = { slots: r.slots, commitOfTwo: f(r.commit, r.slots), typedTwo: f(r.two, r.slots), typedThree: f(r.three, r.slots), typedOptions: f(r.options, r.slots) };
    if (ex === 'crowd') out[ex].everyWordHeard = f(r.heard, r.heardN);
    out[ex].pass = ['typedTwo', 'typedThree', 'typedOptions', 'everyWordHeard'].every((k) => out[ex][k] === undefined || out[ex][k] <= out[ex].commitOfTwo);
  }
  return out;
}

export function catchShare({ players = 3, days = 21 } = {}) {
  const ES = loadEngine({ realData: true }), E = ES.engine;
  if (ES.data.__fixture) return { skipped: 'no data as built' };
  const res = { scored: 0, catches: 0, byEx: {}, firstWeekCatches: 0 };
  for (let pi = 0; pi < players; pi++) {
    let now = DAY0;
    const lr = E.learner.create(null, () => now), r = ES.core.rng('catch:' + pi), log = { sessions: [] };
    lr.state.seed = 'c' + pi;
    for (let day = 0; day < days; day++) {
      now = DAY0 + day * DAY;
      const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', minutes: 15, rng: r.fork('p' + day) });
      const sess = { id: 'c' + pi + ':' + day, start: now, end: now, mode: 'edge', sets: [] };
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'cs:' + pi + ':' + day + ':' + sess.sets.length, kind: st.kind, hint: st.hint, trials: st.trials, role: st.role, check: st.check });
        let spec;
        while ((spec = E.flow.next(sc))) {
          const p = spec.meta.decision.p, isC = !!spec.meta.catch;
          const resp = isC ? (r.next() < 0.8 ? { notThere: true } : { picks: spec.question.slots.map((sl) => sl.options[0]) })
            : { picks: spec.question.slots.map((sl) => (sl.kind === 'locate' ? { x: sl.answer.x, y: sl.answer.y } : r.next() < p ? sl.answer : sl.options.find((o) => o !== sl.answer))) };
          E.flow.answer(sc, spec, resp);
          const b = (res.byEx[st.exId] = res.byEx[st.exId] || { scored: 0, catches: 0 });
          b.scored++; res.scored++;
          if (isC) { b.catches++; res.catches++; if (day < 7) res.firstWeekCatches++; }
          now += 8000;
        }
        sess.sets.push(E.flow.end(sc));
      }
      sess.end = now; sess.answered = sess.sets.reduce((a, x) => a + (x.n || 0), 0); log.sessions.push(sess);
    }
  }
  res.share = +(res.catches / Math.max(1, res.scored)).toFixed(4);
  Object.values(res.byEx).forEach((b) => { b.share = +(b.catches / Math.max(1, b.scored)).toFixed(4); });
  res.pass = res.share <= 0.05 && res.firstWeekCatches === 0 && Object.values(res.byEx).every((b) => b.share <= 0.05);
  return res;
}

if (process.argv[1] && process.argv[1].endsWith('answers.mjs')) {
  const t0 = Date.now(), out = { guessing: guessing({ trials: +opt('trials', 3000) }), hedging: hedging({ trials: +opt('hedge-trials', 1500) }), catch: catchShare({ players: +opt('players', 3), days: +opt('days', 21) }) };
  out.secs = (Date.now() - t0) / 1000;
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  const bad = Object.values(out.guessing).some((g) => g && g.pass === false) || Object.values(out.hedging).some((g) => g && g.pass === false) || out.catch.pass === false;
  if (bad) process.exitCode = 1;
}
