"""Everyday phrases for Far (training): the kind of thing someone says across a room. Each has two keywords
from the closed noun set (so phonetic-neighbour foils exist); the carrier words avoid the other nouns.
Original. Items far-001..040 (1.0) keep their texts and nouns; 1.1 (plan D4) adds far-041..170 from 30 more
carriers, nouns assigned least-used-first (every noun about twice in all), never two rhymes or a repeated pair
in one phrase, keywords at varied positions."""
import random

import content_words as CW

TEMPLATES = [
    'Could you pass me the {a} and the {b}?',
    'I left the {a} right next to the {b}.',
    'Have you seen the {a} or the {b} anywhere?',
    'Please put the {a} back behind the {b}.',
    'We still need a new {a} and a new {b}.',
    'Bring the {a} over here, and the {b} too.',
    'Do not forget the {a} and the {b} tomorrow.',
    'The {a} is somewhere under the {b}.',
]
N_ITEMS = 40          # 1.0 items (unchanged)
N_NEW = 130           # 1.1 items (plan D4: Far >= 150 sentences after the recogniser check)

# 1.1 carriers: "the" before every noun (mass nouns such as rice or sand read naturally), no closed-set noun and no
# Lab matrix word among the carrier words (check() enforces both)
NEW_TEMPLATES = [
    'Put the {a} on top of the {b}, please.',
    'I think the {a} fell behind the {b}.',
    'Where did you hide the {a} and the {b}?',
    'Is the {a} still next to the {b}?',
    'Grab the {a}, then go and find the {b}.',
    'Leave the {a} by the {b} for now.',
    'Did someone move the {a} away from the {b}?',
    'Take the {a} outside and bring back the {b}.',
    'Look, the {a} is right there, beside the {b}!',
    'I found the {a} hiding behind the {b}.',
    'Keep the {a} away from the {b}.',
    'Hold the {a} while I look for the {b}.',
    'First the {a}, and after that the {b}.',
    'Is that the {a} or the {b} over there?',
    'My {a} is broken, and so is my {b}.',
    'Put the {a} and the {b} on the shopping list.',
    'Please carry the {a} and the {b} upstairs.',
    'The kids keep asking about the {a} and the {b}.',
    'Pick up the {a} before you trip over the {b}.',
    'Throw the {a} over to me, then the {b}.',
    'Watch out for the {a} near the {b}!',
    'I swapped my {a} for her {b}.',
    'The {a} goes on the left and the {b} goes on the right.',
    'Show me the {a}, then show me the {b}.',
    'We lost the {a} somewhere near the {b}.',
    'Sorry, I forgot to bring the {a} and the {b}.',
    'Make sure the {a} stays close to the {b}.',
    'Turn around, the {a} is just behind the {b}.',
    'Did you remember the {a} and the {b}?',
    'Mind the {a}, it is right by the {b}.',
]


def items():
    from common import norm_words
    rng = random.Random('earshot-far-phrases')
    nouns = CW.NOUNS[:]
    rng.shuffle(nouns)
    out = []
    for i in range(N_ITEMS):
        a, b = nouns[2 * i], nouns[2 * i + 1]
        if CW_FAMILY.get(a) == CW_FAMILY.get(b):      # never two rhymes in one phrase
            b = nouns[(2 * i + 41) % len(nouns)]
        text = TEMPLATES[i % len(TEMPLATES)].format(a=a, b=b)
        w = norm_words(text)
        out.append({'id': f'far-{i + 1:03d}', 'text': text, 'words': w, 'keys': [w.index(a), len(w) - 1 - w[::-1].index(b)]})
    return out + new_items(out)


def new_items(old):
    """far-041..: least-used nouns first (counting the 1.0 items), a pair never repeated, never one rhyme family."""
    from common import norm_words
    rng = random.Random('earshot-far-phrases-1.1')
    use = {n: 0 for n in CW.NOUNS}
    pairs = set()
    for it in old:
        a, b = (it['words'][k] for k in it['keys'])
        use[a] += 1
        use[b] += 1
        pairs.add(frozenset((a, b)))
    out = []
    order = list(range(len(NEW_TEMPLATES)))
    for j in range(N_NEW):
        if j % len(order) == 0:
            rng.shuffle(order)
        tpl = NEW_TEMPLATES[order[j % len(order)]]
        def pick(exclude):
            cand = [n for n in CW.NOUNS if n not in exclude]
            lo = min(use[n] for n in cand)
            return rng.choice(sorted(n for n in cand if use[n] == lo))
        a = pick(set())
        bad = {a} | {n for n in CW.NOUNS if CW_FAMILY.get(n) == CW_FAMILY.get(a)} | \
              {n for n in CW.NOUNS if frozenset((a, n)) in pairs}
        b = pick(bad)
        use[a] += 1
        use[b] += 1
        pairs.add(frozenset((a, b)))
        text = tpl.format(a=a, b=b)
        w = norm_words(text)
        out.append({'id': f'far-{len(old) + j + 1:03d}', 'text': text, 'words': w,
                    'keys': [w.index(a), len(w) - 1 - w[::-1].index(b)]})
    return out


def check():
    """Carrier words contain no closed-set noun (or a homophone of one) and no Lab matrix word."""
    import content_probe
    import lexicon
    from common import norm_words
    mx = {w for k, v in content_probe.vocab('matrix').items() if k != 'slots' for w in v}
    probs = []
    for tpl in NEW_TEMPLATES:
        for w in norm_words(tpl.replace('{a}', '').replace('{b}', '')):
            if w in mx:
                probs.append(f'matrix word in a Far carrier: {w} ({tpl})')
            if any(lexicon.same_word(w, n) for n in CW.NOUNS):
                probs.append(f'closed-set noun in a Far carrier: {w} ({tpl})')
    return probs


CW_FAMILY = {w: f for f, ws in CW.RHYMES.items() for w in ws}


def vocab(key):
    if key == 'phrases':
        return items()
    raise KeyError(key)


if __name__ == '__main__':
    import collections
    its = items()
    for it in its[38:46]:
        print(it['id'], it['text'], it['keys'], [it['words'][k] for k in it['keys']])
    c = collections.Counter(it['words'][k] for it in its for k in it['keys'])
    print(len(its), 'items; noun use min/max', min(c.values()), max(c.values()), '; problems:', check() or 'none')
