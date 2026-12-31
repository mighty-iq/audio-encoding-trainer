"""Shell follow-ups of brief fix-1 (2026-12-03; requests 18:53 and 19:19 UTC), on the real app:
  - the learner keeps its Seek Trace record across a reload (the engine's load keeps `trace`, the store merges it by
    `at`), and Home shows the Seek weeks row to a player who opted in;
  - Home's list names Seasons once the game registers it, and the shared card holds the Daily minute;
  - the week stands in one line (1.3; its words belong to js/ui/widgets.js weekLine);
  - Home fits 360×640 without sideways scroll with the new cards.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py fix1      Outputs: tests/out/fix1/*.png. MIT licence."""
import time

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
    tab = new_tab(h.browser, viewport=(360, 640), real=True, init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': DONE, 'cards': {'mix.asked': 1}},
        # one finished session: before it 1.3's Home shows the plan and the list only (K34)
        'log': {'v': 1, 'sessions': [{'id': 's1', 'start': int(time.time() * 1000) - 90000000, 'end': int(time.time() * 1000) - 89000000, 'activeMs': 900000, 'mode': 'edge', 'answered': 24, 'sets': [{'ex': 'crowd', 'n': 24, 'correct': 18}]}]}}))
    pg = tab.page
    # over http like Pages: on file:// headless Chromium sometimes starts a reloaded page with empty storage (even keys
    # set with a plain setItem are gone), which would test the browser, not the app
    pg.goto(h.base + '/index.html')
    wait_ready(pg, 30000)
    close_sheets(pg)
    wk = pg.evaluate("() => { const n = document.querySelector('[data-home-week]'); return n && n.textContent; }")
    c.ok(wk and 'session' in wk, 'week: one line with this week\'s sessions', wk)
    c.ok(pg.locator('[data-due="seek-weeks"]').count() == 0, 'no Seek weeks row for a player who did not opt in')
    rows = pg.evaluate("() => [...document.querySelectorAll('[data-index-link]')].map(a => a.getAttribute('data-index-link'))")
    c.ok('season' in rows and 'daily' not in rows and rows[0] == 'exercises' and rows[-1] == 'about' and pg.locator('[data-shared="daily"]').count() == 1,
         'the other pages by name; the Daily minute stands in the card of shared plays (1.3 S6)', rows)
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
    card = pg.evaluate("() => { const n = document.querySelector('[data-due=\"seek-weeks\"]'); return n && n.textContent; }")
    c.ok(card and 'Seek weeks' in card and 'of 120' in card and 'this week' in card, 'Home: the Seek weeks row for a player who opted in', card)
    pg.click('[data-due="seek-weeks"]')
    c.ok(pg.locator('.sheet [data-seek-weeks-card] .btn').count() == 1, 'and its button in a sheet')
    pg.keyboard.press('Escape')
    # the game's weekly plan: 3 sittings
    pg.evaluate("() => { const G = ES.game; G.core.update(function (r) { G.rhythm.setPlan(r, 3, Date.now()); }); }")
    home_again(pg)
    wk = pg.evaluate("() => { const n = document.querySelector('[data-home-week]'); return n && n.textContent; }")
    c.ok(wk and pg.evaluate("() => ES.game.rhythm.status().n") == 3, 'week: the line stands with a plan of 3 too', wk)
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
