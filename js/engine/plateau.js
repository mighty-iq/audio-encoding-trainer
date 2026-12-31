/* Earshot engine — plateau detection from the log (PLAN §7). Per exercise: no personal best for ≥ 4 sessions and a
   flat trend over the last 10 sessions with the exercise: Bayesian linear regression of the session index
   (dB-equivalent, focus-weighted over a fixed dial set) on session number, slope prior N(0, 0.5²); flat = the
   one-sided 80 % bound of the slope lies below +0.15 dB per session (a falling trend is a stall too), for 4
   windows in a row (so the earliest call comes at the 13th session with the exercise; later for Seek, whose short
   sets need more sessions to fill a window). Operating point and its
   simulated error rates in docs/dev/progress/engine.md. Breakers, in order, each with a player-facing reason:
   widen variety (only when the rise adds something this exercise varies, named in the text: varietyGain);
   switch the focus dial; more anchors; a strategy card; sleep after same-day runs; a rest (the
   exercise's draw weight is a fifth for the next three planned sessions; never for the current Focus target).
   check() has no side effects; the caller applies the breaker with apply(ex, result, {learner, log}) right after
   check() returns one (the session does: review H1), else the same breaker repeats and nothing changes; at most
   one breaker per 3 sessions. Partial and learn:false sets are left out, and so are (1.2) Storm sets, Wild Night sets
   and event trials; a Storm session gets no card. check() runs after the current session is in the log (so "today"
   counts it). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var ORDER = ['variety', 'focus', 'anchors', 'strategy', 'sleep', 'switch'];
  /* 1.1 (plan B4): diagnosis before breakers, in order — dose (the exercise got less than its daily amount on most of
     its recent training days), schedule stage (random mixing with a measured switch cost, or long blocked stretches),
     new material (a live-voice kind not yet met), anchors and listen-only blocks, a strategy card, sleep (same-day
     repetition), rest, then a switch of the focus dial. Only levers that apply are used, none of the last two again,
     at most one card per session; each text promises only what its lever does. */
  var ORDER11 = ['dose', 'stage', 'material', 'anchors', 'strategy', 'sleep', 'rest', 'focus'];
  function v11() { return E.SCHEDULE !== '1.0' && !!E.stage && !!E.dose; }
  var NAMES = { crowd: 'Crowd', far: 'Far', strange: 'Strange voices', repair: 'Repair', echo: 'Echo', seek: 'Seek', voices: 'Voices', conversation: 'Conversation' };
  var STRATEGY = {
    crowd: 'Lock on to the call sign first, then stay with that voice: its pitch, its pace, where it sits. Let the other words go past.',
    far: 'Use the first sentence to tune in to the room. Listen for the start of each word, where the echo blurs least.',
    strange: 'Let the first phrases wash over you: ears re-tune to a new voice within a handful of sentences. Then listen for the sounds this voice changes.',
    repair: 'Hold the whole sentence in mind, then pick the word that fits both what you caught of it and what the sentence means.',
    echo: 'Picture each detail as it arrives: a face for the name, the place, a clock for the time.',
    seek: 'Move in small steps and compare: louder means closer. With headphones, turn so the voice sits about 30° to one side.',
    voices: 'Give each voice one feature you can name: pitch, pace, accent, or how its sentences end.',
    conversation: 'As each voice starts, give it a label (higher or lower, quicker or slower) and tie its key words to it; follow who asked and who answered.'
  };
  var Z80 = 1.2816;
  // Operating point tuned on simulated learners (tests/sim; docs/dev/progress/engine.md): 10-session windows, the
  // trend must look flat for 4 consecutive windows; residual SD floored at 0.35 dB-eq; each window holds ≥ 80 scored
  // trials, or six sets' worth for short-set exercises (Seek), widening up to 16 sessions to get them.
  // Optional: z (bound, default 80 % one-sided), maxSlope (cap on the slope estimate), twoSided.
  var DEFAULTS = { window: 10, band: 0.15, minSigma: 0.35, priorSd: 0.5, minTrials: 80, setsMin: 6, maxWindow: 16, persist: 4, pbSessions: 4,
    twoSided: false };
  // 1.1 schedule: an exercise comes up in fewer sessions with 2–3× the trials each (B1), so windows count fewer
  // sessions with a larger trial minimum (tuned in tests/sim like 1.0's; docs/dev/progress/engine.md)
  var DEFAULTS11 = { window: 6, persist: 3, minTrials: 160, setsMin: 10, maxWindow: 10, pbSessions: 3 };
  function config(extra) { return Object.assign({}, DEFAULTS, E.SCHEDULE !== '1.0' && E.stage && E.dose ? DEFAULTS11 : {}, extra || {}); }

  // A set's trials that trained its dials. A Seek set holds mostly Trace boards (plan D8: their ratchet and stall rule
  // are their own, js/engine/items/seek.js; the log entry carries trace.b boards): they never move the Search dials, so
  // only the Search part counts here, and a set without Search trials is left out (requests 2026-12-03 18:53 UTC).
  function dialTrials(t) { return (t.n || 0) - (t.trace && t.trace.b > 0 ? t.trace.b : 0); }
  /* 1.2 (RV12-code M4; DECISIONS 2026-12-17 17:37 UTC): Storm sets (E2) and Wild Night sets (E1) are no evidence for a
     plateau: a Storm set trains but never moves the default record (its index stays where it was, which reads as flat),
     and a Wild Night set is learn:false. A set played in Storm: its record's mode, or, in a compacted session whose sets
     lost theirs, the session's mode; the storm and wild flags count too. */
  function storm(t, s) { return !!t && (t.storm === true || t.mode === 'storm' || (t.mode === undefined && !!s && s.mode === 'storm')); }
  function wild(t) { return !!t && (t.wild === true || t.mode === 'wild'); }
  function sessionsWith(log, ex) {
    var out = [];
    ((log && log.sessions) || []).forEach(function (s) {
      var sets = (s.sets || []).filter(function (t) { return t.ex === ex && typeof t.idx === 'number' && !t.partial && t.learn !== false && !storm(t, s) && !wild(t) && dialTrials(t) > 0; });
      if (!sets.length) return;
      var foci = {}, trials = 0;
      // trials memory could answer (R14 c: t.memory) and event trials (1.2 B10: t.ev.n) are no evidence: out of the
      // window's trial count
      sets.forEach(function (t) { trials += dialTrials(t) - (t.warmups || 0) - (t.memory || 0) - (t.ev && t.ev.n || 0); Object.keys(t.foci || {}).forEach(function (k) { foci[k] = (foci[k] || 0) + t.foci[k]; }); });
      out.push({ s: s, last: sets[sets.length - 1], pb: sets.some(function (t) { return t.pb; }), foci: foci, trials: trials });
    });
    return out;
  }
  // Session index over a fixed set of dials (present in every session of the window), weighted by how often each
  // was the focus there; dB-equivalent like flow.index. A dial that joins mid-window cannot fake a trend.
  function windowIndex(ex, win) {
    var meta = E.dialMeta[ex] || {}, ref = meta.primary ? E.dialDef(ex, meta.primary).slope : 0.25, w = {};
    win.forEach(function (x) { Object.keys(x.foci).forEach(function (k) { w[k] = (w[k] || 0) + x.foci[k]; }); });
    var val = function (x, k) { var a = x.last.avg && x.last.avg[k] !== undefined ? x.last.avg : x.last.end; return a ? a[k] : undefined; };
    var ids = Object.keys(w).filter(function (k) { return win.every(function (x) { return val(x, k) !== undefined; }); });
    if (!ids.length) ids = Object.keys((win[0].last && win[0].last.end) || {}).filter(function (k) { return win.every(function (x) { return val(x, k) !== undefined; }); });
    if (!ids.length) return null;
    var tw = 0; ids.forEach(function (k) { tw += w[k] || 1; });
    return win.map(function (x) {
      var v = 0;
      ids.forEach(function (k) { var d = E.dialDef(ex, k); v += (w[k] || 1) / tw * d.dir * d.slope * (val(x, k) - d.prior.m) / ref; });
      return v;
    });
  }
  // Slope posterior (dB-eq per session) from points y_i at x_i = 0…k−1 with noise σ.
  function trend(ys, sigma, priorSd, z) {
    var k = ys.length, xm = (k - 1) / 2, sxx = 0, sxy = 0, ym = 0, i;
    for (i = 0; i < k; i++) ym += ys[i];
    ym /= k;
    for (i = 0; i < k; i++) { sxx += (i - xm) * (i - xm); sxy += (i - xm) * (ys[i] - ym); }
    var prec = sxx / (sigma * sigma) + 1 / (priorSd * priorSd);
    var mean = (sxy / (sigma * sigma)) / prec, sd = Math.sqrt(1 / prec), zz = z || Z80;
    return { slope: mean, sd: sd, lo: mean - zz * sd, hi: mean + zz * sd };
  }
  function residualSd(ys) {
    var k = ys.length, xm = (k - 1) / 2, ym = 0, sxx = 0, sxy = 0, i;
    for (i = 0; i < k; i++) ym += ys[i];
    ym /= k;
    for (i = 0; i < k; i++) { sxx += (i - xm) * (i - xm); sxy += (i - xm) * (ys[i] - ym); }
    var b = sxy / sxx, ss = 0;
    for (i = 0; i < k; i++) { var r = ys[i] - ym - b * (i - xm); ss += r * r; }
    return Math.sqrt(ss / Math.max(1, k - 2));
  }
  // Flatness of the trend over the window of `win` sessions ending at index `end` (exclusive) of `ss`; the window
  // widens (up to maxWindow sessions) until it holds the trial minimum.
  function flatAt(ex, ss, end, win, band, cfg) {
    var minT = cfg.minTrials || 80, st = (E.dialMeta[ex] || {}).setTrials;
    if (cfg.setsMin && st) minT = Math.min(minT, cfg.setsMin * st); // short-set exercises (Seek: 6 trials a set)
    var w = ss.slice(Math.max(0, end - win), end), cap = Math.max(cfg.maxWindow || 12, win);
    if (w.length < win) return null;
    var cnt = function (a) { return a.reduce(function (t, x) { return t + (x.trials || 0); }, 0); };
    while (cnt(w) < minT && w.length < cap && end - w.length > 0) w = ss.slice(end - w.length - 1, end);
    if (cnt(w) < minT) return null;
    var ys = windowIndex(ex, w);
    if (!ys) return null;
    var sig = Math.max(cfg.minSigma || 0.25, residualSd(ys)), t = trend(ys, sig, cfg.priorSd || 0.5, cfg.z);
    t.flat = (cfg.twoSided ? (t.hi < band && t.lo > -band) : t.hi < band) && !(cfg.maxSlope !== undefined && t.slope >= cfg.maxSlope);
    t.win = w; t.ys = ys;
    return t;
  }
  // The progression mode: opts.mode when the caller passes it, else the app's settings (undefined without either).
  function modeOf(opts) {
    var mode = opts.mode;
    try { if (mode === undefined && ES.core && ES.core.store && ES.core.store.peek) mode = ((ES.core.store.peek('profile') || {}).settings || {}).mode; }
    catch (e) { /* no app context (simulations, tests) */ }
    return mode;
  }
  // The exercise behind the current Focus target: opts.mode and opts.lab when the caller passes them, else the
  // app's settings and Lab context; null outside Focus mode or without a target.
  function focusTarget(opts) {
    var mode = modeOf(opts), lab = opts.lab;
    try {
      if (lab === undefined && ES.lab) lab = typeof ES.lab.context === 'function' ? ES.lab.context() : typeof ES.lab.forPlanner === 'function' ? ES.lab.forPlanner() : null;
    } catch (e) { /* no app context (simulations, tests) */ }
    var tm = mode === 'focus' && E.controller && E.controller.targetOf ? E.controller.targetOf(lab, opts.headphones) : null;
    return tm ? tm.ex : null;
  }
  // What the variety breaker would add now (1.0.1, plan C9: in 1.0 two thirds of its firings changed nothing, R0 A4):
  // {from, to, adds:[phrases from the generator's variety(b0, b1)]}, or null when it can add nothing: Variety mode
  // (always at the widest), Path mode (its steps set their own variety), variety already at the widest, or a rise
  // that crosses nothing the generator widens. The breaker is then skipped, so its text never promises more.
  var VARIETY_STEP = 0.3;
  function varietyGain(ex, lr, mode) {
    if (mode === 'variety' || mode === 'path') return null;
    var b0 = lr.state.breadth[ex];
    if (typeof b0 !== 'number') b0 = 0.2;
    var b1 = Math.min(1, Math.round((b0 + VARIETY_STEP) * 100) / 100), gen = E.items && E.items[ex], adds = [];
    if (!(b1 > b0) || !gen || typeof gen.variety !== 'function') return null;
    try { adds = gen.variety(b0, b1) || []; } catch (e) { adds = []; }
    return adds.length ? { from: b0, to: b1, adds: adds } : null;
  }
  function pct(x) { return Math.round(x * 100) + ' %'; }
  function listText(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function sameDayCount(log, now) {
    var day = new Date(now).toDateString(), n = 0;
    // sessions with at least one answered trial (FRESH-A #6); the current one is in the log
    ((log && log.sessions) || []).forEach(function (s) { if (s.start && new Date(s.start).toDateString() === day && (E.planner ? E.planner.answered(s) : true)) n++; });
    return n;
  }

  function lastSid(log) { var ss = (log && log.sessions) || []; return ss.length ? String(ss[ss.length - 1].id || ss[ss.length - 1].start || '') : ''; }
  // the log's last session (the current one) is a Storm session, or played this exercise in Storm
  function stormSession(log, ex) {
    var ss = (log && log.sessions) || [], s = ss[ss.length - 1];
    if (!s) return false;
    if (s.mode === 'storm') return true;
    return (s.sets || []).some(function (t) { return t && t.ex === ex && storm(t, s); });
  }
  /* 1.3 (CONTRACTS-v1.3 2.5, K13): the player's mix. opts.mix is the stored record (js/engine/mix.js, or the profile's when
     the caller passes none): an exercise that is off gets neither the dose nor the rest lever (the plan leaves it out
     anyway), one that is More is never rested. */
  function mixState(ex, opts) {
    var mix = opts.mix;
    if (mix === undefined) { try { mix = ES.core && ES.core.store && ES.core.store.peek ? ((ES.core.store.peek('profile') || {}).settings || {}).mix : null; } catch (e) { mix = null; } }
    var s = mix && typeof mix === 'object' && mix.ex && typeof mix.ex === 'object' ? mix.ex[ex] : null;
    return s === 'off' || s === 'more' ? s : 'on';
  }
  function check(ex, opts) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), log = opts.log || (ES.core && ES.core.store && ES.core.store.get && ES.core.store.get('log')) || { sessions: [] };
    var now = opts.now || lr.clock(), cfg = config(opts.cfg), win = cfg.window, band = cfg.band;
    // RV12-code M4: a Storm session never fires a breaker (each changes the default mode's record): the card waits for a
    // session in the player's own mode. The current session is the log's last; opts.mode 'storm' says so too.
    if (opts.mode === 'storm' || stormSession(log, ex)) return null;
    var all = sessionsWith(log, ex);
    if (all.length < win + 1) return null;
    var pl = lr.state.plat[ex] || {};
    if (pl.at !== undefined && all.length - pl.at < 3) return null;
    // 1.1: at most one plateau card per session, across exercises (B4)
    if (v11()) { var sid = lastSid(log), plats = lr.state.plat || {}; if (sid && Object.keys(plats).some(function (k) { return plats[k] && plats[k].sid === sid; })) return null; }
    if (all.slice(-(cfg.pbSessions || 4)).some(function (x) { return x.pb; })) return null;
    // the trend must look flat for the window ending now and for the ones ending 1 … persist−1 sessions earlier
    var t = flatAt(ex, all, all.length, win, band, cfg), persist = cfg.persist;
    if (!t || !t.flat) return null;
    for (var pi = 1; pi < persist; pi++) { var tp = flatAt(ex, all, all.length - pi, win, band, cfg); if (!tp || !tp.flat) return null; }
    var lastN = t.win, ys = t.ys;
    // RV11-play P16: no card in a fresh-ears sitting (a slip there is the break itself), nor when the window holds a
    // break of more than 14 days between two of its sessions (a trend across a long break is the break). A window that
    // merely spans more than 14 days is an exercise trained every few days: still checked (the span alone cut the
    // simulated detection of real stalls from 45 % to 13 %).
    var ls = (log.sessions || [])[(log.sessions || []).length - 1];
    if (ls && (ls.sets || []).some(function (x) { return x && x.kind === 'fresh'; })) return null;
    for (var wi = 1; wi < lastN.length; wi++) { var a0 = lastN[wi - 1].s, a1 = lastN[wi].s; if (a0 && a1 && (a1.start || 0) - (a0.end || a0.start || 0) > 14 * 86400000) return null; }
    if (v11()) return check11(ex, opts, lr, log, now, cfg, t, all, pl);
    // next applicable breaker
    var k = pl.k === undefined ? 0 : (pl.k + 1) % ORDER.length, today = sameDayCount(log, now), guard = 0, kind;
    var target = focusTarget(opts), vg = varietyGain(ex, lr, modeOf(opts));
    while (guard++ < ORDER.length) {
      kind = ORDER[k];
      if (kind === 'variety' && !vg) { k = (k + 1) % ORDER.length; continue; }   // nothing to widen (1.0.1, C9)
      if (kind === 'sleep' && today < 2) { k = (k + 1) % ORDER.length; continue; } // today counts the current session
      // the current Focus target is never rested: the plan keeps its share (FINAL-CHECK FC-01)
      if (kind === 'switch' && target === ex) { k = (k + 1) % ORDER.length; continue; }
      if (kind === 'focus' && lr.active(ex, { ctxKey: lr.ctxKey(ex, !!opts.headphones) }).filter(function (d) { return !d.family; }).length < 2) { k = (k + 1) % ORDER.length; continue; }
      break;
    }
    var name = NAMES[ex] || ex, focusDial = leastFocused(all, lr, ex, opts.headphones);
    win = lastN.length;
    // Reason in the player's terms (review C10): the trend is a dB-equivalent index where up = better; exercises
    // without a primary dB dial get no unit; a clearly falling trend says so.
    var nb = cfg.pbSessions || 4, dB = !!(E.dialMeta[ex] && E.dialMeta[ex].primary), slipped = t.hi < 0;
    var reason = name + ' has set no new best in ' + nb + ' sessions, and ' + (slipped ? 'its level has slipped a little over the last ' + win + ' sessions.'
      : dB ? 'its level moved less than ' + band + ' dB a session over the last ' + win + '.' : 'its level has barely moved over the last ' + win + ' sessions.');
    var text = {
      variety: vg ? 'The next ' + name + ' sets widen their variety from ' + pct(vg.from) + ' to ' + pct(vg.to) + ': ' + listText(vg.adds) +
        '. Wider variety makes a skill more general, and a fresh mix gives the skill something new to work on.' : '',
      focus: 'The next sets push a different dial (' + (focusDial ? E.dialDef(ex, focusDial).label.toLowerCase() : 'another dial') + ') to its edge while the rest sit at comfort.',
      anchors: 'More easy trials go in between the hard ones for a while, so the hard trials have something to build on.',
      strategy: (E.answers && E.answers.profileText(lr, ex) ? E.answers.profileText(lr, ex) + ' ' : '') + 'Try this: ' + (STRATEGY[ex] || ''),
      sleep: 'This is your ' + ordinal(today) + ' session today. Same-day repetition wears a skill thin; sleep consolidates practice, so tomorrow is a good time for the next session.',
      switch: name + ' comes up much less often in your next three sessions, so the plan trains other situations; you can still pick it from Exercises.'
    }[kind];
    return { ex: ex, reason: reason, breaker: { kind: kind, dial: kind === 'focus' ? focusDial : undefined, text: text },
      trend: { slope: t.slope, lo: t.lo, hi: t.hi, sessions: win, last: ys[ys.length - 1], slipped: slipped }, chimera: true };
  }
  // ---- 1.1 diagnosis (B4)
  // the day's amount in the words the player sees: trials, or answers and trials where a trial asks several questions
  // (Echo, Conversation, Seek: dose.UNIT), and heard items in accent work (RV11-play P5)
  function amountText(ex, amt) {
    var unit = (E.dose.UNIT || {})[ex] || 1, trials = Math.ceil(amt.scored / unit);
    var s = unit > 1 ? 'about ' + amt.scored + ' answers in ' + trials + ' trials' : 'about ' + amt.scored + ' trials';
    return amt.total > amt.scored ? s + ' and ' + (amt.total - amt.scored) + ' heard' : s;
  }
  function check11(ex, opts, lr, log, now, cfg, t, all, pl) {
    var D = E.dose, S = E.stage, ck = lr.ctxKey(ex, !!opts.headphones), name = NAMES[ex] || ex, hist = pl.hist || [];
    var today = sameDayCount(log, now), target = focusTarget(opts), mode = modeOf(opts);
    // dose: the last four training days of this exercise, against its amount on each day's role
    var days = D.days(lr, ex).filter(function (r) { return r[1] > 0; }).slice(-4), under = days.filter(function (r) {
      var a = D.amountOf(ex, r[3], lr); return r[1] < a.scored || r[1] + Math.min(r[2], a.total - a.scored) < a.total; });
    var rec = S.record(lr, ex, ck, 'focus'), sw = S.switchCost(rec), focusDial = leastFocused(all, lr, ex, opts.headphones);
    var amt = D.amountOf(ex, 'edge', lr);
    var unlockable = S.liveKinds(ex).filter(function (k) { return !S.liveOn(lr, ck, k) && !((lr.state.unlock || {})[ck]); });
    var listen = D.kindOf(ex) !== 'accent', mix = mixState(ex, opts);
    var apply = {
      dose: mix !== 'off' && days.length >= 2 && under.length * 2 >= days.length,
      stage: mode !== 'variety' && ((rec.s === 'random' && sw.s > S.GATE.swMax) || (rec.s === 'blocked' && rec.days >= 4)),
      material: unlockable.length > 0,
      anchors: true, strategy: !!STRATEGY[ex], sleep: today >= 2,
      rest: target !== ex && mix === 'on',
      focus: lr.active(ex, { ctxKey: ck }).filter(function (d) { return !d.family && !d.live; }).length >= 2
    };
    // in order, the first lever that applies and has not been tried in this stall (a stall: breakers less than 20
    // sessions apart); when every applicable lever has been tried, start again from the top (never the last one)
    var episode = pl.at !== undefined && all.length - pl.at < 20 ? (pl.tried || []) : [], kind = null;
    var open = ORDER11.filter(function (k) { return apply[k] && episode.indexOf(k) < 0; });
    if (!open.length) { episode = []; open = ORDER11.filter(function (k) { return apply[k] && k !== hist[hist.length - 1]; }); }
    kind = open[0] || 'strategy';
    var tried = episode.concat([kind]);
    var nb = cfg.pbSessions || 4, win = t.win.length, dB = !!(E.dialMeta[ex] && E.dialMeta[ex].primary), slipped = t.hi < 0, band = cfg.band;
    var reason = name + ' has set no new best in ' + nb + ' sessions, and ' + (slipped ? 'its level has slipped a little over the last ' + win + ' sessions.'
      : dB ? 'its level moved less than ' + band + ' dB a session over the last ' + win + '.' : 'its level has barely moved over the last ' + win + ' sessions.');
    var kindName = unlockable.length ? (S.kindFamily(ex, unlockable[0]) ? S.FAMILY[S.kindFamily(ex, unlockable[0])] : S.LIVE[unlockable[0]]) : '';
    var text = {
      dose: name + ' got less than its daily amount on ' + under.length + ' of its last ' + days.length + ' training days, and practice spread thinly can stay below what a day needs. ' +
        'Its next 5 sessions put it first and keep time for its full daily amount (' + amountText(ex, amt) + ').',
      stage: rec.s === 'random' ? 'Mixing slows down: ' + name + ' keeps each kind of trial for 5 to 8 trials in a row again, so each can settle before they mix.'
        : name + ' now changes the kind of trial every 5 to 8 trials instead of keeping one for a whole set.',
      material: 'Something new joins ' + name + ': ' + kindName.toLowerCase() + ', voices that change while they talk. It gets a set of its own first, and the other settings ease to pay for it.',
      anchors: 'More easy trials go in between the hard ones for the next 40 trials of ' + name + (listen ? ', and its next 3 sets add listen-only blocks: new sentences from the same voices and conditions, played with their words while you rest.' : '.'),
      strategy: (E.answers && E.answers.profileText(lr, ex) ? E.answers.profileText(lr, ex) + ' ' : '') + 'Try this: ' + (STRATEGY[ex] || ''),
      sleep: 'This is your ' + ordinal(today) + ' session today. Same-day repetition wears a skill thin; sleep consolidates practice, so tomorrow is a good time for the next session.',
      rest: name + ' comes up much less often in your next three sessions, so the plan trains other situations; you can still pick it from Exercises.',
      focus: 'The next sets push a different dial (' + (focusDial ? E.dialDef(ex, focusDial).label.toLowerCase() : 'another dial') + ') to its edge while the rest sit at comfort.'
    }[kind];
    return { ex: ex, reason: reason, breaker: { kind: kind, dial: kind === 'focus' ? focusDial : undefined, kindId: kind === 'material' ? unlockable[0] : undefined, text: text, tried: tried },
      trend: { slope: t.slope, lo: t.lo, hi: t.hi, sessions: win, last: t.ys[t.ys.length - 1], slipped: slipped }, chimera: true,
      ck: ck, diagnosis: { underDays: under.length, days: days.length, stage: rec.s, switchCost: sw.s, unlockable: unlockable.length,
        errors: E.answers ? E.answers.profile(lr, ex) : null } };
  }
  function leastFocused(ss, lr, ex, hp) {
    var cnt = {}, ck = lr.ctxKey(ex, !!hp);
    lr.active(ex, { ctxKey: ck }).filter(function (d) { return !d.family; }).forEach(function (d) { cnt[d.id] = 0; });
    ss.slice(-6).forEach(function (x) { (x.s.sets || []).forEach(function (t) { if (t.ex === ex && t.focus && cnt[t.focus] !== undefined) cnt[t.focus] += Math.max(0, dialTrials(t)); }); });
    return Object.keys(cnt).sort(function (a, b) { return cnt[a] - cnt[b]; })[0] || null;
  }
  function ordinal(n) { return n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : n + 'th'; }

  // Apply a breaker to the learner record. opts.sessionsCount = sessions with this exercise so far.
  function apply(ex, res, opts) {
    opts = opts || {};
    var lr = E.lrOf(opts.learner), st = lr.state, b = res.breaker, pl = st.plat[ex] = st.plat[ex] || {};
    pl.k = ORDER.indexOf(b.kind); pl.at = opts.sessionsCount !== undefined ? opts.sessionsCount : sessionsWith(opts.log, ex).length;
    pl.last = b.kind; pl.n = (pl.n || 0) + 1;
    if (ORDER11.indexOf(b.kind) >= 0 && ORDER.indexOf(b.kind) < 0 || v11()) {
      pl.hist = (pl.hist || []).concat([b.kind]).slice(-6);
      pl.tried = (b.tried || [b.kind]).slice(-8);
      var sid = lastSid(opts.log || (ES.core && ES.core.store && ES.core.store.peek && ES.core.store.peek('log'))); if (sid) pl.sid = sid;
      var ck = res.ck || lr.ctxKey(ex, !!opts.headphones);       // the context the check diagnosed (headphones)
      if (b.kind === 'dose') pl.doseN = 5;
      if (b.kind === 'stage' && E.stage) {
        var rec = E.stage.record(lr, ex, ck, 'focus'), today = E.stage.dayOf(lr);
        if (rec.s === 'random') { rec.s = 'runs'; rec.back = (rec.back || 0) + 1; } else if (rec.s === 'blocked') rec.s = 'runs';
        rec.since = today; rec.days = 0; rec.sw = { sn: 0, ss: 0, rn: 0, rs: 0 }; rec.at = lr.clock();
      }
      if (b.kind === 'material' && E.stage) E.stage.unlock(lr, ex, ck);
      if (b.kind === 'anchors') { pl.anchorBoost = 40; if (E.dose && E.dose.kindOf(ex) !== 'accent') pl.listenN = 3; }
      if (b.kind === 'rest') pl.rest = 3;
      if (b.kind === 'focus' && b.dial) { pl.forceFocus = b.dial; pl.forceN = 30; }
      return pl;
    }
    if (b.kind === 'variety') st.breadth[ex] = Math.min(1, Math.round(((typeof st.breadth[ex] === 'number' ? st.breadth[ex] : 0.2) + VARIETY_STEP) * 100) / 100);
    if (b.kind === 'focus' && b.dial) { pl.forceFocus = b.dial; pl.forceN = 30; }
    if (b.kind === 'anchors') pl.anchorBoost = 40;
    if (b.kind === 'switch') pl.rest = 3;
    return pl;
  }

  E.plateau = { DEFAULTS: DEFAULTS, DEFAULTS11: DEFAULTS11, config: config, check: check, apply: apply, trend: trend, ORDER: ORDER, ORDER11: ORDER11, STRATEGY: STRATEGY, sessionsWith: sessionsWith,
    varietyGain: varietyGain, VARIETY_STEP: VARIETY_STEP };
})(typeof window !== 'undefined' ? window : globalThis);
