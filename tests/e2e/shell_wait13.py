"""1.3 P5a and K20: after a fully right answer the next voice starts by itself (RIGHT_MS), its sound drawn and made during
the wait; a touch or a key holds the screen and says how to go on; "Wait for me" waits; a miss waits. Check 15: the time from
the answer (or the end of a replay that plays by itself) to the next sound at 4x CPU throttling, per exercise, for trials without a new condition and without a prime:
within 1.3 s (Crowd, Far, Strange voices, Repair, Voices), 2.0 s (Echo, Conversation).
`--quick` leaves the slow half out, `--ex=far,strange` times only those."""
import json
import statistics
from harness import Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current

NAMES = ['crowd', 'far', 'strange', 'repair', 'voices', 'echo', 'conversation']
LIMIT = {'echo': 2.0, 'conversation': 2.0}
START = """([ex, n]) => { ES.core.store.update('profile', r => { r.tutorials = r.tutorials || {}; ES.engine.exercises.forEach(x => { r.tutorials[x] = 1; }); r.settings = r.settings || {}; });
  ES.engine.planner.session = () => ({ sets: [{ exId: ex, trials: n }] }); ES.ui.session.start(); }"""
# answers by itself, always right, 500 ms after the keys open; notes when each trial's feedback came and when its sound began
PLAYER = """() => { const log = window.__w = []; let last = null, at = 0, own = false;
  setInterval(() => { const b = document.querySelector('.trial-body'), go = document.querySelector('[data-intro-start]'), v = ES.ui.trialView.current;
    if (go) { go.click(); return; }
    const li = document.querySelector('[data-listen-next]:not([disabled])'); if (li) li.click();
    if (!b) return; const s = b.getAttribute('data-state');
    if (s === 'answer' && v && v.answerAt() && Date.now() - v.answerAt() > 500) { v.trial.question.slots.forEach((sl, i) => { const k = sl.options.map(String).indexOf(String(sl.answer)); const el = document.querySelector('.answer-slot[data-slot="' + i + '"] .key[data-opt="' + k + '"]'); if (el && !el.disabled) el.click(); }); }
  }, 20);
  // an automatic replay (the words of an unusual voice): the wait counts from its end
  new MutationObserver((ms) => { if (at && ms.some(m => m.attributeName === 'data-playing' && !m.target.hasAttribute('data-playing'))) { at = performance.now(); own = true; } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-playing'] });
  new MutationObserver(() => { const b = document.querySelector('.trial-body'), s = b && b.getAttribute('data-state'), v = ES.ui.trialView.current; if (!s || s === last) return; last = s;
    const t = performance.now(), tr = v && v.trial;
    if (s === 'feedback') { at = t; own = false; }
    if (s === 'loading') window.__fresh = !!document.querySelector('.trial-cond.is-new') || !!(tr && tr.prime);
    if (s === 'listen' && at) { const cue = document.querySelector('.trial-cond'); log.push({ ms: Math.round(t - at), replay: own, isNew: !!(cue && cue.classList.contains('is-new')), prime: !!(tr && tr.prime), ev: !!(tr && tr.meta && tr.meta.ev) }); at = 0; }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state'] }); }"""


def open_app(h, size=(390, 844)):
    tab = new_tab(h.browser, viewport=size, config={'demo': False}, real=True)
    pg = tab.page
    pg.goto(file_url(), timeout=120000)
    wait_ready(pg, 120000)
    close_sheets(pg)
    return tab, pg


