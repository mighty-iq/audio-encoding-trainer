"""Plan 1.1 D9 lilt gate, build-time part (CONTRACTS-v1.1 §10): every training speech clip, decoded from the MP3 the
app ships, goes through the app's own contour code (js/audio/dsp/psola.js via tools/audio/lilt.mjs) at x1.5
("lively") and x0.25 ("flat"); the recogniser then judges each result with the rule every clip passes (pack.judge).
Results go to the 'lilt' database keyed by clip id with the MP3's hash; pack.py writes `lilt: {ok15, ok025}` into the
manifest for clips whose MP3 is unchanged, so the engine can leave failing clips out of the lilt conditions. The gate
(ES.audio.native.liltOk) also needs the owner's blind check: `blind` writes 20 random processed clips (both
conditions, unlabelled) and a private key OUTSIDE the repository.
Usage: python3 -I tools/audio/lilt_gate.py all | prepare | run | judge [--limit N] | report | control | blind OUT_DIR
(`all` = prepare, run, judge, control, report; every step resumes where it stopped.)
"""
import base64
import hashlib
import json
import random
import subprocess
import sys
import time

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import REPO, SR, STAGE, WORK, Log, Results, mp3_decode  # noqa: E402

KINDS = ('phrase', 'sentence', 'intro', 'turn', 'word', 'digit')
CONDS = {'15': 1.5, '025': 0.25}
IN, OUT = WORK / 'lilt' / 'in', WORK / 'lilt' / 'out'


def staged_mp3():
    """{clip id: MP3 bytes} of every training speech clip in the staged packs, with its manifest entry."""
    man = json.load(open(WORK / 'manifest.json'))['clips']
    out = {}
    for p in sorted((STAGE / 'audio').glob('pack-*.js')):
        line = p.read_text().split('\n', 2)[1]
        i = line.index('= {', line.rindex('||', 0, 200) if '||' in line[:200] else 0)
        clips = json.loads(line[i + 2:].rstrip().rstrip(';'))
        for cid, b64 in clips.items():
            e = man.get(cid)
            if e and e['set'] == 'train' and e['kind'] in KINDS and e.get('fmt') != 'wav':
                out[cid] = (base64.b64decode(b64), e)
    return out


def h_of(data):
    return hashlib.sha1(data).hexdigest()[:12]


def prepare(log):
    import numpy as np
    IN.mkdir(parents=True, exist_ok=True)
    have = {f.name for f in IN.glob('*.f32')}
    n = 0
    for cid, (data, _) in staged_mp3().items():
        name = f'{cid}__{h_of(data)}.f32'
        if name in have:
            continue
        y = mp3_decode(data).astype(np.float32)
        (IN / name).write_bytes(y.astype('<f4').tobytes())
        n += 1
    log(f'lilt prepare: {n} clips decoded into {IN}')


def run(log):
    t0 = time.time()
    r = subprocess.run(['node', str(REPO / 'tools' / 'audio' / 'lilt.mjs'), str(IN), str(OUT)], capture_output=True, text=True)
    log(r.stdout.strip() or r.stderr.strip()[-400:], f'({time.time() - t0:.0f} s)')
    return r.returncode


def judge(log, limit=None):
    import numpy as np

    import asr
    import pack
    rows = {r['id']: r for r in pack.rows()}
    db = Results('lilt')
    rec = asr.recogniser('parakeet')
    info = {}
    if (OUT / 'info.jsonl').exists():
        for line in (OUT / 'info.jsonl').read_text().splitlines():
            if line.strip():
                d = json.loads(line)
                info[d['name']] = d
    todo = []
    for cid, (data, e) in staged_mp3().items():
        h = h_of(data)
        r = db.get(cid)
        if r and r.get('h') == h and all(f'ok{c}' in r for c in CONDS):
            continue
        if f'{cid}__{h}' in info and cid in rows:
            todo.append((cid, h))
    log(f'lilt judge: {len(todo)} clips to judge')
    for n, (cid, h) in enumerate(todo[:limit] if limit else todo):
        d = info[f'{cid}__{h}']
        row = {'id': cid, 'h': h, 'sdIn': d['sdIn'], 'median': d['median']}
        for c, k in CONDS.items():
            p = OUT / f'{cid}__{h}.k{c}.f32'
            y = np.frombuffer(p.read_bytes(), dtype='<f4')
            heard, _ = rec.run(y)
            row[f'ok{c}'] = bool(pack.judge(rows[cid], heard))
            row[f'heard{c}'] = heard
            row[f'sd{c}'] = d['out'].get(str(k), d['out'].get(f'{k}', {})).get('sd')
        db.put(row)
        if (n + 1) % 100 == 0:
            log(f'lilt judge: {n + 1} done')
    return 0


