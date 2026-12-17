// Earshot 1.2 acceptance for the new trial kinds (brief docs/dev/briefs/v1.2/engine12.md; CONTRACTS-v1.2 §0: every new
// trial kind passes the shortcut and memory responders within chance + 0.05 per bin). Simulated players
// (tests/sim/learners.mjs) train in Edge through the real planner, flow, controller and generators on the data as built,
// with surprises on (Full, both venue families open, rungs spread 1–5 over players) and every scene-change kind and
// template entered from the start. Trials are tagged from the plan's times (no render). Per exercise and trial kind
// (event rung, change kind, template) and per tag (during / after / clear), each scored slot is answered by:
//   memory — R14's memory responder (tests/sim/memory.mjs: the item's other words, the voice, the prompt);
//   before — knows only what was audible before the event's onset (the voice and the item's words before it) and
//            picks the option most often right before for that cue at that place in the item;
//   timing — keys on the event's timing alone: the option most often right before for the same exercise, slot, how the
//            event was placed (before / over) and its onset in 0.1-s steps after the voice began;
//   after  — Conversation only (its wrong options are words said in the exchange, R17): the option whose word is said
//            first after the event's onset (uniform among options when none is), i.e. "the asked word comes right after
//            the event". In Crowd, Far and Repair the target says only the answer among the options, so this would be
//            hearing the word, not a shortcut;
// Targets as R14 sets them (tests/sim/items.mjs): chance + 0.05 per slot, 1/4 + 0.05 at the six-option step; a row fails
// only beyond 2.5 binomial standard errors of its chance level.
// Also reported: planned accuracy of event trials against the 0.65 floor (with the event's cost), the share of trials
// with events, changes and templates, and the learner record sizes (ev, scn, evb) after the run.
// --paired: "event and change trials never lower a dial" (brief, acceptance). The same simulated players train twice,
// with surprises and changes on and with both off; the listener finds the words a sound covers harder (−0.8 logit
// during an event, −0.4 in the 2 s after it, by the trial's tags, which a trial with changes only takes from its
// changes; and −0.5 on a word starting within 1 s after a change starts or under a swell, simNear: the engine is told
// nothing of these numbers, and since M7 the listener's near words no longer follow the engine's own A5 window).
// Reported: the median paired difference of each dial's end estimate (on − off, in mark steps: 1.5 dB, half a level;
// positive = more able), and the share of dials estimated less able with surprises on. Target: the median difference
// ≥ −0.25 step.
// M7 fix round (fixE12; DECISIONS 2026-12-17 17:37 and 17:48 UTC), also reported and checked with --check:
//   rates — per exercise and the set's rung: trials planned with an event and trials that carried one (at any rung, and
//           at the set's own rung); every exercise must deliver at least half the planned rate at every rung (C12-09);
//   cover — at rungs 1–2 (every Soft surprise) no event overlaps a key word (scored words, Crowd's call sign and cue,
//           Conversation's option words, the first 0.5 s of target speech), by the plan's times (C12-01, science M1);
//           placements 'clear' (ends 0.1–0.3 s before a key word) and 'tail', and the scored words tagged after;
//   pooled — per exercise, each responder pooled over every bin (after: the first option word whose start is after the
//           onset; afterEnd: after the event's end); Conversation's after responder within chance + 0.05 (science M3).
//   --paired diagnostics (RV12-science L1 at 48 players read lower in Crowd and Far): --arm events | scene turns on only
//   the surprises or only the scene (changes, templates, places) in the "on" run; --no-cost drops the listener's cost
//   in both runs; --scene-off lead,changes,switch takes those parts out of the scene; --near skip never counts a word
//   A5 marks. Also printed per exercise: each run's median end error against the simulated listener's true threshold
//   (in steps; negative = estimated less able than it is); in the "on" run the listener's true cost (every offset it
//   pays) of the words A5 marks against the engine's estimate at the end (scene.changeCost, with the record's near and
//   baseline residuals), the plan's accuracy without the scene's cost against the listener's (p0 − true) for marked
//   words, the other words of change trials and words of trials without one, and A5's residuals as recorded against
//   their expectation.
// Usage: node tests/sim/surprise.mjs [--learners 12] [--days 28] [--seed surprise] [--soft] [--json out.json] [--check] [--paired [--arm events|scene] [--no-cost] [--scene-off lead,changes,switch] [--near skip] | --conv [--sets 60]]
import fs from 'node:fs';
import { loadEngine } from './load.mjs';
import { makeLearner, respond, newDay, hear, pTrue, trueTheta } from './learners.mjs';
import { norm } from './solver.mjs';
import { itemOf, spanOf, makeMemory, remember, rememberWho, answerSlot } from './memory.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +opt('learners', 12), DAYS = +opt('days', 28), DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const ES = loadEngine({ realData: true }), E = ES.engine, SEED = opt('seed', 'surprise');
const SURPRISE = { mode: args.includes('--soft') ? 'soft' : 'full', kinds: {}, myCall: 'juniper', unlocked: { crowd: 'Mon Jan 05 2026', far: 'Mon Jan 05 2026' }, stops: [] };
const KINDS = ['swell', 'join', 'walk', 'retro', 'pre'];

