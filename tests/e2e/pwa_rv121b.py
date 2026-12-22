#!/usr/bin/env python3
"""Checks of the second review round of 1.2.1 (RV121b), beside pwa_install.py, whose helpers they use:
  keys    the browser's own Back after a modifier key on its own, in a set and in a Lab check-in (code M2);
  offer   no offer between two sets with two finished sessions (L5), nor after the browser's own dialog was answered or
          the page was open (L1); no note about the installation between two sets (L7);
  old     a history entry that a version before 1.2.1 left below the app's first one (L3);
  tabs    Update now while another tab saves the sounds (L2);
  away    a long time away: the results stay, a session that waited for more than 12 hours stays (L4); 30 minutes; the
          notice at 200 % zoom (play L2);
  move    the iPhone move: a diary is something to move (play M1), training in the app before the import costs nothing
          (play H1), a window in a set takes nothing of the import back (code I-3), the welcome's two ways weigh the same, "is being added" does not stay for ever (play L4).
  tools/with-browser.sh python3 tests/e2e/pwa_rv121b.py [--held] [part ...]"""
import contextlib
import json
import pathlib
import shutil
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import harness as H      # noqa: E402
import pwa as P          # noqa: E402
import pwa_install as I  # noqa: E402

AWAY = """() => { const set = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange')); }; ES.core.pwa.AWAY_MS = 0; window.__here = 1; set('hidden'); set('visible'); }"""
MARK = "() => JSON.parse(localStorage.getItem('earshot.v1.$install'))"


def check_keys(c, pw, base):
    for where in ('set', 'lab'):
        r = I.RealBack(pw)
        page = r.page
        try:
            P.open_app(page, base + '/')
            if where == 'set':
                page.evaluate(I.two_sets())
                H.wait_state(page, ['answer', 'listen', 'loading', 'prime', 'cue'], 20000)
                page.locator('.trial-bar .tb-mid').click()
            else:
                page.evaluate('() => { ES.core.router.go("lab"); }')
                page.wait_for_timeout(200)
                page.evaluate("() => { ES.lab.runner.start([{ probe: 'matrix' }], 'extra'); }")
                page.locator('[data-lab-start]').click()
                page.wait_for_function("() => { const s = ES.lab.runner.state(); return s && ['loading', 'listen', 'answer', 'cue'].includes(s.state); }", timeout=20000)
                page.locator('.trial-bar .tb-mid, .trial-bar').first.click(position={'x': 4, 'y': 4})
            page.wait_for_timeout(200)
            name = 'play' if where == 'set' else 'probe'
            got = [(r.back(), r.quiet(I.WHERE))[1]]
            for key in ('Alt', 'Control', 'Shift'):
                page.keyboard.press(key)
            page.wait_for_timeout(200)
            got.append((r.back(), r.quiet(I.WHERE))[1])
            c.eq(got, [name + '+sheet', name], f'M2: {where}: Back, then Alt, Control and Shift on their own, then Back: paused, going on')
        finally:
            r.close()


