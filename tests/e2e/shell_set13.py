"""1.3 screens of ui13b: Results (what the set held, its staircase, one card, one way on), Session done, Progress (one exercise
at a time, every rung, Aim, Hear the difference, the folds), the rule after two weeks away (U4), a set without internet (C-13).
Heights at 384 x 676 for the six-week player (check 14), no sideways scrolling at 320 px and at 200 % text, keyboard, names for
a screen reader."""
import json
import time
import game_common as G
from harness import Checks, new_tab, preset, close_sheets, shot

DAY = 86400000
START = """([ex, n, more]) => { ES.core.store.update('profile', r => { r.tutorials = r.tutorials || {}; ES.engine.exercises.forEach(x => { r.tutorials[x] = r.tutorials[x] || 1; }); });
  const ps = ES.engine.planner.session; ES.engine.planner.session = () => ({ sets: [Object.assign({ exId: ex, trials: n, kind: 'normal' }, more || {}), { exId: 'far', trials: 20, kind: 'normal' }], notes: [], mix: '', lead: null });
  ES.ui.session.start(); ES.engine.planner.session = ps; }"""
# answers a whole set through the engine, without its sounds; the set's sound packs are in by then (drive waits for them)
DRIVE = """() => { const S = ES.ui.session, set = S.currentSet(), pat = [1,1,1,1,0,1,1,0,1,1,1,0,1,1,1,1,0,1,1,0,1,1,0,1]; let k = 0;
  while (set.results.length < set.n && k < 60) { const t = S.makeTrial(); if (!t) break; const ok = pat[k++ % pat.length];
    const resp = { picks: t.question.slots.map(s => ok ? s.answer : s.options.map(String).find(o => o !== String(s.answer))), ms: 2600 }, r = S.scorer(t)(t, resp); S.record(t, r, resp); }
  S.finishSet(); }"""
def drive(p):
    p.wait_for_selector('.trial-body, .sk-body', timeout=30000)
    p.evaluate(DRIVE)


SIZE = "() => ({ h: document.scrollingElement.scrollHeight, w: document.scrollingElement.scrollWidth, iw: innerWidth })"
NAMES = """() => [...document.querySelectorAll('#app button, #app a[href], #app summary, #app [role=img]')].filter(e => e.offsetParent !== null || e.getClientRects().length)
  .filter(e => !(e.getAttribute('aria-label') || e.textContent || '').trim()).map(e => e.outerHTML.slice(0, 120))"""


def rich(recs):
    """The strongest player of the stored 1.2.1 game records on the six-week fixture (rungs on most ladders)."""
    pl = max(json.loads((G.ROOT / 'tests' / 'unit' / 'game-save121.json').read_text())['players'], key=lambda x: x['level'])
    recs['game'] = pl['game']
    return recs


def open_tab(h, recs, size=(384, 676), scheme='dark', init=''):
    t = new_tab(h.browser, viewport=size, scheme=scheme, init=preset(recs) + init, real=True)
    G.goto(t.page, h.base, 'home')
    close_sheets(t.page)
    return t, t.page


