#!/usr/bin/env node
// Builds dist/earshot.html: one self-contained file that runs offline from disk, on GitHub Pages, on phones and
// inside a sandboxed srcdoc preview. Stylesheets are inlined with fonts as data URIs; every script that
// index.html lists (core, data, audio packs, audio, engine, lab, game, exercises, screens, app) is inlined in
// order. Nothing is fetched at run time.
// 1.1 (PLAN-v1.1 D1): index.html lists only the packs staged 'first'; this file also inlines every lazy pack
// (tools/build-index.mjs lazyPacks(), right after the first ones) and sets ES_CONFIG.packsInline, so ES.core.loader
// never injects a script here: the single file stays offline-complete.
// 1.2 B-06 (stimuli12, requests 2026-12-11 00:58; lead 01:06): the offline file leaves out the packs data/packs.js marks
// `single: false` and cuts the data scripts to match (tools/audio/single_subset.mjs, stimuli's: no code path in the file
// asks for a left-out sound; ES.data.singleLeftOut says what is left out, and the app shows it under About and on
// the Conversation card). Budget warning 32.0 MB (DECISIONS 2026-12-11 01:06).
// Usage: node tools/build-single.mjs [--test [--external]] [--out dist/earshot.html] [--srcdoc]
//   --test    playtest build (window.ES_CONFIG = { testBuild: true })
//   --external  (with --test; lead, 2026-12-11) the full data, no cut: every pack inlined except the web-only ones
//             (single: false), which ES.core.loader loads from their Pages paths beside the file
//             (ES_CONFIG.packsExternal); prints those files' paths, to publish the page and them as one test page
//   --srcdoc  also write <out>.srcdoc.html: a host page that runs the build in a sandboxed srcdoc iframe
//             (allow-scripts only: opaque origin, storage blocked) for previews and tests
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lazyPacks } from './build-index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// the data side of the cut (stimuli's module); without it (an older tree) nothing is cut
let SUB = null;
try { if (fs.existsSync(path.join(ROOT, 'tools/audio/single_subset.mjs'))) SUB = await import('./audio/single_subset.mjs'); } catch (e) { SUB = null; }
/** data/packs.js as an object (the generated script's JSON). */
function packTable() {
  const p = path.join(ROOT, 'data/packs.js');
  if (!fs.existsSync(p)) return {};
  const m = fs.readFileSync(p, 'utf8').match(/ES\.data\.packs = (\{[\s\S]*?\});\s*$/m);
  try { return m ? JSON.parse(m[1]) : {}; } catch (e) { return {}; }
}
// Lead ruling R6 (CONTRACTS-v1.1 §7, 2026-12-03): the single offline file keeps every pack; ruling R14 (2026-12-04) set
// its budget at 31.0 MB (a warning above it: RV11b-stimuli S11b-10); test builds are published with publish_files,
// 32 MiB per file (an error above it).
const LIMIT_WARN = 32.0e6, LIMIT_FAIL = 32 * 1024 * 1024;   // 1.2: 32.0 MB (lead, DECISIONS 2026-12-11 01:06)
const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };

function arg(name, dflt) {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : dflt;
}
const has = (name) => process.argv.includes(name);
const warnings = [];

