#!/usr/bin/env python3
"""Earshot as an app (1.2.1; Chromium via Playwright): js/core/install.js, js/ui/screens/install.js, js/core/backkey.js
and the between-sessions notices of js/core/pwa.js, on a copy of the site served like GitHub Pages (see pwa.py).

  1. the one offer: not before two finished sessions, not between the sets of a session, on the results after it; Not
     now, and it never comes again, not even after a reload; a session that starts takes it away for good;
  2. the Install button opens the browser's dialog once; after the install Settings and Home say so;
  3. what the page says for every kind of page (Android, iPhone, the installed iPhone app, a computer, Discord, file://),
     with no sideways scrolling at 320 px and targets of 40 px or more; the status bar colour follows the theme;
  4. iPhone: a backup exported in the browser is imported in the installed app, whose welcome leads there;
  5. the worker: "saving itself", packs saved and the size of the rest as data/packs.js has it, Save the rest now,
     Check for a new version, an update that waits for the end of the session, Later, Update now;
  6. the installed app asks for lasting storage (never in a browser tab, never in Firefox) and saves its sounds unasked;
  7. the phone's Back: one screen up, a sheet closes, a set pauses, one Back on Home leaves, #links still open; with
     the browser's own Back button, which steps over history entries added without a tap, also twice and more in a row;
  8. what RV121 found: Update now while sounds are being saved, coming back and starting at once, a first save that
     fails, a new version on a first visit, no sound under Pause while sounds load (sets and the Lab), the keyboard
     focus, a filled-in diary moment, a recording, a stopped worker, one notice at a time, Delete everything.
The browser's install event cannot be made to fire under automation, so the test sends one shaped like it.
Run: tools/with-browser.sh python3 tests/e2e/pwa_install.py --held      Outputs: tests/out/pwa-install/*.png. MIT licence.
"""
import contextlib
import json
import pathlib
import re
import shutil
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import harness as H  # noqa: E402
import pwa as P  # noqa: E402

ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/127.0.6533.107 Mobile/15E148 Safari/604.1'
DISCORD = ('Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) '
           'Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 Discord/247.13')
DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
EVENT = """() => { const ev = new Event('beforeinstallprompt', { cancelable: true }); window.__asked = 0;
  ev.prompt = () => { window.__asked++; return Promise.resolve(); };
  ev.userChoice = new Promise((r) => { window.__choose = (o) => r({ outcome: o }); });
  window.dispatchEvent(ev); return ev.defaultPrevented; }"""
STANDALONE_IOS = "Object.defineProperty(navigator, 'standalone', { get: () => true });"
STANDALONE = """(() => { const mm = window.matchMedia.bind(window);
  window.matchMedia = (q) => (q === '(display-mode: standalone)' ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q)); })();"""
SPY_PERSIST = """window.__persist = 0; (() => { const st = navigator.storage; if (!st) return;
  st.persisted = () => Promise.resolve(false); st.persist = () => { window.__persist++; return Promise.resolve(true); }; })();"""
OFFER = 'Put Earshot on your home screen: it opens like an app and works without internet.'
UPDATE = 'A new version of Earshot is ready. It starts the next time you open Earshot.'
DAY = 86400000


def records(n, seen=True):
    """A simulated player with n finished sessions on the last n days."""
    now = int(time.time() * 1000)
    ss = [{'id': f't{i}', 'start': now - (n - i) * DAY, 'end': now - (n - i) * DAY + 900000, 'activeMs': 840000, 'mode': 'edge', 'answered': 20,
           'sets': [{'ex': 'crowd', 'n': 10, 'correct': 7}]} for i in range(n)]
    out = {'log': {'v': 1, 'sessions': ss}} if n else {}
    if seen:
        out['profile'] = {'v': 1, 'welcomeSeen': now - 20 * DAY, 'tutorials': {'crowd': True}}
    return out


def tab(browser, ua, n=0, seen=True, size=(360, 740), scheme='light', init=(), worker=False):
    phone = size[0] < 700
    ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, user_agent=ua, color_scheme=scheme, has_touch=phone, is_mobile=phone)
    recs = records(n, seen)
    if recs:
        ctx.add_init_script(H.preset(recs))
    for s in ([P.FORCE] if worker else []) + list(init):
        ctx.add_init_script(s)
    return H.Tab(ctx.new_page())


def go(page, name):
    page.evaluate('(n) => { ES.core.router.go(n); }', name)
    page.wait_for_timeout(120)


def note(page, nid='install'):
    return page.locator(f'#banners [data-banner="{nid}"]')


def play_set(page, trials):
    for _ in range(trials):
        H.wait_state(page, 'answer', 30000)
        H.answer_current(page, True)
        H.wait_state(page, 'feedback', 8000)
        page.evaluate("() => { const b = document.querySelector('[data-next]:not([disabled])'); if (b) b.click(); }")
        page.wait_for_timeout(200)
    page.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=20000)


def two_sets():
    return "() => { ES.ui.session.start({ sets: [1, 2].map(() => ({ exId: 'crowd', trials: 2, packs: 'first', listen: false })) }); }"


def no_errors(c, t, label):
    bad = [e['where'] + ' ' + e['text'][:200] for e in t.errors]
    c.ok(not bad, f'{label}: no page errors', bad[:3])


