// B-07 (M7 fix round; RV12-science M7) and RV12-science M4: Edge's planned against observed accuracy on the stimuli as
// built, with 1.2's scene changes playing and, with --surprises, sudden events. Simulated mixed learners
// (tests/sim/learners.mjs: improvers, early learners, stalled, weak) train in Edge from their first day through the real
// planner, flow, controller, generators, scene.js and events.js; changes enter by readiness as for any player, and with
// surprises on (Full, both venue families open from day 0) the ladder starts at rung 1. The simulated listener pays for
// what covers a word (the engine is told nothing of these numbers; tests/sim/surprise.mjs --paired uses the same):
// −0.8 logit on a scored word during an event, −0.4 in the 2 s after it, −0.5 on a word just after a change.
// Reported per exercise, on trials after the first week that are not anchors, warm-ups, overnight re-tests, "not there"
// trials or set-aside answers: every such trial (as tests/sim/run.mjs --calib-detail counts them) and the trials planned
// at the edge target (held steps, other run trials, unscheduled edge trials; B-07's target: observed within ±0.02 of
// the target per exercise), each split into trials with an event, with a change and plain ones. With --wild, every
// player then plays that week's Wild Night (with surprises when on): the night's planned accuracy (costs left out) by
// trial kind against its 0.8, event trials planned with their cost, observed with the listener's costs, dials untouched.
// Usage: node tests/sim/calib.mjs [--learners 24] [--days 35] [--seed calib] [--surprises off|full] [--wild]
//        [--no-cal] [--cal ex=z,…] [--json out.json] [--check]   (--check: exit 1 when an exercise's edge-planned
//        observed accuracy is more than 0.02 from the target, with at least 300 such trials)
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { makeLearner, respond, newDay, hear } from './learners.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes('--' + k);
const N = +opt('learners', 24), DAYS = +opt('days', 35), SEED = opt('seed', 'calib'), SUR_MODE = opt('surprises', 'off');
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const ES = loadEngine({ realData: true }), E = ES.engine;
if (flag('no-cal')) E.model.calib = false;
(opt('cal', '') || '').split(',').filter(Boolean).forEach((kv) => { const [ex, z] = kv.split('='); E.model.cal = Object.assign({}, E.model.cal, { [ex]: +z }); });
const SURPRISE = SUR_MODE === 'off' ? { mode: 'off' } : { mode: SUR_MODE === 'soft' ? 'soft' : 'full', kinds: {}, myCall: 'juniper', unlocked: { crowd: 'Mon Jan 05 2026', far: 'Mon Jan 05 2026' }, stops: [] };
const r3 = (x) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 1000) / 1000);
function isoWeek(ms) {          // the ISO week key the game uses (core util weekKey), e.g. 2026-W07
  const d = new Date(ms), t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), wd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - wd);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)), w = Math.ceil(((t - y0) / 86400000 + 1) / 7);
  return t.getUTCFullYear() + '-W' + String(w).padStart(2, '0');
}
function gauss(r) { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); }

// the listener's own cost of a sound or a change on the words it covers (per slot, logits)
function listenerOff(spec) {
  const m = spec.meta, evT = !!(spec.audio && spec.audio.events), chK = !!(spec.audio && spec.audio.changes);
  if (m.catch || (!evT && !chK)) return null;
  if (evT && !m.tags) E.events.tag(spec, null);
  if (chK && m.near === undefined) E.scene.near(spec, null);
  return spec.question.slots.map((sl, si) => (m.tags && m.tags[si] === 'during' ? -0.8 : m.tags && m.tags[si] === 'after' ? -0.4 : 0) + (m.near && m.near[si] ? -0.5 : 0));
}
function catOf(spec) {
  const d = spec.meta.decision, s = spec.setting;
  return s.review ? 'review' : d.capped ? 'capped' : d.saturated ? 'saturated' : d.floor ? 'floor' : d.run && d.primary ? 'held' : d.run ? 'run' : 'plain';
}
const EDGE = { held: 1, run: 1, plain: 1 };
const add = (o, k, p, y) => { const c = (o[k] = o[k] || { n: 0, p: 0, o: 0 }); c.n++; c.p += p; c.o += y; };

function run() {
  const all = {}, edge = {}, kinds = {}, cats = {}, wild = { trials: 0, byKind: {}, evWithCost: 0, ev: 0, moved: 0, nights: 0 };
  for (let li = 0; li < N; li++) {
    const r = ES.core.rng(SEED + ':' + li), S = makeLearner(ES, li, r.fork('who'));
    let now = DAY0;
    const lr = E.learner.create(null, () => now); lr.state.seed = SEED + li;
    const log = { sessions: [] };
    let sid = 0;
    for (let day = 0; day < DAYS; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (r.next() > S.adherence) continue;
      const nSess = r.next() < 0.1 ? 2 : 1;
      for (let k = 0; k < nSess; k++) {
        now = DAY0 + day * DAY + k * 3 * 3600000;
        const dayOff = 0.12 * gauss(r), plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day + ':' + k) });
        const sess = { id: 's' + sid++, start: now, end: now, mode: 'edge', answered: 0, sets: [] };
        for (const st of plan.sets) {
          const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: SEED + ':' + li + ':' + sid + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
            avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, check: st.check, packs: plan.phase, surprise: SURPRISE });
          let spec, n = 0;
          while ((spec = E.flow.next(sc))) {
            const m = spec.meta, s = spec.setting, off = listenerOff(spec), { response } = respond(S, spec, dayOff, off);
            now += 7000;
            const ans = E.flow.answer(sc, spec, response), res = ans.result;
            if (day >= 7 && !s.anchor && !s.warmup && !m.decision.overnight && !m.catch && !res.aside) {
              const ex = st.exId, pl = m.planned !== undefined ? m.planned : m.decision.p, cat = catOf(spec), kind = spec.audio.events ? 'event' : spec.audio.changes ? 'change' : 'plain';
              add(all, ex, pl, res.prop); add(cats, ex + '|' + cat, pl, res.prop); add(kinds, ex + '|' + kind + '|all', pl, res.prop);
              // the generator delivered another setting than planned: flow re-predicts it with the learner's (uncalibrated) model
              if (m.decision.planned !== undefined) add(cats, ex + '|delivered-other', pl, res.prop);
              if (EDGE[cat]) { add(edge, ex, pl, res.prop); add(kinds, ex + '|' + kind + '|edge', pl, res.prop); }
            }
            if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
            n++;
          }
          const rec = E.flow.end(sc); sess.sets.push(Object.assign({ ex: st.exId, n }, rec)); sess.answered += n;
        }
        log.sessions.push(sess);
      }
    }
    if (flag('wild')) nightOf(lr, S, now, wild);
  }
  return { all, edge, kinds, cats, wild };
}

