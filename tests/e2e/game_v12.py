"""Game layer 1.2 in a real browser (PLAN-v1.2 C4, C5, E1, E2; brief docs/dev/briefs/v1.2/game12.md): the Wild Night,
pressure run and Storm screens at 390×844 and 640×360 (and 1280×800 for the review), each on a fresh profile and on a
long-term profile with surprises on; the Wild Night card in the night palette with its share box and the Chimera
invitation; the pressure run's pickers, today's counted run and its verdict; the Storm entry and its mode switch; the
Home cards (Wild Night, Composure) and Progress's composure section; no horizontal scroll, no counter of days in a
row anywhere, no errors from js/game. Records are made through the page's own game API (no real player data).
With real data and audio, one Wild Night stop and one pressure run are played through the shell's session: the
night's trials as the engine planned them (learn:false, nothing in the learner moves), the stop recorded in the store's
`wild` record; the pressure run's trials carrying surprises after the first two, its verdict in the `pressure`
record, surprises weathered and the news after the set.
Screenshots go to tests/out/game/v12_*.png.
Run: tools/with-browser.sh python3 tests/e2e/game_all.py --held v12
"""
import re
import time

from harness import OUT, new_tab, preset, close_sheets, wait_state, answer_current
from game_common import build_page, game_errors, longterm_records

SHOTS = OUT / 'game'
BAD = re.compile(r'in a row|streak|consecutive|days running|don.t break', re.I)
VIEWS = (((390, 844), 'light'), ((640, 360), 'dark'), ((1280, 800), 'light'))

SURPRISES_ON = """() => { const day = new Date(Date.now() - 20 * 864e5).toDateString();
  ES.core.store.update('profile', (p) => { p.settings = p.settings || {}; p.settings.surprise = Object.assign({}, p.settings.surprise || {}, { mode: 'soft', at: Date.now(), unlocked: { crowd: day, far: day } }); }); }"""
# a played Wild Night this week (the night's own stops, through the game's record API), and composure data
WILD_PLAYED = """() => { const W = ES.game.wild, wk = W.weekKey(), rt = W.route(wk), t = Date.now();
  rt.stops.forEach((s, k) => W.recordStop({ week: wk, stop: k, ex: s.ex, label: s.label, code: rt.code, stops: rt.stops.length,
    results: Array.from({ length: s.n }, (x, i) => ({ correct: (i * 7 + k) % 5 !== 0 })), events: 2 + k, c: 3, tn: 4, now: t - 3600e3 + k }));
  return W.result(wk); }"""
COMPOSURE = """() => { const C = ES.game.composure, t = Date.now();
  const row = (n, acc) => ({ ev: ['horn', 'siren'], c: Math.round(n * acc), n, e: n * 0.77, v: n * 0.77 * 0.23, rc: Math.round(2 * n * 0.72), m: 2 * n, pe: 2 * n * 0.72, pv: 2 * n * 0.72 * 0.28, ok: 1 });
  ES.game.core.update((r) => { for (let i = 0; i < 5; i++) C.onSet(r, { now: t - (20 - i) * 864e5, day: 'd' + i, rows: [row(30, 0.62)] }); });
  return C.summary(ES.game.core.rec(), ES.game.pressure.rec()); }"""
PRESSURE_RUNS = """() => { const P = ES.game.pressure, t = Date.now();
  P.onSet({ ex: 'crowd', ev: { pressure: { target: 0.6, counted: true, got: 5, n: 10, share: 0.5, hit: false } } }, { now: t - 2 * 864e5, id: 'r1' });
  P.onSet({ ex: 'crowd', ev: { pressure: { target: 0.6, counted: true, got: 8, n: 10, share: 0.8, hit: true } } }, { now: t - 60e3, id: 'r2' });
  return P.status(); }"""


def shot(page, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SHOTS / (name + '.png')), full_page=True)


def boot(p, base):
    p.goto(base + '/' + build_page())
    p.wait_for_function("() => window.ES && ES.app && ES.app.booted", timeout=20000)
    close_sheets(p)


