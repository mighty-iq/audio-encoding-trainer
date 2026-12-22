/* ES.core.pwa — the installable, offline Pages build and the in-app browser notice (lead decision in DECISIONS.md,
   2026-11-26 23:37 UTC). MIT licence.
   Service worker (sw.js; its precache list is written by tools/build-sw.mjs): registered only on https (or http on
   localhost), in a top-level page with a real origin, when this script was loaded from its own file (the
   single-file build inlines every script, so it never registers there), and not in a test build. Automated
   browsers (navigator.webdriver) skip it unless ES_CONFIG.pwa === true, so other browser tests keep pages without a
   worker; ES_CONFIG.pwa === false turns it off. The worker registers after the page's load event.
   Updates are taken as whole versions: when a new worker is installed and waiting, a notice says that the new version
   starts the next time Earshot opens, with Update now and Later. Update now covers the app ("Starting the new
   version…", so nothing else is started meanwhile: RV121 H2), stops a save under way (it would keep the old worker
   busy: M1), asks the waiting worker to take over (skipWaiting) and reloads once it has. If it has not after START_MS,
   the app goes on as it was and says so. The next start is the browser's own doing once every page of the old version
   is closed; on a phone, opening an app often only brings it back from the background, so coming back after AWAY_MS
   with a new version ready starts it too, between sessions, with nothing open, on a screen that holds nothing unsaved
   (CALM). `handed`: the new worker is in charge already and only this page is old (a first visit, or another tab asked
   for it), so a plain reload brings the new version in.
   Notices that belong between sessions (1.2.1: the update, and js/core/install.js's one install offer) go through
   note(id, …): they show only while between() holds (no session under way or waiting, so not on the results between
   its sets either; no how-to, Lab check-in or volume set-up open; nothing playing), one at a time, with a change of
   screen (so nothing moves under a finger), never under an open sheet, and are taken away when it ends.
   1.1 plan D1: the worker installs with the files index.html loads (the packs staged 'first' among them); the packs
   that load on demand are fetched by the worker for offline use after the first visit: a {type:'fill'} message after
   a session ends, or FILL_DELAY_MS into a later visit of a player who has trained before, never during a set (the
   worker answers {type:'filled'}; state().filled). An installed app fills at once, trained or not. RV11-code L1: a fill still running when a set (a trial screen, a
   Lab run, quiet mode) starts is paused ({type:'pause'}: the files in flight finish, no new one starts) and asked
   again once the player is free; state() reports paused, pauses and resumed.
   In-app browsers (Discord, Instagram, Facebook/Messenger, TikTok, Snapchat, LINE, X/Twitter; known by their user
   agent, never a generic Android webview such as the Claude app's) may drop storage and block downloads: a lasting
   banner asks the player to open Earshot in their browser, with Dismiss. The dismissal is kept per device in
   localStorage `earshot.v1.$inapp` ({v, at}). Never on file://, in srcdoc or opaque-origin frames, or during a set.
   Pure parts (inApp, canRegister, noticeAllowed) take plain values and load in Node for unit tests. */
