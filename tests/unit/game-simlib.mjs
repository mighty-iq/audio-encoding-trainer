// Calibration sims for the game layer 1.1 (plan C1–C3; CONTRACTS-v1.1 §9, ruling R16): simulated learners from
// tests/sim/learners.mjs (read only; the engine's) go through the engine's real planner and flow in Edge mode with the
// 1.1 learner assumptions (daily dose threshold, overnight consolidation, listen-only blocks), and after every set the
// game layer runs as the app runs it (marks.noteSet → marks.bests → marks.check on a game record in memory). Measured:
// - personal bests: the share of sessions with at least one best, per learner type (C3 check: stalled learners ≤ 10 %);
// - every growth half-step that counts (R16 amended) against the learner's true growth at its confirmation: the mean,
//   over the window's trials, of the focus dial's true shift since the exercise's start was frozen, in steps; a
//   half-step k is supported when that is at least k/2. A player overclaims when they hold an unsupported one (check:
//   ≤ 5 % of players). Rungs (start marks and achievements, never counted) are checked against the true threshold for
//   information;
// - the level after each day (R16 amended: improvers' median ≥ 2 at day 28 and ≥ 4 at day 56, a non-learner's median
//   at day 56 ≤ 10 % of an improver's);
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
  // a variant's fields: marks.P overrides, and growth.P overrides as 'g.<name>' (e.g. 'g.n=80')
  const variants = (opts.variants && opts.variants.length ? opts.variants : [{ name: 'default' }]).map((v) => {
    const g = {}; Object.keys(v).forEach((k) => { if (k.startsWith('g.')) g[k.slice(2)] = v[k]; });
    return { name: v.name || JSON.stringify(v), p: Object.assign({}, M.P, v), g: Object.assign({}, G.growth.P, g) };
  });
  const runs = [];
  for (let li = 0; li < learners; li++) {
    const r = ES.core.rng(seed + ':' + li), S = makeLearner(ES, li, r.fork('who'), type);
    let now = DAY0;
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'gcal' + li;
    G.core.setLearner(lr);
    const tested = {};
    G.core.setTested((ex, id) => (tested[ex + '.' + id] === undefined ? null : tested[ex + '.' + id]));
    const log = { sessions: [] }, vs = variants.map((v) => ({ v, rec: G.migrate.blank(), pbSessions: 0, pbs: 0, marks: [], over: [], overStart: [], overAch: [], truthAtBase: {}, truthAtFreeze: {}, pbThis: false, levels: [] }));
    const out = { li, type: S.type, sessions: 0, setsAfterMeasuring: 0, v: {} };
    const synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % synthEvery === 7) ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i));
    let sid = 0;
    for (let day = 0; day < days; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      // the level after each day, played or not (levels[d] = after day d + 1)
      if (r.next() > S.adherence) { vs.forEach((x) => x.levels.push(M.level(x.rec, DAY0 + (day + 1) * DAY - 1).level)); continue; }
      now = DAY0 + day * DAY;
      const dayOff = 0.12 * gauss(r), plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day) });
      const sess = { id: 's' + sid++, start: now, end: now, activeMs: 0, mode: 'edge', sets: [] };
      vs.forEach((x) => { x.pbThis = false; });
      for (const st of plan.sets) {
        const setRows = [];
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'gcal:' + li + ':' + sid + ':' + st.exId + ':' + sess.sets.length, headphones: S.headphones,
          kind: st.kind, hint: st.hint, avoidVoices: st.avoidVoices, synth, daysAway: st.daysAway, trials: st.trials, role: st.role });
        let spec;
        while ((spec = E.flow.next(sc))) {
          const { response } = respond(S, spec, dayOff);       // {picks} for tapped trials, a typed line for typed ones
          now += 7000;
          const ans = E.flow.answer(sc, spec, response);
          const cr = G.growth.compact(spec, ans && ans.result, now);   // the pooled evidence of growth (R16 amended)
          if (cr && cr.ex === st.exId && !ans.stale) setRows.push(cr.row);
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
          // growth, what the level counts (R16 amended): rows of this set, the frozen start, half-steps on two days
          const grew = G.growth.onSet(rec, ex, entry.learn === false ? [] : setRows, now, ns.measuring, x.v.g);
          if (rec.gstart[ex] && !x.truthAtFreeze[ex]) {
            const tf = x.truthAtFreeze[ex] = {};
            for (const kck of [ex, ex + '@hp']) for (const dd of (E.dials[ex] || [])) tf[kck + '.' + dd.id] = trueTheta(S, ex, kck, dd, now);
          }
          grew.forEach((m) => {
            // the true growth of the window: each trial's focus dial, its true shift since the freeze, in steps
            const st0 = rec.gstart[ex], rows = (rec.gbuf[ex] || []).filter((row) => row[0] > st0.at).slice(-x.v.g.n), tf = x.truthAtFreeze[ex];
            let sum = 0, nn = 0;
            rows.forEach((row) => { const dd = row[3] && E.dialDef(ex, row[3]), t0 = dd && tf[row[1] + '.' + dd.id]; if (dd && t0 !== undefined) { sum += dd.dir * (trueTheta(S, ex, row[1], dd, now) - t0) / M.step(dd, p); nn++; } });
            const td = nn ? sum / nn : 0, mm = rec.marks[m.id];
            const o = { id: m.id, kind: 'grow', start: false, day, ex, k: mm.k, tdelta: Math.round(td * 100) / 100, est: G.growth.estimate(rec, ex, x.v.g), over: td < mm.k / 2 - 1e-9 };
            x.marks.push(o);
            if (o.over) x.over.push(o);
          });
          const trueBest = (kex, did) => {        // the true threshold in the hardest context the player trained (rungs use both)
            const dd = E.dialDef(kex, did); let b = null;
            for (const kck of [kex, kex + '@hp']) { const r0 = lr.state.dials[kck + '.' + did]; if (!r0 || !(r0.n >= p.minN)) continue;
              const t = trueTheta(S, kex, kck, dd, now); if (b === null || dd.dir * (t - b) > 0) b = t; }
            return b;
          };
          // every confirmed mark against its own dial's true ability (R16; the review's per-mark count, RV11-science H2)
          fresh.forEach((m) => {
            const mm = rec.marks[m.id], dd = E.dialDef(ex, mm.dial);
            let o;
            if (mm.kind === 'rung') {
              const at = +mm.rung.split('@')[1], tb = trueBest(ex, mm.dial);
              // the true gain since the start in the context the growth was read in (information: a counted rung claims growth)
              let tg = null;
              for (const kck of [ex, ex + '@hp']) { const t0 = x.truthAtBase[kck + '.' + mm.dial]; if (t0 === undefined) continue; const g0 = dd.dir * (trueTheta(S, ex, kck, dd, now) - t0); if (tg === null || g0 > tg) tg = g0; }
              o = { id: m.id, kind: 'rung', start: !!mm.start, ach: !mm.start, day, ex, dial: mm.dial, at, truth: tb === null ? null : Math.round(tb * 100) / 100, over: tb === null || dd.dir * (tb - at) < -1e-9,
                tgain: tg === null ? null : Math.round(tg * 100) / 100, step: M.step(dd, p) };
            } else return;
            x.marks.push(o);
            if (o.over) (o.start ? x.overStart : x.overAch).push(o);
          });
        });
        if (opts.onSet) opts.onSet({ ES, S, lr, rec: vs[0].rec, entry, now, day, out });
      }
      sess.end = now;
      log.sessions.push(sess);
      endSession(S);
      out.sessions++;
      vs.forEach((x) => { if (x.pbThis) x.pbSessions++; x.levels.push(M.level(x.rec, DAY0 + (day + 1) * DAY - 1).level); });
    }
    newDay(S, 'end', DAY0 + days * DAY);
    vs.forEach((x) => { out.v[x.v.name] = { pbSessions: x.pbSessions, pbs: x.pbs, venueBests: x.venueBests || 0, marks: x.marks, over: x.over, overStart: x.overStart, overAch: x.overAch, levels: x.levels,
      level: M.level(x.rec, now), rec: x.rec, truthAtBase: x.truthAtBase }; });
    runs.push(out);
  }
  G.core.setLearner(null);
  G.core.setTested(null);
  return { ES, runs };
}