def open_screen(p, name, params=None):
    p.evaluate('([n, q]) => ES.core.router.go(n, q || {})', [name, params])
    p.wait_for_selector('[data-screen="%s"]' % name, timeout=8000)
    p.wait_for_timeout(200)


def checks(c, p, what):
    ov = p.evaluate("() => document.documentElement.scrollWidth - innerWidth")
    c.ok(ov <= 1, '%s: no horizontal scroll (%s px)' % (what, ov))
    txt = p.evaluate("() => document.body.innerText")
    hit = BAD.search(txt)
    c.ok(not hit, '%s: no counter of days in a row' % what, hit.group(0) if hit else '')
    small = p.evaluate("""() => [...document.querySelectorAll('main button, main a.btn, main [data-go].btn')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5)
      .map(b => (b.textContent || '').trim().slice(0, 30))""")
    c.ok(not small, '%s: buttons are at least 44 px tall' % what, small)


def fresh(c, browser, base):
    for vp, scheme in VIEWS[:2]:
        tag = '%dx%d' % vp
        tab = new_tab(browser, viewport=vp, scheme=scheme)
        p = tab.page
        boot(p, base)
        open_screen(p, 'wild')
        c.eq(p.locator('[data-wild-closed]').count(), 1, 'fresh %s: Wild Night is closed until the first week is over' % tag)
        c.ok('opens after your first week' in p.locator('[data-wild-closed]').inner_text(), 'fresh %s: it says when it opens' % tag)
        c.eq(p.locator('[data-wild-play]').count(), 0, 'fresh %s: no play button yet' % tag)
        checks(c, p, 'fresh wild ' + tag)
        shot(p, 'v12_wild_fresh_' + tag)
        open_screen(p, 'pressure')
        c.eq(p.locator('[data-pressure-closed="off"]').count(), 1, 'fresh %s: pressure runs closed while surprises are off' % tag)
        c.eq(p.locator('[data-pressure-start]').count(), 0, 'fresh %s: no start button' % tag)
        checks(c, p, 'fresh pressure ' + tag)
        shot(p, 'v12_pressure_fresh_' + tag)
        open_screen(p, 'storm')
        c.ok(p.locator('[data-storm-when]').inner_text().startswith('Right when the normal sets feel settled and you want everything at once'),
             'fresh %s: Storm says in one line when it is the right mode' % tag)
        c.eq(p.locator('[data-storm-ready="0"]').count(), 1, 'fresh %s: no exercise is ready for Storm yet' % tag)
        c.eq(p.locator('[data-storm-none]').count(), 1, 'fresh %s: and it says what happens meanwhile' % tag)
        checks(c, p, 'fresh storm ' + tag)
        shot(p, 'v12_storm_fresh_' + tag)
        open_screen(p, 'home')
        c.eq(p.locator('[data-game-wild]').count(), 0, 'fresh %s: no Wild Night card before the first week' % tag)
        c.eq(p.locator('[data-game-comp]').count(), 0, 'fresh %s: no Composure card with surprises off and none weathered' % tag)
        mine, other = game_errors(tab)
        c.ok(not mine, 'fresh %s: no errors from js/game' % tag, mine)
        for o in other:
            c.warn('other owner error: ' + o)
        p.context.close()


