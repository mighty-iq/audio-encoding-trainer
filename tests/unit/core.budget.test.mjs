// One storage budget (RV11-code M1, the 1.0 review's M10; brief docs/dev/briefs/fix3-core.md task 2; 1.2: B-08, three
// years with the store v3 records, brief docs/dev/briefs/v1.2/shell12.md task 1): three simulated years
// of daily play written through the real store into a Storage that refuses anything past 2.5 M characters (keys and
// values, as browsers count). The first REAL days run the real planner, flow and trial rows on the data as built; the
// rest of the year repeats those days' sessions and rows at their own sizes, with the learner's growing maps at their
// caps (heard items, confusions, bed hearings, response times) and models of the other records at a daily player's
// pace: the game record (daily minutes, weekly nights, marks, seasons, yardsticks), weekly Lab check-ins, the diary, a
// test build's playtest lists and the session in progress written between trials; since 1.2 also the game window of
// recent scored trials (gbuf, west: the real compact rows of the REAL days), the v3 trial columns (lead, changes,
// events, tags, actions, notice, tension), surprise settings, pressure runs and Wild Nights. No write may fail, and
// all records together stay within the budget (ES.core.storeSchema.BUDGET_CHARS). Run: node tests/unit/run.mjs
// core.budget (BUDGET_DAYS=n for a shorter or longer run; BUDGET_PRINT=1 prints the sizes.)
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { makeLearner, respond, newDay, hear } from '../sim/learners.mjs';
import { makeStorage } from './run.mjs';

const CORE = ['js/core/util.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js'];
const QUOTA = 2500000, DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const DAYS = +(process.env.BUDGET_DAYS || 1095), REAL = Math.min(DAYS, 14), PRINT = process.env.BUDGET_PRINT === '1';

export function setup() {
  const ES = loadEngine({ realData: true, files: CORE.concat(ENGINE_FILES, ['js/game/data.js', 'js/game/migrate.js', 'js/game/core.js', 'js/game/window.js']) });
  ES.core.clock = ES.core.clock || { activeMs: () => 0 };
  return ES;
}
const copy = (x) => JSON.parse(JSON.stringify(x));
const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
const isoWeek = (t) => { const d = new Date(t), f = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return d.getUTCFullYear() + '-W' + String(1 + Math.round(((d - f) / DAY - 3 + (f.getUTCDay() + 6) % 7) / 7)).padStart(2, '0'); };

