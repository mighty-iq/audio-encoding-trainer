"""Earshot 1.2 plan D1 (R20 V6): party and bar scenes, built here from parts with clean licences:
- crowd babble recorded in real crowds: Freesound clips via MS-SNSD (CC0), only files no 1.1 bed uses (1.1 took
  Babble_1, 2, 4, 8 and 11), each layer the steadiest window of its file, looped, its rare full-scale spikes held
  18 dB over its RMS (limit());
- music: the pieces of music.py (CC BY / public domain), played into the room from a loudspeaker, its level ridden;
- low clatter synthesised here: glasses clinking, cutlery on plates, cups and mugs set down (damped inharmonic
  partials plus a short contact noise; a Poisson process of 0.4-2 a second, each event +-6 dB) - background
  texture well under the crowd, never a surprise event (those are the renderer's, CONTRACTS-v1.2 §2.2);
- rooms: synthetic responses (crowds.synth_rir) per layer and per clatter event (direct-to-reverberant ratio by
  distance), never a measured room a player may hold out (plan D3). The recorded babble keeps its own room.
Each scene is a 60-s seamless loop at -24 dBFS RMS (noise.py rules) with its level statistics in the manifest:
`lv` (L10/L50/L90 of 125-ms frames re the RMS, spread of 0.5-s levels, spectral centroid; crowds.bedstats) and
`mix` (each part's RMS re the scene's, dB). Category 'bar' (new kind) or 'party' (with the 1.1 party bed); tags
scene:<id>, venue:<id>. Pack 'scenes'.
Usage: python3 -I tools/audio/scenes.py
"""
import math
import sys
import zlib

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

sys.path.insert(0, __import__('os').path.dirname(__file__))
import crowds  # noqa: E402
import music  # noqa: E402
from common import CORPORA, SR, Log, Results, load_audio, rms_db, save_clip, wav_path  # noqa: E402
from noise import window  # noqa: E402

LOOP_S, XF = 60.0, crowds.XFADE_S
BABBLE = CORPORA / 'ms-snsd' / 'wav'
# scene id -> spec. babble: [(file, start s or None = steadiest window, dB)]; music: (music.PIECES id, start s or
# None, dB re the babble, distance m) or None; clatter: (events per s, dB re the babble, kinds); rt60 s.
SCENES = {
    'bar-jazz': {'cat': 'bar', 'text': 'jazz bar: a lively crowd, a jazz-funk band on the speakers, glasses',
                 'babble': [('Babble_3', None, 0.0), ('test_Babble_5', None, -3.0)],
                 'music': ('music-1', None, -4.0, 4.0), 'clatter': (0.8, -15.0, ['clink', 'clink', 'mug']),
                 'rt60': 0.7},
    'pub': {'cat': 'bar', 'text': 'busy pub: a packed crowd, no music, glasses and mugs',
            'babble': [('Babble_5', None, 0.0), ('test_Babble_1', None, -1.0), ('Babble_12', None, -3.0)],
            'music': None, 'clatter': (1.5, -13.0, ['clink', 'mug', 'mug', 'cup']), 'rt60': 0.8},
    'bar-wine': {'cat': 'bar', 'text': 'wine bar: a quieter crowd, strings on the speakers, glasses',
                 'babble': [('test_Babble_3', None, 0.0)],
                 'music': ('music-3', None, -6.0, 3.0), 'clatter': (0.5, -16.0, ['clink']), 'rt60': 0.6},
    'restaurant': {'cat': 'bar', 'text': 'restaurant: diners, an orchestra on the speakers, cutlery and plates',
                   'babble': [('test_Babble_4', 0.0, 0.0), ('Babble_9', None, -4.0)],
                   'music': ('music-2', 0.0, -9.0, 5.0), 'clatter': (2.0, -11.0, ['cutlery', 'cutlery', 'plate', 'cup']),
                   'rt60': 0.9},
    'beer-hall': {'cat': 'bar', 'text': 'beer hall: a very large crowd, a wind band, mugs',
                  'babble': [('Babble_6', None, 0.0), ('Babble_10', None, -1.0), ('test_Babble_6', None, -2.0)],
                  'music': ('music-4', None, -3.0, 8.0), 'clatter': (1.0, -12.0, ['mug', 'mug', 'clink']), 'rt60': 1.2},
    'terrace': {'cat': 'bar', 'text': 'cafe terrace: people at tables outside, a street trumpeter, cups',
                'babble': [('Babble_7', None, 0.0), ('test_Babble_2', None, -2.0)],
                'music': ('trumpet', None, -8.0, 8.0), 'clatter': (0.6, -14.0, ['cup', 'cutlery']), 'rt60': 0.25},
    'house-party': {'cat': 'party', 'text': 'house party: a dense crowd and loud music in a living room',
                    'babble': [('test_Babble_4', 60.5, 0.0), ('test_Babble_7', None, -2.0), ('test_Babble_8', None, -3.0)],
                    'music': ('music-1', 20.0, 0.0, 2.5), 'clatter': (0.7, -15.0, ['clink', 'cup']), 'rt60': 0.5},
}
# every babble file (or stretch: test_Babble_4 0-60.5 s and 60.5 s-end) is in one scene only, so no recorded
# stretch recurs under two bed ids (the bed scheduler counts hearings per bed, items/beds.js)
TRUMPET = 'sorohanro_-_solo-trumpet-06'          # Mihai Sorohan, CC BY 3.0 (librosa/data; a 5.3-s loop)