def check_offer(c, browser, base):
    # two sessions finished before, the browser ready: the next session is not disturbed between its sets
    t = I.tab(browser, I.ANDROID, n=2)
    page = t.page
    P.open_app(page, base + '/')
    page.evaluate(I.EVENT)
    page.evaluate(I.two_sets())
    I.play_set(page, 2)
    c.eq([page.evaluate('() => [ES.core.router.current().name, ES.ui.session.active()]'), I.note(page).count()], [['results', True], 0], 'L5: two finished sessions, the browser ready: no offer on the results between two sets')
    page.evaluate("() => window.dispatchEvent(new Event('appinstalled'))")
    page.wait_for_timeout(300)
    c.eq(page.inner_text('#toasts').strip(), '', 'L7: installed meanwhile: no note about it between two sets')
    page.evaluate('() => { ES.ui.session.next(); }')
    I.play_set(page, 2)
    c.eq(page.inner_text('#toasts').strip(), '', 'L7: nor on the results of the last set')
    page.evaluate('() => { ES.ui.session.next(); }')
    c.ok(P.until(lambda: 'Earshot is installed' in page.inner_text('#toasts'), timeout=5), 'play N1: but when the session is over', page.inner_text('#toasts'))
    page.evaluate("() => { document.getElementById('toasts').textContent = ''; }")
    I.go(page, 'home')
    page.wait_for_timeout(300)
    c.eq(page.inner_text('#toasts').strip(), '', 'play N1: once')
    page.context.close()

    for answer in ('dismissed', 'accepted'):
        t = I.tab(browser, I.ANDROID, n=2)
        page = t.page
        P.open_app(page, base + '/')
        page.evaluate(I.EVENT)                                            # the offer waits for a change of screen
        I.go(page, 'install')
        c.ok(page.evaluate(MARK)['at'] > 0, 'L1: the page opened while the offer waits: that was the one time')
        page.locator('[data-install]').click()
        page.evaluate(f"() => window.__choose('{answer}')")
        page.wait_for_timeout(150)
        I.go(page, 'home')
        I.go(page, 'progress')
        c.eq(I.note(page).count(), 0, f'L1: the browser’s dialog {answer} on the page: no offer after it')
        page.context.close()

    t = I.tab(browser, I.ANDROID, n=1)                                    # one session: the page alone uses nothing up …
    page = t.page
    P.open_app(page, base + '/')
    page.evaluate(I.EVENT)
    I.go(page, 'install')
    c.eq(page.evaluate(MARK)['at'], 0, 'L1: the page opened before two sessions uses nothing up')
    page.locator('[data-install]').click()                                # … a no to the browser does
    page.evaluate("() => window.__choose('dismissed')")
    page.wait_for_timeout(150)
    page.evaluate("() => ES.hooks.emit('session:done', { session: {}, demo: false, empty: false })")
    page.evaluate(I.EVENT)
    I.go(page, 'home')
    I.go(page, 'progress')
    c.eq([I.note(page).count(), page.evaluate(MARK)['done']], [0, 2], 'L1: but a no to the browser’s dialog is an answer: no offer after the second session')
    page.context.close()


def check_old(c, browser, base):
    old = ("if (!sessionStorage.getItem('t.old')) { sessionStorage.setItem('t.old', '1'); history.replaceState(null, '', '#home'); history.pushState(null, '', '#install'); }")
    t = I.tab(browser, I.ANDROID, n=2, init=(old,))
    page = t.page
    page.goto(base + '/')
    H.wait_ready(page)
    H.close_sheets(page)
    page.wait_for_timeout(300)
    page.evaluate('() => { history.back(); }')                            # the install page to Home
    page.wait_for_timeout(400)
    page.evaluate('() => { history.back(); }')                            # to the old version's entry: nothing to see
    page.wait_for_timeout(400)
    c.eq(page.evaluate('() => [ES.core.router.current().name, ES.core.backkey.state().at]'), ['home', 0], 'L3: Back onto an entry from before 1.2.1: Home, and it counts as the first')
    page.locator('.home h1').click()
    page.wait_for_timeout(1300)
    c.ok(page.evaluate("() => !!(window.ES && ES.core && ES.core.router.current().name === 'home')"), 'L3: a tap that opens nothing leaves the player where they are', page.url)
    page.locator('[data-index-link="settings"]').click()
    page.wait_for_timeout(300)
    page.evaluate('() => { history.back(); }')
    page.wait_for_timeout(500)
    c.eq(page.evaluate("() => window.ES ? ES.core.router.current().name : location.href"), 'home', 'L3: and Back from Settings leads Home')
    page.context.close()


def check_tabs(c, browser, site, server, lazy, publish):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, user_agent=I.ANDROID, has_touch=True, is_mobile=True)
    ctx.add_init_script(P.FORCE)
    ctx.add_init_script(H.preset(I.records(2)))
    a, b = H.Tab(ctx.new_page()).page, H.Tab(ctx.new_page()).page
    P.open_app(a, server.base + '/')
    P.until(lambda: a.evaluate('() => ES.core.pwa.state().saved'), timeout=60)
    a.reload()
    H.wait_ready(a)
    H.close_sheets(a)
    P.open_app(b, server.base + '/#install')
    v = publish('RV121b L2')
    a.evaluate('() => { ES.core.pwa.update(); }')
    c.ok(P.until(lambda: a.evaluate('() => ES.core.pwa.state().waiting') and b.evaluate('() => ES.core.pwa.state().waiting'), timeout=60), 'L2: both tabs know that a version waits')
    server.srv.hold = {f: 3.0 for f in lazy}
    b.evaluate("() => { ES.core.pwa.fill('asked'); }")
    b.wait_for_timeout(1200)
    c.ok(b.evaluate('() => !!ES.core.pwa.state().filling'), 'L2: the other tab is saving the sounds')
    I.go(a, 'install')
    took = P.through_reload(a, lambda: a.locator('[data-app-update]').click(), timeout=40)
    c.ok(took and took < 12 and P.until(lambda: P.worker_version(a) == v, timeout=10), f'L2: Update now in the first starts the new version all the same ({took or 0:.1f} s)', P.worker_version(a))
    server.srv.hold = {}
    ctx.close()


