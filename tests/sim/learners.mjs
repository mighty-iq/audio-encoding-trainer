// Simulated learners for tests/sim/run.mjs. Each has, per (context, dial), a latent threshold that moves with
// practice: θ(n) = θ0 + dir·Δ·(1 − e^(−n/τ)), n = practice in that exercise. Types: improver (still learning at day
// 60), early (fast learner who stalls after ~2 weeks), stalled (no learning), weak (worse start, slow). True
// slopes differ from the engine's priors (×0.75–1.3), lapse 1–6 %, a day-to-day offset, a rapid-adaptation dip
// for a condition met for the first time, item difficulty that only partly matches the offsets the engine uses,
// and correlated slots (a quarter of trials share one draw across slots).
// 1.1 assumptions (plan M1; R7 §13), each switchable through `assume` (ASSUME below is the default):
// - T: a daily dose threshold — a day's practice of an exercise counts only when it reaches T items (scored trials,
//   plus listen-only items up to as many as were scored, only on a day with scored practice: Wright 2010, 2015);
//   below it the day's practice is lost (Wright & Sabin 2007; Little 2017).
// - consol: gains appear overnight (practice counts from the next day: no within-session learning, Wright & Sabin).
// - rove: a learning-rate penalty when confusable conditions alternate at random (×1.0 blocked, ≈ ×0.95 in runs of
//   5–8, ×0.5 when the condition changes on most trials: Kuai 2005, Zhang 2008, Banai 2010, Nahum 2010).
// - sc: a switch cost on accuracy (logits) on a trial whose confusable condition differs from the previous one,
//   fading with practice of that condition.
// - b9: Crowd's floor is attribution between the voices heard, 1/(1 + k) per slot (Brungart 2001).
// - halfLife: days for consolidated gains to halve without practice (retention after training stops).
// - type (RV11-science M5): typed sets are answered by typing; typing costs each learner zType logits on the hearing
//   term (0.2–0.9) and a typed guess is right only by attribution between heard voices (B9), else 2 % of the time
//   (type=0: typed sets answered by taps, as before 1.1's fix round 3).
export const TYPES = [['improver', 0.6], ['early', 0.15], ['stalled', 0.2], ['weak', 0.05]];
export const ASSUME = { T: 40, consol: true, rove: 0.5, sc: 0.25, b9: true, halfLife: 60, type: 1 };
export const ASSUME_10 = { T: 0, consol: false, rove: 0, sc: 0, b9: false, halfLife: 60, type: 0 };   // the 1.0 sim's learner

function L(z) { return 1 / (1 + Math.exp(-z)); }
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r.next(); v = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export function makeLearner(ES, id, rng, forceType, assume) {
  let t = forceType, x = rng.next(), acc = 0;
  if (!t) for (const [name, w] of TYPES) { acc += w; if (x < acc) { t = name; break; } }
  t = t || 'improver';
  // trials of practice per exercise over 60 days are ~100 (Seek) to ~700 (Crowd); improvers keep moving through it
  const tau = t === 'improver' ? 600 + rng.next() * 1400 : t === 'early' ? 150 + rng.next() * 150 : t === 'weak' ? 1500 + rng.next() * 1500 : 1e9;
  const gainL = t === 'stalled' ? 0 : t === 'weak' ? 0.5 + rng.next() * 0.5 : t === 'early' ? 0.8 + rng.next() * 0.7 : 1.2 + rng.next() * 1.0; // logits
  // typed answers (RV11-science M5): a true extra difficulty of typing over tapping, in logits on the hearing term
  // (Clopper 2006: 67 % vs 47 % correct, about 0.8 logit; the engine's prior is 0.5), drawn per learner
  return { id, type: t, tau, gainL, adherence: 0.45 + rng.next() * 0.4, headphones: rng.next() < 0.3, lapse: 0.01 + rng.next() * 0.05,
    dials: {}, practice: {}, cond: {}, rng, ES, A: Object.assign({}, ASSUME, assume || {}), zType: 0.2 + rng.next() * 0.7,
    day: null, today: {}, lastPractice: {}, prevCond: {} };
}

