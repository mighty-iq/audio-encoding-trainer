/* ES.core.install — Earshot as an app on the home screen (1.2.1; research docs/research/v1.2/R21-install-on-phone.md).
   Which kind of page this is decides what the player is told (js/ui/screens/install.js, Settings):
     installed   the installed app itself, or a page whose install has just finished
     prompt      the browser offers its own install dialog (beforeinstallprompt: Chrome, Edge, Samsung Internet …)
     ios         a browser on an iPhone or iPad: Add to Home Screen by hand, and a record of its own afterwards
     menu        the web version in a browser that has offered nothing (yet): its menu can install
     inapp       inside another app's browser (Discord, Instagram …): open it in the real browser first
     file        the single file, a preview or a test page: install from the web address
   The browser's install event is kept and its own bar held back, so nothing covers the answer keys; the Install button
   uses it. The app offers this once by itself: between sessions, after MIN_SESSIONS finished ones, marked on the device
   (localStorage `earshot.v1.$install`) the moment it shows, so it never comes a second time. A session that starts takes
   it away for good. Once installed the app asks the browser to keep its storage (no question to the player; Firefox,
   which would ask, is left out) and saves every sound for use without internet (js/core/pwa.js).
   The pure parts (kind, ios, mayOffer) take plain values and load in Node for unit tests. MIT licence. */
(function (ES, win) {
  'use strict';
  var KEY = 'earshot.v1.$install', MIN_SESSIONS = 2;
  // The released web version: named where this copy cannot be installed. A renamed repository changes it.
  var SITE = 'https://mighty-iq.github.io/audio-encoding-trainer/';
  var T = { event: null, accepted: false, done: false, noted: false, kept: null };

  // ---- what kind of page this is (plain values in, so it can be tested) ----
  function ios(e) { return /\b(?:iPhone|iPad|iPod)\b/.test(e.ua || '') || (/\bMacintosh\b/.test(e.ua || '') && (e.touch | 0) > 1); }   // iPadOS says Macintosh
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
    return (k === 'prompt' || k === 'ios') && e.sessions >= MIN_SESSIONS && !e.offered && !e.updating;
  }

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
  /** Finished sessions, by the one rule the week card and the game use. */
  function sessions() { var W = ES.ui.w; return log().filter(function (s) { return s && !s.demo && (!W || !W.counts || W.counts(s)); }).length; }
  /** The home-screen app of an iPhone or iPad before anything was trained in it: progress may be waiting in Safari. */
  function freshIos() { return standalone() && ios(env()) && !log().length; }
  function changed() { ES.hooks.emit('pwa', null); }

  // ---- the one offer ----
  function offered() { try { return !!win.localStorage.getItem(KEY); } catch (e) { return true; } }          // no storage: no offer
  function mark() { try { win.localStorage.setItem(KEY, JSON.stringify({ v: 1, at: Date.now() })); return offered(); } catch (e) { return false; } }
  function offer() {
    if (T.noted) return;
    var e = env();
    e.sessions = sessions(); e.offered = offered(); e.updating = !!ES.core.pwa.state().waiting;                // one notice at a time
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
    ES.core.pwa.whenFree(function () {
      ES.core.pwa.fill('installed');
      if (ES.ui.toast) ES.ui.toast(phone(env()) ? 'Earshot is installed. Open it from your home screen.' : 'Earshot is installed.');
    });
    changed();
  }

  // ---- words other screens use ----
  /** One line for Settings. */
  function summary() {
    var e = env(), k = kind(e), S = ES.core.pwa.state();
    var t = k === 'installed' ? 'Installed. It opens and plays without internet.'
      : k === 'inapp' ? 'Open Earshot in your browser first; there it can be installed.'
      : k === 'file' ? (e.test ? 'This test page cannot be installed; the released Earshot can.' : 'This file already works without internet; the web version can be installed.')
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
    ES.hooks.on('app:ready', function () { if (standalone()) keep(); offer(); ES.core.pwa.renderNotes(); });
    ES.hooks.on('session:done', offer);                     // its results screen follows at once and shows it
  }

  ES.core.install = { KEY: KEY, MIN_SESSIONS: MIN_SESSIONS, SITE: SITE, ios: ios, phone: phone, onSite: onSite, kind: kind, mayOffer: mayOffer,
    env: env, standalone: standalone, sessions: sessions, freshIos: freshIos, install: install, summary: summary, reportLine: reportLine,
    state: function () { return { event: !!T.event, accepted: T.accepted, done: T.done, kept: T.kept, offered: offered() }; } };
})(window.ES, window);
