/* Screen 'about' — what Earshot is, how it works, what it is not, licences and credits. */
(function (ES) {
  'use strict';
  var U = ES.core.util;

  /** Exercises per sitting (plan B1; js/engine/dose.js DOSE.maxEx). */
  // RV12-claims C12-23: player-facing words say "simulated" (the data's own names keep "synthesised")
  function leftOut() { var L = ES.data && ES.data.singleLeftOut; return L && L.text ? String(L.text).replace(/\bsynthesi[sz]ed\b/g, 'simulated') : ''; }
  function maxEx() { var D = ES.engine && ES.engine.dose && ES.engine.dose.DOSE; return D && D.maxEx ? D.maxEx : 3; }
  function mount(root) {
    root.appendChild(U.el('div', { class: 'wrap narrow about' }, [
      ES.ui.w.header({ back: true, title: 'About' }),
      U.el('h1', { class: 'h-mid' }, 'About Earshot'),
      U.el('p', { class: 'lead' }, 'Earshot is a free listening trainer for the places where speech gets hard: loud rooms full of other voices, talkers across a room or a hall, and voices that sound unfamiliar.'),
      U.el('h2', { class: 'h-small' }, 'How it works'),
      U.el('p', null, 'Short trials, answered by tapping or, at some steps, by typing, push one dial at a time to the edge of what you can hear while tracking all of them: how loud the other voices are, how alike they sound, how far away and how echoey. ' +
        'A sitting trains up to ' + maxEx() + ' exercises, each to an amount for the day, and the others come on other days. Each trial names its condition, and conditions that are easy to confuse come in short runs. ' +
        'You listen first: the answer keys appear when the sound has ended. After a miss, most exercises play the same sound again with its words on screen; after a right answer the next trial starts by itself unless Settings › Wait for me after each answer is on. Untrained check-ins in the Lab measure what carries over to new voices, rooms and formats.'),
      U.el('h2', { class: 'h-small' }, 'What it is not'),
      U.el('p', null, 'Not a hearing test and not a medical device. Its numbers are training levels, not clinical measures. If you notice hearing loss, ringing or pain, see an audiologist or a doctor.'),
      U.el('h2', { class: 'h-small' }, 'Licences and credits'),
      U.el('ul', { class: 'plain' }, [
        U.el('li', null, 'Code: MIT licence.'),
        U.el('li', null, 'Texts and the player guide: CC BY-SA 4.0.'),
        U.el('li', null, 'Fonts: Archivo and JetBrains Mono, SIL Open Font License 1.1.'),
        U.el('li', null, 'Voices, noises, rooms and word data: each source with its licence and attribution is listed under Credits.')
      ]),
      U.el('p', null, U.el('a', { href: '#credits', class: 'btn btn-ghost', 'data-credits-link': '' }, 'Credits and licence texts')),
      U.el('p', null, ['Built by the Chimera community on Discord. Join us: ', ES.core.chimera.linkEl('discord.gg/chmr', { where: 'about' })]),
      // 1.2 B-06: only the offline single file carries ES.data.singleLeftOut (tools/build-single.mjs): what it leaves out
      leftOut() ? U.el('h2', { class: 'h-small' }, 'This copy') : null,
      leftOut() ? U.el('p', { 'data-left-out': '' }, leftOut()) : null,
      U.el('p', { class: 'hint mono' }, 'Version ' + ES.VERSION + (ES.TEST_BUILD ? ' · test build' : '')),
      ES.ui.w.footer()
    ]));
  }

  if (!ES.ui.screens.about) ES.ui.screens.about = { mount: mount, unmount: function () {} };
})(window.ES);
