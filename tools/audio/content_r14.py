"""R14 crossed item sets (CONTRACTS-v1.1 §7, 2026-12-04: memory must not answer). Original texts.

A scored answer must need this trial's sound, also for a player who remembers every earlier trial. A memory
responder knows everything about a slot except its word: the voice, the prompt and every other word of the item.
So every scored word sits in a CROSSED set said by ONE voice: the items that share all their other words (the
slot's cue) say at least four different words in that slot, and the generator offers those words as the options
(cue-matched foils). Within a voice, the answer is drawn uniformly at random, so neither "what was right last time"
nor "what I have not heard for a while" says which word it is. Sets per exercise (one voice each):
- Crowd: call-sign phrases "Name, word, number." Each voice has ONE name and says every word of its cohort's rhyme
  family with every number of the cohort's number set (4 x 4 = 16 phrases). Two cohorts (the 12 starter voices and
  the 10 second-wave Kokoro voices); a trial's other talkers come from the target's cohort, so their words and
  numbers are options the cue has had (B9's masker foils stay) and memory cannot tell them apart.
- Far: one carrier sentence per voice with two noun slots, a rhyme family of four in each, crossed (16 sentences),
  plus two room-cue sentences per voice that share no word with its slots.
- Strange: "The A verbs the B." per voice: one verb, two two-syllable rhyme families, crossed (16).
- Repair: per voice four frames with four endings each (16): two class-constrained frames ('hi': the sentence
  narrows the gap to a kind of thing and all four fit; hearing decides) and two neutral frames ('lo') whose four
  endings rhyme. Only the frame's slot word is ever lost.
- Echo: messages are put together from one-fact sentences said by one voice ("Hi, it's Jamie." "Meet me at the main
  hall." "Be there at ten to three."): per voice six fact frames with six values each (36 sentences), any message
  is one of thousands of combinations, and each fact's options are other values of its own frame.
Content checks (check()): every word in CMUdict, no Lab matrix word, no word of one exercise's sets in another's,
four distinct words per set with no homophones inside a set, every voice's crossing complete in its plan.
"""
import random

import plan as P

# ---------------------------------------------------------------- Crowd (call-sign phrases)
NAMES = ['bella', 'daisy', 'felix', 'gavin', 'harper', 'jasper', 'kevin', 'logan',
         'molly', 'nora', 'parker', 'ruby', 'sasha', 'tyler', 'victor', 'wendy']
CROWD_COHORTS = {
    # cohort: (voices (Kokoro), rhyme family, numbers)
    'A': (P.STARTER, ['fan', 'pan', 'van', 'can'], ['two', 'three', 'seven', 'eight']),
    'B': (P.WAVE2_KOKORO, ['cake', 'lake', 'snake', 'rake'], ['four', 'five', 'six', 'nine']),
}


def crowd_plan():
    """{voice: {'cohort', 'name', 'words', 'numbers'}}; names are unique inside a cohort."""
    out = {}
    for c, (voices, words, nums) in sorted(CROWD_COHORTS.items()):
        names = NAMES[:]
        random.Random('earshot-r14-names-' + c).shuffle(names)
        for i, v in enumerate(voices):
            out[v] = {'cohort': c, 'name': names[i], 'words': words, 'numbers': nums}
    return out


def crowd_items():
    """[{voice, name, word, number, text, words, cohort}] — 16 per voice."""
    out = []
    for v, d in crowd_plan().items():
        for w in d['words']:
            for n in d['numbers']:
                out.append({'voice': v, 'name': d['name'], 'word': w, 'number': n, 'cohort': d['cohort'],
                            'text': f"{d['name'].capitalize()}, {w}, {n}.", 'words': [d['name'], w, n]})
    return out


