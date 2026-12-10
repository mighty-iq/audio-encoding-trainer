// Shortcut responders written from the player's side. They see the prompt and the option list (and, for the
// "heard" responder, every word spoken in the mix without knowing who said it). Each must stay near chance:
// first / last position, most frequent past answer, only options seen as answers before, most different and most
// typical option (letter-bigram similarity), the phonetic hub (the option whose CMUdict phonemes are closest to the
// others'), longest and shortest option, and the answer-position distribution. 1.1 (plan M1, R13 §7.6-6) adds
// responders that hear the mix: the level responders (follow the quieter / the louder voice) and the moving-voice
// responder (follow the only voice that moves beyond the always-on floor) on every Crowd trial, scored by their
// expected accuracy against the attribution floor 1/(1 + k) (B9: a listener who heard all k + 1 voices and picks
// among their words), and a memory responder for single players (it answers from the answers shown for the same
// item within its last 300 trials of the exercise, about a month, else guesses). 1.1 D7 (ruling R13): on Conversation's
// "Who said it?" three responders that hear the talkers (not the words): the voice with the most speech, the most turns
// and the last word; scored by expected accuracy (ties share) against 1/k for k talkers, flagged above chance + 0.05.
// Fix round 3 (R14, RV11-stimuli S11-02): the call-sign responder for single players (callSign below). R14's strict
// memory responder runs over a planner-driven month in tests/sim/items.mjs (tests/sim/memory.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { norm } from './solver.mjs';

// CMUdict (BSD) for the hub responder: tests/sim/cmudict-subset.dict, the dictionary's lines for every word in data/
// (tools/make-cmudict-subset.mjs), so every copy of the repository gets the same result; $EARSHOT_CMUDICT overrides
// it. Words it does not list (names, clip ids) fall back to letters. (Before 1.1.0 the full dictionary was read from
// the corpora folder outside the repository when it was there, and a clean clone ran letters for every word.)
const SUBSET = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cmudict-subset.dict');
function dictFile() { return [process.env.EARSHOT_CMUDICT, SUBSET].find((f) => f && fs.existsSync(f)); }
let LEX = null;
function lexicon() {
  if (LEX) return LEX;
  LEX = new Map();
  const file = dictFile();
  if (file) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([a-z'.-]+)(\(\d+\))?\s+(.+?)\s*(#.*)?$/); if (!m || m[2]) continue;
    LEX.set(m[1], m[3].split(' ').map((p) => p.replace(/[0-9]/g, '')));
  }
  LEX.found = !!file;
  return LEX;
}
function phones(o) { const L = lexicon(); return norm(o).split(' ').flatMap((w) => L.get(w) || w.split('')); }
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] / Math.max(1, a.length, b.length);
}

function bigrams(s) { s = ' ' + norm(s) + ' '; const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; }
function dice(a, b) { const A = bigrams(a), B = bigrams(b); let n = 0; A.forEach((x) => { if (B.has(x)) n++; }); return (2 * n) / (A.size + B.size || 1); }

export function makeShortcutState() { return { past: {}, pos: {}, acc: {}, bins: {}, mem: {}, cs: {} }; }

function choose(rng, arr) { return arr[Math.floor(rng.next() * arr.length)]; }

// Spoken words in the mix, for the heard-word responder (target and maskers alike).
function heardWords(ES, spec) {
  const C = ES.data.manifest.clips, out = new Set();
  const add = (c) => { if (!c) return; if (c.kind === 'phrase' || c.kind === 'turn') (c.words || []).forEach((w) => out.add(norm(w))); else if (c.kind === 'word' || c.kind === 'number' || c.kind === 'name') out.add(norm(c.text)); };
  (spec.audio.parts || []).forEach((p) => { if (p.role === 'target' || p.role === 'masker') add(C[p.clip]); });
  if (spec.audio.live) { [spec.audio.live.target, ...spec.audio.live.decoys].forEach((d) => add(C[d.clip])); }
  return out;
}

