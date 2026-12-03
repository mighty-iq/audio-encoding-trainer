"""Encode verified clips as MP3 (16 kHz mono, 24 kbps CBR), measure them as the browser will decode them,
and write audio/pack-<name>.js, data/manifest.js and data/packs.js.
1.1: training beds are coded at 16 kbps (BED_KBPS; manifest `kbps`), measured room responses (kind 'rir') ship
as 16-bit PCM WAV (manifest `fmt: 'wav'`; MP3 coding changed their DRR and decay), and the pack of every clip
comes from layout.pack_of (plan D1: what a first session needs vs later material).

Every row of the render databases (../stimwork/db/*.jsonl) with ok=True becomes one clip. A row carries
its pack and set, or they follow from its voice (word tokens). MP3 bytes are cached by WAV content hash.
Usage: python3 -I tools/audio/pack.py [--asr]   (--asr re-checks every decoded MP3 with the recogniser)
"""
import base64
import hashlib
import json
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
import layout  # noqa: E402
import plan as P  # noqa: E402
from common import (MP3_VERSION, SR, STAGE, WORK, Log, Results, active_level_db, code_level, load_audio,  # noqa: E402
                    mp3_decode, mp3_encode, norm_words, rms_db, utc_now, wav_path, write_js)

DBS = ['words', 'sentences', 'natural', 'beds', 'rooms']
MANIFEST_VERSION = 1
BUDGET = 17.5e6      # 1.1 proposal (docs/dev/STIMULI.md, "Budget"); 1.0 was 8.5 MB
BED_KBPS = 16

# which exercises read which pack (for data/packs.js; the app decides what to load)
PACK_EXERCISES = {
    'starter': ['crowd', 'far', 'seek', 'voices'],
    'words2': ['crowd', 'far', 'seek', 'voices', 'strange'],
    'natural': ['strange', 'crowd', 'voices', 'echo', 'repair'],
    'strange': ['strange'], 'strange-a': ['strange'],
    'repair': ['repair'],
    'echo': ['echo'],
    'cast': ['voices', 'game'],
    'babble': ['crowd', 'echo', 'repair', 'far', 'seek', 'strange'],
    'beds': ['crowd', 'echo', 'far', 'seek', 'repair', 'strange', 'voices'],
    'beds-a': ['crowd', 'echo', 'far', 'seek', 'repair', 'strange', 'voices'],
    'far': ['far'], 'far-a': ['far'],
    'rooms': ['far'],
    'probe': ['lab'], 'probe-open': ['lab'],
}


def word_pack(row):
    v = row['voice']
    if v in P.PROBE_ALL:
        return 'probe'
    return 'starter' if (row['src'] == 'kokoro' and v in P.STARTER) else 'words2'


def excluded_items():
    """Item ids the content modules keep out of the build (rendered before a rule excluded them)."""
    import content_echo as CE
    import content_repair as CR
    out = {it['id'] for it in CR.sentences(include_excluded=True) if it['keyword'] in CR.EXCLUDED}
    return out | {m['id'] for m in CE.all_items() if m.get('template') in CE.EXCLUDED_TEMPLATES}


def rows():
    out = []
    skip = excluded_items()
    for name in DBS:
        if (WORK / 'db' / f'{name}.jsonl').exists():
            for r in Results(name).values():
                if r.get('ok') and r.get('pack') != 'none' and wav_path(r['id']).exists() and r.get('item') not in skip:
                    r = dict(r, _db=name)
                    if name == 'words':
                        r.setdefault('pack', word_pack(r))
                        r.setdefault('set', 'probe' if r['voice'] in P.PROBE_ALL else 'train')
                    out.append(r)
    if (WORK / 'db' / 'intel.jsonl').exists():          # difficulty offsets from intel.py (matrix words)
        intel = Results('intel')
        for r in out:
            d = intel.get(r['id'], {}).get('diff')
            if d is not None:
                r['diff'] = d
    return sorted(out, key=lambda r: r['id'])


def judge(r, heard):
    """One rule for every clip: open-vocabulary recognition of the shipped audio (intros: exact apart from the
    name's spelling; stories: the stated word-error limit and every keyword)."""
    import asr
    if r.get('name'):
        return asr.score_named(r.get('asr_text', r['text']), heard, r['name'])
    sc = asr.score(r.get('asr_text', r['text']), heard, r.get('keywords'))
    return bool(sc['ok'] or (r.get('wer_max', 0) >= sc['wer'] and sc['kw_ok']))


def kbps_of(r):
    return BED_KBPS if (r['kind'] == 'bed' and r.get('set') == 'train') else 24


def wav_hash(cid, kbps=24):
    return MP3_VERSION + ('' if kbps == 24 else f'k{kbps}') + hashlib.sha256(wav_path(cid).read_bytes()).hexdigest()[:14]


def wav16(x):
    """16-bit PCM WAV bytes (mono, 16 kHz) of a float clip."""
    import io

    import soundfile as sf
    b = io.BytesIO()
    sf.write(b, np.clip(np.asarray(x, dtype=np.float64), -1, 32767 / 32768), SR, subtype='PCM_16', format='WAV')
    return b.getvalue()


