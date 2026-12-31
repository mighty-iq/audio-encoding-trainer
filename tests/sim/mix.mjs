// The planner of 1.3 measured by itself: how often each exercise comes, what a mix does to that, and whether Home's plan
// is the plan that plays (docs/dev/PLAN-v1.3.md §6, checks 9 to 12; the rules: js/engine/planner.js, js/engine/mix.js).
//   9   the third training day of Strange voices, Echo and Voices at three sessions a week (median day)
//   10  the longest gap of an exercise that is on, at three a week: default mix, and with one exercise on More
//   11  the share of sessions an exercise on More comes in: each of the eight alone, each of two; Off: never
//   12  tonight() equals session() and leaves no trace, on random players: modes, mixes, lengths, skips, plateau levers,
//       several sessions a day, sessions broken off, played by hand or left without an answer, across midnight
// Planner only: a planned set counts as played in full (--flow plays them through the real flow, controller and plateau
// check with the listeners of learners.mjs). Conversation's stock of talks follows the wording of the contracts (P8, K2: a
// heard talk counts again after 28, 56, … days once two thirds of the stock were heard since) until the engine counts
// itself (E.items.fresh); seconds a trial are R22's row until js/engine/dials.js holds them.
// Usage: node tests/sim/mix.mjs [--check 9,10,11,12] [--players 60] [--weeks 8] [--week 3] [--minutes 20] [--talks 121]
//        [--pairs] [--flow] [--seed mix]       (--week 3 = Monday, Wednesday, Friday; --pairs: all 28 pairs on More)
import { loadEngine, ENGINE_FILES } from './load.mjs';
import { makeLearner, respond, synthSpec, newDay, hear } from './learners.mjs';

export const DAY = 86400000, HOUR = 3600000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);            // a Monday
const R22 = { crowd: 10.4, far: 13.3, strange: 11.8, repair: 9.0, echo: 11.2, conversation: 22.9, voices: 7.6, seek: 40 };   // R22 §2.3, last row
const MIX = 'js/engine/mix.js';

/** The engine with every exercise ready to be planned (the fixture has no talks); real: on the sounds as built. */
export function world({ real = false } = {}) {
  const ES = loadEngine({ files: ENGINE_FILES.includes(MIX) ? ENGINE_FILES : ENGINE_FILES.concat([MIX]), realData: real }), E = ES.engine;
  if (!real) E.exercises.forEach((ex) => { if (E.items[ex]) E.items[ex].ready = () => true; });
  ES.asBuilt = E.dialMeta.crowd.secPerTrial > 7;
  if (!ES.asBuilt) Object.keys(R22).forEach((ex) => { E.dialMeta[ex].secPerTrial = R22[ex]; });
  ES.counts = real && typeof E.items.fresh === 'function';                  // the fixture has no talks to count
  if (!ES.counts) stub(E, null);
  return ES;
}
/** Conversation's talks as the contracts word them: count(day) = how many count, play(k, day) = hear k of those. */
export function talks(size) {
  const heard = new Map(); let n = 0;
  const ok = (i, day) => { const h = heard.get(i); return !h || (day - h.day >= 28 * 2 ** (h.c - 1) && n - h.n >= Math.floor((2 * size) / 3)); };
  return {
    count(day) { let c = 0; for (let i = 0; i < size; i++) if (ok(i, day)) c++; return c; },
    play(k, day) { const got = []; for (let i = 0; i < size && got.length < k; i++) if (ok(i, day)) got.push(i); got.forEach((i) => heard.set(i, { day, n: ++n, c: (heard.get(i) || { c: 0 }).c + 1 })); return got.length; }
  };
}
const idx = (t) => Math.round((t - DAY0) / DAY);
/** A set as played: the day tallies, the sitting, the log entry (with a plausible hardest dial for the next morning). */
function put(ES, lr, st, n, now, r) {
  const E = ES.engine, D = E.dose, day = D.dayOf(lr, now), ck = st.exId, act = lr.active(st.exId, { ctxKey: ck, allFamilies: true }), d = act[Math.floor(r.next() * act.length)];
  D.sit(lr, day, now);
  const e = { ex: st.exId, n, day, focus: d.id, end: { [d.id]: d.prior.m + d.dir * d.prior.s * (r.next() * 2 - 0.5) }, voices: [] };
  if (st.kind && st.kind !== 'normal') e.kind = st.kind;
  if (n < st.trials / 2) e.partial = true;
  if (E.packs) E.packs.stamp(lr, now);
  if (!st.check) { D.note(lr, st.exId, 's', n, day); if (st.listen) D.note(lr, st.exId, 'h', Math.floor(n / 8) * 8 + (n === st.trials ? n % 8 : 0), day); }
  (lr.state.recent[st.exId] = (lr.state.recent[st.exId] || []).slice(-9)).push(0.7); lr.state.n += n; if (!lr.state.first) lr.state.first = now;
  return e;
}
const planned = (p) => ({ plan: 1, lead: p.lead, mix: p.mix, minutes: p.minutes });     // what the shell copies into the session's entry (K4)
/** Plays a plan (its first `trials` trials, all by default) from `now`: the tallies and the session's entry in the log. → its end */
export function playPlan(ES, lr, log, plan, now, r = ES.core.rng('play:' + now), trials = Infinity) {
  const s = Object.assign({ id: 's' + now, start: now, sets: [] }, planned(plan));
  let left = trials;
  for (const st of plan.sets) { if (left <= 0) break; const n = Math.min(st.trials, left); left -= n; s.sets.push(put(ES, lr, st, n, now, r)); now += n * 9000 + 15000; }
  s.end = now; s.answered = s.sets.reduce((a, x) => a + x.n, 0);
  if (s.answered) log.sessions.push(s);
  return now;
}

