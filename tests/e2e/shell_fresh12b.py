"""1.2 M7, second pass (fixT12; FRESH-12b M3, M4, L6, L13, L15, L16), at 390×844 (touch), real data and audio:
- M3: in a set with surprises, "Stop surprises" is on screen at once on the feedback, also while the replay after a
  miss plays by itself; a tap on it stops that replay, and the trial on screen loses its surprise.
- L6: that replay's line says Next skips it. L13: the first time "Say that again" and "Lean in" appear, their rule is
  on screen under them, above the fold. L15: Pause says the trial goes on without the surprise.
- M4: one Storm session plans only the exercises on Storm's list, and its trials say Storm in the bar.
- L16: a Wild Night stop names its exercise in the bar, with a Wild Night tag.
- RV12-recheck N1: a set that cannot hold a surprise (Path mode; a learn:false set such as the daily minute) shows no
  "Surprises" mark, no "Stop surprises" between trials and none in Pause, and no stop is logged; an Edge set still does.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py fresh12b"""
from harness import Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, shot, preset

DAY = 'Thu Dec 10 2026'
TUTORIALS = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}
START = """(n) => { ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: n }] }; }; ES.ui.session.start(); }"""
FORCE = """() => { const s = ES.ui.session.currentSet(); if (!s || !s.sc || !s.sc.set.ev) return false;
  for (let i = s.results.length + 1; i < s.n; i++) s.sc.set.ev.at[i] = 1; return true; }"""
EV_NOW = "() => { const t = ES.ui.trialView.current && ES.ui.trialView.current.trial; return !!(t && t.audio && t.audio.events && t.audio.events.length); }"
STOP_NOW = """() => { const b = document.querySelector('.trial-body'), s = document.querySelector('[data-surprise-stop]');
  const r = s ? s.getBoundingClientRect() : null, cs = s ? getComputedStyle(s.closest('.surprise-stop-row') || s) : null;
  return { playing: b.getAttribute('data-playing'), stop: !!s, vis: !!(r && r.height > 0 && cs.visibility === 'visible' && r.bottom <= innerHeight + 1),
    status: (document.querySelector('.trial-status') || {}).textContent || '' }; }"""


