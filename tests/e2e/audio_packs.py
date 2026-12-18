#!/usr/bin/env python3
"""Browser checks of js/audio on the real packs (Chromium via Playwright; brief m23-audio). Run in a browser slot:
    tools/with-browser.sh python3 tests/e2e/audio_packs.py [--quick] [--measure]
audio_render.py runs the checks (not --measure) at its end, so `run_all.py --only=audio` covers them.
Checks: (1) every measured room response (16-bit PCM WAV, pack 'rooms') decodes: the assets' JS reader and the
browser's decodeAudioData give the same samples (Chromium scales positive 16-bit samples by 1/32767, the reader and
tools/audio by 1/32768: a difference under 1e-4 of a step), in the default headless shell and in the full Chromium
build when it starts; (2) room.ir renders: the delivered DRR (NumPy on the stems) is the manifest's DRR at the
measured distance, 6 dB less at twice the distance; report.rt60, drrDb and ir; a babble bed in a measured room keeps
its SNR; (3) 60-s beds: kept as 16-bit samples (1.92 MB each), decoded once, an excerpt as rendered equals one cut
from decodeAudioData's floats to >= 70 dB under the bed's RMS, and speech leaves the cache before beds.
--measure: decode time and memory under 4x CPU throttling: 60-s beds (cold, one at a time), and a simulated first
session (the engine's own first-session plan on the real data, every trial's clips loaded in order the way the
renderer loads them), with the cache's bytes, the JS heap and the renderer process's resident memory. MIT licence."""
import json
import os
import pathlib
import subprocess
import sys
import time

import numpy as np
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import audio_p56 as M  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
PAGE = ROOT / 'tests' / 'e2e' / 'audio_page.html'
OUT = ROOT / 'tests' / 'out'
TOL = 0.25
results = []
BED = 'ms-snsd.demand.bed.cafe-1'          # pack beds-a ('first')
BEDS_A = ['ms-snsd.demand.bed.cafe-1', 'ms-snsd.demand.bed.living-1', 'ms-snsd.freesound.bed.babble-1']


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print('%s  %s  %s' % ('PASS' if ok else 'FAIL', name, detail), flush=True)


def open_page(browser, packs=('rooms', 'beds-a')):
    """The audio test page (file://, js/audio as index.html loads it) with the real manifest and the given packs."""
    pg = browser.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(PAGE.as_uri())
    pg.add_script_tag(path=str(ROOT / 'data' / 'manifest.js'))
    for p in packs:
        pg.add_script_tag(path=str(ROOT / 'audio' / ('pack-%s.js' % p)))
    return pg, errors


WAV_JS = '''async () => {
  const P = ES.packs.rooms, ids = Object.keys(P).sort(), out = [], A = ES.audio.assets;
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  for (const id of ids) {
    const u = bytes(P[id]), js = A._wavRead(u).chs[0];
    const nb = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(u.buffer.slice(0)), nat = nb.getChannelData(0);
    // negative samples: v / 32768 in both; positive: the reader v / 32768, Chromium v / 32767 (or the same)
    let maxd = 0, neg = 0, pos = 0, other = 0;
    for (let i = 0; i < Math.min(js.length, nat.length); i++) {
      const d = Math.abs(js[i] - nat[i]); if (d > maxd) maxd = d;
      if (js[i] <= 0) { if (nat[i] !== js[i]) neg++; }
      else if (nat[i] !== js[i]) { const v = Math.round(js[i] * 32768); if (nat[i] === Math.fround(v / 32767) || nat[i] === Math.fround(v * Math.fround(1 / 32767))) pos++; else other++; }
    }
    out.push({ id, js: js.length, nat: nat.length, sr: nb.sampleRate, maxd, neg, pos, other });
  }
  const w0 = A.stats().wav, t0 = performance.now(), recs = await Promise.all(ids.map((id) => A.clip(id)));
  return { out, wav: A.stats().wav - w0, ms: performance.now() - t0, lens: recs.map((r) => r.len) }; }'''


