"""Plan 1.2 D2 fallback (requests.md 2026-12-10 22:52 and the lead's answer at 22:53; the owner did not open the host by
2026-12-17): synthesised room responses of the loud places themselves, used because no second MEASURED database can be
fetched (BUT ReverbDB needs a host the build machine cannot reach). Never called measured: kind 'rir' like the AIR
responses, with `room.synthetic: true`, tag 'synthetic', a voice of their own ('synth.rooms') and pack 'rooms2'
(web-only: the single offline file leaves it out, and held-out picks never use it, by the parity rule).

Rooms are shoeboxes (pyroomacoustics 0.10.1, PyPI, MIT; build time only) whose walls absorb what Sabine's formula needs
for the room's design reverberation time (pra.inverse_sabine; occupied rooms: a living room 0.45 s, a cafe 0.7 s, a shop
0.8 s, a bar 0.9 s, a restaurant 1.1 s, a canteen 1.4 s, a sports hall 2.2 s, a station concourse 3.0 s), shaped over
octaves (more absorption at high frequencies: x0.75 at 125 Hz to x1.25 at 4 kHz), scattering 0.3; image sources up to
order 3 for the early reflections and ray tracing for the tail, air absorption on. Image-source plus ray-tracing rooms
come out about a fifth drier than Sabine's estimate, so the design time is the target x DESIGN. (A first version with
named materials, 2026-12-17 14:45 UTC, gave 3-7 s in bars, shops and canteens, far wetter than such rooms, and broken
tails in the two largest rooms: replaced, never published.) One source and one omnidirectional microphone at 1.5 and
1.2 m height (1.7 m for a standing crowd), source-to-microphone distances from 1 to 15 m. Each response is measured and
trimmed exactly like the AIR responses (rooms.measures: T_mid from the 500 Hz and 1 kHz octave T20s, EDT, DRR, C50,
distance from the direct sound's delay; start 1 ms before the direct sound, cut at -50 dB or 3 s with a raised-cosine
fade, peak -1 dBFS), and its size word follows lead ruling R1 by T_mid (rooms.py labels measured rooms the same way:
small < 0.6 s, medium < 1.0 s, large < 2.0 s, hall above).
Usage: python3 -I tools/audio/synth_rooms.py
"""
import math
import sys
import zlib

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
import rooms as RM  # noqa: E402
from common import SR, Log, Results, save_clip, wav_path  # noqa: E402

# room id -> (label, dims L x W x H m, target T_mid s (occupied), listener height m, distances m)
ROOMS = {
    'bar': ('bar with a wooden floor', (12.0, 8.0, 3.2), 0.9, 1.2, (1.5, 3.0, 6.0)),
    'restaurant': ('restaurant with tiled floor', (15.0, 10.0, 3.5), 1.1, 1.2, (2.0, 4.0, 7.0)),
    'canteen': ('canteen', (20.0, 14.0, 4.0), 1.4, 1.2, (2.0, 5.0, 10.0)),
    'cafe': ('small cafe', (8.0, 6.0, 3.0), 0.7, 1.2, (1.0, 2.5)),
    'station': ('station concourse', (40.0, 20.0, 12.0), 3.0, 1.7, (3.0, 8.0, 15.0)),
    'living': ('living room', (5.0, 4.0, 2.5), 0.45, 1.2, (1.0, 2.5)),
    'sports': ('sports hall', (30.0, 18.0, 8.0), 2.2, 1.7, (3.0, 8.0)),
    'shop': ('shop', (12.0, 9.0, 3.0), 0.8, 1.5, (2.0, 4.0)),
}
SHAPE = ([125, 250, 500, 1000, 2000, 4000], [0.75, 0.9, 1.0, 1.05, 1.15, 1.25])   # absorption across octaves
DESIGN = 1.25          # image sources + ray tracing come out about 20 % drier than Sabine's estimate
SCATTER = 0.3
VERSION = 2
MAX_ORDER = 3


def size_word(t):
    return 'small' if t < 0.6 else 'medium' if t < 1.0 else 'large' if t < 2.0 else 'hall'


