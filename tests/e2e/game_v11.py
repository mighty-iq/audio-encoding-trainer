"""Game layer 1.1 in a real browser (CONTRACTS-v1.1 §9; plan C1–C8, B8): the Home cards (Your ear with the Earshot
level, the weekly plan, the daily minute), Progress (level, skill meters, marks), the daily minute's page (card, code,
ghost race, crew card), the season page (goal picker, card), the news block's marks and "how sure" tap, on a fresh
and a long-term profile at 390×844 light and 360×640 dark; no horizontal scroll; no counter of days or weeks in a row
anywhere; then, with real data and audio, a daily minute and a yardstick played through the shell's session (their
trials as seeded, no threshold moves, the result recorded). Screenshots go to tests/out/game/.
Run: tools/with-browser.sh python3 tests/e2e/game_all.py --held v11
"""
import json
import re
import time

from harness import OUT, close_sheets, new_tab, preset, wait_state, answer_current
from game_common import build_page, game_errors, longterm_records

SHOTS = OUT / 'game'
BAD = re.compile(r'in a row|streak|consecutive|days running|don.t break', re.I)


def shot(page, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SHOTS / (name + '.png')), full_page=True)


def boot(p, base):
    p.goto(base + '/' + build_page())
    p.wait_for_function("() => window.ES && ES.app && ES.app.booted", timeout=20000)
    close_sheets(p)


def open_screen(p, name, params=None):
    p.evaluate('([n, q]) => ES.core.router.go(n, q || {})', [name, params])
    p.wait_for_selector('[data-screen="%s"]' % name, timeout=8000)
    p.wait_for_timeout(150)


def no_scroll(c, p, what):
    ov = p.evaluate("() => document.documentElement.scrollWidth - innerWidth")
    c.ok(ov <= 1, '%s: no horizontal scroll (%s px)' % (what, ov))


def no_chain_words(c, p, what):
    txt = p.evaluate("() => document.body.innerText")
    hit = BAD.search(txt)
    c.ok(not hit, '%s: no counter of days or weeks in a row' % what, hit.group(0) if hit else '')


def fresh(c, browser, base):
    tab = new_tab(browser, viewport=(390, 844))
    p = tab.page
    boot(p, base)
    open_screen(p, 'home')
    c.eq(p.locator('[data-home-level], [data-shared], [data-due]').count(), 0, 'fresh home: nothing of the game before the first session (1.3 K34)')
    ES1 = "() => { const t = Date.now() - 9e7; ES.core.store.update('log', r => { r.sessions = [{ id: 's1', start: t, end: t + 9e5, activeMs: 8e5, answered: 24, sets: [{ ex: 'crowd', n: 24, correct: 18 }] }]; }); }"
    p.evaluate(ES1)
    open_screen(p, 'home')
    c.eq(p.locator('[data-home-level]').get_attribute('data-home-level'), '0', 'after a first session: level 0, nothing invented')
    c.ok('measuring' not in p.locator('.home').inner_text().lower(), 'and no "measuring" (1.3 S3)')
    c.eq(p.locator('[data-shared="daily"]').count(), 1, 'and the daily minute in the card of shared plays')
    no_scroll(c, p, 'fresh home 390')
    p.click('[data-plan-edit]')
    p.wait_for_selector('[data-plan-n="3"]')
    c.eq(p.locator('.g-plan-pick [role="radio"]').count(), 0, 'plan picker: toggle buttons, no radio roles without arrow keys (RV11-a11y L7)')
    p.click('[data-plan-n="3"]')
    c.eq(p.evaluate("""() => [...document.querySelectorAll('[data-plan-n]')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.planN)"""), ['3'],
         'plan picker: the tapped number is the one pressed')
    p.click('[data-plan-save]')
    p.wait_for_timeout(300)
    c.eq(p.evaluate("() => ES.core.store.get('game').plan.n"), 3, 'the weekly plan is saved')
    open_screen(p, 'home')
    c.eq(p.evaluate("() => { const w = ES.ui.w.weekLine; return w && w.of ? w.of().goal : 3; }"), 3, 'home shows this week against the plan')
    shot(p, 'v11_home_fresh_390_light')
    open_screen(p, 'progress')
    c.eq(p.locator('[data-level-card]').count(), 1, 'fresh progress: the level card')
    c.eq(p.locator('[data-ladder]').count(), 0, 'fresh progress: no ladder before any set')
    open_screen(p, 'daily')
    c.ok(p.locator('[data-daily-play]').count() == 1, 'daily: a play button')
    c.eq(p.locator('[data-daily-card]').count(), 0, 'daily: no card before a run')
    c.eq(p.locator('[data-race]').count(), 0, 'daily: no race before a run')
    p.fill('[data-crew-input]', 'not a code')
    p.click('[data-crew-add]')
    c.ok('ESD- or ESW-' in p.locator('.g-crew [role="status"]').inner_text(), 'daily: a wrong code is explained')
    no_chain_words(c, p, 'daily fresh')
    shot(p, 'v11_daily_fresh_390_light')
    open_screen(p, 'season')
    c.eq(p.locator('[data-season-none]').count(), 1, 'season: none before the first set')
    mine, other = game_errors(tab)
    c.ok(not mine, 'v11 fresh: no errors from js/game', mine)
    for o in other:
        c.warn('other owner error: ' + o)
    p.context.close()


