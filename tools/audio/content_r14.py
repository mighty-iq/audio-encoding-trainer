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
# the six-option step's two extra words for each cohort's rhyme family (S11b-04); numbers keep the pool pair
CROWD_EXTRA = {'A': ['man', 'tan'], 'B': ['bake', 'flake']}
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


# Near-twins (the hardest similarity step: the target's own voice shifted by about a semitone, saying another phrase)
# need a name the target does not say, and every voice says one name in its crossed set. So each voice also says four
# twin-only phrases, with two names that no voice of its cohort has as a call sign (alternating, so two twins can say
# different names), on a diagonal of its words and numbers (any target phrase leaves at least two with another word
# and number). They are never targets, never other
# voices' maskers and never options (tag 'twin', not 'callsign'). Voices whose crossed set did not ship get none.
CROWD_NO_TWIN = {'af_aoede', 'am_liam', 'bf_alice', 'bf_lily', 'bm_daniel'}


def crowd_twin_items():
    plan, out = crowd_plan(), []
    for c in sorted(CROWD_COHORTS):
        vs = [v for v in CROWD_COHORTS[c][0] if v in plan]
        free = [n for n in NAMES if n not in {plan[v]['name'] for v in vs}]
        for i, v in enumerate(vs):
            if v in CROWD_NO_TWIN:
                continue
            d, names = plan[v], [free[i % len(free)], free[(i + 1) % len(free)]]
            for j, w in enumerate(d['words']):
                n, name = d['numbers'][(j + i) % len(d['numbers'])], names[j % 2]   # two names: two twins never share one
                out.append({'voice': v, 'name': name, 'word': w, 'number': n, 'cohort': c,
                            'text': f"{name.capitalize()}, {w}, {n}.", 'words': [name, w, n]})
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
# every voice has its own two families (24 one-syllable rhyme families for 12 voices), its own carrier sentence and
# its own two room cues, so the words a player can meet stay as many as the vocabulary allows (the lead's ask)
FAR_FAMILIES = {
    'at': ['cat', 'hat', 'bat', 'mat'], 'air': ['chair', 'bear', 'pear', 'hair'],
    'ock': ['rock', 'lock', 'clock', 'block'], 'ee': ['bee', 'tree', 'key', 'pea'],
    'ane': ['plane', 'train', 'chain', 'crane'], 'ail': ['nail', 'tail', 'snail', 'pail'],
    'one': ['phone', 'bone', 'cone', 'stone'], 'og': ['dog', 'frog', 'log', 'fog'],
    'ing': ['ring', 'king', 'wing', 'string'], 'ed': ['bed', 'bread', 'shed', 'sled'],
    'art': ['cart', 'dart', 'heart', 'chart'], 'ar': ['car', 'jar', 'star', 'bar'],
    'ip': ['ship', 'lip', 'chip', 'whip'], 'oot': ['boot', 'suit', 'fruit', 'root'],
    'ug': ['mug', 'rug', 'bug', 'jug'], 'um': ['drum', 'plum', 'gum', 'crumb'],
    'ig': ['pig', 'wig', 'fig', 'twig'], 'est': ['nest', 'vest', 'chest', 'crest'],
    'ice': ['rice', 'dice', 'slice', 'spice'], 'ape': ['tape', 'grape', 'cape', 'shape'],
    'eel': ['wheel', 'seal', 'heel', 'peel'], 'oo': ['shoe', 'zoo', 'glue', 'screw'],
    'ie': ['tie', 'fly', 'sky', 'spy'], 'ab': ['crab', 'cab', 'tab', 'lab'],
}
FAR_TEMPLATES = [
    'Could you pass me the {a} and the {b}?', 'I left the {a} right next to the {b}.',
    'Please put the {a} back behind the {b}.', 'The {a} is somewhere under the {b}.',
    'Put the {a} on top of the {b}, please.', 'I think the {a} fell behind the {b}.',
    'Is the {a} still next to the {b}?', 'Leave the {a} by the {b} for now.',
    'Keep the {a} away from the {b}.', 'Hold the {a} while I look for the {b}.',
    'We lost the {a} somewhere near the {b}.', 'Make sure the {a} stays close to the {b}.',
]
# room cues (Far plays one first, by the same voice in the same room): no slot word, no Lab matrix word; two a voice
FAR_CUES = [
    'Can you hear me from over there?', 'I am going to say it one more time.', 'Listen, this is important.',
    'Are you ready? Here it comes.', 'Okay, I will tell you again.', 'Can everyone at the back hear me?',
    'Hello? Is anybody over there?', 'I will only say this once.', 'Stop for a moment and listen.',
    'Here is what I need from you.', 'Sorry, it is very loud in here.', 'Pay attention, this part matters.',
    'Hey, can you come a little closer?', 'Right, here is the plan.', 'Quiet for a second, please.',
    'I think you missed what I said.', 'Wait, let me try that again.', 'Are you listening to me?',
    'Let me say it more slowly.', 'You will want to remember this.', 'One more thing before you go.',
    'Excuse me, over here!', 'Did you catch that last part?', 'This is the important bit.',
]
# Fix round 4 (RV11b-stimuli S11b-04): the six-option step adds two options to a crossed set's four. They are never an
# answer for that cue (a player who remembers the voice's set can drop them: the learner's floor there is 1 in 4,
# answers.fitOf), so they should at least not stand out by sound: two more rhymes of the family, never a word of any
# set. Families without two good rhymes keep the pool pair (items/common.js).
FAR_EXTRA = {
    'at': ['rat', 'pat'], 'air': ['snare', 'spare'], 'ock': ['stock', 'frock'], 'ee': ['flea', 'tea'],
    'ane': ['drain', 'grain'], 'ail': ['jail', 'bail'], 'one': ['drone', 'zone'], 'og': ['cog', 'clog'],
    'ing': ['sling', 'sting'], 'ed': ['thread', 'shred'], 'art': ['tart', 'part'], 'ar': ['scar', 'tar'],
    'ip': ['drip', 'grip'], 'oot': ['loot', 'flute'], 'ug': ['plug', 'slug'], 'um': ['thumb', 'hum'],
    'ig': ['jig', 'rig'], 'est': ['quest', 'pest'], 'ice': ['mice', 'price'], 'ape': ['ape', 'drape'],
    'eel': ['eel', 'meal'], 'oo': ['crew', 'brew'], 'ie': ['pie', 'guy'], 'ab': ['slab', 'jab'],
}
# 12 Piper voices (6 f, 6 m); the first four (cast voices) go in the first-session pack far-a
FAR_VOICES = ['p6509', 'p2577', 'p708', 'p8824', 'p8684', 'p8152', 'p4434', 'p93', 'p1100', 'p637', 'p7169', 'p3187']
FAR_FIRST = {'p6509', 'p2577', 'p708', 'p8824'}


