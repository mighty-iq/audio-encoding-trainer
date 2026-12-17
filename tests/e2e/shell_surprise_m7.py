"""1.2 M7 fix round (fixE12): stop and Off reach the running set, and the stop's screens.
- After "Stop surprises" the line that says so stays between the trials of that set; the focus moves to it; no toast
  covers Next (RV12-play M2, L2); the later trials of the set and session carry no surprise (RV12-code H1, H2).
- Pause offers "Stop surprises" while surprises can come (RV12-play M6, FRESH-12 M5), and it works mid-trial.
- Off in Settings during a set reaches its next trial (RV12-code H2).
- A pressure run that could not score says why before it starts and is offered as practice (FRESH-12 H1).
At 390×844 and 640×360, real data and audio. Run: tools/with-browser.sh python3 tests/e2e/run_all.py surprise_m7"""
from harness import Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, shot, preset

DAY = 'Thu Dec 10 2026'
TUTORIALS = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}


def profile(mode='full', extra=None):
    sp = {'mode': mode, 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': 'daisy', 'unlocked': {'crowd': DAY, 'far': DAY}}
    sp.update(extra or {})
    return {'v': 2, 'welcomeSeen': 1, 'tutorials': TUTORIALS, 'settings': {'volumeSet': 1, 'surprise': sp}}


# a Crowd set of `n` trials with a surprise planned on every trial after the first (the plan the engine made, forced)
START = """(n) => { ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: n }, { exId: 'crowd', trials: 3 }] }; }; ES.ui.session.start(); }"""
FORCE = """() => { const s = ES.ui.session.currentSet(); if (!s || !s.sc || !s.sc.set.ev) return false;
  for (let i = s.results.length + 1; i < s.n; i++) s.sc.set.ev.at[i] = 1; return true; }"""
EV_NOW = "() => { const t = ES.ui.trialView.current && ES.ui.trialView.current.trial; return !!(t && t.audio && t.audio.events && t.audio.events.length); }"
TOASTS = "() => Array.from(document.querySelectorAll('#toasts .toast')).filter((t) => t.getBoundingClientRect().height > 0).length"


def boot(h, size, prof):
    tab = new_tab(h.browser, viewport=size, real=True, touch=True, init=preset({'profile': prof}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    return tab, pg


def to_feedback(pg):
    wait_state(pg, 'answer', 60000)
    answer_current(pg, True)
    wait_state(pg, 'feedback', 10000)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=20000)


def next_trial(pg):
    pg.click('[data-next]', timeout=5000)


def errors(c, tab, what):
    mine, other = tab.split()
    c.ok(not mine, f'{what}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{what}: error from {who}: {text}')


def stop_stays(h, c, size):
    tag = f'stop {size[0]}x{size[1]}'
    tab, pg = boot(h, size, profile())
    pg.evaluate(START, 7)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(pg.evaluate(FORCE), f'{tag}: the set plans surprises')
    to_feedback(pg)
    next_trial(pg)                                            # trial 2: a surprise
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(pg.evaluate(EV_NOW), f'{tag}: trial 2 carries a surprise')
    to_feedback(pg)
    btn = pg.locator('[data-surprise-stop]')
    c.ok(btn.count() == 1 and btn.is_visible(), f'{tag}: the stop control between trials')
    btn.click()
    pg.wait_for_timeout(250)
    c.eq(pg.locator('[data-surprise-stopped]').count(), 1, f'{tag}: the line says surprises are off')
    c.ok(pg.evaluate("() => !!(document.activeElement && document.activeElement.hasAttribute('data-surprise-stopped'))"), f'{tag}: the focus is on that line (RV12-play L2)')
    c.eq(pg.evaluate(TOASTS), 0, f'{tag}: no toast over Next (RV12-play M2)')
    c.ok(pg.locator('[data-surprise-stopped] [data-surprise-settings]').count() == 1, f'{tag}: a link to the surprise settings beside it')
    shot(pg, f'm7-stopped-{size[0]}x{size[1]}')
    for k in (3, 4):
        next_trial(pg)
        wait_state(pg, ['listen', 'answer'], 60000)
        c.ok(not pg.evaluate(EV_NOW), f'{tag}: trial {k} has no surprise after the stop')
        to_feedback(pg)
        c.eq(pg.locator('[data-surprise-stopped]').count(), 1, f'{tag}: trial {k}: the line stays until the set ends')
        c.eq(pg.locator('[data-surprise-stop]').count(), 0, f'{tag}: trial {k}: no stop button any more')
    info = pg.evaluate("() => ({ off: ES.ui.session.eventsOff(), stops: (ES.core.store.get('profile').settings.surprise.stops || []).length })")
    c.ok(info['off'] and info['stops'] == 1, f'{tag}: off for the session, one stop logged', info)
    errors(c, tab, tag)
    pg.context.close()


def pause_stop(h, c, size):
    tag = f'pause {size[0]}x{size[1]}'
    tab, pg = boot(h, size, profile())
    pg.evaluate(START, 6)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(pg.evaluate(FORCE), f'{tag}: the set plans surprises')
    to_feedback(pg)
    next_trial(pg)
    pg.wait_for_function(EV_NOW, timeout=60000)
    wait_state(pg, ['listen', 'answer', 'loading', 'prime', 'cue'], 60000)
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    sb = pg.locator('[data-pause-stop-surprises]')
    c.ok(sb.count() == 1 and sb.is_visible(), f'{tag}: Pause offers Stop surprises while they can come')
    shot(pg, f'm7-pause-{size[0]}x{size[1]}')
    sb.click()
    pg.wait_for_timeout(300)
    c.eq(pg.locator('.sheet-pause').count(), 0, f'{tag}: the sheet closes')
    c.ok(pg.evaluate("() => ES.ui.session.eventsOff()"), f'{tag}: surprises off for the session')
    c.eq(pg.evaluate("() => (ES.core.store.get('profile').settings.surprise.stops || []).length"), 1, f'{tag}: logged as a stop (a safety signal)')
    to_feedback(pg)
    c.eq(pg.locator('[data-surprise-stopped]').count(), 1, f'{tag}: the feedback says surprises are off')
    next_trial(pg)
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(not pg.evaluate(EV_NOW), f'{tag}: the next trial has no surprise')
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    c.eq(pg.locator('[data-pause-stop-surprises]').count(), 0, f'{tag}: once stopped, Pause no longer offers it')
    pg.locator('[data-resume]').click()
    errors(c, tab, tag)
    pg.context.close()
    # surprises off: Pause has no stop
    tab, pg = boot(h, size, profile('off'))
    pg.evaluate(START, 3)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, ['listen', 'answer'], 60000)
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    c.eq(pg.locator('[data-pause-stop-surprises]').count(), 0, f'{tag}: with surprises Off, Pause has no stop')
    pg.locator('[data-resume]').click()
    pg.context.close()


def off_midset(h, c):
    tag = 'off mid-set'
    tab, pg = boot(h, (390, 844), profile())
    pg.evaluate(START, 6)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(pg.evaluate(FORCE), f'{tag}: the set plans surprises')
    to_feedback(pg)
    pg.evaluate("() => ES.ui.surprise.save({ mode: 'off' })")          # what Settings writes, during the set
    for k in (2, 3):
        next_trial(pg)
        wait_state(pg, ['listen', 'answer'], 60000)
        st = pg.evaluate("() => { const s = ES.ui.session.currentSet(); return { ev: !!(ES.ui.trialView.current.trial.audio.events || []).length, planned: ES.engine.events.planned(s.sc.set, s.sc.i) }; }")
        c.ok(not st['ev'] and not st['planned'], f'{tag}: trial {k} carries none and none is planned', st)
        to_feedback(pg)
        c.eq(pg.locator('[data-surprise-stop]').count(), 0, f'{tag}: trial {k}: no stop button with surprises Off')
    errors(c, tab, tag)
    pg.context.close()


# FRESH-12 H1: a Soft player whose gentlest surprises cost more words than a set may lose (the cost at its cap)
COSTLY = """() => { const r1 = { r: 1, since: 1, d: '', at: Date.now(), n: 16, h: Array.from({ length: 16 }, () => [0.2, 0.8, 1]), last: [], k: { siren: 9, cheer: 7 }, pv: 2 };
  ES.core.store.update('learner', (r) => { r.ev = Object.assign({}, r.ev, { crowd: r1, far: JSON.parse(JSON.stringify(r1)), repair: JSON.parse(JSON.stringify(r1)), conversation: JSON.parse(JSON.stringify(r1)) }); r.first = Date.now() - 9 * 864e5; });
  const lr = ES.engine.learner; if (lr && lr.state) { lr.state.ev = JSON.parse(JSON.stringify(ES.core.store.get('learner').ev)); lr.state.first = Date.now() - 9 * 864e5; } }"""


def pressure_check(h, c):
    tag = 'pressure check'
    tab, pg = boot(h, (390, 844), profile('soft'))
    pg.evaluate(COSTLY)
    pg.evaluate("() => ES.core.router.go('pressure')")
    pg.wait_for_selector('[data-screen="pressure"]', timeout=8000)
    pg.wait_for_selector('[data-pressure-act]', timeout=15000)
    cannot = pg.locator('[data-pressure-cannot]')
    c.ok(cannot.count() == 1, f'{tag}: a run that could not score says why before it starts')
    if cannot.count():
        c.ok(cannot.get_attribute('data-pressure-cannot') in ('floor', 'tail', 'few', 'none'), f'{tag}: the reason', cannot.get_attribute('data-pressure-cannot'))
        c.ok(len(cannot.inner_text()) > 40, f'{tag}: in words', cannot.inner_text()[:120])
    c.eq(pg.locator('[data-pressure-start]').get_attribute('data-pressure-start'), 'practice', f'{tag}: offered as practice only')
    shot(pg, 'm7-pressure-cannot')
    errors(c, tab, tag)
    pg.context.close()
    # a fresh Soft player: the counted run is open, no reason shown
    tab, pg = boot(h, (390, 844), profile('soft'))
    pg.evaluate("() => { ES.core.store.update('learner', (r) => { r.first = Date.now() - 9 * 864e5; }); if (ES.engine.learner && ES.engine.learner.state) ES.engine.learner.state.first = Date.now() - 9 * 864e5; }")
    pg.evaluate("() => ES.core.router.go('pressure')")
    pg.wait_for_selector('[data-pressure-act]', timeout=15000)
    c.eq(pg.locator('[data-pressure-cannot]').count(), 0, f'{tag}: fresh Soft player: no reason line')
    c.eq(pg.locator('[data-pressure-start]').get_attribute('data-pressure-start'), 'counted', f'{tag}: fresh Soft player: the counted run')
    errors(c, tab, tag + ' fresh')
    pg.context.close()


def run(h):
    c = Checks('surprise_m7')
    for size in ((390, 844), (640, 360)):
        stop_stays(h, c, size)
        pause_stop(h, c, size)
    off_midset(h, c)
    pressure_check(h, c)
    return c
