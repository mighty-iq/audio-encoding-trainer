// Simulated players for the Lab's change statistics (used by lab-sim.test.mjs and for the rates reported in
// docs/dev/progress/lab.md). Each simulated player runs the real probe code (js/lab/probes*.js) trial by trial,
// answering from a psychometric listener model, on the real schedule (practice run, two baseline runs, then
// weekly check-ins), and the real trend model gives the verdict after every check-in. 1.1 (E5): the probe's practice
// runs (Matrix and Two voices two, Digits one) and the drift allowance of the verdict (js/lab/probes-11.js).
// Listener model (assumptions, from docs/research/R4): word-level logistic with slope 0.11–0.20 per dB, lapse 2 %,
// closed-set guessing; fixed word difficulty offsets (SD 1 dB after homogenisation) and a sentence-level random
// effect (SD 0.6 dB) so words of one sentence co-vary; day-to-day variation 0.3 dB; practice deficit 1.77 × 0.35^(r−1) dB
// (≈ +1.15 dB from run 1 to 2 and +0.4 dB from run 2 to 3, like matrix tests); a training gain that grows linearly
// from the end of the baseline to the fourth weekly check-in (shape 'ramp'; also 'exp' with a 10-day time constant,
// and 'step': present from the first weekly check-in on). Matrix check-ins follow the Lab's default (two runs while
// the verdict is not clear, ≤ 8 check-ins) unless cfg.policy says 'single' or 'double'. MIT licence.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LAB_PURE = ['js/lab/stats.js', 'js/lab/materials.js', 'js/lab/procedures.js', 'js/lab/typed.js', 'js/lab/probes.js', 'js/lab/probes-more.js', 'js/lab/probes-11.js', 'js/lab/ledger.js'];
export const SCHEDULE_DAYS = [0, 1, 2, 9, 16, 23, 30];   // 1.0: practice, baseline 1, baseline 2, weekly check-ins 1–4
/** 1.1 (E5): the probe's practice runs, then two measured baseline runs, one a day; weekly check-ins 1–4 from a week
    after the last baseline run. Matrix and Two voices: [0, 1, 2, 3, 10, 17, 24, 31]; Digits: [0, 1, 2, 9, 16, 23, 30]. */
export function scheduleDays(P) {
  const pr = typeof P.practiceRuns === 'number' ? P.practiceRuns : 1, base = [];
  for (let d = 0; d < pr + 2; d++) base.push(d);
  const last = base[base.length - 1];
  return { base, weekly: [last + 7, last + 14, last + 21, last + 28], practice: pr };
}

export function loadLab(extra = []) {
  const ctx = { console, Math, Date, JSON, Object, Array, Number, String, Boolean, Error, Map, Set, Float64Array, Float32Array, Uint32Array };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'tests/fixtures/lab-data.js', ...LAB_PURE, ...extra]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.ES;
}

