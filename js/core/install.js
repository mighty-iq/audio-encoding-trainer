/* ES.core.install — Earshot as an app on the home screen (1.2.1; research docs/research/v1.2/R21-install-on-phone.md).
   Which kind of page this is decides what the player is told (js/ui/screens/install.js, Settings):
     installed   the installed app itself, or a page whose install has just finished
     prompt      the browser offers its own install dialog (beforeinstallprompt: Chrome, Edge, Samsung Internet …)
     ios         a browser on an iPhone or iPad: Add to Home Screen by hand, and a record of its own afterwards
     menu        the web version in a browser that has offered nothing (yet): its menu can install. Safari on a Mac is one of
                 these (File › Add to Dock, macOS 14 and Safari 17 on), and like an iPhone's its app starts with a record of
                 its own: Apple says a web app shares no website data with Safari (support.apple.com/104996; C-14)
     inapp       inside another app's browser (Discord, Instagram …): open it in the real browser first
     file        the single file, a preview or a test page: install from the web address
   The browser's install event is kept and its own bar held back, so nothing covers the answer keys; the Install button
   uses it. The app offers this once by itself: between sessions, after MIN_SESSIONS finished ones. The device record
   (localStorage `earshot.v1.$install`: {v, done, at}) counts sessions as they finish, of any kind, so one that was left
   in the middle does not count; a player from before 1.2.1 starts with what the log holds. `at` is set the moment the
   offer shows, so it never comes a second time; a session that starts takes it away for good. Delete everything deletes
   this too (everything means everything): a device wiped and opened again is a new player's. Once installed the app asks
   the browser to keep its storage (no question to the player; Firefox, which would ask, is left out) and saves every
   sound for use without internet (js/core/pwa.js).
   The pure parts (kind, ios, mayOffer) take plain values and load in Node for unit tests. MIT licence. */
