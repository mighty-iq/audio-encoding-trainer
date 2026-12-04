// R14 (CONTRACTS-v1.1 §7, 2026-12-04): "memory must not answer". The memory responder of the ruling, strict cue model:
// it remembers every item it heard (each trial's item and every listen-only item, with the words the feedback shows)
// and, for each scored slot, knows everything a player can take in without that slot's word: the prompt on screen,
// the voice, and every other word of the item, scored or not. It picks the option most often right before for the
// most specific cue it remembers — the same voice with the same rest of the item, else the same rest of the item in
// any voice — uniform among the options it cannot tell apart (expected accuracy, so no sampling noise).
// An item is the token sequence of the trial's target clips in order (cue clips such as Far's room cue are not part
// of it); a slot's word is the span meta.scoredAt names (else its first occurrence); "the same rest" is the same
// tokens before and after that span. A slot whose answer is not a word of the item (Voices' "Who is talking?",
// Conversation's "Who said it?") keys on the whole item. Typed slots: the responder types the answer most often right
// for the cue (no options to narrow by); scored right when that is the answer (ties shared).
// Also here (information): the per-part responder (cue = the voice and only the words of the clip that holds the
// slot's word: the strongest cue when an item is built from several clips) and the call-sign responder of RV11-stimuli
// S11-02 (sees only the call sign on screen and the options).
import { norm } from './solver.mjs';

const words = (ES, id) => {
  const c = ES.data.manifest.clips[id];
  if (!c) return [];
  return (c.words && c.words.length ? c.words : norm(c.text).split(' ')).map(norm).filter(Boolean);
};

/** The item a spec (or a listen-only item's audio) plays: {voice, toks, at: {part index → token offset}, parts: [{i, from, to}]}. */
export function itemOf(ES, audio, meta) {
  const parts = (audio && audio.parts) || [], toks = [], at = {}, spans = [];
  parts.forEach((p, i) => {
    if ((p.role || 'target') !== 'target' || !p.clip) return;
    const w = words(ES, p.clip);
    at[i] = toks.length; spans.push({ i, from: toks.length, to: toks.length + w.length });
    toks.push(...w);
  });
  if (!toks.length && audio && audio.live && audio.live.target) {
    const t = audio.live.target, ids = t.clips || (t.clip ? [t.clip] : []);
    ids.forEach((id) => { const w = words(ES, id); spans.push({ i: -1, from: toks.length, to: toks.length + w.length }); toks.push(...w); });
  }
  const voice = (meta && meta.voices && meta.voices[0]) || (parts.find((p) => p.role === 'target') ? (ES.data.manifest.clips[parts.find((p) => p.role === 'target').clip] || {}).voice : null) || null;
  return { voice, toks, at, spans };
}

/** The token span [from, to) of slot si in item it (meta.scoredAt, else the answer's first occurrence), or null. */
export function spanOf(spec, it, si, answer) {
  const sa = spec.meta && spec.meta.scoredAt && spec.meta.scoredAt[si];
  const pos = [];
  if (Array.isArray(sa)) sa.forEach((pw) => { if (pw && it.at[pw[0]] !== undefined) (pw[1] || []).forEach((k) => pos.push(it.at[pw[0]] + k)); });
  const a = norm(answer).split(' ').filter(Boolean);
  if (pos.length) {
    const lo = Math.min(...pos), hi = Math.max(...pos) + 1;
    if (it.toks.slice(lo, hi).join(' ') === a.join(' ')) return [lo, hi];
  }
  for (let i = 0; a.length && i + a.length <= it.toks.length; i++) {
    let j = 0; while (j < a.length && it.toks[i + j] === a[j]) j++;
    if (j === a.length) return [i, i + a.length];
  }
  return null;
}

export function makeMemory() { return { ex: new Map(), who: new Map(), cs: new Map() }; }
function exMem(M, ex) { if (!M.ex.has(ex)) M.ex.set(ex, { byVoice: new Map(), all: new Map() }); return M.ex.get(ex); }

/** Remember one hearing of item `it` in exercise ex (and, for who-slots, the answers shown). */
export function remember(M, ex, it) {
  if (!it || !it.toks.length) return;
  const E = exMem(M, ex), str = it.toks.join(' ');
  if (!E.byVoice.has(it.voice)) E.byVoice.set(it.voice, new Map());
  const V = E.byVoice.get(it.voice);
  V.set(str, (V.get(str) || 0) + 1);
  E.all.set(str, (E.all.get(str) || 0) + 1);
}
export function rememberWho(M, ex, it, label, answer) {
  const k = ex + '|' + norm(label).replace(/what did .* say/, 'what did x say') + '|' + it.toks.join(' ');
  if (!M.who.has(k)) M.who.set(k, new Map());
  const m = M.who.get(k), a = norm(answer);
  m.set(a, (m.get(a) || 0) + 1);
}

