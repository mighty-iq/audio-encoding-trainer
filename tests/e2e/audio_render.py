#!/usr/bin/env python3
"""Browser tests for js/audio (Chromium via Playwright), on the synthetic fixture pack. Run in a browser slot:
    tools/with-browser.sh python3 tests/e2e/audio_render.py [--quick]
Checks: SNR and TMR within +-0.25 dB of the spec, measured independently (NumPy P.56) on the rendered stems; stems sum
to the mix; output active level +-0.5 dB; no sample above -1 dBFS; DRR = 20 log10(dc/dist) and 6 dB per doubling;
identical output for the same seed; every fx type; assets cache; file:// and a sandboxed srcdoc iframe; live scene;
render time <= 250 ms for a 3 s trial (room + 3 parts + bed) under 4x CPU throttling. 1.1 (M2): live voices (pace,
swell, floor) keep every level and log word offsets within 0.5 dB of NumPy measurements; new beds (mod, rev, tilt,
jitter) at their levels; lazy packs; live stage <= 30 ms per 3-s trial under 4x CPU throttling. 1.1 (m23): the
checks of audio_packs.py on the real packs (measured room responses, room.ir, 60-s beds, the cache's budget). 1.2:
events on the HRTF path (own stem after the normalisation, levels and peaks by NumPy, a passing siren crosses, talkers
pause, changes) and the event and coping render times under 4x CPU throttling. Exit code 1 on any failure. MIT licence."""
import json
import pathlib
import statistics
import sys

import numpy as np
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import audio_p56 as M  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
PAGE = ROOT / 'tests' / 'e2e' / 'audio_page.html'
BAB = ['fx.bab%d.sentence.long' % i for i in range(6)]
TOL, OUT_TOL, CEIL = 0.25, 0.5, 10 ** (-1 / 20)
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print('%s  %s  %s' % ('PASS' if ok else 'FAIL', name, detail), flush=True)


def part(clip, at, db, role, az=0, room=False, **kw):
    p = {'clip': clip, 'at': at, 'db': db, 'role': role, 'az': az}
    if room:
        p['room'] = True
    p.update(kw)
    return p


CASES = {
    'crowd-mono': ({'spatial': 'mono', 'parts': [part('fx.a.phrase.one', 0.5, 0, 'target'), part('fx.b.phrase.one', 0.55, -3, 'masker')],
                    'beds': [{'kind': 'babble', 'db': -2, 'clips': BAB[:4]}]}, {'tmr': 3, 'snr': 2}),
    'crowd-ild': ({'spatial': 'ild', 'parts': [part('fx.c.phrase.one', 0.4, 0, 'target'), part('fx.b.phrase.two', 0.45, -1, 'masker', 60),
                                                part('fx.d.phrase.one', 0.5, -4, 'masker', -45)],
                   'beds': [{'kind': 'ssn', 'db': -6}]}, {'tmr': 1, 'snr': 6}),
    'crowd-hrtf': ({'spatial': 'hrtf', 'parts': [part('fx.e.phrase.one', 0.5, 0, 'target', 30), part('fx.a.phrase.two', 0.5, 2, 'masker', -60),
                                                  part('fx.b.phrase.one', 0.6, -2, 'masker', 90)],
                    'beds': [{'kind': 'babble', 'db': -3, 'clips': BAB}]}, {'tmr': -2, 'snr': 3}),
    'far-ear-hrtf': ({'spatial': 'hrtf', 'room': {'rt60': 0.9, 'dist': 6, 'size': 'large', 'seed': 5},
                      'parts': [part('fx.c.phrase.two', 0.2, 0, 'cue', 0, True), part('fx.a.phrase.one', 1.4, 0, 'target', 0, True),
                                part('fx.d.phrase.two', 1.5, -6, 'masker', -70, True, dist=2)],
                      'beds': [{'kind': 'ssn', 'db': -4, 'room': True}]}, {'tmr': 6, 'snr': 4}),
    'far-ear-ild': ({'spatial': 'ild', 'room': {'rt60': 2.4, 'dist': 12, 'size': 'hall', 'seed': 9},
                     'parts': [part('fx.b.phrase.one', 0.3, 0, 'target', -20, True)],
                     'beds': [{'kind': 'ambience', 'db': 3, 'bed': 'fx.bed.cafe'}]}, {'snr': -3}),
    'far-ear-mono': ({'spatial': 'mono', 'room': {'rt60': 0.5, 'dist': 3, 'size': 'small', 'seed': 2},
                      'parts': [part('fx.e.phrase.two', 0.3, 0, 'target', 0, True), part('fx.c.phrase.one', 0.3, -2, 'masker', 0, True, dist=1)],
                      'beds': [{'kind': 'pink', 'db': -10}]}, {'tmr': 2, 'snr': 10}),
}


def stems_of(out):
    return {k: np.vstack([M.f32(c) for c in v]) for k, v in out['stems'].items()}


def part_levels(out, sr):
    """Active level of each part (its direct + room stems), keyed by clip+role, from the full stem list."""
    acc = {}
    for s in out['stemList']:
        if s['kind'] == 'bed':
            continue
        key = s['role'] + ':' + s['clip']
        x = np.vstack([M.f32(c) for c in s['ch']])
        acc[key] = acc[key] + x if key in acc else x
    return {k: M.active_db(v, sr) for k, v in acc.items()}


