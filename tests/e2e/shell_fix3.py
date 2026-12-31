"""Shell checks of brief fix3-ui (fix round 3: FRESH-A-11, FRESH-B-11, RV11-a11y, RV11-play, RV11-claims), on the real
app over HTTP (like Pages):
  - Home: "Play one exercise" above the fold; Exercises: a chip per exercise that brings its card into view;
  - trials: a picked key is filled and the status line echoes the picks; the extra keys' tip shows once; the hidden
    heading names the condition; a right answer moves on after time to read, a tap holds it, Settings' "Wait for me
    after each answer" stops it;
  - Results: a labelled row of trial marks, "Played:" levels, no minutes outside playtest builds; Today explains its
    counts; no toast from Home stays into a set;
  - Credits: the Apache License 2.0, SCOWL and WordNet notices travel with the app;
  - Seek: the tutorial's marked example plays and offers Continue; the practice board is not "trial 1" in the bar,
    the heading or the pause sheet.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py fix3      Outputs: tests/out/fix3/*.png. MIT licence."""
import re
import time

from harness import OUT, Checks, new_tab, wait_ready, close_sheets, wait_state, wait_open

ALL = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation']


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def page(h, viewport=(390, 844), seen=ALL, touch=True):
    tab = new_tab(h.browser, viewport=viewport, real=True, touch=touch)
    pg = tab.page
    pg.goto(h.base + '/index.html')
    wait_ready(pg, 60000)
    close_sheets(pg)
    if seen:
        pg.evaluate("(l) => ES.core.store.update('profile', function (r) { r.tutorials = r.tutorials || {}; l.forEach(function (k) { r.tutorials[k] = true; }); })", seen)
    pg.wait_for_timeout(150)
    return tab, pg


def shot(pg, name):
    OUT.joinpath('fix3').mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(OUT / 'fix3' / (name + '.png')))


def start(pg, ex, trials=3):
    pg.evaluate("""([ex, n]) => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: ex, trials: n, kind: 'normal' }], title: null }); }""", [ex, trials])


def right_keys(pg):
    return pg.evaluate("""() => ES.ui.trialView.current.trial.question.slots.map(s => s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)).indexOf(String(s.answer)))""")


def home_and_exercises(h, c):
    """FRESH-B L14, FRESH-A M5: one exercise by name is one tap from Home, then in reach (1.3: My mix's short rows)."""
    tab, pg = page(h, seen=None)
    pg.evaluate("""() => { const t = Date.now() - 9e7; ES.core.store.update('log', r => { r.sessions = [{ id: 's1', start: t, end: t + 9e5, activeMs: 8e5, answered: 24, sets: [{ ex: 'crowd', n: 24, correct: 18 }] }]; });
      ES.core.store.update('profile', r => { r.cards = Object.assign({}, r.cards, { 'mix.asked': 1 }); }); ES.core.router.go('home', {}, { reset: true }); }""")
    b = pg.evaluate("() => { const e = document.querySelector('[data-one-exercise]'); if (!e) return null; const r = e.getBoundingClientRect(); return { bottom: r.bottom, h: r.height, ih: innerHeight }; }")
    c.ok(b and b['bottom'] <= b['ih'] and b['h'] >= 44, 'home: "My mix, or play one exercise" is a 44 px button above the fold at 390×844', b)
    shot(pg, 'home-390')
    pg.click('[data-one-exercise]')
    pg.wait_for_selector('[data-ex-row]', timeout=5000)
    rows = pg.locator('[data-ex-row]').evaluate_all('(l) => l.map(e => ({ id: e.getAttribute("data-ex-row"), h: e.getBoundingClientRect().height, bottom: e.getBoundingClientRect().bottom }))')
    c.ok(all(e in [x['id'] for x in rows] for e in ALL) and rows[-1]['bottom'] < 2 * 844, 'My mix: every exercise within two screens', rows)
    c.ok('Your mode stays' not in pg.inner_text('.exercises'), 'My mix: no "mode" a new player has not met (FRESH-A L11)')
    errors(c, tab, 'home')
    pg.context.close()


