"""Backlog B-11 (RV11b-stimuli S11b-05): a second recogniser opinion on every shipped training speech clip.

pack.py keeps a clip when ONE Parakeet pass on its decoded MP3 hears it as pack.judge() asks; the 1.1 re-check found
that a few silent milliseconds flip about 6 % of the crossed-set clips. This step:
1. pad: runs a second Parakeet pass on every shipped training speech clip with 30 ms of silence after its decoded MP3
   (cached in ../stimwork/asr_margin.json, the file asr_margin.py started for the R14 clips);
2. whisper: for the clips that flip, asks a second recogniser (Whisper base.en) about the shipped decoding;
3. report: a clip is FRAGILE when both the padded pass and Whisper miss it (two of three opinions against it); the
   list goes to ../stimwork/b11.json with what each recogniser heard;
4. rerender: fragile clips get another take (render_phrases.render_item with `strict`: a take must pass the plain
   and the padded pass), in the same voice, text and set; their old rows are marked not ok (why 'b11-fragile') only
   when a new take passes, so a crossed set never loses a member. Conversation turns are re-taken in their own voice
   only (a role is never voiced again here: the exchange's R13/R17 checks were run on its voices).
5. turns (1.2): fragile Conversation turns get a strict new take in the same voice and words, tried in a scratch
   database ('b11turns'); only a take that passes replaces the shipped one;
6. events (1.2): fragile callouts and shouts are set aside (why 'b11-fragile') while every call sign keeps three
   shipped voices of each sex.
Usage: python3 -I tools/audio/asr_recheck.py pad|whisper|report|rerender|turns|events|all [--limit N]
"""
import base64
import json
import sys

import numpy as np

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import REPO, SR, WORK, Log, Results, mp3_decode  # noqa: E402

SPEECH = ('word', 'name', 'number', 'phrase', 'sentence', 'intro', 'digit', 'turn', 'callout', 'shout')
PAD_S = 0.03
MARGIN = WORK / 'asr_margin.json'
OUT = WORK / 'b11.json'


def js_obj(path):
    line = path.read_text().split('\n', 2)[1]
    j = line.rindex('||', 0, 200)
    i = min(k for k in (line.find('= {', j), line.find('= [', j)) if k >= 0)
    return json.loads(line[i + 2:].rstrip().rstrip(';'))


class Shipped:
    def __init__(self):
        self.man = js_obj(REPO / 'data' / 'manifest.js')['clips']
        self.packs = {}

    def ids(self):
        return sorted(c for c, e in self.man.items() if e['set'] == 'train' and e['kind'] in SPEECH)

    def audio(self, cid):
        e = self.man[cid]
        if e['pack'] not in self.packs:
            self.packs[e['pack']] = js_obj(REPO / 'audio' / f"pack-{e['pack']}.js")
        return mp3_decode(base64.b64decode(self.packs[e['pack']][cid]))


def load(path):
    return json.loads(path.read_text()) if path.exists() else {}


def pad(log, limit=None):
    import asr
    import pack
    S, done = Shipped(), load(MARGIN)
    rec, n = asr.recogniser('parakeet'), 0
    for cid in S.ids():
        if cid in done and 'ok' in done[cid]:
            continue
        if limit is not None and n >= limit:
            break
        x = S.audio(cid)
        heard, _ = rec.run(np.concatenate([x, np.zeros(int(PAD_S * SR), dtype=x.dtype)]))
        done[cid] = {'ok': bool(pack.judge(dict(S.man[cid], id=cid), heard)), 'heard': heard}
        n += 1
        if n % 100 == 0:
            MARGIN.write_text(json.dumps(done, indent=0))
            log(f'pad: {n} clips checked')
    MARGIN.write_text(json.dumps(done, indent=0))
    ids = S.ids()
    flips = [c for c in ids if c in done and not done[c]['ok']]
    log(f'pad: {sum(1 for c in ids if c in done)} of {len(ids)} shipped training speech clips checked, {len(flips)} flip')
    return 0


def whisper(log):
    import asr
    import pack
    S, done = Shipped(), load(MARGIN)
    rec = asr.recogniser('whisper')
    n = 0
    for cid in S.ids():
        d = done.get(cid)
        if not d or d.get('ok') or 'whisper_ok' in d:
            continue
        heard, _ = rec.run(S.audio(cid))
        d.update({'whisper': heard, 'whisper_ok': bool(pack.judge(dict(S.man[cid], id=cid), heard))})
        n += 1
    MARGIN.write_text(json.dumps(done, indent=0))
    log(f'whisper: {n} flipped clips asked')
    return 0


def report(log):
    S, done = Shipped(), load(MARGIN)
    ids = S.ids()
    flips = [c for c in ids if c in done and not done[c]['ok']]
    fragile = [c for c in flips if done[c].get('whisper_ok') is False]
    by_kind = {}
    for c in ids:
        k = S.man[c]['kind']
        b = by_kind.setdefault(k, {'clips': 0, 'flip': 0, 'fragile': 0})
        b['clips'] += 1
        b['flip'] += c in flips
        b['fragile'] += c in fragile
    out = {'checked': sum(1 for c in ids if c in done), 'shipped': len(ids), 'flips': len(flips),
           'fragile': [{'id': c, 'text': S.man[c]['text'], 'pad': done[c]['heard'], 'whisper': done[c].get('whisper')}
                       for c in fragile], 'by_kind': by_kind}
    OUT.write_text(json.dumps(out, indent=1))
    log(f"report: {out['checked']} checked, {len(flips)} flip on the padded pass, {len(fragile)} fragile "
        f"(Whisper misses them too); by kind {by_kind}")
    return 0


