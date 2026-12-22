/* Earshot — Seek's Trace board (plan 1.1 D8; CONTRACTS-v1.1 §10; m6-seek). One board: put a finger on the start ring
   and slide; the live scene (ES.audio.live, balanced mix) plays a voice in a crowd at the board's ceiling on the
   hidden path, fainter (or muffled) away from it; the board ends at the path's end, at its time limit or on "Show
   the path"; then the reveal (the path in red with its clear band, your trail) and what the ratchet does next. The
   engine (ES.engine.items.seek.trace) owns the path, the clarity law, the scoring and the ratchet; this file is
   input, picture and sound. Nothing moves while the sound plays except your own finger dot and its trail; nothing
   on screen tells whether you are on the path. Lifting the finger pauses the board (the sound fades out, the clock
   stops); touching the end of your trail goes on. Keys: arrows move (Shift: bigger steps), the first one starts.
   A board without sound never starts its clock (RV-code H2); if the sound stops, the board pauses. Playtest builds
   log frame and input timing while tracing (ES.core.playtest.frames, where 'seek-trace').
   API (non-enumerable): ES.ex._seekTrace = { run(host, board, cfg) → {done, pause, resume, abort, state, peek} },
   cfg = {onResult(result, response) → {notes, meter}, nextLabelFor(result), practice}. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.ex = ES.ex || {};
  var F = 90, GRAB_PX = 32, STEP = 0.035, LIM = 0.97;
  function U() { return ES.core.util; }
  function T() { return ES.engine.items.seek.trace; }
  function SC() { return ES.ex._seekScene; }
  function K() { return ES.ex._kit; }
  function report(where, e) { var k = K(); if (k) k.report(where, e); else if (root.console) console.error('[seek-trace ' + where + ']', e); }
  function sv(x, y) { return { x: Math.round(x * F * 10) / 10, y: Math.round(-y * F * 10) / 10 }; }
  function pts(list) { return list.map(function (p) { var q = sv(p[0], p[1]); return q.x + ',' + q.y; }).join(' '); }
  function now() { return root.performance && performance.now ? performance.now() : Date.now(); }
  function fmtM(m) { return m < 0.05 ? 'under 0.1\u00a0m' : U().fmtM(m); }   // a mean that rounds to 0 m
  /** "the voice 5 dB over the crowd", "… 3 dB under …", "… as loud as the crowd" (Audiogram minus signs not needed). */
  function voice(db) { var r = Math.round(db * 2) / 2, a = Math.abs(r); return r === 0 ? 'the voice as loud as the crowd' : 'the voice ' + a + ' dB ' + (r > 0 ? 'over' : 'under') + ' the crowd'; }
  /** fix3-ui (FRESH-B L8): words for the player's pointer: a finger on a touch screen, else the mouse and the arrow keys. */
  function touch() { try { return !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } }
  function startWords() { return touch() ? 'Put your finger on the ring and slide' : 'Press on the ring and drag with the mouse, or press an arrow key'; }

  function css() {
    if (SC()) SC().css();
    var doc = root.document;
    if (!doc || !doc.head || doc.getElementById('es-trace-css')) return;
    var st = doc.createElement('style');
    st.id = 'es-trace-css';
    st.textContent = ['.tr-start { fill: var(--ink); fill-opacity: .06; stroke: var(--ink); stroke-width: 1.6; vector-effect: non-scaling-stroke; }',
      '.tr-lab { font: 600 8px var(--font); fill: var(--ink-2); } .tr-finger { fill: var(--ink); }',
      '.tr-trail { fill: none; stroke: var(--ink-3); stroke-width: 1.4; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }',
      '.tr-band { fill: none; stroke: var(--red); stroke-opacity: .13; stroke-linejoin: round; stroke-linecap: round; }',
      '.tr-path { fill: none; stroke: var(--red); stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; } .tr-end { fill: var(--red); }',
      '.tr-err { font-family: var(--mono); }',
      // fix3-ui (FRESH-B H1): a thin bar of the time left while tracing, moved in 1-s steps (no transition)
      '.tr-time { height: 4px; margin: 2px auto 0; max-width: 360px; border-radius: 2px; background: var(--surface-2); overflow: hidden; }',
      '.tr-time > i { display: block; height: 100%; background: var(--ink-3); transform-origin: left center; }',
      '.tr-time[hidden] { display: none; } .tr-ex-you { fill: var(--ink); } .tr-ex-lab { font: 600 8px var(--font); fill: var(--ink); }',
      '.trial-status.tr-ex-status { min-height: 2.7em; font: 600 var(--fs-3)/1.35 var(--font); color: var(--ink); }'].join('\n');
    doc.head.appendChild(st);
  }

  /* ---- the board's picture: floor, grid, 5 m bar, the start ring, your trail and finger dot; the reveal after ---- */
  function fieldView(board) {
    var u = U(), s = sv(board.start[0], board.start[1]);
    var svg = u.svg('svg', { viewBox: '-100 -100 200 200', class: 'field sk-field tr-field', role: 'application', tabindex: '0', preserveAspectRatio: 'xMidYMid meet',
      'aria-label': 'Trace board, 20 m across. Put a finger on the start ring and slide, or press an arrow key to start and the arrow keys to move.' });
    svg.appendChild(u.svg('rect', { class: 'sk-floor', x: -F, y: -F, width: 2 * F, height: 2 * F, rx: 3 }));
    for (var i = -3; i <= 3; i++) {
      var g = i * F / 4;
      svg.appendChild(u.svg('line', { class: 'sk-grid', x1: g, y1: -F, x2: g, y2: F }));
      svg.appendChild(u.svg('line', { class: 'sk-grid', x1: -F, y1: g, x2: F, y2: g }));
    }
    var a = sv(0.42, -0.955), b = sv(0.92, -0.955);
    svg.appendChild(u.svg('line', { class: 'sk-scale', x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    svg.appendChild(u.svg('text', { class: 'sk-small', x: (a.x + b.x) / 2 - 6, y: a.y - 3 }, '5 m'));
    var reveal = u.svg('g', { class: 'tr-reveal' });
    svg.appendChild(reveal);
    svg.appendChild(u.svg('circle', { class: 'tr-start', cx: s.x, cy: s.y, r: 8 }));
    svg.appendChild(u.svg('text', { class: 'tr-lab', x: s.x, y: s.y < -70 ? s.y + 19 : s.y - 12, 'text-anchor': 'middle' }, 'start'));   // hidden in the reveal
    var trail = u.svg('polyline', { class: 'tr-trail', points: '' }), dot = u.svg('circle', { class: 'tr-finger', cx: s.x, cy: s.y, r: 3.6, visibility: 'hidden' });
    svg.appendChild(trail); svg.appendChild(dot);
    return { svg: svg, reveal: reveal, trail: trail, dot: dot };
  }
  function drawReveal(fv, board) {
    var u = U(), g = fv.reveal, p = pts(board.path.pts), e = sv(board.path.pts[board.path.pts.length - 1][0], board.path.pts[board.path.pts.length - 1][1]);
    u.clear(g);
    g.appendChild(u.svg('polyline', { class: 'tr-band', points: p, 'stroke-width': Math.round(board.capture * 2 / T().M_PER_UNIT * F * 10) / 10 }));
    g.appendChild(u.svg('polyline', { class: 'tr-path', points: p }));
    g.appendChild(u.svg('circle', { class: 'tr-end', cx: e.x, cy: e.y, r: 3.4 }));
    var lab = fv.svg.querySelector('.tr-lab');
    if (lab) lab.setAttribute('visibility', 'hidden');           // the ring stays; its label would sit on the path
  }

  /* ---- one board ---- */
  function run(host, board, cfg) {
    css();
    cfg = cfg || {};
    var u = U(), TT = T(), tr = TT.tracker(board), A = ES.audio;
    var st = { phase: '', pos: { x: board.start[0], y: board.start[1] }, trail: [], grab: null, live: false, starting: false, paused: false, done: false, ended: false,
      timer: 0, snr: board.ceil, lp: null, held: false, player: null, tok: 0, fr: [], inp: [], lastIn: 0, raf: 0, starts: 0, stops: 0 };
    var resolveDone, done = new Promise(function (r) { resolveDone = r; });
    var scene = null;
    try { scene = A.live.scene(board.live); scene.prepare().then(null, function (e) { report('prepare', e); }); } catch (e) { report('scene', e); }
    u.clear(host);
    var fv = fieldView(board), svg = fv.svg, inv = null, scale = 1;
    // RV11-a11y M5: the visible status is not a live region; `live` speaks only before the sound starts and after it stops
    var prompt = u.el('p', { class: 'trial-prompt' }), status = u.el('p', { class: 'trial-status' }), live = u.el('p', { class: 'sr-only', 'aria-live': 'polite', role: 'status' });
    var timeBar = u.el('div', { class: 'tr-time', hidden: true, 'aria-hidden': 'true' }, u.el('i'));
    function say(t) { live.textContent = t || ''; }
    var fb = u.el('div', { class: 'trial-feedback' }), answerBox = u.el('div', { class: 'trial-answer' }), actions = u.el('div', { class: 'trial-actions' });
    var body = u.el('div', { class: 'trial-body sk-body tr-body', 'data-mode': cfg.practice ? 'practice' : 'set', 'data-board': 'trace' }, [
      u.el('div', { class: 'trial-field' }, svg), u.el('div', { class: 'trial-text' }, [timeBar, prompt, status, fb, live]), answerBox, actions]);
    host.appendChild(body);
    function phase(p, text) { st.phase = p; body.setAttribute('data-state', p); if (text != null) status.textContent = text; }
    function quiet(on) { if (st.held === on) return; st.held = on; if (ES.ui.quiet) ES.ui.quiet(on); var s = ES.core.store; if (s && s.hold && s.release) { if (on) s.hold(); else s.release(); } }
    function ctxState() { var C = A && A.ctx; try { return C && typeof C.state === 'function' ? C.state() : 'none'; } catch (e) { return 'none'; } }
    function playtest() { var p = ES.core.playtest; return !!(p && p.enabled && p.enabled()); }

    /* -- texts and buttons per state -- */
    var limitText = board.limitS + ' s';
    function cornersText() { return board.corners ? board.corners + (board.corners === 1 ? ' corner: the path turns once' : ' corners: the path turns ' + board.corners + ' times') : 'a straight line'; }
    function ready(note) {
      var lvl = 'Voice ' + U().fmtDb(board.ceil, 1) + ' over the crowd on the path · ' + cornersText();
      phase('ready', note || (cfg.practice ? 'A straight line · up to ' + limitText + '.' : board.yard ? 'Yardstick board, always the same: ' + lvl.charAt(0).toLowerCase() + lvl.slice(1) +
        '. Up to ' + limitText + '.' : lvl + ' · up to ' + limitText + '.'));
      prompt.textContent = (cfg.practice ? 'Practice: ' + startWords().charAt(0).toLowerCase() + startWords().slice(1) + '. The voice is clearest along a hidden straight line.'
        : startWords() + '. The voice is clearest along a hidden path.') + ' The board ends at the path’s end, or when the time runs out.';
      say(prompt.textContent + ' ' + status.textContent);
      buttons([['Hear the voice alone (optional)', 'secondary', 'tr-hear', hear]]);
    }
    function buttons(list) {
      u.clear(actions);
      list.forEach(function (b) { actions.appendChild(ES.ui.button(b[0], { kind: b[1], cls: b[2], attrs: b[4] || null, onClick: b[3] })); });
    }
    /** The voice alone (its first clip), so the player knows whom to follow in the crowd. */
    function hear() {
      var clip = board.live && board.live.target.clips[0];
      if (!clip || st.player || st.live || st.starting) return;
      var tok = ++st.tok, b = actions.querySelector('.tr-hear');
      if (b) { b.disabled = true; b.textContent = 'Playing the voice…'; }     // FRESH-B H1: a visible playing state
      quiet(true);
      Promise.resolve(A.render({ out: { db: -20 }, spatial: 'mono', parts: [{ clip: clip, at: 0.15, db: 0, role: 'target' }], beds: [], room: null }, { seed: String(board.seed) }))
        .then(function (r) { if (tok !== st.tok) return null; var h = A.play(r && r.buffer ? r.buffer : r); st.player = h; return h.ended; })
        .then(null, function (e) { report('hear', e); return null; })
        .then(function () { if (tok !== st.tok) return; st.player = null; quiet(st.live); var c = actions.querySelector('.tr-hear'); if (c) { c.disabled = false; c.textContent = 'Hear the voice alone again'; } });
    }
    function stopPlayer() { st.tok++; if (st.player) { try { st.player.stop(); } catch (e) { /* ignore */ } st.player = null; } }

    /* -- the sound and the clock -- */
    function begin(note) {
      if (st.starting || st.live || st.done || st.paused) return;
      stopPlayer();
      st.starting = true;
      phase('starting', 'Starting the sound…');
      var C = A && A.ctx, un;
      try { un = C && typeof C.unlock === 'function' ? C.unlock(1500) : ctxState(); } catch (e) { un = 'none'; }
      Promise.resolve(un).then(function (state) {
        if (st.done || st.paused) { st.starting = false; return; }
        if (state !== 'running' || !scene) { st.starting = false; noSound(); return; }
        quiet(true);
        scene.start().then(function () {
          st.starting = false;
          if (st.done || st.paused) return;
          st.live = true; st.starts++;
          if (!st.grab && !st.keys) { lift(); return; }        // the finger left while the sound was starting
          go();
        }, function (e) { st.starting = false; report('start', e); noSound(); });
      });
    }
    function noSound() {
      st.live = false; quiet(false);
      var text = 'The sound didn’t play. ' + (st.trail.length ? (touch() ? 'Touch' : 'Press on') + ' the end of your trail (the dot) to try again.' : (touch() ? 'Touch' : 'Press on') + ' the ring to try again.');
      if (st.trail.length) phase('lifted', text); else ready(text);
    }
    function go() {
      scene.mute(false);
      var t = now(), q = tr.add(st.pos.x, st.pos.y, t), m = TT.mixAt(board, q.d);
      st.snr = m.snrDb; st.lp = m.lpHz; scene.mix(m.snrDb, m.lpHz);
      phase('trace', st.keys ? 'Tracing… the arrow keys move you.' : touch() ? 'Tracing… lift your finger to pause.' : 'Tracing… let go of the mouse to pause.');
      buttons([giveUp()]);
      arm(); framesOn(); clock();
    }
    /** The time left, in 1-s steps while tracing (fix3-ui, FRESH-B H1); it holds while the board is paused. */
    function clock() {
      clearInterval(st.tick);
      var tick = function () { var left = Math.max(0, 1 - tr.activeMs(now()) / (board.limitS * 1000)); timeBar.firstChild.style.transform = 'scaleX(' + (Math.round(left * 100) / 100) + ')'; };
      timeBar.hidden = false; tick();
      st.tick = setInterval(function () { if (st.phase !== 'trace') { clearInterval(st.tick); return; } tick(); }, 1000);
    }
    function arm() {
      clearTimeout(st.timer);
      var left = board.limitS * 1000 - tr.activeMs(now());
      st.timer = setTimeout(function () { if (st.phase !== 'trace') return; if (tr.activeMs(now()) >= board.limitS * 1000) finish('time'); else arm(); }, Math.max(40, left + 30));
    }
    function lift(text) {
      if (st.phase !== 'trace' && st.phase !== 'starting') return;
      clearTimeout(st.timer); framesOff(); clearInterval(st.tick);
      tr.pause(now());
      if (scene) scene.mute(true);
      quiet(false);
      phase('lifted', text || pausedText());
      say(status.textContent);
      buttons([giveUp()]);
    }
    /** fix4-ui (FRESH-C 2): the button ends the board and shows the path, and its words say so: a scored board ends as
        not finished, like one whose time ran out. */
    function giveUp() {
      return ['Give up and show the path', 'ghost', 'tr-give', function () { if (tr.activeMs(now()) > 0) finish('gave up'); },
        { 'aria-label': 'Give up this board and show the path' + (cfg.practice ? ' (practice: not counted)' : ': it counts as not finished') }];
    }
    function stopScene() { if (scene) { try { scene.stop(); } catch (e) { /* ignore */ } st.stops++; } st.live = false; }
    /** RV11-a11y L8: a keyboard player goes on with the arrow keys, a mouse player from the dot. */
    function pausedText() { return st.keys ? 'Paused. Press an arrow key to go on.' : touch() ? 'Paused. Touch the end of your trail (the dot) to go on.' : 'Paused. Press on the end of your trail (the dot) to go on, or press an arrow key.'; }
    function resumeTrace() {
      if (st.live && ctxState() === 'running') { quiet(true); go(); }
      else { stopScene(); begin(); }
    }

    /* -- the finger -- */
    function moveTo(x, y) {
      st.pos.x = x < -LIM ? -LIM : x > LIM ? LIM : x; st.pos.y = y < -LIM ? -LIM : y > LIM ? LIM : y;
      var q = sv(st.pos.x, st.pos.y), last = st.trail[st.trail.length - 1];
      fv.dot.setAttribute('cx', q.x); fv.dot.setAttribute('cy', q.y);
      if (!last || Math.abs(last[0] - st.pos.x) + Math.abs(last[1] - st.pos.y) > 0.012) {
        st.trail.push([Math.round(st.pos.x * 1000) / 1000, Math.round(st.pos.y * 1000) / 1000]);
        if (st.trail.length > 3000) st.trail = st.trail.filter(function (p, i) { return i % 2 === 0 || i === st.trail.length - 1; });
        fv.trail.setAttribute('points', pts(st.trail));
      }
      if (st.phase !== 'trace' || !st.live) return;
      var t = now(), r = tr.add(st.pos.x, st.pos.y, t), m = TT.mixAt(board, r.d);
      if (st.lastIn) st.inp.push(t - st.lastIn);
      st.lastIn = t;
      st.snr = m.snrDb; st.lp = m.lpHz; scene.mix(m.snrDb, m.lpHz);
      if (r.done) finish('done');
      else if (tr.activeMs(t) >= board.limitS * 1000) finish('time');
    }
    function local(e) { var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(inv); }
    svg.addEventListener('pointerdown', function (e) {
      if (st.done || st.paused || st.grab || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var fromKeys = st.phase === 'trace' && st.keys;                // keyboard tracing: a press on the dot takes over
      if (['ready', 'lifted'].indexOf(st.phase) < 0 && !fromKeys) return;
      var m = svg.getScreenCTM();
      if (!m) return;
      inv = m.inverse(); scale = Math.sqrt(m.a * m.a + m.b * m.b) || 1;
      var p = local(e), at = st.phase === 'ready' ? sv(board.start[0], board.start[1]) : sv(st.pos.x, st.pos.y);
      if (fromKeys && Math.hypot(p.x - at.x, p.y - at.y) * scale > GRAB_PX) return;
      if (Math.hypot(p.x - at.x, p.y - at.y) * scale > GRAB_PX) {
        status.textContent = st.phase === 'ready' ? (touch() ? 'Put your finger on the ring marked “start”.' : 'Press on the ring marked “start”, or press an arrow key.') : pausedText();
        return;
      }
      e.preventDefault();
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      st.grab = { id: e.pointerId, type: e.pointerType || 'mouse' }; st.keys = false;
      if (fromKeys) { status.textContent = touch() ? 'Tracing… lift your finger to pause.' : 'Tracing… let go of the mouse to pause.'; return; }
      if (st.phase === 'ready') { st.pos = { x: board.start[0], y: board.start[1] }; fv.dot.setAttribute('visibility', 'visible'); moveTo(st.pos.x, st.pos.y); begin(); }
      else resumeTrace();
    });
    svg.addEventListener('pointermove', function (e) {
      if (!st.grab || e.pointerId !== st.grab.id || st.done) return;
      e.preventDefault();
      // the board can move after the finger comes down (the status line changes as the sound starts, and the page
      // centres its content): map the finger through the field's transform as it is now, so the dot stays under it
      var m = svg.getScreenCTM();
      if (m) { inv = m.inverse(); scale = Math.sqrt(m.a * m.a + m.b * m.b) || 1; }
      var p = local(e);
      moveTo(p.x / F, -p.y / F);
    });
    function up(e) {
      if (!st.grab || e.pointerId !== st.grab.id) return;
      st.grab = null;
      if (st.phase === 'trace') lift();
    }
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('keydown', function (e) {
      if (st.done || st.paused || e.altKey || e.ctrlKey || e.metaKey) return;
      var s = STEP * (e.shiftKey ? 3 : 1), d = { ArrowUp: [0, s], ArrowDown: [0, -s], ArrowLeft: [-s, 0], ArrowRight: [s, 0] }[e.key];
      if (!d) return;
      e.preventDefault();
      st.keys = true;
      if (st.phase === 'ready') { fv.dot.setAttribute('visibility', 'visible'); moveTo(st.pos.x, st.pos.y); begin(); return; }
      if (st.phase === 'lifted') { resumeTrace(); return; }
      moveTo(st.pos.x + d[0], st.pos.y + d[1]);
    });

    /* -- frame and input timing (playtest builds only; nothing is drawn) -- */
    function framesOn() {
      if (!playtest() || !root.requestAnimationFrame || st.raf) return;
      var last = 0;
      function f(t) { if (st.phase !== 'trace') { st.raf = 0; return; } if (last) st.fr.push(t - last); last = t; st.raf = root.requestAnimationFrame(f); }
      st.raf = root.requestAnimationFrame(f);
    }
    function framesOff() { if (st.raf && root.cancelAnimationFrame) root.cancelAnimationFrame(st.raf); st.raf = 0; st.lastIn = 0; }
    function frameStats() {
      var d = st.fr;
      if (d.length < 5) return null;
      var s = d.slice().sort(function (a, b) { return a - b; }), q = function (p) { return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }, r2 = function (x) { return Math.round(x * 100) / 100; };
      var ip = st.inp.slice().sort(function (a, b) { return a - b; });
      return { where: 'seek-trace', n: d.length, mean: r2(U().mean(d)), p50: r2(q(0.5)), p95: r2(q(0.95)), max: r2(s[s.length - 1]), sd: r2(U().sd(d)),
        over20: d.filter(function (x) { return x > 20; }).length, over50: d.filter(function (x) { return x > 50; }).length,
        input: ip.length ? { n: ip.length, p50: r2(ip[Math.floor(ip.length / 2)]), p95: r2(ip[Math.min(ip.length - 1, Math.floor(0.95 * ip.length))]) } : null };
    }

    /* -- the end: the reveal and what comes next -- */
    function finish(why) {
      if (st.done) return;
      st.done = true;
      clearTimeout(st.timer); clearInterval(st.tick); framesOff(); stopPlayer(); stopScene(); quiet(false);
      st.grab = null; timeBar.hidden = true;
      var res = tr.result(now());
      res.finished = res.finished && why === 'done'; res.why = why;
      var fs = frameStats();
      if (fs && playtest()) { try { ES.core.playtest.frames(fs); } catch (e) { report('frames', e); } }
      var result = { slots: [{ picked: null, answer: null, correct: res.finished, foil: res.finished ? null : why === 'time' ? 'time' : 'unfinished' }],
        correct: res.finished, prop: res.prog, intrusions: 0, mode: 'trace', trace: res };
      var response = { mode: 'trace', why: why, err: res.err, prog: res.prog, ms: res.ms, trail: st.trail.length, starts: st.starts, frames: fs };
      var out = null;
      phase('feedback');                    // fix4-ui (FRESH-C 12): the bar, recounted when the board is recorded, shows this board
      try { out = cfg.onResult ? cfg.onResult(result, response) : null; } catch (e) { report('record', e); }
      feedback(res, result, response, out || {});
    }
    function feedback(res, result, response, out) {
      phase('feedback', '');
      drawReveal(fv, board);
      fv.dot.setAttribute('visibility', 'hidden');
      var lines = [], sec = Math.round(res.ms / 1000), ok = res.finished, pct = Math.round(res.prog * 100), band = Math.round((res.inBand || 0) * 100);
      // FRESH-B M5: how far along counts only what was traced inside the clear band, and the time spent outside it is said
      var along = pct + ' % of the way along the path', off = band < 60 ? ', but you were inside its clear band only ' + band + ' % of the time' : '';
      // left before the finger got anywhere: "under 0.1 m from the path" would read as praise (RV121b, fresh player)
      var s0 = board.start, atStart = !ok && st.trail.every(function (p) { return Math.hypot(p[0] - s0[0], p[1] - s0[1]) * 10 < 0.6; });
      // every board begins on the path, so without any way along it only the share of the time says "outside" (the band reaches 1.5 m)
      var stay = 'You did not move along the path' + (band < 50 ? ' and were mostly outside its clear band' : '');
      if (ok) lines.push('You traced the whole path in ' + sec + ' s, on average ' + fmtM(res.err) + ' from it.');
      else if (atStart) lines.push((res.why === 'time' ? 'The time ran out while you were still' : 'You were still') + ' at the start ring. Here is the path.');
      else if (res.why === 'time') lines.push('The time ran out. ' + (pct ? 'You traced ' + along + off : stay) + ' (on average ' + fmtM(res.err) + ' from the path).');
      else lines.push((pct ? 'You traced ' + along + off : stay) + ', on average ' + fmtM(res.err) + ' from it. Here it is.');
      if (cfg.practice) lines.push(ok ? 'That is Trace: the voice was clearest on the line, and you kept to it.' : 'The line starts at the ring. Go slowly, and where the voice fades, sweep a little to each side.');
      (out.notes || []).forEach(function (n) { var t = atStart && n.kind === 'yard' ? '' : noteText(n); if (t) lines.push(t); });
      var mt = out.meter;
      if (mt && !cfg.practice && mt.recentN >= 3) lines.push('Your tracking, last ' + mt.recentN + ' boards: ' + fmtM(mt.recent) + ' (median).');
      u.clear(fb);
      fb.appendChild(u.el('p', { class: 'fb-head ' + (ok ? 'is-right' : 'is-wrong'), 'data-finished': ok ? '1' : '0', 'data-err': String(res.err) },
        [u.el('strong', null, ok ? 'Finished' : 'Not finished'), ES.ui.glyph(ok ? 'right' : 'wrong'), u.el('span', { class: 'sr-only' }, ok ? ': yes' : ': no')].concat(atStart ? [] : [
          u.el('span', { class: 'sk-sep', 'aria-hidden': 'true' }, '·'), u.el('span', { class: 'tr-err' }, fmtM(res.err))])));
      fb.appendChild(u.el('p', { class: 'fb-text' }, lines.join(' ')));
      u.clear(actions);
      var alt = cfg.altLabelFor ? cfg.altLabelFor(result) : null;    // practice: "Start the set" beside "Try again"
      if (alt) actions.appendChild(ES.ui.button(alt, { kind: 'secondary', attrs: { 'data-alt': '' },
        onClick: function () { if (!st.ended) { st.ended = true; resolveDone({ result: result, response: response, board: board, alt: true }); } } }));
      var nx = ES.ui.button(cfg.nextLabelFor ? cfg.nextLabelFor(result) : 'Next', { kind: 'primary', cls: 'next', attrs: { 'data-next': '' },
        onClick: function () { if (!st.ended) { st.ended = true; resolveDone({ result: result, response: response, board: board }); } } });
      actions.appendChild(nx);
      say((ok ? 'Finished. ' : 'Not finished. ') + lines[0]);
      if (u.focus) u.focus(nx);
    }
    function noteText(n) {
      switch (n.kind) {
        case 'down': return 'Next board: ' + voice(n.to) + ' on the path (this one: ' + (n.from > 0 ? '+' : n.from < 0 ? '−' : '') + Math.abs(n.from) + ' dB).';
        case 'floor': return 'You are at the quietest level there is: ' + voice(n.ceil) + ' on the path.';
        case 'corner': return 'From now on paths have ' + n.k + ' corners.';
        case 'hold': return 'Next board: the same level.';
        case 'catch': return n.n + ' boards in a row unfinished, so the next one is ' + (n.to - n.from) + ' dB easier: ' + voice(n.to) + ' on the path.';
        case 'stall': return 'Your lowest level has held for ' + n.boards + ' boards. The next ' + n.ease + ' boards ' + (n.how === 'corner' ? 'have one corner fewer' : 'widen the band where the voice clears') +
          ' at this level, so you can settle into it; then the boards are as before.';
        case 'yard': return 'Yardstick board (always +6 dB, 3 corners): ' + fmtM(n.err) + (n.first != null ? '. Your first: ' + fmtM(n.first) + '.' : '. It comes back every 8 boards, so you can see your tracking change.');
        case 'low': return n.ceil <= 3 ? 'Your lowest yet: you finished with ' + voice(n.ceil) + '.' : '';
        default: return '';
      }
    }

    /* -- Play's controls: Pause, Help, a hidden tab, unmount; the audio context's state -- */
    var handle = {
      _ctx: function (state) { if (state !== 'running' && (st.phase === 'trace' || st.phase === 'starting') && !st.done) { stopScene(); lift('The sound stopped. ' + pausedText().replace(/^Paused\. /, '')); } },
      done: done, board: board,
      state: function () { return st.paused ? 'paused' : st.phase; },
      pause: function () {
        if (st.paused || st.done) { if (st.done) stopPlayer(); return; }
        if (st.phase === 'trace' || st.phase === 'starting') lift();
        stopPlayer(); stopScene();
        st.paused = true; st.grab = null;
      },
      resume: function () {
        if (!st.paused) return;
        st.paused = false;
        if (st.phase === 'lifted') status.textContent = pausedText();
      },
      abort: function () { if (!st.done) { st.done = true; clearTimeout(st.timer); clearInterval(st.tick); framesOff(); stopPlayer(); stopScene(); quiet(false); } if (!st.ended) { st.ended = true; resolveDone({ aborted: true }); } },
      peek: function () {
        var ms = scene && scene.state ? scene.state() : null;
        return { phase: st.phase, practice: !!cfg.practice, pos: { x: st.pos.x, y: st.pos.y }, trail: st.trail.length, track: tr.peek(), snrDb: st.snr, lpHz: st.lp,
          listening: !!st.live, paused: st.paused, mix: ms && ms.mix ? ms.mix : null, muted: ms ? !!ms.muted : null, prepared: !!(ms && ms.prepared), starts: st.starts,
          board: { id: board.id, pts: board.path.pts, len: board.path.len, start: board.start, ceil: board.ceil, corners: board.corners, cue: board.cue, yard: board.yard,
            limitS: board.limitS, capture: board.capture, law: board.law } };
      }
    };
    if (ES.ex._seekScene) ES.ex._seekScene.current = handle;      // the running board (tests and playtest reports read it)
    if (A && A.ctx && typeof A.ctx.onState === 'function' && !run.watching) {
      run.watching = true;
      A.ctx.onState(function (state) { var h = ES.ex._seekScene && ES.ex._seekScene.current; if (h && h.board && h._ctx) h._ctx(state); });
    }
    ready();
    if (U().focus) U().focus(svg);
    return handle;
  }

  /* ---- the tutorial's marked example (fix3-ui, FRESH-B H1): about 10 s on a practice board with its path drawn: the
     voice on the path (clear), 2.5 m off it (faded into the crowd), back on it. The picture and the words change only
     in the short silences between the three parts, never while the sound plays. cfg.next: the button's label.
     → {done, pause, resume, abort, state, peek} ---- */
  var PARTS = [{ d: 0, ms: 3200, text: 'On the path: the voice is clear.' }, { d: 2.5, ms: 3200, text: '2.5 m off the path: the voice fades into the crowd.' },
    { d: 0, ms: 2600, text: 'Back on the path: clear again.' }];
  function example(host, cfg) {
    css();
    cfg = cfg || {};
    var u = U(), TT = T(), A = ES.audio, board = null, scene = null, tok = 0, st = { phase: 'loading', i: -1, timer: 0, ended: false, paused: false, plays: 0 };
    var resolveDone, done = new Promise(function (r) { resolveDone = r; });
    try { board = TT.board(ES.core.rng('seek-example'), TT.fresh(), { practice: true, seed: 'seek-example', learner: ES.engine.learner }); } catch (e) { report('example', e); }
    if (!board || !board.live) { resolveDone({ skipped: true }); return { done: done, pause: function () {}, resume: function () {}, abort: function () {}, state: function () { return 'done'; }, peek: function () { return null; } }; }
    try { scene = A.live.scene(board.live); scene.prepare().then(null, function (e) { report('example prepare', e); }); } catch (e) { report('example scene', e); }
    u.clear(host);
    var fv = fieldView(board), pts = board.path.pts, a = pts[0], b = pts[pts.length - 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    var L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    drawReveal(fv, board);
    var you = u.svg('circle', { class: 'tr-ex-you', r: 4.5 }), lab = u.svg('text', { class: 'tr-ex-lab', 'text-anchor': 'middle' }, 'you');
    fv.svg.appendChild(you); fv.svg.appendChild(lab);
    var status = u.el('p', { class: 'trial-status tr-ex-status', 'data-example-status': '' }, 'Getting the sound ready…'), actions = u.el('div', { class: 'trial-actions' });
    host.appendChild(u.el('div', { class: 'trial-body sk-body tr-body', 'data-mode': 'demo', 'data-board': 'example' }, [
      u.el('div', { class: 'trial-field' }, fv.svg), u.el('div', { class: 'trial-text' }, [status]), u.el('div', { class: 'trial-answer' }), actions]));
    function place(d) {
      var m = d / T().M_PER_UNIT, q = sv(mid[0] + nx * m, mid[1] + ny * m);
      you.setAttribute('cx', q.x); you.setAttribute('cy', q.y); lab.setAttribute('x', q.x); lab.setAttribute('y', q.y + (q.y > 70 ? -9 : 14));
    }
    place(0);
    function end() {
      st.phase = 'done'; clearTimeout(st.timer);
      if (scene) { try { scene.stop(); } catch (e) { /* ignore */ } }
      if (ES.ui.quiet) ES.ui.quiet(false);
      place(0);
      status.textContent = st.plays ? 'That is Trace: follow the voice where it is clearest.' : 'The sound didn’t play. Tap Hear it again.';
      buttons();
    }
    function buttons() {
      u.clear(actions);
      actions.appendChild(ES.ui.button('Hear it again', { kind: 'secondary', attrs: { 'data-example-again': '' }, onClick: function () { if (st.phase === 'done') start(); } }));
      var go = ES.ui.button(cfg.next || 'Continue', { kind: 'primary', cls: 'next', attrs: { 'data-continue': '' }, onClick: function () { if (!st.ended) { st.ended = true; stop(); resolveDone({}); } } });
      actions.appendChild(go);
      if (u.focus) u.focus(go);
    }
    function part(i, my) {
      if (my !== tok || st.paused) return;
      if (i >= PARTS.length) { end(); return; }
      var p = PARTS[i], m = TT.mixAt(board, p.d);
      st.i = i;
      place(p.d); status.textContent = p.text;                       // in the silence before this part
      scene.mix(m.snrDb, m.lpHz); scene.mute(false);
      st.timer = setTimeout(function () {
        if (my !== tok) return;
        scene.mute(true);
        st.timer = setTimeout(function () { part(i + 1, my); }, 450);   // the silence the picture changes in
      }, p.ms);
    }
    function start() {
      var my = ++tok, C = A && A.ctx, un;
      st.phase = 'play'; u.clear(actions);
      status.textContent = 'Getting the sound ready…';
      try { un = C && typeof C.unlock === 'function' ? C.unlock(1500) : 'none'; } catch (e) { un = 'none'; }
      Promise.resolve(un).then(function (state) {
        if (my !== tok) return;
        if (state !== 'running' || !scene) { end(); return; }
        if (ES.ui.quiet) ES.ui.quiet(true);
        scene.mute(true);
        return scene.start().then(function () { if (my !== tok) return; st.plays++; part(0, my); });
      }).then(null, function (e) { report('example start', e); if (my === tok) end(); });
    }
    function stop() { tok++; clearTimeout(st.timer); if (scene) { try { scene.stop(); } catch (e) { /* ignore */ } } if (ES.ui.quiet) ES.ui.quiet(false); }
    start();
    return { done: done, state: function () { return st.paused ? 'paused' : st.phase; },
      pause: function () { if (st.phase === 'play') { stop(); st.paused = true; status.textContent = 'Paused.'; } },
      resume: function () { if (st.paused) { st.paused = false; start(); } },
      abort: function () { stop(); st.phase = 'done'; if (!st.ended) { st.ended = true; resolveDone({ aborted: true }); } },
      peek: function () { return { phase: st.phase, part: st.i, plays: st.plays, board: { pts: board.path.pts, ceil: board.ceil } }; } };
  }

  var api = { run: run, css: css, voice: voice, example: example, PARTS: PARTS };
  try { Object.defineProperty(ES.ex, '_seekTrace', { value: api, enumerable: false, configurable: true, writable: true }); }
  catch (e) { ES.ex._seekTrace = api; }
})(typeof window !== 'undefined' ? window : globalThis);
