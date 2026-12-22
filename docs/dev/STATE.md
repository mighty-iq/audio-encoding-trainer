# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-22 15:19 UTC

## Phase
**1.2.1 is a release candidate on `build`, waiting for the owner's yes.** 1.2.0 is live on `main` (fa74bc2). 1.2.1 exists
because the standing rules gained one line on 21 December 2026: every tool can be installed on a phone, and the app itself
offers it. New: Settings > Earshot as an app (js/core/install.js, js/ui/screens/install.js), one offer after two finished
sessions, notices only between sessions, a safe Update now (js/core/pwa.js, `stop` in sw.js), the phone's Back
(js/core/backkey.js: one history entry per step back, added only after a tap), no sound under Pause while sounds load.

Release day (after the yes): if it is not 22 December 2026 (UTC), move the two dates in docs/guide/guide.html, rebuild the
guide, commit (the guide is not in sw.js, so nothing else changes); `git fetch`; fast-forward `main` to `build` from
/tmp/wt-push; watch the Pages run; check the live About and #install; send the post.

## What 1.2.1 is made of
- App code 11b91b9 (version 1.2.1). Release files: earshot.html, 31.45 MB (93c08d1); sw.js, 206 files and 19 lazy packs,
  version 2f678b9c01d2 (1c30765); docs/Earshot-Guide.pdf, 53 pages, dated 22 December 2026; the post, 797 characters
  (docs/dev/announcement-1.2.1.md). js/audio, js/engine, data and audio are those of 1.2.0.
- The table of every requirement: docs/dev/VERIFY.md (1.2.1 first, 1.2.0 below it).

## Last verified
- Unit 665/665 (11b91b9, clean worktree); browser suites `--all` on f1b0b35 1,961/1,962 and 16/16, the one failure fixed
  in c6a787d; on the release commit 1c30765 pwa.py 70/70, pwa_install.py 253/253 (with the browser's own Back button); a
  player on 1.2.0 gets 1.2.1 with every session kept; the single file opens from disk at 360×740 and 1280×800.
- Review RV121 (2 high, 7 medium, 8 low) and its re-check (4 new) closed: docs/dev/reviews/RV121-install.md.
- Unchecked by any person: installing on a real Android phone and on an iPhone, airplane mode there, Back there; and still
  from 1.2.0 how the surprises sound.

## Running subagents
Second review round on the frozen commit e677f47, started 2026-12-22 15:20 UTC, because the standing rules of that day ask
for separate reviewers on another model than the builder's: code, play-through and claims (Fable, effort max), then two
fresh players (Haiku). They write to the lead's notes folder outside the repository (rv121b/). Then: fix, re-check, one
review file docs/dev/reviews/RV121b.md with the model that built and the model that found each serious finding, new
release files, and only then the owner's yes.

## Next three steps
1. The owner's yes, then the release day steps above.
2. The owner's phone checks (checklist page) and ears for the surprises; answers go into BRIEF.md word for word.
3. Plan 1.3 from docs/dev/PLAN-v1.3-backlog.md (C-01 to C-11) when the owner asks.

## Rules that outlive the release
- The offline file leaves out the web-only packs (conversation2, music, scenes, rooms2) and says so; size warning 32.0 MB.
- Parity rule: the weekly, the daily minute, yardsticks, held-out picks, Lab forms and season places draw only from packs
  every build carries (tests/unit/parity.test.mjs compares both builds).
- Test pages are multi-file: `node tools/build-single.mjs --test --external`, with the web-only packs beside the page.
- Push only a commit whose clean checkout passes `node tools/build-index.mjs --check`, from a clean worktree.

## Open questions
- D9 melody (lilt) stays behind its gate unless the owner's blind check passes (R11).
- The owner may rename the repository: the Pages address changes with it, and the guide, the post and SITE in
  js/core/install.js need a rebuild.
- Single file 31.45 MB: watch for a report from a real phone about load time and memory.
- One person's recovery after surprises cannot be read within weeks at 1.2's surprise rates; the verdict needs pooled
  exports, and no viewer for them exists yet (C-05).
- Known and logged: Edge a little easy (up to +0.03 over its target); Crowd's loudness dial drifts up for simulated
  players who never improve (B-09, C-03); Conversation's gentle surprises come after the talk (C-09).

## Dead ends
- gh CLI token invalid; api.github.com refused → no repo rename or Pages switch by API (owner taps).
- Hugging Face/OpenSLR/Zenodo blocked. Piper models fine-tuned from Lessac rejected (research-only data).
- sherpa-onnx 2.0.3 has no espeak front end for Piper models → run ONNX via onnxruntime + build-time phonemiser.
- Web-search budget is shared by all agents and ran out in research; WebFetch of URLs not from a search needs the
  owner's approval prompts → plan future research with few agents and known URLs.
- The shell reaches package registries and GitHub only → check reference links against the research notes, not with curl.
- Single TTS words (50–85 % recognised) and word cutting from phrases → whole call-sign phrases with word times.
- Agent isolation "worktree" is refused here → manual git worktrees; push from a clean temp worktree when builders
  have uncommitted files (the pre-push index check reads the working tree).
- Tests that read the corpora folder outside the repository gave a different result in a clean clone → vendored
  subsets only (tests/sim/cmudict-subset.dict).
- Full-strength B-07 calibration: non-learner drift +0.57 steps and one R16 seed failed → half strength until B-09.
- A recovery verdict for one player from training rows: 0 of 24 simulated players in 10 weeks → counts, pooled verdicts.
- Back with one history entry added again after every Back → browsers step over entries added without a tap, the second
  Back closed the app; `history.back()` in a test does not show it → one entry per step, real Back button in the test.
- Asking the old service worker anything after skipWaiting → it stays in charge (0 of 5 hand-overs in 20 s) → silence.
