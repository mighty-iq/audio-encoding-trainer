#!/usr/bin/env node
// Earshot — writes tests/sim/cmudict-subset.dict: the CMU Pronouncing Dictionary's first pronunciation of every word
// that appears anywhere in data/ (vocabulary, clip texts and words, data/phon.js), with the CMU notice in its header.
// The shortcut responders in tests/sim/shortcuts.mjs read this file, so every copy of the repository gets the same
// result; before 1.1.0 they read the full dictionary from the corpora folder outside the repository when it was
// there, and a clean clone fell back to letters (lead, 2026-12-04).
// Usage: node tools/make-cmudict-subset.mjs [--dict FILE]          write the file (needs the full cmudict.dict)
//        node tools/make-cmudict-subset.mjs [--dict FILE] --check  exit 1 when the file is out of date
// FILE defaults to $EARSHOT_CMUDICT, else ../corpora/cmudict/cmudict.dict next to the repository; its LICENSE file
// must sit beside it. Without the dictionary, --check says so and exits 0 (a clean clone cannot rebuild the subset).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tests', 'sim', 'cmudict-subset.dict');
const args = process.argv.slice(2), check = args.includes('--check');
const di = args.indexOf('--dict');
const dict = [di >= 0 ? args[di + 1] : null, process.env.EARSHOT_CMUDICT, path.join(ROOT, '..', 'corpora', 'cmudict', 'cmudict.dict')]
  .find((f) => f && fs.existsSync(f));
if (!dict) {
  console.log('make-cmudict-subset: no cmudict.dict found (set --dict or $EARSHOT_CMUDICT); ' + (check ? 'check skipped' : 'nothing written'));
  process.exit(check ? 0 : 2);
}
const licence = path.join(path.dirname(dict), 'LICENSE');
if (!fs.existsSync(licence)) { console.error('make-cmudict-subset: the CMU LICENSE file must sit beside ' + path.basename(dict)); process.exit(2); }

const { loadEngine } = await import(pathToFileURL(path.join(ROOT, 'tests', 'sim', 'load.mjs')).href);
const ES = loadEngine({ realData: true });
if (ES.data.__fixture) { console.error('make-cmudict-subset: needs the real data (data/*.js)'); process.exit(2); }

// every token of every string in data/ (clip ids and file names add a few non-words; the dictionary filters them)
const words = new Set();
const walk = (x, depth) => {
  if (depth > 12) return;
  if (typeof x === 'string') {
    for (let w of x.toLowerCase().replace(/[^a-z'.\- ]/g, ' ').split(/[\s.\-]+/)) { w = w.replace(/^'+|'+$/g, ''); if (w) words.add(w); }
  } else if (Array.isArray(x)) x.forEach((y) => walk(y, depth + 1));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { walk(k, depth + 1); walk(v, depth + 1); }
};
walk(ES.data, 0);

const lines = [];
for (const line of fs.readFileSync(dict, 'utf8').split('\n')) {
  const m = line.match(/^([a-z'.-]+)(\(\d+\))?\s+(.+?)\s*(#.*)?$/);
  if (!m || m[2] || !words.has(m[1])) continue;
  lines.push(m[1] + ' ' + m[3]);
}
lines.sort();
const head = [
  'Subset of the CMU Pronouncing Dictionary (github.com/cmusphinx/cmudict): the first pronunciation of every word in',
  'data/ that the dictionary lists (' + lines.length + ' words), for the shortcut responders in tests/sim/shortcuts.mjs.',
  'Tests only: nothing in this file ships in the app. Regenerate with: node tools/make-cmudict-subset.mjs',
  'The dictionary\'s notice follows, as its licence asks.',
  '',
  ...fs.readFileSync(licence, 'utf8').replace(/\s+$/, '').split('\n')
].map((l) => (';;; ' + l).replace(/\s+$/, ''));
const text = head.join('\n') + '\n' + lines.join('\n') + '\n';

if (check) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== text) { console.error('make-cmudict-subset: tests/sim/cmudict-subset.dict is out of date (node tools/make-cmudict-subset.mjs)'); process.exit(1); }
  console.log('make-cmudict-subset: up to date (' + lines.length + ' words)');
} else {
  fs.writeFileSync(OUT, text);
  console.log('make-cmudict-subset: wrote tests/sim/cmudict-subset.dict (' + lines.length + ' words, ' + text.length + ' bytes)');
}
