/* ES.core.store — versioned records on this device only (CONTRACTS §3, §7).
   localStorage keys `earshot.v1.<key>` hold an envelope { rev, at, by, rec }; `rec.v` is the schema version.
   - Blocked storage (sandboxed preview, privacy mode) → memory mode; status().saved stays false (banner).
   - Storage full → the write fails, the record stays in memory, saved:false + lastError:'quota' until a later
     write succeeds; nearFull is raised early by a headroom probe and by our own size.
   - A record from a newer schema (or `earshot.v2.` keys) → read-only memory mode: this tab never writes.
   - Two tabs: before each write the stored text is compared with the last one this tab saw; if another tab
     wrote meanwhile, the records are merged field by field (store-schema.js rules), as are `storage` events
     that arrive while this tab holds unsaved changes.
   - Two tabs writing at once (1.2): localStorage is only eventually consistent between browser processes, so a
     tab can write from a view that still lacks another tab's newer write. Each envelope names the stored records
     it descends from (`pv`: "rev:by" ids, its parent first, at most PV_MAX); each tab keeps the stored texts it saw
     or wrote in the last HIST_MS (at least HIST_MIN, at most HIST_MAX), all of them in its own line. A record that
     descends from what the tab holds is adopted as before. A sibling (one that does not) is merged with the tab's
     record over the newest record both descend from, and the result is written, instead of being adopted whole
     (which lost a change); ties break the same way in every tab. An event for a record the tab has already taken
     in is ignored (a late event never rolls a tab back). Past SIB_MAX merge writes per record in SIB_WINDOW_MS (a
     guard against two tabs answering each other forever) the merged record waits SIB_DELAY_MS before it is
     written. A sibling whose line the tab does not know at all is adopted whole, as before 1.2.
   - hold()/release(): writes wait while a stimulus plays (CONTRACTS §0) and flush on release or page hide.
   - Older records are migrated when read (store-merge.js: 1.1's v2 learner, log and trials); a learner record is
     migrated with the log that belongs with it (this device's, or the backup's on import), so the log loads first.
   - A migration step that throws (RV11-code L7) leaves that record at its old version: in memory it is repaired to
     the current fields so the app runs, but it is never written back (the stored original stays for a later version
     to migrate), status() says so (saved:false, lastError:'migrate', migrate:[keys]) and the export carries it. An
     import whose migration throws is refused whole.
   - One storage budget (RV11-code M1): every record keeps within its share (store-merge.js caps), together about
     BUDGET_CHARS (2.2 M characters, under the 2.5 M a browser may allow); nearFull is raised past it. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util, SC = ES.core.storeSchema;
  var PREFIX = 'earshot.v1.';
  var KEYS = Object.keys(SC.SCHEMAS);
  var LOAD_ORDER = KEYS.filter(function (k) { return k === 'log'; }).concat(KEYS.filter(function (k) { return k !== 'log'; }));
  var EXPORT_KEYS = KEYS.filter(function (k) { return k !== 'playtest' && k !== 'session'; });
  var NEAR_FULL_CHARS = SC.BUDGET_CHARS || 2200000, PROBE_CHARS = 262144, MAX_IMPORT_CHARS = 40000000;
  var TAB = U.uid('tab');
  var HIST_MS = 3000, HIST_MIN = 2, HIST_MAX = 16, PV_MAX = 16, SIB_MAX = 16, SIB_WINDOW_MS = 5000, SIB_DELAY_MS = 1000;

  var ls = null, held = 0, inited = false, listening = false;
  var S, cache, baseRec, baseRaw, baseId, hist, sib, top, dirty, sizes, stuck, timers = {};
  function resetState() {
    Object.keys(timers).forEach(function (k) { try { win.clearTimeout(timers[k]); } catch (e) { /* ignore */ } });
    timers = {};
    S = { mode: 'memory', reason: 'init', readOnly: false, saved: true, lastError: null, bytes: 0, nearFull: false,
      newerVersion: false, corrupt: [] };
    cache = {}; baseRec = {}; baseRaw = {}; baseId = {}; hist = {}; sib = {}; top = {}; dirty = {}; sizes = {}; stuck = {};
  }
  function stuckKeys() { return Object.keys(stuck); }
  /** A record whose migration threw (L7): kept at its old version, repaired to the current fields in memory. */
  function holdOld(key, m) {
    var rec = SC.sanitizeRecord(key, m.rec);
    rec.v = m.failed.from;
    if (!stuck[key]) {
      stuck[key] = m.failed;
      if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'store', msg: 'migrate ' + key + ' v' + m.failed.from + ' → v' + m.failed.to + ': ' + m.failed.error });
    }
    S.saved = false; S.lastError = 'migrate';
    return rec;
  }
  /** saved/lastError after a write: a record kept at its old version keeps "not saved" up. */
  function settle() {
    S.saved = Object.keys(dirty).length === 0 && !stuckKeys().length;
    if (S.saved) S.lastError = null; else if (stuckKeys().length && (S.lastError === null || S.lastError === 'migrate')) S.lastError = 'migrate';
  }
  resetState();

  function isQuota(e) {
    return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  }
  function fresh(key) { return { rev: 0, at: 0, by: '', rec: SC.defaultRecord(key) }; }
  function entry(key) { if (!cache[key]) cache[key] = fresh(key); return cache[key]; }
  /** Defaults in memory; they are also the base for merges (every tab starts from the same defaults). */
  function freshen(key) { cache[key] = fresh(key); baseRaw[key] = null; baseId[key] = ''; baseRec[key] = U.copy(cache[key].rec); }
  function parseEnv(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    var o;
    try { o = JSON.parse(raw); } catch (e) { return null; }
    if (!U.isObj(o)) return null;
    if (U.isObj(o.rec)) return { rev: +o.rev || 0, at: +o.at || 0, by: String(o.by || ''), pv: ids(o.pv), rec: o.rec };
    if (has(o, 'v')) return { rev: 0, at: 0, by: '', pv: [], rec: o };   // a bare record (hand-made or older tool)
    return null;
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /** Which stored write an envelope is ("rev:by"); '' for a bare or never-written record. */
  function idOf(env) { return env && +env.rev > 0 && env.by ? env.rev + ':' + env.by : ''; }
  function ids(v) {
    return (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).filter(function (x) { return typeof x === 'string' && x.length > 0 && x.length < 80; }).slice(0, PV_MAX);
  }
  /** The ids a new write descends from: its parent first, then the rest of this tab's line, newest first. */
  function lineOf(key, parent) {
    var out = parent ? [parent] : [], h = hist[key] || [];
    for (var i = h.length - 1; i >= 0 && out.length < PV_MAX; i--) if (out.indexOf(h[i].id) < 0) out.push(h[i].id);
    return out;
  }
  /** Adopting a record that does not descend from this tab's current one: keep only the line it names. */
  function trimLine(key, pv) {
    hist[key] = (hist[key] || []).filter(function (x) { return pv.indexOf(x.id) >= 0; });
  }
  /** The stored texts this tab saw or wrote lately, per record: every one is in this tab's own line of records. A
      sibling comes within moments, so recent ones are enough (a burst of quick writes keeps them all); the texts are
      the strings already made for storage, so the newest costs nothing extra. */
  function remember(key, id, raw) {
    if (!id || typeof raw !== 'string') return;
    top[key] = Math.max(top[key] || 0, parseInt(id, 10) || 0);
    var now = Date.now(), h = (hist[key] || []).filter(function (x) { return x.id !== id; });
    h.push({ id: id, raw: raw, t: now });
    h = h.filter(function (x, i) { return i >= h.length - HIST_MIN || now - x.t < HIST_MS; });
    hist[key] = h.length > HIST_MAX ? h.slice(h.length - HIST_MAX) : h;
  }
  function knownRaw(key, id) {
    var h = id ? hist[key] || [] : [];
    for (var i = h.length - 1; i >= 0; i--) if (h[i].id === id) return h[i].raw;
    return null;
  }
  function known(key, env) { return knownRaw(key, idOf(env)) != null; }
  /** The next revision for a write of this tab: above every one it has seen or written, so that no two writes of
      one tab share an id (after adopting an older sibling, cache.rev can fall below this tab's own last write). */
  function nextRev(key, a, b) { return Math.max(a || 0, b || 0, top[key] || 0) + 1; }
  /** What this tab now holds as the stored record. */
  function seen(key, raw, env, rec) {
    baseRaw[key] = raw; baseRec[key] = U.copy(rec); baseId[key] = idOf(env);
    remember(key, baseId[key], raw);
  }
  /** The newest record in another tab's line that this tab also knows; null when none. */
  function commonId(key, env) {
    for (var i = 0; i < env.pv.length; i++) if (knownRaw(key, env.pv[i]) != null) return env.pv[i];
    return null;
  }
  /** The record both lines share, for a three-way merge (else the last one this tab saw, as before 1.2). */
  function baseFor(key, env) {
    var id = commonId(key, env);
    if (!id || id === baseId[key]) return baseRec[key];
    var raw = knownRaw(key, id), benv = raw != null ? parseEnv(raw) : null;
    if (!benv) return baseRec[key];
    var m = SC.migrate(key, benv.rec, mctx());
    return m.newer || m.failed ? baseRec[key] : SC.sanitizeRecord(key, m.rec);
  }
  /** Equal records, or equal but for the order inside lists (two tabs' merges may list the same entries apart). */
  function canon(x) {
    if (Array.isArray(x)) return '[' + x.map(canon).sort().join(',') + ']';
    if (U.isObj(x)) return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  function same(a, b) { return U.deepEqual(a, b) || canon(a) === canon(b); }
  /** True while merge writes of this record stay under SIB_MAX in SIB_WINDOW_MS. */
  function mergeBudget(key) {
    var now = Date.now(), list = (sib[key] || []).filter(function (t) { return now - t < SIB_WINDOW_MS; });
    list.push(now); sib[key] = list;
    if (list.length <= SIB_MAX) return true;
    if (list.length === SIB_MAX + 1 && ES._keepError) ES._keepError({ at: now, kind: 'store', msg: 'two tabs: ' + key + ' merged ' + SIB_MAX + ' times in ' + SIB_WINDOW_MS / 1000 + ' s; later merges wait ' + SIB_DELAY_MS + ' ms' });
    return false;
  }
  /** Write a waiting record a little later (it stays in memory, merged, and counts as not yet saved). */
  function later(key) {
    if (timers[key] || typeof win.setTimeout !== 'function') return;
    timers[key] = win.setTimeout(function () { delete timers[key]; if (dirty[key]) flush(key); }, SIB_DELAY_MS);
  }
  function emitStatus() { ES.hooks.emit('store:status', status()); }
  function changed(key, source) { ES.hooks.emit('store:changed', { key: key, source: source }); }
  /** Another tab's write was taken in while reading or saving, before its storage event came (which then has nothing new
      to say): announced a moment later, never in the middle of the read or the save (RV121b code N-1). */
  var untold = {};
  function took(key) {
    if (untold[key] || typeof win.setTimeout !== 'function') return;
    untold[key] = win.setTimeout(function () { delete untold[key]; changed(key, 'remote'); }, 0);
  }

  var newerRecs = {};
  /** What a migration needs besides the record: the learner's v1 → v2 step reads the log (this device's by default). */
  function mctx(logRec) {
    return { log: function () { return logRec !== undefined ? logRec : cache.log ? cache.log.rec : null; } };
  }
  function adopt(key, raw, env) {
    var m = SC.migrate(key, env.rec, mctx());
    if (m.newer) { newerRecs[key] = env; cache[key] = fresh(key); goNewer(); return false; }   // readers get v1 defaults
    var rec;
    if (m.failed) rec = holdOld(key, m);
    else { rec = SC.sanitizeRecord(key, m.rec); if (stuck[key]) { delete stuck[key]; settle(); } }
    cache[key] = { rev: env.rev, at: env.at, by: env.by, rec: rec };
    seen(key, raw, env, rec);
    return true;
  }
  /** A record another tab wrote, for a tab without unsaved changes: adopted whole when it descends from what this tab
      holds. A sibling (written from an older record, so it lacks something this tab holds) is merged with this tab's
      record over the newest record both descend from, and the result is written. */
  function receive(key, raw, env) {
    if (known(key, env)) return false;                            // taken in already (a late event): nothing new
    if (baseId[key] && env.pv.indexOf(baseId[key]) >= 0) return adopt(key, raw, env);     // it descends from ours
    var cur = cache[key];
    var sibling = !!cur && env.by !== TAB && !stuck[key] && commonId(key, env) !== null;
    if (!sibling) { trimLine(key, env.pv); return adopt(key, raw, env); }
    var tm = SC.migrate(key, env.rec, mctx());
    if (tm.newer || tm.failed) return adopt(key, raw, env);        // adopt's own handling: read-only, or kept at its version
    var trec = SC.sanitizeRecord(key, tm.rec);
    // a conflict (both changed one value since the shared record) goes the same way in every tab: merges that meet
    // again agree, so the tabs stop writing
    var merged = SC.mergeRecord(key, baseFor(key, env), cur.rec, trec, { oursNewer: true, stable: true });
    seen(key, raw, env, trec);
    if (same(merged, trec)) { cache[key] = { rev: env.rev, at: env.at, by: env.by, rec: trec }; return true; }
    cache[key] = { rev: nextRev(key, cur.rev, env.rev), at: Date.now(), by: TAB, rec: merged };
    dirty[key] = true;
    if (mergeBudget(key)) flush(key); else later(key);
    return true;
  }
  function load(key) {
    var raw = null;
    try { raw = ls.getItem(PREFIX + key); } catch (e) { raw = null; }
    if (raw == null) { freshen(key); return; }
    sizes[key] = (PREFIX.length + key.length + raw.length) * 2;
    var env = parseEnv(raw);
    if (!env) {
      S.corrupt.push(key);
      try { if (ls.getItem(PREFIX + key + '.corrupt') == null) ls.setItem(PREFIX + key + '.corrupt', raw); } catch (e) { /* full */ }
      freshen(key); baseRaw[key] = raw;
      return;
    }
    adopt(key, raw, env);
  }
  function scanNewer() {
    try {
      for (var i = 0; i < ls.length; i++) {
        var m = /^earshot\.v(\d+)\./.exec(ls.key(i) || '');
        if (m && +m[1] > 1) S.newerVersion = true;
      }
    } catch (e) { /* ignore */ }
  }
  function probeHeadroom() {
    var k = PREFIX + '$probe';
    try { ls.setItem(k, new Array(PROBE_CHARS + 1).join('x')); ls.removeItem(k); S.nearFull = S.bytes / 2 > NEAR_FULL_CHARS; }
    catch (e) { S.nearFull = true; try { ls.removeItem(k); } catch (e2) { /* ignore */ } }
  }
  function measure() {
    var b = 0;
    KEYS.forEach(function (k) { b += sizes[k] || 0; });
    S.bytes = b;
    if (b / 2 > NEAR_FULL_CHARS) S.nearFull = true;
  }
  function goNewer() {
    if (S.readOnly) return;
    S.newerVersion = true; S.readOnly = true; S.mode = 'memory'; S.reason = 'newer'; S.saved = false;
    emitStatus();
  }
  function resetAll(source) {
    KEYS.forEach(freshen);
    dirty = {}; sizes = {}; stuck = {}; hist = {}; sib = {}; top = {};
    changed('*', source);
  }

  /** Start the store. opts.storage injects a Storage-like object (tests); opts.force re-initialises. */
  function init(opts) {
    opts = opts || {};
    if (inited && !opts.force) return Promise.resolve({ mode: S.mode, reason: S.reason });
    inited = true; held = 0; ls = null;
    resetState();
    var cand = null;
    try {
      cand = has(opts, 'storage') ? opts.storage : win.localStorage;
      if (!cand) throw new Error('no storage');
      cand.getItem(PREFIX + '$t');
    } catch (e) { cand = null; S.reason = 'blocked'; }
    if (cand) {
      ls = cand; S.mode = 'persistent'; S.reason = 'ok';
      try { cand.setItem(PREFIX + '$t', '1'); cand.removeItem(PREFIX + '$t'); }
      catch (e) {
        if (isQuota(e)) { S.saved = false; S.lastError = 'quota'; S.nearFull = true; }
        else { ls = null; S.mode = 'memory'; S.reason = 'blocked'; }
      }
    }
    if (ls) {
      scanNewer();
      LOAD_ORDER.forEach(load);
      if (S.newerVersion) { S.readOnly = false; goNewer(); }
      measure();
      if (!S.readOnly && S.lastError !== 'quota') probeHeadroom();
    } else {
      KEYS.forEach(function (k) { cache[k] = fresh(k); });
      S.saved = false; S.lastError = 'blocked';
      measure();
    }
    listen();
    emitStatus();
    return Promise.resolve({ mode: S.mode, reason: S.reason });
  }
  function listen() {
    if (listening || !win || typeof win.addEventListener !== 'function') return;
    listening = true;
    win.addEventListener('storage', onStorage);
    win.addEventListener('pagehide', forceFlush);
    if (win.document && win.document.addEventListener) {
      win.document.addEventListener('visibilitychange', function () { if (win.document.hidden) forceFlush(); });
    }
  }

  function refresh(key) {
    if (!ls || S.readOnly || dirty[key]) return;
    var raw;
    try { raw = ls.getItem(PREFIX + key); } catch (e) { return; }
    if (raw === baseRaw[key]) return;
    if (raw == null) { freshen(key); return; }
    var env = parseEnv(raw);
    if (env && receive(key, raw, env)) took(key);
  }
  /** A deep copy of the record (defaults when missing). */
  function get(key) { refresh(key); return U.copy(entry(key).rec); }
  /** The live record without copying: read-only use. */
  function peek(key) { refresh(key); return entry(key).rec; }

  function flush(key) {
    if (!dirty[key]) return true;
    if (S.readOnly || !ls) { S.saved = false; return false; }
    if (stuck[key]) { S.saved = false; S.lastError = 'migrate'; return false; }   // L7: the stored original stays as it was
    if (held > 0) return false;
    var e = cache[key], raw, parent = baseId[key] || '';
    try { raw = ls.getItem(PREFIX + key); } catch (err) { raw = baseRaw[key]; }
    if (raw != null && raw !== baseRaw[key]) {          // another tab wrote since this tab last looked
      var theirs = parseEnv(raw);
      if (theirs && !known(key, theirs)) {
        var m = SC.migrate(key, theirs.rec, mctx());
        if (m.newer) { goNewer(); return false; }
        if (!m.failed) {                                 // a record another tab wrote that cannot be migrated: ours stands
          var trec = SC.sanitizeRecord(key, m.rec);
          var merged = SC.mergeRecord(key, baseFor(key, theirs), e.rec, trec, { oursNewer: true });
          e = cache[key] = { rev: nextRev(key, e.rev, theirs.rev), at: Date.now(), by: TAB, rec: merged };
          parent = idOf(theirs); remember(key, parent, raw);
          took(key);
        }
      }
    }
    e.pv = lineOf(key, parent);                          // the stored records this write descends from
    var out = JSON.stringify(e);
    try { ls.setItem(PREFIX + key, out); }
    catch (err) {
      var wasErr = S.lastError;
      S.saved = false; S.lastError = isQuota(err) ? 'quota' : 'write';
      if (isQuota(err)) S.nearFull = true;
      if (wasErr !== S.lastError) emitStatus();
      return false;
    }
    baseRaw[key] = out; baseRec[key] = JSON.parse(out).rec; delete dirty[key];      // the copy from the text just written
    baseId[key] = idOf(e); remember(key, baseId[key], out);
    sizes[key] = (PREFIX.length + key.length + out.length) * 2;
    var before = S.saved;
    settle();
    measure();
    if (before !== S.saved) emitStatus();
    return true;
  }
  function flushAll() { var ok = true; Object.keys(dirty).forEach(function (k) { ok = flush(k) && ok; }); return ok; }
  function forceFlush() { var h = held; held = 0; flushAll(); held = h; }

  /** Replace a record (repaired to its schema). Returns true when it reached persistent storage. joined: it holds what
      this device had already (an import), so the record's own rule for saving is not applied again. */
  function set(key, obj, joined) {
    if (!U.isObj(obj)) return false;
    var mg = SC.migrate(key, obj, mctx());                    // an older record given whole (tests, tools) is brought up to date
    var rec = mg.failed ? holdOld(key, mg) : SC.sanitizeRecord(key, mg.newer ? obj : mg.rec);
    var e = entry(key), sch = SC.SCHEMAS[key];
    // A record saved from a long-lived copy (the engine's learner) merges per record with what other tabs wrote.
    if (sch && typeof sch.onSet === 'function' && e.rev > 0 && joined !== true) rec = SC.sanitizeRecord(key, sch.onSet(e.rec, rec));
    if (stuck[key]) rec.v = stuck[key].from;                  // still the old version in memory, never written (L7)
    cache[key] = { rev: nextRev(key, e.rev), at: Date.now(), by: TAB, rec: rec };
    dirty[key] = true;
    var ok = flush(key);
    if (ok && Object.keys(dirty).length) flushAll();              // space came back: retry what failed before (status reports it)
    if (!ls || S.readOnly) {
      try { sizes[key] = JSON.stringify(cache[key]).length * 2; } catch (e) { /* ignore */ }
      measure();
    }
    changed(key, 'local');
    return ok;
  }
  /** fn(copy) may mutate the copy or return a new record. */
  function update(key, fn) {
    refresh(key);
    var rec = U.copy(entry(key).rec);
    var out = fn(rec);
    return set(key, out === undefined ? rec : out);
  }
  function hold() { held++; }
  function release() { if (held > 0) held--; if (held === 0) return flushAll(); return false; }

  var lastWipe = '';
  function wiped(stamp) { if (stamp === lastWipe) return true; lastWipe = stamp; return false; }   // one reset per wipe
  function onStorage(ev) {
    if (!ls || !ev) return;
    try { if (ev.storageArea && ev.storageArea !== ls) return; } catch (e) { /* ignore */ }
    var k = ev.key;
    if (k === null || k === undefined) { if (!S.readOnly) resetAll('remote'); return; }
    if (k.indexOf(PREFIX) !== 0) { var m = /^earshot\.v(\d+)\./.exec(k); if (m && +m[1] > 1) goNewer(); return; }
    var key = k.slice(PREFIX.length);
    // Delete everything in another tab: it sets and at once removes `$wipe`; either event is the signal (under load a
    // browser may hand over only the removal, which still carries the old value).
    if (key === '$wipe') { if ((ev.newValue || ev.oldValue) && !S.readOnly && !wiped(ev.newValue || ev.oldValue)) { resetAll('wipe'); S.corrupt = []; emitStatus(); } return; }
    if (!SC.SCHEMAS[key] || S.readOnly) return;
    var raw = ev.newValue;
    if (raw === baseRaw[key]) return;
    if (raw == null) {
      if (!dirty[key]) { freshen(key); changed(key, 'remote'); }
      return;
    }
    var theirs = parseEnv(raw);
    if (!theirs || known(key, theirs)) return;          // a late event for a record this tab has taken in already
    if (!dirty[key]) { if (receive(key, raw, theirs)) changed(key, 'remote'); return; }
    var mg = SC.migrate(key, theirs.rec, mctx());
    if (mg.newer) { goNewer(); return; }
    if (mg.failed) {                                     // their record cannot be migrated (L7): ours stands
      if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'store', msg: 'migrate ' + key + ' (another tab): ' + mg.failed.error });
      baseRaw[key] = raw; baseId[key] = idOf(theirs); flush(key);
      return;
    }
    var trec = SC.sanitizeRecord(key, mg.rec), e = cache[key];
    var merged = SC.mergeRecord(key, baseFor(key, theirs), e.rec, trec, { oursNewer: e.at >= theirs.at, stable: !!timers[key] });
    cache[key] = { rev: nextRev(key, e.rev, theirs.rev), at: Date.now(), by: TAB, rec: merged };
    seen(key, raw, theirs, trec);
    if (!timers[key]) flush(key);                        // a record held back by the loop guard waits for its timer
    changed(key, 'remote');
  }

  function status() {
    return { mode: S.mode, reason: S.reason, saved: S.saved, lastError: S.lastError, bytes: S.bytes,
      nearFull: S.nearFull, newerVersion: S.newerVersion, readOnly: S.readOnly, held: held > 0,
      corrupt: S.corrupt.slice(), pending: Object.keys(dirty), migrate: stuckKeys(), budget: NEAR_FULL_CHARS };
  }

  /** The whole record as one versioned object (no device facts; own-voice recordings never included). */
  function exportAll() {
    var records = {};
    EXPORT_KEYS.forEach(function (k) { records[k] = U.copy(entry(k).rec); });
    return { format: 'earshot-backup', fv: 1, app: 'Earshot', appVersion: ES.VERSION, exportedAt: U.isoUtc(), records: records };
  }
  function parseLoose(text) {
    var s = String(text).replace(/^﻿/, '').trim();
    try { return JSON.parse(s); } catch (e) { /* try the outermost braces */ }
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } }
    return null;
  }
  /** Merge a backup into this device's record (nothing here is deleted). Where both have trained the same thing, the
      side with the better footing leads (store-import.js). Accepts an object or JSON text. All or
      nothing (RV M9): a record from a newer version or with damaged contents (any wrong type or out-of-range value
      inside it) refuses the whole import and changes nothing. → { ok, imported:[keys], saved, error?, damaged?, keys? } */
  function importAll(input) {
    var fail = function (error, extra) { var r = { ok: false, error: error, imported: [], skipped: [], repaired: 0 }; if (extra) for (var k in extra) r[k] = extra[k]; return r; };
    var obj = input;
    if (typeof input === 'string') {
      if (input.length > MAX_IMPORT_CHARS) return fail('too-large');
      obj = parseLoose(input);
    }
    if (!U.isObj(obj)) return fail('not-a-backup');
    if (S.readOnly) return fail('read-only');
    var records = U.isObj(obj.records) ? obj.records : null;
    if (!records) {
      records = {};
      Object.keys(obj).forEach(function (k) {
        var name = k.indexOf(PREFIX) === 0 ? k.slice(PREFIX.length) : k;
        if (EXPORT_KEYS.indexOf(name) < 0) return;
        var v = obj[k];
        if (typeof v === 'string') { var env = parseEnv(v); v = env ? env.rec : parseLoose(v); }
        else if (U.isObj(v) && U.isObj(v.rec) && has(v, 'rev')) v = v.rec;
        records[name] = v;
      });
    }
    var plan = [], damaged = [], newer = [], failedM = [];
    // a 1.0 backup's learner is migrated with that backup's log (its training days), not with this device's
    var bLog = U.isObj(records.log) ? records.log : typeof records.log === 'string' ? parseLoose(records.log) : null;
    var bm = U.isObj(bLog) ? SC.migrate('log', bLog) : null, ictx = mctx(bm && !bm.newer ? bm.rec : null);
    EXPORT_KEYS.forEach(function (key) {
      if (!has(records, key)) return;
      var rec = records[key];
      if (typeof rec === 'string') rec = parseLoose(rec);
      if (!U.isObj(rec)) { damaged.push({ key: key, fixed: 0, dropped: 1 }); return; }
      var m = SC.migrate(key, rec, ictx);
      if (m.newer) { newer.push(key); return; }
      if (m.failed) { failedM.push(key); return; }          // L7: this version cannot bring it up to date
      var r = { fixed: 0, dropped: 0 };
      var clean = SC.sanitizeRecord(key, m.rec, r);
      if (r.fixed + r.dropped > 0) { damaged.push({ key: key, fixed: r.fixed, dropped: r.dropped }); return; }
      plan.push({ key: key, rec: clean });
    });
    if (newer.length) return fail('newer-version', { keys: newer });
    if (failedM.length) return fail('migrate', { keys: failedM });
    if (damaged.length) return fail('damaged', { damaged: damaged });
    if (!plan.length) return fail('not-a-backup');
    var saved = true;
    plan.forEach(function (x) {
      var here = entry(x.key).rec, merged;
      if (x.key === 'learner' && SC.mergeLearner) {
        // its rule for saving, which also joins two origins (store-import.js). Where both are equally new, the record that
        // has seen more answers stays, else this device's: an older backup of the same record changes nothing
        merged = (+x.rec.n || 0) > (+here.n || 0) ? SC.mergeLearner(here, x.rec) : SC.mergeLearner(x.rec, here);
        if (SC.SCHEMAS.learner.apart(here, x.rec)) merged.imp = Math.max(Date.now(), (+merged.imp || 0) + 1);
      } else merged = SC.mergeRecord(x.key, undefined, here, x.rec, { oursNewer: false });
      if (x.key === 'game' && SC.seasons) merged = SC.seasons(here, x.rec, merged);
      if (!set(x.key, merged, true)) saved = false;
    });
    changed('*', 'import');
    return { ok: true, imported: plan.map(function (x) { return x.key; }), skipped: [], repaired: 0, saved: saved };
  }

  /** Delete every Earshot record on this device (and own-voice recordings). */
  function wipe() {
    if (S.readOnly) return { ok: false, reason: 'read-only' };
    if (ls) {
      var mine = [];
      try { for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && k.indexOf(PREFIX) === 0) mine.push(k); } } catch (e) { /* ignore */ }
      mine.forEach(function (k) { try { ls.removeItem(k); } catch (e) { /* ignore */ } });
      try { ls.setItem(PREFIX + '$wipe', String(Date.now())); ls.removeItem(PREFIX + '$wipe'); } catch (e) { /* ignore */ }
    }
    try { if (win.indexedDB && win.indexedDB.deleteDatabase) win.indexedDB.deleteDatabase('earshot-own'); } catch (e) { /* ignore */ }
    resetAll('wipe');
    S.corrupt = []; S.nearFull = false;
    if (ls) { S.saved = true; S.lastError = null; probeHeadroom(); }
    measure();
    emitStatus();
    return { ok: true };
  }

  ES.core.store = {
    PREFIX: PREFIX, KEYS: KEYS, EXPORT_KEYS: EXPORT_KEYS, tab: TAB,
    init: init, get: get, peek: peek, set: set, update: update, status: status, hold: hold, release: release,
    flush: flushAll, exportAll: exportAll, importAll: importAll, wipe: wipe, parseLoose: parseLoose,
    _onStorage: onStorage
  };
})(window.ES, window);
