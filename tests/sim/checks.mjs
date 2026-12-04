// Generator checks in one pass: for each generator, `seeds` trials with random settings across every dial range
// go through the independent solver and the shortcut responders.
// Mixed players (default): 11 player seeds and random variety per trial. Single players (solo: {breadth, players}):
// each player keeps one voice pool (fixed player seed) at one variety level and the responders remember that
// player's own history only — the early-weeks case the mixed run dilutes (review ST-03).
import { buildIndex, checkSpec, randomSetting } from './solver.mjs';
import { makeShortcutState, scoreSpec, summarise, binsOf } from './shortcuts.mjs';
// Conversation (D7) has its own independent solver and setting draw (every dial level, typed rounds, yardsticks)
import { buildIndex as convIndex, checkSpec as convCheck, randomSetting as convSetting } from '../unit/engine-conv-solver.mjs';

// Fix round 4 (RV11b-C2): a quarter of the trials of the exercises with a six-option step are made at six options.
// They are scored in a shortcut state of their own (fix4-items 09:38: their extras are never answers, so 'seen' and
// 'frequent' reach 1 in 4 there, above 1/6, and mixed into the four-option bins they flagged some), by dial bin and
// Repair's frame kind, and every responder is judged against the floor the learner uses for the slot (1 in the
// options that fit: ES.engine.answers.fitOf, learner.slotFloor after flow.answer11's `fit`), flagged above it + 0.05
// (or 3.5 standard errors in small bins); a guesser who drops the extras is reported too (fits).
const SIX_EVERY = +(globalThis.process && process.env.CHECK_SIX_EVERY !== undefined ? process.env.CHECK_SIX_EVERY : 4);   // 0: none
export function runChecks(ES, { seeds = 10000, gens = ES.engine.exercises, solo = null } = {}) {
  gens = gens.filter((ex) => !ES.engine.items[ex].ready || ES.engine.items[ex].ready());
  const X = buildIndex(ES), solver = {}, st = makeShortcutState(), cast = ES.engine.items.voices.cast(), XC = gens.includes('conversation') ? convIndex(ES) : null, convLr = {}, soloLrs = {};
  const A = ES.engine.answers, SIX = (A && A.SIX) || {}, fits = {}, st6 = makeShortcutState();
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
        else {
          const ans = SIX[ex] && SIX_EVERY > 0 && s % SIX_EVERY === SIX_EVERY - 1 ? { mode: 'tap', n: 6, step: 'six' } : null;
          spec = ES.engine.items[ex].make(rng.fork('make'), Object.assign({ dials: set.dials, focus: Object.keys(set.dials)[0] }, ans ? { answer: ans } : {}), ctx);
          if (ans && !spec.setting.answer) spec.setting.answer = ans;          // as flow's copy11 keeps it on the spec
        }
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
        // the answer tables of the 'frequent' and 'seen' responders are each player's own (RV11b-science L5: one table
        // shared by the mixed run's players flagged answer words that recur across exchanges; no player has that history)
        if (!spec.setting.answer && spec.meta.memoryPossible !== true) {
          const c = JSON.parse(JSON.stringify(spec)), was = st.player;
          c.question.slots.forEach((sl) => { if (sl.ask === 'gist') sl.label = 'gist'; });
          if (!pl) st.player = 'mix-' + ctx.playerSeed + ':';
          scoreSpec(ES, st, c, binsOf(ES, spec), rr);
          st.player = was;
        }
      } else if (!(ex === 'voices' && spec.meta.task === 'meet')) {
        const six = !!(spec.setting.answer && spec.setting.answer.n === 6);
        if (six) {
          const bins6 = binsOf(ES, spec).concat(spec.meta.pred ? ['pred=' + spec.meta.pred] : []);
          st6.player = st.player;
          scoreSpec(ES, st6, spec, bins6, rr);
          if (A && A.fitOf) fitResponder(ES, fits, spec, ['all', ...bins6]);
        } else scoreSpec(ES, st, spec, binsOf(ES, spec), rr);
      }
    }
    r.msPerMake = +(tMake / Math.max(1, r.n)).toFixed(3);
    solver[ex] = r;
  }
  const shortcuts = summarise(st), six = summarise(st6), fs = fitSummary(fits);
  // every option responder on six-option slots against the floor the learner uses there (1 in the options that fit)
  for (const [ex, bins] of Object.entries(fs)) for (const [bin, F] of Object.entries(bins)) {
    const B = six[ex] && six[ex][bin];
    if (!B) continue;
    const top = Object.entries(B.dev).filter(([, v]) => typeof v === 'number').sort((a, b) => b[1] - a[1])[0];
    const tol = Math.max(0.05, 3.5 * Math.sqrt(F.floor * (1 - F.floor) / Math.max(1, B.n)));
    // a bin of fewer than 30 six-option slots is reported, not flagged (one in a dozen trials decides it)
    if (top) F.responders = { top: top[0], acc: top[1], excess: +(top[1] - F.floor).toFixed(3), tol: +tol.toFixed(3), flag: B.n >= 30 && top[1] - F.floor > tol };
  }
  return { solver, shortcuts, fits: fs, fitsFlagged: Object.fromEntries(Object.entries(fs).map(([ex, b]) => [ex, Object.entries(b).filter(([, F]) => F.flag || (F.responders && F.responders.flag)).map(([bin, F]) => ({ bin, n: F.n, floor: F.floor, responders: F.responders }))])) };
}
// The guesser who drops the pool pair (RV11b-C2: it does not fit the sentence or the crossed set): expected accuracy
// 1/(options that fit) against the learner's floor for the slot as flow marks it (`fit`), and against the floor
// without it (before: 1/options, as 1.1 assumed before fix round 4).
function fitResponder(ES, fits, spec, bins) {
  const A = ES.engine.answers, lr = ES.engine.learner;
  spec.question.slots.forEach((sl) => {
    if (sl.kind === 'locate' || !sl.options || sl.options.length < 2) return;
    const f = A.fitOf(spec, sl), n = sl.options.length, acc = 1 / (f || n);
    const floor = lr.slotFloor(Object.assign({}, sl, f !== null && f < n ? { fit: f } : {})), old = lr.slotFloor(Object.assign({}, sl, { fit: undefined }));
    for (const b of bins) {
      const k = spec.ex + '|' + b, F = (fits[k] = fits[k] || { n: 0, acc: 0, floor: 0, old: 0 });
      F.n++; F.acc += acc; F.floor += floor; F.old += old;
    }
  });
}
function fitSummary(fits) {
  const out = {};
  for (const [k, F] of Object.entries(fits)) {
    const [ex, bin] = k.split('|');
    const acc = F.acc / F.n, floor = F.floor / F.n, old = F.old / F.n;
    (out[ex] = out[ex] || {})[bin] = { n: F.n, acc: +acc.toFixed(3), floor: +floor.toFixed(3), excess: +(acc - floor).toFixed(3), before: +(acc - old).toFixed(3), flag: acc - floor > 0.05 };
  }
  return out;
}
