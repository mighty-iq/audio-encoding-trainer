# Release verification 1.1.0 (every line checked against the built files)

Release candidate: version 1.1.0 on `build`, commit b48929d (app code as in 4148cee; release files built from 88ca2ff) ·
checked 2026-12-04 UTC by the lead from the independent
reviews of 07caae4 (docs/dev/reviews/RV11-*.md, FRESH-A-11, FRESH-B-11), the re-checks after fix round 3 (RV11b-*.md,
FRESH-C-11), the lead's blind readers and held-out typed set, and the runs listed in the legend.
Legend: unit = `node tests/unit/run.mjs` (517/517 on 88ca2ff, in the build checkout and in a fresh worktree of the commit); e2e = `tools/with-browser.sh python3 tests/e2e/run_all.py --all` (1378/1378 checks and 15/15 other owners' suites on 7bc0ce7, the app code as released except 4148cee's HRTF wait; on b48929d again: audio_render, shell_real, shell_open and shell_fix4, 155/155 checks and 1/1 suite);
sims = `node tests/sim/run.mjs --real` (solvers 0 failures on 10,000 trials per generator; shortcut responders);
items = `node tests/sim/items.mjs` (R14 memory responders); guide facts = `python3 tools/build-pdf.py --facts --code 4148cee` (456/456).

