// How fast does a player get on? Where a player of Earshot waits for progress, measured on the real engine and game
// layer. Results of the full-size runs and what they mean: docs/research/v1.3/R22-speed.md.
// Simulated players of five strengths (weak −1.2, average 0, good +0.75, very good +1.5, expert +2.25 prior SDs on every
// dial, ±0.4 SD per dial) play the default plan (Edge) from their first day through the planner, flow, controller,
// generators on the sounds as built, scene changes, stages, plateau check and the game's own end-of-set step
// (js/game/record.js settle), in the order the app runs them (js/ui/session.js): the trial rows reach the store after
// settle, and a Seek set is four Trace boards and two Search scenes (js/ex/seek.js), not six scenes as in the other sims.
// The printed tables:
//   edge    per exercise, the first set from which what is played sits at the player's edge (two sets together with a mean
//           true chance of 0.66–0.78 on their edge trials): scored trials before it, and the day;
//   light   the share of scored trials with a true chance above 0.85, and the mean true chance on edge trials, by session;
//   use     training days, days between them, scored trials a week, trials that move a threshold; minutes by kind of time
//           (the shell's own timings, answer times assumed: 1.2 s and 0.9 s a tapped question);
//   shown   the day of the first number and the first rung, the level by day, sessions with a personal best, and counted
//           rungs that the player's true thresholds do not support.
// The truths have a random stream of their own (PLAN-v1.3-backlog C-06): the same player meets every lever, and answers
// are drawn per trial number. The listener finds a quieter target, a short lead and changed words harder, as the engine
// assumes on average (its own factor per player), and learns as in learners.mjs unless --learn still.
// Usage: node tests/sim/speed.mjs [--players 4] [--days 28] [--kinds weak,average,verygood] [--learn still|steady|fast]
//        [--week 7|3] [--minutes 15] [--next 0.9] [--seed speed] [--only crowd,far] [--lever name[+name…]] [--no-game]
//        [--json out.jsonl] [--variants file.json]
//   About a minute at the default size, longer on a busy machine. --json appends one line of numbers a player.
//   --next: seconds from a fully right answer to the next voice, for the minutes only (left out: the 2–5 s of 1.2.1).
//   --lever: patches of single places in the source (--lever list prints them); one stops with "text not found" when its
//   place has changed, which is expected once 1.3 has built it in.
//   --variants scores other settings of the level's rules (js/game/marks.js P, js/game/window.js P, a finer ladder) on
//   the same training: [{"name": "m0", "P": {"measureDays": 0}}, {"name": "fine", "fine": 1}].
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './load.mjs';
import { makeLearner, respond, newDay, hear, trueTheta, pTrue } from './learners.mjs';
import { engineFiles, gamePure } from '../unit/game-load.mjs';

process.env.TZ = 'UTC';
export const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);      // a Monday
export const KINDS = { weak: -1.2, average: 0, good: 0.75, verygood: 1.5, expert: 2.25 };
export const SCATTER = 0.4;
export const EDGE_LO = 0.66, EDGE_HI = 0.78;
const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
function gauss(r) { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); }

// two exact shortcuts for speed (same results: the manifest never changes in a run, norm is a pure function of its text)
const FASTER = [['js/engine/heldout.js', 'var D = ES.data || {}, man =', 'if (TABLE) return TABLE; var D = ES.data || {}, man ='],
  ['js/engine/items/common.js', 'function norm(t) {', 'var NRM = new Map(); function norm(t) { var c = NRM.get(t); if (c === undefined) { c = norm0(t); NRM.set(t, c); } return c; } function norm0(t) {'],
  ['js/game/milestones.js', 'function all() {', 'var ALL0 = null; function all() { return ALL0 || (ALL0 = all0()); } function all0() {']];
// a rule the measuring week does not have, for the variants: P.measureTD = until the n-th training day of the exercise (no effect without it)
const HOOKS = [['js/game/marks.js', 'return { started: true, on: (now === undefined ? K().now() : now) < until, until: until };', 'if (p.measureTD) return { started: true, on: E().dose.trainingDays(K().learner(), ex, 1).length < p.measureTD, until: until };\n    return { started: true, on: (now === undefined ? K().now() : now) < until, until: until };']];
/** The engine and the pure game files in a fresh window, with source patches (levers): [[file, from, to], …]. */
export async function load(patches0 = []) {
  const own = process.env.SPEED_PLAIN ? 0 : FASTER.length + HOOKS.length, patches = (own ? FASTER.concat(HOOKS) : []).concat(patches0);   // its own patches are left out where the text has changed
  const ctx = { console, Math, Date, JSON, Object, Array, Number, String, Boolean, Error, Map, Set, Float64Array, Float32Array, Int32Array, Uint32Array, performance: globalThis.performance };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  const used = new Set(), files = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'data/voices.js', 'data/vocab.js', 'data/manifest.js', 'data/packs.js', 'data/heldout.js', 'data/phon.js']
    .concat(await engineFiles(), await gamePure());
  for (const f of files) {
    let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    patches.forEach((p, i) => { if (p[0] !== f) return; if (!src.includes(p[1])) { if (i < own) { used.add(i); return; } throw new Error('lever: text not found in ' + f + ': ' + p[1].slice(0, 60)); } src = src.replace(p[1], () => p[2]); used.add(i); });
    vm.runInContext(src, ctx, { filename: f });
  }
  if (used.size !== patches.length) throw new Error('lever: a patch names a file that is not loaded');
  return ctx.ES;
}

// ---- the listener
function makePlayer(ES, o) {
  const E = ES.engine, who = ES.core.rng(o.seed + ':who:' + o.li), S = makeLearner(ES, o.li, who, o.learn === 'still' ? 'stalled' : 'improver'), tr = ES.core.rng(o.seed + ':truth:' + o.li);
  if (o.learn === 'fast') { S.tau = 200; S.gainL = 1.5; }               // 1.5 logits a dial, two thirds of it within 200 trials of an exercise
  const g = typeof o.kind === 'number' ? o.kind : KINDS[o.kind];
  for (const ex of E.exercises) for (const ck of ex === 'crowd' ? [ex, ex + '@hp'] : [ex]) for (const d of E.dials[ex]) {
    const z = gauss(tr), sl = d.slope * (0.75 + 0.55 * tr.next()), ga = 0.6 + 0.8 * tr.next();
    S.dials[ck + '.' + d.id] = { th0: d.prior.m + d.dir * d.prior.s * (g + (o.scatter === undefined ? SCATTER : o.scatter) * z), slope: sl, gain: S.gainL * ga / sl };
  }
  if (o.T !== undefined) S.A.T = o.T;                                     // the items a day needs before its practice counts (learners.mjs ASSUME)
  S.feat = 0.7 + 0.6 * tr.next();                                        // how much of the engine's average feature costs this player pays
  S.trace = -6 - 4 * g + 3 * gauss(tr);                                  // Trace: the ceiling (dB) this player finishes half the boards at
  return S;
}
// what the engine assumes of a trial beyond its dials (quieter target, lead), at this player's own factor, in the listener's noise term
function listen(E, lr, S, spec, r) {
  const f = lr.featuresOf(spec), db = lr.featDb(spec.ex, spec.setting.dials, { levelRank: f.levelRank, tmrDb: f.tmrDb, leadDb: f.leadDb });
  spec.meta.itemNoise = 2 * S.feat * db + gauss(r);
  const m = spec.meta;
  if (m.catch || !(spec.audio && spec.audio.changes)) return null;
  if (m.near === undefined) E.scene.near(spec, null);
  return spec.question.slots.map((sl, i) => (m.near && m.near[i] ? -0.5 : 0));
}

