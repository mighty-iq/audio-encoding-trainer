/* Earshot engine — typed answers (PLAN-v1.1 A4; CONTRACTS-v1.1 §8, ruling R15; docs/research/v1.1/R9 §2.2). Per
   keyword, in any order, as automatic scorers of listener transcripts do (Bosker 2021: fuzzy matching tracked human
   scores at r ≈ 0.92; Autoscore: word by word in any order, plural and singular forms accepted).
   Counted: the keyword, its plural or singular (irregular ones from data/phon.js forms), a homophone, the same number
   or time in any common form ("1945" = "nineteen forty five"; "6:30pm" = "half past six"), a compound joined or split
   ("boathouse" = "boat house"), a contraction with or without its apostrophe or spelt out ("im", "I am"), accents
   folded ("Zoë" = "Zoe"), and a non-word typo within the edit limits data/phon.js used to list the real words near
   each key (≤ 3 letters: an adjacent swap only; ≤ 6: 1 edit; ≤ 9: 2; longer: 3), or a non-word spelt as it sounds
   ("chane", "hunny", "bagg"). A different real word is wrong ("pardon" for "garden"); a name counts in another
   spelling only when it sounds the same or differs by one letter, and never when what was typed is a real word or
   another name.
   R15: one guess per slot. A slot counts only when the line holds no other candidate for it: another option, a word of
   the slot's reachable pool (slot.pool, set by items/common.js), another voice's word (foils 'masker'), another number
   or time in a number or time slot, or a real sound-alike of the keyword. Such a slot is wrong, kind 'hedge', note
   "two answers: pick one". Harmless extras stay free: function words, words of the question and of the sentence that
   was played (the call sign, the rest of the sentence), a repeated word, other details.
   typed(answer, slot, opts) → {correct, matched, kind, used, partial, hedge?, note?}; kind: 'exact' | 'typo' |
     'homophone' | 'number' | 'wrong' | 'other-real-word' | 'hedge'.
   scoreLine(line, slots, opts) → one result per slot; every typed token serves one keyword at most (order free);
     consecutive number keywords of the sentence are read as one number. opts: {sentence, question}.
   Real words come from the stimulus vocabulary (data/vocab.js) and ES.data.phon (data/phon.js, from CMUdict). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var E = ES.engine = ES.engine || {};

  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
    'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  var NUMV = {}; ONES.forEach(function (w, i) { NUMV[w] = i; }); TENS.forEach(function (w, i) { if (w) NUMV[w] = 10 * i; });
  NUMV.nought = 0; NUMV.hundred = 100; NUMV.thousand = 1000; NUMV.dozen = 12;
  var HOURW = ONES.slice(1, 13);
  // words that carry no content in an answer (articles, quantity words, a few prepositions)
  var STOP = {}; 'the a an some of your my our his her their this that to at in on by for with and or o\'clock'.split(' ').forEach(function (w) { STOP[w] = 1; });
  // function words, which never count toward how much of a line is read (capOf) and are never a second guess
  var FUNC = {}; Object.keys(STOP).concat(('i me you he she it we they him her us them is are was were be been am not no so but as from up down out into over ' +
    'then than there here who what which when where how will would can could should may might must do does did has have had just very maybe or ' +
    'think thought probably perhaps either guess sure yes ok okay um uh er hmm like said say says heard hear it\'s i\'m its im pm').split(' ')).forEach(function (w) { FUNC[w] = 1; });
  // one spelling for words spelt two ways (British and American, and a few informal spellings players type)
  var SPELL = { colour: 'color', grey: 'gray', jewellery: 'jewelry', theatre: 'theater', centre: 'center', tyre: 'tire', cheque: 'check', aluminium: 'aluminum',
    pyjamas: 'pajamas', programme: 'program', favourite: 'favorite', neighbour: 'neighbor', harbour: 'harbor', mould: 'mold', plough: 'plow', ok: 'okay',
    nite: 'night', tonite: 'tonight', thru: 'through', lite: 'light', doughnut: 'donut', catalogue: 'catalog', organise: 'organize', realise: 'realize',
    oclock: 'o\'clock', oclok: 'o\'clock', 'o\'clok': 'o\'clock', midday: 'noon' };
  // common abbreviations of street types and weekdays (Echo's places and days)
  var ABBR = { rd: 'road', ave: 'avenue', av: 'avenue', st: 'street', str: 'street', ln: 'lane', dr: 'drive', sq: 'square', pl: 'place', cres: 'crescent',
    mon: 'monday', tue: 'tuesday', tues: 'tuesday', wed: 'wednesday', weds: 'wednesday', thu: 'thursday', thur: 'thursday', thurs: 'thursday', fri: 'friday',
    sat: 'saturday', sun: 'sunday' };
  // contractions spelt out ("I am" for "I'm")
  var EXPAND = { "can't": ['can not', 'cannot'], "won't": ['will not'], "shan't": ['shall not'] };
  var SUFX = [["n't", 'not'], ["'m", 'am'], ["'re", 'are'], ["'ll", 'will'], ["'ve", 'have'], ["'d", 'would'], ["'d", 'had']];

  function numWords(n) {
    if (!(n >= 0) || n > 9999 || n !== Math.floor(n)) return null;
    if (n < 20) return [ONES[n]];
    if (n < 100) return n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[n / 10]];
    if (n < 1000) { var h = [ONES[Math.floor(n / 100)], 'hundred'], r = n % 100; return r ? h.concat(numWords(r)) : h; }
    var th = [].concat(numWords(Math.floor(n / 1000)), ['thousand']), r2 = n % 1000;
    return r2 ? th.concat(numWords(r2)) : th;
  }

  // ---- tokens: lower case, accents folded, punctuation out (commas, slashes and the like end a number), hyphens as
  // spaces, numerals kept as numerals ("24", "1945"), clock times as one token ("6:30"), am/pm apart ("8pm" → 8 pm),
  // ordinal suffixes dropped ("3rd" → 3), possessive 's dropped, British spellings as American.
  function fold(s) {
    s = String(s === undefined || s === null ? '' : s);
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o');
  }
  function tokens(text) {
    var t = fold(text);
    t = t.replace(/(\d)\s*([ap])\.?\s?m\b\.?/g, '$1 $2m ');                       // 6:30pm, 8 p.m. → 6:30 pm
    t = t.replace(/(\d{1,2})[:.](\d\d)(?!\d)/g, ' $1:$2 ');                         // a clock time stays one token
    t = t.replace(/(\d+)(st|nd|rd|th)\b/g, '$1');
    t = t.replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2');                 // "crane5" → crane 5
    t = t.replace(/[,;|+&!?()[\]{}"]+|\s\/\s|\.(\s|$)/g, ' , ').replace(/[-/]/g, ' ').replace(/[^a-z0-9':, ]+/g, ' ');
    var out = [], brk = false;
    out.digits = /\d/.test(t); out.raw = t.replace(/ , /g, ' '); out.brk = [];
    t.split(/\s+/).forEach(function (w) {
      if (!w) return;
      if (w === ',') { brk = true; return; }
      if (!/^\d{1,2}:\d\d$/.test(w)) w = w.replace(/:/g, '');
      if (w !== "o'clock") w = w.replace(/^'+|'+$/g, '').replace(/'s$/, '');
      if (!w) return;
      var jm = w.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(one|two|three|four|five|six|seven|eight|nine)$/);
      if (jm) { out.push(jm[1], jm[2]); out.brk.push(brk, false); brk = false; return; }
      out.push(SPELL[w] || w); out.brk.push(brk); brk = false;
    });
    return out;
  }
  function content(tok) { return tok.filter(function (w) { return !STOP[w]; }); }
  function norm(s) { return tokens(s).join(' '); }

  // ---- edit distance (Damerau: an adjacent swap counts as one edit)
  function dist(a, b) {
    var n = a.length, m = b.length, d = [], i, j;
    if (Math.abs(n - m) > 4) return Math.abs(n - m);
    for (i = 0; i <= n; i++) { d[i] = [i]; }
    for (j = 0; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      var c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  }
  /** Typos allowed for a word of length L: the limits data/phon.js used to list the real words near each key (its
      `typo` field: 1 edit up to 6 letters, 2 up to 9, else 3), so a real word inside the allowance is always known;
      none for ≤ 3 letters except one swap of neighbours (RV11-science M2). */
  function allowed(L) {
    var P = ES.data && ES.data.phon, T = P && P.typo && Array.isArray(P.typo.len) && Array.isArray(P.typo.max) ? P.typo : { len: [6, 9], max: [1, 2, 3] };
    if (L <= 3) return 0;
    return L <= T.len[0] ? T.max[0] : L <= T.len[1] ? T.max[1] : T.max[2];
  }
  function isSwap(a, b) {
    if (a.length !== b.length || a.length < 3) return false;
    var diff = []; for (var i = 0; i < a.length; i++) if (a.charAt(i) !== b.charAt(i)) diff.push(i);
    return diff.length === 2 && diff[1] === diff[0] + 1 && a.charAt(diff[0]) === b.charAt(diff[1]) && a.charAt(diff[1]) === b.charAt(diff[0]);
  }
  /* A rough sound code (consonants as heard, vowels left out except a leading one): two spellings of one word share it
     ("chain"/"chane", "honey"/"hunny", "cough"/"coff", "spare"/"spair"). Voicing stays apart (bag ≠ back). Used only for
     typed non-words (RV11-science L2). */
  function sound(w) {
    var s = fold(w).replace(/[^a-z]/g, '');
    if (!s) return '';
    s = s.replace(/^[kgp]n/, 'n').replace(/^wr/, 'r').replace(/^ps/, 's').replace(/^wh/, 'w').replace(/^x/, 's');
    s = s.replace(/([cnrt])ough$/, '$1of').replace(/augh$/, 'af').replace(/^gh/, 'g').replace(/gh(?![aeiouy])/g, '').replace(/mb$/, 'm').replace(/gn$/, 'n');
    s = s.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/sch/g, 'sk').replace(/tch/g, 'ch').replace(/dge/g, 'je').replace(/dg/g, 'j');
    s = s.replace(/ch/g, 'X').replace(/sh/g, 'X').replace(/[ts]i(?=[oa])/g, 'X').replace(/th/g, '0');
    s = s.replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/(.)z/g, '$1s');
    s = s.replace(/([aeiouy])w(?![aeiouy])/g, '$1').replace(/(.)h(?![aeiouy])/g, '$1');
    var lead = /^[aeiou]/.test(s) ? s.charAt(0).toUpperCase() : /^y/.test(s) ? 'Y' : '';
    return lead + (lead ? s.slice(1) : s).replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
  }
  function vowels(w) { return w.replace(/[^aeiouy]/g, '').replace(/(.)\1+/g, '$1'); }
  // vowel spellings → the rough sounds each can spell (a spelling may differ, the sound may not: "cheer" ≠ "chair")
  var VCLS = { a: 'AE EI AH ER', ai: 'EI ER', ay: 'EI', ei: 'EI IY', ey: 'EI IY', e: 'EH IY ER AH', ee: 'IY', ea: 'IY EH EI', ie: 'IY AY', i: 'IH AY IY',
    y: 'IY AY IH', o: 'AA OW AH UW', oa: 'OW', oe: 'OW', ow: 'OW AW', ou: 'AW AH UW OW', oo: 'UW UH', ew: 'UW', ue: 'UW', ui: 'UW IH', u: 'AH UW UH',
    au: 'AO', aw: 'AO', oi: 'OY', oy: 'OY', ia: 'IY AH', io: 'IY AH', eau: 'OW', ae: 'EI IY', eu: 'UW', uy: 'AY', ye: 'AY' };
  var LONG = { a: 'EI', e: 'IY', i: 'AY', o: 'OW', u: 'UW', y: 'AY' }, SHORT = { a: 'AE', e: 'EH', i: 'IH', o: 'AA AH', u: 'AH UH' };
  function vgroups(w) {
    var s = w.replace(/^y/, '').replace(/w(?=[^aeiouy]|$)/g, function (m, i) { return i > 0 && /[aeo]/.test(w.charAt(i - 1)) ? 'w' : ''; });
    var g = s.match(/[aeiouyw]+/g) || [], silent = /[^aeiouy][e]$/.test(s) && g.length > 1;
    if (silent) g.pop();
    var at = 0;
    return g.map(function (x, i) {
      var c = VCLS[x] || VCLS[x.replace(/w$/, '')] || VCLS[x.charAt(0)] || '';
      at = s.indexOf(x, at); var after = s.slice(at + x.length); at += x.length;
      if (silent && i === g.length - 1 && x.length === 1 && LONG[x]) c = LONG[x] + ' ' + c;
      // one vowel letter before two consonants or a final consonant is short ("hat" is never "het")
      else if (x.length === 1 && SHORT[x] && /^[^aeiouyr]([^aeiouy]|$)/.test(after) && !(silent && i === g.length - 1)) c = SHORT[x];
      return c.split(' ');
    });
  }
  function vowelsFit(t, w) {
    var a = vgroups(t), b = vgroups(w);
    return a.length === b.length && a.length > 0 && a.every(function (ca, i) { return ca.some(function (x) { return x && b[i].indexOf(x) >= 0; }); });
  }

  // ---- the lexicon: real words (vocabulary texts and options, data/phon.js), homophones, forms, names
  var LEX = null;
  function addText(set, t) { tokens(t).forEach(function (w) { if (/^[a-z']+$/.test(w)) set[w] = 1; }); }
  function walk(set, x, depth) {
    if (depth > 6 || x === null || x === undefined) return;
    if (typeof x === 'string') { addText(set, x); return; }
    if (Array.isArray(x)) { x.forEach(function (y) { walk(set, y, depth + 1); }); return; }
    if (typeof x === 'object') Object.keys(x).forEach(function (k) {
      if (k === 'id' || k === 'voices' || k === 'voice' || k === 'pair' || k === 'keys' || k === 'key' || k === 'lose' || k === 'clip') return;
      if (k === 'neighbours' || k === 'repairNeighbours' || k === 'rhymes') { addText(set, Object.keys(x[k]).join(' ')); }
      walk(set, x[k], depth + 1);
    });
  }
  function lexicon() {
    var D = ES.data || {}, V = D.vocab || {}, L = D.phon || D.lexicon || null;      // data/phon.js (m6-stimuli; requests 2026-12-03)
    if (LEX && LEX.vocab === V && LEX.lex === L) return LEX;
    var words = {}, homo = {}, forms = {};
    walk(words, V, 0);
    ONES.concat(TENS).forEach(function (w) { if (w) words[w] = 1; });
    Object.keys(FUNC).forEach(function (w) { words[w] = 1; });
    // data/phon.js names its lists `real` (real words near the keys) and `hom` (word → same-sounding spellings); the
    // shape first requested called them `words` and `homo` (requests 2026-12-03 19:17 UTC): either is read
    var real = L && (Array.isArray(L.real) ? L.real : Array.isArray(L.words) ? L.words : null), hom = L && (L.hom || L.homo);
    if (real) real.forEach(function (w) { words[String(w).toLowerCase()] = 1; });
    if (L && L.nb && typeof L.nb === 'object') Object.keys(L.nb).forEach(function (k) { words[k] = 1; (L.nb[k] || []).forEach(function (w) { words[String(w).toLowerCase()] = 1; }); });
    var C = E.items && E.items.common;
    function link(g) { g.forEach(function (a) { homo[a] = homo[a] || {}; g.forEach(function (b) { if (a !== b) homo[a][b] = 1; }); }); }
    if (C && C.HOMO) C.HOMO.forEach(link);
    if (hom && typeof hom === 'object') Object.keys(hom).forEach(function (w) { link([String(w).toLowerCase()].concat((Array.isArray(hom[w]) ? hom[w] : []).map(function (x) { return String(x).toLowerCase(); }))); });
    // irregular and regular forms the build lists (mice/mouse, women/woman, teeth/tooth: RV11-science L5)
    if (L && L.forms && typeof L.forms === 'object') Object.keys(L.forms).forEach(function (w) {
      var g = [String(w).toLowerCase()].concat((Array.isArray(L.forms[w]) ? L.forms[w] : []).map(function (x) { return String(x).toLowerCase(); }));
      g.forEach(function (a) { forms[a] = forms[a] || {}; g.forEach(function (b) { if (a !== b) forms[a][b] = 1; }); });
    });
    LEX = { vocab: V, lex: L, words: words, homo: homo, forms: forms, nb: (L && L.nb) || {}, n: Object.keys(words).length };
    return LEX;
  }
  function isWord(w) { return !!lexicon().words[w]; }
  // names the app uses (call signs, Echo's people, the cast): a name answer is spelt many ways
  function names() {
    var L = lexicon();
    if (L.names) return L.names;
    var D = ES.data || {}, V = D.vocab || {}, out = {};
    (V.names || []).concat((V.echoValues && V.echoValues.name) || []).forEach(function (n) { out[fold(n)] = 1; });
    Object.keys(D.voices || {}).forEach(function (v) { var c = D.voices[v].cast; if (c && c.name) out[fold(c.name)] = 1; });
    return (L.names = out);
  }
  function isName(w) { return !!names()[w]; }
  function homophone(a, b) { var h = lexicon().homo[a]; return !!(h && h[b]); }
  // plural and singular forms of one word (cats/cat, boxes/box, berries/berry, knives/knife; irregular ones from phon.js)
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
    var lf = lexicon().forms[w]; if (lf) Object.keys(lf).forEach(function (x) { f.push(x); });
    return f;
  }
  function sameForm(t, w) { return forms(w).indexOf(t) >= 0 || forms(t).indexOf(w) >= 0; }
  function noApos(w) { return w.replace(/'/g, ''); }

  /** How one typed token matches one answer word: {kind} or null. `known` (optional): more real words for this slot
      (the other options' and the pool's words: a typed option that differs from the answer is never a typo of it). */
  function tokenMatch(t, w, known) {
    if (!t || !w) return null;
    if (t === w) return { kind: 'exact' };
    if (NUMV[w] !== undefined && NUMV[t] !== undefined) return null;        // another number is wrong (seven vs eleven)
    if (noApos(t) === noApos(w) && (t.indexOf("'") >= 0 || w.indexOf("'") >= 0)) return { kind: 'exact', form: 'apostrophe' };
    if (sameForm(t, w)) return { kind: 'exact', form: 'plural' };
    if (ABBR[t] === w) return { kind: 'exact', form: 'abbreviation' };
    if (homophone(t, w)) return { kind: 'homophone' };
    if (NUMV[w] !== undefined && /^\d+$/.test(t) && +t === NUMV[w]) return { kind: 'number' };        // "3 bottles"
    if (/\d/.test(t) || /\d/.test(w)) return null;
    // a different real word is a mishearing, even one letter away ("boot" for "boat"); a name in another spelling counts
    // only when it is no real word and no other name the app knows (RV11-science L3: "rose" is not "Rosa")
    if (known && known[t]) return null;
    var nm = isName(w);
    if (isWord(t) || (nm && isName(t))) return null;
    var L = w.length, d = dist(t, w);
    if (nm) {
      if ((d <= 1 && t.charAt(0) === w.charAt(0) && L >= 3) || (L <= 3 && isSwap(t, w))) return { kind: 'typo', d: d };
      return soundOk(t, w, d, true) ? { kind: 'typo', d: d, sound: true } : null;
    }
    if (d <= allowed(L) || (L <= 3 && isSwap(t, w))) return { kind: 'typo', d: d };
    if (vowelsDropped(t, w)) return { kind: 'typo', d: d };
    return soundOk(t, w, d) ? { kind: 'typo', d: d, sound: true } : null;
  }
  // texting style: up to two vowels left out after the first letter, at least four letters kept ("mndy" for Monday)
  function vowelsDropped(t, w) {
    if (t.length < 4 || t.charAt(0) !== w.charAt(0) || w.length - t.length > 2 || w.length <= t.length) return false;
    var i = 1, j = 1;
    for (; j < w.length; j++) { if (t.charAt(i) === w.charAt(j)) { i++; continue; } if (!/[aeiou]/.test(w.charAt(j))) return false; }
    return i === t.length;
  }
  // a non-word spelt as the word sounds: the same sound code, a few edits more than a plain typo (3-letter words: the
  // same vowels, as in a doubled letter or a silent e: "bagg", "jugg")
  function soundOk(t, w, d, name) {
    var L = w.length;
    if (L < 3 || t.length < 3) return false;
    var a = sound(t), b = sound(w);
    if (!a || a !== b || (a.length < 2 && L > 3)) return false;
    if (!vowelsFit(t, w)) return false;
    if (L <= 3) return d <= 2;
    // a name keeps its first vowel ("Jamey" for Jamie, never "Donna" for Dana)
    if (name && ((t.match(/[aeiouy]+/) || [''])[0] !== (w.match(/[aeiouy]+/) || [''])[0])) return false;
    return d <= allowed(L) + (L >= 5 ? 2 : 1);
  }
  function rank(k) { var r = { exact: 0, number: 1, homophone: 2, typo: 3 }[k]; return r === undefined ? 9 : r; }

  // ---- numbers: a run of number tokens read as one value ("twenty four" = 24, "1945" = "nineteen forty five")
  function numInfo(t) {
    if (/^\d+$/.test(t)) return { v: +t, k: 'num' };
    var v = NUMV[t];
    if (v === undefined) return null;
    if (t === 'hundred') return { v: 100, k: 'h' };
    if (t === 'thousand') return { v: 1000, k: 'th' };
    if (t === 'dozen') return { v: 12, k: 'teen' };
    return { v: v, k: v < 10 ? 'one' : v < 20 ? 'teen' : 'ten' };
  }
  // a number word typed with a typo ("fourty", "ninteen"): read as the number when it is no real word
  function numTok(t) {
    var x = numInfo(t);
    if (x || !t || /\d/.test(t) || isWord(t) || t.length < 3) return x;
    var best = null;
    Object.keys(NUMV).forEach(function (w) { if (w === 'dozen' || w === 'nought') return; var d = dist(t, w); if (d <= allowed(w.length) && (!best || d < best.d)) best = { w: w, d: d }; });
    return best ? numInfo(best.w) : null;
  }
  function under100(a, p) {
    var x = a[p]; if (!x) return null;
    if (x.k === 'teen') return { v: x.v, p: p + 1 };
    if (x.k === 'ten') { var y = a[p + 1]; return y && y.k === 'one' && y.v > 0 ? { v: x.v + y.v, p: p + 2 } : { v: x.v, p: p + 1 }; }
    if (x.k === 'one') return { v: x.v, p: p + 1 };
    if (x.k === 'num' && x.v < 100) return { v: x.v, p: p + 1 };
    return null;
  }
  function under1000(a, p) {
    var x = a[p], q = p, h = null;
    if (x && ((x.k === 'one' && x.v > 0) || (x.k === 'num' && x.v > 0 && x.v < 10) || x.k === 'art') && a[p + 1] && a[p + 1].k === 'h') { h = (x.k === 'art' ? 1 : x.v) * 100; q = p + 2; }
    if (h === null) return under100(a, p);
    if (a[q] && a[q].k === 'and') q++;
    var r = under100(a, q);
    return r ? { v: h + r.v, p: r.p } : { v: h, p: a[q - 1] && a[q - 1].k === 'and' ? q - 1 : q };
  }
  function cardAt(a, p) {
    var x = under1000(a, p);
    if (!x && a[p] && a[p].k === 'art' && a[p + 1] && a[p + 1].k === 'th') x = { v: 1, p: p + 1 };
    if (x && a[x.p] && a[x.p].k === 'th') {
      var q = x.p + 1; if (a[q] && a[q].k === 'and') q++;
      var y = under1000(a, q);
      return y ? { v: x.v * 1000 + y.v, p: y.p } : { v: x.v * 1000, p: a[q - 1] && a[q - 1].k === 'and' ? q - 1 : q };
    }
    if (!x && a[p] && a[p].k === 'num') return { v: a[p].v, p: p + 1 };
    return x;
  }
  /** One number expression (number infos): {card, year, groups: [{i, j, v}]}: card = the whole as one cardinal
      ("one thousand nine hundred and forty five"), year = two pairs ("nineteen forty five", "nineteen oh five"),
      groups = the cardinals read left to right ("six five" → 6, 5). */
  function readNum(a) {
    var c = cardAt(a, 0), card = c && c.p === a.length ? c.v : null, year = null, A = under100(a, 0);
    // two pairs: words ("nineteen forty five", "nineteen oh five", "nineteen hundred") or two numerals ("19 45")
    if (A && A.v >= 10 && A.p < a.length) {
      var q = A.p, B = null;
      if (a[0].k === 'num') { if (a.length === 2 && a[1].k === 'num' && a[1].v < 100 && a[0].v < 100) B = a[1].v; }
      else if (a[q].k === 'oh' && a[q + 1] && a[q + 1].k === 'one' && q + 2 === a.length) B = a[q + 1].v;
      else if (a[q].k === 'h' && q + 1 === a.length) B = 0;
      else if (a[q].k === 'teen' || a[q].k === 'ten') { var r = under100(a, q); if (r && r.p === a.length) B = r.v; }
      if (B !== null) year = A.v * 100 + B;
    }
    var groups = [], p = 0;
    while (p < a.length) { var g = cardAt(a, p); if (!g || g.p <= p) { p++; continue; } groups.push({ i: p, j: g.p, v: g.v }); p = g.p; }
    return { card: card, year: year, groups: groups };
  }
  /** Number spans of a token list: [{i, j, card, year, groups (token indices)}]. 'oh' inside a number, 'and' after
      hundred or thousand, 'a' before hundred or thousand belong to it; a comma or slash ends it. */
  function spans(tok) {
    var out = [], i = 0, inf = tok.map(function (t) { return numTok(t); });
    function part(j, start) {
      var t = tok[j];
      if (j > start && tok.brk && tok.brk[j]) return null;
      if (inf[j]) return inf[j];
      if (t === 'oh' && j > start && inf[j - 1] && j + 1 < tok.length && inf[j + 1] && inf[j + 1].k === 'one') return { v: 0, k: 'oh' };
      if (t === 'and' && j > start && inf[j - 1] && (inf[j - 1].k === 'h' || inf[j - 1].k === 'th') && j + 1 < tok.length && inf[j + 1]) return { k: 'and' };
      if (t === 'a' && j + 1 < tok.length && inf[j + 1] && (inf[j + 1].k === 'h' || inf[j + 1].k === 'th')) return { v: 1, k: 'art' };
      return null;
    }
    while (i < tok.length) {
      if (!part(i, i)) { i++; continue; }
      var j = i, a = [];
      while (j < tok.length) { var x = part(j, i); if (!x) break; a.push(x); j++; }
      var r = readNum(a);
      out.push({ i: i, j: j, card: r.card, year: r.year, groups: r.groups.map(function (g) { return { i: i + g.i, j: i + g.j, v: g.v }; }) });
      i = j;
    }
    return out;
  }
  function numAnswer(aTok) {
    if (!aTok.length || !aTok.every(function (w) { return !!numInfo(w) || w === 'and' || w === 'oh' || w === 'a'; })) return null;
    var s = spans(aTok);
    if (s.length !== 1 || s[0].i !== 0 || s[0].j !== aTok.length) return null;
    var v = s[0].card !== null ? s[0].card : s[0].year;
    return { v: v, year: s[0].year, seq: s[0].groups.map(function (g) { return g.v; }) };
  }

  // ---- times ("half past six", "6:30", "6:30pm", "six thirty", "a quarter to eight", "noon", "18:30") as minutes past
  // twelve on a 12-hour clock; noon and midnight are named apart (12:00 alone may be either)
  var TIMEW = ['half', 'past', 'quarter', 'to', 'after', 'till', 'noon', 'midnight', "o'clock", 'minutes', 'am', 'pm'];
  function timeWord(t) {
    if (TIMEW.indexOf(t) >= 0 || NUMV[t] !== undefined || /^\d/.test(t) || isWord(t) || t.length < 4) return t;
    for (var k = 0; k < TIMEW.length; k++) if (TIMEW[k].length >= 4 && dist(t, TIMEW[k]) <= allowed(TIMEW[k].length)) return TIMEW[k];   // "quater"
    var n = numTok(t); return n && n.k !== 'num' ? numWords(n.v)[0] : t;
  }
  function hourOf(t) {
    if (/^\d{1,2}$/.test(t)) { var h = +t; return h >= 0 && h <= 23 ? h : null; }
    var i = HOURW.indexOf(t); return i >= 0 ? i + 1 : null;
  }
  function minOf(tk, q) {       // minutes after an hour: "thirty", "oh five", "fifteen", "45", "twenty five"
    var a = tk[q], b = tk[q + 1];
    if (a === undefined) return null;
    if (/^\d\d$/.test(a) && +a < 60) return { m: +a, n: 1 };
    if (a === 'oh' && b && NUMV[b] !== undefined && NUMV[b] >= 1 && NUMV[b] <= 9) return { m: NUMV[b], n: 2 };
    var v = NUMV[a];
    if (v === undefined || v < 10 || v >= 60) return null;
    if (v >= 20 && v % 10 === 0 && b && NUMV[b] !== undefined && NUMV[b] >= 1 && NUMV[b] <= 9) return { m: v + NUMV[b], n: 2 };
    return { m: v, n: 1 };
  }
  function relMin(tk, q) {      // "five", "ten", "twenty", "twenty five", "25" before past/to
    var a = tk[q], b = tk[q + 1];
    if (/^\d{1,2}$/.test(a || '') && +a > 0 && +a < 60) return { m: +a, n: 1 };
    var v = NUMV[a];
    if (v === undefined || v < 1 || v >= 60) return null;
    if (v === 20 && b && NUMV[b] >= 1 && NUMV[b] <= 9) return { m: 20 + NUMV[b], n: 2 };
    return { m: v, n: 1 };
  }
  function ampm(tk, j) { return tk[j] === 'am' || tk[j] === 'pm' ? tk[j] : null; }
  function at12(h, mm, ap) {
    var named = null;
    if (ap === 'pm' && h % 12 === 0 && mm === 0) named = 'noon';
    if (ap === 'am' && h % 12 === 0 && mm === 0) named = 'midnight';
    if (h === 0 && mm === 0 && !ap) named = 'midnight';
    return { m: (h % 12) * 60 + mm, named: named };
  }
  /** The time expression that starts at token i: {m, named, j (end), hour (an hour alone)} or null. */
  function timeAt(tk0, i) {
    var tk = tk0.map(timeWord), t = tk[i], r, h, x;
    if (t === undefined) return null;
    if (t === 'noon') return { m: 0, named: 'noon', j: i + 1 };
    if (t === 'midnight') return { m: 0, named: 'midnight', j: i + 1 };
    var cm = /^(\d{1,2}):(\d\d)$/.exec(t);
    if (cm && +cm[1] <= 24 && +cm[2] < 60) { var ap = ampm(tk, i + 1); r = at12(+cm[1] % 24, +cm[2], ap); r.j = i + 1 + (ap ? 1 : 0); return r; }
    var k = i; if (t === 'a' && tk[i + 1] === 'quarter') k = i + 1;
    if (tk[k] === 'quarter' && (tk[k + 1] === 'past' || tk[k + 1] === 'after' || tk[k + 1] === 'to' || tk[k + 1] === 'till') && (h = hourOf(tk[k + 2])) !== null) {
      var past = tk[k + 1] === 'past' || tk[k + 1] === 'after';
      r = { m: past ? (h % 12) * 60 + 15 : ((h + 11) % 12) * 60 + 45, named: null, j: k + 3 }; if (ampm(tk, r.j)) r.j++; return r;
    }
    if (t === 'half' && (tk[i + 1] === 'past' || tk[i + 1] === 'after') && (h = hourOf(tk[i + 2])) !== null) { r = { m: (h % 12) * 60 + 30, named: null, j: i + 3 }; if (ampm(tk, r.j)) r.j++; return r; }
    if (t === 'half' && (h = hourOf(tk[i + 1])) !== null && !/^\d\d$/.test(tk[i + 1] || '')) { r = { m: (h % 12) * 60 + 30, named: null, j: i + 2 }; if (ampm(tk, r.j)) r.j++; return r; }
    if ((x = relMin(tk, i))) {
      var q = i + x.n + (tk[i + x.n] === 'minutes' ? 1 : 0), w = tk[q];
      if ((w === 'past' || w === 'after' || w === 'to' || w === 'till') && (h = hourOf(tk[q + 1])) !== null && x.m < 60) {
        r = { m: w === 'past' || w === 'after' ? (h % 12) * 60 + x.m : ((h + 11) % 12) * 60 + 60 - x.m, named: null, j: q + 2 }; if (ampm(tk, r.j)) r.j++; return r;
      }
    }
    if ((h = hourOf(t)) !== null) {
      if (tk[i + 1] === "o'clock") { r = at12(h, 0, ampm(tk, i + 2)); r.j = i + 2 + (ampm(tk, i + 2) ? 1 : 0); return r; }
      var mm = minOf(tk, i + 1);
      if (mm) { var ap2 = ampm(tk, i + 1 + mm.n); r = at12(h, mm.m, ap2); r.j = i + 1 + mm.n + (ap2 ? 1 : 0); return r; }
      var ap3 = ampm(tk, i + 1);
      if (ap3) { r = at12(h, 0, ap3); r.j = i + 2; r.hour = true; return r; }
      return { m: (h % 12) * 60, named: h === 0 ? 'midnight' : h === 12 ? 'noon' : null, j: i + 1, hour: true, bare: true };
    }
    return null;
  }
  function minutesOf(tok) { for (var i = 0; i < tok.length; i++) { var r = timeAt(tok, i); if (r && !r.bare) return r; } return null; }
  function timeOf(tok) { var m = minutesOf(Array.isArray(tok) ? tok : tokens(tok)); return m === null ? null : m.m; }
  function isTimeAnswer(aTok) { var r = timeAt(aTok, 0); return !!(r && !r.bare && r.j === aTok.length) || (aTok.length === 1 && (aTok[0] === 'noon' || aTok[0] === 'midnight')); }
  function sameTime(a, b) { return !!a && !!b && a.m === b.m && !(a.named && b.named && a.named !== b.named); }
  // "1130" or "730" typed for a time: hours and minutes without a colon
  function rawTime(t) { var x = /^(\d{1,2})(\d\d)$/.exec(t || ''); if (!x) return null; var h = +x[1], mi = +x[2]; return h >= 1 && h <= 12 && mi < 60 ? { m: (h % 12) * 60 + mi, named: null } : null; }

  // ---- pools and options of a slot (R15 candidates; L4 partial answers)
  function valuesOf(arr) {
    if (!Array.isArray(arr)) return [];
    var c = arr.__tv;
    if (c && c.n === arr.length) return c.v;
    var v = arr.map(function (x) { var tk = tokens(x); return { key: tk.join(' '), words: content(tk).length ? content(tk) : tk }; });
    try { Object.defineProperty(arr, '__tv', { value: { n: arr.length, v: v }, configurable: true, writable: true }); } catch (e) { /* frozen */ }
    return v;
  }
  /** The other values a slot could have had (options, then its reachable pool), as content-word lists, without the answer. */
  function otherValues(slot, ansKey) {
    var seen = {}, out = [];
    seen[ansKey] = 1;
    [valuesOf(slot && slot.options), valuesOf(slot && slot.pool)].forEach(function (vs) { vs.forEach(function (v) { if (!seen[v.key]) { seen[v.key] = 1; out.push(v); } }); });
    return out;
  }
  function knownOf(slot, aTok) {
    var known = {};
    otherValues(slot, aTok.join(' ')).forEach(function (v) { v.words.forEach(function (w) { if (aTok.indexOf(w) < 0) known[w] = 1; }); });
    return known;
  }

  /* One answer against the typed tokens not used yet. Returns {correct, kind, used, matched, partial}. A number answer
     is one value ("twenty four" = 24) read from the line's number runs; a time is any typed expression of the same
     time; other words match one by one (any order), a compound joined or split counts; a multi-word answer counts with
     every content word, or with words that name it and no other value of the slot (its pool, else its options). */
  function matchOne(tok, free, ans, slot, sp, harm) {
    var aTok = tokens(ans), res = { correct: false, kind: 'wrong', used: [], matched: [] };
    if (!aTok.length) return res;
    var avail = tok.map(function (t, i) { return free[i] ? t : null; });
    if (isTimeAnswer(aTok)) return matchTime(tok, avail, aTok, res);
    var na = numAnswer(aTok);
    if (na && na.v !== null) return matchNum(tok, avail, aTok, na, res, sp || spans(tok), harm);
    var known = knownOf(slot, aTok);
    var need = content(aTok).length ? content(aTok) : aTok, got = [], kinds = [], miss = [];
    need.forEach(function (w) {
      var m = matchWord(tok, avail, res.used, w, known);
      if (m) { m.i.forEach(function (k) { res.used.push(k); }); got.push(w); kinds.push(m.kind); res.matched.push(m.t); } else miss.push(w);
    });
    // two answer words typed as one ("northgate" for "the north gate")
    if (miss.length >= 2) for (var a = 0; a + 1 < need.length; a++) {
      if (got.indexOf(need[a]) >= 0 || got.indexOf(need[a + 1]) >= 0) continue;
      var joined = need[a] + need[a + 1];
      for (var q = 0; q < avail.length; q++) {
        if (avail[q] === null || res.used.indexOf(q) >= 0) continue;
        var jm = avail[q] === joined ? { kind: 'exact' } : !isWord(avail[q]) && dist(avail[q], joined) <= allowed(joined.length) ? { kind: 'typo' } : null;
        if (jm) { res.used.push(q); got.push(need[a], need[a + 1]); kinds.push(jm.kind, jm.kind); res.matched.push(avail[q]); break; }
      }
    }
    if (got.length === need.length) { res.correct = true; res.kind = worst(kinds); return res; }
    // a multi-word answer named by its own words among the slot's values (RV11-science L4: the whole pool when known)
    var others = otherValues(slot, aTok.join(' ')).map(function (v) { return v.words; });
    if (need.length > 1 && got.length && others.length) {
      var unique = got.filter(function (w) { return !others.some(function (ow) { return ow.indexOf(w) >= 0; }); });
      // every other typed content word belongs to the answer ("folding table" is not "two folding chairs")
      var stray = avail.some(function (t, i) { return t !== null && res.used.indexOf(i) < 0 && !FUNC[t] && !need.some(function (w) { return tokenMatch(t, w, known); }); });
      if (unique.length && !stray) { res.correct = true; res.kind = worst(kinds); res.partial = true; return res; }
    }
    res.kind = got.length ? 'wrong' : nearestKind(avail, need);
    return res;
  }
  function worst(kinds) { return kinds.slice().sort(function (x, y) { return rank(y) - rank(x); })[0] || 'exact'; }
  // the best free token (or two free neighbours typed apart: "tool box" for "toolbox") for one answer word
  function matchWord(tok, avail, used, w, known) {
    var best = null;
    avail.forEach(function (t, i) {
      if (t === null || used.indexOf(i) >= 0) return;
      var m = tokenMatch(t, w, known);
      if (m && (!best || rank(m.kind) < rank(best.kind))) best = { i: [i], kind: m.kind, t: t };
    });
    if (best && best.kind === 'exact') return best;
    for (var i = 0; i + 1 < avail.length; i++) {
      if (avail[i] === null || avail[i + 1] === null || used.indexOf(i) >= 0 || used.indexOf(i + 1) >= 0 || (tok.brk && tok.brk[i + 1])) continue;
      var j = avail[i] + avail[i + 1];
      var m2 = j === w || sameForm(j, w) ? { kind: 'exact' } : !isWord(j) && w.length > 5 && dist(j, w) <= allowed(w.length) ? { kind: 'typo' } : null;
      if (m2 && (!best || rank(m2.kind) < rank(best.kind))) best = { i: [i, i + 1], kind: m2.kind, t: avail[i] + ' ' + avail[i + 1] };
    }
    // a contraction spelt out ("I am" for "I'm", "did not" for "didn't")
    if (!best && w.indexOf("'") > 0) expansions(w).forEach(function (ex) {
      if (best) return;
      var p = ex.split(' ');
      for (var k = 0; k + p.length <= avail.length; k++) {
        var ok = true; for (var z = 0; z < p.length; z++) if (avail[k + z] !== p[z] || used.indexOf(k + z) >= 0) ok = false;
        if (ok) { best = { i: p.map(function (x, z2) { return k + z2; }), kind: 'exact', t: ex }; return; }
      }
    });
    return best;
  }
  function expansions(w) {
    if (EXPAND[w]) return EXPAND[w];
    var out = [];
    SUFX.forEach(function (s) { if (w.length > s[0].length && w.slice(-s[0].length) === s[0]) out.push(w.slice(0, -s[0].length) + ' ' + s[1]); });
    return out;
  }
  function matchTime(tok, avail, aTok, res) {
    var want = timeAt(aTok, 0) || { m: 0, named: aTok[0] };
    for (var i = 0; i < avail.length; i++) {
      if (avail[i] === null) continue;
      var r = timeAt(avail.map(function (x) { return x === null ? '\u0000' : x; }), i), rt = r ? null : rawTime(avail[i]);
      if (rt && sameTime(rt, want)) { res.correct = true; res.kind = 'number'; res.used = [i]; res.matched = [avail[i]]; return res; }
      if (!r) continue;
      // an hour alone ("8" for eight o'clock; "12" for noon or midnight) counts when the time is on the hour
      if (r.bare && !(want.m % 60 === 0 && (avail[i + 1] === null || avail[i + 1] === undefined || NUMV[avail[i + 1]] === undefined))) continue;
      if (sameTime(r, want)) {
        res.correct = true; res.kind = tok.digits ? 'number' : avail.slice(i, r.j).join(' ') === aTok.join(' ') ? 'exact' : 'number';
        for (var k = i; k < r.j; k++) res.used.push(k);
        res.matched = [avail.slice(i, r.j).join(' ')]; return res;
      }
    }
    res.kind = nearestKind(avail, aTok); return res;
  }
  function matchNum(tok, avail, aTok, na, res, sp, harm) {
    function free(i, j) { for (var k = i; k < j; k++) if (avail[k] === null) return false; return true; }
    function take(i, j, kind) { res.correct = true; res.kind = kind; for (var k = i; k < j; k++) res.used.push(k); res.matched = [tok.slice(i, j).join(' ')]; return res; }
    var kind = function (i, j) { return tok.slice(i, j).join(' ') === aTok.join(' ') ? 'exact' : 'number'; };
    for (var s = 0; s < sp.length; s++) {
      var x = sp[s];
      if (!free(x.i, x.j)) continue;
      if (x.card === na.v || (x.year !== null && x.year === na.v) || (na.year !== null && (x.card === na.year || x.year === na.year)) ||
        (na.seq.length > 1 && x.groups.length === na.seq.length && x.groups.every(function (g, k) { return g.v === na.seq[k]; }))) return take(x.i, x.j, kind(x.i, x.j));
    }
    // one number inside a run of several ("6 5": 6), never part of a longer number ("24" is not "four")
    if (na.seq.length === 1) for (var s2 = 0; s2 < sp.length; s2++) {
      var y = sp[s2];
      if (y.card !== null || y.year !== null) continue;
      for (var g = 0; g < y.groups.length; g++) if (y.groups[g].v === na.v && free(y.groups[g].i, y.groups[g].j)) return take(y.groups[g].i, y.groups[g].j, kind(y.groups[g].i, y.groups[g].j));
    }
    // a homophone of a number word ("too", "ate", "won"; not a function word such as "to" or "for")
    if (aTok.length === 1) for (var hp = 0; hp < avail.length; hp++) if (avail[hp] && !(harm && harm[avail[hp]]) && homophone(avail[hp], aTok[0])) { res.correct = true; res.kind = 'homophone'; res.used = [hp]; res.matched = [avail[hp]]; return res; }
    res.kind = nearestKind(avail, aTok); return res;
  }
  // why a wrong answer was wrong: a real word near the answer ('other-real-word') or nothing close ('wrong')
  function nearestKind(avail, need) {
    var real = avail.some(function (t) { return t !== null && isWord(t) && !STOP[t] && need.some(function (w) { return dist(t, w) <= Math.max(2, allowed(w.length)); }); });
    return real ? 'other-real-word' : 'wrong';
  }

  // ---- R15: another candidate for a slot in the same line
  /** Could typed token t be a guess for this slot? 'option' | 'pool' | 'masker' | 'number' | 'soundalike' | null. */
  function candidateKind(t, info) {
    if (!t) return null;
    // B-10 (RV11b-science L1): a function word is a guess only where it is itself one of the slot's values, typed whole
    // ("pan can": `can` is a Crowd word); otherwise it is filler
    if (FUNC[t] || STOP[t]) return valueKind(t, info, false);
    if (info.num) return null;                                         // numbers: by value, below
    var w = info.aWords.length === 1 ? info.aWords[0] : null, best = null;
    if (w && t !== w && !/\d/.test(t) && t.length >= 2 && !sameForm(t, w) && neighbour(t, w)) best = 'soundalike';
    for (var k = 0; k < info.others.length; k++) {
      var v = info.others[k];
      if (v.words.length === 1 && info.aTok.indexOf(v.words[0]) < 0 && (t === v.words[0] || tokenMatch(t, v.words[0], null))) {
        var kd = v.masker ? 'masker' : v.opt ? 'option' : 'pool';
        if (!best || CLAIM[kd] > CLAIM[best]) best = kd;
        if (kd !== 'pool') break;
      }
    }
    return best;
  }
  /** Is t exactly one of the slot's one-word values (not its answer)? 'masker' | 'option' | 'pool' | null; with
      optOnly, the options on screen only. */
  function valueKind(t, info, optOnly) {
    if (info.aTok.indexOf(t) >= 0) return null;
    var best = null;
    for (var k = 0; k < info.others.length; k++) {
      var v = info.others[k];
      if (v.words.length !== 1 || v.words[0] !== t || (optOnly && !v.opt)) continue;
      var kd = v.masker ? 'masker' : v.opt ? 'option' : 'pool';
      if (!best || CLAIM[kd] > CLAIM[best]) best = kd;
    }
    return best;
  }
  /** B-10 (L1): a word typed beside a number slot's answer that is one of its word options ("two midnight" for two). */
  function numOptionKind(t, info) {
    var n = numAnswer([t]);
    if ((n && n.v !== null) || /\d/.test(t) || (info.time && (t === 'noon' || t === 'midnight' || t === 'midday'))) return null;   // times: by value
    for (var k = 0; k < info.others.length; k++) {
      var v = info.others[k];
      if (!v.opt || v.words.length !== 1 || info.aTok.indexOf(v.words[0]) >= 0) continue;
      if (t === v.words[0] || ((!FUNC[t] && !STOP[t]) && tokenMatch(t, v.words[0], null))) return v.masker ? 'masker' : 'option';
    }
    return null;
  }
  // how strongly a typed word belongs to a slot: another voice's word, an option, a sound-alike, then a pool word
  var CLAIM = { masker: 4, option: 3, soundalike: 3, number: 3, pool: 1 };
  /** Is typed word t a phonetic neighbour of keyword w (a rhyme or a near sound beside the answer is a second guess)?
      data/phon.js's neighbours of w; a rhyme (the same letters from the first vowel on, another onset: "pencil",
      "stencil"); a real word within the typo allowance; a word whose sound code differs from w's by one consonant with
      vowels that fit. */
  function neighbour(t, w) {
    var nb = lexicon().nb[w];
    if (nb && nb.indexOf(t) >= 0) return true;
    var rt = t.search(/[aeiouy]/), rw = w.search(/[aeiouy]/);
    if (rt >= 0 && rw >= 0 && w.length - rw >= 2 && t.slice(rt) === w.slice(rw) && t.slice(0, rt) !== w.slice(0, rw)) return true;
    var L = w.length, d = dist(t, w);
    if (isWord(t) && d <= Math.max(1, allowed(L)) && Math.abs(t.length - L) <= 1) return true;
    var a = sound(t), b = sound(w);
    return !!a && !!b && a !== b && Math.min(a.length, b.length) >= 2 && dist(a, b) <= 1 && vowelsFit(t, w) && d <= Math.max(2, allowed(L) + 1);
  }
  // a multi-word value of the slot typed whole beside the answer ("library steps, bus shelter")
  function namedValue(tok, i, info) {
    for (var k = 0; k < info.others.length; k++) {
      var v = info.others[k];
      if (v.words.length < 2 || v.words.indexOf(tok[i]) < 0) continue;
      if (v.words.every(function (w) { return info.aTok.indexOf(w) >= 0 || tok.some(function (t) { return t === w || (t && tokenMatch(t, w, null)); }); }) &&
        info.aTok.indexOf(tok[i]) < 0) return v.masker ? 'masker' : 'pool';
    }
    return null;
  }
  function slotInfo(slot, ans) {
    var aTok = tokens(ans), others = [], key = aTok.join(' '), seen = {}, fo = (slot && slot.foils) || {};
    seen[key] = 1;
    var opts = valuesOf(slot && slot.options), pool = valuesOf(slot && slot.pool);
    opts.forEach(function (v, i) { if (seen[v.key]) return; seen[v.key] = 1; var o = slot.options[i]; others.push({ key: v.key, words: v.words, opt: true, masker: fo[o] === 'masker' }); });
    pool.forEach(function (v) { if (seen[v.key]) return; seen[v.key] = 1; others.push({ key: v.key, words: v.words, opt: false, masker: false }); });
    var na = numAnswer(aTok), time = isTimeAnswer(aTok);
    return { aTok: aTok, aWords: content(aTok).length ? content(aTok) : aTok, others: others, num: !!(na && na.v !== null) || time, time: time, na: na,
      want: time ? (timeAt(aTok, 0) || { m: 0, named: aTok[0] }) : null };
  }
  /** Mark slots that hold a second guess in the line (R15). out: the per-slot results; groups: slot index → shared result. */
  function hedges(tok, slots, out, infos, opts) {
    var used = {}; out.forEach(function (r) { (r.used || []).forEach(function (k) { used[k] = 1; }); });
    var harm = {};
    tokens((opts && opts.sentence) || '').forEach(function (w) { harm[w] = 1; });
    tokens((opts && opts.question) || '').forEach(function (w) { harm[w] = 1; });
    slots.forEach(function (sl) { tokens(sl.label || '').forEach(function (w) { harm[w] = 1; }); });
    var sent = tokens((opts && opts.sentence) || ''), keyW = {};
    infos.forEach(function (f) { f.aWords.forEach(function (w) { keyW[w] = 1; }); });
    // where each right keyword was typed and where it is in the sentence (for the order check below)
    var anchors = [];
    out.forEach(function (r, s) { if (!r.correct || !(r.used || []).length) return; var p = sent.indexOf(infos[s].aWords[0]); if (p >= 0) anchors.push({ u: Math.min.apply(null, r.used), p: p }); });
    function versionOf(t, k) {
      for (var p = 0; p < sent.length; p++) {
        var w = sent[p];
        if (FUNC[w] || keyW[w] || w === t || !(dist(t, w) <= 1 || (lexicon().nb[w] || []).indexOf(t) >= 0)) continue;
        if (anchors.every(function (a) { return (a.u < k) === (a.p < p); })) return true;      // in the sentence's order
      }
      return false;
    }
    var sp = spans(tok), cl = {};                                      // claims: token → [slot indices it is a candidate for]
    function claim(k, s, kind) { (cl[k] = cl[k] || []).push({ s: s, kind: kind }); }
    var isValue = function (t) { return infos.some(function (f) { return !!valueKind(t, f, false); }); };
    var frameWord = function (w) { return !!w && !!harm[w] && !keyW[w]; };
    tok.forEach(function (t, k) {
      if (used[k] || harm[t]) return;
      // function words count only where one is itself a value of a slot (B-10, L1)
      if ((FUNC[t] || STOP[t]) && !isValue(t)) return;
      // a repeat of a keyword (or a typo of it) is harmless
      if (infos.some(function (f) { return f.aWords.some(function (w) { return tokenMatch(t, w, null); }); })) return;
      // the player's version of another word of the sentence ("cold" for its "old") is not a guess for a keyword; a
      // word that is itself a value of a slot is excused so only inside the sentence's own words (typed beside one of
      // them: "still nest to"), never alone beside a keyword ("nest vest", B-10 L1)
      if (isWord(t) && versionOf(t, k) && (!isValue(t) || frameWord(tok[k - 1]) || frameWord(tok[k + 1]))) return;
      infos.forEach(function (f, s) {
        if (f.num) { var ko = numOptionKind(t, f); if (ko) claim(k, s, ko); return; }
        var kd = candidateKind(t, f) || namedValue(tok, k, f);
        if (kd) claim(k, s, kd);
      });
    });
    // numbers and times typed beside a number or time slot's answer
    infos.forEach(function (f, s) {
      if (!f.num) return;
      sp.forEach(function (x) {
        var whole = x.card !== null || x.year !== null ? [{ i: x.i, j: x.j, v: x.card !== null ? x.card : x.year, y: x.year }] : x.groups;
        whole.forEach(function (g) {
          var k; for (k = g.i; k < g.j; k++) if (used[k]) return;
          if (tok.slice(g.i, g.j).every(function (t) { return harm[t]; })) return;
          if (f.time) { var r = timeAt(tok, g.i); if (r && sameTime(r, f.want)) return; }
          else if (g.v === f.na.v || (g.y !== undefined && g.y === f.na.v)) return;
          claim(g.i, s, 'number');
        });
      });
      if (f.time) tok.forEach(function (t, k) {
        if (used[k] || !(t === 'noon' || t === 'midnight' || /^\d{1,2}:\d\d$/.test(t) || rawTime(t))) return;
        var r = timeAt(tok, k) || rawTime(t); if (r && !sameTime(r, f.want)) claim(k, s, 'number');
      });
    });
    // a claim goes to a slot that missed (the token is that slot's try), else to the nearest right slot
    Object.keys(cl).forEach(function (kk) {
      var k = +kk, c = cl[k], wrongOwner = c.some(function (x) { return !out[x.s].correct; });
      if (wrongOwner) return;
      var near = null, nd = Infinity, top = Math.max.apply(null, c.map(function (x) { return CLAIM[x.kind] || 1; }));
      c = c.filter(function (x) { return (CLAIM[x.kind] || 1) === top; });   // the slot it belongs to most, then the nearest
      c.forEach(function (x) { var u = out[x.s].used || [], d = u.length ? Math.min.apply(null, u.map(function (q) { return Math.abs(q - k); })) : 99; if (d < nd) { nd = d; near = [x]; } else if (d === nd) near.push(x); });
      near.forEach(function (x) { var r = out[x.s]; r.hedge = (r.hedge || []).concat([tok[k]]); r.hedgeKind = r.hedgeKind || x.kind; });
    });
    out.forEach(function (r) {
      if (!r.hedge || !r.correct) { delete r.hedge; delete r.hedgeKind; return; }
      r.correct = false; r.kind = 'hedge'; r.note = 'two answers: pick one'; r.partial = false;
    });
  }

  /** One slot against what the player typed: {correct, matched, kind, used, partial, hedge?, note?}. */
  function typed(answer, slot, opts) { return scoreLine(answer, [slot && typeof slot === 'object' ? slot : { answer: slot }], opts)[0]; }
  /* How much of a typed line is read: the tokens up to K content words (articles and the like do not count), K = one
     more than the sentence's content words (the whole sentence can be typed), at least the answers' words + 1 and the
     slots + 2. Second guesses anywhere in the line still count (R15). */
  function capOf(tok, slots, opts) {
    var words = 0; slots.forEach(function (s) { words += content(tokens(s && s.answer !== undefined ? s.answer : s)).length || 1; });
    var sent = opts && opts.sentence ? content(tokens(opts.sentence)).length : 0, K = Math.max(words + 1, slots.length + 2, sent + 1), n = 0;
    for (var i = 0; i < tok.length; i++) { if (!FUNC[tok[i]]) n++; if (n > K) return i; }
    return tok.length;
  }
  // consecutive number keywords of the sentence read as one number ("nineteen forty five", "twenty four": RV11 M3)
  function numberRuns(slots, opts) {
    var out = [], sent = opts && opts.sentence ? tokens(opts.sentence) : null;
    var single = slots.map(function (s) { var a = tokens(s && s.answer !== undefined ? s.answer : s); return a.length === 1 && numInfo(a[0]) && numInfo(a[0]).k !== 'num' ? a[0] : null; });
    for (var i = 0; i < slots.length; i++) {
      if (!single[i]) continue;
      var j = i; while (j + 1 < slots.length && single[j + 1]) j++;
      if (j > i) {
        var words = single.slice(i, j + 1), ok = !sent;
        if (sent) for (var p = 0; p + words.length <= sent.length && !ok; p++) { ok = true; for (var q = 0; q < words.length; q++) if (sent[p + q] !== words[q]) { ok = false; break; } }
        var na = ok ? numAnswer(words) : null;
        if (na && na.v !== null && (na.seq.length < words.length)) out.push({ from: i, to: j, answer: words.join(' ') });
      }
      i = j;
    }
    return out;
  }
  /** Score a typed line against several slots (order free; each token serves one slot). Exact and number matches are
      placed first, then the looser ones; then second guesses (R15). Returns [{correct, matched, kind, used, …}]. */
  function scoreLine(line, slots, opts) {
    var tok = tokens(line), cap = capOf(tok, slots, opts), t = tok.slice(0, cap), free = t.map(function () { return true; });
    t.digits = tok.digits; t.raw = tok.raw; t.brk = (tok.brk || []).slice(0, cap);
    var out = slots.map(function () { return null; }), sp = spans(t), harm = {};
    tokens((opts && opts.sentence) || '').concat(tokens((opts && opts.question) || '')).forEach(function (w) { harm[w] = 1; });
    var runs = numberRuns(slots, opts), inRun = {};
    runs.forEach(function (r) {
      var m = matchOne(t, free, r.answer, {}, sp);
      if (!m.correct) return;
      m.used.forEach(function (k) { free[k] = false; });
      for (var s = r.from; s <= r.to; s++) { inRun[s] = 1; out[s] = { correct: true, kind: m.kind, used: s === r.from ? m.used : [], matched: m.matched, run: [r.from, r.to] }; }
    });
    // two passes: strict (exact, number, homophone) first, then typos, so a typo never takes another keyword's word
    [true, false].forEach(function (strict) {
      slots.forEach(function (sl, i) {
        if (inRun[i] || (out[i] && out[i].correct)) return;
        var r = matchOne(t, free, sl && sl.answer !== undefined ? sl.answer : sl, sl, sp, harm);
        if (r.correct && (!strict || r.kind !== 'typo')) { r.used.forEach(function (k) { free[k] = false; }); out[i] = r; }
        else if (!strict) out[i] = r;
      });
    });
    var infos = slots.map(function (sl) { return slotInfo(sl, sl && sl.answer !== undefined ? sl.answer : sl); });
    // the whole line is searched for second guesses, also past the part that was read
    var all = tok.slice(); all.brk = tok.brk; all.digits = tok.digits;
    out = out.map(function (r) { return r || { correct: false, kind: 'wrong', used: [], matched: [] }; });
    hedges(all, slots, out, infos, opts);
    // a run of number keywords stands or falls together (one value)
    runs.forEach(function (r) { var h = null; for (var s = r.from; s <= r.to; s++) if (out[s] && out[s].kind === 'hedge') h = out[s]; if (h) for (var s2 = r.from; s2 <= r.to; s2++) { out[s2].correct = false; out[s2].kind = 'hedge'; out[s2].note = h.note; out[s2].hedge = h.hedge; } });
    return out.map(function (r) {
      var o = { correct: !!(r && r.correct), matched: r && r.matched && r.matched.length ? r.matched.join(' ') : null, kind: r ? (r.correct ? r.kind : t.length || r.kind === 'hedge' ? r.kind : 'wrong') : 'wrong', used: r ? r.used : [], partial: !!(r && r.partial) };
      if (r && r.kind === 'hedge') { o.hedge = r.hedge; o.note = r.note; o.hedgeKind = r.hedgeKind; }
      return o;
    });
  }

  E.typed = { typed: typed, scoreLine: scoreLine, tokens: tokens, timeOf: timeOf, numWords: numWords, dist: dist, allowed: allowed, lexicon: lexicon, isWord: isWord,
    forms: forms, tokenMatch: tokenMatch, sound: sound, spans: spans, norm: norm, HEDGE: 'two answers: pick one', reset: function () { LEX = null; } };
})(typeof window !== 'undefined' ? window : globalThis);
