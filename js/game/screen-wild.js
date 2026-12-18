/* Screen 'wild' (params {week?, after?}) — Wild Night (1.2; PLAN-v1.2 E1; R20 §5.3): this week's stops, play or
   continue them, then the card in the night palette (✓/✕ per trial, surprises weathered, the night's code), with Copy
   text, Share image and Download image, an optional nickname the player types, the Chimera invitation, and earlier
   weeks. Opens after a first exercise's measuring week. No leaderboard: the night is yours to share. Nothing moves on
   this page; it never shows while a set plays. */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function link(go, label, params) { return el('a', { href: '#' + go, class: 'g-link', 'data-go': go, 'data-params': params ? JSON.stringify(params) : null }, label); }
  function surpriseMode() { try { return ES.engine.events ? ES.engine.events.settings().mode : 'off'; } catch (e) { return 'off'; } }
  function trials(n, ex) { return n + (ex === 'conversation' ? (n === 1 ? ' exchange' : ' exchanges') : ex === 'echo' ? (n === 1 ? ' message' : ' messages') : (n === 1 ? ' trial' : ' trials')); }

  function stopList(rt, res) {
    var byK = {};
    (res.stops || []).forEach(function (s) { byK[s.k] = s; });
    return el('ol', { class: 'g-route g-wild-route', 'aria-label': 'Tonight’s stops' }, rt.stops.map(function (s, i) {
      var r = byK[s.k] || {};
      return el('li', { class: 'g-stop', 'data-stop': i }, [el('div', { class: 'g-stop-n' }, 'Stop ' + (i + 1)), el('div', { class: 'g-stop-name' }, s.label),
        el('div', { class: 'g-stop-ex' }, s.exName + ' · ' + trials(s.n, s.ex)), r.marks ? G.ui.marks(r.marks) : null,
        r.events ? el('div', { class: 'g-stop-ex' }, G.composure.weatheredText(r.events)) : null]);
    }));
  }
  function playArea(wk, rt, res) {
    var played = res.stops.filter(function (s) { return s.marks && !s.partial; }).length, left = rt.stops.length - played;
    var sup = ES.ui.session && ES.ui.session.supports && ES.ui.session.supports.flow;
    var label = res.complete ? 'Play again (practice)' : played ? 'Continue: ' + left + ' stop' + (left === 1 ? '' : 's') + ' left' : 'Play tonight’s Wild Night';
    var b = ES.ui.button(label, { kind: res.complete ? 'secondary' : 'primary', wide: true, disabled: G.ui.sessionRunning() || !sup, attrs: { 'data-wild-play': '' },
      onClick: function () { var p = G.wild.plan(wk); if (p) G.ui.startPlan(p); } });
    return el('div', null, [el('div', { class: 'g-actions' }, [b]),
      res.complete ? el('p', { class: 'g-note' }, 'Your first full run is this week’s card. Practice runs are kept apart and never change it.') : null,
      sup ? null : el('p', { class: 'g-note', 'data-wild-later': '' }, 'Playing Wild Night from here arrives with the next build.')]);
  }
  function surpriseNote() {
    var m = surpriseMode();
    if (m === 'off') return el('p', { class: 'g-note', 'data-wild-surprises': 'off' }, ['Surprises are off for you, so your night has none: the same night, without them. ',
      link('settings', 'Surprises are in Settings'), '.']);
    // fixT12 (FRESH-12b L16): the stop is named as on its button
    return el('p', { class: 'g-note', 'data-wild-surprises': m }, 'Your night includes the surprises you have met (' + (m === 'soft' ? 'Soft' : 'Full') + '), at most as strong as in your training. “Stop surprises” works here too, between trials and in Pause.');
  }
  function cardArea(res) {
    var box = el('section', { class: 'card g-wild-card', 'data-wild-card': '' });
    box.appendChild(el('p', { class: 'eyebrow mono' }, res.complete ? 'Your card' : 'Your night so far'));
    box.appendChild(el('p', { class: 'g-score', 'data-score': res.right + '/' + res.n }, res.right + '/' + res.n));
    box.appendChild(el('p', { class: 'g-note' }, (res.complete ? 'right on your first full run' : 'right so far; finish the last stops for your card') +
      (res.events ? ' · ' + G.composure.weatheredText(res.events) : '')));
    var rows = res.stops.map(function (s) { return { name: s.label, sub: s.exName + (s.events ? ' · ' + s.events + (s.events === 1 ? ' surprise' : ' surprises') : ''), marks: s.marks || '' }; });
    box.appendChild(G.ui.shareBox({ attr: 'data-wild-share', name: 'earshot-wild-night-' + res.week + '.png', alt: 'Your Wild Night card: ' + res.right + ' of ' + res.n + ' right',
      draw: function (nick) {
        return G.share.drawCard({ night: true, kicker: 'Wild Night · ' + res.week, title: res.label + (nick ? ' · ' + nick : ''), rows: rows, big: res.right + '/' + res.n,
          bigSub: res.complete ? 'right, first full run' : 'right so far', bigSub2: res.events ? G.composure.weatheredText(res.events) : '', ident: res.code ? 'Night ' + res.code : '' });
      },
      text: function (nick) { return G.wild.shareText(res, { nickname: nick }); } }));
    // the fixed Chimera invitation: built by the community, post the card there
    box.appendChild(el('p', { class: 'g-note', 'data-wild-chimera': '' }, ['No leaderboard. Earshot was built by the Chimera community on Discord. Post your night there: ',
      ES.core.chimera.linkEl('discord.gg/chmr', { where: 'wild' }), '.']));
    return box;
  }
  function history(wk) {
    var weeks = G.wild.weeks().filter(function (w) { return w !== wk; }).slice(0, 12);
    if (!weeks.length) return null;
    return [el('h2', { class: 'g-sec' }, 'Earlier nights'), el('ul', { class: 'g-hist' }, weeks.map(function (w) {
      var r = G.wild.result(w);
      return el('li', null, [el('span', { class: 'g-mono' }, w), el('span', null, r.stops.map(function (s) { return s.label; }).join(' → ')),
        el('span', { class: 'g-mono' }, r.right + '/' + r.n + (r.complete ? '' : ' (part)'))]);
    }))];
  }

  function mount(root, params) {
    var wk = params && G.wild.validWeek(params.week) ? params.week : G.wild.weekKey(), now = G.core.now(), op = G.wild.open(G.core.rec(), now);
    var rt = G.wild.route(wk), res = G.wild.result(wk), kids = [];
    kids.push(ES.ui.w.header({ back: true, title: 'Wild Night' }));
    kids.push(el('p', { class: 'eyebrow mono' }, 'Wild Night' + (op.test ? ' · test build: open from the start' : '')));
    kids.push(G.ui.sessionNotice('play Wild Night'));
    kids.push(el('h1', { class: 'h-mid' }, G.wild.weekLabel(wk)));
    // RV12-claims C12-22: the stops, trial seeds and switches are shared; the sounds are each player's own (their kinds,
    // their level); FRESH-12 L14: a stop of an exercise not played yet starts with its short how-to
    // fixT12 (FRESH-12b L16): short plain sentences; nothing claims that every stop was met before
    kids.push(el('p', { class: 'g-sub' }, 'The same stops and switches for everyone this week. At each stop the place switches about every other trial, and the changes in the room and the surprises you have met come and go. Each player plays at their own level, eased so that you get about 4 in 5 right. A stop you have never played starts with its short how-to. It never moves your levels.'));
    if (!op.ok) {
      kids.push(el('div', { class: 'g-empty', 'data-wild-closed': op.why || '' }, [el('p', null, op.why === 'engine' ? 'Wild Night needs the training engine of the full build.'
        : 'Wild Night opens after your first week of training: it mixes everything you have met, and a first week gives it plenty to mix.'),
        el('p', { class: 'g-note' }, 'Until then the Weekly Night Out is the challenge everyone plays.'), link('weekly', 'This week’s night out')]));
    } else if (!rt.ok) {
      kids.push(el('div', { class: 'g-empty' }, [el('p', null, 'This week’s night needs the voice packs of the audio build.'), el('p', { class: 'g-note' }, 'It appears here as soon as they are installed.')]));
    } else {
      kids.push(stopList(rt, res));
      kids.push(surpriseNote());
      kids.push(el('p', { class: 'g-note' }, ['Everyone plays these stops until Monday. ', el('span', { class: 'g-mono g-code' }, 'Night code ' + rt.code), ': the same code means the same night, so cards with it compare.']));
      kids.push(playArea(wk, rt, res));
      if (res.played) kids.push(cardArea(res));
    }
    kids.push(el('p', { class: 'g-note' }, ['Want everything at once in your own sessions? ', link('storm', 'Storm is a mode for that'), '.']));
    kids.push(history(wk));
    kids.push(ES.ui.w.footer());
    root.appendChild(el('div', { class: 'wrap narrow g-wrap g-wild', 'data-week': wk }, kids));
  }

  ES.ui.screens.wild = { mount: mount, unmount: function () {} };
})(window.ES, window);
