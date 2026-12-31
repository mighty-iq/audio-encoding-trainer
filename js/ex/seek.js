/* Earshot — Seek (custom exercise view; CONTRACTS §11, PLAN §6.6; 1.1 plan D8). Two games. Trace (1.1, the main
   game): a voice talks in a crowd and is clearest along a hidden path; keep a finger on the path by ear
   (js/ex/seek-trace.js; the engine's ES.engine.items.seek.trace holds the path, the law, the score and the ratchet).
   Search (1.0, the second game): find a faint voice by ear, then name its word (js/ex/seek-scene.js). A set traces
   first; each finished board earns one of the set's search scenes (a third of the set; unearned ones become more
   boards), as tracing bought time for the sub-games in the study (R10 §4). Sets the planner pins to Search dials
   (venues, overnight checks, Free mode's hand-set dials) and plan.board 'search' are Search only. This file holds
   the module (copy, Help with the study's dose, tutorial, cards, venues), the set loop, Seek weeks (an opt-in plan
   of Seek sittings) and the Trace record's keeping. Seek has no offline trial to render, so the view drives
   ES.engine.flow itself for Search and hands Play its flow context (api.flow), each answer (api.record: no second
   learner update) and the trial bar (api.level/progress). Play keeps the handle custom() returns as its view. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  function K() { return ES.ex._kit; }
  function U() { return ES.core.util; }
  function E() { return ES.engine; }
  function SC() { return ES.ex._seekScene; }
  function TV() { return ES.ex._seekTrace; }
  function TR() { var s = ES.engine && ES.engine.items && ES.engine.items.seek; return s && s.trace ? s.trace : null; }
  function fmtM(m) { return SC() ? SC().fmtM(m) : Math.round(m * 10) / 10 + ' m'; }
  function report(where, e) { var k = K(); if (k) k.report(where, e); else if (root.console) console.error('[seek ' + where + ']', e); }
  function voice(db) { return TV() ? TV().voice(db) : db + ' dB'; }
  function ord(n) { var t = n % 100, d = n % 10; return n + (t > 10 && t < 14 ? 'th' : d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th'); }
  function hm(sec) { var m = Math.round(sec / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }

  var M = {
    id: 'seek', name: 'Seek',
    short: 'Trace a hidden path by ear: a voice is clearest along it. Then find a faint voice in a noisy room.',
    card: { trains: 'Keep a finger on a hidden path where a voice in a crowd sounds clearest; later, find a faint voice and turn toward it.',
      bet: 'sound-guided movement: closed-loop tracing and head-turn practice' },
    bet: 'Sound-guided movement: steering a finger by how clear a voice sounds in a crowd, and finding a voice and turning one ear to it. One placebo-controlled study found gains in sentences in noise after tracing by sound; we found no replication, and the gains faded without play. Seek is our test.',
    betNew: true, view: 'custom', feedback: 'standard',
    strategies: ['seek.halve', 'seek.voice', 'seek.ear'],
    tips: [
      'Trace: when the voice starts to fade, stop and sweep a little to each side. The side where it comes back is the path.',
      'Trace: slow down where a corner might come. Fast moves overshoot it.',
      'Search: move in one direction for a moment and compare. Louder means keep going, quieter means turn back.',
      'Search with decoys: the voice you want is the one from the preview. The others call other words.',
      'With headphones, turn so the voice sits a little to one side: the ear facing it gets the clearer copy.'
    ],
    helpData: function () {
      var d = K() && K().dialOf('seek', 'size'), v = d && d.values;
      return {
        goal: 'Two games. Trace: a voice talks in a crowd and is clearest along a hidden path. Put your finger on the start ring and follow the path by ear to its end. Search: a voice keeps calling one word somewhere in a noisy room. Press on your dot (marked “you”), drag toward the voice, stop with it inside the ring around your dot, then tap its word.',
        dialsTitle: 'Search: what gets harder as you improve',
        dials: {
          snr: 'How loud the voice is against the noise when you stand 1 m from it. From farther away it is quieter: about 6 dB less each time the distance doubles.',
          decoys: 'Other voices calling other words. A preview tells you which voice to find.',
          // the scorer counts a stop within 1.15 × the target size (js/engine/score.js): the ring around you shows it
          size: 'How close you must stop for it to count, shown as the ring around you' + (v ? ': from within ' + fmtM(Math.round(v[0] * 1.15 * mpu() * 10) / 10) + ' down to within ' + fmtM(Math.round(v[v.length - 1] * 1.15 * mpu() * 10) / 10) + '.' : '.'),
          gap: 'The pause between calls. Longer pauses give you less to steer by.'
        },
        why: 'Search adds turning one ear to the talker, worth 1 to 3 dB in a virtual restaurant in another study.'
      };
    }
  };
  function mpu() { return SC() ? SC().M_PER_UNIT : 10; }

  /* ---- the Trace record: learner.state.trace.seek (the engine's clean() keeps it valid; the learner keeps it on load
     and the store merges it by `at`). Two fallbacks cover saves from before that (requests 2026-12-03): the stored
     learner record as written, and the newest Seek set in the log (set:done copies the record there). The newest
     `at` wins. ---- */
  function lrn() { return E().learner; }
  function fromLog() {
    var T = TR(), lg = null;
    try { lg = ES.core.store.peek('log'); } catch (e) { return null; }
    var ss = (lg && lg.sessions) || [];
    for (var i = ss.length - 1; i >= 0; i--) {
      var sets = (ss[i] && ss[i].sets) || [];
      for (var j = sets.length - 1; j >= 0; j--) { var t = sets[j] && sets[j].ex === 'seek' && sets[j].trace; if (t && t.st) return T.clean(t.st); }
    }
    return null;
  }
  function traceState() {
    var T = TR(), lr = lrn(), st = T.load(lr), best = st, raw = null;
    try { raw = ES.core.store.peek('learner'); } catch (e) { raw = null; }
    [raw && raw.trace ? T.clean(raw.trace.seek) : null, fromLog()].forEach(function (x) { if (x && x.at > best.at) best = x; });
    if (best !== st) T.save(lr, best);
    return best;
  }
  function keep(st) { var c = JSON.parse(JSON.stringify(st)); c.h = c.h.slice(-8); c.y = c.y.slice(-8); return c; }   // the copy a log entry carries
  function saveL() { var L = lrn(); try { if (L && typeof L.save === 'function') L.save(); } catch (e) { report('save', e); } }

  /* ---- the set (custom view in Play) ---- */
  function needsPractice(set) {
    if (set && set.practiced) return false;
    var L = lrn(), c = L && L.state && L.state.cond;
    return !(c && ((c['seek:base'] && c['seek:base'].n) || (c['seek:hp'] && c['seek:hp'].n)));
  }
  function boardMode(plan, sc) {
    if (plan.board === 'search' || plan.board === 'trace' || plan.board === 'mix') return plan.board;
    if (plan.pin || typeof plan.focus === 'string' || plan.hint || plan.check === true || plan.kind === 'overnight' || plan.kind === 'fresh') return 'search';
    if (sc && sc.overrides && Object.keys(sc.overrides).length) return 'search';
    return 'mix';
  }
  function traceLevel(b) {
    if (b.practice) return 'Practice';
    if (b.yard) return 'Trace · yardstick board';
    return 'Trace · ' + U().fmtDb(b.ceil, 1);   // short for a phone's bar; the board's status line says the rest
  }
  M.custom = function (host, api) {
    if (SC()) SC().css();
    api = api || {};
    var sess = ES.ui.session, set = sess && sess.currentSet ? sess.currentSet() : null, S = sess && sess.state ? sess.state() : null;
    var plan = (api.set && api.set.plan) || (set && set.plan) || {}, settings = (ES.core.store.peek('profile') || {}).settings || {};
    var view = { cur: null, dead: false }, sc = set && set.sc;
    var mode = TR() && TV() && set ? boardMode(plan, sc) : 'search', nAll = set ? set.n : 0, nS = mode === 'search' ? nAll : mode === 'trace' ? 0 : Math.floor(nAll / 3);
    if (set && !sc && E().flow) {
      var lab = null;
      try { lab = ES.lab && typeof ES.lab.context === 'function' ? ES.lab.context() : ES.lab && typeof ES.lab.forPlanner === 'function' ? ES.lab.forPlanner() : null; } catch (e) { lab = null; }
      sc = E().flow.start('seek', { mode: settings.mode || 'edge', seed: (S ? S.id : 'seek') + ':' + (set.index || 0), headphones: !!settings.headphones, kind: plan.kind,
        hint: plan.hint, avoidVoices: plan.avoidVoices, daysAway: plan.daysAway, lab: lab, trials: mode === 'search' ? set.n : Math.max(1, nS), pin: plan.pin, focus: plan.focus,
        role: plan.role, check: plan.check === true ? true : undefined, family: typeof plan.family === 'string' ? plan.family : undefined,   // 1.1 planner (B1)
        packs: plan.packs === 'first' || plan.packs === 'all' || plan.packs === 'present' ? plan.packs : undefined,
        challenge: !(S && S.kind) && settings.challenge === 'hard' ? 'hard' : undefined });      // 1.3 P7 (K8)
      if (typeof api.flow === 'function') api.flow(sc); else set.sc = sc;   // the set's log entry comes from flow.end
    }
    var learn = !(sc && sc.learn === false), recentTV = [];
    function done() { if (!view.dead) { view.dead = true; game = null; if (typeof api.done === 'function') api.done({}); } }
    function counts() {
      var r = (set && set.results) || [], t = r.filter(function (x) { return x.focus === 'ceil'; });
      return { trace: t.length, fin: t.filter(function (x) { return x.correct; }).length, search: r.length - t.length };
    }
    function next() {
      if (view.dead) return;
      if (!set) { done(); return; }
      var c = counts();
      if (c.trace + c.search >= nAll) { done(); return; }
      if (mode === 'search') { search(); return; }
      if (mode === 'trace' || c.trace < nAll - nS || c.search >= Math.min(nS, c.fin)) { trace(); return; }
      search();
    }
    function show(h) { view.cur = h; h.done.then(function (out) { if (out && !out.aborted) next(); }); }
    function playing(what) { game = what; }
    /* -- Trace -- */
    function trace() {
      var T = TR(), lr = sc ? sc.lr : lrn(), st = traceState();
      if (learn && !st.prac && !st.n) { practiceTrace(1); return; }
      var seed = (sc ? sc.seed : 'seek') + ':T' + counts().trace + (set.replacements ? ':' + set.replacements : ''), b = null;
      try {
        b = T.board(ES.core.rng(seed), st, { seed: seed, fixed: !learn, breadth: (lr.state.breadth || {}).seek, playerSeed: lr.state.seed, recentVoices: recentTV,
          headphones: !!settings.headphones, learner: lr, packs: sc && sc.packs });
      } catch (e) { report('trace.board', e); }
      if (!b || !b.live) { mode = 'search'; nS = nAll; search(); return; }   // no material for a board: Search instead
      recentTV.unshift(b.voice); if (recentTV.length > 3) recentTV.pop();
      var spec = T.spec(b);
      playing('trace');
      try { if (api.level) api.level(traceLevel(b)); if (api.progress) api.progress(); } catch (e) { /* the bar is optional */ }
      show(TV().run(host, b, { onResult: function (res, resp) {
        var out = { notes: [], meter: null }, t = tallyOf(set.index);
        if (t.low0 === undefined) t.low0 = st.low;
        if (learn) {
          var r = T.after(traceState(), b, res.trace, Date.now());
          T.save(lr, r.st); out.notes = r.notes; out.meter = T.meter(r.st);
          if (E().dose && E().SCHEDULE !== '1.0' && !(sc && sc.check)) E().dose.note(lr, 'seek', 's', 1);   // one board = one trial of today's amount (B1)
          r.notes.forEach(function (n) { if (n.kind === 'stall') t.stall = n; });
        }
        t.tb++; if (res.correct) { t.tf++; t.te.push(res.trace.err); } if (b.yard) t.ty = res.trace.err;
        if (typeof api.record === 'function') api.record(spec, res, resp); else sess.record(spec, res, resp, { learned: true });
        return out;
      } }));
    }
    function practiceTrace(attempt) {
      var T = TR(), seed = 'seek-trace-practice:' + attempt, b = null;
      try { b = T.board(ES.core.rng(seed), T.fresh(), { practice: true, seed: seed, headphones: !!settings.headphones, learner: sc ? sc.lr : lrn(), packs: sc && sc.packs }); } catch (e) { report('trace.practice', e); }
      function passed() { var st = traceState(); st.prac = Math.max(1, st.prac); st.at = Date.now(); T.save(lrn(), st); saveL(); }
      if (!b || !b.live) { passed(); next(); return; }
      playing('trace');
      if (api.level) api.level('Practice');
      if (api.practice) api.practice(true);                // not "trial 1 of n": the bar, heading and Pause say practice (FRESH-B L7)
      // after an unfinished practice board the player chooses: another try, or the set (fix3-ui: the two-minute start)
      var h = TV().run(host, b, { practice: true, onResult: function (res) { if (res.correct || attempt >= 3) passed(); return { notes: [] }; },
        nextLabelFor: function (res) { return !res.correct && attempt < 3 ? 'Try again' : 'Start the set'; },
        altLabelFor: function (res) { return !res.correct && attempt < 3 ? 'Start the set' : null; } });
      view.cur = h;
      h.done.then(function (out) {
        if (!out || out.aborted) return;
        if (out.alt) passed();
        else if (out.result && !out.result.correct && attempt < 3) { practiceTrace(attempt + 1); return; }
        if (api.practice) api.practice(false);
        next();
      });
    }
    /* -- Search -- */
    function search() { if (needsPractice(set)) practice(1); else searchScene(); }
    function searchScene() {
      var spec = null;
      try { spec = sc.pending || E().flow.next(sc); } catch (e) { report('flow.next', e); }
      if (!spec) { if (mode === 'mix') { nS = 0; next(); } else done(); return; }
      if (spec.seed == null) spec.seed = sc.seed + ':' + sc.i;
      spec.ex = 'seek';
      playing('search');
      try { if (api.level) api.level(sess.levelText(spec)); if (api.progress) api.progress(); } catch (e) { /* the bar is optional */ }
      show(SC().run(host, spec, { score: function (t, r) { return E().flow.answer(sc, t, r).result; },
        onResult: function (res, resp) {
          var t = tallyOf(set.index), sl = res.slots || [];
          t.n++; if (sl[0] && sl[0].correct) t.found++; if (sl[1] && sl[1].correct) t.named++; if (res.correct) t.both++;
          if (typeof api.record === 'function') api.record(spec, res, resp); else sess.record(spec, res, resp, { learned: true });
        } }));
    }
    function practice(attempt) {
      var rng = ES.core.rng('seek-practice:' + attempt), spec = null;
      try { spec = K() ? K().tutorialTrial(M, { force: { dials: { snr: 15, decoys: 0, size: 0, gap: 0 } } }, 0, rng) : null; } catch (e) { report('practice', e); }
      if (!spec) { if (set) set.practiced = true; searchScene(); return; }
      spec.ex = 'seek';
      if (spec.seed == null) spec.seed = rng.seed;
      playing('search');
      if (api.level) api.level('Practice');
      if (api.practice) api.practice(true);
      view.cur = SC().run(host, spec, { practice: true, score: function (t, r) { return E().score(t, r); },
        nextLabelFor: function (res) { return !res.correct && attempt < 3 ? 'Try again' : mode === 'search' ? 'Start the set' : 'Go on'; } });
      view.cur.done.then(function (out) {
        if (!out || out.aborted) return;
        if (out.result && !out.result.correct && attempt < 3) { practice(attempt + 1); return; }
        if (set) set.practiced = true;
        if (api.practice) api.practice(false);
        searchScene();
      });
    }
    next();
    return { pause: function () { if (view.cur) view.cur.pause(); }, resume: function () { if (view.cur) view.cur.resume(); },
      abort: function () { view.dead = true; game = null; if (view.cur) view.cur.abort(); },
      state: function () { return view.dead ? 'done' : view.cur ? view.cur.state() : 'loading'; }, peek: function () { return view.cur ? view.cur.peek() : null; } };
  };
  M.run = function (host, spec, cfg) { return SC().run(host, spec, cfg); };   // one Search scene outside a set (tests, previews)
  M.runTrace = function (host, board, cfg) { return TV().run(host, board, cfg); };

  /* ---- per set: what Results says (FRESH-B C2 for Search), the log entry's copy of the Trace record, milestones ---- */
  var tally = {};
  function setKey(index, sid) { var S = ES.ui.session && ES.ui.session.state ? ES.ui.session.state() : null; return (sid || (S ? S.id : 's')) + ':' + index; }
  function tallyOf(index) { var k = setKey(index); return tally[k] = tally[k] || { n: 0, found: 0, named: 0, both: 0, tb: 0, tf: 0, te: [], ty: null }; }
  var MARKS = [0, -3, -6, -9, -12, -15, -18];
  if (ES.hooks && typeof ES.hooks.on === 'function') {
    // 1.3: lines for the three the screen has room for, the Trace's tally first (K8)
    ES.hooks.on('results:news', function (p) {
      var t = p && p.exId === 'seek' && !p.done && Array.isArray(p.lines) ? tally[setKey(p.index)] : null, own = [];
      if (!t) return;
      if (t.tb && TR()) {
        var st = traceState(), err = t.te.length ? t.te.reduce(function (a, x) { return a + x; }, 0) / t.te.length : null;
        own.push({ kind: 'seek', attrs: { 'data-seek-trace-tally': '' }, text: 'Trace: ' + t.tf + ' of ' + t.tb + (t.tb === 1 ? ' board' : ' boards') + ' finished' +
          (err !== null ? ', on average ' + fmtM(Math.round(err * 100) / 100) + ' from the path' : '') + '. Next: ' + voice(st.ceil) + ' on the path.' });
        if (t.stall) own.push({ kind: 'seek', attrs: { 'data-seek-stall': '' }, text: 'Your lowest level has held for ' + t.stall.boards + ' boards, so the next ' + t.stall.ease + ' boards ' +
          (t.stall.how === 'corner' ? 'have one corner fewer' : 'widen the band where the voice clears') + ' at this level. Then the boards are as before.' });
      }
      if (t.n) own.push({ kind: 'seek', attrs: { 'data-seek-tally': '' }, text: (t.tb ? 'Search: ' : 'A scene counts when both are right. ') + 'Found the spot in ' + t.found + ' of ' + t.n +
        ', named the word in ' + t.named + ' of ' + t.n + ', both in ' + t.both + '.' });
      p.lines.unshift.apply(p.lines, own);
      if (t.tb && TR() && st.weeks.on) p.lines.push({ kind: 'seek', attrs: { 'data-seek-weeks': '' }, text: weekLine(st) });
    });
    // between sets: Seek time for Seek weeks, the record's copy in the log entry (kept when the learner is reloaded),
    // and a milestone when the set reached a new round level (shown with the Chimera invitation on Results)
    ES.hooks.on('set:done', function (p) {
      var e = p && p.set, T = TR();
      if (!e || e.ex !== 'seek' || p.demo || !T || e.learn === false) return;
      var t = tally[setKey(p.index, p.session)], st = traceState(), wk = U().weekKey(Date.now()), sec = Math.round((e.activeMs || 0) / 1000);
      st.sec += sec; if (st.wk.k !== wk) st.wk = { k: wk, s: 0 }; st.wk.s += sec; st.at = Date.now();
      T.save(lrn(), st); saveL();
      e.trace = t && t.tb ? { b: t.tb, f: t.tf, err: t.te.length ? Math.round(t.te.reduce(function (a, x) { return a + x; }, 0) / t.te.length * 100) / 100 : null,
        y: t.ty, ceil: st.ceil, k: st.k, st: keep(st) } : { b: 0, st: keep(st) };
      var m = t && t.low0 !== undefined ? MARKS.filter(function (x) { return t.low0 > x && st.low <= x; }).pop() : undefined;
      if (m !== undefined) ES.hooks.emit('milestone', { title: 'Trace: a new level', text: 'You finished a Trace board with ' + voice(m) + ' on the path.' });
      if (t && t.stall) ES.hooks.emit('plateau', { exId: 'seek', reason: 'trace-stall', text: 'Trace: the next boards ease off at your level for a while.' });
    });
  }

  /* ---- Help: both games, the study behind Trace with its dose, the Trace meter now, Seek weeks. fix4-ui (FRESH-C 4):
     the game being played comes first (Trace, the main game, when none is): the goal, then that game's part. ---- */
  var game = null;                                         // 'trace' | 'search' while a board or a scene is on screen
  M.helpBody = function (el) {
    addCards();
    var u = U(), kit = u.el('div'), tr = u.el('div');
    K().helpBody(M, kit); traceHelp(tr);
    var nodes = Array.prototype.slice.call(kit.childNodes), g = { lead: [], dials: [], tips: [], bet: [], why: [] }, at = 'lead';
    nodes.forEach(function (n, i) {
      var cls = n.classList || { contains: function () { return false; } }, nx = nodes[i + 1], nc = nx && nx.classList;
      if (i === 0) { g.lead.push(n); return; }
      if (n.tagName === 'H3') at = nc && nc.contains('help-dials') ? 'dials' : nc && nc.contains('tips') ? 'tips' : at;
      else if (cls.contains('bet')) at = 'bet';
      else if (cls.contains('help-why')) at = 'why';
      g[at].push(n);
    });
    var trace = Array.prototype.slice.call(tr.childNodes), search = g.dials.concat(g.why);
    var order = game === 'search' ? [g.lead, search, g.tips, g.bet, trace] : [g.lead, trace, g.tips, g.bet, search];
    order.forEach(function (list) { list.forEach(function (n) { el.appendChild(n); }); });
    return el;
  };
  var helpSheet = null;
  M.openHelp = function (opts) {
    addCards();
    if (!ES.ui || typeof ES.ui.sheet !== 'function') return null;
    var acts = opts && opts.actions && opts.actions.length ? opts.actions : [{ label: 'Got it', kind: 'primary', value: 'ok' }];
    helpSheet = ES.ui.sheet({ title: M.name + ': how it works', cls: 'sheet-help', label: M.name + ' help', body: function (b) { M.helpBody(b); }, actions: acts });
    if (helpSheet && helpSheet.closed) helpSheet.closed.then(function () { helpSheet = null; });
    return helpSheet;
  };
  function traceHelp(el) {
    var T = TR(), u = U();
    if (!T || !TV()) return;
    var R = T.TR.R, Y = T.TR.YARD, L = T.TR.LAW, st = traceState(), mt = T.meter(st);
    el.appendChild(u.el('h3', { class: 'help-h' }, 'Trace, the main game'));
    el.appendChild(u.el('p', null, 'A voice talks in a crowd. Along a hidden path it is at its clearest; the farther your finger strays, the fainter it gets, down to ' + L.span +
      ' dB fainter ' + L.sat + ' m away (on some boards it turns muffled and fades less). Follow the path to its end by ear. Your score is how far from the path you were on average: lower is better.'));
    el.appendChild(u.el('p', null, 'Each board you finish makes the crowd louder: the voice on the path drops ' + R.stepHi + ' dB a board while it is more than ' + R.hiAbove +
      ' dB over the crowd, then ' + R.stepLo + ' dB, down to ' + Math.abs(R.floor) + ' dB under it. Every ' + R.cornerEvery + ' finished boards a path gains a corner, up to ' + R.maxCorners +
      '. ' + R.catchAfter + ' unfinished boards in a row make the next one ' + R.catchUp + ' dB easier. The ' + ord(Y.first + 1) + ' board and every ' + ord(Y.every) +
      ' after it is a yardstick board, always ' + U().fmtDb(Y.ceil, 0) + ' with ' + Y.corners + ' corners, so you can compare your tracking over the weeks.'));
    el.appendChild(u.el('p', { class: 'mono help-trace-now', 'data-trace-now': '' }, mt.boards ? 'Now: ' + voice(mt.ceil) + ' on the path · ' + mt.corners + (mt.corners === 1 ? ' corner' : ' corners') +
      ' · ' + mt.boards + ' boards, ' + mt.finished + ' finished' + (mt.recent !== null ? ' · tracking ' + fmtM(mt.recent) + ' (median of the last ' + mt.recentN + ')' : '') +
      (mt.yardN ? ' · yardstick ' + (mt.yardN > 2 ? fmtM(mt.yardFirst) + ' → ' : '') + fmtM(mt.yardNow) : '') + '.' : 'Your first boards start with ' + voice(R.start) + ' on the path and one corner.'));
    el.appendChild(u.el('h3', { class: 'help-h' }, 'Where Trace comes from'));
    el.appendChild(u.el('p', { 'data-trace-study': '' }, 'In one placebo-controlled study, older adults with hearing aids traced the outlines of hidden shapes on a tablet, steered by a sound that changed with their distance from the outline, under babble. They played a median of 35 hours, in sittings of 30 to 60 minutes over eight weeks. Their scores for sentences in noise rose by about 25 % (about 1.5 dB), against about 4 % for a group who played a memory game; single words did not improve, and two months after play stopped the gain was gone. How much a player’s tracing improved predicted how much they gained.'));
    el.appendChild(u.el('p', null, 'Earshot 1.0’s Seek copied only the study’s search part (finding a spot by ear). Trace adds the tracing, with a voice in place of tones. Earshot’s normal plan gives Seek far less time than the study’s players spent (a goal of 3.5 hours a week), so Seek weeks are there for players who want to test the bet nearer that dose. We found no replication of the study: this is a bet we test together.'));
    weeksBox(el);
  }

  /* ---- Seek weeks: an opt-in weekly amount of Seek and a button for a Seek sitting. Weekly totals only: nothing counts
     weeks in a row, and a short week loses nothing (C5). The time is Seek sets' active time (set:done). ---- */
  var SITTING = { 60: 6, 120: 9, 210: 12 };
  /** A sitting's minutes as the planner budgets a Seek set (setTrials × secPerTrial: 6 × 45 s), to the nearest 5. */
  function sittingMin(n) { var m = (E().dialMeta || {}).seek || {}; return Math.max(5, Math.round(n * (m.setTrials || 6) * (m.secPerTrial || 45) / 60 / 5) * 5); }
  function weekSec(st) { return st.wk && st.wk.k === U().weekKey(Date.now()) ? st.wk.s : 0; }
  function weekLine(st) { return 'Seek weeks: ' + Math.round(weekSec(st) / 60) + ' of ' + st.weeks.goal + ' min this week · ' + hm(st.sec) + ' in all (the study’s players: a median of 35 h).'; }
  function setWeeks(fn) { var T = TR(), st = traceState(); fn(st.weeks); st.at = Date.now(); T.save(lrn(), st); saveL(); return st; }
  function weeksBox(el) {
    var u = U(), box = u.el('div', { class: 'seek-weeks', 'data-seek-weeks-box': '' });
    function draw() {
      var st = traceState(), w = st.weeks, S = ES.ui.session, busy = !!(ES.ui.inSet || (S && S.active && S.active()));
      u.clear(box);
      box.appendChild(u.el('h3', { class: 'help-h' }, 'Seek weeks (optional)'));
      box.appendChild(u.el('p', null, 'For players who want to test this bet at a dose nearer the study’s: pick a weekly amount and play long Seek sessions, mostly tracing, whenever you like. Weekly totals only: a short week loses nothing.'));
      if (!w.on) { box.appendChild(ES.ui.button('Start Seek weeks', { kind: 'secondary', attrs: { 'data-seek-weeks': 'on' }, onClick: function () { setWeeks(function (x) { x.on = true; x.since = U().dayKey(Date.now()); }); draw(); } })); return; }
      box.appendChild(u.el('p', { class: 'mono', 'data-seek-weeks-line': '' }, weekLine(st)));
      box.appendChild(u.el('div', { class: 'row-buttons', role: 'group', 'aria-label': 'Seek a week' }, [[60, '1 h a week'], [120, '2 h a week'], [210, '3.5 h a week (the study’s goal)']].map(function (g) {
        return ES.ui.button(g[1], { small: true, kind: w.goal === g[0] ? 'primary' : 'ghost', attrs: { 'aria-pressed': w.goal === g[0] ? 'true' : 'false', 'data-seek-goal': String(g[0]) },
          onClick: function () { setWeeks(function (x) { x.goal = g[0]; }); draw(); } });
      })));
      var n = SITTING[w.goal] || 6;
      if (busy) box.appendChild(u.el('p', { class: 'hint' }, 'Start a long Seek session from here when no session is running.'));
      else box.appendChild(ES.ui.button('Start a long Seek session (about ' + sittingMin(n) + ' minutes)', { kind: 'primary', attrs: { 'data-seek-sitting': '' }, onClick: function () { sitting(n); } }));
      box.appendChild(ES.ui.button('Stop Seek weeks', { small: true, kind: 'ghost', attrs: { 'data-seek-weeks': 'off' }, onClick: function () { setWeeks(function (x) { x.on = false; }); draw(); } }));
    }
    draw();
    el.appendChild(box);
  }
  function off() { var X = E().mix; try { return !!X && X.state(X.of((ES.core.store.peek('profile') || {}).settings || {}), 'seek') === 'off'; } catch (e) { return false; } }
  function sitting(n) {
    var S = ES.ui.session;
    if (!S || typeof S.start !== 'function') return false;
    if (S.active && S.active()) { if (ES.ui.toast) ES.ui.toast('Finish or end the session that is running first.'); return false; }
    if (helpSheet) { try { helpSheet.close('sitting'); } catch (e) { /* closed already */ } }
    try { if (ES.ui.sound && ES.ui.sound.unlock) ES.ui.sound.unlock(); } catch (e) { /* sound unlocks on the next tap */ }
    var sets = [];
    for (var i = 0; i < n; i++) sets.push({ exId: 'seek', trials: (E().dialMeta.seek || {}).setTrials || 6, kind: 'normal', role: 'edge', board: 'mix', sitting: true });
    S.start({ sets: sets, kind: 'seek-sitting', title: 'Long Seek session' });
    return true;
  }
  /** A Home card while Seek weeks are on and Seek is not Off in the mix (null otherwise: the weeks rest while it is off,
      contracts 2.5): this week's Seek and a button for a long session. */
  M.homeCard = function () {
    if (!TR() || !TV()) return null;
    var st = traceState(), u = U();
    if (!st.weeks.on || off()) return null;
    var n = SITTING[st.weeks.goal] || 6;
    return u.el('div', { class: 'card home-card', 'data-seek-weeks-card': '' }, [u.el('h2', { class: 'h-small' }, 'Seek weeks'), u.el('p', null, weekLine(st).replace(/^Seek weeks: /, '')),
      ES.ui.button('Start a long Seek session', { kind: 'primary', small: true, onClick: function () { sitting(n); } })]);
  };
  /** Seek's skill meter (plan D8): tracking error in m, lower is better; yardstick boards apart from the ratchet. */
  M.meter = function () { var T = TR(); return T ? Object.assign({ name: 'Tracking error', unit: 'm', lowerBetter: true }, T.meter(traceState())) : null; };
  M.weeks = { state: function () { return TR() ? traceState().weeks : null; }, line: function () { return TR() ? weekLine(traceState()) : ''; }, sitting: sitting };

  /* ---- tutorial: a caption, a marked example (fix3-ui, FRESH-B H1: the voice on the path, then off it, about 10 s), how
     to move and how a board ends, then the practice board as a hands-on step (1.2 B-16). Strategy cards, venues. ---- */
  M.tutorialShow = function (step, host, cfg) {
    if (step && step.hands) return handsOn(host, cfg);
    return TV() && TR() ? TV().example(host, cfg) : null;
  };
  /* 1.2 B-16 (FRESH-C-11: with a miss a new player needed 2:00–2:20 to the first scored board): the practice board is a
     hands-on step of the tutorial itself (a straight path; nothing counts). A miss offers one more try or Go on; either
     way it counts as the practice, so the set starts with a scored board (traceState().prac). The handle forwards
     pause, resume and abort to the board on screen. */
  function handsOn(host, cfg) {
    var T = TR(), V = TV();
    if (!T || !V) return null;
    var res, done = new Promise(function (r) { res = r; }), cur = null, aborted = false, hp = false;
    try { hp = !!((ES.core.store.peek('profile') || {}).settings || {}).headphones; } catch (e) { hp = false; }
    function passed() { var st = traceState(); st.prac = Math.max(1, st.prac || 0); st.at = Date.now(); T.save(lrn(), st); saveL(); }
    function go(attempt) {
      var seed = 'seek-trace-practice:' + attempt, b = null;
      try { b = T.board(ES.core.rng(seed), T.fresh(), { practice: true, seed: seed, headphones: hp, learner: lrn() }); } catch (e) { report('trace.hands', e); }
      if (!b || !b.live) { res({}); return; }
      cur = V.run(host, b, { practice: true, onResult: function (r) { if (r.correct || attempt >= 2) passed(); return { notes: [] }; },
        nextLabelFor: function (r) { return !r.correct && attempt < 2 ? 'Try again' : (cfg && cfg.next) || 'Continue'; },
        altLabelFor: function (r) { return !r.correct && attempt < 2 ? 'Go on' : null; } });
      cur.done.then(function (o) {
        if (aborted || !o || o.aborted) { res({ aborted: true }); return; }
        if (o.alt) { passed(); res({}); return; }
        if (o.result && !o.result.correct && attempt < 2) { go(attempt + 1); return; }
        res({});
      });
    }
    go(1);
    return { done: done, pause: function () { if (cur && cur.pause) cur.pause(); }, resume: function () { if (cur && cur.resume) cur.resume(); },
      abort: function () { aborted = true; if (cur && cur.abort) cur.abort(); res({ aborted: true }); } };
  }
  function touchy() { try { return !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } }
  function steps() {
    var move = touchy() ? 'Put your finger on the start ring and slide.' : 'Press on the start ring and drag with the mouse, or press an arrow key: the arrow keys move you.';
    return [
      { kind: 'caption', minMs: 3000, then: 'tap', text: 'Seek has two games. The main one is Trace: a voice talks in a noisy crowd, and it sounds clearest along a hidden path.' },
      { kind: 'show', text: 'Listen: on the path the voice is clear; off the path it fades into the crowd.' },
      // B-16: one caption instead of two, then the practice board as a hands-on step
      { kind: 'caption', minMs: 3000, then: 'tap', text: 'On a board the path is hidden. ' + move + ' Where the voice fades, sweep a little to each side. A board ends at the end of the path or when the thin time bar runs out.' },
      { kind: 'show', hands: true, next: 'Start the set', text: 'Your turn: a practice board with a straight path. It does not count.' }
    ];
  }
  M.tutorial = {};
  Object.defineProperty(M.tutorial, 'steps', { get: steps, enumerable: true });
  // Sources: R3 §10 (free field −6 dB per doubling of distance; the scene uses exactly 1/distance), §3 (Grange &
  // Culling 2016: after instruction everyone turned, ~3 dB; ~30° keeps lips visible, Grange 2018 §11).
  var CARDS = [
    { id: 'seek.halve', ex: 'seek', dial: 'snr', title: 'Walk, then compare',
      text: 'In the open a voice gets about 6 dB louder each time you halve your distance to it. Move in one direction for a moment and compare: louder means keep going, quieter means turn back.',
      tryIt: 'Next set: move in short straight lines and listen at the end of each one.' },
    { id: 'seek.voice', ex: 'seek', dial: 'decoys', title: 'Hold on to the preview voice',
      text: 'With decoys every voice in the room calls a word. The one you want is the voice from the preview: lock on to its pitch and pace before you move, and pass the others by.',
      tryIt: 'Next set: during the preview, name one thing about the voice: high or low, quick or slow.' },
    { id: 'seek.ear', ex: 'seek', dial: 'size', requires: 'headphones', title: 'Point one ear at the voice',
      text: 'Facing a talker squarely is not the best way to hear them in noise. In lab studies a head turn of about 30°, so one ear points toward the talker, helped: after instruction everyone turned and could follow the talker with the noise about 3 dB louder, and the turn still kept the face in view.',
      tryIt: 'Next set: with the knob, turn until the voice sits a little to one side, then let go.' }
  ];
  function addCards() {
    var S = ES.ex.strategies;
    if (!S) return false;
    if (typeof S.add === 'function') { S.add(CARDS); return true; }
    if (!Array.isArray(S.cards)) return false;
    CARDS.forEach(function (c) { if (!S.cards.some(function (x) { return x.id === c.id; })) S.cards.push(c); });
    return true;
  }
  M.cards = CARDS;
  if (!addCards() && ES.hooks && typeof ES.hooks.on === 'function') ES.hooks.on('app:ready', addCards);
  var VENUES = ['park', 'station', 'stadium', 'concert'];
  Object.defineProperty(M, 'venues', { enumerable: true, get: function () { var k = K(); return k ? k.venuesOf(M.id, VENUES) : VENUES.slice(); } });

  ES.ex.seek = M;
})(typeof window !== 'undefined' ? window : globalThis);
