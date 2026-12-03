/* ES.lab.typed — keyword scoring of typed answers for the Lab's open-set check (PLAN-v1.1 A4, E1). One call scores a
   typed sentence against its keywords: each typed word can match at most one keyword, order does not matter.
   scoreKeys(text, keys, ctx) uses the engine's scorer when it exists (ES.engine.score.typedKeys(text, keys) or, per
   keyword, ES.engine.score.typed(text, {answer, words, keys}) → {correct, matched, kind}; CONTRACTS-v1.1 §8) and
   falls back to the rules below when it does not, or when its answer has the wrong shape; the sentence form
   ES.engine.typed.scoreLine (js/engine/typed.js) comes first.
   Fallback rules (after Bosker 2021's fuzzy matching, docs/research/v1.1/R9): exact word; number words and digits are
   the same ("5" = five, "1945" = nineteen forty five); singular and plural forms; a small list of homophones; a
   non-word within 1 edit of a 4–6-letter keyword or 2 edits of a longer one (a swap of two letters counts as 1);
   any other word, and a known word that differs from the keyword, is wrong. "Known" = a word of the app's own
   vocabulary (data/vocab.js, and ES.data.phon when it ships). Pure; loads in Node. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var T = L.typed = {};

  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
    'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  var ORD = { first: 'one', second: 'two', third: 'three', fourth: 'four', fifth: 'five', sixth: 'six', seventh: 'seven', eighth: 'eight', ninth: 'nine', tenth: 'ten' };
  var HOMO = [['their', 'there', "they're", 'theyre'], ['to', 'too', 'two'], ['for', 'four', 'fore'], ['one', 'won'], ['right', 'write', 'rite'],
    ['knew', 'new'], ['know', 'no'], ['hear', 'here'], ['see', 'sea'], ['son', 'sun'], ['by', 'buy', 'bye'], ['eight', 'ate'], ['hour', 'our'],
    ['its', "it's"], ['your', "you're", 'youre'], ['whose', "who's"], ['weather', 'whether'], ['peace', 'piece'], ['plain', 'plane'],
    ['road', 'rode'], ['made', 'maid'], ['meet', 'meat'], ['week', 'weak'], ['wait', 'weight'], ['way', 'weigh'], ['wood', 'would'],
    ['flower', 'flour'], ['break', 'brake'], ['tail', 'tale'], ['pair', 'pear'], ['sale', 'sail'], ['steal', 'steel'], ['red', 'read'],
    ['threw', 'through'], ['blue', 'blew'], ['some', 'sum'], ['hole', 'whole'], ['heard', 'herd'], ['passed', 'past'], ['allowed', 'aloud'],
    ['night', 'knight'], ['not', 'knot'], ['dear', 'deer'], ['bare', 'bear'], ['fair', 'fare'], ['mail', 'male'], ['grate', 'great'],
    ['seen', 'scene'], ['sent', 'cent', 'scent'], ['course', 'coarse'], ['principal', 'principle'], ['stair', 'stare'], ['board', 'bored']];
  var HOMO_OF = {};
  HOMO.forEach(function (g) { g.forEach(function (w) { HOMO_OF[w] = g; }); });

  /** Lower case, apostrophes kept inside words, everything else a separator. */
  T.norm = function (s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[‘’ʼ`]/g, "'").replace(/[^a-z0-9']+/g, ' ')
      .replace(/(^|\s)'+|'+(\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  };
  function under100(n) { return n < 20 ? [ONES[n]] : n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[n / 10]]; }
  function under1000(n) {
    if (n < 100) return under100(n);
    var out = [ONES[Math.floor(n / 100)], 'hundred'];
    return n % 100 ? out.concat(under100(n % 100)) : out;
  }
  /** Word forms of a digit string (0–9999): the cardinal reading and, for 1100–2099, the year reading. */
  T.numberWords = function (digits) {
    var n = +digits, out = [];
    if (!/^\d{1,4}$/.test(digits) || !isFinite(n)) return out;
    if (n < 1000) out.push(under1000(n));
    else out.push([ONES[Math.floor(n / 1000)], 'thousand'].concat(n % 1000 ? under1000(n % 1000) : []));
    if (n >= 1100 && n <= 2099 && n % 100 !== 0 || (n >= 1100 && n < 2000 && n % 100 === 0)) {
      var hi = Math.floor(n / 100), lo = n % 100;
      out.push(under100(hi).concat(lo ? (lo < 10 ? ['oh', ONES[lo]] : under100(lo)) : ['hundred']));
    }
    return out;
  };
  /** Tokens of a typed answer: words, with each digit string expanded to the reading of it that shares most words
      with the keywords (keys given) or its cardinal reading; one digit string can feed several keywords, as "500"
      feeds five and hundred, and "1945" nineteen, forty and five. */
  T.tokens = function (text, keys) {
    var out = [], want = {};
    (keys || []).forEach(function (k) { want[String(k).toLowerCase()] = (want[String(k).toLowerCase()] || 0) + 1; });
    T.norm(text).split(' ').forEach(function (w) {
      if (!w) return;
      if (/^\d+$/.test(w)) {
        var forms = T.numberWords(w), best = forms[0], bestN = -Infinity;
        forms.forEach(function (f) { var hit = f.filter(function (x) { return want[x]; }).length, n = hit - 0.1 * (f.length - hit); if (n > bestN) { bestN = n; best = f; } });
        if (best) { best.forEach(function (x) { out.push({ w: x, num: true }); }); return; }
      }
      out.push({ w: w.replace(/'/g, ''), raw: w });
    });
    return out;
  };

  // ---- the lexicon of known words (a typo that is itself a known word is a different word, not a slip)
  var lex = null, lexSrc = null;
  function addWords(set, x) {
    if (!x) return;
    if (typeof x === 'string') { T.norm(x).split(' ').forEach(function (w) { if (w) set[w.replace(/'/g, '')] = 1; }); return; }
    if (Array.isArray(x)) { x.forEach(function (y) { addWords(set, y); }); return; }
    if (typeof x === 'object') ['text', 'words', 'word', 'w', 'key', 'answer', 'options', 'q'].forEach(function (k) { if (x[k] != null) addWords(set, x[k]); });
  }
  T.lexicon = function () {
    var D = ES.data || {}, src = [D.vocab, D.phon, D.manifest && D.manifest.clips];
    if (lex && lexSrc && lexSrc[0] === src[0] && lexSrc[1] === src[1] && lexSrc[2] === src[2]) return lex;
    var set = {};
    var V = D.vocab || {};
    Object.keys(V).forEach(function (k) {
      var v = V[k];
      if (Array.isArray(v)) addWords(set, v);
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (kk) { addWords(set, v[kk]); if (k === 'rhymes' || k === 'neighbours' || k === 'repairNeighbours') addWords(set, kk); });
    });
    var man = D.manifest && D.manifest.clips;
    if (man) Object.keys(man).forEach(function (id) { var c = man[id]; if (c && typeof c.text === 'string' && c.kind !== 'story') addWords(set, c.text); });
    var P = D.phon;
    if (P) {
      [P.real, P.words].forEach(function (x) { if (Array.isArray(x)) addWords(set, x); else if (x && typeof x === 'object') Object.keys(x).forEach(function (w) { set[T.norm(w).replace(/'/g, '')] = 1; }); });
      [P.hom, P.homo, P.pron, P.forms].forEach(function (m) { if (m && typeof m === 'object' && !Array.isArray(m)) Object.keys(m).forEach(function (w) { set[T.norm(w).replace(/'/g, '')] = 1; addWords(set, m[w]); }); });
    }
    ONES.concat(TENS, Object.keys(HOMO_OF), ['hundred', 'thousand', 'million', 'billion']).forEach(function (w) { if (w) set[w.replace(/'/g, '')] = 1; });
    lex = set; lexSrc = src;
    return lex;
  };

  /** Damerau–Levenshtein distance (adjacent swaps count 1), stopping early above max. */
  T.dist = function (a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      var rowMin = Infinity;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        if (d[i][j] < rowMin) rowMin = d[i][j];
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  };
  /** Edits a non-word slip may have: data/phon.js's rule when it ships (typo {len, max}: up to len[0] letters max[0],
      up to len[1] max[1], longer max[2]), else 1 for 4–6 letters and 2 for longer; words of 1–3 letters must be exact. */
  T.allowed = function (key) {
    var n = key.length, P = ES.data && ES.data.phon && ES.data.phon.typo;
    if (n <= 3) return 0;
    if (P && Array.isArray(P.len) && Array.isArray(P.max) && P.len.length >= 2 && P.max.length >= 3) return n <= P.len[0] ? P.max[0] : n <= P.len[1] ? P.max[1] : P.max[2];
    return n <= 6 ? 1 : 2;
  };
  /** Homophones of a keyword: the built-in groups, and data/phon.js's when it ships (hom or homo: word → spellings). */
  function homOf(key) {
    var g = HOMO_OF[key] || [], P = ES.data && ES.data.phon, m = P && (P.hom || P.homo);
    return m && Array.isArray(m[key]) ? g.concat(m[key].map(function (w) { return String(w).toLowerCase(); })) : g;
  }
  function stem(w) { return w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /(s|x|z|ch|sh)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }

  /** How a typed token matches a keyword: 'exact' | 'number' | 'plural' | 'homophone' | 'typo' | null (with the
      rank used to give each token to its best keyword first). */
  function how(tok, key, known) {
    if (tok.w === key) return tok.num ? ['number', 1] : ['exact', 0];
    if (ORD[tok.w] === key || ORD[key] === tok.w) return ['number', 1];
    if (stem(tok.w) === stem(key)) return ['plural', 2];
    var g = homOf(key);
    if (g.length && (g.indexOf(tok.w) >= 0 || g.indexOf(tok.raw) >= 0)) return ['homophone', 3];
    var max = T.allowed(key);
    if (max && !tok.num && !known[tok.w] && T.dist(tok.w, key, max) <= max) return ['typo', 4];
    return null;
  }
  /** The fallback scorer: [{key, ok, kind, typed}] plus k (keywords caught) and n. */
  T.local = function (text, keys) {
    var toks = T.tokens(text, keys), known = T.lexicon(), used = toks.map(function () { return false; });
    var res = keys.map(function (k) { return { key: String(k).toLowerCase().replace(/'/g, ''), ok: false, kind: toks.length ? 'wrong' : 'missing', typed: null }; });
    var cand = [];
    res.forEach(function (r, ki) { toks.forEach(function (t, ti) { var h = how(t, r.key, known); if (h) cand.push([h[1], ki, ti, h[0]]); }); });
    cand.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; });
    cand.forEach(function (c) {
      var r = res[c[1]];
      if (r.ok || used[c[2]]) return;
      r.ok = true; r.kind = c[3]; r.typed = toks[c[2]].w; used[c[2]] = true;
    });
    return { items: res, k: res.filter(function (r) { return r.ok; }).length, n: res.length, scorer: 'lab' };
  };

  /** Score with the engine's scorer when it exists and answers in the expected shape; else the fallback. The
      engine's sentence form is ES.engine.typed.scoreLine(line, slots, {sentence}) (js/engine/typed.js: one typed word
      per keyword, strict matches first, and a line read only a few content words past the sentence's length, so a
      list of guesses gains nothing). */
  T.scoreKeys = function (text, keys, ctx) {
    var S = ES.engine && ES.engine.score, ET = ES.engine && ES.engine.typed, s = String(text == null ? '' : text);
    keys = (keys || []).map(String);
    try {
      if (ET && typeof ET.scoreLine === 'function') {
        var line = ET.scoreLine(s, keys.map(function (k) { return { answer: k }; }), { sentence: ctx && ctx.words ? ctx.words.join(' ') : undefined });
        if (Array.isArray(line) && line.length === keys.length && line.every(function (x) { return x && typeof x.correct === 'boolean'; })) return fromEngine(keys, line);
      }
      if (S && typeof S.typedKeys === 'function') {
        var a = S.typedKeys(s, keys.slice(), ctx || {});
        if (Array.isArray(a) && a.length === keys.length && a.every(function (x) { return x && typeof x.correct === 'boolean'; })) return fromEngine(keys, a);
      } else if (S && typeof S.typed === 'function') {
        var per = keys.map(function (k) { return S.typed(s, { answer: k, words: (ctx && ctx.words) || null, keys: keys }); });
        if (per.every(function (x) { return x && typeof x.correct === 'boolean'; })) return oneToOne(s, keys, per);
      }
    } catch (e) { /* the fallback below */ }
    return T.local(s, keys);
  };
  function fromEngine(keys, a) {
    var items = keys.map(function (k, i) { return { key: k, ok: !!a[i].correct, kind: a[i].kind || (a[i].correct ? 'exact' : 'wrong'), typed: a[i].matched == null ? null : String(a[i].matched) }; });
    return { items: items, k: items.filter(function (r) { return r.ok; }).length, n: items.length, scorer: 'engine' };
  }
  /** Per-keyword answers from the engine: a typed word claimed by more keywords than it was typed is kept for the first. */
  function oneToOne(text, keys, per) {
    var out = fromEngine(keys, per), count = {};
    T.tokens(text).forEach(function (t) { count[t.w] = (count[t.w] || 0) + 1; });
    out.items.forEach(function (r) {
      if (!r.ok || r.typed == null) return;
      var w = T.norm(r.typed).replace(/'/g, '');
      if (count[w] === undefined) return;   // the engine matched a form we cannot see (e.g. a number): trust it
      if (count[w] > 0) count[w]--; else { r.ok = false; r.kind = 'wrong'; }
    });
    out.k = out.items.filter(function (r) { return r.ok; }).length;
    return out;
  }
  T.HOMOPHONES = HOMO;
})(typeof window !== 'undefined' ? window : globalThis);
