// Earshot 1.2 — the recovery meter (F2) and the composure windows (C4) on rows from the REAL engine (fixL12; RV12-science
// H1, M6: the 1.2 power figures came from idealised rows, tests/unit/lab-simlib12.mjs, that held about 200 times more
// words after surprises than training gives). Simulated players (tests/sim/learners.mjs; general skill stalled unless
// --type) train in Edge through the real planner, flow, controller, generators, events and scene changes, with
// surprises on (--mode full or soft) and both venue families open from day 0, the ladder from rung 1. The listener
// pays --during logits on scored words a sound covers, an after-cost on words after it (cost0 → cost1 over gainWeeks:
// constant for a non-learner; 0.9 → 0.45 logit is about a 10-point gain at the plan's accuracy), −0.5 on words just
// after a scene change; the engine is told none of these numbers. Tags come from the plan's times (flow.answer does
// the same without a render report). Rows: E.features.row(spec, result, t), as the shell stores them, capped at 3,000;
// the meter's first two weeks are frozen once complete, as the Lab keeps them (js/lab/recovery.js X.now).
// Reported:
//   - the Lab meter (js/lab/recovery.js) at the end of every week from week 4: words after surprises (all, the first
//     and the latest 14 days), a number shown, the change verdict and claims;
//   - supply: event trials and scored words during / after / clear per session and per rung;
//   - composure (js/game/composure.js, every set's rows through onSet as js/game/record.js does): words through
//     surprises per sitting and per rung, the first composure mark's week.
//   - --traces FILE: per player, per sitting, per surprise step, the composure sums the game would see ([day, [[step,
//     words through surprises, their expected right, normal words, their expected right], …]]): the calibration input
//     of the composure marks (tests/sim/fixtures/composure-traces.json, read by tests/unit/game-v12.test.mjs).
// Usage: node tests/sim/recovery.mjs [--players 16] [--days 70] [--mode full|soft] [--cost0 0.9] [--cost1 0.9]
//   [--gainWeeks 4] [--during 0.8] [--type stalled] [--seed rec] [--json out.json] [--traces file.json] [--quiet]
// MIT licence.
import fs from 'node:fs';
import { loadEngine, ENGINE_FILES } from './load.mjs';
import { makeLearner, respond, newDay, hear } from './learners.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +opt('players', 16), DAYS = +opt('days', 70), MODE = opt('mode', 'full'), TYPE = opt('type', 'stalled'), SEED = opt('seed', 'rec');
const C0 = +opt('cost0', 0.9), C1 = +opt('cost1', C0), GW = +opt('gainWeeks', 4), DUR = +opt('during', 0.8), QUIET = args.includes('--quiet');
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0), CAP = 3000;
const ES = loadEngine({ realData: true, files: ENGINE_FILES.concat(['js/lab/recovery.js', 'js/game/composure.js']) }), E = ES.engine, LR = ES.lab.recovery, CP = ES.game.composure;
const SUR = { mode: MODE, kinds: {}, myCall: 'juniper', unlocked: { crowd: 'Mon Jan 05 2026', far: 'Mon Jan 05 2026' }, stops: [] };

