"""1.1 D1 lazy packs (PLAN-v1.1 D1; brief docs/dev/briefs/m4-ui.md task 1). Checks:
  1. A new player's first session on a server that serves like GitHub Pages (gzip for text, Last-Modified and 304,
     max-age 600), with the service worker forced on: bytes on the wire from the first request until the first set's
     third answer and the worker's install are ≤ 3.95 MB (1.2.1; 3.9 MB in 1.2, 3.6 MB in 1.1), and no pack staged 'later' or 'lab' is requested.
  2. A returning player's set that reads later packs: "Loading sounds…" (the server holds those packs 1.2 s) shows
     before the first trial, no trial view or sound while it shows, each pack is requested once, then the trial plays.
  3. A pack that cannot be had: the card says so with Try again and Skip this set; Skip passes the set over; a
     second set's Try again succeeds once the pack is back.
  4. A tutorial waits for its packs too ("Loading sounds…" before its first step).
  5. After the first session ends, the worker keeps every lazy pack (cache), and a later visit loads one offline.
  6. file:// multi-file build: a lazy pack arrives by script tag; the single file has every pack at load and the
     loader never injects a script.
  7. RV11-code H1: a returning player's session through every exercise, then a Daily minute and a yardstick, on a
     server that holds every lazy pack 0.4 s and with no service worker: every pack load that starts while a set runs
     with a trial on screen (or after its first trial) is counted, and there must be none; the gate loads before.
Run: tools/with-browser.sh python3 tests/e2e/run_all.py packs     Outputs: tests/out/packs/*.png. MIT licence."""
import email.utils
import functools
import gzip
import hashlib
import http.server
import os
import pathlib
import subprocess
import threading
import time

from harness import ROOT, OUT, Checks, new_tab, file_url, wait_ready, close_sheets, wait_state, answer_current, preset

TEXT = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json',
        '.json': 'application/json', '.svg': 'image/svg+xml'}
