// R14 (CONTRACTS-v1.1 §7, 2026-12-04): memory must not answer. Simulated players (tests/sim/learners.mjs: the usual
// mix of improvers, early, stalled and weak learners, with their adherence) train in Edge through the real planner,
// flow, controller and generators on the data as built. Every scored slot is answered by R14's memory responder
// (tests/sim/memory.mjs: the item's other words, the voice and the prompt; most specific remembered cue first),
// reported per exercise and week against the target:
//   default options: within chance + 0.05;  the six-option step: within 1/4 + 0.05;  typed rounds (no options): the
//   answer typed from memory right ≤ 1/4 + 0.05 (assumed: the same cue sets of four).
// Profiles: variety pinned low (0: the fewest voices, the strongest case for memory) and high (1). Formats: the
// player's own ladder ('tap') and the six-option step forced wherever an exercise has it ('six').
// Information beside it: replays (the share of trials whose item the player had heard before; PLAN A3's 25 % was
// withdrawn by R14), the per-part responder, the call-sign responder of RV11-stimuli S11-02 (only the call sign on
// screen; target chance + 0.05) and, with --packs, the D1 check of RV11-code H1: every clip a planned set draws is in
// a pack the gate loads for it (packsNeeded) or a first-stage pack (a fake loader holds exactly those).
// Fix round 4 (RV11b-stimuli): beside it, with the same targets, the anti-recent responders of S11b-01 (drop the last
// 1 or 3 answers of the same slot in the set; every exercise), Repair's syllable-counting and gap-length responders of
// S11b-03 (split by context level; the gap-length one is reported, not judged) and the rhyme-majority responder of
// S11b-04 (six-option slots). A row fails only beyond sampling noise (S11b-10): above its target + 2.5 binomial
// standard errors of its chance level.
// 1.3 P8 (R14 (c) as amended by CONTRACTS-v1.3 K22): talks and recorded sentences count again 28 days after the last hearing, so
// the check runs 84 days (--days 84) with a responder that forgets a hearing after 28 days (--forget; R25's assumption, the same
// number as the app's), and reports the returns that count apart, with the same target.
// Usage: node tests/sim/items.mjs [--learners 12] [--days 28|84] [--forget 28] [--variety low,high|edge] [--format tap,six]
//        [--packs] [--no-fresh] [--all-voices] [--check] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { loadEngine } from './load.mjs';
import { makeLearner, respond, newDay, hear } from './learners.mjs';
import { norm } from './solver.mjs';
import { itemOf, spanOf, makeMemory, remember, rememberWho, answerSlot, callSign, rememberCallSign } from './memory.mjs';
import { antiRecentAcc, syllableAcc, gapLengthAcc, rhymeMajorityAcc } from './shortcuts.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +opt('learners', 12), DAYS = +opt('days', 28), DAY = 86400000, DAY0 = Date.UTC(2026, 0, 5, 17, 0, 0);
const FORGET = +opt('forget', DAYS > 28 ? 28 : 0);                        // days a hearing is remembered (0: for ever)
const VARIETY = opt('variety', 'low,high').split(','), FORMATS = opt('format', 'tap,six').split(','), PACKS = args.includes('--packs');
// --loader m.mjs: a module whose loadVirtual() returns ES with what-if data (e.g. a planned build before its renders)
const LOADER = opt('loader', null);
const ES = LOADER ? (await import(path.resolve(LOADER))).loadVirtual() : loadEngine({ realData: true }), E = ES.engine, C = E.items.common, CL = ES.data.manifest.clips, PK = ES.data.packs || {};
if (args.includes('--no-fresh')) C.FRESH.ex = {};
if (args.includes('--all-voices')) { const vp = E.items.data.voicePool; E.items.data.voicePool = (o) => vp(Object.assign({}, o, { breadth: undefined })); }
const FIRST = Object.keys(PK).filter((n) => PK[n] && PK[n].stage === 'first');
const setFormat0 = E.answers && E.answers.setFormat;