def run_wav(browser, label):
    pg, errors = open_page(browser, ('rooms',))
    r = pg.evaluate(WAV_JS)
    worst = max(o['maxd'] for o in r['out'])
    neg, pos, other = (sum(o[k] for o in r['out']) for k in ('neg', 'pos', 'other'))
    same_len = all(o['js'] == o['nat'] and o['sr'] == 16000 for o in r['out'])
    check('%s: all 20 room responses decode; JS reader = decodeAudioData (lengths, 16 kHz, every sample)' % label,
          len(r['out']) == 20 and same_len and neg == 0 and other == 0 and worst <= 3.1e-5,
          'negative samples identical; %d positive samples at v/32767 instead of v/32768 (max |diff| %.2e)' % (pos, worst))
    check('%s: the assets layer reads the WAV clips in JS (no decodeAudioData)' % label, r['wav'] == 20 and len(r['lens']) == 20,
          'wav %d, %.1f ms for 20 responses' % (r['wav'], r['ms']))
    check('%s: no page errors (WAV)' % label, not errors, '; '.join(errors[:3]))
    pg.close()


def stems(s):
    return np.vstack([M.f32(c) for c in s['ch']])


def drr_of(out):
    d = r = 0.0
    for s in out['stemList']:
        if s['role'] == 'target':
            e = M.energy(stems(s))
            if s['kind'] == 'dir':
                d += e
            elif s['kind'] == 'rev':
                r += e
    return 10 * np.log10(d / r)


def run_rooms(browser, quick):
    pg, errors = open_page(browser, ('rooms',))
    man = pg.evaluate('() => { const c = ES.data.manifest.clips, o = {}; for (const id in c) if (c[id].kind === "rir" && !(c[id].room && c[id].room.synthetic)) o[id] = c[id]; return o; }')  # measured rooms only (1.2: rooms2 is simulated and web-only)
    ids = sorted(man)
    if quick:  # one response of each room type
        seen, pick = set(), []
        for i in ids:
            t = man[i]['room']['type']
            if t not in seen:
                seen.add(t); pick.append(i)
        ids = pick
    worst = worst2 = 0.0
    bad = []
    for id in ids:
        c = man[id]
        audio = {'spatial': 'mono', 'room': {'ir': id}, 'parts': [{'clip': 'fx.a.phrase.one', 'at': 0.2, 'db': 0, 'role': 'target', 'room': True}]}
        out = pg.evaluate('a => T.run({audio: a}, {seed: 3, stems: "all"})', audio)
        rep = out['report']
        d = drr_of(out)
        worst = max(worst, abs(d - c['drr']))
        ok = (abs(d - c['drr']) <= TOL and abs(rep['drrDb'] - c['drr']) <= 0.011 and abs(rep['rt60'] - c['rt60']) <= 0.006
              and rep['ir']['ids'] == [id] and rep['ir']['from'] == 'manifest' and abs(rep['ir']['dist'] - c['room']['dist']) < 1e-6
              and abs(rep['parts'][0]['dist'] - c['room']['dist']) < 1e-6 and not rep['warnings'])
        far = dict(audio, room={'ir': id, 'dist': 2 * c['room']['dist']})
        out2 = pg.evaluate('a => T.run({audio: a}, {seed: 3, stems: "all"})', far)
        air = out2['report']['parts'][0].get('airDb') or 0
        d2 = drr_of(out2)
        worst2 = max(worst2, abs(d2 - (c['drr'] - 6.0206 + air)))
        ok = ok and abs(d2 - (c['drr'] - 6.0206 + air)) <= TOL and abs(out2['report']['drrDb'] - (c['drr'] - 6.02)) <= 0.011
        if not ok:
            bad.append({'id': id, 'drr': round(d, 3), 'want': c['drr'], 'report': {k: rep[k] for k in ('drrDb', 'rt60', 'dc', 'warnings')}, 'ir': rep['ir'],
                        'far': round(d2, 3), 'air': air})
    check('room.ir: %d measured rooms deliver the manifest DRR at the measured distance, 6 dB less at twice it; report rt60, drrDb, ir' % len(ids),
          not bad, 'worst |DRR - manifest| %.3f dB, at twice the distance %.3f dB %s' % (worst, worst2, json.dumps(bad[:2])))
    # a babble bed in a measured room (reverberated through the response) and ild
    bab = ['fx.bab%d.sentence.long' % i for i in range(4)]
    audio = {'spatial': 'ild', 'room': {'ir': 'air.aachen.rir.lecture-3'},
             'parts': [{'clip': 'fx.b.phrase.one', 'at': 0.3, 'db': 0, 'role': 'target', 'room': True, 'az': 20}],
             'beds': [{'kind': 'babble', 'clips': bab, 'db': -4, 'room': True}]}
    out = pg.evaluate('a => T.run({audio: a}, {seed: 8})', audio)
    rep, sr = out['report'], out['sr']
    a, b = int(round(rep['span'][0] * sr)), int(round(rep['span'][1] * sr))
    st = {k: np.vstack([M.f32(c) for c in v]) for k, v in out['stems'].items()}
    snr = M.active_db(st['target'], sr) - M.rms_db(st['bed'], a, b)
    check('room.ir + babble bed in the room (ild): SNR 4 dB, no warnings', abs(snr - 4) <= TOL and abs(rep['snrDb'] - snr) <= TOL and not rep['warnings'],
          'measured %.3f, report %.2f, %s' % (snr, rep['snrDb'], rep['warnings']))
    check('no page errors (rooms)', not errors, '; '.join(errors[:3]))
    pg.close()


