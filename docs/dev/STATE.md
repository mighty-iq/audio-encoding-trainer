# STATE (rewritten at every milestone; under 100 lines; times UTC)

Updated: 2026-12-22 11:53 UTC

## Phase
1.2.1 in progress on `build` (1.2.0 is live on `main`, fa74bc2). Reason: the standing rules gained one line on 21 December
2026: every tool can be installed on a phone, and the app itself offers it. The audit of 1.2.0 against it:
met: manifest, icons, offline worker, whole-version updates. Missing: an entry in the app, the install button, the iPhone
steps, the one offer after two sessions, the note that an iPhone's home-screen app starts with its own empty record.
Broken: an update could be offered on the results between two sets of a running session.

Built and tested (this commit): js/core/pwa.js (notices only between sessions, Update now, what is saved),
js/core/install.js, js/ui/screens/install.js, js/core/backkey.js, sw.js (the packs not saved yet), ui.js, router.js,
chimera.js, app.js, settings.js, home.js, playtest.js; tests/unit/install.test.mjs, tests/e2e/pwa.py 69/69,
tests/e2e/pwa_install.py; research note docs/research/v1.2/R21-install-on-phone.md; six lines in DECISIONS.
Still to do: guide, README, version 1.2.1, all suites in a clean worktree, single file, sw.js, VERIFY, announcement
text, release checklist page with installing on a real phone, then the release gate (the owner's yes).

## What 1.2.0 is made of
- App code 695c8ec (version 1.2.0). Release files: earshot.html, 31.40 MB (4f1a739); sw.js, 203 files and 19 lazy
  packs, version 6ac5d6d7aff7 (71313a0); docs/Earshot-Guide.pdf, 53 pages, dated 21 December 2026; the announcement,
  1,843 characters (docs/dev/announcement.md).
- The table of every fixed requirement and owner instruction: docs/dev/VERIFY.md.

## Last verified (on 695c8ec unless said otherwise)
- Unit 659/659 in a clean worktree; browser suites `--all` 1,962/1,962 checks and 15/15 other owners' suites;
  `pwa.py --release` 67/67; the single file loads from disk at 360×740 and 1280×800 without errors, playtest off.
- Guide facts 626/626; 138 https links; PDF dates in UTC; no clock time in any figure.
- Re-check of the fix round (6dc705b): 48 of 49 high and medium findings closed; B-07 partly (half-strength calibration).
- Nobody has listened to the surprises yet: how they sound, the feel on a real phone and whether it is fun are unchecked.

## Running subagents
None. Briefs are in docs/dev/briefs/v1.2/, progress notes in docs/dev/progress/, owner-to-owner requests in
docs/dev/requests.md. Reviews: docs/dev/reviews/RV12-*.md, FRESH-12.md, FRESH-12b.md.

## Next three steps
1. Read the owner's playtest, listening or checklist answers when they come (into BRIEF.md word for word).
2. A 1.2.1 if someone's ears or phone find something wrong; surprises are the first thing to listen to.
3. Plan 1.3 from docs/dev/PLAN-v1.3-backlog.md (C-01 to C-09) when the owner asks.

## Rules that outlive the release
- The offline file leaves out the web-only packs (conversation2, music, scenes, rooms2) and says so; size warning 32.0 MB.
- Parity rule: the weekly, the daily minute, yardsticks, held-out picks, Lab forms and season places draw only from packs
  every build carries (tests/unit/parity.test.mjs compares both builds).
- Test pages are multi-file: `node tools/build-single.mjs --test --external`, with the web-only packs beside the page.
- Push only a commit whose clean checkout passes `node tools/build-index.mjs --check`, from a clean worktree.

## Open questions
- D9 melody (lilt) stays behind its gate unless the owner's blind check passes (R11).
- The owner may rename the repository: the Pages address changes with it, and the guide and announcement need a rebuild.
- Single file 31.40 MB: watch for a report from a real phone about load time and memory.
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
