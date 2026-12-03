"""Weekly Two-voices sentences for the Lab (plan 1.1 E2/E5; proc twovoices-2 in js/lab/probes-11.js): original short
everyday sentences (5-8 words, about 1.5-3.5 s), each said by ONE held-out voice, so a sentence heard once as a target
never comes back in another voice. Written for this app (CC BY-SA 4.0 with the other texts): no CREMA-D text, no
training text, no Lab matrix word, no name. Every sentence has at least three keywords and at least two keywords that
no other sentence uses (the Lab labels each option by its longest keyword unique in the week's set).
vocab.twovoicesWeekly = [{id (clip id), text, words, keys, voice, probe: true}] (the shape of vocab.openProbe).
Voices: held-out Piper LibriTTS speakers (never in training; none is a LibriVox reader of our data), four per sex,
clear in the voice scan, spread over F0; render_twovoices.py assigns the sentences in rotation.
"""
# held-out Piper LibriTTS speakers (scan_piper.py's scan: recognised exactly, normal pace; not in training and not a
# LibriVox reader of our data), four per sex spread over F0; the first voice of each sex starts the rotation
VOICES = {
    'p7384': {'sex': 'f', 'f0': 181.8}, 'p3379': {'sex': 'f', 'f0': 190.5}, 'p7434': {'sex': 'f', 'f0': 195.1},
    'p5622': {'sex': 'f', 'f0': 210.5},
    'p249': {'sex': 'm', 'f0': 94.7}, 'p7909': {'sex': 'm', 'f0': 102.6}, 'p8225': {'sex': 'm', 'f0': 111.9},
    'p2787': {'sex': 'm', 'f0': 122.1},
}

SENTENCES = [
    'Please leave the parcel by the back gate.',
    'The library closes early on public holidays.',
    'My sister bought a red bicycle yesterday.',
    'The vending machine kept all my change.',
    'The garden is dry after a week of sun.',
    'Turn left at the bakery and keep going.',
    'The meeting is on the second floor today.',
    'I lost my umbrella on the train.',
    'Our neighbours are painting their fence blue.',
    'The soup tastes better with fresh pepper.',
    'She forgot her passport at the hotel.',
    'The children are building a castle of sand.',
    'Can you hold the door for a moment?',
    'The cinema is showing an old western tonight.',
    'My phone battery ran flat during the call.',
    'He always orders tea with lemon.',
    'The roads are icy near the river.',
    'I parked the car behind the supermarket.',
    'The concert starts after a short delay.',
    'We painted the kitchen a pale yellow.',
    'The dog barked at the postman all morning.',
    'There is a crack in the bathroom mirror.',
    'They planted tulips along the path.',
    'Please switch off the oven at six.',
    'The bus driver waved as we crossed.',
    'My grandmother knits scarves every winter.',
    'The printer jammed halfway through my report.',
    'The museum sells excellent carrot cake.',
    'A storm knocked down the old oak tree.',
    'Remember to water the plants on Friday.',
    'The baker opens the shop before dawn.',
    'Our flight was cancelled because of fog.',
    'The office lift is out of order again.',
    'I found a wallet on the pavement.',
    'The football pitch is covered in snow.',
    'She plays the violin in an orchestra.',
    'The baby finally fell asleep after lunch.',
    'We should borrow more chairs for the party.',
    'The fridge is making a strange noise.',
    'He fixed the leaking tap in the kitchen.',
    'The picnic was ruined by wasps.',
    'My uncle grows tomatoes in a greenhouse.',
    'The ferry leaves the harbour every hour.',
    'Keep your ticket until the end of the journey.',
    'The candles smell of vanilla and pine.',
    'The farmer sold eggs at the market.',
    'The heating comes on at seven.',
    'I spilled coffee all over my notes.',
    'The bridge is closed for repairs this weekend.',
    'Our teacher loves telling jokes about history.',
    'The cat sleeps on the windowsill all day.',
    'Pack a torch in case the power fails.',
    'The restaurant was fully booked on Saturday.',
    'A pigeon landed on the balcony railing.',
    'The paint on the gate is peeling.',
    'We watched the fireworks from the hill.',
    'These shoes are too tight to wear.',
    'Grandad still writes letters by hand.',
    'The traffic lights are broken at the junction.',
    'My brother collects stamps from every country.',
    'The pool is closed for cleaning today.',
    'The pizza arrived cold and late.',
    'Someone left a scarf on the bench.',
    'The choir rehearses in the church hall.',
    'I locked my keys inside the car.',
    'The kids made pancakes for breakfast.',
    'A fox was digging in the vegetable patch.',
    'The clock in the hallway runs slow.',
    'Our holiday cottage had a thatched roof.',
    'The waiter brought the wrong dessert.',
    'The mountain trail was steep and rocky.',
    'She ironed the curtains before the guests arrived.',
    'The doctor told me to rest for a week.',
    'My laptop screen flickers in the cold.',
    'The ducks followed us along the canal.',
    'The bakery sold out of bread by noon.',
    'He sketched a portrait of his dog.',
    'The parade went past our street at ten.',
    'The tent leaked during the thunderstorm.',
    'I will collect the parcel from the post office.',
    'The strawberries in the garden are ripe.',
    'A ladder is leaning against the shed.',
    'The library has a quiet reading room.',
    'Our train stopped in a tunnel for ages.',
    'The kettle whistles when the water boils.',
    'My jumper got caught in the car door.',
    'The bees are busy in the lavender.',
    'We hung lanterns in the apple tree.',
    'The shop assistant packed the vase carefully.',
    'The puppy chewed a hole in my sock.',
    'Sleet is forecast for the weekend.',
    'The guitar is missing two strings.',
    'My neighbour mows the lawn every Sunday.',
    'The sailing boat drifted towards the rocks.',
    'The jam jar was impossible to open.',
    'A spider built a web across the window.',
    'The firefighters rescued a kitten from the roof.',
    'The hotel breakfast ends at half past nine.',
    'Our dentist works in a bigger building now.',
    'The orange juice was too sour for me.',
]