// ---- the time a trial takes on screen (js/ui/trialview.js, trialcue.js, listen.js: cue 1 s when new, words 1 s before a
// replay, 2–5 s to read after a right answer; assumed: 0.4 s to get the sound, 1.2 + 0.9 s a tapped question, 2 + 3 s typed)
const AUTO = { strange: 1 };                                             // replays also after a right answer
function trialTime(spec, res, isNew, next) {                             // next: seconds from a fully right answer to the next trial (undefined: the app's reading time)
  const a = spec.audio || {}, slots = (spec.question.slots || []).length, w = String((spec.feedback && spec.feedback.text) || '').split(/\s+/).filter(Boolean).length;
  const dur = +a.dur || 3, typed = res.mode === 'type', reps = (spec.feedback && spec.feedback.replays) || [], rd = reps[0] && reps[0].audio && +reps[0].audio.dur || dur;
  const t = { sound: 0.4 + (isNew ? 1 : 0) + dur, answer: (spec.question.delayMs || 0) / 1000 + (typed ? 2 + 3 * slots : 1.2 + 0.9 * slots), feedback: 0 };
  const right = (AUTO[spec.ex] ? 1 + rd : 0), miss = 1 + rd * (spec.ex === 'repair' ? 2 : 1) + 1.5, read = Math.max(2, Math.min(5, 1.2 + 0.22 * (w + 1)));
  t.feedback = res.correct ? right + (next === undefined ? read : next) : miss; t.today = res.correct ? right + read : miss; t.fast = res.correct ? right + 0.9 : miss;
  if (spec.ex === 'seek') { t.sound = 15; t.answer = 12; t.feedback = t.today = t.fast = 4; }
  return t;
}

/** A finer ladder for the variants: a rung at every step the build delivers (each level of an ordinal dial, 1.5 dB on Crowd's loudness gap, 3 dB on the noise dials). */
export function fineLadders(ES) {
  const E = ES.engine, seen = {}, out = [];
  ES.game.milestones.all().concat([{ ex: 'voices', dial: 'length' }]).forEach((r0) => {
    const key = r0.ex + '.' + r0.dial; if (seen[key]) return; seen[key] = 1;
    const d = E.dialDef(r0.ex, r0.dial), hard = E.limits.hardAny(r0.ex, r0.dial), top = hard === null ? (d.dir > 0 ? d.max : d.min) : hard, st = d.kind === 'ord' ? 1 : key === 'crowd.tmr' ? 1.5 : 3;
    let at = d.dir > 0 ? d.min : d.max; at = d.kind === 'ord' ? at + d.dir : d.dir * (Math.floor(d.dir * at / st) + 1) * st;
    for (; d.dir * (at - top) <= 1e-9; at += d.dir * st) out.push({ id: key + '@' + at, ex: r0.ex, dial: r0.dial, at, name: key + '@' + at, text: '' });
  });
  return out;
}

