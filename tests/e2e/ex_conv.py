#!/usr/bin/env python3
"""Conversation browser test (plan D7; brief docs/dev/briefs/m6-conv.md) at 360×640, light, on the real data. MIT licence.

1. A fresh player starts a Conversation set: the two-minute tutorial runs first (a simulated player taps Continue as
   soon as it is enabled, answers both practice trials right), then a scored set of three conversations (the first
   answered wrong on purpose). Checks: the answers stay out of sight while a conversation plays; the example marks
   every option; the tutorial ends with the Chimera link within 120 s of simulated play; every trial fits 360×640
   while answering and in feedback; right answers are accepted; a miss plays the conversation again by itself with
   its words on screen, one turn a line.
2. A returning player (past the first day, so the set's sounds load before it) plays a typed round: one line per
   question, labelled with it; typed right answers are accepted; with a phone keyboard open (a 360×360 window) the
   line and Done stay in view.
No page errors in either. Screenshots and a JSON report go to tests/out/conv/.
Run:  tools/with-browser.sh python3 tests/e2e/ex_conv.py
"""
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import ex_conv_common as C  # noqa: E402
import harness  # noqa: E402

LIMIT_S = 120


def click(page, sel, timeout=2500):
    try:
        page.locator(sel).first.click(timeout=timeout)
        return True
    except Exception:  # noqa: BLE001 — the step may move on by itself
        return False


def play_tutorial(page, rep):
    """Simulated player through the tutorial; returns seconds to the end card (or None) and what it saw."""
    t0, shots, seen = time.time(), set(), {'held': False, 'practice': 0, 'right': 0, 'example': False}
    while time.time() - t0 < 300:
        s = C.state(page)
        if s['route'] != 'tutorial':
            return None, seen
        if s['step'] == 'end':
            dt = time.time() - t0
            rep.check('tutorial ends with the Chimera link', page.locator('.tut-card a[href="https://discord.gg/chmr"]').count() == 1)
            C.shot(page, 'tutorial-end')
            click(page, '.tut-card [data-continue]')
            return dt, seen
        if s['step'] == 'caption':
            if 'cap:' + s['count'] not in shots:
                shots.add('cap:' + s['count'])
                C.shot(page, 'tutorial-' + s['count'].replace(' ', '').lower())
            if s['cont'] and click(page, '.tut-card [data-continue]'):
                t1 = time.time()
                while time.time() - t1 < 8 and C.state(page)['count'] == s['count'] and C.state(page)['step'] == 'caption':
                    time.sleep(0.1)
                continue
        elif s['trial'] == 'listen':
            if s['held']:
                seen['held'] = True
        elif s['trial'] == 'example' and s['next']:
            if not seen['example']:
                seen['example'] = True
                fit = C.fits(page)
                rep.check('example fits 360×640', fit['ok'], fit)
                notes = page.evaluate("() => Array.from(document.querySelectorAll('.answer .key')).map((k) => k.textContent)")
                rep.check('example: every option is explained', all(len(n) > 8 for n in notes), notes)
                C.shot(page, 'tutorial-example')
            click(page, '[data-next]')
            time.sleep(0.2)
            continue
        elif s['trial'] == 'answer':
            tr = C.current(page)
            fit = C.fits(page)
            rep.check('practice %d fits 360×640 (%s)' % (seen['practice'] + 1, s['count']), fit['ok'], fit)
            C.shot(page, 'tutorial-practice-%d' % (seen['practice'] + 1))
            labels = tr['labels'] if tr else []
            rep.check('practice %d asks a question and who said it' % (seen['practice'] + 1), len(labels) == 2 and labels[1] == 'Who said it?', labels)
            harness.answer_current(page, right=True)
            seen['practice'] += 1
            time.sleep(0.3)
            if page.evaluate("() => !!document.querySelector('.fb-head.is-right')"):
                seen['right'] += 1
            continue
        elif s['trial'] == 'feedback' and s['playing'] != 'auto' and s['next']:
            if 'fb:' + s['count'] not in shots:
                shots.add('fb:' + s['count'])
                fit = C.fits(page)
                rep.check('practice feedback fits 360×640 (%s)' % s['count'], fit['ok'], fit)
                C.shot(page, 'tutorial-feedback-' + s['count'].replace(' ', '').lower())
            click(page, '[data-next]')
            time.sleep(0.3)
            continue
        time.sleep(0.1)
    return None, seen


