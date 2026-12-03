"""Echo messages (training): original voicemail- and announcement-style messages built from templates and
closed slot pools (names, places, times, numbers, objects). Each message lists its details with a question, so
the app can ask 2-3 of them after a pause; foils come from the same pool.
1.0: echo-001..060 from eight templates (values drawn at random; kept unchanged).
1.1 (plan D4, and the engine's note of 2026-11-26 23:06 UTC on balanced content): echo-101..200 from twelve
templates, 30/30/40 messages with 3/4/5 details, values assigned least-used-first across all messages (1.0 ones
counted), so every answer of a question comes up about equally often; no value holds a Lab matrix word."""
import random

CALLERS = ['Alex', 'Jamie', 'Sam', 'Charlie', 'Morgan', 'Taylor', 'Casey', 'Jordan', 'Riley', 'Quinn', 'Avery', 'Drew']
PLACES = ['the north gate', 'the side entrance', 'the main hall', 'the old bridge', 'the library steps',
          'the corner cafe', 'the bus shelter', 'the car park', 'the fountain', 'the ticket office',
          'the back door', 'the clock tower', 'the bike racks', 'the food court', 'the east exit', 'the boat house']
TIMES = ['half past six', 'a quarter to eight', 'ten fifteen', 'seven thirty', 'noon', 'nine o\'clock',
         'twenty past five', 'a quarter past four', 'eight o\'clock', 'half past nine', 'ten to three',
         'six fifteen', 'two thirty', 'five o\'clock', 'eleven thirty', 'a quarter to one']
OBJECTS = ['the blue folder', 'a torch', 'two folding chairs', 'the spare keys', 'an extension cable',
           'the canvas bag', 'some cash', 'your library card', 'a warm jumper', 'the guest list', 'a phone charger',
           'three bottles of water', 'the spiral notebook', 'a picnic blanket']
TOWNS = ['Ashby', 'Millbrook', 'Fernhill', 'Riverside', 'Elmstead', 'Kingsford', 'Westbury', 'Oakham']
FOODS = ['the vegetable soup', 'a cheese sandwich', 'the fish stew', 'a lemon tart', 'the chicken salad',
         'a mushroom pizza', 'the pancakes', 'a portion of chips', 'the bean burger', 'a fruit salad']
DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
COLOURS = ['red', 'green', 'blue', 'yellow', 'orange', 'purple']
STREETS = ['Elm Road', 'Mill Lane', 'Station Road', 'Park Street', 'Church Walk', 'Hill Avenue', 'Brook Street',
           'Oak Drive']
DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
NUMBER_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
                'fourteen', 'fifteen', 'sixteen', 'eighteen', 'twenty', 'twenty-one', 'twenty-four']

# slot -> (engine fact category, question); one value per category per message
QUESTIONS = {'caller': ('name', 'Who left the message?'), 'place': ('place', 'Where?'),
             'time': ('time', 'At what time?'), 'object': ('item', 'What should you bring?'),
             'day': ('day', 'Which day?'), 'town': ('place', 'Where is the train going?'),
             'food': ('item', 'What should you order?'), 'street': ('place', 'Which street?'),
             'platform': ('number', 'Which platform?'), 'table': ('number', 'Which table?'),
             'house': ('number', 'Which house number?'), 'bus': ('number', 'Which bus is cancelled?'),
             'people': ('number', 'For how many people?')}

TEMPLATES = [
    ('t1', "Hi, it's {caller}. Meet me at {place} at {time}, and bring {object}.",
     ['caller', 'place', 'time', 'object']),
    ('t2', 'This is {caller}. The meeting has moved to {place}, on {day} at {time}.',
     ['caller', 'place', 'day', 'time']),
    ('t3', 'Attention please. The train to {town} will now leave from platform {platform} at {time}.',
     ['town', 'platform', 'time']),
    ('t4', "Hey, {caller} here. I'm at table {table}, near {place}. Could you order me {food}?",
     ['caller', 'table', 'place', 'food']),
    ('t5', 'Message from {caller}. Your table for {people} is booked for {day} at {time}.',
     ['caller', 'people', 'day', 'time']),
    ('t6', 'Hello, this is {caller} from the shop. Your order is ready at {place}. Please collect it before {time}.',
     ['caller', 'place', 'time']),
    ('t7', "It's {caller}. The party is at number {house}, {street}. It starts at {time}, so bring {object}.",
     ['caller', 'house', 'street', 'time', 'object']),
    ('t8', 'Quick note from {caller}. Bus {bus} is cancelled, so meet me at {place} on {day}.',
     ['caller', 'bus', 'place', 'day']),
]
POOLS = {'caller': CALLERS, 'place': PLACES, 'time': TIMES, 'object': OBJECTS, 'town': TOWNS, 'food': FOODS,
         'day': DAYS, 'street': STREETS, 'platform': NUMBER_WORDS[:12], 'table': NUMBER_WORDS,
         'house': NUMBER_WORDS, 'bus': NUMBER_WORDS, 'people': NUMBER_WORDS[:10]}