def far_plan():
    fams = list(FAR_FAMILIES)
    rng = random.Random('earshot-r14-far-2')
    rng.shuffle(fams)
    out = {}
    for i, v in enumerate(FAR_VOICES):
        out[v] = {'template': FAR_TEMPLATES[i], 'a': fams[2 * i], 'b': fams[2 * i + 1],
                  'cues': [FAR_CUES[2 * i], FAR_CUES[2 * i + 1]]}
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
# every voice has its own verb and its own two families (30 two-syllable rhyme families for 15 voices); the accented
# voices (harder for the recogniser) get the commoner families
SUS_FAMILIES_COMMON = {
    'ocket': ['pocket', 'rocket', 'socket', 'locket'], 'acket': ['jacket', 'packet', 'racket', 'bracket'],
    'ettle': ['kettle', 'metal', 'petal', 'nettle'], 'utter': ['butter', 'gutter', 'shutter', 'cutter'],
    'able': ['table', 'cable', 'label', 'fable'], 'andle': ['candle', 'handle', 'sandal', 'vandal'],
    'etter': ['letter', 'sweater', 'setter', 'debtor'], 'eather': ['feather', 'weather', 'leather', 'heather'],
    'inner': ['dinner', 'winner', 'sinner', 'spinner'], 'ider': ['spider', 'cider', 'rider', 'glider'],
    'izard': ['lizard', 'wizard', 'blizzard', 'gizzard'], 'oster': ['poster', 'toaster', 'coaster', 'roaster'],
    'ubble': ['bubble', 'rubble', 'stubble', 'trouble'], 'uddle': ['puddle', 'muddle', 'huddle', 'cuddle'],
    'erry': ['cherry', 'berry', 'ferry', 'sherry'], 'allet': ['wallet', 'mallet', 'ballot', 'pallet'],
    'elly': ['jelly', 'belly', 'telly', 'deli'], 'acker': ['hacker', 'packer', 'tracker', 'backer'],
}
SUS_FAMILIES_MORE = {
    'ickle': ['pickle', 'nickel', 'sickle', 'tickle'], 'ipper': ['zipper', 'slipper', 'skipper', 'clipper'],
    'opper': ['copper', 'chopper', 'hopper', 'shopper'], 'istle': ['whistle', 'thistle', 'bristle', 'gristle'],
    'oodle': ['noodle', 'poodle', 'doodle', 'strudel'], 'ower': ['tower', 'shower', 'flower', 'power'],
    'ollar': ['collar', 'dollar', 'scholar', 'holler'], 'otor': ['motor', 'rotor', 'voter', 'floater'],
    'aker': ['baker', 'shaker', 'acre', 'maker'], 'itty': ['city', 'pity', 'kitty', 'ditty'],
    'ammer': ['hammer', 'grammar', 'stammer', 'glamour'], 'ummy': ['dummy', 'tummy', 'mummy', 'rummy'],
}
SUS_FAMILIES = dict(SUS_FAMILIES_COMMON, **SUS_FAMILIES_MORE)
# two more rhymes where the language has common ones (S11b-04; the others keep the pool pair)
SUS_EXTRA = {
    'utter': ['clutter', 'flutter'], 'able': ['stable', 'gable'], 'ickle': ['trickle', 'fickle'],
    'ipper': ['dipper', 'flipper'], 'opper': ['stopper', 'popper'], 'aker': ['breaker', 'taker'],
    'itty': ['witty', 'gritty'], 'ummy': ['gummy', 'yummy'],
}