def results(h, c):
    for size, big in (((384, 676), False), ((320, 640), False), ((384, 676), True), ((1280, 800), False)):
        tag = f'{size[0]}{" at 200 %" if big else ""}'
        t, p = open_tab(h, G.longterm_records(), size, 'light' if size[0] == 320 else 'dark')
        if big:
            p.add_style_tag(content='html { font-size: 200%; } body { zoom: 1; } :root { --fs-1: 26px; --fs-2: 30px; --fs-3: 34px; --fs-4: 40px; --fs-5: 52px; }')
        p.evaluate(START, ['crowd', 24, None])
        drive(p)
        p.wait_for_selector('.results')
        z = p.evaluate(SIZE)
        c.ok(z['w'] <= z['iw'], f'Results {tag}: nothing scrolls sideways', z)
        if size == (384, 676) and not big:
            c.ok(z['h'] <= 1000, f"Results: at most 1,000 px ({z['h']})")
            held = p.evaluate("() => { const e = ES.ui.session.currentSet().entry, h = ES.game.held('crowd', ES.ui.session.currentSet().results, e); return { text: h.text, n: h.steps.length, second: h.second }; }")
            c.ok(held['text'].lower() in p.inner_text('.results h1').lower(), 'the first line is what the set held', [held, p.inner_text('.results h1')])
            c.eq(p.evaluate("() => document.activeElement === document.querySelector('.results h1')"), True, 'the focus is on it')
            c.eq(p.locator('.set-trace .st-m').count(), held['n'], 'a mark for every answer on the staircase')
            lab = p.get_attribute('.set-trace svg', 'aria-label')
            c.ok('24 calls' in lab and 'missed' in lab and held['text'] in lab, 'the staircase in words', lab)
            c.ok('of 48 answers right' in p.inner_text('[data-score]') and 'calls fully right' in p.inner_text('[data-score]'), 'the score, small', p.inner_text('[data-score]'))
            c.ok(p.locator('.results > .card:not(.g-news)').count() <= 1, 'one card at most besides the news')
            c.ok(p.locator('[data-game-news] li').count() <= 3, 'three lines of news at most')
            c.eq(p.locator('.chimera-card').count(), 0, 'no invitation between sets')
            c.ok(p.inner_text('[data-day-line]').startswith('Crowd today: 24 of 40'), 'today in one line', p.inner_text('[data-day-line]'))
            c.eq(p.inner_text('[data-next-set]').strip(), 'Next: Far', 'the button names what comes next')
            c.eq(p.evaluate(NAMES), [], 'everything has a name')
            shot(p, 'set13_results', True)
        p.focus('[data-next-set]')
        p.keyboard.press('Enter')
        p.wait_for_function("() => ES.core.router.current().name === 'play'")
        drive(p)
        p.wait_for_selector('.results')
        p.evaluate("() => { ES.hooks.emit('milestone', { title: 'New rung: Across the room', text: 'x' }); }")
        c.ok(p.locator('.chimera-card').count() == 0, f'Results {tag}: a high point waits for the end of the session')
        p.click('[data-next-set]')
        p.wait_for_selector('.results-done')
        z = p.evaluate(SIZE)
        c.ok(z['w'] <= z['iw'], f'Session done {tag}: nothing scrolls sideways', z)
        if size == (384, 676) and not big:
            c.ok(z['h'] <= 900, f"Session done: at most 900 px ({z['h']})")
            c.eq([x.split('\n')[0] for x in p.locator('.done-list li').all_inner_texts()], ['Crowd', 'Far'], 'one line an exercise')
            c.eq(p.locator('.results-done .actions .btn').count(), 1, 'one button')
            c.eq(p.locator('.week, .today, [data-lab-card]').count(), 0, 'no week, no amounts, no Lab card here')
            c.eq(p.locator('.chimera-card').count(), 1, 'the high point carries the invitation')
            shot(p, 'set13_done', True)
            p.click('[data-home]')
            p.evaluate("() => { ES.hooks.emit('milestone', { title: 'Again', text: 'x' }); }")
            p.evaluate(START, ['crowd', 12, None])
            drive(p)
            p.evaluate("() => ES.ui.session.finish()")
            p.wait_for_selector('.results-done')
            c.eq(p.locator('.chimera-card').count(), 0, 'one invitation a day')
        c.eq(sum(G.game_errors(t), []), [], f'Results {tag}: no errors')
        p.context.close()


def fixed(h, c):
    t, p = open_tab(h, G.longterm_records())
    p.evaluate("() => { const pl = ES.game.daily && ES.game.daily.plan ? ES.game.daily.plan() : null; window.__pl = !!pl; if (pl) ES.game.ui.startPlan(pl); }")
    if p.evaluate('() => window.__pl'):
        drive(p)
        p.wait_for_selector('.results')
        c.ok(p.locator('.set-trace').count() == 0 and p.locator('.glyph-row').count() == 1 and p.locator('[data-day-line]').count() == 0, 'a fixed set opens with its score, without a staircase or an amount')
    p.context.close()