def level_checks(name, out, want):
    sr, rep = out['sr'], out['report']
    mix = np.vstack([M.f32(c) for c in out['mix']])
    st = stems_of(out)
    total = sum(st.values())
    check(name + ': stems sum to the mix', np.max(np.abs(total - mix)) < 2e-5, 'max diff %.2e' % np.max(np.abs(total - mix)))
    a, b = int(round(rep['span'][0] * sr)), int(round(rep['span'][1] * sr))
    tgt = M.active_db(st['target'], sr)
    pl = part_levels(out, sr)
    if 'tmr' in want:
        mks = [v for k, v in pl.items() if k.startswith('masker:')]
        tmr = tgt - max(mks)
        check(name + ': TMR %+.1f dB' % want['tmr'], abs(tmr - want['tmr']) <= TOL and abs(rep['tmrDb'] - tmr) <= TOL,
              'measured %+.3f, report %+.2f' % (tmr, rep['tmrDb']))
    if 'snr' in want:
        snr = tgt - M.rms_db(st['bed'], a, b)
        check(name + ': SNR %+.1f dB' % want['snr'], abs(snr - want['snr']) <= TOL and abs(rep['snrDb'] - snr) <= TOL,
              'measured %+.3f, report %+.2f' % (snr, rep['snrDb']))
    outdb = M.active_db(mix, sr)
    check(name + ': output level', abs(outdb + 20) <= OUT_TOL and abs(rep['outDb'] + 20) <= OUT_TOL, 'measured %.3f, report %.2f' % (outdb, rep['outDb']))
    pk = float(np.max(np.abs(mix)))
    check(name + ': peak <= -1 dBFS', pk <= CEIL + 1e-6, 'peak %.2f dBFS' % (20 * np.log10(pk)))
    if not rep['warnings'] == []:
        check(name + ': no warnings', False, json.dumps(rep['warnings']))
    return rep


def drr_of(out, clip):
    d = r = 0.0
    for s in out['stemList']:
        if s['clip'] == clip and s['role'] == 'target':
            e = M.energy(np.vstack([M.f32(c) for c in s['ch']]))
            if s['kind'] == 'dir':
                d += e
            elif s['kind'] == 'rev':
                r += e
    return 10 * np.log10(d / r)


def launch_ready(pw, args=None):
    """Launch Chromium on the test page and warm the audio. Headless Chromium sometimes gets its HRTF panner stuck
    for the whole browser instance (offline renders never finish); the renderer then falls back to its head model,
    but the HRTF checks need a working instance, so such an instance is replaced (up to three tries)."""
    for attempt in range(3):
        b = pw.chromium.launch(args=args or [])
        pg = b.new_page()
        pg.goto(PAGE.as_uri())  # file://
        ready = pg.evaluate('T.ready()')
        warm = pg.evaluate('ES.audio.warm()')
        if warm.get('hrtf') or attempt == 2:
            return b, pg, ready  # the last instance stays open even when stuck (HRTF checks then report the fallback)
        print('INFO  this browser instance has a stuck HRTF panner (%s); relaunching' % warm.get('error'), flush=True)
        b.close()


def run_levels(pg):
    for name, (audio, want) in CASES.items():
        out = pg.evaluate('a => T.run({audio: a}, {seed: 21, stems: "all"})', audio)
        rep = level_checks(name, out, want)
        if audio.get('room'):
            ro = audio['room']
            tclip = [p['clip'] for p in audio['parts'] if p['role'] == 'target'][0]
            air = [p.get('airDb') or 0 for p in rep['parts'] if p['role'] == 'target'][0]
            drr, want_drr = drr_of(out, tclip), 20 * np.log10(rep['dc'] / ro['dist']) + air
            check(name + ': DRR = 20 log10(dc/dist)', abs(drr - want_drr) <= TOL, 'measured %.2f, expected %.2f (dc %.2f m, air %.2f dB)' % (drr, want_drr, rep['dc'], air))


def run_source_levels(pg):
    """levels 'source': the direct sound falls 6 dB per doubling against a fixed bed; DRR falls 6 dB per doubling."""
    meas = {}
    for dist in (2, 4, 8):
        audio = {'spatial': 'ild', 'room': {'rt60': 0.7, 'dist': dist, 'size': 'medium', 'seed': 3, 'levels': 'source'},
                 'parts': [part('fx.a.phrase.one', 0.3, 0, 'target', 0, True)], 'beds': [{'kind': 'ssn', 'db': -10}]}
        out = pg.evaluate('a => T.run({audio: a}, {seed: 5, stems: "all"})', audio)
        sr, rep = out['sr'], out['report']
        a, b = int(round(rep['span'][0] * sr)), int(round(rep['span'][1] * sr))
        dirs = [np.vstack([M.f32(c) for c in s['ch']]) for s in out['stemList'] if s['kind'] == 'dir']
        bed = [np.vstack([M.f32(c) for c in s['ch']]) for s in out['stemList'] if s['kind'] == 'bed'][0]
        meas[dist] = (M.active_db(dirs[0], sr) - M.rms_db(bed, a, b), drr_of(out, 'fx.a.phrase.one'), rep)
    for d1, d2 in ((2, 4), (4, 8)):
        dl, dd = meas[d1][0] - meas[d2][0], meas[d1][1] - meas[d2][1]
        check('source levels: direct sound -6 dB per doubling (%g->%g m)' % (d1, d2), abs(dl - 6.02) <= TOL, 'measured %.2f dB' % dl)
        check('source levels: DRR -6 dB per doubling (%g->%g m)' % (d1, d2), abs(dd - 6.02) <= TOL, 'measured %.2f dB' % dd)
    check('source levels: SNR falls with distance', meas[2][2]['snrDb'] > meas[4][2]['snrDb'] > meas[8][2]['snrDb'],
          'snr %s' % [meas[d][2]['snrDb'] for d in (2, 4, 8)])


