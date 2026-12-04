"""Measured rooms (plan D3): room impulse responses from the Aachen Impulse Response database (AIR; Jeub, Schäfer &
Vary 2009; MIT), as mirrored in OpenSLR 28 (Apache-2.0 licence file in the folder) inside the Microsoft
DNS-Challenge repository, branch interspeech2021/adddata. Raw files: the corpora folder outside the repository,
air/wav/ (16 kHz, 16-bit, two ears of a dummy-head or bar-mounted pair).

Every number stored is measured on the response itself:
- direct sound: the first arrival at >= 50 % of the peak magnitude; `dist` = its delay x 343 m/s (the AIR files
  have the system latency removed: booth positions give 0.56, 1.07 and 1.54 m), `delay` the removed lead (ms);
- noise floor: the 20th percentile of the 10-ms envelope after its peak; the decay is used up to where the
  envelope comes within 5 dB of it (a simple form of Lundeby's truncation);
- `rt60`: T_mid, the mean of the T20s (Schroeder decay -5 to -25 dB, x3) of the 500 Hz and 1 kHz octave bands, where
  speech has its energy (fix round 3, RV11-stimuli S11-09: the broadband T20, kept as `rt60bb`, is dominated by the
  low frequencies and read the booth and the office one dial step wetter than they sound); `edt` (0 to -10 dB, x6,
  broadband), `drr` (direct window -1 to +2.5 ms around the direct peak vs the rest, dB), `c50` (first 50 ms after the
  direct sound vs the rest, dB).
The shipped response starts 1 ms before the direct sound (the propagation delay is removed, so word times hold),
is the mean of both ears for frontal sources (ears within 0.15 ms) or the earlier ear otherwise, is cut where the
decay meets the noise floor or reaches -50 dB (at most MAX_S, with a raised-cosine fade over the last 20 %, at
most 300 ms), and is peak-normalised to -1 dBFS. pack.py stores it as 16-bit PCM WAV: MP3 coding moved DRR by
1-3 dB and halved the booth's T20 (docs/dev/STIMULI.md).
Usage: python3 -I tools/audio/rooms.py
"""
import math
import sys

import numpy as np
import soundfile as sf

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import CORPORA, SR, Log, Results, save_clip, wav_path  # noqa: E402

C_SOUND = 343.0
MAX_S = 3.0
# AIR room -> (label, size word for the renderer: lead ruling R1 small | medium | large | hall)
ROOMS = {'booth': ('studio booth', 'small'), 'office': ('office', 'small'), 'meeting': ('meeting room', 'medium'),
         'lecture': ('lecture room', 'large'), 'stairway': ('stairwell', 'medium'),
         'aula_carolina': ('church hall (Aula Carolina, Aachen)', 'hall')}
# selection: AIR file stem (after air_type1_air_binaural_) -> our short id. "_0_" = microphones without the dummy
# head, "_1_" = with it; for stairway and aula_carolina the azimuth 90 deg is the frontal source (equal ear delays).
PICK = {
    'booth_0_1': 'booth-1', 'booth_0_3': 'booth-3',
    'office_0_1': 'office-1', 'office_0_2': 'office-2', 'office_0_3': 'office-3',
    'meeting_0_1': 'meeting-1', 'meeting_0_3': 'meeting-3', 'meeting_0_5': 'meeting-5',
    'lecture_0_1': 'lecture-1', 'lecture_0_2': 'lecture-2', 'lecture_0_3': 'lecture-3', 'lecture_0_4': 'lecture-4',
    'lecture_0_6': 'lecture-6',
    'stairway_1_1_90': 'stairway-1', 'stairway_1_2_90': 'stairway-2', 'stairway_1_3_90': 'stairway-3',
    'aula_carolina_1_1_90_3': 'church-1', 'aula_carolina_1_3_90_3': 'church-3', 'aula_carolina_1_4_90_3': 'church-4',
    'aula_carolina_1_6_90_3': 'church-6',
}


def first_arrival(h, frac=0.5):
    a = np.abs(h)
    k = int(np.argmax(a >= frac * a.max()))
    w = int(0.001 * SR)                       # refine to the local peak within 1 ms
    return k + int(np.argmax(a[k:k + w + 1]))


def envelope_db(h, win=0.01):
    n = int(win * SR)
    m = len(h) // n
    p = np.mean(h[:m * n].reshape(m, n) ** 2, axis=1)
    return 10 * np.log10(p + 1e-30), n


def usable_end(h):
    """Sample where the decay meets the noise floor (+5 dB), from the 10-ms envelope after its maximum. The floor is
    the 20th percentile of that envelope: the AIR files rise again in their last tens of milliseconds (a wrap-round
    of the measurement), so the file's end is not a noise sample."""
    env, n = envelope_db(h)
    k0 = int(np.argmax(env))
    floor = float(np.percentile(env[k0:], 20))
    below = np.flatnonzero(env[k0:] <= floor + 5)
    return len(h) if not len(below) else (k0 + int(below[0])) * n, floor


def edc_db(h):
    e = np.cumsum((h.astype(np.float64) ** 2)[::-1])[::-1]
    return 10 * np.log10(e / e[0] + 1e-30)


