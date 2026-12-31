"""1.3 (ui13a): Home, My mix and Settings (plan X1 to X5, S6, S9, P7, P5c, C-17, C-20; checks 12, 14 and 16's Home part).
- Check 12, the browser's half (K5): the chips on Home against the sets of the session that Start begins, for a new player and
  one of six weeks, also after "Not tonight", after a change of the mix and after the page came back to another plan.
- What stands on Home and in which order, for a new player, before the second session, and after six weeks.
- The switch: goals, a third More asks who makes room, the last two that are on stay; every tap shows at once; undo.
- Heights on 384 × 676: Home at most 1,500 px, My mix at most 1,400 px. No sideways scroll at 320 px, at 200 % zoom (a
  360 px phone) and with letters twice the size. Keyboard: the switch, the sheet, the focus after it.
Needs data/ and audio/."""
import json
import time

from harness import Checks, ROOT, new_tab, wait_ready, preset, close_sheets
import game_common as G

NOW = int(time.time() * 1000)
DAY = 86400000
TUT = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}
WIDE = """() => { const w = innerWidth; return { sw: document.scrollingElement.scrollWidth, w, bad: [...document.querySelectorAll('#app *')].filter(e => {
  const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && !e.closest('.sr-only') && !e.closest('svg'); }).slice(0, 4).map(e => e.className) }; }"""
CLIP = """() => [...document.querySelectorAll('#app p, #app span, #app strong, #app h1, #app h2, #app button, #app a')].filter(e => {
  const s = getComputedStyle(e); return s.overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 && !e.closest('.sr-only') && e.clientWidth > 1; }).slice(0, 4).map(e => e.className + ': ' + e.textContent.slice(0, 30))"""
CHIPS = "() => [...document.querySelectorAll('[data-plan-ex]')].map(b => b.dataset.planEx)"


def one_session(ago=DAY):
    t = NOW - ago
    return {'v': 1, 'sessions': [{'id': 's1', 'start': t - 1200000, 'end': t, 'activeMs': 1100000, 'mode': 'edge', 'answered': 24, 'plan': 1, 'sets': [{'ex': 'crowd', 'n': 24, 'correct': 18}]}]}


def prof(**kw):
    p = {'v': 1, 'createdAt': NOW - 60 * DAY, 'welcomeSeen': NOW - 1000, 'tutorials': dict(TUT), 'settings': {}}
    p.update(kw)
    return p


def page(h, recs, size=(384, 676), **kw):
    tab = new_tab(h.browser, size, 'dark', init=preset(recs), real=True, **kw)
    tab.page.goto(h.base + '/index.html')
    wait_ready(tab.page)
    close_sheets(tab.page)
    tab.page.wait_for_selector('.home')
    return tab, tab.page


def errors(c, tab, where):
    mine, other = tab.split()
    c.ok(not mine and not other, where + ': no page errors', (mine + other)[:3])


def go(pg, name):
    pg.evaluate("(n) => ES.core.router.go(n, {}, { reset: true })", name)
    pg.wait_for_timeout(200)


def started(pg):
    """Start, and what the session holds: its planned sets, a morning check set apart."""
    pg.click('[data-start]')
    pg.wait_for_function("() => ES.ui.session.active()", timeout=15000)
    st = pg.evaluate("""() => { const s = ES.ui.session.state(); return { sets: s.sets.map(x => ({ ex: x.exId, n: x.n, check: !!x.plan.check, kind: x.plan.kind })), log: { lead: s.log.lead || null, mix: s.log.mix, minutes: s.log.minutes, plan: s.log.plan } }; }""")
    pg.evaluate("() => { ES.ui.session.abandon({ discard: true }); }")
    return st


def same(c, chips, counts, st, what):
    order, n = [], {}
    for s in st['sets']:
        if s['check']:
            continue
        if s['ex'] not in order:
            order.append(s['ex'])
        n[s['ex']] = n.get(s['ex'], 0) + s['n']
    c.eq(order, chips, what + ': the chips are the exercises that Start plays, in that order')
    if counts:                                     # a new player's chips carry no numbers yet
        c.eq([n.get(x) for x in chips], counts, what + ': and the numbers on them are the numbers played')