SUS_VERBS = ['sings', 'paints', 'kicks', 'folds', 'chases', 'follows', 'washes', 'lifts', 'pulls', 'pushes',
             'drops', 'throws', 'catches', 'carries', 'hides']
# accent family: three voices per tier (tier = how hard the voice is to understand); plain families: six Piper voices
SUS_ACCENT = {1: ['ef_dora', 'em_alex', 'pf_dora'], 2: ['if_sara', 'im_nicola', 'zm_yunjian'],
              3: ['ff_siwis', 'hf_beta', 'jm_kumo']}
SUS_PLAIN = ['p8684', 'p8152', 'p5123', 'p2592', 'p1383', 'p7484']
SUS_FIRST = {'ef_dora', 'em_alex', 'pf_dora', 'pm_alex', 'p8684', 'p8152'}     # first-session pack strange-a
# A voice of the same tier (voice_tiers.json) takes over the families and verb of an accented voice that could not
# say all 16 of its sentences to the recogniser (fix round 3 render: pf_dora 14, if_sara 10, zm_yunjian 3 of 16);
# r14.select ships whichever of the two is complete.
SUS_STANDIN = {'pf_dora': 'pm_alex', 'if_sara': 'hm_psi', 'zm_yunjian': 'hm_omega'}


def sus_voices():
    return [('kokoro', v) for t in sorted(SUS_ACCENT) for v in SUS_ACCENT[t]] + [('piper-libritts', v) for v in SUS_PLAIN]