def check_offer(c, browser, base):
    t = tab(browser, ANDROID, n=1)
    page = t.page
    P.open_app(page, base + '/')
    c.ok(page.evaluate(EVENT), "the browser's own install bar is held back")
    go(page, 'settings')
    c.eq(note(page).count(), 0, 'no offer after one session')
    go(page, 'home')
    page.evaluate(two_sets())
    play_set(page, 2)
    c.eq(page.evaluate('() => [ES.ui.session.active(), ES.ui.inSet]'), [True, False], 'the results between two sets: the session is still running')
    c.eq(note(page).count(), 0, 'no offer between the sets of a session')
    page.evaluate('() => { ES.ui.session.next(); }')
    play_set(page, 2)
    c.eq(note(page).count(), 0, 'no offer on the results of the last set, before the session is finished')
    page.evaluate('() => { ES.ui.session.next(); }')
    page.wait_for_timeout(200)
    c.eq(page.evaluate('() => [ES.core.router.current().name, ES.ui.session.active(), ES.core.install.finished()]'), ['results', False, 2], 'the second session is finished')
    c.ok(note(page).count() == 1 and OFFER in note(page).inner_text(), 'the offer comes with its results', note(page).all_inner_texts())
    c.ok(page.evaluate("() => JSON.parse(localStorage.getItem('earshot.v1.$install')).at > 0"), 'and is marked on the device as it shows')
    boxes = [b.bounding_box() for b in note(page).locator('button').all()]
    c.ok(len(boxes) == 2 and all(b['height'] >= 40 and b['x'] + b['width'] <= 360 for b in boxes), 'Install and Not now: two targets inside 360 px', boxes)
    H.shot(page, 'pwa-install/offer')
    note(page).get_by_text('Not now').click()
    c.eq(note(page).count(), 0, 'Not now takes it away')
    go(page, 'home')
    go(page, 'settings')
    c.eq(note(page).count(), 0, 'it stays away on other screens')
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    page.evaluate(EVENT)
    for s in ('settings', 'home', 'progress'):
        go(page, s)
    c.eq(note(page).count(), 0, 'after a reload it never comes a second time')
    page.evaluate('() => { ES.core.store.wipe(); }')
    c.eq(page.evaluate("() => Object.keys(localStorage).filter((k) => k.indexOf('earshot') === 0)"), [], 'Delete everything leaves nothing of it behind')
    done = "() => ES.hooks.emit('session:done', { session: {}, demo: false, empty: false })"
    page.evaluate(done)
    go(page, 'settings')
    c.eq([page.evaluate("() => JSON.parse(localStorage.getItem('earshot.v1.$install'))"), note(page).count()], [{'v': 1, 'done': 1, 'at': 0}, 0],
         'nor does anything in memory write the old mark back (RV121b claims M3)')
    page.evaluate(done)
    go(page, 'home')
    c.eq(note(page).count(), 1, 'a wiped device is a new player: after two sessions it is offered once')
    no_errors(c, t, 'offer')
    page.context.close()

    for ua, want, label in ((FIREFOX, 1, 'Firefox on Android, which installs from its menu and never says so: the offer shows the way'),
                            (ANDROID, 0, 'Chrome that has not offered it (Earshot may be installed already): no offer')):
        t = tab(browser, ua, n=2)
        P.open_app(t.page, base + '/')
        go(t.page, 'progress')
        c.ok(note(t.page).count() == want and (not want or 'Show me how' in note(t.page).inner_text()), label, note(t.page).all_inner_texts())
        t.page.context.close()

    t = tab(browser, ANDROID, n=2)                                    # a player from before 1.2.1
    page = t.page
    P.open_app(page, base + '/')
    page.evaluate(EVENT)
    c.eq(note(page).count(), 0, 'the browser is ready while Home is on screen: nothing moves under the finger')
    go(page, 'progress')
    c.eq(note(page).count(), 1, 'the offer comes with the next screen')
    go(page, 'install')
    c.eq(note(page).count(), 0, 'not on the install page, which says it all')
    page.context.close()

    t = tab(browser, ANDROID, n=2)
    page = t.page
    P.open_app(page, base + '/')
    page.evaluate(EVENT)
    go(page, 'progress')
    c.eq(note(page).count(), 1, 'an offer on screen …')
    page.evaluate(two_sets())
    c.eq(note(page).count(), 0, '… is taken away as a session starts')
    page.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=8000)
    page.evaluate('() => { ES.ui.session.abandon(); ES.core.router.go("home"); }')
    page.wait_for_timeout(150)
    c.eq([page.evaluate('() => ES.ui.session.active()'), note(page).count()], [False, 0], 'and does not come back after it')
    page.context.close()

    t = tab(browser, ANDROID, n=1)                                    # one finished session, and one left after its first set
    page = t.page
    P.open_app(page, base + '/')
    page.evaluate(EVENT)
    page.evaluate(two_sets())
    play_set(page, 2)
    page.evaluate("() => { ES.core.router.go('home'); }")
    c.eq([page.evaluate('() => ES.core.install.finished()'), note(page).count()], [1, 0], 'a session left in the middle does not count')
    page.context.close()

    t = tab(browser, IPHONE, n=2, size=(390, 844))
    page = t.page
    page.goto(base + '/')
    H.wait_ready(page)
    c.eq([page.locator('.sheet-chimera-light').count(), note(page).count(), page.evaluate("() => JSON.parse(localStorage.getItem('earshot.v1.$install')).at")], [1, 0, 0], 'iPhone: nothing comes, and nothing is used up, under the welcome')
    H.close_sheets(page)
    go(page, 'progress')
    c.ok(note(page).count() == 1 and 'Show me how' in note(page).inner_text(), 'iPhone: the offer shows the way', note(page).all_inner_texts())
    note(page).get_by_text('Show me how').click()
    page.wait_for_timeout(150)
    c.eq([page.evaluate('() => ES.core.router.current().name'), note(page).count()], ['install', 0], 'Show me how opens the page with the steps')
    page.context.close()


def check_install(c, browser, base):
    t = tab(browser, ANDROID, n=2)
    page = t.page
    P.open_app(page, base + '/')
    c.eq(page.locator('[data-index-link="install"]').count(), 1, 'Home lists Install while Earshot runs in the browser')
    go(page, 'install')
    c.eq(page.locator('[data-install]').count(), 0, 'before the browser offers it there is no Install button')
    page.evaluate(EVENT)
    c.eq(page.locator('[data-install]').count(), 1, 'the button appears on the open page when the browser offers it')
    H.shot(page, 'pwa-install/android')
    page.locator('[data-install]').click()
    c.eq(page.evaluate('() => window.__asked'), 1, "Install opens the browser's dialog")
    page.evaluate("() => window.__choose('dismissed')")
    page.wait_for_timeout(150)
    c.eq([page.locator('[data-install]').count(), page.locator('[data-app-install]').count(), page.evaluate('() => ES.core.install.kind(ES.core.install.env())')], [0, 1, 'menu'], 'dismissed: the event is spent, the page goes back to the menu way')
    c.ok('browser’s menu' in page.inner_text('.app-page'), 'and says it', page.inner_text('.app-page')[:200])
    page.evaluate(EVENT)
    page.locator('[data-install]').click()
    page.evaluate("() => window.__choose('accepted')")
    page.wait_for_timeout(150)
    c.ok('Earshot is being added' in page.inner_text('.app-page'), 'accepted: the page says that it is being added')
    page.evaluate("() => window.dispatchEvent(new Event('appinstalled'))")
    page.wait_for_timeout(200)
    c.ok('Earshot is installed. Open it from your home screen: your progress is already there.' in page.inner_text('.app-page'), 'installed: the page says so')
    c.ok('Earshot is installed' in page.inner_text('#toasts'), 'and a short note does too', page.inner_text('#toasts'))
    go(page, 'home')
    c.eq([page.locator('[data-index-link="install"]').count(), note(page).count()], [0, 0], 'Home no longer lists it, and no offer comes')
    go(page, 'settings')
    c.eq(page.inner_text('[data-app-summary]'), 'Installed.', 'Settings says it is installed (nothing is saved here, so it does not claim it)')
    no_errors(c, t, 'install')
    page.context.close()


def sideways(page):
    return page.evaluate("""() => { const w = document.documentElement.clientWidth, out = [];
      if (document.scrollingElement.scrollWidth > w) out.push('page ' + document.scrollingElement.scrollWidth);
      document.querySelectorAll('.app-page *').forEach((n) => { const r = n.getBoundingClientRect(); if (r.width && (r.right > w + 1 || r.left < -1)) out.push(n.tagName + ' ' + n.className); });
      return out; }""")


