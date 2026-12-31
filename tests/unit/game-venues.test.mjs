// Game layer: the Night out map's logic (js/game/data.js, core.js, venues.js).
import { spawnGame, trainDial } from './game-env.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;
function crowdAt(ES, n, tmr, prop) { return trainDial(ES, 'crowd', 'tmr', { tmr, talkers: 0, similar: 0 }, Array(n).fill(prop)); }

export const tests = {
  'twelve venues on three lines, ids as the exercise modules use them'(ES, assert) {
    const ids = ES.game.data.ids;
    assert.deepEqual(ids.slice().sort(), ['bar', 'cafe', 'cathedral', 'club', 'concert', 'lecture', 'park', 'party', 'phone', 'restaurant', 'stadium', 'station']);
    assert.deepEqual(ES.game.data.LINES.map((l) => l.venues.length), [6, 5, 1]);
    ES.game.data.VENUES.forEach((v) => {
      if (v.opens) assert.ok(ES.game.data.venue(v.opens.from).line === v.line, v.id + ' opens from its own line');
    });
  },
  'every pin and threshold is a valid level of an existing dial'(ES, assert) {
    const E = ES.engine;
    ES.game.data.VENUES.forEach((v) => {
      [v.head].concat(v.also).forEach((c) => {
        const d = E.dialDef(c.ex, c.dial);
        assert.ok(d, v.id + ': dial ' + c.ex + '.' + c.dial);
        Object.keys(c.pin).forEach((k) => {
          const p = E.dialDef(c.ex, k);
          assert.ok(p, v.id + ': pin ' + c.ex + '.' + k);
          assert.ok(c.pin[k] >= p.min && c.pin[k] <= p.max, v.id + ': pin in range ' + k);
        });
      });
      if (v.opens) {
        const from = ES.game.data.venue(v.opens.from), d = E.dialDef(from.head.ex, from.head.dial);
        assert.ok(v.opens.at >= d.min && v.opens.at <= d.max, v.id + ': threshold in range');
      }
    });
  },
  'a fresh profile shows nothing invented: no earshot anywhere, three venues open'(ES, assert) {
    const st = ES.game.venues.state();
    st.forEach((s) => assert.equal(s.earshot.status, 'none', s.id));
    assert.deepEqual(st.filter((s) => s.open).map((s) => s.id).sort(), ['cafe', 'lecture', 'phone']);
    assert.equal(st.filter((s) => s.newly).length, 0);
    const nx = ES.game.venues.next();
    assert.ok(/Three venues are open/.test(nx.text));
    assert.equal(ES.game.venues.meaning(ES.game.data.venue('cafe').head, st[0].earshot).indexOf('Not measured yet'), 0);
  },
  async 'earshot appears in real units after trials and moves with ability'(ES0, assert, env) {
    // edges above 0 dB, inside the café's scale (its one other voice stops at 0 dB: next test)
    const ES = await spawnGame(env);
    crowdAt(ES, 30, 6, 0.75);
    const e1 = ES.game.venues.earshot('cafe');
    assert.equal(e1.status, 'in');
    assert.ok(/dB$/.test(e1.text) && /^[+−]?\d/.test(e1.text), e1.text);
    const ES2 = await spawnGame(env);
    crowdAt(ES2, 30, 6, 0.4);
    const e2 = ES2.game.venues.earshot('cafe');
    assert.ok(e2.status === 'below' || e1.x < e2.x, 'more right answers at +6 dB → a harder (lower) earshot: ' + e1.x + ' vs ' + e2.x);
  },
  async '1.1 (A1, R4): every Crowd venue\u2019s earshot stops at 0 dB, the top of what is played'(ES0, assert, env) {
    const ES = await spawnGame(env), V = ES.game.venues;
    crowdAt(ES, 40, 0, 1);
    trainDial(ES, 'crowd', 'tmr', { tmr: 0, talkers: 1, similar: 1 }, Array(10).fill(1));   // a strong player, heard at 0 dB
    for (const id of ['cafe', 'restaurant', 'bar', 'party', 'club', 'concert']) {
      const e = V.earshot(id), head = ES.game.data.venue(id).head;
      assert.ok(e.status === 'none' || e.status === 'below' || e.x >= 0, id + ' earshot below 0 dB: ' + JSON.stringify(e));
      if (e.status === 'beyond') {
        assert.equal(e.x, 0); assert.equal(e.text, '0 dB (top)');
        assert.ok(/hardest level here \(0 dB: a voice (about )?as loud as the others?\)/.test(V.meaning(head, e)), V.meaning(head, e));
      }
      if (e.status === 'in') {
        const m = V.meaning(head, e);
        assert.ok(head.pin.talkers === 0 ? /louder or quieter than the other|as loud as the other/.test(m) : /louder than the others|about as loud as the others/.test(m), id + ': ' + m);
      }
    }
    assert.equal(V.earshot('cafe').status, 'beyond', 'a strong player is at the café\u2019s top');
    const L = ES.engine.limits;
    for (const t of [0, 1, 2]) assert.equal(L.hardAt('crowd', 'tmr', { talkers: t }), 0, (t + 1) + ' other voice(s): 0 dB');
    assert.equal(V.plainLevel('crowd', 'tmr', 6, { talkers: 0 }), 'a voice 6 dB louder or quieter than the other');
    assert.equal(V.plainLevel('crowd', 'tmr', 0, { talkers: 0 }), 'a voice as loud as the other');
    assert.equal(V.plainLevel('crowd', 'tmr', 3, { talkers: 2 }), 'a voice about 3 dB louder than the others');
  },
  async '1.0.1: a player short of the floor sees their careful earshot; only a careful earshot at the floor reads "(top)"'(ES0, assert, env) {
    // the release check's case: the point estimate is past 0 dB but its careful side is not (1.0 showed +4 dB there);
    // 1.1: the estimates sweep a range, since the 1.1 model (B9 floor) reads the same estimate harder than 1.0
    const ES = await spawnGame(env), V = ES.game.venues, L = ES.engine.learner;
    trainDial(ES, 'crowd', 'tmr', { tmr: 0, talkers: 1, similar: 1 }, Array(6).fill(1));   // heard at the floor
    const set = (key, m, s) => { L.state.dials[key] = { m, s, n: 30, at: Date.now() }; };
    set('crowd.talkers', 1.5, 0.3); set('crowd.similar', 2.5, 0.3);
    const seen = { short: 0, top: 0 }, sweep = [];
    for (let m = 9; m >= -10; m -= 0.5) { sweep.push([m, 4]); sweep.push([m, 0.5]); }
    for (const [m, s] of sweep) {
      set('crowd.tmr', m, s); if (L.save) L.save();
      for (const id of ['cafe', 'restaurant']) {
        const e = V.earshot(id), past = e.u0 > 0;            // the point solution lies below 0 dB (u = −x)
        if (e.status === 'beyond') {
          seen.top++;
          assert.equal(e.text, '0 dB (top)');
          assert.ok(past, id + ' at the top only when the point solution is past the floor: ' + JSON.stringify(e));
        } else if (e.status === 'in') {
          assert.ok(e.x > 0 && !/top/.test(e.text), id + ' ' + JSON.stringify(e));
          if (past) seen.short++;                             // the careful 90 % side is still above the floor
        }
      }
    }
    assert.ok(seen.short >= 1, 'a careful earshot above the floor is shown as such: ' + JSON.stringify(seen));
    assert.ok(seen.top >= 1, 'a careful earshot at the floor reads "0 dB (top)": ' + JSON.stringify(seen));
  },
  async 'openings follow the rule, are stored, and are never undone'(ES0, assert, env) {
    const ES = await spawnGame(env);
    crowdAt(ES, 40, -3, 1);
    const cafe = ES.game.venues.earshot('cafe');
    assert.ok(cafe.x <= 0, 'café earshot reaches 0 dB: ' + cafe.text);
    const st = ES.game.venues.state(), rest = st.find((s) => s.id === 'restaurant');
    assert.ok(rest.open && rest.newly, 'restaurant opens');
    ES.game.core.update((r) => { r.venues.restaurant = { open: 123 }; });
    crowdAt(ES, 60, 9, 0);                                  // a terrible run afterwards
    const again = ES.game.venues.state().find((s) => s.id === 'restaurant');
    assert.ok(again.open && !again.newly && again.openedAt === 123, 'stays open');
  },
  async 'time away never shrinks an earshot (no day-drift on game screens)'(ES0, assert, env) {
    const ES = await spawnGame(env);
    crowdAt(ES, 30, 0, 1);
    const before = ES.game.venues.earshot('cafe').x;
    const rec = ES.engine.learner.state.dials['crowd.tmr'];
    rec.at -= 25 * DAY;
    assert.equal(ES.game.venues.earshot('cafe').x, before);
  },
  'descriptions and rules quote the dial definitions'(ES, assert) {
    const V = ES.game.venues, D = ES.game.data;
    assert.equal(V.describe(D.venue('lecture').head), '0.6 s of echo · speech 21 dB above the noise');
    assert.equal(V.describe(D.venue('cafe').head, { headphones: false }), '1 other voice · of the other sex');
    assert.equal(V.describe(D.venue('cafe').head, { headphones: true }), '1 other voice · of the other sex · 90° apart');
    assert.ok(/at the café reaches \+4 dB or better and the restaurant itself is within reach/.test(V.ruleText('restaurant')), V.ruleText('restaurant'));
    assert.ok(/at the lecture hall reaches 2 m or better/.test(V.ruleText('park')), V.ruleText('park'));
    assert.equal(V.ruleText('cafe'), 'Open from the start.');
  },
  'a venue plan pins the venue’s dials and targets its headline dial'(ES, assert) {
    const p = ES.game.venues.plan('bar');
    assert.equal(p.kind, 'venue');
    assert.equal(p.sets.length, 1);
    const s = p.sets[0];
    assert.equal(s.exId, 'crowd'); assert.equal(s.focus, 'tmr'); assert.equal(s.venue, 'bar');
    assert.deepEqual(s.pin, { talkers: 1, similar: 1 }, 'no spatial pin without headphones');
    assert.deepEqual(p.done, { name: 'venue', params: { id: 'bar', after: true } });
  },
  async 'a venue set runs through the engine with the venue’s pins held'(ES0, assert, env) {
    const ES = await spawnGame(env);
    crowdAt(ES, 20, 3, 1);
    const s = ES.game.venues.plan('restaurant').sets[0], E = ES.engine;
    assert.ok(E.controller.supports && E.controller.supports.pin, 'the engine honours pins');
    const sc = E.flow.start(s.exId, { mode: 'edge', seed: 'venue-test', headphones: false, kind: s.kind, pin: s.pin, focus: s.focus, trials: 8 });
    let spec, i = 0;
    while ((spec = E.flow.next(sc))) {
      assert.equal(spec.setting.dials.talkers, 0, 'talkers pinned');
      assert.ok(spec.setting.dials.similar <= 1, 'similarity pinned (or eased by the floor)');
      const picks = spec.question.slots.map((x) => (i % 3 ? x.answer : x.options.find((o) => o !== x.answer)));
      E.flow.answer(sc, spec, { picks }); i++;
    }
    assert.equal(i, 8);
  }
};
