// Earshot 1.2 backlog B-06: the single offline file's cut, data side (owner: stimuli; MIT).
// data/packs.js marks each pack `single: true|false` (tools/audio/layout.py SINGLE_OUT; the stimuli builder's
// proposal, the lead decides). The Pages build carries every pack and loads the later ones when a set needs them; the
// single offline file leaves out the packs marked false. So that the app in that file never knows about sounds it does
// not hold, the file's data scripts are cut to match, here, at build time:
//   - data/manifest.js: the clips of left-out packs are removed;
//   - data/vocab.js: Conversation exchanges with a turn in a left-out pack are removed (no other vocab list names clips
//     of a pack that can be left out);
//   - data/heldout.js is never cut: its groups come only from packs every build carries (tools/audio/heldout.py; the
//     lead's parity rule), so held-out picks and Lab forms are the same in both builds; the check fails otherwise;
//   - data/packs.js: the left-out packs are removed, and ES.data.singleLeftOut = {packs, what, ex, bytes, mb, text} is
//     added: what the file leaves out, in plain words, for the app to say so (the shell shows `text` under About and,
//     on each exercise's card, ex[exercise]: what that exercise lacks).
// The engine then plays the offline file exactly as a build without that material (no code path asks for it), and the
// Pages build is unchanged. Usage from tools/build-single.mjs:
//   import { singleCut } from './audio/single_subset.mjs';
//   const cut = singleCut(ROOT);                       // reads data/packs.js and data/manifest.js from disk
//   lazyPacks().filter((p) => !cut.leftOut.includes(p.name)) ...   // left-out packs are not inlined
//   code = cut.transform(src, code);                   // for every inlined script (data scripts change, others not)
// Check: node tools/audio/single_subset.mjs [--json]  (prints the cut and checks that what is kept is consistent)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PREFIX_RE = /^(.*?ES\.data\.([A-Za-z0-9_]+) = )([\s\S]*);\s*$/;

/** {prefix, key, obj} of a generated data script (line 1: comment; line 2: `... ES.data.<key> = <json>;`). */
function parseData(code) {
  const lines = code.split('\n');
  const i = lines.findIndex((l) => /ES\.data\.[A-Za-z0-9_]+ = [{[]/.test(l));
  if (i < 0) return null;
  const m = lines[i].match(PREFIX_RE);
  if (!m) return null;
  return { head: lines.slice(0, i), prefix: m[1], key: m[2], obj: JSON.parse(m[3]), tail: lines.slice(i + 1) };
}
function writeData(d, extra) {
  return d.head.concat([d.prefix + JSON.stringify(d.obj) + ';' + (extra ? '\n' + extra : '')], d.tail).join('\n');
}
function listing(names) {
  if (names.length <= 1) return names.join('');
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

export function singleCut(root) {
  const read = (rel) => { const p = path.join(root, rel); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
  const packs = parseData(read('data/packs.js') || '') || { obj: {} };
  const leftOut = Object.keys(packs.obj).filter((n) => packs.obj[n] && packs.obj[n].single === false).sort();
  const man = parseData(read('data/manifest.js') || '');
  const clips = (man && man.obj && man.obj.clips) || {};
  const dropped = new Set(Object.keys(clips).filter((id) => leftOut.includes(clips[id].pack)));
  // player-facing words: the data keeps its names ("synthesised" rooms), every text says "simulated" (DECISIONS
  // 2026-12-17 18:50 UTC, RV12-claims C12-23); `ex` gives each left-out pack's exercises, so each Exercises card names
  // only what that exercise lacks
  const what = leftOut.map((n) => String(packs.obj[n].what || n).replace(/\bsynthesi[sz]ed\b/g, 'simulated'));
  const ex = {};
  leftOut.forEach((n, i) => { (packs.obj[n].exercises || []).forEach((e) => { (ex[e] = ex[e] || []).push(what[i]); }); });
  const bytes = leftOut.reduce((a, n) => a + (+packs.obj[n].bytes || 0), 0);
  const mb = Math.round(bytes / 1e5) / 10;
  const text = leftOut.length
    ? 'To fit in one file, this offline copy of Earshot leaves out ' + listing(what) + ' (' + mb + ' MB of sound). ' +
      'The web version has them; everything else is here.'
    : '';
  const info = { packs: leftOut, what, ex, bytes, mb, text, clips: dropped.size };

  function transform(src, code) {
    if (!leftOut.length || !/^data\//.test(src)) return code;
    const d = parseData(code);
    if (!d) return code;
    if (d.key === 'manifest') {
      for (const id of dropped) delete d.obj.clips[id];
      return writeData(d);
    }
    if (d.key === 'vocab') {
      if (Array.isArray(d.obj.conversations)) {
        d.obj.conversations = d.obj.conversations.filter((c) => (c.turns || []).every((t) => !dropped.has(t.clip)));
      }
      return writeData(d);
    }
    if (d.key === 'packs') {
      for (const n of leftOut) delete d.obj[n];
      return writeData(d, 'ES.data.singleLeftOut = ' + JSON.stringify(info) + ';');
    }
    return code;
  }
  return { leftOut, dropped, info, transform };
}

/** Consistency of what the file keeps: every kept clip's pack is kept, every kept exchange's turns are kept clips. */
export function checkCut(root, cut) {
  const errs = [];
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const man = parseData(cut.transform('data/manifest.js', read('data/manifest.js'))).obj.clips;
  const packs = parseData(cut.transform('data/packs.js', read('data/packs.js'))).obj;
  for (const [id, c] of Object.entries(man)) if (!packs[c.pack]) errs.push(id + ': pack ' + c.pack + ' not kept');
  const voc = parseData(cut.transform('data/vocab.js', read('data/vocab.js'))).obj;
  for (const c of voc.conversations || []) for (const t of c.turns || []) if (!man[t.clip]) errs.push(c.id + ': turn clip ' + t.clip + ' not kept');
  if (fs.existsSync(path.join(root, 'data/heldout.js'))) {
    // the lead's parity rule: held-out groups come only from packs every build carries, and the cut never touches them
    // (heldout.forSeed picks groups by position); a held-out item in a left-out pack is an error
    const h = parseData(read('data/heldout.js')).obj;
    for (const dim of ['beds', 'rooms', 'maskerKinds']) for (const g of (h[dim] && h[dim].groups) || []) for (const id of g.items) if (!man[id]) errs.push('heldout ' + g.id + ': ' + id + ' is in a pack the single file leaves out');
  }
  return errs;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const cut = singleCut(root);
  const errs = checkCut(root, cut);
  if (process.argv.includes('--json')) console.log(JSON.stringify(Object.assign({ errors: errs }, cut.info), null, 1));
  else {
    console.log('single file leaves out: ' + (cut.leftOut.join(', ') || 'nothing') + ' (' + cut.info.clips + ' clips, ' + cut.info.mb + ' MB of sound)');
    if (cut.info.text) console.log('note: ' + cut.info.text);
    console.log(errs.length ? 'ERRORS:\n  ' + errs.slice(0, 20).join('\n  ') : 'consistent: every kept clip, exchange and held-out item is in a kept pack');
  }
  process.exitCode = errs.length ? 1 : 0;
}