/** The learner's growing maps at the caps the engine and the store keep (the worst case for its size). */
function saturate(ES, st, now) {
  const ex5 = ['far', 'strange', 'repair', 'echo', 'crowd'], r = ES.core.rng('sat');
  st.items = st.items || {};
  ex5.forEach((ex) => {
    const k = {};
    for (let i = 0; i < 900; i++) k[(ES.core.hash(ex + ':' + i) >>> 0).toString(36)] = 30000 + i;
    st.items[ex] = { n: 30900, k, at: now };
  });
  st.conf = st.conf || {};
  for (let i = 0; i < 520; i++) st.conf['w' + (r.next() * 1e9 | 0).toString(36)] = ['cat', 'hat', 'bat', 'rat', 'mat', 'sat'];
  const M = ES.data.manifest.clips, w = Math.floor(now / (7 * DAY));
  st.bedx = st.bedx || {};
  Object.keys(M).filter((id) => M[id].kind === 'bed').forEach((id, i) => {
    const n = Math.max(1, Math.round((+M[id].dur || 10) / 0.5)), s = 'z'.repeat(n);
    st.bedx[id] = { w: w - (i % 5), c: [s, s, s], at: now };          // some recordings not heard for weeks
  });
  st.rt = st.rt || {};
  ES.engine.exercises.forEach((ex) => { st.rt[ex] = Array.from({ length: 200 }, (_, i) => 900 + (i * 37) % 2400); });
}
/** A game record after `day` days of a daily player (js/game/migrate.js fields; the game's own caps). */
function gameDay(ES, g, t, day) {
  const ver = 'v1.1.0 · d1 · ' + (ES.data.manifest.version || 'x');
  g.daily = g.daily || {};
  g.daily[utcDay(t)] = { ex: ['crowd', 'far', 'strange', 'repair'][day % 4], marks: '10110110', at: t, ver, practice: day % 9 === 0 ? [{ at: t + 600000, marks: '11110110' }] : [] };
  const days = Object.keys(g.daily).sort();
  if (days.length > 400) days.slice(0, days.length - 400).forEach((d) => { delete g.daily[d]; });
  const wk = isoWeek(t);
  g.weekly = g.weekly || {};
  const en = g.weekly[wk] = g.weekly[wk] || { v: 1, ver, stops: {}, done: 0, practice: [] };
  if (Object.keys(en.stops).length < 4) { en.stops[Object.keys(en.stops).length] = { marks: '101101', at: t }; en.done = Object.keys(en.stops).length; }
  g.marks = g.marks || {};
  if (Object.keys(g.marks).length < 160) g.marks['crowd.tmr.' + day] = { p: ['2026-01-05', '2026-01-07'], n: 400 + day, c: t, at: t };
  g.sure = (g.sure || []).concat([[t, 'far', 0.7, 0.62]]).slice(-60);
  g.firsts = g.firsts || {};
  g.firsts['far.dist' + (day % 40)] = day;
  g.yard = g.yard || {};
  if (day % 7 === 3) { const ex = ['crowd', 'far', 'strange', 'repair'][(day / 7 | 0) % 4]; const y = g.yard[ex] = g.yard[ex] || { tier: 1, runs: [] }; y.runs = y.runs.concat([{ at: t, tier: 1, k: 9, n: 12, run: y.runs.length }]).slice(-40); }
  g.seasons = g.seasons || {};
  if (day % 42 === 41) g.seasons['s' + day] = { at: t, ex: 'far', goal: 'far.dist', from: 2, to: 4, marks: 6, sittings: 38, voices: 21, venues: ['lecture', 'park'], text: 'A chapter of six weeks: six marks, four venues and twenty-one new voices.' };
  g.variety = g.variety || {};
  g.variety[wk] = { voices: 40 + day % 30, rooms: 12, kinds: ['babble', 'rev', 'mod', 'ambience'], conds: 18 };
  const vk = Object.keys(g.variety).sort(); if (vk.length > 10) vk.slice(0, vk.length - 10).forEach((k) => { delete g.variety[k]; });
}
/** The store v3 trial columns (CONTRACTS-v1.2 §2.4) at the sizes of an event-heavy player, added when the engine's row
    does not have them yet: lead (s), ch (changes on about a third), ev (events on about a quarter), tags, act, notice, tense. */
function v3cols(E, row, i) {
  if (row.length > E.features.ROW_V2.length) return row;
  const ev = i % 4 === 1, ch = i % 3 === 0;
  return row.concat([1.23, ch ? 'swell@1.42:0.8:+6|join@2.05' : null, ev ? 'horn@1.86:+9:135|impact@3.1:+6:250' : null,
    ev ? 'd1/3 a2/2 c3/4' : null, ev && i % 9 === 1 ? 'again' : null, ev && i % 12 === 1 ? 1 : null, ev && i % 16 === 1 ? 2 : null]);
}
/** The game window (R16, js/game/window.js): the REAL days' compact rows, time-shifted, through the game's own add(),
    which keeps each exercise's last P.keep; west: each exercise's estimates at the size the game writes them. */