// every clip a spec plays (fix3-core's ES.engine.packs.clipsOf when present), with its role
function clipsOf(spec) {
  if (E.packs && typeof E.packs.clipsOf === 'function') return E.packs.clipsOf(spec).map((id) => ({ id, role: roleOf(spec, id) }));
  const out = [], add = (id, role) => { if (id) out.push({ id, role }); }, A = spec.audio || {};
  const walk = (a) => {
    (a.parts || []).forEach((p) => add(p.clip, p.role || 'target'));
    (a.beds || []).forEach((b) => { add(b.bed, 'bed'); (b.clips || []).forEach((id) => add(id, 'bed')); (b.seats || []).forEach((s) => (s.clips || []).forEach((id) => add(id, 'bed'))); });
    if (a.room && a.room.ir) add(a.room.ir, 'room');
    if (a.live) { const L = a.live; if (L.target) { add(L.target.clip, 'target'); (L.target.clips || []).forEach((id) => add(id, 'target')); } (L.decoys || []).forEach((d) => { add(d.clip, 'decoy'); (d.clips || []).forEach((id) => add(id, 'decoy')); }); if (L.bed) { add(L.bed.bed, 'bed'); (L.bed.clips || []).forEach((id) => add(id, 'bed')); } }
  };
  walk(A); ((spec.feedback && spec.feedback.replays) || []).forEach((r) => r && r.audio && walk(r.audio));
  return out;
}
function roleOf(spec, id) { const p = ((spec.audio || {}).parts || []).find((x) => x.clip === id); return p ? p.role || 'target' : 'other'; }

