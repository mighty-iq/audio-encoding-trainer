/* Earshot engine — dials per exercise (CONTRACTS §5). Ordinal dials are ladders ordered easy → hard, so their
   model unit is the level index (0 … L−1) and dir = +1; continuous dials are in real units (dB).
   slope = logistic slope of the dial's component in logits per unit (index step or dB). Priors from R4:
   digits in steady noise ~13 %/dB, steady-noise sentences ~8–13 %/dB, one or two competing talkers ~4 %/dB
   (MacPherson & Akeroyd 2014), converted with slope ≈ 4 × (%/dB) / 100. Ordinal ladders are spaced so that
   each step costs roughly the same intelligibility (R2 §3.8, R3 §1–3, §10). prior = threshold prior {m, s};
   drift = per-trial SD of the random walk that lets the posterior follow learning; start = comfort = an easy, fixed
   level for first trials and tutorials (null for Strange family dials: a family is set only when chosen);
   margin = how far below a player's own edge the non-focus dials sit, in dial units (shown in help texts).
   1.1 (docs/dev/PLAN-v1.1.md, CONTRACTS-v1.1 §6):
   - A1 Crowd's `tmr` with exactly one other voice is the SIZE of the level difference, 12 → 0 dB, and which voice is
     louder is drawn at random each trial (items/crowd.js; Brungart 2001 Fig. 7, R10 §1); with two or three other
     voices it stays the target-to-masker ratio, each other voice spread ±4 dB around it. The limit below stops the
     dial at 0 dB for any number of other voices (lead ruling R4, CONTRACTS-v1.1 §7: below 0 dB the spread cannot hide
     that the target is the quietest voice).
   - D9 live dials (`live: 'swell' | 'pace'`, R13 §7.3): level 0 = the always-on floor only. They sit in
     ES.engine.liveDials and join ES.engine.dials when the learner calls ES.engine.installLive() (handshake with
     m1-engine, docs/dev/requests.md 2026-12-03 15:36), so a learner that does not know them never sees them.
   - B5 raised ceilings: Repair's fill ladder goes on past silence (the word fades out, a second word lost, babble),
     every Strange family ends in two combined steps, Echo waits up to 20 s; D9's Strange family 'uneven' (pace). */
