"""1.2 surprises, the shell's screens (PLAN-v1.2 B7; CONTRACTS-v1.2 §2.4; brief docs/dev/briefs/v1.2/shell12.md task 2).
On a phone (390×844) and a small landscape screen (640×360): the one-time Home card once a family is unlocked, the
opt-in end to end (what it is with the plain who-should-leave-it-off line, the sample with Turn it down and Stop, the
briefing, Off / Soft / Full with Soft suggested, a switch per kind, your call sign, the summary), what it stores, the
Settings row, the settings view; then a real Crowd set: the stop control between trials (never while a sound plays)
ends surprises for the rest of the session and is logged as a safety signal. Accessibility on every new screen: focus
on the step's heading, roles and names, no horizontal overflow, no animation. Needs data/ and audio/ (real trials)."""
from harness import Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, shot, preset

DAY = 'Thu Dec 10 2026'
TUTORIALS = {k: True for k in ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'seek', 'conversation', 'missions', 'demo']}


def profile(extra=None):
    p = {'v': 2, 'welcomeSeen': 1, 'tutorials': TUTORIALS, 'settings': {'volumeSet': 1, 'surprise': {'mode': 'off', 'unlocked': {'crowd': DAY}}}}
    if extra:
        p['settings']['surprise'].update(extra)
    return p


A11Y = """() => {
  const root = document.querySelector('[data-surprise-screen]') || document;
  const bad = [];
  root.querySelectorAll('button, [role=radio], input, select, a').forEach((el) => {
    const name = (el.getAttribute('aria-label') || el.textContent || '').trim() || (el.closest('label') ? el.closest('label').textContent.trim() : '');
    if (!name && el.tagName !== 'SELECT') bad.push(el.outerHTML.slice(0, 80));
    if (el.tagName === 'SELECT' && !el.getAttribute('aria-label')) bad.push('select without a label');
  });
  const anim = Array.from(root.querySelectorAll('*')).filter((el) => { const s = getComputedStyle(el); return s.animationName !== 'none' && s.animationDuration !== '0s'; }).length;
  const se = document.scrollingElement;
  return { bad, anim, over: se.scrollWidth - innerWidth, focus: document.activeElement ? document.activeElement.tagName : null,
    step: (document.querySelector('[data-surprise-screen]') || {}).dataset ? document.querySelector('[data-surprise-screen]').dataset.surpriseScreen : null };
}"""


def check_step(pg, c, label, step):
    pg.wait_for_function("(s) => { const r = document.querySelector('[data-surprise-screen]'); return r && r.dataset.surpriseScreen === s; }", arg=step, timeout=5000)
    a = pg.evaluate(A11Y)
    c.eq(a['step'], step, f'{label}: step {step} on screen')
    c.ok(not a['bad'], f'{label} {step}: every control has a name', a['bad'][:3])
    c.ok(a['over'] <= 1, f'{label} {step}: no horizontal overflow', a['over'])
    c.eq(a['anim'], 0, f'{label} {step}: nothing animates')
    if step != 'settings':
        c.eq(a['focus'], 'H1', f'{label} {step}: focus on the step heading')
    shot(pg, f'surprise-{step}-{label}')


