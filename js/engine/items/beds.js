/* Earshot engine — recorded beds: which stretch of which recording a trial plays (PLAN-v1.1 A1; lead ruling R7,
   CONTRACTS-v1.1 §7). A recurring noise is learned after about 4–10 hearings, without feedback, and kept for weeks
   (Agus 2010, R11 §5), so no half-second of a recorded bed should reach a player more than about 4 times a fortnight.
   The renderer's uniform offsets let a daily player hear the same half-second of a café bed 32 times a fortnight at
   the 1.1 dose; drawing the stretch this player has heard least, pooled over every recording a trial may use, and
   playing a recording on about 45 % of Far and Echo trials keeps it at 4 (docs/dev/STIMULI.md, recorded-bed
   recurrence; tests/sim/beds.mjs checks it through the planner and the real generators).
   Record (learner state `bedx`, v2): per bed id {w: week number (UTC weeks since 1970), c: [this week, last week, the
   week before]}, each a string with one base-36 digit per half-second of the recording (hearings, capped at 35). Any
   14-day window lies inside three calendar weeks, so the sum of the three is an upper bound on a fortnight's count.
   pick(rng, o) → {id, offset, kind} | null; note(lr, audio, times, t) counts what a trial played (flow.answer: the trial,
   plus its with-words replay after a miss and an "I didn't catch it" replay; flow.heard: listen-only items).
   Fix round 3 (RV11-science L6): a stretch plays only when its count plus every hearing the trial can still add stays
   within LIMIT — the trial, its replay after a miss, and "I didn't catch it" where the exercise has that key (Crowd and
   Far: answers.js P.catchEx); a listen-only item adds one. Before, a Crowd or Far stretch could reach 5. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {}, I = E.items = E.items || {};
  // STEP: the bins (s); PREFER: extra cost per bin for a recording outside the trial's own kinds (a room's or a
  // venue's), so the trial's own kinds win unless they are heard more; LIMIT: the most hearings of any half-second in a
  // fortnight; a stretch whose three-week count plus the hearings the trial can add (hearings()) would pass LIMIT
  // somewhere is not played (live babble and synthetic noise stand in); CAP: the count that already stops a trial of
  // two hearings (LIMIT + 1 - 2; the tests use it); SHARE: the recorded share of Far and Echo trials (R7).
  var P = { STEP: 0.5, WEEK: 7 * 86400000, PREFER: 1, LIMIT: 4, CAP: 3, SHARE: 0.45, MAXC: 35 };

  function X() { return I.data; }
  function week(t) { return Math.floor((+t || 0) / P.WEEK); }
  function nBins(id) { var c = X().clip(id); return Math.max(1, Math.round(((c && +c.dur) || 10) / P.STEP)); }
  function lrOf(ctx) {
    var l = ctx && ctx.learner;
    if (l && l.state && typeof l.update === 'function') return l;
    return E.learner && E.learner.state ? E.learner : null;
  }
  function clock(lr) { return lr && typeof lr.clock === 'function' ? lr.clock() : Date.now(); }
  function digits(s, n) { var a = new Array(n), i; for (i = 0; i < n; i++) { var ch = s && s.charAt(i); a[i] = ch ? (parseInt(ch, 36) || 0) : 0; } return a; }
  function str(a) { return a.map(function (x) { return Math.max(0, Math.min(P.MAXC, x | 0)).toString(36); }).join(''); }
  /** The record of bed `id` shifted to the week of t (a copy; nothing is written). */
  function rec(lr, id, t) {
    var n = nBins(id), r = lr && lr.state && lr.state.bedx && lr.state.bedx[id], w = week(t), out = [digits('', n), digits('', n), digits('', n)];
    if (!r || typeof r.w !== 'number' || !Array.isArray(r.c)) return out;
    var sh = w - r.w;
    if (sh < 0) sh = 0;                                   // a clock that went back: keep the counts as they are
    for (var k = 0; k + sh < 3; k++) out[k + sh] = digits(r.c[k] || '', n);
    return out;
  }
  /** Hearings per bin over the last three calendar weeks (an upper bound on any fortnight). */
  function totals(lr, id, t) { var r = rec(lr, id, t), n = r[0].length, a = new Array(n); for (var i = 0; i < n; i++) a[i] = r[0][i] + r[1][i] + r[2][i]; return a; }
  function binsOf(start, secs, n) {
    var b0 = Math.floor(start / P.STEP + 1e-9), b1 = Math.ceil((start + Math.max(P.STEP, secs)) / P.STEP - 1e-9), out = [];
    for (var b = b0; b < b1 && out.length < n; b++) out.push(((b % n) + n) % n);
    return out;
  }
  /** Train beds of these kinds in the build (the current pack phase: items/data.js idx), as [{id, kind}]. */
  function candidates(kinds) {
    var beds = X().idx().beds || {}, out = [];
    (kinds || Object.keys(beds)).forEach(function (k) { (beds[k] || []).forEach(function (id) { out.push({ id: id, kind: k }); }); });
    return out;
  }
  /** The most hearings the trial being made can add to its stretch: o.hear, else 1 for a listen-only item (nothing to
      answer), else the trial and its replay after a miss, plus "I didn't catch it" in an exercise with that key (the
      exercise: o.ex, else the generation in progress, items/common.js current()). */
  function hearings(o) {
    if (o && +o.hear > 0) return +o.hear;
    var cur = I.common && typeof I.common.current === 'function' ? I.common.current() : null;
    if (cur && cur.setting && cur.setting.listen) return 1;
    var ex = (o && o.ex) || (cur && cur.ex), A = E.answers;
    return 2 + (ex && A && A.P && A.P.catchEx && A.P.catchEx[ex] ? 1 : 0);
  }
  /* o = {ctx, kinds: recorded kinds the trial may use (default: every kind), prefer: kinds that fit the scene (others
     cost PREFER per bin), secs: how long the trial plays the bed, ex, hear (hearings())}. The least-heard stretch over
     the stretches the trial's hearings keep within LIMIT (sum of its bins' three-week counts, its busiest bin breaking
     ties, then the rng); null when no such stretch exists. */
  function pick(rng0, o) {
    o = o || {};
    var rng = rng0 && typeof rng0.fork === 'function' ? rng0.fork('bed-pick') : rng0;   // its own stream: no other draw moves
    // only recordings whose pack is in now (or in a fromPacks scope): a set never waits for a pack (items/data.js)
    var okP = X().packTest ? X().packTest() : null;
    var cand = candidates(o.kinds).filter(function (c) { var cl = X().clip(c.id); return !okP || !cl || okP(cl.pack || ''); });
    // 1.2 D3 (heldout.js): never a recording this player's seed holds out of training (the generation's own context when
    // the caller passed none)
    var cur = I.common && I.common.current ? I.common.current() : null, ps = E.heldout ? E.heldout.seedOf(o.ctx || (cur && cur.ctx)) : null;
    if (ps) cand = cand.filter(function (c) { return !E.heldout.has(ps, c.id); });
    var lr = lrOf(o.ctx), t = clock(lr), secs = Math.max(P.STEP, +o.secs || 3), best = null, ties = 0, room = P.LIMIT - hearings(o);
    if (!cand.length) return null;
    var pref = {}; (o.prefer || []).forEach(function (k) { pref[k] = 1; });
    var hasPref = cand.some(function (c) { return pref[c.kind]; });
    cand.forEach(function (c) {
      var tot = totals(lr, c.id, t), n = tot.length, k = Math.min(n, Math.ceil(secs / P.STEP) + 1), pen = hasPref && !pref[c.kind] ? P.PREFER * k : 0;
      for (var s = 0; s < n; s++) {
        var sum = 0, mx = 0;
        for (var j = 0; j < k; j++) { var v = tot[(s + j) % n]; sum += v; if (v > mx) mx = v; }
        if (mx > room) continue;                          // this trial's hearings would take it past LIMIT
        var cost = sum + pen + 0.5 * mx;
        if (!best || cost < best.cost - 1e-9) { best = { cost: cost, id: c.id, kind: c.kind, s: s, mx: mx }; ties = 1; }
        else if (Math.abs(cost - best.cost) <= 1e-9 && rng.next() < 1 / ++ties) best = { cost: cost, id: c.id, kind: c.kind, s: s, mx: mx };
      }
    });
    if (!best) return null;
    // a start inside the first bin of the stretch (the bins it touches are the ones counted)
    var off = Math.round((best.s * P.STEP + rng.next() * P.STEP * 0.5) * 1000) / 1000;
    return { id: best.id, offset: off, kind: best.kind };
  }
  /** The recorded beds a trial's audio plays: [{id, offset, secs}] (Seek's live scene included). */
  function played(audio) {
    var out = [];
    if (!audio) return out;
    var secs = +audio.dur || 0;
    (audio.beds || []).forEach(function (b) { if (b && b.kind === 'ambience' && b.bed && typeof b.offset === 'number') out.push({ id: b.bed, offset: b.offset, secs: secs || 4 }); });
    var lb = audio.live && audio.live.bed;
    if (lb && lb.kind === 'ambience' && lb.bed && typeof lb.offset === 'number') out.push({ id: lb.bed, offset: lb.offset, secs: 30 });
    return out;
  }
  /** Count `times` hearings of every recorded stretch in `audio` for this learner (at time t). Returns the bins added. */
  function note(lr, audio, times, t) {
    if (!lr || !lr.state || !(times > 0)) return 0;
    var list = played(audio), st = lr.state, added = 0;
    if (!list.length) return 0;
    t = t || clock(lr);
    st.bedx = st.bedx || {};
    list.forEach(function (b) {
      if (!X().clip(b.id)) return;
      var r = rec(lr, b.id, t), n = r[0].length;
      binsOf(b.offset, b.secs, n).forEach(function (i) { r[0][i] = Math.min(P.MAXC, r[0][i] + times); added++; });
      st.bedx[b.id] = { w: week(t), c: [str(r[0]), str(r[1]), str(r[2])], at: t };
    });
    return added;
  }
  /** The most-heard bin of any bed over the last three weeks (for tests and the sims). */
  function busiest(lr, t) {
    var m = 0, at = null;
    Object.keys((lr && lr.state && lr.state.bedx) || {}).forEach(function (id) { totals(lr, id, t || clock(lr)).forEach(function (v, i) { if (v > m) { m = v; at = id + '@' + (i * P.STEP); } }); });
    return { n: m, at: at };
  }

  I.beds = { P: P, pick: pick, note: note, played: played, totals: totals, rec: rec, week: week, busiest: busiest, candidates: candidates, hearings: hearings };
})(typeof window !== 'undefined' ? window : globalThis);
