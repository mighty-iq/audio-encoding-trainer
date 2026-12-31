#!/usr/bin/env python3
"""Writes tests/unit/core-save120.json and core-save121.json: a save and a backup made by Earshot 1.2.0 and by 1.2.1
themselves, for the store v4 tests (tests/unit/core.v4.test.mjs; CONTRACTS-v1.3 §4, K24).

Each single file is taken from its release commit (git show <commit>:earshot.html, into tests/out/, which git
ignores), opened from file:// in Chromium, and a simulated player (never a real person's save) plays a short session:
Crowd, Far and Repair, a few trials each, and a short Conversation, some right and some wrong (typed rounds are typed). Then the script reads
Earshot's own localStorage records (no playtest or session keys) and the backup the app exports.

    tools/with-browser.sh python3 tests/e2e/make_save12x.py
"""
import json
import subprocess
import sys

from harness import ROOT, OUT, browser_lock, launch, new_tab, preset, wait_ready, close_sheets, wait_state, wait_open  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

RELEASES = {'1.2.0': 'fa74bc2', '1.2.1': 'f309c03'}
KEYS = ['profile', 'learner', 'log', 'trials', 'lab', 'game', 'diary', 'missions']
PROFILE = {'v': 1, 'createdAt': 1796500000000, 'nickname': 'sim-player-12x', 'welcomeSeen': 1,
           'settings': {'theme': 'system', 'mode': 'edge', 'sessionMin': 15, 'headphones': False},
           'tutorials': {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}}
SETS = [{'exId': 'crowd', 'trials': 5}, {'exId': 'far', 'trials': 4}, {'exId': 'repair', 'trials': 4}, {'exId': 'conversation', 'trials': 3}]
SLOTS = """() => { const t = ES.ui.trialView.current.trial;
  return { mode: (t.question && t.question.mode) || 'tap', slots: t.question.slots.map(s => ({ a: String(s.answer),
    o: (s.options || []).map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)) })) }; }"""


def answer(pg, right):
    wait_open(pg)
    q = pg.evaluate(SLOTS)
    if q['mode'] == 'type' and pg.locator('.answer-slot input').count():
        boxes = pg.locator('.answer-slot input')
        for j, sl in enumerate(q['slots']):
            boxes.nth(j).fill(sl['a'] if right else 'zzz')
        pg.keyboard.press('Enter')
        return
    for j, sl in enumerate(q['slots']):
        idx = sl['o'].index(sl['a']) if right else next(x for x, o in enumerate(sl['o']) if o != sl['a'])
        pg.locator(f'.answer-slot[data-slot="{j}"] .key[data-opt="{idx}"]').click()


def make(version):
    RELEASE, tag = RELEASES[version], version.replace('.', '')
    rel = OUT / ('rel' + tag)
    rel.mkdir(parents=True, exist_ok=True)
    html = subprocess.run(['git', 'show', RELEASE + ':earshot.html'], cwd=str(ROOT), capture_output=True, check=True).stdout
    (rel / 'earshot.html').write_bytes(html)
    with browser_lock(), sync_playwright() as pw:
        b = launch(pw)
        tab = new_tab(b, viewport=(390, 844), init=preset({'profile': PROFILE}), real=True)
        pg = tab.page
        pg.goto((rel / 'earshot.html').as_uri(), timeout=180000)
        wait_ready(pg, 120000)
        close_sheets(pg)
        assert pg.evaluate('ES.VERSION') == version, 'not the ' + version + ' build'
        # the app writes its own profile record (the preset above is only a partial record)
        pg.evaluate("() => ES.core.store.update('profile', (p) => { p.settings.theme = 'dark'; p.settings.answerTap = true; })")
        pg.evaluate('(sets) => { ES.ui.session.start({ sets: sets }); }', SETS)
        k = 0
        for s in SETS:
            for _ in range(s['trials']):
                wait_state(pg, 'answer', 90000)
                answer(pg, (k % 3) != 1)
                k += 1
                wait_state(pg, 'feedback', 15000)
                pg.wait_for_timeout(300)
                if pg.evaluate("() => ES.core.router.current().name") == 'play' and pg.locator('[data-next]').count():
                    try:
                        pg.locator('[data-next]').click(timeout=3000)
                    except Exception:
                        pass
            pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=60000)
            close_sheets(pg)
            pg.locator('[data-next-set]').click()
        pg.wait_for_function("() => ES.core.router.current().name === 'results' && ES.ui.session.state().done", timeout=60000)
        pg.wait_for_timeout(500)
        storage = pg.evaluate('(keys) => Object.fromEntries(keys.map(k => ["earshot.v1." + k, localStorage.getItem("earshot.v1." + k)]).filter(e => e[1] !== null))', KEYS)
        backup = pg.evaluate('() => ES.core.store.exportAll()')
        mine, other = tab.split()
        b.close()
    out = {'about': 'A ' + version + ' save: the records Earshot ' + version + ' (single file of the release commit ' + RELEASE + ') wrote for a simulated player '
                    'after one short session (Crowd 5, Far 4, Repair 4, Conversation 3 trials), and the backup it exported. Made by tests/e2e/make_save12x.py.',
           'version': version, 'storage': storage, 'backup': backup}
    dest = ROOT / 'tests' / 'unit' / ('core-save' + tag + '.json')
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    print('wrote', dest.relative_to(ROOT), {k: len(v) for k, v in storage.items()}, 'errors:', mine[:3], other[:3])


def main():
    for version in sys.argv[1:] or list(RELEASES):
        make(version)


if __name__ == '__main__':
    sys.exit(main())
