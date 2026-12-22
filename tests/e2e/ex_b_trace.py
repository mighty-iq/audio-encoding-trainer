#!/usr/bin/env python3
"""exB browser test for Seek's Trace board (plan 1.1 D8; CONTRACTS-v1.1 §10), on the fixture world. A simulated player
traces with synthetic pointer moves (mouse and touch) and keys:
A. Phone 360×640, playtest on: the first Trace ever is a practice line (0 corners, +12 dB); tracing it exactly
   finishes with a small error. Board 1 (+9 dB, one corner): the voice's level over the crowd follows the clarity
   law when the finger strays 2 m and comes back; finished → the ceiling drops to +7 dB, one trial is recorded
   (focus 'ceil'), today's amount grows. Board 2 by touch: lifting the finger pauses (muted, clock stopped), a touch
   away from the trail does nothing, a touch at the trail's end goes on; finished → +5 dB. Two finished boards earn
   the set's search scene, which still plays. Results count the boards; the log entry carries the record; frame
   timing is logged as 'seek-trace'; every screen fits; Help states the study's dose and 1.0's search-only copy;
   Seek weeks switch on and show the week's minutes.
B. Desktop 1366×768, keys only: "Show the path" ends a board unfinished (the level holds); the next board is traced
   with the arrow keys to its end.
C. A sideways phone (640×360), dark: the board, tracing and the reveal fit; the reveal stays beside the words.
Run: tools/with-browser.sh python3 tests/e2e/ex_b_trace.py   Outputs: tests/out/exb/trace-*.png, ex_b_trace.json. MIT."""
import json
import math
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ex_b_common as C  # noqa: E402

PREP = """(pt) => {
  ES.core.store.update('profile', function (r) { r.tutorials = r.tutorials || {}; r.tutorials.seek = true; r.settings = r.settings || {}; r.settings.playtest = !!pt; });
  var L = ES.engine.learner; L.sync && L.sync(); L.state.cond['seek:base'] = { n: 5, acc: 0.7, at: Date.now() }; L.save();
}"""
SKIP_PRACTICE = """() => { var T = ES.engine.items.seek.trace, L = ES.engine.learner, st = T.load(L); st.prac = 1; st.at = Date.now(); T.save(L, st); L.save(); }"""
STATE = "() => ES.engine.items.seek.trace.load(ES.engine.learner)"


def page_url():
    return fix_page(C.build_page('trace.html'))


def fix_page(url):
    """A built exB test page (ex_b_common.build_page), made ready for Trace: js/ex/seek-trace.js before js/ex/seek.js
    when index.html does not list it yet, and the fixture's packs marked present (else the 1.1 D1 gate tries to load
    them from audio/ and the set never starts). Idempotent; returns the url."""
    p = pathlib.Path(url[len('file://'):])
    html = p.read_text(encoding='utf-8')
    if 'js/ex/seek-trace.js' not in html:
        html = html.replace('<script src="../../../js/ex/seek.js"></script>', '<script src="../../../js/ex/seek-trace.js"></script>\n<script src="../../../js/ex/seek.js"></script>')
    if 'exb-packs-present' not in html and 'js/app.js' in html and 'tests/fixtures/data-fixture.js' in html:   # fixture world only
        html = html.replace('<script src="../../../js/app.js"></script>', '<script id="exb-packs-present">(function () { var P = ES.packs = ES.packs || {};'
                            ' Object.keys((ES.data && ES.data.packs) || {}).forEach(function (n) { if (!P[n]) P[n] = {}; }); })();</script>\n'
                            '<script src="../../../js/app.js"></script>')
    p.write_text(html, encoding='utf-8')
    return url


def peek(page):
    return C.seek_peek(page)


def trace_walk(pts, step_m=0.25):
    """Points every step_m metres along a Trace path (field units, 10 m per unit)."""
    return walk(pts, step_m)


