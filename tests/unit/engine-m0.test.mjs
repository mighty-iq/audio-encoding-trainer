// Earshot 1.0.1 (contract M0, docs/dev/CONTRACTS-v1.1.md §2): the engine and exercise-view side of M0.1 (delivered
// values everywhere; the one-voice 0 dB floor and its quieter-voice check are rewritten for 1.1's A1 and ruling R4), M0.2 (near-twin direction,
// meta.f0gap), M0.3 (claims the code keeps) and M0.5 (the with-words replay). Fixture and, when present, the data as
// built. Run: node tests/unit/run.mjs engine-m0
import { loadEngine, ENGINE_FILES } from '../sim/load.mjs';
import { randomSetting } from '../sim/solver.mjs';
import { quieterVoice, makeShortcutState, scoreSpec, summarise, binsOf } from '../sim/shortcuts.mjs';

const T0 = 1764000000000, DAY = 86400000;
const VIEWS = ['js/core/util.js', 'js/core/field.js', 'js/ex/strategies.js', 'js/ex/crowd.js', 'js/ex/far.js', 'js/ex/repair.js',
  'js/ex/strange.js', 'js/ex/echo.js', 'js/ex/voices.js'];
function load(real) { const ES = loadEngine({ realData: real, files: ENGINE_FILES.concat(VIEWS) }); return real && ES.data.__fixture ? null : ES; }
export function setup() { return load(false); }
function both(ES) { const R = load(true); return R ? [ES, R] : [ES]; }
const tag = (ES) => (ES.data.__fixture ? 'fixture' : 'real');

// masker voices of a Crowd spec, grouped as the solver groups them (voice, shift, place)
function maskerGroups(ES, spec) {
  const C = ES.data.manifest.clips, g = {};
  spec.audio.parts.filter((p) => p.role === 'masker').forEach((p) => { const k = C[p.clip].voice + '|' + JSON.stringify(p.fx || null) + '|' + p.az; (g[k] = g[k] || []).push(p); });
  return Object.values(g);
}
function crowd(ES, seed, dials, extra = {}) {
  return ES.engine.items.crowd.make(ES.core.rng(seed), { dials, focus: extra.focus || 'tmr' },
    { breadth: extra.breadth !== undefined ? extra.breadth : 0.3, playerSeed: extra.player || 'm0', learner: ES.engine.learner, headphones: !!extra.hp });
}
// a flat log of k sessions of one exercise (as in engine-items.test.mjs)
function flatLog(ex, k, dial) {
  const s = [];
  for (let i = 0; i < k; i++) s.push({ id: 's' + i, start: T0 + i * DAY, end: T0 + i * DAY + 900000, sets: [{ ex, n: 24, warmups: 2, idx: 0, end: { [dial]: 2 }, foci: { [dial]: 20 }, pb: false, focus: dial }] });
  return { sessions: s };
}

