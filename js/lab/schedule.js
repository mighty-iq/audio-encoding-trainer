/* ES.lab.schedule(state) → {phase, baseline, due, next, extra, todayDone} (CONTRACTS §11; PLAN §8; 1.1 E5). Pure.
   Baseline: after the first training session, one block a day (≈ 5–10 min) over six blocks. 1.1 (E5): sentence probes
   count from their third run, Digits and the others from their second (Yund & Woods 2010; Smits 2013), so Matrix,
   Two voices and Open sentences start with two practice runs; the core probes (Matrix, Digits, Two voices) then get
   two measured runs, the others one. New voice and Story start in the last block; their measured run comes at their
   first turn in the weekly rotation.
   Weekly check-in (≈ 8–12 min) once ≥ 6.5 days have passed since the last one: Matrix and Two voices every week, one
   rotating probe (of Digits, Rooms, New voice, Story, Open sentences and Space, the last only with headphones: the one
   that has waited longest) and the Diary. A rotating probe that has started but has no measured run yet keeps the
   rotating slot until it has one (one run a week), which is how players who finished the 1.0 baseline meet the 1.1
   probes. While the Matrix verdict is
   not yet "clear", for at most the first 8 check-ins, the check-in holds a second Matrix run (≈ 3 min; lead decision
   2026-11-26). After 14 days or more away, the next check-in is a retention check. Nothing here ever blocks
   training: due items are suggestions, reminders carry no penalty.
   state = {runs:[lab runs], diary:{entries}, sessions:[log sessions], now, dayKey(ms), weekKey(ms), available(id),
            trend(id)?} — dayKey/weekKey default to UTC keys when absent (Node tests pass their own). MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var DAY = 864e5;
  var BLOCKS = [
    [['matrix', 1], ['digits', 1]],
    [['matrix', 2], ['digits', 2], ['twovoices', 1]],
    [['matrix', 3], ['digits', 3], ['twovoices', 2]],
    [['matrix', 4], ['twovoices', 3], ['open', 1]],
    [['twovoices', 4], ['open', 2], ['rooms', 1], ['diary', 1]],
    [['open', 3], ['rooms', 2], ['newvoice', 1], ['story', 1]]
  ];
  // the 1.0 baseline: a player who finished it (or reached a weekly check-in) meets the 1.1 probes in the rotation
  var BLOCKS_10 = [['matrix', 3], ['digits', 3], ['twovoices', 3], ['rooms', 2], ['newvoice', 2], ['story', 2], ['diary', 1]];
  // 1.2: New places (F3; while held-out places are left) and Story through surprises (F4; with Surprises on) join the
  // rotation; Through (F1) has a plan of its own (schedule.through), paced by the surprise dose blocks
  var ROTATION = ['digits', 'rooms', 'newvoice', 'story', 'open', 'space', 'newplace', 'storyev'];
  var EVERY_WEEK = ['matrix', 'twovoices'];
  var DOUBLE_WEEKS = 8;   // the second Matrix run is part of the first 8 check-ins while its verdict is not clear

  function utcDay(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function utcWeek(ms) { var d = new Date(ms), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); return 'w' + Math.floor((t / DAY + 3) / 7); }
  function minutes(id) { var p = L.probes && L.probes[id]; return p ? p.minutes : 2; }
  function practiceRuns(id) { var p = L.probes && L.probes[id]; return p && typeof p.practiceRuns === 'number' ? p.practiceRuns : (id === 'diary' ? 0 : 1); }
  /** The k-th run of a probe (1-based) is practice while k ≤ its practice runs (E5). */
  function roleOf(id, k) { return k <= practiceRuns(id) ? 'practice' : 'measured'; }

  function schedule(state) {
    var st = state || {}, now = st.now || Date.now(), dayKey = st.dayKey || utcDay, weekKey = st.weekKey || utcWeek;
    var avail = st.available || function (id) { var p = L.probes && L.probes[id]; return !!(p && p.available().ok); };
    var procOf = L.procOf || function (id) { var p = L.probes && L.probes[id]; return p ? p.proc : null; };
    // runs of the probe's current procedure give the roles (a new procedure starts with its own practice runs), while
    // the baseline and the check-in history count runs of any procedure: when Two voices switches to its weekly form
    // (E2) a player past the baseline stays past it and meets the new form in the weekly check-ins
    var allRuns = (st.runs || []).filter(function (r) { return r && !r.aborted && r.probe; });
    var runs = allRuns.filter(function (r) { return !r.proc || !procOf(r.probe) || r.proc === procOf(r.probe) || st.anyProc; });
    var everWeekly = allRuns.some(function (r) { return r.kind === 'weekly' || r.kind === 'retention'; });
    var diary = ((st.diary && st.diary.entries) || []).filter(function (e) { return e && e.at; });
    var sessions = (st.sessions || []).filter(function (s) { return s && !s.demo && (s.activeMs || 0) > 0; });
    var count = {}, countAny = {}, countBefore = {}, today = dayKey(now);
    var lastAt = {};
    runs.forEach(function (r) { count[r.probe] = (count[r.probe] || 0) + 1; });
    allRuns.forEach(function (r) {
      countAny[r.probe] = (countAny[r.probe] || 0) + 1; if (!(lastAt[r.probe] >= r.at)) lastAt[r.probe] = r.at;
      if (dayKey(r.at) < today) countBefore[r.probe] = (countBefore[r.probe] || 0) + 1;
    });
    count.diary = Math.max(count.diary || 0, diary.length); countAny.diary = Math.max(countAny.diary || 0, diary.length);
    var out = { phase: 'start', baseline: null, due: null, next: null, extra: [], todayDone: false };

    // ---- baseline progress (unavailable probes are left out until their materials arrive)
    var steps = [], doneN = 0, total = 0, firstOpen = -1, openBefore = -1;
    BLOCKS.forEach(function (b, bi) {
      b.forEach(function (s) {
        var ok = avail(s[0]), done = (countAny[s[0]] || 0) >= s[1];
        steps.push({ probe: s[0], k: s[1], role: s[0] === 'diary' ? 'measured' : roleOf(s[0], s[1]), block: bi, done: done, available: ok });
        if (!ok) return;
        total++; if (done) doneN++;
        else if (firstOpen < 0) firstOpen = bi;
        if (openBefore < 0 && (countBefore[s[0]] || 0) < s[1]) openBefore = bi;
      });
    });
    var baselineRuns = allRuns.filter(function (r) { return r.kind === 'baseline'; });
    // fix3-ui (FRESH-B M3): today's block is done only once every run of it is in. A run ended without saving leaves no
    // record, so the block that today's runs worked on stays open until its other runs are done (any later day too).
    var ranToday = baselineRuns.some(function (r) { return dayKey(r.at) === today; });
    var blockToday = ranToday && !(firstOpen >= 0 && firstOpen === openBefore);
    // a player who finished the 1.0 baseline or already reached the weekly check-ins is past the baseline: the 1.1
    // probes come to them through the rotation (practice runs first), never as new baseline blocks
    var done10 = BLOCKS_10.every(function (s) { return !avail(s[0]) || (countAny[s[0]] || 0) >= s[1]; });
    out.baseline = { done: doneN, total: total, complete: total > 0 && (doneN >= total || everWeekly || done10), steps: steps, block: firstOpen, blocks: BLOCKS.length };
    out.todayDone = blockToday;

    // no listening probe has its materials yet: offer only this week's diary, and say why
    var listening = steps.some(function (x) { return x.available && x.probe !== 'diary'; });
    if (!listening) {
      out.phase = 'waiting';
      var wkNow = weekKey(now), answered = diary.some(function (e) { return e.week === wkNow || weekKey(e.at) === wkNow; });
      if (!answered && avail('diary')) {
        out.due = { kind: 'weekly', title: 'This week’s diary', items: [{ probe: 'diary', role: 'measured', minutes: minutes('diary') }], minutes: minutes('diary'),
          note: 'The listening check-ins arrive with their probe voices in a later build; the diary works now.' };
      } else {
        out.next = { kind: 'waiting', text: 'The listening check-ins arrive with their probe voices in a later build. ' + (answered ? 'This week’s diary is done.' : '') };
      }
      return out;
    }
    if (!sessions.length && !allRuns.length) {
      out.next = { kind: 'baseline', text: 'Your baseline starts after your first training session: one short block a day, ' + BLOCKS.length + ' blocks in all.' };
      return out;
    }
    if (!out.baseline.complete) {
      out.phase = 'baseline';
      if (blockToday) {
        out.next = { kind: 'baseline', inDays: 1, text: 'Today’s baseline block is done. The next one opens tomorrow (any later day works too).' };
        return out;
      }
      var items = steps.filter(function (s) { return s.block === firstOpen && !s.done && s.available; }).map(function (s) {
        return { probe: s.probe, role: s.role, minutes: minutes(s.probe) };
      });
      out.due = { kind: 'baseline', title: 'Baseline block ' + (firstOpen + 1) + ' of ' + BLOCKS.length, items: items,
        minutes: items.reduce(function (a, it) { return a + it.minutes; }, 0), resume: ranToday,
        note: (ranToday ? 'Today’s block goes on where it stopped. ' : '') +
          (items.some(function (it) { return it.role === 'practice'; }) ? 'First runs are practice: they get you used to the task and do not count.' : 'These runs set your baseline.') };
      return out;
    }

    // ---- weekly check-ins
    out.phase = 'weekly';
    var weekly = allRuns.filter(function (r) { return r.kind === 'weekly' || r.kind === 'retention'; });
    var lastBase = Math.max.apply(null, baselineRuns.map(function (r) { return r.at; }).concat([0]));
    var lastCheck = Math.max.apply(null, weekly.map(function (r) { return r.at; }).concat([lastBase]));
    var lastActive = Math.max.apply(null, sessions.map(function (s) { return s.end || s.start || 0; }).concat(allRuns.map(function (r) { return r.at; })));
    var nWeeks = {}; weekly.forEach(function (r) { nWeeks[dayKey(r.at)] = 1; });
    var wIndex = Object.keys(nWeeks).length, checkToday = weekly.some(function (r) { return dayKey(r.at) === today; });
    var since = (now - lastCheck) / DAY;
    out.todayDone = checkToday || blockToday;
    if (since >= 6.5 && !checkToday) {
      var mTrend = typeof st.trend === 'function' && avail('matrix') ? st.trend('matrix') : null;
      var twice = avail('matrix') && wIndex < DOUBLE_WEEKS && !(mTrend && mTrend.verdict === 'clear');
      var list = EVERY_WEEK.slice();
      if (twice) list.push('matrix:2');
      // a probe that has started but has no measured run yet keeps the slot (one run a week); else the probe that has
      // waited longest (never run first, ties in ROTATION order)
      var held = ROTATION.filter(function (id) { var c = count[id] || 0; return avail(id) && c >= 1 && c <= practiceRuns(id); })[0];
      var waited = ROTATION.filter(avail).map(function (id, k) { return { id: id, k: k, at: lastAt[id] || 0 }; }).sort(function (a, b) { return a.at - b.at || a.k - b.k; })[0];
      if (held || waited) list.push(held || waited.id);
      var thisWeek = weekKey(now), diaryDone = diary.some(function (e) { return e.week === thisWeek || weekKey(e.at) === thisWeek; });
      if (!diaryDone) list.push('diary');
      var its = list.filter(function (id) { return avail(id.split(':')[0]); }).map(function (id) {
        if (id === 'matrix:2') return { probe: 'matrix', role: 'measured', minutes: minutes('matrix'), second: true };
        return { probe: id, role: roleOf(id, (count[id] || 0) + 1), minutes: minutes(id) };
      });
      var away = (now - lastActive) / DAY >= 14 || since >= 21;
      out.due = { kind: away ? 'retention' : 'weekly', title: away ? 'Welcome back: a retention check' : 'Weekly check-in ' + (wIndex + 1),
        items: its, minutes: its.reduce(function (a, it) { return a + it.minutes; }, 0), twice: twice,
        note: (away ? 'A check after a break shows how much of your gain held. There is nothing to catch up on.' : 'Same voices you never train with, in new combinations every time.') +
          (twice ? ' The Matrix runs twice until its trend reads clear (at most for your first ' + DOUBLE_WEEKS + ' check-ins): two runs steady each check-in, so a real gain reads clear sooner (in our simulations about 7 in 10 times by the fourth check-in, against 5 in 10 with one run).' : '') };
      return out;
    }
    var inDays = Math.max(1, Math.ceil(6.5 - since));
    out.next = { kind: 'weekly', inDays: inDays, text: checkToday ? 'This week’s check-in is done. The next one opens in ' + inDays + ' days; any day after that works.'
      : 'Next check-in opens in ' + inDays + (inDays === 1 ? ' day' : ' days') + '; any day after that works.' };
    // a second Matrix run sharpens a trend that is not clear yet (optional, once per day)
    if (checkToday && typeof st.trend === 'function') {
      var tr = st.trend('matrix'), mToday = runs.filter(function (r) { return r.probe === 'matrix' && dayKey(r.at) === today; }).length;
      if (tr && tr.ok && tr.verdict !== 'clear' && mToday < 2 && avail('matrix')) {
        out.extra.push({ probe: 'matrix', role: 'measured', minutes: minutes('matrix'), why: 'One more Matrix run today narrows the likely range of your trend.' });
      }
    }
    return out;
  }

  /* 1.2 F1: the Through check's own plan (CONTRACTS-v1.2 §2.6; PLAN-v1.2 C6; R18 §6.4). Once Surprises are on: a
     practice run and a first measured run (best before the first surprise sessions, so the baseline shows where the
     player starts; a run made later records how many surprise sessions came first), a second baseline run on another
     day, then one run after each block of 6–8 days with surprises (engine composure.block: due; it counts sitting days
     with at least one surprise trial, RV12-claims C12-10), which starts the next block. Never required, never blocking training. state as for schedule(), plus block ({k, n, need, due}).
     → {due, next, runs, measured, block} or null while the check is not open (Surprises off, no materials). */
  function through(state) {
    var st = state || {}, now = st.now || Date.now(), dayKey = st.dayKey || utcDay;
    var avail = st.available || function (id) { var p = L.probes && L.probes[id]; return !!(p && p.available().ok); };
    var procOf = L.procOf || function (id) { var p = L.probes && L.probes[id]; return p ? p.proc : null; };
    if (!(L.probes && L.probes.through) || !avail('through')) return null;
    var runs = (st.runs || []).filter(function (r) { return r && !r.aborted && r.probe === 'through' && (!r.proc || r.proc === procOf('through')); });
    var pr = practiceRuns('through'), measured = Math.max(0, runs.length - pr), today = dayKey(now), b = st.block || null;
    var ranToday = runs.some(function (r) { return dayKey(r.at) === today; }), min = minutes('through');
    var item = function (role) { return { probe: 'through', role: role, minutes: min }; };
    var out = { due: null, next: null, runs: runs.length, measured: measured, block: b };
    var due = function (title, items, note) { out.due = { kind: 'through', title: title, items: items, minutes: items.length * min, note: note }; };
    if (runs.length < pr) {
      due('Through: your baseline', [item('practice'), item('measured')], 'A practice run, then your first measured run' +
        (b && (b.n || b.k) ? '.' : ', best before your first sessions with surprises, so the baseline shows where you start.') + ' A second baseline run follows on another day.');
    } else if (measured < 1) {
      due('Through: baseline run', [item('measured')], 'Your first measured Through run. A second baseline run follows on another day.');
    } else if (measured < 2) {
      if (ranToday) out.next = { kind: 'through', inDays: 1, text: 'The second Through baseline run opens tomorrow (any later day works too).' };
      else due('Through: second baseline run', [item('measured')], 'Two baseline runs make the starting point steadier.');
    } else if (b && b.due) {
      due('Through: after your block', [item('measured')], 'You finished a block of ' + (b.need || b.n) + ' days with surprises. This check uses sudden sounds you never train with, so it tests whether finding the voice again carries over: one run is a rough reading, and the runs after each block build your trend.');
    } else {
      var left = b && b.need ? Math.max(1, b.need - (b.n || 0)) : null;
      out.next = { kind: 'through', text: left ? 'Next Through check after ' + left + ' more ' + (left === 1 ? 'day' : 'days') + ' with surprises (' + (b.n || 0) + ' of ' + b.need + ' in this block).'
        : 'Next Through check after your next block of days with surprises.' };
    }
    return out;
  }

  L.schedule = schedule;
  L.schedule.through = through;
  L.schedule.BLOCKS = BLOCKS;
  L.schedule.ROTATION = ROTATION;
  L.schedule.EVERY_WEEK = EVERY_WEEK;
  L.schedule.DOUBLE_WEEKS = DOUBLE_WEEKS;
})(typeof window !== 'undefined' ? window : globalThis);