# ---------------------------------------------------------------- Far (carrier sentences, two crossed slots)
FAR_FAMILIES = {
    'at': ['cat', 'hat', 'bat', 'mat'], 'air': ['chair', 'bear', 'pear', 'hair'],
    'ock': ['rock', 'lock', 'clock', 'block'], 'ee': ['bee', 'tree', 'key', 'pea'],
    'ane': ['plane', 'train', 'chain', 'crane'], 'ail': ['nail', 'tail', 'snail', 'pail'],
    'one': ['phone', 'bone', 'cone', 'stone'], 'og': ['dog', 'frog', 'log', 'fog'],
    'ing': ['ring', 'king', 'wing', 'string'], 'ed': ['bed', 'bread', 'shed', 'sled'],
    'art': ['cart', 'dart', 'heart', 'chart'], 'ar': ['car', 'jar', 'star', 'bar'],
    'ip': ['ship', 'lip', 'chip', 'whip'], 'oot': ['boot', 'suit', 'fruit', 'root'],
}
FAR_TEMPLATES = [
    'Could you pass me the {a} and the {b}?', 'I left the {a} right next to the {b}.',
    'Please put the {a} back behind the {b}.', 'The {a} is somewhere under the {b}.',
    'Put the {a} on top of the {b}, please.', 'I think the {a} fell behind the {b}.',
    'Is the {a} still next to the {b}?', 'Leave the {a} by the {b} for now.',
    'Keep the {a} away from the {b}.', 'Hold the {a} while I look for the {b}.',
    'We lost the {a} somewhere near the {b}.', 'Make sure the {a} stays close to the {b}.',
]
# room cues (Far plays one first, by the same voice in the same room): no slot word, no Lab matrix word
FAR_CUES = ['Can you hear me from over there?', 'I am going to say it one more time.',
            'Listen, this is important.', 'Are you ready? Here it comes.', 'Okay, I will tell you again.',
            'Can everyone at the back hear me?']
# 12 Piper voices (6 f, 6 m); the first four (cast voices) go in the first-session pack far-a
FAR_VOICES = ['p6509', 'p2577', 'p708', 'p8824', 'p8684', 'p8152', 'p4434', 'p93', 'p1100', 'p637', 'p7169', 'p3187']
FAR_FIRST = {'p6509', 'p2577', 'p708', 'p8824'}


def far_plan():
    fams = list(FAR_FAMILIES)
    rng = random.Random('earshot-r14-far')
    order = fams[:]
    rng.shuffle(order)
    out = {}
    for i, v in enumerate(FAR_VOICES):
        a, b = order[i % len(order)], order[(i + 5) % len(order)]        # twelve different pairs of families
        out[v] = {'template': FAR_TEMPLATES[i % len(FAR_TEMPLATES)], 'a': a, 'b': b,
                  'cues': [FAR_CUES[i % len(FAR_CUES)], FAR_CUES[(i + 3) % len(FAR_CUES)]]}
    return out


def far_items():
    from common import norm_words
    out = []
    for v, d in far_plan().items():
        fa, fb = FAR_FAMILIES[d['a']], FAR_FAMILIES[d['b']]
        for x in fa:
            for y in fb:
                text = d['template'].format(a=x, b=y)
                w = norm_words(text)
                out.append({'voice': v, 'text': text, 'words': w, 'keys': [w.index(x), len(w) - 1 - w[::-1].index(y)],
                            'frame': d['template'], 'fam': [d['a'], d['b']]})
    return out


def far_cue_items():
    from common import norm_words
    return [{'voice': v, 'text': t, 'words': norm_words(t), 'k': k} for v, d in far_plan().items() for k, t in enumerate(d['cues'])]


# ---------------------------------------------------------------- Strange (semantically unpredictable, crossed)
SUS_FAMILIES = {
    'ocket': ['pocket', 'rocket', 'socket', 'locket'], 'acket': ['jacket', 'packet', 'racket', 'bracket'],
    'ettle': ['kettle', 'metal', 'petal', 'nettle'], 'erry': ['cherry', 'berry', 'ferry', 'sherry'],
    'utter': ['butter', 'gutter', 'shutter', 'cutter'], 'ickle': ['pickle', 'nickel', 'sickle', 'tickle'],
    'ipper': ['zipper', 'slipper', 'skipper', 'clipper'], 'opper': ['copper', 'chopper', 'hopper', 'shopper'],
    'ubble': ['bubble', 'rubble', 'stubble', 'trouble'], 'uddle': ['puddle', 'muddle', 'huddle', 'cuddle'],
    'istle': ['whistle', 'thistle', 'bristle', 'gristle'], 'able': ['table', 'cable', 'label', 'fable'],
    'andle': ['candle', 'handle', 'sandal', 'vandal'],
}
SUS_VERBS = ['sings', 'paints', 'kicks', 'folds', 'chases', 'follows', 'washes', 'lifts', 'pulls', 'pushes',
             'drops', 'throws', 'catches', 'carries', 'hides', 'crosses', 'builds', 'cleans', 'closes', 'opens']
