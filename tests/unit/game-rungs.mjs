// The rung rule of 1.3 (plan S3, S5, S8; checks 7, 8, 17) on simulated players of five strengths, to day 180: rungs that a
// player holds and their true hearing does not support, with and without an aimed set every day, for players who improve
// and players who do not; first rungs and levels; venues open by day 60 and why the others stay shut; how often "Hear the
// difference" is offered; bests; what the results line can say. Players, truths and sessions: tests/sim/speed.mjs (o.onDay).
// Usage: node tests/unit/game-rungs.mjs [--kinds weak,average,…] [--learn still,steady] [--aim 0,1] [--players 8] [--from 0]
//        [--days 180] [--seed rungs] [--out file.jsonl]      one JSON line a player (those the file holds already are not run
//        again), then the table; --table file.jsonl: the table alone
import fs from 'node:fs';
import { load, simPlayer, KINDS } from '../sim/speed.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
export const CHECK = [1, 3, 8, 14, 30, 60, 120, 180], ZW = [2.58, 2.81, 3.09, 3.29], FIRST = [15, 30, 45];
const r2 = (x) => Math.round(x * 100) / 100;

export function player(ES, o) {
  const G = ES.game, E = ES.engine, MK = G.marks, K = G.core, check0 = MK.check, note0 = G.held.note, out = { kind: o.kind, li: o.li, learn: o.learn, aim: o.aim ? 1 : 0, lv: {}, bad: {}, z: {}, venues: {}, shut: {}, tops: {}, best: {}, truth: {}, offer: {}, held: {}, pb: 0, sess: 0, first: null };
  const best = {}, firsts = {};
  // every careful reading of the run, for other bounds than the shipped one: the furthest each dial got
  MK.check = (r, ex, ...a) => {
    G.milestones.laddersOf(ex).forEach((l) => {
      const d = E.dialDef(ex, l.dial), key = ex + '.' + l.dial;
      ZW.forEach((z) => { const v = MK.reading(r, ex, d, Object.assign({}, MK.P, { zw: z, zLate: 0 })); if (v && v.heard !== null) { const b = best[z] = best[z] || {}; if (b[key] === undefined || d.dir * (v.value - b[key]) > 0) b[key] = v.value; } });
      MK.contexts(ex).forEach((ck) => { const w = ((r.west[ex] || {}).d || {})[ck + '.' + l.dial]; if (w) FIRST.forEach((n) => { const f = firsts[n] = firsts[n] || {}; if (w.n >= n && !f[ck + '.' + l.dial]) f[ck + '.' + l.dial] = { m: w.m, s: w.s, at: K.now() }; }); });
    });
    return check0(r, ex, ...a);
  };
  G.held.note = (...a) => { const h = note0(...a), k = a[0] + ' ' + (h ? h.kind : 'none'); out.held[k] = (out.held[k] || 0) + 1; return h; };
  const beyond = (d, key, top, tb) => { let n = 0, worst = 0; const [ex, dial] = key.split('.'), l = G.milestones.laddersOf(ex).find((x) => x.dial === dial); l.rungs.forEach((rg) => { if (d.dir * (top - rg.at) < -1e-9) return; const gap = tb === null ? 99 : d.dir * (rg.at - tb); if (gap > 1e-9) { n++; const i = l.rungs.indexOf(rg), step = Math.abs(rg.at - (i ? l.rungs[i - 1].at : d.dir > 0 ? d.min : d.max)) || 1; worst = Math.max(worst, gap / step); } }); return [n, r2(worst)]; };
  // the truth of a dial the player has met at all (speed.mjs asks for six answers of the learner's own count; a window may show it before)
  const truth = (x, ex, dial) => { const n = MK.P.minN; MK.P.minN = 1e-6; try { return x.trueBest(ex, dial, x.t); } finally { MK.P.minN = n; } };
  const onDay = (day, x) => {
    if (out.first === null && MK.level(x.db.game, K.now()).level > 0) out.first = day;
    if (CHECK.indexOf(day) < 0) return;
    const r = x.db.game, t = MK.tally(r); out.lv[day] = t.length;
    const bad = [];                                          // by the ladder's own steps: a rung one step past the truth has a gap up to 1
    const tops = {}; t.forEach((m) => { if (m.kind !== 'rung') return; const d = E.dialDef(m.ex, m.dial), k = m.ex + '.' + m.dial; if (tops[k] === undefined || d.dir * (m.at - tops[k]) > 0) tops[k] = m.at; });
    Object.keys(tops).forEach((k) => { const [ex, dial] = k.split('.'), b = beyond(E.dialDef(ex, dial), k, tops[k], truth(x, ex, dial)); if (b[0]) bad.push([k + '@' + tops[k], ...b]); });
    t.filter((m) => m.kind === 'venue' || m.kind === 'encore').forEach((m) => { const g = x.miss({ kind: m.kind, venue: m.venue }, x.t); if (g > 1e-9) bad.push([m.id, 1, r2(g)]); });
    out.bad[day] = bad; out.tops[day] = tops;
    out.z[day] = {}; ZW.forEach((z) => { let n = 0, w = 0; Object.keys(best[z] || {}).forEach((k) => { const [ex, dial] = k.split('.'), b = beyond(E.dialDef(ex, dial), k, best[z][k], truth(x, ex, dial)); if (b[0]) { n += b[0]; w = Math.max(w, b[1]); } }); out.z[day][z] = [n, w]; });
    // the furthest every dial's careful reading has got by today under each bound, and its truth: other rules can be scored from the file
    out.best[day] = JSON.parse(JSON.stringify(best)); out.truth[day] = {}; Object.keys(best[ZW[0]] || {}).forEach((k) => { const [ex, dial] = k.split('.'), v = truth(x, ex, dial); out.truth[day][k] = v === null ? null : r2(v); });
    const st = G.venues.state({ rec: r }); out.venues[day] = st.filter((s) => s.open).map((s) => s.id);
    out.shut[day] = st.filter((s) => s.next).map((s) => [s.id, s.from.earshot.status, s.from.earshot.x, s.at, s.earshot.status, s.earshot.u0 === undefined ? null : r2(s.earshot.u0)]);
    // "Hear the difference": the shipped offer, and other choices of the first reading and its range
    out.offer[day] = { now: Object.keys(G.contrast.OFFER).filter((ex) => G.contrast(ex, { rec: r })) };
    FIRST.forEach((n) => { const rec = Object.assign({}, r, { first: firsts[n] || {} }); [1.96, 2.58].forEach((z) => { out.offer[day][n + '/' + z] = Object.keys(G.contrast.OFFER).filter((ex) => G.contrast(ex, { rec, z })).length; }); });
  };
  try {
    const p = simPlayer(ES, { kind: o.kind, li: o.li, seed: o.seed || 'rungs', learn: o.learn, days: o.days, week: 7, minutes: 20, aim: o.aim, onDay });
    out.sess = p.sess.length; out.pb = p.sess.filter((s) => s.news.pb).length; out.hp = p.hp;
    out.aims = p.sets.filter((s) => s.aim).length; out.rungDays = p.sess.filter((s) => s.news.rungs).length;
  } finally { MK.check = check0; G.held.note = note0; }
  return out;
}