def sus_plan():
    rng = random.Random('earshot-r14-sus-2')
    common, more = list(SUS_FAMILIES_COMMON), list(SUS_FAMILIES_MORE)
    rng.shuffle(common)
    rng.shuffle(more)
    fams = common + more                       # 9 accented voices take 18 common families, the plain voices the rest
    verbs = SUS_VERBS[:]
    rng.shuffle(verbs)
    out = {}
    for i, (src, v) in enumerate(sus_voices()):
        out[v] = {'src': src, 'verb': verbs[i], 's': fams[2 * i], 'o': fams[2 * i + 1]}
    for v, w in SUS_STANDIN.items():
        out[w] = dict(out[v])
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
# 'hi': class-constrained (the sentence narrows the gap to a kind of thing; every ending fits); 'lo': neutral frames
# whose endings rhyme. {x} = the lost word. Every voice has its own two 'hi' frames, two 'lo' frames and two rhyme
# sets (40 of each for the 20 Piper voices).
# Fix round 4 (RV11b-stimuli S11b-03): the gap is as long as the lost word, so a frame's endings must not differ in
# length: every frame lists six candidates of one syllable count, all of them are rendered, and r14.select ships the
# four whose lost stretches (word times) are closest in length (REPAIR_SHIP); the two left over are the six-option
# step's extra options (they fit the sentence, or rhyme). S11b-02: no frame shares a phrase or two keywords with a Lab
# probe sentence (probe_near.py; the fence, kitchen, pigeon and tulip frames were re-worded).
REPAIR_SHIP = 4
REPAIR_HI = [
    ('For dessert she baked a {x}.', ['crumble', 'muffin', 'pudding', 'cookie', 'brownie', 'pastry']),
    ('We took the {x} into town.', ['bus', 'tram', 'coach', 'bike', 'boat', 'tube']),
    ('Every morning the farmer feeds the {x}.', ['cows', 'goats', 'hens', 'lambs', 'geese', 'mules']),
    ('He plays the {x} every evening.', ['cello', 'banjo', 'trumpet', 'organ', 'fiddle', 'guitar']),
    ('She hurt her {x} playing tennis.', ['knee', 'wrist', 'back', 'hip', 'foot', 'calf']),
    ('Tomorrow we expect a lot of {x}.', ['rain', 'snow', 'wind', 'hail', 'frost', 'sleet']),
    ('Pass me the {x} from the toolbox.', ['spanner', 'pliers', 'chisel', 'scraper', 'ruler', 'level']),
    ('It is cold outside, so wear your {x}.', ['coat', 'scarf', 'fleece', 'shawl', 'hood', 'cloak']),
    ('The keys are on the shelf in the {x}.', ['kitchen', 'bedroom', 'hallway', 'garage', 'attic', 'pantry']),
    ('At weekends he plays {x} with his friends.', ['rugby', 'cricket', 'hockey', 'snooker', 'poker', 'baseball']),
    ('Her necklace is made of real {x}.', ['silver', 'amber', 'coral', 'crystal', 'topaz', 'garnet']),
    ('A {x} was sitting on the garden wall.', ['crow', 'owl', 'hawk', 'gull', 'dove', 'jay']),
    ('She poured the milk into a {x}.', ['bottle', 'beaker', 'pitcher', 'tumbler', 'saucepan', 'thermos']),
    ('For breakfast I ate some {x}.', ['porridge', 'pancakes', 'bacon', 'yogurt', 'waffles', 'bagels']),
    ('The doctor told him to rest his {x}.', ['leg', 'arm', 'neck', 'jaw', 'eyes', 'voice']),
    ('They sailed across the {x} in a small boat.', ['river', 'channel', 'harbour', 'lagoon', 'ocean', 'canal']),
    ('Every spring she grows {x} by the door.', ['lilies', 'poppies', 'orchids', 'pansies', 'bluebells', 'asters']),
    ('After school the children went to the {x}.', ['park', 'beach', 'shops', 'gym', 'farm', 'woods']),
    ('For lunch we had some hot {x}.', ['pasta', 'curry', 'chili', 'goulash', 'dumplings', 'gravy']),
    ('She keeps her money in a {x}.', ['purse', 'safe', 'tin', 'drawer', 'box', 'pouch']),
    ('In the evening we watched a {x} together.', ['film', 'play', 'match', 'show', 'game', 'race']),
    ('The baby is sleeping in her {x}.', ['cradle', 'stroller', 'buggy', 'basket', 'playpen', 'hammock']),
    ('Late at night we heard a {x} barking outside.', ['puppy', 'beagle', 'collie', 'spaniel', 'boxer', 'husky']),
    ('My sister works as a {x} in the city.', ['teacher', 'pilot', 'lawyer', 'dentist', 'driver', 'cleaner']),
    ('For the wedding she wore a {x} dress.', ['red', 'green', 'blue', 'pink', 'black', 'grey']),
    ('For the trip she packed her {x}.', ['suitcase', 'rucksack', 'swimsuit', 'toothbrush', 'raincoat', 'pillow']),
    ('He likes his coffee with a little {x}.', ['sugar', 'honey', 'brandy', 'whisky', 'syrup', 'nutmeg']),
    ('The children built a {x} in the garden.', ['snowman', 'shelter', 'igloo', 'scarecrow', 'birdhouse', 'tunnel']),
    ('For her birthday she got a {x}.', ['puzzle', 'necklace', 'kitten', 'scooter', 'bracelet', 'tablet']),
    ('The museum has a famous old {x}.', ['painting', 'statue', 'carpet', 'mirror', 'sculpture', 'fossil']),
    ('We need more {x} for the fire.', ['paper', 'kindling', 'cardboard', 'timber', 'charcoal', 'matches']),
    ('Someone is coming to repair the {x} on Monday.', ['oven', 'cooker', 'freezer', 'heater', 'dryer', 'blender']),
    ('At the zoo the kids loved the {x}.', ['lions', 'monkeys', 'penguins', 'zebras', 'tigers', 'pandas']),
    ('In the morning she drinks a glass of {x}.', ['water', 'cola', 'seltzer', 'milkshake', 'soda', 'tonic']),
    ('The farmer grows {x} in that field.', ['barley', 'carrots', 'turnips', 'onions', 'cabbage', 'lettuce']),
    ('We heard a {x} singing in the trees.', ['blackbird', 'starling', 'skylark', 'cuckoo', 'warbler', 'robin']),
    ('Her favourite colour is {x}.', ['purple', 'orange', 'crimson', 'scarlet', 'turquoise', 'lilac']),
    ('He hung his coat on the {x}.', ['hook', 'door', 'peg', 'rack', 'post', 'stand']),
    ('She wiped the table with a {x}.', ['tissue', 'napkin', 'duster', 'flannel', 'washcloth', 'hanky']),
    ('The plumber came to fix the {x}.', ['boiler', 'toilet', 'basin', 'cistern', 'faucet', 'bathtub']),
]
REPAIR_LO = [
    'She kept talking about the {x}.', 'Nobody mentioned the {x}.', 'He wrote a short note about the {x}.',
    'They argued for an hour about the {x}.', 'I keep thinking about the {x}.', 'She asked me to look at the {x}.',
    'We could not decide on the {x}.', 'Then he pointed at the {x}.', 'Everyone was looking at the {x}.',
    'The {x} was mentioned twice.', 'Did you say the {x} or something else?', 'He spent all day on the {x}.',
    'Tell me more about the {x}.', 'I had forgotten about the {x}.', 'She drew a picture of the {x}.',
    'They will talk about the {x} later.', 'We heard a story about the {x}.', 'The next thing on the list is the {x}.',
    'Can you spell the {x} for me?', 'He could not stop laughing at the {x}.', 'My friend asked about the {x}.',
    'The {x} came up again today.', 'She whispered something about the {x}.', 'Let us not forget the {x}.',
    'I never saw the {x} again.', 'He forgot to mention the {x}.', 'They laughed about the {x} all evening.',
    'Please write down the {x}.', 'She was surprised by the {x}.', 'We kept quiet about the {x}.',
    'Nobody could explain the {x}.', 'The word on the card was {x}.', 'He had never heard of the {x}.',
    'I wanted to ask about the {x}.', 'Her answer was the {x}.', 'They searched for ages for the {x}.',
    'The last thing she said was {x}.', 'Did anyone notice the {x}?', 'He drew a circle around the {x}.',
    'We all agreed on the {x}.',
]
# six rhymes a set (S11b-03: four of them ship, chosen by length); the fork and house sets had too few rhymes and
# were replaced in place (the shuffled plan keeps every other frame's voice)
REPAIR_RHYMES = [
    ['moon', 'spoon', 'tune', 'dune', 'prune', 'noon'], ['pool', 'tool', 'stool', 'spool', 'fool', 'school'],
    ['duck', 'truck', 'puck', 'buck', 'luck', 'tuck'], ['bell', 'shell', 'well', 'spell', 'cell', 'smell'],
    ['hand', 'sand', 'band', 'land', 'brand', 'strand'], ['map', 'cap', 'lap', 'nap', 'gap', 'trap'],
    ['wall', 'ball', 'hall', 'stall', 'mall', 'fall'], ['gate', 'plate', 'crate', 'skate', 'date', 'slate'],
    ['flag', 'bag', 'rag', 'tag', 'stag', 'snag'], ['lamp', 'stamp', 'camp', 'ramp', 'clamp', 'cramp'],
    ['pump', 'lump', 'bump', 'stump', 'jump', 'dump'], ['nose', 'rose', 'hose', 'toes', 'pose', 'doze'],
    ['ink', 'sink', 'rink', 'mink', 'link', 'drink'], ['hill', 'pill', 'mill', 'quill', 'bill', 'spill'],
    ['kite', 'light', 'night', 'sight', 'bite', 'flight'], ['oil', 'coil', 'foil', 'soil', 'boil', 'spoil'],
    ['hound', 'mound', 'pound', 'sound', 'ground', 'bound'], ['sheep', 'jeep', 'sweep', 'heap', 'leap', 'beep'],
    ['mast', 'cast', 'past', 'blast', 'fast', 'last'], ['dust', 'crust', 'rust', 'bust', 'trust', 'gust'],
    ['sack', 'stack', 'snack', 'shack', 'tack', 'jack'], ['bank', 'tank', 'plank', 'rank', 'blank', 'crank'],
    ['stick', 'chick', 'wick', 'tick', 'trick', 'click'], ['tub', 'cub', 'club', 'hub', 'rub', 'grub'],
    ['brush', 'crush', 'blush', 'rush', 'hush', 'slush'], ['deer', 'beer', 'pier', 'gear', 'spear', 'cheer'],
    ['rope', 'soap', 'slope', 'scope', 'hope', 'cope'], ['sail', 'mail', 'whale', 'scale', 'rail', 'trail'],
    ['bun', 'nun', 'sun', 'ton', 'fun', 'pun'], ['mole', 'pole', 'hole', 'goal', 'coal', 'foal'],
    ['lane', 'cane', 'mane', 'pane', 'brain', 'stain'], ['port', 'court', 'sport', 'quart', 'fort', 'short'],
    ['stair', 'fair', 'mare', 'lair', 'square', 'glare'], ['sock', 'dock', 'shock', 'flock', 'knock', 'smock'],
    ['bean', 'queen', 'screen', 'teen', 'scene', 'lean'], ['cage', 'page', 'stage', 'wage', 'sage', 'rage'],
    ['dime', 'lime', 'chime', 'time', 'rhyme', 'mime'], ['nut', 'hut', 'cut', 'rut', 'gut', 'strut'],
    ['pen', 'hen', 'den', 'wren', 'men', 'glen'], ['leaf', 'chief', 'thief', 'reef', 'beef', 'brief'],
]
REPAIR_VOICES = ['p5123', 'p3094', 'p7383', 'p2592', 'p93', 'p1100', 'p2628', 'p8725', 'p1383', 'p7484', 'p637', 'p3187',
                 'p6509', 'p4434', 'p8684', 'p2577', 'p8152', 'p708', 'p7169', 'p8824']


