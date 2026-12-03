// Calibration sims for the game layer 1.1 (plan C1–C3; CONTRACTS-v1.1 §9): simulated learners from tests/sim/learners.mjs
// (read only; the engine's) go through the engine's real planner and flow in Edge mode with the 1.1 learner assumptions
// (daily dose threshold, overnight consolidation, listen-only blocks), and after every set the game layer runs as the
// app runs it (marks.noteSet → marks.bests → marks.check on a game record in memory). Measured:
// - personal bests: the share of sessions with at least one best, per learner type (C3 check: stalled learners ≤ 10 %);
// - the level: a confirmed mark overclaims when the learner's true gain since the dial's start (its true threshold at
//   the moment the start was taken) is below the mark's k steps at the moment it is confirmed; a player overclaims
//   when any of their marks does (C3 check: ≤ 5 % of players);
// - marks per type after the season, for the season goals and the level's pace.
import { loadEngine } from '../sim/load.mjs';
import { engineFiles, gamePure } from './game-load.mjs';
import { makeLearner, respond, synthSpec, trueTheta, newDay, hear, endSession } from '../sim/learners.mjs';

const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
function gauss(r) { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); }

let FILES = null;
export async function files() { if (!FILES) FILES = (await engineFiles()).concat(await gamePure()); return FILES; }

/** Run `learners` simulated players for `days` days. opts: {type, seed, variants:[{name, …marks.P overrides}], onSet}.
    Each variant keeps its own game record on the same simulated trajectories (marks.js takes the parameters). */
