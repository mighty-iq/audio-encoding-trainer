#!/usr/bin/env python3
"""The player guide's 1.2 figures, from SIMULATED players only.

    TZ=UTC node docs/guide/player11.mjs --root DIR --out PLAYER.json
    tools/with-browser.sh python3 docs/guide/shots12.py --root DIR --player PLAYER.json [--only surprise,optin]

Run in a worktree DIR of the commit the guide documents, like docs/guide/shots11.py, whose page setup this script
reuses (the single file in tests/out/guide, 390 x 844 CSS px at 2x, light theme, UTC, en-GB, the simulated 1.1
player of player11.mjs, the browser clock at 18:00 UTC on the day after its last set). The player's profile is given
the surprise settings a player has after the opt-in (Full, every kind on, both families open, no call sign), and the
Crowd ladder is set to its third step for the figure (a simulated record, as tests/e2e/shell_evlayout.py does).
Figures:
- surprise: a Crowd set planned by the app's own flow with a surprise on every trial after the first two; the first
  trial that carries one is answered partly right (the word right, the number wrong) and the feedback, with the
  timeline, its caption and the tip, is the picture (cropped to the trial body).
- optin: the opt-in's fourth step (Your settings: strength, kinds, Change), as a first visit shows it.
figures.json records what each picture shows, so captions can be checked against it. MIT licence."""
import os
os.environ['TZ'] = 'UTC'   # the container keeps a private time zone: no figure may show its clock
import json
import pathlib
import sys

ROOT = pathlib.Path(sys.argv[sys.argv.index('--root') + 1]).resolve() if '--root' in sys.argv else pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'tests' / 'e2e'))
sys.path.insert(0, str(ROOT / 'docs' / 'guide'))
from playwright.sync_api import sync_playwright  # noqa: E402

import harness as H  # noqa: E402
import shots as S  # noqa: E402
import shots11 as G  # noqa: E402   (its new_page installs the player's clock; S.new_page is replaced by it)

