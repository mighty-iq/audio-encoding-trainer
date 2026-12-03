"""Shell follow-ups of brief fix-1 (2026-12-03; requests 18:53 and 19:19 UTC), on the real app:
  - the learner keeps its Seek Trace record across a reload (the engine's load keeps `trace`, the store merges it by
    `at`), and Home shows the Seek weeks card to a player who opted in;
  - Home's index lists Daily minute and Seasons once the game registers those screens;
  - the week card follows the player's own weekly plan from the game ("Your plan: 3 sessions"), else 4–5 a week;
  - Home fits 360×640 without sideways scroll with the new cards.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py fix1      Outputs: tests/out/fix1/*.png. MIT licence."""
from harness import OUT, Checks, new_tab, wait_ready, close_sheets, preset

DONE = {k: True for k in ('crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'demo')}
SYNC = "() => { const L = ES.engine.learner; if (L && L.sync) L.sync(); }"


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def home_again(pg):
    pg.evaluate("() => { ES.core.router.go('settings'); ES.core.router.go('home'); }")
    pg.wait_for_selector('.home .home-cards', timeout=8000)


def home(h, c):
    tab = new_tab(h.browser, viewport=(360, 640), real=True, init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': DONE}}))
    pg = tab.page
    # over http like Pages: on file:// headless Chromium sometimes starts a reloaded page with empty storage (even keys
    # set with a plain setItem are gone), which would test the browser, not the app
    pg.goto(h.base + '/index.html')
    wait_ready(pg, 30000)
    close_sheets(pg)
    wk = pg.evaluate("() => { const n = document.querySelector('.card.week'); return n && { plan: n.getAttribute('data-week-plan'), text: n.textContent }; }")
    c.ok(wk and wk['plan'] == '' and 'Four or five' in wk['text'], 'week card: without a plan, four or five sessions a week', wk)
    c.ok(pg.locator('[data-seek-weeks-card]').count() == 0, 'no Seek weeks card for a player who did not opt in')
    rows = pg.evaluate("() => [...document.querySelectorAll('[data-index-link]')].map(a => a.getAttribute('data-index-link'))")
    c.ok('daily' in rows and 'season' in rows and rows.index('daily') > rows.index('progress') and rows[-1] == 'about',
         'index: Daily minute and Seasons listed (the game registers both screens)', rows)
    txt = pg.inner_text('nav.index')
    c.ok('One minute, the same for everyone today' in txt and 'Six-week chapters with a goal you pick' in txt, 'index: their one-line descriptions', txt[-300:])
    # Seek weeks on through the engine's own record, saved; then a reload reads it back
    saved = pg.evaluate("""() => { const T = ES.engine.items.seek.trace, L = ES.engine.learner; if (L.sync) L.sync(); const st = T.load(L);
      st.weeks = { on: true, goal: 120, since: '2026-12-01' }; st.n = 3; st.at = Date.now(); T.save(L, st); const ok = L.save(); ES.core.store.flush();
      return { ok: ok, raw: (localStorage.getItem('earshot.v1.learner') || '').indexOf('"trace":{"seek"'), url: location.href }; }""")
    pg.reload()
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate(SYNC)
    got = pg.evaluate("""() => { const s = ES.core.store.peek('learner'), m = ES.engine.learner.state;
      return { stored: !!(s.trace && s.trace.seek), mem: !!(m.trace && m.trace.seek), weeks: m.trace && m.trace.seek && m.trace.seek.weeks, n: m.trace && m.trace.seek && m.trace.seek.n }; }""")
    c.ok(got['stored'] and got['mem'] and got['weeks'] and got['weeks'].get('on') is True and got['weeks'].get('goal') == 120 and got['n'] == 3,
         'Seek Trace: the record survives a reload, stored and in the learner', dict(got, before=saved))
    home_again(pg)
    card = pg.evaluate("() => { const n = document.querySelector('.home-cards [data-seek-weeks-card]'); return n && n.textContent; }")
    c.ok(card and 'Seek weeks' in card and 'of 120' in card and 'this week' in card, 'Home: the Seek weeks card for a player who opted in', card)
    # the game's weekly plan: 3 sittings
    pg.evaluate("() => { const G = ES.game; G.core.update(function (r) { G.rhythm.setPlan(r, 3, Date.now()); }); }")
    home_again(pg)
    wk = pg.evaluate("""() => { const n = document.querySelector('.card.week'); return n && { plan: n.getAttribute('data-week-plan'), text: n.textContent,
      segs: n.querySelectorAll('.wr-seg').length, extra: n.querySelectorAll('.wr-seg.is-extra').length, label: n.querySelector('.week-ring').getAttribute('aria-label') }; }""")
    c.ok(wk and wk['plan'] == '3' and 'Your plan: 3 sessions' in wk['text'] and wk['segs'] == 5 and wk['extra'] == 2 and 'your plan is 3' in wk['label'],
         'week card: the player’s plan from the game (3 sittings), the ring marks the rest as extra', wk)
    m = pg.evaluate("() => { const se = document.scrollingElement; return { sw: se.scrollWidth, iw: innerWidth }; }")
    c.ok(m['sw'] <= m['iw'] + 1, 'Home at 360 px: no sideways scroll with the new cards', m)
    OUT.joinpath('fix1').mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(OUT / 'fix1' / 'home-360.png'), full_page=True)
    errors(c, tab, 'home')
    pg.context.close()


def run(h):
    c = Checks('fix1')
    for part in (home,):
        try:
            part(h, c)
        except Exception as e:  # one part crashing is one failure with its reason
            c.ok(False, f'{part.__name__} crashed', repr(e)[:400])
    return c