def looped(x, length, start=None):
    """`length` s of x: from `start` s (the file's later part only), else the steadiest window; a part shorter than
    `length` loops with a 0.5-s cross-fade."""
    n, f = int(length * SR), int(XF * SR)
    if start is not None:
        x = x[int(start * SR):]
    if len(x) >= n:
        a = 0 if start is not None or len(x) < n + f + SR else window(x, 0, 1, length + XF)
        return x[a:a + n].astype(np.float64)
    out = x.astype(np.float64)
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, f))
    while len(out) < n:
        out = np.concatenate([out[:-f], out[-f:] * (1 - ramp) + x[:f] * ramp, x[f:]])
    return out[:n]


def partials(rng, freqs, taus, amps, dur):
    t = np.arange(int(dur * SR)) / SR
    y = np.zeros(len(t))
    for f, tau, a in zip(freqs, taus, amps):
        if f < 7500:
            y += a * np.sin(2 * math.pi * f * t + rng.uniform(0, 2 * math.pi)) * np.exp(-t / tau)
    return y


def contact(rng, dur, lo, hi):
    n = int(dur * SR)
    sos = butter(2, [lo, hi], 'bandpass', fs=SR, output='sos')
    return sosfilt(sos, rng.standard_normal(n)) * np.exp(-np.arange(n) / (0.3 * n))


def clatter_event(kind, rng):
    """One synthetic clatter sound (16 kHz): partials of a struck glass, metal, ceramic or thick mug, with a short
    contact noise; energy below 7.5 kHz."""
    if kind == 'clink':                                    # glass on glass
        f0 = rng.uniform(1800, 3200)
        y = partials(rng, [f0, f0 * 2.32, f0 * 3.86], [0.12, 0.06, 0.03], [1.0, 0.5, 0.3], 0.45)
        c = contact(rng, 0.003, 2500, 7000) * 0.6
    elif kind == 'cutlery':                                # metal on a plate
        f0 = rng.uniform(2500, 4200)
        y = partials(rng, [f0, f0 * 1.41, f0 * 1.83], [0.04, 0.03, 0.02], [0.6, 0.5, 0.4], 0.2)
        c = contact(rng, 0.006, 2000, 7000)
    elif kind == 'plate':                                  # ceramic set down
        f0 = rng.uniform(700, 1400)
        y = partials(rng, [f0, f0 * 1.7, f0 * 2.6], [0.06, 0.04, 0.025], [1.0, 0.6, 0.3], 0.25)
        c = contact(rng, 0.01, 300, 3000)
    elif kind == 'cup':                                    # cup on saucer
        f0 = rng.uniform(1500, 2400)
        y = partials(rng, [f0, f0 * 2.1], [0.05, 0.025], [0.8, 0.4], 0.2)
        c = contact(rng, 0.004, 1000, 5000) * 0.7
    else:                                                  # 'mug': thick glass mug on wood
        f0 = rng.uniform(500, 1100)
        y = partials(rng, [f0, f0 * 2.4, f0 * 3.9], [0.04, 0.025, 0.015], [1.0, 0.5, 0.3], 0.2)
        c = contact(rng, 0.012, 150, 2500) * 1.2
    y[:len(c)] += c
    return y / max(1e-9, np.sqrt(np.mean(y[:int(0.05 * SR)] ** 2)))


def clatter_layer(rate, kinds, length, rt60, rng):
    n = int(length * SR)
    out = np.zeros(n + SR)
    t = rng.exponential(1.0 / rate)
    while t < length:
        e = clatter_event(kinds[int(rng.integers(len(kinds)))], rng) * 10 ** (rng.uniform(-6, 6) / 20)
        dist = rng.uniform(1.5, 8.0)
        h = crowds.synth_rir(rt60, 6.0 - 12.0 * (dist - 1.0) / 7.0, int(rng.integers(1 << 31)), length=0.6 + rt60)
        w = fftconvolve(e, h) / dist
        i = int(t * SR)
        m = min(len(w), len(out) - i)
        out[i:i + m] += w[:m]
        t += rng.exponential(1.0 / rate)
    return out[:n]


