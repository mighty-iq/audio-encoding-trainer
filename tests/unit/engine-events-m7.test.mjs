// Earshot 1.2, M7 fix round (fixE12; DECISIONS 2026-12-17 17:37, 17:48, 18:29 and 18:39 UTC): surprises reach the
// running set when stopped or switched Off (RV12-code H1, H2; RV12-play H1), Soft everywhere (M1), pressure runs in
// every mode (M2), "I heard my name" (M3), tags from events alone (L4), the sample's held-out kind (L5), no key word
// covered at rungs 1–2 (RV12-claims C12-01, RV12-science M1), Conversation placed by an option, never by the answer
// (science M3), the floor keeps the rate (C12-09, FRESH-12 H1), the ladder after a stop (RV12-play H2, M1) and with
// kinds switched off (H3), the one-time history migration. Engine only, on the data as built; trials are not rendered
// (tests/unit/audio-events-m7.test.mjs renders levels). Run: node tests/unit/run.mjs engine-events-m7
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ENGINE_FILES } from '../sim/load.mjs';

const DATA = ['data/voices.js', 'data/vocab.js', 'data/manifest.js', 'data/packs.js', 'data/phon.js'];
export async function setup(env) {
  const { scriptList } = await import(pathToFileURL(path.join(env.ROOT, 'tools', 'build-index.mjs')).href);
  const scripts = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js'].concat(scriptList().filter((f) => f.startsWith('js/audio/')), DATA, ENGINE_FILES);
  const { ES, errors } = env.spawn({ scripts });
  if (errors.length) throw errors[0].error;
  return ES;
}
const DAY = 864e5, T0 = Date.UTC(2026, 11, 7, 17, 0, 0);
const FULL = { mode: 'full', kinds: {}, myCall: 'juniper', unlocked: { crowd: 'x', far: 'x' }, stops: [] };
const copy = (x) => JSON.parse(JSON.stringify(x));
/** A learner past its first week, its ladders at `rung` (n 0, no history: a first surprise set, never the none-rate). */
function player(ES, rung = 1, opts = {}) {
  let t = opts.t || T0;
  const lr = ES.engine.learner.create(null, () => t);
  lr.state.seed = opts.seed || 'm7'; lr.state.first = t - 9 * DAY; lr.state.ev = {};
  ['crowd', 'far', 'repair', 'conversation'].forEach((ex) => { lr.state.ev[ex] = { r: rung, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: opts.k || {}, pv: 2 }; });
  lr.tick = (ms) => { t += ms; };
  return lr;
}
const answerOf = (spec, extra) => Object.assign(spec.question.mode === 'type' ? { mode: 'type', typed: spec.question.slots.map((s) => String(s.answer)) } : { picks: spec.question.slots.map((s) => s.answer) }, extra || {});
/** Play a whole set; onTrial(spec, sc, i) before each answer (it may return extra response fields). */
function playSet(ES, ex, opts, onTrial) {
  const E = ES.engine, sc = E.flow.start(ex, opts), specs = [];
  let spec, i = 0;
  while ((spec = E.flow.next(sc))) {
    const extra = onTrial ? onTrial(spec, sc, i) : null;
    specs.push(spec);
    E.flow.answer(sc, spec, answerOf(spec, extra));
    if (opts.learner.tick) opts.learner.tick(7000);
    i++;
  }
  return { sc, specs, rec: E.flow.end(sc) };
}
const evs = (specs) => specs.filter((s) => s.audio.events && !s.meta.catch);

