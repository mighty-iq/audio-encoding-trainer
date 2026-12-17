#!/usr/bin/env python3
"""Browser checks for the Lab's 1.2 parts (CONTRACTS-v1.2 §2.6, PLAN-v1.2 F1–F5), run by lab_e2e.py (its SUITES list
takes SUITES from here). Real app scripts and probe data, synthetic sounds (lab_common.ALIAS); events are synthesised
by the real renderer.
- through: with Surprises off the check waits (no due card, the card says so); with Soft on the overview shows the
  Through baseline card; practice + measured run end to end at 390x844 and 640x360; the stop control shows between
  trials and never while a sound plays; the answer grid and Done fit without scrolling; the runs are saved with both
  tracks, the kinds played and delivered events; the report explains the check.
- through-stop: Stop ends the check-in, nothing saved.
- newplace: New places end to end at 390x844 and 640x360 for a player with a training seed: the first held-out place,
  its recording held out for this player, 16 trials, saved with the place.
- meter: the recovery meter with training rows that hold surprises: a value, its range and the curve, at both sizes.
- pool12: the pooled export's tension column follows the export sheet's tick.
MIT licence."""
import json

import lab_common as C

DAY = 864e5
SIZES12 = [((390, 844), '390x844'), ((640, 360), '640x360')]

SURPRISE_ON = "(m) => ES.core.store.update('profile', (p) => { p.settings = p.settings || {}; p.settings.surprise = Object.assign({}, p.settings.surprise || {}, { mode: m, at: Date.now() }); })"
FIT = """() => { const d = document.querySelector('[data-lab-done]'), se = document.scrollingElement, b = d && d.getBoundingClientRect();
  const keys = Array.from(document.querySelectorAll('.lab-key[data-col]')).map((k) => k.getBoundingClientRect());
  return { db: b ? Math.round(b.bottom) : -1, ih: innerHeight, iw: innerWidth, sw: se.scrollWidth, sh: se.scrollHeight,
    keysIn: keys.every((r) => r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.top >= 0), minKey: Math.round(Math.min(...keys.map((r) => r.height))) }; }"""
STOP_VIS = "() => { const b = document.querySelector('[data-lab-stop]'); return b ? getComputedStyle(b).visibility : null; }"


def guess_trial(p):
    """A listener who hears nothing: a wrong word in every column (FRESH-12 H2), through the real buttons."""
    t = C.runner_state(p)['trial']
    for ci, w in enumerate(t['answer']):
        word = p.evaluate('(ci) => ES.lab.runner.state().trial.ui.columns[ci].options.find((o) => o !== ES.lab.runner.state().trial.answer[ci])', ci)
        p.locator('.lab-key[data-col="%d"][data-word="%s"]' % (ci, word)).click()
    p.locator('[data-lab-done]').click()


def drive(p, until_runs=None, timeout=240, first=None, guess=False):
    """Answer matrix trials through the real buttons until the result panel; first(page) runs at the first answer;
    guess: every word wrong."""
    n = 0
    for _ in range(80):
        p.wait_for_function("() => { const s = ES.lab.runner.state(); return !s || ['answer', 'done', 'error'].includes(s.state); }", timeout=timeout * 1000)
        st = C.runner_state(p)
        if not st or st['state'] == 'done':
            return n
        if st['state'] == 'error':
            raise AssertionError('runner error: ' + p.inner_text('.trial-host')[:200])
        if n == 0 and first:
            first(p)
        if guess:
            guess_trial(p)
        else:
            C.answer_trial(p, st, right=(st['trial']['i'] % 3) != 0)
        n += 1
        p.wait_for_function('(i) => { const s = ES.lab.runner.state(); return !s || s.state === "done" || !s.trial || s.trial.i !== i; }', arg=st['trial']['i'], timeout=timeout * 1000)
    raise AssertionError('the check-in did not finish')