// That week's Wild Night for a trained player (game/wild.js plays engine wild.plan's stops in order, learn:false)
function nightOf(lr, S, now, W) {
  const wk = isoWeek(now);
  const plan = E.wild.plan(wk, lr, { surprise: SURPRISE, headphones: S.headphones }), before = JSON.stringify(lr.state.dials);
  W.nights++;
  for (const st of plan.sets) {
    const sc = E.flow.start(st.exId, Object.assign({ learner: lr, surprise: SURPRISE, headphones: S.headphones }, st.flow));
    let spec;
    while ((spec = E.flow.next(sc))) {
      const m = spec.meta, d = m.decision, s = spec.setting, off = listenerOff(spec), { response } = respond(S, spec, 0, off);
      const res = E.flow.answer(sc, spec, response).result;
      W.trials++;
      if (m.ev) { W.ev++; if (d.ev > 0 && Math.abs((m.ev.cost || 0) - d.ev) < 1e-9) W.evWithCost++; }
      const kind = s.warmup ? 'warm-up' : s.anchor ? 'anchor' : m.ev ? 'event' : d.scn ? 'change' : 'plain';
      // (a plan at its ceiling, the easiest levels, or at a dial's delivered end cannot sit at the night's 0.8: apart)
      if (!m.catch && !res.aside) add(W.byKind, kind + (d.floor || d.saturated ? ' (at an end)' : ''), m.planned, res.prop);
    }
    E.flow.end(sc);
  }
  if (JSON.stringify(lr.state.dials) !== before) W.moved++;
}

const t0 = Date.now(), R = run(), secs = (Date.now() - t0) / 1000, T = E.model.target;
const sum = (o) => Object.fromEntries(Object.entries(o).sort().map(([k, c]) => [k, { n: c.n, planned: r3(c.p / c.n), observed: r3(c.o / c.n) }]));
const out = { learners: N, days: DAYS, seed: SEED, surprises: SUR_MODE, calib: E.model.calib !== false, cal: Object.fromEntries(E.exercises.map((ex) => [ex, (E.model.cal || {})[ex] || 0])),
  secs, target: T, all: sum(R.all), edge: sum(R.edge), kinds: sum(R.kinds), cats: sum(R.cats) };
console.log('Edge calibration on the stimuli as built: ' + N + ' learners × ' + DAYS + ' days, surprises ' + SUR_MODE + ', calibration ' + (out.calib ? 'on' : 'off') + ' (' + secs.toFixed(0) + ' s)');
console.log('exercise       all trials: n planned observed  | edge-planned: n planned observed (off target)  | event / change / plain edge-planned observed');
let bad = 0;
for (const ex of Object.keys(out.all)) {
  const a = out.all[ex], e = out.edge[ex] || { n: 0 }, k = (x) => out.kinds[ex + '|' + x + '|edge'];
  const offT = e.n ? r3(e.observed - T) : null, far = e.n >= 300 && Math.abs(offT) > 0.02;
  if (far) bad++;
  console.log(ex.padEnd(14) + String(a.n).padStart(7) + ' ' + a.planned + ' ' + a.observed + '  | ' + String(e.n).padStart(6) + ' ' + e.planned + ' ' + e.observed + ' (' + (offT > 0 ? '+' : '') + offT + ')' + (far ? ' *' : '  ') +
    ' | ' + ['event', 'change', 'plain'].map((x) => (k(x) ? k(x).observed + ' (' + k(x).n + ')' : '—')).join(' / '));
}
if (flag('wild')) {
  const W = R.wild, bk = sum(W.byKind);
  out.wild = { nights: W.nights, trials: W.trials, eventTrials: W.ev, eventTrialsPlannedWithCost: W.evWithCost, playersWhoseDialsMoved: W.moved, byKind: bk };
  console.log('Wild Night: ' + W.nights + ' nights, ' + W.trials + ' trials; event trials planned with their cost ' + W.evWithCost + '/' + W.ev + '; dials moved for ' + W.moved + ' players');
  Object.entries(bk).forEach(([k, c]) => console.log('  ' + k.padEnd(8) + String(c.n).padStart(5) + ' planned ' + c.planned + ' observed ' + c.observed));
}
console.log(bad ? bad + ' exercise(s) more than 0.02 from the target on edge-planned trials' : 'every exercise within ±0.02 of the target on edge-planned trials (≥ 300 trials)');
const jf = opt('json', null); if (jf) fs.writeFileSync(jf, JSON.stringify(out, null, 1));
if (flag('check') && bad) process.exit(1);
