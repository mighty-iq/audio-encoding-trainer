/* Earshot engine — records v1 → v2 (CONTRACTS-v1.1 §0: a 1.0 save loads in 1.1 without loss) and the 1.1 compact
   trial row (plan B6). Pure functions on plain records; the store calls them (store-schema MIGRATIONS[key][1]).
   - learner v1 → v2: every v1 field is kept as it was; v2 maps start empty except what the 1.0 log can tell: the
     training days per exercise (days[ex] = [[day, scored, 0, 'other']], last 40) and the number of 1.0 training days
     (v1days[ex]), so conditions a 1.0 player already knows start in the runs stage (stage.js) instead of blocked.
   - log v1 → v2: sessions and sets are kept; each set gains heard: 0 (1.0 had no listen-only items).
   - trial rows: v1 rows are [t, ex, focus, level, correct, prop, intrusions]; v2 rows append the columns of
     ROW_V2 (null where 1.0 did not record them). E.features.row(spec, result, t) builds a v2 row: condition, stage,
     planned accuracy, the target clip (item and voice), maskers and their words, the noise mix, bed id and offset, the
     target's level rank, the closest voice's pitch gap, the answer mode and the B7 arm, for pooled calibration; last,
     the room's delivered reverberation time and direct-to-reverberant ratio at the talker (Far: meta.acoustics; a
     measured room's own values, fix-2 task 3), null elsewhere. The masker column names a noise mix by its kinds and
     shares (maskerText); slim(row) is the form older rows are stored in (fix round 3, RV11-code M1). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};
  var ROW_V1 = ['t', 'ex', 'focus', 'level', 'correct', 'prop', 'intrusions'];
  // M4 columns at the end (m6-lab's pooled export reads by name): how it was answered, the option count, a "not
  // there" trial, a fast answer set aside, the response time (ms after the keys became active), the sources of the
  // foils picked, the typed scorer's kind per slot
  var ROW_V2 = ROW_V1.concat(['cond', 'stage', 'planned', 'clip', 'voice', 'maskers', 'maskerWords', 'masker', 'bed', 'bedOffset', 'levelRank', 'f0gap',
    'mode', 'arm', 'sw', 'review', 'answered', 'options', 'catch', 'aside', 'rt', 'src', 'kinds', 'rt60', 'drr']);
  /* 1.2 (store v3; CONTRACTS-v1.2 §2.4): lead = the masker lead (s, A1); ch = the scene changes ("swell@1.2+6/0.8 join@0.9
     walk@1.1"; A2, scene.js chText); ev = the events ("r3 c0.11 horn@1.23+4", events.js evText: rung ("r3f" on the first
     event of a sitting), planned cost, kind@onset±dB, "!" on a notice trial's own call sign); tags = per scored slot "c1 a0@0.42 d1@0.1" (tag, right,
     lag s; events.js tagText / parseTags); act = 'again' | 'lean' (C1); notice = 1 heard, 0 missed (own call sign), −1
     a false "I heard my name" (C2); tense = 1–3 (C3). Rows without them are 1.1 rows: a missing column reads as null. */
  var ROW_V3 = ROW_V2.concat(['lead', 'ch', 'ev', 'tags', 'act', 'notice', 'tense']);

  // 1.3 (P8, K27): ret = days since the trial's item was last heard, where memory could answer it (Conversation, recorded
  // sentences of Strange voices); a row carries it only for a return, so other rows keep their length
  var ROW_V4 = ROW_V3.concat(['ret']);

  function copy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function dayKey(t) { return new Date(t).toDateString(); }

  // Training days per exercise from a log (sessions with answered sets), oldest first.
  function daysFromLog(log) {
    var by = {};
    ((log && log.sessions) || []).forEach(function (s) {
      if (!obj(s) || !s.start) return;
      (s.sets || []).forEach(function (t) {
        if (!obj(t) || !t.ex || !(t.n > 0) || t.learn === false) return;
        var d = dayKey(s.start), m = by[t.ex] = by[t.ex] || {};
        m[d] = m[d] || { t: s.start, n: 0 }; m[d].n += t.n;
      });
    });
    var out = {};
    Object.keys(by).forEach(function (ex) {
      out[ex] = Object.keys(by[ex]).map(function (d) { return [d, by[ex][d].n, 0, 'other', by[ex][d].t]; })
        .sort(function (a, b) { return a[4] - b[4]; }).map(function (r) { return r.slice(0, 4); });
    });
    return out;
  }
  /** A v1 learner record (and, when available, the v1 log) → a v2 record. Never drops a v1 field. */
  function learner(rec, log) {
    if (!obj(rec)) return rec;
    var r = copy(rec);
    if (typeof r.v === 'number' && r.v >= 2) return r;
    r.v = 2;
    ['days', 'stage', 'sched', 'lvl', 'live', 'mast', 'cseen', 'tvoice', 'bday', 'unlock', 'v1days'].forEach(function (k) { if (!obj(r[k])) r[k] = {}; });
    if (log) {
      var d = daysFromLog(log);
      Object.keys(d).forEach(function (ex) {
        r.v1days[ex] = d[ex].length;
        if (!(r.days[ex] && r.days[ex].length)) r.days[ex] = d[ex].slice(-40);
      });
    }
    return r;
  }
  /** A v1 log → v2: every session and set kept; sets gain heard: 0. */
  function logV2(rec) {
    if (!obj(rec)) return rec;
    var r = copy(rec);
    if (typeof r.v === 'number' && r.v >= 2) return r;
    r.v = 2;
    (r.sessions || []).forEach(function (s) { if (obj(s)) (s.sets || []).forEach(function (t) { if (obj(t) && typeof t.heard !== 'number') t.heard = 0; }); });
    return r;
  }
  /** A v1 compact row → v2 (same values, the new columns null); v2 rows pass unchanged. */
  function row(r) {
    if (!Array.isArray(r)) return r;
    if (r.length >= ROW_V2.length) return r.slice();
    var out = r.slice(0, ROW_V2.length);
    while (out.length < ROW_V2.length) out.push(null);
    return out;
  }
  function trials(rec) {
    if (!obj(rec)) return rec;
    var r = copy(rec);
    if (typeof r.v === 'number' && r.v >= 2) return r;
    r.v = 2;
    r.rows = (r.rows || []).map(row);
    return r;
  }

  // ---- B6: the exported trial row
  function round(x, k) { var f = Math.pow(10, k || 3); return typeof x === 'number' && isFinite(x) ? Math.round(x * f) / f : null; }
  function str(x) { return x === undefined || x === null || x === '' ? null : String(x); }
  /** A v2 compact row for an answered trial (the shell stores it in `trials`; the Lab exports it). */
  function makeRow(spec, result, t) {
    spec = spec || {}; result = result || {};
    var s = spec.setting || {}, m = spec.meta || {}, parts = (spec.audio && spec.audio.parts) || [], dec = m.decision || {};
    var target = parts.filter(function (p) { return p.role === 'target'; })[0], maskers = parts.filter(function (p) { return p.role === 'masker'; });
    var level = s.focus && s.dials ? s.dials[s.focus] : null, bed = obj(m.bed) ? m.bed : null;
    var mw = Array.isArray(m.maskerWords) ? m.maskerWords.map(function (w) { return Array.isArray(w) ? w.join(' ') : String(w); }).join(' | ') : null;
    var mk = maskerText(m.masker);
    var a = s.assign ? (s.assign.schedule === 'serial-first' ? 's' : 'b') + s.assign.amount : null;
    return [t || Date.now(), spec.ex || null, s.focus || '', round(level, 2), result.correct ? 1 : 0, round(result.prop || 0, 3), result.intrusions | 0,
      s.cond ? s.cond.id : str(m.cond), s.stage || null, round(typeof m.planned === 'number' ? m.planned : dec.p, 3), target ? target.clip : null,
      m.voices && m.voices[0] ? m.voices[0] : null, maskers.map(function (p) { return p.clip; }).join(' ') || null, mw, mk,
      bed ? str(bed.id) : null, bed ? round(bed.offset, 2) : null, typeof m.levelRank === 'number' ? m.levelRank : null, round(m.f0gap, 2),
      (spec.question && spec.question.mode) || 'tap', a, round(dec.sw, 3), s.review ? 1 : 0].concat(m4cols(spec, result), roomCols(m), v3cols(spec, result), typeof m.ret === 'number' ? [m.ret] : []);
  }
  // 1.2 columns (ROW_V3)
  function v3cols(spec, result) {
    var a = spec.audio || {}, m = spec.meta || {}, EV = E.events, SN = E.scene;
    var lead = typeof a.lead === 'number' ? a.lead : typeof m.lead === 'number' ? m.lead : null;
    return [round(lead, 2), SN && SN.chText ? SN.chText(spec) : null, EV ? EV.evText(spec) : null, EV ? EV.tagText(spec, result) : null,
      result.act === 'again' || result.act === 'lean' ? result.act : null, result.notice === 1 || result.notice === 0 || result.notice === -1 ? result.notice : null,
      typeof result.tense === 'number' ? result.tense : null];
  }
  /** Set a named column of a row (e.g. a tension tap given after the row was stored); the row is padded with nulls. */
  function setCol(row, name, value) {
    var i = ROW_V4.indexOf(name);
    if (!Array.isArray(row) || i < 0) return row;
    while (row.length <= i) row.push(null);
    row[i] = value === undefined ? null : value;
    return row;
  }
  /** A named column of a row (null when the row is older than the column). */
  function col(row, name) { var i = ROW_V4.indexOf(name); return Array.isArray(row) && i >= 0 && i < row.length ? row[i] : null; }
  /* The masker column (RV11-code M1): a noise mix (A1: items/data.js noiseMix info) as its kinds and shares, then its
     tilt and synthetic noise, e.g. "babble:0.39 rev:0.41 ambience:0.2 tilt:1 synth:rev" (the recording and its
     offset have their own columns); 1.1-dev rows held the mix's whole JSON (about 400 characters). */
  function maskerText(mk) {
    if (!obj(mk)) return str(mk);
    if (Array.isArray(mk.mix)) {
      var out = mk.mix.filter(obj).map(function (x) { return String(x.kind || x.type || 'noise') + ':' + round(+x.share || 0, 2); });
      if (mk.tilt !== undefined && mk.tilt !== null) out.push('tilt:' + (typeof mk.tilt === 'number' ? round(mk.tilt, 2) : String(mk.tilt)));
      if (mk.synth) out.push('synth:' + String(mk.synth));
      return out.join(' ') || null;
    }
    if (mk.kind || mk.type) return String(mk.kind || mk.type);
    var j = JSON.stringify(mk);
    return j.length > 120 ? j.slice(0, 120) : j;
  }
  /* Older stored rows (the store keeps its newest rows whole: js/core/store-merge.js) keep what calibration and the
     game read (time, exercise, dial, level, answers, condition, stage, planned accuracy, level rank, pitch gap, answer
     mode, arm, timing, room) and leave out the item-level strings (SLIM): clips, voices, maskers and their words, the
     noise mix, the bed and its offset, foil sources and typed kinds; trailing nulls go (readers take a missing column as
     null). Idempotent; a v1 row is left as it is. */
  var SLIM = ['clip', 'voice', 'maskers', 'maskerWords', 'masker', 'bed', 'bedOffset', 'src', 'kinds'];
  var SLIM_IX = SLIM.map(function (c) { return ROW_V2.indexOf(c); }).filter(function (i) { return i >= 0; });
  function slim(r) {
    if (!Array.isArray(r) || r.length <= ROW_V1.length) return r;
    var out = null, n = r.length;
    SLIM_IX.forEach(function (i) { if (i < r.length && r[i] !== null) { out = out || r.slice(); out[i] = null; } });
    var x = out || r;
    while (n > ROW_V1.length && x[n - 1] === null) n--;
    if (n < x.length) { out = (out || r.slice()).slice(0, n); }
    return out || r;
  }
  // the delivered room (Far): reverberation time (s) and direct-to-reverberant ratio at the talker (dB)
  function roomCols(m) { var ac = obj(m.acoustics) ? m.acoustics : null; return [ac ? round(ac.rt60, 2) : null, ac ? round(ac.drrDb, 2) : null]; }
  function m4cols(spec, result) {
    var q = spec.question || {}, slots = q.slots || [], rs = result.slots || [];
    var n = slots.length && slots[0].options ? slots[0].options.length : null;
    var src = rs.map(function (r, i) { var sl = slots[i]; return r && !r.correct && r.picked && sl && sl.src && sl.src[r.picked] ? sl.src[r.picked] : ''; }).join('|');
    var kinds = rs.map(function (r) { return r && r.kind ? r.kind : ''; }).join('|');
    return [result.mode || q.answered || null, n, spec.meta && spec.meta.catch ? 1 : 0, result.aside ? 1 : 0, typeof result.rt === 'number' ? Math.round(result.rt) : null,
      /[a-z]/.test(src) ? src : null, /[a-z]/.test(kinds) ? kinds : null];
  }

  /* ---- store v3 (Earshot 1.2; js/core/store-merge.js calls these for records at v2): nothing is dropped. The learner
     gains its 1.2 maps (ev: events ladder, scn: scene changes, evb: surprise dose blocks), empty; the log and the trial
     rows only change version (a 1.1 row lacks the 1.2 columns, which read as null; a set without `ev` had no events). */
  function learnerV3(rec) {
    if (!obj(rec)) return rec;
    var r = copy(rec);
    if (typeof r.v === 'number' && r.v >= 3) return r;
    r.v = 3;
    ['ev', 'scn', 'evb'].forEach(function (k) { if (!obj(r[k])) r[k] = {}; });
    return r;
  }
  function bump(rec) {
    if (!obj(rec)) return rec;
    var r = copy(rec);
    if (!(typeof r.v === 'number' && r.v >= 3)) r.v = 3;
    return r;
  }

  E.migrate = { learner: learner, log: logV2, trials: trials, row: row, daysFromLog: daysFromLog, VERSION: 3,
    v3: { learner: learnerV3, log: bump, trials: bump } };
  E.features = { row: makeRow, slim: slim, maskerText: maskerText, set: setCol, col: col, ROW_V1: ROW_V1, ROW_V2: ROW_V2, ROW_V3: ROW_V3, ROW_V4: ROW_V4, SLIM: SLIM };
})(typeof window !== 'undefined' ? window : globalThis);
