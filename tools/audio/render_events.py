"""Render the 1.2 event speech (content_events.py; plan B1, CONTRACTS-v1.2 §2.2 kinds `callout` and `shout`) at
raised effort, and keep a clip only when the recogniser hears its text word for word on the 16-kbps MP3 it ships as.

Raised effort (R18 §4.3 and §8.2, R13 §1.4: loud speech is more than louder speech; level itself is the renderer's,
`db` of the event): synthesis at speed x0.9 (longer vowels), then a WORLD analysis and re-synthesis (pyworld, build
time only) with F0 raised by EFFORT['st'] semitones and its movement around the clip's median widened by
EFFORT['expand'], the spectral envelope raised by EFFORT['tilt_db'] dB from 1.5 to 4 kHz (0 dB below 500 Hz, easing
to 60 % of it at 8 kHz: the flatter tilt of raised and loud effort, whose spectral balance in 1-4 kHz rose 1.75 dB
(Lombard) and 3.3 dB (loud) in Graetzer 2017 via R13), and the aperiodicity of voiced frames scaled by
EFFORT['ap_scale'] (a less breathy voice). Timing is unchanged, so the synthesiser's word times hold.
On a miss: speed x0.95, then x0.85, then the alternative wording (content_events.CALL_ALT) at x0.9 and x0.95; then the
item is dropped and logged. A retry pass (--retry) gives dropped items the 1.1 call-sign fixes (render_phrases.py): the
breathy release after the last word cut (raised effort makes it louder, and the recogniser heard "over here!" as
"overhears"), then 0.15 s before each word's onset, each with both wordings.
Rows go to the 'events' database (../stimwork/db/events.jsonl); pack.py ships them.
Usage: python3 -I tools/audio/render_events.py [callout] [shout] [--retry]   (resumable; finished items are skipped)
"""
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
import asr  # noqa: E402
import content_events as CE  # noqa: E402
import tts  # noqa: E402
from common import SR, Log, Results, active_level_db, code_level, mp3_decode, mp3_encode, save_clip, wav_path  # noqa: E402
from render_phrases import tail_cut, trim_with_offset, word_gaps, word_times  # noqa: E402

EFFORT = {'st': 3.0, 'expand': 1.25, 'tilt_db': 5.0, 'ap_scale': 0.7, 'speed': 0.9}
KBPS = 16          # as pack.EVENT_KBPS: event speech ships at the masker-only rate
TRIES = [0.9, 0.95, 0.85]


def raise_effort(x, p=EFFORT):
    """(audio, {f0 before, f0 after, balance change dB}) — WORLD re-synthesis at raised effort, same length."""
    import pyworld as pw
    x64 = np.asarray(x, dtype=np.float64)
    f0, t = pw.harvest(x64, SR, f0_floor=60.0, f0_ceil=500.0, frame_period=5.0)
    sp = pw.cheaptrick(x64, f0, t, SR)
    ap = pw.d4c(x64, f0, t, SR)
    v = f0 > 0
    f0n = f0.copy()
    med = float(np.exp(np.median(np.log(f0[v])))) if v.any() else 0.0
    if v.any():
        f0n[v] = med * np.exp(np.log(f0[v] / med) * p['expand']) * 2 ** (p['st'] / 12)
    f = np.linspace(0, SR / 2, sp.shape[1])
    g = np.interp(f, [0, 500, 1500, 4000, 8000], [0, 0, p['tilt_db'], p['tilt_db'], 0.6 * p['tilt_db']])
    sp2 = sp * (10 ** (g / 10))[None, :]
    ap2 = ap.copy()
    ap2[v] = np.clip(ap[v] * p['ap_scale'], 0.0, 1.0)
    y = pw.synthesize(f0n, sp2, ap2, SR, frame_period=5.0).astype(np.float32)
    y = np.concatenate([y, np.zeros(max(0, len(x) - len(y)), dtype=np.float32)])[:len(x)]

    def balance(s):            # energy 1-4 kHz re 0-1 kHz over voiced frames, dB
        if not v.any():
            return 0.0
        e = s[v]
        hi, lo = e[:, (f >= 1000) & (f < 4000)].sum(), e[:, f < 1000].sum()
        return 10 * np.log10(hi / max(lo, 1e-20))
    meas = {'f0': round(med, 1), 'f0r': round(med * 2 ** (p['st'] / 12), 1),
            'bal': round(balance(sp2) - balance(sp), 2)}
    return y, meas