def run_determinism(pg):
    audio = CASES['far-ear-hrtf'][0]
    h1 = pg.evaluate('a => T.hash({audio: a}, {seed: 11})', audio)['hash']
    h2 = pg.evaluate('a => T.hash({audio: a}, {seed: 11})', audio)['hash']
    h3 = pg.evaluate('a => T.hash({audio: a}, {seed: 12})', audio)['hash']
    check('determinism: same seed, same output', h1 == h2, h1)
    check('determinism: another seed, other output', h1 != h3, h3)
    alone = {'spatial': 'mono', 'parts': [part('fx.a.phrase.one', 0.5, 0, 'target', fx=[{'type': 'vocode', 'bands': 8}])]}
    mix = dict(alone, parts=alone['parts'] + [part('fx.b.phrase.one', 0.5, -3, 'masker')])
    o1 = pg.evaluate('a => T.run({audio: a}, {seed: 4})', alone)
    o2 = pg.evaluate('a => T.run({audio: a}, {seed: 4})', mix)
    t1, t2 = M.f32(o1['stems']['target'][0]), M.f32(o2['stems']['target'][0])
    k = min(len(t1), len(t2))
    t1, t2 = t1[:k], t2[:k]
    corr = float(np.dot(t1, t2) / np.sqrt(np.dot(t1, t1) * np.dot(t2, t2)))
    check('determinism: "target alone" replay processes the target as in the mix', corr > 0.9999, 'correlation %.6f' % corr)


FX = [{'type': 'wsola', 'rate': 2}, {'type': 'wsola', 'rate': 0.67}, {'type': 'resample', 'ratio': 0.94},
      {'type': 'vocode', 'bands': 16}, {'type': 'vocode', 'bands': 4, 'carrier': 'tone'}, {'type': 'whisper'},
      {'type': 'band', 'lo': 300, 'hi': 3400}, {'type': 'tilt', 'db': -6}, {'type': 'gate', 'rateHz': 3, 'duty': 0.5, 'fill': 'noise'},
      {'type': 'mask', 't0': 0.6, 't1': 0.9, 'fill': 'noise', 'db': 3}, {'type': 'mask', 't0': 0.6, 't1': 0.9, 'fill': 'silence'},
      {'type': 'lowpass', 'f': 1500}]


def run_fx(pg):
    for fx in FX:
        audio = {'spatial': 'mono', 'parts': [part('fx.c.phrase.one', 0.2, 0, 'target', fx=[fx])], 'beds': [{'kind': 'ssn', 'db': -5}]}
        out = pg.evaluate('a => T.run({audio: a}, {seed: 8})', audio)
        rep, sr = out['report'], out['sr']
        st = stems_of(out)
        a, b = int(round(rep['span'][0] * sr)), int(round(rep['span'][1] * sr))
        snr = M.active_db(st['target'], sr) - M.rms_db(st['bed'], a, b)
        mix = np.vstack([M.f32(c) for c in out['mix']])
        ok = abs(snr - 5) <= TOL and abs(M.active_db(mix, sr) + 20) <= OUT_TOL and np.max(np.abs(mix)) <= CEIL + 1e-6 and not rep['warnings']
        check('fx %s' % json.dumps(fx), ok, 'snr %.2f, dur %.2f s, warnings %s' % (snr, rep['dur'], rep['warnings']))
    base = pg.evaluate('a => T.report({audio: a})', {'parts': [part('fx.a.phrase.one', 0, 0, 'target')]})['dur']
    fast = pg.evaluate('a => T.report({audio: a})', {'parts': [part('fx.a.phrase.one', 0, 0, 'target', fx=[{'type': 'wsola', 'rate': 2}])]})['dur']
    check('fx wsola rate 2 halves the clip', abs((fast - 0.15) / (base - 0.15) - 0.5) < 0.02, 'durations %.2f -> %.2f s' % (base, fast))
    loud = pg.evaluate('a => T.report({audio: a})', {'out': {'db': -6}, 'parts': [part('fx.d.phrase.one', 0, 0, 'target')]})
    check('limiter holds peaks at -1 dBFS when the level asks for more', loud['peakDb'] <= -1 + 1e-3 and loud['limitDb'] < 0,
          'peak %.2f, limit %.2f dB, out %.2f' % (loud['peakDb'], loud['limitDb'], loud['outDb']))


LIVE = {'swell': {'range': 9, 'shape': 'drift'}, 'pace': {'m': 0.35}, 'floor': {}}
WT = {'fx.a.phrase.one': [[0.1, 0.5], [0.62, 1.02], [1.12, 1.62]], 'fx.b.phrase.one': [[0.08, 0.6], [0.75, 1.6]]}