def check_away(c, browser, server, publish):
    t = I.tab(browser, I.ANDROID, n=2, worker=True)
    page = t.page
    P.open_app(page, server.base + '/')
    c.eq(page.evaluate('() => ES.core.pwa.AWAY_MS'), 30 * 60000, 'a long time away is 30 minutes')
    P.until(lambda: page.evaluate('() => ES.core.pwa.state().saved'), timeout=60)
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    publish('RV121b L4')
    page.evaluate('() => { ES.core.pwa.update(); }')
    c.ok(P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=60), 'a version waits')
    stays = lambda: (page.evaluate(AWAY), page.wait_for_timeout(1500), page.evaluate('() => [window.__here || 0, ES.core.router.current().name, ES.core.pwa.state().starting]'))[2]
    page.evaluate("() => { ES.ui.session.start({ sets: [{ exId: 'crowd', trials: 2, packs: 'first', listen: false }] }); }")
    I.play_set(page, 2)
    page.evaluate('() => { ES.ui.session.next(); }')
    page.wait_for_timeout(300)
    c.eq(stays(), [1, 'results', False], 'L4: back after a long time on the results of a session: they stay')
    c.eq(I.note(page, 'update').count(), 1, 'L4: with the notice above them')
    # a session left in its second set, thirteen hours ago, in a page that is still open
    page.evaluate("() => { ES.ui.session.start({ sets: [1, 2].map(() => ({ exId: 'crowd', trials: 2, packs: 'first', listen: false })) }); }")
    I.play_set(page, 2)
    page.evaluate("() => { ES.core.router.go('home', {}, { reset: true }); }")
    c.eq(I.note(page, 'update').count(), 0, 'L4: a session that waits holds the notice back')
    page.evaluate("() => { ES.core.store.update('session', (r) => { r.at -= 13 * 3600000; }); }")
    I.go(page, 'progress')
    I.go(page, 'home')
    c.eq([page.evaluate('() => ES.ui.session.active()'), I.note(page, 'update').count(), page.locator('[data-resume-session]').count()], [True, 0, 1],
         'code D-1: also after thirteen hours: Resume is there, and no notice that would end the session')
    c.eq(stays(), [1, 'home', False], 'L4: and nothing starts by itself while the session can still go on')
    page.evaluate('() => { ES.ui.session.abandon(); }')
    I.go(page, 'progress')
    c.eq(I.note(page, 'update').count(), 1, 'code D-1: once no session waits, the notice comes')
    page.set_viewport_size({'width': 180, 'height': 370})                 # a 360 px phone at 200 %
    I.go(page, 'about')
    edges = page.evaluate("() => Array.from(document.querySelectorAll('[data-banner=\"update\"] button')).map((b) => Math.round(b.getBoundingClientRect().right))")
    c.ok(len(edges) == 2 and max(edges) <= 180 and page.evaluate('() => document.scrollingElement.scrollWidth') <= 180, 'play L2: the notice fits at 200 %', [edges, page.evaluate('() => document.scrollingElement.scrollWidth')])
    page.context.close()


