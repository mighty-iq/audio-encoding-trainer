/* Earshot engine — changing scenes (1.2; PLAN-v1.2 A1–A5; CONTRACTS-v1.2 §2.1, §2.3; R20 §4–§8). For everyone, in
   scheduled training sets (flow + stage.js); tutorials, yardsticks and the Lab keep their fixed timing.
   - A1 "The others were already talking" (R20 V1): a masker lead L ∈ {0.3, 0.6, 1, 2, 3} s (mean ≈ 1 s) drawn per trial
     from its seed, roved from the first trial so that it is never a cue; the engine realises it in the spec (every part
     moves so that the first word of the voice to follow starts L s after the scene's start: the beds run from 0; in
     Crowd each other talker gets lead-in speech, a line of its own voice without any word the trial asks about), and
     logs it in audio.lead and meta.lead. The learner takes it as a feature: easier by g·(h(L) − h(0.6 s)) dB on the
     exercise's level dial, h(L) = 1 − e^(−(L − 0.1)/0.35), g learned per context from a prior of 1.5 dB.
   - A2 changes inside a trial (R20 V2–V4): `swell` (the masker bus rises 4–10 dB for 0.5–2 s, its onset 0.3–1.5 s
     before a scored word, sudden ≤ 50 ms ramps on half, raised-cosine 50–300 ms otherwise), `join` (Crowd: a new talker
     starts 0.5–1.5 s into the target's speech, at the level of the others, saying a line of its own), `walk` (Crowd with
     headphones: another talker's azimuth sweeps at 15–30°/s). Each kind enters like a 1.1 live kind (stage.js): once the
     exercise's level has held for two training days after the first week, one new kind a training day (never in a set
     where a live kind entered), then blocked → runs (5–8 trials, named) → random, each stage after a training day (1.3 P4);
     a set where a kind enters holds the edge levels (variety or difficulty, never both). Per-kind opt-outs:
     profile.settings.changes (store v3).
   - A3 scene switches (R20 V5; Brungart & Simpson 2007): the `switches` dial, levels 0–4 = the chance 0, 1/8, 1/4, 1/2, 1
     that the place (the background bed: its recording, babble talkers, synthetic noise and tilt; Far's room) changes
     between trials, constant within a set of ≥ 20 trials (run lengths therefore random; "trials since a switch"
     logged); it starts at 1/8, rises one step at the first set of a training day while the measured switch cost is
     ≤ 0.05 and falls when it is > 0.10. While it is above 0, Crowd plays at most three talkers (two other voices).
   - A4 templates that vary (Crowd; R20 V7): `retro` (the call sign to report shown only after the sound:
     question.retro; a learned offset like an answer format's) and `pre` (the voice to follow says a line before its
     call sign, so the key words come at another place), entering like the change kinds.
   - A5: scored words that a change touches (during it, or starting less than 2 s after its end: the window of the
     trial's change tags, events.js tag) carry the change cost: left out of threshold updates until the cost is
     estimated from 30 such words, then counted with it (learner.update). M7 (RV12-science L1): the window was 1 s
     after the onset, so words in the 2 s after a change counted at no cost, and the cost was capped at 0.2: both lowered
     dials in simulated players who pay for those words (tests/sim/surprise.mjs --paired). A change trial is planned
     easier by the cost times the share of its scored words that the change touches (learned, prior 1/2).
   State: learner.state.scn[ck] = {at, k: {kind: day entered}, d, sw: {l, d, kn, ks, wn, ws}, lg: {g, sxx, sxy}, cc: {s,
   n, b, m, q, qn}, rz: {z, n}}. Numbers from R20 §8 sit in P; those that wait on a paper say which. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  function X() { return E.items.data; }
  function C() { return E.items.common; }

  var P = {
    // A1 (R20 V1): the leads and their weights (mean 0.97 s); exercises that rove it
    LEAD: { values: [0.3, 0.6, 1, 2, 3], w: [0.3, 0.3, 0.2, 0.1, 0.1], ex: { crowd: 1, conversation: 1, echo: 1, far: 1, strange: 1, repair: 1 } },
    // the lead's offset prior: 1.0–2.4 dB easier from 0.1 to 0.6 s, little change beyond 1.1 s (secondary report).
    // PAPER: Ben-David, Tse & Schneider 2012, Hearing Research 290:55–63, doi:10.1016/j.heares.2012.04.022 — thresholds
    // at each lead for babble and noise: correct g, tau, from (and ref, the 1.1 lead this model is centred on)
    // one trial's residual on the level dial is ±8–10 dB against an x of ±0.3, so a player's own gain needs about a
    // thousand trials to move halfway from the prior (k0 in units of Σx², x² ≈ 0.1 a trial); pooled data can do better
    LEAD_DB: { g: 1.5, tau: 0.35, from: 0.1, ref: 0.6, k0: 100, gMin: -1, gMax: 4 },
    // A2 change kinds and A4 templates per exercise (B8-like: where they bite and the material allows)
    KINDS: { crowd: ['swell', 'join', 'walk'], conversation: ['swell'], far: ['swell'], echo: ['swell'] },
    TEMPLATES: { crowd: ['retro', 'pre'] },
    LABEL: { swell: 'The crowd swells', join: 'Someone joins in', walk: 'Someone walks past', retro: 'Who to report comes after', pre: 'The voice talks first' },
    // R20 V2–V4 (first values; PAPER: Rajasingam, Summers & Roberts 2021, JASA 149:3769–3784 for swell sizes and ramps;
    // Allen, Carlile & Alais 2008 for walk-pasts)
    SWELL: { db: [4, 10], dur: [0.5, 2], pre: [0.3, 1.5], suddenP: 0.5, ramp: [0.05, 0.3] },
    JOIN: { at: [0.5, 1.5] },
    WALK: { rate: [15, 30], dur: [1, 3], pre: [0.3, 1] },
    RANDOM_P: 0.5, FIRST: 2,
    // A5: words a change touches (during it, within 1 s of its onset, or starting up to AFTER s after its end: the
    // change tags' window, events.P.AFTER.end); the change cost (accuracy) estimated from n0 such words, prior 0.06,
    // capped at max (M7: 0.2 sat below what a swell costs the words under it); the share of a change trial's scored
    // words it touches, learned with prior share0 at weight ks (planning)
    NEAR: 1.0, AFTER: 2, CC: { n0: 30, prior: 0.06, k0: 20, max: 0.4, share0: 0.5, ks: 5 },
    // A3 (R20 V5, §8.2): the ladder, the start, the set size it needs, the moves (1.1's switch-cost thresholds)
    SW: [0, 0.125, 0.25, 0.5, 1], SW_START: 1, SW_SET: 20, SW_UP: 0.05, SW_DOWN: 0.1, SW_N: 8, SW_TALKERS: 1,
    SWX: { crowd: 1, far: 1, strange: 1, repair: 1 },
    // A4 retro: a learned offset on the hearing term (logits), prior 0.4 (Kidd 2005 via R9 §2.3: not knowing who costs
    // 10–40 points; our assumption)
    RETRO: { z0: 0.4, eta: 0.08, zMin: -0.5, zMax: 1.5 }
  };
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function uni(r, a) { return a[0] + (a[1] - a[0]) * r.next(); }
  function dayOf(lr, t) { return E.dose && E.dose.dayOf ? E.dose.dayOf(lr, t) : new Date(typeof t === 'number' ? t : lr.clock()).toDateString(); }

  // ---- the record
  function rec(lr, ck, make) {
    var st = lr.state;
    if (!st.scn || typeof st.scn !== 'object') { if (!make) return null; st.scn = {}; }
    if (!st.scn[ck] && make) st.scn[ck] = { at: lr.clock(), k: {}, d: '', sw: { l: P.SW_START, d: '', kn: 0, ks: 0, wn: 0, ws: 0 }, lg: { g: P.LEAD_DB.g, sxx: 0, sxy: 0 }, cc: { s: 0, n: 0, b: 0, m: 0, q: 0, qn: 0 }, rz: { z: P.RETRO.z0, n: 0 } };
    return st.scn[ck] || null;
  }
  function clean(x) {
    if (!x || typeof x !== 'object' || !num(x.at)) return null;
    var k = {}, kinds = ['swell', 'join', 'walk', 'retro', 'pre'];
    Object.keys(x.k && typeof x.k === 'object' ? x.k : {}).forEach(function (n) { if (kinds.indexOf(n) >= 0 && typeof x.k[n] === 'string') k[n] = x.k[n]; });
    var sw = x.sw || {}, lg = x.lg || {}, cc = x.cc || {}, rz = x.rz || {};
    var nn = function (v, d) { return num(v) ? v : d; };
    return { at: x.at, k: k, d: typeof x.d === 'string' ? x.d : '',
      sw: { l: clamp(Math.round(nn(sw.l, P.SW_START)), 0, P.SW.length - 1), d: typeof sw.d === 'string' ? sw.d : '', kn: Math.max(0, nn(sw.kn, 0)), ks: nn(sw.ks, 0), wn: Math.max(0, nn(sw.wn, 0)), ws: nn(sw.ws, 0) },
      lg: { g: clamp(nn(lg.g, P.LEAD_DB.g), P.LEAD_DB.gMin, P.LEAD_DB.gMax), sxx: Math.max(0, nn(lg.sxx, 0)), sxy: nn(lg.sxy, 0) },
      cc: { s: nn(cc.s, 0), n: Math.max(0, nn(cc.n, 0)), b: nn(cc.b, 0), m: Math.max(0, nn(cc.m, 0)), q: Math.max(0, nn(cc.q, 0)), qn: Math.max(0, nn(cc.qn, 0)) }, rz: { z: clamp(nn(rz.z, P.RETRO.z0), P.RETRO.zMin, P.RETRO.zMax), n: Math.max(0, nn(rz.n, 0)) } };
  }
  // per-kind opt-outs (profile.settings.changes; flow.start opts.changes overrides: sims and tests)
  function optedOut(opts) {
    var s = opts && opts.changes;
    if (!s) { try { var S = ES.core && ES.core.store; s = S && S.peek ? (((S.peek('profile') || {}).settings || {}).changes) : null; } catch (e) { s = null; } }
    var out = {};
    if (s && typeof s === 'object') ['swell', 'join', 'walk'].forEach(function (k) { if (s[k] === false) out[k] = true; });
    return out;
  }

  // ---- A1: the lead's model offset (dB on the level dial; positive = harder)
  function h(L) { var D = P.LEAD_DB; return 1 - Math.exp(-Math.max(0, L - D.from) / D.tau); }
  function leadDb(lr, ck, lead) {
    if (!num(lead)) return 0;
    var r = lr && lr.state && lr.state.scn && lr.state.scn[ck], g = r && r.lg ? r.lg.g : P.LEAD_DB.g;
    return -g * (h(lead) - h(P.LEAD_DB.ref));
  }
  function slopeOf(ex) {
    var m = E.dialMeta[ex] || {}, d = m.primary ? E.dialDef(ex, m.primary) : null;
    return d ? d.slope : 0.25;
  }

  // ---- incidental lines: a voice's sentences and introductions (packs that are in) without any word in `bad`
  function incidental(r, voice, bad, maxDur) {
    var okP = X().packTest();
    var ids = X().drawableOf(voice, 'sentence', okP).concat(X().drawableOf(voice, 'intro', okP)).filter(function (id) { return !C().clipWords(id).some(function (w) { return bad[w]; }) && (!num(maxDur) || dur(id) <= maxDur); });
    return ids.length ? ids[Math.floor(r.next() * ids.length)] : null;
  }
  function badWords(spec) {
    var bad = {};
    ((spec.question && spec.question.slots) || []).forEach(function (sl) { [sl.answer].concat(sl.options || []).forEach(function (o) { String(o || '').split(/\s+/).forEach(function (w) { var n = C().norm(w); if (n) bad[n] = 1; }); }); });
    (((X().idx().vocab || {}).names) || []).forEach(function (n) { bad[C().norm(n)] = 1; });
    ((spec.meta && spec.meta.items) || []).forEach(function (w) { var n = C().norm(w); if (n) bad[n] = 1; });
    return bad;
  }
  function dur(id) { var c = X().clip(id); return c && num(c.dur) ? c.dur : 1.5; }
  function firstWord(id) { var c = X().clip(id); return c && c.wt && c.wt[0] ? +c.wt[0][0] : 0; }
  // move every timed part of an audio spec by s seconds (and its length)
  function shiftAudio(a, s) {
    if (!a || !s) return;
    (a.parts || []).forEach(function (p) { p.at = r3((+p.at || 0) + s); });
    if (num(a.dur)) a.dur = r2(a.dur + s);
  }

  /* ---- set start (flow.start, after stage.begin and events.begin): the change kinds and templates on in this set and
     their stages, a kind entering (one a training day), the switches level, the per-trial plan in set.scn.plan */
  function ready(lr, ck) {
    var st = lr.state, week = st.first && (lr.clock() - st.first) / 86400000 >= (E.stage ? E.stage.GATE.liveDays : 7);
    return !!week && ((st.lvl || {})[ck] || []).length >= 3 && E.stage.flatOrImproving(lr, ck);
  }
  function begin(sc, opts) {
    var set = sc.set;
    set.scn = null;
    // E1 Wild Night (wild.js): the night's own plan, the same slots for everyone, the kinds this player has met, places
    // switching at 1/2; a learn:false set, so nothing here is recorded
    if (opts && opts.wild && E.wild && P.LEAD.ex[sc.ex]) {
      var wk = {}; (opts.wild.kinds || []).forEach(function (k) { wk[k] = 'random'; });
      set.scn = { ck: sc.lr.ctxKey(sc.ex, sc.headphones), plan: E.wild.changePlan(opts.wild), kinds: wk, sw: { l: 3, p: opts.wild.switchP || 0.5 }, entered: null, wild: true };
      return set.scn;
    }
    if (!sc.learn || !set.sched || !E.stage || !E.stage.kindStage || (opts && opts.scene === false)) return null;
    var lr = sc.lr, ex = sc.ex, ck = set.sched.ck, r = rec(lr, ck, true), today = sc.day || dayOf(lr), t = lr.clock();
    // E2 Storm (wild.js): only for an exercise past its first variety stage; elsewhere the set plays as Edge
    var storm = sc.mode === 'storm' && !!E.wild && E.wild.stormy(lr, ex, ck);
    var out = { ck: ck, plan: {}, kinds: {}, sw: null, entered: null, storm: storm || undefined };
    // A3: the switches level (sets of ≥ 20 trials), moved at the first set of a training day by the measured cost
    if (P.SWX[ex] && sc.n >= P.SW_SET) {
      if (E.stage.newer(r.sw.d, today) && !storm) {
        var kn = r.sw.kn, wn = r.sw.wn, cost = kn >= P.SW_N && wn >= P.SW_N ? r.sw.ks / kn - r.sw.ws / wn : null;
        if (cost !== null && cost > P.SW_DOWN && r.sw.l > 0) { r.sw.l--; r.sw.kn = r.sw.ks = r.sw.wn = r.sw.ws = 0; }
        else if (cost !== null && cost <= P.SW_UP && r.sw.l < P.SW.length - 1 && !set.sched.rises.length) { r.sw.l++; r.sw.kn = r.sw.ks = r.sw.wn = r.sw.ws = 0; out.swUp = true; }
        r.sw.d = today;
      }
      // Storm: one switch rate per set, 1/2 or 1 (drawn from the set's seed)
      var lvl = storm ? (ES.core.rng(String(sc.seed) + ':storm').next() < 0.5 ? 3 : 4) : r.sw.l;
      out.sw = { l: lvl, p: P.SW[lvl] };
    }
    // A2/A4: kinds entering (never with a live kind's entry or a stage move in this set; one a day) and their stages
    var off = optedOut(opts), all = (P.KINDS[ex] || []).concat(P.TEMPLATES[ex] || []).filter(function (k) { return !off[k]; });
    if (!(sc.headphones) ) all = all.filter(function (k) { return k !== 'walk'; });
    var fresh = all.filter(function (k) { return r.k[k] === undefined; });
    if (!storm && fresh.length && !set.sched.entered && !set.sched.rises.length && E.stage.newer(r.d, today) && ready(lr, ck)) {
      out.entered = fresh[0]; r.k[fresh[0]] = today; r.d = today; set.capLevels = true;
    }
    var on = all.filter(function (k) { return r.k[k] !== undefined; });
    if (storm) on = all;                                      // E2 Storm: every kind, mixed (never the default record's stages)
    on.forEach(function (k) {
      var s = storm ? { s: 'random' } : E.stage.kindStage(lr, ex, ck, 'ch:' + k, today, !out.entered && !set.sched.rises.length);
      out.kinds[k] = k === out.entered ? 'blocked' : s.s;
      if (!storm) set.sched.kinds['ch:' + k] = s.s;           // its days count like a live kind's (stage.after)
    });
    // the plan per trial index: {ch: kind | null, tpl: kind | null, label}
    var rng = ES.core.rng(String(sc.seed) + ':scene');
    out.plan = planSet(rng, sc.n, out.kinds);
    r.at = t;
    set.scn = out;
    return out;
  }
  function planSet(rng, n, kinds) {
    var plan = {}, chk = Object.keys(kinds).filter(function (k) { return ['swell', 'join', 'walk'].indexOf(k) >= 0; }), tk = Object.keys(kinds).filter(function (k) { return k === 'retro' || k === 'pre'; });
    [chk, tk].forEach(function (group, gi) {
      var field = gi === 0 ? 'ch' : 'tpl', blocked = group.filter(function (k) { return kinds[k] === 'blocked'; }), runs = group.filter(function (k) { return kinds[k] === 'runs'; }), rand = group.filter(function (k) { return kinds[k] === 'random'; });
      var i = P.FIRST, j, k;
      if (blocked.length) { for (; i < n; i++) (plan[i] = plan[i] || {})[field] = { kind: blocked[blocked.length - 1], stage: 'blocked' }; return; }
      if (runs.length) {
        var on = true, ri = 0;
        while (i < n) {
          var len = 5 + Math.floor(rng.next() * 4);
          for (j = 0; j < len && i < n; j++, i++) if (on) (plan[i] = plan[i] || {})[field] = { kind: runs[ri % runs.length], stage: 'runs' };
          else if (rand.length && rng.next() < P.RANDOM_P) (plan[i] = plan[i] || {})[field] = { kind: rand[Math.floor(rng.next() * rand.length)], stage: 'random' };
          if (on) ri++;
          on = !on;
        }
        return;
      }
      if (rand.length) for (; i < n; i++) if (rng.next() < P.RANDOM_P) { k = rand[Math.floor(rng.next() * rand.length)]; (plan[i] = plan[i] || {})[field] = { kind: k, stage: 'random' }; }
    });
    return plan;
  }

  /* ---- per trial, before the controller (flow.nextRaw): the trial's change, template and place decision, kept for a
     replacement of the same index. {ch, tpl, sw: switched?, keep: the place to keep or null, run: trials in this place} */
  function trial(sc) {
    var set = sc.set, s = set.scn;
    if (!s) return null;
    set.scx = set.scx || {};
    if (set.scx.i === sc.i && set.scx.x) return set.scx.x;
    var pl = s.plan[sc.i] || {}, x = { ch: pl.ch ? pl.ch.kind : null, chStage: pl.ch ? pl.ch.stage : null, tpl: pl.tpl ? pl.tpl.kind : null, tplStage: pl.tpl ? pl.tpl.stage : null };
    if (s.sw) {
      var r = ES.core.rng(String(sc.seed) + ':place:' + sc.i);
      x.sw = !sc.place || sc.i === 0 || r.next() < s.sw.p;
      x.keep = x.sw ? null : sc.place;
      x.run = x.sw ? 0 : (sc.placeRun || 0) + 1;
    }
    set.scx = { i: sc.i, x: x };
    return x;
  }
  /** The generator's context for this trial (crowd.js reads template; far.js keeps its room when the place holds). */
  function ctxFor(x, ctx) {
    if (!x) return ctx;
    if (x.tpl) ctx.template = { kind: x.tpl, retro: x.tpl === 'retro', pre: x.tpl === 'pre' };
    if (x.sw !== undefined) ctx.place = { sw: !!x.sw };
    return ctx;
  }
  /** Crowd's talkers while switches are on (A3: at most three talkers, two other voices) — a delivery limit the
      controller's plan obeys (dials.js LIMITS reads this). */
  // (only while the place sometimes holds and sometimes changes, 0 < p < 1: Brungart & Simpson's listeners adapted to
  // the switch statistics with two or three talkers and not with four; at p = 1, 1.1's every-trial redraw, and at p = 0
  // there are no statistics to fit; never in a pinned venue set, whose condition the venue names)
  function talkerCap(set, ex) {
    var w = ex === 'crowd' && set && set.scn && set.scn.sw;
    return w && w.p > 0 && w.p < 1 && !(set.pin && Object.keys(set.pin).length) ? P.SW_TALKERS : null;
  }

  /* ---- after the generator (flow.nextRaw, before the answer format and the events): A4 pre, A1 lead (with Crowd's
     lead-in lines), A2 change, the place captured; meta.scene = {lead, mask, ch, tpl, place: {sw, run}} */
  function apply(sc, spec, x) {
    if (!spec || !spec.audio || !P.LEAD.ex[spec.ex] || (spec.meta && (spec.meta.yardstick || spec.meta.demo))) return null;
    var a = spec.audio, parts = a.parts || [], r = ES.core.rng(String(spec.seed || spec.id) + ':scene'), m = spec.meta = spec.meta || {};
    var bad = null, info = {};
    // A4 pre (Crowd): the voice to follow says a line of its own first, so its call sign and key words come later; every
    // other part moves with the call-sign phrase (the other voices keep masking it as before); the line goes last in
    // the parts list, so no part index changes
    if (x && x.tpl === 'pre' && spec.ex === 'crowd') {
      bad = bad || badWords(spec);
      var tps = parts.filter(function (p) { return p.role === 'target'; }), tv = m.voices && m.voices[0], pre = tv ? incidental(r.fork('pre'), tv, bad) : null;
      if (pre && tps.length) {
        var tAt = Math.min.apply(null, tps.map(function (p) { return +p.at || 0; })), push = r3(dur(pre) + 0.3);
        parts.forEach(function (p) { if (p.role !== 'cue') p.at = r3((+p.at || 0) + push); });
        var pp = { clip: pre, at: r3(tAt), db: tps[0].db || 0, role: 'target', pre: true };
        if (tps[0].az !== undefined) pp.az = tps[0].az;
        if (tps[0].live) pp.live = C().liveCopy(tps[0].live, true);
        if (tps[0].room) pp.room = true;
        parts.push(pp);
        a.dur = r2((a.dur || 0) + push);
        info.pre = pre;
      }
    }
    // A1: the voice to follow starts L s after the scene's start
    var L = pickLead(r.fork('lead')), first = firstVoice(parts);
    if (first !== null) {
      var lo = Math.min.apply(null, parts.map(function (p) { return +p.at || 0; })), s = L - first;
      if (s < 0.05 - lo) s = 0.05 - lo;                       // nothing starts before the scene does
      if (spec.ex === 'crowd' && L >= 0.6) {                   // the others were already talking: their lead-in lines
        bad = bad || badWords(spec);
        var mk = parts.filter(function (p) { return p.role === 'masker'; }), seen = {}, lead0 = first + s - L;
        mk.forEach(function (p) {
          var v = (X().clip(p.clip) || {}).voice;
          if (!v || seen[v]) return;
          seen[v] = 1;
          var mine = parts.filter(function (q) { return q.role === 'masker' && (X().clip(q.clip) || {}).voice === v; }), at0 = Math.min.apply(null, mine.map(function (q) { return +q.at || 0; })) + s;
          // a line that fits between the scene's start and the talker's call-sign phrase (none fits a short lead: the
          // talker then starts with the others, as in 1.1)
          var id = incidental(r.fork('lead-in:' + v), v, bad, at0 - 0.15 - Math.max(0.05, lead0));
          if (!id) return;
          var add = { clip: id, at: r3(at0 - 0.15 - dur(id) - s), db: p.db, role: 'masker', leadIn: true };
          if (p.az !== undefined) add.az = p.az;
          if (p.fx) add.fx = p.fx;
          if (p.room) add.room = true;
          if (p.live) add.live = C().liveCopy(p.live, true);
          parts.push(add);
        });
      }
      s = r3(s);
      shiftAudio(a, s);
      if (Array.isArray(m.turns)) m.turns.forEach(function (tn) { ['at', 'from', 'to'].forEach(function (k) { if (num(tn[k])) tn[k] = r3(tn[k] + s); }); });
      var f2 = firstVoice(parts), mks = parts.filter(function (p) { return p.role === 'masker'; }).map(function (p) { return (+p.at || 0) + firstWord(p.clip); });
      a.lead = r2(f2);
      m.lead = a.lead;
      if (mks.length) info.mask = r2(f2 - Math.min.apply(null, mks));
    }
    // A2: the trial's change
    if (x && x.ch) {
      var ch = change(r.fork('change'), spec, x.ch, bad || badWords(spec));
      if (ch) { a.changes = [ch]; info.ch = { kind: ch.kind, stage: x.chStage, label: x.chStage !== 'random' ? P.LABEL[ch.kind] : '' }; }
    }
    if (x && x.tpl) info.tpl = { kind: x.tpl, stage: x.tplStage, label: x.tplStage !== 'random' ? P.LABEL[x.tpl] : '' };
    if (x && x.sw !== undefined) {
      // a place that could not hold (one of its babble talkers is this trial's voice: data.js keepPlace) is a switch
      var held = !x.sw && x.keep && sameBeds(x.keep.beds, a.beds);
      info.place = { sw: !held, run: held ? x.run || 0 : 0 };
      if (!held && !x.sw) info.place.forced = true;
    }
    m.scene = info;
    if (info.ch && info.ch.label) spec.setting.change = { kind: info.ch.kind, label: info.ch.label, stage: info.ch.stage };
    // A5 from the plan's times (annotate() refines them from the render report)
    near(spec, null);
    // A3: the place this trial played (kept for the next trial unless it switches)
    if (x && x.sw !== undefined) { sc.place = capture(spec); sc.placeRun = info.place.run; }
    return info;
  }
  function sameBeds(a, b) {
    var key = function (bs) { return JSON.stringify((bs || []).map(function (x) { return [x.kind, x.bed || null, x.clips || null, x.env || null, x.tilt || 0]; })); };
    return key(a) === key(b);
  }
  function pickLead(r) {
    var u = r.next(), acc = 0, V = P.LEAD;
    for (var i = 0; i < V.values.length; i++) { acc += V.w[i]; if (u < acc) return V.values[i]; }
    return V.values[V.values.length - 1];
  }
  // the first word of the voice to follow: the earliest target or cue part's first word (trial time), or null
  function firstVoice(parts) {
    var t = null;
    parts.forEach(function (p) { if (p.role === 'target' || p.role === 'cue') { var x = (+p.at || 0) + firstWord(p.clip); if (t === null || x < t) t = x; } });
    return t === null ? null : r3(t);
  }
  // A2: one change, placed on the trial's scored words (manifest times; the renderer reports the delivered ones)
  function change(r, spec, kind, bad) {
    var EV = E.events, words = EV.targetWords(spec), slots = EV.slotWords(spec, words), scored = [];
    slots.forEach(function (ws) { (ws || []).forEach(function (w) { scored.push(w); }); });
    if (!words.length || !scored.length) return null;
    var s0 = words[0].t0, w = scored[Math.floor(r.next() * scored.length)], parts = spec.audio.parts;
    if (kind === 'swell') {
      var S = P.SWELL, at = Math.max(s0, w.t0 - uni(r, S.pre)), sudden = r.next() < S.suddenP;
      return { kind: 'swell', at: r3(at), dur: r2(uni(r, S.dur)), db: Math.round(uni(r, S.db) * 2) / 2, ramp: r3(sudden ? 0.02 + 0.03 * r.next() : uni(r, S.ramp)) };
    }
    if (kind === 'join') {
      var mk = parts.filter(function (p) { return p.role === 'masker'; }), used = {};
      ((spec.meta && spec.meta.voices) || []).forEach(function (v) { used[v] = 1; });
      mk.forEach(function (p) { var v = (X().clip(p.clip) || {}).voice; if (v) used[v] = 1; });
      var pool = (spec.meta.maskers || []).length ? X().idx().voices.filter(function (v) { return !used[v] && X().voice(v) && X().voice(v).set === 'train'; }) : [];
      for (var tries = 0; tries < 8 && pool.length; tries++) {
        var v = pool[Math.floor(r.next() * pool.length)], id = incidental(r, v, bad);
        if (!id) continue;
        var jAt = r3(s0 + uni(r, P.JOIN.at)), db = mk.length ? mk[0].db : -6, p = { clip: id, at: r3(jAt - firstWord(id)), db: db, role: 'masker', joined: true };
        var tAz = (parts.filter(function (q) { return q.role === 'target'; })[0] || {}).az;
        if (tAz !== undefined) p.az = Math.round(tAz + (r.next() < 0.5 ? -1 : 1) * (30 + 60 * r.next()));
        if (mk[0] && mk[0].room) p.room = true;
        parts.push(p);
        return { kind: 'join', at: jAt, part: parts.length - 1, voice: v };
      }
      return null;
    }
    if (kind === 'walk') {
      var mi = []; parts.forEach(function (p, i) { if (p.role === 'masker' && p.az !== undefined && !p.leadIn) mi.push(i); });
      if (!mi.length) return null;
      var pi = mi[Math.floor(r.next() * mi.length)], from = +parts[pi].az || 0, d = r2(uni(r, P.WALK.dur)), rate = uni(r, P.WALK.rate);
      var tAz2 = (parts.filter(function (q) { return q.role === 'target'; })[0] || {}).az || 0, dir = from > tAz2 ? -1 : 1;
      return { kind: 'walk', part: pi, at: r3(Math.max(s0, w.t0 - uni(r, P.WALK.pre))), dur: d, from: Math.round(from), to: Math.round(from + dir * rate * d) };
    }
    return null;
  }
  /* A3: the place a trial played, for the next trial when the place holds: its beds (recording, babble, synthetic noise,
     tilt), the noise mix's shares and the trial's length (a recording continues where it left off); Far's room. */
  function capture(spec) {
    var a = spec.audio || {};
    return { beds: JSON.parse(JSON.stringify(a.beds || [])), mix: spec.meta && spec.meta.masker && spec.meta.masker.mix ? JSON.parse(JSON.stringify(spec.meta.masker)) : null,
      dur: a.dur || 0, room: a.room ? JSON.parse(JSON.stringify(a.room)) : null };
  }

  /* ---- A5: per scored slot, whether a change touches its words: under the change (its span, or a word across a change
     without one), starting within 1 s of its onset, or starting up to AFTER s after its end (the change tags' window);
     from the report's changes (delivered times) or the plan's. meta.near = [bool per slot] (null without changes). */
  function near(spec, report) {
    var m = spec && spec.meta;
    if (!m) return null;
    var ch = report && Array.isArray(report.changes) ? report.changes : (spec.audio && spec.audio.changes) || [];
    ch = ch.filter(function (c) { return c && num(c.at) && !(c.kind === 'walk' && c.ignored); });
    if (!ch.length) { m.near = null; return null; }
    var rp = (report && report.parts) || [], words = E.events.targetWords(spec);
    m.near = (m.scoredAt || []).map(function (sa) {
      var hit = false;
      (sa || []).forEach(function (pw) {
        (pw[1] || []).forEach(function (k) {
          var p = rp[pw[0]], w = p && p.words && p.words[k], t0, t1;
          if (w && num(w.t0)) { t0 = +w.t0; t1 = +w.t1; } else { var q = null; words.forEach(function (x) { if (x.part === pw[0] && x.k === k) q = x; }); if (!q) return; t0 = q.t0; t1 = q.t1; }
          ch.forEach(function (c) {
            var end = c.at + (num(c.dur) ? c.dur : 0), aft = E.events && E.events.P && E.events.P.AFTER ? E.events.P.AFTER.end : P.AFTER;
            if ((t0 >= c.at && t0 < c.at + P.NEAR) || (t0 < end && t1 > c.at) || (end <= c.at && t0 <= c.at && t1 >= c.at) || (t0 >= end && t0 <= end + aft)) hit = true;
          });
        });
      });
      return hit;
    });
    return m.near;
  }
  /** After the render (items.annotate): the delivered lead and changes, and A5 from them. */
  function annotate(spec, report) {
    if (!spec || !spec.meta || !report) return;
    if (num(report.lead)) spec.meta.lead = r2(report.lead);
    if (Array.isArray(report.changes)) spec.meta.changes = report.changes.map(function (c) { return { kind: c.kind, at: num(c.at) ? r3(c.at) : null, ignored: c.ignored || undefined }; });
    near(spec, report);
  }
  /** The learner's view of A5 (learner.update): per slot {skip} until the change cost is known, then {cost}. */
  function nearMask(lr, trial) {
    var m = trial && trial.meta;
    if (!m || !Array.isArray(m.near) || !m.near.some(Boolean)) return null;
    var r = rec(lr, (m.ctxKey) || trial.ex, false), cc = r && r.cc ? r.cc : { s: 0, n: 0 };
    if (cc.n < P.CC.n0) return { skip: m.near.slice(), cost: 0 };
    return { skip: m.near.map(function () { return false; }), near: m.near.slice(), cost: changeCost(r) };
  }
  /** The share of a change trial's scored words that its change touches (A5's window), learned per context. */
  function changeShare(r) {
    var cc = r && r.cc ? r.cc : null, C = P.CC;
    return r3(cc && cc.qn > 0 ? (C.ks * C.share0 + cc.q) / (C.ks + cc.qn) : C.share0);
  }
  function changeCost(r) {
    var cc = r && r.cc ? r.cc : { s: 0, n: 0 }, b = cc.m > 0 ? cc.b / cc.m : 0;
    return r3(clamp((P.CC.k0 * P.CC.prior + cc.s - b * cc.n) / (P.CC.k0 + cc.n), 0, P.CC.max));
  }
  /** The retro template's offset on the hearing term (logits) for this context. */
  function retroZ(lr, ck) { var r = lr && lr.state && lr.state.scn && lr.state.scn[ck]; return r && r.rz ? r.rz.z : P.RETRO.z0; }

  /** The planned cost (accuracy) of this trial's scene for the controller: a retro template, a change (its cost on the
      share of the scored words it touches), a fresh place in a set whose place mostly holds. */
  function cost(set, lr, ex) {
    var x = set && set.scx && set.scx.x, s = set && set.scn;
    if (!x || !s) return 0;
    var r = rec(E.lrOf(lr), s.ck || (lr && E.lrOf(lr).ctxKey(ex, false)) || ex, false), c = 0;
    if (x.tpl === 'retro') { var z = r ? r.rz.z : P.RETRO.z0, p = E.model.target; c += Math.max(0, p - E.math.L(E.math.logit(p) - z)); }
    if (x.ch) c += r ? changeShare(r) * changeCost(r) : P.CC.share0 * P.CC.prior;
    if (x.sw && x.run === 0 && s.sw && s.sw.l > 0 && s.sw.l < P.SW.length - 1 && r && r.sw.kn >= P.SW_N && r.sw.wn >= P.SW_N) c += clamp(r.sw.ks / r.sw.kn - r.sw.ws / r.sw.wn, 0, 0.1);
    return r3(c);
  }

  /* ---- after an answered trial (flow.answer): the lead's gain, the retro offset, the change cost, the switch costs */
  function after(sc, spec, res) {
    if (!sc.learn || !spec || !spec.meta || res.again || res.aside || res.isCatch || spec.setting.warmup || !E.evidence(spec)) return;
    var m = spec.meta, ck = m.ctxKey || sc.lr.ctxKey(sc.ex, sc.headphones), r = rec(sc.lr, ck, true), p = m.planned, prop = res.prop || 0;
    if (!num(p)) return;
    var g = Math.max(0.12, p * (1 - p));
    // A1: y = the residual in dB on the level dial; regression through the prior on x = h(L) − h(ref)
    if (num(m.lead)) {
      var x = h(m.lead) - h(P.LEAD_DB.ref), y = (prop - p) / g / slopeOf(sc.ex), D = P.LEAD_DB;
      r.lg.sxx = r3(r.lg.sxx + x * x); r.lg.sxy = r3(r.lg.sxy + x * (y + r.lg.g * x));
      r.lg.g = r3(clamp((D.k0 * D.g + r.lg.sxy) / (D.k0 + r.lg.sxx), D.gMin, D.gMax));
    }
    // A4 retro: like an answer format's offset (answers.learnFmt)
    if (spec.question && spec.question.retro) {
      var n = r.rz.n || 0, eta = Math.max(P.RETRO.eta / 4, P.RETRO.eta * 20 / (20 + n));
      r.rz.z = r3(clamp(r.rz.z + eta * (p - prop) / g, P.RETRO.zMin, P.RETRO.zMax)); r.rz.n = n + 1;
    }
    // A5: near-change slots against the trial's planned accuracy (the model's p for its slots)
    // (and, as the baseline, every other scored slot of a trial in a set with changes: the player's general distance
    // from the plan is not a change cost)
    if (Array.isArray(res.slots) && sc.set.scn && Object.keys(sc.set.scn.kinds || {}).length) {
      var p0 = p + (m.decision && num(m.decision.scn) ? m.decision.scn : 0), nr = Array.isArray(m.near) ? m.near : [];
      res.slots.forEach(function (sl, i) {
        var e = p0 - (sl && sl.correct ? 1 : 0);
        if (nr[i]) { r.cc.s = r3(r.cc.s * 0.998 + e); r.cc.n = r3(r.cc.n * 0.998 + 1); }
        else { r.cc.b = r3((r.cc.b || 0) * 0.995 + e); r.cc.m = r3((r.cc.m || 0) * 0.995 + 1); }
      });
      // the share of a change trial's scored words that the change touched (the plan's cost, cost())
      if (nr.length && res.slots.length) {
        var sh = nr.filter(Boolean).length / res.slots.length;
        r.cc.q = r3((r.cc.q || 0) * 0.99 + sh); r.cc.qn = r3((r.cc.qn || 0) * 0.99 + 1);
      }
    }
    // A3: residuals after a switch and in a place that held
    var pl = m.scene && m.scene.place;
    if (pl && sc.set.scn && sc.set.scn.sw && sc.i > 1) {
      var rr = prop - p;
      if (pl.sw) { r.sw.wn = r3(r.sw.wn * 0.99 + 1); r.sw.ws = r3(r.sw.ws * 0.99 + rr); }
      else { r.sw.kn = r3(r.sw.kn * 0.99 + 1); r.sw.ks = r3(r.sw.ks * 0.99 + rr); }
    }
    r.at = sc.lr.clock();
  }

  /** The row's `ch` column: "swell@1.2+6/0.8 join@0.9 walk@1.1" (null without changes). */
  function chText(spec) {
    var ch = spec && spec.audio && spec.audio.changes;
    if (!Array.isArray(ch) || !ch.length) return null;
    return ch.map(function (c) {
      return c.kind + '@' + r2(c.at) + (c.kind === 'swell' ? '+' + c.db + '/' + r2(c.dur) : c.kind === 'walk' ? '/' + r2(c.dur) : '');
    }).join(' ');
  }

  E.scene = { P: P, clean: clean, rec: rec, begin: begin, trial: trial, ctxFor: ctxFor, talkerCap: talkerCap, apply: apply, capture: capture, near: near,
    annotate: annotate, nearMask: nearMask, changeCost: changeCost, changeShare: changeShare, retroZ: retroZ, leadDb: leadDb, cost: cost, after: after, chText: chText,
    pickLead: pickLead, firstVoice: firstVoice, h: h, ready: ready, planSet: planSet };
})(typeof window !== 'undefined' ? window : globalThis);
