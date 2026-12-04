// Independent solver for Conversation trials (plan D7; briefs docs/dev/briefs/m6-conv.md, fix3-conv.md). It never calls
// the generator's helpers: it reads ES.data (vocab.conversations, the manifest, voices, data/phon.js) itself and checks
// one TrialSpec — the turns, voices and timing against the exchange, the noise mix against the dial, every answer slot
// (one right option; the other three from the question's written wrong options, those said in what was played first;
// truthful labels; nothing from the question, no homophone or other form of the answer; R17), who said it (the
// answer's talker, no other talker saying the word: R17), no tutorial exchange in a scored trial (FRESH-A M1), no
// practice question asked and no practice-only exchange outside listen-only blocks (R17 amended), the
// with-words replay, the live floor and the meta fields. MIT licence.
export const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const HOMO = [['two', 'to', 'too'], ['four', 'for', 'fore'], ['eight', 'ate'], ['one', 'won'], ['night', 'knight'], ['sail', 'sale'], ['tail', 'tale'],
  ['pear', 'pair', 'pare'], ['bear', 'bare'], ['sea', 'see'], ['tea', 'tee'], ['hole', 'whole'], ['road', 'rode'], ['week', 'weak'], ['right', 'write'],
  ['son', 'sun'], ['plain', 'plane'], ['new', 'knew'], ['hear', 'here'], ['meet', 'meat'], ['whine', 'wine'], ['mail', 'male'], ['flour', 'flower']];
const CLS = { 2: ['mixed', 'same', 'similar'], 3: ['mixed3', 'same3'] };
const VOICE = ['Voice 1', 'Voice 2', 'Voice 3'];
const GAPS = [[0.5, 0.9], [0.25, 0.5], [0.05, 0.25], [-0.15, 0.1], [-0.3, 0], [-0.5, -0.15]];

export function buildIndex(ES) {
  const D = ES.data, clips = D.manifest.clips, voices = D.voices, P = D.phon || {};
  const ex = new Map();
  for (const cv of D.vocab.conversations || []) ex.set(cv.id, cv);
  const same = (w) => {
    const a = norm(w), out = new Set();
    for (const g of HOMO) if (g.includes(a)) g.forEach((x) => out.add(x));
    for (const m of [P.hom, P.homo, P.forms]) for (const x of (m && m[a]) || []) out.add(norm(x));
    out.delete(a);
    return out;
  };
  return { clips, voices, ex, same };
}