def play_set(page, rep, n, tag, miss_first=False):
    """Answer the set's trials (the first one wrong when miss_first); returns how many were answered."""
    done, last_id, t0, held, intro = 0, None, time.time(), False, ''
    while done < n and time.time() - t0 < 240:
        s = C.state(page)
        if s['route'] != 'play':
            break
        if s['trial'] == 'listen' and s['held']:
            held = True
        if not s['trial'] and page.locator('[data-intro-start]').count():      # a set's format card ("Top step: type it")
            if not intro:
                intro = page.evaluate("() => document.querySelector('[data-intro-start]').closest('.card, div').innerText")
                C.shot(page, tag + '-intro')
            click(page, '[data-intro-start]')
            time.sleep(0.3)
            continue
        if s['trial'] == 'answer':
            tr = C.current(page)
            if tr and tr['id'] != last_id:
                last_id = tr['id']
                fit = C.fits(page)
                rep.check('%s trial %d fits 360×640 while answering' % (tag, done + 1), fit['ok'], fit)
                if done == 0:
                    C.shot(page, tag + '-answer')
                miss = miss_first and done == 0
                if tr['mode'] == 'type':
                    typed_round(page, rep, tr, tag)
                else:
                    harness.answer_current(page, right=not miss)
                time.sleep(0.3)
                if miss:
                    check_miss(page, rep, tr, tag)
                else:
                    rep.check('%s trial %d: right answers accepted' % (tag, done + 1), page.evaluate("() => !!document.querySelector('.fb-head.is-right')"), tr['labels'])
                    fit = C.fits(page)
                    rep.check('%s trial %d fits 360×640 in feedback' % (tag, done + 1), fit['ok'], fit)
                    if done == 0 or (miss_first and done == 1):
                        C.shot(page, tag + '-feedback')
                done += 1
                continue
        if s['trial'] == 'feedback' and s['next'] and s['playing'] != 'auto':
            click(page, '[data-next]')
            time.sleep(0.3)
            continue
        time.sleep(0.1)
    rep.check('%s: the answers stay out of sight while the conversation plays' % tag, held)
    if intro:
        print('note: %s intro card: %s' % (tag, ' '.join(intro.split())[:200]))
    return done


def check_miss(page, rep, tr, tag):
    rep.check(tag + ': a wrong answer is marked wrong', page.evaluate("() => !!document.querySelector('.fb-head.is-wrong')"))
    try:
        page.wait_for_function("() => document.querySelector('.trial-body').getAttribute('data-playing') === 'auto'", timeout=4000)
        auto = True
    except Exception:  # noqa: BLE001
        auto = False
    rep.check(tag + ': after a miss the conversation plays again by itself', auto)
    words = page.evaluate("() => { const w = document.querySelector('.fb-words'); return w ? w.innerText : ''; }")
    lines = [x for x in words.split('\n') if x.strip()]
    rep.check(tag + ': its words on screen, one turn a line', len(lines) == tr['turns'] and lines[0].startswith('Voice 1:'), lines[:2])
    fit = C.fits(page)
    rep.check(tag + ': miss feedback fits 360×640', fit['ok'], fit)
    C.shot(page, tag + '-miss')
    page.wait_for_function("() => !document.querySelector('.trial-body').getAttribute('data-playing')", timeout=30000)