BEDS_JS = '''async ([id, off, others]) => {
  const A = ES.audio, real = A.assets, D = A.dsp, out = {};
  const spec = { spatial: 'mono', parts: [{ clip: 'fx.a.phrase.one', at: 0.2, db: 0, role: 'target' }], beds: [{ kind: 'ambience', bed: id, db: 0, offset: off }] };
  const s0 = real.stats(), t0 = performance.now(), rec = await real.clip(id);
  out.coldMs = performance.now() - t0; out.rec = { len: rec.len, i16: !!rec.i16, chs: !!rec.chs, lev: rec.lev, scale: rec.scale };
  const s1 = real.stats(); out.bedBytes = s1.beds.bytes - s0.beds.bytes; out.bedN = s1.beds.n;
  const a = await A.render({ audio: spec }, { seed: 5, stems: true });
  const pack = ES.data.manifest.clips[id].pack, u = Uint8Array.from(atob(ES.packs[pack][id]), (c) => c.charCodeAt(0));
  const nat = (await new OfflineAudioContext(1, 1, 16000).decodeAudioData(u.buffer)).getChannelData(0);
  let e = 0, s = 0, ss = 0; const x = rec.x;   // the float copy of the 16-bit samples vs the decoder's floats
  for (let i = 0; i < nat.length; i++) { e += (x[i] - nat[i]) ** 2; s += nat[i] ** 2; }
  out.wholeErrDb = 10 * Math.log10(e / s); out.rmsDb = 10 * Math.log10(s / nat.length);
  const flt = { sampleRate: () => real.sampleRate(), meta: real.meta, samples: (k) => k === id ? Promise.resolve(nat) : real.samples(k),
    level: (k) => k === id ? Promise.resolve(D.rmsDb(nat)) : real.level(k) };
  A.assets = flt; let b; try { b = await A.render({ audio: spec }, { seed: 5, stems: true }); } finally { A.assets = real; }
  e = 0; s = 0;
  for (let c = 0; c < 2; c++) { const p = a.stems.bed[c], q = b.stems.bed[c]; for (let i = 0; i < p.length; i++) { e += (p[i] - q[i]) ** 2; s += q[i] ** 2; } }
  out.excerptErrDb = 10 * Math.log10(e / s); out.snr = [a.report.snrDb, b.report.snrDb]; out.offset = a.report.beds[0].offset;
  const d0 = real.stats().bedDecodes; await A.render({ audio: spec }, { seed: 6 }); out.secondDecodes = real.stats().bedDecodes - d0;
  // speech leaves before beds: a 10-MiB budget (beds may hold 6 MiB = three 60-s beds) and 118 s of babble clips
  real.setLimitBytes(10 * 1048576);
  for (const b2 of others) await real.clip(b2);
  const bab = Object.keys(ES.packs.babble);
  for (const k of bab) await real.clip(k);
  const d1 = real.stats().bedDecodes; for (const b2 of others) await real.clip(b2);
  out.afterChurn = real.stats(); out.redecoded = real.stats().bedDecodes - d1; out.babble = bab.length;
  real.setLimitBytes(40 * 1048576);
  return out; }'''


