/* Screen 'daily' (params {day?, after?}) — the daily minute (plan C8) with its ghost race and crew card (C6): today's
   challenge (the same for everyone, seeded by the UTC date), play or play again for practice, then the card (✓/✕ per
   trial, no answers), its code for friends, the race against your ghost or a friend's pasted code (only after the
   run), and the crew card (friends' codes of today or this week added together, no ranking). Every share text carries
   https://discord.gg/chmr. Nothing counts days in a row: the page shows days played in all. */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function K() { return G.core; }

  function raceBox(race) {
    if (!race) return null;
    return el('section', { class: 'card g-race', 'data-race': race.kind }, [el('p', { class: 'eyebrow mono' }, race.kind === 'own' ? 'Ghost race' : 'Race with a friend'),
      el('div', { class: 'g-race-rows' }, [el('span', { class: 'g-race-who' }, 'You'), G.ui.marks(race.you), el('span', { class: 'g-mono' }, String(race.a)),
        el('span', { class: 'g-race-who' }, race.kind === 'own' ? 'Ghost' : 'Friend'), G.ui.marks(race.ghost), el('span', { class: 'g-mono' }, String(race.b))]),
      el('p', null, race.text),
      race.kind === 'own' ? el('p', { class: 'g-note' }, 'Your ghost is your best run of this exercise with its first miss turned into a hit: a partner one step ahead.') : null]);
  }
  function crewBox(day, res) {
    var D = G.daily, box = el('section', { class: 'card g-crew', 'data-crew': '' }, [el('p', { class: 'eyebrow mono' }, 'Crew card'),
      el('p', { class: 'hint' }, 'Paste a friend’s code from a daily minute or a Weekly Night Out. Your runs are added together into one crew card: no ranking, just the crew’s night.')]);
    var input = el('input', { type: 'text', maxlength: '120', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'A friend’s code', placeholder: 'ESD-… or ESW-…', 'data-crew-input': '' });
    var msg = el('p', { class: 'g-note', role: 'status' });
    var add = ES.ui.button('Add code', { small: true, attrs: { 'data-crew-add': '' }, onClick: function () {
      var out = null;
      K().update(function (r) { out = D.addCode(r, input.value, K().now()); });
      if (!out || !out.ok) { msg.textContent = out ? out.why : 'Could not add the code.'; return; }
      ES.core.router.go('daily', { day: day }, { replace: true });
    } });
    box.appendChild(el('div', { class: 'g-row g-crew-add' }, [input, add]));
    box.appendChild(msg);
    var r = K().rec(), wk = G.weekly.weekKey(), cards = [D.crew(r, 'daily', day), D.crew(r, 'weekly', wk)].filter(function (c) { return c && c.members > 1; });
    cards.forEach(function (c) {
      box.appendChild(el('div', { class: 'g-crew-card', 'data-crew-kind': c.kind }, [
        el('p', null, [el('strong', null, c.kind === 'daily' ? 'Today’s minute' : 'This week’s night out'), ' · ' + c.members + ' of you · ' + c.right + ' of ' + c.n + ' right together']),
        el('p', null, ['Cleared by at least one of you: ', G.ui.marks(c.cleared.replace(/[^01]/g, '0'))]),
        G.ui.shareBox({ attr: 'data-crew-share', name: 'earshot-crew-' + c.key + '.png', alt: 'Crew card ' + c.key, text: function () { return c.text; },
          draw: function () { return G.share.drawCard({ kicker: 'Crew card · ' + c.key, title: c.members + ' of us · ' + c.right + ' of ' + c.n + ' right', rows: chunk(c.cleared, 8).map(function (m, i) { return { name: i ? '' : 'Cleared together', marks: m }; }),
            big: c.rungs + '/' + c.len, bigSub: 'cleared by the crew', ident: 'No ranking' }); } })]));
    });
    var codes = ((r.crew || {}).codes || []).slice(-6);
    if (codes.length) box.appendChild(el('p', { class: 'g-note' }, 'Codes added: ' + codes.map(function (c) { return c.code; }).join(' · ')));
    return box;
  }
  function chunk(s, n) { var out = []; s = String(s || ''); for (var i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out.length ? out : ['']; }

  function mount(root, params) {
    var D = G.daily, day = params && D.validDay(params.day) ? params.day : D.dayKey(), r = K().rec(), res = D.result(day, r), av = D.available(day), rt = D.route(day);
    var gh = res.played ? D.ghost(r, day) : null, race = gh ? D.race(res.marks, gh) : null, running = G.ui.sessionRunning();
    var sup = ES.ui.session && ES.ui.session.supports && ES.ui.session.supports.plan;
    var play = av.ok ? ES.ui.button(res.played ? 'Play again (practice)' : 'Play today’s minute', { kind: res.played ? 'secondary' : 'primary', wide: true, disabled: running || !sup,
      attrs: { 'data-daily-play': '' }, onClick: function () { G.ui.startPlan(D.plan(day)); } }) : null;
    var cardArea = res.played ? el('section', { class: 'card', 'data-daily-card': '' }, [el('p', { class: 'eyebrow mono' }, 'Your card'),
      el('p', { class: 'g-score', 'data-score': res.right + '/' + res.n }, res.right + '/' + res.n),
      el('p', { class: 'g-note' }, 'right on your first run' + (res.practice.length ? ' · practice runs since: ' + res.practice.length : '')),
      el('p', { class: 'g-mono g-code', 'data-daily-code': D.code(res) }, 'Your code: ' + D.code(res)),
      G.ui.shareBox({ attr: 'data-daily-share', name: 'earshot-daily-' + day + '.png', alt: 'Your daily minute ' + day + ': ' + res.right + ' of ' + res.n + ' right',
        text: function (nick) { return D.shareText(res, { nickname: nick }); },
        draw: function (nick) { return G.share.drawCard({ kicker: 'Daily minute · ' + day, title: res.label + (nick ? ' · ' + nick : ''), rows: [{ name: res.name, sub: res.exName + (res.furthest ? ' · to ' + res.furthest : ''), marks: res.marks }],
          big: res.right + '/' + res.n, bigSub: 'right, first run', ident: res.identity }); } }),
      // the fixed Chimera invitation (review C11-09): built by the community, post the card there, the link
      el('p', { class: 'g-note', 'data-daily-chimera': '' }, ['Earshot was built by the Chimera community on Discord. Post your card there: ', ES.core.chimera.linkEl('discord.gg/chmr', { where: 'daily' }), '.'])]) : null;
    root.appendChild(el('div', { class: 'wrap narrow g-wrap g-daily', 'data-day': day }, [
      ES.ui.w.header({ back: true, title: 'Daily minute' }),
      el('p', { class: 'eyebrow mono' }, 'Daily minute · ' + day),
      G.ui.sessionNotice('play the daily minute'),
      el('h1', { class: 'h-mid' }, res.label),
      el('p', { class: 'g-sub' }, av.ok ? rt.exName + ' at the ' + rt.name.toLowerCase() + ': ' + rt.ramp.length + ' answers from easy to hard, about a minute. Everyone plays the same minute today; it changes at midnight UTC.'
        : 'Today’s minute needs the voice packs of the audio build.'),
      play ? el('div', { class: 'g-actions' }, [play]) : null,
      sup ? null : el('p', { class: 'g-note' }, 'Playing the daily minute from here arrives with the next build.'),
      raceBox(race),
      cardArea,
      crewBox(day, res),
      el('p', { class: 'g-note', 'data-daily-count': D.count(r) }, 'Daily minutes played in all: ' + D.count(r) + '. Each day stands on its own: a day you skip costs nothing.'),
      ES.ui.w.footer()
    ]));
  }

  ES.ui.screens.daily = { mount: mount, unmount: function () {} };
})(window.ES, window);