def progress(h, c):
    for who, size, big in (('six', (384, 676), False), ('rich', (384, 676), False), ('rich', (320, 640), False), ('rich', (384, 676), True), ('rich', (1280, 800), False)):
        recs = G.longterm_records()
        t, p = open_tab(h, rich(recs) if who == 'rich' else recs, size)
        if big:
            p.add_style_tag(content='html { font-size: 200%; } :root { --fs-1: 26px; --fs-2: 30px; --fs-3: 34px; --fs-4: 40px; --fs-5: 52px; }')
        tag = f'{who} {size[0]}{" at 200 %" if big else ""}'
        p.evaluate("() => ES.core.router.go('progress')")
        chips = p.locator('[data-progress-chip]')
        tall = 0
        for i in range(chips.count()):
            chips.nth(i).click()
            z = p.evaluate(SIZE)
            tall = max(tall, z['h'])
            c.ok(z['w'] <= z['iw'], f"Progress {tag}, {chips.nth(i).inner_text()}: nothing scrolls sideways", z)
        if size == (384, 676) and not big:
            c.ok(tall <= 1800, f'Progress {tag}: at most 1,800 px on any exercise ({tall})')
        c.eq(p.evaluate(NAMES), [], f'Progress {tag}: everything has a name')
        c.eq(sum(G.game_errors(t), []), [], f'Progress {tag}: no errors')
        if who == 'rich' and size == (384, 676) and not big:
            detail(c, p)
        p.context.close()


def detail(c, p):
    p.click('[data-progress-chip="far"]')
    c.eq(p.get_attribute('[data-progress-chip="far"]', 'aria-pressed'), 'true', 'the chosen exercise is marked')
    c.ok(p.locator('.g-exp-host').inner_text().startswith('Far'), 'and shown')
    c.eq(p.locator('[data-over-time] figure').count(), 0, 'the charts are built when they open')
    p.locator('[data-over-time] summary').focus()
    p.keyboard.press('Enter')
    p.wait_for_selector('[data-over-time] figure')
    c.ok(p.locator('[data-over-time] figure').count() >= 1, 'Over time opens by keyboard and draws the charts')
    p.click('[data-level-rule] summary')
    c.ok('99.5 %' in p.inner_text('[data-level-rule]'), 'how the level is counted', p.inner_text('[data-level-rule]'))
    # every rung, with its Aim
    p.locator('[data-ladder="far.dist"] .g-ladder-top').click()
    p.wait_for_selector('[data-rungs="far.dist"]')
    n = p.evaluate("() => ES.game.marks.ladders('far').filter(l => l.dial === 'dist')[0].rungs.length")
    c.eq(p.locator('[data-rungs="far.dist"] li').count(), n, 'the sheet lists every rung')
    a = p.locator('[data-rungs] [data-aim]')
    if a.count():
        at = a.last.get_attribute('data-aim')
        a.last.click()
        p.wait_for_function("() => ES.core.router.current().name === 'play' || ES.core.router.current().name === 'tutorial'")
        s = p.evaluate("() => { const x = ES.ui.session.currentSet(); return x.exId + '.' + x.plan.aim.dial + '@' + x.plan.aim.at + ' ' + (x.sc && x.sc.aim ? 'aimed' : ''); }")
        c.eq(s, at + ' aimed', 'Aim starts a set at exactly that rung')
        drive(p)
        p.wait_for_selector('.results')
        c.eq(p.get_attribute('.results h1', 'data-held'), 'aim', 'and Results says what it aimed at')
        c.ok(p.locator('[data-aim-line]').count() == 1, 'and how far the rung is', p.inner_text('.results'))
        shot(p, 'set13_aim', True)
        p.evaluate("() => { ES.ui.session.finish(); ES.core.router.go('progress', { ex: 'far' }); }")
    # hear the difference: a clear move, one sentence twice
    p.evaluate("""() => { ES.core.store.update('game', r => { r.first = { 'far.dist': { m: 1, s: 0.3, n: 40, at: Date.now() - 30 * 864e5 } }; r.marks['r:far.dist@8'] = { kind: 'rung', ex: 'far', dial: 'dist', rung: 'far.dist@8', at: 1, c: Date.now() }; });
      ES.core.router.go('home'); ES.core.router.go('progress', { ex: 'far' }); }""")
    p.wait_for_selector('[data-difference-card="far"]')
    p.click('[data-difference="first"]')
    p.wait_for_function("() => /It said|No sound|could not/.test(document.querySelector('[data-difference-status]').textContent)", timeout=30000)
    said = p.inner_text('[data-difference-status]')
    p.click('[data-difference="now"]')
    p.wait_for_function("() => /Playing/.test(document.querySelector('[data-difference-status]').textContent)", timeout=20000)
    c.ok(p.evaluate("() => [...document.querySelectorAll('[data-difference]')].every(b => b.disabled)"), 'the buttons rest while it plays')
    p.wait_for_function("() => /It said|No sound|could not/.test(document.querySelector('[data-difference-status]').textContent)", timeout=30000)
    c.eq(p.inner_text('[data-difference-status]'), said, 'the same sentence at both levels')
    c.ok('It said' in said, 'and its words once it has played', said)
    shot(p, 'set13_progress', True)


