# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-04 00:38 UTC

## Phase
1.1, phase 3 (review, fix, release). M0–M6 are built. Reviews run on the frozen commit 07caae4, which has
fix-2. Next: a fix round from the reviews, then the final check, then the release candidate and the owner's yes.
1.0.1 still waits for the owner's yes (branch release-1.0.1).
Owner checks still open: the 1.0.1 checklist, the lilt blind check (decides D9 melody), the 1.1 test build.

## Running subagents (each reviewer works in its own worktree /tmp/rv11-<name> of 07caae4)
- fix-2: its final full browser run is going in the main checkout; report pending. Its work is in 07caae4.
- RV11-code, RV11-play, RV11-stimuli, RV11-science, RV11-a11y each write docs/dev/reviews/RV11-<name>.md.
- Fresh players A and B write /tmp/rv11-freshA/FRESH-A.md and /tmp/rv11-freshB/FRESH-B.md (lead copies them in).
- m7-guide waits for the release commit (final fact check, re-shot figures, version 1.1.0, D9 melody state).
- RV11-claims is done (89acc0d): 1 high (C11-01: on level dials the mark text claims twice the gain), 3 medium
  (C11-02 the "one placebo-controlled study" line, C11-03 Far/Echo Help says every trial has a real recording,
  C11-04 the README still describes 1.0.1), 7 low.

## Done since the last milestone
- fix-2 (9d9c01d…07caae4): Conversation in the planner and Home; R13 who-said-it balance; measured-room
  delivered DRR; Seek Search babble loop; least-heard-first with a spacing window in five exercises; stress steps
  count toward no mark; Results show a level this build plays; the play bar keeps the exercise name; Two voices
  Lab text; wording.
- Freeze 07caae4: unit 433/433, script index current, single file 28.06 MB. Test build from it smoke-tested
  (loads in 3.8 s headless, 18 packs, no errors) and republished at the same private link (owner told).
- Earlier: M4 (typed answers, confusion options, Not there, I didn't catch it, fast answers R8), M5 game (level
  from confirmed marks, meters, yardsticks R12, seasons, weekly plan, daily minute, ghost race), M6 Lab E1–E5,
  Seek Trace, Conversation (69 exchanges), D1 lazy packs (first session 3.45 MB), fix-1. Rulings R4–R13.
- 1.0.1 candidate on release-1.0.1: unit 242/242, sims as 1.0, shell 1,014/1,014, guide 35 pp.

## Last verified
- 07caae4: unit 433/433 (`node tests/unit/run.mjs`), `node tools/build-index.mjs --check` clean; test build
  smoke test (file://, headless) clean. Full browser suites: fix-2's run pending.
- 1.0.1 candidate (release-1.0.1): see the 1.0.1 lines above; privacy_check clean on every push.

## Next three steps
1. Collect fix-2 and the seven open reviews; write one fix list (docs/dev/briefs/fix-3.md) with an owner per file;
   launch the fix round on `build`.
2. Release steps: version 1.1.0, single file, sw.js precache, README "What's new in 1.1", guide final facts,
   announcement, final check table (every fixed requirement and BRIEF instruction), release candidate test build
   and the 1.1 checklist page; ask the owner's yes.
3. On the owner's yes for 1.0.1 meanwhile: fast-forward `main` to release-1.0.1 and check Pages.

## Open questions
- D9 melody (lilt) stays behind its gate unless the owner's blind check passes (R11). Default if no answer by
  the release: off.
- Owner may rename the repo (Pages URL changes with it; the guide and announcement then need a rebuild).
- Single file ~28 MB (R6 allows up to ~28–32 MiB): watch the owner's phone report.
- Conversation pool is 69 exchanges in 1.1 (stated in the guide).

## Dead ends
- gh CLI token invalid; api.github.com refused → no repo rename or Pages switch by API (owner taps).
- Hugging Face/OpenSLR/Zenodo blocked. Piper models fine-tuned from Lessac rejected (research-only data).
- sherpa-onnx 2.0.3 has no espeak front end for Piper models → run ONNX via onnxruntime + build-time phonemiser.
- Web-search budget is shared by all agents and ran out in research; WebFetch of URLs not from a search needs the
  owner's approval prompts → plan future research with few agents and known URLs.
- Single TTS words (50–85 % recognised) and word cutting from phrases → whole call-sign phrases with word times.
- Agent isolation "worktree" is refused here → manual git worktrees; push from a clean temp worktree when builders
  have uncommitted files (the pre-push index check reads the working tree).