function trueDial(S, ck, d) {
  const k = ck + '.' + d.id;
  if (!S.dials[k]) {
    const r = S.rng, shift = S.type === 'weak' ? -1.2 * d.prior.s * d.dir : 0;
    S.dials[k] = { th0: d.prior.m + 0.8 * d.prior.s * gauss(r) + shift, slope: d.slope * (0.75 + 0.55 * r.next()),
      gain: (S.gainL * (0.6 + 0.8 * r.next())) / d.slope };
  }
  return S.dials[k];
}
// Practice that has taken effect in an exercise (consolidated; decays without practice when `now` is given).
export function practiceOf(S, ex, now) {
  const n = S.practice[ex] || 0, last = S.lastPractice[ex];
  if (!now || !last || !S.A.halfLife) return n;
  const days = Math.max(0, (now - last) / 86400000);
  return n * Math.pow(0.5, days / S.A.halfLife);
}
// True threshold now (dial units), after the practice in the exercise.
export function trueTheta(S, ex, ck, d, now) {
  const td = trueDial(S, ck, d), n = practiceOf(S, ex, now);
  return td.th0 + d.dir * td.gain * (1 - Math.exp(-n / S.tau));
}

// Day bookkeeping: call at the start of each simulated day (and once at the end) with the day's key.
export function newDay(S, key, t) {
  if (S.day === key) return;
  for (const [ex, d] of Object.entries(S.today)) {
    const items = d.n + Math.min(d.h, d.n);
    if (!(items >= (S.A.T || 0)) || !items) continue;                 // below the daily threshold: nothing kept
    const mix = d.t ? d.sw / d.t : 0, mul = 1 - (S.A.rove || 0) * Math.max(0, Math.min(1, (mix - 0.1) / 0.5));
    // practice in trials (the learners' time constants are in trials); heard items add as many trials' worth
    S.practice[ex] = practiceOf(S, ex, t) + (d.t + Math.min(d.h, d.n) * d.t / d.n) * mul;
    S.lastPractice[ex] = t;
  }
  S.today = {}; S.day = key; S.prevCond = {};
}
function dayRec(S, ex) { return (S.today[ex] = S.today[ex] || { n: 0, t: 0, h: 0, sw: 0 }); }
/** Listen-only items heard (a block from flow.listen): they count toward the day like scored items, up to as many. */
export function hear(S, ex, n) { dayRec(S, ex).h += n; }

