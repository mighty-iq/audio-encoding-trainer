"""Earshot 1.0.1 (M0) in the shell, checked in a browser:
- M0.4 (plan A2 core): while a trial's sound plays its answer options are out of sight and closed; they appear when
  the sound has ended, in the space kept for them (nothing moves, nothing scrolls at 360×640); a replay or a pause
  never hides them again; the tutorial's example and practice steps work the same way and their hint says so.
- M0.5 (plan A5): after a miss the first replay marked showText (the same mix) plays by itself, the words on screen
  first (about 1 s ahead); Next stays available and stops it; a review's own order is kept; a trial without such a
  replay keeps the 1.0 behaviour; a right answer gets no automatic replay; a real trial, when its TrialSpec has one.
- Version 1.0.1 in About, the backup file and the playtest report."""
import re

from harness import ROOT, Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, layout, shot, preset

SEEN = {'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': {'demo': True}}}
REAL_DONE = {'v': 1, 'welcomeSeen': 1, 'tutorials': {k: 1 for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'demo']}}

PANEL = """() => { const a = document.querySelector('.trial-answer'), b = document.querySelector('.trial-body');
  if (!a || !b) return null; const r = a.getBoundingClientRect();
  return { state: b.dataset.state, held: a.classList.contains('is-held'), vis: getComputedStyle(a).visibility,
    top: Math.round(r.top), h: Math.round(r.height), keys: a.querySelectorAll('.key').length,
    open: !!a.querySelector('.answer.is-enabled') }; }"""
# Taken in the same page task that sees the sound playing (no race with its end); key: also press a number key then.
SNAP = """(key) => { const v = ES.ui.trialView.current; if (!v || v.state() !== 'listen') return false;
  const a = document.querySelector('.trial-answer'), r = a.getBoundingClientRect();
  window.__snap = { state: 'listen', held: a.classList.contains('is-held'), vis: getComputedStyle(a).visibility,
    top: Math.round(r.top), h: Math.round(r.height), keys: a.querySelectorAll('.key').length, open: !!a.querySelector('.answer.is-enabled') };
  if (key) { document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true })); window.__snap.picked = document.querySelectorAll('.key.picked').length; }
  return true; }"""
FB = """() => { const b = document.querySelector('.trial-body'), w = document.querySelectorAll('[data-words]'), n = document.querySelector('[data-next]');
  return { state: b && b.dataset.state, playing: b && b.getAttribute('data-playing'), status: (document.querySelector('.trial-status') || {}).textContent || '',
    words: w.length ? w[0].textContent : null, nwords: w.length, fbtext: (document.querySelector('.fb-text') || {}).textContent || '',
    nextOn: !!n && !n.disabled, replaysOn: [...document.querySelectorAll('.trial-actions .replay')].map(x => !x.disabled),
    focusNext: document.activeElement === n, plays: (window.__plays || []).map(p => p.only), stops: window.__stops || 0 }; }"""
# Tag each demo render with what it plays ('mix' or 'target'), log every play and every stop of a playing sound.
SPY = """() => { if (window.__spy) return; window.__spy = true; window.__plays = []; window.__stops = 0;
  const r = ES.ui.demo.render;
  ES.ui.demo.render = function (t, only) { return Promise.resolve(r.apply(this, arguments)).then(function (x) { if (x) x.__only = only == null ? 'mix' : only; return x; }); };
  const p = ES.ui.sound.play;
  ES.ui.sound.play = function (b) { const h = p.apply(this, arguments); window.__plays.push({ only: b && b.__only, t: Date.now() });
    if (h && h.stop) { const s = h.stop; h.stop = function () { window.__stops++; return s.apply(this, arguments); }; } return h; }; }"""
# One trial view on its own over the page: a demo trial (its replays: Red alone, then the mix with the words).
RUN = """(o) => { let host = document.getElementById('ww-host');
  if (host) { if (window.__v) window.__v.abort(); host.remove(); }
  host = document.createElement('div'); host.id = 'ww-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;padding:8px;background:var(--bg)';
  document.body.appendChild(host);
  const t = ES.ui.demo.make(ES.core.rng(o.seed), { tmr: 9 });
  if (o.long) t.audio.demo.dur = 6;
  if (o.plain) t.feedback.replays = t.feedback.replays.map(r => ({ label: r.label, audio: r.audio }));
  if (o.ex) { t.ex = o.ex; ES.ex[o.ex] = { id: o.ex, review: function () { return o.review; } }; }
  window.__plays = []; window.__stops = 0; window.__out = null; window.__fbAt = 0;
  window.__v = ES.ui.trialView.run(host, { trial: t, mode: o.mode || 'set', score: ES.ui.demo.score, autoMs: 600,
    onResult: function () { window.__fbAt = Date.now(); window.__plays = []; window.__stops = 0; } });   // count replays only
  const id = window.__runId = (window.__runId || 0) + 1;      // an aborted earlier view resolves later: ignore it
  window.__v.done.then(function (x) { if (window.__runId === id) window.__out = x ? { result: !!x.result, correct: !!(x.result && x.result.correct) } : null; });
  return { text: t.feedback.text, ww: t.feedback.replays.findIndex(r => r.showText) }; }"""


