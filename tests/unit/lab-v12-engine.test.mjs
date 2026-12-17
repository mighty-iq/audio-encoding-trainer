// Lab 1.2 against the real engine and data (PLAN-v1.2 D3, F1, F3; CONTRACTS-v1.2 §2.5–§2.6): the training records a
// player's surprise sets leave never hold that player's held-out kinds, recordings or rooms (the Lab's checks rely on
// it), the Through kinds of a player are held out for that player, and New places plays probe sentences in places the
// player's seed holds out (a scene; then a measured room with a second scene), each place once, at a level from the
// player's Matrix result. Run: node tests/unit/run.mjs lab-v12-engine
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';

const LAB = ['js/lab/stats.js', 'js/lab/materials.js', 'js/lab/procedures.js', 'js/lab/typed.js', 'js/lab/probes.js', 'js/lab/probes-more.js', 'js/lab/probes-11.js',
  'js/lab/probes-12.js', 'js/lab/ledger.js', 'js/lab/schedule.js', 'js/lab/records.js', 'js/lab/recovery.js'];
export function setup() { return loadEngine({ realData: true, files: ENGINE_FILES.concat(LAB) }); }
const T0 = Date.UTC(2026, 10, 2, 17);

export const tests = [
  { name: 'held-out kinds never appear in training records: surprise sets in four exercises, rows as the shell stores them, audited against the player\'s held-out set', fn(ES, assert) {
    const E = ES.engine, F = E.features, R = ES.lab.recovery;
    let total = 0, evRows = 0;
    for (const seed of ['pLab1', 'pLab2', 'pLab3']) {
      const clock = { t: T0 }, lr = E.learner.create(null, () => clock.t);
      lr.state.seed = seed;
      const held = E.heldout.forSeed(seed), rows = [], kinds = new Set();
      lr.state.ev = {};
      ['crowd', 'far', 'repair', 'conversation'].forEach((ex) => { lr.state.ev[ex] = { r: 5, since: 0, d: '', at: 1, n: 0, h: [], last: [], k: {} }; });
      const surprise = { mode: 'full', unlocked: { crowd: 'x', far: 'x', repair: 'x', conversation: 'x' } };
      for (let s = 0; s < 8; s++) for (const ex of ['crowd', 'far', 'repair', 'conversation']) {
        let sc;
        try { sc = E.flow.start(ex, { learner: lr, seed: 'lab12:' + seed + ':' + ex + s, surprise, breadth: 1 }); } catch (e) { continue; }
        let spec, guard = 0;
        while ((spec = E.flow.next(sc)) && guard++ < 60) {
          (spec.audio.events || []).forEach((e) => kinds.add(e.kind));
          const slots = (spec.question && spec.question.slots) || [];
          const out = E.flow.answer(sc, spec, { picks: slots.map((sl) => sl.answer), answers: (spec.question && spec.question.items || []).map((q) => q.answer) });
          rows.push(F.row(spec, out.result || {}, clock.t));
          clock.t += 7000;
        }
        E.flow.end(sc);
        clock.t += 3600e3;
      }
      const audit = R.audit(rows, held);
      total += rows.length; evRows += rows.filter((r) => F.col(r, 'ev')).length;
      assert.equal(audit.n, 0, seed + ': held-out items in training rows ' + JSON.stringify(audit));
      held.eventKinds.forEach((k) => assert.ok(!kinds.has(k), seed + ': held-out kind ' + k + ' planned in training'));
      // the Through check plays only kinds this player never trains
      ES.lab.throughKinds(seed, {}).forEach((k) => assert.ok(held.eventKinds.includes(k), seed + ': Through kind ' + k + ' is held out'));
    }
    assert.ok(total > 300 && evRows > 40, 'rows ' + total + ', with events ' + evRows);
  } },
  { name: 'F3 New places: held-out places in order (a scene, then a measured room with a second scene), probe sentences only, one fixed level from the Matrix result, each place once', fn(ES, assert) {
    const E = ES.engine, L = ES.lab, M = L.materials, P12 = L.P12.newplace;
    let checked = 0;
    for (const seed of ['pNP1', 'pNP2', 'pNP3', 'pNP4']) {
      const held = E.heldout.forSeed(seed), places = L.places(seed);
      assert.ok(places.length >= 2, seed + ': places ' + places.length);
      assert.equal(places[0].kind, 'scene');
      assert.ok(places[0].beds.every((id) => held.set[id]), 'the first place is a held-out scene');
      const room = places.find((p) => p.kind === 'room');
      assert.ok(room && held.set[room.room.ir] && room.beds.every((id) => held.set[id] || M.isProbeClip(id)), 'a held-out room with a held-out scene');
      assert.equal(new Set(places.map((p) => p.id)).size, places.length, 'every place once');
      for (const [k, place] of places.entries()) {
        const run = L.probes.newplace.make(k, ES.core.rng('np:' + seed + k), { place, matrixEst: -7 });
        let t, n = 0;
        const beds = new Set();
        while ((t = run.next())) {
          t.audio.parts.forEach((p) => assert.ok(M.isProbeClip(p.clip), 'probe sentences: ' + p.clip));
          t.audio.beds.forEach((b) => beds.add(b.bed));
          assert.equal(t.level, Math.min(P12.max, Math.max(P12.min, -7 + P12.offset[place.kind])), 'one level from the Matrix result + the place offset');
          if (place.room) { assert.equal(t.audio.room.ir, place.room.ir); assert.ok(t.audio.parts.every((p) => p.room)); } else assert.equal(t.audio.room, null);
          run.record(t, { picks: t.answer.map((w, i) => ((n + i) % 3 ? w : null)) });
          n++;
        }
        assert.equal(n, 16);
        assert.equal(beds.size, 1, 'one recording of the place for the whole run');
        assert.ok(place.beds.includes([...beds][0]));
        const fin = run.finish();
        assert.equal(fin.extra.place, place.id);
        assert.ok(Number.isFinite(fin.est.m) && fin.est.s > 0, JSON.stringify(fin.est));
        checked++;
      }
      // used places are skipped
      const used = {}; used[places[0].id] = 1;
      assert.deepEqual(places.filter((p) => !used[p.id]).map((p) => p.id), L.places(seed).filter((p) => !L.placesUsed([{ probe: 'newplace', extra: { place: places[0].id } }])[p.id]).map((p) => p.id));
    }
    assert.ok(checked >= 8);
    // the single offline file: a place whose pack it does not inline is left for a build that has it
    const seed = 'pNP1', all = L.places(seed), pk = ES.data.manifest.clips[all[0].beds[0]].pack;
    ES.core.loader = { inline: () => true, present: (name) => name !== pk };
    const single = L.places(seed);
    assert.ok(!single.some((q) => q.beds.some((id) => ES.data.manifest.clips[id].pack === pk)), 'no place from pack ' + pk + ' in the single file');
    assert.ok(single.length < all.length);
    delete ES.core.loader;
    assert.equal(L.places(seed).length, all.length);
    // learning over the block: a listener who settles in shows a positive fitted gain; a flat one about none
    const up = L.learningRate([0.2, 0.2, 0.4, 0.4, 0.4, 0.6, 0.4, 0.6, 0.6, 0.6, 0.8, 0.6, 0.8, 0.8, 0.8, 1].map((x) => x));
    const flat = L.learningRate([0.6, 0.4, 0.6, 0.6, 0.4, 0.6, 0.6, 0.4, 0.6, 0.6, 0.4, 0.6, 0.6, 0.4, 0.6, 0.6]);
    assert.equal(up.how, 'logistic');
    assert.ok(up.gain > 0.3 && up.gain - 1.645 * up.gainSd > 0, 'settling in: ' + JSON.stringify(up));
    assert.ok(Math.abs(flat.gain) < 0.15, 'flat: ' + JSON.stringify(flat));
  } },
  { name: 'RV12-science M5 New places: words weighted per sentence give an honest SD; a listener who does not adapt reads "easier" in at most 5 % of runs; a verdict only under the claim rule', fn(ES, assert) {
    const L = ES.lab, r = ES.core.rng('m5-test'), Lg = (z) => 1 / (1 + Math.exp(-z)), lg = (p) => Math.log(p / (1 - p));
    const g = () => { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); };
    const one = (p0, pts) => { const props = [], ns = []; for (let i = 0; i < 16; i++) { const p = Lg(lg(p0) + (lg(p0 + pts / 100) - lg(p0)) * i / 15 + 0.5 * g()); let k = 0; for (let w = 0; w < 5; w++) if (r.next() < p) k++; props.push(k / 5); ns.push(5); } return L.learningRate(props, ns); };
    const N = 400, gs = [], sds = []; let easier = 0;
    for (let i = 0; i < N; i++) {
      const f = one(0.6, 0), est = { m: 100 * f.gain, s: 100 * f.gainSd };
      gs.push(est.m); sds.push(est.s); if (L.placeVerdict(est).verdict === 'easier') easier++;
    }
    const m = gs.reduce((a, x) => a + x, 0) / N, sd = Math.sqrt(gs.reduce((a, x) => a + (x - m) ** 2, 0) / N), rep = sds.slice().sort((a, b) => a - b)[N >> 1];
    console.log('    New places, no adaptation: gain SD ' + sd.toFixed(1) + ' pts, reported ' + rep.toFixed(1) + ', "easier" in ' + (100 * easier / N).toFixed(1) + ' % of runs');
    assert.ok(rep >= 0.8 * sd && rep <= 1.25 * sd, 'reported SD ' + rep.toFixed(1) + ' vs real ' + sd.toFixed(1));
    assert.ok(easier / N <= 0.05, 'false verdicts ' + easier + '/' + N);
    assert.equal(L.placeVerdict({ m: 12, s: 18 }).verdict, 'none'); assert.equal(L.placeVerdict({ m: 40, s: 15 }).verdict, 'easier');
  } },
  { name: 'Soft ruling (C12-01) in Story through surprises: for Soft players no sound covers a scored word of the passage (estimated word times, a margin the estimate keeps in 95 % of passages); a sound that cannot fit is left out; Full keeps its placement', fn(ES, assert) {
    const L = ES.lab, M = L.materials, P = L.P12.storyev, man = ES.data.manifest.clips;
    // 1. the margin covers the estimate's error: 35-s passages made of one Kokoro voice's timed clips, estimated as one text
    const byVoice = {};
    Object.keys(man).filter((k) => man[k].wt && man[k].words && man[k].words.length >= 4 && /^kokoro\./.test(k) && man[k].text && ['turn', 'sentence', 'intro'].includes(man[k].kind))
      .forEach((k) => { (byVoice[man[k].voice] = byVoice[man[k].voice] || []).push(k); });
    const r = ES.core.rng('story-times'), worst = [];
    for (let it = 0; it < 120; it++) {
      const vs = Object.keys(byVoice).filter((v) => byVoice[v].length >= 12), pool = byVoice[vs[Math.floor(r.next() * vs.length)]].slice();
      let t = 0; const text = [], words = [], truth = [];
      while (t < 33 && pool.length) {
        const c = man[pool.splice(Math.floor(r.next() * pool.length), 1)[0]];
        if (!L.textTimes(c.text, c.words, c.dur)) continue;
        c.wt.forEach((w) => truth.push(t + w[0])); text.push(c.text); words.push(...c.words); t += c.dur;
      }
      const est = L.textTimes(text.join(' '), words, t);
      if (est) worst.push(Math.max(...est.map((w, i) => Math.abs(w.t0 - truth[i]))));
    }
    worst.sort((a, b) => a - b);
    const p95 = worst[Math.floor(0.95 * (worst.length - 1))];
    console.log('    Story word times from text: worst word per 35-s passage p95 ' + p95.toFixed(2) + ' s (' + worst.length + ' passages; margin ' + P.softMargin + ' s)');
    assert.ok(worst.length >= 100 && p95 <= P.softMargin, 'the margin covers the estimate in 95 % of passages: ' + p95);
    // 2. every story, several forms: Soft sounds keep the margin from every scored word; Full ones keep their slots
    let placed = 0, skipped = 0, slots = 0, fullOver = 0, fullN = 0;
    const X = M.idx();
    assert.ok(X.stories.length >= 5, 'stories: ' + X.stories.length);
    X.stories.forEach((st) => {
      for (let form = 0; form < 4; form++) {
        const pick = (mode) => {
          const run = L.probes.storyev.make(form, ES.core.rng('soft-story:' + st.id + ':' + form), { kinds: ['siren', 'horn', 'impact'], mode, heardStories: Object.fromEntries(X.stories.filter((x) => x.id !== st.id).map((x) => [x.id, 1])) });
          return run.next();
        };
        const t = pick('soft'), clip = t.audio.parts[0], cm = M.meta(clip.clip), tt = L.textTimes(cm.text, cm.words, M.dur(clip.clip, 35));
        assert.ok(tt, 'word times for ' + clip.clip);
        const sc = L.storyScored(st, cm.words), spans = sc.map((i) => [clip.at + tt[i].t0, clip.at + tt[i].t1]);
        assert.ok(sc.length >= 3, st.id + ': scored words ' + sc.length);
        t.audio.events.forEach((e) => {
          assert.ok(['siren', 'horn', 'impact'].includes(e.kind) && e.hard && e.dur === P.softDur[e.kind], JSON.stringify(e));
          spans.forEach((s) => assert.ok(e.at + e.dur + P.softMargin <= s[0] + 1e-6 || e.at - P.softMargin >= s[1] - 1e-6, st.id + ': ' + e.kind + '@' + e.at + ' near a scored word at ' + s.map((x) => x.toFixed(2))));
        });
        for (let i = 1; i < t.audio.events.length; i++) assert.ok(t.audio.events[i].at >= t.audio.events[i - 1].at + t.audio.events[i - 1].dur + P.softGap - 1e-6);
        placed += t.audio.events.length; skipped += t.meta.softSkipped;
        const f = pick('full');
        slots += f.audio.events.length;
        f.audio.events.forEach((e) => { fullN++; assert.ok(!e.hard, 'Full keeps its sounds as drawn'); if (spans.some((s) => e.at < s[1] && e.at + 2 > s[0])) fullOver++; });
        assert.ok(f.audio.events.length >= 3, 'Full: 3–4 sounds');
      }
    });
    console.log('    Story through surprises at Soft: ' + placed + ' sounds placed, ' + skipped + ' left out (Full: ' + slots + ' slots, ' + fullOver + ' of ' + fullN + ' near a scored word)');
    assert.ok(placed >= 1.5 * X.stories.length * 4, 'Soft still has sounds: ' + placed);
    assert.ok(fullOver > 0, 'Full placement unchanged: some of its sounds come near scored words');
  } }
];