def slow_play(p, ms):
    p.evaluate("""(ms) => { const real = ES.audio.play; window.__fastPlay = real; ES.audio.play = function (buf) {
      let done; const ended = new Promise((r) => { done = r; }); const t = setTimeout(() => done({ ok: true }), ms);
      return { stop: () => { clearTimeout(t); done({ ok: true, stopped: true }); }, ended: ended, duration: 0 }; }; }""", ms)


def fast_play(p):
    p.evaluate("() => { if (window.__fastPlay) ES.audio.play = window.__fastPlay; }")


def t_through(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    # Surprises off: no Through due, the card says what it waits for
    t = tab(browser, base, rel, viewport=(390, 844), records={'log': C.session_log(1)})
    p = t.page
    C.go(p, 'lab')
    p.wait_for_selector('[data-lab-screen=overview]')
    off = p.evaluate("() => ({ due: !!document.querySelector('[data-lab-due=through]'), needs: (document.querySelector('[data-lab-card=through] [data-lab-needs]') || {}).textContent, av: ES.lab.probes.through.available() })")
    checks.ok(not off['due'] and off['needs'] == 'surprises off' and off['av']['needs'] == 'surprises', 'Surprises off: no Through due card; the card says "surprises off"', json.dumps(off))
    p.context.close()
    for size, label in SIZES12:
        t = tab(browser, base, rel, viewport=size, records={'log': C.session_log(1)})
        p = t.page
        p.evaluate(SURPRISE_ON, 'soft')
        C.go(p, 'lab')
        p.wait_for_selector('[data-lab-due=through]')
        due = p.inner_text('[data-lab-due=through]').lower()   # eyebrows are upper case on screen
        checks.ok('through: your baseline' in due and 'practice' in due, 'Soft on: the Through baseline card (practice + first run) (%s)' % label, due[:200])
        p.locator('[data-lab-recovery]').scroll_into_view_if_needed()
        shot(p, 'v12-overview-through-%s' % label)
        p.locator('[data-lab-start-through]').click()
        p.wait_for_selector('[data-lab-start]')
        intro = p.inner_text('.lab-panel').lower()
        checks.ok('practice run' in intro and 'sudden sounds come in some trials' in intro, 'intro: practice run, the sudden sounds and the Stop button explained (%s)' % label, intro[:300])
        checks.eq(p.evaluate(STOP_VIS), 'hidden', 'no stop control on the intro (%s)' % label)
        # the first sound plays slowly so the stop control can be seen hidden while it plays
        slow_play(p, 900)
        p.locator('[data-lab-start]').click()
        C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && s.state === 'listen'; }", timeout=30000)
        checks.eq(p.evaluate(STOP_VIS), 'hidden', 'the stop control is hidden while a sound plays (%s)' % label)
        C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && s.state === 'answer'; }", timeout=30000)
        fast_play(p)
        checks.eq(p.evaluate(STOP_VIS), 'visible', 'the stop control shows between trials (%s)' % label)
        m = p.evaluate(FIT)
        checks.ok(m['db'] <= m['ih'] and m['keysIn'] and m['sw'] <= m['iw'] + 1 and m['sh'] <= m['ih'] + 1, 'Through trial: every key and Done on screen, no scrolling (%s)' % label, json.dumps(m))
        checks.ok(m['minKey'] >= (44 if size[1] > 480 else 36), 'keys stay tappable (%s: %d px)' % (label, m['minKey']))
        cue = p.evaluate("() => { const c = document.querySelector('[data-lab-cue] strong'); const t = ES.lab.runner.state().trial; return { cue: c && c.textContent, name: t.meta.items[0], cols: t.ui.columns.length }; }")
        checks.ok(cue['cue'] and cue['cue'].lower() == cue['name'].lower() and cue['cols'] == 4, 'the name to follow shows; four answer columns (%s)' % label, json.dumps(cue))
        shot(p, 'v12-through-trial-%s' % label)
        try:
            n1 = drive(p)
            panel = p.inner_text('.lab-panel')
            checks.ok(n1 == 28 and 'practice run' in panel.lower(), 'Through practice run: 28 trials, saved as practice (%s)' % label, panel[:200])
            p.locator('[data-lab-next]').click()
            p.wait_for_selector('[data-lab-start]')
            p.locator('[data-lab-start]').click()
            n2 = drive(p)
            panel = p.inner_text('.lab-panel')
            checks.ok(n2 == 28 and 'dB' in panel and 'Lower is better' in panel, 'Through measured run: a cost in dB, lower is better (%s)' % label, panel[:300])
            shot(p, 'v12-through-result-%s' % label)
        except Exception as e:  # noqa: BLE001
            checks.ok(False, 'Through runs end to end (%s)' % label, repr(e)[:300]); shot(p, 'fail-v12-through-%s' % label); p.context.close(); continue
        runs = p.evaluate("() => ES.core.store.get('lab').runs.filter(r => r.probe === 'through')")
        checks.ok(len(runs) == 2 and runs[0]['practice'] and not runs[1]['practice'] and all(r['kind'] == 'through' for r in runs), 'two Through runs saved: practice, then measured (%s)' % label)
        x = runs[1]['extra'] if runs else {}
        checks.ok(isinstance(x.get('ev'), (int, float)) and isinstance(x.get('none'), (int, float)) and abs(runs[1]['est']['m'] - (x['ev'] - x['none'])) < 0.02, 'result = surprise track − quiet track (%s)' % label, json.dumps(x)[:300])
        checks.ok(set(x.get('kinds', [])) <= {'bark', 'bell', 'chirp', 'horn', 'alarm', 'impact'} and x.get('delivered') == 14, 'every one of the 14 sounds was rendered and reported; kinds held out (%s)' % label, json.dumps({'k': x.get('kinds'), 'd': x.get('delivered')}))
        rows = runs[1]['trials'] if runs else []
        checks.ok(len(rows) == 28 and sum(1 for r in rows if r[4] == 1) == 14 and all(len(r) == 15 for r in rows), 'rows: 14 with a sound, 15 columns each (%s)' % label)
        C.go(p, 'report', {'probe': 'through'})
        p.wait_for_selector('[data-lab-report12=through]')
        rep = p.inner_text('[data-lab-report=through]')
        checks.ok('never come in training' in rep and 'quiet track' not in rep, 'report: the check explained in plain words (%s)' % label, rep[:400])
        shot(p, 'v12-through-report-%s' % label)
        due2 = p.evaluate("() => { const t = ES.lab.schedule.through(ES.lab.records.state()); return t && (t.due ? t.due.title : t.next && t.next.text); }")
        checks.ok(due2 and 'tomorrow' in due2, 'the second baseline run waits a day (%s)' % label, str(due2))
        p.context.close()


