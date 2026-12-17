// Lab 1.2 (CONTRACTS-v1.2 §2.6; PLAN-v1.2 F1–F5): the Through check (held-out kinds, balanced pairs, matched scoring,
// the cost in dB), Story through surprises and the diary item (F4), the recovery meter and its pooling (F2), the
// Through plan paced by the dose blocks, the store-v3 slimming of old runs (B-08), and the pooled export's 1.2 fields.
import { labScripts } from './lab-scripts.mjs';
import { trainingRows, throughListener, meterAt, DAY } from './lab-simlib12.mjs';
export const scripts = labScripts(['js/lab/schedule.js', 'js/lab/records.js', 'js/lab/recovery.js', 'js/lab/export.js', 'js/engine/migrate.js', 'js/engine/recovery.js']);

const T0 = Date.UTC(2027, 0, 4, 17);
const KINDS = ['bark', 'bell', 'chirp', 'horn'];
function drive(ES, id, form, opts, resp, seed) {
  const run = ES.lab.probes[id].make(form, ES.core.rng(seed || 'v12:' + id + ':' + form), opts || {});
  const trials = [];
  let t, n = 0;
  while ((t = run.next())) { trials.push(t); run.record(t, resp(t, n++)); if (n > 200) throw new Error('runaway ' + id); }
  return { run, trials, fin: run.finish() };
}
const right = (t) => ({ picks: t.answer.slice() });
const setSurprise = (ES, mode, kinds) => ES.core.store.update('profile', (p) => { p.settings = p.settings || {}; p.settings.surprise = { mode, kinds: kinds || {} }; });