// ---- responders that need the event's times
function onsetOf(spec) { const e = spec.audio.events && spec.audio.events[0]; return e ? e.at : null; }
function slotWordsT(spec) { const w = E.events.targetWords(spec); return { words: w, slots: E.events.slotWords(spec, w) }; }
/** before: cue = voice + the item's tokens before the onset, at the slot's token index. */
function beforeAcc(B, spec, it, si) {
  const sl = spec.question.slots[si], span = spanOf(spec, it, si, sl.answer);
  if (!span || !Array.isArray(sl.options) || sl.options.length < 2) return null;
  const on = onsetOf(spec), tw = slotWordsT(spec).words;
  // tokens heard before the onset: the item's tokens whose words start before it (item order = target parts in order)
  let cut = 0; const wordsInItemOrder = [];
  Object.keys(it.at).map(Number).sort((a, b) => a - b).forEach((pi) => tw.filter((w) => w.part === pi && w.k >= 0).sort((a, b) => a.k - b.k).forEach((w) => wordsInItemOrder.push(w)));
  wordsInItemOrder.forEach((w, i) => { if (w.t0 < on) cut = Math.max(cut, i + 1); });
  if (span[0] < cut) return null;                       // the slot's word was heard before the event: not this responder's case
  const key = spec.ex + '|' + it.voice + '|' + it.toks.slice(0, cut).join(' ') + '|' + span[0], key2 = spec.ex + '|*|' + it.toks.slice(0, cut).join(' ') + '|' + span[0];
  const c = B.get(key) || B.get(key2) || new Map();
  return pick(c, sl);
}
function rememberBefore(B, spec, it) {
  spec.question.slots.forEach((sl, si) => {
    const span = spanOf(spec, it, si, sl.answer); if (!span) return;
    for (let cut = 0; cut <= span[0]; cut++) for (const v of [it.voice, '*']) {
      const k = spec.ex + '|' + v + '|' + it.toks.slice(0, cut).join(' ') + '|' + span[0];
      if (!B.has(k)) B.set(k, new Map());
      const m = B.get(k), a = norm(sl.answer); m.set(a, (m.get(a) || 0) + 1);
    }
  });
}
function timingKey(spec, si) {
  const e = spec.audio.events[0], tw = E.events.targetWords(spec), s0 = tw.length ? tw[0].t0 : 0;
  return spec.ex + '|' + norm(spec.question.slots[si].label).replace(/what did .* say/, 'x') + '|' + e.how + '|' + Math.round((e.at - s0) * 10);
}
function timingAcc(T, spec, si) { const sl = spec.question.slots[si]; if (!Array.isArray(sl.options) || sl.options.length < 2) return null; return pick(T.get(timingKey(spec, si)) || new Map(), sl); }
function rememberTiming(T, spec) { spec.question.slots.forEach((sl, si) => { const k = timingKey(spec, si); if (!T.has(k)) T.set(k, new Map()); const m = T.get(k), a = norm(sl.answer); m.set(a, (m.get(a) || 0) + 1); }); }
/** after: the option said first after the onset (its word among the target words), uniform when none is. */
function afterAcc(spec, si) {
  const sl = spec.question.slots[si]; if (spec.ex !== 'conversation' || !Array.isArray(sl.options) || sl.options.length < 2 || sl.ask === 'who') return null;
  const on = onsetOf(spec), tw = E.events.targetWords(spec).filter((w) => w.t0 >= on - 0.05), o = sl.options.map(norm);
  for (const w of tw) { const i = o.indexOf(w.w); if (i >= 0) return o[i] === norm(sl.answer) ? 1 : 0; }
  return 1 / o.length;
}
/** afterEnd: the same, from the first event's end (the first option word heard once the sound is over). */
function afterEndAcc(spec, si) {
  const sl = spec.question.slots[si]; if (spec.ex !== 'conversation' || !Array.isArray(sl.options) || sl.options.length < 2 || sl.ask === 'who') return null;
  const e = spec.audio.events[0], end = e.at + e.dur, tw = E.events.targetWords(spec).filter((w) => w.t0 >= end - 0.05), o = sl.options.map(norm);
  for (const w of tw) { const i = o.indexOf(w.w); if (i >= 0) return o[i] === norm(sl.answer) ? 1 : 0; }
  return 1 / o.length;
}
function pick(counts, sl) {
  const o = sl.options.map(norm), a = norm(sl.answer), c = o.map((x) => counts.get(x) || 0), m = Math.max(...c);
  if (!(m > 0)) return 1 / o.length;
  const top = o.filter((x, i) => c[i] === m);
  return top.includes(a) ? 1 / top.length : 0;
}