def trials(h, c):
    tab, pg = page(h)
    pg.evaluate("() => ES.ui.toast('A toast from Home')")
    start(pg, 'far', 3)
    wait_state(pg, ['cue', 'listen', 'answer'], 45000)
    c.eq(pg.locator('#toasts .toast').count(), 0, 'set: no toast from Home stays into the set (RV11-play P11)')
    wait_state(pg, 'answer', 45000)
    wait_open(pg)
    st = pg.inner_text('.trial-status').strip()
    # fixT12 (FRESH-12b L2): before the first pick a touch screen shows no line (the labelled rows and the prompt say
    # what to pick); the picks are echoed once made (below)
    c.eq(st, '', 'trial: no answer line before the first pick on a touch screen (FRESH-12b L2)')
    tip = pg.locator('[data-extras-tip]')
    c.ok(tip.count() == 1 and 'counts as a miss' in tip.inner_text(), 'trial: the extra key is explained the first time it shows (FRESH-A L3)', tip.count())
    h1 = pg.inner_text('h1.sr-only')
    cond = pg.evaluate("() => { const e = document.querySelector('.trial-cond .cond-name'); return e ? e.textContent : ''; }")
    c.ok(cond and cond in h1, 'trial: the hidden heading names the condition (RV11-a11y M1)', [h1, cond])
    keys = right_keys(pg)
    pg.locator('.answer-slot[data-slot="0"] .key[data-opt="%d"]' % keys[0]).click()
    pk = pg.evaluate("""() => { const k = document.querySelector('.answer-slot[data-slot="0"] .key.picked'); if (!k) return null;
      const cs = getComputedStyle(k), ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
      return { bg: cs.backgroundColor, color: cs.color, label: k.querySelector('.key-t').textContent, status: document.querySelector('.trial-status').textContent }; }""")
    c.ok(pk and pk['bg'] not in ('rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)') and pk['label'] in pk['status'] and '…' in pk['status'],
         'trial: the first pick fills its key and the status echoes it (FRESH-A M3)', pk)
    shot(pg, 'pick-390')
    pg.locator('.answer-slot[data-slot="1"] .key[data-opt="%d"]' % keys[1]).click()
    wait_state(pg, 'feedback', 8000)
    t0 = time.time()
    live = pg.evaluate("() => document.querySelector('.trial-live').textContent")
    c.ok(live.startswith('Right.') and len(live) < 40, 'trial: the live region says a short verdict (RV11-a11y M5)', live)
    wait_state(pg, ['loading', 'cue', 'listen', 'answer'], 12000)
    dt = time.time() - t0
    c.ok(2.0 <= dt <= 6.5, 'trial: after a right answer the set moves on after time to read (2–5 s)', round(dt, 2))
    wait_state(pg, 'answer', 45000)
    c.eq(pg.locator('[data-extras-tip]').count(), 0, 'trial: the tip shows only once')
    wait_open(pg)
    keys = right_keys(pg)
    for si, k in enumerate(keys):
        pg.locator('.answer-slot[data-slot="%d"] .key[data-opt="%d"]' % (si, k)).click()
    wait_state(pg, 'feedback', 8000)
    pg.mouse.click(5, 300)
    pg.wait_for_timeout(6500)
    c.eq(pg.evaluate("() => document.querySelector('.trial-body').getAttribute('data-state')"), 'feedback', 'trial: a tap during the feedback holds it until Next')
    pg.click('[data-next]')
    wait_state(pg, 'answer', 45000)
    wait_open(pg)
    for si, k in enumerate(right_keys(pg)):
        pg.locator('.answer-slot[data-slot="%d"] .key[data-opt="%d"]' % (si, k)).click()
    wait_state(pg, 'feedback', 8000)
    pg.wait_for_selector('[data-headline]', timeout=20000)
    res = pg.evaluate("""() => ({ lab: (document.querySelector('.glyph-lab') || {}).textContent || '', facts: [...document.querySelectorAll('.facts')].map(e => e.textContent).join(' | '),
      text: document.querySelector('.results').innerText, explain: (document.querySelector('[data-today-explain]') || {}).textContent || '' })""")
    c.ok(res['lab'].startswith('Your trial'), 'results: the row of marks is labelled (FRESH-A L5)', res['lab'])
    c.ok(res['facts'].startswith('Played:') and not re.search(r'\bActive\b', res['text']), 'results: "Played:" levels and no minutes outside playtest builds (RV11-play P13, P14)', res['facts'])
    c.ok(re.search(r'“\d+ of \d+”: .*full day of Far', res['explain']), 'results: the Today card explains its counts (FRESH-B L13)', res['explain'])
    shot(pg, 'results-390')
    errors(c, tab, 'trials')
    pg.context.close()