// answers remembered for the cue (prefix _ suffix) among the items of map `items` (str → hearings)
function answersFor(items, pre, suf) {
  const out = new Map();
  for (const [str, n] of items) {
    if (pre && !str.startsWith(pre + ' ') && str !== pre) continue;
    if (suf && !str.endsWith(' ' + suf) && str !== suf) continue;
    const a = pre ? pre.length + 1 : 0, b = suf ? str.length - suf.length - 1 : str.length;
    if (b <= a) continue;
    const mid = str.slice(a, b);
    out.set(mid, (out.get(mid) || 0) + n);
  }
  return out;
}
// expected accuracy of picking the option with the most hearings (ties shared; nothing known: uniform)
function pickScore(counts, options, answer) {
  const o = options.map(norm), a = norm(answer), c = o.map((x) => counts.get(x) || 0), m = Math.max(...c);
  if (!(m > 0)) return { acc: 1 / o.length, informed: false };
  const top = o.filter((x, i) => c[i] === m);
  return { acc: top.includes(a) ? 1 / top.length : 0, informed: true };
}
// the least-heard responder (information): the option heard least often with this cue (ties shared) — what a player would
// use if a generator rotated through a crossed set ("the one I have not heard yet")
function invScore(counts, options, answer) {
  const o = options.map(norm), a = norm(answer), c = o.map((x) => counts.get(x) || 0), m = Math.min(...c);
  if (!counts.size) return 1 / o.length;
  const low = o.filter((x, i) => c[i] === m);
  return low.includes(a) ? 1 / low.length : 0;
}
function typeScore(counts, answer) {
  if (!counts.size) return { acc: 0, informed: false };
  const m = Math.max(...counts.values()), top = [...counts.keys()].filter((k) => counts.get(k) === m);
  return { acc: top.includes(norm(answer)) ? 1 / top.length : 0, informed: true };
}

/** The responder on slot si of spec (before the trial is remembered): {acc, chance, informed, typed, part: acc of the
    per-part responder, kind: 'word'|'who'}; null for slots it does not answer (locate, one option). */
export function answerSlot(M, ES, spec, it, si) {
  const sl = spec.question.slots[si];
  if (!sl || sl.kind === 'locate' || !Array.isArray(sl.options) || sl.options.length < 2) return null;
  const typed = spec.question.mode === 'type', E = exMem(M, spec.ex), span = spanOf(spec, it, si, sl.answer);
  const chance = 1 / sl.options.length;
  const score = (counts) => (typed ? typeScore(counts, sl.answer) : pickScore(counts, sl.options, sl.answer));
  if (!span) {
    const k = spec.ex + '|' + norm(sl.label).replace(/what did .* say/, 'what did x say') + '|' + it.toks.join(' ');
    const cw = M.who.get(k) || new Map(), r = score(cw);
    return { acc: r.acc, chance, informed: r.informed, typed, part: r.acc, inverse: typed ? 0 : invScore(cw, sl.options, sl.answer), kind: 'who' };
  }
  const pre = it.toks.slice(0, span[0]).join(' '), suf = it.toks.slice(span[1]).join(' ');
  const V = E.byVoice.get(it.voice);
  let counts = V ? answersFor(V, pre, suf) : new Map();
  if (!counts.size) counts = answersFor(E.all, pre, suf);
  const r = score(counts);
  // per-part responder: the clip holding the word, with its voice (items made of several clips: Echo, Far's pairs)
  let part = r.acc;
  const P = it.spans.find((s) => span[0] >= s.from && span[1] <= s.to);
  if (P && it.spans.length > 1 && V) {
    const pp = it.toks.slice(P.from, span[0]).join(' '), ps = it.toks.slice(span[1], P.to).join(' '), cnt = new Map();
    for (const [str, n] of V) {
      // any remembered item of this voice that holds this clip's words with another word in the slot's place
      const ws = ' ' + str + ' ', head = pp ? ' ' + pp + ' ' : ' ', tail = ps ? ' ' + ps + ' ' : ' ';
      let from = 0;
      while (true) {
        const i = ws.indexOf(head, from); if (i < 0) break;
        const j = ws.indexOf(tail, i + head.length);
        if (j > i + head.length - 1) { const mid = ws.slice(i + head.length, j).trim(); if (mid && mid.split(' ').length <= 4) cnt.set(mid, (cnt.get(mid) || 0) + n); }
        from = i + 1;
      }
    }
    part = score(cnt).acc;
  }
  return { acc: r.acc, chance, informed: r.informed, typed, part, inverse: typed ? 0 : invScore(counts, sl.options, sl.answer), kind: 'word' };
}

/** S11-02's call-sign responder on a Crowd spec (single player): the option most often right before with the call sign
    on screen; uniform among ties and when it knows nothing. Returns [{acc, chance}] per slot, or null. */
export function callSign(M, spec) {
  const m = spec.meta || {};
  if (spec.ex !== 'crowd' || !m.callSign || m.cue !== 'callsign' || spec.question.mode === 'type') return null;
  return spec.question.slots.map((sl) => {
    if (!Array.isArray(sl.options) || sl.options.length < 2) return null;
    const k = norm(m.callSign) + '|' + norm(sl.label), c = M.cs.get(k) || new Map();
    return { acc: pickScore(c, sl.options, sl.answer).acc, chance: 1 / sl.options.length };
  });
}
export function rememberCallSign(M, spec) {
  const m = spec.meta || {};
  if (spec.ex !== 'crowd' || !m.callSign) return;
  spec.question.slots.forEach((sl) => {
    const k = norm(m.callSign) + '|' + norm(sl.label);
    if (!M.cs.has(k)) M.cs.set(k, new Map());
    const c = M.cs.get(k), a = norm(sl.answer);
    c.set(a, (c.get(a) || 0) + 1);
  });
}
