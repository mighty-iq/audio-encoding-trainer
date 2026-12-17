"""Validate the generated data against docs/dev/CONTRACTS.md §6 and the stimulus rules:
schema of every manifest entry, packs <-> manifest consistency, train/probe separation (voices and probe
content), ASR pass rate of kept clips (>= 98 %), the audio budget (pack.BUDGET), and the 1.1 minimums of plan
D1-D4 (pools, beds, natural held-out readers, measured rooms, first-session size).
Usage: python3 -I tools/audio/validate.py [--publish]   (checks the staged set in ../stimwork/stage; exit 1 on
any failure; report in ../stimwork/validate.json). --publish copies a valid staged set into data/ and audio/,
file by file with an atomic rename, and removes pack files the new set no longer has.
"""
import base64
import json
import re
import sys

sys.path.insert(0, __import__('os').path.dirname(__file__))
import os  # noqa: E402
import shutil  # noqa: E402

from common import REPO, STAGE, WORK, Log  # noqa: E402

KINDS = {'word', 'name', 'number', 'phrase', 'sentence', 'digit', 'intro', 'story', 'bed', 'rir', 'turn',
         'callout', 'shout'}                               # 1.2: event speech (render_events.py)
SRCS = {'kokoro', 'piper-libritts', 'librivox', 'audiomnist', 'cremad', 'speechocean', 'ms-snsd', 'synth', 'air',
        'music'}                                         # 1.2: recorded music (music.py)
ID_RE = re.compile(r'^[a-z0-9-]+\.[a-z0-9_-]+\.[a-z]+\.[a-z0-9-]+(\.[0-9]+)?$')
from pack import BUDGET_SINGLE  # noqa: E402
FIRST_JS = 4.0e6         # plan D1: a first session loads at most this much (JS bytes)
BEDS = {'babble', 'cafe', 'party', 'street', 'station', 'hall', 'hum',
        'lang', 'music', 'bar'}                          # 1.2 D1: other-language crowds, music, bar scenes


def js_obj(path):
    """Parse a generated classic script `<prefix> = <json>;` (the JSON starts after the last ' = ' of line 2)."""
    line = path.read_text().split('\n', 2)[1]
    j = line.rindex('||', 0, 200)
    i = min(k for k in (line.find('= {', j), line.find('= [', j)) if k >= 0)
    return json.loads(line[i + 2:].rstrip().rstrip(';'))


def publish(log):
    for d in ('data', 'audio'):
        (REPO / d).mkdir(exist_ok=True)
        new = {f.name for f in (STAGE / d).glob('*.js')}
        for f in sorted((STAGE / d).glob('*.js')):
            tmp = REPO / d / f'.{f.name}.tmp'
            shutil.copyfile(f, tmp)
            os.replace(tmp, REPO / d / f.name)
        for f in (REPO / d).glob('*.js'):
            if f.name not in new:
                f.unlink()
    log('published the staged set to data/ and audio/')


def r14_checks(clips, vocab, errs):
    """R14 (CONTRACTS-v1.1 §7): every scored word's cue (its voice and every other word of the item) is shared by at
    least four items with different answers, in every pack stage (a set lies in one pack); the call-sign voices say
    every word of their family with every number of their set."""
    from collections import defaultdict
    def cue_check(name, items, keys_of, voice_of):
        if not items or not all(voice_of(it) for it in items):
            return                                      # a build before R14 (items without their voice)
        cues = defaultdict(set)
        for it in items:
            w = list(it['words'])
            for j, k in enumerate(keys_of(it)):
                c = w[:k] + ['_'] + w[k + 1:]
                cues[(voice_of(it), j, ' '.join(c))].add(w[k])
        bad = [(k, len(v)) for k, v in cues.items() if len(v) < 4]
        if bad:
            errs.append(f'R14 {name}: {len(bad)} cues with fewer than four answers, e.g. {bad[:2]}')
    cue_check('Far', vocab.get('phrases', []), lambda it: it['keys'], lambda it: it.get('voice'))
    cue_check('Strange', vocab.get('sus', []), lambda it: it['keys'], lambda it: it.get('voice'))
    cue_check('Repair', vocab.get('repair', []), lambda it: [it['key']], lambda it: it.get('voice'))
    cs = [e for e in clips.values() if 'callsign' in (e.get('tags') or []) and e['set'] == 'train']
    if any('r14' in (e.get('tags') or []) for e in cs):
        cue_check('Crowd', [{'words': e['words'], 'voice': e['voice']} for e in cs], lambda it: [1, 2], lambda it: it['voice'])
        packs = defaultdict(set)
        for e in cs:
            packs[e['voice']].add(e['pack'])
        split = sorted(v for v, p in packs.items() if len(p) > 1)
        if split:
            errs.append(f'R14 Crowd: voices whose phrases sit in two packs: {split}')
    for e in vocab.get('echo14', []):
        for f in e['facts']:
            if len(f['values']) < 4:
                errs.append(f"R14 Echo {e['voice']} {f['fact']}: {len(f['values'])} values")
            if len({clips[v['clip']]['pack'] for v in f['values'] if v['clip'] in clips}) > 1:
                errs.append(f"R14 Echo {e['voice']} {f['fact']}: values in two packs")


