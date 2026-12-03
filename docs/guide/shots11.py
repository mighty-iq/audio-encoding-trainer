#!/usr/bin/env python3
"""Guide figures new or changed in 1.1, from SIMULATED players only: Home and the Progress screen (the Earshot level
and the skill meters), a Seek Trace board after a simulated finger traced it, a Conversation trial, and the top of
the Results screen.

    tools/with-browser.sh python3 docs/guide/shots11.py [--root DIR] [--only home,progress,trace,conversation,results]

It reuses tools/shots.py (the same single-file build, the same simulated long-term player and Lab history, the same
phone size, light theme, UTC clock and en-GB locale) and writes docs/guide/figures/<name>.png under DIR (default: the
repository this file sits in), merging docs/guide/figures/figures.json. Run it in a worktree of the commit the guide
documents (`git worktree add --detach DIR COMMIT`, copy this file in, then copy the PNGs back) so that a tree in the
middle of other builders' edits is never pictured.
- home, progress: the long-term player of tests/fixtures/game-longterm.js (a simulated learner) with the game's
  set-ends applied on two days, as tests/e2e/game_v11.py does, so its marks are confirmed; the first screen.
- results: as tools/shots.py's Results picture (a short Crowd set answered by script: right, right, partly right,
  right, wrong, right), cropped to the headline and the row of marks.
- trace (saved as seek.png): the Trace practice line skipped; one board traced by a simulated finger that weaves up to
  0.7 m around the hidden path (inside its 1.5-m band) and finishes; the reveal.
- conversation: a Conversation set (tutorial marked seen) at its first trial's answer screen.
The browser holds one of the machine-wide slots (run under tools/with-browser.sh). MIT licence."""
import os
os.environ['TZ'] = 'UTC'   # the container keeps a private time zone: no figure may show its clock
import json
import math
import pathlib
import sys
import time

ROOT = pathlib.Path(sys.argv[sys.argv.index('--root') + 1]).resolve() if '--root' in sys.argv else pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'tests' / 'e2e'))
from playwright.sync_api import sync_playwright  # noqa: E402

import harness as H  # noqa: E402
import shots as S  # noqa: E402   (tools/shots.py of ROOT: build, records, new_page, settle, save, trial_info)
import ex_b_common as C  # noqa: E402

# the game's set-ends for five exercises, as tests/e2e/game_v11.py SETTLE (a simulated player's sets)
SETTLE = """(dt) => { const G = ES.game, now = Date.now() + dt;
  ['crowd', 'far', 'strange', 'repair', 'echo'].forEach((ex, i) => {
    const d = (ES.engine.dials[ex] || [])[0];
    G.record.settle({ set: { ex, n: 20, correct: 15, ctxKey: ex, focus: d && d.id, foci: d ? { [d.id]: 20 } : {} }, index: 90 + i, results: [] }, { plan: {}, now });
  }); }"""
NEW_TRIALS = "() => { const L = ES.engine.learner; L.sync && L.sync(); Object.values(L.state.dials).forEach((r) => { r.n += 10; }); L.save(); }"
SKIP_PRACTICE = """() => { var T = ES.engine.items.seek.trace, L = ES.engine.learner; L.sync && L.sync(); var st = T.load(L); st.prac = 1; st.at = Date.now(); T.save(L, st); L.save(); }"""


def two_days(p):
    p.evaluate(SETTLE, 0)
    p.evaluate(NEW_TRIALS)
    p.evaluate(SETTLE, 86400000)


