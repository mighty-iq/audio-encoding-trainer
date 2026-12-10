/* Screen 'surprises' — Settings › Surprises (PLAN-v1.2 B7; CONTRACTS-v1.2 §2.4; R19 §6.2–§6.5, §8.1; R18 §5.1 (3)).
   First visit: the opt-in in six short steps (what it is → hear one sample at the cap, with Turn it down and Stop right
   there → a 20-second briefing → Off / Soft / Full, Soft suggested → a switch per kind → your call sign), then a
   summary of where and when they start. Later visits: the settings (mode, kinds, call sign, the sample and the
   briefing again) and the per-kind opt-outs for scene changes (A2, for everyone). No health questions. The flow can be
   left at any step: nothing changes until the mode step is confirmed. Nothing on this screen moves while the sample
   plays. MIT licence. */
(function (ES) {
  'use strict';
  var U = ES.core.util;
  function SU() { return ES.ui.surprise; }
  function parts() { return ES.ui.settingsParts; }
  var STEPS = ['what', 'sample', 'brief', 'mode', 'kinds', 'call', 'done'];
  var flow = null;                                      // {i, mode, kinds, myCall, played} while the opt-in runs

  function stepHead(i, title) {
    return [U.el('p', { class: 'eyebrow mono', 'data-step': STEPS[i] }, 'Surprises · step ' + (i + 1) + ' of 6'),
      U.el('h1', { class: 'h-big', tabindex: '-1', 'data-autofocus': '' }, title)];
  }
  function nav(primary, secondary) { return U.el('div', { class: 'surprise-nav row-buttons' }, [primary, secondary || null]); }
  function next(label, attrs, kind) { return ES.ui.button(label, { kind: kind || 'primary', attrs: Object.assign({ 'data-surprise-next': '' }, attrs || {}), onClick: function () { go(flow.i + 1); } }); }
  function leave(label) { return ES.ui.button(label || 'Not now', { kind: 'ghost', attrs: { 'data-surprise-leave': '' }, onClick: function () { SU().stopSample(); flow = null; ES.core.router.back(); } }); }
  function list(items) { return U.el('ul', { class: 'surprise-list' }, items.map(function (t) { return U.el('li', null, t); })); }

  // ---- the steps
  function what() {
    return stepHead(0, 'A listening game with surprises').concat([
      U.el('p', { class: 'lead' }, 'Practise keeping hold of the voice when something loud happens: an ambulance goes by, a horn, a tray of dishes, a cheer, someone calls a name.'),
      list([
        'What you hear: everyday sounds only, made by Earshot itself: sirens, car horns, alarm beeps, dishes and doors, cheers and laughter, raised voices, names called out, the room getting louder. Never an air-raid wail, an explosion, gunfire or a scream.',
        SU().howOften(),
        'How loud: you choose Soft or Full in a moment, after hearing the loudest one. They start gentle and grow as you hold the voice through them, and step back down when you stop them or find them hard.',
        'Where: ' + SU().FAMILIES.crowd + ' once Crowd is ready, Far once Far is ready. Never in tutorials, the Lab’s check-ins or the daily minute.'
      ]),
      SU().testOpen() ? U.el('p', { class: 'hint', 'data-test-open': '' }, SU().TEST_LINE) : null,
      U.el('p', { class: 'hint surprise-who', 'data-surprise-who': '' }, SU().WHO),
      nav(next('Hear the loudest one'), leave())
    ]);
  }
  function sample() {
    var status = U.el('p', { class: 'hint', role: 'status', 'aria-live': 'polite', 'data-sample-status': '' }, 'Set your volume as you usually train, then play it.');
    var nextBtn = next(flow.played ? 'Next' : 'Go on without it', null, flow.played ? 'primary' : 'ghost');
    function done(r, m) {
      if (r.ok) { flow.played = true; status.textContent = m === 'soft' ? 'That was Soft’s loudest. Soft is suggested to start.' : 'That was Full’s loudest. Soft stays gentler: Turn it down plays it.'; }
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
      U.el('p', null, 'This is the loudest surprise Full plays, over a voice, so that you meet it here rather than in a set.'),
      U.el('div', { class: 'row-buttons surprise-sample' }, [
        ES.ui.button('Play it', { kind: 'primary', attrs: { 'data-sample-play': '' }, onClick: function () { play('full'); } }),
        ES.ui.button('Turn it down', { attrs: { 'data-sample-soft': '' }, onClick: function () { play('soft'); } }),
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
  function modeStep() {
    var items = [['soft', 'Soft', SU().modeText('soft'), 'Suggested to start'], ['full', 'Full', SU().modeText('full')], ['off', 'Off', SU().modeText('off')]];
    var nextBtn = ES.ui.button(flow.mode === 'off' ? 'Done' : 'Next', { kind: 'primary', attrs: { 'data-surprise-next': '' }, onClick: function () {
      if (flow.mode === 'off') { SU().save({ mode: 'off', briefedAt: Date.now() }); go(STEPS.indexOf('done')); } else go(flow.i + 1);
    } });
    return stepHead(3, 'How strong?').concat([
      choice('Surprise strength', items, flow.mode, function (v) { flow.mode = v; nextBtn.querySelector('.btn-label').textContent = v === 'off' ? 'Done' : 'Next'; }, 'data-mode'),
      U.el('p', { class: 'hint' }, 'Change it any time in Settings › Surprises.'),
      nav(nextBtn, leave())
    ]);
  }
  function kindsStep() {
    var P = parts();
    return stepHead(4, 'Which kinds?').concat([
      U.el('p', null, 'Switch off any kind you would rather not hear. The rest still train you.'),
      U.el('div', { class: 'surprise-kinds' }, SU().KINDS.map(function (k) {
        return P.toggle(k[1], k[2], flow.kinds[k[0]] !== false, function (v) { flow.kinds[k[0]] = v; }, { key: 'kind-' + k[0] });
      })),
      nav(next('Next'), leave())
    ]);
  }
  function callStep() {
    var names = SU().callSigns();
    var note = U.el('p', { class: 'hint', role: 'status', 'data-call-note': '' }, flow.myCall ? 'Your call sign: ' + SU().cap(flow.myCall) + '.' : 'None picked yet.');
    var box = choice('Your call sign', names.map(function (n) { return [n, SU().cap(n)]; }), flow.myCall, function (v) { flow.myCall = v; note.textContent = 'Your call sign: ' + SU().cap(v) + '.'; }, 'data-call');
    box.classList.add('surprise-calls');
    var off = flow.kinds.callout === false;
    function finish() {
      SU().save({ mode: flow.mode, kinds: flow.kinds, myCall: flow.myCall || '', briefedAt: Date.now() });
      go(STEPS.indexOf('done'));
    }
    return stepHead(5, 'Your call sign').concat([
      U.el('p', null, 'Now and then at Full, someone calls your call sign from elsewhere in the room. When you hear it, tap “I heard my name”: noticing it scores. Earshot never asks you to ignore what matters.'),
      off ? U.el('p', { class: 'hint' }, 'Names called out are switched off, so this waits until you switch them on.') : null,
      box, note,
      nav(ES.ui.button('Pick one for me', { kind: 'ghost', attrs: { 'data-call-auto': '' }, onClick: function () {
        if (!names.length) return;
        var n = names[Math.floor(Math.random() * names.length)], b = box.querySelector('[data-call="' + n + '"]');
        if (b) b.click();
      } }), null),
      nav(ES.ui.button('Done', { kind: 'primary', attrs: { 'data-surprise-finish': '' }, onClick: finish }), leave('Leave it off'))
    ]);
  }
  function whereText() {
    var open = SU().families(), wait = SU().pending();
    if (SU().mode() === 'off') return 'Surprises stay off. You can turn them on here any time.';
    var out = [];
    if (open.length) out.push('They come in your next ' + open.map(function (f) { return f.name; }).join(' or ') + ' set.');
    wait.forEach(function (f) {
      out.push(f.name + ' opens after three training days there and your first week' + (f.days != null ? ' (' + Math.min(f.days, 3) + ' of 3 days so far)' : '') + '.');
    });
    return out.join(' ');
  }
  function doneStep() {
    var m = SU().mode();
    return [U.el('p', { class: 'eyebrow mono' }, 'Surprises'), U.el('h1', { class: 'h-big', tabindex: '-1', 'data-autofocus': '', 'data-step': 'done' }, m === 'off' ? 'Surprises are off' : 'Surprises: ' + (m === 'soft' ? 'Soft' : 'Full')),
      U.el('p', { 'data-where': '' }, whereText()),
      m === 'off' ? null : U.el('p', { class: 'hint' }, 'Between trials, “Stop surprises” ends them for the rest of a session.'),
      m === 'off' ? null : U.el('p', { class: 'hint' }, SU().BET),
      nav(ES.ui.button('Done', { kind: 'primary', attrs: { 'data-surprise-done': '' }, onClick: function () { flow = null; ES.core.router.back(); } }))];
  }
  var BUILD = { what: what, sample: sample, brief: brief, mode: modeStep, kinds: kindsStep, call: callStep, done: doneStep };

  // ---- the settings, once the briefing was read
  function settingsView() {
    var P = parts(), s = SU().get(), m = SU().mode(), status = U.el('p', { class: 'hint', role: 'status', 'aria-live': 'polite', 'data-sample-status': '' }, '');
    var modeHint = U.el('p', { class: 'hint', 'data-mode-text': '' }, SU().modeText(m));
    var where = U.el('p', { class: 'hint', 'data-where': '' }, whereText());
    var sel = U.el('select', { 'aria-label': 'Your call sign', 'data-call-select': '' }, [U.el('option', { value: '' }, 'None')].concat(
      SU().callSigns().map(function (n) { return U.el('option', { value: n }, SU().cap(n)); })));
    sel.value = s.myCall || '';
    sel.addEventListener('change', function () { SU().save({ myCall: sel.value }); ES.ui.toast('Call sign saved'); });
    var kinds = s.kinds || {};
    return [U.el('h1', { class: 'h-big' }, 'Surprises'),
      U.el('p', { class: 'lead' }, 'A listening game with surprises: keep hold of the voice when something loud happens.'),
      P.section('Strength', [
        P.seg('Surprise strength', [['off', 'Off'], ['soft', 'Soft'], ['full', 'Full']], m, function (v) {
          SU().save({ mode: v }); modeHint.textContent = SU().modeText(v); where.textContent = whereText();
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
        return P.toggle(k[1], k[2], kinds[k[0]] !== false, function (v) { var o = {}; o[k[0]] = v; SU().save({ kinds: o }); }, { key: 'kind-' + k[0] });
      }), 'kinds'),
      P.section('Your call sign', [U.el('div', { class: 'row' }, [U.el('span', { class: 'row-text' }, [U.el('strong', null, 'Your call sign'),
        U.el('span', { class: 'hint' }, 'At Full, now and then someone calls it from elsewhere in the room; tap “I heard my name” when you hear it.')]), sel])], 'call'),
      P.section('Scene changes', [U.el('p', { class: 'hint' }, 'For everyone, surprises or not: once your level holds, the scene starts to move. One new kind comes in a training day.')].concat(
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
    if (STEPS[flow.i] === 'call' && flow.mode === 'off') flow.i = STEPS.indexOf('done');
    render();
    if (typeof window !== 'undefined' && window.scrollTo) { try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } }
  }
  function mount(el, params) {
    root = el;
    var s = SU().get(), fresh = !s.briefedAt || (params && params.step);
    if (fresh) {
      var kinds = {};
      SU().KINDS.forEach(function (k) { kinds[k[0]] = !(s.kinds && s.kinds[k[0]] === false); });
      flow = { i: Math.max(0, STEPS.indexOf((params && params.step) || 'what')), mode: s.mode === 'full' ? 'full' : 'soft', kinds: kinds, myCall: s.myCall || '', played: !!s.sampleAt };
    } else flow = null;
    render();
  }
  function unmount() { SU().stopSample(); root = null; flow = null; }

  if (!ES.ui.screens.surprises) ES.ui.screens.surprises = { mount: mount, unmount: unmount };
  ES.ui.surpriseScreen = { STEPS: STEPS, go: go, state: function () { return flow ? { step: STEPS[flow.i], mode: flow.mode, myCall: flow.myCall, played: flow.played } : null; } };
})(window.ES);