def encode(cid, cache, kind='speech', kbps=24):
    """(bytes, decoded float audio or None, cached measurement or None) for a clip. MP3 is cached under
    ../stimwork/mp3 by WAV hash; 'rir' clips become 16-bit WAV (decoded = the 16-bit samples)."""
    h = wav_hash(cid, kbps)
    key = f'{cid}.{h}'
    if kind == 'rir':
        import io

        import soundfile as sf
        data = wav16(load_audio(wav_path(cid)))
        y = sf.read(io.BytesIO(data), dtype='float32')[0]
        return data, (None if key in cache else y), cache.get(key)
    mp = WORK / 'mp3' / f'{cid}.{h}.mp3'
    if mp.exists():
        data = mp.read_bytes()
    else:
        mp.parent.mkdir(parents=True, exist_ok=True)
        for old in mp.parent.glob(f'{cid}.*.mp3'):
            old.unlink()
        data = mp3_encode(code_level(load_audio(wav_path(cid)), kind), kbps)
        mp.write_bytes(data)
    if key in cache:
        return data, None, cache[key]
    y = mp3_decode(data)
    return data, y, None


def main(argv):
    log = Log('pack')
    check_asr = '--asr' in argv
    meas = Results('mp3meas')           # measurements of decoded MP3s, keyed by clip id + wav hash
    cache = {r['id']: r for r in meas.values()}
    rec = None
    packs, manifest, stats, rejects = {}, {}, {}, []
    for r in rows():
        cid = r['id']
        kind, kbps = r['kind'] if r['kind'] in ('bed', 'rir') else 'speech', kbps_of(r)
        data, y, m = encode(cid, cache, kind, kbps)
        key = f'{cid}.{wav_hash(cid, kbps)}'
        if m is None or (check_asr and 'heard' not in m and kind == 'speech'):
            if y is None:
                y = mp3_decode(data)
            m = {'id': key, 'dur': round(len(y) / SR, 3),
                 'adb': round(rms_db(y) if kind != 'speech' else active_level_db(y), 2)}
            if check_asr and r['kind'] not in ('bed', 'rir'):
                import asr
                rec = rec or asr.recogniser('parakeet')
                heard, _ = rec.run(y)
                m.update({'heard': heard})
            meas.put(m)
        if check_asr and r['kind'] not in ('bed', 'rir'):
            m = dict(m, asr=judge(r, m.get('heard', '')))   # the current rule, applied to the stored transcript
        if check_asr and m.get('asr') is False:
            rejects.append({'id': cid, 'db': r['_db'], 'heard': m.get('heard'), 'text': r['text']})
            continue
        pk = layout.pack_of(r)
        packs.setdefault(pk, {})[cid] = base64.b64encode(data).decode('ascii')
        e = {'pack': pk, 'voice': f"{r['src']}.{r['voice']}", 'kind': r['kind'], 'text': r['text'],
             'words': [] if kind != 'speech' else (r.get('words') or norm_words(r['text'])), 'dur': m['dur'],
             'adb': m['adb'], 'set': r.get('set', 'train'), 'asr': {'ok': bool(m.get('asr', r.get('ok')))}}
        for opt in ('item', 'wt', 'rate', 'diff', 'tags', 'bed', 'lose', 'keys', 'rt60', 'edt', 'drr', 'c50', 'room'):
            if r.get(opt) is not None:
                e[opt] = r[opt]
        if kind == 'rir':
            e['fmt'] = 'wav'
        elif kbps != 24:
            e['kbps'] = kbps
        manifest[cid] = e
        s = stats.setdefault(pk, {'clips': 0, 'bytes': 0, 'dur': 0.0})
        s['clips'] += 1
        s['bytes'] += len(data)
        s['dur'] += m['dur']
    # clips the recogniser misses after MP3 coding go back to their render step (marked not ok)
    for rj in rejects:
        db = Results(rj['db'])
        row = dict(db.get(rj['id']))
        row.update({'ok': False, 'why': 'mp3-asr', 'heard_mp3': rj['heard']})
        db.put(row)
        log('REJECT (MP3 ASR)', rj['id'], '|', rj['heard'])
    json.dump(rejects, open(WORK / 'pack_rejects.json', 'w'), indent=1)
    for d in ('audio', 'data'):
        (STAGE / d).mkdir(parents=True, exist_ok=True)
        for f in (STAGE / d).glob('*.js'):
            f.unlink()
    reg = {}
    for pk, clips in sorted(packs.items()):
        size = write_js(STAGE / 'audio' / f'pack-{pk}.js',
                        f"window.ES = window.ES || {{}}; ES.packs = ES.packs || {{}}; ES.packs['{pk}']", clips)
        s = stats[pk]
        reg[pk] = {'bytes': s['bytes'], 'file': f'audio/pack-{pk}.js', 'fileBytes': size, 'clips': s['clips'],
                   'dur': round(s['dur'], 1), 'exercises': PACK_EXERCISES.get(pk, []), 'stage': layout.stage_of(pk)}
        log(f"pack {pk}: {s['clips']} clips, {s['dur']:.1f} s, {s['bytes'] / 1e6:.3f} MB mp3, {size / 1e6:.3f} MB js")
    write_js(STAGE / 'data' / 'manifest.js', 'window.ES = window.ES || {}; ES.data = ES.data || {}; ES.data.manifest',
             {'version': MANIFEST_VERSION, 'sr': SR, 'kbps': 24, 'built': utc_now(), 'clips': manifest})
    write_js(STAGE / 'data' / 'packs.js', 'window.ES = window.ES || {}; ES.data = ES.data || {}; ES.data.packs', reg)
    total = sum(s['bytes'] for s in stats.values())
    log(f'TOTAL {len(manifest)} clips, {total / 1e6:.3f} MB mp3 (budget {BUDGET / 1e6:.1f} MB); '
        f'{len(rejects)} rejected after MP3 coding')
    json.dump({'total_bytes': total, 'packs': reg}, open(WORK / 'pack-summary.json', 'w'), indent=1)
    json.dump({'version': MANIFEST_VERSION, 'clips': manifest}, open(WORK / 'manifest.json', 'w'))
    return 0 if total <= BUDGET else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