export const tests = {
  'F1 Through: 14 + 14 trials in balanced pairs; a held-out kind at +3 dB re the voice that ends 50–250 ms before the number or the kind word (fixL12), never in the first 0.5 s; the other voice differs in every slot; no talker reaction'(ES, assert) {
    const M = ES.lab.materials, P = ES.lab.P12.through;
    for (let form = 0; form < 6; form++) {
      const { trials, fin } = drive(ES, 'through', form, { heldKinds: KINDS }, right);
      assert.equal(trials.length, 28);
      const ev = trials.filter((t) => t.cond === 'ev'), none = trials.filter((t) => t.cond === 'none');
      assert.equal(ev.length, 14); assert.equal(none.length, 14);
      for (let p = 0; p < 14; p++) {
        const a = trials[2 * p], b = trials[2 * p + 1];
        assert.notEqual(a.cond, b.cond, 'a pair holds one trial of each kind');
        assert.equal(a.meta.anchor, b.meta.anchor, 'matched positions within a pair');
        assert.equal(a.meta.voices[0], b.meta.voices[0], 'the same voice to follow within a pair');
      }
      ev.forEach((t, k) => {
        const e = t.audio.events[0], target0 = t.audio.parts[0].at, word = t.audio.parts[t.meta.anchor];
        assert.ok(KINDS.includes(e.kind), 'held-out kind ' + e.kind);
        assert.equal(e.db, P.db); assert.equal(t.audio.react, false);
        assert.ok(e.at >= target0 + 0.5 - 1e-9, 'never in the first 0.5 s of the voice: ' + e.at + ' vs ' + target0);
        const before = word.at - e.at, gap = word.at - (e.at + e.dur);
        assert.ok(gap >= P.gap[0] - 0.011 && (gap <= P.gap[1] + 0.011 || e.at <= 0.9 + 1e-9), 'the sound ends 50–250 ms before the anchored word: ' + gap.toFixed(3));
        assert.ok(e.dur >= P.minDur - 1e-9 && e.dur <= P.dur + 1e-9, 'a short sound: ' + e.dur);
        assert.equal(e.p.dur === undefined ? e.dur : Math.min(e.p.dur, e.dur), e.dur, 'the renderer is asked for that length');
        assert.ok([2, 3].includes(t.meta.anchor));
        assert.ok(Math.abs(e.az) >= 45 && Math.abs(e.az) <= 180, 'away from the voice: ' + e.az);
        assert.deepEqual(e.anchor, { part: t.meta.anchor, word: 0, rel: -(Math.round(before * 100) / 100) });
        if (k) assert.notEqual(e.kind, ev[k - 1].audio.events[0].kind, 'never the same kind twice in a row');
      });
      none.forEach((t) => assert.ok(!t.audio.events, 'no sound on the quiet track'));
      trials.forEach((t) => {
        assert.ok(t.meta.others[0].every((w, j) => w !== t.answer[j]), 'the other voice says a different word in every slot');
        assert.notEqual(M.voice(t.meta.voices[0]).sex, M.voice(t.meta.voices[1]).sex, 'the other voice is of the other sex');
        assert.equal(t.ui.cue, t.meta.items[0].charAt(0).toUpperCase() + t.meta.items[0].slice(1));
      });
      assert.ok(Math.abs(fin.est.m - (fin.extra.ev - fin.extra.none)) < 0.011, 'result = the surprise track minus the quiet track');
      assert.ok(Math.abs(fin.est.s - P.sdScale * Math.hypot(fin.extra.evS, fin.extra.noneS)) < 0.011, 'L6: the reported SD is the posterior SD × ' + P.sdScale);
    }
  },
  'F1 Through scoring: matched words from the anchored word; words before the sound logged apart; a word the sound covers is left out; intrusions counted'(ES, assert) {
    const run = ES.lab.probes.through.make(0, ES.core.rng('score'), { heldKinds: KINDS });
    let t = run.next();
    while (t.cond !== 'ev' || t.meta.anchor !== 2) { run.record(t, right(t)); t = run.next(); }
    // a report: words at their planned places; the sound covers the whole number word and half of the kind word
    const parts = t.audio.parts.map((p) => ({ words: [{ t0: p.at, t1: p.at + 0.4 }] })), num = parts[2].words[0], kind = parts[3].words[0];
    t.report = { parts, events: [{ id: 'e0', at: num.t0 - 0.1, end: num.t1 + 0.01 }] };
    const picks = t.answer.slice();
    picks[0] = 'x'; picks[3] = t.meta.others[0][3];   // the verb (before) wrong; the object an intrusion
    const out = run.record(t, { picks });
    const row = run.log[run.log.length - 1];
    assert.equal(out.n, 2, 'number left out (covered), kind and object scored');
    assert.equal(out.k, 1);
    // the verb (the word right before the anchored number) is where the sound plays: it is in neither track's
    // before-tally (fixL12); with anchor 2 no word is said before the sound
    assert.deepEqual([row[8], row[11], row[12], row[13], row[14]], [2, 1, 0, 0, 1], 'anchor, masked, before right/total, intrusions');
    assert.equal(row[9], ES.lab.KINDS12.indexOf(t.meta.kind));
    assert.ok(kind.t0 > num.t1, 'the kind word starts after the sound');
  },
  'F1 Through before-words (fixL12): with the kind word anchored, the verb is said before the sound and the number, where the sound plays, is in neither tally; Soft players get Soft kinds only'(ES, assert) {
    const run = ES.lab.probes.through.make(1, ES.core.rng('before3'), { heldKinds: ['bark', 'bell', 'chirp', 'alarm', 'horn'], mode: 'soft' });
    let t = run.next(), seen = new Set();
    while (t) {
      if (t.cond === 'ev') seen.add(t.meta.kind);
      if (t.cond === 'ev' && t.meta.anchor === 3 && !run.checked) {
        const picks = t.answer.slice(); picks[1] = 'x';   // the number wrong
        run.record(t, { picks });
        const row = run.log[run.log.length - 1];
        assert.deepEqual([row[8], row[12], row[13]], [3, 1, 1], 'verb right and counted; the number left out of the before-tally');
        run.checked = true;
      } else run.record(t, right(t));
      t = run.next();
    }
    assert.ok(run.checked, 'a trial anchored on the kind word');
    assert.ok(!seen.has('alarm'), 'no alarm for a Soft player'); assert.ok(seen.has('horn') && seen.has('bark'), 'the Lab-only kinds and a Soft own kind: ' + [...seen]);
    assert.deepEqual(ES.lab.storyKinds(null, {}, 'soft'), ['siren', 'horn', 'impact'], 'Story through surprises at Soft: Soft kinds only');
    assert.deepEqual(ES.lab.storyKinds(null, {}, 'full'), ['siren', 'horn', 'alarm', 'impact', 'jump']);
  },
  'FRESH-12 H2 Through: a run answered by guessing measures nothing (no value, no edge, set aside by the runner); real listeners, weak ones included, are never caught by it'(ES, assert) {
    const P = ES.lab.P12.through;
    for (let form = 0; form < 4; form++) {
      // a listener who hears nothing: a random word in every column (one in ten right)
      const r = ES.core.rng('guess:' + form);
      const { fin } = drive(ES, 'through', form, { heldKinds: KINDS }, (t) => ({ picks: t.ui.columns.map((c) => c.options[Math.floor(r.next() * c.options.length)]) }), 'guess:' + form);
      assert.equal(fin.est.m, null, 'no value from guessing'); assert.equal(fin.edge, null, 'and no "or better"');
      assert.ok(fin.unmeasured && fin.unmeasured.why === 'chance' && fin.unmeasured.n >= P.chanceMin, JSON.stringify(fin.unmeasured));
      assert.equal(fin.extra.unmeasured, 'chance');
    }
    let caught = 0, weakCaught = 0;
    for (let p = 0; p < 120; p++) {
      if (throughListener(ES, { seed: 'h2', player: p, form: p % 4, cost: 4 }).fin.unmeasured) caught++;
      // a weak listener who needs the voice well above the other one (threshold +6 dB, shallow slope) still hears it
      if (throughListener(ES, { seed: 'h2w', player: p, form: p % 4, cost: 4, th: 6, slope: 0.05 }).fin.unmeasured) weakCaught++;
    }
    assert.equal(caught, 0, 'real listeners never read as guessing: ' + caught);
    assert.ok(weakCaught <= 2, 'weak listeners almost never: ' + weakCaught + '/120');
  },
  'Lab checks with sounds read the settings as they are now before every trial (DECISIONS 2026-12-17 17:37 UTC): Off, a kind switched off, Soft and the session\u2019s stop'(ES, assert) {
    return ES.core.store.init({ force: true }).then(() => {
      const L = ES.lab, tr = (kind, db) => ({ audio: { events: [{ kind, db: db == null ? 3 : db }] } });
      setSurprise(ES, 'full');
      assert.ok(L.eventsAllowed(tr('bark')) && L.eventsAllowed(tr('alarm')) && L.eventsAllowed({ audio: {} }), 'Full: every kind; a trial without sounds always');
      setSurprise(ES, 'full', { horn: false, cheer: false });
      assert.equal(L.eventsAllowed(tr('horn')), false, 'a kind switched off'); assert.equal(L.eventsAllowed(tr('laugh')), false, 'laughs follow the cheer switch');
      assert.ok(L.eventsAllowed(tr('bell')), 'the Lab-only kinds have no switch');
      setSurprise(ES, 'soft');
      assert.equal(L.eventsAllowed(tr('alarm')), false, 'Soft: no alarm'); assert.ok(L.eventsAllowed(tr('horn')) && L.eventsAllowed(tr('chirp')), 'Soft kinds and the Lab-only kinds at +3 dB');
      assert.equal(L.eventsAllowed(tr('chirp', 6)), false, 'never above Soft\u2019s cap');
      setSurprise(ES, 'off');
      assert.equal(L.eventsAllowed(tr('bark')), false, 'Off');
      setSurprise(ES, 'full');
      const S0 = ES.ui && ES.ui.session; ES.ui = ES.ui || {}; ES.ui.session = { eventsOff: () => true };
      try {
        assert.equal(L.eventsAllowed(tr('bark')), false, 'the session\u2019s stop');
        assert.equal(L.probes.through.available().ok, false); assert.ok(/stopped surprises in this session/.test(L.probes.through.available().why));
        assert.equal(L.probes.storyev.available().ok, false);
      } finally { if (S0) ES.ui.session = S0; else delete ES.ui.session; setSurprise(ES, 'off'); }
    });
  },
  'RV12-science H1 redesign: a player\u2019s change is formed from 20 words a period for pooled files (a verdict of one\u2019s own needs about 150); the first two weeks are frozen once complete, so the 3,000-row cap cannot move them'(ES, assert) {
    return ES.core.store.init({ force: true }).then(() => {
      const R = ES.lab.recovery, cfg = { seed: 'frz', player: 1, weeks: 8, t0: T0, cost: 0.2, costEnd: 0.1, gainWeeks: 4, eventShare: 0.05 };
      const rows = trainingRows(ES, cfg), m8 = meterAt(ES, rows, 8, T0);
      assert.ok(m8.first.n >= R.P.MIN_POOL && m8.first.n < R.P.MIN_WORDS, 'few words a period: ' + m8.first.n);
      assert.equal(m8.change.verdict, 'pooled'); assert.ok(m8.change.d !== null && m8.change.se > 0, 'd and se for pooled files');
      assert.ok(m8.now.counts && m8.now.counts.n === m8.words && m8.now.counts.k <= m8.now.counts.n && m8.now.counts.exp > 0, 'honest counts: ' + JSON.stringify(m8.now.counts));
      assert.equal(R.firstOf(meterAt(ES, rows, 1.5, T0)), null, 'not frozen before the first two weeks are over');
      const f = R.firstOf(meterAt(ES, rows, 3, T0));
      assert.ok(f && f.n === m8.first.n && f.data && f.counts, 'frozen once complete: ' + JSON.stringify(f));
      // the cap drops the first three weeks of rows: without the frozen period the "first two weeks" would move
      const cut = rows.filter((r) => r.t >= T0 + 21 * DAY), end = T0 + 56 * DAY;
      const a = R.meter(cut, { now: end }), b = R.meter(cut, { now: end, first: f });
      assert.ok(a.t0 > f.t0, 'from the rows alone the start moves');
      assert.equal(b.t0, f.t0); assert.equal(b.first.n, f.n); assert.equal(b.change.n1, f.n); assert.equal(b.change.d, m8.change.d, 'the same change as before the cut');
      // the store keeps it: the first look after the period freezes it, later looks reuse it
      const rows0 = R.rows; R.rows = () => rows;
      try {
        R.now({ source: 'events', now: T0 + 22 * DAY });
        const kept = ES.core.store.peek('lab').recFirst;
        assert.ok(kept && kept.events && kept.events.t0 === f.t0, 'frozen in the lab record');
        R.rows = () => cut;
        assert.equal(R.now({ source: 'events', now: end }).change.n1, kept.events.n);
      } finally { R.rows = rows0; }
    });
  },
  'RV12-science M5 New places on screen: a verdict under the claim rule or "no change seen", always with the likely range; never a bare gain'(ES, assert) {
    const X = ES.lab.exporter;
    assert.equal(X.showRun('newplace', { est: { m: 12, s: 18 } }), 'no change seen');
    assert.equal(X.rangeText('newplace', { est: { m: 12, s: 18 } }), 'likely −18 to +42\u00a0pts');
    assert.equal(X.showRun('newplace', { est: { m: 40, s: 15 } }), '+40\u00a0pts', 'a verdict under the claim rule');
    assert.equal(X.showRun('matrix', { est: { m: -6.2, s: 1 } }), X.showValue('matrix', -6.2), 'other check-ins unchanged');
  },
  'F1 alternate forms: a seed repeats exactly; forms differ in words, kinds and timing; every form balances voices and anchors'(ES, assert) {
    const a = drive(ES, 'through', 3, { heldKinds: KINDS }, right, 'form-a').trials, b = drive(ES, 'through', 3, { heldKinds: KINDS }, right, 'form-a').trials;
    const c = drive(ES, 'through', 4, { heldKinds: KINDS }, right, 'form-b').trials;
    assert.deepEqual(a.map((t) => [t.answer, t.cond, t.audio.events || null]), b.map((t) => [t.answer, t.cond, t.audio.events || null]));
    assert.ok(a.filter((t, i) => t.answer.join() === c[i].answer.join()).length <= 1, 'sentences shared between forms');
    assert.ok(a.filter((t, i) => t.cond !== c[i].cond).length >= 6, 'the order of sound and quiet trials differs');
    for (const f of [0, 1, 2, 3, 4, 5]) {
      const tr = drive(ES, 'through', f, { heldKinds: KINDS }, right, 'bal:' + f).trials;
      const byVoice = {}, byAnchor = {};
      tr.forEach((t) => { byVoice[t.meta.voices[0] + t.cond] = (byVoice[t.meta.voices[0] + t.cond] || 0) + 1; byAnchor[t.meta.anchor + t.cond] = (byAnchor[t.meta.anchor + t.cond] || 0) + 1; });
      Object.keys(byVoice).forEach((k) => { const o = k.endsWith('ev') ? k.slice(0, -2) + 'none' : k.slice(0, -4) + 'ev'; assert.equal(byVoice[k], byVoice[o], 'voices balanced across tracks: ' + k); });
      Object.keys(byAnchor).forEach((k) => { const o = k.endsWith('ev') ? k.slice(0, -2) + 'none' : k.slice(0, -4) + 'ev'; assert.equal(byAnchor[k], byAnchor[o], 'anchors balanced across tracks'); });
      const kinds = {}; tr.filter((t) => t.cond === 'ev').forEach((t) => { kinds[t.meta.kind] = (kinds[t.meta.kind] || 0) + 1; });
      assert.ok(Math.max(...Object.values(kinds)) - Math.min(...Object.values(kinds)) <= 1, 'kinds cycle evenly: ' + JSON.stringify(kinds));
    }
  },
  'F1 simulated listeners: alternate forms equivalent within the 1.1 tolerance (bias within 0.35 dB overall, each form within it plus its sampling error); the reported SD honest or conservative'(ES, assert) {
    const errs = [], sds = [], byForm = [0, 1, 2, 3].map(() => []);
    for (let p = 0; p < 160; p++) {
      const form = p % 4, { fin, truth } = throughListener(ES, { seed: 'cal', player: p, form, cost: 4 });
      errs.push(fin.est.m - truth); sds.push(fin.est.s); byForm[form].push(fin.est.m - truth);
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sd = Math.sqrt(mean(errs.map((e) => (e - mean(errs)) ** 2)));
    console.log('    Through: bias ' + mean(errs).toFixed(2) + ' dB, error SD ' + sd.toFixed(2) + ' dB, reported SD ' + mean(sds).toFixed(2) + ' dB; per form bias ' + byForm.map((f) => mean(f).toFixed(2)).join(' '));
    // the 1.1 probes' tolerance (tests/unit/lab-sim.test.mjs): the mean estimate within 0.35 dB of the truth; the run SD
    // reported within 0.2 dB of the true one or above it (Through, like Space, reports conservatively)
    assert.ok(Math.abs(mean(errs)) < 0.35, 'bias ' + mean(errs));
    assert.ok(mean(sds) >= sd - 0.2 && mean(sds) <= sd + 1.3, 'reported SD ' + mean(sds) + ' vs error SD ' + sd);
    byForm.forEach((f, k) => assert.ok(Math.abs(mean(f)) < 0.35 + 2 * sd / Math.sqrt(f.length), 'form ' + k + ' bias ' + mean(f).toFixed(2)));
  },
  'Through and Story through surprises open only with Surprises on; the kinds follow the switches and the held-out set'(ES, assert) {
    return ES.core.store.init({ force: true }).then(() => {
      const L = ES.lab;
      assert.equal(L.probes.through.available().needs, 'surprises');
      assert.equal(L.probes.storyev.available().needs, 'surprises');
      setSurprise(ES, 'soft');
      assert.ok(L.probes.through.available().ok, 'Through opens with Soft');
      assert.ok(L.probes.storyev.available().ok);
      assert.deepEqual(L.throughKinds(null, {}), ['bark', 'bell', 'chirp'], 'without the engine: the Lab-only kinds');
      assert.deepEqual(L.storyKinds(null, { horn: false, siren: false }), ['alarm', 'impact', 'jump'], 'switched-off kinds never play');
      setSurprise(ES, 'full', { siren: false, horn: false, alarm: false, impact: false, jump: false });
      assert.equal(L.probes.storyev.available().ok, false, 'every kind it uses switched off');
      setSurprise(ES, 'off');
      assert.equal(L.probes.through.available().ok, false);
    });
  },
  'F4 Story through surprises: 3–4 events at Soft level from 5 s in, the talker reacts; Story and its event version never repeat a passage; Story keeps its 1.1 order otherwise'(ES, assert) {
    const X = ES.lab.materials.idx(), P = ES.lab.P12.storyev;
    const s1 = drive(ES, 'story', 2, { playerSeed: 'pS' }, () => ({ answers: [], effort: 3 })).trials[0];
    const s1b = ES.lab.probes.story.make(2, ES.core.rng('x'), { playerSeed: 'pS', heardStories: {} }).next();
    assert.equal(s1.meta.items[0], s1b.meta.items[0], 'no event runs: the 1.1 order');
    const heard = {}; heard[s1.meta.items[0]] = 1;
    const { trials, fin } = drive(ES, 'storyev', 0, { playerSeed: 'pS', kinds: ['horn', 'impact', 'jump'], heardStories: heard }, (t) => ({ answers: t.answer.slice(), effort: 2 }));
    const t = trials[0], evs = t.audio.events, start = t.audio.parts[0].at;
    assert.notEqual(t.meta.items[0], s1.meta.items[0], 'a passage not heard before');
    assert.ok(evs.length >= 3 && evs.length <= 4, 'events: ' + evs.length);
    evs.forEach((e, k) => {
      assert.ok(['horn', 'impact', 'jump'].includes(e.kind));
      assert.ok(e.at >= start + P.first - 1e-9 && e.at <= start + ES.lab.materials.dur(t.audio.parts[0].clip, 35) - P.endGap + 1e-9);
      assert.equal(e.db, e.kind === 'jump' ? 0 : P.db);
      if (e.kind === 'jump') assert.deepEqual(e.p, { db: P.jumpDb, dur: P.jumpDur });
      if (k) assert.ok(e.at - evs[k - 1].at >= P.every - 2 * P.jitter - 1e-9);
    });
    assert.deepEqual(t.audio.react, { raise: 0.35, pauseAbove: 6, maxPause: 4 });
    assert.equal(fin.est.m, 100); assert.equal(fin.extra.events, evs.length); assert.equal(fin.extra.story, t.meta.items[0]);
    // every passage heard: back to the 1.1 rule
    const all = {}; X.stories.forEach((s) => { all[s.id] = 1; });
    assert.ok(drive(ES, 'storyev', 0, { playerSeed: 'pS', kinds: ['horn'], heardStories: all }, () => ({ answers: [] })).trials.length === 1);
  },
  'F4 diary: "sudden" is asked and saved for everyone, but the weekly average keeps the five 1.1 items'(ES, assert) {
    const D = ES.lab.probes.diary, ids = D.items.map((i) => i.id);
    assert.deepEqual(ids, ['loud', 'far', 'unusual', 'memory', 'effort', 'sudden']);
    const run = D.make(0, ES.core.rng('d'), {}), t = run.next();
    run.record(t, { ratings: { loud: 2, far: 4, memory: 3, effort: 5, sudden: 1 } });
    const fin = run.finish();
    assert.equal(fin.est.m, 3.5, 'mean of the five, the sudden item apart');
    assert.equal(fin.trials[0][5], 1, 'the sudden rating is saved');
    const runs = ES.lab.records.diaryRuns({ entries: [{ week: 'w1', at: T0, items: [{ id: 'loud', v: 2 }, { id: 'far', v: 4 }, { id: 'memory', v: 3 }, { id: 'sudden', v: 1 }] }] });
    assert.equal(runs[0].est.m, 3, 'stored weeks average the five 1.1 items only');
  },
  'F2 recovery meter: the engine estimate; a number only when the interval clears zero; the first surprise of a session apart; the curve by time'(ES, assert) {
    const R = ES.lab.recovery;
    const big = trainingRows(ES, { seed: 'm', player: 1, weeks: 6, cost: 0.2, costEnd: 0.2, t0: T0 });
    const m = R.meter(big);
    assert.ok(m.words > 600 && m.events > 300, 'words ' + m.words + ', event trials ' + m.events);
    assert.ok(m.now.show && m.now.lo > 0, 'a 20-point cost reads as a number: ' + JSON.stringify(m.now));
    assert.ok(m.firstEvent && m.firstEvent.n > 20);
    const bins = m.curve.map((c) => c.bin);
    assert.ok(bins.includes('during') && bins.includes('clear') && bins.some((b) => /0–0.5/.test(b)), JSON.stringify(bins));
    const during = m.curve.find((c) => c.bin === 'during'), clear = m.curve.find((c) => c.bin === 'clear');
    assert.ok(during.acc < clear.acc, 'words during a sound are caught less often');
    m.curve.forEach((c) => { if (c.n) assert.ok(Math.abs(c.shrunk - c.acc) <= Math.abs(c.exp - c.acc) + 1e-6, 'shrunk toward its expectation'); });
    const small = trainingRows(ES, { seed: 'm', player: 2, weeks: 1, sessionsPerWeek: 1.5, trialsPerSession: 30, cost: 0.02, costEnd: 0.02, t0: T0 });
    const ms = R.meter(small);
    assert.ok(ms.events > 0 && !ms.now.show, 'little data and a small cost: no number yet ' + JSON.stringify(ms.now));
    assert.equal(ms.change.verdict, 'early');
    assert.equal(R.meter([]).events, 0);
  },
  'F2 change: periods of 14 days; a 10-point gain over 4 weeks reads "smaller" for a busy player by week 8; none claimed with no gain'(ES, assert) {
    const R = ES.lab.recovery;
    const gain = trainingRows(ES, { seed: 'c', player: 3, weeks: 8, sessionsPerWeek: 5, cost: 0.2, costEnd: 0.1, gainWeeks: 4, t0: T0 });
    const mg = meterAt(ES, gain, 8, T0);
    assert.ok(mg.change.n1 >= R.P.MIN_WORDS && mg.change.n2 >= R.P.MIN_WORDS, JSON.stringify(mg.change));
    assert.ok(mg.change.d > 0, 'the cost shrank: ' + JSON.stringify(mg.change));
    const flat = trainingRows(ES, { seed: 'c', player: 4, weeks: 8, sessionsPerWeek: 5, cost: 0.2, costEnd: 0.2, t0: T0 });
    const mf = meterAt(ES, flat, 8, T0);
    assert.notEqual(mf.change.verdict, 'smaller', 'no gain, no claim: ' + JSON.stringify(mf.change));
    const early = meterAt(ES, gain, 3, T0);
    assert.equal(early.change.verdict, 'early', 'the first and latest two weeks overlap before day 28');
  },
  'F2 pooling across players: DerSimonian–Laird; equal players give their mean with no spread; mixed ones widen the interval'(ES, assert) {
    const R = ES.lab.recovery;
    const same = R.pool([{ d: 2, se: 1 }, { d: 2, se: 1 }, { d: 2, se: 1 }, { d: 2, se: 1 }]);
    assert.equal(same.d, 2); assert.equal(same.tau, 0); assert.equal(same.se, 0.5);
    const mixed = R.pool([{ d: -2, se: 0.5 }, { d: 6, se: 0.5 }, { d: 2, se: 0.5 }]);
    assert.ok(mixed.tau > 2 && mixed.hi - mixed.lo > 4 && mixed.verdict === 'unclear', JSON.stringify(mixed));
    assert.equal(R.pool([]).verdict, 'early');
    // a pooled export round trip: the rows come back with times
    const back = R.fromPooled({ trainingCols: ['day', 'ex', 'prop'], trainingTrials: [[1.5, 'crowd', 0.5]] });
    assert.deepEqual(back, [{ t: 1.5 * DAY, ex: 'crowd', prop: 0.5 }]);
  },
  'audit: held-out kinds and recordings in training rows are found (none expected)'(ES, assert) {
    const R = ES.lab.recovery, held = { eventKinds: ['bark', 'bell', 'chirp', 'horn'], set: { 'bed.held': 1, 'rir.held': 1 } };
    assert.equal(R.audit([{ ev: 'r2 c0.1 siren@1+3', bed: 'bed.ok' }, { ev: 'r3f c0.1 alarm@1+2 callout!@2+3' }], held).n, 0);
    const bad = R.audit([{ ev: 'r2 c0.1 horn@1+3' }, { bed: 'bed.held', maskers: 'a rir.held' }], held);
    assert.deepEqual(bad.kinds, { horn: 1 }); assert.deepEqual(bad.clips, { 'bed.held': 1, 'rir.held': 1 }); assert.equal(bad.n, 3);
    assert.deepEqual(R.kindsOf('r3f c0.11 horn@1.23+4 callout!@2.1-2'), ['horn', 'callout']);
  },
  'Through plan: closed while Surprises are off; a practice and a first measured run, a second baseline run another day, then one run after each dose block'(ES, assert) {
    const S = ES.lab.schedule.through, day = (d) => T0 + d * DAY;
    const base = { now: day(0), available: (id) => id === 'through', block: { k: 0, n: 0, need: 7, due: false } };
    assert.equal(S(Object.assign({}, base, { available: () => false })), null);
    let o = S(Object.assign({}, base, { runs: [] }));
    assert.deepEqual(o.due.items.map((i) => i.role), ['practice', 'measured']);
    assert.ok(/before your first sessions with surprises/.test(o.due.note));
    const run = (d, k) => ({ id: 'r' + k, probe: 'through', proc: 'through-1', at: day(d), est: { m: 3, s: 3 } });
    o = S(Object.assign({}, base, { runs: [run(0, 1)] }));
    assert.deepEqual(o.due.items.map((i) => i.role), ['measured']);
    o = S(Object.assign({}, base, { runs: [run(0, 1), run(0, 2)] }));
    assert.ok(!o.due && /tomorrow/.test(o.next.text), 'the second baseline run waits a day');
    o = S(Object.assign({}, base, { now: day(1), runs: [run(0, 1), run(0, 2)] }));
    assert.equal(o.due.title, 'Through: second baseline run');
    const three = [run(0, 1), run(0, 2), run(1, 3)];
    o = S(Object.assign({}, base, { now: day(9), runs: three, block: { k: 0, n: 4, need: 7, due: false } }));
    assert.ok(!o.due && /3 more days with surprises/.test(o.next.text) && /4 of 7/.test(o.next.text), o.next.text);   // C12-10: the blocks count days
    o = S(Object.assign({}, base, { now: day(20), runs: three, block: { k: 0, n: 7, need: 7, due: true } }));
    assert.equal(o.due.title, 'Through: after your block');
    assert.deepEqual(o.due.items.map((i) => i.role), ['measured']);
  },
  'store v3 (B-08): records.slim keeps the item codes and the answer times; ledger.avoid and the answer-speed medians read slimmed runs'(ES, assert) {
    const R = ES.lab.records, G = ES.lab.ledger;
    const run = { id: 'run_s', probe: 'matrix', proc: 'matrix-1', at: T0, est: { m: -6, s: 0.5 }, n: 4, items: ['x'], dev: 'd1',
      trials: [[0, -5, 5, 5, 0, 900, 2000, 101], [1, -6, 4, 5, 0, 1200, 2500, 102], [2, -6.5, 5, 5, 0, 1100, 2100, 103], [3, -7, 5, 5, 0, 1000, 2200, 101]] };
    const s = R.slim(run);
    assert.deepEqual(s.trials, []); assert.deepEqual(s.codes, [101, 102, 103]); assert.equal(s.slim, 1);
    assert.deepEqual(s.rtk, [[-5, 900], [-6.5, 1100], [-7, 1000]], 'fully right answers: level and first-input time');
    assert.deepEqual(R.slim(s), s, 'idempotent'); assert.deepEqual(s.items, ['x']); assert.equal(s.dev, 'd1');
    assert.deepEqual(Object.keys(G.avoid([s], 'rooms')).map(Number).sort(), [101, 102, 103], 'a slimmed run still blocks its sentences');
    const def = Object.assign({}, ES.lab.probes.matrix, { rtPerUnit: 50 });
    assert.deepEqual(G.rtOf(s, def, -6), G.rtOf(run, def, -6), 'the same answer-speed summary after slimming');
    // the store calls it when present (js/core/store-merge.js slimRun)
    const SC = ES.core.storeSchema && ES.core.storeSchema.V3;
    if (SC && SC.slimRun) assert.deepEqual(SC.slimRun(run).rtk, s.rtk);
  },
  'F5 pooled export: ROW_V3 names; tension taps only when ticked; 1.2 probe fields, kinds and places; recovery estimates; held-out groups; the surprise arm; no device facts'(ES, assert) {
    return ES.core.store.init({ force: true }).then(() => {
      const X = ES.lab.exporter, F = ES.engine.features;
      const rows = trainingRows(ES, { seed: 'x', player: 5, weeks: 3, t0: T0 }).slice(0, 400).map((o) => {
        const r = F.ROW_V3.map(() => null); r[0] = o.t; r[1] = 'crowd'; r[2] = 'tmr'; r[3] = 2; r[4] = o.prop > 0.5 ? 1 : 0; r[5] = o.prop; r[6] = 0;
        F.set(r, 'planned', o.planned); if (o.ev) { F.set(r, 'ev', o.ev); F.set(r, 'tags', o.tags); F.set(r, 'tense', 2); }
        return r;
      });
      const thr = drive(ES, 'through', 0, { heldKinds: KINDS, mode: 'soft', block: { k: 0, n: 2, need: 7, due: false } }, right).fin;
      const src = { runs: [{ id: 'run_t', probe: 'through', proc: 'through-1', at: T0 + DAY, kind: 'through', est: thr.est, n: 28, trials: thr.trials, extra: thr.extra },
        { id: 'run_n', probe: 'newplace', proc: 'newplace-1', at: T0 + 2 * DAY, est: { m: 12, s: 8 }, n: 16, trials: [], extra: { place: 'room:air:lecture room+scene:PSTATION', kind: 'room', groups: ['room:air:lecture room', 'scene:PSTATION'], acc: 61, snr: -2, slope: 0.05, slopeSe: 0.04, first: 52, last: 70 } }],
        sessions: [], diary: { entries: [] }, trials: rows, pid: 'p1',
        held: { groups: { beds: ['scene:PSTATION'], rooms: ['room:air:lecture room'], maskerKinds: [] }, eventKinds: ['horn', 'bark', 'bell', 'chirp'] },
        surprise: { mode: 'soft', kinds: { siren: false } } };
      const off = X.pooledObject(src, {}), on = X.pooledObject(src, { tension: true });
      assert.deepEqual(off.trainingCols, ['day'].concat(F.ROW_V3.slice(1)));
      const ti = off.trainingCols.indexOf('tense'), evi = off.trainingCols.indexOf('ev');
      assert.ok(off.trainingTrials.every((r) => r[ti] === null), 'no tension taps unless ticked');
      assert.ok(on.trainingTrials.some((r) => r[ti] === 2), 'ticked: the taps go');
      assert.ok(off.trainingTrials.some((r) => /horn@/.test(r[evi] || '')), 'event kind, timing and level travel');
      const tp = off.probes.find((p) => p.probe === 'through'), np = off.probes.find((p) => p.probe === 'newplace');
      assert.deepEqual(tp.kinds, ['bark', 'bell', 'chirp', 'horn']); assert.equal(tp.mode, 'soft'); assert.deepEqual(tp.block, { k: 0, n: 2, need: 7, due: false });
      ['ev', 'none', 'evS', 'noneS', 'db', 'rate'].forEach((k) => assert.equal(typeof tp.extra[k], 'number', 'Through extra ' + k));
      assert.deepEqual(np.place, { id: 'room:air:lecture room+scene:PSTATION', kind: 'room', groups: ['room:air:lecture room', 'scene:PSTATION'] });
      assert.equal(np.extra.slopeSe, 0.04);
      assert.deepEqual(off.trialColsOf.through.length, thr.trials[0].length, 'named columns for Through rows');
      assert.ok(off.recovery && off.recovery.events.events > 0 && off.recovery.events.curve.length, 'recovery estimates travel');
      assert.deepEqual(off.heldout, { beds: ['scene:PSTATION'], rooms: ['room:air:lecture room'], maskerKinds: [], eventKinds: ['horn', 'bark', 'bell', 'chirp'] });
      assert.deepEqual(off.surprise, { mode: 'soft', off: ['siren'] });
      const text = JSON.stringify(off);
      assert.ok(!('device' in off) && !/userAgent|timeZone|Mozilla/.test(text), 'no device facts');
      assert.ok(!text.includes(String(T0)), 'no absolute times');
    });
  }
};