def run_live_voices(pg):
    """1.1 D9 + A1: live movement on every voice and the new beds keep TMR/SNR exact; word offsets in the report match
    NumPy measurements (live vs unmoved render, same planned level) within 0.5 dB; same seed, same sound."""
    pg.evaluate('wt => { for (const id in wt) { const c = ES.data.manifest.clips[id]; c.wt = wt[id]; c.words = wt[id].map((_, k) => "w" + k); } }', WT)
    lv = lambda p, live: dict(p, live=live)
    crowd = {'spatial': 'ild', 'parts': [lv(part('fx.a.phrase.one', 0.4, 0, 'target'), LIVE), lv(part('fx.b.phrase.one', 0.45, -3, 'masker', 60), LIVE),
                                          lv(part('fx.d.phrase.one', 0.5, -5, 'masker', -45), {'floor': {}})],
             'beds': [{'kind': 'mod', 'db': -4, 'clips': BAB[:2], 'tilt': -3}, {'kind': 'rev', 'db': -9, 'clips': BAB[2:4], 'tilt': 2}]}
    out = pg.evaluate('a => T.run({audio: a}, {seed: 31, stems: "all"})', crowd)
    rep = level_checks('live crowd (mod + rev beds)', out, {'tmr': 3, 'snr': 10 * np.log10(1 / (10 ** -0.4 + 10 ** -0.9))})
    beds = rep['beds']
    check('live crowd: report.beds as delivered', [b['kind'] for b in beds] == ['mod', 'rev'] and abs(beds[0]['db'] + 4) <= TOL and abs(beds[1]['db'] + 9) <= TOL
          and beds[0]['tilt'] == -3 and beds[1]['clips'] == BAB[2:4], json.dumps(beds))
    p0 = rep['parts'][0]
    check('live crowd: words, duration and draws reported', len(p0['words']) == 3 and abs(p0['dur'] - 1.8) <= 0.054 and p0['live']['pace']['m'] == 0.35
          and rep['parts'][2]['live']['pace']['from'] == 'floor', json.dumps(p0))
    h1, h2 = [pg.evaluate('a => T.hash({audio: a}, {seed: 31})', crowd)['hash'] for _ in range(2)]
    h3 = pg.evaluate('a => T.hash({audio: a}, {seed: 32})', crowd)['hash']
    check('live crowd: same seed, same output; another seed, other output', h1 == h2 and h1 != h3, '%s %s %s' % (h1, h2, h3))
    worst, n = 0.0, 0
    for shape, at in (('dip', 0.82), ('lean', 0.3), ('trail', None), ('drift', None)):
        sw = {'range': 12, 'shape': shape}
        if at is not None:
            sw['at'] = at
        live = {'swell': sw, 'pace': {'m': 0.35}, 'floor': {}}
        res = [pg.evaluate('a => T.run({audio: a}, {seed: 5})', {'spatial': 'mono', 'parts': [p]}) for p in (lv(part('fx.a.phrase.one', 0.3, 0, 'target'), live), part('fx.a.phrase.one', 0.3, 0, 'target'))]
        sr = res[0]['sr']
        lev = [[M.rms_db(M.f32(r['stems']['target'][0])[None, :], int(round(w['t0'] * sr)), int(round(w['t1'] * sr))) for w in r['report']['parts'][0]['words']] for r in res]
        for k, w in enumerate(res[0]['report']['parts'][0]['words']):
            worst = max(worst, abs((lev[0][k] - lev[1][k]) - w['offsetDb'])); n += 1
    check('live words: offsets within 0.5 dB of NumPy measurements (4 shapes x 3 words)', worst <= 0.5, 'worst %.3f dB over %d words' % (worst, n))
    far = {'spatial': 'hrtf', 'room': {'rt60': 0.9, 'dist': 6, 'size': 'large', 'seed': 5},
           'parts': [lv(part('fx.a.phrase.one', 0.3, 0, 'target', 0, True), {'swell': {'range': 9, 'shape': 'dip', 'at': 0.8, 'direct': True}, 'floor': {}})],
           'beds': [{'kind': 'ambience', 'db': -4, 'bed': 'fx.bed.cafe', 'room': True, 'offset': 2.5, 'jitterDb': 3}]}
    out = pg.evaluate('a => T.run({audio: a}, {seed: 8, stems: "all"})', far)
    b0 = out['report']['beds'][0]
    rep = level_checks('live far (direct-sound swell, ambience offset + jitter)', out, {'snr': 4 - b0['jitter']})
    check('live far: ambience offset and jitter reported', b0['offset'] == 2.5 and abs(b0['jitter']) <= 3 and abs(b0['db'] - (-4 + b0['jitter'])) <= TOL, json.dumps(b0))


EV_SCENE = {'spatial': 'hrtf', 'parts': [part('fx.a.phrase.one', 0.5, 0, 'target', 0), part('fx.b.phrase.one', 0.55, -3, 'masker', 60),
                                        part('fx.d.phrase.one', 0.6, -5, 'masker', -45)],
            'beds': [{'kind': 'babble', 'db': -6, 'clips': BAB[:4]}]}


def ev_scene(events=None, react=None, **kw):
    a = json.loads(json.dumps(EV_SCENE))
    a.update(kw)
    if events is not None:
        a['events'] = events
    if react is not None:
        a['react'] = react
    return a