def t_through_stop(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    t = tab(browser, base, rel, viewport=(390, 844), records={'log': C.session_log(1)})
    p = t.page
    p.evaluate(SURPRISE_ON, 'full')
    C.go(p, 'report', {'probe': 'through'})
    p.locator('[data-lab-run-now=through]').click()
    p.wait_for_selector('[data-lab-start]')
    p.locator('[data-lab-start]').click()
    C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && s.state === 'answer'; }", timeout=30000)
    C.answer_trial(p, C.runner_state(p))
    C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && s.state === 'answer' && s.trial.i === 1; }", timeout=30000)
    p.locator('[data-lab-stop]').click()
    p.wait_for_selector('[data-lab-unsaved]')
    txt = p.inner_text('[data-lab-unsaved]')
    saved = p.evaluate("() => (ES.core.store.get('lab').runs || []).filter(r => r.probe === 'through').length")
    checks.ok('nothing was saved' in txt and saved == 0, 'Stop ends the Through check-in, nothing saved', txt[:200])
    # FRESH-12 M6, L13: after a stop the way out is back to the Lab, never on to the next part
    checks.ok(p.locator('[data-lab-back]').count() == 1 and p.locator('[data-lab-next]').count() == 0, 'after Stop: Back to the Lab, no "Next"')
    shot(p, 'v12-through-stopped')
    p.locator('[data-lab-pause]').click()
    p.wait_for_selector('[data-lab-pause-back]')
    checks.ok(True, 'after Stop the Pause control offers the way back')
    p.locator('[data-lab-pause-back]').click()
    C.wait_for(p, "() => location.hash.indexOf('lab') >= 0 && !ES.lab.runner.state()", timeout=10000)
    checks.ok(True, 'and it leads back to the Lab')
    p.context.close()