BIN = {'.png': 'image/png', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'}
TUTORIALS = {k: True for k in ('crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'demo')}
LIMIT = 3_950_000                     # first session, compressed (brief fix3-core: ≤ 3.6 MB; 1.2: 3.9 MB; 1.2.1: 3.95 MB, lead 2026-12-22, DECISIONS)


class Pages:
    """A static server like GitHub Pages: gzip for text (when asked), ETag and Last-Modified with 304 answers,
    Cache-Control max-age=600. It logs every response (path, status, bytes on the wire) and can hold or refuse paths."""
    def __init__(self, root=ROOT):
        self.root, self.log, self.hold, self.refuse, self.lock = root, [], {}, set(), threading.Lock()
        self._gz = {}
        srv = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, *a):
                pass

            def do_GET(self):
                srv.serve(self)

        self.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.base = f'http://127.0.0.1:{self.srv.server_address[1]}'
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def body(self, path, gz):
        data = path.read_bytes()
        if not gz:
            return data
        key = (str(path), path.stat().st_mtime)
        if key not in self._gz:
            self._gz[key] = gzip.compress(data, 6, mtime=0)
        return self._gz[key]

    def serve(self, h):
        rel = h.path.split('?', 1)[0].lstrip('/') or 'index.html'
        if rel.endswith('/'):
            rel += 'index.html'
        path = (self.root / rel).resolve()
        delay = self.hold.get(rel, 0)
        if delay:
            time.sleep(delay)
        if rel in self.refuse or not str(path).startswith(str(self.root)) or not path.is_file():
            h.send_response(404)
            h.send_header('Content-Length', '0')
            h.end_headers()
            self.note(rel, 404, 0, 120)
            return
        ext = path.suffix.lower()
        mtime = path.stat().st_mtime
        etag = '"' + hashlib.sha1(f'{path}:{mtime}'.encode()).hexdigest()[:16] + '"'
        lastmod = email.utils.formatdate(mtime, usegmt=True)
        if h.headers.get('If-None-Match') == etag or (not h.headers.get('If-None-Match') and h.headers.get('If-Modified-Since') == lastmod):
            h.send_response(304)
            h.send_header('ETag', etag)
            h.send_header('Cache-Control', 'max-age=600')
            h.end_headers()
            self.note(rel, 304, 0, 160)
            return
        gz = ext in TEXT and 'gzip' in (h.headers.get('Accept-Encoding') or '')
        data = self.body(path, gz)
        h.send_response(200)
        h.send_header('Content-Type', TEXT.get(ext) or BIN.get(ext) or 'application/octet-stream')
        if gz:
            h.send_header('Content-Encoding', 'gzip')
            h.send_header('Vary', 'Accept-Encoding')
        h.send_header('Content-Length', str(len(data)))
        h.send_header('ETag', etag)
        h.send_header('Last-Modified', lastmod)
        h.send_header('Cache-Control', 'max-age=600')
        h.end_headers()
        try:
            h.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass
        self.note(rel, 200, len(data), 300, path.stat().st_size)

    def note(self, rel, status, nbytes, head, raw=0):
        with self.lock:
            self.log.append({'path': rel, 'status': status, 'bytes': nbytes + head, 'raw': raw, 't': time.time()})

    def total(self, since=0):
        with self.lock:
            return sum(x['bytes'] for x in self.log[since:]), sum(x['raw'] for x in self.log[since:])

    def paths(self, prefix=''):
        with self.lock:
            return [x['path'] for x in self.log if x['path'].startswith(prefix)]

    def stop(self):
        self.srv.shutdown()
        self.srv.server_close()


def lazy_packs():
    out = subprocess.run(['node', 'tools/build-index.mjs', '--lazy'], cwd=str(ROOT), capture_output=True, text=True, check=True).stdout
    return {ln.split('\t')[0]: ln.split('\t')[1] for ln in out.strip().splitlines() if ln}


def errors(c, tab, tag):
    mine, other = tab.split()
    c.ok(not mine, f'{tag}: no page errors from shell files', mine[:5])
    for who, text in other:
        c.warn(f'{tag}: error from {who}: {text}')


def play_answers(pg, n, timeout=30000):
    done = 0
    for _ in range(n):
        try:
            wait_state(pg, 'answer', timeout)
        except Exception:
            break
        answer_current(pg, True)
        wait_state(pg, 'feedback', 8000)
        done += 1
        pg.click('[data-next]')
    return done


def snapshot():
    """A copy of the site (every file the worker lists, sw.js regenerated for the copy), so other builders' edits
    on disk never change a byte between the worker's list and what the server sends (as tests/e2e/pwa.py does)."""
    import shutil
    import tempfile
    dst = pathlib.Path(tempfile.mkdtemp(prefix='earshot-packs-'))
    files = subprocess.run(['node', 'tools/build-sw.mjs', '--list'], cwd=str(ROOT), capture_output=True, text=True, check=True).stdout.split()
    for rel in files + ['sw.js']:
        (dst / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / rel, dst / rel)
    subprocess.run(['node', 'tools/build-sw.mjs', '--root', str(dst)], cwd=str(ROOT), capture_output=True, text=True, check=True)
    return dst


def first_session(h, c, lazy):
    site = snapshot()
    srv = Pages(site)
    try:
        tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True, config={'pwa': True},
                      init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': TUTORIALS}}))
        pg = tab.page
        pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
        wait_ready(pg, 60000)
        close_sheets(pg)
        # the real planner; sets of custom views (Seek's scene) are left out, as in shell_real
        pg.evaluate("""() => { const P = ES.engine.planner, orig = P.session; P.session = function () { const p = orig.apply(P, arguments);
          if (p && p.sets) p.sets = p.sets.filter(s => !(ES.ex[s.exId] && ES.ex[s.exId].view === 'custom')); return p; }; }""")
        pg.click('[data-start]')
        pg.wait_for_function("() => ES.ui.session.active()", timeout=10000)
        plan = pg.evaluate("() => { const S = ES.ui.session.state(); return { sets: S.sets.map(s => [s.exId, s.plan.packs]), demo: S.demo }; }")
        c.ok(not plan['demo'] and plan['sets'], 'first session: a real plan', plan)
        c.ok(all(p == 'first' for _, p in plan['sets']), "first session: every set is planned in the 'first' phase", plan)
        n = play_answers(pg, 3)
        c.eq(n, 3, 'first session: three answers in the first set')
        gate = pg.evaluate("() => !!document.querySelector('[data-pack-gate]')")
        c.ok(not gate, 'first session: no "Loading sounds…" (everything it needs came with the page)')
        st = None
        for _ in range(60):
            st = pg.evaluate("""async () => { const r = await navigator.serviceWorker.getRegistration(); return r && r.active ? r.active.state : null; }""")
            if st == 'activated':
                break
            pg.wait_for_timeout(500)
        c.eq(st, 'activated', 'first session: the worker installed and activated during it')
        pg.wait_for_timeout(1000)
        wire, raw = srv.total()
        later = [p for p in srv.paths('audio/') if p in lazy.values()]
        c.ok(not later, 'first session: no later or Lab pack was requested', later)
        c.ok(wire <= LIMIT, f'first session: {wire / 1e6:.2f} MB on the wire (≤ {LIMIT / 1e6:.2f} MB; {raw / 1e6:.2f} MB of files before gzip)', wire)
        cached = pg.evaluate("""async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(r.url); return out; }""")
        c.ok(not any(('/' + f) in u for f in lazy.values() for u in cached), 'first session: the worker cached no lazy pack yet', len(cached))
        # 5. after the session: the worker keeps every lazy pack; a later visit loads one offline
        pg.evaluate("() => { ES.ui.session.endSetEarly(); ES.ui.session.finish(); }")     # a logged session (three answers)
        ok = False
        for _ in range(80):
            fs = pg.evaluate("() => ES.core.pwa.state().filled")
            if fs:
                ok = True
                break
            pg.wait_for_timeout(500)
        c.ok(ok, 'after the session: the worker was asked to keep the lazy packs, and answered', pg.evaluate("() => ES.core.pwa.state()"))
        cached = pg.evaluate("""async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(r.url); return out; }""")
        missing = [f for f in lazy.values() if not any(u.endswith('/' + f) for u in cached)]
        c.ok(not missing, 'after the session: every lazy pack is in the worker cache', missing)
        c.ok(srv.paths('').count('audio/pack-repair.js') <= 1, 'after the session: each lazy pack was fetched once', srv.paths('').count('audio/pack-repair.js'))
        pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
        wait_ready(pg, 60000)
        srv.refuse = set(lazy.values())                         # the network no longer has them: the cache must
        before = len(srv.log)
        res = pg.evaluate("() => ES.core.loader.pack('repair').then(r => ({ ok: true, r }), e => ({ ok: false, e: String(e) }))")
        c.ok(res.get('ok'), 'a later visit: a lazy pack loads from the worker cache', res)
        c.ok('audio/pack-repair.js' not in [x['path'] for x in srv.log[before:]], 'a later visit: the pack did not touch the network')
        bad = [x['path'] for x in srv.log if x['status'] == 404 and x['path'] not in srv.refuse]
        c.ok(not bad, 'first session: every request found its file', bad)
        errors(c, tab, 'first session')
        pg.context.close()
    finally:
        srv.stop()
        import shutil
        shutil.rmtree(site, ignore_errors=True)


def returning(h, c, lazy):
    """2–4: a player who began on an earlier day; Repair reads later packs."""
    srv = Pages()
    try:
        held = ['audio/pack-repair.js', 'audio/pack-natural.js', 'audio/pack-beds.js']
        for p in held:
            srv.hold[p] = 1.2
        tab = new_tab(h.browser, viewport=(360, 640), real=True, touch=True,
                      init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': TUTORIALS}}))
        pg = tab.page
        pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
        wait_ready(pg, 60000)
        close_sheets(pg)
        need = pg.evaluate("() => ES.ui.packGate.missing({ exId: 'repair', plan: { packs: 'all' } })")
        c.ok('repair' in need, "returning: Repair's set needs packs that are not loaded", need)
        # watch the screen from now on: was a trial on screen, or a sound playing, while the card showed?
        pg.evaluate("""() => { window.__gate = { seen: 0, overlap: 0 }; const tick = () => {
            const g = document.querySelector('[data-pack-gate]'), t = document.querySelector('.trial-body');
            if (g) { __gate.seen++; if (t || (ES.ui.isQuiet && ES.ui.isQuiet())) __gate.overlap++; }
            requestAnimationFrame(tick); }; tick(); }""")
        pg.evaluate("() => { ES.ui.sound.unlock(); ES.ui.session.start({ sets: [{ exId: 'repair', trials: 2, packs: 'all' }, { exId: 'far', trials: 1, packs: 'all' }] }); }")
        pg.wait_for_selector('[data-pack-gate="loading"]', timeout=5000)
        txt = pg.inner_text('[data-pack-gate]')
        c.ok('Loading sounds' in txt and 'MB' in txt, 'returning: "Loading sounds…" with the size before the first trial', txt)
        pg.screenshot(path=str(OUT / 'packs' / 'gate-360.png'))
        n = play_answers(pg, 2, 40000)
        c.eq(n, 2, 'returning: the set plays once its sounds are in')
        g = pg.evaluate('window.__gate')
        c.ok(g['seen'] > 0 and g['overlap'] == 0, 'returning: no trial and no sound while the card showed', g)
        # fix4-ui: the packs the gate named for the Repair set (the data decides which: fix round 4 left 'natural' out),
        # each requested once and reported loaded
        counts = {n: srv.paths('').count('audio/pack-' + n + '.js') for n in need}
        c.ok(counts and all(v == 1 for v in counts.values()), 'returning: each pack the gate named was requested once', counts)
        st = pg.evaluate("() => ES.core.loader.stats()")
        c.ok(all(n in st['loaded'] for n in need), 'returning: the loader reports them loaded', [need, st])
        errors(c, tab, 'returning')
        pg.context.close()

        # 3. a pack that cannot be had: Skip passes the set over; the next set's Try again works once it is back
        srv.hold = {}
        srv.refuse = {'audio/pack-echo.js'}
        tab = new_tab(h.browser, viewport=(360, 640), real=True, touch=True,
                      init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': TUTORIALS}}))
        pg = tab.page
        pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
        wait_ready(pg, 60000)
        close_sheets(pg)
        pg.evaluate("() => ES.ui.session.start({ sets: [{ exId: 'echo', trials: 1, packs: 'all' }, { exId: 'echo', trials: 1, packs: 'all' }] })")
        pg.wait_for_selector('[data-pack-gate="failed"]', timeout=15000)
        txt = pg.inner_text('[data-pack-gate]')
        c.ok('could not be loaded' in txt, 'failed pack: the card says the sounds could not be loaded', txt)
        c.ok(pg.locator('[data-gate-retry]').count() == 1 and pg.locator('[data-gate-skip]').count() == 1, 'failed pack: Try again and Skip this set')
        pg.screenshot(path=str(OUT / 'packs' / 'gate-failed-360.png'))
        pg.click('[data-gate-skip]')
        pg.wait_for_selector('[data-skipped="sounds"]', timeout=5000)
        c.ok(True, 'failed pack: Skip passes the set over ("its sounds could not be prepared")')
        pg.click('[data-next-set]')
        pg.wait_for_selector('[data-pack-gate="failed"]', timeout=15000)
        srv.refuse = set()
        pg.click('[data-gate-retry]')
        n = play_answers(pg, 1, 40000)
        c.eq(n, 1, 'failed pack: Try again loads it once it is back, and the set plays')
        errors(c, tab, 'failed pack')
        pg.context.close()

        # 4. a tutorial waits for its packs
        srv.hold = {'audio/pack-echo.js': 1.0}
        tab = new_tab(h.browser, viewport=(360, 640), real=True, touch=True,
                      init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': {k: v for k, v in TUTORIALS.items() if k != 'echo'}}}))
        pg = tab.page
        pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
        wait_ready(pg, 60000)
        close_sheets(pg)
        pg.evaluate("() => { ES.engine.learner.state.n = 120; ES.engine.learner.state.d0 = 'Sun Nov 29 2026'; ES.engine.learner.save(); }")
        pg.evaluate("() => ES.ui.session.start({ sets: [{ exId: 'echo', trials: 1, packs: 'all' }] })")
        pg.wait_for_function("() => ES.core.router.current().name === 'tutorial'", timeout=8000)
        pg.wait_for_selector('.tut [data-pack-gate]', timeout=5000)
        c.ok(pg.locator('.tut [data-step]').count() == 0, 'tutorial: "Loading sounds…" before its first step')
        pg.wait_for_selector('.tut [data-step]', timeout=20000)
        c.ok(pg.evaluate("() => ES.core.loader.present('echo')"), 'tutorial: its first step shows once the pack is in')
        errors(c, tab, 'tutorial')
        pg.context.close()
    finally:
        srv.stop()


def files(h, c, lazy):
    """6: file:// multi-file and the single file."""
    tab = new_tab(h.browser, viewport=(390, 844), real=True, init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': TUTORIALS}}))
    pg = tab.page
    pg.goto(file_url(), wait_until='domcontentloaded', timeout=90000)
    wait_ready(pg, 60000)
    close_sheets(pg)
    res = pg.evaluate("() => ES.core.loader.pack('rooms').then(r => ({ ok: true, r }), e => ({ ok: false, e: String(e) }))")
    c.ok(res.get('ok') and pg.evaluate("() => !!ES.packs.rooms"), 'file:// multi-file: a lazy pack arrives by script tag', res)
    errors(c, tab, 'file://')
    pg.context.close()
    out = OUT / 'packs' / 'earshot-single.html'
    subprocess.run(['node', 'tools/build-single.mjs', '--out', str(out)], cwd=str(ROOT), capture_output=True, text=True, check=True)
    spy = """window.__inject = 0; (function () { const orig = Node.prototype.appendChild; Node.prototype.appendChild = function (n) {
      if (n && n.tagName === 'SCRIPT' && n.getAttribute && n.getAttribute('data-pack')) window.__inject++; return orig.call(this, n); }; })();"""
    tab = new_tab(h.browser, viewport=(390, 844), real=True, init=spy + preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': TUTORIALS}}))
    pg = tab.page
    pg.goto(out.as_uri())
    wait_ready(pg, 60000)
    close_sheets(pg)
    allin = pg.evaluate("() => Object.keys(ES.data.packs).filter(n => !ES.core.loader.present(n))")
    c.ok(not allin, 'single file: every pack is present at load', allin)
    pg.evaluate("() => ES.ui.session.start({ sets: [{ exId: 'repair', trials: 1, packs: 'all' }] })")
    n = play_answers(pg, 1, 40000)
    c.eq(n, 1, 'single file: a set that reads later packs plays')
    c.eq(pg.evaluate('window.__inject'), 0, 'single file: the loader never injected a script')
    c.eq(pg.evaluate('ES.core.loader.stats().loads'), 0, 'single file: no pack was loaded at run time')
    errors(c, tab, 'single file')
    pg.context.close()


MIDSET = [('crowd', 3), ('far', 3), ('strange', 2), ('repair', 3), ('echo', 1), ('voices', 3), ('conversation', 3), ('seek', 1)]
WATCH = """() => { window.__mid = { first: {}, loads: [] };
  const S = ES.ui.session;
  const cur = () => { try { return S.active() ? S.state().setIndex + ':' + S.state().id : null; } catch (e) { return null; } };
  const mark = () => { const i = cur(); if (i !== null && ES.ui.inSet && document.querySelector('.trial-body') && __mid.first[i] === undefined) __mid.first[i] = performance.now(); };
  new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
  ES.hooks.on('pack:start', (e) => { mark(); const i = cur(), b = document.querySelector('.trial-body'), s = S.active() ? S.currentSet() : null;
    __mid.loads.push({ name: e.name, set: i, ex: s ? s.exId : null, trials: s ? s.results.length : null, inSet: !!ES.ui.inSet,
      body: b ? b.getAttribute('data-state') : null, mid: !!(ES.ui.inSet && i !== null && (b || __mid.first[i] !== undefined)) }); });
}"""


def drive(pg, limit_s=420):
    """Play the running session to its end: right answers, Next, set intros, listen-only blocks, Next set; a Seek set
    is left from the pause sheet once its scene has shown for 3 s (or after 25 s). Returns {trials, sets, gate_failed}."""
    t0, here, out = time.time(), {'key': None, 't': 0, 'seek': None}, {'trials': 0, 'sets': 0, 'gate_failed': False, 'timeout': False}
    while True:
        if time.time() - t0 > limit_s:
            out['timeout'] = True
            return out
        st = pg.evaluate("""() => { const S = ES.ui.session, b = document.querySelector('.trial-body'), a = S.active(), cs = a ? S.currentSet() : null;
          return { active: a, key: a ? S.state().id + ':' + S.state().setIndex : null, ex: cs ? cs.exId : null, route: ES.core.router.current().name,
            body: b ? b.getAttribute('data-state') : null, seek: !!document.querySelector('.trial-body.sk-body'),
            intro: !!document.querySelector('[data-intro-start]'), listen: !!document.querySelector('[data-listen-next]'),
            nextSet: !!document.querySelector('[data-next-set]'), next: !!document.querySelector('[data-next]:not([disabled])'),
            endSet: !!document.querySelector('[data-end-set]'), failed: !!document.querySelector('[data-pack-gate="failed"]'),
            sheet: !!document.querySelector('.sheet') }; }""")
        if st['failed']:
            out['gate_failed'] = True
            return out
        if not st['active'] and not st['nextSet']:
            return out
        if st['key'] != here['key']:
            here.update(key=st['key'], t=time.time(), seek=None)
        try:
            if st['endSet']:
                pg.click('[data-end-set]')
            elif st['nextSet']:
                pg.click('[data-next-set]')
                out['sets'] += 1
            elif st['ex'] == 'seek' and st['route'] == 'play':
                if st['seek'] and not here['seek']:
                    here['seek'] = time.time()
                if (here['seek'] and time.time() - here['seek'] > 3) or time.time() - here['t'] > 25:
                    pg.click('[data-pause]')
            elif st['sheet'] and not st['body']:
                close_sheets(pg)
            elif st['intro']:
                pg.click('[data-intro-start]')
            elif st['listen']:
                pg.click('[data-listen-next]')
            elif st['body'] == 'answer':
                answer_current(pg, True)
                out['trials'] += 1
            elif st['body'] == 'feedback' and st['next']:
                pg.click('[data-next]')
        except Exception:
            pass                                     # the screen moved on between the look and the tap: look again
        pg.wait_for_timeout(200)


def midset(h, c, lazy):
    """7: no pack loads inside a set (RV11-code H1)."""
    srv = Pages()
    try:
        for p in lazy.values():
            srv.hold[p] = 0.4
        tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True,
                      init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': dict(TUTORIALS, conversation=True)}}))
        pg = tab.page
        pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
        wait_ready(pg, 60000)
        close_sheets(pg)
        # a returning player (began on an earlier day): every set reads its own later packs
        pg.evaluate("() => { const st = ES.engine.learner.state; st.n = 160; st.d0 = 'Sun Nov 29 2026'; ES.engine.learner.save(); }")
        c.eq(pg.evaluate("() => ES.engine.packs.phase(ES.engine.learner)"), None, 'mid-set: the player is past the first day')
        pg.evaluate(WATCH)
        sets = [{'exId': ex, 'trials': n, 'packs': 'all', 'answer': {'force': True, 'mode': 'tap', 'n': 4}} for ex, n in MIDSET]
        pg.evaluate("(sets) => { ES.ui.sound.unlock(); ES.ui.session.start({ sets }); }", sets)
        r = drive(pg)
        c.ok(not r['timeout'] and not r['gate_failed'] and r['trials'] >= 15, f"mid-set: a session through {len(MIDSET)} exercises played ({r['trials']} trials)", r)
        # the Daily minute and a yardstick: fixed trials, their packs named by the game (clipPacks)
        for label, js in (('Daily minute', "() => ES.game && ES.game.daily ? ES.game.daily.plan() : null"),
                          ('yardstick', "() => ES.game && ES.game.yardstick ? ES.game.yardstick.plan('far') : null")):
            has = pg.evaluate("(js) => { const p = (0, eval)(js)(); if (!p) return false; ES.ui.session.start(p); return true; }", js)
            if not has:
                c.warn(f'mid-set: no {label} plan in this build')
                continue
            r2 = drive(pg, 240)
            c.ok(not r2['timeout'] and not r2['gate_failed'] and r2['trials'] >= 5, f"mid-set: a {label} played ({r2['trials']} trials)", r2)
        loads = pg.evaluate('window.__mid.loads')
        mid = [x for x in loads if x['mid']]
        gate = sorted({x['name'] for x in loads if not x['mid']})
        c.ok(not mid, f'mid-set: no pack load started inside a set ({len(loads)} loads, all before their sets: {", ".join(gate)})', mid[:8])
        st = pg.evaluate("() => ES.core.loader.stats()")
        c.ok(st['failures'] == 0, 'mid-set: no pack failed to load', st)
        errors(c, tab, 'mid-set')
        pg.context.close()
    finally:
        srv.stop()


# fix4-ui (RV11b-code H1b): each exercise in a fresh page, so packs an earlier set loaded cannot hide one a later set
# reads between trials (Voices read echo and repair mid-set after Far, Repair and Echo had loaded them in one page);
# Voices also as a first-day player, whose gate loads only the 'first' packs.
FRESH = [('voices', 4, False), ('voices', 4, True), ('crowd', 2, False), ('far', 2, False), ('strange', 2, False), ('repair', 2, False),
         ('echo', 1, False), ('conversation', 2, False)]


def fresh_sets(h, c, lazy):
    """8: per exercise, a fresh page: no pack load starts inside its set (returning players; Voices on a first day too)."""
    srv = Pages()
    try:
        for p in lazy.values():
            srv.hold[p] = 0.4
        for ex, n, day1 in FRESH:
            tag = f'fresh page, {ex}' + (' on a first day' if day1 else '')
            tab = new_tab(h.browser, viewport=(390, 844), real=True, touch=True,
                          init=preset({'profile': {'v': 1, 'welcomeSeen': 1, 'tutorials': dict(TUTORIALS, conversation=True)}}))
            pg = tab.page
            pg.goto(srv.base + '/index.html', wait_until='domcontentloaded', timeout=90000)
            wait_ready(pg, 60000)
            close_sheets(pg)
            if not day1:
                pg.evaluate("() => { const st = ES.engine.learner.state; st.n = 160; st.d0 = 'Sun Nov 29 2026'; ES.engine.learner.save(); }")
            ph = pg.evaluate("() => ES.engine.packs.phase(ES.engine.learner)")
            c.ok((ph == 'first') if day1 else (ph is None), f'{tag}: the player\'s phase ({ph})')
            pg.evaluate(WATCH)
            sets = [{'exId': ex, 'trials': n, 'answer': {'force': True, 'mode': 'tap', 'n': 4}}]
            if not day1:
                sets[0]['packs'] = 'all'
            pg.evaluate("(sets) => { ES.ui.sound.unlock(); ES.ui.session.start({ sets }); }", sets)
            r = drive(pg, 240)
            c.ok(not r['timeout'] and not r['gate_failed'] and r['trials'] >= 1, f"{tag}: the set played ({r['trials']} trials)", r)
            loads = pg.evaluate('window.__mid.loads')
            mid = [x for x in loads if x['mid']]
            c.ok(not mid, f'{tag}: no pack load started inside the set ({len(loads)} loads before it: ' + ', '.join(sorted({x["name"] for x in loads})) + ')', mid[:6])
            errors(c, tab, tag)
            pg.context.close()
    finally:
        srv.stop()


def run(h):
    c = Checks('packs')
    (OUT / 'packs').mkdir(parents=True, exist_ok=True)
    lazy = lazy_packs()
    if not lazy:
        c.warn('data/packs.js stages no lazy pack: D1 checks skipped')
        return c
    only = [a[len('--part='):] for a in getattr(h, 'args', ()) if str(a).startswith('--part=')]
    for part in (first_session, returning, files, midset, fresh_sets):
        if only and part.__name__ not in only:
            continue
        try:
            part(h, c, lazy)
        except Exception as e:  # one part crashing is one failure with its reason; the others still run
            c.ok(False, f'{part.__name__} crashed', repr(e)[:400])
    return c


if __name__ == '__main__':
    import sys
    from playwright.sync_api import sync_playwright
    import harness

    class _H:
        pass
    with harness.browser_lock(), sync_playwright() as pw:
        hh = _H()
        hh.browser, hh.args = harness.launch(pw), set(sys.argv[1:])
        res = run(hh)
        for ok, name, detail in res.items:
            print(('✓ ' if ok else '✗ ') + name + ('' if ok else f' — {detail}'))
        for w in res.warnings:
            print('! ' + w)
        hh.browser.close()
        sys.exit(1 if res.failed else 0)
