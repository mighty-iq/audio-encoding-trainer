// Lab 1.2 simulation helpers (F1–F3; docs/dev/progress/lab12.md). Simulated players run the real Lab code (js/lab/
// probes-12.js, recovery.js) and the engine's estimators (js/engine/recovery.js). Listener models are assumptions,
// written out here so that they can be argued with:
// - Training rows (F2): sessions on random days (about 3.5 a week); per session about 70 trials of which 34 % carry a
//   surprise (sets at 25/40/60 %, one set in five without: R18 §8.5); a surprise trial has two scored slots (Crowd):
//   the first overlaps the sound one time in three ('during'), else it is 'after'; the second is 'after' four times in
//   five, else clear. Accuracy without a surprise = the plan's (0.62–0.82) plus the player's own distance from the plan;
//   words during a sound lose 30 points; words after it lose `cost` points (20 at the start: R18 §1.1, about 20 points
//   on the next item with a hard target), shrinking to `costEnd` over `gainWeeks` (a real 10-point gain: 20 → 10).
//   The first surprise of a session costs `firstExtra` points more (R19 §8.2). With cfg.logit the costs are logit
//   shifts instead (a constant cost in the estimator's own terms: the test for drift in the player's general accuracy).
// - Through listener (F1): word-level logistic on the voice's level re the other voice, threshold th (−9 ± 3 dB),
//   slope 0.08–0.15 per dB, lapse 2 %, guessing 1 in 10; scored words after a sound sit `cost` dB higher; a sentence
//   effect (SD 1 dB) makes words of one sentence co-vary.
// MIT licence.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DAY = 864e5;
export const LAB12 = ['js/lab/stats.js', 'js/lab/materials.js', 'js/lab/procedures.js', 'js/lab/typed.js', 'js/lab/probes.js', 'js/lab/probes-more.js',
  'js/lab/probes-11.js', 'js/lab/probes-12.js', 'js/lab/ledger.js', 'js/lab/schedule.js', 'js/lab/records.js', 'js/lab/recovery.js'];

/** A vm context with the core rng, the Lab fixture data, the pure Lab files and the engine's estimators. */
export function loadLab12(extra = []) {
  const ctx = { console, Math, Date, JSON, Object, Array, Number, String, Boolean, Error, Map, Set, Float64Array, Float32Array, Uint32Array };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'tests/fixtures/lab-data.js', ...LAB12, 'js/engine/migrate.js', 'js/engine/recovery.js', ...extra]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.ES;
}

export function gauss(r) { let u = 0; while (u === 0) u = r.next(); const v = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const Lg = (z) => 1 / (1 + Math.exp(-z));
const lg = (p) => Math.log(p / (1 - p));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** One player's training rows (objects {t, ex, planned, prop, ev, tags}) over `weeks`. */
export function trainingRows(ES, cfg) {
  const r = ES.core.rng('rows:' + cfg.seed + ':' + cfg.player);
  const weeks = cfg.weeks ?? 8, perWeek = cfg.sessionsPerWeek ?? 3.5, trials = cfg.trialsPerSession ?? 70, share = cfg.eventShare ?? 0.34;
  const t0 = cfg.t0 ?? Date.UTC(2027, 0, 4, 17), base = cfg.base ?? 0.4 * gauss(r), drift = cfg.drift ?? 0;
  const c0 = cfg.cost ?? 0.2, c1 = cfg.costEnd ?? c0, gw = cfg.gainWeeks ?? 4, first = cfg.firstExtra ?? 0.05, during = cfg.during ?? 0.3;
  const rows = [];
  for (let day = 0; day < weeks * 7; day++) {
    if (r.next() >= perWeek / 7) continue;
    const w = day / 7, cost = c0 + (c1 - c0) * clamp(w / gw, 0, 1), off = base + drift * w;
    let firstDone = false;
    for (let i = 0; i < trials; i++) {
      const t = t0 + day * DAY + i * 7000, planned = 0.62 + 0.2 * r.next();
      if (r.next() >= share) {
        const p = Lg(lg(planned) + off);
        rows.push({ t, ex: 'crowd', planned, prop: ((r.next() < p) + (r.next() < p)) / 2 });
        continue;
      }
      const c = 0.1, pl = planned - c, p0 = Lg(lg(planned) + off), isFirst = !firstDone;
      firstDone = true;
      const extra = isFirst ? first : 0, tags = [];
      let right = 0;
      const slot = (tag) => {
        // cfg.logit: the cost is a shift in logits (constant difficulty whatever the base accuracy), else points
        const p = tag === 'during' ? Math.max(0.02, p0 - during) : tag !== 'after' ? p0 : cfg.logit ? Lg(lg(p0) - cost - extra) : Math.max(0.02, p0 - cost - extra);
        const ok = r.next() < p ? 1 : 0; right += ok;
        tags.push(tag.charAt(0) + ok + (tag === 'clear' ? '' : '@' + (Math.round((tag === 'after' ? 0.2 + 1.3 * r.next() : 0.1) * 100) / 100)));
      };
      slot(r.next() < 1 / 3 ? 'during' : 'after');
      slot(r.next() < 0.8 ? 'after' : 'clear');
      rows.push({ t, ex: 'crowd', planned: pl, prop: right / 2, ev: 'r2' + (isFirst ? 'f' : '') + ' c' + c.toFixed(2) + ' horn@1.2+3', tags: tags.join(' ') });
    }
  }
  return rows;
}

/** A simulated listener on the Through probe; returns {fin, truth}. cfg: {cost (dB), th, slope, form, seed, player}. */
export function throughListener(ES, cfg) {
  const L = ES.lab, P = L.probes.through, r = ES.core.rng('thr:' + cfg.seed + ':' + cfg.player + ':' + (cfg.form || 0));
  const th = cfg.th ?? -9 + 3 * gauss(r), s = cfg.slope ?? 0.08 + 0.07 * r.next(), cost = cfg.cost ?? 4;
  const F = (x, t) => 1 / (1 + Math.exp(-4 * s * (x - t)));
  const run = P.make(cfg.form || 0, ES.core.rng('thr-run:' + cfg.seed + ':' + cfg.player + ':' + (cfg.form || 0)), { heldKinds: ['bark', 'bell', 'chirp'] });
  let t;
  while ((t = run.next())) {
    const sent = (cfg.sentSd ?? 1) * gauss(r), from = t.meta.anchor - 1;
    const picks = t.answer.map((w, a) => {
      const after = t.cond === 'ev' && a >= from, p = 0.1 + 0.88 * F(t.level - sent, th + (after ? cost : 0));
      return r.next() < p ? w : t.ui.columns[a].options[Math.floor(r.next() * t.ui.columns[a].options.length)];
    });
    run.record(t, { picks });
  }
  return { fin: run.finish(), truth: cost, th };
}

/** The per-player meter after `week` weeks of rows (rows up to that time). */
export function meterAt(ES, rows, week, t0) {
  const end = t0 + week * 7 * DAY;
  return ES.lab.recovery.meter(rows.filter((x) => x.t <= end), { now: end });
}
