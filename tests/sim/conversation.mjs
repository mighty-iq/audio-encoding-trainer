// Conversation: every question needs the sound (ruling R17; brief docs/dev/briefs/fix3-conv.md; reviews S11-01,
// S11-10, FRESH-A H1/M2). Checks over every scored question (the tutorial's exchanges are never scored; questions
// marked practice, retired by blind readers under R17 amended, are never asked, and an exchange with no other question
// plays only in listen-only blocks):
//  (a) a "caught any word" responder: it knows which options were said in what was played, not which one answers the
//      question, and picks uniformly among those: ≤ chance + 0.10 overall and in every talker class (exact over the
//      questions and the parts heard, as the generator draws them; also reported for words said anywhere in the
//      exchange);
//  (b) R13's longest-talker responder on "Who said it?" (the voice with the most speech in what was played; ties
//      share): within chance ± 0.05 in every class (exact, from the solved versions); the first, last, most-turns and
//      "made a statement" responders are reported too;
//  (c) every question has at least three written wrong options, none equal to the answer, a homophone or other form of
//      it, or a word of the question; the answer is said in a statement by its own talker only (who said it).
// The same trials through the real generator (Monte Carlo, --trials) must agree with the exact values. It also writes,
// outside the repository, a blind question set for an independent reader: <blind>/questions.json (every scored
// question with its options in random order, no answers) and <blind>/key.json (the answers).
// Usage: node tests/sim/conversation.mjs [--trials 20000] [--blind /tmp/conv-blind] [--json out.json]
//        [--overlay file]   (test only: new clips and exchanges laid over data/, before the stimuli are published)
import fs from 'node:fs';
import path from 'node:path';
import { loadEngine } from './load.mjs';
import { norm } from './solver.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const TRIALS = +opt('trials', 20000), BLIND = opt('blind', '/tmp/conv-blind'), JSON_OUT = opt('json', null);
const OVERLAY = opt('overlay', process.env.EARSHOT_CONV_OVERLAY || '');
const ES = loadEngine({ realData: true }), E = ES.engine, G = E.items.conversation, P = E.items.convPick, Cm = E.items.common;
if (OVERLAY) {
  const o = JSON.parse(fs.readFileSync(OVERLAY, 'utf8'));
  Object.assign(ES.data.manifest.clips, o.clips);
  ES.data.vocab = Object.assign({}, ES.data.vocab, { conversations: o.conversations });
}
const K = G.content(), PH = ES.data.phon || {}, fails = [], out = { exact: {}, mc: {}, static: {} };
const fail = (m) => fails.push(m);
const pct = (x) => (x * 100).toFixed(1) + ' %';
const f3 = (x) => x.toFixed(3);

