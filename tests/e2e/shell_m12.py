"""Earshot 1.1 in the shell for M1 and M2 (brief docs/dev/briefs/m12-ui.md), checked in a browser:
- B2 condition label: above the prompt before the sound, unchanged while it plays, hidden in feedback; "k of n in a
  row" inside a run; "review"; a new condition stays on screen ~1 s before the sound; pause in that lead; 360×640.
- A1/M2: ES.engine.items.annotate fills meta.offsets after the render, before the answer; the trial bar says Crowd's
  one-voice level as a difference ("either one louder"); v2 trial rows (ES.engine.features.row).
- B1 listen-only blocks: after a Strange set's trials, items play with their words first and static, the items heard
  are counted once (flow.heard), Next stops early, End set from the pause sheet counts what was heard.
- B1 today's amount: the Today card on Results and Home; "Today's amount reached" on the set in which it turns true.
- B4 one plateau card a session; 1.0 interludes retired; store v2 in the browser (a 1.0.1 save loads, records
  migrate in memory, nothing is written on load); Echo's wait beyond 15 s; About; the tutorial hint (FRESH-A p-072)."""
import json
import time
from harness import ROOT, Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, layout, shot, preset

SEEN = {'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': {'demo': True}}}
EXS = ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'demo']
REAL_DONE = {'v': 1, 'welcomeSeen': 1, 'tutorials': {k: 1 for k in EXS}}

# A demo trial view over the page with a condition (o.cond) and a run (o.run); records its states with times.
RUN = """(o) => { let host = document.getElementById('cue-host');
  if (host) { if (window.__v) window.__v.abort(); host.remove(); }
  host = document.createElement('div'); host.id = 'cue-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;padding:8px;background:var(--bg)';
  document.body.appendChild(host);
  const t = ES.ui.demo.make(ES.core.rng(o.seed || 'cue'), { tmr: 9 });
  if (o.delay) { t.question.delayMs = o.delay; }
  if (o.cond) { t.setting.cond = { id: 'demo:' + o.cond, label: o.cond, family: 'focus', kind: 'confusable' }; t.meta.decision = { p: 0.7, run: o.run || null }; }
  if (o.review) t.setting.review = true;
  const cue = ES.ui.trialCue.of(t, o.prev === undefined ? null : o.prev);
  window.__states = []; window.__condMut = 0; window.__t0 = Date.now();
  window.__v = ES.ui.trialView.run(host, { trial: t, mode: 'set', score: ES.ui.demo.score, autoNext: false, cue: cue });
  const body = host.querySelector('.trial-body');
  const note = () => { const s = body.getAttribute('data-state'); const L = window.__states; if (!L.length || L[L.length - 1].s !== s) L.push({ s: s, t: Date.now() - window.__t0 }); };
  note(); new MutationObserver(note).observe(body, { attributes: true, attributeFilter: ['data-state'] });
  const el = host.querySelector('.trial-cond');
  if (el) new MutationObserver((m) => { if (body.getAttribute('data-state') === 'listen') window.__condMut += m.length; })
    .observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
  return { cue: cue, text: el ? el.textContent : null, isNew: el ? el.classList.contains('is-new') : null, run: el ? el.getAttribute('data-run') : null }; }"""
COND = """() => { const el = document.querySelector('#cue-host .trial-cond'); return el ? { text: el.textContent, disp: getComputedStyle(el).display } : null; }"""


