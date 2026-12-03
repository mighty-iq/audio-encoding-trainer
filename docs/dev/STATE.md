# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-03 21:49 UTC

## Phase
1.1 — phase 2 (build), nearly done. 1.0.1 waits for the owner's yes (release-1.0.1). M0–M6 built; fix-2 integrates
Conversation and the last follow-ups; then the frozen commit goes to M7 reviews (briefs docs/dev/briefs/m7-reviews.md).
Owner checks pending: 1.0.1 checklist, the lilt blind check (decides D9 melody), the 1.1 test build.

## Running subagents
- fix-2 (all js/**, tests, index, sw.js; brief docs/dev/briefs/fix-2.md): Conversation in planner/Home/index, R13
  balance, measured-room delivered DRR, Seek Search babble loop, two wordings.
- m7-guide (docs/guide/**, tools/build-pdf.py, the PDF; brief m7-guide.md): guide 1.1 draft; final fact check after
  the freeze.

## Done since the last milestone
- M4 (typed answers 99.7 % on 309 cases, confusion options, Not there, I didn't catch it, fast answers R8), M5 game
  (level from confirmed marks, meters, yardsticks R12, seasons, weekly plan, daily minute, ghost race; calibration:
  overclaim 0 %, non-learner PBs 5–7 %), M6 Lab E1–E5, Seek Trace, Conversation (69 exchanges), D1 lazy packs (first
  session 3.45 MB), m6 content (phon table, E2 sentences, lilt flags), fix-1 follow-ups. Rulings R8–R13. Unit 425/425
  (m6-conv); browser suites passing per builder. Single file about 28 MB.
- M1/M2 (engine dose, stages, mastery, plateau, B9; items: noise mixes, level-rank roving, floor, swell/pace dials,
  B5, B10), M2 audio, M3 content (2,030 clips, 138 voices, 42 LibriVox readers, 20 measured rooms, 60-s beds) and the
  interface (store v2, condition labels, listen-only blocks, Today card) are on `build`. Rulings R4–R7. Unit 320/321
  at ce747a8 (game-m0 test premise changed by the growing cast); shell real-session suite passes; single test file
  25.75 MB loads in 4.4 s headless.
- M0 (1.0.1) built on branch release-1.0.1: one-voice Crowd floor at 0 dB, random near-twin direction + f0gap,
  claim fixes, options after the sound, replay with the words after a miss, version 1.0.1, venue earshot fix, guide
  1.0.1 (35 pp, 193 facts). Candidate checks: unit 242/242; sims as 1.0 (quieter-voice responder: no one-voice trial
  with the target quieter); shell 1,013/1,013; game 110/110; ex_a passing.
- M2 audio merged into `build` (live voices swell/pace/floor, beds mod/rev/tilt/offset/jitter, gated lilt, lazy-pack
  wait); unit 265/265 on build after the merge.
- Owner's idea (2026-11-30): voices that change while speaking → R13 → plan D9 "Live voices" (swell, pace, lilt
  behind a gate) + A1 always-on floor; board 1.1 republished with a Live voices card and a playable sketch (both
  voices move; DSP prototype of varying-speed WSOLA, TD-PSOLA and gain curves kept outside the repository in the
  container folder proto/, to become js/audio/dsp code in M2). R12: listen-only blocks 1:1 with the scored block,
  adjacent (≤ 15 min), same material; accent work ≥ 80 items a day.
- 1.1 research: R0, R7, R8, R9; R10 (seven core papers the owner supplied, read in full) and R11 (16 papers through
  Scholar) corrected the plan (A1 retargeted to the recorded loops + level roving; B1 numbers; B2 in days, runs ≥ 5
  with named conditions; B8–B10; C2 yardsticks; D8 Seek Trace; E4–E5); decision board 1.1 republished with a
  "what the papers changed" list and the two Wright papers still being fetched.
- Fix round 2: engine (pool-matched foils, Repair without a central answer, Echo balance and variety, first-week
  planner, session = ≥ 1 answered trial), stimuli (1,200 clips, 89 voices, 8.235 MB MP3; matrix 50/50 per talker),
  shell (download helper, sideways phones, failures move on, Back, Continue, answer keys, Exercises list, Path and
  Focus shown, one formatter, a11y), game (careful milestones and venues), exA, exB, lab; PWA + in-app notice.
- Version 1.0.0; welcome says what Earshot is; release single file `earshot.html` (12.98 MB, playtest off) committed
  at the root; sw.js precache for the candidate; README with the Pages address.
- Guide 35 pages with the release addresses (136 code facts checked by its builder); announcement 1,803 characters.
- Release checklist page (9 pass/fail checks, db + Copy) and the test build (candidate, playtest on) published
  privately; links in BRIEF.md and the project status note.

## Last verified (candidate 2, 91b22c3; candidate 1 89818c3 also from the unpacked archive)
- Unit 224/224 (candidate 1 from the unpacked archive 221/221 after the git-reader test fix).
- Browser `run_all.py --all`: 958/958 shell checks, 12/12 other owners' suites (incl. pwa 57/57), 0 failures.
- Sims: Edge/Path/Variety/Focus × 200 learners; solvers 0 failures on 10,000 trials per generator; shortcut
  responders within chance + 0.06 in every bin.
- Release single file: file:// at 390×844 and 1366×768, no page errors, no service worker, no playtest UI; welcome
  fits 360×640. privacy_check clean on every push.

## Next three steps
1. Collect fix-2; freeze a commit; launch the M7 reviewers and the two fresh-player testers on worktrees of it.
2. Fix round from the reviews; final check (table of every fixed requirement and BRIEF instruction); guide final
   facts; announcement; release candidate test build and checklist page; ask the owner's yes.
3. On the owner's yes for 1.0.1 meanwhile: fast-forward `main` to release-1.0.1.

## Open questions
- Owner may rename the repo (Pages URL changes with it; the guide and announcement then need a rebuild).
- Single file ~26 MB (R6 allows up to ~28–32 MiB): watch the owner's phone report.

## Dead ends
- gh CLI token invalid; api.github.com refused → no repo rename or Pages switch by API (owner taps).
- Hugging Face/OpenSLR/Zenodo blocked. Piper models fine-tuned from Lessac rejected (research-only data).
- sherpa-onnx 2.0.3 has no espeak front end for Piper models → run ONNX via onnxruntime + build-time phonemiser.
- Web-search budget is shared by all agents and ran out in research; WebFetch of URLs not from a search needs the
  owner's approval prompts → plan future research with few agents and known URLs.
- Single TTS words (50–85 % recognised) and word cutting from phrases → whole call-sign phrases with word times.
