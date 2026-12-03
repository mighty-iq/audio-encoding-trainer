/* Earshot engine — typed answers (PLAN-v1.1 A4; CONTRACTS-v1.1 §8; docs/research/v1.1/R9 §2.2). Per keyword, in
   any order, as automatic scorers of listener transcripts do (Bosker 2021: fuzzy matching tracked human scores at
   r ≈ 0.92; Autoscore: word by word in any order, plural and singular forms accepted): a non-word typo within an edit
   distance scaled to the word's length counts, a different real word is wrong ("waiter" for "water"), homophones,
   number words and digits count, plurals and singulars count.
   typed(answer, slot, opts) → {correct, matched, kind: 'exact'|'typo'|'homophone'|'number'|'wrong'|'other-real-word',
     used: [token indices]}: `answer` is what the player typed (a line), `slot` a question slot ({answer, options?}).
   scoreLine(line, slots) → one result per slot, every typed token used for one keyword at most (order free).
   Real words come from the stimulus vocabulary (data/vocab.js: every text, answer and option) and, when the build
   ships it, ES.data.phon (data/phon.js: real words near the answers, homophones, phoneme neighbours, from CMUdict). A typed line is
   read up to a few content words more than the sentence holds (capOf), so typing a list of guesses gains nothing. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
    'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  var NUMV = {}; ONES.forEach(function (w, i) { NUMV[w] = i; }); TENS.forEach(function (w, i) { if (w) NUMV[w] = 10 * i; });
  NUMV.oh = 0; NUMV.hundred = 100;
  // words that carry no content in an answer (articles, quantity words, a few prepositions)
  var STOP = {}; 'the a an some of your my our his her their this that to at in on by for with and o\'clock'.split(' ').forEach(function (w) { STOP[w] = 1; });
  // function words, which never count toward how much of a line is read (capOf)
  var FUNC = {}; Object.keys(STOP).concat(('i me you he she it we they him her us them is are was were be been am not no so but as from up down out into over ' +
    'then than there here who what which when where how will would can could should may might must do does did has have had just very').split(' ')).forEach(function (w) { FUNC[w] = 1; });
  // one spelling for words spelt two ways (British and American, and a few informal spellings players type)
  var SPELL = { colour: 'color', grey: 'gray', jewellery: 'jewelry', theatre: 'theater', centre: 'center', tyre: 'tire', cheque: 'check', aluminium: 'aluminum',
    pyjamas: 'pajamas', programme: 'program', favourite: 'favorite', neighbour: 'neighbor', harbour: 'harbor', mould: 'mold', plough: 'plow', ok: 'okay',
    nite: 'night', tonite: 'tonight', thru: 'through', lite: 'light', doughnut: 'donut', catalogue: 'catalog', organise: 'organize', realise: 'realize' };

  function numWords(n) {
    if (!(n >= 0) || n > 9999 || n !== Math.floor(n)) return null;
    if (n < 20) return [ONES[n]];
    if (n < 100) return n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[n / 10]];
    if (n < 1000) { var h = [ONES[Math.floor(n / 100)], 'hundred'], r = n % 100; return r ? h.concat(numWords(r)) : h; }
    var th = [].concat(numWords(Math.floor(n / 1000)), ['thousand']), r2 = n % 1000;
    return r2 ? th.concat(numWords(r2)) : th;
  }
  /** Lower case, punctuation out, hyphens and slashes as spaces, digits as number words ("24" → twenty four; "11:30" →
      eleven thirty; "7:05" → seven oh five), British spellings as American, ordinal suffixes dropped ("3rd" → three). */
  function tokens(text) {
    var t = String(text === undefined || text === null ? '' : text).toLowerCase().replace(/[’`]/g, "'");
    t = t.replace(/(\d+)[:.](\d\d)\b/g, function (m, h, mm) { return ' ' + h + ' ' + (mm === '00' ? "o'clock" : mm.charAt(0) === '0' ? 'oh ' + (+mm) : (+mm)) + ' '; });
    t = t.replace(/(\d+)(st|nd|rd|th)\b/g, '$1');
    t = t.replace(/[-/]/g, ' ').replace(/[^a-z0-9' ]+/g, ' ');
    var out = [];
    out.digits = /\d/.test(t); out.raw = t;
    t.split(/\s+/).forEach(function (w) {
      if (!w) return;
      if (w !== "o'clock") w = w.replace(/^'+|'+$/g, '').replace(/'s$/, '');
      if (!w) return;
      if (/^\d+$/.test(w)) { var nw = numWords(+w); if (nw) { out.push.apply(out, nw); return; } }
      var jm = w.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(one|two|three|four|five|six|seven|eight|nine)$/);
      if (jm) { out.push(jm[1], jm[2]); return; }
      out.push(SPELL[w] || w);
    });
    return out;
  }
  // ---- times ("half past six", "6:30", "six thirty", "a quarter to eight", "noon") as minutes past 12-hour midnight
  // minutes past twelve on a 12-hour clock; noon and midnight are named apart (12:00 alone may be either)
  function timeOf(tok) { var m = minutesOf(tok); return m === null ? null : m.m; }
  function minutesOf(tok) {
    var s = ' ' + tok.join(' ') + ' ';
    var num = function (w) { return NUMV[w] !== undefined ? NUMV[w] : null; };
    if (/ noon | midday /.test(s)) return { m: 0, named: 'noon' };
    if (/ midnight /.test(s)) return { m: 0, named: 'midnight' };
    var r = clock(s, num);
    return r === null ? null : { m: r, named: null };
  }
  function clock(s, num) {
    var m, H = '(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
    if ((m = s.match(new RegExp(' half past ' + H + ' ')))) return (num(m[1]) % 12) * 60 + 30;
    if ((m = s.match(new RegExp(' half ' + H + ' ')))) return (num(m[1]) % 12) * 60 + 30;
    if ((m = s.match(new RegExp(' (?:a )?quarter past ' + H + ' ')))) return (num(m[1]) % 12) * 60 + 15;
    if ((m = s.match(new RegExp(' (?:a )?quarter to ' + H + ' ')))) return ((num(m[1]) + 11) % 12) * 60 + 45;
    if ((m = s.match(new RegExp(' (five|ten|twenty|twenty five) (past|to) ' + H + ' ')))) {
      var mm = m[1] === 'twenty five' ? 25 : num(m[1]); return m[2] === 'past' ? (num(m[3]) % 12) * 60 + mm : ((num(m[3]) + 11) % 12) * 60 + 60 - mm;
    }
    if ((m = s.match(new RegExp(' ' + H + " o'clock ")))) return (num(m[1]) % 12) * 60;
    if ((m = s.match(new RegExp(' ' + H + ' (oh (one|two|three|four|five|six|seven|eight|nine)|(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)|(twenty|thirty|forty|fifty)( (one|two|three|four|five|six|seven|eight|nine))?) ')))) {
      var mins = m[3] ? num(m[3]) : m[4] ? num(m[4]) : num(m[5]) + (m[7] ? num(m[7]) : 0);
      return (num(m[1]) % 12) * 60 + mins;
    }
    return null;
  }
  function isTimeValue(tok) { return minutesOf(tok) !== null; }
  function sameTime(a, b) { return !!a && !!b && a.m === b.m && !(a.named && b.named && a.named !== b.named); }
  // "1130" or "730" typed for a time: hours and minutes without a colon
  function rawTimes(raw) {
    var out = [], re = /(^|[^0-9])(\d{1,2})(\d{2})(?![0-9])/g, x;
    while ((x = re.exec(raw || ''))) { var h = +x[2], mi = +x[3]; if (h >= 1 && h <= 12 && mi < 60) out.push({ m: (h % 12) * 60 + mi, named: null }); }
    return out;
  }

  // ---- edit distance (Damerau: an adjacent swap counts as one edit)
  function dist(a, b) {
    var n = a.length, m = b.length, d = [], i, j;
    for (i = 0; i <= n; i++) { d[i] = [i]; }
    for (j = 0; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      var c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  }
  /** Typos allowed for a word of length L: none up to 3 letters (but one swap of neighbours), 1 up to 5, 2 up to 8, 3 above. */
  function allowed(L) { return L <= 3 ? 0 : L <= 5 ? 1 : L <= 8 ? 2 : 3; }
  function isSwap(a, b) {
    if (a.length !== b.length || a.length < 3) return false;
    var diff = []; for (var i = 0; i < a.length; i++) if (a.charAt(i) !== b.charAt(i)) diff.push(i);
    return diff.length === 2 && diff[1] === diff[0] + 1 && a.charAt(diff[0]) === b.charAt(diff[1]) && a.charAt(diff[1]) === b.charAt(diff[0]);
  }

  // ---- the lexicon: real words (vocabulary texts and options, ES.data.lexicon), homophones
  var LEX = null;
  function addText(set, t) { tokens(t).forEach(function (w) { if (/^[a-z']+$/.test(w)) set[w] = 1; }); }
  function walk(set, x, depth) {
    if (depth > 6 || x === null || x === undefined) return;
    if (typeof x === 'string') { addText(set, x); return; }
    if (Array.isArray(x)) { x.forEach(function (y) { walk(set, y, depth + 1); }); return; }
    if (typeof x === 'object') Object.keys(x).forEach(function (k) {
      if (k === 'id' || k === 'voices' || k === 'voice' || k === 'pair' || k === 'keys' || k === 'key' || k === 'lose') return;
      if (k === 'neighbours' || k === 'repairNeighbours' || k === 'rhymes') { addText(set, Object.keys(x[k]).join(' ')); }
      walk(set, x[k], depth + 1);
    });
  }
  function lexicon() {
    var D = ES.data || {}, V = D.vocab || {}, L = D.phon || D.lexicon || null;      // data/phon.js (m6-stimuli; requests 2026-12-03)
    if (LEX && LEX.vocab === V && LEX.lex === L) return LEX;
    var words = {}, homo = {};
    walk(words, V, 0);
    ONES.concat(TENS).forEach(function (w) { if (w) words[w] = 1; });
    'and the a an of to in on at for with is was are were be it you he she we they this that what which who'.split(' ').forEach(function (w) { words[w] = 1; });
    // data/phon.js names its lists `real` (real words near the keys) and `hom` (word → same-sounding spellings); the
    // shape first requested called them `words` and `homo` (requests 2026-12-03 19:17 UTC): either is read
    var real = L && (Array.isArray(L.real) ? L.real : Array.isArray(L.words) ? L.words : null), hom = L && (L.hom || L.homo);
    if (real) real.forEach(function (w) { words[String(w).toLowerCase()] = 1; });
    var C = E.items && E.items.common;
    function link(g) { g.forEach(function (a) { homo[a] = homo[a] || {}; g.forEach(function (b) { if (a !== b) homo[a][b] = 1; }); }); }
    if (C && C.HOMO) C.HOMO.forEach(link);
    if (hom && typeof hom === 'object') Object.keys(hom).forEach(function (w) { link([String(w).toLowerCase()].concat((Array.isArray(hom[w]) ? hom[w] : []).map(function (x) { return String(x).toLowerCase(); }))); });
    LEX = { vocab: V, lex: L, words: words, homo: homo, n: Object.keys(words).length };
    return LEX;
  }
  function isWord(w) { return !!lexicon().words[w]; }
  // names the app uses (call signs, Echo's people, the cast): a name answer is spelt many ways
  function names() {
    var L = lexicon();
    if (L.names) return L.names;
    var D = ES.data || {}, V = D.vocab || {}, out = {};
    (V.names || []).concat((V.echoValues && V.echoValues.name) || []).forEach(function (n) { out[String(n).toLowerCase()] = 1; });
    Object.keys(D.voices || {}).forEach(function (v) { var c = D.voices[v].cast; if (c && c.name) out[String(c.name).toLowerCase()] = 1; });
    return (L.names = out);
  }
  function isName(w) { return !!names()[w]; }
  function homophone(a, b) { var h = lexicon().homo[a]; return !!(h && h[b]); }
  // plural and singular forms of one word (cats/cat, boxes/box, berries/berry, knives/knife)
  function forms(w) {
    var f = [w];
    if (/[^aeiou]y$/.test(w)) f.push(w.slice(0, -1) + 'ies');
    else if (/(s|x|z|ch|sh)$/.test(w)) f.push(w + 'es');
    else f.push(w + 's');
    if (/fe$/.test(w)) f.push(w.slice(0, -2) + 'ves'); else if (/f$/.test(w)) f.push(w.slice(0, -1) + 'ves');
    if (/ies$/.test(w)) f.push(w.slice(0, -3) + 'y');
    if (/(s|x|z|ch|sh)es$/.test(w)) f.push(w.slice(0, -2));
    if (/ves$/.test(w)) { f.push(w.slice(0, -3) + 'f'); f.push(w.slice(0, -3) + 'fe'); }
    if (/[^s]s$/.test(w)) f.push(w.slice(0, -1));
    return f;
  }
  /** How one typed token matches one answer word: {kind} or null. `known` (optional): more real words for this slot
      (the other options' words: a typed option that differs from the answer is never a typo of it). */
  function tokenMatch(t, w, known) {
    if (!t || !w) return null;
    if (t === w) return { kind: 'exact' };
    if (NUMV[w] !== undefined && NUMV[t] !== undefined) return null;        // another number is wrong (seven vs eleven)
    if (forms(w).indexOf(t) >= 0 || forms(t).indexOf(w) >= 0) return { kind: 'exact', form: 'plural' };
    if (homophone(t, w)) return { kind: 'homophone' };
    // a different real word is a mishearing, even one letter away ("boot" for "boat"); for a name only another name the
    // app knows counts as different ("Charley" for "Charlie" is the same name spelt another way)
    if (known && known[t]) return null;
    if (isName(w) ? names()[t] : isWord(t)) return null;
    var L = w.length, d = dist(t, w);
    if (d <= allowed(L) || (L === 3 && isSwap(t, w))) return { kind: 'typo', d: d };
    return null;
  }
  function content(tok) { return tok.filter(function (w) { return !STOP[w]; }); }

  /* One answer (a keyword or a multi-word value) against the typed tokens not used yet. Returns {correct, kind, used,
     matched} where used are token indices. A number answer is one value ("twenty four" = 24): its number words must
     all be there in order; a time is any typed expression of the same time; other words match one by one (any order).
     A multi-word answer counts when every content word is there, or, among the slot's options, when the words typed
     name this option and no other (slot.options; "water" for "three bottles of water"). */
  function matchOne(tok, free, ans, slot) {
    var aTok = tokens(ans), res = { correct: false, kind: 'wrong', used: [], matched: [] };
    if (!aTok.length) return res;
    var known = {};
    ((slot && slot.options) || []).forEach(function (o) { tokens(o).forEach(function (w) { if (aTok.indexOf(w) < 0) known[w] = 1; }); });
    var avail = tok.map(function (t, i) { return free[i] ? t : null; });
    // times
    if (isTimeValue(aTok)) {
      var want = minutesOf(aTok);
      for (var i = 0; i < avail.length; i++) {
        for (var j = Math.min(avail.length, i + 6); j > i; j--) {
          var span = avail.slice(i, j); if (span.some(function (x) { return x === null; })) continue;
          if (sameTime(minutesOf(span), want)) { res.correct = true; res.kind = span.join(' ') === aTok.join(' ') ? 'exact' : 'number'; for (var k = i; k < j; k++) res.used.push(k); res.matched = [span.join(' ')]; return res; }
        }
      }
      if (rawTimes(tok.raw).some(function (x) { return sameTime(x, want); })) { res.correct = true; res.kind = 'number'; res.matched = [tok.raw.trim()]; res.used = avail.map(function (x, q) { return q; }); return res; }
      // "8" for "eight o'clock": the hour alone, when the time is on the hour
      if (!want.named && want.m % 60 === 0) {
        var hw = ONES[(want.m / 60) || 12] || 'twelve';
        for (var hq = 0; hq < avail.length; hq++) if (avail[hq] === hw && !(avail[hq + 1] && NUMV[avail[hq + 1]] !== undefined)) { res.correct = true; res.kind = tok.digits ? 'number' : 'exact'; res.used = [hq]; res.matched = [hw]; return res; }
      }
      res.kind = nearestKind(avail, aTok); return res;
    }
    // numbers: the whole number in a row
    if (aTok.every(function (w) { return NUMV[w] !== undefined; })) {
      for (var a = 0; a + aTok.length <= avail.length; a++) {
        var ok = true; for (var b = 0; b < aTok.length; b++) if (avail[a + b] !== aTok[b]) ok = false;
        // the next typed token may not extend the number (24 is not "twenty")
        if (ok && avail[a + aTok.length] && NUMV[avail[a + aTok.length]] !== undefined && NUMV[avail[a + aTok.length]] < 10 && aTok.length === 1 && NUMV[aTok[0]] >= 20) ok = false;
        if (ok && a > 0 && avail[a - 1] && NUMV[avail[a - 1]] >= 20 && NUMV[avail[a - 1]] % 10 === 0 && NUMV[aTok[0]] < 10) ok = false;
        if (ok) { res.correct = true; res.kind = tok.digits ? 'number' : 'exact'; for (var c = 0; c < aTok.length; c++) res.used.push(a + c); res.matched = [aTok.join(' ')]; return res; }
      }
      // a homophone of a number word ("to", "for", "ate", "won") or a small typo ("sevn") still counts
      if (aTok.length === 1) {
        for (var hp = 0; hp < avail.length; hp++) if (avail[hp] && homophone(avail[hp], aTok[0])) { res.correct = true; res.kind = 'homophone'; res.used = [hp]; res.matched = [avail[hp]]; return res; }
        for (var q = 0; q < avail.length; q++) { var tm0 = avail[q] && NUMV[avail[q]] === undefined ? tokenMatch(avail[q], aTok[0], known) : null; if (tm0 && tm0.kind === 'typo') { res.correct = true; res.kind = 'typo'; res.used = [q]; res.matched = [avail[q]]; return res; } }
      }
      res.kind = nearestKind(avail, aTok); return res;
    }
    var need = content(aTok).length ? content(aTok) : aTok, got = [], kinds = [];
    need.forEach(function (w) {
      var best = null;
      avail.forEach(function (t, i) {
        if (t === null || res.used.indexOf(i) >= 0) return;
        var m = tokenMatch(t, w, known);
        if (m && (!best || rank(m.kind) < rank(best.m.kind))) best = { i: i, m: m };
      });
      if (best) { res.used.push(best.i); got.push(w); kinds.push(best.m.kind); res.matched.push(avail[best.i]); }
    });
    if (got.length === need.length) { res.correct = true; res.kind = kinds.sort(function (x, y) { return rank(y) - rank(x); })[0] || 'exact'; return res; }
    // a multi-word answer named by its own words among the options
    if (need.length > 1 && got.length && slot && Array.isArray(slot.options) && slot.options.length > 1) {
      var others = slot.options.filter(function (o) { return norm(o) !== norm(ans); }).map(function (o) { return content(tokens(o)); });
      var unique = got.filter(function (w) { return !others.some(function (ow) { return ow.indexOf(w) >= 0; }); });
      // a typed word that names another option (one of its words the answer lacks) spoils it: no lists of guesses
      var namesOther = avail.some(function (t, i) {
        return t !== null && res.used.indexOf(i) < 0 && others.some(function (ow) { return ow.some(function (w) { return need.indexOf(w) < 0 && tokenMatch(t, w); }); });
      });
      // and every other typed content word belongs to the answer ("folding table" is not "two folding chairs")
      var stray = avail.some(function (t, i) { return t !== null && res.used.indexOf(i) < 0 && !STOP[t] && !need.some(function (w) { return tokenMatch(t, w, known); }); });
      if (unique.length && !namesOther && !stray) { res.correct = true; res.kind = kinds.sort(function (x, y) { return rank(y) - rank(x); })[0] || 'exact'; res.partial = true; return res; }
    }
    res.kind = got.length ? 'wrong' : nearestKind(avail, need);
    return res;
  }
  function norm(s) { return tokens(s).join(' '); }
  function rank(k) { return { exact: 0, number: 1, homophone: 2, typo: 3 }[k] === undefined ? 9 : { exact: 0, number: 1, homophone: 2, typo: 3 }[k]; }
  // why a wrong answer was wrong: a real word near the answer ('other-real-word') or nothing close ('wrong')
  function nearestKind(avail, need) {
    var real = avail.some(function (t) { return t !== null && isWord(t) && !STOP[t] && need.some(function (w) { return dist(t, w) <= Math.max(2, allowed(w.length)); }); });
    return real ? 'other-real-word' : 'wrong';
  }
  /** One slot against what the player typed: {correct, matched, kind, used}. */
  function typed(answer, slot, opts) {
    var tok = tokens(answer), cap = capOf(tok, [slot], opts), t = tok.slice(0, cap), free = t.map(function () { return true; });
    t.digits = tok.digits; t.raw = tok.raw;
    var r = matchOne(t, free, slot && slot.answer !== undefined ? slot.answer : slot, slot);
    return { correct: r.correct, matched: r.matched.join(' ') || null, kind: r.correct ? r.kind : (t.length ? r.kind : 'wrong'), used: r.used, partial: !!r.partial };
  }
  /* How much of a typed line is read: the tokens up to K content words (articles and the like do not count), K = one
     more than the sentence's content words (the whole sentence can be typed), at least the answers' words + 1 and the
     slots + 2. A list of guesses longer than that is read up to there only (the M4 sim: typing lists gains nothing). */
  function capOf(tok, slots, opts) {
    var words = 0; slots.forEach(function (s) { words += content(tokens(s && s.answer !== undefined ? s.answer : s)).length || 1; });
    var sent = opts && opts.sentence ? content(tokens(opts.sentence)).length : 0, K = Math.max(words + 1, slots.length + 2, sent + 1), n = 0;
    for (var i = 0; i < tok.length; i++) { if (!FUNC[tok[i]]) n++; if (n > K) return i; }
    return tok.length;
  }
  /** Score a typed line against several slots (order free; each token serves one slot). Exact and number matches are
      placed first, then the looser ones. Returns [{correct, matched, kind, used}] in slot order. */
  function scoreLine(line, slots, opts) {
    var tok = tokens(line), cap = capOf(tok, slots, opts), t = tok.slice(0, cap), free = t.map(function () { return true; });
    t.digits = tok.digits; t.raw = tok.raw;
    var out = slots.map(function () { return null; });
    // two passes: strict (exact, number, homophone) first, then typos, so a typo never takes another keyword's word
    [true, false].forEach(function (strict) {
      slots.forEach(function (sl, i) {
        if (out[i] && out[i].correct) return;
        var r = matchOne(t, free, sl.answer, sl);
        if (r.correct && (!strict || r.kind !== 'typo')) { r.used.forEach(function (k) { free[k] = false; }); out[i] = r; }
        else if (!strict) out[i] = r;
      });
    });
    return out.map(function (r) { return { correct: !!(r && r.correct), matched: r && r.matched.length ? r.matched.join(' ') : null, kind: r ? (r.correct ? r.kind : t.length ? r.kind : 'wrong') : 'wrong', used: r ? r.used : [], partial: !!(r && r.partial) }; });
  }

  E.typed = { typed: typed, scoreLine: scoreLine, tokens: tokens, timeOf: timeOf, numWords: numWords, dist: dist, allowed: allowed, lexicon: lexicon, isWord: isWord,
    forms: forms, tokenMatch: tokenMatch, reset: function () { LEX = null; } };
})(typeof window !== 'undefined' ? window : globalThis);
