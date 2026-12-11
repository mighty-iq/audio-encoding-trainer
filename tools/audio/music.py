"""Earshot 1.2 plan D1 (R20 V6): music beds. Recorded music with clean licences only (CC0, CC BY or public domain;
no NC, no ND, no SA), fetched from a host the build machine can reach: the librosa example data on GitHub
(github.com/librosa/data, audio/ folder; each file's licence note read from its .txt and .toml before use, and
every file checked against the SHA-256 in librosa's registry). Rejected there: "Choice" (CC BY-NC), "Let's Go
Fishin'" (notes disagree: CC BY 3.0 in one, CC BY-NC-SA 4.0 in the other), "Pistachio Ice Cream Ragtime" and
"Sweet Waltz" (CC BY-NC). Raw files: ../corpora/librosa-music/ (outside the repository).

Each bed is the steadiest window of a piece (noise.window on 0.5-s levels), mixed to mono at 16 kHz, its level
ridden like music played over a venue's sound system (ride(): a slow gain that takes away 60 % of the level change
of a 1-s envelope, at most +-10 dB; the Brahms excerpt's 0.5-s levels spread 8.3 dB before it, which would let a
trial's masker level wander far from the dial's value), and looped like the 1.1 beds (tail cross-faded into the
head, -24 dBFS RMS); a piece shorter than 60 s loops over its own length less 1 s, after its quiet head and tail
(trim_quiet: a fade, the last chord's decay) are cut. Category 'music', tags music:instrumental (none with vocals: no clean-licence piece with singing was
reachable; requests.md 2026-12-10), scene:music-<id>, genre:<genre>; `lv` level statistics (crowds.bedstats).
Pack 'music'.
Usage: python3 -I tools/audio/music.py
"""
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
import crowds  # noqa: E402
from common import CORPORA, SR, Log, Results, load_audio, rms_db, save_clip, wav_path  # noqa: E402
from noise import window  # noqa: E402

DIR = CORPORA / 'librosa-music'
# bed id -> (file stem, voice (source credit), genre, text, licence note)
PIECES = {
    'music-1': ('Kevin_MacLeod_-_Vibe_Ace', 'macleod', 'jazz',
                'jazz-funk band: vibraphone, bass, drums, synths ("Vibe Ace", Kevin MacLeod)'),
    'music-2': ('Kevin_MacLeod_-_P_I_Tchaikovsky_Dance_of_the_Sugar_Plum_Fairy', 'macleod', 'orchestral',
                'orchestra and celesta (Tchaikovsky, "Dance of the Sugar Plum Fairy", arranged by Kevin MacLeod)'),
    'music-3': ('Hungarian_Dance_number_5_-_Allegro_in_F_sharp_minor_(string_orchestra)', 'usarmy', 'strings',
                'string orchestra (Brahms, Hungarian Dance No. 5, US Army Strings)'),
    'music-4': ('drese-midi', 'chorale', 'wind',
                'wind ensemble and piano (Drese, "Jesu geh voran", ChoraleBricks)'),
}
LOOP_MAX = 60.0
RIDE = {'ratio': 0.6, 'win': 1.0, 'max_db': 10.0}


def trim_quiet(x, below=12.0):
    """Cut a piece's quiet head and tail (0.5-s levels more than `below` dB under the median: a fade-in, the final
    chord's decay, silence), so the loop holds playing music only."""
    m = SR // 2
    lv = np.array([rms_db(x[i:i + m]) for i in range(0, len(x) - m + 1, m)])
    ok = np.flatnonzero(lv > np.median(lv) - below)
    return x[ok[0] * m:(ok[-1] + 1) * m] if len(ok) else x


def ride(x, ratio=RIDE['ratio'], win=RIDE['win'], max_db=RIDE['max_db']):
    """Slow level riding: the gain follows a 1-s RMS envelope (centred, raised-cosine window) and removes `ratio` of
    its deviation from the piece's overall level, clipped to +-max_db."""
    from scipy.signal import fftconvolve
    n = int(win * SR)
    w = np.hanning(n)
    w /= w.sum()
    env = np.sqrt(np.maximum(fftconvolve(np.asarray(x, dtype=np.float64) ** 2, w, mode='same'), 1e-12))
    dev = 20 * np.log10(env) - rms_db(x)
    g = np.clip(-ratio * dev, -max_db, max_db)
    return (x * 10 ** (g / 20)).astype(np.float32)


def load(stem):
    return load_audio(DIR / f'{stem}.hq.ogg')      # soundfile reads Ogg Vorbis; channels mixed to mono


def main():
    log = Log('music')
    beds = Results('beds')
    for bed, (stem, vid, genre, text) in PIECES.items():
        cid = f'music.{vid}.bed.{bed}'
        if beds.get(cid, {}).get('ok') and wav_path(cid).exists() and 'quiet ends cut' in beds.get(cid, {}).get('source', ''):
            continue
        x = ride(trim_quiet(load(stem)))
        dur = len(x) / SR
        loop_s = min(LOOP_MAX, round(dur - 1.0 - crowds.XFADE_S, 1))
        a = window(x, 0, 1, loop_s + crowds.XFADE_S)
        y = crowds.loop(x[a:], loop_s)
        st = crowds.bedstats(y)
        save_clip(cid, y)
        beds.put({'id': cid, 'src': 'music', 'voice': vid, 'kind': 'bed', 'ok': True, 'text': text, 'words': [],
                  'bed': 'music', 'dur': round(len(y) / SR, 3), 'adb': round(rms_db(y), 2), 'pack': 'music',
                  'set': 'train', 'tags': ['loop', 'music', 'music:instrumental', f'scene:{bed}', f'genre:{genre}'],
                  'lv': st, 'source': f'{stem}.hq.ogg @ {a / SR:.1f} s, {loop_s} s loop, quiet ends cut, level ridden {RIDE}'})
        log(f'music {bed}: {stem} @ {a / SR:.1f} s, loop {loop_s} s, {st}')
    return 0


if __name__ == '__main__':
    np.seterr(all='ignore')
    sys.exit(main())
