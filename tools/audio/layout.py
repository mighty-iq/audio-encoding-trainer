"""Pack layout (plan D1): which pack each clip ships in, so a first session can start from a few packs and the rest
loads later (on GitHub Pages; the single offline file still holds every pack).

A new player's first session meets Far, Crowd and Strange (planner priorities: far 0.22, crowd 0.20, strange 0.18;
js/engine/planner.js) plus their tutorials, all at low variety ("breadth"). The FIRST packs hold what that needs if
the engine draws its first-session voices and beds from them:
- starter: Crowd's call-sign phrases of the 12 starter voices (as in 1.0);
- babble: the 1.0 background-talker sentences (live babble for Crowd and Strange);
- far-a: Far sentences by the six Piper cast voices (enough per voice for Far's same-voice room cue);
- strange-a: Strange phrases by the tier-1 accented voices and the six Piper cast voices;
- beds-a: three recorded beds: hum (small rooms), cafe (medium rooms, Echo's first bed), babble (large rooms).
Everything else is LATER: far, strange, beds, repair, echo, cast (intros and the shared Voices lines), words2,
natural (LibriVox open-set sentences and AudioMNIST digits), rooms (measured responses), probe (Lab, as in 1.0)
and probe-open (Lab open-set check, held-out readers).
data/packs.js gives each pack `stage` ('first' | 'later' | 'lab'), so the loader knows what to fetch at start.
"""
import json
import pathlib

import plan as P

FIRST = ['starter', 'babble', 'far-a', 'strange-a', 'beds-a']
# M6 budget (single offline file <= 28 MB): the AudioMNIST training digits stay out until a generator reads them, and
# the Lab ships this many weekly Two-voices sentences (ids in order; the rest stay rendered for a later build)
SHIP_TRAINING_DIGITS = False
WEEKLY_SHIP = 60
LAB = ['probe', 'probe-open', 'probe-weekly']   # probe-weekly: Lab E2 weekly Two-voices sentences (1.1)
BEDS_A = {'ms-snsd.demand.bed.living-1', 'ms-snsd.demand.bed.cafe-1', 'ms-snsd.freesound.bed.babble-1'}


def _cast_piper():
    return {vid.split('.', 1)[1] for vid, _, _ in P.cast_voices() if vid.startswith('piper-libritts.')}


def _tier1():
    p = pathlib.Path(__file__).resolve().parent / 'voice_tiers.json'
    t = json.load(open(p)) if p.exists() else {}
    return {v.split('.', 1)[1] for v, d in t.items() if d.get('tier') == 1}


CAST_PIPER = _cast_piper()
TIER1 = _tier1()


# 1.2 (B-04, B-06): the Conversation exchanges written for 1.2 (conv-070 on) ship in their own pack, so the single
# offline file and the Pages build can be told apart by pack (docs/dev/STIMULI.md, 1.2 budget)
CONV2_FROM = 70
# 1.2 B-06 (the lead's decision of 2026-12-11 01:06 UTC; data/packs.js `single: false`): packs only the Pages build
# loads, lazily; the single offline file keeps every other pack (tools/audio/single_subset.mjs cuts its data to match).
# 'crowds' stays in both builds: the other-language crowds are the held-out masker dimension the Lab tests.
SINGLE_OUT = {'conversation2', 'music', 'scenes', 'rooms2'}


def pack_of(r):
    """Pack name for a render-database row (its own `pack` is the 1.0 grouping)."""
    pk, v = r.get('pack'), r.get('voice')
    if r.get('set') == 'probe':
        return pk if pk in LAB else 'probe'
    if r.get('kind') == 'turn' and pk == 'conversation' and str(r.get('item', '')).startswith('conv-') and \
            int(str(r['item'])[5:]) >= CONV2_FROM:
        return 'conversation2'
    if 'r14' in (r.get('tags') or []):               # R14 sets (content_r14.py): first-session voices by plan
        import content_r14 as R
        if pk == 'far':
            return 'far-a' if v in R.FAR_FIRST else 'far'
        if pk == 'strange':
            return 'strange-a' if v in R.SUS_FIRST else 'strange'
        return pk
    if pk == 'far':
        return 'far-a' if v in CAST_PIPER else 'far'
    if pk == 'strange':
        return 'strange-a' if (v in CAST_PIPER or v in TIER1) else 'strange'
    if pk == 'beds':
        return 'beds-a' if r['id'] in BEDS_A else 'beds'
    return pk


def stage_of(pack):
    return 'first' if pack in FIRST else ('lab' if pack in LAB else 'later')
