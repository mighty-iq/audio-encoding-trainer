#!/usr/bin/env node
// Regenerates the script block of index.html (between <!-- scripts:begin --> and <!-- scripts:end -->) from the
// files on disk, in the load order of CONTRACTS §9: core → data → audio packs → audio → engine → lab → game →
// ex → ui → screens → app. Each area may pin its own order with `<area>/load-order.txt` (one path per line,
// relative to the area folder, `#` starts a comment, `*` alone = every remaining file in alphabetical order);
// otherwise the defaults below apply and unknown files follow in alphabetical order.
// 1.1 (PLAN-v1.1 D1, lazy packs): index.html lists only the sound packs that data/packs.js stages 'first' (what a
// new player's first day plays); the others ('later', 'lab') are loaded when a set needs them by ES.core.loader
// (js/core/loader.js). A pack file that data/packs.js does not know, or a table without stages (1.0 data), is listed
// as before. tools/build-single.mjs inlines every pack; tools/build-sw.mjs precaches the lazy ones too.
// Usage: node tools/build-index.mjs           rewrite index.html
//        node tools/build-index.mjs --check   exit 1 if index.html is out of date
//        node tools/build-index.mjs --list    print the order
//        node tools/build-index.mjs --rev REV write index.html for the files of commit REV (its tree, its
//                                             load-order.txt files and data/packs.js), e.g. to commit a block
//                                             that names only committed files while others' work sits on disk
//        --lazy                               print the lazy packs (name, file, stage) and exit
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BEGIN = '<!-- scripts:begin -->', END = '<!-- scripts:end -->';

export const AREAS = [
  { dir: 'js/core', order: ['ns.js', 'util.js', 'rng.js', 'store-schema.js', 'store-merge.js', 'store-import.js', 'store.js', 'clock.js', 'router.js', 'ui.js', 'field.js', 'answer.js', 'chimera.js', 'playtest.js', 'download.js'] },
  { dir: 'data', order: ['voices.js', 'vocab.js', 'manifest.js', 'packs.js'], shallow: true },
  { dir: 'audio', match: /^pack-[a-z0-9_-]+\.js$/i, shallow: true, packs: true },
  { dir: 'js/audio', order: ['ctx.js', 'dsp/core.js', 'dsp/fft.js', 'dsp/filter.js', 'dsp/tsm.js', 'dsp/vocode.js', 'dsp/whisper.js', 'dsp/noise.js',
    'dsp/room.js', 'dsp/mix.js', 'dsp/*', 'assets.js', 'render-prep.js', 'render-native.js', 'render.js', 'live.js'] },
  { dir: 'js/engine', order: ['dials.js', 'learner.js', 'items/common.js', 'items/data.js', 'items/crowd.js', 'items/far.js', 'items/strange.js',
    'items/repair.js', 'items/echo.js', 'items/seek.js', 'items/voices.js', 'items/*', 'score.js', 'controller.js', 'path.js', 'plateau.js',
    'planner.js', 'flow.js'] },
  { dir: 'js/lab' },
  { dir: 'js/game' },
  { dir: 'js/ex' },
  { dir: 'js/ui', order: ['sound.js', 'demo.js', 'widgets.js', 'trialaudio.js', 'trialcue.js', 'trialview.js', 'session-info.js', 'session-store.js', 'session.js', 'tutorial.js',
    'listen.js', 'today.js', '*', 'screens/*'] },
  { file: 'js/app.js' }
];

/** Files of the working tree: list(dir, shallow) → relative paths of .js files under dir; read(rel) → text | null. */
export function diskSource(root = ROOT) {
  function walk(abs, rel, shallow, out) {
    if (!fs.existsSync(abs)) return out;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? rel + '/' + ent.name : ent.name;
      if (ent.isDirectory()) { if (!shallow && !ent.name.startsWith('.') && ent.name !== 'node_modules') walk(path.join(abs, ent.name), r, false, out); }
      else if (ent.name.endsWith('.js')) out.push(r);
    }
    return out;
  }
  return {
    list: (dir, shallow) => walk(path.join(root, dir), '', shallow, []),
    exists: (rel) => fs.existsSync(path.join(root, rel)),
    read: (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch (e) { return null; } }
  };
}
/** Files of a commit (git ls-tree and git show), for --rev. */
export function gitSource(rev, root = ROOT) {
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const res = git('ls-tree', '-r', '--name-only', rev);
  if (res.status !== 0) throw new Error('git ls-tree ' + rev + ' failed: ' + res.stderr);
  const all = res.stdout.split('\n').filter(Boolean);
  const set = new Set(all);
  return {
    list: (dir, shallow) => all.filter((f) => f.startsWith(dir + '/') && f.endsWith('.js'))
      .map((f) => f.slice(dir.length + 1))
      .filter((r) => !shallow || !r.includes('/'))
      .filter((r) => !r.split('/').some((seg) => seg.startsWith('.') || seg === 'node_modules'))
      .sort((a, b) => {      // the order of the disk walk: per folder, entries by name
        const pa = a.split('/'), pb = b.split('/');
        for (let i = 0; i < Math.min(pa.length, pb.length); i++) if (pa[i] !== pb[i]) return pa[i].localeCompare(pb[i]);
        return pa.length - pb.length;
      }),
    exists: (rel) => set.has(rel),
    read: (rel) => { if (!set.has(rel)) return null; const r = git('show', rev + ':' + rel); return r.status === 0 ? r.stdout : null; }
  };
}