const RESP = ['first', 'last', 'frequent', 'seen', 'different', 'typical', 'hub', 'longest', 'shortest', 'heard'];
const HEAR = ['quiet', 'loud', 'moving'];   // responders that hear the mix, against the B9 floor
const MEMORY_WINDOW = 300;

// Quieter-voice responder (1.0.1, contract M0.1; Brungart 2001: with one similar voice, listeners follow the quieter
// one once levels differ, R10 §1). On a Crowd trial with exactly one other voice it hears which voice is quieter:
// when the target is the quieter voice it reports that voice's words (right), else it guesses like the option-only
// responders (1/options). Scored by its expected accuracy, so the check has no sampling noise. With the 0 dB floor
// the target is never the quieter one and the responder sits at chance; 1.0 let it win below 0 dB.
export function quieterVoice(ES, spec) {
  const v = voicesHeard(ES, spec);
  if (!v || v.k !== 1) return null;
  return { quieter: v.tDb < v.mDbs[0] - 1e-9, tDb: v.tDb, mDb: v.mDbs[0] };
}
// The voices of a Crowd mix: the target and each other voice (grouped by voice, shift and place), with their planned
// levels and whether they move beyond the always-on floor; the expected accuracy of the responders that hear them.
function moves(p) { const L = p.live || {}; return !!((L.swell && L.swell.range > 0) || (L.pace && L.pace.m > 0)); }
export function voicesHeard(ES, spec) {
  if (spec.ex !== 'crowd') return null;
  const C = ES.data.manifest.clips, voiceOf = (p) => (C[p.clip] && C[p.clip].voice) || p.clip;
  const parts = spec.audio.parts || [], target = parts.filter((p) => p.role === 'target'), maskers = parts.filter((p) => p.role === 'masker');
  if (!target.length || !maskers.length) return null;
  const g = new Map();
  maskers.forEach((p) => { const k = voiceOf(p) + '|' + JSON.stringify(p.fx || null) + '|' + p.az; if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
  const tDb = Math.max(...target.map((p) => p.db || 0)), groups = [...g.values()], mDbs = groups.map((a) => Math.max(...a.map((p) => p.db || 0)));
  const lv = [tDb].concat(mDbs), lo = Math.min(...lv), hi = Math.max(...lv), k = groups.length, eq = (a, b) => Math.abs(a - b) < 1e-9;
  const mv = [target.some(moves)].concat(groups.map((a) => a.some(moves))), nMove = mv.filter(Boolean).length;
  // planned above the others (ruling R5): two or three others at a ratio > 0 dB; one other voice drawn quieter
  const dl = (spec.setting && spec.setting.dials) || {}, m = spec.meta || {};
  const above = k > 1 ? +dl.tmr > 1e-9 : (m.levelSign !== undefined && m.levelSign !== null ? m.levelSign > 0 : tDb > Math.max(...mDbs) + 1e-9);
  return { k, tDb, mDbs, floor: 1 / (1 + k), above,
    quiet: eq(tDb, lo) ? 1 / lv.filter((x) => eq(x, lo)).length : 0,
    loud: eq(tDb, hi) ? 1 / lv.filter((x) => eq(x, hi)).length : 0,
    moving: nMove === 1 ? (mv[0] ? 1 : 0) : 1 / (1 + k) };
}
// Conversation (D7, R13): what a listener hears of the talkers on a "Who said it?" slot: the expected accuracy of
// following the voice with the most speech (time from its first to its last word, per turn), the most turns, or the
// last word, against 1/k. meta.turns: [{v (voice index in speaking order), from, to}].
export function talkersHeard(spec, sl) {
  if (spec.ex !== 'conversation' || !sl || sl.ask !== 'who' || !Array.isArray(spec.meta.turns)) return null;
  const k = sl.options.length, ans = sl.options.indexOf(sl.answer), time = new Array(k).fill(0), cnt = new Array(k).fill(0), T = spec.meta.turns;
  T.forEach((t) => { time[t.v] += Math.max(0, t.to - t.from); cnt[t.v]++; });
  const share = (a) => { const m = Math.max(...a), top = a.map((x, i) => (x > m - 1e-6 ? i : -1)).filter((i) => i >= 0); return top.includes(ans) ? 1 / top.length : 0; };
  return { k, floor: 1 / k, longest: share(time), most: share(cnt), last: T[T.length - 1].v === ans ? 1 : 0 };
}
function itemKey(ES, spec) {
  const m = spec.meta || {}, C = ES.data.manifest.clips, t = (spec.audio.parts || []).filter((p) => p.role === 'target')[0];
  if (m.text) return norm(m.text);
  if (t && C[t.clip]) return norm(C[t.clip].text);
  if (spec.audio.live && spec.audio.live.target && C[spec.audio.live.target.clip]) return norm(C[spec.audio.live.target.clip].text);
  return null;
}

// RV11-stimuli S11-02 (fix round 3, R14): the call-sign responder of a single player. On a Crowd trial whose cue is the
// call sign it sees only the name on screen and the options, and picks the option most often right before with that
// call sign (from earlier feedback), uniform among ties and when it knows nothing; expected accuracy. R14's crossed
// phrases (every voice says every word of its family with every number) and cue-matched options keep it at chance.
function callSignAcc(st, spec, sl) {
  const m = spec.meta || {};
  if (!st.player || spec.ex !== 'crowd' || !m.callSign || m.cue !== 'callsign' || spec.question.mode === 'type') return null;
  const c = st.cs[st.player + '|' + norm(m.callSign) + '|' + norm(sl.label)] || {}, o = sl.options.map(norm), cnt = o.map((x) => c[x] || 0), mx = Math.max(...cnt);
  if (!(mx > 0)) return 1 / o.length;
  const top = o.filter((x, i) => cnt[i] === mx);
  return top.includes(norm(sl.answer)) ? 1 / top.length : 0;
}
function noteCallSign(st, spec) {
  const m = spec.meta || {};
  if (!st.player || spec.ex !== 'crowd' || !m.callSign) return;
  spec.question.slots.forEach((sl) => { const k = st.player + '|' + norm(m.callSign) + '|' + norm(sl.label), c = (st.cs[k] = st.cs[k] || {}); c[norm(sl.answer)] = (c[norm(sl.answer)] || 0) + 1; });
}

// Score every responder on every word slot of a spec; `bins` are the level labels this spec belongs to.
export function scoreSpec(ES, st, spec, bins, rng) {
  const heard = heardWords(ES, spec), ex = spec.ex, hv = voicesHeard(ES, spec);
  // memory (single players only: a mixed run's history is many players'): the item's answers shown before, per slot
  const mk = st.player ? st.player + ex : null, item = mk ? itemKey(ES, spec) : null;
  const M = mk ? (st.mem[mk] = st.mem[mk] || { map: new Map(), order: [] }) : null, seenItem = M && item && M.map.has(item) ? M.map.get(item) : null;
  spec.question.slots.forEach((sl, si) => {
    if (sl.kind === 'locate' || !sl.options || sl.options.length < 2) return;
    const key = (st.player || '') + ex + '|' + sl.label.replace(/What did .* say\?/, 'What did X say?'), opts = sl.options, n = opts.length, ans = norm(sl.answer);
    const past = (st.past[key] = st.past[key] || {});
    const sims = opts.map((o, i) => opts.reduce((a, p, j) => (j === i ? a : a + dice(o, p)), 0) / (n - 1));
    const ph = opts.map(phones), hubD = opts.map((o, i) => ph.reduce((a, p, j) => (j === i ? a : a + lev(ph[i], p)), 0));
    const pickBy = (score, best) => { const v = opts.map(score), m = best(...v); return choose(rng, opts.filter((o, i) => v[i] === m)); };
    const seenOpts = opts.filter((o) => past[norm(o)]);
    const heardOpts = opts.filter((o) => heard.has(norm(o)));
    const picks = {
      first: opts[0], last: opts[n - 1],
      frequent: pickBy((o) => past[norm(o)] || 0, Math.max),
      seen: choose(rng, seenOpts.length ? seenOpts : opts),
      different: pickBy((o) => -sims[opts.indexOf(o)], Math.max),
      typical: pickBy((o) => sims[opts.indexOf(o)], Math.max),
      hub: pickBy((o) => -hubD[opts.indexOf(o)], Math.max),
      longest: pickBy((o) => norm(o).length, Math.max),
      shortest: pickBy((o) => -norm(o).length, Math.max),
      heard: heardOpts.length >= 2 ? choose(rng, heardOpts) : null
    };
    const chance = 1 / n, heardChance = heardOpts.length >= 2 ? 1 / heardOpts.length : null, th = talkersHeard(spec, sl), csA = callSignAcc(st, spec, sl);
    for (const b of ['all', ...bins]) {
      const B = (st.bins[ex + '|' + b] = st.bins[ex + '|' + b] || { n: 0, chance: 0, hn: 0, hchance: 0, hits: Object.fromEntries(RESP.map((r) => [r, 0])), pos: {},
        vn: 0, vfloor: 0, vq: 0, vl: 0, vm: 0, vquieter: 0, vn0: 0, vfloor0: 0, vl0: 0, mn: 0, mhits: 0, mchance: 0, mseen: 0, tn: 0, tfloor: 0, tl: 0, tm: 0, ts: 0,
        csn: 0, cshits: 0, cschance: 0 });
      if (csA !== null) { B.csn++; B.cshits += csA; B.cschance += chance; }
      B.n++; B.chance += chance;
      // responders that hear the mix (expected accuracy) against the B9 floor of the slot
      if (hv) {
        B.vn++; B.vfloor += hv.floor; B.vq += hv.quiet; B.vl += hv.loud; B.vm += hv.moving; if (hv.tDb < Math.min(...hv.mDbs) - 1e-9) B.vquieter++;
        // R5: the louder-voice responder is judged only where the target is not planned above the others
        if (!hv.above) { B.vn0++; B.vfloor0 += hv.floor; B.vl0 += hv.loud; }
      }
      if (th) { B.tn++; B.tfloor += th.floor; B.tl += th.longest; B.tm += th.most; B.ts += th.last; }
      if (M && item) { B.mn++; B.mchance += chance; if (seenItem && seenItem[si] !== undefined) { B.mseen++; B.mhits += norm(seenItem[si]) === ans ? 1 : 0; } else B.mhits += chance; }
      const P = (B.pos[n] = B.pos[n] || new Array(n).fill(0)); P[opts.findIndex((o) => norm(o) === ans)]++;
      for (const r of RESP) {
        if (r === 'heard') { if (picks.heard !== null) { B.hn++; B.hchance += heardChance; if (norm(picks.heard) === ans) B.hits.heard++; } continue; }
        if (norm(picks[r]) === ans) B.hits[r]++;
      }
    }
    past[ans] = (past[ans] || 0) + 1;
  });
  noteCallSign(st, spec);
  if (M && item) {
    M.map.set(item, spec.question.slots.map((sl) => sl.answer));
    M.order.push(item);
    if (M.order.length > MEMORY_WINDOW) { const old = M.order.shift(); if (M.order.indexOf(old) < 0) M.map.delete(old); }
  }
}

// Summarise: per bin, each responder's accuracy minus its chance level, flagged when beyond max(0.04, 3 SE).
export function summarise(st) {
  const out = {};
  for (const [k, B] of Object.entries(st.bins)) {
    const [ex, bin] = k.split('|'), c = B.chance / B.n, se = Math.sqrt(c * (1 - c) / B.n), tol = Math.max(0.04, 3.5 * se);
    const dev = {};
    let worst = 0, flag = [];
    for (const r of RESP) {
      if (r === 'heard') {
        if (!B.hn) continue;
        const hc = B.hchance / B.hn, d = B.hits.heard / B.hn - hc, hse = Math.sqrt(hc * (1 - hc) / B.hn);
        dev.heard = { acc: +(B.hits.heard / B.hn).toFixed(3), chance: +hc.toFixed(3), n: B.hn };
        if (Math.abs(d) > Math.max(0.04, 3.5 * hse)) flag.push('heard');
        continue;
      }
      const a = B.hits[r] / B.n, d = a - c;
      dev[r] = +a.toFixed(3);
      if (Math.abs(d) > Math.abs(worst)) worst = d;
      if (Math.abs(d) > tol) flag.push(r);
    }
    // answer position, per option count: largest deviation from uniform, in standard errors
    let posZ = 0; const pos = {};
    for (const [k, P] of Object.entries(B.pos)) {
      const m = P.reduce((a, x) => a + x, 0), u = 1 / +k;
      pos[k] = P.map((x) => +(x / m).toFixed(3));
      P.forEach((x) => { const z = Math.abs(x / m - u) / Math.sqrt(u * (1 - u) / m); if (z > posZ) posZ = z; });
    }
    if (posZ > 4) flag.push('position');
    // responders that hear the mix (Crowd): flagged above the B9 floor + 0.05 (plan M1; R13 §7.6-6); the louder-voice
    // responder only on trials where the target is not planned above the others (ruling R5)
    if (B.vn) {
      const fl = B.vfloor / B.vn;
      [['quiet', B.vq], ['loud', B.vl], ['moving', B.vm]].forEach(([r, h]) => {
        const a = h / B.vn;
        dev[r] = { acc: +a.toFixed(3), chance: +fl.toFixed(3), n: B.vn, excess: +(a - fl).toFixed(3) };
        if (r === 'quiet') dev[r].quieter = B.vquieter;
        if (r === 'loud') {
          // ruling R5: following the most audible voice where the target is planned above the others is the easy end of
          // real listening, so it is reported; it fails only on trials where the target is not planned above them
          const a0 = B.vn0 ? B.vl0 / B.vn0 : null, f0 = B.vn0 ? B.vfloor0 / B.vn0 : null;
          dev.loud.n0 = B.vn0; dev.loud.acc0 = a0 === null ? null : +a0.toFixed(3); dev.loud.chance0 = f0 === null ? null : +f0.toFixed(3);
          dev.loud.excess0 = a0 === null ? null : +(a0 - f0).toFixed(3);
          if (a0 !== null && a0 - f0 > 0.05) flag.push('loud');
          return;
        }
        if (a - fl > 0.05) flag.push(r);
      });
    }
    // Conversation's talker responders (R13): flagged above 1/k + 0.05
    if (B.tn) {
      const fl = B.tfloor / B.tn;
      [['talkLongest', B.tl], ['talkMost', B.tm], ['talkLast', B.ts]].forEach(([r, h]) => {
        const a = h / B.tn;
        dev[r] = { acc: +a.toFixed(3), chance: +fl.toFixed(3), n: B.tn, excess: +(a - fl).toFixed(3) };
        if (a - fl > 0.05) flag.push(r);
      });
    }
    // S11-02's call-sign responder (single players): flagged above chance + 0.05 beyond sampling noise
    if (B.csn) {
      const ca = B.cshits / B.csn, cc = B.cschance / B.csn;
      dev.callSign = { acc: +ca.toFixed(3), chance: +cc.toFixed(3), n: B.csn, excess: +(ca - cc).toFixed(3) };
      if (ca - cc > 0.05 + 2.5 * Math.sqrt(cc * (1 - cc) / B.csn)) flag.push('callSign');
    }
    // memory responder (single players): flagged above chance + 0.05 beyond sampling noise
    if (B.mn) {
      const ma = B.mhits / B.mn, mc = B.mchance / B.mn;
      dev.memory = { acc: +ma.toFixed(3), chance: +mc.toFixed(3), n: B.mn, repeats: +(B.mseen / B.mn).toFixed(3), excess: +(ma - mc).toFixed(3) };
      if (ma - mc > 0.05 + 2.5 * Math.sqrt(mc * (1 - mc) / B.mn)) flag.push('memory');
    }
    (out[ex] = out[ex] || {})[bin] = { n: B.n, chance: +c.toFixed(3), worst: +worst.toFixed(3), tol: +tol.toFixed(3), flag, dev, pos };
  }
  return out;
}

// Level bins of a spec: every ordinal dial level, continuous dials in four bins of their range.
export function binsOf(ES, spec) {
  const out = [];
  for (const [id, v] of Object.entries(spec.setting.dials)) {
    if (v === null || v === undefined) continue;
    const d = ES.engine.dials[spec.ex].find((x) => x.id === id);
    if (!d) continue;
    if (d.kind === 'ord') out.push(id + '=' + v);
    else out.push(id + '~' + Math.min(3, Math.floor((v - d.min) / (d.max - d.min + 1e-9) * 4)));
  }
  if (spec.meta.task) out.push('task=' + spec.meta.task);
  return out;
}

// ---- Fix round 4 (RV11b-stimuli S11b-01, S11b-03, S11b-04): responders run by tests/sim/items.mjs over the real
// planner and flow (they need the set's own history, so the random-setting checks above cannot see them).

/** S11b-01: the anti-recent responder. It drops the answers of the last `depth` scored slots with the same label in
    the same set (a player who saw the feedback) and picks uniformly among the options left (all of them when none
    is left); no sound, no other memory. Expected accuracy. `hist`: that set's answers so far, newest last. */
export function antiRecentAcc(hist, sl, depth) {
  const drop = new Set(hist.slice(-depth).map(norm)), o = sl.options.map(norm), left = o.filter((x) => !drop.has(x));
  const pool = left.length ? left : o;
  return pool.includes(norm(sl.answer)) ? 1 / pool.length : 0;
}

// CMUdict with stress (syllables and rhymes): the same file lexicon() reads
let LEXS = null;
function lexStress() {
  if (LEXS) return LEXS;
  LEXS = new Map();
  const file = dictFile();
  if (file) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([a-z'.-]+)(\(\d+\))?\s+(.+?)\s*(#.*)?$/); if (!m || m[2]) continue;
    LEXS.set(m[1], m[3].split(' '));
  }
  LEXS.found = !!file;
  return LEXS;
}
const ARPA_V = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW']);
/** Syllables of a word or phrase (CMUdict first pronunciation; data/phon.js pron as a fallback), or null. */
export function syllablesOf(ES, w) {
  const L = lexStress(), P = (ES.data.phon && ES.data.phon.pron) || {};
  let n = 0;
  for (const t of norm(w).split(' ').filter(Boolean)) {
    const ph = L.get(t) || (P[t] ? P[t].split(' ') : null);
    if (!ph) return null;
    n += ph.filter((p) => ARPA_V.has(p.replace(/[0-9]/g, ''))).length;
  }
  return n;
}
/** The rhyme of a word: its phonemes from the last stressed vowel (CMUdict), or its spelling from the last vowel. */
export function rhymeOf(w) {
  const L = lexStress(), t = norm(w).split(' ').pop(), ph = L.get(t);
  if (!ph) { const m = t.match(/[aeiouy]+[^aeiouy]*$/); return 'sp:' + (m ? m[0] : t); }
  let i = -1;
  for (let k = ph.length - 1; k >= 0; k--) if (/[12]$/.test(ph[k])) { i = k; break; }
  if (i < 0) for (let k = ph.length - 1; k >= 0; k--) if (ARPA_V.has(ph[k].replace(/[0-9]/g, ''))) { i = k; break; }
  return ph.slice(Math.max(0, i)).map((p) => p.replace(/[0-9]/g, '')).join(' ');
}

/** S11b-03: the syllable-counting responder (Repair). It hears how many syllables the lost stretch held (the gap's
    rhythm; no memory, the word unheard) and picks uniformly among the options with that many. Expected accuracy;
    null when a syllable count is unknown. */
export function syllableAcc(ES, sl) {
  const n = syllablesOf(ES, sl.answer);
  if (n === null) return null;
  const same = sl.options.filter((o) => syllablesOf(ES, o) === n);
  return same.length ? 1 / same.length : null;
}

/** S11b-03: the gap-length responder (Repair). It remembers how long each ending of this voice's frame lasted (word
    times of the shipped clips) and judges the gap's length with a log-normal error (sd `err`, 0.15 ≈ 10–20 %); it
    picks the remembered ending closest in length (options it never heard with this frame are never picked).
    Expected accuracy over `draws` judgements from `rng`; null when the trial is not a Repair one with word times. */
let REP = null;
function repairIndex(ES) {
  if (REP && REP.ES === ES) return REP;
  const C = ES.data.manifest.clips, V = ES.data.vocab || {}, byItem = new Map();
  for (const [id, c] of Object.entries(C)) if (c.item) byItem.set(c.item, id);
  const byText = new Map(), lens = new Map();
  for (const it of V.repair || []) {
    const id = byItem.get(it.id), c = id && C[id];
    if (!c || !c.wt || !c.wt[it.key]) continue;
    const d = c.wt[it.key][1] - c.wt[it.key][0], k = (it.voice || c.voice) + '|' + it.frame;
    byText.set(norm(it.text), it);
    if (!lens.has(k)) lens.set(k, new Map());
    lens.get(k).set(norm(it.keyword), d);
  }
  REP = { ES, byText, lens };
  return REP;
}
export function gapLengthAcc(ES, spec, sl, rng, err = 0.15, draws = 64) {
  if (spec.ex !== 'repair') return null;
  const X = repairIndex(ES), it = X.byText.get(norm(spec.meta.text || ''));
  if (!it) return null;
  const L = X.lens.get((it.voice || '') + '|' + it.frame);
  const d0 = L && L.get(norm(sl.answer));
  if (!d0) return null;
  const known = sl.options.map(norm).filter((o) => L.has(o));
  if (known.length < 2) return null;
  // B-03: with the mask's `span` the stretch heard is the span (the frame's longest in this voice), not the word's own
  const part = (spec.audio.parts || []).find((p) => p.role === 'target' && (p.fx || []).some((f) => f.type === 'mask'));
  const mk = part && part.fx.find((f) => f.type === 'mask'), scale = mk && mk.span != null && mk.t1 > mk.t0 ? mk.span / (mk.t1 - mk.t0) : 1;
  let acc = 0;
  for (let k = 0; k < draws; k++) {
    // a normal draw (Box–Muller) for the judgement error
    const u = Math.max(1e-9, rng.next()), v = rng.next(), z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    const heard = Math.log(d0 * scale) + err * z;
    let best = Infinity, top = [];
    for (const o of known) { const dd = Math.abs(Math.log(L.get(o)) - heard); if (dd < best - 1e-12) { best = dd; top = [o]; } else if (Math.abs(dd - best) <= 1e-12) top.push(o); }
    if (top.includes(norm(sl.answer))) acc += 1 / top.length;
  }
  return acc / draws;
}

/** S11b-04: the rhyme-majority responder (six options and beyond). It groups the options by rhyme and picks
    uniformly in the largest group (a random one of the largest when several tie); no sound, no memory. */
export function rhymeMajorityAcc(sl) {
  const g = new Map();
  sl.options.forEach((o) => { const r = rhymeOf(o); if (!g.has(r)) g.set(r, []); g.get(r).push(norm(o)); });
  const max = Math.max(...[...g.values()].map((a) => a.length)), top = [...g.values()].filter((a) => a.length === max);
  const hit = top.find((a) => a.includes(norm(sl.answer)));
  return hit ? 1 / (top.length * max) : 0;
}
