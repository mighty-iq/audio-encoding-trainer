/* ES.lab.runner.parts — the probe runner's longer stages, split from js/lab/runner.js (one run state, RN._): the
   Story (the passage, five questions, the effort rating) and the Diary (five weekly ratings), plus the test aid for
   agents that cannot hear (test builds with `?captions=1` only, the rule of js/ui/trialview.js showCaption: what the
   probe sound said; never in release builds). MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  var RN = L.runner = L.runner || {};
  var P = RN.parts = {};
  function U() { return ES.core.util; }
  function I() { return RN._; }

  function captionsOn() {
    try { return !!ES.TEST_BUILD && (!!(ES.CONFIG && ES.CONFIG.captions) || /[?&]captions=1(&|$)/.test(String(root.location.search))); } catch (e) { return false; }
  }
  function saidText(t) {
    if (t.ui.kind === 'keypad') return t.answer.join(' ');
    if (t.ui.kind === 'choice') {
      var it = (L.materials.idx().twovoices.items || []).filter(function (x) { return x.key === t.answer; })[0];
      return (it ? it.text + ' (' + it.key + ')' : t.answer) + ' · others: ' + t.meta.items.slice(1).join(', ');
    }
    if (t.ui.kind === 'story') return '“' + (t.meta.title || 'story') + '”';
    if (t.ui.kind === 'typed') return (t.meta.text || '') + ' · key words: ' + (t.answer || []).join(', ');
    if (t.ui.cue) return (t.meta.items || []).join(' ');
    return (t.answer || []).join(' ');
  }
  P.caption = function (statusEl, t, extra) {
    if (!captionsOn() || !statusEl) return;
    statusEl.textContent = '';
    statusEl.appendChild(U().el('span', { class: 'trial-caption', 'data-caption': '' }, 'Test aid · said: ' + saidText(t) + (extra || '')));
  };

  P.story = function (t) {
    var u = U(), cur = I().cur(), status = u.el('p', { class: 'lab-status', 'aria-live': 'polite' }), answers = [], qi = 0;
    u.clear(cur.host);
    cur.host.appendChild(u.el('div', { class: 'lab-stage', 'data-lab-kind': 'story' }, [u.el('p', { class: 'lab-prompt' }, t.meta.title ? '“' + t.meta.title + '”' : 'A short story'), status]));
    var secs = Math.max(10, Math.round(((t.audio && t.audio.dur || 42) - 2) / 5) * 5);   // the passage itself (≈ 35–40 s)
    cur.replay = function () { I().sound(t.audio, t.seed, status, 'Listen to the whole story (about ' + secs + ' seconds)…', function () { cur.state = 'answer'; question(); }); };
    function question() {
      if (qi >= t.ui.questions.length) { effort(); return; }
      var q = t.ui.questions[qi], w = L.ui.choice(q.options, function (r) { answers[qi] = r.pick; qi++; I().later(question, 250); }, { list: true, label: q.q });
      if (cur.widget && cur.widget.destroy) cur.widget.destroy();
      cur.widget = w;
      I().paintDots(t.ui.questions.length + 1, qi);
      u.clear(cur.host);
      var qs = u.el('p', { class: 'lab-status' }, 'Question ' + (qi + 1) + ' of ' + t.ui.questions.length);
      P.caption(qs, t, ' · answer: ' + q.answer);
      cur.host.appendChild(u.el('div', { class: 'lab-stage', 'data-lab-kind': 'question', 'data-q': String(qi) }, [qs, u.el('p', { class: 'lab-q' }, q.q), w.el]));
      w.enable();
    }
    function effort() {
      I().paintDots(t.ui.questions.length + 1, t.ui.questions.length);
      var w = L.ui.scale(function (r) { cur.state = 'saving'; try { cur.run.record(t, { answers: answers, effort: r.v }); } catch (e) { I().report(e); } I().later(I().loop, 250); }, { lo: 'very little', hi: 'a lot' });
      u.clear(cur.host);
      cur.host.appendChild(u.el('div', { class: 'lab-stage', 'data-lab-kind': 'effort' }, [u.el('p', { class: 'lab-q' }, 'How much effort did listening take?'), w.el]));
      w.enable();
    }
    cur.replay();
  };

  P.diary = function (t) {
    var u = U(), cur = I().cur(), items = t.ui.items, ratings = {}, k = 0;
    cur.state = 'answer';
    function step() {
      if (k >= items.length) { cur.state = 'saving'; try { cur.run.record(t, { ratings: ratings }); } catch (e) { I().report(e); } I().loop(); return; }
      I().paintDots(items.length, k);
      var it = items[k], w = L.ui.scale(function (r) { ratings[it.id] = r.v; k++; I().later(step, 200); }, { lo: 'very hard', hi: 'very easy', none: 'Did not happen this week' });
      u.clear(cur.host);
      cur.host.appendChild(u.el('div', { class: 'lab-stage', 'data-lab-kind': 'diary', 'data-item': it.id }, [u.el('p', { class: 'lab-status' }, 'This past week · ' + (k + 1) + ' of ' + items.length), u.el('p', { class: 'lab-q' }, it.text), w.el]));
      w.enable();
    }
    step();
  };
})(typeof window !== 'undefined' ? window : globalThis);