/** data/packs.js as {name: {file, stage, fileBytes, …}}, or null when it is missing or not in the generated form. */
export function packTable(src = diskSource()) {
  const text = src.read('data/packs.js');
  if (!text) return null;
  const m = /ES\.data\.packs\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(text.trim());
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}
/** Whether index.html lists this pack file (rel to audio/): staged 'first', or not known to a staged table. */
function eager(table, rel) {
  if (!table) return true;
  const name = rel.replace(/^pack-/, '').replace(/\.js$/, '');
  const p = table[name];
  if (!p || typeof p !== 'object' || !p.stage) return true;
  return p.stage === 'first';
}
/** The packs that load on demand: [{name, file, stage, fileBytes}] (files that exist), in the table's order. */
export function lazyPacks(src = diskSource()) {
  const table = packTable(src);
  if (!table) return [];
  return Object.keys(table).filter((n) => table[n] && table[n].stage && table[n].stage !== 'first')
    .map((n) => ({ name: n, file: typeof table[n].file === 'string' ? table[n].file : 'audio/pack-' + n + '.js', stage: table[n].stage, fileBytes: table[n].fileBytes || 0 }))
    .filter((p) => src.exists(p.file));
}

function orderFile(src, dir) {
  const text = src.read(dir + '/load-order.txt');
  if (text == null) return null;
  return text.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
}
function matches(pattern, rel) {
  if (pattern === '*') return !rel.includes('/');
  if (pattern.endsWith('/*')) { const pre = pattern.slice(0, -1); return rel.startsWith(pre) && !rel.slice(pre.length).includes('/'); }
  return pattern === rel;
}
/** Ordered, repository-relative script paths for one area. */
function areaFiles(area, src, table) {
  if (area.file) return src.exists(area.file) ? [area.file] : [];
  let files = src.list(area.dir, area.shallow);
  if (area.match) files = files.filter((f) => area.match.test(f));
  if (area.packs) files = files.filter((f) => eager(table, f));
  const order = orderFile(src, area.dir) || area.order || ['*'];
  const placed = new Set(), out = [];
  const take = (f) => { if (!placed.has(f)) { placed.add(f); out.push(f); } };
  order.forEach((p, i) => {
    if (p === '*' || p.endsWith('/*')) {
      // A wildcard takes what no later explicit entry claims.
      const later = new Set(order.slice(i + 1).filter((q) => !q.includes('*')));
      files.filter((f) => matches(p, f) && !later.has(f)).forEach(take);
    } else if (files.includes(p)) take(p);
  });
  files.forEach(take);
  return out.map((f) => area.dir + '/' + f);
}
export function scriptList(src = diskSource()) {
  const table = packTable(src);
  return AREAS.flatMap((a) => areaFiles(a, src, table));
}

export function render(list) {
  return [BEGIN, ...list.map((f) => '<script src="' + f + '"></script>'), END].join('\n');
}
function main() {
  const argv = process.argv.slice(2), args = new Set(argv);
  const ri = argv.indexOf('--rev'), rev = ri >= 0 ? argv[ri + 1] : null;
  if (ri >= 0 && (!rev || rev.startsWith('--'))) { console.error('--rev needs a commit'); process.exit(2); }
  const src = rev ? gitSource(rev) : diskSource();
  if (args.has('--lazy')) { lazyPacks(src).forEach((p) => console.log(p.name + '\t' + p.file + '\t' + p.stage)); return; }
  const list = scriptList(src);
  if (args.has('--list')) { console.log(list.join('\n')); return; }
  const file = path.join(ROOT, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const a = html.indexOf(BEGIN), b = html.indexOf(END);
  if (a < 0 || b < a) { console.error('index.html: script markers not found'); process.exit(2); }
  const next = html.slice(0, a) + render(list) + html.slice(b + END.length);
  if (args.has('--check')) {
    if (next !== html) { console.error('index.html is out of date: run node tools/build-index.mjs'); process.exit(1); }
    console.log('index.html script block is up to date (' + list.length + ' scripts)');
    return;
  }
  if (next !== html) fs.writeFileSync(file, next);
  console.log('index.html: ' + list.length + ' scripts' + (rev ? ' (files of ' + rev + ')' : '') + (next === html ? ' (unchanged)' : ' (updated)'));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
