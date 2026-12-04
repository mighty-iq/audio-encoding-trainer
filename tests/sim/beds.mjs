// Recorded-bed recurrence through the real planner, flow and generators (PLAN-v1.1 M3 check; ruling R7): simulated
// daily players train every day for `--days` (one sitting a day, or two with --sittings 2) on the stimulus data as
// built; every recorded stretch a trial plays is counted per half-second of its recording (the trial, plus its
// with-words replay after a miss, and the "I didn't catch it" replay the player asks for on a share --again of the
// Crowd and Far trials that offer it), and the check is the most-heard half-second in any 14-day window: ≤ 4.
// Usage: node tests/sim/beds.mjs [--players 3] [--days 28] [--sittings 1] [--minutes 15] [--again 0.1] [--json out.json]
import fs from 'node:fs';
import { loadEngine } from './load.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const PLAYERS = +opt('players', 3), DAYS = +opt('days', 28), SITTINGS = +opt('sittings', 1), MINUTES = +opt('minutes', 15), AGAIN = +opt('again', 0.1);
const DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0), STEP = 0.5, WINDOW = 14;

export function runBeds({ players = PLAYERS, days = DAYS, sittings = SITTINGS, minutes = MINUTES, again = AGAIN } = {}) {
  const ES = loadEngine({ realData: true });
  if (ES.data.__fixture) return { skipped: 'no stimulus data as built' };
  const E = ES.engine, I = E.items, man = ES.data.manifest.clips;
  const out = { players, days, sittings, minutes, again, max14: 0, worst: null, trials: 0, againN: 0, perEx: {}, hist: {}, valveSkips: 0, perPlayer: [] };
  for (let pi = 0; pi < players; pi++) {
    let now = DAY0;
    const lr = E.learner.create(null, () => now), r = ES.core.rng('beds:' + pi), log = { sessions: [] };
    lr.state.seed = 'beds' + pi;
    const heard = {};   // bed id → per bin: list of days heard
    const add = (id, offset, secs, day, times) => {
      const n = Math.max(1, Math.round((man[id].dur || 10) / STEP)), a = (heard[id] = heard[id] || Array.from({ length: n }, () => []));
      const b0 = Math.floor(offset / STEP + 1e-9), b1 = Math.ceil((offset + Math.max(STEP, secs)) / STEP - 1e-9);
      for (let b = b0; b < b1 && b - b0 < n; b++) for (let k = 0; k < times; k++) a[((b % n) + n) % n].push(day);
    };
    let sid = 0;
    for (let day = 0; day < days; day++) {
      for (let k = 0; k < sittings; k++) {
        now = DAY0 + day * DAY + k * 4 * 3600000;
        const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', minutes, rng: r.fork('plan' + day + ':' + k) });
        const sess = { id: 'b' + sid++, start: now, end: now, activeMs: 0, mode: 'edge', sets: [] };
        for (const st of plan.sets) {
          const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'beds:' + pi + ':' + sid + ':' + sess.sets.length, kind: st.kind, hint: st.hint,
            avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, check: st.check });
          let spec;
          while ((spec = E.flow.next(sc))) {
            // a player at about the planned accuracy: each slot right with the plan's p, else a foil
            const p = spec.meta.decision.p, picks = spec.question.slots.map((sl) => sl.kind === 'locate' ? (r.next() < p ? { x: sl.answer.x, y: sl.answer.y } : { x: -2, y: -2 })
              : r.next() < p ? sl.answer : (sl.options || []).find((o) => o !== sl.answer) || null);
            const rec = I.beds.played(spec.audio);
            const ask = !!spec.question.again && r.next() < again;      // "I didn't catch it": a miss, heard once more
            const ans = E.flow.answer(sc, spec, ask ? { again: true } : { picks });
            const times = 1 + (ans.result.correct ? 0 : 1) + (ask ? 1 : 0);
            if (ask) out.againN++;
            rec.forEach((b) => add(b.id, b.offset, b.secs, day, times));
            const pe = (out.perEx[st.exId] = out.perEx[st.exId] || { trials: 0, recorded: 0 });
            pe.trials++; if (rec.length) pe.recorded++;
            out.trials++;
            now += 7000;
            if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { blk.items.forEach((it) => I.beds.played(it.audio).forEach((b) => add(b.id, b.offset, b.secs, day, 1))); E.flow.heard(sc, blk, blk.n); now += blk.n * 4500; } }
          }
          sess.sets.push(E.flow.end(sc));
        }
        sess.end = now; sess.answered = sess.sets.reduce((a, x) => a + (x.n || 0), 0);
        log.sessions.push(sess);
      }
    }
    // the most-heard half-second in any 14-day window
    let pmax = 0, pworst = null;
    for (const [id, bins] of Object.entries(heard)) bins.forEach((daysHeard, i) => {
      if (!daysHeard.length) return;
      daysHeard.sort((a, b) => a - b);
      let j = 0;
      for (let q = 0; q < daysHeard.length; q++) {
        while (daysHeard[q] - daysHeard[j] >= WINDOW) j++;
        const c = q - j + 1;
        if (c > pmax) { pmax = c; pworst = { bed: id, kind: man[id].bed, at: i * STEP, days: daysHeard.slice(j, q + 1) }; }
      }
      const tot = daysHeard.length; out.hist[tot] = (out.hist[tot] || 0) + 1;
    });
    out.perPlayer.push({ player: pi, max14: pmax, worst: pworst, beds: Object.keys(heard).length, busiest3w: I.beds.busiest(lr, now) });
    if (pmax > out.max14) { out.max14 = pmax; out.worst = pworst; }
  }
  for (const pe of Object.values(out.perEx)) pe.share = +(pe.recorded / Math.max(1, pe.trials)).toFixed(3);
  out.pass = out.max14 <= 4;
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('beds.mjs')) {
  const t0 = Date.now(), res = runBeds();
  res.secs = (Date.now() - t0) / 1000;
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ pass: res.pass, max14: res.max14, worst: res.worst, perEx: res.perEx, perPlayer: res.perPlayer.map((p) => ({ max14: p.max14, beds: p.beds })), trials: res.trials, againN: res.againN, secs: res.secs }, null, 1));
  if (res.pass === false) process.exitCode = 1;
}