function gauss(r) { let u = 0, v = 0; while (u === 0) u = r.next(); v = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const F = (x, th, s) => 1 / (1 + Math.exp(-4 * s * (x - th)));

/** One simulated player through the schedule; returns the verdict after each weekly check-in (and the runs).
    cfg.policy: 'default' (the Lab's schedule: the Matrix runs twice at a check-in while its verdict is not clear,
    for at most 8 check-ins; other probes once), 'single' (one run per check-in) or 'double' (always two). */
export function simulatePlayer(ES, probeId, cfg) {
  const L = ES.lab, P = L.probes[probeId], S = L.stats, rng = ES.core.rng('sim:' + probeId + ':' + cfg.seed + ':' + cfg.player);
  const base = { matrix: -6, digits: -10, twovoices: -2 }[probeId];
  const between = { matrix: 1.5, digits: 1.5, twovoices: 3 }[probeId];
  const th0 = base + between * gauss(rng), s = { matrix: 0.11 + 0.09 * rng.next(), digits: 0.11 + 0.09 * rng.next(), twovoices: 0.05 + 0.05 * rng.next() }[probeId];
  const wordOff = {};
  const offOf = (w) => { if (wordOff[w] === undefined) wordOff[w] = (cfg.wordSd ?? 1.0) * gauss(ES.core.rng('word:' + w)); return wordOff[w]; };
  const SD = scheduleDays(P), days = SD.base.concat(SD.weekly);
  const gainStart = SD.base[SD.base.length - 1], gainEnd = days[days.length - 1];
  const policy = cfg.policy || (probeId === 'matrix' ? 'default' : 'single');
  const runs = [], verdicts = [];
  let prevEst, r = 0;
  const trendNow = () => S.trend(runs, { better: P.better, sigmaX: P.sigmaX, practice: P.practice, drift: cfg.allowance === false ? 0 : (P.drift || 0) });
  function doRun(day) {
    const deficit = (cfg.practice ?? 1.77) * Math.pow(0.35, r);
    const frac = Math.max(0, Math.min(1, (day - gainStart) / (gainEnd - gainStart)));
    const g = cfg.gain * (cfg.shape === 'step' ? (day > gainStart ? 1 : 0) : cfg.shape === 'exp' ? (day > gainStart ? (1 - Math.exp(-(day - gainStart) / 10)) / (1 - Math.exp(-(gainEnd - gainStart) / 10)) : 0) : frac);
    // cfg.drift: a procedural gain per check-in day after the baseline that is not training (E5's ≈ 0.1 dB a session)
    const dr = (cfg.drift || 0) * runs.filter((x, i) => x.t > gainStart && (i === 0 || x.t !== runs[i - 1].t)).length;
    const thDay = th0 + deficit - g - dr + (cfg.daySd ?? 0.3) * gauss(rng);
    const run = P.make(r, rng.fork('run' + r), { prevEst, playerSeed: 'p' + cfg.player });
    let t;
    while ((t = run.next())) {
      const sent = (cfg.sentSd ?? 0.6) * gauss(rng);
      let resp;
      if (t.ui.kind === 'matrix') {
        resp = { picks: t.answer.map((w, i) => {
          const know = rng.next() < 0.98 * F(t.level - offOf(w) - sent, thDay, s);
          return know ? w : t.ui.columns[i].options[Math.floor(rng.next() * t.ui.columns[i].options.length)];
        }) };
      } else if (t.ui.kind === 'keypad') {
        resp = { digits: t.answer.map((d) => (rng.next() < 0.98 * F(t.level - sent, thDay - 2.5, s) ? d : String(Math.floor(rng.next() * 10)))) };
      } else if (t.ui.kind === 'choice') {
        const know = rng.next() < 0.97 * F(t.level - sent, thDay, s);
        resp = { pick: know ? t.answer : t.ui.options[Math.floor(rng.next() * t.ui.options.length)] };
      }
      run.record(t, resp);
    }
    const f = run.finish();
    prevEst = f.est.m;
    runs.push({ t: day, y: f.est.m, s: f.est.s, r: r + 1, practice: r < SD.practice, truth: thDay });
    r++;
  }
  SD.base.forEach(doRun);                                         // practice runs, baseline 1, baseline 2
  let last = null;
  SD.weekly.forEach((day, c) => {                                 // weekly check-ins 1–4
    const twice = policy === 'double' || (policy === 'default' && c < 8 && !(last && last.verdict === 'clear'));
    doRun(day);
    if (twice) doRun(day + 0.02);
    const tr = trendNow();
    last = { week: c + 1, runs: twice ? 2 : 1, verdict: tr.verdict, gain: tr.gain, sd: tr.sd, lo90: tr.lo90, hi90: tr.hi90, sdc: tr.sdc };
    verdicts.push(last);
  });
  return { runs, verdicts, th0 };
}

/** Rates over n players: share with "clear" at check-in k, ever "clear" by check-in k, and the interval's coverage. */
export function runSim(ES, probeId, { n = 200, gain = 1.5, seed = 1, ...rest } = {}) {
  const weeks = 4, clearAt = Array(weeks).fill(0), everBy = Array(weeks).fill(0), likelyOrClear = Array(weeks).fill(0), lowerBy = Array(weeks).fill(0);
  let cover = 0, gains = [], runErr = [], runSd = [], runsPer = 0;
  for (let p = 0; p < n; p++) {
    const sim = simulatePlayer(ES, probeId, { ...rest, gain, seed, player: p });
    let ever = false, low = false;
    sim.verdicts.forEach((v, k) => {
      if (v.verdict === 'clear') clearAt[k]++;
      if (v.verdict === 'clear' || v.verdict === 'likely') likelyOrClear[k]++;
      if (v.verdict === 'clear') ever = true;
      if (v.verdict === 'lower') low = true;
      if (ever) everBy[k]++;
      if (low) lowerBy[k]++;
    });
    const last = sim.verdicts[weeks - 1];
    if (last.lo90 <= gain && gain <= last.hi90) cover++;
    gains.push(last.gain);
    // within-player error of each run estimate around that run's true threshold (player offsets removed)
    const errs = sim.runs.map((r) => r.y - r.truth), me = errs.reduce((x, y) => x + y, 0) / errs.length;
    errs.forEach((e) => runErr.push((e - me) * Math.sqrt(errs.length / (errs.length - 1))));
    runsPer += sim.runs.length / n;
    sim.runs.forEach((r) => runSd.push(r.s));
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const pooledSd = Math.sqrt(runErr.reduce((x, y) => x + y * y, 0) / runErr.length);
  return { probe: probeId, n, gain, clearAt: clearAt.map((c) => c / n), everClearBy: everBy.map((c) => c / n),
    likelyOrClear: likelyOrClear.map((c) => c / n), everLowerBy: lowerBy.map((c) => c / n), coverage90: cover / n,
    meanGainEst: mean(gains), runErrorSd: pooledSd, meanReportedRunSd: mean(runSd), runsPerPlayer: runsPer };
}