# accent family: three voices per tier (tier = how hard the voice is to understand); plain families: six Piper voices
SUS_ACCENT = {1: ['ef_dora', 'em_alex', 'pf_dora'], 2: ['if_sara', 'im_nicola', 'zm_yunjian'],
              3: ['ff_siwis', 'hf_beta', 'jm_kumo']}
SUS_PLAIN = ['p8684', 'p8152', 'p5123', 'p2592', 'p1383', 'p7484']
SUS_FIRST = {'ef_dora', 'em_alex', 'pf_dora', 'p8684', 'p8152'}     # first-session pack strange-a


def sus_voices():
    return [('kokoro', v) for t in sorted(SUS_ACCENT) for v in SUS_ACCENT[t]] + [('piper-libritts', v) for v in SUS_PLAIN]


def sus_plan():
    fams = list(SUS_FAMILIES)
    rng = random.Random('earshot-r14-sus')
    order = fams[:]
    rng.shuffle(order)
    verbs = SUS_VERBS[:]
    rng.shuffle(verbs)
    out = {}
    for i, (src, v) in enumerate(sus_voices()):
        a, b = order[i % len(order)], order[(i + 4) % len(order)]        # a different pair of families per voice
        out[v] = {'src': src, 'verb': verbs[i % len(verbs)], 's': a, 'o': b}
    return out


def sus_items():
    out = []
    for v, d in sus_plan().items():
        for s in SUS_FAMILIES[d['s']]:
            for o in SUS_FAMILIES[d['o']]:
                out.append({'voice': v, 'src': d['src'], 'text': f"The {s} {d['verb']} the {o}.",
                            'words': ['the', s, d['verb'], 'the', o], 'keys': [1, 4], 'keywords': [s, d['verb'], o],
                            'slots': {'subject': s, 'verb': d['verb'], 'object': o}, 'fam': [d['s'], d['o']]})
    return out


# ---------------------------------------------------------------- Repair (frames shared by four endings)
# 'hi': class-constrained (the sentence narrows the gap to a kind of thing; all four endings fit); 'lo': neutral
# frames whose four endings rhyme. {x} = the lost word.
REPAIR_HI = [
    ('For dessert she baked a {x}.', ['pie', 'tart', 'loaf', 'crumble']),
    ('We took the {x} into town.', ['bus', 'tram', 'taxi', 'coach']),
    ('Every morning the farmer feeds the {x}.', ['pigs', 'cows', 'goats', 'hens']),
    ('He plays the {x} every evening.', ['drums', 'flute', 'harp', 'piano']),
    ('She hurt her {x} playing tennis.', ['knee', 'wrist', 'back', 'ankle']),
    ('Tomorrow we expect a lot of {x}.', ['rain', 'snow', 'wind', 'sunshine']),
    ('Pass me the {x} from the toolbox.', ['hammer', 'wrench', 'drill', 'saw']),
    ('It is cold outside, so wear your {x}.', ['coat', 'scarf', 'fleece', 'shawl']),
    ('The keys are on the shelf in the {x}.', ['kitchen', 'bedroom', 'hallway', 'garage']),
    ('On Saturdays he plays {x} with his friends.', ['football', 'rugby', 'cricket', 'chess']),
    ('Her necklace is made of real {x}.', ['gold', 'silver', 'pearl', 'jade']),
    ('A {x} landed on the garden fence.', ['crow', 'robin', 'pigeon', 'sparrow']),
    ('She poured the milk into a {x}.', ['jug', 'glass', 'mug', 'flask']),
    ('For breakfast I ate some {x}.', ['porridge', 'cereal', 'toast', 'pancakes']),
    ('The doctor told him to rest his {x}.', ['leg', 'arm', 'neck', 'shoulder']),
    ('They sailed across the {x} in a small boat.', ['river', 'bay', 'sea', 'channel']),
]
REPAIR_LO = [
    'She kept talking about the {x}.', 'Nobody mentioned the {x}.', 'He wrote a short note about the {x}.',
    'They argued for an hour about the {x}.', 'I keep thinking about the {x}.', 'She asked me to look at the {x}.',
    'We could not decide on the {x}.', 'Then he pointed at the {x}.', 'Everyone was looking at the {x}.',
    'The {x} was mentioned twice.', 'Did you say the {x} or something else?', 'He spent all day on the {x}.',
]
REPAIR_RHYMES = [
    ['moon', 'spoon', 'tune', 'dune'], ['pool', 'tool', 'stool', 'spool'], ['fork', 'cork', 'stork', 'pork'],
    ['duck', 'truck', 'puck', 'buck'], ['bell', 'shell', 'well', 'spell'], ['hand', 'sand', 'band', 'land'],
    ['map', 'cap', 'lap', 'nap'], ['wall', 'ball', 'hall', 'stall'], ['gate', 'plate', 'crate', 'skate'],
    ['nose', 'rose', 'hose', 'toes'], ['flag', 'bag', 'rag', 'tag'], ['lamp', 'stamp', 'camp', 'ramp'],
]
REPAIR_VOICES = ['p5123', 'p3094', 'p7383', 'p2592', 'p93', 'p1100', 'p2628', 'p8725', 'p1383', 'p7484', 'p637', 'p3187']


