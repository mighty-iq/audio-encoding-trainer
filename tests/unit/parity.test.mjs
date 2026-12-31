// 1.2 parity rule (docs/dev/DECISIONS.md 2026-12-11 01:06 UTC; brief docs/dev/briefs/v1.2/parity12.md; backlog B-06).
// The single offline file leaves out the packs data/packs.js marks `single: false`, and its data scripts are cut to
// match as the file is built (tools/audio/single_subset.mjs singleCut(root).transform). What must mean the same between
// players or builds draws only from packs every build carries, so it comes out the same in both. This test loads the
// app twice in Node, as the Pages build (data as published) and as the offline file (the same data through the cut),
// and checks that these are deep-equal: the weekly plans with their trial specs (the code the app runs:
// ES.game.weekly.plan), the daily minutes, every yardstick tier of every exercise, held-out picks for 50 player seeds,
// the Lab's places and probe forms, a season's places, and Wild Night's codes. Then the same on synthetic web-only
// packs (recorded beds, measured rooms, Conversation exchanges, Lab sentences; data/heldout.js absent, so the engine's
// fallback table runs), and negative controls that show the comparison fails when the code ignores `single`.
// Run: node tests/unit/run.mjs parity
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { ROOT, makeWindow } from './run.mjs';
import { GAME_DOM } from './game-load.mjs';
import { LAB_PURE } from './lab-scripts.mjs';

const { scriptList } = await import(pathToFileURL(path.join(ROOT, 'tools', 'build-index.mjs')).href);
const { singleCut } = await import(pathToFileURL(path.join(ROOT, 'tools', 'audio', 'single_subset.mjs')).href);

const CORE = ['js/core/ns.js', 'js/core/util.js', 'js/core/rng.js', 'js/core/store-schema.js', 'js/core/store-merge.js', 'js/core/store.js', 'js/core/clock.js', 'js/core/router.js'];
const SEEDS = Array.from({ length: 50 }, (_, i) => 'parity-seed-' + i);
// What is compared (the Lab's runs are most of the cost: every probe on two alternate forms; a second player only where
// the player's seed changes a form: held-out kinds, places, story order)
const FULL = {
  weeks: ['2026-W50', '2026-W51', '2026-W52', '2027-W01', '2027-W02', '2027-W03'],
  days: Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 11, 10 + i)).toISOString().slice(0, 10)),
  players: ['parity-a', 'parity-b'],                            // learner seeds (yardstick trials are seeded by them)
  seeds: SEEDS, lab: [['parity-lab-a', null, [0, 1]], ['parity-lab-b', ['through', 'newplace', 'storyev', 'story'], [0, 1]]], seasons: SEEDS.slice(0, 12)
};
const SMALL = { weeks: FULL.weeks.slice(0, 4), days: FULL.days.slice(0, 8), players: ['parity-a'], seeds: SEEDS, lab: [['parity-lab-a', null, [0]]], seasons: SEEDS.slice(0, 12) };

/** The app's DOM-free scripts in index.html order: core, data, engine, the Lab's pure files, the game's pure files. */
function appScripts() {
  const all = scriptList();
  return CORE.concat(all.filter((f) => f.startsWith('data/')), all.filter((f) => f.startsWith('js/engine/')), LAB_PURE,
    all.filter((f) => f.startsWith('js/game/') && !GAME_DOM.has(f)));
}
/** A window of the app: o.cut (the offline file: its data scripts through cut.transform), o.src {path: code} (synthetic
    data), o.skip [paths] (data/heldout.js absent: the engine's fallback table). */
async function load(o = {}) {
  const win = makeWindow({});
  for (const rel of appScripts()) {
    if (o.skip && o.skip.includes(rel)) continue;
    let code = o.src && o.src[rel] !== undefined ? o.src[rel] : fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (o.cut) code = o.cut.transform(rel, code);
    vm.runInContext(code, win, { filename: rel });
  }
  await win.ES.core.store.init();
  return win.ES;
}

