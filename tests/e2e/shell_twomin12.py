"""1.2 M7 (fixT12; FRESH-12 M10, M11; FRESH-12b H1, M1, M2): the two-minute start and the surprises opt-in, for a
careful reader.
- Two-minute start, measured with FRESH-12b's model: a fresh profile; the welcome's "Start listening" → the Crowd
  how-to (no stop on Home, M1) → the set's first trial, answered right; a phone (390×844, touch, mobile, scale 2) and a
  desktop (1366×768). Before each action the reader has read every word of newly visible text (text nodes inside
  the viewport, not covered by an overlay, not visually hidden; a line counts again when it left the screen for more
  than 1 s) at 230 words a minute; reading overlaps the app's own sound; no motor or decision time; the clock starts
  when the page is opened. The first scored answer must come within 1:50.
- The tutorial gives time to read before each sound (FRESH-12 M10): no sound starts within 1.4 s of its step.
- The surprises opt-in on its default path (FRESH-12 M11): about 250 words (all visible text, labels included, at
  most 300; the prose without labels at most 250), so a careful reader is through in well under five minutes, and a
  briefing of at most 70 words (under 20 s). Needs data/ and audio/."""
import re
import time

from harness import Checks, new_tab, file_url, wait_ready, preset

WPM, LIMIT = 230, 110.0
DAY = time.strftime('%a %b %d %Y')
TUT = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}
# FRESH-12b's reader: every 100 ms, each text node inside the viewport, not covered and not hidden, is counted when it
# is new, changed, or back after more than 1 s off screen
READER = r"""(() => {
  if (window.__rd) return;
  const R = window.__rd = { chunks: [], seen: new WeakMap(), lead: [] };
  const words = (t) => (t.match(/[A-Za-z0-9’'%.:-]+/g) || []).filter((x) => /[A-Za-z0-9]/.test(x)).length;
  function hidden(el) {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return true;
      if (s.clipPath === 'inset(50%)' || (s.position === 'absolute' && /rect\(0(px)?,? 0/.test(s.clip || ''))) return true;
    }
    return false;
  }
  function scan() {
    if (!document.body) return;
    const now = Date.now(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.textContent; if (!t || !t.trim()) continue;
      const el = n.parentElement; if (!el || el.closest('script,style')) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      let pt = null;
      for (const r of rg.getClientRects()) {
        if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
        pt = [(Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2, (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2]; break;
      }
      if (!pt || hidden(el)) continue;
      const top = document.elementFromPoint(pt[0], pt[1]);
      if (top && !(top === el || el.contains(top) || top.contains(el))) continue;
      const rec = R.seen.get(n);
      if (!rec || rec.text !== t || now - rec.last > 1000) R.chunks.push({ t: now, w: words(t), s: t.trim().slice(0, 50) });
      R.seen.set(n, { text: t, last: now });
    }
  }
  setInterval(scan, 100);
  // the tutorial's reading lead, in the page: from a trial body's arrival to its sound's start (state "listen")
  const L = window.__leads = [];
  const watch = () => new MutationObserver((ms) => {
    const now = Date.now();
    for (const m of ms) {
      if (m.type === 'childList') m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return;
        const b = n.matches('.trial-body') ? n : n.querySelector('.trial-body'); if (b && !b.__t0) b.__t0 = now; });
      else if (m.target.classList && m.target.classList.contains('trial-body') && m.target.getAttribute('data-state') === 'listen' && m.target.__t0 && !m.target.__lead) {
        m.target.__lead = now - m.target.__t0;
        L.push({ ms: m.target.__lead, count: (document.querySelector('.tut-count') || {}).textContent || '' });
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
  if (document.documentElement) watch(); else document.addEventListener('readystatechange', watch, { once: true });
})();"""