// ---- checks 9 to 11: players who play what is planned
const WEEKDAYS = { 1: [0], 2: [1, 5], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 3, 4], 7: [0, 1, 2, 3, 4, 5, 6] };
/** o: {players, weeks, week, minutes, mix, mode, lab, talks (0: no count), flow, seed} → [{sess: [{day, ex, sec, lead, open, notes}], days: {ex: [day]}}]. */
export function rhythm(ES, o) {
  const E = ES.engine, out = [];
  for (let p = 0; p < o.players; p++) {
    let now = DAY0;
    const seed = (o.seed || 'mix') + ':' + p, r = ES.core.rng(seed), lr = E.learner.create(null, () => now), log = { sessions: [] }, res = { sess: [], days: {}, talks: 0, asked: 0 };
    lr.state.seed = seed;
    const stock = o.talks && !ES.counts ? talks(o.talks) : null;
    if (!ES.counts) stub(E, stock ? (t) => stock.count(idx(t)) : null);
    const S = o.flow ? makeLearner(ES, p, r.fork('who')) : null;
    for (let day = 0; day < o.weeks * 7; day++) {
      if (S) newDay(S, 'd' + day, DAY0 + day * DAY);
      if (WEEKDAYS[o.week || 3].indexOf(day % 7) < 0) continue;
      now = DAY0 + day * DAY;
      const plan = E.planner.session({ learner: lr, log, now, mode: o.mode || 'edge', minutes: o.minutes, mix: o.mix, headphones: p % 3 === 0, lab: o.lab });
      const s = Object.assign({ id: 's' + day, start: now, sets: [] }, planned(plan));
      plan.sets.forEach((st, k) => {
        if (st.exId === 'conversation') { res.asked += st.trials; res.talks += stock ? stock.play(st.trials, day) : st.trials; }
        s.sets.push(S ? flowSet(ES, lr, S, st, seed + ':' + day + ':' + k, () => { now += 9000; }, p % 3 === 0, o.mode) : put(ES, lr, st, st.trials, now, r.fork(day + ':' + k)));
        if (!st.check) (res.days[st.exId] = res.days[st.exId] || new Set()).add(day);
        if (S) { const pr = E.plateau.check(st.exId, { learner: lr, log: { sessions: log.sessions.concat([Object.assign({ end: now }, s)]) }, now, mode: 'edge', lab: null, mix: o.mix }); if (pr) { E.plateau.apply(st.exId, pr, { learner: lr, log }); res.levers = (res.levers || []).concat([pr.breaker.kind]); } }
      });
      s.end = now = Math.max(now, s.start + plan.seconds * 1000); s.answered = s.sets.reduce((a, x) => a + x.n, 0);
      if (s.answered) log.sessions.push(s);
      res.sess.push({ day, ex: plan.exercises.map((x) => x.ex), sec: plan.seconds, lead: plan.lead, open: plan.sets.length ? plan.sets[0].kind : null, notes: plan.notes.map((x) => x.kind) });
    }
    out.push(res);
  }
  if (!ES.counts) stub(E, null);
  return out;
}
/** Conversation's count as the engine will give it (E.items.fresh, freshFrom), from count(time); null takes both away. */
function stub(E, count) {
  if (!count) { delete E.items.fresh; delete E.items.freshFrom; return; }
  E.items.fresh = (ex, t) => (ex === 'conversation' ? count(t) : Infinity);
  E.items.freshFrom = (ex, t, o) => { for (let d = 0; d <= 120; d++) if (E.items.fresh(ex, t + d * DAY) >= ((o && o.n) || 5)) return t + d * DAY; return null; };
}
/** One planned set through the real flow, answered by a listener of learners.mjs (synthetic specs, as play.mjs). */
function flowSet(ES, lr, S, st, seed, tick, headphones, mode) {
  const E = ES.engine, synth = (ex, setting, ctx, sc) => (ex === 'voices' || ex === 'conversation' ? E.items[ex].make(sc.rng.fork('m' + sc.i), setting, ctx) : synthSpec(ES, ex, setting, ctx, sc.rng.fork('s' + sc.i)));
  const sc = E.flow.start(st.exId, { mode: mode || 'edge', learner: lr, seed, headphones, kind: st.kind, hint: st.hint, avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, check: st.check, scene: false, synth });
  let spec;
  while ((spec = E.flow.next(sc))) {
    const { response } = respond(S, spec, 0), a = E.flow.answer(sc, spec, response); tick();
    if (a.listen) { const b = E.flow.listen(sc); if (b && b.n) { hear(S, st.exId, b.n); E.flow.heard(sc, b, b.n); tick(); } }
  }
  const e = E.flow.end(sc); if (st.kind !== 'normal') e.kind = st.kind;
  return e;
}
export const quant = (a, f) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.max(0, Math.ceil(f * b.length) - 1)] : NaN; };
const pct = (x) => Math.round(100 * x), mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
/** Training days, gaps (the open one at the end counts) and shares of one run; from: the first day whose sessions count for the shares. */
export function measure(ES, R, o, from = 14) {
  const E = ES.engine, on = E.mix.on(o.mix), days = o.weeks * 7, out = { on, third: {}, share: {}, longest: {}, all: [], worst: [] };
  E.exercises.forEach((ex) => {
    const third = [], share = [], longest = [];
    R.forEach((p) => {
      const d = [...(p.days[ex] || [])].sort((a, b) => a - b), gaps = d.slice(1).map((x, i) => x - d[i]).concat(d.length ? [days - d[d.length - 1]] : [days]), late = p.sess.filter((s) => s.day >= from);
      third.push(d.length >= 3 ? d[2] + 1 : Infinity); longest.push(Math.max(...gaps)); share.push(late.filter((s) => s.ex.includes(ex)).length / late.length);
    });
    out.third[ex] = quant(third, 0.5); out.longest[ex] = [quant(longest, 0.5), quant(longest, 0.9), Math.max(...longest)]; out.share[ex] = mean(share);
    if (on.includes(ex)) out.all.push(...longest);
  });
  R.forEach((p, i) => out.worst.push(Math.max(...on.map((ex, k) => out.all[k * R.length + i]))));
  const n = R.reduce((a, p) => a + p.sess.length, 0);
  out.perSession = R.reduce((a, p) => a + p.sess.reduce((x, s) => x + s.ex.length, 0), 0) / n; out.minutes = R.reduce((a, p) => a + p.sess.reduce((x, s) => x + s.sec, 0), 0) / n / 60;
  return out;
}

