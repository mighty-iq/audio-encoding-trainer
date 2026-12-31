/* Screen 'pressure' (params {after?}) — the pressure run (1.2; PLAN-v1.2 C5; R19 §8.5): one counted surprise set a day
   at a target the player picks from three around their own share of words caught through surprises; a pass counts as
   a composure mark, a miss loses nothing ("try again tomorrow"); after the day's counted run, practice runs say so.
   Only for players who switched surprises on, once a venue family is open. Totals only: no counter of days in a row.
   Writes the picked target on a tap; the run itself goes through the shell's session (set.flow). */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function link(go, label, params) { return el('a', { href: '#' + go, class: 'g-link', 'data-go': go, 'data-params': params ? JSON.stringify(params) : null }, label); }
  function pct(x) { return Math.round((x || 0) * 100) + ' %'; }
  function dateText(t) { return G.record && G.record.dateWords ? G.record.dateWords(t) : new Date(t).toISOString().slice(0, 10); }

  /** A row of toggle buttons (aria-pressed), each a Tab stop picked with Enter or Space (the Settings pattern). */
  function seg(name, items, value, attr, onPick) {
    var box = el('div', { class: 'g-row g-seg', role: 'group', 'aria-label': name });
    items.forEach(function (it) {
      var a = { type: 'button', class: 'btn btn-secondary btn-small' + (it.v === value ? ' is-on' : ''), 'aria-pressed': String(it.v === value) };
      a[attr] = String(it.v);
      var b = el('button', a, it.label);
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(box.children, function (c) { var on = c === b; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
        onPick(it.v);
      });
      box.appendChild(b);
    });
    return box;
  }
  function closed(st) {
    if (!st.on) return el('div', { class: 'g-empty', 'data-pressure-closed': 'off' }, [el('p', null, 'Pressure runs use surprises, and yours are off.'),
      el('p', { class: 'g-note' }, 'Switch them on (Soft or Full) in Settings, under Surprises; the next pressure run opens here.'), link('settings', 'Open Settings')]);
    // RV12-claims C12-06: the engine's rule (events.js ready())
    return el('div', { class: 'g-empty', 'data-pressure-closed': 'family' }, [el('p', null, 'Surprises open in Crowd, Conversation and Repair after three training days in Crowd, and in Far after three in Far, once a week has passed since your first session.'),
      el('p', { class: 'g-note' }, 'Then pressure runs open here, in the exercises where surprises can happen.')]);
  }
  function verdict(run) {
    if (!run) return null;
    var cls = run.counted ? (run.hit ? 'is-pass' : 'is-miss') : 'is-none';
    return el('section', { class: 'card g-pr-verdict ' + cls, role: 'status', 'data-pressure-verdict': run.counted ? (run.hit ? 'pass' : 'miss') : (run.why || 'none') }, [
      el('p', { class: 'eyebrow mono' }, run.counted ? (run.hit ? 'Passed' : 'Not this time') : run.why === 'practice' ? 'Practice' : 'Did not count'),
      el('p', { class: 'g-pr-big g-mono' }, run.n ? run.got + ' / ' + run.n : '–'),
      el('p', null, G.pressure.say(run, run.why === 'practice'))]);
  }
  function history(runs) {
    var list = runs.slice(-8).reverse();
    if (!list.length) return null;
    return [el('h2', { class: 'g-sec' }, 'Your runs'), el('ul', { class: 'g-hist g-pr-hist' }, list.map(function (x) {
      var tag = x.counted ? (x.hit ? 'passed' : 'missed') : x.why === 'practice' ? 'practice' : 'did not count';
      return el('li', { 'data-run': tag }, [el('span', { class: 'g-mono' }, dateText(x.at)), el('span', null, (G.venues ? G.venues.exName(x.ex) : x.ex) + ' · target ' + pct(x.target)),
        el('span', { class: 'g-mono' }, (x.n ? pct(x.share) : '–') + ' · ' + tag)]);
    }))];
  }

  function mount(root, params) {
    var now = G.core.now(), st = G.pressure.status(now), kids = [], r = G.pressure.rec(), runs = (r.runs || []).filter(function (x) { return x && typeof x === 'object'; });
    kids.push(ES.ui.w.header({ back: true, title: 'Pressure run' }));
    kids.push(el('p', { class: 'eyebrow mono' }, 'Pressure run · one counted run a day'));
    kids.push(G.ui.sessionNotice('start a pressure run'));
    kids.push(el('h1', { class: 'h-mid' }, 'Pressure run'));
    // RV12-claims C12-09, FRESH-12 L15: a trial that cannot hold one at your level goes without (the summary counts them)
    kids.push(el('p', { class: 'g-sub' }, 'One counted surprise set a day, at a target you pick: after the first two answers nearly every sound brings a surprise. Pass it and it counts as a composure mark. Miss it and nothing is lost: try again tomorrow.'));
    if (params && params.after) kids.push(verdict(st.last));
    if (!st.on || !st.ready) kids.push(closed(st));
    else {
      var open = st.list.filter(function (x) { return x.open; }), ex = st.suggest || open[0].ex, tg = G.pressure.targets(ex), target = (tg.list.filter(function (x) { return x.def; })[0] || tg.list[0]).target;
      var tBox = el('div', { 'data-pressure-targets': '' });
      function targets() {
        U().clear(tBox);
        tg = G.pressure.targets(ex);
        target = (tg.list.filter(function (x) { return x.def; })[0] || tg.list[0]).target;
        tBox.appendChild(el('p', { class: 'g-pr-lab' }, 'Your target: words caught through surprises'));
        tBox.appendChild(seg('Target', tg.list.map(function (x) { return { v: x.target, label: pct(x.target) }; }), target, 'data-pressure-target', function (v) { target = v; }));
        // RV12-play L7: near the top of the range the targets cannot sit five points either side of the share
        var ts = tg.list.map(function (x) { return x.target; }), mid = ts.length === 3 && ts[1] - ts[0] > 0.04 && ts[2] - ts[1] > 0.04 && Math.abs(ts[1] - tg.base) <= 0.03;
        tBox.appendChild(el('p', { class: 'g-note' }, tg.base === null ? 'Picked around a first guess: your own share shows after about 20 words through surprises.'
          : 'Picked around your own share of words through surprises lately, ' + pct(tg.base) + (mid ? ': the middle one is about that share, the others five points either side.' : ': the targets sit as close to it as the range allows.')));
      }
      var aBox = el('div', { 'data-pressure-act': '' });
      if (open.length > 1) {
        kids.push(el('p', { class: 'g-pr-lab' }, 'Exercise'));
        kids.push(seg('Exercise', open.map(function (x) { return { v: x.ex, label: x.name }; }), ex, 'data-pressure-ex', function (v) { ex = v; targets(); act(); }));
      } else kids.push(el('p', { class: 'g-pr-lab' }, 'Exercise: ' + open[0].name));
      targets();
      kids.push(tBox);
      var sup = ES.ui.session && ES.ui.session.supports && ES.ui.session.supports.flow;
      // FRESH-12 H1: a run that could not score says why before it starts (a dry run of its plan) and is offered as practice
      function act() {
        U().clear(aBox);
        var ck = G.pressure.check ? G.pressure.check(ex) : null, can = !ck || ck.ok, counted = st.open && can;
        aBox.appendChild(el('p', { class: st.open ? 'g-pr-open' : 'g-note', 'data-pressure-today': st.open ? 'open' : 'done' }, st.open ? 'Today’s counted run is open.'
          : 'Today’s counted run is done' + (st.today ? ' (' + (st.today.hit ? 'passed' : 'missed') + ')' : '') + '. The next one opens tomorrow; a practice run never counts.'));
        if (!can) aBox.appendChild(el('p', { class: 'g-note g-pr-cannot', role: 'status', 'data-pressure-cannot': ck.why || 'few' }, ck.text));
        aBox.appendChild(el('div', { class: 'g-actions' }, [ES.ui.button(counted ? 'Start the counted run' : 'Practice run (does not count)', { kind: counted ? 'primary' : 'secondary', wide: true,
          disabled: G.ui.sessionRunning() || !sup, attrs: { 'data-pressure-start': counted ? 'counted' : 'practice' }, onClick: function () {
            G.pressure.pick(ex, target, G.core.now());
            G.ui.startPlan(G.pressure.plan(ex, target, { practice: !counted }));
          } })]));
      }
      act();
      kids.push(aBox);
      if (!sup) kids.push(el('p', { class: 'g-note', 'data-pressure-later': '' }, 'Starting a pressure run from here arrives with the next build.'));
      kids.push(el('p', { class: 'g-note' }, 'The stop control works as always: a run whose surprises you stop, or that ends early, does not count, and today’s counted run stays open.'));
    }
    kids.push(el('p', { class: 'g-pr-tot', 'data-pressure-totals': '' }, 'Counted runs in all: ' + st.runs + ' · passed: ' + st.passes + '.'));
    kids.push(history(runs));
    kids.push(el('p', { class: 'g-note' }, ['Why: training under pressure that you chose, in a setting where nothing is lost, is one of the better-supported ways to keep performing when it counts (in sport and police training). For listening it is our bet. ',
      link('progress', 'Your composure marks are in Progress'), '.']));
    kids.push(ES.ui.w.footer());
    root.appendChild(el('div', { class: 'wrap narrow g-wrap g-pressure' }, kids));
  }

  ES.ui.screens.pressure = { mount: mount, unmount: function () {} };
})(window.ES, window);
