"""Plan 1.2 D3: the held-out tables (data/heldout.js). Each player's seed holds some recorded beds, measured rooms,
masker kinds and event kinds out of training for good; different players hold out different ones, so pooled exports
can tell "this condition is hard" from "this condition was never trained" (R20 §6.2). This file lists the groups a
seed may hold out; the engine draws them (ES.engine.heldout.forSeed: `pick` groups per dimension, uniformly and
independently from the player's seed) and the Lab tests them (probe `newplace`, F3; probe `through`, F1).

Rules for a group to be eligible (checked here, and again by validate.py). Only packs that every build carries count
(data/packs.js `single` not false; the lead's parity rule of 2026-12-11), so a seed's picks and the Lab's forms are the
same in the single offline file and on Pages:
- beds: one recorded scene (every window of one recording place: tag `scene:<code>`). Never a scene whose bed
  category has no other scene (holding it out would empty the category), never a scene with a bed in a 'first'
  pack (a new player's first day draws only from those), never a probe bed. A seed takes at most one group per bed
  category (`maxPerCategory`), so any `pick` groups together leave every category at least one scene. Music beds
  are never held out (NO_HOLD: their pieces also play inside the party and bar scenes).
- rooms: one measured room (all its distances). Never the only measured room of its size word (small, medium, large,
  hall), so Far keeps every size.
- maskerKinds: other-language crowds by language (tag `lang:<code>`); any one held out leaves at least three.
- eventKinds: the trainable surprise kinds a player may never meet in training (one group). Lab-only kinds (bark,
  bell, chirp: CONTRACTS-v1.2 §2.2) are held out for everyone. Never held out per player: siren (the owner's own
  example), callout (it carries notice-then-return, C2), shout and jump (the commonest real events; jump is also a
  scene change, A2).
Usage: python3 -I tools/audio/heldout.py   (reads the staged manifest ../stimwork/manifest.json and data/packs.js
from the stage; writes ../stimwork/stage/data/heldout.js; exit 1 if a rule fails)
"""
import itertools
import json
import sys

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import REPO, STAGE, WORK, Log, utc_now, write_js  # noqa: E402

PICK = {'beds': 2, 'rooms': 1, 'maskerKinds': 1, 'eventKinds': 1}
# bed categories never held out: a music bed's piece also plays inside the party and bar scenes (scenes.py), so a
# held-out music bed would still be trained (the scenes stay eligible: their crowd recordings, clatter and room are
# their own, and the music in them sits 3-10 dB under the crowd)
NO_HOLD = {'music'}
EVENT_GROUPS = [('horn', ['horn']), ('alarm', ['alarm']), ('impact', ['impact']), ('crowd-burst', ['cheer', 'laugh'])]
LAB_ONLY = ['bark', 'bell', 'chirp']
NEVER = {'siren': "the owner's own example (the ambulance)", 'callout': 'carries notice-then-return (C2)',
         'shout': 'one of the commonest real events', 'jump': 'also a scene change (A2)'}
LANG = {'es': 'Spanish', 'fr': 'French', 'it': 'Italian', 'pt': 'Portuguese', 'hi': 'Hindi', 'de': 'German',
        'ja': 'Japanese', 'zh': 'Mandarin'}


def tag_of(e, prefix):
    for t in e.get('tags') or []:
        if t.startswith(prefix):
            return t[len(prefix):]
    return None


def pack_table():
    line = (STAGE / 'data' / 'packs.js').read_text().split('\n', 2)[1]
    return json.loads(line[line.index('= {') + 2:].rstrip().rstrip(';'))


def first_packs(reg=None):
    reg = pack_table() if reg is None else reg
    return {k for k, v in reg.items() if v.get('stage') == 'first'}


def web_only(reg=None):
    """Packs the single offline file leaves out (data/packs.js `single: false`; B-06)."""
    reg = pack_table() if reg is None else reg
    return {k for k, v in reg.items() if v.get('single') is False}


