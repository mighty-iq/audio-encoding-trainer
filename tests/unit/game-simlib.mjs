// Calibration sims for the game layer 1.1 (plan C1–C3; CONTRACTS-v1.1 §7, §9; ruling R16, second amendment):
// simulated learners from tests/sim/learners.mjs (read only; the engine's) go through the engine's real planner and
// flow in Edge mode with the 1.1 learner assumptions (daily dose threshold, overnight consolidation, listen-only blocks),
// and after every set the game layer runs as record.settle runs it: marks.noteSet → marks.bests → venue openings →
// window.onSet (the set's compact rows) → marks.check and recap.venueMarks read through the window (core.useWindow).
// Measured:
// - personal bests: the share of sessions with at least one best, per learner type (C3 check: stalled learners ≤ 10 %);
// - every counted rung a player holds at the check days (CHECK_DAYS) against the learner's true ability that day: a
//   dial rung is supported when the true threshold (the hardest context with ≥ minN trials) is at or past it; a venue
//   mastery or encore when the venue earshot solved with the true thresholds (the engine's own model, no spread) is at
//   the top of its scale. A player overclaims at a day when they hold an unsupported one (check: ≤ 5 % of players at
//   day 28 and at day 56). Seek's Trace ceilings are facts of boards finished; the sim plays no Trace boards;
// - the level after each day (check: a non-learner's median change from day 28 to day 56 ≤ 10 % of an improver's;
//   improvers' median rises by ≥ 2 from day 14 to day 56).
import { loadEngine } from '../sim/load.mjs';
import { engineFiles, gamePure } from './game-load.mjs';
import { makeLearner, respond, synthSpec, trueTheta, newDay, hear, endSession } from '../sim/learners.mjs';

const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
function gauss(r) { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); }

let FILES = null;
export async function files() { if (!FILES) FILES = (await engineFiles()).concat(await gamePure()); return FILES; }

/** Run `learners` simulated players for `days` days. opts: {type, seed, variants:[{name, …marks.P overrides, 'g.<k>':
    window.P overrides}], onSet, venues}. Each variant keeps its own game record on the same simulated trajectories. */