def repair_plan():
    """{voice: [(pred, frame, endings) x 4]}: two 'hi' and two 'lo' frames per voice, none shared between voices."""
    rng = random.Random('earshot-r14-repair-2')
    hi, lo, rh = REPAIR_HI[:], REPAIR_LO[:], REPAIR_RHYMES[:]
    rng.shuffle(hi)
    rng.shuffle(lo)
    rng.shuffle(rh)
    out = {}
    for i, v in enumerate(REPAIR_VOICES):
        out[v] = [('hi',) + hi[2 * i], ('hi',) + hi[2 * i + 1], ('lo', lo[2 * i], rh[2 * i]), ('lo', lo[2 * i + 1], rh[2 * i + 1])]
    return out


def repair_items():
    from common import norm_words
    out = []
    for v, frames in repair_plan().items():
        for fi, (pred, frame, ends) in enumerate(frames):
            for x in ends:
                text = frame.format(x=x)
                w = norm_words(text)
                key = len(norm_words(frame.split('{x}')[0]))
                assert w[key] == x, (text, key)
                out.append({'voice': v, 'pred': pred, 'frame': frame, 'text': text, 'words': w, 'key': key, 'keyword': x,
                            'set': ends})
    return out


# ---------------------------------------------------------------- Echo (messages from one-fact sentences)
# fact type: (category, [(wording, question)] — a voice uses one wording per type), value pool. Every voice gets its
# own wordings (five per type, rotated) and its own six values per type, apart from days (seven in all) and the
# numbers of the number facts (fourteen in all), which voices share.
ECHO_FACTS = {
    'caller': ('name', [("Hi, it's {v}.", 'Who left the message?'), ('This is {v}.', 'Who left the message?'),
                        ('{v} here.', 'Who left the message?'), ("Hello, it's {v} calling.", 'Who left the message?'),
                        ("It's {v} again.", 'Who left the message?')], 'names'),
    'place': ('place', [('Meet me at {v}.', 'Where?'), ('I will wait for you at {v}.', 'Where?'), ("Let's meet at {v}.", 'Where?'),
                        ("I'll be at {v}.", 'Where?'), ('Come to {v}.', 'Where?')], 'places'),
    'time': ('time', [('Be there at {v}.', 'At what time?'), ('It starts at {v}.', 'At what time?'),
                      ('Get there by {v}.', 'At what time?'), ('We begin at {v}.', 'At what time?'), ('Come at {v}.', 'At what time?')], 'times'),
    'day': ('day', [("It's on {v}.", 'Which day?'), ('Come along on {v}.', 'Which day?'), ('We will do it on {v}.', 'Which day?'),
                    ('That is on {v}.', 'Which day?'), ('See you on {v}.', 'Which day?')], 'days'),
    'object': ('item', [('Please bring {v}.', 'What should you bring?'), ("Don't forget {v}.", 'What should you bring?'),
                        ('Remember to bring {v}.', 'What should you bring?'), ('Bring {v} with you.', 'What should you bring?'),
                        ('You will need {v}.', 'What should you bring?')], 'objects'),
    'number': ('number', [('We are at table {v}.', 'Which table?'), ('Go to platform {v}.', 'Which platform?'),
                          ('We are in room {v}.', 'Which room?'), ('Take bus number {v}.', 'Which bus?'),
                          ('Our house is number {v}.', 'Which house number?')], 'numbers'),
}
ECHO_POOLS = {
    'names': ['Alex', 'Jamie', 'Sam', 'Charlie', 'Morgan', 'Taylor', 'Casey', 'Jordan', 'Riley', 'Quinn', 'Avery',
              'Drew', 'Robin', 'Leslie', 'Jesse', 'Dana', 'Kelly', 'Ashley', 'Adam', 'Hannah', 'Sophie', 'Lucy', 'Grace',
              'Ben', 'Tom', 'Mark', 'Paul', 'Simon', 'Peter', 'Helen', 'Laura', 'Karen', 'Rachel', 'Steve', 'Neil', 'Ian',
              'Gary', 'Tina', 'Fiona', 'Megan', 'Chloe', 'Amy', 'Jack', 'Luke', 'Ryan', 'Dylan', 'Sean', 'Ruth', 'Anna',
              'Nina', 'Diane', 'Olivia', 'Mia', 'Ella', 'Leo', 'Noah', 'Henry', 'Julia', 'Kevin', 'Martin', 'Susan',
              'Eric', 'Linda', 'Alan', 'Carol'],
    'places': ['the north gate', 'the side entrance', 'the main hall', 'the old bridge', 'the library steps', 'the corner cafe',
               'the bus shelter', 'the ticket office', 'the bandstand', 'the fountain', 'the clock tower', 'the bike racks',
               'the food court', 'the east exit', 'the boat house', 'the front desk', 'the market square', 'the post office',
               'the train station', 'the town hall', 'the bakery', 'the bookshop', 'the hotel lobby', 'the garden centre',
               'the sports hall', 'the gym', 'the chemist', 'the flower shop', 'the stadium', 'the old church',
               'the river path', 'the back entrance', 'the top floor', 'the staff room', 'the reception', 'the playground',
               'the school gates', 'the corner shop', 'the main road', 'the roundabout', 'the marina', 'the art gallery',
               'the town square', 'the bus stop', 'the clinic', 'the hardware store', 'the music shop', 'the pharmacy',
               'the pizza place', 'the west wing', 'the lift', 'the car wash', 'the tennis courts', 'the duck pond',
               'the farm shop', 'the youth club', 'the fire station', 'the police station', 'the petrol station',
               'the south entrance', 'the old school', 'the bridge cafe', 'the pub', 'the cricket ground'],
    'times': [f'{form.format(h=h)}' for h in ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
                                              'twelve']
              for form in ['half past {h}', 'a quarter past {h}', 'a quarter to {h}', 'ten past {h}', 'ten to {h}',
                           "{h} o'clock"]],
    'days': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    'objects': ['the blue folder', 'a torch', 'the spare keys', 'a phone charger', 'some cash', 'an umbrella',
                'the guest list', 'the red notebook', 'a pair of scissors', 'a packed lunch', 'the green file', 'the receipt',
                'a pen and paper', 'your passport', 'the tickets', 'a spare battery', 'your library card', 'a blanket',
                'the laptop', 'a sleeping bag', 'the camera', 'some snacks', 'a raincoat', 'the extension lead',
                'your swimming kit', 'the music stand', 'a first aid kit', 'the paint brushes', 'some sun cream',
                'the bird book', 'a deck of cards', 'the tool kit', 'your ID', 'the train timetable', 'a clean towel',
                'the flowers', 'a birthday card', 'the cake tin', 'your football boots', 'the tent pegs', 'a water bottle',
                'the projector', 'the guitar', 'the old photos', 'a notepad', 'the picnic basket', 'a warm hat',
                'the keys to the van', 'some coins', 'a torch and batteries', 'your bike helmet', 'the map book',
                'a phone', 'the sign up sheet', 'the menu', 'the wrapping paper', 'a big jug', 'your wellies',
                'the dog lead', 'the spare chairs', 'some string', 'the gift bag', 'the slides'],
    'numbers': ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'twelve', 'thirteen', 'fourteen',
                'sixteen', 'seventeen', 'eighteen'],
}
ECHO_ORDER = ['caller', 'place', 'day', 'time', 'number', 'object']     # canonical order in a message
ECHO_PER = 6                                                             # values per fact type and voice
ECHO_VOICES = ['p6509', 'p4434', 'p8684', 'p7383', 'p2577', 'p8152', 'p2628', 'p708', 'p7169', 'p8824']


