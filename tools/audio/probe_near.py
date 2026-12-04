"""Near-matches between training texts and the Lab's probe sentences (fix round 4, RV11b-stimuli S11b-02).

The Lab's probes are the only source of improvement claims (ruling R16), so no training text may hold a probe
sentence or a close variant of one: a trained frame inside a probe would inflate that probe's verdict for trained
players. A training text near-matches a probe sentence when, with words lower-cased and plain endings (-s, -es,
-ed, -ing) taken off:
  (a) they share a run of four words holding at least two content words ("tap in the kitchen"), or
  (b) the training text holds three or more of the probe sentence's keywords, or
  (c) two of its keywords stand within four words of each other in both texts ("painted the fence", "planted
      tulips") and at least one of the two is not among the commoner words of English (wordfreq Zipf < 4.5, so that
      "days passed", "late on Wednesday" or "keep going" alone is no match).
Content words are words outside FUNC and the number words; keywords are the probe's scored words (weekly Two voices,
open-set sentences, the 1.0 Two-voices sentences) or, for a sentence of a story, its content words (rules a and b
only: a long story sentence shares some pair of everyday words with many texts).
Used by content_r14.check() before a render and by validate.py on every staged training clip (an error).
"""
import re

FUNC = set('''a an the and or but nor of to in on at by for with from into onto over under about after before behind
near than as is are was were be been being am do does did done have has had having will would shall can could should
may might must i you he she it we they me him her us them my your his its our their mine yours this that these those
there here not no so then too very just only also all any some each every what when where which who whom whose how why
if up out off again still yet please oh ok okay yes well now'''.split())
NUM = set('''zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen
eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand half quarter past'''.split())
COMMON_ZIPF = 4.5


def words(t):
    return re.findall(r"[a-z0-9']+", str(t).lower())


def stem(w):
    w = w.replace("'", '')
    for suf in ('ies', 'es', 's', 'ed', 'ing'):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            return w[:-len(suf)]
    return w


def content(w):
    return w not in FUNC and w not in NUM


_ZIPF = {}


def zipf(w):
    if w not in _ZIPF:
        from wordfreq import zipf_frequency
        _ZIPF[w] = zipf_frequency(w, 'en')
    return _ZIPF[w]


def probes(vocab):
    """[(kind, text, keywords, story)] from a vocab dict (data/vocab.js): weekly Two voices, open-set probe
    sentences, the 1.0 Two-voices sentences and every sentence of the stories."""
    out = []
    for it in vocab.get('twovoicesWeekly', []) or []:
        out.append(('weekly', it['text'], [it['words'][k] for k in it.get('keys', [])], False))
    for it in vocab.get('openProbe', []) or []:
        out.append(('open', it['text'], [it['words'][k] for k in it.get('keys', [])], False))
    for it in vocab.get('twovoices', []) or []:
        out.append(('twovoices', it['text'], [it['key']] if it.get('key') else [], False))
    for s in vocab.get('stories', []) or []:
        for sent in re.split(r'(?<=[.!?])\s+', s.get('text', '')):
            if sent.strip():
                out.append(('story', sent, [w for w in words(sent) if content(w)], True))
    return out


def _grams(ws, n=4):
    return {tuple(ws[i:i + n]) for i in range(len(ws) - n + 1)}


def _together(ws, a, b, span=3):
    ia = [i for i, w in enumerate(ws) if w == a]
    ib = [i for i, w in enumerate(ws) if w == b]
    return any(abs(i - j) <= span for i in ia for j in ib)


def near(probe_text, keys, train_text, story=False):
    """The reasons a training text near-matches a probe sentence ([] when it does not)."""
    pr, tr = words(probe_text), words(train_text)
    pw, tw = [stem(w) for w in pr], [stem(w) for w in tr]
    why = []
    for g in sorted(_grams(pw) & _grams(tw)):
        if sum(1 for w in g if content(w)) >= 2:
            why.append('four words: ' + ' '.join(g))
    raw = {}
    for k in keys:
        if content(k):
            raw.setdefault(stem(k), k)
    have = sorted(k for k in raw if k in tw)
    if len(have) >= 3:
        why.append('keywords: ' + ', '.join(have))
    for i, a in enumerate([] if story else have):
        for b in have[i + 1:]:
            if _together(tw, a, b) and _together(pw, a, b) and min(zipf(raw[a]), zipf(raw[b])) < COMMON_ZIPF:
                why.append(f'keywords together: {raw[a]} + {raw[b]}')
    return why


def scan(train_texts, vocab):
    """[(kind, probe text, training text, reasons)] for every near-match; train_texts: iterable of texts."""
    P = probes(vocab)
    out = []
    for t in sorted(set(train_texts)):
        for kind, pt, keys, story in P:
            why = near(pt, keys, t, story)
            if why:
                out.append((kind, pt, t, why))
    return out
