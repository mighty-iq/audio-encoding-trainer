"""R14 crossed sets at build time (CONTRACTS-v1.1 §7; content in content_r14.py): which rendered rows ship and the
vocab entries they give.

Rows are matched to the plan by (source, voice, text), so a clip rendered under an alternative id (another pause or
speed) counts, and a clip whose text the plan no longer holds is left out. A set ships only when it is complete,
because an incomplete crossing gives a cue with fewer than four answers:
- Crowd, Far, Strange: a voice ships when all 16 of its crossed items are rendered (Far's two room cues follow it);
- Repair: a frame ships when at least four of its six candidate endings are rendered and timed; the four whose lost
  stretches (word times of the slot word) are closest in length ship (fix round 4, S11b-03: the gap's length must
  not tell the ending), the others become the six-option step's extra options (vocab sixExtra);
- Echo: a fact frame ships with at least four of its six values; a voice ships with its caller frame and at least two
  other frames.
The 1.0/1.1 items these sets replace (call-sign phrases, Far phrases, SUS, Repair and Echo sentences without the tag
'r14') are retired: their renders stay in the databases but never ship.
"""
import collections

import content_r14 as R

RETIRED_TAGS = {'callsign', 'sus', 'repair', 'echo', 'far'}
SRC = {'piper': 'piper-libritts'}


def retired(row):
    tags = set(row.get('tags') or [])
    return 'r14' not in tags and bool(tags & RETIRED_TAGS)


def _plan():
    """{(src, voice, text): (exercise, set key, info)} for every planned R14 item."""
    out = {}
    for it in R.crowd_items():
        out[('kokoro', it['voice'], it['text'])] = ('crowd', it['voice'], it)
    for it in R.crowd_twin_items():
        out[('kokoro', it['voice'], it['text'])] = ('twin', it['voice'], it)
    for it in R.far_items():
        out[('piper-libritts', it['voice'], it['text'])] = ('far', it['voice'], it)
    for c in R.far_cue_items():
        out[('piper-libritts', c['voice'], c['text'])] = ('farcue', c['voice'], c)
    for it in R.sus_items():
        out[(it['src'], it['voice'], it['text'])] = ('strange', it['voice'], it)
    for it in R.repair_items():
        out[('piper-libritts', it['voice'], it['text'])] = ('repair', (it['voice'], it['frame']), it)
    for it in R.echo_items():
        out[('piper-libritts', it['voice'], it['text'])] = ('echo', (it['voice'], it['fact']), it)
    return out


def select(rows):
    """(rows to ship: one per planned item of a complete set, report). `rows`: render-database rows (ok, with WAVs)
    tagged 'r14'; other rows are returned unchanged by the caller."""
    plan = _plan()
    need = collections.Counter((v[0], v[1]) for v in plan.values() if v[0] in ('crowd', 'far', 'strange'))
    got, by_key = collections.defaultdict(dict), {}
    for r in sorted(rows, key=lambda r: (len(r['id']), r['id'])):      # the main id before its alternatives
        k = (r['src'], r['voice'], r['text'])
        if k not in plan or k in by_key:
            continue
        by_key[k] = r
        ex, sk, _ = plan[k]
        got[(ex, sk)][k] = r
    keep, report = [], {'complete': collections.Counter(), 'dropped': [], 'repair_ratio': {}}
    voices_ok, crowd_ok = set(), set()
    for (ex, sk), items in sorted(got.items(), key=lambda x: str(x[0])):
        if ex == 'repair':
            chosen, ratio = repair_choice([(r, plan[k][2]) for k, r in items.items()])
            if chosen is None:
                report['dropped'].append(f'repair {sk}: {ratio} of {R.REPAIR_SHIP} timed endings rendered')
                continue
            keep += chosen
            report['complete']['repair'] += 1
            report['repair_ratio'][f'{sk[0]} | {sk[1]}'] = ratio
        elif ex in ('crowd', 'far', 'strange'):
            if len(items) == need[(ex, sk)]:
                keep += items.values()
                report['complete'][ex] += 1
                if ex == 'far':
                    voices_ok.add(sk)
                if ex == 'crowd':
                    crowd_ok.add(sk)
            else:
                report['dropped'].append(f'{ex} {sk}: {len(items)} of {need[(ex, sk)]} rendered')
    for (ex, sk), items in got.items():                                   # Far's room cues follow their voice
        if ex == 'farcue' and sk in voices_ok:
            keep += items.values()
        if ex == 'twin' and sk in crowd_ok:                               # Crowd's twin-only phrases too
            keep += items.values()
            report['complete']['twin'] += 1
    echo = collections.defaultdict(dict)
    for (ex, sk), items in got.items():
        if ex == 'echo' and len(items) >= 4:
            echo[sk[0]][sk[1]] = items
        elif ex == 'echo':
            report['dropped'].append(f'echo {sk}: {len(items)} values rendered (4 needed)')
    for v, facts in echo.items():
        if 'caller' in facts and len(facts) >= 3:
            for items in facts.values():
                keep += items.values()
            report['complete']['echo'] += 1
        else:
            report['dropped'].append(f'echo {v}: facts {sorted(facts)} (a caller and two more needed)')
    return keep, report


def lost_len(row, key):
    """Length in s of the word at `key` as the gap will cover it (its word times), or None when untimed."""
    wt = row.get('wt')
    if not wt or key >= len(wt) or not wt[key]:
        return None
    d = wt[key][1] - wt[key][0]
    return d if d > 0 else None


