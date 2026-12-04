"""Voice and render the Conversation exchanges (plan 1.1 D7; content in content_conversation.py).

Voices: the cast's English Kokoro voices and the 20 Piper LibriTTS voices (each modelled on a natural LibriVox
reader; recorded natural voices cannot say new scripts, so they stay in the noise and the Lab). Accented voices are
left out so that the exercise's difficulty comes from its own dials (noise, talkers, overlap, similarity, movement).
Each exchange gets a talker class, in rotation:
  two talkers    'mixed' (a woman and a man), 'same' (same sex, median F0 >= 3 semitones apart), 'similar' (same
                 sex, same synthesiser and accent, <= 2 semitones apart)
  three talkers  'mixed3' (two of one sex >= 2 st apart and one of the other), 'same3' (one sex, every pair >= 2 st)
Voices are drawn least-used first (seeded, deterministic). A turn is kept when the recogniser hears it word for word
on its MP3 (speeds x1, x0.95, x1.05); when a turn of a role fails, the whole role is voiced again by the next voice
that meets the class (a talker keeps one voice through the exchange) and the role's earlier clips are set aside.
Clip ids <src>.<voice>.turn.<exchange>-<n> (kind 'turn', pack 'conversation', stage 'later'), rows in the
'sentences' database; the voicing of each exchange in the 'convs' database.
Usage: python3 -I tools/audio/render_conversation.py [plan|render] [--limit N]
"""
import json
import math
import random
import sys

sys.path.insert(0, __import__('os').path.dirname(__file__))
import content_conversation as CC  # noqa: E402
import plan as P  # noqa: E402
from common import REPO, STAGE, Log, Results, wav_path  # noqa: E402

SEED = 'earshot-conversation-1'
CLASSES2 = ['mixed', 'same', 'similar']
CLASSES3 = ['mixed3', 'same3']


def voices_meta():
    """{voice_id: {sex, f0, src, accent}} for the pool, from the voices registry (staged, else published)."""
    for root in (STAGE, REPO):
        p = root / 'data' / 'voices.js'
        if p.exists():
            line = p.read_text().split('\n', 2)[1]
            i = line.index('= {', line.rindex('||', 0, 200))
            vs = json.loads(line[i + 2:].rstrip().rstrip(';'))
            break
    pool = [f'kokoro.{v}' for v in P.STARTER + P.WAVE2_KOKORO] + [f'piper-libritts.{v}' for v in P.PIPER_TRAIN]
    out = {}
    for vid in pool:
        d = vs.get(vid)
        if d and d.get('f0') and d.get('sex') in ('f', 'm'):
            acc = 'UK' if vid.startswith('kokoro.b') else 'US'
            out[vid] = {'sex': d['sex'], 'f0': d['f0'], 'src': vid.split('.')[0], 'accent': acc}
    return out


def st(a, b):
    return abs(12 * math.log2(a / b))


def fits(cls, chosen, cand, meta):
    """True when voice `cand` may join `chosen` (voices of the other roles) in an exchange of class `cls`."""
    c = meta[cand]
    if cand in chosen:
        return False
    if not chosen:
        return True
    ms = [meta[v] for v in chosen]
    if cls == 'mixed':
        return c['sex'] != ms[0]['sex']
    if cls == 'same':
        return c['sex'] == ms[0]['sex'] and st(c['f0'], ms[0]['f0']) >= 3
    if cls == 'similar':
        m = ms[0]
        return c['sex'] == m['sex'] and c['src'] == m['src'] and c['accent'] == m['accent'] and st(c['f0'], m['f0']) <= 2
    if cls == 'same3':
        return all(c['sex'] == m['sex'] and st(c['f0'], m['f0']) >= 2 for m in ms)
    if cls == 'mixed3':
        sexes = [m['sex'] for m in ms] + [c['sex']]
        if len(sexes) == 3 and len(set(sexes)) != 2:
            return False
        same = [m for m in ms if m['sex'] == c['sex']]
        return all(st(c['f0'], m['f0']) >= 2 for m in same)
    raise ValueError(cls)


def plan(meta=None):
    """[{id, cls, voices: [planned voice per role], alts: [[other voices that fit, per role]]}], deterministic."""
    meta = meta or voices_meta()
    rng = random.Random(SEED)
    use = {v: 0 for v in meta}
    out = []
    k2 = k3 = 0
    sex_turn = 0
    for c in CC.items():
        n = c['talkers']
        if n == 2:
            cls = CLASSES2[k2 % len(CLASSES2)]
            k2 += 1
        else:
            cls = CLASSES3[k3 % len(CLASSES3)]
            k3 += 1
        want = 'fm'[sex_turn % 2]          # first role's sex alternates, so both sexes lead equally often
        sex_turn += 1
        chosen = []
        for r in range(n):
            cands = [v for v in meta if fits(cls, chosen, v, meta)]
            if r == 0:
                cands = [v for v in cands if meta[v]['sex'] == want] or cands
                if cls == 'similar':     # a first voice that has a close partner
                    cands = [v for v in cands if any(fits(cls, [v], w, meta) for w in meta)] or cands
            rng.shuffle(cands)
            cands.sort(key=lambda v: use[v])
            chosen.append(cands[0])
            use[cands[0]] += 1
        out.append({'id': c['id'], 'cls': cls, 'voices': chosen})
    return out, use