def nums(pg):
    return pg.evaluate("() => [...document.querySelectorAll('[data-plan-ex] .plan-n')].map(e => parseInt(e.textContent, 10))")


def plan_equals_played(h, c):
    for tag, recs in (('new player', {'profile': prof()}), ('one session', {'profile': prof(), 'log': one_session()}), ('six weeks', G.longterm_records())):
        tab, pg = page(h, recs)
        chips, counts = pg.evaluate(CHIPS), nums(pg)
        c.ok(1 <= len(chips) <= 3, tag + ': one to three chips', chips)
        same(c, chips, counts, started(pg), tag)
        go(pg, 'home')
        c.eq(pg.evaluate(CHIPS), chips, tag + ': leaving a session without an answer changes nothing in the plan')
        # Not tonight, from the chip's sheet
        out = chips[-1]
        pg.click(f'[data-plan-ex="{out}"]')
        pg.wait_for_selector('.sheet-mix')
        pg.click('[data-not-tonight]')
        pg.wait_for_selector('[data-skipped]')
        after, counts = pg.evaluate(CHIPS), nums(pg)
        c.ok(out not in after and after, tag + ': "Not tonight" takes it out', after)
        c.eq([x for x in after if x in chips], [x for x in chips if x != out], tag + ': the others stay')
        same(c, after, counts, started(pg), tag + ', after Not tonight')
        go(pg, 'home')
        c.eq(pg.evaluate(CHIPS), after, tag + ': still so when Home opens again')
        pg.click('[data-unskip]')
        c.eq(pg.evaluate(CHIPS), chips, tag + ': "Bring back" gives the first plan again')
        # a change of the mix, from the sheet
        pg.click(f'[data-plan-ex="{chips[0]}"]')
        pg.click('.sheet-mix [data-value="off"]')
        c.eq(pg.get_attribute('.sheet-mix [data-value="off"]', 'aria-pressed'), 'true', tag + ': the switch shows Off at once')
        pg.click('.sheet-mix .sheet-actions .btn')
        pg.wait_for_timeout(100)
        after, counts = pg.evaluate(CHIPS), nums(pg)
        c.ok(chips[0] not in after and after, tag + ': an exercise turned Off leaves the plan', after)
        st = started(pg)
        same(c, after, counts, st, tag + ', after a change of the mix')
        c.ok(st['log']['plan'] == 1 and st['log']['mix'] == 'off:' + chips[0] and st['log']['minutes'] == 20, tag + ': the log entry carries the plan, the mix and the minutes', st['log'])
        errors(c, tab, tag)
        pg.context.close()


def stale(h, c):
    """K28: a page left open draws the chips again when it is seen again, and once more at the tap."""
    tab, pg = page(h, {'profile': prof(), 'log': one_session()})
    a = pg.evaluate(CHIPS)
    pg.evaluate("(ex) => ES.core.store.update('profile', r => { r.settings.mix = ES.engine.mix.set(ES.engine.mix.of(r.settings), ex, 'off', Date.now()).mix; })", a[0])
    c.eq(pg.evaluate(CHIPS), a, 'left open: the old chips stand')
    pg.evaluate("() => window.dispatchEvent(new Event('focus'))")
    b = pg.evaluate(CHIPS)
    c.ok(a[0] not in b, 'seen again: the chips follow the plan', b)
    pg.evaluate("(ex) => ES.core.store.update('profile', r => { r.settings.mix = ES.engine.mix.set(ES.engine.mix.of(r.settings), ex, 'off', Date.now()).mix; })", b[0])
    st = started(pg)
    c.ok(b[0] not in [s['ex'] for s in st['sets']], 'at the tap: the session plays the plan of now', st['sets'])
    errors(c, tab, 'left open')
    pg.context.close()


