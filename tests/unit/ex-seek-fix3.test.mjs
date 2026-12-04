// fix3-ui (fix round 3): Seek's draws and scoring. (1) fix3-core / RV11-code H1: Trace boards, the search crowd and the
// preview take only clips whose pack may be used now (ES.engine.items.data.packOk, else the loader), looked up at draw
// time, so a set never waits for a pack. (2) FRESH-B M5: a board's progress counts only what was traced inside the clear
// band, so a trail that crosses the band now and then reads as off the path. Run: node tests/unit/run.mjs ex-seek-fix3
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function setup(env) {
  const { loadEngine } = await import(pathToFileURL(path.join(env.ROOT, 'tests', 'sim', 'load.mjs')).href);
  const ES = loadEngine({ realData: true });
  env.isReal = !!(ES.data && ES.data.manifest && !ES.data.__fixture);
  return ES;
}
const T = (ES) => ES.engine.items.seek.trace;
function packsOf(ES, ids) { const X = ES.engine.items.data, out = {}; ids.forEach((id) => { const c = X.clip(id); const p = (c && c.pack) || '?'; out[p] = (out[p] || 0) + 1; }); return out; }
function withLoader(ES, present, fn) {
  const core = ES.core, had = core.loader;
  core.loader = { present: (p) => present.indexOf(p) >= 0 };
  try { return fn(); } finally { if (had === undefined) delete core.loader; else core.loader = had; }
}

export const tests = [
  { name: 'Trace boards draw only clips of loaded packs (fake loader), at draw time', fn(ES, assert, env) {
    const X = T(ES);
    const free = X.board(ES.core.rng('fix3:a'), X.fresh(), { seed: 'fix3:a', packs: 'all' });
    const used = Object.keys(packsOf(ES, X.clips(free))).filter((p) => p !== '?');
    if (used.length < 2) { assert.ok(true, 'only one pack in this world'); return; }
    const keep = used.slice(0, -1), drop = used[used.length - 1];
    for (let s = 0; s < 12; s++) {
      const b = withLoader(ES, keep.concat(['babble']), () => X.board(ES.core.rng('fix3:' + s), X.fresh(), { seed: 'fix3:' + s, packs: 'all' }));
      if (!b.live) continue;                      // no material without that pack: the view falls back to Search
      const got = packsOf(ES, X.clips(b));
      assert.ok(!got[drop], 'board ' + s + ' never takes a clip of the missing pack ' + drop + ': ' + JSON.stringify(got));
    }
    // every pack loaded: the same board as without a loader (nothing cached from the calls above)
    const again = withLoader(ES, Object.keys(ES.data.packs || {}), () => X.board(ES.core.rng('fix3:a'), X.fresh(), { seed: 'fix3:a', packs: 'all' }));
    assert.deepEqual(X.clips(again), X.clips(free), 'all packs loaded: the same board as without a loader');
  } },
  { name: 'the search crowd and the preview take only loaded packs', fn(ES, assert) {
    const G = ES.engine.items.seek, X = ES.engine.items.data;
    let checked = 0;
    for (let s = 0; s < 20; s++) {
      const setting = { dials: { snr: 8, decoys: 1, size: 1, gap: 0 }, focus: null };
      const t0 = G.make(ES.core.rng('crowd:' + s), setting, { breadth: 0.6 });
      const bed = t0.audio.live.bed, seats = bed && bed.seats ? [].concat(...bed.seats) : [];
      const packs = Object.keys(packsOf(ES, seats.concat(t0.meta.preview ? [t0.meta.preview] : []))).filter((p) => p !== '?');
      if (packs.length < 2) continue;
      const drop = packs[0], keep = Object.keys(ES.data.packs || {}).filter((p) => p !== drop);
      const t1 = withLoader(ES, keep, () => G.make(ES.core.rng('crowd:' + s), setting, { breadth: 0.6 }));
      const b1 = t1.audio.live.bed, s1 = b1 && b1.seats ? [].concat(...b1.seats) : [];
      const got = packsOf(ES, s1.concat(t1.meta.preview ? [t1.meta.preview] : []));
      assert.ok(!got[drop], 'scene ' + s + ': no crowd or preview clip of ' + drop + ' (' + JSON.stringify(got) + ')');
      checked++;
    }
    assert.ok(checked > 0 || !X.packOk, 'at least one scene drew from two packs');
  } },
  { name: 'progress: a trail that only crosses the clear band does not count as traced (FRESH-B M5)', fn(ES, assert) {
    const X = T(ES), pts = [[-0.4, -0.5], [-0.4, 0.3]];          // a straight path, 8 m long, going up
    const b = { path: { pts, len: 8 }, capture: 1.5, endTol: 0.8 };
    // sweeps across the path every 1.8 m, 5 m to each side: inside the band only while crossing
    const tr = X.tracker(b); let t = 0;
    tr.add(-0.4, -0.5, t);
    for (let k = 1; k <= 4; k++) {
      const y = -0.5 + k * 0.18;
      for (let x = -0.9; x <= 0.1001; x += 0.02) tr.add(x, y, t += 30);
      for (let x = 0.1; x >= -0.9; x -= 0.02) tr.add(x, y, t += 30);
    }
    const r = tr.result(t);
    assert.ok(r.prog <= 0.3, 'sweeps across the path count little progress (prog ' + r.prog + ')');
    assert.ok(r.inBand <= 0.4, 'share of time inside the band is small (' + r.inBand + ')');
    // following the path inside the band still counts all the way
    const tr2 = X.tracker(b); let t2 = 0;
    for (let y = -0.5; y <= 0.3001; y += 0.01) tr2.add(-0.4 + 0.05, y, t2 += 30);   // 0.5 m to one side
    const r2 = tr2.result(t2);
    assert.ok(r2.finished && r2.prog === 1, 'a trail 0.5 m beside the path finishes it');
    assert.ok(r2.inBand > 0.95, 'and stays inside the band (' + r2.inBand + ')');
    // a short excursion outside the band (a corner cut, up to 2 m along the path) still resumes where it left
    const tr3 = X.tracker(b); let t3 = 0;
    for (let y = -0.5; y <= -0.1; y += 0.01) tr3.add(-0.4, y, t3 += 30);
    for (let y = -0.1; y <= 0.05; y += 0.01) tr3.add(-0.4 + 0.2, y, t3 += 30);       // 2 m off for 1.5 m
    for (let y = 0.05; y <= 0.3001; y += 0.01) tr3.add(-0.4, y, t3 += 30);
    assert.ok(tr3.result(t3).finished, 'a short excursion does not stop the progress');
  } }
];
