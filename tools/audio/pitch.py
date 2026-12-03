"""F0 tracks and within-utterance F0 movement (build time only; nothing here ships).

f0_track(x): YIN-type estimate on 40-ms frames every 10 ms (60-400 Hz), the same rules as registry.f0_median
(cumulative-mean-normalised difference, voiced when its deepest dip is below 0.2, frames quieter than 35 dB under
the loudest frame skipped, a half-lag guard against octave-down errors, parabolic interpolation), but computed for
all frames at once with FFTs.
f0_sd_semitones(x): the standard deviation of the voiced frames in semitones re the clip's median F0, after
frames more than 0.7 octave from the median are dropped as tracking errors (natural reading moves about
2.5-2.9 semitones SD: Calandruccio et al. 2019, via docs/research/v1.1/R13 §3). None below 20 voiced frames.
"""
import numpy as np

from common import SR

FMIN, FMAX, VOICED, FLOOR_DB = 60.0, 400.0, 0.2, -35.0
WIN, HOP = 0.04, 0.01
MIN_VOICED = 20


def _frames(x, n, hop, span):
    if len(x) < span + 1:
        return np.zeros((0, span))
    idx = np.arange(0, len(x) - span, hop)
    return np.lib.stride_tricks.sliding_window_view(x, span)[idx]


def f0_track(x, sr=SR, fmin=FMIN, fmax=FMAX, voiced=VOICED):
    """(times_s, f0_hz) for every frame; f0 is NaN where the frame is unvoiced or too quiet."""
    x = np.asarray(x, dtype=np.float64)
    n, hop = int(WIN * sr), int(HOP * sr)
    tmin, tmax = int(sr / fmax), int(sr / fmin)
    F = _frames(x, n, hop, n + tmax)
    if not len(F):
        return np.zeros(0), np.zeros(0)
    times = (np.arange(len(F)) * hop + n / 2) / sr
    rms = np.sqrt(np.mean(F[:, :n] ** 2, axis=1))
    floor = 10 ** (FLOOR_DB / 20) * np.max(np.abs(x))
    nfft = 1 << int(np.ceil(np.log2(2 * (n + tmax))))
    A = np.fft.rfft(F[:, :n], nfft, axis=1)
    B = np.fft.rfft(F, nfft, axis=1)
    r = np.fft.irfft(np.conj(A) * B, nfft, axis=1)[:, :tmax + 1]       # r[k, t] = sum_j f[j] f[j + t], j < n
    c = np.concatenate([np.zeros((len(F), 1)), np.cumsum(F ** 2, axis=1)], axis=1)
    e0 = c[:, n][:, None]
    lags = np.arange(tmax + 1)
    et = c[:, lags + n] - c[:, lags]                                    # energy of f[t : t + n]
    d = np.maximum(e0 + et - 2 * r, 0.0)
    cs = np.cumsum(d[:, 1:], axis=1)
    cm = np.ones_like(d)
    cm[:, 1:] = d[:, 1:] * lags[1:] / np.maximum(cs, 1e-12)
    f0 = np.full(len(F), np.nan)
    for k in range(len(F)):
        if rms[k] < floor:
            continue
        row = cm[k]
        g = tmin + int(np.argmin(row[tmin:]))
        if row[g] > voiced:
            continue
        h = int(round(g / 2))
        if h - 1 >= tmin and row[h - 1:h + 2].min() < min(row[g] + 0.02, 0.1):
            g = h - 1 + int(np.argmin(row[h - 1:h + 2]))
        t = float(g)
        if tmin < g < tmax:
            a_, b_, c_ = row[g - 1], row[g], row[g + 1]
            den = a_ - 2 * b_ + c_
            t = g + (0.5 * (a_ - c_) / den if den else 0.0)
        f0[k] = sr / t
    return times, f0


def voice_f0sd(clips, measure):
    """Median within-utterance F0 SD (semitones) of one voice. clips: [(clip_id, n_words)]; measure(clip_id) ->
    (sd, median_hz, frames). Utterances of four or more words are used when the voice has at least three of them
    (sentences, intros, messages), else every utterance it has (call-sign phrases, digits). Returns
    {f0sd, n, iqr: [q25, q75], material: 'sentences'|'short'} or None."""
    long_ = [c for c, nw in clips if nw >= 4]
    use = long_ if len(long_) >= 3 else [c for c, _ in clips]
    sds = [s for s in (measure(c)[0] for c in use) if s is not None]
    if not sds:
        return None
    q = np.percentile(sds, [25, 50, 75])
    n_long = sum(1 for c in use if c in set(long_))
    material = 'sentences' if n_long == len(use) else ('short' if n_long == 0 else 'mixed')
    return {'f0sd': round(float(q[1]), 2), 'n': len(sds), 'iqr': [round(float(q[0]), 2), round(float(q[2]), 2)],
            'material': material}


def f0_sd_semitones(x, sr=SR):
    """(sd_semitones, median_hz, voiced_frames) for one utterance, or (None, None, n) when too few voiced frames."""
    _, f = f0_track(x, sr)
    v = f[np.isfinite(f)]
    if len(v) < MIN_VOICED:
        return None, None, int(len(v))
    m = float(np.median(v))
    st = 12 * np.log2(v / m)
    st = st[np.abs(st) <= 12 * 0.7]
    if len(st) < MIN_VOICED:
        return None, None, int(len(st))
    return round(float(np.std(st)), 3), round(m, 1), int(len(st))
