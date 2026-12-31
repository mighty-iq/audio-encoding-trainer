"""Browser checks of brief fix4-ui (fix round 4: RV11b-claims, fresh player C), on the real app over HTTP (like Pages),
with screenshots at 390×844, 360×640 and 1366×768 of every screen the round changed:
  - Far: after a miss the echo line follows the trial's delivered direct-to-echo ratio; ring labels sit above the room
    outline (FRESH-C 8);
  - tutorial: the phone header keeps the exercise's whole name, the playtest pencil is a 44 px target, Skip asks first
    (FRESH-C 9, 10, 13);
  - Seek: "Give up and show the path", Help opens on Trace while a Trace board is on screen, and the bar shows the
    board just played during its feedback (FRESH-C 2, 4, 12);
  - Today and the week card after a session ended early (RV11b-C3, FRESH-C 6, 7);
  - Exercises: the header stays at the top after a jump (FRESH-C 14); a first-day Repair card and tutorial speak of
    phrases (FRESH-C 3);
  - the light welcome's link is a 44 px target (FRESH-C 11); the floating Note leaves the page's right gutter clear (10);
  - Progress and Home: old test-build marks explained, rung wording, a room gift by room, a yardstick one step up
    (RV11b-C4, C7, C8, C11).
Run: tools/with-browser.sh python3 tests/e2e/run_all.py fix4      Outputs: tests/out/fix4/*.png. MIT licence."""
import re
import time

from harness import OUT, Checks, new_tab, wait_ready, close_sheets, wait_state, wait_open, skip_tutorial
import ex_b_common as C

ALL = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation']
SIZES = {'390': (390, 844), '360': (360, 640), 'desk': (1366, 768)}


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def page(h, size='390', seen=ALL, playtest=False, touch=None, init=None):
    vp = SIZES[size]
    tab = new_tab(h.browser, viewport=vp, real=True, touch=(size != 'desk') if touch is None else touch, init=init)
    pg = tab.page
    pg.goto(h.base + '/index.html')
    wait_ready(pg, 60000)
    close_sheets(pg)
    pg.evaluate("""([l, pt]) => ES.core.store.update('profile', function (r) { r.tutorials = r.tutorials || {}; (l || []).forEach(function (k) { r.tutorials[k] = true; });
      r.settings = r.settings || {}; r.settings.playtest = !!pt; })""", [seen or [], playtest])
    if playtest:
        pg.evaluate("() => { ES.core.playtest.mountFloating(); }")
    pg.wait_for_timeout(150)
    return tab, pg


def shot(pg, name):
    OUT.joinpath('fix4').mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(OUT / 'fix4' / (name + '.png')))


def start(pg, ex, trials=3):
    pg.evaluate("""([ex, n]) => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: ex, trials: n, kind: 'normal' }], title: null }); }""", [ex, trials])


def wrong_keys(pg):
    return pg.evaluate("""() => ES.ui.trialView.current.trial.question.slots.map(s => { const o = s.options.map(x => String(x && typeof x === 'object' ? (x.id ?? x.value) : x));
      const a = o.indexOf(String(s.answer)); return a === 0 ? 1 : 0; })""")


def right_keys(pg):
    return pg.evaluate("() => ES.ui.trialView.current.trial.question.slots.map(s => s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)).indexOf(String(s.answer)))")


def tap_keys(pg, keys):
    for si, k in enumerate(keys):
        pg.locator('.answer-slot[data-slot="%d"] .key[data-opt="%d"]' % (si, k)).click()


def end_session(pg):
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    pg.click('[data-end-set]')
    pg.wait_for_selector('[data-next-set]', timeout=15000)
    pg.click('[data-next-set]')
    pg.wait_for_timeout(400)