def holds(h, c):
    tab, pg = open_app(h)
    c.eq(pg.evaluate('() => ES.ui.trialView.RIGHT_MS'), 900, 'the wait after a right answer is 0.9 s')
    pg.evaluate(START, ['crowd', 12])
    def idx():
        return pg.evaluate("() => ES.ui.session.currentSet().results.length")
    wait_state(pg, 'answer', 30000)
    answer_current(pg, True)
    wait_state(pg, 'feedback')
    c.ok('keeps this one' in pg.inner_text('.trial-status'), 'the first waits say that a touch keeps the screen', pg.inner_text('.trial-status'))
    pg.wait_for_function("() => document.querySelector('.trial-body').getAttribute('data-state') !== 'feedback'", timeout=4000)
    c.ok(True, 'the next trial comes by itself')
    wait_state(pg, 'answer', 30000)
    n = idx()
    answer_current(pg, True)
    wait_state(pg, 'feedback')
    pg.wait_for_function("() => { const s = ES.ui.session.currentSet().sc; return !!(s && s.pending); }", timeout=3000)
    c.ok(True, 'the next trial is drawn during the wait')
    pg.mouse.click(200, 60)
    pg.wait_for_timeout(1800)
    c.eq(pg.evaluate("() => document.querySelector('.trial-body').getAttribute('data-state')"), 'feedback', 'a touch holds the screen')
    c.ok('waits for you' in pg.inner_text('.trial-status') and 'goes on' in pg.inner_text('.trial-status') or 'to go on' in pg.inner_text('.trial-status'), 'and it says how to go on', pg.inner_text('.trial-status'))
    c.eq(idx(), n + 1, 'the trial drawn ahead is not counted')
    seed = pg.evaluate("() => ES.ui.session.currentSet().sc.pending.seed")
    pg.keyboard.press('Enter')
    wait_state(pg, 'answer', 30000)
    c.eq(pg.evaluate("() => ES.ui.trialView.current.trial.seed"), seed, 'the trial drawn ahead is the one that plays')
    answer_current(pg, False)
    wait_state(pg, 'feedback')
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=20000)
    pg.wait_for_timeout(1500)
    c.eq(pg.evaluate("() => document.querySelector('.trial-body').getAttribute('data-state')"), 'feedback', 'a miss waits for Next')
    pg.evaluate("() => ES.core.store.update('profile', r => { r.settings.waitNext = true; })")
    pg.click('[data-next]')
    wait_state(pg, 'answer', 30000)
    answer_current(pg, True)
    wait_state(pg, 'feedback')
    pg.wait_for_timeout(1600)
    c.eq(pg.evaluate("() => document.querySelector('.trial-body').getAttribute('data-state')"), 'feedback', '"Wait for me" waits after a right answer too')
    # a surprise drawn ahead does not play once the surprises are stopped
    r = pg.evaluate("""() => { const S = ES.ui.session, set = S.currentSet(); ES.core.store.update('profile', p => { p.settings.waitNext = false; });
      if (set.sc.pending) ES.engine.flow.skip(set.sc, { free: true, bad: [] }); S.drawAhead(); const p = set.sc.pending; if (!p) return 'none'; p.meta.ev = { list: [{ kind: 'x' }] }; const was = p.seed;
      S.pauseEvents(); const q = set.sc.pending; return !q || q.seed !== was ? 'dropped, ' + set.sc.replaced : 'kept'; }""")
    c.eq(r, 'dropped, 0', 'Stop drops a trial drawn ahead with a surprise, at no charge')
    c.eq([e['text'] for e in tab.errors], [], 'no page errors')
    pg.context.close()


def timing(h, c):
    tab, pg = open_app(h, (384, 676))
    cdp = pg.context.new_cdp_session(pg)
    pg.evaluate(PLAYER)
    out = {}
    pick = [a.split('=', 1)[1].split(',') for a in h.args if a.startswith('--ex=')]
    for ex in (pick[0] if pick else NAMES):
        n = 10 if ex in LIMIT else 14
        pg.evaluate('() => { window.__w.length = 0; }')
        pg.evaluate(START, [ex, n])
        wait_state(pg, ['listen', 'answer'], 60000)
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        try:
            pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=420000)
        except Exception as e:
            c.ok(False, f'{ex}: the set ends', str(e)[:200])
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
        rows = pg.evaluate('() => window.__w.slice()')
        ms = sorted(r['ms'] for r in rows if not r['isNew'] and not r['prime'] and not r['ev'])
        out[ex] = ms
        lim = LIMIT.get(ex, 1.3) * 1000
        med = statistics.median(ms) if ms else 0
        c.ok(len(ms) >= 3 and med <= lim, f'{ex}: answer to next sound, median {med:.0f} ms (limit {lim:.0f})', json.dumps(rows))
        c.warn(f'{ex}: {ms} (all {[r["ms"] for r in rows]})')
        pg.evaluate("() => ES.ui.session.abandon({ discard: true })")
        pg.evaluate("() => ES.core.router.go('home', {}, { reset: true })")
    print('WAIT13', json.dumps(out))
    pg.context.close()


def run(h):
    c = Checks('wait13')
    holds(h, c)
    if '--quick' not in h.args:
        timing(h, c)
    return c
