/* ES.core.pwa — the installable, offline Pages build and the in-app browser notice (lead decision in DECISIONS.md,
   2026-11-26 23:37 UTC). MIT licence.
   Service worker (sw.js; its precache list is written by tools/build-sw.mjs): registered only on https (or http on
   localhost), in a top-level page with a real origin, when this script was loaded from its own file (the
   single-file build inlines every script, so it never registers there), and not in a test build. Automated
   browsers (navigator.webdriver) skip it unless ES_CONFIG.pwa === true, so other browser tests keep pages without a
   worker; ES_CONFIG.pwa === false turns it off. The worker registers after the page's load event.
   Updates are taken as whole versions: when a new worker is installed and waiting, a banner says "A new version
   of Earshot is ready." with Reload. It never appears during a set (ES.ui.inSet), a trial screen or a playing
   stimulus; it waits and shows after. Reload asks the waiting worker to take over (skipWaiting), then reloads.
   1.1 plan D1: the worker installs with the files index.html loads (the packs staged 'first' among them); the packs
   that load on demand are fetched by the worker for offline use after the first visit: a {type:'fill'} message after
   a session ends, or FILL_DELAY_MS into a later visit of a player who has trained before, never during a set (the
   worker answers {type:'filled'}; state().filled). RV11-code L1: a fill still running when a set (a trial screen, a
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
  var TEXT = {
    update: 'A new version of Earshot is ready.', reload: 'Reload',
    inapp: 'You opened Earshot inside an app. To keep your progress, open it in your browser (menu → Open in browser).',
    dismiss: 'Dismiss'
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
  function readEnv() {
    var loc = win.location || {}, nav = win.navigator || {}, top = false, sw = false;
    try { top = win.top === win.self; } catch (e) { top = false; }
    try { sw = !!(nav.serviceWorker && typeof nav.serviceWorker.register === 'function'); } catch (e) { sw = false; }   // sandboxed frames throw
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

  // ---- the service worker ----
  var S = { started: false, reason: null, registered: false, waiting: false, offered: false, version: null, error: null, notice: null, app: null,
    lazy: null, lazyCached: null, filling: null, filled: null, wantFill: null, paused: false, pauses: 0, resumed: 0, fillId: 0 };
  var FILL_DELAY_MS = 15000;
  var reg = null, lastCheck = 0, reloading = false, reloaded = false;
  function reload() {
    if (reloaded) return;
    reloaded = true;
    try { win.location.reload(); } catch (e) { /* nothing else to do */ }
  }
  /** Reload: the waiting worker takes over, then the page reloads into the new version. */
  function applyUpdate() {
    if (reloading) return;
    reloading = true;
    try { if (ES.core.store && ES.core.store.flush) ES.core.store.flush(); } catch (e) { /* best effort */ }
    var w = reg && reg.waiting, sw = win.navigator.serviceWorker;
    if (!w || !sw) { reload(); return; }
    sw.addEventListener('controllerchange', reload);
    try { w.postMessage({ type: 'skipWaiting' }); } catch (e) { reload(); return; }
    win.setTimeout(reload, 5000);       // it never took over: a plain reload still gets one whole version
  }
  function offer() {
    S.waiting = true;
    if (S.offered) return;
    S.offered = true;
    whenFree(function () {
      if (ES.ui.banner) ES.ui.banner('update', { kind: 'info', text: TEXT.update, action: { label: TEXT.reload, onClick: applyUpdate } });
    });
  }
  function track(r) {
    var sw = win.navigator.serviceWorker;
    if (r.waiting && sw.controller) offer();
    r.addEventListener('updatefound', function () {
      var w = r.installing;
      if (!w) return;
      w.addEventListener('statechange', function () { if (w.state === 'installed' && sw.controller) offer(); });
    });
  }
  function askVersion() {
    var c = win.navigator.serviceWorker && win.navigator.serviceWorker.controller;
    if (c) { try { c.postMessage({ type: 'version' }); } catch (e) { /* ignore */ } }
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
    if (!can.ok) return;
    var root = env.script.replace(/js\/core\/pwa\.js(?:[?#].*)?$/, ''), sw = win.navigator.serviceWorker;
    sw.addEventListener('message', function (ev) {
      var d = ev.data || {};
      if (d.type === 'version') { S.version = d.version; if (typeof d.lazy === 'number') { S.lazy = d.lazy; S.lazyCached = d.lazyCached; } }
      if (d.type === 'filled') filled(d);
    });
    sw.register(root + 'sw.js', { scope: root, updateViaCache: 'none' }).then(function (r) {
      reg = r;
      S.registered = true;
      lastCheck = Date.now();
      track(r);
      askVersion();
      if (S.wantFill) whenFree(function () { fill(S.wantFill); });
      else if (trainedBefore()) win.setTimeout(function () { whenFree(function () { fill('visit'); }); }, FILL_DELAY_MS);
    }, function (e) { S.error = String(e && e.message || e); });
    doc.addEventListener('visibilitychange', function () {
      if (doc.visibilityState === 'visible' && reg && !reloading && !ES.ui.inSet && Date.now() - lastCheck > CHECK_MS) update();
    });
  }

  // ---- plan D1: the packs that load on demand, kept by the worker for offline use after the first visit ----
  function trainedBefore() {
    try { var lg = ES.core.store && ES.core.store.peek ? ES.core.store.peek('log') : null; return !!(lg && lg.sessions && lg.sessions.length); } catch (e) { return false; }
  }
  /** Ask the worker to fetch the lazy packs its cache lacks (once per page, outside sets; it answers 'filled'). */
  function fill(reason) {
    if (S.filling || S.filled || ES.ui.inSet) return false;
    if (!reg) { if (S.reason === 'ok' || !S.reason) S.wantFill = reason || 'asked'; return !!S.wantFill; }   // once registered
    S.wantFill = null;
    var sw = win.navigator.serviceWorker, id = ++S.fillId;
    S.filling = reason || 'asked'; S.paused = false;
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
  /** The worker's answer to the latest fill: done, or paused with files left (asked again once the player is free). */
  function filled(d) {
    if (typeof d.id === 'number' && d.id !== S.fillId) return;            // an earlier request's answer
    S.filling = null;
    if (d.paused) {
      S.paused = false; S.wantFill = 'resume';
      whenFree(function () { if (S.wantFill === 'resume' && fill('resume')) S.resumed++; });
      return;
    }
    S.paused = false;
    S.filled = { at: Date.now(), ok: (d.ok || []).length, failed: (d.failed || []).length, version: d.version };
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
    env: readEnv, start: start, update: update, applyUpdate: applyUpdate, fill: fill, pause: pauseFill, FILL_DELAY_MS: FILL_DELAY_MS,
    state: function () { var o = {}; Object.keys(S).forEach(function (k) { o[k] = S[k]; }); o.pending = pending.length; return o; }
  };
  if (doc) {
    ['app:ready', 'set:done', 'session:done', 'route', 'lab:run'].forEach(function (h) { ES.hooks.on(h, soon); });
    // L1: a set, a trial screen or a Lab run begins (play and the Lab's run mount through the router; trials report)
    ['route', 'lab:run', 'trial:done'].forEach(function (h) { ES.hooks.on(h, busyNow); });
    ES.hooks.on('app:ready', start);
    ES.hooks.on('session:done', function (ev) { if (ev && !ev.demo && !ev.empty) whenFree(function () { fill('session'); }); });
  }
})(window.ES, window);