export const CHECK_DAYS = [7, 14, 28, 42, 56];
export function median(a) { if (!a.length) return null; const b = a.slice().sort((p, q) => p - q); const i = (b.length - 1) / 2; return (b[Math.floor(i)] + b[Math.ceil(i)]) / 2; }
/** Summary numbers for one variant: per type the share of sessions with a best, the share of players holding a mark
    their ability does not support (counted marks; the start's apart), marks, and the median level after given days. */
export function summarize(runs, name = 'default', days = CHECK_DAYS) {
  const types = {}, all = { players: 0, over: 0, overStart: 0, marks: 0, startMarks: 0, overMarks: 0, overStartMarks: 0, sessions: 0, pbSessions: 0 };
  for (const r0 of runs) {
    const x = Object.assign({ type: r0.type, sessions: r0.sessions }, r0.v[name]);
    const counted = x.marks.filter((m) => m.kind === 'grow'), started = x.marks.filter((m) => m.start);
    const t = types[x.type] = types[x.type] || { players: 0, over: 0, overStart: 0, marks: [], startMarks: [], sessions: 0, pbSessions: 0, overMarks: 0, overStartMarks: 0, levels: [], byDay: {} };
    t.players++; t.sessions += x.sessions; t.pbSessions += x.pbSessions; t.marks.push(counted.length); t.startMarks.push(started.length); t.levels.push(x.level.level);
    days.forEach((d) => { if (x.levels.length >= d) (t.byDay[d] = t.byDay[d] || []).push(x.levels[d - 1]); });
    if (x.over.length) t.over++;
    if (x.overStart.length) t.overStart++;
    t.overMarks += x.over.length; t.overStartMarks += x.overStart.length;
    all.players++; all.sessions += x.sessions; all.pbSessions += x.pbSessions; all.marks += counted.length; all.startMarks += started.length;
    all.overMarks += x.over.length; all.overStartMarks += x.overStart.length;
    if (x.over.length) all.over++;
    if (x.overStart.length) all.overStart++;
  }
  const out = { all: { players: all.players, overShare: all.over / Math.max(1, all.players), overStartShare: all.overStart / Math.max(1, all.players), pbShare: all.pbSessions / Math.max(1, all.sessions),
    marks: all.marks, startMarks: all.startMarks, overMarks: all.overMarks, overStartMarks: all.overStartMarks }, types: {} };
  for (const [k, t] of Object.entries(types)) {
    const byDay = {}; days.forEach((d) => { byDay[d] = t.byDay[d] ? median(t.byDay[d]) : null; });
    const lastD = Math.max(...days), any = t.byDay[lastD] ? t.byDay[lastD].filter((v) => v >= 1).length / t.byDay[lastD].length : null;
    out.types[k] = { players: t.players, anyShare: any, meanLast: t.byDay[lastD] ? t.byDay[lastD].reduce((a, v) => a + v, 0) / t.byDay[lastD].length : null, overShare: t.over / t.players, overStartShare: t.overStart / t.players, pbShare: t.pbSessions / Math.max(1, t.sessions), marksMedian: median(t.marks),
      startMedian: median(t.startMarks), levelMedian: median(t.levels), levelByDay: byDay, marksMax: Math.max(...t.marks), overMarks: t.overMarks, overStartMarks: t.overStartMarks, sessions: t.sessions };
  }
  return out;
}
/** The R16 check on one run of non-learners ('stalled') and improvers: median levels after CHECK_DAYS, their ratio at
    the last day, and the share of players holding an unsupported mark that counts. */