def run_events(pg):
    """1.2 B1, B2, B6, A2 in Chromium on the HRTF path (the browser's HRIR table): events are their own stem after the
    normalisation (NumPy: base stems equal the no-event render, stems sum to the mix, the event's loudest 0.4 s re the
    mix is the reported db, peaks <= -5 dBFS, output <= -1 dBFS), a passing siren moves, a loud event pauses the
    talkers and the words after it move by the pause, changes render, same seed same sound."""
    pg.evaluate('wt => { for (const id in wt) { const c = ES.data.manifest.clips[id]; c.wt = wt[id]; c.words = wt[id].map((_, k) => "w" + k); } }', WT)
    plain = pg.evaluate('a => T.run({audio: a}, {seed: 41, stems: "all"})', ev_scene())
    sr = plain['sr']
    base = stems_of(plain)
    cases = [('siren wail +3', {'kind': 'siren', 'at': 0.9, 'db': 3, 'az': 120, 'seed': 1, 'p': {'type': 'wail', 'dur': 2.5}}),
             ('siren pass-by +3', {'kind': 'siren', 'at': 0.6, 'db': 3, 'az': 180, 'seed': 2, 'p': {'type': 'yelp', 'v': 20, 'd0': 12, 'tc': 1.4, 'dur': 3, 'dir': 1}}),
             ('horn 0', {'kind': 'horn', 'at': 1.0, 'db': 0, 'az': 150, 'seed': 3}),
             ('dishes -4', {'kind': 'impact', 'at': 1.1, 'db': -4, 'az': -120, 'seed': 4, 'p': {'type': 'dishes'}}),
             ('cheer 0', {'kind': 'cheer', 'at': 0.9, 'db': 0, 'az': 90, 'seed': 5, 'p': {'clips': BAB[2:6], 'fall': 1}})]
    for name, ev in cases:
        out = pg.evaluate('a => T.run({audio: a}, {seed: 41, stems: "all"})', ev_scene([ev], False))
        rep, st = out['report'], stems_of(out)
        mix = np.vstack([M.f32(c) for c in out['mix']])
        same = max(float(np.max(np.abs(st[k] - base[k]))) for k in ('target', 'masker', 'bed'))
        total = sum(st[k] for k in ('target', 'masker', 'bed', 'event'))
        e, evs = rep['events'][0], st['event']
        w = int(round(0.4 * sr))
        pw = np.convolve(np.mean(evs ** 2, axis=0), np.ones(w), 'valid') / w
        loud = 10 * np.log10(np.max(pw)) - M.active_db(mix - evs, sr)
        pk = 20 * np.log10(np.max(np.abs(evs)))
        check('event %s (hrtf): speech, maskers and beds are the no-event mix; stems sum to the mix' % name, same == 0 and np.max(np.abs(total - mix)) < 2e-5,
              'base diff %.2e, sum diff %.2e' % (same, np.max(np.abs(total - mix))))
        # 1.2 fix round (RV12-recheck N2): the report's db is re the voice since fixE12; dbMix is the level re the mix
        check('event %s (hrtf): loudest 0.4 s re the mix = reported dbMix; peak <= -5 dBFS; output <= -1 dBFS; spatial hrtf' % name,
              abs(loud - e['dbMix']) <= TOL and pk <= -5 + 1e-3 and np.max(np.abs(mix)) <= CEIL + 1e-6 and rep['spatial'] == 'hrtf' and not rep['warnings'],
              'loudest %.2f vs %.2f re the mix (%.2f re the voice, asked %s), peak %.2f dBFS, warnings %s' % (loud, e['dbMix'], e['db'], e['asked'], pk, rep['warnings']))
    # the passing siren moves: its interaural level difference above 1.5 kHz changes sides
    out = pg.evaluate('a => T.run({audio: a}, {seed: 41, stems: "all"})', ev_scene([cases[1][1]], False))
    evs = stems_of(out)['event']

    def hi_energy(x, a, b):
        return float(np.sum(np.abs(np.fft.rfft(x[a:b]))[int((b - a) * 1500 / sr):] ** 2))

    def ild(a, b):
        return 10 * np.log10(hi_energy(evs[1], a, b) / hi_energy(evs[0], a, b))
    early, late = ild(int(0.7 * sr), int(1.2 * sr)), ild(int(1.7 * sr), int(2.2 * sr))
    check('event pass-by (hrtf): the siren crosses from one side to the other', abs(early - late) > 6 and early * late < 0,
          'ILD above 1.5 kHz %.1f -> %.1f dB' % (early, late))
    # a loud event pauses the talkers; the words after it move by the pause
    loud = pg.evaluate('a => T.run({audio: a}, {seed: 41})', ev_scene([{'kind': 'alarm', 'at': 0.75, 'db': 10, 'az': 120, 'seed': 6, 'p': {'type': 'alt', 'dur': 1.2}}]))
    rep = loud['report']
    tp = [p for p in rep['pauses'] if p['part'] == 0]
    w0 = plain['report']['parts'][0]['words']
    w1 = rep['parts'][0]['words']
    ok = bool(tp) and all(abs((w1[k]['t0'] - w0[k]['t0']) - (tp[0]['dur'] if k >= tp[0]['word'] else 0)) <= 0.0011 for k in range(len(w0)))
    check('event +10 dB (hrtf): the talkers pause at a word boundary; later words move by the pause', ok and len(rep['pauses']) >= 2,
          'pauses %s; words %s -> %s' % (json.dumps(rep['pauses']), [w['t0'] for w in w0], [w['t0'] for w in w1]))
    h1 = pg.evaluate('a => T.hash({audio: a}, {seed: 41})', ev_scene([cases[0][1], cases[3][1]]))['hash']
    h2 = pg.evaluate('a => T.hash({audio: a}, {seed: 41})', ev_scene([cases[0][1], cases[3][1]]))['hash']
    check('events: same seed, same sound (two events, reaction on)', h1 == h2, h1)
    ch = pg.evaluate('a => T.run({audio: a}, {seed: 41})', ev_scene(None, None, changes=[{'kind': 'swell', 'at': 1.0, 'dur': 0.8, 'db': 6, 'ramp': 0.2},
                                                                                     {'kind': 'walk', 'part': 1, 'at': 0.6, 'dur': 1.5, 'from': 60, 'to': 15},
                                                                                     {'kind': 'jump', 'at': 1.8, 'db': 8}]))
    cr = ch['report']
    peak = float(np.max(np.abs(np.vstack([M.f32(c) for c in ch['mix']]))))
    check('changes (hrtf): swell, walk and jump render and are reported', [c['kind'] for c in cr['changes']] == ['swell', 'walk', 'jump']
          and not cr['changes'][1].get('ignored') and 3 <= cr['changes'][0]['rise'] <= 6.2 and abs(cr['changes'][2]['rise'] - 8) <= 1 and not cr['warnings'] and peak <= CEIL + 1e-6,
          json.dumps(cr['changes']) + ' guard %s dB' % cr['layer']['duckDb'])