def t_through_guess(browser, base, rel, ctx):
    """FRESH-12 H2 and M6: a run answered by guessing reads as no measurement and is never a baseline; the intro has a
    way back and so has its Pause control."""
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    t = tab(browser, base, rel, viewport=(390, 844), records={'log': C.session_log(1)})
    p = t.page
    p.evaluate(SURPRISE_ON, 'full')
    C.go(p, 'report', {'probe': 'through'})
    p.locator('[data-lab-run-now=through]').click()
    p.wait_for_selector('[data-lab-start]')
    checks.ok(p.locator('.lab-panel [data-lab-back]').count() == 1, 'the intro has Back to the Lab')
    p.locator('[data-lab-pause]').click()
    p.wait_for_selector('[data-lab-pause-back]')
    checks.ok(True, 'Pause on the intro offers the way back')
    p.locator('[data-lab-pause-stay]').click()
    p.wait_for_timeout(300)
    p.locator('[data-lab-start]').click()
    try:
        n = drive(p, guess=True)
    except Exception as e:  # noqa: BLE001
        checks.ok(False, 'a guessed Through run ends', repr(e)[:300]); shot(p, 'fail-v12-through-guess'); p.context.close(); return
    panel = p.inner_text('.lab-panel')
    checks.ok(n == 28 and p.locator('[data-lab-unmeasured]').count() == 1 and 'Not measured' in panel and 'or better' not in panel, 'a guessed run reads "Not measured", never a best-end value', panel[:300])
    checks.ok(p.locator('[data-lab-back]').count() == 1 and p.locator('[data-lab-next]').count() == 0, 'and offers only the way back')
    shot(p, 'v12-through-guess')
    got = p.evaluate("""() => { const runs = (ES.core.store.get('lab').runs || []).filter(r => r.probe === 'through'), t = ES.lab.schedule.through(ES.lab.records.state());
      return { n: runs.length, aborted: runs.map(r => !!r.aborted), m: runs.map(r => r.est && r.est.m), why: runs.map(r => r.extra && r.extra.unmeasured), due: t && t.due && t.due.title,
        trend: ES.lab.records.runsOf(ES.lab.records.all(), 'through').length }; }""")
    checks.ok(got['n'] == 1 and got['aborted'] == [True] and got['m'] == [None] and got['why'] == ['chance'] and got['trend'] == 0 and got['due'] == 'Through: your baseline',
              'kept as set aside: no practice, no baseline, no trend point; the baseline card stays', json.dumps(got))
    p.context.close()


def serve_packs(p):
    """The test page lives in tests/out/lab/, and the loader asks for training packs relative to the page: serve them
    from the repository's audio/ (GitHub Pages serves index.html next to audio/)."""
    p.route('**/tests/out/lab/audio/*', lambda route: route.continue_(url=route.request.url.replace('/tests/out/lab/audio/', '/audio/')))


