/* ES.ui.answerBox(trial, onDone, opts) — the answer area of a trial (1.1 M4; CONTRACTS-v1.1 §8; PLAN-v1.1 A2, A4, A6,
   A7; fields as m4-engine described them in docs/dev/requests.md, 2026-12-03 18:29 UTC):
   - tap: the closed-set keys (ES.ui.answerPanel; 4 options, or 6 at the hardest closed step as 3 × 2 keys);
   - type (question.mode 'type'): one line for the whole question (typeLayout 'one': what was said, in any order) or
     one line per question, labelled with it (typeLayout 'each', Echo); autocorrect, autocapitalize and spell-check
     off; Done or Enter in the last line answers. When Settings' "Answer by tapping" is on and every slot has options,
     a "Tap instead" link swaps in the keys (the answer is then a tapped one: mode 'tap', switched);
   - question.notThere: a "Not there" key beside the keys, the same on every trial of the set (so it never cues a
     "not there" trial; R9 §2.3); question.again: an "I didn't catch it" key (Crowd and Far) that hands over to
     opts.onAgain(response) — the trial view plays the same mix with the voice louder, then shows the answer.
   Both become active with the answers. opts.plain (tutorials, demos): keys only, never typing or the two extra keys.
   onDone(response) gets {picks, idx, rts, rt, mode, typed?, switched?, notThere?}; rt = ms from enable() to the first
   tap on a key or the first keystroke ("Tap instead" is not an answer), for the engine's fast-answer check.
   The handle has answerPanel's interface: el, enable, disable, lock, isLocked, focusFirst, mark(result),
   annotate(notes), destroy; plus typed() (true while the typed lines show). */