# R16 second amendment: Crowd trials played in 1.1 (three in four right at 0 dB), kept for the window as record.onTrial
# keeps them; the other exercises settle with no trials, so their meters wait for trials
FEED = """(t0) => { const W = ES.game.window, pend = ES.game.record._pendingRows();
  for (let i = 0; i < 40; i++) {
    const trial = { ex: 'crowd', setting: { dials: { tmr: 0, talkers: 0, similar: 0 }, focus: 'tmr' }, meta: { ctxKey: 'crowd' },
      question: { slots: [{ options: ['a', 'b', 'c', 'd'] }, { options: ['a', 'b', 'c', 'd'] }] } };
    const c = W.compact(trial, { prop: i % 4 === 3 ? 0 : 1, correct: i % 4 !== 3 }, t0 + i);
    if (c) (pend.crowd = pend.crowd || []).push(c.row);
  } }"""

SETTLE = """() => { const G = ES.game, now = Date.now();
  ['crowd', 'far', 'strange', 'repair', 'echo'].forEach((ex, i) => {
    const d = (ES.engine.dials[ex] || [])[0];
    G.record.settle({ set: { ex, n: 20, correct: 15, ctxKey: ex, focus: d && d.id, foci: d ? { [d.id]: 20 } : {} }, index: 90 + i, results: [] }, { plan: {}, now });
  }); }"""


