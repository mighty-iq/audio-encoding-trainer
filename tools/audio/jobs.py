"""Render job lists: every clip the app ships, with its voice, text, pack and set. Deterministic.
Each job returns a list of items for render_phrases.py; ids follow CONTRACTS §6:
<src>.<voice>.<kind>.<slug>[.<n>]."""
import content_babble as CB
import content_echo as CE
import content_phrases as CF
import content_probe as CP
import content_repair as CR
import content_sus as CS
import content_twovoices as CT
import content_voices as CV
import plan as P

CALLSIGN_TAG = 'callsign'


def callsign_items(src, voices, n_per_voice, n_names, pack, seed, set_='train'):
    """Call-sign phrases 'Nora, boat, seven.': one noun per phrase, names and numbers cycling."""
    toks = P.word_tokens(voices, n_names=n_names, n_nouns=n_per_voice, seed=seed)
    out = []
    for v, t in toks.items():
        for i, noun in enumerate(t['word']):
            name, num = t['name'][i % len(t['name'])], t['number'][(i * 4 + len(v)) % 9]
            alts = []
            for k in (3, 7, 5, 2):    # same name and noun with another number, then another name too
                # (ids must stay stable across builds: k 3 and 7 are the first two alternatives ever used)
                nm = name if k in (3, 5) else t['name'][(i + 1 if k == 7 else i + 3) % len(t['name'])]
                nb = t['number'][(i * 4 + len(v) + k) % 9]
                alts.append({'id': f'{src}.{v}.phrase.{nm}-{noun}-{nb}', 'text': f'{nm.capitalize()}, {noun}, {nb}.',
                             'words': [nm, noun, nb]})
            out.append({'id': f'{src}.{v}.phrase.{name}-{noun}-{num}', 'src': src, 'voice': v, 'kind': 'phrase',
                        'text': f'{name.capitalize()}, {noun}, {num}.', 'words': [name, noun, num],
                        'pack': pack, 'set': set_, 'tags': [CALLSIGN_TAG], 'clause': 0.12, 'alts': alts})
    return out


def babble_items(src, voices, per_voice, pack='babble', offset=0):
    sents = CB.items()
    out = []
    k = offset
    for v in voices:
        for _ in range(per_voice):
            s = sents[k % len(sents)]
            k += 1
            out.append({'id': f'{src}.{v}.sentence.{s["id"]}', 'src': src, 'voice': v, 'kind': 'sentence',
                        'text': s['text'], 'pack': pack, 'set': 'train', 'item': s['id'], 'tags': ['babble']})
    return out


def rot(voices, i, k=0):
    return voices[(i + k) % len(voices)]


def text_items(kind, pairs, voices, pack, set_='train', tags=None, extra=None, alts=2, stride=1):
    """pairs: [(item_id, text, fields)] -> one clip per item, voices in rotation; alts = other voices."""
    out = []
    for i, (iid, text, fields) in enumerate(pairs):
        vs = [rot(voices, i * stride, k) for k in range(alts + 1)]
        def mk(src_v):
            src, v = src_v
            return {'id': f'{src}.{v}.{kind}.{iid}', 'src': src, 'voice': v}
        it = dict(mk(vs[0]), kind=kind, text=text, pack=pack, set=set_, item=iid, **(fields or {}), **(extra or {}))
        if tags:
            it['tags'] = tags
        it['alts'] = [mk(x) for x in vs[1:] if x != vs[0]]
        out.append(it)
    return out


def kokoro(vs):
    return [('kokoro', v) for v in vs]


def piper(vs):
    return [('piper-libritts', v) for v in vs]


def job_starter():
    return callsign_items('kokoro', P.STARTER, n_per_voice=20, n_names=6, pack='starter', seed='earshot-starter')


def job_babble1():
    return babble_items('kokoro', P.WAVE2_KOKORO[:8], per_voice=2)


def job_wave2():
    return callsign_items('kokoro', P.WAVE2_KOKORO, n_per_voice=8, n_names=4, pack='words2', seed='earshot-wave2')


