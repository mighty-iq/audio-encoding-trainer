"""1.1 M4 answers in the shell (CONTRACTS-v1.1 §8; brief docs/dev/briefs/m4-ui.md task 2), checked on real trials:
  - typed rounds: a line instead of keys (autocorrect, capitals and spell-check off), focused when the answers open;
    with the field focused at 360×640 and then a 360×360 visible area (a phone keyboard open), the prompt, the line and
    Done are inside it; Enter answers; the keywords come back marked, a typo counted; Echo gets one labelled line per
    question; flow.answer gets mode 'type', the typed line and rt;
  - "Tap instead" only with Settings › "Answer by tapping" on; it swaps in the keys (mode 'tap', switched);
  - six options at 3 × 2 keys, nothing scrolls at 360×640;
  - "Not there": the same key on every trial; right on a "not there" trial, a plain miss otherwise;
  - "I didn't catch it": the same mix with the voice 3 dB louder plays once, then the answer; a miss without a guess;
  - fast taps set aside: "That was fast — did you hear it?" once a session, set aside in the dots and on Results;
  - one tip between sets (never beside a plateau card); the set intro for a "Type it" round and six choices (once);
  - tutorials stay plain (no typing, no extra keys) even if a trial carried them; the Settings switch is kept.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py m4      Outputs: tests/out/m4/*.png. MIT licence."""
from harness import OUT, Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, preset, wait_open