function run(variety, format) {
  const per = {}, packFails = {};
  const P = (ex, w) => { const k = ex + '|' + w; return (per[k] = per[k] || { ex, w, n: 0, acc: 0, ch: 0, tg: 0, inf: 0, part: 0, tn: 0, tacc: 0, cn: 0, cacc: 0, cch: 0, trials: 0, rep: 0, n6: 0, mpn: 0, mpacc: 0, inv: 0, ctg: 0, ret: R4(),
    r4: { ar1: R4(), ar3: R4(), syl_hi: R4(), syl_lo: R4(), gap_hi: R4(), gap_lo: R4(), rhyme: R4() } }); };
  const R4 = () => ({ n: 0, acc: 0, ch: 0, tg: 0 });
  const add4 = (A, acc, ch, six) => { if (acc === null || acc === undefined) return; A.n++; A.acc += acc; A.ch += ch; A.tg += six ? Math.max(ch + 0.05, 0.3) : ch + 0.05; };
  const rr4 = ES.core.rng('fix4-responders:' + variety + ':' + format);
  // the six-option step forced wherever an exercise has it (A2), else the player's own ladder
  if (E.answers) E.answers.setFormat = format === 'six'
    ? function (lr, ex, o, write) { const f = setFormat0.apply(this, arguments); if (f.mode !== 'type' && E.answers.SIX[ex]) { f.n = 6; f.step = 'six'; } return f; }
    : setFormat0;
  for (let li = 0; li < N; li++) {
    const r = ES.core.rng('items:' + li), S = makeLearner(ES, li, r.fork('who'));
    let now = DAY0;
    const lr = E.learner.create(null, () => now); lr.state.seed = 'items' + li;
    const pin = () => { if (variety === 'edge') return; lr.state.breadth = lr.state.breadth || {}; for (const ex of E.exercises) lr.state.breadth[ex] = variety === 'low' ? 0 : 1; };
    const log = { sessions: [] }, M = makeMemory(), heard = {};
    let J = [];                                                             // the hearings the responder remembers, by day
    const keep = (fn, ...a) => { fn(M, ...a); if (FORGET) J.push([now, fn, a]); };
    let sid = 0;
    for (let day = 0; day < DAYS; day++) {
      newDay(S, 'd' + day, DAY0 + day * DAY);
      if (FORGET && J.length) { J = J.filter((x) => (DAY0 + day * DAY - x[0]) / DAY < FORGET - 0.5); const m = makeMemory(); J.forEach((x) => x[1](m, ...x[2])); Object.assign(M, m); }
      if (r.next() > S.adherence) continue;
      const nSess = r.next() < 0.1 ? 2 : 1, week = Math.floor(day / 7) + 1;
      for (let k = 0; k < nSess; k++) {
        now = DAY0 + day * DAY + k * 3 * 3600000;
        pin();
        const plan = E.planner.session({ learner: lr, log, now, mode: 'edge', rng: r.fork('plan' + day + ':' + k) });
        const sess = { id: 's' + sid++, start: now, end: now, answered: 0, sets: [] };
        for (const st of plan.sets) {
          // D1 (RV11-code H1): a fake loader holds what the gate loads for this set, plus the first-stage packs
          let allowed = null;
          if (PACKS) {
            allowed = new Set(FIRST.concat(E.packsNeeded([st.exId], { phase: plan.phase === 'first' ? 'first' : null, learner: lr, now }), st.clipPacks || []));
            ES.core = ES.core || {}; ES.core.loader = { present: (n) => allowed.has(n) };
          }
          const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'items:' + li + ':' + sid + ':' + sess.sets.length, headphones: S.headphones, kind: st.kind, hint: st.hint,
            avoidVoices: st.avoidVoices, daysAway: st.daysAway, trials: st.trials, role: st.role, packs: plan.phase });
          const checkPacks = (spec) => {
            if (!allowed) return;
            for (const c of clipsOf(spec)) {
              const pk = (CL[c.id] || {}).pack;
              if (pk && !allowed.has(pk)) { const f = (packFails[spec.ex] = packFails[spec.ex] || { trials: 0, by: {} }), key = c.role + ':' + pk; f.by[key] = (f.by[key] || 0) + 1; f.bad = true; }
            }
            if (packFails[spec.ex] && packFails[spec.ex].bad) { packFails[spec.ex].trials++; packFails[spec.ex].bad = false; }
          };
          let spec, n = 0;
          const hist = {};                                  // S11b-01: this set's answers per slot label
          while ((pin(), spec = E.flow.next(sc))) {
            const ex = spec.ex, it = itemOf(ES, spec.audio, spec.meta), key = it.toks.join(' '), A = P(ex, week);
            checkPacks(spec);
            const caught = !!(spec.meta && spec.meta.catch), learnable = !(spec.setting && spec.setting.noUpdate) && !(ex === 'voices' && spec.meta.task === 'meet');
            A.trials++; if (heard[ex + '|' + key]) A.rep++;
            if (!caught && learnable) {
              spec.question.slots.forEach((sl, si) => {
                const m = answerSlot(M, ES, spec, it, si);
                if (!m) return;
                // R14 (c): a natural recording heard before trains unscored (reported apart, not judged)
                if (spec.meta && spec.meta.memoryPossible) { A.mpn++; A.mpacc += m.acc; return; }
                // 1.3: a talk or recorded sentence that counts again (its answer may move a threshold)
                if (spec.meta && typeof spec.meta.ret === 'number' && !m.typed) add4(A.ret, m.acc, m.chance, sl.options.length >= 6);
                if (m.typed) { A.tn++; A.tacc += m.acc; return; }
                const six = sl.options.length >= 6;
                A.n++; A.acc += m.acc; A.ch += m.chance; A.part += m.part; A.inf += m.informed ? 1 : 0; A.inv += m.inverse; if (six) A.n6++;
                A.tg += six ? Math.max(m.chance + 0.05, 0.3) : m.chance + 0.05;
                // fix round 4 responders (no sound; S11b-01, -03, -04)
                if (Array.isArray(sl.options) && sl.options.length >= 2 && sl.kind !== 'locate') {
                  const h = hist[sl.label] || [], ch = 1 / sl.options.length;
                  add4(A.r4.ar1, antiRecentAcc(h, sl, 1), ch, six); add4(A.r4.ar3, antiRecentAcc(h, sl, 3), ch, six);
                  if (ex === 'repair') {
                    const lv = spec.meta.pred === 'hi' ? 'hi' : 'lo';
                    add4(A.r4['syl_' + lv], syllableAcc(ES, sl), ch, six); add4(A.r4['gap_' + lv], gapLengthAcc(ES, spec, sl, rr4), ch, six);
                  }
                  if (six) add4(A.r4.rhyme, rhymeMajorityAcc(sl), ch, true);
                }
              });
              // S11-02's call-sign responder, judged like the memory responder (six options: within 1/4 + 0.05)
              const cs = callSign(M, spec);
              if (cs) cs.forEach((c) => { if (c) { A.cn++; A.cacc += c.acc; A.cch += c.chance; A.ctg += c.chance < 0.2 ? Math.max(c.chance + 0.05, 0.3) : c.chance + 0.05; } });
            }
            const { picks } = respond(S, spec, 0);
            now += 7000;
            const ans = E.flow.answer(sc, spec, { picks });
            if (!caught) spec.question.slots.forEach((sl) => { if (Array.isArray(sl.options)) (hist[sl.label] = hist[sl.label] || []).push(sl.answer); });
            if (!caught) {
              keep(remember, ex, it); heard[ex + '|' + key] = 1; keep(rememberCallSign, FORGET ? JSON.parse(JSON.stringify({ ex: spec.ex, question: spec.question, audio: spec.audio, meta: spec.meta })) : spec);
              spec.question.slots.forEach((sl, si) => { if (Array.isArray(sl.options) && sl.kind !== 'locate' && !spanOf(spec, it, si, sl.answer)) keep(rememberWho, ex, it, sl.label, sl.answer); });
            }
            if (ans.listen) {
              const blk = E.flow.listen(sc);
              if (blk && blk.n) {
                hear(S, st.exId, blk.n); E.flow.heard(sc, blk, blk.n);
                blk.items.forEach((x) => { const xi = itemOf(ES, x.audio, { voices: [x.voice] }); keep(remember, st.exId, xi); heard[st.exId + '|' + xi.toks.join(' ')] = 1; checkPacks({ ex: st.exId, audio: x.audio, feedback: {} }); });
                now += blk.n * 4500;
              }
            }
            n++;
          }
          const rec = E.flow.end(sc); sess.sets.push(Object.assign({ ex: st.exId, n }, rec)); sess.answered += n;
          if (PACKS) delete ES.core.loader;
        }
        log.sessions.push(sess);
      }
    }
  }
  if (E.answers) E.answers.setFormat = setFormat0;
  return { per, packFails };
}