def job_piper_cs():
    return callsign_items('piper-libritts', P.PIPER_TRAIN, n_per_voice=5, n_names=3, pack='words2', seed='earshot-piper')


def job_babble2():
    return babble_items('piper-libritts', P.PIPER_TRAIN, per_voice=1, offset=16)


def cast_callsign_items():
    """Call-sign phrases for cast voices that no other job covers (the accented Kokoro voices), so every cast
    voice can appear in Crowd and in the Voices 'find your friend' trials."""
    covered = set(P.STARTER) | set(P.WAVE2_KOKORO)
    vs = [vid.split('.', 1)[1] for vid, _, _ in P.cast_voices()
          if vid.startswith('kokoro.') and vid.split('.', 1)[1] not in covered]
    return callsign_items('kokoro', vs, n_per_voice=4, n_names=3, pack='words2', seed='earshot-cast-cs')


def job_intros():
    out = cast_callsign_items()
    for vid, c in P.cast().items():
        src, v = vid.split('.', 1)
        line = c['intro'].split('. ', 1)[1]
        out.append({'id': f'{vid}.intro.{c["name"].lower()}', 'src': src, 'voice': v, 'kind': 'intro',
                    'text': c['intro'], 'pack': 'cast', 'set': 'train', 'item': 'intro', 'tags': ['cast', c['venue']],
                    'name': c['name'], 'wer_max': 0.2,
                    'alts': [{'id': f'{vid}.intro.{c["name"].lower()}-2', 'text': f'Hello, my name is {c["name"]}. {line}'},
                             {'id': f'{vid}.intro.{c["name"].lower()}-3', 'text': f"I'm {c['name']}. {line}"},
                             {'id': f'{vid}.intro.{c["name"].lower()}-4', 'text': f'My name is {c["name"]}. {line}'}]})
    return out


def job_sus():
    its = CS.items()
    acc = kokoro(P.ACCENT_KEPT)
    std = piper(P.PIPER_TRAIN)                  # bulk renders on the fast Piper voices; Kokoro for accents
    n_acc = 90 if acc else 0
    a = [(it['id'], it['text'], {'keywords': it['keywords']}) for it in its[:n_acc]]
    b = [(it['id'], it['text'], {'keywords': it['keywords']}) for it in its[n_acc:]]
    out = text_items('phrase', a, acc, 'strange', tags=['sus', 'accent'], extra={'lang': 'en-us'}) if a else []
    return out + text_items('phrase', b, std, 'strange', tags=['sus'])


def job_repair():
    vs = piper(P.PIPER_TRAIN)
    out = []
    for i, it in enumerate(CR.sentences(include_excluded=True)):   # rotation over the full list (stable voices)
        j = i // 2                     # both versions of a pair by the same voice (alternatives follow on)
        if it['keyword'] in CR.EXCLUDED:
            continue
        rv = vs[j % len(vs):] + vs[:j % len(vs)]
        out += text_items('sentence', [(it['id'], it['text'], {'keywords': [it['keyword']]})], rv, 'repair',
                          tags=['repair', it['pred']])
    return out


def job_far():
    vs = piper(P.PIPER_TRAIN)
    pairs = [(it['id'], it['text'], {'words': it['words']}) for it in CF.items()]
    return text_items('sentence', pairs, vs, 'far', tags=['far'], stride=3)


def job_echo():
    vs = piper(P.PIPER_TRAIN) + kokoro(P.STARTER[::3])     # mostly Piper, a few featured Kokoro voices
    msgs = CE.all_items()                                    # rotation over the full list (stable voices)
    pairs = [(m['id'], m['text'], {'words': m['words']}) for m in msgs]
    out = text_items('sentence', pairs, vs, 'echo', tags=['echo'], stride=5)
    skip = {m['id'] for m in msgs if m.get('template') in CE.EXCLUDED_TEMPLATES}
    return [it for it in out if it['item'] not in skip]