def new_player(h, c):
    tab, pg = page(h, {'profile': prof(tutorials={})})
    c.eq(pg.locator('.home > .card, .home-cards, [data-home-level], [data-aim], [data-shared], [data-one-exercise]').count(), 0, 'new player: header, plan, Start and the list only (K34)')
    b = pg.evaluate("() => { const r = document.querySelector('[data-start]').getBoundingClientRect(); return { b: r.bottom, ih: innerHeight }; }")
    c.ok(b['b'] < b['ih'], 'new player: Start is on the first screen', b)
    c.ok(pg.locator('[data-first-time]').count() == 1, 'new player: says that tonight takes a little longer')
    n = pg.evaluate("() => document.querySelector('.home-hero').innerText.trim().split(/\\s+/).length")
    c.ok(n <= 25, f'check 16: a new player reads at most 25 words down to Start ({n})')
    pg.click('[data-index-link="exercises"]')
    pg.wait_for_selector('[data-mix-goals]')
    c.eq(pg.locator('[data-forecast]').count(), 0, 'new player: no forecast before the first session')
    errors(c, tab, 'new player')
    pg.context.close()


def question(h, c):
    recs = {'profile': prof(), 'log': one_session()}
    tab, pg = page(h, recs)
    c.eq(pg.locator('[data-mix-question]').count(), 1, 'X5: one question before the second session')
    c.eq(pg.locator('.home > .card').count(), 1, 'X5: and no other card above the plan')
    pg.click('[data-mix-question] [data-mix-goal="loud"]')
    pg.wait_for_function("() => !document.querySelector('[data-mix-question]')")
    m = pg.evaluate("() => { const p = ES.core.store.peek('profile'); return { k: ES.engine.mix.key(ES.engine.mix.of(p.settings)), asked: !!p.cards['mix.asked'] }; }")
    c.eq(m, {'k': 'more:conversation,crowd', 'asked': True}, 'X5: the goal is saved and the question marked')
    pg.reload(); wait_ready(pg); close_sheets(pg)
    c.eq(pg.locator('[data-mix-question]').count(), 0, 'X5: it never comes again')
    pg.context.close()
    tab, pg = page(h, recs)
    pg.click('[data-mix-skip]')
    pg.wait_for_function("() => !document.querySelector('[data-mix-question]')")
    c.ok(pg.evaluate("() => { const p = ES.core.store.peek('profile'); return !p.settings.mix && !!p.cards['mix.asked']; }"), 'X5: Skip leaves the mix alone and is the end of it')
    two = one_session(); two['sessions'].append(dict(two['sessions'][0], id='s2', start=NOW - 3600000, end=NOW - 2000000))
    pg.context.close()
    tab, pg = page(h, {'profile': prof(), 'log': two})
    c.eq(pg.locator('[data-mix-question]').count(), 0, 'X5: not after the second session')
    errors(c, tab, 'question')
    pg.context.close()


def six_weeks(h, c):
    tab, pg = page(h, G.longterm_records())
    c.eq(pg.locator('[data-update-card]').count(), 1, 'S9: the card for a player from an earlier version')
    c.ok('20' in pg.inner_text('[data-update-card]'), 'S9: it names the session length as it reads now', pg.inner_text('[data-update-card]'))
    hh = pg.evaluate("() => document.scrollingElement.scrollHeight")
    c.ok(hh <= 1500, f'check 14: Home is at most 1,500 px high on 384 × 676 with the card ({hh})')
    order = pg.evaluate("""() => [['card', '[data-update-card]'], ['chips', '[data-plan-ex]'], ['start', '[data-start]'], ['mix', '[data-one-exercise]'], ['level', '[data-home-level]'], ['shared', '[data-home-shared]'], ['week', '[data-home-week]'], ['due', '.home-due'], ['list', '.index']]
      .map(([k, s]) => [k, (e => e ? Math.round(e.getBoundingClientRect().top + scrollY) : null)(document.querySelector(s))])""")
    c.ok(all(y is not None for _, y in order) and [y for _, y in order] == sorted(y for _, y in order), 'S6: the order of Home', order)
    c.eq(pg.evaluate("() => [...document.querySelectorAll('[data-shared]')].map(e => e.dataset.shared)"), ['daily', 'weekly', 'wild'], 'S6: one card with the three shared plays')
    c.ok(1 <= pg.locator('[data-due]').count() <= 2, 'S6: at most two due rows')
    c.eq(pg.locator('.home .g-home, .home .venue, .home .today, .home .card.week').count(), 0, 'S6: the cards of 1.2 are gone')
    t = pg.inner_text('.home')
    c.ok('measuring' not in t.lower() and '±' not in t, 'C-19: no "measuring" and no ± on Home')
    bad = [w for w in ('trial', 'sitting', 'dial', 'overnight', 'threshold', 'estimate', 'fresh ears') if w in t.lower()]
    c.eq(bad, [], 'words: none of the builders’ words on Home')
    c.ok(pg.locator('[data-opens="overnight"]').count() == 1 and 'morning check' in pg.inner_text('[data-opens]').lower(), 'C-20: the morning check stands with tonight’s plan')
    pg.click('[data-update-ok]')
    pg.wait_for_function("() => !document.querySelector('[data-update-card]')")
    c.ok(pg.evaluate("() => !!ES.core.store.peek('profile').cards.update13"), 'S9: OK ends it')
    # Aim
    aim = pg.locator('[data-aim]')
    if c.ok(aim.count() == 1, 'S4: "Aim at it" beside the next rung'):
        aim.click()
        pg.wait_for_function("() => ES.ui.session.active()", timeout=15000)
        s = pg.evaluate("() => ES.ui.session.state().sets.map(x => [x.plan.kind, x.plan.aim])")
        c.ok(len(s) == 1 and s[0][0] == 'aim' and s[0][1], 'S4: it starts one set at that rung', s)
        go(pg, 'home')
        c.ok(pg.locator('[data-resume-session]').count() == 1 and pg.locator('[data-plan-ex], .home > .card').count() == 0, 'a running session: Resume in place of the plan, no card above it')
        pg.evaluate("() => ES.ui.session.abandon({ discard: true })")
        go(pg, 'home')
    # the due row opens a sheet or a page; the weekly plan
    pg.click('[data-plan-edit]')
    pg.click('[data-plan-n="3"]')
    pg.click('[data-plan-save]')
    pg.wait_for_timeout(200)
    c.ok(pg.evaluate("() => ES.game.rhythm.status().n") == 3, 'the weekly plan opens from the week’s line and saves')
    errors(c, tab, 'six weeks')
    pg.context.close()


