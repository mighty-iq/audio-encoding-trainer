# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-10 16:51 UTC

## Phase
1.2, phase 1 (research and plan). The owner asked on 2026-12-10 for the next version: more variation and/or a mode
with extreme variation (a sudden ambulance as the example) to train staying calm and keeping on hearing, plus
whatever else the tool needs, and offered to fetch papers. Plan: three research notes (R18 sudden events, R19 calm
under stress, R20 variation and gaps) → papers-needed list to the owner at once → PLAN-v1.2.md, decision board 1.2
(with a playable siren sketch and the device probe) → plan message → stop for the owner's go.
1.1.0 is live on Pages (main = 94a6df8).

## Release done (2026-12-08)
1. `git push origin build:main` (fast-forward c5fbb63..94a6df8; privacy check clean on 288 commits; sw.js current).
2. Pages deploy run #2 on 94a6df8; the live site serves 1.1.0.
3. Announcement (docs/dev/announcement.md, 1,787 characters) and guide PDF sent to the owner on 2026-12-04.

## Running subagents
- R18 sudden events → docs/research/v1.2/R18-sudden-events.md (brief docs/dev/briefs/v1.2/R18-sudden-events.md)
- R19 calm under stress → docs/research/v1.2/R19-calm-under-stress.md (brief …/R19-calm-under-stress.md)
- R20 variation and gaps → docs/research/v1.2/R20-variation.md (brief …/R20-variation.md)
  (shared rules: docs/dev/briefs/v1.2/research-common.md; agents write only their note and never commit)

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
1. While research runs: collect the 1.1 backlog into docs/dev/PLAN-v1.2.md; prototype a synthesized siren and the
   board's playable sketch; prepare the device probe (reuse the 1.1 board's).
2. As notes land: send the owner the papers-needed list at once; merge unopened sources into docs/research/ACCESS.md.
3. Write PLAN-v1.2.md, publish decision board 1.2, send the plan message, stop for the go.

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
