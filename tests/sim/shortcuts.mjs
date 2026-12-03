// Shortcut responders written from the player's side. They see the prompt and the option list (and, for the
// "heard" responder, every word spoken in the mix without knowing who said it). Each must stay near chance:
// first / last position, most frequent past answer, only options seen as answers before, most different and most
// typical option (letter-bigram similarity), the phonetic hub (the option whose CMUdict phonemes are closest to the
// others'), longest and shortest option, and the answer-position distribution. Crowd's one-voice trials also get the
// quieter-voice responder (quieterVoice below; within chance + 0.05 in every bin, contract M0.1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { norm } from './solver.mjs';

// CMUdict (BSD) for the hub responder: $EARSHOT_CMUDICT, else ../corpora/cmudict/cmudict.dict next to the
// repository (raw corpora live outside it); without it, letters stand in for phonemes.
let LEX = null;
function lexicon() {
  if (LEX) return LEX;
  LEX = new Map();
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const file = [process.env.EARSHOT_CMUDICT, path.join(root, '..', 'corpora', 'cmudict', 'cmudict.dict')].find((f) => f && fs.existsSync(f));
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

export function makeShortcutState() { return { past: {}, pos: {}, acc: {}, bins: {} }; }

function choose(rng, arr) { return arr[Math.floor(rng.next() * arr.length)]; }

// Spoken words in the mix, for the heard-word responder (target and maskers alike).
function heardWords(ES, spec) {
  const C = ES.data.manifest.clips, out = new Set();
  const add = (c) => { if (!c) return; if (c.kind === 'phrase') (c.words || []).forEach((w) => out.add(norm(w))); else if (c.kind === 'word' || c.kind === 'number' || c.kind === 'name') out.add(norm(c.text)); };
  (spec.audio.parts || []).forEach((p) => { if (p.role === 'target' || p.role === 'masker') add(C[p.clip]); });
  if (spec.audio.live) { [spec.audio.live.target, ...spec.audio.live.decoys].forEach((d) => add(C[d.clip])); }
  return out;
}

const RESP = ['first', 'last', 'frequent', 'seen', 'different', 'typical', 'hub', 'longest', 'shortest', 'heard'];

// Quieter-voice responder (1.0.1, contract M0.1; Brungart 2001: with one similar voice, listeners follow the quieter
// one once levels differ, R10 §1). On a Crowd trial with exactly one other voice it hears which voice is quieter:
// when the target is the quieter voice it reports that voice's words (right), else it guesses like the option-only
// responders (1/options). Scored by its expected accuracy, so the check has no sampling noise. With the 0 dB floor
// the target is never the quieter one and the responder sits at chance; 1.0 let it win below 0 dB.
export function quieterVoice(ES, spec) {
  if (spec.ex !== 'crowd') return null;
  const C = ES.data.manifest.clips, voiceOf = (p) => (C[p.clip] && C[p.clip].voice) || p.clip;
  const parts = spec.audio.parts || [], target = parts.filter((p) => p.role === 'target'), maskers = parts.filter((p) => p.role === 'masker');
  const groups = new Set(maskers.map((p) => voiceOf(p) + '|' + JSON.stringify(p.fx || null) + '|' + p.az));
  if (!target.length || groups.size !== 1) return null;
  const tDb = Math.max(...target.map((p) => p.db || 0)), mDb = Math.max(...maskers.map((p) => p.db || 0));
  return { quieter: tDb < mDb - 1e-9, tDb, mDb };
}

// Score every responder on every word slot of a spec; `bins` are the level labels this spec belongs to.
export function scoreSpec(ES, st, spec, bins, rng) {
  const heard = heardWords(ES, spec), ex = spec.ex, qv = quieterVoice(ES, spec);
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
    const chance = 1 / n, heardChance = heardOpts.length >= 2 ? 1 / heardOpts.length : null;
    for (const b of ['all', ...bins]) {
      const B = (st.bins[ex + '|' + b] = st.bins[ex + '|' + b] || { n: 0, chance: 0, hn: 0, hchance: 0, hits: Object.fromEntries(RESP.map((r) => [r, 0])), pos: {},
        qn: 0, qhits: 0, qchance: 0, qquieter: 0 });
      B.n++; B.chance += chance;
      // the quieter-voice responder on one-voice Crowd trials: right when the target is the quieter voice, else 1/n
      if (qv) { B.qn++; B.qchance += chance; B.qhits += qv.quieter ? 1 : chance; if (qv.quieter) B.qquieter++; }
      const P = (B.pos[n] = B.pos[n] || new Array(n).fill(0)); P[opts.findIndex((o) => norm(o) === ans)]++;
      for (const r of RESP) {
        if (r === 'heard') { if (picks.heard !== null) { B.hn++; B.hchance += heardChance; if (norm(picks.heard) === ans) B.hits.heard++; } continue; }
        if (norm(picks[r]) === ans) B.hits[r]++;
      }
    }
    past[ans] = (past[ans] || 0) + 1;
  });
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
    // quieter-voice responder (one-voice Crowd trials only): flagged above chance + 0.05 (contract M0.1)
    if (B.qn) {
      const qa = B.qhits / B.qn, qc = B.qchance / B.qn;
      dev.quiet = { acc: +qa.toFixed(3), chance: +qc.toFixed(3), n: B.qn, quieter: B.qquieter, excess: +(qa - qc).toFixed(3) };
      if (qa - qc > 0.05) flag.push('quiet');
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