export async function simulate(opts = {}) {
  const { learners = 40, days = 42, type = null, seed = 'gcal', synthEvery = 25 } = opts;
  const ES = loadEngine({ files: await files() }), E = ES.engine, G = ES.game, M = G.marks;
  const variants = (opts.variants && opts.variants.length ? opts.variants : [{ name: 'default' }]).map((v) => ({ name: v.name || JSON.stringify(v), p: Object.assign({}, M.P, v) }));
  const runs = [];
  for (let li = 0; li < learners; li++) {
    const r = ES.core.rng(seed + ':' + li), S = makeLearner(ES, li, r.fork('who'), type);
    let now = DAY0;
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'gcal' + li;
    G.core.setLearner(lr);
    const tested = {};
    G.core.setTested((ex, id) => (tested[ex + '.' + id] === undefined ? null : tested[ex + '.' + id]));
    const log = { sessions: [] }, vs = variants.map((v) => ({ v, rec: G.migrate.blank(), pbSessions: 0, pbs: 0, marks: [], over: [], truthAtBase: {}, pbThis: false }));
    const out = { li, type: S.type, sessions: 0, setsAfterMeasuring: 0, v: {} };
    const synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % synthEvery === 7) ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i));
    let sid = 0;
    for (let day = 0; day < days; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (r.next() > S.adherence) continue;
      now = DAY0 + day * DAY;
      const dayOff = 0.12 * gauss(r), plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day) });
      const sess = { id: 's' + sid++, start: now, end: now, activeMs: 0, mode: 'edge', sets: [] };
      vs.forEach((x) => { x.pbThis = false; });
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'gcal:' + li + ':' + sid + ':' + st.exId + ':' + sess.sets.length, headphones: S.headphones,
          kind: st.kind, hint: st.hint, avoidVoices: st.avoidVoices, synth, daysAway: st.daysAway, trials: st.trials, role: st.role });
        let spec;
        while ((spec = E.flow.next(sc))) {
          const { picks } = respond(S, spec, dayOff);
          now += 7000;
          const ans = E.flow.answer(sc, spec, { picks });
          const f = spec.setting.focus, x = spec.setting.dials[f], d = E.dialDef(spec.ex, f), k = spec.ex + '.' + f;
          if (d && typeof x === 'number' && (tested[k] === undefined || d.dir * (x - tested[k]) > 0)) tested[k] = x;
          if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
        }
        const entry = E.flow.end(sc);
        sess.sets.push(entry);
        if (!entry.n) continue;
        // the game, as record.settle runs it after set:done (one record per variant)
        const ex = entry.ex, ck = entry.ctxKey || lr.ctxKey(ex, S.headphones);
        vs.forEach((x, vi) => {
          const rec = x.rec, p = x.v.p;
          const ns = M.noteSet(rec, ex, ck, now, p);
          ns.bases.forEach((id) => { const dd = E.dialDef(ex, id); x.truthAtBase[ck + '.' + id] = trueTheta(S, ex, ck, dd, now); });
          if (!ns.measuring && vi === 0) out.setsAfterMeasuring++;
          const pbs = M.bests(rec, entry, ex, ck, now, p);
          if (pbs.length) { x.pbThis = true; x.pbs += pbs.length; }
          // venue bests are shown as bests too ("New best at the café"): the same rule as record.settle
          if (opts.venues && !ns.measuring) G.venues.list().forEach((v) => {
            if (v.head.ex !== ex) return;
            const e = G.venues.earshot(v), sv = rec.venues[v.id] = rec.venues[v.id] || {};
            if (!e || (e.status !== 'in' && e.status !== 'beyond')) return;
            if (sv.best === undefined || sv.best === null) { sv.best = e.x; return; }
            // said only beside a personal best of the set (record.settle), so it never adds a session of its own
            if (G.milestones.venueBetter(v, e, sv.best, { pbDb: p.venueDb })) { sv.best = e.x; if (pbs.length) { x.pbThis = true; x.venueBests = (x.venueBests || 0) + 1; } }
          });
          const fresh = M.check(rec, ex, ck, now, p);
          const trueBest = (kex, did) => {        // the true threshold in the hardest context the player trained (rungs use both)
            const dd = E.dialDef(kex, did); let b = null;
            for (const kck of [kex, kex + '@hp']) { const r0 = lr.state.dials[kck + '.' + did]; if (!r0 || !(r0.n >= p.minN)) continue;
              const t = trueTheta(S, kex, kck, dd, now); if (b === null || dd.dir * (t - b) > 0) b = t; }
            return b;
          };
          fresh.forEach((m) => {
            const mm = rec.marks[m.id], dd = E.dialDef(ex, mm.dial);
            let o;
            if (mm.kind === 'rung') {
              const at = +mm.rung.split('@')[1], tb = trueBest(ex, mm.dial);
              o = { id: m.id, kind: 'rung', day, ex, dial: mm.dial, at, truth: tb === null ? null : Math.round(tb * 100) / 100, over: tb === null || dd.dir * (tb - at) < -1e-9 };
            } else {
              const t0 = x.truthAtBase[mm.ck + '.' + mm.dial], gain = dd.dir * (trueTheta(S, ex, mm.ck, dd, now) - t0), need = mm.k * M.step(dd, p);
              o = { id: m.id, kind: 'dial', day, ex, dial: mm.dial, k: mm.k, gain: Math.round(gain * 100) / 100, need, over: gain < need - 1e-9 };
            }
            x.marks.push(o);
            if (o.over) x.over.push(o);
          });
          if (fresh.length) {
            // the level against the truth (CONTRACTS-v1.1 §9 C3): every confirmed mark against the level the learner's true
            // abilities earn under the same rules — the rungs its true thresholds pass on every dial it trained, plus the
            // true steps gained over each dial's start (no floor per dial: the level is a count of steps).
            let truth = 0;
            for (const [key, t0] of Object.entries(x.truthAtBase)) {
              const i = key.lastIndexOf('.'), kck = key.slice(0, i), did = key.slice(i + 1), kex = kck.split('@')[0], dd = E.dialDef(kex, did);
              truth += Math.max(0, dd.dir * (trueTheta(S, kex, kck, dd, now) - t0)) / M.step(dd, p);
            }
            G.milestones.all().forEach((rg) => { const tb = trueBest(rg.ex, rg.dial); if (tb !== null && E.dialDef(rg.ex, rg.dial).dir * (tb - rg.at) >= -1e-9) truth++; });
            const L = Object.values(rec.marks).filter((q) => q && q.c && (q.kind === 'dial' || q.kind === 'rung')).length;
            if (L > truth + 1e-9) x.aggOver = (x.aggOver || 0) + 1;
          }
        });
        if (opts.onSet) opts.onSet({ ES, S, lr, rec: vs[0].rec, entry, now, day, out });
      }
      sess.end = now;
      log.sessions.push(sess);
      endSession(S);
      out.sessions++;
      vs.forEach((x) => { if (x.pbThis) x.pbSessions++; });
    }
    newDay(S, 'end', DAY0 + days * DAY);
    vs.forEach((x) => { out.v[x.v.name] = { pbSessions: x.pbSessions, pbs: x.pbs, venueBests: x.venueBests || 0, marks: x.marks, over: x.over, aggOver: x.aggOver || 0, level: M.level(x.rec, now), rec: x.rec, truthAtBase: x.truthAtBase }; });
    runs.push(out);
  }
  G.core.setLearner(null);
  G.core.setTested(null);
  return { ES, runs };
}

