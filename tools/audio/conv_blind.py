"""R17 amended (CONTRACTS-v1.1 §7) for the 1.2 exchanges: the isolated blind readers' set of every NEW question.

A scored Conversation trial shows one content question with the answer and its three written wrong options in random
order (js/engine/items/conversation-pick.js gistSlot: NOPT 4, written options only), so the set is built from the
content itself: every question of the exchanges written for 1.2 (conv-070 on, content_conversation12.py; all PENDING
until the verdict). Sheets keep a reader from seeing two questions of one exchange: sheet k holds the k-th question of
each exchange, in a seeded random order, with fresh ids that do not tell which questions share an exchange.
Output (outside the repository): <dir>/sheet-<k>.json ({note, items: [{id, question, options}]}) and <dir>/key.json
({id: {question, answer, sheet}}). After the readers (2026-12-11): content_conversation12.PRACTICE holds the questions
that both fresh reader sets got right (retired to practice), and the others are scored.
--scored: the final check (R17 amended): only the scored questions (not practice) of those exchanges, sheet k holding
the k-th scored question of each exchange, shuffled with a seed of its own (--seed, default 'earshot-conv-blind-12-final')
so the new readers see a fresh order and fresh ids.
Usage: python3 -I tools/audio/conv_blind.py DIR [--scored] [--seed S]
"""
import json
import pathlib
import random
import sys

sys.path.insert(0, __import__('os').path.dirname(__file__))
import content_conversation as CC  # noqa: E402

FROM = 70
NOTE = 'Answer each question from its wording and options only; one option is right.'


def main(argv):
    o = pathlib.Path(argv[1])
    o.mkdir(parents=True, exist_ok=True)
    scored = '--scored' in argv
    seed = argv[argv.index('--seed') + 1] if '--seed' in argv else \
        ('earshot-conv-blind-12-final' if scored else 'earshot-conv-blind-12')
    rng = random.Random(seed)
    sheets = {}
    for c in CC.items():
        if int(c['id'][5:]) < FROM:
            continue
        qs = [q for q in c['questions'] if not (scored and q.get('practice'))]
        for k, q in enumerate(qs):
            sheets.setdefault(k + 1, []).append(q)
    key, n = {}, 0
    for k, qs in sorted(sheets.items()):
        rng.shuffle(qs)
        rows = []
        for q in qs:
            n += 1
            bid = f'n{n:03d}'
            opts = [q['answer']] + list(q['foils'][:3])
            rng.shuffle(opts)
            key[bid] = {'question': q['id'], 'answer': q['answer'], 'sheet': k}
            rows.append({'id': bid, 'question': q['q'], 'options': opts})
        (o / f'sheet-{k}.json').write_text(json.dumps({'note': NOTE, 'items': rows}, indent=1))
    (o / 'key.json').write_text(json.dumps(key, indent=1))
    print(f'{n} new {"scored " if scored else ""}questions in {len(sheets)} sheets '
          f'({", ".join(str(len(v)) for _, v in sorted(sheets.items()))}) under {o} (answers in key.json; seed {seed!r})')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
