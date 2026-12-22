/* Boot (loaded last): store → theme → router → the Chimera pop-up on open. Lasting banners show when progress
   is not being saved (blocked storage, a full disk, a newer version's record). */
(function (ES, win) {
  'use strict';
  var doc = win.document, refreshT = null, darkQ = null;
  try { darkQ = win.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { darkQ = null; }

  function applyTheme() {
    var t = 'system', dark;
    try { t = (ES.core.store.peek('profile').settings || {}).theme || 'system'; } catch (e) { t = 'system'; }
    if (t === 'light' || t === 'dark') doc.documentElement.setAttribute('data-theme', t);
    else doc.documentElement.removeAttribute('data-theme');
    var meta = doc.querySelector('meta[name="theme-color"]:not([media])');
    // the bar around the page (the phone's status bar in the installed app) follows the theme on screen
    dark = t === 'dark' || (t !== 'light' && !!darkQ && darkQ.matches);
    if (meta) meta.setAttribute('content', dark ? '#111317' : '#FAFAF7');
  }
  if (darkQ && typeof darkQ.addEventListener === 'function') darkQ.addEventListener('change', function () { if (ES.app && ES.app.booted) applyTheme(); });
  var MIGRATE = 'Part of your progress could not be updated by this version. It is kept as it was and not saved here; export a backup in Settings.';
  function storageBanner(st) {
    st = st || ES.core.store.status();
    var B = ES.ui.banner;
    B('storage', null);
    if (st.readOnly) B('storage', { kind: 'warn', text: 'A newer version of Earshot saved your record. This tab is read-only: changes here are not saved.' });
    else if (st.mode === 'memory') B('storage', { kind: 'warn', text: 'Progress is not saved in this view: storage is blocked here. Export a backup in Settings to keep it.', action: { label: 'Settings', go: 'settings' } });
    // fix3-core (RV11-code L7): a record this version could not bring up to date is kept as it was and not saved
    else if (st.lastError === 'migrate') B('storage', { kind: 'warn', text: MIGRATE, action: { label: 'Settings', go: 'settings' } });
    else if (!st.saved && st.lastError === 'quota') B('storage', { kind: 'warn', text: 'Not saved: storage is full. Export a backup in Settings, then free some space.', action: { label: 'Settings', go: 'settings' } });
    else if (!st.saved && st.lastError) B('storage', { kind: 'warn', text: 'Not saved: the last write failed. Your session continues in memory.' });
    else if (st.nearFull) B('storage', { kind: 'info', text: 'Storage is nearly full. Export a backup soon.', action: { label: 'Settings', go: 'settings' } });
  }
  function onRemote(ev) {
    if (!ev || ev.source === 'local') return;
    if (ev.key === 'profile' || ev.key === '*') applyTheme();
    if (ES.ui.inSet || ES.ui.sheetOpen()) return;
    var cur = ES.core.router.current();
    if (!cur || ['home', 'settings', 'about'].indexOf(cur.name) < 0) return;
    if (refreshT) clearTimeout(refreshT);
    refreshT = setTimeout(function () { refreshT = null; if (!ES.ui.inSet && !ES.ui.sheetOpen()) ES.core.router.refresh(); }, 250);
  }

  /** fixT12 (FRESH-12b H1, M1): on first launch "Start listening" starts listening. The first set's how-to opens at
      once, with no stop on Home. The welcome resolves inside the tap, so the sound can still unlock. Nothing happens
      when another screen, a sheet or a restored session is already there. */
  function firstStart() {
    try {
      var cur = ES.core.router.current(), S = ES.ui.session;
      if (!cur || cur.name !== 'home' || !S || typeof S.start !== 'function' || S.active() || ES.ui.sheetOpen()) return;
      if (ES.ui.sound && typeof ES.ui.sound.unlock === 'function') ES.ui.sound.unlock();
      S.start();
    } catch (e) { if (win.console) console.error('[first start]', e); }
  }

  function boot() {
    if (ES.app && ES.app.booted) return;
    ES.app.booted = true;
    var app = doc.getElementById('app');
    ES.core.clock.attach(doc);
    ES.core.router.attach(app, doc);
    ES.hooks.on('store:status', storageBanner);
    ES.hooks.on('store:changed', onRemote);
    ES.core.store.init().then(function () {
      applyTheme();
      storageBanner();
      var boot = doc.getElementById('boot');
      if (boot && boot.parentNode) boot.parentNode.removeChild(boot);
      doc.documentElement.classList.add('ready');
      ES.core.router.on('*', function (r) { ES.core.playtest.screen(r.name); });
      if (ES.core.playtest.enabled()) ES.core.playtest.mountFloating();
      // a session stored before a reload is rebuilt first, so Home offers "Resume session" (RV M11)
      try { if (ES.ui.session && typeof ES.ui.session.restore === 'function') ES.ui.session.restore(); } catch (e) { if (win.console) console.error('[restore]', e); }
      ES.core.router.start('home');
      var full = !ES.core.store.peek('profile').welcomeSeen;
      ES.core.chimera.welcome(full).then(function (v) {
        if (full) ES.core.store.update('profile', function (r) { r.welcomeSeen = Date.now(); });
        if (full && v === 'start') firstStart();
        if (full && v === 'move') ES.core.router.go('install');
      });
      ES.hooks.emit('app:ready', { mode: ES.core.store.status().mode });
    }).catch(function (e) {
      if (win.console) console.error('[boot]', e);
      if (app) app.textContent = 'Earshot could not start. Reload the page to try again.';
    });
  }

  ES.app = ES.app || {};
  ES.app.applyTheme = applyTheme;
  ES.app.boot = boot;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.ES, window);
