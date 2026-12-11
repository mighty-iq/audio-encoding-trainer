"""Store v3 in the browser (1.2; CONTRACTS-v1.2 §0, §2.4; brief shell12 acceptance): the save the 1.1.0 release wrote
for a simulated player (tests/unit/core-save110.json, made by tests/e2e/make_save110.py) opens in this build without
loss (profile 2, learner, log and trials 3, surprises off, nothing rewritten on load) and plays on; then two tabs of
one browser change the new fields at once and settle by the store's rules (the later mode choice, opt-outs stick)."""
import json
from harness import ROOT, Checks, new_tab, file_url, wait_ready, close_sheets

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
    c.eq(v[:4], [2, 3, 3, 3], '1.1.0 save: profile 2, learner, log and trials 3')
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
    # two tabs of the same browser (shared localStorage): the new fields merge by their rules
    other = pg.context.new_page()
    other.goto(file_url())
    wait_ready(other, 30000)
    close_sheets(other)
    # the race: the second tab changes the profile while its writes wait (store.hold, as during a sound), the first tab
    # writes meanwhile; the waiting tab merges the event, then its own write on release (js/core/store.js)
    other.evaluate("() => { ES.core.store.hold(); ES.core.store.update('profile', (r) => { const sp = r.settings.surprise; sp.kinds.horn = false; sp.mode = 'soft'; sp.at = 5; r.settings.changes.walk = false; }); }")
    pg.evaluate("() => ES.core.store.update('profile', (r) => { Object.assign(r.settings.surprise, { mode: 'full', at: Date.now() + 1000 }); })")
    other.wait_for_timeout(400)
    other.evaluate("() => ES.core.store.release()")
    pg.wait_for_timeout(400)
    a = pg.evaluate("ES.core.store.get('profile').settings")
    b = other.evaluate("ES.core.store.get('profile').settings")
    stored = pg.evaluate("JSON.parse(localStorage.getItem('earshot.v1.profile')).rec.settings")
    c.eq((stored['surprise']['mode'], stored['surprise']['kinds']['horn'], stored['changes']['walk']), ('full', False, False),
         'two tabs: the later mode choice, a kind and a scene change switched off in the waiting tab')
    c.eq((a['surprise']['mode'], a['surprise']['kinds']['horn']), ('full', False), 'two tabs: the first tab is told')
    c.eq((b['surprise']['mode'], b['surprise']['kinds']['horn']), ('full', False), 'two tabs: the second tab holds the merge')
    mine, oth = tab.split()
    c.ok(not mine, 'no page errors from shell files', mine[:3])
    for who, text in oth:
        c.warn(f'error from {who}: {text}')
    pg.context.close()
    return c