def echo_pool(name):
    """The usable values of a pool: none with a Lab matrix word (Echo's answers are whole phrases with options of their
    own frame, so a word that is scored in another exercise does no harm inside them)."""
    from common import norm_words
    import content_probe as CP
    bad = {w for k, v in CP.vocab('matrix').items() if k != 'slots' for w in v}
    return [v for v in ECHO_POOLS[name] if not (set(norm_words(v)) & bad)]


def echo_plan():
    """{voice: {fact: {'wording', 'q', 'cat', 'values'}}} — one wording per fact type (rotated over five), six values per
    type: distinct between voices where the pool is large enough (names, places, times, objects), else rotated."""
    out = {}
    pools = {f: echo_pool(ECHO_FACTS[f][2]) for f in ECHO_ORDER}
    rng = random.Random('earshot-r14-echo-2')
    for f in pools:
        rng.shuffle(pools[f])
    for i, v in enumerate(ECHO_VOICES):
        d = {}
        for j, f in enumerate(ECHO_ORDER):
            cat, words, _ = ECHO_FACTS[f]
            wording, q = words[(i + 2 * j) % len(words)]
            pool = pools[f]
            if len(pool) >= ECHO_PER * len(ECHO_VOICES):
                vals = pool[i * ECHO_PER:(i + 1) * ECHO_PER]
            else:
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
                if text[0].islower():
                    text = text[0].upper() + text[1:]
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


