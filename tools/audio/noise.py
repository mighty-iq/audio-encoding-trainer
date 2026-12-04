"""Background beds: loopable ambiences cut from MS-SNSD (DEMAND scenes, CC BY-SA 3.0; Freesound clips, CC0)
and a party bed made here (a synthetic club beat under CC0 crowd babble). Each bed is a seamless loop (the
tail is cross-faded into the head), normalised to -24 dBFS RMS; the manifest `adb` of a bed holds its RMS
level and `bed` its category (babble, cafe, party, street, station, hall, hum). One café bed from a scene
never used in training is kept for the Story probe (set 'probe', 10 s, unchanged since 1.0).
1.1 (plan D4, A1): the 1.0 training loops (10 s each, heard on every Far trial) are replaced by 20 beds of 60 s
from 15 recordings, several non-overlapping windows from the longer scenes, so a stretch of a recorded bed recurs
far less often (a recurring noise is learned in about 4-10 hearings and remembered for weeks: Agus et al. 2010,
docs/research/v1.1/R11 §5). Training beds are coded at 16 kbps (pack.py; band limit about 5 kHz, measured in
docs/dev/STIMULI.md), the probe bed stays at 24 kbps.
Usage: python3 -I tools/audio/noise.py
"""
import math
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import CORPORA, SR, Log, Results, load_audio, rms_db, save_clip, wav_path  # noqa: E402

LOOP_S, XFADE_S, LEVEL = 10.0, 0.5, -24.0
# bed id -> (MS-SNSD file, pseudo-voice, preferred start s, category, set). DEMAND scene names: Cafe = SCAFE,
# CafeTeria = PCAFETER, Restaurant = PRESTO, Station = PSTATION, Square = SPSQUARE, Traffic = STRAFFIC, Metro = TMETRO.
SCENES = {
    'cafe': ('Cafe_1', 'demand', 40.0, 'cafe', 'train'),
    'hall': ('CafeTeria_1', 'demand', 60.0, 'hall', 'train'),
    'street': ('Traffic_1', 'demand', 70.0, 'street', 'train'),
    'square': ('Square_1', 'demand', 20.0, 'street', 'train'),
    'station': ('Station_1', 'demand', 50.0, 'station', 'train'),
    'metro': ('Metro_1', 'demand', 25.0, 'station', 'train'),
    'babble': ('Babble_1', 'freesound', 0.0, 'babble', 'train'),
    'hum': ('AirConditioner_1', 'freesound', 2.0, 'hum', 'train'),
    'cafe-probe': ('Restaurant_1', 'demandprobe', 100.0, 'cafe', 'probe'),
}


def evenness(x):
    """Spread of 0.5-s RMS levels (dB); lower = steadier bed."""
    n = SR // 2
    lv = [rms_db(x[i:i + n]) for i in range(0, len(x) - n, n)]
    return float(np.std(lv))


def best_start(x, want, length):
    """Steadiest window near the preferred start (search +-30 s in 5-s steps)."""
    n = int(length * SR)
    cands = []
    for s in np.arange(max(0.0, want - 30), want + 31, 5.0):
        a = int(s * SR)
        if a + n <= len(x):
            cands.append((evenness(x[a:a + n]), a))
    return min(cands)[1] if cands else 0


def make_loop(x):
    n, f = int(LOOP_S * SR), int(XFADE_S * SR)
    seg = x[:n + f].astype(np.float64)
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, f))
    head = seg[:f] * ramp + seg[n:n + f] * (1 - ramp)    # tail fades into the head
    y = np.concatenate([head, seg[f:n]])
    return (y * 10 ** ((LEVEL - rms_db(y)) / 20)).astype(np.float32)


def club_beat(seed=7, length=None):
    """Four-on-the-floor kick, off-beat hats and a simple bass line at 124 bpm (synthesised, original). With a
    `length` (s), the pattern is made 2 s longer and the overflow is folded onto the start, so a length of whole
    beats (60 s = 124 beats) loops seamlessly."""
    if length:
        n = int(round(length * SR))
        z = _beat(seed, length + 2.0)
        y = z[:n].copy()
        y[:len(z) - n] += z[n:]
        return (y * 10 ** ((LEVEL - rms_db(y)) / 20)).astype(np.float32)
    return _beat(seed, LOOP_S)


