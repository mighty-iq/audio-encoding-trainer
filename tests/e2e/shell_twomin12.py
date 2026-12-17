"""1.2 M7 (fixT12; FRESH-12 M1, M10, M11): the two-minute start and the surprises opt-in, for a careful reader.
- Two-minute start, measured as FRESH-12 measured it (a fresh profile: the welcome → Home "Play one exercise" →
  Exercises, Crowd "Play a set" → the tutorial → the set's first trial, answered right), on a phone (390×844, touch)
  and a desktop (1366×768). The reader reads every instruction word at 230 words a minute, overlapping the sound;
  0.8 s a tap; 1.2 s per answer row once the options are open (FRESH-12's counts: the welcome sheet, Home's hero, the
  Exercises lead and Crowd's card, the tutorial's captions with their hints, the prompt on its first two trial steps,
  the feedback, and the trial's bar, condition and prompt). The run goes as fast as the app allows and adds the
  reading where it is longer than the app's own wait; the modelled time must stay within 1:50.
- The tutorial gives time to read before each sound (FRESH-12 M10): no sound starts within 1.4 s of its step.
- The surprises opt-in on its default path (FRESH-12 M11): about 250 words (all visible text, labels included, at
  most 300; the prose without labels at most 250), so a careful reader is through in well under five minutes, and a
  briefing of at most 70 words (under 20 s). Needs data/ and audio/."""
import re
import time

from harness import Checks, new_tab, file_url, wait_ready, preset

WPM, TAP, ROW, LIMIT = 230, 0.8, 1.2, 110.0
DAY = time.strftime('%a %b %d %Y')
TUT = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}
WORDS_JS = """(sels) => { const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
  for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
  const seen = new Set(), text = [];
  sels.forEach((s) => document.querySelectorAll(s).forEach((e) => { if (seen.has(e) || !vis(e)) return; for (const p of seen) if (p.contains(e)) return; seen.add(e); text.push(e.innerText); }));
  const t = text.join(' ').replace(/[✓✕›]/g, ' ');
  return (t.match(/[A-Za-z0-9’'%.:-]+/g) || []).filter(w => /[A-Za-z0-9]/.test(w)).length; }"""


