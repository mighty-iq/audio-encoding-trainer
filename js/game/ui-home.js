/* ES.game home cards (DOM) — the game's part of Home ("Tonight"), returned by ES.game.homeCard() as one element whose
   cards join the shell's grid (display: contents), so the shell's single slot holds several (CONTRACTS §11):
   - Your ear: the Earshot level with its ± band (C1), the season and its goal (C4), this week's plan with cumulative
     counts only (C5), last week's variety (C7);
   - the daily minute (C8) and, after a run, its ghost race (C6);
   - when they apply: a welcome-back gift (C5), a yardstick due (C2), a finished season with keep-it (C4, B8), a Lab
     re-check (B8), and the 1.0 card (fresh ears or the overnight check, and the Weekly Night Out);
   - 1.2: Wild Night once it is open (E1; with the way to Storm, E2), and Composure for players with surprises on or
     surprises weathered (C4: surprises weathered, composure marks; C5: today's pressure run).
   Writes to the store only on a tap, or to close a season that has ended (never while a set runs). */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function K() { return G.core; }
  function running() { return G.ui && G.ui.sessionRunning && G.ui.sessionRunning(); }
  function link(go, label, params) { return el('a', { href: '#' + go, class: 'g-link', 'data-go': go, 'data-params': params ? JSON.stringify(params) : null }, label); }
  function card(attr, kids) { var a = { class: 'card g-home' }; a[attr] = ''; return el('section', a, kids); }

  /** The level in words: "12 ± 2", or "measuring" until a first exercise's week is over (R16, second amendment). */
  function levelText(lv) { return lv.measuring ? 'measuring' : lv.level + (lv.band ? ' ± ' + lv.band : ''); }
  function earCard(r, now) {
    var lv = G.marks.level(r, now), se = G.season.current(r, now), st = G.rhythm.status(r, now), kids = [];
    kids.push(el('p', { class: 'eyebrow mono' }, 'Your ear'));
    kids.push(el('p', { class: 'g-level', 'data-level': lv.level, 'data-level-measuring': lv.measuring ? '' : null }, [el('span', { class: 'g-level-lab' }, lv.measuring ? 'Earshot level' : 'Your level'),
      el('span', { class: 'g-level-num' }, levelText(lv))]));
    if (lv.measuring) kids.push(el('p', { class: 'hint' }, 'Measuring' + (lv.until ? ' until ' + G.record.dateWords(lv.until) : ' your first week') + '. Then your level counts the rungs you handle: steps on each exercise’s ladders, venues mastered and Trace ceilings, each seen on two training days.'));
    else if (!lv.level) kids.push(el('p', { class: 'hint' }, 'Your level counts the rungs you handle now: steps on each exercise’s ladders, venues mastered and Trace ceilings, each seen on two training days. A rung, once counted, stays counted.'));
    else if (lv.band > 1) kids.push(el('p', { class: 'hint', 'data-band': lv.band }, 'The ± is wider after time away from some exercises: we are less sure of today’s ear. The number never drops; a sitting narrows the band again.'));
    if (se && !se.ended) kids.push(el('p', { class: 'hint', 'data-season': se.i }, 'Season ' + se.i + ' · ' + U().plural(se.daysLeft, 'day') + ' left · ' +
      (se.progress ? 'goal ' + se.progress.have + ' of ' + se.progress.need + (se.progress.done ? ' (reached)' : '') : 'no goal picked yet')));
    // the shell's week card counts this week's sessions; the plan line shows once the player has set a plan (C5)
    if (st.set) kids.push(el('p', { class: 'hint', 'data-plan': st.n }, 'Your plan: ' + st.done + ' of ' + st.n + ' sittings this week' +
      (st.metWeeks ? ' · weeks with your plan met, in all: ' + st.metWeeks : '')));
    var rc = G.recap.recap(r, G.rhythm.weekKey(now - 7 * G.marks.DAY));
    if (rc && rc.text) kids.push(el('p', { class: 'hint', 'data-recap': '' }, 'Last week you heard ' + rc.text + '.'));
    kids.push(el('div', { class: 'g-row' }, [link('progress', 'Your rungs and meters'), ES.ui.button(st.set ? 'Weekly plan' : 'Set a weekly plan', { small: true, attrs: { 'data-plan-edit': '' }, onClick: planSheet }),
      link('season', se ? 'Season ' + se.i : 'Seasons')]));
    return card('data-game-ear', kids);
  }
  /** Sittings a week, 1–7 (C5). */
  function planSheet() {
    var st = G.rhythm.status(), pick = st.n;
    ES.ui.sheet({ title: 'Your weekly plan', body: function (b) {
      b.appendChild(el('p', { class: 'hint' }, 'How many sittings a week suit you? Any days count, and a missed week costs nothing: coming back after one brings a small gift.'));
      // toggle buttons (aria-pressed), each a Tab stop picked with Enter or Space: the Settings pattern (RV A6; RV11-a11y L7)
      var row = el('div', { class: 'g-row g-plan-pick', role: 'group', 'aria-label': 'Sittings a week' });
      [1, 2, 3, 4, 5, 6, 7].forEach(function (n) {
        var bt = el('button', { type: 'button', class: 'btn btn-secondary btn-small' + (n === pick ? ' is-on' : ''), 'aria-pressed': n === pick ? 'true' : 'false', 'data-plan-n': n }, String(n));
        bt.addEventListener('click', function () { pick = n; Array.prototype.forEach.call(row.children, function (c) { var on = +c.getAttribute('data-plan-n') === n; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }); });
        row.appendChild(bt);
      });
      b.appendChild(row);
    }, actions: [{ label: 'Cancel' }, { label: 'Save', kind: 'primary', attrs: { 'data-plan-save': '' }, onClick: function () {
      K().update(function (r) { G.rhythm.setPlan(r, pick, K().now()); });
      ES.ui.toast('Weekly plan: ' + pick + ' sitting' + (pick === 1 ? '' : 's'));
      refreshHome();
    } }] });
  }
  function refreshHome() { try { var R = ES.core.router; if (R && R.current && R.current() && R.current().name === 'home') R.go('home', {}, { replace: true }); } catch (e) { /* stays */ } }

  function dailyCard(r, now) {
    var D = G.daily, day = D.dayKey(now), av = D.available(day);
    if (!av.ok) return null;
    var res = D.result(day, r), rt = D.route(day), kids = [el('p', { class: 'eyebrow mono' }, 'Daily minute · ' + D.dayLabel(day))];
    if (res.played) {
      kids.push(el('p', null, [G.ui.marks(res.marks), ' ', el('span', { class: 'g-mono' }, res.right + '/' + res.n)]));
      var gh = D.ghost(r, day), race = gh ? D.race(res.marks, gh) : null;
      if (race) kids.push(el('p', { class: 'hint', 'data-ghost': race.kind }, race.text));
    } else kids.push(el('p', { class: 'hint' }, rt.exName + ' at the ' + rt.name.toLowerCase() + ': ' + rt.ramp.length + ' trials from easy to hard, the same for everyone today. About a minute.'));
    kids.push(el('a', { href: '#daily', class: 'btn btn-secondary btn-small', 'data-go': 'daily' }, res.played ? 'Your card and the race' : 'Play today’s minute'));
    return card('data-game-daily', kids);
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
      el('p', { class: 'hint' }, due.first ? 'A short set at a fixed setting (about two minutes). In two weeks the same setting returns with new items, and Progress sets the two results side by side.'
        // RV11b-C11: after two runs at 85 % or more the setting moves one step harder (yardstick.js), and the card says so
        : typeof due.lastTier === 'number' && typeof due.tier === 'number' && due.tier > due.lastTier
          ? 'One step harder than last time, after two runs at ' + Math.round(G.yardstick.P.upP * 100) + ' % or more, with new items (about two minutes): this run is the first at the new setting, and later ones sit beside it.'
          : 'The same fixed setting as last time, with new items (about two minutes): its result sits beside the earlier ones, apart from the sets that follow your edge.'),
      ES.ui.button('Play the yardstick', { small: true, disabled: running(), attrs: { 'data-yard-play': due.ex }, onClick: function () { G.ui.startPlan(G.yardstick.plan(due.ex)); } })]);
  }
  function seasonEndCard(r, now) {
    var se = G.season.current(r, now), c = null;
    if (se && se.ended && !running()) K().update(function (g) { c = G.season.close(g, now); });
    var keep = (K().rec() || {}).keep, fresh = keep && keep.offered && !keep.seen && now - (keep.at || 0) < 14 * G.marks.DAY;
    var last = c || (fresh && (K().rec().seasons || {})[keep.season]);
    if (!last) return null;
    var st = G.rhythm.status(K().rec(), now);
    var box = card('data-game-season-end', [el('p', { class: 'eyebrow mono' }, 'Season ' + last.i + ' complete'),
      el('p', null, last.marks + (last.marks === 1 ? ' rung' : ' rungs') + ' handled · Earshot level ' + last.level0 + ' → ' + last.level1 + '. Everything you built carries over.'),
      el('p', { class: 'hint' }, 'Keep it: in the placebo-controlled game studies we know of, the gains were gone one to two months after play stopped. Our bet for keeping what you built: ' + G.season.keepWords() + '.'),
      el('div', { class: 'g-row' }, [link('season', 'Your season card', { i: last.i }),
        st.n !== G.season.P.keepPerWeek ? ES.ui.button('Plan ' + G.season.keepWords(), { small: true, attrs: { 'data-keep-plan': '' }, onClick: function (e, b) {
          K().update(function (g) { G.rhythm.setPlan(g, G.season.P.keepPerWeek, K().now()); if (g.keep) g.keep.seen = K().now(); });
          b.disabled = true; ES.ui.toast('Weekly plan: ' + G.season.keepWords());
        } }) : null])]);
    // the Chimera invitation at a season's end (never during a set: Home shows no set)
    if (c) { ES.core.chimera.invite('milestone', { title: 'Season ' + c.i + ' complete', detail: c.marks + (c.marks === 1 ? ' rung' : ' rungs') + ' handled, Earshot level ' + c.level0 + ' → ' + c.level1 }); ES.core.chimera.takeInto(box); }
    return box;
  }
  function recheckCard(r, now) {
    var rc = G.season.recheck(r, now);
    if (!rc) return null;
    return card('data-game-recheck', [el('p', { class: 'eyebrow mono' }, 'Lab re-check'),
      el('p', null, 'It has been ' + U().plural(rc.weeks, 'week') + ' since your last sitting. A Lab check-in now shows what stayed with you: in the placebo-controlled game studies we know of, the gains were gone one to two months after play stopped.'),
      link('lab', 'Open the Lab')]);
  }

  /** 1.2 E1: Wild Night, once a first exercise's measuring week is over; the way to Storm (E2) when it changes anything. */
  function wildCard(r, now) {
    var W = G.wild;
    if (!W || !W.open(r, now).ok) return null;
    var wk = W.weekKey(now), res = W.result(wk), rt = W.route(wk);
    if (!rt.ok) return null;
    var played = res.stops.filter(function (x) { return x.marks && !x.partial; }).length;
    var kids = [el('p', { class: 'eyebrow mono' }, 'Wild Night · ' + W.weekLabel(wk)),
      el('p', { class: 'hint' }, res.complete ? 'Your card for this week: ' + res.right + ' of ' + res.n + ' right' + (res.events ? ', ' + G.composure.weatheredText(res.events) : '') + '.'
        : played ? played + ' of ' + rt.stops.length + ' stops played. The rest wait for you all week.'
        : 'Everything you have met, mixed all night: ' + rt.stops.map(function (x) { return x.label.charAt(0).toLowerCase() + x.label.slice(1); }).join(', ') + '. The same stops for everyone this week.'),
      el('div', { class: 'g-row' }, [el('a', { href: '#wild', class: 'btn btn-secondary btn-small', 'data-go': 'wild' }, res.complete ? 'Your card' : 'Tonight’s Wild Night')].concat(
        G.storm && G.storm.ready().some(function (x) { return x.ready; }) ? [link('storm', G.storm.isOn() ? 'Storm (your mode)' : 'Storm mode')] : []))];
    return card('data-game-wild', kids);
  }
  /** 1.2 C4/C5: Composure, for players with surprises on or surprises weathered: totals only, today's pressure run. */
  function compCard(r, now) {
    var CP = G.composure, PR = G.pressure;
    if (!CP || !PR) return null;
    var st = PR.status(now), sm = CP.summary(r, PR.rec());
    if (!st.on && !sm.ev) return null;
    var kids = [el('p', { class: 'eyebrow mono' }, 'Composure'),
      el('p', { 'data-comp-totals': '' }, [el('span', { class: 'g-mono' }, String(sm.ev)), ' ' + (sm.ev === 1 ? 'surprise' : 'surprises') + ' weathered · ',
        el('span', { class: 'g-mono' }, String(sm.marks.length)), ' composure mark' + (sm.marks.length === 1 ? '' : 's')])];
    // FRESH-12 L17: "normal" said in words (the words without a surprise in the same sets)
    if (sm.through.n) kids.push(el('p', { class: 'hint' }, 'In all, words through surprises: ' + Math.floor(sm.through.c) + ' of ' + sm.through.n + (sm.normal.n ? ' (without surprises: ' + Math.round(sm.normal.right / sm.normal.n * 100) + ' %)' : '') + '.'));
    if (st.on && st.ready) kids.push(el('p', { class: 'hint', 'data-pressure-home': st.open ? 'open' : 'done' }, st.open ? 'Today’s pressure run is open: one counted run at a target you pick.'
      : 'Today’s pressure run: ' + (st.today ? (st.today.hit ? 'passed' : 'missed, and nothing is lost') : 'done') + '. The next opens tomorrow.'));
    else if (st.on) kids.push(el('p', { class: 'hint' }, 'Pressure runs open once surprises open for a kind of place.'));
    kids.push(el('div', { class: 'g-row' }, [st.on && st.ready ? el('a', { href: '#pressure', class: 'btn btn-secondary btn-small', 'data-go': 'pressure' }, st.open ? 'Pressure run' : 'Your runs') : null,
      link('progress', 'Composure in Progress')]));
    return card('data-game-comp', kids);
  }

  /** The game's Home cards as one element (display: contents), or null. */
  function homeCard() {
    var r = K().rec(), now = K().now(), kids = [];
    [seasonEndCard, giftCard, recheckCard, earCard, yardCard, dailyCard, compCard, wildCard].forEach(function (fn) {
      try { var x = fn(r, now); if (x) kids.push(x); r = K().rec(); } catch (e) { if (win.console) console.error('[game home]', e); }
    });
    try { var old = G.ui.homeCard(); if (old) kids.push(old); } catch (e) { if (win.console) console.error('[game home]', e); }
    if (!kids.length) return null;
    return el('div', { class: 'g-home-group', 'data-game-home-group': '' }, kids);
  }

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

  G.home = { homeCard: homeCard, earCard: earCard, dailyCard: dailyCard, giftCard: giftCard, yardCard: yardCard, wildCard: wildCard, compCard: compCard, planSheet: planSheet, playClip: playClip, levelText: levelText, indexNote: indexNote };
  G.homeCard = homeCard;
})(window.ES, window);