def decay_time(d, a, b):
    """Time for 60 dB of decay from a straight-line fit to the Schroeder curve between a and b dB (None if the
    curve does not reach b)."""
    t = np.arange(len(d)) / SR
    i0, i1 = int(np.argmax(d <= a)) if a < 0 else 0, int(np.argmax(d <= b))
    if not (d <= b).any() or i1 <= i0 + 10:
        return None
    p = np.polyfit(t[i0:i1], d[i0:i1], 1)
    return round(float(-60 / p[0]), 3) if p[0] < 0 else None


def t_mid(h, k, end):
    """Mean of the octave-band T20s at 500 Hz and 1 kHz (band-pass, then Schroeder from the direct sound), s."""
    from scipy.signal import butter, sosfiltfilt
    out = []
    for fc in (500.0, 1000.0):
        sos = butter(3, [fc / math.sqrt(2), fc * math.sqrt(2)], btype='bandpass', fs=SR, output='sos')
        b = sosfiltfilt(sos, np.asarray(h, dtype=np.float64))
        seg = b[k:end] if end > k + int(0.05 * SR) else b[k:]
        t = decay_time(edc_db(seg), -5, -25)
        if t is None:
            t = decay_time(edc_db(seg), -5, -15)
            t = None if t is None else t
        if t is not None:
            out.append(t)
    return round(float(np.mean(out)), 3) if out else None


def measures(h):
    """{rt60, edt, drr, c50, dist, k, end} of one ear (or the mean of both); h from the file start."""
    k = first_arrival(h)
    end, _ = usable_end(h)
    seg = h[k:end] if end > k + int(0.05 * SR) else h[k:]
    d = edc_db(seg)
    t20, edt = decay_time(d, -5, -25), decay_time(d, 0, -10)
    w0, w1 = max(0, k - int(0.001 * SR)), k + int(0.0025 * SR)
    hh = h[:end].astype(np.float64)
    drr = 10 * math.log10(np.sum(hh[w0:w1] ** 2) / max(np.sum(hh[w1:] ** 2), 1e-30))
    c = k + int(0.05 * SR)
    c50 = 10 * math.log10(np.sum(hh[w0:c] ** 2) / max(np.sum(hh[c:] ** 2), 1e-30))
    tm = t_mid(h, k, end)
    return {'rt60': tm if tm is not None else t20, 'rt60bb': t20, 'edt': edt, 'drr': round(drr, 2), 'c50': round(c50, 2),
            'dist': round(k / SR * C_SOUND, 2), 'k': k, 'end': end}


def prepare(x):
    """Mono response from a two-ear file: (y, info). Frontal sources -> mean of the ears; else the earlier ear."""
    kl, kr = first_arrival(x[:, 0]), first_arrival(x[:, 1])
    if abs(kl - kr) <= int(0.00015 * SR) + 1:
        h, ear = x.mean(axis=1), 'both'
    else:
        h, ear = (x[:, 0], 'left') if kl < kr else (x[:, 1], 'right')
    m = measures(h)
    a = max(0, m['k'] - int(0.001 * SR))
    y = h[a:].astype(np.float64)
    d = edc_db(y)
    end = min(m['end'] - a, int(MAX_S * SR), len(y))
    below = np.flatnonzero(d <= -50)
    if len(below):
        end = min(end, int(below[0]))
    y = y[:end]
    nf = min(int(0.3 * SR), len(y) // 5)
    if nf > 1:
        y[-nf:] *= 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, nf))
    y = y / np.max(np.abs(y)) * 10 ** (-1 / 20)
    return y.astype(np.float32), dict(m, ear=ear, delay=round(a / SR * 1000, 2))


def main():
    log = Log('rooms')
    res = Results('rooms')
    src = CORPORA / 'air' / 'wav'
    for stem, short in PICK.items():
        cid = f'air.aachen.rir.{short}'
        r0 = res.get(cid, {})
        if r0.get('ok') and wav_path(cid).exists() and 'rt60bb' in r0:
            continue
        x, sr = sf.read(str(src / f'air_type1_air_binaural_{stem}.wav'), always_2d=True, dtype='float64')
        assert sr == SR and x.shape[1] == 2, (stem, sr, x.shape)
        y, m = prepare(x)
        room = next(r for r in ROOMS if stem.startswith(r))
        label, size = ROOMS[room]
        az = 90 if room in ('stairway', 'aula_carolina') else None
        save_clip(cid, y)
        row = {'id': cid, 'src': 'air', 'voice': 'aachen', 'kind': 'rir', 'ok': True,
               'text': f'{label}, {m["dist"]:.1f} m', 'words': [], 'pack': 'rooms', 'set': 'train',
               'dur': round(len(y) / SR, 3), 'adb': round(20 * math.log10(float(np.sqrt(np.mean(y ** 2))) + 1e-12), 2),
               'rt60': m['rt60'], 'rt60bb': m['rt60bb'], 'edt': m['edt'], 'drr': m['drr'], 'c50': m['c50'],
               'room': {'type': room.replace('_carolina', ''), 'name': label, 'size': size, 'dist': m['dist'],
                        'head': '_1_' in stem, 'az': az, 'ear': m['ear'], 'delayMs': m['delay']},
               'tags': ['rir', 'measured', room], 'source': f'AIR {stem}'}
        res.put(row)
        log(f"{cid}: {label}, {m['dist']} m, rt60 (T_mid) {m['rt60']} s (broadband {m['rt60bb']} s), edt {m['edt']} s, drr {m['drr']} dB, "
            f"c50 {m['c50']} dB, {row['dur']} s ({m['ear']})")


if __name__ == '__main__':
    main()
