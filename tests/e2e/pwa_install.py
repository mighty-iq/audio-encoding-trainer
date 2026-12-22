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
  7. the phone's Back: one screen up, a sheet closes, a set pauses, one Back on Home leaves, #links still open.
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
    c.eq(page.evaluate('() => [ES.core.router.current().name, ES.ui.session.active(), ES.core.install.sessions()]'), ['results', False, 2], 'the second session is finished')
    c.ok(note(page).count() == 1 and OFFER in note(page).inner_text(), 'the offer comes with its results', note(page).all_inner_texts())
    c.ok(page.evaluate("() => localStorage.getItem('earshot.v1.$install')"), 'and is marked on the device as it shows')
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
    no_errors(c, t, 'offer')
    page.context.close()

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

    t = tab(browser, IPHONE, n=2, size=(390, 844))
    page = t.page
    P.open_app(page, base + '/')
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
    c.eq([page.locator('[data-install]').count(), page.locator('[data-app-install]').get_attribute('data-app-install') is not None], [0, True], 'dismissed: the event is spent, the page goes back to the menu way')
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
    c.eq(page.inner_text('[data-app-summary]'), 'Installed. It opens and plays without internet.', 'Settings says it is installed')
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
        ('Android, no offer yet', ANDROID, 3, (320, 640), (), ['browser’s menu', 'Install app', 'Without internet', 'New versions'], ['iPhone', 'Safari'], []),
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
    t = tab(browser, ANDROID)
    page = t.page
    P.open_app(page, H.file_url('index.html') + '#install')
    text = page.inner_text('.app-page')
    c.ok('already works without internet' in text and 'github.io' in text and 'New versions' not in text, 'file://: names the web address to install from', text[:300])
    c.eq(page.get_attribute('[data-app-address]', 'href'), page.evaluate('() => ES.core.install.SITE'), 'file://: the link is the released address')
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
    c.eq(len(json.loads(text)['records']['log']['sessions']) if 'records' in json.loads(text) else page.evaluate('() => 3'), 3, 'iPhone: Export backup on the page gives the whole record')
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
    c.eq(page.evaluate('() => ES.core.install.sessions()'), 3, 'the three sessions are in the installed app')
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
    c.ok(P.until(lambda: 'opens and plays without internet' in line(page, 'offline'), timeout=60), 'then that it plays without internet', line(page, 'offline'))
    sizes = page.evaluate('() => { const o = {}; Object.keys(ES.data.packs).forEach((n) => { o[ES.data.packs[n].file] = ES.data.packs[n].fileBytes; }); return o; }')
    mb = max(1, int(sum(sizes[f] for f in lazy) / 1e6 + 0.5))
    want = f'Sound packs saved: 0 of {len(lazy)}. The rest, {mb} MB, follows by itself after a session.'
    c.ok(P.until(lambda: want in line(page, 'offline'), timeout=8), 'the packs saved and the size of the rest, as data/packs.js has them', [want, line(page, 'offline')])
    H.shot(page, 'pwa-install/offline')
    server.srv.hold = {f: 0.6 for f in lazy}
    page.locator('[data-save-all]').click()
    c.ok(P.until(lambda: re.search(r'Saving the sounds that come later: \d+ of %d packs' % len(lazy), line(page, 'offline')), timeout=6), 'Save the rest now: the page counts along', line(page, 'offline'))
    c.eq(page.locator('[data-save-all]').count(), 0, 'and the button is gone while it saves')
    c.ok(P.until(lambda: 'Every sound is saved on this device.' in line(page, 'offline'), timeout=90), 'until every sound is saved', line(page, 'offline'))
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
    c.eq(note(page).count(), 0, 'and no install offer beside it')
    H.shot(page, 'pwa-install/update')
    note(page, 'update').get_by_text('Later').click()
    go(page, 'home')
    c.eq(note(page, 'update').count(), 0, 'Later: it stays away for this visit')
    go(page, 'settings')
    c.ok('A new version is ready.' in page.inner_text('[data-app-summary]'), 'Settings still says that it is ready')
    go(page, 'install')
    c.eq(page.locator('[data-app-update]').count(), 1, 'and the page has Update now')
    with page.expect_navigation(timeout=15000):
        page.locator('[data-app-update]').click()
    H.wait_ready(page)
    H.close_sheets(page)
    c.eq(P.until(lambda: P.worker_version(page) == v2 and v2, timeout=10), v2, 'Update now starts the new version')
    c.eq(page.evaluate('() => ES.core.router.current().name'), 'install', 'on the page it was tapped on')
    c.eq(page.evaluate('() => ES.core.install.sessions()'), 3, 'with the session that was just finished')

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
    with page.expect_navigation(timeout=15000):
        page.evaluate("(src) => { eval('(' + src + ')')(100); }", away)
    H.wait_ready(page)
    H.close_sheets(page)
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


