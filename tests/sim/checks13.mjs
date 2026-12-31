// The engine's acceptance checks of 1.3 (docs/dev/PLAN-v1.3.md §6, checks 1 to 6, and Hard's guard: RV13-contracts K23) on
// simulated players: tests/sim/speed.mjs, five strengths, players who do not improve. "Light" is a true chance of a right
// answer above 0.85, "too hard" below 0.60; Seek is left out of 5 and 6.
// Usage: node tests/sim/checks13.mjs [--code now|1.2.1|REV] [--set path=value …] [--only 1,2,3,4,5,6,hard] [--players 16]
//        [--many 64] [--minutes 20] [--weeks 26] [--seed speed] [--json out.jsonl] [--quiet]
//   1   Seek alone, daily: the share of its search scenes that move a threshold; Conversation, three sessions a week for 26
//       weeks, in the default mix and on More, with the stock of the web build and of the offline file: the lowest share of
//       its answers that count (not answerable from memory), and that move a threshold, over every four weeks it was played;
//   2   Echo and Conversation alone, daily: players past the first stage of variety after two training days;
//   3   Crowd alone, daily, without headphones, very good players: answers before play sits at their edge (median);
//   4–6 the default plan, daily for 14 days; Crowd's first three days also with --many weak players (16 are ± 5 points);
//   hard  the default plan on Hard, weak players: places where three sets of an exercise in a row stayed on Hard though
//       fewer than half of their answers at the limit were right.
// 1.2.1 in the plan's table: --code 1.2.1 --minutes 15.
import fs from 'node:fs';
import { load, simPlayer, atEdge, med, mixOf } from './speed.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const sum = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0), pc = (x) => (Number.isFinite(x) ? (100 * x).toFixed(x < 0.1 ? 1 : 0) + ' %' : '–');
/** A tree whose dose.js still draws the amount (until the planner's part of 1.3 is in) plays 40 items a day everywhere. */
export function ship(ES, code) {
  const D = ES.engine.dose;
  if (code === 'now') { if (D.ARMS && D.ARMS.amount) D.ARMS.amount = [40, 40]; if (D.DOSE && D.DOSE.edge) D.DOSE.edge = 40; }
  return ES;
}
/** o: {code, set, players, many, minutes, weeks, seed, only: [names], json}. Returns {id: {value, wanted, ok, text}}. */
export async function checks(o = {}) {
  const code = o.code || 'now', N = o.players || 16, many = o.many || 64, minutes = o.minutes || 20, seed = o.seed || 'speed', next = code === 'now' ? 0.9 : undefined, want = (id) => !o.only || o.only.includes(id), out = {}, made = {};
  const world = async (build) => (made[build] = made[build] || ship(await load({ code, set: o.set, build: build === 'web' ? undefined : build }), code));
  const run = async (kind, n, p, build = 'web', from = 0) => {
    const ES = await world(build), all = [];
    for (let li = from; li < n; li++) {
      const q = simPlayer(ES, Object.assign({ kind, li, seed, learn: 'still', days: 14, week: 7, minutes, next, game: false, headphones: li % 3 === 2, arm: { amount: code === 'now' ? 40 : li % 2 ? 80 : 40, schedule: (li >> 1) % 2 ? 'serial-first' : 'blocked-first' } }, p));
      if (o.json) fs.appendFileSync(o.json, JSON.stringify(Object.assign({ code, set: (o.set || []).join(' '), build }, q)) + '\n');
      all.push(q);
    }
    return all;
  };
  const put = (id, value, wanted, ok, text) => { out[id] = { value, wanted, ok, text }; if (o.log) o.log(id, out[id]); };
  if (want('1')) {
    const s = (await run('average', N, { only: ['seek'] })).flatMap((p) => p.sets), scenes = sum(s, 'eN') + sum(s, 'warm') + sum(s, 'anch') + sum(s, 'rev') + sum(s, 'over');
    put('1 Seek', sum(s, 'ev') / scenes, '≥ 90 %', sum(s, 'ev') / scenes >= 0.9, pc(sum(s, 'ev') / scenes) + ' of ' + scenes + ' scenes move a threshold');
    for (const [name, mix, build] of [['default mix, web', null, 'web'], ['on More, web', 'more:conversation', 'web'], ['default mix, offline', null, 'offline'], ['on More, offline', 'more:conversation', 'offline']]) {
      if (code !== 'now' && build !== 'web') continue;
      const w = o.weeks || 26, P = await run('average', Math.max(2, Math.round(N / 4)), { days: 7 * w, week: 3, mix: mixOf(mix) }, build), blocks = {};
      P.forEach((p) => p.sets.forEach((x) => { if (x.ex !== 'conversation' || x.kind === 'check') return; const b = Math.floor(x.day / 28), q = blocks[b] = blocks[b] || { n: 0, mem: 0, ev: 0, d: new Set() }; q.n += x.n - x.aside; q.mem += x.mem; q.ev += x.ev; q.d.add(p.li + ':' + x.day); }));
      const L = Object.keys(blocks).map((b) => blocks[b]), low = Math.min(...L.map((q) => 1 - q.mem / q.n)), lowEv = Math.min(...L.map((q) => q.ev / q.n)), days = L.reduce((t, q) => t + q.d.size, 0) / P.length;
      put('1 Conversation, ' + name, low, '≥ 80 %', low >= 0.8, `lowest four weeks: ${pc(low)} count, ${pc(lowEv)} move a threshold; ${days.toFixed(1)} days in ${w} weeks; by four weeks ` + L.map((q) => pc(1 - q.mem / q.n) + '/' + pc(q.ev / q.n) + ' of ' + Math.round(q.n / P.length)).join(', '));
    }
  }
  if (want('2')) for (const ex of ['echo', 'conversation']) {
    const P = await run('average', N, { only: [ex], days: 4, arm: { amount: 40, schedule: 'blocked-first' } }), n = P.filter((p) => { const x = p.opens['stage ' + ex + '|focus runs']; return x && x[0] <= 2; }).length;
    put('2 ' + ex, n / P.length, 'all', n === P.length, n + ' of ' + P.length + ' leave the first stage after two training days');
  }
  if (want('3')) {
    const P = await run('verygood', N, { only: ['crowd'], headphones: false }), a = P.map((p) => atEdge(p, 'crowd')), m = a.map((x) => x.trials).sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)], s = P.flatMap((p) => p.sets);
    put('3', m, '≤ 150', m <= 150, `${m} answers to Crowd's edge (never: ${pc(a.filter((x) => x.trials === Infinity).length / a.length)}); light ${pc(sum(s, 'l85') / sum(s, 'n'))}`);
  }
  if (want('4') || want('5') || want('6')) {
    const of = (P, a, b) => P.flatMap((p) => p.sets.filter((x) => x.ex !== 'seek' && x.s >= a && x.s <= b));
    if (want('4') || want('6')) {
      const W = await run('weak', N), h = of(W, 1, 3), c = W.flatMap((p) => p.sets.filter((x) => x.ex === 'crowd' && x.day < 3)), late = of(W, 4, 14);
      const never = (ex) => W.filter((p) => atEdge(p, ex).day === Infinity).length / W.length;
      put('4', Math.max(never('conversation'), never('voices')), '≤ 35 / ≤ 35 %', never('conversation') <= 0.35 && never('voices') <= 0.35, 'weak players never at the edge: Conversation ' + pc(never('conversation')) + ', Voices ' + pc(never('voices')) + '; ' + ['crowd', 'far', 'strange', 'repair', 'echo'].map((ex) => ex + ' ' + pc(never(ex))).join(', '));
      put('6 sessions 1–3', sum(h, 'h60') / sum(h, 'n'), '≤ 23 %', sum(h, 'h60') / sum(h, 'n') <= 0.23, pc(sum(h, 'h60') / sum(h, 'n')) + ' of weak players\' answers too hard; sessions 4–14: ' + pc(sum(late, 'h60') / sum(late, 'n')));
      let C = c; const c16 = sum(c, 'h60') / sum(c, 'n');
      if (many > N) C = c.concat((await run('weak', many, { days: 3 }, 'web', N)).flatMap((p) => p.sets.filter((x) => x.ex === 'crowd')));
      const v = sum(C, 'h60') / sum(C, 'n');
      put('6 Crowd, days 1–3', v, '≤ 16 %', v <= 0.16, `${pc(v)} of ${sum(C, 'n')} answers of ${Math.max(N, many)} weak players too hard (the first ${N}: ${pc(c16)}); mean true chance on edge trials ${(sum(C, 'eP') / sum(C, 'eN')).toFixed(2)}`);
    }
    if (want('5')) for (const [kind, top] of [['verygood', 0.33], ['expert', 0.46]]) {
      const P = await run(kind, N), s = of(P, 4, 14), e = of(P, 1, 3), v = sum(s, 'l85') / sum(s, 'n');
      put('5 ' + kind, v, '≤ ' + Math.round(100 * top) + ' %', v <= top, pc(v) + ' light in sessions 4–14 (1–3: ' + pc(sum(e, 'l85') / sum(e, 'n')) + '); never at the edge: ' + ['crowd', 'far', 'strange', 'repair', 'echo', 'conversation', 'voices'].map((ex) => ex + ' ' + pc(P.filter((p) => atEdge(p, ex).day === Infinity).length / P.length)).join(', '));
    }
  }
  if (want('hard') && code === 'now') {
    const P = await run('weak', N, { challenge: 'hard' }); let bad = 0, hard = 0, eased = 0;
    P.forEach((p) => [...new Set(p.sets.map((s) => s.ex))].forEach((ex) => {
      const a = p.sets.filter((s) => s.ex === ex && s.kind !== 'check');
      a.forEach((s, i) => { hard += s.hard ? 1 : 0; eased += s.eased ? 1 : 0; const w = a.slice(i, i + 3); if (w.length === 3 && w.every((x) => x.hard) && sum(w, 'eN') >= 20 && sum(w, 'eOk') < 0.5 * sum(w, 'eN') && a[i + 3] && a[i + 3].hard) bad++; });
    }));
    put('hard', bad, '0', bad === 0, `${bad} places where a fourth set stayed on Hard after three with fewer than half right; ${hard} sets on Hard, ${eased} eased by the guard`);
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('checks13.mjs')) {
  const t0 = Date.now(), set = args.flatMap((a, i) => (a === '--set' ? [args[i + 1]] : [])), line = (id, r) => console.log(`${r.ok ? 'ok  ' : 'NO  '} ${id.padEnd(38)} wanted ${String(r.wanted).padEnd(14)} ${r.text}`);
  const r = await checks({ code: opt('code', 'now'), set, players: +opt('players', 16), many: +opt('many', 64), minutes: +opt('minutes', 20), weeks: +opt('weeks', 26), seed: opt('seed', 'speed'), only: opt('only', null) ? opt('only').split(',') : null, json: opt('json', null), log: args.includes('--quiet') ? null : line });
  console.log(`${Object.values(r).filter((x) => x.ok).length} of ${Object.keys(r).length} hold; code ${opt('code', 'now')}${set.length ? ' with ' + set.join(', ') : ''}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  void med;
}