N_ITEMS = 60


def items():
    import common
    rng = random.Random('earshot-echo')
    out = []
    for i in range(N_ITEMS):
        tid, tpl, slots = TEMPLATES[i % len(TEMPLATES)]
        vals = {}
        for sl in slots:
            if sl == 'place' and tid == 't6':
                vals[sl] = rng.choice(['the ticket office', 'the main hall', 'the corner cafe', 'the food court',
                                       'the side entrance', 'the back door'])
            else:
                vals[sl] = rng.choice(POOLS[sl])
        text = tpl.format(**vals)
        facts = [{'cat': QUESTIONS[sl][0], 'value': vals[sl], 'q': QUESTIONS[sl][1], 'slot': sl} for sl in slots]
        out.append({'id': f'echo-{i + 1:03d}', 'template': tid, 'text': text, 'words': common.norm_words(text),
                    'facts': facts})
    return out


# ---------------------------------------------------------------- 1.1 messages (echo-101..)
QUESTIONS.update({'stop': ('number', 'Which stop?'), 'room': ('number', 'Which room?')})
NEW_TEMPLATES = {
    't9': ("Hi, {caller} here. The film starts at {time}, so meet me at {place}.", ['caller', 'time', 'place']),
    't10': ('This is {caller}. On {day}, meet me at {place} at {time}, and bring {object}.',
            ['caller', 'day', 'place', 'time', 'object']),
    't11': ('Attention please. The bus to {town} leaves from stop {stop} at {time}.', ['town', 'stop', 'time']),
    't12': ("Hello, it's {caller}. I ordered {food} for you, and it comes at {time} on {day}.",
            ['caller', 'food', 'time', 'day']),
    't13': ('Message from {caller}. Room {room} is booked for {people} people on {day} at {time}.',
            ['caller', 'room', 'people', 'day', 'time']),
    't15': ("{caller} again. The keys are at number {house}, {street}, so come by on {day}.",
            ['caller', 'house', 'street', 'day']),
    't16': ("Hi, it's {caller}. I booked table {table} for {day} at {time}. Please bring {object}.",
            ['caller', 'table', 'day', 'time', 'object']),
}
ALL_TEMPLATES = {tid: (tpl, slots) for tid, tpl, slots in TEMPLATES}
ALL_TEMPLATES.update(NEW_TEMPLATES)
# messages per template (3 details: t3 t6 t9 t11; 4: t1 t2 t12 t15; 5: t7 t10 t13 t16)
NEW_PLAN = [('t3', 8), ('t6', 6), ('t9', 8), ('t11', 8), ('t1', 6), ('t2', 6), ('t12', 9), ('t15', 9),
            ('t7', 10), ('t10', 10), ('t13', 10), ('t16', 10)]
_N = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twelve', 'fourteen', 'sixteen',
      'eighteen']
NEW_POOLS = {
    'caller': CALLERS + ['Robin', 'Jesse', 'Ashley', 'Rowan', 'Dana', 'Kerry'],
    'place': PLACES + ['the bakery', 'the post office', 'the market square', 'the river path'],
    'time': ['half past six', 'a quarter to eight', 'noon', "nine o'clock", 'a quarter past four', "eight o'clock",
             'half past nine', 'ten to three', "five o'clock", 'a quarter to one', 'half past two', 'ten past seven',
             "four o'clock", 'a quarter past nine', 'midnight', 'five to six', 'half past eight', "seven o'clock"],
    'object': [o for o in OBJECTS if o != 'a warm jumper'] + ['an umbrella', 'the red scarf', 'a sleeping bag',
                                                              'the toolbox', 'some snacks'],
    'town': TOWNS + ['Hollybrook', 'Northgate', 'Thornbury', 'Lakeside'],
    'food': FOODS + ['the tomato soup', 'a chicken pie', 'the lentil curry', 'a jacket potato'],
    'day': DAYS,
    'street': STREETS + ['Garden Row', 'Bridge Street', 'Market Lane', 'Willow Close'],
    'platform': _N[:10], 'stop': _N[:10], 'table': _N, 'house': _N, 'room': _N, 'people': _N[:8],
}
SHOP_PLACES = ['the ticket office', 'the main hall', 'the corner cafe', 'the food court', 'the side entrance',
               'the back door', 'the bakery', 'the post office']
NEW_FIRST = 101


def _matrix_tokens():
    import content_probe
    return {w for k, v in content_probe.vocab('matrix').items() if k != 'slots' for w in v}


