// fix3-ui (fix round 3), Lab: FRESH-B M3 — a baseline block ended part-way (a run ended without saving leaves no
// record) stays open for the rest of the day and later days; a block whose runs are all in closes the day as before.
// Run: node tests/unit/run.mjs lab-fix3
import { labScripts } from './lab-scripts.mjs';
export const scripts = labScripts(['js/lab/schedule.js', 'js/lab/records.js']);

const DAY = 864e5, T0 = Date.UTC(2026, 10, 2, 18, 0);
let nid = 0;
function run(probe, at, kind) { return { id: 'q' + (++nid), probe, at, end: at + 120000, kind, practice: true, est: { m: -6, s: 0.5 }, n: 20 }; }
const base = () => ({ runs: [], diary: { entries: [] }, sessions: [{ start: T0 - 3600e3, end: T0 - 1800e3, activeMs: 900e3 }] });

export const tests = {
  'a block with a run still missing today stays open, with the rest of its runs'(ES, assert) {
    const st = base();
    st.runs.push(run('matrix', T0 + 60000, 'baseline'));          // Matrix practice saved; Digits ended without saving
    const s = ES.lab.schedule(Object.assign({}, st, { now: T0 + 3600e3 }));
    assert.ok(!s.todayDone, 'today is not done');
    assert.ok(s.due && s.due.kind === 'baseline', 'the block is still due');
    assert.deepEqual(s.due.items.map((i) => i.probe), ['digits'], 'only the missing run is left');
    assert.ok(s.due.resume && /goes on where it stopped/.test(s.due.note), 'it says the block goes on');
    assert.ok(/Baseline block 1 of 6/.test(s.due.title));
  },
  'a block finished today closes the day; the next opens tomorrow'(ES, assert) {
    const st = base();
    st.runs.push(run('matrix', T0 + 60000, 'baseline'), run('digits', T0 + 200000, 'baseline'));
    const s = ES.lab.schedule(Object.assign({}, st, { now: T0 + 3600e3 }));
    assert.ok(s.todayDone && !s.due, 'done for today');
    assert.ok(/next one opens tomorrow/.test(s.next.text));
    const t = ES.lab.schedule(Object.assign({}, st, { now: T0 + DAY + 3600e3 }));
    assert.ok(t.due && /Baseline block 2 of 6/.test(t.due.title) && !t.due.resume, 'block 2 the next day');
  },
  'a block left part-way yesterday is offered again today, as a new day'(ES, assert) {
    const st = base();
    st.runs.push(run('matrix', T0 + 60000, 'baseline'));
    const s = ES.lab.schedule(Object.assign({}, st, { now: T0 + DAY + 3600e3 }));
    assert.ok(s.due && s.due.items.map((i) => i.probe).join() === 'digits' && !s.due.resume);
  }
};
