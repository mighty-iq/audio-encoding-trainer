/* ES.ui.packGate — "Loading sounds…" before a set or a tutorial (PLAN-v1.1 D1; brief m4-ui task 1).
   On Pages and in the multi-file build, index.html carries the packs staged 'first' and the others arrive when a set
   needs them: the gate asks the engine which packs the set's exercise reads in the player's pack phase
   (ES.engine.packsNeeded; a set planned for a new player's first day reads only 'first' packs), loads the missing
   ones through ES.core.loader, then decodes the recorded beds the set will most likely play first
   (ES.engine.bedsNeeded → ES.audio.assets.preload; a bed's first decode costs 110–160 ms on a slow phone). It runs
   before the trial view mounts, so never during a stimulus; nothing shows when nothing is missing (a first day, the
   single file, packs already loaded), and the card appears only if loading takes longer than SHOW_MS.
   - needed(what) → pack names the set or exercise reads (loaded or not); missing(what) → those not loaded yet.
     what: a session set ({exId, plan:{packs:'first'|'all', clipPacks}}), an exercise id, 'lab', or a list of them.
     RV11-code H1: a set never waits for a pack between trials. needed() is the exercise's packsNeeded in the set's
     phase ('all' → every pack its own material reads) joined with a fixed-item set's clipPacks (the Daily minute,
     weekly stops and yardsticks: js/game names the exact packs of their trials); a fixed-item set without that list
     gets the packs of its trials (plan.make). Incidental draws follow what is loaded (ES.engine.packs).
   - run(host, what, opts) → {done: Promise<{ok, failed, waited}>, abort()}; opts: {name (shown), onSkip (adds
     "Skip this set" after a failure), onPresent (1.3 C-13: after a failure, "Play with the sounds that are here" for a
     training set whose exercise has something to play in the packs already loaded, playable(what))}. A failure says so and offers Try again; done resolves only when every pack
     is in (or with skipped:true after Skip, present:true after "Play with …").
   - prefetch(what) → Promise: loads quietly (between sets, for the next one); warm(what): decodes its likely beds. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var SHOW_MS = 250;

  function E() { return ES.engine || {}; }
  function L() { return ES.core.loader; }
  /** [exercise ids], the pack phase a session set was planned in ('first' | null | undefined = the player's), and the
      exact packs of fixed-item sets (clip). */
  function parse(what) {
    var list = Array.isArray(what) ? what : [what], ex = [], phase, clip = [];
    list.forEach(function (w) {
      if (!w) return;
      if (typeof w === 'string') { ex.push(w); return; }
      // 1.2 B-14 (RV11b-code L3b): a fixed-item set (the Daily minute, weekly stops, yardsticks, Wild Night stops with
      // clipPacks or make) needs exactly its own trials' packs, not its exercise's whole list (first-day beds for nothing)
      var own = w.plan && (Array.isArray(w.plan.clipPacks) || typeof w.plan.make === 'function');
      if (w.plan && w.plan.packs === 'present') return;                // it plays what is loaded, whatever that is (C-13)
      if (w.exId && !own) ex.push(w.exId);
      var p = w.plan && w.plan.packs;
      if (p === 'first') phase = 'first'; else if (p === 'all' && phase !== 'first') phase = null;
      fixedPacks(w).forEach(function (n) { if (clip.indexOf(n) < 0) clip.push(n); });
    });
    return { ex: ex.filter(function (x, i, a) { return a.indexOf(x) === i; }), phase: phase, clip: clip };
  }
  var made = typeof WeakMap === 'function' ? new WeakMap() : null;
  /** A fixed-item set's own packs: plan.clipPacks (js/game), else the packs of its trials (plan.make), once per set;
      names the pack table does not know are left out. */
  function fixedPacks(w) {
    var p = w.plan || {}, T = (ES.data && ES.data.packs) || {}, names = Array.isArray(p.clipPacks) ? p.clipPacks : null;
    if (!names && typeof p.make === 'function') {
      names = made && made.get(p);
      if (!names) {
        var P = E().packs, n = Math.min(64, Math.max(1, (w.n || p.trials) | 0)), specs = [];
        for (var i = 0; i < n && P && typeof P.packsOf === 'function'; i++) {
          try { var t = p.make(i); if (t) specs.push(t); } catch (e) { report(e); break; }
        }
        names = P && typeof P.packsOf === 'function' ? P.packsOf(specs) : [];
        if (made) made.set(p, names);
      }
    }
    return (names || []).filter(function (n) { return typeof n === 'string' && Object.prototype.hasOwnProperty.call(T, n); });
  }
  function needed(what) {
    var q = parse(what), fn = E().packsNeeded, out = [];
    if (!L() || (!q.ex.length && !q.clip.length)) return [];
    if (q.ex.length && typeof fn === 'function') {
      try { out = (fn(q.ex, q.phase === undefined ? {} : { phase: q.phase }) || []).slice(); } catch (e) { report(e); out = []; }
    }
    q.clip.forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); });
    return out.sort();
  }
  /** Clips per pack in the manifest (a table may name packs no clip uses, as test fixtures do: those are never waited for). */
  function clipCounts() {
    var c = ES.data && ES.data.manifest && ES.data.manifest.clips, out = {};
    if (!c) return null;
    for (var id in c) if (Object.prototype.hasOwnProperty.call(c, id) && c[id] && c[id].pack) out[c[id].pack] = (out[c[id].pack] || 0) + 1;
    return out;
  }
  function missing(what) {
    if (!L()) return [];
    var n = clipCounts();
    return L().missing(needed(what)).filter(function (name) { return !n || n[name] > 0; });
  }
  function beds(what) {
    var q = parse(what), fn = E().bedsNeeded;
    if (!q.ex.length || typeof fn !== 'function') return [];
    try { return fn(q.ex, q.phase === undefined ? {} : { phase: q.phase }) || []; } catch (e) { report(e); return []; }
  }
  /** Decode the beds the set will most likely play first, in the background (their packs are in by now). */
  function warm(what) {
    var A = ES.audio && ES.audio.assets, ids = beds(what);
    if (!ids.length || !A || typeof A.preload !== 'function') return Promise.resolve({ ok: [], failed: [] });
    var have = ids.filter(function (id) { var m = A.meta ? A.meta(id) : null; return !m || !m.pack || L().present(m.pack); });
    return Promise.resolve(A.preload(have)).catch(function (e) { report(e); return { ok: [], failed: have }; });
  }
  function prefetch(what) {
    var names = missing(what);
    return names.length ? L().ensure(names) : Promise.resolve({ ok: [], failed: [] });
  }
  // a pack that cannot be had is the network's state, not a bug: a warning in the console, an entry in the report
  function report(e, expected) {
    if (win.console) console[expected ? 'warn' : 'error']('[packs]', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'packs', msg: String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }
  function mb(bytes) { return (bytes / 1e6).toFixed(1); }

  /** C-13: can this set play with the packs that are loaded? Never a fixed set: it stays on the packs every build carries. */
  function playable(set) {
    var P = E().packs, p = set && set.plan;
    if (!p || !P || typeof P.canPlay !== 'function' || Array.isArray(p.clipPacks) || typeof p.make === 'function' || p.learn === false) return false;
    try { return !!P.canPlay(set.exId); } catch (e) { report(e); return false; }
  }

  function run(host, what, opts) {
    opts = opts || {};
    var aborted = false, shown = false, showT = null, resolveDone, waited = false, t0 = Date.now();
    var done = new Promise(function (r) { resolveDone = r; });
    var names = missing(what);
    if (!names.length) { warm(what); resolveDone({ ok: [], failed: [], waited: false }); return { done: done, abort: function () {} }; }
    var total = L().bytesOf(names);
    var text = U.el('p', { class: 'tut-text', role: 'status' }, 'Loading sounds…');
    var bar = U.el('span', { class: 'gate-fill' });
    var meter = U.el('div', { class: 'gate-meter', role: 'progressbar', 'aria-label': 'Sounds loaded', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, bar);
    var sizes = U.el('p', { class: 'tut-next', 'data-gate-size': '' }, total ? '0.0 of ' + mb(total) + ' MB' : '');
    var acts = U.el('div', { class: 'actions gate-actions' });
    var card = U.el('div', { class: 'tut-card card pack-gate', 'data-pack-gate': 'loading' }, [
      U.el('p', { class: 'eyebrow mono' }, opts.name ? 'Sounds for ' + opts.name : 'Sounds'), text, meter, sizes, acts]);
    function show() {
      if (shown || aborted) return;
      shown = true; waited = true;
      U.clear(host);
      host.appendChild(card);
    }
    /** What is in so far, of the packs this card waits for (a retry keeps what the first try brought). */
    function progress() {
      if (aborted) return;
      var have = L().bytesOf(names.filter(L().present)), f = total ? have / total : names.filter(L().present).length / names.length;
      bar.style.width = Math.round(100 * Math.max(0, Math.min(1, f))) + '%';
      meter.setAttribute('aria-valuenow', String(Math.round(100 * f)));
      if (total) sizes.textContent = mb(have) + ' of ' + mb(total) + ' MB';
    }
    function attempt() {
      card.setAttribute('data-pack-gate', 'loading');
      text.textContent = 'Loading sounds…';
      meter.hidden = false; sizes.hidden = false;
      progress();
      U.clear(acts);
      showT = setTimeout(show, SHOW_MS);
      L().ensure(missing(what), { onProgress: progress }).then(function (r) {
        if (aborted) return;
        if (r.failed.length) { r.failed.forEach(function (f) { report(new Error(f.error), true); }); fail(); return; }
        // the beds decode before the first sound when the card is up anyway; otherwise in the background
        var w = warm(what);
        (shown ? w : Promise.resolve()).then(function () { finish({ ok: names, failed: [], waited: waited, ms: Date.now() - t0 }); });
      });
    }
    function fail() {
      if (showT) { clearTimeout(showT); showT = null; }
      show();
      card.setAttribute('data-pack-gate', 'failed');
      var here = typeof opts.onPresent === 'function' && playable(what);
      text.textContent = here ? 'Some sounds could not be loaded. This set can play with the sounds that are already here: fewer voices and places, and it counts like any set.'
        : 'Some sounds could not be loaded. Check the connection, then try again.';
      meter.hidden = true; sizes.hidden = true;          // a full bar would say they had arrived
      U.clear(acts);
      if (typeof opts.onSkip === 'function') acts.appendChild(ES.ui.button(opts.skipLabel || 'Skip this set', { kind: 'secondary', attrs: { 'data-gate-skip': '' }, onClick: function () {
        finish({ ok: [], failed: names, waited: true, skipped: true }); opts.onSkip();
      } }));
      if (here) acts.appendChild(ES.ui.button('Play with these', { kind: 'primary', attrs: { 'data-gate-present': '' }, onClick: function () { opts.onPresent(); finish({ ok: [], failed: names, waited: true, present: true }); } }));
      acts.appendChild(ES.ui.button('Try again', { kind: here ? 'secondary' : 'primary', attrs: { 'data-gate-retry': '' }, onClick: attempt }));
    }
    function finish(r) {
      if (showT) { clearTimeout(showT); showT = null; }
      if (aborted) return;
      aborted = true;
      if (shown && card.parentNode === host) host.removeChild(card);
      resolveDone(r);
    }
    attempt();
    return { done: done, abort: function () { if (showT) clearTimeout(showT); aborted = true; resolveDone({ ok: [], failed: [], aborted: true }); } };
  }

  ES.ui.packGate = { needed: needed, missing: missing, beds: beds, warm: warm, prefetch: prefetch, playable: playable, run: run, SHOW_MS: SHOW_MS };
})(window.ES, window);