# ---- Far: the echo line and the ring labels
def far(h, c):
    for size in ('390', '360', 'desk'):
        tab, pg = page(h, size)
        start(pg, 'far', 2)
        wait_state(pg, 'answer', 60000)
        wait_open(pg)
        info = pg.evaluate("""() => { const t = ES.ui.trialView.current.trial, svg = document.querySelector('.trial-field svg'), all = svg ? [...svg.children] : [];
          const room = all.findIndex(e => e.classList && e.classList.contains('f-room')), dist = all.map((e, i) => e.classList && e.classList.contains('f-dist') ? i : -1).filter(i => i >= 0);
          const lab = svg && svg.querySelector('.f-dist'), r = lab ? lab.getBoundingClientRect() : null, fr = svg ? svg.getBoundingClientRect() : null;
          return { drr: t.meta.acoustics && t.meta.acoustics.drrDb, dist: (t.audio.room || t.meta.room).dist, room, labels: dist, labH: r ? r.height : null,
            tiny: document.querySelector('.trial-field').classList.contains('is-tiny'), field: fr ? Math.round(Math.min(fr.width, fr.height)) : null }; }""")
        c.ok(info['room'] < 0 or (info['labels'] and min(info['labels']) > info['room']), f'far {size}: ring labels are drawn after the room outline (FRESH-C 8)', info)
        c.ok((info['tiny'] and not info['labH']) or (not info['tiny'] and info['labH'] and info['labH'] >= 6.5),
             f'far {size}: ring labels at least 6.5 px tall, or none on a thumbnail field (FRESH-C 8)', info)
        shot(pg, f'far-trial-{size}')
        tap_keys(pg, wrong_keys(pg))
        wait_state(pg, 'feedback', 8000)
        fb = pg.evaluate("() => (document.querySelector('.trial-body .fb-text') || document.querySelector('.trial-body .trial-feedback') || {}).textContent || document.querySelector('.trial-body').innerText")
        drr = info['drr']
        if info['dist'] >= 2 and drr is not None:
            n = round(abs(drr))
            want = ('much louder than the voice itself, by about %d dB' % n) if drr <= -6 else ('about %d dB louder than the voice itself' % n) if drr <= -1.5 \
                else 'about as loud as the voice itself' if drr < 1.5 else ('still about %d dB louder than its echo' % n)
            c.ok(want in fb and ('much louder' not in fb or drr <= -6), f'far {size}: the echo line follows the delivered ratio (RV11b-C1)', [drr, fb[:260]])
        else:
            c.ok('much louder' not in fb, f'far {size}: no echo claim at {info["dist"]} m', fb[:200])
        shot(pg, f'far-miss-{size}')
        errors(c, tab, f'far {size}')
        pg.context.close()


# ---- the tutorial header, the pencil and Skip
def tutorial(h, c):
    for size in ('390', '360', 'desk'):
        tab, pg = page(h, size, seen=[x for x in ALL if x != 'conversation'], playtest=True)
        start(pg, 'conversation', 2)
        pg.wait_for_selector('.tut-bar .tb-title', timeout=60000)
        pg.wait_for_timeout(300)
        t = pg.evaluate("""() => { const e = document.querySelector('.tut-bar .tb-title'), n = document.querySelector('.tut-bar .tb-note'), s = document.querySelector('[data-skip-tutorial]');
          const r = (x) => x ? x.getBoundingClientRect() : null;
          return { text: e.textContent, cut: e.scrollWidth > e.clientWidth + 1, note: n ? { w: r(n).width, h: r(n).height } : null, skip: s ? { w: r(s).width, h: r(s).height } : null }; }""")
        c.ok(not t['cut'], f'tutorial {size}: "{t["text"]}" is not cut (FRESH-C 9)', t)
        c.ok(t['note'] is None or (t['note']['w'] >= 43.5 and t['note']['h'] >= 43.5), f'tutorial {size}: the playtest pencil is a 44 px target (FRESH-C 10)', t['note'])
        shot(pg, f'tutorial-head-{size}')
        pg.click('[data-skip-tutorial]')
        pg.wait_for_selector('.sheet-skip', timeout=5000)
        txt = pg.inner_text('.sheet-skip')
        c.ok('Skip the tutorial?' in txt and 'first trial counts' in txt and 'replay' in txt, f'tutorial {size}: Skip asks first and says what happens (FRESH-C 13)', txt)
        shot(pg, f'tutorial-skip-{size}')
        pg.click('[data-skip-cancel]')
        pg.wait_for_timeout(300)
        c.ok(pg.locator('.tut-bar').count() == 1 and pg.evaluate("() => ES.core.router.current().name") == 'tutorial', f'tutorial {size}: "Back to the tutorial" stays in it')
        skip_tutorial(pg)
        pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=20000)
        c.ok(True, f'tutorial {size}: "Skip it" starts the set')
        errors(c, tab, f'tutorial {size}')
        pg.context.close()