def trace_board(page, rep, tag, fail=False, timeout=15):
    """Play one Trace board with the mouse: wait for it, touch the start ring and follow the hidden path to its end
    (fail=True: touch the ring, let go and tap "Show the path"). Checks that it fits while ready and in feedback.
    Returns the peek at the feedback, or None. Used by ex_b_tutorial.py too."""
    pk = wait(page, lambda p: p.get('board') and p['phase'] == 'ready', timeout)
    if not pk or not pk.get('board') or pk['phase'] != 'ready':
        rep.check(tag + ' reaches a Trace board', False, pk and pk.get('phase'))
        return None
    f = C.fits(page)
    rep.check(tag + ' fits the screen', f['ok'], f)
    m = Mouse(page)
    press_start(page, m, pk)
    if fail:
        m.up()
        time.sleep(0.2)
        page.locator('.tr-give').first.click()
    else:
        trace_points(page, m, walk(pk['board']['pts'], 0.25), pause=0.02)
        m.up()
    out = wait(page, lambda p: p['phase'] == 'feedback', 5)
    f = C.fits(page)
    rep.check(tag + ' feedback fits the screen', f['ok'], f)
    return out


def wait(page, cond, timeout=10.0, what=''):
    t0 = time.time()
    while time.time() - t0 < timeout:
        pk = peek(page)
        if pk and cond(pk):
            return pk
        time.sleep(0.08)
    return peek(page)


def walk(pts, step_m=0.25, offset_m=0.0):
    """Points (field units) every step_m metres along the polyline, offset_m to the left of travel."""
    out = []
    for i in range(len(pts) - 1):
        ax, ay = pts[i]
        bx, by = pts[i + 1]
        L = math.hypot(bx - ax, by - ay) * 10
        n = max(1, math.ceil(L / step_m))
        nx, ny = -(by - ay) / (L / 10), (bx - ax) / (L / 10)
        for k in range(0 if i == 0 else 1, n + 1):
            t = k / n
            out.append((ax + t * (bx - ax) + nx * offset_m / 10, ay + t * (by - ay) + ny * offset_m / 10))
    return out


def near_d(pts, x, y):
    """Distance (m) from (x, y) to the polyline (field units), as the engine's near()."""
    best = float('inf')
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        vx, vy = bx - ax, by - ay
        L2 = vx * vx + vy * vy
        t = 0 if not L2 else max(0.0, min(1.0, ((x - ax) * vx + (y - ay) * vy) / L2))
        best = min(best, math.hypot(ax + t * vx - x, ay + t * vy - y))
    return best * 10


def excursion(pts, walked):
    """A walked point and a spot 2 m to one side of it that is 2 m from the whole path (not near a corner)."""
    for i in range(len(walked) // 4, len(walked) - 2):
        q, r = walked[i], walked[i + 1]
        xs, ys = r[0] - q[0], r[1] - q[1]
        nrm = math.hypot(xs, ys) or 1
        for sgn in (1, -1):
            o = (q[0] - sgn * ys / nrm * 0.2, q[1] + sgn * xs / nrm * 0.2)
            if abs(o[0]) < 0.95 and abs(o[1]) < 0.95 and abs(near_d(pts, o[0], o[1]) - 2.0) < 0.02:
                return i, o
    return len(walked) // 3, None


def law(board, d):
    L = board['law']
    f = 0 if d <= 0 else min(1.0, math.log(1 + d / L['d0']) / math.log(1 + L['sat'] / L['d0']))
    return board['ceil'] - (L['mSpan'] if board['cue'] == 'muffle' else L['span']) * f


class Mouse:
    def __init__(self, page):
        self.page = page

    def down(self, x, y):
        self.page.mouse.move(x, y)
        self.page.mouse.down()

    def move(self, x, y):
        self.page.mouse.move(x, y)

    def up(self):
        self.page.mouse.up()


class Touch:
    """Touches through the DevTools protocol, so the page gets pointer events of type 'touch'."""
    def __init__(self, page):
        self.page, self.cdp, self.at = page, page.context.new_cdp_session(page), (0, 0)

    def down(self, x, y):
        self.at = (x, y)
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})

    def move(self, x, y):
        self.at = (x, y)
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]})

    def up(self):
        self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


def press_start(page, dev, pk):
    x, y = C.field_xy(page, pk['board']['start'][0], pk['board']['start'][1])
    dev.down(x, y)
    return wait(page, lambda p: p['phase'] == 'trace', 8)