(function (ES, win) {
  'use strict';
  var doc = win.document;
  var SCRIPT = '';
  try { SCRIPT = String((doc && doc.currentScript && doc.currentScript.src) || ''); } catch (e) { SCRIPT = ''; }
  var KEY = 'earshot.v1.$inapp';
  var CHECK_MS = 30 * 60 * 1000;        // look for a new version at most this often when the app comes back to view
  var AWAY_MS = 30 * 60 * 1000;         // back after this long in the background: as good as opened again
  var START_MS = 20 * 1000;             // Update now: how long the new version may take to take over
  var STALL_MS = 20 * 1000;             // a save whose count stands still this long is asked for again (RV121 L1)
  var TEXT = {
    update: 'A new version of Earshot is ready. It starts the next time you open Earshot.', now: 'Update now', later: 'Later',
    inapp: 'You opened Earshot inside an app. To keep your progress, open it in your browser (menu → Open in browser).',
    dismiss: 'Dismiss', starting: 'Starting the new version…', startingNote: 'One moment. Your progress is saved.',
    notYet: 'The new version could not start just now. It starts the next time you open Earshot.'
  };
  // In-app browsers by user agent token. A generic Android webview ("; wv)") is not one of them on its own.
  var APPS = [
    ['Facebook', /\bFBAN\/|\bFBAV\/|\bFB_IAB\/|\bFBIOS\b|\bFB4A\b/],
    ['Instagram', /\bInstagram\b/],
    ['TikTok', /\bmusical_ly|\bBytedanceWebview\b|\bTikTok\b|\btrill_\d/i],
    ['Snapchat', /\bSnapchat\b/i],
    ['LINE', /\bLine\/\d/],
    ['X', /\bTwitter(?:Android)?\b/],
    ['Discord', /\bdiscord(?:android|ios)?\/\d/i]
  ];

  /** The in-app browser a user agent belongs to ('Instagram', …), or null. */
  function inApp(ua) {
    ua = String(ua || '');
    for (var i = 0; i < APPS.length; i++) if (APPS[i][1].test(ua)) return APPS[i][0];
    return null;
  }
  function local(host) { return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1' || /\.localhost$/.test(host); }
  /** May this page register the worker? env: {protocol, hostname, origin, top, script, test, sw, webdriver, config}
      → {ok, reason}; reasons: off, unsupported, protocol, opaque, frame, inline, bundled, test-build, automation. */
  function canRegister(env) {
    env = env || {};
    var cfg = env.config || {};
    function no(reason) { return { ok: false, reason: reason }; }
    if (cfg.pwa === false) return no('off');
    if (!env.sw) return no('unsupported');
    if (!(env.protocol === 'https:' || (env.protocol === 'http:' && local(String(env.hostname || ''))))) return no('protocol');
    if (!env.origin || env.origin === 'null') return no('opaque');
    if (!env.top) return no('frame');
    if (!env.script) return no('inline');
    if (String(env.script).indexOf(env.origin + '/') !== 0 || !/\/js\/core\/pwa\.js(?:[?#].*)?$/.test(env.script)) return no('bundled');
    if (env.test) return no('test-build');
    if (env.webdriver && cfg.pwa !== true) return no('automation');
    return { ok: true, reason: 'ok' };
  }
  /** May the in-app notice show here? Not on file:, about:srcdoc, data: or blob: pages, nor in opaque-origin frames. */
  function noticeAllowed(env) {
    env = env || {};
    return (env.protocol === 'https:' || env.protocol === 'http:') && !!env.origin && env.origin !== 'null';
  }
  /** The browser's way to a service worker, or null: a sandboxed frame throws when it is only read (RV121b code M1). */
  function workers() { try { return (win.navigator && win.navigator.serviceWorker) || null; } catch (e) { return null; } }
  function readEnv() {
    var loc = win.location || {}, nav = win.navigator || {}, top = false, c = workers(), sw = !!c && typeof c.register === 'function';
    try { top = win.top === win.self; } catch (e) { top = false; }
    return { protocol: String(loc.protocol || ''), hostname: String(loc.hostname || ''), origin: String(loc.origin || ''),
      top: top, script: SCRIPT, test: !!ES.TEST_BUILD, sw: sw, webdriver: nav.webdriver === true,
      ua: String(nav.userAgent || ''), config: ES.CONFIG || {} };
  }

  // ---- banners wait for a free moment: not in a set, not on a trial screen, no stimulus playing ----
  var pending = [], poll = null;
  function free() {
    if (!doc || !doc.documentElement.classList.contains('ready')) return false;
    if (ES.ui.inSet || doc.documentElement.classList.contains('in-trial')) return false;
    return !(typeof ES.ui.isQuiet === 'function' && ES.ui.isQuiet());
  }
  function flush() {
    if (!pending.length) { stopPoll(); return; }
    if (!free()) { if (!poll) poll = win.setInterval(flush, 4000); return; }
    var q = pending;
    pending = [];
    stopPoll();
    q.forEach(function (fn) { try { fn(); } catch (e) { if (win.console) console.error('[pwa]', e); } });
  }
  function stopPoll() { if (poll) { win.clearInterval(poll); poll = null; } }
  function whenFree(fn) { pending.push(fn); flush(); }
  function soon() { if (pending.length) win.setTimeout(flush, 0); }

  // ---- notices that belong between sessions ----
  // screens where something is under way although no session is: a how-to, a Lab check-in, the volume set-up, the
  // surprises briefing, a recording of someone's voice, a diary moment being filled in
  var BUSY = { play: 1, tutorial: 1, probe: 1, volume: 1, surprises: 1, 'voices-own': 1, diary: 1 };
  // screens that hold nothing unsaved: after a long time away a new version may start there by itself (RV121 M6). Not
  // the results: they are shown once, with a personal best or an invitation on them (RV121b code L4)
  var CALM = { home: 1, map: 1, venue: 1, cast: 1, progress: 1, season: 1, exercises: 1, about: 1, credits: 1, lab: 1, report: 1, install: 1,
    weekly: 1, daily: 1, wild: 1, storm: 1, pressure: 1 };
  function here() { var cur = ES.core.router && ES.core.router.current ? ES.core.router.current() : null; return cur ? cur.name : ''; }
  function covered() { return !!(ES.ui.sheetOpen && ES.ui.sheetOpen()); }
  /** Something typed on this screen that is not kept yet (a friend's code, a name): RV121 R3. */
  function typing() {
    return Array.prototype.some.call(doc.querySelectorAll('#app input, #app textarea'), function (n) {
      return !/^(?:checkbox|radio|range|file|button|hidden)$/.test(n.type) && n.value !== n.defaultValue;
    });
  }
  function between() {
    if (!free()) return false;
    var s = ES.ui.session;
    // a session left waiting for longer than a reload would keep it no longer holds anything up (RV121 L4)
    if (s && typeof s.active === 'function' && s.active() && !(typeof s.expired === 'function' && s.expired())) return false;
    return !BUSY[here()];
  }
  var notes = {};                         // id → {spec, once, not, onShow, shown}
  /** A notice for the time between sessions (or null to drop it). spec() → the banner; onShow() may return false to
      call it off; once: taken away by a session, it does not come back; not: a screen it has no place on. It shows at
      the next renderNotes(), which every change of screen calls; the one on screen keeps its place (RV121 L2). */
  function note(id, n) {
    if (!n) { if (notes[id] && notes[id].shown && ES.ui.banner) ES.ui.banner(id, null); delete notes[id]; return; }
    notes[id] = n;
  }
  function renderNotes() {
    if (!ES.ui.banner) return;
    var ok = between(), at = here(), one = false;
    Object.keys(notes).forEach(function (id) {
      var n = notes[id];
      if (!n.shown) return;
      if (ok && n.not !== at) { one = true; return; }
      n.shown = false;
      ES.ui.banner(id, null);
      if (n.once) delete notes[id];
    });
    if (!ok || covered()) return;
    Object.keys(notes).forEach(function (id) {
      var n = notes[id];
      if (one || n.shown || n.not === at) return;
      if (n.onShow && n.onShow() === false) { delete notes[id]; return; }
      n.shown = one = true;
      ES.ui.banner(id, n.spec());
    });
  }

  // ---- the service worker ----
  var S = { started: false, reason: null, registered: false, saved: false, loading: false, broken: false, waiting: false, handed: false, starting: false, version: null, error: null, notice: null, app: null,
    lazy: null, lazyCached: null, missing: null, filling: null, filled: null, wantFill: null, paused: false, pauses: 0, resumed: 0, fillId: 0 };
  var FILL_DELAY_MS = 15000;
  var reg = null, lastCheck = 0, hiddenAt = 0, movedAt = 0, cover = null, startT = null, reloaded = false;
  /** The worker's state changed: the page "Earshot as an app" and Settings read state() again. */
  function changed() { ES.hooks.emit('pwa', null); }
  function load() { try { win.location.reload(); } catch (e) { /* nothing else to do */ } }
  function reload() {
    if (reloaded) return;
    reloaded = true;
    if (ES.core.backkey) ES.core.backkey.stop();
    win.addEventListener('popstate', load);                                // the phone's Back calls a reload in flight off: again (RV121 R1)
    load();
  }
  function post(w, msg) { try { w.postMessage(msg); return true; } catch (e) { return false; } }
  /** Update now: the new version takes over and the page reloads into it (see the header). */
  function applyUpdate() {
    if (S.starting) return;
    try { if (ES.core.store && ES.core.store.flush) ES.core.store.flush(); } catch (e) { /* best effort */ }
    var w = reg && reg.waiting;
    S.starting = true;
    if (ES.ui.sheet) cover = ES.ui.sheet({ title: TEXT.starting, body: TEXT.startingNote, cls: 'sheet-starting', dismissible: false });
    startT = win.setTimeout(notYet, START_MS);
    if (S.handed || !w) { reload(); return; }
    if (reg.active) post(reg.active, { type: 'stop' });
    if (!post(w, { type: 'skipWaiting' })) notYet();
    changed();
  }
  function uncover() { S.starting = false; win.clearTimeout(startT); if (cover) { cover.close(); cover = null; } }
  /** The new worker is in charge (asked for here, or by another tab): this page is the old version now. */
  function taken() {
    S.handed = true;
    var asked = S.starting;
    if (asked && between()) { reload(); return; }
    uncover();
    offer();
  }
  function notYet() {
    uncover();
    if (reloaded) {                                                        // the reload never came: Update now works again
      reloaded = false;
      win.removeEventListener('popstate', load);
      if (ES.core.backkey) ES.core.backkey.resume();
    }
    if (ES.ui.toast) ES.ui.toast(TEXT.notYet, { ms: 6000 });
    if (S.wantFill) whenFree(function () { fill(S.wantFill); });
    changed();
  }
  function offer() {
    S.loading = false;
    if (S.waiting) return;
    S.waiting = true;
    note('update', { not: 'install', spec: function () {                    // the page "Earshot as an app" has its own button
      return { kind: 'info', text: TEXT.update, actions: [
        { label: TEXT.now, kind: 'primary', onClick: applyUpdate, attrs: { 'data-update-now': '' } },
        { label: TEXT.later, onClick: function () { note('update', null); }, attrs: { 'data-update-later': '' } }] };
    } });
    changed();                                                             // it shows with the next change of screen
  }
  function track(r) {
    var sw = workers();
    S.saved = !!r.active;
    changed();
    if (r.waiting && sw.controller) offer();
    var seen = null;
    function follow(w) {
      if (!w || w === seen) return;
      var whole = false, had = !!r.active;                                 // whole: every file arrived; had: a version was saved before
      seen = w; S.loading = true; S.broken = false; changed();
      w.addEventListener('statechange', function () {
        if (w.state === 'installed') { whole = true; if (sw.controller) offer(); }   // a new version is ready while this one runs
        else if (w.state === 'activated') {
          S.loading = false; S.saved = true;
          // no page was in its way, so it did not wait: on a first visit only this page is still the old one (RV121 M3)
          if (had && !S.starting) { S.handed = true; offer(); }
          askVersion(); changed();
        }
        else if (w.state === 'redundant' && w === seen) { S.loading = false; S.broken = !whole; changed(); }
      });
    }
    follow(r.installing);                                                  // a first visit: it may be installing already
    r.addEventListener('updatefound', function () { follow(r.installing); });
  }
  /** Ask the worker what it has saved (it answers 'version'). On a first visit it does not control the page yet. */
  function askVersion() {
    if (S.starting) return;                 // the old worker is on its way out: one more message would keep it (RV121 M1)
    var sw = workers(), w = (reg && reg.active) || (sw && sw.controller);
    if (w) post(w, { type: 'version' });
  }
  /** Look for a new version now (resolves when the browser has checked). */
  function update() {
    if (!reg) return Promise.resolve(false);
    lastCheck = Date.now();
    return Promise.resolve(reg.update()).then(function () { return true; }, function () { return false; });
  }
  function register() {
    var env = readEnv(), can = canRegister(env);
    S.reason = can.reason;
    if (!can.ok) { changed(); return; }                                    // the page must not go on saying "is saving itself"
    var root = env.script.replace(/js\/core\/pwa\.js(?:[?#].*)?$/, ''), sw = workers();
    sw.addEventListener('message', function (ev) {
      var d = ev.data || {};
      if (d.type === 'version') {
        S.version = d.version;
        if (typeof d.lazy === 'number') {
          if (d.lazyCached !== S.lazyCached) movedAt = Date.now();
          // the browser may stop a worker in the middle of a save: asked again, it carries on (RV121 L1)
          else if (S.filling && !S.paused && Date.now() - movedAt > STALL_MS && reg && reg.active) { movedAt = Date.now(); post(reg.active, { type: 'fill', id: S.fillId }); }
          S.lazy = d.lazy; S.lazyCached = d.lazyCached; S.missing = d.missing || null;
        }
        changed();
      }
      if (d.type === 'filled') { if (filled(d)) askVersion(); else changed(); }
    });
    sw.addEventListener('controllerchange', taken);
    sw.register(root + 'sw.js', { scope: root, updateViaCache: 'none' }).then(function (r) {
      reg = r;
      S.registered = true;
      lastCheck = Date.now();
      track(r);
      askVersion();
      if (S.wantFill) whenFree(function () { fill(S.wantFill); });
      else if (trainedBefore() || installedApp()) win.setTimeout(function () { whenFree(function () { fill('visit'); }); }, FILL_DELAY_MS);
    }, function (e) { S.error = String(e && e.message || e); changed(); });
    doc.addEventListener('visibilitychange', function () {
      if (doc.visibilityState !== 'visible') { hiddenAt = Date.now(); return; }
      // by itself only when no session waits at all: one left for longer than 12 hours is lost with a reload, and until
      // then this page can still go on with it (the notice leaves that to the player)
      if (S.waiting && hiddenAt && Date.now() - hiddenAt >= ES.core.pwa.AWAY_MS && between() && !ES.ui.session.active() && !covered() && CALM[here()] && !typing()) { applyUpdate(); return; }
      if (reg && !S.starting && !ES.ui.inSet && Date.now() - lastCheck > CHECK_MS) update();
    });
  }

  // ---- plan D1: the packs that load on demand, kept by the worker for offline use after the first visit ----
  function trainedBefore() { return !!ES.core.install && ES.core.install.trained() > 0; }
  function installedApp() { return !!(ES.core.install && ES.core.install.standalone()); }
  /** The rest of the sounds follows on this visit by itself (else after the first session). */
  function fillsSoon() { return !S.filled && (trainedBefore() || installedApp()); }
  /** Ask the worker to fetch the lazy packs its cache lacks (once per page, outside sets; it answers 'filled'). The
      player's own "Save the rest now" (reason 'asked') asks again after files that could not be had. */
  function fill(reason) {
    if (S.starting || ES.ui.inSet || (S.filled && !(reason === 'asked' && S.filled.failed))) return false;
    if (S.filling && Date.now() - movedAt < 3 * STALL_MS) return false;        // under way; one that stands still is asked for again
    if (!reg) { if (S.reason === 'ok' || !S.reason) S.wantFill = reason || 'asked'; return !!S.wantFill; }   // once registered
    S.wantFill = null;
    var sw = workers(), id = ++S.fillId;
    S.filling = reason || 'asked'; S.paused = false; movedAt = Date.now();
    changed();
    Promise.resolve(reg.active || (sw && sw.ready && sw.ready.then(function (r) { return r.active; }))).then(function (w) {
      if (!w) { if (S.fillId === id) S.filling = null; return; }
      try { w.postMessage({ type: 'fill', id: id }); } catch (e) { if (S.fillId === id) S.filling = null; }
    }, function () { if (S.fillId === id) S.filling = null; });
    return true;
  }
  /** A set (or a trial screen, a Lab run, quiet mode) started while the worker fills: it finishes the files in flight
      and takes no new one until the player is free again (RV11-code L1). */
  function pauseFill() {
    if (!S.filling || S.paused || !reg || !reg.active) return false;
    try { reg.active.postMessage({ type: 'pause' }); } catch (e) { return false; }
    S.paused = true; S.pauses++;
    return true;
  }
  /** The worker's answer to the latest fill: done, or paused with files left (asked again once the player is free).
      → may the worker be asked something now? Not when a new version waits: Update now in another tab may have stopped
      this save, and any message would keep the old worker in charge (RV121b code L2). */
  function filled(d) {
    if (typeof d.id === 'number' && d.id !== S.fillId) return true;       // an earlier request's answer
    S.filling = null; S.paused = false;
    if (d.paused) {
      var going = S.waiting && !S.handed, again = function () { whenFree(function () { if (S.wantFill === 'resume' && fill('resume')) S.resumed++; }); };
      S.wantFill = 'resume';
      if (going) win.setTimeout(again, START_MS); else again();
      return !going;
    }
    S.filled = { at: Date.now(), ok: (d.ok || []).length, failed: (d.failed || []).length, version: d.version };
    return true;
  }
  function busyNow() { if (S.filling && !S.paused && !free()) pauseFill(); }

  // ---- the in-app browser notice ----
  function dismissed() { try { return !!win.localStorage.getItem(KEY); } catch (e) { return false; } }
  function remember() { try { win.localStorage.setItem(KEY, JSON.stringify({ v: 1, at: Date.now() })); return true; } catch (e) { return false; } }
  function notice() {
    var env = readEnv(), app = inApp(env.ua);
    S.app = app;
    S.notice = !app ? 'none' : !noticeAllowed(env) ? 'not-here' : dismissed() ? 'dismissed' : 'shown';
    if (S.notice !== 'shown') return;
    whenFree(function () {
      if (!ES.ui.banner) return;
      ES.ui.banner('inapp', { kind: 'warn', text: TEXT.inapp, action: { label: TEXT.dismiss, onClick: function () {
        remember();
        S.notice = 'dismissed';
        ES.ui.banner('inapp', null);
      } } });
    });
  }

  function start() {
    if (S.started || !doc) return;
    S.started = true;
    notice();
    // after the load event, so the worker's downloads never compete with the app's own start
    if (doc.readyState === 'complete') win.setTimeout(register, 500);
    else win.addEventListener('load', function () { win.setTimeout(register, 500); });
  }

  ES.core.pwa = {
    KEY: KEY, TEXT: TEXT, APPS: APPS, inApp: inApp, canRegister: canRegister, noticeAllowed: noticeAllowed,
    env: readEnv, start: start, update: update, applyUpdate: applyUpdate, fill: fill, fillsSoon: fillsSoon, FILL_DELAY_MS: FILL_DELAY_MS, AWAY_MS: AWAY_MS,
    between: between, note: note, renderNotes: renderNotes, whenFree: whenFree, ask: askVersion,
    state: function () { var o = {}; Object.keys(S).forEach(function (k) { o[k] = S[k]; }); o.pending = pending.length; return o; }
  };
  if (doc) {
    ['app:ready', 'set:done', 'session:done', 'route', 'lab:run'].forEach(function (h) { ES.hooks.on(h, soon); ES.hooks.on(h, renderNotes); });
    // L1: a set, a trial screen or a Lab run begins (play and the Lab's run mount through the router; trials report)
    ['route', 'lab:run', 'trial:done'].forEach(function (h) { ES.hooks.on(h, busyNow); });
    ES.hooks.on('app:ready', start);
    ES.hooks.on('session:done', function (ev) { if (ev && !ev.demo && !ev.empty) whenFree(function () { fill('session'); }); });
  }
})(window.ES, window);
