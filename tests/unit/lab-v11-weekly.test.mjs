// Lab 1.1 E2 (PLAN-v1.1 E2; CONTRACTS-v1.1 §10): Two voices draws new sentences each week once vocab.twovoicesWeekly
// holds ≥ 48 held-out sentences (fixture: tests/fixtures/lab-weekly.js, 60 sentences of 6 readers). The weekly form is
// its own procedure (twovoices-2) with its own trend; earlier runs stay in the record.
import { labScripts } from './lab-scripts.mjs';
export const scripts = labScripts(['tests/fixtures/lab-weekly.js', 'js/lab/schedule.js', 'js/lab/records.js']);

const DAY = 864e5, T0 = Date.UTC(2026, 10, 2, 18, 0);
function drive(ES, form, opts) {
  const run = ES.lab.probes.twovoices.make(form, ES.core.rng('wk:' + form), opts || {});
  const trials = [];
  let t;
  while ((t = run.next())) { trials.push(t); run.record(t, { pick: t.level > 0 ? t.answer : t.meta.items[1] }); }
  return { run, trials, fin: run.finish() };
}

export const tests = {
  'E2: with ≥ 48 weekly sentences Two voices switches to its weekly form: one reader, six new sentences, same-sex others'(ES, assert) {
    const L = ES.lab;
    assert.equal(L.materials.idx().weekly.items.length, 60);
    assert.equal(L.procOf('twovoices'), 'twovoices-2');
    const { run, trials, fin } = drive(ES, 0, {});
    assert.equal(run.proc, 'twovoices-2');
    assert.equal(trials.length, L.probes.twovoices.n);
    const target = trials[0].meta.voices[0], sex = ES.data.voices[target].sex;
    assert.ok(trials.every((t) => t.meta.voices[0] === target), 'one reader per run');
    assert.ok(trials.every((t) => t.meta.voices.slice(1).every((v) => v !== target && ES.data.voices[v].sex === sex)), 'two other voices of the same sex');
    const said = new Set(trials.map((t) => t.meta.ids[0]));
    assert.equal(said.size, 6, 'the week\'s six sentences');
    trials.forEach((t) => {
      assert.ok(t.ui.options.indexOf(t.answer) >= 0);
      assert.equal(new Set(t.ui.options).size, t.ui.options.length, 'labels are unique');
      t.meta.items.slice(1).forEach((x) => assert.ok(t.ui.options.indexOf(x) >= 0, 'the other voices\' sentences are options too (intrusions)'));
    });
    assert.ok(run.preview && said.has(run.preview.audio.parts[0].clip), 'the preview is one of the week\'s sentences');
    assert.ok(fin.extra.intrusions > 0);
    assert.ok(fin.items.length >= 6 && [...said].every((id) => fin.items.indexOf(id) >= 0));
  },
  'E2/E5: next week brings sentences never heard before; the 1.0 runs stay out of the new trend'(ES, assert) {
    const L = ES.lab, G = L.ledger, R = L.records;
    const runs = [];
    const heardTargets = new Set();
    for (let w = 0; w < 4; w++) {
      const { fin, trials } = drive(ES, w, { seen: G.seen(runs) });
      trials.forEach((t) => assert.ok(!heardTargets.has(t.meta.ids[0]) || trials.some((u) => u !== t && u.meta.ids[0] === t.meta.ids[0]), 'no sentence from an earlier week'));
      const mine = new Set(trials.map((t) => t.meta.ids[0]));
      mine.forEach((id) => { assert.ok(!heardTargets.has(id), 'new each week: ' + id); });
      mine.forEach((id) => heardTargets.add(id));
      runs.push({ id: 'w' + w, probe: 'twovoices', proc: 'twovoices-2', at: T0 + (10 + 7 * w) * DAY, kind: 'weekly', est: fin.est, n: fin.n, trials: fin.trials, items: fin.items });
    }
    const old = [0, 1, 2, 3].map((k) => ({ id: 'o' + k, probe: 'twovoices', proc: 'twovoices-1', at: T0 + k * DAY, kind: 'baseline', practice: k < 2, est: { m: -3, s: 1.5 }, n: 24, trials: [] }));
    const sum = R.summarize(old.concat(runs), { entries: [] });
    assert.equal(sum.twovoices.n, 4, 'the trend holds the weekly form only');
    assert.equal(sum.twovoices.older, 4, 'the 1.0 runs are kept, counted apart');
    assert.equal(sum.twovoices.runs[0].practice && sum.twovoices.runs[1].practice && !sum.twovoices.runs[2].practice, true, 'the new form practises twice too');
    // the schedule counts runs of the current form: a player past the baseline meets the weekly form with practice
    const past = old.concat([0, 1, 2, 3, 10].map((d, k) => ({ id: 'm' + k, probe: 'matrix', proc: 'matrix-1', at: T0 + d * DAY + 1, kind: d === 10 ? 'weekly' : 'baseline', est: { m: -6, s: 0.5 }, n: 20 })));
    const sch = L.schedule({ runs: past, diary: { entries: [] }, sessions: [{ start: T0, end: T0 + 900e3, activeMs: 900e3 }], now: T0 + 18 * DAY,
      available: (id) => ['matrix', 'twovoices', 'diary'].indexOf(id) >= 0 });
    assert.equal(sch.phase, 'weekly');
    const tv = sch.due && sch.due.items.find((i) => i.probe === 'twovoices');
    assert.ok(tv && tv.role === 'practice', 'the weekly form starts with practice');
  },
  'E2: a baseline finished with the 1.0 Two voices form stays finished once the weekly form is on (no check-in yet); Two voices starts as practice (fix-1)'(ES, assert) {
    const L = ES.lab;
    const mk = (probe, k, proc) => Object.assign({ id: probe + k, probe, at: T0 + k * 60000, kind: 'baseline', practice: k % 3 === 0, est: { m: -6, s: 0.6 }, n: 10 }, proc ? { proc } : {});
    const runs = [];
    [['matrix', 'matrix-1', 0], ['digits', null, 10], ['twovoices', 'twovoices-1', 20]].forEach(([p, proc, k0]) => { for (let k = 0; k < 3; k++) runs.push(mk(p, k0 + k, proc)); });
    const sch = L.schedule({ runs, diary: { entries: [{ week: 'w0', at: T0, items: [] }] }, sessions: [{ start: T0, end: T0 + 900e3, activeMs: 900e3 }], now: T0 + 9 * DAY,
      available: (id) => ['matrix', 'digits', 'twovoices', 'diary'].indexOf(id) >= 0 });
    assert.equal(L.procOf('twovoices'), 'twovoices-2');
    assert.ok(sch.baseline.complete, 'the baseline stays complete');
    assert.equal(sch.phase, 'weekly');
    assert.equal(sch.due && sch.due.kind, 'weekly');
    const tv = sch.due.items.find((i) => i.probe === 'twovoices');
    assert.ok(tv && tv.role === 'practice', 'Two voices: the weekly form starts with practice');
    assert.ok(sch.due.items.some((i) => i.probe === 'matrix' && i.role === 'measured'), 'the Matrix keeps its measured runs');
  }
};