// Probability of a correct slot for a trial spec (the engine's own parameterisation of thresholds).
export function pTrue(S, spec, dayOffset, slotIdx) {
  const ES = S.ES, E = ES.engine, ex = spec.ex, lr = E.learner, ck = spec.meta.ctxKey || ex;
  const dials = spec.setting.dials, zs = lr.zStar(ex, ck);
  const act = E.activeDials(ex, { ctxKey: ck, family: lr.familyOf(ex, dials), live: Object.keys(dials).filter((k) => E.dialDef(ex, k) && E.dialDef(ex, k).live) })
    .filter((d) => dials[d.id] !== undefined && dials[d.id] !== null);
  const meta = E.dialMeta[ex], prim = meta.primary && dials[meta.primary] !== undefined;
  const item = 0.8 * (spec.meta.offsetDb || 0) + 0.5 * (spec.meta.itemNoise || 0);
  let F = 1;
  for (const d of act) {
    const td = trueDial(S, ck, d), th = trueTheta(S, ex, ck, d);
    let z = zs - td.slope * d.dir * (dials[d.id] - th) + dayOffset;
    if (prim ? d.id === meta.primary : d.id === spec.setting.focus) z -= (prim ? td.slope : 0.25) * item;
    F *= L(z);
  }
  // rapid adaptation to a condition met for the first time (log-shaped: Cooke 2022)
  const ckey = ex + ':' + spec.meta.cond, nC = S.cond[ckey] || 0;
  if (/accent|vocoded|fast|whisper|phone|muffled|room|uneven/.test(String(spec.meta.cond))) F *= L(2.2 - 1.6 * Math.exp(-nC / 3)) / L(2.2);
  // switch cost: the previous trial of this exercise had another confusable condition
  const cd = spec.setting.cond, prev = S.prevCond[ex];
  if (S.A.sc && cd && prev && cd.id !== prev.id && (cd.kind === 'confusable' || prev.kind === 'confusable')) {
    const nc = S.cond['c:' + cd.id] || 0;
    F *= L(2.5 - S.A.sc * Math.exp(-nc / 200)) / L(2.5);
  }
  const slots = spec.question.slots, typed = typedSpec(spec) && !!S.A.type, A = S.ES.engine.answers;
  // B-01: in a mixed question only the slot with mode 'type' is typed (its floor and the typing cost); the rest tapped
  const typedSlot = (sl) => typed && !(spec.question.mixed && sl.mode === 'tap');
  const floor = (sl) => {
    if (sl.gamma !== undefined) return sl.gamma;
    const n = Math.max(1, sl.options.length), k = S.A.b9 ? Object.values(sl.foils || {}).filter((t) => t === 'masker').length : 0;
    // typed: a guess between heard voices is right 1/(1 + k) as when tapped (B9); otherwise a typed guess almost never is
    if (typedSlot(sl) && !k && !(A && A.P.typedTapFloor && A.P.typedTapFloor[ex])) return TYPED_G;
    return k ? 1 / (1 + Math.min(k, n - 1)) : 1 / n;
  };
  const Ft = typed ? L(Math.log(Math.max(1e-9, F) / Math.max(1e-9, 1 - F)) - S.zType) : F;
  const pOf = (sl) => { const g = floor(sl), Fi = typedSlot(sl) ? Ft : F; return g + (1 - g - S.lapse) * Fi; };
  return slotIdx === undefined ? slots.reduce((a, sl) => a + pOf(sl), 0) / slots.length : pOf(slots[slotIdx]);
}
const TYPED_G = 0.02;
/** Is the trial answered by typing (its set's format: question.mode 'type', not a locate slot)? */
export function typedSpec(spec) { const q = spec.question || {}; return q.mode === 'type' && (q.slots || []).length > 0 && q.slots[0].kind !== 'locate'; }

// Respond to a spec: picks per slot; correct with the true probability, coupled across slots a quarter of the time.
// A typed set (question.mode 'type') is answered by typing at the planned rate (RV11-science M5): the answer when
// right, else another voice's word or another candidate, sometimes nothing; one line, or one line per question
// ('each'). Returns {picks, p, response}: pass `response` to flow.answer (it is {picks} for a tapped trial).
// slotOff (optional): an extra offset in logits per slot (1.2 surprise sims: the words a sudden sound or a change of
// the scene covers are harder for the simulated listener; tests/sim/surprise.mjs --paired).
export function respond(S, spec, dayOffset, slotOff) {
  const typed = typedSpec(spec) && !!S.A.type, p = pTrue(S, spec, dayOffset), r = S.rng, coupled = r.next() < 0.25, shared = r.next() < p;
  const picks = spec.question.slots.map((sl, i) => {
    const pi = pTrue(S, spec, dayOffset + ((slotOff && slotOff[i]) || 0), i), ok = coupled && !(slotOff && slotOff[i]) ? shared : r.next() < pi;
    if (sl.kind === 'locate') return ok ? { x: sl.answer.x, y: sl.answer.y } : { x: sl.answer.x + 0.9, y: sl.answer.y + 0.9 };
    if (ok) return sl.answer;
    if (typed && !(spec.question.mixed && sl.mode === 'tap') && r.next() < 0.1) return '';
    // a wrong answer is another voice's word when the slot offers some and the floor is attribution (B9)
    const wrong = sl.options.filter((o) => o !== sl.answer), mk = S.A.b9 ? wrong.filter((o) => (sl.foils || {})[o] === 'masker') : [];
    const pool = mk.length && r.next() < 0.7 ? mk : wrong;
    return pool[Math.floor(r.next() * pool.length)];
  });
  S.cond[spec.ex + ':' + spec.meta.cond] = (S.cond[spec.ex + ':' + spec.meta.cond] || 0) + 1;
  const cd = spec.setting.cond, prev = S.prevCond[spec.ex], d = dayRec(S, spec.ex);
  if (cd) {
    S.cond['c:' + cd.id] = (S.cond['c:' + cd.id] || 0) + 1;
    if (prev && cd.id !== prev.id && (cd.kind === 'confusable' || prev.kind === 'confusable') && !spec.setting.warmup) d.sw++;
    S.prevCond[spec.ex] = cd;
  }
  const UNIT = S.ES && S.ES.engine && S.ES.engine.dose && S.ES.engine.dose.UNIT;
  d.n += (UNIT && UNIT[spec.ex]) || (spec.ex === 'echo' ? 2 : spec.ex === 'seek' ? 3 : 1); d.t++;  // items, as the dose counts them (dose.js UNIT)
  // without overnight consolidation (the 1.0 sim), practice takes effect at once
  if (!S.A.consol) { S.practice[spec.ex] = (S.practice[spec.ex] || 0) + 1; S.lastPractice[spec.ex] = null; }
  const each = spec.question.typeLayout === 'each', mixed = typed && spec.question.mixed;
  // B-01: a mixed question sends a line for its typed slot ('' for the others) and the taps of the others
  const response = mixed ? { typed: picks.map((x, i) => (spec.question.slots[i].mode === 'tap' ? '' : x || '')), picks: picks.map((x, i) => (spec.question.slots[i].mode === 'tap' ? x : null)), mode: 'type' }
    : typed ? { typed: each ? picks.map((x) => x || '') : picks.filter((x) => x).join(' '), mode: 'type' } : { picks };
  return { picks, p, response, typed };
}
// The day's practice without the consolidation rule (1.0 sim): newDay still clears the day record.
export function endSession(S) { if (!S.A.consol) S.today = {}; }

