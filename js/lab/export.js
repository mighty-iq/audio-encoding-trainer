/* ES.lab.exporter — exports and import (CONTRACTS §7, §11; PLAN §8). Pure builders; the screens deliver them.
   - json(): the versioned backup of every store key (ES.core.store.exportAll: no playtest record; own-voice
     recordings live in IndexedDB and are never included).
   - csv('runs' | 'sessions'): one row per probe run or training session; text cells are guarded against
     spreadsheet formula injection.
   - pooled(opts): the community format: a random pooling id, no name unless opts.nickname and a nickname exists,
     no user agent, language or time zone unless opts.device; days and weeks relative to the player's own start,
     no record ids (they embed times), no absolute times except the UTC export date. 1.1: the new probes, each run's
     response-time median and device as d1, d2 … (E3), the sentence ids heard (E5), every training trial row by the
     engine's column names (B6) and the schedule arm (B7).
   - importJson(text): detects what was given (backup of any version, bare records, a localStorage dump, a pooled
     file, CSV, damaged JSON), upgrades older backups through BACKUP_MIGRATIONS, merges through the store (nothing
     on this device is deleted), and reports in plain words. Fix round 1 (M9): before anything is written, every
     record is checked: the store schema must accept it without repairs, and nested values are type-checked (learner
     maps, lab runs, diary entries); a file with any damaged value is refused whole and nothing changes. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var X = L.exporter = {};
  var FV = 1, POOL_FV = 1, DAY = 864e5, MAX_CHARS = 40000000;

  function U() { return ES.core.util; }
  function st() { return ES.core.store; }
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function r2(x) { return typeof x === 'number' && isFinite(x) ? Math.round(x * 100) / 100 : null; }
  function utcDate(ms) { return new Date(ms == null ? Date.now() : ms).toISOString().slice(0, 10); }
  function iso(ms) { return typeof ms === 'number' && isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : ''; }

  // ---- display helpers shared with the screens
  X.showValue = function (id, m) {
    var p = L.probes[id];
    if (m == null || !isFinite(m) || !p) return '';
    if (id === 'rooms') { var mt = p.metres(m); return (mt < 10 ? Math.round(mt * 10) / 10 : Math.round(mt)) + '\u00a0m'; }
    if (p.unit === 'dB') return U().fmtDb(m);
    if (p.unit === '%') return Math.round(m) + '\u00a0%';
    if (p.unit === 'points') return (m >= 0 ? '+' : '−') + Math.abs(Math.round(m)) + '\u00a0pts';   // 1.2 New places: a gain in points
    return (Math.round(m * 10) / 10) + ' of 5';
  };

  /** A run's result for the screens: showValue, except New places (RV12-science M5), which gives its verdict under the
      claim rule ('+N pts' only when the careful-side bound clears zero, else 'no change seen'; ES.lab.placeVerdict). */
  X.showRun = function (id, run) {
    var m = run && run.est ? run.est.m : null;
    if (id !== 'newplace' || m == null || !isFinite(m) || typeof L.placeVerdict !== 'function') return X.showValue(id, m);
    return L.placeVerdict(run.est).verdict === 'easier' ? X.showValue(id, m) : 'no change seen';
  };
  /** New places' 90 % range as text ("likely −6 to +30 pts"); '' for other check-ins. */
  X.rangeText = function (id, run) {
    if (id !== 'newplace' || !run || !run.est || typeof L.placeVerdict !== 'function') return '';
    var v = L.placeVerdict(run.est), f = function (x) { return (x >= 0 ? '+' : '−') + Math.abs(Math.round(x)); };
    return v.lo == null ? '' : 'likely ' + f(v.lo) + ' to ' + f(v.hi) + '\u00a0pts';
  };

  /** A change in the probe's "better" direction, in words with units (Rooms: as a distance factor). */
  X.showGain = function (id, g) {
    var p = L.probes[id];
    if (g == null || !isFinite(g) || !p) return '';
    var a = Math.abs(g);
    if (id === 'rooms') { var f = Math.pow(2, a / 6.02); return '×' + (Math.round(f * 100) / 100) + ' the distance'; }
    if (p.unit === 'dB') return (Math.round(a * 10) / 10) + '\u00a0dB';
    if (p.unit === '%' || p.unit === 'points') return Math.round(a) + ' points';
    return (Math.round(a * 10) / 10) + ' points';
  };

  // ---- JSON backup
  X.json = function () {
    var obj = st().exportAll(), text = JSON.stringify(obj, null, 1);
    return { kind: 'backup', name: 'earshot-backup-' + utcDate() + '.json', text: text, mime: 'application/json', obj: obj };
  };

  // ---- CSV
  X.csvCell = function (v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return isFinite(v) ? String(v) : '';
    if (typeof v === 'boolean') return v ? '1' : '0';
    var s = String(v).replace(/\u00a0/g, ' ');   // screens keep number and unit together; CSV cells use plain spaces
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // formula injection guard for text cells
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  function table(head, rows) { return [head.join(',')].concat(rows.map(function (r) { return r.map(X.csvCell).join(','); })).join('\r\n') + '\r\n'; }
  X.runRows = function (runs) {
    return (runs || []).map(L.records.normalize).filter(Boolean).sort(function (a, b) { return a.at - b.at; }).map(function (r) {
      var p = L.probes[r.probe] || {};
      var rt = L.ledger ? L.ledger.rtOf(r, Object.assign({}, p, { rtPerUnit: 0 }), null) : null;
      return [r.id, r.probe, p.name || r.probe, p.distance || '', r.proc || '', r.kind || '', !!r.practice, iso(r.at),
        r.end && r.at ? r2((r.end - r.at) / 60000) : null, r2(r.est.m), r2(r.est.s), r.unit || p.unit || '', X.showRun(r.probe, r),
        r.n || 0, r.hp == null ? '' : !!r.hp, r.edge || '', r.form == null ? '' : r.form, !!r.aborted,
        rt ? rt.med : null, rt ? rt.n : null, r.dev || '', Array.isArray(r.items) ? r.items.length : null, r.spatial || ''];
    });
  };
  X.csv = function (kind, data) {
    var name = 'earshot-' + (kind === 'sessions' ? 'sessions' : 'probe-runs') + '-' + utcDate() + '.csv', text;
    if (kind === 'sessions') {
      var sessions = data || (st().peek('log').sessions || []);
      text = table(['session_id', 'start_utc', 'end_utc', 'active_min', 'mode', 'sets', 'trials', 'correct', 'exercises', 'demo'],
        sessions.slice().sort(function (a, b) { return (a.start || 0) - (b.start || 0); }).map(function (s) {
          var sets = Array.isArray(s.sets) ? s.sets : [], n = 0, c = 0, ex = [];
          sets.forEach(function (x) { n += x && x.n || 0; c += x && x.correct || 0; if (x && x.ex && ex.indexOf(x.ex) < 0) ex.push(x.ex); });
          return [s.id, iso(s.start), iso(s.end), r2((s.activeMs || 0) / 60000), s.mode || '', sets.length, n, c, ex.join(' '), !!s.demo];
        }));
    } else {
      text = table(['run_id', 'probe', 'probe_name', 'distance', 'procedure', 'kind', 'practice', 'started_utc', 'minutes', 'estimate', 'sd',
        'unit', 'shown', 'trials', 'headphones', 'edge', 'form', 'aborted', 'rt_median_ms', 'rt_n', 'device', 'sentences', 'spatial'], X.runRows(data || st().peek('lab').runs || []));
    }
    return { kind: 'csv-' + (kind === 'sessions' ? 'sessions' : 'runs'), name: name, text: text, mime: 'text/csv' };
  };

  // ---- pooled community format
  X.pooledObject = function (src, opts) {
    opts = opts || {};
    var runs = (src.runs || []).map(L.records.normalize).filter(function (r) { return r && !r.aborted; }).sort(function (a, b) { return a.at - b.at; });
    var sessions = (src.sessions || []).filter(function (s) { return s && !s.demo && s.start; });
    var t0 = Math.min.apply(null, runs.map(function (r) { return r.at; }).concat(sessions.map(function (s) { return s.start; })).concat([Date.now()]));
    var week = function (ms) { return Math.floor((ms - t0) / (7 * DAY)); };
    var obj = { format: 'earshot-pooled', fv: POOL_FV, app: 'Earshot', appVersion: ES.VERSION, exportedOn: utcDate(), pid: src.pid,
      procedures: {}, probes: [], training: [], diary: [] };
    Object.keys(L.probes).forEach(function (id) { obj.procedures[id] = L.procOf ? L.procOf(id) : L.probes[id].proc; });
    var devs = {}, devN = 0;   // E3: devices as d1, d2 … in order of first use (the code itself never leaves the device)
    var dev = function (d) { if (!d) return null; if (!devs[d]) devs[d] = 'd' + (++devN); return devs[d]; };
    if (opts.nickname && src.nickname) obj.nickname = String(src.nickname).slice(0, 40);
    if (opts.device && src.device) obj.device = src.device;
    runs.forEach(function (r) {
      var row = { probe: r.probe, proc: r.proc, day: r2((r.at - t0) / DAY), kind: r.kind, practice: !!r.practice, est: r2(r.est.m), sd: r2(r.est.s),
        n: r.n || 0, unit: r.unit, hp: r.hp == null ? null : !!r.hp, edge: r.edge || null };
      if (r.extra && typeof r.extra === 'object') {
        var keep = {};
        ['slope', 'lapse', 'pc', 'fit', 'metres', 'slope10', 'first', 'last', 'bands', 'effort', 'snr', 'intrusions', 'wrong', 'co', 'sep', 'coS', 'sepS', 'reused', 'left', 'engineScorer',
          // 1.2 (F5): Through (both tracks, words before the sound, masked words, how long sounds outlasted the anchored
          // word's start, delivered renders, level, rate), New places (accuracy, logistic slope and its SE), Story
          // through surprises (number of events)
          'ev', 'none', 'evS', 'noneS', 'beforeEv', 'beforeNone', 'masked', 'lagMed', 'delivered', 'db', 'rate', 'acc', 'slopeSe', 'events']
          .forEach(function (k) { if (typeof r.extra[k] === 'number') keep[k] = r2(r.extra[k]); });
        row.extra = keep;
        // 1.2 (F5): words, not numbers: the event kinds a run played, the held-out place a New places run used (group
        // ids of the shipped data, never anything about the player), the surprise mode and the dose block at the time
        if (Array.isArray(r.extra.kinds)) row.kinds = r.extra.kinds.filter(function (k) { return typeof k === 'string' && /^[a-z]{2,12}$/.test(k); }).slice(0, 12);
        if (typeof r.extra.place === 'string') row.place = { id: idText(r.extra.place), kind: idText(r.extra.kind), groups: (r.extra.groups || []).map(idText).filter(Boolean).slice(0, 6) };
        if (r.extra.mode === 'soft' || r.extra.mode === 'full') row.mode = r.extra.mode;
        var bk = r.extra.block;
        if (bk && typeof bk === 'object') row.block = { k: num(bk.k) ? bk.k : null, n: num(bk.n) ? bk.n : null, need: num(bk.need) ? bk.need : null, due: !!bk.due };
      }
      var rt = L.ledger ? L.ledger.rtOf(r, Object.assign({}, L.probes[r.probe] || {}, { rtPerUnit: 0 }), null) : null;
      if (rt) row.rt = { med: rt.med, n: rt.n };
      if (r.dev) row.dev = dev(r.dev);
      if (typeof r.spatial === 'string') row.spatial = r.spatial === 'hrtf' ? 'hrtf' : 'ild';
      if (Array.isArray(r.items)) row.items = r.items.filter(function (x) { return typeof x === 'string' && knownClip(x); }).slice(0, 64);
      if (opts.trials !== false && Array.isArray(r.trials)) row.trials = r.trials.slice(0, 64);
      obj.probes.push(row);
    });
    if (L.ledger) obj.trialCols = ['i', 'level', 'k', 'n', 'x', 'rt1_ms', 'rt_done_ms', 'code', 'level_rank', 'more'];
    // 1.2 (F5): the trial rows of the 1.2 probes have columns of their own
    obj.trialColsOf = X.TRIAL_COLS_12;
    // B6/B7: every training trial row by the engine's column names (ES.engine.features.ROW_V4 since 1.3), with days instead
    // of times; rows of voices from the player's own recordings, and any clip or voice id the app does not ship, stay
    // out. 1.2: the tension taps (column `tense`, C3) only when the player ticked them in.
    if (opts.training !== false) {
      var tr = X.trainingRows(src.trials, t0, { tension: !!opts.tension });
      if (tr) { obj.trainingCols = tr.cols; obj.trainingTrials = tr.rows; }
    }
    var a = src.assign;
    if (a && (a.schedule === 'blocked-first' || a.schedule === 'serial-first') && (a.amount === 40 || a.amount === 80)) obj.assign = { schedule: a.schedule, amount: a.amount };
    // 1.2 (F5): the recovery estimates (events and scene changes) from the player's own training rows, the groups this
    // player's seed holds out (so pooled files can tell "hard" from "never trained"), and the surprise arm
    if (opts.training !== false && L.recovery) {
      var rows = Array.isArray(src.trials) ? src.trials : [];
      // the first period as frozen once complete (src.recFirst; the trials record keeps 3,000 rows)
      var R1 = L.recovery, fz = function (s) { return src.recFirst && src.recFirst[s] ? src.recFirst[s] : null; };
      obj.recovery = { events: X.meterOut(R1.meter(rows, { source: 'events', first: fz('events') || undefined })), changes: X.meterOut(R1.meter(rows, { source: 'changes', first: fz('changes') || undefined })) };
    }
    if (src.held && src.held.groups) {
      var g = src.held.groups;
      obj.heldout = { beds: (g.beds || []).map(idText).filter(Boolean), rooms: (g.rooms || []).map(idText).filter(Boolean), maskerKinds: (g.maskerKinds || []).map(idText).filter(Boolean),
        eventKinds: (src.held.eventKinds || []).filter(function (k) { return typeof k === 'string' && /^[a-z]{2,12}$/.test(k); }) };
    }
    if (src.surprise && (src.surprise.mode === 'off' || src.surprise.mode === 'soft' || src.surprise.mode === 'full')) {
      obj.surprise = { mode: src.surprise.mode, off: Object.keys(src.surprise.kinds || {}).filter(function (k) { return src.surprise.kinds[k] === false && /^[a-z]{2,12}$/.test(k); }).sort() };
    }
    var byWeek = {};
    sessions.forEach(function (s) {
      var w = week(s.start), b = byWeek[w] = byWeek[w] || { week: w, sessions: 0, activeMin: 0, byEx: {} };
      b.sessions++; b.activeMin += (s.activeMs || 0) / 60000;
      var sets = Array.isArray(s.sets) ? s.sets : [], per = sets.length ? (s.activeMs || 0) / 60000 / sets.length : 0;
      sets.forEach(function (x) {
        if (!x || !x.ex) return;
        b.byEx[x.ex] = (b.byEx[x.ex] || 0) + per;
        if (x.challenge === 'hard') b.hard = (b.hard || 0) + 1;      // 1.3: sets on Hard, and aimed sets
        if (x.kind === 'aim') b.aimed = (b.aimed || 0) + 1;
      });
      // 1.3 (X7): sessions a week by mix, so that narrow and wide mixes can be compared; '' is everything on
      if (s.plan === 1) { var mk = mixKey(s.mix); if (mk !== null) { b.mix = b.mix || {}; b.mix[mk] = (b.mix[mk] || 0) + 1; } }
    });
    Object.keys(byWeek).map(Number).sort(function (a, b) { return a - b; }).forEach(function (w) {
      var b = byWeek[w]; b.activeMin = r2(b.activeMin); Object.keys(b.byEx).forEach(function (k) { b.byEx[k] = r2(b.byEx[k]); });
      obj.training.push(b);
    });
    ((src.diary && src.diary.entries) || []).forEach(function (e) {
      if (!e || !e.at || !Array.isArray(e.items)) return;
      var items = {};
      e.items.forEach(function (it) { if (it && typeof it === 'object' && it.id) items[it.id] = it.v >= 1 && it.v <= 5 ? it.v : null; });
      obj.diary.push({ week: week(e.at), items: items });
    });
    return obj;
  };
  /** A mix key of js/engine/mix.js ('more:crowd;off:seek,voices'), or '' for everything on; null when it is anything else. */
  function mixKey(m) { return m === undefined || m === null || m === '' ? '' : typeof m === 'string' && m.length <= 160 && /^(more|off):[a-z,]+(;(more|off):[a-z,]+)?$/.test(m) ? m : null; }
  function knownClip(id) { var m = ES.data && ES.data.manifest && ES.data.manifest.clips; return !!(m && m[id]); }
  function knownVoice(id) { var v = ES.data && ES.data.voices; return !!(v && v[id]); }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  /** A group or place id of the shipped data ("scene:PSTATION", "room:air:lecture room"); anything else is dropped. */
  function idText(s) { return typeof s === 'string' && /^[A-Za-z0-9 _.:+'(),-]{1,80}$/.test(s) ? s : null; }
  /** 1.2 (F5): column names of the 1.2 probes' trial rows (js/lab/probes-12.js). */
  X.TRIAL_COLS_12 = {
    through: ['i', 'level', 'k', 'n', 'event', 'rt1_ms', 'rt_done_ms', 'code', 'anchor_word', 'kind', 'lag_ms', 'masked', 'before_k', 'before_n', 'intrusions'],
    newplace: ['i', 'level', 'k', 'n', 'voice', 'rt1_ms', 'rt_done_ms', 'code'],
    storyev: ['i', 'level', 'k', 'n', 'effort']
  };
  X.KINDS_12 = L.KINDS12 || null;
  /** The recovery meter as exported: numbers only. */
  X.meterOut = function (m) {
    if (!m) return null;
    var e = function (x) { return x ? { costDb: x.costDb, lo: x.lo, hi: x.hi, n: x.n, k: x.counts ? x.counts.k : null, exp: x.counts ? x.counts.exp : null } : null; };
    return { events: m.events, words: m.words, now: e(m.now), firstEvent: e(m.firstEvent), first: e(m.first), latest: e(m.latest),
      change: m.change ? { d: m.change.d, se: m.change.se, lo: m.change.lo, hi: m.change.hi, n1: m.change.n1 || null, n2: m.change.n2 || null, verdict: m.change.verdict } : null,
      curve: (m.curve || []).map(function (c) { return { bin: String(c.bin), n: c.n, acc: c.acc, exp: c.exp }; }) };
  };
  /** Training trial rows for the pool (B6): column names from ES.engine.features.ROW_V4 (older rows padded; 1.3: `ret` =
      days since a talk or a recorded sentence that comes back was last heard), the time
      column as days from the player's start, ids only when the app ships them, free text capped. 1.2 (F5): the
      tension taps (`tense`) stay null unless opts.tension (the player's tick in the export sheet). */
  X.trainingRows = function (rows, t0, opts) {
    opts = opts || {};
    var F = ES.engine && ES.engine.features, cols = F && Array.isArray(F.ROW_V4) ? F.ROW_V4.slice() : F && Array.isArray(F.ROW_V3) ? F.ROW_V3.slice() : F && Array.isArray(F.ROW_V2) ? F.ROW_V2.slice() : ['t', 'ex', 'focus', 'level', 'correct', 'prop', 'intrusions'];
    if (!Array.isArray(rows) || !rows.length) return null;
    var ix = {}; cols.forEach(function (c, i) { ix[c] = i; });
    var out = [];
    rows.forEach(function (r) {
      if (!Array.isArray(r) || typeof r[0] !== 'number' || !isFinite(r[0])) return;
      var ex = r[ix.ex];
      if (typeof ex !== 'string' || /^own|voices-own/.test(ex)) return;
      var row = cols.map(function (c, i) {
        var v = r[i] === undefined ? null : r[i];
        if (c === 't') return r2((v - t0) / DAY);
        if (c === 'tense') return opts.tension && num(v) && v >= 1 && v <= 3 ? Math.round(v) : null;
        if (c === 'clip') return typeof v === 'string' && knownClip(v) ? v : null;
        if (c === 'voice') return typeof v === 'string' && knownVoice(v) ? v : null;
        if (c === 'maskers') return typeof v === 'string' ? v.split(' ').filter(knownClip).join(' ') || null : null;
        if (c === 'bed') return typeof v === 'string' && knownClip(v) ? v : (typeof v === 'string' && /^[a-z0-9_.:-]{1,40}$/i.test(v) ? v : null);
        if (typeof v === 'string') return v.slice(0, 200);
        return typeof v === 'number' ? (isFinite(v) ? v : null) : v === null || typeof v === 'boolean' ? v : null;
      });
      if (row[ix.clip] === null && typeof r[ix.clip] === 'string' && /^own/.test(r[ix.clip])) return;
      out.push(row);
    });
    cols[0] = 'day';
    return { cols: cols, rows: out };
  };
  X.deviceFacts = function () {
    var w = root, n = w.navigator || {}, tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { tz = ''; }
    var scr = w.screen ? w.screen.width + 'x' + w.screen.height : '';
    return { ua: String(n.userAgent || ''), lang: String(n.language || ''), tz: tz, screen: scr, touch: (n.maxTouchPoints || 0) > 0 };
  };
  X.pooled = function (opts) {
    opts = opts || {};
    var s = st(), prof = s.peek('profile');
    var lr = s.peek('learner') || {}, trials = s.peek('trials') || {};
    var held = null, seed = L.heldSeed ? L.heldSeed() : null;
    try { held = seed && ES.engine && ES.engine.heldout ? ES.engine.heldout.forSeed(seed) : null; } catch (e) { held = null; }
    var obj = X.pooledObject({ runs: s.peek('lab').runs || [], recFirst: s.peek('lab').recFirst || null, sessions: s.peek('log').sessions || [], diary: s.peek('diary'), trials: trials.rows || [],
      assign: lr.assign || null, pid: L.records.pid(), nickname: prof.nickname, device: opts.device ? X.deviceFacts() : null,
      held: held, surprise: L.surprise ? L.surprise() : null }, opts);
    return { kind: 'pooled', name: 'earshot-pool-' + utcDate() + '.json', text: JSON.stringify(obj, null, 1), mime: 'application/json', obj: obj };
  };

  // ---- import
  var BACKUP_MIGRATIONS = X.BACKUP_MIGRATIONS = {
    // fv 0: a backup made before the format had a version (an object with `records`, or bare records)
    0: function (o) { return { format: 'earshot-backup', fv: 1, app: o.app || 'Earshot', appVersion: o.appVersion || o.version || '0', exportedAt: o.exportedAt || '', records: o.records || o }; }
  };
  X.detect = function (obj, text) {
    if (typeof text === 'string' && !isObj(obj)) {
      var head = text.slice(0, 400);
      if (/^\s*(run_id|session_id),/.test(head)) return 'csv';
      return text.trim() ? 'damaged' : 'empty';
    }
    if (!isObj(obj)) return 'unknown';
    if (obj.format === 'earshot-pooled') return 'pooled';
    if (obj.format === 'earshot-backup') return typeof obj.fv === 'number' && obj.fv > FV ? 'newer' : 'backup';
    var keys = Object.keys(obj);
    if (keys.some(function (k) { return k.indexOf('earshot.v') === 0; })) return 'storage';
    if (isObj(obj.records)) return 'backup0';
    var known = (st() && st().EXPORT_KEYS) || ['profile', 'learner', 'log', 'trials', 'lab', 'game', 'diary', 'missions'];
    if (keys.some(function (k) { return known.indexOf(k) >= 0 && isObj(obj[k]); })) return 'records';
    return 'unknown';
  };
  X.migrate = function (obj) {
    var o = obj, fv = typeof o.fv === 'number' ? o.fv : 0, guard = 0;
    while (fv < FV && guard++ < 20) { var fn = BACKUP_MIGRATIONS[fv]; o = fn ? fn(o) : o; fv = typeof o.fv === 'number' && o.fv > fv ? o.fv : fv + 1; }
    return o;
  };
  var SAY = {
    'too-large': 'That file is too large to be an Earshot backup.',
    empty: 'Nothing to import: the text is empty.',
    damaged: 'That file is damaged: it could not be read, so nothing was changed.',
    csv: 'That is a CSV table for spreadsheets. To restore your record, import the JSON backup instead.',
    pooled: 'That is a community pool export: it holds summaries, not your record. Import a JSON backup instead.',
    newer: 'That backup comes from a newer version of Earshot. Open it with that version.',
    unknown: 'That does not look like an Earshot backup.'
  };
  // ---- nested type checks (M9). Each returns a problem string or null.
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function prop01(x) { return num(x) && x >= 0 && x <= 1; }
  function listOf(check) { return function (v) { return Array.isArray(v) && v.every(check) ? null : 'is not a list of the right values'; }; }
  function objWith(spec) {
    return function (v) {
      if (!isObj(v)) return 'is not a record';
      for (var k in spec) if (Object.prototype.hasOwnProperty.call(v, k) && v[k] !== undefined && !spec[k](v[k])) return 'has a wrong ' + k;
      return null;
    };
  }
  var intGe0 = function (x) { return num(x) && x >= 0 && Math.round(x) === x; }, ge0 = function (x) { return num(x) && x >= 0; };
  var NESTED = {
    learner: {
      recent: listOf(prop01), edge: listOf(prop01),
      cond: objWith({ n: intGe0, acc: prop01, at: ge0 }),
      path: objWith({ i: intGe0, hist: Array.isArray, run: num, n: num, best: num }),
      plat: function (v) { return v === null || isObj(v) ? null : 'is not a record'; },
      cast: function (v) { return ge0(v) || isObj(v) ? null : 'is not a count'; }
    }
  };
  function runProblem(r) {
    if (!isObj(r)) return 'is not a record';
    if (typeof r.probe !== 'string' || !r.probe) return 'has no probe';
    if (!ge0(r.at)) return 'has no time';
    var n = L.records.normalize(r);
    if (!n || (n.est.m !== null && !num(n.est.m)) || (n.est.s !== null && !ge0(n.est.s))) return 'has a wrong result';
    if (r.est && isObj(r.est) && ((r.est.m !== undefined && r.est.m !== null && !num(r.est.m)) || (r.est.s !== undefined && r.est.s !== null && !num(r.est.s)))) return 'has a wrong result';
    if (r.trials !== undefined && !(Array.isArray(r.trials) && r.trials.every(function (t) { return Array.isArray(t) && t.every(function (x) { return x === null || num(x); }); }))) return 'has wrong trial data';
    if (r.practice !== undefined && typeof r.practice !== 'boolean') return 'has a wrong practice flag';
    if (r.n !== undefined && !intGe0(r.n)) return 'has a wrong trial count';
    return null;
  }
  function itemsOk(items) { return Array.isArray(items) && items.every(function (it) { return isObj(it) && typeof it.id === 'string' && (it.v === null || it.v === undefined || (num(it.v) && it.v >= 1 && it.v <= 5)); }); }
  /** Problems in one record of a backup (empty when it can be imported as it is). */
  X.validate = function (key, rec) {
    var out = [], SC = ES.core.storeSchema;
    if (!isObj(rec)) return [key + ' is not a record'];
    if (SC && SC.SCHEMAS && SC.SCHEMAS[key]) {
      var rep = { fixed: 0, dropped: 0 };
      SC.sanitize(SC.descOf(key), SC.migrate(key, rec).rec, rep);
      if (rep.fixed + rep.dropped) out.push(key + ': ' + (rep.fixed + rep.dropped) + (rep.fixed + rep.dropped === 1 ? ' value has' : ' values have') + ' the wrong type');
    }
    var nested = NESTED[key];
    if (nested) Object.keys(nested).forEach(function (field) {
      var map = rec[field];
      if (map === undefined) return;
      if (!isObj(map)) { out.push(key + '.' + field + ' is not a map'); return; }
      Object.keys(map).forEach(function (k) { var p = nested[field](map[k]); if (p) out.push(key + '.' + field + '.' + k + ' ' + p); });
    });
    if (key === 'lab' && rec.runs !== undefined) {
      if (!Array.isArray(rec.runs)) out.push('lab.runs is not a list');
      else rec.runs.forEach(function (r, i) { var p = runProblem(r); if (p) out.push('lab run ' + (i + 1) + ' ' + p); });
    }
    if (key === 'diary') {
      if (rec.entries !== undefined) {
        if (!Array.isArray(rec.entries)) out.push('diary.entries is not a list');
        else rec.entries.forEach(function (e, i) { if (!isObj(e) || !ge0(e.at) || !itemsOk(e.items || [])) out.push('diary week ' + (i + 1) + ' has wrong values'); });
      }
      if (rec.events !== undefined) {
        if (!Array.isArray(rec.events)) out.push('diary.events is not a list');
        else rec.events.forEach(function (e, i) { if (!isObj(e) || !ge0(e.at) || (e.v !== null && e.v !== undefined && !(num(e.v) && e.v >= 1 && e.v <= 5)) || (e.helped !== undefined && !(Array.isArray(e.helped) && e.helped.every(function (h) { return typeof h === 'string'; })))) out.push('diary moment ' + (i + 1) + ' has wrong values'); });
      }
    }
    return out;
  };
  /** The records a parsed backup holds, by key (envelopes and JSON strings opened); null when a record is unreadable. */
  function recordsOf(obj, kind) {
    var keys = (st() && st().EXPORT_KEYS) || ['profile', 'learner', 'log', 'trials', 'lab', 'game', 'diary', 'missions'], out = {};
    var src = kind === 'storage' ? obj : isObj(obj.records) ? obj.records : obj;
    Object.keys(src).forEach(function (k) {
      var name = k.indexOf('earshot.v1.') === 0 ? k.slice('earshot.v1.'.length) : k;
      if (keys.indexOf(name) < 0) return;
      var v = src[k];
      if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      if (isObj(v) && isObj(v.rec) && Object.prototype.hasOwnProperty.call(v, 'rev')) v = v.rec;
      out[name] = isObj(v) ? v : null;
    });
    return out;
  }

  X.importJson = function (text) {
    var raw = typeof text === 'string' ? text : '';
    if (raw.length > MAX_CHARS) return { ok: false, kind: 'too-large', message: SAY['too-large'] };
    var obj = st().parseLoose ? st().parseLoose(raw) : (function () { try { return JSON.parse(raw); } catch (e) { return null; } })();
    var kind = X.detect(obj, raw);
    if (SAY[kind]) return { ok: false, kind: kind, message: SAY[kind] };
    var input = kind === 'backup0' ? X.migrate(obj) : kind === 'backup' ? X.migrate(obj) : obj;
    var recs = recordsOf(input, kind), problems = [], SC = ES.core.storeSchema;
    Object.keys(recs).forEach(function (k) {
      if (recs[k] === null) { problems.push(k + ' cannot be read'); return; }
      if (SC && SC.migrate(k, recs[k]).newer) { problems.push('newer:' + k); return; }
      problems = problems.concat(X.validate(k, recs[k]));
    });
    if (problems.some(function (p) { return p.indexOf('newer:') === 0; })) return { ok: false, kind: 'newer', message: SAY.newer };
    if (problems.length) {
      return { ok: false, kind: 'damaged', problems: problems, message: 'That file is damaged, so nothing was changed (' + problems.slice(0, 3).join('; ') +
        (problems.length > 3 ? '; and ' + (problems.length - 3) + ' more' : '') + ').' };
    }
    var rep = st().importAll(input);
    var out = { ok: !!rep.ok, kind: kind, imported: rep.imported || [], skipped: rep.skipped || [], repaired: rep.repaired || 0 };
    if (rep.ok) {
      out.message = 'Imported: ' + out.imported.join(', ') + '.' + (out.repaired ? ' ' + out.repaired + (out.repaired === 1 ? ' damaged entry was' : ' damaged entries were') + ' repaired or left out.' : '') +
        (out.skipped.length ? ' Skipped: ' + out.skipped.map(function (s) { return s.key + ' (' + s.reason + ')'; }).join(', ') + '.' : '') + ' Nothing on this device was deleted.';
    } else {
      out.message = rep.error === 'read-only' ? 'This tab is read-only because a newer version saved your record.' : rep.error === 'nothing-usable'
        ? 'Nothing in that file could be used' + (out.skipped.length ? ' (' + out.skipped.map(function (s) { return s.key + ': ' + s.reason; }).join(', ') + ')' : '') + '.' : SAY.unknown;
    }
    return out;
  };
  X.FV = FV;
})(typeof window !== 'undefined' ? window : globalThis);