(function (ES, win) {
  'use strict';
  var U = ES.core.util;
  var KIND = { exact: '', typo: 'a typo, counted', homophone: 'sounds the same, counted', number: 'the same number, counted' };

  function notThereValue() { var s = ES.engine && ES.engine.score; return (s && s.NOT_THERE) || '(not there)'; }
  /** fix3-ui (FRESH-A L3): the two extra keys are explained where they first appear, once per player (profile.cards). */
  function cardSeen(id) { try { var c = (ES.core.store.peek('profile') || {}).cards || {}; return !!c[id]; } catch (e) { return true; } }
  function cardMark(ids) { if (!ids.length) return; ES.core.store.update('profile', function (r) { r.cards = r.cards || {}; ids.forEach(function (id) { if (!r.cards[id]) r.cards[id] = Date.now(); }); }); }
  function tapAllowed() { try { var p = ES.core.store.peek('profile'); return !!(p && p.settings && p.settings.answerTap); } catch (e) { return false; } }
  function hasOptions(slots) { return slots.length > 0 && slots.every(function (s) { return s && s.options && s.options.length >= 2 && s.kind !== 'locate'; }); }
  function str(v) { return v === null || v === undefined ? '' : String(v); }

  function answerBox(trial, onDone, opts) {
    opts = opts || {};
    var q = trial.question || { slots: [] }, slots = (q.slots || []).slice(0, 3), plain = !!opts.plain;
    var typing = !plain && q.mode === 'type' && slots.length > 0 && slots[0].kind !== 'locate';
    // 1.2 B-01 (engine12, requests 2026-12-11 00:12): a mixed question, exactly one slot typed and the others tapped
    var typedAt = typing && q.mixed ? slots.map(function (s) { return s && s.mode; }).indexOf('type') : -1;
    var mixed = typedAt >= 0 && slots.filter(function (s) { return s && s.mode === 'type'; }).length === 1 && slots.every(function (s, i) { return i === typedAt || (s.options && s.options.length >= 2); });
    var tapAt = mixed ? slots.map(function (s, i) { return i; }).filter(function (i) { return i !== typedAt; }) : [], tapResp = null;
    var layout = q.typeLayout === 'each' && slots.length > 1 ? 'each' : 'one';
    var root = U.el('div', { class: 'answer-box', 'data-mode': typing ? 'type' : 'tap' });
    var enabled = false, locked = false, enabledAt = 0, firstAt = 0, switched = false, panel = null, panelAt = 0;
    var form = null, inputs = [], doneBtn = null, typedOut = null, extras = null, ntKey = null, agKey = null, answeredBy = null, extrasTip = null, tipIds = [];
    // 1.2 C1/C2 (CONTRACTS-v1.2 §2.4; engine fields: question.actions, trial.coping, question.notice)
    var copeKeys = [], noKey = null, act = null, busy = false, noticed = false;
    function copeKinds() { var a = q.actions || {}, c = trial.coping || {}; return plain ? [] : ['again', 'lean'].filter(function (k) { return a[k] === true && c[k] && c[k].audio; }); }

    function first() { if (enabled && !locked && !firstAt) firstAt = Date.now(); }
    function finish(resp) {
      if (locked) return;
      locked = true;
      if (act) resp.act = act;                                   // C1: the coping action used on this trial
      if (noKey) resp.notice = noticed;                          // C2: "I heard my name" tapped (or not)
      if (resp.rt === undefined) resp.rt = firstAt ? firstAt - enabledAt : null;
      paint();
      if (typeof onDone === 'function') onDone(resp);
    }

    // ---- keys (the closed set) ----
    function buildPanel() {
      panel = ES.ui.answerPanel(slots, function (r) {
        var ok = (r.rts || []).filter(function (x) { return typeof x === 'number'; });
        // the first pick, on the box's clock (the keys may have opened later, after "Tap instead")
        if (!firstAt && ok.length) firstAt = (panelAt || enabledAt) + Math.min.apply(null, ok);
        answeredBy = 'key';
        var resp = { picks: r.picks, idx: r.idx, rts: r.rts, mode: 'tap' };
        if (switched) resp.switched = true;
        finish(resp);
      }, { enabled: false, label: opts.label, onPick: opts.onPick });
      return panel.el;
    }
    // ---- typed lines ----
    function buildForm() {
      form = U.el('form', { class: 'answer-type', 'data-layout': layout, novalidate: '', autocomplete: 'off' });
      var fields = layout === 'each' ? slots.map(function (s, i) { return { label: s.label || 'Answer ' + (i + 1) }; })
        : [{ label: q.typeLabel || 'Type what you heard' }];
      fields.forEach(function (f, i) {
        var id = U.uid('typed');
        var inp = U.el('input', { type: 'text', id: id, class: 'text-input type-input', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
          spellcheck: 'false', enterkeyhint: i === fields.length - 1 ? 'done' : 'next', inputmode: 'text', maxlength: '160', 'data-typed': String(i),
          placeholder: layout === 'each' ? '' : f.label, 'aria-label': f.label });
        inp.disabled = true;
        inp.addEventListener('input', first);
        inp.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          if (i < inputs.length - 1) U.focus(inputs[i + 1]); else submit();
        });
        inputs.push(inp);
        form.appendChild(layout === 'each' ? U.el('div', { class: 'type-row' }, [U.el('label', { class: 'answer-label', for: id }, f.label), inp])
          : U.el('div', { class: 'type-row' }, inp));
      });
      doneBtn = ES.ui.button('Done', { kind: 'primary', cls: 'type-done', attrs: { type: 'submit', 'data-type-done': '' } });
      doneBtn.disabled = true;
      var row = U.el('div', { class: 'type-actions' }, [doneBtn]);
      if (tapAllowed() && hasOptions(slots)) {
        row.appendChild(U.el('button', { type: 'button', class: 'btn btn-ghost btn-small tap-instead', 'data-tap-instead': '', on: { click: tapInstead } }, 'Tap instead'));
      }
      form.appendChild(row);
      form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
      // while a line has the focus the trial's picture steps aside (css .trial-body.is-typing), so a phone keyboard
      // leaves the prompt, the line and Done in view; the layout holds while the focus is anywhere in the answer box,
      // so pressing "I didn't catch it" or "Not there" never moves the key away before the press ends (RV11-a11y M3)
      form.addEventListener('focusin', function () { typingLayout(true); });
      root.addEventListener('focusout', function () { setTimeout(function () { if (!root.contains(win.document.activeElement)) typingLayout(false); }, 0); });
      typedOut = U.el('div', { class: 'typed-result', hidden: true, 'data-typed-result': '' });
      return U.el('div', { class: 'answer-typed' }, [form, typedOut]);
    }
    /** B-01: the typed question's own line first (a phone keyboard never covers it), then the keys of the tapped
        questions, each with its label; Done answers {mode:'type', typed:[line per question, '' for tapped], picks:[pick
        per tapped question, null for the typed one]}; Enter in the line answers once every tapped question has a pick. */
    function buildMixed() {
      form = U.el('form', { class: 'answer-type answer-mixed', 'data-layout': 'mixed', novalidate: '', autocomplete: 'off' });
      var s = slots[typedAt], id = U.uid('typed'), label = s.label || 'Answer ' + (typedAt + 1);
      var inp = U.el('input', { type: 'text', id: id, class: 'text-input type-input', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off',
        spellcheck: 'false', enterkeyhint: 'done', inputmode: 'text', maxlength: '160', 'data-typed': String(typedAt), 'aria-label': label });
      inp.disabled = true;
      inp.addEventListener('input', first);
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (tapResp) submitMixed(); else if (panel) panel.focusFirst();
      });
      inputs.push(inp);
      form.appendChild(U.el('div', { class: 'type-row', 'data-slot-mode': 'type' }, [U.el('label', { class: 'answer-label', for: id }, label), inp]));
      panel = ES.ui.answerPanel(tapAt.map(function (i) { return slots[i]; }), function (r) {
        var ok = (r.rts || []).filter(function (x) { return typeof x === 'number'; });
        if (!firstAt && ok.length) firstAt = (panelAt || enabledAt) + Math.min.apply(null, ok);
        tapResp = r; paint();
        if (doneBtn && !doneBtn.disabled) U.focus(inputs[0].value.trim() ? doneBtn : inputs[0]);
      }, { enabled: false, label: opts.label, onPick: opts.onPick });
      form.appendChild(U.el('div', { class: 'mixed-keys', 'data-slot-mode': 'tap' }, panel.el));
      doneBtn = ES.ui.button('Done', { kind: 'primary', cls: 'type-done', attrs: { type: 'submit', 'data-type-done': '' } });
      doneBtn.disabled = true;
      var row = U.el('div', { class: 'type-actions' }, [doneBtn]);
      if (tapAllowed() && hasOptions(slots)) row.appendChild(U.el('button', { type: 'button', class: 'btn btn-ghost btn-small tap-instead', 'data-tap-instead': '', on: { click: tapInstead } }, 'Tap instead'));
      form.appendChild(row);
      form.addEventListener('submit', function (e) { e.preventDefault(); submitMixed(); });
      form.addEventListener('focusin', function (e) { if (e.target === inp) typingLayout(true); });
      root.addEventListener('focusout', function () { setTimeout(function () { if (!root.contains(win.document.activeElement)) typingLayout(false); }, 0); });
      typedOut = U.el('div', { class: 'typed-result', hidden: true, 'data-typed-result': '' });
      return U.el('div', { class: 'answer-typed' }, [form, typedOut]);
    }
    function submitMixed() {
      if (!enabled || locked || !tapResp) return;
      var typed = slots.map(function (s, i) { return i === typedAt ? str(inputs[0].value).replace(/\s+/g, ' ').trim() : ''; });
      var picks = slots.map(function (s, i) { var j = tapAt.indexOf(i); return j < 0 ? null : tapResp.picks[j]; });
      var idx = slots.map(function (s, i) { var j = tapAt.indexOf(i); return j < 0 ? null : tapResp.idx[j]; });
      answeredBy = 'typed';
      finish({ mode: 'type', mixed: true, typed: typed, picks: picks, idx: idx, rts: [firstAt ? firstAt - enabledAt : null] });
      typingLayout(false);
      if (win.document.activeElement && form.contains(win.document.activeElement)) win.document.activeElement.blur();
    }
    function typingLayout(on) {
      var body = root.closest ? root.closest('.trial-body') : null;
      if (body) body.classList.toggle('is-typing', !!on && !locked);
    }
    function submit() {
      if (!enabled || locked) return;
      var vals = inputs.map(function (x) { return str(x.value).replace(/\s+/g, ' ').trim(); });
      answeredBy = 'typed';
      finish({ mode: 'type', typed: layout === 'each' ? vals : vals[0], picks: [], idx: [], rts: [firstAt ? firstAt - enabledAt : null] });
      typingLayout(false);
      if (win.document.activeElement && form.contains(win.document.activeElement)) win.document.activeElement.blur();   // the keyboard goes
    }
    /** "Tap instead" (Settings › Answer by tapping): the keys take the typed lines' place for this trial. */
    function tapInstead() {
      if (!enabled || locked || switched) return;
      switched = true;
      typing = false;
      if (mixed) { mixed = false; panel = null; tapResp = null; }
      typingLayout(false);
      root.setAttribute('data-mode', 'tap');
      var holder = form.parentNode;
      holder.parentNode.replaceChild(buildPanel(), holder);
      panelAt = Date.now();
      panel.enable();
      panel.focusFirst();
    }
    // ---- "Not there" and "I didn't catch it" ----
    function buildExtras() {
      if (plain || (!q.notThere && !q.again && !q.notice)) return null;
      extras = U.el('div', { class: 'answer-extras', 'data-extras': '' });
      // C2: offered on every event trial of a Full set, so it never tells which trial has the player's call sign
      if (q.notice) {
        noKey = U.el('button', { type: 'button', class: 'key key-extra key-notice', 'aria-pressed': 'false', 'data-notice': '', on: { click: function () {
          if (!enabled || locked) return;
          noticed = !noticed; noKey.setAttribute('aria-pressed', String(noticed));
        } } }, U.el('span', { class: 'key-t' }, q.notice.label || 'I heard my name'));
        extras.appendChild(noKey);
      }
      if (q.notThere) {
        ntKey = U.el('button', { type: 'button', class: 'key key-extra key-notthere', 'data-not-there': '', on: { click: function () {
          if (!enabled || locked) return;
          first(); answeredBy = 'notThere';
          finish({ notThere: true, picks: [], idx: [], rts: [firstAt - enabledAt], mode: typing ? 'type' : 'tap' });
        } } }, [U.el('span', { class: 'key-t' }, 'Not there'), U.el('span', { class: 'key-mark' }), U.el('span', { class: 'sr-only key-sr' })]);
        extras.appendChild(ntKey);
      }
      if (q.again && q.again.audio) {
        agKey = U.el('button', { type: 'button', class: 'key key-extra key-again', 'data-again': '', on: { click: function () {
          if (!enabled || locked) return;
          first(); answeredBy = 'again';
          var resp = { again: true, picks: [], idx: [], rts: [firstAt - enabledAt], mode: typing ? 'type' : 'tap' };
          resp.rt = firstAt - enabledAt;
          if (act) resp.act = act;
          if (noKey) resp.notice = noticed;
          locked = true; paint();
          if (typeof opts.onAgain === 'function') opts.onAgain(resp); else if (typeof onDone === 'function') onDone(resp);
        } } }, U.el('span', { class: 'key-t' }, q.again.label || 'I didn’t catch it'));
        extras.appendChild(agKey);
      }
      var tips = [];
      if (agKey && !cardSeen('x-again')) { tips.push('Not sure? “I didn’t catch it” replays it louder and counts as a miss.'); tipIds.push('x-again'); }
      if (ntKey && !cardSeen('x-notthere')) { tips.push('“Not there”: the voice you follow did not say the words this time.'); tipIds.push('x-notthere'); }
      if (tips.length) extrasTip = U.el('p', { class: 'hint answer-tip', 'data-extras-tip': '' }, tips.join(' '));
      return extras;
    }

    root.appendChild(mixed ? buildMixed() : typing ? buildForm() : buildPanel());
    var ex = buildExtras();
    // C1: "Say that again" and "Lean in" once a set each (question.actions); one per trial; the trial view plays
    // trial.coping[kind].audio while the keys wait, then the answer goes on (a word caught after it counts half in the
    // surprise tally: js/game/composure.js). RV12-play H4: they join the extra keys in one row (up to four keys), so an
    // event trial's answer fits a 640×360 screen; each is explained in one line the first time it appears (RV12-play
    // M5, FRESH-12 M4).
    var cks = copeKinds(), copeRule = null;
    if (cks.length) {
      if (!ex) ex = extras = U.el('div', { class: 'answer-extras', 'data-extras': '' });
      var copeSr = U.uid('cope'), COPE_NOTE = { again: 'without the surprise', lean: 'the voice louder' };
      cks.forEach(function (k) {
        // the first time a key appears it says what it does on a line of its own (the same words stay in its description)
        var fresh = !cardSeen('x-cope-' + k), note = fresh ? U.el('span', { class: 'key-note', 'data-cope-note': '' }, COPE_NOTE[k]) : null;
        if (fresh) tipIds.push('x-cope-' + k);
        var c = trial.coping[k], b = U.el('button', { type: 'button', class: 'key key-extra key-cope', 'data-cope': k, 'aria-describedby': copeSr, on: { click: function () {
          if (!enabled || locked || busy || act) return;
          // not an answer: the response time still runs from when the answers opened, so an answer after the repair is
          // never "too fast" (A7); the keys wait while it plays
          act = k; busy = true;
          if (panel) panel.disable();
          paint();
          var done = function () {
            busy = false; copeKeys.forEach(function (x) { x.hidden = true; }); firstAt = 0;
            if (panel && enabled && !locked) { panel.enable(); panelAt = Date.now(); }
            paint(); handle.focusFirst();
          };
          if (typeof opts.onCope === 'function') opts.onCope(k, done); else done();
        } } }, [U.el('span', { class: 'key-t' }, c.label || (k === 'again' ? 'Say that again' : 'Lean in')), note]);
        copeKeys.push(b); ex.appendChild(b);
      });
      ex.appendChild(U.el('span', { class: 'sr-only', id: copeSr }, 'Say that again plays the trial once more without the surprise; Lean in plays it once more with the voice louder from the surprise on. Once a set each; a word you catch after either counts half.'));
      // fixT12 (FRESH-12b L13): the first time, their rule is on screen too, just under the keys (where the screen has
      // the room: css .cope-rule; the description above says it to screen readers everywhere)
      if (cks.some(function (k) { return tipIds.indexOf('x-cope-' + k) >= 0; })) copeRule = U.el('p', { class: 'hint answer-tip cope-rule', 'data-cope-rule': '' }, 'Once a set each; a word you catch after either counts half.');
    }
    if (ex) root.appendChild(ex);
    if (extrasTip) root.appendChild(extrasTip);
    if (copeRule) root.appendChild(copeRule);

    function paint() {
      var live = enabled && !locked && !busy;
      inputs.forEach(function (x) { x.disabled = !live; });
      if (doneBtn) doneBtn.disabled = !live || (mixed && !switched && !tapResp);
      // aria-disabled only (as the option keys): a pressed key keeps the focus through the replay (RV11-a11y L2)
      [ntKey, agKey, noKey].concat(copeKeys).forEach(function (k) { if (k) k.setAttribute('aria-disabled', live ? 'false' : 'true'); });
      if (locked) typingLayout(false);
      root.classList.toggle('is-enabled', live);
      root.classList.toggle('is-locked', locked);
    }
    /** Typed answers after scoring: the line as typed, each keyword with ✓/✕ and how a typed word counted. */
    function markTyped(result) {
      var rs = (result && result.slots) || [];
      U.clear(typedOut);
      var said = layout === 'each' ? inputs.map(function (x) { return str(x.value).trim(); }).filter(Boolean).join(' · ') : str(inputs[0] && inputs[0].value).trim();
      typedOut.appendChild(U.el('p', { class: 'typed-line' }, said ? ['You typed: ', U.el('span', { class: 'typed-said' }, '“' + said + '”')] : 'You typed nothing.'));
      if (!result || result.isCatch || result.notThere || result.again) { form.hidden = true; typedOut.hidden = false; return; }
      var list = U.el('ul', { class: 'typed-keys', 'aria-label': 'Keywords' });
      slots.forEach(function (s, i) {
        var r = rs[i] || {}, ok = !!r.correct, note = ok && r.kind && KIND[r.kind] ? ' (“' + str(r.picked) + '”: ' + KIND[r.kind] + ')' : '';
        // R15 (fix3-engine): a line that held two candidates for a slot scores wrong and says so
        if (!ok && r.note) note = ' (' + str(r.note) + ')';
        list.appendChild(U.el('li', { class: 'typed-key ' + (ok ? 'is-right' : 'is-wrong'), 'data-kind': r.kind || '' }, [
          ES.ui.glyph(ok ? 'right' : 'wrong'),
          U.el('span', null, (layout === 'each' && s.label ? s.label + ' ' : '') + str(r.answer != null ? r.answer : s.answer) + note),
          U.el('span', { class: 'sr-only' }, ok ? ' (counted)' : ' (missed)')]));
      });
      typedOut.appendChild(list);
      form.hidden = true;
      typedOut.hidden = false;
    }
    /** B-01: a mixed answer marked: the typed line as typed with its keyword right or wrong (and how it counted), the
        tapped keys with ✓/✕. */
    function markMixed(result) {
      var rs = (result && result.slots) || [], r = rs[typedAt] || {}, s = slots[typedAt], ok = !!r.correct;
      var said = str(inputs[0] && inputs[0].value).trim(), note = ok && r.kind && KIND[r.kind] ? ' (“' + str(r.picked) + '”: ' + KIND[r.kind] + ')' : !ok && r.note ? ' (' + str(r.note) + ')' : '';
      U.clear(typedOut);
      typedOut.appendChild(U.el('p', { class: 'typed-line' }, said ? ['You typed: ', U.el('span', { class: 'typed-said' }, '“' + said + '”')] : 'You typed nothing.'));
      if (!(result && (result.isCatch || result.notThere || result.again))) {
        typedOut.appendChild(U.el('ul', { class: 'typed-keys', 'aria-label': 'The typed question' }, U.el('li', { class: 'typed-key ' + (ok ? 'is-right' : 'is-wrong'), 'data-kind': r.kind || '' }, [
          ES.ui.glyph(ok ? 'right' : 'wrong'), U.el('span', null, (s.label ? s.label + ' ' : '') + str(r.answer != null ? r.answer : s.answer) + note),
          U.el('span', { class: 'sr-only' }, ok ? ' (counted)' : ' (missed)')])));
      }
      var row = form.querySelector('[data-slot-mode="type"]');
      if (row) { row.hidden = true; row.parentNode.insertBefore(typedOut, row); }
      typedOut.hidden = false;
      var acts = form.querySelector('.type-actions');
      if (acts) acts.hidden = true;
      if (panel) panel.mark({ slots: tapAt.map(function (i) { return rs[i]; }) });
    }
    function markExtra(result) {
      if (!ntKey) return;
      var picked = answeredBy === 'notThere', isAns = !!(result && result.isCatch);
      var mark = ntKey.querySelector('.key-mark'), sr = ntKey.querySelector('.key-sr');
      U.clear(mark);
      ntKey.classList.remove('right', 'wrong', 'answer', 'picked');
      if (picked && isAns) { ntKey.classList.add('right'); mark.appendChild(ES.ui.glyph('right')); sr.textContent = ' (your answer, right)'; }
      else if (picked) { ntKey.classList.add('wrong'); mark.appendChild(ES.ui.glyph('wrong')); sr.textContent = ' (your answer, wrong)'; }
      else if (isAns) { ntKey.classList.add('answer'); mark.appendChild(ES.ui.glyph('right')); sr.textContent = ' (the right answer)'; }
    }

    var handle = {
      el: root,
      enable: function () {
        if (locked) return;
        enabled = true; enabledAt = Date.now();
        if (tipIds.length) { cardMark(tipIds); tipIds = []; }   // seen once the answers (and the tip) show
        if (panel) { panel.enable(); panelAt = enabledAt; }
        paint();
      },
      disable: function () { enabled = false; if (panel) panel.disable(); paint(); },
      lock: function () { locked = true; if (panel) panel.lock(); paint(); },
      isLocked: function () { return locked; },
      typed: function () { return typing && !switched; },
      /** Answers open: the first typed line takes the focus (a phone opens its keyboard), else the keys' group. */
      focusFirst: function () { if ((typing || mixed) && inputs[0] && !switched) U.focus(inputs[0]); else if (panel) panel.focusFirst(); },
      /** result.slots[i] = {picked, answer, correct, kind?}; a "not there" trial's answers are ES.engine.score.NOT_THERE. */
      mark: function (result) {
        locked = true; paint();
        if (mixed && form) markMixed(result);
        else if (typing && form) markTyped(result);
        if (panel && !mixed) {
          var nt = notThereValue(), rs = result && result.slots ? result.slots.map(function (r) {
            // "Not there" is no key of the grid: on a "not there" trial no word is the answer; a Not-there tap picked none
            return r && (r.answer === nt || r.picked === nt) ? Object.assign({}, r, { answer: r.answer === nt ? null : r.answer, picked: r.picked === nt ? null : r.picked }) : r;
          }) : [];
          panel.mark({ slots: rs });
        }
        markExtra(result);
      },
      annotate: function (notes) { if (panel) panel.annotate(notes); },
      /** A typed answer in words for the live region (RV11-a11y L4): "Counted: cup. Missed: seven." ('' otherwise). */
      summary: function (result) {
        if (mixed && result && result.slots && !result.isCatch && !result.notThere && !result.again) { var rm = result.slots[typedAt] || {}; return 'Typed: ' + str(rm.answer != null ? rm.answer : slots[typedAt].answer) + (rm.correct ? ', counted.' : ', missed.'); }
        if (!typing || !form || !result || result.isCatch || result.notThere || result.again) return '';
        var got = [], miss = [];
        slots.forEach(function (s, i) { var r = (result.slots || [])[i] || {}, w = str(r.answer != null ? r.answer : s.answer); (r.correct ? got : miss).push(w); });
        return (got.length ? 'Counted: ' + got.join(', ') + '.' : '') + (miss.length ? (got.length ? ' ' : '') + 'Missed: ' + miss.join(', ') + '.' : '');
      },
      destroy: function () { enabled = false; locked = true; if (panel) panel.destroy(); if (root.parentNode) root.parentNode.removeChild(root); },
      supports: { type: true, notThere: true, again: true }
    };
    paint();
    return handle;
  }

  /** Feedback lines for the answers M4 added (null for an ordinary answer, whose slot lines and review stay):
      "I didn't catch it", a "not there" trial, "Not there" when the voice did speak. → {head, text} */
  function feedback(trial, result) {
    if (!result) return null;
    var said = trial && trial.feedback && trial.feedback.text ? String(trial.feedback.text) : '', nt = notThereValue();
    if (result.again) return { head: 'Not quite', text: 'You didn’t catch it, so it counts as a miss, without a guess.' };
    if (result.isCatch) {
      if (result.correct) return { head: 'Right', text: said || 'The voice you were waiting for did not speak this time.' };
      var r = (result.slots || []).filter(function (x) { return x && x.picked != null && x.picked !== nt; })[0];
      var why = !r ? '' : r.foil === 'masker' ? ' “' + r.picked + '” came from another voice.' : result.mode === 'type' ? '' : ' Nobody said “' + r.picked + '” this time.';
      return { head: 'Not quite', text: (said || 'The voice you were waiting for did not speak this time.') + why + ' When that happens, tap Not there.' };
    }
    if (result.notThere) return { head: 'Not quite', text: 'You tapped Not there, but the voice you follow did speak.' };
    return null;
  }
  /** What a set's answer format asks, said before its first trial (setting.answer / the planner's set.answer:
      {mode, n, step, why}): a typed round every time; six choices once per exercise (profile.cards). → {eyebrow, text,
      seen} | null; seen(): call when shown. */
  function intro(exId, answer, flowAnswer) {
    if (!answer) return null;
    // B-01: the engine made this set mixed (flow sc.answer.one): one question of each message typed, the others tapped
    if (answer.mode === 'type' && flowAnswer && flowAnswer.one && ES.engine && ES.engine.answers && ES.engine.answers.uiMixed) {
      return { eyebrow: answer.why === 'top' ? 'Top step: type one' : 'Type one', text: 'This set, type the answer to one question of each message and tap the others. ' +
        'A typo still counts; a different word does not.' + (tapAllowed() ? ' Tap instead is there if typing is hard (Settings).' : ''), seen: function () {} };
    }
    if (answer.mode === 'type') {
      // one line per question (Echo; Conversation, D7: questions about what was said, and no "Who said it?" in these sets)
      var each = exId === 'echo' || exId === 'conversation', top = answer.why === 'top';
      var lead = exId === 'conversation' ? 'This set, type the answer to each question about what was said, one line each,'
        : each ? 'This set, type each answer' : 'This set, type what you heard';
      return { eyebrow: top ? 'Top step: type it' : 'Type it', text: lead +
        ' instead of tapping' + (each ? '' : ', in any order') + '. A typo still counts; a different word does not.' +
        (tapAllowed() ? ' Tap instead is there if typing is hard (Settings).' : ''), seen: function () {} };
    }
    if (answer.n === 6) {
      var id = 'm4-six-' + exId, cards = {};
      try { cards = (ES.core.store.peek('profile') || {}).cards || {}; } catch (e) { cards = {}; }
      if (cards[id]) return null;
      return { eyebrow: 'Six choices', text: 'From here each answer has six options, among them words that are easy to mix up with the right one. Listen to the end, then choose.',
        seen: function () { ES.core.store.update('profile', function (r) { r.cards = r.cards || {}; if (!r.cards[id]) r.cards[id] = Date.now(); }); } };
    }
    return null;
  }
  answerBox.feedback = feedback;
  answerBox.intro = intro;
  ES.ui.answerBox = answerBox;
  // B-01: tell the engine the answer box can show a typed line beside tapped options (Echo's mixed typed step)
  if (ES.engine && ES.engine.answers) ES.engine.answers.uiMixed = true;
})(window.ES, window);