// The listener's near-change words (paired runs): a word starting within 1 s after a change starts, or overlapping a
// swell (A5's rule when this check was written), fixed here so that the listener's cost never moves with the engine's
// own window (scene.P.NEAR); plan times, as scene.near(spec, null)
function simNear(spec) {
  const m = spec.meta, ch = ((spec.audio && spec.audio.changes) || []).filter((c) => c && typeof c.at === 'number' && !(c.kind === 'walk' && c.ignored));
  if (!ch.length) return null;
  const words = E.events.targetWords(spec);
  return (m.scoredAt || []).map((sa) => (sa || []).some((pw) => (pw[1] || []).some((k) => {
    const q = words.find((x) => x.part === pw[0] && x.k === k);
    if (!q) return false;
    return ch.some((c) => { const end = c.at + (typeof c.dur === 'number' && c.kind === 'swell' ? c.dur : 0); return (q.t0 >= c.at && q.t0 < c.at + 1.0) || (c.kind === 'swell' && q.t0 < end && q.t1 > c.at); });
  })));
}

function run(o = {}) {
  const on = o.on !== false, arm = o.arm || 'both', SUR = on && arm !== 'scene' ? SURPRISE : { mode: 'off' }, ends = [], scOn = on && arm !== 'events';
  const nearCost = {}, NC = (k) => (nearCost[k] = nearCost[k] || { n: 0, d: 0, est: [] });
  const bins = {}, plannedEv = [], counts = { trials: 0, ev: 0, ch: 0, tpl: 0, retro: 0, pre: 0, lead: [] }, sizes = [];
  const rates = {}, cover = { n: 0, bad: [], how: {}, after: {}, slots: {} }, pooled = {};
  const RT = (k) => (rates[k] = rates[k] || { elig: 0, planned: 0, got: 0, same: 0 }), PL = (k) => (pooled[k] = pooled[k] || { n: 0, v: 0, ch: 0, tg: 0 });
  const B = (k) => (bins[k] = bins[k] || { n: 0, mem: 0, ch: 0, tg: 0, bn: 0, bef: 0, bch: 0, btg: 0, tn: 0, tim: 0, tch: 0, ttg: 0, an: 0, aft: 0, ach: 0, atg: 0 });
  const tgt = (c, six) => (six ? Math.max(c + 0.05, 0.3) : c + 0.05);
  for (let li = 0; li < N; li++) {
    const r = ES.core.rng(SEED + ':' + li), S = makeLearner(ES, li, r.fork('who'));
    let now = DAY0;
    const lr = E.learner.create(null, () => now); lr.state.seed = 'sur' + li;
    lr.state.first = DAY0 - 8 * DAY;
    // rungs spread over players; every change kind and template entered (contexts with and without headphones)
    lr.state.ev = {}; ['crowd', 'far', 'repair', 'conversation'].forEach((ex) => { lr.state.ev[ex] = { r: 1 + (li % 5), since: DAY0, d: '', at: DAY0, n: 0, h: [], last: [], k: {} }; });
    const M = makeMemory(), BM = new Map(), TM = new Map(), log = { sessions: [] };
    let sid = 0;
    for (let day = 0; day < DAYS; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (r.next() > S.adherence) continue;
      now = DAY0 + day * DAY;
      const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day) });
      const sess = { id: 's' + sid++, start: now, end: now, answered: 0, sets: [] };
      for (const st of plan.sets) {
        const ck = lr.ctxKey(st.exId, S.headphones);
        if (scOn && (E.scene.P.KINDS[st.exId] || E.scene.P.TEMPLATES[st.exId])) { const rr = E.scene.rec(lr, ck, true); KINDS.forEach((k) => { if (rr.k[k] === undefined) rr.k[k] = 'Mon Jan 05 2026'; }); }
        const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'sur:' + li + ':' + sid + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
          avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, packs: plan.phase, surprise: SUR, scene: scOn ? undefined : false });
        let spec, n = 0;
        while ((spec = E.flow.next(sc))) {
          counts.trials++;
          const ex = spec.ex, it = itemOf(ES, spec.audio, spec.meta), m = spec.meta, caught = !!m.catch;
          const evT = !!spec.audio.events, chK = spec.audio.changes ? spec.audio.changes[0].kind : null, tpl = m.scene && m.scene.tpl ? m.scene.tpl.kind : null;
          // rates (C12-09): eligible trials of the sets that hold events, by the set's rung
          const sev = sc.set.ev;
          if (sev && sev.rate > 0 && sc.i >= E.events.P.FIRST && !caught) {
            const rr = RT(ex + ' r' + sev.rung); rr.elig++;
            if (sev.at[sc.i]) { rr.planned++; if (evT) { rr.got++; if (m.ev.rung === sev.rung) rr.same++; } }
          }
          // cover (C12-01, science M1): rungs 1–2 never overlap a key word (plan times)
          if (evT && m.ev.rung <= 2) {
            const tw = E.events.targetWords(spec), keys = E.events.keySpans(spec, tw, E.events.slotWords(spec, tw), ex === 'conversation' ? E.events.convOptions(spec) : null);
            spec.audio.events.forEach((e) => {
              cover.n++; const hk = ex + ' r' + m.ev.rung + ' ' + e.how; cover.how[hk] = (cover.how[hk] || 0) + 1;
              keys.forEach((k) => { if (e.at < k.t1 - 1e-9 && e.at + e.dur > k.t0 + 1e-9 && cover.bad.length < 20) cover.bad.push(ex + ' r' + m.ev.rung + ' ' + e.kind + ' ' + e.how + ' over ' + (k.lock ? 'lock' : k.w.w) + ' ' + JSON.stringify([e.at, e.dur, k.t0, k.t1])); });
            });
          }
          if (typeof spec.audio.lead === 'number') counts.lead.push(spec.audio.lead);
          if (evT) { counts.ev++; plannedEv.push({ p: m.planned, floor: !!m.decision.floor, cost: m.decision.ev || 0, ex, d: m.decision, w: !!spec.setting.warmup, a: !!spec.setting.anchor }); }
          if (chK) counts.ch++; if (tpl) { counts.tpl++; counts[tpl]++; }
          if (!caught && (evT || chK || tpl)) {
            E.events.tag(spec, null); E.scene.near(spec, null);
            const kind = (evT ? 'ev r' + m.ev.rung : '') + (chK ? ' ' + chK : '') + (tpl ? ' ' + tpl : '');
            if (evT && m.tags) m.tags.forEach((t) => { const sk = ex + ' r' + m.ev.rung; const o = cover.slots[sk] = cover.slots[sk] || { during: 0, after: 0, clear: 0, trials: 0 }; o[t]++; });
            if (evT && m.tags) cover.slots[ex + ' r' + m.ev.rung].trials++;
            spec.question.slots.forEach((sl, si) => {
              const tag = (m.tags && m.tags[si]) || 'clear', A = B(ex + ' | ' + kind.trim() + ' | ' + tag), mm = answerSlot(M, ES, spec, it, si);
              if (!mm || mm.typed || m.memoryPossible) return;
              const six = sl.options.length >= 6, tg1 = tgt(mm.chance, six);
              A.n++; A.mem += mm.acc; A.ch += mm.chance; A.tg += tg1;
              const pl = (name, v) => { const q = PL(ex + ' | ' + name); q.n++; q.v += v; q.ch += mm.chance; q.tg += tg1; };
              pl('memory', mm.acc);
              if (evT && tag !== 'clear') {
                const b = beforeAcc(BM, spec, it, si); if (b !== null) { A.bn++; A.bef += b; A.bch += mm.chance; A.btg += tg1; pl('before', b); }
                const t = timingAcc(TM, spec, si); if (t !== null) { A.tn++; A.tim += t; A.tch += mm.chance; A.ttg += tg1; pl('timing', t); }
              }
              if (evT) {
                const f = afterAcc(spec, si); if (f !== null) { A.an++; A.aft += f; A.ach += mm.chance; A.atg += tg1; pl('after', f); }
                const g = afterEndAcc(spec, si); if (g !== null) pl('afterEnd', g);
              }
            });
          }
          // the listener's own cost of a sound or a change on the words it covers (paired runs; the engine is not told)
          let off = null, nearCheck = null;
          if (o.cost && !caught && (evT || chK)) {
            if (evT && !m.tags) E.events.tag(spec, null);
            if (chK && m.near === undefined) E.scene.near(spec, null);
            const sn = chK ? simNear(spec) : null;
            off = spec.question.slots.map((sl, si) => (m.tags && m.tags[si] === 'during' ? -0.8 : m.tags && m.tags[si] === 'after' ? -0.4 : 0) + (sn && sn[si] ? -0.5 : 0));
            // the listener's true cost (accuracy, every offset it pays) of the words A5 counts as near a change on an
            // evidence trial, for its estimate
            if (chK && !evT && E.evidence(spec) && m.near) m.near.forEach((nr, si) => { if (nr) { const q = NC(ex); q.n++; q.d += pTrue(S, spec, 0, si) - pTrue(S, spec, off[si], si); } });
          }
          // the plan's accuracy without the scene's cost (A5's p0) against the listener's own (without any cost), by slot
          // group: near-change slots, the other slots of change trials, slots of trials without a change (sets with changes)
          if (on && !caught && E.evidence(spec) && !spec.setting.warmup && sc.set.scn && Object.keys(sc.set.scn.kinds || {}).length && typeof m.planned === 'number') {
            const p0 = m.planned + (m.decision && typeof m.decision.scn === 'number' ? m.decision.scn : 0), q = NC(ex);
            q.g = q.g || { near: [0, 0], other: [0, 0], plain: [0, 0] };
            spec.question.slots.forEach((sl, si) => { const k = chK ? (m.near && m.near[si] ? 'near' : 'other') : 'plain'; q.g[k][0]++; q.g[k][1] += p0 - pTrue(S, spec, 0, si); });
            nearCheck = { q, p0, keys: spec.question.slots.map((sl, si) => (chK ? (m.near && m.near[si] ? 'near' : 'other') : 'plain')), pw: spec.question.slots.map((sl, si) => pTrue(S, spec, (off && off[si]) || 0, si)) };
          }
          const { response } = respond(S, spec, 0, off);
          now += 7000;
          const ans = E.flow.answer(sc, spec, response);
          // A5's residuals as the engine records them (p0 − the scored slot) against their expectation (p0 − the
          // listener's probability with its cost), per slot group
          if (nearCheck && ans.result && Array.isArray(ans.result.slots)) {
            const q = nearCheck.q; q.r = q.r || {};
            nearCheck.keys.forEach((k, si) => { const sl = ans.result.slots[si]; if (!sl) return; const o2 = q.r[k] = q.r[k] || [0, 0, 0]; o2[0]++; o2[1] += nearCheck.p0 - (sl.correct ? 1 : 0); o2[2] += nearCheck.p0 - nearCheck.pw[si]; });
            if (ans.result.slots.length !== nearCheck.keys.length) q.mis = (q.mis || 0) + 1;
          }
          if (!caught) {
            remember(M, ex, it); rememberBefore(BM, spec, it);
            if (evT) rememberTiming(TM, spec);
            spec.question.slots.forEach((sl, si) => { if (Array.isArray(sl.options) && sl.kind !== 'locate' && !spanOf(spec, it, si, sl.answer)) rememberWho(M, ex, it, sl.label, sl.answer); });
          }
          if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n); blk.items.forEach((x) => remember(M, st.exId, itemOf(ES, x.audio, { voices: [x.voice] }))); now += blk.n * 4500; } }
          n++;
        }
        const rec = E.flow.end(sc); sess.sets.push(Object.assign({ ex: st.exId, n }, rec)); sess.answered += n;
      }
      log.sessions.push(sess);
    }
    sizes.push({ ev: JSON.stringify(lr.state.ev || {}).length, scn: JSON.stringify(lr.state.scn || {}).length, evb: JSON.stringify(lr.state.evb || {}).length, learner: JSON.stringify(lr.state).length });
    Object.keys(lr.state.dials).forEach((k) => {
      const i = k.lastIndexOf('.'), ck = k.slice(0, i), id = k.slice(i + 1), ex = ck.split('@')[0], d = E.dialDef(ex, id), p = lr.state.dials[k];
      if (!d || !p || !(p.n >= 10)) return;
      ends.push({ li, key: k, m: p.m, n: p.n, step: d.kind === 'ord' ? 0.5 : d.unit === 'dB' ? 1.5 : (d.step || 1) * 6, dir: d.dir, th: trueTheta(S, ex, ck, d, now) });
    });
    Object.keys(lr.state.scn || {}).forEach((ck) => { const r = lr.state.scn[ck], ex = ck.split('@')[0]; if (r && r.cc && r.cc.n >= E.scene.P.CC.n0) { const q = NC(ex); q.est.push(E.scene.changeCost(r)); (q.sn = q.sn || []).push(r.cc.s / r.cc.n); (q.bm = q.bm || []).push(r.cc.m > 0 ? r.cc.b / r.cc.m : 0); (q.nn = q.nn || []).push(r.cc.n); } });
  }
  return { bins, plannedEv, counts, sizes, ends, rates, cover, pooled, nearCost };
}

