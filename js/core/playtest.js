/* ES.core.playtest — playtest mode for test builds (CONTRACTS §3; owner's check-in rules).
   On when ES.TEST_BUILD is true or the player switches it on in Settings. After each set: three taps
   (fun, clarity, difficulty). On every screen: a Note button. "Copy playtest report": device facts, frame
   timings, errors, performance, time played and the last screen. The report goes to the build team, so it
   keeps every device fact; backups and pooled exports never include it. Stored in the `playtest` record. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var mem = { errors: [] };            // used before the store is ready
  var SCALES = {
    fun: { label: 'Fun', lo: 'dull', hi: 'great' },
    clarity: { label: 'Clarity', lo: 'confusing', hi: 'clear' },
    difficulty: { label: 'Difficulty', lo: 'too easy', hi: 'too hard' }
  };

  function store() { return ES.core.store && ES.core.store.status ? ES.core.store : null; }
  function enabled() {
    if (ES.TEST_BUILD) return true;
    var s = store();
    try { return !!(s && s.peek('profile').settings.playtest); } catch (e) { return false; }
  }
  function add(list, item, cap) {
    item.id = item.id || U.uid('pt');
    item.at = item.at || Date.now();
    var s = store();
    if (!s) { (mem[list] = mem[list] || []).push(item); return; }
    s.update('playtest', function (r) {
      if (!r.firstAt) r.firstAt = Date.now();
      r[list] = (r[list] || []).concat([item]).slice(-(cap || 300));
    });
  }
  function rate(exId, r) {
    r = r || {};
    add('ratings', { ex: String(exId || ''), fun: r.fun | 0, clarity: r.clarity | 0, difficulty: r.difficulty | 0, set: r.set });
    ES.hooks.emit('playtest:changed', { kind: 'rating' });
  }
  function note(screenId, text) {
    text = String(text || '').trim().slice(0, 4000);
    if (text) { add('notes', { screen: String(screenId || ''), text: text }); ES.hooks.emit('playtest:changed', { kind: 'note' }); }
  }
  var lastErr = { msg: '', at: 0 };
  function error(e) {
    var rec = e && e.msg ? e : { kind: 'error', msg: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) };
    if (rec.msg === lastErr.msg && Date.now() - lastErr.at < 2000) { lastErr.at = Date.now(); return; }   // an error loop: keep one
    lastErr = { msg: rec.msg, at: Date.now() };
    if (!enabled()) { mem.errors.push(rec); mem.errors = mem.errors.slice(-60); return; }
    add('errors', { kind: rec.kind, msg: String(rec.msg).slice(0, 300), src: rec.src, line: rec.line, stack: rec.stack }, 120);
  }
  function frames(stats) { if (stats && enabled()) add('frames', stats, 80); }
  function setDone(sum) { if (sum && enabled()) add('sets', sum, 400); }
  // 1.2 (brief shell12 task 6): what the surprise layer did, for the report: event trials (their kinds, the coping action,
  // the notice), tension taps, stops and breathing resets (hooks from js/ui/session.js, surprise.js, breathe.js)
  function sx(item) { if (enabled()) add('sx', item, 400); }
  ES.hooks.on('trial:done', function (e) {
    var tr = e && e.trial, ev = tr && tr.meta && tr.meta.ev, r = (e && e.result) || {};
    if (!ev || !Array.isArray(ev.list) || !ev.list.length || e.demo) return;
    sx({ kind: 'event', ex: tr.ex, kinds: ev.list.map(function (x) { return x.kind; }).join('+'), rung: ev.rung, right: r.correct ? 1 : 0,
      act: r.act || null, notice: r.notice === 1 || r.notice === 0 || r.notice === -1 ? r.notice : null, own: !!ev.own });
  });
  ES.hooks.on('surprise:tense', function (e) { sx({ kind: 'tense', ex: e && e.ex, v: e && e.v }); });
  ES.hooks.on('surprise:stop', function () { sx({ kind: 'stop' }); });
  ES.hooks.on('surprise:breathe', function (e) { sx({ kind: 'breathe', min: e && e.min }); });
  /** The report's surprise lines: the settings, then what happened (counts over the record). */
  function surpriseLines() {
    var s = store(), p = s ? s.peek('profile') : null, sp = p && p.settings && p.settings.surprise, ch = p && p.settings && p.settings.changes;
    if (!sp) return [];
    var off = Object.keys(sp.kinds || {}).filter(function (k) { return sp.kinds[k] === false; });
    var coff = Object.keys(ch || {}).filter(function (k) { return ch[k] === false; });
    var L = ['Surprises: ' + (sp.mode || 'off') + (sp.at ? ' (set ' + t(sp.at) + ')' : '') + ' · kinds off: ' + (off.join(', ') || 'none') +
      ' · call sign ' + (sp.myCall ? 'set' : 'none') + ' · sample ' + (sp.sampleAt ? t(sp.sampleAt) : 'not heard') + ' · briefing ' + (sp.briefedAt ? t(sp.briefedAt) : 'not read') +
      ' · open: ' + (Object.keys(sp.unlocked || {}).map(function (f) { return f + ' ' + sp.unlocked[f]; }).join(', ') || 'none') +
      ' · stops ' + ((sp.stops || []).length) + ' · scene changes off: ' + (coff.join(', ') || 'none') + (ES.TEST_BUILD ? ' · test build: families open from the start' : '')];
    var xs = (s ? s.peek('playtest').sx : null) || [], evs = xs.filter(function (x) { return x.kind === 'event'; });
    if (!xs.length) return L;
    var kinds = {}, act = { again: 0, lean: 0 }, nt = { heard: 0, missed: 0, falseTap: 0 }, right = 0;
    evs.forEach(function (x) {
      String(x.kinds || '').split('+').filter(Boolean).forEach(function (k) { kinds[k] = (kinds[k] || 0) + 1; });
      if (x.act && act[x.act] !== undefined) act[x.act]++;
      if (x.notice === 1) nt.heard++; else if (x.notice === 0) nt.missed++; else if (x.notice === -1) nt.falseTap++;
      right += x.right ? 1 : 0;
    });
    var taps = xs.filter(function (x) { return x.kind === 'tense'; }).map(function (x) { return x.v; });
    L.push('Surprise trials ' + evs.length + ' (' + right + ' fully right) · kinds: ' + (Object.keys(kinds).map(function (k) { return k + ' ' + kinds[k]; }).join(', ') || '–') +
      ' · coping: again ' + act.again + ', lean ' + act.lean + ' · name: heard ' + nt.heard + ', missed ' + nt.missed + ', false taps ' + nt.falseTap +
      ' · tension taps: ' + (taps.slice(-20).join(',') || 'none') + ' · stops ' + xs.filter(function (x) { return x.kind === 'stop'; }).length +
      ' · breathing resets ' + xs.filter(function (x) { return x.kind === 'breathe'; }).length);
    return L;
  }
  function screen(name) {
    if (!enabled() || !name) return;
    var s = store(), last = s ? (s.peek('playtest').screens || []).slice(-1)[0] : null;
    if (last && last.name === name && Date.now() - last.at < 1000) return;
    add('screens', { name: name }, 300);
  }

  /** Sample requestAnimationFrame intervals for ms (outside stimuli only). → Promise<stats|null> */
  var GAP_MS = 1000;
  function sampleFrames(where, ms) {
    ms = ms || 1500;
    return new Promise(function (resolve) {
      if (!win.requestAnimationFrame || (win.document && win.document.hidden)) { resolve(null); return; }
      var d = [], last = 0, t0 = 0, done = false, doc = win.document;
      // 1.2 B-18 (DECISIONS 2026-12-08 09:51: a 10.75 s gap in the owner's report): a sample ends where the page was
      // hidden or the frames stopped for longer than GAP_MS (a suspended tab, not a frame time), keeping the frames before
      function finish(v) { if (done) return; done = true; if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVis); resolve(v); }
      function onVis() { if (doc.hidden) finish(summarise(where, d)); }
      if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVis);
      function step(t) {
        if (done) return;
        if (ES.ui.isQuiet && ES.ui.isQuiet()) { finish(null); return; }  // a stimulus started: stop at once
        if (doc && doc.hidden) { finish(summarise(where, d)); return; }
        if (t0 && t - last > GAP_MS) { finish(summarise(where, d)); return; }
        if (!t0) t0 = t; else d.push(t - last);
        last = t;
        if (t - t0 < ms) win.requestAnimationFrame(step); else finish(summarise(where, d));
      }
      win.requestAnimationFrame(step);
    }).then(function (st) { if (st) frames(st); return st; });
  }
  function summarise(where, d) {
    if (d.length < 5) return null;
    var s = d.slice().sort(function (a, b) { return a - b; });
    var pick = function (q) { return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
    return { where: where, n: d.length, mean: U.round(U.mean(d), 2), p50: U.round(pick(0.5), 2), p95: U.round(pick(0.95), 2),
      max: U.round(s[s.length - 1], 2), sd: U.round(U.sd(d), 2), over20: d.filter(function (x) { return x > 20; }).length,
      over50: d.filter(function (x) { return x > 50; }).length };
  }

  function mm(q) { try { return win.matchMedia(q).matches; } catch (e) { return null; } }
  function device() {
    var n = win.navigator || {}, sc = win.screen || {}, tz = '', iframe = null;
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { tz = ''; }
    try { iframe = win.self !== win.top; } catch (e) { iframe = true; }
    var off = -new Date().getTimezoneOffset();
    return {
      ua: n.userAgent || '', platform: n.platform || '', lang: n.language || '', tz: tz,
      utcOffset: (off >= 0 ? '+' : '-') + Math.floor(Math.abs(off) / 60) + (Math.abs(off) % 60 ? ':' + ('0' + Math.abs(off) % 60).slice(-2) : ''),
      screen: (sc.width || 0) + '×' + (sc.height || 0), dpr: win.devicePixelRatio || 1,
      viewport: (win.innerWidth || 0) + '×' + (win.innerHeight || 0), touch: n.maxTouchPoints || 0,
      pointer: mm('(pointer: coarse)') ? 'coarse' : mm('(pointer: fine)') ? 'fine' : 'none', hover: !!mm('(hover: hover)'),
      scheme: mm('(prefers-color-scheme: dark)') ? 'dark' : 'light', reducedMotion: !!mm('(prefers-reduced-motion: reduce)'),
      cores: n.hardwareConcurrency || 0, memGB: n.deviceMemory || 0, page: (win.location && win.location.protocol) || '', iframe: iframe
    };
  }
  function t(ms) { return ms ? new Date(ms).toISOString().slice(11, 16) + 'Z' : '–'; }

  /** 1.1 plan D1: which sound packs came with the page and which loaded later (and how fast), and the decoded-sound
      cache (ES.audio.assets.stats(): m23-audio's suggestion, requests 2026-12-03 18:02 UTC). */
  function soundsLine() {
    var Ld = ES.core.loader, A = ES.audio && ES.audio.assets, parts = [];
    try {
      if (Ld && typeof Ld.stats === 'function') {
        var ls = Ld.stats();
        parts.push('packs ' + ls.loaded.length + (Ld.inline() ? ' (all in the file)' : ' in, ' + ls.loads + ' loaded later' +
          (ls.loads ? ' (' + (ls.bytes / 1e6).toFixed(1) + ' MB in ' + (ls.ms / 1000).toFixed(1) + ' s)' : '')) + (ls.failures ? ', ' + ls.failures + ' failed' : ''));
      }
      if (A && typeof A.stats === 'function') {
        var as = A.stats() || {};
        if (as.bytes != null) parts.push('decoded ' + (as.bytes / 1e6).toFixed(1) + ' MB' + (as.decodes != null ? ' · ' + as.decodes + ' decodes' : '') +
          (as.evictions ? ' · ' + as.evictions + ' evictions' : '') + (as.decodeMs != null ? ' · ' + Math.round(as.decodeMs) + ' ms decoding' : ''));
      }
    } catch (e) { return ''; }
    return parts.length ? 'Sounds: ' + parts.join(' · ') : '';
  }
  function reportText() {
    var s = store(), st = s ? s.status() : { mode: 'none' };
    var rec = s ? s.peek('playtest') : {}, log = s ? s.peek('log') : { sessions: [] };
    var dv = device(), au = ES.ui.sound && ES.ui.sound.info ? ES.ui.sound.info() : null;
    var L = [];
    L.push('Earshot playtest report · v' + ES.VERSION + (ES.TEST_BUILD ? ' · test build' : '') + ' · ' + U.isoUtc());
    L.push('Device: ' + dv.ua);
    L.push('  screen ' + dv.screen + ' @' + dv.dpr + 'x · viewport ' + dv.viewport + ' · touch ' + dv.touch + ' · pointer ' + dv.pointer +
      ' · hover ' + (dv.hover ? 'yes' : 'no') + ' · ' + dv.scheme + (dv.reducedMotion ? ' · reduced motion' : '') + ' · cores ' + dv.cores +
      (dv.memGB ? ' · ' + dv.memGB + ' GB' : ''));
    L.push('  ' + dv.platform + ' · lang ' + dv.lang + ' · tz ' + dv.tz + ' (UTC' + dv.utcOffset + ') · page ' + dv.page + ' · iframe ' + (dv.iframe ? 'yes' : 'no'));
    L.push('Storage: ' + st.mode + (st.reason ? ' (' + st.reason + ')' : '') + ' · ' + Math.round((st.bytes || 0) / 1024) + ' KB · ' +
      (st.saved ? 'saved' : 'NOT saved' + (st.lastError ? ' (' + st.lastError + ')' : '')) + (st.nearFull ? ' · near full' : ''));
    var nat = (ES.audio && ES.audio.native) || null;
    L.push('Audio: ' + (au ? au.sampleRate + ' Hz · base ' + au.baseMs + ' ms · output ' + au.outMs + ' ms · ' + au.state + (au.engine ? ' · ' + au.engine : '') : 'not started') +
      ' · HRTF ' + (nat && nat.hrtfOk === true ? 'ok' : nat && nat.hrtfOk === false ? 'failed (head model used)' : 'not probed'));
    var snd = soundsLine();
    if (snd) L.push(snd);
    if (ES.core.install) L.push(ES.core.install.reportLine());
    var fr = (rec.frames || []).slice(-6);
    L.push('Frames (' + fr.length + '): ' + (fr.map(function (f) {
      return f.where + ' mean ' + f.mean + ' p95 ' + f.p95 + ' max ' + f.max + ' >20ms ' + f.over20 + '/' + f.n;
    }).join(' | ') || 'none yet'));
    var sessions = (log.sessions || []), total = U.sum(sessions.map(function (x) { return x.activeMs || 0; }));
    var live = ES.ui.session && ES.ui.session.active && ES.ui.session.active() ? ES.core.clock.activeMs() : 0;
    L.push('Time: ' + U.fmtClock(total + live) + ' active in ' + sessions.length + ' session(s)' + (live ? ' (one running)' : '') +
      ' · first opened ' + (rec.firstAt ? U.isoUtc(rec.firstAt) : '–'));
    (rec.ratings || []).slice(-12).forEach(function (r) {
      L.push('Rating ' + t(r.at) + ' ' + r.ex + (r.set != null ? ' set ' + r.set : '') + ': fun ' + r.fun + ' · clarity ' + r.clarity + ' · difficulty ' + r.difficulty);
    });
    surpriseLines().forEach(function (x) { L.push(x); });
    (rec.sets || []).slice(-12).forEach(function (x) {
      var ev = x.ev, tg = ev && ev.tags, fr = function (a) { return Array.isArray(a) && a[1] ? a[0] + '/' + a[1] : '–'; };
      L.push('Set ' + t(x.at) + ' ' + x.ex + ': ' + x.correct + '/' + x.n + ' correct · ' + U.fmtClock(x.activeMs || 0) + (x.level != null ? ' · end level ' + x.level : '') + (x.demo ? ' · demo' : '') +
        (ev ? ' · surprises ' + (ev.n || 0) + ' (rung ' + ev.rung + ' ' + (ev.name || '') + ', rate ' + ev.rate + ')' + (tg ? ', words during ' + fr(tg.during) + ' after ' + fr(tg.after) + ' clear ' + fr(tg.clear) : '') : '') + (x.stopped ? ' · stopped' : ''));
    });
    (rec.notes || []).slice(-20).forEach(function (x) { L.push('Note ' + t(x.at) + ' [' + x.screen + '] ' + x.text.replace(/\s+/g, ' ')); });
    var errs = (rec.errors || []).concat(mem.errors.map(function (e) { return { at: e.at, msg: e.msg, src: e.src, line: e.line }; })).slice(-15);
    L.push('Errors (' + errs.length + ')' + (errs.length ? ':' : ': none'));
    errs.forEach(function (e) { L.push('  ' + t(e.at) + ' ' + (e.src ? e.src + ':' + (e.line || 0) + ' ' : '') + e.msg); });
    var scr = (rec.screens || []).slice(-15);
    L.push('Screens: ' + (scr.map(function (x) { return x.name + ' ' + t(x.at); }).join(' → ') || '–') +
      ' · last: ' + (ES.core.router && ES.core.router.current() ? ES.core.router.current().name : '–'));
    return L.join('\n');
  }
  function copyReport() { return ES.ui.copyText(reportText(), { title: 'Playtest report', toast: 'Playtest report copied' }); }

  // ---- UI pieces
  function ratingEl(exId, opts) {
    opts = opts || {};
    var vals = {}, done = false;
    var box = U.el('section', { class: 'card rating', 'aria-label': 'Playtest ratings' }, [
      U.el('h3', null, 'Playtest: three taps'),
      U.el('p', { class: 'hint' }, 'How was that set? 1 = low, 5 = high.')
    ]);
    Object.keys(SCALES).forEach(function (k) {
      var sc = SCALES[k], row = U.el('div', { class: 'rating-row', role: 'radiogroup', 'aria-label': sc.label });
      var btns = [1, 2, 3, 4, 5].map(function (n) {
        return U.el('button', { type: 'button', class: 'rating-btn', role: 'radio', 'aria-checked': 'false', 'aria-label': sc.label + ' ' + n,
          on: { click: function () {
            vals[k] = n;
            btns.forEach(function (b, i) { b.setAttribute('aria-checked', i === n - 1 ? 'true' : 'false'); b.classList.toggle('on', i === n - 1); });
            if (!done && vals.fun && vals.clarity && vals.difficulty) {
              done = true;
              rate(exId, { fun: vals.fun, clarity: vals.clarity, difficulty: vals.difficulty, set: opts.set });
              box.classList.add('rated');
              if (typeof opts.onDone === 'function') opts.onDone(vals);
            } else if (done) rate(exId, { fun: vals.fun, clarity: vals.clarity, difficulty: vals.difficulty, set: opts.set });
          } } }, String(n));
      });
      row.appendChild(U.el('span', { class: 'rating-label' }, [U.el('strong', null, sc.label), U.el('span', { class: 'rating-ends' }, sc.lo + ' to ' + sc.hi)]));
      row.appendChild(U.el('span', { class: 'rating-btns' }, btns));
      box.appendChild(row);
    });
    box.appendChild(U.el('div', { class: 'rating-foot' }, ES.ui.button('Copy playtest report', { kind: 'ghost', small: true, onClick: copyReport })));
    return box;
  }
  function openNote(screenId) {
    var ta = U.el('textarea', { class: 'note-input', rows: '5', maxlength: '4000', 'aria-label': 'Your note', 'data-autofocus': '' });
    var h = ES.ui.sheet({ title: 'Note about this screen', body: function (b) {
      b.appendChild(U.el('p', { class: 'hint' }, 'Screen: ' + screenId + '. What felt off, unclear, fun or broken?'));
      b.appendChild(ta);
    }, actions: [
      { label: 'Copy report', onClick: function () { copyReport(); return false; } },
      { label: 'Save note', kind: 'primary', onClick: function () { note(screenId, ta.value); if (ta.value.trim()) ES.ui.toast('Note saved'); } }
    ] });
    return h;
  }
  function noteButton(screenIdFn, opts) {
    opts = opts || {};
    return U.el('button', { type: 'button', class: ['note-btn', opts.cls], 'aria-label': 'Leave a playtest note about this screen',
      on: { click: function () {
        var cur = ES.core.router && ES.core.router.current();
        openNote(typeof screenIdFn === 'function' ? screenIdFn() : (cur ? cur.name : 'screen'));
      } } }, 'Note');
  }
  /** The floating note button for every screen (hidden on trial screens, which carry their own). */
  function mountFloating() {
    var d = win.document;
    if (!d || d.getElementById('pt-float')) return;
    var b = noteButton(null, { cls: 'note-float' });
    b.id = 'pt-float';
    d.body.appendChild(b);
    d.documentElement.classList.add('pt-note');                       // the page's right gutter clears the tab (FRESH-C 10)
  }
  function unmountFloating() {
    var d = win.document, b = d && d.getElementById('pt-float');
    if (b) b.parentNode.removeChild(b);
    if (d) d.documentElement.classList.remove('pt-note');
  }

  // ---- Saved for the developer: in a test build running as a claude.ai artifact, the report object goes to the
  // artifact's database as doc playtest/<deviceId>. Debounced; one write at a time; only off the trial and
  // tutorial screens, between sets, never while a stimulus plays. A failure leaves one playtest error entry and
  // waits 30 s; "Copy playtest report" keeps working either way.
  var DB = { db: null, state: 'idle', lastOk: 0, lastErr: '', lastFail: 0, inFlight: false, again: false, timer: null, id: '' };
  var DEVICE_KEY = 'earshot.v1.$device';
  function deviceId() {
    if (DB.id) return DB.id;
    var id = '';
    try { id = win.localStorage.getItem(DEVICE_KEY) || ''; } catch (e) { id = ''; }
    if (!/^[A-Za-z0-9_-]{6,48}$/.test(id)) {
      id = U.uid('dev');
      try { win.localStorage.setItem(DEVICE_KEY, id); } catch (e) { /* storage blocked: one id per page load */ }
    }
    return (DB.id = id);
  }
  function reportObject() {
    var s = store(), rec = s ? s.peek('playtest') : {}, log = s ? s.peek('log') : { sessions: [] };
    var sessions = log.sessions || [], cur = ES.core.router && ES.core.router.current();
    return { v: 1, app: 'Earshot', version: ES.VERSION, testBuild: !!ES.TEST_BUILD, deviceId: deviceId(), at: U.isoUtc(),
      device: device(), audio: ES.ui.sound && ES.ui.sound.info ? ES.ui.sound.info() : null, storage: s ? s.status() : null,
      time: { activeMs: U.sum(sessions.map(function (x) { return x.activeMs || 0; })), sessions: sessions.length, firstAt: rec.firstAt || 0 },
      ratings: (rec.ratings || []).slice(-80), notes: (rec.notes || []).slice(-100), errors: (rec.errors || []).slice(-40).concat(mem.errors.slice(-10)),
      frames: (rec.frames || []).slice(-20), sets: (rec.sets || []).slice(-80), screens: (rec.screens || []).slice(-60), sx: (rec.sx || []).slice(-200),
      lastScreen: cur ? cur.name : '', text: reportText() };
  }
  function canWrite() {
    if (ES.ui.isQuiet && ES.ui.isQuiet()) return false;               // a stimulus is playing
    if (ES.ui.inSet) return false;                                    // only between sets
    var cur = ES.core.router && ES.core.router.current();
    return !(cur && (cur.name === 'play' || cur.name === 'tutorial'));
  }
  function schedule(ms) {
    if (!DB.db) return;
    if (DB.timer) clearTimeout(DB.timer);
    DB.timer = setTimeout(flushDb, ms == null ? 1500 : ms);
  }
  function flushDb() {
    DB.timer = null;
    if (!DB.db) return;
    if (!canWrite()) { schedule(4000); return; }
    if (DB.inFlight) { DB.again = true; return; }
    var wait = DB.lastFail ? 30000 - (Date.now() - DB.lastFail) : 0;
    if (wait > 0) { schedule(wait); return; }
    var obj;
    try { obj = JSON.parse(JSON.stringify(reportObject())); } catch (e) { return; }
    DB.inFlight = true;
    function done(ok, err) {
      DB.inFlight = false;
      if (ok) { DB.lastOk = Date.now(); DB.lastErr = ''; DB.lastFail = 0; ES.hooks.emit('playtest:saved', { at: DB.lastOk }); }
      else {
        DB.lastFail = Date.now();
        DB.lastErr = String(err && err.message || err || 'write failed').slice(0, 200);
        error({ kind: 'db', msg: 'Saving the playtest report failed: ' + DB.lastErr });
      }
      if (DB.again) { DB.again = false; schedule(); }
    }
    try { Promise.resolve(DB.db.doc('playtest/' + deviceId()).set(obj)).then(function () { done(true); }, function (e) { done(false, e); }); }
    catch (e) { done(false, e); }
  }
  /** Look for the artifact runtime (it may appear late: up to ~4 s) and open its database. Test builds only. */
  function connect() {
    if (!ES.TEST_BUILD || DB.state !== 'idle') return;
    DB.state = 'waiting';
    var t0 = Date.now();
    (function poll() {
      var c = win.claude;
      if (c && typeof c.use === 'function') {
        DB.state = 'connecting';
        Promise.resolve().then(function () { return c.use('db'); }).then(function (db) {
          if (db && typeof db.doc === 'function') { DB.db = db; DB.state = 'ready'; schedule(800); }
          else DB.state = 'none';
        }, function (e) { DB.state = 'none'; error({ kind: 'db', msg: 'Opening the developer database failed: ' + String(e && e.message || e).slice(0, 200) }); });
        return;
      }
      if (Date.now() - t0 > 4000) { DB.state = 'none'; return; }
      setTimeout(poll, 200);
    })();
  }
  ['route', 'set:done', 'session:done', 'playtest:changed'].forEach(function (h) { ES.hooks.on(h, function () { schedule(); }); });
  ES.hooks.on('app:ready', connect);

  ES.core.playtest = {
    enabled: enabled, rate: rate, note: note, error: error, frames: frames, setDone: setDone, screen: screen,
    sampleFrames: sampleFrames, reportText: reportText, copyReport: copyReport, device: device,
    ratingEl: ratingEl, noteButton: noteButton, openNote: openNote, mountFloating: mountFloating, unmountFloating: unmountFloating,
    db: { status: function () { return { state: DB.state, lastOk: DB.lastOk, lastErr: DB.lastErr, id: DB.db ? deviceId() : '' }; },
      save: function () { schedule(0); }, object: reportObject, connect: connect },
    _onError: function (rec) {
      if (inError) { mem.errors.push(rec); return; }   // an error while recording an error: keep it in memory only
      inError = true;
      try { error(rec); } catch (e) { mem.errors.push(rec); } finally { inError = false; }
    }
  };
  var inError = false;
  (ES._errors || []).forEach(function (e) { mem.errors.push(e); });
})(window.ES, window);
