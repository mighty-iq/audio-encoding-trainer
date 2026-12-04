// Shared setup for the game layer's unit tests: a fresh window with the store (memory localStorage), core, the data
// fixture, the engine (files from tools/build-index.mjs) and the pure game scripts; the store is initialised.
import { gameScripts } from './game-load.mjs';

export async function spawnGame(env, opts = {}) {
  const s = env.spawn({ scripts: await gameScripts(opts), storage: opts.storage });
  if (s.errors.length) throw new Error('load: ' + s.errors.map((e) => e.file + ': ' + e.error.message).join('; '));
  await s.ES.core.store.init();
  return s.ES;
}
/** Log trials the way the shell does (store `trials` rows [t, ex, focus, level, correct, prop, intrusions]). */
export function logTrials(ES, rows) {
  ES.core.store.update('trials', (r) => { r.rows = (r.rows || []).concat(rows); });
}
/** A trial as trainDial plays it: two slots of four options at fixed settings. */
function trialOf(ex, focus, dials, opts = {}) {
  return { ex, setting: { dials: Object.assign({}, dials), focus, anchor: false, warmup: false }, question: { slots: [{ options: ['a', 'b', 'c', 'd'] }, { options: ['a', 'b', 'c', 'd'] }] },
    meta: { ctxKey: opts.ctxKey || ex, cond: 'base' + (opts.cond || '') } };
}
/** The window's compact rows (ES.game.window, R16 second amendment) of answers at fixed settings, without training. */
export function windowRows(ES, ex, focus, dials, props, at0, opts = {}) {
  const W = ES.game.window, out = [];
  props.forEach((prop, i) => { const c = W.compact(trialOf(ex, focus, dials, opts), { prop, correct: prop === 1 }, at0 + i); if (c) out.push(c.row); });
  return out;
}
/** Train the app learner with simulated answers at fixed settings so estimates exist (fast, deterministic); the
    trials are logged too (opts.log === false leaves them out: a dial never tested), and kept for the window of the
    next set as record.onTrial keeps them (opts.window === false leaves them out). */
let CLOCK = 0;                                       // trial rows are keyed by (time, exercise): times never repeat
export function trainDial(ES, ex, focus, dials, props, opts = {}) {
  const lr = ES.engine.learner, at0 = opts.at || Math.max(Date.now(), CLOCK + 1), rows = [];
  CLOCK = Math.max(CLOCK, at0 + props.length);
  const W = ES.game && ES.game.window, pend = ES.game && ES.game.record && ES.game.record._pendingRows ? ES.game.record._pendingRows() : null;
  props.forEach((prop, i) => {
    const trial = trialOf(ex, focus, dials, opts);
    lr.update(trial, { prop, correct: prop === 1 });
    rows.push([at0 + i, ex, focus, dials[focus], prop === 1 ? 1 : 0, prop, 0]);
    const c = W && pend && opts.window !== false ? W.compact(trial, { prop, correct: prop === 1 }, at0 + i) : null;
    if (c) (pend[c.ex] = pend[c.ex] || []).push(c.row);
  });
  if (opts.log !== false) logTrials(ES, rows);
  return lr;
}
export async function setup(env) { return spawnGame(env); }