function addWindow(ES, g, win, shift, t) {
  const W = ES.game.window;
  if (!W || !win) return;
  g.west = g.west || {};
  Object.keys(win).forEach((ex) => {
    W.add(g, ex, win[ex].map((row) => { const y = row.slice(); y[0] += shift; return y; }));
    const d = {};
    for (let i = 0; i < 9; i++) d[ex + '.dial' + i] = { m: 1.234 + i, s: 0.456, n: 150 };
    g.west[ex] = { at: t, d };
  });
}
function labRun(t, i) {
  return { id: 'run-' + t + '-' + i, probe: ['matrix', 'digits', 'twovoices', 'rooms'][i % 4], at: t, practice: false, kind: 'weekly', unit: 'dB', proc: 'matrix-2',
    form: 'B', est: { m: -6.2, s: 0.9 }, n: 20, trials: Array.from({ length: 20 }, (_, k) => [k, -6 + (k % 5), 4, 5, 0, 1830 + k, 3200 + k, 1234567 + k, 1, null]),
    edge: null, extra: { words: 100, sd: 1.1, n4: 12 }, hp: false, rv: 2, aborted: false, dev: 'd1a2b3c4d' };
}
function playtestDay(p, t, day) {
  const add = (list, n, f) => { for (let i = 0; i < n; i++) list.push(Object.assign({ id: list.length + '-' + t + '-' + i, at: t + i }, f(i))); };
  p.screens = p.screens || []; p.sets = p.sets || []; p.frames = p.frames || []; p.ratings = p.ratings || []; p.errors = p.errors || []; p.notes = p.notes || [];
  add(p.screens, 20, () => ({ name: 'play', ms: 12000 }));
  add(p.sets, 5, () => ({ ex: 'far', n: 24, correct: 17, activeMs: 210000, level: 3, demo: false, partial: false }));
  add(p.frames, 2, () => ({ screen: 'play', mean: 16.67, p95: 16.8, max: 17.1, n: 72, over: 0 }));
  add(p.ratings, 5, () => ({ ex: 'far', set: 2, fun: 4, clarity: 5, difficulty: 3 }));
  add(p.errors, 1, () => ({ kind: 'error', msg: 'TypeError: cannot read properties of null (reading length) in a test build', src: 'trialview.js', line: 120, stack: 'x'.repeat(400) }));
  if (day % 3 === 0) add(p.notes, 1, () => ({ screen: 'play:far:3', text: 'n'.repeat(200) }));
}