def page(h, size=(360, 640), profile=None, real=False, **kw):
    tab = new_tab(h.browser, viewport=size, init=preset({'profile': profile or (REAL_DONE if real else SEEN['profile'])}), touch=size[0] < 900, real=real, **kw)
    pg = tab.page
    pg.goto(file_url(), timeout=120000)
    wait_ready(pg, 90000 if real else 15000)
    close_sheets(pg)
    return tab, pg


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def cue_demo(h, c):
    tab, pg = page(h)
    # fix3-ui (FRESH-A L4): "New" marks a change within the set; a set's first trial shows no chip (it still waits LEAD_MS)
    r0 = pg.evaluate(RUN, {'cond': 'Same-sex voice', 'run': {'n': 1, 'len': 6, 'review': False}})
    c.ok(r0['text'] and not r0['isNew'] and r0['cue']['isNew'], 'cue: a set\'s first trial names its condition without the "New" chip', r0)
    r = pg.evaluate(RUN, {'cond': 'Same-sex voice', 'prev': 'Other-sex voice', 'run': {'n': 3, 'len': 6, 'review': False}})
    c.ok(r['text'] and 'Same-sex voice' in r['text'] and '3 of 6 in a row' in r['text'] and r['isNew'] and r['run'] == '3/6',
         'cue: the condition, its place in the run and "New" (a change) are on screen from the start', r)
    wait_state(pg, 'answer', 15000)
    st = pg.evaluate('window.__states')
    seq = [x['s'] for x in st]
    lis = next((x['t'] for x in st if x['s'] == 'listen'), None)
    c.ok('cue' in seq and lis is not None and lis >= 900, 'cue: a new condition stays on screen about 1 s before the sound', st)
    c.eq(pg.evaluate('window.__condMut'), 0, 'cue: nothing in the label changes while the sound plays')
    L = pg.evaluate("() => { const h = document.getElementById('cue-host'), a = h.querySelector('.trial-actions').getBoundingClientRect();"
                    " return { sh: h.scrollHeight, ch: h.clientHeight, sw: h.scrollWidth, cw: h.clientWidth, bottom: Math.round(a.bottom), ih: innerHeight }; }")
    c.ok(L['sh'] <= L['ch'] and L['sw'] <= L['cw'] and L['bottom'] <= L['ih'], 'cue: the trial with its label fits 360×640 while answering', L)
    shot(pg, 'm12_cue_answer_360x640')
    answer_current(pg, True)
    wait_state(pg, 'feedback', 6000)
    c.eq((pg.evaluate(COND) or {}).get('disp'), 'none', 'cue: the label steps aside in feedback')
    r2 = pg.evaluate(RUN, {'cond': 'Same-sex voice', 'prev': 'Same-sex voice', 'run': {'n': 4, 'len': 6, 'review': False}, 'seed': 'cue2'})
    wait_state(pg, 'answer', 15000)
    seq2 = [x['s'] for x in pg.evaluate('window.__states')]
    c.ok(not r2['isNew'] and 'cue' not in seq2 and '4 of 6 in a row' in (r2['text'] or ''), 'cue: the same condition again is not new and plays at once', [r2, seq2])
    r3 = pg.evaluate(RUN, {'cond': 'Near-twin voice', 'prev': 'Same-sex voice', 'review': True, 'run': {'n': 1, 'len': 99, 'review': True}, 'seed': 'cue3'})
    c.ok(r3['isNew'] and 'review' in r3['text'] and 'in a row' not in r3['text'], 'cue: a review is named; a blocked run (whole set) shows no count', r3)
    pg.wait_for_function("() => window.__v && window.__v.state() === 'cue'", timeout=5000)
    pg.evaluate('() => window.__v.pause()')
    c.eq(pg.evaluate('() => window.__v.state()'), 'paused', 'cue: a pause in the lead pauses')
    pg.evaluate('() => window.__v.resume()')
    wait_state(pg, ['listen', 'answer'], 10000)
    c.ok(True, 'cue: resume goes on to the sound')
    r4 = pg.evaluate(RUN, {'seed': 'cue4'})
    c.ok(r4['text'] is None and r4['cue'] is None, 'cue: a trial with no condition shows no label', r4)
    c.ok(pg.evaluate('() => typeof ES.ui.interlude === "undefined" && !document.querySelector("script[src*=interlude]")'), 'interludes: the 1.0 exposure interlude is gone')
    pg.goto(file_url() + '#about')
    pg.wait_for_selector('.about', timeout=8000)
    c.ok('up to 3 exercises' in pg.inner_text('.about'), 'About: a sitting trains up to 3 exercises (the engine’s DOSE.maxEx)')
    errors(c, tab, 'cue')
    pg.context.close()