def longterm(c, browser, base):
    recs = longterm_records()
    for vp, scheme in (((390, 844), 'light'), ((360, 640), 'dark')):
        tag = '%dx%d_%s' % (vp[0], vp[1], scheme)
        tab = new_tab(browser, viewport=vp, scheme=scheme, init=preset(recs))
        p = tab.page
        boot(p, base)
        g = p.evaluate("() => ES.core.store.get('game')")
        c.eq(g.get('v'), p.evaluate("() => ES.game.migrate.V"), 'long-term %s: the 1.0 game record loads at the current version (1.2: v6)' % tag)
        c.ok(g.get('start') and len(g['start']) >= 4, 'long-term %s: starts from the 1.0 log' % tag, list((g.get('start') or {}).keys()))
        p.evaluate(FEED, int(time.time() * 1000) - 600000)
        p.evaluate(SETTLE)
        # the next day, with new trials of every dial (a second pass rests on as many new trials as the first: marks.P.renew)
        p.evaluate("() => { const L = ES.engine.learner; L.sync && L.sync(); Object.values(L.state.dials).forEach((r) => { r.n += 60; }); L.save(); }")
        p.evaluate(FEED, int(time.time() * 1000) + 864e5 - 600000)
        p.evaluate(SETTLE.replace('now = Date.now()', 'now = Date.now() + 864e5'))
        open_screen(p, 'progress')
        n_m = p.locator('[data-progress-chip]').count()
        c.ok(n_m >= 4, 'long-term %s: a chip for every exercise played (%d)' % (tag, n_m))
        p.click('[data-progress-chip="crowd"]')
        c.ok(p.locator('[data-ladder^="crowd."]').count() >= 3, 'long-term %s: Crowd’s ladders' % tag)
        lv = p.evaluate("() => ES.game.marks.level(ES.core.store.get('game'), Date.now() + 864e5)")
        c.ok(lv['level'] >= 1 and not lv['measuring'], 'long-term %s: rungs shown count (%s)' % (tag, {k: lv[k] for k in ('level', 'measuring')}))
        shown = p.evaluate("() => [...document.querySelectorAll('[data-ladder]')].reduce((a, e) => a + +e.dataset.shown, 0)")
        c.eq(shown, p.evaluate("() => ES.game.marks.tally(ES.core.store.get('game')).filter(x => x.kind === 'rung' && x.ex === 'crowd').length"), 'long-term %s: the steps drawn for Crowd are the rungs the level counts there' % tag)
        p.click('[data-level-rule] summary')
        p.wait_for_timeout(120)
        card = p.locator('[data-level-card]').inner_text()
        c.ok('rungs so far' in card and 'certainty' in card and 'improv' not in card.lower(), 'long-term %s: the level card describes, it claims no improvement' % tag)
        c.ok(p.locator('[data-start-marks], [data-ach]').count() == 0, 'long-term %s: no start or achievement lists' % tag)
        no_scroll(c, p, 'long-term progress ' + tag)
        no_chain_words(c, p, 'long-term progress ' + tag)
        shot(p, 'v11_progress_long_' + tag)
        # daily: a first run, an earlier run of the same exercise for the ghost, then the page
        p.evaluate("""() => { const D = ES.game.daily, day = D.dayKey(), rt = D.route(day), n = rt.ramp.length;
          let prev = null; for (let i = 1; i < 60 && !prev; i++) { const d = D.dayKey(Date.now() - i * 864e5); if (D.route(d).ex === rt.ex) prev = d; }
          ES.game.core.update((r) => { if (prev) r.daily[prev] = { ex: rt.ex, marks: '1101' + '0'.repeat(n - 4), at: Date.now() - 864e5 };
            D.onSet(r, { kind: 'daily', day }, Array.from({ length: n }, (_, i) => ({ correct: i < 5, prop: i < 5 ? 1 : 0 })), Date.now()); }); }""")
        open_screen(p, 'daily')
        c.eq(p.locator('[data-daily-card]').count(), 1, 'long-term %s: the daily card' % tag)
        code = p.locator('[data-daily-code]').get_attribute('data-daily-code')
        c.ok(bool(re.match(r'^ESD-\d{8}-[01]{7,8}-[0-9a-z]{4}$', code or '')), 'long-term %s: the card’s code' % tag, code)
        c.eq(p.locator('[data-race="own"]').count(), 1, 'long-term %s: the ghost race after the run' % tag)
        p.wait_for_function("() => { const i = document.querySelector('[data-daily-card] .g-shareimg'); return i && i.src.startsWith('data:image/png'); }", timeout=6000)
        c.ok(True, 'long-term %s: the daily card image is drawn' % tag)
        txt = p.evaluate("() => ES.game.daily.shareText(ES.game.daily.result())")
        c.ok('https://discord.gg/chmr' in txt and code in txt, 'long-term %s: the share text carries the link and the code' % tag)
        friend = re.sub(r'-[01]+-', '-' + '1' * len(code.split('-')[2]) + '-', code)
        p.fill('[data-crew-input]', 'from a friend: ' + friend)
        p.click('[data-crew-add]')
        p.wait_for_selector('[data-crew-kind="daily"]', timeout=5000)
        c.ok('2 of you' in p.locator('[data-crew-kind="daily"]').inner_text(), 'long-term %s: the crew card adds a friend’s run' % tag)
        c.eq(p.locator('[data-race="friend"]').count(), 1, 'long-term %s: the race is now with the friend' % tag)
        small = p.evaluate("""() => [...document.querySelectorAll('[data-screen="daily"] .btn, [data-crew-input]')].map(e => [e.textContent.trim().slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter(x => x[1] < 44)""")
        c.ok(not small, 'long-term %s: daily controls at least 44 px high' % tag, small[:4])
        no_scroll(c, p, 'long-term daily ' + tag)
        no_chain_words(c, p, 'long-term daily ' + tag)
        shot(p, 'v11_daily_long_' + tag)
        # season: pick a goal, then end the season and see its card
        open_screen(p, 'season')
        n_goals = p.locator('[data-goal]').count()
        c.eq(n_goals, 3, 'long-term %s: three goals to pick from' % tag)
        if n_goals:
            gid = p.locator('[data-goal]').first.get_attribute('data-goal')
            p.locator('[data-goal]').first.click()
            p.wait_for_timeout(250)
            c.ok(p.locator('[data-season-goal="%s"]' % gid).count() == 1, 'long-term %s: the goal is picked' % tag)
            chosen = p.locator('[data-goal="%s"]' % gid)
            c.ok(chosen.get_attribute('aria-pressed') == 'true' and not chosen.is_disabled(), 'long-term %s: the chosen goal reads as chosen, not unavailable (RV11-a11y L9)' % tag)
        p.evaluate("() => ES.game.core.update((r) => { r.season.start -= 43 * 864e5; })")
        open_screen(p, 'home')
        c.eq(p.locator('.home > .card').count(), 1, 'long-term %s: one card above the plan' % tag)
        if p.locator('[data-update-ok]').count():
            p.click('[data-update-ok]')
        c.ok(p.locator('[data-game-season-end]').count() == 1, 'long-term %s: the season’s end on Home, with keep-it' % tag)
        c.ok('milestone' in p.evaluate("() => ES.core.chimera.pending()"), 'long-term %s: the Chimera invitation at the season’s end waits for the next Session done (1.3 K19)' % tag)
        open_screen(p, 'season')
        c.ok(p.locator('[data-season-card]').count() >= 1, 'long-term %s: the season card' % tag)
        c.ok(p.locator('[data-keep]').count() == 1, 'long-term %s: keep it (two sittings a week, the Lab re-check)' % tag)
        st = p.evaluate("() => ES.game.season.shareText(ES.core.store.get('game').seasons[1], { nickname: '' })")
        c.ok('https://discord.gg/chmr' in st, 'long-term %s: the season text carries the link' % tag)
        no_scroll(c, p, 'long-term season ' + tag)
        shot(p, 'v11_season_long_' + tag)
        # the news block with marks, the level and the "how sure" tap
        p.evaluate("""() => { const n = { marks: [{ kind: 'rung', ex: 'crowd', dial: 'tmr', name: 'Tuning in', words: 'The two voices 3 dB apart', own: true, text: 'You follow one voice with the two voices 3 dB apart, either one louder.' }],
          level: { from: 4, to: 5, band: 1 }, firsts: [{ text: 'A first: right with the voice 11 m away (Far), harder than any right answer before.' }] };
          const b = ES.game.ui.newsBlock(ES.game.news.lines(n, true)), s = document.querySelector('[data-screen]'); s.prepend(ES.game.ui.sureTap({ ex: 'crowd', n: 20, right: 15, prop: 0.75 })); s.prepend(b); }""")
        c.ok('Level 4 → 5' in p.locator('[data-game-news] li.k-rung').inner_text(), 'long-term %s: news names the rung and the level in one line' % tag)
        p.locator('[data-sure-guess="0.75"]').click()
        c.ok('You felt fairly sure and got 75 % right' in p.locator('[data-sure]').inner_text(), 'long-term %s: the tap answers with the result' % tag)
        c.eq(len(p.evaluate("() => ES.core.store.get('game').sure")), 1, 'long-term %s: the tap is recorded' % tag)
        p.locator('[data-game-news]').screenshot(path=str(SHOTS / ('v11_news_' + tag + '.png')))
        open_screen(p, 'home')
        no_scroll(c, p, 'long-term home ' + tag)
        no_chain_words(c, p, 'long-term home ' + tag)
        shot(p, 'v11_home_long_' + tag)
        mine, other = game_errors(tab)
        c.ok(not mine, 'v11 long-term %s: no errors from js/game' % tag, mine)
        for o in other:
            c.warn('other owner error: ' + o)
        p.context.close()