def my_mix(h, c):
    recs = G.longterm_records()
    recs['profile']['cards'] = {'update13': 1}
    tab, pg = page(h, recs)
    pg.click('[data-one-exercise]')
    pg.wait_for_selector('.mix-seg')
    hh = pg.evaluate("() => document.scrollingElement.scrollHeight")
    c.ok(hh <= 1400, f'check 14: My mix is at most 1,400 px high on 384 × 676 ({hh})')
    c.eq(pg.evaluate("() => [...document.querySelectorAll('[data-ex-row]')].map(r => r.dataset.exRow)"), ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation'], 'every exercise by name')
    c.eq(pg.locator('[data-forecast-i]').count(), 4, 'X4: the next four sessions')
    first = pg.evaluate("() => [...document.querySelectorAll('[data-forecast-i=\"0\"] [data-fc-ex]')].map(e => e.dataset.fcEx)")
    c.eq(first, pg.evaluate("() => ES.ui.mix.plan().exercises.map(x => x.ex)"), 'X4: the first of them is tonight’s plan')
    key = "() => ES.engine.mix.key(ES.engine.mix.of(ES.core.store.peek('profile').settings))"
    press = "(ex) => document.querySelector('.ex-row .mix-seg[data-mix-ex=\"' + ex + '\"] [aria-pressed=\"true\"]').dataset.value"
    pg.click('[data-mix-goal="loud"]')
    c.eq([pg.evaluate(key), pg.evaluate(press, 'crowd'), pg.evaluate(press, 'conversation')], ['more:conversation,crowd', 'more', 'more'], 'X2: a goal fills the switches')
    c.ok('Crowd' in pg.inner_text('[data-forecast-text]'), 'X4: the sentence follows', pg.inner_text('[data-forecast-text]'))
    lead = pg.evaluate("() => [...document.querySelectorAll('[data-forecast-i]')].filter(r => r.querySelector('.is-more')).length")
    c.ok(lead >= 2, 'X1: More is felt: in at least two of the four sessions', lead)
    # a third More
    far = '.ex-row .mix-seg[data-mix-ex="far"] '
    pg.click(far + '[data-value="more"]')
    pg.wait_for_selector('.sheet-swap')
    pg.click('.sheet-swap [data-mix-swap=""]')
    c.eq(pg.evaluate(key), 'more:conversation,crowd', 'a third More: leaving the question changes nothing')
    c.eq(pg.evaluate(press, 'far'), 'on', 'and the switch shows what holds')
    pg.click(far + '[data-value="more"]')
    pg.click('.sheet-swap [data-mix-swap="crowd"]')
    pg.wait_for_function("() => document.querySelector('.ex-row .mix-seg[data-mix-ex=\"far\"] [data-value=\"more\"]').getAttribute('aria-pressed') === 'true'")
    c.eq([pg.evaluate(key), pg.evaluate(press, 'crowd')], ['more:conversation,far', 'on'], 'one tap says who makes room')
    c.eq(pg.locator('.goal[aria-pressed="true"]').count(), 0, 'a mix of one’s own shows no goal')
    pg.click('[data-mix-goal="all"]')
    c.eq(pg.evaluate(key), '', 'Everything puts it back')
    # the last two stay on
    for ex in ('far', 'strange', 'repair', 'echo', 'seek', 'voices'):
        pg.click(f'.ex-row .mix-seg[data-mix-ex="{ex}"] [data-value="off"]')
    pg.click('.ex-row .mix-seg[data-mix-ex="crowd"] [data-value="off"]')
    pg.wait_for_selector('.toast')
    c.ok('two stay on' in pg.inner_text('#toasts') and pg.evaluate(press, 'crowd') == 'on', 'the last two stay on, and it says why', pg.inner_text('#toasts'))
    off = set(pg.evaluate("() => [...document.querySelectorAll('[data-fc-ex]')].map(e => e.dataset.fcEx)"))
    c.ok(off <= {'crowd', 'conversation'}, 'X4: what is Off is in no session', off)
    # by hand, still one tap
    pg.click('[data-ex-play="far"]')
    pg.wait_for_function("() => ES.ui.session.active()", timeout=15000)
    c.eq(pg.evaluate("() => ES.ui.session.state().sets.map(s => s.exId)"), ['far'], 'an exercise that is Off still plays by hand')
    pg.evaluate("() => ES.ui.session.abandon({ discard: true })")
    go(pg, 'exercises')
    # keyboard
    b = pg.locator('.ex-row .mix-seg[data-mix-ex="far"] [data-value="on"]')
    b.focus(); pg.keyboard.press('Enter')
    c.ok(pg.evaluate(press, 'far') == 'on' and pg.evaluate("() => document.activeElement.dataset.value") == 'on', 'keyboard: Enter picks and the focus stays')
    pg.click('[data-ex-help="repair"]')
    pg.wait_for_selector('.sheet')
    c.ok('bet' in pg.inner_text('.sheet').lower(), 'How it works holds what it bets on')
    errors(c, tab, 'My mix')
    pg.context.close()


def sheet_keys(h, c):
    tab, pg = page(h, {'profile': prof(cards={'mix.asked': 1}), 'log': one_session()})
    ex = pg.evaluate(CHIPS)[0]
    pg.focus(f'[data-plan-ex="{ex}"]'); pg.keyboard.press('Enter')
    pg.wait_for_selector('.sheet-mix')
    pg.focus('.sheet-mix [data-value="more"]'); pg.keyboard.press('Space')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(100)
    c.ok(pg.evaluate("() => { const a = document.activeElement; return !!a && (a.hasAttribute('data-plan-ex') || a.hasAttribute('data-start')); }"), 'keyboard: after the sheet the focus is on the plan', pg.evaluate("() => document.activeElement.outerHTML.slice(0, 80)"))
    c.eq(pg.evaluate("(ex) => ES.ui.mix.state(ex)", ex), 'more', 'keyboard: the switch in the sheet works')
    pg.click(f'[data-plan-ex]')
    pg.click('[data-mix-help]')
    pg.wait_for_selector('.sheet-help')
    c.eq(pg.locator('.sheet').count(), 1, 'How it works takes the place of the sheet')
    errors(c, tab, 'sheet')
    pg.context.close()


def settings(h, c):
    tab, pg = page(h, {'profile': prof(settings={'mode': 'edge'}), 'log': one_session()})
    go(pg, 'settings')
    c.eq(pg.evaluate("() => [...document.querySelectorAll('[aria-label=\"Session length\"] .seg-btn')].map(b => +b.dataset.value)"), pg.evaluate("() => ES.engine.planner.MINUTES.choices"), 'P5c: the lengths are the planner’s')
    c.eq(pg.get_attribute('[aria-label="Session length"] [aria-pressed="true"]', 'data-value'), '20', 'P5c: 20 minutes by default')
    t = pg.inner_text('[data-challenge-text]')
    c.ok(pg.evaluate("(t) => [ES.engine.model.target, ES.engine.challenge.HARD.target].every(x => t.includes(Math.round(x * 100) + ' %'))", t), 'P7: the numbers are the engine’s', t)
    pg.click('[aria-label="Challenge"] [data-value="hard"]')
    c.eq(pg.evaluate("() => ES.core.store.peek('profile').settings.challenge"), 'hard', 'P7: Hard is stored')
    pg.click('[aria-label="Challenge"] [data-value="normal"]')
    c.eq(pg.evaluate("() => 'challenge' in ES.core.store.peek('profile').settings"), False, 'P7: Normal leaves no mark')
    # Focus on an exercise that is Off
    pg.evaluate("""() => { const R = ES.lab.records, ids = Object.keys(ES.lab.probes); let hit = null;
      for (const id of ids) { R.setFocus(id); const o = ES.ui.sessionInfo.planOptions({ mode: 'focus' }), t = ES.engine.controller.targetOf(o.lab, o.headphones); if (t) { hit = t.ex; break; } }
      ES.core.store.update('profile', r => { r.settings.mode = 'focus'; if (hit) r.settings.mix = ES.engine.mix.set(null, hit, 'off', Date.now()).mix; }); window.__hit = hit; }""")
    ex = pg.evaluate("() => window.__hit")
    if c.ok(bool(ex), 'K44: a Focus target for the test'):
        go(pg, 'home')
        c.eq(pg.locator('[data-note="focus-off"] [data-focus-on]').count(), 1, 'K44: Home says that Focus’s exercise is Off and offers to turn it on')
        go(pg, 'settings')
        pg.click('[data-focus-on]')
        pg.wait_for_function("() => !document.querySelector('[data-focus-on]')")
        c.eq(pg.evaluate("(ex) => ES.ui.mix.state(ex)", ex), 'on', 'K44: one tap in Settings turns it on')
    errors(c, tab, 'settings')
    pg.context.close()


def sizes(h, c):
    recs = G.longterm_records()
    for tag, size, big in (('320 px', (320, 640), False), ('200 % zoom on a 360 px phone', (180, 338), False), ('letters twice the size', (384, 676), True)):
        for who, r in (('new', {'profile': prof(tutorials={})}), ('six weeks', recs)):
            tab, pg = page(h, r, size=size)
            for name in ('home', 'exercises', 'settings'):
                go(pg, name)
                if big:
                    pg.evaluate("() => [['--fs-1', 26], ['--fs-2', 30], ['--fs-3', 34], ['--fs-4', 48], ['--fs-5', 72]].forEach(x => document.documentElement.style.setProperty(x[0], x[1] + 'px'))")
                    pg.wait_for_timeout(100)
                w = pg.evaluate(WIDE)
                c.ok(w['sw'] <= w['w'] and not w['bad'], f'C-17: {name}, {who}, {tag}: nothing leaves the screen', w)
                cut = [x for x in pg.evaluate(CLIP) if not x.startswith('head-title')]
                c.eq(cut, [], f'C-17: {name}, {who}, {tag}: no text is cut off')
            pg.context.close()
    # 44 px targets on the three screens
    tab, pg = page(h, recs, touch=True)
    for name in ('home', 'exercises'):
        go(pg, name)
        small = pg.evaluate("""() => [...document.querySelectorAll('#app button, #app a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5; }).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().height))""")
        c.eq(small, [], f'{name}: every target is at least 44 px high')
    pg.context.close()


def run(h):
    c = Checks('home13')
    if not (ROOT / 'data' / 'manifest.js').exists():
        c.warn('no voice data: skipped')
        return c
    for fn in (plan_equals_played, stale, new_player, question, six_weeks, my_mix, sheet_keys, settings, sizes):
        try:
            fn(h, c)
        except Exception as e:  # a broken step fails its own check, the others still run
            c.ok(False, fn.__name__ + ' ran to its end', repr(e)[:400])
    return c
