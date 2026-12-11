"""1.2 B-01 (backlog; engine12's fields, requests 2026-12-11 00:12): Echo asks each question with its own answer box, typed
and tapped as the engine marks them. An Echo set forced to the typed format on a phone (390×844) and a small landscape
screen (640×360): the typed question's line comes first with its label, the other questions on keys; Done waits for
every tapped question; the answer goes to the engine as {mode:'type', typed:[...], picks:[...]}; after scoring the
typed line shows what was typed with its keyword right or wrong and the keys carry ✓/✕; "Tap instead" (Settings ›
Answer by tapping) gives keys for every question."""
from harness import Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, wait_open, shot, preset

TUTORIALS = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}
START = """() => { ES.engine.planner.session = function () { return { sets: [{ exId: 'echo', trials: 3, answer: { force: true, mode: 'type' } }] }; };
  ES.ui.session.start(); }"""
Q = """() => { const t = ES.ui.trialView.current.trial, q = t.question;
  return { mixed: !!q.mixed, modes: q.slots.map(s => s.mode || null), answers: q.slots.map(s => String(s.answer)), labels: q.slots.map(s => s.label || ''),
    options: q.slots.map(s => (s.options || []).map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o))) }; }"""
INVIEW = """(sel) => Array.from(document.querySelectorAll(sel)).every((el) => { const r = el.getBoundingClientRect();
  return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })"""


def one(h, c, size, tap=False):
    tag = f'{size[0]}x{size[1]}' + (' tap-instead' if tap else '')
    settings = {'volumeSet': 1}
    if tap:
        settings['answerTap'] = True
    tab = new_tab(h.browser, viewport=size, real=True, touch=True, init=preset({'profile': {'v': 2, 'welcomeSeen': 1, 'tutorials': TUTORIALS, 'settings': settings}}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    c.ok(pg.evaluate('!!(ES.engine.answers && ES.engine.answers.uiMixed)'), f'{tag}: the answer box tells the engine it shows mixed questions')
    pg.evaluate(START)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    pg.wait_for_selector('[data-intro-start]', timeout=15000)
    one_q = pg.evaluate("() => !!(ES.ui.session.currentSet().sc && ES.ui.session.currentSet().sc.answer && ES.ui.session.currentSet().sc.answer.one)")
    it = pg.inner_text('[data-set-intro]')
    c.ok(('one question of each message' in it) == one_q, f'{tag}: the set intro says what a mixed set asks', it[:160])
    pg.click('[data-intro-start]')
    wait_state(pg, 'answer', 90000)
    q = pg.evaluate(Q)
    if not q['mixed']:
        c.warn(f'{tag}: the engine planned no mixed question for this set ({q["modes"]})')
        pg.context.close()
        return
    k = q['modes'].index('type')
    c.eq(q['modes'].count('type'), 1, f'{tag}: exactly one question typed')
    wait_open(pg)
    if tap:
        pg.click('[data-tap-instead]')
        for si, (ans, opts) in enumerate(zip(q['answers'], q['options'])):
            pg.locator(f'.answer-slot[data-slot="{si}"] .key[data-opt="{opts.index(ans)}"]').click()
        resp = pg.evaluate("() => { const r = ES.ui.session.currentSet().results; return r[r.length - 1]; }")
        c.ok(resp is not None and not resp.get('typed'), f'{tag}: Tap instead answers every question on keys', resp)
        pg.context.close()
        return
    c.eq(pg.locator('.answer-mixed .type-input').count(), 1, f'{tag}: one typed line')
    first = pg.evaluate("() => { const f = document.querySelector('.answer-mixed'); return f.firstElementChild && f.firstElementChild.getAttribute('data-slot-mode'); }")
    c.eq(first, 'type', f'{tag}: the typed line comes first')
    c.ok(q['labels'][k] in pg.inner_text('.answer-mixed [data-slot-mode="type"] label'), f'{tag}: the line carries its question', q['labels'][k])
    c.eq(pg.locator('.answer-mixed .mixed-keys .answer-slot').count(), len(q['modes']) - 1, f'{tag}: the other questions on keys')
    c.ok(pg.evaluate(INVIEW, '.answer-mixed .type-input, .answer-mixed .key, [data-type-done]'), f'{tag}: every control on screen without scrolling')
    shot(pg, f'echo-mixed-answer-{tag}')
    pg.fill('.answer-mixed .type-input', q['answers'][k])
    c.ok(pg.locator('[data-type-done]').is_disabled(), f'{tag}: Done waits for the tapped questions')
    tapped = [i for i in range(len(q['modes'])) if i != k]
    for j, si in enumerate(tapped):
        pg.locator(f'.mixed-keys .answer-slot[data-slot="{j}"] .key[data-opt="{q["options"][si].index(q["answers"][si])}"]').click()
    c.ok(pg.locator('[data-type-done]').is_enabled(), f'{tag}: Done once every question has an answer')
    pg.evaluate("() => { const f = ES.engine.flow.answer; ES.engine.flow.answer = function (sc, spec, r) { window.__mixedResp = JSON.parse(JSON.stringify(r)); return f.apply(this, arguments); }; }")
    pg.click('[data-type-done]')
    wait_state(pg, 'feedback', 10000)
    r = pg.evaluate('window.__mixedResp')
    c.ok(r and r['mode'] == 'type' and r['typed'][k] == q['answers'][k] and r['picks'][k] is None and all(r['picks'][i] == q['answers'][i] for i in tapped),
         f'{tag}: the answer as the engine reads it', r)
    res = pg.evaluate("() => { const r = ES.ui.session.currentSet().results; return r[r.length - 1]; }")
    c.ok(res and res['correct'], f'{tag}: every question right', res)
    c.ok('You typed' in pg.inner_text('[data-typed-result]') and pg.locator('[data-typed-result] .typed-key.is-right').count() == 1, f'{tag}: the typed line marked right')
    c.eq(pg.locator('.mixed-keys .glyph-right').count(), len(tapped), f'{tag}: the keys marked right')
    shot(pg, f'echo-mixed-feedback-{tag}')
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')
    pg.context.close()


def run(h):
    c = Checks('echo_mixed')
    for size in ((390, 844), (640, 360)):
        one(h, c, size)
    one(h, c, (390, 844), tap=True)
    return c