# ---- Seek: give up, Help order, the bar during feedback
PREP = """() => { const T = ES.engine.items.seek.trace, L = ES.engine.learner; L.sync && L.sync(); L.state.cond['seek:base'] = { n: 5, acc: 0.7, at: Date.now() };
  const st = T.load(L); st.prac = 1; st.at = Date.now(); T.save(L, st); L.save(); }"""


def seek(h, c):
    for size in ('390', 'desk'):
        tab, pg = page(h, size, touch=False)
        pg.evaluate(PREP)
        pg.evaluate("""() => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: 'seek', trials: 3, kind: 'normal', board: 'trace' }], title: null }); }""")
        t0 = time.time()
        pk = None
        while time.time() - t0 < 40:
            pk = C.seek_peek(pg)
            if pk and pk.get('board') and pk.get('phase') == 'ready':
                break
            pg.wait_for_timeout(150)
        c.ok(pk and pk.get('phase') == 'ready', f'seek {size}: a scored Trace board', pk and pk.get('phase'))
        if not pk or pk.get('phase') != 'ready':
            pg.context.close()
            continue
        pg.click('[data-help]') if pg.locator('[data-help]').count() else pg.locator('.trial-bar button', has_text='?').first.click()
        pg.wait_for_selector('.sheet-help', timeout=5000)
        hs = pg.evaluate("() => [...document.querySelectorAll('.sheet-help h3')].map(e => e.textContent)")
        c.ok(hs and hs[0].startswith('Trace'), f'seek {size}: Help on a Trace board opens on Trace (FRESH-C 4)', hs)
        shot(pg, f'seek-help-{size}')
        close_sheets(pg)
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(300)
        x, y = C.field_xy(pg, pk['board']['start'][0], pk['board']['start'][1])
        pg.mouse.move(x, y)
        pg.mouse.down()
        t1 = time.time()
        while time.time() - t1 < 10 and (C.seek_peek(pg) or {}).get('phase') != 'trace':
            pg.wait_for_timeout(100)
        pg.mouse.move(x + 3, y - 6)
        pg.wait_for_timeout(600)
        pg.mouse.up()
        pg.wait_for_timeout(300)
        give = pg.locator('.tr-give')
        lab = give.first.inner_text() if give.count() else ''
        aria = give.first.get_attribute('aria-label') if give.count() else ''
        c.ok(lab == 'Give up and show the path' and 'not finished' in (aria or ''), f'seek {size}: the give-up button says what it does (FRESH-C 2)', [lab, aria])
        shot(pg, f'seek-paused-{size}')
        give.first.click()
        pg.wait_for_selector('.tr-body .fb-head', timeout=8000)
        bar = pg.evaluate("() => ({ dots: document.querySelector('.dots') ? document.querySelector('.dots').getAttribute('aria-label') : '', h1: document.querySelector('h1.sr-only').textContent })")
        c.ok('Trial 1 of' in bar['dots'] and 'trial 1 of' in bar['h1'], f'seek {size}: the bar shows the board just played during its feedback (FRESH-C 12)', bar)
        shot(pg, f'seek-feedback-{size}')
        errors(c, tab, f'seek {size}')
        pg.context.close()


# ---- Today and the week card after a session ended early; the Conversation-only Today line
def today(h, c):
    for size in ('390', '360', 'desk'):
        today_one(h, c, size)


def today_one(h, c, size):
    tab, pg = page(h, size)
    start(pg, 'conversation', 4)
    wait_state(pg, 'answer', 60000)
    wait_open(pg)
    tap_keys(pg, right_keys(pg))
    wait_state(pg, 'feedback', 8000)
    pg.wait_for_timeout(300)
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    pg.click('[data-end-set]')
    pg.wait_for_selector('[data-next-set]', timeout=15000)
    lead = pg.evaluate("() => [...document.querySelectorAll('.today .hint')].map(e => e.textContent).join(' | ')")
    shot(pg, f'results-set-{size}')
    pg.click('[data-next-set]')
    pg.wait_for_selector('.results', timeout=10000)
    pg.wait_for_timeout(400)
    r = pg.evaluate("""() => ({ explain: (document.querySelector('[data-today-explain]') || {}).textContent || '', lead: '',
      week: (document.querySelector('.week') || {}).textContent || '', why: (document.querySelector('[data-week-why]') || {}).textContent || '' })""")
    c.ok(re.search(r'“\d+ of \d+”: 1 Conversation trial done today, counted as 2', r['explain']) is not None, 'today: a Conversation count says trials and how they count (RV11b-C3)', r['explain'])
    c.ok('any exercise any day' in lead, 'today: the lead is a plan, not a limit (FRESH-C 7)', lead)
    c.ok('0 sessions' in r['week'] and 'at least halfway' in r['why'], 'week: a session ended early is not counted, and the card says why (FRESH-C 6)', [r['week'][:80], r['why']])
    shot(pg, f'results-done-{size}')
    errors(c, tab, f'today {size}')
    pg.context.close()