def snap_listen(pg, timeout=15000, key=False):
    """The answer panel while the trial's sound plays."""
    pg.wait_for_function(SNAP, arg=key, polling=20, timeout=timeout)
    return pg.evaluate('window.__snap')


def page(h, size=(360, 640), profile=None, **kw):
    tab = new_tab(h.browser, viewport=size, init=preset({'profile': profile or SEEN['profile']}), touch=size[0] < 900, **kw)
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg)
    close_sheets(pg)
    return tab, pg


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def version(h, c):
    # 1.1 test builds say 1.1.0-dev (lead, 2026-12-03) so their playtest reports are told apart from 1.0.1
    want = '1.2.0'  # the 1.2.0 release (lead, 2026-12-18); test builds of 1.2 said 1.2.0-dev
    tab, pg = page(h, (390, 844), config={'testBuild': True})
    c.eq(pg.evaluate('ES.VERSION'), want, f'version: ES.VERSION is {want}')
    pg.evaluate("ES.core.router.go('about', {}, { reset: true })")
    pg.wait_for_selector('.about')
    txt = pg.inner_text('.about')
    c.ok(f'Version {want}' in txt, f'version: About shows Version {want}', txt[-80:])
    c.ok('the answer keys appear when the sound has ended' in txt and 'with its words on screen' in txt,
         'About says how the app plays: answers after the sound, the words after a miss')
    c.eq(pg.evaluate('ES.core.store.exportAll().appVersion'), want, f'version: the backup file says {want}')
    c.ok('v' + want in pg.evaluate("ES.core.playtest.reportText().split('\\n')[0]"), f'version: the playtest report says v{want}')
    errors(c, tab, 'version')
    pg.context.close()


def after_sound(h, c):
    """M0.4 in a set of the Play screen at 360×640."""
    tab, pg = page(h)
    pg.evaluate(SPY)
    pg.click('[data-start]')
    a = snap_listen(pg, key=True)
    c.ok(a and a['held'] and a['vis'] == 'hidden' and not a['open'] and a['keys'] >= 2,
         'A2: while the sound plays the options are out of sight and closed', a)
    c.eq(a and a['picked'], 0, 'A2: a number key during the sound picks nothing')
    wait_state(pg, 'answer', 15000)
    b = pg.evaluate(PANEL)
    c.ok(b and not b['held'] and b['vis'] == 'visible' and b['open'], 'A2: when the sound has ended the options appear, open', b)
    c.ok(a and b and abs(a['top'] - b['top']) <= 1 and abs(a['h'] - b['h']) <= 1, 'A2: their space was kept, so nothing moves', [a, b])
    L = layout(pg)
    c.ok(L['sh'] <= L['ih'] and L['sw'] <= L['iw'], 'A2: the trial fits 360×640 without scrolling', L)
    shot(pg, 'm0_answer_360x640')
    answer_current(pg, False)
    wait_state(pg, 'feedback', 5000)
    f = pg.evaluate(FB)
    c.ok(f['playing'] == 'auto' and f['words'], 'A5 (session): a miss in a set starts the with-words replay with the words on screen', f)
    L = layout(pg)
    c.ok(L['sh'] <= L['ih'] and L['sw'] <= L['iw'], 'A5: the feedback with its words line fits 360×640', L)
    shot(pg, 'm0_feedback_words_360x640')
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=12000)
    pg.click('[data-replay="0"]')
    pg.wait_for_function("() => document.querySelector('.trial-body').getAttribute('data-playing') === 'replay'", timeout=5000)
    d = pg.evaluate(PANEL)
    c.ok(d and not d['held'] and d['vis'] == 'visible', 'A2: a replay never hides the options again', d)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=10000)
    e = pg.evaluate(PANEL)
    c.ok(e and not e['held'] and e['vis'] == 'visible', 'A2: after the replay the options stay', e)
    # A pause during the sound: the sound plays again on resume, the options still wait for its end.
    pg.click('[data-next]')
    pg.wait_for_function("() => { const v = ES.ui.trialView.current; if (v && v.state() === 'listen') { v.pause(); return true; } return false; }",
                         polling=20, timeout=15000)
    p1 = pg.evaluate(PANEL)
    c.ok(p1 and p1['state'] == 'paused' and p1['held'], 'A2: paused during the sound, the options stay out of sight', p1)
    pg.evaluate('ES.ui.trialView.current.resume()')
    c.ok(snap_listen(pg)['held'], 'A2: the sound plays again after the pause, the options still out of sight')
    wait_state(pg, 'answer', 15000)
    c.ok(not pg.evaluate(PANEL)['held'], 'A2: they appear when that sound ends')
    errors(c, tab, 'after the sound')
    pg.context.close()