DONE = {k: True for k in ('crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'demo')}
SPY = """() => { if (window.__m4spy) return; window.__m4spy = true; window.__resps = []; window.__outs = []; window.__renders = [];
  const F = ES.engine.flow, fa = F.answer;
  F.answer = function (sc, t, r) { const o = fa.apply(this, arguments); window.__resps.push(JSON.parse(JSON.stringify(r)));
    window.__outs.push({ aside: o.aside || null, correct: !!(o.result && o.result.correct), mode: o.result && o.result.mode, again: !!(o.result && o.result.again),
      isCatch: !!(o.result && o.result.isCatch), kinds: ((o.result && o.result.slots) || []).map(s => s.kind || null) }); return o; };
  const R = ES.audio.render, W = function (spec, o) { window.__renders.push({ spec: JSON.parse(JSON.stringify(spec || {})), seed: o && o.seed }); return R.apply(this, arguments); };
  Object.keys(R).forEach(k => { W[k] = R[k]; });            // render.clips and the other helpers stay
  ES.audio.render = W; }"""
TRIAL = """() => { const v = ES.ui.trialView.current, b = document.querySelector('.trial-body'); if (!v || !b) return null; const t = v.trial;
  return { state: b.dataset.state, mode: t.question.mode || 'tap', layout: t.question.typeLayout || null, notThere: !!t.question.notThere,
    again: !!t.question.again, catch: !!(t.meta && t.meta.catch), answers: t.question.slots.map(s => String(s.answer)),
    labels: t.question.slots.map(s => s.label || ''), nopts: t.question.slots.map(s => (s.options || []).length), seed: String(t.seed),
    targetDb: (t.audio.parts || []).filter(p => p.role === 'target').map(p => p.db) }; }"""
BOX = """(sel) => { const n = document.querySelector(sel); if (!n) return null; const r = n.getBoundingClientRect(), cs = getComputedStyle(n);
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height, w: r.width, vis: cs.visibility !== 'hidden' && cs.display !== 'none' && r.height > 0 }; }"""


def page(h, size=(360, 640), settings=None, tutorials=None, url=None):
    prof = {'v': 1, 'welcomeSeen': 1, 'tutorials': DONE if tutorials is None else tutorials}
    if settings:
        prof['settings'] = settings
    tab = new_tab(h.browser, viewport=size, real=True, touch=True, init=preset({'profile': prof}))
    pg = tab.page
    pg.goto(url or file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate(SPY)
    return tab, pg


def start(pg, sets):
    pg.evaluate("(sets) => { ES.ui.sound.unlock(); ES.ui.session.start({ sets }); }", sets)
    pg.wait_for_function("() => ES.ui.session.active()", timeout=8000)


def past_intro(pg, timeout=20000):
    """Tap Start on a set intro if one shows before the first trial; returns its kind or None."""
    pg.wait_for_function("() => !!document.querySelector('[data-set-intro], .trial-body')", timeout=timeout)
    kind = pg.evaluate("() => { const n = document.querySelector('[data-set-intro]'); return n ? n.getAttribute('data-set-intro') : null; }")
    if kind is not None:
        pg.click('[data-intro-start]')
    return kind


def box(pg, sel):
    return pg.evaluate(BOX, sel)


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def typed_round(h, c):
    tab, pg = page(h)
    start(pg, [{'exId': 'crowd', 'trials': 2, 'answer': {'force': True, 'mode': 'type'}}])
    kind = past_intro(pg)
    c.eq(kind, 'type', 'typed: the set says "Type it" before its first trial')
    wait_state(pg, 'answer', 30000)
    t = pg.evaluate(TRIAL)
    c.ok(t and t['mode'] == 'type' and t['layout'] == 'one', 'typed: a Crowd "Type it" trial (one line)', t)
    inp = pg.evaluate("""() => { const i = document.querySelector('.type-input'); return i && { ac: i.getAttribute('autocomplete'), cor: i.getAttribute('autocorrect'),
      cap: i.getAttribute('autocapitalize'), spell: i.getAttribute('spellcheck'), focused: document.activeElement === i, disabled: i.disabled,
      keys: document.querySelectorAll('.answer-grid .key').length, tapInstead: !!document.querySelector('[data-tap-instead]') }; }""")
    c.ok(inp and inp['ac'] == 'off' and inp['cor'] == 'off' and inp['cap'] == 'off' and inp['spell'] == 'false',
         'typed: autocomplete, autocorrect, autocapitalize and spell-check off', inp)
    c.ok(inp and inp['focused'] and not inp['disabled'], 'typed: the line has the focus when the answers open', inp)
    c.ok(inp and inp['keys'] == 0, 'typed: no option keys', inp)
    c.ok(inp and not inp['tapInstead'], 'typed: no "Tap instead" while Settings › Answer by tapping is off', inp)
    # the phone keyboard: the picture steps aside; a 360×360 visible area keeps the prompt, the line and Done
    c.ok(pg.evaluate("() => document.querySelector('.trial-body').classList.contains('is-typing')"), 'typed: the typing layout while the line has the focus')
    pg.set_viewport_size({'width': 360, 'height': 360})
    pg.wait_for_timeout(250)
    OUT.joinpath('m4').mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(OUT / 'm4' / 'typed-360x360.png'))
    for sel, name in (('.trial-prompt', 'the prompt'), ('.type-input', 'the line'), ('[data-type-done]', 'Done')):
        b = box(pg, sel)
        c.ok(b and b['vis'] and b['top'] >= 0 and b['bottom'] <= 360 and b['left'] >= 0 and b['right'] <= 360,
             f'typed: with the keyboard open (360×360 visible) {name} is in view', b)
    sw = pg.evaluate("() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth })")
    c.ok(sw['sw'] <= sw['iw'], 'typed: nothing runs off the side at 360 px', sw)
    pg.set_viewport_size({'width': 360, 'height': 640})
    pg.wait_for_timeout(150)
    pg.screenshot(path=str(OUT / 'm4' / 'typed-360x640.png'))
    said = ' '.join(t['answers'])
    pg.fill('.type-input', said)
    pg.press('.type-input', 'Enter')
    wait_state(pg, 'feedback', 8000)
    r = pg.evaluate("() => window.__resps.slice(-1)[0]")
    c.ok(r and r.get('mode') == 'type' and r.get('typed') == said and isinstance(r.get('rt'), (int, float)) and r['rt'] > 0,
         'typed: flow.answer gets mode type, the line as typed and rt', r)
    fb = pg.evaluate("""() => ({ keys: [...document.querySelectorAll('.typed-key')].map(k => [k.className, k.textContent]),
      line: (document.querySelector('.typed-line') || {}).textContent || '', head: (document.querySelector('.fb-head') || {}).textContent || '',
      typing: document.querySelector('.trial-body').classList.contains('is-typing'), rec: ES.ui.session.currentSet().results.slice(-1)[0] })""")
    c.ok(fb['head'].strip().startswith('Right') and len(fb['keys']) == len(t['answers']) and all('is-right' in k[0] for k in fb['keys']),
         'typed: right, each keyword marked ✓', fb)
    c.ok(said in fb['line'], 'typed: the line as typed is shown', fb['line'])
    c.ok(fb['rec'] and fb['rec'].get('typed') and fb['rec'].get('correct'), 'typed: the set records a typed, right answer', fb['rec'])
    c.ok(not fb['typing'], 'typed: the picture is back in feedback')
    pg.click('[data-next]')
    # a typo counts: the first keyword with its last letter doubled
    wait_state(pg, 'answer', 30000)
    t = pg.evaluate(TRIAL)
    words = list(t['answers'])
    # a typo where the engine allows one (none in a three-letter word): the longest keyword with its last letter doubled
    room = pg.evaluate("(ws) => ws.map(w => { const T = ES.engine.typed; try { return T && T.allowed ? T.allowed(String(w).length) : 0; } catch (e) { return 0; } })", words)
    j = max(range(len(words)), key=lambda i: (room[i] or 0, len(words[i])))
    typo = bool(room[j])
    if typo:
        words[j] = words[j] + words[j][-1]
    pg.fill('.type-input', ' '.join(reversed(words)))          # any order
    pg.click('[data-type-done]')
    wait_state(pg, 'feedback', 8000)
    o = pg.evaluate("() => window.__outs.slice(-1)[0]")
    kinds = o.get('kinds') or []
    # R15 (fix3-engine): a misspelt number word may be read as the number itself ('number', "the same number, counted")
    c.ok(o['correct'] and (not typo or kinds[j] in ('typo', 'number')), f'typed: "{words[j]}" for "{t["answers"][j]}", in another order, counts' + (' as a typo' if typo else ''), [o, room])
    if typo and kinds[j] == 'typo':
        note = pg.evaluate("() => (document.querySelector('.typed-key[data-kind=\"typo\"]') || {}).textContent || ''")
        c.ok('a typo, counted' in note, 'typed: the keyword says the typo was counted', note)
    errors(c, tab, 'typed')
    pg.context.close()


def tap_instead(h, c):
    tab, pg = page(h, settings={'answerTap': True})
    start(pg, [{'exId': 'crowd', 'trials': 1, 'answer': {'force': True, 'mode': 'type'}}])
    past_intro(pg)
    wait_state(pg, 'answer', 30000)
    c.ok(pg.locator('[data-tap-instead]').count() == 1, 'tap instead: the link shows with Settings › Answer by tapping on')
    pg.click('[data-tap-instead]')
    c.ok(pg.locator('.answer-grid .key').count() >= 4 and pg.locator('.type-input').count() == 0, 'tap instead: the keys take the line’s place')
    answer_current(pg, True)
    wait_state(pg, 'feedback', 8000)
    r = pg.evaluate("() => window.__resps.slice(-1)[0]")
    c.ok(r and r.get('mode') == 'tap' and r.get('switched') is True, 'tap instead: answered as a tap (mode tap, switched)', r)
    errors(c, tab, 'tap instead')
    pg.context.close()


def echo_each(h, c):
    tab, pg = page(h)
    start(pg, [{'exId': 'echo', 'trials': 1, 'packs': 'all', 'answer': {'force': True, 'mode': 'type'}}])
    past_intro(pg, 40000)
    wait_state(pg, 'answer', 60000)
    t = pg.evaluate(TRIAL)
    # fix4-ui: since R14 an Echo message at its easiest level holds two facts and asks one of them (js/engine/items/echo.js
    # asked = facts − 1), and a fresh player's typed step starts there: one question gets one line ('one'); two or more
    # questions get a labelled line each
    multi = len(t['answers']) > 1
    sel = '.answer-type[data-layout="each"] .type-row' if multi else '.answer-type .type-row, .answer-type .type-input'
    rows = pg.evaluate("(sel) => [...document.querySelectorAll(sel)].map(r => [(r.querySelector && r.querySelector('label') || {}).textContent || '', !!(r.matches('input') || r.querySelector('input'))])", sel)
    if multi:
        c.ok(t['layout'] == 'each' and len(rows) == len(t['answers']) and all(x[1] for x in rows), 'echo: one typed line per question', rows)
        c.ok([x[0] for x in rows] == t['labels'], 'echo: each line labelled with its question', [rows, t['labels']])
    else:
        c.ok(t['mode'] == 'type' and pg.locator('.type-input').count() == 1, 'echo: one question, one typed line', [t['layout'], rows])
        c.warn('echo: the easiest Echo message asks one question; the labelled lines of two or more are checked in ex_conv (Conversation typed)')
    for i, a in enumerate(t['answers']):
        pg.fill(f'.type-input[data-typed="{i}"]', a)
    pg.press(f'.type-input[data-typed="{len(t["answers"]) - 1}"]', 'Enter')
    wait_state(pg, 'feedback', 8000)
    o = pg.evaluate("() => window.__outs.slice(-1)[0]")
    r = pg.evaluate("() => window.__resps.slice(-1)[0]")
    c.ok(o['correct'] and ((isinstance(r.get('typed'), list) and len(r['typed']) == len(t['answers'])) or (not multi and isinstance(r.get('typed'), str))),
         'echo: the answers go as one string per question, and count', [o, r.get('typed')])
    pg.screenshot(path=str(OUT / 'm4' / 'echo-typed-feedback-360.png'))
    errors(c, tab, 'echo typed')
    pg.context.close()


def six_options(h, c):
    for size in ((360, 640), (390, 844)):
        tab, pg = page(h, size)
        # fix4-ui: the six-option step comes after training days, never on a first day, whose 'first' packs hold too few
        # numbers for six (the Number slot then keeps four): a returning player, every pack in play
        pg.evaluate("() => { const st = ES.engine.learner.state; st.n = 160; st.d0 = 'Sun Nov 29 2026'; ES.engine.learner.save(); }")
        start(pg, [{'exId': 'crowd', 'trials': 2, 'packs': 'all', 'answer': {'force': True, 'mode': 'tap', 'n': 6}}])
        kind = past_intro(pg)
        tag = f'six {size[0]}×{size[1]}'
        if size == (360, 640):
            c.eq(kind, 'six', f'{tag}: the first six-choice set says so')
        wait_state(pg, 'answer', 30000)
        t = pg.evaluate(TRIAL)
        c.ok(all(n == 6 for n in t['nopts']), f'{tag}: six options in every slot', t['nopts'])
        grid = pg.evaluate("() => [...document.querySelectorAll('.answer-grid')].map(g => g.className + ' n=' + g.dataset.n)")
        c.ok(grid and all('cols-3' in g for g in grid), f'{tag}: 3 × 2 keys', grid)
        fit = pg.evaluate("""() => { const se = document.scrollingElement, out = [];
          document.querySelectorAll('.trial .key, [data-again], [data-not-there], .trial-prompt').forEach(n => { const r = n.getBoundingClientRect();
            if (r.height && (r.bottom > innerHeight + 0.5 || r.top < -0.5 || r.right > innerWidth + 0.5)) out.push(n.textContent.trim().slice(0, 20)); });
          return { sh: se.scrollHeight, ih: innerHeight, out }; }""")
        c.ok(fit['sh'] <= fit['ih'] and not fit['out'], f'{tag}: every key and the prompt in view, nothing scrolls', fit)
        pg.screenshot(path=str(OUT / 'm4' / f'six-{size[0]}x{size[1]}.png'))
        answer_current(pg, True)
        wait_state(pg, 'feedback', 8000)
        pg.screenshot(path=str(OUT / 'm4' / f'six-feedback-{size[0]}x{size[1]}.png'))
        fit = pg.evaluate("() => ({ sh: document.scrollingElement.scrollHeight, ih: innerHeight, next: document.querySelector('[data-next]').getBoundingClientRect().bottom })")
        c.ok(fit['sh'] <= fit['ih'] and fit['next'] <= fit['ih'], f'{tag}: feedback fits too (Next in view)', fit)
        if size == (360, 640):
            pg.click('[data-next]')
            wait_state(pg, 'answer', 30000)
            c.ok(pg.locator('[data-set-intro]').count() == 0, 'six: no intro once it has been said for the exercise')
            pg.evaluate("() => ES.ui.session.endSetEarly()")
            pg.evaluate("() => ES.ui.session.finish()")
            start(pg, [{'exId': 'crowd', 'trials': 1, 'answer': {'force': True, 'mode': 'tap', 'n': 6}}])
            c.eq(past_intro(pg), None, 'six: a later six-choice set of the same exercise starts without the intro')
        errors(c, tab, tag)
        pg.context.close()


def not_there(h, c):
    tab, pg = page(h)
    pg.evaluate("""() => { const A = ES.engine.answers; A.firstWeekOver = () => true; A.eligible = () => true; window.__catch = true;
      const due = A.catchDue; A.catchDue = function () { return window.__catch; }; }""")
    # fix3-ui: the extra keys' one-time tip (shown on their first appearance ever, whatever the trial) is already seen here,
    # so both trials have the same layout
    pg.evaluate("() => ES.core.store.update('profile', function (r) { r.cards = r.cards || {}; r.cards['x-again'] = 1; r.cards['x-notthere'] = 1; })")
    start(pg, [{'exId': 'crowd', 'trials': 2}])
    past_intro(pg)
    wait_state(pg, 'answer', 30000)
    t = pg.evaluate(TRIAL)
    c.ok(t['notThere'] and t['catch'], 'not there: a "not there" trial carries the key', t)
    b1 = box(pg, '[data-not-there]')
    c.ok(b1 and b1['vis'], 'not there: the key shows with the answers', b1)
    pg.evaluate("() => { window.__catch = false; }")
    wait_open(pg)
    pg.click('[data-not-there]')
    wait_state(pg, 'feedback', 8000)
    fb = pg.evaluate("() => ({ head: document.querySelector('.fb-head').textContent, text: (document.querySelector('.fb-text') || {}).textContent || '', key: document.querySelector('[data-not-there]').className, rec: ES.ui.session.currentSet().results.slice(-1)[0] })")
    c.ok(fb['head'].strip().startswith('Right') and 'right' in fb['key'], 'not there: tapping it on a "not there" trial is right, the key marked ✓', fb)
    c.ok('did not' in fb['text'] or 'nobody' in fb['text'].lower(), 'not there: the feedback says nobody called', fb['text'])
    c.ok(fb['rec'].get('notThere'), 'not there: the set marks the trial', fb['rec'])
    pg.screenshot(path=str(OUT / 'm4' / 'not-there-right-360.png'))
    pg.click('[data-next]')
    wait_state(pg, 'answer', 30000)
    t2 = pg.evaluate(TRIAL)
    b2 = box(pg, '[data-not-there]')
    c.ok(t2['notThere'] and not t2['catch'], 'not there: the next trial has the key and is not a "not there" trial', t2)
    c.ok(b2 and abs(b2['top'] - b1['top']) < 1 and abs(b2['left'] - b1['left']) < 1 and abs(b2['w'] - b1['w']) < 1,
         'not there: the key is the same on both trials (nothing tells them apart)', [b1, b2])
    wait_open(pg)
    pg.click('[data-not-there]')
    wait_state(pg, 'feedback', 8000)
    fb = pg.evaluate("() => ({ head: document.querySelector('.fb-head').textContent, text: (document.querySelector('.fb-text') || {}).textContent || '' })")
    c.ok(fb['head'].strip().startswith('Not quite') and 'did speak' in fb['text'], 'not there: on a trial with the voice it is a miss that says the voice spoke', fb)
    errors(c, tab, 'not there')
    pg.context.close()


def didnt_catch(h, c):
    tab, pg = page(h)
    start(pg, [{'exId': 'crowd', 'trials': 1}])
    past_intro(pg)
    wait_state(pg, 'answer', 30000)
    t = pg.evaluate(TRIAL)
    c.ok(t['again'], "didn't catch: Crowd trials carry the key", t)
    k = pg.evaluate("() => { const k = document.querySelector('[data-again]'); return k && { text: k.textContent, disabled: k.disabled }; }")
    c.ok(k and not k['disabled'] and 'catch' in k['text'], "didn't catch: the key is active with the answers", k)
    n0 = pg.evaluate("() => window.__renders.length")
    pg.click('[data-again]')
    st = pg.evaluate("() => ({ state: document.querySelector('.trial-body').dataset.state, status: document.querySelector('.trial-status').textContent })")
    c.ok(st['state'] == 'again' and 'louder' in st['status'], "didn't catch: 'A little louder…' while it plays again", st)
    wait_state(pg, 'feedback', 15000)
    rd = pg.evaluate("(n) => window.__renders.slice(n).map(r => ({ seed: r.seed, db: (r.spec.parts || []).filter(p => p.role === 'target').map(p => p.db) }))", n0)
    want = [round(x + 3, 2) for x in t['targetDb']]
    c.ok(rd and rd[0]['seed'] == t['seed'] and [round(x, 2) for x in rd[0]['db']] == want, "didn't catch: the same mix (the trial's seed) with the voice 3 dB louder", [rd[:1], want])
    fb = pg.evaluate("() => ({ head: document.querySelector('.fb-head').textContent, text: (document.querySelector('.fb-text') || {}).textContent || '', rec: ES.ui.session.currentSet().results.slice(-1)[0], words: !!document.querySelector('[data-words]') })")
    c.ok(fb['head'].strip().startswith('Not quite') and "didn’t catch" in fb['text'], "didn't catch: a miss without a guess, said plainly", fb)
    c.ok(fb['rec'].get('again') and not fb['rec'].get('correct'), "didn't catch: the set records it as a miss", fb['rec'])
    c.ok(fb['words'], "didn't catch: then the words, as after any miss")
    o = pg.evaluate("() => window.__outs.slice(-1)[0]")
    c.ok(o['again'] and not o['correct'], "didn't catch: flow.answer got again: true", o)
    errors(c, tab, "didn't catch")
    pg.context.close()


def fast(h, c):
    tab, pg = page(h)
    pg.evaluate("() => { window.__fast = true; const A = ES.engine.answers, th = A.threshold; A.threshold = function () { return window.__fast ? 1e9 : th.apply(this, arguments); }; }")
    start(pg, [{'exId': 'crowd', 'trials': 3}, {'exId': 'crowd', 'trials': 1}])
    past_intro(pg)
    lines = []
    for i in range(3):
        if i == 2:
            pg.evaluate("() => { window.__fast = false; }")
        wait_state(pg, 'answer', 30000)
        answer_current(pg, True)
        wait_state(pg, 'feedback', 8000)
        lines.append(pg.evaluate("() => (document.querySelector('[data-aside]') || {}).textContent || ''"))
        pg.click('[data-next]')
    c.ok('That was fast — did you hear it?' in lines[0], 'fast: the first fast tap gets the line', lines)
    c.ok(lines[1] == '' and lines[2] == '', 'fast: not again in the session (a second fast tap, a scored tap)', lines)
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=10000)
    res = pg.evaluate("() => ({ aside: ES.ui.session.state().log.sets.slice(-1)[0].aside, marks: document.querySelectorAll('.set-trace .st-m').length, score: document.querySelector('[data-score]').textContent, line: (document.querySelector('[data-aside-line]') || {}).textContent || '', head: document.querySelector('.results h1').textContent, recs: ES.ui.session.state().sets[0].results.map(r => !!r.aside) })")
    c.ok(res['aside'] == 2 and res['marks'] == 1 and 'set aside' in res['line'] and res['recs'] == [True, True, False], 'fast: Results shows the two set aside, out of the count', res)
    hd = res['score'].replace('\xa0', ' ')
    c.ok('of 1 call right' in hd or 'of 2 answers right' in hd, 'fast: the score counts only the scored trial (one trial, two answers)', hd)
    pg.screenshot(path=str(OUT / 'm4' / 'fast-results-360.png'))
    pg.evaluate("() => { window.__fast = true; }")
    pg.click('[data-next-set]')
    past_intro(pg)
    wait_state(pg, 'answer', 30000)
    answer_current(pg, True)
    wait_state(pg, 'feedback', 8000)
    o = pg.evaluate("() => window.__outs.slice(-1)[0]")
    c.ok(o['aside'] and o['aside'].get('say') and pg.locator('[data-aside]').count() == 0, 'fast: a new set’s flow would say it again; the session does not', o)
    errors(c, tab, 'fast')
    pg.context.close()


def tip(h, c):
    tab, pg = page(h)
    pg.evaluate("""() => { const F = ES.engine.flow, end = F.end; F.end = function () { const e = end.apply(this, arguments);
      e.tip = { kind: 'voice', title: 'Stay with one voice', text: 'Most misses in this set were words from another voice.', n: 2, of: 2 }; return e; }; }""")
    start(pg, [{'exId': 'crowd', 'trials': 2}, {'exId': 'crowd', 'trials': 1}])
    past_intro(pg)
    for _ in range(2):
        wait_state(pg, 'answer', 30000)
        answer_current(pg, True)
        wait_state(pg, 'feedback', 8000)
        pg.click('[data-next]')
    pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=10000)
    t = pg.evaluate("() => { const n = document.querySelector('[data-tip]'); return n && n.textContent; }")
    c.ok(t and 'Stay with one voice' in t and 'another voice' in t, 'tip: one tip card between sets', t)
    pg.evaluate("() => { const s = ES.ui.session.state().sets[0]; s.plateau = { reason: 'A plateau.', breaker: { kind: 'rest', text: 'Rest a day.' } }; ES.core.router.go('results', { set: 0 }, { replace: true }); }")
    pg.wait_for_timeout(200)
    c.eq(pg.locator('[data-tip]').count(), 0, 'tip: never beside a plateau card')
    errors(c, tab, 'tip')
    pg.context.close()