(function (ES, win) {
  'use strict';
  var KEY = 'earshot.v1.$install', MIN_SESSIONS = 2, ADDING_MS = 60000;
  // The released web version: named where this copy cannot be installed. A renamed repository changes it.
  var SITE = 'https://mighty-iq.github.io/audio-encoding-trainer/';
  var T = { event: null, accepted: false, done: false, noted: false, tell: false, kept: null, at: 0 };

  // ---- what kind of page this is (plain values in, so it can be tested) ----
  function ios(e) { return /\b(?:iPhone|iPad|iPod)\b/.test(e.ua || '') || (/\bMacintosh\b/.test(e.ua || '') && (e.touch | 0) > 1); }   // iPadOS says Macintosh
  /** Safari on a Mac that can put a site in the Dock (Safari 17, macOS 14). Safari 17's Dock app names itself as Safari does. */
  function macSafari(e) {
    var ua = e.ua || '', v = /\bVersion\/(\d+)[\d.]* Safari\//.exec(ua);
    return !ios(e) && /\bMacintosh\b/.test(ua) && !!v && +v[1] >= 17 && !/\b(?:Chrome|Chromium|Edg|OPR|Firefox)\//.test(ua);
  }
  /** The installed app keeps a record of its own, apart from the browser's: iPhone, iPad, and Safari on a Mac. */
  function ownRecord(e) { return ios(e) || macSafari(e); }
  function phone(e) { return ios(e) || /\bAndroid\b/.test(e.ua || ''); }
  /** The web version at its own address: https (or a local server), not in a frame, from separate files, not a test build. */
  function onSite(e) {
    return ES.core.pwa.canRegister({ protocol: e.protocol, hostname: e.hostname, origin: e.origin, top: e.top, script: e.script, test: e.test, sw: true, config: {} }).ok;
  }
  function kind(e) {
    if (e.standalone || e.done) return 'installed';
    if (e.app) return 'inapp';
    if (!onSite(e)) return 'file';
    if (e.event) return 'prompt';
    return ios(e) ? 'ios' : 'menu';
  }
  /** May the one offer come now? e also carries {sessions, offered, updating}. */
  function mayOffer(e) {
    var k = kind(e);
    return (k === 'prompt' || k === 'ios' || (k === 'menu' && (menuOnly(e) || macSafari(e)))) && e.sessions >= MIN_SESSIONS && !e.offered && !e.updating;
  }
  /** Firefox on a phone installs from its menu and never says so. (Chrome without its event may have Earshot already.) */
  function menuOnly(e) { return /\bAndroid\b/.test(e.ua || '') && /\bFirefox\//.test(e.ua || ''); }

  function mm(q) { try { return !!(win.matchMedia && win.matchMedia(q).matches); } catch (e) { return false; } }
  /** This page runs as the installed app. (A browser in full screen is not one.) */
  function standalone() {
    var nav = win.navigator || {};
    return nav.standalone === true || mm('(display-mode: standalone)') || mm('(display-mode: minimal-ui)') || mm('(display-mode: window-controls-overlay)');
  }
  function env() {
    var e = ES.core.pwa.env();
    e.app = ES.core.pwa.inApp(e.ua);
    e.standalone = standalone();
    e.touch = (win.navigator && win.navigator.maxTouchPoints) || 0;
    e.event = !!T.event; e.done = T.done;
    return e;
  }
  function log() { try { var l = ES.core.store.peek('log'); return (l && l.sessions) || []; } catch (e) { return []; } }
  /** Sessions in the record of this device (any that was logged, a set left early or not). */
  function trained() { return log().filter(function (s) { return s && !s.demo; }).length; }
  /** Anything that a backup would carry over: not only sessions, but also Lab runs, the diary, missions, pressure runs, Wild
      Nights and a nickname (RV121b play M1). */
  function carries() {
    function size(key, field) {
      try { var v = (ES.core.store.peek(key) || {})[field]; return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : v ? 1 : 0; } catch (e) { return 0; }
    }
    return trained() > 0 || [['lab', 'runs'], ['diary', 'entries'], ['diary', 'events'], ['missions', 'weeks'], ['pressure', 'runs'], ['wild', 'weeks'], ['profile', 'nickname']]
      .some(function (p) { return size(p[0], p[1]) > 0; });
  }
  // ---- the device record: how many sessions finished here, and when the offer showed ----
  function read() { try { var r = JSON.parse(win.localStorage.getItem(KEY) || 'null'); return r && r.v === 1 ? r : null; } catch (e) { return null; } }
  function write(r) { try { win.localStorage.setItem(KEY, JSON.stringify(r)); return !!read(); } catch (e) { return false; } }
  /** Finished sessions; the first time, what the log holds without a session that still waits to be resumed. */
  function finished() {
    var r = read();
    if (r) return r.done | 0;
    var S = ES.ui.session, id = S && S.active && S.active() && S.state() ? S.state().id : null;
    return log().filter(function (s) { return s && !s.demo && s.id !== id; }).length;
  }
  /** The app of an iPhone, an iPad or a Mac's Dock before anything was trained in it: progress may be waiting in Safari. */
  function freshIos() { return standalone() && ownRecord(env()) && !log().length; }
  function changed() { ES.hooks.emit('pwa', null); }

  // ---- the one offer ----
  function offered() { var r = read(); return !!(r && r.at) || !!T.at; }
  function mark() { T.at = Date.now(); return write({ v: 1, done: finished(), at: T.at }); }                 // no storage: no offer
  /** The player has met the way in without it: the page is open while the offer waits for its moment, or the browser's
      own dialog got its answer. That was the one time (RV121b code L1). */
  function seen(answered) {
    if (offered() || !(answered || T.noted)) return;
    mark();
    ES.core.pwa.note('install', null);
  }
  function offer() {
    if (T.noted) return;
    var e = env();
    e.sessions = finished(); e.offered = offered(); e.updating = !!ES.core.pwa.state().waiting;                // one notice at a time
    if (!mayOffer(e)) return;
    T.noted = true;
    ES.core.pwa.note('install', { once: true, not: 'install',                                                   // the page itself says it all
      onShow: function () { return !offered() && mark(); },                                                   // another tab may have been first
      spec: function () {
        var k = kind(env()), drop = function () { ES.core.pwa.note('install', null); };
        return { kind: 'info', text: phone(env()) ? 'Put Earshot on your home screen: it opens like an app and works without internet.' : 'Install Earshot: it opens in its own window and works without internet.',
          actions: [k === 'prompt' ? { label: 'Install', kind: 'primary', attrs: { 'data-install-offer': 'install' }, onClick: function () { drop(); install(); } } :
            { label: 'Show me how', kind: 'primary', attrs: { 'data-install-offer': 'how' }, onClick: function () { drop(); ES.core.router.go('install'); } },
            { label: 'Not now', attrs: { 'data-install-offer': 'later' }, onClick: drop }] };
      } });
  }

  // ---- installing ----
  /** The browser's own install dialog (call from a tap). → Promise<'accepted'|'dismissed'|'unavailable'> */
  function install() {
    var ev = T.event;
    if (!ev) return Promise.resolve('unavailable');
    T.event = null;                                         // it works once; a browser that may ask again sends a new one
    var p;
    try { p = ev.prompt(); } catch (e) { changed(); return Promise.resolve('unavailable'); }
    return Promise.resolve(ev.userChoice || p).then(function (c) {
      T.accepted = !!(c && c.outcome === 'accepted');
      if (T.accepted) win.setTimeout(function () { if (T.accepted) { T.accepted = false; changed(); } }, ADDING_MS);   // the browser may never report it
      seen(true);
      changed();
      return T.accepted ? 'accepted' : 'dismissed';
    }, function () { changed(); return 'dismissed'; });
  }
  /** Ask the browser not to clear this site's data when space runs short: granted without a question to installed apps. */
  function keep() {
    var st = win.navigator && win.navigator.storage;
    if (!st || typeof st.persist !== 'function' || /\bFirefox\//.test((win.navigator || {}).userAgent || '')) return;
    Promise.resolve(typeof st.persisted === 'function' ? st.persisted() : false).then(function (yes) { return yes || st.persist(); })
      .then(function (yes) { T.kept = !!yes; }, function () { /* not offered here */ });
  }
  function onInstalled() {
    T.done = true; T.event = null;
    ES.core.pwa.note('install', null);
    keep();
    T.tell = true;
    ES.core.pwa.whenFree(function () { ES.core.pwa.fill('installed'); tell(); });
    changed();
  }
  /** Say it once: right away, or when the session that is under way is over (RV121b code L7, play N1). */
  function tell() {
    if (!T.tell || !ES.ui.toast || !ES.core.pwa.between()) return;
    T.tell = false;
    ES.ui.toast(phone(env()) ? 'Earshot is installed. Open it from your home screen.' : 'Earshot is installed.');
  }

  // ---- words other screens use ----
  /** One line for Settings. */
  function summary() {
    var e = env(), k = kind(e), S = ES.core.pwa.state();
    var t = k === 'installed' ? 'Installed.' + (S.saved && S.missing && !S.missing.length ? ' It opens and plays without internet.' : S.saved && S.missing ? ' It opens without internet; ' + (S.lazy - S.missing.length) + ' of ' + S.lazy + ' sound packs are saved.' : '')
      : k === 'inapp' ? 'Open Earshot in your browser first; there it can be installed.'
      : k === 'file' ? (e.test ? 'This test page cannot be installed; the released Earshot can.' : (e.protocol === 'file:' ? 'This file already works without internet; the' : 'The') + ' web version can be installed.')
      : phone(e) ? 'Put it on your home screen: full screen, and without internet.' : 'In its own window, and without internet.';
    return t + (S.waiting ? ' A new version is ready.' : '');
  }
  /** One line for the playtest report. */
  function reportLine() {
    var S = ES.core.pwa.state(), k = kind(env());
    return 'App: ' + (standalone() ? 'installed' : 'in the browser') + ' · page ' + k + ' · worker ' + (S.version || S.reason || 'none') +
      (typeof S.lazy === 'number' ? ' · packs saved ' + S.lazyCached + '/' + S.lazy : '') + (S.waiting ? ' · update waiting' : '') +
      (T.kept === null ? '' : ' · storage ' + (T.kept ? 'kept' : 'not kept')) + (offered() ? ' · offer shown' : '');
  }

  if (win.addEventListener) {
    win.addEventListener('beforeinstallprompt', function (ev) {
      if (ev.preventDefault) ev.preventDefault();
      T.event = ev; T.accepted = false;
      offer();                                              // shown at the next change of screen, never under a finger
      changed();
    });
    win.addEventListener('appinstalled', onInstalled);
  }
  if (win.document) {
    ES.hooks.on('app:ready', function () {
      var r = read();
      if (r) T.at = +r.at || 0; else write({ v: 1, done: finished(), at: 0 });
      if (standalone()) keep();
      offer();                                              // an iPhone: with the next screen, not under the welcome (RV121 L3)
    });
    ES.hooks.on('route', function () { if (T.tell) ES.core.pwa.whenFree(tell); });       // installed during a session: said after it
    // Delete everything starts a new player: nothing in memory may write the old mark back (RV121b claims M3)
    ES.hooks.on('store:changed', function (ev) {
      if (!ev || ev.key !== '*' || ev.source !== 'wipe') return;
      T.at = 0; T.noted = false;
      ES.core.pwa.note('install', null);
    });
    // a session has finished (one that was left without an answer has not): its results screen follows and shows the offer
    ES.hooks.on('session:done', function (ev) {
      if (!ev || ev.demo || ev.empty) return;
      var r = read();
      write({ v: 1, done: (r ? r.done | 0 : 0) + 1, at: (r && r.at) || T.at || 0 });
      offer();
    });
  }

  ES.core.install = { KEY: KEY, MIN_SESSIONS: MIN_SESSIONS, SITE: SITE, ios: ios, macSafari: macSafari, ownRecord: ownRecord, phone: phone, onSite: onSite, kind: kind, mayOffer: mayOffer, menuOnly: menuOnly,
    env: env, standalone: standalone, finished: finished, trained: trained, carries: carries, freshIos: freshIos, seen: seen, install: install, summary: summary, reportLine: reportLine,
    state: function () { return { event: !!T.event, accepted: T.accepted, done: T.done, kept: T.kept, offered: offered() }; } };
})(window.ES, window);