/** One player: o = {kind, li, seed, learn, days, week (7 or 3 days), minutes, game, arm: {schedule, amount}}. Plain numbers. */
export function simPlayer(ES, o) {
  const E = ES.engine, G = ES.game, K = G.core, MK = G.marks, R = G.record, T = E.items.seek.trace, S = makePlayer(ES, o), seed = o.seed + ':' + o.li, mode = o.mode || 'edge';
  if (o.headphones !== undefined) S.headphones = o.headphones;
  let now = DAY0;
  const lr = E.learner.create(null, () => now);
  lr.state.seed = seed;
  E.learner = lr; K.setLearner(lr); K.now = () => now; K.setTested(null);
  if (G.cast) G.cast._reset(); if (G.recap) G.recap._reset(); if (G.composure) G.composure._reset();
  const db = { profile: { settings: { headphones: !!S.headphones, mode } }, log: { sessions: [] }, trials: { rows: [] }, game: G.migrate.blank(), pressure: null, wild: null, learner: lr.state };
  ES.core.store = { peek: (k) => (db[k] === undefined ? null : db[k]), get: (k) => db[k], set: () => true, update: (k, fn) => { fn(db[k] || (db[k] = {})); return true; } };
  if (o.arm) lr.state.assign = { schedule: o.arm.schedule || 'blocked-first', amount: o.arm.amount || 40, at: now };
  const out = { kind: o.kind, li: o.li, learn: o.learn, week: o.week, minutes: o.minutes, hp: !!S.headphones, sets: [], sess: [], opens: {}, snaps: {}, days: {}, foci: {}, evid: {} };
  // variants of the marks' parameters scored on the same training (their own game records), after the shipped rules
  const P0 = Object.assign({}, MK.P), W0 = Object.assign({}, G.window.P), vars = (o.variants || []).map((v) => ({ name: v.name, P: v.P || {}, W: v.W || null, fine: !!v.fine, rec: G.migrate.blank() }));
  if (vars.length) out.v = Object.fromEntries(vars.map((v) => [v.name, { days: {}, news: [] }]));
  const under = (v, fn) => {
    const g = db.game, said = G.recap._firstsSaid, was = Object.keys(said), on = G.window.onSet;
    Object.assign(MK.P, P0, v.P); db.game = v.rec; if (v.fine) G.milestones.all = () => fineL; was.forEach((k) => delete said[k]);
    if (v.W) Object.assign(G.window.P, v.W); else G.window.onSet = (r, ex) => { r.gbuf = r.gbuf || {}; r.west = r.west || {}; r.gbuf[ex] = g.gbuf[ex]; r.west[ex] = g.west[ex]; return r.west[ex]; };   // the same window as the shipped rules
    try { return fn(); } finally {
      db.game = g; G.window.onSet = on; G.milestones.all = ladder0; Object.keys(MK.P).forEach((k) => { if (!(k in P0)) delete MK.P[k]; }); Object.assign(MK.P, P0); Object.assign(G.window.P, W0);
      Object.keys(said).forEach((k) => delete said[k]); was.forEach((k) => { said[k] = 1; });
    }
  };
  const opened = (what, day, s) => { if (!out.opens[what]) out.opens[what] = [day, s]; };
  let sn = 0, tn = 0;
  const exN = {}, exSets = {}, exSec = {}, exTrain = {}, snapDays = [0, 2, 6, 13, 20, 27, 41, 55, 83];

  // the truth of a held rung, mastery or encore (as tests/unit/game-simlib.mjs)
  const ladder0 = G.milestones.all, fineL = fineLadders(ES), rungAt = {}; ladder0().concat(fineL).forEach((rg) => { rungAt[rg.id] = rg; });
  const trueBest = (ex, id, t) => { const d = E.dialDef(ex, id); let b = null; for (const ck of [ex, ex + '@hp']) { const x = lr.state.dials[ck + '.' + id]; if (!x || !(x.n >= MK.P.minN)) continue; const th = trueTheta(S, ex, ck, d, t); if (b === null || d.dir * (th - b) > 0) b = th; } return b; };
  const one = (d) => (d.kind === 'ord' ? 1 : 1.5);                        // a step: one level, or 1.5 dB on a dB dial
  const missVenue = (cond, t) => {
    const c = E.learner.create(null, () => t); c.state.dials = JSON.parse(JSON.stringify(lr.state.dials));
    for (const ex of Object.keys(E.dials)) for (const ck of [ex, ex + '@hp']) for (const d of E.dials[ex]) c.state.dials[ck + '.' + d.id] = { m: trueTheta(S, ex, ck, d, t), s: 1e-3, n: 999, at: t };
    K.setLearner(c);
    try { const e = G.venues.condEarshot(cond), d = E.dialDef(cond.ex, cond.dial); return e && typeof e.u0 === 'number' && typeof e.top === 'number' ? Math.min(99, (d.dir * e.top - e.u0) / one(d)) : 99; } finally { K.setLearner(lr); }
  };
  /** How far a counted rung lies beyond the player's true threshold, in steps (≤ 0: supported). */
  const miss = (m, t) => {
    if (m.kind === 'rung') { const rg = rungAt[m.rung], d = rg && E.dialDef(rg.ex, rg.dial), b = rg ? trueBest(rg.ex, rg.dial, t) : null; return !d || b === null ? 99 : d.dir * (rg.at - b) / one(d); }
    if (m.kind === 'venue') return missVenue(G.data.venue(m.venue).head, t);
    if (m.kind === 'encore') { const c = G.recap.encoreCond(m.venue); return c ? missVenue(c, t) : 99; }
    return 0;                                                             // Trace ceilings are boards finished
  };
  const snap = (day) => {                                                  // each dial's estimate against the truth, in logits (+: played too easy)
    const t = now, s = {};
    for (const ex of E.exercises) {
      const ck = lr.ctxKey(ex, S.headphones);
      E.dials[ex].forEach((d) => {
        if (d.live) return;
        const p = lr.post(ex, d, ck), hard = E.limits.hardAny(ex, d.id), top = hard === null ? (d.dir > 0 ? d.max : d.min) : hard, easy = d.dir > 0 ? d.min : d.max;
        const cl = (x) => (d.dir * (x - top) > 0 ? top : d.dir * (x - easy) < 0 ? easy : x), th = trueTheta(S, ex, ck, d, t);
        s[ex + '.' + d.id] = [r2(d.slope * d.dir * (cl(th) - cl(p.m))), Math.round(p.n), r2(d.dir * (p.m - d.prior.m) / d.prior.s)];
      });
    }
    out.snaps[day + 1] = s;
  };
  // the lowest accuracy Edge's plan can reach for this player if it knew the thresholds: above EDGE_HI the exercise has no edge for them
  const reach = () => {
    const c = E.learner.create(null, () => now), o2 = {};
    for (const ex of E.exercises) {
      const ck = lr.ctxKey(ex, S.headphones), fams = E.dialMeta[ex].families ? E.dials[ex].filter((d) => d.family && !d.live).map((d) => d.family) : [undefined], ps = [];
      E.dials[ex].forEach((d) => { c.state.dials[ck + '.' + d.id] = { m: trueTheta(S, ex, ck, d, now), s: 1e-3, n: 999, at: now }; });
      fams.forEach((fam) => {
        const act = c.active(ex, { ctxKey: ck, family: fam, live: [] }), zs = c.zStar(ex, ck);
        act.forEach((d) => { const dl = {}; act.forEach((x) => { dl[x.id] = E.controller.comfortOf(c, ex, ck, x, zs); }); dl[d.id] = E.controller.hardOf(ex, d, dl); ps.push(E.controller.pAt(c, ex, ck, act, dl, zs)); });
      });
      o2[ex] = r2(fams.length > 1 ? ps.sort((a, b) => a - b)[Math.floor(ps.length / 2)] : Math.min(...ps));
    }
    return o2;
  };
  out.reach = reach();
  const watch = (day, ex) => {                                             // what has opened
    const st = lr.state, s = sn;
    Object.keys(st.stage || {}).forEach((k) => { const v = st.stage[k]; if (v.s !== 'blocked') opened('stage ' + k + ' ' + v.s, day, s); });
    Object.keys(st.live || {}).forEach((ck) => Object.keys(st.live[ck]).forEach((k) => opened('live ' + ck + ' ' + k, day, s)));
    Object.keys(st.scn || {}).forEach((ck) => { Object.keys(st.scn[ck].k || {}).forEach((k) => opened('change ' + ck + ' ' + k, day, s)); if (st.scn[ck].sw && st.scn[ck].sw.l > 1) opened('switches ' + ck + ' ' + st.scn[ck].sw.l, day, s); });
    Object.keys(st.fmt || {}).forEach((ck) => { if (st.fmt[ck].s > 0) opened('format ' + ck + ' ' + E.answers.STEPS[ck.split('@')[0]][st.fmt[ck].s], day, s); });
    if ((st.breadth[ex] || 0.2) >= 0.4) opened('breadth 0.4 ' + ex, day, s);
    ['crowd', 'far'].forEach((f) => { if (E.events.ready(lr, f).ok) opened('surprises ' + f, day, s); });
    if (E.answers.firstWeekOver(lr, now)) opened('first week over', day, s);
    if (E.wild.stormy(lr, ex, lr.ctxKey(ex, S.headphones))) opened('storm ' + ex, day, s);
  };

  for (let day = 0; day < o.days; day++) {
    now = Math.max(now + 3600000, DAY0 + day * DAY);
    newDay(S, 'd' + day, now);
    if (o.week === 3 ? [0, 2, 4].indexOf(day % 7) < 0 : o.week < 7 && day % 7 >= o.week) { endDay(day); continue; }
    sn++;
    const sid = 's' + sn, start = now, dayOff = 0.12 * gauss(ES.core.rng(seed + ':day:' + day));
    const lvHome = MK.level(db.game, now), plan = E.planner.session({ learner: lr, log: db.log, now, mode, minutes: o.minutes, headphones: S.headphones, available: o.only || undefined, rng: ES.core.rng(seed + ':plan:' + sn) });
    const sess = { id: sid, start: now, end: now, mode, sets: [], answered: 0 }, ex0 = new Set(plan.sets.filter((x) => !x.check).map((x) => x.exId));
    const so = { s: sn, day, home: lvHome.measuring ? -1 : lvHome.level, nEx: ex0.size, ex: [...ex0], t: { sound: 0, answer: 0, feedback: 0, listen: 0, check: 0, between: 8, tutorial: 0 }, news: {}, up: 0, n: 0 };
    plan.sets.forEach((st, idx) => {
      const ex = st.exId, ck = lr.ctxKey(ex, S.headphones), mix = ex === 'seek' && !st.hint && !st.check && st.kind !== 'overnight' && st.kind !== 'fresh';
      const rec = { ex, day, s: sn, k: (exSets[ex] = (exSets[ex] || 0) + 1), n0: exN[ex] || 0, sec0: exSec[ex] || 0, kind: st.check ? 'check' : st.kind, n: 0, warm: 0, anch: 0, over: 0, rev: 0, aside: 0, ev: 0, eN: 0, eP: 0, eOk: 0, all: 0, l85: 0, l90: 0, e85: 0, e90: 0, h60: 0, e60: 0, foc: {}, sat: 0, cap: 0 };
      if (exSets[ex] === 1) { so.t.tutorial += 75; opened('exercise ' + ex, day, sn); }
      const sc = E.flow.start(ex, { mode, learner: lr, seed: sid + seed + ':' + idx, headphones: S.headphones, kind: st.kind, hint: st.hint, avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: mix ? 2 : st.trials,
        role: st.role, check: st.check === true ? true : undefined, listen: st.listen === false ? false : undefined, packs: st.packs });
      const results = [], rows = [];
      let tt = 0, prevCond = null, fin = 0, spec;
      const put = (sp, res, level) => {
        const s = sp.setting, rr = { correct: !!res.correct, prop: +res.prop || 0, intrusions: res.intrusions | 0, focus: s.focus || '', level, slots: sp.question.slots.length };
        if (res.aside) rr.aside = true; if (res.isCatch) rr.notThere = true; if (sp.meta.memoryPossible === true) rr.memoryPossible = true;
        results.push(rr); rows.push([now, ex, rr.focus, level, rr.correct ? 1 : 0, rr.prop]);
        if (o.game !== false) R.onTrial({ trial: sp, result: res, set: idx, index: results.length - 1, demo: false });
      };
      if (mix) {                                                           // four Trace boards first (js/ex/seek.js); modelled finishes
        const br = ES.core.rng(seed + ':trace:' + sn + ':' + idx);
        for (let b = 0; b < st.trials - 2; b++) {
          const ts = T.load(lr), yard = T.isYard(ts.n), ceil = yard ? 6 : ts.ceil, ok = br.next() < 0.95 / (1 + Math.exp(-0.6 * (ceil - S.trace)));
          const bd = { id: 't' + sn + idx + b, seed: 't', practice: false, yard, eased: ts.ease > 0, ceil, corners: ts.k, cue: 'level', path: { len: 20 }, live: null, voice: null };
          const a = T.after(ts, bd, { finished: ok, err: ok ? 0.6 : 1.5, ms: 35000 }, now);
          T.save(lr, a.st); E.dose.note(lr, 'seek', 's', 1);
          now += 45000; tt += 45; so.t.sound += 38; so.t.feedback += 7; if (ok) fin++;
          put(T.spec(bd), { correct: ok, prop: ok ? 1 : 0, slots: [{ correct: ok }] }, ceil);
          rec.n++;
        }
      }
      while ((!mix || rec.n < st.trials) && (spec = E.flow.next(sc))) {
        S.rng = ES.core.rng(seed + ':a:' + tn++);
        const s = spec.setting, m = spec.meta, off = listen(E, lr, S, spec, S.rng), before = m.catch ? null : pTrue(S, spec, dayOff), { response } = respond(S, spec, dayOff, off);
        const cid = s.cond ? s.cond.id : null, ans = E.flow.answer(sc, spec, response), res = ans.result, t = trialTime(spec, res, cid !== prevCond, o.next);
        if (!st.check) { const q = (out.sec = out.sec || {})[ex] = (out.sec[ex] || [0, 0, 0, 0, 0]); q[0]++; q[1] += t.sound; q[2] += t.answer; q[3] += t.today; q[4] += t.fast; }
        prevCond = cid;
        const sec = t.sound + t.answer + t.feedback; now += sec * 1000; tt += sec;
        if (st.check) so.t.check += sec; else { so.t.sound += t.sound; so.t.answer += t.answer; so.t.feedback += t.feedback; }
        put(spec, res, typeof s.dials[s.focus] === 'number' ? s.dials[s.focus] : null);
        rec.n++; so.n++;
        const upd = ans.update && ans.update.updated ? ans.update.updated : [];
        if (upd.length) { rec.ev++; upd.forEach((id) => { const k = ex + '.' + id; out.evid[k] = (out.evid[k] || 0) + 1; }); }
        if (before === null) { rec.aside++; continue; }
        rec.all += before; if (before < 0.6) rec.h60++; if (before > 0.85) rec.l85++; if (before > 0.9) rec.l90++;
        const cat = s.warmup ? 'warm' : m.decision.overnight ? 'over' : s.anchor ? 'anch' : s.review ? 'rev' : 'edge';
        if (m.family) opened('family ' + m.family, day, sn);
        if (s.warmup && s.warmupReason) rec.wn = (rec.wn || 0) + 1;
        if (cat !== 'edge') { rec[cat]++; } else {
          rec.eN++; rec.eP += before; rec.eOk += res.prop; if (before < 0.6) rec.e60++; if (before > 0.85) rec.e85++; if (before > 0.9) rec.e90++;
          rec.foc[s.focus] = (rec.foc[s.focus] || 0) + 1; const kf = ex + '.' + s.focus; out.foci[kf] = (out.foci[kf] || 0) + 1;
          if (m.decision.saturated) rec.sat++; if (m.decision.capped) rec.cap++;
        }
        if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, ex, blk.n); E.flow.heard(sc, blk, blk.n); const ls = 2.2 + blk.items.reduce((a, it) => a + 1 + (+(it.audio && it.audio.dur) || 3), 0); now += ls * 1000; tt += ls; so.t.listen += ls; rec.heard = (rec.heard || 0) + blk.n; } }
      }
      const entry = E.flow.end(sc);
      const scored = results.filter((x) => !x.aside && !x.notThere);
      entry.n = scored.length; entry.correct = scored.filter((x) => x.correct).length; if (st.kind && st.kind !== 'normal') entry.kind = st.kind;
      if (mix) entry.trace = { b: st.trials - 2, f: fin };
      rec.fmt = sc.answer ? sc.answer.mode === 'type' ? 'type' : sc.answer.n === 6 ? 'six' : 'tap' : 'tap';
      rec.push = sc.set.sched ? sc.set.sched.push : null;
      exN[ex] = rec.n0 + rec.n; exSec[ex] = rec.sec0 + tt; rec.sec = Math.round(tt); rec.all = r3(rec.all); rec.eP = r3(rec.eP);
      out.sets.push(rec);
      if (!st.check) {                                                     // the reading after an exercise's first sets: [estimate, its SD, updates, truth]
        const k = exTrain[ex] = (exTrain[ex] || 0) + 1;
        if (k <= 3) { const rd = ((out.read = out.read || {})[ex] = out.read[ex] || {})[k] = {}; E.dials[ex].forEach((d) => { if (d.live) return; const p = lr.post(ex, d, ck); rd[d.id] = [r3(p.m), r3(p.s), r2(p.n), r3(trueTheta(S, ex, ck, d, now))]; }); }
      }
      now += 10000; so.t.between += 10;
      if (o.game !== false) {
        const pend = Object.assign({}, R._pendingRows());
        news(so, R.settle({ set: entry, index: idx, session: sid, results }, { now, plan: st }));
        if (vars.length) variantsAfter(entry, ex, results, pend[ex] || []);
      }
      rows.forEach((x) => db.trials.rows.push(x)); if (db.trials.rows.length > 3000) db.trials.rows.splice(0, db.trials.rows.length - 3000);
      sess.sets.push(entry); sess.end = now; sess.answered += results.length;
      db.log.sessions = db.log.sessions.filter((x) => x.id !== sid).concat([sess]);
      { const pr = E.plateau.check(ex, { log: db.log, headphones: S.headphones, now }); if (pr && !so.plat) { E.plateau.apply(ex, pr, { log: db.log }); so.plat = ex + ':' + pr.breaker.kind; } }
      watch(day, ex);
    });
    if (!out.arm) out.arm = { schedule: lr.state.assign.schedule, amount: lr.state.assign.amount };
    so.sec = Math.round((now - start) / 1000); Object.keys(so.t).forEach((k) => { so.t[k] = Math.round(so.t[k]); });
    out.sess.push(so);
    endDay(day);
  }
  /* The parts of settle that depend on the marks' rules, per variant: measuring, bests, rungs, masteries (venues open by the
     learner's estimates alone, so they are the shipped record's; a venue's earshot is read once per set and bound). */
  /** With finer ladders: every rung easier than a counted one of the same dial counts too. */
  function easier(r, ex, f) {
    const top = {}; Object.keys(r.marks).forEach((id) => { const m = r.marks[id]; if (m.kind !== 'rung' || !m.c || m.ex !== ex) return; const d = E.dialDef(ex, m.dial), h = d.dir * rungAt[m.rung].at; if (!(top[m.dial] >= h)) top[m.dial] = h; });
    fineL.forEach((rg) => { if (rg.ex !== ex || top[rg.dial] === undefined || E.dialDef(ex, rg.dial).dir * rg.at > top[rg.dial]) return; const m = r.marks['r:' + rg.id]; if (m && m.c) return; r.marks['r:' + rg.id] = { kind: 'rung', ex, dial: rg.dial, rung: rg.id, p: [], n: 0, at: now, c: now }; f.push(1); });
  }
  function variantsAfter(entry, ex, results, rows) {
    const base = db.game, seen = {}, ce = G.venues.condEarshot, ck = entry.ctxKey || lr.ctxKey(ex, S.headphones), day = K.sitDay(now, entry);
    vars.forEach((v) => under(v, () => {
      const r = db.game, n = out.v[v.name].news; r.venues = base.venues;
      if (!n.length || n[n.length - 1].s !== sn) n.push({ s: sn, day: Math.round((now - DAY0) / DAY - 0.5), news: {} });
      const q = n[n.length - 1].news, add = (k, x) => { if (x) q[k] = (q[k] || 0) + x; }, ms = MK.measuring(r, ex, now), ns = MK.noteSet(r, ex, ck, now);
      add('pb', MK.bests(r, entry, ex, ck, now).length);
      if (v.W) G.window.onSet(r, ex, rows, now); else { r.west = base.west; r.gbuf = base.gbuf; }      // the same window: the shipped record has just read it
      G.venues.condEarshot = (c, op) => { const key = (v.W ? v.name : '') + '|' + c.dial + JSON.stringify(c.pin) + '|' + (op && op.z); if (!(key in seen)) seen[key] = ce(c, op); return seen[key]; };
      K.useWindow(r.west[ex] ? r.west[ex].d : {});
      try { const f = G.recap.venueMarks(r, { ex, ck, now, day, measuring: ms.on, venue: null }).concat(MK.check(r, ex, ck, now, null, { results, day })); if (v.fine) easier(r, ex, f); add(ns.startDone ? 'weekRungs' : 'rungs', f.length); }
      finally { K.useWindow(null); G.venues.condEarshot = ce; }
    }));
  }
  function news(so, nw) {
    const add = (k, n) => { if (n) so.news[k] = (so.news[k] || 0) + n; };
    add('pb', nw.pbs.length); add('venueBest', nw.venueBest.length); add('opened', nw.opened.length); add('rungs', nw.marks.length); add('firsts', nw.firsts.length); add('miles', nw.milestones.length);
    add('weekRungs', nw.started ? nw.started.marks : 0); add('up', nw.lines.filter((l) => l.kind === 'up').length); add('cast', nw.lines.filter((l) => l.kind === 'cast').length);
    nw.opened.forEach((v) => opened('venue ' + v.id, so.day, so.s));
    if (nw.level) so.up += nw.level.to - nw.level.from;
    if (nw.measuring) add('measuring', 1);
  }
  function endDay(day) {
    if (snapDays.indexOf(day) >= 0) snap(day);
    if (day + 1 === 28 || day + 1 === o.days) {                            // true gain so far, logits a dial, per exercise
      out.gain = out.gain || {}; const g = out.gain[day + 1] = {};
      E.exercises.forEach((ex) => { const ck = lr.ctxKey(ex, S.headphones), ds = E.dials[ex].filter((d) => !d.live); g[ex] = r3(ds.reduce((a, d) => a + d.slope * d.dir * (trueTheta(S, ex, ck, d, now) - S.dials[ck + '.' + d.id].th0), 0) / ds.length); });
    }
    if (mode === 'path' && [7, 14, 28, 56].indexOf(day + 1) >= 0) { out.path = out.path || {}; const q = out.path[day + 1] = {}; Object.keys(lr.state.path).forEach((ex) => { q[ex] = [lr.state.path[ex].best, E.path.steps(ex).length]; }); }
    if (o.game === false) return;
    out.days[day + 1] = state(day);
    vars.forEach((v) => { out.v[v.name].days[day + 1] = under(v, () => state(day)); });
  }
  function state(day) {
    const t = DAY0 + (day + 1) * DAY - 1, lv = MK.level(db.game, t), d = { lv: lv.measuring ? -1 : lv.level };
    if ([3, 7, 8, 14, 15, 28, 30, 42, 56, 60, 84].indexOf(day + 1) >= 0) {
      const ms = db.game.marks || {}, held = Object.keys(ms).filter((id) => MK.counted(ms[id])), gap = held.map((id) => miss(ms[id], t)), by = {};
      held.forEach((id) => { const e = ms[id].ex || '?'; by[e] = (by[e] || 0) + 1; });
      d.held = held.length; d.bad = gap.filter((x) => x > 1e-9).length; d.bad1 = gap.filter((x) => x > 1).length; d.by = by; d.badIds = held.filter((id, i) => gap[i] > 1e-9).map((id, i) => id);
      d.open1 = Object.keys(ms).filter((id) => !ms[id].c && ms[id].p && ms[id].p.length).length;
      d.venues = G.data.VENUES.filter((v) => !v.opens || ((db.game.venues || {})[v.id] || {}).open).length;
    }
    return d;
  }
  K.setLearner(null);
  return JSON.parse(JSON.stringify(out));
}