def run_beds(browser):
    pg, errors = open_page(browser, ('beds-a', 'babble'))
    r = pg.evaluate(BEDS_JS, [BED, 31.25, BEDS_A])
    check('60-s bed: kept as 16-bit samples (1.92 MB), level = RMS', r['rec']['i16'] and not r['rec']['chs'] and r['bedBytes'] == 2 * 60 * 16000
          and abs(r['rec']['lev'] - r['rmsDb']) < 0.01, json.dumps(r['rec']) + ' bytes %d, cold %.0f ms' % (r['bedBytes'], r['coldMs']))
    check('60-s bed: its 16-bit samples equal decodeAudioData\'s floats to >= 70 dB under its RMS; the rendered excerpt too',
          r['wholeErrDb'] < -70 and r['excerptErrDb'] < -70 and abs(r['snr'][0] - r['snr'][1]) < 0.01 and r['offset'] == 31.25,
          'whole %.1f dB, excerpt %.1f dB (16-bit step at the bed\'s peak, %.1f dB over its RMS), snr %s'
          % (r['wholeErrDb'], r['excerptErrDb'], 20 * np.log10(r['rec']['scale'] * 32767) - r['rmsDb'], r['snr']))
    st = r['afterChurn']
    check('beds decoded once a session: a second render decodes nothing; %d babble clips through a 10-MiB budget leave the 3 beds in' % r['babble'],
          r['secondDecodes'] == 0 and r['redecoded'] == 0 and st['beds']['n'] == 3 and st['bytes'] <= 10 * 1048576 and st['evictions'] > 0,
          'beds %s, bytes %d, evictions %d' % (json.dumps(st['beds']), st['bytes'], st['evictions']))
    check('no page errors (beds)', not errors, '; '.join(errors[:3]))
    pg.close()


def run(pw, quick=False):
    """The checks (both Chromium builds for the WAV decode). Returns the failures."""
    b = pw.chromium.launch()
    run_wav(b, 'headless shell ' + b.version)
    run_rooms(b, quick)
    run_beds(b)
    b.close()
    try:
        full = pw.chromium.launch(channel='chromium')
    except Exception as e:  # noqa: BLE001 (a missing build is reported, not failed)
        print('INFO  full Chromium build not available (%s)' % str(e).splitlines()[0], flush=True)
        full = None
    if full:
        run_wav(full, 'Chromium ' + full.version)
        full.close()
    return [r for r in results if not r[1]]