def new_items(old):
    import common
    rng = random.Random('earshot-echo-1.1')
    use = {}
    for it in old:                                    # 1.0 usage counts, per slot type
        for f in it['facts']:
            use[(f['slot'], f['value'])] = use.get((f['slot'], f['value']), 0) + 1
    seq = [tid for tid, n in NEW_PLAN for _ in range(n)]
    rng.shuffle(seq)
    out = []
    for j, tid in enumerate(seq):
        tpl, slots = ALL_TEMPLATES[tid]
        vals = {}
        for sl in slots:
            pool = SHOP_PLACES if (sl == 'place' and tid == 't6') else NEW_POOLS[sl]
            lo = min(use.get((sl, v), 0) for v in pool)
            vals[sl] = rng.choice([v for v in pool if use.get((sl, v), 0) == lo])
            use[(sl, vals[sl])] = use.get((sl, vals[sl]), 0) + 1
        text = tpl.format(**vals)
        facts = [{'cat': QUESTIONS[sl][0], 'value': vals[sl], 'q': QUESTIONS[sl][1], 'slot': sl} for sl in slots]
        out.append({'id': f'echo-{NEW_FIRST + j:03d}', 'template': tid, 'text': text,
                    'words': common.norm_words(text), 'facts': facts})
    return out


# a second 1.1 batch (echo-201..225), kept apart so the first batch stays identical: a buffer against recogniser
# misses (each message must be heard word for word), without t16, whose "booked table" was often heard as "book"
NEW_PLAN_2 = [('t9', 5), ('t11', 5), ('t12', 5), ('t15', 5), ('t10', 5)]
NEW_FIRST_2 = 201


def new_items_2(prev):
    import common
    rng = random.Random('earshot-echo-1.1-b')
    use = {}
    for it in prev:
        for f in it['facts']:
            use[(f['slot'], f['value'])] = use.get((f['slot'], f['value']), 0) + 1
    seq = [tid for tid, n in NEW_PLAN_2 for _ in range(n)]
    rng.shuffle(seq)
    out = []
    for j, tid in enumerate(seq):
        tpl, slots = ALL_TEMPLATES[tid]
        vals = {}
        for sl in slots:
            pool = NEW_POOLS[sl]
            lo = min(use.get((sl, v), 0) for v in pool)
            vals[sl] = rng.choice([v for v in pool if use.get((sl, v), 0) == lo])
            use[(sl, vals[sl])] = use.get((sl, vals[sl]), 0) + 1
        text = tpl.format(**vals)
        facts = [{'cat': QUESTIONS[sl][0], 'value': vals[sl], 'q': QUESTIONS[sl][1], 'slot': sl} for sl in slots]
        out.append({'id': f'echo-{NEW_FIRST_2 + j:03d}', 'template': tid, 'text': text,
                    'words': common.norm_words(text), 'facts': facts})
    return out


def all_items():
    old = items()
    a = old + new_items(old)
    return a + new_items_2(a)


# t13 ("Room {room} is booked for {people} people") holds two number facts, against the one-value-per-category
# rule the engine's questions rely on; its messages stay in the render list (voices of the others unchanged) but
# never ship
EXCLUDED_TEMPLATES = {'t13'}


def usable_items():
    return [it for it in all_items() if it.get('template') not in EXCLUDED_TEMPLATES]


def check():
    """No 1.1 value holds a Lab matrix word; every 1.1 message has 3-5 details."""
    import common
    mx = _matrix_tokens()
    probs = []
    for sl, pool in NEW_POOLS.items():
        for v in pool:
            bad = [w for w in common.norm_words(v) if w in mx]
            if bad:
                probs.append(f'matrix word in Echo value {v!r} ({sl}): {bad}')
    for it in usable_items()[N_ITEMS:]:
        if not 3 <= len(it['facts']) <= 5:
            probs.append(f"{it['id']}: {len(it['facts'])} details")
        cats = [f['cat'] for f in it['facts']]
        if len(set(cats)) != len(cats):
            probs.append(f"{it['id']}: two facts of one kind ({it['template']})")
    return probs


def values():
    """Foil pools per fact category (the engine draws options from these)."""
    p = NEW_POOLS
    return {'name': p['caller'], 'place': p['place'] + p['town'] + p['street'], 'time': TIMES + [x for x in p['time'] if x not in TIMES],
            'day': DAYS, 'item': OBJECTS + FOODS + [x for x in p['object'] + p['food'] if x not in OBJECTS + FOODS],
            'number': NUMBER_WORDS}


def vocab(key):
    if key == 'echo':
        return usable_items()
    if key == 'echoValues':
        return values()
    raise KeyError(key)


if __name__ == '__main__':
    import collections
    its = all_items()
    for it in its[60:72]:
        print(it['id'], it['template'], it['text'])
    print(len(its), 'messages; details per message:', collections.Counter(len(it['facts']) for it in its[60:]))
    c = collections.Counter((f['slot'], f['value']) for it in its for f in it['facts'])
    per = collections.defaultdict(list)
    for (sl, v), n in c.items():
        per[sl].append(n)
    print({sl: (min(v), max(v), len(v)) for sl, v in per.items()})
    print('problems:', check() or 'none')
