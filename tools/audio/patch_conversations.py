"""Rebuild only the `conversations` entry of data/vocab.js (plan 1.1 D7; ruling R17) without the full pipeline.

It loads data/vocab.js and the committed manifest (data/manifest.js), rebuilds `conversations` with the function the
registry uses (vocab11.conversations: the content in content_conversation.py, the voicing in the 'convs' database and
each turn's clip in the manifest), replaces that one key and writes the file back with the registry's own
serialisation (common.write_js), so a full registry run gives the same value byte for byte. Every other key is kept
as it is. It refuses to write when a turn's words differ from its clip's words (the re-texted turns are rendered but
not yet published into data/): run it after the stimuli owner has published the clips.

Usage (from the repository root):
  python3 -I tools/audio/patch_conversations.py            write data/vocab.js
  python3 -I tools/audio/patch_conversations.py --check    exit 1 when data/vocab.js differs from the rebuilt value
"""
import json
import sys

sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import REPO, write_js  # noqa: E402

PREFIX = 'window.ES = window.ES || {}; ES.data = ES.data || {}; ES.data.vocab'


def read_js(path):
    """The object of a generated data file (`// header` line, then `<prefix> = {json};`)."""
    line = path.read_text().split('\n', 2)[1]
    i = line.index('= {', line.rindex('||', 0, 200))
    return json.loads(line[i + 2:].rstrip().rstrip(';'))


def rebuilt(voc, man):
    """vocab.conversations as the registry builds it, and the turns whose words differ from their clip's words."""
    import vocab11
    convs = vocab11.conversations(man)
    clips = man['clips']
    bad = [f"{c['id']} turn {i}: {t['clip']}" for c in convs for i, t in enumerate(c['turns'])
           if clips[t['clip']]['words'] != t['words']]
    return convs, bad


def main(args):
    path, mpath = REPO / 'data' / 'vocab.js', REPO / 'data' / 'manifest.js'
    voc, man = read_js(path), read_js(mpath)
    convs, bad = rebuilt(voc, man)
    if bad:
        print(f'{len(bad)} turns differ from their clips (publish the rendered clips first), e.g. {bad[:3]}')
        return 2
    import content_conversation as CC
    missing = sorted({c['id'] for c in CC.items()} - {c['id'] for c in convs})
    if missing:
        # an exchange whose voicing failed is left out by the registry too; one whose clips are not yet published is not
        print(f'{len(missing)} exchanges have no shipped voicing: {missing[:8]}' +
              ('' if '--allow-missing' in args else ' (write anyway with --allow-missing)'))
        if '--allow-missing' not in args and '--check' not in args:
            return 2
    same = json.dumps(voc.get('conversations'), ensure_ascii=True) == json.dumps(convs, ensure_ascii=True)
    if '--check' in args:
        print('data/vocab.js conversations', 'current' if same else 'differ from the content')
        return 0 if same else 1
    if 'conversations' not in voc:
        print('data/vocab.js has no conversations key (run the registry)')
        return 2
    voc['conversations'] = convs          # same key, same position: the other keys keep their bytes
    write_js(path, PREFIX, voc)
    print(f"data/vocab.js: {len(convs)} conversations, {sum(len(c['questions']) for c in convs)} questions"
          + (' (unchanged)' if same else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