def profile(mode='full'):
    sp = {'mode': mode, 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': 'daisy', 'unlocked': {'crowd': DAY, 'far': DAY}}
    return {'v': 2, 'welcomeSeen': 1, 'tutorials': TUTORIALS, 'settings': {'volumeSet': 1, 'surprise': sp}}


def boot(h, prof):
    tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True, init=preset({'profile': prof}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    return tab, pg


def errors(c, tab, what):
    mine, other = tab.split()
    c.ok(not mine, f'{what}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{what}: error from {who}: {text}')


def stop_at_once(h, c):
    tab, pg = boot(h, profile())
    pg.evaluate(START, 6)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(pg.evaluate(FORCE), 'the set plans surprises')
    wait_state(pg, 'answer', 60000)
    # L15: Pause names what goes on without its sound
    pg.click('[data-pause]')
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    note = pg.inner_text('[data-pause-stop-note]')
    c.ok('without the surprise' in note, 'L15: Pause says the trial goes on without the surprise', note)
    pg.click('[data-resume]')
    pg.wait_for_selector('.sheet-pause', state='detached', timeout=5000)
    wait_state(pg, 'answer', 60000)
    answer_current(pg, False)
    wait_state(pg, 'feedback', 10000)
    st = pg.evaluate(STOP_NOW)
    c.ok(st['playing'] == 'auto' and st['stop'] and st['vis'], 'M3: Stop surprises is on screen at once, while the replay after a miss plays', st)
    c.ok('Next skips it' in st['status'], 'L6: the replay’s line says Next skips it', st['status'])
    shot(pg, 'fresh12b-stop-at-once-390')
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=30000)
    pg.click('[data-next]')
    wait_state(pg, ['listen', 'answer'], 60000)
    c.ok(pg.evaluate(EV_NOW), 'trial 2 carries a surprise')
    wait_state(pg, 'answer', 60000)
    # L13: the first time the coping keys appear, their rule is on screen under them
    rule = pg.evaluate("""() => { const e = document.querySelector('[data-cope-rule]'), k = document.querySelector('[data-cope]');
      if (!e || !k) return { rule: !!e, keys: !!k };
      const r = e.getBoundingClientRect(), kr = k.getBoundingClientRect();
      return { rule: true, keys: true, text: e.textContent, below: r.top >= kr.bottom - 1, fold: r.bottom <= innerHeight + 1 }; }""")
    c.ok(rule.get('rule') and rule.get('keys') and 'counts half' in rule.get('text', '') and rule.get('below') and rule.get('fold'),
         'L13: Say that again and Lean in show their rule under them, above the fold at 390×844', rule)
    shot(pg, 'fresh12b-cope-rule-390')
    answer_current(pg, False)
    wait_state(pg, 'feedback', 10000)
    try:
        pg.wait_for_function("() => document.querySelector('.trial-body').getAttribute('data-playing') === 'auto'", timeout=3000)
    except Exception:  # noqa: BLE001
        pass
    before = pg.evaluate(STOP_NOW)
    pg.click('[data-surprise-stop]')
    pg.wait_for_timeout(200)
    after = pg.evaluate("""() => { const b = document.querySelector('.trial-body'), t = ES.ui.trialView.current.trial;
      return { playing: b.getAttribute('data-playing'), stopped: !!document.querySelector('[data-surprise-stopped]'), dropped: !!t._evDropped,
        events: ((t.audio && t.audio.events) || []).length, replays: Array.from(document.querySelectorAll('.trial-actions .replay')).map((x) => !x.disabled) }; }""")
    c.ok(before['playing'] == 'auto' and not after['playing'] and after['stopped'], 'M3: a tap on Stop surprises stops the replay that was playing', [before, after])
    c.ok(after['dropped'] and after['events'] == 0 and all(after['replays']), 'M3: the trial on screen loses its surprise; its replay keys work again', after)
    errors(c, tab, 'stop at once')
    pg.context.close()


NO_EV = """() => { const s = ES.ui.session.currentSet(), d = document.querySelector('.trial-bar .dots');
  return { plan: !!(s && s.sc && s.sc.set && s.sc.set.ev), mark: !!document.querySelector('.trial-bar [data-surprises-on]'),
    label: d ? d.getAttribute('aria-label') : '', stop: !!document.querySelector('[data-surprise-stop]'),
    stops: ((ES.core.store.peek('profile').settings.surprise || {}).stops || []).length }; }"""


def no_surprise_sets(h, c):
    # an Edge set first: the mark is there (the set has a plan)
    tab, pg = boot(h, profile())
    pg.evaluate(START, 4)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, ['cue', 'listen', 'answer'], 60000)
    e = pg.evaluate(NO_EV)
    c.ok(e['plan'] and e['mark'] and 'surprises on' in e['label'], 'N1: an Edge Crowd set with a surprise plan shows the mark', e)
    for name, js in (('Path mode', "() => { ES.ui.session.abandon({ discard: true }); ES.ui.session.start({ mode: 'path', sets: [{ exId: 'crowd', trials: 4 }] }); }"),
                     ('a learn:false set (the daily minute’s kind)', "() => { ES.ui.session.abandon({ discard: true }); ES.ui.session.start({ sets: [{ exId: 'crowd', trials: 4 }], learn: false }); }")):
        pg.evaluate(js)
        pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
        wait_state(pg, 'answer', 60000)
        a = pg.evaluate(NO_EV)
        c.ok(not a['plan'] and not a['mark'] and 'surprises' not in a['label'], f'N1: {name}: no surprise plan, no "Surprises" mark in the bar', a)
        pg.click('[data-pause]')
        pg.wait_for_selector('.sheet-pause', timeout=5000)
        c.eq(pg.locator('[data-pause-stop-surprises]').count(), 0, f'N1: {name}: Pause offers no Stop surprises')
        pg.click('[data-resume]')
        pg.wait_for_selector('.sheet-pause', state='detached', timeout=5000)
        wait_state(pg, 'answer', 60000)
        answer_current(pg, False)
        wait_state(pg, 'feedback', 10000)
        f = pg.evaluate(NO_EV)
        c.ok(not f['stop'] and f['stops'] == 0, f'N1: {name}: no Stop surprises between trials, and no stop logged', f)
    shot(pg, 'fresh12b-path-no-surprises-390')
    errors(c, tab, 'no-surprise sets')
    pg.context.close()