def job_items():
    """{clip id: (job item, db)} for every render-job item and its alternatives."""
    import jobs as J
    out = {}
    for name, fn in J.JOBS.items():
        if name in ('matrix', 'stories', 'twovoices'):
            continue
        for it in fn():
            for v in [it] + [dict(it, **a) for a in it.get('alts', [])]:
                out.setdefault(v['id'], (it, 'sentences'))
    return out


def rerender(log, limit=None):
    """A strict new take for every fragile clip that a render job made; the shipped row is set aside only when the new
    take passes."""
    import asr
    import render_phrases as RP
    rep = load(OUT)
    frag = [f['id'] for f in rep.get('fragile', [])]
    items = job_items()
    res = Results('sentences')
    rec = asr.recogniser('parakeet')
    n = kept = 0
    for cid in frag:
        if limit is not None and n >= limit:
            break
        hit = items.get(cid)
        old = res.get(cid)
        if not hit or not old or not old.get('ok'):
            log('b11', cid, 'not from a phrase job (or not in the sentences db): reported only')
            continue
        it, _ = hit
        variants = [it] + [dict(it, **a, tries=2) for a in it.get('alts', [])]
        cand = [v for v in variants if v['id'] != cid and res.get(v['id']) is None]
        ok = False
        for v in cand:
            v = dict(v, strict=True)
            if RP.render_variant(v, rec, res, log):
                ok = True
                break
        n += 1
        if ok:
            res.put(dict(old, ok=False, why='b11-fragile', replaced_by=v['id']))
            kept += 1
            log('b11', cid, 'replaced by', v['id'])
        else:
            log('b11', cid, 'no strict take passed; kept as it is')
    log(f'b11 rerender: {n} fragile clips tried, {kept} replaced')
    return 0


def retake_turns(log):
    """Fragile Conversation turns (render_conversation.py rows in the 'sentences' database, same id for every take): a
    strict new take in the same voice and words, tried in a scratch database; only a take that passes replaces the
    shipped one (render_variant writes the WAV only then), so a failed try never takes a turn out of an exchange."""
    import asr
    import content_conversation as CC
    import render_conversation as RC
    import render_phrases as RP
    rep = load(OUT)
    frag = [f['id'] for f in rep.get('fragile', []) if '.turn.conv-' in f['id']]
    res, scratch = Results('sentences'), Results('b11turns')
    by_id = {c['id']: c for c in CC.items()}
    rec = asr.recogniser('parakeet')
    kept = 0
    for cid in frag:
        old = res.get(cid)
        if not old or not old.get('ok') or old.get('b11') == 'retake':
            continue
        voice, rest = cid.split('.turn.')
        ex, n = rest.rsplit('-', 1)
        it = dict(RC.turn_item(by_id[ex], int(n) - 1, voice), strict=True, speed=old.get('rate', 1.0))
        if RP.render_variant(it, rec, scratch, log):
            res.put(dict(scratch.get(cid), b11='retake'))
            kept += 1
            log('b11', cid, 'new strict take kept')
        else:
            log('b11', cid, 'no strict take passed; the shipped take stays')
    log(f'b11 turns: {len(frag)} fragile, {kept} new takes')
    return 0


def drop_events(log):
    """Fragile event speech (callouts, shouts) is set aside when every call sign keeps three shipped voices of each sex
    in some wording (the brief's six voices of both sexes); otherwise it is only reported."""
    import content_events as CE
    rep = load(OUT)
    frag = [f['id'] for f in rep.get('fragile', []) if '.callout.' in f['id'] or '.shout.' in f['id']]
    res = Results('events')
    ship = {it['id']: it for it in CE.call_items() if it['voice'] in CE.SHIP_VOICES}
    def cover(out):
        by = {}
        for i, it in ship.items():
            r = res.get(i, {})
            if r.get('ok') and i not in out:
                by.setdefault(it['call'], {}).setdefault(it['voice'][1], set()).add(it['voice'])
        return all(len(v.get('f', ())) >= 3 and len(v.get('m', ())) >= 3 for v in by.values()) and len(by) == len(CE.NAMES)
    out = set()
    for cid in frag:
        if cid.split('.')[2] == 'callout' and not cover(out | {cid}):
            log('b11', cid, 'kept: a call sign would lose a voice of one sex')
            continue
        out.add(cid)
    for cid in sorted(out):
        r = res.get(cid)
        if r and r.get('ok'):
            res.put(dict(r, ok=False, why='b11-fragile'))
            log('b11', cid, 'set aside (fragile)')
    log(f'b11 events: {len(frag)} fragile, {len(out)} set aside')
    return 0


def main(argv):
    log = Log('b11')
    lim = int(argv[argv.index('--limit') + 1]) if '--limit' in argv else None
    step = argv[1] if len(argv) > 1 else 'all'
    if step in ('pad', 'all'):
        pad(log, lim)
    if step in ('whisper', 'all'):
        whisper(log)
    if step in ('report', 'all'):
        report(log)
    if step == 'rerender':
        rerender(log, lim)
    if step == 'turns':
        retake_turns(log)
    if step == 'events':
        drop_events(log)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
