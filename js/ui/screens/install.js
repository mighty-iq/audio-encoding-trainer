/* Screen 'install' — Settings › Earshot as an app (1.2.1): how to put Earshot on the home screen in this browser (its
   own Install button where it offers one, the steps for iPhone and iPad), how progress moves on an iPhone, what is
   saved for use without internet, and new versions. What it says follows ES.core.install.kind and ES.core.pwa.state();
   the hook 'pwa' says that one of them changed. Sources: docs/research/v1.2/R21-install-on-phone.md. MIT licence. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, cur = null;
  function I() { return ES.core.install; }
  function P() { return ES.core.pwa; }
  function para(text, cls) { return U.el('p', cls ? { class: cls } : null, text); }
  function steps(items) { return U.el('ol', { class: 'steps app-steps' }, items.map(function (x) { return U.el('li', null, x); })); }
  function b(text) { return U.el('b', null, text); }
  function shareIcon() {
    return U.svg('svg', { class: 'ico-share', viewBox: '0 0 24 24', role: 'img', 'aria-label': 'a square with an arrow pointing up' }, [
      U.svg('path', { d: 'M12 14V3M8 7l4-4 4 4M8 10H5v11h14V10h-3' })]);
  }
  /** The address of this page on the web (this copy's own, else the released one's): ?app leads back here, also through
      an older version (js/core/router.js). */
  function address() {
    var e = I().env();
    if (I().onSite(e)) { try { return win.location.origin + win.location.pathname.replace(/index\.html$/, '') + '?app'; } catch (x) { /* below */ } }
    return I().SITE + '?app';
  }
  function addressRow() {
    var a = address();
    return U.el('div', { class: 'row app-address' }, [
      U.el('a', { href: a, target: '_blank', rel: 'noopener noreferrer', class: 'mono', 'data-app-address': '' }, a.replace(/^https?:\/\//, '')),
      ES.ui.button('Copy the address', { small: true, attrs: { 'data-copy-address': '' }, onClick: function () { ES.ui.copyText(a, { title: 'Earshot’s address', toast: 'Address copied' }); } })]);
  }

  // ---- Install ----
  function installPart(e, k) {
    var ph = I().phone(e), st = I().state();
    if (k === 'installed') {
      return [para(I().standalone() ? 'You are using the installed app.'
        : 'Earshot is installed. Open it from your ' + (ph ? 'home screen' : 'apps') + ': your progress is already there.')];
    }
    if (k === 'prompt') {
      return [para(ph ? 'Put Earshot on your home screen. It opens full screen, and your progress comes along.'
        : 'Earshot gets an icon and a window of its own, and your progress comes along.'),
        ES.ui.button('Install Earshot', { kind: 'primary', wide: true, attrs: { 'data-install': '' }, onClick: function () { I().install(); } })].concat(ph ? [] : phoneToo());
    }
    if (st.accepted) return [para('Earshot is being added. Its icon appears in a moment.')];
    if (k === 'ios') {
      return [steps([
        ['Tap ', shareIcon(), ' ', b('Share'), '. If you don’t see it, open the page menu beside the address first.'],
        ['Scroll down and tap ', b('Add to Home Screen'), '. Not in the list? Tap Edit Actions at its end.'],
        ['If you see ', b('Open as Web App'), ', leave it on. Then tap ', b('Add'), '.'],
        'Open Earshot from your home screen once while you are online and give it a minute: it saves itself for use without internet.']),
        para('If your browser has no Add to Home Screen, open this page in Safari:', 'hint'), addressRow()];
    }
    if (k === 'inapp') {
      return [para('You are inside ' + e.app + '. Its browser cannot install apps, and it may lose your progress. Open Earshot in your own browser (menu → Open in browser), then come back to this page there.'), addressRow()];
    }
    if (k === 'file') {
      return [para(e.test ? 'This is a test page, so it cannot be installed. The released Earshot can: open its address in your phone’s browser.'
        : (e.protocol === 'file:' ? 'This copy is a single file and already works without internet.' : 'This copy is a single file, opened from the web: downloaded, it works without internet.') +
          ' The web version installs as an app: open its address in your phone’s browser.'), addressRow()];
    }
    if (I().macSafari(e)) {
      return [steps([
        ['In the menu bar choose ', b('File › Add to Dock'), ', or press Share in Safari’s toolbar and choose ', b('Add to Dock'), '.'],
        ['Press ', b('Add'), '.'],
        'Open Earshot from the Dock once while you are online and give it a minute: it saves itself for use without internet.']),
        para('This needs macOS 14 or later. On an older Mac, Earshot plays the same on this page.', 'hint'),
        para('Already added? Open it from the Dock.', 'hint')].concat(phoneToo());
    }
    return (ph ? [para(['Open your browser’s menu (the three dots) and choose ', b('Install app'), ', ', b('Install'), ' or ', b('Add to Home screen'), ', whichever it has (in Edge: Add to phone).' +
        (I().menuOnly(e) ? '' : ' When the browser offers it by itself, an Install button appears here.')])]
      : [para('When your browser offers it, an Install button appears here; Chrome and Edge also have one at the end of the address bar. A browser that cannot install web apps plays the same Earshot on this page.')])
      .concat([para('Already installed? Open it from your ' + (ph ? 'home screen.' : 'apps.'), 'hint')], ph ? [] : phoneToo());
  }
  function phoneToo() { return [para('To have it on your phone, open this address in the phone’s browser:', 'app-phone'), addressRow()]; }

  // ---- iPhone, iPad and Safari on a Mac: the app has a record of its own ----
  function movePart(e, k) {
    var mac = I().macSafari(e);
    if (!I().ownRecord(e) || (k !== 'ios' && k !== 'installed' && !mac) || (mac && k !== 'menu' && k !== 'installed')) return null;
    var D = ES.ui.settingsData, own = 'Voices you recorded yourself do not move.';
    if (k === 'installed') {
      return [para('This app keeps its own progress, apart from Safari and other browsers. To bring over what you did there:'), steps([
        ['Open Earshot in ' + (mac ? 'Safari' : 'the browser you used before (Safari, for most)') + ': ', b('Settings › Your data › Export backup'), '. Save the file or copy the text.'],
        ['Come back here and import it.', U.el('span', { class: 'app-act' }, ES.ui.button('Import backup', { small: true, attrs: { 'data-app-import': '' }, onClick: function () { D.importBackup(); } }))]]),
        para('The backup is added to what is already here. Where you trained the same thing in both, your newer levels count once there is half as much practice behind them; until then the older ones do. ' + own, 'hint')];
    }
    var safari = !/\b(?:CriOS|FxiOS|EdgiOS|OPiOS|OPT|DuckDuckGo)\b/.test(e.ua || ''), some = I().carries();
    return [para((mac ? 'In the Dock' : 'On iPhone and iPad') + ' the app keeps its own progress, apart from the browser. ' + (some ? 'Yours stays here until you carry it over:' : 'You have none to move yet, so add the app now and train there.')),
      some && ES.ui.session && ES.ui.session.active() ? para('You have a session open. Finish it first: a backup carries what is done, not a set in the middle.') : null,
      some ? steps([
        ['Export a backup here. Save the file or copy its text.', U.el('span', { class: 'app-act' }, ES.ui.button('Export backup', { small: true, attrs: { 'data-app-export': '' }, onClick: function () { D.exportBackup(); } }))],
        mac ? 'Add Earshot to the Dock (the steps are below) and open it from there.' : 'Add Earshot to your home screen (the steps are below) and open it from there.',
        ['In the app: ', b('Settings › Your data › Import backup'), '. Choose the file or paste the text.']]) : null,
      some ? para(own, 'hint') : null,
      safari && !mac ? para('Worth doing: Safari can delete what a website saved after 7 days without a visit. Apps on the home screen are exempt.', 'hint') : null];
  }

  // ---- Without internet ----
  function mbLeft(names) {
    var T = ES.data && ES.data.packs, sum = 0;
    if (!T) return 0;
    Object.keys(T).forEach(function (n) { if (T[n] && names.indexOf(T[n].file) >= 0) sum += +T[n].fileBytes || 0; });
    return Math.max(1, Math.round(sum / 1e6));
  }
  function offlinePart() {
    var S = P().state(), left = S.missing ? S.missing.length : null;
    if (S.reason && S.reason !== 'ok') return { line: 'This browser window cannot save Earshot for use without internet. Private windows often cannot.' };
    if (S.error || (S.broken && !S.saved)) return { line: 'Earshot could not save itself just now. It tries again on your next visit.' };
    if (!S.saved) return { line: 'Earshot is saving itself on this device. This happens once, in the background.' };
    // "plays" only once every sound is here: a set may need any of the packs (RV121b claims M1)
    if (left === 0) return { line: 'Earshot opens and plays without internet. Every sound is saved on this device.' };
    var head = 'Earshot opens without internet. ', until = 'Until all are saved, some sets need a connection.';
    if (left === null) return { line: head };
    var have = (S.lazy - left) + ' of ' + S.lazy;
    if (S.filling || S.wantFill) return { line: head + 'Saving its sounds: ' + have + ' packs. ' + until };
    var mb = mbLeft(S.missing);
    return { line: head + 'Sound packs saved: ' + have + '. The rest, ' + mb + ' MB, ' + (S.filled && S.filled.failed ? 'could not be had just now. '
      : P().fillsSoon() ? 'follows by itself in a moment. ' : 'follows by itself after a session. ') + until,
      act: ['Save the rest now', 'data-save-all', function () { P().fill('asked'); }] };
  }

  // ---- New versions ----
  function versionPart() {
    var S = P().state(), have = 'You have version ' + ES.VERSION + '. ';
    if (S.waiting) {
      return P().between() ? { line: have + 'A new version is ready.', act: ['Update now', 'data-app-update', function () { P().applyUpdate(); }] }
        : { line: have + 'A new version is ready. It starts when your session is finished and you open Earshot again.' };
    }
    if (S.loading && S.saved) return { line: have + 'A new version is downloading.' };
    if (cur.check === 'busy') return { line: have + 'Looking for a newer one…' };
    if (S.broken && S.saved) return { line: have + 'A new one could not be downloaded just now; Earshot tries again later.' };
    return { line: have + (cur.check === 'newest' ? 'It is the newest.' : cur.check === 'failed' ? 'Could not look for a newer one just now. Are you online?' : ''),
      act: P().state().registered ? ['Check for a new version', 'data-app-check', check] : null };
  }
  function check() {
    var me = cur;
    me.check = 'busy'; paint();
    P().update().then(function (ok) {
      // the browser has the answer; a found version announces itself within the same moment
      setTimeout(function () { if (cur === me) { me.check = ok ? 'newest' : 'failed'; paint(); } }, 400);
    });
  }

  /** Redraw one part only when it says something else, so nothing under a finger or a screen reader moves for nothing. */
  function put(slot, key, kids, line) {
    if (!slot || slot._key === key) return;
    var had = slot.contains(win.document.activeElement) && slot._key !== undefined;
    slot._key = key;
    U.clear(slot);
    kids.filter(Boolean).forEach(function (x) { slot.appendChild(x); });
    // the keyboard stays where it was: on the button's successor, else on the line that says what happens (RV121 M5)
    if (had) { var f = slot.querySelector('button,a[href]') || line || slot; if (f === line || f === slot) f.setAttribute('tabindex', '-1'); U.focus(f); }
  }
  function live(slot, part) {
    if (!slot) return;
    if (slot.line.textContent !== part.line) slot.line.textContent = part.line;
    put(slot.act, part.act ? part.act[0] : '', part.act ? [ES.ui.button(part.act[0], { small: true, attrs: (function () { var o = {}; o[part.act[1]] = ''; return o; })(), onClick: part.act[2] })] : [], slot.line);
  }
  function paint() {
    if (!cur) return;
    var e = I().env(), k = I().kind(e), st = I().state();
    put(cur.install, k + '|' + st.accepted, installPart(e, k));
    live(cur.offline, cur.offline && offlinePart());
    live(cur.version, cur.version && versionPart());
    // while the worker saves sounds, its count is asked for again
    var filling = !!cur.offline && !!P().state().filling;
    if (filling && !cur.poll) cur.poll = win.setInterval(function () { P().ask(); }, 1500);
    if (!filling && cur.poll) { win.clearInterval(cur.poll); cur.poll = null; }
  }
  function section(id, title, kids) { return ES.ui.settingsParts.section(title, kids, id); }
  function liveSlot(name) {
    var o = { line: U.el('p', { role: 'status', 'data-app-line': name }), act: U.el('div', { class: 'row-buttons' }) };
    o.el = [o.line, o.act];
    return o;
  }
  function mount(root) {
    var e = I().env(), k = I().kind(e), web = (I().onSite(e) && k !== 'inapp') || k === 'installed', move = movePart(e, k);
    // an iPhone player with something to move starts with the backup, and the installed app with bringing it in
    var first = !!move && (k === 'installed' || I().carries());
    cur = { check: null, poll: null, install: U.el('div', { 'data-app-install': k }), offline: web ? liveSlot('offline') : null, version: web ? liveSlot('version') : null };
    root.appendChild(U.el('div', { class: 'wrap narrow app-page' }, [
      ES.ui.w.header({ back: true, title: 'App', settings: false }),
      U.el('h1', { class: 'h-mid' }, 'Earshot as an app'),
      para(I().phone(e) ? 'The same Earshot, opened from your home screen: full screen, and without internet.' : 'The same Earshot in a window of its own, and without internet.', 'lead'),
      first ? section('app-move', 'Your progress', move) : null,
      section('app-install', 'Install', [cur.install]),
      move && !first ? section('app-move', 'Your progress', move) : null,
      web ? section('app-offline', 'Without internet', cur.offline.el) : null,
      web ? section('app-version', 'New versions', [para('New versions download by themselves and start the next time you open Earshot. They never interrupt a session.')].concat(cur.version.el)) : null,
      ES.ui.w.footer()
    ]));
    paint();
    I().seen();                                             // an offer that was waiting for its moment has said it all now
    P().ask();
    cur.off = ES.hooks.on('pwa', paint);
  }
  function unmount() {
    if (!cur) return;
    if (cur.off) cur.off();
    if (cur.poll) win.clearInterval(cur.poll);
    cur = null;
  }

  if (!ES.ui.screens.install) ES.ui.screens.install = { mount: mount, unmount: unmount };
})(window.ES, window);
