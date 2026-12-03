#!/usr/bin/env python3
"""Writes tests/unit/core-save101.json: a save and a backup made by Earshot 1.0.1 itself, for the store v2 tests
(tests/unit/core.v2.test.mjs: a 1.0.1 save loads in 1.1 without loss).

The 1.0.1 single file is taken from the release commit (git show beec573:earshot.html, into tests/out/, which git
ignores), opened from file:// in Chromium, and a simulated player (never a real person's save) plays a short session:
Crowd, Far and Repair, a few trials each, some right and some wrong. Then the script reads Earshot's own
localStorage records (no playtest or session keys) and the backup the app exports.

    tools/with-browser.sh python3 tests/e2e/make_save101.py
"""
import json
import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from harness import ROOT, OUT, browser_lock, launch, new_tab, preset, wait_ready, close_sheets, wait_state  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

RELEASE = 'beec573'
KEYS = ['profile', 'learner', 'log', 'trials', 'lab', 'game', 'diary', 'missions']
PROFILE = {'v': 1, 'createdAt': 1796000000000, 'nickname': 'sim-player-101', 'welcomeSeen': 1,
           'settings': {'theme': 'system', 'mode': 'edge', 'sessionMin': 15, 'headphones': False},
           'tutorials': {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'demo']}}
SETS = [{'exId': 'crowd', 'trials': 5}, {'exId': 'far', 'trials': 4}, {'exId': 'repair', 'trials': 4}]


def main():
    rel = OUT / 'rel101'
    rel.mkdir(parents=True, exist_ok=True)
    html = subprocess.run(['git', 'show', RELEASE + ':earshot.html'], cwd=str(ROOT), capture_output=True, check=True).stdout
    (rel / 'earshot.html').write_bytes(html)
    with browser_lock(), sync_playwright() as pw:
        b = launch(pw)
        tab = new_tab(b, viewport=(390, 844), init=preset({'profile': PROFILE}), real=True)
        pg = tab.page
        pg.goto((rel / 'earshot.html').as_uri(), timeout=120000)
        wait_ready(pg, 90000)
        close_sheets(pg)
        assert pg.evaluate('ES.VERSION') == '1.0.1', 'not the 1.0.1 build'
        # the app writes its own profile record (the preset above is only a partial record)
        pg.evaluate("() => ES.core.store.update('profile', (p) => { p.settings.theme = 'dark'; })")
        pg.evaluate('(sets) => { ES.ui.session.start({ sets: sets }); }', SETS)
        k = 0
        for si, s in enumerate(SETS):
            for i in range(s['trials']):
                wait_state(pg, 'answer', 60000)
                slots = pg.evaluate("""() => ES.ui.trialView.current.trial.question.slots.map(s => ({ a: String(s.answer),
                  o: s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)) }))""")
                right = (k % 3) != 1
                for j, sl in enumerate(slots):
                    idx = sl['o'].index(sl['a']) if right else next(x for x, o in enumerate(sl['o']) if o != sl['a'])
                    pg.locator(f'.answer-slot[data-slot="{j}"] .key[data-opt="{idx}"]').click()
                k += 1
                wait_state(pg, 'feedback', 10000)
                pg.wait_for_timeout(300)
                if pg.evaluate("() => ES.core.router.current().name") == 'play' and pg.locator('[data-next]').count():
                    try:
                        pg.locator('[data-next]').click(timeout=3000)
                    except Exception:
                        pass
            pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=30000)
            pg.locator('[data-next-set]').click()
        pg.wait_for_function("() => ES.core.router.current().name === 'results' && ES.ui.session.state().done", timeout=30000)
        storage = pg.evaluate('(keys) => Object.fromEntries(keys.map(k => ["earshot.v1." + k, localStorage.getItem("earshot.v1." + k)]).filter(e => e[1] !== null))', KEYS)
        backup = pg.evaluate('() => ES.core.store.exportAll()')
        mine, other = tab.split()
        b.close()
    out = {'about': 'A 1.0.1 save: the records Earshot 1.0.1 (single file of the release commit ' + RELEASE + ') wrote for a simulated player '
                    'after one short session (Crowd 5, Far 4, Repair 4 trials), and the backup it exported. Made by tests/e2e/make_save101.py.',
           'version': '1.0.1', 'storage': storage, 'backup': backup}
    dest = ROOT / 'tests' / 'unit' / 'core-save101.json'
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    print('wrote', dest.relative_to(ROOT), {k: len(v) for k, v in storage.items()}, 'errors:', mine[:3], other[:3])


if __name__ == '__main__':
    main()
