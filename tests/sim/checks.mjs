// Generator checks in one pass: for each generator, `seeds` trials with random settings across every dial range
// go through the independent solver and the shortcut responders.
// Mixed players (default): 11 player seeds and random variety per trial. Single players (solo: {breadth, players}):
// each player keeps one voice pool (fixed player seed) at one variety level and the responders remember that
// player's own history only — the early-weeks case the mixed run dilutes (review ST-03).
import { buildIndex, checkSpec, randomSetting } from './solver.mjs';
import { makeShortcutState, scoreSpec, summarise, binsOf } from './shortcuts.mjs';
// Conversation (D7) has its own independent solver and setting draw (every dial level, typed rounds, yardsticks)
import { buildIndex as convIndex, checkSpec as convCheck, randomSetting as convSetting } from '../unit/engine-conv-solver.mjs';

export function runChecks(ES, { seeds = 10000, gens = ES.engine.exercises, solo = null } = {}) {
  gens = gens.filter((ex) => !ES.engine.items[ex].ready || ES.engine.items[ex].ready());
  const X = buildIndex(ES), solver = {}, st = makeShortcutState(), cast = ES.engine.items.voices.cast(), XC = gens.includes('conversation') ? convIndex(ES) : null, convLr = {}, soloLrs = {};
  const rr = ES.core.rng('shortcut-responders');
  for (const ex of gens) {
    const r = { n: 0, fail: 0, errors: {}, examples: [], msPerMake: 0 };
    let tMake = 0;
    const players = solo ? solo.players || ['soloA', 'soloB'] : [null], per = Math.ceil(seeds / players.length);
    for (let s = 0; s < seeds; s++) {
      const pl = players[Math.floor(s / per)];
      st.player = pl ? pl + ':' : '';
      const rng = ES.core.rng('check:' + (pl || '') + ex + ':' + s), set = randomSetting(ES, ex, rng.fork('set'));
      // a single player keeps its own learner, so the generators' fresh-item preference (A3) follows what it heard
      const soloLr = pl ? (soloLrs[pl] = soloLrs[pl] || Object.assign(ES.engine.learner.create(null, () => 0), { _sim: pl })) : null;
      const ctx = { breadth: solo ? solo.breadth : set.breadth, headphones: set.hp, playerSeed: pl || 'check' + (s % 11), learner: soloLr || ES.engine.learner,
        met: ex === 'voices' ? cast.slice(0, solo ? 8 : 6 + (s % 20)) : undefined, task: ex === 'voices' ? ['who', 'who', 'find', 'meet'][s % 4] : undefined };
      let spec;
      const t0 = performance.now();
      try {
        if (ex === 'conversation') {
          // every player (single or one of the mixed ones) keeps its own learner: least-heard-first through its count
          // per class (A3, R13: a return asks another question) and its heard exchanges (items record), so a trial its
          // player may answer from memory is marked (R14 c: meta.memoryPossible) and the option responders score only
          // the others (requests 2026-12-04 02:08 UTC, fix3-conv)
          const cs = convSetting(rng.fork('conv-set'), s), key = pl || ctx.playerSeed;
          const lr = convLr[key] = convLr[key] || Object.assign(ES.engine.learner.create(null, () => 0), { _sim: key });
          lr.state.seed = key;
          spec = ES.engine.items[ex].make(rng.fork('make'), cs.setting, Object.assign(cs.ctx, { playerSeed: ctx.playerSeed, learner: lr }));
          const k = 'conversation:' + spec.meta.cond; (lr.state.cond[k] = lr.state.cond[k] || { n: 0, acc: 0.7, at: 0 }).n++;
          if (ES.engine.items.common.noteItem && spec.meta.exchange) ES.engine.items.common.noteItem(lr, 'conversation', 'conv:' + spec.meta.exchange);
        }
        else spec = ES.engine.items[ex].make(rng.fork('make'), { dials: set.dials, focus: Object.keys(set.dials)[0] }, ctx);
      }
      catch (e) { r.fail++; const k = 'throw: ' + e.message; r.errors[k] = (r.errors[k] || 0) + 1; continue; }
      tMake += performance.now() - t0;
      r.n++;
      if (soloLr && ex !== 'conversation' && ES.engine.items.common.noteItem) ES.engine.items.common.noteItem(soloLr, ex, ES.engine.items.common.itemKeyOf(spec));
      const errs = ex === 'conversation' ? convCheck(ES, XC, spec) : checkSpec(ES, X, spec);
      if (errs.length) {
        r.fail++;
        errs.forEach((m) => { const k = m.replace(/[0-9.-]+/g, '#'); r.errors[k] = (r.errors[k] || 0) + 1; });
        if (r.examples.length < 3) r.examples.push({ seed: s, errs: errs.slice(0, 3) });
      }
      if (ex === 'conversation') {
        // typed rounds have no options; the gist questions share one key (a responder that learns the answers' words)
        if (!spec.setting.answer && spec.meta.memoryPossible !== true) { const c = JSON.parse(JSON.stringify(spec)); c.question.slots.forEach((sl) => { if (sl.ask === 'gist') sl.label = 'gist'; }); scoreSpec(ES, st, c, binsOf(ES, spec), rr); }
      } else if (!(ex === 'voices' && spec.meta.task === 'meet')) scoreSpec(ES, st, spec, binsOf(ES, spec), rr);
    }
    r.msPerMake = +(tMake / Math.max(1, r.n)).toFixed(3);
    solver[ex] = r;
  }
  return { solver, shortcuts: summarise(st) };
}
