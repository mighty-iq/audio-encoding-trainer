"""Shared lines for Voices (training; plan D4): every cast voice says the same few short everyday lines, so in a
"who is talking?" trial the words carry no clue to the talker. Original; no closed-set noun, name or Lab matrix
word. Clip ids <src>.<voice>.sentence.line-<n>, tags ['voices', 'line'], vocab.voicesLines lists the lines."""

LINES = [
    ('line-1', 'Could you say that again, please?'),
    ('line-2', "I'll be there in just a minute."),
    ('line-3', 'That sounds like a good plan to me.'),
    ('line-4', "Let's meet outside at about noon."),
]


def items():
    from common import norm_words
    return [{'id': i, 'text': t, 'words': norm_words(t)} for i, t in LINES]


def check():
    import content_probe
    import content_words as CW
    from common import norm_words
    mx = {w for k, v in content_probe.vocab('matrix').items() if k != 'slots' for w in v}
    bad = set(CW.NOUNS) | set(CW.NAMES) | mx
    return [f'{i}: {w}' for i, t in LINES for w in norm_words(t) if w in bad]


def vocab(key):
    if key == 'voicesLines':
        return items()
    raise KeyError(key)


if __name__ == '__main__':
    print(items(), 'problems:', check() or 'none')
