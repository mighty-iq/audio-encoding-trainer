# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-03 18:14 UTC

## Phase
1.1 — phase 2 (build). Go 2026-12-03 13:46 UTC. 1.0.1 candidate on branch release-1.0.1 waits for the owner's yes
(test build and checklist published; merged into `build` already). First playable 1.1 test build published
2026-12-03 18:14 UTC (new artifact; link in BRIEF.md and the status note). Milestones: M0 done (pending release),
M1 + M2 done and integrated, M3 content merged; M4, M5, M6 in progress.

## Running subagents
- m4-engine (engine follow-ups R7/D1/D2–D5 done; M4 engine side: typed scorer, confusion options, catch trials,
  strategy fields; plus tmr-dial-in-blocked-sets fix, nearest measured room, bed preload list).
- m4-ui (shell + js/ex: D1 lazy loader, typed answers UI, Not there, I didn't catch it, version 1.1.0-dev).
- m5-game (js/game: level, meters, yardsticks, seasons, weekly plan, ghost race, daily minute, keep-it).
- m6-lab (js/lab: E1–E5). m6-stimuli (data/audio: phon table done; conversations; lilt gate build run; blind-check
  files outside the repository).
Not yet briefed: D7 Conversation engine/view, D8 Seek Trace (exB + audio), lilt blind-check page (lead), M7.

## Done since the last milestone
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
1. On the owner's yes: fast-forward `main` to release-1.0.1 (from the wt-release worktree) and check Pages.
2. Collect M4/M5/M6 builders; brief D7 Conversation (engine items + exA view), D8 Seek Trace (exB + audio), the lilt
   blind-check page; republish the 1.1 test build after each milestone.
3. M7: independent reviews (stimuli, play/a11y, fresh-player two-minute start, claims), guide 1.1, release prep.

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
