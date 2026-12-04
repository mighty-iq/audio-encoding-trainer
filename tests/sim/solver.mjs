// Independent solver for generated trials. It never calls the generators' helpers (items/common, items/data):
// it builds its own index of ES.data and derives each answer from the audio parts, the manifest and the vocab,
// then checks: exactly one correct option per slot, answer among options, options unique, no homophone of the
// answer, masker words differ from target words, foil labels true, no probe content, dial levels in range, and
// that the audio matches the dial settings. 1.1 M2 rules (A1 level roving and noise mixes, the always-on floor, D9
// live dials, B5 steps, B10): the Crowd/Far/Echo/Strange/Repair blocks and checkLive() (written by m2-items with
// m1-engine's agreement, docs/dev/requests.md 2026-12-03).
const HOMO = [['two', 'to', 'too'], ['four', 'for', 'fore'], ['eight', 'ate'], ['one', 'won'], ['night', 'knight'], ['sail', 'sale'],
  ['tail', 'tale'], ['pear', 'pair'], ['bear', 'bare'], ['tea', 'tee'], ['knows', 'nose'], ['hole', 'whole'], ['road', 'rode'],
  ['plain', 'plane'], ['cent', 'scent', 'sent'], ['hear', 'here'], ['meet', 'meat'], ['son', 'sun'], ['whine', 'wine'], ['mail', 'male']];
export const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function homophone(a, b) { a = norm(a); b = norm(b); return a === b || HOMO.some((g) => g.includes(a) && g.includes(b)); }
const has = (text, w) => (' ' + norm(text) + ' ').includes(' ' + norm(w) + ' ');
const ROOM_LEN = { small: 5, medium: 10, large: 22, hall: 38 };
const NUMW = new Set(('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen ' +
  'seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred').split(' '));
const isNum = (w) => { const t = norm(w).split(' ').filter(Boolean); return t.length > 0 && t.every((x) => NUMW.has(x) || /^[0-9]+$/.test(x)); };

export function buildIndex(ES) {
  const D = ES.data, clips = D.manifest.clips, voices = D.voices, V = D.vocab;
  const probeWords = new Set();
  Object.values(V.matrix || {}).forEach((a) => a.forEach((w) => probeWords.add(norm(w))));
  const nb = {}; // symmetric: either word listing the other makes them neighbours
  const link = (a, b) => { if (!a || !b || a === b) return; (nb[a] = nb[a] || new Set()).add(b); (nb[b] = nb[b] || new Set()).add(a); };
  Object.entries(V.neighbours || {}).forEach(([k, a]) => a.forEach((x) => link(norm(k), norm(x))));
  // Repair items' authored sound-alikes are neighbours of their keyword, both ways (review ST-02)
  (V.repair || []).forEach((it) => { const kw = norm(it.keyword || (it.words || [])[it.key]); (it.foils || []).forEach((f) => link(kw, norm(f))); });
  // A2: the phoneme neighbours of data/phon.js (nb: word → sound-alikes, as the generators read them: from the answer
  // to the foil only, the lists being capped at 8 and so not always both ways)
  const phonNb = {};
  Object.entries((D.phon && D.phon.nb) || {}).forEach(([k, a]) => { phonNb[norm(k)] = new Set((a || []).map(norm)); });
  const echoByText = new Map((V.echo || []).map((it) => [norm(it.text), it]));
  const repairByText = new Map((V.repair || []).map((it) => [norm(it.text), it]));
  // R14 (fix3-items): Crowd's other talkers come from the target's cohort; Echo's composed messages are one-fact
  // sentences of one voice (vocab.echo14: [{voice, facts: [{fact, cat, q, frame, values: [{value, clip, words, span}]}]}])
  const A = ES.engine.items && ES.engine.items.adapt, cohortOf = A && typeof A.cohortOf === 'function' ? (v) => A.cohortOf(v) : null;
  const echo14 = new Map((V.echo14 || []).map((e) => [e.voice, e]));
  return { clips, voices, V, probeWords, nb, phonNb, echoByText, repairByText, cohortOf, echo14 };
}

function dialsOf(ES, ex) { return ES.engine.dials[ex]; }
function val(ES, ex, id, i) { const d = dialsOf(ES, ex).find((x) => x.id === id); return d.values[i]; }

// Every clip a spec references, with where it came from.
function allClips(spec) {
  const out = [];
  const walk = (a, where) => {
    if (!a) return;
    (a.parts || []).forEach((p) => out.push([p.clip, where + ':part']));
    (a.beds || []).forEach((b) => { if (b.bed) out.push([b.bed, where + ':bed']); (b.clips || []).forEach((c) => out.push([c, where + ':babble'])); });
    if (a.live) { out.push([a.live.target.clip, where + ':live']); (a.live.decoys || []).forEach((d) => out.push([d.clip, where + ':decoy'])); if (a.live.bed && a.live.bed.bed) out.push([a.live.bed.bed, where + ':bed']); }
  };
  walk(spec.audio, 'audio');
  (spec.feedback.replays || []).forEach((r, i) => walk(r.audio, 'replay' + i));
  if (spec.meta && spec.meta.preview) out.push([spec.meta.preview, 'preview']);
  return out;
}

