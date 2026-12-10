/* ES.lab.runner.parts — the probe runner's longer stages, split from js/lab/runner.js (one run state, RN._): the
   Story (the passage, five questions, the effort rating) and the Diary (five weekly ratings), the wait for the Lab's
   sound packs before a run's first sound (1.1 D1), plus the test aid for agents that cannot hear (test builds with
   `?captions=1` only, the rule of js/ui/trialview.js showCaption: what the probe sound said; never in release
   builds). MIT licence. */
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
    cur.replay = function () { I().sound(t.audio, t.seed, status, 'Listen to the whole story (about ' + secs + ' seconds)…', function () { cur.state = 'answer'; if (I().stopVis) I().stopVis(true); question(); }); };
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

  /* ---- the Lab's sounds (PLAN-v1.1 D1; requests 2026-12-03 19:07 UTC). On Pages the probe sounds come in the packs
     staged 'lab' (ES.engine.packsNeeded(['lab'])), loaded on demand through ES.core.loader, never with the page. The
     intro starts the load quietly (P.prefetch); after Start, a pack still missing shows the shell's "Loading sounds…"
     card in the run's own host (ES.ui.packGate.run: the size and a bar; after a failure Try again, or Back to the
     Lab) before the first sound. Nothing shows when every pack is in (the single offline file, a later check-in, or
     within 250 ms). The diary plays no sound. ---- */
  /* 1.2 (F3): a probe may need training packs too (New places: the recordings and the room held out for this player);
     `extra` names them, and the gate waits for them with the Lab's own (as a fixed set's clipPacks). */
  function what(extra) { return extra && extra.length ? ['lab', { plan: { clipPacks: extra.slice() } }] : 'lab'; }
  function missingPacks(extra) {
    var E = ES.engine, Ld = ES.core && ES.core.loader;
    if (!Ld || !E || typeof E.packsNeeded !== 'function') return [];
    try { var names = E.packsNeeded(['lab']).concat((extra || []).filter(function (n) { return ES.data && ES.data.packs && ES.data.packs[n]; })); return Ld.missing(names); } catch (e) { I().report(e); return []; }
  }
  P.prefetch = function (def, extra) {
    if (!def || def.id === 'diary') return;
    var G = ES.ui && ES.ui.packGate;
    try {
      if (G && typeof G.prefetch === 'function') G.prefetch(what(extra));
      else if (missingPacks(extra).length) ES.core.loader.ensure(missingPacks(extra));
    } catch (e) { I().report(e); }
  };
  /** then() once the Lab's packs are in (soon after a tick when nothing is missing); back() after "Back to the Lab".
      Returns {abort()} or null. */
  P.sounds = function (def, host, then, back, extra) {
    if (!def || def.id === 'diary') { then(); return null; }
    var G = ES.ui && ES.ui.packGate, live = true;
    if (G && typeof G.run === 'function') {
      var g = G.run(host, what(extra), { name: 'the Lab', skipLabel: 'Back to the Lab', onSkip: back });
      g.done.then(function (r) { if (live && r && !r.aborted && !r.skipped) then(); });
      return { abort: function () { live = false; g.abort(); } };
    }
    var names = missingPacks(extra);
    if (!names.length) { then(); return null; }
    U().clear(host);
    host.appendChild(U().el('section', { class: 'card lab-panel', 'data-pack-gate': 'loading' }, U().el('p', { role: 'status' }, 'Loading sounds…')));
    ES.core.loader.ensure(names).then(function () { if (live) then(); });   // a pack that failed is waited for again by the renderer
    return { abort: function () { live = false; } };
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