def longterm(c, browser, base):
    recs = longterm_records()
    for vp, scheme in VIEWS:
        tag = '%dx%d' % vp
        tab = new_tab(browser, viewport=vp, scheme=scheme, init=preset(recs))
        p = tab.page
        boot(p, base)
        p.evaluate(SURPRISES_ON)
        # ---- Wild Night
        open_screen(p, 'wild')
        n_stops = p.locator('.g-wild-route .g-stop').count()
        c.ok(n_stops >= 2, '%s: Wild Night lists this week’s stops (%d)' % (tag, n_stops))
        c.eq(p.locator('[data-wild-play]').count(), 1, '%s: a play button' % tag)
        sup = p.evaluate("() => !!(ES.ui.session && ES.ui.session.supports && ES.ui.session.supports.flow)")
        c.eq(p.locator('[data-wild-play]').is_disabled(), not sup, '%s: play works once the shell passes the engine’s flow options (supports.flow %s)' % (tag, sup))
        c.eq(p.locator('[data-wild-surprises="soft"]').count(), 1, '%s: the night says the surprises it holds follow your choice' % tag)
        code = p.evaluate("() => ES.game.wild.route().code")
        c.ok(code and code in p.locator('.g-wild').inner_text(), '%s: the night code is shown (%s)' % (tag, code))
        res = p.evaluate(WILD_PLAYED)
        c.ok(res['complete'], '%s: a full run makes the week’s card' % tag)
        open_screen(p, 'wild', {'after': True})
        c.eq(p.locator('[data-wild-card]').count(), 1, '%s: the card' % tag)
        c.eq(p.locator('[data-wild-card] [data-score]').get_attribute('data-score'), '%d/%d' % (res['right'], res['n']), '%s: the score' % tag)
        p.wait_for_function("() => { const i = document.querySelector('[data-wild-share] img'); return i && i.naturalWidth > 0; }", timeout=8000)
        px = p.evaluate("""() => { const i = document.querySelector('[data-wild-share] img'), c = document.createElement('canvas'); c.width = 4; c.height = 4;
          const x = c.getContext('2d'); x.drawImage(i, 0, 0, 4, 4); const d = x.getImageData(1, 1, 1, 1).data; return [d[0], d[1], d[2]]; }""")
        c.ok(sum(px) < 150, '%s: the card is drawn in the night palette (%s)' % (tag, px))
        link = p.locator('[data-wild-chimera] a')
        c.eq(link.get_attribute('href'), 'https://discord.gg/chmr', '%s: the Chimera invitation links the server' % tag)
        c.eq(link.get_attribute('target'), '_blank', '%s: in a new tab' % tag)
        txt = p.evaluate("() => ES.game.wild.shareText(ES.game.wild.result(), { nickname: '' })")
        c.ok('https://discord.gg/chmr' in txt and not re.search(r'Mozilla|Chrome|Linux|en-US|\d{3,4}\s*[x×]\s*\d{3,4}', txt), '%s: the card text carries no device facts' % tag, txt)
        checks(c, p, 'wild ' + tag)
        shot(p, 'v12_wild_card_' + tag)
        # ---- pressure run
        open_screen(p, 'pressure')
        c.eq(p.locator('[data-pressure-closed]').count(), 0, '%s: pressure runs open with surprises on and a family open' % tag)
        c.eq(p.locator('[data-pressure-today="open"]').count(), 1, '%s: today’s counted run is open' % tag)
        c.eq(p.locator('[data-pressure-target]').count(), 3, '%s: three targets to pick from' % tag)
        c.eq(p.locator('[data-pressure-target][aria-pressed="true"]').count(), 1, '%s: one target picked for you' % tag)
        exs = p.locator('[data-pressure-ex]').count()
        if exs:
            p.locator('[data-pressure-ex]').last.click()
            c.eq(p.locator('[data-pressure-ex][aria-pressed="true"]').count(), 1, '%s: the exercise tapped is the one pressed' % tag)
        p.locator('[data-pressure-target]').first.click()
        c.eq(p.locator('[data-pressure-target]').first.get_attribute('aria-pressed'), 'true', '%s: the target tapped is the one pressed' % tag)
        c.eq(p.locator('[data-pressure-start="counted"]').count(), 1, '%s: a start button for the counted run' % tag)
        checks(c, p, 'pressure ' + tag)
        shot(p, 'v12_pressure_open_' + tag)
        st = p.evaluate(PRESSURE_RUNS)
        c.ok(not st['open'] and st['passes'] == 1 and st['runs'] == 2, '%s: runs recorded (%s)' % (tag, {k: st[k] for k in ('open', 'runs', 'passes')}))
        open_screen(p, 'pressure', {'after': True})
        c.eq(p.locator('[data-pressure-verdict="pass"]').count(), 1, '%s: the verdict of the last run' % tag)
        c.eq(p.locator('[data-pressure-today="done"]').count(), 1, '%s: today’s counted run is done' % tag)
        c.eq(p.locator('[data-pressure-start="practice"]').count(), 1, '%s: a practice run is offered, and says it does not count' % tag)
        c.ok('Counted runs in all: 2 · passed: 1.' in p.locator('[data-pressure-totals]').inner_text(), '%s: totals only' % tag)
        checks(c, p, 'pressure done ' + tag)
        shot(p, 'v12_pressure_done_' + tag)
        # ---- Storm
        open_screen(p, 'storm')
        c.ok(p.locator('[data-storm-ex]').count() >= 4, '%s: Storm lists the exercises it changes' % tag)
        c.eq(p.locator('[data-storm-on]').count(), 1, '%s: "Make Storm my mode"' % tag)
        has_storm = p.evaluate("() => (ES.core.storeSchema.SCHEMAS.profile.desc.fields.settings.fields.mode.vals || []).includes('storm')")
        checks(c, p, 'storm ' + tag)
        shot(p, 'v12_storm_' + tag)
        if has_storm:
            p.click('[data-storm-on]')
            p.wait_for_selector('[data-storm-off]', timeout=4000)
            c.eq(p.evaluate("() => ES.core.store.get('profile').settings.mode"), 'storm', '%s: Storm is the mode' % tag)
            c.eq(p.locator('[data-storm-mode="storm"]').count(), 1, '%s: the page says so' % tag)
            p.click('[data-storm-off]')
            p.wait_for_selector('[data-storm-on]', timeout=4000)
            c.eq(p.evaluate("() => ES.core.store.get('profile').settings.mode"), 'edge', '%s: back to the mode it replaced' % tag)
        else:
            c.warn('the profile schema has no mode "storm" yet (shell12): the Storm switch is not stored')
        # ---- Home and Progress
        summ = p.evaluate(COMPOSURE)
        c.ok(summ['ev'] >= 10, '%s: surprises weathered (%d)' % (tag, summ['ev']))
        open_screen(p, 'home')
        c.eq(p.locator('[data-game-wild]').count(), 1, '%s: the Wild Night card on Home' % tag)
        c.eq(p.locator('[data-game-comp]').count(), 1, '%s: the Composure card on Home' % tag)
        c.ok(str(summ['ev']) in p.locator('[data-comp-totals]').inner_text(), '%s: the Composure card shows the total weathered' % tag)
        checks(c, p, 'home ' + tag)
        shot(p, 'v12_home_' + tag)
        open_screen(p, 'progress')
        p.evaluate("() => document.querySelectorAll('details.g-fold').forEach(d => { d.open = true; })")
        p.wait_for_timeout(120)
        c.eq(p.locator('[data-progress-comp]').count(), 1, '%s: Progress has a Composure section' % tag)
        c.eq(p.locator('[data-comp-ev="%d"]' % summ['ev']).count(), 1, '%s: with surprises weathered' % tag)
        c.eq(p.locator('[data-comp-marks]').count(), 1, '%s: and composure marks (%s)' % (tag, len(summ['marks'])))
        p.evaluate("() => document.querySelector('[data-progress-comp]').scrollIntoView()")
        checks(c, p, 'progress ' + tag)
        p.screenshot(path=str(SHOTS / ('v12_progress_comp_' + tag + '.png')))
        mine, other = game_errors(tab)
        c.ok(not mine, '%s: no errors from js/game' % tag, mine)
        for o in other:
            c.warn('other owner error: ' + o)
        p.context.close()


