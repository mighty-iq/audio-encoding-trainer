"""Store v3 in the browser (1.2; CONTRACTS-v1.2 §0, §2.4; brief shell12 acceptance): the save the 1.1.0 release wrote
for a simulated player (tests/unit/core-save110.json, made by tests/e2e/make_save110.py) opens in this build without
loss (since 1.3: profile 3, learner, log and trials 4, surprises off, nothing rewritten on load) and plays on; then two tabs of
one browser change the new fields at the same moment, three times, and both end with every change (js/core/store.js:
two tabs writing at once; the rules: tests/unit/core.tabs.test.mjs)."""
import json
from harness import ROOT, Checks, new_tab, file_url, wait_ready, close_sheets, http_server

SAVE = json.loads((ROOT / 'tests' / 'unit' / 'core-save110.json').read_text())['storage']


def seed_script():
    js = ''.join(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in SAVE.items())
    # once per browser context (the second tab must not seed again): a flag outside Earshot's own keys
    return "try { if (!localStorage.getItem('test.seeded110')) { localStorage.clear(); " + js + " localStorage.setItem('test.seeded110', '1'); } } catch (e) {}"


def run(h):
    c = Checks('store12')
    tab = new_tab(h.browser, viewport=(390, 844), real=True, init=seed_script())
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    st = pg.evaluate("ES.core.store.status()")
    c.ok(st['saved'] and not st['readOnly'] and not st['newerVersion'], '1.1.0 save: opens writable', st)
    v = pg.evaluate("['profile', 'learner', 'log', 'trials', 'game'].map(k => ES.core.store.get(k).v)")
    c.eq(v[:4], [3, 4, 4, 4], '1.1.0 save: profile 3, learner, log and trials 4 (store v4)')
    raw = pg.evaluate("(keys) => keys.map(k => localStorage.getItem(k))", list(SAVE.keys()))
    c.ok(raw == list(SAVE.values()), '1.1.0 save: nothing rewritten on load')
    p = pg.evaluate("ES.core.store.get('profile')")
    old = json.loads(SAVE['earshot.v1.profile'])['rec']
    c.eq(p['nickname'], old['nickname'], '1.1.0 save: the nickname kept')
    c.eq(p['settings'].get('answerTap'), True, '1.1.0 save: a 1.1 setting kept')
    c.eq(p['settings']['surprise']['mode'], 'off', '1.1.0 save: surprises off')
    lg = pg.evaluate("ES.core.store.get('log').sessions.map(s => s.id)")
    c.eq(lg, [s['id'] for s in json.loads(SAVE['earshot.v1.log'])['rec']['sessions']], '1.1.0 save: every session kept')
    c.ok(pg.locator('[data-start]').is_visible(), '1.1.0 save: Home works')
    mine, oth = tab.split()
    c.ok(not mine, 'no page errors from shell files (1.1.0 save)', mine[:3])
    for who, text in oth:
        c.warn(f'error from {who}: {text}')
    pg.context.close()
    with http_server() as base:
        two_tabs(h, c, base + '/index.html')
    return c


def two_tabs(h, c, url):
    """Two tabs of one browser write at once. Each tab reads its own copy of localStorage and gets the other tab's
    write a moment later, so the second write often starts from the record before the first (the case that lost the
    first tab's change before 1.2). Both changes must stay, and both tabs and the stored copy must end alike. The
    rules, both delivery orders and random interleavings: tests/unit/core.tabs.test.mjs. Served over http like Pages:
    two file:// tabs of headless Chromium often get separate storage, which tests nothing."""
    tab = new_tab(h.browser, viewport=(390, 844), real=True, init=seed_script())
    pg = tab.page
    pg.goto(url)
    wait_ready(pg, 30000)
    close_sheets(pg)
    other = pg.context.new_page()
    other.goto(url)
    wait_ready(other, 30000)
    close_sheets(other)
    # do the two tabs share one localStorage at all? (if not, nothing ever crosses, which says nothing about the store)
    token = pg.evaluate("() => { const v = String(Math.random()); localStorage.setItem('test.share', v); return v; }")
    try:
        other.wait_for_function("(v) => localStorage.getItem('test.share') === v", arg=token, timeout=8000)
        shared = True
    except Exception:
        shared = False
    if not shared:
        c.warn('two tabs: in this browser run the second tab got its own localStorage (a probe key never reached it); the two-tab checks are skipped')
    stale = 0
    for turn in range(3 if shared else 0):
        for t in (pg, other):
            t.evaluate("() => ES.core.store.flush()")
        mode = ['full', 'soft', 'full'][turn]
        kind = ['horn', 'siren', 'alarm'][turn]
        ch = ['walk', 'join', 'swell'][turn]
        pg.evaluate("(m) => ES.core.store.update('profile', (r) => { Object.assign(r.settings.surprise, { mode: m, at: Date.now() }); })", mode)
        other.evaluate("([k, c]) => ES.core.store.update('profile', (r) => { r.settings.surprise.kinds[k] = false; r.settings.changes[c] = false; })", [kind, ch])
        # did the second write start from the record before the first? (its parent is not the first tab's write)
        stale += other.evaluate("(id) => { const e = JSON.parse(localStorage.getItem('earshot.v1.profile')); return e.by === ES.core.store.tab && e.pv[0] !== id ? 1 : 0; }",
                                pg.evaluate("() => { const e = JSON.parse(localStorage.getItem('earshot.v1.profile')); return e.rev + ':' + e.by; }"))
        want = "([m, k, c]) => { const ok = (s) => s.surprise.mode === m && s.surprise.kinds[k] === false && s.changes[c] === false; return ok(ES.core.store.get('profile').settings) && ok(JSON.parse(localStorage.getItem('earshot.v1.profile')).rec.settings); }"
        for t in (pg, other):
            try:
                t.wait_for_function(want, arg=[mode, kind, ch], timeout=5000)
            except Exception:
                pass
        a = pg.evaluate("ES.core.store.get('profile').settings")
        b = other.evaluate("ES.core.store.get('profile').settings")
        sa = pg.evaluate("JSON.parse(localStorage.getItem('earshot.v1.profile')).rec.settings")
        sb = other.evaluate("JSON.parse(localStorage.getItem('earshot.v1.profile')).rec.settings")
        got = [(x['surprise']['mode'], x['surprise']['kinds'][kind], x['changes'][ch]) for x in (sa, sb, a, b)]
        c.eq(got, [(mode, False, False)] * 4, f'two tabs, turn {turn + 1}: both changes in both tabs and in each tab\'s stored copy')
    if shared:
        c.ok(True, f'two tabs: the second write started from the record before the first in {stale} of 3 turns (the race this guards)')
        end_a = pg.evaluate("ES.core.store.get('profile').settings.surprise.kinds")
        c.eq(sorted(k for k, v in end_a.items() if not v), ['alarm', 'horn', 'siren'], 'two tabs: every opt-out of the three turns kept')
    mine, oth = tab.split()
    c.ok(not mine, 'no page errors from shell files (two tabs)', mine[:3])
    for who, text in oth:
        c.warn(f'error from {who}: {text}')
    pg.context.close()