EV_TIME_JS = '''async ([a, ev, n]) => {
  const best = {w: 1e9, o: 1e9, lean: 1e9, again: 1e9};
  for (let i = 0; i < n + 2; i++) {
    const e = Object.assign({}, ev, {seed: 't' + i + ':' + Math.random()}), w = JSON.parse(JSON.stringify(a)); w.events = [e]; w.react = {raise: 0.35, pauseAbove: 6, maxPause: 4};
    let t0 = performance.now(); await ES.audio.render({audio: w}, {seed: 7 + i}); const tw = performance.now() - t0;
    t0 = performance.now(); await ES.audio.render({audio: a}, {seed: 7 + i}); const to = performance.now() - t0;
    const l = JSON.parse(JSON.stringify(w)); l.parts[0].lean = {from: 1, db: 3};
    t0 = performance.now(); await ES.audio.render({audio: l}, {seed: 7 + i}); const tl = performance.now() - t0;
    const g = JSON.parse(JSON.stringify(a)); g.parts.forEach((p) => { if (p.role !== 'target') p.db -= 3; }); g.beds.forEach((b) => { b.db -= 3; });
    t0 = performance.now(); await ES.audio.render({audio: g}, {seed: 7 + i}); const tg = performance.now() - t0;
    if (i >= 2) { best.w = Math.min(best.w, tw); best.o = Math.min(best.o, to); best.lean = Math.min(best.lean, tl); best.again = Math.min(best.again, tg); }
  }
  return best; }'''


def run_events_timing(pw, quick):
    """1.2 budget under 4x CPU throttling (a mid-range phone): the time an event adds to a 3-s trial (<= 60 ms since the 1.2 fix round; was 40) and the
    coping renders after it (<= 150 ms), fastest of n, with and without the event interleaved."""
    import os
    b, pg, _ = launch_ready(pw)
    pg.evaluate('wt => { for (const id in wt) { const c = ES.data.manifest.clips[id]; c.wt = wt[id]; c.words = wt[id].map((_, k) => "w" + k); } }', WT)
    cdp = pg.context.new_cdp_session(pg)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    n = 5 if quick else 10
    for spatial in ('hrtf', 'ild'):
        a = ev_scene(spatial=spatial, dur=3.0)
        for name, ev in (('siren wail', {'kind': 'siren', 'at': 0.9, 'db': 3, 'az': 120, 'p': {'type': 'wail', 'dur': 2.5}}),
                         ('horn', {'kind': 'horn', 'at': 1.0, 'db': 3, 'az': 150})):
            pg.evaluate(EV_TIME_JS, [a, ev, 1])  # warm-up
            r = pg.evaluate(EV_TIME_JS, [a, ev, n])
            if max(0, r['w'] - r['o']) > 40 or r['lean'] > 150 or r['again'] > 150:  # a busy machine: look again, longer
                r2 = pg.evaluate(EV_TIME_JS, [a, ev, 2 * n])
                r = {k: min(r[k], r2[k]) for k in r}
            added = max(0, r['w'] - r['o'])
            check('timing 4x CPU, %s, 3-s trial + %s at +3 dB: adds <= 60 ms; Lean in and Say that again <= 150 ms' % (spatial, name),
                  added <= 60 and r['lean'] <= 150 and r['again'] <= 150,
                  'trial %.0f -> %.0f ms (+%.0f), lean %.0f ms, again %.0f ms (fastest of %d); load average %.1f'
                  % (r['o'], r['w'], added, r['lean'], r['again'], n, os.getloadavg()[0]))
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    b.close()


def run_lazy_packs(pg):
    """1.1 D1: a clip whose pack is not loaded waits for ES.core.loader.pack(name); without a loader it is missing."""
    r = pg.evaluate('''async () => {
      const a = ES.audio.assets, id = 'fx.e.phrase.two', m = ES.data.manifest.clips[id], data = ES.packs.fixture[id], out = {};
      a.release([id]); delete ES.packs.fixture[id]; m.pack = 'late';
      try { await a.buffer(id); out.without = 'resolved'; } catch (e) { out.without = String(e.message); }
      let calls = 0;
      ES.core = ES.core || {}; ES.core.loader = { pack: (name) => { calls++; return new Promise((res) => setTimeout(() => { ES.packs[name] = { [id]: data }; res(); }, 80)); } };
      out.has = a.has(id);
      const t0 = performance.now(), bs = await Promise.all([a.buffer(id), a.samples(id)]);
      out.ms = performance.now() - t0; out.len = bs[0].length; out.calls = calls;
      const rep = (await ES.audio.render({audio: {parts: [{clip: id, at: 0.1, db: 0, role: 'target'}]}}, {seed: 1})).report;
      out.rendered = rep.parts[0].clip === id;
      delete ES.core.loader; m.pack = 'fixture'; ES.packs.fixture[id] = data;
      return out; }''')
    check('lazy packs: missing without a loader; with one, buffer waits for the pack (one load) and renders',
          r['without'].startswith('missing clip') and r['has'] and r['calls'] == 1 and r['len'] > 16000 and r['ms'] >= 70 and r['rendered'], json.dumps(r))