export function runPlayers(o = {}) {
  const n = o.players ?? N, days = o.days ?? DAYS, seed = o.seed ?? SEED, c0 = o.cost0 ?? C0, c1 = o.cost1 ?? C1, gw = o.gainWeeks ?? GW, type = o.type ?? TYPE;
  const sur = Object.assign({}, SUR, { mode: o.mode ?? MODE });
  const out = { players: n, days, mode: sur.mode, type, cost0: c0, cost1: c1, gainWeeks: gw, per: [], weeks: [], supply: { sessions: 0, trials: 0, evTrials: 0, byRung: {} }, comp: [] };
  const rungT = (k) => (out.supply.byRung[k] = out.supply.byRung[k] || { evTrials: 0, during: 0, after: 0, clear: 0 });
  for (let li = 0; li < n; li++) {
    const r = ES.core.rng(seed + ':' + li), S = makeLearner(ES, li, r.fork('who'), type);
    let now = DAY0;
    const lr = E.learner.create(null, () => now); lr.state.seed = seed + li; lr.state.first = DAY0 - 8 * DAY;
    const log = { sessions: [] }, rows = [], game = {}, comp = { sittings: 0, through: 0, byRung: {}, firstMark: null, wins: 0, trace: [] };
    let sid = 0, sessions = 0, evTrials = 0, frozen = null;   // the meter's first period, frozen once complete (as js/lab/recovery.js now does)
    CP._reset();
    for (let day = 0; day < days; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (!(r.next() > S.adherence)) {
        now = DAY0 + day * DAY; sessions++; comp.sittings++;
        const w = day / 7, cA = c0 + (c1 - c0) * Math.max(0, Math.min(1, w / gw));
        const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day) });
        const sess = { id: 's' + sid++, start: now, end: now, answered: 0, sets: [] }, sit = {};
        for (const st of plan.sets) {
          const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: seed + ':' + li + ':' + sid + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
            avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, packs: plan.phase, surprise: sur });
          const setRows = [];
          let spec, k = 0;
          while ((spec = E.flow.next(sc))) {
            const m = spec.meta, evT = !!spec.audio.events, chK = !!spec.audio.changes, caught = !!m.catch;
            let off = null;
            if (!caught && (evT || chK)) {
              if (evT) E.events.tag(spec, null);
              if (chK && m.near === undefined) E.scene.near(spec, null);
              off = spec.question.slots.map((sl, si) => (m.tags && m.tags[si] === 'during' ? -DUR : m.tags && m.tags[si] === 'after' ? -cA : 0) + (m.near && m.near[si] ? -0.5 : 0));
            }
            if (evT && !caught) {
              evTrials++;
              for (const key of ['r' + (m.ev ? m.ev.rung : '?'), 'all', spec.ex]) { const t = rungT(key); t.evTrials++; (m.tags || []).forEach((g) => { t[g] = (t[g] || 0) + 1; }); }
            }
            const { response } = respond(S, spec, 0, off);
            now += 7000;
            const ans = E.flow.answer(sc, spec, response);
            rows.push(E.features.row(spec, ans.result, now));
            const cr = CP.rowOf(spec, ans.result);
            if (cr) setRows.push(cr);
            if (evT && !caught && m.tags) {
              const rg = m.ev ? m.ev.rung : 0, b = (comp.byRung[rg] = comp.byRung[rg] || 0);
              const th = m.tags.filter((g) => g === 'during' || g === 'after').length;
              comp.byRung[rg] = b + th; comp.through += th;
            }
            if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
            k++;
          }
          const rec = E.flow.end(sc); sess.sets.push(Object.assign({ ex: st.exId, n: k }, rec)); sess.answered += k;
          const setStep = setRows.filter((x) => x.ev && typeof x.rg === 'number').map((x) => x.rg)[0];
          if (setRows.some((x) => x.ev)) setRows.forEach((x) => { if (!x.ok) return; const kk = typeof x.rg === 'number' ? x.rg : setStep || 0, a = (sit[kk] = sit[kk] || [kk, 0, 0, 0, 0]); a[1] += x.n || 0; a[2] += x.e || 0; a[3] += x.m || 0; a[4] += x.pe || 0; });
          const got = CP.onSet(game, { now, day: 'd' + day, src: 'train', rows: setRows });
          if (got.window) comp.wins++;
          if (got.marks && got.marks.length && comp.firstMark === null) comp.firstMark = day / 7;
          out.supply.trials += k;
        }
        log.sessions.push(sess);
        const tr = Object.values(sit).filter((a) => a[1] > 0 || a[3] > 0).map((a) => [a[0], a[1], Math.round(a[2] * 100) / 100, a[3], Math.round(a[4] * 100) / 100]);
        if (tr.length) comp.trace.push([day, tr]);
      }
      if ((day + 1) % 7 === 0 && day >= 27) {
        const kept = rows.slice(-CAP), end = DAY0 + (day + 1) * DAY - 1000, mt = LR.meter(kept, { now: end, first: frozen || undefined });
        if (!frozen && LR.firstOf) frozen = LR.firstOf(mt);
        out.weeks.push({ li, week: (day + 1) / 7, rows: kept.length, words: mt.words, events: mt.events, show: mt.now ? !!mt.now.show : false,
          costDb: mt.now ? mt.now.costDb : null, data: mt.now && mt.now.data ? mt.now.data : null, n1: mt.change.n1 || (mt.first ? mt.first.n : null), n2: mt.change.n2 || (mt.latest ? mt.latest.n : null),
          d: mt.change.d, se: mt.change.se, verdict: mt.change.verdict, claim: !!mt.change.claim, careful: mt.change.careful || null });
      }
    }
    out.supply.sessions += sessions; out.supply.evTrials += evTrials;
    out.per.push({ li, sessions, evTrials, rows: rows.length });
    out.comp.push(comp);
    if (!QUIET) console.error('player ' + li + ': sessions ' + sessions + ', event trials ' + evTrials + ', rows ' + rows.length + ', through-words ' + comp.through + (comp.firstMark !== null ? ', first mark week ' + comp.firstMark.toFixed(1) : ''));
  }
  return out;
}

