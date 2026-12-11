// D1 lazy packs (PLAN-v1.1 D1; brief docs/dev/briefs/m4-ui.md task 1): ES.core.loader injects a pack's script once
// and resolves when the pack is in; tools/build-index.mjs lists only the packs staged 'first' in index.html;
// tools/build-single.mjs inlines every pack and marks the file so the loader never injects there.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { loadScripts, ROOT } from './run.mjs';

export const scripts = ['js/core/ns.js', 'js/core/util.js'];
const tools = (f) => import(pathToFileURL(path.join(ROOT, 'tools', f)).href);

/** A window whose document "loads" each injected <script> a moment later by calling behave(win, script). */
function withDoc(env, behave, config) {
  const { win } = env.spawn({ scripts: [], config });
  const injected = [];
  const doc = {
    head: {
      appendChild(s) { injected.push(s); s.parentNode = doc.head; setTimeout(() => behave(win, s, injected), 2); return s; },
      removeChild(s) { s.parentNode = null; }
    },
    documentElement: {},
    createElement(tag) { return { tagName: String(tag).toUpperCase(), attrs: {}, parentNode: null, setAttribute(k, v) { this.attrs[k] = String(v); } }; }
  };
  win.document = doc;
  const errs = loadScripts(win, scripts.concat(['js/core/loader.js']));
  if (errs.length) throw errs[0].error;
  win.ES.data.packs = { a: { file: 'audio/pack-a.js', fileBytes: 1000, stage: 'later' }, b: { file: 'audio/pack-b.js', fileBytes: 3000, stage: 'later' },
    f: { file: 'audio/pack-f.js', fileBytes: 10, stage: 'first' }, odd: { file: '../elsewhere.js', fileBytes: 5, stage: 'later' } };
  return { win, ES: win.ES, injected };
}
const runs = (win, s) => { win.ES.packs[s.attrs['data-pack']] = { clip: 'AAAA' }; s.onload(); };
const empty = (win, s) => { s.onload(); };
const broken = (win, s) => { s.onerror(); };