def music_layer(spec, length, rt60, rng):
    pid, start, _, dist = spec
    if pid == 'trumpet':
        x = music.load(TRUMPET)
    else:
        x = music.trim_quiet(music.load(music.PIECES[pid][0]))
    x = music.ride(x)
    m = looped(x, length, start)
    h = crowds.synth_rir(rt60, 6.0 - 12.0 * (dist - 1.0) / 7.0, int(rng.integers(1 << 31)), length=0.6 + 1.6 * rt60)
    return fftconvolve(m, h)[:len(m)]


def limit(x, ceil_rel_db=18.0):
    """Peak limiter for rare spikes (some MS-SNSD babble clips reach full scale, 25-29 dB over their RMS): the
    gain that holds |x| under RMS + `ceil_rel_db`, spread over +-2.5 ms and smoothed with a 5-ms Hann window, so
    only the spikes are touched."""
    from scipy.ndimage import minimum_filter1d
    x = np.asarray(x, dtype=np.float64)
    t = 10 ** ((rms_db(x) + ceil_rel_db) / 20)
    g = np.minimum(1.0, t / np.maximum(np.abs(x), 1e-12))
    if g.min() >= 1.0:
        return x
    g = minimum_filter1d(g, size=int(0.005 * SR) + 1)
    w = np.hanning(int(0.005 * SR) + 1)
    g = np.convolve(g, w / w.sum(), mode='same')
    return x * np.minimum(g, 1.0)


def at_db(x, db):
    return x * 10 ** ((db - rms_db(x)) / 20)


def main():
    log = Log('scenes')
    beds = Results('beds')
    length = LOOP_S + XF
    for sid, sp in SCENES.items():
        cid = f'synth.scene.bed.{sid}'
        if beds.get(cid, {}).get('ok') and wav_path(cid).exists():
            continue
        rng = np.random.default_rng(zlib.crc32(f'earshot-scene-{sid}'.encode()))
        parts = {}
        bab = np.zeros(int(length * SR))
        for f, start, db in sp['babble']:
            bab += at_db(limit(looped(load_audio(BABBLE / f'{f}.wav'), length, start)), -30.0 + db)
        parts['babble'] = bab
        if sp['music']:
            parts['music'] = at_db(music_layer(sp['music'], length, sp['rt60'], rng), rms_db(bab) + sp['music'][2])
        rate, cdb, kinds = sp['clatter']
        parts['clatter'] = at_db(clatter_layer(rate, kinds, length, sp['rt60'], rng), rms_db(bab) + cdb)
        y = crowds.loop(sum(parts.values()))
        g = crowds.LEVEL - rms_db(sum(parts.values())[:int(LOOP_S * SR)])
        mix = {k: round(rms_db(v[:int(LOOP_S * SR)]) + g - crowds.LEVEL, 1) for k, v in parts.items()}
        st = crowds.bedstats(y)
        pk = float(np.max(np.abs(y)))
        if pk > 10 ** (-1 / 20):
            log(f'scene {sid}: peak {20 * math.log10(pk):.1f} dBFS above -1; not kept')
            continue
        save_clip(cid, y)
        src = '; '.join([f'{f} ({db:+.0f} dB)' for f, _, db in sp['babble']] +
                        ([f"music {sp['music'][0]} at {sp['music'][3]} m"] if sp['music'] else []) +
                        [f'clatter {rate}/s {"/".join(sorted(set(kinds)))}', f'room RT60 {sp["rt60"]} s'])
        beds.put({'id': cid, 'src': 'synth', 'voice': 'scene', 'kind': 'bed', 'ok': True, 'text': sp['text'],
                  'words': [], 'bed': sp['cat'], 'dur': round(len(y) / SR, 3), 'adb': round(rms_db(y), 2),
                  'pack': 'scenes', 'set': 'train', 'tags': ['loop', sp['cat'], f'scene:{sid}', f'venue:{sid}'],
                  'lv': st, 'mix': mix, 'source': src,
                  'music': (music.PIECES[sp['music'][0]][1] if sp['music'] and sp['music'][0] != 'trumpet' else
                            ('sorohan' if sp['music'] else None))})
        log(f'scene {sid}: mix {mix} lv {st} peak {20 * math.log10(pk):.1f} dBFS')
    return 0


if __name__ == '__main__':
    np.seterr(all='ignore')
    sys.exit(main())