export function checkSpec(ES, X, spec) {
  const err = [];
  const E = (m) => err.push(spec.ex + ': ' + m);
  const ex = spec.ex, slots = spec.question.slots, C = X.clips;
  // --- probe content and clip validity
  for (const [id, where] of allClips(spec)) {
    const c = C[id];
    if (!c) { E('unknown clip ' + id + ' at ' + where); continue; }
    if (c.set !== 'train') E('probe clip ' + id);
    if (c.voice && (!X.voices[c.voice] || X.voices[c.voice].set !== 'train')) E('probe or unknown voice ' + c.voice);
    if (c.asr && c.asr.ok === false) E('clip failed ASR ' + id);
  }
  const room = spec.audio.room; if (room && !(room.seed >= 1 && room.seed < 10000)) E('room seed outside training range');
  // 1.0.1 (plan A5): every scored keyword trial's first replay is its own sound with its words on screen
  const scored = ['crowd', 'far', 'strange', 'repair', 'echo'].includes(ex) || (ex === 'voices' && spec.meta.task !== 'meet');
  if (scored) {
    const r0 = (spec.feedback.replays || [])[0];
    if (!r0 || r0.label !== 'Again, with the words' || r0.showText !== true || r0.audio !== spec.audio) E('first replay is not the trial’s own sound with its words');
    if (!spec.feedback.text) E('no words in feedback.text');
  }
  // beds (review M3): babble = ≥ 3 talker clips (sentences, one per voice, not the target's voice); a recorded bed id
  // only on ambience beds
  const tVoices = new Set((spec.audio.parts || []).filter((p) => p.role === 'target' && C[p.clip]).map((p) => C[p.clip].voice)
    .concat(spec.audio.live && C[spec.audio.live.target.clip] ? [C[spec.audio.live.target.clip].voice] : []));
  const bedsOf = (a) => (a ? (a.beds || []).concat(a.live && a.live.bed ? [a.live.bed] : []) : []);
  [spec.audio, ...(spec.feedback.replays || []).map((r) => r.audio)].flatMap(bedsOf).forEach((b) => {
    if (b.bed !== undefined && b.kind !== 'ambience') E('bed id on a ' + b.kind + ' bed');
    if (b.kind !== 'babble' && !((b.kind === 'rev' || b.kind === 'mod') && b.clips)) return;
    const cl = b.clips || [], vs = cl.map((id) => C[id] && C[id].voice);
    if (cl.length < 3) E(b.kind + ' bed with ' + cl.length + ' talkers');
    if (new Set(vs).size !== cl.length) E('babble bed repeats a talker');
    if (cl.some((id) => !C[id] || C[id].kind !== 'sentence')) E('babble talker clip is not a sentence');
    if (vs.some((v) => tVoices.has(v))) E('babble bed contains the target voice');
  });
  // --- dial levels in range
  const dset = spec.setting.dials;
  for (const [id, v] of Object.entries(dset)) {
    const d = dialsOf(ES, ex).find((x) => x.id === id);
    if (!d) { E('unknown dial ' + id); continue; }
    if (v === null || v === undefined) continue;
    if (v < d.min - 1e-9 || v > d.max + 1e-9) E('dial ' + id + ' out of range ' + v);
    if (d.kind === 'ord' && Math.abs(v - Math.round(v)) > 1e-9) E('ordinal dial ' + id + ' not integer ' + v);
    if (d.kind === 'cont' && Math.abs(v / d.step - Math.round(v / d.step)) > 1e-6) E('dial ' + id + ' off step ' + v);
  }
  // --- slot structure
  slots.forEach((sl, i) => {
    if (sl.kind === 'locate') return;
    const opts = sl.options.map(norm);
    if (new Set(opts).size !== opts.length) E('slot ' + i + ' duplicate options');
    if (opts.filter((o) => o === norm(sl.answer)).length !== 1) E('slot ' + i + ' answer not exactly once among options');
    if (opts.length < 2) E('slot ' + i + ' has fewer than two options');
    sl.options.forEach((o) => { if (norm(o) !== norm(sl.answer) && homophone(o, sl.answer)) E('slot ' + i + ' homophone foil ' + o); });
    sl.options.forEach((o) => { if (X.probeWords.has(norm(o))) E('probe word as option ' + o); });
    const foilKeys = Object.keys(sl.foils || {}).map(norm).sort(), others = opts.filter((o) => o !== norm(sl.answer)).sort();
    if (JSON.stringify(foilKeys) !== JSON.stringify(others)) E('slot ' + i + ' foils do not label exactly the wrong options');
  });
  const parts = spec.audio.parts || [];
  const textOf = (p) => (C[p.clip] || {}).text || '';
  const target = parts.filter((p) => p.role === 'target'), maskers = parts.filter((p) => p.role === 'masker');
  const spoken = new Set(maskers.flatMap((p) => (C[p.clip] && C[p.clip].kind === 'phrase' ? (C[p.clip].words || []) : [textOf(p)]).map(norm)));
  const labelCheck = (sl, i, extra = {}) => {
    // a number slot (answer and every foil numbers): foils are 'masker', 'context' or 'number', never sound-alikes
    const numSlot = isNum(sl.answer) && Object.keys(sl.foils || {}).every(isNum);
    for (const [f, type] of Object.entries(sl.foils || {})) {
      if (type === 'number' && !(isNum(sl.answer) && isNum(f))) E('slot ' + i + ' foil ' + f + ' labelled number but is not one');
      if (numSlot && !['masker', 'context', 'number'].includes(type)) E('slot ' + i + ' number foil ' + f + ' labelled ' + type);
      if (!['masker', 'neighbour', 'context', 'number', 'random'].includes(type)) E('slot ' + i + ' unknown foil type ' + type);
      const k = norm(f), isMask = spoken.has(k) || (extra.decoys && extra.decoys.has(k));
      const isNb = (X.nb[norm(sl.answer)] || new Set()).has(k) || !!(X.phonNb && X.phonNb[norm(sl.answer)] && X.phonNb[norm(sl.answer)].has(k));
      const isCtx = extra.context ? extra.context(k) : false;
      if (type === 'masker' && !isMask) E('slot ' + i + ' foil ' + f + ' labelled masker but not spoken');
      if (isMask && type !== 'masker' && type !== 'context') E('slot ' + i + ' spoken foil ' + f + ' labelled ' + type);
      if (type === 'neighbour' && !isNb && !extra.voiceNb) E('slot ' + i + ' foil ' + f + ' labelled neighbour but is not');
      if (type === 'context' && !isCtx) E('slot ' + i + ' foil ' + f + ' labelled context but is not');
      if (type === 'random' && (isMask || (isNb && !extra.voiceNb) || isCtx)) E('slot ' + i + ' foil ' + f + ' labelled random but is ' + (isMask ? 'spoken' : isNb ? 'a neighbour' : 'context'));
    }
  };
  if (ex === 'crowd') {
    const kindT = (k) => target.filter((p) => C[p.clip].kind === k).map(textOf);
    let [tName] = kindT('name'), [tWord] = kindT('word'), [tNum] = kindT('number');
    const ph = target.find((p) => C[p.clip].kind === 'phrase' && (C[p.clip].words || []).length === 3);
    if (ph) [tName, tWord, tNum] = C[ph.clip].words;
    const said = (p) => C[p.clip].kind === 'phrase' ? (C[p.clip].words || []).map(norm) : [norm(textOf(p))];
    if (norm(slots[0].answer) !== norm(tWord)) E('word answer is not the target word');
    if (slots[1] && norm(slots[1].answer) !== norm(tNum)) E('number answer is not the target number');
    const tv = C[target[0].clip].voice;
    if (target.some((p) => C[p.clip].voice !== tv)) E('target parts from several voices');
    const cueP = parts.find((p) => p.role === 'cue');
    if (cueP) {
      const cc = C[cueP.clip], cw = (cc.words && cc.words.length ? cc.words : [cc.text]).map(norm);
      if (cc.voice !== tv) E('cue from another voice');
      slots.forEach((sl) => sl.options.forEach((o) => { if (cw.includes(norm(o))) E('option ' + o + ' is said in the cue'); }));
    }
    const mv = {};
    maskers.forEach((p) => { const key = C[p.clip].voice + '|' + JSON.stringify(p.fx || null) + '|' + p.az; (mv[key] = mv[key] || []).push(p); });
    const groups = Object.values(mv);
    const askedNum = !!slots[1];
    groups.forEach((g) => {
      g.forEach((p) => said(p).forEach((t) => { if (t === norm(tWord) || (askedNum && t === norm(tNum)) || t === norm(tName)) E('masker says a target word ' + t); }));
      if (g.some((p) => p.db !== g[0].db)) E('one other voice at two levels');
    });
    // 1.1 A1 level roving: one other voice louder or quieter by the dial (|ΔL|, levelSign), two or three within ±4 dB of
    // −tmr; the target's rank among the voices (1 = loudest, ties not louder); the bed 10 dB under the quieter voice
    // (one other voice) or under −tmr (more)
    if (groups.length === 1) {
      const db = groups[0][0].db, sign = dset.tmr === 0 ? 0 : db < 0 ? 1 : -1;
      if (Math.abs(Math.abs(db) - dset.tmr) > 1e-9) E('one other voice at ' + db + ' dB vs a level difference of ' + dset.tmr);
      if (spec.meta.levelSign !== sign) E('meta.levelSign ' + spec.meta.levelSign + ' vs ' + sign);
      if (spec.meta.cue !== undefined && (spec.meta.relaxed || []).length === 0 && spec.audio.beds.length && Math.abs(spec.audio.beds[0].db - (Math.min(0, db) - 10)) > 1e-9) E('bed ' + spec.audio.beds[0].db + ' not 10 dB under the quieter voice');
    } else if (groups.length >= 2) {
      if (dset.tmr < -1e-9) E('ratio ' + dset.tmr + ' below 0 dB with ' + groups.length + ' other voices (R4)');
      groups.forEach((g) => { const o = g[0].db + dset.tmr; if (o < -4 - 1e-9 || o > 4 + 1e-9) E('other voice ' + o + ' dB off −tmr (±4 allowed)'); });
      if (spec.audio.beds.length && Math.abs(spec.audio.beds[0].db - (-dset.tmr - 10)) > 1e-9) E('bed not 10 dB under −tmr');
    }
    if (spec.meta.levelRank !== 1 + groups.filter((g) => g[0].db > 1e-9).length) E('meta.levelRank ' + spec.meta.levelRank);
    const wantMaskers = val(ES, 'crowd', 'talkers', dset.talkers), lone = (spec.meta.relaxed || []).includes('no other talker');
    if (lone ? groups.length !== 0 || !spec.setting.noUpdate : groups.length !== wantMaskers) E('masker count ' + groups.length + ' vs talkers ' + wantMaskers);
    if (spec.meta.cue === 'callsign' && !norm(spec.question.prompt).includes(norm(tName))) E('prompt lacks the call sign');
    const nums = new Set(ES.data.vocab.numbers.map(norm)), allW = maskers.flatMap(said).filter((w) => askedNum || !nums.has(w));
    if (new Set(allW).size !== allW.length) E('two maskers say the same word');
    if (dset.similar === 3 && !maskers.some((p) => C[p.clip].voice === tv && p.fx)) E('near-twin level without a shifted copy of the target voice');
    // with one other voice the dial is the level difference, never below 0 dB (the planned value in meta.limited)
    if (groups.length === 1 && dset.tmr < -1e-9) E('one other voice with a negative level difference ' + dset.tmr);
    if (spec.meta.limited && spec.meta.limited.tmr !== undefined && !(spec.meta.limited.tmr < 0 && dset.tmr === 0)) E('meta.limited.tmr without a ratio floored at 0 dB');
    // M0.2: near-twins are the target resampled by 0.94 or 1.06; two twins go opposite ways; meta.f0gap is the pitch
    // gap (semitones, + = higher) of the closest other voice from the voices' median F0 and the resample ratio
    const twins = groups.filter((g) => C[g[0].clip].voice === tv && g[0].fx);
    twins.forEach((g) => { const r = g[0].fx.find((f) => f.type === 'resample'); if (!r || ![0.94, 1.06].includes(r.ratio)) E('near-twin ratio ' + (r && r.ratio)); });
    if (twins.length === 2 && twins[0][0].fx[0].ratio === twins[1][0].fx[0].ratio) E('two near-twins shifted the same way');
    const f0 = (g) => { const v = X.voices[C[g[0].clip].voice], r = (g[0].fx || []).find((f) => f.type === 'resample'); return v && v.f0 ? v.f0 / (r ? r.ratio : 1) : null; };
    const ft = X.voices[tv] && X.voices[tv].f0, gaps = groups.map((g) => (ft && f0(g) ? 12 * Math.log2(f0(g) / ft) : null)).filter((x) => x !== null);
    const want = gaps.length ? gaps.reduce((a, x) => (Math.abs(x) < Math.abs(a) ? x : a)) : null;
    if (want === null ? spec.meta.f0gap !== null : !(Math.abs(spec.meta.f0gap - want) <= 0.006)) E('meta.f0gap ' + spec.meta.f0gap + ' vs ' + want);
    if (dset.similar === 0 && groups.some((g) => X.voices[C[g[0].clip].voice].sex === X.voices[tv].sex)) E('other-sex level with a same-sex masker');
    // B10: similarity level 1 = same sex 2–6 semitones apart whenever the build has such a voice for this target
    if (dset.similar === 1) groups.forEach((g) => {
      const v = C[g[0].clip].voice; if (v === tv) return;
      if (X.voices[v].sex !== X.voices[tv].sex) { E('same-sex level with an other-sex voice'); return; }
      const st = Math.abs(12 * Math.log2(X.voices[v].f0 / X.voices[tv].f0));
      if ((st < 2 - 1e-9 || st > 6 + 1e-9) && bandVoices(X, tv).some((u) => !groups.some((h) => C[h[0].clip].voice === u))) E('level-1 voice ' + st.toFixed(1) + ' st away while the build has one 2–6 st away');
    });
    if (dset.space !== undefined && dset.space !== null && groups.length) {
      const sep = val(ES, 'crowd', 'space', dset.space), tAz = target[0].az;
      const far = Math.max(...groups.map((g) => Math.abs(g[0].az - tAz)));
      if (Math.abs(far - sep) > 1e-6) E('spatial separation ' + far + ' vs ' + sep);
    }
    slots.forEach((sl, i) => labelCheck(sl, i));
  }
  if (ex === 'far' || ex === 'strange') {
    const t = target[0], text = textOf(t);
    const a = slots.map((s) => s.answer);
    if (!a.every((w) => has(text, w))) E('answer not in the target phrase');
    if (a.length > 1 && norm(a[0]) === norm(a[1])) E('both slots have the same answer');
    slots.forEach((sl, i) => sl.options.forEach((o) => { if (norm(o) !== norm(sl.answer) && has(text, o)) E('foil ' + o + ' is also in the phrase'); }));
    const cue = parts.find((p) => p.role === 'cue');
    if (cue) slots.forEach((sl) => sl.options.forEach((o) => { if (norm(o) !== norm(sl.answer) && has(textOf(cue), o)) E('foil ' + o + ' is in the room cue'); }));
    if (ex === 'far') {
      // a measured room (D3): its response is a training rir of that size, and the dial names the step nearest its T20
      if (room.ir) {
        const rc = C[room.ir];
        if (!rc || rc.kind !== 'rir' || rc.set !== 'train') E('measured room is not a training response');
        else {
          if (rc.room.size !== room.size || Math.abs(rc.rt60 - room.rt60) > 1e-9) E('measured room size or rt60 not its own');
          const rv = dialsOf(ES, 'far').find((x) => x.id === 'rt60').values, near = rv.reduce((bi, v, i) => (Math.abs(v - rc.rt60) < Math.abs(rv[bi] - rc.rt60) ? i : bi), 0);
          if (near !== dset.rt60) E('measured room: the rt60 dial is not its nearest step');
        }
      } else if (Math.abs(room.rt60 - val(ES, 'far', 'rt60', dset.rt60)) > 1e-9) E('rt60 mismatch');
      // delivered acoustics (fix-2 task 3): the DRR at the talker from the response's manifest entry (dc = dist_m ·
      // 10^(drr/20)) or the synthetic room's critical distance (0.057·√(2V/RT60)); a measured room's distance step is the
      // one nearest (log) the distance with that DRR in the synthetic room of its size word and RT60; the talker stays
      // at the planned step's distance
      const ac = spec.meta.acoustics || {}, VOLS = { small: 54, medium: 224, large: 1980, hall: 10944 }, dcS = (rt, size) => 0.057 * Math.sqrt(2 * VOLS[size] / Math.max(0.05, rt));
      const dv = dialsOf(ES, 'far').find((x) => x.id === 'dist').values;
      if (typeof ac.planned !== 'number' || Math.abs(room.dist - val(ES, 'far', 'dist', ac.planned)) > 1e-9) E('distance mismatch');
      if (room.ir && C[room.ir] && typeof C[room.ir].drr === 'number') {
        const rc = C[room.ir], dc = (rc.room.dist > 0 ? rc.room.dist : room.dist) * Math.pow(10, rc.drr / 20), drr = 20 * Math.log10(dc / room.dist);
        const req = dcS(rc.rt60, room.size) * room.dist / dc, near = dv.reduce((bi, v, i) => (Math.abs(Math.log(v / req)) < Math.abs(Math.log(dv[bi] / req)) - 1e-12 ? i : bi), 0);
        if (Math.abs(ac.drrDb - drr) > 0.006 || Math.abs(ac.rt60 - rc.rt60) > 0.006) E('measured room: delivered drr ' + ac.drrDb + ' / rt60 ' + ac.rt60);
        if (dset.dist !== near) E('measured room: distance step ' + dset.dist + ', delivered ' + near);
      } else {
        if (dset.dist !== ac.planned) E('synthetic room: the distance step moved');
        if (Math.abs(ac.drrDb - 20 * Math.log10(dcS(room.rt60, room.size) / room.dist)) > 0.006) E('synthetic room: delivered drr ' + ac.drrDb);
      }
      if (room.dist > 0.8 * ROOM_LEN[room.size] + 1e-9) E('distance ' + room.dist + ' does not fit a ' + room.size + ' room');
      checkMix(spec, -dset.noise, E, true);
    } else {
      const fam = Object.keys(dset);
      if (fam.length !== 1) E('strange trial with ' + fam.length + ' family dials');
      const f = fam[0], v = val(ES, 'strange', f, dset[f]), fx = t.fx || [], o = v && typeof v === 'object' ? v : null;
      // 1.0 levels are plain values; B5's combined top steps are objects (the family's field plus a second condition)
      const want = { fast: ['wsola', 'rate', o ? o.rate : v], whisper: ['whisper'], phone: ['band', 'lo', v && v.lo], muffled: ['lowpass', 'f', o ? o.f : v], vocoded: ['vocode', 'bands', o ? o.bands : v] }[f];
      if (want && !fx.some((x) => x.type === want[0] && (want.length < 3 || x[want[1]] === want[2]))) E('family ' + f + ' fx mismatch');
      const second = o && ((f === 'fast' && o.lo && !fx.some((x) => x.type === 'band' && x.lo === o.lo && x.hi === o.hi)) || (f === 'phone' && o.rate && !fx.some((x) => x.type === 'wsola' && x.rate === o.rate)));
      if (second) E('combined step ' + f + ' lacks its second condition');
      const snr = f === 'whisper' ? (o ? o.snr : v) : o && o.snr !== undefined ? o.snr : null;
      // babble, or what bedSpec stands in with when the build has fewer than three talkers (the recording, ssn)
      const bk = spec.audio.beds[0] && spec.audio.beds[0].kind, kindOk = f === 'phone' ? bk === 'pink' : ['babble', 'ambience', 'ssn'].includes(bk);
      if (snr !== null && snr !== undefined && f !== 'accent' && !(kindOk && Math.abs(spec.audio.beds[0].db + snr) < 1e-9)) E('family ' + f + ' noise level mismatch');
      if (o && o.room && !(spec.audio.room && spec.audio.room.rt60 === o.room && t.room)) E('family ' + f + ' without its room');
      if (f === 'uneven' && !(t.live && t.live.pace && t.live.pace.m === v.m)) E('uneven talker without its pace');
      if ((spec.meta.stress === true) !== (f === 'uneven' && v.m >= 0.5)) E('meta.stress ' + spec.meta.stress);
      if (f === 'accent') { const vo = X.voices[C[t.clip].voice], a = String(vo.accent || '').toLowerCase(); if (['us', 'gb', 'au', 'ca', 'ie', 'nz'].includes(a) || (/english/.test(a) && !/accent|l1|non-?native/.test(a))) E('accent trial with a native voice'); }
      if (f === 'accent' && v.snr !== null && Math.abs(spec.audio.beds[0].db + v.snr) > 1e-9) E('accent babble level mismatch');
    }
    slots.forEach((sl, i) => labelCheck(sl, i));
  }
  if (ex === 'repair') {
    const t = target[0], c = C[t.clip], mask = (t.fx || []).find((x) => x.type === 'mask');
    if (!mask || !c.wt) { E('repair without mask or word times'); return err; }
    const hit = c.words.filter((w, i) => c.wt[i][0] < mask.t1 && c.wt[i][1] > mask.t0);
    if (hit.length !== 1) E('mask covers ' + hit.length + ' words');
    else if (norm(hit[0]) !== norm(slots[0].answer)) E('answer is not the masked word');
    const k = c.words.findIndex((w) => norm(w) === norm(slots[0].answer)), w = c.wt[k];
    const frac = (mask.t1 - mask.t0) / (w[1] - w[0]), gw = val(ES, 'repair', 'gap', dset.gap);
    // a full gap starts up to 60 ms before the timed onset (review ST-11) and never covers the word before
    if (gw >= 0.999) { if (Math.abs(mask.t1 - w[1]) > 1e-3 || mask.t0 > w[0] + 1e-3 || mask.t0 < w[0] - 0.0605) E('full gap ' + mask.t0 + '–' + mask.t1 + ' vs word ' + w); }
    else if (Math.abs(frac - gw) > 0.02) E('gap fraction ' + frac.toFixed(2) + ' vs dial');
    const item = X.repairByText.get(norm(c.text));
    slots[0].options.forEach((o) => { if (norm(o) !== norm(slots[0].answer) && has(c.text, o)) E('foil ' + o + ' occurs in the sentence'); });
    // 1.1 fill steps past silence: the voice fades out into the gap (12 dB; a trail on a last word, else a dip on it),
    // a second word lost (one other word under a second mask), babble at +6 dB
    const fv = val(ES, 'repair', 'fill', dset.fill), masks = (t.fx || []).filter((x) => x.type === 'mask'), sw = t.live && t.live.swell;
    if (fv.fade) { if (!sw || sw.range !== fv.fade || sw.shape !== (k === c.words.length - 1 ? 'trail' : 'dip') || (sw.shape === 'dip' && !(sw.at >= w[0] && sw.at <= w[1]))) E('fill ' + dset.fill + ' without its fade'); }
    else if (sw) E('a fade below its fill step');
    if (fv.lost2) {
      const m2 = masks[1], hit2 = m2 ? c.words.filter((x, i) => c.wt[i][0] < m2.t1 && c.wt[i][1] > m2.t0) : [];
      if (masks.length !== 2 || hit2.length !== 1 || norm(hit2[0]) === norm(slots[0].answer)) E('second lost word: ' + masks.length + ' masks, covering ' + hit2.length);
      else if (slots[0].options.some((o) => norm(o) === norm(hit2[0]))) E('the second lost word is an option');
    } else if (masks.length !== 1) E(masks.length + ' masks below the second-word step');
    if (fv.snr !== undefined ? !(spec.audio.beds.length === 1 && ['babble', 'ambience', 'ssn'].includes(spec.audio.beds[0].kind) && spec.audio.beds[0].db === -fv.snr) : spec.audio.beds.length) E('fill ' + dset.fill + ' babble mismatch');
    labelCheck(slots[0], 0, { context: (kk) => !!item && (item.alts || []).map(norm).includes(kk) });
  }
  if (ex === 'echo') {
    checkMix(spec, -dset.snr, E, false);
    const lv0 = (target[0] && target[0].live) || {};
    if (lv0.pace && lv0.pace.m > 0.35 + 1e-9) E('Echo pace above ±35 %');
    if (dset.rate > 0 && ((lv0.swell && lv0.swell.range > 6) || (lv0.pace && lv0.pace.m > 0.2 + 1e-9))) E('Echo moves more than 6 dB / ±20 % while fast');
    if (spec.meta.composed) { echoComposed(ES, X, spec, dset, target, slots, textOf, labelCheck, E); return err; }
    const t = target[0], text = textOf(t), item = X.echoByText.get(norm(text));
    if (!item) {
      // a message made from a call-sign phrase: every answer is a word of it, no foil is, one slot per word
      if (!(spec.meta.relaxed || []).includes('call-sign phrases')) { E('echo message not in vocab'); return err; }
      const w = (C[t.clip].words || []).map(norm);
      slots.forEach((sl, i) => {
        if (!w.includes(norm(sl.answer))) E('fallback answer not in the phrase');
        sl.options.forEach((o) => { if (norm(o) !== norm(sl.answer) && w.includes(norm(o))) E('fallback foil in the phrase'); });
      });
      if (new Set(slots.map((s) => norm(s.answer))).size !== slots.length) E('two questions with one answer');
      if (slots.length < 1 || slots.length > dset.details + 2) E('details dial vs questions');
      return err;
    }
    if (item.facts.length - 2 !== dset.details) E('details dial ' + dset.details + ' vs ' + item.facts.length + ' facts');
    slots.forEach((sl, i) => {
      const facts = item.facts.filter((f) => f.q === sl.label);
      if (facts.length !== 1) { E('question ' + sl.label + ' matches ' + facts.length + ' facts'); return; }
      if (norm(facts[0].value) !== norm(sl.answer)) E('echo answer is not the fact');
      const same = item.facts.filter((f) => f.cat === facts[0].cat && f !== facts[0]).map((f) => norm(f.value));
      sl.options.forEach((o) => { if (same.includes(norm(o))) E('another fact of the same kind among options'); });
      labelCheck(sl, i, { context: (kk) => has(text, kk) });
    });
  }
  if (ex === 'seek') {
    const L = spec.audio.live, wOf = (id) => C[id].kind === 'phrase' && (C[id].words || []).length === 3 ? norm(C[id].words[1]) : norm(C[id].text), tw = wOf(L.target.clip);
    const loc = slots[0], ws = slots[1];
    if (loc.kind !== 'locate' || Math.abs(loc.answer.x - L.target.x) > 1e-9 || Math.abs(loc.answer.y - L.target.y) > 1e-9) E('locate answer is not the target position');
    if (Math.abs(loc.answer.r - val(ES, 'seek', 'size', dset.size)) > 1e-9) E('radius vs size dial');
    if (norm(ws.answer) !== tw) E('word answer is not the target word');
    if (L.decoys.length !== val(ES, 'seek', 'decoys', dset.decoys)) E('decoy count vs dial');
    const dw = new Set(L.decoys.map((d) => wOf(d.clip)));
    if (dw.has(tw)) E('a decoy calls the target word');
    L.decoys.forEach((d) => { if (Math.hypot(d.x - L.target.x, d.y - L.target.y) < 2 * loc.answer.r) E('decoy inside the target zone'); });
    [L.target, ...L.decoys].forEach((p) => { if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) E('position outside the field'); });
    if (Math.abs(L.target.db - dset.snr) > 1e-9) E('target level vs snr dial');
    if (L.radius !== undefined) E('live.radius set (the scene reads it as metres per field unit)');
    if (!(Math.abs(L.found - loc.answer.r) < 1e-9)) E('live.found vs locate radius');
    if (L.spatial !== spec.audio.spatial || !['hrtf', 'ild'].includes(L.spatial)) E('live.spatial missing or different');
    if (L.seed === undefined || L.seed === null || L.seed === '') E('live without seed');
    const pv = spec.meta.preview, rel = spec.meta.relaxed || [];
    if (!pv) { if (!rel.includes('no preview')) E('no preview and not relaxed'); }
    else {
      const pc = C[pv], scene = [L.target.clip, ...L.decoys.map((d) => d.clip)];
      const wordsOf = (id) => ((C[id].words && C[id].words.length) ? C[id].words : norm(C[id].text).split(' ')).map(norm);
      if (!pc || pc.voice !== C[L.target.clip].voice) E('preview not by the target voice');
      else {
        if (scene.includes(pv)) E('preview is a scene clip');
        const pw = new Set(wordsOf(pv)), called = [tw, ...dw];
        if (called.some((w) => pw.has(w))) E('preview says a called word');
        if (!rel.includes('preview shares a name or number') && scene.some((id) => wordsOf(id).some((w) => pw.has(w)))) E('preview shares a scene word');
        ws.options.forEach((o) => { if (pw.has(norm(o))) E('option ' + o + ' is said in the preview'); });
      }
    }
    labelCheck(ws, 1, { decoys: dw });
  }
  if (ex === 'voices') {
    const task = spec.meta.task, sl = slots[0], nameOf = (v) => (X.voices[v].cast || {}).name;
    if (task === 'who') {
      const tv = C[target[0].clip].voice;
      if (norm(sl.answer) !== norm(nameOf(tv))) E('who: answer is not the talker');
      if (sl.options.length !== val(ES, 'voices', 'cast', dset.cast)) E('who: option count vs cast dial');
      const castByName = {}; Object.entries(X.voices).forEach(([v, vo]) => { if (vo.cast && vo.set === 'train') castByName[norm(vo.cast.name)] = v; });
      sl.options.forEach((o) => { if (!castByName[norm(o)]) E('who: option is not a cast name ' + o); });
      if (target.some((p) => C[p.clip].voice !== tv)) E('who: several talkers');
      if (dset.similar >= 1) sl.options.forEach((o) => { const v = castByName[norm(o)]; if (v && X.voices[v].sex !== X.voices[tv].sex) E('who: other-sex option at same-sex level'); });
      for (const [f, type] of Object.entries(sl.foils)) {
        const v = castByName[norm(f)], a = X.voices[tv], b = X.voices[v];
        const close = a.sex === b.sex && Math.abs(12 * Math.log2(a.f0 / b.f0)) < 2;
        if ((type === 'similar') !== close || !['similar', 'random'].includes(type)) E('who: voice foil label ' + type + ' for ' + f);
      }
    } else if (task === 'meet') {
      const tv = C[target[0].clip].voice;
      if (norm(sl.answer) !== norm(nameOf(tv))) E('meet: answer is not the new voice');
      if (!spec.setting.noUpdate) E('meet trial would move thresholds');
    } else if (task === 'find') {
      const fw = (p) => C[p.clip].kind === 'phrase' && (C[p.clip].words || []).length === 3 ? norm(C[p.clip].words[1]) : norm(textOf(p));
      if (norm(sl.answer) !== fw(target[0])) E('find: answer is not the friend\'s word');
      maskers.forEach((p) => { if (fw(p) === norm(sl.answer)) E('find: masker says the answer'); if (Math.abs(p.db + dset.snr) > 1e-9) E('find: masker level vs snr'); });
      labelCheck(sl, 0);
    } else E('unknown voices task ' + task);
  }
  if (ex !== 'seek') checkLive(ES, X, spec, E);
  return err;
}