def six_extras():
    """{set word: [the six-option step's extra words]} for the crossed families of Crowd (words), Far and Strange
    (S11b-04). Repair's extras are a frame's candidates that did not ship (r14.vocab)."""
    out = {}
    for c, (_, ws, _) in CROWD_COHORTS.items():
        for w in ws:
            out[w] = list(CROWD_EXTRA.get(c, []))
    for f, ws in FAR_FAMILIES.items():
        for w in ws:
            out[w] = list(FAR_EXTRA.get(f, []))
    for f, ws in SUS_FAMILIES.items():
        for w in ws:
            out[w] = list(SUS_EXTRA.get(f, []))
    return {w: e for w, e in out.items() if e}


def stem(w):
    return w[:-2] if w.endswith('es') and len(w) > 4 else w[:-1] if w.endswith('s') and len(w) > 3 else w


# phon.py's block list catches "butter" through the stem "butt" (RV11b-stimuli S11b-07 notes it as a false positive)
BLOCK_OK = {'butter'}


def syllables(w):
    """Syllables of a word's first CMUdict pronunciation (None when CMUdict lacks it)."""
    import lexicon
    p = lexicon.prons(w, stress=True)
    return sum(1 for x in p[0] if x[-1:].isdigit()) if p else None


def probe_vocab():
    """The Lab's probe sentences as published (data/vocab.js; they do not change with the training content)."""
    import json
    from common import REPO
    line = (REPO / 'data' / 'vocab.js').read_text().split('\n', 2)[1]
    j = line.rindex('||', 0, 200)
    return json.loads(line[line.find('= {', j) + 2:].rstrip().rstrip(';'))