def check_kinds(c, browser, base):
    ios_steps = ['Add to Home Screen', 'Open as Web App', 'Edit Actions']
    cases = [
        # label, user agent, sessions, size, init, must say, must not say, buttons
        ('Android, no offer yet', ANDROID, 3, (320, 640), (), ['browser’s menu (the three dots)', 'Install app', 'an Install button appears here', 'Without internet', 'New versions'], ['iPhone', 'Safari'], []),
        ('Firefox on Android', FIREFOX, 1, (360, 740), (), ['browser’s menu (the three dots)', 'Add to Home screen'], ['an Install button appears here', 'Safari'], []),
        ('iPhone in Safari, with progress', IPHONE, 3, (320, 640), (), ios_steps + ['keeps its own progress, apart from the browser', 'after 7 days without a visit', 'Import backup'], ['Install Earshot'], ['data-app-export']),
        ('iPhone in Safari, nothing yet', IPHONE, 0, (390, 844), (), ios_steps + ['You have none to move yet', 'after 7 days without a visit'], ['Export a backup here'], []),
        ('iPhone in Chrome', CHROME_IOS, 1, (390, 844), (), ios_steps + ['keeps its own progress'], ['after 7 days'], ['data-app-export']),
        ('the installed app on an iPhone', IPHONE, 0, (390, 844), (STANDALONE_IOS,), ['You are using the installed app', 'apart from Safari', 'Export backup'], ['Add to Home Screen'], ['data-app-import']),
        ('the installed app on Android', ANDROID, 0, (360, 740), (STANDALONE,), ['You are using the installed app'], ['Safari', 'Export'], []),
        ('a computer', DESKTOP, 0, (1100, 860), (), ['When your browser offers it', 'open this address in the phone’s browser'], ['Safari', 'home screen'], ['data-copy-address']),
        ("Discord's browser", DISCORD, 0, (360, 740), (), ['You are inside Discord', 'Open in browser'], ['New versions', 'Install Earshot'], ['data-copy-address']),
    ]
    for label, ua, n, size, init, says, never, buttons in cases:
        t = tab(browser, ua, n=n, size=size, init=init)
        page = t.page
        P.open_app(page, base + '/#install')
        text = page.inner_text('.app-page') if page.locator('.app-page').count() else ''
        c.ok(all(s in text for s in says), f'{label}: says what it should', [s for s in says if s not in text])
        c.ok(not [s for s in never if s in text], f'{label}: and nothing that is not for it', [s for s in never if s in text])
        small = page.evaluate("() => Array.from(document.querySelectorAll('.app-page button')).map((b) => [b.textContent, Math.round(b.getBoundingClientRect().height)]).filter((x) => x[1] < 40)")
        c.ok(all(page.locator(f'[{b}]').count() == 1 for b in buttons) and not small, f'{label}: its buttons, 40 px or more', small)
        c.eq(sideways(page), [], f'{label}: nothing sticks out at {size[0]} px')
        heads = page.locator('.app-page h2').all_inner_texts()
        c.eq(heads[0], 'Your progress' if ua in (IPHONE, CHROME_IOS) and (n or init) else 'Install', f'{label}: what comes first')
        c.eq(page.locator('.app-page a.chimera-link').count(), 1, f'{label}: the Chimera link is at its foot')
        standalone = bool(init)
        go(page, 'home')
        c.eq(page.locator('[data-index-link="install"]').count(), 0 if standalone or ua == DISCORD else 1, f'{label}: Home lists Install only where it can be installed')
        go(page, 'settings')
        c.eq(page.locator('[data-open-app]').count(), 1, f'{label}: Settings always has the way in')
        page.locator('[data-open-app]').click()
        c.eq(page.evaluate('() => ES.core.router.current().name'), 'install', f'{label}: and it opens the page')
        no_errors(c, t, label)
        page.context.close()
    # the link of the post: ?app, which an older version keeps through its Reload (RV121b claims M2; pwa_upgrade.py)
    t = tab(browser, ANDROID, n=0, seen=False)
    page = t.page
    page.goto(base + '/?app')
    H.wait_ready(page)
    c.eq([page.evaluate('() => [ES.core.router.current().name, location.search, location.hash]'), page.get_by_role('button', name='Continue').count(), page.get_by_role('button', name='Start listening').count()],
         [['install', '?app', '#install'], 1, 0], '?app opens the page; the welcome over it says Continue, not Start listening')
    page.get_by_role('button', name='Continue').click()
    page.wait_for_timeout(200)
    c.eq(page.evaluate('() => [ES.core.router.current().name, ES.ui.session.active()]'), ['install', False], 'and Continue stays on it')
    c.eq(page.get_attribute('[data-app-address]', 'href') if page.locator('[data-app-address]').count() else base + '/?app', base + '/?app', 'the address on the page leads back to it')
    go(page, 'home')
    c.eq(page.evaluate('() => [location.search, location.hash]'), ['', '#home'], 'and the query goes with the page')
    page.context.close()
    # an open session does not move with a backup, and the page says so (RV121b claims L10)
    t = tab(browser, IPHONE, n=2, size=(390, 844))
    page = t.page
    P.open_app(page, base + '/')
    go(page, 'install')
    c.ok('You have a session open' not in page.inner_text('.app-page'), 'iPhone: nothing about an open session while there is none')
    page.evaluate(two_sets())
    page.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=8000)
    go(page, 'home')
    go(page, 'install')
    c.ok('You have a session open. Finish it first' in page.inner_text('.app-page'), 'iPhone: with a session open the page says to finish it before the backup')
    page.context.close()
    # a browser that refuses the worker: the open page does not go on saying that Earshot is saving itself (RV121b claims L1)
    t = tab(browser, ANDROID, n=1, worker=True, init=("navigator.serviceWorker.register = () => Promise.reject(new Error('refused'));",))
    page = t.page
    P.open_app(page, base + '/#install')
    c.ok(P.until(lambda: 'could not save itself just now' in line(page, 'offline'), timeout=6), 'a refused worker: the page says so while it is open', line(page, 'offline'))
    page.context.close()
    t = tab(browser, ANDROID)
    page = t.page
    P.open_app(page, H.file_url('index.html') + '#install')
    text = page.inner_text('.app-page')
    c.ok('already works without internet' in text and 'github.io' in text and 'New versions' not in text, 'file://: names the web address to install from', text[:300])
    c.eq(page.get_attribute('[data-app-address]', 'href'), page.evaluate('() => ES.core.install.SITE') + '?app', 'file://: the link is the released address')
    page.context.close()
    # the phone's status bar takes the colour of the theme on screen
    t = tab(browser, ANDROID, scheme='dark')
    page = t.page
    P.open_app(page, base + '/#settings')
    colour = lambda: page.evaluate("() => document.querySelector('meta[name=\"theme-color\"]').content")
    c.eq(colour(), '#111317', 'a dark phone: the bar is dark')
    page.locator('[data-value="light"]').click()
    c.eq(colour(), '#FAFAF7', 'Light in Settings: the bar is light')
    page.locator('[data-value="system"]').click()
    page.emulate_media(color_scheme='light')
    c.eq(P.until(lambda: colour() == '#FAFAF7' and colour(), timeout=3), '#FAFAF7', 'System: it follows the phone')
    page.context.close()


