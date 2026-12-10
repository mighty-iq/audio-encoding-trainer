/* Screen 'report' — one probe in full (params {probe}): the verdict in words, the gain with its 90 % interval and the
   smallest detectable change, the trend chart (tooltips on hover and focus) with its table view, what the check-in
   measures and how the verdict is reached (numbers from js/lab/stats.js and the probe definition), setup notes, and
   "run it now". Without a probe it shows every probe's verdict in one table and the pool export. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  var L = ES.lab = ES.lab || {};
  function U() { return ES.core.util; }
  function R() { return L.records; }
  var HEAD = { clear: 'A clear gain', likely: 'Likely a gain', unclear: 'Not yet clear', lower: 'Below your baseline',
    early: 'Baseline set: the trend starts with your next check-in', baseline: 'Baseline in progress', none: 'No runs yet' };

  /** The run-to-run noise sentence. Matrix, Digits and Two voices use published retest SDs (R4 §1, facts table A);
      the other four use our working estimate (RV-claims C20). Rooms speaks in distance (C34): 6.02 dB of direct sound
      per doubling of distance. */
  function sigmaText(p) {
    var u = U(), one = L.stats.sdcSimple(p.sigmaW, 1), two = L.stats.sdcSimple(p.sigmaW, 2);
    var working = p.sigmaSource === 'working';
    var lead = working ? 'Our working estimate: results of this check-in typically vary by about ' : 'Results of tests like this one typically vary by about ';
    var tail = working ? ' Your own runs refine it.' : '';
    if (p.id === 'rooms') {
      var f = function (db) { return u.round(Math.pow(2, db / L.DB_PER_DOUBLING), 1) + '×'; };
      return lead + u.round(p.sigmaW, 1) + '\u00a0dB of direct sound, roughly a ' + f(p.sigmaW) + ' change in distance, from run to run, so two single runs must differ by about a ' +
        f(one) + ' change in distance before the difference stands out; averaging two runs on each side brings that to about ' + f(two) + '.' + tail;
    }
    var unit = p.unit === 'dB' ? '\u00a0dB' : p.unit === '%' || p.unit === 'points' ? ' points' : ' points on the 1–5 scale';
    return lead + u.round(p.sigmaW, 1) + unit + ' from run to run, so two single runs must differ by about ' + u.round(one, 1) + unit + ' (2.77 × ' + u.round(p.sigmaW, 1) +
      ') before the difference stands out; averaging two runs on each side brings that to ' + u.round(two, 1) + unit + '.' + tail;
  }
  function verdictText(id, tr) {
    var X = L.exporter;
    if (!tr.ok) return '';
    var g = X.showGain(id, tr.gain), sdc = X.showGain(id, tr.sdc + (tr.drift || 0)), drift = (tr.drift || 0) >= 0.05;
    var pu = tr.pUp >= 0.995 ? 'over 99\u00a0%' : tr.pUp <= 0.005 ? 'under 1\u00a0%' : Math.round(100 * tr.pUp) + '\u00a0%';
    return 'Over ' + U().round(tr.weeks, 1) + ' weeks your trend moved ' + g + (tr.gain >= 0 ? ' in the better direction' : ' in the worse direction') +
      '. The likely range is where the true change lies, 90\u00a0% sure. With your runs so far, a change counts as clear once it reaches about ' + sdc +
      (drift ? ': about twice its own uncertainty, plus ' + X.showGain(id, tr.drift) + ' for the small gain that repeating any check-in brings by itself (' + driftText(L.probes[id]) + ' per check-in day).'
        : ', about twice its own uncertainty.') +
      ' Chance that you improved at all: ' + pu + '. The model separates early practice from later change and allows for test noise.';
  }
  function driftText(p) { return U().round(p.drift, 2) + (p.unit === 'dB' ? '\u00a0dB' : p.unit === 'dB*' ? '\u00a0dB of direct sound' : ' points'); }
  /** E3: answer speed on fully correct answers, this device only, beside the score and never merged with it. */
  function speedSection(id) {
    var u = U(), rt = R().rtTrend(id);
    if (!rt || rt.points.length < 2) return null;
    var pts = rt.points.filter(function (p) { return !p.practice; }), first = pts[0], last = pts[pts.length - 1], tr = rt.trend;
    if (!first || pts.length < 2) return null;
    var sec = function (ms) { return U().round(ms / 1000, 1) + '\u00a0s'; }, s2 = function (x) { return U().round(Math.abs(x), 2) + '\u00a0s'; };
    var sg = function (x) { return (x < 0 ? '−' : '+') + s2(x); };
    var line = tr.ok ? (s2(tr.gain) + (tr.gain >= 0 ? ' faster' : ' slower') + ' · likely range ' + sg(tr.lo90) + ' to ' + sg(tr.hi90))
      : 'The trend starts once two measured runs on this device are a few days apart.';
    return u.el('section', { class: 'lab-sec', 'data-lab-speed': id }, [u.el('h2', { class: 'h-small' }, 'Answer speed, this device'),
      u.el('p', null, 'On answers that were fully right, your first tap came ' + sec(last.y) + ' after the answer keys opened, against ' + sec(first.y) + ' in your first measured run on this device, each adjusted to one difficulty.'),
      u.el('p', null, [tr.ok ? L.ui.verdictChip({ verdict: tr.verdict === 'clear' ? 'clear' : tr.verdict === 'lower' ? 'lower' : tr.verdict }) : null, ' ', line]),
      u.el('p', { class: 'hint' }, 'Read it beside the score above, never instead of it. The same accuracy at a quicker pace can mean listening takes less effort (in one study, answers came about 0.15\u00a0s sooner for every 3\u00a0dB of easier noise); knowing the screen better also makes you quicker. Timing differs between devices, so only runs on this device count' +
        (rt.other ? ' (' + U().plural(rt.other, 'run') + ' on other devices left out).' : '.'))]);
  }

  /** E5: practice runs first (sentence probes two, the others one), then measured runs (core probes two). */
  function baseText(p) {
    var pr = typeof p.practiceRuns === 'number' ? p.practiceRuns : 1, words = ['no', 'one', 'two', 'three'], meas = p.baselineN || (p.core ? 2 : 1);
    var m = meas === 2 ? 'two measured runs.' : 'one measured run.';
    return pr === 0 ? m.charAt(0).toUpperCase() + m.slice(1) : (pr === 1 ? 'a practice run' : words[pr] + ' practice runs') + ' and ' + m;
  }
  function one(rootEl, id) {
    var u = U(), p = L.probes[id], sum = R().summary(), s = sum[id], tr = s.trend, av = p.available();
    var info = { id: id, runs: s.runs, trend: tr };
    var invites = u.el('div', { class: 'invites' });
    var notes = [];
    if (s.mixedSetup) notes.push('Your runs mix speaker and headphones: results can shift with the setup, so compare runs made the same way.');
    var edges = s.runs.filter(function (r) { return r.edge === 'top'; }).length, bottoms = s.runs.filter(function (r) { return r.edge === 'bottom'; }).length;
    if (edges) notes.push(u.plural(edges, 'run') + ' reached the far end of this check-in’s range: the true value may be better still.');
    if (bottoms) notes.push(u.plural(bottoms, 'run') + ' reached the easiest setting this check-in has, so those results are approximate.');
    if (s.older) notes.push(u.plural(s.older, 'run') + ' of an earlier form of this check-in stay in your data and exports; the trend starts again with the current form, so the two never mix.');
    if (id === 'open') { var left = p.left(L.ledger.seen(R().all())); notes.push('Each sentence is heard once. New sentences left for you: ' + left + (left < p.n ? '; new ones arrive in a later build.' : '.')); }
    if (id === 'space' && s.last && s.last.extra && typeof s.last.extra.co === 'number') notes.push('Latest run: with the other two voices straight ahead you followed the voice at ' + U().fmtDb(s.last.extra.co) + ', with them at your sides at ' + U().fmtDb(s.last.extra.sep) + ' (your voice against each other voice); the result is the difference.' +
      (s.last.spatial === 'ild' ? ' This browser used Earshot’s simpler head model for the sides.' : ''));
    rootEl.appendChild(u.el('div', { class: 'wrap narrow lab lab-report', 'data-lab-report': id }, [
      ES.ui.w.header({ back: true, title: p.name }),
      u.el('p', { class: 'eyebrow mono' }, p.name + ' · ' + (p.reach || p.distance)),
      u.el('h1', { class: 'h-mid', 'data-lab-verdict-head': tr.verdict }, HEAD[tr.verdict] || HEAD.none),
      tr.ok ? u.el('div', { class: 'lab-figure' }, [u.el('span', { class: 'lab-big' }, (tr.gain >= 0 ? '+' : '−') + L.exporter.showGain(id, tr.gain)),
        L.ui.verdictChip(tr), u.el('span', { class: 'hint' }, 'vs your baseline · likely range ' + L.ui.gainLine(id, tr).split('likely range ')[1])]) : null,
      tr.ok ? u.el('p', null, verdictText(id, tr)) : u.el('p', null, s.n ? 'Runs so far: ' + s.n + '. ' + (p.practiceRuns === 0 ? 'Its first run sets your starting point.' : 'The baseline is ' + baseText(p)) +
        (id === 'through' ? ' The trend and its verdict start with your first check after a block of sessions with surprises.' : ' The trend and its verdict start with the first weekly check-in.')
        : av.ok ? 'This check-in has not been run yet.' : av.why),
      s.runs.length ? L.charts.trend(info, { width: Math.min(640, (rootEl.clientWidth || root.innerWidth || 640) - 32) }).el : null,
      s.runs.length ? u.el('details', { class: 'lab-details' }, [u.el('summary', null, 'Show the numbers'), L.charts.table(info)]) : null,
      u.el('section', { class: 'lab-sec' }, [u.el('h2', { class: 'h-small' }, 'What it measures'),
        u.el('p', null, p.measures), u.el('p', null, p.short + ' ' + p.answerHow),
        u.el('p', { class: 'hint' }, sigmaText(p)),
        id === 'matrix' ? u.el('p', { class: 'hint', 'data-lab-twice': '' }, 'Until this trend reads clear, each weekly check-in runs the Matrix twice, for at most your first ' + L.schedule.DOUBLE_WEEKS +
          ' check-ins (about 3 extra minutes): two runs make each check-in steadier, so a real gain reads clear sooner (in our simulations about 7 in 10 times by the fourth check-in, against 5 in 10 with one run). After that the second run is optional.') : null]),
      speedSection(id),
      L.ui.report12 ? L.ui.report12(id, s) : null,   // 1.2: Through, New places, Story through surprises
      notes.length ? u.el('section', { class: 'lab-sec' }, [u.el('h2', { class: 'h-small' }, 'Notes'), u.el('ul', { class: 'plain' }, notes.map(function (n) { return u.el('li', null, n); }))]) : null,
      u.el('p', { class: 'hint' }, 'Earshot’s numbers compare you with your own baseline. They are not clinical measures and are not normed; if everyday hearing worries you, an audiologist can test it properly.'),
      u.el('div', { class: 'actions' }, [
        av.ok ? ES.ui.button('Run this check-in now · ' + p.minutes + ' min', { kind: 'primary', attrs: { 'data-lab-run-now': id }, onClick: function () { L.runner.start([{ probe: id }], 'extra'); } }) : null,
        !av.ok && av.needs === 'headphones' ? ES.ui.button('Headphone check', { kind: 'primary', attrs: { 'data-lab-hpcheck': '' }, onClick: function () { L.hpcheck.open({ onClose: function () { ES.core.router.refresh(); } }); } }) : null,
        // 1.2: a check-in with sudden sounds waits for Surprises on (the shell's settings screen, when this build has it)
        !av.ok && av.needs === 'surprises' && ES.ui.screens && ES.ui.screens.surprises ? ES.ui.button('Surprise settings', { kind: 'primary', attrs: { 'data-lab-surprises': '' }, go: 'surprises' }) : null,
        ES.ui.button('Export…', { attrs: { 'data-lab-export-open': '' }, onClick: function () { L.exportUi.open(); } })]),
      invites,
      ES.ui.w.footer()
    ]));
    if (tr.verdict === 'clear') ES.core.chimera.invite('milestone', { el: invites, title: 'A clear gain', detail: p.name + ': ' + L.exporter.showGain(id, tr.gain) + ' better than your baseline. Compare notes with other listeners.' });
  }
  function all(rootEl) {
    var u = U(), sum = R().summary();
    rootEl.appendChild(u.el('div', { class: 'wrap narrow lab lab-report', 'data-lab-report': 'all' }, [
      ES.ui.w.header({ back: true, title: 'Report' }),
      u.el('h1', { class: 'h-mid' }, 'All check-ins'),
      u.el('table', { class: 'lab-table' }, [u.el('thead', null, u.el('tr', null, ['Check-in', 'Runs', 'Latest', 'Verdict'].map(function (h) { return u.el('th', { scope: 'col' }, h); }))),
        u.el('tbody', null, L.probeOrder.map(function (id) {
          var s = sum[id], meas = s.runs.filter(function (r) { return !r.practice; }), last = meas[meas.length - 1];
          return u.el('tr', null, [u.el('td', null, u.el('a', { href: '#report', 'data-go': 'report', 'data-params': JSON.stringify({ probe: id }) }, L.probes[id].name)),
            u.el('td', { class: 'num' }, String(s.n)), u.el('td', { class: 'num' }, last ? L.exporter.showValue(id, last.est.m) : '–'), u.el('td', null, L.ui.verdictChip(s.trend))]);
        }))]),
      u.el('div', { class: 'actions' }, [ES.ui.button('Export…', { kind: 'primary', onClick: function () { L.exportUi.open(); } })]),
      ES.ui.w.footer()
    ]));
  }
  function mount(rootEl, params) {
    L.ui.css();
    var id = params && params.probe;
    if (id && L.probes[id]) one(rootEl, id); else all(rootEl);
  }
  ES.ui.screens.report = { mount: mount, unmount: function () {} };
})(typeof window !== 'undefined' ? window : globalThis);
