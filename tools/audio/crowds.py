"""Earshot 1.2 plan D1 (R20 V6): other-language crowds as 60-s beds, built like the 1.1 beds (seamless loops, the
tail cross-faded into the head, -24 dBFS RMS; noise.py) from synthetic talkers (content_babble_lang.py).

Steps (each resumable):
1. render: every planned sentence (5 languages x 6 talkers x 8 sentences) with Kokoro-82M through espeak-ng's
   phonemes for that language; WAVs in the work folder, rows in the database 'langsent' (never packed). A render is
   kept when it lasts 1-9 s and its active level is normal (-35 to -10 dBFS); the English recogniser is run on it
   only as a check that no English sentence slipped in (no shipped word depends on it).
2. mix: per language, six talker streams (each talker's sentences in a seeded order with 0.3-1.0 s pauses, repeated
   in a new order until the loop is full), each talker equalised to the same active level, given its own distance in
   one synthetic room (synth_rir: direct sound, early reflections, a decaying diffuse tail with shorter decay at
   high frequencies; direct-to-reverberant ratio by distance), with -3..+3 dB of level spread; the sum is looped.
   Synthetic rooms, not the measured AIR responses: a measured room may be one a player holds out (plan D3), and a
   bed made in it would train that room.
Rows go to the 'beds' database: id kokoro.crowd.bed.lang-<lg>-1, category 'lang', tags lang:<lg> and
scene:lang-<lg>, `lv` level statistics (bedstats), pack 'crowds'.
Usage: python3 -I tools/audio/crowds.py [render] [mix]
"""
import math
import sys
import zlib

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

sys.path.insert(0, __import__('os').path.dirname(__file__))
import content_babble_lang as CL  # noqa: E402
from common import SR, Log, Results, active_level_db, load_audio, rms_db, save_clip, trim, wav_path  # noqa: E402

LOOP_S, XFADE_S, LEVEL = 60.0, 0.5, -24.0
# one synthetic room per language crowd: (RT60 s, label)
ROOM = {'es': (0.7, 'a busy bar'), 'fr': (0.5, 'a bistro'), 'it': (0.8, 'a trattoria'), 'pt': (0.6, 'a cafe'),
        'hi': (0.75, 'a canteen')}


def synth_rir(rt60, drr_db, seed, length=None):
    """A synthetic room response (16 kHz): unit direct sound, 8 early reflections at 3-30 ms, and a diffuse tail of
    Gaussian noise decaying with RT60 (x1.2 below 500 Hz, x0.7 above 2 kHz), scaled so that the energy of the direct
    sound over the rest is `drr_db`."""
    rng = np.random.default_rng(seed)
    n = int((length or 1.6 * rt60 + 0.05) * SR)
    t = np.arange(n) / SR
    tail = np.zeros(n)
    noise = rng.standard_normal(n)
    for (lo, hi), k in (((None, 500), 1.2), ((500, 2000), 1.0), ((2000, None), 0.7)):
        if lo is None:
            sos = butter(4, hi, 'lowpass', fs=SR, output='sos')
        elif hi is None:
            sos = butter(4, lo, 'highpass', fs=SR, output='sos')
        else:
            sos = butter(4, [lo, hi], 'bandpass', fs=SR, output='sos')
        tail += sosfilt(sos, noise) * np.exp(-6.91 * t / (rt60 * k))
    onset = int(0.004 * SR)
    tail[:onset] = 0
    ramp = int(0.01 * SR)
    tail[onset:onset + ramp] *= np.linspace(0, 1, ramp)
    for _ in range(8):
        d = int(rng.uniform(0.003, 0.03) * SR)
        tail[d] += rng.choice([-1, 1]) * rng.uniform(0.2, 0.5) * math.exp(-6.91 * d / SR / rt60)
    e_rest = float(np.sum(tail ** 2))
    tail *= math.sqrt(10 ** (-drr_db / 10) / max(e_rest, 1e-12))
    h = tail
    h[0] += 1.0
    return h


def bedstats(y, frame=0.125):
    """Level statistics of a bed (dB re its RMS): L10/L50/L90 of 125-ms frames (the level exceeded 10/50/90 % of
    the time), the spread of 0.5-s levels (noise.evenness) and the spectral centroid (Hz)."""
    n = int(frame * SR)
    k = len(y) // n
    fr = y[:k * n].reshape(k, n).astype(np.float64)
    lv = 10 * np.log10(np.mean(fr ** 2, axis=1) + 1e-20) - rms_db(y)
    m = SR // 2
    half = [rms_db(y[i:i + m]) for i in range(0, len(y) - m, m)]
    sp = np.abs(np.fft.rfft(y.astype(np.float64)))
    f = np.fft.rfftfreq(len(y), 1 / SR)
    return {'l10': round(float(np.percentile(lv, 90)), 1), 'l50': round(float(np.percentile(lv, 50)), 1),
            'l90': round(float(np.percentile(lv, 10)), 1), 'sd': round(float(np.std(half)), 2),
            'centroid': int(round(float((sp * f).sum() / max(sp.sum(), 1e-20))))}


def loop(x, loop_s=LOOP_S):
    n, f = int(loop_s * SR), int(XFADE_S * SR)
    seg = x[:n + f].astype(np.float64)
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, f))
    y = np.concatenate([seg[:f] * ramp + seg[n:n + f] * (1 - ramp), seg[f:n]])
    return (y * 10 ** ((LEVEL - rms_db(y)) / 20)).astype(np.float32)