def new_player(h, c):
    now = int(time.time() * 1000)
    t, p = open_tab(h, {'profile': {'v': 1, 'createdAt': now, 'welcomeSeen': now - 1000, 'settings': {}}})
    p.evaluate("() => ES.core.router.go('progress')")
    c.ok(p.locator('[data-progress-empty]').count() == 1 and p.locator('[data-progress-chip]').count() == 0, 'a new player: one line says what appears here')
    p.evaluate("""() => { ES.game.shown = (ex) => ex === 'crowd' ? 'with the two voices 6 dB apart' : null; }""")
    p.evaluate(START, ['crowd', 24, None])
    drive(p)
    p.evaluate("() => ES.ui.session.next()")
    drive(p)
    p.evaluate("() => ES.ui.session.finish()")
    p.wait_for_selector('.results-done')
    rows = p.locator('.done-list li').all_inner_texts()
    c.ok('6 dB apart' in rows[0] and len(rows) == 2 and len(rows[1].split('\n')) == 2, 'the first evening ends on what was shown; without a rung, on what the set held', rows)
    p.context.close()


def away(h, c):
    recs = G.longterm_records(int(time.time() * 1000) - 20 * DAY)
    t, p = open_tab(h, recs)
    p.evaluate(START, ['crowd', 6, None])
    p.wait_for_selector('[data-rule="crowd"]')
    c.ok('that voice' in p.inner_text('[data-set-intro]') and p.locator('.trial-body').count() == 0, 'U4: after 20 days away the rule stands before the first call', p.inner_text('[data-set-intro]'))
    p.keyboard.press('Tab')
    p.click('[data-intro-start]')
    p.wait_for_selector('.trial-body')
    p.evaluate("() => { ES.ui.session.finish(); }")
    p.context.close()
    t, p = open_tab(h, G.longterm_records())
    p.evaluate(START, ['crowd', 6, None])
    p.wait_for_selector('.trial-body')
    c.eq(p.locator('[data-rule]').count(), 0, 'U4: a player who was here yesterday gets no rule')
    p.context.close()


def offline(h, c):
    t, p = open_tab(h, G.longterm_records())
    lazy = p.evaluate("() => ES.ui.packGate.missing({ exId: 'crowd', plan: { packs: 'all' } })")
    if not lazy:
        c.warn('C-13: this page loads every pack, nothing to miss')
        p.context.close()
        return
    p.route('**/audio/pack-*.js', lambda r: r.abort())
    p.evaluate(START, ['crowd', 6, {'packs': 'all'}])
    p.wait_for_selector('[data-pack-gate="failed"]', timeout=30000)
    c.ok(p.locator('[data-gate-present]').count() == 1 and p.locator('[data-gate-retry]').count() == 1 and p.locator('[data-gate-skip]').count() == 1, 'C-13: play with these, try again or skip')
    p.click('[data-gate-present]')
    p.wait_for_function("() => { const b = document.querySelector('.trial-body'); return b && ['listen', 'answer'].includes(b.getAttribute('data-state')); }", timeout=30000)
    s = p.evaluate("() => { const x = ES.ui.session.currentSet(); return [x.plan.packs, x.sc.packs]; }")
    c.eq(s, ['present', 'present'], 'C-13: the set plays with the packs that are loaded')
    drive(p)
    p.wait_for_selector('.results')
    c.ok(p.locator('.set-trace').count() == 1, 'C-13: and ends like any set')
    p.context.close()


def run(h):
    c = Checks('set13')
    G.build_page()
    for f in (results, fixed, progress, new_player, away, offline):
        try:
            f(h, c)
        except Exception as e:
            c.ok(False, f'{f.__name__} runs to its end', str(e)[:600])
    return c
