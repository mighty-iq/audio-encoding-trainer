# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-04 01:10 UTC

## Phase
1.1, phase 3 (review, fix, release). M0–M6 are built; M7 reviews of the freeze 07caae4 are in (claims, code,
stimuli, science, two fresh players; play-through and accessibility still running). Fix round 3 runs on `build` with
six builders under rulings R14–R17 (CONTRACTS-v1.1 §7). Then: re-checks, final check, release candidate, owner's yes.
1.0.1 still waits for the owner's yes (branch release-1.0.1).
Owner checks still open: the 1.0.1 checklist, the lilt blind check (decides D9 melody), the 1.1 test build.

## Running subagents (fix round 3; briefs docs/dev/briefs/fix3-*.md; one writer per path)
- fix3-items: R14 memory responder, cue-matched foils, crossed item sets re-rendered; draws only from loaded packs;
  other stimuli findings.
- fix3-conv: R17 Conversation options and who-said-it; blind set in /tmp/conv-blind/ for the lead's blind reader.
- fix3-engine: R15 typed hedges, typo and number/time forms, B9 floor for typed slots, typing sims, R14 c skips,
  day counting by sitting, Crowd first for new players.
- fix3-game: R16 level counts growth, mark/season/Chimera texts, weekly session count, packs for Daily minute and
  yardsticks.
- fix3-core: pack gate loads what a set needs (no mid-set loads), one storage budget (year-long test), save fixes.
- fix3-ui: Seek tutorial, the first two minutes, Home/Lab fixes, texts, licence texts, hedge note.
- Still reviewing 07caae4: RV11-play, RV11-a11y (findings go to the builders above).
- m7-guide waits for the release commit (final fact check, re-shot figures, version 1.1.0, D9 melody state).

## Review results (docs/dev/reviews/)
- High: Conversation answerable from text (FRESH-A H1, S11-01); Crowd call sign + memory (S11-02); memory responder
  0.70–0.87 in four exercises (S11-03); typed hedges score right (science H1); level grows for non-learners
  (science H2); mark text claims twice the gain (C11-01); Seek has no example before a timed board (FRESH-B H1);
  packs load mid-set (RV11-code H1). Medium and low: see each file.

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
1. Forward RV11-play and RV11-a11y findings to the fix3 builders; collect their reports; run the independent
   checks: blind Conversation reader (fresh agent on /tmp/conv-blind/questions.json), typed agreement on the held-out
   set (/tmp/rv11sci-private/agree.mjs, never shown to builders), R14/R16 sims with new seeds, full browser suites
   on a new freeze; a fresh player for Seek and the tutorials.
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
