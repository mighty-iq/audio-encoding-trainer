"""Earshot 1.2 event speech (plan B1; CONTRACTS-v1.2 §2.2 kinds `callout` and `shout`; R18 §8.2). Original texts.

- callout: every call sign of the current set (content_r14.NAMES: Crowd's call signs, which is also the list a
  player's own call sign comes from, CONTRACTS-v1.2 §2.4 C2) called out in three wordings ("Daisy!", "Hey, Daisy!",
  "Daisy, over here!") by eight cast voices, four of each sex, from both Crowd cohorts. Kind 'callout', manifest
  field `call` (the call sign) and `form` ('bare' | 'hey' | 'over').
- shout: short friendly calls across a room ("Over here!", "Hey, wait for me!") by the same voices. Kind 'shout',
  `item` = the line id.
Both are raised-effort speech (render_events.py: synthesis at speed x0.9 for longer vowels, then a WORLD
re-synthesis with F0 +3 semitones and its movement x1.25, +5 dB from 1.5 to 4 kHz, less aperiodicity), coded at
16 kbps like the masker-only background talkers, in their own pack 'events'. They are never targets, maskers or
options: new kinds, so no 1.1 generator draws them (Voices takes 'phrase' and 'sentence' clips of a voice).
Rules (check()): no word that an exercise asks for or offers (answers, options, sound-alikes, call signs, cast and
caller names, numbers, Lab words), no alarm or distress wording (R18 §5, R19 §6: nothing that warns of danger or
calls for help, no screams), every word in CMUdict.
"""
import content_r14 as R

NAMES = list(R.NAMES)

# (form, wording); the alternative wording is tried when the recogniser runs "over here" into "overhears"
CALL_FORMS = [('bare', '{N}!'), ('hey', 'Hey, {N}!'), ('over', '{N}, over here!')]
CALL_ALT = {'over': '{N}! Over here!', 'hey': 'Hey! {N}!'}

# eight cast voices (Kokoro English: exact word times from the synthesiser), four of each sex, two from each Crowd
# cohort per sex (cohort A = the starter voices, B = the second wave voices whose crossed sets shipped), so a trial's
# own talkers never use up the voices that can call out
VOICES = [('af_heart', 'f', 'A'), ('bf_emma', 'f', 'A'), ('af_nova', 'f', 'B'), ('af_sky', 'f', 'B'),
          ('am_michael', 'm', 'A'), ('bm_george', 'm', 'A'), ('am_onyx', 'm', 'B'), ('am_echo', 'm', 'B')]

# 1.2 B-06 (the single offline file's budget, requests.md): six of the eight voices ship, three of each sex, still
# both Crowd cohorts per sex; with bf_emma and am_onyx out every call sign keeps six voices (three of each sex), the
# brief's minimum, and the most takes (246 callouts, 58 shouts on the first pass); their renders stay in the work folder
SHIP_VOICES = [v for v, _, _ in VOICES if v not in ('bf_emma', 'am_onyx')]

SHOUTS = [
    ('shout-01', 'Over here!'),
    ('shout-02', 'Hey, wait for me!'),
    ('shout-03', "Come on, let's go!"),
    ('shout-04', 'Excuse me, coming through!'),
    ('shout-05', 'Hello, hello!'),
    ('shout-06', 'Look who it is!'),
    ('shout-07', 'Hey, you made it!'),
    ('shout-08', 'Hey, how are you?'),
    ('shout-09', 'Wow, look at you!'),
    ('shout-10', 'Hey, we are over here!'),
]

# wording that warns, alarms or calls for help is never an event (safety rules, CONTRACTS-v1.2 §0)
ALARM = {'help', 'fire', 'stop', 'watch', 'run', 'police', 'danger', 'careful', 'out', 'emergency', 'get', 'down',
         'move', 'hurry', 'no', 'quick', 'ambulance', 'call'}


