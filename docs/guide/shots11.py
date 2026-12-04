#!/usr/bin/env python3
"""Every figure of the player guide (1.1), from SIMULATED players only.

    TZ=UTC node docs/guide/player11.mjs --root DIR --out PLAYER.json
    tools/with-browser.sh python3 docs/guide/shots11.py --root DIR --player PLAYER.json [--only home,progress,...]

Run both in a worktree DIR of the commit the guide documents (`git worktree add --detach DIR COMMIT`), so that a tree
in the middle of other builders' edits is never pictured; the PNGs and figures.json land in DIR/docs/guide/figures and
are copied back. This script reuses tools/shots.py of DIR (the single-file build in tests/out/guide, the phone size of
390 × 844 CSS px at 2×, the light theme, UTC, en-GB, the simulated Lab history and the trial shooters) with one change:
the player is the simulated 1.1 player of docs/guide/player11.mjs (an 'improver' trained in Edge mode through the
engine's planner and flow, the game layer run after every set), and the browser's clock is installed at 18:00 UTC on
the day after that player's last set, so the record's own dates hold (its calendar is the simulation's, early 2026).
Figures: home, exercises, map, lab-trend, crowd-feedback, far, strange, repair, echo, voices, seek (a Trace board after
a simulated finger traced it), conversation, results (cropped to the headline and the marks), progress (the level and
the skill meters). figures.json records what each shows, so captions can be checked against it. The browser holds one
of the machine-wide slots (run under tools/with-browser.sh). MIT licence."""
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
import shots as S  # noqa: E402   (tools/shots.py of ROOT: build, lab_history, settle, save, box, start, trial shooters)
import ex_b_common as C  # noqa: E402

DAY_MS = 86400000                  # the clock: 18:00 UTC on the day after the player's last set
CLOCK = {'t': None}

SKIP_PRACTICE = """() => { var T = ES.engine.items.seek.trace, L = ES.engine.learner; L.sync && L.sync(); var st = T.load(L); st.prac = 1; st.at = Date.now(); T.save(L, st); L.save(); }"""
ALL_TUTORIALS = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation']