def build(clips, first, web=frozenset()):
    """`web`: the packs only the Pages build carries. The lead's parity rule (2026-12-11 01:06 UTC): held-out picks and
    Lab forms are the same in both builds, so groups (and the categories and sizes they must not empty) come only from
    packs every build carries."""
    errs = []
    clips = {cid: e for cid, e in clips.items() if e.get('pack') not in web}
    beds = {cid: e for cid, e in clips.items() if e['kind'] == 'bed' and e['set'] == 'train'}
    # masker kinds: other-language crowds (beds tagged lang:<code>) are their own dimension, not bed scenes
    lang = {}
    for cid, e in beds.items():
        lg = tag_of(e, 'lang:')
        if lg:
            lang.setdefault(lg, []).append(cid)
    scenes = {}
    for cid, e in beds.items():
        if tag_of(e, 'lang:'):
            continue
        sc = tag_of(e, 'scene:') or cid
        scenes.setdefault(sc, {'category': e.get('bed'), 'items': [], 'first': False})
        scenes[sc]['items'].append(cid)
        scenes[sc]['first'] |= e['pack'] in first
    per_cat = {}
    for sc, d in scenes.items():
        per_cat.setdefault(d['category'], set()).add(sc)
    bed_groups = [{'id': f'scene:{sc}', 'category': d['category'], 'items': sorted(d['items'])}
                  for sc, d in sorted(scenes.items())
                  if len(per_cat[d['category']]) >= 2 and not d['first'] and d['category'] not in NO_HOLD]
    for combo in itertools.combinations(bed_groups, PICK['beds']):
        if len({g['category'] for g in combo}) < len(combo):
            continue                                     # at most one group per category (maxPerCategory)
        gone = {g['id'][6:] for g in combo}
        for cat, scs in per_cat.items():
            if not scs - gone:
                errs.append(f'beds: holding out {sorted(gone)} empties category {cat}')
    rooms = {}
    for cid, e in clips.items():
        if e['kind'] == 'rir' and e['set'] == 'train' and e.get('room'):
            r = e['room']
            key = r.get('db', 'air') + ':' + r['name']
            rooms.setdefault(key, {'size': r.get('size'), 'items': [], 'label': r['name']})['items'].append(cid)
    per_size = {}
    for k, d in rooms.items():
        per_size.setdefault(d['size'], set()).add(k)
    room_groups = [{'id': f'room:{k}', 'label': d['label'], 'size': d['size'], 'items': sorted(d['items'])}
                   for k, d in sorted(rooms.items()) if len(per_size[d['size']]) >= 2]
    masker_groups = [{'id': f'lang:{lg}', 'label': f'{LANG.get(lg, lg)} crowd', 'items': sorted(ids)}
                     for lg, ids in sorted(lang.items())]
    if masker_groups and len(masker_groups) - PICK['maskerKinds'] < 3:
        errs.append(f'maskerKinds: {len(masker_groups)} languages; holding out {PICK["maskerKinds"]} leaves fewer than 3')
    out = {
        'v': 1, 'built': utc_now(),
        'rule': 'Per player seed, pick `pick` groups of each dimension uniformly and independently; training never '
                'draws a held-out item; the Lab tests them (plan D3, F1, F3).',
        'beds': {'pick': PICK['beds'], 'maxPerCategory': 1, 'groups': bed_groups},
        'rooms': {'pick': PICK['rooms'], 'groups': room_groups},
        'maskerKinds': {'pick': PICK['maskerKinds'] if masker_groups else 0, 'groups': masker_groups},
        'eventKinds': {'pick': PICK['eventKinds'], 'groups': [{'id': g, 'kinds': k} for g, k in EVENT_GROUPS],
                       'labOnly': LAB_ONLY, 'never': NEVER},
    }
    return out, errs


def main():
    log = Log('heldout')
    man = json.load(open(WORK / 'manifest.json'))['clips']
    reg = pack_table()
    out, errs = build(man, first_packs(reg), web_only(reg))
    # keep the published `built` stamp when nothing else changed (as phon.keep_stamp does), so a publish that does not
    # touch the tables leaves data/heldout.js as it is
    try:
        import asr_recheck as AR
        pub = AR.js_obj(REPO / 'data' / 'heldout.js')
        if {k: v for k, v in pub.items() if k != 'built'} == {k: v for k, v in out.items() if k != 'built'}:
            out['built'] = pub['built']
    except (OSError, ValueError, KeyError):
        pass
    write_js(STAGE / 'data' / 'heldout.js', 'window.ES = window.ES || {}; ES.data = ES.data || {}; ES.data.heldout', out)
    log('heldout: ' + ', '.join(f"{k} {len(out[k]['groups'])} groups (pick {out[k]['pick']})"
                                for k in ('beds', 'rooms', 'maskerKinds', 'eventKinds')))
    for e in errs:
        log('ERROR', e)
    return 1 if errs else 0


if __name__ == '__main__':
    sys.exit(main())
