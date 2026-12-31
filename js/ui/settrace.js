/* ES.ui.setTrace(held) — the staircase of a finished set (1.3 plan S1; CONTRACTS-v1.3 §2.4, §2.6): every answer of the set
   on the step it was played at, first to last, higher = harder, with a tick (right), a cross (missed) or both (partly
   right); easy trials are smaller; the line across is the step the set held (or where it ended, or the rung it aimed at).
   held: ES.game.held's value. Returns a <figure class="set-trace"> or null when there is nothing to draw. Static: nothing
   moves, and the picture says the same in words for a screen reader (its aria-label). Colours: the app's (right green
   with a tick, a miss in ink with a cross, never red: red is the voice to follow). */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  var W = 344, H = 134, T = 12, B = 12, L = 10, GUT = 66, SHORT = 9;

  function svg(t, a, c) { return U.svg(t, a, c); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function dirOf(ex, dial) {
    if (ex === 'seek' && dial === 'ceil') return -1;
    var d = ES.engine && ES.engine.dialDef ? ES.engine.dialDef(ex, dial) : null;
    return d ? d.dir : 1;
  }
  function nouns(ex) { var N = ES.engine && ES.engine.mix && ES.engine.mix.NOUN; return N && N[ex] || ['trial', 'trials']; }
  function count(n, w) { return n + ' ' + w[n === 1 ? 0 : 1]; }
  /** The picture in words. */
  function words(ex, h, lo, hi) {
    var s = h.steps, n = { right: 0, part: 0, miss: 0 };
    s.forEach(function (x) { n[x.r]++; });
    return 'The set as a staircase, ' + count(s.length, nouns(ex)) + ': ' + n.right + ' right, ' + (n.part ? n.part + ' partly right, ' : '') + n.miss + ' missed. It ' +
      (lo.text === hi.text ? 'stayed at ' + lo.text : 'moved between ' + lo.text + ' and ' + hi.text + ', the hardest') + '. ' + h.line;
  }
  function mark(x, y, r, st) {
    var k = r * 0.48, g = svg('g', { class: 'st-m is-' + st.r + (st.easy ? ' is-easy' : ''), transform: 'translate(' + r1(x) + ' ' + r1(y) + ')' });
    g.appendChild(svg('circle', { class: 'st-c', r: r1(r) }));
    if (st.r === 'part') g.appendChild(svg('path', { class: 'st-half', d: 'M0 ' + r1(-r) + 'A' + r1(r) + ' ' + r1(r) + ' 0 0 0 0 ' + r1(r) + 'Z' }));
    if (st.r === 'right') g.appendChild(svg('path', { class: 'st-s', d: 'M' + r1(-k) + ' ' + r1(k * 0.1) + 'L' + r1(-k * 0.25) + ' ' + r1(k * 0.8) + 'L' + r1(k) + ' ' + r1(-k * 0.75) }));
    if (st.r === 'miss') g.appendChild(svg('path', { class: 'st-s', d: 'M' + r1(-k * 0.8) + ' ' + r1(-k * 0.8) + 'L' + r1(k * 0.8) + ' ' + r1(k * 0.8) + 'M' + r1(k * 0.8) + ' ' + r1(-k * 0.8) + 'L' + r1(-k * 0.8) + ' ' + r1(k * 0.8) }));
    return g;
  }

  function setTrace(h, ex) {
    if (!h || !h.steps || !h.steps.length) return null;
    ex = ex || h.ex || '';
    var s = h.steps, dir = dirOf(ex, h.dial), v = function (x) { return x * dir; };
    var lo = s[0], hi = s[0];
    s.forEach(function (x) { if (v(x.level) < v(lo.level)) lo = x; if (v(x.level) > v(hi.level)) hi = x; });
    var at = v(h.level), min = Math.min(v(lo.level), at), max = Math.max(v(hi.level), at), span = max - min;
    var tags = [[max, max === at ? null : hi.text], [at, null], [min, min === at ? null : lo.text]];
    // the held step's own short label: an answer's label at that level, else none
    var own = s.filter(function (x) { return Math.abs(v(x.level) - at) < 1e-9; })[0];
    tags[1][1] = own ? own.text : null;
    var short = tags.every(function (t) { return !t[1] || t[1].length <= SHORT; }), right = short ? GUT : L;
    var step = (W - L - right) / s.length, r = Math.min(7.5, Math.max(3.5, step * 0.47));
    function X(i) { return L + step * (i + 0.5); }
    function Y(l) { return span < 1e-9 ? H / 2 : T + (max - l) / span * (H - T - B); }
    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', class: 'st-svg', 'aria-label': words(ex, h, lo, hi) });
    var path = '';
    s.forEach(function (x, i) { var y = r1(Y(v(x.level))); path += (i ? 'H' + r1(X(i) - step / 2) + 'V' + y : 'M' + r1(X(0) - step / 2) + ' ' + y) + (i === s.length - 1 ? 'H' + r1(X(i) + step / 2) : ''); });
    g.appendChild(svg('line', { class: 'st-held is-' + h.kind, x1: L, x2: W - right, y1: r1(Y(at)), y2: r1(Y(at)) }));
    g.appendChild(svg('path', { class: 'st-line', d: path }));
    s.forEach(function (x, i) { g.appendChild(mark(X(i), Y(v(x.level)), x.easy ? r * 0.72 : r, x)); });
    if (short) {
      var used = [];
      [1, 0, 2].forEach(function (k) {                          // the held label first; a label closer than a line to it stays out
        var t = tags[k], y = Y(t[0]);
        if (!t[1] || used.some(function (u) { return Math.abs(u - y) < 13; })) return;
        used.push(y);
        g.appendChild(svg('text', { class: 'st-lab' + (k === 1 ? ' is-held' : ''), x: W - right + 6, y: r1(Math.max(10, Math.min(H - 3, y + 4))) }, t[1]));
      });
    }
    var easy = s.some(function (x) { return x.easy; }), w = nouns(ex);
    var note = 'Each mark is one ' + w[0] + ', first to last; higher is harder.' + (easy ? ' Small marks were easy on purpose.' : '');
    return U.el('figure', { class: 'set-trace', 'data-set-trace': h.kind, 'data-dial': h.dial }, [g,
      short || lo.text === hi.text ? null : U.el('p', { class: 'st-ends hint', 'aria-hidden': 'true' }, 'Top: ' + hi.text + '. Bottom: ' + lo.text + '.'),
      U.el('figcaption', { class: 'hint' }, note)]);
  }
  setTrace.words = words;

  ES.ui.setTrace = setTrace;
})(window.ES);