const pc = (a, b) => (b ? (100 * a / b).toFixed(1) : '–') + ' %', med = (a) => { const b = a.filter((x) => x !== undefined && x !== null).sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : '–'; };
export function table(P) {
  const L = [], days = CHECK.filter((d) => P.some((p) => p.lv[d] !== undefined)), sets = [...new Set(P.map((p) => p.learn + (p.aim ? ' +aim' : '')))];
  L.push(`${P.length} players · level on day 1 > 0: ${P.filter((p) => p.lv[1] > 0).length} · average player's level on day 8: ${med(P.filter((p) => p.kind === 'average').map((p) => p.lv[8]))}`);
  for (const k of [...new Set(P.map((p) => p.kind))]) { const Q = P.filter((p) => p.kind === k); L.push(`  ${k.padEnd(9)} day 1 ${Q.filter((p) => p.lv[1] > 0).length}/${Q.length} · level ` + days.map((d) => d + ':' + med(Q.map((p) => p.lv[d]))).join(' ')); }
  for (const s of ['all', ...sets]) {
    const Q = P.filter((p) => s === 'all' || p.learn + (p.aim ? ' +aim' : '') === s);
    L.push(`${s} (${Q.length}): players with an unsupported rung ` + days.map((d) => { const q = Q.filter((p) => p.bad[d]), b = q.filter((p) => p.bad[d].length); return d + ': ' + b.length + '/' + q.length + ' (' + pc(b.length, q.length) + (b.length ? ', worst ' + Math.max(...b.map((p) => Math.max(...p.bad[d].map((x) => x[2])))) + ' steps' : '') + ')'; }).join(' · '));
    L.push('    by bound: ' + ZW.map((z) => z + ' → ' + days.filter((d) => d >= 60).map((d) => { const q = Q.filter((p) => p.z[d]); return d + ': ' + q.filter((p) => p.z[d][z][0]).length + '/' + q.length + ' worst ' + Math.max(0, ...q.map((p) => p.z[d][z][1])); }).join(', ')).join(' | '));
    L.push('    "Hear the difference" offered: ' + days.map((d) => d + ': ' + pc(Q.filter((p) => p.offer[d] && p.offer[d].now.length).length, Q.filter((p) => p.offer[d]).length)).join(' ') + ' · first/range ' + FIRST.flatMap((n) => [1.96, 2.58].map((z) => n + '/' + z)).map((k) => k + ' ' + pc(Q.filter((p) => p.offer[60] && p.offer[60][k]).length, Q.filter((p) => p.offer[60]).length)).join(', ') + ' (day 60)');
    L.push('    sessions with a best ' + pc(Q.reduce((a, p) => a + p.pb, 0), Q.reduce((a, p) => a + p.sess, 0)) + ' · with a new rung ' + pc(Q.reduce((a, p) => a + p.rungDays, 0), Q.reduce((a, p) => a + p.sess, 0)) + ' · aimed sets ' + med(Q.map((p) => p.aims)));
  }
  for (const k of [...new Set(P.map((p) => p.kind))]) for (const d of [60, 180]) {
    const Q = P.filter((p) => p.kind === k && p.venues[d]); if (!Q.length) continue;
    const n = {}; Q.forEach((p) => p.venues[d].forEach((v) => { n[v] = (n[v] || 0) + 1; }));
    L.push(`venues ${k} day ${d}: ` + Object.entries(n).map(([v, c]) => v + ' ' + c + '/' + Q.length).join(', '));
  }
  P.forEach((p) => days.filter((d) => d >= 60).forEach((d) => { if (p.bad[d] && p.bad[d].length) L.push(`  unsupported: ${p.kind} ${p.li} ${p.learn}${p.aim ? ' +aim' : ''} day ${d}: ` + p.bad[d].map((x) => x.join(' ')).join('; ')); }));
  const h = {}; P.forEach((p) => Object.entries(p.held).forEach(([x, c]) => { h[x] = (h[x] || 0) + c; }));
  L.push('results line: ' + E8(h));
  return L.join('\n');
}
function E8(h) { const by = {}; Object.entries(h).forEach(([k, c]) => { const [ex, kind] = k.split(' '); (by[ex] = by[ex] || {})[kind] = c; }); return Object.entries(by).map(([ex, x]) => { const n = Object.values(x).reduce((a, c) => a + c, 0); return ex + ' ' + Object.entries(x).map(([k, c]) => k + ' ' + Math.round(100 * c / n) + '%').join(' '); }).join(' · '); }

if (process.argv[1] && process.argv[1].endsWith('game-rungs.mjs')) {
  const read = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x));
  if (opt('table')) { console.log(table(read(opt('table')))); process.exit(0); }
  const ES = await load(), f = opt('out'), P = f && fs.existsSync(f) ? read(f) : [], days = +opt('days', 180), from = +opt('from', 0), n = +opt('players', 8);
  for (let li = from; li < from + n; li++) for (const kind of opt('kinds', Object.keys(KINDS).join()).split(',')) for (const learn of opt('learn', 'still,steady').split(',')) for (const aim of opt('aim', '0,1').split(',')) {
    if (P.some((q) => q.kind === kind && q.li === li && q.learn === learn && q.aim === +aim)) continue;
    const t0 = Date.now(), p = player(ES, { kind, li, learn, aim: +aim, days, seed: opt('seed', 'rungs') });
    P.push(p); if (f) fs.appendFileSync(f, JSON.stringify(p) + '\n');
    console.error(kind, li, learn, aim, 'level', JSON.stringify(p.lv), 'bad', JSON.stringify(p.bad[days] || []), Math.round((Date.now() - t0) / 1000) + ' s');
  }
  console.log(table(P));
}