def two_minutes(h, c, kind):
    tag = 'phone' if kind == 'phone' else 'desktop'
    tab = new_tab(h.browser, viewport=(390, 844) if kind == 'phone' else (1366, 768), real=True, touch=kind == 'phone')
    pg = tab.page
    model, log, clicked = 0.0, [], [0.0]

    def click(sel):
        pg.click(sel)
        clicked[0] = time.time()

    def words(sels):
        return pg.evaluate(WORDS_JS, sels)

    def add(name, wait_s, n_words, taps=1, rows=0, since=None):
        # the app's own time from the last tap to this screen (a transition, a sound being prepared), then the longer of
        # reading and the app's wait on the screen, then the taps and answer rows
        nonlocal model
        trans = max(0.0, since - clicked[0]) if since and clicked[0] else 0.0
        t = trans + max(wait_s, n_words / WPM * 60) + taps * TAP + rows * ROW
        model += t
        log.append(f'{name} {t:.1f}s ({n_words} w, app {trans + wait_s:.1f}s)')

    def state():
        return pg.evaluate("() => { const r = ES.core.router.current(); const b = document.querySelector('.trial-body'); const k = document.querySelector('.tut-card, .tut-caption');"
                           "return { route: r && r.name, tb: b ? b.dataset.state : null, step: k ? k.dataset.step : null, count: (document.querySelector('.tut-count') || {}).textContent || '' }; }")

    def answer_right():
        slots = pg.evaluate("""() => ES.ui.trialView.current.trial.question.slots.map(s => ({ answer: String(s.answer), options: s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)) }))""")
        for si, s in enumerate(slots):
            pg.locator(f'.answer-slot[data-slot="{si}"] .key[data-opt="{s["options"].index(s["answer"])}"]').click()
        return len(slots)

    t0 = time.time()
    pg.goto(file_url())
    pg.wait_for_selector('.sheet-chimera', timeout=60000)
    model += time.time() - t0
    log.append(f'load {model:.1f}s')
    add('welcome', 0, words(['.sheet-chimera .sheet-title', '.sheet-chimera p']))
    pg.get_by_role('button', name='Start listening').click()
    clicked[0] = time.time()
    pg.wait_for_selector('.home-hero-text', timeout=10000)
    add('home', 0, words(['.home-hero-text .eyebrow', '.home-hero-text h1', '.home-hero-text .lead', '.home-hero-text .btn']), since=time.time())
    click('[data-one-exercise]')
    pg.wait_for_selector('[data-ex-row="crowd"]', timeout=10000)
    add('exercises', 0, words(['.exercises h1', '.exercises .lead', '[data-ex-row="crowd"] h2', '[data-ex-row="crowd"] p']), since=time.time())
    click('[data-ex-play="crowd"]')
    pg.wait_for_function("() => ES.core.router.current().name === 'tutorial' && document.querySelector('.tut-card, .tut-caption')", timeout=30000)
    k, lead_ok = 0, True
    while True:
        st = state()
        if st['route'] != 'tutorial':
            break
        k += 1
        t1 = time.time()
        if st['step'] in ('caption', 'end'):
            n = words(['.tut-bar .tb-title', '.tut-count', '.tut-card h2', '.tut-card .tut-text', '.tut-card p'] if st['step'] == 'caption' else ['.tut-card .tut-text', '.tut-card p'])
            pg.wait_for_function("() => { const b = document.querySelector('.tut-card [data-continue]'); return b && !b.disabled; }", timeout=10000)
            add(f'tutorial {st["count"]} {st["step"]}', time.time() - t1, n, since=t1)
            click('.tut-card [data-continue]')
            if st['step'] == 'end':
                break
            pg.wait_for_function("(p) => ((document.querySelector('.tut-count') || {}).textContent || '') !== p || ES.core.router.current().name !== 'tutorial'", arg=st['count'], timeout=20000)
            continue
        n = words(['.tut-caption'] + (['.trial-prompt'] if k <= 2 else []))
        # FRESH-12 M10: the sound waits until the step could be read (no sound in its first 1.4 s)
        listen_at = None
        for _ in range(200):
            s2 = pg.evaluate("() => (document.querySelector('.trial-body') || {}).dataset ? document.querySelector('.trial-body').dataset.state : null")
            if s2 in ('listen', 'answer', 'example', 'feedback'):
                listen_at = time.time() - t1
                break
            pg.wait_for_timeout(50)
        if listen_at is not None and listen_at < 1.4:
            lead_ok = False
        if st['step'] == 'demo':
            pg.wait_for_function("() => document.querySelector('.trial-body').dataset.state === 'example'", timeout=40000)
            add(f'tutorial {st["count"]} example', time.time() - t1, n, taps=0, since=t1)
            add('  its marked answer', 0, words(['.trial-feedback', '.key-note']))
        else:
            pg.wait_for_function("() => document.querySelector('.trial-body').dataset.state === 'answer'", timeout=40000)
            wait = time.time() - t1
            pg.wait_for_timeout(450)                    # past the fast-answer threshold
            rows = answer_right()
            add(f'tutorial {st["count"]} practice', wait, n, taps=0, rows=rows, since=t1)
            pg.wait_for_function("() => document.querySelector('.trial-body').dataset.state === 'feedback'", timeout=20000)
            add('  its feedback', 0, words(['.trial-feedback']))
        click('.trial-actions [data-next]')
        pg.wait_for_function("(p) => ((document.querySelector('.tut-count') || {}).textContent || '') !== p || ES.core.router.current().name !== 'tutorial'", arg=st['count'], timeout=20000)
    t1 = clicked[0]
    pg.wait_for_function("() => ES.core.router.current().name === 'play' && document.querySelector('.trial-body') && document.querySelector('.trial-body').dataset.state === 'answer'", timeout=60000)
    n = words(['.trial-bar .tb-title', '.trial-bar .tb-level', '.dots-count', '.trial-cond', '.trial-cond-note', '.trial-prompt'])
    wait = time.time() - t1
    pg.wait_for_timeout(450)
    rows = answer_right()
    add('first trial', wait, n, taps=0, rows=rows)
    pg.wait_for_function("() => document.querySelector('.trial-body').dataset.state === 'feedback'", timeout=20000)
    right = pg.evaluate("() => { const r = ES.ui.session.currentSet().results; return !!(r.length && r[r.length - 1].correct); }")
    c.ok(right, f'{tag}: the first trial of the set is answered and scored right')
    c.ok(model <= LIMIT, f'{tag}: a careful reader answers the first scored Crowd trial within 1:50 ({model:.0f} s)', ' · '.join(log))
    c.ok(lead_ok, f'{tag}: no tutorial sound starts before its step could be read (1.4 s)')
    print(f'    two-minute start, {tag}: {model:.1f} s modelled · ' + ' · '.join(log), flush=True)
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')
    pg.context.close()


OPTIN_WORDS = """(labels) => { const r = document.querySelector('[data-surprise-screen]'); if (!r) return null; const t = [], p = [];
  const walk = (e, lab) => { if (e.nodeType === 3) { (lab ? t : p).push(e.textContent); return; } if (e.nodeType !== 1) return;
    const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.matches('.page-head, .page-foot, .sr-only')) return;
    const l = lab || e.matches('button, .eyebrow, h1, dt, [role=status]'); e.childNodes.forEach((x) => walk(x, l)); };
  walk(r, false);
  const n = (a) => (a.join(' ').match(/[A-Za-z0-9’'%.:-]+/g) || []).filter(w => /[A-Za-z0-9]/.test(w)).length;
  return { step: r.dataset.surpriseScreen, prose: n(p), all: n(p) + n(t) }; }"""