export const tests = [
  // 1.1 (PLAN-v1.1 A1, ruling R4, CONTRACTS-v1.1 §7) retires 1.0.1's one-voice floor rule: with one other voice the
  // dial is the size of the level difference and the louder voice is drawn per trial; for any number of other voices
  // the ratio stops at 0 dB (meta.limited keeps the plan), two or three others spread ±4 dB around it.
  { name: '1.1 Crowd levels (A1, R4): one other voice ±|ΔL| with the louder voice drawn per trial; never below 0 dB for any count; the bed under the quieter voice', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      let floored = 0, wide = 0, up = 0, down = 0;
      for (let s = 0; s < 600; s++) {
        const tmr = -15 + (s % 28), talkers = s % 3;
        const spec = crowd(ES, 'm01:' + s, { tmr, talkers, similar: s % 4 }, { breadth: (s % 5) / 4, player: 'p' + (s % 7) });
        const g = maskerGroups(ES, spec), d = spec.setting.dials, m = spec.meta;
        assert.ok(d.tmr >= 0, tag(ES) + ' delivered ' + d.tmr + ' dB');
        if (tmr < 0) { floored++; assert.equal(d.tmr, 0); assert.equal(m.limited && m.limited.tmr, tmr, 'meta.limited keeps the plan'); }
        if (g.length === 1) {
          const db = g[0][0].db;
          assert.ok(Math.abs(Math.abs(db) - d.tmr) < 1e-9, 'one other voice at ± the dial: ' + db + ' vs ' + d.tmr);
          assert.equal(m.levelSign, d.tmr > 0 ? (db < 0 ? 1 : -1) : 0, 'levelSign: +1 when the target is the louder');
          if (d.tmr > 0) { if (db < 0) up++; else down++; }
          assert.equal(m.levelRank, db > 1e-9 ? 2 : 1);
          assert.ok(Math.abs(spec.audio.beds[0].db - (Math.min(0, db) - 10)) < 1e-9, 'the bed sits 10 dB under the quieter voice');
        } else if (g.length >= 2) {
          wide++;
          g.forEach((a) => a.forEach((p) => assert.ok(Math.abs(p.db + d.tmr) <= 4 + 1e-9, 'other voices within ±4 dB of −tmr: ' + p.db + ' at ' + d.tmr)));
        }
      }
      assert.ok(floored > 30 && wide > 30, tag(ES) + ': floored ' + floored + ', wide ' + wide);
      assert.ok(up > 25 && down > 25 && Math.abs(up - down) <= 4 * Math.sqrt(up + down), tag(ES) + ' louder voice drawn per trial: target louder ' + up + ', quieter ' + down);
    }
  } },
  { name: 'M0.1 controller and path: no plan below 0 dB with one other voice, and p is the model’s p for the planned setting', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => T0), ck = 'crowd';
    // a strong player: with one other voice the edge would sit far below 0 dB
    lr.state.dials['crowd.tmr'] = { m: -12, s: 0.5, n: 60, at: T0 };
    lr.state.dials['crowd.talkers'] = { m: 0.2, s: 0.3, n: 60, at: T0 };
    lr.state.dials['crowd.similar'] = { m: 3, s: 0.3, n: 60, at: T0 };
    lr.state.cond['crowd:base'] = { n: 50, acc: 0.7, at: 0 };
    const act = lr.active('crowd', { ctxKey: ck }), zs = lr.zStar('crowd', ck);
    let one = 0, edgeTmr = 0;
    for (let i = 0; i < 300; i++) {
      const set = { __flow: true, i: 3 + (i % 9), sinceAnchor: i % 5, anchorGap: 4, misses: 0, kind: 'normal', hint: null, pin: null, focus: null, family: null };
      const dec = E.controller.next('crowd', { mode: 'edge', rng: ES.core.rng('m01c:' + i), learner: lr, set });
      if (Math.round(dec.dials.talkers) === 0) { one++; assert.ok(dec.dials.tmr >= 0, 'planned ' + dec.dials.tmr + ' dB with one other voice'); }
      if (dec.focus === 'tmr' && !dec.anchor && !dec.warmup) edgeTmr++;
      assert.ok(Math.abs(dec.p - E.controller.pAt(lr, 'crowd', ck, act, dec.dials, zs)) < 1e-9);
      // the learner's model at the planned setting, on the plan's calibrated scale (B-07)
      assert.ok(Math.abs(dec.p - E.controller.calibrate(lr, 'crowd', lr.predict('crowd', dec.dials, 0, { ctxKey: ck }), dec.dials)) < 1e-9, 'the plan names the delivered setting');
    }
    assert.ok(one > 50, 'one-voice plans: ' + one);
    // levelFor stops a dial at its delivery limit and calls it saturated
    const dl = { tmr: 6, talkers: 0, similar: 0 }, r = E.controller.levelFor(lr, 'crowd', ck, act, E.dialDef('crowd', 'tmr'), dl, E.model.target, ES.core.rng('lf'), zs);
    assert.equal(dl.tmr, 0); assert.ok(r.saturated && r.p > E.model.target);
    // Path: the one-voice ladders end at 0 dB and their plans are delivered values
    E.path.STAGES.crowd.filter((st) => st[2].talkers === 0).forEach((st) => assert.ok(Math.min(...st[4]) >= 0, st[1] + ': ' + st[4]));
    assert.equal(E.path.steps('crowd').length, 28, 'Path keeps its 1.0 step count (stored step indices stay valid)');
  } },
  { name: 'M0.1 flow: decision.p is the model’s p for what the generator delivered, and the learner learns from that', fn(ES, assert) {
    const E = ES.engine, lr = E.learner.create(null, () => T0), seen = [];
    lr.state.cond['crowd:base'] = { n: 50, acc: 0.7, at: 0 };
    const upd = lr.update; lr.update = (t, r) => { seen.push(JSON.parse(JSON.stringify(t.setting.dials))); return upd(t, r); };
    // a generator stand-in that always delivers one other voice at a planned −6 dB: the crowd generator floors it
    const synth = (ex, setting, ctx, sc) => E.items.crowd.make(sc.rng.fork('x' + sc.i), Object.assign({}, setting, { dials: Object.assign({}, setting.dials, { talkers: 0, tmr: -6 }) }), ctx);
    const sc = E.flow.start('crowd', { mode: 'edge', learner: lr, seed: 'm01flow', synth, trials: 8 });
    let spec, changed = 0;
    while ((spec = E.flow.next(sc))) {
      const d = spec.setting.dials, dec = spec.meta.decision;
      assert.equal(d.tmr, 0);
      const p = E.controller.calibrate(lr, 'crowd', lr.predict('crowd', d, 0, { ctxKey: spec.meta.ctxKey, focus: spec.setting.focus }), d);   // B-07: calibrated
      assert.ok(Math.abs(dec.p - Math.round(p * 1000) / 1000) < 1e-9, 'p ' + dec.p + ' vs ' + p);
      if (dec.planned !== undefined) changed++;
      E.flow.answer(sc, spec, { picks: spec.question.slots.map((s) => s.answer) });
    }
    assert.ok(changed >= 4, 'decisions whose delivered setting differed: ' + changed);
    assert.ok(seen.length === 8 && seen.every((d) => d.tmr === 0 && d.talkers === 0), JSON.stringify(seen.slice(0, 2)));
  } },
  { name: '1.1 quieter-voice responder (R4, R5): at the B9 floor (within + 0.05) in every bin of Crowd, though the target is often the quieter voice; a fixed quieter target would be caught', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const st = makeShortcutState(), ctl = makeShortcutState(), rr = ES.core.rng('qv');
      let quieterOne = 0, one = 0;
      for (let s = 0; s < 1200; s++) {
        const rng = ES.core.rng('qv:' + s), set = randomSetting(ES, 'crowd', rng.fork('set'));
        if (s % 2 === 0) { set.dials.talkers = 0; set.dials.tmr = -15 + (s % 28); }     // half ask for one voice at −15…+12 dB
        const spec = ES.engine.items.crowd.make(rng.fork('make'), { dials: set.dials, focus: 'tmr' }, { breadth: set.breadth, headphones: set.hp, playerSeed: 'q' + (s % 11), learner: ES.engine.learner });
        scoreSpec(ES, st, spec, binsOf(ES, spec), rr);
        const q = quieterVoice(ES, spec);
        if (q) {
          one++; if (q.quieter) quieterOne++;
          // negative control: the other voice always 6 dB above the target (the 1.0 pattern below 0 dB)
          const c = JSON.parse(JSON.stringify(spec));
          c.audio.parts.forEach((p) => { if (p.role === 'masker') p.db = 6; });
          scoreSpec(ES, ctl, c, binsOf(ES, c), rr);
        }
      }
      const sum = summarise(st).crowd, bins = Object.entries(sum).filter(([, B]) => B.dev.quiet);
      assert.ok(bins.length >= 8 && sum.all.dev.quiet.n > 400, tag(ES) + ' Crowd trials: ' + JSON.stringify(sum.all.dev.quiet));
      bins.forEach(([b, B]) => assert.ok(B.dev.quiet.excess <= 0.05, tag(ES) + ' ' + b + ': ' + JSON.stringify(B.dev.quiet)));
      assert.ok(one > 300 && quieterOne > 0.15 * one, tag(ES) + ' the target is the quieter of two voices in ' + quieterOne + ' of ' + one + ' one-voice trials');
      const c = summarise(ctl).crowd.all.dev.quiet;
      assert.ok(c.excess > 0.4 && summarise(ctl).crowd.all.flag.includes('quiet'), 'the responder catches a fixed quieter target: ' + JSON.stringify(c));
    }
  } },
  { name: 'M0.2 near-twin: direction drawn per trial (seeded), two twins go opposite ways, meta.f0gap from median F0 and the shift', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const n = { 0.94: 0, 1.06: 0 }, C = ES.data.manifest.clips;
      let pairs = 0;
      for (let s = 0; s < 400; s++) {
        const dials = { tmr: 3, talkers: s % 2, similar: 3 }, spec = crowd(ES, 'm02:' + s, dials, { breadth: 0.2 });
        const tv = C[spec.audio.parts.find((p) => p.role === 'target').clip].voice;
        const tw = maskerGroups(ES, spec).filter((g) => C[g[0].clip].voice === tv && g[0].fx).map((g) => g[0].fx[0].ratio);
        tw.forEach((r) => { assert.ok(r === 0.94 || r === 1.06, 'ratio ' + r); n[r]++; });
        if (tw.length === 2) { pairs++; assert.notEqual(tw[0], tw[1], 'two twins shifted the same way'); }
        if (maskerGroups(ES, spec).length === 1 && tw.length === 1) {
          assert.equal(spec.meta.f0gap, Math.round(-1200 * Math.log2(tw[0])) / 100, 'f0gap of a lone twin');
          assert.equal(spec.meta.maskers[0].f0gap, spec.meta.f0gap);
        }
        const again = crowd(ES, 'm02:' + s, dials, { breadth: 0.2 });
        assert.deepEqual(again.audio.parts.map((p) => p.fx || null), spec.audio.parts.map((p) => p.fx || null), 'same seed, same direction');
      }
      const tot = n[0.94] + n[1.06];
      assert.ok(tot > 150 && n[0.94] / tot > 0.35 && n[1.06] / tot > 0.35, tag(ES) + ' directions ' + JSON.stringify(n));
      assert.ok(pairs > 20, 'trials with two twins: ' + pairs);
      // every Crowd trial names its closest pitch gap (null only without another voice or an F0)
      for (let s = 0; s < 200; s++) {
        const spec = crowd(ES, 'm02b:' + s, { tmr: 2, talkers: s % 3, similar: s % 4 });
        if (maskerGroups(ES, spec).length) assert.ok(typeof spec.meta.f0gap === 'number', 'f0gap ' + spec.meta.f0gap);
      }
    }
  } },
  { name: 'M0.3 variety breaker: never at the widest variety, in Variety or Path mode, or where the rise adds nothing; text and apply() agree', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      // the variety breaker belongs to the 1.0 schedule; 1.1 widens variety by readiness (B2) and diagnoses stalls (B4)
      const E = ES.engine, P = E.plateau, need = P.DEFAULTS.window + P.DEFAULTS.persist - 1, sched = E.SCHEDULE;
      E.SCHEDULE = '1.0';
      try {
      const mk = (b) => { const lr = E.learner.create(null, () => T0); if (b !== undefined) lr.state.breadth.crowd = b; return lr; };
      const lr = mk(0.2), r = P.check('crowd', { learner: lr, log: flatLog('crowd', need, 'tmr'), mode: 'edge' });
      assert.equal(r.breaker.kind, 'variety');
      assert.ok(/^The next Crowd sets widen their variety from 20 % to 50 %: .*more voices/.test(r.breaker.text), r.breaker.text);
      P.apply('crowd', r, { learner: lr, log: flatLog('crowd', need, 'tmr') });
      assert.equal(lr.state.breadth.crowd, 0.5, 'apply() sets what the text says');
      for (const [b, mode] of [[1, 'edge'], [0.2, 'variety'], [0.2, 'path']]) {
        const x = P.check('crowd', { learner: mk(b), log: flatLog('crowd', need, 'tmr'), mode });
        assert.ok(x && x.breaker.kind !== 'variety', b + ' ' + mode + ': ' + (x && x.breaker.kind));
      }
      // what each exercise's generator says a rise adds, and the rises that add nothing
      assert.deepEqual(E.items.echo.variety(0.5, 0.8), [], 'Echo plays every voice at every variety: nothing to add above 0.4');
      const le = E.learner.create(null, () => T0); le.state.breadth.echo = 0.5;
      assert.equal(P.varietyGain('echo', le, 'edge'), null, 'Echo at 0.5: nothing to widen, so no variety breaker');
      assert.ok(P.varietyGain('echo', mk(), 'edge'), 'Echo at 0.2: the rise to 0.5 brings in more backgrounds');
      assert.ok(E.items.far.variety(0.2, 0.5).includes('rooms of other sizes'));
      assert.deepEqual(E.items.voices.variety(0.5, 0.8), []);
      for (const ex of E.exercises) assert.equal(typeof E.items[ex].variety, 'function', ex + ' describes its variety');
      } finally { E.SCHEDULE = sched; }
    }
  } },
  { name: 'M0.3 claims follow the build: cast size, clip length, Repair’s last-word gaps, the Voices bet', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const E = ES.engine, V = E.items.voices, real = tag(ES) === 'real';
      // 1.1 D5 rotates the cast (new voices keep coming once the known ones are familiar), so every cast voice can be met
      assert.equal(V.maxMet(), V.cast().length, 'every cast voice can be met (D5)');
      if (real) {
        assert.equal(V.lengthTop(), 0, 'no single-word clips in the 1.0 data');
        assert.equal(E.limits.hardAny('voices', 'length'), 0);
        assert.equal(E.deliver('voices', { cast: 2, similar: 0, snr: 12, length: 2 }).length, 0);
        // the texts follow the build: R14's crossed frames put some lost words before the end (hasLaterWords true)
        // (f84de0a: the card follows the pack phase, so a new player's first day of phrases says sentences come next)
        if (E.items.repair.hasLaterWords()) {
          const tr = ES.ex.repair.card.trains, sent = typeof ES.ex.repair.hasSentences === 'function' ? ES.ex.repair.hasSentences() : true;
          assert.ok(sent ? /before and after\.$/.test(tr) : /next day of training\.$/.test(tr), 'a build with later lost words: ' + tr);
        } else {
          const M = ES.ex.repair, all = JSON.stringify([M.tips, M.tutorial.steps, ES.ex.strategies.forEx('repair')]);
          assert.ok(!/after (a|the) gap|wait for the end|early or late/i.test(all), (all.match(/.{40}(after (a|the) gap|wait for the end).{20}/i) || [''])[0]);
          assert.equal(M.card.trains, 'Words vanish under bursts of noise. Rebuild them from what came before.', 'the card, as in the guide: the clue comes before');
        }
        const H = ES.ex.voices.helpData();
        assert.equal(H.dials.length, false, 'Help hides the clip-length dial without word clips');
        assert.ok(!/clips shorter/.test(JSON.stringify(ES.ex.voices.tutorial.steps)));
        const s = make(ES, 'voices', 'm03v', { cast: 2, similar: 0, snr: 30, length: 2 }, { task: 'who' });
        assert.equal(s.setting.dials.length, 0, 'the delivered clip length'); assert.deepEqual(s.meta.limited, { length: 2 });
      } else {
        assert.equal(V.lengthTop(), 2);
        assert.ok(E.items.repair.hasLaterWords() && /before and after\.$/.test(ES.ex.repair.card.trains), 'a build with later lost words: ' + ES.ex.repair.card.trains);
      }
      const bet = ES.ex.voices.bet + ' ' + ES.ex.voices.helpData().why;
      // 1.0.1's "up to six" ends with D5's rotation (exB words the bet; requests 2026-12-03): no promise of many at once
      assert.ok(!/meeting many new voices/.test(bet), bet);
    }
  } },
  { name: 'M0.5 every keyword trial replays its own sound with its words first, in the generator and after the views’ prepare', fn(ES0, assert) {
    for (const ES of both(ES0)) {
      const E = ES.engine, cast = E.items.voices.cast();
      for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices']) {
        for (let s = 0; s < 60; s++) {
          const rng = ES.core.rng('m05:' + ex + ':' + s), st = randomSetting(ES, ex, rng.fork('set'));
          const task = ex === 'voices' ? ['who', 'find'][s % 2] : undefined;
          const t = E.items[ex].make(rng.fork('make'), { dials: st.dials, focus: Object.keys(st.dials)[0] }, { breadth: st.breadth, headphones: st.hp, playerSeed: 'u', met: cast.slice(0, 8), task });
          const r0 = t.feedback.replays[0];
          assert.ok(r0 && r0.label === 'Again, with the words' && r0.showText === true && r0.audio === t.audio, ex + ' generator: ' + JSON.stringify(r0 && r0.label));
          assert.ok(t.feedback.text && t.feedback.text.length > 3, ex + ' words');
          const v = ES.ex[ex].prepare(JSON.parse(JSON.stringify(t))), w = v.feedback.replays[0];
          assert.ok(w.label === 'Again, with the words' && w.showText === true && w.audio === v.audio, ex + ' view: ' + w.label);
          assert.ok(v.feedback.replays.slice(1).every((x) => x.audio !== v.audio && !x.showText), ex + ': no second replay of the same sound');
          const miss = E.score(v, { picks: v.question.slots.map((sl) => sl.options.find((o) => String(o) !== String(sl.answer))) });
          if (!miss.correct) { const rv = ES.ex[ex].review(v, miss); assert.ok(rv.auto.includes(0), ex + ' review auto ' + JSON.stringify(rv.auto)); }
        }
      }
    }
  } }
];
function make(ES, ex, seed, dials, ctx) {
  return ES.engine.items[ex].make(ES.core.rng(seed), { dials, focus: Object.keys(dials)[0] }, Object.assign({ breadth: 0.3, playerSeed: 'u', met: ES.engine.items.voices.cast().slice(0, 6) }, ctx));
}