MATRIX_VOICES = ['af_kore', 'bm_lewis', 'af_river', 'af_jessica']   # Lab: Matrix + Rooms; New voice


def job_matrix():
    """Matrix sentences by the held-out voices, rendered only to cut their words (cut_matrix.py); the
    sentences themselves do not ship (pack 'none')."""
    out = []
    for form, v in enumerate(MATRIX_VOICES):
        for s in CP.matrix_sentences(20, form):
            out.append({'id': f'kokoro.{v}.sentence.{s["id"]}', 'src': 'kokoro', 'voice': v, 'kind': 'sentence',
                        'text': s['text'], 'words': s['words'], 'pack': 'none', 'set': 'probe', 'item': s['id'],
                        'tags': ['matrix', f'form{form}'], 'clause': 0.1})
    return out


def job_stories():
    out = []
    for i, st in enumerate(CP.STORIES):
        v = P.PROBE_KOKORO[i % 2]
        out.append({'id': f'kokoro.{v}.story.{st["id"]}', 'src': 'kokoro', 'voice': v, 'kind': 'story',
                    'text': st['text'], 'pack': 'probe', 'set': 'probe', 'item': st['id'], 'keywords': st['keywords'],
                    'wer_max': 0.06, 'sentence': 0.35, 'speed': 0.95, 'tags': ['story']})
    return out


def job_voices():
    """Plan D4: the shared Voices lines said by every cast voice (no alternative voice: a voice that misses a line
    after the speed retries simply lacks it; the engine offers a line only when every candidate has it)."""
    out = []
    for vid, _, _ in P.cast_voices():
        src, v = vid.split('.', 1)
        for ln in CV.items():
            it = {'id': f'{vid}.sentence.{ln["id"]}', 'src': src, 'voice': v, 'kind': 'sentence', 'text': ln['text'],
                  'pack': 'cast', 'set': 'train', 'item': ln['id'], 'tags': ['voices', 'line']}
            if src == 'kokoro' and v.split('_')[0][0] not in 'ab':
                it['lang'] = 'en-us'             # voices of other languages read English with US phonemes
            out.append(it)
    return out