def render(log):
    import asr
    import tts
    eng, rec = tts.engine('kokoro'), asr.recogniser('parakeet')
    res = Results('langsent')
    todo = [it for it in CL.plan() if not (res.get(it['id'], {}).get('ok') is not None and
                                          (res.get(it['id'], {}).get('ok') is False or wav_path(it['id']).exists()))]
    log(f'langsent: {len(CL.plan())} planned, {len(todo)} to render')
    for i, it in enumerate(todo):
        ph = eng.k.tokenizer.phonemize(it['text'], it['espeak'])
        a, sr, _ = eng.k.create_timed(ph, voice=it['voice'], speed=1.0, lang=it['espeak'], is_phonemes=True)
        from common import resample
        x = trim(resample(a, sr, SR))
        dur, adb = len(x) / SR, float(active_level_db(x))
        heard, _ = rec.run(x)
        ok = bool(1.0 <= dur <= 9.0 and -35 <= adb <= -10)
        res.put({'id': it['id'], 'lang': it['lang'], 'voice': it['voice'], 'sex': it['sex'], 'k': it['k'],
                 'text': it['text'], 'ok': ok, 'dur': round(dur, 3), 'adb': round(adb, 2), 'heard_en': heard[:120],
                 'phonemes': ph[:200]})
        if ok:
            save_clip(it['id'], x)
        else:
            log(it['id'], 'NOT KEPT', dur, adb)
        if (i + 1) % 24 == 0:
            log(f'langsent: {i + 1}/{len(todo)} rendered')
    return 0


def talker_stream(clips, length, rng):
    """One talker's speech for `length` s: its sentences in a seeded order, 0.3-1.0 s apart, each at -26 dBFS
    active level, repeated in a new order until full; starts 0-2 s in."""
    parts, total = [np.zeros(int(rng.uniform(0.0, 2.0) * SR), dtype=np.float32)], 0.0
    total = len(parts[0]) / SR
    while total < length:
        for c in rng.permutation(len(clips)):
            x = clips[c] * 10 ** ((-26.0 - active_level_db(clips[c])) / 20)
            gap = np.zeros(int(rng.uniform(0.3, 1.0) * SR), dtype=np.float32)
            parts += [x.astype(np.float32), gap]
            total += (len(x) + len(gap)) / SR
            if total >= length:
                break
    return np.concatenate(parts)[:int(length * SR)]


def mix(log):
    res, beds = Results('langsent'), Results('beds')
    for lg, d in CL.LANGS.items():
        cid = f'kokoro.crowd.bed.lang-{lg}-1'
        if beds.get(cid, {}).get('ok') and wav_path(cid).exists():
            continue
        rng = np.random.default_rng(zlib.crc32(f'earshot-crowd-{lg}'.encode()))
        rt60, place = ROOM[lg]
        length = LOOP_S + XFADE_S + 0.5
        total = np.zeros(int(length * SR))
        talkers = []
        for t, (v, sex) in enumerate(d['voices']):
            ids = [r['id'] for r in res.values() if r.get('ok') and r['lang'] == lg and r['voice'] == v]
            if len(ids) < 4:
                log(f'{lg}: talker {v} has only {len(ids)} sentences; crowd not mixed')
                return 1
            clips = [load_audio(wav_path(i)) for i in sorted(ids)]
            s = talker_stream(clips, length, rng)
            dist = float(rng.uniform(1.0, 6.0))
            drr = 6.0 - 12.0 * (dist - 1.0) / 5.0                 # +6 dB at 1 m to -6 dB at 6 m
            h = synth_rir(rt60, drr, seed=int(rng.integers(1 << 31)))
            w = fftconvolve(s, h)[:len(s)]
            g = float(np.clip(rng.normal(0.0, 1.5), -3.0, 3.0)) - 20 * math.log10(dist) * 0.5
            w *= 10 ** ((-26.0 + g - active_level_db(w)) / 20)
            total[:len(w)] += w
            talkers.append({'voice': f'kokoro.{v}', 'sex': sex, 'dist': round(dist, 2), 'db': round(g, 1)})
        y = loop(total)
        st = bedstats(y)
        save_clip(cid, y)
        beds.put({'id': cid, 'src': 'kokoro', 'voice': 'crowd', 'kind': 'bed', 'ok': True,
                  'text': f"{d['name']} crowd (six synthetic voices, {place})", 'words': [], 'bed': 'lang',
                  'dur': round(len(y) / SR, 3), 'adb': round(rms_db(y), 2), 'pack': 'crowds', 'set': 'train',
                  'tags': ['loop', 'lang', f'lang:{lg}', f'scene:lang-{lg}'], 'lv': st,
                  'source': f'6 talkers ({", ".join(t["voice"].split(".")[1] for t in talkers)}), synthetic room '
                            f'RT60 {rt60} s', 'talkers': talkers})
        log(f'crowd {lg}: {cid} {st}')
    return 0


def main(argv):
    np.seterr(all='ignore')
    errs = CL.check()
    if errs:
        print('content_babble_lang.check():', errs)
        return 1
    log = Log('crowds')
    want = argv[1:] or ['render', 'mix']
    rc = 0
    if 'render' in want:
        rc |= render(log)
    if 'mix' in want:
        rc |= mix(log)
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv))