def wait_setting(h, c):
    tab, pg = page(h)
    pg.evaluate("() => ES.core.store.update('profile', function (r) { r.settings = r.settings || {}; r.settings.waitNext = true; })")
    start(pg, 'crowd', 2)
    wait_state(pg, 'answer', 45000)
    wait_open(pg)
    for si, k in enumerate(right_keys(pg)):
        pg.locator('.answer-slot[data-slot="%d"] .key[data-opt="%d"]' % (si, k)).click()
    wait_state(pg, 'feedback', 8000)
    pg.wait_for_timeout(6000)
    c.eq(pg.evaluate("() => document.querySelector('.trial-body').getAttribute('data-state')"), 'feedback', 'settings: "Wait for me after each answer" keeps the feedback until Next')
    pg.evaluate("() => ES.ui.session.endSetEarly && 0")
    errors(c, tab, 'wait')
    pg.context.close()
    tab, pg = page(h)
    # fix3-core (RV11-code L7): a record kept as it was, not saved, is said plainly with the Settings action
    mig = pg.evaluate("() => { ES.hooks.emit('store:status', { saved: true, lastError: 'migrate', mode: 'local', migrate: ['learner'] }); const t = document.body.innerText; ES.hooks.emit('store:status', ES.core.store.status()); return t; }")
    c.ok('could not be updated by this version' in mig, 'storage: a record this version could not update gets its own banner', mig[:200])
    pg.evaluate("() => ES.core.router.go('settings')")
    pg.wait_for_selector('[data-setting="waitNext"]', timeout=5000)
    c.ok(pg.locator('[data-setting="waitNext"]').count() == 1, 'settings: the switch is there')
    pg.evaluate("() => ES.core.router.go('credits')")
    pg.wait_for_selector('details.notice', timeout=5000)
    n = pg.evaluate("() => [...document.querySelectorAll('details.notice')].map(d => ({ t: d.querySelector('summary').textContent, n: d.querySelector('.notice-text').textContent.length, terms: /TERMS AND CONDITIONS/.test(d.textContent) }))")
    titles = ' | '.join(x['t'] for x in n)
    ap = next((x for x in n if x['t'].startswith('Apache License 2.0')), None)
    c.ok(ap and ap['terms'] and ap['n'] > 9000, 'credits: the Apache License 2.0 text travels with the app (RV11-stimuli S11-04)', titles)
    c.ok('SCOWL' in titles and 'WordNet 1.6' in titles, 'credits: the SCOWL and WordNet 1.6 notices too', titles)
    errors(c, tab, 'credits')
    pg.context.close()


def seek(h, c):
    tab, pg = page(h, seen=[x for x in ALL if x != 'seek'])
    start(pg, 'seek', 2)
    pg.wait_for_selector('.tut-card [data-continue]', timeout=60000)
    pg.wait_for_function("() => { const b = document.querySelector('.tut-card [data-continue]'); return b && !b.disabled; }", timeout=8000)
    pg.click('.tut-card [data-continue]')
    pg.wait_for_selector('[data-board="example"]', timeout=20000)
    s1 = pg.inner_text('[data-example-status]')
    pg.wait_for_selector('[data-example-again]', timeout=20000)
    s2 = pg.inner_text('[data-example-status]')
    c.ok('That is Trace' in s2, 'seek: the tutorial\'s example plays its parts, then offers Hear it again and Continue (FRESH-B H1)', [s1, s2])
    pg.click('.tut-show [data-continue]')
    for _ in range(4):
        pg.wait_for_timeout(300)
        if pg.locator('.tut-card [data-continue]').count():
            pg.wait_for_function("() => { const b = document.querySelector('.tut-card [data-continue]'); return !b || !b.disabled; }", timeout=8000)
            if pg.locator('.tut-card [data-continue]').count():
                pg.click('.tut-card [data-continue]')
    # 1.2 B-16: the tutorial's last step is the practice board itself, hands-on
    pg.wait_for_selector('.tut-show .tr-field', timeout=30000)
    cap = pg.locator('.tut-caption[data-step="show"]').last.inner_text()
    c.ok('Your turn' in cap, 'seek: the tutorial ends with a hands-on practice board (B-16)', cap[:120])
    errors(c, tab, 'seek tutorial')
    pg.context.close()
    # FRESH-B L7 on the in-set practice board, which a player who skipped the tutorial still gets
    tab, pg = page(h, seen=ALL)
    start(pg, 'seek', 2)
    pg.wait_for_selector('.trial .tr-field', timeout=60000)
    pg.wait_for_timeout(300)
    bar = pg.evaluate("() => ({ dots: document.querySelectorAll('.dots li.is-now').length, h1: document.querySelector('h1.sr-only').textContent, level: document.querySelector('.tb-level').textContent })")
    c.ok(bar['dots'] == 0 and 'practice' in bar['h1'] and 'Practice' in bar['level'], 'seek: the practice board is not trial 1 in the bar or heading (FRESH-B L7)', bar)
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    txt = pg.inner_text('.sheet-pause')
    c.ok('practice board' in txt and 'Trial 1' not in txt, 'seek: the pause sheet says practice too', txt)
    pg.click('[data-resume]')
    hear = pg.locator('.tr-hear')
    c.ok(hear.count() == 1 and 'optional' in hear.inner_text(), 'seek: "Hear the voice alone (optional)"', hear.inner_text() if hear.count() else None)
    shot(pg, 'seek-practice-390')
    errors(c, tab, 'seek')
    pg.context.close()


def run(h):
    c = Checks('fix3')
    for part in (home_and_exercises, trials, wait_setting, seek):
        try:
            part(h, c)
        except Exception as e:  # one part crashing is one failure with its reason
            c.ok(False, f'{part.__name__} crashed', repr(e)[:400])
    return c