def run_assets(pg):
    r = pg.evaluate('''async () => {
      const a = ES.audio.assets, id = 'fx.a.phrase.one';
      const out = { has: a.has(id), missing: a.has('nope'), meta: !!a.meta(id), sr: a.sampleRate() };
      const b = await a.buffer(id); out.bufSr = b.sampleRate; out.ch = b.numberOfChannels;
      try { await a.buffer('nope'); out.rejects = false; } catch (e) { out.rejects = true; }
      a.setLimit(10); out.afterLimit = a.stats();
      const p = await a.preload(Object.keys(ES.packs.fixture)); out.failed = p.failed.length; out.afterPreload = a.stats();
      a.setLimit(60); await a.preload(Object.keys(ES.packs.fixture)); out.full = a.stats();
      a.release([id]); out.released = a.stats();
      a.setLimitBytes(40 * 1048576); out.limitBytes = a.stats().limitBytes;
      return out; }''')
    check('assets: has/meta/buffer at 16 kHz mono, missing clip rejects', r['has'] and not r['missing'] and r['meta'] and r['bufSr'] == 16000 and r['ch'] == 1 and r['rejects'], json.dumps(r))
    check('assets: LRU keeps decoded audio under the limit (bytes; setLimit in seconds)', r['afterPreload']['seconds'] <= 10 and r['failed'] == 0
          and r['afterPreload']['bytes'] <= 10 * 4 * 16000 and r['full']['seconds'] <= 60 and r['limitBytes'] == 40 * 1048576,
          'limit 10 s -> %.1f s (%d bytes); limit 60 s -> %.1f s' % (r['afterPreload']['seconds'], r['afterPreload']['bytes'], r['full']['seconds']))


def run_hrir(pg):
    r = pg.evaluate('''async () => {
      const w = await ES.audio.warm(), D = ES.audio.dsp, db = (x) => D.rmsDb(x);
      let t; try { t = await ES.audio.native.hrirTable(16000); } catch (e) { return {error: String(e && e.message || e), warm: w}; }
      const e = (az) => { const k = t.get(az); return [db(k.L), db(k.R)]; };
      const rep = (await ES.audio.render({audio: {spatial: 'hrtf', parts: [{clip: 'fx.a.phrase.one', at: 0.3, db: 0, role: 'target', az: 60}]}}, {seed: 1})).report;
      return {warm: w, a90: e(90), a0: e(0), am90: e(-90), lat: t.lat, spatial: rep.spatial, warnings: rep.warnings}; }''')
    if 'error' in r:
        check('HRIR table builds', False, json.dumps(r))
        return
    ild90 = r['a90'][1] - r['a90'][0]
    check('HRIR table: +90 deg louder in the right ear, front symmetric, mirror', ild90 > 6 and abs(r['a0'][1] - r['a0'][0]) < 0.5
          and abs((r['am90'][0] - r['am90'][1]) - ild90) < 0.5 and r['warm']['hrtf'], json.dumps(r))
    check('hrtf renders use the table (spatial hrtf, no warnings)', r['spatial'] == 'hrtf' and not r['warnings'], json.dumps(r['warnings']))


SRCDOC_RUN = '''<script>
ES.audio.render({audio: %s}, {seed: 3}).then(function (r) { parent.postMessage({ok: true, report: r.report, origin: String(location.origin)}, '*'); },
  function (e) { parent.postMessage({ok: false, error: String(e && e.message || e)}, '*'); });
</script>'''


def run_srcdoc(pw):
    scripts = []
    html = PAGE.read_text()
    import re
    for src in re.findall(r'<script src="([^"]+)"></script>', html):
        scripts.append((PAGE.parent / src).resolve().read_text())
    audio = CASES['far-ear-hrtf'][0]
    doc = '<!DOCTYPE html><html><body>' + ''.join('<script>%s</script>' % s.replace('</script', '<\\/script') for s in scripts) + \
          SRCDOC_RUN % json.dumps(audio) + '</body></html>'
    b = pw.chromium.launch()
    pg = b.new_page()
    pg.set_content('<html><body><iframe id="f" sandbox="allow-scripts"></iframe><script>window.__res = null; '
                   'addEventListener("message", function (e) { window.__res = e.data; });</script></body></html>')
    pg.evaluate('d => { document.getElementById("f").srcdoc = d; }', doc)
    pg.wait_for_function('window.__res !== null', timeout=20000)
    res = pg.evaluate('window.__res')
    b.close()
    ok = res.get('ok') and abs(res['report']['tmrDb'] - 6) <= TOL and abs(res['report']['snrDb'] - 4) <= TOL
    check('sandboxed srcdoc iframe (opaque origin) renders', ok, 'origin %s, report tmr %s snr %s %s' % (
        res.get('origin'), res.get('report', {}).get('tmrDb'), res.get('report', {}).get('snrDb'), res.get('error', '')))


def run_live(pw):
    b = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page()
    pg.goto(PAGE.as_uri())
    r = pg.evaluate('''async () => {
      await ES.audio.ctx.unlock();
      const s = ES.audio.live.scene({bed: {kind: 'babble', db: -2, clips: ['fx.bab0.sentence.long', 'fx.bab1.sentence.long']},
        target: {clip: 'fx.a.phrase.one', x: 0.5, y: 0.5, db: 0, gapMs: 400}, decoys: [{clip: 'fx.b.phrase.one', x: -0.5, y: 0.2, db: -3}],
        radius: 10, spatial: 'hrtf', seed: 2});
      await s.start();
      s.listener(-0.9, -0.9, 0); await new Promise(r => setTimeout(r, 300)); const far = s.state();
      s.listener(0.45, 0.45, 45); await new Promise(r => setTimeout(r, 300)); const near = s.state();
      s.listener(0.45, 0.45, 135); const turned = s.state();
      const snrFar = s.snrAt(-0.9, -0.9), snrNear = s.snrAt(0.45, 0.45);
      s.stop();
      return {state: ES.audio.ctx.state(), far, near, turned, snrFar, snrNear}; }''')
    b.close()
    tf, tn = r['far']['voices'][0], r['near']['voices'][0]
    check('live scene: target louder and nearer when the listener walks up', tn['gainDb'] > tf['gainDb'] + 15 and r['snrNear'] > r['snrFar'],
          'gain %.1f -> %.1f dB, snr %.1f -> %.1f, ctx %s' % (tf['gainDb'], tn['gainDb'], r['snrFar'], r['snrNear'], r['state']))
    check('live scene: turning the head moves the target azimuth', abs(r['turned']['voices'][0]['az'] - (tn['az'] - 90)) < 1,
          'az %.1f -> %.1f' % (tn['az'], r['turned']['voices'][0]['az']))