def render(room_id, dist, seed):
    import pyroomacoustics as pra
    label, dims, t_mid, h_mic, _ = ROOMS[room_id]
    a, _order = pra.inverse_sabine(t_mid * DESIGN, list(dims))
    material = pra.Material(energy_absorption={'coeffs': [min(0.95, a * k) for k in SHAPE[1]], 'center_freqs': SHAPE[0]},
                            scattering=SCATTER)
    rng = np.random.default_rng(seed)
    L, W, _H = dims
    mic = np.array([L * rng.uniform(0.3, 0.45), W * rng.uniform(0.35, 0.65), h_mic])
    ang = rng.uniform(0, 2 * math.pi)
    for _ in range(200):           # a direction that keeps the source 0.5 m inside the walls
        src = mic + dist * np.array([math.cos(ang), math.sin(ang), 0.0])
        src[2] = 1.5
        if 0.5 <= src[0] <= L - 0.5 and 0.5 <= src[1] <= W - 0.5:
            break
        ang += 0.3
    else:
        raise ValueError(f'{room_id}: no place for {dist} m')
    room = pra.ShoeBox(list(dims), fs=SR, materials=material, max_order=MAX_ORDER, ray_tracing=True, air_absorption=True)
    room.set_ray_tracing(receiver_radius=0.5, n_rays=20000, energy_thres=1e-7)
    room.add_source(src.tolist())
    room.add_microphone(mic.tolist())
    room.compute_rir()
    return np.asarray(room.rir[0][0], dtype=np.float64), float(np.linalg.norm(src - mic)), round(float(a), 4)


def trim_mono(h):
    """As rooms.prepare for one channel: start 1 ms before the direct sound, cut at -50 dB or 3 s, fade, -1 dBFS."""
    m = RM.measures(h)
    a = max(0, m['k'] - int(0.001 * SR))
    y = h[a:].astype(np.float64)
    d = RM.edc_db(y)
    end = min(m['end'] - a, int(RM.MAX_S * SR), len(y))
    below = np.flatnonzero(d <= -50)
    if len(below):
        end = min(end, int(below[0]))
    y = y[:end]
    nf = min(int(0.3 * SR), len(y) // 5)
    if nf > 1:
        y[-nf:] *= 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, nf))
    y = y / np.max(np.abs(y)) * 10 ** (-1 / 20)
    return y.astype(np.float32), m


def main():
    log = Log('synth-rooms')
    res = Results('rooms')
    for rid, (label, dims, t_mid, h_mic, dists) in ROOMS.items():
        for k, d in enumerate(dists):
            cid = f'synth.rooms.rir.{rid}-{k + 1}'
            if res.get(cid, {}).get('v') == VERSION and wav_path(cid).exists():
                continue
            h, true_d, absorb = render(rid, d, seed=zlib.crc32(f'earshot-room-{rid}-{k}'.encode()))
            y, m = trim_mono(h)
            m2 = RM.measures(y.astype(np.float64))
            save_clip(cid, y)
            row = {'id': cid, 'src': 'synth', 'voice': 'rooms', 'kind': 'rir', 'ok': True, 'v': VERSION,
                   'text': f'{label} (synthesised), {true_d:.1f} m', 'words': [], 'pack': 'rooms2', 'set': 'train',
                   'dur': round(len(y) / SR, 3), 'adb': round(20 * math.log10(float(np.sqrt(np.mean(y ** 2))) + 1e-12), 2),
                   'rt60': m2['rt60'], 'rt60bb': m2['rt60bb'], 'edt': m2['edt'], 'drr': m2['drr'], 'c50': m2['c50'],
                   'room': {'type': rid, 'name': f'{label} (synthesised)', 'size': size_word(m2['rt60'] or 0.5),
                            'dist': round(true_d, 2), 'head': False, 'az': None, 'ear': 'omni', 'delayMs': 0.0,
                            'db': 'synth', 'synthetic': True},
                   'tags': ['rir', 'synthetic', rid],
                   'source': f'pyroomacoustics ShoeBox {dims}, design T60 {t_mid} s x {DESIGN} (Sabine absorption '
                             f'{absorb}, octave shape {SHAPE[1]}, scattering {SCATTER}), image order {MAX_ORDER} + '
                             f'ray tracing, air absorption'}
            res.put(row)
            log(f"{cid}: {label}, {true_d:.1f} m, target {t_mid} s, rt60 (T_mid) {m2['rt60']} s, edt {m2['edt']} s, "
                f"drr {m2['drr']} dB, c50 {m2['c50']} dB, {row['dur']} s")
    return 0


if __name__ == '__main__':
    sys.exit(main())