def echo_wait(h, c):
    """Echo's wait goes on to 20 s (B5): the trial view no longer cuts a 17-s wait at 15 s."""
    tab, pg = page(h)
    pg.evaluate(RUN, {'delay': 17000, 'seed': 'wait'})
    wait_state(pg, 'hold', 15000)
    t_hold = time.time()
    pg.wait_for_timeout(15800)
    c.eq(pg.evaluate("() => document.querySelector('#cue-host .trial-body').dataset.state"), 'hold', 'Echo wait: still holding after 15.8 s of a 17-s wait')
    wait_state(pg, 'answer', 6000)
    c.ok(time.time() - t_hold >= 16.5, 'Echo wait: the answers open after the whole wait')
    errors(c, tab, 'echo wait')
    pg.context.close()


def next_trial(pg):
    """After an answer: leave feedback (Next) unless the trial moved on by itself."""
    try:
        if pg.locator('.trial-body[data-state="feedback"] [data-next]').count():
            pg.locator('[data-next]').click(timeout=3000)
    except Exception:
        pass


def play_trials(pg, n, right=True, timeout=60000):
    for i in range(n):
        wait_state(pg, 'answer', timeout)
        answer_current(pg, right if isinstance(right, bool) else right(i))
        wait_state(pg, 'feedback', 10000)
        next_trial(pg)


