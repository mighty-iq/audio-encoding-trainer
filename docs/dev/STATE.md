# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-17 21:36 UTC

## Phase
1.2, phase 3 (fix round). Done: fixL12 (recovery meter redesigned: counts for one player, verdicts in pooled files;
New places under the claim rule; composure marks 2.0–2.3 % false; Through and Story at Soft never cover scored
words), fixT12 (layout suite 166/166 at four sizes; two-minute start 1:46.9 phone / 1:45.9 desktop for a careful
reader; opt-in 295 words in four steps; README 1.2), fixP12 (Wild Night costs; plateaus without Storm; Storm opens per
exercise after a week; B-07 at half strength: edge trials +0.00..+0.028 over 0.72, drift +0.43/+0.33). Running: fixE12
(surprises; also RV12-science L1, which fails on one seed at −0.32/−0.38 against −0.25). Next: RV12-recheck
(docs/dev/briefs/v1.2/recheck12.md) and a short fresh-player re-test on a new freeze, then guide12, release files.

## B-06 (single offline file size), decided 01:06 UTC
- The offline file leaves out web-only packs (conversation2, music, scenes, rooms2), says so in the file; keeps crowds.
- Warning 32.0 MB (was 31.0). Parity rule: weekly, daily minute, yardsticks, held-out picks, Lab forms and season
  places draw only from packs every build carries (parity12 + stimuli12's heldout.py; a test compares both builds).
- Test builds become multi-file pages: full data, web-only packs as files beside index.html (shell12's option).

## Release done (2026-12-08)
1. `git push origin build:main` (fast-forward c5fbb63..94a6df8; privacy check clean on 288 commits; sw.js current).
2. Pages deploy run #2 on 94a6df8; the live site serves 1.1.0.
3. Announcement (docs/dev/announcement.md, 1,787 characters) and guide PDF sent to the owner on 2026-12-04.

## Running subagents (briefs in docs/dev/briefs/v1.2/, progress in docs/dev/progress/<name>.md)
- engine12: done (final report 2026-12-11 00:4x UTC); open: B-09, B-07, B-02 drift
- audio12: done (final report 2026-12-10 23:27 UTC); open: browser timing re-run, pause-case budget
- stimuli12: done (final 2026-12-17 16:01 UTC); open: music with vocals (v1.3 backlog C-01)
- shell12: done (final 2026-12-17 16:52 UTC); open: guide's Strange table name (B-13), sw.js at release
- game12: done (final report 2026-12-11 00:3x UTC); open: Home index row wording for Wild Night (shell12)
- lab12: done (final report 2026-12-11 00:30 UTC)
- parity12: done (final 2026-12-17 15:5x UTC); risk noted: engine bed-kind lists count the whole manifest
- Channel: docs/dev/requests.md (append-only). The lead pushes only commits whose clean checkout passes
  `node tools/build-index.mjs --check`.

## Checks that passed on the release candidate (details in docs/dev/VERIFY.md and DECISIONS)
- Unit 517/517 on 88ca2ff, in the build checkout and in a fresh worktree of the commit.
- Browser suites `--all` on 7bc0ce7: 1378/1378 checks, 15/15 other owners' suites (3 expected warnings); on
  b48929d again: audio_render, shell_real, shell_open, shell_fix4 (155/155 checks, 1/1 suite).
- Release single file 28.86 MB: headless file:// load at 360×740 and 1280×800 in 3.2–3.3 s, version 1.1.0,
  playtest off, welcome with the Chimera link (new tab), no errors. `pwa --release` 10/10; sw.js current.
- R14 memory responders within target in every exercise (builder and independent re-check, new seeds); R15 held-out
  typed agreement 98.3 %, hedging at most 10 % vs 48–53 % committing, real words never typos; R16 final gates
  (at most 4.2 % unsupported rungs, improvers +9..+11 rungs); R17 blind readers 0.223 / 0.264 (chance 0.25); a
  letter-centre check the questions were never written against: 0.259 vs 0.250 over 121 questions.
- Guide: 456/456 facts against 4148cee, 42 pages; announcement 1,787 characters; no owner quotes in committed
  files (six-word shingles: only dates and exercise-name lists match).

## Done since the last milestone
- Fix round 4 (typed rounds only where the plan reaches the floor, real words never typos, Voices answer and pack
  fixes, Repair gap and six-option fixes, Path mode plays Conversation, texts, the HRTF reload freeze).
- Guide final pass against 4148cee (b1cccc9). Shortcut tests read an in-repository CMUdict subset (88ca2ff): a clean
  clone failed one test that the build checkout passed. Release files (29eb396, b48929d).

## Next three steps
1. Collect stimuli12, shell12 and parity12 reports; publish the test build as a multi-file page (shell12's option).
2. Blind readers for the new Conversation questions (R17) when stimuli12 delivers questions.json/key.json.
3. M7: reviews per docs/dev/briefs/v1.2/m7-reviews.md on a frozen commit, then fix rounds, guide, release files.

## Open questions
- D9 melody (lilt) stays behind its gate unless the owner's blind check passes (R11).
- Owner may rename the repo (the Pages address changes with it; the guide and announcement then need a rebuild).
- Single file 28.86 MB (R6 allows up to about 28–32 MiB): watch the owner's phone report.
- Known and logged: Edge about +0.03 above plan; Echo's typed step rarely reached; some Crowd call-sign names spoken
  by the other sex; Repair gap length partly informative to a player who remembers every ending; Lab record
  uncapped (about 0.22 M characters a year).

## Dead ends
- gh CLI token invalid; api.github.com refused → no repo rename or Pages switch by API (owner taps).
- Hugging Face/OpenSLR/Zenodo blocked. Piper models fine-tuned from Lessac rejected (research-only data).
- sherpa-onnx 2.0.3 has no espeak front end for Piper models → run ONNX via onnxruntime + build-time phonemiser.
- Web-search budget is shared by all agents and ran out in research; WebFetch of URLs not from a search needs the
  owner's approval prompts → plan future research with few agents and known URLs.
- Single TTS words (50–85 % recognised) and word cutting from phrases → whole call-sign phrases with word times.
- Agent isolation "worktree" is refused here → manual git worktrees; push from a clean temp worktree when builders
  have uncommitted files (the pre-push index check reads the working tree).
- Tests that read the corpora folder outside the repository gave a different result in a clean clone → vendored
  subsets only (tests/sim/cmudict-subset.dict).