export async function r16(opts = {}) {
  const n = opts.learners || 12, days = opts.days || 56, seed = opts.seed || 'r16', variants = opts.variants;
  const a = await simulate({ learners: n, days, type: 'stalled', seed: seed + ':stalled', variants });
  const b = await simulate({ learners: n, days, type: 'improver', seed: seed + ':improver', variants });
  const out = {};
  for (const v of (variants && variants.length ? variants : [{ name: 'default' }])) {
    const sa = summarize(a.runs, v.name, CHECK_DAYS.filter((d) => d <= days)), sb = summarize(b.runs, v.name, CHECK_DAYS.filter((d) => d <= days));
    const st = sa.types.stalled, im = sb.types.improver, last = Math.max(...CHECK_DAYS.filter((d) => d <= days));
    out[v.name] = { stalled: st, improver: im, ratio: im.levelByDay[last] > 0 ? st.levelByDay[last] / im.levelByDay[last] : (st.levelByDay[last] > 0 ? Infinity : 0),
      overShare: (st.overShare * st.players + im.overShare * im.players) / (st.players + im.players),
      overStartShare: (st.overStartShare * st.players + im.overStartShare * im.players) / (st.players + im.players), runs: { stalled: a.runs, improver: b.runs } };
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('game-simlib.mjs')) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  // --variants 'z=1.28;z=0.8,newTrials=20' (semicolon between variants, comma between fields)
  const variants = (opt('variants', '') || '').split(';').filter(Boolean).map((vstr) => {
    const o = { name: vstr }; vstr.split(',').forEach((kv) => { const [k, v] = kv.split('='); o[k] = v !== '' && !isNaN(+v) ? +v : v; }); return o; });
  const t0 = Date.now();
  if (args.includes('--r16')) {
    // node tests/unit/game-simlib.mjs --r16 [--seed s] [--learners 12] [--days 56] [--variants '…']
    const res = await r16({ learners: +opt('learners', 12), days: +opt('days', 56), seed: opt('seed', 'r16'), variants });
    console.log(`R16: ${opt('learners', 12)} non-learners + ${opt('learners', 12)} improvers × ${opt('days', 56)} days, seed ${opt('seed', 'r16')}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    for (const [name, x] of Object.entries(res)) {
      const row = (t) => Object.entries(t.levelByDay).map(([d, v]) => d + ':' + v).join(' ');
      console.log(`[${name}] median level non-learners ${row(x.stalled)} | improvers ${row(x.improver)} | ratio ${(100 * x.ratio).toFixed(1)} % | level ≥ 1 at the end: ${(100 * x.stalled.anyShare).toFixed(0)} % vs ${(100 * x.improver.anyShare).toFixed(0)} %, mean ${x.stalled.meanLast.toFixed(2)} vs ${x.improver.meanLast.toFixed(2)}`);
      console.log(`[${name}] players holding an unsupported counted mark ${(100 * x.overShare).toFixed(1)} % (non-learners ${x.stalled.overMarks} marks, improvers ${x.improver.overMarks}); start marks unsupported: players ${(100 * x.overStartShare).toFixed(1)} %, marks ${x.stalled.overStartMarks + x.improver.overStartMarks}; median start marks ${x.stalled.startMedian} / ${x.improver.startMedian}`);
      if (args.includes('--over')) for (const g of ['stalled', 'improver']) x.runs[g].forEach((q) => q.v[name].over.concat(q.v[name].overStart).forEach((o) => console.log('  over', g, JSON.stringify(o))));
      if (args.includes('--marks')) for (const g of ['stalled', 'improver']) x.runs[g].forEach((q) => console.log('  marks', g, q.li, q.v[name].marks.filter((m) => !m.start).map((m) => m.id + '@' + m.day).join(' ')));
    }
    process.exit(0);
  }
  const res = await simulate({ learners: +opt('learners', 40), days: +opt('days', 42), type: opt('type', null), seed: opt('seed', 'gcal'), variants });
  console.log(`learners ${res.runs.length}, days ${opt('days', 42)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const v of (variants.length ? variants : [{ name: 'default' }])) {
    const s = summarize(res.runs, v.name);
    const t = Object.entries(s.types).map(([k, x]) => `${k}: n ${x.players} over ${(100 * x.overShare).toFixed(0)}% (start ${(100 * x.overStartShare).toFixed(0)}%) pb ${(100 * x.pbShare).toFixed(0)}% marks med ${x.marksMedian} max ${x.marksMax} level med ${x.levelMedian}`).join(' | ');
    console.log(`[${v.name}] players over (per counted mark) ${(100 * s.all.overShare).toFixed(1)}% · start marks ${(100 * s.all.overStartShare).toFixed(1)}% · sessions with a best ${(100 * s.all.pbShare).toFixed(1)}% · marks ${s.all.marks} (over ${s.all.overMarks}), start ${s.all.startMarks} (over ${s.all.overStartMarks}) || ${t}`);
    if (args.includes('--over')) res.runs.forEach((x) => x.v[v.name].over.forEach((o) => console.log('  over', x.type, JSON.stringify(o))));
  }
}