const f3 = (x) => (x === null || x === undefined || !isFinite(x) ? '  —  ' : x.toFixed(3));
const out = { learners: N, days: DAYS, runs: {} };
let missed = 0;
console.log('R14 memory responder: ' + N + ' simulated players × ' + DAYS + ' days' + (FORGET ? ' (a hearing is forgotten after ' + FORGET + ')' : '') + ', Edge, real planner, flow and generators, data as built');
console.log('acc = expected accuracy of the memory responder; target = chance + 0.05 (six options: 1/4 + 0.05); * = above target');
for (const variety of VARIETY) for (const format of FORMATS) {
  const t0 = Date.now(), res = run(variety, format), rows = Object.values(res.per).sort((a, b) => (a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : a.w - b.w));
  const name = 'variety ' + variety + ', ' + (format === 'six' ? 'six-option step' : 'default options');
  console.log('\n== ' + name + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  console.log('exercise      wk   slots   memory   chance  target  informed  per-part  least-heard   typed n  typed acc   call-sign vs chance   replays');
  const R = (out.runs[name] = {});
  // S11b-10: a row fails only above its target plus 2.5 binomial standard errors of its chance level (n ≥ 20)
  const noise = (c, n) => 2.5 * Math.sqrt(Math.max(0, c * (1 - c)) / Math.max(1, n));
  for (const A of rows) {
    const acc = A.n ? A.acc / A.n : null, ch = A.n ? A.ch / A.n : null, tg = A.n ? A.tg / A.n : null, bad = A.n >= 20 && acc > tg + noise(ch, A.n) + 1e-9;
    const tacc = A.tn ? A.tacc / A.tn : null, tbad = A.tn >= 20 && tacc > 0.3 + noise(0.25, A.tn) + 1e-9, cacc = A.cn ? A.cacc / A.cn : null, cch = A.cn ? A.cch / A.cn : null, cbad = A.cn >= 20 && cacc > A.ctg / A.cn + noise(cch, A.cn) + 1e-9;
    if (bad || tbad || cbad) missed++;
    (R[A.ex] = R[A.ex] || {})['w' + A.w] = { slots: A.n, memory: acc, chance: ch, target: tg, informed: A.n ? A.inf / A.n : null, part: A.n ? A.part / A.n : null, six: A.n6,
      inverse: A.n ? A.inv / A.n : null, typed: A.tn, typedAcc: tacc, callSign: cacc, callSignChance: cch, replays: A.trials ? A.rep / A.trials : null, trials: A.trials,
      memoryPossible: A.mpn, memoryPossibleAcc: A.mpn ? A.mpacc / A.mpn : null };
    console.log(A.ex.padEnd(13) + String(A.w).padStart(3) + String(A.n).padStart(8) + '   ' + f3(acc) + (bad ? '*' : ' ') + '  ' + f3(ch) + '  ' + f3(tg) + '   ' + f3(A.n ? A.inf / A.n : null) + '    ' + f3(A.n ? A.part / A.n : null) + '     ' + f3(A.n ? A.inv / A.n : null) +
      String(A.tn).padStart(10) + '   ' + f3(tacc) + (tbad ? '*' : ' ') + '    ' + (A.cn ? f3(cacc) + (cbad ? '*' : ' ') + ' vs ' + f3(cch) : '          —       ') + '     ' + (A.trials ? (100 * A.rep / A.trials).toFixed(1) + ' %' : '—') +
      (A.mpn ? '   (memory-possible natural slots ' + A.mpn + ', acc ' + f3(A.mpacc / A.mpn) + ')' : ''));
  }
  // 1.3 P8: returns that count, over the weeks they came in
  { const by = {}; rows.forEach((A) => { if (!A.ret.n) return; const B = by[A.ex] = by[A.ex] || { n: 0, acc: 0, ch: 0, tg: 0, w: A.w }; ['n', 'acc', 'ch', 'tg'].forEach((k) => { B[k] += A.ret[k]; }); });
    Object.keys(by).forEach((ex) => { const B = by[ex], a = B.acc / B.n, t = B.tg / B.n, bad = B.n >= 20 && a > t + noise(B.ch / B.n, B.n) + 1e-9; if (bad) missed++; R[ex].returns = { n: B.n, memory: a, target: t, from: B.w };
      console.log('returns that count: ' + ex + ', from week ' + B.w + ': ' + B.n + ' slots, memory ' + f3(a) + (bad ? '*' : '') + ', target ' + f3(t)); }); }
  // fix round 4 responders, per exercise and week (acc vs target; * = above target beyond noise)
  console.log('fix round 4 responders (acc / target, n):');
  for (const A of rows) {
    const cells = [];
    for (const [k, B] of Object.entries(A.r4)) {
      if (!B.n) continue;
      // the gap-length responder is information (a player who remembers every ending's length in that voice to
      // within 15 %: matching lengths in the content brings it from about 0.5 to about 0.4; only a gap of fixed length
      // would take it to chance); the others are judged
      const info = k.startsWith('gap_'), a = B.acc / B.n, t = B.tg / B.n, c = B.ch / B.n, bad4 = !info && B.n >= 20 && a > t + noise(c, B.n) + 1e-9;
      if (bad4) missed++;
      cells.push(k + ' ' + f3(a) + (bad4 ? '*' : '') + '/' + f3(t) + (info ? ' (info)' : '') + ' ' + B.n);
      ((R[A.ex] = R[A.ex] || {})['w' + A.w] = R[A.ex]['w' + A.w] || {})['r4_' + k] = { n: B.n, acc: a, target: t, chance: c, bad: bad4 };
    }
    if (cells.length) console.log('  ' + A.ex.padEnd(13) + String(A.w).padStart(3) + '   ' + cells.join('   '));
  }
  if (PACKS) {
    const pf = res.packFails;
    console.log('D1 draws outside the gate\'s packs (trials; role:pack × clips): ' + (Object.keys(pf).length ? Object.entries(pf).map(([ex, f]) => ex + ' ' + f.trials + ' (' + Object.entries(f.by).map(([k, v]) => k + '×' + v).join(', ') + ')').join('; ') : 'none'));
    R.packFails = pf; if (Object.keys(pf).length) missed++;
  }
}
console.log('\n' + (missed ? missed + ' row(s) above target' : 'every row within target'));
const jf = opt('json', null); if (jf) fs.writeFileSync(jf, JSON.stringify(out, null, 1));
if (args.includes('--check') && missed) process.exit(1);