def check_move(c, browser, base):
    t = I.tab(browser, I.IPHONE, n=0, size=(390, 844))
    page = t.page
    P.open_app(page, base + '/#install')
    c.ok('You have none to move yet' in page.inner_text('.app-page') and page.locator('[data-app-export]').count() == 0, 'play M1: nothing done yet: nothing to move')
    page.evaluate("() => { ES.core.store.update('diary', (d) => { d.entries.push({ week: '2026-W51', at: Date.now(), a: [3, 3, 3, 3, 3] }); }); }")
    I.go(page, 'home')
    I.go(page, 'install')
    c.eq([page.locator('[data-app-export]').count(), page.locator('.app-page h2').first.inner_text()], [1, 'Your progress'], 'play M1: diary answers without a session: the backup comes first')
    page.context.close()

    now = int(time.time() * 1000)
    day = 86400000
    dial = lambda m, n, at: {'m': m, 's': 0.8, 'n': n, 'at': at}
    sess = lambda i, at: {'id': i, 'start': at, 'end': at + 900000, 'activeMs': 840000, 'mode': 'edge', 'answered': 24, 'sets': [{'ex': 'crowd', 'n': 24, 'correct': 18}]}
    weeks = {'learner': {'v': 3, 'dials': {'crowd.similar': dial(2.41, 220, now - 2 * day), 'far.noise': dial(2.8, 216, now - 3 * day)}, 'seed': 'pold',
                         'stage': {'crowd|focus': {'s': 'random', 'since': '', 'd': '', 'dn': 0, 'days': 3, 'n': 764, 'back': 0, 'sw': {'sn': 0, 'ss': 0, 'rn': 0, 'rs': 0}, 'at': now - 20 * day}}},
             'log': {'v': 3, 'sessions': [sess(f'w{i}', now - (30 - i) * day) for i in range(28)]}}
    app = {'learner': {'v': 3, 'dials': {'crowd.similar': dial(3.4, 32, now - 3600000), 'far.noise': dial(-1.39, 8, now - 3600000)}, 'seed': 'pnew',
                       'stage': {'crowd|focus': {'s': 'blocked', 'since': '', 'd': '', 'dn': 38, 'days': 0, 'n': 38, 'back': 0, 'sw': {'sn': 0, 'ss': 0, 'rn': 0, 'rs': 0}, 'at': now - 3600000}}},
           'log': {'v': 3, 'sessions': [sess('a1', now - 3600000)]}, 'profile': {'v': 1, 'welcomeSeen': now - 7200000, 'tutorials': {'crowd': True}}}
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, user_agent=I.IPHONE, has_touch=True, is_mobile=True)
    ctx.add_init_script(H.preset(app))
    ctx.add_init_script(I.STANDALONE_IOS)
    t = H.Tab(ctx.new_page())
    page = t.page
    P.open_app(page, base + '/#install')
    c.ok('your newer levels count once there is half as much practice behind them' in page.inner_text('.app-page'), 'play H1: the page says what happens where both have trained')
    page.locator('[data-app-import]').click()
    page.locator('.sheet textarea').fill(json.dumps({'format': 'earshot-backup', 'records': weeks}))
    page.locator('[data-import-run]').click()
    page.wait_for_timeout(400)
    got = page.evaluate("() => { const L = ES.core.store.peek('learner'); return [L.dials['crowd.similar'].m, L.dials['far.noise'].m, L.stage['crowd|focus'].s, ES.core.store.peek('log').sessions.length]; }")
    c.eq(got, [2.41, 2.8, 'random', 29], 'play H1: one evening in the app, then the import: the weeks lead, and every session is there')
    page.keyboard.press('Escape')
    page.evaluate(I.two_sets())
    I.play_set(page, 2)
    got = page.evaluate("() => { const L = ES.core.store.peek('learner'); return [L.dials['far.noise'].m, L.stage['crowd|focus'].s, L.dials['crowd.similar'].n >= 220]; }")
    c.eq(got, [2.8, 'random', True], 'play H1: and the next session goes on from there')
    c.ok(not t.errors, 'play H1: no page errors', [e['text'][:160] for e in t.errors][:3])
    ctx.close()

    # two windows on one record: one is in a set while the other imports the weeks
    ctx = browser.new_context(viewport={'width': 412, 'height': 915}, user_agent=I.ANDROID, has_touch=True, is_mobile=True)
    ctx.add_init_script("if (!localStorage.getItem('t.seen')) { " + H.preset(app) + " localStorage.setItem('t.seen', '1'); }")
    one, two = H.Tab(ctx.new_page()), H.Tab(ctx.new_page())
    P.open_app(one.page, base + '/')
    P.open_app(two.page, base + '/')
    one.page.bring_to_front()
    one.page.evaluate("() => { ES.ui.session.start({ sets: [1, 2].map(() => ({ exId: 'crowd', trials: 3, packs: 'first', listen: false })) }); }")
    H.wait_state(one.page, 'answer', 30000)
    H.answer_current(one.page, True)
    H.wait_state(one.page, 'feedback', 8000)
    ok = two.page.evaluate("(b) => ES.core.store.importAll(b).ok", json.dumps({'format': 'earshot-backup', 'records': weeks}))
    one.page.evaluate("() => { const b = document.querySelector('[data-next]:not([disabled])'); if (b) b.click(); }")
    I.play_set(one.page, 2)
    state = "(p) => { const L = p === 'store' ? ES.core.store.peek('learner') : ES.engine.learner.state; return [L.seed, L.dials['far.noise'].m, L.stage['crowd|focus'].s, L.dials['crowd.similar'].n >= 220]; }"
    want = ['pold', 2.8, 'random', True]
    c.eq([ok, two.page.evaluate(state, 'store'), one.page.evaluate(state, 'store')], [True, want, want], 'code I-3: answers in the other window take nothing of the import back')
    c.eq(one.page.evaluate(state, 'engine'), want, 'code I-3: and its next set starts from the imported record')
    c.ok(not one.errors and not two.errors, 'code I-3: no page errors', [e['text'][:160] for e in one.errors + two.errors][:3])
    ctx.close()

    t = I.tab(browser, I.IPHONE, n=0, seen=False, size=(390, 844), init=(I.STANDALONE_IOS,))
    page = t.page
    page.goto(base + '/')
    H.wait_ready(page)
    c.eq(page.locator('.sheet-chimera-full .sheet-actions .btn').evaluate_all("(a) => a.map((b) => [b.textContent, b.className.match(/btn-(primary|secondary|ghost)/)[1]])"),
         [['Start listening', 'primary'], ['I have progress in my browser', 'secondary']], 'the welcome of the new iPhone app: both ways are buttons one can see')
    page.context.close()

    t = I.tab(browser, I.ANDROID, n=0)
    page = t.page
    page.clock.install()
    P.open_app(page, base + '/#install')
    page.evaluate(I.EVENT)
    page.locator('[data-install]').click()
    page.evaluate("() => window.__choose('accepted')")
    page.clock.run_for(300)
    first = 'is being added' in page.inner_text('.app-page')
    page.clock.run_for(61000)
    c.eq([first, 'is being added' in page.inner_text('.app-page'), 'browser’s menu' in page.inner_text('.app-page')], [True, False, True], 'play L4: "is being added" goes after a minute without word from the browser')
    page.context.close()


