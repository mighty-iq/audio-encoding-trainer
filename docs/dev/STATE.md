# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-04 04:31 UTC

## Phase
1.1, phase 3 (review, fix, release). All M7 reviews of 07caae4 are in. Fix round 3 under rulings R14–R17 (R16
amended twice: the level now describes what a player handles; improvement claims only from the Lab): fix3-engine,
fix3-core, fix3-ui and fix3-conv are done; fix3-items is finishing the R14 renders before its data publish; fix3-game
is reworking the level to R16's second amendment. Then: freeze, re-checks (docs/dev/briefs/m7-recheck.md), release.
1.0.1 still waits for the owner's yes (branch release-1.0.1).
Owner checks still open: the 1.0.1 checklist, the lilt blind check (decides D9 melody), the 1.1 test build.

## Running subagents (fix round 3; briefs docs/dev/briefs/fix3-*.md; one writer per path)
- fix3-items: R14 crossed sets (Crowd cohorts, Far, Strange, Repair, Echo), renders under ../stimwork/render.lock,
  then pack and publish (data/, audio/, phon.js Z_REAL 1.5, conversation pack). After it: fix3-conv's
  patch_conversations.py --check, solver/sim checks on the new data (fix3-engine's prep is in).
- fix3-game: R16 second amendment (descriptive level, rungs on a fixed window, two days, practice season goals).
- Blind Conversation reader (fresh agent): /tmp/blind-reader/answers.json, scored by the lead against
  /tmp/conv-blind/key.json (R17 target ≤ chance + 0.05).
- m7-guide waits for the release commit (final fact check, re-shot figures, version 1.1.0, D9 melody state).

## Review results (docs/dev/reviews/)
- High: Conversation answerable from text (FRESH-A H1, S11-01); Crowd call sign + memory (S11-02); memory responder
  0.70–0.87 in four exercises (S11-03); typed hedges score right (science H1); level grows for non-learners
  (science H2); mark text claims twice the gain (C11-01); Seek has no example before a timed board (FRESH-B H1);
  packs load mid-set (RV11-code H1). Medium and low: see each file.

## Done since the last milestone
- Fix round 3 (from 01:02 UTC): R15 typed scorer (hedges wrong; held-out set 98.3 % of keyword decisions, 99.1 %
  clear; hedging responders 0–12 % vs 48–53 % committing); typed floors, typing sims, memory-possible skips, day by
  sitting, Crowd first, RV11-play P1/P2/P5/P6 (fix3-engine); packs never load mid-set (0 of 10, first session
  3.40 MB), one storage budget (year sim peak 1.76 M of 2.5 M), save fixes (fix3-core); Seek example and time bar,
  two-minute starts (estimates 1:05–1:55), Lab, texts, licences, a11y M1–M5 (fix3-ui); Conversation re-texted (69
  exchanges, 150 scored questions, caught-any-word 0.333, longest-talker 1/k, renders 69/69) (fix3-conv); game
  texts, sittings, room gifts, venue rule (fix3-game, level pending).
- History of `build` rewritten once before a push (one request line stamped later than its commit); trees identical.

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