/** Summary numbers for one variant: per type the share of sessions with a best, the share of players whose level
    overclaims, marks. */
export function summarize(runs, name = 'default') {
  const types = {}, all = { players: 0, over: 0, agg: 0, marks: 0, overMarks: 0, sessions: 0, pbSessions: 0 };
  for (const r0 of runs) {
    const x = Object.assign({ type: r0.type, sessions: r0.sessions }, r0.v[name]);
    const t = types[x.type] = types[x.type] || { players: 0, over: 0, marks: [], sessions: 0, pbSessions: 0, overMarks: 0, levels: [] };
    t.players++; t.sessions += x.sessions; t.pbSessions += x.pbSessions; t.marks.push(x.marks.length); t.levels.push(x.level.level);
    if (x.over.length) t.over++;
    t.overMarks += x.over.length;
    all.players++; all.sessions += x.sessions; all.pbSessions += x.pbSessions; all.marks += x.marks.length; all.overMarks += x.over.length; if (x.over.length) all.over++;
    if (x.aggOver) { all.agg++; t.agg = (t.agg || 0) + 1; }
  }
  const med = (a) => { if (!a.length) return null; const b = a.slice().sort((p, q) => p - q); return b[Math.floor((b.length - 1) / 2)]; };
  const out = { all: { players: all.players, overShare: all.over / Math.max(1, all.players), aggShare: all.agg / Math.max(1, all.players), pbShare: all.pbSessions / Math.max(1, all.sessions), marks: all.marks, overMarks: all.overMarks }, types: {} };
  for (const [k, t] of Object.entries(types)) {
    out.types[k] = { players: t.players, overShare: t.over / t.players, aggShare: (t.agg || 0) / t.players, pbShare: t.pbSessions / Math.max(1, t.sessions), marksMedian: med(t.marks), levelMedian: med(t.levels),
      marksMax: Math.max(...t.marks), overMarks: t.overMarks, sessions: t.sessions };
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('game-simlib.mjs')) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  // --variants 'z=1.28;z=0.8,newTrials=20' (semicolon between variants, comma between fields)
  const variants = (opt('variants', '') || '').split(';').filter(Boolean).map((vstr) => {
    const o = { name: vstr }; vstr.split(',').forEach((kv) => { const [k, v] = kv.split('='); o[k] = +v; }); return o; });
  const t0 = Date.now();
  const res = await simulate({ learners: +opt('learners', 40), days: +opt('days', 42), type: opt('type', null), seed: opt('seed', 'gcal'), variants });
  console.log(`learners ${res.runs.length}, days ${opt('days', 42)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const v of (variants.length ? variants : [{ name: 'default' }])) {
    const s = summarize(res.runs, v.name);
    const t = Object.entries(s.types).map(([k, x]) => `${k}: n ${x.players} over ${(100 * x.overShare).toFixed(0)}/${(100 * x.aggShare).toFixed(0)}% pb ${(100 * x.pbShare).toFixed(0)}% marks med ${x.marksMedian} max ${x.marksMax}`).join(' | ');
    console.log(`[${v.name}] players over (per mark) ${(100 * s.all.overShare).toFixed(1)}% · level over (aggregate) ${(100 * s.all.aggShare).toFixed(1)}% · sessions with a best ${(100 * s.all.pbShare).toFixed(1)}% · marks ${s.all.marks} (over ${s.all.overMarks}) || ${t}`);
    if (args.includes('--over')) res.runs.forEach((x) => x.v[v.name].over.forEach((o) => console.log('  over', x.type, JSON.stringify(o))));
  }
}