// 1.1 A1 floor and D9 live dials: every voice of a training trial has the floor (not on yardstick sets), cues the floor
// only; the swell and pace the dials name, alike for every voice of the mix (each voice draws its own shape); a dip or
// a lean sits on a word of its clip; Far moves the direct sound; meta.stress from ±50 % pace.
const SHAPES = ['drift', 'trail', 'dip', 'lean'];
function checkLive(ES, X, spec, E) {
  const parts = spec.audio.parts || [], C = X.clips, yard = spec.setting.yardstick === true || spec.meta.yardstick === true || (spec.setting.live && spec.setting.live.floor === null);
  const L = ES.engine.live, dset = spec.setting.dials, lv = (id) => { const d = L && L.def(spec.ex, id); return d && typeof dset[id] === 'number' ? d.values[dset[id]] : 0; };
  const sw = lv('swell'), pc = lv('pace');
  parts.forEach((p, i) => {
    const f = p.live && p.live.floor, voice = p.role === 'target' || p.role === 'masker';
    if (yard) { if (f) E('floor on a yardstick set'); }
    else if (!f || f.db !== 1.5 || f.m !== 0.1) E('part ' + i + ' (' + p.role + ') without the always-on floor');
    if (p.role === 'cue' && p.live && (p.live.swell || p.live.pace)) E('a cue moves beyond the floor');
    if (!voice || !p.live) return;
    if (sw && !(p.live.swell && p.live.swell.range === sw && SHAPES.includes(p.live.swell.shape))) E('voice ' + i + ' without the swell ' + sw);
    if (pc && !(p.live.pace && p.live.pace.m === pc)) E('voice ' + i + ' without the pace ' + pc);
    const s = p.live.swell;
    if (s && s.at !== undefined) { const c = C[p.clip]; if (!c.wt || !c.wt.some((w) => s.at >= w[0] - 1e-9 && s.at <= w[1] + 1e-9)) E('a dip or lean off the words of its clip'); }
    if (spec.ex === 'far' && s && sw && p.role === 'target' && !s.direct) E('Far swell not on the direct sound');
  });
  if (pc && (spec.meta.stress === true) !== (pc >= 0.5)) E('meta.stress ' + spec.meta.stress + ' at pace ' + pc);
}
// A1 noise mix (Far, Echo): beds whose powers add up to `want` (dB re the target), one tilt within ±3 dB/octave, one
// synthetic noise (ssn | mod | rev), at most one recording at a 10–30 % share from an offset within it (meta.bed);
// Far's babble and synthetic noise sound in the room, the recording does not.
function checkMix(spec, want, E, room) {
  const b = spec.audio.beds || [], tot = 10 * Math.log10(b.reduce((a, x) => a + Math.pow(10, x.db / 10), 0));
  if (!(Math.abs(tot - want) <= 0.02)) E('noise mix at ' + tot.toFixed(2) + ' dB vs ' + want);
  if (!b.every((x) => x.tilt === b[0].tilt) || Math.abs(b[0].tilt) > 3) E('noise tilts ' + b.map((x) => x.tilt));
  if (b.filter((x) => ['ssn', 'mod', 'rev'].includes(x.kind)).length !== 1) E('noise mix without exactly one synthetic noise');
  const amb = b.filter((x) => x.kind === 'ambience');
  if (amb.length > 1) E('two recordings in one mix');
  if (amb.length) {
    const sh = Math.pow(10, (amb[0].db - want) / 10);
    if (sh < 0.1 - 0.002 || sh > 0.3 + 0.002) E('recording share ' + sh.toFixed(3));
    if (!(typeof amb[0].offset === 'number' && amb[0].offset >= 0) || !spec.meta.bed || spec.meta.bed.id !== amb[0].bed || spec.meta.bed.offset !== amb[0].offset) E('recording offset or meta.bed');
    if (room && amb[0].room) E('recording put in the room');
  } else if (spec.meta.bed) E('meta.bed without a recording');
  if (room && b.some((x) => x.kind !== 'ambience' && !x.room)) E('Far noise outside the room');
}
// R14 Echo (fix3-items, requests 2026-12-04 01:57 UTC): a message composed of one-fact sentences of one voice
// (meta.composed; meta.facts = [{cat, value, q, fact, part}], part = the index among the target parts). Per slot: its
// label is the q of exactly one fact, its answer that fact's value said in that part's clip (vocab.echo14), its options
// other values of the same frame of that voice or 'context'-labelled values said in the message. Dials: details =
// facts − 2; rate: a time stretch on every part when the dial is above normal, none at normal.
function echoComposed(ES, X, spec, dset, target, slots, textOf, labelCheck, E) {
  const C = X.clips, facts = spec.meta.facts || [];
  if (facts.length - 2 !== dset.details) E('details dial ' + dset.details + ' vs ' + facts.length + ' facts');
  const rateV = dset.rate > 0 ? val(ES, 'echo', 'rate', dset.rate) : null;
  target.forEach((p, i) => {
    const w = (p.fx || []).filter((f) => f.type === 'wsola');
    if (rateV ? !w.some((f) => Math.abs((+f.rate || 0) - rateV) < 1e-6) : w.length) E('part ' + i + ' speech rate vs dial');
  });
  const text = target.map(textOf).join(' '), said = new Set(norm(text).split(' '));
  const saidAll = (o) => norm(o).split(' ').filter((w) => w && !['the', 'a', 'an', 'some', 'your'].includes(w)).every((w) => said.has(w));
  slots.forEach((sl, i) => {
    const fs = facts.filter((f) => f.q === sl.label);
    if (fs.length !== 1) { E('question ' + sl.label + ' matches ' + fs.length + ' facts'); return; }
    const f = fs[0], part = target[f.part];
    if (norm(f.value) !== norm(sl.answer)) E('echo answer is not the fact');
    if (!part) { E('fact part ' + f.part + ' missing'); return; }
    const voice = C[part.clip] && C[part.clip].voice, ent = X.echo14.get(voice), fact = ent && (ent.facts || []).find((x) => x.fact === f.fact);
    if (!fact) { E('fact ' + f.fact + ' not in vocab.echo14 for ' + voice); return; }
    const v = (fact.values || []).find((x) => norm(x.value) === norm(sl.answer));
    if (!v || v.clip !== part.clip) E('answer not said in its part');
    const frame = new Set((fact.values || []).map((x) => norm(x.value)));
    sl.options.forEach((o) => {
      if (norm(o) === norm(sl.answer) || frame.has(norm(o))) return;
      if ((sl.foils || {})[o] === 'context' && saidAll(o)) return;
      E('option ' + o + ' is not a value of the frame');
    });
    labelCheck(sl, i, { context: (kk) => saidAll(kk) });
  });
}
// Same-sex voices 2–6 semitones from v that have Crowd material (call-sign phrases or name/word/number clips), of v's
// cohort when the build groups its voices in cohorts (R14: the other talkers come from the target's cohort).
function bandVoices(X, v) {
  X.band = X.band || {};
  if (X.band[v]) return X.band[v];
  if (!X.crowdVoices) {
    const m = {};
    Object.values(X.clips).forEach((c) => { if (c.set === 'train' && c.voice && ((c.kind === 'phrase' && (c.words || []).length === 3) || c.kind === 'word')) m[c.voice] = 1; });
    X.crowdVoices = Object.keys(m).filter((u) => X.voices[u] && X.voices[u].set === 'train');
  }
  const tv = X.voices[v];
  const co = X.cohortOf ? X.cohortOf(v) : null;
  return (X.band[v] = X.crowdVoices.filter((u) => {
    if (u === v || X.voices[u].sex !== tv.sex || !X.voices[u].f0 || !tv.f0) return false;
    if (co !== null && co !== undefined && X.cohortOf(u) !== co) return false;
    const st = Math.abs(12 * Math.log2(X.voices[u].f0 / tv.f0)); return st >= 2 && st <= 6;
  }));
}

