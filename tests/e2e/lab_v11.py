#!/usr/bin/env python3
"""Browser checks for the Lab's 1.1 parts (CONTRACTS-v1.1 §10, PLAN-v1.1 E1–E5), run by lab_e2e.py (its SUITES list
takes SUITES from here). Real app scripts and the real probe data, synthetic sounds (lab_common.ALIAS).
- open: Open sentences end to end with typed answers through the real field and Done; each sentence once (E5);
  response times and the device code saved (E3); the typed stage fits 360x640, and 360x360 (a phone keyboard open).
- space: without headphones the card says so and the report offers the headphone check; with headphones the check-in
  runs end to end, the name shows before the sound and does not change while it plays, four answer columns.
- side: the Lab and the diary side by side on the overview and the diary screen, at 360 px without sideways scroll.
- speed: the report's answer-speed section uses only runs made on this device.
- pool: the pooled export carries training rows by the engine's column names, devices as d1 …, no raw user agent.
- packs (1.1 D1): the probe sounds in a pack not loaded yet: a failed load offers Try again and Back to the Lab, "Loading
  sounds…" while it comes, the run starts once it is in; a pack the intro loaded shows no card.
MIT licence."""
import json
import time

import lab_common as C

DAY = 864e5


def run_open(p, checks, shot, right=True, keyboard=False):
    """Drive Open sentences from its intro to the result panel by typing into the real field."""
    p.locator('[data-lab-start]').click()
    n = 0
    for _ in range(40):
        p.wait_for_function("() => { const s = ES.lab.runner.state(); return !s || ['answer', 'done', 'error'].includes(s.state); }", timeout=60000)
        st = p.evaluate("() => { const s = ES.lab.runner.state(); return s && { state: s.state, i: s.trial && s.trial.i, text: s.trial && s.trial.meta.text, kind: s.trial && s.trial.ui.kind }; }")
        if not st or st['state'] == 'done':
            return n
        if st['state'] == 'error':
            raise AssertionError('runner error')
        if n == 0:
            m = p.evaluate("""() => { const t = document.querySelector('[data-lab-typed]'), d = document.querySelector('[data-lab-done]');
              const a = t.getBoundingClientRect(), b = d.getBoundingClientRect(), se = document.scrollingElement;
              return { focus: document.activeElement === t, tb: Math.round(a.bottom), db: Math.round(b.bottom), ih: innerHeight, sh: se.scrollHeight, sw: se.scrollWidth, iw: innerWidth,
                ac: t.getAttribute('autocorrect'), sc: t.getAttribute('spellcheck'), fs: getComputedStyle(t).fontSize }; }""")
            checks.ok(m['db'] <= m['ih'] and m['tb'] <= m['ih'] and m['sw'] <= m['iw'] + 1, 'the field and Done are on screen (%dx%d)' % (m['iw'], m['ih']), json.dumps(m))
            checks.ok(m['focus'] and m['ac'] == 'off' and m['sc'] == 'false' and m['fs'] == '16px', 'the field takes the focus, no autocorrect or spellcheck, 16 px text', json.dumps(m))
            shot(p, 'v11-open-typed-%dx%d' % (m['iw'], m['ih']))
        words = st['text'] if (right and st['i'] % 3) else ' '.join(st['text'].split()[:2])
        p.locator('[data-lab-typed]').fill(words)
        p.locator('[data-lab-done]').click()
        n += 1
        p.wait_for_function('(i) => { const s = ES.lab.runner.state(); return !s || s.state === "done" || !s.trial || s.trial.i !== i; }', arg=st['i'], timeout=60000)
    raise AssertionError('Open sentences did not finish')