export function summary(out) {
  const md = (a) => { const b = a.slice().sort((p, q) => p - q); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
  const lines = [], byWeek = {};
  out.weeks.forEach((x) => { const b = (byWeek[x.week] = byWeek[x.week] || { n: 0, show: 0, v: {}, words: [], n1: [], n2: [], claims: 0, smaller: 0 }); b.n++; if (x.show) b.show++; b.v[x.verdict] = (b.v[x.verdict] || 0) + 1; b.words.push(x.words); b.n1.push(x.n1 || 0); b.n2.push(x.n2 || 0); if (x.claim) b.claims++; if (x.verdict === 'smaller') b.smaller++; });
  const ever = {}, seen = {};
  out.weeks.slice().sort((a, b) => a.week - b.week).forEach((x) => { if (x.verdict === 'smaller') seen[x.li] = true; ever[x.week] = ever[x.week] || new Set(); if (seen[x.li]) ever[x.week].add(x.li); });
  lines.push('F2 on real-engine rows: ' + out.players + ' ' + out.type + ' players × ' + out.days + ' days, surprises ' + out.mode + '; after-cost ' + out.cost0 + ' → ' + out.cost1 + ' logit over ' + out.gainWeeks + ' weeks');
  Object.keys(byWeek).map(Number).sort((a, b) => a - b).forEach((w) => {
    const b = byWeek[w];
    lines.push('  week ' + w + ': after-words median ' + md(b.words) + ' (first 14 days ' + md(b.n1) + ', latest 14 days ' + md(b.n2) + '); number shown ' + b.show + '/' + b.n + '; verdicts ' + JSON.stringify(b.v) + '; "smaller" so far ' + (ever[w] ? ever[w].size : 0) + '/' + b.n);
  });
  const s = out.supply, all = s.byRung.all || {};
  lines.push('supply: ' + (s.trials / Math.max(1, s.sessions)).toFixed(1) + ' trials and ' + (s.evTrials / Math.max(1, s.sessions)).toFixed(2) + ' event trials a session (event share ' + (s.evTrials / Math.max(1, s.trials)).toFixed(3) + '); scored words on event trials: during ' + (all.during || 0) + ', after ' + (all.after || 0) + ', clear ' + (all.clear || 0) + '; after-words per event trial ' + ((all.after || 0) / Math.max(1, all.evTrials || 0)).toFixed(3) + ', per session ' + ((all.after || 0) / Math.max(1, s.sessions)).toFixed(2));
  Object.keys(s.byRung).filter((k) => /^r\d/.test(k)).sort().forEach((k) => { const t = s.byRung[k]; lines.push('  ' + k + ': ' + t.evTrials + ' event trials; during ' + (t.during || 0) + ', after ' + (t.after || 0) + ', clear ' + (t.clear || 0)); });
  Object.keys(s.byRung).filter((k) => !/^r\d|^all$/.test(k)).sort().forEach((k) => { const t = s.byRung[k]; lines.push('  ' + k.padEnd(13) + t.evTrials + ' event trials; during ' + (t.during || 0) + ', after ' + (t.after || 0) + ', clear ' + (t.clear || 0)); });
  const cp = out.comp, sit = cp.reduce((a, c) => a + c.sittings, 0), th = cp.reduce((a, c) => a + c.through, 0), rg = {};
  cp.forEach((c) => Object.entries(c.byRung).forEach(([k, v]) => { rg[k] = (rg[k] || 0) + v; }));
  lines.push('composure: ' + (th / Math.max(1, sit)).toFixed(2) + ' words through surprises a sitting (by rung ' + JSON.stringify(rg) + '); first mark for ' + cp.filter((c) => c.firstMark !== null).length + '/' + cp.length + ' players (weeks ' + cp.filter((c) => c.firstMark !== null).map((c) => c.firstMark.toFixed(1)).join(', ') + ')');
  return lines.join('\n');
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const t0 = Date.now(), out = runPlayers();
  console.log(summary(out));
  console.log('(' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
  if (opt('traces', null)) fs.writeFileSync(opt('traces'), JSON.stringify({ made: 'node tests/sim/recovery.mjs ' + args.filter((a) => a !== '--traces' && a !== opt('traces')).join(' '), days: out.days, mode: out.mode,
    players: out.comp.map((c) => c.trace) }) + '\n');
}