def check(probes=True):
    import content_probe as CP
    import lexicon
    import phon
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
            if phon.blocked(w) and w not in BLOCK_OK:                    # S11b-07
                probs.append(f'{ex}: blocked word: {w}')
        for ex2, ws2 in sets.items():
            st1, st2 = {stem(w) for w in ws}, {stem(w) for w in ws2}
            if ex2 > ex and (st1 & st2):
                probs.append(f'{ex} and {ex2} share {sorted(st1 & st2)}')
    allw = [w for ws in sets.values() for w in ws]
    dup = sorted({w for w in allw if allw.count(w) > 1})
    if dup:
        probs.append(f'a word in two sets: {dup}')
    families = [ws for _, ws, _ in CROWD_COHORTS.values()] + [ns for _, _, ns in CROWD_COHORTS.values()] + \
        list(FAR_FAMILIES.values()) + list(SUS_FAMILIES.values())
    candidates = [e for _, e in REPAIR_HI] + REPAIR_RHYMES
    for fam in families + candidates:
        if len(set(fam)) != (4 if fam in families else 6):
            probs.append(f'set of {len(set(fam))}: {fam}')
        for i, a in enumerate(fam):
            for b in fam[i + 1:]:
                if lexicon.same_word(a, b):
                    probs.append(f'homophones in one set: {a} {b}')
    for fam in candidates:                                                # S11b-03: one syllable count a frame
        syl = {syllables(w) for w in fam}
        if len(syl) != 1:
            probs.append(f'Repair candidates of mixed syllable counts: {[(w, syllables(w)) for w in fam]}')
    stems_all = {stem(w) for w in allw}
    for w, ex6 in six_extras().items():                                   # S11b-04
        for x in ex6:
            if not lexicon.known(x) or x in mx or phon.blocked(x) or stem(x) in stems_all or lexicon.same_word(x, w):
                probs.append(f'six-option extra {x} (of {w}): unknown, matrix, blocked, a set word or a homophone')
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
    if probes:                                                            # S11b-02
        import probe_near
        for kind, pt, t, why in probe_near.scan(texts, probe_vocab()):
            probs.append(f'near a Lab {kind} probe sentence: "{t}" ~ "{pt}" ({"; ".join(why)})')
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