export async function simulate(opts = {}) {
  const { learners = 40, days = 42, type = null, seed = 'gcal', synthEvery = 25 } = opts;
  const checkDays = opts.checkDays || CHECK_DAYS.filter((d) => d <= days);
  const ES = loadEngine({ files: await files() }), E = ES.engine, G = ES.game, M = G.marks, K = G.core, W = G.window;
  const variants = (opts.variants && opts.variants.length ? opts.variants : [{ name: 'default' }]).map((v) => {
    const g = {}; Object.keys(v).forEach((k) => { if (k.startsWith('g.')) g[k.slice(2)] = v[k]; });
    return { name: v.name || JSON.stringify(v), p: Object.assign({}, M.P, v), g: Object.assign({}, W.P, g) };
  });
  const runs = [], core = ES.core = ES.core || {}, store0 = core.store;
  for (let li = 0; li < learners; li++) {
    const r = ES.core.rng(seed + ':' + li), S = makeLearner(ES, li, r.fork('who'), type);
    let now = DAY0;
    const lr = E.learner.create(null, () => now);
    lr.state.seed = 'gcal' + li;
    K.setLearner(lr);
    // the device setting the app reads (core.ctxKey): this player's headphones
    core.store = { peek: (k) => (k === 'profile' ? { settings: { headphones: !!S.headphones } } : null) };
    const tested = {};
    K.setTested((ex, id) => (tested[ex + '.' + id] === undefined ? null : tested[ex + '.' + id]));
    const log = { sessions: [] }, vs = variants.map((v) => ({ v, rec: G.migrate.blank(), pbSessions: 0, pbs: 0, marks: [], held: {}, cov: {}, pbThis: false, levels: [] }));
    const out = { li, type: S.type, sessions: 0, setsAfterMeasuring: 0, v: {} };
    const synth = (ex, setting, ctx, sc) => (ex === 'voices' || sc.i % synthEvery === 7) ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i));
    // the truth at time t: the true threshold of a dial in the hardest context with ≥ minN trials
    const trueBest = (kex, did, t, p) => {
      const dd = E.dialDef(kex, did); let b = null;
      for (const kck of [kex, kex + '@hp']) { const r0 = lr.state.dials[kck + '.' + did]; if (!r0 || !(r0.n >= p.minN)) continue;
        const th = trueTheta(S, kex, kck, dd, t); if (b === null || dd.dir * (th - b) > 0) b = th; }
      return b;
    };
    // a venue (or encore) condition's earshot solved with the true thresholds: the engine's model, no spread
    const trueVenue = (cond, t) => {
      const c = E.learner.create(null, () => t);
      c.state = JSON.parse(JSON.stringify(lr.state));
      for (const ex of Object.keys(E.dials)) for (const kck of [ex, ex + '@hp']) for (const dd of E.dials[ex]) c.state.dials[kck + '.' + dd.id] = { m: trueTheta(S, ex, kck, dd, t), s: 1e-3, n: 999, at: t };
      K.setLearner(c);
      try { const e = G.venues.condEarshot(cond), d = E.dialDef(cond.ex, cond.dial); return e && typeof e.u0 === 'number' && typeof e.top === 'number' ? e.u0 >= d.dir * e.top - 1e-9 : false; }
      finally { K.setLearner(lr); }
    };
    const MS = G.milestones, rungAt = {}; MS.all().forEach((rg) => { rungAt[rg.id] = rg; });
    const supported = (m, t, p) => {
      if (m.kind === 'rung') { const rg = rungAt[m.rung], dd = rg && E.dialDef(rg.ex, rg.dial), tb = rg ? trueBest(rg.ex, rg.dial, t, p) : null; return !!dd && tb !== null && dd.dir * (tb - rg.at) >= -1e-9; }
      if (m.kind === 'venue') { const V = G.data.venue(m.venue); return !!V && trueVenue(V.head, t); }
      if (m.kind === 'encore') { const c = G.recap.encoreCond(m.venue); return !!c && trueVenue(c, t); }
      return true;                                         // Trace ceilings: boards finished (facts)
    };
    let sid = 0;
    // the dial a counted mark stands on ('ex.dial'; a venue's head dial; Seek's Trace)
    const keyOf = (m) => m.kind === 'rung' ? m.ex + '.' + m.dial : (m.kind === 'venue' || m.kind === 'encore') ? (G.data.venue(m.venue) ? G.data.venue(m.venue).head.ex + '.' + G.data.venue(m.venue).head.dial : '?') : 'seek.trace';
    const endOfDay = (day) => {                            // the level after day + 1 and, on check days, the truth
      const t = DAY0 + (day + 1) * DAY - 1;
      vs.forEach((x) => {
        x.levels.push(M.level(x.rec, t).level);
        if (checkDays.indexOf(day + 1) < 0) return;
        const ms = x.rec.marks || {}, held = [], cov = {};
        Object.keys(ms).forEach((id) => { const m = ms[id]; if (M.counted(m) && m.c <= t) held.push({ id, kind: m.kind, key: keyOf(m), ok: supported(m, t, x.v.p) }); });
        x.held[day + 1] = held;
        // the dials the window could read that day (coverage), for the level change on dials already measured
        Object.keys(x.rec.west || {}).forEach((ex) => Object.keys((x.rec.west[ex] || {}).d || {}).forEach((k) => { cov[ex + '.' + k.slice(k.lastIndexOf('.') + 1)] = 1; }));
        if ((x.rec.tbn || 0) > 0) cov['seek.trace'] = 1;
        x.cov[day + 1] = cov;
      });
    };
    for (let day = 0; day < days; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (r.next() > S.adherence) { endOfDay(day); continue; }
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
          const cr = W.compact(spec, ans && ans.result, now);   // the window's compact row (record.onTrial)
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
        const shared = {};                                 // variants with the same window parameters share its estimates
        vs.forEach((x, vi) => {
          const rec = x.rec, p = x.v.p;
          const ns = M.noteSet(rec, ex, ck, now, p);
          if (!ns.measuring && vi === 0) out.setsAfterMeasuring++;
          const pbs = M.bests(rec, entry, ex, ck, now, p);
          if (pbs.length) { x.pbThis = true; x.pbs += pbs.length; }
          // venue bests and openings as record.settle keeps them (posterior earshots; openings are never undone)
          G.venues.list().forEach((v) => {
            if (v.head.ex !== ex) return;
            const e = G.venues.earshot(v), sv = rec.venues[v.id] = rec.venues[v.id] || {};
            if (!e || (e.status !== 'in' && e.status !== 'beyond')) return;
            if (sv.best === undefined || sv.best === null) { sv.best = e.x; return; }
            if (opts.venues && !ns.measuring && G.milestones.venueBetter(v, e, sv.best, { pbDb: p.venueDb })) { sv.best = e.x; if (pbs.length) { x.pbThis = true; x.venueBests = (x.venueBests || 0) + 1; } }
          });
          G.venues.state({ rec }).forEach((s0) => { if (!s0.open) return; const sv = rec.venues[s0.id] = rec.venues[s0.id] || {}; if (!sv.open && (s0.newly || !s0.venue.opens)) sv.open = now; });
          // the window, then rungs and masteries read through it
          const gk = JSON.stringify(x.v.g);
          if (shared[gk]) { rec.gbuf[ex] = shared[gk].gbuf.slice(); rec.west = rec.west || {}; rec.west[ex] = JSON.parse(JSON.stringify(shared[gk].west)); }
          else { W.onSet(rec, ex, entry.learn === false ? [] : setRows, now, x.v.g); shared[gk] = { gbuf: rec.gbuf[ex], west: rec.west[ex] }; }
          K.useWindow(rec.west && rec.west[ex] ? rec.west[ex].d : {});
          let fresh = [];
          try {
            fresh = G.recap.venueMarks(rec, { ex, ck, now, measuring: ns.measuring, venue: null, p });
            fresh = fresh.concat(M.check(rec, ex, ck, now, p, { results: [] }));
          } finally { K.useWindow(null); }
          fresh.forEach((m) => { x.marks.push({ id: m.id, kind: m.kind, ex, day }); });
        });
        if (opts.onSet) opts.onSet({ ES, S, lr, rec: vs[0].rec, entry, now, day, out });
      }
      sess.end = now;
      log.sessions.push(sess);
      endSession(S);
      out.sessions++;
      vs.forEach((x) => { if (x.pbThis) x.pbSessions++; });
      endOfDay(day);
    }
    newDay(S, 'end', DAY0 + days * DAY);
    vs.forEach((x) => { out.v[x.v.name] = { pbSessions: x.pbSessions, pbs: x.pbs, venueBests: x.venueBests || 0, marks: x.marks, held: x.held, cov: x.cov, levels: x.levels,
      level: M.level(x.rec, now), rec: x.rec }; });
    runs.push(out);
  }
  K.setLearner(null);
  K.setTested(null);
  core.store = store0;
  return { ES, runs };
}