def check_back(c, browser, base):
    for label, url in (('http', base + '/'), ('file', H.file_url('index.html'))):
        t = tab(browser, ANDROID, n=2)
        page = t.page
        page.goto('about:blank')
        P.open_app(page, url)
        where = lambda: page.evaluate("() => (window.ES && ES.core && ES.core.router.current() ? ES.core.router.current().name + (ES.ui.sheetOpen() ? '+sheet' : '') : location.href)")

        def back(want, name):
            page.wait_for_timeout(60)
            page.evaluate('() => { history.back(); }')
            c.eq(P.until(lambda: where() == want and want, timeout=4) or where(), want, f'{label}: {name}')
        go(page, 'settings')
        go(page, 'install')
        back('settings', 'Back from the install page: Settings')
        back('home', 'Back from Settings: Home')
        c.eq(page.evaluate('() => ES.core.backkey.state().at'), 0, f'{label}: Home has nothing above the first entry')
        go(page, 'about')
        page.locator('[data-back]').click()
        c.ok(P.until(lambda: page.evaluate('() => { const s = ES.core.backkey.state(); return s.at === 0 && !s.stepping; }'), timeout=4), f'{label}: ‹ Back to Home leaves nothing behind')
        c.eq(where(), 'home', f'{label}: and Home stays')
        go(page, 'settings')
        page.locator('[data-import]').click()
        c.eq(where(), 'settings+sheet', f'{label}: a sheet is open')
        back('settings', 'Back closes the sheet and stays on the screen')
        back('home', 'and then goes up')
        page.evaluate(two_sets())
        H.wait_state(page, ['answer', 'listen', 'loading', 'prime', 'cue'], 20000)
        back('play+sheet', 'Back in a set pauses it')
        c.ok('Paused' in page.inner_text('.sheet'), f'{label}: with the pause sheet')
        back('play', 'Back again goes on with it')
        page.wait_for_timeout(300)
        c.ok(page.evaluate('() => ES.ui.session.active() && ES.ui.inSet'), f'{label}: the set is still running')
        back('play+sheet', 'and a third Back pauses again')
        page.locator('[data-end-set]').click()
        page.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=8000)
        back('home', 'Back from the results between sets: Home, where the session waits')
        c.eq(page.locator('[data-resume-session]').count(), 1, f'{label}: Resume session is there')
        page.evaluate('() => { ES.ui.session.abandon(); }')
        page.evaluate("() => { location.hash = '#lab'; }")
        c.eq(P.until(lambda: where() == 'lab' and 'lab', timeout=4) or where(), 'lab', f'{label}: a #link still opens its screen')
        back('home', 'and Back returns from it')
        c.ok(leave(page), f'{label}: one Back on Home leaves', page.url)
        no_errors(c, t, f'{label}: Back')
        page.context.close()
    # a link to the install page, as in a post; a reload in the middle
    t = tab(browser, ANDROID, n=0)
    page = t.page
    page.goto('about:blank')
    P.open_app(page, base + '/#install')
    page.reload()
    H.wait_ready(page)
    H.close_sheets(page)
    c.eq(page.evaluate('() => [ES.core.router.current().name, ES.core.backkey.state().at]'), ['install', 1], 'a link to the page, reloaded: the page, with one entry above the first')
    page.evaluate('() => { history.back(); }')
    c.ok(P.until(lambda: page.evaluate("() => ES.core.router.current().name === 'home' && location.hash === '#home'"), timeout=4), 'Back leads to Home', page.url)
    c.ok(leave(page), 'and the next one leaves', page.url)
    page.context.close()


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
                             ('back', lambda: check_back(c, browser, server.base))):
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
