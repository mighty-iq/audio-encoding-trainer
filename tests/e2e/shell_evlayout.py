"""1.2 M7 (fixT12; RV12-play H4): an event trial's answer and feedback screens at 360×640, 390×844 and 640×360 (touch)
and 1366×768 (desktop), light and dark. Every visible text block, key and button of the trial body is measured: none
may overlap another (the words never run under the keys), every control sits inside the window, Next is on screen
in the feedback, and the timeline, its caption and the tension tap are there. A miss and a right answer, with the
player's call sign called (Full, rung 4) and the tension tap asked on every event trial. Needs data/ and audio/."""
import time

from harness import Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, preset, wait_open, shot

DAY = time.strftime('%a %b %d %Y')
TUT = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}
PROFILE = {'v': 2, 'welcomeSeen': 1, 'tutorials': TUT, 'settings': {'volumeSet': 1, 'waitNext': True,
           'surprise': {'mode': 'full', 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': 'daisy', 'unlocked': {'crowd': DAY, 'far': DAY}}}}
SETUP = """() => {
  const P = ES.engine.events.P; P.TENSE = 1; P.NOTICE = 1;
  const r4 = { r: 4, since: Date.now(), d: '', at: Date.now(), n: 0, h: [], last: [], k: {} };
  ES.core.store.update('learner', (r) => { r.ev = Object.assign({}, r.ev, { crowd: r4 }); });
  const lr = ES.engine.learner; if (lr && lr.state) { lr.state.ev = Object.assign({}, lr.state.ev, { crowd: JSON.parse(JSON.stringify(r4)) }); }
  ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: 8 }] }; };
  ES.ui.session.start();
}"""
FORCE = """() => { const s = ES.ui.session.currentSet(); if (!s || !s.sc || !s.sc.set.ev) return false;
  for (let i = s.results.length + 1; i < s.n; i++) s.sc.set.ev.at[i] = 1; return true; }"""
EV_NOW = "() => { const t = ES.ui.trialView.current && ES.ui.trialView.current.trial; return !!(t && t.meta && t.meta.ev && t.meta.ev.list && t.meta.ev.list.length); }"
MEASURE = """() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } return true; };
  const body = document.querySelector('.trial-body'); if (!body) return null;
  const sel = '.trial-cond, .trial-cond-note, .trial-prime, .trial-prompt, .trial-status, .fb-head, .fb-text, .fb-words, .fb-aside, .ev-track, .ev-cap, .ev-tip, .ev-notice, '
    + '.answer-label, .key, .answer-tip, .typed-line, .trial-after p, .trial-after button, .ev-tense-q, .trial-actions .btn, .trial-field svg';
  const els = Array.from(body.querySelectorAll(sel)).filter(vis).filter((e) => (e.textContent || '').trim() || e.tagName === 'svg' || e.classList.contains('ev-track'));
  const nm = (e) => { const c = (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || e.tagName; return String(c).split(' ')[0] + '"' + (e.textContent || '').trim().slice(0, 16) + '"'; };
  const R = els.map((e) => e.getBoundingClientRect()), bad = [];
  // the pinned actions row may cover words scrolled under it (the body scrolls); everything else may never overlap
  const pinned = (e) => !!e.closest('.trial-actions');
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
    if ((pinned(a) !== pinned(b)) && body.scrollHeight > body.clientHeight + 1) continue;
    const ov = Math.min(R[i].bottom, R[j].bottom) - Math.max(R[i].top, R[j].top), oh = Math.min(R[i].right, R[j].right) - Math.max(R[i].left, R[j].left);
    if (ov > 1.5 && oh > 1.5) bad.push(nm(a) + ' x ' + nm(b) + ' ' + Math.round(ov) + 'px');
  }
  const off = Array.from(body.querySelectorAll('button')).filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map(nm);
  const nx = document.querySelector('[data-next]'), nr = nx && vis(nx) ? nx.getBoundingClientRect() : null;
  const se = document.scrollingElement;
  return { state: body.getAttribute('data-state'), bad, off, next: nr ? nr.top >= 0 && nr.bottom <= innerHeight + 1 : null, keysTop: (() => { const k = body.querySelector('.answer-box'); return k ? Math.round(k.getBoundingClientRect().top) : null; })(),
    bodyScroll: body.scrollHeight - body.clientHeight, winScroll: se.scrollHeight - innerHeight, strip: !!body.querySelector('[data-ev-strip]'), cap: (body.querySelector('[data-ev-cap]') || {}).textContent || '',
    tense: !!body.querySelector('[data-ev-tense]'), ctlsOutside: Array.from(body.querySelectorAll('button')).filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 && !body.contains(e.closest('.trial-actions')); }).length };
}"""


def measure_all(pg, c, sizes, name, h_shot):
    for (w, hh) in sizes:
        pg.set_viewport_size({'width': w, 'height': hh})
        for scheme in ('light', 'dark'):
            pg.emulate_media(color_scheme=scheme)
            pg.wait_for_timeout(120)
            m = pg.evaluate(MEASURE)
            tag = f'{w}x{hh} {scheme} {name}'
            c.ok(m and not m['bad'], f'{tag}: no two text blocks, keys or buttons overlap', (m or {}).get('bad', [])[:4])
            c.ok(m and not m['off'], f'{tag}: no control past the window\'s sides', (m or {}).get('off'))
            c.eq(m and m['winScroll'], 0, f'{tag}: the page itself never scrolls')
            if m and m['state'] == 'feedback':
                c.ok(m['next'], f'{tag}: Next on screen', m)
                c.ok(m['strip'] and any(x in m['cap'] for x in ('During', 'After', 'Clear')), f'{tag}: the timeline and its caption', m['cap'])
                c.ok(m['tense'], f'{tag}: the tension tap is there')
            elif m:
                c.ok(m['bodyScroll'] <= 2, f'{tag}: the answer state needs no scrolling', m['bodyScroll'])
            if h_shot:
                shot(pg, f'evlayout-{w}x{hh}-{scheme}-{name}')


def run_ctx(h, c, sizes, touch):
    tab = new_tab(h.browser, viewport=sizes[0], real=True, touch=touch, init=preset({'profile': PROFILE}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate(SETUP)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=20000)
    wait_state(pg, 'answer', 90000)
    c.ok(pg.evaluate(FORCE), f'{sizes[0]}: the set has a surprise plan')
    seen = 0
    for k in range(6):
        if k:
            wait_state(pg, ['answer', 'error'], 90000)
        ev = pg.evaluate(EV_NOW)
        if ev:
            measure_all(pg, c, sizes, f'answer {seen}', True)
        right = seen == 1 or not ev
        wait_open(pg)
        slots = pg.evaluate("""() => ES.ui.trialView.current.trial.question.slots.map(s => ({ answer: String(s.answer), options: s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)) }))""")
        pg.set_viewport_size({'width': sizes[0][0], 'height': sizes[0][1]})
        for si, s in enumerate(slots):
            idx = s['options'].index(s['answer']) if right else next(i for i, o in enumerate(s['options']) if o != s['answer'])
            pg.locator(f'.answer-slot[data-slot="{si}"] .key[data-opt="{idx}"]').click()
        wait_state(pg, 'feedback', 15000)
        pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=40000)
        if ev:
            measure_all(pg, c, sizes, f'feedback {seen} ' + ('right' if right else 'miss'), True)
            seen += 1
        pg.set_viewport_size({'width': sizes[0][0], 'height': sizes[0][1]})
        if seen >= 2:
            break
        pg.click('[data-next]')
    c.ok(seen >= 2, f'{sizes[0]}: two event trials measured', seen)
    mine, other = tab.split()
    c.ok(not mine, f'{sizes[0]}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{sizes[0]}: error from {who}: {text}')
    pg.context.close()


def run(h):
    c = Checks('shell_evlayout')
    run_ctx(h, c, [(360, 640), (390, 844), (640, 360)], True)
    run_ctx(h, c, [(1366, 768)], False)
    return c
