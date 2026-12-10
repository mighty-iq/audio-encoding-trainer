/* ES.ui.sessionStore — the running session kept for a reload (RV M11), for js/ui/session.js.
   save(S) writes the plan, the results so far and each open set's flow snapshot to the shared `session` record
   (localStorage, between trials only) and to this tab's own copy (sessionStorage). load() picks what to restore:
   this tab's copy after a reload (it survives even when the browser dropped the last localStorage writes, as headless
   Chromium did under load), else the shared record unless another tab is running it (written by a tab that is not
   this one in the last two minutes) or it is older than 12 hours. clear(id) forgets this tab's copy and the shared
   record when it holds that session (any session without an id). sessionStorage blocked: the shared record alone. */
(function (ES, win) {
  'use strict';
  var RESUME_MS = 12 * 3600000, OTHER_TAB_MS = 120000, TAB_ID = 'earshot.session', TAB_REC = 'earshot.session.rec';
  function store() { return ES.core.store; }
  function E() { return ES.engine; }
  function report(where, e) {
    if (win.console) console.error('[session ' + where + ']', e);
    if (ES._keepError) ES._keepError({ at: Date.now(), kind: 'session', msg: where + ': ' + String(e && e.message || e), stack: String(e && e.stack || '').slice(0, 800) });
  }
  function tabMark(rec) { try { win.sessionStorage.setItem(TAB_ID, rec.id); win.sessionStorage.setItem(TAB_REC, JSON.stringify(rec)); } catch (e) { /* blocked or full */ } }
  /** true / false, or null where sessionStorage is blocked. */
  function tabHas(id) { try { return win.sessionStorage.getItem(TAB_ID) === id; } catch (e) { return null; } }
  function tabRec() {
    try {
      var t = JSON.parse(win.sessionStorage.getItem(TAB_REC) || 'null');
      return t && typeof t === 'object' && t.id ? ES.core.storeSchema.sanitizeRecord('session', t) : null;
    } catch (e) { return null; }
  }
  function tabClear() { try { win.sessionStorage.removeItem(TAB_ID); win.sessionStorage.removeItem(TAB_REC); } catch (e) { /* blocked */ } }

  function snapOf(x) {
    if (x.finished) return null;
    if (!x.sc) return x.snap || null;
    try { return typeof E().flow.snapshot === 'function' ? E().flow.snapshot(x.sc) : null; } catch (e) { report('flow.snapshot', e); return null; }
  }
  /** Store the running session S (call between trials, never during a stimulus). */
  function save(S) {
    var now = ES.core.clock.activeMs(), planCopy = ES.ui.sessionInfo.planCopy;
    var rec = { v: 1, id: S.id, at: Date.now(), start: S.start, mode: S.mode, kind: S.kind || '', title: S.title || '', demo: !!S.demo,
      setIndex: S.setIndex, demoTmr: S.demoTmr, notes: S.notes || [], done: S.doneRoute || null, log: S.log, rows: S.rows, learn: S.learn === false ? false : undefined,
      noResume: S.sets.some(function (x) { return typeof x.plan.make === 'function'; }) || undefined,   // fixed trials cannot be rebuilt
      sets: S.sets.map(function (x) {
        return { index: x.index, exId: x.exId, n: x.n, planned: x.planned, plan: planCopy(x.plan), results: x.results, finished: !!x.finished,
          activeMs: x.finished ? x.activeMs || 0 : Math.max(0, now - x.activeStart), entry: x.entry || null, partial: !!x.partial,
          replacements: x.replacements || 0, salt: x.salt || 0, introShown: !!x.introShown, demo: !!x.demo, snap: snapOf(x),
          skipped: x.skipped || undefined, endReason: x.endReason || undefined, pathAt: x.pathAt || undefined, pathMoves: x.pathMoves || undefined,
          doseBefore: typeof x.doseBefore === 'boolean' ? x.doseBefore : undefined, reached: x.reached || undefined };
      }), plateauShown: S.plateauShown || undefined, evOff: S.evOff || undefined };   // evOff: surprises stopped this session (1.2 B7)
    store().set('session', rec);
    tabMark(rec);
  }
  /** The session object (js/ui/session.js S) rebuilt from a stored record r (load()): its sets wait for a tap to go on. */
  function rebuild(r) {
    var S = { id: r.id, start: r.start, mode: r.mode || 'edge', demo: !!r.demo, setIndex: Math.min(r.setIndex | 0, r.sets.length - 1), done: false,
      demoTmr: typeof r.demoTmr === 'number' ? r.demoTmr : 6, rows: Array.isArray(r.rows) ? r.rows : [], notes: Array.isArray(r.notes) ? r.notes : [],
      kind: r.kind || null, title: r.title || null, doneRoute: r.done || null, learn: r.learn === false ? false : undefined, restored: true,
      plateauShown: !!r.plateauShown, evOff: !!r.evOff,
      sets: r.sets.map(function (x, i) {
        return { index: i, exId: x.exId, n: x.n || 1, planned: x.planned, plan: x.plan || { exId: x.exId }, results: Array.isArray(x.results) ? x.results : [],
          pb: false, activeStart: 0, activeSoFar: x.activeMs || 0, plateau: null, demo: !!x.demo, sc: null, finished: !!x.finished,
          activeMs: x.activeMs || 0, entry: x.entry || null, partial: !!x.partial, replacements: x.replacements || 0, salt: x.salt || 0, introShown: !!x.introShown,
          snap: x.snap && typeof x.snap === 'object' ? x.snap : null, skipped: x.skipped || undefined, endReason: x.endReason || undefined,
          pathAt: x.pathAt || undefined, pathMoves: Array.isArray(x.pathMoves) ? x.pathMoves : undefined,
          doseBefore: typeof x.doseBefore === 'boolean' ? x.doseBefore : undefined, reached: !!x.reached };
      }) };
    S.log = r.log && typeof r.log === 'object' ? r.log : { id: S.id, start: S.start, end: S.start, activeMs: 0, mode: S.mode, sets: [] };
    S.activeBase = S.log.activeMs || 0;
    return S;
  }
  /** The stored session to offer after a reload, or null. */
  function load() {
    var r = store().peek('session'), t = tabRec();
    // this tab's own copy wins: the shared record is missing, older, or another tab's session
    if (t && (!r || !r.id || r.id !== t.id || (t.at || 0) > (r.at || 0))) r = t;
    if (!r || !r.id || r.noResume || !Array.isArray(r.sets) || !r.sets.length) return null;
    if (Date.now() - (r.at || 0) > RESUME_MS) { clear(r.id); return null; }
    if (tabHas(r.id) === false && Date.now() - (r.at || 0) < OTHER_TAB_MS) return null;   // another tab is running it
    return r;
  }
  function clear(id) {
    tabClear();
    try { var cur = store().peek('session').id; if (cur && (!id || cur === id)) store().set('session', { v: 1, id: '' }); } catch (e) { /* ignore */ }
  }

  ES.ui.sessionStore = { save: save, load: load, clear: clear, rebuild: rebuild, RESUME_MS: RESUME_MS };
})(window.ES, window);