def trace_points(page, dev, pts, pause=0.025, until_done=True):
    for q in pts:
        x, y = C.field_xy(page, q[0], q[1])
        dev.move(x, y)
        time.sleep(pause)
        if until_done and peek(page)['phase'] == 'feedback':
            return True
    return peek(page)['phase'] == 'feedback'


def fits(rep, page, tag):
    f = C.fits(page)
    rep.check(tag + ' fits the screen', f['ok'], f)


def phone_run(rep, b, url):
    ctx, page = C.new_page(b, 'phone-s')
    C.boot(page, url)
    page.evaluate(PREP, True)
    C.start_set(page, 'seek', 3, {'board': 'mix'})
    pk = wait(page, lambda p: p.get('board') and p['phase'] == 'ready', 15)
    rep.check('A1: the first Trace is a practice line (0 corners, +12 dB)', pk and pk['practice'] and pk['board']['corners'] == 0 and pk['board']['ceil'] == 12, pk and pk['board'])
    fits(rep, page, 'A1: practice, ready,')
    C.shot(page, 'trace-practice-ready')
    m = Mouse(page)
    pk = press_start(page, m, pk)
    rep.check('A1: touching the start ring starts the sound', pk['phase'] == 'trace' and pk['listening'], pk['phase'])
    rep.check('A1: on the path the voice plays at the ceiling', abs(pk['snrDb'] - 12) < 0.05 and abs(pk['mix']['snrDb'] - 12) < 0.05, pk['mix'])
    rep.check('A1: nothing else on screen changes while tracing (no progress or timer)', page.evaluate("() => !document.querySelector('.tr-body progress, .tr-body [role=progressbar], .tr-body .tr-timer')"))
    done = trace_points(page, m, walk(pk['board']['pts'], 0.2))
    m.up()
    pk = wait(page, lambda p: p['phase'] == 'feedback', 5)
    head = page.evaluate("() => { var h = document.querySelector('.tr-body .fb-head'); return h ? [h.getAttribute('data-finished'), +h.getAttribute('data-err')] : null; }")
    rep.check('A1: the practice line traced exactly finishes with a small error', done and head and head[0] == '1' and head[1] < 0.25, head)
    fits(rep, page, 'A1: practice, reveal,')
    C.shot(page, 'trace-practice-feedback')
    page.locator('[data-next]').first.click()
    # board 1: a 2 m excursion and back
    pk = wait(page, lambda p: p['phase'] == 'ready' and not p['practice'], 10)
    st0 = page.evaluate(STATE)
    rep.check('A2: board 1 starts at +9 dB with one corner', pk['board']['ceil'] == 9 and pk['board']['corners'] == 1 and st0['ceil'] == 9, [pk['board']['ceil'], pk['board']['corners']])
    level = page.inner_text('.trial-bar')
    rep.check('A2: the trial bar names the board', 'Trace' in level and '+9' in level, level)
    before = page.evaluate("() => ({ r: ES.ui.session.currentSet().results.length, dose: ES.engine.dose.today('seek', { learner: ES.engine.learner }).scored })")
    pk = press_start(page, m, pk)
    pts = walk(pk['board']['pts'], 0.2)
    half, off = excursion(pk['board']['pts'], pts)                # 2 m to one side, 2 m from the whole path
    trace_points(page, m, pts[:half + 1])
    rep.check('A2: a spot 2 m from the whole path exists on this board', off is not None)
    x, y = C.field_xy(page, off[0], off[1])
    m.move(x, y)
    time.sleep(0.5)
    mid = peek(page)
    want = law(mid['board'], mid['track']['d'])
    rep.check('A2: 2 m off the path the voice drops by the law (≈12.6 dB)', abs(mid['track']['d'] - 2.0) < 0.15 and abs(mid['snrDb'] - want) < 0.15 and abs(mid['mix']['snrDb'] - want) < 0.15,
              [mid['track']['d'], mid['snrDb'], want])
    rep.check('A2: the crowd and the voice keep their total level (balanced mix)', abs(10 ** (mid['mix']['bedDb'] / 10) + 10 ** ((mid['mix']['bedDb'] + mid['mix']['snrDb']) / 10) - 1) < 0.01, mid['mix'])
    fits(rep, page, 'A2: tracing,')
    C.shot(page, 'trace-board1-off')
    done = trace_points(page, m, pts[half:])
    m.up()
    pk = wait(page, lambda p: p['phase'] == 'feedback', 5)
    st1 = page.evaluate(STATE)
    after = page.evaluate("() => ({ r: ES.ui.session.currentSet().results.length, focus: ES.ui.session.currentSet().results.slice(-1)[0].focus, dose: ES.engine.dose.today('seek', { learner: ES.engine.learner }).scored })")
    text = page.inner_text('.tr-body .fb-text')
    rep.check('A2: finished; the ratchet lowers the ceiling to +7 dB', done and st1['ceil'] == 7 and st1['n'] == 1 and st1['fin'] == 1, [st1['ceil'], st1['n'], text])
    rep.check('A2: the feedback says what comes next', 'Next board' in text and '7' in text, text)
    rep.check('A2: one trial recorded (focus ceil) and today’s amount grows by one trial', after['r'] == before['r'] + 1 and after['focus'] == 'ceil' and after['dose'] == before['dose'] + 3, [before, after])
    C.shot(page, 'trace-board1-feedback')
    page.locator('[data-next]').first.click()
    # board 2 by touch, with a lift
    pk = wait(page, lambda p: p['phase'] == 'ready', 10)
    tch = Touch(page)
    pk = press_start(page, tch, pk)
    rep.check('A3: a touch on the ring starts the board', pk['phase'] == 'trace', pk['phase'])
    pts = walk(pk['board']['pts'], 0.2)
    third = len(pts) // 3
    trace_points(page, tch, pts[:third])
    tch.up()
    lifted = wait(page, lambda p: p['phase'] == 'lifted', 3)
    ms0 = lifted['track']['ms']
    time.sleep(0.6)
    status = page.inner_text('.tr-body .trial-status')
    rep.check('A3: lifting pauses the board and fades the sound', lifted['phase'] == 'lifted' and lifted['muted'] is True and 'Touch the end of your trail' in status, [lifted['phase'], lifted['muted'], status])
    x, y = C.field_xy(page, 0.0 if abs(lifted['pos']['x']) > 0.5 else 0.8, 0.8 if lifted['pos']['y'] < 0 else -0.8)
    tch.down(x, y); tch.up()
    time.sleep(0.3)
    rep.check('A3: a touch away from the trail does not go on', peek(page)['phase'] == 'lifted')
    x, y = C.field_xy(page, lifted['pos']['x'], lifted['pos']['y'])
    tch.down(x, y)
    res = wait(page, lambda p: p['phase'] == 'trace', 5)
    rep.check('A3: a touch at the trail’s end goes on, with sound', res['phase'] == 'trace' and res['muted'] is False, [res['phase'], res['muted']])
    rep.check('A3: the paused time was not counted', abs(res['track']['ms'] - ms0) < 300, [ms0, res['track']['ms']])
    done = trace_points(page, tch, pts[third:])
    tch.up()
    wait(page, lambda p: p['phase'] == 'feedback', 5)
    st2 = page.evaluate(STATE)
    rep.check('A3: finished by touch; the ceiling is now +5 dB', done and st2['ceil'] == 5 and st2['fin'] == 2, [done, st2['ceil']])
    page.locator('[data-next]').first.click()
    # the earned search scene
    pk = wait(page, lambda p: p['phase'] == 'search', 10)
    rep.check('A4: two finished boards earn the set’s search scene', pk['phase'] == 'search' and 'answer' in pk, pk['phase'])
    C.seek_walk(page, steps=14, pause=0.02, hold_s=0.3)
    pk = wait(page, lambda p: p['phase'] == 'word', 5)
    C.answer(page, [pk['word']])
    wait(page, lambda p: p['phase'] == 'feedback', 5)
    page.locator('[data-next]').first.click()
    page.wait_for_function("() => (ES.core.router.current() || {}).name === 'results'", timeout=10000)
    tally = page.evaluate("() => [(document.querySelector('[data-seek-trace-tally]') || {}).textContent || '', (document.querySelector('[data-seek-tally]') || {}).textContent || '']")
    rep.check('A5: Results count the boards and the scene', 'finished 2 of 2 boards' in tally[0] and 'Search: Found the spot in 1 of 1' in tally[1], tally)
    entry = page.evaluate("() => { var s = ES.core.store.peek('log').sessions.slice(-1)[0]; return s ? s.sets.slice(-1)[0] : null; }")
    rep.check('A5: the set entry carries the Trace record (3 results, 2 boards, +5 dB)', entry and entry['n'] == 3 and entry['trace']['b'] == 2 and entry['trace']['st']['ceil'] == 5, entry and entry.get('trace'))
    frames = page.evaluate("() => (ES.core.store.peek('playtest').frames || []).filter(function (f) { return f.where === 'seek-trace'; })")
    rep.check('A5: playtest logs frame and input timing while tracing', len(frames) >= 2 and frames[-1]['n'] >= 5 and frames[-1].get('input'), frames[-1:] if frames else None)
    C.shot(page, 'trace-results')
    # Help: the study's dose, 1.0's search-only copy, Seek weeks
    page.evaluate("() => { ES.ex.seek.openHelp(); }")
    page.wait_for_selector('.sheet-help [data-trace-study]', timeout=5000)
    help_text = page.inner_text('.sheet-help')
    rep.check('A6: Help states the study’s dose (median 35 hours, 30–60-minute sittings)', 'median of 35 hours' in help_text and 'sittings of 30 to 60 minutes' in help_text, '')
    rep.check('A6: Help says 1.0’s Seek copied only the search part', 'copied only the study’s search part' in help_text, '')
    now = page.inner_text('[data-trace-now]').replace('\xa0', ' ')
    rep.check('A6: Help shows the Trace level now', 'the voice 5 dB over the crowd' in now and '2 boards, 2 finished' in now, now)
    page.click('[data-seek-weeks="on"]')
    page.wait_for_selector('[data-seek-weeks-line]', timeout=3000)
    line = page.inner_text('[data-seek-weeks-line]')
    rep.check('A6: Seek weeks switch on and show this week’s minutes', page.evaluate(STATE)['weeks']['on'] is True and 'this week' in line and 'of 60' in line, line)
    page.click('[data-seek-goal="210"]')
    rep.check('A6: the weekly amount can be the study’s goal', page.evaluate(STATE)['weeks']['goal'] == 210)
    C.shot(page, 'trace-help')
    errs = C.errors(page)
    rep.check('A: no page errors', not errs, errs[:4])
    ctx.close()


