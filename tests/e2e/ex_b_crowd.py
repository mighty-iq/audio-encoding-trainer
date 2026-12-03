#!/usr/bin/env python3
"""Seek's search crowd (fix-2 task 4), on the data as built over HTTP (like GitHub Pages), under 4x CPU throttling:
each crowd talker reads its own sentences on its own loop, so the crowd as a whole never repeats within a scene (1.0
looped one 8.2-s mix of one clip per talker for the whole search). Checks, for six Search scenes (babble, reversed
and modulated styles; with and without headphones):
1. the bed is a crowd of 3-8 talkers' loops of different lengths, at least 8 s each, whose combined period is longer
   than ten minutes (the least common multiple of the two shortest loops, in samples);
2. the scene prepares (loads its clips and builds the loops) in under 3 s for the first scene (clips decoded cold), the
   later scenes in a median under 1 s (at most 3 s: timings under load vary), and starts (sound scheduled) within
   250 ms of start() once prepared: the scene view prepares while it is on screen (js/ex/seek-scene.js), so a grab
   starts the sound at once;
3. no page errors. The 1.0-style mix of the same talkers (one clip each, 8.2-s loop) is measured alongside.
Run: tools/with-browser.sh python3 tests/e2e/ex_b_crowd.py   Output: tests/out/exb/ex_b_crowd.json. MIT."""
import json
import math
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import harness  # noqa: E402

OUT = harness.OUT / 'exb'

MEASURE = """async ([i, hp]) => {
  const E = ES.engine, A = ES.audio;
  const spec = E.items.seek.make(ES.core.rng('crowd-e2e:' + i), { dials: { snr: 4, decoys: 2, size: 1, gap: 1 }, focus: 'snr' },
    { breadth: 0.9, playerSeed: 'crowd-e2e', packs: 'all', headphones: hp });
  const L = JSON.parse(JSON.stringify(spec.audio.live)); L.radius = 10; L.minDist = 1; L.spatial = hp ? 'hrtf' : 'ild'; L.seed = 'crowd-e2e:' + i;
  const b = L.bed, out = { kind: b.kind, style: b.style, seats: (b.seats || []).length, clips: (b.seats || []).reduce((a, s) => a + s.length, 0) };
  let t0 = performance.now(); const sc = A.live.scene(L); await sc.prepare(); out.prepareMs = Math.round(performance.now() - t0);
  t0 = performance.now(); await sc.start(); out.startMs = Math.round(performance.now() - t0);
  await new Promise((r) => setTimeout(r, 400));
  const st = sc.state(); out.started = st.started && !st.stopped; out.seatSec = st.sec.seats; out.seatLen = st.seatLen; out.sr = st.sr;
  sc.stop();
  // the 1.0 mix of the same talkers: one clip each, looped in 8.2 s
  if (b.kind === 'seats') {
    const L0 = JSON.parse(JSON.stringify(L)); L0.bed = { kind: b.style === 'rev' ? 'rev' : b.style === 'mod' ? 'mod' : 'babble', clips: b.seats.map((s) => s[0]), db: 0 };
    if (b.style === 'mod') { L0.bed.env = 'babble'; L0.bed.depth = 1; }
    L0.seed = L.seed + ':old'; t0 = performance.now(); const s0 = A.live.scene(L0); await s0.prepare(); out.oldPrepareMs = Math.round(performance.now() - t0);
  }
  return out;
}"""


def lcm(a, b):
    return a * b // math.gcd(a, b)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rep = harness.Checks('ex_b_crowd')
    res = {}
    with harness.browser_lock(), sync_playwright() as pw, harness.http_server() as base:
        b = harness.launch(pw)
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(base + '/index.html')
        pg.wait_for_function("() => !!(window.ES && ES.engine && ES.engine.items && ES.engine.items.seek && ES.audio && ES.audio.live && ES.core.loader)", timeout=60000)
        # every training pack in first (later packs load on demand; here before the clock starts)
        pg.evaluate("""async () => { const P = ES.data.packs; await ES.core.loader.ensure(Object.keys(P).filter((n) => P[n].stage !== 'lab')); await ES.audio.ctx.unlock(1500); }""")
        cdp = pg.context.new_cdp_session(pg)
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        rows = []
        for i in range(6):
            rows.append(pg.evaluate(MEASURE, [i, i % 2 == 1]))
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
        b.close()
        res['scenes'] = rows
        res['errors'] = errs
    crowd = [r for r in rows if r['kind'] == 'seats']
    rep.ok(len(crowd) == len(rows) and {r['style'] for r in crowd} >= {'babble'}, 'every scene has a crowd of talkers’ loops', [(r['kind'], r.get('style')) for r in rows])
    for k, r in enumerate(crowd):
        lens = r['seatLen'] or []
        sec = [n / r['sr'] for n in lens]
        two = sorted(lens)[:2]
        period = lcm(two[0], two[1]) / r['sr'] if len(two) == 2 else 0
        rep.ok(3 <= len(lens) <= 8 and len(set(lens)) == len(lens) and min(sec) >= 8 and period > 600,
               'scene %d (%s): %d talkers, loops %s s, the two shortest line up again after %.0f s' % (k, r['style'], len(lens), ', '.join('%.1f' % x for x in sec), period),
               json.dumps(r)[:300])
        rep.ok(r['started'], 'scene %d plays' % k, json.dumps(r)[:300])
    cold = crowd[0]['prepareMs'] if crowd else None
    later = sorted(r['prepareMs'] for r in crowd[1:])
    warm = later[len(later) // 2] if later else None
    start = max(r['startMs'] for r in crowd) if crowd else None
    rep.ok(cold is not None and cold <= 3000, 'prepare under 4x throttling, first scene (clips decoded cold): %s ms (1.0 mix: %s ms)' % (cold, crowd[0].get('oldPrepareMs') if crowd else None))
    rep.ok(warm is not None and warm <= 1000 and later[-1] <= 3000, 'prepare under 4x throttling, later scenes: median %s ms, at most %s ms (each: %s)' % (warm, later[-1] if later else None, [r['prepareMs'] for r in crowd[1:]]))
    rep.ok(start is not None and start <= 250, 'start once prepared under 4x throttling: at most %s ms' % start)
    rep.ok(not res['errors'], 'no page errors', res['errors'][:3])
    (OUT / 'ex_b_crowd.json').write_text(json.dumps(res, indent=1), encoding='utf-8')
    for ok, name, detail in rep.items:
        print(('PASS ' if ok else 'FAIL ') + name + (' — ' + detail if detail else ''))
    print('ex_b_crowd: %d checks, %d failed' % (len(rep.items), len(rep.failed)))
    sys.exit(1 if rep.failed else 0)


if __name__ == '__main__':
    main()
