"""1.1 additions to data/vocab.js (plan A2, D2, D4), computed from the content modules and the manifest:

- repair items gain `lose`: the word indices that may be the lost word. A high-context sentence may lose any
  content word (not a function word, at least 3 letters, not a Lab matrix word) that lasts at least MIN_WORD_S in
  every clip of the item; a low-context sentence loses only its keyword (its frame words recur across items and
  would be known by heart). The keyword is always losable when its clips have its word time.
- `repairNeighbours`: for every losable word, the other losable words that sound alike (CMU dictionary: one phoneme
  apart, or two apart with the same stressed vowel and syllable count in words of four or more phonemes), closest
  first, up to 6.
- `voicesLines`: the shared Voices lines with the voices that say each one (`voices`), for "who is talking?".
- `open` / `openProbe`: natural read sentences (LibriVox) with their content-word indices `keys`, training and
  Lab (held-out readers) respectively; `id` is the clip id.
- `conversations` (M6, plan D7): the Conversation exchanges whose every turn was voiced and recognised, with their
  voicing (render_conversation.py) and each turn's clip id.
- `twovoicesWeekly` (M6, plan E2): the Lab's weekly Two-voices sentences, one held-out voice each, in the shape of
  `openProbe`.
"""
import lexicon
from common import norm_words

MIN_WORD_S = 0.12
FUNCTION = set('a an the and or but if so of to in on at by for with from as is are was were be been am do does did '
               'have has had i you he she it we they me him her us them my your his its our their this that these '
               'those there here not no nor than then too very can could will would shall should may might must just '
               'into onto over under up down out off about after before when while where who what which how all some '
               'any each every own same such only also again'.split())


def _matrix():
    import content_probe
    return {w for k, v in content_probe.vocab('matrix').items() if k != 'slots' for w in v}


def clips_by_text(man, kinds=('sentence', 'phrase')):
    out = {}
    for cid, e in man['clips'].items():
        if e['kind'] in kinds and e['set'] == 'train':
            out.setdefault(' '.join(norm_words(e['text'])), []).append(e)
    return out


def repair_lose(items, man):
    """Adds `lose` to each repair item (in place); returns the pool of losable words."""
    mx, by_text = _matrix(), clips_by_text(man)
    pool = set()
    for it in items:
        clips = by_text.get(' '.join(it['words']), [])
        def timed(i):
            return clips and all(e.get('wt') and i < len(e['wt']) and e['wt'][i][1] - e['wt'][i][0] >= MIN_WORD_S
                                 for e in clips)
        if it['pred'] == 'lo':
            cand = [it['key']]
        else:
            cand = [i for i, w in enumerate(it['words']) if w not in FUNCTION and len(w) >= 3 and w not in mx
                    and "'" not in w] or [it['key']]
        lose = [i for i in cand if timed(i)]
        if it['key'] not in lose and timed(it['key']):
            lose.append(it['key'])
        it['lose'] = sorted(set(lose))
        pool |= {it['words'][i] for i in it['lose']}
    return pool


def sound_alike(a, b):
    """One phoneme apart, or two apart with the same stressed vowel and syllable count in words of four or more
    phonemes (so "add" and "bath" are not offered as sound-alikes)."""
    def stressed(w):
        p = lexicon.prons(w, stress=True)
        return next((ph[:-1] for ph in p[0] if ph.endswith('1')), None) if p else None
    d = lexicon.phon_distance(a, b)
    if d <= 1:
        return True
    pa, pb = lexicon.prons(a), lexicon.prons(b)
    return (d == 2 and pa and pb and min(len(pa[0]), len(pb[0])) >= 4 and stressed(a) is not None
            and stressed(a) == stressed(b) and lexicon.syllables(a) == lexicon.syllables(b))


def repair_neighbours(pool, n=6):
    words = sorted(w for w in pool if lexicon.known(w))
    out = {}
    for w in words:
        cand = sorted((lexicon.phon_distance(w, o), o) for o in words if o != w and sound_alike(w, o))
        if cand:
            out[w] = [o for _, o in cand[:n]]
    return out


def voices_lines(man):
    import content_voices as CV
    out = []
    for ln in CV.items():
        vs = sorted({e['voice'] for e in man['clips'].values()
                     if e['kind'] == 'sentence' and e.get('item') == ln['id'] and 'line' in (e.get('tags') or [])})
        out.append(dict(ln, voices=vs))
    return out


def open_lists(man):
    tr, pr = [], []
    for cid, e in sorted(man['clips'].items()):
        if e['kind'] == 'sentence' and 'open' in (e.get('tags') or []):
            it = {'id': cid, 'text': e['text'], 'words': e['words'], 'keys': e.get('keys', []), 'voice': e['voice']}
            if e['set'] == 'probe':
                pr.append(dict(it, probe=True))
            else:
                tr.append(it)
    return tr, pr


def conversations(man):
    """vocab.conversations (1.1 D7): [{id, topic, talkers, pair, f0gap, voices, sexes, turns: [{role, text, words,
    clip}], questions: [{id, q, answer, keys, foils, turn, role}]}] for every exchange whose turns all ship."""
    import content_conversation as CC
    from common import Results
    convs = Results('convs')
    clips = {(e.get('item'), e.get('turn'), e['voice']): cid for cid, e in man['clips'].items()
             if e['kind'] == 'turn' and e.get('asr', {}).get('ok', True)}
    out = []
    for c in CC.items():
        r = convs.get(c['id'])
        if not r or not r.get('ok'):
            continue
        turns = [dict(t, clip=clips.get((c['id'], i, r['voices'][t['role']]))) for i, t in enumerate(c['turns'])]
        if not all(t['clip'] for t in turns):
            continue
        out.append({'id': c['id'], 'topic': c['topic'], 'talkers': c['talkers'], 'pair': r['cls'], 'f0gap': r['f0gap'],
                    'voices': r['voices'], 'sexes': r['sexes'], 'turns': turns, 'questions': c['questions']})
    return out


def twovoices_weekly(man):
    """vocab.twovoicesWeekly (1.1 E2): [{id (clip id), text, words, keys, voice, probe: true}]."""
    out = []
    for cid, e in sorted(man['clips'].items()):
        if e['kind'] == 'sentence' and e['set'] == 'probe' and 'weekly' in (e.get('tags') or []):
            out.append({'id': cid, 'text': e['text'], 'words': e['words'], 'keys': e.get('keys', []),
                        'voice': e['voice'], 'probe': True})
    return out