def optin(h, c, size):
    label = f'{size[0]}x{size[1]}'
    tab = new_tab(h.browser, viewport=size, real=True, touch=True, init=preset({'profile': profile()}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    card = pg.locator('[data-surprise-card="crowd"]')
    c.ok(card.count() == 1, f'{label}: Home shows the one-time card once Crowd is unlocked')
    if card.count():
        c.ok('Off until you choose' in card.inner_text(), f'{label}: the card says surprises stay off until chosen')
        shot(pg, f'surprise-home-card-{label}')
        pg.click('[data-surprise-open]')
    else:
        pg.evaluate("ES.core.router.go('surprises')")
    check_step(pg, c, label, 'what')
    txt = pg.inner_text('[data-surprise-screen]')
    c.ok('air-raid' in txt and 'scream' in txt, f'{label}: says what is never played', txt[:120])
    c.ok(pg.locator('[data-surprise-who]').is_visible() and 'hyperacusis' in pg.inner_text('[data-surprise-who]'), f'{label}: the plain who-should-leave-it-off line')
    c.eq(pg.locator('[data-surprise-screen] input[type=text], [data-surprise-screen] textarea').count(), 0, f'{label}: no health questions (no text fields)')
    c.eq(pg.evaluate("ES.ui.surprise.mode()"), 'off', f'{label}: nothing changes before the mode step')
    pg.click('[data-surprise-next]')
    check_step(pg, c, label, 'sample')
    for sel in ('[data-sample-play]', '[data-sample-soft]', '[data-sample-stop]'):
        c.ok(pg.locator(sel).is_visible(), f'{label}: {sel} right there on the sample step')
    pg.click('[data-sample-play]')
    pg.wait_for_function("() => !/Set your volume/.test(document.querySelector('[data-sample-status]').textContent)", timeout=5000)
    pg.click('[data-sample-stop]')
    pg.wait_for_timeout(200)
    st = pg.inner_text('[data-sample-status]')
    c.ok(st.startswith('Stopped') or 'training sounds' in st or 'loudest' in st, f'{label}: Stop ends the sample', st)
    pg.click('[data-sample-soft]')
    pg.wait_for_function("() => /Soft|training sounds|could not|No sound/.test(document.querySelector('[data-sample-status]').textContent)", timeout=20000)
    pg.wait_for_timeout(300)
    pg.click('[data-surprise-next]')
    check_step(pg, c, label, 'brief')
    # (M7 fix round: fixT12's opt-in in four steps, db6bd73: what, sample, brief, set; the briefing in four lines)
    c.eq(pg.locator('.surprise-brief dt').count(), 4, f'{label}: the briefing has its four lines')
    bt = pg.inner_text('.surprise-brief')
    c.ok('jolt' in bt and 'pitch' in bt and 'Stop surprises' in bt and 'Pause' in bt, f'{label}: jolt, the cue (pitch and timbre) and how to stop, Pause too', bt[:100])
    pg.click('[data-brief-ok]')
    check_step(pg, c, label, 'set')
    pg.click('[data-set-change="mode"]')
    c.eq(pg.get_attribute('[data-mode="soft"]', 'aria-checked'), 'true', f'{label}: Soft suggested first')
    c.eq(pg.locator('[data-set-row="mode"] [role=radiogroup] [role=radio]').count(), 3, f'{label}: Off, Soft, Full as a radio group')
    pg.click('[data-mode="full"]')
    c.eq(pg.get_attribute('[data-mode="full"]', 'aria-checked'), 'true', f'{label}: Full can be picked')
    pg.focus('[data-mode="full"]')
    pg.keyboard.press('ArrowDown')
    c.eq(pg.get_attribute('[data-mode="off"]', 'aria-checked'), 'true', f'{label}: arrows move the choice')
    pg.click('[data-mode="full"]')
    pg.click('[data-set-change="kinds"]')
    c.eq(pg.locator('[data-surprise-screen] input[role=switch]:checked').count(), 8, f'{label}: a switch per kind, all on')
    pg.click('label:has([data-setting="kind-impact"])')
    pg.click('[data-set-change="call"]')
    c.ok(pg.locator('[data-call]').count() >= 8, f'{label}: call signs to pick from (at Full)', pg.locator('[data-call]').count())
    pg.click('[data-call="daisy"]')
    c.ok('Daisy' in pg.inner_text('[data-call-note]'), f'{label}: the pick is confirmed in words')
    pg.click('[data-mode="soft"]')
    c.ok(pg.locator('[data-set-row="call"]').is_hidden(), f'{label}: the call sign row is for Full only')
    pg.click('[data-surprise-finish]')
    check_step(pg, c, label, 'done')
    c.ok('Surprises: Soft' in pg.inner_text('h1'), f'{label}: the summary names the mode')
    c.ok('Crowd' in pg.inner_text('[data-where]'), f'{label}: where they start', pg.inner_text('[data-where]'))
    s = pg.evaluate("ES.core.store.get('profile').settings.surprise")
    c.eq((s['mode'], s['kinds']['impact'], s['kinds']['horn'], s['myCall']), ('soft', False, True, 'daisy'), f'{label}: stored as chosen')
    c.ok(s['at'] > 0 and s['briefedAt'] > 0, f'{label}: the change and the briefing are stamped')
    c.ok(pg.evaluate("!!ES.core.store.get('profile').cards['surprise:crowd']"), f'{label}: the Home card is marked seen')
    pg.click('[data-surprise-done]')
    pg.wait_for_function("() => ES.core.router.current().name === 'home'", timeout=5000)
    c.eq(pg.locator('[data-surprise-card]').count(), 0, f'{label}: the card does not come back')
    pg.evaluate("ES.core.router.go('settings')")
    pg.wait_for_timeout(200)
    summ = pg.inner_text('[data-surprise-summary]')
    c.ok('Soft · 7 of 8 kinds · call sign Daisy' in summ, f'{label}: Settings sums it up', summ)
    shot(pg, f'surprise-settings-row-{label}')
    pg.click('[data-open-surprises]')
    check_step(pg, c, label, 'settings')
    c.eq(pg.locator('[data-surprise-screen] input[role=switch]').count(), 11, f'{label}: 8 kind switches and 3 scene-change switches')
    pg.click('.seg-btn[data-value="off"]')
    pg.wait_for_timeout(150)
    s2 = pg.evaluate("ES.core.store.get('profile').settings.surprise")
    c.ok(s2['mode'] == 'off' and s2['at'] >= s['at'], f'{label}: Off in the settings turns them off, stamped', s2['mode'])
    pg.click('label:has([data-setting="change-walk"])')
    c.eq(pg.evaluate("ES.core.store.get('profile').settings.changes.walk"), False, f'{label}: a scene change can be opted out of')
    mine, other = tab.split()
    c.ok(not mine, f'{label}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{label}: error from {who}: {text}')
    pg.context.close()


INVIEW = """(sel) => Array.from(document.querySelectorAll(sel)).every((el) => { const r = el.getBoundingClientRect();
  return r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })"""


def stop_control(h, c, size=(390, 844)):
    """A real Crowd set with surprises on: the stop control shows between trials only, ends them for the session."""
    tag = f'{size[0]}x{size[1]}'
    tab = new_tab(h.browser, viewport=size, real=True, touch=True,
                  init=preset({'profile': profile({'mode': 'full', 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': 'daisy'})}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate("() => { ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: 6 }, { exId: 'crowd', trials: 4 }] }; }; ES.ui.session.start(); }")
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, 'listen', 60000)
    c.eq(pg.locator('[data-surprise-stop]').count(), 0, f'{tag}: no stop control while the sound plays')
    wait_state(pg, 'answer', 60000)
    answer_current(pg, True)
    wait_state(pg, 'feedback', 10000)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=20000)
    btn = pg.locator('[data-surprise-stop]')
    c.ok(btn.count() == 1 and btn.is_visible(), f'{tag}: the stop control is visible between trials')
    c.ok(pg.evaluate(INVIEW, '[data-surprise-stop], [data-next], .trial-actions .btn'), f'{tag}: stop, replays and Next on screen without scrolling')
    shot(pg, f'surprise-stop-{tag}')
    if btn.count():
        btn.click()
        pg.wait_for_timeout(200)
        c.ok(pg.locator('[data-surprise-stopped]').count() == 1, f'{tag}: it says surprises are off for the rest of the session')
        info = pg.evaluate("""() => { const s = ES.ui.session.currentSet(); const sp = ES.core.store.get('profile').settings.surprise;
          return { off: ES.ui.session.eventsOff(), stops: sp.stops.length, mode: sp.mode, left: s.sc && s.sc.set.ev ? Object.keys(s.sc.set.ev.at || {}).filter(k => +k > s.results.length).length : 0 }; }""")
        c.ok((info['off'], info['stops'], info['mode']) == (True, 1, 'full'), 'paused for the session, logged as a stop, the setting kept', info)
        c.eq(info['left'], 0, 'no event left in the rest of the set')
    ok = True
    try:
        pg.click('[data-next]', timeout=3000)
    except Exception:
        ok = False
    if ok:
        wait_state(pg, 'answer', 60000)
        evs = pg.evaluate("() => ((ES.ui.trialView.current.trial.audio || {}).events || []).length")
        c.eq(evs, 0, 'the next trial has no event')
        c.eq(pg.locator('[data-surprise-stop]').count(), 0, 'no stop control during the answer')
    mine, other = tab.split()
    c.ok(not mine, 'set: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'set: error from {who}: {text}')
    pg.context.close()


EVENT_SETUP = """() => {
  const P = ES.engine.events.P; P.TENSE = 1; P.NOTICE = 1;            // every event trial asks the tension tap and calls the player's name
  const r4 = { r: 4, since: Date.now(), d: '', at: Date.now(), n: 0, h: [], last: [], k: {} };          // rung 4: names called come in
  ES.core.store.update('learner', (r) => { r.ev = Object.assign({}, r.ev, { crowd: r4 }); });
  const lr = ES.engine.learner; if (lr && lr.state) { lr.state.ev = Object.assign({}, lr.state.ev, { crowd: JSON.parse(JSON.stringify(r4)) }); }
  ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: 6 }] }; };
  ES.ui.session.start();
}"""
FORCE = """() => { const s = ES.ui.session.currentSet(); if (!s || !s.sc || !s.sc.set.ev) return false;
  for (let i = s.results.length + 1; i < s.n; i++) s.sc.set.ev.at[i] = 1; return true; }"""
EV_NOW = "() => { const t = ES.ui.trialView.current && ES.ui.trialView.current.trial; return !!(t && t.meta && t.meta.ev && t.meta.ev.list && t.meta.ev.list.length); }"


def event_trials(h, c, size):
    """Event trials (B9, C1–C3): coping keys and "I heard my name" after the sound, the timeline, tip, notice line and
    tension tap after the answer; every control on screen without scrolling."""
    tag = f'{size[0]}x{size[1]}'
    tab = new_tab(h.browser, viewport=size, real=True, touch=True,
                  init=preset({'profile': profile({'mode': 'full', 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': 'daisy'})}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate("() => ES.core.store.update('profile', (r) => { r.settings.playtest = true; })")   # task 6: the report's surprise lines
    pg.evaluate(EVENT_SETUP)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, 'answer', 60000)
    c.ok(pg.evaluate(FORCE), f'{tag}: the set has a surprise plan (surprises on, Crowd unlocked)')
    answer_current(pg, True)
    wait_state(pg, 'feedback', 10000)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=20000)
    pg.click('[data-next]')
    seen = 0
    for k in range(3):
        wait_state(pg, ['answer', 'error'], 90000)
        if pg.evaluate("() => document.querySelector('.trial-body').dataset.state") == 'error':
            c.ok(False, f'{tag}: event trial {k + 1} renders', pg.inner_text('.trial-status'))
            break
        if not pg.evaluate(EV_NOW):
            c.warn(f'{tag}: trial {k + 2} carries no event')
        else:
            seen += 1
            q = pg.evaluate("() => { const t = ES.ui.trialView.current.trial; return { actions: t.question.actions, notice: !!t.question.notice, tense: !!t.question.tense, coping: Object.keys(t.coping || {}) }; }")
            cope = pg.locator('[data-cope]')
            if k == 0:
                c.ok(cope.count() == 2 and pg.locator('[data-notice]').count() == 1, f'{tag}: Say that again, Lean in and I heard my name after the sound', q)
                c.ok(pg.evaluate(INVIEW, '.answer-box .key, [data-cope], [data-notice]'), f'{tag}: every answer control on screen without scrolling')
                shot(pg, f'surprise-event-answer-{tag}')
                pg.click('[data-cope="again"]')
                wait_state(pg, 'cope', 10000)
                c.eq(pg.locator('[data-surprise-stop]').count(), 0, f'{tag}: no stop control while the repair plays')
                wait_state(pg, 'answer', 30000)
                c.eq(pg.locator('[data-cope]:visible').count(), 0, f'{tag}: one coping action a trial (fixT12 db6bd73: each key hidden after use)')
            else:
                c.ok(pg.locator('[data-cope="again"]:visible').count() == 0 and pg.locator('[data-cope="lean"]:visible').count() == 1, f'{tag}: Say that again was used this set; Lean in stays', q)
            pg.click('[data-notice]')
            c.eq(pg.get_attribute('[data-notice]', 'aria-pressed'), 'true', f'{tag}: I heard my name is a toggle')
        answer_current(pg, True)
        wait_state(pg, 'feedback', 10000)
        pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=30000)
        if pg.evaluate(EV_NOW):
            res = pg.evaluate("() => { const r = ES.ui.session.currentSet().results; return r[r.length - 1]; }")
            c.ok(pg.locator('[data-ev-strip]').count() == 1, f'{tag}: the event timeline after the answer')
            cap = pg.inner_text('[data-ev-cap]') if pg.locator('[data-ev-cap]').count() else ''
            c.ok(any(w in cap for w in ('During', 'After', 'Clear')), f'{tag}: words during and after scored apart', cap)
            tip = pg.inner_text('[data-ev-tip]') if pg.locator('[data-ev-tip]').count() else ''
            # fixT12 (FRESH-12b L10): plain words, "its pitch and tone"
            c.ok('pitch' in tip and 'tone' in tip, f'{tag}: the tip names the cue (pitch and tone first)', tip)
            nl = pg.inner_text('[data-ev-notice]') if pg.locator('[data-ev-notice]').count() else ''
            c.ok('heard your name' in nl or 'not called' in nl or 'Missed your call sign' in nl, f'{tag}: the notice line', nl)
            if k == 0:
                c.eq(res.get('act'), 'again', f'{tag}: the coping action is logged with the trial')
            if pg.locator('[data-ev-tense]').count():
                c.ok(pg.evaluate(INVIEW, '[data-tense], [data-next], [data-surprise-stop]'), f'{tag}: tension tap, stop and Next on screen without scrolling')
                shot(pg, f'surprise-event-feedback-{tag}')
                pg.click('[data-tense="2"]')
                pg.wait_for_timeout(150)
                c.ok(pg.locator('[data-tense-done]').count() == 1, f'{tag}: the tap is acknowledged')
                col = pg.evaluate("() => ES.engine.features.col(ES.ui.trialView.current.trial._row, 'tense')")
                c.eq(col, 2, f'{tag}: the tension tap reaches the trial row')
        pg.click('[data-next]')
    c.ok(seen >= 2, f'{tag}: event trials were played', seen)
    rep = pg.evaluate('ES.core.playtest.reportText()')
    c.ok('Surprises: full' in rep and 'kinds off: none' in rep, f'{tag}: the report gives the surprise settings', rep[-900:])
    c.ok('Surprise trials ' in rep and 'coping: again 1' in rep, f'{tag}: the report counts surprise trials and coping actions')
    c.ok('tension taps: 2' in rep and 'name: heard' in rep, f'{tag}: the report has tension taps and notices')
    mine, other = tab.split()
    c.ok(not mine, f'{tag} events: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{tag} events: error from {who}: {text}')
    pg.context.close()


def test_build(h, c):
    """A test build (lead, 2026-12-10): every family open from the first launch: the Home card at once, the line on the
    flow, and after opting in the first Crowd set plans surprises; a release build of the same fresh player does not."""
    for tb in (True, False):
        tag = 'test build' if tb else 'release build'
        tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True, config={'testBuild': True} if tb else None,
                      init=preset({'profile': {'v': 2, 'welcomeSeen': 1, 'tutorials': TUTORIALS, 'settings': {'volumeSet': 1}}}))
        pg = tab.page
        pg.goto(file_url())
        wait_ready(pg, 30000)
        close_sheets(pg)
        c.eq(pg.evaluate('ES.TEST_BUILD'), tb, f'{tag}: the build flag')
        c.eq(pg.locator('[data-surprise-card]').count(), 1 if tb else 0, f'{tag}: the Home card ' + ('at once' if tb else 'waits for a family'))
        pg.evaluate("ES.core.router.go('surprises')")
        pg.wait_for_selector('[data-surprise-screen="what"]', timeout=5000)
        c.eq(pg.locator('[data-test-open]').count(), 1 if tb else 0, f'{tag}: the test-build line')
        pg.click('[data-surprise-next]')
        pg.click('[data-surprise-next]')
        pg.click('[data-brief-ok]')
        pg.click('[data-surprise-finish]')
        pg.wait_for_selector('[data-surprise-screen="done"]', timeout=5000)
        c.eq(sorted(pg.evaluate("Object.keys(ES.ui.surprise.get().unlocked)")), ['crowd', 'far'] if tb else [], f'{tag}: families recorded open')
        pg.evaluate("() => { ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: 3 }, { exId: 'crowd', trials: 3 }] }; }; ES.ui.session.start(); }")
        pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
        wait_state(pg, 'answer', 60000)
        plan = pg.evaluate("() => { const s = ES.ui.session.currentSet(); return s.sc && s.sc.set.ev ? { rung: s.sc.set.ev.rung, mode: s.sc.set.ev.mode } : null; }")
        c.ok((plan is not None and plan['mode'] == 'soft') if tb else plan is None, f'{tag}: the first Crowd set ' + ('plans surprises' if tb else 'plans none'), plan)
        if tb:
            pg.evaluate("() => { const s = ES.ui.session.currentSet(); s.sc.set.ev.at[2] = 1; }")    # the set's third trial carries one
            for i in range(3):
                if i:
                    wait_state(pg, 'answer', 60000)
                answer_current(pg, True)
                wait_state(pg, 'feedback', 10000)
                pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=30000)
                if pg.evaluate("ES.core.router.current().name") == 'play' and pg.locator('[data-next]').count():
                    pg.click('[data-next]')
            pg.wait_for_function("() => ES.core.router.current().name === 'results'", timeout=30000)
            close_sheets(pg)
            c.ok(pg.locator('.results h1').count() == 1, f'{tag}: Results opens after a surprise set')
            c.ok(pg.locator('[data-surprise-res]').count() == 1, f'{tag}: the surprise card between sets')
            evn = pg.evaluate("() => { const s = ES.ui.session.currentSet(); const e = s && s.entry && s.entry.ev; return e ? e.n || 0 : 0; }")
            c.eq('Trials with a surprise' in pg.inner_text('[data-surprise-res]'), evn > 0, f'{tag}: what the surprises did, when the set had any ({evn})')   # (RV12-claims C12-24 wording)
            c.ok(pg.locator('[data-surprise-res] [data-surprise-stop]').count() == 1, f'{tag}: the stop control before the next set')
            shot(pg, 'surprise-results-390x844')
            pg.click('[data-breathe]')
            pg.click('[data-breathe-min="1"]')
            pg.wait_for_timeout(300)
            c.ok('Breathe in' in pg.inner_text('[data-breathe-word]'), f'{tag}: the breathing reset runs', pg.inner_text('[data-breathe-word]'))
            c.eq(pg.inner_text('[data-breathe-count]'), 'Breath 1 of 6', f'{tag}: six breaths a minute')
            shot(pg, 'surprise-breathe-390x844')
            pg.click('[data-breathe-stop]')
            c.eq(pg.locator('.sheet-breathe').count(), 0, f'{tag}: Stop closes it')
        mine, other = tab.split()
        c.ok(not mine, f'{tag}: no page errors from shell files', mine[:3])
        pg.context.close()


SCENE_FORCE = """() => { const s = ES.ui.session.currentSet(); if (!s || !s.sc) return false; const i = s.sc.i;
  s.sc.set.scn = s.sc.set.scn || { plan: {}, kinds: {} };
  s.sc.set.scn.plan[i] = { tpl: { kind: 'retro', stage: 'blocked' } }; s.sc.set.scn.plan[i + 1] = { ch: { kind: 'swell', stage: 'blocked' } }; return i; }"""


def scene_trials(h, c):
    """A4 retro-cue and A2 named changes (engine12's fields): before the sound the prompt and picture do not say who
    to report; with the keys the prompt names the call sign; a blocked-stage swell is named above the prompt."""
    tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True, init=preset({'profile': profile()}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate("() => { ES.engine.planner.session = function () { return { sets: [{ exId: 'crowd', trials: 5 }] }; }; ES.ui.session.start(); }")
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    wait_state(pg, 'answer', 60000)
    answer_current(pg, True)
    wait_state(pg, 'feedback', 10000)
    c.ok(pg.evaluate(SCENE_FORCE) is not False, 'scene: a retro trial and a swell planned next')
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=20000)
    pg.click('[data-next]')
    wait_state(pg, ['listen', 'cue', 'loading'], 60000)
    q = pg.evaluate("() => { const t = ES.ui.trialView.current.trial; return { retro: t.question.retro || null, cs: t.meta.callSign || null, prompt: document.querySelector('.trial-prompt').textContent, labels: Array.from(document.querySelectorAll('.trial-field text')).map(x => x.textContent).join('|') }; }")
    if q['retro']:
        cs = (q['cs'] or '').lower()
        c.ok(cs and cs not in q['prompt'].lower(), 'retro: the prompt before the sound does not name the call sign', q['prompt'])
        c.ok(cs and cs not in q['labels'].lower(), 'retro: the picture marks no voice before the sound', q['labels'])
        wait_state(pg, 'answer', 60000)
        pr = pg.inner_text('.trial-prompt')
        c.ok(cs in pr.lower() and pg.locator('.trial-prompt[data-retro]').count() == 1, 'retro: with the keys the prompt names who to report', pr)
        shot(pg, 'surprise-retro-answer-390x844')
    else:
        c.warn('scene: the engine made no retro trial from the forced plan')
        wait_state(pg, 'answer', 60000)
    answer_current(pg, True)
    wait_state(pg, 'feedback', 10000)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=20000)
    pg.click('[data-next]')
    wait_state(pg, ['cue', 'listen', 'answer'], 60000)
    ch = pg.evaluate("() => { const t = ES.ui.trialView.current.trial; return { change: t.setting.change || null, cue: (document.querySelector('.trial-cond') || {}).textContent || '' }; }")
    if ch['change']:
        c.ok(ch['change']['label'] in ch['cue'], 'change: a blocked-stage swell is named above the prompt', ch)
    else:
        c.warn('scene: the engine made no change trial from the forced plan')
    mine, other = tab.split()
    c.ok(not mine, 'scene: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'scene: error from {who}: {text}')
    pg.context.close()


PACE = {'what': 8, 'sample': 3, 'brief': 15, 'mode': 4, 'kinds': 4, 'call': 4}   # seconds a player spends per step


def two_minutes(h, c):
    """Brief task 6 acceptance (my own two-minute check): from the Home card, at a realistic reading pace, through the
    opt-in, Play one exercise → Crowd, to the first surprise trial answered right: under 120 s."""
    import time
    tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True,
                  init=preset({'profile': {'v': 2, 'welcomeSeen': 1, 'tutorials': TUTORIALS, 'settings': {'volumeSet': 1, 'surprise': {'unlocked': {'crowd': DAY}}}}}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    t0 = time.time()
    pg.click('[data-surprise-open]')
    pg.wait_for_timeout(PACE['what'] * 1000); pg.click('[data-surprise-next]')
    pg.click('[data-sample-play]')
    pg.wait_for_function("() => !/Set your volume|Playing/.test(document.querySelector('[data-sample-status]').textContent)", timeout=20000)
    pg.wait_for_timeout(PACE['sample'] * 1000); pg.click('[data-surprise-next]')
    pg.wait_for_timeout(PACE['brief'] * 1000); pg.click('[data-brief-ok]')
    pg.wait_for_timeout(PACE['mode'] * 1000); pg.click('[data-surprise-finish]')       # the set step: the defaults (Soft)
    pg.click('[data-surprise-done]')
    t_opt = time.time() - t0
    pg.click('[data-index-link="exercises"]')
    pg.click('[data-ex-play="crowd"]', timeout=8000)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=30000)
    k, got, none = 0, None, False
    while time.time() - t0 < 150 and got is None:
        for _ in range(120):
            st = pg.evaluate("() => { const b = document.querySelector('.trial-body'); return { route: ES.core.router.current().name, state: b ? b.dataset.state : null, cont: !!document.querySelector('[data-continue]:not([disabled])') }; }")
            if st['state'] == 'answer' or st['route'] != 'play':
                break
            if st['cont']:
                pg.click('[data-continue]:not([disabled])')
            pg.wait_for_timeout(500)
        if st['route'] != 'play' or st['state'] != 'answer':
            break
        if k == 0:
            none = pg.evaluate("() => { const e = ES.ui.session.currentSet().sc.set.ev; return !!e && e.rate === 0; }")
            if none:
                c.warn('two minutes: the first surprise set drew no surprises (P.NONE, engine rule requested); check skipped')
                break
        ev = pg.evaluate("() => { const t = ES.ui.trialView.current.trial; return !!(t.meta && t.meta.ev && t.meta.ev.list && t.meta.ev.list.length); }")
        pg.wait_for_timeout(1200)
        answer_current(pg, True)
        k += 1
        wait_state(pg, 'feedback', 10000)
        right = pg.evaluate("() => { const r = ES.ui.session.currentSet().results; return !!(r.length && r[r.length - 1].correct); }")
        if ev and right:
            got = time.time() - t0
            break
        pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=30000)
        if pg.locator('[data-next]').count():
            try:
                pg.click('[data-next]', timeout=3000)
            except Exception:
                pass
    if not none:
        c.ok(got is not None and got < 120, f'two minutes: opt-in ({t_opt:.0f} s) to the first surprise trial answered right in under 120 s', f'{got} s, {k} trials')
    pg.context.close()


def event_quick(h, c, ex):
    """B8: event trials in Far, Repair and Conversation (the generic trial view): the timeline after the answer, the
    stop control between trials, no shell errors."""
    fam = 'far' if ex == 'far' else 'crowd'
    tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True,
                  init=preset({'profile': profile({'mode': 'full', 'at': 1, 'briefedAt': 1, 'sampleAt': 1, 'myCall': 'daisy', 'unlocked': {'crowd': DAY, 'far': DAY}})}))
    pg = tab.page
    pg.goto(file_url())
    wait_ready(pg, 30000)
    close_sheets(pg)
    pg.evaluate("(ex) => { ES.engine.planner.session = function () { return { sets: [{ exId: ex, trials: 4 }] }; }; ES.ui.session.start(); }", ex)
    pg.wait_for_function("() => ES.core.router.current().name === 'play'", timeout=15000)
    if pg.locator('[data-intro-start]').count():
        pg.click('[data-intro-start]')
    wait_state(pg, ['answer', 'error'], 90000)
    ok = pg.evaluate(FORCE)
    c.ok(ok, f'{ex}: a surprise plan ({fam} family open)')
    answer_current(pg, True)
    wait_state(pg, 'feedback', 10000)
    pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=30000)
    pg.click('[data-next]')
    wait_state(pg, ['answer', 'error'], 120000)
    st = pg.evaluate("() => document.querySelector('.trial-body').dataset.state")
    c.eq(st, 'answer', f'{ex}: the event trial renders')
    if st == 'answer':
        evn = pg.evaluate(EV_NOW)
        answer_current(pg, True)
        wait_state(pg, 'feedback', 10000)
        pg.wait_for_function("() => !document.querySelector('.trial-body').hasAttribute('data-playing')", timeout=30000)
        if evn:
            c.ok(pg.locator('[data-ev-strip]').count() == 1, f'{ex}: the event timeline after the answer')
            c.ok(pg.locator('[data-surprise-stop]').count() == 1, f'{ex}: the stop control between trials')
            shot(pg, f'surprise-{ex}-feedback-390x844')
        else:
            c.warn(f'{ex}: the forced trial carried no event')
    mine, other = tab.split()
    c.ok(not mine, f'{ex}: no page errors from shell files', mine[:3])
    for who, text in other:
        c.warn(f'{ex}: error from {who}: {text}')
    pg.context.close()


def run(h):
    c = Checks('surprise')
    for ex in ('far', 'repair', 'conversation'):
        event_quick(h, c, ex)
    two_minutes(h, c)
    scene_trials(h, c)
    test_build(h, c)
    for size in ((390, 844), (640, 360)):
        event_trials(h, c, size)
    for size in ((390, 844), (640, 360)):
        optin(h, c, size)
    stop_control(h, c, (390, 844))
    stop_control(h, c, (640, 360))
    return c