def real(h, c):
    if not (ROOT / 'data' / 'manifest.js').exists():
        c.warn('no voice data: real M12 checks skipped')
        return
    tab, pg = page(h, real=True)
    start = "(sets) => { ES.ui.session.abandon({ discard: true }); ES.ui.session.start({ sets: sets }); }"
    # --- Crowd, one other voice, focus on the level: annotate, the bar's words, the label, v2 rows
    pg.evaluate(start, [{'exId': 'crowd', 'trials': 2, 'pin': {'talkers': 0, 'similar': 0}, 'focus': 'tmr'}])
    wait_state(pg, 'answer', 60000)
    info = pg.evaluate("""() => { const t = ES.ui.trialView.current.trial, c = document.querySelector('.trial-cond');
      return { bar: document.querySelector('.tb-level').textContent, talkers: t.setting.dials.talkers, offsets: t.meta.offsets, slots: t.question.slots.length,
        cond: t.setting.cond ? t.setting.cond.label : null, label: c ? c.querySelector('.cond-name').textContent : null }; }""")
    c.ok(isinstance(info['offsets'], list) and len(info['offsets']) == info['slots'], 'annotate: meta.offsets per slot after the render, before the answer', info)
    c.ok(info['talkers'] == 0 and ('dB apart' in info['bar'] or 'equally loud' in info['bar']) and '+' not in info['bar'], 'bar: Crowd with one other voice reads as a level difference, without a sign', info)
    c.ok(info['cond'] is None or info['label'] == info['cond'], 'label: the trial’s condition (setting.cond.label) is on screen', info)
    L = layout(pg)
    c.ok(L['sh'] <= L['ih'] and L['sw'] <= L['iw'], 'real Crowd with its label fits 360×640', L)
    shot(pg, 'm12_real_crowd_answer_360x640')
    answer_current(pg, False)
    wait_state(pg, 'feedback', 10000)
    W = pg.evaluate('(ES.engine.features.ROW_V3 || ES.engine.features.ROW_V2).length')   # store v3 (1.2): the v3 row
    row = pg.evaluate('() => ES.ui.session.state().rows.slice(-1)[0]')
    c.ok(len(row) == W and row[1] == 'crowd', 'rows: the trial is stored as a row of the current width (ES.engine.features.row)', row)
    next_trial(pg)
    play_trials(pg, 1)
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=30000)
    lr = pg.evaluate("() => { const r = ES.core.store.get('learner'), t = ES.core.store.get('trials'); return { v: r.v, days: r.days && r.days.crowd, tv: t.v, w: t.rows.length ? t.rows[t.rows.length - 1].length : 0 }; }")
    c.ok(lr['v'] == 4 and lr['days'] and lr['tv'] == 4 and lr['w'] == W, 'store v4 (1.3): the learner (with its day tally) and the trial rows are saved at the current version', lr)
    # --- Strange: a listen-only block after the set's trials
    pg.evaluate(start, [{'exId': 'strange', 'trials': 3}])
    play_trials(pg, 3)
    pg.wait_for_selector('[data-listen]', timeout=30000)
    pg.wait_for_function("() => document.querySelector('[data-listen]').dataset.state === 'playing'", timeout=30000)
    snap = pg.evaluate("""() => { const w = document.querySelector('[data-listen-words]'); window.__wm = 0;
      new MutationObserver((m) => { if (document.querySelector('[data-listen]').dataset.state === 'playing') window.__wm += m.length; })
        .observe(w, { childList: true, subtree: true, characterData: true });
      return { words: w.textContent, bar: document.querySelector('.tb-level').textContent }; }""")
    c.ok(snap['words'] and snap['bar'] == 'Listen only', 'listen: the item’s words are on screen while it plays; the bar says Listen only', snap)
    L = layout(pg)
    c.ok(L['sh'] <= L['ih'] and L['sw'] <= L['iw'], 'listen: the block fits 360×640', L)
    shot(pg, 'm12_listen_playing_360x640')
    pg.wait_for_function("() => document.querySelector('[data-listen]').dataset.state === 'end'", timeout=60000)
    c.eq(pg.evaluate('window.__wm'), 0, 'listen: the words never change while an item plays')
    heard = pg.evaluate('() => ES.ui.session.currentSet().sc.heardN')
    c.eq(heard, 3, 'listen: the three items heard to the end are counted (flow.heard)')
    pg.locator('[data-listen-next]').click()
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=15000)
    e = pg.evaluate("() => { const e = ES.ui.session.state().log.sets[0]; return { heard: e.heard, dose: e.dose }; }")
    c.ok(e['heard'] == 3 and e['dose'] and e['dose']['heard'] >= 3, 'listen: the set record carries the items heard and today’s amount', e)
    t = pg.evaluate("() => { const r = document.querySelector('[data-day-line=strange]'); return r ? r.innerText : null; }")
    c.ok(t and 'answers' in t and 'to hear' in t, 'Results: the day line of Strange voices counts answers and what is to hear', t)
    c.ok(pg.locator('[data-interlude]').count() == 0, 'interludes: none on Results')
    L = layout(pg)
    c.ok(L['sw'] <= L['iw'], 'Today: no sideways scroll at 360 px', L)
    shot(pg, 'm12_results_today_360x640', full=True)
    # --- Next during a block stops it early; End set from the pause sheet counts what was heard
    pg.evaluate(start, [{'exId': 'strange', 'trials': 3}])
    play_trials(pg, 3)
    pg.wait_for_function("() => { const c = document.querySelector('[data-listen]'); return c && c.dataset.state === 'playing'; }", timeout=30000)
    pg.locator('[data-listen-next]').click()
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=15000)
    e2 = pg.evaluate("() => ES.ui.session.state().log.sets[0].heard")
    c.ok(e2 is not None and 0 <= e2 < 3, 'listen: Next during the first item stops the block; only items heard to the end count', e2)
    pg.evaluate(start, [{'exId': 'strange', 'trials': 3}])
    play_trials(pg, 3)
    pg.wait_for_function("() => { const c = document.querySelector('[data-listen]'); return c && c.dataset.state === 'gap'; }", timeout=40000)
    pg.locator('[data-pause]').click()
    pg.wait_for_selector('.sheet-pause', timeout=5000)
    c.ok('Sentences to listen to, after sentence 3 of 3' in pg.inner_text('.sheet-pause'), 'listen: the pause sheet says where the player is')
    pg.locator('[data-end-set]').click()
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=15000)
    e3 = pg.evaluate("() => ES.ui.session.state().log.sets[0].heard")
    c.ok(e3 is not None and e3 >= 1, 'listen: End set counts the items heard before it', e3)
    # --- today's amount reached in this set (B1)
    need = pg.evaluate("() => { const t = ES.engine.planner.today('crowd'); return t.amount.scored - t.scored; }")
    pg.evaluate("(n) => { ES.engine.dose.note(ES.engine.learner, 'crowd', 's', n); ES.engine.learner.save(); }", max(0, need - 1))
    pg.evaluate(start, [{'exId': 'crowd', 'trials': 1}])
    play_trials(pg, 1)
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=30000)
    rr = pg.evaluate("() => { const r = document.querySelector('[data-day-line=crowd]'); return { now: !!document.querySelector('[data-reached-now=crowd]'), row: r ? r.dataset.reached : null, text: r ? r.innerText : '' }; }")
    c.ok(rr['now'] and rr['row'] == '1' and 'full day' in rr['text'], 'the full day shows on the set in which it turns true', rr)
    c.ok(not any(w in rr['text'] for w in ('minute', 'min ')), 'Today: amounts in items, never minutes', rr['text'])
    shot(pg, 'm12_reached_360x640', full=True)
    pg.evaluate(start, [{'exId': 'crowd', 'trials': 1}])
    play_trials(pg, 1)
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=30000)
    c.ok(not pg.locator('[data-reached-now]').count(), 'reached: said once, not again on the next set')
    pg.evaluate("() => { ES.ui.session.finish(); ES.core.router.go('home', {}, { reset: true }); }")
    pg.wait_for_selector('.home', timeout=8000)
    h1 = pg.evaluate("() => { const t = document.querySelector('.home [data-today]'); return t ? t.innerText : null; }")
    c.ok(h1 and 'Today so far' in h1 and 'Crowd' in h1, 'Home: a Today so far card once something was trained today', h1)
    # --- one plateau card a session (B4)
    pg.evaluate("""() => { const P = ES.engine.plateau; window.__pl = { check: P.check, apply: P.apply, n: 0 };
      P.check = function () { window.__pl.n++; return { reason: 'Test plateau.', breaker: { kind: 'rest', text: 'Test breaker.' } }; }; P.apply = function () {}; }""")
    pg.evaluate(start, [{'exId': 'crowd', 'trials': 1}, {'exId': 'far', 'trials': 1}])
    play_trials(pg, 1)
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=30000)
    first = pg.locator('.plateau').count()
    pg.locator('[data-next-set]').click()
    play_trials(pg, 1)
    pg.wait_for_function("() => ES.core.router.current().name === 'results' && ES.ui.session.state().setIndex === 1", timeout=30000)
    second, calls = pg.locator('.plateau').count(), pg.evaluate('window.__pl.n')
    c.ok(first == 1 and second == 0 and calls == 1, 'plateau: one card a session; the session does not ask again', {'first': first, 'second': second, 'checks': calls})
    pg.evaluate("() => { ES.engine.plateau.check = window.__pl.check; ES.engine.plateau.apply = window.__pl.apply; ES.ui.session.abandon({ discard: true }); }")
    errors(c, tab, 'real')
    pg.context.close()


