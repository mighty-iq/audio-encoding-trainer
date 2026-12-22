# Release verification 1.2.1 (on top of 1.2.0, whose table follows unchanged)

Release candidate: version 1.2.1 on `build`, app code at f309c03 · checked 2026-12-22 UTC by the lead, from two review rounds
of the change and their re-checks (docs/dev/reviews/RV121-install.md; RV121b.md, with separate reviewers for code, texts and
play on another model than the builder's, three fresh players, and a fourth reviewer for what changed last) and the runs named below. Every finding is closed, or kept
on purpose with its reason in the review files and DECISIONS.
Unchanged since 1.2.0 (fa74bc2): js/audio, data, audio; js/engine but for one line that keeps a new field of the learner's
record. So the sound, the levels, the items, the fixed sets and the measurements are those of the 1.2.0 table below.

| Requirement (standing rules, 21 December 2026) | Where / how verified | Result |
|---|---|---|
| A permanent entry in the app | Settings › App › Earshot as an app, for every kind of page (Android, iPhone, installed, computer, another app's browser, file or preview); Home lists it while Earshot runs in a browser that can install it; pwa_install.py "kinds", shell_srcdoc | pass |
| An install button where the browser provides one | the browser's event is kept, its own bar held back, the button opens its dialog once; accepted, dismissed and installed each say so ("install") | pass in Chromium; **a real phone: not checked yet** |
| The Add to Home Screen steps for iPhone | the steps of Apple's guide (R21), with the share sign and the way to it in newer Safari; none on Android or a computer ("kinds") | pass as text; **a real iPhone: not checked yet** |
| One offer between sessions after two finished sessions, never during one, never a second time | "offer" (pwa_install.py, pwa_rv121b.py): none after one session, between sets, or for a session left in the middle; it comes with the second session's results, also in Firefox on Android; Not now, a reload, a started session, the browser's own dialog and the open page each use it up; Delete everything starts a new player, whose first two sessions earn it again | pass |
| The installed app works offline | pwa.py: the app and a pack load with the server gone; an installed app saves its sounds unasked; the page counts what is saved and what is left in MB, and says "plays without internet" only when the last pack is in ("worker", "installed") | pass in Chromium; **airplane mode on a phone: not checked yet** |
| A new version starts at the next launch or on Update now, never during a session | "worker", "rv121", pwa_rv121b "tabs" and "away": closed and opened again; by itself after 30 minutes in the background only where nothing is on screen that would be lost; Update now, also while another window saves sounds; no notice while a session waits; a player on the released 1.2.0 gets this version through its own Reload (pwa_upgrade.py, from git) | pass |
| iPhone players are told about the separate storage, with the backup steps | on the page in the browser (before the install steps when there is anything to move) and in the installed app, whose first welcome leads there; a backup brought in after the first evenings keeps the weeks' levels ("move", tests/unit/core.import.test.mjs, simulated weeks by the reviewers) | pass |
| No store, no APK, no name of the owner | web app only; manifest and page name Earshot and the Chimera community; the only address is the Pages one | pass |
| Installing on a real phone is on the release checklist | the 1.2.1 checklist page: install, offline, Back, the offer, an iPhone | on the list |

Also new and tested: the phone's Back goes one screen up, closes a sheet, pauses a set or a Lab check-in and leaves from Home
(with the browser's own Back button, several times in a row without a touch, and after a modifier key on a computer: "realback",
"keys"); no sound starts under Pause while sounds load; lasting storage is asked for once installed; the phone's status bar
follows the theme; an import from another device or browser has a rule of its own (js/core/store-import.js, DECISIONS).

Runs: unit 674/674 with the release checks (`--release`) on the release commit f309c03 in a clean worktree. Browser, on f309c03: the
four app suites `pwa.py` 70/70, `pwa_install.py` 275/275, `pwa_upgrade.py` 10/10, `pwa_rv121b.py` 39/39, the game suites, and
eight shell suites 373/373 (one of their checks runs over http since 182eea4: on file:// Chromium now and then loses storage
across a reload). Every browser suite on 123c384, whose app code differs from the release only in the merge rules of the late
review: 1,962/1,963 checks and 17/18 other owners' suites (4,688 s); the two that failed are that storage check and the
render-time budgets, which pass alone on the machine (`audio_render.py --quick` 113/113; C-10). Guide facts 644/644, 53 pages,
140 https links. Privacy check on every push.

## Release verification 1.2.0 (every line checked against the built files)

Release candidate: version 1.2.0 on `build`, app code at 695c8ec (release files built from it) · checked 2026-12-18 UTC
by the lead from the independent reviews of 1f874b8 (docs/dev/reviews/RV12-code.md, RV12-claims.md, RV12-science.md,
RV12-play.md, FRESH-12.md), the re-check of the fix round on 6dc705b (RV12-recheck.md: 48 of 49 high and medium
findings closed, B-07 partly), the fresh re-test FRESH-12b, the lead's blind readers, and the runs in the legend.
Legend: unit = `node tests/unit/run.mjs` (659/659 on 695c8ec in a clean worktree); e2e = `tools/with-browser.sh
python3 tests/e2e/run_all.py --all` on 695c8ec (1,962/1,962 checks, 4 expected warnings, other owners' suites 15/15, 4,114 s); sims = the re-check's runs on 6dc705b (R16 gates 0.0 %
unsupported rungs on two seeds; R14 items rows within target; surprise sims within target, rungs 1–2 cover 0 of 9,177
scored slots; Conversation surprise responder 0.259 pooled); parity = tests/unit/parity.test.mjs (in unit); guide
facts = `python3 tools/build-pdf.py --facts --code <commit>` (626/626 against 695c8ec).

### Fixed for every new tool (standing rules)
| Requirement | Where / how verified | Result |
|---|---|---|
| Chimera pop-up on open: full welcome first launch, light one-tap later, clickable https://discord.gg/chmr in a new tab | js/core/chimera.js; first launch's "Start listening" now starts the first set (the × goes Home); RV12-play: full welcome once, light card on 22 later opens; e2e shell | pass |
| Permanent Chimera link in the interface | footer link and About (unchanged from 1.1; e2e shell) | pass |
| Link in README first line, guide, end of every tutorial, every share text | README line 1; guide cover and back page; tutorial end card; Wild Night and weekly cards carry the link (game texts; RV12-claims checked every 1.2 text) | pass |
| Invitations at personal best, milestone, plateau, export; never inside a set | ES.core.chimera.invite callers; RV12-play: Wild Night's invitation between sets, none during a set | pass |
| Seeded challenges identical for everyone, result card | weekly, daily minute and Wild Night's route and code (RV12-code: two profiles, same week, same stops, seeds and slots); parity rule: the web build and the offline file give identical fixed sets, held-out picks, Lab forms and season places (parity test 10/10 with negative controls; RV12-code compared both built files) | pass |
| No Duolingo-style streaks; nothing punishes a missed day | composure marks, surprises weathered and pressure runs count totals and attempts, never days in a row; a missed pressure run costs nothing (RV12-claims: no count of days in a row in any 1.2 text) | pass |
| Timed stimuli clean | RV12-play: at real sound lengths no DOM change or animation during 25 sounds (82 s) except the stop's toast, fixed in the fix round (the toast never lasts into the next sound; RV12-recheck closed it) | pass |
| Fun: game layer | 1.1's layer plus Wild Night (weekly, its own card), Storm, pressure runs, composure marks, surprises weathered, test-build unlocks; FRESH-12b opened Wild Night and Storm | pass |
| Default mode holds difficulty at the edge on every dimension | Edge planner with surprise and change costs; B-07 calibration at half strength: edge trials −0.014…+0.028 off the 0.72 target in sims (RV12-recheck; fixP12), logged as partly met | pass (B-07 partly) |
| Plateau detection with a stated change and reason | js/engine/plateau.js; Storm and Wild Night sets out of plateau windows; about a third of true stalls caught, false alarms under 5 % of improving exercises in the calibrated sims (the guide states these) | pass |
| Transfer portfolio, each exercise tagged with its bet, ≥ 1 new or under-tested bet | ES.ex[*].bet; 1.2's bets (hold the thread through changes and surprises, held-out places, composure) worded as bets in the app and guide (RV12-claims) | pass |
| Several progression modes on one record; app says when each is right | Edge, Path, Variety, Focus, Free and Storm (Storm opens per exercise a week after its first training day); Settings and Storm texts say when to use each | pass |
| Probes near/mid/far, baselines, alternate forms, poolable export; gains visible within weeks | Lab adds Through, New places (held-out places per player) and Story through surprises; New places gives a verdict under the claim rule with its 90 % range; the recovery meter shows one player's counts and pools per-period changes for community files (one player's change is not detectable within weeks at 1.2's surprise rates; pooled groups of 20 read a 10-point gain in a median 100 % of weekly looks, non-learners 0 %) | pass (recovery verdicts pooled only, by design) |
| Two-minute start, tested on fresh agents | FRESH-12 (2:09 phone, 2:14 desktop) → fixes → shell_twomin12 (27/27 in the release run) models 88.2 s phone, 99.7 s desktop for a careful reader (230 words a minute, every word on the path), limit 110 s; RV12-recheck modelled 95.3 s / 95.4 s on 6dc705b; FRESH-12b measured 2:18 / 2:45 before fixT12's second pass (626e812), which removed the Home stop and 220 words | pass (model) |
| Playtest mode in test builds, off by default at release | ES.TEST_BUILD only with --test; release file built without it (headless file:// load of earshot.html at 360×740 and 1280×800 in 3.4–3.5 s: version 1.2.0, playtest off, the welcome with the Chimera link in a new tab, no errors) | pass |
| Deliverable 1: repository ready for GitHub Pages | index.html at root, relative paths, manifest + sw.js precache (203 files and 19 lazy packs, version 6ac5d6d7aff7, `node tools/build-sw.mjs --check --rev HEAD`; `pwa.py --release` 67/67); first session within the 3.9 MB compressed budget (shell_packs 76/76; 3.84 MB measured at 341615e) | pass |
| Deliverable 2: one self-contained HTML, offline, from disk, sandboxed preview, phones | earshot.html (31.40 MB, playtest off); it leaves out the web-only sounds (the 1.2 Conversation exchanges, music beds, simulated rooms, party and bar scenes) and says so on About and on each exercise card that lacks them (B-06) | pass |
| Deliverable 3: PDF guide with references and clickable links | docs/Earshot-Guide.pdf, 53 pages, new chapter 5 "Hold the thread", dated the merge day (21 December 2026), 138 https link targets, no file:// links, UTC dates, metadata the Chimera community, CC BY-SA 4.0 (626/626 against 695c8ec) | pass |
| Deliverable 4: Discord announcement < 2,000 characters | docs/dev/announcement.md (1,843 characters with the addresses) | pass |
| Deliverable 5: build log in the project; lessons merged into claude/playbook.md | claude/build-log-earshot-v1.2.md, claude/playbook.md | pass |
| Code MIT; texts and guide CC BY-SA 4.0; no GPL/AGPL/NC assets; no copied test items or clinical clones; no commercial trainer names | LICENSE, LICENSE-TEXTS.md, licences/; new sounds: event speech and crowds from Kokoro voices (Apache-2.0), music beds CC BY 3.0 / CC BY 4.0 / public domain, simulated rooms made at build time; `node tools/build-licences.mjs --check` clean; RV12-science: the licence ledger covers every source | pass |
| Data on the device; versioned saves; export and import | store v3 (1.1 saves migrate; two tabs keep both changes: 0 lost in 5,000 modelled runs); three-year peak 2.02 M of 2.2 M characters; exports keep tension taps out unless ticked | pass |
| Privacy: commits noreply + UTC, no session links, pre-push check, nothing about the owner | tools/privacy_check.py on every push; three unpushed histories were rewritten before a push (a brief with a container path, a review with a simulated clock written as UTC, a requests line with a local clock); exports carry no locale or timezone | pass |
| Visual concept of its own; phone and desktop screenshots looked at | the 1.1 look; event-trial layout suite at 360×640, 390×844, 640×360 and 1366×768, light and dark (shell_evlayout 166/166), screenshots looked at by fixT12 and the re-check | pass |

### Owner's instructions (BRIEF.md)
| Instruction | Where / how verified | Result |
|---|---|---|
| (1.0, 1.1) every earlier instruction | the 1.1 table (git history of this file) still holds; the 1.1 features are unchanged or extended | pass |
| 2026-12-10: more variation and/or an extreme-variation mode (a sudden ambulance) to train staying calm and keeping on hearing | scenes that move for everyone (lead, swell, join, walk, places that switch); opt-in surprises (eight kinds a player can switch, sirens among them; Off / Soft / Full; Stop between trials and in Pause); Wild Night weekly and Storm as the extreme-variation modes; composure marks, coping keys and pressure runs for keeping on hearing (R18–R20 notes; DECISIONS 2026-12-10) | pass |
| 2026-12-10: say if papers are needed | docs/research/ACCESS.md 1.2 section; no paper blocked a core decision | pass |
| 2026-12-10: keep fetching pages freely; the owner can tap allow | research agents fetched freely; no restriction kept | pass |
| 2026-12-10: start building | 1.2 built from the recommendations (no board answers) | pass |
| 2026-12-17: resume | builders resumed from their transcripts; reviews, fix round, re-check, guide and release files done | pass |
| 2026-12-21: yes to the release | guide dated and rebuilt, `build` merged into `main` by fast-forward; Pages run #3 succeeded and the live About says Version 1.2.0 | pass |