def fix4_checks(clips, vocab, errs, warn, rep):
    """Fix round 4 (RV11b-stimuli): no training text near a Lab probe sentence (S11b-02, probe_near.py); every Repair
    frame's shipped endings of one syllable count and close in length (S11b-03: longest/shortest lost stretch, warned
    above 1.25); the six-option extras are never an answer of a crossed set (S11b-04)."""
    import collections
    import probe_near
    import content_r14
    train = [e['text'] for e in clips.values() if e['set'] == 'train' and e.get('text') and e['kind'] not in ('bed', 'rir')]
    near = probe_near.scan(train, vocab)
    for kind, pt, t, why in near[:20]:
        errs.append(f'training text near a Lab {kind} probe sentence: "{t}" ~ "{pt}" ({"; ".join(why)})')
    if len(near) > 20:
        errs.append(f'... {len(near) - 20} more training texts near a Lab probe sentence')
    by_item = {e['item']: cid for cid, e in clips.items() if e.get('item')}
    frames = collections.defaultdict(list)
    for it in vocab.get('repair', []):
        cid = by_item.get(it['id'])
        wt = clips[cid].get('wt') if cid else None
        d = wt[it['key']][1] - wt[it['key']][0] if wt and it['key'] < len(wt) and wt[it['key']] else None
        frames[(it.get('voice'), it.get('frame'))].append((it['keyword'], d))
    ratios = []
    for (v, f), ends in frames.items():
        syl = {content_r14.syllables(w) for w, _ in ends}
        if len(syl) > 1:
            errs.append(f'Repair {v} "{f}": endings of mixed syllable counts {ends}')
        ds = [d for _, d in ends if d]
        if len(ds) == len(ends) and min(ds) > 0:
            r = max(ds) / min(ds)
            ratios.append(r)
            if r > 1.25:
                warn.append(f'Repair {v} "{f}": lost stretches {max(ds):.3f}/{min(ds):.3f} s (ratio {r:.2f} > 1.25)')
    if ratios:
        ratios.sort()
        rep['repair_ratio'] = {'frames': len(ratios), 'median': round(ratios[len(ratios) // 2], 3), 'max': round(ratios[-1], 3),
                               'over_1_25': sum(1 for r in ratios if r > 1.25)}
    answers = {w for it in vocab.get('repair', []) for w in it.get('set', [])} | \
        {w for it in vocab.get('phrases', []) for k in it.get('keys', []) for w in [it['words'][k]]} | \
        {w for it in vocab.get('sus', []) for k in it.get('keys', []) for w in [it['words'][k]]} | \
        {w for e in clips.values() if 'callsign' in (e.get('tags') or []) for w in (e.get('words') or [])[1:2]}
    for w, ex in (vocab.get('sixExtra') or {}).items():
        bad = sorted(set(ex) & answers)
        if bad:
            errs.append(f'six-option extras of {w} are answers elsewhere: {bad}')


def minimums(clips, vocab, reg, errs, warn, voices=None):
    """Plan D1-D4 (brief m3-stimuli): pools with audio, recorded beds, held-out natural readers, measured rooms,
    the shared Voices lines and the first-session download."""
    need = {'phrases': 150, 'echo': 150, 'repair': 300}
    if vocab.get('echo14'):           # R14: Echo's messages are composed of one-fact sentences (count those)
        need.pop('echo')
        n_echo = sum(len(f['values']) for e in vocab['echo14'] for f in e['facts'])
        if n_echo < 150:
            errs.append(f'vocab.echo14: {n_echo} fact sentences with audio (plan D4 needs 150)')
    for key, n in need.items():
        if len(vocab.get(key, [])) < n:
            errs.append(f'vocab.{key}: {len(vocab.get(key, []))} items with audio (plan D4 needs {n})')
    r14_checks(clips, vocab, errs)
    beds = [e for e in clips.values() if e['kind'] == 'bed' and e['set'] == 'train']
    long_ = [e for e in beds if e['dur'] >= 60]
    if len(long_) < 20:
        errs.append(f'recorded beds of >= 60 s: {len(long_)} (plan D4 needs 20)')
    if len(long_) != len(beds):
        warn.append(f'{len(beds) - len(long_)} training beds shorter than 60 s')
    probe_open = {it['voice'] for it in vocab.get('openProbe', [])}
    if len(probe_open) < 8:
        errs.append(f'held-out natural readers with open-set sentences: {len(probe_open)} (E1 needs 8)')
    train_open = {it['voice'] for it in vocab.get('open', [])}
    if train_open & probe_open:
        errs.append(f'readers both in training and held out: {sorted(train_open & probe_open)}')
    rirs = [e for e in clips.values() if e['kind'] == 'rir']
    for e in rirs:
        if not all(isinstance(e.get(k), (int, float)) for k in ('rt60', 'drr')) or not isinstance(e.get('room'), dict):
            errs.append(f"room response {e['text']}: rt60/drr/room metadata missing")
    measured = [e for e in rirs if not (e.get('room') or {}).get('synthetic')]
    if len(measured) < 15:
        warn.append(f'measured rooms: {len(measured)} responses (plan D3: about 20)')
    # 1.2 D2 fallback (synth_rooms.py): synthesised rooms are never called measured and never held out
    for e in rirs:
        r = e.get('room') or {}
        if e.get('voice') == 'synth.rooms' and not (r.get('synthetic') and 'synthesised' in str(r.get('name', ''))):
            errs.append(f"room response {e['text']}: a synthesised room must carry room.synthetic and say so in its name")
    for ln in vocab.get('voicesLines', []):
        miss = sorted({v for v, d in (voices or {}).items() if d.get('cast')} - set(ln.get('voices', [])))
        if miss:
            warn.append(f"Voices line {ln['id']} missing for {len(miss)} cast voices: {miss[:6]}")
    # M6: Conversation (D7) and the Lab's weekly Two voices (E2)
    convs = vocab.get('conversations', [])
    if len(convs) < 60:
        errs.append(f'vocab.conversations: {len(convs)} exchanges (plan D7 needs 60)')
    for c in convs:
        for i, t in enumerate(c['turns']):
            e = clips.get(t['clip'])
            if not e or e['kind'] != 'turn' or e['set'] != 'train' or e['pack'] not in ('conversation', 'conversation2') \
                    or not e.get('wt'):
                errs.append(f"{c['id']} turn {i}: clip {t['clip']} missing, not a training turn or without word times")
            elif e['voice'] != c['voices'][t['role']] or e['words'] != t['words']:
                errs.append(f"{c['id']} turn {i}: voice or words differ from the clip")
        if not 2 <= len(c['questions']) <= 3 or not 3 <= len(c['turns']) <= 5 or c['talkers'] not in (2, 3):
            errs.append(f"{c['id']}: shape")
        for q in c['questions']:
            if q['answer'] not in c['turns'][q['turn']]['words'] or len(q['foils']) < 3:
                errs.append(f"{q['id']}: answer not in its turn or fewer than 3 foils")
    weekly = vocab.get('twovoicesWeekly', [])
    if weekly:
        if len(weekly) < 48:
            errs.append(f'vocab.twovoicesWeekly: {len(weekly)} sentences (E2 needs 48)')
        sexes = {}
        for it in weekly:
            e = clips.get(it['id'])
            if not e or e['set'] != 'probe' or not (voices or {}).get(it['voice'], {}).get('set') == 'probe':
                errs.append(f"weekly {it['id']}: not a probe clip of a probe voice")
            else:
                sexes.setdefault(voices[it['voice']]['sex'], set()).add(it['voice'])
        if min(len(sexes.get('f', ())), len(sexes.get('m', ()))) < 3:
            errs.append(f'weekly Two voices: fewer than 3 voices of a sex ({ {k: len(v) for k, v in sexes.items()} })')
        texts = [' '.join(it['words']) for it in weekly]
        if len(set(texts)) != len(texts):
            errs.append('weekly Two voices: a sentence is said by two voices')
        train_texts = {' '.join(e['words']) for e in clips.values() if e['set'] == 'train'}
        if set(texts) & train_texts:
            errs.append(f'weekly Two voices: training clips say {sorted(set(texts) & train_texts)[:3]}')
    first = sum(p['fileBytes'] for p in reg.values() if p.get('stage') == 'first')
    if first > FIRST_JS:
        errs.append(f'first-session packs: {first / 1e6:.2f} MB of JS (plan D1: <= {FIRST_JS / 1e6:.1f} MB)')


def heldout_checks(root, clips, errs):
    """1.2 D3 (heldout.py): data/heldout.js exists, every listed item is a training clip of the right kind, no item
    sits in two groups, and the eligibility rules hold on the staged manifest."""
    p = root / 'data' / 'heldout.js'
    if not p.exists():
        errs.append('data/heldout.js missing (run tools/audio/heldout.py before validate)')
        return
    H = js_obj(p)
    seen = {}
    kinds = {'beds': 'bed', 'rooms': 'rir', 'maskerKinds': 'bed'}
    for dim, kind in kinds.items():
        for g in H.get(dim, {}).get('groups', []):
            for cid in g.get('items', []):
                e = clips.get(cid)
                if not e or e['kind'] != kind or e['set'] != 'train':
                    errs.append(f'heldout {dim} {g["id"]}: {cid} is not a training {kind}')
                if cid in seen:
                    errs.append(f'heldout: {cid} in {seen[cid]} and {g["id"]}')
                seen[cid] = g['id']
    import heldout
    reg = js_obj(root / 'data' / 'packs.js')
    web = {k for k, v in reg.items() if v.get('single') is False}
    _, herrs = heldout.build(clips, {k for k, v in reg.items() if v.get('stage') == 'first'}, web)
    errs.extend(herrs)
    for cid, gid in seen.items():          # parity rule: held-out items come from packs every build carries
        if clips.get(cid, {}).get('pack') in web:
            errs.append(f'heldout {gid}: {cid} is in a pack the single offline file leaves out')
    ev = H.get('eventKinds', {})
    if sorted(ev.get('labOnly', [])) != ['bark', 'bell', 'chirp']:
        errs.append('heldout: Lab-only event kinds must be bark, bell and chirp (CONTRACTS-v1.2 §2.2)')


def check_phon(root, vocab, errs, warn):
    """data/phon.js (plan A2/A4): shape, options that never include the word's own sound, forms, a probe word or
    a blocked word, and coverage of the closed-set words."""
    import lexicon
    import phon
    p = root / 'data' / 'phon.js'
    if not p.exists():
        errs.append('data/phon.js missing')
        return
    d = js_obj(p)
    for k in ('pron', 'nb', 'hom', 'forms', 'real', 'num', 'typo'):
        if k not in d:
            errs.append(f'phon: field {k} missing')
            return
    mx = {w for k, v in (vocab.get('matrix') or {}).items() if k != 'slots' for w in v}
    mx |= {it['key'] for it in vocab.get('twovoices', [])}
    bad = 0
    for w, opts in d['nb'].items():
        own = {phon.strip_stress(x) for x in lexicon.prons(w, stress=True)}
        seen = set(own)
        if len(opts) != len(set(opts)) or len(opts) > phon.NB_MAX:
            errs.append(f'phon.nb[{w}]: duplicates or too many')
        for o in opts:
            ps = {phon.strip_stress(x) for x in lexicon.prons(o, stress=True)}
            if o == w or o in mx or o in phon.BLOCK or o in d['forms'].get(w, []) or o in d['hom'].get(w, []) \
                    or (ps and ps <= seen):
                bad += 1
                errs.append(f'phon.nb[{w}]: option {o} is the word, a form, a homophone, a probe or blocked word')
            seen |= ps
    if d['real'] != sorted(set(d['real'])) or set(d['real']) & set(d['pron']):
        errs.append('phon.real: not sorted and unique, or holds a key')
    closed = set(phon.askable(vocab, {})[1])
    have = sum(1 for w in closed if len(d['nb'].get(w, [])) >= 4)
    if closed and have / len(closed) < 0.6:
        warn.append(f'phon: only {have} of {len(closed)} closed-set words have >= 4 sound-alike options')
    if p.stat().st_size > 200e3:
        warn.append(f'phon.js is {p.stat().st_size / 1e3:.0f} kB')


def main(argv=()):
    log = Log('validate')
    errs, warn = [], []
    root = STAGE
    man = js_obj(root / 'data' / 'manifest.js')
    voices = js_obj(root / 'data' / 'voices.js')
    vocab = js_obj(root / 'data' / 'vocab.js')
    reg = js_obj(root / 'data' / 'packs.js')
    clips = man['clips']
    packs = {}
    for pk in reg:
        packs[pk] = js_obj(root / 'audio' / f'pack-{pk}.js')
    # schema
    for cid, e in clips.items():
        if not ID_RE.match(cid) or cid != cid.lower() or not cid.isascii():
            errs.append(f'bad clip id {cid}')
        for k, typ in (('pack', str), ('voice', str), ('kind', str), ('text', str), ('words', list), ('dur', float),
                       ('adb', float), ('set', str), ('asr', dict)):
            if not isinstance(e.get(k), (typ, int) if typ is float else typ):
                errs.append(f'{cid}: field {k} missing or wrong type')
        if e.get('kind') not in KINDS:
            errs.append(f'{cid}: kind {e.get("kind")}')
        if e.get('set') not in ('train', 'probe'):
            errs.append(f'{cid}: set {e.get("set")}')
        if not cid.startswith(e.get('voice', '?') + '.'):
            errs.append(f'{cid}: id does not start with its voice {e.get("voice")}')
        if e.get('voice') not in voices:
            errs.append(f'{cid}: voice {e.get("voice")} not in voices.js')
        elif voices[e['voice']]['set'] != e.get('set'):
            errs.append(f'{cid}: set differs from its voice')
        if e.get('pack') not in packs or cid not in packs.get(e.get('pack'), {}):
            errs.append(f'{cid}: not in pack {e.get("pack")}')
        if e.get('kind') == 'bed' and e.get('bed') not in BEDS:
            errs.append(f'{cid}: bed category {e.get("bed")}')
        if e.get('kind') not in ('bed', 'rir') and not (-45 < e.get('adb', 0) < -3):
            warn.append(f'{cid}: unusual active level {e.get("adb")}')
    for pk, d in packs.items():
        for cid, b64 in d.items():
            if cid not in clips:
                errs.append(f'pack {pk}: clip {cid} not in the manifest')
            raw = base64.b64decode(b64[:16])
            if clips.get(cid, {}).get('kind') == 'rir':
                if not (raw[:4] == b'RIFF' and raw[8:12] == b'WAVE'):
                    errs.append(f'pack {pk}: room response {cid} is not a WAV file')
            elif not (raw[:2] == b'\xff\xf3' or raw[:2] == b'\xff\xf2' or raw[:2] == b'\xff\xfb' or raw[:3] == b'ID3'):
                errs.append(f'pack {pk}: {cid} does not start with an MP3 frame')
    for vid, v in voices.items():
        if v.get('src') not in SRCS:
            errs.append(f'voice {vid}: src {v.get("src")}')
        if v.get('set') not in ('train', 'probe') or not v.get('licence'):
            errs.append(f'voice {vid}: set/licence missing')
    # train/probe separation: probe voices only in probe clips (checked above), probe packs hold only probes
    for cid, e in clips.items():
        if e['pack'].startswith('probe') != (e['set'] == 'probe'):
            errs.append(f'{cid}: pack {e["pack"]} with set {e["set"]}')
    probe_items = set()
    for s in vocab.get('stories', []):
        probe_items.add(s['id'])
    for key in ('sus', 'phrases', 'repair', 'echo', 'twovoices', 'openProbe'):
        for it in vocab.get(key, []):
            if isinstance(it, dict) and it.get('probe'):
                probe_items.add(it['id'])
    for cid, e in clips.items():
        if e.get('item') in probe_items and e['set'] != 'probe':
            errs.append(f'{cid}: probe item {e["item"]} in a training clip')
    mx = vocab.get('matrix') or {}
    if mx:
        train_words = set(vocab['nouns']) | set(vocab['names'])
        train_words |= set(vocab['numbers'])
        for it in vocab.get('sus', []):
            train_words |= set(it.get('keywords', []))
        for it in vocab.get('repair', []):
            train_words.add(it['keyword'])
        for slot in ('name', 'verb', 'num', 'adj', 'obj'):
            clash = sorted(set(mx.get(slot, [])) & train_words)
            if clash:
                errs.append(f'matrix {slot} words also used in training: {clash}')
    import content_probe
    cues = content_probe.option_cues()
    for k in ('longest', 'shortest', 'middle', 'heard'):
        if cues[k] > 0.30:
            errs.append(f'story options: the {k} responder scores {cues[k]} (chance 0.25, limit 0.30)')
    if cues['lure_mentioned'] < 40:
        errs.append(f"story options: only {cues['lure_mentioned']} questions offer a lure the passage mentions")
    if content_probe.overlap_with_published():
        errs.append(f'matrix shares words with the published British English matrix: {content_probe.overlap_with_published()}')
    import registry
    creds = {c['key'] for c in js_obj(root / 'data' / 'credits.js')} if (root / 'data' / 'credits.js').exists() else set()
    for vid in voices:
        if registry.credit_key(vid) not in creds:
            errs.append(f'no credit for the source of voice {vid}')
    # ASR pass rate of kept speech clips
    speech = [e for e in clips.values() if e['kind'] not in ('bed', 'rir')]
    ok = sum(1 for e in speech if e['asr']['ok'])
    rate = ok / max(1, len(speech))
    if rate < 0.98:
        errs.append(f'ASR pass rate {rate:.3f} < 0.98')
    minimums(clips, vocab, reg, errs, warn, voices)
    heldout_checks(root, clips, errs)
    check_phon(root, vocab, errs, warn)
    rep4 = {}
    fix4_checks(clips, vocab, errs, warn, rep4)
    total = sum(p['bytes'] for p in reg.values())
    single = sum(p['bytes'] for p in reg.values() if p.get('single', True))
    if single > BUDGET_SINGLE:
        errs.append(f'audio budget of the single offline file exceeded: {single / 1e6:.3f} MB > {BUDGET_SINGLE / 1e6:.1f} MB')
    rep = {'clips': len(clips), 'voices': len(voices), 'asr_pass': round(rate, 4), 'mp3_bytes': total,
           'packs': {k: {'clips': v['clips'], 'bytes': v['bytes'], 'dur': v['dur']} for k, v in reg.items()},
           'errors': errs[:200], 'n_errors': len(errs), 'warnings': warn[:100], 'n_warnings': len(warn), **rep4}
    json.dump(rep, open(WORK / 'validate.json', 'w'), indent=1)
    for e in errs[:30]:
        log('ERROR', e)
    log(f'validate: {len(clips)} clips, {len(voices)} voices, ASR pass {rate:.2%}, {total / 1e6:.3f} MB; '
        f'{len(errs)} errors, {len(warn)} warnings')
    if errs:
        return 1
    if '--publish' in argv:
        publish(log)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