# ---------------- measurements (--measure) ----------------
SESSION_JS = r'''
import { loadEngine } from LOAD_MJS;
const ES = loadEngine({ realData: true }), E = ES.engine, man = ES.data.manifest.clips;
function clipsOf(a) {
  a = a || {}; const ids = [];
  (a.parts || []).forEach((p) => { if (p && p.clip) ids.push(p.clip); });
  (a.beds || []).forEach((b) => { if (!b) return; if (b.kind === 'ambience') ids.push(b.bed || (b.clips && b.clips[0])); else ids.push(...(b.clips || [])); });
  if (a.room && a.room.ir) ids.push(...[].concat(a.room.ir));
  if (a.live) { const l = a.live; [l.target, ...(l.decoys || [])].forEach((v) => v && v.clip && ids.push(v.clip)); if (l.bed) ids.push(...(l.bed.kind === 'ambience' ? [l.bed.bed] : (l.bed.clips || []))); }
  return [...new Set(ids.filter(Boolean))];
}
let now = Date.UTC(2026, 11, 1, 18, 0, 0);
const lr = E.learner.create(null, () => now); lr.state.seed = 'measure';
const plan = E.planner.session({ learner: lr, log: { sessions: [] }, now, mode: 'edge', rng: ES.core.rng('measure-plan') });
const trials = [];
for (const st of plan.sets) {
  const sc = E.flow.start(st.exId, { mode: 'edge', learner: lr, seed: 'measure:' + st.exId + ':' + trials.length, headphones: false, kind: st.kind, hint: st.hint, avoidVoices: st.avoidVoices, trials: st.trials, role: st.role });
  let spec;
  while ((spec = E.flow.next(sc))) {
    const k = trials.length % 3, picks = (spec.question && spec.question.slots || []).map((s) => k ? String(s.answer) : String((s.options || [])[0]));
    trials.push({ ex: st.exId, ids: clipsOf(spec.audio) });
    now += 7000;
    const ans = E.flow.answer(sc, spec, { picks });
    if (!(ans.result && ans.result.prop === 1)) ((spec.feedback && spec.feedback.replays) || []).forEach((r) => { if (r && r.audio && r.audio !== spec.audio) trials.push({ ex: st.exId, replay: true, ids: clipsOf(r.audio) }); });
    if (ans.listen) { const blk = E.flow.listen(sc); if (blk && blk.n) { blk.items.forEach((it) => trials.push({ ex: st.exId, listen: true, ids: clipsOf(it.audio) })); E.flow.heard(sc, blk, blk.n); } }
  }
  E.flow.end(sc);
}
const packs = [...new Set(trials.flatMap((t) => t.ids).map((id) => man[id] && man[id].pack).filter(Boolean))];
console.log(JSON.stringify({ sets: plan.sets.map((s) => s.exId), trials, packs }));
'''


def first_session():
    js = SESSION_JS.replace('LOAD_MJS', json.dumps((ROOT / 'tests' / 'sim' / 'load.mjs').as_uri()))
    r = subprocess.run(['node', '--input-type=module', '-e', js], cwd=str(ROOT), capture_output=True, text=True, timeout=600)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout.strip().splitlines()[-1])


def renderer_rss(cdp):
    """Resident memory (MB) of the largest renderer process (the test page's), from /proc."""
    best = 0
    for p in cdp.send('SystemInfo.getProcessInfo')['processInfo']:
        if p.get('type') != 'renderer':
            continue
        try:
            for line in open('/proc/%d/status' % p['id']):
                if line.startswith('VmRSS:'):
                    best = max(best, int(line.split()[1]) / 1024)
        except OSError:
            pass
    return best


MEASURE_BEDS_JS = '''async (ids) => {
  const A = ES.audio.assets, out = [];
  for (const id of ids) {
    const pack = ES.data.manifest.clips[id].pack, u = Uint8Array.from(atob(ES.packs[pack][id]), (c) => c.charCodeAt(0));
    let t0 = performance.now();
    await new OfflineAudioContext(1, 1, 16000).decodeAudioData(u.buffer);
    const nativeMs = performance.now() - t0, s0 = A.stats();
    t0 = performance.now();
    await A.clip(id);
    const s1 = A.stats();
    out.push({ id, nativeMs, clipMs: performance.now() - t0, syncMs: s1.syncMs - s0.syncMs, bytes: s1.beds.bytes - s0.beds.bytes });
  }
  return out; }'''

SESSION_PAGE_JS = '''async (trials) => {
  const A = ES.audio.assets, per = [], t00 = performance.now();
  if (window.gc) window.gc();
  const heap0 = performance.memory ? performance.memory.usedJSHeapSize : null;
  let maxBytes = 0, peakHeap = 0;
  for (let i = 0; i < trials.length; i++) {
    const t = trials[i], s0 = A.stats(), t0 = performance.now();
    await Promise.all(t.ids.map((id) => A.clip(id)));
    const s1 = A.stats(), ms = performance.now() - t0;
    per.push({ ms, decodes: s1.decodes - s0.decodes, bed: t.ids.some((id) => ES.data.manifest.clips[id].kind === 'bed'), ex: t.ex });
    maxBytes = Math.max(maxBytes, s1.bytes);
    if (performance.memory) peakHeap = Math.max(peakHeap, performance.memory.usedJSHeapSize);
  }
  return { per, totalMs: performance.now() - t00, stats: A.stats(), heap0, peakHeap, maxBytes }; }'''