export const tests = {
  async 'M1 and B-08: three years of daily play stay within one storage budget under a 2.5 M-character quota, no write failing'(ES, assert) {
    if (ES.data.__fixture) return;
    const E = ES.engine, ST = ES.core.store, SC = ES.core.storeSchema, BUDGET = SC.BUDGET_CHARS;
    assert.ok(BUDGET > 0 && BUDGET < QUOTA, 'a budget under the quota: ' + BUDGET);
    const storage = makeStorage({ quota: QUOTA });
    await ST.init({ storage, force: true });
    assert.equal(ST.status().budget, BUDGET, 'the near-full mark is the budget');
    let peak = 0, peakAt = null, writes = 0;
    const failed = [], sizes = [];
    const total = () => { let n = 0; for (const [k, v] of storage._map) n += k.length + v.length; return n; };
    const write = (what, ok) => {
      writes++;
      const st = ST.status(), tot = total();
      if (!ok || !st.saved || st.lastError) failed.push(what + ' (' + st.lastError + ', ' + tot + ' characters)');
      if (tot > peak) { peak = tot; peakAt = what; }
    };
    const r = ES.core.rng('budget'), S = makeLearner(ES, 3, r.fork('who'));
    let now = DAY0;
    const lr = E.learner.create(null, () => now); lr.state.seed = 'budget'; E.learner = lr;
    const days = [];
    let snapMax = null, game = null, lab = 0;
    // 1. REAL days through the planner, flow and the trial rows; the session record written between trials
    for (let day = 0; day < REAL; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY); now = DAY0 + day * DAY;
      const plan = E.planner.session({ learner: lr, log: ST.peek('log'), now, mode: 'edge', rng: r.fork('plan' + day) });
      const sid = 's' + day, sess = { id: sid, start: now, end: now, activeMs: 0, mode: 'edge', sets: [] }, day0 = { sess: null, sets: [], win: {} };
      for (const st of plan.sets) {
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'b:' + day + ':' + sess.sets.length, kind: st.kind, hint: st.hint, avoidVoices: st.avoidVoices,
          daysAway: st.daysAway, trials: st.trials, role: st.role, packs: plan.phase });
        let spec, n = 0, c = 0;
        const rows = [], results = [];
        while ((spec = E.flow.next(sc))) {
          const { picks } = respond(S, spec, 0); now += 7000;
          const ans = E.flow.answer(sc, spec, { picks });
          rows.push(v3cols(E, E.features.row(spec, ans.result, now), n));
          const wr = ES.game.window && ES.game.window.compact(spec, ans.result, now);
          if (wr) (day0.win[wr.ex] = day0.win[wr.ex] || []).push(wr.row);
          results.push({ correct: !!ans.result.correct, prop: ans.result.prop, level: spec.setting.dials[spec.setting.focus], focus: spec.setting.focus, rt: 1800 });
          if (ans.listen) { const b = E.flow.listen(sc); if (b && b.n) { hear(S, st.exId, b.n); E.flow.heard(sc, b, b.n); now += b.n * 4500; } }
          n++; if (ans.result.correct) c++;
          if (n % 6 === 0) {
            const snap = E.flow.snapshot(sc);
            if (!snapMax || JSON.stringify(snap).length > JSON.stringify(snapMax).length) snapMax = snap;
            write('session', ST.set('session', { v: 1, id: sid, at: now, start: sess.start, mode: 'edge', setIndex: sess.sets.length, log: sess, rows,
              sets: sess.sets.map((x, i) => ({ index: i, exId: x.ex, n: x.n, finished: true, results: [], entry: x })).concat([{ index: sess.sets.length, exId: st.exId, n: st.trials, results, snap }]) }));
          }
        }
        const entry = Object.assign({ ex: st.exId, n, correct: c, activeMs: n * 7000 }, E.flow.end(sc));
        sess.sets.push(entry); sess.end = now; sess.answered = sess.sets.reduce((a, x) => a + x.n, 0);
        write('learner', ST.set('learner', lr.state));
        write('log', ST.update('log', (rec) => { rec.sessions = (rec.sessions || []).filter((x) => x.id !== sid).concat([copy(sess)]); }));
        write('trials', ST.update('trials', (rec) => { rec.rows = (rec.rows || []).concat(rows); }));
        day0.sets.push({ rows, results });
      }
      write('session', ST.set('session', { v: 1, id: '' }));
      day0.sess = copy(sess);
      days.push(day0);
    }
    // 2. the rest of the year: those days again at their sizes, the learner's maps at their caps, the other records
    saturate(ES, lr.state, now);
    for (let day = 0; day < DAYS; day++) {
      const t = DAY0 + day * DAY + 3600000;
      if (day >= REAL) {
        const src = days[day % REAL], shift = (day - (day % REAL)) * DAY, sid = 's' + day;
        const sess = copy(src.sess); sess.id = sid; sess.start += shift; sess.end += shift;
        // the day's rows in one write (the app writes each set's: the caps hold after every write either way)
        const rows = [].concat(...src.sets.map((x) => x.rows.map((row) => { const y = row.slice(); y[0] += shift; return y; })));
        write('session', ST.set('session', { v: 1, id: sid, at: sess.start, start: sess.start, mode: 'edge', setIndex: 0, log: sess, rows: rows.slice(0, src.sets[0].rows.length),
          sets: [{ index: 0, exId: sess.sets[0].ex, n: src.sets[0].rows.length, results: src.sets[0].results, snap: snapMax }] }));
        write('trials', ST.update('trials', (rec) => { rec.rows = (rec.rows || []).concat(rows); }));
        now = sess.end;
        if (day % 7 === 0) {                     // the learner at its caps does not grow: a weekly write shows it holds
          lr.state.n += 560;
          Object.keys(lr.state.dials || {}).forEach((k) => { lr.state.dials[k].at = now; });
          write('learner', ST.set('learner', lr.state));
        }
        write('log', ST.update('log', (rec) => { rec.sessions = (rec.sessions || []).concat([sess]); }));
        write('session', ST.set('session', { v: 1, id: '' }));
      }
      write('game', ST.update('game', (g) => { game = g; gameDay(ES, g, t, day); addWindow(ES, g, days[day % REAL].win, (day - (day % REAL)) * DAY, t); }));
      // store v3 (1.2): surprises switched on in week 3, stops now and then, a pressure run every third day, a weekly Wild Night
      if (day === 20 || day % 90 === 45) write('profile', ST.update('profile', (p) => { const sp = p.settings.surprise; Object.assign(sp, { mode: 'full', at: t, myCall: 'Juniper', sampleAt: t, briefedAt: t });
        ['crowds', 'distance', 'talkers', 'memory'].forEach((f) => { sp.unlocked[f] = sp.unlocked[f] || new Date(t).toDateString(); }); if (day % 90 === 45) sp.stops = sp.stops.concat([t]); }));
      if (day % 3 === 1) write('pressure', ST.update('pressure', (r) => { r.goal = { ex: 'crowd', target: 0.7, at: t };
        r.runs.push({ id: 'p' + day, at: t, day: new Date(t).toDateString(), ex: ['crowd', 'far', 'repair', 'conversation'][day % 4], target: 0.7, got: 12 + day % 6, n: 18, pass: day % 2 === 0, counted: true, ev: 6, tense: [2, 1] }); }));
      if (day % 7 === 6) write('wild', ST.update('wild', (r) => { r.weeks[isoWeek(t)] = { at: t, n: 24, correct: 17, ev: 9, kinds: ['horn', 'impact', 'siren', 'cheer'], places: 6, best: 0.71, ver: 'v1.2.0' }; }));
      if (day % 7 === 5) {
        write('lab', ST.update('lab', (rec) => { rec.runs = (rec.runs || []).concat([0, 1, 2, 3].map((i) => labRun(t, lab++))); }));
        write('diary', ST.update('diary', (d) => { d.entries = (d.entries || []).concat([{ week: isoWeek(t), at: t, items: Array.from({ length: 8 }, (_, i) => ({ id: 'q' + i, v: 1 + (i + day) % 5 })) }]); }));
      }
      write('playtest', ST.update('playtest', (p) => { playtestDay(p, t, day); }));
      if (PRINT && (day % 60 === 0 || day === DAYS - 1)) {
        const o = {}; for (const [k, v] of storage._map) o[k.replace('earshot.v1.', '')] = v.length;
        sizes.push('day ' + day + ': ' + total() + ' ' + JSON.stringify(o));
      }
    }
    if (PRINT) console.log('  ' + sizes.join('\n  ') + '\n  peak ' + peak + ' at ' + peakAt + ', ' + writes + ' writes');
    assert.deepEqual(failed.slice(0, 5), [], failed.length + ' of ' + writes + ' writes failed');
    assert.ok(peak <= BUDGET, 'all records together stay within the budget: peak ' + peak + ' (' + peakAt + ') of ' + BUDGET);
    assert.equal(ST.status().nearFull, false, 'never near full');
    // what the year left: the ring of rows full (newest whole, older slimmed), a year of sessions, each exercise's
    // newest sets whole for the plateau check
    const rows = ST.peek('trials').rows, log = ST.peek('log').sessions;
    if (DAYS >= 120) {
      assert.equal(rows.length, 3000, 'the ring keeps 3,000 rows');
      const ROW = E.features.ROW_V2, ci = ROW.indexOf('clip');
      assert.ok(rows.slice(-100).filter((x) => x[ci] !== undefined && x[ci] !== null).length >= 50, 'the newest rows are whole (their clips kept)');
      assert.ok(rows[0].length < ROW.length || rows[0][ci] === null, 'older rows are slimmed');
      assert.ok(rows.every((x) => typeof x[0] === 'number' && typeof x[1] === 'string' && x.length >= 7), 'every row keeps time, exercise, dial, level and answers');
    }
    if (PRINT) console.log('  rows ' + rows.length + ', sessions ' + log.length + ', lab runs ' + ST.peek('lab').runs.length + ' (' + ST.peek('lab').runs.filter((x) => x.slim).length + ' slim)');
    assert.ok(log.length >= Math.min(DAYS, 365), 'a year of sessions kept: ' + log.length);
    assert.equal(log.filter((s) => s.c !== 1).length, Math.min(log.length, SC.KEEP_FULL), 'the newest sessions are whole');
    const per = {};
    for (let i = log.length - 1; i >= 0; i--) (log[i].sets || []).forEach((t) => { per[t.ex] = per[t.ex] || []; per[t.ex].push(t); });
    Object.keys(per).forEach((ex) => per[ex].slice(0, SC.KEEP_SETS).forEach((t) => assert.ok(t.end || t.foci || t.avg, ex + ': its newest sets stay whole')));
    assert.ok(Object.keys(ST.peek('learner').conf || {}).length <= SC.CONF_KEEP, 'confusions capped');
    assert.ok(game && Object.keys(game.daily).length <= 400);
  }
};