def alternatives(cls, voices, role, meta, tried):
    """Voices that could replace role `role` (fitting the class with the other roles' voices), closest in F0 first."""
    others = [v for i, v in enumerate(voices) if i != role]
    cur = meta[voices[role]]
    cands = [v for v in meta if v not in tried and v not in voices and fits(cls, others, v, meta)
             and (cls not in ('mixed', 'mixed3') or meta[v]['sex'] == cur['sex'])]
    return sorted(cands, key=lambda v: (st(meta[v]['f0'], cur['f0']), v))


def turn_item(c, t_index, voice):
    t = c['turns'][t_index]
    src, v = voice.split('.', 1)
    return {'id': f'{voice}.turn.{c["id"]}-{t_index + 1}', 'src': src, 'voice': v, 'kind': 'turn', 'text': t['text'],
            'words': t['words'], 'pack': 'conversation', 'set': 'train', 'item': c['id'], 'turn': t_index,
            'role': t['role'], 'tags': ['conversation'], 'clause': 0.1, 'sentence': 0.3}


def text_sig(c):
    """The exchange's turn texts as a short hash: a convs row is settled only for the texts it was voiced with."""
    import hashlib
    return hashlib.sha1('\n'.join(t['text'] for t in c['turns']).encode()).hexdigest()[:12]


def render(limit=None):
    import asr
    import render_phrases as RP
    log = Log('conversation')
    meta = voices_meta()
    pl, _ = plan(meta)
    res, convs = Results('sentences'), Results('convs')
    rec = asr.recogniser('parakeet')
    by_id = {c['id']: c for c in CC.items()}
    done = 0
    for p in pl:
        if limit is not None and done >= limit:
            break
        c = by_id[p['id']]
        prev, sig = convs.get(c['id']), text_sig(c)
        # settled (voiced, or given up) for these texts: never voiced again because the plan moved (fix round 4: the
        # plan follows the voice registry, which changes with every publish; a re-plan would re-voice exchanges whose
        # audio the R13/R17 checks were run on)
        if prev and prev.get('ok') is not None and prev.get('sig') == sig:
            continue
        # a re-texted exchange keeps the voices it shipped with (only its changed turns are voiced again)
        voices = list(prev['voices']) if prev and prev.get('ok') and prev.get('voices') else list(p['voices'])
        ok_all = True
        for role in range(c['talkers']):
            tried = set()
            turns = [i for i, t in enumerate(c['turns']) if t['role'] == role]
            while True:
                v = voices[role]
                tried.add(v)
                good = True
                for i in turns:
                    it = turn_item(c, i, v)
                    r = res.get(it['id'])
                    same = bool(r) and r.get('text') == it['text']        # a re-texted turn is voiced again
                    if same and r.get('ok') and r.get('pack') == 'conversation' and wav_path(it['id']).exists():
                        continue
                    if same and r.get('ok') is False:
                        good = False
                        break
                    if not RP.render_variant(it, rec, res, log):
                        good = False
                        break
                if good:
                    break
                for i in turns:                        # set the role's clips in this voice aside
                    r = res.get(turn_item(c, i, v)['id'])
                    if r and r.get('ok'):
                        res.put(dict(r, pack='none', why='role voiced again'))
                alts = alternatives(p['cls'], voices, role, meta, tried)
                log(c['id'], 'role', role, v, 'failed; next', alts[:1])
                if not alts or len(tried) >= 4:
                    ok_all = False
                    break
                voices[role] = alts[0]
            if not ok_all:
                break
        gaps = [st(meta[a]['f0'], meta[b]['f0']) for i, a in enumerate(voices) for b in voices[i + 1:]]
        convs.put({'id': c['id'], 'ok': ok_all, 'plan': p['voices'], 'sig': sig, 'voices': voices, 'cls': p['cls'],
                   'f0gap': round(min(gaps), 2), 'sexes': [meta[v]['sex'] for v in voices]})
        log(c['id'], 'OK' if ok_all else 'DROPPED', p['cls'], voices)
        done += 1
    kept = sum(1 for r in convs.values() if r.get('ok'))
    log(f'conversations voiced: {kept} of {len(pl)}')
    return 0


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == 'plan':
        meta = voices_meta()
        pl, use = plan(meta)
        for p in pl:
            vs = [f"{v.split('.')[1]}({meta[v]['sex']},{meta[v]['f0']:.0f})" for v in p['voices']]
            print(p['id'], p['cls'], ' '.join(vs))
        print('use per voice:', sorted(use.values()))
        sys.exit(0)
    lim = int(args[args.index('--limit') + 1]) if '--limit' in args else None
    sys.exit(render(lim))