def check_move(c, browser, base):
    t = tab(browser, IPHONE, n=3, size=(390, 844))
    page = t.page
    P.open_app(page, base + '/#install')
    page.locator('[data-app-export]').click()
    page.locator('[data-show-backup]').click()
    text = page.locator('.sheet textarea').input_value()
    c.eq(len(json.loads(text)['records']['log']['sessions']), 3, 'iPhone: Export backup on the page gives the whole record')
    page.context.close()
    t = tab(browser, IPHONE, n=0, seen=False, size=(390, 844), init=(STANDALONE_IOS,))
    page = t.page
    page.goto(base + '/')
    H.wait_ready(page)
    c.eq(page.locator('.sheet-chimera-full [data-move-progress]').count(), 1, 'the installed app, still empty: the welcome has a way for progress from Safari')
    c.eq(page.locator('.sheet-chimera-full a.chimera-link').count(), 1, 'beside the Chimera link')
    page.locator('[data-move-progress]').click()
    page.wait_for_timeout(200)
    c.eq(page.evaluate('() => ES.core.router.current().name'), 'install', 'it opens the page with the steps')
    page.locator('[data-app-import]').click()
    page.locator('[data-import-text]').fill(text)
    page.locator('[data-import-run]').click()
    c.ok('Imported:' in page.inner_text('[data-import-result]'), 'the pasted backup is taken', page.inner_text('[data-import-result]'))
    H.close_sheets(page)
    c.eq(page.evaluate('() => ES.core.install.trained()'), 3, 'the three sessions are in the installed app')
    page.reload()
    H.wait_ready(page)
    c.eq([page.locator('.sheet-chimera-light').count(), page.locator('[data-move-progress]').count()], [1, 0], 'the next launch is an ordinary one')
    no_errors(c, t, 'moving progress')
    page.context.close()
    t = tab(browser, ANDROID, n=0, seen=False, init=(STANDALONE,))
    t.page.goto(base + '/')
    H.wait_ready(t.page)
    c.eq(t.page.locator('[data-move-progress]').count(), 0, 'Android shares its progress with the browser: nothing to move')
    t.page.context.close()


def line(page, name):
    return page.inner_text(f'[data-app-line="{name}"]')


def check_worker(c, browser, site, server, lazy):
    base = server.base
    server.srv.hold = {'index.html': 1.5}                               # the first save takes a moment to look at
    t = tab(browser, ANDROID, n=2, worker=True)
    page = t.page
    P.open_app(page, base + '/#install')
    c.ok(P.until(lambda: 'is saving itself' in line(page, 'offline'), timeout=6), 'first visit: the page says that Earshot is saving itself', line(page, 'offline'))
    server.srv.hold = {}
    c.ok(P.until(lambda: 'Earshot opens without internet.' in line(page, 'offline'), timeout=60) and 'plays without' not in line(page, 'offline'),
         'then that it opens without internet, and not yet that it plays (RV121b claims M1)', line(page, 'offline'))
    sizes = page.evaluate('() => { const o = {}; Object.keys(ES.data.packs).forEach((n) => { o[ES.data.packs[n].file] = ES.data.packs[n].fileBytes; }); return o; }')
    mb = max(1, int(sum(sizes[f] for f in lazy) / 1e6 + 0.5))
    want = f'Sound packs saved: 0 of {len(lazy)}. The rest, {mb} MB, follows by itself in a moment. Until all are saved, some sets need a connection.'
    c.ok(P.until(lambda: want in line(page, 'offline'), timeout=8), 'the packs saved and the size of the rest, as data/packs.js has them', [want, line(page, 'offline')])
    H.shot(page, 'pwa-install/offline')
    server.srv.hold = {f: 0.6 for f in lazy}
    page.locator('[data-save-all]').click()
    c.ok(P.until(lambda: re.search(r'Saving its sounds: \d+ of %d packs' % len(lazy), line(page, 'offline')), timeout=6), 'Save the rest now: the page counts along', line(page, 'offline'))
    c.eq(page.locator('[data-save-all]').count(), 0, 'and the button is gone while it saves')
    c.ok(P.until(lambda: 'opens and plays without internet. Every sound is saved on this device.' in line(page, 'offline'), timeout=90), 'until every sound is saved, and only then it says that it plays', line(page, 'offline'))
    server.srv.hold = {}
    c.eq(line(page, 'version'), 'You have version ' + page.evaluate('() => ES.VERSION') + '.', 'the version is named')
    page.locator('[data-app-check]').click()
    c.ok(P.until(lambda: 'It is the newest.' in line(page, 'version'), timeout=8), 'Check for a new version: none', line(page, 'version'))
    page.reload()                                                       # from here on the worker controls the page
    H.wait_ready(page)
    H.close_sheets(page)

    # a new version arrives while a session is running
    page.evaluate(two_sets())
    page.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=8000)
    with open(site / 'css' / 'screens.css', 'a') as f:
        f.write('\n/* install update test */\n')
    P.node('tools/build-sw.mjs', '--root', str(site))
    v2 = P.version_of(site)
    page.evaluate('() => { ES.core.pwa.update(); }')
    c.ok(P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=30), 'an update arrives during a set')
    play_set(page, 2)
    c.eq(note(page, 'update').count(), 0, 'between the sets of the session nothing offers it')
    go(page, 'install')
    c.ok('It starts when your session is finished' in line(page, 'version') and page.locator('[data-app-update]').count() == 0, 'the page says that it waits for the session', line(page, 'version'))
    page.evaluate('() => { ES.ui.session.resume(); ES.ui.session.next(); }')
    play_set(page, 2)
    page.evaluate('() => { ES.ui.session.next(); }')
    page.wait_for_timeout(200)
    c.ok(note(page, 'update').count() == 1 and UPDATE in note(page, 'update').inner_text(), 'after the session the notice comes', note(page, 'update').all_inner_texts())
    H.shot(page, 'pwa-install/update')
    note(page, 'update').get_by_text('Later').click()
    go(page, 'home')
    c.eq(note(page, 'update').count(), 0, 'Later: it stays away for this visit')
    go(page, 'settings')
    c.ok('A new version is ready.' in page.inner_text('[data-app-summary]'), 'Settings still says that it is ready')
    go(page, 'install')
    c.eq(page.locator('[data-app-update]').count(), 1, 'and the page has Update now')
    c.ok(P.through_reload(page, lambda: page.locator('[data-app-update]').click()), 'Update now loads the page again')
    c.eq(P.until(lambda: P.worker_version(page) == v2 and v2, timeout=10), v2, 'and starts the new version')
    c.eq(page.evaluate('() => ES.core.router.current().name'), 'install', 'on the page it was tapped on')
    c.eq(page.evaluate('() => [ES.core.install.trained(), ES.core.install.finished()]'), [3, 3], 'with the session that was just finished')

    # a phone that only brings the app back from the background: after a while away the waiting version starts
    def new_version(mark):
        with open(site / 'css' / 'screens.css', 'a') as f:
            f.write(f'\n/* {mark} */\n')
        P.node('tools/build-sw.mjs', '--root', str(site))
        page.evaluate('() => { ES.core.pwa.update(); }')
        c.ok(P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=30), f'{mark}: a version waits')
        return P.version_of(site)
    away = """(ms) => { ES.core.pwa.AWAY_MS = ms; const set = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      document.dispatchEvent(new Event('visibilitychange')); }; set('hidden'); return new Promise((r) => setTimeout(() => { set('visible'); r(); }, 300)); }"""
    v3 = new_version('background test')
    go(page, 'home')
    page.evaluate(away, 60000)
    page.wait_for_timeout(600)
    c.eq(P.worker_version(page), v2, 'a short time in the background changes nothing')
    go(page, 'settings')
    page.locator('[data-import]').click()
    page.evaluate(away, 100)
    page.wait_for_timeout(600)
    c.eq([P.worker_version(page), page.locator('.sheet').count()], [v2, 1], 'nor does a long one while something is open')
    H.close_sheets(page)
    page.evaluate(away, 100)
    page.wait_for_timeout(600)
    c.eq(P.worker_version(page), v2, 'nor in Settings, where a name may be half typed')
    go(page, 'diary')
    page.evaluate(away, 100)
    page.wait_for_timeout(600)
    c.eq([P.worker_version(page), page.evaluate('() => ES.core.router.current().name')], [v2, 'diary'], 'nor in the diary, where a moment may be half filled in')
    go(page, 'daily')
    page.locator('[data-crew-input]').fill('ESD-half')
    page.evaluate(away, 100)
    page.wait_for_timeout(600)
    c.eq([P.worker_version(page), page.locator('[data-crew-input]').input_value()], [v2, 'ESD-half'], "R3: nor while a friend's code is typed on the daily page")
    go(page, 'home')
    P.through_reload(page, lambda: page.evaluate("(src) => { eval('(' + src + ')')(100); }", away))
    c.eq(P.until(lambda: P.worker_version(page) == v3 and v3, timeout=10), v3, 'back after a long time between sessions: the new version starts')

    # a version whose bytes are not the listed ones: said, and tried again later
    css = site / 'css' / 'screens.css'
    good = css.read_text()
    css.write_text(good + '\n/* listed */\n')
    P.node('tools/build-sw.mjs', '--root', str(site))
    css.write_text(good + '\n/* other */\n')
    go(page, 'install')
    page.locator('[data-app-check]').click()
    c.ok(P.until(lambda: 'could not be downloaded just now' in line(page, 'version'), timeout=20), 'a version that arrives damaged is not used, and the page says so', line(page, 'version'))
    css.write_text(good)
    P.node('tools/build-sw.mjs', '--root', str(site))
    page.evaluate('() => ES.core.pwa.update()')
    page.wait_for_timeout(800)

    # the next launch: every page of the old version closed, and the new one starts by itself
    v4 = new_version('next launch test')
    c.eq(note(page, 'update').count(), 0, 'no notice over the page that has its own button')
    ctx = page.context
    page.close()
    time.sleep(1.0)
    page = ctx.new_page()
    P.open_app(page, base + '/')
    c.eq(P.until(lambda: P.worker_version(page) == v4 and v4, timeout=10), v4, 'closed and opened again: the new version runs, nothing was tapped')
    c.eq(note(page, 'update').count(), 0, 'and no notice is left')
    no_errors(c, t, 'worker')
    ctx.close()