// Random settings across every dial range, then generate and check `seeds` trials per generator.
export function randomSetting(ES, ex, rng) {
  const dials = {}, ds = ES.engine.dials[ex];
  const pickLevel = (d) => d.kind === 'ord' ? Math.floor(rng.next() * (d.max + 1)) : Math.round((d.min + rng.next() * (d.max - d.min)) / d.step) * d.step;
  let hp = false;
  if (ex === 'strange') { const d = ds[Math.floor(rng.next() * ds.length)]; dials[d.id] = pickLevel(d); }
  else ds.forEach((d) => { if (d.requires === 'headphones') { hp = rng.next() < 0.5; if (hp) dials[d.id] = pickLevel(d); } else dials[d.id] = pickLevel(d); });
  return { dials, hp, breadth: [0, 0.3, 0.6, 1][Math.floor(rng.next() * 4)] };
}

export function runSolver(ES, { seeds = 10000, gens = ES.engine.exercises } = {}) {
  const X = buildIndex(ES), report = {}, cast = ES.engine.items.voices.cast();
  for (const ex of gens) {
    const r = { n: 0, fail: 0, errors: {}, ms: 0 };
    const t0 = performance.now();
    for (let s = 0; s < seeds; s++) {
      const rng = ES.core.rng('solver:' + ex + ':' + s), st = randomSetting(ES, ex, rng.fork('set'));
      const ctx = { breadth: st.breadth, headphones: st.hp, playerSeed: 'solver' + (s % 7), met: ex === 'voices' ? cast.slice(0, 6 + (s % 20)) : undefined,
        task: ex === 'voices' ? ['who', 'who', 'find', 'meet'][s % 4] : undefined, learner: ES.engine.learner };
      let spec;
      try { spec = ES.engine.items[ex].make(rng.fork('make'), { dials: st.dials, focus: Object.keys(st.dials)[0] }, ctx); }
      catch (e) { r.fail++; r.errors['throw: ' + e.message] = (r.errors['throw: ' + e.message] || 0) + 1; continue; }
      const errs = checkSpec(ES, X, spec);
      r.n++;
      if (errs.length) { r.fail++; errs.forEach((m) => { const k = m.replace(/[0-9.-]+/g, '#'); r.errors[k] = (r.errors[k] || 0) + 1; }); }
    }
    r.ms = Math.round((performance.now() - t0) / seeds * 1000) / 1000;
    report[ex] = r;
  }
  return report;
}