export const tests = {
  async 'a pack already present resolves at once and injects nothing'(ES0, assert, env) {
    const { ES, injected } = withDoc(env, runs);
    ES.packs.a = { clip: 'AAAA' };
    const r = await ES.core.loader.pack('a');
    assert.equal(r.cached, true);
    assert.equal(injected.length, 0);
  },
  async 'a missing pack: one script tag with its data/packs.js file, resolved once it ran; calls in flight share it'(ES0, assert, env) {
    const { ES, injected } = withDoc(env, runs);
    const seen = [];
    ES.hooks.on('pack:loaded', (r) => seen.push(r.name));
    const [r1, r2] = await Promise.all([ES.core.loader.pack('b'), ES.core.loader.pack('b')]);
    assert.equal(injected.length, 1, 'one script tag');
    assert.equal(injected[0].src, 'audio/pack-b.js');
    assert.equal(injected[0].async, true);
    assert.equal(injected[0].parentNode, null, 'the element is removed once it ran');
    assert.equal(r1.name, 'b'); assert.equal(r1.bytes, 3000); assert.equal(r1, r2);
    assert.deepEqual(seen, ['b']);
    assert.equal(ES.core.loader.present('b'), true);
    await ES.core.loader.pack('b');
    assert.equal(injected.length, 1, 'a loaded pack is not injected again');
    assert.equal(ES.core.loader.stats().loads, 1);
  },
  async 'a script that ran without its pack rejects, and the next call tries again'(ES0, assert, env) {
    let mode = empty;
    const { ES, injected } = withDoc(env, (w, s) => mode(w, s));
    await assert.rejects(ES.core.loader.pack('a'), /without its sounds/);
    mode = runs;
    await ES.core.loader.pack('a');
    assert.equal(injected.length, 2);
    assert.equal(ES.core.loader.stats().failures, 1);
  },
  async 'a load error rejects with the file named; the failure hook fires; a retry can succeed'(ES0, assert, env) {
    let mode = broken;
    const { ES } = withDoc(env, (w, s) => mode(w, s));
    const failed = [];
    ES.hooks.on('pack:failed', (r) => failed.push(r.name));
    await assert.rejects(ES.core.loader.pack('a'), /audio\/pack-a\.js/);
    assert.deepEqual(failed, ['a']);
    mode = runs;
    assert.equal((await ES.core.loader.pack('a')).name, 'a');
  },
  async 'a load that never ends gives up after the time-out'(ES0, assert, env) {
    const { ES } = withDoc(env, () => {}, { packTimeoutMs: 30 });
    await assert.rejects(ES.core.loader.pack('a'), /too long/);
  },
  async 'the single file (ES_CONFIG.packsInline): nothing is ever injected; a pack that is not inline rejects at once'(ES0, assert, env) {
    const { ES, injected } = withDoc(env, runs, { packsInline: true });
    ES.packs.f = { clip: 'AAAA' };
    assert.equal((await ES.core.loader.pack('f')).cached, true);
    await assert.rejects(ES.core.loader.pack('a'), /not in this file/);
    const r = await ES.core.loader.ensure(['a', 'f']);
    assert.deepEqual(r.ok, []); assert.equal(r.failed.length, 1);
    assert.equal(injected.length, 0);
    assert.equal(ES.core.loader.inline(), true);
  },
  async 'ensure(): the missing packs in parallel, progress by bytes, and it never rejects'(ES0, assert, env) {
    const { ES, injected } = withDoc(env, (w, s) => (s.attrs['data-pack'] === 'b' ? broken : runs)(w, s));
    ES.packs.f = { clip: 'AAAA' };
    const prog = [];
    const r = await ES.core.loader.ensure(['a', 'b', 'f', 'a', 'no such!'], { onProgress: (p) => prog.push([p.done, p.total, p.bytesTotal]) });
    assert.deepEqual(r.ok, ['a']);
    assert.deepEqual(r.failed.map((x) => x.name), ['b']);
    assert.equal(injected.length, 2, 'a and b only (f is in, the duplicate and the bad name are dropped)');
    assert.equal(prog.length, 2);
    assert.deepEqual(prog[1].slice(0, 3), [2, 2, 4000]);
    assert.deepEqual(await ES.core.loader.ensure([]), { ok: [], failed: [] });
  },
  'missing(), bytesOf() and fileOf(): names in order, no duplicates; only audio/pack-*.js files are fetched'(ES0, assert, env) {
    const { ES } = withDoc(env, runs);
    ES.packs.a = { clip: 'AAAA' };
    assert.deepEqual(ES.core.loader.missing(['b', 'a', 'b', 'f', '../x']), ['b', 'f']);
    assert.equal(ES.core.loader.bytesOf(['a', 'b', 'zz']), 4000);
    assert.equal(ES.core.loader.fileOf('odd'), 'audio/pack-odd.js', 'a table entry outside audio/ is not followed');
    assert.equal(ES.core.loader.fileOf('zz'), 'audio/pack-zz.js');
  },
  async 'build-index: index.html lists only the packs staged first; the others are lazy; a pack the table does not know stays listed'(ES0, assert) {
    const B = await tools('build-index.mjs');
    const table = B.packTable();
    assert.ok(table && Object.keys(table).length > 0, 'data/packs.js has a table');
    const listed = B.scriptList().filter((f) => f.startsWith('audio/'));
    const lazy = B.lazyPacks();
    for (const f of listed) {
      const name = f.replace(/^audio\/pack-/, '').replace(/\.js$/, '');
      assert.ok(!table[name] || !table[name].stage || table[name].stage === 'first', f + ' is a first pack');
    }
    for (const p of lazy) assert.ok(!listed.includes(p.file), p.file + ' is not in index.html');
    assert.ok(lazy.some((p) => p.stage === 'lab'), 'the Lab packs are lazy');
    // a source whose table misses a pack keeps that pack in the block
    const src = B.diskSource();
    const fake = { ...src, list: (dir, sh) => (dir === 'audio' ? src.list(dir, sh).concat(['pack-zz-new.js']) : src.list(dir, sh)), exists: (r) => r === 'audio/pack-zz-new.js' || src.exists(r) };
    assert.ok(B.scriptList(fake).includes('audio/pack-zz-new.js'));
  },
  async 'build-index --rev HEAD: every script it names is a file of HEAD'(ES0, assert) {
    const B = await tools('build-index.mjs');
    const list = B.scriptList(B.gitSource('HEAD'));
    assert.ok(list.length > 50);
    const res = spawnSync('git', ['-C', ROOT, 'cat-file', '--batch-check'], { input: list.map((f) => 'HEAD:' + f).join('\n') + '\n', encoding: 'utf8' });
    const missing = res.stdout.split('\n').filter((l) => / missing$/.test(l));
    assert.deepEqual(missing, []);
  },
  async 'build-single: every pack but the left-out ones is inline, the data is cut to match, ES_CONFIG.packsInline is set'(ES0, assert) {
    const B = await tools('build-index.mjs');
    const S = await tools('build-single.mjs');
    const out = S.build({});
    const T = B.packTable(), names = Object.keys(T);
    // 1.2 B-06: packs marked single: false stay out of the offline file (stimuli's cut), every other pack is inline
    const out0 = names.filter((n) => T[n].single === false);
    assert.deepEqual(out.leftOut.slice().sort(), out0.sort(), 'left out: the packs marked single: false');
    for (const n of names) assert.equal(out.html.indexOf('/* audio/pack-' + n + '.js */') >= 0, !out0.includes(n), n + (out0.includes(n) ? ' left out' : ' is inline'));
    if (out0.length) assert.ok(out.html.indexOf('ES.data.singleLeftOut = ') >= 0, 'the file says what it leaves out (ES.data.singleLeftOut)');
    assert.ok(out.html.indexOf('"packsInline":true') >= 0);
    const html = (await import('node:fs')).readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.equal(out.lazy, B.lazyPacks().filter((p) => !out0.includes(p.name) && html.indexOf('<script src="' + p.file + '">') < 0).length, 'the packs index.html leaves out are added');
    assert.ok(out.html.indexOf('<script src=') < 0, 'no script is left to fetch');
  },
  async 'build-single --test --external: the full data, the web-only packs loaded from beside the file'(ES0, assert) {
    const B = await tools('build-index.mjs');
    const S = await tools('build-single.mjs');
    const out = S.build({ test: true, external: true });
    const T = B.packTable(), web = Object.keys(T).filter((n) => T[n].single === false).sort();
    assert.deepEqual(out.external.map((x) => x.name), web);
    assert.deepEqual(out.leftOut, [], 'no cut');
    for (const n of web) assert.ok(out.html.indexOf('/* audio/pack-' + n + '.js */') < 0, n + ' is not inline');
    if (web.length) assert.ok(out.html.indexOf('"packsExternal":' + JSON.stringify(web)) >= 0, 'ES_CONFIG names them');
    assert.ok(out.html.indexOf('ES.data.singleLeftOut = ') < 0, 'nothing says a sound is left out');
    assert.ok(out.html.indexOf('"testBuild":true') >= 0);
  },
  async 'an external pack (ES_CONFIG.packsExternal) is injected from its path even in an inline file'(ES0, assert, env) {
    const { ES, injected } = withDoc(env, runs, { packsInline: true, packsExternal: ['a'] });
    const r = await ES.core.loader.pack('a');
    assert.equal(r.name, 'a'); assert.equal(injected.length, 1); assert.equal(injected[0].src, 'audio/pack-a.js');
    await assert.rejects(ES.core.loader.pack('b'), /not in this file/);
  }
};