def _beat(seed, secs):
    rng = np.random.default_rng(seed)
    n = int(round(secs * SR))
    beat = 60.0 / 124
    y = np.zeros(n)
    t = np.arange(int(0.35 * SR)) / SR
    kick = np.sin(2 * math.pi * (50 + 90 * np.exp(-t * 30)) * t) * np.exp(-t * 9)
    th = np.arange(int(0.06 * SR)) / SR
    hat = rng.standard_normal(len(th)) * np.exp(-th * 70)
    hat = np.diff(np.concatenate([[0], hat]))                  # crude high-pass
    bass_notes = [55.0, 55.0, 65.4, 49.0]
    k = 0
    pos = 0.0
    while pos < secs:
        i = int(round(pos * SR))
        y[i:i + len(kick)] += kick[:max(0, min(len(kick), n - i))]
        j = int((pos + beat / 2) * SR)
        if j < n:
            y[j:j + len(hat)] += 0.25 * hat[:max(0, min(len(hat), n - j))]
        f0 = bass_notes[(k // 4) % 4]
        tb = np.arange(int(beat * 0.45 * SR)) / SR
        bass = 0.35 * np.sign(np.sin(2 * math.pi * f0 * tb)) * np.exp(-tb * 4)
        jb = int((pos + beat / 2) * SR)
        if jb < n:
            y[jb:jb + len(bass)] += bass[:max(0, min(len(bass), n - jb))]
        pos += beat
        k += 1
    # light low-pass of the square bass by a moving average
    y = np.convolve(y, np.ones(4) / 4, 'same')
    return (y * 10 ** ((LEVEL - rms_db(y)) / 20)).astype(np.float32)


def put(res, cid, src, vid, bed, cat, set_, y, log, source=''):
    save_clip(cid, y)
    res.put({'id': cid, 'src': src, 'voice': vid, 'kind': 'bed', 'text': bed, 'words': [], 'ok': True,
             'bed': cat, 'dur': round(len(y) / SR, 3), 'adb': round(rms_db(y), 2),
             'pack': 'probe' if set_ == 'probe' else 'beds', 'set': set_, 'tags': ['loop', cat], 'source': source})
    log(f'bed {bed} ({cat}, {set_}): {source} evenness {evenness(y):.2f} dB')


# 1.1 training beds: id -> (MS-SNSD file, pseudo-voice, category, scene, window k of n). Windows: the file is split
# into n equal regions and the steadiest 60.5-s stretch of region k is looped (non-overlapping by construction).
LOOP2_S = 60.0
BEDS2 = {
    'cafe-1': ('Cafe_1', 'demand', 'cafe', 'SCAFE', 0, 4), 'cafe-2': ('Cafe_1', 'demand', 'cafe', 'SCAFE', 1, 4),
    'cafe-3': ('Cafe_1', 'demand', 'cafe', 'SCAFE', 2, 4), 'cafe-4': ('Cafe_1', 'demand', 'cafe', 'SCAFE', 3, 4),
    'hall-1': ('CafeTeria_1', 'demand', 'hall', 'PCAFETER', 0, 3),
    'hall-2': ('CafeTeria_1', 'demand', 'hall', 'PCAFETER', 1, 3),
    'hall-3': ('CafeTeria_1', 'demand', 'hall', 'PCAFETER', 2, 3),
    'street-1': ('Traffic_1', 'demand', 'street', 'STRAFFIC', 0, 2),
    'street-2': ('Traffic_1', 'demand', 'street', 'STRAFFIC', 1, 2),
    'square-1': ('Square_1', 'demand', 'street', 'SPSQUARE', 0, 1),
    'station-1': ('Station_1', 'demand', 'station', 'PSTATION', 0, 1),
    'metro-1': ('Metro_1', 'demand', 'station', 'TMETRO', 0, 1),
    'bus-1': ('Bus_1', 'demand', 'station', 'TBUS', 0, 1),
    'living-1': ('LivingRoom_1', 'demand', 'hum', 'DLIVING', 0, 1),
    'office-1': ('Office_1', 'demand', 'hum', 'OOFFICE', 0, 1),
    'kitchen-1': ('Kitchen_1', 'demand', 'hum', 'DKITCHEN', 0, 1),
    'babble-1': ('Babble_8', 'freesound', 'babble', 'crowd', 0, 2),
    'babble-2': ('Babble_8', 'freesound', 'babble', 'crowd', 1, 2),
    'babble-3': ('Babble_11', 'freesound', 'babble', 'crowd', 0, 1),
}
# Fix round 3 (RV11-science L6, ruling R7): more recorded seconds, so a recording can play on about 45 % of Far and Echo
# trials while no half-second is heard more than 4 times a fortnight (the 1.1 dose hears about 8,400 s of beds a
# fortnight; docs/dev/STIMULI.md). 16 more beds of 60 s from the same scenes, each window placed (start in s) clear of
# the windows above, and from three scenes not used before (Park, Hallway; Babble_1 and Babble_4); the probe scene
# (Restaurant) stays out of training. Windows whose 0.5-s levels spread more than 5 dB (evenness) were moved: Metro_1
# at 90 s (6.1 dB) to 229.5 s (4.2 dB); Bus_1 has no steady window left beside bus-1, so its second bed became
# station-4 (0.9 dB).
BEDS3_DROPPED = ['bus-2']
BEDS3 = {
    'station-2': ('Station_1', 'demand', 'station', 'PSTATION', 100.0), 'station-3': ('Station_1', 'demand', 'station', 'PSTATION', 170.0),
    'metro-2': ('Metro_1', 'demand', 'station', 'TMETRO', 229.5), 'metro-3': ('Metro_1', 'demand', 'station', 'TMETRO', 160.0),
    'station-4': ('Station_1', 'demand', 'station', 'PSTATION', 238.5),
    'kitchen-2': ('Kitchen_1', 'demand', 'hum', 'DKITCHEN', 75.0), 'kitchen-3': ('Kitchen_1', 'demand', 'hum', 'DKITCHEN', 145.0),
    'living-2': ('LivingRoom_1', 'demand', 'hum', 'DLIVING', 110.0),
    'office-2': ('Office_1', 'demand', 'hum', 'OOFFICE', 5.0), 'office-3': ('Office_1', 'demand', 'hum', 'OOFFICE', 75.0),
    'hallway-1': ('Hallway_1', 'demand', 'hum', 'OHALLWAY', 10.0),
    'square-2': ('Square_1', 'demand', 'street', 'SPSQUARE', 5.0), 'street-3': ('Traffic_1', 'demand', 'street', 'STRAFFIC', 10.0),
    'park-1': ('Park_1', 'demand', 'street', 'NPARK', 10.0),
    'babble-4': ('Babble_1', 'freesound', 'babble', 'crowd', 10.0), 'babble-5': ('Babble_4', 'freesound', 'babble', 'crowd', 4.0),
}
PARTY_S = 128 * 60 / 124     # 128 beats at 124 bpm (8 cycles of the 16-beat bass line) = 61.9 s
V1_TRAIN = ['cafe', 'hall', 'street', 'square', 'station', 'metro', 'babble', 'hum']   # 1.0 loops, superseded


def window(x, k, n, length):
    """Steadiest window of `length` s inside region k of n (search in 2.5-s steps)."""
    m = int(length * SR)
    reg = len(x) // n
    a0, a1 = k * reg, min(len(x), (k + 1) * reg) - m
    cands = [(evenness(x[a:a + m]), a) for a in range(a0, max(a0, a1) + 1, int(2.5 * SR))]
    return min(cands)[1]


def make_loop_n(x, loop_s):
    n, f = int(loop_s * SR), int(XFADE_S * SR)
    seg = x[:n + f].astype(np.float64)
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, f))
    y = np.concatenate([seg[:f] * ramp + seg[n:n + f] * (1 - ramp), seg[f:n]])
    return (y * 10 ** ((LEVEL - rms_db(y)) / 20)).astype(np.float32)