/* ---- (c) the written options and the who rule, on the data as shipped ---- */
const byId = new Map((ES.data.vocab.conversations || []).map((c) => [c.id, c]));
let nQ = 0, nTut = 0, nPr = 0;
for (const [cid, cv] of byId) {
  const tut = cv.questions.some((q) => q.tutorial === true);
  if (tut) { nTut++; continue; }
  const e = K.byId[cid];
  if (!e) { fail(cid + ': not playable (a turn clip missing or not recognised)'); continue; }
  for (const q of cv.questions) {
    // R17 amended: practice questions are checked as the others but never asked (e.practice, not e.qs)
    if (q.practice === true) nPr++; else nQ++;
    const a = norm(q.answer), qw = new Set(norm(q.q).split(' ')), foils = (q.foils || []).map(norm);
    const same = new Set([...(PH.hom && PH.hom[a]) || [], ...(PH.homo && PH.homo[a]) || [], ...(PH.forms && PH.forms[a]) || []].map(norm));
    if (foils.length < 3 || new Set(foils).size !== foils.length) fail(q.id + ': fewer than 3 written wrong options or duplicates');
    for (const f of foils) {
      if (f === a || same.has(f) || Cm.homophones(a, f)) fail(q.id + ': option ' + f + ' is the answer, a homophone or a form of it');
      if (qw.has(f)) fail(q.id + ': option ' + f + ' is a word of the question');
    }
    if (qw.has(a)) fail(q.id + ': the question holds the answer');
    const x = (q.practice === true ? e.practice || [] : e.qs).find((y) => y.id === q.id);
    if (!x) { fail(q.id + ': dropped by the generator'); continue; }
    if (q.practice === true && e.qs.some((y) => y.id === q.id)) fail(q.id + ': a practice question among the scored ones');
    if (x.wrong.length !== foils.length) fail(q.id + ': the generator keeps ' + x.wrong.length + ' of ' + foils.length + ' options');
    // who said it: the answer's turn is a statement, and no other talker says the word or a form of it
    const t = cv.turns[q.turn];
    if (/\?\s*$/.test(t.text)) fail(q.id + ': the answer is said inside a question');
    cv.turns.forEach((o, j) => { if (o.role !== q.role && o.words.map(norm).some((w) => w === a || same.has(w))) fail(q.id + ': ' + a + ' is also said by another talker (turn ' + j + ')'); });
  }
}
out.static = { exchanges: byId.size, tutorial: nTut, practiceOnly: K.practice.length, scored: K.list.length, questions: nQ, practice: nPr };
if (nTut !== K.tut.length) fail('tutorial exchanges: ' + nTut + ' in the data, ' + K.tut.length + ' kept apart by the generator');
if (K.list.some((e) => e.tutorial)) fail('a tutorial exchange is in a scored class');
if (K.list.some((e) => !e.qs.length || e.qs.some((q) => q.practice))) fail('a scored exchange without scored questions, or a practice question in e.qs');
if (K.practice.some((e) => e.qs.length || K.list.indexOf(e) >= 0)) fail('a practice-only exchange with scored questions or in a scored class');
if (K.list.reduce((a, e) => a + e.qs.length, 0) !== nQ) fail('scored questions: ' + nQ + ' in the data, ' + K.list.reduce((a, e) => a + e.qs.length, 0) + ' asked by the generator');

/* ---- exact values over the questions and versions as the generator draws them (every exchange of a class as often,
   every question of an exchange as often, versions by the solved weights q.vx) ---- */
function wordsOf(turns) { const s = new Set(); turns.forEach((t) => t.words.forEach((w) => s.add(norm(w)))); return s; }
function shownSaid(q, played, all) {
  // gistSlot: the written options said in what was played first, then the others at random; expected counts of the
  // shown options said in what was played (exact) and anywhere in the exchange (expectation over the random fill)
  const w = q.wrong.map(norm), sp = w.filter((x) => played.has(x)), rest = w.filter((x) => !played.has(x));
  const nP = Math.min(3, sp.length), fill = 3 - nP, restAll = rest.filter((x) => all.has(x)).length;
  const eAll = nP + (rest.length ? fill * restAll / rest.length : 0);
  return { kP: 1 + nP, kA: 1 + eAll, fill, rest: rest.length, restAll };
}
function expInv(fill, rest, restAll, nP) {
  // E[1 / (1 + nP + X)], X hypergeometric: fill drawn from rest, restAll of them said somewhere
  if (!fill || !rest) return 1 / (1 + nP);
  const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
  let s = 0; const tot = C(rest, fill);
  for (let x = 0; x <= fill; x++) s += C(restAll, x) * C(rest - restAll, fill - x) / tot / (1 + nP + x);
  return s;
}
const exact = {};
for (const [cls, list] of Object.entries(K.byClass)) {
  const k = list[0].talkers, b = P.balance(list), r = { n: list.length, talkers: k, caughtPlayed: 0, caughtAll: 0, stater: 0, perQuestion: [] };
  list.forEach((e) => e.qs.forEach((q) => {
    const w = 1 / (list.length * e.qs.length), all = wordsOf(e.turns);
    let qp = 0;
    q.vs.forEach((v, i) => {
      const turns = e.turns.slice(v.s, e.turns.length - v.c), played = wordsOf(turns), s = shownSaid(q, played, all), x = w * q.vx[i];
      r.caughtPlayed += x / s.kP; qp += q.vx[i] / s.kP;
      r.caughtAll += x * expInv(s.fill, s.rest, s.restAll, s.kP - 1);
      // a responder that hears which voices made a statement (not only questions) and picks among them
      const st = []; turns.forEach((t) => { if (!/\?\s*$/.test(t.text) && st.indexOf(t.role) < 0) st.push(t.role); });
      r.stater += st.indexOf(q.role) >= 0 ? x / st.length : 0;
    });
    r.perQuestion.push([q.id, Math.round(qp * 1000) / 1000]);
  }));
  Object.assign(r, { voice: b.voice.map((x) => Math.round(x * 1000) / 1000), last: b.last, longest: b.longest, most: b.most, chance: 1 / k, resid: K.fit[cls].resid });
  exact[cls] = r;
}
const allQ = Object.values(exact).flatMap((r) => r.perQuestion);
const overall = (key) => { let s = 0, n = 0; for (const [cls, list] of Object.entries(K.byClass)) { s += exact[cls][key] * list.length; n += list.length; } return s / n; };
out.exact = { classes: exact, caughtPlayed: overall('caughtPlayed'), caughtAll: overall('caughtAll') };

