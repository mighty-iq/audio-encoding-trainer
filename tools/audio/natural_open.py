"""Natural voices for 1.1 (plan D2): more LibriVox readers for open-set sentences and background talkers, readers
held out for the Lab's open-set check (E1), and AudioMNIST digits from talkers of many first languages.

LibriVox (public domain) comes from the Microsoft DNS-Challenge 2020 data (branch interspeech2020/master,
datasets/clean; its README lists LibriVox under LibriVox's public-domain terms). Each reader's 31-s clips are cut
into sentences at the recogniser's sentence ends (natural_librivox.sentences/cut); a sentence is kept when
- it lasts 2.0-6.0 s and has 5-16 words, starts with a capital (else it is a fragment after a misplaced full
  stop), and is no title, chapter or recording announcement;
- every word is in the CMU dictionary, common in today's English (Zipf frequency >= 3.0 in the build-time wordfreq
  list) and not an archaic form, and no word other than the first is capitalised (no names);
- Parakeet and Whisper agree word for word on the clip as it ships (MP3 round trip); the agreed words are the text.
Word times (`wt`) are the recogniser's onsets moved to the quietest 5 ms nearby (fix_wt.refine_onsets); `keys` are
the content words (the words an open-set answer is scored on). Sex is estimated from F0 (>= 165 Hz f, <= 150 Hz m,
else 'u'): the first passing sentence decides which quota a reader may fill, the median over all its kept
sentences gives the label (one sentence misled it once: 05722, 124.9 Hz over ten sentences); readers whose LibriVox id is also a Piper voice are skipped (that
voice imitates the reader). Training readers: pack 'natural', tags natural/open; probe readers: set 'probe',
pack 'probe-open' (never in training).
Usage: python3 -I tools/audio/natural_open.py librivox|audiomnist|settle
"""
import random
import re
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
import asr  # noqa: E402
import lexicon  # noqa: E402
import plan as P  # noqa: E402
from common import (CORPORA, SR, Log, Results, active_level_db, load_audio, norm_words, save_clip, trim,  # noqa: E402
                    wav_path)
from natural import AM_ACCENT, DIGITS, age_band, fetch, load_meta, save_meta, shipped  # noqa: E402
from natural_librivox import AUTHOR, BASE, cut, sentences  # noqa: E402

QUOTA = {'train': {'f': 11, 'm': 11, 'per': 2, 'files': 10}, 'probe': {'f': 4, 'm': 4, 'per': 10, 'files': 40}}
MIN_S, MAX_S, MIN_W, MAX_W, MIN_ZIPF = 2.0, 6.0, 5, 16, 3.0
# narrower than natural_librivox.ANNOUNCE (whose "this is a" and "end of" also caught ordinary sentences)
ANNOUNCE_11 = re.compile(r'librivox|chapter|section|recording|public domain|read by|dot org|www|volunteer|'
                         r'for more information', re.I)
ARCHAIC = {'thee', 'thou', 'thy', 'thine', 'ye', 'hath', 'doth', 'shalt', 'wilt', 'twas', 'tis', 'ere', 'whence',
           'thence', 'whither', 'hither', 'unto', 'nay', 'aye', 'o', 'oft', 'betwixt', 'amongst', 'whilst', 'thereof'}
STOP = set('a an the and or but if so of to in on at by for with from as is are was were be been am do does did '
           'have has had i you he she it we they me him her us them my your his its our their this that these those '
           'there here not no nor than then too very can could will would shall should may might must just'.split())
AM_TRAIN = ['26', '47', '60', '12', '28', '36', '57', '58',          # female: Chinese, Danish, Tamil, German x5
            '42', '25', '24', '27', '41', '09', '14', '15']          # male: Arabic, Brazilian, Chinese, Italian,
#                                                                       South African, Korean, Spanish, South Indian


def sex_of(f0):
    return 'f' if f0 and f0 >= 165 else ('m' if f0 and f0 <= 150 else 'u')


def common_enough(words, text):
    from wordfreq import zipf_frequency
    caps = [w for w in re.findall(r"[A-Za-z']+", text)[1:] if w[0].isupper() and w != 'I' and not w.startswith("I'")]
    if caps:
        return False
    for w in words:
        if w in ARCHAIC or not lexicon.known(w.replace("'s", '') if w.endswith("'s") else w):
            return False
        if zipf_frequency(w, 'en') < MIN_ZIPF:
            return False
    return True


def keys_of(words):
    return [i for i, w in enumerate(words) if w not in STOP and len(w) > 1]


def word_times(x, rec, words, hw=None):
    import fix_wt
    if hw is None:
        _, hw = rec.run(shipped(x))
    raw = [max(0.0, t) for _, t in hw] if len(hw) == len(words) else fix_wt.aligned_starts(words, hw, len(x) / SR)
    if raw is None:
        return None
    from common import speech_bounds
    starts = fix_wt.refine_onsets(x, raw)
    _, end = speech_bounds(x)
    ends = starts[1:] + [round(end / SR, 3)]
    return [[a, b] for a, b in zip(starts, ends)]


