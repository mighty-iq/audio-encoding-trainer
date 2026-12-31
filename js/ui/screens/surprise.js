/* Screen 'surprises' — Settings › Surprises (PLAN-v1.2 B7; CONTRACTS-v1.2 §2.4; R19 §6.2–§6.5, §8.1; R18 §5.1 (3)).
   First visit: the opt-in in four short steps (what it is, with where surprises come and who should leave them off →
   hear the loudest one at the cap, with Soft's loudest and Stop right there → a briefing of about 20 seconds → your
   settings on one screen: Soft suggested, every kind on, Change beside each), then a summary of where and when they
   start. fixT12 (FRESH-12 M11): about 250 words on the default path, readable in well under five minutes; the details
   (the other strengths, each kind, the call sign) open with Change. Later visits: the settings (mode, kinds, call sign,
   the sample and the briefing again) and the per-kind opt-outs for scene changes (A2). No health questions. The flow
   can be left at any step: nothing changes until Done. Nothing on this screen moves while the sample plays. MIT. */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  function SU() { return ES.ui.surprise; }
  function parts() { return ES.ui.settingsParts; }
  var STEPS = ['what', 'sample', 'brief', 'set', 'done'];
  var flow = null;                                      // {i, mode, kinds, myCall, played, open} while the opt-in runs
  var NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

  function stepHead(i, title) {
    return [U.el('p', { class: 'eyebrow mono', 'data-step': STEPS[i] }, 'Surprises · step ' + (i + 1) + ' of 4'),
      U.el('h1', { class: 'h-big', tabindex: '-1', 'data-autofocus': '' }, title)];
  }
  function nav(primary, secondary) { return U.el('div', { class: 'surprise-nav row-buttons' }, [primary, secondary || null]); }
  function next(label, attrs, kind) { return ES.ui.button(label, { kind: kind || 'primary', attrs: Object.assign({ 'data-surprise-next': '' }, attrs || {}), onClick: function () { go(flow.i + 1); } }); }
  function leave(label) { return ES.ui.button(label || 'Not now', { kind: 'ghost', attrs: { 'data-surprise-leave': '' }, onClick: function () { SU().stopSample(); flow = null; ES.core.router.back(); } }); }
  function list(items) { return U.el('ul', { class: 'surprise-list' }, items.map(function (t) { return U.el('li', null, t); })); }
  /** Where surprises come (RV12-claims C12-03, C12-07; DECISIONS 2026-12-17 17:37 UTC): training sets in the modes
      that schedule them, the Lab's two check-ins made for them, never tutorials or the daily minute. */
  var WHERE = 'Where: training sets (not in Path or Free mode) and two Lab check-ins that say so first; never in tutorials or the daily minute.';
  /** The unlock rule as the engine has it (events.js ready(): one of the family's exercises that are on in the player's
      mix has three training days, and a week has passed since the first session; C12-06, 1.3 X6). */
  function waitLine(f) {
    var ns = f.names && f.names.length ? f.names : [f.id === 'far' ? 'Far' : 'Crowd'];
    return (f.id === 'far' ? 'Far opens' : f.name + ' open') + ' after three training days in ' +
      (ns.length > 1 ? 'one of them (' + ns.slice(0, -1).join(', ') + ' or ' + ns[ns.length - 1] + ')' : ns[0]) + ', once a week has passed since your first session' +
      (f.days != null ? ' (' + Math.min(f.days, 3) + ' of 3 days' + (ns.length > 1 && f.head ? ' in ' + f.head : '') + ' so far)' : '') + '.';
  }

  // ---- the steps
  function what() {
    return stepHead(0, 'A listening game with surprises').concat([
      list([
        'Keep hold of a voice when something loud cuts in: sirens, horns, dishes, cheers, a name called out. Never an air-raid wail, explosion, gunfire or scream.',
        WHERE
      ]),
      SU().testOpen() ? U.el('p', { class: 'hint', 'data-test-open': '' }, SU().TEST_LINE) : null,
      U.el('p', { class: 'hint surprise-who', 'data-surprise-who': '' }, SU().WHO),
      nav(next('Hear the loudest one'), leave())
    ]);
  }
  function sample() {
    var status = U.el('p', { class: 'hint', role: 'status', 'aria-live': 'polite', 'data-sample-status': '' }, '');
    var nextBtn = next(flow.played ? 'Next' : 'Go on without it', null, flow.played ? 'primary' : 'ghost');
    function done(r, m) {
      if (r.ok) { flow.played = true; status.textContent = m === 'soft' ? 'That was Soft’s loudest. Soft is suggested to start.' : 'That was Full’s loudest. Soft’s loudest is gentler.'; }
      else if (r.why === 'stopped') status.textContent = 'Stopped.';
      else if (r.why === 'no-sample') { flow.played = true; status.textContent = 'The sample needs the training sounds, which this build does not have. You can go on; Soft is suggested to start.'; }
      else status.textContent = r.silent ? 'No sound came out. Check the volume, then play it again.' : 'The sample could not play. You can go on; Soft is suggested to start.';
      if (flow.played) { nextBtn.className = nextBtn.className.replace('btn-ghost', 'btn-primary'); nextBtn.querySelector('.btn-label').textContent = 'Next'; }
    }
    function play(m) {
      if (m === 'soft') flow.mode = 'soft';
      status.textContent = m === 'soft' ? 'Playing Soft’s loudest, over a voice.' : 'Playing Full’s loudest, over a voice.';
      SU().sample(m, { kinds: flow.kinds }).then(function (r) { if (flow) done(r, m); });
    }
    return stepHead(1, 'Hear the loudest one first').concat([
      // FRESH-12 L7: Full is named for what it is before its sound plays; "Soft’s loudest" says what the second key plays
      // fixT12 (FRESH-12b L9): the two strengths are named first; the main key plays Full's loudest, the worst case
      U.el('p', null, 'Two strengths: Soft (suggested) and Full. Hear Full’s loudest first, over a voice, at your usual volume.'),
      U.el('div', { class: 'row-buttons surprise-sample' }, [
        ES.ui.button('Full’s loudest', { kind: 'primary', attrs: { 'data-sample-play': '' }, onClick: function () { play('full'); } }),
        ES.ui.button('Soft’s loudest', { attrs: { 'data-sample-soft': '' }, onClick: function () { play('soft'); } }),
        ES.ui.button('Stop', { attrs: { 'data-sample-stop': '' }, onClick: function () { SU().stopSample(); status.textContent = 'Stopped.'; } })
      ]),
      status,
      nav(nextBtn, leave())
    ]);
  }
  function brief() {
    return stepHead(2, 'Before your first surprise').concat([
      U.el('dl', { class: 'surprise-brief' }, [].concat.apply([], SU().BRIEFING.map(function (b) { return [U.el('dt', null, b[0]), U.el('dd', null, b[1])]; }))),
      nav(next('Got it', { 'data-brief-ok': '' }), leave())
    ]);
  }
  function choice(name, items, value, onPick, attr) {
    var box = U.el('div', { class: 'surprise-choices', role: 'radiogroup', 'aria-label': name });
    items.forEach(function (it) {
      var b = U.el('button', { type: 'button', class: 'surprise-choice', role: 'radio', 'aria-checked': String(it[0] === value), tabindex: it[0] === value ? '0' : '-1' },
        [U.el('strong', null, it[1]), it[2] ? U.el('span', { class: 'hint' }, it[2]) : null, it[3] ? U.el('span', { class: 'chip' }, it[3]) : null]);
      b.setAttribute(attr, it[0]);
      b.addEventListener('click', function () { pick(b, it[0]); });
      box.appendChild(b);
    });
    function pick(b, v) {
      Array.prototype.forEach.call(box.children, function (c) { var me = c === b; c.setAttribute('aria-checked', String(me)); c.tabIndex = me ? 0 : -1; });
      onPick(v);
    }
    // arrows move the choice (a radio group); Tab leaves it
    box.addEventListener('keydown', function (e) {
      var k = e.key, kids = Array.prototype.slice.call(box.children), i = kids.indexOf(e.target);
      if (i < 0 || ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].indexOf(k) < 0) return;
      e.preventDefault();
      var j = (i + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : kids.length - 1)) % kids.length;
      kids[j].focus(); kids[j].click();
    });
    return box;
  }
  /** The call sign's line (RV12-claims C12-05, C12-14; DECISIONS 2026-12-17 17:37 UTC: noticing is optional and
      unscored; "I heard my name" is right whenever the call sign was said in the trial). */
  var CALL_TEXT = 'At Full, from the step where names are called out, someone now and then calls your call sign, or a voice says it. Tap “I heard my name” when you hear it: the feedback tells you whether you caught it.';
  function shortMode(m) {
    var n = SU().nums();
    return m === 'soft' ? 'Soft, gentler' + (n.softDb != null ? ': at most ' + n.softDb + ' dB over the voice' : '') + ' (suggested)'
      : m === 'full' ? 'Full, the whole ladder' + (n.fullDb != null ? ': up to ' + n.fullDb + ' dB over the voice' : '') : 'Off';
  }
  function kindsOn() { return SU().KINDS.filter(function (k) { return flow.kinds[k[0]] !== false; }).length; }
  /** fixT12 (FRESH-12b L14): the summary says that the gentlest kinds come first (the ladder's first steps). */
  function kindsSum() { var n = kindsOn(), all = SU().KINDS.length; return (n === all ? 'All ' + NUM[all] + ' on' : n + ' of ' + all + ' on') + ', gentlest first'; }
  /** Step 4: the defaults on one screen (FRESH-12 M11): strength, kinds and (at Full) the call sign, each with Change. */
  function setStep() {
    var P = parts(), open = flow.open = flow.open || {};
    function row(id, label, summary, panel) {
      var sum = U.el('span', { class: 'hint', 'data-set-summary': id }, summary);
      var body = U.el('div', { class: 'surprise-set-panel', id: 'set-panel-' + id, hidden: !open[id] }, panel);
      var btn = ES.ui.button(open[id] ? 'Close' : 'Change', { small: true, kind: 'ghost', attrs: { 'data-set-change': id, 'aria-expanded': String(!!open[id]), 'aria-controls': 'set-panel-' + id }, onClick: function () {
        open[id] = !open[id];
        body.hidden = !open[id];
        btn.setAttribute('aria-expanded', String(open[id]));
        btn.querySelector('.btn-label').textContent = open[id] ? 'Close' : 'Change';
      } });
      return { el: U.el('section', { class: 'surprise-set-row', 'data-set-row': id }, [U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, label), sum]), btn]), body]), sum: sum };
    }
    var callRow = null, note = U.el('p', { class: 'hint', role: 'status', 'data-kinds-note': '' }, SU().kindsNote ? SU().kindsNote(flow.kinds, flow.mode) : '');
    note.hidden = !note.textContent;
    function paintNote() { var t = SU().kindsNote ? SU().kindsNote(flow.kinds, flow.mode) : ''; note.textContent = t; note.hidden = !t; }
    var modeItems = [['soft', 'Soft', SU().modeText('soft'), 'Suggested to start'], ['full', 'Full', SU().modeText('full')], ['off', 'Off', SU().modeText('off')]];
    var mode = row('mode', 'Strength', shortMode(flow.mode), [choice('Surprise strength', modeItems, flow.mode, function (v) {
      flow.mode = v; mode.sum.textContent = shortMode(v); doneBtn.querySelector('.btn-label').textContent = v === 'off' ? 'Done' : 'Turn on'; paintNote();
      if (callRow) callRow.el.hidden = v !== 'full';
    }, 'data-mode')]);
    var kinds = row('kinds', 'Kinds', kindsSum(), [
      U.el('p', { class: 'hint' }, 'Switch off any kind you would rather not hear; the rest still train you.'),
      U.el('div', { class: 'surprise-kinds' }, SU().KINDS.map(function (k) {
        return P.toggle(k[1], k[2], flow.kinds[k[0]] !== false, function (v) {
          flow.kinds[k[0]] = v; kinds.sum.textContent = kindsSum(); paintNote();
        }, { key: 'kind-' + k[0] });
      })), note]);
    var names = SU().callSigns();
    var cnote = U.el('p', { class: 'hint', role: 'status', 'data-call-note': '' }, flow.myCall ? 'Your call sign: ' + SU().cap(flow.myCall) + '.' : 'None picked yet.');
    var box = choice('Your call sign', names.map(function (n) { return [n, SU().cap(n)]; }), flow.myCall, function (v) {
      flow.myCall = v; cnote.textContent = 'Your call sign: ' + SU().cap(v) + '.'; callRow.sum.textContent = SU().cap(v);
    }, 'data-call');
    box.classList.add('surprise-calls');
    callRow = row('call', 'Your call sign', flow.myCall ? SU().cap(flow.myCall) : 'None yet', [
      U.el('p', { class: 'hint' }, CALL_TEXT),
      flow.kinds.callout === false ? U.el('p', { class: 'hint' }, 'Names called out are switched off, so this waits until you switch them on.') : null,
      box, cnote,
      U.el('div', { class: 'row-buttons' }, [ES.ui.button('Pick one for me', { small: true, kind: 'ghost', attrs: { 'data-call-auto': '' }, onClick: function () {
        if (!names.length) return;
        var n = names[Math.floor(Math.random() * names.length)], b = box.querySelector('[data-call="' + n + '"]');
        if (b) b.click();
      } })])]);
    callRow.el.hidden = flow.mode !== 'full';
    // fixT12 (FRESH-12b L11): the button that switches surprises on says so
    var doneBtn = ES.ui.button(flow.mode === 'off' ? 'Done' : 'Turn on', { kind: 'primary', attrs: { 'data-surprise-finish': '' }, onClick: function () {
      SU().save(flow.mode === 'off' ? { mode: 'off', briefedAt: Date.now() } : { mode: flow.mode, kinds: flow.kinds, myCall: flow.myCall || '', briefedAt: Date.now() });
      if (flow.mode !== 'off' && SU().familiesSeen) SU().familiesSeen();
      go(STEPS.indexOf('done'));
    } });
    return stepHead(3, 'Your settings').concat([mode.el, kinds.el, callRow.el,
      U.el('p', { class: 'hint' }, 'Change any of it later in Settings › Surprises.'),
      nav(doneBtn, leave('Leave it off'))]);
  }
  function whereText() {
    var open = SU().families(), wait = SU().pending();
    if (SU().mode() === 'off') return 'Surprises stay off. You can turn them on here any time.';
    var out = [];
    // FRESH-12 L7: one list of exercises ("Crowd, Conversation, Repair or Far"), not two lists joined by "or"
    var exs = [].concat.apply([], open.map(function (f) { return f.id === 'far' ? ['Far'] : ['Crowd', 'Conversation', 'Repair']; }));
    if (open.length) out.push('They come in your next ' + (exs.length > 1 ? exs.slice(0, -1).join(', ') + ' or ' + exs[exs.length - 1] : exs[0]) + ' set.');
    // the opt-in's last step names the families still closed only when none is open (Settings always lists them)
    if (!open.length || !flow) wait.forEach(function (f) { out.push(waitLine(f)); });
    return out.join(' ');
  }
  function doneStep() {
    var m = SU().mode();
    return [U.el('p', { class: 'eyebrow mono' }, 'Surprises'), U.el('h1', { class: 'h-big', tabindex: '-1', 'data-autofocus': '', 'data-step': 'done' }, m === 'off' ? 'Surprises are off' : 'Surprises: ' + (m === 'soft' ? 'Soft' : 'Full')),
      U.el('p', { 'data-where': '' }, whereText()),
      m === 'off' ? null : U.el('p', { class: 'hint' }, SU().BET),
      nav(ES.ui.button('Done', { kind: 'primary', attrs: { 'data-surprise-done': '' }, onClick: function () { flow = null; ES.core.router.back(); } }))];
  }
  var BUILD = { what: what, sample: sample, brief: brief, set: setStep, done: doneStep };

  // ---- the settings, once the briefing was read
  function settingsView() {
    var P = parts(), s = SU().get(), m = SU().mode(), status = U.el('p', { class: 'hint', role: 'status', 'aria-live': 'polite', 'data-sample-status': '' }, '');
    var modeHint = U.el('p', { class: 'hint', 'data-mode-text': '' }, SU().modeText(m));
    var where = U.el('p', { class: 'hint', 'data-where': '' }, whereText());
    // RV12-play L3: the call sign's select is a 44-px row control (css .surprise-select)
    var sel = U.el('select', { class: 'surprise-select', 'aria-label': 'Your call sign', 'data-call-select': '' }, [U.el('option', { value: '' }, 'None')].concat(
      SU().callSigns().map(function (n) { return U.el('option', { value: n }, SU().cap(n)); })));
    sel.value = s.myCall || '';
    sel.addEventListener('change', function () { SU().save({ myCall: sel.value }); ES.ui.toast('Call sign saved'); });
    var kinds = s.kinds || {};
    // RV12-play H3 (fixE12's kindsNote): one line under the switches when they leave the gentlest steps without a kind
    var knote = U.el('p', { class: 'hint', role: 'status', 'data-kinds-note': '' }, SU().kindsNote ? SU().kindsNote(kinds, m) : '');
    knote.hidden = !knote.textContent;
    function paintKnote() { var t = SU().kindsNote ? SU().kindsNote(SU().get().kinds || {}, SU().mode()) : ''; knote.textContent = t; knote.hidden = !t; }
    return [U.el('h1', { class: 'h-big' }, 'Surprises'),
      U.el('p', { class: 'lead' }, 'A listening game with surprises: keep hold of the voice when something loud happens.'),
      P.section('Strength', [
        P.seg('Surprise strength', [['off', 'Off'], ['soft', 'Soft'], ['full', 'Full']], m, function (v) {
          SU().save({ mode: v }); modeHint.textContent = SU().modeText(v); where.textContent = whereText(); paintKnote();
          ES.ui.toast(v === 'off' ? 'Surprises off' : 'Surprises: ' + (v === 'soft' ? 'Soft' : 'Full'));
        }),
        modeHint, where,
        SU().testOpen() ? U.el('p', { class: 'hint', 'data-test-open': '' }, SU().TEST_LINE) : null,
        U.el('div', { class: 'row-buttons' }, [
          ES.ui.button('Hear the loudest one', { small: true, attrs: { 'data-sample-play': '' }, onClick: function () {
            var mm = SU().mode() === 'soft' ? 'soft' : 'full';
            status.textContent = mm === 'soft' ? 'Playing Soft’s loudest, over a voice.' : 'Playing Full’s loudest, over a voice.';
            SU().sample(mm).then(function (r) { status.textContent = r.ok ? 'Done.' : r.why === 'stopped' ? 'Stopped.' : r.why === 'no-sample' ? 'The sample needs the training sounds, which this build does not have.' : 'The sample could not play.'; });
          } }),
          ES.ui.button('Stop', { small: true, kind: 'ghost', attrs: { 'data-sample-stop': '' }, onClick: function () { SU().stopSample(); status.textContent = 'Stopped.'; } }),
          ES.ui.button('Read the briefing', { small: true, kind: 'ghost', attrs: { 'data-brief-again': '' }, onClick: function () {
            ES.ui.sheet({ title: 'Before a surprise', body: function (b) {
              b.appendChild(U.el('dl', { class: 'surprise-brief' }, [].concat.apply([], SU().BRIEFING.map(function (x) { return [U.el('dt', null, x[0]), U.el('dd', null, x[1])]; }))));
            }, actions: [{ label: 'Close', kind: 'primary' }] });
          } })
        ]),
        status
      ], 'strength'),
      P.section('Kinds', SU().KINDS.map(function (k) {
        return P.toggle(k[1], k[2], kinds[k[0]] !== false, function (v) { var o = {}; o[k[0]] = v; SU().save({ kinds: o }); paintKnote(); }, { key: 'kind-' + k[0] });
      }).concat([knote]), 'kinds'),
      P.section('Your call sign', [U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Your call sign'),
        U.el('span', { class: 'hint' }, CALL_TEXT)]), sel])], 'call'),
      // RV12-claims C12-07 (DECISIONS 2026-12-17 17:37 UTC): scene changes come in the modes that schedule sets
      P.section('Scene changes', [U.el('p', { class: 'hint' }, 'For everyone, surprises or not, in Edge, Focus, Variety and Storm sets (Path and Free stay as they are): once your level holds, the scene starts to move. One new kind comes in a training day.')].concat(
        SU().CHANGES.map(function (c) { return P.toggle(c[1], c[2], SU().changes()[c[0]] !== false, function (v) { SU().saveChange(c[0], v); }, { key: 'change-' + c[0] }); })), 'changes'),
      U.el('p', { class: 'hint surprise-who', 'data-surprise-who': '' }, SU().WHO)];
  }

  // ---- mount
  var root = null;
  function render() {
    if (!root) return;
    U.clear(root);
    var body = flow ? BUILD[STEPS[flow.i]]() : settingsView();
    root.appendChild(U.el('div', { class: 'wrap surprise' + (flow ? ' surprise-flow' : ''), 'data-surprise-screen': flow ? STEPS[flow.i] : 'settings' },
      [ES.ui.w.header({ back: true, title: flow ? null : 'Settings', settings: false })].concat(body, [ES.ui.w.footer()])));
    var h = root.querySelector('h1');
    if (h && flow) U.focus(h);
  }
  function go(i) {
    SU().stopSample();
    if (!flow) return;
    flow.i = Math.max(0, Math.min(STEPS.length - 1, i));
    render();
    if (typeof window !== 'undefined' && window.scrollTo) { try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } }
  }
  function mount(el, params) {
    root = el;
    var s = SU().get(), fresh = !s.briefedAt || (params && params.step);
    if (fresh) {
      var kinds = {};
      SU().KINDS.forEach(function (k) { kinds[k[0]] = !(s.kinds && s.kinds[k[0]] === false); });
      flow = { i: Math.max(0, STEPS.indexOf((params && params.step) || 'what')), mode: s.mode === 'full' ? 'full' : 'soft', kinds: kinds, myCall: s.myCall || '', played: !!s.sampleAt, open: {} };
    } else flow = null;
    render();
  }
  function unmount() { SU().stopSample(); root = null; flow = null; }

  /** The phone's Back: one step back in the opt-in, out of it from its first step and once it is done (RV121 L6, R4). */
  function onBack() { if (!flow || flow.i === 0 || STEPS[flow.i] === 'done') return false; go(flow.i - 1); return true; }
  if (!ES.ui.screens.surprises) ES.ui.screens.surprises = { mount: mount, unmount: unmount, onBack: onBack, spareBacks: 3 };
  ES.ui.surpriseScreen = { STEPS: STEPS, go: go, state: function () { return flow ? { step: STEPS[flow.i], mode: flow.mode, myCall: flow.myCall, played: flow.played } : null; } };
})(window.ES);