def tutorial_plain(h, c):
    tab, pg = page(h, tutorials={k: v for k, v in DONE.items() if k != 'crowd'})
    pg.evaluate("""() => { const g = ES.engine.items.crowd, make = g.make; g.make = function () { const t = make.apply(this, arguments);
      if (t && t.question) { t.question.mode = 'type'; t.question.typeLayout = 'one'; t.question.notThere = true; t.question.again = { label: 'I didn’t catch it', audio: t.audio }; }
      return t; }; }""")
    start(pg, [{'exId': 'crowd', 'trials': 1}])
    pg.wait_for_function("() => ES.core.router.current().name === 'tutorial'", timeout=8000)
    seen = set()
    for _ in range(80):
        st = pg.evaluate("""() => { const b = document.querySelector('.tut .trial-body'); return { route: ES.core.router.current().name, state: b ? b.dataset.state : null,
          input: !!document.querySelector('.tut .type-input'), extras: !!document.querySelector('.tut [data-not-there], .tut [data-again]'),
          cont: !!document.querySelector('[data-continue]:not([disabled])'), next: !!document.querySelector('.tut [data-next]:not([disabled])'),
          playing: b ? b.getAttribute('data-playing') : null }; }""")
        if st['route'] != 'tutorial':
            break
        if st['state'] in ('answer', 'example', 'feedback'):
            seen.add(('input', st['input']))
            seen.add(('extras', st['extras']))
        if st['cont']:
            pg.click('[data-continue]:not([disabled])')
        elif st['state'] == 'answer':
            answer_current(pg, True)
        elif st['state'] in ('feedback', 'example') and st['next'] and st['playing'] != 'auto':
            pg.click('.tut [data-next]')
        pg.wait_for_timeout(250)
    c.ok(('input', False) in seen and ('input', True) not in seen, 'tutorial: never a typed line, even when a trial carries one', sorted(seen))
    c.ok(('extras', True) not in seen, 'tutorial: never "Not there" or "I didn’t catch it"', sorted(seen))
    errors(c, tab, 'tutorial')
    pg.context.close()