def check_installed(c, browser, base):
    for label, ua, init, want in (('the installed app', ANDROID, (SPY_PERSIST, STANDALONE), 1), ('a browser tab', ANDROID, (SPY_PERSIST,), 0), ('installed from Firefox', FIREFOX, (SPY_PERSIST, STANDALONE), 0)):
        t = tab(browser, ua, n=2, init=init)
        P.open_app(t.page, base + '/')
        t.page.wait_for_timeout(300)
        c.eq(t.page.evaluate('() => window.__persist'), want, f'{label}: asks the browser {want} time(s) to keep its storage')
        if want:
            c.eq(t.page.evaluate('() => ES.core.install.state().kept'), True, 'and knows the answer')
            c.ok('App: installed · page installed' in t.page.evaluate('() => ES.core.playtest.reportText()'), 'the playtest report says so')
        t.page.context.close()
    t = tab(browser, ANDROID, n=0, init=(STANDALONE,), worker=True)
    P.open_app(t.page, base + '/')
    c.ok(P.until(lambda: t.page.evaluate('() => { const s = ES.core.pwa.state(); return s.filling || s.filled; }'), timeout=60), 'the installed app saves its sounds without a session first')
    c.ok(P.until(lambda: t.page.evaluate('() => { const s = ES.core.pwa.state(); return !!s.missing && !s.missing.length; }'), timeout=90), 'all of them')
    go(t.page, 'settings')
    c.eq(t.page.inner_text('[data-app-summary]'), 'Installed. It opens and plays without internet.', 'and Settings says that it plays without internet')
    t.page.evaluate("() => { const s = ES.core.pwa.state, w = ES.core.pwa.state(); ES.core.pwa.state = () => Object.assign({}, w, { missing: ['audio/x.js'] }); ES.core.router.go('home'); ES.core.router.go('settings'); ES.core.pwa.state = s; }")
    n = t.page.evaluate('() => ES.core.pwa.state().lazy')
    c.eq(t.page.inner_text('[data-app-summary]'), f'Installed. It opens without internet; {n - 1} of {n} sound packs are saved.', 'but not while a pack is still missing')
    t.page.context.close()


def leave(page):
    """Back where nothing is left to do: the page itself goes, and the call with it."""
    page.wait_for_timeout(200)
    try:
        page.evaluate('() => { history.back(); }')
    except Exception:
        pass
    try:
        page.wait_for_url('about:blank', timeout=5000)
        return True
    except Exception:
        return False


WHERE = """() => (window.ES && ES.core && ES.core.router.current() ? ES.core.router.current().name + (ES.ui.sheetOpen() ? '+sheet' : '') : location.href)"""


def tap_home_to_app(page):
    page.locator('[data-index-link="settings"]').click()
    page.wait_for_timeout(120)
    page.locator('[data-open-app]').click()
    page.wait_for_timeout(120)