// --conv (RV12-science M3): Conversation with forced surprises (pressure-like sets: every trial after the first two) at
// rungs 1–5, many sets; per rung and pooled: the responder that picks the first option word starting after the onset
// (after) or after the sound's end (afterEnd), one that avoids that word and picks among the said options (avoid), and
// the word-catcher that picks a said option without the sound (said). Target: after ≤ chance + 0.05 pooled.
if (args.includes('--conv')) {
  const SETS = +opt('sets', 60), acc = {}, A = (k) => (acc[k] = acc[k] || { n: 0, on: 0, end: 0, avoid: 0, said: 0, s: {} });
  for (const rung of [1, 2, 3, 4, 5]) for (let s = 0; s < SETS; s++) {
    let t = DAY0;
    const lr = E.learner.create(null, () => t); lr.state.seed = 'cv' + s; lr.state.first = DAY0 - 9 * DAY;
    lr.state.ev = { conversation: { r: rung, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {}, pv: 2 } };
    const sc = E.flow.start('conversation', { learner: lr, seed: SEED + ':cv:' + rung + ':' + s, surprise: SURPRISE, pressure: { target: 0.6 }, trials: 12 });
    let spec;
    while ((spec = E.flow.next(sc))) {
      const sl = spec.audio.events && !spec.meta.catch ? spec.question.slots.find((x) => x.ask !== 'who' && Array.isArray(x.options)) : null;
      if (sl) {
        const o = sl.options.map(norm), a = norm(sl.answer), tw = E.events.targetWords(spec), e = spec.audio.events[0];
        const said = o.filter((x) => tw.some((w) => w.w === x));
        const first = (from) => { for (const w of tw) if (w.t0 >= from - 0.05) { const i = o.indexOf(w.w); if (i >= 0) return o[i]; } return null; };
        const f0 = first(e.at), f1 = first(e.at + e.dur), avoidPool = said.filter((x) => x !== f0);
        for (const q of [A('r' + spec.meta.ev.rung), A('pooled')]) {
          q.n++; q.on += f0 === null ? 1 / o.length : f0 === a ? 1 : 0; q.end += f1 === null ? 1 / o.length : f1 === a ? 1 : 0;
          q.avoid += avoidPool.length ? (avoidPool.includes(a) ? 1 / avoidPool.length : 0) : 1 / o.length; q.said += said.includes(a) ? 1 / said.length : 0;
          q.s[said.length] = (q.s[said.length] || 0) + 1;
        }
      }
      E.flow.answer(sc, spec, { picks: spec.question.slots.map((x) => x.answer) });
      t += 7000;
    }
  }
  console.log('Conversation, forced surprises (' + SETS + ' sets a rung): responder accuracy (chance 0.25; target for after ≤ 0.30)');
  console.log('  ' + 'rung'.padEnd(8) + 'n'.padStart(6) + '  after  afterEnd  avoid  said-catcher  options said');
  Object.entries(acc).sort().forEach(([k, q]) => console.log('  ' + k.padEnd(8) + String(q.n).padStart(6) + '  ' + (q.on / q.n).toFixed(3) + '  ' + (q.end / q.n).toFixed(3) + '     ' + (q.avoid / q.n).toFixed(3) + '  ' + (q.said / q.n).toFixed(3) + '         ' + JSON.stringify(q.s)));
  const P = acc.pooled, ok = P && P.on / P.n <= 0.3 + 1e-9;
  console.log(ok ? 'after responder within chance + 0.05 pooled' : 'AFTER RESPONDER ABOVE chance + 0.05');
  const jf = opt('json', null); if (jf) fs.writeFileSync(jf, JSON.stringify(acc, null, 1));
  process.exit(args.includes('--check') && !ok ? 1 : 0);
}
if (args.includes('--paired')) {
  const cost = !args.includes('--no-cost'), arm = opt('arm', 'both'), cut = String(opt('scene-off', '')).split(',').filter(Boolean);
  // --scene-off lead,changes,switch: the scene without its roving leads (A1), its changes and templates (A2, A4) or its
  // place switches (A3), in both runs (the "off" run has no scene anyway)
  if (cut.includes('lead')) E.scene.P.LEAD.ex = {};
  if (cut.includes('changes')) { E.scene.P.KINDS = {}; E.scene.P.TEMPLATES = {}; }
  if (cut.includes('switch')) E.scene.P.SWX = {};
  // --near skip | true: A5 never counts a near-change word (it waits for ever), or counts it with the listener's true cost
  // (0.5 logit on every factor, as the simulated listener pays it) instead of the learned estimate
  const nearMode = opt('near', '');
  if (nearMode === 'skip') E.scene.P.CC.n0 = 1e12;
  const t1 = Date.now(), A = run({ on: true, cost, arm }), B = run({ on: false, cost }), byKey = new Map();
  B.ends.forEach((x) => byKey.set(x.li + '|' + x.key, x));
  const diffs = A.ends.filter((x) => byKey.has(x.li + '|' + x.key)).map((x) => { const y = byKey.get(x.li + '|' + x.key); return { key: x.key, d: x.dir * (x.m - y.m) / x.step }; });
  const md = (a) => { const b = a.slice().sort((p, q) => p - q); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };
  const byEx = {}; diffs.forEach((x) => { const ex = x.key.split('@')[0].split('.')[0]; (byEx[ex] = byEx[ex] || []).push(x.d); });
  const med = md(diffs.map((x) => x.d)), lower = diffs.filter((x) => x.d < 0).length / Math.max(1, diffs.length);
  console.log('paired (' + N + ' players × ' + DAYS + ' days, ' + ((Date.now() - t1) / 1000).toFixed(0) + ' s): ' + diffs.length + ' dials; median (on − off) ' + (med === null ? '—' : med.toFixed(3)) + ' steps (positive = more able with surprises on); less able with them on: ' + (100 * lower).toFixed(0) + ' %');
  const err = (R) => { const o = {}; R.ends.forEach((x) => { const ex = x.key.split('@')[0].split('.')[0]; (o[ex] = o[ex] || []).push(x.dir * (x.m - x.th) / x.step); }); return o; };
  const eA = err(A), eB = err(B);
  if (nearMode) console.log('diagnostic: near-change words ' + (nearMode === 'skip' ? 'never counted' : nearMode));
  if (arm !== 'both' || !cost || cut.length) console.log('diagnostic: on run with ' + (arm === 'both' ? 'surprises and the scene' : arm === 'events' ? 'surprises only' : 'the scene only') + (cut.length ? ' (scene without ' + cut.join(', ') + ')' : '') + (cost ? '' : ', no listener cost'));
  Object.entries(byEx).sort().forEach(([ex, a]) => {
    const nc = A.nearCost[ex], est = nc && nc.est.length ? md(nc.est) : null;
    console.log('  ' + ex.padEnd(14) + String(a.length).padStart(4) + ' dials, median ' + md(a).toFixed(3) + '   end error on ' + (eA[ex] ? md(eA[ex]).toFixed(3) : '—') + ', off ' + (eB[ex] ? md(eB[ex]).toFixed(3) : '—') +
      (nc && nc.n ? '   near-change cost: true ' + (nc.d / nc.n).toFixed(3) + ' (' + nc.n + ' words), estimate ' + (est === null ? '—' : est.toFixed(3)) + ' (' + nc.est.length + ' contexts; near residual ' + md(nc.sn).toFixed(3) + ', baseline ' + md(nc.bm).toFixed(3) + ', n ' + md(nc.nn).toFixed(0) + ')' : '') +
      (nc && nc.g ? '   p0 − true: ' + ['near', 'other', 'plain'].map((k) => k + ' ' + (nc.g[k][0] ? (nc.g[k][1] / nc.g[k][0]).toFixed(3) : '—') + ' (' + nc.g[k][0] + ')').join(', ') : '') +
      (nc && nc.r ? '   residual scored/expected: ' + ['near', 'other', 'plain'].map((k) => k + ' ' + (nc.r[k] ? (nc.r[k][1] / nc.r[k][0]).toFixed(3) + '/' + (nc.r[k][2] / nc.r[k][0]).toFixed(3) : '—')).join(', ') + (nc.mis ? ' (slot count mismatch ' + nc.mis + ')' : '') : ''));
  });
  console.log('events on: ' + A.counts.ev + ' event trials, ' + A.counts.ch + ' change trials of ' + A.counts.trials);
  const pass = med !== null && med >= -0.25;
  console.log(pass ? 'dials not lowered by surprise and change trials (median ≥ −0.25 step)' : 'DIALS LOWERED: median below −0.25 step');
  const jf = opt('json', null); if (jf) fs.writeFileSync(jf, JSON.stringify({ learners: N, days: DAYS, median: med, lower, byEx: Object.fromEntries(Object.entries(byEx).map(([k, a]) => [k, { n: a.length, median: md(a) }])) }, null, 1));
  process.exit(args.includes('--check') && !pass ? 1 : 0);
}