def desktop_run(rep, b, url):
    ctx, page = C.new_page(b, 'desktop')
    C.boot(page, url)
    page.evaluate(PREP, False)
    page.evaluate(SKIP_PRACTICE)
    C.start_set(page, 'seek', 3, {'board': 'trace'})
    pk = wait(page, lambda p: p.get('board') and p['phase'] == 'ready', 15)
    fits(rep, page, 'B1: desktop, ready,')
    page.focus('.tr-field')
    page.keyboard.press('ArrowRight')
    pk = wait(page, lambda p: p['phase'] == 'trace', 8)
    rep.check('B1: an arrow key starts the board', pk['phase'] == 'trace')
    for _ in range(4):
        page.keyboard.press('ArrowUp')
        time.sleep(0.05)
    page.click('.tr-give')
    pk = wait(page, lambda p: p['phase'] == 'feedback', 5)
    st = page.evaluate(STATE)
    text = page.inner_text('.tr-body .fb-text')
    rep.check('B1: "Show the path" ends the board unfinished; the level holds', page.evaluate("() => document.querySelector('.tr-body .fb-head').getAttribute('data-finished')") == '0'
              and st['ceil'] == 9 and st['miss'] == 1 and 'same level' in text, [st['ceil'], st['miss'], text])
    rep.check('B1: 1 m from the path is not called outside its clear band (it reaches 1.5 m)', 'outside' not in text and 'on average' in text, text)
    rep.check('B1: the reveal draws the path and its clear band', page.evaluate("() => !!document.querySelector('.tr-reveal .tr-path') && !!document.querySelector('.tr-reveal .tr-band')"))
    fits(rep, page, 'B1: desktop, reveal,')
    C.shot(page, 'trace-desktop-reveal')
    page.locator('[data-next]').first.click()
    pk = wait(page, lambda p: p['phase'] == 'ready', 10)
    page.focus('.tr-field')
    page.keyboard.press('ArrowRight')
    pk = wait(page, lambda p: p['phase'] == 'trace', 8)
    targets, i, presses = walk(pk['board']['pts'], 0.3), 0, 0
    while peek(page)['phase'] == 'trace' and presses < 400:
        pos = peek(page)['pos']
        while i < len(targets) - 1 and math.hypot(targets[i][0] - pos['x'], targets[i][1] - pos['y']) < 0.03:
            i += 1
        dx, dy = targets[i][0] - pos['x'], targets[i][1] - pos['y']
        key = ('ArrowRight' if dx > 0 else 'ArrowLeft') if abs(dx) >= abs(dy) else ('ArrowUp' if dy > 0 else 'ArrowDown')
        page.keyboard.press(key)
        presses += 1
    head = page.evaluate("() => { var h = document.querySelector('.tr-body .fb-head'); return h ? [h.getAttribute('data-finished'), +h.getAttribute('data-err')] : null; }")
    rep.check('B2: a board traced with the arrow keys finishes', head and head[0] == '1' and head[1] < 0.6, [head, presses])
    page.locator('[data-next]').first.click()
    wait(page, lambda p: p['phase'] == 'ready', 10)
    page.focus('.tr-field')
    page.keyboard.press('ArrowRight')
    wait(page, lambda p: p['phase'] == 'trace', 8)
    time.sleep(0.3)
    page.click('.tr-give')
    wait(page, lambda p: p['phase'] == 'feedback', 5)
    text = page.inner_text('.tr-body .fb-text')
    rep.check('B3: given up at the start ring, the feedback says so and names no distance', 'You were still at the start ring' in text and 'under 0.1' not in text and 'outside' not in text
              and page.locator('.tr-body .tr-err').count() == 0, text)
    errs = C.errors(page)
    rep.check('B: no page errors', not errs, errs[:4])
    ctx.close()