RUNG = 3
SURPRISE = {'mode': 'full', 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': '', 'kinds': {}, 'stops': []}
SETUP = """([rung]) => {
  const day = new Date().toDateString();
  ES.core.store.update('profile', (r) => { r.settings.surprise.unlocked = { crowd: day, far: day }; r.settings.waitNext = true; });
  const rec = { r: rung, since: Date.now(), d: '', at: Date.now(), n: 0, h: [], last: [], k: {}, pv: 2 };
  ES.core.store.update('learner', (r) => { r.ev = Object.assign({}, r.ev, { crowd: rec }); });
  const lr = ES.engine.learner; if (lr && lr.state) { lr.state.ev = Object.assign({}, lr.state.ev, { crowd: JSON.parse(JSON.stringify(rec)) }); }
  ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: 8 }] }; };
  ES.ui.sound.unlock();
  ES.ui.session.start();
}"""
FORCE = """() => { const s = ES.ui.session.currentSet(); if (!s || !s.sc || !s.sc.set.ev) return false;
  for (let i = s.results.length + 1; i < s.n; i++) s.sc.set.ev.at[i] = 1; return true; }"""
EV_NOW = "() => { const t = ES.ui.trialView.current && ES.ui.trialView.current.trial; return !!(t && t.meta && t.meta.ev && t.meta.ev.list && t.meta.ev.list.length); }"
CLIP_ANSWER = """() => { const top = document.querySelector('.answer-box'), ex = document.querySelector('.answer-extras');
  const t = top.getBoundingClientRect().top + scrollY - 8, bt = (ex || top).getBoundingClientRect().bottom + scrollY + 10;
  return { x: 0, y: Math.max(0, t), width: innerWidth, height: bt - t }; }"""
CLIP_FEEDBACK = """() => { const rows = Array.from(document.querySelectorAll('.answer-slot')); const last = rows[rows.length - 1];
  const bt = (last ? last.getBoundingClientRect().bottom : innerHeight / 2) + scrollY + 12;
  return { x: 0, y: 0, width: innerWidth, height: bt }; }"""
EV_INFO = """() => { const t = ES.ui.trialView.current.trial, m = t.meta || {};
  return { rung: m.ev && m.ev.rung, list: m.ev && m.ev.list, tags: m.tags || null, callSign: m.callSign || null, dials: t.setting && t.setting.dials,
    title: t.picture && t.picture.title || null, prompt: t.question && t.question.prompt }; }"""


def slots(p):
    return p.evaluate("""() => ES.ui.trialView.current.trial.question.slots.map(s => ({ answer: String(s.answer),
      options: s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)) }))""")


def answer(p, pattern):
    """pattern per slot: 'R' right, 'W' a wrong option."""
    for si, s in enumerate(slots(p)):
        right = pattern[si] == 'R' if si < len(pattern) else True
        idx = s['options'].index(s['answer']) if right else next(i for i, o in enumerate(s['options']) if o != s['answer'])
        p.locator(f'.answer-slot[data-slot="{si}"] .key[data-opt="{idx}"]').click()


def shoot_surprise(b, recs, info):
    tab = G.new_page(b, recs)
    p = tab.page
    p.evaluate(SETUP, [RUNG])
    p.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=20000)
    H.wait_state(p, ['answer'], 90000)
    if not p.evaluate(FORCE):
        raise SystemExit('surprise: the set has no surprise plan')
    for k in range(6):
        if k:
            H.wait_state(p, ['answer', 'error'], 90000)
        H.wait_open(p)
        if p.evaluate(EV_NOW):
            break
        answer(p, 'RR')
        H.wait_state(p, ['feedback'], 15000)
        p.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=40000)
        p.click('[data-next]')
    else:
        raise SystemExit('surprise: no trial with a surprise in six')
    ev = p.evaluate(EV_INFO)
    S.settle(p)
    answer_text = p.evaluate("() => (document.querySelector('.trial-body') || {}).innerText || ''")
    clip = p.evaluate(CLIP_ANSWER)
    S.save(p, 'surprise-answer', clip=clip, meta={'screen': 'play', 'state': 'answer', 'ev': ev, 'text': answer_text[:600], 'crop': 'the answer keys and the extra keys'}, info=info)
    answer(p, 'RW')
    H.wait_state(p, ['feedback'], 15000)
    p.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=40000)
    p.wait_for_timeout(500)
    S.settle(p)
    text = p.evaluate("() => (document.querySelector('.trial-body') || {}).innerText || ''")
    cap = p.evaluate("() => (document.querySelector('[data-ev-cap]') || {}).textContent || ''")
    clip = p.evaluate(CLIP_FEEDBACK)
    S.save(p, 'surprise', clip=clip, meta={'screen': 'play', 'state': 'feedback', 'ev': p.evaluate(EV_INFO), 'caption': cap, 'text': text[:700], 'crop': 'from the top to the last answer row'}, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def shoot_optin(b, recs, info):
    r2 = json.loads(json.dumps(recs))
    r2['profile']['settings'].pop('surprise', None)
    tab = G.new_page(b, r2)
    p = tab.page
    p.evaluate("() => ES.core.router.go('surprises', { step: 'set' })")
    p.wait_for_selector('[data-surprise-screen="set"]', timeout=20000)
    p.wait_for_timeout(500)
    H.close_sheets(p)
    S.settle(p)
    p.evaluate("() => window.scrollTo(0, 0)")
    text = p.evaluate("() => (document.querySelector('[data-surprise-screen]') || {}).innerText || ''")
    S.save(p, 'optin', meta={'screen': 'surprises', 'step': 'set', 'text': text[:700]}, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def main():
    if '--player' not in sys.argv:
        sys.exit('--player FILE is required (TZ=UTC node docs/guide/player11.mjs --root DIR --out FILE)')
    only = set(sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
    want = lambda n: only is None or n in only  # noqa: E731
    S.build()
    recs = G.player_records(sys.argv[sys.argv.index('--player') + 1])
    recs['profile']['settings']['surprise'] = dict(SURPRISE)
    info_path = S.FIG / 'figures.json'
    info = json.loads(info_path.read_text()) if info_path.exists() else {}
    errors = []
    with H.browser_lock(), sync_playwright() as pw:
        b = H.launch(pw)
        if want('surprise'):
            errors += shoot_surprise(b, recs, info)
        if want('optin'):
            errors += shoot_optin(b, recs, info)
        b.close()
    S.FIG.mkdir(parents=True, exist_ok=True)
    info_path.write_text(json.dumps(info, indent=1, sort_keys=True, ensure_ascii=False) + '\n')
    for e in errors:
        print('page error:', (e.get('text') or '')[:200])
    return 0


if __name__ == '__main__':
    sys.exit(main())