// Synthetic trial spec (same fields the learner and flow read) for fast simulation; every Nth trial uses the
// real generator instead (see run.mjs). Crowd's options hold the other voices' words (typed 'masker', B9).
const SIZES = ['small', 'medium', 'large', 'hall'];
export function synthSpec(ES, ex, setting, ctx, r) {
  const E = ES.engine, meta = E.dialMeta[ex], lr = ctx.learner, ck = lr.ctxKey(ex, !!ctx.headphones);
  let cond = 'base', family = null;
  if (ex === 'crowd') cond = ck !== ex ? 'hp' : 'base';
  if (ex === 'far') { const i = Math.min(3, Math.floor(setting.dials.rt60 / 2.6)); cond = 'room:' + SIZES[(ctx.breadth >= 0.5 && r.next() < 0.4) ? Math.max(0, Math.min(3, i + (r.next() < 0.5 ? 1 : -1))) : i]; }
  if (ex === 'strange') { family = Object.keys(setting.dials).filter((k) => E.dialDef(ex, k) && E.dialDef(ex, k).family)[0]; cond = family === 'accent' ? 'accent:' + ['es', 'fr', 'zh', 'hi', 'ja'][Math.floor(r.next() * (1 + 4 * (ctx.breadth || 0)))] : family; }
  const k = meta.slots || 1, nOpt = ex === 'voices' ? E.dials.voices[0].values[setting.dials.cast || 0] : 4;
  const talkers = ex === 'crowd' ? E.dialDef('crowd', 'talkers').values[Math.round(setting.dials.talkers || 0)] : 0;
  const slots = [];
  for (let i = 0; i < k; i++) {
    const foils = {};
    for (let j = 1; j <= Math.min(talkers, nOpt - 1); j++) foils['o' + j] = 'masker';
    slots.push({ label: 's' + i, options: Array.from({ length: nOpt }, (_, j) => 'o' + j), answer: 'o0', foils });
  }
  if (ex === 'seek') slots[0] = { label: 'loc', kind: 'locate', answer: { x: 0, y: 0, r: 0.1 }, gamma: 0.03, options: [], foils: {} };
  return { id: 'syn', ex, setting: { dials: setting.dials, focus: setting.focus, anchor: setting.anchor, warmup: setting.warmup },
    question: { slots }, audio: { parts: [] }, feedback: {}, picture: {},
    meta: { ctxKey: ck, cond, family, offsetDb: Math.round(gauss(r) * 10) / 10, itemNoise: gauss(r), voices: ['syn.v' + Math.floor(r.next() * 30)] } };
}