function inlineCss(href) {
  const abs = path.join(ROOT, href);
  if (!fs.existsSync(abs)) { warnings.push('missing stylesheet ' + href); return ''; }
  return fs.readFileSync(abs, 'utf8').replace(/url\((['"]?)([^)'"]+)\1\)/g, (m, q, u) => {
    if (/^(data:|https?:|#)/.test(u)) return m;
    const file = path.resolve(path.dirname(abs), u);
    if (!fs.existsSync(file)) { warnings.push('missing asset ' + path.relative(ROOT, file)); return m; }
    const mime = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    return 'url(data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64') + ')';
  });
}
/** Keep inline script text from ending the <script> element or opening an HTML comment. */
function safeScript(code) { return code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'); }

export function build(opts = {}) {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  let scripts = 0, bytesJs = 0, lazy = 0;
  // B-06: the release file is cut; a test build with external packs keeps the full data and loads the web-only packs
  const cut = !opts.external && SUB && typeof SUB.singleCut === 'function' ? SUB.singleCut(ROOT) : null;
  const T = packTable(), external = opts.external ? Object.keys(T).filter((n) => T[n] && T[n].single === false).sort() : [];
  const skip = new Set((cut ? cut.leftOut : []).concat(external));
  Object.keys(T).forEach((n) => { if (skip.has(n) && T[n].file) html = html.replace('<script src="' + T[n].file + '"></script>\n', '').replace('<script src="' + T[n].file + '"></script>', ''); });
  // every other pack in the file: the lazy ones go right after the packs index.html lists (or before js/audio)
  const tags = lazyPacks().filter((p) => !skip.has(p.name) && html.indexOf('<script src="' + p.file + '"></script>') < 0).map((p) => '<script src="' + p.file + '"></script>');
  if (tags.length) {
    const packTags = [...html.matchAll(/<script src="audio\/pack-[^"]+"><\/script>\n?/g)];
    const at = packTags.length ? packTags[packTags.length - 1].index + packTags[packTags.length - 1][0].length
      : html.indexOf('<script src="js/audio/');
    if (at < 0) warnings.push('no place for the lazy packs: index.html has neither packs nor js/audio');
    else { html = html.slice(0, at) + tags.join('\n') + '\n' + html.slice(at); lazy = tags.length; }
  }
  // The single file is never installed as an app (js/core/pwa.js registers no worker for inline scripts): no manifest
  // or home-screen icon link, which would point at files it does not carry.
  html = html.replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n?/g, '');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) => '<style>\n' + inlineCss(href) + '\n</style>');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const abs = path.join(ROOT, src);
    if (!fs.existsSync(abs)) { warnings.push('missing script ' + src); return ''; }
    const code = cut ? cut.transform(src, fs.readFileSync(abs, 'utf8')) : fs.readFileSync(abs, 'utf8');
    scripts++; bytesJs += code.length;
    return '<script>/* ' + src + ' */\n' + safeScript(code) + '\n</script>';
  });
  const flags = Object.assign({ packsInline: true }, opts.test ? { testBuild: true } : {}, external.length ? { packsExternal: external } : {});
  html = html.replace('<!-- scripts:begin -->', '<!-- scripts:begin -->\n<script>window.ES_CONFIG = Object.assign(window.ES_CONFIG || {}, ' + JSON.stringify(flags) + ');</script>');
  html = html.replace(/<!-- scripts:(begin|end) -->\n?/g, '');
  return { html, scripts, bytesJs, lazy, leftOut: cut ? cut.leftOut : [], cutText: cut ? cut.info && cut.info.text || '' : '',
    external: external.map((n) => ({ name: n, file: T[n].file, bytes: +T[n].fileBytes || 0 })) };
}
function srcdocHost(html) {
  const esc = html.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">' +
    '<title>Earshot (sandboxed preview)</title><style>html,body{margin:0;height:100%;background:#111}iframe{border:0;width:100%;height:100%;display:block}</style></head>' +
    '<body><iframe sandbox="allow-scripts" title="Earshot" srcdoc="' + esc + '"></iframe></body></html>';
}

function main() {
  const out = path.resolve(ROOT, arg('--out', 'dist/earshot.html'));
  const res = build({ test: has('--test'), external: has('--test') && has('--external') });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, res.html);
  const size = Buffer.byteLength(res.html);
  console.log(path.relative(ROOT, out) + ': ' + (size / 1e6).toFixed(2) + ' MB, ' + res.scripts + ' scripts (' + res.lazy + ' lazy packs inlined)' + (has('--test') ? ', test build' : '') +
    (res.leftOut.length ? ', left out: ' + res.leftOut.join(', ') : ''));
  if (res.external.length) {
    console.log('external packs (publish them beside the page, at these paths):');
    res.external.forEach((x) => console.log('  ' + x.file + ' (' + (x.bytes / 1e6).toFixed(2) + ' MB)'));
  }
  if (has('--srcdoc')) {
    const host = out.replace(/\.html$/, '') + '.srcdoc.html';
    fs.writeFileSync(host, srcdocHost(res.html));
    console.log(path.relative(ROOT, host) + ': sandboxed srcdoc host');
  }
  warnings.forEach((w) => console.warn('warning: ' + w));
  if (size > LIMIT_FAIL) { console.error('error: larger than 32 MiB (the publish limit per file)'); process.exitCode = 1; }
  else if (size > LIMIT_WARN) console.warn('warning: larger than the 32.0 MB budget (DECISIONS 2026-12-11 01:06)');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
