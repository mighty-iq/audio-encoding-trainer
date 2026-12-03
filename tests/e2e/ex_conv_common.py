#!/usr/bin/env python3
"""Shared helpers for the Conversation browser tests (plan D7; brief docs/dev/briefs/m6-conv.md). MIT licence.

build_page() writes tests/out/conv/page.html: index.html's own scripts (the real shell, engine, audio, data and the
packs staged 'first'), plus js/engine/items/conversation.js and js/ex/conversation.js where the index does not list
them yet, and a hook that keeps each prepared Conversation trial in window.__convTrials. A <base href="/"> makes every
relative address resolve at the repository root, so the lazy conversation pack (audio/pack-conversation.js) loads as
it does on GitHub Pages. Serve the repository with harness.http_server() and open URL_PATH under it.
Run the tests in a browser slot: tools/with-browser.sh python3 tests/e2e/ex_conv.py
"""
import json
import pathlib
import re
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'tests' / 'out' / 'conv'
URL_PATH = '/tests/out/conv/page.html'
MINE = {'js/engine/items/conversation-pick.js': 'js/engine/items/', 'js/engine/items/conversation.js': 'js/engine/items/', 'js/ex/conversation.js': 'js/ex/'}
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import harness  # noqa: E402

HOOK = r"""<script>
/* Conversation test page only: keep each prepared trial (what the simulated player knows). */
(function () {
  window.__convTrials = [];
  var M = window.ES && ES.ex && ES.ex.conversation;
  if (!M || M.__wrapped) return;
  var orig = M.prepare;
  M.prepare = function (t) {
    var out = orig.call(M, t) || t;
    if (out && out.question && out.ex === 'conversation') {
      var rec = window.__convTrials, last = rec[rec.length - 1];
      if (!last || last.id !== out.id) rec.push({ id: out.id, mode: out.question.mode || 'tap', layout: out.question.typeLayout || null, prompt: out.question.prompt,
        labels: out.question.slots.map(function (s) { return s.label; }), answers: out.question.slots.map(function (s) { return String(s.answer); }),
        options: out.question.slots.map(function (s) { return s.options.map(String); }), turns: out.meta.turns.length, skip: out.meta.skip, exchange: out.meta.exchange });
    }
    return out;
  };
  M.__wrapped = true;
})();
</script>"""


def build_page():
    """Write the test page; returns the scripts of mine that index.html did not list (the page adds them)."""
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    a, b = html.index('<!-- scripts:begin -->'), html.index('<!-- scripts:end -->')
    srcs = re.findall(r'<script src="([^"]+)"></script>', html[a:b])
    missing = [s for s in MINE if s not in srcs]
    for s in missing:   # after the last script of its folder (the shell's index may lag behind new files)
        at = max([i for i, x in enumerate(srcs) if x.startswith(MINE[s])] or [len(srcs) - 1]) + 1
        srcs.insert(at, s)
    tags = []
    for s in srcs:
        if s == 'js/app.js':
            tags.append(HOOK)
        tags.append('<script src="%s"></script>' % s)
    head = html[:a].replace('<head>', '<head>\n<base href="/">\n<script>window.ES_CONFIG = { testBuild: false };</script>', 1)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'page.html').write_text(head + '<!-- scripts:begin -->\n' + '\n'.join(tags) + '\n' + html[b:], encoding='utf-8')
    return missing


def new_page(browser, w=360, h=640):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append('console.error: ' + m.text) if m.type == 'error' else None)
    page.errs = errs
    return ctx, page


def boot(page, url):
    page.goto(url)
    harness.wait_ready(page, 20000)
    harness.close_sheets(page)


def returning_player(page):
    """A player past their first day (pack phase 'all': the set's sounds load before it, as on Pages)."""
    page.evaluate("""() => { const st = ES.engine.learner.state; st.n = Math.max(st.n, 120); st.d0 = new Date(Date.now() - 3 * 86400000).toDateString();
      if (ES.engine.learner.save) ES.engine.learner.save(); }""")


def start_set(page, trials=3, answer=None, tutorial_done=False):
    page.evaluate("""([n, answer, done]) => {
      if (done) ES.core.store.update('profile', (r) => { r.tutorials = r.tutorials || {}; r.tutorials.conversation = true; });
      ES.engine.planner = ES.engine.planner || {};
      const set = { exId: 'conversation', trials: n, kind: 'normal' };
      if (answer) set.answer = answer;
      ES.engine.planner.session = function () { return { sets: [set] }; };
      ES.ui.session.start();
    }""", [trials, answer, tutorial_done])


def state(page):
    return page.evaluate("""() => {
      const b = document.querySelector('.trial-body'), cap = document.querySelector('.tut-card'), ab = document.querySelector('.trial-answer');
      return { trial: b ? b.getAttribute('data-state') : null, step: cap ? cap.getAttribute('data-step') : null,
        route: ES.core.router.current() && ES.core.router.current().name, held: !!(ab && ab.classList.contains('is-held')),
        cont: !!document.querySelector('[data-continue]:not([disabled])'), next: !!document.querySelector('[data-next]:not([disabled])'),
        playing: b ? b.getAttribute('data-playing') : null, count: (document.querySelector('.tut-count') || {}).textContent || '' };
    }""")


def fits(page):
    """Nothing needs scrolling and every key, Next button, feedback line and typed line lies inside the window."""
    return page.evaluate("""() => {
      const s = document.scrollingElement || document.documentElement, inner = [], out = [];
      document.querySelectorAll('#app *').forEach((n) => { const cs = getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) inner.push((n.className || n.tagName) + ' +' + (n.scrollHeight - n.clientHeight)); });
      document.querySelectorAll('.answer .key, [data-next], .fb-head, .fb-text, .fb-words, .replay, .type-input, [data-type-done]').forEach((n) => {
        if (n.offsetParent === null) return;
        const r = n.getBoundingClientRect();
        if (r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) out.push((n.className || n.tagName).split(' ')[0] + '@' + Math.round(r.top) + '..' + Math.round(r.bottom)); });
      return { ok: s.scrollHeight <= innerHeight + 1 && s.scrollWidth <= innerWidth + 1 && !inner.length && !out.length, h: s.scrollHeight, vh: innerHeight,
        inner: inner.slice(0, 3), outside: out.slice(0, 4) };
    }""")


def current(page):
    return page.evaluate("() => (window.__convTrials || []).slice(-1)[0] || null")


def shot(page, name):
    OUT.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(OUT / (name + '.png')))


class Report:
    def __init__(self, title):
        self.title, self.rows, self.t0 = title, [], time.time()

    def check(self, name, ok, detail=''):
        self.rows.append((name, bool(ok), detail))
        print(('PASS ' if ok else 'FAIL ') + name + (': ' + str(detail) if detail else ''), flush=True)
        return ok

    def done(self):
        bad = [r for r in self.rows if not r[1]]
        print('%s: %d checks, %d failed, %.0f s' % (self.title, len(self.rows), len(bad), time.time() - self.t0))
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / (self.title + '.json')).write_text(json.dumps(self.rows, indent=1, default=str))
        return 1 if bad else 0
