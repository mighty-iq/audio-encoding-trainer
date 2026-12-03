/* Lab test fixture (1.1 E2): weekly Two-voices sentences (vocab.twovoicesWeekly) by six held-out "readers" (3 f, 3 m),
   ten each, in the shape of vocab.openProbe, so the weekly form of Two voices (proc twovoices-2) can be tested before
   the real material ships. Loads after tests/fixtures/lab-data.js. Original fixture text; never shipped. MIT licence. */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {}, D = ES.data, V = D.voices, C = D.manifest.clips, VO = D.vocab;
  var NOUNS = ['lantern', 'harbour', 'pencil', 'blanket', 'orchard', 'ticket', 'violin', 'saddle', 'mirror', 'basket', 'chimney', 'compass',
    'garden', 'kettle', 'ladder', 'meadow', 'needle', 'pillow', 'rocket', 'tunnel', 'wagon', 'anchor', 'barrel', 'candle', 'dragon', 'engine',
    'feather', 'glacier', 'hammer', 'island', 'jacket', 'kitten', 'lemon', 'marble', 'napkin', 'oyster', 'parrot', 'quilt', 'ribbon', 'satchel',
    'tablet', 'umbrella', 'velvet', 'walnut', 'yogurt', 'zipper', 'acorn', 'bucket', 'cactus', 'dolphin', 'eagle', 'falcon', 'goblet', 'helmet',
    'igloo', 'jigsaw', 'kayak', 'locket', 'magnet', 'nutmeg'];
  var VERBS = ['found', 'moved', 'painted', 'carried', 'cleaned', 'dropped', 'opened', 'sold', 'wrapped', 'fixed'];
  VO.twovoicesWeekly = [];
  ['f', 'f', 'f', 'm', 'm', 'm'].forEach(function (sex, r) {
    var v = 'librivox.wk0' + (r + 1);
    V[v] = { src: 'librivox', sex: sex, accent: 'English (volunteer reader)', set: 'probe', f0: sex === 'f' ? 190 : 115, licence: 'fixture' };
    for (var j = 0; j < 10; j++) {
      var noun = NOUNS[(r * 10 + j) % NOUNS.length], verb = VERBS[(r + j) % VERBS.length];
      var text = 'Somebody ' + verb + ' the ' + noun + ' yesterday.', ws = text.toLowerCase().replace(/[^a-z ]/g, '').split(' ');
      var id = v + '.sentence.weekly-' + j;
      C[id] = { pack: 'probe-open', voice: v, kind: 'sentence', text: text, words: ws, dur: 1.9, adb: -23, set: 'probe', asr: { ok: true }, keys: [1, 3, 4] };
      VO.twovoicesWeekly.push({ id: id, text: text, words: ws, keys: [1, 3, 4], voice: v, probe: true });
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
