/* Earshot engine — adapter between the stimulus data as built (data/*.js) and the generators. It reads both the
   field names the engine first asked for (tests/fixtures/data-fixture.js) and the ones tools/audio writes:
   call-sign phrase clips ("Daisy, dish, three." with word times) instead of separate word clips; sus items with
   `keywords`/`slots`; repair items with a keyword and a high- and a low-predictability sentence; echo items with
   `slots` [{type, value, q}]; accents as text ("US English (synthetic)"). Results are cached per data build.
   ready(ex) says whether an exercise has material, so the planner only schedules exercises that can run. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine, I = E.items, C = I.common, X = I.data;
  var NATIVE = { us: 1, gb: 1, uk: 1, au: 1, ca: 1, ie: 1, nz: 1 };

  function words(t) { return C.norm(t).split(' ').filter(Boolean); }
  function cache() { var x = X.idx(); x.adapt = x.adapt || {}; return x.adapt; }
  function memo(key, fn) { var c = cache(); if (!(key in c)) c[key] = fn(); return c[key]; }

  function isNative(vo) {
    if (!vo) return true;
    var a = String(vo.accent || '').toLowerCase();
    if (NATIVE[a]) return true;
    if (/accent|l1|non-?native|second language|foreign/.test(a)) return false;
    return /english/.test(a) && /(us|uk|british|american|australian|irish|canadian|scottish|english \()/.test(a);
  }
  // Call-sign phrases: [name, word, number] spoken by one voice (train set, ASR-checked).
  function callsign() {
    return memo('callsign', function () {
      var x = X.idx(), V = x.vocab || {}, names = {}, nums = {}, out = [];
      (V.names || []).forEach(function (w) { names[C.norm(w)] = 1; });
      (V.numbers || []).forEach(function (w) { nums[C.norm(w)] = 1; });
      Object.keys(x.byVK).forEach(function (vk) {
        if (vk.split('|')[1] !== 'phrase') return;
        x.byVK[vk].forEach(function (id) {
          var c = x.man[id], w = (c.words || []).map(C.norm);
          if ((c.tags || []).indexOf('twin') >= 0) return;          // twin-only phrases (twinsBy) are never call signs
          var tagged = (c.tags || []).indexOf('callsign') >= 0 || (w.length === 3 && names[w[0]] && nums[w[2]]);
          if (!tagged || w.length !== 3 || x.probeWords[w[1]] || x.probeWords[w[2]]) return;
          out.push({ clip: id, voice: c.voice, name: w[0], word: w[1], number: w[2], text: c.text, words: w });
        });
      });
      return out;
    });
  }
  function callsignBy(voice) {
    var m = memo('callsignBy', function () { var o = {}; callsign().forEach(function (p) { (o[p.voice] = o[p.voice] || []).push(p); }); return o; });
    return m[voice] || [];
  }
  /** R14: the phrases a voice says only as its own near-twin (tag 'twin': a second name no voice of its cohort has as a
      call sign, words and numbers of its set; tools/audio/content_r14.py crowd_twin_items), as [{clip, voice, name,
      word, number, text, words}]. Never targets, never options. */
  function twinsBy(voice) {
    var m = memo('twinsBy', function () {
      var x = X.idx(), o = {};
      Object.keys(x.byVK).forEach(function (vk) {
        if (vk.split('|')[1] !== 'phrase') return;
        x.byVK[vk].forEach(function (id) {
          var c = x.man[id], w = (c.words || []).map(C.norm);
          if ((c.tags || []).indexOf('twin') < 0 || w.length !== 3) return;
          (o[c.voice] = o[c.voice] || []).push({ clip: id, voice: c.voice, name: w[0], word: w[1], number: w[2], text: c.text, words: w });
        });
      });
      return o;
    });
    return m[voice] || [];
  }
  /* R14 (CONTRACTS-v1.1 §7; tools/audio/content_r14.py): every call-sign voice says ONE name with every word of its
     cohort's rhyme family and every number of the cohort's number set (4 × 4 phrases), so a phrase's word (or number)
     is never told by the name and the other slot. familyOf(v) / numbersOf(v): the words / numbers voice v says;
     cohortOf(v): a key shared by the voices with the same family and numbers ('' when v has no phrases);
     cohortVoices(v): the voices of v's cohort (v included). Generators draw other talkers from the target's cohort, so
     their words are words this call sign has said too (cue-matched masker foils). */
  function setOf(voice, k) { var s = {}, o = []; callsignBy(voice).forEach(function (p) { var w = p[k]; if (!s[w]) { s[w] = 1; o.push(w); } }); return o.sort(); }
  function familyOf(voice) { return memo('fam:' + voice, function () { return setOf(voice, 'word'); }).slice(); }
  function numbersOf(voice) { return memo('num:' + voice, function () { return setOf(voice, 'number'); }).slice(); }
  /** Whether voice v's phrases are a complete crossing (every word with every number, at least 4 × 4): the R14 build. */
  function crossed(voice) { return memo('x:' + voice, function () { var n = callsignBy(voice).length, f = familyOf(voice).length, k = numbersOf(voice).length; return f >= 4 && k >= 4 && n === f * k; }); }
  function cohortOf(voice) { return memo('coh:' + voice, function () { var f = familyOf(voice); return f.length && crossed(voice) ? f.join(',') + '|' + numbersOf(voice).join(',') : ''; }); }
  function cohortVoices(voice) {
    var k = cohortOf(voice), m = memo('cohorts', function () { var o = {}; callsign().forEach(function (p) { var c = cohortOf(p.voice); (o[c] = o[c] || []); if (o[c].indexOf(p.voice) < 0) o[c].push(p.voice); }); return o; });
    return k ? (m[k] || []).slice() : [];
  }
  function hasWordClips() {
    return memo('wordClips', function () { var x = X.idx(); return Object.keys(x.byVK).some(function (k) { return /\|(word|name|number)$/.test(k); }); });
  }
  // Crowd, Seek and Voices use call-sign phrases when the build has no separate word clips.
  function phraseMode() { return !hasWordClips() && callsign().length > 0; }

  // Only content that has clips in this build counts; otherwise the exercise falls back to the call-sign phrases.
  function withClips(list) { return list.filter(function (it) { return clipsOf(it).length > 0; }); }
  function farItems() {
    return memo('far', function () {
      var V = X.idx().vocab || {};
      var own = withClips((V.phrases || []).map(function (it) { return { id: it.id, text: it.text, words: it.words || words(it.text), keys: it.keys, kind: 'sentence', voice: it.voice, frame: it.frame }; }));
      if (own.length) return own;
      // the build's call-sign phrases, unique by text: ask for the word and the number
      var seen = {}, out = [];
      callsign().forEach(function (p) { var k = C.norm(p.text); if (!seen[k]) { seen[k] = 1; out.push({ id: 'cs:' + k, text: p.text, words: p.words, keys: [1, 2], kind: 'phrase' }); } });
      return out;
    });
  }
  function susItems() {
    return memo('sus', function () {
      return ((X.idx().vocab || {}).sus || []).map(function (it) {
        var w = it.words || words(it.text), keys = it.keys;
        if (!keys) {
          var sl = it.slots || {}, kw = it.keywords || [], a = sl.subject || kw[0], b = sl.object || kw[kw.length - 1];
          keys = [w.indexOf(C.norm(a)), w.lastIndexOf(C.norm(b))];
        }
        return { id: it.id, text: it.text, words: w, keys: keys, kind: 'sentence', voice: it.voice };
      }).filter(function (it) { return it.keys.length >= 2 && it.keys[0] >= 0 && it.keys[1] >= 0 && it.keys[0] !== it.keys[1] && clipsOf(it).length > 0; });
    });
  }
  function repairItems() {
    return memo('repair', function () {
      var out = [];
      ((X.idx().vocab || {}).repair || []).forEach(function (it) {
        if (it.text) { out.push({ id: it.id, text: it.text, words: it.words || words(it.text), key: it.key, pred: it.pred, alts: it.alts || [], foils: it.foils || null, kind: 'sentence', frame: it.frame || null, set: it.set || null, voice: it.voice || null }); return; }
        ['hi', 'lo'].forEach(function (p) {
          if (!it[p]) return;
          var w = words(it[p]), k = w.lastIndexOf(C.norm(it.keyword));
          if (k >= 0) out.push({ id: it.id + ':' + p, text: it[p], words: w, key: k, pred: p, alts: it.alts || [], foils: it.foils || null, kind: 'sentence' });
        });
      });
      return withClips(out);
    });
  }
  function echoItems() {
    return memo('echo', function () {
      return ((X.idx().vocab || {}).echo || []).map(function (it) {
        var facts = it.facts || (it.slots || []).map(function (s) { return { cat: s.type || s.cat, value: s.value, q: s.q }; });
        return { id: it.id, text: it.text, words: it.words || words(it.text), facts: facts, kind: 'sentence' };
      }).filter(function (it) { return it.facts.length >= 2 && clipsOf(it).length > 0; });
    });
  }
  /* R14 Echo (tools/audio/content_r14.py): messages put together from one-fact sentences of one voice. vocab.echo14 =
     [{voice, facts: [{fact, cat, q, frame, values: [{value, clip, words, span}]}]}]; here only clips in the current pack
     phase, facts with ≥ 4 values (a crossed set: the options are other values of the same frame), voices with a caller
     and ≥ 2 other facts. */
  function echoVoices() {
    return memo('echo14', function () {
      var x = X.idx(), out = [];
      ((x.vocab || {}).echo14 || []).forEach(function (e) {
        var have = {}; X.kindsOf(e.voice, 'sentence').forEach(function (id) { have[id] = 1; });
        var facts = (e.facts || []).map(function (f) {
          return { fact: f.fact, cat: f.cat, q: f.q, frame: f.frame, values: (f.values || []).filter(function (v) { return have[v.clip]; }) };
        }).filter(function (f) { return f.values.length >= 4; });
        if (facts.some(function (f) { return f.fact === 'caller'; }) && facts.length >= 3) out.push({ voice: e.voice, facts: facts });
      });
      return out;
    });
  }
  /** Far's room cues of a voice (R14: sentences that share no word with its crossed sets; tag 'far-cue'). */
  function farCues(voice) { return X.kindsOf(voice, 'sentence').filter(function (id) { return ((X.clip(id) || {}).tags || []).indexOf('far-cue') >= 0; }); }
  // Fallback material when an exercise's own sentences are missing: the call-sign phrases as items (word = key 1).
  function fallbackItems() {
    return memo('fb', function () { var seen = {}, out = []; callsign().forEach(function (p) { var k = C.norm(p.text); if (!seen[k]) { seen[k] = 1; out.push({ id: 'cs:' + k, text: p.text, words: p.words, keys: [1, 2], kind: 'phrase' }); } }); return out; });
  }
  // Clips for an item's text, in any of the kinds a build may use for sentences.
  var SENT = ['sentence', 'phrase'];
  function clipsOf(it) {
    var x = X.idx(), t = C.norm(it.text), out = [];
    (it.kind ? [it.kind].concat(SENT.filter(function (k) { return k !== it.kind; })) : SENT).forEach(function (k) { (x.byKT[k + '|' + t] || []).forEach(function (id) { out.push(id); }); });
    return out;
  }
  function voicesWith(items) {
    var x = X.idx(), vs = {};
    items.forEach(function (it) { clipsOf(it).forEach(function (id) { vs[x.man[id].voice] = 1; }); });
    return Object.keys(vs);
  }
  function anyClips(v) { return ['word', 'sentence', 'phrase', 'intro'].some(function (k) { return X.kindsOf(v, k).length > 0; }); }

  function ready(ex) {
    return memo('ready:' + ex, function () {
      var x = X.idx();
      // an exercise is ready when its own material or the call-sign fallback exists (generators never throw then)
      var fb = voicesCount(callsign()) >= 1;
      if (ex === 'crowd') return phraseMode() ? fb : x.voices.filter(function (v) { return X.kindsOf(v, 'word').length && X.kindsOf(v, 'number').length && X.kindsOf(v, 'name').length; }).length >= 1 || fb;
      if (ex === 'far') return voicesWith(farItems()).length >= 1;
      if (ex === 'strange') return voicesWith(susItems()).length >= 1 || fb;
      if (ex === 'repair') return fb || repairItems().some(function (it) { return clipsOf(it).some(function (id) { var c = x.man[id]; return c.wt && c.wt[it.key]; }); });
      if (ex === 'echo') return echoVoices().length >= 1 || voicesWith(echoItems()).length >= 1 || fb;
      if (ex === 'seek') return phraseMode() ? fb : x.voices.filter(function (v) { return X.kindsOf(v, 'word').length; }).length >= 1;
      if (ex === 'voices') return x.voices.filter(function (v) { var vo = x.vdat[v]; return vo.cast && vo.cast.name && anyClips(v); }).length >= 1;
      return false;
    });
  }
  function voicesCount(list) { var s = {}; list.forEach(function (p) { s[p.voice] = 1; }); return Object.keys(s).length; }

  I.adapt = { withClips: withClips, fallbackItems: fallbackItems, isNative: isNative, callsign: callsign, callsignBy: callsignBy, twinsBy: twinsBy, phraseMode: phraseMode, farItems: farItems, susItems: susItems,
    familyOf: familyOf, numbersOf: numbersOf, cohortOf: cohortOf, cohortVoices: cohortVoices, crossed: crossed, farCues: farCues, echoVoices: echoVoices,
    repairItems: repairItems, echoItems: echoItems, clipsOf: clipsOf, voicesWith: voicesWith, ready: ready, anyClips: anyClips, words: words };
})(typeof window !== 'undefined' ? window : globalThis);
