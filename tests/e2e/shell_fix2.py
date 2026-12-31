"""Shell follow-ups of brief fix-2 (lead's list C and E, 2026-12-03), on the real app with a simulated long-term player
(tests/fixtures/game-longterm.js: its 1.0 Crowd estimate is about -6 dB, below what 1.1 plays):
  - C: a level past what this build plays reads as that limit, "(top)": Results after a Crowd set says 0 dB (top), never
    the old -6 dB (ES.ui.fmt.level, the one formatter the game and the Results facts share);
  - E: the play bar keeps the exercise's whole name at 360 and 390 px, with and without the test build's Note button
    (Conversation was cut to "Convers..."); the level gives way first and keeps its number; the tutorial keeps its
    step count whole.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py fix2      Outputs: tests/out/fix2/*.png. MIT licence."""
import re

from harness import OUT, Checks, new_tab, wait_ready, close_sheets, preset, wait_state, answer_current
from game_common import longterm_records

BAR = """() => { const q = (s) => document.querySelector(s), cut = (e) => !!e && e.scrollWidth > e.clientWidth + 1;
  const t = q('.tb-title'), v = q('.tb-val'), line = q('.tb-line'), n = q('.tut-count'), bdi = v && v.querySelector('bdi');
  const right = (e) => e ? Math.round(e.getBoundingClientRect().right) : null;
  return { title: t && t.textContent, titleCut: cut(t), level: (q('.tb-level') || {}).textContent || '', val: v && v.textContent,
    valCut: cut(v), valW: v && v.clientWidth, valEnd: right(bdi), valRight: right(v), count: n && n.textContent, countCut: cut(n),
    countRight: right(n), lineRight: right(line), note: !!q('.tb-note') }; }"""


def norm(s):
    return re.sub(r'\s+', ' ', (s or '').replace('\u00a0', ' ')).strip()


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def page(h, viewport, playtest=False, seen=True, ex=None):
    recs = longterm_records()
    recs['profile']['settings']['playtest'] = playtest
    if ex and seen:
        recs['profile']['tutorials'][ex] = True
    elif ex:
        recs['profile']['tutorials'].pop(ex, None)
    tab = new_tab(h.browser, viewport=viewport, real=True, init=preset(recs))
    pg = tab.page
    pg.goto(h.base + '/index.html')
    wait_ready(pg, 60000)
    close_sheets(pg)
    pg.wait_for_timeout(200)
    return tab, pg


def start(pg, ex, trials=3):
    pg.evaluate("""([ex, n]) => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: ex, trials: n }], learn: false, title: 'Check' }); }""", [ex, trials])


def crowd_results(h, c):
    tab, pg = page(h, (390, 844), ex='crowd')
    f = pg.evaluate("""() => ({ est: ES.core.store.peek('learner').dials['crowd.tmr'].m, lim: ES.engine.limits.hardAny('crowd', 'tmr'),
      fmt: ES.ui.fmt.level('crowd', 'tmr', -6), text: ES.ui.w.dialText('crowd', 'tmr', -6.123), easy: ES.ui.fmt.level('crowd', 'tmr', 3),
      far: ES.ui.fmt.level('far', 'dist', 2) })""")
    c.ok(f['est'] < -3 and f['lim'] == 0, 'C: the simulated player carries a 1.0 Crowd estimate below what 1.1 plays (0 dB)', f)
    c.eq(norm(f['fmt']), '0 dB (top)', 'C: fmt.level reads a Crowd level past 0 dB as 0 dB (top)')
    c.ok(norm(f['text']).endswith(': 0 dB (top)') and '6' not in norm(f['text']), 'C: the Results facts formatter says 0 dB (top), not -6 dB', f['text'])
    c.ok('top' not in norm(f['easy']) and '3' in norm(f['easy']), 'C: a level this build plays keeps its own number', f['easy'])
    start(pg, 'crowd', 2)
    for _ in range(2):
        wait_state(pg, ['answer'], 45000)
        before = pg.evaluate("() => document.querySelector('.trial').getAttribute('data-index')")
        answer_current(pg, True)
        wait_state(pg, ['feedback'], 10000)
        pg.wait_for_function("""(b) => { const t = document.querySelector('.trial');
          if (document.querySelector('[data-headline]') || (t && t.getAttribute('data-index') !== b)) return true;
          const n = document.querySelector('[data-next]:not([disabled])'); if (n) n.click(); return false; }""", arg=before, timeout=20000, polling=400)
    pg.wait_for_selector('[data-headline]', timeout=20000)
    facts = norm(pg.evaluate("() => document.querySelector('.results h1').textContent + ' | ' + document.querySelector('.set-trace svg').getAttribute('aria-label')"))
    # fix3-ui (RV11-play P13): the line names what the set played (never below 0 dB in 1.1), not the 1.0 estimate
    c.ok('Held in this set' in facts or 'Where this set ended' in facts, 'C: Results after a Crowd set opens with the level it held or ended at', facts)
    c.ok(not re.search(r'[\u2212-]\s?[0-9.]+ dB', facts), 'C: Results after a Crowd set names no level below 0 dB', facts)
    OUT.joinpath('fix2').mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(OUT / 'fix2' / 'results-crowd-390.png'))
    errors(c, tab, 'results')
    pg.context.close()