def check_back(c, browser, base):
    for label, url in (('http', base + '/'), ('file', H.file_url('index.html'))):
        t = tab(browser, ANDROID, n=2)
        page = t.page
        page.goto('about:blank')
        P.open_app(page, url)
        where = lambda: page.evaluate(WHERE)

        def back(want, name):
            page.wait_for_timeout(60)
            page.evaluate('() => { history.back(); }')
            c.eq(P.until(lambda: where() == want and want, timeout=4) or where(), want, f'{label}: {name}')
        at = lambda: page.evaluate('() => { const s = ES.core.backkey.state(); return s.stepping ? -1 : s.at; }')
        tap_home_to_app(page)
        c.eq(at(), 2, f'{label}: two screens up from Home, two entries')
        back('settings', 'Back from the install page: Settings')
        back('home', 'Back from Settings: Home')
        c.eq(at(), 0, f'{label}: Home has nothing above the first entry')
        page.locator('[data-index-link="about"]').click()
        page.wait_for_timeout(120)
        page.locator('[data-back]').click()
        c.eq(P.until(lambda: at() == 0 and 'none', timeout=4), 'none', f'{label}: ‹ Back to Home leaves nothing behind')
        c.eq(where(), 'home', f'{label}: and Home stays')
        page.locator('[data-index-link="settings"]').click()
        page.locator('[data-import]').click()
        c.eq(where(), 'settings+sheet', f'{label}: a sheet is open')
        back('settings', 'Back closes the sheet and stays on the screen')
        back('home', 'and then goes up')
        page.locator('.home h1').click()                                 # the session starts from a tap
        page.evaluate(two_sets())
        H.wait_state(page, ['answer', 'listen', 'loading', 'prime', 'cue'], 20000)
        page.wait_for_timeout(200)
        back('play+sheet', 'Back in a set pauses it')
        c.ok('Paused' in page.inner_text('.sheet'), f'{label}: with the pause sheet')
        back('play', 'Back again goes on with it')
        page.wait_for_timeout(300)
        c.ok(page.evaluate('() => ES.ui.session.active() && ES.ui.inSet'), f'{label}: the set is still running')
        back('play+sheet', 'and a third Back pauses again')
        page.locator('[data-end-set]').click()
        page.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=8000)
        c.ok(P.until(lambda: at() == page.evaluate('() => ES.core.backkey.levels()'), timeout=4), f'{label}: the results drop the spare entries', at())
        back('home', 'Back from the results between sets: Home, where the session waits')
        c.eq(page.locator('[data-resume-session]').count(), 1, f'{label}: Resume session is there')
        page.evaluate('() => { ES.ui.session.abandon(); }')
        page.evaluate("() => { location.hash = '#lab'; }")
        c.eq(P.until(lambda: where() == 'lab' and 'lab', timeout=4) or where(), 'lab', f'{label}: a #link still opens its screen')
        back('home', 'and Back returns from it')
        c.ok(leave(page), f'{label}: one Back on Home leaves', page.url)
        no_errors(c, t, f'{label}: Back')
        page.context.close()
    # the surprises opt-in: one step back at a time, out of it from the first
    t = tab(browser, ANDROID, n=2)
    page = t.page
    P.open_app(page, base + '/')
    page.locator('[data-index-link="settings"]').click()
    page.locator('[data-open-surprises]').click()
    page.wait_for_timeout(150)
    page.locator('[data-surprise-next]').first.click()
    page.wait_for_timeout(150)
    page.locator('[data-surprise-next]').first.click()
    page.wait_for_timeout(150)
    step = lambda: page.evaluate("() => { const s = ES.ui.surpriseScreen.state(); return s ? s.step : ES.core.router.current().name; }")
    seen = [step()]
    for _ in range(3):
        page.evaluate('() => { history.back(); }')
        page.wait_for_timeout(250)
        seen.append(step())
    c.eq(seen, page.evaluate('() => { const S = ES.ui.surpriseScreen.STEPS; return [S[2], S[1], S[0]].concat("settings"); }'), 'the surprises opt-in: Back goes one step back, then to Settings')
    page.locator('[data-open-surprises]').click()
    page.wait_for_timeout(150)
    for _ in range(3):
        page.locator('[data-surprise-next]').first.click()
        page.wait_for_timeout(150)
    page.locator('[data-surprise-finish]').click()
    page.wait_for_timeout(150)
    got = [step()]
    page.evaluate('() => { history.back(); }')
    page.wait_for_timeout(250)
    got.append(step())
    c.eq(got, ['done', 'settings'], 'R4: once the opt-in is done, Back leads to Settings, not through its steps again')
    page.context.close()
    # a link to the install page, as in a post; a reload in the middle
    t = tab(browser, ANDROID, n=0)
    page = t.page
    page.goto('about:blank')
    P.open_app(page, base + '/#install')
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    page.locator('.app-page h1').click()
    page.wait_for_timeout(120)
    c.eq(page.evaluate('() => [ES.core.router.current().name, ES.core.backkey.state().at]'), ['install', 1], 'a link to the page, reloaded, touched once: the page, with one entry above the first')
    page.evaluate('() => { history.back(); }')
    c.ok(P.until(lambda: page.evaluate("() => ES.core.router.current().name === 'home' && location.hash === '#home'"), timeout=4), 'Back leads to Home', page.url)
    c.ok(leave(page), 'and the next one leaves', page.url)
    page.context.close()


class RealBack:
    """The browser's own Back button (it steps over entries a page added without a tap; history.back() does not): a
    persistent context with a two-line extension that presses it, and reads that do not count as a tap."""
    def __init__(self, pw, n=2, worker=False):
        self.dir = pathlib.Path(tempfile.mkdtemp(prefix='earshot-back-'))
        ext = self.dir / 'ext'
        ext.mkdir()
        (ext / 'manifest.json').write_text('{"manifest_version":3,"name":"back","version":"1.0","permissions":["tabs"],"background":{"service_worker":"bg.js"}}')
        (ext / 'bg.js').write_text("self.addEventListener('install', () => self.skipWaiting());")
        self.ctx = pw.chromium.launch_persistent_context(str(self.dir / 'profile'), channel='chromium', headless=True, viewport={'width': 360, 'height': 740}, user_agent=ANDROID,
                                                         has_touch=True, is_mobile=True, args=['--autoplay-policy=no-user-gesture-required', '--no-first-run',
                                                                                               f'--disable-extensions-except={ext}', f'--load-extension={ext}'])
        self.ctx.add_init_script(H.preset(records(n)))
        if worker:
            self.ctx.add_init_script(P.FORCE)
        self.page = self.ctx.pages[0]
        t0 = time.time()
        ours = lambda: [w for w in self.ctx.service_workers if w.url.startswith('chrome-extension:')]
        while not ours() and time.time() - t0 < 15:
            self.page.wait_for_timeout(200)
        self.sw = ours()[0]
        self.cdp = self.ctx.new_cdp_session(self.page)

    def quiet(self, expr):
        r = self.cdp.send('Runtime.evaluate', {'expression': '(' + expr + ')()', 'returnByValue': True, 'awaitPromise': True, 'userGesture': False})
        return r['result'].get('value') if 'exceptionDetails' not in r else 'error'

    def back(self, wait=500):
        """Press Back; 'gone' when the browser has nothing left to go back to (a phone closes the app then)."""
        r = self.sw.evaluate("""() => chrome.tabs.query({ active: true, lastFocusedWindow: true }).then((t) => new Promise((r) => chrome.tabs.goBack(t[0].id,
          () => r(chrome.runtime.lastError ? 'gone' : 'ok'))))""")
        self.page.wait_for_timeout(wait)
        return r

    def close(self):
        with contextlib.suppress(Exception):
            self.ctx.close()
        shutil.rmtree(self.dir, ignore_errors=True)


def check_backupdate(c, pw, site, server):
    """RV121 R1: Back in the moment the new version starts (the browser's Back calls a reload in flight off)."""
    css = site / 'css' / 'screens.css'
    good = css.read_text()
    r = RealBack(pw, worker=True)
    page = r.page
    try:
        P.open_app(page, server.base + '/')
        P.until(lambda: page.evaluate('() => ES.core.pwa.state().saved'), timeout=60)
        for k, pause in enumerate((0, 60, 200)):
            page.goto('about:blank')
            P.open_app(page, server.base + '/')
            css.write_text(good + f'\n/* RV121 R1 {k} */\n')
            P.node('tools/build-sw.mjs', '--root', str(site))
            v = P.version_of(site)
            page.locator('[data-index-link="install"]').click()
            page.evaluate('() => { ES.core.pwa.update(); }')
            P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=40)
            page.wait_for_timeout(200)

            def press():
                page.locator('[data-app-update]').click()
                if pause:
                    time.sleep(pause / 1000)
                r.back(0)
            took = P.through_reload(page, press, timeout=15)
            c.ok(took and P.until(lambda: P.worker_version(page) == v, timeout=10), f'R1: Update now, then Back after {pause} ms: the new version starts all the same ({took or 0:.1f} s)', P.worker_version(page))
    finally:
        r.close()
        css.write_text(good)
        P.node('tools/build-sw.mjs', '--root', str(site))


