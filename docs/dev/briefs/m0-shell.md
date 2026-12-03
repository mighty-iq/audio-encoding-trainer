# Brief m0-shell — Earshot 1.0.1, play screen and version (written 2026-12-03 UTC by the lead)

You own, for M0: the shell paths in docs/dev/CONTRACTS-v1.1.md §1 (`index.html`, `css/**`, `js/core/**`, `js/ui/**`,
`js/app.js`, `tools/build-*.mjs`, `sw.js`, `manifest.webmanifest`, `tests/unit/core*`, shell e2e tests). Read first:
CLAUDE.md, docs/dev/CONTRACTS.md, docs/dev/CONTRACTS-v1.1.md (§0, §2), docs/dev/progress/shell.md, js/ui/trialview.js.

Tasks (contract items M0.4, M0.5-shell side, version):
1. M0.4 Options after the sound: in every keyword exercise (the Play screen and tutorials), the answer options
   appear, or become active, only when the trial's sound has ended. Replays never hide them again. Keep the 360×640
   no-scroll layout (reserve the space so nothing jumps). Tutorials: captions and practice steps must still teach
   correctly within two minutes (adjust any step that relied on options during the sound). The Lab's probe runner
   (js/lab/**, lab-owned) stays as it is.
2. M0.5 Hear it again with the words: after every miss, auto-play the first `feedback.replays` entry that has
   `showText:true` (m0-app guarantees one per keyword trial: the same mix) while the words from `feedback.text` show
   on screen; Next stays available and stops it. Where a trial has no such entry, keep today's behaviour.
3. Version 1.0.1 wherever the app shows or stores its version (ns.js VERSION, about/settings, playtest report, export
   metadata). Saves from 1.0.0 load unchanged.
4. Tests: unit and the shell browser suite (`tools/with-browser.sh python3 tests/e2e/run_all.py --only=shell`) pass
   with new checks for 1–3 (options hidden during the sound and shown after it, the with-words replay after a miss,
   version). Report counts. Append a dated note to docs/dev/progress/shell.md. Commit your paths only; do not push.

Reply when done with under 200 words: what changed (files), test counts, anything others must know.