def storm_once(h, c):
    tab, pg = boot(h, profile('soft'))
    # Storm opens per exercise after its first week; here two exercises are past it
    pg.evaluate("() => { ES.engine.wild.stormy = function (lr, ex) { return ex === 'crowd' || ex === 'far'; }; ES.core.router.go('storm'); }")
    pg.wait_for_selector('[data-storm-once]', timeout=10000)
    ready = pg.evaluate("() => ES.game.storm.ready().filter((x) => x.ready).map((x) => x.ex)")
    pg.click('[data-storm-once]')
    pg.wait_for_function("() => ES.ui.session.active()", timeout=10000)
    sets = pg.evaluate("() => ES.ui.session.state().sets.map((s) => s.exId)")
    c.ok(sorted(ready) == ['crowd', 'far'] and sets and all(x in ready for x in sets), 'M4: one Storm session plays only the exercises on Storm’s list', [ready, sets])
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=20000)
    wait_state(pg, ['cue', 'listen', 'answer'], 60000)
    tag = pg.evaluate("""() => { const t = ES.ui.trialView.current && ES.ui.trialView.current.trial, d = document.querySelector('.trial-bar .dots');
      return { storm: !!(t && t.meta && t.meta.storm), tag: !!document.querySelector('.trial-bar [data-storm-on]'), label: d ? d.getAttribute('aria-label') : '' }; }""")
    c.ok(tag['storm'] and tag['tag'] and 'Storm' in tag['label'], 'M4: a Storm trial says Storm in the bar', tag)
    shot(pg, 'fresh12b-storm-bar-390')
    errors(c, tab, 'storm once')
    pg.context.close()


def wild_bar(h, c):
    tab, pg = boot(h, profile('off'))
    pg.evaluate("() => { ES.ui.session.start({ sets: [{ exId: 'crowd', trials: 3, kind: 'wild', title: 'Wild Night · A conversation at the party', label: 'A conversation at the party', learn: false }], kind: 'wild', title: 'Wild Night', learn: false }); }")
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=20000)
    wait_state(pg, ['cue', 'listen', 'answer'], 60000)
    bar = pg.evaluate("""() => { const t = document.querySelector('.trial-bar .tb-title'), h = document.querySelector('h1.sr-only');
      return { title: t ? t.textContent : '', cut: !!t && t.scrollWidth > t.clientWidth + 1, tag: !!document.querySelector('.trial-bar [data-wild-on]'), h1: h ? h.textContent : '' }; }""")
    c.ok(bar['title'] == 'Crowd' and not bar['cut'] and bar['tag'] and 'Wild Night' in bar['h1'], 'L16: a Wild Night stop names its exercise in the bar, with a Wild Night tag', bar)
    shot(pg, 'fresh12b-wild-bar-390')
    errors(c, tab, 'wild bar')
    pg.context.close()


def run(h):
    c = Checks('shell_fresh12b')
    stop_at_once(h, c)
    no_surprise_sets(h, c)
    storm_once(h, c)
    wild_bar(h, c)
    return c
