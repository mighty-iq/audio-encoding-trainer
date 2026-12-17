"""Encode verified clips as MP3 (16 kHz mono, 24 kbps CBR), measure them as the browser will decode them,
and write audio/pack-<name>.js, data/manifest.js and data/packs.js.
1.1: training beds are coded at 16 kbps (BED_KBPS; manifest `kbps`), measured room responses (kind 'rir') ship
as 16-bit PCM WAV (manifest `fmt: 'wav'`; MP3 coding changed their DRR and decay), and the pack of every clip
comes from layout.pack_of (plan D1: what a first session needs vs later material).
1.1 M6 (budget R6, single offline file <= 28 MB): training beds at an average 12 kbps (ABR) and the background
talkers that are only ever maskers (tag 'babble') at 16 kbps; the training digits, which no generator reads, and the
weekly Two-voices sentences beyond layout.WEEKLY_SHIP stay out of the build (their renders are kept).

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
import r14  # noqa: E402
from common import (MP3_VERSION, SR, STAGE, WORK, Log, Results, active_level_db, code_level, load_audio,  # noqa: E402
                    mp3_decode, mp3_encode, norm_words, rms_db, utc_now, wav_path, write_js)

DBS = ['words', 'sentences', 'natural', 'beds', 'rooms', 'events']    # 1.2: 'events' (render_events.py)
MANIFEST_VERSION = 1
BUDGET = 19.5e6      # 1.1 M6: with the single offline file <= 28 MB (R6 / brief m6-stimuli); 1.0 was 8.5 MB
# 1.2 (B-06): the Pages build carries every pack and the single offline file a subset (layout.SINGLE_OUT, data/packs.js
# `single`), so the budget is set on the audio the single file carries; the whole set is reported (no hard limit:
# Pages loads later packs when a set needs them)
BUDGET_SINGLE = 20.3e6   # about 27.1 MB of JS packs: the single file's 32.0 MB warning (DECISIONS 2026-12-11) with
                         # about 4.9 MB of code and data
BED_KBPS = 12        # training beds, ABR (M6; was 16 kbps CBR in M3)
BABBLE_KBPS = 16     # masker-only background talkers (M6; was 24)
EVENT_KBPS = 16      # 1.2 event speech (kinds 'callout', 'shout'; render_events.py checks it at this rate)
EVENT_KINDS = ('callout', 'shout')

# which exercises read which pack (data/packs.js; the gate loads a set's packs from it: js/engine/packs.js). Fix round 3
# (RV11-code H1, R14): a pack is listed for the exercises whose targets or noise draw from it; incidental draws
# (babble talkers, Far's room cue, Voices' own clips) take only packs that are in (items/data.js packOk)
PACK_EXERCISES = {
    'starter': ['crowd', 'seek', 'voices'],
    'words2': ['crowd', 'seek', 'voices'],
    'natural': ['strange'],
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
    'conversation': ['conversation'],                 # 1.1 D7
    'probe-weekly': ['lab'],                          # 1.1 E2
    # 1.2 B1: event speech (call signs called out, shouts). Tagged with the pseudo-exercise 'events' so the gate does
    # not load it for players who keep surprises off; the engine adds it to packsNeeded when a set can hold events
    'events': ['events'],
    # 1.2 D1 (R20 V6: Crowd, Far, Echo, Conversation): other-language crowds, music beds, party and bar scenes; tagged
    # like 'beds' (Conversation reads beds through the engine's TARGETS, so its first day stays on its own pack)
    'crowds': ['crowd', 'echo', 'far'],
    'music': ['crowd', 'echo', 'far'],
    'scenes': ['crowd', 'echo', 'far'],
    'conversation2': ['conversation'],                # 1.2 B-04: the exchanges written for 1.2
    'rooms2': ['far'],                                # 1.2 D2 fallback: synthesised rooms (synth_rooms.py), web-only
}


# 1.2 B-06: what a pack that the single offline file leaves out holds, in plain words (data/packs.js `what`; the app
# shows the list in the offline file: tools/audio/single_subset.mjs)
PACK_WHAT = {
    'conversation2': 'the Conversation exchanges added in 1.2',
    'crowds': 'the crowds speaking other languages',
    'music': 'the music beds',
    'scenes': 'the party and bar scenes',
    'rooms2': 'the synthesised rooms',
}


def word_pack(row):
    v = row['voice']
    if v in P.PROBE_ALL:
        return 'probe'
    return 'starter' if (row['src'] == 'kokoro' and v in P.STARTER) else 'words2'


def excluded_items():
    """Item ids the content modules keep out of the build (rendered before a rule excluded them)."""
    import content_babble as CB
    import content_echo as CE
    import content_repair as CR
    out = {it['id'] for it in CR.sentences(include_excluded=True) if it['keyword'] in CR.EXCLUDED}
    out |= CB.RETIRED                                   # fix round 4 (S11b-02): re-worded background sentences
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
    if not layout.SHIP_TRAINING_DIGITS:                 # M6: no generator reads them (budget R6); renders kept
        out = [r for r in out if not (r['kind'] == 'digit' and r.get('set') == 'train')]
    # R14 (fix round 3): the replaced 1.0/1.1 items never ship; R14 rows ship only as complete crossed sets
    out = [r for r in out if not r14.retired(r)]
    # Conversation turns ship only in the voicing their exchange has (convs database): a role voiced again in another
    # voice used to leave its earlier clips in the build (10 unused turns at 1cabb5b; fix round 4)
    if (WORK / 'db' / 'convs.jsonl').exists():
        cv = {r['id']: r for r in Results('convs').values() if r.get('ok')}
        def voiced(r):
            c = cv.get(r.get('item'))
            return bool(c) and 0 <= r.get('role', -1) < len(c['voices']) and c['voices'][r['role']] == f"{r['src']}.{r['voice']}"
        out = [r for r in out if r['kind'] != 'turn' or voiced(r)]
    # 1.2 B-06: event speech ships in six of its eight voices (content_events.SHIP_VOICES; renders kept)
    import content_events
    ship_ev = set(content_events.SHIP_VOICES)
    out = [r for r in out if r['kind'] not in EVENT_KINDS or r['voice'] in ship_ev]
    # 1.2: EARSHOT_HOLD=pack[,pack] keeps the named packs out of this build (renders kept), e.g. conversation2 while
    # its exchanges are still being voiced or wait for the blind readers
    hold = {h for h in __import__('os').environ.get('EARSHOT_HOLD', '').split(',') if h}
    if hold:
        out = [r for r in out if layout.pack_of(r) not in hold]
    keep, rep = r14.select([r for r in out if 'r14' in (r.get('tags') or [])])
    ids = {r['id'] for r in keep}
    out = [r for r in out if 'r14' not in (r.get('tags') or []) or r['id'] in ids]
    json.dump({'complete': dict(rep['complete']), 'dropped': rep['dropped']}, open(WORK / 'r14_sets.json', 'w'), indent=1)
    weekly = sorted((r for r in out if 'weekly' in (r.get('tags') or [])), key=lambda r: r.get('item', ''))
    drop = {r['id'] for r in weekly[layout.WEEKLY_SHIP:]}
    out = [r for r in out if r['id'] not in drop]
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
    """(kbps, abr) of a clip: training beds ABR 12, masker-only babble talkers 16, everything else 24 (CBR)."""
    if r['kind'] == 'bed' and r.get('set') == 'train':
        return BED_KBPS, True
    if r.get('set') == 'train' and r.get('pack') == 'babble':     # the background talkers (open-set sentences that
        return BABBLE_KBPS, False                                  # also serve as babble are targets: 24 kbps)
    if r['kind'] in EVENT_KINDS:                                   # 1.2: event speech, never a target
        return EVENT_KBPS, False
    return 24, False


def wav_hash(cid, kbps=24, abr=False):
    return (MP3_VERSION + ('' if kbps == 24 else f'k{kbps}') + ('a' if abr else '') +
            hashlib.sha256(wav_path(cid).read_bytes()).hexdigest()[:14])


def wav16(x):
    """16-bit PCM WAV bytes (mono, 16 kHz) of a float clip."""
    import io

    import soundfile as sf
    b = io.BytesIO()
    sf.write(b, np.clip(np.asarray(x, dtype=np.float64), -1, 32767 / 32768), SR, subtype='PCM_16', format='WAV')
    return b.getvalue()


def encode(cid, cache, kind='speech', kbps=24, abr=False):
    """(bytes, decoded float audio or None, cached measurement or None) for a clip. MP3 is cached under
    ../stimwork/mp3 by WAV hash; 'rir' clips become 16-bit WAV (decoded = the 16-bit samples)."""
    h = wav_hash(cid, kbps, abr)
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
        data = mp3_encode(code_level(load_audio(wav_path(cid)), kind), kbps, abr)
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
    lilt = Results('lilt') if (WORK / 'db' / 'lilt.jsonl').exists() else None   # D9 gate (lilt_gate.py)
    rows_all = rows()
    for r in rows_all:
        cid = r['id']
        kind, (kbps, abr) = r['kind'] if r['kind'] in ('bed', 'rir') else 'speech', kbps_of(r)
        data, y, m = encode(cid, cache, kind, kbps, abr)
        key = f'{cid}.{wav_hash(cid, kbps, abr)}'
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
        for opt in ('item', 'wt', 'rate', 'diff', 'tags', 'bed', 'lose', 'keys', 'rt60', 'edt', 'drr', 'c50', 'room',
                    'turn', 'role', 'call', 'form', 'lv', 'mix'):
            if r.get(opt) is not None:
                e[opt] = r[opt]
        lt = lilt.get(cid) if lilt else None
        if lt and lt.get('h') == hashlib.sha1(data).hexdigest()[:12] and 'ok15' in lt and 'ok025' in lt:
            e['lilt'] = {'ok15': lt['ok15'], 'ok025': lt['ok025']}     # recognised after the contour x1.5 / x0.25
        if kind == 'rir':
            e['fmt'] = 'wav'
        elif kbps != 24:
            e['kbps'] = kbps
        manifest[cid] = e
        s = stats.setdefault(pk, {'clips': 0, 'bytes': 0, 'dur': 0.0})
        s['clips'] += 1
        s['bytes'] += len(data)
        s['dur'] += m['dur']
    # R14: a clip rejected here can leave its crossed set incomplete; such a set leaves this pack whole (its other
    # clips stay rendered), so validate never sees a cue with fewer than four answers
    rej = {rj['id'] for rj in rejects}
    r14rows = [r for r in rows_all if 'r14' in (r.get('tags') or []) and r['id'] in manifest]
    if rej and r14rows:
        keep2, rep2 = r14.select(r14rows)
        ids2 = {r['id'] for r in keep2}
        for r in r14rows:
            if r['id'] not in ids2:
                e = manifest.pop(r['id'])
                s2 = stats[e['pack']]
                s2['clips'] -= 1
                s2['bytes'] -= len(base64.b64decode(packs[e['pack']].pop(r['id'])))
                s2['dur'] -= e['dur']
                log('DROP (set incomplete after MP3 ASR)', r['id'])
        rep = json.load(open(WORK / 'r14_sets.json'))
        rep.update({'complete': dict(rep2['complete']), 'after_mp3': rep2['dropped']})
        json.dump(rep, open(WORK / 'r14_sets.json', 'w'), indent=1)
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
                   'dur': round(s['dur'], 1), 'exercises': PACK_EXERCISES.get(pk, []), 'stage': layout.stage_of(pk),
                   'single': pk not in layout.SINGLE_OUT}
        if pk in layout.SINGLE_OUT:
            reg[pk]['what'] = PACK_WHAT.get(pk, pk)
        log(f"pack {pk}: {s['clips']} clips, {s['dur']:.1f} s, {s['bytes'] / 1e6:.3f} MB mp3, {size / 1e6:.3f} MB js")
    write_js(STAGE / 'data' / 'manifest.js', 'window.ES = window.ES || {}; ES.data = ES.data || {}; ES.data.manifest',
             {'version': MANIFEST_VERSION, 'sr': SR, 'kbps': 24, 'built': utc_now(), 'clips': manifest})
    write_js(STAGE / 'data' / 'packs.js', 'window.ES = window.ES || {}; ES.data = ES.data || {}; ES.data.packs', reg)
    total = sum(s['bytes'] for s in stats.values())
    single = sum(s['bytes'] for pk, s in stats.items() if pk not in layout.SINGLE_OUT)
    log(f'TOTAL {len(manifest)} clips, {total / 1e6:.3f} MB mp3; in the single offline file {single / 1e6:.3f} MB '
        f'(budget {BUDGET_SINGLE / 1e6:.1f} MB); {len(rejects)} rejected after MP3 coding')
    json.dump({'total_bytes': total, 'packs': reg}, open(WORK / 'pack-summary.json', 'w'), indent=1)
    json.dump({'version': MANIFEST_VERSION, 'clips': manifest}, open(WORK / 'manifest.json', 'w'))
    return 0 if single <= BUDGET_SINGLE else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
