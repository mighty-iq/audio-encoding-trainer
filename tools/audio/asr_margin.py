"""Recogniser margin of the shipped crossed-set clips (RV11b-stimuli S11b-05; a report, nothing is changed).

pack.py keeps a clip when one recogniser pass on its decoded MP3 hears it as pack.judge() asks. The re-check found
that about 3 % of the new clips flip on a few silent milliseconds (the MP3's end padding kept). This runs a second pass
on every shipped R14 clip with 30 ms of silence after the decoded audio and lists the clips that pass the shipped
decoding but not the padded one: candidates for a render with another sample in a later round.
Usage: python3 -I tools/audio/asr_margin.py [--limit N]   (writes ../stimwork/asr_margin.json; resumable)
"""
import base64
import json
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import REPO, SR, WORK, Log, mp3_decode  # noqa: E402


def js_obj(path):
    line = path.read_text().split('\n', 2)[1]
    j = line.rindex('||', 0, 200)
    i = min(k for k in (line.find('= {', j), line.find('= [', j)) if k >= 0)
    return json.loads(line[i + 2:].rstrip().rstrip(';'))


def main(argv):
    import asr
    import pack
    log = Log('asr-margin')
    lim = int(argv[argv.index('--limit') + 1]) if '--limit' in argv else None
    man = js_obj(REPO / 'data' / 'manifest.js')['clips']
    ids = sorted(c for c, e in man.items() if 'r14' in (e.get('tags') or []) and e['kind'] != 'rir')
    out_path = WORK / 'asr_margin.json'
    done = json.loads(out_path.read_text()) if out_path.exists() else {}
    packs, rec, n = {}, asr.recogniser('parakeet'), 0
    for cid in ids:
        if cid in done:
            continue
        if lim is not None and n >= lim:
            break
        e = man[cid]
        if e['pack'] not in packs:
            packs[e['pack']] = js_obj(REPO / 'audio' / f"pack-{e['pack']}.js")
        x = mp3_decode(base64.b64decode(packs[e['pack']][cid]))
        heard, _ = rec.run(np.concatenate([x, np.zeros(int(0.03 * SR), dtype=x.dtype)]))
        row = dict(e, id=cid)
        done[cid] = {'ok': bool(pack.judge(row, heard)), 'heard': heard}
        n += 1
        if n % 100 == 0:
            out_path.write_text(json.dumps(done, indent=0))
            log(f'{n} clips checked')
    out_path.write_text(json.dumps(done, indent=0))
    seen = [c for c in ids if c in done]
    bad = sorted(c for c in seen if not done[c]['ok'])
    log(f'padded second pass: {len(seen) - len(bad)} of {len(seen)} checked pass ({len(ids)} shipped R14 clips); flips: {len(bad)}')
    for c in bad:
        log('flip', c, '|', man[c]['text'], '| heard:', done[c]['heard'])
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