def put2(res, cid, src, vid, bed, cat, scene, y, log, source):
    save_clip(cid, y)
    res.put({'id': cid, 'src': src, 'voice': vid, 'kind': 'bed', 'text': bed, 'words': [], 'ok': True,
             'bed': cat, 'dur': round(len(y) / SR, 3), 'adb': round(rms_db(y), 2), 'pack': 'beds', 'set': 'train',
             'tags': ['loop', cat, f'scene:{scene}'], 'source': source})
    log(f'bed {bed} ({cat}, {scene}): {source} evenness {evenness(y):.2f} dB')


def main():
    log = Log('beds')
    res = Results('beds')
    # the probe bed (1.0, unchanged)
    bed, (fname, vid, start, cat, set_) = 'cafe-probe', SCENES['cafe-probe']
    cid = f'ms-snsd.{vid}.bed.{bed}'
    if not (res.get(cid, {}).get('ok') and wav_path(cid).exists()):
        x = load_audio(CORPORA / 'ms-snsd' / 'wav' / f'{fname}.wav')
        a = best_start(x, start, LOOP_S + XFADE_S)
        put(res, cid, 'ms-snsd', vid, bed, cat, set_, make_loop(x[a:]), log, f'{fname}.wav @ {a / SR:.1f} s')
    # 1.0 training loops leave the build
    for b in V1_TRAIN:
        for vid in ('demand', 'freesound'):
            old = res.get(f'ms-snsd.{vid}.bed.{b}')
            if old and old.get('ok'):
                res.put(dict(old, ok=False, note='superseded by the 1.1 60-s beds'))
    old = res.get('synth.earshot.bed.party')
    if old and old.get('ok'):
        res.put(dict(old, ok=False, note='superseded by the 1.1 60-s beds'))
    cache = {}
    for bed, (fname, vid, cat, scene, k, n) in BEDS2.items():
        cid = f'ms-snsd.{vid}.bed.{bed}'
        if res.get(cid, {}).get('ok') and wav_path(cid).exists():
            continue
        x = cache.setdefault(fname, load_audio(CORPORA / 'ms-snsd' / 'wav' / f'{fname}.wav'))
        a = window(x, k, n, LOOP2_S + XFADE_S)
        put2(res, cid, 'ms-snsd', vid, bed, cat, scene, make_loop_n(x[a:], LOOP2_S), log,
             f'{fname}.wav @ {a / SR:.1f} s')
    for bed in BEDS3_DROPPED:
        old = res.get(f'ms-snsd.demand.bed.{bed}')
        if old and old.get('ok'):
            res.put(dict(old, ok=False, note='uneven window (0.5-s levels spread over 5 dB); replaced'))
    for bed, (fname, vid, cat, scene, start) in BEDS3.items():
        cid = f'ms-snsd.{vid}.bed.{bed}'
        old = res.get(cid, {})
        if old.get('ok') and old.get('source') == f'{fname}.wav @ {start:.1f} s' and wav_path(cid).exists():
            continue
        x = cache.setdefault(fname, load_audio(CORPORA / 'ms-snsd' / 'wav' / f'{fname}.wav'))
        a = int(start * SR)
        assert a + int((LOOP2_S + XFADE_S) * SR) <= len(x), (bed, start, len(x) / SR)
        put2(res, cid, 'ms-snsd', vid, bed, cat, scene, make_loop_n(x[a:], LOOP2_S), log, f'{fname}.wav @ {a / SR:.1f} s')
    cid = 'synth.earshot.bed.party-1'
    if not (res.get(cid, {}).get('ok') and wav_path(cid).exists()):
        beat = club_beat(length=PARTY_S)                 # whole bass cycles: seamless at the loop point
        crowd = load_audio(CORPORA / 'ms-snsd' / 'wav' / 'Babble_2.wav')
        a = window(crowd, 0, 1, PARTY_S + XFADE_S)
        crowd = make_loop_n(crowd[a:], PARTY_S)
        y = beat[:len(crowd)] + crowd * 10 ** (-2 / 20)
        y = (y * 10 ** ((LEVEL - rms_db(y)) / 20)).astype(np.float32)
        put2(res, cid, 'synth', 'earshot', 'party-1', 'party', 'party', y, log,
             f'club beat (generated) + Babble_2.wav @ {a / SR:.1f} s')


if __name__ == '__main__':
    main()
