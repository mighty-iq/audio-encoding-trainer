// RV11-code H1 (fix round 3, brief docs/dev/briefs/fix3-core.md): a set never waits for a sound pack between trials.
// The shell's gate loads, before a set, the packs ES.engine.packsNeeded names for the set's exercise and phase (plus a
// fixed-item set's clipPacks, tested in game-fix3); incidental draws (babble, masker and bed clips, Far's room cue,
// Seek's crowd and preview) take only clips of loaded packs (ES.core.loader.present, looked up at draw time). Here a
// fake loader holds exactly the 'first' packs and the set's packsNeeded, and every clip of every trial, replay,
// listen-only item, tutorial trial and Seek Trace board must come from those packs, on the data as built.
// Run: node tests/unit/run.mjs engine-packs
import { loadEngine } from '../sim/load.mjs';
import { randomSetting } from '../sim/solver.mjs';

const T0 = Date.UTC(2026, 0, 5, 17), DAY = 86400000;
function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }

/** A loader that knows only `loaded` (what the gate brought in); counts the generators' questions. */
function fakeLoader(ES, loaded) {
  const st = { calls: 0 };
  ES.core = ES.core || {};
  ES.core.loader = { present(n) { st.calls++; return loaded.has(n); }, loaded: () => Array.from(loaded) };
  return st;
}
/** The clips a spec plays as the exercise's own material: target parts, the live scene's voices (Search), the measured
    room and the recorded beds. Everything else (babble, maskers, cues, crowds, previews) is incidental. */
function ownClips(spec) {
  const a = spec.audio || {}, out = [];
  (a.parts || []).forEach((p) => { if (p && p.clip && (p.role || 'target') === 'target') out.push(p.clip); });
  if (a.room && a.room.ir) [].concat(a.room.ir).forEach((id) => out.push(id));
  (a.beds || []).forEach((b) => { if (b && b.kind === 'ambience' && b.bed) out.push(b.bed); });
  if (a.live && !(spec.meta && spec.meta.board === 'trace')) {
    [a.live.target].concat(a.live.decoys || []).forEach((v) => { if (v && v.clip) out.push(v.clip); });
  }
  return out;
}
const answers = (spec) => spec.question.slots.map((s) => s.answer);