def bar_titles(h, c):
    for ex, name in (('conversation', 'Conversation'), ('strange', 'Strange voices')):
        for w, ht in ((360, 640), (390, 844)):
            for pt in (False, True):
                tab, pg = page(h, (w, ht), playtest=pt, ex=ex)
                start(pg, ex)
                wait_state(pg, ['answer'], 45000)
                pg.wait_for_timeout(300)
                b = pg.evaluate(BAR)
                tag = f'E: {name} at {w} px' + (' with the Note button' if pt else '')
                c.ok(b['title'] == name and not b['titleCut'] and b['note'] == pt, tag + ': the whole name in the bar', b)
                # the value stays whole while it fits; a longer one loses its start, never its end (FRESH-B C6, 1.0.1)
                # fix4-ui: a value shorter than 50 px ("1.9×") passes when it is whole (the drawn condition decides its length)
                c.ok(bool(b['val']) and (b['valW'] >= 50 or not b['valCut']) and b['valEnd'] is not None and b['valEnd'] <= b['valRight'] + 1 <= b['lineRight'] + 2,
                     tag + ': the level keeps the end of its value (its number) in view, at least 50 px of it', b)
                if ex == 'conversation' and w == 390 and not pt:
                    OUT.joinpath('fix2').mkdir(parents=True, exist_ok=True)
                    pg.screenshot(path=str(OUT / 'fix2' / 'bar-conversation-390.png'), clip={'x': 0, 'y': 0, 'width': w, 'height': 72})
                errors(c, tab, tag)
                pg.context.close()


def tutorial_bar(h, c):
    tab, pg = page(h, (360, 640), playtest=True, seen=False, ex='conversation')
    start(pg, 'conversation')
    pg.wait_for_selector('.tut-bar .tut-count', timeout=30000)
    pg.wait_for_function("() => /Step \\d+ of \\d+/.test((document.querySelector('.tut-count') || {}).textContent || '')", timeout=30000)
    b = pg.evaluate(BAR)
    c.ok(re.fullmatch(r'Step \d+ of \d+', b['count'] or '') and not b['countCut'] and b['countRight'] <= b['lineRight'] + 1,
         'E: the tutorial at 360 px with the Note button keeps "Step n of m" whole', b)
    c.ok((b['title'] or '').startswith('How to play: '), 'E: the tutorial title starts "How to play:" (its end may give way)', b)
    errors(c, tab, 'tutorial')
    pg.context.close()


def run(h):
    c = Checks('fix2')
    for part in (crowd_results, bar_titles, tutorial_bar):
        try:
            part(h, c)
        except Exception as e:  # one part crashing is one failure with its reason
            c.ok(False, f'{part.__name__} crashed', repr(e)[:400])
    return c