def typed_round(page, rep, tr, tag):
    harness.wait_open(page)
    lay = page.evaluate("""() => { const f = document.querySelector('.answer-type');
      return f ? { layout: f.getAttribute('data-layout'), labels: Array.from(f.querySelectorAll('.answer-label')).map((l) => l.textContent), n: f.querySelectorAll('.type-input').length } : null; }""")
    # R17 (fix3-conv): a typed round asks one or two questions; two get a labelled line each, one gets a single line
    two = len(tr['labels']) > 1
    rep.check(tag + ': one typed line per question, labelled with it', lay and ((lay['layout'] == 'each' and lay['n'] == 2 and lay['labels'] == tr['labels']) if two else (lay['n'] == 1)), lay)
    page.locator('[data-typed="0"]').focus()
    page.set_viewport_size({'width': 360, 'height': 360})        # a phone keyboard takes the lower half
    time.sleep(0.3)
    vis = page.evaluate("""() => ['[data-typed="0"]', '[data-type-done]'].map((s) => { const r = document.querySelector(s).getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight; })""")
    rep.check(tag + ': with the keyboard open the line and Done stay in view', all(vis), vis)
    clear = page.evaluate("""() => { const p = document.querySelector('.trial-prompt').getBoundingClientRect(),
      l = (document.querySelector('.answer-type .answer-label') || document.querySelector('.answer-type .type-input')).getBoundingClientRect();
      return { prompt: Math.round(p.bottom), line: Math.round(l.top), ok: p.bottom <= l.top + 1 }; }""")
    rep.check(tag + ': with the keyboard open the prompt stays clear of the first line', clear['ok'], clear)
    C.shot(page, tag + '-keyboard')
    page.set_viewport_size({'width': 360, 'height': 640})
    for i, a in enumerate(tr['answers']):
        page.locator('[data-typed="%d"]' % i).fill(a)
    page.locator('[data-type-done]').click()


def main():
    missing = C.build_page()
    if missing:
        print('note: index.html does not list', missing, '- the test page adds them')
    rep = C.Report('ex_conv')
    with harness.http_server() as base, sync_playwright() as p:
        b = harness.launch(p)
        url = base + C.URL_PATH
        # 1. a fresh player: tutorial, then a scored set
        ctx, page = C.new_page(b)
        C.boot(page, url)
        C.start_set(page, 3)
        page.wait_for_function("() => ES.core.router.current() && ES.core.router.current().name === 'tutorial'", timeout=15000)
        dt, seen = play_tutorial(page, rep)
        rep.check('tutorial finished in ≤ %d s of simulated play' % LIMIT_S, dt is not None and dt <= LIMIT_S, 'n/a' if dt is None else '%.1f s' % dt)
        # fix3-ui (FRESH-A M5): one practice conversation now
        rep.check('tutorial: the practice conversation answered right', seen['practice'] == 1 and seen['right'] == 1, seen)
        rep.check('tutorial: the answers stay out of sight while a conversation plays', seen['held'])
        try:
            page.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=10000)
            rep.check('set: three conversations played after the tutorial', play_set(page, rep, 3, 'set', miss_first=True) == 3)
        except Exception as e:  # noqa: BLE001
            rep.check('set: play screen after the tutorial', False, str(e)[:200])
        errs = [e for e in page.errs if 'favicon' not in e]
        rep.check('fresh player: no page errors', not errs, errs[:3])
        ctx.close()
        # 2. a returning player: a typed round
        ctx, page = C.new_page(b)
        C.boot(page, url)
        C.returning_player(page)
        C.start_set(page, 2, answer={'force': True, 'mode': 'type', 'why': 'top'}, tutorial_done=True)
        try:
            page.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=20000)
            rep.check('typed: two conversations played', play_set(page, rep, 2, 'typed') == 2)
        except Exception as e:  # noqa: BLE001
            rep.check('typed: play screen', False, str(e)[:200])
        errs = [e for e in page.errs if 'favicon' not in e]
        rep.check('returning player: no page errors', not errs, errs[:3])
        ctx.close()
        b.close()
    return rep.done()


if __name__ == '__main__':
    sys.exit(main())