export const tests = [
  { name: 'stop and Off act at once: a Wild Night stop after the session\'s stop has no surprise; Off or a kind switched off mid-set reaches the next trial (RV12-code H1, H2; RV12-play H1)', fn(ES, assert) {
    const E = ES.engine;
    // Wild Night: a Full player who met kinds in Crowd and Far; the night's stops with events
    const lr = player(ES, 4, { k: { siren: 3, horn: 3, impact: 2, cheer: 2, alarm: 1 } });
    let withEv = 0, afterStop = 0, stops = 0;
    for (const wk of ['2026-W40', '2026-W41', '2026-W42', '2026-W43']) {
      const ep = E.wild.plan(wk, lr, { surprise: FULL });
      ep.sets.filter((s) => s.flow.wild.events).forEach((s) => {
        stops++;
        withEv += evs(playSet(ES, s.exId, Object.assign({ learner: lr }, copy(s.flow), { surprise: FULL })).specs).length;
        // the session's stop: its later sets start with surprise {mode: 'off'} (js/ui/session.js openFlow)
        afterStop += evs(playSet(ES, s.exId, Object.assign({ learner: lr }, copy(s.flow), { surprise: { mode: 'off' } })).specs).length;
      });
    }
    assert.ok(stops >= 3 && withEv > 0, 'the nights have stops with surprises: ' + stops + ' stops, ' + withEv + ' event trials');
    assert.equal(afterStop, 0, 'no surprise in a Wild Night stop started after the stop control (or with Off)');
    // Off mid-set: the settings object the set reads (the store's in the app) changes after trial 4
    let offN = 0, plannedAfter = 0, beforeN = 0;
    for (let s = 0; s < 6; s++) {
      const SUR = copy(FULL), p = player(ES, 1, { seed: 'off' + s });
      playSet(ES, 'crowd', { learner: p, seed: 'off:' + s, surprise: SUR, trials: 24 }, (spec, sc, i) => {
        if (i < 4 && spec.audio.events) beforeN++;
        if (i === 4) SUR.mode = 'off';
        if (i > 4) { if (spec.audio.events) offN++; if (E.events.planned(sc.set, sc.i)) plannedAfter++; }
      });
    }
    assert.equal(offN, 0, 'Off reaches the running set from the next trial');
    assert.equal(plannedAfter, 0, 'nothing is planned (or eased for) after Off');
    // a kind switched off mid-set: none of it afterwards; the others still come
    let sirenAfter = 0, otherAfter = 0;
    for (let s = 0; s < 8; s++) {
      const SUR = copy(FULL), p = player(ES, 1, { seed: 'kind' + s });
      playSet(ES, 'far', { learner: p, seed: 'kind:' + s, surprise: SUR, trials: 24, pressure: { target: 0.6 } }, (spec, sc, i) => {
        if (i === 3) SUR.kinds = { siren: false };
        if (i > 3 && spec.audio.events) spec.audio.events.forEach((e) => { if (e.kind === 'siren') sirenAfter++; else otherAfter++; });
      });
    }
    assert.equal(sirenAfter, 0, 'no siren after Sirens is switched off');
    assert.ok(otherAfter > 20, 'the other kinds go on: ' + otherAfter);
  } },
  { name: 'Soft everywhere: training, Wild Night and the sample play Soft kinds at Soft levels (≤ +3 dB over the voice); the sample skips the held-out kind (RV12-code M1, L5)', fn(ES, assert) {
    const E = ES.engine, P = E.events.P, soft = P.LADDER[P.SOFT_MAX].kinds, SOFT = Object.assign(copy(FULL), { mode: 'soft' }), bad = [];
    let n = 0;
    for (const ex of ['crowd', 'far', 'repair', 'conversation']) for (let s = 0; s < 4; s++) {
      const lr = player(ES, 5, { seed: 'soft' + ex + s });
      evs(playSet(ES, ex, { learner: lr, seed: 'soft:' + ex + s, surprise: SOFT, pressure: { target: 0.6 } }).specs).forEach((spec) => {
        if (spec.meta.ev.rung > 2) bad.push(ex + ' rung ' + spec.meta.ev.rung);
        spec.audio.events.forEach((e) => { n++; if (!soft.includes(e.kind)) bad.push(ex + ' kind ' + e.kind); if (e.db > P.CAP.soft + 1e-9) bad.push(ex + ' db ' + e.db); if (!e.hard) bad.push(ex + ' covers'); });
      });
    }
    // Wild Night for a Soft player who met jumps and alarms at Full
    const lr = player(ES, 5, { k: { siren: 3, horn: 3, jump: 4, alarm: 4, shout: 2 } });
    for (const wk of ['2026-W40', '2026-W41', '2026-W42']) {
      E.wild.plan(wk, lr, { surprise: SOFT }).sets.filter((s) => s.flow.wild.events).forEach((s) => {
        evs(playSet(ES, s.exId, Object.assign({ learner: lr }, copy(s.flow), { surprise: SOFT })).specs).forEach((spec) => {
          if (spec.meta.ev.rung > 2) bad.push('wild rung ' + spec.meta.ev.rung);
          spec.audio.events.forEach((e) => { n++; if (!soft.includes(e.kind)) bad.push('wild kind ' + e.kind); if (e.db > P.CAP.soft + 1e-9) bad.push('wild db ' + e.db); });
        });
      });
    }
    assert.deepEqual(bad, [], bad.slice(0, 6).join('; '));
    assert.ok(n > 60, 'events checked: ' + n);
    // the sample: Soft plays a Soft kind (horns and sirens off: an impact, never an alarm or a jump) at Soft's cap
    const s1 = E.events.sample({ mode: 'soft', kinds: { horn: false, siren: false }, playerSeed: 'none-held' });
    assert.ok(s1 && soft.includes(s1.kind) && s1.db <= P.CAP.soft + 1e-9, 'Soft sample ' + JSON.stringify(s1 && [s1.kind, s1.db]));
    assert.equal(E.events.sample({ mode: 'soft', kinds: { horn: false, siren: false, impact: false, cheer: false }, playerSeed: 'none-held' }), null, 'every Soft kind off: no sample');
    // L5: a player whose seed holds horns out for the Lab never samples a horn
    let seed = null;
    for (let i = 0; i < 400 && !seed; i++) if (E.heldout.kindHeld('hs' + i, 'horn')) seed = 'hs' + i;
    assert.ok(seed, 'a seed that holds horns out');
    const s2 = E.events.sample({ mode: 'full', kinds: {}, playerSeed: seed });
    assert.ok(s2 && s2.kind !== 'horn', 'the held-out kind is not sampled: ' + (s2 && s2.kind));
  } },
  { name: 'a pressure run carries its slots in Path and Free too (RV12-code M2); every trial after the first two has a surprise', fn(ES, assert) {
    const E = ES.engine;
    for (const mode of ['path', 'free', 'edge']) {
      let elig = 0, got = 0;
      for (let s = 0; s < 3; s++) {
        const lr = player(ES, 2, { seed: 'pr' + mode + s });
        const run = playSet(ES, 'crowd', { learner: lr, seed: 'pr:' + mode + s, mode, trials: 12, kind: 'pressure', pressure: { target: 0.6, counted: true }, surprise: FULL });
        run.specs.forEach((spec, i) => { if (i >= 2 && !spec.meta.catch) { elig++; if (spec.audio.events) got++; } });
        assert.ok(run.rec.ev && run.rec.ev.pressure, mode + ': the set record carries the run');
      }
      assert.ok(got >= elig - 1, mode + ': surprises on the trials after the first two: ' + got + ' of ' + elig);
    }
  } },
  { name: '"I heard my name" is right whenever the call sign is said in the trial: by the target, another voice or a callout (RV12-code M3)', fn(ES, assert) {
    // a call sign of the data (vocab.names): Crowd's own talkers say it now and then
    const E = ES.engine, seen = { callout: 0, target: 0, talker: 0, none: 0 }, bad = [], KEV = Object.assign(copy(FULL), { myCall: 'kevin' });
    for (let s = 0; s < 14; s++) {
      const lr = player(ES, 4, { seed: 'nm' + s });
      playSet(ES, 'crowd', { learner: lr, seed: 'nm:' + s, surprise: KEV, trials: 24, pressure: { target: 0.6 } }, (spec) => {
        if (!spec.audio.events || !spec.question.notice) return null;
        const said = E.events.saidIn(spec, 'kevin'), own = (spec.audio.events || []).some((e) => e.own);
        const expect = own || !!said;
        seen[own ? 'callout' : said || 'none']++;
        if (!!spec.question.notice.own !== expect || !!spec.meta.ev.own !== expect) bad.push(JSON.stringify([own, said, spec.question.notice.own]));
        return { notice: true };
      });
    }
    assert.deepEqual(bad, [], bad.slice(0, 4).join('; '));
    assert.ok(seen.target + seen.talker > 0 && seen.none > 0, 'cases met: ' + JSON.stringify(seen));
    // scoring: a tap is a hit where the name was said, a false alarm where it was not
    const lr = player(ES, 4, { seed: 'nm-score' });
    let hits = 0, fas = 0, said = 0, other = 0;
    const run = playSet(ES, 'crowd', { learner: lr, seed: 'nm:score', surprise: KEV, trials: 24, pressure: { target: 0.6 } }, (spec) => {
      if (!spec.audio.events || !spec.question.notice) return null;
      if (spec.meta.ev.own) said++; else other++;
      return { notice: true };
    });
    run.sc.results.filter((x) => x.ev).forEach((x) => { if (x.notice === 1) hits++; if (x.notice === -1) fas++; });
    assert.equal(hits, said, 'taps where the name was said are hits'); assert.equal(fas, other, 'taps elsewhere are false alarms');
  } },
  { name: 'rungs 1–2 cover no key word (scored words, the call sign, Conversation\'s option words, the first 0.5 s); tags come from events alone (RV12-claims C12-01, RV12-science M1, RV12-code L4)', fn(ES, assert) {
    const E = ES.engine, bad = [], how = {};
    let n = 0, after = 0;
    for (const ex of ['crowd', 'far', 'repair', 'conversation']) for (const rung of [1, 2]) for (let s = 0; s < 3; s++) {
      const lr = player(ES, rung, { seed: 'cv' + ex + rung + s });
      evs(playSet(ES, ex, { learner: lr, seed: 'cv:' + ex + rung + s, surprise: FULL, pressure: { target: 0.6 }, headphones: s === 1 }).specs).forEach((spec) => {
        const w = E.events.targetWords(spec), keys = E.events.keySpans(spec, w, E.events.slotWords(spec, w), ex === 'conversation' ? E.events.convOptions(spec) : null);
        spec.audio.events.forEach((e) => {
          n++; how[e.how] = (how[e.how] || 0) + 1;
          keys.forEach((k) => { if (e.at < k.t1 - 1e-9 && e.at + e.dur > k.t0 + 1e-9) bad.push(ex + ' r' + rung + ' ' + e.kind + ' over ' + (k.lock ? 'the first 0.5 s' : k.w.w)); });
          if (e.how === 'tail' && spec.audio.dur < e.at + e.dur - 1e-9) bad.push(ex + ' tail outlasts the trial');
          if (!e.hard) bad.push(ex + ' not cut at its length');
        });
        E.events.tag(spec, null);
        (spec.meta.tags || []).forEach((t) => { if (t === 'during') bad.push(ex + ' r' + rung + ' a scored word tagged during'); if (t === 'after') after++; });
      });
    }
    assert.deepEqual(bad, [], bad.slice(0, 6).join('; '));
    assert.ok(n > 100 && how.clear > 20 && how.tail > 0, 'placed ' + n + ': ' + JSON.stringify(how));
    assert.ok(after > 20, 'words tagged after a surprise (the recovery meter\'s data): ' + after);
    // L4: a scene change over a scored word on an event trial does not make it "through a surprise"; on a change-only
    // trial the change still tags it
    const lr = player(ES, 1, { seed: 'l4' });
    const spec = evs(playSet(ES, 'crowd', { learner: lr, seed: 'l4', surprise: FULL, pressure: { target: 0.6 } }).specs).find((x) => x.audio.events[0].how === 'clear');
    assert.ok(spec, 'a clear-placed event trial');
    const w = E.events.targetWords(spec), sw = E.events.slotWords(spec, w)[0][0], ch = { kind: 'swell', at: sw.t0 - 0.05, dur: sw.t1 - sw.t0 + 0.1, db: 6 };
    const a = copy(spec); a.audio.changes = [ch]; E.events.tag(a, null);
    assert.notEqual(a.meta.tags[0], 'during', 'events alone tag an event trial: ' + a.meta.tags[0]);
    const b = copy(spec); delete b.audio.events; delete b.meta.ev; b.audio.changes = [ch]; E.events.tag(b, null);
    assert.equal(b.meta.tags[0], 'during', 'a change-only trial is tagged by its change');
  } },
  { name: 'Conversation: where a surprise falls never depends on which option is the answer (RV12-science M3)', fn(ES, assert) {
    const E = ES.engine;
    let n = 0, same = 0;
    for (const rung of [1, 2, 3, 5]) for (let s = 0; s < 3; s++) {
      const lr = player(ES, rung, { seed: 'cp' + rung + s });
      playSet(ES, 'conversation', { learner: lr, seed: 'cp:' + rung + s, surprise: FULL, pressure: { target: 0.6 } }, (spec, sc) => {
        if (!spec.audio.events || spec.meta.catch) return null;
        const gi = spec.question.slots.findIndex((x) => x.ask !== 'who' && Array.isArray(x.options));
        if (gi < 0) return null;
        const base = copy(spec);
        delete base.audio.events; delete base.audio.react; delete base.coping; ['actions', 'notice', 'tense'].forEach((k) => delete base.question[k]); delete base.meta.ev;
        const A = copy(base), B = copy(base), sl = B.question.slots[gi], other = sl.options.find((o) => o !== sl.answer);
        sl.answer = other;            // the same options, another answer (where it is said does not matter to the placement)
        const ea = E.events.plan(sc, A), eb = E.events.plan(sc, B);
        n++; if (JSON.stringify(ea) === JSON.stringify(eb)) same++;
        return null;
      });
    }
    assert.ok(n > 40, 'trials compared: ' + n);
    assert.equal(same, n, 'the same placement whatever the answer: ' + same + ' of ' + n);
  } },
  { name: 'the floor keeps the rate: a trial that cannot hold its event gets a gentler one, last a sound in the tail that costs nothing (C12-09, FRESH-12 H1); tail-only trials stay out of the ladder', fn(ES, assert) {
    const E = ES.engine;
    // a Soft player whose rung-1 surprises cost 25 points (what the 1.2 freeze measured under the covering placement)
    const SOFT = Object.assign(copy(FULL), { mode: 'soft' });
    let planned = 0, got = 0, floorTail = 0, hBefore = null, hAfter = null;
    for (let s = 0; s < 4; s++) {
      const lr = player(ES, 1, { seed: 'fl' + s });
      lr.state.ev.crowd.h = Array.from({ length: 16 }, () => [0.2, 0.8, 1]); lr.state.ev.crowd.n = 16;
      assert.ok(E.events.costAt(lr.state.ev.crowd, 1) >= 0.25 - 1e-9, 'the cost at rung 1 is at its cap');
      if (s === 0) hBefore = lr.state.ev.crowd.h.length;
      playSet(ES, 'crowd', { learner: lr, seed: 'fl:' + s, surprise: SOFT, trials: 24 }, (spec, sc) => {
        if (spec.meta.catch) return null;
        if (sc.set.ev && sc.set.ev.at[sc.i]) { planned++; if (spec.audio.events) { got++; if (spec.meta.ev.floor) floorTail++; } }
        if (spec.audio.events && spec.meta.ev.floor) {
          assert.ok(spec.audio.events.every((e) => e.how === 'tail'), 'the floor\'s sound is in the tail');
          assert.equal(spec.meta.ev.cost, 0, 'and costs the plan nothing'); assert.equal(spec.meta.decision.ev, 0);
        }
        return null;
      });
      if (s === 0) hAfter = lr.state.ev.crowd.h.length;
    }
    assert.ok(planned > 10 && got >= planned * 0.9, 'planned surprises delivered: ' + got + ' of ' + planned);
    assert.ok(floorTail > 0, 'the floor sent sounds to the tail: ' + floorTail);
    assert.equal(hAfter, hBefore, 'tail-only trials add nothing to the rung\'s history');
  } },
  { name: 'the ladder: a stop on rung 1 is handled and the ladder climbs again; a stop on a day the rung moved up steps it down at once (RV12-play H2, M1)', fn(ES, assert) {
    const E = ES.engine, lr = { clock: () => T0 }, day = (k) => new Date(T0 + k * DAY).toDateString();
    const good = (rg) => Array.from({ length: 12 }, () => [0.85, 0.8, rg]);
    // H2: rung 1, a stop after the rung began: handled (nothing lower), then up the next day
    const r = { r: 1, since: T0 - 5 * DAY, d: day(-5), at: 1, n: 12, h: good(1), last: [], k: {} }, S = { mode: 'full', stops: [T0 - DAY] };
    assert.equal(E.events.move(lr, 'crowd', r, S, day(0), 1), null, 'rung 1 cannot step down');
    assert.ok(r.sh >= T0 - DAY, 'the stop is marked handled');
    assert.deepEqual(E.events.move({ clock: () => T0 + DAY }, 'crowd', r, S, day(1), 1), { dir: 1, why: 'success' }, 'and the ladder climbs again');
    // M1: the rung moved up today; a stop now steps it down at once
    const r2 = { r: 3, since: T0 - 60e3, d: day(0), at: 1, n: 0, h: good(3), last: [], k: {} };
    assert.deepEqual(E.events.move(lr, 'crowd', r2, { mode: 'full', stops: [T0 - 1000] }, day(0), 1), { dir: -1, why: 'stop' });
    assert.equal(r2.r, 2);
    // a second set the same day with no new stop: no move either way
    assert.equal(E.events.move({ clock: () => T0 + 1000 }, 'crowd', r2, { mode: 'full', stops: [T0 - 1000] }, day(0), 1), null);
  } },
  { name: 'kinds switched off: the ladder starts at the lowest rung that still has one, pressure runs too; Soft with no Soft kind left has none (RV12-play H3)', fn(ES, assert) {
    const E = ES.engine, noLow = Object.assign(copy(FULL), { kinds: { siren: false, cheer: false } });
    const lr = player(ES, 1, { seed: 'h3' });
    const run = playSet(ES, 'crowd', { learner: lr, seed: 'h3', surprise: noLow, trials: 24 });
    assert.equal(lr.state.ev.crowd.r, 2, 'the ladder starts at rung 2'); assert.equal(run.sc.set.ev.rung, 2);
    const k = evs(run.specs).flatMap((s) => s.audio.events.map((e) => e.kind));
    assert.ok(k.length > 0 && k.every((x) => x === 'horn' || x === 'impact'), 'horns and impacts: ' + k.join(','));
    const pr = playSet(ES, 'far', { learner: player(ES, 1, { seed: 'h3p' }), seed: 'h3p', surprise: noLow, trials: 12, pressure: { target: 0.6 } });
    assert.ok(evs(pr.specs).length >= 8, 'a pressure run plays from rung 2: ' + evs(pr.specs).length);
    const softNone = Object.assign(copy(FULL), { mode: 'soft', kinds: { siren: false, cheer: false, horn: false, impact: false } });
    const sn = playSet(ES, 'crowd', { learner: player(ES, 1, { seed: 'h3s' }), seed: 'h3s', surprise: softNone, trials: 24 });
    assert.ok(!sn.sc.set.ev || sn.sc.set.ev.rate === 0, 'Soft with no Soft kind: no surprise'); assert.equal(evs(sn.specs).length, 0);
  } },
  { name: 'a history recorded before the no-cover placement drops its rung 1–2 entries once (pv)', fn(ES, assert) {
    const E = ES.engine, old = { r: 3, at: 1, since: 1, d: '', n: 2, h: [[0.2, 0.8, 1], [0.3, 0.8, 2], [0.7, 0.8, 3]], last: [], k: {} };
    const c = E.events.clean(old);
    assert.deepEqual(c.h, [[0.7, 0.8, 3]]); assert.equal(c.pv, 2);
    const again = E.events.clean(Object.assign({}, c, { h: c.h.concat([[0.5, 0.8, 1]]) }));
    assert.equal(again.h.length, 2, 'a record already migrated keeps every entry');
    assert.ok(E.events.clean({ r: 1, at: 1, sh: 123 }).sh === 123, 'the last stop handled is kept');
  } }
];