# ---- Exercises: sticky header; first-day Repair; light welcome link; Note gutter
def exercises(h, c):
    for size in ('390', '360', 'desk'):
        exercises_one(h, c, size)


def exercises_one(h, c, size):
    tab, pg = page(h, size, seen=[x for x in ALL if x != 'repair'], playtest=True)
    pg.evaluate("() => ES.core.router.go('exercises')")
    pg.wait_for_selector('.ex-jump', timeout=8000)
    note = pg.evaluate("""() => { const n = document.getElementById('pt-float'); if (!n) return null; const nl = n.getBoundingClientRect().left;
      const hit = [...document.querySelectorAll('.wrap .card, .wrap .btn')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > nl + 0.5; }).map(e => e.className).slice(0, 4);
      return { left: nl, hit }; }""")
    c.ok(note is not None and not note['hit'], f'exercises {size}: the floating Note leaves the cards and buttons clear (FRESH-C 10)', note)
    rep = pg.evaluate("() => { const r = document.querySelector('[data-ex-row=\"repair\"]'); return r ? r.innerText : ''; }")
    c.ok('Catch them through the gaps' in rep or 'listening in the gaps' in rep, 'exercises: a first-day Repair card names phrases, not sentences (FRESH-C 3)', rep[:200])
    c.ok('hold the sentence' not in rep, 'exercises: no "hold the sentence" on the first day', rep[:200])
    pg.click('[data-ex-jump="conversation"]')
    pg.wait_for_timeout(300)
    s = pg.evaluate("""() => { const h = document.querySelector('.exercises > .page-head').getBoundingClientRect(), r = document.querySelector('[data-ex-row="conversation"]').getBoundingClientRect();
      return { headTop: h.top, headBottom: h.bottom, row: r.top, back: !!document.querySelector('.exercises > .page-head [data-back]') }; }""")
    c.ok(abs(s['headTop']) < 1 and s['back'] and s['row'] >= s['headBottom'] - 1, f'exercises {size}: after a jump the header with Back stays at the top (FRESH-C 14)', s)
    shot(pg, f'exercises-jump-{size}')
    pg.evaluate("() => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: 'repair', trials: 2, kind: 'normal' }], title: null }); }")
    pg.wait_for_selector('.tut-card .tut-text', timeout=60000)
    cap = pg.inner_text('.tut-card .tut-text')
    c.ok('a name, a word and a number' in cap, 'repair: a first-day tutorial speaks of call-sign phrases (FRESH-C 3)', cap)
    shot(pg, f'repair-tutorial-first-{size}')
    errors(c, tab, f'exercises {size}')
    # the second launch: the light welcome
    pg.evaluate("() => ES.core.store.update('profile', function (r) { r.tutorials = r.tutorials || {}; r.tutorials.repair = true; })")
    pg.goto(h.base + '/index.html')
    wait_ready(pg, 60000)
    pg.wait_for_selector('.sheet-chimera-light', timeout=8000)
    lk = pg.evaluate("() => { const a = document.querySelector('.sheet-chimera-light a.chimera-link'); const r = a.getBoundingClientRect(); return { h: r.height, w: r.width, href: a.href, target: a.target }; }")
    c.ok(lk['h'] >= 43.5 and lk['href'] == 'https://discord.gg/chmr' and lk['target'] == '_blank', f'welcome {size}: the light welcome\'s link is a 44 px target (FRESH-C 11)', lk)
    shot(pg, f'welcome-light-{size}')
    pg.context.close()


