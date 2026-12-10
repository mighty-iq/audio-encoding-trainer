// Lab 1.1 (CONTRACTS-v1.1 §10, PLAN-v1.1 E1–E5): typed keyword scoring, the open-set check (level rank roved, items
// never repeat), the headphone spatial-release check (difference score), the E5 ledger and practice rules, response
// times on one device (E3), the drift allowance of the verdict, and the 1.1 pooled export (B6 rows, B7 arm, devices).
import { labScripts } from './lab-scripts.mjs';
export const scripts = labScripts(['js/lab/schedule.js', 'js/lab/records.js', 'js/lab/export.js', 'js/engine/migrate.js', 'js/engine/typed.js']);

const DAY = 864e5, T0 = Date.UTC(2026, 10, 2, 18, 0);
function drive(ES, id, form, opts, resp) {
  const run = ES.lab.probes[id].make(form, ES.core.rng('v11:' + id + ':' + form), opts || {});
  const trials = [];
  let t, n = 0;
  while ((t = run.next())) { trials.push(t); run.record(t, resp(t, n++)); if (n > 200) throw new Error('runaway ' + id); }
  return { run, trials, fin: run.finish() };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);

export const tests = {
  'typed scoring (fallback): exact, numbers, plurals, homophones, slips; a different known word is wrong; one typed word per keyword'(ES, assert) {
    const T = ES.lab.typed, ok = (text, keys) => T.local(text, keys).items.map((x) => (x.ok ? x.kind : '-')).join(' ');
    assert.equal(ok('There are 3 hydrogen isotopes', ['three', 'hydrogen', 'isotopes']), 'number exact exact');
    assert.equal(ok('known by 1945', ['known', 'nineteen', 'forty', 'five']), 'exact number number number', 'a year reads as nineteen forty five');
    assert.equal(ok('five hundred', ['500']), '-', 'keywords are words; digits are typed, not keys');
    assert.equal(ok('500 billion years', ['five', 'hundred', 'billion', 'years']), 'number number exact exact');
    assert.equal(ok('the isotope', ['isotopes']), 'plural');
    assert.equal(ok('the candles', ['candle']), 'plural');
    assert.equal(ok('they were over there', ['their']), 'homophone');
    assert.equal(ok('the frnt door was lockd', ['front', 'door', 'locked']), 'typo exact typo');
    assert.equal(ok('breathles', ['breathless']), 'typo');
    assert.equal(ok('the door', ['dark']), '-', 'a known word is never a slip for another');
    assert.equal(ok('cat', ['cot']), '-', 'short words must be exact');
    assert.equal(ok('very', ['very', 'very']), 'exact -', 'one typed word feeds one keyword');
    assert.equal(ok('very very', ['very', 'very']), 'exact exact');
    assert.equal(ok('', ['house']), '-');
    assert.equal(T.local('', ['house']).items[0].kind, 'missing');
    assert.equal(ok('DOOR, House!', ['house', 'door']), 'exact exact', 'case and punctuation do not matter; order does not matter');
    assert.equal(T.local('the house was dark', ['house', 'dark', 'door']).k, 2);
  },
  'typed scoring: the engine scorer is used when it exists and answers in shape; otherwise the fallback'(ES, assert) {
    const T = ES.lab.typed, E = ES.engine = ES.engine || {};
    const save = E.score, saveT = E.typed;
    try {
      // the engine's sentence form (js/engine/typed.js scoreLine) comes first
      let s0 = T.scoreKeys('the HOUSE was drak', ['house', 'dark', 'door']);
      assert.equal(s0.scorer, 'engine'); assert.equal(s0.k, 2);
      assert.deepEqual(s0.items.map((x) => x.ok), [true, true, false]);
      const guess = T.scoreKeys('house dark door hat cat mat rat bat sat pat vat', ['house'], { words: ['the', 'house'] });
      assert.equal(guess.scorer, 'engine'); assert.equal(guess.k, 1);
      E.typed = undefined;
      E.score = { typedKeys: (text, keys) => keys.map((k) => ({ correct: text.indexOf(k) >= 0, matched: k, kind: 'exact' })) };
      let r = T.scoreKeys('a dark house', ['house', 'door']);
      assert.equal(r.scorer, 'engine'); assert.equal(r.k, 1);
      E.score = { typed: (text, slot) => ({ correct: text.split(' ').indexOf(slot.answer) >= 0, matched: slot.answer, kind: 'exact' }) };
      r = T.scoreKeys('very', ['very', 'very']);
      assert.equal(r.scorer, 'engine'); assert.equal(r.k, 1, 'per-keyword answers keep one typed word per keyword');
      E.score = { typedKeys: () => 'nonsense' };
      r = T.scoreKeys('a dark house', ['house', 'door']);
      assert.equal(r.scorer, 'lab', 'a wrong shape falls back'); assert.equal(r.k, 1);
      E.score = { typedKeys: () => { throw new Error('boom'); } };
      assert.equal(T.scoreKeys('house', ['house']).scorer, 'lab', 'an error falls back');
    } finally { E.score = save; E.typed = saveT; }
  },
  'E1 with the engine scorer: a list of guesses gains nothing; a sentence typed in full catches every keyword'(ES, assert) {
    const run = ES.lab.probes.open.make(0, ES.core.rng('eng'), {});
    const t = run.next();
    const all = run.record(t, { text: t.meta.text });
    assert.equal(all.k, t.answer.length);
    const t2 = run.next(), spray = ES.data.vocab.openProbe.map((x) => x.text).join(' ');
    const r2 = run.record(t2, { text: spray });
    assert.ok(r2.k < t2.answer.length, 'typing every sentence does not catch every keyword: ' + r2.k + ' of ' + t2.answer.length);
    assert.equal(run.finish().extra.engineScorer, 1);
  },
  'E1 open sentences: four other talkers whose levels rove; together they sit at −SNR; the reader starts 0.6–0.9 s in'(ES, assert) {
    const L = ES.lab, X = L.materials.idx(), P = L.probes.open;
    assert.equal(P.proc, 'open-1'); assert.equal(P.practiceRuns, 2);
    const ranks = {};
    for (let f = 0; f < 4; f++) {
      const { trials } = drive(ES, 'open', f, {}, (t) => ({ text: t.level > 0 ? t.meta.text : '' }));
      trials.forEach((t) => {
        const tg = t.audio.parts.filter((p) => p.role === 'target'), ms = t.audio.parts.filter((p) => p.role === 'masker');
        assert.equal(tg.length, 1); assert.ok(X.open.index[tg[0].clip] !== undefined, 'the target is an open-set sentence');
        assert.ok(tg[0].at >= 0.6 && tg[0].at <= 0.9, 'lead ' + tg[0].at);
        const talkers = t.meta.voices.slice(1), sexT = ES.data.voices[t.meta.voices[0]].sex;
        assert.equal(talkers.length, 4);
        assert.equal(talkers.filter((v) => ES.data.voices[v].sex === sexT).length, 2, 'two talkers of the reader\'s sex, two of the other');
        assert.ok(talkers.every((v) => X.crowd.voices.indexOf(v) >= 0));
        const power = sum(t.meta.levels.map((l) => Math.pow(10, l / 10)));
        assert.ok(Math.abs(10 * Math.log10(power) + t.level) < 0.05, 'talkers together at −SNR: ' + (10 * Math.log10(power)) + ' vs ' + -t.level);
        const end = tg[0].at + ES.data.manifest.clips[tg[0].clip].dur;
        talkers.forEach((v, j) => {
          const mine = ms.filter((p) => ES.data.manifest.clips[p.clip].voice === v);
          assert.ok(mine.length >= 1 && mine.every((p) => p.db === t.meta.levels[j]), 'one level per talker');
          const last = Math.max(...mine.map((p) => p.at + ES.data.manifest.clips[p.clip].dur));
          assert.ok(last >= end, 'each talker covers the sentence to its end');
        });
        assert.ok(t.meta.levelRank >= 1 && t.meta.levelRank <= 5);
        ranks[t.meta.levelRank] = (ranks[t.meta.levelRank] || 0) + 1;
        assert.equal(t.ui.kind, 'typed');
        assert.deepEqual(t.answer, ES.data.vocab.openProbe[X.open.index[tg[0].clip]].keys.map((k) => ES.data.vocab.openProbe[X.open.index[tg[0].clip]].words[k]));
      });
    }
    // the level rank roves: near the SNRs where good listeners end up the reader is sometimes the loudest voice and
    // sometimes not, at the same planned SNR (no fixed rank to follow)
    const at = { hi: [0, 0], lo: [0, 0] };
    for (let s = 0; s < 60; s++) {   // a listener whose threshold is near −4 dB keeps the track between about −8 and 0 dB
      const { trials } = drive(ES, 'open', 100 + s, {}, (t) => ({ text: t.level > -4 ? t.meta.text : '' }));
      trials.forEach((t) => { const k = t.level >= -3 && t.level <= 0 ? 'hi' : t.level >= -8 && t.level <= -4 ? 'lo' : null; if (k) at[k][t.meta.levelRank === 1 ? 0 : 1]++; });
    }
    Object.keys(at).forEach((k) => assert.ok(at[k][0] >= 5 && at[k][1] >= 5, (k === 'hi' ? '−3 to 0 dB' : '−8 to −4 dB') + ': loudest ' + at[k][0] + ', not loudest ' + at[k][1]));
  },
  'E1/E5: a sentence is never given twice; the pool is used up before any comes back, oldest first'(ES, assert) {
    const L = ES.lab, G = L.ledger, P = L.probes.open, all = [];
    let runs = [];
    for (let f = 0; f < 4; f++) {
      const hist = { seen: G.seen(runs), lastHeard: G.lastHeard(runs) };
      const { fin } = drive(ES, 'open', f, hist, (t) => ({ text: t.meta.text }));
      assert.equal(fin.items.length, P.n);
      fin.items.forEach((id) => { assert.ok(all.indexOf(id) < 0, 'never again: ' + id); all.push(id); });
      assert.equal(fin.extra.reused, 0);
      runs.push({ probe: 'open', at: T0 + f * DAY, items: fin.items });
      assert.equal(fin.extra.left, 40 - all.length);
    }
    assert.equal(P.left(G.seen(runs)), 0);
    const { fin } = drive(ES, 'open', 4, { seen: G.seen(runs), lastHeard: G.lastHeard(runs) }, (t) => ({ text: '' }));
    assert.equal(fin.extra.reused, P.n, 'pool used up: sentences come back');
    assert.ok(fin.items.every((id) => runs[0].items.indexOf(id) >= 0), 'the ones heard longest ago come back first');
    // readers alternate: no reader twice in a row while others have sentences left
    const first = drive(ES, 'open', 9, {}, () => ({ text: '' })).trials.map((t) => t.meta.voices[0]);
    first.slice(1).forEach((v, i) => assert.notEqual(v, first[i], 'readers interleave'));
  },
  'E1: keywords scored from the typed text; a voided sentence counts as heard; rows carry RT, item and rank'(ES, assert) {
    const L = ES.lab, run = L.probes.open.make(0, ES.core.rng('void'), {});
    const t0 = run.next();
    run.redraw();
    const t1 = run.next();
    assert.notEqual(t0.meta.items[0], t1.meta.items[0], 'a voided trial brings a new sentence');
    assert.equal(t1.level, t0.level, 'at the same level');
    const r = run.record(t1, { text: t1.meta.text.toUpperCase(), rt: [1500, 9000] });
    assert.equal(r.k, t1.answer.length);
    const fin = (function () { let t; while ((t = run.next())) run.record(t, { text: '' }); return run.finish(); })();
    assert.ok(fin.items.indexOf(t0.meta.items[0]) >= 0 && fin.items.indexOf(t1.meta.items[0]) >= 0, 'both heard');
    const row = fin.trials[0], C = L.ledger.COL;
    assert.deepEqual([row[C.RT1], row[C.RT_DONE], row[C.RANK]], [1500, 9000, t1.meta.levelRank]);
    assert.equal(row[C.K], t1.answer.length);
    assert.equal(row[9], Math.pow(2, t1.answer.length) - 1, 'bit mask of the keywords caught');
  },
  'E4 space: same voice three times, distracters differ in every slot, together or at ±90°; result = together − apart'(ES, assert) {
    const L = ES.lab, P = L.probes.space;
    assert.equal(P.needs, 'headphones'); assert.equal(P.better, 1);
    const { trials, fin } = drive(ES, 'space', 0, {}, (t) => ({ picks: t.answer.map((w, j) => (t.cond === 'sep' ? t.level < -10 : t.level < 3) ? t.meta.others[0][j] : w) }));
    assert.equal(trials.length, 28);
    assert.equal(trials.filter((t) => t.cond === 'co').length, 14);
    for (let i = 0; i < 28; i += 2) assert.notEqual(trials[i].cond, trials[i + 1].cond, 'each pair holds both set-ups');
    trials.forEach((t) => {
      assert.equal(t.audio.spatial, 'hrtf');
      const tg = t.audio.parts.filter((p) => p.role === 'target'), ms = t.audio.parts.filter((p) => p.role === 'masker');
      assert.equal(tg.length, 5); assert.equal(ms.length, 10);
      const voices = new Set(t.audio.parts.map((p) => ES.data.manifest.clips[p.clip].voice));
      assert.equal(voices.size, 1, 'one voice');
      assert.ok(tg.every((p) => p.az === 0));
      const az = [...new Set(ms.map((p) => p.az))].sort((a, b) => a - b);
      assert.deepEqual(az, t.cond === 'sep' ? [-90, 90] : [0]);
      const words = [t.meta.items.slice(1), t.meta.others[0], t.meta.others[1]];
      for (let j = 0; j < 4; j++) assert.equal(new Set(words.map((w) => w[j])).size, 3, 'three different words in each slot');
      assert.equal(t.ui.cue.toLowerCase(), String(t.meta.items[0]).toLowerCase());
      assert.ok(t.ui.columns.every((c) => c.id !== 'name') && t.ui.columns.length === 4);
    });
    assert.ok(Math.abs(fin.est.m - (fin.extra.co - fin.extra.sep)) < 0.02);
    assert.ok(fin.est.m > 5, 'separation helps this listener: ' + fin.est.m);
    assert.ok(fin.extra.intrusions > 0, 'picks from a distracter count as intrusions');
  },
  'E5: matrix-type sentences and digit triplets a player heard are not given again'(ES, assert) {
    const L = ES.lab, G = L.ledger, C = G.COL;
    const runs = [];
    ['matrix', 'rooms', 'matrix', 'newvoice', 'space', 'matrix'].forEach((id, k) => {
      const { fin } = drive(ES, id, k, { avoid: G.avoid(runs, id) }, (t) => ({ picks: t.answer.slice(), digits: t.answer && t.answer.slice() }));
      runs.push({ probe: id, at: T0 + k * DAY, trials: fin.trials });
    });
    const codes = runs.flatMap((r) => r.trials.map((t) => t[C.CODE]));
    assert.equal(new Set(codes).size, codes.length, 'every matrix sentence new across Matrix, Rooms, New voice and Space');
    const dr = [];
    for (let k = 0; k < 3; k++) { const { fin } = drive(ES, 'digits', k, { avoid: G.avoid(dr, 'digits') }, (t) => ({ digits: t.answer.slice() })); dr.push({ probe: 'digits', at: T0 + k * DAY, trials: fin.trials }); }
    const dc = dr.flatMap((r) => r.trials.map((t) => t[C.CODE]));
    assert.equal(new Set(dc).size, dc.length, 'every talker-and-triplet new');
    assert.deepEqual(Object.keys(G.avoid(runs, 'digits')), [], 'families stay apart');
  },
  'E2 dormant: without the weekly sentences Two voices keeps its 1.0 procedure and items'(ES, assert) {
    const L = ES.lab;
    assert.equal(L.procOf('twovoices'), 'twovoices-1');
    const { run, trials } = drive(ES, 'twovoices', 0, {}, (t) => ({ pick: t.answer }));
    assert.equal(run.proc, 'twovoices-1');
    assert.deepEqual(trials[0].ui.options, ES.data.vocab.twovoices.map((it) => it.key), '1.0 options: every sentence key');
  },
  'E3: device codes ignore browser versions; RT medians use fully right answers, adjusted to one difficulty'(ES, assert) {
    const G = ES.lab.ledger;
    const a = G.device({ userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/157.0.1 Mobile Safari/537.36', maxTouchPoints: 5 }, { width: 384, height: 832 });
    const b = G.device({ userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/158.2.9 Mobile Safari/537.36', maxTouchPoints: 5 }, { width: 832, height: 384 });
    const c = G.device({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158.0 Safari/537.36', maxTouchPoints: 0 }, { width: 1920, height: 1080 });
    assert.equal(a, b, 'a browser update or turning the phone keeps the code');
    assert.notEqual(a, c);
    assert.ok(/^d[0-9a-f]{8}$/.test(a) && a.indexOf('Android') < 0);
    const def = { rtPerUnit: 50 }, C = G.COL;
    const row = (lvl, k, n, rt) => { const r = [0, lvl, k, n, 0, rt, rt + 500, 1]; return r; };
    const run = { trials: [row(-4, 5, 5, 1000), row(-6, 5, 5, 1100), row(-2, 5, 5, 900), row(-8, 4, 5, 3000), row(-5, 5, 5, 50), row(-5, 5, 5, 40000)] };
    const s = G.rtOf(run, def, -4);
    assert.equal(s.n, 3, 'only fully right answers within 0.15–30 s');
    assert.equal(s.med, 1000);
    assert.equal(s.adj, 1000, 'adjusted to the reference level: 1000, 1100 − 100, 900 + 100');
    assert.equal(G.rtOf({ trials: [row(-4, 5, 5, 1000)] }, def, -4), null, 'fewer than three: no value');
    void C;
  },
  'E3: the RT trend counts only runs on the latest run\'s device, practice runs left out'(ES, assert) {
    const R = ES.lab.records, mk = (d, dev, rt, practice) => ({ id: 'x' + d + dev, probe: 'matrix', proc: 'matrix-1', at: T0 + d * DAY, kind: 'weekly', practice: !!practice, dev,
      est: { m: -6, s: 0.5 }, n: 20, trials: [0, 1, 2, 3, 4].map((i) => [i, -6, 5, 5, 0, rt + 10 * i, rt + 2000, i]) });
    const runs = [mk(0, 'dA', 2200, true), mk(1, 'dA', 2100, true), mk(2, 'dA', 2000), mk(3, 'dA', 1950), mk(10, 'dB', 900), mk(17, 'dA', 1700), mk(24, 'dA', 1600), mk(31, 'dA', 1500)];
    const tr = R.rtTrendOf(R.runsOf(runs, 'matrix'), 'matrix');
    assert.equal(tr.dev, 'dA'); assert.equal(tr.other, 1);
    assert.equal(tr.points.length, 7);
    assert.ok(tr.trend.ok && tr.trend.gain > 0.2 && tr.trend.gain < 0.7, 'faster, in seconds: ' + tr.trend.gain);
  },
  'E5: a clear verdict must also beat the drift allowance (drift per measured check-in day after the baseline)'(ES, assert) {
    const S = ES.lab.stats;
    const pts = [{ t: 0, y: -6, s: 0.3, r: 3 }, { t: 1, y: -6, s: 0.3, r: 4 }];
    for (let w = 1; w <= 8; w++) pts.push({ t: 1 + 7 * w, y: -6 - 0.11 * w, s: 0.3, r: 4 + w });
    const o = { better: -1, sigmaX: 0.1, practice: { c0: 0, sd: 0.1, q: 0.35 } };
    const plain = S.trend(pts, o), drift = S.trend(pts, Object.assign({}, o, { drift: 0.1 }));
    assert.ok(Math.abs(drift.drift - 0.8) < 1e-9, 'allowance 0.1 × 8 days: ' + drift.drift);
    assert.equal(plain.verdict, 'clear', 'without the allowance a 0.9 dB creep reads clear');
    assert.notEqual(drift.verdict, 'clear', 'with it, the same creep is not a clear gain');
    assert.ok(drift.pReal < drift.pUp);
  },
  'pooled 1.1: training rows by the engine\'s names with days, no own voices or unknown ids; the B7 arm; devices as d1, d2'(ES, assert) {
    return ES.core.store.init({ force: true }).then(() => {
      const s = ES.core.store, F = ES.engine.features, X = ES.lab.exporter;
      const clip = Object.keys(ES.data.manifest.clips).find((id) => ES.data.manifest.clips[id].kind === 'word');
      const voice = ES.data.manifest.clips[clip].voice;
      const v2 = (t, ex, cl, vo) => { const r = F.ROW_V2.map(() => null); r[0] = t; r[1] = ex; r[2] = 'tmr'; r[3] = 4; r[4] = 1; r[5] = 1; r[6] = 0; r[F.ROW_V2.indexOf('clip')] = cl; r[F.ROW_V2.indexOf('voice')] = vo; r[F.ROW_V2.indexOf('levelRank')] = 2; return r; };
      s.update('lab', (r) => {
        r.runs = [{ id: 'run_1', probe: 'matrix', proc: 'matrix-1', at: T0, practice: true, kind: 'baseline', est: { m: -5, s: 0.5 }, n: 5, dev: 'dabc12345',
          trials: [0, 1, 2, 3].map((i) => [i, -5, 5, 5, 0, 1000 + i, 3000, 7]) },
        { id: 'run_2', probe: 'open', proc: 'open-1', at: T0 + DAY, practice: true, kind: 'baseline', est: { m: 1, s: 1.5 }, n: 10, dev: 'dfff00000', items: [ES.data.vocab.openProbe[0].id, 'not.a.clip'],
          trials: [[0, 2, 3, 5, 0, 4000, 9000, 0, 2, 7]], spatial: 'ild' }];
        r.pid = 'p0123456789';
      });
      s.update('trials', (r) => { r.rows = [v2(T0 + 3600e3, 'crowd', clip, voice), v2(T0 + 7200e3, 'voices-own', 'own.own_x.0', 'own_x'), v2(T0 + 8000e3, 'far', 'x.not.shipped', 'Mum'),
        v2(T0 + 9000e3, 'far', 'own.secret.1', 'own_secret'), [T0 + 1e4, 'echo', 'snr', 2, 1, 1, 0]]; });
      s.update('learner', (l) => { l.assign = { schedule: 'serial-first', amount: 80, at: T0 }; });
      const o = X.pooled({}).obj, text = JSON.stringify(o);
      // 1.2 (F5): the engine's ROW_V3 names (ROW_V2 plus lead, ch, ev, tags, act, notice, tense)
      const ROW = F.ROW_V3 || F.ROW_V2;
      assert.deepEqual(o.trainingCols, ['day'].concat(ROW.slice(1)));
      assert.equal(o.trainingTrials.length, 3, 'own-voice rows left out (by exercise and by clip)');
      const ci = o.trainingCols.indexOf('clip'), vi = o.trainingCols.indexOf('voice'), by = (ex) => o.trainingTrials.find((r) => r[1] === ex);
      assert.equal(by('crowd')[ci], clip); assert.equal(by('crowd')[vi], voice); assert.equal(by('crowd')[o.trainingCols.indexOf('levelRank')], 2);
      assert.ok(o.trainingTrials.every((r) => r[0] < 1 && r[0] >= 0), 'days from the start, not times');
      assert.equal(by('far')[vi], null, 'an id the app does not ship never leaves the device');
      assert.equal(by('far')[ci], null);
      assert.equal(by('echo').length, ROW.length, '1.0 rows padded');
      assert.ok(!/Mum|own_x|secret/.test(text));
      assert.deepEqual(o.assign, { schedule: 'serial-first', amount: 80 });
      assert.deepEqual(o.probes.map((p) => p.dev), ['d1', 'd2']);
      assert.ok(!/dabc12345|dfff00000/.test(text), 'device codes become d1, d2');
      assert.deepEqual(o.probes[0].rt, { med: 1002, n: 4 });
      assert.deepEqual(o.probes[1].items, [ES.data.vocab.openProbe[0].id]);
      assert.equal(o.probes[1].spatial, 'ild');
      assert.equal(o.procedures.open, 'open-1'); assert.equal(o.procedures.space, 'space-1'); assert.equal(o.procedures.twovoices, 'twovoices-1');
      assert.ok(!text.includes(String(T0)), 'no absolute times');
      const csv = X.csv('runs').text;
      assert.ok(/rt_median_ms,rt_n,device,sentences,spatial/.test(csv.split('\r\n')[0]));
    });
  },
  'edges say which end of the range a run reached, the same way for every probe'(ES, assert) {
    const K = ES.lab.probeKit;
    assert.equal(K.edge({ atEdge: 'lo' }, -1), 'top', 'Matrix at its lowest SNR: may be better still');
    assert.equal(K.edge({ atEdge: 'hi' }, -1), 'bottom');
    assert.equal(K.edge({ atEdge: 'hi' }, 1), 'top', 'Rooms at its furthest distance');
    assert.equal(K.edge({ atEdge: null }, 1), null);
  }
};
