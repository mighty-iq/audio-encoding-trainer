/* ES.ui.breathe — an optional paced-breathing reset between sets (PLAN-v1.2 C3; R19 §4 and §8.1: about 6 breaths a
   minute, 4 s in and 6 s out, for 1–2 minutes, offered between sets, never between trials). No sound plays during it.
   With reduced motion the guide changes words and a count only; otherwise a ring grows on the in-breath and shrinks
   on the out-breath (a CSS transition). It can be stopped at any time; nothing is scored or stored beyond a count of
   uses for the playtest report (hook 'surprise:breathe'). MIT licence. */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var IN_S = 4, OUT_S = 6;                                   // R19 §8.1: 6 breaths a minute
  function reduced() { try { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }

  /** Open the reset sheet. → the sheet handle. */
  function open() {
    var timer = null, n = 0, total = 0, still = reduced();
    var ring = U.el('div', { class: 'breathe-ring' + (still ? ' is-still' : ''), 'aria-hidden': 'true' });
    var word = U.el('p', { class: 'breathe-word', 'aria-live': 'polite', 'data-breathe-word': '' }, 'Ready');
    var count = U.el('p', { class: 'hint breathe-count', 'data-breathe-count': '' }, '');
    var pick = U.el('div', { class: 'row-buttons breathe-pick' }, [
      ES.ui.button('1 minute', { kind: 'primary', attrs: { 'data-breathe-min': '1' }, onClick: function () { start(1); } }),
      ES.ui.button('2 minutes', { attrs: { 'data-breathe-min': '2' }, onClick: function () { start(2); } })
    ]);
    function clear() { if (timer) { win.clearTimeout(timer); timer = null; } }
    function phase(inhale) {
      if (n >= total) { word.textContent = 'Done. Ready when you are.'; ring.classList.remove('is-in'); count.textContent = ''; return; }
      word.textContent = inhale ? 'Breathe in… ' + IN_S : 'Breathe out… ' + OUT_S;
      count.textContent = 'Breath ' + (n + 1) + ' of ' + total;
      ring.classList.toggle('is-in', inhale);
      timer = win.setTimeout(function () { if (!inhale) n++; phase(!inhale); }, (inhale ? IN_S : OUT_S) * 1000);
    }
    function start(min) {
      clear(); n = 0; total = Math.round(min * 60 / (IN_S + OUT_S));
      pick.hidden = true;
      ES.hooks.emit('surprise:breathe', { min: min });
      phase(true);
    }
    var h = ES.ui.sheet({ title: 'Breathing reset', cls: 'sheet-breathe', body: function (b) {
      // RV12-play L9: one or two minutes, as the choice below offers
      b.appendChild(U.el('p', null, 'An optional minute or two of slow breathing before the next set: in for ' + IN_S + ' seconds, out for ' + OUT_S + '. Stop any time.'));
      b.appendChild(pick);
      b.appendChild(U.el('div', { class: 'breathe-stage' }, [ring, word, count]));
    }, actions: [{ label: 'Stop', kind: 'secondary', attrs: { 'data-breathe-stop': '' } }], onClose: clear });
    return h;
  }

  ES.ui.breathe = { open: open, IN_S: IN_S, OUT_S: OUT_S };
})(window.ES, window);