def repair_choice(cands):
    """(rows to ship, longest/shortest ratio) for one Repair frame of one voice: of the rendered and timed candidates,
    the REPAIR_SHIP whose lost stretches are closest in length (the narrowest window of the sorted lengths; ties: the
    earlier candidates of the content list). (None, number timed) when too few."""
    timed = []
    for r, it in cands:
        d = lost_len(r, it['key'])
        if d is not None:
            timed.append((d, it['set'].index(it['keyword']), r))
    k = R.REPAIR_SHIP
    if len(timed) < k:
        return None, len(timed)
    timed.sort(key=lambda x: (x[0], x[1]))
    best = min(range(len(timed) - k + 1), key=lambda i: (timed[i + k - 1][0] / timed[i][0], sum(x[1] for x in timed[i:i + k])))
    win = timed[best:best + k]
    return [x[2] for x in win], round(win[-1][0] / win[0][0], 3)


def vocab(man):
    """The R14 vocab entries from the manifest pack.py wrote: phrases (Far), sus, repair, echo14 (+ echo = [],
    echoValues) and the crossed families as mutual neighbours. None when the manifest holds no R14 clips."""
    from common import norm_words
    plan = _plan()
    clips = {}
    for cid, e in man['clips'].items():
        if 'r14' in (e.get('tags') or []):
            src, v = e['voice'].split('.', 1)
            clips[(src, v, e['text'])] = cid
    if not clips:
        return None
    vid = lambda src, v: f'{src}.{v}'                                     # noqa: E731
    phrases, sus, repair, echo, fams = [], [], [], collections.defaultdict(dict), []
    for it in R.far_items():
        cid = clips.get(('piper-libritts', it['voice'], it['text']))
        if cid:
            phrases.append({'id': man['clips'][cid]['item'], 'text': it['text'], 'words': it['words'], 'keys': it['keys'],
                            'voice': vid('piper-libritts', it['voice']), 'frame': it['frame']})
    for it in R.sus_items():
        cid = clips.get((it['src'], it['voice'], it['text']))
        if cid:
            sus.append({'id': man['clips'][cid]['item'], 'text': it['text'], 'words': it['words'], 'keys': it['keys'],
                        'keywords': it['keywords'], 'slots': it['slots'], 'voice': vid(it['src'], it['voice'])})
    shipped = collections.defaultdict(list)                              # (voice, frame) -> the endings that ship
    for it in R.repair_items():
        if clips.get(('piper-libritts', it['voice'], it['text'])):
            shipped[(it['voice'], it['frame'])].append(it['keyword'])
    six = R.six_extras()                                                 # S11b-04: the six-option step's extras
    for it in R.repair_items():
        cid = clips.get(('piper-libritts', it['voice'], it['text']))
        if cid:
            got = shipped[(it['voice'], it['frame'])]
            extra = [w for w in it['set'] if w not in got]
            six[it['keyword']] = extra
            repair.append({'id': man['clips'][cid]['item'], 'text': it['text'], 'words': it['words'], 'key': it['key'],
                           'keyword': it['keyword'], 'pred': it['pred'], 'frame': it['frame'], 'set': got,
                           # class-constrained endings fit the sentence ('context' foils); rhyming ones are sound-alikes
                           'alts': [w for w in got if w != it['keyword']] if it['pred'] == 'hi' else [],
                           'extra': extra, 'foils': [], 'voice': vid('piper-libritts', it['voice']), 'lose': [it['key']]})
    for it in R.echo_items():
        cid = clips.get(('piper-libritts', it['voice'], it['text']))
        if cid:
            e = echo[vid('piper-libritts', it['voice'])]
            f = e.setdefault(it['fact'], {'fact': it['fact'], 'cat': it['cat'], 'q': it['q'], 'frame': it['frame'], 'values': []})
            f['values'].append({'value': it['value'], 'clip': cid, 'words': it['words'], 'span': it['span']})
    echo14 = [{'voice': v, 'facts': [facts[f] for f in R.ECHO_ORDER if f in facts]} for v, facts in sorted(echo.items())]
    values = collections.defaultdict(list)
    for e in echo14:
        for f in e['facts']:
            for x in f['values']:
                if x['value'] not in values[f['cat']]:
                    values[f['cat']].append(x['value'])
    # the crossed families: each word's sound-alike partners in the app's neighbour lists
    # (fix round 4: with the six-option step's rhyming extras, which are sound-alikes of the family too)
    for c, d in sorted({d['cohort']: d for d in R.crowd_plan().values()}.items()):
        fams.append(d['words'] + R.CROWD_EXTRA.get(c, []))
    for d in R.far_plan().values():
        fams += [R.FAR_FAMILIES[d['a']] + R.FAR_EXTRA.get(d['a'], []), R.FAR_FAMILIES[d['b']] + R.FAR_EXTRA.get(d['b'], [])]
    for d in R.sus_plan().values():
        fams += [R.SUS_FAMILIES[d['s']] + R.SUS_EXTRA.get(d['s'], []), R.SUS_FAMILIES[d['o']] + R.SUS_EXTRA.get(d['o'], [])]
    for frames in R.repair_plan().values():
        fams += [ends for pred, _, ends in frames if pred == 'lo']        # all six rhymes of a 'lo' frame
    used = {w for f in fams for w in f} | {it['keyword'] for it in repair}
    return {'phrases': phrases, 'sus': sus, 'repair': repair, 'echo14': echo14, 'echo': [], 'echoValues': dict(values),
            'families': [sorted({x for w in f for x in norm_words(w)}) for f in fams],
            'sixExtra': {w: e for w, e in sorted(six.items()) if e and w in used}}