def shoot_home(b, recs, info):
    tab = S.new_page(b, recs)
    p = tab.page
    two_days(p)
    p.evaluate("() => ES.core.router.go('home', {})")
    p.wait_for_selector('[data-game-ear] [data-level]', timeout=15000)
    p.wait_for_timeout(500)
    H.close_sheets(p)
    S.settle(p)
    p.evaluate("() => window.scrollTo(0, 0)")
    lv = p.evaluate("() => document.querySelector('[data-game-ear] [data-level]').getAttribute('data-level')")
    text = p.evaluate("() => document.body.innerText.slice(0, 600)")
    S.save(p, 'home', meta={'screen': 'home', 'level': lv, 'text': text}, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def shoot_results(b, recs, info, pattern='RRPRWR'):
    tab = S.new_page(b, recs)
    p = tab.page
    S.start(p, 'crowd', {'talkers': 1, 'similar': 1, 'tmr': 6}, trials=len(pattern))
    for k in pattern:
        H.wait_state(p, ['answer'], 45000)
        before = p.evaluate("() => document.querySelector('.trial').getAttribute('data-index')")
        if k == 'P':
            S.answer_partly(p)
        else:
            H.answer_current(p, k == 'R')
        H.wait_state(p, ['feedback'], 10000)
        p.wait_for_timeout(400)
        p.wait_for_function("""(b) => { const t = document.querySelector('.trial');
          if (document.querySelector('[data-headline]') || (t && t.getAttribute('data-index') !== b)) return true;
          const n = document.querySelector('[data-next]:not([disabled])'); if (n) n.click(); return false; }""", arg=before, timeout=20000, polling=500)
    p.wait_for_selector('[data-headline]', timeout=20000)
    p.wait_for_timeout(800)
    H.close_sheets(p)
    S.settle(p)
    text = p.evaluate("() => (document.querySelector('.results') || {}).innerText.slice(0, 300)")
    clip = S.box(p, ['[data-headline]', '.glyph-row'], pad=12, top_sel='.wrap.results .eyebrow')
    S.save(p, 'results', clip=clip, meta={'screen': 'results', 'pattern': pattern, 'text': text, 'crop': 'headline and marks'}, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def shoot_progress(b, recs, info):
    tab = S.new_page(b, recs)
    p = tab.page
    two_days(p)
    p.evaluate("() => ES.core.router.go('progress', {})")
    p.wait_for_selector('[data-screen="progress"] [data-meter]', timeout=15000)
    p.wait_for_timeout(500)
    H.close_sheets(p)
    S.settle(p)
    lv = p.evaluate("() => { const r = ES.game.marks.level(ES.core.store.get('game'), Date.now() + 864e5); return { level: r.level, band: r.band }; }")
    text = p.evaluate("() => (document.querySelector('[data-screen=\"progress\"]') || {}).innerText.slice(0, 500)")
    S.save(p, 'progress', meta={'screen': 'progress', 'level': lv, 'text': text, 'meters': p.locator('[data-meter]').count()}, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def peek(p):
    return C.seek_peek(p)


def wait(p, cond, timeout=10.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        k = peek(p)
        if k and cond(k):
            return k
        time.sleep(0.08)
    return peek(p)


def weave(pts, step_m=0.25, amp_m=0.7, period_m=7.0):
    """Points every step_m metres along the polyline (field units, 10 m per unit), shifted sideways by a slow
    sine of amplitude amp_m that fades in and out over the first and last 3 m, as an unsteady finger would."""
    seg = []
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, by - ay) * 10
        if L > 0:
            seg.append((ax, ay, bx, by, L))
    total = sum(s[4] for s in seg)
    out, s0 = [], 0.0
    for i, (ax, ay, bx, by, L) in enumerate(seg):
        n = max(1, math.ceil(L / step_m))
        nx, ny = -(by - ay) / (L / 10), (bx - ax) / (L / 10)
        for k in range(0 if i == 0 else 1, n + 1):
            t = k / n
            s = s0 + t * L
            taper = min(1.0, s / 3.0, max(0.0, total - s) / 3.0)
            off = amp_m * taper * math.sin(2 * math.pi * s / period_m) / 10
            out.append((ax + t * (bx - ax) + nx * off, ay + t * (by - ay) + ny * off))
        s0 += L
    return out


def shoot_trace(b, recs, info):
    tab = S.new_page(b, recs)
    p = tab.page
    p.evaluate(SKIP_PRACTICE)
    p.evaluate("() => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: 'seek', trials: 3, board: 'trace' }], learn: false, title: 'Guide figure' }); }")
    k = wait(p, lambda q: q.get('board') and q.get('phase') == 'ready', 45)
    if not k or not k.get('board') or k.get('phase') != 'ready':
        raise SystemExit('trace: no board (%s)' % (k and k.get('phase')))
    x0, y0 = C.field_xy(p, k['board']['start'][0], k['board']['start'][1])
    p.mouse.move(x0, y0)
    p.mouse.down()
    k = wait(p, lambda q: q.get('phase') == 'trace', 10)
    done = False
    for q in weave(k['board']['pts']):
        x, y = C.field_xy(p, q[0], q[1])
        p.mouse.move(x, y)
        time.sleep(0.3)        # about 0.8 m a second: a careful finger
        if (peek(p) or {}).get('phase') == 'feedback':
            done = True
            break
    p.mouse.up()
    k = wait(p, lambda q: q.get('phase') == 'feedback', 8)
    p.wait_for_timeout(700)
    S.settle(p)
    head = p.evaluate("() => { var h = document.querySelector('.tr-body .fb-head'); return h ? [h.getAttribute('data-finished'), h.getAttribute('data-err')] : null; }")
    text = p.evaluate("() => (document.querySelector('.tr-body') || document.body).innerText.slice(0, 400)")
    S.save(p, 'seek', meta={'screen': 'play', 'state': 'feedback', 'game': 'trace', 'finished': done, 'head': head,
                            'board': {'ceil': k['board'].get('ceil'), 'corners': k['board'].get('corners')}, 'text': text}, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def shoot_conversation(b, recs, info):
    recs = json.loads(json.dumps(recs))
    recs['profile']['tutorials']['conversation'] = True
    return S.shoot_trial(b, recs, info, 'conversation', 'conversation', None)


def main():
    only = set(sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
    want = lambda n: only is None or n in only  # noqa: E731
    S.build()
    recs = S.records()
    info_path = S.FIG / 'figures.json'
    info = json.loads(info_path.read_text()) if info_path.exists() else {}
    errors = []
    with H.browser_lock(), sync_playwright() as pw:
        b = H.launch(pw)
        if want('home'):
            errors += shoot_home(b, recs, info)
        if want('progress'):
            errors += shoot_progress(b, recs, info)
        if want('results'):
            errors += shoot_results(b, recs, info)
        if want('trace'):
            errors += shoot_trace(b, recs, info)
        if want('conversation'):
            errors += shoot_conversation(b, recs, info)
        b.close()
    S.FIG.mkdir(parents=True, exist_ok=True)
    info_path.write_text(json.dumps(info, indent=1, sort_keys=True, ensure_ascii=False) + '\n')
    for e in errors:
        print('page error:', (e.get('text') or '')[:200])
    return 0


if __name__ == '__main__':
    sys.exit(main())