def with_words(h, c):
    """M0.5 on single trial views (demo trials; the mix again is their with-words replay)."""
    tab, pg = page(h)
    pg.evaluate(SPY)
    # 1. A miss: words first, then the same mix by itself.
    info = pg.evaluate(RUN, {'seed': 'ww-1'})
    c.eq(info['ww'], 1, 'demo trials carry a with-words replay (the mix again, showText)')
    wait_state(pg, 'answer', 10000)
    answer_current(pg, False)
    wait_state(pg, 'feedback', 5000)
    f = pg.evaluate(FB)
    c.ok(f['playing'] == 'auto' and f['status'].startswith('Again, with the words'), 'A5: after a miss the with-words replay starts by itself', f)
    c.eq(f['words'], info['text'], 'A5: the words (feedback.text) are on screen on a line of their own')
    c.ok(info['text'] not in f['fbtext'], 'A5: the feedback line does not repeat them', f['fbtext'])
    c.ok(f['nextOn'] and not any(f['replaysOn']), 'A5: Next stays available while the replay keys wait', f)
    pg.wait_for_timeout(450)
    c.eq(pg.evaluate("window.__plays.length"), 0, 'A5: the words come first: no sound in the first 0.45 s')
    pg.wait_for_function('() => window.__plays.length >= 1', timeout=5000)
    p = pg.evaluate("() => ({ only: window.__plays[0].only, lead: window.__plays[0].t - window.__fbAt })")
    c.ok(p['only'] == 'mix' and p['lead'] >= 900, 'A5: then the same mix plays, about 1 s after the words', p)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=8000)
    f = pg.evaluate(FB)
    c.ok(f['plays'] == ['mix'] and all(f['replaysOn']) and f['focusNext'] and f['words'] == info['text'],
         'A5: once it ends the replay keys work, Next has the focus and the words stay', f)
    c.ok(pg.evaluate("window.__out") is None, 'A5: a miss still waits for Next')
    # 2. Next during the replay stops it and goes on.
    pg.evaluate(RUN, {'seed': 'ww-2', 'long': True})
    wait_state(pg, 'answer', 15000)
    answer_current(pg, False)
    pg.wait_for_function('() => window.__plays.length >= 1', timeout=6000)
    pg.click('[data-next]')
    pg.wait_for_function('() => window.__out !== null', timeout=3000)
    st = pg.evaluate("() => ({ stops: window.__stops, out: window.__out, state: ES.ui.trialView.current.state() })")
    c.ok(st['stops'] >= 1 and st['out']['result'] and st['state'] == 'done', 'A5: Next during the replay stops it and ends the trial', st)
    # 3. No showText replay: the 1.0 behaviour (no automatic replay, the words inside the feedback line).
    info = pg.evaluate(RUN, {'seed': 'ww-3', 'plain': True})
    wait_state(pg, 'answer', 10000)
    answer_current(pg, False)
    wait_state(pg, 'feedback', 5000)
    pg.wait_for_timeout(1600)
    f = pg.evaluate(FB)
    c.ok(not f['playing'] and f['plays'] == [] and f['nwords'] == 0 and info['text'] in f['fbtext'],
         'A5: a trial without a with-words replay keeps the 1.0 feedback', f)
    # 4. A right answer: no automatic replay; the set moves on by itself.
    pg.evaluate(RUN, {'seed': 'ww-4'})
    wait_state(pg, 'answer', 10000)
    answer_current(pg, True)
    pg.wait_for_function('() => window.__out !== null', timeout=4000)
    c.ok(pg.evaluate('window.__out.correct') and pg.evaluate('window.__plays.length') == 0, 'A5: a right answer gets no automatic replay')
    # 5. An exercise review without the with-words replay in its list: it comes first, then the review's own.
    pg.evaluate(RUN, {'seed': 'ww-5', 'ex': 'm0probe', 'review': {'text': 'Probe review.', 'words': None, 'auto': [0]}})
    wait_state(pg, 'answer', 10000)
    answer_current(pg, False)
    pg.wait_for_function("() => window.__plays.length >= 2 && !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=12000)
    f = pg.evaluate(FB)
    c.ok(f['plays'] == ['mix', 'target'] and f['fbtext'] == 'Probe review.' and f['words'],
         'A5: a review that lists other replays: the with-words one first, then the review\'s, words on their own line', f)
    # 6. A review that lists it keeps its own order, and its own words line is the words.
    pg.evaluate(RUN, {'seed': 'ww-6', 'ex': 'm0probe', 'review': {'text': 'Probe review.', 'words': 'probe words', 'auto': [0, 1]}})
    wait_state(pg, 'answer', 10000)
    answer_current(pg, False)
    pg.wait_for_function("() => window.__plays.length >= 2 && !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=12000)
    f = pg.evaluate(FB)
    c.ok(f['plays'] == ['target', 'mix'] and f['words'] == 'probe words' and f['nwords'] == 1,
         'A5: a review that lists the with-words replay keeps its order and its words line', f)
    # 7. Practice (tutorial) trials do the same.
    pg.evaluate(RUN, {'seed': 'ww-7', 'mode': 'practice'})
    wait_state(pg, 'answer', 10000)
    answer_current(pg, False)
    pg.wait_for_function('() => window.__plays.length >= 1', timeout=6000)
    c.eq(pg.evaluate("window.__plays[0].only"), 'mix', 'A5: in practice a miss replays the mix with the words too')
    pg.evaluate("() => { window.__v.abort(); document.getElementById('ww-host').remove(); }")
    errors(c, tab, 'with the words')
    pg.context.close()


def pause_in_lead(h, c):
    """A pause while the words lead the replay (RV L1 for 1.0.1): it never starts under the Pause sheet."""
    tab, pg = page(h)
    pg.evaluate(SPY)
    pg.click('[data-start]')
    wait_state(pg, 'answer', 15000)
    pg.evaluate('() => { window.__plays = []; }')
    answer_current(pg, False)
    wait_state(pg, 'feedback', 5000)
    hit = pg.evaluate("""() => { const b = document.querySelector('.trial-body');
      if (window.__plays.length || b.getAttribute('data-playing') !== 'auto') return false;
      document.querySelector('[data-pause]').click(); return true; }""")
    if not hit:
        c.warn('pause in the words lead: the replay had already started (slow machine); case not checked')
    else:
        pg.wait_for_selector('.sheet-pause', timeout=3000)
        pg.wait_for_timeout(2000)
        st = pg.evaluate("() => ({ plays: window.__plays.length, playing: document.querySelector('.trial-body').getAttribute('data-playing'), sheet: ES.ui.sheetOpen() })")
        c.ok(st['sheet'] and st['plays'] == 0 and not st['playing'], 'A5: paused while the words lead, the replay never starts under the sheet', st)
        pg.click('[data-resume]')
        pg.wait_for_timeout(1500)
        st = pg.evaluate("""() => ({ plays: window.__plays.length, words: !!document.querySelector('[data-words]'),
          keys: [...document.querySelectorAll('.trial-actions .replay')].map(b => !b.disabled) })""")
        c.ok(st['plays'] == 0 and st['words'] and st['keys'] and all(st['keys']),
             'A5: after Resume the words stay, the replay keys work and nothing plays by itself', st)
    errors(c, tab, 'pause in the lead')
    pg.context.close()


def tutorial(h, c):
    """The tutorial's example and practice steps: options after the sound; the hint says so; a miss replays."""
    tab, pg = page(h, profile={'v': 1, 'welcomeSeen': 1})
    pg.click('[data-start]')
    pg.wait_for_selector('[data-step="caption"]', timeout=8000)
    pg.wait_for_function("() => !document.querySelector('[data-continue]').disabled", timeout=6000)
    pg.click('[data-continue]')
    a = snap_listen(pg)
    c.ok(a and a['held'] and a['vis'] == 'hidden', 'tutorial example: the options wait for the end of the sound', a)
    # fixT12 (FRESH-12b M2): the example shows by itself when its answer comes, so it has no "Next:" line
    c.eq(pg.locator('.tut-next-inline').count(), 0, 'tutorial example: no "Next:" line (FRESH-12b M2)')
    wait_state(pg, 'example', 15000)
    b = pg.evaluate(PANEL)
    c.ok(b and not b['held'] and pg.locator('.key.answer').count() >= 1, 'tutorial example: then the options appear with the answer marked', b)
    pg.click('[data-next]')
    c.ok(snap_listen(pg)['held'], 'tutorial practice: the options wait for the end of the sound')
    c.eq(pg.locator('.tut-next-inline').count(), 0, 'tutorial practice after an example: no hint line, the example showed it (FRESH-12b M2)')
    strip = pg.evaluate("() => { const c = document.querySelector('.tut-count'); return c ? { text: c.textContent, now: c.querySelectorAll('.tut-dots i.is-now').length, done: c.querySelectorAll('.tut-dots i.is-done').length } : null; }")
    c.ok(strip and strip['now'] == 1 and strip['done'] >= 1 and re.match(r'Step \d+ of \d+$', strip['text']), 'tutorial: the step count is a strip of marks, "Step N of M" for screen readers (FRESH-12b H1)', strip)
    wait_state(pg, 'answer', 15000)
    c.ok(not pg.evaluate(PANEL)['held'], 'tutorial practice: then they appear')
    answer_current(pg, False)
    wait_state(pg, 'feedback', 5000)
    f = pg.evaluate(FB)
    # fix3-ui (FRESH-B L1): a retry brings a new item and says so
    c.ok(f['playing'] == 'auto' and f['words'] and pg.inner_text('[data-next]').strip() == 'Try a new one',
         'tutorial practice: a miss replays the mix with the words; Try a new one stays available', f)
    L = layout(pg)
    c.ok(L['sh'] <= L['ih'], 'tutorial practice feedback with the words fits 360×640', L)
    shot(pg, 'm0_tutorial_feedback_360x640')
    errors(c, tab, 'tutorial')
    pg.context.close()


def real(h, c):
    """A real Crowd trial: options after the sound; after a miss its with-words replay, once the TrialSpec has one."""
    if not (ROOT / 'data' / 'manifest.js').exists():
        c.warn('no voice data: real M0 checks skipped')
        return
    tab = new_tab(h.browser, viewport=(360, 640), init=preset({'profile': REAL_DONE}), touch=True, real=True)
    pg = tab.page
    pg.goto(file_url(), timeout=90000)
    wait_ready(pg, 60000)
    close_sheets(pg)
    for ex in ('crowd', 'strange'):
        pg.evaluate("(ex) => { ES.ui.session.abandon({ discard: true }); ES.ui.session.start({ sets: [{ exId: ex, trials: 3 }] }); }", ex)
        try:
            a = snap_listen(pg, 45000)
        except Exception as e:
            c.ok(False, f'real {ex}: a trial starts its sound', str(e)[:160])
            continue
        c.ok(a and a['held'] and a['vis'] == 'hidden', f'real {ex}: the options are out of sight while the sound plays', a)
        wait_state(pg, 'answer', 30000)
        c.ok(not pg.evaluate(PANEL)['held'], f'real {ex}: they appear when it ends')
        answer_current(pg, False)
        wait_state(pg, 'feedback', 8000)
        ww = pg.evaluate("() => (ES.ui.trialView.current.trial.feedback.replays || []).findIndex(r => r && r.showText)")
        f = pg.evaluate(FB)
        if ww >= 0:
            c.ok(f['playing'] == 'auto' and f['words'], f'real {ex}: a miss plays its with-words replay with the words on screen', f)
        else:
            c.warn(f'real {ex}: the TrialSpec has no showText replay yet (m0-app adds it), so the 1.0 feedback ran')
        L = layout(pg)
        c.ok(L['sh'] <= L['ih'] and L['sw'] <= L['iw'], f'real {ex}: the feedback fits 360×640', L)
        shot(pg, f'm0_real_{ex}_feedback_360x640')
    pg.evaluate("() => { ES.ui.session.abandon({ discard: true }); }")
    errors(c, tab, 'real')
    pg.context.close()


def run(h):
    c = Checks('m0')
    version(h, c)
    after_sound(h, c)
    with_words(h, c)
    pause_in_lead(h, c)
    tutorial(h, c)
    real(h, c)
    return c