def sideways_run(rep, b, url):
    """C. A sideways phone (640×360), dark: the board, tracing and the reveal fit without scrolling."""
    ctx, page = C.new_page(b, 'landscape', scheme='dark')
    C.boot(page, url)
    page.evaluate(PREP, False)
    page.evaluate(SKIP_PRACTICE)
    C.start_set(page, 'seek', 1, {'board': 'trace'})
    pk = wait(page, lambda p: p.get('board') and p['phase'] == 'ready', 15)
    fits(rep, page, 'C: sideways, ready,')
    m = Mouse(page)
    pk = press_start(page, m, pk)
    trace_points(page, m, walk(pk['board']['pts'], 0.25)[:12])
    fits(rep, page, 'C: sideways, tracing,')
    C.shot(page, 'trace-sideways-dark-tracing')
    m.up()
    wait(page, lambda p: p['phase'] == 'lifted', 3)
    page.locator('.tr-give').first.click()
    wait(page, lambda p: p['phase'] == 'feedback', 5)
    fits(rep, page, 'C: sideways, reveal,')
    rep.check('C: the reveal stays beside the words on a sideways phone', page.evaluate("() => { var f = document.querySelector('.tr-body .trial-field'); return !!f && f.getBoundingClientRect().height > 150; }"))
    C.shot(page, 'trace-sideways-dark-reveal')
    errs = C.errors(page)
    rep.check('C: no page errors', not errs, errs[:4])
    ctx.close()


def main():
    rep = C.Report('ex_b_trace')
    url = page_url()
    with sync_playwright() as p:
        b = C.launch(p)
        phone_run(rep, b, url)
        desktop_run(rep, b, url)
        sideways_run(rep, b, url)
        b.close()
    return rep.done()


if __name__ == '__main__':
    sys.exit(main())