/* ---- Monte Carlo through the real generator (tapped answers; every dial level; with and without headphones) ---- */
const mc = { n: 0, caught: 0, caughtAll: 0, longest: 0, chanceWho: 0, byCls: {} };
for (let i = 0; i < TRIALS; i++) {
  const r = ES.core.rng('conv-r17:' + i), x = () => r.next();
  const dials = { snr: Math.round((x() * 35 - 10) * 2) / 2, talkers: Math.floor(x() * 2), overlap: Math.floor(x() * 6), similar: Math.floor(x() * 3) };
  const t = G.make(r.fork('make'), { dials, focus: 'snr' }, { headphones: x() < 0.3, breadth: x() });
  const e = K.byId[t.meta.exchange], gist = t.question.slots.find((s) => s.ask === 'gist'), who = t.question.slots.find((s) => s.ask === 'who');
  const turns = e.turns.slice(t.meta.skip, e.turns.length - t.meta.cut), played = wordsOf(turns), all = wordsOf(e.turns);
  const kP = gist.options.filter((o) => played.has(norm(o))).length, kA = gist.options.filter((o) => all.has(norm(o))).length;
  const b = (mc.byCls[t.meta.cond] = mc.byCls[t.meta.cond] || { n: 0, caught: 0, longest: 0, chance: 0 });
  // speech time per voice in what was played (word spans in the mix)
  const time = new Array(e.talkers).fill(0); t.meta.turns.forEach((y) => { time[y.v] += y.to - y.from; });
  const top = Math.max(...time), lead = time.map((y, j) => (y > top - 1e-6 ? j : -1)).filter((j) => j >= 0), ans = who.options.indexOf(who.answer);
  const lg = lead.indexOf(ans) >= 0 ? 1 / lead.length : 0;
  mc.n++; mc.caught += 1 / kP; mc.caughtAll += 1 / kA; mc.longest += lg; mc.chanceWho += 1 / e.talkers;
  b.n++; b.caught += 1 / kP; b.longest += lg; b.chance += 1 / e.talkers;
  if (kP < 1 || played.has(norm(gist.answer)) === false) fail('trial ' + i + ': the answer was not said in what was played');
}
out.mc = { trials: mc.n, caught: mc.caught / mc.n, caughtAll: mc.caughtAll / mc.n, longest: mc.longest / mc.n, chance: mc.chanceWho / mc.n,
  byClass: Object.fromEntries(Object.entries(mc.byCls).map(([c, v]) => [c, { n: v.n, caught: v.caught / v.n, longest: v.longest / v.n, chance: v.chance / v.n }])) };

/* ---- report and pass/fail ---- */
console.log('Conversation (R17): ' + out.static.exchanges + ' exchanges, ' + out.static.tutorial + ' tutorial-only, ' + out.static.practiceOnly + ' practice-only (listen-only blocks), ' +
  out.static.scored + ' scored; ' + out.static.questions + ' scored questions, ' + out.static.practice + ' practice questions (never asked)');
