#!/usr/bin/env python3
"""A player on the released version meets this one (RV121b claims M2, L11). The released files come from git (origin/main,
else main, or --from=REV), served with their own worker; then this checkout's files take their place in the same folder,
as a Pages deploy does. Checks: the released version's own notice brings this version, with every session, and it opens
without internet; the link of the post (?app) leads to the page Earshot as an app also through the released version's
Home and its Reload. Skips when there is no git history or the release is this version.
  tools/with-browser.sh python3 tests/e2e/pwa_upgrade.py [--from=REV]"""
import contextlib
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import harness as H   # noqa: E402
import pwa as P       # noqa: E402
import pwa_install as I  # noqa: E402

PARTS = ['index.html', 'sw.js', 'manifest.webmanifest', 'js', 'css', 'fonts', 'icons', 'data', 'audio']


def git(*args):
    r = subprocess.run(['git', *args], cwd=str(H.ROOT), capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ''


def released(rev, dst):
    dst.mkdir()
    have = [p for p in PARTS if git('ls-tree', '--name-only', rev, p)]
    a = subprocess.Popen(['git', 'archive', rev, *have], cwd=str(H.ROOT), stdout=subprocess.PIPE)
    subprocess.run(['tar', '-x', '-C', str(dst)], stdin=a.stdout, check=True)
    return a.wait() == 0


def swap(live, target):
    live.unlink(missing_ok=True)
    live.symlink_to(target)


def visit_old(c, browser, base, n):
    """A tab that has the released version saved and in charge; returns it with that version's number."""
    t = I.tab(browser, I.ANDROID, n=n, worker=True)
    P.open_app(t.page, base + '/')
    was = t.page.evaluate('() => ES.VERSION')
    c.ok(P.until(lambda: (P.sw_state(t.page) or {}).get('active') == 'activated', timeout=90), f'{was} is saved on the device')
    t.page.reload()
    H.wait_ready(t.page)
    H.close_sheets(t.page)
    c.ok(P.sw_state(t.page)['controlled'], f'and its worker is in charge ({n} sessions)')
    return t, was


def take_new(page):
    """The released version's own notice, whatever its button is called."""
    page.evaluate('() => { ES.core.pwa.update(); }')
    b = P.banner(page, 'update')
    if not P.until(lambda: b.count() == 1, timeout=90):
        return None
    return P.through_reload(page, lambda: b.locator('button').first.click(), timeout=40)


def main():
    c, t0 = H.Checks('pwa-upgrade'), time.time()
    rev = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--from=')), '') or ('origin/main' if git('rev-parse', '--verify', '-q', 'origin/main') else 'main')
    new = re.search(r"ES\.VERSION = '([^']+)'", (H.ROOT / 'js/core/ns.js').read_text()).group(1)
    old = re.search(r"ES\.VERSION = '([^']+)'", git('show', f'{rev}:js/core/ns.js') or '')
    if not old or old.group(1) == new:
        print(f'pwa-upgrade: skipped ({"no released version in this checkout" if not old else rev + " is " + new + " too"})')
        print('pwa-upgrade: 0/0 passed')
        return 0
    base = pathlib.Path(tempfile.mkdtemp(prefix='earshot-upgrade-'))
    server = None
    try:
        released(rev, base / 'old')
        (base / 'new').mkdir()
        P.make_site(base / 'new')
        live = base / 'live'
        swap(live, base / 'old')
        server = P.Server(live)
        with (contextlib.nullcontext() if '--held' in sys.argv else H.browser_lock()), sync_playwright() as pw:
            browser = H.launch(pw)
            t, was = visit_old(c, browser, server.base, 3)
            page = t.page
            u = I.tab(browser, I.ANDROID, n=3, worker=True)          # the same player, later, by the link of the post
            P.open_app(u.page, server.base + '/')
            P.until(lambda: (P.sw_state(u.page) or {}).get('active') == 'activated', timeout=90)
            swap(live, base / 'new')
            took = take_new(page)
            c.ok(took and P.until(lambda: page.evaluate('() => ES.VERSION') == new, timeout=15), f'the notice of {was} brings {new} ({took or 0:.1f} s)', page.evaluate('() => ES.VERSION'))
            c.eq(page.evaluate("() => [ES.core.store.peek('log').sessions.length, ES.core.install.finished()]"), [3, 3], 'every session is there')

            u.page.goto(server.base + '/?app')
            H.wait_ready(u.page)
            H.close_sheets(u.page)
            c.eq(u.page.evaluate('() => [ES.VERSION, ES.core.router.current().name]'), [was, 'home'], f'the link of the post, with {was} saved: its Home comes first')
            took = take_new(u.page)
            c.ok(took and P.until(lambda: u.page.evaluate('() => ES.VERSION') == new, timeout=15), f'its notice brings {new}')
            H.close_sheets(u.page)
            c.eq(u.page.evaluate('() => [ES.core.router.current().name, location.search]'), ['install', '?app'], 'and the page the link was for')

            server.stop()
            server = None
            for x in (t, u):
                x.page.context.set_offline(True)
            page.reload()
            H.wait_ready(page)
            c.eq(page.evaluate("() => [ES.VERSION, ES.core.store.peek('log').sessions.length]"), [new, 3], f'{new} opens without internet, with the sessions')
            for x, label in ((t, 'the notice'), (u, 'the link')):
                c.ok(not [e for e in x.errors if 'net::' not in e['text']], f'{label}: no page errors', [e['text'][:160] for e in x.errors][:3])
            browser.close()
    finally:
        if server:
            server.stop()
        shutil.rmtree(base, ignore_errors=True)
    for ok, name, detail in c.items:
        print(('✓ ' if ok else '✗ ') + name + ('' if ok else f' — {detail}'), flush=True)
    print(f'\npwa-upgrade: {len(c.items) - len(c.failed)}/{len(c.items)} passed ({time.time() - t0:.0f} s)')
    return 1 if c.failed else 0


if __name__ == '__main__':
    sys.exit(main())