def t_newplace(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    for size, label in SIZES12:
        t = tab(browser, base, rel, viewport=size, records={'log': C.session_log(1)})
        p = t.page
        serve_packs(p)
        # as after a first training session: flow.start gives the app's learner its seed (the learner saves itself)
        p.evaluate("() => { const lr = ES.engine.lrOf(); lr.state.seed = 'pE2Eplace'; lr.save(); }")
        av = p.evaluate("() => { const c = ES.lab.probes.newplace.context(); return { av: ES.lab.probes.newplace.available(), place: c.place, left: c.left, seed: c.heldSeed }; }")
        checks.ok(av['av']['ok'] and av['seed'] == 'pE2Eplace' and av['place'] and av['place']['kind'] == 'scene', 'New places opens for a player with a training seed: the first place is a held-out scene (%s)' % label, json.dumps(av)[:300])
        C.go(p, 'report', {'probe': 'newplace'})
        p.locator('[data-lab-run-now=newplace]').click()
        p.wait_for_selector('[data-lab-start]')
        intro = p.inner_text('.lab-panel')
        checks.ok('how fast it eases' in intro and 'practice' not in intro.lower().split('how to answer')[0], 'intro: what it measures; no practice run (%s)' % label, intro[:300])
        p.locator('[data-lab-start]').click()
        try:
            C.wait_for(p, "() => { const s = ES.lab.runner.state(); return s && ['answer', 'error'].includes(s.state); }", timeout=90000)
            m = p.evaluate(FIT)
            checks.ok(m['db'] <= m['ih'] and m['keysIn'] and m['sw'] <= m['iw'] + 1 and m['sh'] <= m['ih'] + 1, 'New places trial: five columns and Done on screen, no scrolling (%s)' % label, json.dumps(m))
            shot(p, 'v12-newplace-trial-%s' % label)
            n = drive(p)
            panel = p.inner_text('.lab-panel')
            checks.ok(n == 16 and 'saved' in panel.lower(), 'New places: 16 trials, saved (%s)' % label, panel[:200])
            shot(p, 'v12-newplace-result-%s' % label)
        except Exception as e:  # noqa: BLE001
            checks.ok(False, 'New places runs end to end (%s)' % label, repr(e)[:300]); shot(p, 'fail-v12-newplace-%s' % label); p.context.close(); continue
        run = p.evaluate("""() => { const r = ES.lab.records.all().find(x => x.probe === 'newplace'), h = ES.engine.heldout.forSeed('pE2Eplace');
          return r && { place: r.extra.place, bed: r.extra.bed, held: !!h.set[r.extra.bed], practice: r.practice, n: r.n, snr: r.extra.snr, m: r.est.m, first: r.extra.first, last: r.extra.last }; }""")
        checks.ok(run and run['place'] == av['place']['id'] and run['held'] and not run['practice'] and run['n'] == 16, 'saved with its place; the recording is held out for this player (%s)' % label, json.dumps(run))
        nxt = p.evaluate("() => { const c = ES.lab.probes.newplace.context(); return c.place && c.place.id; }")
        checks.ok(nxt and nxt != run['place'], 'the next check gets the next held-out place (%s)' % label, str(nxt))
        C.go(p, 'report', {'probe': 'newplace'})
        p.wait_for_selector('[data-lab-report12=newplace]')
        shot(p, 'v12-newplace-report-%s' % label)
        p.context.close()


METER_ROWS = """() => {
  const F = ES.engine.features, rows = [], t0 = Date.now() - 30 * 864e5;
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 2400; i++) {
    const r = F.ROW_V3.map(() => null), pl = 0.7, t = t0 + Math.floor(i / 80) * 864e5 + (i % 80) * 7000;
    r[0] = t; r[1] = 'crowd'; r[2] = 'tmr'; r[3] = 2; r[6] = 0; F.set(r, 'planned', pl);
    if (i % 3 === 0) {
      const a = rnd() < 0.45 ? 1 : 0, b = rnd() < 0.5 ? 1 : 0;
      F.set(r, 'planned', 0.6); F.set(r, 'ev', 'r2' + (i % 80 === 0 ? 'f' : '') + ' c0.10 horn@1.2+3'); F.set(r, 'tags', 'd' + (rnd() < 0.4 ? 1 : 0) + '@0.1 a' + a + '@0.4 a' + b + '@1.2 c' + (rnd() < 0.7 ? 1 : 0));
      r[5] = (a + b) / 2; r[4] = a && b ? 1 : 0;
    } else { const a = rnd() < pl ? 1 : 0, b = rnd() < pl ? 1 : 0; r[5] = (a + b) / 2; r[4] = a && b ? 1 : 0; }
    rows.push(r);
  }
  return ES.core.store.update('trials', (rec) => { rec.rows = rows; });
}"""


def t_meter(browser, base, rel, ctx):
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    for size, label in SIZES12:
        t = tab(browser, base, rel, viewport=size, records={'log': C.session_log(1)})
        p = t.page
        p.evaluate(SURPRISE_ON, 'soft')
        p.evaluate(METER_ROWS)
        C.go(p, 'lab')
        p.wait_for_selector('[data-lab-meter=events]')
        m = p.evaluate("""() => { const v = document.querySelector('[data-lab-meter-value=events]'), se = document.scrollingElement;
          return { v: v && v.textContent, text: document.querySelector('[data-lab-meter=events]').innerText, sw: se.scrollWidth, iw: innerWidth, meter: ES.lab.recovery.now({ source: 'events' }).now }; }""")
        checks.ok(m['v'] and 'dB' in m['v'] and 'likely range' in m['text'] and m['meter']['show'], 'the meter shows a recovery cost in dB with its range (%s)' % label, json.dumps(m)[:300])
        checks.ok(m['sw'] <= m['iw'] + 1, 'no sideways scroll on the overview with the meter (%s)' % label)
        p.locator('[data-lab-meter=events] summary').click()
        curve = p.evaluate("() => Array.from(document.querySelectorAll('[data-lab-curve] [data-bin]')).map(r => r.getAttribute('data-bin'))")
        checks.ok('during' in curve and 'clear' in curve and len(curve) >= 4, 'the curve by time after a surprise (%s)' % label, json.dumps(curve))
        p.locator('[data-lab-meter=events]').scroll_into_view_if_needed()
        shot(p, 'v12-meter-%s' % label)
        p.context.close()


def t_pool12(browser, base, rel, ctx):
    checks, tab = ctx['checks'], ctx['tab']
    t = tab(browser, base, rel, viewport=(390, 844), records={'log': C.session_log(1)})
    p = t.page
    p.evaluate(METER_ROWS)
    p.evaluate("() => ES.core.store.update('trials', (rec) => { rec.rows.forEach((r, i) => { if (ES.engine.features.col(r, 'ev')) ES.engine.features.set(r, 'tense', 1 + (i % 3)); }); })")
    got = p.evaluate("""() => { const X = ES.lab.exporter, a = X.pooled({}).obj, b = X.pooled({ tension: true }).obj, ti = a.trainingCols.indexOf('tense');
      return { cols: a.trainingCols.slice(-7), offTaps: a.trainingTrials.filter(r => r[ti] !== null).length, onTaps: b.trainingTrials.filter(r => r[ti] !== null).length,
        rec: !!(a.recovery && a.recovery.events && a.recovery.events.now), device: 'device' in a }; }""")
    checks.ok(got['cols'] == ['lead', 'ch', 'ev', 'tags', 'act', 'notice', 'tense'] and got['offTaps'] == 0 and got['onTaps'] > 0 and got['rec'] and not got['device'],
              'pooled export: 1.2 columns; tension taps only when ticked; recovery estimates; no device facts', json.dumps(got))
    C.go(p, 'lab')
    p.locator('[data-lab-export-open]').click()
    p.wait_for_selector('[data-lab-pool-tension]')
    checks.ok(not p.is_checked('[data-lab-pool-tension]'), 'the export sheet offers the tension taps, unticked')
    p.context.close()


def t_storyev(browser, base, rel, ctx):
    """Story through surprises (F4) end to end: the passage renders with its events, five questions, the effort rating."""
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    t = tab(browser, base, rel, viewport=(390, 844), records={'log': C.session_log(1)})
    p = t.page
    # Full here: the end-to-end run keeps the drawn placement. Soft's placement (no sound near a scored word, from word
    # times estimated from the passage's text) is tested on the real stories in tests/unit/lab-v12-engine.test.mjs; the
    # fixture's story clips carry no word list, so at Soft they play no sound at all (checked below)
    p.evaluate(SURPRISE_ON, 'full')
    # the test page gives every probe clip a short synthetic sound (lab_common.ALIAS); a story lasts 33–40 s in the real
    # data, so its manifest length is set back to that here (the rest of the passage is the restaurant bed)
    p.evaluate("() => { const c = ES.data.manifest.clips; Object.keys(c).forEach((id) => { if (c[id].kind === 'story') c[id].dur = 36; }); }")
    soft = p.evaluate("""() => { const t = ES.lab.probes.storyev.make(0, ES.core.rng('e2e-soft'), { kinds: ['siren', 'horn', 'impact'], mode: 'soft' }).next();
      return { n: t.audio.events.length, ok: t.audio.events.every(e => ['siren', 'horn', 'impact'].includes(e.kind) && e.hard), skipped: t.meta.softSkipped }; }""")
    checks.ok(soft['ok'] and soft['n'] + soft['skipped'] >= 3, 'at Soft: only Soft kinds, each cut at its length, or left out where no place keeps off the scored words', json.dumps(soft))
    C.go(p, 'report', {'probe': 'storyev'})
    p.locator('[data-lab-run-now=storyev]').click()
    p.wait_for_selector('[data-lab-start]')
    try:
        C.run_open_probe(p, timeout=120)
        panel = p.inner_text('.lab-panel')
        run = p.evaluate("() => ES.lab.records.all().find(r => r.probe === 'storyev')")
        x = run and run['extra']
        checks.ok(x and x['events'] >= 3 and set(x['kinds']) <= {'siren', 'horn', 'alarm', 'impact', 'jump'} and 'saved' in panel.lower(),
                  'Story through surprises: a passage with 3–4 trained kinds of sound, five questions, saved', json.dumps(x)[:300])
        C.go(p, 'report', {'probe': 'storyev'})
        p.wait_for_selector('[data-lab-report12=storyev]')
        txt = p.inner_text('[data-lab-report12=storyev]')
        checks.ok('first run sets your starting point' in txt or 'No harm seen' in txt, 'its report frames it as a no-harm check', txt[:200])
        shot(p, 'v12-storyev-report')
    except Exception as e:  # noqa: BLE001
        checks.ok(False, 'Story through surprises runs end to end', repr(e)[:300]); shot(p, 'fail-v12-storyev')
    p.context.close()


def t_desktop(browser, base, rel, ctx):
    """Desktop views of the new parts: the overview section with the meter and the Through report."""
    checks, tab, shot = ctx['checks'], ctx['tab'], ctx['shot']
    for scheme in ('light', 'dark'):
        t = tab(browser, base, rel, viewport=C.SIZES['desktop'], scheme=scheme, records={'log': C.session_log(1)})
        p = t.page
        p.evaluate(SURPRISE_ON, 'soft')
        p.evaluate(METER_ROWS)
        C.go(p, 'lab')
        p.wait_for_selector('[data-lab-meter=events]')
        p.locator('[data-lab-recovery]').scroll_into_view_if_needed()
        wide = p.evaluate('() => document.scrollingElement.scrollWidth <= innerWidth + 1')
        checks.ok(wide, 'desktop overview with the 1.2 section: no sideways scroll (%s)' % scheme)
        shot(p, 'v12-desktop-overview-%s' % scheme)
        C.go(p, 'report', {'probe': 'through'})
        p.wait_for_selector('[data-lab-report12=through]')
        shot(p, 'v12-desktop-through-report-%s' % scheme)
        p.context.close()


SUITES = [('v12-desktop', t_desktop), ('v12-storyev', t_storyev), ('v12-through', t_through), ('v12-through-stop', t_through_stop), ('v12-through-guess', t_through_guess),
          ('v12-newplace', t_newplace), ('v12-meter', t_meter), ('v12-pool', t_pool12)]