def settings_switch(h, c):
    tab, pg = page(h, url=h.base + '/index.html')       # over http: on file:// Chromium now and then loses storage across a reload
    pg.evaluate("() => ES.core.router.go('settings')")
    pg.wait_for_selector('[data-setting="answerTap"]')
    c.ok(not pg.is_checked('[data-setting="answerTap"]'), 'settings: "Answer by tapping" is off by default')
    row = pg.evaluate("() => document.querySelector('[data-setting=\"answerTap\"]').closest('.row-toggle').textContent")
    c.ok('Answer by tapping' in row and 'Tap instead' in row, 'settings: the switch says what it does', row)
    pg.click('[data-setting="answerTap"]')
    c.ok(pg.evaluate("() => ES.core.store.get('profile').settings.answerTap === true"), 'settings: the switch is saved')
    pg.evaluate("() => ES.core.store.flush()")
    pg.reload()
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate("() => ES.core.router.go('settings')")
    pg.wait_for_selector('[data-setting="answerTap"]')
    c.ok(pg.is_checked('[data-setting="answerTap"]'), 'settings: it is still on after a reload')
    errors(c, tab, 'settings')
    pg.context.close()


def run(h):
    c = Checks('m4')
    OUT.joinpath('m4').mkdir(parents=True, exist_ok=True)
    for part in (settings_switch, typed_round, tap_instead, echo_each, six_options, not_there, didnt_catch, fast, tip, tutorial_plain):
        try:
            part(h, c)
        except Exception as e:  # one part crashing is one failure with its reason; the others still run
            c.ok(False, f'{part.__name__} crashed', repr(e)[:400])
    return c
