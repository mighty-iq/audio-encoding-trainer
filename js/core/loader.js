/* ES.core.loader — sound packs on demand (PLAN-v1.1 D1; CONTRACTS-v1.1 §4; docs/dev/STIMULI.md, pack stages).
   On Pages and in the multi-file build index.html carries only the packs staged 'first' in data/packs.js (what a new
   player's first day plays, about 3.3 MB); the others arrive when a set needs them:
   - pack(name) → Promise<{name, ms, bytes, cached}>: injects `audio/pack-<name>.js` once as a classic script tag
     (works on GitHub Pages, from the service worker's cache, and from file:// in the multi-file build) and resolves
     when the script has set ES.packs[name]; a pack already present resolves at once. A failed load (network,
     timeout, a script without its pack) rejects, and a later call tries again.
   - ensure(names, {onProgress}) → Promise<{ok:[names], failed:[{name, error}]}>: every pack, in parallel; never
     rejects. onProgress({done, total, bytes, bytesTotal, name}) after each pack.
   - missing(names) → the names not loaded yet; present(name); fileOf(name); bytesOf(names); stats().
   - hooks: 'pack:start' {name} when a load begins, 'pack:loaded' {name, ms, bytes, cached}, 'pack:failed' {name, error}.
   The single offline file inlines every pack (tools/build-single.mjs sets ES_CONFIG.packsInline), so nothing here
   ever injects a script there: every pack is present, and a pack that is not rejects at once.
   ES.audio.assets waits for a clip's pack through pack() (js/audio/assets.js); the shell's "Loading sounds…" card
   (js/ui/packgate.js) calls ensure() before a set or a tutorial, never while a stimulus plays. MIT licence. */
(function (ES, win) {
  'use strict';
  var doc = win.document;
  var TIMEOUT_MS = 120000;                     // a stalled load gives up after this; a later call tries again
  var jobs = {};                               // name → pending Promise
  var st = { loads: 0, bytes: 0, ms: 0, failures: 0, last: null };

  function table() { return (ES.data && ES.data.packs) || {}; }
  function present(name) { return !!(ES.packs && ES.packs[name] && typeof ES.packs[name] === 'object'); }
  function inline() { return !!(ES.CONFIG && ES.CONFIG.packsInline); }
  /** 1.2 (tools/build-single.mjs --test --external): a test file's web-only packs load from their Pages paths beside it. */
  function external(name) { var x = ES.CONFIG && ES.CONFIG.packsExternal; return Array.isArray(x) && x.indexOf(name) >= 0; }
  function fileOf(name) {
    var p = table()[name];
    return p && typeof p.file === 'string' && /^audio\/pack-[a-z0-9_-]+\.js$/i.test(p.file) ? p.file : 'audio/pack-' + name + '.js';
  }
  function bytesOf(names) {
    return (names || []).reduce(function (a, n) { var p = table()[n]; return a + (p && +p.fileBytes > 0 ? +p.fileBytes : 0); }, 0);
  }
  function now() { return win.performance && win.performance.now ? win.performance.now() : Date.now(); }
  function valid(name) { return typeof name === 'string' && /^[a-z0-9_-]+$/i.test(name); }

  function inject(name) {
    return new Promise(function (resolve, reject) {
      var s = doc.createElement('script'), t0 = now(), timer = null, settled = false;
      function end(err) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        s.onload = s.onerror = null;
        if (s.parentNode) s.parentNode.removeChild(s);     // the code has run; the element is no longer needed
        if (err) { st.failures++; reject(err); return; }
        var ms = Math.round(now() - t0), bytes = bytesOf([name]);
        st.loads++; st.bytes += bytes; st.ms += ms; st.last = { name: name, ms: ms, bytes: bytes };
        resolve({ name: name, ms: ms, bytes: bytes, cached: false });
      }
      s.src = fileOf(name);
      s.async = true;
      s.setAttribute('data-pack', name);
      s.onload = function () { end(present(name) ? null : new Error('pack ' + name + ' loaded without its sounds')); };
      s.onerror = function () { end(new Error('pack ' + name + ' could not be loaded (' + fileOf(name) + ')')); };
      timer = setTimeout(function () { end(new Error('pack ' + name + ' took too long to load')); }, +(ES.CONFIG && ES.CONFIG.packTimeoutMs) > 0 ? +ES.CONFIG.packTimeoutMs : TIMEOUT_MS);
      (doc.head || doc.documentElement).appendChild(s);
    });
  }
  function pack(name) {
    if (!valid(name)) return Promise.reject(new Error('no pack named ' + name));
    if (present(name)) return Promise.resolve({ name: name, ms: 0, bytes: 0, cached: true });
    if (inline() && !external(name)) return Promise.reject(new Error('pack ' + name + ' is not in this file'));
    if (!jobs[name]) {
      ES.hooks.emit('pack:start', { name: name });      // a load begins (tests count loads that start inside a set)
      jobs[name] = inject(name).then(function (r) {
        delete jobs[name];
        ES.hooks.emit('pack:loaded', r);
        return r;
      }, function (err) {
        delete jobs[name];
        ES.hooks.emit('pack:failed', { name: name, error: String(err && err.message || err) });
        throw err;
      });
    }
    return jobs[name];
  }
  function missing(names) {
    var seen = {};
    return (names || []).filter(function (n) { if (!valid(n) || seen[n]) return false; seen[n] = 1; return !present(n); });
  }
  function ensure(names, opts) {
    opts = opts || {};
    var list = missing(names), total = list.length, bytesTotal = bytesOf(list), done = 0, bytes = 0, ok = [], failed = [];
    if (!total) return Promise.resolve({ ok: [], failed: [] });
    return Promise.all(list.map(function (n) {
      return pack(n).then(function () { ok.push(n); }, function (e) { failed.push({ name: n, error: String(e && e.message || e) }); })
        .then(function () {
          done++; bytes += bytesOf([n]);
          if (typeof opts.onProgress === 'function') { try { opts.onProgress({ done: done, total: total, bytes: bytes, bytesTotal: bytesTotal, name: n }); } catch (e) { /* a view that went away */ } }
        });
    })).then(function () { return { ok: ok, failed: failed }; });
  }
  function loaded() { return Object.keys(table()).filter(present); }
  function stats() { return { loads: st.loads, bytes: st.bytes, ms: st.ms, failures: st.failures, last: st.last, pending: Object.keys(jobs), loaded: loaded() }; }

  ES.core.loader = { pack: pack, ensure: ensure, missing: missing, present: present, loaded: loaded, fileOf: fileOf, bytesOf: bytesOf, inline: inline,
    stats: stats, TIMEOUT_MS: TIMEOUT_MS };
})(window.ES, window);