def t_open(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    for size, label in ((C.SIZES['phone-s'], '360x640'), ((360, 360), 'keyboard')):
        t = tab(browser, base, rel, viewport=size, records={'log': C.session_log(1)})
        p = t.page
        C.go(p, 'report', {'probe': 'open'})
        p.locator('[data-lab-run-now="open"]').click()
        p.wait_for_selector('[data-lab-start]')
        intro = p.inner_text('.lab-panel')
        checks.ok('first of two practice runs' in intro and 'New sentences for you: 68' in intro, 'Open sentences intro: the first of two practice runs, 68 new sentences (%s)' % label, intro[:300])
        try:
            n = run_open(p, checks, shot)
        except Exception as e:  # noqa: BLE001
            checks.ok(False, 'Open sentences runs end to end (%s)' % label, repr(e)[:300]); shot(p, 'fail-v11-open'); p.context.close(); continue
        txt = p.inner_text('.lab-panel')
        checks.ok(n == 10 and 'saved' in txt.lower() and 'give or take' in txt, 'Open sentences: 10 typed trials, result saved (%s)' % label, txt[:200])
        run = p.evaluate("() => ES.core.store.get('lab').runs.find(r => r.probe === 'open')")
        checks.ok(run and run['proc'] == 'open-1' and len(run['items']) == 10 and len(set(run['items'])) == 10 and run['practice'], 'ten sentences kept as heard, practice run (%s)' % label)
        checks.ok(run and str(run.get('dev', '')).startswith('d') and all(isinstance(r[5], (int, float)) and r[5] >= 0 for r in run['trials']), 'E3: device code and a response time on every row (%s)' % label)
        if label == '360x640':
            p.locator('[data-lab-back]').click()
            C.go(p, 'report', {'probe': 'open'})
            p.locator('[data-lab-run-now="open"]').click()
            p.wait_for_selector('[data-lab-start]')
            intro2 = p.inner_text('.lab-panel')
            checks.ok('second of two practice runs' in intro2 and 'New sentences for you: 58' in intro2, 'second run: the second of two practice runs, 58 left', intro2[:300])
            run_open(p, checks, shot)
            items = p.evaluate("() => ES.core.store.get('lab').runs.filter(r => r.probe === 'open').flatMap(r => r.items)")
            checks.eq(len(items), len(set(items)), 'E5: no sentence twice across runs')
            C.go(p, 'report', {'probe': 'open'})
            rep = p.inner_text('[data-lab-report=open]')
            checks.ok('two practice runs and one measured run' in rep and 'New sentences left for you: 48' in rep, 'report: E5 baseline words and sentences left', rep[:600])
        p.context.close()


def t_space(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    t = tab(browser, base, rel, viewport=C.SIZES['phone'], records={'log': C.session_log(1)})
    p = t.page
    C.go(p, 'lab')
    chip = p.locator('[data-lab-card=space] [data-lab-needs]')
    checks.ok(chip.count() == 1 and chip.inner_text() == 'headphones', 'Space card says it needs headphones')
    C.go(p, 'report', {'probe': 'space'})
    checks.ok(p.locator('[data-lab-run-now=space]').count() == 0 and p.locator('[data-lab-report=space] [data-lab-hpcheck]').count() == 1, 'report offers the headphone check, not a run')
    p.context.close()
    prof = {'v': 1, 'settings': {'headphones': True, 'hpCheck': {'at': int(time.time() * 1000), 'result': 'pass', 'score': '6/6', 'ver': 'ap-1'}}}
    t = tab(browser, base, rel, viewport=C.SIZES['phone-s'], records={'log': C.session_log(1), 'profile': prof})
    p = t.page
    C.go(p, 'report', {'probe': 'space'})
    p.locator('[data-lab-run-now="space"]').click()
    p.wait_for_selector('[data-lab-start]')
    p.locator('[data-lab-start]').click()
    # the name is on screen before the sound starts and stays the same while it plays
    p.wait_for_selector('[data-lab-cue]', timeout=20000)
    before = p.evaluate("() => ({ name: document.querySelector('[data-lab-cue] strong').textContent, state: ES.lab.runner.state().state, lead: document.querySelector('[data-lab-cue]').textContent })")
    p.wait_for_function("() => ['listen', 'answer'].includes(ES.lab.runner.state().state)", timeout=20000)
    during = p.inner_text('[data-lab-cue] strong')
    name = p.evaluate('() => ES.lab.runner.state().trial.ui.cue')
    checks.ok(before['state'] == 'cue' and before['name'] == during == name and before['lead'].startswith('Listen for'), 'the name shows before the sound and stays: ' + json.dumps(before))
    p.wait_for_function("() => ES.lab.runner.state().state === 'answer'", timeout=20000)
    checks.eq(p.locator('.lab-mcol').count(), 4, 'four answer columns (the name is given)')
    shot(p, 'v11-space-360')
    m = p.evaluate("() => { const se = document.scrollingElement, b = document.querySelector('[data-lab-done]').getBoundingClientRect(); return { sh: se.scrollHeight, ih: innerHeight, b: b.bottom }; }")
    checks.ok(m['sh'] <= m['ih'] + 1 and m['b'] <= m['ih'], 'Space trial fits 360x640', json.dumps(m))
    try:
        n = C.run_open_probe(p, right_every=4, started=True)
    except Exception as e:  # noqa: BLE001
        checks.ok(False, 'Space runs end to end', repr(e)[:300]); shot(p, 'fail-v11-space'); p.context.close(); return
    run = p.evaluate("() => ES.core.store.get('lab').runs.find(r => r.probe === 'space')")
    checks.ok(n == 28 and run and run['proc'] == 'space-1' and isinstance(run['extra'].get('co'), (int, float)) and isinstance(run['extra'].get('sep'), (int, float)),
              'Space: 28 trials, both set-ups measured, saved (%d)' % n)
    checks.ok(run and run.get('spatial') in ('hrtf', 'ild'), 'the head model used is saved: %s' % (run or {}).get('spatial'))
    checks.ok(run and abs(run['est']['m'] - (run['extra']['co'] - run['extra']['sep'])) < 0.02, 'result = together minus apart')
    p.context.close()


def t_side(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    now = int(time.time() * 1000)
    runs = [{'id': 'm%d' % i, 'probe': 'matrix', 'proc': 'matrix-1', 'at': now - (30 - 7 * i) * int(DAY), 'practice': i < 2, 'kind': 'baseline' if i < 4 else 'weekly',
             'est': {'m': -6 - 0.2 * i, 's': 0.5}, 'n': 20, 'unit': 'dB'} for i in range(5)]
    diary = {'v': 1, 'entries': [{'week': 'w%d' % i, 'at': now - (21 - 7 * i) * int(DAY), 'items': [{'id': 'loud', 'v': 2 + (i % 2)}, {'id': 'far', 'v': 3}, {'id': 'memory', 'v': 4}]} for i in range(3)], 'events': []}
    for scheme in ('light', 'dark'):
        t = tab(browser, base, rel, viewport=C.SIZES['phone-s'], scheme=scheme, records={'log': C.session_log(1), 'lab': {'v': 1, 'runs': runs}, 'diary': diary})
        p = t.page
        C.go(p, 'lab')
        p.wait_for_selector('[data-lab-side]')
        halves = p.evaluate("() => [...document.querySelectorAll('[data-lab-half]')].map(e => e.getAttribute('data-lab-half'))")
        checks.eq(halves, ['matrix', 'diary'], 'the Lab and the diary side by side (%s)' % scheme)
        txt = p.inner_text('[data-lab-side]')
        checks.ok('never added together' in txt and 'Oberfeld' in txt, 'says why they stay apart (%s)' % scheme, txt[:300])
        wide = p.evaluate('() => document.scrollingElement.scrollWidth <= innerWidth + 1')
        checks.ok(wide, 'no sideways scroll with the pair at 360 px (%s)' % scheme)
        p.locator('[data-lab-side]').scroll_into_view_if_needed()
        shot(p, 'v11-side-%s' % scheme)
        C.go(p, 'diary')
        checks.ok(p.locator('[data-lab-screen=diary] [data-lab-side]').count() == 1, 'the diary screen shows the pair too (%s)' % scheme)
        p.context.close()


def t_speed(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    t = tab(browser, base, rel, viewport=C.SIZES['phone'], records={'log': C.session_log(1)})
    p = t.page
    dev = p.evaluate('() => ES.lab.ledger.device()')
    now = int(time.time() * 1000)

    def mk(i, d, device, rt, practice=False):
        return {'id': 'r%d' % i, 'probe': 'matrix', 'proc': 'matrix-1', 'at': now - d * int(DAY), 'end': now - d * int(DAY) + 180000, 'practice': practice,
                'kind': 'weekly', 'est': {'m': -6.5, 's': 0.5}, 'n': 20, 'unit': 'dB', 'dev': device,
                'trials': [[k, -6.5, 5, 5, 0, rt + 10 * k, rt + 3000, 1000 + k] for k in range(6)]}
    runs = [mk(0, 30, dev, 2300, True), mk(1, 29, dev, 2200, True), mk(2, 28, dev, 2000), mk(3, 27, dev, 1950), mk(4, 20, 'dother000', 800), mk(5, 13, dev, 1800), mk(6, 6, dev, 1650), mk(7, 1, dev, 1500)]
    p.evaluate('(runs) => { ES.core.store.update("lab", r => { r.runs = runs; }); }', runs)
    C.go(p, 'report', {'probe': 'matrix'})
    sec = p.locator('[data-lab-speed=matrix]')
    checks.ok(sec.count() == 1, 'the answer-speed section shows')
    txt = (sec.inner_text() if sec.count() else '').replace('\xa0', ' ')
    checks.ok('1.5 s' in txt and '2 s' in txt and 'faster' in txt and '1 run on other devices left out' in txt and 'beside the score' in txt, 'answer speed: this device only, beside the score', txt[:500])
    shot(p, 'v11-speed')
    pool = p.evaluate('() => ES.lab.exporter.pooled({}).text')
    checks.ok('"dev": "d1"' in pool and dev not in pool and 'dother000' not in pool and 'Mozilla' not in pool and 'HeadlessChrome' not in pool, 'pool: devices as d1, d2; no codes, no user agent')
    o = json.loads(pool)
    checks.ok(isinstance(o.get('trialCols'), list) and o['probes'][0].get('rt', {}).get('n') == 6, 'pool: RT medians per run')
    checks.ok(o.get('procedures', {}).get('open') == 'open-1' and o['procedures'].get('space') == 'space-1', 'pool: the new procedures named')
    p.context.close()


LAZY = """() => { const c = ES.data.manifest.clips; let n = 0;
  window.__lazyLab = ES.packs.labfx;
  Object.keys(c).forEach((id) => { if (c[id].pack === 'labfx') { c[id].pack = 'lazylab'; n++; } });
  ES.data.packs.lazylab = { stage: 'lab', file: 'audio/pack-lazylab.js', fileBytes: 1500000, clips: n, exercises: ['lab'] };
  return { n, missing: ES.ui.packGate.missing('lab') }; }"""
PACK_JS = 'window.ES.packs.lazylab = window.__lazyLab;'


def t_packs(browser, base, rel, ctx):
    """1.1 D1: the probe sounds move to a pack that is not loaded (as on Pages); a failed load offers Try again and
    Back to the Lab, the card says "Loading sounds…" while the pack comes, and the run starts once it is in; the intro
    starts the load, so a pack that arrives before Start shows no card; nothing is missing in the fixture world."""
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    mode, held = {'v': 'fail'}, []

    def handler(route):
        if mode['v'] == 'hold':
            held.append(route)
        elif mode['v'] == 'fail':
            route.fulfill(status=404, body='not here')
        else:
            route.fulfill(status=200, content_type='application/javascript', body=PACK_JS)

    t = tab(browser, base, rel, viewport=C.SIZES['phone-s'], records={'log': C.session_log(1)})
    p = t.page
    checks.eq(p.evaluate("() => ES.ui.packGate.missing('lab')"), [], 'packs: nothing missing when the probe sounds are in (no card)')
    p.route('**/audio/pack-lazylab.js', handler)
    lz = p.evaluate(LAZY)
    checks.ok(lz['n'] > 50 and lz['missing'] == ['lazylab'], 'packs: the probe sounds sit in a pack not loaded yet', json.dumps(lz)[:200])
    C.go(p, 'report', {'probe': 'matrix'})
    p.locator('[data-lab-run-now="matrix"]').click()
    p.wait_for_selector('[data-lab-start]')
    p.locator('[data-lab-start]').click()
    p.wait_for_selector('[data-pack-gate="failed"]', timeout=20000)
    fail = p.evaluate("""() => ({ text: document.querySelector('[data-pack-gate]').textContent, state: ES.lab.runner.state().state,
      retry: !!document.querySelector('[data-gate-retry]'), back: (document.querySelector('[data-gate-skip]') || {}).textContent || '', plays: window.__labPlays || 0 })""")
    checks.ok('could not be loaded' in fail['text'] and fail['retry'] and fail['back'] == 'Back to the Lab' and fail['state'] == 'packs' and fail['plays'] == 0,
              'packs: a failed load says so, offers Try again and Back to the Lab, and no sound plays', json.dumps(fail))
    shot(p, 'v11-packs-failed-360')
    mode['v'] = 'hold'
    p.locator('[data-gate-retry]').click()
    p.wait_for_selector('[data-pack-gate="loading"]', timeout=10000)
    for _ in range(50):
        if held:
            break
        p.wait_for_timeout(100)
    load = p.evaluate("() => ({ text: document.querySelector('[data-pack-gate]').textContent, state: ES.lab.runner.state().state, plays: window.__labPlays || 0 })")
    checks.ok('Loading sounds' in load['text'] and 'Sounds for the Lab' in load['text'] and '1.5 MB' in load['text'] and load['state'] == 'packs' and load['plays'] == 0 and held,
              'packs: "Loading sounds…" with the size while the pack comes; the run waits', json.dumps(load))
    shot(p, 'v11-packs-loading-360')
    mode['v'] = 'ok'
    for r in held:
        r.fulfill(status=200, content_type='application/javascript', body=PACK_JS)
    try:
        C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && ['listen', 'answer'].includes(s.state); }", timeout=30000)
        started = p.evaluate("() => ({ state: ES.lab.runner.state().state, gate: !!document.querySelector('[data-pack-gate]'), pack: !!ES.packs.lazylab })")
    except Exception as e:  # noqa: BLE001
        started = {'error': repr(e)[:200]}
    checks.ok(started.get('pack') and not started.get('gate') and started.get('state') in ('listen', 'answer'), 'packs: once the pack is in, the card goes and the run plays its first sound', json.dumps(started))
    p.context.close()
    # Back to the Lab after a failure; and a pack the intro loaded before Start shows no card at all
    for case in ('back', 'early'):
        mode['v'] = 'fail' if case == 'back' else 'ok'
        t = tab(browser, base, rel, viewport=C.SIZES['phone'], records={'log': C.session_log(1)})
        p = t.page
        p.route('**/audio/pack-lazylab.js', handler)
        p.evaluate(LAZY)
        C.go(p, 'report', {'probe': 'digits'})
        p.locator('[data-lab-run-now="digits"]').click()
        p.wait_for_selector('[data-lab-start]')
        if case == 'back':
            p.locator('[data-lab-start]').click()
            p.wait_for_selector('[data-gate-skip]', timeout=20000)
            p.locator('[data-gate-skip]').click()
            p.wait_for_timeout(300)
            where = p.evaluate("() => ({ hash: location.hash, runner: ES.lab.runner.state(), inSet: !!ES.ui.inSet })")
            checks.ok(where['hash'].startswith('#lab') and where['runner'] is None and not where['inSet'], 'packs: Back to the Lab leaves the check-in unsaved', json.dumps(where))
        else:
            C.wait_for(p, '() => !!ES.packs.lazylab', timeout=20000)
            p.evaluate("() => { window.__gateSeen = false; new MutationObserver(() => { if (document.querySelector('[data-pack-gate]')) window.__gateSeen = true; }).observe(document.body, { childList: true, subtree: true }); }")
            p.locator('[data-lab-start]').click()
            C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && ['listen', 'answer'].includes(s.state); }", timeout=30000)
            checks.ok(not p.evaluate('() => window.__gateSeen'), 'packs: the intro loaded the pack before Start, so no card shows')
        p.context.close()


SUITES = [('v11-open', t_open), ('v11-space', t_space), ('v11-side', t_side), ('v11-speed', t_speed), ('v11-packs', t_packs)]
