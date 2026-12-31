/* Earshot engine — controller.next(exId, ctx) → { dials, focus, anchor, warmup, p, target, ctxKey, family, … }.
   Edge (default): one focus dial at the edge (p ≈ 0.72), the other dials at comfort (component F = 0.92, i.e. a
   margin below their own thresholds, so every dimension advances); every 4th–5th trial and after two misses in a
   row an anchor (p ≈ 0.9: easy trials support learning and transfer: Hung & Seitz 2014, Liu et al. 2012); the first
   trials of a set and of a new condition are warm-ups (p ≈ 0.85; they do not move thresholds). Focus is chosen by
   recent learning progress plus an uncertainty bonus, with 20 % exploration (ZPDES-style bandit: R5 §1.3).
   Variety: same targets, focus uniform, variety at maximum. Focus: 60 % of trials on the dial behind the weakest
   probe (else the dial furthest below its prior). Free: caller's dial values, with a coach suggestion.
   Path: venue-ordered steps (path.js). Adaptation floor (Bradlow 2023): a plan below p = 0.65 (the switch cost
   included) eases the other dials, then the focus dial, to their easiest levels; only where even those are predicted
   below it is a trial planned there (a dial whose estimate says its easiest level is beyond the edge gets the focus now
   and then, to correct that estimate): about 0.5 % of trials in the Edge sims (fix round 4). Typed answers and six
   options are played only where the easiest plan with them clears the floor (answers.setFormat, room() below).
   1.3 (docs/dev/CONTRACTS-v1.3.md 2.3): a set may carry `hard` (Challenge: Hard, CHALLENGE below), `aim` (every scored
   trial at one chosen step of one dial, the other dials at comfort, no easy trials) and `warm` (how many warm-ups its
   length allows; flow.js). Where the pushed dial is at its hardest delivered step and the plan is still easy, a second dial
   goes past comfort (P2, pushSecond: out.second names it, and the learner lets it learn). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var C = function () { return E.items.common; };

  // Lab probe → the exercise dial that trains its condition (Focus mode). 1.1 (m6-lab, requests 2026-12-03): `open`
  // (typed sentences of held-out readers in four-talker babble) → Crowd's level dial, following one voice among
  // others; `space` (headphones: distracters with the target or at ±90°, the difference) → Crowd's spatial dial, which
  // exists only with headphones (headphones: true), so without them Focus mode trains like Edge (FC-02).
  var PROBE_MAP = { matrix: { ex: 'echo', dial: 'snr' }, digits: { ex: 'crowd', dial: 'tmr' }, twovoices: { ex: 'crowd', dial: 'similar' },
    rooms: { ex: 'far', dial: 'dist' }, newvoice: { ex: 'strange', dial: null }, story: { ex: 'echo', dial: 'details' },
    open: { ex: 'crowd', dial: 'tmr' }, space: { ex: 'crowd', dial: 'space', headphones: true } };
  var FAMILY_ORDER = ['accent', 'fast', 'phone', 'muffled', 'whisper', 'vocoded'];

  /* 1.3 P7 Challenge (PLAN-v1.3; R23 statement 5: no study found one best success rate for listening, so Hard is a choice
     and never the default). Hard plans at 0.65 instead of 0.72 and never under 0.60, with an easy trial after 5 or 6 edge
     trials instead of 3 or 4 (an easy trial after two misses stays). guard(lr, ex): 'normal' when the exercise's last edge
     answers (the 20 the record keeps, shares of words right) are on average below one half, else 'hard'; at Hard's own
     target chance trips it in about 4 % of windows (docs/dev/reviews/RV13-contracts.md K6). */
  var CHALLENGE = { HARD: { target: 0.65, floor: 0.60, gap: [5, 6] }, GUARD: { n: 20, below: 0.5 } };
  function guard(lr0, ex) {
    var a = ((E.lrOf(lr0).state.edge || {})[ex] || []).slice(-CHALLENGE.GUARD.n);
    return a.length >= CHALLENGE.GUARD.n && a.reduce(function (t, x) { return t + x; }, 0) / a.length < CHALLENGE.GUARD.below ? 'normal' : 'hard';
  }
  function M() { return E.model; }
  function lrOf(ctx) { return E.lrOf(ctx && ctx.learner); }
  // edge trials between two easy ones: 3 or 4 (Hard: 5 or 6), u in [0, 1)
  function gapOf(set, u) { var g = set && Array.isArray(set.gap) ? set.gap : [3, 4]; return u < 0.5 ? g[0] : g[1]; }
  function rnd(ctx) { return (ctx && ctx.rng) || ES.core.rng('controller'); }

  // Posterior cache for one decision (posteriors do not change while a trial is planned).
  function cached(lr, ex, ck) {
    var c = {};
    return { get: function (d) { return c[d.id] || (c[d.id] = lr.post(ex, d, ck)); } };
  }
  var PC = null;
  // E.model.plugIn (an experiment switch, off): plan with every component at its posterior mean instead of its expected
  // value over the posterior (RV11b-science M1, fix round 4: tests/sim/run.mjs --plug-in --calib-detail; not shipped on)
  function pin0(p) { return M().plugIn ? { m: p.m, s: 0, n: p.n, at: p.at } : p; }
  function comp(lr, ex, d, x, ck, zs) { return PC ? lr.compP(d, x, pin0(PC.get(d)), zs, 0) : M().plugIn ? lr.compP(d, x, pin0(lr.post(ex, d, ck)), zs, 0) : lr.compE(ex, d, x, ck, zs, 0); }
  function solv(lr, ex, d, need, ck, zs) { return PC ? lr.solveP(d, need, pin0(PC.get(d)), zs, 0) : M().plugIn ? lr.solveP(d, need, pin0(lr.post(ex, d, ck)), zs, 0) : lr.solve(ex, d, need, ck, zs, 0); }
  // p at the setting the generator will deliver (delivery limits, dials.js: e.g. Crowd with one other voice never
  // below 0 dB), so plans and predictions never count on a level that is not played (1.0.1, plan A1 interim)
  function dlv(ex, dials) { return E.deliver ? E.deliver(ex, dials) : dials; }
  // M4 answer formats (answers.js): a set with 6 options or typed answers plans with its floor (g) and its learned
  // offset on the hearing term (z, logits), so the edge stays at the target in every format (ctx.fmt = {z, g})
  var FMT = null;
  function gOf(lr, ex, dl) { var g = FMT ? (typeof FMT.g === 'function' ? FMT.g(dl) : FMT.g) : null; return typeof g === 'number' ? g : lr.gammaOf(ex, dl); }
  /* B-07 (M7 fix round; RV12-science M7): the plan's accuracy is calibrated per exercise, a constant offset on the
     hearing term (logits, E.model.cal[ex] in dials.js: positive = players do better than the uncalibrated model
     predicts), measured on simulated mixed learners in Edge (tests/sim/run.mjs --calib-why; tests/sim/calib.mjs on the
     stimuli as built, with changes and surprises) so that observed accuracy on edge trials lands at the target; anchors,
     warm-ups and the floor then mean what they say too. The learner's own estimates and predictions (learner.js, the
     game's and the Lab's) are not calibrated. E.model.calib === false turns it off (experiments). */
  function calOf(ex) { var md = M(), c = md.calib !== false && md.cal ? md.cal[ex] : 0; return typeof c === 'number' && isFinite(c) ? c : 0; }
  function zOn(F, z) { return z ? E.math.L(E.math.logit(Math.max(1e-9, Math.min(1 - 1e-9, F))) - z) : F; }
  /** B-07: an accuracy from the learner's own model (lr.predict at a setting) on the plan's calibrated scale: the same
      per-exercise offset on the hearing term over the guessing floor g (default: the learner's floor at `dials`). For
      flow's p of a setting the generator delivered instead of the plan's (Conversation, Repair, Far, Voices relax). */
  function calibrate(lr0, ex, p, dials, g) {
    var c = calOf(ex);
    if (!c || typeof p !== 'number' || !isFinite(p)) return p;
    var gg = typeof g === 'number' ? g : E.lrOf(lr0).gammaOf(ex, dials || {}), lp = M().lapse, F = (p - gg) / Math.max(1e-6, 1 - gg - lp);
    return F > 0 && F < 1 ? gg + (1 - gg - lp) * zOn(F, -c) : p;
  }
  function pAt(lr, ex, ck, act, dials, zs) {
    var dl = dlv(ex, dials), F = 1;
    for (var i = 0; i < act.length; i++) F *= comp(lr, ex, act[i], dl[act[i].id], ck, zs);
    if (FMT && FMT.share) return pMix(lr, ex, dl, F);
    F = zOn(F, (FMT && FMT.z ? FMT.z : 0) - calOf(ex));
    var g = gOf(lr, ex, dl);
    return g + (1 - g - M().lapse) * F;
  }
  // B-01 (answers.js typedOne): a share of the slots typed (the format's floor and offset), the rest tapped
  function pMix(lr, ex, dl, F) {
    var lp = M().lapse, g0 = lr.gammaOf(ex, dl), gt = gOf(lr, ex, dl), cal = calOf(ex), Fc = zOn(F, -cal), Ft = zOn(F, (FMT.z || 0) - cal);
    return (1 - FMT.share) * (g0 + (1 - g0 - lp) * Fc) + FMT.share * (gt + (1 - gt - lp) * Ft);
  }
  function needF(lr, ex, dials, p) {
    if (FMT && FMT.share) {                                          // pMix is increasing in F: bisection
      var lo = 1e-6, hi = 1 - 1e-6;
      if (pMix(lr, ex, dials, hi) <= p) return 1;
      if (pMix(lr, ex, dials, lo) >= p) return 0;
      for (var it = 0; it < 40; it++) { var mid = (lo + hi) / 2; if (pMix(lr, ex, dials, mid) < p) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    }
    var g = gOf(lr, ex, dials), f = (p - g) / (1 - g - M().lapse), z = (FMT && FMT.z ? FMT.z : 0) - calOf(ex);
    if (z) f = E.math.L(E.math.logit(Math.max(1e-6, Math.min(1 - 1e-6, f))) + z);
    return f;
  }
  function easiest(d) { return d.kind === 'ord' ? d.min : d.dir > 0 ? d.min : d.max; }
  function easier(d, a, b) { return typeof b !== 'number' ? a : d.kind === 'ord' || d.dir > 0 ? Math.min(a, b) : Math.max(a, b); }
  function hardest(d) { return d.kind === 'ord' ? d.max : d.dir > 0 ? d.max : d.min; }
  // The hardest value of d that is delivered with the other dials in `dials` (its own end without a limit).
  function hardOf(ex, d, dials) {
    var h = E.limits ? E.limits.hardAt(ex, d.id, dials) : null, end = hardest(d);
    if (h === null) return end;
    return d.dir > 0 ? Math.max(easiest(d), Math.min(end, h)) : Math.min(easiest(d), Math.max(end, h));
  }
  function towardEasy(d, x) {
    if (d.kind === 'ord') return Math.max(d.min, Math.min(d.max, Math.floor(x + 1e-9)));
    var s = d.step, v = d.dir > 0 ? Math.floor(x / s + 1e-9) * s : Math.ceil(x / s - 1e-9) * s;
    return Math.max(d.min, Math.min(d.max, Math.round(v * 1000) / 1000));
  }

  // Level for dial d so that p ≈ target, other dials fixed in `dials` (mutates dials[d.id]).
  function levelFor(lr, ex, ck, act, d, dials, target, rng, zs, safe) {
    var res = { saturated: false, floor: false };
    if (d.kind === 'ord') {
      var ps = [], top = hardOf(ex, d, dials);   // ladders stop at their hardest delivered level
      for (var i = d.min; i <= top; i++) { dials[d.id] = i; ps.push(pAt(lr, ex, ck, act, dials, zs)); }
      var x;
      if (ps[0] < target) { x = d.min; res.floor = true; }
      else if (ps[ps.length - 1] >= target) { x = top; res.saturated = true; }
      else {
        for (var j = 0; j < ps.length - 1; j++) {
          if (ps[j] >= target && ps[j + 1] < target) { var fr = (ps[j] - target) / Math.max(1e-6, ps[j] - ps[j + 1]); x = d.min + j + (!safe && rng.next() < fr ? 1 : 0); break; }
        }
      }
      dials[d.id] = x;
    } else {
      var others = 1, dl = dlv(ex, dials), hard = hardOf(ex, d, dials);
      for (var k = 0; k < act.length; k++) if (act[k] !== d) others *= comp(lr, ex, act[k], dl[act[k].id], ck, zs);
      var need = needF(lr, ex, dl, target) / Math.max(1e-6, others);
      var xc;
      if (need >= 0.999) { xc = easiest(d); res.floor = true; }
      else if (need <= 0.001) { xc = hard; res.saturated = true; }
      else xc = solv(lr, ex, d, need, ck, zs);
      var snapped = safe ? towardEasy(d, xc) : lr.snap(d, xc);
      if (d.dir * (snapped - hard) > 0) snapped = hard;        // a delivery limit (e.g. 0 dB with one other voice)
      if (snapped === hard && (d.dir > 0 ? xc > hard : xc < hard)) res.saturated = true;
      if (snapped === easiest(d) && (d.dir > 0 ? xc < easiest(d) : xc > easiest(d))) res.floor = true;
      dials[d.id] = snapped;
    }
    res.p = pAt(lr, ex, ck, act, dials, zs);
    return res;
  }
  function comfortOf(lr, ex, ck, d, zs) { return towardEasy(d, solv(lr, ex, d, M().fc, ck, zs)); }
  // Every dial eased by the same share so that the product reaches p (anchors, warm-ups).
  function pinnedF(lr, ex, ck, act, pins, zs) {
    var F = 1; act.forEach(function (d) { if (pins[d.id] !== undefined) F *= comp(lr, ex, d, pins[d.id], ck, zs); });
    return F;
  }
  function equalShare(lr, ex, ck, act, p, zs, fixed, fDiv) {
    var dials = {}, n = act.length;
    act.forEach(function (d) { dials[d.id] = easiest(d); });
    if (fixed) Object.keys(fixed).forEach(function (k) { dials[k] = fixed[k]; });
    var each = Math.pow(Math.max(0.01, Math.min(0.999, needF(lr, ex, dials, p) / Math.max(0.05, fDiv || 1))), 1 / Math.max(1, n));
    act.forEach(function (d) { dials[d.id] = towardEasy(d, solv(lr, ex, d, Math.min(0.999, each), ck, zs)); });
    return dials;
  }

  // ---- family choice (exclusive dials, Strange): new families start blocked, then interleave once accuracy holds
  function famStats(lr, ex, fam) {
    var st = lr.state.cond, n = 0, acc = 0, w = 0;
    Object.keys(st).forEach(function (k) {
      if (k === ex + ':' + fam || k.indexOf(ex + ':' + fam + ':') === 0) { n += st[k].n; acc += st[k].acc * st[k].n; w += st[k].n; }
    });
    return { n: n, acc: w ? acc / w : 0.5 };
  }
  // A venue set holds its condition: set.family, or the family of its focus dial (flow.start(ex, {focus:'phone'})).
  function setFamily(ex, set) {
    if (set && typeof set.family === 'string') return set.family;
    var d = set && typeof set.focus === 'string' ? E.dialDef(ex, set.focus) : null;
    return d && d.family ? d.family : null;
  }
  function pinnedSet(set) { return !!(set && ((set.pin && Object.keys(set.pin).length) || typeof set.family === 'string' || typeof set.focus === 'string')); }
  function chooseFamily(ex, ctx, mode) {
    var lr = lrOf(ctx), rng = rnd(ctx), set = ctx.set || {}, fams = E.dials[ex].filter(function (d) { return d.family; }).map(function (d) { return d.family; });
    var order = FAMILY_ORDER.filter(function (f) { return fams.indexOf(f) >= 0; });
    // a family that is a live kind (D9's uneven talker) joins once its kind has entered this context (stage.js)
    if (E.stage) Object.keys(E.stage.FAMILY_KIND).forEach(function (f) { if (fams.indexOf(f) >= 0 && set.sched && E.stage.liveOn(lr, lr.ctxKey(ex, false), E.stage.FAMILY_KIND[f])) order.push(f); });
    if (ctx.family && fams.indexOf(ctx.family) >= 0) return ctx.family;
    var sf = setFamily(ex, set);
    if (sf && fams.indexOf(sf) >= 0) return sf;
    if (set.block && set.block.left > 0 && fams.indexOf(set.block.family) >= 0) { set.block.left--; return set.block.family; }
    var acquired = order.filter(function (f) { var s = famStats(lr, ex, f); return s.n >= 8 && s.acc >= 0.62; });
    var fresh = order.filter(function (f) { return acquired.indexOf(f) < 0; });
    var rec = lr.state.recent[ex] || [], hold = rec.length >= 8 && rec.slice(-10).reduce(function (a, b) { return a + b; }, 0) / Math.min(10, rec.length) >= 0.7;
    var breadth = ctx.breadth !== undefined ? ctx.breadth : (lr.state.breadth[ex] === undefined ? 0.2 : lr.state.breadth[ex]);
    var nRot = Math.max(1, M().fams || 1, Math.round(1 + breadth * (order.length - 1)));
    var startNew = fresh.length && (!acquired.length || (hold && acquired.length < nRot) || (mode === 'variety' && hold));
    var inBlock = fresh.filter(function (f) { return famStats(lr, ex, f).n > 0; });
    if (startNew || (!acquired.length && inBlock.length)) {
      var f0 = inBlock[0] || fresh[0];
      set.block = { family: f0, left: 7 };
      return f0;
    }
    var rot = acquired.slice(0, Math.max(1, nRot));
    if (mode === 'variety') { var alt = rot.filter(function (f) { return f !== set.lastFamily; }); return C().pick(rng, alt.length ? alt : rot); }
    if (mode === 'focus' && rng.next() < 0.6) {
      return rot.slice().sort(function (a, b) { return z(lr, ex, a, ex) - z(lr, ex, b, ex); })[0];
    }
    return bandit(lr, ex, ex, rot.map(function (f) { return E.dials[ex].filter(function (d) { return d.family === f; })[0]; }), rng).family;
  }
  // Trials seen in this exercise's context (Crowd keeps headphone and plain contexts apart).
  function exposureN(lr, ex, ck) {
    var st = lr.state.cond, n = 0;
    if (E.dialMeta[ex] && E.dialMeta[ex].hpContext) return ((st[ex + ':' + (ck !== ex ? 'hp' : 'base')]) || { n: 0 }).n;
    Object.keys(st).forEach(function (k) { if (k.indexOf(ex + ':') === 0) n += st[k].n; });
    return n;
  }
  function z(lr, ex, id, ck) { var d = E.dialDef(ex, id), p = lr.post(ex, d, ck); return (p.m - d.prior.m) * d.dir / d.prior.s; }

  // Learning-progress bandit over candidate dials.
  function bandit(lr, ex, ck, cands, rng) {
    if (cands.length === 1 || rng.next() < 0.2) return C().pick(rng, cands);
    var st = lr.state, scores = cands.map(function (d) {
      var r = st.dials[ck + '.' + d.id] || {}, h = r.h || [], p = lr.post(ex, d, ck);
      var lp = h.length >= 2 ? Math.max(0, h[h.length - 1] - h[Math.max(0, h.length - 4)]) : 0.3;
      var u = Math.min(1.5, d.slope * p.s), stale = Math.min(30, st.n - (r.lf || 0)) / 30;
      return 2 * lp + 0.5 * u + 0.4 * stale;
    });
    var mx = Math.max.apply(null, scores), w = scores.map(function (s) { return Math.exp((s - mx) / 0.25); });
    return C().weighted(rng, cands, w);
  }

  function next(ex, ctx) {
    ctx = ctx || {};
    var lr0 = lrOf(ctx), prev = PC, prevF = FMT, Lm = E.limits, prevCap = Lm ? Lm.cap : null;
    PC = cached(lr0, ex, lr0.ctxKey(ex, !!ctx.headphones));
    FMT = ctx.fmt && (ctx.fmt.z || ctx.fmt.share || typeof ctx.fmt.g === 'number' || typeof ctx.fmt.g === 'function') ? ctx.fmt : null;
    // 1.2 A3: a set whose switches dial is on plays at most three talkers in Crowd (scene.js talkerCap; dials.js LIMITS)
    var tc = E.scene && ctx.set ? E.scene.talkerCap(ctx.set, ex) : null;
    if (Lm) Lm.cap = tc !== null ? { talkers: tc } : null;
    try { return nextRaw(ex, ctx); } finally { PC = prev; FMT = prevF; if (Lm) Lm.cap = prevCap; }
  }
  // Set counters: the flow runner keeps them itself (ctx.set.__flow); other callers pass the planner's set plus
  // ctx.index and ctx.prev (last results), and the counters live in a hidden memo on that set object.
  function setView(ctx, lr, ex) {
    var raw = ctx.set;
    if (raw && raw.__flow) return raw;
    var m = E.items.common.memo(ctx), idx = typeof ctx.index === 'number' ? ctx.index : (m.i || 0), prev = ctx.prev || [];
    if (m.lastAnchor === undefined) { m.lastAnchor = -1; m.anchorGap = 3 + (ES.core.hash(String((raw && raw.exId) || ex) + ':' + lr.state.n) % 2); }
    var misses = 0;
    for (var k = prev.length - 1; k >= 0; k--) { if ((+prev[k].prop || 0) < 0.5) misses++; else break; }
    m.i = idx; m.sinceAnchor = idx - m.lastAnchor - 1; m.misses = misses;
    m.kind = (raw && raw.kind) || m.kind || 'normal'; m.hint = (raw && raw.hint) || m.hint || null;
    m.pin = (raw && raw.pin) || null; m.focus = raw && typeof raw.focus === 'string' ? raw.focus : null;
    m.family = raw && typeof raw.family === 'string' ? raw.family : null;
    m.aim = (raw && raw.aim) || null; m.hard = !!(raw && raw.hard);
    if (raw && typeof raw.warm === 'number') m.warm = raw.warm;
    return m;
  }
  function effBreadth(lr, ex, mode, ctx) {
    if (mode === 'variety') return 1;
    if (typeof ctx.breadthOverride === 'number') return ctx.breadthOverride;
    var b = lr.state.breadth[ex];
    return b === undefined ? 0.2 : b;
  }
  // Focus mode has a target once the Lab names a weakest check-in it maps to (PROBE_MAP); until then it trains
  // exactly like Edge (FINAL-CHECK FC-02: Settings, Home and the guide say so)
  /** The Focus target for a Lab context ({weakest}), or null; a probe whose condition needs headphones counts only
      with them (hp undefined: not known, counted). */
  function targetOf(lab, hp) { var t = lab && lab.weakest && PROBE_MAP[lab.weakest]; return t && (!t.headphones || hp !== false) ? t : null; }
  function hasTarget(lab, hp) { return !!targetOf(lab, hp); }
  function nextRaw(ex, ctx) {
    var lr = lrOf(ctx), rng = rnd(ctx), md = M(), mode = ctx.mode || 'edge';
    // 1.2 E1 Wild Night (wild.js): planned at the night's eased target (about 80 % predicted correct, a surprise's and a
    // change's costs included, as in scheduled sets: decide), as Edge otherwise; E2 Storm plans as Edge (its scene costs
    // make it easier where it changes more)
    if (mode === 'wild') md = Object.assign({}, md, { target: E.wild ? E.wild.P.TARGET : 0.8 });
    if (mode === 'storm' || mode === 'wild') mode = 'edge';
    if (mode === 'focus' && !hasTarget(ctx.lab, !!ctx.headphones)) mode = 'edge';
    var set = setView(ctx, lr, ex), meta = E.dialMeta[ex] || {};
    if (set.hard) md = Object.assign({}, md, { target: CHALLENGE.HARD.target, floor: CHALLENGE.HARD.floor });    // 1.3 P7
    // Path's staged steps run normal sets; a venue set (pins, focus dial or family) keeps its condition at the edge, and
    // so does an exercise without a path (Conversation: path.has; RV11b-code H2b)
    if (mode === 'path' && E.path && E.path.next && !pinnedSet(set) && (!E.path.has || E.path.has(ex))) return label(ex, E.path.next(ex, ctx), set);
    var ck = lr.ctxKey(ex, !!ctx.headphones), zs = lr.zStar(ex, ck), breadth = effBreadth(lr, ex, mode, ctx);
    var aimed = set.aim ? E.dialDef(ex, set.aim.dial) : null;
    var family = !meta.families ? null : aimed && aimed.family ? aimed.family : runFamily(ex, { learner: lr, rng: rng, set: set, breadth: breadth, family: ctx.family, lab: ctx.lab }, mode);
    var out0 = decide(ex, ctx, lr, rng, md, set, mode, meta, ck, zs, family);
    out0.dials = dlv(ex, out0.dials);      // the plan names what will be played (p was computed for it in pAt)
    out0.breadth = breadth;
    if (out0.anchor) { set.lastAnchor = set.i || 0; set.anchorGap = gapOf(set, rng.next()); }
    if (out0.family) set.lastFamily = out0.family;
    return label(ex, out0, set);
  }
  // 1.1 (plan B2): every decision names its condition (shown before the trial) and the stage that scheduled it.
  function label(ex, out, set) {
    if (!out || !E.stage) return out;
    if (out.path) {
      // Path: the condition is the step's place on the path (a venue stage), named as the path names it
      var pl = String(out.path.srcLabel || out.path.label || '').split(' · ')[0];
      out.cond = { id: ex + ':path:' + (out.path.src >= 0 ? out.path.src : out.path.i), label: pl, family: 'path', kind: 'confusable' };
      out.stage = out.path.mix ? 'runs' : 'blocked';
      return out;
    }
    out.cond = E.stage.condOf(ex, out.focus, out.dials ? out.dials[out.focus] : null, out.family);
    out.stage = set && set.sched ? E.stage.stageFor(set, out.cond) : out.path ? 'blocked' : null;
    return out;
  }
  // Strange in a scheduled set: the family is the run's condition, held for the run (B2); 1.0's choice otherwise.
  function runFamily(ex, c, mode) {
    var set = c.set;
    if (!set || !set.sched) return chooseFamily(ex, c, mode);
    if (set.run && set.run.left > 0 && set.run.family) return set.run.family;
    var fk = set.sched.forceKind && E.stage.kindFamily(ex, set.sched.forceKind);
    if (fk && !set.forcedKind) { set.forcedKind = true; set.newFamilyBlock = 1e9; return fk; }   // a kind that enters gets its first set
    var f = chooseFamily(ex, c, mode);
    set.newFamilyBlock = set.block && set.block.family === f ? set.block.left + 1 : 0;
    if (set.block) set.block.left = 0;
    return f;
  }
  function decide(ex, ctx, lr, rng, md, set, mode, meta, ck, zs, family) {
    var act = lr.active(ex, { ctxKey: ck, family: family });
    var out = { ex: ex, ctxKey: ck, family: family, anchor: false, warmup: false, mode: mode };
    // overnight re-test: yesterday's hardest condition (the caller avoids yesterday's voices)
    if (set.kind === 'overnight' && set.hint && (set.i || 0) < 3 && (!family || set.hint.family === family || meta.families)) {
      var hd = JSON.parse(JSON.stringify(set.hint.dials || {}));
      if (meta.families && set.hint.family) { family = out.family = set.hint.family; act = lr.active(ex, { ctxKey: ck, family: family }); }
      act.forEach(function (d) { if (hd[d.id] === undefined) hd[d.id] = comfortOf(lr, ex, ck, d, zs); });
      out.dials = pick(act, hd); out.focus = set.hint.focus || act[0].id; out.overnight = true;
      out.p = pAt(lr, ex, ck, act, out.dials, zs);
      var fl0 = set.hard ? M().floor : md.floor;                       // a measurement: Challenge has no say in it
      if (out.p < fl0) {
        // keep yesterday's hardest level on its dial; ease the others, then that dial only as far as the floor needs
        act.forEach(function (d) { if (d.id !== out.focus) out.dials[d.id] = easiest(d); });
        out.p = pAt(lr, ex, ck, act, out.dials, zs);
        if (out.p < fl0) { var r1 = levelFor(lr, ex, ck, act, E.dialDef(ex, out.focus), out.dials, fl0, rng, zs, true); out.p = r1.p; }
      }
      out.target = out.p;
      return out;
    }
    var condN = family ? famStats(lr, ex, family).n : exposureN(lr, ex, ck);
    // 1.3 P1a: the flow gives a set the warm-ups its length allows (flow.js warmups); 1.0's 2 (3 after days away) for a caller without it
    var setWarm = typeof set.warm === 'number' ? set.warm : set.kind === 'fresh' ? 3 : 2;
    out.warmup = (set.i || 0) < setWarm || condN < 4;
    out.anchor = !out.warmup && ((set.sinceAnchor || 0) >= (set.anchorGap || 4) || (set.misses || 0) >= 2);
    var dials;
    if (mode === 'free') {
      dials = {};
      var ov = ctx.overrides || {};
      act.forEach(function (d) { dials[d.id] = ov[d.id] !== undefined ? lr.snap(d, ov[d.id]) : comfortOf(lr, ex, ck, d, zs); });
      out.focus = Object.keys(ov).filter(function (k) { return dials[k] !== undefined; })[0] || act[0].id;
      out.dials = dials; out.p = pAt(lr, ex, ck, act, dials, zs); out.target = md.target; out.warmup = false; out.anchor = false;
      var fd = E.dialDef(ex, out.focus), trial = JSON.parse(JSON.stringify(dials));
      var r0 = levelFor(lr, ex, ck, act, fd, trial, md.target, ES.core.rng('coach'), zs);
      out.coach = { dial: out.focus, value: trial[out.focus], p: Math.round(r0.p * 100) / 100 };
      return out;
    }
    var pins = pinsOf(set, act, lr);
    liveHold(ex, act, pins, lr, ck, set);
    var free = act.filter(function (d) { return pins[d.id] === undefined; });
    if (Object.keys(pins).length) out.pinned = pins;
    if (set.aim) { var am = aimPlan(ex, lr, ck, act, free, pins, set.aim, md, zs, out); if (am) return am; }
    if (set.sched && E.stage) return decideRun(ex, ctx, lr, rng, md, set, mode, ck, zs, family, act, pins, free, out);
    // 1.2 (RV12-science M4): an unscheduled set with sudden events or scene changes (Wild Night) is planned with their
    // costs as scheduled sets are, so the accuracy expected with them stays at the target and above the floor, and
    // flow logs the plan with them (out.ev, out.scn)
    var xc = xcost(set, lr, ex, out), mdx = xc ? Object.assign({}, md, { floor: Math.min(md.anchor, md.floor + xc) }) : md;
    if (out.warmup || out.anchor) {
      var tp = out.warmup ? md.warm : md.anchor, tpx = xc ? Math.min(EV_TOP, tp + xc) : tp;
      dials = free.length ? equalShare(lr, ex, ck, free, tpx, zs, pins, pinnedF(lr, ex, ck, act, pins, zs)) : {};
      Object.keys(pins).forEach(function (id) { dials[id] = pins[id]; });
      out.focus = set.focus && dials[set.focus] !== undefined ? set.focus : (ctx.lastFocus && dials[ctx.lastFocus] !== undefined) ? ctx.lastFocus : (free[0] || act[0]).id;
      if (family) out.focus = act.filter(function (d) { return d.family; })[0].id;
      out.dials = dials; out.target = tp; out.p = pAt(lr, ex, ck, act, dials, zs);
      if (out.p < mdx.floor && Object.keys(pins).length) easePins(lr, ex, ck, act, dials, pins, mdx, zs, out);
      if (out.p < mdx.floor) out.floor = true; // even the easiest levels are predicted below the floor
      return out;
    }
    // (the night's eased target leaves an anchor's 0.9 little room above it: up to EV_TOP, as anchors with an event)
    if (xc) mdx.target = Math.min(EV_TOP, md.target + xc);
    // edge trial: decide the focus among dials that can still be pushed (not saturated, not floored)
    var comfort = {};
    act.forEach(function (d) { comfort[d.id] = pins[d.id] !== undefined ? pins[d.id] : comfortOf(lr, ex, ck, d, zs); });
    var cands = free.length ? free : act;
    if (set.focus && cands.some(function (d) { return d.id === set.focus; })) cands = cands.filter(function (d) { return d.id === set.focus; });
    var chosen = choose(lr, ex, ck, probeAll(lr, ex, ck, act, cands, comfort, mdx.target, rng, zs), ctx, family, mode, rng, mdx);
    dials = chosen.dials;
    out.focus = chosen.d.id; out.p = chosen.r.p; out.target = md.target;
    // the night's eased target with a surprise's or a change's cost can lie beyond the focus dial's easiest level with
    // the other dials at comfort: they then ease too (equal shares, as for an anchor), never past their comfort the
    // other way, so the night sits at its target on every trial kind (RV12-science M4)
    if (xc && chosen.r.floor && out.p < mdx.target - 0.005) {
      var oth = free.filter(function (d) { return d !== chosen.d; }), fx = {};
      Object.keys(pins).forEach(function (k) { fx[k] = pins[k]; });
      fx[chosen.d.id] = dials[chosen.d.id];
      if (oth.length) {
        var eq = equalShare(lr, ex, ck, oth, mdx.target, zs, fx, pinnedF(lr, ex, ck, act, fx, zs));
        oth.forEach(function (d) { dials[d.id] = easier(d, dials[d.id], eq[d.id]); });
        out.p = pAt(lr, ex, ck, act, dials, zs);
      }
    }
    if (out.p < mdx.floor) {
      // adaptation floor: ease the other free dials, then pinned dials one step at a time, then the focus dial
      act.forEach(function (d) { if (d !== chosen.d && pins[d.id] === undefined) dials[d.id] = easiest(d); });
      var r2 = levelFor(lr, ex, ck, act, chosen.d, dials, mdx.target, rng, zs, true);
      out.p = r2.p;
      if (out.p < mdx.floor && Object.keys(pins).length) { easePins(lr, ex, ck, act, dials, pins, mdx, zs, out); var r3 = levelFor(lr, ex, ck, act, chosen.d, dials, mdx.target, rng, zs, true); out.p = r3.p; }
      if (out.p < mdx.floor) { dials[chosen.d.id] = easiest(chosen.d); out.p = pAt(lr, ex, ck, act, dials, zs); out.floor = true; }
    }
    if (chosen.r.saturated) out.saturated = true;
    out.dials = dials;
    return out;
  }
  /* 1.3 S4 an aimed set (CONTRACTS-v1.3 2.3): every scored trial at aim.at on aim.dial, the other dials at comfort (a dial
     whose step keeps `at` from being delivered goes to its easiest step); no easy trials between; the warm-up is an easy
     trial that never goes past `at`. A plan under the floor carries the flag: the player chose the step (offered from an
     expected 55 % right: planner.aim). */
  function aimPlan(ex, lr, ck, act, free, pins, aim, md, zs, out) {
    var ad = act.filter(function (d) { return d.id === aim.dial; })[0], dials = {};
    if (!ad || typeof aim.at !== 'number') return null;
    var at = lr.snap(ad, aim.at);
    out.focus = ad.id; out.anchor = false; out.aim = true;
    if (out.warmup) {
      dials = free.length ? equalShare(lr, ex, ck, free, md.warm, zs, pins, pinnedF(lr, ex, ck, act, pins, zs)) : {};
      Object.keys(pins).forEach(function (id) { dials[id] = pins[id]; });
      dials[ad.id] = easier(ad, dials[ad.id], at);
    } else act.forEach(function (d) { dials[d.id] = d === ad ? at : pins[d.id] !== undefined ? pins[d.id] : comfortOf(lr, ex, ck, d, zs); });
    if (!out.warmup) act.forEach(function (d) {
      var h = E.limits ? E.limits.hardAt(ex, ad.id, dials) : null;
      if (d !== ad && h !== null && ad.dir * (at - h) > 1e-9) { var keep = dials[d.id]; dials[d.id] = easiest(d); if (E.limits.hardAt(ex, ad.id, dials) === h) dials[d.id] = keep; }
    });
    out.dials = dials; out.p = pAt(lr, ex, ck, act, dials, zs); out.target = out.warmup ? md.warm : out.p;
    if (!out.warmup && out.p < md.floor) out.floor = true;
    return out;
  }
  // Live-voice dials (D9) stay at their first step (the always-on floor only) until their kind has entered this
  // exercise context (stage.js); pinned dials are never focus candidates. Path and Free mode set them themselves.
  function liveHold(ex, act, pins, lr, ck, set) {
    if (!E.stage) return;
    act.forEach(function (d) {
      if (!E.stage.isLive(d) || pins[d.id] !== undefined) return;
      if (!set.sched || !E.stage.liveOn(lr, ck, E.stage.liveId(d))) pins[d.id] = d.kind === 'ord' ? d.min : easiest(d);
    });
  }
  // Candidates for the focus at the comfort setting, each pushed to the target (as 1.0's edge choice).
  function probeAll(lr, ex, ck, act, cands, comfort, target, rng, zs) {
    return cands.map(function (d) {
      var tr = JSON.parse(JSON.stringify(comfort)), r = levelFor(lr, ex, ck, act, d, tr, target, rng, zs);
      return { d: d, r: r, dials: tr };
    });
  }
  // 1.0's choice of the focus among probed candidates (forced focus, family, Variety, Focus, bandit). A dial whose
  // estimate says even its easiest level is beyond the edge gets the focus now and then (12 %; at its easiest level,
  // the others eased): only its own focus trials can correct that estimate.
  function choose(lr, ex, ck, probe, ctx, family, mode, rng, md) {
    var floored = probe.filter(function (q) { return q.r.floor && q.r.p < md.floor && !q.d.family; });
    var ok = probe.filter(function (q) { return !(q.r.saturated && q.r.p > md.target + 0.06) && !(q.r.floor && q.r.p < md.floor); });
    if (floored.length && (!ok.length || rng.next() < 0.12)) ok = floored;
    if (!ok.length) ok = probe;
    var forced = ctx.forceFocus ? ok.filter(function (q) { return q.d.id === ctx.forceFocus; })[0] : null;
    if (forced && rng.next() < 0.7) return forced;
    if (family) return ok.filter(function (q) { return q.d.family === family; })[0] || ok[0];
    if (mode === 'variety') return C().pick(rng, ok);
    if (mode === 'focus' && rng.next() < 0.6) {
      var trainable = ok.filter(function (q) { return !(q.r.floor && q.r.p < md.floor); });
      return focusPick(lr, ex, ck, trainable.length ? trainable : ok, ctx.lab);
    }
    var bd = bandit(lr, ex, ck, ok.map(function (q) { return q.d; }), rng);
    return ok.filter(function (q) { return q.d === bd; })[0];
  }
  /* 1.1 scheduled sets (plan B2, B3): the focus dial and, where its steps are conditions, its step are chosen at the
     start of a run and held for the run (blocked: the set; runs: 5–8 trials; random: one trial). Warm-ups and anchors
     stay inside the run's condition: confusable steps are held and the other dials eased. A new run may be a short
     review of a mastered level (B3). A switch of condition outside the blocked stage is planned easier by the
     measured switch cost; a set that widens variety never plans an edge level beyond the one it started with. */
  function decideRun(ex, ctx, lr, rng, md, set, mode, ck, zs, family, act, pins, free, out) {
    var S = E.stage, sched = set.sched, comfort = {}, dials;
    act.forEach(function (d) { comfort[d.id] = pins[d.id] !== undefined ? pins[d.id] : comfortOf(lr, ex, ck, d, zs); });
    var run = set.run, cands = free.length ? free : act;
    if (out.warmup) {
      // warm-ups ease every free dial, as in 1.0 (getting into the task); the run starts with the first trial after them
      var evw = xcost(set, lr, ex, out);
      var wd = free.length ? equalShare(lr, ex, ck, free, Math.min(EV_TOP, md.warm + evw), zs, pins, pinnedF(lr, ex, ck, act, pins, zs)) : {};
      Object.keys(pins).forEach(function (id) { wd[id] = pins[id]; });
      out.focus = run && run.left > 0 && wd[run.dial] !== undefined ? run.dial : set.focus && wd[set.focus] !== undefined ? set.focus : (free[0] || act[0]).id;
      if (family) out.focus = act.filter(function (x) { return x.family; })[0].id;
      out.dials = wd; out.target = md.warm; out.p = pAt(lr, ex, ck, act, wd, zs);
      var mdw = evw ? Object.assign({}, md, { floor: Math.min(md.anchor, md.floor + evw) }) : md;
      if (out.p < mdw.floor && Object.keys(pins).length) easePins(lr, ex, ck, act, wd, pins, mdw, zs, out);
      if (out.p < mdw.floor) out.floor = true;
      return out;
    }
    var alive = run && run.left > 0 && (!family || run.family === family) && cands.some(function (d) { return d.id === run.dial; });
    if (!alive) run = set.run = newRun(ex, ctx, lr, rng, md, set, mode, ck, zs, family, act, cands, comfort);
    // a held step that the player keeps missing comes one step down (blocked runs last the whole set; RV11-play P1);
    // flow.answer keeps the run's last outcomes (run.res: 1 right, 0 a miss)
    if (run.level !== null && run.len >= 99 && !run.review && Array.isArray(run.res) && run.res.length >= STEP_DOWN.of) {
      var rd = E.dialDef(ex, run.dial), last = run.res.slice(-STEP_DOWN.of), miss = last.filter(function (x) { return !x; }).length;
      var low = rd && S.isLive(rd) ? rd.min + 1 : rd ? rd.min : 0;
      if (rd && miss >= STEP_DOWN.misses && run.level > low) { run.level--; run.res = []; run.down = (run.down || 0) + 1; out.stepDown = true; }
    }
    run.left--; run.n++;
    out.focus = run.dial; out.run = { n: run.n, len: Math.min(run.len, 99), review: !!run.review };
    var d = E.dialDef(ex, run.dial), cnd = S.condOf(ex, run.dial, run.level !== null ? run.level : comfort[run.dial], family);
    var prev = set.prevCond, stg = S.stageFor(set, cnd), swc = prev && prev.id !== cnd.id && stg !== 'blocked' && cnd.kind === 'confusable' ? swCost(lr, ex, ck, cnd) : 0;
    var evc = xcost(set, lr, ex, out);
    if (out.anchor || run.review) {
      // an easy trial inside the condition: hold the run's step and the other dials' confusable steps, ease the rest
      var hold = {}, tp = Math.min(EV_TOP, md.anchor + evc);
      Object.keys(pins).forEach(function (k) { hold[k] = pins[k]; });
      if (run.level !== null) hold[run.dial] = run.level;
      act.forEach(function (x) { if (hold[x.id] === undefined && x.id !== run.dial && S.holdsLevel(ex, x.id, comfort[x.id]) && S.kindOfDial(ex, x.id, comfort[x.id]) === 'confusable') hold[x.id] = comfort[x.id]; });
      var ease = act.filter(function (x) { return hold[x.id] === undefined; });
      dials = ease.length ? equalShare(lr, ex, ck, ease, tp, zs, hold, pinnedF(lr, ex, ck, act, hold, zs)) : {};
      Object.keys(hold).forEach(function (k) { dials[k] = hold[k]; });
      out.dials = dials; out.target = tp; out.p = pAt(lr, ex, ck, act, dials, zs);
      var heldPins = {}; Object.keys(hold).forEach(function (k) { if (pins[k] === undefined) heldPins[k] = hold[k]; });
      var mda = evc ? Object.assign({}, md, { floor: Math.min(md.anchor, md.floor + evc) }) : md;
      if (out.p < mda.floor && Object.keys(heldPins).length) easePins(lr, ex, ck, act, dials, heldPins, mda, zs, out);
      if (out.p < mda.floor && Object.keys(pins).length) easePins(lr, ex, ck, act, dials, pins, mda, zs, out);
      if (out.p < mda.floor) out.floor = true;
      if (run.review) out.review = true;
      // 1.3 C-08: what a sudden event costs is paid by this trial alone, never by the run's held step (below: nor by the caps)
      if (run.level !== null && dials[run.dial] !== run.level && !out.ev) run.level = dials[run.dial];
      return out;
    }
    dials = JSON.parse(JSON.stringify(comfort));
    // the floor holds for the accuracy the plan expects, the switch cost included (fix round 4: RV11b-science H2 found
    // trials planned at or above 0.65 whose switch cost took them below it)
    var target = Math.min(md.anchor, md.target + swc + evc), fl = Math.min(md.anchor, md.floor + swc + evc), mf = { floor: fl };
    if (run.level !== null) {
      dials[run.dial] = run.level;
      out.p = pAt(lr, ex, ck, act, dials, zs);
      // the step is the condition; the exercise's dB dial carries the staircase inside it, so every condition is
      // planned at the same target (R7 §13.5; Nahum 2010: configuration fixed, level adaptive)
      var prim = E.dialMeta[ex] && E.dialMeta[ex].primary, pd = prim && prim !== run.dial && pins[prim] === undefined ? E.dialDef(ex, prim) : null;
      // without a dB dial, the first ladder dial whose steps are levels (Repair: the lost part of the word)
      if (!pd || act.indexOf(pd) < 0) pd = act.filter(function (x) { return x !== d && pins[x.id] === undefined && S.kindOfDial(ex, x.id, dials[x.id]) === 'level'; })[0] || null;
      if (pd && act.indexOf(pd) >= 0) {
        prim = pd.id;
        var rp = levelFor(lr, ex, ck, act, pd, dials, target, rng, zs);
        out.p = rp.p; out.primary = prim;
        if (rp.saturated) out.saturated = true;
        if (set.capLevels) {
          if (!set.caps) set.caps = {};
          if (set.caps[prim] === undefined) { if (!out.ev) set.caps[prim] = dials[prim]; }
          else if (pd.dir * (dials[prim] - set.caps[prim]) > 0) { dials[prim] = set.caps[prim]; out.p = pAt(lr, ex, ck, act, dials, zs); out.capped = true; }
        }
      }
      if (out.p < fl) {
        act.forEach(function (x) { if (x !== d && pins[x.id] === undefined) dials[x.id] = easiest(x); });
        out.p = pAt(lr, ex, ck, act, dials, zs);
        var lowest = S.isLive(d) ? d.min + 1 : d.min;          // a live kind stays at a moving step (RV11-play P2)
        while (out.p < fl && dials[run.dial] > lowest) { dials[run.dial]--; if (!out.ev) run.level = dials[run.dial]; out.p = pAt(lr, ex, ck, act, dials, zs); }
        if (out.p < fl) out.floor = true;
      }
    } else {
      var r = levelFor(lr, ex, ck, act, d, dials, target, rng, zs);
      out.p = r.p;
      if (r.saturated) out.saturated = true;
      if (out.p < fl) {
        act.forEach(function (x) { if (x !== d && pins[x.id] === undefined) dials[x.id] = easiest(x); });
        var r2 = levelFor(lr, ex, ck, act, d, dials, target, rng, zs, true);
        out.p = r2.p;
        if (out.p < fl && Object.keys(pins).length) { easePins(lr, ex, ck, act, dials, pins, mf, zs, out); out.p = levelFor(lr, ex, ck, act, d, dials, target, rng, zs, true).p; }
        if (out.p < fl) { dials[d.id] = easiest(d); out.p = pAt(lr, ex, ck, act, dials, zs); out.floor = true; }
      }
    }
    if (out.saturated && !out.capped && out.p > target + M().second.over) pushSecond(lr, ex, ck, act, d, dials, pins, set, out, target, fl, zs);
    // difficulty or variety, never both: a set that widened keeps each edge level at most where it started
    if (set.capLevels) {
      if (!set.caps) set.caps = {};
      if (set.caps[d.id] === undefined) { if (!out.ev) set.caps[d.id] = dials[d.id]; }
      else if (d.dir * (dials[d.id] - set.caps[d.id]) > 0) { dials[d.id] = set.caps[d.id]; if (run.level !== null) run.level = dials[d.id]; out.p = pAt(lr, ex, ck, act, dials, zs); out.capped = true; }
    }
    out.target = md.target;
    if (swc > 0) out.sw = Math.round(swc * 1000) / 1000;
    out.dials = dials;
    return out;
  }
  /* 1.3 P2: the second dial. Of the other free dials the easiest one for this player goes up, step by step, while the plan
     stays near the target; where its steps leave the plan easy, the dial that comes nearer is taken instead. Two dials at
     once at most. It keeps to the early cap (first two days), to the dial's delivered
     end, to the level a widening set started with, and never takes a step that is a confusable condition while the
     exercise is in its first stage (K9). E.model.second holds the numbers. */
  function pushSecond(lr, ex, ck, act, d, dials, pins, set, out, target, fl, zs) {
    var S = E.stage, K = M().second, low = Math.max(fl, target - K.over);
    if (!K.on) return;
    var list = act.filter(function (x) { return x !== d && x.id !== out.primary && pins[x.id] === undefined && !S.isLive(x) && !x.family; })
      .map(function (x) { return { x: x, c: comp(lr, ex, x, dials[x.id], ck, zs) }; }).sort(function (a, b) { return b.c - a.c; });
    var best = null, p0 = out.p;
    for (var i = 0; i < list.length && !(best && best.p <= target + K.over); i++) {
      var x = list[i].x, start = dials[x.id], cap = earlyCap(lr, ex, x), wide = set.capLevels && set.caps ? set.caps[x.id] : undefined, p = p0;
      while (p > target + K.over) {
        var old = dials[x.id], nx = x.kind === 'ord' ? old + 1 : lr.snap(x, old + x.dir * x.step * 2);
        if (x.dir * (nx - old) <= 1e-9 || x.dir * (nx - hardOf(ex, x, dials)) > 1e-9 || (cap !== null && x.dir * (nx - cap) > 1e-9) || (wide !== undefined && x.dir * (nx - wide) > 1e-9)) break;
        if (set.sched.stage === 'blocked' && S.kindOfDial(ex, x.id, nx) === 'confusable') break;
        dials[x.id] = nx;
        var p2 = pAt(lr, ex, ck, act, dials, zs);
        if (p2 < low || (K.careful && pCareful(lr, ex, ck, act, dials, zs, K.careful) < K.sure)) { dials[x.id] = old; break; }
        p = p2;
      }
      if (dials[x.id] !== start && (!best || p < best.p - 1e-9)) best = { id: x.id, at: dials[x.id], p: p };
      dials[x.id] = start;
    }
    if (!best) return;
    dials[best.id] = best.at; out.second = best.id; out.p = best.p;
    if (set.capLevels && !out.ev) { set.caps = set.caps || {}; if (set.caps[best.id] === undefined) set.caps[best.id] = best.at; }
  }
  /** The accuracy of a setting for a player k SDs weaker than the estimates on every dial. */
  function pCareful(lr, ex, ck, act, dials, zs, k) {
    var dl = dlv(ex, dials), F = 1, g = gOf(lr, ex, dl);
    act.forEach(function (d) { var p = PC ? PC.get(d) : lr.post(ex, d, ck); F *= lr.compP(d, dl[d.id], { m: p.m - d.dir * k * p.s, s: 0 }, zs, 0); });
    return g + (1 - g - M().lapse) * F;
  }
  /* 1.2 B5 (events.js): a trial planned with a sudden event is planned easier by the event's expected cost, so that the
     accuracy expected with the event stays at the target and above the floor (a surprise set is never a wall); A2–A5
     (scene.js): a change, a retro-cue or a fresh place in a held scene is planned easier by its cost too. Both are set
     on the decision (out.ev, out.scn: flow logs `planned` without them); returns their sum (accuracy units). */
  function xcost(set, lr, ex, out) {
    var evc = E.events ? E.events.cost(set, lr, ex) : 0, scc = E.scene ? E.scene.cost(set, lr, ex) : 0;
    if (evc > 0) out.ev = evc;
    if (scc > 0) out.scn = scc;
    return (evc > 0 ? evc : 0) + (scc > 0 ? scc : 0);
  }
  function swCost(lr, ex, ck, cnd) {
    var fam = cnd.family && cnd.family !== 'focus' && E.stage.liveOn(lr, ck, cnd.family) ? cnd.family : 'focus';
    var s = E.stage.switchCost(E.stage.record(lr, ex, ck, fam)).s;
    return Math.max(0, Math.min(0.15, s));
  }
  // The player's first two training days of the exercise (today included): days with scored practice of it.
  function earlyDays(lr, ex) {
    if (!E.dose) return false;
    var today = E.dose.dayOf ? E.dose.dayOf(lr) : E.dose.dayKey(lr.clock());
    return E.dose.trainingDays(lr, ex, 1).filter(function (d) { return d !== today; }).length < 2;
  }
  /* RV11-play P1: on a player's first two training days of the exercise a held step goes no further than the average
     player's level (a beginner's first Crowd sets are not held at the near-twin step, nor Repair's at "fading out"); since
     1.3 (P3, K9) no further than where this player starts by the other exercises, where that is harder. The first two days
     over: null. */
  function earlyCap(lr, ex, d) {
    if (E.stage.isLive(d) || !earlyDays(lr, ex)) return null;
    var own = lr.startOf ? lr.startOf(ex, d) : d.prior.m, at = d.dir * (own - d.prior.m) > 0 ? own : d.prior.m;
    return d.kind === 'ord' ? Math.max(d.min, Math.floor(at)) : towardEasy(d, at);
  }
  // RV11-play P1: a blocked set steps its held condition one step easier after 4 misses in its last 6 trials
  var STEP_DOWN = { misses: 4, of: 6 };
  // 1.2: the highest accuracy an anchor or warm-up with an event is planned at (its event cost added to 0.9 or 0.85)
  var EV_TOP = 0.95;
  // A new run: a short review of a mastered level (B3), the kind that just entered (D9), else the 1.0 choice.
  function newRun(ex, ctx, lr, rng, md, set, mode, ck, zs, family, act, cands, comfort) {
    var S = E.stage, sched = set.sched, run = { family: family, n: 0, review: false, level: null };
    var stage0 = sched.stage, due = stage0 !== 'blocked' && !set.focus && !family ? S.due(lr, ck).filter(function (x) { return cands.some(function (d) { return d.id === x.dial; }); }) : [];
    if (due.length && rng.next() < S.GATE.reviewShare) {
      var rv = due[Math.floor(rng.next() * due.length)];
      run.dial = rv.dial; run.level = rv.level; run.review = true;
      run.len = run.left = S.runLength('runs', null, rng);
      return run;
    }
    var pool = cands;
    if (set.focus && pool.some(function (d) { return d.id === set.focus; })) pool = pool.filter(function (d) { return d.id === set.focus; });
    else if (sched.forceKind && !set.forcedKind) {
      var kd = pool.filter(function (d) { return S.liveId(d) === sched.forceKind; });
      if (kd.length) { pool = kd; set.forcedKind = true; }
    }
    var chosen = choose(lr, ex, ck, probeAll(lr, ex, ck, act, pool, comfort, md.target, rng, zs), ctx, family, mode, rng, md);
    run.dial = chosen.d.id;
    if (S.holdsLevel(ex, run.dial, chosen.dials[run.dial])) run.level = chosen.dials[run.dial];
    // D9 (RV11-play P2): a live kind is held at a moving step, never at "none" (step 0): an entering kind starts at its
    // first moving step (3 dB, ±20 %) and the level dial pays for it inside the run (decideRun)
    if (run.level !== null && S.isLive(chosen.d) && run.level <= chosen.d.min) run.level = chosen.d.min + 1;
    if (set.forcedKind && S.liveId(chosen.d) === sched.forceKind) run.entering = true;
    var capL = run.level !== null ? earlyCap(lr, ex, chosen.d) : null;
    if (capL !== null && run.level > capL) run.level = capL;
    var cnd = S.condOf(ex, run.dial, run.level !== null ? run.level : chosen.dials[run.dial], family);
    var stg = set.forcedKind && S.liveId(chosen.d) === sched.forceKind ? 'blocked' : S.stageFor(set, cnd);
    run.len = Math.max(S.runLength(stg, cnd, rng), set.newFamilyBlock || 0);
    set.newFamilyBlock = 0;
    run.left = run.len;
    return run;
  }
  /* RV11b-science H2 (fix round 4): the most a plan can reach in an exercise context with an answer format (opts.fmt =
     {z, g} as answers.fmtPlan gives it): every active dial at its easiest level. An exercise with families (Strange) is
     read per family among those its sets rotate through (played in this context; else the first in order), and the
     lowest is returned. answers.setFormat plays a format only where this clears the floor with a margin. */
  function room(lr0, ex, opts) {
    opts = opts || {};
    var lr = E.lrOf(lr0), ck = opts.ck || lr.ctxKey(ex, !!opts.headphones), meta = E.dialMeta[ex] || {}, zs = lr.zStar(ex, ck);
    var prevPC = PC, prevF = FMT, f = opts.fmt;
    PC = cached(lr, ex, ck);
    FMT = f && (f.z || f.share || typeof f.g === 'number' || typeof f.g === 'function') ? f : null;
    try {
      var fams = [undefined];
      if (meta.families) {
        var all = E.dials[ex].filter(function (d) { return d.family && !d.live; }).map(function (d) { return d.family; });
        var order = FAMILY_ORDER.filter(function (x) { return all.indexOf(x) >= 0; });
        var played = order.concat(all.filter(function (x) { return order.indexOf(x) < 0; })).filter(function (x) { return famStats(lr, ex, x).n > 0; });
        fams = played.length ? played : order.slice(0, 1);
      }
      var lo = null;
      fams.forEach(function (fam) {
        var act = lr.active(ex, { ctxKey: ck, family: fam }), dials = {};
        if (!act.length) return;
        act.forEach(function (d) { dials[d.id] = easiest(d); });
        var p = pAt(lr, ex, ck, act, dials, zs);
        if (lo === null || p < lo) lo = p;
      });
      return lo;
    } finally { PC = prevPC; FMT = prevF; }
  }
  function pick(act, dials) { var o = {}; act.forEach(function (d) { o[d.id] = dials[d.id]; }); return o; }
  // Pinned dials (venue sets: ctx.set.pin = {dialId: value}), snapped, active dials only.
  function pinsOf(set, act, lr) {
    var pin = set && set.pin, out = {};
    if (!pin) return out;
    act.forEach(function (d) { if (pin[d.id] !== undefined && pin[d.id] !== null) out[d.id] = lr.snap(d, pin[d.id]); });
    return out;
  }
  // Ease pinned dials one step at a time (never past their easiest level) until p reaches the floor.
  function easePins(lr, ex, ck, act, dials, pins, md, zs, out) {
    var guard = 0, ids = Object.keys(pins);
    while (out.p < md.floor && guard++ < 40) {
      var moved = false;
      ids.forEach(function (id) {
        var d = E.dialDef(ex, id), x = dials[id], nx = d.kind === 'ord' ? x - 1 : x - d.dir * d.step * 2;
        // a live kind held at a moving step is eased no further than its first moving step (RV11-play P2)
        var low = d.kind === 'ord' && E.stage && E.stage.isLive(d) && x > d.min ? d.min + 1 : d.min;
        if (d.kind === 'ord' ? nx >= low : (d.dir > 0 ? nx >= d.min : nx <= d.max)) { dials[id] = lr.snap(d, nx); moved = true; (out.eased = out.eased || {})[id] = dials[id]; }
      });
      if (!moved) break;
      out.p = pAt(lr, ex, ck, act, dials, zs);
    }
  }
  function focusPick(lr, ex, ck, ok, lab) {
    var weakest = lab && lab.weakest && PROBE_MAP[lab.weakest];
    if (weakest && weakest.ex === ex && weakest.dial) { var hit = ok.filter(function (q) { return q.d.id === weakest.dial; })[0]; if (hit) return hit; }
    return ok.slice().sort(function (a, b) { return z(lr, ex, a.d.id, ck) - z(lr, ex, b.d.id, ck); })[0];
  }

  E.challenge = { HARD: CHALLENGE.HARD, GUARD: CHALLENGE.GUARD, guard: guard };
  E.controller = { supports: { pin: true, aim: true, challenge: true }, gapOf: gapOf, exposureN: exposureN, famStats: famStats, next: next, levelFor: levelFor, pAt: pAt, equalShare: equalShare, comfortOf: comfortOf, chooseFamily: chooseFamily,
    bandit: bandit, PROBE_MAP: PROBE_MAP, FAMILY_ORDER: FAMILY_ORDER, hasTarget: hasTarget, targetOf: targetOf, hardOf: hardOf, room: room,
    calOf: calOf, calibrate: calibrate };
})(typeof window !== 'undefined' ? window : globalThis);
