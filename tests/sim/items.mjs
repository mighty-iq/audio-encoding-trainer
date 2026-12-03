// A3 fresh items (PLAN-v1.1 A3; fix-2, the lead's list (A)): how often a typical simulated player meets an item again
// by week 4. Simulated players (tests/sim/learners.mjs: the usual mix of improvers, early, stalled and weak learners,
// with their adherence) train in Edge through the real planner, flow, controller and generators on the data as built
// (no synthetic trials). Per exercise: the share of week-4 trials (days 22–28) whose item — its text: a sentence, a
// message, a call-sign phrase, an exchange, a Seek word — the player had heard before (in a trial or a listen-only
// block), and a memory responder's accuracy on those trials (it answers each slot with the answer shown last time for
// that item, else guesses) against the slots' chance. Target ≤ 25 % of week-4 trials (PLAN A3); every exercise is
// reported, also where it misses. --no-fresh switches the A3 preference off (the 1.0/1.1-before behaviour).
// Usage: node tests/sim/items.mjs [--learners 12] [--days 28] [--no-fresh] [--all-voices] [--json out.json]
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { makeLearner, respond, newDay, hear } from './learners.mjs';
import { norm } from './solver.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +opt('learners', 12), DAYS = +opt('days', 28), DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const ES = loadEngine({ realData: true }), E = ES.engine, C = E.items.common, CL = ES.data.manifest.clips;
if (args.includes('--no-fresh')) C.FRESH.ex = {};
// what-if: every voice allowed from the start (variety no longer limits which sentences are reachable: each sentence
// is recorded by one voice), to separate the pools' size from the variety limit (B2)
if (args.includes('--all-voices')) { const vp = E.items.data.voicePool; E.items.data.voicePool = (o) => vp(Object.assign({}, o, { breadth: undefined })); }
// the item a trial plays (what a memory responder keys on): its text, else the target clip's text
function itemOf(spec) {
  const m = spec.meta || {}, t = (spec.audio.parts || []).find((p) => p.role === 'target');
  if (m.text) return norm(m.text);
  if (t && CL[t.clip]) return norm(CL[t.clip].text);
  if (spec.audio.live && spec.audio.live.target && CL[spec.audio.live.target.clip]) return norm(CL[spec.audio.live.target.clip].text);
  return null;
}
const per = {};      // ex → {n4, rep4, memHits, memChance, memN, all, repAll, trials (by the end of week 4), distinct}
const rows = [];
for (let li = 0; li < N; li++) {
  const r = ES.core.rng('items:' + li), S = makeLearner(ES, li, r.fork('who'));
  let now = DAY0;
  const lr = E.learner.create(null, () => now); lr.state.seed = 'items' + li;
  const log = { sessions: [] }, heardBy = {}, mem = {}, mine = {};
  const noteHeard = (ex, key, answers) => { if (!key) return; (heardBy[ex] = heardBy[ex] || new Set()).add(key); if (answers) mem[ex + '|' + key] = answers; };
  let sid = 0;
  for (let day = 0; day < DAYS; day++) {
    newDay(S, 'd' + day, DAY0 + day * DAY);
    if (r.next() > S.adherence) continue;
    const nSess = r.next() < 0.1 ? 2 : 1;
    for (let k = 0; k < nSess; k++) {
      now = DAY0 + day * DAY + k * 3 * 3600000;
      const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day + ':' + k) });
      const sess = { id: 's' + sid++, start: now, end: now, answered: 0, sets: [] };
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'items:' + li + ':' + sid + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
          avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, packs: plan.phase });
        let spec, n = 0;
        while ((spec = E.flow.next(sc))) {
          const ex = spec.ex, key = itemOf(spec), slots = spec.question.slots.filter((s) => s.kind !== 'locate' && Array.isArray(s.options) && s.options.length > 1);
          const seen = !!(key && heardBy[ex] && heardBy[ex].has(key)), P = (per[ex] = per[ex] || { n4: 0, rep4: 0, memHits: 0, memChance: 0, memN: 0, all: 0, repAll: 0 });
          P.all++; P.trials = (P.trials || 0) + 1; if (seen) P.repAll++;
          if (day >= 21) {
            P.n4++; if (seen) P.rep4++;
            const was = seen ? mem[ex + '|' + key] : null;
            slots.forEach((sl, i) => { P.memN++; P.memChance += 1 / sl.options.length; P.memHits += was && was[i] !== undefined ? (norm(was[i]) === norm(sl.answer) ? 1 : 0) : 1 / sl.options.length; });
          }
          const { picks } = respond(S, spec, 0);
          now += 7000;
          const ans = E.flow.answer(sc, spec, { picks });
          if (!(spec.meta && spec.meta.catch)) noteHeard(ex, key, spec.question.slots.map((s) => s.answer));
          if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); blk.items.forEach((it) => noteHeard(st.exId, it.text ? norm(it.text) : null, null)); now += blk.n * 4500; } }
          n++;
        }
        const rec = E.flow.end(sc); sess.sets.push(Object.assign({ ex: st.exId, n }, rec)); sess.answered += n;
      }
      log.sessions.push(sess);
    }
  }
  Object.entries(heardBy).forEach(([ex, set]) => { if (per[ex]) per[ex].distinct = (per[ex].distinct || 0) + set.size; });
  rows.push(Object.fromEntries(Object.entries(per).map(([ex, P]) => [ex, { n4: P.n4 }])));
}
const out = {};
console.log('A3: replays of a known item in week 4 (days 22–28), ' + N + ' simulated players, Edge, data as built' + (C.FRESH.ex && Object.keys(C.FRESH.ex).length ? '' : ' (fresh items OFF)') + (args.includes('--all-voices') ? ' (what-if: every voice allowed)' : ''));
console.log('exercise      week-4 trials  replays  memory responder vs chance   all 4 weeks: replays · trials/player · distinct items/player');
for (const [ex, P] of Object.entries(per).sort()) {
  out[ex] = { week4Trials: P.n4, replays4: P.n4 ? +(P.rep4 / P.n4).toFixed(3) : null, memory: P.memN ? +(P.memHits / P.memN).toFixed(3) : null, chance: P.memN ? +(P.memChance / P.memN).toFixed(3) : null,
    replaysAll: P.all ? +(P.repAll / P.all).toFixed(3) : null, trialsPerPlayer: +((P.trials || 0) / N).toFixed(1), distinctPerPlayer: +((P.distinct || 0) / N).toFixed(1), target: 0.25 };
  const o = out[ex];
  console.log(ex.padEnd(13) + String(P.n4).padStart(14) + (o.replays4 === null ? '      —' : ((o.replays4 * 100).toFixed(1) + ' %').padStart(9)) + (o.replays4 !== null && o.replays4 > 0.25 ? ' *' : '  ') +
    (o.memory === null ? '' : ('   ' + o.memory + ' vs ' + o.chance).padEnd(30)) + '   ' + (o.replaysAll === null ? '' : (o.replaysAll * 100).toFixed(1) + ' %') + ' · ' + o.trialsPerPlayer + ' · ' + o.distinctPerPlayer);
}
console.log('* above the 25 % target');
const jf = opt('json', null); if (jf) fs.writeFileSync(jf, JSON.stringify({ learners: N, days: DAYS, fresh: !!Object.keys(C.FRESH.ex).length, out }, null, 1));