def save101(h, c):
    """A save written by the 1.0.1 build (tests/unit/core-save101.json) opens in 1.1: migrated in memory, unchanged on disk."""
    f = ROOT / 'tests' / 'unit' / 'core-save101.json'
    if not f.exists():
        c.warn('no 1.0.1 save fixture')
        return
    storage = json.loads(f.read_text(encoding='utf8'))['storage']
    init = 'try {' + ''.join(f'localStorage.setItem({json.dumps(k)}, {json.dumps(v)});' for k, v in storage.items()) + '} catch (e) {}'
    tab = new_tab(h.browser, viewport=(390, 844), init="if (!sessionStorage.getItem('m12-once')) { sessionStorage.setItem('m12-once', '1'); " + init + " }")
    pg = tab.page
    pg.goto(file_url(), timeout=60000)
    wait_ready(pg, 30000)
    close_sheets(pg)
    st = pg.evaluate("() => { const s = ES.core.store.status(), l = ES.core.store.get('learner'); return { saved: s.saved, ro: s.readOnly, newer: s.newerVersion, v: l.v, days: Object.keys(l.days || {}), engine: ES.engine.learner.state.v }; }")
    c.ok(st['saved'] and not st['ro'] and not st['newer'] and st['v'] == 4 and st['days'] and st['engine'] == 4, '1.0.1 save: opens writable, the learner migrated to the current version (store v4) with its days', st)
    keys = [k for k in storage if k.split('.')[-1] in ('learner', 'log', 'trials', 'game')]
    raw = pg.evaluate('(keys) => keys.map(k => localStorage.getItem(k))', keys)
    c.ok(raw == [storage[k] for k in keys], '1.0.1 save: the learner, log, trials and game records are not rewritten on load')
    c.ok(pg.locator('.home').count() == 1, '1.0.1 save: Home renders')
    errors(c, tab, '1.0.1 save')
    pg.context.close()