(function (root) {
  'use strict';
  var ES = root.ES = root.ES || {};
  ES.engine = ES.engine || {};

  function ord(id, label, unit, values, labels, o) {
    var d = { id: id, label: label, unit: unit, kind: 'ord', min: 0, max: values.length - 1, step: 1, dir: 1,
      start: o.family ? null : (o.start || 0), slope: o.slope, comfort: o.family ? null : (o.start || 0), margin: 0, levels: labels, values: values,
      prior: o.prior, drift: o.drift || 0.035 };
    if (o.requires) d.requires = o.requires;
    if (o.family) d.family = o.family;
    if (o.live) d.live = o.live;
    if (o.phrases) d.phrases = o.phrases;
    if (o.stressFrom !== undefined) d.stressFrom = o.stressFrom;
    return d;
  }
  function cont(id, label, unit, min, max, step, dir, o) {
    return { id: id, label: label, unit: unit, kind: 'cont', min: min, max: max, step: step, dir: dir,
      start: o.start, slope: o.slope, comfort: o.start, margin: 0, prior: o.prior, drift: o.drift || 0.08 };
  }
  function pct(v) { return Math.round(v * 100) + ' %'; }

  var D = {};
  D.crowd = [
    // one other voice: |level difference| 12 → 0 dB, louder voice drawn per trial (A1); more: the ratio down to 0 dB
    // (R4), the others spread ±4 dB around it
    // prior centred on what the sets deliver (RV11-play P1): the ratio never goes below 0 dB (R4), so a prior below it
    // credited every beginner with level headroom no set can use, and the plan spent it on voice similarity
    cont('tmr', 'The voice you follow vs the others', 'dB', -15, 12, 0.5, -1, { start: 8, slope: 0.18, prior: { m: 0, s: 5 } }),
    ord('talkers', 'Other voices', 'voices', [1, 2, 3], ['1 other voice', '2 other voices', '3 other voices'],
      { slope: 0.7, prior: { m: 2, s: 1 } }),
    // level 1 = same sex 2–6 semitones apart (B10, Darwin 2003: R10 §2), level 3 = the near-twin (items/data.js)
    ord('similar', 'Voice similarity', '', [0, 1, 2, 3], ['other sex', 'same sex', 'same sex, similar pitch', 'near-twin voice'],
      { slope: 0.6, prior: { m: 2, s: 1 } }),
    ord('space', 'Spatial separation', '°', [90, 45, 30, 20, 15, 10, 5, 0], ['90°', '45°', '30°', '20°', '15°', '10°', '5°', 'same place'],
      { slope: 0.22, prior: { m: 4, s: 2 }, requires: 'headphones' })
  ];
  D.far = [
    // ≤ 0.8 × room length (CONTRACTS §12 R1: small 5 m, medium 10 m, large 22 m, hall 38 m long), so 30 m is the top
    ord('dist', 'Distance', 'm', [1, 1.5, 2, 3, 4, 6, 8, 11, 16, 22, 30],
      ['1 m', '1.5 m', '2 m', '3 m', '4 m', '6 m', '8 m', '11 m', '16 m', '22 m', '30 m'], { start: 1, slope: 0.35, prior: { m: 5, s: 2.5 } }),
    ord('rt60', 'Echo (reverberation time)', 's', [0.3, 0.45, 0.6, 0.8, 1.0, 1.3, 1.7, 2.2, 3.0],
      ['0.3 s', '0.45 s', '0.6 s', '0.8 s', '1.0 s', '1.3 s', '1.7 s', '2.2 s', '3.0 s'], { start: 1, slope: 0.35, prior: { m: 4, s: 2.5 } }),
    // the room noise is a fresh mix each trial (A1, items/data.js noiseMix); this is the speech vs all of it
    cont('noise', 'Room noise (speech vs noise)', 'dB', -6, 30, 1, -1, { start: 24, slope: 0.22, prior: { m: 6, s: 6 }, drift: 0.1 })
  ];
  // Strange: one family per trial. B5 (PLAN-v1.1, R0 A3: 31–42 % of Strange edge trials sat at the top of a family by
  // weeks 8–12): each family ends in two combined steps, its own hardest condition plus a second one (fast + phone
  // line, accent + babble + room, …). Their values are objects; items/strange.js reads both forms.
  var ROOM = 0.8;
  D.strange = [
    ord('accent', 'Accent in babble', '', [{ tier: 1, snr: null }, { tier: 1, snr: 10 }, { tier: 2, snr: 10 }, { tier: 2, snr: 6 },
      { tier: 3, snr: 6 }, { tier: 3, snr: 3 }, { tier: 3, snr: 0 }, { tier: 3, snr: -3 }, { tier: 3, snr: 0, room: ROOM }, { tier: 3, snr: -3, room: ROOM }],
      // tiers rank how hard a voice is to understand (recogniser accuracy at 0 dB), not how strong its accent is;
      // the voices are other-language models reading English (RV-stimuli ST-08)
      ['an easier accented voice, quiet', 'an easier accented voice, +10 dB', 'a harder accented voice, +10 dB', 'a harder accented voice, +6 dB',
        'the hardest accented voices, +6 dB', 'the hardest accented voices, +3 dB', 'the hardest accented voices, 0 dB', 'the hardest accented voices, −3 dB',
        'the hardest accented voices in a room, 0 dB', 'the hardest accented voices in a room, −3 dB'],
      { slope: 0.45, prior: { m: 4, s: 2 }, family: 'accent' }),
    ord('fast', 'Fast speech', '×', [1.3, 1.5, 1.7, 1.9, 2.1, 2.3, 2.6, 3.0, { rate: 2.6, lo: 400, hi: 3000 }, { rate: 3.0, lo: 400, hi: 3000 }],
      ['1.3×', '1.5×', '1.7×', '1.9×', '2.1×', '2.3×', '2.6×', '3×', '2.6× on a thin phone line', '3× on a thin phone line'],
      { slope: 0.45, prior: { m: 4, s: 2 }, family: 'fast', phrases: [null, null, null, null, null, null, null, null,
        'speech at 2.6× speed on a thin phone line', 'speech at 3× speed on a thin phone line'] }),
    ord('whisper', 'Whisper', 'dB', [null, 15, 10, 6, 3, 0, { snr: 3, room: ROOM }, { snr: 0, room: ROOM }],
      ['in quiet', 'in noise, +15 dB', 'in noise, +10 dB', 'in noise, +6 dB', 'in noise, +3 dB', 'in noise, 0 dB', 'in noise in a room, +3 dB', 'in noise in a room, 0 dB'],
      { slope: 0.45, prior: { m: 2.5, s: 1.8 }, family: 'whisper' }),
    ord('phone', 'Phone line', '', [{ lo: 300, hi: 3400, snr: null }, { lo: 300, hi: 3400, snr: 15 }, { lo: 400, hi: 3000, snr: 12 },
      { lo: 500, hi: 2800, snr: 9 }, { lo: 600, hi: 2500, snr: 6 }, { lo: 700, hi: 2200, snr: 3 }, { lo: 700, hi: 2200, snr: 3, rate: 1.3 }, { lo: 700, hi: 2200, snr: 3, rate: 1.5 }],
      ['clear line', 'light hiss', 'thin line', 'thinner line', 'crackly line', 'bad line', 'bad line, talking a little fast', 'bad line, talking fast'],
      { slope: 0.45, prior: { m: 3, s: 1.8 }, family: 'phone' }),
    ord('muffled', 'Muffled (through a wall)', 'Hz', [3000, 2200, 1600, 1200, 900, 700, 550, { f: 700, snr: 6 }, { f: 550, snr: 6 }],
      ['3 kHz', '2.2 kHz', '1.6 kHz', '1.2 kHz', '900 Hz', '700 Hz', '550 Hz', '700 Hz in babble, +6 dB', '550 Hz in babble, +6 dB'],
      { slope: 0.45, prior: { m: 3.5, s: 2 }, family: 'muffled' }),
    ord('vocoded', 'Robot voice (vocoded)', 'bands', [16, 12, 10, 8, 6, 5, 4, { bands: 6, snr: 10 }, { bands: 5, snr: 10 }],
      ['16 bands', '12 bands', '10 bands', '8 bands', '6 bands', '5 bands', '4 bands', '6 bands in babble, +10 dB', '5 bands in babble, +10 dB'],
      { slope: 0.5, prior: { m: 4, s: 2 }, family: 'vocoded' }),
    // D9 "an uneven talker" (R13 §7.3 pace): the clean sentence stays ≈ 99 % clear up to m = 0.75, so the pace comes with
    // babble (as accent does); m ≥ 0.5 is a stress test, excluded from marks (meta.stress). Not in the 1.0 family
    // order: m1-engine's stage machine lets it in as a live condition (never in the first week).
    ord('uneven', 'An uneven talker', '', [{ m: 0.2, snr: null }, { m: 0.2, snr: 10 }, { m: 0.35, snr: 10 }, { m: 0.35, snr: 6 }, { m: 0.35, snr: 3 },
      { m: 0.35, snr: 0 }, { m: 0.5, snr: 0 }, { m: 0.65, snr: 0 }, { m: 0.75, snr: -3 }],
      ['a slightly uneven talker, quiet', 'a slightly uneven talker, +10 dB', 'an uneven talker, +10 dB', 'an uneven talker, +6 dB', 'an uneven talker, +3 dB',
        'an uneven talker, 0 dB', 'a very uneven talker (stress test), 0 dB', 'an extremely uneven talker (stress test), 0 dB', 'an extremely uneven talker (stress test), −3 dB'],
      { slope: 0.45, prior: { m: 4, s: 2 }, family: 'uneven', stressFrom: 6 })
  ];
  D.repair = [
    ord('gap', 'Word lost', '%', [0.3, 0.45, 0.6, 0.75, 0.9, 1.0], [0.3, 0.45, 0.6, 0.75, 0.9, 1.0].map(pct),
      { slope: 0.5, prior: { m: 3.2, s: 1.5 } }),
    ord('context', 'Context', '', ['hi', 'mid', 'lo'], ['strong context', 'some context', 'little context'],
      { slope: 0.7, prior: { m: 2, s: 1 } }),
    ord('gate', 'Broken-up sentence', '', [{ rate: 0, duty: 1 }, { rate: 4, duty: 0.75 }, { rate: 3, duty: 0.65 }, { rate: 2, duty: 0.55 },
      { rate: 1.5, duty: 0.5 }], ['whole sentence', '75 % kept', '65 % kept', '55 % kept', '50 % kept'],
      { slope: 0.4, prior: { m: 2.5, s: 1.2 } }),
    // past silence (B5: repair.fill sat at its top in 87–97 % of edge trials, R0 A3): the voice fades out into the gap
    // (D9's "the word fades out", a 12-dB trail or dip on the lost word), then a second word is lost too (less context
    // to repair from), then babble behind the sentence (+6 dB)
    ord('fill', 'What fills the gaps', '', [{ fill: 'noise', db: 6 }, { fill: 'noise', db: 0 }, { fill: 'noise', db: -6 }, { fill: 'silence' },
      { fill: 'silence', fade: 12 }, { fill: 'silence', fade: 12, lost2: true }, { fill: 'silence', fade: 12, lost2: true, snr: 6 }],
      ['loud noise', 'noise', 'soft noise', 'silence', 'fading out', 'fading out, 2 words lost', 'fading out, 2 words lost, babble'],
      { slope: 0.25, prior: { m: 2.5, s: 1.2 }, phrases: [null, null, null, null, 'the lost word fading out into silence',
        'the lost word fading out and a second word lost', 'the lost word fading out, a second word lost and babble behind'] })
  ];
  D.echo = [
    cont('snr', 'Speech vs noise', 'dB', -8, 20, 0.5, -1, { start: 15, slope: 0.3, prior: { m: 2, s: 5 } }),
    ord('details', 'Details in the message', '', [2, 3, 4, 5], ['2 details', '3 details', '4 details', '5 details'],
      { slope: 0.5, prior: { m: 1.8, s: 1.2 } }),
    ord('rate', 'Speech rate', '×', [1.0, 1.15, 1.3, 1.45, 1.6], ['normal', '1.15×', '1.3×', '1.45×', '1.6×'],
      { slope: 0.35, prior: { m: 2, s: 1.5 } }),
    // B5: echo.delay sat at 10 s in 75 % of edge trials by week 12 (R0 A3), so the wait goes on to 15 and 20 s
    ord('delay', 'Wait before questions', 's', [1, 3, 6, 10, 15, 20], ['1 s', '3 s', '6 s', '10 s', '15 s', '20 s'], { slope: 0.25, prior: { m: 2, s: 1.5 } })
  ];
  D.seek = [
    cont('snr', 'Voice vs noise (up close)', 'dB', -12, 15, 0.5, -1, { start: 12, slope: 0.22, prior: { m: 0, s: 5 } }),
    ord('decoys', 'Decoy voices', 'voices', [0, 1, 2, 3, 4], ['none', '1 decoy', '2 decoys', '3 decoys', '4 decoys'],
      { slope: 0.4, prior: { m: 2, s: 1.5 } }),
    ord('size', 'Target size', '', [0.22, 0.17, 0.13, 0.1, 0.08], ['large', 'medium', 'small', 'smaller', 'tiny'],
      { slope: 0.3, prior: { m: 2, s: 1.5 } }),
    ord('gap', 'Pause between calls', 's', [1, 1.5, 2.2, 3, 4], ['1 s', '1.5 s', '2.2 s', '3 s', '4 s'],
      { slope: 0.25, prior: { m: 2, s: 1.5 } })
  ];
  D.voices = [
    ord('cast', 'Voices to choose from', 'voices', [2, 3, 4, 5, 6], ['2 voices', '3 voices', '4 voices', '5 voices', '6 voices'],
      { slope: 0.35, prior: { m: 2.5, s: 1.5 } }),
    ord('similar', 'Voice similarity', '', [0, 1, 2], ['mixed', 'same sex', 'same sex, similar pitch'], { slope: 0.6, prior: { m: 1.2, s: 1 } }),
    cont('snr', 'Speech vs noise', 'dB', -6, 30, 1, -1, { start: 30, slope: 0.2, prior: { m: 6, s: 6 }, drift: 0.1 }),
    ord('length', 'Clip length', '', ['sentence', 'phrase', 'word'], ['a sentence', 'a few words', 'one word'],
      { slope: 0.45, prior: { m: 1, s: 1 } })
  ];
  D.missions = [];

  /* D9 live voices (PLAN-v1.1 D9; R13 §7.3; CONTRACTS-v1.1 §4, §6): every voice of a mix draws from the same
     distribution. swell "Loudness moves": peak-to-trough 0, 3, 6, 9, 12, 15 dB at an unchanged mean level (Crowd,
     Far on the direct sound, Echo). pace "Uneven pace": local duration 1 ± m, m = 0, 0.2, 0.35, 0.5, 0.65, 0.75
     (Crowd; Echo only to 0.35, because change during encoding costs most at fast pace); m ≥ 0.5 is a stress test
     (meta.stress). Slope priors are assumptions: pace ≈ 0.2 logit per step (R13 §7.3, the whole ladder ≈ 20 points);
     swell 0.25 per step (≈ 4 %/dB × the mean offset of a scored word, our estimate). Level 0 = the floor only. */
  var SWELL = [0, 3, 6, 9, 12, 15], PACE = [0, 0.2, 0.35, 0.5, 0.65, 0.75];
  function swellDial(n) {
    return ord('swell', 'Loudness moves', 'dB', SWELL.slice(0, n), ['none', '3 dB', '6 dB', '9 dB', '12 dB', '15 dB'].slice(0, n),
      { slope: 0.25, prior: { m: 3.5, s: 2 }, live: 'swell' });
  }
  function paceDial(n) {
    return ord('pace', 'Uneven pace', '%', PACE.slice(0, n), ['none', '±20 %', '±35 %', '±50 % (stress test)', '±65 % (stress test)', '±75 % (stress test)'].slice(0, n),
      { slope: 0.2, prior: { m: 3.5, s: 2 }, live: 'pace', stressFrom: 3 });
  }
  var LIVE = { crowd: [swellDial(6), paceDial(6)], far: [swellDial(6)], echo: [swellDial(6), paceDial(3)] };
  var installed = false;
  /** Appends the live dials to ES.engine.dials (idempotent). Called by the learner once it leaves `d.live` dials out
      of the active set until their kind has entered (B2/D9 staging, m1-engine). */
  function installLive() {
    Object.keys(LIVE).forEach(function (ex) {
      LIVE[ex].forEach(function (d) { if (!D[ex].some(function (x) { return x.id === d.id; })) D[ex].push(d); });
    });
    installed = true;
    return D;
  }
  function liveDef(ex, id) { return (LIVE[ex] || []).filter(function (d) { return d.id === id; })[0] || null; }

  // Exercise-level model constants. gamma = guess rate per slot (1 / options); fc = component level at which
  // non-focus dials sit ("comfort"); primary = the dB dial that absorbs item difficulty offsets.
  // secPerTrial (1.3 P5c): the real seconds an answer takes an average player, the next voice 0.9 s after a fully right
  // answer (R22 §2.3, last row of the table of seconds; Conversation's 22.9 stands in js/engine/items/conversation.js)
  var META = {
    crowd: { gamma: 0.25, slots: 2, primary: 'tmr', hpContext: true, setTrials: 24, secPerTrial: 10.4 },
    far: { gamma: 0.25, slots: 2, primary: 'noise', setTrials: 20, secPerTrial: 13.3 },
    strange: { gamma: 0.25, slots: 2, primary: null, families: true, setTrials: 20, secPerTrial: 11.8 },
    repair: { gamma: 0.25, slots: 1, primary: null, setTrials: 22, secPerTrial: 9 },
    echo: { gamma: 0.25, slots: 3, primary: 'snr', setTrials: 10, secPerTrial: 11.2 },
    // Seek: a set's six slots hold about four Trace boards (20–90 s each) and two Search scenes (about 30 s): 40 s a
    // slot on average (assumed in R22 §2.3; 45 s until 1.2.1)
    seek: { gamma: 0.155, slots: 2, primary: 'snr', setTrials: 6, secPerTrial: 40 },
    voices: { gamma: 0.25, slots: 1, primary: 'snr', setTrials: 22, secPerTrial: 7.6,
      gammaOf: function (dials) { var v = D.voices[0].values[Math.round(dials.cast || 0)] || 4; return 1 / v; } },
    missions: { gamma: 0, slots: 0, primary: null, setTrials: 0, secPerTrial: 0 }
  };
  // driftScale multiplies every dial's drift (1.5 tracked simulated learning best: docs/dev/progress/engine.md)
  var MODEL = { target: 0.72, anchor: 0.9, warm: 0.85, floor: 0.65, lapse: 0.04, fc: 0.92, driftScale: 1.5,
    // B-07 (M7 fix round; RV12-science M7): the plan's accuracy calibrated per exercise, logits added to the hearing
    // term where the controller predicts (controller.js calOf; never in the learner's estimates): simulated mixed
    // learners in Edge scored above the uncalibrated plan by 0.01–0.05 on edge trials (posterior spread and learning
    // between updates: DECISIONS 2026-12-04 09:27 UTC). The offsets that bring observed accuracy to the target in sims
    // (crowd 0.45, far 0.23, strange 0.18, repair 0.30, echo 0.05, seek 0.15, voices 0.19) push non-learners'
    // estimates up (B-09) and broke R16's gate on one seed; half of each ships (DECISIONS 2026-12-17 20:39 UTC;
    // tests/sim/run.mjs --calib-why, tests/sim/calib.mjs, tests/sim/drift.mjs; docs/dev/progress/fixP12.md).
    cal: { crowd: 0.225, far: 0.115, strange: 0.09, repair: 0.15, echo: 0.025, seek: 0.075, voices: 0.095, conversation: 0 },
    // 1.3 P4 (R22 §5 `fams`): Strange voices rotates at least this many voice families from the start; one more joins only
    // while the last answers hold. With one the third came on day 31 at three sessions a week, with three on day 12.
    fams: 3,
    // 1.3 P3 (R22 §5 `share`): a dial never met starts at k of the player's standing on the dials already met (minN answers
    // or more), in prior SDs, each weighted by how much its estimate has narrowed, one dial's say cut at clip SDs, and all of
    // it shrunk by one average dial. k 0 = every dial starts at the average player, as until 1.2.1.
    share: { k: 0.7, minN: 8, clip: 2.5 },
    // 1.3 P3 (R22 §5 `first`): while every answer at the limit of an exercise has been right, each answer first widens its
    // estimates to at least this many prior SDs, so that the climb does not slow down before the first miss. 0 = off.
    wide: 0.7,
    // 1.3 P2 (R22 §4, §5 `stack`): where the pushed dial is at its end and the plan still `over` the target or more above
    // it, one other dial goes past comfort, as far as the plan stays within `over` below the target. careful, sure
    // (assumption, measured with tests/sim/checks13.mjs check 6): and only as far as a player `careful` SDs weaker than the
    // estimates would still get `sure` right, so that a beginner nobody knows yet is not stacked. on false = no second dial.
    second: { on: true, over: 0.02, careful: 1, sure: 0.6 } };

  // Margins in dial units for the UI ("the other dials sit this far below your edge"); live dials do not count
  // among the typical dials (they stay at level 0 until their kind enters).
  function logit(p) { return Math.log(p / (1 - p)); }
  Object.keys(D).forEach(function (ex) {
    var m = META[ex], nTyp = Math.max(1, D[ex].filter(function (d) { return !d.requires && !d.family && !d.live; }).length);
    if (m.families) nTyp = 1;
    var fT = (MODEL.target - m.gamma) / (1 - m.gamma - MODEL.lapse);
    var zStar = logit(Math.min(0.99, fT / Math.pow(MODEL.fc, nTyp - 1)));
    D[ex].concat(LIVE[ex] || []).forEach(function (d) { d.margin = Math.round(Math.max(0, logit(MODEL.fc) - zStar) / d.slope * 10) / 10; });
  });

  // A dial setting in plain words for running text (RV-play P10): "the voice you follow 2 dB quieter than the
  // others", "speech muffled to 1.2 kHz", "little context". Values in dial units (ordinal = level index); level
  // differences in words (over / under, louder / quieter), a proper minus sign anywhere a sign is left. `dials`
  // (optional) are the trial's other dials: Crowd's tmr with one other voice is a level difference either way (A1).
  function signed(v) { var r = Math.round(v * 2) / 2; return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r); }
  function mag(v) { return Math.abs(Math.round(v * 2) / 2); }
  function over(v, what) { return mag(v) === 0 ? 'as loud as ' + what : mag(v) + ' dB ' + (v > 0 ? 'over ' : 'under ') + what; }
  function louder(v, what) { return mag(v) === 0 ? 'as loud as ' + what : mag(v) + ' dB ' + (v > 0 ? 'louder than ' : 'quieter than ') + what; }
  var PHRASE = {
    'crowd.tmr': 'the voice you follow {louder:the others}', 'crowd.talkers': '{l} talking',
    'crowd.similar': 'other voices: {l}', 'crowd.space': 'voices {l} apart',
    'crowd.swell': 'loudness moving by {l}', 'crowd.pace': 'a pace uneven by {l}',
    'far.dist': 'the talker {l} away', 'far.rt60': 'an echo lasting {l}', 'far.noise': 'speech {over:the room noise}',
    'far.swell': 'loudness moving by {l}',
    'strange.accent': '{l}', 'strange.fast': 'speech at {l} speed', 'strange.whisper': 'a whisper {l}',
    'strange.phone': 'a phone call with a {l}', 'strange.muffled': 'speech muffled to {l}', 'strange.vocoded': 'a robot voice with {l}',
    'strange.uneven': '{l}',
    'repair.gap': '{l} of the word lost', 'repair.context': '{l}', 'repair.gate': 'the sentence broken up, {l}', 'repair.fill': 'gaps filled with {l}',
    'echo.snr': 'speech {over:the noise}', 'echo.details': '{l} to remember', 'echo.rate': 'speech at {l} speed',
    'echo.delay': 'a {l} wait before the questions', 'echo.swell': 'loudness moving by {l}', 'echo.pace': 'a pace uneven by {l}',
    'seek.snr': 'the voice {over:the noise} up close', 'seek.decoys': '{l}', 'seek.size': 'a {l} target', 'seek.gap': '{l} between calls',
    'voices.cast': '{l} to choose from', 'voices.similar': 'voices: {l}', 'voices.snr': 'speech {over:the noise}', 'voices.length': '{l}'
  };
  function phrase(ex, id, v, dials) {
    var d = (D[ex] || []).filter(function (x) { return x.id === id; })[0] || liveDef(ex, id);
    if (!d || v === undefined || v === null) return '';
    var li = d.kind === 'ord' ? Math.max(d.min, Math.min(d.max, Math.round(v))) : null, lvl = li === null ? null : d.levels[li];
    if (d.phrases && li !== null && d.phrases[li]) return d.phrases[li];
    if (id === 'gate' && lvl === 'whole sentence') return 'the whole sentence';
    if (id === 'space' && lvl === 'same place') return 'voices in the same place';
    if (ex === 'echo' && id === 'rate' && lvl === 'normal') return 'speech at normal speed';
    if (d.live && li === 0) return d.live === 'swell' ? 'a steady loudness' : 'a steady pace';
    if (ex === 'crowd' && id === 'tmr' && dials && Math.round(+dials.talkers || 0) === 0) {
      return mag(v) === 0 ? 'the two voices equally loud' : 'the two voices ' + mag(Math.max(0, v)) + ' dB apart, either one louder';
    }
    // two or three others sit ±4 dB around the planned level (A1, R4), so the words say "about"
    if (ex === 'crowd' && id === 'tmr' && v >= -0.25) return mag(v) === 0 ? 'the voices about level' : 'the voice you follow about ' + mag(v) + ' dB louder than the others';
    var t = PHRASE[ex + '.' + id] || (d.label.toLowerCase() + ': {l}');
    return t.replace(/\{over:([^}]*)\}/, function (m, w) { return over(v, w); }).replace(/\{louder:([^}]*)\}/, function (m, w) { return louder(v, w); })
      .replace('{l}', lvl === null ? signed(v) + (d.unit ? ' ' + d.unit : '') : lvl);
  }
  /** The phrase where the trial's other dials are not known yet (the planner's overnight text): true whatever they turn
      out to be. Crowd's level difference reads "the voice you follow and the others about 6 dB apart" (one other voice:
      either one the louder; two or three: the others about that much below); other dials mean the same at any setting. */
  function phraseAny(ex, id, v) {
    if (ex === 'crowd' && id === 'tmr' && typeof v === 'number') {
      var m = mag(Math.max(0, v));
      return m === 0 ? 'the voices about level' : 'the voice you follow and the others about ' + m + ' dB apart';
    }
    return ES.engine.dialPhrase(ex, id, v);
  }
  /* Delivery limits (1.0.1: plan A1 interim and C9). The hardest value a generator delivers can depend on the
     other dials or on the build, and every prediction, plan and record uses the delivered value:
     - Crowd: never below 0 dB, for any number of other voices. With one other voice the dial is the size of the level
       difference (1.1 A1: which voice is louder is drawn per trial; 1.0.1 floored the ratio at 0 dB because below it
       the voice to follow was always the quieter one: Brungart 2001, R10 §1); with two or three others the ratio stops
       at 0 dB too and the others spread ±4 dB around it (lead ruling R4, CONTRACTS-v1.1 §7: below 0 dB the target was
       the quietest voice in 86–100 % of trials, whatever the spread).
     - Voices' clip length: "a few words" and "one word" need single-word clips of the cast; a build without them
       plays a sentence or phrase at every level (R0 B2), so the dial stops at its first level there.
     - Echo's live dials while its rate dial is above normal: swell up to 6 dB, pace up to ±20 % (R13 §7.7: change
       during encoding costs most at fast pace).
     at(dials) → hardest deliverable value with these other dials, any() → hardest in some setting of this build
     (null: the dial's own end). */
  function lengthTop() { var V = ES.engine.items && ES.engine.items.voices; return V && typeof V.lengthTop === 'function' ? V.lengthTop() : null; }
  function fastEcho(dl) { return Math.round(+((dl && dl.rate) || 0)) > 0; }
  var LIMITS = {
    'crowd.tmr': { at: function () { return 0; }, any: function () { return 0; } },
    'voices.length': { at: lengthTop, any: lengthTop },
    'echo.swell': { at: function (dl) { return fastEcho(dl) ? 2 : null; }, any: function () { return null; } },
    'echo.pace': { at: function (dl) { return fastEcho(dl) ? 1 : null; }, any: function () { return null; } },
    // 1.2 A3 (scene.js): while a set's switches dial is above 0, at most three talkers (two other voices: Brungart &
    // Simpson 2007, no adaptation with four); the controller sets ES.engine.limits.cap for the decision it makes
    'crowd.talkers': { at: function () { var c = ES.engine.limits && ES.engine.limits.cap; return c && typeof c.talkers === 'number' ? c.talkers : null; }, any: function () { return null; } }
  };
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function hardAt(ex, id, dials) { var L = LIMITS[ex + '.' + id]; return L ? num(L.at(dials || {})) : null; }
  function hardAny(ex, id) { var L = LIMITS[ex + '.' + id]; return L ? num(L.any()) : null; }
  /** A copy of `dials` with every delivery limit applied (the input itself when nothing changes). */
  function deliver(ex, dials) {
    if (!dials || typeof dials !== 'object') return dials;
    var out = dials;
    (D[ex] || []).forEach(function (d) {
      var x = out[d.id], h = typeof x === 'number' ? hardAt(ex, d.id, out) : null;
      if (h === null || d.dir * (x - h) <= 1e-9) return;
      if (out === dials) { out = {}; Object.keys(dials).forEach(function (k) { out[k] = dials[k]; }); }
      out[d.id] = h;
    });
    return out;
  }
  ES.engine.limits = { hardAt: hardAt, hardAny: hardAny, deliver: deliver, LIMITS: LIMITS, cap: null };
  ES.engine.deliver = deliver;
  ES.engine.dialPhrase = phrase;
  ES.engine.dialPhraseAny = phraseAny;
  ES.engine.dials = D;
  ES.engine.dialMeta = META;
  ES.engine.model = MODEL;
  // Conversation (D7) registers its own dials and model constants from js/engine/items/conversation.js
  ES.engine.exercises = ['crowd', 'far', 'strange', 'repair', 'echo', 'seek', 'voices', 'conversation'];
  ES.engine.liveDials = LIVE;
  ES.engine.installLive = installLive;
  /* The always-on floor (A1, R13 §7.2: every voice of every training trial, never Lab probes or yardstick sets), the
     swell shapes, the stress line, and the live dial ladders (CONTRACTS-v1.1 §4 part.live, §6). */
  ES.engine.live = { FLOOR: { db: 1.5, m: 0.1 }, SHAPES: ['drift', 'trail', 'dip', 'lean'], STRESS_M: 0.5, SWELL: SWELL, PACE: PACE,
    dials: LIVE, def: liveDef, installed: function () { return installed; } };
})(typeof window !== 'undefined' ? window : globalThis);