def check_realback(c, pw, base):
    r = RealBack(pw)
    page = r.page
    try:
        P.open_app(page, base + '/')                                     # the app is the tab's first page, as when it is installed
        tap_home_to_app(page)
        got = []
        for _ in range(3):
            pressed = r.back()
            here = 'gone' if pressed == 'gone' else r.quiet(WHERE)
            got.append('out' if here in ('gone', 'about:blank') else here)   # the test's tab has an empty page before the app
        c.eq(got, ['settings', 'home', 'out'], 'the real Back, three times without a touch: Settings, Home, out')
        P.open_app(page, base + '/')
        page.locator('[data-index-link="settings"]').click()
        page.locator('[data-import]').click()
        page.wait_for_timeout(150)
        got = [(r.back(), r.quiet(WHERE))[1] for _ in range(2)]
        c.eq(got, ['settings', 'home'], 'an open sheet, then Back twice: closed, then Home')
        page.evaluate(two_sets())
        H.wait_state(page, ['answer', 'listen', 'loading', 'prime', 'cue'], 20000)
        page.locator('.trial-bar .tb-mid').click()
        page.wait_for_timeout(200)
        got = [(r.back(), r.quiet(WHERE))[1] for _ in range(3)]
        c.eq(got, ['play+sheet', 'play', 'play+sheet'], 'in a set, Back three times: paused, going on, paused')
        page.locator('[data-resume]').click()
        page.wait_for_timeout(200)
        got = [(r.back(), r.quiet(WHERE))[1] for _ in range(2)]
        c.eq(got, ['play+sheet', 'play'], 'after a touch the same again')
        page.evaluate('() => { ES.ui.session.abandon(); ES.core.router.go("lab"); }')
        page.wait_for_timeout(200)
        page.evaluate("() => { ES.lab.runner.start([{ probe: 'matrix' }], 'extra'); }")
        page.locator('[data-lab-start]').click()
        page.wait_for_function("() => { const s = ES.lab.runner.state(); return s && ['loading', 'listen', 'answer', 'cue'].includes(s.state); }", timeout=20000)
        page.locator('.trial-bar .tb-mid, .trial-bar').first.click(position={'x': 4, 'y': 4})
        page.wait_for_timeout(200)
        got = [(r.back(), r.quiet(WHERE))[1] for _ in range(2)]
        c.eq(got, ['probe+sheet', 'probe'], 'in a Lab check-in, Back twice: paused, going on (the run is not lost)')
    finally:
        r.close()


