/* ES.core.backkey — the phone's Back (and the browser's) goes one step up inside the app (1.2.1).
   Screens live in memory (js/core/router.js), so without this Back would close an installed app from any screen. The
   history holds the entry the page was opened with (index 0) and, while Back has something to do here (a screen other
   than Home, or an open sheet), an entry above it. Back takes that entry, and then: an open sheet closes; a set or a
   running Lab check-in opens its pause sheet (screen.onBack); any other screen goes back as its own ‹ Back does. On
   Home with nothing open there is no entry above, so one Back leaves.
   Every entry carries its index in history.state ({earshot: n}); an entry without one is a #link somebody followed or
   typed, which the router's hashchange opens. Top-level pages only: in a preview frame the entries would belong to the
   page around it. Browsers let a page add entries only so often and some previews refuse: then Back leaves, as before.
   MIT licence. */
(function (ES, win) {
  'use strict';
  var doc = win.document, on = false, at = 0, stepping = false, timer = null, due = null;

  function idx(state) { return state && typeof state.earshot === 'number' ? state.earshot : null; }
  function stamp(n) { try { win.history.replaceState({ earshot: n }, '', win.location.href); } catch (e) { /* refused */ } }
  function mirror() { if (ES.core.router.mirror) ES.core.router.mirror(); }
  /** Has Back something to do inside the app? (The welcome over Home is not one: there Back leaves.) */
  function wants() {
    var cur = ES.core.router.current();
    if (cur && cur.name !== 'home') return true;
    return !!(ES.ui.sheetOpen && ES.ui.sheetOpen()) && !doc.querySelector('.sheet-chimera');
  }
  /** One entry above the first while Back has something to do here, none otherwise. */
  function sync() {
    due = null;
    if (!on || stepping) return;
    var need = wants();
    if (need && at === 0) {
      try { win.history.pushState({ earshot: 1 }, '', win.location.href); at = 1; } catch (e) { /* refused: Back leaves */ }
    } else if (!need && at > 0) {
      stepping = true;
      timer = win.setTimeout(settle, 1000);            // a step that never arrives must not swallow a later Back
      try { win.history.go(-at); } catch (e) { settle(); }
    }
  }
  function settle() {
    var n = null;
    try { n = idx(win.history.state); } catch (e) { n = null; }
    win.clearTimeout(timer);
    stepping = false;
    if (n !== null) at = n;
    soon();
  }
  // several changes in one tap (a sheet closes, another opens, a screen follows) make one step
  function soon() { if (on && !due) due = win.setTimeout(sync, 0); }

  function step() {
    if (ES.ui.sheetOpen && ES.ui.sheetOpen()) { ES.ui.backSheet(); return; }
    var cur = ES.core.router.current(), scr = cur && ES.ui.screens[cur.name];
    if (scr && typeof scr.onBack === 'function' && scr.onBack()) return;
    if (cur && cur.name !== 'home') ES.core.router.back();
  }
  function onPop(e) {
    var n = idx(e && e.state);
    if (n === null) { at++; stamp(at); return; }       // a new entry: a followed or typed #link
    var back = n < at && !stepping;
    at = n;
    if (stepping) { stepping = false; win.clearTimeout(timer); }
    if (back) step();
    mirror();                                          // before the browser's hashchange: the address names this screen
    soon();
  }

  function start() {
    if (on || !doc || !win.history || typeof win.history.pushState !== 'function') return;
    try { if (win.top !== win.self) return; } catch (e) { return; }
    var n = null;
    try { n = idx(win.history.state); } catch (e) { return; }
    at = n === null ? 0 : n;                           // a reload keeps the entries it had
    if (n === null) stamp(0);
    try { win.history.scrollRestoration = 'manual'; } catch (e) { /* the router scrolls to the top of each screen */ }
    on = true;
    win.addEventListener('popstate', onPop);
    ES.hooks.on('route', soon);
    ES.hooks.on('sheet', soon);
    soon();
  }

  ES.core.backkey = { start: start, state: function () { return { on: on, at: at, stepping: stepping }; }, wants: wants };
  ES.hooks.on('app:ready', start);
})(window.ES, window);