def stats():
    """Pass rates per condition (overall and per kind) and the contour change actually reached, over the clips of
    the current staged build."""
    db = Results('lilt')
    cur = staged_mp3()
    rows = [(db.get(cid), e) for cid, (data, e) in cur.items() if db.get(cid) and db.get(cid).get('h') == h_of(data)]
    out = {'clips': len(cur), 'judged': len(rows), 'kinds': {}}
    for c in CONDS:
        ok = sum(1 for r, _ in rows if r.get(f'ok{c}'))
        out[f'pass{c}'] = round(ok / max(1, len(rows)), 4)
        out[f'n_ok{c}'] = ok
    for r, e in rows:
        k = out['kinds'].setdefault(e['kind'], {'n': 0, 'ok15': 0, 'ok025': 0})
        k['n'] += 1
        k['ok15'] += bool(r.get('ok15'))
        k['ok025'] += bool(r.get('ok025'))
    import statistics
    for c in CONDS:
        ratios = [r[f'sd{c}'] / r['sdIn'] for r, _ in rows if r.get(f'sd{c}') is not None and r.get('sdIn', 0) > 0.3]
        out[f'sdRatio{c}'] = round(statistics.median(ratios), 3) if ratios else None
        q = sorted(ratios)
        out[f'sdRatio{c}IQR'] = [round(q[len(q) // 4], 3), round(q[3 * len(q) // 4], 3)] if q else None
    return out


def control(log, n=300, seed='lilt-control-1'):
    """How often the strict word-for-word rule fails after a mild change that is not a pitch change: n random clips
    of the set, decoded MP3 plus white noise at +30 dB SNR (re the clip's active level), the same judge. Every clip
    passed on its own audio when it was kept, so any change shows how many sat at the edge of the rule."""
    import numpy as np

    import asr
    import pack
    from common import active_level_db
    rows = {r['id']: r for r in pack.rows()}
    cur = staged_mp3()
    db = Results('lilt')
    ids = sorted(cid for cid in cur if cid in rows and db.get(cid))
    pick = random.Random(seed).sample(ids, min(n, len(ids)))
    rec = asr.recogniser('parakeet')
    ok = ok15 = ok025 = 0
    out = []
    for i, cid in enumerate(pick):
        x = np.frombuffer((IN / f'{cid}__{h_of(cur[cid][0])}.f32').read_bytes(), dtype='<f4').astype(np.float64)
        noise = np.random.default_rng(i).standard_normal(len(x)) * 10 ** ((active_level_db(x) - 30) / 20)
        heard, _ = rec.run((x + noise).astype(np.float32))
        g = bool(pack.judge(rows[cid], heard))
        r = db.get(cid)
        ok, ok15, ok025 = ok + g, ok15 + bool(r.get('ok15')), ok025 + bool(r.get('ok025'))
        out.append({'id': cid, 'ok': g, 'heard': heard})
    res = {'n': len(pick), 'control_pass': ok / len(pick), 'lilt15_pass_same_clips': ok15 / len(pick),
           'lilt025_pass_same_clips': ok025 / len(pick), 'rows': out}
    json.dump(res, open(WORK / 'lilt-control.json', 'w'), indent=1)
    log(f"lilt control: {res['control_pass']:.1%} recognised with +30 dB SNR noise vs {res['lilt15_pass_same_clips']:.1%} "
        f"(x1.5) and {res['lilt025_pass_same_clips']:.1%} (x0.25) on the same {len(pick)} clips")


def blind(out_dir, log, n=20, seed='earshot-lilt-blind-1'):
    """n random processed clips, half x1.5 and half x0.25, from clips that passed in that condition, spread over
    voices and kinds; WAV (16-bit) and MP3 files named only by number; key.json (private) says which is which."""
    import numpy as np
    import soundfile as sf

    from common import mp3_encode
    import pathlib
    out_dir = pathlib.Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    db = Results('lilt')
    cur = staged_mp3()
    rng = random.Random(seed)
    pool = {c: [cid for cid, (data, e) in sorted(cur.items()) if (db.get(cid) or {}).get('h') == h_of(data)
                and (db.get(cid) or {}).get(f'ok{c}')] for c in CONDS}
    picks, used_voice = [], set()
    conds = ['15'] * (n // 2) + ['025'] * (n - n // 2)
    rng.shuffle(conds)
    for c in conds:
        cands = [cid for cid in pool[c] if cur[cid][1]['voice'] not in used_voice and cid not in {p[0] for p in picks}]
        cid = rng.choice(cands or pool[c])
        used_voice.add(cur[cid][1]['voice'])
        picks.append((cid, c))
    key = []
    for i, (cid, c) in enumerate(picks, 1):
        h = h_of(cur[cid][0])
        y = np.frombuffer((OUT / f'{cid}__{h}.k{c}.f32').read_bytes(), dtype='<f4')
        y = y * (10 ** ((-23 - 20 * np.log10(np.sqrt(np.mean(y.astype(np.float64) ** 2)) + 1e-9)) / 20))
        y = np.clip(y, -0.99, 0.99)
        name = f'clip-{i:02d}'
        sf.write(str(out_dir / f'{name}.wav'), y, SR, subtype='PCM_16')
        (out_dir / f'{name}.mp3').write_bytes(mp3_encode(y.astype(np.float32), 64))
        e = cur[cid][1]
        key.append({'file': name, 'clip': cid, 'condition': 'lively x1.5' if c == '15' else 'flat x0.25',
                    'k': CONDS[c], 'voice': e['voice'], 'kind': e['kind'], 'text': e['text']})
    (out_dir / 'key.json').write_text(json.dumps({'note': 'PRIVATE: which processing each blind clip had (D9 lilt gate).',
                                                  'seed': seed, 'clips': key}, indent=1))
    (out_dir / 'files.json').write_text(json.dumps({'note': 'Blind clips for the D9 lilt check: 16 kHz mono, -23 dB '
                                                    'RMS; each is a training clip after a pitch-contour change. Mark '
                                                    'any that sounds broken (garbled, buzzy, warbling, clicks).',
                                                    'files': [k['file'] for k in key]}, indent=1))
    log(f'blind: {len(key)} clips in {out_dir} ({sum(1 for k in key if k["k"] == 1.5)} x1.5, '
        f'{sum(1 for k in key if k["k"] == 0.25)} x0.25)')


if __name__ == '__main__':
    lg = Log('lilt')
    a = sys.argv[1:]
    cmd = a[0] if a else 'report'
    if cmd == 'all':
        prepare(lg)
        run(lg)
        judge(lg)
        if not (WORK / 'lilt-control.json').exists():
            control(lg)
        json.dump(stats(), open(WORK / 'lilt-stats.json', 'w'), indent=1)
    elif cmd == 'control':
        control(lg)
    elif cmd == 'prepare':
        prepare(lg)
    elif cmd == 'run':
        sys.exit(run(lg))
    elif cmd == 'judge':
        sys.exit(judge(lg, int(a[a.index('--limit') + 1]) if '--limit' in a else None))
    elif cmd == 'report':
        s = stats()
        json.dump(s, open(WORK / 'lilt-stats.json', 'w'), indent=1)
        print(json.dumps(s, indent=1))
    elif cmd == 'blind':
        blind(a[1], lg)