def repair_plan():
    """{voice: [(pred, frame, endings) x 4]}: two 'hi' and two 'lo' frames per voice, each frame with four endings."""
    rng = random.Random('earshot-r14-repair')
    hi = REPAIR_HI[:]
    lo = REPAIR_LO[:]
    rh = REPAIR_RHYMES[:]
    rng.shuffle(hi)
    rng.shuffle(lo)
    rng.shuffle(rh)
    out = {}
    for i, v in enumerate(REPAIR_VOICES):
        fr = [('hi',) + hi[(2 * i) % len(hi)], ('hi',) + hi[(2 * i + 1) % len(hi)],
              ('lo', lo[(2 * i) % len(lo)], rh[(2 * i) % len(rh)]), ('lo', lo[(2 * i + 1) % len(lo)], rh[(2 * i + 1) % len(rh)])]
        out[v] = fr
    return out


def repair_items():
    from common import norm_words
    out = []
    for v, frames in repair_plan().items():
        for fi, (pred, frame, ends) in enumerate(frames):
            for x in ends:
                text = frame.format(x=x)
                w = norm_words(text)
                key = norm_words(frame.split('{x}')[0]).__len__()
                assert w[key] == x, (text, key)
                out.append({'voice': v, 'pred': pred, 'frame': frame, 'text': text, 'words': w, 'key': key, 'keyword': x,
                            'set': ends})
    return out