console.log('(c) written options and who rule: ' + (fails.length ? fails.length + ' problems' : 'every question passes'));
console.log('(a) caught-any-word responder (exact; chance 0.25, bound 0.35): played ' + f3(out.exact.caughtPlayed) + ', anywhere in the exchange ' + f3(out.exact.caughtAll));
console.log('(b) who said it, exact (chance 1/k, bound ± 0.05):');
for (const [cls, r] of Object.entries(exact)) {
  console.log('   ' + cls.padEnd(8) + ' n ' + String(r.n).padStart(2) + '  caught ' + f3(r.caughtPlayed) + '  longest ' + f3(r.longest) + ' most ' + f3(r.most) + ' last ' + f3(r.last) +
    ' voices ' + r.voice.map(f3).join('/') + '  statement-maker ' + f3(r.stater) + '  vs ' + f3(r.chance) + (r.resid > 1e-6 ? '  (solve residual ' + r.resid.toExponential(1) + ')' : ''));
  if (r.caughtPlayed > 0.25 + 0.10 + 1e-9) fail('(a) ' + cls + ': caught-any ' + f3(r.caughtPlayed) + ' > 0.35');
  for (const [nm, v] of [['longest', r.longest], ['most', r.most], ['last', r.last]].concat(r.voice.map((v, j) => ['voice ' + (j + 1), v]))) {
    if (Math.abs(v - r.chance) > 0.05 + 1e-9) fail('(b) ' + cls + ': ' + nm + ' responder ' + f3(v) + ' vs ' + f3(r.chance));
  }
}
if (out.exact.caughtPlayed > 0.35 + 1e-9) fail('(a) overall caught-any ' + f3(out.exact.caughtPlayed) + ' > 0.35');
console.log('Monte Carlo through the generator (' + out.mc.trials + ' trials): caught ' + f3(out.mc.caught) + ' (anywhere ' + f3(out.mc.caughtAll) + '), longest ' + f3(out.mc.longest) + ' vs ' + f3(out.mc.chance));
for (const [cls, v] of Object.entries(out.mc.byClass)) {
  const ex = exact[cls], se = Math.sqrt(0.25 / v.n);
  console.log('   ' + cls.padEnd(8) + ' n ' + v.n + '  caught ' + f3(v.caught) + ' (exact ' + f3(ex.caughtPlayed) + ')  longest ' + f3(v.longest) + ' (exact ' + f3(ex.longest) + ')');
  if (Math.abs(v.caught - ex.caughtPlayed) > 4 * se || Math.abs(v.longest - ex.longest) > 4 * se) fail('Monte Carlo disagrees with the exact values in ' + cls);
}
const worst = allQ.slice().sort((x, y) => y[1] - x[1]).slice(0, 8);
console.log('questions a word-catcher finds easiest (1/k over their parts heard): ' + worst.map((q) => q[0] + ' ' + q[1]).join(', '));

/* ---- the blind set (outside the repository): options as a whole-exchange trial shows them, in random order ---- */
// ids follow the shuffled order, so neighbouring ids never tell a reader which questions share an exchange
const rr = ES.core.rng('conv-blind-r17b'), qs = [], key = {};
K.list.slice().sort((a, b) => (a.id < b.id ? -1 : 1)).forEach((e) => e.qs.forEach((q) => {
  const all = wordsOf(e.turns), s = P.gistSlot(rr.fork(q.id), q, Object.fromEntries([...all].map((w) => [w, 1])));
  qs.push({ q, options: Cm.shuffle(rr.fork('order:' + q.id), s.options.slice()) });
}));
const order = Cm.shuffle(rr.fork('items'), qs).map((x, i) => {
  const id = 'b' + String(i + 1).padStart(3, '0');
  key[id] = { question: x.q.id, answer: x.q.answer };
  return { id, question: x.q.q, options: x.options };
});
fs.mkdirSync(BLIND, { recursive: true });
fs.writeFileSync(path.join(BLIND, 'questions.json'), JSON.stringify({ note: 'Answer each question from its wording and options only; one option is right.', items: order }, null, 1));
fs.writeFileSync(path.join(BLIND, 'key.json'), JSON.stringify(key, null, 1));
console.log('blind set: ' + order.length + ' questions in ' + path.join(BLIND, 'questions.json') + ' (answers in key.json)');

if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(Object.assign(out, { fails }), null, 1));
if (fails.length) { console.log('FAIL (' + fails.length + '):\n  ' + fails.slice(0, 40).join('\n  ')); process.exit(1); }
console.log('PASS');