def call_text(name, form):
    return dict(CALL_FORMS)[form].replace('{N}', name.capitalize())


def call_items():
    """[{id, voice, sex, cohort, call, form, text, words, alt}] — 16 x 3 x 8 = 384."""
    from common import norm_words
    out = []
    for v, sex, coh in VOICES:
        for n in NAMES:
            for form, _ in CALL_FORMS:
                t = call_text(n, form)
                alt = CALL_ALT.get(form, '').replace('{N}', n.capitalize()) or None
                out.append({'id': f'kokoro.{v}.callout.{n}-{form}', 'voice': v, 'sex': sex, 'cohort': coh, 'call': n,
                            'form': form, 'text': t, 'words': norm_words(t), 'alt': alt})
    return out


def shout_items():
    from common import norm_words
    out = []
    for v, sex, coh in VOICES:
        for sid, t in SHOUTS:
            out.append({'id': f'kokoro.{v}.shout.{sid}', 'voice': v, 'sex': sex, 'cohort': coh, 'item': sid, 'text': t,
                        'words': norm_words(t)})
    return out


def _vocab():
    import json

    from common import REPO
    line = (REPO / 'data' / 'vocab.js').read_text().split('\n', 2)[1]
    return json.loads(line[line.index('= {') + 2:].rstrip().rstrip(';'))


def answer_words():
    """Every word that an exercise with events (Crowd, Conversation, Repair, Far, Missions, Echo later) asks for or
    offers as an option (data/vocab.js as published), plus call signs, cast names and Echo's callers: an event must
    never say one of them. Natural open-set sentences (Strange, the Lab) are left out: no events play there."""
    import content_cast as CC
    from common import norm_words
    V = _vocab()
    out = set(NAMES) | {n.lower() for n in CC.FEMALE + CC.MALE}

    def add(x):
        if isinstance(x, str):
            out.update(norm_words(x))
        elif isinstance(x, list):
            for y in x:
                add(y)

    for k in ('names', 'numbers', 'nouns'):
        add(V.get(k, []))
    for k in ('rhymes', 'echoValues', 'matrix', 'susPools'):            # keys are family, slot or category ids
        for y in (V.get(k) or {}).values():
            add(y)
    for k in ('neighbours', 'sixExtra', 'repairNeighbours'):            # keys and values are words
        for w, y in (V.get(k) or {}).items():
            add([w, y])
    for it in V.get('sus', []) + V.get('phrases', []):
        ws = it.get('words') or []
        add([ws[i] for i in it.get('keys', []) if i < len(ws)])
        add(it.get('keywords') or [])
    for it in V.get('repair', []):
        add([it.get('keyword') or ''] + (it.get('alts') or []))
    for m in V.get('echo14', []):
        for f in m.get('facts', []):
            add([x.get('value') for x in f.get('values', [])])
    for c in V.get('conversations', []):
        for q in c.get('questions', []):
            add([q.get('answer') or ''] + (q.get('foils') or []) + (q.get('alike') or []))
    return out - {''}


def check():
    import lexicon
    from common import norm_words
    bad = answer_words()
    errs = []
    for sid, t in SHOUTS:
        for w in norm_words(t):
            if w in bad:
                errs.append(f'{sid}: "{w}" is a word an exercise scores or offers')
            if w in ALARM:
                errs.append(f'{sid}: "{w}" is alarm wording')
            if not lexicon.known(w):
                errs.append(f'{sid}: "{w}" not in CMUdict')
    for form, t in CALL_FORMS + list(CALL_ALT.items()):
        for w in norm_words(t.replace('{N}', '')):
            if w in bad or w in ALARM:
                errs.append(f'call form {form}: "{w}"')
    return errs


if __name__ == '__main__':
    import sys
    sys.path.insert(0, __import__('os').path.dirname(__file__))
    print(len(call_items()), 'callouts,', len(shout_items()), 'shouts; problems:', check() or 'none')