def player_records(path):
    """{learner, log, game, trials, profile, lab} for harness.preset() from player11.mjs's JSON; sets CLOCK."""
    b = json.loads(pathlib.Path(path).read_text())
    now = (int(b['t1']) // DAY_MS + 1) * DAY_MS + 18 * 3600 * 1000
    CLOCK['t'] = now
    profile = {'v': 1, 'createdAt': int(b['t0']), 'nickname': '', 'welcomeSeen': now - 86400000,
               'settings': {'theme': 'light', 'mode': 'edge', 'sessionMin': 15, 'headphones': False, 'playtest': False, 'captions': False},
               'tutorials': {k: True for k in ALL_TUTORIALS}}
    return {'learner': b['learner'], 'log': b['log'], 'game': b['game'], 'trials': b['trials'], 'profile': profile,
            'lab': S.lab_history(now_ms=now)}


def new_page(browser, recs, viewport=S.PHONE, clock=True):
    """tools/shots.py's page, with the browser's clock installed at the player's evening before the app loads (not for
    Seek's Trace, whose finger and board timing run on the real clock)."""
    ctx = browser.new_context(viewport={'width': viewport[0], 'height': viewport[1]}, device_scale_factor=2,
                              color_scheme='light', timezone_id='UTC', locale='en-GB', has_touch=True)
    ctx.add_init_script(H.preset(recs))
    page = ctx.new_page()
    if CLOCK['t'] and clock:
        page.clock.install(time=CLOCK['t'] / 1000.0)
    tab = H.Tab(page)
    page.goto(S.APP.as_uri())
    H.wait_ready(page)
    H.close_sheets(page)
    page.wait_for_timeout(300)
    return tab


S.new_page = new_page            # the trial shooters of tools/shots.py open their pages through this one


def screen(b, recs, info, name, route, ready, clip_sels=None, top=None, meta=None, extra=None):
    tab = new_page(b, recs)
    p = tab.page
    if route:
        p.evaluate("([r]) => ES.core.router.go(r, {})", [route])
    p.wait_for_selector(ready, timeout=20000)
    p.wait_for_timeout(500)
    H.close_sheets(p)
    S.settle(p)
    p.evaluate("() => window.scrollTo(0, 0)")
    m = dict(meta or {})
    if extra:
        m.update(p.evaluate(extra))
    clip = S.box(p, clip_sels, pad=14, top_sel=top) if clip_sels else None
    S.save(p, name, clip=clip, meta=m, info=info)
    errs = tab.errors[:]
    p.context.close()
    return errs


def shoot_results(b, recs, info, pattern='RRPRWR'):
    tab = new_page(b, recs)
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
    """The Trace practice line skipped; one board traced by a simulated finger that weaves up to 0.7 m around the hidden
    path (inside its clear band) and finishes; the reveal is the picture."""
    tab = new_page(b, recs, clock=False)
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


LEVEL = "() => { const r = ES.game.marks.level(ES.core.store.get('game'), Date.now()); return { level: r.level, band: r.band, measuring: r.measuring }; }"


def main():
    if '--player' not in sys.argv:
        sys.exit('--player FILE is required (TZ=UTC node docs/guide/player11.mjs --root DIR --out FILE)')
    only = set(sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
    want = lambda n: only is None or n in only  # noqa: E731
    S.build()
    recs = player_records(sys.argv[sys.argv.index('--player') + 1])
    info_path = S.FIG / 'figures.json'
    info = json.loads(info_path.read_text()) if info_path.exists() else {}
    errors = []
    with H.browser_lock(), sync_playwright() as pw:
        b = H.launch(pw)
        if want('home'):
            errors += screen(b, recs, info, 'home', None, '[data-game-ear] [data-level]', meta={'screen': 'home'},
                             extra="() => ({ level: (" + LEVEL + ")(), text: document.body.innerText.slice(0, 700) })")
        if want('exercises'):
            errors += screen(b, recs, info, 'exercises', 'exercises', '[data-ex-row]', meta={'screen': 'exercises'},
                             extra="() => ({ rows: [...document.querySelectorAll('[data-ex-row]')].map(e => e.getAttribute('data-ex-row')) })")
        if want('progress'):
            errors += screen(b, recs, info, 'progress', 'progress', '[data-screen="progress"] [data-meter]', meta={'screen': 'progress'},
                             extra="() => ({ level: (" + LEVEL + ")(), meters: document.querySelectorAll('[data-meter]').length, text: (document.querySelector('[data-screen=\"progress\"]') || {}).innerText.slice(0, 700) })")
        if want('map'):
            errors += screen(b, recs, info, 'map', 'map', '.g-map-svg', clip_sels=['.g-map-svg'], top='.g-map .eyebrow', meta={'screen': 'map'},
                             extra="() => ({ open: document.querySelectorAll('.gm-node.is-open').length, text: (document.querySelector('.g-map') || {}).innerText.slice(0, 500) })")
        if want('lab-trend'):
            tab = new_page(b, recs)
            p = tab.page
            p.evaluate("() => ES.core.router.go('report', { probe: 'matrix' })")
            p.wait_for_selector('[data-lab-report=matrix] .lab-chart')
            p.wait_for_timeout(500)
            H.close_sheets(p)
            S.settle(p)
            clip = S.box(p, ['[data-lab-report=matrix] .lab-chart'], pad=12, top_sel='[data-lab-report=matrix] .eyebrow')
            verdict = p.get_attribute('[data-lab-verdict-head]', 'data-lab-verdict-head')
            head = p.evaluate("() => (document.querySelector('[data-lab-report=matrix]') || {}).innerText.slice(0, 420)")
            S.save(p, 'lab-trend', clip=clip, meta={'screen': 'report', 'verdict': verdict, 'text': head,
                                                     'runs': [r['est']['m'] for r in recs['lab']['runs']]}, info=info)
            errors += tab.errors
            p.context.close()
        # Crowd: two other voices of the same sex, about as loud as the voice you follow (0 dB)
        if want('crowd'):
            errors += S.shoot_trial(b, recs, info, None, 'crowd', {'talkers': 1, 'similar': 1, 'tmr': 0}, feedback='crowd-feedback')
        # Far: a talker 11 m away with 1.7 s of echo in a simulated room (a measured room, which the variety may draw, sets
        # its own distance and echo: shoot again until the room is a simulated one)
        if want('far'):
            for _ in range(8):
                errors += S.shoot_trial(b, recs, info, 'far', 'far', {'dist': 7, 'rt60': 6, 'noise': 12})
                t = (info.get('far') or {}).get('trial') or {}
                if 'measured' not in str(t.get('level') or '') + str(t.get('title') or ''):
                    break
        # Echo: a message of three details, so two questions follow it
        if want('echo'):
            errors += S.shoot_trial(b, recs, info, 'echo', 'echo', {'details': 1})
        for ex in ('strange', 'repair', 'voices', 'conversation'):
            if want(ex):
                errors += S.shoot_trial(b, recs, info, ex, ex, None)
        if want('trace'):
            errors += shoot_trace(b, recs, info)
        if want('results'):
            errors += shoot_results(b, recs, info)
        b.close()
    S.FIG.mkdir(parents=True, exist_ok=True)
    info_path.write_text(json.dumps(info, indent=1, sort_keys=True, ensure_ascii=False) + '\n')
    for e in errors:
        print('page error:', (e.get('text') or '')[:200])
    return 0


if __name__ == '__main__':
    sys.exit(main())