export const CHECK_DAYS = [7, 14, 28, 42, 56];
export function median(a) { if (!a.length) return null; const b = a.slice().sort((p, q) => p - q); const i = (b.length - 1) / 2; return (b[Math.floor(i)] + b[Math.ceil(i)]) / 2; }
/** Summary numbers for one variant, per learner type: the share of sessions with a best; per check day the median
    level, the share of players holding an unsupported counted rung and the rungs held; level changes between days. */
export function summarize(runs, name = 'default', days = CHECK_DAYS) {
  const types = {}, all = { players: 0, sessions: 0, pbSessions: 0, marks: 0 };
  for (const r0 of runs) {
    const x = Object.assign({ type: r0.type, sessions: r0.sessions }, r0.v[name]);
    const t = types[x.type] = types[x.type] || { players: 0, sessions: 0, pbSessions: 0, marks: [], levels: [], byDay: {}, overAt: {}, heldAt: {}, badAt: {}, kinds: {}, covCh: {}, late: { newEx: 0, newDial: 0, climb: 0 } };
    // the rungs confirmed after day 28: in an exercise or on a dial with none by then (exploration), or a climb
    const d28 = Math.min(28, Math.max(...days)), early = (x.held[d28] || []), eEx = {}, eKey = {};
    early.forEach((m) => { eKey[m.key] = 1; eEx[m.key.split('.')[0]] = 1; });
    (x.held[Math.max(...days)] || []).forEach((m) => { if (early.some((e) => e.id === m.id)) return; const ex = m.key.split('.')[0]; t.late[!eEx[ex] ? 'newEx' : !eKey[m.key] ? 'newDial' : 'climb']++; });
    t.players++; t.sessions += x.sessions; t.pbSessions += x.pbSessions; t.marks.push(x.marks.length); t.levels.push(x.level.level);
    x.marks.forEach((m) => { t.kinds[m.kind] = (t.kinds[m.kind] || 0) + 1; });
    days.forEach((d) => {
      if (x.levels.length >= d) (t.byDay[d] = t.byDay[d] || []).push(x.levels[d - 1]);
      const h = x.held[d];
      if (!h) return;
      t.heldAt[d] = (t.heldAt[d] || 0) + h.length;
      const bad = h.filter((m) => !m.ok).length;
      t.badAt[d] = (t.badAt[d] || 0) + bad;
      if (bad) t.overAt[d] = (t.overAt[d] || 0) + 1;
    });
    // the level change between two check days on the dials the window could already read on the first (no exploration)
    days.forEach((d0) => days.forEach((d1) => {
      if (d1 <= d0 || !x.held[d0] || !x.held[d1] || !x.cov[d0]) return;
      const c = x.cov[d0], n0 = x.held[d0].filter((m) => c[m.key]).length, n1 = x.held[d1].filter((m) => c[m.key]).length;
      (t.covCh[d0 + '-' + d1] = t.covCh[d0 + '-' + d1] || []).push(n1 - n0);
    }));
    all.players++; all.sessions += x.sessions; all.pbSessions += x.pbSessions; all.marks += x.marks.length;
  }
  const out = { all: { players: all.players, pbShare: all.pbSessions / Math.max(1, all.sessions), marks: all.marks }, types: {} };
  for (const [k, t] of Object.entries(types)) {
    const byDay = {}, overAt = {}; days.forEach((d) => { byDay[d] = t.byDay[d] ? median(t.byDay[d]) : null; overAt[d] = (t.overAt[d] || 0) / t.players; });
    const change = (d0, d1) => (t.byDay[d0] && t.byDay[d1] ? median(t.byDay[d1].map((v, i) => v - t.byDay[d0][i])) : null);
    out.types[k] = { players: t.players, pbShare: t.pbSessions / Math.max(1, t.sessions), marksMedian: median(t.marks), marksMax: Math.max(...t.marks), levelMedian: median(t.levels),
      levelByDay: byDay, overAt, heldAt: t.heldAt, badAt: t.badAt, kinds: t.kinds, change, sessions: t.sessions, late: t.late,
      covChange: (d0, d1) => (t.covCh[d0 + '-' + d1] ? median(t.covCh[d0 + '-' + d1]) : null), covMean: (d0, d1) => (t.covCh[d0 + '-' + d1] ? t.covCh[d0 + '-' + d1].reduce((a, v) => a + v, 0) / t.covCh[d0 + '-' + d1].length : null) };
  }
  return out;
}
/** The R16 check (second amendment) on one run of non-learners ('stalled') and improvers: median levels after
    CHECK_DAYS; the share of all players holding a counted rung their true ability does not support at day 28 and at day
    56; a non-learner's median level change from day 28 to day 56 against an improver's; improvers' median rise from day
    14 to day 56. */