def librivox(log, res, meta):
    from registry import f0_median
    files = (CORPORA / 'dns-librivox' / 'files.txt').read_text().split()
    readers = {}
    for f in files:
        m = re.search(r'reader_(\d+)', f)
        if f.startswith('datasets/clean/') and f.endswith('.wav') and m:
            readers.setdefault(m.group(1), []).append(f)
    used = {k.split('.')[1][1:] for k in res.rows if k.startswith('librivox.')}      # 1.0 readers and earlier tries
    piper = {v[1:] for v in P.PIPER_VOICES}
    rng = random.Random('earshot-librivox-1.1')
    pool = [r for r in sorted(readers) if r not in used and len(readers[r]) >= 15     # enough files for 10 sentences
            and r.lstrip('0') not in {p.lstrip('0') for p in piper}]
    rng.shuffle(pool)
    have = {'train': {'f': 0, 'm': 0}, 'probe': {'f': 0, 'm': 0}}
    for vid, d in meta.items():                       # readers this step kept before (resume)
        if vid.startswith('librivox.') and d.get('set11') in have:
            d['sex'] = sex_of(d.get('f0'))
            if d['sex'] in ('f', 'm'):
                have[d['set11']][d['sex']] += 1
    p_rec, w_rec = asr.recogniser('parakeet'), asr.recogniser('whisper')
    tried = 0
    for rd in pool:
        if all(have[s][x] >= QUOTA[s][x] for s in have for x in ('f', 'm')):
            break
        if tried > 400:
            break
        tried += 1
        vid, kept, sex, set_, dead = f'r{rd}', [], None, None, False
        for fi, f in enumerate(sorted(readers[rd])):
            if dead or fi >= QUOTA[set_ or 'train']['files'] or (set_ and len(kept) >= QUOTA[set_]['per']):
                break
            if set_ == 'probe' and fi >= 15 and len(kept) < 5:
                break                                 # too few usable sentences for a held-out reader
            local = CORPORA / 'dns-librivox' / 'wav' / f.split('/')[-1]
            if not fetch(BASE + f, local):
                log('fetch failed', f)
                continue
            x = load_audio(local)
            for (a, b, text) in sentences(x, p_rec):
                words = norm_words(text)
                if not (MIN_S <= b - a <= MAX_S) or not (MIN_W <= len(words) <= MAX_W) or ANNOUNCE_11.search(text) \
                        or AUTHOR.search(text) or not text[:1].isupper() or not common_enough(words, text):
                    continue                          # (a lower-case start: a fragment after a misplaced stop)
                y = trim(cut(x, a, b))
                if sex is None:                       # decide the reader's set from its voice before more work
                    sex = sex_of(f0_median(y))
                    sex = None if sex == 'u' else sex
                    set_ = next((s for s in ('probe', 'train') if sex and have[s][sex] < QUOTA[s][sex]), None)
                    if set_ is None:
                        dead = True
                        break
                ys = shipped(y)
                p_txt, p_hw = p_rec.run(ys)
                w_txt, _ = w_rec.run(ys)
                d, errs = asr.align(norm_words(p_txt), norm_words(w_txt))
                if d != 0 or norm_words(p_txt) != words:
                    continue
                wt = word_times(y, p_rec, words, p_hw)
                if not wt:
                    continue
                n = len(kept) + 1
                cid = f'librivox.{vid}.sentence.open-{n}'
                save_clip(cid, y)
                row = {'id': cid, 'src': 'librivox', 'voice': vid, 'kind': 'sentence', 'text': p_txt, 'ok': True,
                       'heard': w_txt, 'dur': round(len(y) / SR, 3), 'adb': round(active_level_db(y), 2),
                       'pack': 'probe-open' if set_ == 'probe' else 'natural', 'set': set_,
                       'tags': ['natural', 'open'] + (['babble'] if set_ == 'train' else []), 'wt': wt,
                       'keys': keys_of(words), 'source': f.split('/')[-1]}
                kept.append(row)
                if len(kept) >= QUOTA[set_]['per']:
                    break
        if set_ == 'probe' and len(kept) < QUOTA['probe']['per'] and kept and have['train'][sex] < QUOTA['train'][sex]:
            set_, kept = 'train', kept[:QUOTA['train']['per']]     # a short held-out candidate trains instead
            for r in kept:
                r.update({'pack': 'natural', 'set': 'train', 'tags': ['natural', 'open', 'babble']})
        need = QUOTA[set_]['per'] if set_ else 0
        if set_ and len(kept) >= (need if set_ == 'probe' else 1):
            for r in kept:
                res.put(r)
            f0 = f0_median(np.concatenate([load_audio(wav_path(r['id'])) for r in kept]))
            sex2 = sex_of(f0)                          # the label comes from all kept sentences, not the first
            meta[f'librivox.{vid}'] = {'sex': sex2, 'accent': 'English (volunteer reader)', 'f0': f0, 'set11': set_}
            if sex2 in ('f', 'm'):
                have[set_][sex2] += 1
            save_meta(meta)
            log(f'reader {rd}: {set_} {sex2} (first sentence: {sex}), {len(kept)} sentences, f0 {f0}; now {have}')
        else:
            res.put({'id': f'librivox.{vid}.sentence.open-0', 'src': 'librivox', 'voice': vid, 'kind': 'sentence',
                     'text': '', 'ok': False, 'note': f'reader not used ({sex}, {set_}, {len(kept)} sentences)'})
    log(f'librivox 1.1 done: {have} after {tried} readers tried')
    settle(log, res, meta)


