"""How often a simulated daily player hears the same half-second of a recorded bed in a fortnight (plan M3 check;
A1: a recurring noise is learned in about 4-10 hearings and remembered for weeks, Agus et al. 2010, R11 §5).

Beds come from the manifest (training beds, by category). A profile says how many trials a day each exercise plays,
how long a trial's bed runs and which categories it draws (js/engine/items: far.js BEDS by room size, echo.js 'cafe'
at low variety, crowd.js babble/cafe/hum mid variety; live babble and synthetic noise are not recorded beds). The
offset policy is the renderer's (`random`: uniform offset, js/audio/render-prep.js ambience) or a scheduler the
engine could use (`least`: the offset whose half-seconds this player has heard least, per bed; `pool`: the same
over every bed of every category). Reports the most-heard and the 99th-percentile half-second per category.
Usage: python3 -I tools/audio/bed_exposure.py   (writes ../stimwork/bed_exposure.json for report.py)
"""
import json
import random
import sys

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import WORK  # noqa: E402

STEP = 0.5
DAYS = 14
# trials a day that carry a recorded bed, bed seconds per trial, categories drawn (uniformly) per trial
ALL = ['cafe', 'hall', 'street', 'station', 'hum', 'babble', 'party']
PROFILES = {
    '1.0 dose (20 trials per exercise)': [('far', 20, 5.0, ['hum', 'cafe', 'babble', 'station', 'hall']),
                                          ('echo', 20, 6.5, ['cafe']), ('crowd', 7, 3.0, ['cafe', 'hum'])],
    '1.1 dose (B1: 60 + 40 + 40 trials)': [('far', 60, 5.0, ['hum', 'cafe', 'babble', 'station', 'hall']),
                                           ('echo', 40, 6.5, ['cafe']), ('crowd', 13, 3.0, ['cafe', 'hum'])],
    '1.1 dose, recorded bed on 45 % of Far and Echo trials, any category': [
        ('far', 27, 5.0, ALL), ('echo', 18, 6.5, ALL), ('crowd', 13, 3.0, ['cafe', 'hum'])],
}


def simulate(beds, profile, policy, seed=1):
    rng = random.Random(seed)
    cnt = {b: [0] * max(1, int(round(d / STEP))) for b, (_, d) in beds.items()}
    cats = {}
    for b, (c, _) in beds.items():
        cats.setdefault(c, []).append(b)
    for _ in range(DAYS):
        for _, n, secs, want in profile:
            for _ in range(n):
                have = [c for c in want if c in cats]
                if not have:
                    continue
                k = int(round(secs / STEP))
                if policy == 'pool':
                    choices = [b for c in have for b in cats[c]]
                else:
                    choices = cats[rng.choice(have)]
                if policy == 'random':
                    b = rng.choice(choices)
                    o = rng.randrange(len(cnt[b]))
                else:
                    best = None
                    for b2 in choices:
                        a = cnt[b2]
                        for o2 in range(len(a)):
                            s = sum(a[(o2 + j) % len(a)] for j in range(k))
                            if best is None or s < best[0]:
                                best = (s, b2, o2)
                    _, b, o = best
                a = cnt[b]
                for j in range(k):
                    a[(o + j) % len(a)] += 1
    out = {}
    for c, bs in cats.items():
        v = sorted(x for b in bs for x in cnt[b])
        if any(v):
            out[c] = {'max': v[-1], 'p99': v[int(0.99 * (len(v) - 1))], 'mean': round(sum(v) / len(v), 2),
                      'seconds': round(sum(beds[b][1] for b in bs))}
    return out


def main():
    man = json.load(open(WORK / 'manifest.json'))['clips']
    beds = {cid: (e['bed'], e['dur']) for cid, e in man.items() if e['kind'] == 'bed' and e['set'] == 'train'}
    res = {}
    for name, prof in PROFILES.items():
        for pol in ('random', 'least', 'pool'):
            res[f'{name} | {pol}'] = simulate(beds, prof, pol)
            print(name, pol, json.dumps(res[f'{name} | {pol}']))
    json.dump({'step': STEP, 'days': DAYS, 'profiles': {k: [list(x) for x in v] for k, v in PROFILES.items()},
               'results': res}, open(WORK / 'bed_exposure.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