export const tests = [
  { name: 'clipsOf walks every place a spec names a clip; packsOf maps them to packs', fn(ES0, assert) {
    const ES = real() || ES0, P = ES.engine.packs, ids = Object.keys(ES.data.manifest.clips);
    assert.ok(ids.length >= 12, 'clips to use');
    const c = (i) => ids[i];
    const spec = {
      audio: { parts: [{ clip: c(0), role: 'target' }, { clip: c(1), role: 'masker' }, { role: 'cue' }], room: { ir: c(2) },
        beds: [{ kind: 'babble', clips: [c(3), c(4)] }, { kind: 'ambience', bed: c(5) }, { kind: 'seats', seats: [[c(6)], [c(7), c(3)]] }],
        live: { target: { clips: [c(8), c(9)] }, decoys: [{ clip: c(10) }, null], bed: { kind: 'seats', seats: [[c(11)]] } } },
      feedback: { replays: [{ audio: { parts: [{ clip: c(0) }], beds: [{ kind: 'ambience', bed: c(5) }] } }] },
      meta: { preview: c(1) }
    };
    const got = P.clipsOf(spec);
    assert.deepEqual(got.slice().sort(), ids.slice(0, 12).sort(), 'each clip once');
    assert.deepEqual(P.clipsOf(null), []);
    assert.deepEqual(P.clipsOf({ audio: { parts: 'x', beds: null, live: 3 } }), [], 'odd shapes are skipped, never thrown on');
    const want = Array.from(new Set(got.map((id) => ES.data.manifest.clips[id].pack).filter(Boolean))).sort();
    assert.deepEqual(P.packsOf([spec, null]), want);
    assert.deepEqual(P.packsOf(spec), want, 'one spec or a list');
  } },
  { name: 'packsNeeded: the TARGETS table joins the tagged packs from the second day only; the Lab keeps its own packs', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, P = ES.data.packs, T = E.packs.TARGETS;
    assert.ok(T.conversation.includes('beds'), "Conversation's party and café recordings");
    for (const ex of Object.keys(T)) {
      const all = E.packsNeeded([ex], { phase: null }), first = E.packsNeeded([ex], { phase: 'first' });
      T[ex].forEach((n) => { assert.ok(P[n], n + ' is a pack'); assert.ok(all.includes(n), ex + ' needs ' + n + ' from the second day'); });
      first.forEach((n) => assert.ok(P[n].stage === 'first' || (P[n].exercises || []).includes(ex), ex + ' on a first day: ' + n));
    }
    // a first-day Conversation reads its own packs only (those tagged with Conversation alone): on the web the 1.1 turns
    // and the 1.2 exchanges (conversation2, a web-only pack); in the single offline file, whose pack table leaves the
    // web-only packs out (tools/audio/single_subset.mjs; B-06, the lead's ruling of 2026-12-11), the 1.1 turns alone
    const own = Object.keys(P).filter((n) => (P[n].exercises || []).length && P[n].exercises.every((x) => x === 'conversation')).sort();
    assert.ok(own.includes('conversation') && (!P.conversation2 || own.includes('conversation2')), 'own packs: ' + own.join(','));
    assert.deepEqual(E.packsNeeded(['conversation'], { phase: 'first' }), own, 'a first-day Conversation reads its own packs only');
    const cut = {};
    Object.keys(P).filter((n) => P[n].single === false).forEach((n) => { cut[n] = P[n]; delete P[n]; });
    try { assert.deepEqual(E.packsNeeded(['conversation'], { phase: 'first' }), ['conversation'], 'the offline file: the 1.1 turns alone'); }
    finally { Object.assign(P, cut); }
    const lab = Object.keys(P).filter((n) => P[n].stage === 'lab').sort();
    assert.deepEqual(E.packsNeeded(['lab']), lab);
    assert.deepEqual(E.packsNeeded(['far', 'lab'], { phase: null }).filter((n) => P[n].stage === 'lab'), lab);
  } },
  { name: 'H1: every clip a set plays comes from a pack the gate loaded (flow, listen-only, make, exposure, tutorials, Trace)', fn(ES0, assert) {
    const ES = real(); if (!ES) return;
    const E = ES.engine, M = ES.data.manifest.clips, P = ES.data.packs;
    const first = Object.keys(P).filter((n) => P[n].stage === 'first');
    const cast = E.items.voices.cast(), counts = {};
    for (const ex of E.exercises) {
      for (const phase of ['first', 'all']) {
        const loaded = new Set(first.concat(E.packsNeeded([ex], { phase: phase === 'first' ? 'first' : null })));
        const st = fakeLoader(ES, loaded), bad = [], badOwn = [];
        let now = T0 + (phase === 'all' ? 9 * DAY : 0), n = 0;
        const lr = E.learner.create(phase === 'all' ? { n: 400, d0: new Date(T0).toDateString() } : null, () => now);
        lr.state.seed = 'h1:' + ex;
        E.learner = lr;
        const check = (spec, how) => {
          if (!spec) return;
          n++;
          E.packs.clipsOf(spec).forEach((id) => { const c = M[id]; if (c && !loaded.has(c.pack)) bad.push(how + ' ' + id + ' (' + c.pack + ')'); });
          ownClips(spec).forEach((id) => { const c = M[id]; if (c && !loaded.has(c.pack)) badOwn.push(how + ' ' + id + ' (' + c.pack + ')'); });
        };
        // 1. sets through flow (Edge and Variety), with their listen-only blocks
        for (const mode of ['edge', 'variety']) {
          const sc = E.flow.start(ex, { learner: lr, mode, seed: 'h1:' + ex + ':' + phase + ':' + mode, trials: 14, packs: phase });
          let spec;
          while ((spec = E.flow.next(sc))) {
            check(spec, 'flow');
            const ans = E.flow.answer(sc, spec, { picks: answers(spec) });
            now += 8000;
            if (ans.listen) { const blk = E.flow.listen(sc); if (blk) { (blk.items || []).forEach((it) => check(it, 'listen')); E.flow.heard(sc, blk, blk.n); } }
          }
          E.flow.end(sc);
        }
        // 2. random settings through make() and exposure(); 3. tutorial trials (the app learner's phase)
        for (let s = 0; s < 30; s++) {
          const rng = ES.core.rng('h1r:' + ex + ':' + phase + ':' + s), rs = randomSetting(ES, ex, rng.fork('set'));
          const ctx = { breadth: rs.breadth, headphones: rs.hp, playerSeed: 'h1' + (s % 5), learner: lr, packs: phase,
            met: ex === 'voices' ? cast.slice(0, 6 + (s % 20)) : undefined, task: ex === 'voices' ? ['who', 'find', 'meet'][s % 3] : undefined };
          const setting = { dials: rs.dials, focus: Object.keys(rs.dials)[0] };
          try { check(E.items[ex].make(rng.fork('make'), setting, ctx), 'make'); } catch (e) { bad.push('make threw: ' + e.message); }
          if (typeof E.items[ex].exposure === 'function' && s % 3 === 0) {
            let x = null;
            try { x = E.items[ex].exposure(rng.fork('exp'), setting, ctx); } catch (e) { x = null; }
            [].concat(x && x.items ? x.items : x || []).forEach((it) => it && it.audio && check(it, 'exposure'));
          }
          if (s % 10 === 0) {
            const dials = {};
            E.dials[ex].forEach((d) => { if (!d.requires) dials[d.id] = d.comfort; });
            try { check(E.items[ex].make(rng.fork('tut'), { dials, focus: null, anchor: true, warmup: true }, { tutorial: true, mode: 'tutorial', met: ex === 'voices' ? cast.slice(0, 6) : undefined }), 'tutorial'); } catch (e) { /* a tutorial setting a generator cannot make is the tutorial's own test */ }
          }
        }
        // 4. Seek Trace boards (the Seek view plays them inside a Seek set)
        if (ex === 'seek' && E.items.seek.trace) {
          const T = E.items.seek.trace;
          for (let s = 0; s < 12; s++) {
            const b = T.board(ES.core.rng('h1t:' + phase + ':' + s), T.fresh(), { practice: s % 4 === 0, seed: 'h1t' + s, learner: lr, packs: phase, breadth: 0.6 });
            if (b && b.live) check(T.spec(b), 'trace');
          }
        }
        counts[ex + ':' + phase] = n;
        // the exercise's own material is always the gate's to load
        assert.deepEqual(badOwn.slice(0, 5), [], ex + ' (' + phase + '): own material outside the packs loaded for it');
        assert.deepEqual(bad.slice(0, 5), [], ex + ' (' + phase + '): ' + bad.length + ' clips outside the packs loaded for it');
        if (phase === 'all') assert.ok(st.calls > 0, ex + ': its draws ask the loader which packs are in');
      }
    }
    delete ES.core.loader;
    Object.entries(counts).forEach(([k, v]) => assert.ok(v >= 30, k + ': trials checked ' + v));
  } }
];
