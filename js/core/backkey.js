/* ES.core.backkey — the phone's Back (and the browser's) goes one step up inside the app (1.2.1; RV121 H1).
   Screens live in memory (js/core/router.js), so without this Back would close an installed app from any screen. The
   history holds the entry the page was opened with (index 0) and one entry above it for every step back there is: each
   screen between here and Home, and each open sheet. A Back takes the top entry and does its step: an open sheet
   closes; a set or a running Lab check-in opens its pause sheet (screen.onBack); any other screen goes back as its own
   ‹ Back does. On Home with nothing open there is nothing above the first entry, so one Back leaves.
   Browsers step over entries a page adds without a tap, and after a Back an earlier tap no longer counts (Chromium,
   docs/history_manipulation_intervention.md; one such entry makes them step over all of the page's). So entries are
   added only after a tap or a key (`credit`), all at once, and a screen where a Back does not lead up (a set: pause,
   go on, pause …) keeps a few spare ones (screen.spareBacks); the next tap fills them up again.
   Every entry carries its index in history.state ({earshot: n}); an entry without one is a #link somebody followed or
   typed, which the router's hashchange opens. Top-level pages only: in a preview frame the entries would belong to the
   page around it. Where a browser refuses entries, Back leaves, as before. MIT licence. */
(function (ES, win) {
  'use strict';
  var doc = win.document, on = false, started = false, at = 0, spot = null, credit = false, stepping = false, timer = null, due = null;
  // keys that browsers do not take for a tap: Escape, and a modifier on its own (Alt goes down before Alt+Left)
  var NO_TAP = /^(?:Escape|Alt|AltGraph|Control|Shift|Meta|OS|CapsLock|NumLock|ScrollLock|Fn|FnLock|Hyper|Super|Symbol|SymbolLock|Browser(?:Back|Forward)|GoBack|Dead|Process|Unidentified)$/;

  function idx(state) { return state && typeof state.earshot === 'number' ? state.earshot : null; }
  function stamp(n) { try { win.history.replaceState({ earshot: n }, '', win.location.href); } catch (e) { /* refused */ } }
  /** Where the current entry stands in the tab's history, or null in a browser that does not say. */
  function place() { try { var c = win.navigation && win.navigation.currentEntry; return c && c.index >= 0 ? c.index : null; } catch (e) { return null; } }
  function screen() { var cur = ES.core.router.current(); return (cur && ES.ui.screens[cur.name]) || {}; }
  /** Steps back there are from here: the screens above Home and the open sheets. The welcome over Home is not one: it
      opens by itself, before any tap, and there Back leaves. */
  function levels() {
    var n = ES.core.router.above(), sheets = ES.ui.sheetCount ? ES.ui.sheetCount() : 0;
    return n + (n === 0 && sheets === 1 && doc.querySelector('.sheet-chimera') ? 0 : sheets);
  }
  function sync() {
    due = null;
    if (!on || stepping) return;
    var need = levels(), most = need + (need ? screen().spareBacks | 0 : 0);
    if (at > most) {
      stepping = true;
      timer = win.setTimeout(settle, 1000);            // a step that never arrives must not swallow a later Back
      try { win.history.go(most - at); } catch (e) { settle(); }
    } else if (credit) {
      try { while (at < most) { win.history.pushState({ earshot: at + 1 }, '', win.location.href); at++; } } catch (e) { /* refused, or too often */ }
      spot = place();
    }
  }
  function settle() {
    var n = null;
    try { n = idx(win.history.state); } catch (e) { n = null; }
    win.clearTimeout(timer);
    stepping = false; spot = place();
    if (n !== null) at = n;
    soon();
  }
  // several changes in one tap (a sheet closes, another opens, a screen follows) make one step
  function soon() { if (on && !due) due = win.setTimeout(sync, 0); }
  /** What browsers count as a tap: a key, a mouse button going down, a finger or a pen going up. The browser's own Back
      by keyboard or mouse is none: entries added for it would make the browser step over all of them (RV121b code M2). */
  function tapped(e) {
    if (e.isTrusted === false) return;
    if (e.type === 'keydown' && (NO_TAP.test(e.key || '') || ((e.altKey || e.metaKey) && /^(?:Arrow(?:Left|Right)|\[|\])$/.test(e.key)))) return;
    if (/^pointer/.test(e.type) && ((e.type === 'pointerdown') !== (e.pointerType === 'mouse') || e.button > 2)) return;
    credit = true;
    soon();
  }

  function step() {
    if (ES.ui.sheetOpen && ES.ui.sheetOpen()) { ES.ui.backSheet(); return; }
    var cur = ES.core.router.current(), scr = screen();
    if (typeof scr.onBack === 'function' && scr.onBack()) return;
    if (cur && cur.name !== 'home') ES.core.router.back();
  }
  function onPop(e) {
    if (!on) return;                                   // the page is loading again (stop)
    var n = idx(e && e.state);
    if (n === null) {
      // a new entry on top: a followed or typed #link; or one below ours, which a version before 1.2.1 left: the new floor
      var now = place(), below = now !== null && spot !== null && now < spot;
      at = below ? 0 : at + 1;
      spot = now;
      stamp(at);
      return;
    }
    var back = n < at && !stepping;
    at = n; spot = place(); credit = false;
    if (stepping) { stepping = false; win.clearTimeout(timer); }
    if (back) step();                                  // one Back is one step, however many entries the browser skipped
    ES.core.router.mirror();                           // before the browser's hashchange: the address names this screen
    soon();
  }

  function start() {
    if (started || !doc || !win.history || typeof win.history.pushState !== 'function') return;
    try { if (win.top !== win.self) return; } catch (e) { return; }
    var n = null;
    try { n = idx(win.history.state); } catch (e) { return; }
    at = n === null ? 0 : n;                           // a reload keeps the entries it had
    if (n === null) stamp(0);
    spot = place();
    try { win.history.scrollRestoration = 'manual'; } catch (e) { /* the router scrolls to the top of each screen */ }
    on = started = true;
    win.addEventListener('popstate', onPop);
    ['pointerdown', 'pointerup', 'click', 'keydown'].forEach(function (t) { doc.addEventListener(t, tapped, true); });
    ES.hooks.on('route', soon);
    ES.hooks.on('sheet', soon);
    soon();
  }

  /** The page is about to load again (js/core/pwa.js): no more steps, they could call the reload off. resume(): it did
      not come to that. */
  function stop() { on = false; stepping = false; win.clearTimeout(due); win.clearTimeout(timer); due = null; }
  function resume() {
    if (on || !started) return;
    var n = null;
    try { n = idx(win.history.state); } catch (e) { n = null; }
    if (n !== null) at = n;
    on = true;
    soon();
  }

  ES.core.backkey = { start: start, stop: stop, resume: resume, levels: levels, state: function () { return { on: on, at: at, credit: credit, stepping: stepping }; } };
  ES.hooks.on('app:ready', start);
})(window.ES, window);