def main():
    c, t0 = H.Checks('pwa-rv121b'), time.time()
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='earshot-rv121b-'))
    parts = [a for a in sys.argv[1:] if not a.startswith('--')]
    try:
        site = tmp / 'site'
        _, lazy = P.make_site(site)

        def publish(mark):
            with open(site / 'css' / 'screens.css', 'a') as f:
                f.write(f'\n/* {mark} */\n')
            P.node('tools/build-sw.mjs', '--root', str(site))
            return P.version_of(site)
        with (contextlib.nullcontext() if '--held' in sys.argv[1:] else H.browser_lock()), sync_playwright() as pw:
            browser, server = H.launch(pw), P.Server(site)
            for name, fn in (('keys', lambda: check_keys(c, pw, server.base)), ('offer', lambda: check_offer(c, browser, server.base)),
                             ('old', lambda: check_old(c, browser, server.base)), ('tabs', lambda: check_tabs(c, browser, site, server, lazy, publish)),
                             ('away', lambda: check_away(c, browser, server, publish)), ('move', lambda: check_move(c, browser, server.base))):
                if parts and name not in parts:
                    continue
                try:
                    fn()
                except Exception as e:  # one part that breaks does not hide the others
                    c.ok(False, f'{name}: crashed', repr(e)[:600])
            server.stop()
            browser.close()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    for ok, name, detail in c.items:
        print(('✓ ' if ok else '✗ ') + name + ('' if ok else f' — {detail}'), flush=True)
    print(f'\npwa-rv121b: {len(c.items) - len(c.failed)}/{len(c.items)} passed ({time.time() - t0:.0f} s)')
    return 1 if c.failed else 0


if __name__ == '__main__':
    sys.exit(main())