// ---- levers: one change each, applied to the source text at load: name → {what, patches: [[file, from, to], …]}
const CT = 'js/engine/controller.js', LN = 'js/engine/learner.js', PL = 'js/engine/planner.js', DS = 'js/engine/dose.js', ST = 'js/engine/stage.js', FL = 'js/engine/flow.js', AN = 'js/engine/answers.js';
const FAR = '(1 + 0.25 * daysSince(lr, ex, now))';
export const LEVERS = {
  // how often an exercise comes back
  amt40: { what: 'the day’s amount is 40 for everyone (no 80-trial arm)', patches: [[DS, 'amount: [40, 80] }', 'amount: [40, 40] }']] },
  edge40: { what: 'the day’s main exercise gets 40 answers like the others (60 today)', patches: [[DS, 'edge: 60, other: 40', 'edge: 40, other: 40']] },
  realsec: { what: 'the planner counts the seconds a trial takes when the next voice starts 0.9 s after a right answer (Crowd 9.6, Far 13.2, Strange 11.5, Repair 8.9, Echo 11.6, Conversation 22.9, Voices 7.6, Seek 40)', patches: [['js/engine/dials.js', "setTrials: 24, secPerTrial: 7 }", "setTrials: 24, secPerTrial: 9.6 }"], ['js/engine/dials.js', "primary: 'noise', setTrials: 20, secPerTrial: 9 }", "primary: 'noise', setTrials: 20, secPerTrial: 13.2 }"],
    ['js/engine/dials.js', "families: true, setTrials: 20, secPerTrial: 9 }", "families: true, setTrials: 20, secPerTrial: 11.5 }"], ['js/engine/dials.js', "primary: null, setTrials: 22, secPerTrial: 8 }", "primary: null, setTrials: 22, secPerTrial: 8.9 }"], ['js/engine/dials.js', "setTrials: 10, secPerTrial: 18 }", "setTrials: 10, secPerTrial: 11.6 }"],
    ['js/engine/dials.js', "setTrials: 6, secPerTrial: 45 }", "setTrials: 6, secPerTrial: 40 }"], ['js/engine/dials.js', "primary: 'snr', setTrials: 22, secPerTrial: 8,", "primary: 'snr', setTrials: 22, secPerTrial: 7.6,"], ['js/engine/items/conversation.js', 'setTrials: 10, secPerTrial: 20,', 'setTrials: 10, secPerTrial: 22.9,']] },
  longest: { what: 'the draw leans harder on what has waited longest: 1 + (days / 3)² instead of 1 + days / 4', patches: [[PL, FAR, '(1 + Math.pow(daysSince(lr, ex, now) / 3, 2))'], [PL, FAR, '(1 + Math.pow(daysSince(lr, ex, now) / 3, 2))']] },
  // how fast an estimate finds the player
  share: { what: 'a dial without data starts from the player’s standing on the dials already measured (0.7 of it, shrunk)', patches: [[LN, 'function post(ex, d, ck) {',
    `function shared() {
      var st = self.state.dials, sw = 0, sz = 0;
      Object.keys(st).forEach(function (k) { var i = k.lastIndexOf('.'), dd = dialDef(baseEx(k.slice(0, i)), k.slice(i + 1)), r = st[k]; if (!dd || dd.live || !(r.n >= 8)) return;
        var w = Math.max(0, 1 - r.s * r.s / (dd.prior.s * dd.prior.s)); sw += w; sz += w * clamp(dd.dir * (r.m - dd.prior.m) / dd.prior.s, -2.5, 2.5); });
      return sw > 0 ? 0.7 * sz / (sw + 1) : 0;
    }
    function post(ex, d, ck) {`], [LN, 'if (!r) return { m: pr.m, s: pr.s, n: 0, at: 0, prior: true };', 'if (!r) return { m: pr.m + (d.live ? 0 : d.dir * pr.s * shared()), s: pr.s, n: 0, at: 0, prior: true };']] },
  quick: { what: 'when the last ten edge answers of an exercise are far off the plan (one-sided 5 %), its estimates move in bigger steps', patches: [[LN, 'var dr = d.drift * (M().driftScale || 1);',
    `var dr = d.drift * (M().driftScale || 1), l10 = (st.edge[ex] || []).slice(-10);
        if (l10.length === 10 && Math.abs(l10.reduce(function (a, v) { return a + v; }, 0) / 10 - md.target) > 1.64 * Math.sqrt(0.2016 / (10 * keff))) dr = Math.max(dr, 0.35 * d.prior.s);`]] },
  drift: { what: 'every estimate stays twice as ready to move (drift scale 3 instead of 1.5)', patches: [['js/engine/dials.js', 'driftScale: 1.5,', 'driftScale: 3,']] },
  spill: { what: 'when an answer moves the pushed dial, the exercise’s other measured dials move with it by 0.3 of the change (in logits)', patches: [[LN, 'st.dials[key(ck, d.id)] = r;',
    'st.dials[key(ck, d.id)] = r; if (!d.live) { var dz = 0.3 * d.dir * d.slope * (r.m - posts[j].m); E.dials[ex].forEach(function (o) { var ro = o.live || o.id === d.id ? null : st.dials[key(ck, o.id)]; if (ro) ro.m = Math.round(clamp(ro.m + o.dir * dz / o.slope, o.min - 4, o.max + 4) * 1000) / 1000; }); }']] },
  first: { what: 'big steps until the first miss: while every edge answer of an exercise has been right, its estimates keep a wide spread', patches: [[LN, 'var dr = d.drift * (M().driftScale || 1);',
    'var e0 = st.edge[ex] || [], dr = d.drift * (M().driftScale || 1); if (e0.length < 20 && e0.every(function (v) { return v >= 1; })) dr = Math.max(dr, 0.7 * d.prior.s);']] },
  short: { what: 'a set’s warm-ups follow its length: none below 8 trials, one below 16, two from there (two always today)', patches: [[CT, "var setWarm = set.kind === 'fresh' ? 3 : 2;", "var setWarm = Math.min(set.kind === 'fresh' ? 3 : 2, set.n0 ? Math.floor(set.n0 / 8) : 9);"], [FL, 'set: { __flow: true, i: 0,', 'set: { __flow: true, n0: opts.trials || meta.setTrials || 20, i: 0,']] },
  nocap: { what: 'no cap at the average level for held steps on an exercise’s first two days', patches: [[CT, '!S.isLive(chosen.d) && earlyDays(lr, ex)', '!S.isLive(chosen.d) && false']] },
  capown: { what: 'on an exercise’s first two days a held step stops at the average level or at the player’s own estimate, whichever is harder', patches: [[CT, 'var capL = Math.max(chosen.d.min, Math.floor(chosen.d.prior.m));', 'var capL = Math.max(chosen.d.min, Math.floor(Math.max(chosen.d.prior.m, lr.post(ex, chosen.d, ck).m)));']] },
  heldup: { what: 'a held step also goes up inside a set: after six edge trials in a row without a miss', patches: [[CT, 'run.left--; run.n++;',
    'if (run.level !== null && run.len >= 99 && !run.review && Array.isArray(run.res) && run.res.length >= 6 && run.res.slice(-6).every(Boolean)) { var ru = E.dialDef(ex, run.dial), rt = hardOf(ex, ru, comfort); if (run.level < rt) { run.level++; run.res = []; } }\n    run.left--; run.n++;']] },
  stack: { what: 'when the pushed dial is at its hardest step and the plan is still easy, the other free dials go up past comfort, the easiest first', patches: [[CT, '    // difficulty or variety, never both: a set that widened keeps each edge level at most where it started',
    `    if (out.saturated && !out.capped && out.p > target + 0.02) {
      var more = act.filter(function (x) { return x !== d && x.id !== out.primary && pins[x.id] === undefined && !S.isLive(x) && !x.family; }), gd = 0;
      while (out.p > target + 0.02 && more.length && gd++ < 24) {
        var bx = null, bc = -1; more.forEach(function (x) { var c0 = comp(lr, ex, x, dials[x.id], ck, zs); if (c0 > bc) { bc = c0; bx = x; } });
        var old = dials[bx.id], hd = hardOf(ex, bx, dials), nx = bx.kind === 'ord' ? old + 1 : lr.snap(bx, old + bx.dir * bx.step * 2);
        if (bx.dir * (old - hd) >= -1e-9 || bx.dir * (nx - hd) > 1e-9) { more.splice(more.indexOf(bx), 1); continue; }
        dials[bx.id] = nx; var p2 = pAt(lr, ex, ck, act, dials, zs);
        if (p2 < target - 0.02) { dials[bx.id] = old; more.splice(more.indexOf(bx), 1); } else out.p = p2;
      }
    }
    // difficulty or variety, never both: a set that widened keeps each edge level at most where it started`]] },
  voices3: { what: 'Crowd may play three other voices while places switch (two at most since 1.2)', patches: [['js/engine/scene.js', 'SW_TALKERS: 1', 'SW_TALKERS: 2']] },
  hpfree: { what: 'Crowd with headphones is not held on the spatial dial', patches: [[ST, "if (ck.indexOf('@hp') > 0 && rec.s === 'blocked' && !variety", "if (false && ck.indexOf('@hp') > 0 && rec.s === 'blocked' && !variety"]] },
  // what opens
  items: { what: 'the stage gates count items, as the day’s amount does (Echo, Conversation 2, Seek 3 a trial)', patches: [[ST, 'if (!stormT) { r.dn++; r.n++; }', 'if (!stormT) { r.dn += (E.dose.UNIT[ex] || 1); r.n++; }']] },
  again: { what: 'a conversation counts as new again once 90 others were heard since (today: never again)', patches: [['js/engine/items/conversation-pick.js', 'if (rec.k[Cm.itemHash(itemKey(e))] !== undefined) return true;', 'var old = function (h) { return !(rec.k[h] !== undefined && rec.n - rec.k[h] < 90); }; if (!old(Cm.itemHash(itemKey(e)))) return true;'],
    ['js/engine/items/conversation-pick.js', 'return e.vers.some(function (v) { return rec.k[Cm.itemHash(norm(transcript(e, v.s, v.c)))] !== undefined; });', 'return e.vers.some(function (v) { return !old(Cm.itemHash(norm(transcript(e, v.s, v.c)))); });'],
    ['js/engine/items/conversation.js', '(P().heard(ctx, e) || !!(pick.cursor && pick.cursor.pass >= 1))', 'P().heard(ctx, e)']] },
  gate1: { what: 'each stage opens after one training day instead of two', patches: [[ST, 'var GATE = { days: 2,', 'var GATE = { days: 1,']] },
  open3: { what: 'changes, live voices and answer formats may enter after 3 days instead of 7', patches: [[ST, 'liveDays: 7', 'liveDays: 3'], [AN, 'firstWeekDays: 7', 'firstWeekDays: 3']] },
  broad: { what: 'variety widens by 0.2 a training day instead of 0.1', patches: [[ST, 'breadthStep: 0.1', 'breadthStep: 0.2']] },
  fams: { what: 'Strange may rotate three voice families from the start (two at first today, one more per 0.2 of variety)', patches: [[CT, 'var nRot = Math.max(1, Math.round(1 + breadth * (order.length - 1)));', 'var nRot = Math.max(3, Math.round(1 + breadth * (order.length - 1)));']] }
};