// ---- generated data scripts (line 1 a comment; then `… ES.data.<key> = <json>;`)
function parseData(code) {
  const lines = code.split('\n'), i = lines.findIndex((l) => /ES\.data\.[A-Za-z0-9_]+ = [{[]/.test(l));
  const m = lines[i].match(/^(.*?ES\.data\.[A-Za-z0-9_]+ = )([\s\S]*);\s*$/);
  return { lines, i, prefix: m[1], obj: JSON.parse(m[2]) };
}
function writeData(d) { const lines = d.lines.slice(); lines[d.i] = d.prefix + JSON.stringify(d.obj) + ';'; return lines.join('\n'); }
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Synthetic web-only packs on the published data: the station and hall recordings (Far's large rooms and halls play
    them), every second measured room, every third Conversation exchange and every second weekly Two-voices sentence of
    the Lab move to packs beds-web, rooms-web, conv-web and probe-web, marked `single: false` (marked = false: the same
    packs without the mark, as code blind to `single` sees them). */
function synthData(marked) {
  const P = parseData(read('data/packs.js')), M = parseData(read('data/manifest.js')), V = parseData(read('data/vocab.js'));
  const clips = M.obj.clips, packs = P.obj, moved = {}, from = {};
  const every = (p) => !(packs[p] && packs[p].single === false), later = (p) => every(p) && !(packs[p] && packs[p].stage === 'first');
  const move = (id, to) => { const c = clips[id]; if (!c) return; (from[to] = from[to] || {})[c.pack] = 1; c.pack = to; moved[to] = (moved[to] || 0) + 1; };
  Object.keys(clips).forEach((id) => { const c = clips[id]; if (c.kind === 'bed' && c.set === 'train' && later(c.pack) && (c.bed === 'station' || c.bed === 'hall')) move(id, 'beds-web'); });
  const isRoom = (c) => c.kind === 'rir' && c.set === 'train' && c.room && later(c.pack);
  const rooms = [...new Set(Object.values(clips).filter(isRoom).map((c) => c.room.name))].sort();
  Object.keys(clips).forEach((id) => { const c = clips[id]; if (isRoom(c) && rooms.indexOf(c.room.name) % 2 === 1) move(id, 'rooms-web'); });
  (V.obj.conversations || []).forEach((cv, i) => { if (i % 3 === 0) (cv.turns || []).forEach((t) => move(t.clip, 'conv-web')); });
  (V.obj.twovoicesWeekly || []).forEach((s, i) => { if (i % 2 === 1) move(s.id, 'probe-web'); });
  // each synthetic pack is tagged with the exercises and stage of the packs its clips came from
  Object.keys(moved).forEach((n) => {
    const src = Object.keys(from[n]).map((p) => packs[p] || {}), ex = [...new Set([].concat(...src.map((p) => p.exercises || [])))];
    packs[n] = { bytes: 0, file: 'audio/pack-' + n + '.js', fileBytes: 0, clips: moved[n], exercises: ex, stage: src.every((p) => p.stage === 'lab') ? 'lab' : 'later', single: !marked };
  });
  return { src: { 'data/packs.js': writeData(P), 'data/manifest.js': writeData(M) }, moved };
}
/** singleCut over synthetic data: it reads data/packs.js and data/manifest.js from a root, so they go to a temporary one. */
function cutOf(src) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'earshot-parity-'));
  try {
    fs.mkdirSync(path.join(dir, 'data'));
    ['data/packs.js', 'data/manifest.js'].forEach((rel) => fs.writeFileSync(path.join(dir, rel), src[rel]));
    return singleCut(dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---- what is compared
const J = (x) => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
function planData(p) {
  if (!p) return null;
  return { phase: p.phase, packs: p.packs, sets: p.sets.map((s) => ({ exId: s.exId, trials: s.trials, kind: s.kind, venue: s.venue || null, packs: s.packs, clipPacks: s.clipPacks,
    specs: Array.from({ length: s.trials | 0 }, (_, i) => s.make(i)) })) };
}
function tryJ(fn) { try { return J(fn()); } catch (e) { return { error: String((e && e.message) || e) }; } }
/** A deterministic player: right on two trials in three. */
function respond(t, n) {
  const ok = n % 3 !== 0, ui = t.ui || {};
  if (ui.kind === 'typed') return { text: ok ? (t.meta && t.meta.text) || (t.answer || []).join(' ') : '' };
  if (ui.kind === 'matrix') return { picks: (t.answer || []).map((w, i) => (ok || !ui.columns ? w : ui.columns[i + (ui.columns.length - t.answer.length)].options[0])) };
  if (ui.kind === 'keypad') return { digits: ok ? (t.answer || []).slice() : ['0', '0', '0'] };
  if (ui.kind === 'choice') return { pick: ok ? t.answer : (ui.options || [])[0] };
  if (ui.kind === 'story') return { answers: (t.answer || []).map((a, j) => (j < 3 ? a : 'x')), effort: 4 };
  return {};
}
function drive(ES, id, form, opts, seed) {
  return tryJ(() => {
    const run = ES.lab.probes[id].make(form, ES.core.rng('parity:' + seed + ':' + id + ':' + form), opts), trials = [];
    let t, n = 0;
    while ((t = run.next())) { trials.push(J(t)); run.record(t, respond(t, n++)); if (n > 300) throw new Error('runaway ' + id); }
    return { trials, fin: run.finish() };
  });
}
function labOpts(L, id, seed) {
  const o = { playerSeed: seed };
  if (id === 'through') o.heldKinds = L.throughKinds(seed);
  if (id === 'newplace') { o.place = L.places(seed)[0] || null; o.matrixEst = -4; }
  if (id === 'storyev') o.kinds = L.storyKinds(seed);
  return o;
}
/** Every output the parity rule covers, over the weeks, days, players and seeds of cfg (FULL or SMALL); parts: which
    to make (default all). */
function outputs(ES, cfg, parts) {
  const G = ES.game, L = ES.lab, E = ES.engine, want = (k) => !parts || parts.includes(k), out = {};
  if (want('weekly')) { out.weekly = {}; cfg.weeks.forEach((wk) => { G.weekly._clear(); out.weekly[wk] = tryJ(() => planData(G.weekly.plan(wk, { all: true }))); }); }
  if (want('daily')) { out.daily = {}; cfg.days.forEach((d) => { out.daily[d] = tryJ(() => planData(G.daily.plan(d))); }); }
  if (want('yard')) {
    out.yard = {};
    cfg.players.forEach((p) => {
      E.learner.state.seed = p;
      Object.keys(G.yardstick.TIERS).filter((ex) => !cfg.yardEx || cfg.yardEx.includes(ex)).forEach((ex) => G.yardstick.TIERS[ex].forEach((_, t) => {
        out.yard[p + ':' + ex + ':' + t] = tryJ(() => planData(G.yardstick.plan(ex, { rec: { yard: { [ex]: { tier: t, runs: [] } } } })));
      }));
    });
  }
  if (want('wild')) { out.wild = {}; cfg.weeks.forEach((wk) => { out.wild[wk] = tryJ(() => G.wild.code(E.wild.plan(wk, E.learner))); }); }
  if (want('heldout')) { out.heldout = {}; cfg.seeds.forEach((s) => { out.heldout[s] = tryJ(() => E.heldout.forSeed(s)); }); }
  if (want('places')) { out.places = {}; cfg.seeds.forEach((s) => { out.places[s] = tryJ(() => L.places(s)); }); }
  if (want('lab')) {
    out.lab = {};
    const all = (L.probeOrder || Object.keys(L.probes)).filter((id) => id !== 'diary' && L.probes[id]);
    cfg.lab.forEach(([seed, ids, forms]) => (ids || all).forEach((id) => forms.forEach((f) => { out.lab[seed + ':' + id + ':' + f] = drive(ES, id, f, labOpts(L, id, seed), seed); })));
  }
  if (want('season')) {
    out.season = {};
    cfg.seasons.forEach((seed) => {
      G.core.setLearner({ state: { seed } });
      for (let i = 1; i <= 3; i++) out.season[seed + ':' + i] = tryJ(() => { const p = G.season.pool({}, Date.UTC(2027, 0, 4), i); return p && { featured: p.featured, places: p.places }; });
    });
    G.core.setLearner(null);
  }
  return out;
}
/** Paths where a and b differ (at most `max`). */
function diffs(a, b, p = '', out = [], max = 12) {
  if (out.length >= max || a === b) return out;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) {
    out.push(p + ': ' + String(JSON.stringify(a)).slice(0, 90) + ' ≠ ' + String(JSON.stringify(b)).slice(0, 90));
    return out;
  }
  new Set(Object.keys(a).concat(Object.keys(b))).forEach((k) => diffs(a[k], b[k], p + '.' + k, out, max));
  return out;
}
/** Keys of a part whose outputs differ. */
function differing(A, B) { return Object.keys(A).filter((k) => diffs(A[k], B[k]).length); }
function same(assert, A, B, part, label) {
  const keys = differing(A[part], B[part]);
  if (keys.length) assert.fail(label + ' · ' + part + ': ' + keys.length + ' of ' + Object.keys(A[part]).length + ' differ between the web build and the offline file, e.g. ' +
    keys[0] + '\n  ' + diffs(A[part][keys[0]], B[part][keys[0]], keys[0]).join('\n  '));
}
/** Every clip id a value names (deep). */
function clipIds(x, man, out = new Set()) {
  if (typeof x === 'string') { if (Object.prototype.hasOwnProperty.call(man, x)) out.add(x); return out; }
  if (Array.isArray(x)) { x.forEach((y) => clipIds(y, man, out)); return out; }
  if (x && typeof x === 'object') Object.values(x).forEach((y) => clipIds(y, man, out));
  return out;
}

// ---- the builds (loaded once per test file; the synthetic ones on first use)
const BUILDS = {};
async function published() {
  if (!BUILDS.pub) {
    const cut = singleCut(ROOT), web = await load(), single = await load({ cut });
    BUILDS.pub = { cut, web, single, A: outputs(web, FULL), B: outputs(single, FULL) };
  }
  return BUILDS.pub;
}
async function synthetic() {
  if (!BUILDS.syn) {
    const d = synthData(true), cut = cutOf(d.src), skip = ['data/heldout.js'];
    const web = await load({ src: d.src, skip }), single = await load({ src: d.src, cut, skip });
    BUILDS.syn = { d, cut, web, single, skip, A: outputs(web, SMALL), B: outputs(single, SMALL) };
  }
  return BUILDS.syn;
}
export async function setup() { return null; }
// identity13.test.mjs (1.3) compares the same outputs with those of 1.2.1
export { load, outputs, FULL };

export const tests = {
  async 'published data: the offline file is the cut of the web build (left-out packs gone from its packs, manifest and exchanges)'(ES0, assert) {
    const { cut, web, single } = await published();
    const marked = Object.keys(web.data.packs).filter((n) => web.data.packs[n].single === false).sort();
    assert.deepEqual(cut.leftOut.slice().sort(), marked, 'the cut leaves out exactly the packs marked single: false');
    marked.forEach((n) => assert.ok(!single.data.packs[n], n + ' is not in the offline pack table'));
    Object.values(single.data.manifest.clips).forEach((c) => assert.ok(!marked.includes(c.pack), 'an offline clip of a left-out pack: ' + c.pack));
    assert.equal(single.data.manifest.version, web.data.manifest.version, 'one data build: weekly and daily identities match');
    if (marked.length) assert.ok(Object.keys(single.data.manifest.clips).length < Object.keys(web.data.manifest.clips).length);
    // held-out picks are positions in data/heldout.js's groups (heldout.forSeed), so the cut must leave the file as it is
    // (the lead's note of 2026-12-11 01:06 UTC: groups come only from packs every build carries, tools/audio/heldout.py)
    const ho = read('data/heldout.js');
    assert.ok(cut.transform('data/heldout.js', ho) === ho, 'the cut changes data/heldout.js, so held-out picks shift in the offline file: tools/audio/single_subset.mjs must leave it as it is');
    const held = parseData(ho).obj, man = web.data.manifest.clips, inWebOnly = [];
    ['beds', 'rooms', 'maskerKinds'].forEach((dim) => ((held[dim] && held[dim].groups) || []).forEach((g) => { if (g.items.some((id) => man[id] && marked.includes(man[id].pack))) inWebOnly.push(g.id); }));
    if (inWebOnly.length) console.log('    note: data/heldout.js has ' + inWebOnly.length + ' groups in packs the offline file leaves out (' + inWebOnly.join(', ') + '): picks stay the same in both builds, the Lab skips those places');
  },
  async 'published data: the weekly, the daily minute and every yardstick tier come out identical in both builds'(ES0, assert) {
    const { A, B, web, single } = await published();
    ['weekly', 'daily', 'yard', 'wild'].forEach((part) => same(assert, A, B, part, 'published'));
    // not an empty comparison: every week, day and tier made its trials
    Object.entries(A.weekly).forEach(([k, p]) => assert.ok(p && !p.error && p.sets.length === 4 && p.sets.every((s) => s.specs.length === s.trials && s.trials > 0), 'weekly ' + k + ': ' + JSON.stringify(p && p.error)));
    Object.entries(A.daily).forEach(([k, p]) => assert.ok(p && !p.error && p.sets[0].specs.length >= 7, 'daily ' + k));
    Object.entries(A.yard).forEach(([k, p]) => assert.ok(p && !p.error && p.sets[0].specs.length > 0, 'yardstick ' + k + ': ' + JSON.stringify(p && p.error)));
    // and on the web nothing of a fixed set names or plays a pack the offline file leaves out
    const off = Object.keys(web.data.packs).filter((n) => web.data.packs[n].single === false), man1 = single.data.manifest.clips;
    [].concat(Object.values(A.weekly), Object.values(A.daily), Object.values(A.yard)).forEach((p) => {
      p.packs.concat(...p.sets.map((s) => s.clipPacks)).forEach((n) => assert.ok(!off.includes(n), 'a fixed plan names ' + n));
      p.sets.forEach((s) => s.specs.forEach((t) => clipIds([t.audio, t.feedback], web.data.manifest.clips).forEach((id) => assert.ok(man1[id], t.id + ' plays ' + id + ', not in the offline file'))));
    });
    const K = web.game.core;
    Object.keys(web.game.yardstick.TIERS).concat(['seek', 'voices']).forEach((ex) => K.fixedPacks(ex).forEach((n) => assert.ok(!off.includes(n), 'fixedPacks(' + ex + ') holds ' + n)));
  },
  async 'published data: held-out picks for 50 player seeds, the Lab\'s places and probe forms, and a season\'s places are identical'(ES0, assert) {
    const { A, B } = await published();
    ['heldout', 'places', 'lab', 'season'].forEach((part) => same(assert, A, B, part, 'published'));
    const labRuns = Object.values(A.lab).filter((r) => !r.error);
    assert.ok(labRuns.length >= 20 && labRuns.every((r) => r.trials.length > 0), 'Lab forms ran: ' + labRuns.length);
    assert.ok(Object.values(A.season).every((p) => p && p.featured.length && p.places.length), 'season pools drawn');
  },
  async 'published data: the engine\'s fallback table (data/heldout.js absent) holds the groups tools/audio/heldout.py publishes'(ES0, assert) {
    const { web } = await published();
    const H = web.engine.heldout, D = web.data, pub = D.heldout, man = D.manifest.clips, off = (id) => man[id] && !web.game.core.everyBuild(man[id].pack);
    if (!pub) return;
    const stale = ['beds', 'rooms', 'maskerKinds'].some((dim) => ((pub[dim] && pub[dim].groups) || []).some((g) => g.items.some(off)));
    if (stale) { console.log('    note: data/heldout.js predates the parity rule (groups in web-only packs): fallback comparison skipped'); return; }
    let fb;
    try { delete D.heldout; fb = J(H.table()); } finally { D.heldout = pub; }
    assert.ok(fb.fallback);
    ['beds', 'rooms', 'maskerKinds'].forEach((dim) => {
      const ids = (t) => ((t[dim] && t[dim].groups) || []).map((g) => g.id + ':' + g.items.join('|'));
      assert.deepEqual(ids(fb), ids(pub), dim + ': the fallback holds the published groups');
      assert.equal(fb[dim].pick, pub[dim].pick, dim + ': pick');
    });
    assert.ok(!H.table().fallback, 'data/heldout.js is in force again');
  },
  async 'synthetic web-only packs (beds, rooms, Conversation exchanges, Lab sentences; fallback held-out table): all identical'(ES0, assert) {
    const { A, B, d, web } = await synthetic();
    ['beds-web', 'rooms-web', 'conv-web', 'probe-web'].forEach((n) => assert.ok(d.moved[n] > 0, 'synthetic ' + n + ': ' + d.moved[n] + ' clips'));
    assert.ok(web.engine.heldout.forSeed('x').fallback, 'data/heldout.js absent: the engine\'s fallback table runs');
    ['weekly', 'daily', 'yard', 'wild', 'heldout', 'places', 'lab', 'season'].forEach((part) => same(assert, A, B, part, 'synthetic'));
    assert.ok(Object.keys(A.yard).some((k) => k.includes(':conversation:') && !A.yard[k].error), 'Conversation yardsticks compared');
    assert.ok(Object.values(A.heldout).some((h) => h.groups.rooms.length && h.groups.beds.length), 'the fallback table holds beds and rooms out');
  },
  async 'parts: Conversation\'s pool under a pack test is the offline file\'s pool (its own classes and R13 solve); without a test, or when it refuses nothing or everything, the full pool'(ES0, assert) {
    const { web, single } = await synthetic();
    const Pw = web.engine.items.convPick, Ps = single.engine.items.convPick, full = Pw.content(), ok = web.engine.items.data.packTest();
    assert.ok(full.packs.includes('conv-web'), 'k.packs names the turn packs: ' + full.packs.join(','));
    assert.equal(Pw.content(() => true), full, 'a test that refuses nothing: the full content');
    assert.equal(Pw.content(() => false), full, 'a test that refuses every turn pack: the full content (the audio waits for the pack)');
    assert.equal(Pw.content(ok), full, 'no scope and every pack in (Node: no loader): the full content');
    const scoped = web.engine.items.data.fromPacks(web.game.core.fixedPacks('conversation'), () => Pw.content(web.engine.items.data.packTest()));
    const off = Ps.content(), ids = (k) => Object.keys(k.byClass).sort().map((c) => c + ':' + k.byClass[c].map((e) => e.id).join(','));
    assert.ok(scoped !== full && scoped.list.length < full.list.length, 'the scope leaves out the exchanges with a conv-web turn');
    assert.deepEqual(ids(scoped), ids(off), 'the same exchanges by class as the offline file, in the same order');
    assert.deepEqual(J(scoped.fit), J(off.fit), 'the same R13 solve per class');
    assert.deepEqual(scoped.list.map((e) => e.qs.map((q) => q.vx)), off.list.map((e) => e.qs.map((q) => q.vx)), 'the same version distributions');
    assert.ok(full.list.every((e) => e.qs.every((q) => Array.isArray(q.vx))), 'the full content keeps its own solve');
    assert.equal(web.engine.items.conversation.ready(), true);
  },
  async 'parts: game core everyBuild, fixedPacks and withPacks leave out packs marked single: false; the season pool, the held-out fallback and the Lab materials skip their clips'(ES0, assert) {
    const { web, d } = await synthetic();
    const K = web.game.core, P = web.data.packs;
    ['beds-web', 'rooms-web', 'conv-web', 'probe-web', 'music', 'scenes'].filter((n) => P[n]).forEach((n) => assert.equal(K.everyBuild(n), false, n));
    ['beds', 'rooms', 'conversation', 'babble', 'no-such-pack'].forEach((n) => assert.equal(K.everyBuild(n), true, n));
    assert.ok(web.engine.packsNeeded(['far'], { phase: null }).includes('rooms-web'), 'packsNeeded still names a web-only pack (normal sets load it)');
    assert.ok(!K.fixedPacks('far').includes('rooms-web') && !K.fixedPacks('far').includes('beds-web') && K.fixedPacks('far').includes('rooms'));
    const wp = K.withPacks({ sets: [{ exId: 'conversation', trials: 0 }] });
    assert.ok(!wp.packs.includes('conv-web') && wp.packs.includes('conversation'), 'plan.packs: ' + wp.packs.join(','));
    // a set without fixed trials (Wild Night's stops) names no clipPacks, so the shell's gate loads its exercise's packs
    const night = web.game.wild.plan('2026-W50', { rec: { weeks: {} } });
    assert.ok(night && night.sets.length && night.sets.every((s) => s.packs === 'all' && !('clipPacks' in s)), 'Wild Night sets: ' + JSON.stringify(night && night.sets.map((s) => s.clipPacks)));
    const fx = web.game.daily.plan('2026-12-11');
    assert.ok(fx.sets.every((s) => Array.isArray(s.clipPacks) && s.clipPacks.length), 'a fixed set keeps its clipPacks');
    // held-out fallback: no group holds a clip of a web-only pack, and the station and hall scenes are not groups
    const T = web.engine.heldout.table(), man = web.data.manifest.clips;
    assert.ok(T.fallback);
    ['beds', 'rooms', 'maskerKinds'].forEach((dim) => T[dim].groups.forEach((g) => g.items.forEach((id) => assert.ok(K.everyBuild(man[id].pack), g.id + ' holds ' + id))));
    assert.ok(!T.beds.groups.some((g) => g.category === 'station' || g.category === 'hall' || g.category === 'music'), T.beds.groups.map((g) => g.id).join(','));
    // the Lab: no web-only clip in the index or its lookups
    const M = web.lab.materials, X = M.idx(), moved = Object.keys(man).filter((id) => man[id].pack === 'probe-web');
    assert.ok(moved.length > 0 && moved.every((id) => M.meta(id) === null && !M.isProbeClip(id)), 'probe-web clips unknown to the Lab');
    assert.ok(X.weekly.items.every((it) => man[it.id].pack !== 'probe-web'), 'the weekly sentences skip probe-web');
    // a season's kinds of place: not the categories whose recordings are all web-only
    web.game.core.setLearner({ state: { seed: 'parity-season' } });
    try { const p = web.game.season.pool({}, Date.UTC(2027, 0, 4), 1); assert.ok(p.places.every((c) => c !== 'station' && c !== 'hall'), p.places.join(',')); }
    finally { web.game.core.setLearner(null); }
    assert.ok(d.moved['beds-web'] > 0);
  },
  async 'negative control: code blind to `single` (the synthetic packs unmarked on the web) shows differences in every compared part'(ES0, assert) {
    const { B, skip } = await synthetic();
    const blind = synthData(false), web = await load({ src: blind.src, skip }), A = outputs(web, SMALL), seen = [];
    ['weekly', 'daily', 'yard', 'heldout', 'places', 'lab', 'season'].forEach((part) => {
      const n = differing(A[part], B[part]).length;
      seen.push(part + ' ' + n + '/' + Object.keys(A[part]).length);
      assert.ok(n > 0, part + ': the comparison sees the difference (' + n + ' of ' + Object.keys(A[part]).length + ')');
    });
    console.log('    parity control, code blind to single (differing outputs): ' + seen.join(', '));
  },
  async 'negative control: the 1.1 fixedPacks (web-only packs in a fixed set\'s scope) gives fixed sets other trials'(ES0, assert) {
    const { d, B, skip } = await synthetic();
    const web = await load({ src: d.src, skip }), K = web.game.core, D = web.engine.items.data, P = web.data.packs;
    // fixedPacks as 1.1 had it: the packs staged 'first' and the exercise's own, whatever the offline file carries
    const old = (ex) => [...new Set(Object.keys(P).filter((n) => P[n].stage === 'first').concat(web.engine.packsNeeded([ex], { phase: null })))].sort();
    K.fixedScope = (ex, fn) => D.fromPacks(old(ex), fn);
    const A = outputs(web, SMALL, ['weekly', 'daily', 'yard']), n = ['weekly', 'daily', 'yard'].map((p) => differing(A[p], B[p]).length);
    assert.ok(n[0] + n[1] + n[2] > 0, 'fixed sets differ: weekly ' + n[0] + ', daily ' + n[1] + ', yardsticks ' + n[2]);
    console.log('    parity control, 1.1 fixedPacks (differing outputs): weekly ' + n[0] + '/' + Object.keys(A.weekly).length + ', daily ' + n[1] + '/' + Object.keys(A.daily).length +
      ', yardsticks ' + n[2] + '/' + Object.keys(A.yard).length + ' (' + differing(A.yard, B.yard).map((k) => k.split(':').slice(1).join(' ')).join(', ') + ')');
    assert.ok(differing(A.yard, B.yard).some((k) => k.includes(':conversation:')), 'a Conversation yardstick plays an exchange the offline file does not have');
  },
  async 'negative control: Conversation\'s pool without the pack test (the full pool under a scope) gives its yardsticks other trials'(ES0, assert) {
    const { d, B, skip } = await synthetic();
    const web = await load({ src: d.src, skip }), Pk = web.engine.items.convPick, full = Pk.content;
    Pk.content = () => full();
    const A = outputs(web, Object.assign({}, SMALL, { yardEx: ['conversation', 'crowd'] }), ['yard']), keys = differing(A.yard, B.yard);
    assert.ok(keys.length > 0 && keys.every((k) => k.includes(':conversation:')), 'only Conversation yardsticks differ: ' + keys.join(', '));
    console.log('    parity control, Conversation pool without the pack test: ' + keys.length + ' of ' + Object.keys(A.yard).length + ' yardstick tiers differ (' + keys.join(', ') + ')');
  }
};