def measure(pw):
    sess = first_session()
    trials = [t for t in sess['trials'] if t['ids']]
    allpacks = sorted(p.name[5:-3] for p in (ROOT / 'audio').glob('pack-*.js'))
    b = pw.chromium.launch(args=['--js-flags=--expose-gc', '--enable-precise-memory-info'])
    bcdp = b.new_browser_cdp_session()
    report = {'when': time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()), 'cpus': os.cpu_count(), 'load': os.getloadavg()[0], 'chromium': b.version}
    # 1. 60-s beds, cold, one at a time (16 kbps MP3 -> 16 kHz floats -> 16-bit)
    pg, errors = open_page(b, ('beds-a', 'beds'))
    cdp = pg.context.new_cdp_session(pg)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    beds = pg.evaluate('() => Object.keys(ES.data.manifest.clips).filter((id) => ES.data.manifest.clips[id].kind === "bed" && ES.data.manifest.clips[id].dur >= 60).sort()')
    pg.evaluate('ids => ES.audio.assets.clip(ids[0])', beds[-1:])  # warm-up (JIT, decoder)
    r = pg.evaluate(MEASURE_BEDS_JS, beds[:6])
    report['bed60'] = {'n': len(r), 'nativeMs': [round(x['nativeMs']) for x in r], 'clipMs': [round(x['clipMs']) for x in r],
                       'syncMs': [round(x['syncMs'], 1) for x in r], 'bytes': r[0]['bytes']}
    pg.close()
    # 2. first session: every pack loaded (as in the single offline file), the engine's first-session trials in order
    pg, errors = open_page(b, allpacks)
    cdp = pg.context.new_cdp_session(pg)
    pg.evaluate('() => window.gc && window.gc()')
    rss0 = renderer_rss(bcdp)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    r = pg.evaluate(SESSION_PAGE_JS, trials)
    rss1 = renderer_rss(bcdp)
    gc_heap = '() => { if (window.gc) window.gc(); return performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null; }'
    heap1 = pg.evaluate(gc_heap)
    rss2 = renderer_rss(bcdp)
    pg.evaluate('() => ES.audio.assets.clear()')
    heap2 = pg.evaluate(gc_heap)
    rss3 = renderer_rss(bcdp)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    per = r['per']
    ms = sorted(p['ms'] for p in per)
    first_bed = [p['ms'] for p in per if p['bed']][:1]
    report['session'] = {
        'sets': sess['sets'], 'trials': len(trials), 'scored': len([t for t in trials if not t.get('replay') and not t.get('listen')]),
        'clips': len({i for t in trials for i in t['ids']}), 'packs': len(sess['packs']),
        'decodes': r['stats']['decodes'], 'bedDecodes': r['stats']['bedDecodes'], 'evictions': r['stats']['evictions'],
        'decodeWallMs': round(r['stats']['decodeMs']), 'syncMs': round(r['stats']['syncMs']), 'loadMsTotal': round(r['totalMs']),
        'perTrialMs': {'median': round(ms[len(ms) // 2], 1), 'p90': round(ms[int(0.9 * len(ms))], 1), 'max': round(ms[-1], 1),
                       'firstWithBed': round(first_bed[0], 1) if first_bed else None},
        'cacheMB': {'end': round(r['stats']['bytes'] / 1048576, 2), 'max': round(r['maxBytes'] / 1048576, 2), 'beds': r['stats']['beds']},
        'heapMB': {'before': round((r['heap0'] or 0) / 1048576, 1), 'peak': round((r['peakHeap'] or 0) / 1048576, 1),
                   'afterGc': round(heap1 or 0, 1), 'cacheCleared': round(heap2 or 0, 1)},
        'rssMB': {'packsLoaded': round(rss0), 'afterSession': round(rss1), 'afterGc': round(rss2), 'cacheCleared': round(rss3)},
        'pageErrors': errors[:3]}
    pg.close()
    b.close()
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'audio_measure.json').write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1), flush=True)
    return report


def main():
    with sync_playwright() as pw:
        if '--measure' in sys.argv:
            measure(pw)
            return 0
        bad = run(pw, '--quick' in sys.argv)
    print('\n%d checks, %d failed' % (len(results), len(bad)))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