const t0 = Date.now(), res = run(), noise = (c, n) => 2.5 * Math.sqrt(Math.max(0, c * (1 - c)) / Math.max(1, n));
const f3 = (x) => (x === null || !isFinite(x) ? '  —  ' : x.toFixed(3));
let missed = 0;
const rows = Object.entries(res.bins).sort((a, b) => (a[0] < b[0] ? -1 : 1)), out = { learners: N, days: DAYS, bins: {} };
console.log('surprise and change trials: ' + N + ' players × ' + DAYS + ' days (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s); acc vs the R14 target per bin (chance + 0.05; six options 1/4 + 0.05; * beyond noise)');
console.log('bin'.padEnd(44) + 'slots  memory  chance   before (n)      timing (n)      after (n)');
for (const [k, A] of rows) {
  const c = A.n ? A.ch / A.n : null, m = A.n ? A.mem / A.n : null, bad = A.n >= 20 && m > A.tg / A.n + noise(c, A.n);
  const bc = A.bn ? A.bch / A.bn : null, b = A.bn ? A.bef / A.bn : null, bbad = A.bn >= 20 && b > A.btg / A.bn + noise(bc, A.bn);
  const tc = A.tn ? A.tch / A.tn : null, t = A.tn ? A.tim / A.tn : null, tbad = A.tn >= 20 && t > A.ttg / A.tn + noise(tc, A.tn);
  const ac = A.an ? A.ach / A.an : null, a = A.an ? A.aft / A.an : null, abad = A.an >= 20 && a > A.atg / A.an + noise(ac, A.an);
  if (bad || bbad || tbad || abad) missed++;
  out.bins[k] = { n: A.n, memory: m, chance: c, before: b, beforeN: A.bn, timing: t, timingN: A.tn, after: a, afterN: A.an, bad: bad || bbad || tbad || abad };
  console.log(k.padEnd(44) + String(A.n).padStart(5) + '  ' + f3(m) + (bad ? '*' : ' ') + ' ' + f3(c) + '   ' + (A.bn ? f3(b) + (bbad ? '*' : ' ') + ' (' + A.bn + ')' : '   —      ').padEnd(16) + (A.tn ? f3(t) + (tbad ? '*' : ' ') + ' (' + A.tn + ')' : '   —      ').padEnd(16) + (A.an ? f3(a) + (abad ? '*' : ' ') + ' (' + A.an + ')' : '—'));
}
const pe = res.plannedEv, below = pe.filter((x) => x.p < E.model.floor - 1e-9), belowNoFloor = below.filter((x) => !x.floor);
out.planned = { eventTrials: pe.length, belowFloor: below.length, belowFloorPlannable: belowNoFloor.length, meanPlanned: pe.length ? pe.reduce((a, x) => a + x.p, 0) / pe.length : null, meanCost: pe.length ? pe.reduce((a, x) => a + x.cost, 0) / pe.length : null };
const C = res.counts, L = C.lead;
out.counts = { trials: C.trials, events: C.ev, changes: C.ch, templates: C.tpl, retro: C.retro, pre: C.pre, leadMean: L.length ? L.reduce((a, x) => a + x, 0) / L.length : null };
const sz = res.sizes, mx = (k) => Math.max(...sz.map((s) => s[k]));
out.sizes = { ev: mx('ev'), scn: mx('scn'), evb: mx('evb'), learner: mx('learner') };
if (args.includes('--why')) belowNoFloor.slice(0, 12).forEach((x) => console.log('  below:', x.ex, 'planned', x.p, 'warm', x.w, 'anchor', x.a, JSON.stringify(x.d)));
console.log('event trials: ' + pe.length + ', planned accuracy with the event mean ' + f3(out.planned.meanPlanned) + ' (event cost ' + f3(out.planned.meanCost) + '); below the 0.65 floor ' + below.length + ' (' + belowNoFloor.length + ' where the easiest levels would have reached it)');
console.log('trials ' + C.trials + ': events ' + C.ev + ', changes ' + C.ch + ', templates ' + C.tpl + ' (retro ' + C.retro + ', pre ' + C.pre + '); mean lead ' + f3(out.counts.leadMean) + ' s');
console.log('learner record after ' + DAYS + ' days (max over players, characters): ev ' + out.sizes.ev + ', scn ' + out.sizes.scn + ', evb ' + out.sizes.evb + ', whole learner ' + out.sizes.learner);
console.log(missed ? missed + ' bin(s) above target' : 'every bin within target');
// M7 fix round: rates, cover, pooled responders
let rateBad = 0;
console.log('rates (C12-09): per exercise and the set\'s rung, eligible trials of sets with events, planned, delivered (any rung / the set\'s rung), delivered ÷ planned');
Object.entries(res.rates).sort().forEach(([k, r]) => {
  const q = r.planned ? r.got / r.planned : null, bad = r.planned >= 20 && q < 0.5; if (bad) rateBad++;
  console.log('  ' + k.padEnd(18) + String(r.elig).padStart(6) + String(r.planned).padStart(7) + String(r.got).padStart(7) + ' / ' + String(r.same).padEnd(6) + (q === null ? '—' : q.toFixed(2)) + (bad ? '  BELOW HALF' : ''));
});
out.rates = res.rates;
const cv = res.cover;
console.log('cover (rungs 1–2): ' + cv.n + ' events, ' + cv.bad.length + ' over a key word' + (cv.bad.length ? ': ' + cv.bad.slice(0, 4).join('; ') : '') + '; placed ' + Object.entries(cv.how).sort().map(([k, v]) => k + ' ' + v).join(', '));
console.log('scored slots on event trials by tag (during/after/clear) and after-words per event trial:');
Object.entries(cv.slots).sort().forEach(([k, o]) => console.log('  ' + k.padEnd(18) + [o.during, o.after, o.clear].join(' / ').padEnd(18) + (o.trials ? (o.after / o.trials).toFixed(3) : '—')));
out.cover = { n: cv.n, bad: cv.bad.length, how: cv.how, slots: cv.slots };
let poolBad = 0;
console.log('pooled per exercise × responder (value, chance, target, n; * above target + 2.5 SE; Conversation after strictly ≤ target):');
Object.entries(res.pooled).sort().forEach(([k, q]) => {
  const v = q.v / q.n, c = q.ch / q.n, tg = q.tg / q.n, se = Math.sqrt(Math.max(0, c * (1 - c)) / Math.max(1, q.n));
  const strict = /^conversation \| after/.test(k), bad = q.n >= 20 && (strict ? v > tg + 1e-9 : v > tg + 2.5 * se);
  if (bad) poolBad++;
  console.log('  ' + k.padEnd(30) + v.toFixed(3) + (bad ? '*' : ' ') + ' ' + c.toFixed(3) + ' ' + tg.toFixed(3) + ' ' + String(q.n).padStart(6));
});
out.pooled = res.pooled;
const jf = opt('json', null); if (jf) fs.writeFileSync(jf, JSON.stringify(out, null, 1));
if (args.includes('--check') && (missed || belowNoFloor.length || rateBad || cv.bad.length || poolBad)) process.exit(1);