FUNCTION = set('''a an the and or but if so of to in on at by for with from as is are was were be been am do does
did have has had i you he she it we they me him her us them my your his its our their this that these those there
here not no than then too very can could will would shall should may might must just into onto over under up down
out off about after before when while where who what which how all some any each every own same such only also again
against along across behind during until through towards past is'''.split())


def _matrix():
    import content_probe
    return {w for k, v in content_probe.vocab('matrix').items() if k != 'slots' for w in v}


def items():
    from common import norm_words
    out = []
    for i, t in enumerate(SENTENCES):
        words = norm_words(t)
        keys = [k for k, w in enumerate(words) if w not in FUNCTION and len(w) >= 3 and "'" not in w]
        out.append({'id': f'tvw-{i + 1:03d}', 'text': t, 'words': words, 'keys': keys})
    return out


def check(training_texts=()):
    """Problems: length, keywords, unique keywords, matrix words, CREMA-D or training texts, names, digits."""
    import collections
    import re

    import content_cast as CC
    import content_conversation as CV
    import content_probe as CP
    import content_words as CW
    import lexicon
    from common import norm_words
    mx = _matrix()
    names = {n.lower() for n in CW.NAMES} | {n.lower() for n in CC.FEMALE + CC.MALE}
    crema = {' '.join(norm_words(it['text'])) for it in CP.vocab('twovoices')}
    convo = {' '.join(t['words']) for c in CV.items() for t in c['turns']}
    train = {' '.join(norm_words(t)) for t in training_texts}
    its = items()
    count = collections.Counter(it['words'][k] for it in its for k in it['keys'])
    errs = []
    seen = set()
    for it in its:
        s = ' '.join(it['words'])
        if s in seen or s in crema or s in convo or s in train:
            errs.append(f"{it['id']}: repeats another text")
        seen.add(s)
        if not 5 <= len(it['words']) <= 9:
            errs.append(f"{it['id']}: {len(it['words'])} words")
        if re.search(r'\d', it['text']):
            errs.append(f"{it['id']}: digits")
        if len(it['keys']) < 3:
            errs.append(f"{it['id']}: {len(it['keys'])} keywords")
        uniq = [it['words'][k] for k in it['keys'] if count[it['words'][k]] == 1]
        if len(uniq) < 2:
            errs.append(f"{it['id']}: only {len(uniq)} keywords unique in the pool")
        for w in it['words']:
            if w in mx:
                errs.append(f"{it['id']}: Lab matrix word {w}")
            if w in names:
                errs.append(f"{it['id']}: name {w}")
            if "'" not in w and not lexicon.known(w) and w not in ('windowsill',):
                errs.append(f"{it['id']}: {w} not in CMUdict")
    return errs


if __name__ == '__main__':
    import sys
    sys.path.insert(0, __import__('os').path.dirname(__file__))
    print(len(items()), 'sentences')
    for e in check():
        print(e)