// ---- summary
export const med = (a) => { const b = a.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
/** The first set from which an exercise is played at the player's edge (it and the next one together): {trials, day}, Infinity when never. */
export function atEdge(p, ex, lo = EDGE_LO, hi = EDGE_HI) {
  const a = p.sets.filter((x) => x.ex === ex && x.eN >= (ex === 'seek' ? 1 : 3));   // a Seek set holds two scenes
  for (let i = 0; i < a.length; i++) { const w = a.slice(i, i + 2), q = w.reduce((t, x) => t + x.eP, 0) / w.reduce((t, x) => t + x.eN, 0); if (q >= lo && q <= hi) return { trials: a[i].n0, day: a[i].day + 1 }; }
  return { trials: Infinity, day: Infinity };
}
const medInf = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
/** The tables of the header, from the players' numbers. */
export function summary(P) {
  const ks = Object.keys(KINDS).concat([...new Set(P.map((p) => p.kind))].filter((k) => !(k in KINDS))).filter((k) => P.some((p) => p.kind === k)), exs = [...new Set(P.flatMap((p) => p.sets.map((s) => s.ex)))];
  const pad = (x, n) => String(x).padEnd(n), pc = (x) => (Number.isFinite(x) ? Math.round(100 * x) + ' %' : '–'), num = (x, d = 0) => (x === Infinity ? 'never' : Number.isFinite(x) ? x.toFixed(d) : '–'), sum = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0), of = (k) => P.filter((p) => p.kind === k);
  const head = (t) => console.log('\n' + t + '\n' + pad('', 14) + ks.map((k) => pad(k, 26)).join(''));
  head('edge: scored trials before what is played sits at the edge, and the day (median; share of players never there)');
  exs.forEach((ex) => console.log(pad(ex, 14) + ks.map((k) => { const a = of(k).map((p) => atEdge(p, ex)); const m = medInf(a.map((x) => x.trials)), no = a.filter((x) => x.day === Infinity).length / a.length; return pad(m === Infinity ? `never (${pc(no)})` : `${num(m)}, day ${num(medInf(a.map((x) => x.day)))} (${pc(no)})`, 26); }).join('')));
  head('light: scored trials with a true chance above 0.85 (mean true chance on edge trials)');
  [[1, 1], [1, 3], [4, 10], [11, 30]].forEach(([a, b]) => console.log(pad('session ' + (a === b ? a : a + '–' + b), 14) + ks.map((k) => { const s = of(k).flatMap((p) => p.sets.filter((x) => x.s >= a && x.s <= b && x.ex !== 'seek')); return pad(s.length ? `${pc(sum(s, 'l85') / sum(s, 'n'))} (${num(sum(s, 'eP') / sum(s, 'eN'), 2)})` : '–', 26); }).join('')));
  console.log('\nuse: per exercise, median training days, median days between two of them, scored trials a week, share of them that moves a threshold');
  const wk = (P[0].sess[P[0].sess.length - 1].day + 1) / 7;
  exs.forEach((ex) => { const D = P.map((p) => [...new Set(p.sets.filter((s) => s.ex === ex && s.kind !== 'check').map((s) => s.day))]), s = P.flatMap((p) => p.sets.filter((x) => x.ex === ex)); console.log(pad(ex, 14) + `${num(med(D.map((d) => d.length)))} days, ${num(med(D.flatMap((d) => d.slice(1).map((x, i) => x - d[i]))))} between, ${num(sum(s, 'n') / P.length / wk)} a week, ${pc(sum(s, 'ev') / sum(s, 'n'))}`); });
  const t = {}; P.forEach((p) => p.sess.forEach((s) => Object.keys(s.t).forEach((k) => { t[k] = (t[k] || 0) + s.t[k]; }))); const tot = Object.values(t).reduce((x, y) => x + y, 0);
  console.log(`a session: ${num(mean(P.flatMap((p) => p.sess.map((s) => s.sec / 60))), 1)} min, ${num(mean(P.flatMap((p) => p.sess.map((s) => s.nEx))), 1)} exercises, ${num(mean(P.flatMap((p) => p.sess.map((s) => s.n))))} scored answers; time: ` + Object.entries(t).map(([k, v]) => k + ' ' + pc(v / tot)).join(', '));
  if (!P[0].days[3]) return;                                              // without the game layer, or too short for a level
  const DD = [3, 8, 15, 30, 60].filter((d) => P[0].days[d]), rules = ['shipped'].concat(Object.keys(P[0].v || {})), of2 = (p, v) => (v === 'shipped' ? p.days : p.v[v].days);
  head(`shown: first number, first rung (median day); level on day ${DD.join('/')}; sessions with a personal best`);
  rules.forEach((v) => console.log(pad(v, 14) + ks.map((k) => { const Q = of(k), first = (q) => medInf(Q.map((p) => { const d = Object.keys(of2(p, v)).map(Number).find((x) => of2(p, v)[x].lv >= q); return d === undefined ? Infinity : d; }));
    const pb = Q.flatMap((p) => (v === 'shipped' ? p.sess.map((s) => (s.news.pb ? 1 : 0)) : p.sess.map((s) => (p.v[v].news.some((x) => x.s === s.s && x.news.pb) ? 1 : 0))));
    return pad(`${num(first(0))}, ${num(first(1))}; ${DD.map((d) => num(med(Q.map((p) => Math.max(0, of2(p, v)[d].lv))))).join('/')}; ${pc(mean(pb))}`, 26); }).join('')));
  const L = DD[DD.length - 1]; rules.forEach((v) => { const h = P.reduce((x, p) => x + (of2(p, v)[L].held || 0), 0), b = P.reduce((x, p) => x + (of2(p, v)[L].bad || 0), 0), b1 = P.reduce((x, p) => x + (of2(p, v)[L].bad1 || 0), 0); console.log(`${v}: on day ${L}, ${b} of ${h} counted rungs lie beyond the player's true threshold (${b1} by more than a step); ${pc(P.filter((p) => of2(p, v)[L].bad).length / P.length)} of players hold one`); });
}

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
if (process.argv[1] && process.argv[1].endsWith('speed.mjs')) {
  const names = (opt('lever', '') || '').split('+').filter(Boolean);
  if (names[0] === 'list') { Object.keys(LEVERS).forEach((k) => console.log(k.padEnd(14) + LEVERS[k].what)); process.exit(0); }
  const ES = await load(names.flatMap((n) => LEVERS[n].patches || []));
  names.forEach((n) => { if (LEVERS[n].tune) LEVERS[n].tune(ES); });
  const N = +opt('players', 4), days = +opt('days', 28), kinds = opt('kinds', 'weak,average,verygood').split(','), jf = opt('json', null), t0 = Date.now(), all = [];
  for (const kind of kinds) for (let li = +opt('from', 0); li < N; li++) {
    const p = simPlayer(ES, { kind: isNaN(+kind) ? kind : +kind, li, seed: opt('seed', 'speed'), learn: opt('learn', 'steady'), scatter: opt('scatter', null) === null ? undefined : +opt('scatter'), T: opt('T', null) === null ? undefined : +opt('T'), days, week: +opt('week', 7), minutes: +opt('minutes', 15), next: opt('next', null) === null ? undefined : +opt('next'), mode: opt('mode', 'edge'), variants: opt('variants', null) ? JSON.parse(fs.readFileSync(opt('variants'), 'utf8')) : null, game: !args.includes('--no-game'),
      only: opt('only', null) ? opt('only').split(',') : null,
      // the app draws the arm of the seeded schedule test (dose.js B7) from the player's seed; here it is balanced over the players, as are headphones (one in three)
      arm: { amount: +opt('amount', li % 2 ? 80 : 40), schedule: opt('schedule', (li >> 1) % 2 ? 'serial-first' : 'blocked-first') }, headphones: opt('hp', null) === null ? li % 3 === 2 : opt('hp') === '1' });
    p.lever = names.join('+') || 'none'; p.seed = opt('seed', 'speed');
    if (jf) fs.appendFileSync(jf, JSON.stringify(p) + '\n');
    all.push(p);
    if (args.includes('--progress')) console.error(kind, li, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  console.log(`${all.length} players, ${days} days, ${opt('week', 7)} sessions a week, learning: ${opt('learn', 'steady')}, lever: ${names.join('+') || 'none'}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (all.length) summary(all);
}