# ---- Progress and Home texts: old marks, rungs, a room gift, a yardstick one step up
GAME = """() => { const t = Date.now(), DAY = 864e5, M = ES.data.manifest.clips;
  ES.game.core.update(function (r) {
    r.start.far = { at: t - 40 * DAY, v1: true, done: 1, last: t - DAY };
    r.marks['d:far.dist#1'] = { kind: 'dial', ex: 'far', dial: 'dist', k: 1, p: [], n: 2, c: t - 9 * DAY };
    (ES.game.cast.list() || []).forEach(function (cv) { r.cast[cv.id] = { met: t - 40 * DAY, n: 3 }; });
    r.yard.far = { tier: 1, at: t - 20 * DAY, runs: [{ at: t - 34 * DAY, day: 'a', tier: 0, k: 11, n: 12 }, { at: t - 20 * DAY, day: 'b', tier: 0, k: 12, n: 12 }] };
  });
  ES.core.store.update('log', function (r) { r.sessions = (r.sessions || []).concat([{ id: 'old1', start: t - 20 * DAY, end: t - 20 * DAY + 6e5, sets: [{ ex: 'far', n: 20 }] }]); });
}"""


def game(h, c):
    for size in ('390', '360', 'desk'):
        tab, pg = page(h, size)
        pg.evaluate(GAME)
        pg.evaluate("() => ES.core.router.go('home', {}, { reset: true })")
        pg.wait_for_timeout(600)
        home = pg.evaluate("""() => ({ gift: (document.querySelector('[data-game-gift]') || {}).innerText || '', yard: (document.querySelector('[data-game-yard]') || {}).innerText || '' })""")
        c.ok(home['gift'] and 'new room' not in home['gift'] and '(' not in home['gift'].split('(about')[0] and 'measured for its echo' in home['gift'],
             f'home {size}: the room gift names a room plainly and never "new" (RV11b-C4)', home['gift'][:220])
        c.ok('One step harder than last time' in home['yard'], f'home {size}: the yardstick card names the step up (RV11b-C11)', home['yard'][:200])
        pg.evaluate("() => { const e = document.querySelector('[data-game-gift]'); if (e) e.scrollIntoView({ block: 'center' }); }")
        pg.wait_for_timeout(200)
        shot(pg, f'home-gift-{size}')
        pg.evaluate("() => { const e = document.querySelector('[data-game-yard]'); if (e) e.scrollIntoView({ block: 'center' }); }")
        pg.wait_for_timeout(200)
        shot(pg, f'home-yard-{size}')
        pg.evaluate("() => ES.core.router.go('progress')")
        pg.wait_for_selector('[data-level-card]', timeout=8000)
        pg.click('[data-level-rule] summary')
        pg.wait_for_selector('[data-old-marks]')
        lv = pg.inner_text('[data-level-card]')
        c.ok('It stays yours.' in lv and '99.5 %' in lv, f'progress {size}: how a rung counts (1.3 S3)', lv[:400])
        c.ok(pg.locator('[data-old-marks]').count() == 1, f'progress {size}: a test build\'s old marks are explained (RV11b-C8)')
        shot(pg, f'progress-{size}')
        errors(c, tab, f'game {size}')
        pg.context.close()


def crowd_and_credits(h, c):
    for size in ('360', 'desk'):
        tab, pg = page(h, size)
        start(pg, 'crowd', 2)
        wait_state(pg, 'answer', 60000)
        pr = pg.inner_text('.trial-prompt')
        c.ok(re.match(r'Follow the voice that says “[A-Z][a-z]+”: (tap|pick) its ', pr) is not None or 'Follow the voice' in pr, f'crowd {size}: the voice is named by what it says (S11b-08)', pr)
        shot(pg, f'crowd-trial-{size}')
        errors(c, tab, f'crowd {size}')
        pg.context.close()
    tab, pg = page(h, '390')
    pg.evaluate("() => ES.core.router.go('credits')")
    pg.wait_for_selector('details.notice', timeout=8000)
    titles = pg.evaluate("() => [...document.querySelectorAll('details.notice summary')].map(e => e.textContent)")
    c.ok(any(t.startswith('Aachen Impulse Response database (MIT)') for t in titles), 'credits: the AIR MIT notice travels with the app (S11b-09)', titles)
    pg.evaluate("() => { const d = [...document.querySelectorAll('details.notice')].find(e => /Aachen/.test(e.textContent)); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }")
    pg.wait_for_timeout(200)
    shot(pg, 'credits-air-390')
    errors(c, tab, 'credits')
    pg.context.close()


def run(h):
    c = Checks('fix4')
    for part in (far, tutorial, seek, today, exercises, game, crowd_and_credits):
        try:
            part(h, c)
        except Exception as e:  # a part that crashes is one failure with its reason; the others still run
            c.ok(False, f'{part.__name__}: crashed', repr(e)[:400])
    return c