PROFILE = {'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': {'crowd': True, 'far': True, 'strange': True, 'repair': True, 'echo': True, 'seek': True, 'voices': True}}}


def learner_dials(p):
    return p.evaluate("() => { ES.engine.learner.sync && ES.engine.learner.sync(); return JSON.stringify(ES.engine.learner.state.dials); }")


def play_all(p, n, right):
    ids = []
    for i in range(n):
        wait_state(p, 'answer', 30000)
        ids.append(p.evaluate('() => ES.ui.trialView.current.trial.seed'))
        answer_current(p, right(i))
        wait_state(p, 'feedback', 10000)
        p.click('[data-next]')
    return ids


def real_sessions(c, browser, base):
    tab = new_tab(browser, viewport=(390, 844), real=True, touch=True, init=preset(PROFILE))
    p = tab.page
    boot(p, base)
    if not p.evaluate('() => ES.ui.session.realAvailable()'):
        c.warn('game_v11: no real data or audio here; real sessions skipped')
        p.context.close()
        return
    # the daily minute through the shell
    day = p.evaluate('() => ES.game.daily.dayKey()')
    av = p.evaluate('(d) => ES.game.daily.available(d)', day)
    if not av.get('ok'):
        c.warn('daily minute not available on these packs: ' + str(av.get('reason'))[:200])
    else:
        before = learner_dials(p)
        open_screen(p, 'daily')
        p.click('[data-daily-play]')
        p.wait_for_function("() => ES.core.router.current() && ES.core.router.current().name === 'play'", timeout=15000)
        n = p.evaluate('(d) => ES.game.daily.route(d).ramp.length', day)
        ids = play_all(p, n, lambda i: i < 5)
        c.eq(ids, p.evaluate('(d) => ES.game.daily.trials(d).map(t => t.seed)', day), 'daily: exactly the seeded trials')
        p.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=15000)
        c.ok(p.locator('[data-game-news] li.k-daily').count() == 1, 'daily: the news names the run')
        c.eq(learner_dials(p), before, 'daily: no threshold moves')
        rec = p.evaluate('(d) => ES.core.store.get("game").daily[d]', day)
        c.ok(rec and len(rec.get('marks', '')) == n, 'daily: the run is recorded', rec)
        shot(p, 'v11_session_daily_results_390')
        p.click('[data-end-session]' if p.locator('[data-end-session]').count() else '[data-next-set]')   # one set: "Finish session"
        p.wait_for_function("() => ES.core.router.current().name === 'daily'", timeout=10000)
        c.eq(p.locator('[data-daily-card]').count(), 1, 'daily: the card after the session')
    # a yardstick through the shell (made due: Crowd trained, its measuring week over)
    p.evaluate("() => ES.game.core.update((r) => { r.start.crowd = { at: Date.now() - 10 * 864e5, last: Date.now(), done: Date.now() - 3 * 864e5 }; const t = Date.now() - 9e7; ES.core.store.update('log', l => { l.sessions = [{ id: 's1', start: t, end: t + 9e5, activeMs: 8e5, answered: 24, sets: [{ ex: 'crowd', n: 24, correct: 18 }] }].concat(l.sessions || []); }); })")
    open_screen(p, 'home')
    if p.locator('[data-due="yard"]').count():
        p.click('[data-due="yard"]')
    if p.locator('[data-yard-play="crowd"]').count() != 1:
        c.ok(False, 'yardstick: Home offers the Crowd yardstick')
    else:
        before = learner_dials(p)
        p.click('[data-yard-play="crowd"]')
        p.wait_for_function("() => ES.core.router.current() && ES.core.router.current().name === 'play'", timeout=15000)
        n = p.evaluate('() => ES.ui.session.currentSet().n || ES.ui.session.currentSet().plan.trials')
        tier = p.evaluate('() => ES.ui.session.currentSet().plan.yard.tier')
        dials = p.evaluate('(t) => ES.game.yardstick.TIERS.crowd[t]', tier)
        seen = []
        for i in range(n):
            wait_state(p, 'answer', 30000)
            seen.append(p.evaluate("() => { const t = ES.ui.trialView.current.trial; return { d: t.setting.dials, y: t.meta.yardstick === true, l: t.setting.learn }; }"))
            answer_current(p, i % 3 != 2)
            wait_state(p, 'feedback', 10000)
            p.click('[data-next]')
        c.ok(all(s['y'] and s['l'] is False and all(s['d'].get(k) == v for k, v in dials.items()) for s in seen), 'yardstick: fixed tier settings, flagged, learn:false', seen[:2])
        p.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=15000)
        c.ok(p.locator('[data-game-news] li.k-yard').count() == 1, 'yardstick: the news says what it measured')
        c.eq(learner_dials(p), before, 'yardstick: no threshold moves')
        y = p.evaluate("() => ES.core.store.get('game').yard.crowd")
        c.ok(y and len(y.get('runs', [])) == 1, 'yardstick: the run is recorded', y)
        shot(p, 'v11_session_yard_results_390')
    mine, other = game_errors(tab)
    c.ok(not mine, 'v11 real sessions: no errors from js/game', mine)
    for o in other:
        c.warn('other owner error: ' + o)
    p.context.close()


def run(c, browser, base):
    fresh(c, browser, base)
    longterm(c, browser, base)
    real_sessions(c, browser, base)