# ---------------------------------------------------------------- Echo (messages from one-fact sentences)
# fact type: (category, [(wording, question)] — a voice uses one wording per type), value pool
ECHO_FACTS = {
    'caller': ('name', [("Hi, it's {v}.", 'Who left the message?'), ('This is {v}.', 'Who left the message?')],
               ['Alex', 'Jamie', 'Sam', 'Charlie', 'Morgan', 'Taylor', 'Casey', 'Jordan']),
    'place': ('place', [('Meet me at {v}.', 'Where?'), ('I will wait for you at {v}.', 'Where?')],
              ['the north gate', 'the side entrance', 'the main hall', 'the old bridge', 'the library steps',
               'the corner cafe', 'the bus shelter', 'the ticket office']),
    'time': ('time', [('Be there at {v}.', 'At what time?'), ('It starts at {v}.', 'At what time?')],
             ['half past six', 'a quarter to eight', "nine o'clock", 'a quarter past four', 'ten to three',
              "five o'clock", 'five past two', 'ten past seven']),
    'day': ('day', [("It's on {v}.", 'Which day?'), ('Come along on {v}.', 'Which day?')],
            ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']),
    'object': ('item', [('Please bring {v}.', 'What should you bring?'), ("Don't forget {v}.", 'What should you bring?')],
               ['the blue folder', 'a torch', 'the spare keys', 'the canvas bag', 'the guest list', 'a phone charger',
                'some cash', 'an umbrella']),
    'number': ('number', [('We are at table {v}.', 'Which table?'), ('Go to platform {v}.', 'Which platform?')],
               ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']),
}
ECHO_ORDER = ['caller', 'place', 'day', 'time', 'number', 'object']     # canonical order in a message
ECHO_PER = 6                                                             # values per fact type and voice
ECHO_VOICES = ['p6509', 'p4434', 'p8684', 'p7383', 'p2577', 'p8152', 'p2628', 'p708', 'p7169', 'p8824']


def echo_plan():
    """{voice: {fact: {'wording', 'q', 'cat', 'values'}}} — one wording per fact type, ECHO_PER values (rotated)."""
    out = {}
    for i, v in enumerate(ECHO_VOICES):
        d = {}
        for j, f in enumerate(ECHO_ORDER):
            cat, words, pool = ECHO_FACTS[f]
            wording, q = words[(i + j) % len(words)]
            k = (i * 3 + j) % len(pool)
            vals = [pool[(k + n) % len(pool)] for n in range(ECHO_PER)]
            d[f] = {'wording': wording, 'q': q, 'cat': cat, 'values': vals}
        out[v] = d
    return out


def echo_items():
    from common import norm_words
    out = []
    for v, d in echo_plan().items():
        for f, e in d.items():
            for val in e['values']:
                text = e['wording'].format(v=val)
                w = norm_words(text)
                vw = norm_words(val)
                at = next(i for i in range(len(w) - len(vw) + 1) if w[i:i + len(vw)] == vw)
                out.append({'voice': v, 'fact': f, 'cat': e['cat'], 'q': e['q'], 'frame': e['wording'], 'value': val,
                            'text': text, 'words': w, 'span': [at, at + len(vw)]})
    return out


# ---------------------------------------------------------------- checks
def word_sets():
    crowd = {w for _, ws, ns in CROWD_COHORTS.values() for w in ws + ns}
    far = {w for f in FAR_FAMILIES.values() for w in f}
    sus = {w for f in SUS_FAMILIES.values() for w in f}
    rep = {w for _, e in REPAIR_HI for w in e} | {w for f in REPAIR_RHYMES for w in f}
    return {'crowd': crowd, 'far': far, 'strange': sus, 'repair': rep}


def check():
    import content_probe as CP
    import lexicon
    from common import norm_words
    probs = []
    mx = {w for k, v in CP.vocab('matrix').items() if k != 'slots' for w in v}
    sets = word_sets()
    for ex, ws in sets.items():
        for w in ws:
            if not lexicon.known(w):
                probs.append(f'{ex}: not in CMUdict: {w}')
            if w in mx:
                probs.append(f'{ex}: Lab matrix word: {w}')
        for ex2, ws2 in sets.items():
            if ex2 > ex and (ws & ws2):
                probs.append(f'{ex} and {ex2} share {sorted(ws & ws2)}')
    families = [ws for _, ws, _ in CROWD_COHORTS.values()] + [ns for _, _, ns in CROWD_COHORTS.values()] + \
        list(FAR_FAMILIES.values()) + list(SUS_FAMILIES.values()) + [e for _, e in REPAIR_HI] + REPAIR_RHYMES
    for fam in families:
        if len(set(fam)) != 4:
            probs.append(f'set of {len(set(fam))}: {fam}')
        for i, a in enumerate(fam):
            for b in fam[i + 1:]:
                if lexicon.same_word(a, b):
                    probs.append(f'homophones in one set: {a} {b}')
    texts = [it['text'] for it in far_items()] + [c['text'] for c in far_cue_items()] + [it['text'] for it in sus_items()] + \
        [it['text'] for it in repair_items()] + [it['text'] for it in echo_items()] + [it['text'] for it in crowd_items()]
    for t in texts:
        for w in norm_words(t):
            if w in mx:
                probs.append(f'Lab matrix word in a text: {w} ({t})')
            if not lexicon.known(w) and not w.isdigit():
                probs.append(f'word not in CMUdict: {w} ({t})')
    cue_words = {w for c in far_cue_items() for w in c['words']}
    if cue_words & sets['far']:
        probs.append(f'Far room cues hold slot words: {sorted(cue_words & sets["far"])}')
    return sorted(set(probs))


if __name__ == '__main__':
    print('\n'.join(check()) or 'content checks: ok')
    print('crowd', len(crowd_items()), 'far', len(far_items()), '+ cues', len(far_cue_items()), 'strange', len(sus_items()),
          'repair', len(repair_items()), 'echo', len(echo_items()))
    for v, d in far_plan().items():
        print('far', v, d['a'], d['b'], d['template'])
    for v, d in sus_plan().items():
        print('sus', v, d['verb'], d['s'], d['o'])
    for v, fr in repair_plan().items():
        print('repair', v, [(p, f, e[0]) for p, f, e in fr])