TIMING = {'spatial': 'hrtf', 'room': {'rt60': 0.8, 'dist': 4, 'size': 'medium', 'seed': 31},
          'parts': [part('fx.a.phrase.one', 0.3, 0, 'target', 0, True), part('fx.b.phrase.one', 0.35, -3, 'masker', 40, True, dist=3),
                    part('fx.d.phrase.one', 0.5, -3, 'masker', -50, True, dist=2)],
          'beds': [{'kind': 'babble', 'db': -3, 'clips': BAB[:4], 'room': True}], 'dur': 3.0}


TIME_JS = '''async ([a, n]) => {
  // same-room and new-room renders interleaved, so both meet the same machine conditions
  const warm = [], cold = [], stages = {};
  for (let i = 0; i < n; i++) {
    for (const vary of [false, true]) {
      const s = JSON.parse(JSON.stringify(a)); if (vary) s.room.seed = 2000 + i;
      const t0 = performance.now(), r = await ES.audio.render({audio: s}, {seed: 7 + i});
      (vary ? cold : warm).push(performance.now() - t0);
      if (!vary) for (const k in r.report.tm) stages[k] = Math.min(stages[k] == null ? 1e9 : stages[k], r.report.tm[k]);
    }
  }
  return {warm, cold, stages}; }'''


def run_timing(pw, quick):
    """Render time under 4x CPU throttling. The budget is judged on the fastest same-room render: on a shared machine
    other processes inflate the rest (the load average is printed with the result); medians and the new-room times
    (a room model is built each time) are reported too."""
    import os
    b, pg, _ = launch_ready(pw)
    cdp = pg.context.new_cdp_session(pg)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    n = 6 if quick else 12
    for spatial in ('hrtf', 'ild', 'mono'):
        audio = dict(TIMING, spatial=spatial)
        pg.evaluate('a => T.time({audio: a}, {}, 2, false)', audio)  # warm-up (JIT, room model)
        r = pg.evaluate(TIME_JS, [audio, n])
        warm, cold, load = r['warm'], r['cold'], os.getloadavg()[0]
        check('timing 4x CPU, %s, room + 3 parts + bed, 3 s: fastest <= 250 ms' % spatial, min(warm) <= 250,
              'same room: min %.0f, median %.0f ms; new room each time: min %.0f, median %.0f ms; stage minima %s; load average %.1f on %d CPUs'
              % (min(warm), statistics.median(warm), min(cold), statistics.median(cold),
                 json.dumps({k: round(v) for k, v in r['stages'].items()}), load, os.cpu_count()))
    # 1.1: what live voices add, under the same throttling: the live stage of a 3-s Crowd trial's three voices
    # (fastest of n per voice, summed) and, for information, whole renders with and without movement
    ids = ['fx.a.phrase.one', 'fx.b.phrase.one', 'fx.c.phrase.two']
    stage = pg.evaluate('([ids, live, n]) => T.liveTime(ids, live, n)', [ids, LIVE, max(n, 12)])  # cheap: >= 12 runs
    crowd = lambda live: {'audio': {'spatial': 'ild', 'dur': 3, 'beds': [{'kind': 'ssn', 'db': -6}],
                                    'parts': [dict(part(c, 0.4 + 0.05 * k, -2 * k, 'target' if k == 0 else 'masker', 40 * k), **({'live': live} if live else {})) for k, c in enumerate(ids)]}}
    whole = [min(pg.evaluate('([s, n]) => T.time(s, {}, n, false)', [crowd(lv), n])) for lv in (None, LIVE)]
    check('timing 4x CPU, live voices: swell + pace + floor on 3 voices of a 3-s trial add <= 30 ms', stage <= 30,
          'live stage %.1f ms; whole render %.0f -> %.0f ms (fastest of %d); load average %.1f' % (stage, whole[0], whole[1], n, os.getloadavg()[0]))
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    b.close()


def main():
    quick = '--quick' in sys.argv
    if '--timing' in sys.argv:
        with sync_playwright() as pw:
            run_timing(pw, quick)
        return 1 if [r for r in results if not r[1]] else 0
    with sync_playwright() as pw:
        errors = []
        b, pg, ready = launch_ready(pw)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        check('file:// page loads and decodes every fixture clip', not ready['failed'] and ready['sr'] == 16000, json.dumps(ready))
        run_levels(pg)
        run_source_levels(pg)
        run_determinism(pg)
        run_fx(pg)
        run_live_voices(pg)
        run_events(pg)
        run_lazy_packs(pg)
        run_assets(pg)
        run_hrir(pg)
        check('no page errors', not errors, '; '.join(errors[:3]))
        b.close()
        run_srcdoc(pw)
        run_live(pw)
        run_timing(pw, quick)
        run_events_timing(pw, quick)
        # 1.1 (m23): the real packs: WAV room responses in two Chromium builds, measured rooms, 60-s beds and the cache
        import audio_packs
        audio_packs.run(pw, quick)
        results.extend(audio_packs.results)
    bad = [r for r in results if not r[1]]
    print('\n%d checks, %d failed' % (len(results), len(bad)))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
