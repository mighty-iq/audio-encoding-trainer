/* ES.game.home — the game's part of Home (1.3: plan S6, S9, C-19, C-20; CONTRACTS-v1.3 §2.6 with K7, K13, K19, K34, K42).
   js/ui/screens/home.js decides the order and how many of them show; this file says what there is, in data and elements:
   - level(r, now) → element: the level in one line, the nearest next rung with how far the reading stands, "Aim at it".
     No ±, no season and no rule here: Progress explains (S7).
   - shared(now) → [{id, title, text, go}]: what is the same for everyone, the daily minute, the weekly night out and Wild
     Night, each with its result so far or when it opens.
   - due(r, now) → [{id, title, text, go | open}]: what waits, the most fleeting first: a welcome-back gift (C5), a yardstick
     (C2), an open pressure run (C5). open() shows the card with its button in a sheet, so nothing starts without a pause.
   - offer(r, now) → element or null: a season that ended, once, with the way to keep what was built (C4, B8).
   - planSheet(): sessions a week (C5). indexNote(id): why a game page in Home's list is not open yet.
   Writes to the store only on a tap, or to close a season that has ended (never while a set runs). An invitation to
   Chimera is raised here at a season's end and shows on the next Session done (K19). */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function K() { return G.core; }
  function running() { return G.ui && G.ui.sessionRunning && G.ui.sessionRunning(); }
  function link(go, label, params) { return el('a', { href: '#' + go, class: 'g-link', 'data-go': go, 'data-params': params ? JSON.stringify(params) : null }, label); }
  function card(attr, kids) { var a = { class: 'card g-home' }; a[attr] = ''; return el('section', a, kids); }
  function noun(ex, n) { return G.words && G.words.noun ? G.words.noun(ex, n) : n === 1 ? 'round' : 'rounds'; }

  // ---- the level and the nearest rung (S3, S4)
  /** The nearest rung that can be aimed at now, else the nearest one. */
  function nearest() {
    var list = G.marks.nearest(8);
    return list.filter(function (n) { return n.aim && n.aim.ok; })[0] || list[0] || null;
  }
  function level(r, now) {
    var lv = G.marks.level(r, now), n = nearest();
    return el('section', { class: 'card home-level', 'data-home-level': String(lv.level), 'aria-label': 'Your level' }, [
      el('a', { href: '#progress', class: 'lv-line', 'data-go': 'progress' }, [el('span', { class: 'lv-name' }, 'Level'), el('span', { class: 'lv-num mono' }, String(lv.level)),
        el('span', { class: 'hint' }, lv.level ? 'one for each rung you have shown' : 'your first rung counts here'), el('span', { class: 'index-arrow', 'aria-hidden': 'true' }, '›')]),
      n ? el('div', { class: 'lv-next', 'data-next-rung': n.id }, [
        el('div', { class: 'lv-text' }, [el('p', null, [el('span', { class: 'lv-lab' }, 'Next rung · ' + ES.ui.sessionInfo.exInfo(n.ex).name), el('strong', null, up(n.words))]),
          el('span', { class: 't-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(n.frac * 100) + '%' }))]),
        n.aim && n.aim.ok ? ES.ui.button('Aim at it', { small: true, disabled: running(), attrs: { 'data-aim': n.id, 'aria-label': 'Aim at it: a set of ' + ES.ui.sessionInfo.exInfo(n.ex).name + ', ' + n.words },
          onClick: function () { ES.ui.exercises.aim(n.ex, n.dial, n.at); } }) : null]) : null]);
  }
  function up(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---- the same for everyone (C8, E1)
  function shared(now) {
    var out = [];
    [dailyRow, weeklyRow, wildRow].forEach(function (fn) { try { var x = fn(now); if (x) out.push(x); } catch (e) { if (win.console) console.error('[game home]', e); } });
    return out;
  }
  function dailyRow(now) {
    var D = G.daily, day = D.dayKey(now);
    if (!D.available(day).ok) return null;
    var res = D.result(day, K().rec()), rt = D.route(day);
    return { id: 'daily', go: 'daily', title: 'Daily minute', done: !!res.played,
      text: res.played ? res.right + ' of ' + res.n + ' right today' : rt.exName + ', ' + rt.ramp.length + ' ' + noun(rt.ex, rt.ramp.length) };
  }
  function weeklyRow(now) {
    var W = G.weekly, res = W.result(W.weekKey(now), K().rec()), played = res.stops.filter(function (s) { return s.marks; }).length;
    return { id: 'weekly', go: 'weekly', title: 'Weekly night out', done: res.complete,
      text: res.complete ? res.right + ' of ' + res.n + ' right this week' : played ? played + ' of ' + res.stops.length + ' stops played' : res.stops.length + ' stops, any day this week' };
  }
  function wildRow(now) {
    var W = G.wild, op = W ? W.open(K().rec(), now) : null;
    if (!op || op.why === 'engine') return null;
    if (!op.ok) return { id: 'wild', go: 'wild', title: 'Wild Night', later: true, text: op.until ? 'opens in ' + U().plural(Math.max(1, Math.ceil((op.until - now) / 864e5)), 'day') : 'opens after your first week' };
    var wk = W.weekKey(now), rt = W.route(wk), res = rt.ok ? W.result(wk) : null;
    if (!res) return null;
    var played = res.stops.filter(function (x) { return x.marks && !x.partial; }).length;
    return { id: 'wild', go: 'wild', title: 'Wild Night', done: !!res.complete,
      text: res.complete ? res.right + ' of ' + res.n + ' right this week' : played ? played + ' of ' + rt.stops.length + ' stops played' : 'everything you have met, mixed' };
  }

  // ---- what waits
  /** A card with its button in a sheet; the button's own action closes it first (a session starts on the page below). */
  function inSheet(title, make) {
    return function () {
      var c = make(), h = null;
      if (!c) return;
      c.addEventListener('click', function (e) { var t = e.target && e.target.closest ? e.target.closest('[data-yard-play],[data-go]') : null; if (t && h) h.close('go'); }, true);
      h = ES.ui.sheet({ title: title, cls: 'sheet-due', body: function (b) { b.appendChild(c); }, onClose: function (v) { if (v !== 'go') refreshHome(); } });
    };
  }
  function due(r, now) {
    var out = [];
    function add(fn) { try { var x = fn(); if (x) out.push(x); } catch (e) { if (win.console) console.error('[game home]', e); } }
    add(function () {
      var g = G.rhythm.giftDue(r, now);
      return g && { id: 'gift', title: 'A gift for you', text: g.room ? 'a real room to hear' : 'a new voice for your cast', open: inSheet('Welcome back', function () { return giftCard(K().rec(), K().now()); }) };
    });
    add(function () {
      var y = G.yardstick.due(r, now)[0];
      return y && { id: 'yard', title: 'Yardstick', text: y.name + ', about two minutes', open: inSheet('Yardstick', function () { return yardCard(K().rec(), K().now()); }) };
    });
    add(function () {
      var st = G.pressure ? G.pressure.status(now) : null;
      return st && st.on && st.ready && st.open && { id: 'pressure', title: 'Pressure run', text: 'today’s run is open', go: 'pressure' };
    });
    return out;
  }
  function giftCard(r, now) {
    var gift = G.rhythm.giftDue(r, now);
    if (!gift) return null;
    if (gift.room) return roomGift(gift);
    var v = gift.voice;
    if (v.clip && !running()) G.ui.preload([v.clip.id]);             // the cast pack loads while the card is read (D1)
    var box = card('data-game-gift', [el('p', { class: 'eyebrow mono' }, 'Welcome back'),
      el('p', null, 'A small gift for coming back: a new voice for your cast. Meet ' + v.name + (v.blurb ? ', who ' + lowerFirst(v.blurb).replace(/\.$/, '') : '') + '.')]);
    var bt = ES.ui.button('Meet ' + v.name, { kind: 'primary', small: true, disabled: running(), attrs: { 'data-gift-meet': v.id }, onClick: function () {
      bt.disabled = true;
      K().update(function (g) { G.rhythm.give(g, gift, K().now()); });
      playClip(v.clip).then(function (ok) {
        U().clear(box);
        box.appendChild(el('p', { class: 'eyebrow mono' }, 'Welcome back'));
        box.appendChild(el('p', { 'data-gift-done': '' }, v.name + ' is in your cast now' + (ok ? '.' : ': you meet her or him in your next Voices set.') + ' Hear them again in the Cast.'));
        box.appendChild(link('cast', 'The cast'));
      });
    } });
    box.appendChild(bt);
    return box;
  }
  function lowerFirst(t) { t = String(t || ''); return /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  /** Play one clip at the app's level (render → play) inside the tap. → Promise<bool> */
  /** The welcome-back gift once every cast voice is met (RV11-play P7): a measured room, heard with a known voice. */
  function roomGift(gift) {
    var rm = gift.room, nm = rm.name || 'room';
    if (rm.clip && !running()) G.ui.preload([rm.clip.id, rm.id]);
    var echo = typeof rm.rt60 === 'number' ? ' (about ' + K().num(rm.rt60, 1) + ' s of echo)' : '';
    // RV11b-C4: never "new" (Far may have played it): the record says whether it has
    var box = card('data-game-gift', [el('p', { class: 'eyebrow mono' }, 'Welcome back'),
      el('p', null, 'A small gift for coming back: a real room. Hear ' + (rm.voice || 'a voice you know') + ' in a ' + nm + echo + ', a room measured for its echo' +
        (rm.heard ? ' that you have heard in Far.' : ', one of the rooms that Far plays.'))]);
    var bt = ES.ui.button('Hear the ' + nm, { kind: 'primary', small: true, disabled: running(), attrs: { 'data-gift-room': rm.id }, onClick: function () {
      bt.disabled = true;
      K().update(function (g) { G.rhythm.give(g, gift, K().now()); });
      playClip(rm.clip, rm).then(function (ok) {
        U().clear(box);
        box.appendChild(el('p', { class: 'eyebrow mono' }, 'Welcome back'));
        box.appendChild(el('p', null, ok ? 'That was the ' + nm + ', one of the real rooms that Far plays.' : 'The ' + nm + ' could not play here; it is one of the real rooms that Far plays.'));
      });
    } });
    box.appendChild(bt);
    return box;
  }
  function playClip(clip, room) {
    try {
      if (!clip || !ES.audio || typeof ES.audio.render !== 'function') return Promise.resolve(false);
      if (ES.ui.sound && ES.ui.sound.unlock) ES.ui.sound.unlock();
      var rs = room ? { rt60: room.rt60, dist: room.dist, size: room.size, seed: 1, ir: room.id, name: room.name } : null;
      var spec = { out: { db: -20 }, spatial: 'mono', parts: [{ clip: clip.id, at: 0, db: 0, role: 'target', room: !!rs }], beds: [], room: rs };
      return G.ui.preload(rs ? [clip.id, room.id] : [clip.id]).then(function () { return ES.audio.render(spec, { seed: 'gift:' + clip.id }); }).then(function (o) {
        var buf = o && o.buffer ? o.buffer : o;
        if (!buf) return false;
        ES.audio.play(buf);
        return true;
      }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function yardCard(r, now) {
    var due = G.yardstick.due(r, now)[0];
    if (!due) return null;
    return card('data-game-yard', [el('p', { class: 'eyebrow mono' }, 'Yardstick · ' + due.name),
      el('p', { class: 'hint' }, due.first ? 'A short set at a fixed setting (about two minutes). In two weeks the same setting returns with new sounds, and Progress sets the two results side by side.'
        // RV11b-C11: after two runs at 85 % or more the setting moves one step harder (yardstick.js), and the card says so
        : typeof due.lastTier === 'number' && typeof due.tier === 'number' && due.tier > due.lastTier
          ? 'One step harder than last time, after two runs at ' + Math.round(G.yardstick.P.upP * 100) + ' % or more, with new sounds (about two minutes): this run is the first at the new setting, and later ones sit beside it.'
          : 'The same fixed setting as last time, with new sounds (about two minutes): its result sits beside the earlier ones.'),
      ES.ui.button('Play the yardstick', { small: true, disabled: running(), attrs: { 'data-yard-play': due.ex }, onClick: function () { G.ui.startPlan(G.yardstick.plan(due.ex)); } })]);
  }
  /** A season that has ended, once: its result and one way to keep it. */
  function offer(r, now) {
    var se = G.season.current(r, now), c = null;
    if (se && se.ended && !running()) K().update(function (g) { c = G.season.close(g, now); });
    var keep = (K().rec() || {}).keep, fresh = keep && keep.offered && !keep.seen && now - (keep.at || 0) < 14 * G.marks.DAY;
    var last = c || (fresh && (K().rec().seasons || {})[keep.season]);
    if (!last) return null;
    if (c) ES.core.chimera.invite('milestone', { title: 'Season ' + c.i + ' complete', detail: U().plural(c.marks, 'rung') + ', level ' + c.level0 + ' → ' + c.level1 });
    var st = G.rhythm.status(K().rec(), now), box;
    function seen() { K().update(function (g) { if (g.keep) g.keep.seen = K().now(); }); }
    box = card('data-game-season-end', [el('h2', { class: 'h-small' }, 'Season ' + last.i + ' complete'),
      el('p', null, U().plural(last.marks, 'new rung') + ', level ' + last.level0 + ' → ' + last.level1 + '. Everything you built carries over.'),
      el('p', { class: 'hint' }, 'In the placebo-controlled game studies we know of, the gains were gone one to two months after play stopped. Our bet for keeping yours: ' + G.season.keepWords() + '.'),
      el('div', { class: 'g-row' }, [st.n !== G.season.P.keepPerWeek ? ES.ui.button('Plan ' + G.season.keepWords(), { small: true, attrs: { 'data-keep-plan': '' }, onClick: function () {
        K().update(function (g) { G.rhythm.setPlan(g, G.season.P.keepPerWeek, K().now()); });
        seen(); ES.ui.toast('Weekly plan: ' + G.season.keepWords()); refreshHome();
      } }) : null, link('season', 'Your season card', { i: last.i }), ES.ui.button('OK', { small: true, kind: 'ghost', attrs: { 'data-season-ok': '' }, onClick: function () { seen(); refreshHome(); } })])]);
    return box;
  }

  /** Sessions a week, 1–7 (C5). */
  function planSheet() {
    var st = G.rhythm.status(), pick = st.n;
    ES.ui.sheet({ title: 'Your weekly plan', body: function (b) {
      b.appendChild(el('p', { class: 'hint' }, 'How many sessions a week suit you? Any days count, and a missed week costs nothing: coming back after one brings a small gift.'));
      // toggle buttons (aria-pressed), each a Tab stop picked with Enter or Space: the Settings pattern (RV A6; RV11-a11y L7)
      var row = el('div', { class: 'g-row g-plan-pick', role: 'group', 'aria-label': 'Sessions a week' });
      [1, 2, 3, 4, 5, 6, 7].forEach(function (n) {
        var bt = el('button', { type: 'button', class: 'btn btn-secondary btn-small' + (n === pick ? ' is-on' : ''), 'aria-pressed': n === pick ? 'true' : 'false', 'data-plan-n': n }, String(n));
        bt.addEventListener('click', function () { pick = n; Array.prototype.forEach.call(row.children, function (c) { var on = +c.getAttribute('data-plan-n') === n; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }); });
        row.appendChild(bt);
      });
      b.appendChild(row);
    }, actions: [{ label: 'Cancel' }, { label: 'Save', kind: 'primary', attrs: { 'data-plan-save': '' }, onClick: function () {
      K().update(function (r) { G.rhythm.setPlan(r, pick, K().now()); });
      ES.ui.toast('Weekly plan: ' + pick + ' session' + (pick === 1 ? '' : 's'));
      refreshHome();
    } }] });
  }
  function refreshHome() { try { var R = ES.core.router; if (R && R.current && R.current() && R.current().name === 'home') R.go('home', {}, { replace: true }); } catch (e) { /* stays */ } }

  // B8: a Lab run after a due re-check closes it
  if (ES.hooks && ES.hooks.on) ES.hooks.on('lab:run', function (p) {
    if (!p || p.practice) return;
    var rc = G.season.recheck(K().rec(), K().now());
    if (rc) K().update(function (g) { g.keep = g.keep || {}; g.keep.recheckDone = K().now(); });
  });

  /** FRESH-12 M9: what Home's index row says for a game page that is not open yet, and why ('' when it is open). */
  function indexNote(id) {
    var now = K().now();
    try {
      if (id === 'wild' && G.wild) {
        var op = G.wild.open(K().rec(), now);
        if (op.ok || op.why === 'engine') return '';
        var days = op.until ? Math.max(1, Math.ceil((op.until - now) / 864e5)) : null;
        return 'Opens after your first week of training' + (days ? ' (in ' + U().plural(days, 'day') + ')' : '') + ': it mixes everything you have met';
      }
      if (id === 'storm' && G.storm) {
        var rd = G.storm.ready(), n = rd.filter(function (x) { return x.ready; }).length;
        return n ? '' : 'Opens in each exercise after its first week of training and its first stage of variety; until then it plays as Edge';
      }
      if (id === 'pressure' && G.pressure) {
        var st = G.pressure.status(now);
        return !st.on ? 'Needs surprises, which are off until you choose them (Settings › Surprises)' : !st.ready ? 'Opens once surprises open for a kind of place' : '';
      }
    } catch (e) { return ''; }
    return '';
  }

  G.home = { level: level, nearest: nearest, shared: shared, due: due, offer: offer, giftCard: giftCard, yardCard: yardCard, planSheet: planSheet, playClip: playClip, indexNote: indexNote };
})(window.ES, window);