def tutorial_hint(h, c):
    """FRESH-A p-072: once the example has played the hint steps aside and the field gets its line back."""
    if not (ROOT / 'data' / 'manifest.js').exists():
        return
    prof = {'v': 1, 'welcomeSeen': 1, 'tutorials': {k: 1 for k in EXS if k != 'crowd'}}
    tab, pg = page(h, profile=prof, real=True)
    pg.evaluate("() => { ES.ui.session.start({ sets: [{ exId: 'crowd', trials: 2 }] }); }")
    # fixT12 (FRESH-12 M1): Crowd's tutorial opens on its worked example (no caption card before it); a tutorial that
    # opens on a caption still gets its Continue
    pg.wait_for_selector('[data-continue], .tut-card .btn-primary, .tut-caption[data-step="demo"]', timeout=30000)
    if pg.locator('.tut-card .btn-primary').count():
        pg.locator('.tut-card .btn-primary').first.click()
    wait_state(pg, ['listen', 'loading', 'cue'], 30000)
    before = pg.evaluate("() => { const n = document.querySelector('.tut-next-inline'); return { vis: n ? getComputedStyle(n).display : null, field: document.querySelector('.trial-field').getBoundingClientRect().height }; }")
    wait_state(pg, 'example', 30000)
    after = pg.evaluate("() => { const n = document.querySelector('.tut-next-inline'); return { vis: n ? getComputedStyle(n).display : null, field: document.querySelector('.trial-field').getBoundingClientRect().height }; }")
    # fixT12 (FRESH-12b M2): an example shows by itself when its answer comes, so it has no hint line at all
    c.ok(before['vis'] is None and after['vis'] is None and after['field'] >= before['field'] - 1, 'tutorial: the example has no hint line (FRESH-12b M2); the field keeps its room', [before, after])
    L = layout(pg)
    c.ok(L['sh'] <= L['ih'], 'tutorial example fits 360×640', L)
    shot(pg, 'm12_tutorial_example_360x640')
    errors(c, tab, 'tutorial')
    pg.context.close()


def run(h):
    c = Checks('m12')
    cue_demo(h, c)
    echo_wait(h, c)
    save101(h, c)
    real(h, c)
    tutorial_hint(h, c)
    return c