def job_twovoices():
    """Lab E2 (1.1): the weekly Two-voices sentences, each said by ONE held-out Piper voice, sexes alternating and
    voices in rotation; alternatives are the other held-out voices of the same sex (a sentence is never in two)."""
    out = []
    by_sex = {s: [v for v, d in CT.VOICES.items() if d['sex'] == s] for s in 'fm'}
    for i, it in enumerate(CT.items()):
        vs = by_sex['fm'[i % 2]]
        k = (i // 2) % len(vs)
        order = vs[k:] + vs[:k]
        out.append({'id': f'piper-libritts.{order[0]}.sentence.{it["id"]}', 'src': 'piper-libritts', 'voice': order[0],
                    'kind': 'sentence', 'text': it['text'], 'words': it['words'], 'keys': it['keys'],
                    'pack': 'probe-weekly', 'set': 'probe', 'item': it['id'], 'tags': ['twovoices', 'weekly'],
                    'alts': [{'id': f'piper-libritts.{v}.sentence.{it["id"]}', 'src': 'piper-libritts', 'voice': v}
                             for v in order[1:]]})
    return out


JOBS = {
    'starter': job_starter, 'babble1': job_babble1, 'wave2': job_wave2, 'piper_cs': job_piper_cs,
    'babble2': job_babble2, 'intros': job_intros, 'sus': job_sus, 'repair': job_repair, 'echo': job_echo,
    'matrix': job_matrix, 'stories': job_stories, 'far': job_far, 'voices': job_voices,
    'twovoices': job_twovoices,
}


# ---------------------------------------------------------------- R14 crossed sets (content_r14.py; fix round 3)
# One voice per crossed set and no alternative voices (the crossing is per voice); a miss is re-rendered at speed
# x0.95 and x1.05 and then dropped; validate.py and the registry keep only voices whose crossings are complete.
import content_r14 as R14  # noqa: E402


# R14 sets: the scored words (keywords) must be heard exactly; the carrier around them, which every item of the voice's
# set shares and the player hears on every trial of that voice, may differ in up to this share of the words (the
# recogniser heard p6509's "Could you pass me" as "But you passed me" on most of its 16 Far sentences).
CARRIER_WER = {'far': 0.34, 'strange': 0.2, 'repair': 0.2}


def job_crowd14():
    out = []
    for it in R14.crowd_items():
        out.append({'id': f"kokoro.{it['voice']}.phrase.r14-{it['name']}-{it['word']}-{it['number']}", 'src': 'kokoro',
                    'voice': it['voice'], 'kind': 'phrase', 'text': it['text'], 'words': it['words'],
                    'pack': 'starter' if it['cohort'] == 'A' else 'words2', 'set': 'train',
                    'tags': [CALLSIGN_TAG, 'r14', 'cohort-' + it['cohort']], 'clause': 0.12})
    return out


def job_crowdtwin():
    """Crowd's twin-only phrases (content_r14.crowd_twin_items): tag 'twin', never 'callsign'."""
    out = []
    for it in R14.crowd_twin_items():
        out.append({'id': f"kokoro.{it['voice']}.phrase.r14twin-{it['name']}-{it['word']}-{it['number']}", 'src': 'kokoro',
                    'voice': it['voice'], 'kind': 'phrase', 'text': it['text'], 'words': it['words'],
                    'pack': 'starter' if it['cohort'] == 'A' else 'words2', 'set': 'train',
                    'tags': ['twin', 'r14', 'cohort-' + it['cohort']], 'clause': 0.12})
    return out


def job_far14():
    out = []
    for it in R14.far_items():
        a, b = (it['words'][k] for k in it['keys'])
        iid = f"r14far-{it['voice']}-{a}-{b}"
        out.append({'id': f"piper-libritts.{it['voice']}.sentence.{iid}", 'src': 'piper-libritts', 'voice': it['voice'],
                    'kind': 'sentence', 'text': it['text'], 'words': it['words'], 'keywords': [a, b], 'pack': 'far',
                    'set': 'train', 'item': iid, 'tags': ['far', 'r14'], 'wer_max': CARRIER_WER['far']})
    for c in R14.far_cue_items():
        iid = f"r14farcue-{c['voice']}-{c['k']}"
        out.append({'id': f"piper-libritts.{c['voice']}.sentence.{iid}", 'src': 'piper-libritts', 'voice': c['voice'],
                    'kind': 'sentence', 'text': c['text'], 'words': c['words'], 'pack': 'far', 'set': 'train',
                    'item': iid, 'tags': ['far-cue', 'r14']})
    return out


def job_sus14():
    out = []
    for it in R14.sus_items():
        s, o = it['slots']['subject'], it['slots']['object']
        iid = f"r14sus-{it['voice'].replace('_', '-')}-{s}-{o}"      # clip names take no '_' (validate ID_RE)
        row = {'id': f"{it['src']}.{it['voice']}.phrase.{iid}", 'src': it['src'], 'voice': it['voice'], 'kind': 'phrase',
               'text': it['text'], 'words': it['words'], 'keywords': it['keywords'], 'pack': 'strange', 'set': 'train',
               'item': iid, 'tags': ['sus', 'r14'] + (['accent'] if it['src'] == 'kokoro' else []), 'wer_max': CARRIER_WER['strange']}
        if it['src'] == 'kokoro':
            row['lang'] = 'en-us'
        out.append(row)
    return out


def job_repair14():
    from common import slug
    out = []
    for it in R14.repair_items():
        iid = f"r14rep-{it['voice']}-{slug(it['text'], 40)}"
        out.append({'id': f"piper-libritts.{it['voice']}.sentence.{iid}", 'src': 'piper-libritts', 'voice': it['voice'],
                    'kind': 'sentence', 'text': it['text'], 'words': it['words'], 'keywords': [it['keyword']],
                    'pack': 'repair', 'set': 'train', 'item': iid, 'tags': ['repair', 'r14', it['pred']],
                    'wer_max': CARRIER_WER['repair']})
    return out


def job_echo14():
    from common import slug
    out = []
    for it in R14.echo_items():
        iid = f"r14echo-{it['voice']}-{it['fact']}-{slug(it['value'], 24)}"
        out.append({'id': f"piper-libritts.{it['voice']}.sentence.{iid}", 'src': 'piper-libritts', 'voice': it['voice'],
                    'kind': 'sentence', 'text': it['text'], 'words': it['words'], 'pack': 'echo', 'set': 'train',
                    'item': iid, 'tags': ['echo', 'r14', 'fact-' + it['fact']]})
    return out


def with_alts(items):
    """Retries for a crossed set (its voice is fixed): Kokoro with a longer pause after commas, then slower; Piper
    slower, then faster, then with less sampling noise (noise_scale 0.4, noise_w 0.5: a steadier, plainer reading; a
    retry pass after the first found 9 of 320 Repair endings missing), then another sample of the plain reading and
    two with still less noise (Piper samples, so every try differs). Each alternative keeps the item, text and voice
    (another clip id)."""
    for it in items:
        if it['src'] == 'kokoro':
            it['alts'] = [{'id': it['id'] + '-c2', 'clause': 0.25}, {'id': it['id'] + '-s9', 'clause': 0.2, 'speed': 0.9}]
        else:
            it['alts'] = [{'id': it['id'] + '-s9', 'speed': 0.9}, {'id': it['id'] + '-s11', 'speed': 1.1},
                          {'id': it['id'] + '-n4', 'noise_scale': 0.4, 'noise_w': 0.5},
                          {'id': it['id'] + '-n4s9', 'noise_scale': 0.4, 'noise_w': 0.5, 'speed': 0.9},
                          {'id': it['id'] + '-r2'},                    # another sample of the plain reading
                          {'id': it['id'] + '-n3', 'noise_scale': 0.3, 'noise_w': 0.4, 'speed': 0.95},
                          {'id': it['id'] + '-n3f', 'noise_scale': 0.3, 'noise_w': 0.4, 'speed': 1.05}]
    return items


def crowd_alts(items):
    """Crowd's call-sign phrases also try full stops between the words, the hiss some voices leave after the last word
    cut (the recogniser heard 'nine' as 'Nines'), and 0.15 s of silence before each word's onset (it ran 'pan, two' into
    'Pantu' and 'fan, two' into 'fanned too' at the comma pauses); render_phrases.py tail_cut and word_gaps.
    Order: slower first (x0.9 passed 7 of the first 13 failed phrases it was tried on), then the tail cut, full stops,
    the gaps, the longer comma pause."""
    for it in with_alts(items):
        c2, s9 = it['alts']
        it['alts'] = [s9, {'id': it['id'] + '-t1', 'tail': True},
                      {'id': it['id'] + '-p3', 'say': it['text'].replace(', ', '. '), 'clause': 0.2, 'sentence': 0.25},
                      {'id': it['id'] + '-g1', 'gap': 0.15}, c2]
    return items


def sus_alts(items):
    """Strange: an accented voice that missed one or a few sentences also tries x0.85 (hm_psi's 'muddle' was heard
    as 'mother' at x0.9 to x1.2 and passed at x0.85 and x0.8); voices that missed most of their set are not retried."""
    for it in with_alts(items):
        if it['voice'] in SUS_SLOWER:
            it['alts'].append({'id': it['id'] + '-s85', 'speed': 0.85, 'clause': 0.2})
    return items


SUS_SLOWER = {'hm_psi', 'pf_dora', 'if_sara'}


JOBS.update({'crowd14': lambda: crowd_alts(job_crowd14()), 'crowdtwin': lambda: crowd_alts(job_crowdtwin()),
             'far14': lambda: with_alts(job_far14()),
             'sus14': lambda: sus_alts(job_sus14()), 'repair14': lambda: with_alts(job_repair14()),
             'echo14': lambda: with_alts(job_echo14())})