def audiomnist(log, res, meta, rec):
    import json
    root = CORPORA / 'audiomnist' / 'repo' / 'data'
    info = json.load(open(root / 'audioMNIST_meta.txt'))
    for spk in AM_TRAIN:
        m, vid = info[spk], f's{spk}'
        acc = m['accent'].lower()
        meta[f'audiomnist.{vid}'] = {'sex': 'f' if m['gender'] == 'female' else 'm',
                                     'accent': AM_ACCENT[acc] if acc in ('english', 'south african')
                                     else f"English with a {AM_ACCENT.get(acc, m['accent'])} accent",
                                     'ageBand': age_band(m['age'])}
        for d, word in enumerate(DIGITS):
            if word == 'zero':                 # training numbers are one-nine (content_words.NUMBERS)
                continue
            cid = f'audiomnist.{vid}.digit.{word}'
            if res.get(cid, {}).get('ok') and wav_path(cid).exists():
                continue
            takes = list(range(50))
            random.Random(cid).shuffle(takes)
            ok = False
            for t in takes[:6]:
                x = trim(load_audio(root / spk / f'{d}_{spk}_{t}.wav'))
                heard, _ = rec.run(shipped(x))
                if asr.score(word, heard)['ok'] and 0.2 < len(x) / SR < 1.3:
                    save_clip(cid, x)
                    res.put({'id': cid, 'src': 'audiomnist', 'voice': vid, 'kind': 'digit', 'text': word, 'ok': True,
                             'heard': heard, 'take': t, 'dur': round(len(x) / SR, 3),
                             'adb': round(active_level_db(x), 2), 'pack': 'natural', 'set': 'train',
                             'tags': ['natural', 'digit']})
                    ok = True
                    break
            if not ok:
                res.put({'id': cid, 'src': 'audiomnist', 'voice': vid, 'kind': 'digit', 'text': word, 'ok': False})
                log('DROPPED', cid)
        log(f'audiomnist {spk} done')
        save_meta(meta)


def settle(log, res, meta):
    """Fragments leave the build: a kept sentence that starts in lower case began after a full stop the recogniser
    put in the wrong place ("under the control of human operators."). Held-out readers must have a clear sex label
    (the Lab balances by it): a held-out reader whose median F0 is 150-165 Hz ('u') moves to training with its
    first two sentences; its other sentences leave the build."""
    for k, r in list(res.rows.items()):
        if k.startswith('librivox.') and '.sentence.open-' in k and r.get('ok') and not r['text'][:1].isupper():
            res.put(dict(r, ok=False, note='fragment: starts in lower case (a stop in the wrong place)'))
            log(f'{k}: fragment dropped ({r["text"][:40]})')
    for vid, d in sorted(meta.items()):
        if not (vid.startswith('librivox.') and d.get('set11') == 'probe' and sex_of(d.get('f0')) == 'u'):
            continue
        rows = sorted((r for k, r in res.rows.items() if k.startswith(vid + '.sentence.open-') and r.get('ok')),
                      key=lambda r: int(r['id'].rsplit('-', 1)[1]))
        for i, r in enumerate(rows):
            if i < QUOTA['train']['per']:
                res.put(dict(r, pack='natural', set='train', tags=['natural', 'open', 'babble']))
            else:
                res.put(dict(r, ok=False, note='held-out reader without a clear sex label: moved to training'))
        d.update({'sex': 'u', 'set11': 'train'})
        log(f'{vid}: held out with F0 {d.get("f0")} Hz (no clear sex label) -> training, 2 sentences')
    save_meta(meta)


def main(argv):
    what = argv[1]
    log = Log(f'natural11-{what}')
    res = Results('natural')
    meta = load_meta()
    if what == 'librivox':
        librivox(log, res, meta)
    elif what == 'audiomnist':
        audiomnist(log, res, meta, asr.recogniser('parakeet'))
    elif what == 'settle':
        settle(log, res, meta)
    save_meta(meta)


if __name__ == '__main__':
    main(sys.argv)