## Fixed for every new tool (standing rules)
| Requirement | Where / how verified | Result |
|---|---|---|
| Chimera pop-up on open: full welcome first launch, light one-tap later, clickable https://discord.gg/chmr in a new tab | js/core/chimera.js; e2e shell; FRESH-A/B/C: full welcome once, light card later, link opens in a new tab (44 px target after fix round 4) | pass |
| Permanent Chimera link in the interface | footer link (js/ui/widgets.js), About | pass |
| Link in README first line, guide, end of every tutorial, every share text | README line 1; guide cover and back page; tutorial end card (FRESH-A: every tutorial ends with it); share texts in js/game (RV11b-claims: every share text carries it) | pass |
| Invitations at personal best, milestone, plateau, export; never inside a set | ES.core.chimera.invite callers; RV11-play: no sheet, invitation or card while a stimulus played (2,157 samples) | pass |
| Seeded challenges identical for everyone, result card | weekly challenge and the daily minute (UTC date seed); RV11-play: identical for two profiles in two time zones; fixed sets draw in a device-independent pack scope (RV11b-code: byte-identical whatever is loaded) | pass |
| No Duolingo-style streaks; nothing punishes a missed day | no streak mechanic; welcome-back gift; season goals are practice and variety goals (R16 final); RV11-claims and RV11b-claims: nothing counts days in a row | pass |
| Timed stimuli clean | RV11-a11y: no screen change or animation during 24 sounds (128 s); RV11-play: no sheet during a stimulus | pass |
| Fun: game layer (clear goals, fast feedback, visible growth, variety, wins worth sharing, a reason to come back) | Earshot level (descriptive, R16 final), rungs, venues, seasons, weekly plan, daily minute, ghost race, share cards, welcome-back gifts | pass (owner's feel check at release) |
| Default mode holds difficulty at the edge on every dimension | Edge planner/controller; fix4-engine: typed trials planned at 0.711–0.745, < 1 % below the 0.65 floor; Edge observed accuracy runs about +0.03 above plan (RV11b-science M1, cause measured, left) | pass (calibration noted) |
| Plateau detection with a stated change and reason | js/engine/plateau.js; plateau cards with lever and reason; new-seed runs: about a third to a half of true stalls caught, false alarms 2–6 % (guide states these) | pass |
| Transfer portfolio, each exercise tagged with its bet, ≥ 1 new or under-tested bet | ES.ex[*].bet; Live voices (D9) and Seek Trace as new bets, worded as untested | pass |
| Several progression modes on one record; app says when each is right | Edge, Path, Variety, Focus, Free; Settings copy; Path mode plays Conversation after fix round 4 (RV11b-code H2b) | pass |
| Probes near/mid/far, baselines, alternate forms, poolable export; gains visible within weeks | Lab E1–E5 (six baseline blocks, weekly check-ins, Two voices weekly form); lab sims (docs/dev/progress/lab.md); no training text near a Lab probe sentence (probe_near.py, S11b-02) | pass |
| Two-minute start, tested on fresh agents | FRESH-A/B (07caae4) and FRESH-C (a28012e): first scored trial 1:05–1:25 right first time, 1:35–2:20 with one miss per step | pass (Seek at the edge with misses) |
| Playtest mode in test builds, off by default at release | ES.TEST_BUILD only with --test; earshot.html built without it (headless file:// load: version 1.1.0, playtest off, no errors) | pass |
| Deliverable 1: repository ready for GitHub Pages | index.html at root, relative paths, manifest + sw.js precache (178 files and 13 lazy packs, version 02539d055eae; `node tools/build-sw.mjs --check --rev HEAD`), `node tests/unit/run.mjs pwa --release` 10/10 | pass |
| Deliverable 2: one self-contained HTML, offline, from disk, sandboxed preview, phones | earshot.html (28.86 MB, playtest off, all 13 lazy packs inlined); e2e file:// suites; headless load at 360×740 and 1280×800: 3.2–3.3 s, welcome with the link, no errors | pass |
| Deliverable 3: PDF guide with references and clickable links | docs/Earshot-Guide.pdf, 42 pages, 456/456 facts checked against 4148cee, metadata the Chimera community, CC BY-SA 4.0 | pass |
| Deliverable 4: Discord announcement < 2,000 characters | docs/dev/announcement.md (1,787 characters with the addresses) | pass |
| Deliverable 5: build log in the project; lessons merged into claude/playbook.md | claude/build-log-earshot-v1.1.md, claude/playbook.md (139 lines) | pass |
| Code MIT; texts and guide CC BY-SA 4.0; no GPL/AGPL/NC assets; no copied test items or clinical clones; no commercial trainer names | LICENSE, LICENSE-TEXTS.md, licences/ (Apache-2.0, AIR MIT, SCOWL, WordNet notices travel with the app), LICENSES-ASSETS.md; matrix words checked against the published list; RV11-claims and RV11b-claims: no trainer or test names | pass |
| Data on the device; versioned saves; export and import | store schema v2 with one 2.2 M-character budget (RV11b-code's year-long re-check: peak 1.79 M, 1.89 M with the window rows at their cap; at the default pace the budget is passed near day 750, logged); 1.0.0, 1.0.1 and 1.1-dev saves load without loss (RV11b-code) | pass |
| Privacy: commits noreply + UTC, no session links, pre-push check, nothing about the owner | tools/privacy_check.py on every push (one history rewrite before a push for a mis-stamped line); exports carry no locale or timezone unless switched on | pass |
| Visual concept of its own; phone and desktop screenshots looked at | Audiogram look; screenshots at 360–1366 px by fix builders and reviewers | pass |

## Owner's instructions (BRIEF.md)
| Instruction | Where / how verified | Result |
|---|---|---|
| (1.0) Ultimate audio-encoding trainer; loud places, far away, non-standard speech, encoding; progression, interleaving, variability | 1.0 table (git history of this file) still holds; 1.1 adds the items below | pass |
| 2026-11-28: better progression, levels and tracking, anti-strategy measures for transfer | PLAN-v1.1 A1–A7, B1–B10, C1–C8; R14 (memory cannot answer: items sims, RV11b-stimuli), R15 (one typed guess: hedging responders ≤ committing; held-out agreement 98.3 %), R17 (Conversation: blind readers 0.223 / 0.264 vs chance 0.25; a letter-centre check the questions were never written against, 0.259 vs 0.250 over 121 questions), options after the sound, catch trials, fast-answer rule | pass |
| 2026-11-28: add variety where it serves the purpose | D-series: noise types, natural voices, 20 measured room responses, 36 recorded beds, answer formats, dosed by readiness (stages over training days); R14 trades word variety inside a set for memory-proof scoring (DECISIONS, STIMULI) | pass |
| 2026-11-28: any check-in page is fine; list of papers | decision board 1.1, test builds, lilt blind check, release checklist; paper list sent | pass |
| 2026-11-28: papers uploaded; a better subagent for Scholar | R10 (seven papers read in full), R11/R12 through Scholar with a browsing agent | pass |
| 2026-11-30: voices that change while speaking, as a new dial | D9 Live voices: loudness and pace moves (melody behind its gate, off until the owner's blind check) | pass (melody off) |
| 2026-12-03: Go; daily minute yes, level as a number, sessions of up to three exercises, typing at the top step, all exercise cards kept | daily minute; Earshot level (number); planner sittings ≤ 3 exercises; typed answers at the top step (Echo's typed step only when the plan can reach the floor); every board card implemented | pass |
