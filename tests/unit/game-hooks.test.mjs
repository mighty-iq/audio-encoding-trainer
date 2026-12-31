// Game layer: Progress series from the log, the hooks that reach the Chimera invitation (milestone, venue best), and
// a scan of every player-facing string in js/game for streak, lives or absence wording (R5 §6; the owner's rules).
import fs from 'node:fs';
import path from 'node:path';
import { spawnGame, trainDial } from './game-env.mjs';
import { ROOT } from './game-load.mjs';
export { setup } from './game-env.mjs';

const DAY = 86400000;

export const tests = {
  'series: one point per session and dial, estimates only, oldest first'(ES, assert) {
    const t0 = Date.UTC(2026, 9, 1);
    const log = { sessions: [
      { id: 'b', start: t0 + DAY, end: t0 + DAY + 9e5, sets: [{ ex: 'crowd', end: { tmr: -2, talkers: 1.4 }, sd: { tmr: 1.1, talkers: 0.6 }, ctxKey: 'crowd' }] },
      { id: 'a', start: t0, end: t0 + 9e5, sets: [
        { ex: 'crowd', end: { tmr: 1 }, sd: { tmr: 2 }, ctxKey: 'crowd' },
        { ex: 'crowd', end: { tmr: 0 }, sd: { tmr: 1.5 }, ctxKey: 'crowd' },
        { ex: 'far', end: { dist: 3 }, kind: 'weekly' },
        { ex: 'far', end: { dist: 4 } }] },
      { id: 'd', start: t0 + 2 * DAY, end: t0 + 2 * DAY + 1, demo: true, sets: [{ ex: 'crowd', end: { tmr: -9 }, sd: { tmr: 1 } }] }] };
    const S = ES.game.milestones.series(log);
    assert.deepEqual(S.crowd.crowd.tmr.map((p) => p.y), [0, -2], 'last set of each session; demo sessions left out');
    assert.equal(S.crowd.crowd.tmr[0].s, 1.5);
    assert.equal(S.crowd.crowd.talkers.length, 1);
    assert.equal(S.far, undefined, 'weekly and fallback entries hold trial levels, not estimates');
    // C-15: a best needs answers behind it (marks.P.startN on the dial): two sets of a first evening make none
    const best = (n) => ES.game.milestones.bestOf('crowd', 'tmr', ES.game.milestones.series({ sessions: [1, 2, 3].map((i) => ({ id: 's' + i, start: t0 + i * DAY, end: t0 + i * DAY + 1,
      sets: [{ ex: 'crowd', n, foci: { tmr: n }, focus: 'tmr', end: { tmr: [-6, 2, 1][i - 1] }, sd: { tmr: 1 }, ctxKey: 'crowd' }] })) }).crowd.crowd.tmr);
    assert.equal(best(10), null, 'thirty answers: no best yet');
    assert.equal(ES.game.marks.P.startN, 50);
    assert.equal(best(20), 1, 'sixty answers on the third day: that one, not the reading after the first set');
    assert.equal(best(50), -6, 'fifty answers on the first day count');
    const sum = { sessions: [{ id: 'x', start: t0, end: t0 + 1, sets: [{ ex: 'far', end: { ex: 'far', dials: [{ id: 'dist', m: 4.2, s: 0.5, n: 9 }, { id: 'rt60', m: 3, s: 1, n: 0 }] } }] }] };
    assert.deepEqual(ES.game.milestones.series(sum).far.far, { dist: [{ t: t0 + 1, y: 4.2, s: 0.5, n: 9 }] }, 'summary-shaped entries too');
  },
  async 'set:done → one invitation at most, at a high point (1.3 K19); the game never raises pb for a venue (1.1 C3)'(ES0, assert, env) {
    const ES = await spawnGame(env), got = [], t0 = Date.now() - 20 * DAY;
    ['milestone', 'pb'].forEach((k) => ES.hooks.on(k, (p) => got.push([k, p])));
    // a 1.0 player: the measuring week is long over (migrate.js marks the start v1); R16 (second amendment): the rungs
    // the window of recent trials shows (three in four right at +2 dB) count
    ES.game.core.update((r) => { r.start = { crowd: { at: t0, day: '2026-01-01', v1: true, last: t0, done: t0 } }; r.venues.cafe = { open: 1, best: 9 }; });
    const three = (n) => Array.from({ length: n }, (_, i) => (i % 4 === 3 ? 0 : 1));
    trainDial(ES, 'crowd', 'tmr', { tmr: 2, talkers: 0, similar: 0 }, three(40));
    const entry = { ex: 'crowd', n: 20, correct: 15, pb: false, ctxKey: 'crowd', focus: 'tmr', foci: { tmr: 20 } };
    ES.game.record.settle({ set: Object.assign({}, entry), index: 0, session: 's', results: [], demo: false }, { plan: {}, now: Date.now() - DAY });
    assert.equal(got.length, 0, 'settle alone emits nothing');
    trainDial(ES, 'crowd', 'tmr', { tmr: 2, talkers: 0, similar: 0 }, three(48));   // a later pass rests on mostly new trials
    ES.game.record.onSet({ set: Object.assign({}, entry), index: 1, session: 's', results: [], demo: false });
    const inv = got.filter((g) => g[0] === 'milestone');
    assert.equal(inv.length, 1, JSON.stringify(got));
    // a rung with a name of its own (a fact), never a claim of growth, reaches the invitation
    assert.ok(/^New rung: Picking a voice out$/.test(inv[0][1].title) && !/grow|improv/i.test(inv[0][1].title + inv[0][1].text), JSON.stringify(inv[0][1]));
    assert.equal(got.filter((g) => g[0] === 'pb').length, 0, 'bests reach the invitation through the shell’s pb hook (entry.pb), never from the game');
  },
  'no streak, lives or absence-warning wording in any player-facing string'(ES, assert) {
    const dir = path.join(ROOT, 'js', 'game'), bad = /\bstreaks?\b|\blives\b|\blife left|you missed|don.t break|keep (it|your) going|lose your|come back or|days? in a row|chain/i;
    fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
      const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const strings = src.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g) || [];
      strings.forEach((s) => assert.ok(!bad.test(s), f + ': ' + s));
    });
  },
  'C31: the map says level, in decibels, metres or line quality'(ES, assert) {
    const src = fs.readFileSync(path.join(ROOT, 'js', 'game', 'screen-map.js'), 'utf8');
    assert.ok(src.includes('a level in decibels, metres or line quality, never a guess'));
    assert.ok(!src.includes('a number in decibels or metres'));
  },
  'every share text and the card footer name the Chimera link; texts carry no raw numbers from nowhere'(ES, assert) {
    const W = ES.game.weekly;
    for (let w = 1; w <= 52; w += 7) {
      const wk = '2027-W' + String(w).padStart(2, '0'), r = { weekly: {} };
      W.recordStop(r, wk, w % 4, '101010', 5);
      const t = W.shareText(W.result(wk, r));
      assert.ok(t.endsWith('Built by the Chimera community: https://discord.gg/chmr'), t);
    }
    const src = fs.readFileSync(path.join(ROOT, 'js', 'game', 'share.js'), 'utf8');
    assert.ok(src.includes("'Built by the Chimera community · discord.gg/chmr'"));
  }
};