def optin(h, c):
    prof = {'v': 2, 'welcomeSeen': 1, 'tutorials': TUT, 'settings': {'volumeSet': 1, 'surprise': {'mode': 'off', 'unlocked': {'crowd': DAY}}}}
    tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True, init=preset({'profile': prof}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    for _ in range(4):
        b = pg.locator('.sheet .sheet-actions .btn-primary')
        if not b.count():
            break
        b.last.click()
        pg.wait_for_timeout(120)
    pg.click('[data-surprise-open]')
    tot_all = tot_prose = 0
    steps = []
    for _ in range(6):
        pg.wait_for_timeout(200)
        w = pg.evaluate(OPTIN_WORDS, None)
        steps.append(w)
        s = w['step']
        if s == 'what':
            txt = pg.inner_text('[data-surprise-screen]')
            c.ok('Lab check-ins' in txt and 'Path or Free' in txt and 'tutorials' in txt, 'opt-in: where surprises come, the Lab’s two check-ins included (C12-03, C12-07)', txt[:300])
            c.ok('hyperacusis' in pg.inner_text('[data-surprise-who]'), 'opt-in: the who-should-leave-it-off line')
            c.eq(pg.evaluate('ES.ui.surprise.mode()'), 'off', 'opt-in: nothing changes before Done')
            pg.click('[data-surprise-next]')
        elif s == 'sample':
            pg.click('[data-sample-play]')
            pg.wait_for_timeout(300)
            pg.click('[data-sample-stop]')
            pg.wait_for_timeout(600)
            c.ok(pg.inner_text('[data-sample-status]').startswith('Stopped') or 'training sounds' in pg.inner_text('[data-sample-status]'),
                 'opt-in: Stop reads as stopped, never as heard (RV12-play L1)', pg.inner_text('[data-sample-status]'))
            pg.click('[data-surprise-next]')
        elif s == 'brief':
            bw = pg.evaluate("() => (document.querySelector('.surprise-brief').innerText.match(/[A-Za-z0-9’'%.:-]+/g) || []).length")
            c.ok(bw <= 70, f'opt-in: the briefing has at most 70 words, under 20 s for a careful reader ({bw})')
            c.ok('Pause' in pg.inner_text('.surprise-brief'), 'opt-in: the briefing names Stop surprises between trials and in Pause')
            pg.click('[data-brief-ok]')
        elif s == 'set':
            c.ok(pg.locator('[data-set-row="call"]').is_hidden(), 'opt-in: the call sign waits for Full')
            pg.click('[data-set-change="kinds"]')
            for k in ('siren', 'cheer'):
                pg.click(f'label:has([data-setting="kind-{k}"])')
            note = pg.inner_text('[data-kinds-note]') if pg.locator('[data-kinds-note]').is_visible() else ''
            c.ok('step' in note or 'Soft' in note, 'opt-in: with sirens and cheers off, one line says where surprises now start (fixE12 kindsNote, RV12-play H3)', note)
            for k in ('siren', 'cheer'):
                pg.click(f'label:has([data-setting="kind-{k}"])')
            c.ok(not pg.locator('[data-kinds-note]').is_visible(), 'opt-in: the note goes when the kinds come back')
            pg.click('[data-set-change="kinds"]')
            steps[-1] = pg.evaluate(OPTIN_WORDS, None)
            pg.click('[data-surprise-finish]')
        elif s == 'done':
            c.ok('Surprises: Soft' in pg.inner_text('h1'), 'opt-in: the summary names the mode')
            break
    tot_all = sum(x['all'] for x in steps)
    tot_prose = sum(x['prose'] for x in steps)
    c.eq([x['step'] for x in steps], ['what', 'sample', 'brief', 'set', 'done'], 'opt-in: four steps and the summary')
    c.ok(tot_all <= 300 and tot_prose <= 250, f'opt-in: about 250 words on the default path ({tot_prose} of prose, {tot_all} with every label)', steps)
    c.ok(tot_all / WPM * 60 < 300, 'opt-in: readable in well under five minutes')
    s = pg.evaluate("ES.core.store.get('profile').settings.surprise")
    c.ok(s['mode'] == 'soft' and s['kinds'].get('siren') is True and s['briefedAt'] > 0, 'opt-in: stored as chosen', s)
    # Settings › Surprises: 44-px targets (RV12-play L3) and the kinds note
    pg.click('[data-surprise-done]')
    pg.evaluate("ES.core.router.go('surprises')")
    pg.wait_for_selector('[data-surprise-screen="settings"]', timeout=5000)
    sz = pg.evaluate("() => { const s = document.querySelector('[data-call-select]').getBoundingClientRect(); const o = document.querySelector('.seg-btn[data-value=\"off\"]').getBoundingClientRect(); return [s.height, o.width, o.height]; }")
    c.ok(sz[0] >= 44 and sz[1] >= 44 and sz[2] >= 44, 'settings: the call sign select and the Off segment are 44-px targets', sz)
    c.ok('I heard my name' in pg.inner_text('[data-surprise-screen]') and 'whether you caught it' in pg.inner_text('[data-surprise-screen]'),
         'settings: noticing is explained, never scored (C12-05, C12-14)')
    mine, other = tab.split()
    c.ok(not mine, 'opt-in: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'opt-in: error from {who}: {text}')
    pg.context.close()


def run(h):
    c = Checks('shell_twomin12')
    optin(h, c)
    two_minutes(h, c, 'phone')
    two_minutes(h, c, 'desktop')
    return c
