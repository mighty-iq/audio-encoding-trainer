/* Screen 'season' (params {i?}) — seasons as chapters (plan C4): the current season (days left, the goal picked from
   three, its progress), the cards of finished seasons to share (no name but the nickname, the Chimera link), and keep
   it (B8): a lighter rhythm of two sittings a week and the Lab re-check after a few weeks off. Nothing resets or
   expires: a goal not met is just part of the season's story. */
(function (ES, win) {
  'use strict';
  var G = ES.game;
  function U() { return ES.core.util; }
  function el(t, a, c) { return U().el(t, a, c); }
  function K() { return G.core; }

  function current(se, past) {
    if (!se) return el('section', { class: 'card', 'data-season-none': '' }, [el('p', null, (past ? 'Your next season starts with your next set' : 'Your first season starts with your first set') +
      ': about six weeks, with a goal you pick.')]);
    var kids = [el('p', { class: 'eyebrow mono' }, 'Season ' + se.i + ' · ' + U().plural(se.daysLeft, 'day') + ' left')];
    if (se.goal) {
      kids.push(el('p', { 'data-season-goal': se.goal.id }, ['Goal: ', el('strong', null, se.goal.text)]));
      var p = se.progress;
      kids.push(el('div', { class: 'g-bar', role: 'img', 'aria-label': p.have + ' of ' + p.need }, [el('span', { style: 'width:' + Math.round(100 * p.have / p.need) + '%' })]));
      kids.push(el('p', { class: 'g-note' }, p.done ? 'Goal reached. The season runs on; anything more is yours to keep.' : p.have + ' of ' + p.need + ' so far.'));
      if (p.note) kids.push(el('p', { class: 'g-note', 'data-goal-note': '' }, p.note));
    }
    var opts = se.opts || [];
    if (opts.length) {
      kids.push(el('p', { class: 'g-note' }, se.goal ? 'Change your goal any time:' : 'Pick a goal for this season (you can change it later):'));
      var list = el('div', { class: 'g-goals', role: 'list' });
      opts.forEach(function (o) {
        var on = se.goal && se.goal.id === o.id;
        // the chosen goal reads as chosen (aria-pressed), not as unavailable (RV11-a11y L9); tapping it changes nothing
        list.appendChild(el('div', { role: 'listitem' }, ES.ui.button(o.text, { kind: on ? 'primary' : 'secondary', wide: true, attrs: { 'data-goal': o.id, 'aria-pressed': on ? 'true' : 'false' }, onClick: function () {
          if (on) return;
          K().update(function (r) { G.season.pick(r, o.id, K().now()); });
          ES.core.router.go('season', {}, { replace: true });
        } })));
      });
      kids.push(list);
    }
    kids.push(el('p', { class: 'g-note' }, 'At the season’s end you get its card; your level, the rungs you have shown, venues and cast carry over untouched.'));
    return el('section', { class: 'card', 'data-season-current': se.i }, kids);
  }
  function cardOf(c) {
    var fam = Object.keys(c.families || {}).map(function (ex) { return { name: G.venues.exName(ex), value: c.families[ex] + (c.families[ex] === 1 ? ' rung' : ' rungs') }; });
    return el('section', { class: 'card', 'data-season-card': c.i }, [el('p', { class: 'eyebrow mono' }, 'Season ' + c.i),
      el('p', { class: 'g-score' }, c.level0 + ' → ' + c.level1),
      el('p', { class: 'g-note' }, 'Earshot level at the start and the end · ' + c.marks + (c.marks === 1 ? ' new rung' : ' new rungs') + (c.voices ? ' · ' + c.voices + ' new voices' : '') +
        (c.venues.length ? ' · ' + c.venues.length + ' venues opened' : '') + (c.sittings ? ' · ' + U().plural(c.sittings, 'session') : '')),
      c.goal ? el('p', null, 'Goal: ' + c.goal.text + ' (' + c.goal.have + ' of ' + c.goal.need + ')') : null,
      G.ui.shareBox({ attr: 'data-season-share', name: 'earshot-season-' + c.i + '.png', alt: 'Season ' + c.i + ': level ' + c.level0 + ' to ' + c.level1,
        text: function (nick) { return G.season.shareText(c, { nickname: nick }); },
        draw: function (nick) { return G.share.drawCard({ kicker: 'Season ' + c.i, title: c.marks + (c.marks === 1 ? ' new rung' : ' new rungs') + (nick ? ' · ' + nick : ''), rows: fam.length ? fam : [{ name: 'New rungs', value: c.marks }],
          big: c.level0 + '→' + c.level1, bigSub: 'Earshot level', ident: (c.sittings ? U().plural(c.sittings, 'session') + ' · ' : '') + 'six weeks' }); } })]);
  }
  function keepBox(r, now) {
    var st = G.rhythm.status(r, now), rc = G.season.recheck(r, now);
    return el('section', { class: 'card', 'data-keep': '' }, [el('p', { class: 'eyebrow mono' }, 'Keep it'),
      el('p', null, 'In the placebo-controlled game studies we know of, the gains were gone one to two months after play stopped (Whitton 2017; Lelo de Larrea-Mancera 2022). Our bet for keeping what you built after a season: ' + G.season.keepWords() +
        '. And a Lab check-in ' + Math.round(G.season.P.recheckFrom / 7) + '–' + Math.round(G.season.P.recheckTo / 7) + ' weeks after your last session shows what stayed.'),
      el('p', { class: 'g-note' }, 'Your plan now: ' + st.n + ' session' + (st.n === 1 ? '' : 's') + ' a week.'),
      st.n !== G.season.P.keepPerWeek ? ES.ui.button('Plan ' + G.season.keepWords(), { small: true, attrs: { 'data-keep-plan': '' }, onClick: function (e, b) {
        K().update(function (g) { G.rhythm.setPlan(g, G.season.P.keepPerWeek, K().now()); });
        b.disabled = true; ES.ui.toast('Weekly plan: ' + G.season.keepWords());
      } }) : null,
      rc ? el('p', null, ['A Lab re-check is due now. ', el('a', { href: '#lab', class: 'g-link', 'data-go': 'lab' }, 'Open the Lab')]) : null]);
  }

  /** 1.2: the season's event pool, for players with surprises on (season.js pool; R19 §8.5). */
  function poolNote(r, now) {
    var on = false;
    try { on = ES.engine.events && ES.engine.events.settings().mode !== 'off'; } catch (e) { on = false; }
    var p = on && G.season.pool ? G.season.pool(r, now) : null;
    return p ? el('p', { class: 'g-note', 'data-season-pool': p.featured.join(' ') }, p.text + ' Each season brings a fresh mix.') : null;
  }
  function mount(root) {
    var now = K().now(), se0 = G.season.current(K().rec(), now);
    if (se0 && se0.ended && !G.ui.sessionRunning()) K().update(function (g) { G.season.close(g, now); });
    K().update(function (g) { if (g.keep && g.keep.offered && !g.keep.seen) g.keep.seen = now; });
    var r = K().rec(), se = G.season.current(r, now), past = Object.keys(r.seasons || {}).map(Number).filter(isFinite).sort(function (a, b) { return b - a; });
    root.appendChild(el('div', { class: 'wrap narrow g-wrap g-season' }, [
      ES.ui.w.header({ back: true, title: 'Seasons' }),
      el('p', { class: 'eyebrow mono' }, 'Seasons'),
      el('h1', { class: 'h-mid' }, se ? 'Season ' + se.i : past.length ? 'Between seasons' : 'Seasons'),
      el('p', { class: 'g-sub' }, 'A season is a chapter of about six weeks with a goal you pick. Nothing resets and nothing expires.'),
      current(se, past.length),
      poolNote(r, now),
      past.length ? keepBox(r, now) : null,
      past.length ? el('h2', { class: 'g-sec' }, 'Your season cards') : null,
      past.map(function (i) { return cardOf(r.seasons[i]); }),
      ES.ui.w.footer()
    ]));
  }

  ES.ui.screens.season = { mount: mount, unmount: function () {} };
})(window.ES, window);