export async function r16(opts = {}) {
  const n = opts.learners || 12, days = opts.days || 56, seed = opts.seed || 'r16', variants = opts.variants;
  const a = await simulate({ learners: n, days, type: 'stalled', seed: seed + ':stalled', variants });
  const b = await simulate({ learners: n, days, type: 'improver', seed: seed + ':improver', variants });
  const out = {}, cd = CHECK_DAYS.filter((d) => d <= days);
  for (const v of (variants && variants.length ? variants : [{ name: 'default' }])) {
    const st = summarize(a.runs, v.name, cd).types.stalled, im = summarize(b.runs, v.name, cd).types.improver;
    const overAt = {}; cd.forEach((d) => { overAt[d] = (st.overAt[d] * st.players + im.overAt[d] * im.players) / (st.players + im.players); });
    const d1 = Math.min(56, days), d0 = Math.min(28, days), stCh = st.change(d0, d1), imCh = im.change(d0, d1);
    out[v.name] = { stalled: st, improver: im, overAt, stChange: stCh, imChange: imCh, ratio: imCh > 0 ? stCh / imCh : (stCh > 0 ? Infinity : 0), imRise: im.change(Math.min(14, days), d1),
      cov: { st: st.covChange(d0, d1), im: im.covChange(d0, d1), stMean: st.covMean(d0, d1), imMean: im.covMean(d0, d1) }, runs: { stalled: a.runs, improver: b.runs } };
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('game-simlib.mjs')) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  // --variants 'g.n=150;g.n=100,windowDays=14' (semicolon between variants, comma between fields; 'g.' = window.P)
  const variants = (opt('variants', '') || '').split(';').filter(Boolean).map((vstr) => {
    const o = { name: vstr }; vstr.split(',').forEach((kv) => { const [k, v] = kv.split('='); o[k] = v !== '' && !isNaN(+v) ? +v : v; }); return o; });
  const t0 = Date.now(), pct = (x) => (100 * x).toFixed(1) + ' %', f2 = (v) => (v === null || v === undefined ? '–' : v.toFixed(2));
  if (args.includes('--r16')) {
    // node tests/unit/game-simlib.mjs --r16 [--seed s] [--learners 12] [--days 56] [--variants '…'] [--held]
    const res = await r16({ learners: +opt('learners', 12), days: +opt('days', 56), seed: opt('seed', 'r16'), variants });
    console.log(`R16: ${opt('learners', 12)} non-learners + ${opt('learners', 12)} improvers × ${opt('days', 56)} days, seed ${opt('seed', 'r16')}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    for (const [name, x] of Object.entries(res)) {
      const row = (t) => Object.entries(t.levelByDay).map(([d, v]) => d + ':' + v).join(' ');
      const over = Object.entries(x.overAt).map(([d, v]) => d + ':' + pct(v)).join(' ');
      const held = (t) => Object.entries(t.heldAt).map(([d, v]) => d + ':' + v + '/' + (t.badAt[d] || 0)).join(' ');
      console.log(`[${name}] median level non-learners ${row(x.stalled)} | improvers ${row(x.improver)}`);
      console.log(`[${name}] change 28→56: non-learners ${x.stChange}, improvers ${x.imChange}, ratio ${x.ratio === Infinity ? '∞' : pct(x.ratio)} · improvers 14→56: ${x.imRise} · on dials measured by day 28: medians ${x.cov.st} vs ${x.cov.im}, means ${f2(x.cov.stMean)} vs ${f2(x.cov.imMean)}`);
      console.log(`[${name}] rungs after day 28 (new exercise / new dial / climb): non-learners ${JSON.stringify(x.stalled.late)} | improvers ${JSON.stringify(x.improver.late)}`);
      console.log(`[${name}] players holding an unsupported counted rung ${over} · rungs held/unsupported non-learners ${held(x.stalled)} | improvers ${held(x.improver)} · kinds ${JSON.stringify(x.stalled.kinds)} / ${JSON.stringify(x.improver.kinds)}`);
      if (args.includes('--held')) for (const g of ['stalled', 'improver']) x.runs[g].forEach((q) => Object.entries(q.v[name].held).forEach(([d, h]) => { const bad = h.filter((m) => !m.ok); if (bad.length) console.log('  unsupported', g, q.li, 'day', d, bad.map((m) => m.id).join(' ')); }));
      if (args.includes('--marks')) for (const g of ['stalled', 'improver']) x.runs[g].forEach((q) => console.log('  marks', g, q.li, q.v[name].marks.map((m) => m.id + '@' + m.day).join(' ')));
    }
    process.exit(0);
  }
  const res = await simulate({ learners: +opt('learners', 40), days: +opt('days', 42), type: opt('type', null), seed: opt('seed', 'gcal'), variants });
  console.log(`learners ${res.runs.length}, days ${opt('days', 42)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const v of (variants.length ? variants : [{ name: 'default' }])) {
    const s0 = summarize(res.runs, v.name, CHECK_DAYS.filter((d) => d <= +opt('days', 42)));
    const t = Object.entries(s0.types).map(([k, x]) => `${k}: n ${x.players} pb ${pct(x.pbShare)} rungs med ${x.marksMedian} max ${x.marksMax} level med ${x.levelMedian} over ${Object.entries(x.overAt).map(([d, o]) => d + ':' + pct(o)).join(' ')}`).join(' | ');
    console.log(`[${v.name}] sessions with a best ${pct(s0.all.pbShare)} · rungs ${s0.all.marks} || ${t}`);
  }
}
