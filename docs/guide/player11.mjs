// The simulated player behind the guide's 1.1 game figures (Home, Progress, the night out): a learner from
// tests/sim/learners.mjs ('improver') trained in Edge mode through the engine's real planner and flow, with the game
// layer run after every set as the app runs it (tests/unit/game-simlib.mjs: marks.noteSet, bests, venue openings, the
// window of recent trials, rungs and masteries). No real player data.
//
//   TZ=UTC node docs/guide/player11.mjs --root DIR --out FILE [--learners 6] [--days 42] [--seed guide11]
//
// DIR is a worktree of the commit the guide documents (default: the repository this file sits in). Writes FILE as JSON:
// {learner, log, game, trials, t0, t1, li, level, levels}: the store records for the app (tests/e2e/harness.py preset)
// and the time of the last set (t1). The simulation's calendar starts on its own fixed day (game-simlib DAY0), so the
// figure script installs the browser's clock just after t1 rather than shifting the record's times. Of the simulated
// improvers, the one who trained on the most days is kept. The log is rebuilt from the sets as the shell logs them
// (one session per training day); the trial rows hold the hardest level of every dial the player was tested at, which
// is all the game reads from them (core.testedMax). MIT licence.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(opt('root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')));
const OUT = opt('out', null), N = +opt('learners', 6), DAYS = +opt('days', 42), SEED = opt('seed', 'guide11');
if (!OUT) { console.error('--out FILE is required'); process.exit(2); }
if (process.env.TZ !== 'UTC') { console.error('run with TZ=UTC (day keys must match the browser figures, which run in UTC)'); process.exit(2); }

const { simulate } = await import(pathToFileURL(path.join(ROOT, 'tests', 'unit', 'game-simlib.mjs')).href);
const cap = {};
const { runs } = await simulate({ learners: N, days: DAYS, type: 'improver', seed: SEED, venues: true, onSet: ({ ES, lr, rec, entry, now, day, out }) => {
  const c = cap[out.li] = cap[out.li] || { lr, sets: [], tested: {} };
  // seasons as record.settle keeps them after a scored set (game-simlib leaves them out); the player picks the goal
  // "train on 12 different days" on the second day
  if (ES.game.season && entry.learn !== false) {
    ES.game.season.onSet(rec, { ex: entry.ex, now, marks: [] });
    if (day >= 1 && rec.season && !rec.season.goal) ES.game.season.pick(rec, 'days', now);
  }
  c.sets.push({ day, now, entry: JSON.parse(JSON.stringify(entry)) });
  const D = ES.engine.dials;
  Object.keys(D).forEach((ex) => (D[ex] || []).forEach((d) => { const t = ES.game.core.testedMax(ex, d.id); if (t !== null && t !== undefined) c.tested[ex + '.' + d.id] = t; }));
  c.t1 = now;
} });

// the player kept: the one who trained on the most days (then the most venues open on the night out), as the 1.0
// figures' long-term player was; every number in the figures is that simulated player's own
const open = (r) => Object.values(r.v.default.rec.venues || {}).filter((v) => v && typeof v.open === 'number').length;
const lv = runs.map((r) => ({ li: r.li, level: r.v.default.level.level, venues: open(r), sessions: r.sessions })).sort((a, b) => b.sessions - a.sessions || b.venues - a.venues || b.level - a.level);
const pick = lv[0], run = runs.find((r) => r.li === pick.li), c = cap[pick.li];
// the log as the shell keeps it: one session per training day, its sets in order
const byDay = new Map();
for (const s of c.sets) { if (!byDay.has(s.day)) byDay.set(s.day, []); byDay.get(s.day).push(s); }
const sessions = [...byDay.entries()].map(([day, list], i) => {
  const n = list.reduce((a, s) => a + (s.entry.n | 0), 0), start = list[0].now - (list[0].entry.n | 0) * 7000;
  return { id: 'sim' + i, start, end: list[list.length - 1].now, activeMs: n * 7000, mode: 'edge', answered: n, sets: list.map((s) => s.entry) };
});
// one row per dial, a second apart (the store keeps one row per moment)
const trials = { v: 1, rows: Object.entries(c.tested).map(([k, x], i, all) => { const j = k.indexOf('.'); return [c.t1 - (all.length - i) * 1000, k.slice(0, j), k.slice(j + 1), x, 1, 1, 0]; }) };
const body = { learner: c.lr.toJSON(), log: { sessions }, game: run.v.default.rec, trials, t0: sessions[0].start, t1: c.t1, li: pick.li,
  level: run.v.default.level, levels: lv };
fs.writeFileSync(OUT, JSON.stringify(body));
console.log('player', pick.li, '· levels/venues of all', lv.map((x) => x.level + '/' + x.venues + '/' + x.sessions).join(' '), '· level', pick.level, '· sessions', sessions.length, '· t1', new Date(c.t1).toISOString(), '→', OUT);