def two_minutes(h, c, kind):
    tag = 'phone' if kind == 'phone' else 'desktop'
    if kind == 'phone':
        ctx = h.browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    else:
        ctx = h.browser.new_context(viewport={'width': 1366, 'height': 768})
    ctx.add_init_script(READER)
    tab = new_tab(h.browser, context=ctx)
    pg = tab.page
    marks, t0 = [], time.time() * 1000

    def reader_done():
        ch = pg.evaluate('() => window.__rd ? window.__rd.chunks : []')
        r = t0
        for x in ch:
            r = max(r, x['t']) + x['w'] / WPM * 60000
        return r, ch

    def act(ready_js, sel, name):
        """Wait until the app allows the action and every word seen so far is read, then act (no motor time)."""
        while True:
            ok = pg.evaluate(ready_js)
            rd, ch = reader_done()
            now = time.time() * 1000
            if ok and now >= rd and now - (ch[-1]['t'] if ch else 0) > 150:
                break
            pg.wait_for_timeout(int(max(50, min(400, rd - now))))
        loc = pg.locator(sel).first
        if kind == 'phone':
            loc.tap()
        else:
            loc.click()
        marks.append(f'{name} {time.time() - t0 / 1000:.1f}s/{sum(x["w"] for x in ch)}w')

    def keys_of():
        return pg.evaluate("() => ES.ui.trialView.current.trial.question.slots.map(s => ({ answer: String(s.answer), options: s.options.map(o => String(o && typeof o === 'object' ? (o.id ?? o.value) : o)) }))")

    def answer(name):
        for si, x in enumerate(keys_of()):
            act("() => document.querySelector('.trial-body').dataset.state === 'answer'",
                f'.answer-slot[data-slot="{si}"] .key[data-opt="{x["options"].index(x["answer"])}"]', f'{name} answer {si + 1}')

    pg.goto(file_url(), timeout=120000)
    act("() => !!document.querySelector('.sheet-chimera .btn-primary')", '.sheet-chimera .btn-primary', 'welcome')
    pg.wait_for_function("() => ES.core.router.current().name !== 'home' || !document.querySelector('.sheet')", timeout=20000)
    c.eq(pg.evaluate("ES.core.router.current().name"), 'tutorial', f'{tag}: "Start listening" opens the first set’s how-to, with no stop on Home (FRESH-12b M1)')
    for _ in range(30):
        pg.wait_for_function("() => ES.core.router.current().name !== 'tutorial' || document.querySelector('.tut-card, .tut-caption')", timeout=60000)
        st = pg.evaluate("() => { const k = document.querySelector('.tut-card, .tut-caption'); return { route: ES.core.router.current().name, step: k ? k.dataset.step : null, count: (document.querySelector('.tut-count') || {}).textContent || '' }; }")
        if st['route'] != 'tutorial':
            break
        cnt = st["count"]
        if st['step'] in ('caption', 'end'):
            act("() => { const b = document.querySelector('.tut-card [data-continue]'); return !!b && !b.disabled; }", '.tut-card [data-continue]', f'{cnt} {st["step"]}')
        else:
            # FRESH-12 M10: the sound waits until the step could be read (no sound in its first 1.4 s)
            pg.wait_for_function("() => { const b = document.querySelector('.trial-body'); return !!b && ['listen', 'answer', 'example', 'feedback'].indexOf(b.dataset.state) >= 0; }", timeout=60000)
            if st['step'] == 'demo':
                act("() => { const b = document.querySelector('.trial-body'); return !!b && b.dataset.state === 'example' && !b.hasAttribute('data-playing'); }", '.trial-actions [data-next]', f'{cnt} example')
            else:
                pg.wait_for_function("() => document.querySelector('.trial-body').dataset.state === 'answer'", timeout=60000)
                answer(cnt)
                act("() => { const b = document.querySelector('.trial-body'); return !!b && b.dataset.state === 'feedback' && !!document.querySelector('.trial-actions [data-next]'); }", '.trial-actions [data-next]', f'{cnt} feedback')
        pg.wait_for_function("(p) => ((document.querySelector('.tut-count') || {}).textContent || '') !== p || ES.core.router.current().name !== 'tutorial'", arg=cnt, timeout=60000)
    pg.wait_for_function("() => ES.core.router.current().name === 'play' && document.querySelector('.trial-body') && document.querySelector('.trial-body').dataset.state === 'answer'", timeout=90000)
    answer('trial 1')
    total = time.time() - t0 / 1000
    pg.wait_for_function("() => document.querySelector('.trial-body').dataset.state === 'feedback'", timeout=20000)
    right = pg.evaluate("() => { const r = ES.ui.session.currentSet().results; return !!(r.length && r[r.length - 1].correct); }")
    rd, ch = reader_done()
    leads = [(x['count'], x['ms']) for x in pg.evaluate('() => window.__leads || []') if x['count']]
    c.ok(right, f'{tag}: the first trial of the set is answered and scored right')
    c.ok(total <= LIMIT, f'{tag}: a careful reader (every word on every screen) answers the first scored Crowd trial within 1:50 ({total:.0f} s, {sum(x["w"] for x in ch)} words)', ' · '.join(marks))
    c.ok(len(leads) >= 4 and min(x[1] for x in leads) >= 1400, f'{tag}: no tutorial sound starts before its step could be read (1.4 s, measured in the page)', leads)
    print(f'    two-minute start, {tag}: {total:.1f} s, {sum(x["w"] for x in ch)} words · ' + ' · '.join(marks) + f' · leads {leads}', flush=True)
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')
    ctx.close()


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