// ---- check 12: random players
/** A random history played on `lr` and `log`; returns the time after it. */
function history(ES, r, lr, log, clock, o) {
  const E = ES.engine, X = E.exercises, n = r.int(0, o.sessions);
  let last = null;
  for (let i = 0; i < n; i++) {
    const u = r.next(), gap = u < 0.2 ? 0 : u < 0.55 ? 1 : u < 0.75 ? 2 : u < 0.85 ? 3 : u < 0.95 ? r.int(4, 13) : r.int(14, 40), late = r.next() < 0.25;
    const base = new Date(clock.t); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() + gap);
    // same day: some minutes to some hours later; else at any hour, one in four just before midnight
    clock.t = gap === 0 && last ? clock.t + (r.next() < 0.5 ? r.int(1, 44) * 60000 : r.int(46, 300) * 60000) : base.getTime() + (late ? 23 * HOUR + r.int(20, 59) * 60000 : r.int(6 * 60, 23 * 60) * 60000);
    const mix = r.next() < 0.7 ? o.mix : randomMix(ES, r), kind = r.next(), s = { id: 'h' + i, start: clock.t, sets: [] };       // some sessions had another mix
    if (r.next() < 0.12) { const ex = r.pick(X); lr.state.plat[ex] = r.next() < 0.5 ? { rest: 3, n: 1 } : { doseN: 5, n: 1 }; }
    if (kind < 0.8) {
      const keep = lr.toJSON(), plan = E.planner.session({ learner: lr, log, now: clock.t, mode: r.pick(['edge', 'edge', 'edge', 'path', 'variety', 'focus', 'storm']), minutes: r.pick(E.planner.MINUTES.choices), mix, lab: o.lab, headphones: o.hp });
      if (r.next() < 0.05) { lr.load(keep); continue; }                    // opened and left without an answer: the shell reads the stored record again
      clock.t = playPlan(ES, lr, log, plan, clock.t, r, r.next() < 0.3 ? r.int(1, 60) : Infinity); last = clock.t;      // three in ten broken off
      continue;
    }
    if (kind < 0.92) { const ex = r.pick(X); s.sets.push(put(ES, lr, { exId: ex, trials: 20 }, r.int(1, 20), clock.t, r)); clock.t += 200000; }     // "Play a set"
    else { s.sets.push({ ex: r.pick(X), n: 6, learn: false }); clock.t += 60000; s.kind = 'daily'; }                                                    // the same for everyone
    s.end = last = clock.t; s.answered = s.sets.reduce((a, x) => a + x.n, 0);
    if (s.answered) log.sessions.push(s);
  }
}
export function randomMix(ES, r) {
  const M = ES.engine.mix, u = r.next();
  if (u < 0.25) return undefined;
  if (u < 0.45) return M.goal(null, r.pick(M.GOALS).id, 1);
  let m = null;
  for (let i = r.int(1, 7); i > 0; i--) m = M.set(m, r.pick(ES.engine.exercises), r.pick(['more', 'more', 'off', 'off', 'on']), i).mix;
  return m;
}
const bare = (p) => JSON.stringify(Object.assign({}, p, { sets: p.sets.map((s) => Object.assign({}, s, { answer: undefined })) }));
/** n random players: how many plans differ or left a trace, and which rules a plan broke. → {players, bad: {name: count}, first: {name: text}, seen: {…}} */
export function same(ES, n, seed = 'same', o = {}) {      // o: {sessions: the longest history}
  const E = ES.engine, P = E.planner, X = E.exercises, out = { players: n, bad: {}, first: {}, seen: { sets: 0, off: 0, skip: 0, midnight: 0, again: 0, empty: 0, laterSameDay: 0, more: 0, dose: 0, stock: 0 } };
  const real = [E.items.fresh, E.items.freshFrom], note = (k, i, x) => { out.bad[k] = (out.bad[k] || 0) + 1; if (!out.first[k]) out.first[k] = 'player ' + i + ': ' + String(x).slice(0, 400); };
  try {
    for (let i = 0; i < n; i++) {
      const r = ES.core.rng(seed + ':' + i), clock = { t: Date.UTC(2026, r.int(0, 11), r.int(1, 28), 12) }, lr = E.learner.create(null, () => clock.t), log = { sessions: [] };
      if (r.next() < 0.9) lr.state.seed = seed + i;
      const base = r.next() < 0.5 ? Infinity : r.int(-20, 60), since = clock.t;    // talks that count: by the day, more of them as time goes by
      stub(E, (t) => (base < Infinity ? Math.max(0, base + Math.floor((new Date(new Date(t).toDateString()) - since) / DAY / 4)) : Infinity));
      const mix = randomMix(ES, r), lab = r.next() < 0.5 ? { weakest: r.pick(Object.keys(E.controller.PROBE_MAP)) } : null, hp = r.next() < 0.4;
      history(ES, r, lr, log, clock, { sessions: o.sessions || 14, mix, lab, hp });
      // the moment: soon after the last answer (a sitting that may have passed midnight), later that day, or days after
      const u = r.next(); clock.t += u < 0.35 ? r.int(1, 44) * 60000 : u < 0.6 ? r.int(1, 12) * HOUR : r.int(1, 20) * DAY + r.int(0, 12) * HOUR;
      const opts = { learner: lr, log, now: clock.t, mode: r.pick(['edge', 'edge', 'path', 'variety', 'focus', 'focus', 'storm', 'free']), minutes: r.next() < 0.9 ? r.pick(P.MINUTES.choices) : r.int(5, 60), mix, lab, headphones: hp,
        skip: r.next() < 0.5 ? r.shuffle(X).slice(0, r.int(1, r.next() < 0.1 ? 8 : 3)) : [] };
      if (opts.mode === 'free') opts.exId = r.pick(X);
      if (r.next() < 0.15) opts.available = r.shuffle(X).slice(0, r.int(1, 7));
      const was = JSON.stringify([lr.state, log, opts.mix, opts.skip, opts.available]), a = P.tonight(opts), f = i % 5 === 0 ? P.forecast(opts, 4) : null;
      P.freshEars(opts); P.overnight(opts); P.aim({ learner: lr, log, now: clock.t, exId: 'crowd', dial: 'tmr', at: 6 });
      if (JSON.stringify([lr.state, log, opts.mix, opts.skip, opts.available]) !== was) note('a trace', i, 'tonight, forecast, freshEars, overnight or aim changed a record');
      if (JSON.stringify(P.tonight(opts)) !== JSON.stringify(a)) note('asked twice', i, bare(a));
      if (f && JSON.stringify(f.sessions[0].exercises) !== JSON.stringify(a.exercises.map((x) => x.ex))) note('forecast', i, JSON.stringify(f.sessions[0]));
      // "Not tonight" takes out its exercise and moves no other (K28)
      if (opts.skip.length && opts.mode !== 'free') {
        const all = P.tonight(Object.assign({}, opts, { skip: [] })), kept = all.exercises.map((x) => x.ex).filter((ex) => !opts.skip.includes(ex)), got = a.exercises.map((x) => x.ex);
        if (kept.some((ex) => !got.includes(ex))) note('a skip moved another exercise', i, all.exercises.map((x) => x.ex) + ' skip ' + opts.skip + ': ' + got);
      }
      // the same all through the training day
      const day = E.dose.dayOf(lr, clock.t), t0 = clock.t;
      [2, 20, 44, 90, 240, 600].forEach((m) => { const t = t0 + m * 60000; if (E.dose.dayOf(lr, t) !== day) return; clock.t = t; const b = P.tonight(Object.assign({}, opts, { now: t })); if (bare(b) !== bare(a)) note('later that day', i, bare(a) + ' then ' + bare(b)); else out.seen.laterSameDay++; });
      if (new Date(t0).toDateString() !== day) out.seen.midnight++;
      clock.t = t0;
      const b = P.session(opts);
      if (JSON.stringify(b) !== JSON.stringify(a)) note('played another plan', i, JSON.stringify(a.exercises) + ' then ' + JSON.stringify(b.exercises));
      // what session() may write: the main exercise's role today, one off each rest, one off each dose lever it planned
      const w = JSON.parse(was)[0], now = JSON.parse(JSON.stringify(lr.state)), names = a.exercises.map((x) => x.ex);
      if (opts.mode !== 'free' && a.sets.length) Object.keys(w.plat).forEach((ex) => { if (w.plat[ex].rest > 0) w.plat[ex].rest--; if (w.plat[ex].doseN > 0 && names.includes(ex)) w.plat[ex].doseN--; });
      const lead = names.find((ex) => { const x = (now.days[ex] || []).find((d) => d[0] === day); return x && x[3] === 'edge'; });
      names.forEach((ex) => { const x = (now.days[ex] || []).find((d) => d[0] === day), y = (w.days[ex] || []).find((d) => d[0] === day); if (x && y) y[3] = x[3]; else if (x && ex === lead && !x[1] && !x[2]) now.days[ex] = now.days[ex].filter((d) => d !== x); if (now.days[ex] && !now.days[ex].length) delete now.days[ex]; if (w.days[ex] && !w.days[ex].length) delete w.days[ex]; });
      if (JSON.stringify(now) !== JSON.stringify(w)) note('wrote more than it owes', i, JSON.stringify(now.plat) + ' against ' + JSON.stringify(w.plat));
      rules(ES, out, i, a, opts, note);
    }
  } finally { stub(E, null); if (real[0]) { E.items.fresh = real[0]; E.items.freshFrom = real[1]; } }
  return out;
}
/** What every plan must hold. */
function rules(ES, out, i, p, opts, note) {
  const E = ES.engine, P = E.planner, M = E.mix, sets = p.sets.filter((s) => !s.check), seen = out.seen, off = E.exercises.filter((ex) => M.state(opts.mix, ex) === 'off');
  const names = [...new Set(sets.map((s) => s.exId))], notes = p.notes.map((x) => x.kind);
  seen.sets += p.sets.length; if (off.length) seen.off++; if (opts.skip.length) seen.skip++; if (!p.sets.length) seen.empty++; if (notes.includes('again')) seen.again++; if (notes.includes('stock')) seen.stock++;
  if (p.lead && p.lead.by === 'more') seen.more++; if (p.lead && p.lead.by === 'dose') seen.dose++;
  if (JSON.stringify(names) !== JSON.stringify(p.exercises.map((x) => x.ex))) note('chips are not the sets', i, names + ' / ' + p.exercises.map((x) => x.ex));
  p.exercises.forEach((x) => { if (x.trials !== sets.filter((s) => s.exId === x.ex).reduce((a, s) => a + s.trials, 0)) note('trials', i, JSON.stringify(x)); });
  if (p.lead && !names.includes(p.lead.ex)) note('a lead that is not played', i, JSON.stringify(p.lead));
  if (opts.mode === 'free') return;
  if (p.sets.some((s) => off.includes(s.exId))) note('Off was planned', i, names);
  if (opts.available && p.sets.some((s) => !opts.available.includes(s.exId))) note('an exercise that cannot run', i, names);
  if (!p.sets.length) { if (!notes.includes('mix')) note('empty without a word', i, JSON.stringify(notes)); return; }
  const avail = M.on(opts.mix, opts.available || E.exercises);
  if (p.sets.some((s) => opts.skip.includes(s.exId)) && avail.some((ex) => !opts.skip.includes(ex) && ex !== 'conversation') && names.length > 1) note('skipped and planned', i, names + ' skip ' + opts.skip);
  if (names.length > 3) note('more than three exercises', i, names);
  sets.forEach((s, k) => { if (k && s.exId === sets[k - 1].exId && sets.slice(k).some((x) => x.exId !== s.exId)) note('twice in a row while another waited', i, sets.map((x) => x.exId)); });
  const sec = p.sets.reduce((a, s) => a + s.trials * (E.dialMeta[s.exId].secPerTrial + (s.listen ? P.P.LISTEN_SEC : 0)), 0), lim = p.minutes * 60 * (names.length > 1 ? P.P.OVER : P.P.LONE);
  if (Math.abs(sec - p.seconds) > 1) note('seconds', i, sec + ' / ' + p.seconds);
  if (sec > lim + 1 && p.sets.length > 1) note('longer than the session', i, Math.round(sec) + ' s of ' + lim + ', ' + p.sets.map((s) => s.exId + ' ' + s.trials));
  if (sets.some((s) => s.trials < 1 || s.trials !== Math.floor(s.trials))) note('a set without trials', i, JSON.stringify(sets.map((s) => s.trials)));
  if (p.check && names.includes(p.check.ex)) note('a check beside its own exercise', i, JSON.stringify(p.check));
}

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; }, flag = (k) => args.includes('--' + k);
if (process.argv[1] && process.argv[1].endsWith('mix.mjs')) {
  const want = opt('check', '9,10,11,12').split(',').map(Number), t0 = Date.now(), ES = world({ real: flag('flow') }), E = ES.engine, M = E.mix;
  const o = { players: +opt('players', 60), weeks: +opt('weeks', 8), week: +opt('week', 3), minutes: +opt('minutes', E.planner.MINUTES.def), talks: +opt('talks', 121), flow: flag('flow'), seed: opt('seed', 'mix') };
  const go = (mix) => { const q = Object.assign({}, o, { mix }), R = rhythm(ES, q); return Object.assign(measure(ES, R, q), { R }); }, more = (...xs) => xs.reduce((m, ex) => M.set(m, ex, 'more', 1).mix, null);
  const line = (m) => E.exercises.map((ex) => ex + ' ' + (m.third[ex] === Infinity ? 'never' : m.third[ex])).join(', ');
  console.log(`${o.players} players, ${o.weeks} weeks, ${o.week} a week, ${o.minutes} minutes, ${o.flow ? 'played through the flow' : 'planner only'}; seconds a trial ${ES.asBuilt ? 'as built' : 'set to R22'}, talks ${ES.counts ? 'counted by the engine' : o.talks + ' by the model'}`);
  if (want.includes(9) || want.includes(10)) {
    const m = go(null);
    console.log(`default mix: ${m.perSession.toFixed(2)} exercises a session, ${m.minutes.toFixed(1)} min; share of sessions: ${E.exercises.map((ex) => ex + ' ' + pct(m.share[ex])).join(', ')} %`);
    if (want.includes(9)) console.log(`9   third training day (median): ${line(m)}\n    asked: Strange ≤ 20, Echo ≤ 16, Voices ≤ 24: ${m.third.strange <= 20 && m.third.echo <= 16 && m.third.voices <= 24 ? 'holds' : 'FAILS'}`);
    if (want.includes(10)) {
      console.log(`10  default: longest gap of a player's exercise 9 in 10 ≤ ${quant(m.all, 0.9)} days (max ${Math.max(...m.all)}); a player's worst exercise 9 in 10 ≤ ${quant(m.worst, 0.9)}; asked ≤ 18: ${quant(m.all, 0.9) <= 18 ? 'holds' : 'FAILS'}`);
      const a = E.exercises.map((ex) => [ex, go(more(ex))]);
      console.log(`    one on More: ${a.map(([ex, x]) => ex + ' ' + quant(x.all, 0.9) + ' (max ' + Math.max(...x.all) + ')').join(', ')}; asked ≤ 30: ${a.every(([, x]) => quant(x.all, 0.9) <= 30) ? 'holds' : 'FAILS'}`);
    }
  }
  if (want.includes(11)) {
    const one = E.exercises.map((ex) => [ex, go(more(ex))]), two = [], pairs = flag('pairs') ? E.exercises.flatMap((a, i) => E.exercises.slice(i + 1).map((b) => [a, b])) : [['crowd', 'conversation'], ['echo', 'conversation']];
    console.log(`11  one on More, share of sessions from week 3 on: ${one.map(([ex, m]) => ex + ' ' + pct(m.share[ex])).join(', ')} %; asked ≥ 60: ${one.every(([ex, m]) => m.share[ex] >= 0.6) ? 'holds' : 'FAILS'}`);
    pairs.forEach(([a, b]) => { const m = go(more(a, b)); two.push([a, b, m.share[a], m.share[b]]); });
    const low = two.filter((x) => Math.min(x[2], x[3]) < 0.45), show = flag('pairs') ? low : two;
    console.log(`    two on More${flag('pairs') ? ', the pairs with one below 45 %' : ' (the goals Loud places, Names and details)'}: ${show.map((x) => `${x[0]} ${pct(x[2])} and ${x[1]} ${pct(x[3])}`).join('; ') || 'none'} (${two.length - low.length} of ${two.length} pairs hold ≥ 45)`);
    const offs = E.exercises.map((ex) => { const m = M.set(null, ex, 'off', 1).mix, q = Object.assign({}, o, { mix: m }), R = rhythm(ES, q); return R.reduce((a, p) => a + p.sess.filter((s) => s.ex.includes(ex)).length, 0); });
    console.log(`    Off: planned in ${offs.reduce((a, b) => a + b, 0)} sessions`);
  }
  if (want.includes(12)) {
    const w = o.flow ? world() : ES, res = same(w, +opt('players', 1000), opt('seed', 'same'));
    console.log(`12  ${res.players} random players: ${Object.keys(res.bad).length ? 'FAILS ' + JSON.stringify(res.bad) + '\n    ' + Object.values(res.first).join('\n    ') : 'tonight() is session() every time, without a trace; no plan breaks a rule'}\n    seen: ${JSON.stringify(res.seen)}`);
  }
  console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