PROFILE = {'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': {'crowd': True, 'far': True, 'strange': True, 'repair': True, 'echo': True, 'seek': True, 'voices': True,
                                                                 'conversation': True}}}


def learner_state(p):
    """What a set that teaches would move: thresholds, trial count, bests, stages and levels, the surprise ladders and
    scene records (other parts of the app may stamp a seed, an arm or an empty day list on the learner meanwhile)."""
    return p.evaluate("""() => { const L = ES.engine.learner; L.sync && L.sync(); const s = L.state, o = {};
      ['n', 'dials', 'best', 'stage', 'sched', 'lvl', 'live', 'mast', 'ev', 'scn', 'evb', 'path', 'edge', 'cond', 'fmt', 'items'].forEach((k) => { o[k] = s[k]; });
      return JSON.stringify(o); }""")


def play_set(p, n, right, probe):
    seen = []
    for i in range(n):
        wait_state(p, 'answer', 45000)
        seen.append(p.evaluate(probe))
        answer_current(p, right(i))
        wait_state(p, 'feedback', 15000)
        p.click('[data-next]')
    return seen


def real(c, browser, base):
    tab = new_tab(browser, viewport=(390, 844), real=True, touch=True, init=preset(PROFILE))
    p = tab.page
    boot(p, base)
    if not p.evaluate('() => ES.ui.session.realAvailable()'):
        c.warn('game_v12: no real data or audio here; real sessions skipped')
        p.context.close()
        return
    # Wild Night opens after a first exercise's measuring week
    p.evaluate("() => ES.game.core.update((r) => { r.start.crowd = { at: Date.now() - 10 * 864e5, last: Date.now(), done: Date.now() - 3 * 864e5 }; })")
    rt = p.evaluate('() => ES.game.wild.route()')
    first = rt['stops'][0]
    if first['ex'] not in ('crowd', 'far'):
        c.warn('game_v12: this week\'s first Wild Night stop is %s; the scripted answers cover Crowd and Far only, stop skipped' % first['ex'])
    else:
        before = learner_state(p)
        open_screen(p, 'wild')
        p.click('[data-wild-play]')
        p.wait_for_function("() => ES.core.router.current() && ES.core.router.current().name === 'play'", timeout=20000)
        seen = play_set(p, first['n'], lambda i: i % 4 != 3, "() => { const t = ES.ui.trialView.current.trial; return { w: t.meta.wild === true, l: t.setting && t.setting.learn, title: ES.ui.session.currentSet().plan.title }; }")
        c.ok(all(x['w'] for x in seen), 'Wild Night through the shell: every trial is a night trial (meta.wild)', seen[:2])
        c.ok(seen[0]['title'].startswith('Wild Night · '), 'Wild Night: the trial bar names the night and the stop (%s)' % seen[0]['title'])
        p.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=20000)
        c.eq(learner_state(p), before, 'Wild Night: nothing in the learner moves')
        c.ok(p.locator('[data-game-news] li.k-wild').count() == 1, 'Wild Night: the news names the stop')
        w = p.evaluate("() => { const r = ES.core.store.get('wild'), wk = ES.game.wild.weekKey(); return r.weeks[wk]; }")
        c.ok(w and w['stops'].get('0') and len(w['stops']['0']['marks']) == first['n'], 'Wild Night: the stop is recorded in the store’s wild record', w)
        shot(p, 'v12_session_wild_results_390')
        p.click('[data-end-session]')
        p.wait_for_function("() => ES.core.router.current().name === 'wild'", timeout=10000)
        c.eq(p.locator('[data-wild-card]').count(), 1, 'Wild Night: back on its page with the night so far')
        c.ok('Continue' in p.locator('[data-wild-play]').inner_text(), 'Wild Night: the other stops wait (Continue)')
    # a pressure run with surprises on (Soft) and Crowd's family open
    p.evaluate(SURPRISES_ON.replace("mode: 'soft', at: Date.now(),", "mode: 'soft', at: Date.now(), sampleAt: Date.now(), briefedAt: Date.now(),"))
    open_screen(p, 'pressure')
    c.eq(p.locator('[data-pressure-today="open"]').count(), 1, 'pressure (real): today’s counted run is open')
    ex = p.evaluate("() => ES.game.pressure.status().suggest")
    if p.locator('[data-pressure-ex="crowd"]').count():
        p.click('[data-pressure-ex="crowd"]')
        ex = 'crowd'
    if ex not in ('crowd', 'far'):
        c.warn('game_v12: pressure run on %s is not scripted here; skipped' % ex)
    else:
        ev0 = p.evaluate("() => ES.game.composure.summary(ES.game.core.rec()).ev")
        p.evaluate("() => { window.__g12 = { td: [], news: null }; ES.hooks.on('trial:done', (x) => { const m = x.trial && x.trial.meta; window.__g12.td.push({ ev: m && m.ev ? m.ev.list.length : 0, aside: !!(x.result && x.result.aside), id: x.trial && x.trial.id }); }); }")
        p.click('[data-pressure-start="counted"]')
        p.wait_for_function("() => ES.core.router.current() && ES.core.router.current().name === 'play'", timeout=20000)
        n = p.evaluate('() => ES.ui.session.currentSet().n')
        seen = play_set(p, n, lambda i: i % 3 != 2, "() => { const t = ES.ui.trialView.current.trial; return { ev: !!(t.meta.ev && t.meta.ev.list && t.meta.ev.list.length), k: t.meta.ev ? t.meta.ev.list.map(e => e.kind) : [] }; }")
        evs = [x['ev'] for x in seen]
        c.ok(not evs[0] and not evs[1], 'pressure (real): the first two trials have no surprise', evs)
        # every trial after the first two is planned with a surprise; one whose timing rules cannot be met (R18 §8.4: not in
        # the first 0.5 s, 1.5 s of speech after it) plays without one (events.js plan)
        c.ok(sum(evs[2:]) >= 0.6 * (len(evs) - 2), 'pressure (real): the trials after them carry surprises (%d of %d)' % (sum(evs[2:]), len(evs) - 2))
        p.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=20000)
        news = p.locator('[data-game-news]').inner_text() if p.locator('[data-game-news]').count() else ''
        c.ok('Pressure run' in news, 'pressure (real): the news gives the verdict', news[:300])
        c.ok('weathered' in news, 'pressure (real): and the surprises weathered', news[:300])
        runs = p.evaluate("() => ES.core.store.get('pressure').runs")
        c.ok(len(runs) == 1 and runs[0]['ex'] == ex and runs[0]['n'] > 0, 'pressure (real): the run is recorded with its words', runs)
        ev1 = p.evaluate("() => ES.game.composure.summary(ES.game.core.rec()).ev")
        td = p.evaluate("() => window.__g12.td")
        played = sum(x['ev'] for x in td if not x['aside'])
        c.eq(ev1 - ev0, played, 'pressure (real): every surprise of an answered trial counts as weathered (%d → %d; trials %s)' % (ev0, ev1, td))
        m = re.search(r'(\d+) surprises? weathered in this set; (\d+) in all', news)
        c.ok(m and int(m.group(1)) == played and int(m.group(2)) == ev1, 'pressure (real): the news counts the same surprises (%s)' % (m.group(0) if m else news[:200]))
        shot(p, 'v12_session_pressure_results_390')
        p.click('[data-next-set]')
        p.wait_for_function("() => ES.core.router.current().name === 'pressure'", timeout=10000)
        c.eq(p.locator('[data-pressure-verdict]').count(), 1, 'pressure (real): its page shows the verdict')
        c.eq(p.locator('[data-pressure-today="done"]').count() + (0 if runs[0]['counted'] else 1), 1, 'pressure (real): a counted run closes today’s attempt')
        shot(p, 'v12_session_pressure_after_390')
    mine, other = game_errors(tab)
    c.ok(not mine, 'v12 real sessions: no errors from js/game', mine)
    for o in other:
        c.warn('other owner error: ' + o)
    p.context.close()


def run(c, browser, base):
    t0 = time.time()
    fresh(c, browser, base)
    longterm(c, browser, base)
    real(c, browser, base)
    c.ok(time.time() - t0 < 900, 'v12 suite within fifteen minutes')