def attempt(it, text, speed, eng, rec, fix=None):
    x, spans = eng.synth_timed(text, it['voice'], speed=speed, clause=0.12, sentence=0.2)
    if fix == 'gap' and len(spans) > 1:
        x, spans = word_gaps(x, spans, 0.15)
    xr, meas = raise_effort(x)
    y, off = trim_with_offset(xr)
    if fix in ('tail', 'gap'):
        y = tail_cut(y)
    heard, hw = rec.run(mp3_decode(mp3_encode(code_level(y), KBPS)))
    sc = asr.score(text, heard)
    return y, spans, off, hw, heard, sc, meas


def render(it, kind, eng, rec, res, log, retry=False):
    if not retry:
        tries = [(it['text'], s, None) for s in TRIES]
        if it.get('alt'):
            tries += [(it['alt'], s, None) for s in TRIES[:2]]
    else:
        texts = [it['text']] + ([it['alt']] if it.get('alt') else [])
        tries = [(t, s, fx) for fx in ('tail', 'gap') for t in texts for s in TRIES[:2]]
    for text, sp, fx in tries:
        y, spans, off, hw, heard, sc, meas = attempt(it, text, sp, eng, rec, fx)
        if not sc['ok']:
            log(it['id'], 'miss', sp, fx or '', repr(text), ' '.join(sc['errs']), '| heard:', heard[:80])
            continue
        save_clip(it['id'], y)
        dur = len(y) / SR
        row = {'id': it['id'], 'src': 'kokoro', 'voice': it['voice'], 'kind': kind, 'text': text, 'words': it['words'],
               'pack': 'events', 'set': 'train', 'tags': ['event', kind, 'effort'], 'ok': True, 'heard': heard,
               'rate': sp, 'dur': round(dur, 3), 'adb': round(active_level_db(y), 2), 'effort': dict(EFFORT), **meas}
        if fx:
            row['fix'] = fx
        for k in ('call', 'form', 'item'):
            if it.get(k):
                row[k] = it[k]
        wt = word_times({'words': it['words'], 'text': text}, spans, off, hw, dur)
        if wt:
            row['wt'] = wt
        res.put(row)
        return True
    res.put({'id': it['id'], 'src': 'kokoro', 'voice': it['voice'], 'kind': kind, 'text': it['text'], 'ok': False,
             'pack': 'events', 'set': 'train', **({'retried': True} if retry else {})})
    log(it['id'], 'DROPPED')
    return False


def main(argv):
    np.seterr(all='ignore')
    retry = '--retry' in argv
    want = [a for a in argv[1:] if not a.startswith('--')] or ['callout', 'shout']
    errs = CE.check()
    if errs:
        print('content_events.check():', errs)
        return 1
    res = Results('events')
    eng, rec = tts.engine('kokoro'), asr.recogniser('parakeet')
    for kind in want:
        log = Log(f'events-{kind}')
        items = CE.call_items() if kind == 'callout' else CE.shout_items()
        if retry:      # only items dropped by a first pass, and only once (a retried row carries 'retried'); only the
            # voices that ship (content_events.SHIP_VOICES, B-06)
            todo = [it for it in items if res.get(it['id'], {}).get('ok') is False and not res.get(it['id'], {}).get('retried')
                    and it['voice'] in CE.SHIP_VOICES]
        else:
            todo = [it for it in items if not (res.get(it['id'], {}).get('ok') is False or
                                               (res.get(it['id'], {}).get('ok') and wav_path(it['id']).exists()))]
        log(f'{kind}: {len(items)} items, {len(todo)} to render')
        kept = 0
        for i, it in enumerate(todo):
            kept += render(it, kind, eng, rec, res, log, retry)
            if (i + 1) % 24 == 0:
                log(f'{kind}: {i + 1}/{len(todo)} done, {kept} kept')
        ok = sum(1 for it in items if res.get(it['id'], {}).get('ok'))
        log(f'{kind} done: {ok}/{len(items)} kept')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