/** Errors (strings) for one spec; [] when it passes. */
export function checkSpec(ES, X, spec) {
  const err = [], E = (m) => err.push(m), C = X.clips, m = spec.meta || {}, a = spec.audio || {}, set = spec.setting || {}, dl = set.dials || {};
  if (spec.ex !== 'conversation' || typeof spec.id !== 'string') E('id or ex');
  const cv = X.ex.get(m.exchange);
  if (!cv) { E('unknown exchange ' + m.exchange); return err; }
  if (cv.questions.some((q) => q.tutorial === true)) E('a tutorial exchange in a scored trial');
  // R17 amended: a question marked practice is never asked; an exchange with nothing else is heard only listen-only
  const pr = new Set(cv.questions.filter((q) => q.practice === true).map((q) => q.id));
  if (!set.listen && pr.size === cv.questions.length) E('a practice-only exchange in a scored trial');
  if (!set.listen && [m.question].concat(m.questions || []).some((id) => pr.has(id))) E('a practice question asked');
  // what was played: turns skip … n − 1 − cut (joined at the second turn, left before the last; R13), ≥ 3 turns
  const n = 1 + Math.max(...cv.turns.map((t) => t.role)), parts = a.parts || [], sk = m.skip || 0, ct = m.cut || 0, played = cv.turns.slice(sk, cv.turns.length - ct);
  // Voice 1 = whoever speaks first in what was played (from the second turn on in an overheard version)
  const order = []; played.forEach((t) => { if (!order.includes(t.role)) order.push(t.role); });
  if (sk !== 0 && sk !== 1) E('skip ' + sk);
  if (ct !== 0 && ct !== 1) E('cut ' + ct);
  if (played.length < 3) E('only ' + played.length + ' turns played');
  if (m.version !== ({ '0,0': 'full', '1,0': 'skip', '0,1': 'cut', '1,1': 'both' })[sk + ',' + ct]) E('version ' + m.version + ' for skip ' + sk + ', cut ' + ct);
  if (order.length !== n) E('a talker never speaks in what was played');
  // --- clips and voices
  for (const p of parts.concat(...(spec.feedback.replays || []).map((r) => r.audio.parts || []))) {
    const c = C[p.clip];
    if (!c) { E('unknown clip ' + p.clip); continue; }
    if (c.set !== 'train' || (c.asr && c.asr.ok === false) || !X.voices[c.voice] || X.voices[c.voice].set !== 'train') E('clip not a recognised train clip ' + p.clip);
  }
  if (parts.length !== played.length) E('parts ' + parts.length + ' vs turns ' + played.length);
  const vOf = {};
  played.forEach((t, i) => {
    const p = parts[i] || {}, c = C[p.clip] || {};
    if (p.clip !== t.clip) E('turn ' + i + ' plays ' + p.clip);
    if (p.role !== 'target' || p.db !== 0) E('turn ' + i + ' role/level ' + p.role + '/' + p.db);
    if (vOf[t.role] && vOf[t.role] !== c.voice) E('talker ' + t.role + ' changes voice');
    vOf[t.role] = c.voice;
    if (i && !(p.at > parts[i - 1].at)) E('turn ' + i + ' starts before the one before');
  });
  if (new Set(Object.values(vOf)).size !== n) E('two talkers share a voice');
  // --- dials: delivered values in range, matching the exchange
  const want = { snr: [-10, 25], talkers: [0, 1], overlap: [0, 5], similar: [0, 2], swell: [0, 5], pace: [0, 2] };
  for (const [id, v] of Object.entries(dl)) {
    if (v === null || v === undefined) continue;
    if (!want[id]) { E('unknown dial ' + id); continue; }
    if (v < want[id][0] - 1e-9 || v > want[id][1] + 1e-9) E('dial ' + id + ' out of range ' + v);
    if (id !== 'snr' && v !== Math.round(v)) E('ordinal dial ' + id + ' not integer');
  }
  if ((dl.talkers === 1 ? 3 : 2) !== n) E('talkers dial ' + dl.talkers + ' but ' + n + ' talkers');
  if (CLS[n][dl.similar] !== cv.pair) E('similar ' + dl.similar + ' but class ' + cv.pair);
  if (m.cond !== cv.pair || m.talkers !== n) E('meta.cond/talkers');
  // --- turn timing: gap from the last word of a turn to the first word of the next within the overlap step
  const [lo, hi] = GAPS[dl.overlap] || [-9, 9];
  played.forEach((t, i) => {
    if (!i) return;
    const c0 = C[played[i - 1].clip], c1 = C[t.clip], p0 = parts[i - 1], p1 = parts[i];
    const off0 = c0.wt[c0.wt.length - 1][1], on1 = c1.wt[0][0], on0 = c0.wt[0][0], g = p1.at + on1 - (p0.at + off0);
    const floored = Math.abs(p1.at - (p0.at + on0 + 0.3)) < 0.003;
    if (!floored && (g < lo - 0.003 || g > hi + 0.003)) E('gap ' + g.toFixed(3) + ' outside [' + lo + ', ' + hi + '] at turn ' + i);
  });
  // --- the party: babble talkers are other voices' sentences; the beds' powers add up to the dial
  const tv = new Set(Object.values(vOf));
  let pw = 0;
  for (const b of a.beds || []) {
    pw += Math.pow(10, b.db / 10);
    if (b.bed !== undefined && b.kind !== 'ambience') E('bed id on a ' + b.kind + ' bed');
    if (b.kind === 'babble' || ((b.kind === 'rev' || b.kind === 'mod') && b.clips)) {
      const vs = (b.clips || []).map((id) => C[id] && C[id].voice);
      if ((b.clips || []).length < 3 || new Set(vs).size !== vs.length) E(b.kind + ' bed talkers');
      if ((b.clips || []).some((id) => !C[id] || C[id].kind !== 'sentence')) E('babble clip is not a sentence');
      if (vs.some((v) => tv.has(v))) E('babble holds a talker of the conversation');
    }
  }
  if (!(a.beds || []).length || Math.abs(10 * Math.log10(pw) + dl.snr) > 0.1) E('noise level ' + (10 * Math.log10(pw)).toFixed(2) + ' vs −' + dl.snr);
  if (a.room && !(a.room.seed >= 1 && a.room.seed < 10000)) E('room seed outside training range');
  // --- slots
  const slots = spec.question.slots || [], typed = spec.question.mode === 'type' || (set.answer && set.answer.mode === 'type');
  const qById = new Map(cv.questions.map((q) => [q.id, q])), said = new Set(played.flatMap((t) => t.words.map(norm)));
  const gist = slots.filter((s) => s.ask === 'gist'), who = slots.filter((s) => s.ask === 'who');
  if (typed ? who.length || !gist.length : (slots.length !== 2 || gist.length !== 1 || who.length !== 1)) E('slot layout ' + slots.map((s) => s.ask).join(','));
  slots.forEach((sl, i) => {
    const q = qById.get(sl.q), opts = sl.options.map(norm);
    if (!q) { E('slot ' + i + ' question ' + sl.q + ' not in the exchange'); return; }
    if (new Set(opts).size !== opts.length) E('slot ' + i + ' duplicate options');
    if (opts.filter((o) => o === norm(sl.answer)).length !== 1) E('slot ' + i + ' answer not exactly once');
    const others = opts.filter((o) => o !== norm(sl.answer)).sort(), keys = Object.keys(sl.foils || {}).map(norm).sort();
    if (JSON.stringify(others) !== JSON.stringify(keys)) E('slot ' + i + ' foils do not label exactly the wrong options');
    if (sl.ask === 'who') {
      if (JSON.stringify(sl.options) !== JSON.stringify(VOICE.slice(0, n))) E('who options ' + sl.options);
      if (sl.answer !== VOICE[order.indexOf(q.role)]) E('who answer ' + sl.answer + ' for role ' + q.role + ' (order ' + order + ')');
      if (Object.values(sl.foils).some((f) => f !== 'talker')) E('who foil label');
      // R17: the voice that said the word stated the fact: a statement, and no other talker says the word
      if (/\?\s*$/.test(cv.turns[q.turn].text)) E('who: the answer is said inside a question');
      if (played.some((t) => t.role !== q.role && t.words.map(norm).includes(norm(q.answer)))) E('who: another talker says ' + q.answer);
      return;
    }
    if (sl.label !== q.q || norm(sl.answer) !== norm(q.answer) || opts.length !== 4) E('gist ' + i + ' label/answer/count');
    const t = cv.turns[q.turn];
    if (!t || q.turn < sk || q.turn >= cv.turns.length - ct || t.role !== q.role || !t.words.map(norm).includes(norm(q.answer))) E('answer not said in a played turn by its talker');
    const qw = new Set(norm(q.q).split(' ')), same = X.same(q.answer), written = (q.foils || []).map(norm), alike = new Set((q.alike || []).map(norm));
    if (written.length < 3) E('fewer than 3 written wrong options for ' + q.id);
    for (const o of opts) {
      if (o !== norm(sl.answer) && !written.includes(o)) E('option ' + o + ' is not a written option of ' + q.id);
      if (o !== norm(sl.answer) && qw.has(o)) E('option ' + o + ' is a word of the question');
      if (same.has(o)) E('option ' + o + ' is a homophone or form of the answer');
    }
    // the written options said in what was played come first: none left out while an unsaid one is shown
    const shownUnsaid = opts.filter((o) => o !== norm(sl.answer) && !said.has(o)).length, hidden = written.filter((w) => said.has(w) && !opts.includes(w)).length;
    if (shownUnsaid && hidden) E('a said option was left out for an unsaid one');
    for (const [f, type] of Object.entries(sl.foils || {})) {
      const k = norm(f), isCtx = said.has(k), isNb = alike.has(k);
      if (!['neighbour', 'context', 'random'].includes(type)) E('gist foil type ' + type);
      if (type !== (isCtx ? 'context' : isNb ? 'neighbour' : 'random')) E('foil ' + f + ' labelled ' + type);
    }
    const pool = Object.getOwnPropertyDescriptor(sl, 'pool');
    if (!pool || pool.enumerable || !Array.isArray(pool.value) || pool.value.map(norm).sort().join() !== [norm(q.answer)].concat(written).sort().join()) E('slot pool (non-enumerable, the answer and every written option)');
  });
  // --- where each slot's word is said (meta.scoredAt → part, word)
  (m.scoredAt || []).forEach((sa, i) => {
    const q = qById.get(slots[i] && slots[i].q), pw2 = sa && sa[0];
    if (!q || !pw2 || pw2[0] !== q.turn - sk || norm((C[parts[pw2[0]].clip].words || [])[pw2[1][0]]) !== norm(q.answer)) E('scoredAt ' + i);
  });
  if ((m.scoredAt || []).length !== slots.length) E('scoredAt per slot');
  // --- replays, words, live floor, field, meta
  const r0 = (spec.feedback.replays || [])[0];
  if (!r0 || r0.label !== 'Again, with the words' || r0.showText !== true || r0.audio !== a) E('first replay is not the trial’s own sound with its words');
  if (!played.every((t) => spec.feedback.text.includes(VOICE[order.indexOf(t.role)] + ': ' + t.text))) E('feedback words miss a turn or its voice');
  const yard = set.yardstick === true || m.yardstick === true;
  for (const p of parts) {
    const lv = p.live;
    if (yard) { if (lv) E('live movement on a yardstick trial'); continue; }
    if (!lv || !lv.floor || lv.floor.db !== 1.5 || lv.floor.m !== 0.1) E('no always-on floor');
    if ((dl.swell || 0) > 0 && !(lv && lv.swell && lv.swell.range === [0, 3, 6, 9, 12, 15][dl.swell])) E('swell missing');
    if ((dl.pace || 0) > 0 && !(lv && lv.pace && lv.pace.m === [0, 0.2, 0.35][dl.pace])) E('pace missing');
  }
  const dots = (spec.picture.voices || []).filter((v) => v.role === 'target');
  if (dots.length !== n || dots.some((v, i) => v.label !== String(i + 1))) E('field talkers');
  if (spec.audio.spatial === 'hrtf' && parts.some((p, i) => p.az !== m.az[played[i].role])) E('talker positions');
  if (spec.audio.spatial === 'hrtf' && dots.some((v, i) => v.az !== m.az[order[i]])) E('field positions');
  for (const k of ['items', 'voices', 'scoredAt', 'masker']) if (!m[k]) E('meta.' + k + ' missing');
  if (m.levelRank !== 1 || typeof m.f0gap !== 'number' || (m.bed !== null && !(m.bed && m.bed.id))) E('meta levelRank/f0gap/bed');
  if (m.voices[0] !== vOf[(qById.get(slots[0].q) || {}).role]) E('meta.voices[0] is not the asked talker');
  return err;
}

/** A random setting over every dial level (snr on its 0.5-dB steps), sometimes typed, sometimes with headphones. */
export function randomSetting(rng, i) {
  const r = () => rng.next();
  const dials = { snr: Math.round((r() * 35 - 10) * 2) / 2, talkers: Math.floor(r() * 2), overlap: Math.floor(r() * 6), similar: Math.floor(r() * 3) };
  if (r() < 0.3) dials.swell = Math.floor(r() * 6);
  if (r() < 0.3) dials.pace = Math.floor(r() * 3);
  const setting = { dials, focus: 'snr', seed: 'solver:' + i };
  if (r() < 0.2) setting.answer = { mode: 'type', n: null, step: 'type' };
  if (r() < 0.05) setting.yardstick = true;
  return { setting, ctx: { headphones: r() < 0.3, breadth: r() } };
}