def check_rv121(c, browser, site, server, lazy):
    base, srv = server.base, server.srv
    held_css = (site / 'css' / 'screens.css').read_text()

    def publish(mark):
        with open(site / 'css' / 'screens.css', 'a') as f:
            f.write(f'\n/* {mark} */\n')
        P.node('tools/build-sw.mjs', '--root', str(site))
        return P.version_of(site)

    def fresh(n=2, **kw):
        t = tab(browser, ANDROID, n=n, worker=True, **kw)
        P.open_app(t.page, base + '/')
        P.until(lambda: t.page.evaluate('() => ES.core.pwa.state().saved'), timeout=60)
        return t, t.page

    # M1: Update now while the sounds are being saved in the background
    t, page = fresh()
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    srv.hold = {f: 4.0 for f in lazy}
    page.evaluate("() => ES.core.pwa.fill('test')")
    page.wait_for_timeout(800)
    v2 = publish('RV121 M1')
    page.evaluate('() => { ES.core.pwa.update(); }')
    c.ok(P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=40), 'M1: a version waits while sounds are being saved')
    go(page, 'install')
    took = P.through_reload(page, lambda: page.locator('[data-app-update]').click(), timeout=30)
    c.ok(took and took < 15 and P.until(lambda: P.worker_version(page) == v2, timeout=10), f'M1: Update now starts it all the same ({took or 0:.1f} s)', P.worker_version(page))
    srv.hold = {}
    # H2: back after a long time, and a tap on Start in the same moment
    v3 = publish('RV121 H2')
    page.evaluate('() => { ES.core.pwa.update(); }')
    P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=40)
    go(page, 'home')
    got = []
    P.through_reload(page, lambda: got.extend(page.evaluate("""() => { ES.core.pwa.AWAY_MS = 0; const set = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
          document.dispatchEvent(new Event('visibilitychange')); }; set('hidden'); set('visible');
          return [ES.ui.sheetOpen(), document.getElementById('app').hasAttribute('inert'), ES.ui.session.active()]; }""")))
    c.eq(got, [True, True, False], 'H2: coming back starts the new version under a cover, so no session can start into it')
    c.eq(P.until(lambda: P.worker_version(page) == v3 and v3, timeout=10), v3, 'H2: and it is the new version')
    # L2: one notice at a time, with a change of screen
    page.evaluate(EVENT)
    go(page, 'progress')
    c.eq(note(page).count(), 1, 'L2: the install offer is on screen')
    publish('RV121 L2')
    page.evaluate('() => { ES.core.pwa.update(); }')
    P.until(lambda: page.evaluate('() => ES.core.pwa.state().waiting'), timeout=40)
    page.wait_for_timeout(300)
    go(page, 'map')
    c.eq([note(page).count(), note(page, 'update').count()], [1, 0], 'L2: an update that arrives waits behind it')
    note(page).locator('[data-install-offer="later"]').focus()
    page.keyboard.press('Enter')
    c.eq([note(page).count(), page.evaluate("() => document.activeElement && document.activeElement.tagName")], [0, 'H1'], 'M5: Not now by keyboard: the focus goes to the heading')
    c.eq(note(page, 'update').count(), 0, 'L2: nothing moves on this screen')
    go(page, 'home')
    c.eq(note(page, 'update').count(), 1, 'L2: the next screen brings it')
    # L1: the browser stops the worker in the middle of a save
    page.context.close()

    t, page = fresh()
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    srv.hold = {f: 3.0 for f in lazy}
    go(page, 'install')
    P.until(lambda: page.locator('[data-save-all]').count(), timeout=10)
    page.locator('[data-save-all]').focus()
    page.keyboard.press('Enter')
    c.ok(P.until(lambda: page.evaluate("() => { const a = document.activeElement; return !!a && a.getAttribute('data-app-line') === 'offline'; }"), timeout=5), 'M5: Save the rest now by keyboard: the focus goes to the line that counts',
         page.evaluate('() => document.activeElement && document.activeElement.outerHTML.slice(0, 120)'))
    page.wait_for_timeout(500)
    cdp = page.context.new_cdp_session(page)
    cdp.send('ServiceWorker.enable')
    cdp.send('ServiceWorker.stopAllWorkers')
    srv.hold = {}
    c.ok(P.until(lambda: 'Every sound is saved' in line(page, 'offline'), timeout=60), 'L1: a save whose worker was stopped is asked for again and completes', line(page, 'offline'))
    page.locator('[data-app-check]').focus()
    page.keyboard.press('Enter')
    c.eq(page.evaluate("() => document.activeElement.getAttribute('data-app-line')"), 'version', 'M5: Check for a new version by keyboard: the focus goes to its line')
    page.context.close()

    # M3: a first save that fails; a new version on a first visit
    css = site / 'css' / 'screens.css'
    good = css.read_text()
    css.write_text(good + '\n/* other bytes than listed */\n')
    t = tab(browser, ANDROID, n=0, worker=True)
    P.open_app(t.page, base + '/#install')
    c.ok(P.until(lambda: 'could not save itself just now' in line(t.page, 'offline'), timeout=60), 'M3: a first save that fails is said', line(t.page, 'offline'))
    t.page.context.close()
    css.write_text(good)
    t, page = fresh(n=0)
    go(page, 'install')
    v = publish('RV121 M3')
    page.locator('[data-app-check]').click()
    c.ok(P.until(lambda: 'A new version is ready.' in line(page, 'version'), timeout=40), 'M3: a new version on a first visit: ready, not "the newest"', line(page, 'version'))
    c.ok(P.through_reload(page, lambda: page.locator('[data-app-update]').click()), 'M3: Update now loads the page again')
    c.eq(P.until(lambda: P.worker_version(page) == v and v, timeout=10), v, 'M3: and starts it')
    page.context.close()

    # M2: Pause (by Back) while the sounds load: nothing plays under the sheet, in a set and in the Lab
    t = tab(browser, ANDROID, n=2)
    page = t.page
    P.open_app(page, base + '/')
    srv.hold = {f: 2.5 for f in lazy}
    page.evaluate("() => { ES.core.store.update('profile', (p) => { p.tutorials = Object.assign({}, p.tutorials, { echo: true }); }); ES.ui.session.start({ sets: [{ exId: 'echo', trials: 2, packs: 'all' }] }); }")
    page.wait_for_timeout(400)
    page.evaluate("() => { ES.ui.screens.play.onBack(); }")
    page.wait_for_timeout(5000)
    c.eq([page.locator('.sheet-pause').count(), page.evaluate('() => ES.ui.isQuiet()'), H.trial_state(page)], [1, False, None], 'M2: Pause while the sounds load: no trial starts underneath')
    page.locator('[data-resume]').click()
    H.wait_state(page, ['loading', 'prime', 'cue', 'listen', 'answer'], 20000)
    c.ok(True, 'M2: Resume starts it')
    page.evaluate('() => { ES.ui.session.abandon(); ES.core.router.go("lab"); }')
    page.wait_for_timeout(500)                                          # the step down the history first, then the reload
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    page.evaluate("() => { ES.lab.runner.start([{ probe: 'matrix' }], 'extra'); }")
    page.locator('[data-lab-start]').click()
    page.wait_for_timeout(200)
    page.evaluate("() => { ES.ui.screens.probe.onBack(); }")
    page.wait_for_timeout(5000)
    lab = lambda: page.evaluate('() => { const s = ES.lab.runner.state(); return s && s.state; }')
    c.eq([page.locator('.sheet').count(), lab()], [1, 'packs'], 'M2: the Lab too: the check-in waits')
    page.locator('[data-lab-resume]').click()
    c.ok(P.until(lambda: lab() in ('loading', 'listen', 'answer', 'cue'), timeout=20), 'M2: and Resume starts it', lab())
    srv.hold = {}
    no_errors(c, t, 'M2')
    page.context.close()

    # M6, M7, R2 without a microphone: a recorder that never ends by itself and hands over three seconds of sound
    fake = """(() => { const track = { stop() {} }; navigator.mediaDevices.getUserMedia = () => Promise.resolve({ getTracks: () => [track] });
      const wav = (sec) => { const sr = 16000, n = sr * sec, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
        str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
        v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(9000 * Math.sin(i * 0.19) * (0.6 + 0.4 * Math.sin(i * 0.0007))), true);
        return new Blob([buf], { type: 'audio/wav' }); };
      window.MediaRecorder = function () { this.state = 'inactive'; this.mimeType = 'audio/wav'; this.start = () => {};
        const end = () => { if (this.ondataavailable) this.ondataavailable({ data: wav(3) }); if (this.onstop) this.onstop(); };
        this.stop = () => { window.__stopped = 1; setTimeout(end, 50); }; window.__endByItself = end; }; })();"""
    t = tab(browser, ANDROID, n=2, init=(fake,))
    page = t.page
    P.open_app(page, base + '/')
    page.locator('[data-index-link="settings"]').click()
    page.locator('[data-own-voices]').click()
    page.locator('[data-own-name]').fill('Sam')
    page.locator('[data-own-consent]').check()
    page.locator('[data-own-record]').click()
    page.wait_for_selector('[data-own-stop]', timeout=8000)
    page.evaluate('() => { history.back(); }')
    page.wait_for_timeout(300)
    c.ok(page.evaluate(WHERE) == 'voices-own+sheet' and 'Stop the recording?' in page.inner_text('.sheet'), 'M7: Back while recording asks first', page.evaluate(WHERE))
    page.locator('.sheet').get_by_text('Go on recording').click()
    page.wait_for_timeout(200)
    c.eq([page.evaluate(WHERE), page.locator('[data-own-stop]').count(), page.evaluate('() => window.__stopped || 0')], ['voices-own', 1, 0], 'M7: and it goes on')
    page.evaluate('() => { history.back(); }')
    page.wait_for_timeout(300)
    page.locator('.sheet').get_by_text('Stop and leave').click()
    page.wait_for_timeout(400)
    c.eq(page.evaluate(WHERE), 'settings', 'M7: Stop and leave: back in Settings')
    c.ok('not kept' in page.inner_text('#toasts'), 'M7: with a word about it', page.inner_text('#toasts'))
    voices = lambda: page.evaluate('() => ES.ex.voicesOwn.list().then((a) => a.length)')
    for answer, want in (('Stop and leave', 0), ('Go on recording', 1)):
        page.locator('[data-own-voices]').click()
        page.locator('[data-own-name]').fill('Sam')
        page.locator('[data-own-consent]').check()
        page.locator('[data-own-record]').click()
        page.wait_for_selector('[data-own-stop]', timeout=8000)
        page.evaluate('() => { history.back(); }')
        page.wait_for_timeout(200)
        page.evaluate('() => { window.__endByItself(); }')                # three seconds of sound, behind the question
        page.wait_for_timeout(1200)
        before = voices()
        page.locator('.sheet').get_by_text(answer).click()
        P.until(lambda: voices() == want, timeout=6)
        page.wait_for_timeout(500)
        c.eq([before, voices()], [0, want], f'R2: a recording that ends behind the question: nothing kept before the answer, {want} after "{answer}"')
    no_errors(c, t, 'M7')
    page.context.close()
    css.write_text(held_css)
    P.node('tools/build-sw.mjs', '--root', str(site))


def main():
    c = H.Checks('pwa-install')
    t0 = time.time()
    (H.OUT / 'pwa-install').mkdir(parents=True, exist_ok=True)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='earshot-install-'))
    parts = [a for a in sys.argv[1:] if not a.startswith('--')]
    try:
        site = tmp / 'site'
        _, lazy = P.make_site(site)
        held = '--held' in sys.argv[1:]
        with (contextlib.nullcontext() if held else H.browser_lock()), sync_playwright() as pw:
            browser, server = H.launch(pw), P.Server(site)
            for name, fn in (('offer', lambda: check_offer(c, browser, server.base)), ('install', lambda: check_install(c, browser, server.base)),
                             ('kinds', lambda: check_kinds(c, browser, server.base)), ('move', lambda: check_move(c, browser, server.base)),
                             ('worker', lambda: check_worker(c, browser, site, server, lazy)), ('installed', lambda: check_installed(c, browser, server.base)),
                             ('back', lambda: check_back(c, browser, server.base)), ('realback', lambda: check_realback(c, pw, server.base)),
                             ('backupdate', lambda: check_backupdate(c, pw, site, server)),
                             ('rv121', lambda: check_rv121(c, browser, site, server, lazy))):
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
    bad = c.failed
    for ok, name, detail in c.items:
        print(('✓ ' if ok else '✗ ') + name + ('' if ok else f' — {detail}'), flush=True)
    for w in c.warnings:
        print('! ' + w, flush=True)
    print(f'\npwa-install: {len(c.items) - len(bad)}/{len(c.items)} passed ({time.time() - t0:.0f} s)')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
